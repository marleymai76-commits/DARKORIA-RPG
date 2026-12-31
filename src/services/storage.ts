import { getProfileLegacyBonus } from '../data/accountLegacy';
import {
  BATTLE_PASS_TIERS,
  createDefaultBattlePassState,
  grantBattlePassXp,
  normalizeBattlePassState,
} from '../data/battlePass';
import {
  CAMPAIGN_STAGE_MAP,
  createDefaultNarrativeCampaignState,
  normalizeNarrativeCampaignState,
} from '../data/campaign';
import {
  createDefaultDragonState,
  createDefaultEggState,
  createDefaultIncubationMissions,
  createInitialJournalEntries,
  DRAGON_EGG_MAP,
  getDragonHeroSynergy,
  getDragonXpForLevel,
  MAX_DRAGON_LEVEL,
  normalizeDragonTraining,
} from '../data/dragons';
import {
  createDailyMissions,
  createStarterInventory,
  EQUIPMENT_SLOT_ORDER,
  EQUIPMENT_TEMPLATE_MAP,
  getEquipmentEffectiveBonuses,
  instantiateEquipment,
  MAX_EQUIPMENT_LEVEL,
} from '../data/equipment';
import {
  createDefaultExplorationJournalState,
  normalizeExplorationJournalState,
} from '../data/explorationJournal';
import {
  advanceDailyObjective,
  createDefaultDailyObjectiveState,
  normalizeDailyObjectiveState,
  normalizePortalCooldowns,
} from '../data/strategyPhaseOne';
import { getHeroEffectiveStats, grantHeroXp, HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import {
  clampWorldCoords,
  getDefaultDiscoveredMaps,
  getDefaultUnlockedZaaps,
  getDefaultWorldCoords,
  getWorldCoordsKey,
  WORLD_MAP_BY_COORDS,
} from '../data/worldMap';
import {
  createDefaultSeason2PlayerState,
  getSeason2TileById,
  getSeason2TileByNumber,
} from '../data/season2World';
import {
  evaluateSeason2Unlock,
  SEASON2_UNLOCK_NOTIFICATION_BODY,
  SEASON2_UNLOCK_NOTIFICATION_TITLE,
} from '../data/season2Progression';
import {
  ALL_SIDE_QUEST_IDS,
  computePermanentExplorationBuffs,
  createDefaultPermanentBuffs,
  createDefaultSideQuests,
  WORLD_SIDE_QUEST_CHAINS,
} from '../data/worldQuestsAndEvents';
import {
  createEmptySkillTrees,
  createWeeklyMissions,
  getHeroSkillTreeBonuses,
  getIsoWeekKey,
  HERO_SKILL_TREES,
  TITLE_MAP,
} from '../data/progression';
import {
  BASE_LOADOUT_PRESETS,
  createDefaultPremiumPlayerState,
  getMaxEquipmentSlotsFromTier,
  MAX_LOADOUT_PRESETS,
  MAX_STORAGE_EXPANSION_TIER,
} from '../data/premiumEconomy';
import {
  createDefaultSkinCollection,
  normalizeSkinCollection,
} from '../data/skins';
import {
  createDefaultProfessionState,
  normalizeProfessionState,
  grantDragonEssence,
  DRAGON_ESSENCE_MAP,
} from '../data/professions';
import { VALID_DRAGON_IDS } from '../multiplayer/colyseusProtocol';
import {
  BuybackEntry,
  CampaignRegionId,
  CampaignState,
  CompanionDragonState,
  DailyMission,
  DragonId,
  DragonPersistenceStatus,
  EconomyState,
  EggProgressState,
  EggStatus,
  EquipmentEnchantment,
  EquipmentItem,
  EquipmentSlot,
  EquippedLoadout,
  HeroId,
  HeroLoadoutPassives,
  HeroStats,
  IncubationMission,
  JournalEntry,
  MarketTransaction,
  MatchResult,
  NarrativeCampaignState,
  PlayerProfile,
  PremiumPlayerState,
  Season2PlayerState,
  WorldExplorationState,
  WorldSideQuestId,
} from '../types/game';

const STORAGE_KEY = 'darkoria_player_profile_v1';
const CURRENT_SCHEMA_VERSION = 4;
export const DEFAULT_MAX_EQUIPMENT_SLOTS = 120;

/**
 * Repository interface prepared for backend / Colyseus account synchronization
 * without changing any React UI or game engine contracts.
 */
export interface IPlayerRepository {
  loadProfile(): PlayerProfile;
  saveProfile(profile: PlayerProfile): void;
  resetProfile(): PlayerProfile;
}

function getTodayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getAccountXpForLevel(level: number): number {
  return Math.round(180 * Math.pow(1.18, Math.max(0, level - 1)));
}

export function createDefaultCampaignState(playerId: string): CampaignState {
  const eggs = {} as Record<DragonId, EggProgressState>;
  const dragons = {} as Record<DragonId, CompanionDragonState>;

  for (const id of VALID_DRAGON_IDS) {
    eggs[id] = createDefaultEggState(id, playerId);
    dragons[id] = createDefaultDragonState(id);
  }

  return {
    eggs,
    dragons,
    activeDragonId: null,
    elementalEssence: 0,
    ancestralFragments: 2,
    journal: createInitialJournalEntries(),
    fiveDragonsMasteryClaimed: false,
    narrative: createDefaultNarrativeCampaignState(),
    regionalQuestsClaimed: [],
    regionalQuestProgress: {},
    heroOriginStagesClaimed: {},
    discoveredLoreIds: ['lore_zaap_central'],
    codexUnlockedAt: { lore_zaap_central: Date.now() },
    ruptureArcStagesClaimed: {},
  };
}

export function createDefaultEconomyState(): EconomyState {
  return {
    bag: {
      pot_health: 2,
      mat_dark_ore: 4,
      mat_monster_leather: 2,
      spc_enchant_stone: 1,
    },
    unlockedRecipes: [],
    marketHistory: [],
    buybackBuffer: [],
    maxEquipmentSlots: DEFAULT_MAX_EQUIPMENT_SLOTS,
    lastDailyRewardDate: null,
    dailyRewardStreak: 0,
    activePotionBuffs: {},
    stockPurchasesToday: {},
    stockResetDate: getTodayDateString(),
  };
}

export function normalizeEconomyState(
  rawEconomy: Partial<EconomyState> | undefined
): EconomyState {
  const fallback = createDefaultEconomyState();
  if (!rawEconomy || typeof rawEconomy !== 'object') return fallback;

  const today = getTodayDateString();
  const bag: Record<string, number> = {};
  if (rawEconomy.bag && typeof rawEconomy.bag === 'object') {
    for (const [k, v] of Object.entries(rawEconomy.bag)) {
      const qty = Math.max(0, Math.min(999, Math.floor(Number(v) || 0)));
      if (qty > 0) bag[k] = qty;
    }
  } else {
    Object.assign(bag, fallback.bag);
  }

  const unlockedRecipes = Array.isArray(rawEconomy.unlockedRecipes)
    ? Array.from(
        new Set(rawEconomy.unlockedRecipes.filter((id): id is string => typeof id === 'string'))
      )
    : [];

  const marketHistory: MarketTransaction[] = Array.isArray(rawEconomy.marketHistory)
    ? rawEconomy.marketHistory
        .filter((tx) => tx && typeof tx.id === 'string' && typeof tx.itemName === 'string')
        .slice(0, 40)
    : [];

  const buybackBuffer: BuybackEntry[] = Array.isArray(rawEconomy.buybackBuffer)
    ? rawEconomy.buybackBuffer
        .filter((b) => b && typeof b.id === 'string' && typeof b.itemName === 'string')
        .slice(0, 12)
    : [];

  const rawBuffs = rawEconomy.activePotionBuffs;
  const activePotionBuffs: EconomyState['activePotionBuffs'] = {};
  if (rawBuffs && typeof rawBuffs === 'object') {
    for (const key of ['heal', 'strength', 'speed', 'resistance', 'mana'] as const) {
      const count = Math.max(0, Math.min(20, Math.floor(Number(rawBuffs[key]) || 0)));
      if (count > 0) activePotionBuffs[key] = count;
    }
  }

  const sameStockDay = rawEconomy.stockResetDate === today;
  const stockPurchasesToday: Record<string, number> = {};
  if (sameStockDay && rawEconomy.stockPurchasesToday && typeof rawEconomy.stockPurchasesToday === 'object') {
    for (const [k, v] of Object.entries(rawEconomy.stockPurchasesToday)) {
      const n = Math.max(0, Math.floor(Number(v) || 0));
      if (n > 0) stockPurchasesToday[k] = n;
    }
  }

  return {
    bag,
    unlockedRecipes,
    marketHistory,
    buybackBuffer,
    maxEquipmentSlots: Math.max(
      DEFAULT_MAX_EQUIPMENT_SLOTS,
      Math.min(240, Math.floor(Number(rawEconomy.maxEquipmentSlots) || DEFAULT_MAX_EQUIPMENT_SLOTS))
    ),
    lastDailyRewardDate:
      typeof rawEconomy.lastDailyRewardDate === 'string' ? rawEconomy.lastDailyRewardDate : null,
    dailyRewardStreak: Math.max(
      0,
      Math.min(7, Math.floor(Number(rawEconomy.dailyRewardStreak) || 0))
    ),
    activePotionBuffs,
    stockPurchasesToday,
    stockResetDate: today,
  };
}

export function normalizePremiumPlayerState(
  rawPremium: Partial<PremiumPlayerState> | undefined
): PremiumPlayerState {
  const fallback = createDefaultPremiumPlayerState();
  if (!rawPremium || typeof rawPremium !== 'object') return fallback;

  const sanitizeStrArray = (arr: unknown, maxLen = 200): string[] =>
    Array.isArray(arr)
      ? Array.from(new Set(arr.filter((v): v is string => typeof v === 'string' && v.trim().length > 0))).slice(
          0,
          maxLen
        )
      : [];

  const rawEq = rawPremium.equippedCosmetics;
  const heroSkins: Partial<Record<HeroId, string>> = {};
  if (rawEq && typeof rawEq === 'object' && rawEq.heroSkins && typeof rawEq.heroSkins === 'object') {
    for (const h of ['kael', 'lunara', 'morvan', 'ryker', 'theron'] as HeroId[]) {
      const val = rawEq.heroSkins[h];
      if (typeof val === 'string' && val.trim()) heroSkins[h] = val;
    }
  }

  const equipmentVisualStyles: PremiumPlayerState['equipmentVisualStyles'] = {};
  if (rawPremium.equipmentVisualStyles && typeof rawPremium.equipmentVisualStyles === 'object') {
    for (const [eqId, vis] of Object.entries(rawPremium.equipmentVisualStyles)) {
      if (
        vis &&
        typeof vis === 'object' &&
        typeof vis.styleId === 'string' &&
        typeof vis.styleName === 'string'
      ) {
        equipmentVisualStyles[eqId] = {
          styleId: vis.styleId,
          styleName: vis.styleName,
          accentColor: typeof vis.accentColor === 'string' ? vis.accentColor : '#D4AF37',
          appliedAt: Number(vis.appliedAt) || Date.now(),
        };
      }
    }
  }

  const loadoutPresets = Array.isArray(rawPremium.loadoutPresets)
    ? rawPremium.loadoutPresets
        .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.equipped)
        .slice(0, MAX_LOADOUT_PRESETS)
    : [];

  return {
    ownedProductIds: sanitizeStrArray(rawPremium.ownedProductIds),
    ownedRelicIds: sanitizeStrArray(rawPremium.ownedRelicIds),
    claimedRelicMilestones: sanitizeStrArray(rawPremium.claimedRelicMilestones),
    unlockedTitleIds: sanitizeStrArray(rawPremium.unlockedTitleIds),
    unlockedAuraIds: sanitizeStrArray(rawPremium.unlockedAuraIds),
    unlockedTransmogStyles: sanitizeStrArray(rawPremium.unlockedTransmogStyles),
    equipmentVisualStyles,
    cosmeticDust: Math.max(0, Math.floor(Number(rawPremium.cosmeticDust) || 0)),
    astralCooldownAccelCharges: Math.max(
      0,
      Math.floor(Number(rawPremium.astralCooldownAccelCharges) || 0)
    ),
    storageExpansionTier: Math.max(
      0,
      Math.min(MAX_STORAGE_EXPANSION_TIER, Math.floor(Number(rawPremium.storageExpansionTier) || 0))
    ),
    unlockedLoadoutPresets: Math.max(
      BASE_LOADOUT_PRESETS,
      Math.min(
        MAX_LOADOUT_PRESETS,
        Math.floor(Number(rawPremium.unlockedLoadoutPresets) || BASE_LOADOUT_PRESETS)
      )
    ),
    autoOrganizeUnlocked: Boolean(rawPremium.autoOrganizeUnlocked),
    equippedCosmetics: {
      heroSkins,
      weaponSkinId: typeof rawEq?.weaponSkinId === 'string' ? rawEq.weaponSkinId : null,
      armorSkinId: typeof rawEq?.armorSkinId === 'string' ? rawEq.armorSkinId : null,
      mountId: typeof rawEq?.mountId === 'string' ? rawEq.mountId : null,
      mountSaddleId: typeof rawEq?.mountSaddleId === 'string' ? rawEq.mountSaddleId : null,
      mountArmorId: typeof rawEq?.mountArmorId === 'string' ? rawEq.mountArmorId : null,
      mountFlightVfxId: typeof rawEq?.mountFlightVfxId === 'string' ? rawEq.mountFlightVfxId : null,
      mountLandingVfxId: typeof rawEq?.mountLandingVfxId === 'string' ? rawEq.mountLandingVfxId : null,
      mountRiderStyleId: typeof rawEq?.mountRiderStyleId === 'string' ? rawEq.mountRiderStyleId : null,
      skillVfxId: typeof rawEq?.skillVfxId === 'string' ? rawEq.skillVfxId : null,
      entranceEffectId: typeof rawEq?.entranceEffectId === 'string' ? rawEq.entranceEffectId : null,
      emoteId: typeof rawEq?.emoteId === 'string' ? rawEq.emoteId : null,
      collectionAuraId: typeof rawEq?.collectionAuraId === 'string' ? rawEq.collectionAuraId : null,
    },
    loadoutPresets,
    claimedFreeMilestoneIds: sanitizeStrArray(rawPremium.claimedFreeMilestoneIds),
    freeEarnedToday: Math.max(0, Math.floor(Number(rawPremium.freeEarnedToday) || 0)),
    freeEarnedTodayDate:
      typeof rawPremium.freeEarnedTodayDate === 'string' ? rawPremium.freeEarnedTodayDate : '',
    freeEarnedWeek: Math.max(0, Math.floor(Number(rawPremium.freeEarnedWeek) || 0)),
    freeEarnedWeekKey:
      typeof rawPremium.freeEarnedWeekKey === 'string' ? rawPremium.freeEarnedWeekKey : '',
  };
}

