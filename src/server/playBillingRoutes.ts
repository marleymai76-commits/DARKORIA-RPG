import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import {
  createDefaultPlayBillingCatalog,
  isForbiddenDragonOrEggProduct,
  isOfficialPlayProductId,
  type PlayBillingProductConfig,
  type PlayProductId,
} from '../data/playBillingCatalog.ts';
import { isAdminEmail } from './adminAuth.ts';
import {
  isIncomingAuthoritative,
  mergeEntriesById,
  resolveIncomingSavedAt,
  stateFileSavedAt,
  type SnapshotRestoreMeta,
} from './snapshotMerge.ts';


export type PlayPurchaseStatus =
  | 'PURCHASED'
  | 'PENDING'
  | 'CANCELED'
  | 'REFUNDED'
  | 'REVOKED'
  | 'FAILED';

export interface PlayBillingRewardGrant {
  crystalsGranted: number;
  goldGranted: number;
  cosmeticId: string | null;
  cosmeticLabel: string | null;
  seasonPassId: string | null;
}

export interface PlayBillingTransactionRecord {
  txId: string;
  orderId: string;
  tokenHash: string;
  uid: string;
  email: string;
  packageName: string;
  productId: PlayProductId;
  kind: PlayBillingProductConfig['kind'];
  status: PlayPurchaseStatus;
  delivered: boolean;
  consumed: boolean;
  acknowledged: boolean;
  reward: PlayBillingRewardGrant;
  createdAt: number;
  updatedAt: number;
  refundedAt?: number;
  revocationReason?: string;
}

export interface PlayBillingAuditEntry {
  id: string;
  timestamp: number;
  event:
    | 'VERIFY_APPROVED'
    | 'VERIFY_PENDING'
    | 'VERIFY_CANCELED'
    | 'VERIFY_DUPLICATE'
    | 'VERIFY_ERROR'
    | 'VERIFY_ACK_FAILED'
    | 'RESTORE'
    | 'REFUND'
    | 'RTDN'
    | 'PRODUCT_CONFIG_UPDATED'
    | 'FORBIDDEN_PRODUCT_BLOCKED';
  uid: string;
  productId?: string;
  orderId?: string;
  details: string;
}

export interface GooglePlayApiProductState {
  /** 0 = Purchased, 1 = Canceled, 2 = Pending */
  purchaseState: 0 | 1 | 2;
  /** 0 = Yet to be consumed, 1 = Consumed */
  consumptionState?: 0 | 1;
  /** 0 = Yet to be acknowledged, 1 = Acknowledged */
  acknowledgementState?: 0 | 1;
  orderId?: string;
  purchaseTimeMillis?: string;
  obfuscatedExternalAccountId?: string;
  regionCode?: string;
}

export interface GooglePlayVerifierAdapter {
  isConfigured(): boolean;
  getPackageName(): string;
  verifyProductPurchase(params: {
    packageName: string;
    productId: PlayProductId;
    purchaseToken: string;
  }): Promise<GooglePlayApiProductState>;
  consumeProductPurchase(params: {
    packageName: string;
    productId: PlayProductId;
    purchaseToken: string;
  }): Promise<boolean>;
  acknowledgeProductPurchase(params: {
    packageName: string;
    productId: PlayProductId;
    purchaseToken: string;
  }): Promise<boolean>;
}

export interface PlayBillingRouteOptions {
  verifyFirebaseIdToken: (
    idToken: string
  ) => Promise<{ uid: string; email?: string; emailVerified?: boolean } | null>;
  /** Set to null to keep state strictly in memory (unit tests). */
  persistLedgerPath?: string | null;
  /** Optional verifier adapter override for unit tests. */
  verifier?: GooglePlayVerifierAdapter;
  /** Optional package name override. */
  packageName?: string;
  /** Optional RTDN token override. */
  rtdnToken?: string;
  /** Optional server-side hook invoked when a real Play purchase is verified and delivered. */
  onPurchaseConfirmed?: (tx: PlayBillingTransactionRecord) => void;
  /** Optional server-side hook invoked when a purchase is refunded/revoked. */
  onRefundRecorded?: (tx: PlayBillingTransactionRecord) => void;
}

interface PersistedPlayBillingState {
  version: 1;
  /** Idade do estado p/ mescla de snapshot (A1); legado usa mtime. */
  savedAt?: number;
  products: PlayBillingProductConfig[];
  transactions: PlayBillingTransactionRecord[];
  auditLogs: PlayBillingAuditEntry[];
}

