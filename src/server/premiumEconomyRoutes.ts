import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import {
  ASTRAL_WORKSHOP_RECIPES,
  BASE_LOADOUT_PRESETS,
  createDefaultPremiumPlayerState,
  DEFAULT_DIAMOND_PACKS,
  DEFAULT_FREE_DIAMOND_CONFIG,
  DEFAULT_PREMIUM_CAMPAIGN,
  DEFAULT_PREMIUM_PRODUCTS,
  FREE_DIAMOND_MILESTONES,
  getMaxEquipmentSlotsFromTier,
  isAllowedPremiumProduct,
  MAX_LOADOUT_PRESETS,
  MAX_STORAGE_EXPANSION_TIER,
  RELIC_SETS,
  resolveEffectiveProductPrice,
} from '../data/premiumEconomy.ts';
import type {
  DiamondLedgerEntry,
  DiamondLedgerOrigin,
  DiamondLedgerStatus,
  DiamondLedgerType,
  DiamondPackConfig,
  FreeDiamondCapConfig,
  HeroId,
  PremiumCampaignConfig,
  PremiumLoadoutPreset,
  PremiumPlayerState,
  PremiumProductDefinition,
  PremiumTimedOffer,
} from '../types/game.ts';
import { isAdminEmail } from './adminAuth.ts';
import {
  isIncomingAuthoritative,
  mergeEntriesById,
  resolveIncomingSavedAt,
  stateFileSavedAt,
  unionStrings,
  type SnapshotRestoreMeta,
} from './snapshotMerge.ts';


export interface WalletLike {
  playerId: string;
  coins: number;
  crystals: number;
  essences: number;
  fragments: number;
}

export interface DiamondPackOrderRecord {
  orderId: string;
  playerId: string;
  uid?: string;
  packId: string;
  sku: string;
  diamondsToGrant: number;
  priceBrl: number;
  provider: 'google_play' | 'external_psp';
  status: 'pending' | 'confirmed' | 'declined' | 'refunded';
  receiptRef?: string;
  reason?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PremiumAuditEntry {
  id: string;
  timestamp: number;
  adminEmail: string;
  adminUid: string;
  action: string;
  target: string;
  details: string;
}

interface PersistedPremiumEconomyState {
  version: 1;
  /** Idade do estado p/ mescla de snapshot (A1); legado usa mtime. */
  savedAt?: number;
  products: PremiumProductDefinition[];
  timedOffers: PremiumTimedOffer[];
  packs: DiamondPackConfig[];
  campaign: PremiumCampaignConfig;
  freeConfig: FreeDiamondCapConfig;
  playerStates: Record<string, PremiumPlayerState>;
  packOrders: DiamondPackOrderRecord[];
  usedReceiptRefs: string[];
  diamondLedger: DiamondLedgerEntry[];
  auditLogs: PremiumAuditEntry[];
}

export interface ExternalReceiptVerificationResult {
  status: 'confirmed' | 'pending' | 'declined' | 'refunded';
  receiptRef: string;
  reason?: string;
}

export interface PremiumEconomyRouteDeps {
  getOrCreateWallet: (playerId: string) => WalletLike;
  serializeWalletBalances: (wallet: WalletLike) => {
    coins: number;
    crystals: number;
    essences: number;
    fragments: number;
  };
  getAllWallets?: () => Iterable<WalletLike>;
  requireAccountSession: (req: Request, res: Response, playerId: string) => boolean;
  isValidPlayerId: (val: unknown) => val is string;
  claimIdempotencyKey: (key: unknown) => { ok: true; key: string } | { ok: false; error: string };
  verifyFirebaseIdToken: (
    idToken: string
  ) => Promise<{ uid: string; email?: string; emailVerified?: boolean } | null>;
  firebaseProjectId?: string;
  firestoreDatabaseId?: string;
  scheduleServerPersist?: () => void;
  recordAdminAudit?: (entry: {
    adminEmail: string;
    adminUid: string;
    action: string;
    target: string;
    details: string;
  }) => void;
  isGooglePlayConfigured?: () => boolean;
  /** Server-side PSP receipt/webhook verification callback (optional; fail-closed if absent and no webhook secret). */
  verifyExternalReceipt?: (params: {
    order: DiamondPackOrderRecord;
    receiptRef: string;
    payload: Record<string, unknown>;
  }) => Promise<ExternalReceiptVerificationResult>;
  pspWebhookSecret?: string;
  /** Set to null to keep strictly in-memory for unit tests. */
  persistFilePath?: string | null;
}

export interface PremiumEconomyController {
  recordExternalCrystalEvent: (params: {
    playerId: string;
    uid?: string;
    type: DiamondLedgerType;
    origin: DiamondLedgerOrigin;
    amount: number;
    balanceBefore: number;
    balanceAfter: number;
    status?: DiamondLedgerStatus;
    itemId?: string;
    itemName?: string;
    receiptRef?: string;
  }) => DiamondLedgerEntry;
  getFreeCapSummary: (playerId: string) => {
    dailyCap: number;
    weeklyCap: number;
    dailyUsed: number;
    weeklyUsed: number;
    dailyRemaining: number;
    weeklyRemaining: number;
    eventBonusMultiplier: number;
    enabled: boolean;
  };
  canGrantFreeDiamonds: (playerId: string, requestedAmount: number) => {
    allowed: boolean;
    grantedAmount: number;
    reason?: string;
  };
  trackFreeDiamondsGranted: (playerId: string, amount: number) => void;
  /** Estado para o snapshot autoritativo (Postgres). */
  getSnapshotState: () => unknown;
  /** Mescla o estado do snapshot sem apagar jogador/recibo/pedido local. */
  restoreSnapshotState: (raw: unknown, meta?: SnapshotRestoreMeta) => void;
}

const MAX_LEDGER_ENTRIES = 5000;
const MAX_PACK_ORDERS = 3000;
const MAX_AUDIT_LOGS = 1500;
const VALID_HEROES = new Set<HeroId>(['kael', 'lunara', 'morvan', 'ryker', 'theron']);

function getTodayKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getIsoWeekKey(nowMs = Date.now()): string {
  const date = new Date(nowMs);
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function resolveDefaultPersistPath(): string {
  const dataDir = process.env.DARKORIA_DATA_DIR?.trim();
  if (dataDir) return path.resolve(dataDir, 'darkoria-premium-economy.json');
  return path.resolve(process.cwd(), '.data', 'darkoria-premium-economy.json');
}

function parsePersistedState(rawInput: unknown): PersistedPremiumEconomyState {
  const fallback: PersistedPremiumEconomyState = {
    version: 1,
    products: DEFAULT_PREMIUM_PRODUCTS.map((p) => ({ ...p })),
    timedOffers: [],
    packs: DEFAULT_DIAMOND_PACKS.map((p) => ({ ...p })),
    campaign: { ...DEFAULT_PREMIUM_CAMPAIGN },
    freeConfig: { ...DEFAULT_FREE_DIAMOND_CONFIG },
    playerStates: {},
    packOrders: [],
    usedReceiptRefs: [],
    diamondLedger: [],
    auditLogs: [],
  };
  try {
    const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Partial<PersistedPremiumEconomyState>;
    const defaultMap = new Map(DEFAULT_PREMIUM_PRODUCTS.map((p) => [p.id, p]));
    const products: PremiumProductDefinition[] = [];
    const seenIds = new Set<string>();
    if (Array.isArray(raw.products)) {
      for (const p of raw.products) {
        if (p && typeof p.id === 'string' && isAllowedPremiumProduct(p).ok) {
          products.push(p);
          seenIds.add(p.id);
        }
      }
    }
    for (const def of defaultMap.values()) {
      if (!seenIds.has(def.id)) products.push({ ...def });
    }

    return {
      version: 1,
      savedAt:
        typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) && raw.savedAt > 0
          ? raw.savedAt
          : undefined,
      products,
      timedOffers: Array.isArray(raw.timedOffers) ? raw.timedOffers : [],
      packs:
        Array.isArray(raw.packs) && raw.packs.length > 0
          ? raw.packs
          : DEFAULT_DIAMOND_PACKS.map((p) => ({ ...p })),
      campaign: raw.campaign && typeof raw.campaign === 'object' ? raw.campaign : fallback.campaign,
      freeConfig:
        raw.freeConfig && typeof raw.freeConfig === 'object'
          ? {
              dailyCap: Math.max(0, Math.floor(Number(raw.freeConfig.dailyCap) || 120)),
              weeklyCap: Math.max(0, Math.floor(Number(raw.freeConfig.weeklyCap) || 450)),
              eventBonusMultiplier: Math.max(
                1,
                Math.min(3, Number(raw.freeConfig.eventBonusMultiplier) || 1)
              ),
              enabled: typeof raw.freeConfig.enabled === 'boolean' ? raw.freeConfig.enabled : true,
            }
          : fallback.freeConfig,
      playerStates:
        raw.playerStates && typeof raw.playerStates === 'object' ? raw.playerStates : {},
      packOrders: Array.isArray(raw.packOrders) ? raw.packOrders.slice(0, MAX_PACK_ORDERS) : [],
      usedReceiptRefs: Array.isArray(raw.usedReceiptRefs) ? raw.usedReceiptRefs : [],
      diamondLedger: Array.isArray(raw.diamondLedger)
        ? raw.diamondLedger.slice(0, MAX_LEDGER_ENTRIES)
        : [],
      auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs.slice(0, MAX_AUDIT_LOGS) : [],
    };
  } catch {
    return fallback;
  }
}

function loadPersistedState(filePath: string | null): PersistedPremiumEconomyState {
  if (!filePath || !fs.existsSync(filePath)) return parsePersistedState(null);
  try {
    const parsed = parsePersistedState(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    parsed.savedAt = stateFileSavedAt(filePath, parsed.savedAt) || undefined;
    return parsed;
  } catch {
    return parsePersistedState(null);
  }
}

function saveStateAtomic(filePath: string | null, state: PersistedPremiumEconomyState): void {
  if (!filePath) return;
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, filePath);
  } catch {
    // Best-effort atomic write
  }
}

