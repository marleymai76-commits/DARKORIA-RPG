import {
  createDefaultPlayBillingCatalog,
  OFFICIAL_PLAY_PRODUCT_IDS,
  type PlayBillingProductConfig,
  type PlayProductId,
  type PlayStoreLocalizedProduct,
} from '../data/playBillingCatalog';
import { apiUrl } from '../config/apiConfig';
import { auth } from './firebase';

export type PlayBillingPurchaseStatus =
  | 'PURCHASED'
  | 'PENDING'
  | 'CANCELED'
  | 'DECLINED'
  | 'UNAVAILABLE'
  | 'ERROR';

export interface PlayBillingBridgeResult {
  ok: boolean;
  status: PlayBillingPurchaseStatus;
  purchaseToken?: string;
  orderId?: string;
  packageName?: string;
  error?: string;
}

export interface PlayBillingBridge {
  isAvailable?: () => boolean;
  connect?: () => Promise<{ ok: boolean; error?: string }>;
  queryProducts?: (productIds: PlayProductId[]) => Promise<PlayStoreLocalizedProduct[]>;
  launchPurchase?: (params: {
    productId: PlayProductId;
    obfuscatedAccountId: string;
  }) => Promise<PlayBillingBridgeResult>;
  restorePurchases?: () => Promise<
    Array<{
      productId: PlayProductId;
      purchaseToken: string;
      orderId?: string;
      packageName?: string;
    }>
  >;
  // Legacy single-method support already referenced by Android shell drafts
  purchaseSku?: (sku: string) => Promise<{
    ok: boolean;
    purchaseToken?: string;
    orderId?: string;
    error?: string;
  }>;
}

export interface VerifiedPlayPurchaseResponse {
  ok: boolean;
  status: PlayBillingPurchaseStatus;
  delivered: boolean;
  orderId?: string;
  productId?: PlayProductId;
  message: string;
  reward?: {
    crystalsGranted: number;
    goldGranted: number;
    cosmeticId: string | null;
    cosmeticLabel: string | null;
    seasonPassId: string | null;
  };
}

export interface PlayBillingTransactionItem {
  txId: string;
  orderId: string;
  productId: PlayProductId;
  kind: PlayBillingProductConfig['kind'];
  status: string;
  delivered: boolean;
  reward: {
    crystalsGranted: number;
    goldGranted: number;
    cosmeticId: string | null;
    cosmeticLabel: string | null;
    seasonPassId: string | null;
  };
  createdAt: number;
}

function getBridge(): PlayBillingBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { DarkoriaPlayBilling?: PlayBillingBridge };
  return w.DarkoriaPlayBilling ?? null;
}

async function getIdToken(): Promise<string | null> {
  try {
    return (await auth.currentUser?.getIdToken()) ?? null;
  } catch {
    return null;
  }
}

export function isPlayBillingBridgeAvailable(): boolean {
  const bridge = getBridge();
  if (!bridge) return false;
  if (typeof bridge.isAvailable === 'function') {
    return Boolean(bridge.isAvailable());
  }
  return Boolean(bridge.launchPurchase || bridge.purchaseSku);
}

/**
 * Establishes or retries connection to the native Android Google Play Billing bridge.
 */
export async function connectPlayBilling(): Promise<{
  connected: boolean;
  error?: string;
}> {
  const bridge = getBridge();
  if (!bridge) {
    return {
      connected: false,
      error: 'Ponte nativa Google Play Billing não detectada (abra no aplicativo Android oficial).',
    };
  }
  if (typeof bridge.connect === 'function') {
    try {
      const res = await bridge.connect();
      return { connected: Boolean(res?.ok), error: res?.error };
    } catch (err) {
      return {
        connected: false,
        error: err instanceof Error ? err.message : 'Falha ao conectar com a Google Play.',
      };
    }
  }
  return { connected: isPlayBillingBridgeAvailable() };
}

/**
 * Fetches admin-configured catalog metadata from backend and merges real Google Play prices
 * returned by the Android bridge. Prices are NEVER invented or hardcoded.
 */
export async function fetchOfficialPlayCatalog(): Promise<{
  serverConfigured: boolean;
  products: PlayBillingProductConfig[];
  localizedPrices: Record<string, PlayStoreLocalizedProduct>;
}> {
  let products = createDefaultPlayBillingCatalog();
  let serverConfigured = false;

  try {
    const res = await fetch(apiUrl('/api/play-billing/catalog'));
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        configured?: boolean;
        products?: PlayBillingProductConfig[];
      };
      if (data.ok && Array.isArray(data.products)) {
        products = data.products;
        serverConfigured = Boolean(data.configured);
      }
    }
  } catch {
    // Keep structural catalog with no invented prices
  }

  const localizedPrices: Record<string, PlayStoreLocalizedProduct> = {};
  const bridge = getBridge();
  if (bridge?.queryProducts) {
    try {
      const queried = await bridge.queryProducts([...OFFICIAL_PLAY_PRODUCT_IDS]);
      for (const item of queried) {
        localizedPrices[item.productId] = item;
      }
    } catch {
      // Leave localized prices empty when bridge query fails
    }
  }

  return { serverConfigured, products, localizedPrices };
}

/**
 * Executes an official Google Play Billing purchase via the Android bridge and sends
 * the purchaseToken to the server for authoritative verification BEFORE delivering items.
 */