interface ServiceAccountJson {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

const MAX_TRANSACTIONS = 10_000;
const MAX_AUDIT_LOGS = 2_000;

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function resolveDefaultLedgerPath(): string {
  const custom = process.env.DARKORIA_PLAY_BILLING_LEDGER_PATH?.trim();
  if (custom) return path.resolve(custom);
  const dataDir = process.env.DARKORIA_DATA_DIR?.trim();
  if (dataDir) return path.resolve(dataDir, 'play_billing_ledger.json');
  return path.resolve(process.cwd(), '.data', 'play_billing_ledger.json');
}

function loadServiceAccountFromEnv(): ServiceAccountJson | null {
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ServiceAccountJson>;
    if (
      typeof parsed.client_email === 'string' &&
      parsed.client_email.includes('@') &&
      typeof parsed.private_key === 'string' &&
      parsed.private_key.includes('BEGIN')
    ) {
      return {
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, '\n'),
        token_uri:
          typeof parsed.token_uri === 'string'
            ? parsed.token_uri
            : 'https://oauth2.googleapis.com/token',
      };
    }
  } catch {
    return null;
  }
  return null;
}

function createGooglePlayRestVerifier(packageNameOverride?: string): GooglePlayVerifierAdapter {
  let cachedToken: { accessToken: string; expiresAtMs: number } | null = null;

  const getPackageName = (): string =>
    (packageNameOverride ?? process.env.GOOGLE_PLAY_PACKAGE_NAME ?? '').trim();

  const getAccessToken = async (sa: ServiceAccountJson): Promise<string> => {
    const nowSec = Math.floor(Date.now() / 1000);
    if (cachedToken && cachedToken.expiresAtMs > Date.now() + 60_000) {
      return cachedToken.accessToken;
    }

    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: sa.token_uri ?? 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600,
      })
    ).toString('base64url');
    const signingInput = `${header}.${payload}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    const signature = signer.sign(sa.private_key, 'base64url');
    const assertion = `${signingInput}.${signature}`;

    const tokenRes = await fetch(sa.token_uri ?? 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });

    if (!tokenRes.ok) {
      throw new Error(`google_oauth_failed_${tokenRes.status}`);
    }
    const tokenData = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    if (!tokenData.access_token) {
      throw new Error('google_oauth_missing_token');
    }
    cachedToken = {
      accessToken: tokenData.access_token,
      expiresAtMs: Date.now() + (Number(tokenData.expires_in) || 3500) * 1000,
    };
    return cachedToken.accessToken;
  };

  return {
    isConfigured() {
      return Boolean(getPackageName() && loadServiceAccountFromEnv());
    },
    getPackageName,
    async verifyProductPurchase({ packageName, productId, purchaseToken }) {
      const sa = loadServiceAccountFromEnv();
      if (!sa) throw new Error('google_play_not_configured');
      const accessToken = await getAccessToken(sa);
      const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
        packageName
      )}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(
        purchaseToken
      )}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) {
        throw new Error(`google_play_api_error_${res.status}`);
      }
      return (await res.json()) as GooglePlayApiProductState;
    },
    async consumeProductPurchase({ packageName, productId, purchaseToken }) {
      const sa = loadServiceAccountFromEnv();
      if (!sa) return false;
      const accessToken = await getAccessToken(sa);
      const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
        packageName
      )}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(
        purchaseToken
      )}:consume`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      return res.ok;
    },
    async acknowledgeProductPurchase({ packageName, productId, purchaseToken }) {
      const sa = loadServiceAccountFromEnv();
      if (!sa) return false;
      const accessToken = await getAccessToken(sa);
      const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
        packageName
      )}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(
        purchaseToken
      )}:acknowledge`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      return res.ok;
    },
  };
}

function parseState(rawInput: unknown): PersistedPlayBillingState {
  const fallback: PersistedPlayBillingState = {
    version: 1,
    products: createDefaultPlayBillingCatalog(),
    transactions: [],
    auditLogs: [],
  };
  try {
    const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Partial<PersistedPlayBillingState>;
    const defaultProducts = createDefaultPlayBillingCatalog();
    const productMap = new Map(defaultProducts.map((p) => [p.productId, p]));
    if (Array.isArray(raw.products)) {
      for (const p of raw.products) {
        if (p && typeof p.productId === 'string' && isOfficialPlayProductId(p.productId)) {
          const base = productMap.get(p.productId)!;
          productMap.set(p.productId, {
            ...base,
            title: typeof p.title === 'string' && p.title.trim() ? p.title.trim().slice(0, 80) : base.title,
            description:
              typeof p.description === 'string' && p.description.trim()
                ? p.description.trim().slice(0, 240)
                : base.description,
            crystalsAmount: Math.max(0, Math.round(Number(p.crystalsAmount) || 0)),
            goldAmount: Math.max(0, Math.round(Number(p.goldAmount) || 0)),
            cosmeticLabel:
              typeof p.cosmeticLabel === 'string' ? p.cosmeticLabel.trim().slice(0, 80) : base.cosmeticLabel,
            seasonId: typeof p.seasonId === 'string' ? p.seasonId.trim().slice(0, 64) : base.seasonId,
            active: typeof p.active === 'boolean' ? p.active : base.active,
            updatedAt: Number.isFinite(Number(p.updatedAt)) ? Number(p.updatedAt) : base.updatedAt,
          });
        }
      }
    }
    return {
      version: 1,
      savedAt:
        typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) && raw.savedAt > 0
          ? raw.savedAt
          : undefined,
      products: Array.from(productMap.values()),
      transactions: Array.isArray(raw.transactions)
        ? raw.transactions.slice(0, MAX_TRANSACTIONS)
        : [],
      auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs.slice(0, MAX_AUDIT_LOGS) : [],
    };
  } catch {
    return fallback;
  }
}

function loadState(ledgerPath: string | null): PersistedPlayBillingState {
  if (!ledgerPath || !fs.existsSync(ledgerPath)) return parseState(null);
  try {
    const parsed = parseState(JSON.parse(fs.readFileSync(ledgerPath, 'utf8')));
    parsed.savedAt = stateFileSavedAt(ledgerPath, parsed.savedAt) || undefined;
    return parsed;
  } catch {
    return parseState(null);
  }
}

function saveStateAtomic(ledgerPath: string | null, state: PersistedPlayBillingState): void {
  if (!ledgerPath) return;
  try {
    const dir = path.dirname(ledgerPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${ledgerPath}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, ledgerPath);
  } catch {
    // Best-effort atomic write
  }
}

export interface PlayBillingController {
  getSnapshotState: () => unknown;
  restoreSnapshotState: (raw: unknown, meta?: SnapshotRestoreMeta) => void;
}

export function registerPlayBillingRoutes(
  app: Express,
  options: PlayBillingRouteOptions
): PlayBillingController {
  const ledgerPath =
    options.persistLedgerPath === null
      ? null
      : options.persistLedgerPath ??
        (process.env.NODE_ENV === 'test' ? null : resolveDefaultLedgerPath());

  const verifier = options.verifier ?? createGooglePlayRestVerifier(options.packageName);
  const state = loadState(ledgerPath);

  const persist = (preserveSavedAt = false) => {
    if (!preserveSavedAt) state.savedAt = Date.now();
    saveStateAtomic(ledgerPath, state);
  };

  const pushAudit = (entry: Omit<PlayBillingAuditEntry, 'id' | 'timestamp'>): PlayBillingAuditEntry => {
    const full: PlayBillingAuditEntry = {
      id: `pba_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: Date.now(),
      ...entry,
    };
    state.auditLogs.unshift(full);
    if (state.auditLogs.length > MAX_AUDIT_LOGS) {
      state.auditLogs.length = MAX_AUDIT_LOGS;
    }
    return full;
  };

  const getProduct = (productId: string): PlayBillingProductConfig | null =>
    state.products.find((p) => p.productId === productId) ?? null;

  const requireAuth = async (
    req: Request,
    res: Response
  ): Promise<{ uid: string; email: string; emailVerified: boolean } | null> => {
    const authHeader = String(req.headers.authorization ?? '').trim();
    if (!authHeader.toLowerCase().startsWith('bearer ') || authHeader.length < 20) {
      res.status(401).json({
        ok: false,
        error: 'auth_required',
        message: 'Faça login na sua conta Darkoria para acessar as compras.',
      });
      return null;
    }
    const token = authHeader.slice(7).trim();
    const decoded = await options.verifyFirebaseIdToken(token);
    if (!decoded?.uid) {
      res.status(401).json({
        ok: false,
        error: 'invalid_auth_token',
        message: 'Sessão inválida ou expirada.',
      });
      return null;
    }
    return {
      uid: decoded.uid,
      email: String(decoded.email ?? '').toLowerCase(),
      emailVerified: Boolean(decoded.emailVerified),
    };
  };

  const requireAdmin = async (
    req: Request,
    res: Response
  ): Promise<{ uid: string; email: string } | null> => {
    const user = await requireAuth(req, res);
    if (!user) return null;
    if (!isAdminEmail(user.email) || !user.emailVerified) {
      res.status(403).json({
        ok: false,
        error: 'admin_only',
        message: 'Acesso restrito ao administrador verificado.',
      });
      return null;
    }
    return { uid: user.uid, email: user.email };
  };

  // --- PUBLIC CATALOG ---
  app.get('/api/play-billing/catalog', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: verifier.isConfigured(),
      packageNameConfigured: Boolean(verifier.getPackageName()),
      products: state.products.filter((p) => p.active),
    });
  });

  // --- USER TRANSACTION HISTORY ---
  app.get('/api/play-billing/history', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const txs = state.transactions
      .filter((t) => t.uid === user.uid)
      .slice(0, 50)
      .map(({ tokenHash: _omit, ...rest }) => rest);
    res.json({ ok: true, transactions: txs });
  });

  // --- VERIFY GOOGLE PLAY PURCHASE ---
  app.post('/api/play-billing/verify', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
    const purchaseToken = typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
    const requestedPkg = typeof body.packageName === 'string' ? body.packageName.trim() : '';
    const clientOrderId = typeof body.orderId === 'string' ? body.orderId.trim().slice(0, 128) : '';

    if (isForbiddenDragonOrEggProduct(productId)) {
      pushAudit({
        event: 'FORBIDDEN_PRODUCT_BLOCKED',
        uid: user.uid,
        productId,
        details: 'Tentativa bloqueada de comprar ovo ou dragão ancestral.',
      });
      persist();
      res.status(403).json({
        ok: false,
        error: 'forbidden_product',
        message: 'Ovos e dragões ancestrais não podem ser vendidos como produtos pagos.',
      });
      return;
    }

    if (!isOfficialPlayProductId(productId) || purchaseToken.length < 8 || purchaseToken.length > 512) {
      pushAudit({
        event: 'VERIFY_ERROR',
        uid: user.uid,
        productId,
        details: 'Payload de compra inválido.',
      });
      persist();
      res.status(400).json({
        ok: false,
        error: 'invalid_purchase_payload',
        message: 'Dados da compra Google Play inválidos.',
      });
      return;
    }

    const product = getProduct(productId);
    if (!product || !product.active) {
      res.status(404).json({
        ok: false,
        error: 'product_not_available',
        message: 'Produto indisponível no catálogo oficial.',
      });
      return;
    }

    if (!verifier.isConfigured()) {
      pushAudit({
        event: 'VERIFY_ERROR',
        uid: user.uid,
        productId,
        details: 'Credenciais Google Play Developer API não configuradas no servidor.',
      });
      persist();
      res.status(503).json({
        ok: false,
        error: 'google_play_not_configured',
        message:
          'Google Play Developer API ainda não configurada neste servidor. Configure GOOGLE_PLAY_PACKAGE_NAME e GOOGLE_PLAY_SERVICE_ACCOUNT_JSON.',
      });
      return;
    }

    const expectedPackage = verifier.getPackageName();
    if (requestedPkg && requestedPkg !== expectedPackage) {
      pushAudit({
        event: 'VERIFY_ERROR',
        uid: user.uid,
        productId,
        details: `PackageName divergente: recebido=${requestedPkg}`,
      });
      persist();
      res.status(400).json({
        ok: false,
        error: 'package_name_mismatch',
        message: 'Pacote Android não corresponde ao aplicativo oficial DARKORIA.',
      });
      return;
    }

    const tokenHash = sha256(purchaseToken);
    const existingByToken = state.transactions.find((t) => t.tokenHash === tokenHash);
    if (existingByToken && existingByToken.delivered) {
      pushAudit({
        event: 'VERIFY_DUPLICATE',
        uid: user.uid,
        productId,
        orderId: existingByToken.orderId,
        details: 'Tentativa duplicada de entrega bloqueada (token já entregue).',
      });
      persist();
      res.status(409).json({
        ok: false,
        error: 'duplicate_purchase_token',
        message: 'Esta compra já foi validada e entregue anteriormente.',
      });
      return;
    }

    // Non-consumable / active season pass ownership guard
    if (product.kind === 'non_consumable' || product.kind === 'season_pass') {
      const alreadyOwned = state.transactions.find(
        (t) =>
          t.uid === user.uid &&
          t.productId === productId &&
          t.status === 'PURCHASED' &&
          t.delivered &&
          (product.kind === 'non_consumable' || t.reward.seasonPassId === product.seasonId)
      );
      if (alreadyOwned) {
        pushAudit({
          event: 'VERIFY_DUPLICATE',
          uid: user.uid,
          productId,
          orderId: alreadyOwned.orderId,
          details: 'Item não consumível ou passe da temporada já pertence à conta.',
        });
        persist();
        res.status(409).json({
          ok: false,
          error: 'already_owned',
          message: 'Este item permanente ou passe de temporada já está ativo nesta conta.',
        });
        return;
      }
    }

    let playState: GooglePlayApiProductState;
    try {
      playState = await verifier.verifyProductPurchase({
        packageName: expectedPackage,
        productId,
        purchaseToken,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'google_play_connection_error';
      pushAudit({
        event: 'VERIFY_ERROR',
        uid: user.uid,
        productId,
        details: `Falha ao consultar Google Play Developer API: ${msg}`,
      });
      persist();
      res.status(502).json({
        ok: false,
        error: 'google_play_verification_failed',
        message: 'Falha ao confirmar a compra com a Google Play. Tente novamente.',
      });
      return;
    }

    // Account binding check when Google returns obfuscatedExternalAccountId
    if (
      playState.obfuscatedExternalAccountId &&
      playState.obfuscatedExternalAccountId !== sha256(user.uid).slice(0, 32) &&
      playState.obfuscatedExternalAccountId !== user.uid
    ) {
      pushAudit({
        event: 'VERIFY_ERROR',
        uid: user.uid,
        productId,
        details: 'Compra vinculada a outra conta (obfuscatedExternalAccountId divergente).',
      });
      persist();
      res.status(403).json({
        ok: false,
        error: 'account_mismatch',
        message: 'Esta compra pertence a outra conta Google/Darkoria.',
      });
      return;
    }

    const orderId = playState.orderId || clientOrderId || `GPA.${Date.now()}`;
    const now = Date.now();

    if (playState.purchaseState === 2) {
      const pendingTx: PlayBillingTransactionRecord = existingByToken ?? {
        txId: `pbtx_${now}_${crypto.randomBytes(4).toString('hex')}`,
        orderId,
        tokenHash,
        uid: user.uid,
        email: user.email,
        packageName: expectedPackage,
        productId,
        kind: product.kind,
        status: 'PENDING',
        delivered: false,
        consumed: false,
        acknowledged: false,
        reward: {
          crystalsGranted: 0,
          goldGranted: 0,
          cosmeticId: null,
          cosmeticLabel: null,
          seasonPassId: null,
        },
        createdAt: now,
        updatedAt: now,
      };
      pendingTx.status = 'PENDING';
      pendingTx.updatedAt = now;
      if (!existingByToken) {
        state.transactions.unshift(pendingTx);
      }
      pushAudit({
        event: 'VERIFY_PENDING',
        uid: user.uid,
        productId,
        orderId,
        details: 'Pagamento pendente na Google Play. Aguardando confirmação para entrega.',
      });
      persist();
      res.status(202).json({
        ok: true,
        status: 'PENDING',
        delivered: false,
        orderId,
        productId,
        message: 'Compra pendente de confirmação na Google Play. Os itens serão entregues assim que o pagamento for aprovado.',
      });
      return;
    }

    if (playState.purchaseState === 1) {
      pushAudit({
        event: 'VERIFY_CANCELED',
        uid: user.uid,
        productId,
        orderId,
        details: 'Compra cancelada ou recusada pela Google Play.',
      });
      persist();
      res.status(402).json({
        ok: false,
        status: 'CANCELED',
        error: 'purchase_canceled',
        message: 'Compra cancelada ou não aprovada pela Google Play.',
      });
      return;
    }

    // PURCHASED (purchaseState === 0)
    const reward: PlayBillingRewardGrant = {
      crystalsGranted: product.crystalsAmount,
      goldGranted: product.goldAmount,
      cosmeticId: product.kind === 'non_consumable' ? product.cosmeticId ?? null : null,
      cosmeticLabel: product.kind === 'non_consumable' ? product.cosmeticLabel ?? null : null,
      seasonPassId: product.kind === 'season_pass' ? product.seasonId ?? null : null,
    };

    let consumed = false;
    let acknowledged = false;
    if (product.kind === 'consumable') {
      consumed = await verifier
        .consumeProductPurchase({ packageName: expectedPackage, productId, purchaseToken })
        .catch(() => false);
      acknowledged = consumed;
    } else {
      acknowledged = await verifier
        .acknowledgeProductPurchase({ packageName: expectedPackage, productId, purchaseToken })
        .catch(() => false);
    }

    const ackOk = product.kind === 'consumable' ? consumed : acknowledged;
    if (!ackOk) {
      const pendingTx: PlayBillingTransactionRecord = existingByToken ?? {
        txId: `pbtx_${now}_${crypto.randomBytes(4).toString('hex')}`,
        orderId,
        tokenHash,
        uid: user.uid,
        email: user.email,
        packageName: expectedPackage,
        productId,
        kind: product.kind,
        status: 'PENDING',
        delivered: false,
        consumed,
        acknowledged,
        reward,
        createdAt: now,
        updatedAt: now,
      };
      pendingTx.status = 'PENDING';
      pendingTx.delivered = false;
      pendingTx.consumed = consumed;
      pendingTx.acknowledged = acknowledged;
      pendingTx.updatedAt = now;
      if (!existingByToken) {
        state.transactions.unshift(pendingTx);
        if (state.transactions.length > MAX_TRANSACTIONS) {
          state.transactions.length = MAX_TRANSACTIONS;
        }
      }
      pushAudit({
        event: 'VERIFY_ACK_FAILED',
        uid: user.uid,
        productId,
        orderId,
        details: `Falha ao confirmar/consumir token no Google Play (consumed=${consumed}, acknowledged=${acknowledged}). Entrega adiada para nova tentativa.`,
      });
      persist();
      res.status(503).json({
        ok: false,
        status: 'PENDING',
        delivered: false,
        error: 'play_ack_failed',
        message: 'Não foi possível confirmar a transação no Google Play agora. Tente novamente em instantes.',
      });
      return;
    }

    const approvedTx: PlayBillingTransactionRecord = existingByToken ?? {
      txId: `pbtx_${now}_${crypto.randomBytes(4).toString('hex')}`,
      orderId,
      tokenHash,
      uid: user.uid,
      email: user.email,
      packageName: expectedPackage,
      productId,
      kind: product.kind,
      status: 'PURCHASED',
      delivered: true,
      consumed,
      acknowledged,
      reward,
      createdAt: now,
      updatedAt: now,
    };
    approvedTx.status = 'PURCHASED';
    approvedTx.delivered = true;
    approvedTx.consumed = consumed;
    approvedTx.acknowledged = acknowledged;
    approvedTx.reward = reward;
    approvedTx.updatedAt = now;
    if (!existingByToken) {
      state.transactions.unshift(approvedTx);
      if (state.transactions.length > MAX_TRANSACTIONS) {
        state.transactions.length = MAX_TRANSACTIONS;
      }
    }

    pushAudit({
      event: 'VERIFY_APPROVED',
      uid: user.uid,
      productId,
      orderId,
      details: `Compra aprovada e entregue (consumed=${consumed}, acknowledged=${acknowledged}).`,
    });
    options.onPurchaseConfirmed?.(approvedTx);
    persist();

    res.json({
      ok: true,
      status: 'PURCHASED',
      delivered: true,
      orderId,
      productId,
      consumed,
      acknowledged,
      reward,
      verifiedAt: now,
      message: 'Compra confirmada pela Google Play e entregue na sua conta!',
    });
  });

  // --- RESTORE PURCHASES ---
  app.post('/api/play-billing/restore', async (req: Request, res: Response) => {
    const user = await requireAuth(req, res);
    if (!user) return;

    const owned = state.transactions
      .filter(
        (t) =>
          t.uid === user.uid &&
          t.status === 'PURCHASED' &&
          t.delivered &&
          (t.kind === 'non_consumable' || t.kind === 'season_pass')
      )
      .map(({ tokenHash: _omit, ...rest }) => rest);

    const pending = state.transactions
      .filter((t) => t.uid === user.uid && t.status === 'PENDING')
      .map(({ tokenHash: _omit, ...rest }) => rest);

    pushAudit({
      event: 'RESTORE',
      uid: user.uid,
      details: `Recuperação concluída: ${owned.length} itens permanentes/passe, ${pending.length} pendentes.`,
    });
    persist();

    res.json({
      ok: true,
      owned,
      pending,
    });
  });

  // --- REAL-TIME DEVELOPER NOTIFICATIONS (RTDN) WEBHOOK ---
  app.post('/api/play-billing/rtdn', (req: Request, res: Response) => {
    const expectedToken = (options.rtdnToken ?? process.env.GOOGLE_PLAY_RTDN_TOKEN ?? '').trim();
    const providedToken = String(req.headers['x-rtdn-token'] ?? req.query.token ?? '').trim();

    if (!expectedToken) {
      res.status(503).json({ ok: false, error: 'rtdn_not_configured' });
      return;
    }
    if (!providedToken || !safeTimingEqual(expectedToken, providedToken)) {
      res.status(401).json({ ok: false, error: 'invalid_rtdn_token' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const purchaseToken = typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
    const notificationType = String(body.notificationType ?? '').toUpperCase();
    const tokenHash = purchaseToken ? sha256(purchaseToken) : '';

    const tx = state.transactions.find(
      (t) => (tokenHash && t.tokenHash === tokenHash) || (orderId && t.orderId === orderId)
    );
    if (!tx) {
      pushAudit({
        event: 'RTDN',
        uid: 'system',
        orderId: orderId || undefined,
        details: `Notificação RTDN recebida (${notificationType}) sem transação correspondente.`,
      });
      persist();
      res.json({ ok: true, matched: false });
      return;
    }

    const now = Date.now();
    if (notificationType === 'VOIDED' || notificationType === 'REFUNDED') {
      tx.status = 'REFUNDED';
      tx.refundedAt = now;
      tx.revocationReason = notificationType;
      tx.updatedAt = now;
    } else if (notificationType === 'REVOKED') {
      tx.status = 'REVOKED';
      tx.refundedAt = now;
      tx.revocationReason = 'REVOKED';
      tx.updatedAt = now;
    } else if (notificationType === 'CANCELED') {
      tx.status = 'CANCELED';
      tx.updatedAt = now;
    }

    pushAudit({
      event: 'RTDN',
      uid: tx.uid,
      productId: tx.productId,
      orderId: tx.orderId,
      details: `RTDN processada: ${notificationType}`,
    });
    if (tx.status === 'REFUNDED' || tx.status === 'REVOKED') {
      options.onRefundRecorded?.(tx);
    }
    persist();

    res.json({ ok: true, matched: true, status: tx.status });
  });

  // --- ADMIN ROUTES ---
  app.get('/api/admin/play-billing/overview', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const total = state.transactions.length;
    const approved = state.transactions.filter((t) => t.status === 'PURCHASED').length;
    const pending = state.transactions.filter((t) => t.status === 'PENDING').length;
    const refunded = state.transactions.filter(
      (t) => t.status === 'REFUNDED' || t.status === 'REVOKED'
    ).length;
    const duplicatesBlocked = state.auditLogs.filter((a) => a.event === 'VERIFY_DUPLICATE').length;
    const failures = state.auditLogs.filter((a) => a.event === 'VERIFY_ERROR').length;
    const uniqueBuyers = new Set(
      state.transactions.filter((t) => t.status === 'PURCHASED').map((t) => t.uid)
    ).size;

    res.json({
      ok: true,
      configured: verifier.isConfigured(),
      packageName: verifier.getPackageName() || null,
      metrics: {
        total,
        approved,
        pending,
        refunded,
        duplicatesBlocked,
        failures,
        uniqueBuyers,
      },
    });
  });

  app.get('/api/admin/play-billing/transactions', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const statusFilter = String(req.query.status ?? '').toUpperCase();
    const productFilter = String(req.query.productId ?? '').trim();
    const uidFilter = String(req.query.uid ?? '').trim();

    const filtered = state.transactions
      .filter((t) => (!statusFilter || t.status === statusFilter))
      .filter((t) => (!productFilter || t.productId === productFilter))
      .filter((t) => (!uidFilter || t.uid === uidFilter))
      .slice(0, 200)
      .map(({ tokenHash: _omit, ...rest }) => rest);

    res.json({ ok: true, transactions: filtered });
  });

  app.get('/api/admin/play-billing/buyers', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const byUid = new Map<
      string,
      {
        uid: string;
        email: string;
        purchasesCount: number;
        refundsCount: number;
        totalCrystals: number;
        totalGold: number;
        lastPurchaseAt: number;
      }
    >();

    for (const tx of state.transactions) {
      const existing = byUid.get(tx.uid) ?? {
        uid: tx.uid,
        email: tx.email,
        purchasesCount: 0,
        refundsCount: 0,
        totalCrystals: 0,
        totalGold: 0,
        lastPurchaseAt: 0,
      };
      if (tx.status === 'PURCHASED') {
        existing.purchasesCount += 1;
        existing.totalCrystals += tx.reward.crystalsGranted;
        existing.totalGold += tx.reward.goldGranted;
      } else if (tx.status === 'REFUNDED' || tx.status === 'REVOKED') {
        existing.refundsCount += 1;
      }
      if (tx.createdAt > existing.lastPurchaseAt) {
        existing.lastPurchaseAt = tx.createdAt;
      }
      byUid.set(tx.uid, existing);
    }

    res.json({ ok: true, buyers: Array.from(byUid.values()) });
  });

  app.get('/api/admin/play-billing/products', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    res.json({ ok: true, products: state.products });
  });

  app.put('/api/admin/play-billing/products/:productId', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const productId = String(req.params.productId ?? '').trim();
    const product = getProduct(productId);
    if (!product) {
      res.status(404).json({ ok: false, error: 'product_not_found' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const nextTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : product.title;
    const nextDesc =
      typeof body.description === 'string' ? body.description.trim().slice(0, 240) : product.description;

    if (isForbiddenDragonOrEggProduct(productId, `${nextTitle} ${nextDesc}`)) {
      res.status(400).json({
        ok: false,
        error: 'forbidden_product_copy',
        message: 'Não é permitido configurar ovos ou dragões ancestrais como itens pagos.',
      });
      return;
    }

    product.title = nextTitle || product.title;
    product.description = nextDesc || product.description;
    if (body.crystalsAmount !== undefined) {
      product.crystalsAmount = Math.max(0, Math.min(1_000_000, Math.round(Number(body.crystalsAmount) || 0)));
    }
    if (body.goldAmount !== undefined) {
      product.goldAmount = Math.max(0, Math.min(100_000_000, Math.round(Number(body.goldAmount) || 0)));
    }
    if (typeof body.active === 'boolean') {
      product.active = body.active;
    }
    if (typeof body.seasonId === 'string' && product.kind === 'season_pass') {
      product.seasonId = body.seasonId.trim().slice(0, 64);
    }
    product.updatedAt = Date.now();

    pushAudit({
      event: 'PRODUCT_CONFIG_UPDATED',
      uid: admin.uid,
      productId: product.productId,
      details: `Atualizado por ${admin.email}: cristais=${product.crystalsAmount}, ouro=${product.goldAmount}, ativo=${product.active}.`,
    });
    persist();

    res.json({ ok: true, product });
  });

  app.get('/api/admin/play-billing/audit', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const limit = Math.max(1, Math.min(500, Math.round(Number(req.query.limit) || 150)));
    res.json({ ok: true, auditLogs: state.auditLogs.slice(0, limit) });
  });

  app.post('/api/admin/play-billing/refund', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 180) : 'Reembolso administrativo';

    const tx = state.transactions.find((t) => t.orderId === orderId);
    if (!tx) {
      res.status(404).json({ ok: false, error: 'transaction_not_found' });
      return;
    }
    if (tx.status === 'REFUNDED' || tx.status === 'REVOKED') {
      res.status(409).json({ ok: false, error: 'already_refunded' });
      return;
    }

    tx.status = 'REFUNDED';
    tx.refundedAt = Date.now();
    tx.revocationReason = reason;
    tx.updatedAt = Date.now();

    pushAudit({
      event: 'REFUND',
      uid: tx.uid,
      productId: tx.productId,
      orderId: tx.orderId,
      details: `Reembolso registrado por ${admin.email}: ${reason}`,
    });
    persist();

    const { tokenHash: _omit, ...safeTx } = tx;
    res.json({ ok: true, transaction: safeTx });
  });

  return {
    getSnapshotState: () => state,
    restoreSnapshotState: (raw, meta) => {
      if (!raw || typeof raw !== 'object') return;
      const incoming = parseState(raw);
      const incomingSavedAt = resolveIncomingSavedAt(raw, meta);
      const localSavedAt = state.savedAt ?? 0;
      const authoritative = isIncomingAuthoritative(
        incomingSavedAt,
        localSavedAt,
        localSavedAt > 0 || state.transactions.length > 0
      );
      // Produto: config do lado mais novo; por produto, updatedAt maior
      // vence (snapshot velho não reativa produto desativado).
      const incomingById = new Map(incoming.products.map((p) => [p.productId, p]));
      state.products = state.products.map((localProduct) => {
        const incomingProduct = incomingById.get(localProduct.productId);
        if (!incomingProduct) return localProduct;
        if (authoritative) return incomingProduct;
        return (incomingProduct.updatedAt ?? 0) > (localProduct.updatedAt ?? 0)
          ? incomingProduct
          : localProduct;
      });
      const txRank = (tx: PlayBillingTransactionRecord): number =>
        tx?.status === 'REFUNDED' || tx?.status === 'REVOKED'
          ? 3
          : tx?.status === 'FAILED' || tx?.status === 'CANCELED'
            ? 2
            : tx?.status === 'PURCHASED'
              ? 1
              : 0;
      const mergedTx = mergeEntriesById(state.transactions, incoming.transactions, {
        cap: MAX_TRANSACTIONS,
        keyOf: (tx) => String(tx?.txId ?? ''),
        timeOf: (tx) => tx?.updatedAt ?? tx?.createdAt ?? 0,
        rankOf: txRank,
      });
      // Entrega/consumo/ack são monotônicos: nunca voltam para false.
      const flagsByTx = new Map<string, { delivered: boolean; consumed: boolean; acknowledged: boolean }>();
      for (const tx of [...state.transactions, ...incoming.transactions]) {
        if (!tx?.txId) continue;
        const flags = flagsByTx.get(tx.txId) ?? {
          delivered: false,
          consumed: false,
          acknowledged: false,
        };
        flags.delivered ||= Boolean(tx.delivered);
        flags.consumed ||= Boolean(tx.consumed);
        flags.acknowledged ||= Boolean(tx.acknowledged);
        flagsByTx.set(tx.txId, flags);
      }
      state.transactions = mergedTx.map((tx) => ({
        ...tx,
        ...(flagsByTx.get(tx.txId) ?? {}),
      }));
      state.auditLogs = mergeEntriesById(state.auditLogs, incoming.auditLogs, {
        cap: MAX_AUDIT_LOGS,
        keyOf: (entry) => String(entry?.id ?? ''),
        timeOf: (entry) => entry?.timestamp ?? 0,
      });
      state.savedAt = Math.max(localSavedAt, incomingSavedAt) || undefined;
      persist(true);
    },
  };
}
