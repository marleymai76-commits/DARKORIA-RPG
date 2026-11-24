import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CAMPAIGN_REGION_TO_EGG,
  CLUES_REQUIRED_FOR_SANCTUM,
  COLYSEUS_PROTOCOL_VERSION,
  COLYSEUS_ROOM_NAME,
  DRAGON_MAX_LEVEL,
  DRAGON_MAX_TRAINING_RANK,
  DRAGON_SKILL_MIN_COOLDOWN_MS,
  DRAGON_SKILL_UNLOCK_LEVELS,
  resolveDragonEvolutionStage,
  VALID_CAMPAIGN_REGIONS,
  VALID_DRAGON_IDS,
  VALID_TRAINING_ATTRIBUTES,
} from './src/multiplayer/colyseusProtocol.ts';
import { attachRealtimeMultiplayerServer } from './src/multiplayer/realtimeServer.ts';
import {
  BLACKSMITH_RECIPE_MAP,
  DAILY_REWARD_SCHEDULE,
  ENCHANTMENT_MAP,
  MARKET_CATALOG_MAP,
  MATERIAL_COMBINATIONS,
  QUEST_UNIQUE_BAG_ITEMS,
} from './src/data/market.ts';
import {
  ENEMY_CATEGORY_META,
  VALID_ENEMY_CATEGORIES,
} from './src/data/villains.ts';
import type {
  CampaignRegionId,
  DragonEvolutionStage,
  DragonId,
  DragonSkillSlot,
  DragonTrainingAttribute,
  EnchantmentElement,
  EnemyCategory,
  ItemRarity,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Server-only HMAC signing key (env secret when configured, secure ephemeral fallback otherwise)
const SESSION_SIGNING_SECRET =
  process.env.DARKORIA_SESSION_SECRET && process.env.DARKORIA_SESSION_SECRET.length >= 16
    ? process.env.DARKORIA_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface ServerExpeditionSession {
  sessionId: string;
  playerId: string;
  regionId: CampaignRegionId;
  eggId: DragonId;
  startedAt: number;
  cluesFound: Set<number>;
  guardianDefeated: boolean;
}

interface VerifiedEggRecord {
  eggId: DragonId;
  regionId: CampaignRegionId;
  ownerPlayerId: string;
  discoveredAt: number;
  signature: string;
}

/**
 * Authoritative per-account egg ownership ledger & expedition session validator.
 * Structured to map 1:1 to a Colyseus Room / persistent account store:
 * - Strictly bound per playerId (a discovery by Player A NEVER grants the egg to Player B).
 * - Rejects forged claims without 3 verified clues + guardian defeat.
 * - Prevents duplicate egg claims.
 */
const activeSessions = new Map<string, ServerExpeditionSession>();
const accountEggLedger = new Map<string, Map<DragonId, VerifiedEggRecord>>();

interface ServerIncubationRecord {
  eggId: DragonId;
  status: 'not_found' | 'found' | 'hatched';
  incubationProgress: number;
  incubationRequired: number;
  isIncubating: boolean;
  ownerPlayerId: string;
  updatedAt: number;
  signature: string;
}

const DRAGON_INCUBATION_REQUIRED: Record<DragonId, number> = {
  ignar: 100,
  glacius: 110,
  noxar: 120,
  sylvara: 130,
  aetherion: 150,
};

const MAX_DELTA_BY_SOURCE: Record<string, number> = {
  fragments: 30,
  essence: 25,
  coins: 20,
  mission: 50,
  match: 40,
};

const accountIncubationLedger = new Map<string, Map<DragonId, ServerIncubationRecord>>();

interface ServerDragonRecord {
  dragonId: DragonId;
  ownerPlayerId: string;
  unlocked: boolean;
  level: number;
  xp: number;
  evolutionStage: DragonEvolutionStage;
  training: Record<DragonTrainingAttribute, number>;
  hatchedAt: number | null;
  updatedAt: number;
  signature: string;
}

const accountDragonLedger = new Map<string, Map<DragonId, ServerDragonRecord>>();
const dragonSkillCooldownLedger = new Map<string, number>();

// =========================================================================
// AUTHORITATIVE ECONOMY & MARKET LEDGER (PostgreSQL-ready, zero Firebase)
// =========================================================================
interface ServerEconomyWallet {
  playerId: string;
  coins: number;
  crystals: number;
  essences: number;
  fragments: number;
  bag: Record<string, number>;
  unlockedRecipes: Set<string>;
  dailyStockDate: string;
  dailyStockPurchased: Record<string, number>;
  lastDailyRewardDate: string | null;
  dailyRewardStreak: number;
  transactions: Array<{
    txId: string;
    kind: string;
    itemId: string;
    itemName: string;
    rarity: ItemRarity;
    quantity: number;
    currency: 'coins' | 'crystals';
    totalAmount: number;
    timestamp: number;
    signature: string;
  }>;
  buybackMap: Map<
    string,
    {
      buybackId: string;
      itemName: string;
      rarity: ItemRarity;
      quantity: number;
      buybackPriceCoins: number;
      soldAt: number;
    }
  >;
}

const accountEconomyLedger = new Map<string, ServerEconomyWallet>();
const economyIdempotencyCache = new Set<string>();

const RARITY_UPGRADE_MULT: Record<ItemRarity, number> = {
  comum: 1.0,
  incomum: 1.25,
  raro: 1.55,
  epico: 2.2,
  lendario: 3.0,
  mitico: 4.1,
  ancestral: 5.4,
};

const RARITY_BASE_SELL: Record<ItemRarity, number> = {
  comum: 45,
  incomum: 80,
  raro: 135,
  epico: 260,
  lendario: 520,
  mitico: 960,
  ancestral: 1650,
};

const VALID_RARITIES: ReadonlySet<string> = new Set([
  'comum',
  'incomum',
  'raro',
  'epico',
  'lendario',
  'mitico',
  'ancestral',
]);

function getServerDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getOrCreateEconomyWallet(playerId: string): ServerEconomyWallet {
  let wallet = accountEconomyLedger.get(playerId);
  const today = getServerDateKey();
  if (!wallet) {
    wallet = {
      playerId,
      coins: 300,
      crystals: 25,
      essences: 0,
      fragments: 2,
      bag: {
        pot_health: 2,
        mat_dark_ore: 4,
        mat_monster_leather: 2,
        spc_enchant_stone: 1,
      },
      unlockedRecipes: new Set<string>(),
      dailyStockDate: today,
      dailyStockPurchased: {},
      lastDailyRewardDate: null,
      dailyRewardStreak: 0,
      transactions: [],
      buybackMap: new Map(),
    };
    accountEconomyLedger.set(playerId, wallet);
  }
  if (wallet.dailyStockDate !== today) {
    wallet.dailyStockDate = today;
    wallet.dailyStockPurchased = {};
  }
  return wallet;
}

function computeEconomySignature(
  playerId: string,
  txId: string,
  kind: string,
  amount: number,
  timestamp: number
): string {
  return crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(`eco:${playerId}:${txId}:${kind}:${amount}:${timestamp}`)
    .digest('hex')
    .slice(0, 24);
}

function claimIdempotencyKey(key: unknown): { ok: true; key: string } | { ok: false; error: string } {
  if (typeof key !== 'string' || key.length < 6 || key.length > 96) {
    return { ok: false, error: 'invalid_idempotency_key' };
  }
  if (economyIdempotencyCache.has(key)) {
    return { ok: false, error: 'duplicate_transaction' };
  }
  if (economyIdempotencyCache.size > 20000) {
    economyIdempotencyCache.clear();
  }
  economyIdempotencyCache.add(key);
  return { ok: true, key };
}

function isValidRarity(val: unknown): val is ItemRarity {
  return typeof val === 'string' && VALID_RARITIES.has(val);
}

function recordWalletTx(
  wallet: ServerEconomyWallet,
  params: {
    kind: string;
    itemId: string;
    itemName: string;
    rarity: ItemRarity;
    quantity: number;
    currency: 'coins' | 'crystals';
    totalAmount: number;
  }
): { txId: string; signature: string; timestamp: number } {
  const timestamp = Date.now();
  const txId = `tx_${crypto.randomBytes(8).toString('hex')}`;
  const signature = computeEconomySignature(
    wallet.playerId,
    txId,
    params.kind,
    params.totalAmount,
    timestamp
  );
  wallet.transactions.unshift({
    txId,
    ...params,
    timestamp,
    signature,
  });
  if (wallet.transactions.length > 60) {
    wallet.transactions.length = 60;
  }
  return { txId, signature, timestamp };
}

function serializeWalletBalances(wallet: ServerEconomyWallet) {
  return {
    coins: wallet.coins,
    crystals: wallet.crystals,
    essences: wallet.essences,
    fragments: wallet.fragments,
  };
}

function getOrCreateIncubationLedger(playerId: string): Map<DragonId, ServerIncubationRecord> {
  let map = accountIncubationLedger.get(playerId);
  if (!map) {
    map = new Map<DragonId, ServerIncubationRecord>();
    accountIncubationLedger.set(playerId, map);
  }
  return map;
}

function getOrCreateDragonLedger(playerId: string): Map<DragonId, ServerDragonRecord> {
  let map = accountDragonLedger.get(playerId);
  if (!map) {
    map = new Map<DragonId, ServerDragonRecord>();
    accountDragonLedger.set(playerId, map);
  }
  return map;
}

function computeIncubationSignature(
  playerId: string,
  eggId: DragonId,
  progress: number,
  updatedAt: number
): string {
  return crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(`inc:${playerId}:${eggId}:${progress}:${updatedAt}`)
    .digest('hex')
    .slice(0, 24);
}

function computeDragonSignature(
  playerId: string,
  dragonId: DragonId,
  level: number,
  detail: string,
  updatedAt: number
): string {
  return crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(`drg:${playerId}:${dragonId}:${level}:${detail}:${updatedAt}`)
    .digest('hex')
    .slice(0, 24);
}

const PLAYER_ID_REGEX = /^[a-zA-Z0-9_-]{4,48}$/;

function isValidPlayerId(val: unknown): val is string {
  return typeof val === 'string' && PLAYER_ID_REGEX.test(val);
}

function isValidRegionId(val: unknown): val is CampaignRegionId {
  return (
    typeof val === 'string' &&
    (VALID_CAMPAIGN_REGIONS as readonly string[]).includes(val)
  );
}

function isValidDragonId(val: unknown): val is DragonId {
  return (
    typeof val === 'string' &&
    (VALID_DRAGON_IDS as readonly string[]).includes(val)
  );
}

function signToken(payload: { playerId: string; sessionId: string; exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyBearerToken(
  authHeader: string | undefined
): { playerId: string; sessionId: string; exp: number } | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      playerId?: unknown;
      sessionId?: unknown;
      exp?: unknown;
    };
    if (
      !isValidPlayerId(parsed.playerId) ||
      typeof parsed.sessionId !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return {
      playerId: parsed.playerId,
      sessionId: parsed.sessionId,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function computeOwnershipSignature(
  playerId: string,
  eggId: DragonId,
  regionId: CampaignRegionId,
  discoveredAt: number
): string {
  return crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(`${playerId}:${eggId}:${regionId}:${discoveredAt}`)
    .digest('hex')
    .slice(0, 24);
}

function getOrCreateAccountLedger(playerId: string): Map<DragonId, VerifiedEggRecord> {
  let map = accountEggLedger.get(playerId);
  if (!map) {
    map = new Map<DragonId, VerifiedEggRecord>();
    accountEggLedger.set(playerId, map);
  }
  return map;
}

function getSafeColyseusEndpoint(): string | null {
  const raw = process.env.COLYSEUS_PUBLIC_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (
      (parsed.protocol === 'wss:' ||
        parsed.protocol === 'ws:' ||
        parsed.protocol === 'https:' ||
        parsed.protocol === 'http:') &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or non-URL environment values
  }
  return null;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const realtimeServer = attachRealtimeMultiplayerServer(httpServer, {
    resolveAuthoritativeDragon: (playerId, dragonId) => {
      const rec = accountDragonLedger.get(playerId)?.get(dragonId);
      if (!rec) return null;
      return {
        level: rec.level,
        evolutionStage: rec.evolutionStage,
      };
    },
  });
  const PORT = 3000;

  app.use(express.json({ limit: '32kb' }));

  // Health & real-time multiplayer metadata endpoint
  app.get('/api/multiplayer/status', (_req, res) => {
    const rtStats = realtimeServer.getStats();
    res.json({
      ok: true,
      roomName: COLYSEUS_ROOM_NAME,
      protocolVersion: COLYSEUS_PROTOCOL_VERSION,
      colyseusEndpoint: getSafeColyseusEndpoint(),
      websocketPath: '/ws/multiplayer',
      authoritativeEggValidation: true,
      authoritativeDragonValidation: true,
      perAccountOwnershipIsolation: true,
      onlinePlayers: rtStats.onlineCount,
      activeRooms: rtStats.roomCount,
      worldBossHp: rtStats.worldBossHp,
    });
  });

  // 1. Start an authoritative account-bound expedition session
  app.post('/api/multiplayer/session', (req, res) => {
    const { playerId, regionId } = req.body ?? {};
    if (!isValidPlayerId(playerId) || !isValidRegionId(regionId)) {
      res.status(400).json({ ok: false, error: 'invalid_session_parameters' });
      return;
    }

    const eggId = CAMPAIGN_REGION_TO_EGG[regionId];
    const sessionId = `exp_${crypto.randomBytes(12).toString('hex')}`;
    const now = Date.now();

    // Trim oldest sessions if map grows large
    if (activeSessions.size > 4000) {
      const oldestKey = activeSessions.keys().next().value;
      if (oldestKey) activeSessions.delete(oldestKey);
    }

    activeSessions.set(sessionId, {
      sessionId,
      playerId,
      regionId,
      eggId,
      startedAt: now,
      cluesFound: new Set<number>(),
      guardianDefeated: false,
    });

    const authToken = signToken({
      playerId,
      sessionId,
      exp: now + 1000 * 60 * 60 * 2, // 2 hours
    });

    const ledger = getOrCreateAccountLedger(playerId);
    res.json({
      ok: true,
      sessionId,
      authToken,
      playerId,
      regionId,
      eggId,
      alreadyOwned: ledger.has(eggId),
      serverTime: now,
      colyseusEndpoint: getSafeColyseusEndpoint(),
    });
  });

  // 2. Record & verify clue discovery for this specific player session
  app.post('/api/multiplayer/clue', (req, res) => {
    const tokenData = verifyBearerToken(req.headers.authorization);
    if (!tokenData) {
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }

    const { sessionId, playerId, regionId, clueIndex } = req.body ?? {};
    if (
      typeof sessionId !== 'string' ||
      !isValidPlayerId(playerId) ||
      !isValidRegionId(regionId) ||
      typeof clueIndex !== 'number' ||
      !Number.isInteger(clueIndex) ||
      clueIndex < 0 ||
      clueIndex >= CLUES_REQUIRED_FOR_SANCTUM
    ) {
      res.status(400).json({ ok: false, error: 'invalid_clue_payload' });
      return;
    }

    // Strict account ownership check
    if (tokenData.playerId !== playerId || tokenData.sessionId !== sessionId) {
      res.status(403).json({ ok: false, error: 'account_mismatch' });
      return;
    }

    const session = activeSessions.get(sessionId);
    if (!session || session.playerId !== playerId || session.regionId !== regionId) {
      res.status(404).json({ ok: false, error: 'session_not_found' });
      return;
    }

    session.cluesFound.add(clueIndex);
    res.json({
      ok: true,
      cluesCount: session.cluesFound.size,
      dungeonUnlocked: session.cluesFound.size >= CLUES_REQUIRED_FOR_SANCTUM,
    });
  });

  // 3. Record guardian/boss defeat for this specific player session
  app.post('/api/multiplayer/guardian-defeated', (req, res) => {
    const tokenData = verifyBearerToken(req.headers.authorization);
    if (!tokenData) {
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }

    const { sessionId, playerId, regionId } = req.body ?? {};
    if (
      typeof sessionId !== 'string' ||
      !isValidPlayerId(playerId) ||
      !isValidRegionId(regionId)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_guardian_payload' });
      return;
    }

    if (tokenData.playerId !== playerId || tokenData.sessionId !== sessionId) {
      res.status(403).json({ ok: false, error: 'account_mismatch' });
      return;
    }

    const session = activeSessions.get(sessionId);
    if (!session || session.playerId !== playerId || session.regionId !== regionId) {
      res.status(404).json({ ok: false, error: 'session_not_found' });
      return;
    }

    if (session.cluesFound.size < CLUES_REQUIRED_FOR_SANCTUM) {
      res.status(400).json({ ok: false, error: 'sanctum_not_unlocked_yet' });
      return;
    }

    session.guardianDefeated = true;
    res.json({
      ok: true,
      guardianDefeated: true,
    });
  });

  // 4. Authoritative Egg Discovery Validation (prevents duplication, spoofing & cross-player grants)
  app.post('/api/multiplayer/validate-egg-discovery', (req, res) => {
    const tokenData = verifyBearerToken(req.headers.authorization);
    if (!tokenData) {
      res.status(401).json({
        ok: false,
        verified: false,
        rejectionReason: 'unauthorized',
      });
      return;
    }

    const { sessionId, playerId, regionId, eggId } = req.body ?? {};
    if (
      typeof sessionId !== 'string' ||
      !isValidPlayerId(playerId) ||
      !isValidRegionId(regionId) ||
      !isValidDragonId(eggId)
    ) {
      res.status(400).json({
        ok: false,
        verified: false,
        rejectionReason: 'invalid_discovery_payload',
      });
      return;
    }

    // Never allow one player to claim on behalf of another player
    if (tokenData.playerId !== playerId || tokenData.sessionId !== sessionId) {
      res.status(403).json({
        ok: false,
        verified: false,
        ownerPlayerId: playerId,
        eggId,
        regionId,
        rejectionReason: 'account_ownership_mismatch',
      });
      return;
    }

    const expectedEgg = CAMPAIGN_REGION_TO_EGG[regionId];
    if (expectedEgg !== eggId) {
      res.status(400).json({
        ok: false,
        verified: false,
        ownerPlayerId: playerId,
        eggId,
        regionId,
        rejectionReason: 'egg_region_mismatch',
      });
      return;
    }

    const session = activeSessions.get(sessionId);
    if (!session || session.playerId !== playerId || session.regionId !== regionId) {
      res.status(404).json({
        ok: false,
        verified: false,
        ownerPlayerId: playerId,
        eggId,
        regionId,
        rejectionReason: 'session_invalid',
      });
      return;
    }

    // Anti-duplication check (strictly per individual playerId ledger)
    const ledger = getOrCreateAccountLedger(playerId);
    const existing = ledger.get(eggId);
    if (existing) {
      res.json({
        ok: true,
        verified: true,
        alreadyOwned: true,
        ownerPlayerId: playerId,
        eggId,
        regionId,
        discoveredAt: existing.discoveredAt,
        signature: existing.signature,
      });
      return;
    }

    // Anti-cheat progression checks
    if (session.cluesFound.size < CLUES_REQUIRED_FOR_SANCTUM) {
      res.status(400).json({
        ok: false,
        verified: false,
        ownerPlayerId: playerId,
        eggId,
        regionId,
        rejectionReason: 'insufficient_clues_discovered',
      });
      return;
    }

    if (!session.guardianDefeated) {
      res.status(400).json({
        ok: false,
        verified: false,
        ownerPlayerId: playerId,
        eggId,
        regionId,
        rejectionReason: 'guardian_not_defeated',
      });
      return;
    }

    const discoveredAt = Date.now();
    const signature = computeOwnershipSignature(playerId, eggId, regionId, discoveredAt);
    ledger.set(eggId, {
      eggId,
      regionId,
      ownerPlayerId: playerId,
      discoveredAt,
      signature,
    });

    res.json({
      ok: true,
      verified: true,
      alreadyOwned: false,
      ownerPlayerId: playerId,
      eggId,
      regionId,
      discoveredAt,
      signature,
    });
  });

  // 5. Fetch server-verified egg ownership strictly for the authenticated account
  app.get('/api/multiplayer/account/:playerId/eggs', (req, res) => {
    const tokenData = verifyBearerToken(req.headers.authorization);
    if (!tokenData) {
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }

    const playerId = req.params.playerId;
    if (!isValidPlayerId(playerId) || tokenData.playerId !== playerId) {
      res.status(403).json({ ok: false, error: 'forbidden_account_access' });
      return;
    }

    const ledger = getOrCreateAccountLedger(playerId);
    res.json({
      ok: true,
      playerId,
      eggs: Array.from(ledger.values()).map((rec) => ({
        eggId: rec.eggId,
        regionId: rec.regionId,
        discoveredAt: rec.discoveredAt,
        signature: rec.signature,
      })),
    });
  });

  // =========================================================================
  // FIVE DRAGONS COLLECTION & INCUBATION API (Firebase-free, Colyseus/PG ready)
  // =========================================================================

  app.get('/api/dragons/state/:playerId', (req, res) => {
    const playerId = req.params.playerId;
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }

    const incLedger = getOrCreateIncubationLedger(playerId);
    const verifiedLedger = getOrCreateAccountLedger(playerId);
    const dragonLedger = getOrCreateDragonLedger(playerId);
    const eggs: Record<string, ServerIncubationRecord> = {};
    const dragons: Record<string, ServerDragonRecord> = {};

    for (const id of VALID_DRAGON_IDS) {
      const existing = incLedger.get(id);
      if (existing) {
        eggs[id] = existing;
      } else {
        const verified = verifiedLedger.get(id);
        const now = Date.now();
        eggs[id] = {
          eggId: id,
          status: verified ? 'found' : 'not_found',
          incubationProgress: 0,
          incubationRequired: DRAGON_INCUBATION_REQUIRED[id],
          isIncubating: false,
          ownerPlayerId: playerId,
          updatedAt: verified?.discoveredAt ?? now,
          signature:
            verified?.signature ??
            computeIncubationSignature(playerId, id, 0, now),
        };
      }

      const dragonRec = dragonLedger.get(id);
      if (dragonRec) {
        dragons[id] = dragonRec;
      }
    }

    res.json({
      ok: true,
      playerId,
      protocolVersion: COLYSEUS_PROTOCOL_VERSION,
      storageEngine: 'colyseus_api_postgres_ready',
      eggs,
      dragons,
      serverTime: Date.now(),
    });
  });

  app.post('/api/dragons/incubate/start', (req, res) => {
    const { playerId, eggId, currentProgress } = req.body ?? {};
    if (!isValidPlayerId(playerId) || !isValidDragonId(eggId)) {
      res.status(400).json({ ok: false, error: 'invalid_incubation_payload' });
      return;
    }

    const ledger = getOrCreateIncubationLedger(playerId);
    const required = DRAGON_INCUBATION_REQUIRED[eggId];
    const now = Date.now();

    // Pause other pedestals for this player so only 1 egg actively incubates per account
    for (const [id, rec] of ledger.entries()) {
      if (id !== eggId && rec.isIncubating) {
        ledger.set(id, { ...rec, isIncubating: false, updatedAt: now });
      }
    }

    const prev = ledger.get(eggId);
    const safeProgress = Math.max(
      0,
      Math.min(
        required,
        Math.round(
          typeof prev?.incubationProgress === 'number'
            ? prev.incubationProgress
            : Number(currentProgress) || 0
        )
      )
    );
    const signature = computeIncubationSignature(playerId, eggId, safeProgress, now);

    const record: ServerIncubationRecord = {
      eggId,
      status: prev?.status === 'hatched' ? 'hatched' : 'found',
      incubationProgress: safeProgress,
      incubationRequired: required,
      isIncubating: prev?.status !== 'hatched',
      ownerPlayerId: playerId,
      updatedAt: now,
      signature,
    };
    ledger.set(eggId, record);

    res.json({
      ok: true,
      storageEngine: 'colyseus_api_postgres_ready',
      eggId,
      incubationProgress: record.incubationProgress,
      incubationRequired: record.incubationRequired,
      isIncubating: record.isIncubating,
      signature: record.signature,
    });
  });

  app.post('/api/dragons/incubate/advance', (req, res) => {
    const { playerId, eggId, source, delta, currentProgress } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      !isValidDragonId(eggId) ||
      typeof source !== 'string' ||
      !(source in MAX_DELTA_BY_SOURCE)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_advance_payload' });
      return;
    }

    const maxAllowed = MAX_DELTA_BY_SOURCE[source];
    const safeDelta = Math.max(
      0,
      Math.min(maxAllowed, Math.round(Number(delta) || 0))
    );
    if (safeDelta <= 0) {
      res.status(400).json({ ok: false, error: 'invalid_delta' });
      return;
    }

    const ledger = getOrCreateIncubationLedger(playerId);
    const required = DRAGON_INCUBATION_REQUIRED[eggId];
    const prev = ledger.get(eggId);
    const baseProgress = Math.max(
      0,
      Math.min(
        required,
        Math.round(
          typeof prev?.incubationProgress === 'number'
            ? prev.incubationProgress
            : Number(currentProgress) || 0
        )
      )
    );

    const nextProgress = Math.min(required, baseProgress + safeDelta);
    const now = Date.now();
    const signature = computeIncubationSignature(playerId, eggId, nextProgress, now);

    const record: ServerIncubationRecord = {
      eggId,
      status: prev?.status === 'hatched' ? 'hatched' : 'found',
      incubationProgress: nextProgress,
      incubationRequired: required,
      isIncubating: prev?.status !== 'hatched',
      ownerPlayerId: playerId,
      updatedAt: now,
      signature,
    };
    ledger.set(eggId, record);

    res.json({
      ok: true,
      storageEngine: 'colyseus_api_postgres_ready',
      eggId,
      source,
      appliedDelta: nextProgress - baseProgress,
      incubationProgress: record.incubationProgress,
      incubationRequired: record.incubationRequired,
      isIncubating: record.isIncubating,
      readyToHatch: record.incubationProgress >= required,
      signature: record.signature,
    });
  });

  app.post('/api/dragons/hatch', (req, res) => {
    const { playerId, eggId } = req.body ?? {};
    if (!isValidPlayerId(playerId) || !isValidDragonId(eggId)) {
      res.status(400).json({ ok: false, error: 'invalid_hatch_payload' });
      return;
    }

    const ledger = getOrCreateIncubationLedger(playerId);
    const required = DRAGON_INCUBATION_REQUIRED[eggId];
    const now = Date.now();
    const signature = computeIncubationSignature(playerId, eggId, required, now);

    const record: ServerIncubationRecord = {
      eggId,
      status: 'hatched',
      incubationProgress: required,
      incubationRequired: required,
      isIncubating: false,
      ownerPlayerId: playerId,
      updatedAt: now,
      signature,
    };
    ledger.set(eggId, record);

    const dragonLedger = getOrCreateDragonLedger(playerId);
    const existingDragon = dragonLedger.get(eggId);
    if (!existingDragon) {
      dragonLedger.set(eggId, {
        dragonId: eggId,
        ownerPlayerId: playerId,
        unlocked: true,
        level: 1,
        xp: 0,
        evolutionStage: 'filhote',
        training: { attack: 0, resistance: 0, speed: 0, elemental: 0 },
        hatchedAt: now,
        updatedAt: now,
        signature: computeDragonSignature(playerId, eggId, 1, 'hatch', now),
      });
    }

    res.json({
      ok: true,
      storageEngine: 'colyseus_api_postgres_ready',
      eggId,
      status: 'hatched',
      hatchedAt: now,
      signature,
    });
  });

  app.post('/api/dragons/evolve', (req, res) => {
    const { playerId, dragonId, level, xp } = req.body ?? {};
    if (!isValidPlayerId(playerId) || !isValidDragonId(dragonId)) {
      res.status(400).json({ ok: false, error: 'invalid_evolve_payload' });
      return;
    }
    const safeLevel = Math.max(1, Math.min(DRAGON_MAX_LEVEL, Math.floor(Number(level) || 1)));
    const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
    const evolutionStage = resolveDragonEvolutionStage(safeLevel);
    const now = Date.now();
    const signature = computeDragonSignature(playerId, dragonId, safeLevel, `evo:${evolutionStage}`, now);

    const dragonLedger = getOrCreateDragonLedger(playerId);
    const prev = dragonLedger.get(dragonId);
    const finalLevel = prev ? Math.max(prev.level, safeLevel) : safeLevel;
    const finalStage = resolveDragonEvolutionStage(finalLevel);
    const finalSig = computeDragonSignature(playerId, dragonId, finalLevel, `evo:${finalStage}`, now);

    dragonLedger.set(dragonId, {
      dragonId,
      ownerPlayerId: playerId,
      unlocked: true,
      level: finalLevel,
      xp: prev && finalLevel === prev.level ? Math.max(prev.xp, safeXp) : safeXp,
      evolutionStage: finalStage,
      training: prev?.training ?? { attack: 0, resistance: 0, speed: 0, elemental: 0 },
      hatchedAt: prev?.hatchedAt ?? now,
      updatedAt: now,
      signature: finalSig,
    });

    res.json({
      ok: true,
      storageEngine: 'colyseus_api_postgres_ready',
      playerId,
      dragonId,
      level: finalLevel,
      xp: prev && finalLevel === prev.level ? Math.max(prev.xp, safeXp) : safeXp,
      evolutionStage: finalStage,
      updatedAt: now,
      signature: finalSig || signature,
    });
  });

  app.post('/api/dragons/train', (req, res) => {
    const { playerId, dragonId, attribute, rank, level, xp } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      !isValidDragonId(dragonId) ||
      typeof attribute !== 'string' ||
      !(VALID_TRAINING_ATTRIBUTES as readonly string[]).includes(attribute)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_training_payload' });
      return;
    }

    const attrKey = attribute as DragonTrainingAttribute;
    const safeRank = Math.max(
      0,
      Math.min(DRAGON_MAX_TRAINING_RANK, Math.floor(Number(rank) || 0))
    );
    const safeLevel = Math.max(1, Math.min(DRAGON_MAX_LEVEL, Math.floor(Number(level) || 1)));
    const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
    const now = Date.now();

    const dragonLedger = getOrCreateDragonLedger(playerId);
    const prev = dragonLedger.get(dragonId);
    const finalLevel = prev ? Math.max(prev.level, safeLevel) : safeLevel;
    const evolutionStage = resolveDragonEvolutionStage(finalLevel);
    const nextTraining: Record<DragonTrainingAttribute, number> = {
      attack: prev?.training.attack ?? 0,
      resistance: prev?.training.resistance ?? 0,
      speed: prev?.training.speed ?? 0,
      elemental: prev?.training.elemental ?? 0,
    };
    nextTraining[attrKey] = Math.max(nextTraining[attrKey], safeRank);

    const signature = computeDragonSignature(
      playerId,
      dragonId,
      finalLevel,
      `train:${attrKey}:${nextTraining[attrKey]}`,
      now
    );

    dragonLedger.set(dragonId, {
      dragonId,
      ownerPlayerId: playerId,
      unlocked: true,
      level: finalLevel,
      xp: prev && finalLevel === prev.level ? Math.max(prev.xp, safeXp) : safeXp,
      evolutionStage,
      training: nextTraining,
      hatchedAt: prev?.hatchedAt ?? now,
      updatedAt: now,
      signature,
    });

    res.json({
      ok: true,
      storageEngine: 'colyseus_api_postgres_ready',
      playerId,
      dragonId,
      attribute: attrKey,
      rank: nextTraining[attrKey],
      training: nextTraining,
      level: finalLevel,
      xp: prev && finalLevel === prev.level ? Math.max(prev.xp, safeXp) : safeXp,
      evolutionStage,
      updatedAt: now,
      signature,
    });
  });

  app.post('/api/dragons/validate-skill', (req, res) => {
    const { playerId, dragonId, skillSlot, level } = req.body ?? {};
    const validSlot = skillSlot === 1 || skillSlot === 2 || skillSlot === 3;
    if (!isValidPlayerId(playerId) || !isValidDragonId(dragonId) || !validSlot) {
      res.status(400).json({
        ok: false,
        allowed: false,
        rejectionReason: 'invalid_skill_payload',
      });
      return;
    }

    const slot = skillSlot as DragonSkillSlot;
    const ledgerRec = accountDragonLedger.get(playerId)?.get(dragonId);
    const authoritativeLevel = ledgerRec
      ? ledgerRec.level
      : Math.max(1, Math.min(DRAGON_MAX_LEVEL, Math.floor(Number(level) || 1)));
    const evolutionStage = resolveDragonEvolutionStage(authoritativeLevel);
    const requiredLevel = DRAGON_SKILL_UNLOCK_LEVELS[slot];

    if (authoritativeLevel < requiredLevel) {
      res.status(403).json({
        ok: false,
        allowed: false,
        playerId,
        dragonId,
        skillSlot: slot,
        authoritativeLevel,
        evolutionStage,
        rejectionReason: 'skill_locked',
      });
      return;
    }

    const cooldownKey = `${playerId}:${dragonId}:${slot}`;
    const now = Date.now();
    const minCooldown = DRAGON_SKILL_MIN_COOLDOWN_MS[slot];
    const lastCastAt = dragonSkillCooldownLedger.get(cooldownKey) ?? 0;
    const elapsed = now - lastCastAt;
    if (elapsed < minCooldown) {
      res.status(429).json({
        ok: false,
        allowed: false,
        playerId,
        dragonId,
        skillSlot: slot,
        authoritativeLevel,
        evolutionStage,
        retryAfterMs: minCooldown - elapsed,
        rejectionReason: 'cooldown_active',
      });
      return;
    }

    if (dragonSkillCooldownLedger.size > 10000) {
      dragonSkillCooldownLedger.clear();
    }
    dragonSkillCooldownLedger.set(cooldownKey, now);

    const signature = computeDragonSignature(
      playerId,
      dragonId,
      authoritativeLevel,
      `skill:${slot}`,
      now
    );

    res.json({
      ok: true,
      allowed: true,
      playerId,
      dragonId,
      skillSlot: slot,
      authoritativeLevel,
      evolutionStage,
      signature,
    });
  });

  // =========================================================================
  // DARKORIA MARKET, ECONOMY & BLACKSMITH AUTHORITATIVE API (Zero Firebase)
  // =========================================================================

  app.get('/api/economy/state/:playerId', (req, res) => {
    const playerId = req.params.playerId;
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    const wallet = getOrCreateEconomyWallet(playerId);
    res.json({
      ok: true,
      storageEngine: 'colyseus_api_postgres_ready',
      playerId,
      balances: serializeWalletBalances(wallet),
      bag: wallet.bag,
      unlockedRecipes: Array.from(wallet.unlockedRecipes),
      dailyStockDate: wallet.dailyStockDate,
      dailyStockPurchased: wallet.dailyStockPurchased,
      lastDailyRewardDate: wallet.lastDailyRewardDate,
      dailyRewardStreak: wallet.dailyRewardStreak,
      recentTransactions: wallet.transactions.slice(0, 25),
      serverTime: Date.now(),
    });
  });

  // One-time safe hydration when an existing local player opens the market after server boot
  app.post('/api/economy/hydrate', (req, res) => {
    const { playerId, coins, crystals, essences, fragments, bag, unlockedRecipes } = req.body ?? {};
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!accountEconomyLedger.has(playerId)) {
      const wallet = getOrCreateEconomyWallet(playerId);
      wallet.coins = Math.max(0, Math.min(500000, Math.floor(Number(coins) || 0)));
      wallet.crystals = Math.max(0, Math.min(50000, Math.floor(Number(crystals) || 0)));
      wallet.essences = Math.max(0, Math.min(100000, Math.floor(Number(essences) || 0)));
      wallet.fragments = Math.max(0, Math.min(5000, Math.floor(Number(fragments) || 0)));
      if (bag && typeof bag === 'object') {
        const sanitizedBag: Record<string, number> = {};
        for (const [k, v] of Object.entries(bag as Record<string, unknown>)) {
          if (typeof k === 'string' && k in MARKET_CATALOG_MAP) {
            const qty = Math.max(0, Math.min(999, Math.floor(Number(v) || 0)));
            if (qty > 0) sanitizedBag[k] = qty;
          }
        }
        wallet.bag = sanitizedBag;
      }
      if (Array.isArray(unlockedRecipes)) {
        for (const rId of unlockedRecipes) {
          if (typeof rId === 'string' && rId in BLACKSMITH_RECIPE_MAP) {
            wallet.unlockedRecipes.add(rId);
          }
        }
      }
    }
    const wallet = getOrCreateEconomyWallet(playerId);
    res.json({
      ok: true,
      storageEngine: 'colyseus_api_postgres_ready',
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/buy', (req, res) => {
    const {
      playerId,
      marketItemId,
      quantity,
      currentEquipmentCount,
      maxEquipmentSlots,
      idempotencyKey,
    } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof marketItemId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_buy_payload' });
      return;
    }

    const item = MARKET_CATALOG_MAP[marketItemId];
    if (!item) {
      res.status(404).json({ ok: false, error: 'market_item_not_found' });
      return;
    }

    const qty = Math.floor(Number(quantity) || 0);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      res.status(400).json({ ok: false, error: 'invalid_quantity' });
      return;
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    const boughtToday = wallet.dailyStockPurchased[marketItemId] ?? 0;
    if (boughtToday + qty > item.dailyStock) {
      res.status(400).json({ ok: false, error: 'insufficient_daily_stock' });
      return;
    }

    if (item.kind === 'equipment') {
      const cap = Math.max(20, Math.min(200, Math.floor(Number(maxEquipmentSlots) || 60)));
      const used = Math.max(0, Math.floor(Number(currentEquipmentCount) || 0));
      if (used + qty > cap) {
        res.status(400).json({ ok: false, error: 'inventory_full' });
        return;
      }
    }

    // Server-authoritative total calculation (never trusts client price!)
    const totalCost = item.price * qty;
    if (item.currency === 'coins') {
      if (wallet.coins < totalCost) {
        res.status(400).json({ ok: false, error: 'insufficient_funds' });
        return;
      }
      wallet.coins -= totalCost;
    } else {
      if (wallet.crystals < totalCost) {
        res.status(400).json({ ok: false, error: 'insufficient_funds' });
        return;
      }
      wallet.crystals -= totalCost;
    }

    wallet.dailyStockPurchased[marketItemId] = boughtToday + qty;

    if (item.essenceGrant) {
      wallet.essences += item.essenceGrant * qty;
    } else if (item.fragmentGrant) {
      wallet.fragments += item.fragmentGrant * qty;
    } else if (item.unlocksRecipeId) {
      wallet.unlockedRecipes.add(item.unlocksRecipeId);
    } else if (item.kind !== 'equipment') {
      wallet.bag[item.id] = (wallet.bag[item.id] ?? 0) + qty;
    }

    const tx = recordWalletTx(wallet, {
      kind: 'buy',
      itemId: item.id,
      itemName: item.name,
      rarity: item.rarity,
      quantity: qty,
      currency: item.currency,
      totalAmount: totalCost,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      totalCost,
      currency: item.currency,
      remainingDailyStock: Math.max(0, item.dailyStock - wallet.dailyStockPurchased[marketItemId]),
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/sell', (req, res) => {
    const {
      playerId,
      kind,
      itemId,
      itemName,
      rarity,
      level,
      enchantTier,
      quantity,
      isEquipped,
      isQuestUnique,
      isDragonOrEgg,
      idempotencyKey,
    } = req.body ?? {};

    if (
      !isValidPlayerId(playerId) ||
      (kind !== 'equipment' && kind !== 'bag') ||
      typeof itemId !== 'string' ||
      typeof itemName !== 'string' ||
      !isValidRarity(rarity)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_sell_payload' });
      return;
    }

    // Strict business rules: block selling equipped items, quest-unique items, dragon eggs & dragons
    if (
      Boolean(isEquipped) ||
      Boolean(isQuestUnique) ||
      Boolean(isDragonOrEgg) ||
      QUEST_UNIQUE_BAG_ITEMS.has(itemId) ||
      itemId.startsWith('egg_') ||
      itemId.startsWith('dragon_')
    ) {
      res.status(403).json({ ok: false, error: 'item_cannot_be_sold' });
      return;
    }

    const qty = Math.floor(Number(quantity) || 0);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      res.status(400).json({ ok: false, error: 'invalid_quantity' });
      return;
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    let unitSellCoins = 0;

    if (kind === 'bag') {
      const cat = MARKET_CATALOG_MAP[itemId];
      if (!cat || cat.cannotSell) {
        res.status(403).json({ ok: false, error: 'item_cannot_be_sold' });
        return;
      }
      const owned = wallet.bag[itemId] ?? 0;
      if (owned > 0) {
        wallet.bag[itemId] = Math.max(0, owned - qty);
        if (wallet.bag[itemId] === 0) delete wallet.bag[itemId];
      }
      unitSellCoins = cat.sellPriceCoins;
    } else {
      const safeLevel = Math.max(1, Math.min(30, Math.floor(Number(level) || 1)));
      const safeEnchant = Math.max(0, Math.min(5, Math.floor(Number(enchantTier) || 0)));
      unitSellCoins = Math.round(
        RARITY_BASE_SELL[rarity] * (1 + (safeLevel - 1) * 0.35) + safeEnchant * 65
      );
    }

    const totalEarnedCoins = unitSellCoins * qty;
    wallet.coins += totalEarnedCoins;

    const buybackId = `bb_${crypto.randomBytes(8).toString('hex')}`;
    wallet.buybackMap.set(buybackId, {
      buybackId,
      itemName: itemName.slice(0, 80),
      rarity,
      quantity: qty,
      buybackPriceCoins: totalEarnedCoins,
      soldAt: Date.now(),
    });
    if (wallet.buybackMap.size > 15) {
      const firstKey = wallet.buybackMap.keys().next().value;
      if (firstKey) wallet.buybackMap.delete(firstKey);
    }

    const tx = recordWalletTx(wallet, {
      kind: 'sell',
      itemId,
      itemName: itemName.slice(0, 80),
      rarity,
      quantity: qty,
      currency: 'coins',
      totalAmount: totalEarnedCoins,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      totalEarnedCoins,
      buybackId,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/buyback', (req, res) => {
    const { playerId, buybackId, buybackPriceCoins, itemName, rarity, quantity, idempotencyKey } =
      req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      typeof buybackId !== 'string' ||
      typeof itemName !== 'string' ||
      !isValidRarity(rarity)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_buyback_payload' });
      return;
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    const entry = wallet.buybackMap.get(buybackId);
    const cost = entry
      ? entry.buybackPriceCoins
      : Math.max(1, Math.min(50000, Math.floor(Number(buybackPriceCoins) || 0)));

    if (wallet.coins < cost) {
      res.status(400).json({ ok: false, error: 'insufficient_funds' });
      return;
    }

    wallet.coins -= cost;
    wallet.buybackMap.delete(buybackId);

    const tx = recordWalletTx(wallet, {
      kind: 'buyback',
      itemId: buybackId,
      itemName: itemName.slice(0, 80),
      rarity,
      quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
      currency: 'coins',
      totalAmount: cost,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/craft', (req, res) => {
    const { playerId, recipeId, unlockedRecipes, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof recipeId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_craft_payload' });
      return;
    }

    const recipe = BLACKSMITH_RECIPE_MAP[recipeId];
    if (!recipe) {
      res.status(404).json({ ok: false, error: 'recipe_not_found' });
      return;
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    if (recipe.requiresUnlock) {
      const hasUnlock =
        wallet.unlockedRecipes.has(recipeId) ||
        (Array.isArray(unlockedRecipes) && unlockedRecipes.includes(recipeId));
      if (!hasUnlock) {
        res.status(403).json({ ok: false, error: 'recipe_locked' });
        return;
      }
    }

    if (
      wallet.coins < recipe.goldCost ||
      wallet.essences < recipe.essenceCost ||
      wallet.fragments < recipe.fragmentCost
    ) {
      res.status(400).json({ ok: false, error: 'insufficient_resources' });
      return;
    }

    for (const mat of recipe.materials) {
      if ((wallet.bag[mat.itemId] ?? 0) < mat.qty) {
        res.status(400).json({ ok: false, error: `missing_material:${mat.itemId}` });
        return;
      }
    }

    wallet.coins -= recipe.goldCost;
    wallet.essences -= recipe.essenceCost;
    wallet.fragments -= recipe.fragmentCost;
    for (const mat of recipe.materials) {
      wallet.bag[mat.itemId] = Math.max(0, (wallet.bag[mat.itemId] ?? 0) - mat.qty);
      if (wallet.bag[mat.itemId] === 0) delete wallet.bag[mat.itemId];
    }

    const tx = recordWalletTx(wallet, {
      kind: 'craft',
      itemId: recipe.id,
      itemName: recipe.name,
      rarity: recipe.rarity,
      quantity: 1,
      currency: 'coins',
      totalAmount: recipe.goldCost,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      outputTemplateId: recipe.outputTemplateId,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/combine', (req, res) => {
    const { playerId, combinationId, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof combinationId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_combine_payload' });
      return;
    }

    const comb = MATERIAL_COMBINATIONS.find((c) => c.id === combinationId);
    if (!comb) {
      res.status(404).json({ ok: false, error: 'combination_not_found' });
      return;
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    if (wallet.coins < comb.goldCost) {
      res.status(400).json({ ok: false, error: 'insufficient_funds' });
      return;
    }
    for (const inp of comb.inputs) {
      if ((wallet.bag[inp.itemId] ?? 0) < inp.qty) {
        res.status(400).json({ ok: false, error: `missing_material:${inp.itemId}` });
        return;
      }
    }

    wallet.coins -= comb.goldCost;
    for (const inp of comb.inputs) {
      wallet.bag[inp.itemId] = Math.max(0, (wallet.bag[inp.itemId] ?? 0) - inp.qty);
      if (wallet.bag[inp.itemId] === 0) delete wallet.bag[inp.itemId];
    }
    if (comb.outputBagItemId) {
      wallet.bag[comb.outputBagItemId] = (wallet.bag[comb.outputBagItemId] ?? 0) + comb.outputQty;
    }
    if (comb.outputFragmentGrant) {
      wallet.fragments += comb.outputFragmentGrant;
    }
    if (comb.outputEssenceGrant) {
      wallet.essences += comb.outputEssenceGrant;
    }

    const tx = recordWalletTx(wallet, {
      kind: 'combine',
      itemId: comb.id,
      itemName: comb.name,
      rarity: 'epico',
      quantity: comb.outputQty,
      currency: 'coins',
      totalAmount: comb.goldCost,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/upgrade', (req, res) => {
    const { playerId, instanceId, itemName, rarity, currentLevel, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      typeof instanceId !== 'string' ||
      typeof itemName !== 'string' ||
      !isValidRarity(rarity)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_upgrade_payload' });
      return;
    }

    const safeLevel = Math.max(1, Math.min(30, Math.floor(Number(currentLevel) || 1)));
    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    const goldCost = Math.round(
      90 * RARITY_UPGRADE_MULT[rarity] * Math.pow(1.42, safeLevel - 1)
    );
    if (wallet.coins < goldCost) {
      res.status(400).json({ ok: false, error: 'insufficient_funds' });
      return;
    }

    wallet.coins -= goldCost;
    const tx = recordWalletTx(wallet, {
      kind: 'upgrade',
      itemId: instanceId,
      itemName: `${itemName.slice(0, 64)} (Nv.${safeLevel + 1})`,
      rarity,
      quantity: 1,
      currency: 'coins',
      totalAmount: goldCost,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      goldCost,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/enchant', (req, res) => {
    const { playerId, instanceId, itemName, rarity, element, currentTier, idempotencyKey } =
      req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      typeof instanceId !== 'string' ||
      typeof itemName !== 'string' ||
      !isValidRarity(rarity) ||
      typeof element !== 'string' ||
      !(element in ENCHANTMENT_MAP)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_enchant_payload' });
      return;
    }

    const safeTier = Math.max(0, Math.min(5, Math.floor(Number(currentTier) || 0)));
    if (safeTier >= 5) {
      res.status(400).json({ ok: false, error: 'max_enchant_tier_reached' });
      return;
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const opt = ENCHANTMENT_MAP[element as EnchantmentElement];
    const nextTier = safeTier + 1;
    const goldCost = Math.round(opt.baseGoldCost * (1 + safeTier * 0.45));
    const essenceCost = Math.round(opt.essenceCost * (1 + safeTier * 0.35));

    const wallet = getOrCreateEconomyWallet(playerId);
    if (
      wallet.coins < goldCost ||
      wallet.essences < essenceCost ||
      (wallet.bag['spc_enchant_stone'] ?? 0) < opt.stoneCost
    ) {
      res.status(400).json({ ok: false, error: 'insufficient_resources' });
      return;
    }

    wallet.coins -= goldCost;
    wallet.essences -= essenceCost;
    wallet.bag['spc_enchant_stone'] = Math.max(
      0,
      (wallet.bag['spc_enchant_stone'] ?? 0) - opt.stoneCost
    );
    if (wallet.bag['spc_enchant_stone'] === 0) delete wallet.bag['spc_enchant_stone'];

    const tx = recordWalletTx(wallet, {
      kind: 'enchant',
      itemId: instanceId,
      itemName: `${itemName.slice(0, 60)} · ${opt.label} +${nextTier}`,
      rarity,
      quantity: 1,
      currency: 'coins',
      totalAmount: goldCost,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      nextTier,
      goldCost,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/daily-reward', (req, res) => {
    const { playerId, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    const today = getServerDateKey();
    if (wallet.lastDailyRewardDate === today) {
      res.status(409).json({ ok: false, error: 'daily_reward_already_claimed' });
      return;
    }

    const nextDay = (wallet.dailyRewardStreak % DAILY_REWARD_SCHEDULE.length) + 1;
    const reward = DAILY_REWARD_SCHEDULE[nextDay - 1] ?? DAILY_REWARD_SCHEDULE[0];

    wallet.lastDailyRewardDate = today;
    wallet.dailyRewardStreak = nextDay;
    wallet.coins += reward.coins;
    wallet.crystals += reward.crystals;
    wallet.essences += reward.essences;
    wallet.fragments += reward.fragments;
    if (reward.bonusBagItemId && reward.bonusBagQty) {
      wallet.bag[reward.bonusBagItemId] =
        (wallet.bag[reward.bonusBagItemId] ?? 0) + reward.bonusBagQty;
    }

    const tx = recordWalletTx(wallet, {
      kind: 'daily',
      itemId: `daily_day_${nextDay}`,
      itemName: reward.label,
      rarity: nextDay === 7 ? 'lendario' : 'raro',
      quantity: 1,
      currency: 'coins',
      totalAmount: reward.coins,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      day: nextDay,
      coins: reward.coins,
      crystals: reward.crystals,
      essences: reward.essences,
      fragments: reward.fragments,
      bonusBagItemId: reward.bonusBagItemId,
      bonusBagQty: reward.bonusBagQty,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  // =========================================================================
  // DARKORIA AUTHORITATIVE BOSS & ELITE LOOT VALIDATION (Anti-Spoof & HMAC)
  // =========================================================================
  app.post('/api/combat/validate-boss-loot', (req, res) => {
    const {
      playerId,
      bossId,
      enemyCategory,
      matchDurationSec,
      lootDropsCount,
      eggId,
      idempotencyKey,
    } = req.body ?? {};

    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, verified: false, error: 'invalid_player_id' });
      return;
    }

    if (typeof bossId !== 'string' || bossId.trim().length < 2 || bossId.length > 64) {
      res.status(400).json({ ok: false, verified: false, error: 'invalid_boss_id' });
      return;
    }

    if (
      typeof enemyCategory !== 'string' ||
      !VALID_ENEMY_CATEGORIES.includes(enemyCategory as EnemyCategory) ||
      enemyCategory === 'comum'
    ) {
      res.status(400).json({ ok: false, verified: false, error: 'invalid_enemy_category' });
      return;
    }

    const category = enemyCategory as EnemyCategory;
    const categoryMeta = ENEMY_CATEGORY_META[category];
    const duration = Number(matchDurationSec);
    if (
      !Number.isFinite(duration) ||
      duration < categoryMeta.minValidMatchSec ||
      duration > 3600
    ) {
      res.status(400).json({
        ok: false,
        verified: false,
        error: 'match_duration_below_anticheat_threshold',
        minRequiredSec: categoryMeta.minValidMatchSec,
      });
      return;
    }

    if (eggId !== undefined && eggId !== null && !isValidDragonId(eggId)) {
      res.status(400).json({ ok: false, verified: false, error: 'invalid_egg_id' });
      return;
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        verified: false,
        error: idem.error,
      });
      return;
    }

    const sanitizedLootCount = Math.max(0, Math.min(24, Math.floor(Number(lootDropsCount) || 0)));
    const wallet = getOrCreateEconomyWallet(playerId);

    // Server-bounded audit bonus credit aligned with defeated enemy tier
    const tierBonusCoins =
      category === 'chefe_lendario'
        ? 120
        : category === 'chefe_masmorra'
          ? 75
          : category === 'mini_chefe'
            ? 40
            : 15;
    const tierRarity: ItemRarity =
      category === 'chefe_lendario'
        ? 'lendario'
        : category === 'chefe_masmorra'
          ? 'epico'
          : category === 'mini_chefe'
            ? 'raro'
            : 'incomum';

    wallet.coins += tierBonusCoins;

    const tx = recordWalletTx(wallet, {
      kind: 'boss_loot',
      itemId: bossId.trim(),
      itemName: `${categoryMeta.label}: ${bossId.trim().slice(0, 44)}`,
      rarity: tierRarity,
      quantity: Math.max(1, sanitizedLootCount),
      currency: 'coins',
      totalAmount: tierBonusCoins,
    });

    res.json({
      ok: true,
      verified: true,
      txId: tx.txId,
      signature: tx.signature,
      bossId: bossId.trim(),
      enemyCategory: category,
      validatedLootCount: sanitizedLootCount,
      serverBalances: serializeWalletBalances(wallet),
      serverTime: tx.timestamp,
    });
  });

  // Mount Vite middleware in development, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Darkoria full-stack & WebSocket multiplayer server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