export function normalizeSeason2PlayerState(
  raw?: Partial<Season2PlayerState> | null,
  narrative?: NarrativeCampaignState | null
): Season2PlayerState {
  const def = createDefaultSeason2PlayerState();
  const numRaw = Number(raw?.currentTerritoryNumber);
  const candidateNum =
    Number.isInteger(numRaw) && numRaw >= 1 && numRaw <= 16 ? numRaw : def.currentTerritoryNumber;
  const candidateTile = getSeason2TileByNumber(candidateNum);
  const safeNum =
    candidateTile && candidateTile.prototypePlayable !== false ? candidateNum : 6;

  const discovered = new Set<string>(['s2_06']);
  if (Array.isArray(raw?.discoveredTerritories)) {
    for (const id of raw.discoveredTerritories) {
      if (typeof id === 'string' && getSeason2TileById(id)) {
        discovered.add(id);
      }
    }
  }
  const unlockedZaaps = new Set<string>(['s2_06']);
  if (Array.isArray(raw?.unlockedZaaps)) {
    for (const id of raw.unlockedZaaps) {
      const tile = typeof id === 'string' ? getSeason2TileById(id) : null;
      if (tile && tile.hasZaap) {
        unlockedZaaps.add(tile.id);
      }
    }
  }

  const unlockEval = narrative ? evaluateSeason2Unlock(narrative, raw) : null;
  const season2Unlocked = unlockEval ? unlockEval.unlocked : Boolean(raw?.season2Unlocked && raw?.season1CompletedAt);
  const season1CompletedAt = unlockEval
    ? unlockEval.permanentlyUnlockedAt
    : typeof raw?.season1CompletedAt === 'number' && raw.season1CompletedAt > 0
      ? raw.season1CompletedAt
      : null;

  const requestedContinent =
    raw?.activeContinent === 'despertar_dos_ceus' ? 'despertar_dos_ceus' : 'darkoria_classic';
  // Se o jogador ainda não concluiu a Temporada 1, mantém acesso à T1 sem apagar nenhum dado descoberto da T2.
  const activeContinent =
    narrative && !season2Unlocked ? 'darkoria_classic' : requestedContinent;

  return {
    activeContinent,
    currentTerritoryNumber: safeNum,
    discoveredTerritories: Array.from(discovered),
    unlockedZaaps: Array.from(unlockedZaaps),
    defeatedTerritorialBosses: Array.isArray(raw?.defeatedTerritorialBosses)
      ? raw.defeatedTerritorialBosses.filter((x): x is string => typeof x === 'string')
      : [],
    discoveredSecrets: Array.isArray(raw?.discoveredSecrets)
      ? raw.discoveredSecrets.filter((x): x is string => typeof x === 'string')
      : [],
    unlockedDungeons: Array.isArray(raw?.unlockedDungeons)
      ? raw.unlockedDungeons.filter((x): x is string => typeof x === 'string')
      : [],
    season1CompletedAt,
    season2Unlocked,
  };
}

export function createDefaultProfile(): PlayerProfile {
  const starterItems = createStarterInventory();
  const starterWeapon = starterItems.find((i) => i.slot === 'weapon') ?? null;
  const starterArmor = starterItems.find((i) => i.slot === 'armor') ?? null;
  const playerId = `hunter_${Math.random().toString(36).slice(2, 10)}`;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    playerId,
    playerName: 'Caçador das Sombras',
    accountLevel: 1,
    accountXp: 0,
    coins: 300,
    crystals: 25,
    selectedHeroId: 'kael',
    selectedMapId: 'cursed_forest',
    selectedGameMode: 'darkoria_hunt',
    currentCoords: getDefaultWorldCoords(),
    unlockedZaaps: getDefaultUnlockedZaaps(),
    discoveredMaps: getDefaultDiscoveredMaps(),
    worldExploration: createDefaultWorldExplorationState(),
    unlockedHeroes: ['kael'],
    heroLevels: {
      kael: 1,
      lunara: 1,
      morvan: 1,
      ryker: 1,
      theron: 1,
    },
    heroXp: {
      kael: 0,
      lunara: 0,
      morvan: 0,
      ryker: 0,
      theron: 0,
    },
    skillTrees: createEmptySkillTrees(),
    inventory: starterItems,
    equipped: {
      weapon: starterWeapon ? starterWeapon.instanceId : null,
      armor: starterArmor ? starterArmor.instanceId : null,
      helm: null,
      boots: null,
      amulet: null,
      relic: null,
    },
    missions: createDailyMissions(),
    lastMissionResetDate: getTodayDateString(),
    weeklyMissions: createWeeklyMissions(),
    lastWeeklyResetKey: getIsoWeekKey(),
    claimedAchievements: [],
    equippedTitleId: 'cacador_darkoria',
    forgedAscensionsCount: 0,
    stats: {
      matchesPlayed: 0,
      matchesWon: 0,
      totalKills: 0,
      bossesDefeated: 0,
      highestLevel: 1,
      totalDamageDealt: 0,
      bestSurvivalSec: 0,
      bestSurvivalKills: 0,
      nightmareClears: 0,
      nightmareBossClears: 0,
      nightmareRankingPoints: 0,
    },
    matchHistory: [],
    settings: {
      sfxEnabled: true,
      sfxVolume: 0.55,
      bgmEnabled: true,
      bgmVolume: 0.42,
      joystickMode: 'dynamic',
      showDamageNumbers: true,
      screenShake: true,
      performanceMode: 'auto',
      targetFps: 60,
      resolutionScale: 1.0,
      bloomEnabled: true,
      shadowsEnabled: true,
      showFpsCounter: false,
      matchDurationSec: 600,
      autoLevelUp: false,
      tipsAndEventsEnabled: true,
      showTips: true,
      showEvents: true,
      controlMode: 'two_hand',
      controlSensitivity: 1.0,
      hudButtonScale: 1.0,
      hudOpacity: 0.92,
      swapControlSides: false,
      actionClusterOffsetX: 0,
      actionClusterOffsetY: 0,
      mountClusterOffsetX: 0,
      mountClusterOffsetY: 0,
      autoGlideEnabled: true,
    },
    campaign: createDefaultCampaignState(playerId),
    economy: createDefaultEconomyState(),
    battlePass: createDefaultBattlePassState(),
    season2: createDefaultSeason2PlayerState(),
    explorationJournal: createDefaultExplorationJournalState(),
    dailyObjective: createDefaultDailyObjectiveState(),
    skins: createDefaultSkinCollection(),
    professions: createDefaultProfessionState(),
    portalCooldowns: {},
  };
}

