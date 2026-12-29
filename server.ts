import cors from 'cors';
import crypto from 'crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import helmet from 'helmet';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { closeDatabasePool, pingDatabase } from './src/server/db/pool.ts';
import {
  flushAuthoritativeStateSave,
  getDatabasePersistenceStatus,
  loadAuthoritativeStateResult,
  runDatabaseMigrations,
  scheduleAuthoritativeStateSave,
} from './src/server/db/authoritativeStateStore.ts';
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
import { createAdminController } from './src/server/adminRoutes.ts';
import { registerMonetizationRoutes } from './src/server/monetizationRoutes.ts';
import { registerPlayBillingRoutes } from './src/server/playBillingRoutes.ts';
import { registerPremiumEconomyRoutes } from './src/server/premiumEconomyRoutes.ts';
import { registerSeasonalEventsRoutes } from './src/server/seasonalEventsRoutes.ts';
import { registerReferralRoutes } from './src/server/referralRoutes.ts';
import {
  canBindFirebaseToGuest,
  decideGuestSession,
  GUEST_CREDENTIAL_MISMATCH_MESSAGE,
  mergeGuestCredentials,
  type GuestCredentialRecord,
} from './src/server/guestCredential.ts';
import {
  ControllerSnapshotQueue,
  mergeEntriesById,
  mergeIdentityBinding,
  mergeUnlockGrantLists,
  planSnapshotApply,
  snapshotSavedAt,
  unionStrings,
  type SnapshotRestoreMeta,
} from './src/server/snapshotMerge.ts';
import {
  PlayerMarketStore,
  publicListing,
  type ProfessionRecord,
} from './src/server/playerMarket.ts';
import {
  PROFESSION_DAILY_LIMITS,
  professionDateKey,
  type ProfessionId,
} from './src/data/professions.ts';
import type { SeasonalEventsBroadcastPayload } from './src/data/globalEventLocations.ts';
import {
  BLACKSMITH_RECIPE_MAP,
  DAILY_REWARD_SCHEDULE,
  ENCHANTMENT_MAP,
  MARKET_CATALOG_MAP,
  MATERIAL_COMBINATIONS,
  QUEST_UNIQUE_BAG_ITEMS,
} from './src/data/market.ts';
import { getWorldTileByCoords } from './src/data/worldMap.ts';
import {
  ENEMY_CATEGORY_META,
  VALID_ENEMY_CATEGORIES,
} from './src/data/villains.ts';
import {
  CAMPAIGN_CHAPTER_MAP,
  CAMPAIGN_DIFFICULTY_MAP,
  CAMPAIGN_STAGE_MAP,
  CAMPAIGN_STAGE_ORDER,
  createDefaultNarrativeCampaignState,
  isChapterCompleted,
  isStageUnlocked,
} from './src/data/campaign.ts';
import {
  MAX_EQUIPMENT_LEVEL,
  RARITY_ASCENSION_NEXT,
  createDailyMissions,
  getEquipmentAscendCost,
  instantiateEquipment,
  rollChestEquipment,
  EQUIPMENT_TEMPLATE_MAP,
} from './src/data/equipment.ts';
import { HERO_MAP, getHeroUpgradeCost } from './src/data/heroes.ts';
import {
  BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS,
  BATTLE_PASS_MAX_LEVEL,
  BATTLE_PASS_PREMIUM_COST_CRYSTALS,
  BATTLE_PASS_TIERS,
  createDefaultBattlePassState,
  getPendingBonusChestsCount,
  normalizeBattlePassState,
  rollEndgameDragonChestReward,
} from './src/data/battlePass.ts';
import {
  createDefaultSkinCollection,
  normalizeSkinCollection,
} from './src/data/skins.ts';
import {
  DARK_COFFER_RARITY,
  chestRarityForTier,
  dragonChestRarity,
  rollChestBonus,
  type ChestBonusReward,
} from './src/data/chestRewards.ts';
import { ACHIEVEMENTS, createWeeklyMissions, getIsoWeekKey } from './src/data/progression.ts';
import {
  DAILY_OBJECTIVE_MILESTONES,
  DRAGON_CHEST_CAP_MS,
  DRAGON_CHEST_WELCOME_MS,
  dailyObjectiveMilestoneReward,
  dragonChestReward,
  loginCalendarRewardForDay,
  type DailyObjectiveMilestone,
} from './src/data/strategyPhaseOne.ts';
import { DRAGON_ACCELERATOR_ITEM_ID } from './src/data/dragonRituals.ts';
import {
  DRAGON_EGG_MAP,
  getDragonTrainingCost,
  grantDragonXp,
  MAX_DRAGON_TRAINING_RANK,
} from './src/data/dragons.ts';
import {
  evaluateSeason2Unlock,
  SEASON2_LOCK_MESSAGE,
} from './src/data/season2Progression.ts';
import type {
  BattlePassState,
  SkinCollectionState,
  CampaignChapterId,
  CampaignDifficulty,
  CampaignRegionId,
  DragonEvolutionStage,
  DragonId,
  DragonSkillSlot,
  DragonTrainingAttribute,
  EnchantmentElement,
  EnemyCategory,
  EquipmentItem,
  HeroId,
  ItemRarity,
  NarrativeCampaignState,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DARKORIA_DATA_DIR = process.env.DARKORIA_DATA_DIR
  ? path.resolve(process.env.DARKORIA_DATA_DIR)
  : path.resolve(__dirname, '.data');
const SERVER_STATE_FILE = path.join(DARKORIA_DATA_DIR, 'darkoria-server-state.json');
const SESSION_SECRET_FILE = path.join(DARKORIA_DATA_DIR, 'session.secret');
const FIREBASE_PROJECT_ID = 'gen-lang-client-0378587013';
const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function loadOrCreateSessionSecret(): string {
  const envSecret = process.env.DARKORIA_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  try {
    fs.mkdirSync(DARKORIA_DATA_DIR, { recursive: true });
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (existing.length >= 16) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch (err) {
    console.warn('[server] Could not persist session secret to disk, using ephemeral secret:', err);
    return crypto.randomBytes(32).toString('hex');
  }
}

// Persistent server-only HMAC signing key (env secret when configured, persisted .data/session.secret otherwise)
const SESSION_SIGNING_SECRET = loadOrCreateSessionSecret();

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

interface ServerCampaignSession {
  stageSessionId: string;
  playerId: string;
  stageId: string;
  difficulty: CampaignDifficulty;
  startedAt: number;
  completed: boolean;
}

const accountCampaignLedger = new Map<string, NarrativeCampaignState>();
const activeCampaignSessions = new Map<string, ServerCampaignSession>();

function getOrCreateCampaignLedger(playerId: string): NarrativeCampaignState {
  let state = accountCampaignLedger.get(playerId);
  if (!state) {
    state = createDefaultNarrativeCampaignState();
    accountCampaignLedger.set(playerId, state);
  }
  return state;
}

function findRegionForDragonId(eggId: DragonId): CampaignRegionId {
  for (const regionId of VALID_CAMPAIGN_REGIONS) {
    if (CAMPAIGN_REGION_TO_EGG[regionId] === eggId) {
      return regionId;
    }
  }
  return 'lost_volcano';
}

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
/** Profissões autoritativas + anúncios do mercado entre jogadores. */
const playerMarketStore = new PlayerMarketStore();
const accountIdentityBindings = new Map<string, string>(); // playerId -> 'fb:<uid>' | 'guest'
/** Hash da credencial secreta de cada convidado (C2); vive no snapshot. */
const accountGuestCredentials = new Map<string, GuestCredentialRecord>();
/** Funil agregado (sem identidade): "AAAA-MM-DD:evento" -> contagem. */
const telemetryCounts = new Map<string, number>();
const TELEMETRY_EVENTS: ReadonlySet<string> = new Set([
  'app_open',
  'login',
  'first_battle',
  'error',
  'unhandled_rejection',
]);

interface ServerProgressionRecord {
  playerId: string;
  unlockedHeroes: HeroId[];
  heroLevels: Record<HeroId, number>;
  claimedDailyMissions: Record<string, string[]>;
  claimedWeeklyMissions: Record<string, string[]>;
  claimedAchievements: string[];
  claimedDailyObjectiveMilestones: Record<string, number[]>;
  lastDragonChestClaimAt: number | null;
  /** Calendário de login de 7 dias: dias resgatados (0..7) e último dia. */
  loginCalendarClaimedDays: number;
  loginCalendarLastClaimDate: string | null;
  fiveDragonsMasteryClaimed: boolean;
  battlePass: BattlePassState;
  /** Coleção de skins/emotes/títulos (só visual) concedida pelo servidor. */
  skins: SkinCollectionState;
}

const VALID_HERO_IDS: ReadonlySet<string> = new Set(['kael', 'lunara', 'morvan', 'ryker', 'theron']);
const HERO_MAX_LEVEL = 60;
const accountProgressionLedger = new Map<string, ServerProgressionRecord>();

function getOrCreateProgressionRecord(playerId: string): ServerProgressionRecord {
  let rec = accountProgressionLedger.get(playerId);
  if (!rec) {
    rec = {
      playerId,
      unlockedHeroes: ['kael'],
      heroLevels: { kael: 1, lunara: 1, morvan: 1, ryker: 1, theron: 1 },
      claimedDailyMissions: {},
      claimedWeeklyMissions: {},
      claimedAchievements: [],
      claimedDailyObjectiveMilestones: {},
      lastDragonChestClaimAt: null,
      loginCalendarClaimedDays: 0,
      loginCalendarLastClaimDate: null,
      fiveDragonsMasteryClaimed: false,
      battlePass: createDefaultBattlePassState(),
      skins: createDefaultSkinCollection(),
    };
    accountProgressionLedger.set(playerId, rec);
  }
  return rec;
}

/**
 * Prêmio de raridade ao abrir qualquer baú (regra do dono):
 * ouro + diamantes (cristais) garantidos e chance de skin só
 * visual, de acordo com a raridade do baú. Servidor manda.
 */
function grantChestBonusServer(
  wallet: ServerEconomyWallet,
  prog: ServerProgressionRecord,
  rarity: ItemRarity
): ChestBonusReward {
  const bonus = rollChestBonus(rarity, prog.skins);
  wallet.coins += bonus.coins;
  wallet.crystals += bonus.crystals + bonus.duplicateCrystals;
  if (bonus.heroSkinId || bonus.dragonSkinId) {
    prog.skins = normalizeSkinCollection({
      ...prog.skins,
      ownedHeroSkinIds: [
        ...prog.skins.ownedHeroSkinIds,
        ...(bonus.heroSkinId ? [bonus.heroSkinId] : []),
      ],
      ownedDragonSkinIds: [
        ...prog.skins.ownedDragonSkinIds,
        ...(bonus.dragonSkinId ? [bonus.dragonSkinId] : []),
      ],
    });
  }
  return bonus;
}

/** Aplica o Baú Dracônico de Endgame na carteira e na coleção. */
function applyEndgameChestServer(
  wallet: ServerEconomyWallet,
  prog: ServerProgressionRecord,
  chest: ReturnType<typeof rollEndgameDragonChestReward>
): void {
  wallet.coins += chest.coins;
  wallet.crystals += chest.crystals;
  wallet.essences += chest.elementalEssence;
  wallet.fragments += chest.ancestralFragments;
  wallet.bag['spc_enchant_stone'] = Math.min(
    999,
    (wallet.bag['spc_enchant_stone'] ?? 0) + chest.enchantStones
  );
  if (chest.heroSkinId || chest.dragonSkinId) {
    prog.skins = normalizeSkinCollection({
      ...prog.skins,
      ownedHeroSkinIds: [
        ...prog.skins.ownedHeroSkinIds,
        ...(chest.heroSkinId ? [chest.heroSkinId] : []),
      ],
      ownedDragonSkinIds: [
        ...prog.skins.ownedDragonSkinIds,
        ...(chest.dragonSkinId ? [chest.dragonSkinId] : []),
      ],
    });
  }
}

let persistTimer: NodeJS.Timeout | null = null;
let lastLoadedState = false;
// Concessões de desbloqueio do admin: vivem no snapshot autoritativo
// (Postgres), não só no JSON efêmero do host gratuito.
let pendingUnlockGrants: unknown[] = [];
let adminGrantsSnapshotFn: (() => unknown[]) | null = null;
let adminGrantsRestoreFn: ((grants: unknown) => void) | null = null;

/**
 * A1 da auditoria: estados que viviam só em JSON efêmero do host
 * (premium, referral, billing, monetização, bans/mutes do admin,
 * eventos sazonais) entram no snapshot autoritativo do Postgres.
 * Cada controlador registra como ler/restaurar o próprio estado;
 * a restauração mescla sem apagar o que já existe (conquista e
 * registro de compra nunca voltam para trás).
 */
interface ControllerSnapshotBridge {
  get: () => unknown;
  restore: (raw: unknown, meta?: SnapshotRestoreMeta) => void;
}
const controllerSnapshotBridges = new Map<string, ControllerSnapshotBridge>();
// Boot coleta JSON local E Postgres antes de os controladores existirem:
// a fila guarda os dois lados com o savedAt de cada um e aplica do mais
// velho para o mais novo (antes, o pendente local descartava o Postgres).
const pendingControllerSnapshots = new ControllerSnapshotQueue();
/** savedAt do snapshot inteiro mais novo já aplicado neste boot. */
let appliedSnapshotSavedAt = 0;

function registerControllerSnapshot(
  key: string,
  bridge: ControllerSnapshotBridge
): void {
  controllerSnapshotBridges.set(key, bridge);
  for (const entry of pendingControllerSnapshots.drain(key)) {
    try {
      bridge.restore(entry.state, { savedAt: entry.savedAt });
    } catch (err) {
      console.error(`[snapshot] Falha ao restaurar estado ${key}:`, err);
    }
  }
}

function serializeServerStateSnapshot() {
  const eggLedger: Record<string, Record<string, VerifiedEggRecord>> = {};
  for (const [playerId, map] of accountEggLedger.entries()) {
    eggLedger[playerId] = Object.fromEntries(map.entries());
  }

  const incubationLedger: Record<string, Record<string, ServerIncubationRecord>> = {};
  for (const [playerId, map] of accountIncubationLedger.entries()) {
    incubationLedger[playerId] = Object.fromEntries(map.entries());
  }

  const dragonLedger: Record<string, Record<string, ServerDragonRecord>> = {};
  for (const [playerId, map] of accountDragonLedger.entries()) {
    dragonLedger[playerId] = Object.fromEntries(map.entries());
  }

  const campaignLedger: Record<string, NarrativeCampaignState> = Object.fromEntries(
    accountCampaignLedger.entries()
  );

  const economyLedger: Record<string, unknown> = {};
  for (const [playerId, w] of accountEconomyLedger.entries()) {
    economyLedger[playerId] = {
      playerId: w.playerId,
      coins: w.coins,
      crystals: w.crystals,
      essences: w.essences,
      fragments: w.fragments,
      bag: w.bag,
      unlockedRecipes: Array.from(w.unlockedRecipes),
      dailyStockDate: w.dailyStockDate,
      dailyStockPurchased: w.dailyStockPurchased,
      lastDailyRewardDate: w.lastDailyRewardDate,
      dailyRewardStreak: w.dailyRewardStreak,
      transactions: w.transactions.slice(0, 60),
      buybackList: Array.from(w.buybackMap.values()),
    };
  }

  return {
    version: 1,
    savedAt: Date.now(),
    identityBindings: Object.fromEntries(accountIdentityBindings.entries()),
    guestCredentials: Object.fromEntries(accountGuestCredentials.entries()),
    telemetryCounts: Object.fromEntries(telemetryCounts.entries()),
    eggLedger,
    incubationLedger,
    dragonLedger,
    campaignLedger,
    economyLedger,
    playerMarket: playerMarketStore.serialize(),
    progressionLedger: Object.fromEntries(accountProgressionLedger.entries()),
    unlockGrants: adminGrantsSnapshotFn ? adminGrantsSnapshotFn() : pendingUnlockGrants,
    controllerStates: Object.fromEntries([
      ...Object.entries(pendingControllerSnapshots.newestByKey()),
      ...Array.from(controllerSnapshotBridges.entries()).map(
        ([key, bridge]) => [key, bridge.get()] as const
      ),
    ]),
    idempotencyKeys: Array.from(economyIdempotencyCache).slice(-20000),
  };
}

function getStorageEngine(): string {
  const persistence = getDatabasePersistenceStatus();
  if (persistence.migrated) return 'postgres';
  if (persistence.configured) return 'postgres_unavailable_json_fallback';
  return 'json_fallback';
}

function flushPersistStateSync(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const snapshot = serializeServerStateSnapshot();
  try {
    fs.mkdirSync(DARKORIA_DATA_DIR, { recursive: true });
    const tmpFile = `${SERVER_STATE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(snapshot), { mode: 0o600 });
    fs.renameSync(tmpFile, SERVER_STATE_FILE);
  } catch (err) {
    console.error('[server] Failed to persist server state to disk:', err);
  }
  // Com DATABASE_URL + migração OK, o mesmo snapshot vai para o Postgres
  // (fonte da verdade entre reinícios). Sem banco, é no-op (fallback JSON).
  scheduleAuthoritativeStateSave(snapshot);
}

function schedulePersistState(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushPersistStateSync();
  }, 250);
  persistTimer.unref();
}

let telemetryPersistTimer: NodeJS.Timeout | null = null;
/**
 * Telemetria é contagem agregada: agrupar a gravação (30s) em vez de
 * gravar o snapshot inteiro a cada evento do funil.
 */
function scheduleTelemetryPersist(): void {
  if (telemetryPersistTimer) return;
  telemetryPersistTimer = setTimeout(() => {
    telemetryPersistTimer = null;
    schedulePersistState();
  }, 30_000);
  telemetryPersistTimer.unref();
}

/**
 * Mescla o registro de progressão de um jogador entre dois snapshots:
 * conquista é união/máximo (herói, nível, resgate, skin, passe nunca
 * voltam), campo mutável (equipado, último resgate) vem do lado novo.
 */
function mergeProgressionRecord(
  existing: ServerProgressionRecord,
  incoming: ServerProgressionRecord,
  incomingAuthoritative: boolean
): ServerProgressionRecord {
  const newer = incomingAuthoritative ? incoming : existing;
  const older = incomingAuthoritative ? existing : incoming;
  const heroLevels = { ...older.heroLevels };
  for (const [heroId, level] of Object.entries(newer.heroLevels)) {
    const key = heroId as HeroId;
    heroLevels[key] = Math.max(heroLevels[key] ?? 1, Number(level) || 1);
  }
  const mergeClaimedMap = <T,>(
    a: Record<string, T[]> | undefined,
    b: Record<string, T[]> | undefined
  ): Record<string, T[]> => {
    const out: Record<string, T[]> = {};
    for (const source of [a, b]) {
      if (!source || typeof source !== 'object') continue;
      for (const [key, values] of Object.entries(source)) {
        if (!Array.isArray(values)) continue;
        out[key] = Array.from(new Set([...(out[key] ?? []), ...values]));
      }
    }
    return out;
  };
  const battlePass = {
    ...newer.battlePass,
    level: Math.max(existing.battlePass.level, incoming.battlePass.level),
    xp: Math.max(existing.battlePass.xp, incoming.battlePass.xp),
    isPremium: Boolean(existing.battlePass.isPremium || incoming.battlePass.isPremium),
    claimedFreeLevels: Array.from(
      new Set([
        ...existing.battlePass.claimedFreeLevels,
        ...incoming.battlePass.claimedFreeLevels,
      ])
    ).sort((a, b) => a - b),
    claimedPremiumLevels: Array.from(
      new Set([
        ...existing.battlePass.claimedPremiumLevels,
        ...incoming.battlePass.claimedPremiumLevels,
      ])
    ).sort((a, b) => a - b),
    bonusLevel: Math.max(
      existing.battlePass.bonusLevel ?? 0,
      incoming.battlePass.bonusLevel ?? 0
    ),
    claimedBonusLevels: Math.max(
      existing.battlePass.claimedBonusLevels ?? 0,
      incoming.battlePass.claimedBonusLevels ?? 0
    ),
  };
  const skins = normalizeSkinCollection(
    {
      ...newer.skins,
      ownedHeroSkinIds: unionStrings(
        existing.skins.ownedHeroSkinIds,
        incoming.skins.ownedHeroSkinIds
      ),
      ownedDragonSkinIds: unionStrings(
        existing.skins.ownedDragonSkinIds,
        incoming.skins.ownedDragonSkinIds
      ),
      ownedEmoteIds: unionStrings(existing.skins.ownedEmoteIds, incoming.skins.ownedEmoteIds),
      ownedTitleIds: unionStrings(existing.skins.ownedTitleIds, incoming.skins.ownedTitleIds),
      contractPointsLifetime: Math.max(
        existing.skins.contractPointsLifetime,
        incoming.skins.contractPointsLifetime
      ),
    },
    {
      claimedFreeLevels: battlePass.claimedFreeLevels,
      claimedPremiumLevels: battlePass.claimedPremiumLevels,
    }
  );
  const loginDays = Math.max(
    existing.loginCalendarClaimedDays,
    incoming.loginCalendarClaimedDays
  );
  return {
    ...newer,
    unlockedHeroes: unionStrings(
      existing.unlockedHeroes,
      incoming.unlockedHeroes
    ) as HeroId[],
    heroLevels,
    claimedDailyMissions: mergeClaimedMap(
      existing.claimedDailyMissions,
      incoming.claimedDailyMissions
    ),
    claimedWeeklyMissions: mergeClaimedMap(
      existing.claimedWeeklyMissions,
      incoming.claimedWeeklyMissions
    ),
    claimedAchievements: unionStrings(
      existing.claimedAchievements,
      incoming.claimedAchievements
    ),
    claimedDailyObjectiveMilestones: mergeClaimedMap(
      existing.claimedDailyObjectiveMilestones,
      incoming.claimedDailyObjectiveMilestones
    ),
    lastDragonChestClaimAt:
      existing.lastDragonChestClaimAt === null
        ? incoming.lastDragonChestClaimAt
        : incoming.lastDragonChestClaimAt === null
          ? existing.lastDragonChestClaimAt
          : Math.max(existing.lastDragonChestClaimAt, incoming.lastDragonChestClaimAt),
    loginCalendarClaimedDays: loginDays,
    loginCalendarLastClaimDate:
      loginDays === newer.loginCalendarClaimedDays
        ? newer.loginCalendarLastClaimDate
        : older.loginCalendarLastClaimDate,
    fiveDragonsMasteryClaimed: Boolean(
      existing.fiveDragonsMasteryClaimed || incoming.fiveDragonsMasteryClaimed
    ),
    battlePass,
    skins,
  };
}

/**
 * Aplica um snapshot (JSON local ou Postgres) MESCLANDO por idade (A1):
 * o snapshot mais novo (savedAt) vence por registro nos campos mutáveis,
 * conquista é união e registro que só existe no lado velho é preservado
 * — nada é limpo/apagado. Antes, o JSON local velho aplicado primeiro
 * bloqueava o Postgres novo e a conquista regredia no próximo persist.
 * Retorna false se o snapshot for inválido.
 */
function applyServerStateSnapshot(raw: Record<string, unknown>): boolean {
  if (!raw || typeof raw !== 'object') return false;
  try {
    const incomingSavedAt = snapshotSavedAt(raw);
    const authoritative =
      planSnapshotApply(appliedSnapshotSavedAt, incomingSavedAt) === 'authoritative';
    // Idempotência nunca é apagada ao aplicar snapshot: as chaves do
    // snapshot são unidas às já conhecidas (anti-replay entre JSON/Postgres).

    if (raw.identityBindings && typeof raw.identityBindings === 'object') {
      for (const [k, v] of Object.entries(raw.identityBindings as Record<string, unknown>)) {
        if (typeof v === 'string' && PLAYER_ID_REGEX.test(k)) {
          accountIdentityBindings.set(
            k,
            mergeIdentityBinding(accountIdentityBindings.get(k), v, authoritative)
          );
        }
      }
    }

    // Credencial de convidado por idade: snapshot mais novo manda,
    // inclusive na ausência (reset do admin propaga); snapshot velho só
    // preenche quem falta e nunca troca a credencial conhecida.
    if (raw.guestCredentials && typeof raw.guestCredentials === 'object') {
      const merged = mergeGuestCredentials(
        accountGuestCredentials,
        raw.guestCredentials as Record<string, unknown>,
        authoritative,
        (playerId) => PLAYER_ID_REGEX.test(playerId)
      );
      accountGuestCredentials.clear();
      for (const [playerId, rec] of merged.entries()) {
        accountGuestCredentials.set(playerId, rec);
      }
    }

    if (raw.telemetryCounts && typeof raw.telemetryCounts === 'object') {
      for (const [k, v] of Object.entries(raw.telemetryCounts as Record<string, unknown>)) {
        const count = Math.max(0, Math.floor(Number(v) || 0));
        if (count > 0 && k.length <= 40) {
          telemetryCounts.set(k, Math.max(telemetryCounts.get(k) ?? 0, count));
        }
      }
    }

    const mergeDragonMapLedger = <T,>(
      ledger: Map<string, Map<DragonId, T>>,
      rawLedger: unknown
    ): void => {
      if (!rawLedger || typeof rawLedger !== 'object') return;
      for (const [pid, recMap] of Object.entries(rawLedger as Record<string, unknown>)) {
        if (!recMap || typeof recMap !== 'object') continue;
        const existing = ledger.get(pid);
        const merged = new Map<DragonId, T>(existing ?? []);
        for (const [eid, rec] of Object.entries(recMap as Record<string, T>)) {
          if (!rec || !(VALID_DRAGON_IDS as readonly string[]).includes(eid)) continue;
          const dragonId = eid as DragonId;
          if (authoritative || !merged.has(dragonId)) {
            merged.set(dragonId, rec);
          }
        }
        ledger.set(pid, merged);
      }
    };
    mergeDragonMapLedger(accountEggLedger, raw.eggLedger);
    mergeDragonMapLedger(accountIncubationLedger, raw.incubationLedger);
    mergeDragonMapLedger(accountDragonLedger, raw.dragonLedger);

    if (raw.campaignLedger && typeof raw.campaignLedger === 'object') {
      for (const [pid, cState] of Object.entries(raw.campaignLedger as Record<string, NarrativeCampaignState>)) {
        if (cState && typeof cState === 'object') {
          if (authoritative || !accountCampaignLedger.has(pid)) {
            accountCampaignLedger.set(pid, cState);
          }
        }
      }
    }

    if (raw.economyLedger && typeof raw.economyLedger === 'object') {
      for (const [pid, rawWallet] of Object.entries(raw.economyLedger as Record<string, Record<string, unknown>>)) {
        if (!rawWallet || typeof rawWallet !== 'object') continue;
        const bbMap = new Map<
          string,
          {
            buybackId: string;
            itemName: string;
            rarity: ItemRarity;
            quantity: number;
            buybackPriceCoins: number;
            soldAt: number;
          }
        >();
        if (Array.isArray(rawWallet.buybackList)) {
          for (const entry of rawWallet.buybackList) {
            if (entry && typeof entry === 'object' && typeof (entry as { buybackId?: unknown }).buybackId === 'string') {
              const typed = entry as {
                buybackId: string;
                itemName: string;
                rarity: ItemRarity;
                quantity: number;
                buybackPriceCoins: number;
                soldAt: number;
              };
              bbMap.set(typed.buybackId, typed);
            }
          }
        }
        const incomingWallet: ServerEconomyWallet = {
          playerId: pid,
          coins: Math.max(0, Math.floor(Number(rawWallet.coins) || 0)),
          crystals: Math.max(0, Math.floor(Number(rawWallet.crystals) || 0)),
          essences: Math.max(0, Math.floor(Number(rawWallet.essences) || 0)),
          fragments: Math.max(0, Math.floor(Number(rawWallet.fragments) || 0)),
          bag:
            rawWallet.bag && typeof rawWallet.bag === 'object'
              ? (rawWallet.bag as Record<string, number>)
              : {},
          unlockedRecipes: new Set(
            Array.isArray(rawWallet.unlockedRecipes)
              ? (rawWallet.unlockedRecipes.filter((r): r is string => typeof r === 'string'))
              : []
          ),
          dailyStockDate:
            typeof rawWallet.dailyStockDate === 'string'
              ? rawWallet.dailyStockDate
              : getServerDateKey(),
          dailyStockPurchased:
            rawWallet.dailyStockPurchased && typeof rawWallet.dailyStockPurchased === 'object'
              ? (rawWallet.dailyStockPurchased as Record<string, number>)
              : {},
          lastDailyRewardDate:
            typeof rawWallet.lastDailyRewardDate === 'string' ? rawWallet.lastDailyRewardDate : null,
          dailyRewardStreak: Math.max(0, Math.floor(Number(rawWallet.dailyRewardStreak) || 0)),
          transactions: Array.isArray(rawWallet.transactions)
            ? (rawWallet.transactions as ServerEconomyWallet['transactions'])
            : [],
          buybackMap: bbMap,
        };
        const existingWallet = accountEconomyLedger.get(pid);
        if (!existingWallet) {
          accountEconomyLedger.set(pid, incomingWallet);
        } else {
          // Saldo/mochila/estoque: lado mais novo. Receita desbloqueada
          // e histórico de transações: união (conquista/registro).
          const base = authoritative ? incomingWallet : existingWallet;
          const other = authoritative ? existingWallet : incomingWallet;
          accountEconomyLedger.set(pid, {
            ...base,
            unlockedRecipes: new Set([
              ...existingWallet.unlockedRecipes,
              ...incomingWallet.unlockedRecipes,
            ]),
            transactions: mergeEntriesById(
              existingWallet.transactions,
              incomingWallet.transactions,
              {
                cap: 60,
                keyOf: (tx) => String(tx?.txId ?? ''),
                timeOf: (tx) => tx?.timestamp ?? 0,
              }
            ),
            buybackMap: new Map([...other.buybackMap, ...base.buybackMap]),
            dailyRewardStreak: Math.max(
              existingWallet.dailyRewardStreak,
              incomingWallet.dailyRewardStreak
            ),
          });
        }
      }
    }

    if (Array.isArray(raw.unlockGrants)) {
      pendingUnlockGrants = mergeUnlockGrantLists(pendingUnlockGrants, raw.unlockGrants);
      adminGrantsRestoreFn?.(raw.unlockGrants);
    }

    if (raw.controllerStates && typeof raw.controllerStates === 'object') {
      for (const [key, value] of Object.entries(
        raw.controllerStates as Record<string, unknown>
      )) {
        const bridge = controllerSnapshotBridges.get(key);
        if (bridge) {
          try {
            bridge.restore(value, { savedAt: incomingSavedAt });
          } catch (err) {
            console.error(`[snapshot] Falha ao restaurar estado ${key}:`, err);
          }
        } else {
          // Guarda TODOS os lados com a idade: o registro do
          // controlador aplica do mais velho para o mais novo.
          pendingControllerSnapshots.add(key, value, incomingSavedAt);
        }
      }
    }

    // Mercado entre jogadores + profissões: mescla, nunca limpa o que
    // o outro snapshot tinha (snapshot antigo sem a chave não apaga).
    if (raw.playerMarket && typeof raw.playerMarket === 'object') {
      playerMarketStore.mergeSnapshot(raw.playerMarket, authoritative);
    }

    if (raw.progressionLedger && typeof raw.progressionLedger === 'object') {
      for (const [pid, rawProg] of Object.entries(raw.progressionLedger as Record<string, ServerProgressionRecord>)) {
        if (!rawProg || typeof rawProg !== 'object') continue;
        const battlePass = normalizeBattlePassState(rawProg.battlePass);
        const incomingProg: ServerProgressionRecord = {
          playerId: pid,
          unlockedHeroes: Array.isArray(rawProg.unlockedHeroes) ? rawProg.unlockedHeroes : ['kael'],
          heroLevels: rawProg.heroLevels ?? { kael: 1, lunara: 1, morvan: 1, ryker: 1, theron: 1 },
          claimedDailyMissions: rawProg.claimedDailyMissions ?? {},
          claimedWeeklyMissions: rawProg.claimedWeeklyMissions ?? {},
          claimedAchievements: Array.isArray(rawProg.claimedAchievements) ? rawProg.claimedAchievements : [],
          claimedDailyObjectiveMilestones:
            rawProg.claimedDailyObjectiveMilestones &&
            typeof rawProg.claimedDailyObjectiveMilestones === 'object'
              ? rawProg.claimedDailyObjectiveMilestones
              : {},
          lastDragonChestClaimAt:
            typeof rawProg.lastDragonChestClaimAt === 'number'
              ? rawProg.lastDragonChestClaimAt
              : null,
          loginCalendarClaimedDays: Math.max(
            0,
            Math.min(7, Math.floor(Number(rawProg.loginCalendarClaimedDays) || 0))
          ),
          loginCalendarLastClaimDate:
            typeof rawProg.loginCalendarLastClaimDate === 'string'
              ? rawProg.loginCalendarLastClaimDate
              : null,
          fiveDragonsMasteryClaimed: Boolean(rawProg.fiveDragonsMasteryClaimed),
          battlePass,
          skins: normalizeSkinCollection(rawProg.skins, {
            claimedFreeLevels: battlePass.claimedFreeLevels,
            claimedPremiumLevels: battlePass.claimedPremiumLevels,
          }),
        };
        const existingProg = accountProgressionLedger.get(pid);
        accountProgressionLedger.set(
          pid,
          existingProg
            ? mergeProgressionRecord(existingProg, incomingProg, authoritative)
            : incomingProg
        );
      }
    }

    if (Array.isArray(raw.idempotencyKeys)) {
      for (const k of raw.idempotencyKeys.slice(-20000)) {
        if (typeof k === 'string' && k.length >= 6 && k.length <= 96) {
          economyIdempotencyCache.add(k);
        }
      }
    }
    appliedSnapshotSavedAt = Math.max(appliedSnapshotSavedAt, incomingSavedAt);
    return true;
  } catch (err) {
    console.error('[server] Failed to apply persisted server state:', err);
    return false;
  }
}

function loadServerStateSync(): void {
  if (lastLoadedState) return;
  lastLoadedState = true;
  try {
    if (!fs.existsSync(SERVER_STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(SERVER_STATE_FILE, 'utf8')) as Record<string, unknown>;
    // Snapshot legado sem savedAt: a idade é o mtime do arquivo, para a
    // comparação com o Postgres não tratar o local como "agora".
    if (!snapshotSavedAt(raw)) {
      raw.savedAt = Math.floor(fs.statSync(SERVER_STATE_FILE).mtimeMs);
    }
    applyServerStateSnapshot(raw);
  } catch (err) {
    console.error('[server] Failed to load persisted server state:', err);
  }
}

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

// Auditoria beta (C3): tetos por conta em 24h somando o historico de tx.
function sumWalletTxLast24h(wallet: ServerEconomyWallet, kind: string): number {
  const since = Date.now() - 24 * 60 * 60 * 1000;
  return wallet.transactions
    .filter((tx) => tx.kind === kind && tx.timestamp >= since)
    .reduce((sum, tx) => sum + Math.max(0, tx.totalAmount || 0), 0);
}
function lastWalletTxAt(wallet: ServerEconomyWallet, kind: string): number {
  const tx = wallet.transactions.find((entry) => entry.kind === kind);
  return tx ? tx.timestamp : 0;
}

function claimIdempotencyKey(key: unknown): { ok: true; key: string } | { ok: false; error: string } {
  if (typeof key !== 'string' || key.length < 6 || key.length > 160) {
    return { ok: false, error: 'invalid_idempotency_key' };
  }
  if (economyIdempotencyCache.has(key)) {
    return { ok: false, error: 'duplicate_transaction' };
  }
  if (economyIdempotencyCache.size >= 20000) {
    const oldest = economyIdempotencyCache.values().next().value;
    if (oldest !== undefined) economyIdempotencyCache.delete(oldest);
  }
  economyIdempotencyCache.add(key);
  schedulePersistState();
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

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleSecureTokenCerts(forceRefresh = false): Promise<Record<string, string> | null> {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  try {
    const res = await fetch(GOOGLE_SECURETOKEN_CERTS_URL);
    if (!res.ok) return cachedGoogleCerts?.certs ?? null;
    const certs = (await res.json()) as Record<string, string>;
    const cc = res.headers.get('cache-control') || '';
    const match = /max-age=(\d+)/i.exec(cc);
    const maxAgeSec = match ? Math.max(60, Math.min(86400, Number(match[1]) || 3600)) : 3600;
    cachedGoogleCerts = { certs, expiresAt: now + maxAgeSec * 1000 };
    return certs;
  } catch {
    return cachedGoogleCerts?.certs ?? null;
  }
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{
  uid: string;
  email?: string;
  emailVerified?: boolean;
  authTimeSec?: number;
} | null> {
  if (typeof idToken !== 'string') return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: unknown;
      kid?: unknown;
    };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    let certs = await fetchGoogleSecureTokenCerts(false);
    let certPem = certs?.[header.kid];
    if (!certPem) {
      certs = await fetchGoogleSecureTokenCerts(true);
      certPem = certs?.[header.kid];
    }
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      iss?: unknown;
      aud?: unknown;
      sub?: unknown;
      exp?: unknown;
      iat?: unknown;
      email?: unknown;
      email_verified?: unknown;
      auth_time?: unknown;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      payload.aud !== FIREBASE_PROJECT_ID ||
      typeof payload.sub !== 'string' ||
      payload.sub.length < 4 ||
      payload.sub.length > 128 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300
    ) {
      return null;
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      emailVerified: Boolean(payload.email_verified),
      authTimeSec:
        typeof payload.auth_time === 'number' ? payload.auth_time : undefined,
    };
  } catch {
    return null;
  }
}

function verifyAccountSessionToken(
  token: string | undefined,
  expectedPlayerId: string
): { ok: true; authMode: 'firebase' | 'guest' } | { ok: false; status: 401 | 403; error: string } {
  if (!token || typeof token !== 'string') {
    return { ok: false, status: 401, error: 'session_required' };
  }
  const parsed = verifyBearerToken(token.startsWith('Bearer ') ? token : `Bearer ${token}`);
  if (!parsed) {
    return { ok: false, status: 401, error: 'invalid_or_expired_session' };
  }
  if (parsed.playerId !== expectedPlayerId) {
    return { ok: false, status: 403, error: 'forbidden_account_access' };
  }
  const bound = accountIdentityBindings.get(expectedPlayerId);
  if (bound && bound.startsWith('fb:') && parsed.sessionId !== bound) {
    return { ok: false, status: 403, error: 'forbidden_account_access' };
  }
  return {
    ok: true,
    authMode: parsed.sessionId.startsWith('fb:') ? 'firebase' : 'guest',
  };
}

function requireAccountSession(
  req: express.Request,
  res: express.Response,
  expectedPlayerId: string
): boolean {
  const sessionHeader = req.get('x-darkoria-session') || undefined;
  const authHeader = req.get('authorization') || undefined;
  const check = verifyAccountSessionToken(sessionHeader ?? authHeader, expectedPlayerId);
  if (!check.ok) {
    res.status(check.status).json({ ok: false, error: check.error });
    return false;
  }
  return true;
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
  loadServerStateSync();

  // Banco de dados (opcional): com DATABASE_URL, roda migrações idempotentes
  // e o Postgres vira a fonte da verdade do estado autoritativo. Banco vazio
  // recebe o estado atual (JSON) como seed. Sem DATABASE_URL ou com erro de
  // migração, segue o fallback atual (memória + JSON efêmero) e o /healthz
  // expõe o problema. Guia: docs/BANCO-DE-DADOS.md
  const dbPersistence = await runDatabaseMigrations();
  if (dbPersistence.configured && dbPersistence.migrated) {
    const pgLoad = await loadAuthoritativeStateResult();
    if (pgLoad.kind === 'loaded' && applyServerStateSnapshot(pgLoad.state)) {
      console.log('[postgres] Estado autoritativo carregado do banco de dados.');
    } else if (pgLoad.kind === 'empty') {
      scheduleAuthoritativeStateSave(serializeServerStateSnapshot());
      console.log('[postgres] Banco vazio: estado atual gravado como ponto de partida.');
    } else {
      // Erro de leitura ou snapshot inválido: NUNCA gravar por cima (C1).
      // O servidor sobe degradado, /healthz 503 e gravações no PG bloqueadas.
      console.error('[postgres] Snapshot não carregado; gravações no banco bloqueadas para não apagar conquistas.');
    }
  }

  const app = express();
  const httpServer = http.createServer(app);
  let banCheckFn: (playerId: string) => { banned: boolean; reason?: string } | null = () => null;
  let muteCheckFn: (playerId: string) => { muted: boolean; untilMs?: number } | null = () => null;

  let getSeasonalSnapshotFn: (() => SeasonalEventsBroadcastPayload) | null = null;

  const realtimeServer = attachRealtimeMultiplayerServer(httpServer, {
    resolveAuthoritativeDragon: (playerId, dragonId) => {
      const rec = accountDragonLedger.get(playerId)?.get(dragonId);
      if (!rec) return null;
      return {
        level: rec.level,
        evolutionStage: rec.evolutionStage,
      };
    },
    verifySessionToken: (token, expectedPlayerId) => {
      const check = verifyAccountSessionToken(token, expectedPlayerId);
      return check.ok ? { ok: true, authMode: check.authMode } : null;
    },
    isPlayerBanned: (playerId) => banCheckFn(playerId),
    isPlayerMuted: (playerId) => muteCheckFn(playerId),
    getSeasonalEventsSnapshot: () =>
      getSeasonalSnapshotFn?.() ?? {
        serverNowMs: Date.now(),
        activeEvents: [],
        changeKind: 'snapshot',
        changedEventId: null,
      },
  });

  let firestoreDatabaseId = '(default)';
  try {
    const fbCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(fbCfgPath)) {
      const fbCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) as { firestoreDatabaseId?: string };
      if (fbCfg.firestoreDatabaseId) firestoreDatabaseId = fbCfg.firestoreDatabaseId;
    }
  } catch {
    // Fallback to default database id
  }

  const adminController = createAdminController({
    projectRoot: __dirname,
    firebaseProjectId: FIREBASE_PROJECT_ID,
    firestoreDatabaseId,
    verifyFirebaseIdToken,
    getRealtimeAdminSnapshot: () => realtimeServer.getLiveAdminSnapshot(),
    broadcastAnnouncement: (text, adminEmail) => realtimeServer.broadcastAnnouncement(text, adminEmail),
    kickClient: (target) => realtimeServer.kickClient(target),
    deleteChatMessage: (messageId) => realtimeServer.deleteChatMessage(messageId),
    onUnlockGrantsChanged: () => schedulePersistState(),
    applyUnlockToLedger: ({ playerId, heroId }) => {
      if (heroId && VALID_HERO_IDS.has(heroId)) {
        const rec = getOrCreateProgressionRecord(playerId);
        if (!rec.unlockedHeroes.includes(heroId as HeroId)) {
          rec.unlockedHeroes.push(heroId as HeroId);
        }
      }
      schedulePersistState();
    },
    setPlayerWalletBalances: ({ playerId, coins, crystals }) => {
      if (!isValidPlayerId(playerId)) return null;
      const wallet = getOrCreateEconomyWallet(playerId);
      if (typeof coins === 'number' && Number.isFinite(coins)) {
        wallet.coins = Math.max(0, Math.min(10_000_000, Math.round(coins)));
      }
      if (typeof crystals === 'number' && Number.isFinite(crystals)) {
        wallet.crystals = Math.max(0, Math.min(1_000_000, Math.round(crystals)));
      }
      schedulePersistState();
      return { coins: wallet.coins, crystals: wallet.crystals };
    },
  });
  banCheckFn = adminController.isPlayerBanned;
  muteCheckFn = adminController.isPlayerMuted;
  adminGrantsSnapshotFn = adminController.getUnlockGrantsSnapshot;
  registerControllerSnapshot('admin', {
    get: adminController.getSnapshotState,
    restore: adminController.restoreSnapshotState,
  });
  adminGrantsRestoreFn = adminController.restoreUnlockGrants;
  if (pendingUnlockGrants.length > 0) adminController.restoreUnlockGrants(pendingUnlockGrants);

  // Hosts como o Render injetam PORT; respeitar sempre, com fallback local.
  const PORT = Number(process.env.PORT) || 3000;

  // Security headers & CORS allowlist for split hosting (Vercel Hobby / Netlify + standalone Node backend)
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const configuredOrigins = new Set<string>(
    (process.env.CORS_ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
  if (process.env.APP_URL?.trim()) {
    configuredOrigins.add(process.env.APP_URL.trim().replace(/\/+$/, ''));
  }
  // Origens oficiais sempre permitidas (jogo + site), mesmo sem env configurada.
  configuredOrigins.add('https://darkoria-rpg.vercel.app');
  configuredOrigins.add('https://site-darkoria.vercel.app');

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin, server-to-server, curl, and native Android WebView requests without Origin
        if (!origin) return callback(null, true);
        const clean = origin.replace(/\/+$/, '');
        if (configuredOrigins.has(clean)) return callback(null, true);
        if (
          process.env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(clean)
        ) {
          return callback(null, true);
        }
        // Allow preview/production hosts when CORS_ALLOWED_ORIGINS isn't explicitly locked
        if (
          configuredOrigins.size === 0 &&
          /^https:\/\/[a-z0-9-]+\.(vercel\.app|netlify\.app|run\.app)$/i.test(clean)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Darkoria-Session', 'X-Idempotency-Key'],
    })
  );

  app.use(express.json({ limit: '64kb' }));

  const apiRateLimiter = rateLimit({
    windowMs: 60_000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/multiplayer/status' || req.path === '/seasonal-events/active',
  });
  const authRateLimiter = rateLimit({
    windowMs: 60_000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiRateLimiter);
  app.use('/api/auth/session', authRateLimiter);

  // Health & readiness probe for free-tier Node hosts and uptime monitors (zero secrets / zero PII)
  app.get('/healthz', async (_req, res) => {
    const dbStatus = await pingDatabase();
    const persistence = getDatabasePersistenceStatus();
    const dbOk =
      !dbStatus.configured ||
      (dbStatus.connected && !persistence.migrationError && !persistence.loadError);
    res.status(dbOk ? 200 : 503).json({
      ok: dbOk,
      service: 'darkoria-backend',
      uptimeSec: Math.floor(process.uptime()),
      nodeVersion: process.version,
      postgres: dbStatus,
      persistence,
      multiplayer: realtimeServer.getStats(),
    });
  });

  app.use('/api', (req, res, next) => {
    // Telemetria tem persistência agrupada própria (30s): não gravar o
    // snapshot inteiro a cada evento do funil.
    if (req.method !== 'GET' && req.path !== '/telemetry') {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          schedulePersistState();
        }
      });
    }
    next();
  });

  adminController.mountRoutes(app);
  const referralController = registerReferralRoutes(app, {
    verifyFirebaseIdToken,
    creditInviter: ({ playerId, coins, crystals }) => {
      if (!isValidPlayerId(playerId)) return null;
      const wallet = getOrCreateEconomyWallet(playerId);
      wallet.coins = Math.min(10_000_000, wallet.coins + Math.max(0, Math.round(coins)));
      wallet.crystals = Math.min(
        1_000_000,
        wallet.crystals + Math.max(0, Math.round(crystals))
      );
      schedulePersistState();
      return { coins: wallet.coins, crystals: wallet.crystals };
    },
  });
  registerControllerSnapshot('referral', {
    get: referralController.getSnapshotState,
    restore: referralController.restoreSnapshotState,
  });
  const monetizationController = registerMonetizationRoutes(app, { verifyFirebaseIdToken });
  registerControllerSnapshot('monetization', {
    get: monetizationController.getSnapshotState,
    restore: monetizationController.restoreSnapshotState,
  });

  let premiumEconomyController: ReturnType<typeof registerPremiumEconomyRoutes> | null = null;

  const playBillingController = registerPlayBillingRoutes(app, {
    verifyFirebaseIdToken,
    onPurchaseConfirmed: (tx) => {
      // Find any bound playerId for this Firebase UID, fallback to UID-derived playerId
      let targetPlayerId: string | null = null;
      const expectedBinding = `fb:${tx.uid}`;
      for (const [pid, binding] of accountIdentityBindings.entries()) {
        if (binding === expectedBinding) {
          targetPlayerId = pid;
          break;
        }
      }
      const resolvedPlayerId =
        targetPlayerId && isValidPlayerId(targetPlayerId) ? targetPlayerId : tx.uid.slice(0, 40);
      if (isValidPlayerId(resolvedPlayerId)) {
        const wallet = getOrCreateEconomyWallet(resolvedPlayerId);
        const before = wallet.crystals;
        wallet.coins += Math.max(0, Math.round(tx.reward.goldGranted));
        wallet.crystals += Math.max(0, Math.round(tx.reward.crystalsGranted));
        if (tx.reward.crystalsGranted > 0) {
          premiumEconomyController?.recordExternalCrystalEvent({
            playerId: resolvedPlayerId,
            uid: tx.uid,
            type: 'purchase',
            origin: 'google_play',
            amount: tx.reward.crystalsGranted,
            balanceBefore: before,
            balanceAfter: wallet.crystals,
            status: 'confirmed',
            itemId: tx.productId,
            itemName: `Google Play — ${tx.productId}`,
            receiptRef: tx.orderId,
          });
        }
        schedulePersistState();
      }
    },
  });

  registerControllerSnapshot('playBilling', {
    get: playBillingController.getSnapshotState,
    restore: playBillingController.restoreSnapshotState,
  });

  premiumEconomyController = registerPremiumEconomyRoutes(app, {
    getOrCreateWallet: getOrCreateEconomyWallet,
    serializeWalletBalances: (w) => ({
      coins: w.coins,
      crystals: w.crystals,
      essences: w.essences,
      fragments: w.fragments,
    }),
    getAllWallets: () => accountEconomyLedger.values(),
    requireAccountSession,
    isValidPlayerId,
    claimIdempotencyKey,
    verifyFirebaseIdToken,
    firebaseProjectId: FIREBASE_PROJECT_ID,
    firestoreDatabaseId,
    scheduleServerPersist: schedulePersistState,
    isGooglePlayConfigured: () =>
      Boolean(
        process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim() &&
          process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim()
      ),
  });

  const seasonalEventsController = registerSeasonalEventsRoutes(app, {
    verifyFirebaseIdToken,
    firebaseProjectId: FIREBASE_PROJECT_ID,
    firestoreDatabaseId,
    onSeasonalEventsChanged: (payload) => {
      realtimeServer.broadcastSeasonalEvents(payload);
    },
  });
  getSeasonalSnapshotFn = seasonalEventsController.getActiveSnapshot;
  registerControllerSnapshot('premium', {
    get: premiumEconomyController.getSnapshotState,
    restore: premiumEconomyController.restoreSnapshotState,
  });
  registerControllerSnapshot('seasonal', {
    get: seasonalEventsController.getSnapshotState,
    restore: seasonalEventsController.restoreSnapshotState,
  });

  // Authoritative session issuance & cryptographic Firebase ID token binding
  app.post('/api/auth/session', async (req, res) => {
    const { playerId, firebaseIdToken } = req.body ?? {};
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }

    const existingBinding = accountIdentityBindings.get(playerId);
    const now = Date.now();
    const exp = now + 1000 * 60 * 60 * 12;

    if (typeof firebaseIdToken === 'string' && firebaseIdToken.trim().length > 20) {
      const verified = await verifyFirebaseIdToken(firebaseIdToken.trim());
      if (!verified) {
        res.status(401).json({ ok: false, error: 'invalid_firebase_token' });
        return;
      }
      const fbTag = `fb:${verified.uid}`;
      if (existingBinding && existingBinding.startsWith('fb:') && existingBinding !== fbTag) {
        res.status(403).json({ ok: false, error: 'account_ownership_mismatch' });
        return;
      }
      // Vincular Google a convidado que já tem credencial registrada
      // exige a credencial certa deste aparelho: sem isso, saber o
      // playerId + qualquer Google furaria a conta alheia. Quem perdeu
      // a credencial recupera pelo reset do administrador (abaixo).
      if (
        existingBinding !== fbTag &&
        !canBindFirebaseToGuest(
          accountGuestCredentials.get(playerId),
          (req.body as { guestSecret?: unknown } | undefined)?.guestSecret
        )
      ) {
        res.status(403).json({
          ok: false,
          error: 'guest_credential_mismatch',
          message: GUEST_CREDENTIAL_MISMATCH_MESSAGE,
          recovery: ['admin_reset'],
          playerId,
        });
        return;
      }
      accountIdentityBindings.set(playerId, fbTag);
      const sessionToken = signToken({ playerId, sessionId: fbTag, exp });
      res.json({
        ok: true,
        playerId,
        authMode: 'firebase',
        sessionToken,
        wsToken: sessionToken,
        exp,
      });
      return;
    }

    if (existingBinding && existingBinding.startsWith('fb:')) {
      res.status(403).json({ ok: false, error: 'firebase_auth_required' });
      return;
    }

    // C2: sessão de convidado exige a credencial secreta do aparelho.
    // Saber o playerId (que aparece no multiplayer) não basta mais.
    const guestDecision = decideGuestSession(
      accountGuestCredentials.get(playerId),
      (req.body as { guestSecret?: unknown } | undefined)?.guestSecret,
      now
    );
    if (!guestDecision.ok) {
      res.status(guestDecision.status).json({
        ok: false,
        error: guestDecision.error,
        ...(guestDecision.error === 'guest_credential_mismatch'
          ? {
              message: GUEST_CREDENTIAL_MISMATCH_MESSAGE,
              recovery: ['google_link', 'admin_reset'],
              playerId,
            }
          : {
              message:
                'Atualize o jogo para a versão mais recente para entrar como convidado com segurança.',
            }),
      });
      return;
    }
    if (guestDecision.claim) {
      accountGuestCredentials.set(playerId, guestDecision.claim);
      schedulePersistState();
    }

    if (!existingBinding) {
      accountIdentityBindings.set(playerId, 'guest');
    }
    const sessionToken = signToken({ playerId, sessionId: `guest:${playerId}`, exp });
    res.json({
      ok: true,
      playerId,
      authMode: 'guest',
      sessionToken,
      wsToken: sessionToken,
      exp,
    });
  });

  // Recuperação C2: SOMENTE admin já autenticado (verificado no
  // servidor) reseta a credencial de convidado de um playerId. Apaga só
  // o hash da credencial — progresso, saldo e vínculo ficam intactos — e
  // o próximo acesso como convidado registra uma credencial nova.
  // Não existe caminho público de reset: saber o playerId não basta.
  app.post('/api/admin/guest-credential/reset', async (req, res) => {
    const admin = await adminController.getAdminIdentity(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'not_admin' });
      return;
    }
    const playerId = (req.body as { playerId?: unknown } | undefined)?.playerId;
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    const hadCredential = accountGuestCredentials.delete(playerId);
    adminController.recordAudit(
      admin,
      'GUEST_CREDENTIAL_RESET',
      playerId,
      hadCredential
        ? 'Credencial de convidado resetada pelo administrador para recuperação de acesso.'
        : 'Reset de credencial de convidado solicitado, mas não havia credencial registrada.'
    );
    schedulePersistState();
    res.json({ ok: true, playerId, reset: hadCredential });
  });

  // Funil agregado da beta: só contagem por dia/evento, sem identidade,
  // sem IP guardado, sem propriedades. Leitura só para admin.
  const telemetryRateLimiter = rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.post('/api/telemetry', telemetryRateLimiter, (req, res) => {
    const event = (req.body as { event?: unknown } | undefined)?.event;
    if (typeof event !== 'string' || !TELEMETRY_EVENTS.has(event)) {
      res.status(400).json({ ok: false, error: 'invalid_event' });
      return;
    }
    const day = new Date().toISOString().slice(0, 10);
    const key = `${day}:${event}`;
    telemetryCounts.set(key, (telemetryCounts.get(key) ?? 0) + 1);
    // Teto de chaves: guarda ~120 dias de funil.
    if (telemetryCounts.size > 600) {
      const oldest = Array.from(telemetryCounts.keys()).sort()[0];
      if (oldest) telemetryCounts.delete(oldest);
    }
    scheduleTelemetryPersist();
    res.status(202).json({ ok: true });
  });

  app.get('/api/telemetry/funnel', async (req, res) => {
    if (!(await adminController.isAdminRequest(req))) {
      res.status(403).json({ ok: false, error: 'not_admin' });
      return;
    }
    res.json({ ok: true, counts: Object.fromEntries(telemetryCounts.entries()) });
  });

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
    if (!requireAccountSession(req, res, playerId)) return;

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
    const playerId = req.params.playerId;
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    const headerToken = req.get('x-darkoria-session') || req.headers.authorization;
    const tokenData = verifyBearerToken(
      headerToken && !headerToken.startsWith('Bearer ') ? `Bearer ${headerToken}` : headerToken
    );
    if (!tokenData) {
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }

    if (tokenData.playerId !== playerId) {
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
    if (!requireAccountSession(req, res, playerId)) return;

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
      storageEngine: getStorageEngine(),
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
    if (!requireAccountSession(req, res, playerId)) return;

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
      storageEngine: getStorageEngine(),
      eggId,
      incubationProgress: record.incubationProgress,
      incubationRequired: record.incubationRequired,
      isIncubating: record.isIncubating,
      signature: record.signature,
    });
  });

  app.post('/api/dragons/incubate/advance', (req, res) => {
    const { playerId, eggId, source, delta, currentProgress, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      !isValidDragonId(eggId) ||
      typeof source !== 'string' ||
      !(source in MAX_DELTA_BY_SOURCE)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_advance_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    if (idempotencyKey !== undefined) {
      const idem = claimIdempotencyKey(idempotencyKey);
      if (!idem.ok) {
        res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
          ok: false,
          error: idem.error,
        });
        return;
      }
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    const ledger = getOrCreateIncubationLedger(playerId);
    const required = DRAGON_INCUBATION_REQUIRED[eggId];
    const prev = ledger.get(eggId);
    if (prev?.status === 'hatched') {
      res.status(409).json({
        ok: false,
        error: 'egg_already_hatched',
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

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
    if (baseProgress >= required) {
      res.status(400).json({
        ok: false,
        error: 'incubation_already_complete',
        incubationProgress: baseProgress,
        incubationRequired: required,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    // Authoritative resource deduction & fixed energy delta for sanctuary infusions
    let resolvedDelta = 0;
    if (source === 'fragments') {
      if (wallet.fragments < 1) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_resources',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      wallet.fragments -= 1;
      resolvedDelta = 30;
    } else if (source === 'essence') {
      if (wallet.essences < 15) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_resources',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      wallet.essences -= 15;
      resolvedDelta = 25;
    } else if (source === 'coins') {
      if (wallet.coins < 120) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_resources',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      wallet.coins -= 120;
      resolvedDelta = 20;
    } else {
      const maxAllowed = MAX_DELTA_BY_SOURCE[source];
      resolvedDelta = Math.max(0, Math.min(maxAllowed, Math.round(Number(delta) || 0)));
      if (resolvedDelta <= 0) {
        res.status(400).json({ ok: false, error: 'invalid_delta' });
        return;
      }
    }

    const nextProgress = Math.min(required, baseProgress + resolvedDelta);
    const now = Date.now();
    const signature = computeIncubationSignature(playerId, eggId, nextProgress, now);

    const record: ServerIncubationRecord = {
      eggId,
      status: 'found',
      incubationProgress: nextProgress,
      incubationRequired: required,
      isIncubating: true,
      ownerPlayerId: playerId,
      updatedAt: now,
      signature,
    };
    ledger.set(eggId, record);

    res.json({
      ok: true,
      storageEngine: getStorageEngine(),
      eggId,
      source,
      appliedDelta: nextProgress - baseProgress,
      incubationProgress: record.incubationProgress,
      incubationRequired: record.incubationRequired,
      isIncubating: record.isIncubating,
      readyToHatch: record.incubationProgress >= required,
      signature: record.signature,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/dragons/hatch', (req, res) => {
    const { playerId, eggId } = req.body ?? {};
    if (!isValidPlayerId(playerId) || !isValidDragonId(eggId)) {
      res.status(400).json({ ok: false, error: 'invalid_hatch_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const ledger = getOrCreateIncubationLedger(playerId);
    const required = DRAGON_INCUBATION_REQUIRED[eggId];
    const existingInc = ledger.get(eggId);
    const dragonLedger = getOrCreateDragonLedger(playerId);
    const existingDragon = dragonLedger.get(eggId);

    if (
      existingInc?.status !== 'hatched' &&
      !existingDragon?.unlocked &&
      (!existingInc || existingInc.incubationProgress < required)
    ) {
      res.status(400).json({
        ok: false,
        error: 'incubation_incomplete',
        incubationProgress: existingInc?.incubationProgress ?? 0,
        incubationRequired: required,
      });
      return;
    }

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
      storageEngine: getStorageEngine(),
      eggId,
      status: 'hatched',
      hatchedAt: existingDragon?.hatchedAt ?? now,
      signature,
    });
  });

  app.post('/api/dragons/evolve', (req, res) => {
    const { playerId, dragonId, level, xp, consumeEssence, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || !isValidDragonId(dragonId)) {
      res.status(400).json({ ok: false, error: 'invalid_evolve_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    if (idempotencyKey !== undefined) {
      const idem = claimIdempotencyKey(idempotencyKey);
      if (!idem.ok) {
        res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
          ok: false,
          error: idem.error,
        });
        return;
      }
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    const dragonLedger = getOrCreateDragonLedger(playerId);
    const prev = dragonLedger.get(dragonId);
    const now = Date.now();

    if (consumeEssence) {
      const currentState = prev
        ? {
            dragonId,
            unlocked: true,
            level: prev.level,
            xp: prev.xp,
            totalKillsAssisted: 0,
            hatchedAt: prev.hatchedAt,
            training: prev.training,
          }
        : {
            dragonId,
            unlocked: true,
            level: Math.max(1, Math.min(DRAGON_MAX_LEVEL, Math.floor(Number(level) || 1))),
            xp: Math.max(0, Math.floor(Number(xp) || 0)),
            totalKillsAssisted: 0,
            hatchedAt: now,
            training: { attack: 0, resistance: 0, speed: 0, elemental: 0 },
          };

      if (currentState.level >= DRAGON_MAX_LEVEL) {
        res.status(400).json({
          ok: false,
          error: 'dragon_max_level_reached',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      if (wallet.essences < 20) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_resources',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }

      wallet.essences -= 20;
      const xpGain = 95 + Math.floor(currentState.level * 22);
      const { dragon: updatedDragon } = grantDragonXp(currentState, xpGain);
      const finalStage = resolveDragonEvolutionStage(updatedDragon.level);
      const finalSig = computeDragonSignature(
        playerId,
        dragonId,
        updatedDragon.level,
        `evo:${finalStage}`,
        now
      );

      dragonLedger.set(dragonId, {
        dragonId,
        ownerPlayerId: playerId,
        unlocked: true,
        level: updatedDragon.level,
        xp: updatedDragon.xp,
        evolutionStage: finalStage,
        training: prev?.training ?? { attack: 0, resistance: 0, speed: 0, elemental: 0 },
        hatchedAt: prev?.hatchedAt ?? now,
        updatedAt: now,
        signature: finalSig,
      });

      res.json({
        ok: true,
        storageEngine: getStorageEngine(),
        playerId,
        dragonId,
        oldLevel: currentState.level,
        level: updatedDragon.level,
        xp: updatedDragon.xp,
        evolutionStage: finalStage,
        updatedAt: now,
        signature: finalSig,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    const safeLevel = Math.max(1, Math.min(DRAGON_MAX_LEVEL, Math.floor(Number(level) || 1)));
    const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
    const boundedLevel = prev ? Math.min(prev.level + 2, Math.max(prev.level, safeLevel)) : safeLevel;
    const finalLevel = Math.min(DRAGON_MAX_LEVEL, boundedLevel);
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
      storageEngine: getStorageEngine(),
      playerId,
      dragonId,
      level: finalLevel,
      xp: prev && finalLevel === prev.level ? Math.max(prev.xp, safeXp) : safeXp,
      evolutionStage: finalStage,
      updatedAt: now,
      signature: finalSig,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/dragons/train', (req, res) => {
    const {
      playerId,
      dragonId,
      attribute,
      rank,
      level,
      xp,
      consumeResources = true,
      idempotencyKey,
    } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      !isValidDragonId(dragonId) ||
      typeof attribute !== 'string' ||
      !(VALID_TRAINING_ATTRIBUTES as readonly string[]).includes(attribute)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_training_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    if (idempotencyKey !== undefined) {
      const idem = claimIdempotencyKey(idempotencyKey);
      if (!idem.ok) {
        res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
          ok: false,
          error: idem.error,
        });
        return;
      }
    }

    const attrKey = attribute as DragonTrainingAttribute;
    const wallet = getOrCreateEconomyWallet(playerId);
    const dragonLedger = getOrCreateDragonLedger(playerId);
    const prev = dragonLedger.get(dragonId);
    const now = Date.now();

    const currentTraining: Record<DragonTrainingAttribute, number> = {
      attack: prev?.training.attack ?? 0,
      resistance: prev?.training.resistance ?? 0,
      speed: prev?.training.speed ?? 0,
      elemental: prev?.training.elemental ?? 0,
    };

    if (consumeResources) {
      const currRank = prev
        ? currentTraining[attrKey]
        : Math.max(
            0,
            Math.min(MAX_DRAGON_TRAINING_RANK, Math.floor(Number(rank) - 1) || 0)
          );
      if (currRank >= MAX_DRAGON_TRAINING_RANK) {
        res.status(400).json({
          ok: false,
          error: 'max_training_rank_reached',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      const cost = getDragonTrainingCost(currRank);
      if (wallet.essences < cost.essenceCost || wallet.coins < cost.coinsCost) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_resources',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }

      wallet.essences -= cost.essenceCost;
      wallet.coins -= cost.coinsCost;

      const baseLevel = prev
        ? prev.level
        : Math.max(1, Math.min(DRAGON_MAX_LEVEL, Math.floor(Number(level) || 1)));
      const baseXp = prev ? prev.xp : Math.max(0, Math.floor(Number(xp) || 0));
      const { dragon: xpUpdated } = grantDragonXp(
        {
          dragonId,
          unlocked: true,
          level: baseLevel,
          xp: baseXp,
          totalKillsAssisted: 0,
          hatchedAt: prev?.hatchedAt ?? now,
          training: currentTraining,
        },
        cost.xpGain
      );

      const nextTraining = {
        ...currentTraining,
        [attrKey]: Math.min(MAX_DRAGON_TRAINING_RANK, currRank + 1),
      };
      const evolutionStage = resolveDragonEvolutionStage(xpUpdated.level);
      const signature = computeDragonSignature(
        playerId,
        dragonId,
        xpUpdated.level,
        `train:${attrKey}:${nextTraining[attrKey]}`,
        now
      );

      dragonLedger.set(dragonId, {
        dragonId,
        ownerPlayerId: playerId,
        unlocked: true,
        level: xpUpdated.level,
        xp: xpUpdated.xp,
        evolutionStage,
        training: nextTraining,
        hatchedAt: prev?.hatchedAt ?? now,
        updatedAt: now,
        signature,
      });

      res.json({
        ok: true,
        storageEngine: getStorageEngine(),
        playerId,
        dragonId,
        attribute: attrKey,
        rank: nextTraining[attrKey],
        training: nextTraining,
        oldLevel: baseLevel,
        level: xpUpdated.level,
        xp: xpUpdated.xp,
        evolutionStage,
        updatedAt: now,
        signature,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    const safeRank = Math.max(
      0,
      Math.min(DRAGON_MAX_TRAINING_RANK, Math.floor(Number(rank) || 0))
    );
    const safeLevel = Math.max(1, Math.min(DRAGON_MAX_LEVEL, Math.floor(Number(level) || 1)));
    const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
    const finalLevel = prev ? Math.max(prev.level, safeLevel) : safeLevel;
    const evolutionStage = resolveDragonEvolutionStage(finalLevel);
    currentTraining[attrKey] = Math.max(currentTraining[attrKey], safeRank);

    const signature = computeDragonSignature(
      playerId,
      dragonId,
      finalLevel,
      `train:${attrKey}:${currentTraining[attrKey]}`,
      now
    );

    dragonLedger.set(dragonId, {
      dragonId,
      ownerPlayerId: playerId,
      unlocked: true,
      level: finalLevel,
      xp: prev && finalLevel === prev.level ? Math.max(prev.xp, safeXp) : safeXp,
      evolutionStage,
      training: currentTraining,
      hatchedAt: prev?.hatchedAt ?? now,
      updatedAt: now,
      signature,
    });

    res.json({
      ok: true,
      storageEngine: getStorageEngine(),
      playerId,
      dragonId,
      attribute: attrKey,
      rank: currentTraining[attrKey],
      training: currentTraining,
      level: finalLevel,
      xp: prev && finalLevel === prev.level ? Math.max(prev.xp, safeXp) : safeXp,
      evolutionStage,
      updatedAt: now,
      signature,
      serverBalances: serializeWalletBalances(wallet),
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
    if (!requireAccountSession(req, res, playerId)) return;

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
    if (!requireAccountSession(req, res, playerId)) return;
    const wallet = getOrCreateEconomyWallet(playerId);
    res.json({
      ok: true,
      storageEngine: getStorageEngine(),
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

  // Seed-only wallet hydration on first server connect; never overwrites existing authoritative balances
  app.post('/api/economy/hydrate', (req, res) => {
    const { playerId, coins, crystals, essences, fragments, bag, unlockedRecipes } = req.body ?? {};
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const wasNewWallet = !accountEconomyLedger.has(playerId);
    const wallet = getOrCreateEconomyWallet(playerId);

    if (wasNewWallet) {
      // Seed declarado pelo cliente: conta vinculada (Google) migra o
      // progresso antigo; convidado sem vinculo recebe teto de iniciante,
      // para alt novo nao nascer rico e transferir via mercado (C3).
      const linked = (accountIdentityBindings.get(playerId) ?? '').startsWith('fb:');
      const seedCaps = linked
        ? { coins: 250000, crystals: 10000, essences: 50000, fragments: 5000 }
        : { coins: 2000, crystals: 100, essences: 500, fragments: 50 };
      if (typeof coins === 'number' && Number.isFinite(coins)) {
        wallet.coins = Math.max(0, Math.min(seedCaps.coins, Math.floor(coins)));
      }
      if (typeof crystals === 'number' && Number.isFinite(crystals)) {
        wallet.crystals = Math.max(0, Math.min(seedCaps.crystals, Math.floor(crystals)));
      }
      if (typeof essences === 'number' && Number.isFinite(essences)) {
        wallet.essences = Math.max(0, Math.min(seedCaps.essences, Math.floor(essences)));
      }
      if (typeof fragments === 'number' && Number.isFinite(fragments)) {
        wallet.fragments = Math.max(0, Math.min(seedCaps.fragments, Math.floor(fragments)));
      }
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

    res.json({
      ok: true,
      storageEngine: getStorageEngine(),
      hydratedSeed: wasNewWallet,
      serverBalances: serializeWalletBalances(wallet),
      bag: wallet.bag,
      unlockedRecipes: Array.from(wallet.unlockedRecipes),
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
    if (!requireAccountSession(req, res, playerId)) return;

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
      res.status(400).json({ ok: false, error: 'insufficient_daily_stock', serverBalances: serializeWalletBalances(wallet) });
      return;
    }

    if (item.kind === 'equipment') {
      const cap = Math.max(20, Math.min(240, Math.floor(Number(maxEquipmentSlots) || 120)));
      const used = Math.max(0, Math.floor(Number(currentEquipmentCount) || 0));
      if (used + qty > cap) {
        res.status(400).json({ ok: false, error: 'inventory_full', serverBalances: serializeWalletBalances(wallet) });
        return;
      }
    }

    // Server-authoritative total calculation (never trusts client price!)
    const totalCost = item.price * qty;
    if (item.currency === 'coins') {
      if (wallet.coins < totalCost) {
        res.status(400).json({ ok: false, error: 'insufficient_funds', serverBalances: serializeWalletBalances(wallet) });
        return;
      }
      wallet.coins -= totalCost;
    } else {
      if (wallet.crystals < totalCost) {
        res.status(400).json({ ok: false, error: 'insufficient_funds', serverBalances: serializeWalletBalances(wallet) });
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
    if (!requireAccountSession(req, res, playerId)) return;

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
    // Equipamento nao existe no servidor (inventario e do cliente): vender
    // de 1 em 1 + teto diario fecha a venda fantasma em massa (C3).
    const maxQty = kind === 'equipment' ? 1 : 99;
    if (!Number.isInteger(qty) || qty < 1 || qty > maxQty) {
      res.status(400).json({ ok: false, error: 'invalid_quantity' });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    if (sumWalletTxLast24h(wallet, 'sell') >= 30000) {
      res.status(429).json({ ok: false, error: 'daily_sell_cap', serverBalances: serializeWalletBalances(wallet) });
      return;
    }

    const idem = claimIdempotencyKey(
      typeof idempotencyKey === 'string' ? `${playerId}:sell:${idempotencyKey}` : idempotencyKey
    );
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    let unitSellCoins = 0;

    if (kind === 'bag') {
      const cat = MARKET_CATALOG_MAP[itemId];
      if (!cat || cat.cannotSell) {
        res.status(403).json({ ok: false, error: 'item_cannot_be_sold' });
        return;
      }
      const owned = wallet.bag[itemId] ?? 0;
      if (owned < qty) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_item_quantity',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      wallet.bag[itemId] = owned - qty;
      if (wallet.bag[itemId] === 0) delete wallet.bag[itemId];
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
    if (!requireAccountSession(req, res, playerId)) return;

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
    if (!entry) {
      res.status(404).json({
        ok: false,
        error: 'buyback_entry_not_found',
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }
    const cost = Math.max(0, Math.round(entry.buybackPriceCoins));

    if (wallet.coins < cost) {
      res.status(400).json({ ok: false, error: 'insufficient_funds', serverBalances: serializeWalletBalances(wallet) });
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
    const { playerId, recipeId, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof recipeId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_craft_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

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
    if (recipe.requiresUnlock && !wallet.unlockedRecipes.has(recipeId)) {
      res.status(403).json({ ok: false, error: 'recipe_locked', serverBalances: serializeWalletBalances(wallet) });
      return;
    }

    if (
      wallet.coins < recipe.goldCost ||
      wallet.essences < recipe.essenceCost ||
      wallet.fragments < recipe.fragmentCost
    ) {
      res.status(400).json({ ok: false, error: 'insufficient_resources', serverBalances: serializeWalletBalances(wallet) });
      return;
    }

    for (const mat of recipe.materials) {
      if ((wallet.bag[mat.itemId] ?? 0) < mat.qty) {
        res.status(400).json({ ok: false, error: `missing_material:${mat.itemId}`, serverBalances: serializeWalletBalances(wallet) });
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

  app.post('/api/economy/zaap-teleport', (req, res) => {
    const { playerId, targetX, targetY, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      !Number.isInteger(Number(targetX)) ||
      !Number.isInteger(Number(targetY))
    ) {
      res.status(400).json({ ok: false, error: 'invalid_zaap_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const txCoord = Number(targetX);
    const tyCoord = Number(targetY);
    const targetTile = getWorldTileByCoords(txCoord, tyCoord);
    if (!targetTile || !targetTile.hasZaap) {
      res.status(404).json({ ok: false, error: 'zaap_tile_not_found' });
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

    const fee = targetTile.isSafeZone ? 0 : 25;
    const wallet = getOrCreateEconomyWallet(playerId);
    if (wallet.coins < fee) {
      res.status(400).json({
        ok: false,
        error: 'insufficient_coins_for_zaap',
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    wallet.coins -= fee;
    const tx = recordWalletTx(wallet, {
      kind: 'buy',
      itemId: `zaap_${targetTile.id}`,
      itemName: `Zaap: ${targetTile.name}`,
      rarity: 'comum',
      quantity: 1,
      currency: 'coins',
      totalAmount: fee,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      fee,
      coords: targetTile.coords,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/combine', (req, res) => {
    const { playerId, combinationId, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof combinationId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_combine_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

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
      res.status(400).json({ ok: false, error: 'insufficient_funds', serverBalances: serializeWalletBalances(wallet) });
      return;
    }
    for (const inp of comb.inputs) {
      if ((wallet.bag[inp.itemId] ?? 0) < inp.qty) {
        res.status(400).json({ ok: false, error: `missing_material:${inp.itemId}`, serverBalances: serializeWalletBalances(wallet) });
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
    if (!requireAccountSession(req, res, playerId)) return;

    const rawLevel = Math.floor(Number(currentLevel) || 1);
    const wallet = getOrCreateEconomyWallet(playerId);
    if (rawLevel >= MAX_EQUIPMENT_LEVEL) {
      res.status(400).json({
        ok: false,
        error: 'max_level_reached',
        maxLevel: MAX_EQUIPMENT_LEVEL,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }
    const safeLevel = Math.max(1, Math.min(MAX_EQUIPMENT_LEVEL - 1, rawLevel));

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const goldCost = Math.round(
      90 * RARITY_UPGRADE_MULT[rarity] * Math.pow(1.42, safeLevel - 1)
    );
    if (wallet.coins < goldCost) {
      res.status(400).json({ ok: false, error: 'insufficient_funds', serverBalances: serializeWalletBalances(wallet) });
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
    if (!requireAccountSession(req, res, playerId)) return;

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
      res.status(400).json({ ok: false, error: 'insufficient_resources', serverBalances: serializeWalletBalances(wallet) });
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
    if (!requireAccountSession(req, res, playerId)) return;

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
    const beforeDailyCrystals = wallet.crystals;
    wallet.crystals += reward.crystals;
    if (reward.crystals > 0) {
      premiumEconomyController?.recordExternalCrystalEvent({
        playerId,
        type: 'earn',
        origin: 'recompensa_diaria',
        amount: reward.crystals,
        balanceBefore: beforeDailyCrystals,
        balanceAfter: wallet.crystals,
        status: 'confirmed',
        itemId: `daily_day_${nextDay}`,
        itemName: reward.label,
      });
    }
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

  app.post('/api/economy/ascend', (req, res) => {
    const { playerId, instanceId, itemName, rarity, currentLevel, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      typeof instanceId !== 'string' ||
      typeof itemName !== 'string' ||
      !isValidRarity(rarity)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_ascend_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const nextRarity = RARITY_ASCENSION_NEXT[rarity];
    if (!nextRarity) {
      res.status(400).json({ ok: false, error: 'max_rarity_reached' });
      return;
    }

    const safeLevel = Math.max(1, Math.min(MAX_EQUIPMENT_LEVEL, Math.floor(Number(currentLevel) || 1)));
    const cost = getEquipmentAscendCost({
      instanceId,
      templateId: 'ascend_check',
      name: itemName,
      slot: 'weapon',
      subType: 'sword',
      rarity,
      level: safeLevel,
      description: '',
      bonuses: {},
    });
    if (!cost) {
      res.status(400).json({ ok: false, error: 'max_rarity_reached' });
      return;
    }
    if (safeLevel < cost.requiredLevel) {
      res.status(400).json({ ok: false, error: 'level_requirement_not_met' });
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
    if (
      wallet.coins < cost.coins ||
      wallet.crystals < cost.crystals ||
      wallet.fragments < cost.fragments
    ) {
      res.status(400).json({
        ok: false,
        error: 'insufficient_resources',
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    wallet.coins -= cost.coins;
    wallet.crystals -= cost.crystals;
    wallet.fragments -= cost.fragments;

    const tx = recordWalletTx(wallet, {
      kind: 'upgrade',
      itemId: instanceId,
      itemName: `${itemName.slice(0, 56)} (Ascensão ${nextRarity})`,
      rarity: nextRarity,
      quantity: 1,
      currency: 'coins',
      totalAmount: cost.coins,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      nextRarity,
      costs: { coins: cost.coins, crystals: cost.crystals, fragments: cost.fragments },
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/dismantle', (req, res) => {
    const { playerId, mode, items, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      (mode !== 'single' && mode !== 'bulk_lv1') ||
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 120
    ) {
      res.status(400).json({ ok: false, error: 'invalid_dismantle_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    let totalGoldEarned = 0;
    const validIds: string[] = [];
    let sampleRarity: ItemRarity = 'comum';
    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({ ok: false, error: 'invalid_dismantle_item' });
        return;
      }
      const entry = rawItem as Record<string, unknown>;
      if (
        typeof entry.instanceId !== 'string' ||
        !isValidRarity(entry.rarity) ||
        Boolean(entry.isEquipped) ||
        Boolean(entry.isQuestUnique)
      ) {
        res.status(403).json({ ok: false, error: 'item_cannot_be_dismantled' });
        return;
      }
      const safeLevel = Math.max(1, Math.min(MAX_EQUIPMENT_LEVEL, Math.floor(Number(entry.level) || 1)));
      const safeEnchant = Math.max(0, Math.min(5, Math.floor(Number(entry.enchantTier) || 0)));
      if (mode === 'bulk_lv1' && (safeLevel > 1 || safeEnchant > 0)) {
        res.status(400).json({ ok: false, error: 'bulk_dismantle_lv1_only' });
        return;
      }
      totalGoldEarned += Math.round(
        RARITY_BASE_SELL[entry.rarity] * (1 + (safeLevel - 1) * 0.35) + safeEnchant * 65
      );
      validIds.push(entry.instanceId);
      sampleRarity = entry.rarity;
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
    wallet.coins += totalGoldEarned;

    const tx = recordWalletTx(wallet, {
      kind: 'sell',
      itemId: mode === 'bulk_lv1' ? 'bulk_duplicates_lv1' : validIds[0],
      itemName:
        mode === 'bulk_lv1'
          ? `Desmonte em Lote (${validIds.length}× Duplicatas Nv.1)`
          : `Desmonte de Equipamento (${validIds[0]})`,
      rarity: sampleRarity,
      quantity: validIds.length,
      currency: 'coins',
      totalAmount: totalGoldEarned,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      count: validIds.length,
      totalGoldEarned,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/open-chest', (req, res) => {
    const { playerId, tier, currentEquipmentCount, maxEquipmentSlots, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || (tier !== 'hunter' && tier !== 'arcane')) {
      res.status(400).json({ ok: false, error: 'invalid_chest_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const cap = Math.max(20, Math.min(240, Math.floor(Number(maxEquipmentSlots) || 120)));
    const used = Math.max(0, Math.floor(Number(currentEquipmentCount) || 0));
    if (used >= cap) {
      res.status(400).json({ ok: false, error: 'inventory_full' });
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
    if (tier === 'hunter') {
      if (wallet.coins < 220) {
        res.status(400).json({ ok: false, error: 'insufficient_funds', serverBalances: serializeWalletBalances(wallet) });
        return;
      }
      wallet.coins -= 220;
    } else {
      if (wallet.crystals < 30) {
        res.status(400).json({ ok: false, error: 'insufficient_funds', serverBalances: serializeWalletBalances(wallet) });
        return;
      }
      wallet.crystals -= 30;
    }

    const rolledItem = rollChestEquipment(tier);
    const prog = getOrCreateProgressionRecord(playerId);
    const chestBonus = grantChestBonusServer(wallet, prog, chestRarityForTier(tier));
    const tx = recordWalletTx(wallet, {
      kind: 'buy',
      itemId: `chest_${tier}`,
      itemName: `${tier === 'hunter' ? 'Baú do Caçador' : 'Baú Arcano'} · ${rolledItem.name}`,
      rarity: rolledItem.rarity,
      quantity: 1,
      currency: tier === 'hunter' ? 'coins' : 'crystals',
      totalAmount: tier === 'hunter' ? 220 : 30,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      rolledItem,
      chestBonus,
      skins: prog.skins,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/exchange', (req, res) => {
    const { playerId, crystalsCost, idempotencyKey } = req.body ?? {};
    const EXCHANGE_PACKS: Record<number, number> = {
      10: 260,
      25: 700,
    };
    const safeCost = Math.floor(Number(crystalsCost) || 0);
    const coinsGain = EXCHANGE_PACKS[safeCost];
    if (!isValidPlayerId(playerId) || !coinsGain) {
      res.status(400).json({ ok: false, error: 'invalid_exchange_pack' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    if (wallet.crystals < safeCost) {
      res.status(400).json({
        ok: false,
        error: 'insufficient_funds',
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    wallet.crystals -= safeCost;
    wallet.coins += coinsGain;

    const tx = recordWalletTx(wallet, {
      kind: 'buy',
      itemId: `exchange_${safeCost}_crystals`,
      itemName: `Câmbio Arcano (+${coinsGain} Ouro)`,
      rarity: 'raro',
      quantity: 1,
      currency: 'crystals',
      totalAmount: safeCost,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      crystalsSpent: safeCost,
      coinsGained: coinsGain,
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  app.post('/api/economy/bag-use', (req, res) => {
    const {
      playerId,
      bagItemId,
      currentEquipmentCount,
      maxEquipmentSlots,
      activeEggId,
      activeDragonId,
      idempotencyKey,
    } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof bagItemId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_bag_use_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const def = MARKET_CATALOG_MAP[bagItemId];
    if (!def) {
      res.status(404).json({ ok: false, error: 'bag_item_not_found' });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    const owned = wallet.bag[bagItemId] ?? 0;
    if (owned <= 0) {
      res.status(400).json({
        ok: false,
        error: 'item_not_owned',
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (def.kind === 'recipe' && def.unlocksRecipeId) {
      if (wallet.unlockedRecipes.has(def.unlocksRecipeId)) {
        res.status(400).json({ ok: false, error: 'recipe_already_unlocked' });
        return;
      }
    }

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    let consumed = false;
    let rolledItem: EquipmentItem | null = null;
    let bonusFragments = 0;
    let chestBonus: ChestBonusReward | null = null;

    if (def.kind === 'recipe' && def.unlocksRecipeId) {
      wallet.unlockedRecipes.add(def.unlocksRecipeId);
      consumed = true;
    } else if (def.kind === 'potion') {
      consumed = true;
    } else if (def.incubationEnergyGain || def.dragonXpGain) {
      if (def.incubationEnergyGain && isValidDragonId(activeEggId)) {
        const eggLedger = accountEggLedger.get(playerId);
        if (!eggLedger || !eggLedger.has(activeEggId)) {
          res.status(403).json({
            ok: false,
            error: 'egg_not_owned',
            serverBalances: serializeWalletBalances(wallet),
          });
          return;
        }
        const incLedger = getOrCreateIncubationLedger(playerId);
        const rec = incLedger.get(activeEggId);
        const reqVal = DRAGON_INCUBATION_REQUIRED[activeEggId];
        const nextProg = Math.min(reqVal, (rec?.incubationProgress ?? 0) + def.incubationEnergyGain);
        const now = Date.now();
        incLedger.set(activeEggId, {
          eggId: activeEggId,
          status: rec?.status === 'hatched' ? 'hatched' : 'found',
          incubationProgress: nextProg,
          incubationRequired: reqVal,
          isIncubating: rec?.status !== 'hatched',
          ownerPlayerId: playerId,
          updatedAt: now,
          signature: computeIncubationSignature(playerId, activeEggId, nextProg, now),
        });
        consumed = true;
      } else if (def.dragonXpGain && isValidDragonId(activeDragonId)) {
        const drgLedger = getOrCreateDragonLedger(playerId);
        const drgRec = drgLedger.get(activeDragonId);
        if (drgRec) {
          const { dragon } = grantDragonXp(
            {
              dragonId: activeDragonId,
              unlocked: true,
              level: drgRec.level,
              xp: drgRec.xp,
              totalKillsAssisted: 0,
              hatchedAt: drgRec.hatchedAt,
              training: drgRec.training,
            },
            def.dragonXpGain
          );
          const now = Date.now();
          drgLedger.set(activeDragonId, {
            ...drgRec,
            level: dragon.level,
            xp: dragon.xp,
            evolutionStage: resolveDragonEvolutionStage(dragon.level),
            updatedAt: now,
            signature: computeDragonSignature(playerId, activeDragonId, dragon.level, 'bag_xp', now),
          });
          consumed = true;
        }
      }
      if (!consumed) {
        res.status(400).json({ ok: false, error: 'no_active_egg_or_dragon' });
        return;
      }
    } else if (def.essenceGrant || def.fragmentGrant) {
      wallet.essences += def.essenceGrant ?? 0;
      wallet.fragments += def.fragmentGrant ?? 0;
      consumed = true;
    } else if (bagItemId === 'spc_dungeon_key') {
      const cap = Math.max(20, Math.min(240, Math.floor(Number(maxEquipmentSlots) || 120)));
      const used = Math.max(0, Math.floor(Number(currentEquipmentCount) || 0));
      wallet.coins += 160;
      wallet.essences += 20;
      chestBonus = grantChestBonusServer(
        wallet,
        getOrCreateProgressionRecord(playerId),
        DARK_COFFER_RARITY
      );
      if (used < cap) {
        rolledItem = rollChestEquipment('hunter');
      } else {
        wallet.fragments += 2;
        bonusFragments = 2;
      }
      consumed = true;
    }

    if (!consumed) {
      res.status(400).json({ ok: false, error: 'item_not_consumable_here' });
      return;
    }

    if (owned <= 1) {
      delete wallet.bag[bagItemId];
    } else {
      wallet.bag[bagItemId] = owned - 1;
    }

    res.json({
      ok: true,
      bagItemId,
      rolledItem,
      bonusFragments,
      chestBonus,
      skins: getOrCreateProgressionRecord(playerId).skins,
      bag: wallet.bag,
      unlockedRecipes: Array.from(wallet.unlockedRecipes),
      serverBalances: serializeWalletBalances(wallet),
    });
  });

  // =======================================================================
  // PROFISSÕES AUTORITATIVAS + MERCADO ENTRE JOGADORES
  // Estoque, anúncios (item em custódia) e limites diários valem no
  // servidor; ouro da compra sai da carteira do comprador e entra na do
  // vendedor na mesma operação, mesmo com o vendedor offline.
  // =======================================================================
  const professionPayload = (record: ProfessionRecord, wallet: ServerEconomyWallet) => ({
    professions: record.state,
    saleNotices: record.saleNotices,
    dailyLimits: PROFESSION_DAILY_LIMITS,
    serverDate: professionDateKey(),
    serverBalances: serializeWalletBalances(wallet),
  });

  const claimProfessionActionKey = (
    playerId: string,
    action: string,
    key: unknown
  ): { ok: true } | { ok: false; status: number; error: string } => {
    if (typeof key !== 'string' || key.length < 6 || key.length > 64) {
      return { ok: false, status: 400, error: 'invalid_idempotency_key' };
    }
    const scoped = `${action}_${crypto
      .createHash('sha256')
      .update(`${playerId}:${key}`)
      .digest('hex')
      .slice(0, 40)}`;
    const claimed = claimIdempotencyKey(scoped);
    if (!claimed.ok) {
      return {
        ok: false,
        status: claimed.error === 'duplicate_transaction' ? 409 : 400,
        error: claimed.error,
      };
    }
    return { ok: true };
  };

  // Estado das profissões; na 1ª vez migra o que estava no perfil (seed
  // com tetos), depois o servidor é a fonte da verdade.
  app.post('/api/professions/state', (req, res) => {
    const { playerId, playerName, seed } = req.body ?? {};
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    playerMarketStore.expireListings();
    const { record, seeded } = playerMarketStore.seedOrGet(playerId, playerName, seed);
    const wallet = getOrCreateEconomyWallet(playerId);
    schedulePersistState();
    res.json({ ok: true, seeded, ...professionPayload(record, wallet) });
  });

  app.post('/api/professions/gather', (req, res) => {
    const { playerId, profession, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      !['ferreiro', 'alquimista', 'cacador'].includes(profession)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_gather_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const idem = claimProfessionActionKey(playerId, 'gather', idempotencyKey);
    if (!idem.ok) {
      res.status(idem.status).json({ ok: false, error: idem.error });
      return;
    }
    const result = playerMarketStore.gather(playerId, profession as ProfessionId);
    const wallet = getOrCreateEconomyWallet(playerId);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        message: result.message,
        ...professionPayload(playerMarketStore.getOrCreate(playerId), wallet),
      });
      return;
    }
    schedulePersistState();
    res.json({
      ok: true,
      gained: result.gained,
      materialName: result.materialName,
      ...professionPayload(result.record, wallet),
    });
  });

  app.post('/api/professions/craft', (req, res) => {
    const { playerId, recipeId, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof recipeId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_craft_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const idem = claimProfessionActionKey(playerId, 'profcraft', idempotencyKey);
    if (!idem.ok) {
      res.status(idem.status).json({ ok: false, error: idem.error });
      return;
    }
    const result = playerMarketStore.craft(playerId, recipeId);
    const wallet = getOrCreateEconomyWallet(playerId);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        message: result.message,
        ...professionPayload(playerMarketStore.getOrCreate(playerId), wallet),
      });
      return;
    }
    schedulePersistState();
    res.json({ ok: true, ...professionPayload(result.record, wallet) });
  });

  // Venda direta (NPC), com teto diário de ouro validado no servidor.
  app.post('/api/professions/sell-direct', (req, res) => {
    const { playerId, recipeId, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof recipeId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_sell_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const idem = claimProfessionActionKey(playerId, 'profsell', idempotencyKey);
    if (!idem.ok) {
      res.status(idem.status).json({ ok: false, error: idem.error });
      return;
    }
    const wallet = getOrCreateEconomyWallet(playerId);
    const result = playerMarketStore.sellDirect(playerId, recipeId, wallet);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        message: result.message,
        ...professionPayload(playerMarketStore.getOrCreate(playerId), wallet),
      });
      return;
    }
    recordWalletTx(wallet, {
      kind: 'profession_sell_direct',
      itemId: recipeId,
      itemName: recipeId,
      rarity: 'raro',
      quantity: 1,
      currency: 'coins',
      totalAmount: result.gold,
    });
    schedulePersistState();
    res.json({ ok: true, gold: result.gold, ...professionPayload(result.record, wallet) });
  });

  // Usar item fabricado: consome do estoque do servidor (sem duplicar com
  // anúncio); o cliente aplica o efeito (equipamento/XP) após o ok.
  app.post('/api/professions/use', (req, res) => {
    const { playerId, recipeId, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof recipeId !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_use_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const idem = claimProfessionActionKey(playerId, 'profuse', idempotencyKey);
    if (!idem.ok) {
      res.status(idem.status).json({ ok: false, error: idem.error });
      return;
    }
    const result = playerMarketStore.useCrafted(playerId, recipeId);
    const wallet = getOrCreateEconomyWallet(playerId);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        message: result.message,
        ...professionPayload(playerMarketStore.getOrCreate(playerId), wallet),
      });
      return;
    }
    schedulePersistState();
    res.json({ ok: true, ...professionPayload(result.record, wallet) });
  });

  app.post('/api/professions/sale-notices/ack', (req, res) => {
    const { playerId, noticeIds } = req.body ?? {};
    if (!isValidPlayerId(playerId) || !Array.isArray(noticeIds)) {
      res.status(400).json({ ok: false, error: 'invalid_ack_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const ids = noticeIds.filter((id): id is string => typeof id === 'string').slice(0, 50);
    const record = playerMarketStore.ackSaleNotices(playerId, ids);
    schedulePersistState();
    res.json({ ok: true, saleNotices: record.saleNotices });
  });

  // Anúncios ativos de todos os jogadores (+ os meus, sempre completos).
  app.get('/api/player-market/listings', (req, res) => {
    const playerId = typeof req.query.playerId === 'string' ? req.query.playerId : '';
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const itemId = typeof req.query.itemId === 'string' ? req.query.itemId : '';
    const all = playerMarketStore.activeListings();
    const filtered = itemId ? all.filter((l) => l.itemId === itemId) : all;
    res.json({
      ok: true,
      listings: filtered.slice(0, 100).map((l) => publicListing(l, playerId)),
      myListings: playerMarketStore
        .myActiveListings(playerId)
        .map((l) => publicListing(l, playerId)),
      serverTime: Date.now(),
    });
  });

  app.post('/api/player-market/listings', (req, res) => {
    const { playerId, itemId, quantity, unitPriceCoins, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      typeof itemId !== 'string' ||
      typeof idempotencyKey !== 'string' ||
      idempotencyKey.length < 6 ||
      idempotencyKey.length > 64
    ) {
      res.status(400).json({ ok: false, error: 'invalid_listing_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const result = playerMarketStore.createListing({
      playerId,
      itemId,
      quantity,
      unitPriceCoins,
      idempotencyKey,
    });
    const wallet = getOrCreateEconomyWallet(playerId);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        message: result.message,
        ...professionPayload(playerMarketStore.getOrCreate(playerId), wallet),
      });
      return;
    }
    schedulePersistState();
    res.json({
      ok: true,
      duplicate: result.duplicate,
      listing: publicListing(result.listing, playerId),
      ...professionPayload(result.record, wallet),
    });
  });

  app.post('/api/player-market/buy', (req, res) => {
    const { playerId, listingId, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      typeof listingId !== 'string' ||
      typeof idempotencyKey !== 'string' ||
      idempotencyKey.length < 6 ||
      idempotencyKey.length > 64
    ) {
      res.status(400).json({ ok: false, error: 'invalid_buy_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const buyerWallet = getOrCreateEconomyWallet(playerId);
    const result = playerMarketStore.buyListing({
      buyerId: playerId,
      listingId,
      buyerWallet,
      sellerWalletFor: (sellerId) => getOrCreateEconomyWallet(sellerId),
    });
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        message: result.message,
        ...professionPayload(playerMarketStore.getOrCreate(playerId), buyerWallet),
      });
      return;
    }
    if (!result.duplicate) {
      recordWalletTx(buyerWallet, {
        kind: 'player_market_buy',
        itemId: result.listing.itemId,
        itemName: result.listing.itemName,
        rarity: 'raro',
        quantity: result.listing.quantity,
        currency: 'coins',
        totalAmount: result.listing.totalPriceCoins,
      });
      const sellerWallet = getOrCreateEconomyWallet(result.listing.sellerId);
      recordWalletTx(sellerWallet, {
        kind: 'player_market_sale',
        itemId: result.listing.itemId,
        itemName: result.listing.itemName,
        rarity: 'raro',
        quantity: result.listing.quantity,
        currency: 'coins',
        totalAmount: result.listing.totalPriceCoins,
      });
    }
    schedulePersistState();
    res.json({
      ok: true,
      duplicate: result.duplicate,
      listing: publicListing(result.listing, playerId),
      ...professionPayload(result.buyerRecord, buyerWallet),
    });
  });

  app.post('/api/player-market/cancel', (req, res) => {
    const { playerId, listingId, idempotencyKey } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      typeof listingId !== 'string' ||
      typeof idempotencyKey !== 'string' ||
      idempotencyKey.length < 6 ||
      idempotencyKey.length > 64
    ) {
      res.status(400).json({ ok: false, error: 'invalid_cancel_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const result = playerMarketStore.cancelListing({ playerId, listingId });
    const wallet = getOrCreateEconomyWallet(playerId);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        message: result.message,
        ...professionPayload(playerMarketStore.getOrCreate(playerId), wallet),
      });
      return;
    }
    schedulePersistState();
    res.json({
      ok: true,
      duplicate: result.duplicate,
      listing: publicListing(result.listing, playerId),
      ...professionPayload(result.record, wallet),
    });
  });

  // Authoritative Progression Claims (Heroes, Missions, Achievements, Battle Pass)
  app.post('/api/progression/claim', (req, res) => {
    const { playerId, action, payload, idempotencyKey } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof action !== 'string') {
      res.status(400).json({ ok: false, error: 'invalid_progression_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const idem = claimIdempotencyKey(idempotencyKey);
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const wallet = getOrCreateEconomyWallet(playerId);
    const prog = getOrCreateProgressionRecord(playerId);
    const args = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;

    if (action === 'hero_unlock') {
      const heroId = args.heroId;
      const currency = args.currency;
      if (
        typeof heroId !== 'string' ||
        !VALID_HERO_IDS.has(heroId) ||
        (currency !== 'coins' && currency !== 'crystals')
      ) {
        res.status(400).json({ ok: false, error: 'invalid_hero_unlock_payload' });
        return;
      }
      const typedHeroId = heroId as HeroId;
      if (prog.unlockedHeroes.includes(typedHeroId)) {
        res.json({
          ok: true,
          alreadyUnlocked: true,
          unlockedHeroes: prog.unlockedHeroes,
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      const heroDef = HERO_MAP[typedHeroId];
      if (currency === 'coins' && !heroDef.allowCoinUnlock) {
        res.status(400).json({
          ok: false,
          error: 'hero_crystal_only',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      const cost = currency === 'coins' ? heroDef.unlockCostCoins : heroDef.unlockCostCrystals;
      if ((currency === 'coins' ? wallet.coins : wallet.crystals) < cost) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_funds',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      if (currency === 'coins') wallet.coins -= cost;
      else wallet.crystals -= cost;
      prog.unlockedHeroes.push(typedHeroId);
      res.json({
        ok: true,
        heroId: typedHeroId,
        unlockedHeroes: prog.unlockedHeroes,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'hero_upgrade') {
      const heroId = args.heroId;
      if (typeof heroId !== 'string' || !VALID_HERO_IDS.has(heroId)) {
        res.status(400).json({ ok: false, error: 'invalid_hero_id' });
        return;
      }
      const typedHeroId = heroId as HeroId;
      // Never trust clientUnlockedHeroes to bypass locked hero ownership
      if (!prog.unlockedHeroes.includes(typedHeroId)) {
        res.status(403).json({ ok: false, error: 'hero_locked' });
        return;
      }
      const currLevel = Math.max(
        prog.heroLevels[typedHeroId] ?? 1,
        Math.min(HERO_MAX_LEVEL, Math.max(1, Math.floor(Number(args.currentLevel) || 1)))
      );
      if (currLevel >= HERO_MAX_LEVEL) {
        res.status(400).json({ ok: false, error: 'hero_max_level_reached' });
        return;
      }
      const cost = getHeroUpgradeCost(currLevel);
      if (wallet.coins < cost) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_funds',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      wallet.coins -= cost;
      prog.heroLevels[typedHeroId] = currLevel + 1;
      res.json({
        ok: true,
        heroId: typedHeroId,
        newLevel: prog.heroLevels[typedHeroId],
        goldCost: cost,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'mission_daily') {
      const missionId = args.missionId;
      const missionDef = createDailyMissions().find((m) => m.id === missionId);
      if (!missionDef) {
        res.status(404).json({ ok: false, error: 'daily_mission_not_found' });
        return;
      }
      const today = getServerDateKey();
      const claimedToday = prog.claimedDailyMissions[today] ?? [];
      if (claimedToday.includes(missionDef.id)) {
        res.status(409).json({ ok: false, error: 'mission_already_claimed' });
        return;
      }
      prog.claimedDailyMissions[today] = [...claimedToday, missionDef.id];
      wallet.coins += missionDef.rewardCoins;
      wallet.essences += Math.max(0, missionDef.rewardEssence ?? 0);
      wallet.fragments += Math.max(0, missionDef.rewardFragments ?? 0);
      const beforeDailyM = wallet.crystals;
      wallet.crystals += missionDef.rewardCrystals;
      if (missionDef.rewardCrystals > 0) {
        premiumEconomyController?.recordExternalCrystalEvent({
          playerId,
          type: 'earn',
          origin: 'missao_diaria',
          amount: missionDef.rewardCrystals,
          balanceBefore: beforeDailyM,
          balanceAfter: wallet.crystals,
          status: 'confirmed',
          itemId: missionDef.id,
          itemName: missionDef.title,
        });
      }
      res.json({
        ok: true,
        missionId: missionDef.id,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'mission_weekly') {
      const missionId = args.missionId;
      const missionDef = createWeeklyMissions().find((m) => m.id === missionId);
      if (!missionDef) {
        res.status(404).json({ ok: false, error: 'weekly_mission_not_found' });
        return;
      }
      const weekKey = getIsoWeekKey();
      const claimedWeek = prog.claimedWeeklyMissions[weekKey] ?? [];
      if (claimedWeek.includes(missionDef.id)) {
        res.status(409).json({ ok: false, error: 'mission_already_claimed' });
        return;
      }
      prog.claimedWeeklyMissions[weekKey] = [...claimedWeek, missionDef.id];
      wallet.coins += missionDef.rewardCoins;
      wallet.essences += Math.max(0, missionDef.rewardEssence ?? 0);
      wallet.fragments += Math.max(0, missionDef.rewardFragments ?? 0);
      const beforeWeeklyM = wallet.crystals;
      wallet.crystals += missionDef.rewardCrystals;
      if (missionDef.rewardCrystals > 0) {
        premiumEconomyController?.recordExternalCrystalEvent({
          playerId,
          type: 'earn',
          origin: 'missao_semanal',
          amount: missionDef.rewardCrystals,
          balanceBefore: beforeWeeklyM,
          balanceAfter: wallet.crystals,
          status: 'confirmed',
          itemId: missionDef.id,
          itemName: missionDef.title,
        });
      }
      res.json({
        ok: true,
        missionId: missionDef.id,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'daily_objective_milestone') {
      const milestone = Number(args.milestone) as DailyObjectiveMilestone;
      const date = typeof args.date === 'string' ? args.date : '';
      const points = Math.floor(Number(args.points) || 0);
      // Aceita a data local do jogador a ±1 dia da data do servidor (fuso).
      const serverDayMs = Date.parse(`${getServerDateKey()}T00:00:00Z`);
      const clientDayMs = Date.parse(`${date}T00:00:00Z`);
      const dateOk =
        Number.isFinite(clientDayMs) &&
        Math.abs(clientDayMs - serverDayMs) <= 24 * 60 * 60 * 1000;
      if (
        !DAILY_OBJECTIVE_MILESTONES.includes(milestone) ||
        !dateOk ||
        points < milestone
      ) {
        res.status(400).json({ ok: false, error: 'invalid_daily_objective_payload' });
        return;
      }
      const claimed = prog.claimedDailyObjectiveMilestones[date] ?? [];
      if (claimed.includes(milestone)) {
        res.status(409).json({ ok: false, error: 'daily_objective_already_claimed' });
        return;
      }
      prog.claimedDailyObjectiveMilestones[date] = [...claimed, milestone];
      const reward = dailyObjectiveMilestoneReward(milestone);
      wallet.coins += reward.coins;
      wallet.essences += reward.essence;
      wallet.fragments += reward.fragments;
      const beforeMilestone = wallet.crystals;
      wallet.crystals += reward.crystals;
      if (reward.crystals > 0) {
        premiumEconomyController?.recordExternalCrystalEvent({
          playerId,
          type: 'earn',
          origin: 'objetivo_do_dia',
          amount: reward.crystals,
          balanceBefore: beforeMilestone,
          balanceAfter: wallet.crystals,
          status: 'confirmed',
          itemId: `daily_objective_${milestone}`,
          itemName: `Objetivo do dia ${milestone} pontos`,
        });
      }
      res.json({
        ok: true,
        milestone,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'login_calendar_day') {
      // Calendário de 7 dias "O Despertar do Ovo": prêmio fixo, sem sorte.
      // Conta dias jogados, não consecutivos: faltar nunca zera nem pune;
      // só não dá para resgatar dois dias do calendário no mesmo dia real.
      const day = Math.floor(Number(args.day) || 0);
      const date = typeof args.date === 'string' ? args.date : '';
      const reward = loginCalendarRewardForDay(day);
      const serverDayMs = Date.parse(`${getServerDateKey()}T00:00:00Z`);
      const clientDayMs = Date.parse(`${date}T00:00:00Z`);
      const dateOk =
        Number.isFinite(clientDayMs) &&
        Math.abs(clientDayMs - serverDayMs) <= 24 * 60 * 60 * 1000;
      if (!reward || !dateOk) {
        res.status(400).json({ ok: false, error: 'invalid_login_calendar_payload' });
        return;
      }
      if (day <= prog.loginCalendarClaimedDays) {
        res.status(409).json({ ok: false, error: 'login_calendar_already_claimed' });
        return;
      }
      if (day !== prog.loginCalendarClaimedDays + 1) {
        res.status(409).json({ ok: false, error: 'login_calendar_out_of_order' });
        return;
      }
      if (prog.loginCalendarLastClaimDate === date) {
        res.status(409).json({ ok: false, error: 'login_calendar_already_today' });
        return;
      }
      prog.loginCalendarClaimedDays = day;
      prog.loginCalendarLastClaimDate = date;
      wallet.coins += reward.coins;
      wallet.essences += reward.essence;
      wallet.fragments += reward.fragments;
      const beforeCalendar = wallet.crystals;
      wallet.crystals += reward.crystals;
      if (reward.crystals > 0) {
        premiumEconomyController?.recordExternalCrystalEvent({
          playerId,
          type: 'earn',
          origin: 'calendario_7_dias',
          amount: reward.crystals,
          balanceBefore: beforeCalendar,
          balanceAfter: wallet.crystals,
          status: 'confirmed',
          itemId: `login_calendar_day_${day}`,
          itemName: `Calendário de 7 dias — Dia ${day}: ${reward.title}`,
        });
      }
      // Ampulheta Astral na mochila autoritativa do servidor.
      if (reward.hourglasses > 0) {
        wallet.bag[DRAGON_ACCELERATOR_ITEM_ID] =
          (wallet.bag[DRAGON_ACCELERATOR_ITEM_ID] ?? 0) + reward.hourglasses;
      }
      // Materiais de profissão: no registro autoritativo, se já existe;
      // senão o cliente concede no espelho e ele vira a semente.
      const professionsState =
        Object.keys(reward.materials).length > 0
          ? playerMarketStore.grantMaterials(playerId, reward.materials)
          : null;
      res.json({
        ok: true,
        loginCalendarDay: day,
        loginCalendarReward: reward,
        serverGrantedMaterials: Boolean(professionsState),
        serverGrantedHourglasses: reward.hourglasses > 0,
        professions: professionsState ?? undefined,
        bag: wallet.bag,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'dragon_chest') {
      const now = Date.now();
      const since =
        prog.lastDragonChestClaimAt ?? now - DRAGON_CHEST_WELCOME_MS;
      const elapsedMs = Math.max(0, now - since);
      if (elapsedMs < 60 * 60 * 1000) {
        res.status(409).json({ ok: false, error: 'dragon_chest_not_ready' });
        return;
      }
      const hours = Math.min(DRAGON_CHEST_CAP_MS, elapsedMs) / (60 * 60 * 1000);
      const reward = dragonChestReward(hours, Number(args.accountLevel) || 1);
      prog.lastDragonChestClaimAt = now;
      wallet.coins += reward.coins;
      wallet.essences += reward.essence;
      wallet.fragments += reward.fragments;
      const beforeChest = wallet.crystals;
      wallet.crystals += reward.crystals;
      const chestBonus = grantChestBonusServer(wallet, prog, dragonChestRarity(hours));
      const totalChestCrystals =
        reward.crystals + chestBonus.crystals + chestBonus.duplicateCrystals;
      if (totalChestCrystals > 0) {
        premiumEconomyController?.recordExternalCrystalEvent({
          playerId,
          type: 'earn',
          origin: 'bau_do_dragao',
          amount: totalChestCrystals,
          balanceBefore: beforeChest,
          balanceAfter: wallet.crystals,
          status: 'confirmed',
          itemId: 'dragon_chest',
          itemName: 'Baú do Dragão',
        });
      }
      res.json({
        ok: true,
        chestReward: reward,
        chestBonus,
        skins: prog.skins,
        chestHours: hours,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'achievement') {
      const achievementId = args.achievementId;
      const achDef = ACHIEVEMENTS.find((a) => a.id === achievementId);
      if (!achDef) {
        res.status(404).json({ ok: false, error: 'achievement_not_found' });
        return;
      }
      if (prog.claimedAchievements.includes(achDef.id)) {
        res.status(409).json({ ok: false, error: 'achievement_already_claimed' });
        return;
      }
      prog.claimedAchievements.push(achDef.id);
      wallet.coins += achDef.rewardCoins;
      const beforeAch = wallet.crystals;
      wallet.crystals += achDef.rewardCrystals;
      if (achDef.rewardCrystals > 0) {
        premiumEconomyController?.recordExternalCrystalEvent({
          playerId,
          type: 'earn',
          origin: 'conquista',
          amount: achDef.rewardCrystals,
          balanceBefore: beforeAch,
          balanceAfter: wallet.crystals,
          status: 'confirmed',
          itemId: achDef.id,
          itemName: achDef.title,
        });
      }
      res.json({
        ok: true,
        achievementId: achDef.id,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'five_dragons_mastery') {
      if (prog.fiveDragonsMasteryClaimed) {
        res.status(409).json({ ok: false, error: 'mastery_already_claimed' });
        return;
      }
      prog.fiveDragonsMasteryClaimed = true;
      wallet.coins += 1500;
      wallet.crystals += 100;
      wallet.essences += 120;
      wallet.fragments += 15;
      res.json({
        ok: true,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    // Battle Pass bounded monotonic level sync (prevents jumping directly to max/bonus level)
    const syncClientBpLevel = () => {
      const maxJump = process.env.NODE_ENV === 'production' ? 1 : 2;
      const clientLvl = Math.floor(Number(args.clientBpLevel) || 0);
      if (clientLvl > prog.battlePass.level) {
        prog.battlePass.level = Math.min(
          BATTLE_PASS_MAX_LEVEL,
          Math.min(clientLvl, prog.battlePass.level + maxJump)
        );
      }
      const clientBonus = Math.floor(Number(args.clientBpBonusLevel) || 0);
      const currentBonus = prog.battlePass.bonusLevel ?? 0;
      if (prog.battlePass.level >= BATTLE_PASS_MAX_LEVEL && clientBonus > currentBonus) {
        prog.battlePass.bonusLevel = Math.min(500, Math.min(clientBonus, currentBonus + 10));
      }
    };

    const grantHeroFromBp = (heroId: HeroId, dupCrystals?: number) => {
      if (!prog.unlockedHeroes.includes(heroId)) {
        prog.unlockedHeroes.push(heroId);
      } else if ((dupCrystals ?? 0) > 0) {
        wallet.crystals += dupCrystals ?? 0;
      }
    };

    const grantServerBpReward = (
      reward: (typeof BATTLE_PASS_TIERS)[number]['free'],
      rolledItemsOut: EquipmentItem[],
      capInfo: { used: number; max: number }
    ) => {
      if (reward.kind === 'coins') {
        wallet.coins += reward.amount ?? 0;
      } else if (reward.kind === 'crystals') {
        wallet.crystals += reward.amount ?? 0;
      } else if (reward.kind === 'essence') {
        wallet.essences += reward.amount ?? 0;
      } else if (reward.kind === 'fragments') {
        wallet.fragments += reward.amount ?? 0;
      } else if (reward.kind === 'bag_item' && reward.bagItemId) {
        wallet.bag[reward.bagItemId] = Math.min(
          999,
          (wallet.bag[reward.bagItemId] ?? 0) + (reward.amount ?? 1)
        );
      } else if (reward.kind === 'chest') {
        if (capInfo.used < capInfo.max) {
          rolledItemsOut.push(rollChestEquipment(reward.chestTier ?? 'hunter'));
          capInfo.used += 1;
        } else {
          wallet.coins += 250;
        }
        grantChestBonusServer(wallet, prog, reward.rarity);
      } else if (reward.kind === 'equipment' && reward.equipmentTemplateId) {
        const tpl = EQUIPMENT_TEMPLATE_MAP[reward.equipmentTemplateId];
        if (tpl && capInfo.used < capInfo.max) {
          rolledItemsOut.push(instantiateEquipment(tpl, 1));
          capInfo.used += 1;
        } else {
          wallet.coins += 450;
        }
      } else if (reward.kind === 'hero_unlock' && reward.heroId) {
        grantHeroFromBp(reward.heroId, reward.duplicateCrystals);
      }
      // Cosméticos (skin/emote/título): só visual, concedidos uma vez
      // porque o nível só entra em claimed*Levels uma vez.
      if (
        reward.heroSkinIds?.length ||
        reward.dragonSkinIds?.length ||
        reward.emoteId ||
        (reward.kind === 'title' && reward.unlockTitleId)
      ) {
        prog.skins = normalizeSkinCollection({
          ...prog.skins,
          ownedHeroSkinIds: [
            ...prog.skins.ownedHeroSkinIds,
            ...(reward.heroSkinIds ?? []),
          ],
          ownedDragonSkinIds: [
            ...prog.skins.ownedDragonSkinIds,
            ...(reward.dragonSkinIds ?? []),
          ],
          ownedEmoteIds: reward.emoteId
            ? [...prog.skins.ownedEmoteIds, reward.emoteId]
            : prog.skins.ownedEmoteIds,
          ownedTitleIds:
            reward.kind === 'title' && reward.unlockTitleId
              ? [...prog.skins.ownedTitleIds, reward.unlockTitleId]
              : prog.skins.ownedTitleIds,
        });
      }
      if (reward.kind === 'dragon_unlock') {
        // Segurança: Ovos de Dragão são exclusivos da exploração dos 25 mapas do mundo aberto.
        if (reward.unlockHeroId) {
          grantHeroFromBp(reward.unlockHeroId, reward.duplicateCrystals);
        }
      }
    };

    if (action === 'bp_activate_premium') {
      if (prog.battlePass.isPremium) {
        res.status(409).json({ ok: false, error: 'battle_pass_already_premium' });
        return;
      }
      if (wallet.crystals < BATTLE_PASS_PREMIUM_COST_CRYSTALS) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_funds',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      wallet.crystals -= BATTLE_PASS_PREMIUM_COST_CRYSTALS;
      prog.battlePass.isPremium = true;
      res.json({
        ok: true,
        battlePass: prog.battlePass,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'bp_buy_level') {
      syncClientBpLevel();
      if (prog.battlePass.level >= BATTLE_PASS_MAX_LEVEL) {
        res.status(400).json({ ok: false, error: 'bp_max_level_reached' });
        return;
      }
      if (wallet.crystals < BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS) {
        res.status(400).json({
          ok: false,
          error: 'insufficient_funds',
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      wallet.crystals -= BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS;
      prog.battlePass.level = Math.min(BATTLE_PASS_MAX_LEVEL, prog.battlePass.level + 1);
      if (prog.battlePass.level >= BATTLE_PASS_MAX_LEVEL) prog.battlePass.xp = 0;
      res.json({
        ok: true,
        battlePass: prog.battlePass,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'bp_claim_reward') {
      syncClientBpLevel();
      const level = Math.floor(Number(args.level) || 0);
      const track = args.track === 'premium' ? 'premium' : 'free';
      if (level < 1) {
        res.status(400).json({ ok: false, error: 'invalid_bp_level' });
        return;
      }
      if (level > BATTLE_PASS_MAX_LEVEL) {
        const pending = getPendingBonusChestsCount(prog.battlePass);
        if (prog.battlePass.level < BATTLE_PASS_MAX_LEVEL || pending <= 0) {
          res.status(400).json({ ok: false, error: 'no_pending_bonus_chest' });
          return;
        }
        const nextIdx = (prog.battlePass.claimedBonusLevels ?? 0) + 1;
        const chest = rollEndgameDragonChestReward(nextIdx, prog.skins);
        applyEndgameChestServer(wallet, prog, chest);
        prog.battlePass.claimedBonusLevels = nextIdx;
        res.json({
          ok: true,
          chest,
          skins: prog.skins,
          rolledItems: [],
          unlockedHeroes: prog.unlockedHeroes,
          battlePass: prog.battlePass,
          bag: wallet.bag,
          serverBalances: serializeWalletBalances(wallet),
        });
        return;
      }
      const tier = BATTLE_PASS_TIERS.find((t) => t.level === level);
      if (!tier) {
        res.status(400).json({ ok: false, error: 'invalid_bp_level' });
        return;
      }
      if (prog.battlePass.level < level) {
        res.status(403).json({ ok: false, error: 'bp_level_not_reached' });
        return;
      }
      if (track === 'premium' && !prog.battlePass.isPremium) {
        res.status(403).json({ ok: false, error: 'bp_premium_required' });
        return;
      }
      const claimedArr =
        track === 'free' ? prog.battlePass.claimedFreeLevels : prog.battlePass.claimedPremiumLevels;
      if (claimedArr.includes(level)) {
        res.status(409).json({ ok: false, error: 'bp_reward_already_claimed' });
        return;
      }
      const rolledItems: EquipmentItem[] = [];
      const capInfo = {
        used: Math.max(0, Math.floor(Number(args.currentEquipmentCount) || 0)),
        max: Math.max(20, Math.min(240, Math.floor(Number(args.maxEquipmentSlots) || 120))),
      };
      grantServerBpReward(track === 'free' ? tier.free : tier.premium, rolledItems, capInfo);
      if (track === 'free') {
        prog.battlePass.claimedFreeLevels.push(level);
      } else {
        prog.battlePass.claimedPremiumLevels.push(level);
      }
      res.json({
        ok: true,
        rolledItems,
        unlockedHeroes: prog.unlockedHeroes,
        unlockedTitleId:
          track === 'premium' && tier.premium.unlockTitleId
            ? tier.premium.unlockTitleId
            : undefined,
        battlePass: prog.battlePass,
        skins: prog.skins,
        bag: wallet.bag,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'bp_claim_bonus_chest') {
      syncClientBpLevel();
      const pending = getPendingBonusChestsCount(prog.battlePass);
      if (pending <= 0) {
        res.status(400).json({ ok: false, error: 'no_pending_bonus_chest' });
        return;
      }
      const nextIdx = (prog.battlePass.claimedBonusLevels ?? 0) + 1;
      const chest = rollEndgameDragonChestReward(nextIdx, prog.skins);
      applyEndgameChestServer(wallet, prog, chest);
      prog.battlePass.claimedBonusLevels = nextIdx;
      res.json({
        ok: true,
        chest,
        skins: prog.skins,
        battlePass: prog.battlePass,
        bag: wallet.bag,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    if (action === 'bp_claim_all') {
      syncClientBpLevel();
      const freeSet = new Set(prog.battlePass.claimedFreeLevels);
      const premSet = new Set(prog.battlePass.claimedPremiumLevels);
      const rolledItems: EquipmentItem[] = [];
      const capInfo = {
        used: Math.max(0, Math.floor(Number(args.currentEquipmentCount) || 0)),
        max: Math.max(20, Math.min(240, Math.floor(Number(args.maxEquipmentSlots) || 120))),
      };
      let claimedCount = 0;
      let unlockedTitleId: string | undefined;

      for (const tier of BATTLE_PASS_TIERS) {
        if (tier.level > prog.battlePass.level) break;
        if (!freeSet.has(tier.level)) {
          grantServerBpReward(tier.free, rolledItems, capInfo);
          freeSet.add(tier.level);
          claimedCount += 1;
        }
        if (prog.battlePass.isPremium && !premSet.has(tier.level)) {
          grantServerBpReward(tier.premium, rolledItems, capInfo);
          if (tier.premium.unlockTitleId) {
            unlockedTitleId = tier.premium.unlockTitleId;
          }
          premSet.add(tier.level);
          claimedCount += 1;
        }
      }

      const pendingBonus = getPendingBonusChestsCount(prog.battlePass);
      const bonusChests: ReturnType<typeof rollEndgameDragonChestReward>[] = [];
      let nextBonusIdx = prog.battlePass.claimedBonusLevels ?? 0;
      for (let i = 0; i < pendingBonus; i++) {
        nextBonusIdx += 1;
        const chest = rollEndgameDragonChestReward(nextBonusIdx, prog.skins);
        applyEndgameChestServer(wallet, prog, chest);
        bonusChests.push(chest);
        claimedCount += 1;
      }

      if (claimedCount === 0) {
        res.status(400).json({ ok: false, error: 'no_pending_rewards' });
        return;
      }

      prog.battlePass.claimedFreeLevels = Array.from(freeSet).sort((a, b) => a - b);
      prog.battlePass.claimedPremiumLevels = Array.from(premSet).sort((a, b) => a - b);
      prog.battlePass.claimedBonusLevels = nextBonusIdx;

      res.json({
        ok: true,
        claimedCount,
        rolledItems,
        bonusChests,
        unlockedHeroes: prog.unlockedHeroes,
        unlockedTitleId,
        battlePass: prog.battlePass,
        skins: prog.skins,
        bag: wallet.bag,
        serverBalances: serializeWalletBalances(wallet),
      });
      return;
    }

    res.status(400).json({ ok: false, error: 'unsupported_progression_action' });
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
    if (!requireAccountSession(req, res, playerId)) return;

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

  // Authoritative Match Rewards & Drop Settlement (keeps wallet, bag, incubation & dragon XP aligned)
  app.post('/api/combat/record-match', (req, res) => {
    const {
      playerId,
      victory,
      bossDefeated,
      kills,
      durationPlayedSec,
      rewards,
      lootDrops,
      overflowEquipmentCoins,
      activeDragonId,
      incubatingEggIds,
      isCampaignStageCompletion,
      idempotencyKey,
    } = req.body ?? {};

    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const matchWallet = getOrCreateEconomyWallet(playerId);
    // Partida real leva tempo: recompensa a cada <15s e farm de API (C3).
    if (Date.now() - lastWalletTxAt(matchWallet, 'match_reward') < 15000) {
      res.status(429).json({ ok: false, error: 'match_reward_too_fast', serverBalances: serializeWalletBalances(matchWallet) });
      return;
    }
    const idem = claimIdempotencyKey(
      typeof idempotencyKey === 'string' ? `${playerId}:match:${idempotencyKey}` : idempotencyKey
    );
    if (!idem.ok) {
      res.status(idem.error === 'duplicate_transaction' ? 409 : 400).json({
        ok: false,
        error: idem.error,
      });
      return;
    }

    const safeKills = Math.max(0, Math.min(2500, Math.floor(Number(kills) || 0)));
    const safeDuration = Math.max(1, Math.min(3600, Math.floor(Number(durationPlayedSec) || 1)));
    const won = Boolean(victory);
    const boss = Boolean(bossDefeated);
    const r = (rewards && typeof rewards === 'object' ? rewards : {}) as Record<string, unknown>;

    const wallet = getOrCreateEconomyWallet(playerId);

    // Server-bounded reward caps proportional to kills, duration, victory & boss defeat
    const maxCoinsCap = 120 + safeKills * 12 + Math.round(safeDuration * 1.5) + (won ? 450 : 80) + (boss ? 350 : 0);
    const maxCrystalsCap = 2 + (won ? 18 : 4) + (boss ? 16 : 0) + Math.floor(safeKills / 40);
    const maxEssenceCap = 30 + Math.floor(safeKills * 0.8) + (won ? 60 : 15) + (boss ? 50 : 0);
    const maxFragmentsCap = 4 + (won ? 4 : 1) + (boss ? 4 : 0);

    const safeOverflowCoins = Math.max(0, Math.min(850, Math.floor(Number(overflowEquipmentCoins) || 0)));

    // When a campaign stage already completed via /api/campaign/stage/complete, only grant overflow/combat drops
    // Teto diario de recompensa de partida por conta (C3): trunca, nao pune.
    const dailyMatchCoinsLeft = Math.max(0, 80000 - sumWalletTxLast24h(wallet, 'match_reward'));
    const coinsToGrant = Math.min(
      dailyMatchCoinsLeft,
      isCampaignStageCompletion
        ? safeOverflowCoins
        : Math.max(0, Math.min(maxCoinsCap, Math.floor(Number(r.coins) || 0))) + safeOverflowCoins
    );
    const crystalsToGrant = isCampaignStageCompletion
      ? 0
      : Math.max(0, Math.min(maxCrystalsCap, Math.floor(Number(r.crystals) || 0)));
    let essenceToGrant = isCampaignStageCompletion
      ? 0
      : Math.max(0, Math.min(maxEssenceCap, Math.floor(Number(r.elementalEssence) || 0)));
    // Mesmo fallback do cliente (storage.ts): sem ele o fragmento aparecia e sumia no snapshot
    const fragmentFallback = 1 + (won ? 1 : 0) + (boss ? 1 : 0) + (safeKills >= 40 ? 1 : 0);
    let fragmentsToGrant = isCampaignStageCompletion
      ? 0
      : Math.max(
          0,
          Math.min(
            maxFragmentsCap,
            Math.floor(Number(r.ancestralFragments ?? fragmentFallback) || 0)
          )
        );

    // Standard per-match combat crafting material drops (matches storage.ts math)
    const oreDrop = Math.max(1, Math.min(5, Math.floor(safeKills / 12) + 1));
    const leatherDrop = Math.max(1, Math.min(4, Math.floor(safeKills / 16) + (won ? 1 : 0)));
    wallet.bag['mat_dark_ore'] = Math.min(999, (wallet.bag['mat_dark_ore'] ?? 0) + oreDrop);
    wallet.bag['mat_monster_leather'] = Math.min(999, (wallet.bag['mat_monster_leather'] ?? 0) + leatherDrop);
    if (won || safeKills >= 25) {
      wallet.bag['mat_magic_crystal'] = Math.min(999, (wallet.bag['mat_magic_crystal'] ?? 0) + 1);
    }
    if (boss) {
      wallet.bag['mat_boss_core'] = Math.min(999, (wallet.bag['mat_boss_core'] ?? 0) + 1);
    }

    if (Array.isArray(lootDrops)) {
      let extraDropsProcessed = 0;
      for (const rawDrop of lootDrops) {
        if (extraDropsProcessed >= 24) break;
        if (!rawDrop || typeof rawDrop !== 'object') continue;
        const drop = rawDrop as Record<string, unknown>;
        const qty = Math.max(1, Math.min(12, Math.floor(Number(drop.quantity) || 1)));
        if (drop.kind === 'bag' && typeof drop.itemId === 'string' && drop.itemId in MARKET_CATALOG_MAP) {
          wallet.bag[drop.itemId] = Math.min(999, (wallet.bag[drop.itemId] ?? 0) + qty);
          extraDropsProcessed += 1;
        } else if (drop.kind === 'fragment') {
          fragmentsToGrant += Math.min(4, qty);
          extraDropsProcessed += 1;
        } else if (drop.kind === 'essence') {
          essenceToGrant += Math.min(35, qty);
          extraDropsProcessed += 1;
        }
      }
    }

    wallet.coins += coinsToGrant;
    const beforeCombatCrystals = wallet.crystals;
    wallet.crystals += crystalsToGrant;
    if (crystalsToGrant > 0) {
      premiumEconomyController?.recordExternalCrystalEvent({
        playerId,
        type: 'earn',
        origin: 'combate',
        amount: crystalsToGrant,
        balanceBefore: beforeCombatCrystals,
        balanceAfter: wallet.crystals,
        status: 'confirmed',
        itemId: won ? 'match_victory' : 'match_run',
        itemName: won ? `Vitória em Caçada (${safeKills} abates)` : `Expedição (${safeKills} abates)`,
      });
    }
    wallet.essences += essenceToGrant;
    wallet.fragments += fragmentsToGrant;

    // Sync incubating egg progress delta cleanly on the server
    const incGain = Math.max(0, Math.min(MAX_DELTA_BY_SOURCE.match, Math.round(Number(r.incubationGain) || 0)));
    if (incGain > 0 && Array.isArray(incubatingEggIds)) {
      const incLedger = getOrCreateIncubationLedger(playerId);
      const now = Date.now();
      for (const rawEggId of incubatingEggIds.slice(0, 2)) {
        if (!isValidDragonId(rawEggId)) continue;
        const prevInc = incLedger.get(rawEggId);
        if (prevInc?.status === 'hatched') continue;
        const reqVal = DRAGON_INCUBATION_REQUIRED[rawEggId];
        const nextProg = Math.min(reqVal, (prevInc?.incubationProgress ?? 0) + incGain);
        incLedger.set(rawEggId, {
          eggId: rawEggId,
          status: 'found',
          incubationProgress: nextProg,
          incubationRequired: reqVal,
          isIncubating: true,
          ownerPlayerId: playerId,
          updatedAt: now,
          signature: computeIncubationSignature(playerId, rawEggId, nextProg, now),
        });
      }
    }

    // Sync active companion dragon XP gained from match
    const drgXpGain = Math.max(0, Math.min(900, Math.round(Number(r.dragonXp) || 0)));
    if (drgXpGain > 0 && isValidDragonId(activeDragonId)) {
      const drgLedger = getOrCreateDragonLedger(playerId);
      const prevDrg = drgLedger.get(activeDragonId);
      if (prevDrg?.unlocked) {
        const now = Date.now();
        const { dragon } = grantDragonXp(
          {
            dragonId: activeDragonId,
            unlocked: true,
            level: prevDrg.level,
            xp: prevDrg.xp,
            totalKillsAssisted: 0,
            hatchedAt: prevDrg.hatchedAt,
            training: prevDrg.training,
          },
          drgXpGain
        );
        drgLedger.set(activeDragonId, {
          ...prevDrg,
          level: dragon.level,
          xp: dragon.xp,
          evolutionStage: resolveDragonEvolutionStage(dragon.level),
          updatedAt: now,
          signature: computeDragonSignature(playerId, activeDragonId, dragon.level, 'match_xp', now),
        });
      }
    }

    const tx = recordWalletTx(wallet, {
      kind: 'match_reward',
      itemId: won ? 'match_victory' : 'match_run',
      itemName: won ? `Vitória em Caçada (${safeKills} abates)` : `Expedição (${safeKills} abates)`,
      rarity: boss ? 'epico' : won ? 'raro' : 'comum',
      quantity: 1,
      currency: 'coins',
      totalAmount: coinsToGrant,
    });

    res.json({
      ok: true,
      txId: tx.txId,
      signature: tx.signature,
      serverBalances: serializeWalletBalances(wallet),
      bag: wallet.bag,
      unlockedRecipes: Array.from(wallet.unlockedRecipes),
    });
  });

  // =========================================================================
  // DARKORIA NARRATIVE CAMPAIGN API (7 Chapters, 28 Stages — zero Firebase)
  // =========================================================================
  app.get('/api/campaign/state/:playerId', (req, res) => {
    const playerId = req.params.playerId;
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const narrative = getOrCreateCampaignLedger(playerId);
    res.json({
      ok: true,
      playerId,
      narrative,
    });
  });

  app.post('/api/campaign/hydrate', (req, res) => {
    const { playerId, narrative } = req.body ?? {};
    if (!isValidPlayerId(playerId) || !narrative || typeof narrative !== 'object') {
      res.status(400).json({ ok: false, error: 'invalid_hydrate_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const current = getOrCreateCampaignLedger(playerId);
    const rawCompleted =
      narrative.completedStages && typeof narrative.completedStages === 'object'
        ? (narrative.completedStages as Record<string, unknown>)
        : {};

    // Merge sequentially valid stage records monotonically without erasing server clears
    const mergedCompleted = { ...current.completedStages };
    for (let i = 0; i < CAMPAIGN_STAGE_ORDER.length; i += 1) {
      const stageId = CAMPAIGN_STAGE_ORDER[i];
      const prevCleared = i === 0 || Boolean(mergedCompleted[CAMPAIGN_STAGE_ORDER[i - 1]]);
      if (!prevCleared) break;
      const incoming = rawCompleted[stageId] as Record<string, unknown> | undefined;
      if (incoming && typeof incoming === 'object' && !mergedCompleted[stageId]) {
        const diffs = Array.isArray(incoming.completedDifficulties)
          ? incoming.completedDifficulties.filter(
              (d: unknown): d is CampaignDifficulty => typeof d === 'string' && d in CAMPAIGN_DIFFICULTY_MAP
            )
          : (['normal'] as CampaignDifficulty[]);
        mergedCompleted[stageId] = {
          stageId,
          completedDifficulties: diffs.length > 0 ? Array.from(new Set(diffs)) : ['normal'],
          firstClearedAt: Math.max(0, Number(incoming.firstClearedAt) || Date.now()),
          lastClearedAt: Math.max(0, Number(incoming.lastClearedAt) || Date.now()),
          clearCount: Math.max(1, Math.floor(Number(incoming.clearCount) || 1)),
          bestTimeSec: Math.max(1, Math.round(Number(incoming.bestTimeSec) || 60)),
          sideQuestCompleted: Boolean(incoming.sideQuestCompleted),
        };
      }
    }

    const claimedChapterRewards = Array.from(
      new Set([
        ...current.claimedChapterRewards,
        ...(Array.isArray(narrative.claimedChapterRewards)
          ? narrative.claimedChapterRewards.filter(
              (c: unknown): c is CampaignChapterId =>
                typeof c === 'string' &&
                c in CAMPAIGN_CHAPTER_MAP &&
                CAMPAIGN_CHAPTER_MAP[c as CampaignChapterId].stages.every((s) =>
                  Boolean(mergedCompleted[s.id])
                )
            )
          : []),
      ])
    );

    const serverDragonLedger = accountDragonLedger.get(playerId);
    const fiveDragonsAwakened = Boolean(
      serverDragonLedger && VALID_DRAGON_IDS.every((id) => serverDragonLedger.get(id)?.unlocked)
    );
    const azrakDefeated = current.azrakDefeated || Boolean(mergedCompleted['cap7_s4']);
    const nightmareUnlocked = current.nightmareUnlocked || azrakDefeated || fiveDragonsAwakened;
    const preEval = evaluateSeason2Unlock({
      ...current,
      completedStages: mergedCompleted,
      azrakDefeated,
      nightmareUnlocked,
    });
    const season2Unlocked = preEval.unlocked;
    const season1CompletedAt = season2Unlocked
      ? current.season1CompletedAt ?? mergedCompleted['cap7_s4']?.firstClearedAt ?? Date.now()
      : null;
    const updated: NarrativeCampaignState = {
      ...current,
      completedStages: mergedCompleted,
      claimedChapterRewards,
      azrakDefeated,
      nightmareUnlocked,
      season1CompletedAt,
      season2Unlocked,
      lastSyncedAt: Date.now(),
    };
    accountCampaignLedger.set(playerId, updated);
    res.json({ ok: true, narrative: updated, season2Access: evaluateSeason2Unlock(updated) });
  });

  app.post('/api/campaign/stage/start', (req, res) => {
    const { playerId, stageId, difficulty, fiveDragonsAwakened } = req.body ?? {};
    if (!isValidPlayerId(playerId) || typeof stageId !== 'string' || !(stageId in CAMPAIGN_STAGE_MAP)) {
      res.status(400).json({ ok: false, error: 'invalid_stage_start_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const safeDiff: CampaignDifficulty =
      typeof difficulty === 'string' && difficulty in CAMPAIGN_DIFFICULTY_MAP
        ? (difficulty as CampaignDifficulty)
        : 'normal';

    const state = getOrCreateCampaignLedger(playerId);
    const serverDragonLedger = accountDragonLedger.get(playerId);
    const allowFinalChallenge = Boolean(
      serverDragonLedger && VALID_DRAGON_IDS.every((id) => serverDragonLedger.get(id)?.unlocked)
    );
    if (allowFinalChallenge && !state.nightmareUnlocked) {
      state.nightmareUnlocked = true;
    }
    if (!isStageUnlocked(state, stageId, allowFinalChallenge)) {
      res.status(403).json({ ok: false, error: 'stage_locked' });
      return;
    }
    if (safeDiff === 'pesadelo' && !state.nightmareUnlocked) {
      res.status(403).json({ ok: false, error: 'nightmare_locked' });
      return;
    }

    if (activeCampaignSessions.size > 4000) {
      const oldestKey = activeCampaignSessions.keys().next().value;
      if (oldestKey) activeCampaignSessions.delete(oldestKey);
    }

    const stageSessionId = `camp_${crypto.randomBytes(12).toString('hex')}`;
    const now = Date.now();
    activeCampaignSessions.set(stageSessionId, {
      stageSessionId,
      playerId,
      stageId,
      difficulty: safeDiff,
      startedAt: now,
      completed: false,
    });

    const authToken = signToken({
      playerId,
      sessionId: stageSessionId,
      exp: now + 1000 * 60 * 60 * 2,
    });

    res.json({
      ok: true,
      stageSessionId,
      authToken,
      stageId,
      difficulty: safeDiff,
      isFirstClear: !state.completedStages[stageId],
      serverTime: now,
    });
  });

  app.post('/api/campaign/stage/complete', (req, res) => {
    const tokenData = verifyBearerToken(req.headers.authorization);
    if (!tokenData) {
      res.status(401).json({ ok: false, verified: false, error: 'unauthorized' });
      return;
    }

    const {
      stageSessionId,
      playerId,
      stageId,
      durationSec,
      objectiveCompleted,
      sideQuestCompleted,
    } = req.body ?? {};

    if (
      typeof stageSessionId !== 'string' ||
      !isValidPlayerId(playerId) ||
      typeof stageId !== 'string' ||
      !(stageId in CAMPAIGN_STAGE_MAP)
    ) {
      res.status(400).json({ ok: false, verified: false, error: 'invalid_stage_complete_payload' });
      return;
    }

    if (tokenData.playerId !== playerId || tokenData.sessionId !== stageSessionId) {
      res.status(403).json({ ok: false, verified: false, error: 'account_ownership_mismatch' });
      return;
    }

    const session = activeCampaignSessions.get(stageSessionId);
    if (!session || session.playerId !== playerId || session.stageId !== stageId) {
      res.status(404).json({ ok: false, verified: false, error: 'campaign_session_not_found' });
      return;
    }

    if (session.completed) {
      res.status(409).json({ ok: false, verified: false, error: 'campaign_session_already_completed' });
      return;
    }

    if (!objectiveCompleted) {
      res.status(400).json({ ok: false, verified: false, error: 'primary_objective_incomplete' });
      return;
    }

    const safeDuration = Number(durationSec);
    if (!Number.isFinite(safeDuration) || safeDuration < 10 || safeDuration > 3600) {
      res.status(400).json({ ok: false, verified: false, error: 'duration_below_anticheat_threshold' });
      return;
    }

    session.completed = true;
    const state = getOrCreateCampaignLedger(playerId);
    const stageDef = CAMPAIGN_STAGE_MAP[stageId];
    const diffCfg = CAMPAIGN_DIFFICULTY_MAP[session.difficulty];
    const prevRec = state.completedStages[stageId];
    const isFirstClear = !prevRec;
    const baseBundle = isFirstClear ? stageDef.firstClearRewards : stageDef.replayRewards;
    const mult = diffCfg.rewardMult;
    const sideBonusMult = sideQuestCompleted ? 1.15 : 1.0;

    const grantedCoins = Math.round(baseBundle.coins * mult * sideBonusMult);
    const grantedCrystals = Math.round(baseBundle.crystals * (isFirstClear ? 1 + (mult - 1) * 0.5 : mult));
    const grantedEssence = Math.round(baseBundle.elementalEssence * mult);
    const grantedFragments = Math.max(1, Math.round(baseBundle.ancestralFragments * mult));

    const wallet = getOrCreateEconomyWallet(playerId);
    wallet.coins += grantedCoins;
    const beforeCampCrystals = wallet.crystals;
    wallet.crystals += grantedCrystals;
    if (grantedCrystals > 0) {
      premiumEconomyController?.recordExternalCrystalEvent({
        playerId,
        type: 'earn',
        origin: 'campanha',
        amount: grantedCrystals,
        balanceBefore: beforeCampCrystals,
        balanceAfter: wallet.crystals,
        status: 'confirmed',
        itemId: stageId,
        itemName: `${stageDef.name}`,
      });
    }
    wallet.essences += grantedEssence;
    wallet.fragments += grantedFragments;
    for (const mat of baseBundle.materials) {
      wallet.bag[mat.itemId] = Math.min(999, (wallet.bag[mat.itemId] ?? 0) + mat.qty);
    }

    let unlockedDragonEggId: DragonId | null = null;
    if (isFirstClear && stageDef.firstClearRewards.dragonEggId) {
      const eggId = stageDef.firstClearRewards.dragonEggId;
      const eggLedger = getOrCreateAccountLedger(playerId);
      if (!eggLedger.has(eggId)) {
        const regionId = findRegionForDragonId(eggId);
        const now = Date.now();
        eggLedger.set(eggId, {
          eggId,
          regionId,
          ownerPlayerId: playerId,
          discoveredAt: now,
          signature: computeOwnershipSignature(playerId, eggId, regionId, now),
        });
        unlockedDragonEggId = eggId;
      }
    }

    const now = Date.now();
    const diffs = new Set<CampaignDifficulty>(prevRec?.completedDifficulties ?? []);
    diffs.add(session.difficulty);
    state.completedStages[stageId] = {
      stageId,
      completedDifficulties: Array.from(diffs),
      firstClearedAt: prevRec?.firstClearedAt ?? now,
      lastClearedAt: now,
      clearCount: (prevRec?.clearCount ?? 0) + 1,
      bestTimeSec: prevRec ? Math.min(prevRec.bestTimeSec, Math.round(safeDuration)) : Math.round(safeDuration),
      sideQuestCompleted: Boolean(prevRec?.sideQuestCompleted || sideQuestCompleted),
    };

    const newlyUnlockedNightmare = !state.nightmareUnlocked && stageId === 'cap7_s4';
    if (stageId === 'cap7_s4') {
      state.azrakDefeated = true;
      state.nightmareUnlocked = true;
    }
    const prevSeason2Unlocked = Boolean(state.season2Unlocked);
    const s2Eval = evaluateSeason2Unlock(state);
    const newlyUnlockedSeason2 = !prevSeason2Unlocked && s2Eval.unlocked;
    if (s2Eval.unlocked) {
      state.season2Unlocked = true;
      if (!state.season1CompletedAt) {
        state.season1CompletedAt = now;
      }
    }
    state.lastSyncedAt = now;

    const currentIdx = CAMPAIGN_STAGE_ORDER.indexOf(stageId);
    const unlockedNextStageId =
      currentIdx >= 0 && currentIdx + 1 < CAMPAIGN_STAGE_ORDER.length
        ? CAMPAIGN_STAGE_ORDER[currentIdx + 1]
        : null;

    if (unlockedNextStageId) {
      state.selectedStageId = unlockedNextStageId;
      state.selectedChapterId = CAMPAIGN_STAGE_MAP[unlockedNextStageId].chapterId;
    }

    const completionSignature = crypto
      .createHmac('sha256', SESSION_SIGNING_SECRET)
      .update(`camp:${playerId}:${stageId}:${session.difficulty}:${now}`)
      .digest('hex')
      .slice(0, 24);

    res.json({
      ok: true,
      verified: true,
      isFirstClear,
      completionSignature,
      rewardsGranted: {
        coins: grantedCoins,
        crystals: grantedCrystals,
        accountXp: Math.round(baseBundle.accountXp * mult),
        heroXp: Math.round(baseBundle.heroXp * mult),
        elementalEssence: grantedEssence,
        ancestralFragments: grantedFragments,
        materials: baseBundle.materials,
      },
      unlockedDragonEggId,
      unlockedNightmare: newlyUnlockedNightmare,
      unlockedSeason2: newlyUnlockedSeason2,
      unlockedNextStageId,
      narrative: state,
      serverBalances: serializeWalletBalances(wallet),
      bag: wallet.bag,
      unlockedRecipes: Array.from(wallet.unlockedRecipes),
    });
  });

  // Authoritative Season 2 sequential access check & entry gate
  app.get('/api/season2/access/:playerId', async (req, res) => {
    const playerId = req.params.playerId;
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const state = getOrCreateCampaignLedger(playerId);
    const access = evaluateSeason2Unlock(state);
    // Dono/admin verificado no servidor pode testar sem concluir a T1.
    const adminTestAccess = !access.unlocked && (await adminController.isAdminRequest(req));
    res.json({
      ok: true,
      playerId,
      allowed: access.unlocked || adminTestAccess,
      unlocked: access.unlocked,
      adminTestAccess,
      access,
      message: adminTestAccess
        ? 'Acesso de teste liberado para administrador.'
        : access.message,
    });
  });

  app.post('/api/season2/enter', async (req, res) => {
    const { playerId, territoryNumber } = req.body ?? {};
    if (!isValidPlayerId(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;
    const state = getOrCreateCampaignLedger(playerId);
    const access = evaluateSeason2Unlock(state);
    const adminTestAccess = !access.unlocked && (await adminController.isAdminRequest(req));
    if (!access.unlocked && !adminTestAccess) {
      res.status(403).json({
        ok: false,
        allowed: false,
        unlocked: false,
        error: 'season1_incomplete',
        message: SEASON2_LOCK_MESSAGE,
        access,
      });
      return;
    }
    const num = Number(territoryNumber);
    const safeTerritory = Number.isInteger(num) && num >= 1 && num <= 16 ? num : 6;
    res.json({
      ok: true,
      allowed: true,
      unlocked: access.unlocked,
      adminTestAccess,
      territoryNumber: safeTerritory,
      access,
    });
  });

  app.post('/api/campaign/chapter/claim', (req, res) => {
    const { playerId, chapterId } = req.body ?? {};
    if (
      !isValidPlayerId(playerId) ||
      typeof chapterId !== 'string' ||
      !(chapterId in CAMPAIGN_CHAPTER_MAP)
    ) {
      res.status(400).json({ ok: false, error: 'invalid_chapter_claim_payload' });
      return;
    }
    if (!requireAccountSession(req, res, playerId)) return;

    const chId = chapterId as CampaignChapterId;
    const state = getOrCreateCampaignLedger(playerId);
    if (!isChapterCompleted(state, chId)) {
      res.status(400).json({ ok: false, error: 'chapter_not_completed' });
      return;
    }
    if (state.claimedChapterRewards.includes(chId)) {
      res.status(409).json({ ok: false, error: 'chapter_reward_already_claimed' });
      return;
    }

    const chapterDef = CAMPAIGN_CHAPTER_MAP[chId];
    const wallet = getOrCreateEconomyWallet(playerId);
    wallet.coins += chapterDef.milestoneReward.coins;
    const beforeChCrystals = wallet.crystals;
    wallet.crystals += chapterDef.milestoneReward.crystals;
    if (chapterDef.milestoneReward.crystals > 0) {
      premiumEconomyController?.recordExternalCrystalEvent({
        playerId,
        type: 'earn',
        origin: 'campanha',
        amount: chapterDef.milestoneReward.crystals,
        balanceBefore: beforeChCrystals,
        balanceAfter: wallet.crystals,
        status: 'confirmed',
        itemId: chId,
        itemName: chapterDef.milestoneReward.label,
      });
    }
    wallet.essences += chapterDef.milestoneReward.elementalEssence;
    wallet.fragments += chapterDef.milestoneReward.ancestralFragments;

    state.claimedChapterRewards.push(chId);
    state.lastSyncedAt = Date.now();

    res.json({
      ok: true,
      chapterId: chId,
      milestoneReward: chapterDef.milestoneReward,
      narrative: state,
      serverBalances: serializeWalletBalances(wallet),
      bag: wallet.bag,
      unlockedRecipes: Array.from(wallet.unlockedRecipes),
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: 'endpoint_unavailable',
      message: 'API route not found',
    });
  });

  // Mount Vite middleware in development, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  let viteServer: { close: () => Promise<void> } | null = null;
  let viteReadyPromise: Promise<express.RequestHandler | null> | null = null;
  if (!isProd) {
    let viteMiddleware: express.RequestHandler | null = null;
    let viteInitError: unknown = null;
    const disableHmr = process.env.DISABLE_HMR === 'true' || Boolean(process.env.NG_ALLOWED_HOSTS);

    viteReadyPromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: disableHmr
            ? {
                middlewareMode: true,
                hmr: false,
                ws: false,
              }
            : {
                middlewareMode: true,
                hmr: { server: httpServer },
              },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteServer = vite;
        const handler: express.RequestHandler = (req, res, next) => {
          vite.middlewares(req, res, next);
        };
        viteMiddleware = handler;
        return handler;
      })
      .catch((err) => {
        viteInitError = err;
        console.error('[server] Failed to initialize Vite middleware:', err);
        return null;
      });

    app.use((req, res, next) => {
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
        return;
      }
      if (!viteReadyPromise) {
        next();
        return;
      }
      void viteReadyPromise.then((handler) => {
        if (handler) {
          handler(req, res, next);
          return;
        }
        if (!res.headersSent) {
          res.status(500).json({
            ok: false,
            error: 'vite_init_failed',
            message: viteInitError instanceof Error ? viteInitError.message : 'Failed to start Vite dev middleware',
          });
        }
      });
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('.webmanifest')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      const reqPath = req.path || '/';
      if (
        reqPath.startsWith('/api/') ||
        reqPath.startsWith('/assets/') ||
        reqPath.startsWith('/models/') ||
        /\.[a-z0-9]{1,8}$/i.test(reqPath)
      ) {
        res.status(404).type('text/plain').send('Asset not found');
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  let shuttingDown = false;
  const gracefulShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] Received ${signal}, shutting down cleanly...`);
    flushPersistStateSync();
    await flushAuthoritativeStateSave();
    try {
      realtimeServer.close();
    } catch {
      // Ignore WebSocket shutdown errors
    }
    try {
      if (!viteServer && viteReadyPromise) {
        await viteReadyPromise;
      }
      if (viteServer) {
        await viteServer.close();
      }
    } catch {
      // Ignore Vite shutdown errors
    }
    await closeDatabasePool().catch(() => undefined);
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.once('SIGTERM', () => {
    void gracefulShutdown('SIGTERM');
  });
  process.once('SIGINT', () => {
    void gracefulShutdown('SIGINT');
  });

  httpServer.on('error', (err) => {
    console.error('[server] HTTP server error:', err);
    process.exit(1);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Darkoria full-stack & WebSocket multiplayer server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[server] Failed to start Darkoria server:', err);
  process.exit(1);
});