export function registerPremiumEconomyRoutes(
  app: Express,
  deps: PremiumEconomyRouteDeps
): PremiumEconomyController {
  const persistPath =
    deps.persistFilePath === null
      ? null
      : deps.persistFilePath ??
        (process.env.NODE_ENV === 'test' ? null : resolveDefaultPersistPath());

  const state = loadPersistedState(persistPath);
  let usedReceiptSet = new Set<string>(state.usedReceiptRefs);

  const persist = (preserveSavedAt = false) => {
    if (!preserveSavedAt) state.savedAt = Date.now();
    state.usedReceiptRefs = Array.from(usedReceiptSet).slice(-10000);
    saveStateAtomic(persistPath, state);
    deps.scheduleServerPersist?.();
  };

  const getOrCreatePlayerState = (playerId: string): PremiumPlayerState => {
    let ps = state.playerStates[playerId];
    if (!ps) {
      ps = createDefaultPremiumPlayerState();
      state.playerStates[playerId] = ps;
    }
    const today = getTodayKey();
    const week = getIsoWeekKey();
    if (ps.freeEarnedTodayDate !== today) {
      ps.freeEarnedTodayDate = today;
      ps.freeEarnedToday = 0;
    }
    if (ps.freeEarnedWeekKey !== week) {
      ps.freeEarnedWeekKey = week;
      ps.freeEarnedWeek = 0;
    }
    return ps;
  };

  const appendLedger = (entry: Omit<DiamondLedgerEntry, 'id' | 'timestamp'>): DiamondLedgerEntry => {
    const full: DiamondLedgerEntry = {
      id: `dl_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: Date.now(),
      ...entry,
    };
    state.diamondLedger.unshift(full);
    if (state.diamondLedger.length > MAX_LEDGER_ENTRIES) {
      state.diamondLedger.length = MAX_LEDGER_ENTRIES;
    }
    return full;
  };

  const pushAudit = (entry: Omit<PremiumAuditEntry, 'id' | 'timestamp'>) => {
    const full: PremiumAuditEntry = {
      id: `paud_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: Date.now(),
      ...entry,
    };
    state.auditLogs.unshift(full);
    if (state.auditLogs.length > MAX_AUDIT_LOGS) {
      state.auditLogs.length = MAX_AUDIT_LOGS;
    }
    deps.recordAdminAudit?.({
      adminEmail: entry.adminEmail,
      adminUid: entry.adminUid,
      action: entry.action,
      target: entry.target,
      details: entry.details,
    });
  };

  const checkAdminFirestoreAllowlist = async (uid: string, idToken: string): Promise<boolean> => {
    if (!deps.firebaseProjectId) return false;
    try {
      const dbId = deps.firestoreDatabaseId || '(default)';
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        deps.firebaseProjectId
      )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(uid)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const requireAdmin = async (
    req: Request,
    res: Response
  ): Promise<{ uid: string; email: string } | null> => {
    const authHdr = String(req.headers.authorization ?? '').trim();
    if (!authHdr.toLowerCase().startsWith('bearer ') || authHdr.length < 20) {
      res.status(401).json({ ok: false, error: 'admin_auth_required' });
      return null;
    }
    const token = authHdr.slice(7).trim();
    const decoded = await deps.verifyFirebaseIdToken(token);
    if (!decoded?.uid || !decoded.emailVerified) {
      res.status(403).json({ ok: false, error: 'admin_forbidden' });
      return null;
    }
    const email = String(decoded.email ?? '').toLowerCase();
    const isPrimary = isAdminEmail(email);
    const isAllowlisted = isPrimary ? true : await checkAdminFirestoreAllowlist(decoded.uid, token);
    if (!isAllowlisted) {
      res.status(403).json({ ok: false, error: 'admin_forbidden' });
      return null;
    }
    return { uid: decoded.uid, email };
  };

  const canGrantFreeDiamonds = (playerId: string, requestedAmount: number) => {
    const ps = getOrCreatePlayerState(playerId);
    const amount = Math.max(0, Math.floor(requestedAmount));
    if (!state.freeConfig.enabled || amount <= 0) {
      return { allowed: false, grantedAmount: 0, reason: 'free_rewards_disabled' };
    }
    const dailyRem = Math.max(0, state.freeConfig.dailyCap - ps.freeEarnedToday);
    const weeklyRem = Math.max(0, state.freeConfig.weeklyCap - ps.freeEarnedWeek);
    const allowedAmount = Math.min(amount, dailyRem, weeklyRem);
    if (allowedAmount <= 0) {
      return {
        allowed: false,
        grantedAmount: 0,
        reason: dailyRem <= 0 ? 'daily_free_diamond_cap_reached' : 'weekly_free_diamond_cap_reached',
      };
    }
    return { allowed: true, grantedAmount: allowedAmount };
  };

  const trackFreeDiamondsGranted = (playerId: string, amount: number) => {
    const ps = getOrCreatePlayerState(playerId);
    const safe = Math.max(0, Math.floor(amount));
    ps.freeEarnedToday += safe;
    ps.freeEarnedWeek += safe;
    persist();
  };

  const getFreeCapSummary = (playerId: string) => {
    const ps = getOrCreatePlayerState(playerId);
    return {
      dailyCap: state.freeConfig.dailyCap,
      weeklyCap: state.freeConfig.weeklyCap,
      dailyUsed: ps.freeEarnedToday,
      weeklyUsed: ps.freeEarnedWeek,
      dailyRemaining: Math.max(0, state.freeConfig.dailyCap - ps.freeEarnedToday),
      weeklyRemaining: Math.max(0, state.freeConfig.weeklyCap - ps.freeEarnedWeek),
      eventBonusMultiplier: state.freeConfig.eventBonusMultiplier,
      enabled: state.freeConfig.enabled,
    };
  };

  const resolveCheckoutProviderAvailability = () => {
    const googlePlay = Boolean(deps.isGooglePlayConfigured?.());
    const externalPsp = Boolean(
      deps.verifyExternalReceipt || (deps.pspWebhookSecret ?? process.env.DARKORIA_PSP_WEBHOOK_SECRET ?? '').trim()
    );
    return {
      googlePlayConfigured: googlePlay,
      externalPspConfigured: externalPsp,
      realCheckoutAvailable: googlePlay || externalPsp,
    };
  };

  // =========================================================================
  // PLAYER ENDPOINTS
  // =========================================================================

  app.get('/api/premium-economy/state/:playerId', (req: Request, res: Response) => {
    const playerId = String(req.params.playerId ?? '').trim();
    if (!deps.isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!deps.requireAccountSession(req, res, playerId)) return;

    const nowMs = Date.now();
    const wallet = deps.getOrCreateWallet(playerId);
    const playerState = getOrCreatePlayerState(playerId);
    const activeOffers = state.timedOffers.filter(
      (o) => o.active && o.startAt <= nowMs && o.endAt > nowMs
    );

    res.json({
      ok: true,
      serverNowMs: nowMs,
      serverBalances: deps.serializeWalletBalances(wallet),
      products: state.products.filter((p) => p.active),
      activeOffers,
      astralRecipes: ASTRAL_WORKSHOP_RECIPES,
      relicSets: RELIC_SETS,
      packs: state.packs.filter((p) => p.active),
      providerStatus: resolveCheckoutProviderAvailability(),
      campaign: state.campaign,
      freeSummary: getFreeCapSummary(playerId),
      playerState,
      ledger: state.diamondLedger.filter((e) => e.playerId === playerId).slice(0, 80),
      packOrders: state.packOrders.filter((o) => o.playerId === playerId).slice(0, 20),
    });
  });

  app.post('/api/premium-economy/hydrate', (req: Request, res: Response) => {
    const { playerId, clientState } = (req.body ?? {}) as {
      playerId?: unknown;
      clientState?: Partial<PremiumPlayerState>;
    };
    if (!deps.isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!deps.requireAccountSession(req, res, playerId)) return;

    const wallet = deps.getOrCreateWallet(playerId);
    const ps = getOrCreatePlayerState(playerId);

    // Safe merge for legacy/offline states: preserve all server-earned items, never wipe old data
    if (clientState && typeof clientState === 'object') {
      if (Array.isArray(clientState.ownedProductIds) && ps.ownedProductIds.length === 0) {
        const validSet = new Set(state.products.map((p) => p.id));
        ps.ownedProductIds = clientState.ownedProductIds.filter(
          (id): id is string => typeof id === 'string' && validSet.has(id)
        );
      }
      if (Array.isArray(clientState.unlockedTitleIds)) {
        ps.unlockedTitleIds = Array.from(
          new Set([
            ...ps.unlockedTitleIds,
            ...clientState.unlockedTitleIds.filter((s): s is string => typeof s === 'string'),
          ])
        );
      }
      if (clientState.equippedCosmetics && typeof clientState.equippedCosmetics === 'object') {
        const eq = clientState.equippedCosmetics;
        if (eq.weaponSkinId && ps.ownedProductIds.includes(eq.weaponSkinId)) {
          ps.equippedCosmetics.weaponSkinId = eq.weaponSkinId;
        }
        if (eq.armorSkinId && ps.ownedProductIds.includes(eq.armorSkinId)) {
          ps.equippedCosmetics.armorSkinId = eq.armorSkinId;
        }
        if (eq.mountId && ps.ownedProductIds.includes(eq.mountId)) {
          ps.equippedCosmetics.mountId = eq.mountId;
        }
        if (eq.mountSaddleId && ps.ownedProductIds.includes(eq.mountSaddleId)) {
          ps.equippedCosmetics.mountSaddleId = eq.mountSaddleId;
        }
        if (eq.mountArmorId && ps.ownedProductIds.includes(eq.mountArmorId)) {
          ps.equippedCosmetics.mountArmorId = eq.mountArmorId;
        }
        if (eq.mountFlightVfxId && ps.ownedProductIds.includes(eq.mountFlightVfxId)) {
          ps.equippedCosmetics.mountFlightVfxId = eq.mountFlightVfxId;
        }
        if (eq.mountLandingVfxId && ps.ownedProductIds.includes(eq.mountLandingVfxId)) {
          ps.equippedCosmetics.mountLandingVfxId = eq.mountLandingVfxId;
        }
        if (eq.mountRiderStyleId && ps.ownedProductIds.includes(eq.mountRiderStyleId)) {
          ps.equippedCosmetics.mountRiderStyleId = eq.mountRiderStyleId;
        }
      }
      persist();
    }

    res.json({
      ok: true,
      serverNowMs: Date.now(),
      serverBalances: deps.serializeWalletBalances(wallet),
      playerState: ps,
      maxEquipmentSlots: getMaxEquipmentSlotsFromTier(ps.storageExpansionTier),
    });
  });

  app.post('/api/premium-economy/purchase', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const playerId = body.playerId;
    const kind = body.kind === 'astral_recipe' ? 'astral_recipe' : 'product';
    const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : '';
    const quantity = body.quantity === undefined ? 1 : Number(body.quantity);
    const idempotencyKey = body.idempotencyKey;

    if (!deps.isValidPlayerId(playerId) || !targetId) {
      res.status(400).json({ ok: false, error: 'invalid_purchase_payload' });
      return;
    }
    if (!deps.requireAccountSession(req, res, playerId)) return;

    if (!Number.isInteger(quantity) || quantity !== 1) {
      res.status(400).json({ ok: false, error: 'invalid_quantity' });
      return;
    }

    const idem = deps.claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
        message: 'Transação duplicada ou chave de idempotência inválida.',
      });
      return;
    }

    const wallet = deps.getOrCreateWallet(playerId);
    const ps = getOrCreatePlayerState(playerId);
    const nowMs = Date.now();

    if (kind === 'astral_recipe') {
      const recipe = ASTRAL_WORKSHOP_RECIPES.find((r) => r.id === targetId);
      if (!recipe) {
        res.status(404).json({ ok: false, error: 'recipe_not_found' });
        return;
      }
      if (recipe.kind === 'transmog_style' && ps.unlockedTransmogStyles.includes(recipe.id)) {
        res.status(409).json({
          ok: false,
          error: 'already_owned',
          message: 'Você já desbloqueou este estilo visual na Oficina Astral.',
        });
        return;
      }
      if (wallet.crystals < recipe.costDiamonds) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_diamonds',
          requiredDiamonds: recipe.costDiamonds,
          currentDiamonds: wallet.crystals,
          missingDiamonds: recipe.costDiamonds - wallet.crystals,
          message: `Saldo insuficiente. Faltam ${(recipe.costDiamonds - wallet.crystals).toLocaleString('pt-BR')} diamantes.`,
        });
        return;
      }

      const balanceBefore = wallet.crystals;
      wallet.crystals -= recipe.costDiamonds;
      const balanceAfter = wallet.crystals;

      if (recipe.kind === 'transmog_style') {
        ps.unlockedTransmogStyles.push(recipe.id);
      } else if (recipe.kind === 'cosmetic_bundle') {
        ps.cosmeticDust += recipe.cosmeticDustAmount ?? 50;
      } else if (recipe.kind === 'cooldown_accel') {
        ps.astralCooldownAccelCharges += 2;
      }

      const ledgerEntry = appendLedger({
        playerId,
        type: 'spend',
        origin: 'oficina_astral',
        amount: recipe.costDiamonds,
        balanceBefore,
        balanceAfter,
        status: 'confirmed',
        itemId: recipe.id,
        itemName: recipe.name,
      });
      persist();

      res.json({
        ok: true,
        serverBalances: deps.serializeWalletBalances(wallet),
        playerState: ps,
        ledgerEntry,
        maxEquipmentSlots: getMaxEquipmentSlotsFromTier(ps.storageExpansionTier),
        message: `${recipe.name} adquirido com sucesso na Oficina Astral!`,
      });
      return;
    }

    // Standard Premium Product
    const product = state.products.find((p) => p.id === targetId && p.active);
    if (!product) {
      res.status(404).json({ ok: false, error: 'product_not_found' });
      return;
    }

    const allowedCheck = isAllowedPremiumProduct(product);
    if (!allowedCheck.ok) {
      res.status(403).json({ ok: false, error: 'forbidden_product', message: allowedCheck.reason });
      return;
    }

    if (!product.consumable && ps.ownedProductIds.includes(product.id)) {
      res.status(409).json({
        ok: false,
        error: 'already_owned',
        message: 'Você já possui este item cosmético/permanente na sua conta.',
      });
      return;
    }

    // Specific convenience cap checks
    if (
      product.utilityType === 'storage_expansion' &&
      ps.storageExpansionTier >= MAX_STORAGE_EXPANSION_TIER
    ) {
      res.status(409).json({
        ok: false,
        error: 'max_storage_tier_reached',
        message: 'Seu inventário já atingiu o limite máximo de expansões de cofre.',
      });
      return;
    }
    if (
      product.utilityType === 'loadout_preset_slot' &&
      ps.unlockedLoadoutPresets >= MAX_LOADOUT_PRESETS
    ) {
      res.status(409).json({
        ok: false,
        error: 'max_presets_reached',
        message: 'Todos os slots de predefinição de loadout já foram liberados.',
      });
      return;
    }
    if (product.utilityType === 'auto_organize' && ps.autoOrganizeUnlocked) {
      res.status(409).json({
        ok: false,
        error: 'already_owned',
        message: 'O Organizador Rúnico já está desbloqueado.',
      });
      return;
    }

    const { priceDiamonds } = resolveEffectiveProductPrice(product, state.timedOffers, nowMs);
    if (wallet.crystals < priceDiamonds) {
      res.status(400).json({
        ok: false,
        error: 'insufficient_diamonds',
        requiredDiamonds: priceDiamonds,
        currentDiamonds: wallet.crystals,
        missingDiamonds: priceDiamonds - wallet.crystals,
        message: `Saldo insuficiente. Faltam ${(priceDiamonds - wallet.crystals).toLocaleString('pt-BR')} diamantes.`,
      });
      return;
    }

    const balanceBefore = wallet.crystals;
    wallet.crystals -= priceDiamonds;
    const balanceAfter = wallet.crystals;

    // Apply non-P2W utility effect
    if (!product.consumable) {
      ps.ownedProductIds.push(product.id);
    }

    if (product.utilityType === 'hero_skin' && product.heroId) {
      ps.equippedCosmetics.heroSkins[product.heroId] = product.id;
    } else if (product.utilityType === 'weapon_skin') {
      ps.equippedCosmetics.weaponSkinId = product.id;
    } else if (product.utilityType === 'armor_skin') {
      ps.equippedCosmetics.armorSkinId = product.id;
    } else if (product.utilityType === 'mount_appearance') {
      ps.equippedCosmetics.mountId = product.id;
    } else if (product.utilityType === 'mount_saddle') {
      ps.equippedCosmetics.mountSaddleId = product.id;
    } else if (product.utilityType === 'mount_armor') {
      ps.equippedCosmetics.mountArmorId = product.id;
    } else if (product.utilityType === 'mount_flight_vfx') {
      ps.equippedCosmetics.mountFlightVfxId = product.id;
    } else if (product.utilityType === 'mount_landing_vfx') {
      ps.equippedCosmetics.mountLandingVfxId = product.id;
    } else if (product.utilityType === 'mount_rider_style') {
      ps.equippedCosmetics.mountRiderStyleId = product.id;
    } else if (product.utilityType === 'skill_vfx') {
      ps.equippedCosmetics.skillVfxId = product.id;
    } else if (product.utilityType === 'entrance_effect') {
      ps.equippedCosmetics.entranceEffectId = product.id;
    } else if (product.utilityType === 'emote') {
      ps.equippedCosmetics.emoteId = product.id;
    } else if (product.utilityType === 'relic_piece') {
      if (!ps.ownedRelicIds.includes(product.id)) {
        ps.ownedRelicIds.push(product.id);
      }
    } else if (product.utilityType === 'storage_expansion') {
      ps.storageExpansionTier = Math.min(MAX_STORAGE_EXPANSION_TIER, ps.storageExpansionTier + 1);
    } else if (product.utilityType === 'loadout_preset_slot') {
      ps.unlockedLoadoutPresets = Math.min(MAX_LOADOUT_PRESETS, ps.unlockedLoadoutPresets + 1);
    } else if (product.utilityType === 'auto_organize') {
      ps.autoOrganizeUnlocked = true;
    } else if (product.utilityType === 'cooldown_accel') {
      ps.astralCooldownAccelCharges += 3;
    }

    if (product.titleId && !ps.unlockedTitleIds.includes(product.titleId)) {
      ps.unlockedTitleIds.push(product.titleId);
    }

    const origin: DiamondLedgerOrigin =
      product.utilityType === 'relic_piece'
        ? 'reliquia'
        : product.category === 'conveniencia'
          ? 'conveniencia'
          : product.category === 'temporadas'
            ? 'tesouro_evento'
            : 'loja_premium';

    const ledgerEntry = appendLedger({
      playerId,
      type: 'spend',
      origin,
      amount: priceDiamonds,
      balanceBefore,
      balanceAfter,
      status: 'confirmed',
      itemId: product.id,
      itemName: product.name,
    });

    persist();

    res.json({
      ok: true,
      serverBalances: deps.serializeWalletBalances(wallet),
      playerState: ps,
      ledgerEntry,
      maxEquipmentSlots: getMaxEquipmentSlotsFromTier(ps.storageExpansionTier),
      message: `${product.name} adquirido e habilitado com sucesso!`,
    });
  });

  app.post('/api/premium-economy/equip', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const playerId = body.playerId;
    const action = typeof body.action === 'string' ? body.action.trim() : '';

    if (!deps.isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!deps.requireAccountSession(req, res, playerId)) return;

    const ps = getOrCreatePlayerState(playerId);

    if (action === 'equip_cosmetic') {
      const slot = typeof body.slot === 'string' ? body.slot : '';
      const productId = typeof body.productId === 'string' ? body.productId : null;
      const heroId = typeof body.heroId === 'string' ? (body.heroId as HeroId) : null;

      if (productId !== null && !ps.ownedProductIds.includes(productId) && !ps.unlockedAuraIds.includes(productId)) {
        res.status(403).json({ ok: false, error: 'cosmetic_not_owned' });
        return;
      }

      if (slot === 'hero_skin' && heroId && VALID_HEROES.has(heroId)) {
        if (productId === null) delete ps.equippedCosmetics.heroSkins[heroId];
        else ps.equippedCosmetics.heroSkins[heroId] = productId;
      } else if (slot === 'weapon_skin') {
        ps.equippedCosmetics.weaponSkinId = productId;
      } else if (slot === 'armor_skin') {
        ps.equippedCosmetics.armorSkinId = productId;
      } else if (slot === 'mount') {
        ps.equippedCosmetics.mountId = productId;
      } else if (slot === 'mount_saddle') {
        ps.equippedCosmetics.mountSaddleId = productId;
      } else if (slot === 'mount_armor') {
        ps.equippedCosmetics.mountArmorId = productId;
      } else if (slot === 'mount_flight_vfx') {
        ps.equippedCosmetics.mountFlightVfxId = productId;
      } else if (slot === 'mount_landing_vfx') {
        ps.equippedCosmetics.mountLandingVfxId = productId;
      } else if (slot === 'mount_rider_style') {
        ps.equippedCosmetics.mountRiderStyleId = productId;
      } else if (slot === 'skill_vfx') {
        ps.equippedCosmetics.skillVfxId = productId;
      } else if (slot === 'entrance_effect') {
        ps.equippedCosmetics.entranceEffectId = productId;
      } else if (slot === 'emote') {
        ps.equippedCosmetics.emoteId = productId;
      } else if (slot === 'collection_aura') {
        ps.equippedCosmetics.collectionAuraId = productId;
      } else {
        res.status(400).json({ ok: false, error: 'invalid_cosmetic_slot' });
        return;
      }

      persist();
      res.json({ ok: true, playerState: ps });
      return;
    }

    if (action === 'apply_transmog') {
      const instanceId = typeof body.instanceId === 'string' ? body.instanceId.trim() : '';
      const styleId = typeof body.styleId === 'string' ? body.styleId.trim() : '';
      if (!instanceId) {
        res.status(400).json({ ok: false, error: 'invalid_instance_id' });
        return;
      }
      if (!styleId) {
        delete ps.equipmentVisualStyles[instanceId];
        persist();
        res.json({ ok: true, playerState: ps });
        return;
      }
      const recipe = ASTRAL_WORKSHOP_RECIPES.find((r) => r.id === styleId && r.kind === 'transmog_style');
      if (!recipe || !ps.unlockedTransmogStyles.includes(styleId)) {
        res.status(403).json({ ok: false, error: 'transmog_not_unlocked' });
        return;
      }
      ps.equipmentVisualStyles[instanceId] = {
        styleId: recipe.id,
        styleName: recipe.styleTag ?? recipe.name,
        accentColor: recipe.styleColor ?? '#D4AF37',
        appliedAt: Date.now(),
      };
      persist();
      res.json({ ok: true, playerState: ps });
      return;
    }

    if (action === 'save_preset') {
      const preset = body.preset as Partial<PremiumLoadoutPreset> | undefined;
      if (!preset || typeof preset.id !== 'string' || typeof preset.name !== 'string' || !preset.equipped) {
        res.status(400).json({ ok: false, error: 'invalid_preset' });
        return;
      }
      const existingIdx = ps.loadoutPresets.findIndex((p) => p.id === preset.id);
      if (existingIdx < 0 && ps.loadoutPresets.length >= ps.unlockedLoadoutPresets) {
        res.status(403).json({
          ok: false,
          error: 'preset_limit_reached',
          message: 'Desbloqueie mais slots de predefinição na aba Conveniência.',
        });
        return;
      }
      const nextPreset: PremiumLoadoutPreset = {
        id: preset.id.slice(0, 48),
        name: preset.name.trim().slice(0, 32) || 'Conjunto',
        equipped: preset.equipped,
        heroSkinId: typeof preset.heroSkinId === 'string' ? preset.heroSkinId : null,
        weaponSkinId: typeof preset.weaponSkinId === 'string' ? preset.weaponSkinId : null,
        armorSkinId: typeof preset.armorSkinId === 'string' ? preset.armorSkinId : null,
        mountId: typeof preset.mountId === 'string' ? preset.mountId : null,
        updatedAt: Date.now(),
      };
      if (existingIdx >= 0) ps.loadoutPresets[existingIdx] = nextPreset;
      else ps.loadoutPresets.push(nextPreset);
      persist();
      res.json({ ok: true, playerState: ps });
      return;
    }

    res.status(400).json({ ok: false, error: 'unknown_action' });
  });

  app.post('/api/premium-economy/claim-relic-milestone', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const playerId = body.playerId;
    const setId = typeof body.setId === 'string' ? body.setId.trim() : '';
    const requiredCount = Number(body.requiredCount);

    if (!deps.isValidPlayerId(playerId) || !setId) {
      res.status(400).json({ ok: false, error: 'invalid_milestone_payload' });
      return;
    }
    if (!deps.requireAccountSession(req, res, playerId)) return;

    const setDef = RELIC_SETS.find((s) => s.id === setId);
    const milestone = setDef?.milestones.find((m) => m.requiredCount === requiredCount);
    if (!setDef || !milestone) {
      res.status(404).json({ ok: false, error: 'milestone_not_found' });
      return;
    }

    const ps = getOrCreatePlayerState(playerId);
    const milestoneKey = `${setId}:${requiredCount}`;
    if (ps.claimedRelicMilestones.includes(milestoneKey)) {
      res.status(409).json({ ok: false, error: 'already_claimed' });
      return;
    }

    const ownedInSet = setDef.pieceIds.filter((pid) => ps.ownedRelicIds.includes(pid)).length;
    if (ownedInSet < requiredCount) {
      res.status(400).json({
        ok: false,
        error: 'milestone_requirements_not_met',
        ownedInSet,
        requiredCount,
      });
      return;
    }

    ps.claimedRelicMilestones.push(milestoneKey);
    if (milestone.unlockTitleId && !ps.unlockedTitleIds.includes(milestone.unlockTitleId)) {
      ps.unlockedTitleIds.push(milestone.unlockTitleId);
    }
    if (milestone.unlockAuraId && !ps.unlockedAuraIds.includes(milestone.unlockAuraId)) {
      ps.unlockedAuraIds.push(milestone.unlockAuraId);
      ps.equippedCosmetics.collectionAuraId = milestone.unlockAuraId;
    }

    persist();
    res.json({
      ok: true,
      playerState: ps,
      message: `${milestone.label} desbloqueado!`,
    });
  });

  app.post('/api/premium-economy/claim-free', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const playerId = body.playerId;
    const milestoneId = typeof body.milestoneId === 'string' ? body.milestoneId.trim() : '';
    const observedProgress = Math.max(0, Math.floor(Number(body.progress) || 0));

    if (!deps.isValidPlayerId(playerId) || !milestoneId) {
      res.status(400).json({ ok: false, error: 'invalid_free_claim_payload' });
      return;
    }
    if (!deps.requireAccountSession(req, res, playerId)) return;

    const milestone = FREE_DIAMOND_MILESTONES.find((m) => m.id === milestoneId);
    if (!milestone) {
      res.status(404).json({ ok: false, error: 'milestone_not_found' });
      return;
    }

    const ps = getOrCreatePlayerState(playerId);
    if (ps.claimedFreeMilestoneIds.includes(milestone.id)) {
      res.status(409).json({
        ok: false,
        error: 'already_claimed',
        message: 'Este marco gratuito de diamantes já foi resgatado.',
      });
      return;
    }

    if (observedProgress < milestone.target) {
      res.status(400).json({
        ok: false,
        error: 'milestone_not_reached',
        message: 'Progresso ainda insuficiente para resgatar este marco.',
      });
      return;
    }

    const scaledReward = Math.max(
      1,
      Math.round(milestone.rewardDiamonds * (state.freeConfig.eventBonusMultiplier || 1))
    );
    const capCheck = canGrantFreeDiamonds(playerId, scaledReward);
    if (!capCheck.allowed) {
      res.status(429).json({
        ok: false,
        error: capCheck.reason ?? 'free_diamond_cap_reached',
        freeSummary: getFreeCapSummary(playerId),
        message:
          capCheck.reason === 'daily_free_diamond_cap_reached'
            ? 'Limite diário de diamantes gratuitos atingido. Volte amanhã!'
            : 'Limite semanal de diamantes gratuitos atingido!',
      });
      return;
    }

    const wallet = deps.getOrCreateWallet(playerId);
    const balanceBefore = wallet.crystals;
    wallet.crystals += capCheck.grantedAmount;
    const balanceAfter = wallet.crystals;

    ps.claimedFreeMilestoneIds.push(milestone.id);
    trackFreeDiamondsGranted(playerId, capCheck.grantedAmount);

    const origin: DiamondLedgerOrigin =
      milestone.source === 'weekly_mission'
        ? 'missao_semanal'
        : milestone.source === 'monthly_event'
          ? 'evento_mensal'
          : milestone.source === 'boss_challenge'
            ? 'desafio_chefe'
            : milestone.source === 'achievement'
              ? 'conquista'
              : 'marco_progresso';

    const ledgerEntry = appendLedger({
      playerId,
      type: 'earn',
      origin,
      amount: capCheck.grantedAmount,
      balanceBefore,
      balanceAfter,
      status: 'confirmed',
      itemId: milestone.id,
      itemName: milestone.title,
    });
    persist();

    res.json({
      ok: true,
      grantedDiamonds: capCheck.grantedAmount,
      serverBalances: deps.serializeWalletBalances(wallet),
      playerState: ps,
      freeSummary: getFreeCapSummary(playerId),
      ledgerEntry,
      message: `+${capCheck.grantedAmount} diamantes gratuitos creditados com segurança!`,
    });
  });

  // --- PACOTES DE DIAMANTES: CHECKOUT REAL (NUNCA CREDITA DIAMANTES NO CLIQUE) ---
  app.post('/api/premium-economy/packs/checkout', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const playerId = body.playerId;
    const packId = typeof body.packId === 'string' ? body.packId.trim() : '';
    const provider = body.provider === 'google_play' ? 'google_play' : 'external_psp';

    if (!deps.isValidPlayerId(playerId) || !packId) {
      res.status(400).json({ ok: false, error: 'invalid_pack_checkout' });
      return;
    }
    if (!deps.requireAccountSession(req, res, playerId)) return;

    const pack = state.packs.find((p) => p.id === packId && p.active);
    if (!pack) {
      res.status(404).json({ ok: false, error: 'pack_not_found' });
      return;
    }

    const avail = resolveCheckoutProviderAvailability();
    const providerReady =
      provider === 'google_play' ? avail.googlePlayConfigured : avail.externalPspConfigured;

    if (!providerReady) {
      res.status(503).json({
        ok: false,
        status: 'unavailable',
        diamondsGranted: 0,
        error: 'payment_provider_unavailable',
        message:
          provider === 'google_play'
            ? 'Google Play Billing indisponível neste ambiente web. Nenhuma cobrança foi realizada e nenhum diamante foi creditado.'
            : 'Gateway de pagamento real não configurado no servidor. Nenhum diamante foi creditado.',
      });
      return;
    }

    const bonusMultiplier = pack.promoMultiplierPct > 0 ? 1 + pack.promoMultiplierPct / 100 : 1;
    const totalDiamonds = Math.round((pack.baseDiamonds + pack.bonusDiamonds) * bonusMultiplier);
    const now = Date.now();
    const order: DiamondPackOrderRecord = {
      orderId: `dkord_${now}_${crypto.randomBytes(4).toString('hex')}`,
      playerId,
      packId: pack.id,
      sku: pack.sku,
      diamondsToGrant: totalDiamonds,
      priceBrl: pack.priceBrl,
      provider,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    state.packOrders.unshift(order);
    if (state.packOrders.length > MAX_PACK_ORDERS) {
      state.packOrders.length = MAX_PACK_ORDERS;
    }

    const wallet = deps.getOrCreateWallet(playerId);
    appendLedger({
      playerId,
      type: 'purchase',
      origin: 'pacote_diamantes',
      amount: 0,
      balanceBefore: wallet.crystals,
      balanceAfter: wallet.crystals,
      status: 'pending',
      itemId: pack.id,
      itemName: `${pack.name} (${totalDiamonds} Diamantes) — Aguardando Pagamento`,
      receiptRef: order.orderId,
    });
    persist();

    res.status(202).json({
      ok: true,
      status: 'pending',
      diamondsGranted: 0,
      order,
      serverBalances: deps.serializeWalletBalances(wallet),
      message:
        'Pedido criado como PENDENTE. Os diamantes só serão creditados após validação oficial do pagamento.',
    });
  });

  app.post('/api/premium-economy/packs/verify', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const receiptRef = typeof body.receiptRef === 'string' ? body.receiptRef.trim() : '';

    if (!orderId || !receiptRef || receiptRef.length < 6) {
      res.status(400).json({ ok: false, error: 'invalid_verification_payload' });
      return;
    }

    const order = state.packOrders.find((o) => o.orderId === orderId);
    if (!order) {
      res.status(404).json({ ok: false, error: 'order_not_found' });
      return;
    }

    // Fail-closed: either custom server-side receipt verifier OR valid webhook secret is mandatory
    const expectedSecret = (
      deps.pspWebhookSecret ??
      process.env.DARKORIA_PSP_WEBHOOK_SECRET ??
      ''
    ).trim();
    const providedSecret = String(req.headers['x-psp-webhook-secret'] ?? '').trim();

    if (!deps.verifyExternalReceipt) {
      if (!expectedSecret || !providedSecret || !safeTimingEqual(expectedSecret, providedSecret)) {
        res.status(403).json({
          ok: false,
          diamondsGranted: 0,
          error: 'unverified_payment_source',
          message: 'Confirmação direta pelo cliente bloqueada. Recibo deve ser validado pelo provedor.',
        });
        return;
      }
    }

    if (usedReceiptSet.has(receiptRef) || order.status === 'confirmed') {
      res.status(409).json({
        ok: false,
        diamondsGranted: 0,
        error: 'duplicate_receipt',
        message: 'Este recibo ou pedido já foi processado anteriormente.',
      });
      return;
    }

    let verification: ExternalReceiptVerificationResult;
    if (deps.verifyExternalReceipt) {
      verification = await deps.verifyExternalReceipt({ order, receiptRef, payload: body });
    } else {
      const requestedStatus = String(body.status ?? 'confirmed').toLowerCase();
      verification = {
        status:
          requestedStatus === 'pending'
            ? 'pending'
            : requestedStatus === 'declined'
              ? 'declined'
              : requestedStatus === 'refunded'
                ? 'refunded'
                : 'confirmed',
        receiptRef,
        reason: typeof body.reason === 'string' ? body.reason : undefined,
      };
    }

    const wallet = deps.getOrCreateWallet(order.playerId);
    order.updatedAt = Date.now();
    order.receiptRef = verification.receiptRef;

    if (verification.status === 'pending') {
      order.status = 'pending';
      persist();
      res.status(202).json({
        ok: true,
        status: 'pending',
        diamondsGranted: 0,
        order,
        serverBalances: deps.serializeWalletBalances(wallet),
        message: 'Pagamento ainda pendente de confirmação.',
      });
      return;
    }

    if (verification.status === 'declined') {
      order.status = 'declined';
      order.reason = verification.reason ?? 'Pagamento recusado';
      appendLedger({
        playerId: order.playerId,
        type: 'purchase',
        origin: 'pacote_diamantes',
        amount: 0,
        balanceBefore: wallet.crystals,
        balanceAfter: wallet.crystals,
        status: 'declined',
        itemId: order.packId,
        itemName: `Compra recusada (${order.sku})`,
        receiptRef: verification.receiptRef,
      });
      persist();
      res.status(402).json({
        ok: false,
        status: 'declined',
        diamondsGranted: 0,
        order,
        serverBalances: deps.serializeWalletBalances(wallet),
        message: order.reason,
      });
      return;
    }

    if (verification.status === 'refunded') {
      order.status = 'refunded';
      order.reason = verification.reason ?? 'Pagamento estornado';
      appendLedger({
        playerId: order.playerId,
        type: 'refund',
        origin: 'pacote_diamantes',
        amount: 0,
        balanceBefore: wallet.crystals,
        balanceAfter: wallet.crystals,
        status: 'refunded',
        itemId: order.packId,
        itemName: `Estorno registrado (${order.sku})`,
        receiptRef: verification.receiptRef,
      });
      persist();
      res.json({
        ok: true,
        status: 'refunded',
        diamondsGranted: 0,
        order,
        serverBalances: deps.serializeWalletBalances(wallet),
      });
      return;
    }

    // Confirmed: mark receipt used and atomically credit wallet once
    usedReceiptSet.add(verification.receiptRef);
    order.status = 'confirmed';
    const balanceBefore = wallet.crystals;
    wallet.crystals += order.diamondsToGrant;
    const balanceAfter = wallet.crystals;

    const ledgerEntry = appendLedger({
      playerId: order.playerId,
      type: 'purchase',
      origin: order.provider === 'google_play' ? 'google_play' : 'pacote_diamantes',
      amount: order.diamondsToGrant,
      balanceBefore,
      balanceAfter,
      status: 'confirmed',
      itemId: order.packId,
      itemName: `Pacote Confirmado (${order.diamondsToGrant} Diamantes)`,
      receiptRef: verification.receiptRef,
    });
    persist();

    res.json({
      ok: true,
      status: 'confirmed',
      diamondsGranted: order.diamondsToGrant,
      order,
      serverBalances: deps.serializeWalletBalances(wallet),
      ledgerEntry,
      message: `${order.diamondsToGrant.toLocaleString('pt-BR')} diamantes confirmados e creditados!`,
    });
  });

  // =========================================================================
  // ADMIN PANEL ENDPOINTS — ADMINISTRAÇÃO DA ECONOMIA PREMIUM
  // =========================================================================

  app.get('/api/admin/premium-economy/overview', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const nowMs = Date.now();
    const confirmedOrders = state.packOrders.filter((o) => o.status === 'confirmed');
    const confirmedRevenueBrl = +confirmedOrders
      .reduce((acc, o) => acc + (Number(o.priceBrl) || 0), 0)
      .toFixed(2);

    const spendEntries = state.diamondLedger.filter(
      (e) => e.type === 'spend' && e.status === 'confirmed'
    );
    const earnEntries = state.diamondLedger.filter(
      (e) => e.type === 'earn' && e.status === 'confirmed'
    );

    const totalDiamondsSpent = spendEntries.reduce((acc, e) => acc + e.amount, 0);
    const totalFreeDiamondsGranted = earnEntries.reduce((acc, e) => acc + e.amount, 0);

    const productSalesCount = new Map<string, { itemId: string; itemName: string; count: number; revenueDiamonds: number }>();
    for (const entry of spendEntries) {
      if (!entry.itemId) continue;
      const cur = productSalesCount.get(entry.itemId) ?? {
        itemId: entry.itemId,
        itemName: entry.itemName ?? entry.itemId,
        count: 0,
        revenueDiamonds: 0,
      };
      cur.count += 1;
      cur.revenueDiamonds += entry.amount;
      productSalesCount.set(entry.itemId, cur);
    }

    const topProducts = Array.from(productSalesCount.values())
      .sort((a, b) => b.revenueDiamonds - a.revenueDiamonds || b.count - a.count)
      .slice(0, 10);

    const walletSummaries: Array<{ playerId: string; crystals: number; coins: number }> = [];
    if (deps.getAllWallets) {
      for (const w of deps.getAllWallets()) {
        walletSummaries.push({ playerId: w.playerId, crystals: w.crystals, coins: w.coins });
      }
      walletSummaries.sort((a, b) => b.crystals - a.crystals);
    }

    res.json({
      ok: true,
      serverNowMs: nowMs,
      metrics: {
        confirmedRevenueBrl,
        totalPacksSold: confirmedOrders.length,
        totalDiamondsSpent,
        totalFreeDiamondsGranted,
        activeProductsCount: state.products.filter((p) => p.active).length,
        activeOffersCount: state.timedOffers.filter(
          (o) => o.active && o.startAt <= nowMs && o.endAt > nowMs
        ).length,
        totalCirculatingDiamonds: walletSummaries.reduce((acc, w) => acc + w.crystals, 0),
        trackedPlayersCount: walletSummaries.length,
      },
      topProducts,
      playerBalances: walletSummaries.slice(0, 50),
      products: state.products,
      timedOffers: state.timedOffers,
      packs: state.packs,
      campaign: state.campaign,
      freeConfig: state.freeConfig,
      packOrders: state.packOrders.slice(0, 100),
      recentLedger: state.diamondLedger.slice(0, 150),
      auditLogs: state.auditLogs.slice(0, 120),
    });
  });

  app.post('/api/admin/premium-economy/products', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const id =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 48)
        : `prem_${Date.now()}`;
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 140) : '';
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 260) : '';
    const priceDiamonds = Math.round(Number(body.priceDiamonds) || 0);

    if (!name || priceDiamonds <= 0 || priceDiamonds > 100_000) {
      res.status(400).json({ ok: false, error: 'invalid_product_fields' });
      return;
    }

    const allowedCheck = isAllowedPremiumProduct({
      id,
      name,
      subtitle,
      description,
      utilityType: typeof body.utilityType === 'string' ? body.utilityType : 'event_treasure',
    });
    if (!allowedCheck.ok) {
      res.status(400).json({ ok: false, error: 'forbidden_product', message: allowedCheck.reason });
      return;
    }

    if (state.products.some((p) => p.id === id)) {
      res.status(409).json({ ok: false, error: 'duplicate_product_id' });
      return;
    }

    const now = Date.now();
    const product: PremiumProductDefinition = {
      id,
      name,
      subtitle: subtitle || 'Item cosmético oficial de Darkoria.',
      description: description || 'Item cosmético ou de conveniência sem vantagens de combate.',
      category:
        typeof body.category === 'string' && body.category !== 'destaques'
          ? (body.category as PremiumProductDefinition['category'])
          : 'temporadas',
      utilityType:
        typeof body.utilityType === 'string'
          ? (body.utilityType as PremiumProductDefinition['utilityType'])
          : 'event_treasure',
      rarity:
        typeof body.rarity === 'string'
          ? (body.rarity as PremiumProductDefinition['rarity'])
          : 'epico',
      priceDiamonds,
      featured: Boolean(body.featured),
      active: typeof body.active === 'boolean' ? body.active : true,
      consumable: Boolean(body.consumable),
      cosmeticColor: typeof body.cosmeticColor === 'string' ? body.cosmeticColor : '#D4AF37',
      iconKey: typeof body.iconKey === 'string' ? body.iconKey : 'event_treasure',
      createdAt: now,
      updatedAt: now,
    };

    state.products.unshift(product);
    pushAudit({
      adminEmail: admin.email,
      adminUid: admin.uid,
      action: 'premium_product_create',
      target: product.id,
      details: `Criou produto "${product.name}" (${product.priceDiamonds} diamantes).`,
    });
    persist();
    res.status(201).json({ ok: true, product });
  });

  app.put('/api/admin/premium-economy/products/:productId', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const productId = String(req.params.productId ?? '').trim();
    const product = state.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ ok: false, error: 'product_not_found' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const nextName = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : product.name;
    const nextSub =
      typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 140) : product.subtitle;
    const nextDesc =
      typeof body.description === 'string'
        ? body.description.trim().slice(0, 260)
        : product.description;

    const allowedCheck = isAllowedPremiumProduct({
      id: product.id,
      name: nextName,
      subtitle: nextSub,
      description: nextDesc,
      utilityType: product.utilityType,
    });
    if (!allowedCheck.ok) {
      res.status(400).json({ ok: false, error: 'forbidden_product', message: allowedCheck.reason });
      return;
    }

    if (body.priceDiamonds !== undefined) {
      const nextPrice = Math.round(Number(body.priceDiamonds) || 0);
      if (nextPrice <= 0 || nextPrice > 100_000) {
        res.status(400).json({ ok: false, error: 'invalid_price' });
        return;
      }
      product.priceDiamonds = nextPrice;
    }
    product.name = nextName || product.name;
    product.subtitle = nextSub;
    product.description = nextDesc;
    if (typeof body.active === 'boolean') product.active = body.active;
    if (typeof body.featured === 'boolean') product.featured = body.featured;
    if (typeof body.iconKey === 'string' && body.iconKey.trim()) {
      product.iconKey = body.iconKey.trim().slice(0, 40);
    }
    product.updatedAt = Date.now();

    pushAudit({
      adminEmail: admin.email,
      adminUid: admin.uid,
      action: 'premium_product_update',
      target: product.id,
      details: `Atualizou "${product.name}": ${product.priceDiamonds} diamantes, ativo=${product.active}.`,
    });
    persist();
    res.json({ ok: true, product });
  });

  app.delete('/api/admin/premium-economy/products/:productId', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const productId = String(req.params.productId ?? '').trim();
    const idx = state.products.findIndex((p) => p.id === productId);
    if (idx < 0) {
      res.status(404).json({ ok: false, error: 'product_not_found' });
      return;
    }
    const [removed] = state.products.splice(idx, 1);
    pushAudit({
      adminEmail: admin.email,
      adminUid: admin.uid,
      action: 'premium_product_delete',
      target: productId,
      details: `Removeu o produto "${removed.name}".`,
    });
    persist();
    res.json({ ok: true, deletedId: productId });
  });

  app.post('/api/admin/premium-economy/offers', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
    const product = state.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ ok: false, error: 'product_not_found' });
      return;
    }

    const promoPriceDiamonds = Math.round(Number(body.promoPriceDiamonds) || 0);
    const startAt = Number(body.startAt) || Date.now();
    const endAt = Number(body.endAt) || Date.now() + 86_400_000;

    if (promoPriceDiamonds <= 0 || promoPriceDiamonds >= product.priceDiamonds) {
      res.status(400).json({
        ok: false,
        error: 'invalid_offer_price',
        message: 'O preço promocional deve ser positivo e menor que o preço original real.',
      });
      return;
    }
    if (endAt <= startAt) {
      res.status(400).json({ ok: false, error: 'invalid_offer_window' });
      return;
    }

    const offer: PremiumTimedOffer = {
      id: `off_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      productId,
      label:
        typeof body.label === 'string' && body.label.trim()
          ? body.label.trim().slice(0, 60)
          : 'Oferta Temporária',
      promoPriceDiamonds,
      startAt,
      endAt,
      active: typeof body.active === 'boolean' ? body.active : true,
      createdBy: admin.email,
      createdAt: Date.now(),
    };

    state.timedOffers.unshift(offer);
    pushAudit({
      adminEmail: admin.email,
      adminUid: admin.uid,
      action: 'premium_offer_create',
      target: offer.id,
      details: `Criou oferta em "${product.name}": ${product.priceDiamonds} -> ${offer.promoPriceDiamonds} diamantes.`,
    });
    persist();
    res.status(201).json({ ok: true, offer });
  });

  app.delete('/api/admin/premium-economy/offers/:offerId', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const offerId = String(req.params.offerId ?? '').trim();
    const idx = state.timedOffers.findIndex((o) => o.id === offerId);
    if (idx < 0) {
      res.status(404).json({ ok: false, error: 'offer_not_found' });
      return;
    }
    const [removed] = state.timedOffers.splice(idx, 1);
    pushAudit({
      adminEmail: admin.email,
      adminUid: admin.uid,
      action: 'premium_offer_delete',
      target: offerId,
      details: `Encerrou oferta "${removed.label}".`,
    });
    persist();
    res.json({ ok: true, deletedId: offerId });
  });

  app.put('/api/admin/premium-economy/packs/:packId', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const packId = String(req.params.packId ?? '').trim();
    const pack = state.packs.find((p) => p.id === packId);
    if (!pack) {
      res.status(404).json({ ok: false, error: 'pack_not_found' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    if (typeof body.name === 'string' && body.name.trim()) {
      pack.name = body.name.trim().slice(0, 60);
    }
    if (body.baseDiamonds !== undefined) {
      pack.baseDiamonds = Math.max(10, Math.min(250_000, Math.round(Number(body.baseDiamonds) || 0)));
    }
    if (body.bonusDiamonds !== undefined) {
      pack.bonusDiamonds = Math.max(0, Math.min(250_000, Math.round(Number(body.bonusDiamonds) || 0)));
    }
    if (body.promoMultiplierPct !== undefined) {
      pack.promoMultiplierPct = Math.max(
        0,
        Math.min(200, Math.round(Number(body.promoMultiplierPct) || 0))
      );
    }
    if (body.priceBrl !== undefined) {
      const nextBrl = Number(body.priceBrl);
      if (Number.isFinite(nextBrl) && nextBrl >= 1) {
        pack.priceBrl = +nextBrl.toFixed(2);
        pack.priceLabel = `R$ ${pack.priceBrl.toFixed(2).replace('.', ',')}`;
      }
    }
    if (typeof body.active === 'boolean') pack.active = body.active;
    pack.updatedAt = Date.now();

    pushAudit({
      adminEmail: admin.email,
      adminUid: admin.uid,
      action: 'premium_pack_update',
      target: pack.id,
      details: `Atualizou pacote ${pack.name}: ${pack.baseDiamonds}+${pack.bonusDiamonds} diamantes (${pack.priceLabel}), bônus +${pack.promoMultiplierPct}%.`,
    });
    persist();
    res.json({ ok: true, pack });
  });

  app.put('/api/admin/premium-economy/config', async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.freeConfig && typeof body.freeConfig === 'object') {
      const fc = body.freeConfig as Partial<FreeDiamondCapConfig>;
      if (fc.dailyCap !== undefined) {
        state.freeConfig.dailyCap = Math.max(0, Math.min(5000, Math.round(Number(fc.dailyCap) || 0)));
      }
      if (fc.weeklyCap !== undefined) {
        state.freeConfig.weeklyCap = Math.max(0, Math.min(25000, Math.round(Number(fc.weeklyCap) || 0)));
      }
      if (fc.eventBonusMultiplier !== undefined) {
        state.freeConfig.eventBonusMultiplier = Math.max(
          1,
          Math.min(3, Number(fc.eventBonusMultiplier) || 1)
        );
      }
      if (typeof fc.enabled === 'boolean') {
        state.freeConfig.enabled = fc.enabled;
      }
    }

    if (body.campaign && typeof body.campaign === 'object') {
      const cp = body.campaign as Partial<PremiumCampaignConfig>;
      if (typeof cp.title === 'string' && cp.title.trim()) {
        state.campaign.title = cp.title.trim().slice(0, 90);
      }
      if (typeof cp.subtitle === 'string') {
        state.campaign.subtitle = cp.subtitle.trim().slice(0, 220);
      }
      if (typeof cp.accentColor === 'string' && cp.accentColor.trim()) {
        state.campaign.accentColor = cp.accentColor.trim().slice(0, 20);
      }
      if (typeof cp.active === 'boolean') {
        state.campaign.active = cp.active;
      }
    }

    pushAudit({
      adminEmail: admin.email,
      adminUid: admin.uid,
      action: 'premium_config_update',
      target: 'economy_config',
      details: `Teto diário=${state.freeConfig.dailyCap}, semanal=${state.freeConfig.weeklyCap}, campanha="${state.campaign.title}" (ativa=${state.campaign.active}).`,
    });
    persist();
    res.json({ ok: true, freeConfig: state.freeConfig, campaign: state.campaign });
  });

  return {
    recordExternalCrystalEvent(params) {
      const entry = appendLedger({
        ...params,
        status: params.status ?? 'confirmed',
      });
      persist();
      return entry;
    },
    getFreeCapSummary,
    canGrantFreeDiamonds,
    trackFreeDiamondsGranted,
    getSnapshotState: () => {
      state.usedReceiptRefs = Array.from(usedReceiptSet).slice(-10000);
      return state;
    },
    restoreSnapshotState: (raw, meta) => {
      if (!raw || typeof raw !== 'object') return;
      const incoming = parsePersistedState(raw);
      const incomingSavedAt = resolveIncomingSavedAt(raw, meta);
      const localSavedAt = state.savedAt ?? 0;
      const localHasData =
        localSavedAt > 0 ||
        Object.keys(state.playerStates).length > 0 ||
        state.diamondLedger.length > 0 ||
        state.packOrders.length > 0;
      const authoritative = isIncomingAuthoritative(
        incomingSavedAt,
        localSavedAt,
        localHasData
      );
      if (authoritative) {
        // Configuração (produtos/ofertas/pacotes/campanha/tetos) só vem
        // do lado mais novo: snapshot velho não reativa oferta encerrada
        // nem desfaz teto ajustado pelo admin.
        state.products = incoming.products;
        state.timedOffers = incoming.timedOffers;
        state.packs = incoming.packs;
        state.campaign = incoming.campaign;
        state.freeConfig = incoming.freeConfig;
      }

      const normalizePlayerState = (
        ps: PremiumPlayerState | undefined
      ): PremiumPlayerState => {
        const base = createDefaultPremiumPlayerState();
        if (!ps || typeof ps !== 'object') return base;
        return {
          ...base,
          ...ps,
          equippedCosmetics: {
            ...base.equippedCosmetics,
            ...(ps.equippedCosmetics ?? {}),
            heroSkins: { ...(ps.equippedCosmetics?.heroSkins ?? {}) },
          },
          equipmentVisualStyles: { ...(ps.equipmentVisualStyles ?? {}) },
          loadoutPresets: Array.isArray(ps.loadoutPresets) ? ps.loadoutPresets : [],
        };
      };

      // Conquista é união; campo mutável/consumível vem do lado mais
      // novo; contador de teto nunca volta dentro do mesmo dia/semana.
      const mergePlayerState = (
        localRaw: PremiumPlayerState,
        incomingRaw: PremiumPlayerState
      ): PremiumPlayerState => {
        const local = normalizePlayerState(localRaw);
        const inc = normalizePlayerState(incomingRaw);
        const newer = authoritative ? inc : local;
        const older = authoritative ? local : inc;
        const counterFor = (
          newerValue: number,
          newerKey: string,
          olderValue: number,
          olderKey: string
        ): { value: number; key: string } => {
          if (newerKey === olderKey) {
            return { value: Math.max(newerValue || 0, olderValue || 0), key: newerKey };
          }
          return newerKey > olderKey
            ? { value: newerValue || 0, key: newerKey }
            : { value: olderValue || 0, key: olderKey };
        };
        const daily = counterFor(
          newer.freeEarnedToday,
          newer.freeEarnedTodayDate ?? '',
          older.freeEarnedToday,
          older.freeEarnedTodayDate ?? ''
        );
        const weekly = counterFor(
          newer.freeEarnedWeek,
          newer.freeEarnedWeekKey ?? '',
          older.freeEarnedWeek,
          older.freeEarnedWeekKey ?? ''
        );
        const visualStyles = { ...older.equipmentVisualStyles };
        for (const [key, style] of Object.entries(newer.equipmentVisualStyles)) {
          const existing = visualStyles[key];
          if (!existing || (style?.appliedAt ?? 0) >= (existing.appliedAt ?? 0)) {
            visualStyles[key] = style;
          }
        }
        const equipped = { ...older.equippedCosmetics, ...newer.equippedCosmetics };
        for (const key of Object.keys(equipped) as Array<keyof typeof equipped>) {
          if (equipped[key] === null || equipped[key] === undefined) {
            (equipped as Record<string, unknown>)[key] = older.equippedCosmetics[key];
          }
        }
        equipped.heroSkins = {
          ...older.equippedCosmetics.heroSkins,
          ...newer.equippedCosmetics.heroSkins,
        };
        return {
          ...newer,
          ownedProductIds: unionStrings(local.ownedProductIds, inc.ownedProductIds),
          ownedRelicIds: unionStrings(local.ownedRelicIds, inc.ownedRelicIds),
          claimedRelicMilestones: unionStrings(
            local.claimedRelicMilestones,
            inc.claimedRelicMilestones
          ),
          unlockedTitleIds: unionStrings(local.unlockedTitleIds, inc.unlockedTitleIds),
          unlockedAuraIds: unionStrings(local.unlockedAuraIds, inc.unlockedAuraIds),
          unlockedTransmogStyles: unionStrings(
            local.unlockedTransmogStyles,
            inc.unlockedTransmogStyles
          ),
          claimedFreeMilestoneIds: unionStrings(
            local.claimedFreeMilestoneIds,
            inc.claimedFreeMilestoneIds
          ),
          equipmentVisualStyles: visualStyles,
          equippedCosmetics: equipped,
          loadoutPresets: mergeEntriesById(local.loadoutPresets, inc.loadoutPresets, {
            cap: MAX_LOADOUT_PRESETS,
            keyOf: (preset) => String(preset?.id ?? ''),
            timeOf: (preset) => preset?.updatedAt ?? 0,
          }),
          storageExpansionTier: Math.max(
            local.storageExpansionTier || 0,
            inc.storageExpansionTier || 0
          ),
          unlockedLoadoutPresets: Math.max(
            local.unlockedLoadoutPresets || 0,
            inc.unlockedLoadoutPresets || 0
          ),
          autoOrganizeUnlocked: Boolean(local.autoOrganizeUnlocked || inc.autoOrganizeUnlocked),
          freeEarnedToday: daily.value,
          freeEarnedTodayDate: daily.key,
          freeEarnedWeek: weekly.value,
          freeEarnedWeekKey: weekly.key,
        };
      };

      for (const [playerId, ps] of Object.entries(incoming.playerStates)) {
        const existing = state.playerStates[playerId];
        state.playerStates[playerId] = existing
          ? mergePlayerState(existing, ps)
          : normalizePlayerState(ps);
      }

      const incomingRefs = incoming.usedReceiptRefs.filter(
        (ref): ref is string => typeof ref === 'string'
      );
      const orderedRefs = authoritative
        ? [...usedReceiptSet, ...incomingRefs]
        : [...incomingRefs, ...usedReceiptSet];
      usedReceiptSet = new Set(orderedRefs.slice(-10000));

      const orderRank = (order: DiamondPackOrderRecord): number =>
        order?.status === 'refunded'
          ? 3
          : order?.status === 'declined'
            ? 2
            : order?.status === 'confirmed'
              ? 1
              : 0;
      state.packOrders = mergeEntriesById(state.packOrders, incoming.packOrders, {
        cap: MAX_PACK_ORDERS,
        keyOf: (order) => String(order?.orderId ?? ''),
        timeOf: (order) => order?.updatedAt ?? order?.createdAt ?? 0,
        rankOf: orderRank,
      });
      state.diamondLedger = mergeEntriesById(state.diamondLedger, incoming.diamondLedger, {
        cap: MAX_LEDGER_ENTRIES,
        keyOf: (entry) => String(entry?.id ?? ''),
        timeOf: (entry) => entry?.timestamp ?? 0,
      });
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
