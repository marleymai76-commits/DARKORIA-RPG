import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import {
  isIncomingAuthoritative,
  resolveIncomingSavedAt,
  stateFileSavedAt,
  type SnapshotRestoreMeta,
} from './snapshotMerge.ts';

export interface MonetizationRouteOptions {
  verifyFirebaseIdToken?: (
    idToken: string
  ) => Promise<{ uid: string; email?: string; emailVerified?: boolean } | null>;
  /** Set to null to keep state strictly in memory (e.g. unit tests). */
  persistLedgerPath?: string | null;
}

interface ServerSkuSpec {
  crystals: number;
  firstPurchaseBonusCrystals: number;
  coins: number;
  guaranteedArcaneChests: number;
  oneTimeOnly?: boolean;
}

interface PersistedMonetizationLedger {
  version: 1;
  /** Idade do estado p/ mescla de snapshot (A1); legado usa mtime. */
  savedAt?: number;
  processedTokenHashes: string[];
  usedFirstPurchaseSkus: Record<string, string[]>;
  adCooldowns: Record<string, { lastFreeChestAdAt: number; lastDailyDoubleDate: string }>;
}

const SERVER_SKU_CATALOG: Record<string, ServerSkuSpec> = {
  starter_hunter_pack: {
    crystals: 180,
    firstPurchaseBonusCrystals: 0,
    coins: 1200,
    guaranteedArcaneChests: 1,
    oneTimeOnly: true,
  },
  crystals_handful: {
    crystals: 120,
    firstPurchaseBonusCrystals: 120,
    coins: 0,
    guaranteedArcaneChests: 0,
  },
  crystals_pouch: {
    crystals: 350,
    firstPurchaseBonusCrystals: 350,
    coins: 0,
    guaranteedArcaneChests: 0,
  },
  crystals_chest: {
    crystals: 800,
    firstPurchaseBonusCrystals: 800,
    coins: 0,
    guaranteedArcaneChests: 0,
  },
  crystals_ancestral: {
    crystals: 1800,
    firstPurchaseBonusCrystals: 1800,
    coins: 0,
    guaranteedArcaneChests: 0,
  },
};

const MAX_PROCESSED_TOKENS = 50_000;
const FREE_CHEST_COOLDOWN_MS = 12 * 60 * 60 * 1000;

function isSimulationAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.ALLOW_PAYMENT_SIMULATION !== 'false';
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function resolveDefaultLedgerPath(): string {
  const custom = process.env.DARKORIA_MONETIZATION_LEDGER_PATH?.trim();
  if (custom) return path.resolve(custom);
  return path.resolve(process.cwd(), 'data', 'monetization_ledger.json');
}

