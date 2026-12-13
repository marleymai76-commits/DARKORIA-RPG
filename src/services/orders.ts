import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  canTransitionOrderStatus,
  type OrderStatus,
  type StoreProductCategory,
  type StoreCurrency,
  STORE_PRODUCT_MAP,
} from '../data/storeCatalog';
import { auth, checkIsAdminVerified, db } from './firebase';
import {
  getActivePaymentGateway,
  isLocalTestEnvironment,
  type PaymentProviderId,
} from './paymentGateway';

export interface StoreOrderRecord {
  orderId: string;
  uid: string;
  productId: string;
  category: StoreProductCategory;
  currency: StoreCurrency;
  amount: number;
  provider: PaymentProviderId;
  status: OrderStatus;
  rewardsGranted: boolean;
  externalRef?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const DELIVERED_ORDERS_KEY = 'darkoria_delivered_order_ids_v1';
const LOCAL_ORDERS_KEY = 'darkoria_orders_cache_v1';

export function loadDeliveredOrderIds(): string[] {
  try {
    const raw = window.localStorage.getItem(DELIVERED_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(-100)
      : [];
  } catch {
    return [];
  }
}

export function markOrderIdDeliveredLocally(orderId: string): string[] {
  const prev = loadDeliveredOrderIds();
  if (prev.includes(orderId)) return prev;
  const next = [...prev, orderId].slice(-100);
  try {
    window.localStorage.setItem(DELIVERED_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

function saveLocalOrderCache(record: StoreOrderRecord): void {
  try {
    const prev = loadLocalOrdersCache().filter((o) => o.orderId !== record.orderId);
    const next = [record, ...prev].slice(0, 30);
    window.localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function loadLocalOrdersCache(): StoreOrderRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoreOrderRecord[]) : [];
  } catch {
    return [];
  }
}

function generateOrderId(productId: string): string {
  const safeSlug = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'item';
  const rand = Math.random().toString(36).slice(2, 8);
  return `ord_${safeSlug}_${Date.now()}_${rand}`;
}

export async function createOrderInFirestore(
  uid: string,
  productId: string,
  provider: PaymentProviderId
): Promise<StoreOrderRecord> {
  const product = STORE_PRODUCT_MAP[productId];
  if (!product) {
    throw new Error('Produto não encontrado no catálogo.');
  }
  const orderId = generateOrderId(productId);
  const now = Date.now();
  const record: StoreOrderRecord = {
    orderId,
    uid,
    productId: product.id,
    category: product.category,
    currency: product.currency,
    amount: product.priceAmount,
    provider,
    status: 'pending',
    rewardsGranted: false,
    createdAtMs: now,
    updatedAtMs: now,
  };

  if (auth.currentUser?.uid === uid && auth.currentUser.emailVerified) {
    const ref = doc(db, 'orders', orderId);
    await setDoc(ref, {
      orderId,
      uid,
      productId: product.id,
      category: product.category,
      currency: product.currency,
      amount: product.priceAmount,
      provider,
      status: 'pending',
      rewardsGranted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  saveLocalOrderCache(record);
  return record;
}

export async function transitionOrderStatus(
  order: StoreOrderRecord,
  nextStatus: OrderStatus,
  externalRef?: string
): Promise<StoreOrderRecord> {
  if (!canTransitionOrderStatus(order.status, nextStatus)) {
    throw new Error(`Transição de pedido inválida: ${order.status} -> ${nextStatus}`);
  }
  if (nextStatus === 'delivered' && order.rewardsGranted) {
    throw new Error('Este pedido já foi entregue anteriormente.');
  }

  const updated: StoreOrderRecord = {
    ...order,
    status: nextStatus,
    rewardsGranted: nextStatus === 'delivered' ? true : order.rewardsGranted,
    externalRef: externalRef ?? order.externalRef,
    updatedAtMs: Date.now(),
  };

  if (auth.currentUser?.uid === order.uid && auth.currentUser.emailVerified) {
    const ref = doc(db, 'orders', order.orderId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const remoteData = snap.data();
      if (remoteData.status === 'delivered' || remoteData.rewardsGranted === true) {
        throw new Error('Este pedido já foi resgatado na nuvem.');
      }
      const patch: Record<string, unknown> = {
        status: nextStatus,
        rewardsGranted: nextStatus === 'delivered' ? true : false,
        updatedAt: serverTimestamp(),
      };
      if (updated.externalRef) {
        patch.externalRef = String(updated.externalRef).slice(0, 128);
      }
      await updateDoc(ref, patch);
    }
  }

  if (nextStatus === 'delivered') {
    markOrderIdDeliveredLocally(order.orderId);
  }
  saveLocalOrderCache(updated);
  return updated;
}

export async function fetchUserOrders(uid: string, maxItems = 20): Promise<StoreOrderRecord[]> {
  if (!uid || auth.currentUser?.uid !== uid || !auth.currentUser.emailVerified) {
    return loadLocalOrdersCache().filter((o) => o.uid === uid || !uid);
  }
  try {
    const q = query(
      collection(db, 'orders'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(Math.min(50, Math.max(1, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        orderId: String(data.orderId ?? d.id),
        uid: String(data.uid ?? uid),
        productId: String(data.productId ?? ''),
        category: data.category as StoreProductCategory,
        currency: data.currency as StoreCurrency,
        amount: Number(data.amount ?? 0),
        provider: (data.provider as PaymentProviderId) ?? 'simulation',
        status: (data.status as OrderStatus) ?? 'pending',
        rewardsGranted: Boolean(data.rewardsGranted),
        externalRef: typeof data.externalRef === 'string' ? data.externalRef : undefined,
        createdAtMs:
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : Date.now(),
        updatedAtMs:
          typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : Date.now(),
      };
    });
  } catch {
    return loadLocalOrdersCache().filter((o) => o.uid === uid);
  }
}

export interface ProcessProductOrderResult {
  ok: boolean;
  message: string;
  order?: StoreOrderRecord;
  delivered: boolean;
}

/**
 * Fluxo completo com controle de pedido (pending -> paid -> delivered) e proteção anti-duplicidade.
 */
export async function processProductOrder(productId: string): Promise<ProcessProductOrderResult> {
  const product = STORE_PRODUCT_MAP[productId];
  if (!product) {
    return { ok: false, message: 'Produto não encontrado.', delivered: false };
  }

  const user = auth.currentUser;
  const uid = user?.uid ?? 'local_guest';
  const isAdmin = user ? await checkIsAdminVerified(user).catch(() => false) : false;
  const isAdminOrLocalTest = isAdmin || isLocalTestEnvironment();
  const gateway = getActivePaymentGateway();

  let order: StoreOrderRecord;
  try {
    order = await createOrderInFirestore(uid, product.id, gateway.provider);
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Falha ao registrar pedido.',
      delivered: false,
    };
  }

  const payRes = await gateway.initiatePayment({
    orderId: order.orderId,
    uid,
    product,
    isAdminOrLocalTest,
  });

  if (!payRes.ok) {
    return { ok: false, message: payRes.message, order, delivered: false };
  }

  if (!payRes.approvedImmediately) {
    return { ok: true, message: payRes.message, order, delivered: false };
  }

  try {
    const paidOrder = await transitionOrderStatus(order, 'paid', payRes.externalRef);
    const deliveredOrder = await transitionOrderStatus(paidOrder, 'delivered', payRes.externalRef);
    return {
      ok: true,
      message: payRes.message,
      order: deliveredOrder,
      delivered: true,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Falha ao finalizar entrega do pedido.',
      order,
      delivered: false,
    };
  }
}