function normalizeCampaignState(
  rawCampaign: Partial<CampaignState> | undefined,
  playerId: string,
  bpUnlockedDragonIds?: ReadonlySet<DragonId>,
  legacyBeforeHatchDays = false
): CampaignState {
  const fallback = createDefaultCampaignState(playerId);
  if (!rawCampaign || typeof rawCampaign !== 'object') return fallback;

  const eggs = {} as Record<DragonId, EggProgressState>;
  const dragons = {} as Record<DragonId, CompanionDragonState>;

  const bpJournalDragonIds = new Set<DragonId>();
  if (Array.isArray(rawCampaign.journal)) {
    for (const entry of rawCampaign.journal) {
      if (entry && typeof entry.id === 'string' && entry.id.startsWith('bp_dragon_seal_')) {
        const dId = entry.id.replace('bp_dragon_seal_', '') as DragonId;
        if (VALID_DRAGON_IDS.includes(dId)) {
          bpJournalDragonIds.add(dId);
        }
      }
    }
  }

  for (const id of VALID_DRAGON_IDS) {
    const def = DRAGON_EGG_MAP[id];
    const rawEgg = rawCampaign.eggs?.[id];
    const rawDragon = rawCampaign.dragons?.[id];
    const unlocked = rawEgg?.status === 'hatched' || Boolean(rawDragon?.unlocked);
    const status: EggStatus = unlocked
      ? 'hatched'
      : rawEgg?.status === 'found'
        ? 'found'
        : 'not_found';

    const isBpDragon = Boolean(bpUnlockedDragonIds?.has(id) || bpJournalDragonIds.has(id));

    const parsedClues = Array.isArray(rawEgg?.cluesFound)
      ? Array.from(
          new Set(
            rawEgg.cluesFound.filter(
              (n): n is number => typeof n === 'number' && n >= 0 && n <= 2
            )
          )
        ).sort((a, b) => a - b)
      : [];
    const cluesFound =
      isBpDragon && status !== 'not_found' && parsedClues.length < 3
        ? [0, 1, 2]
        : parsedClues;

    const incubationRequired = def.incubationRequired;
    const incubationProgress = Math.max(
      0,
      Math.min(
        incubationRequired,
        Math.round(Number(rawEgg?.incubationProgress) || 0)
      )
    );

    const isIncubating = status === 'found' && Boolean(rawEgg?.isIncubating);
    const shouldArchiveIncubationMissions =
      status === 'hatched' || (!isIncubating && unlocked);

    const defaultMissions = createDefaultIncubationMissions(id);
    const rawMissionList = Array.isArray(rawEgg?.incubationMissions)
      ? rawEgg.incubationMissions
      : [];
    const normalizedMissions: IncubationMission[] = defaultMissions.map((defMission) => {
      const saved = rawMissionList.find((m) => m && m.id === defMission.id);
      const baseMission: IncubationMission = saved
        ? {
            ...defMission,
            progress: Math.max(
              0,
              Math.min(defMission.target, Math.floor(Number(saved.progress) || 0))
            ),
            claimed: Boolean(saved.claimed),
          }
        : defMission;

      if (shouldArchiveIncubationMissions) {
        return {
          ...baseMission,
          progress: baseMission.target,
          claimed: true,
        };
      }
      return baseMission;
    });

    const serverVerified =
      Boolean(rawEgg?.serverVerified) || (status !== 'not_found' && isBpDragon);

    const persistenceStatus: DragonPersistenceStatus =
      rawEgg?.persistenceStatus === 'server_synced' || serverVerified
        ? 'server_synced'
        : 'local_offline';

    const resolvedHatchedAt =
      typeof rawEgg?.hatchedAt === 'number'
        ? rawEgg.hatchedAt
        : typeof rawDragon?.hatchedAt === 'number'
          ? rawDragon.hatchedAt
          : status === 'hatched'
            ? Date.now()
            : null;

    const resolvedFoundAt =
      typeof rawEgg?.foundAt === 'number'
        ? rawEgg.foundAt
        : status !== 'not_found'
          ? resolvedHatchedAt ?? Date.now()
          : null;

    eggs[id] = {
      eggId: id,
      status,
      cluesFound,
      dungeonUnlocked:
        Boolean(rawEgg?.dungeonUnlocked) ||
        cluesFound.length >= 3 ||
        status !== 'not_found',
      guardianDefeated: Boolean(rawEgg?.guardianDefeated) || status !== 'not_found',
      foundAt: resolvedFoundAt,
      hatchedAt: resolvedHatchedAt,
      incubationProgress: status === 'hatched' ? incubationRequired : incubationProgress,
      incubationRequired,
      isIncubating,
      incubationMissions: normalizedMissions,
      ownerPlayerId:
        typeof rawEgg?.ownerPlayerId === 'string' && rawEgg.ownerPlayerId.trim()
          ? rawEgg.ownerPlayerId
          : playerId,
      ritualPaid: Boolean(rawEgg?.ritualPaid),
      ritualStartedAt:
        typeof rawEgg?.ritualStartedAt === 'number' ? rawEgg.ritualStartedAt : null,
      incubationEndsAt:
        typeof rawEgg?.incubationEndsAt === 'number' && rawEgg.incubationEndsAt > 0
          ? rawEgg.incubationEndsAt
          : null,
      bindingDuelWon: Boolean(rawEgg?.bindingDuelWon),
      lastCareDate:
        typeof rawEgg?.lastCareDate === 'string' ? rawEgg.lastCareDate : undefined,
      hatchTimeWaived:
        Boolean(rawEgg?.hatchTimeWaived) ||
        (legacyBeforeHatchDays &&
          status === 'found' &&
          !rawEgg?.ritualPaid &&
          incubationProgress >= incubationRequired),
      serverVerified,
      persistenceStatus,
      verificationSignature:
        typeof rawEgg?.verificationSignature === 'string'
          ? rawEgg.verificationSignature
          : serverVerified && isBpDragon
            ? `bp_verified_${id}`
            : undefined,
    };

    dragons[id] = {
      dragonId: id,
      unlocked,
      level: Math.max(1, Math.min(MAX_DRAGON_LEVEL, Math.round(Number(rawDragon?.level) || 1))),
      xp: Math.max(0, Math.round(Number(rawDragon?.xp) || 0)),
      totalKillsAssisted: Math.max(0, Math.round(Number(rawDragon?.totalKillsAssisted) || 0)),
      hatchedAt:
        typeof rawDragon?.hatchedAt === 'number'
          ? rawDragon.hatchedAt
          : eggs[id].hatchedAt,
      training: normalizeDragonTraining(rawDragon?.training),
    };
  }

  const rawActive = rawCampaign.activeDragonId;
  const activeDragonId: DragonId | null =
    rawActive && VALID_DRAGON_IDS.includes(rawActive) && dragons[rawActive].unlocked
      ? rawActive
      : null;

  const journal: JournalEntry[] =
    Array.isArray(rawCampaign.journal) && rawCampaign.journal.length > 0
      ? rawCampaign.journal
          .filter(
            (e) =>
              e &&
              typeof e.id === 'string' &&
              typeof e.title === 'string' &&
              typeof e.text === 'string'
          )
          .slice(0, 80)
      : fallback.journal;

  const rawFragments = rawCampaign.ancestralFragments;
  const ancestralFragments =
    typeof rawFragments === 'number' && Number.isFinite(rawFragments)
      ? Math.max(0, Math.floor(rawFragments))
      : fallback.ancestralFragments;

  const normalizedNarrative = normalizeNarrativeCampaignState(rawCampaign.narrative);
  const allFiveDragonsAwakened = VALID_DRAGON_IDS.every((id) => dragons[id].unlocked);

  return {
    eggs,
    dragons,
    activeDragonId,
    elementalEssence: Math.max(0, Math.floor(Number(rawCampaign.elementalEssence) || 0)),
    ancestralFragments,
    journal,
    fiveDragonsMasteryClaimed: Boolean(rawCampaign.fiveDragonsMasteryClaimed),
    narrative:
      allFiveDragonsAwakened && !normalizedNarrative.nightmareUnlocked
        ? { ...normalizedNarrative, nightmareUnlocked: true }
        : normalizedNarrative,
    regionalQuestsClaimed: Array.isArray(rawCampaign.regionalQuestsClaimed)
      ? rawCampaign.regionalQuestsClaimed.filter((id): id is string => typeof id === 'string')
      : [],
    regionalQuestProgress:
      rawCampaign.regionalQuestProgress && typeof rawCampaign.regionalQuestProgress === 'object'
        ? { ...rawCampaign.regionalQuestProgress }
        : {},
    heroOriginStagesClaimed:
      rawCampaign.heroOriginStagesClaimed && typeof rawCampaign.heroOriginStagesClaimed === 'object'
        ? { ...rawCampaign.heroOriginStagesClaimed }
        : {},
    discoveredLoreIds: Array.isArray(rawCampaign.discoveredLoreIds)
      ? Array.from(
          new Set(
            rawCampaign.discoveredLoreIds.filter((id): id is string => typeof id === 'string')
          )
        )
      : ['lore_zaap_central'],
    codexUnlockedAt:
      rawCampaign.codexUnlockedAt && typeof rawCampaign.codexUnlockedAt === 'object'
        ? { ...rawCampaign.codexUnlockedAt }
        : {},
    ruptureArcStagesClaimed:
      rawCampaign.ruptureArcStagesClaimed && typeof rawCampaign.ruptureArcStagesClaimed === 'object'
        ? { ...rawCampaign.ruptureArcStagesClaimed }
        : {},
  };
}

