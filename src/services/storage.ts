import {
  createDefaultBattlePassState,
  grantBattlePassXp,
  normalizeBattlePassState,
} from '../data/battlePass';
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
  EQUIPMENT_TEMPLATE_MAP,
  getEquipmentEffectiveBonuses,
  instantiateEquipment,
} from '../data/equipment';
import { getHeroEffectiveStats, HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import {
  createEmptySkillTrees,
  createWeeklyMissions,
  getHeroSkillTreeBonuses,
  getIsoWeekKey,
  HERO_SKILL_TREES,
  TITLE_MAP,
} from '../data/progression';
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
  EquipmentEnchantment,
  EquipmentItem,
  HeroId,
  HeroStats,
  IncubationMission,
  JournalEntry,
  MarketTransaction,
  MatchResult,
  PlayerProfile,
} from '../types/game';

const STORAGE_KEY = 'darkoria_player_profile_v1';
const CURRENT_SCHEMA_VERSION = 2;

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
  return Math.round(180 * Math.pow(1.32, Math.max(0, level - 1)));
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
    maxEquipmentSlots: 60,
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
      20,
      Math.min(200, Math.floor(Number(rawEconomy.maxEquipmentSlots) || 60))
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
    unlockedHeroes: ['kael', 'lunara'],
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
      performanceMode: 'high',
      targetFps: 60,
      resolutionScale: 1.0,
      bloomEnabled: true,
      shadowsEnabled: true,
      showFpsCounter: false,
      matchDurationSec: 180,
      autoLevelUp: false,
    },
    campaign: createDefaultCampaignState(playerId),
    economy: createDefaultEconomyState(),
    battlePass: createDefaultBattlePassState(),
  };
}