function loadLedger(ledgerPath: string | null): MonetizationLedgerState {
  const processedTokenHashes = new Set<string>();
  const usedFirstPurchaseSkus = new Map<string, Set<string>>();
  const adCooldowns = new Map<string, { lastFreeChestAdAt: number; lastDailyDoubleDate: string }>();
  let loadedSavedAt = 0;

  if (!ledgerPath || !fs.existsSync(ledgerPath)) {
    return { processedTokenHashes, usedFirstPurchaseSkus, adCooldowns, savedAt: 0 };
  }

  try {
    const raw = fs.readFileSync(ledgerPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedMonetizationLedger>;
    loadedSavedAt = stateFileSavedAt(ledgerPath, parsed.savedAt);
    if (Array.isArray(parsed.processedTokenHashes)) {
      for (const h of parsed.processedTokenHashes.slice(-MAX_PROCESSED_TOKENS)) {
        if (typeof h === 'string' && h.length === 64) processedTokenHashes.add(h);
      }
    }
    if (parsed.usedFirstPurchaseSkus && typeof parsed.usedFirstPurchaseSkus === 'object') {
      for (const [k, skus] of Object.entries(parsed.usedFirstPurchaseSkus)) {
        if (Array.isArray(skus)) {
          usedFirstPurchaseSkus.set(
            k,
            new Set(skus.filter((s): s is string => typeof s === 'string' && s in SERVER_SKU_CATALOG))
          );
        }
      }
    }
    if (parsed.adCooldowns && typeof parsed.adCooldowns === 'object') {
      for (const [k, v] of Object.entries(parsed.adCooldowns)) {
        if (v && typeof v === 'object') {
          adCooldowns.set(k, {
            lastFreeChestAdAt: Number.isFinite(Number(v.lastFreeChestAdAt))
              ? Number(v.lastFreeChestAdAt)
              : 0,
            lastDailyDoubleDate:
              typeof v.lastDailyDoubleDate === 'string' ? v.lastDailyDoubleDate : '',
          });
        }
      }
    }
  } catch {
    // Keep server bootable if ledger file is corrupted or unreadable
  }

  return { processedTokenHashes, usedFirstPurchaseSkus, adCooldowns, savedAt: loadedSavedAt };
}

type MonetizationLedgerState = {
  savedAt: number;
  processedTokenHashes: Set<string>;
  usedFirstPurchaseSkus: Map<string, Set<string>>;
  adCooldowns: Map<string, { lastFreeChestAdAt: number; lastDailyDoubleDate: string }>;
};

function serializeLedger(state: MonetizationLedgerState): PersistedMonetizationLedger {
  return {
    version: 1,
    savedAt: state.savedAt || undefined,
    processedTokenHashes: Array.from(state.processedTokenHashes).slice(-MAX_PROCESSED_TOKENS),
    usedFirstPurchaseSkus: Object.fromEntries(
      Array.from(state.usedFirstPurchaseSkus.entries()).map(([k, set]) => [k, Array.from(set)])
    ),
    adCooldowns: Object.fromEntries(state.adCooldowns.entries()),
  };
}

function saveLedgerAtomic(
  ledgerPath: string | null,
  state: MonetizationLedgerState
): void {
  if (!ledgerPath) return;
  try {
    const dir = path.dirname(ledgerPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const serialized = serializeLedger(state);
    const tmpPath = `${ledgerPath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(serialized), 'utf8');
    fs.renameSync(tmpPath, ledgerPath);
  } catch {
    // Best-effort atomic write; in-memory guards remain active
  }
}

export interface MonetizationController {
  getSnapshotState: () => unknown;
  restoreSnapshotState: (raw: unknown, meta?: SnapshotRestoreMeta) => void;
}

export function registerMonetizationRoutes(
  app: Express,
  options: MonetizationRouteOptions = {}
): MonetizationController {
  const ledgerPath =
    options.persistLedgerPath === null
      ? null
      : options.persistLedgerPath ??
        (process.env.NODE_ENV === 'test' ? null : resolveDefaultLedgerPath());

  const ledger = loadLedger(ledgerPath);

  const persistLedger = (preserveSavedAt = false): void => {
    if (!preserveSavedAt) ledger.savedAt = Date.now();
    saveLedgerAtomic(ledgerPath, ledger);
  };

  const recordProcessedTokenHash = (tokenHash: string): void => {
    if (ledger.processedTokenHashes.size >= MAX_PROCESSED_TOKENS) {
      const oldest = ledger.processedTokenHashes.values().next().value;
      if (oldest !== undefined) ledger.processedTokenHashes.delete(oldest);
    }
    ledger.processedTokenHashes.add(tokenHash);
  };

  const resolveCallerIdentity = async (
    req: Request
  ): Promise<
    | { ok: true; key: string; verifiedUid: string | null }
    | { ok: false; status: number; error: string; message: string }
  > => {
    const authHeader = String(req.headers.authorization ?? '').trim();
    const hasBearer = authHeader.toLowerCase().startsWith('bearer ') && authHeader.length > 20;

    if (hasBearer) {
      const rawToken = authHeader.slice(7).trim();
      if (options.verifyFirebaseIdToken) {
        const verified = await options.verifyFirebaseIdToken(rawToken);
        if (verified?.uid) {
          return { ok: true, key: `uid:${verified.uid}`, verifiedUid: verified.uid };
        }
        if (process.env.NODE_ENV === 'production') {
          return {
            ok: false,
            status: 401,
            error: 'invalid_auth_token',
            message: 'Token de autenticação inválido ou expirado.',
          };
        }
      }
      // Fallback only in non-production when Firebase verifier is not wired
      return {
        ok: true,
        key: `tokhash:${hashToken(rawToken).slice(0, 24)}`,
        verifiedUid: null,
      };
    }

    if (process.env.NODE_ENV === 'production') {
      return {
        ok: false,
        status: 401,
        error: 'auth_required',
        message: 'Autenticação obrigatória para validar esta operação.',
      };
    }

    const ip = String(req.socket.remoteAddress ?? 'local');
    return { ok: true, key: `ip:${ip}`, verifiedUid: null };
  };

  /**
   * POST /api/monetization/verify-purchase
   * Validates purchaseToken / orderId with real Firebase UID binding (when provided),
   * SHA-256 anti-replay, persistent ledger, SKU authoritative grants, server-side
   * first-purchase tracking, and strict production blocking of simulation.
   */
  app.post('/api/monetization/verify-purchase', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const purchaseToken =
      typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const source = body.source === 'google_play' ? 'google_play' : 'simulation';

    const spec = SERVER_SKU_CATALOG[sku];
    if (!spec || !purchaseToken || purchaseToken.length < 8 || purchaseToken.length > 256) {
      res.status(400).json({
        ok: false,
        error: 'invalid_purchase_payload',
        message: 'Dados de compra inválidos.',
      });
      return;
    }

    if (source === 'simulation' && !isSimulationAllowed()) {
      res.status(403).json({
        ok: false,
        error: 'simulation_disabled_in_production',
        message:
          'Pagamentos simulados estão desativados em produção. Utilize um provedor validado.',
      });
      return;
    }

    if (source === 'google_play') {
      res.status(503).json({
        ok: false,
        error: 'payment_provider_not_configured',
        message:
          'Validação real de recibo Google Play Billing ainda não está configurada neste servidor.',
      });
      return;
    }

    const caller = await resolveCallerIdentity(req);
    if (!caller.ok) {
      res.status(caller.status).json({
        ok: false,
        error: caller.error,
        message: caller.message,
      });
      return;
    }

    const tokenHash = hashToken(purchaseToken);
    if (ledger.processedTokenHashes.has(tokenHash)) {
      res.status(409).json({
        ok: false,
        error: 'duplicate_purchase_token',
        message: 'Transação já processada anteriormente.',
      });
      return;
    }

    const usedForCaller = ledger.usedFirstPurchaseSkus.get(caller.key) ?? new Set<string>();
    if (spec.oneTimeOnly && usedForCaller.has(sku)) {
      res.status(409).json({
        ok: false,
        error: 'one_time_pack_already_purchased',
        message: 'Este pacote único já foi resgatado nesta conta.',
      });
      return;
    }

    const serverBonusEligible = spec.firstPurchaseBonusCrystals > 0 && !usedForCaller.has(sku);
    const bonusCrystals = serverBonusEligible ? spec.firstPurchaseBonusCrystals : 0;

    recordProcessedTokenHash(tokenHash);
    usedForCaller.add(sku);
    ledger.usedFirstPurchaseSkus.set(caller.key, usedForCaller);
    persistLedger();

    res.json({
      ok: true,
      sku,
      orderId: orderId || `SRV-${Date.now()}`,
      source,
      verifiedUid: caller.verifiedUid,
      crystalsGranted: spec.crystals + bonusCrystals,
      bonusApplied: serverBonusEligible,
      coinsGranted: spec.coins,
      guaranteedArcaneChests: spec.guaranteedArcaneChests,
      verifiedAt: Date.now(),
    });
  });

  /**
   * POST /api/monetization/claim-rewarded-ad
   * Server-side cooldown check using authoritative UTC date, verified UID (when available),
   * and persistent atomic ledger.
   */
  app.post('/api/monetization/claim-rewarded-ad', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const placement =
      body.placement === 'daily_double' || body.placement === 'free_chest_12h'
        ? body.placement
        : null;
    const rewardToken = typeof body.rewardToken === 'string' ? body.rewardToken.trim() : '';

    if (!placement || !rewardToken || rewardToken.length < 6 || rewardToken.length > 180) {
      res.status(400).json({
        ok: false,
        error: 'invalid_ad_payload',
        message: 'Recompensa de vídeo inválida.',
      });
      return;
    }

    if (process.env.NODE_ENV === 'production' && rewardToken.startsWith('ad_sim_')) {
      res.status(403).json({
        ok: false,
        error: 'simulated_ad_disabled_in_production',
        message: 'Vídeos simulados não são aceitos em produção.',
      });
      return;
    }

    const caller = await resolveCallerIdentity(req);
    if (!caller.ok) {
      res.status(caller.status).json({
        ok: false,
        error: caller.error,
        message: caller.message,
      });
      return;
    }

    const state = ledger.adCooldowns.get(caller.key) ?? {
      lastFreeChestAdAt: 0,
      lastDailyDoubleDate: '',
    };
    const now = Date.now();
    const serverTodayUtc = new Date(now).toISOString().slice(0, 10);

    if (placement === 'free_chest_12h' && now - state.lastFreeChestAdAt < FREE_CHEST_COOLDOWN_MS) {
      res.status(429).json({
        ok: false,
        error: 'ad_cooldown_active',
        message: 'Aguarde o tempo de recarga do vídeo.',
      });
      return;
    }
    if (placement === 'daily_double' && state.lastDailyDoubleDate === serverTodayUtc) {
      res.status(429).json({
        ok: false,
        error: 'daily_double_already_claimed',
        message: 'Recompensa diária já dobrada hoje.',
      });
      return;
    }

    if (placement === 'free_chest_12h') state.lastFreeChestAdAt = now;
    if (placement === 'daily_double') state.lastDailyDoubleDate = serverTodayUtc;
    ledger.adCooldowns.set(caller.key, state);
    persistLedger();

    res.json({
      ok: true,
      placement,
      serverDate: serverTodayUtc,
      verifiedUid: caller.verifiedUid,
      verifiedAt: now,
    });
  });

  return {
    getSnapshotState: () => serializeLedger(ledger),
    restoreSnapshotState: (raw, meta) => {
      if (!raw || typeof raw !== 'object') return;
      const incoming = raw as Partial<PersistedMonetizationLedger>;
      const incomingSavedAt = resolveIncomingSavedAt(raw, meta);
      const localHasData =
        ledger.processedTokenHashes.size > 0 ||
        ledger.usedFirstPurchaseSkus.size > 0 ||
        ledger.adCooldowns.size > 0;
      const authoritative = isIncomingAuthoritative(
        incomingSavedAt,
        ledger.savedAt,
        localHasData
      );
      if (Array.isArray(incoming.processedTokenHashes)) {
        // Anti-replay é união; no teto, quem sobrevive é o lado mais
        // novo (as chaves dele entram por último na ordem do Set).
        const incomingHashes = incoming.processedTokenHashes
          .slice(-MAX_PROCESSED_TOKENS)
          .filter((h): h is string => typeof h === 'string' && h.length === 64);
        const ordered = authoritative
          ? [...ledger.processedTokenHashes, ...incomingHashes]
          : [...incomingHashes, ...ledger.processedTokenHashes];
        ledger.processedTokenHashes = new Set(
          ordered.slice(-MAX_PROCESSED_TOKENS)
        );
      }
      if (incoming.usedFirstPurchaseSkus && typeof incoming.usedFirstPurchaseSkus === 'object') {
        for (const [k, skus] of Object.entries(incoming.usedFirstPurchaseSkus)) {
          if (!Array.isArray(skus)) continue;
          const set = ledger.usedFirstPurchaseSkus.get(k) ?? new Set<string>();
          for (const sku of skus) {
            if (typeof sku === 'string' && sku in SERVER_SKU_CATALOG) set.add(sku);
          }
          ledger.usedFirstPurchaseSkus.set(k, set);
        }
      }
      if (incoming.adCooldowns && typeof incoming.adCooldowns === 'object') {
        for (const [k, v] of Object.entries(incoming.adCooldowns)) {
          if (!v || typeof v !== 'object') continue;
          const incomingAt = Number.isFinite(Number(v.lastFreeChestAdAt))
            ? Number(v.lastFreeChestAdAt)
            : 0;
          const incomingDate =
            typeof v.lastDailyDoubleDate === 'string' ? v.lastDailyDoubleDate : '';
          const existing = ledger.adCooldowns.get(k);
          // Cooldown nunca volta para trás: fica o uso mais recente dos
          // dois lados (snapshot velho não libera vídeo de novo).
          ledger.adCooldowns.set(k, {
            lastFreeChestAdAt: Math.max(existing?.lastFreeChestAdAt ?? 0, incomingAt),
            lastDailyDoubleDate:
              (existing?.lastDailyDoubleDate ?? '') > incomingDate
                ? (existing?.lastDailyDoubleDate ?? '')
                : incomingDate,
          });
        }
      }
      ledger.savedAt = Math.max(ledger.savedAt, incomingSavedAt);
      persistLedger(true);
    },
  };
}