export function normalizeProfile(raw: Partial<PlayerProfile> | null | undefined): PlayerProfile {
  const fallback = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return fallback;

  const playerId =
    typeof raw.playerId === 'string' && raw.playerId.trim()
      ? raw.playerId
      : fallback.playerId;

  const unlocked: HeroId[] = Array.isArray(raw.unlockedHeroes)
    ? (raw.unlockedHeroes.filter((id): id is HeroId => id in HERO_MAP) as HeroId[])
    : fallback.unlockedHeroes;
  if (!unlocked.includes('kael')) unlocked.unshift('kael');

  const selectedHeroId: HeroId =
    raw.selectedHeroId && unlocked.includes(raw.selectedHeroId)
      ? raw.selectedHeroId
      : unlocked[0];

  const selectedMapId =
    raw.selectedMapId && raw.selectedMapId in MAP_LOOKUP
      ? raw.selectedMapId
      : fallback.selectedMapId;

  const validSlotSet = new Set<EquipmentSlot>(EQUIPMENT_SLOT_ORDER);
  const inventory: EquipmentItem[] = Array.isArray(raw.inventory)
    ? raw.inventory
        .filter(
          (item) =>
            item &&
            typeof item.instanceId === 'string' &&
            typeof item.name === 'string' &&
            validSlotSet.has(item.slot)
        )
        .map((item) => ({
          ...item,
          level: Math.max(
            1,
            Math.min(MAX_EQUIPMENT_LEVEL, Math.floor(Number(item.level) || 1))
          ),
        }))
    : fallback.inventory;

  const validItemIds = new Set(inventory.map((i) => i.instanceId));
  const seenEquippedIds = new Set<string>();
  const resolveNormalizedSlot = (rawId: unknown): string | null => {
    if (typeof rawId !== 'string' || !validItemIds.has(rawId) || seenEquippedIds.has(rawId)) {
      return null;
    }
    seenEquippedIds.add(rawId);
    return rawId;
  };
  const equipped: EquippedLoadout = {
    weapon: resolveNormalizedSlot(raw.equipped?.weapon),
    armor: resolveNormalizedSlot(raw.equipped?.armor),
    helm: resolveNormalizedSlot(raw.equipped?.helm),
    boots: resolveNormalizedSlot(raw.equipped?.boots),
    amulet: resolveNormalizedSlot(raw.equipped?.amulet),
    relic: resolveNormalizedSlot(raw.equipped?.relic),
  };

  const today = getTodayDateString();
  const shouldResetMissions =
    raw.lastMissionResetDate !== today ||
    !Array.isArray(raw.missions) ||
    raw.missions.length === 0;

  const weekKey = getIsoWeekKey();
  const shouldResetWeekly =
    raw.lastWeeklyResetKey !== weekKey ||
    !Array.isArray(raw.weeklyMissions) ||
    raw.weeklyMissions.length === 0;

  // Normalize per-hero skill trees safely against valid node definitions
  const normalizedSkillTrees = createEmptySkillTrees();
  const rawTrees = raw.skillTrees;
  if (rawTrees && typeof rawTrees === 'object') {
    for (const hId of Object.keys(HERO_SKILL_TREES) as HeroId[]) {
      const rawHeroTree = rawTrees[hId];
      if (!rawHeroTree || typeof rawHeroTree !== 'object') continue;
      for (const node of HERO_SKILL_TREES[hId]) {
        const val = Math.max(
          0,
          Math.min(node.maxRank, Math.floor(Number(rawHeroTree[node.id]) || 0))
        );
        if (val > 0) {
          normalizedSkillTrees[hId][node.id] = val;
        }
      }
    }
  }

  const claimedAchievements = Array.isArray(raw.claimedAchievements)
    ? Array.from(
        new Set(raw.claimedAchievements.filter((id): id is string => typeof id === 'string'))
      )
    : [];

  const equippedTitleId =
    typeof raw.equippedTitleId === 'string' && raw.equippedTitleId in TITLE_MAP
      ? raw.equippedTitleId
      : 'cacador_darkoria';

  const rawSchemaVersion = Number(raw.schemaVersion) || 1;
  const duration = raw.settings?.matchDurationSec;
  const safeDuration: 120 | 180 | 300 | 600 =
    rawSchemaVersion < 3 && (duration === undefined || duration === 180)
      ? 600
      : duration === 600 || duration === 300 || duration === 180 || duration === 120
        ? duration
        : 600;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    playerId,
    playerName:
      typeof raw.playerName === 'string' && raw.playerName.trim()
        ? raw.playerName.slice(0, 24)
        : fallback.playerName,
    accountLevel: Math.max(1, Number(raw.accountLevel) || 1),
    accountXp: Math.max(0, Number(raw.accountXp) || 0),
    coins: Number.isFinite(Number(raw.coins))
      ? Math.max(0, Math.floor(Number(raw.coins)))
      : fallback.coins,
    crystals: Number.isFinite(Number(raw.crystals))
      ? Math.max(0, Math.floor(Number(raw.crystals)))
      : fallback.crystals,
    selectedHeroId,
    selectedMapId,
    selectedGameMode:
      raw.selectedGameMode === 'open_world'
        ? 'open_world'
        : raw.selectedGameMode === 'survival'
          ? 'survival'
          : 'darkoria_hunt',
    currentCoords: clampWorldCoords(raw.currentCoords),
    unlockedZaaps: (() => {
      const base = new Set<string>(getDefaultUnlockedZaaps());
      if (Array.isArray(raw.unlockedZaaps)) {
        for (const key of raw.unlockedZaaps) {
          if (typeof key === 'string' && key in WORLD_MAP_BY_COORDS) {
            base.add(key);
          }
        }
      }
      return Array.from(base);
    })(),
    discoveredMaps: (() => {
      const safeCoords = clampWorldCoords(raw.currentCoords);
      const base = new Set<string>(getDefaultDiscoveredMaps());
      base.add(getWorldCoordsKey(safeCoords));
      if (Array.isArray(raw.discoveredMaps)) {
        for (const key of raw.discoveredMaps) {
          if (typeof key === 'string' && key in WORLD_MAP_BY_COORDS) {
            base.add(key);
          }
        }
      }
      return Array.from(base);
    })(),
    worldExploration: (() => {
      const safeCoords = clampWorldCoords(raw.currentCoords);
      const fallbackDiscovered = new Set<string>(getDefaultDiscoveredMaps());
      fallbackDiscovered.add(getWorldCoordsKey(safeCoords));
      if (Array.isArray(raw.discoveredMaps)) {
        for (const key of raw.discoveredMaps) {
          if (typeof key === 'string' && key in WORLD_MAP_BY_COORDS) {
            fallbackDiscovered.add(key);
          }
        }
      }
      return normalizeWorldExplorationState(raw.worldExploration, Array.from(fallbackDiscovered));
    })(),
    unlockedHeroes: unlocked,
    heroLevels: {
      kael: Math.max(1, Number(raw.heroLevels?.kael) || 1),
      lunara: Math.max(1, Number(raw.heroLevels?.lunara) || 1),
      morvan: Math.max(1, Number(raw.heroLevels?.morvan) || 1),
      ryker: Math.max(1, Number(raw.heroLevels?.ryker) || 1),
      theron: Math.max(1, Number(raw.heroLevels?.theron) || 1),
    },
    heroXp: {
      kael: Math.max(0, Number(raw.heroXp?.kael) || 0),
      lunara: Math.max(0, Number(raw.heroXp?.lunara) || 0),
      morvan: Math.max(0, Number(raw.heroXp?.morvan) || 0),
      ryker: Math.max(0, Number(raw.heroXp?.ryker) || 0),
      theron: Math.max(0, Number(raw.heroXp?.theron) || 0),
    },
    skillTrees: normalizedSkillTrees,
    inventory,
    equipped,
    missions: (() => {
      if (shouldResetMissions) return createDailyMissions();
      const existing = raw.missions!;
      const defaults = createDailyMissions();
      const existingIds = new Set(existing.map((m) => m.id));
      const missing = defaults.filter((d) => !existingIds.has(d.id));
      return missing.length > 0 ? [...existing, ...missing] : existing;
    })(),
    lastMissionResetDate: today,
    weeklyMissions: (() => {
      if (shouldResetWeekly) return createWeeklyMissions();
      const existing = raw.weeklyMissions!;
      const defaults = createWeeklyMissions();
      const existingIds = new Set(existing.map((m) => m.id));
      const missing = defaults.filter((d) => !existingIds.has(d.id));
      return missing.length > 0 ? [...existing, ...missing] : existing;
    })(),
    lastWeeklyResetKey: weekKey,
    claimedAchievements,
    equippedTitleId,
    forgedAscensionsCount: Math.max(0, Math.floor(Number(raw.forgedAscensionsCount) || 0)),
    stats: {
      matchesPlayed: Math.max(0, Number(raw.stats?.matchesPlayed) || 0),
      matchesWon: Math.max(0, Number(raw.stats?.matchesWon) || 0),
      totalKills: Math.max(0, Number(raw.stats?.totalKills) || 0),
      bossesDefeated: Math.max(0, Number(raw.stats?.bossesDefeated) || 0),
      highestLevel: Math.max(1, Number(raw.stats?.highestLevel) || 1),
      totalDamageDealt: Math.max(0, Number(raw.stats?.totalDamageDealt) || 0),
      bestSurvivalSec: Math.max(0, Math.round(Number(raw.stats?.bestSurvivalSec) || 0)),
      bestSurvivalKills: Math.max(0, Math.round(Number(raw.stats?.bestSurvivalKills) || 0)),
      nightmareClears: Math.max(0, Math.floor(Number(raw.stats?.nightmareClears) || 0)),
      nightmareBossClears: Math.max(0, Math.floor(Number(raw.stats?.nightmareBossClears) || 0)),
      nightmareRankingPoints: Math.max(
        0,
        Math.floor(Number(raw.stats?.nightmareRankingPoints) || 0)
      ),
    },
    matchHistory: Array.isArray(raw.matchHistory) ? raw.matchHistory.slice(0, 20) : [],
    settings: {
      sfxEnabled:
        typeof raw.settings?.sfxEnabled === 'boolean'
          ? raw.settings.sfxEnabled
          : fallback.settings.sfxEnabled,
      sfxVolume:
        typeof raw.settings?.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, raw.settings.sfxVolume))
          : fallback.settings.sfxVolume,
      bgmEnabled:
        typeof raw.settings?.bgmEnabled === 'boolean'
          ? raw.settings.bgmEnabled
          : fallback.settings.bgmEnabled,
      bgmVolume:
        typeof raw.settings?.bgmVolume === 'number'
          ? Math.max(0, Math.min(1, raw.settings.bgmVolume))
          : fallback.settings.bgmVolume,
      joystickMode:
        raw.settings?.joystickMode === 'fixed' ? 'fixed' : 'dynamic',
      controlMode:
        raw.settings?.controlMode === 'one_hand' ? 'one_hand' : 'two_hand',
      controlSensitivity:
        typeof raw.settings?.controlSensitivity === 'number'
          ? Math.max(0.6, Math.min(1.6, Number(raw.settings.controlSensitivity.toFixed(2))))
          : 1.0,
      hudButtonScale:
        typeof raw.settings?.hudButtonScale === 'number'
          ? Math.max(0.75, Math.min(1.25, Number(raw.settings.hudButtonScale.toFixed(2))))
          : 1.0,
      hudOpacity:
        typeof raw.settings?.hudOpacity === 'number'
          ? Math.max(0.45, Math.min(1.0, Number(raw.settings.hudOpacity.toFixed(2))))
          : 0.92,
      swapControlSides: Boolean(raw.settings?.swapControlSides),
      actionClusterOffsetX:
        typeof raw.settings?.actionClusterOffsetX === 'number'
          ? Math.max(-80, Math.min(80, Math.round(raw.settings.actionClusterOffsetX)))
          : 0,
      actionClusterOffsetY:
        typeof raw.settings?.actionClusterOffsetY === 'number'
          ? Math.max(-60, Math.min(60, Math.round(raw.settings.actionClusterOffsetY)))
          : 0,
      mountClusterOffsetX:
        typeof raw.settings?.mountClusterOffsetX === 'number'
          ? Math.max(-80, Math.min(80, Math.round(raw.settings.mountClusterOffsetX)))
          : 0,
      mountClusterOffsetY:
        typeof raw.settings?.mountClusterOffsetY === 'number'
          ? Math.max(-60, Math.min(60, Math.round(raw.settings.mountClusterOffsetY)))
          : 0,
      autoGlideEnabled:
        typeof raw.settings?.autoGlideEnabled === 'boolean'
          ? raw.settings.autoGlideEnabled
          : true,
      showDamageNumbers:
        typeof raw.settings?.showDamageNumbers === 'boolean'
          ? raw.settings.showDamageNumbers
          : true,
      screenShake:
        typeof raw.settings?.screenShake === 'boolean'
          ? raw.settings.screenShake
          : true,
      performanceMode:
        raw.settings?.performanceMode === 'mobile_eco'
          ? 'mobile_eco'
          : raw.settings?.performanceMode === 'balanced'
            ? 'balanced'
            : raw.settings?.performanceMode === 'high'
              ? 'high'
              : 'auto',
      targetFps: raw.settings?.targetFps === 30 ? 30 : 60,
      resolutionScale:
        raw.settings?.resolutionScale === 0.75
          ? 0.75
          : raw.settings?.resolutionScale === 1.25
            ? 1.25
            : raw.settings?.resolutionScale === 1.5
              ? 1.5
              : 1.0,
      bloomEnabled:
        typeof raw.settings?.bloomEnabled === 'boolean'
          ? raw.settings.bloomEnabled
          : raw.settings?.performanceMode !== 'mobile_eco',
      shadowsEnabled:
        typeof raw.settings?.shadowsEnabled === 'boolean'
          ? raw.settings.shadowsEnabled
          : raw.settings?.performanceMode === 'high',
      showFpsCounter:
        typeof raw.settings?.showFpsCounter === 'boolean'
          ? raw.settings.showFpsCounter
          : false,
      matchDurationSec: safeDuration,
      autoLevelUp:
        typeof raw.settings?.autoLevelUp === 'boolean'
          ? raw.settings.autoLevelUp
          : false,
      tipsAndEventsEnabled:
        typeof raw.settings?.tipsAndEventsEnabled === 'boolean'
          ? raw.settings.tipsAndEventsEnabled
          : true,
      showTips:
        typeof raw.settings?.showTips === 'boolean'
          ? raw.settings.showTips
          : true,
      showEvents:
        typeof raw.settings?.showEvents === 'boolean'
          ? raw.settings.showEvents
          : true,
    },
    ...(() => {
      const normalizedBattlePass = normalizeBattlePassState(raw.battlePass);
      const bpUnlockedDragonIds = new Set<DragonId>();
      for (const tier of BATTLE_PASS_TIERS) {
        if (
          normalizedBattlePass.claimedFreeLevels.includes(tier.level) &&
          tier.free.kind === 'dragon_unlock' &&
          tier.free.dragonId
        ) {
          bpUnlockedDragonIds.add(tier.free.dragonId);
        }
        if (
          normalizedBattlePass.claimedPremiumLevels.includes(tier.level) &&
          tier.premium.kind === 'dragon_unlock' &&
          tier.premium.dragonId
        ) {
          bpUnlockedDragonIds.add(tier.premium.dragonId);
        }
      }
      const normalizedCampaign = normalizeCampaignState(
        raw.campaign,
        playerId,
        bpUnlockedDragonIds,
        raw.dailyObjective === undefined
      );
      const normalizedEconomy = (() => {
        const eco = normalizeEconomyState(raw.economy);
        const prem = normalizePremiumPlayerState(raw.premiumEconomy);
        const minSlots = getMaxEquipmentSlotsFromTier(prem.storageExpansionTier);
        return eco.maxEquipmentSlots < minSlots ? { ...eco, maxEquipmentSlots: minSlots } : eco;
      })();

      return {
        campaign: normalizedCampaign,
        economy: normalizedEconomy,
        battlePass: normalizedBattlePass,
        premiumEconomy: normalizePremiumPlayerState(raw.premiumEconomy),
        season2: normalizeSeason2PlayerState(raw.season2, normalizedCampaign.narrative),
        explorationJournal: normalizeExplorationJournalState(raw.explorationJournal),
        dailyObjective: normalizeDailyObjectiveState(raw.dailyObjective),
        skins: normalizeSkinCollection(raw.skins, {
          claimedFreeLevels: normalizedBattlePass.claimedFreeLevels,
          claimedPremiumLevels: normalizedBattlePass.claimedPremiumLevels,
          premiumOwnedProductIds:
            normalizePremiumPlayerState(raw.premiumEconomy).ownedProductIds,
          legacyEquippedHeroSkins:
            normalizePremiumPlayerState(raw.premiumEconomy).equippedCosmetics
              .heroSkins,
          legacyEquippedEmoteId:
            normalizePremiumPlayerState(raw.premiumEconomy).equippedCosmetics
              .emoteId,
        }),
        professions: normalizeProfessionState(raw.professions),
        portalCooldowns: normalizePortalCooldowns(raw.portalCooldowns),
      };
    })(),
  };
}

const STORAGE_BACKUP_KEY = 'darkoria_player_profile_backup_v1';

class LocalStoragePlayerRepository implements IPlayerRepository {
  private lastSerializedProfile: string | null = null;