export async function purchaseOfficialPlayProduct(
  productId: PlayProductId
): Promise<VerifiedPlayPurchaseResponse> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      status: 'ERROR',
      delivered: false,
      message: 'Faça login na sua conta Darkoria antes de realizar uma compra.',
    };
  }

  const bridge = getBridge();
  if (!bridge || (!bridge.launchPurchase && !bridge.purchaseSku)) {
    return {
      ok: false,
      status: 'UNAVAILABLE',
      delivered: false,
      message:
        'Google Play Billing disponível apenas no aplicativo Android oficial instalado pela Play Store.',
    };
  }

  let bridgeRes: PlayBillingBridgeResult;
  try {
    if (bridge.launchPurchase) {
      bridgeRes = await bridge.launchPurchase({
        productId,
        obfuscatedAccountId: user.uid,
      });
    } else {
      const legacy = await bridge.purchaseSku!(productId);
      bridgeRes = legacy.ok && legacy.purchaseToken
        ? {
            ok: true,
            status: 'PURCHASED',
            purchaseToken: legacy.purchaseToken,
            orderId: legacy.orderId,
          }
        : {
            ok: false,
            status: 'CANCELED',
            error: legacy.error,
          };
    }
  } catch (err) {
    return {
      ok: false,
      status: 'ERROR',
      delivered: false,
      message: err instanceof Error ? err.message : 'Falha de comunicação com a Google Play.',
    };
  }

  if (bridgeRes.status === 'CANCELED') {
    return {
      ok: false,
      status: 'CANCELED',
      delivered: false,
      message: 'Compra cancelada.',
    };
  }
  if (bridgeRes.status === 'DECLINED') {
    return {
      ok: false,
      status: 'DECLINED',
      delivered: false,
      message: bridgeRes.error ?? 'Pagamento recusado pela Google Play.',
    };
  }
  if (!bridgeRes.purchaseToken) {
    return {
      ok: false,
      status: 'ERROR',
      delivered: false,
      message: bridgeRes.error ?? 'Recibo da Google Play ausente.',
    };
  }

  const idToken = await getIdToken();
  if (!idToken) {
    return {
      ok: false,
      status: 'ERROR',
      delivered: false,
      message: 'Não foi possível autenticar sua conta no servidor.',
    };
  }

  try {
    const res = await fetch(apiUrl('/api/play-billing/verify'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        productId,
        purchaseToken: bridgeRes.purchaseToken,
        orderId: bridgeRes.orderId,
        packageName: bridgeRes.packageName,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<VerifiedPlayPurchaseResponse> & {
      message?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        status: data.status ?? 'ERROR',
        delivered: false,
        message: data.message ?? 'Não foi possível validar a compra no servidor.',
      };
    }
    return {
      ok: Boolean(data.ok),
      status: (data.status as PlayBillingPurchaseStatus) ?? 'PURCHASED',
      delivered: Boolean(data.delivered),
      orderId: data.orderId,
      productId,
      reward: data.reward,
      message: data.message ?? 'Compra processada.',
    };
  } catch {
    return {
      ok: false,
      status: 'ERROR',
      delivered: false,
      message: 'Falha de conexão com o servidor de validação. Sua compra será verificada ao reconectar.',
    };
  }
}

export async function restoreOfficialPlayPurchases(): Promise<{
  ok: boolean;
  message: string;
  restoredCount: number;
  pendingCount: number;
}> {
  const idToken = await getIdToken();
  if (!idToken) {
    return {
      ok: false,
      message: 'Faça login para recuperar suas compras.',
      restoredCount: 0,
      pendingCount: 0,
    };
  }

  // Ask native bridge for any unverified/unconsumed purchases first
  const bridge = getBridge();
  if (bridge?.restorePurchases) {
    try {
      const nativePurchases = await bridge.restorePurchases();
      for (const np of nativePurchases) {
        await fetch(apiUrl('/api/play-billing/verify'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(np),
        }).catch(() => undefined);
      }
    } catch {
      // Proceed to server-side ledger recovery
    }
  }

  try {
    const res = await fetch(apiUrl('/api/play-billing/restore'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      return {
        ok: false,
        message: 'Falha ao recuperar compras no servidor.',
        restoredCount: 0,
        pendingCount: 0,
      };
    }
    const data = (await res.json()) as {
      owned?: unknown[];
      pending?: unknown[];
    };
    const restoredCount = Array.isArray(data.owned) ? data.owned.length : 0;
    const pendingCount = Array.isArray(data.pending) ? data.pending.length : 0;
    return {
      ok: true,
      restoredCount,
      pendingCount,
      message:
        restoredCount > 0 || pendingCount > 0
          ? `Recuperação concluída: ${restoredCount} item(ns) ativos e ${pendingCount} pendente(s).`
          : 'Nenhuma compra permanente ou pendente encontrada para esta conta.',
    };
  } catch {
    return {
      ok: false,
      message: 'Erro de conexão ao recuperar compras.',
      restoredCount: 0,
      pendingCount: 0,
    };
  }
}

export async function fetchOfficialPlayHistory(): Promise<PlayBillingTransactionItem[]> {
  const idToken = await getIdToken();
  if (!idToken) return [];
  try {
    const res = await fetch(apiUrl('/api/play-billing/history'), {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { transactions?: PlayBillingTransactionItem[] };
    return Array.isArray(data.transactions) ? data.transactions : [];
  } catch {
    return [];
  }
}