function normalizeCampaignState(
  rawCampaign: Partial<CampaignState> | undefined,
  playerId: string
): CampaignState {
  const fallback = createDefaultCampaignState(playerId);
  if (!rawCampaign || typeof rawCampaign !== 'object') return fallback;

  const eggs = {} as Record<DragonId, EggProgressState>;
  const dragons = {} as Record<DragonId, CompanionDragonState>;

  for (const id of VALID_DRAGON_IDS) {
    const def = DRAGON_EGG_MAP[id];
    const rawEgg = rawCampaign.eggs?.[id];
    const status =
      rawEgg?.status === 'hatched'
        ? 'hatched'
        : rawEgg?.status === 'found'
          ? 'found'
          : 'not_found';

    const cluesFound = Array.isArray(rawEgg?.cluesFound)
      ? Array.from(
          new Set(
            rawEgg.cluesFound.filter(
              (n): n is number => typeof n === 'number' && n >= 0 && n <= 2
            )
          )
        ).sort((a, b) => a - b)
      : [];

    const incubationRequired = def.incubationRequired;
    const incubationProgress = Math.max(
      0,
      Math.min(
        incubationRequired,
        Math.round(Number(rawEgg?.incubationProgress) || 0)
      )
    );

    const defaultMissions = createDefaultIncubationMissions(id);
    const rawMissionList = Array.isArray(rawEgg?.incubationMissions)
      ? rawEgg.incubationMissions
      : [];
    const normalizedMissions: IncubationMission[] = defaultMissions.map((defMission) => {
      const saved = rawMissionList.find((m) => m && m.id === defMission.id);
      if (!saved) return defMission;
      return {
        ...defMission,
        progress: Math.max(
          0,
          Math.min(defMission.target, Math.floor(Number(saved.progress) || 0))
        ),
        claimed: Boolean(saved.claimed),
      };
    });

    const persistenceStatus: DragonPersistenceStatus =
      rawEgg?.persistenceStatus === 'server_synced' || Boolean(rawEgg?.serverVerified)
        ? 'server_synced'
        : 'local_offline';

    eggs[id] = {
      eggId: id,
      status,
      cluesFound,
      dungeonUnlocked: Boolean(rawEgg?.dungeonUnlocked) || cluesFound.length >= 3 || status !== 'not_found',
      guardianDefeated: Boolean(rawEgg?.guardianDefeated) || status !== 'not_found',
      foundAt: typeof rawEgg?.foundAt === 'number' ? rawEgg.foundAt : null,
      hatchedAt: typeof rawEgg?.hatchedAt === 'number' ? rawEgg.hatchedAt : null,
      incubationProgress: status === 'hatched' ? incubationRequired : incubationProgress,
      incubationRequired,
      isIncubating: status === 'found' && Boolean(rawEgg?.isIncubating),
      incubationMissions: normalizedMissions,
      ownerPlayerId:
        typeof rawEgg?.ownerPlayerId === 'string' && rawEgg.ownerPlayerId.trim()
          ? rawEgg.ownerPlayerId
          : playerId,
      serverVerified: Boolean(rawEgg?.serverVerified),
      persistenceStatus,
      verificationSignature:
        typeof rawEgg?.verificationSignature === 'string'
          ? rawEgg.verificationSignature
          : undefined,
    };

    const rawDragon = rawCampaign.dragons?.[id];
    const unlocked = status === 'hatched' || Boolean(rawDragon?.unlocked);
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

  return {
    eggs,
    dragons,
    activeDragonId,
    elementalEssence: Math.max(0, Math.floor(Number(rawCampaign.elementalEssence) || 0)),
    ancestralFragments,
    journal,
    fiveDragonsMasteryClaimed: Boolean(rawCampaign.fiveDragonsMasteryClaimed),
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

  const inventory: EquipmentItem[] = Array.isArray(raw.inventory)
    ? raw.inventory.filter(
        (item) =>
          item &&
          typeof item.instanceId === 'string' &&
          typeof item.name === 'string' &&
          (item.slot === 'weapon' || item.slot === 'armor' || item.slot === 'relic')
      )
    : fallback.inventory;

  const validItemIds = new Set(inventory.map((i) => i.instanceId));
  const equipped = {
    weapon:
      raw.equipped?.weapon && validItemIds.has(raw.equipped.weapon)
        ? raw.equipped.weapon
        : null,
    armor:
      raw.equipped?.armor && validItemIds.has(raw.equipped.armor)
        ? raw.equipped.armor
        : null,
    relic:
      raw.equipped?.relic && validItemIds.has(raw.equipped.relic)
        ? raw.equipped.relic
        : null,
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

  const duration = raw.settings?.matchDurationSec;
  const safeDuration: 120 | 180 | 300 =
    duration === 120 || duration === 180 || duration === 300 ? duration : 180;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    playerId,
    playerName:
      typeof raw.playerName === 'string' && raw.playerName.trim()
        ? raw.playerName.slice(0, 24)
        : fallback.playerName,
    accountLevel: Math.max(1, Number(raw.accountLevel) || 1),
    accountXp: Math.max(0, Number(raw.accountXp) || 0),
    coins: Math.max(0, Math.floor(Number(raw.coins) ?? fallback.coins)),
    crystals: Math.max(0, Math.floor(Number(raw.crystals) ?? fallback.crystals)),
    selectedHeroId,
    selectedMapId,
    selectedGameMode: raw.selectedGameMode === 'survival' ? 'survival' : 'darkoria_hunt',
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
    missions: shouldResetMissions ? createDailyMissions() : raw.missions!,
    lastMissionResetDate: today,
    weeklyMissions: shouldResetWeekly ? createWeeklyMissions() : raw.weeklyMissions!,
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
            : 'high',
      targetFps: raw.settings?.targetFps === 30 ? 30 : 60,
      resolutionScale:
        raw.settings?.resolutionScale === 0.75
          ? 0.75
          : raw.settings?.resolutionScale === 1.25
            ? 1.25
            : 1.0,
      bloomEnabled:
        typeof raw.settings?.bloomEnabled === 'boolean'
          ? raw.settings.bloomEnabled
          : raw.settings?.performanceMode !== 'mobile_eco',
      shadowsEnabled:
        typeof raw.settings?.shadowsEnabled === 'boolean'
          ? raw.settings.shadowsEnabled
          : raw.settings?.performanceMode !== 'mobile_eco',
      showFpsCounter:
        typeof raw.settings?.showFpsCounter === 'boolean'
          ? raw.settings.showFpsCounter
          : false,
      matchDurationSec: safeDuration,
      autoLevelUp:
        typeof raw.settings?.autoLevelUp === 'boolean'
          ? raw.settings.autoLevelUp
          : false,
    },
    campaign: normalizeCampaignState(raw.campaign, playerId),
    economy: normalizeEconomyState(raw.economy),
    battlePass: normalizeBattlePassState(raw.battlePass),
  };
}

const STORAGE_BACKUP_KEY = 'darkoria_player_profile_backup_v1';

class LocalStoragePlayerRepository implements IPlayerRepository {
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
      return normalized;
    } catch {
      try {
        const backupStr = window.localStorage.getItem(STORAGE_BACKUP_KEY);
        if (backupStr) {
          const parsedBackup = JSON.parse(backupStr) as Partial<PlayerProfile>;
          return normalizeProfile(parsedBackup);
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
      window.localStorage.setItem(STORAGE_KEY, serialized);
      window.localStorage.setItem(STORAGE_BACKUP_KEY, serialized);
    } catch {
      // Storage quota or private browsing fallback — keep runtime state safe
    }
  }

  public resetProfile(): PlayerProfile {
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

export function getCombinedHeroCombatStats(
  profile: PlayerProfile,
  heroId: HeroId
): HeroStats {
  const heroLevel = profile.heroLevels[heroId] ?? 1;
  const base = getHeroEffectiveStats(heroId, heroLevel);

  const equippedIds = [
    profile.equipped.weapon,
    profile.equipped.armor,
    profile.equipped.relic,
  ].filter(Boolean) as string[];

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

  // Apply Phase 1 Completion Milestone ("Mestre dos Cinco Dragões"): permanent +10% to all attributes
  if (profile.campaign?.fiveDragonsMasteryClaimed) {
    damagePct += 0.10;
    maxHpPct += 0.10;
    attackSpeedPct += 0.10;
    moveSpeedPct += 0.10;
    critChancePct += 0.10;
    armorPct += 0.10;
  }

  return {
    maxHp: Math.round(base.maxHp * (1 + maxHpPct)),
    damage: Math.round(base.damage * (1 + damagePct)),
    attackSpeed: +(base.attackSpeed * (1 + attackSpeedPct)).toFixed(2),
    moveSpeed: Math.round(base.moveSpeed * (1 + moveSpeedPct)),
    range: base.range,
    critChance: Math.min(0.85, +(base.critChance + critChancePct).toFixed(3)),
    armor: Math.min(0.65, +(base.armor + armorPct).toFixed(3)),
  };
}

export function getActivePotionCooldownMultiplier(profile: PlayerProfile): number {
  const manaCharges = profile.economy?.activePotionBuffs?.mana ?? 0;
  return manaCharges > 0 ? 0.85 : 1.0;
}

export function getEquippedWeaponEnchantment(
  profile: PlayerProfile
): EquipmentEnchantment | null {
  const weaponId = profile.equipped?.weapon;
  if (!weaponId) return null;
  const item = profile.inventory.find((entry) => entry.instanceId === weaponId);
  return item?.enchantment ?? null;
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
  const nextStatus = prevEgg.status === 'hatched' ? 'hatched' : 'found';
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
          isIncubating:
            nextStatus === 'found'
              ? prevEgg.isIncubating || !anyOtherIncubating
              : false,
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
  let nextProfile: PlayerProfile = {
    ...profile,
    accountLevel: xpRes.accountLevel,
    accountXp: xpRes.accountXp,
    coins: profile.coins + result.rewards.coins,
    crystals: profile.crystals + result.rewards.crystals,
    heroXp: {
      ...profile.heroXp,
      [result.heroId]: (profile.heroXp[result.heroId] ?? 0) + result.rewards.heroXp,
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
        coinsEarned: result.rewards.coins,
        crystalsEarned: result.rewards.crystals,
        eggDiscoveredId: result.expeditionSummary?.eggCollected
          ? result.expeditionSummary.eggId
          : null,
      },
      ...profile.matchHistory,
    ].slice(0, 20),
    campaign: {
      ...profile.campaign,
      elementalEssence:
        profile.campaign.elementalEssence + Math.max(0, result.rewards.elementalEssence),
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

    if (exp.eggCollected) {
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
      if (egg.status !== 'found') continue;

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
    const maxEqSlots = prevEconomy.maxEquipmentSlots || 36;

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

    // Award Seasonal Battle Pass XP automatically upon match completion (+25% if Premium)
    const matchBpBaseXp =
      45 +
      Math.min(85, Math.floor(result.kills * 0.7)) +
      (result.victory ? 45 : 15) +
      (result.bossDefeated ? 50 : 0);
    const bpProgress = grantBattlePassXp(nextProfile.battlePass, matchBpBaseXp);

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

  return nextProfile;
}