  public loadProfile(): PlayerProfile {
    try {
      const rawStr =
        window.localStorage.getItem(STORAGE_KEY) ??
        window.localStorage.getItem(STORAGE_BACKUP_KEY);
      if (!rawStr) {
        const fresh = createDefaultProfile();
        this.saveProfile(fresh);
        return fresh;
      }
      const parsed = JSON.parse(rawStr) as Partial<PlayerProfile>;
      const normalized = normalizeProfile(parsed);
      this.lastSerializedProfile = JSON.stringify(normalized);
      return normalized;
    } catch {
      try {
        const backupStr = window.localStorage.getItem(STORAGE_BACKUP_KEY);
        if (backupStr) {
          const parsedBackup = JSON.parse(backupStr) as Partial<PlayerProfile>;
          const normalizedBackup = normalizeProfile(parsedBackup);
          this.lastSerializedProfile = JSON.stringify(normalizedBackup);
          return normalizedBackup;
        }
      } catch {
        // Fallback to fresh profile if both primary and backup are unreadable
      }
      const fresh = createDefaultProfile();
      this.saveProfile(fresh);
      return fresh;
    }
  }

  public saveProfile(profile: PlayerProfile): void {
    try {
      const serialized = JSON.stringify(profile);
      if (serialized === this.lastSerializedProfile) {
        return;
      }
      window.localStorage.setItem(STORAGE_KEY, serialized);
      window.localStorage.setItem(STORAGE_BACKUP_KEY, serialized);
      this.lastSerializedProfile = serialized;
    } catch {
      // Storage quota fallback: prune verbose logs/history and retry compact save
      try {
        const compacted: PlayerProfile = {
          ...profile,
          matchHistory: profile.matchHistory.slice(0, 8),
          campaign: {
            ...profile.campaign,
            journal: profile.campaign.journal.slice(0, 20),
          },
          economy: profile.economy
            ? {
                ...profile.economy,
                marketHistory: profile.economy.marketHistory.slice(0, 10),
                buybackBuffer: profile.economy.buybackBuffer.slice(0, 6),
              }
            : profile.economy,
        };
        const compactSerialized = JSON.stringify(compacted);
        window.localStorage.setItem(STORAGE_KEY, compactSerialized);
        window.localStorage.setItem(STORAGE_BACKUP_KEY, compactSerialized);
        this.lastSerializedProfile = compactSerialized;
      } catch {
        // Private browsing or completely exhausted quota — keep runtime state safe
      }
    }
  }

  public resetProfile(): PlayerProfile {
    this.lastSerializedProfile = null;
    const fresh = createDefaultProfile();
    this.saveProfile(fresh);
    return fresh;
  }
}

export const playerRepository: IPlayerRepository = new LocalStoragePlayerRepository();

export function appendJournalEntryUnique(
  journal: JournalEntry[],
  entry: JournalEntry
): JournalEntry[] {
  if (journal.some((j) => j.id === entry.id)) {
    return journal;
  }
  return [entry, ...journal].slice(0, 80);
}

export function grantDragonXp(
  dragon: CompanionDragonState,
  xpAmount: number
): { dragon: CompanionDragonState; leveledUp: boolean } {
  if (!dragon.unlocked || xpAmount <= 0) {
    return { dragon, leveledUp: false };
  }
  let level = dragon.level;
  let xp = dragon.xp + Math.round(xpAmount);
  let leveledUp = false;

  while (level < MAX_DRAGON_LEVEL && xp >= getDragonXpForLevel(level)) {
    xp -= getDragonXpForLevel(level);
    level += 1;
    leveledUp = true;
  }
  if (level >= MAX_DRAGON_LEVEL) {
    xp = 0;
  }

  return {
    dragon: {
      ...dragon,
      level,
      xp,
    },
    leveledUp,
  };
}

export function recordEggDiscoveryInProfile(
  profile: PlayerProfile,
  payload: {
    eggId: DragonId;
    regionId: CampaignRegionId;
    cluesFoundIndices: number[];
    serverVerified: boolean;
    verificationSignature?: string;
  }
): PlayerProfile {
  const { eggId, regionId, cluesFoundIndices, serverVerified, verificationSignature } = payload;
  const def = DRAGON_EGG_MAP[eggId];
  const prevEgg = profile.campaign.eggs[eggId];
  const mergedClues = Array.from(
    new Set([...prevEgg.cluesFound, ...cluesFoundIndices])
  ).sort((a, b) => a - b);

  // Never downgrade a hatched egg or duplicate discovery timestamps
  const nextStatus = prevEgg.status === 'hatched' ? 'hatched' : 'found';
  const now = Date.now();

  let nextJournal = profile.campaign.journal;
  for (const idx of mergedClues) {
    const clue = def.clues[idx];
    if (clue) {
      nextJournal = appendJournalEntryUnique(nextJournal, {
        id: `clue_${regionId}_${idx}`,
        timestamp: now,
        category: 'pista',
        title: `${def.regionName} — ${clue.title}`,
        text: clue.excerpt,
        regionId,
        eggId,
      });
    }
  }

  nextJournal = appendJournalEntryUnique(nextJournal, {
    id: `dungeon_${regionId}`,
    timestamp: now,
    category: 'masmorra',
    title: `Masmorra Secreta Revelada: ${def.secretDungeonName}`,
    text: `As três pistas de ${def.regionName} revelaram o selo oculto da ${def.secretDungeonName}.`,
    regionId,
    eggId,
  });

  nextJournal = appendJournalEntryUnique(nextJournal, {
    id: `guardian_${regionId}`,
    timestamp: now,
    category: 'guardiao',
    title: `${def.guardianName} Derrotado`,
    text: `O guardião ancestral de ${def.secretDungeonName} tombou, rompendo a barreira sobre o altar.`,
    regionId,
    eggId,
  });

  nextJournal = appendJournalEntryUnique(nextJournal, {
    id: `egg_found_${eggId}`,
    timestamp: now,
    category: 'ovo',
    title: `Ovo Ancestral Recuperado: ${def.eggName}`,
    text: `Você recuperou ${def.eggName} em ${def.regionName} e o armazenou em Tesouros Ancestrais.`,
    regionId,
    eggId,
  });

  // Auto-start incubation if no other egg is currently incubating and this egg is freshly found
  const anyOtherIncubating = VALID_DRAGON_IDS.some(
    (id) => id !== eggId && profile.campaign.eggs[id].isIncubating
  );

  return {
    ...profile,
    campaign: {
      ...profile.campaign,
      eggs: {
        ...profile.campaign.eggs,
        [eggId]: {
          ...prevEgg,
          status: nextStatus,
          cluesFound: mergedClues,
          dungeonUnlocked: true,
          guardianDefeated: true,
          foundAt: prevEgg.foundAt ?? now,
          isIncubating:
            nextStatus === 'found' ? prevEgg.isIncubating || !anyOtherIncubating : false,
          ownerPlayerId: profile.playerId,
          serverVerified: prevEgg.serverVerified || serverVerified,
          verificationSignature: verificationSignature ?? prevEgg.verificationSignature,
        },
      },
      journal: nextJournal,
    },
  };
}

export function getEquippedInstanceIds(
  equipped: Partial<Record<EquipmentSlot, string | null>> | undefined
): string[] {
  if (!equipped) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const slot of EQUIPMENT_SLOT_ORDER) {
    const id = equipped[slot];
    if (typeof id === 'string' && id.length > 0 && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

export function getHeroLoadoutPassives(profile: PlayerProfile): HeroLoadoutPassives {
  const equippedIds = getEquippedInstanceIds(profile.equipped);
  let elementalDamagePct = 0;
  let cooldownReductionPct = 0;
  let hpRegenPerSec = 0;
  let dodgeCooldownPct = 0;

  for (const id of equippedIds) {
    const item = profile.inventory.find((entry) => entry.instanceId === id);
    if (!item) continue;
    const b = getEquipmentEffectiveBonuses(item);
    elementalDamagePct += b.elementalDamagePct ?? 0;
    cooldownReductionPct += b.cooldownReductionPct ?? 0;
    hpRegenPerSec += b.hpRegenPerSec ?? 0;
    dodgeCooldownPct += b.dodgeCooldownPct ?? 0;
  }

  return {
    elementalDamagePct: +Math.min(1.5, elementalDamagePct).toFixed(3),
    cooldownReductionPct: +Math.min(0.4, cooldownReductionPct).toFixed(3),
    hpRegenPerSec: +Math.min(40, hpRegenPerSec).toFixed(2),
    dodgeCooldownPct: +Math.min(0.45, dodgeCooldownPct).toFixed(3),
  };
}

export function getHeroEquippedPowerPct(profile: PlayerProfile): number {
  const equippedIds = getEquippedInstanceIds(profile.equipped);
  let weightedPct = 0;

  for (const id of equippedIds) {
    const item = profile.inventory.find((entry) => entry.instanceId === id);
    if (!item) continue;
    const b = getEquipmentEffectiveBonuses(item);
    weightedPct +=
      (b.damagePct ?? 0) * 0.45 +
      (b.maxHpPct ?? 0) * 0.25 +
      (b.attackSpeedPct ?? 0) * 0.25 +
      (b.critChancePct ?? 0) * 0.5 +
      (b.armorPct ?? 0) * 0.35 +
      (b.elementalDamagePct ?? 0) * 0.25;
  }

  return +Math.min(4.0, Math.max(0, weightedPct)).toFixed(3);
}

export function getCombinedHeroCombatStats(
  profile: PlayerProfile,
  heroId: HeroId
): HeroStats {
  const heroLevel = profile.heroLevels[heroId] ?? 1;
  const base = getHeroEffectiveStats(heroId, heroLevel);

  const equippedIds = getEquippedInstanceIds(profile.equipped);

  let damagePct = 0;
  let maxHpPct = 0;
  let moveSpeedPct = 0;
  let attackSpeedPct = 0;
  let critChancePct = 0;
  let armorPct = 0;

  for (const id of equippedIds) {
    const item = profile.inventory.find((entry) => entry.instanceId === id);
    if (!item) continue;
    const b = getEquipmentEffectiveBonuses(item);
    damagePct += b.damagePct ?? 0;
    maxHpPct += b.maxHpPct ?? 0;
    moveSpeedPct += b.moveSpeedPct ?? 0;
    attackSpeedPct += b.attackSpeedPct ?? 0;
    critChancePct += b.critChancePct ?? 0;
    armorPct += b.armorPct ?? 0;
  }

  // Apply Hero-Specific Skill Tree bonuses
  const treeBonuses = getHeroSkillTreeBonuses(profile, heroId);
  damagePct += treeBonuses.damagePct ?? 0;
  maxHpPct += treeBonuses.maxHpPct ?? 0;
  moveSpeedPct += treeBonuses.moveSpeedPct ?? 0;
  attackSpeedPct += treeBonuses.attackSpeedPct ?? 0;
  critChancePct += treeBonuses.critChancePct ?? 0;
  armorPct += treeBonuses.armorPct ?? 0;

  // Apply Active Companion Dragon Elemental Synergy + Trained Attribute Auras
  const activeDragonId = profile.campaign?.activeDragonId;
  if (activeDragonId) {
    const dragonState = profile.campaign.dragons?.[activeDragonId];
    if (dragonState?.unlocked) {
      const syn = getDragonHeroSynergy(activeDragonId, dragonState.level, heroId).bonuses;
      damagePct += syn.damagePct ?? 0;
      maxHpPct += syn.maxHpPct ?? 0;
      moveSpeedPct += syn.moveSpeedPct ?? 0;
      attackSpeedPct += syn.attackSpeedPct ?? 0;
      critChancePct += syn.critChancePct ?? 0;
      armorPct += syn.armorPct ?? 0;

      const tr = normalizeDragonTraining(dragonState.training);
      maxHpPct += tr.resistance * 0.006;
      armorPct += tr.resistance * 0.0035;
      moveSpeedPct += tr.speed * 0.003;
    }
  }

  // Apply Active Potion Buffs consumed prior to battle
  const potionBuffs = profile.economy?.activePotionBuffs;
  if (potionBuffs) {
    if ((potionBuffs.heal ?? 0) > 0) maxHpPct += 0.15;
    if ((potionBuffs.strength ?? 0) > 0) {
      damagePct += 0.12 * Math.min(5, potionBuffs.strength ?? 0);
    }
    if ((potionBuffs.speed ?? 0) > 0) {
      attackSpeedPct += 0.10;
      moveSpeedPct += 0.10;
    }
    if ((potionBuffs.resistance ?? 0) > 0) {
      maxHpPct += 0.15;
      armorPct += 0.15;
    }
  }

  // Apply Account Legacy Bonus (+2% dmg/maxHp every 5 total hero levels)
  const legacyBonus = getProfileLegacyBonus(profile);
  damagePct += legacyBonus.globalDamagePct;
  maxHpPct += legacyBonus.globalMaxHpPct;

  // Apply Phase 1 Completion Milestone ("Mestre dos Cinco Dragões"): permanent +10% to all attributes
  if (profile.campaign?.fiveDragonsMasteryClaimed) {
    damagePct += 0.10;
    maxHpPct += 0.10;
    attackSpeedPct += 0.10;
    moveSpeedPct += 0.10;
    critChancePct += 0.10;
    armorPct += 0.10;
  }

  // Apply Open World Permanent Exploration Buffs (from 5 Dragon Side Quest Chains)
  let flatMaxHpBonus = 0;
  const expBuffs = profile.worldExploration?.permanentExplorationBuffs;
  if (expBuffs) {
    damagePct += expBuffs.damagePct ?? 0;
    attackSpeedPct += expBuffs.attackSpeedPct ?? 0;
    moveSpeedPct += expBuffs.moveSpeedPct ?? 0;
    critChancePct += expBuffs.critChancePct ?? 0;
    armorPct += expBuffs.armorPct ?? 0;
    flatMaxHpBonus += expBuffs.flatMaxHp ?? 0;
    const allPct = expBuffs.allBaseStatsPct ?? 0;
    if (allPct > 0) {
      damagePct += allPct;
      maxHpPct += allPct;
      attackSpeedPct += allPct;
      moveSpeedPct += allPct;
      critChancePct += allPct;
      armorPct += allPct;
    }
  }

  // Apply Active 15-min Altar Blessing if not expired
  const blessing = profile.worldExploration?.activeBlessing;
  if (blessing && blessing.expiresAt > Date.now()) {
    if (blessing.id === 'speed') moveSpeedPct += 0.20;
    if (blessing.id === 'crit') critChancePct += 0.15;
  }

  return {
    maxHp: Math.round(base.maxHp * (1 + maxHpPct) + flatMaxHpBonus),
    damage: Math.round(base.damage * (1 + damagePct)),
    attackSpeed: +(base.attackSpeed * (1 + attackSpeedPct)).toFixed(2),
    moveSpeed: Math.round(base.moveSpeed * (1 + moveSpeedPct)),
    range: base.range,
    critChance: Math.min(0.85, +(base.critChance + critChancePct).toFixed(3)),
    armor: Math.min(0.65, +(base.armor + armorPct).toFixed(3)),
  };
}

export function createDefaultWorldExplorationState(
  initialDiscovered?: string[]
): WorldExplorationState {
  const discovered = new Set<string>(getDefaultDiscoveredMaps());
  if (Array.isArray(initialDiscovered)) {
    for (const k of initialDiscovered) {
      if (typeof k === 'string' && k in WORLD_MAP_BY_COORDS) discovered.add(k);
    }
  }
  return {
    discoveredSectors: Array.from(discovered),
    completedPois: [],
    sideQuests: createDefaultSideQuests(),
    permanentExplorationBuffs: createDefaultPermanentBuffs(),
    activeBlessing: null,
    activeTrackedQuestId: 'ignar_torin_ashes',
    compassTargetCoords: { x: 2, y: -1 },
    dynamicEventsCompleted: 0,
  };
}

export function normalizeWorldExplorationState(
  raw: Partial<WorldExplorationState> | undefined,
  fallbackDiscovered?: string[]
): WorldExplorationState {
  const base = createDefaultWorldExplorationState(fallbackDiscovered);
  if (!raw || typeof raw !== 'object') return base;

  const discovered = new Set<string>(base.discoveredSectors);
  if (Array.isArray(raw.discoveredSectors)) {
    for (const k of raw.discoveredSectors) {
      if (typeof k === 'string' && k in WORLD_MAP_BY_COORDS) discovered.add(k);
    }
  }

  const completedPois = Array.isArray(raw.completedPois)
    ? Array.from(new Set(raw.completedPois.filter((v): v is string => typeof v === 'string')))
    : [];

  const sideQuests = createDefaultSideQuests();
  if (raw.sideQuests && typeof raw.sideQuests === 'object') {
    for (const id of ALL_SIDE_QUEST_IDS) {
      const rq = raw.sideQuests[id];
      if (!rq || typeof rq !== 'object') continue;
      const doneStages = Array.isArray(rq.completedStages)
        ? Array.from(
            new Set(
              rq.completedStages.filter(
                (n): n is number => Number.isInteger(n) && n >= 0 && n <= 2
              )
            )
          ).sort((a, b) => a - b)
        : [];
      const completed = doneStages.length >= 3 || Boolean(rq.completed);
      sideQuests[id] = {
        questId: id,
        dragonId: WORLD_SIDE_QUEST_CHAINS[id].dragonId,
        completedStages: doneStages,
        currentStage: completed ? 3 : Math.min(2, Math.max(0, Math.floor(Number(rq.currentStage) || doneStages.length))),
        completed,
        stageObjectiveProgress: Math.max(0, Math.floor(Number(rq.stageObjectiveProgress) || 0)),
      };
    }
  }

  const blessing =
    raw.activeBlessing &&
    typeof raw.activeBlessing === 'object' &&
    typeof raw.activeBlessing.expiresAt === 'number' &&
    raw.activeBlessing.expiresAt > Date.now()
      ? raw.activeBlessing
      : null;

  return {
    discoveredSectors: Array.from(discovered),
    completedPois,
    sideQuests,
    permanentExplorationBuffs: computePermanentExplorationBuffs(sideQuests),
    activeBlessing: blessing,
    activeTrackedQuestId:
      typeof raw.activeTrackedQuestId === 'string' && raw.activeTrackedQuestId in WORLD_SIDE_QUEST_CHAINS
        ? (raw.activeTrackedQuestId as WorldSideQuestId)
        : base.activeTrackedQuestId,
    compassTargetCoords:
      raw.compassTargetCoords && typeof raw.compassTargetCoords.x === 'number'
        ? clampWorldCoords(raw.compassTargetCoords)
        : null,
    dynamicEventsCompleted: Math.max(0, Math.floor(Number(raw.dynamicEventsCompleted) || 0)),
  };
}

export function completeSideQuestStage(
  profile: PlayerProfile,
  questId: WorldSideQuestId,
  stageIndex: 0 | 1 | 2
): {
  profile: PlayerProfile;
  clueUnlocked: number | null;
  dungeonUnlocked: boolean;
  rewardLabel: string;
} {
  const chain = WORLD_SIDE_QUEST_CHAINS[questId];
  const stage = chain.stages[stageIndex];
  const exploration = normalizeWorldExplorationState(profile.worldExploration, profile.discoveredMaps);
  const current = exploration.sideQuests[questId];
  if (current.completedStages.includes(stageIndex)) {
    return {
      profile,
      clueUnlocked: null,
      dungeonUnlocked: Boolean(profile.campaign.eggs[chain.dragonId]?.dungeonUnlocked),
      rewardLabel: stage.rewardLabel,
    };
  }

  const nextCompletedStages = [...current.completedStages, stageIndex].sort((a, b) => a - b);
  const isChainDone = nextCompletedStages.length >= 3;
  const nextSideQuests = {
    ...exploration.sideQuests,
    [questId]: {
      ...current,
      completedStages: nextCompletedStages,
      currentStage: isChainDone ? 3 : Math.min(2, stageIndex + 1),
      completed: isChainDone,
      stageObjectiveProgress: 0,
    },
  };

  const poiKey = `quest_${questId}_${stageIndex}`;
  const nextPois = exploration.completedPois.includes(poiKey)
    ? exploration.completedPois
    : [...exploration.completedPois, poiKey];
  const nextBuffs = computePermanentExplorationBuffs(nextSideQuests);

  // Feed official dragon egg clues & unlock guardian dungeon when 3 clues are found
  const prevEgg = profile.campaign.eggs[chain.dragonId];
  const clueIdx = stage.clueIndex;
  const nextClues = prevEgg.cluesFound.includes(clueIdx)
    ? prevEgg.cluesFound
    : [...prevEgg.cluesFound, clueIdx].sort((a, b) => a - b);
  const dungeonNowUnlocked = prevEgg.dungeonUnlocked || nextClues.length >= 3;

  const nextJournal = appendJournalEntryUnique(profile.campaign.journal, {
    id: `journal_sq_${questId}_${stageIndex}`,
    title: stage.journalTitle,
    text: stage.journalBody,
    category: 'pista',
    eggId: chain.dragonId,
    timestamp: Date.now(),
  });

  const nextTracked = isChainDone
    ? (ALL_SIDE_QUEST_IDS.find((id) => !nextSideQuests[id].completed) ?? null)
    : questId;

  const nextProfile: PlayerProfile = {
    ...profile,
    worldExploration: {
      ...exploration,
      completedPois: nextPois,
      sideQuests: nextSideQuests,
      permanentExplorationBuffs: nextBuffs,
      activeTrackedQuestId: nextTracked,
      compassTargetCoords: nextTracked
        ? WORLD_SIDE_QUEST_CHAINS[nextTracked].stages[
            Math.min(2, nextSideQuests[nextTracked].currentStage) as 0 | 1 | 2
          ].targetCoords
        : null,
    },
    campaign: {
      ...profile.campaign,
      eggs: {
        ...profile.campaign.eggs,
        [chain.dragonId]: {
          ...prevEgg,
          cluesFound: nextClues,
          dungeonUnlocked: dungeonNowUnlocked,
        },
      },
      journal: nextJournal,
    },
  };

  return {
    profile: nextProfile,
    clueUnlocked: clueIdx,
    dungeonUnlocked: dungeonNowUnlocked && !prevEgg.dungeonUnlocked,
    rewardLabel: stage.rewardLabel,
  };
}

export function applyAltarBlessing(
  profile: PlayerProfile,
  id: 'speed' | 'crit' | 'xp'
): PlayerProfile {
  const exploration = normalizeWorldExplorationState(profile.worldExploration, profile.discoveredMaps);
  const labels = {
    speed: '+20% Velocidade de Movimento (15 min)',
    crit: '+15% Chance de Crítico (15 min)',
    xp: '+25% Ganho de XP (15 min)',
  } as const;
  const nextJournal = appendJournalEntryUnique(profile.campaign.journal, {
    id: `journal_altar_${id}_${Math.floor(Date.now() / 60000)}`,
    title: 'Juramento Selado no Altar',
    text: `Você ofereceu materiais antigos e recebeu: ${labels[id]}.`,
    category: 'historia',
    timestamp: Date.now(),
  });
  return {
    ...profile,
    worldExploration: {
      ...exploration,
      activeBlessing: {
        id,
        label: labels[id],
        expiresAt: Date.now() + 15 * 60 * 1000,
      },
      dynamicEventsCompleted: exploration.dynamicEventsCompleted + 1,
    },
    campaign: {
      ...profile.campaign,
      journal: nextJournal,
    },
  };
}

export function getActivePotionCooldownMultiplier(profile: PlayerProfile): number {
  const manaCharges = profile.economy?.activePotionBuffs?.mana ?? 0;
  const potionMult = manaCharges > 0 ? 0.85 : 1.0;
  const passives = getHeroLoadoutPassives(profile);
  const cdMult = 1 - Math.min(0.4, passives.cooldownReductionPct);
  return Math.max(0.45, +(potionMult * cdMult).toFixed(3));
}

export function getEquippedWeaponEnchantment(
  profile: PlayerProfile
): EquipmentEnchantment | null {
  const prioritySlots: EquipmentSlot[] = ['weapon', 'amulet', 'relic', 'helm', 'armor', 'boots'];
  for (const slot of prioritySlots) {
    const id = profile.equipped?.[slot];
    if (!id) continue;
    const item = profile.inventory.find((entry) => entry.instanceId === id);
    if (item?.enchantment) return item.enchantment;
  }
  return null;
}

export function grantAccountXp(
  profile: PlayerProfile,
  xpAmount: number
): { accountLevel: number; accountXp: number; leveledUp: boolean } {
  let level = profile.accountLevel;
  let xp = profile.accountXp + Math.max(0, Math.round(xpAmount));
  let leveledUp = false;

  while (xp >= getAccountXpForLevel(level)) {
    xp -= getAccountXpForLevel(level);
    level += 1;
    leveledUp = true;
  }
  return { accountLevel: level, accountXp: xp, leveledUp };
}

export function grantProfileBattlePassXp(
  profile: PlayerProfile,
  baseXp: number
): PlayerProfile {
  const res = grantBattlePassXp(profile.battlePass, baseXp);
  return {
    ...profile,
    battlePass: res.state,
  };
}

/**
 * Unlocks a Dragon Egg & its corresponding Campaign region seal directly
 * from a Battle Pass milestone while preserving already-hatched dragons.
 */
export function unlockDragonFromBattlePass(
  profile: PlayerProfile,
  dragonId: DragonId
): PlayerProfile {
  const def = DRAGON_EGG_MAP[dragonId];
  if (!def) return profile;

  const prevEgg = profile.campaign.eggs[dragonId];
  const isAlreadyHatched =
    prevEgg.status === 'hatched' || Boolean(profile.campaign.dragons[dragonId]?.unlocked);
  const nextStatus: EggStatus = isAlreadyHatched ? 'hatched' : 'found';
  const now = Date.now();

  const anyOtherIncubating = VALID_DRAGON_IDS.some(
    (id) => id !== dragonId && profile.campaign.eggs[id].isIncubating
  );

  let nextJournal = appendJournalEntryUnique(profile.campaign.journal, {
    id: `bp_dragon_seal_${dragonId}`,
    timestamp: now,
    category: 'ovo',
    title: `Selo Dracônico Resgatado: ${def.eggName}`,
    text: `O Passe de Batalha liberou o selo de ${def.regionName} e entregou ${def.eggName}, pronto para incubação no Santuário.`,
    regionId: def.regionId,
    eggId: dragonId,
  });

  nextJournal = appendJournalEntryUnique(nextJournal, {
    id: `dungeon_${def.regionId}`,
    timestamp: now,
    category: 'masmorra',
    title: `Região e Masmorra Liberadas: ${def.secretDungeonName}`,
    text: `A entrada de ${def.secretDungeonName} em ${def.regionName} foi desbloqueada pelo Selo do Passe Dracônico.`,
    regionId: def.regionId,
    eggId: dragonId,
  });

  const nextMissions = isAlreadyHatched
    ? (prevEgg.incubationMissions ?? []).map((m) => ({
        ...m,
        progress: m.target,
        claimed: true,
      }))
    : prevEgg.incubationMissions;

  return {
    ...profile,
    campaign: {
      ...profile.campaign,
      eggs: {
        ...profile.campaign.eggs,
        [dragonId]: {
          ...prevEgg,
          status: nextStatus,
          cluesFound: [0, 1, 2],
          dungeonUnlocked: true,
          guardianDefeated: true,
          foundAt: prevEgg.foundAt ?? now,
          hatchedAt: isAlreadyHatched ? prevEgg.hatchedAt ?? now : prevEgg.hatchedAt,
          incubationProgress: isAlreadyHatched
            ? prevEgg.incubationRequired
            : prevEgg.incubationProgress,
          isIncubating:
            nextStatus === 'found'
              ? prevEgg.isIncubating || !anyOtherIncubating
              : false,
          incubationMissions: nextMissions,
          serverVerified: true,
          persistenceStatus: 'server_synced',
          verificationSignature: prevEgg.verificationSignature ?? `bp_verified_${dragonId}`,
        },
      },
      journal: nextJournal,
    },
  };
}

function advanceMissionList(
  missions: DailyMission[],
  result: MatchResult
): DailyMission[] {
  return missions.map((mission) => {
    if (mission.claimed) return mission;
    let nextProgress = mission.progress;
    if (mission.type === 'kills') {
      nextProgress = Math.min(mission.target, mission.progress + result.kills);
    } else if (mission.type === 'matches_won' && result.victory) {
      nextProgress = Math.min(mission.target, mission.progress + 1);
    } else if (mission.type === 'bosses' && result.bossDefeated) {
      nextProgress = Math.min(mission.target, mission.progress + 1);
    } else if (mission.type === 'reach_level') {
      nextProgress = Math.min(
        mission.target,
        Math.max(mission.progress, result.levelReached)
      );
    } else if (mission.type === 'special_casts') {
      nextProgress = Math.min(
        mission.target,
        mission.progress + result.specialCasts
      );
    } else if (
      mission.type === 'campaign_stages' &&
      result.victory &&
      result.campaignSummary?.objectiveCompleted
    ) {
      nextProgress = Math.min(mission.target, mission.progress + 1);
    } else if (
      mission.type === 'campaign_side_quests' &&
      result.campaignSummary?.sideQuestCompleted
    ) {
      nextProgress = Math.min(mission.target, mission.progress + 1);
    } else if (mission.type === 'elites') {
      nextProgress = Math.min(
        mission.target,
        mission.progress + Math.max(0, result.elitesDefeated ?? 0)
      );
    } else if (mission.type === 'chests') {
      nextProgress = Math.min(
        mission.target,
        mission.progress + Math.max(0, result.campaignSummary?.chestsOpened ?? 0)
      );
    }
    return { ...mission, progress: nextProgress };
  });
}

export function applyMatchResultToProfile(
  profile: PlayerProfile,
  result: MatchResult
): PlayerProfile {
  const xpRes = grantAccountXp(profile, result.rewards.accountXp);
  const updatedMissions = advanceMissionList(profile.missions, result);
  const updatedWeeklyMissions = advanceMissionList(profile.weeklyMissions ?? [], result);

  // Update campaign progression: clues, incubation progress, active dragon XP, elemental essence
    const isNightmareVictory = Boolean(
      result.victory &&
        result.campaignSummary?.objectiveCompleted &&
        result.campaignSummary.difficulty === 'pesadelo'
    );
    const nightmareRankingGain = isNightmareVictory
      ? Math.max(
          0,
          Math.round(
            result.campaignSummary?.nightmareRankingBonus ??
              450 +
                (result.bossDefeated ? 450 : 0) +
                (result.campaignSummary?.stageId === 'cap7_s4' ? 600 : 0)
          )
        )
      : 0;

    const legacyBonus = getProfileLegacyBonus(profile);
    const coinsReward = Math.max(
      0,
      Math.round(result.rewards.coins * (1 + legacyBonus.globalCoinsGainPct))
    );
    const essenceReward = Math.max(
      0,
      Math.round(result.rewards.elementalEssence * (1 + legacyBonus.globalEssenceGainPct))
    );

    // XP da partida vira nível do herói de verdade (antes só acumulava).
    const heroProgress = grantHeroXp(
      profile.heroLevels[result.heroId] ?? 1,
      profile.heroXp[result.heroId] ?? 0,
      result.rewards.heroXp
    );

    let nextProfile: PlayerProfile = {
    ...profile,
    accountLevel: xpRes.accountLevel,
    accountXp: xpRes.accountXp,
    coins: profile.coins + coinsReward,
    crystals: profile.crystals + result.rewards.crystals,
    heroLevels: {
      ...profile.heroLevels,
      [result.heroId]: heroProgress.level,
    },
    heroXp: {
      ...profile.heroXp,
      [result.heroId]: heroProgress.xp,
    },
    missions: updatedMissions,
    weeklyMissions: updatedWeeklyMissions,
    stats: {
      matchesPlayed: profile.stats.matchesPlayed + 1,
      matchesWon: profile.stats.matchesWon + (result.victory ? 1 : 0),
      totalKills: profile.stats.totalKills + result.kills,
      bossesDefeated: profile.stats.bossesDefeated + (result.bossDefeated ? 1 : 0),
      highestLevel: Math.max(profile.stats.highestLevel, result.levelReached),
      totalDamageDealt: profile.stats.totalDamageDealt + Math.round(result.damageDealt),
      bestSurvivalSec: result.isSurvival
        ? Math.max(profile.stats.bestSurvivalSec ?? 0, Math.round(result.durationPlayedSec))
        : profile.stats.bestSurvivalSec ?? 0,
      bestSurvivalKills: result.isSurvival
        ? Math.max(profile.stats.bestSurvivalKills ?? 0, result.kills)
        : profile.stats.bestSurvivalKills ?? 0,
      nightmareClears: (profile.stats.nightmareClears ?? 0) + (isNightmareVictory ? 1 : 0),
      nightmareBossClears:
        (profile.stats.nightmareBossClears ?? 0) +
        (isNightmareVictory && result.bossDefeated ? 1 : 0),
      nightmareRankingPoints:
        (profile.stats.nightmareRankingPoints ?? 0) + nightmareRankingGain,
    },
    matchHistory: [
      {
        id: `match_${Date.now()}`,
        timestamp: Date.now(),
        heroId: result.heroId,
        mapId: result.mapId,
        victory: result.victory,
        bossDefeated: result.bossDefeated,
        kills: result.kills,
        levelReached: result.levelReached,
        durationPlayedSec: Math.round(result.durationPlayedSec),
        coinsEarned: coinsReward,
        crystalsEarned: result.rewards.crystals,
        eggDiscoveredId: result.expeditionSummary?.eggCollected && !result.expeditionSummary.eggAlreadyOwnedBeforeMatch
          ? result.expeditionSummary.eggId
          : result.campaignSummary?.unlockedDragonEggId ?? null,
        campaignStageId: result.campaignSummary?.stageId ?? null,
      },
      ...profile.matchHistory,
    ].slice(0, 20),
    campaign: {
      ...profile.campaign,
      elementalEssence:
        profile.campaign.elementalEssence + essenceReward,
      ancestralFragments:
        (profile.campaign.ancestralFragments ?? 0) +
        Math.max(
          0,
          result.rewards.ancestralFragments ??
            1 +
              (result.victory ? 1 : 0) +
              (result.bossDefeated ? 1 : 0) +
              (result.kills >= 40 ? 1 : 0)
        ),
    },
  };

  // Record expedition clues & egg discovery if played in a Campaign Region
  if (result.expeditionSummary) {
    const exp = result.expeditionSummary;
    const def = DRAGON_EGG_MAP[exp.eggId];
    const prevEgg = nextProfile.campaign.eggs[exp.eggId];
    const mergedClues = Array.from(
      new Set([...prevEgg.cluesFound, ...exp.cluesFoundIndices])
    ).sort((a, b) => a - b);

    let nextJournal = nextProfile.campaign.journal;
    const now = Date.now();
    for (const idx of exp.cluesFoundIndices) {
      const clue = def.clues[idx];
      if (clue) {
        nextJournal = appendJournalEntryUnique(nextJournal, {
          id: `clue_${exp.regionId}_${idx}`,
          timestamp: now,
          category: 'pista',
          title: `${def.regionName} — ${clue.title}`,
          text: clue.excerpt,
          regionId: exp.regionId,
          eggId: exp.eggId,
        });
      }
    }

    if (exp.dungeonUnlocked) {
      nextJournal = appendJournalEntryUnique(nextJournal, {
        id: `dungeon_${exp.regionId}`,
        timestamp: now,
        category: 'masmorra',
        title: `Masmorra Secreta Revelada: ${def.secretDungeonName}`,
        text: `As três pistas antigas revelaram a entrada da ${def.secretDungeonName} em ${def.regionName}.`,
        regionId: exp.regionId,
        eggId: exp.eggId,
      });
    }

    if (exp.guardianDefeated) {
      nextJournal = appendJournalEntryUnique(nextJournal, {
        id: `guardian_${exp.regionId}`,
        timestamp: now,
        category: 'guardiao',
        title: `${def.guardianName} Derrotado`,
        text: `${def.guardianName} foi vencido em ${def.secretDungeonName}, liberando o altar do ovo.`,
        regionId: exp.regionId,
        eggId: exp.eggId,
      });
    }

    nextProfile = {
      ...nextProfile,
      campaign: {
        ...nextProfile.campaign,
        eggs: {
          ...nextProfile.campaign.eggs,
          [exp.eggId]: {
            ...prevEgg,
            cluesFound: mergedClues,
            dungeonUnlocked: prevEgg.dungeonUnlocked || exp.dungeonUnlocked,
            guardianDefeated: prevEgg.guardianDefeated || exp.guardianDefeated,
          },
        },
        journal: nextJournal,
      },
    };

    const isRepeatEgg =
      exp.eggCollected &&
      (exp.eggAlreadyOwnedBeforeMatch ??
        prevEgg.status !== 'not_found');
    if (isRepeatEgg) {
      // Ovo só na 1ª vez: repetição gera a essência daquele dragão
      // (material em professions.materials, sem chave nova no save).
      nextProfile = {
        ...nextProfile,
        professions: grantDragonEssence(
          normalizeProfessionState(nextProfile.professions),
          exp.eggId,
          1
        ),
      };
    } else if (exp.eggCollected) {
      nextProfile = recordEggDiscoveryInProfile(nextProfile, {
        eggId: exp.eggId,
        regionId: exp.regionId,
        cluesFoundIndices: mergedClues,
        serverVerified: exp.serverVerified,
        verificationSignature: exp.verificationSignature,
      });
    }
  }

  // Advance active incubating egg & incubation missions from real gameplay activities
  {
    const updatedEggs = { ...nextProfile.campaign.eggs };
    let eggsChanged = false;
    for (const id of VALID_DRAGON_IDS) {
      const egg = updatedEggs[id];
      const dragon = nextProfile.campaign.dragons[id];
      if (egg.status !== 'found' || dragon?.unlocked) continue;

      let nextProgress = egg.incubationProgress;
      if (egg.isIncubating && result.rewards.incubationGain > 0) {
        nextProgress = Math.min(
          egg.incubationRequired,
          egg.incubationProgress + result.rewards.incubationGain
        );
        eggsChanged = true;
      }

      const missions = Array.isArray(egg.incubationMissions)
        ? egg.incubationMissions
        : createDefaultIncubationMissions(id);

      const nextMissions = missions.map((mission) => {
        if (mission.claimed || mission.progress >= mission.target) return mission;
        let delta = 0;
        if (mission.kind === 'kills') {
          delta = Math.max(0, result.kills);
        } else if (mission.kind === 'matches') {
          delta = 1;
        } else if (mission.kind === 'bosses' && result.bossDefeated) {
          delta = 1;
        }
        if (delta <= 0) return mission;
        eggsChanged = true;
        return {
          ...mission,
          progress: Math.min(mission.target, mission.progress + delta),
        };
      });

      updatedEggs[id] = {
        ...egg,
        incubationProgress: nextProgress,
        incubationMissions: nextMissions,
      };
    }

    if (eggsChanged) {
      nextProfile = {
        ...nextProfile,
        campaign: {
          ...nextProfile.campaign,
          eggs: updatedEggs,
        },
      };
    }
  }

  // Grant Companion Dragon XP if an active dragon accompanied the hero
  const activeId = nextProfile.campaign.activeDragonId;
  if (activeId && result.rewards.dragonXp > 0) {
    const prevDragon = nextProfile.campaign.dragons[activeId];
    if (prevDragon && prevDragon.unlocked) {
      const { dragon } = grantDragonXp(prevDragon, result.rewards.dragonXp);
      nextProfile = {
        ...nextProfile,
        campaign: {
          ...nextProfile.campaign,
          dragons: {
            ...nextProfile.campaign.dragons,
            [activeId]: {
              ...dragon,
              totalKillsAssisted:
                dragon.totalKillsAssisted + Math.max(1, Math.floor(result.kills * 0.35)),
            },
          },
        },
      };
    }
  }

  // Consume 1 match charge from active potion buffs & award crafting material drops
  {
    const prevEconomy = normalizeEconomyState(nextProfile.economy);
    const nextBuffs: EconomyState['activePotionBuffs'] = {};
    for (const key of ['heal', 'strength', 'speed', 'resistance', 'mana'] as const) {
      const rem = (prevEconomy.activePotionBuffs[key] ?? 0) - 1;
      if (rem > 0) nextBuffs[key] = rem;
    }

    const nextBag: Record<string, number> = { ...prevEconomy.bag };
    const oreDrop = Math.max(1, Math.min(5, Math.floor(result.kills / 12) + 1));
    const leatherDrop = Math.max(1, Math.min(4, Math.floor(result.kills / 16) + (result.victory ? 1 : 0)));
    nextBag['mat_dark_ore'] = Math.min(999, (nextBag['mat_dark_ore'] ?? 0) + oreDrop);
    nextBag['mat_monster_leather'] = Math.min(999, (nextBag['mat_monster_leather'] ?? 0) + leatherDrop);

    if (result.victory || result.kills >= 25) {
      nextBag['mat_magic_crystal'] = Math.min(999, (nextBag['mat_magic_crystal'] ?? 0) + 1);
    }
    if (result.bossDefeated) {
      nextBag['mat_boss_core'] = Math.min(999, (nextBag['mat_boss_core'] ?? 0) + 1);
    }

    // Persist villain loot drops (Elites, Mini-Bosses, Egg Guardians, Main Bosses)
    const nextInventory = [...nextProfile.inventory];
    let bonusFragments = 0;
    let bonusEssence = 0;
    const maxEqSlots = prevEconomy.maxEquipmentSlots || DEFAULT_MAX_EQUIPMENT_SLOTS;

    if (Array.isArray(result.lootDrops) && result.lootDrops.length > 0) {
      for (const drop of result.lootDrops) {
        if (drop.kind === 'equipment') {
          const tpl = EQUIPMENT_TEMPLATE_MAP[drop.itemId];
          if (tpl && nextInventory.length < maxEqSlots) {
            nextInventory.push(instantiateEquipment(tpl, 1));
          } else if (tpl) {
            // Inventory full: convert overflow equipment into fair gold compensation so loot is never lost
            nextProfile = {
              ...nextProfile,
              coins: nextProfile.coins + 85,
            };
          }
        } else if (drop.kind === 'bag') {
          nextBag[drop.itemId] = Math.min(
            999,
            (nextBag[drop.itemId] ?? 0) + Math.max(1, drop.quantity)
          );
        } else if (drop.kind === 'fragment') {
          bonusFragments += Math.max(1, drop.quantity);
        } else if (drop.kind === 'essence') {
          bonusEssence += Math.max(1, drop.quantity);
        }
      }
    }

    // Award Seasonal Battle Pass XP automatically upon match completion (+25% if Premium, +35 Pesadelo bonus)
    const matchBpBaseXp =
      45 +
      Math.min(85, Math.floor(result.kills * 0.7)) +
      (result.victory ? 45 : 15) +
      (result.bossDefeated ? 50 : 0) +
      (result.campaignSummary?.objectiveCompleted ? 35 : 0) +
      (result.victory && result.campaignSummary?.difficulty === 'pesadelo' ? 35 : 0);
    const bpProgress = grantBattlePassXp(nextProfile.battlePass, matchBpBaseXp);

    // Add crafting materials collected during campaign stage
    if (result.campaignSummary?.materialsCollected?.length) {
      for (const mat of result.campaignSummary.materialsCollected) {
        nextBag[mat.itemId] = Math.min(
          999,
          (nextBag[mat.itemId] ?? 0) + Math.max(1, mat.quantity)
        );
      }
    }

    nextProfile = {
      ...nextProfile,
      inventory: nextInventory,
      battlePass: bpProgress.state,
      campaign: {
        ...nextProfile.campaign,
        ancestralFragments: (nextProfile.campaign.ancestralFragments ?? 0) + bonusFragments,
        elementalEssence: nextProfile.campaign.elementalEssence + bonusEssence,
      },
      economy: {
        ...prevEconomy,
        bag: nextBag,
        activePotionBuffs: nextBuffs,
      },
    };
  }

  // Record Narrative Campaign stage clear, journal entry, and Dragon Egg unlocks (Chapters 2..6 Stage 4)
  if (result.victory && result.campaignSummary?.objectiveCompleted) {
    const cs = result.campaignSummary;
    const stageDef = CAMPAIGN_STAGE_MAP[cs.stageId];
    const prevNarrative = normalizeNarrativeCampaignState(nextProfile.campaign.narrative);
    const prevRec = prevNarrative.completedStages[cs.stageId];
    const now = Date.now();
    const diffs = new Set<typeof cs.difficulty>(prevRec?.completedDifficulties ?? []);
    diffs.add(cs.difficulty);

    const nextCompletedStages = {
      ...prevNarrative.completedStages,
      [cs.stageId]: {
        stageId: cs.stageId,
        completedDifficulties: Array.from(diffs),
        firstClearedAt: prevRec?.firstClearedAt ?? now,
        lastClearedAt: now,
        clearCount: (prevRec?.clearCount ?? 0) + 1,
        bestTimeSec: prevRec
          ? Math.min(prevRec.bestTimeSec, Math.max(1, Math.round(result.durationPlayedSec)))
          : Math.max(1, Math.round(result.durationPlayedSec)),
        sideQuestCompleted: Boolean(prevRec?.sideQuestCompleted || cs.sideQuestCompleted),
      },
    };

    const nextAzrakDefeated = prevNarrative.azrakDefeated || cs.stageId === 'cap7_s4';
    const allFiveAwakened = VALID_DRAGON_IDS.every(
      (id) => nextProfile.campaign.dragons[id]?.unlocked
    );
    const nextNightmareUnlocked =
      prevNarrative.nightmareUnlocked || nextAzrakDefeated || allFiveAwakened;
    const nextStageId = cs.unlockedNextStageId && CAMPAIGN_STAGE_MAP[cs.unlockedNextStageId]
      ? cs.unlockedNextStageId
      : prevNarrative.selectedStageId;
    const nextChapterId =
      nextStageId && CAMPAIGN_STAGE_MAP[nextStageId]
        ? CAMPAIGN_STAGE_MAP[nextStageId].chapterId
        : prevNarrative.selectedChapterId;

    let nextJournal = nextProfile.campaign.journal;
    if (stageDef) {
      nextJournal = appendJournalEntryUnique(nextJournal, {
        id: `camp_stage_${stageDef.id}`,
        timestamp: now,
        category: 'historia',
        title: `${cs.chapterTitle} — ${stageDef.name}`,
        text: stageDef.victoryDialogues[0]?.text ?? stageDef.description,
      });
    }

    const nextNarrativeDraft: NarrativeCampaignState = {
      ...prevNarrative,
      selectedChapterId: nextChapterId,
      selectedStageId: nextStageId,
      completedStages: nextCompletedStages,
      nightmareUnlocked: nextNightmareUnlocked,
      azrakDefeated: nextAzrakDefeated,
      lastSyncedAt: now,
    };
    const prevSeason2Eval = evaluateSeason2Unlock(prevNarrative, nextProfile.season2);
    const nextSeason2Eval = evaluateSeason2Unlock(nextNarrativeDraft, nextProfile.season2);
    const nextSeason1CompletedAt = nextSeason2Eval.unlocked
      ? prevNarrative.season1CompletedAt ?? nextProfile.season2?.season1CompletedAt ?? now
      : null;

    if (!prevSeason2Eval.unlocked && nextSeason2Eval.unlocked) {
      nextJournal = appendJournalEntryUnique(nextJournal, {
        id: 'season2_unlocked_official',
        timestamp: now,
        category: 'historia',
        title: SEASON2_UNLOCK_NOTIFICATION_TITLE,
        text: SEASON2_UNLOCK_NOTIFICATION_BODY,
      });
    }

    const baseS2 = nextProfile.season2 ?? createDefaultSeason2PlayerState();
    nextProfile = {
      ...nextProfile,
      campaign: {
        ...nextProfile.campaign,
        journal: nextJournal,
        narrative: {
          ...nextNarrativeDraft,
          season1CompletedAt: nextSeason1CompletedAt,
          season2Unlocked: nextSeason2Eval.unlocked,
        },
      },
      season2: {
        ...baseS2,
        season1CompletedAt: nextSeason1CompletedAt,
        season2Unlocked: nextSeason2Eval.unlocked,
      },
    };

    if (cs.unlockedDragonEggId) {
      const eggDef = DRAGON_EGG_MAP[cs.unlockedDragonEggId];
      if (eggDef) {
        nextProfile = recordEggDiscoveryInProfile(nextProfile, {
          eggId: cs.unlockedDragonEggId,
          regionId: eggDef.regionId,
          cluesFoundIndices: [0, 1, 2],
          serverVerified: Boolean(cs.serverVerified),
          verificationSignature: cs.completionSignature,
        });
      }
    }
  }

  // Fase 1 da estratégia: contratos das cidades avançam com a partida.
  return advanceDailyObjective(nextProfile, result);
}
