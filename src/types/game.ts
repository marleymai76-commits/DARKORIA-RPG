export type ScreenId =
  | 'splash'
  | 'menu'
  | 'characters'
  | 'maps'
  | 'gameplay'
  | 'result'
  | 'inventory'
  | 'shop'
  | 'missions'
  | 'profile'
  | 'campaign'
  | 'world_map'
  | 'treasures'
  | 'dragons'
  | 'journal'
  | 'multiplayer'
  | 'battle_pass';

export type HeroId = 'kael' | 'lunara' | 'morvan' | 'ryker' | 'theron';

export type DragonId = 'ignar' | 'glacius' | 'noxar' | 'sylvara' | 'aetherion';

export type DragonElement = 'fogo' | 'gelo' | 'sombras' | 'natureza' | 'luz';

export type DragonEvolutionStage =
  | 'filhote'
  | 'jovem'
  | 'adulto'
  | 'ancestral'
  | 'lendario';

export type EggStatus = 'not_found' | 'found' | 'hatched';

export type AttackArchetype =
  | 'melee_cleave'
  | 'ranged_arrow'
  | 'magic_orb'
  | 'fast_daggers'
  | 'holy_hammer';

export interface HeroStats {
  maxHp: number;
  damage: number;
  attackSpeed: number; // attacks per second
  moveSpeed: number; // px per second
  range: number; // px
  critChance: number; // 0..1
  armor: number; // flat damage reduction % (0..0.6)
}

export interface HeroSkillDefinition {
  slot: 1 | 2 | 3 | 'ultimate';
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  cooldown: number; // seconds
  color: string;
}

export interface HeroDefinition {
  id: HeroId;
  name: string;
  title: string;
  role: string;
  description: string;
  portraitUrl: string;
  accentColor: string;
  secondaryColor: string;
  archetype: AttackArchetype;
  baseStats: HeroStats;
  growthPerLevel: {
    maxHp: number;
    damage: number;
  };
  specialSkill: {
    name: string;
    description: string;
    cooldown: number; // seconds
  };
  skills: [
    HeroSkillDefinition,
    HeroSkillDefinition,
    HeroSkillDefinition,
    HeroSkillDefinition,
  ];
  unlockCostCoins: number;
  unlockCostCrystals: number;
  starterUnlocked: boolean;
}

export type MonsterTypeId =
  | 'goblin'
  | 'skeleton'
  | 'shadow_wolf'
  | 'giant_spider'
  | 'orc'
  | 'demon'
  | 'gargoyle'
  | 'zombie'
  | 'elemental'
  | 'shadow_creature';

export type BossId =
  | 'drakor'
  | 'malgrath'
  | 'vorax'
  | 'pyrox'
  | 'kryon'
  | 'umbrax'
  | 'thornax'
  | 'solaris';

export interface MonsterDefinition {
  id: MonsterTypeId;
  name: string;
  hp: number;
  damage: number;
  speed: number;
  radius: number;
  xpValue: number;
  coinDropChance: number;
  minWaveSec: number; // earliest match second it can spawn
  behavior: 'chase' | 'fast_lunge' | 'ranged' | 'phase' | 'swoop';
  attackRange?: number;
  fireCooldown?: number;
  primaryColor: string;
  accentColor: string;
}

export type EnemyCategory =
  | 'comum'
  | 'elite'
  | 'mini_chefe'
  | 'chefe_masmorra'
  | 'chefe_lendario';

export type EliteModifierId =
  | 'frenetico'
  | 'blindado'
  | 'venenoso'
  | 'flamejante'
  | 'congelante'
  | 'vampirico'
  | 'sombrio';

export interface MatchLootDrop {
  id: string;
  kind: 'equipment' | 'bag' | 'essence' | 'fragment';
  itemId: string; // equipment templateId or market bag itemId
  name: string;
  rarity: ItemRarity;
  quantity: number;
  sourceName: string;
  sourceCategory: EnemyCategory;
  serverVerified?: boolean;
}

export interface BossDefinition {
  id: BossId;
  name: string;
  title: string;
  description: string;
  hp: number;
  damage: number;
  speed: number;
  radius: number;
  xpValue: number;
  primaryColor: string;
  accentColor: string;
  glowColor: string;
  abilityNames: string[];
  visualArchetype?: 'dragon' | 'necromancer' | 'colossus';
}

export type CampaignRegionId =
  | 'lost_volcano'
  | 'frozen_valley'
  | 'shadow_forest'
  | 'ancestral_forest'
  | 'celestial_temple';

export type MapId =
  | 'cursed_forest'
  | 'abyssal_cavern'
  | 'eldoria_ruins'
  | 'deep_dungeon'
  | CampaignRegionId;

export type GameModeId =
  | 'darkoria_hunt'
  | 'campaign_expedition'
  | 'boss_hunt'
  | 'dungeon'
  | 'survival'
  | 'multiplayer';

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  bossId: BossId;
  difficulty: 'Normal' | 'Difícil' | 'Muito Difícil' | 'Pesadelo';
  rewardMultiplier: number;
  groundBase: string;
  groundAccent: string;
  gridColor: string;
  obstaclePrimary: string;
  obstacleSecondary: string;
  ambientGlow: string;
  obstacleStyle: 'forest' | 'cavern' | 'ruins' | 'dungeon';
  isCampaignRegion?: boolean;
  eggId?: DragonId;
}

export interface GameModeDefinition {
  id: GameModeId;
  name: string;
  description: string;
  available: boolean;
  plannedNote?: string;
}

export type EvolutionRarity = 'comum' | 'raro' | 'epico';

export type EvolutionEffectType =
  | 'damage'
  | 'attack_speed'
  | 'move_speed'
  | 'max_hp'
  | 'range'
  | 'multi_shot'
  | 'special_mastery'
  | 'crit_strike'
  | 'vampirism'
  | 'runic_shield';

export interface EvolutionDefinition {
  id: string;
  effect: EvolutionEffectType;
  name: string;
  description: string;
  rarity: EvolutionRarity;
  value: number;
  maxStacks: number;
  accentColor: string;
}

export type EquipmentSlot = 'weapon' | 'armor' | 'relic';

export type EquipmentSubType =
  | 'sword'
  | 'legendary_sword'
  | 'bow'
  | 'staff'
  | 'dagger'
  | 'two_handed'
  | 'helmet'
  | 'chestplate'
  | 'greaves'
  | 'boots'
  | 'gloves'
  | 'shield'
  | 'relic';

export type ItemRarity =
  | 'comum'
  | 'incomum'
  | 'raro'
  | 'epico'
  | 'lendario'
  | 'mitico'
  | 'ancestral';

export type EnchantmentElement =
  | 'fogo'
  | 'gelo'
  | 'sombras'
  | 'natureza'
  | 'luz'
  | 'arcano'
  | 'vampirico';

export interface EquipmentEnchantment {
  element: EnchantmentElement;
  tier: number; // 1..5
  label: string;
  bonusPct: number;
}

export interface EquipmentStatsBonus {
  damagePct?: number;
  maxHpPct?: number;
  moveSpeedPct?: number;
  attackSpeedPct?: number;
  critChancePct?: number;
  armorPct?: number;
}

export interface EquipmentItem {
  instanceId: string;
  templateId: string;
  name: string;
  slot: EquipmentSlot;
  subType?: EquipmentSubType;
  rarity: ItemRarity;
  level: number;
  description: string;
  bonuses: EquipmentStatsBonus;
  enchantment?: EquipmentEnchantment;
  isQuestUnique?: boolean;
}

export type MarketCategory =
  | 'weapons'
  | 'armor'
  | 'potions'
  | 'materials'
  | 'dragons'
  | 'special';

export type MarketCurrency = 'coins' | 'crystals';

export type BagItemKind =
  | 'potion'
  | 'material'
  | 'dragon_item'
  | 'special'
  | 'recipe'
  | 'quest_unique';

export interface MarketTransaction {
  id: string;
  timestamp: number;
  kind: 'buy' | 'sell' | 'buyback' | 'craft' | 'upgrade' | 'enchant' | 'combine' | 'daily';
  itemId: string;
  itemName: string;
  rarity: ItemRarity;
  quantity: number;
  currency: MarketCurrency;
  totalAmount: number;
  serverVerified: boolean;
}

export interface BuybackEntry {
  id: string;
  soldAt: number;
  kind: 'equipment' | 'bag';
  itemName: string;
  rarity: ItemRarity;
  quantity: number;
  buybackPriceCoins: number;
  equipmentSnapshot?: EquipmentItem;
  bagItemId?: string;
}

export interface EconomyState {
  bag: Record<string, number>;
  unlockedRecipes: string[];
  marketHistory: MarketTransaction[];
  buybackBuffer: BuybackEntry[];
  maxEquipmentSlots: number;
  lastDailyRewardDate: string | null;
  dailyRewardStreak: number;
  activePotionBuffs: Partial<Record<'heal' | 'strength' | 'speed' | 'resistance' | 'mana', number>>;
  stockPurchasesToday: Record<string, number>;
  stockResetDate: string;
}

export interface DailyMission {
  id: string;
  title: string;
  description: string;
  type: 'kills' | 'matches_won' | 'bosses' | 'reach_level' | 'special_casts';
  target: number;
  progress: number;
  rewardCoins: number;
  rewardCrystals: number;
  rewardAccountXp: number;
  claimed: boolean;
}

export type SkillTreeBranch = 'ofensiva' | 'sobrevivencia' | 'maestria';

export interface SkillNodeDefinition {
  id: string;
  heroId: HeroId;
  branch: SkillTreeBranch;
  name: string;
  description: string;
  maxRank: number;
  bonusesPerRank: EquipmentStatsBonus;
  accentColor: string;
}

export interface TitleDefinition {
  id: string;
  name: string;
  description: string;
  color: string;
  sourceAchievementId?: string;
}

export type AchievementMetric =
  | 'totalKills'
  | 'bossesDefeated'
  | 'matchesWon'
  | 'matchesPlayed'
  | 'unlockedHeroes'
  | 'eggsFound'
  | 'dragonsHatched'
  | 'maxDragonLevel'
  | 'maxHeroLevel'
  | 'forgedAscensions'
  | 'accountLevel';

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  category: 'combate' | 'campanha' | 'colecao' | 'forja';
  metric: AchievementMetric;
  target: number;
  rewardCoins: number;
  rewardCrystals: number;
  unlockTitleId?: string;
}

export interface MatchHistoryEntry {
  id: string;
  timestamp: number;
  heroId: HeroId;
  mapId: MapId;
  victory: boolean;
  bossDefeated: boolean;
  kills: number;
  levelReached: number;
  durationPlayedSec: number;
  coinsEarned: number;
  crystalsEarned: number;
  eggDiscoveredId?: DragonId | null;
}

export interface IncubationMission {
  id: string;
  title: string;
  description: string;
  kind: 'kills' | 'matches' | 'bosses';
  progress: number;
  target: number;
  energyReward: number;
  claimed: boolean;
}

export type DragonPersistenceStatus = 'server_synced' | 'local_offline';

export interface EggProgressState {
  eggId: DragonId;
  status: EggStatus;
  cluesFound: number[]; // indices 0, 1, 2
  dungeonUnlocked: boolean;
  guardianDefeated: boolean;
  foundAt: number | null;
  hatchedAt: number | null;
  incubationProgress: number; // 0..incubationRequired
  incubationRequired: number;
  isIncubating: boolean;
  incubationMissions: IncubationMission[];
  ownerPlayerId: string;
  serverVerified: boolean;
  persistenceStatus?: DragonPersistenceStatus;
  verificationSignature?: string;
}

export type DragonTrainingAttribute = 'attack' | 'resistance' | 'speed' | 'elemental';

export interface DragonTrainingStats {
  attack: number; // 0..20
  resistance: number; // 0..20
  speed: number; // 0..20
  elemental: number; // 0..20
}

export type DragonSkillSlot = 1 | 2 | 3;

export interface DragonSkillDefinition {
  slot: DragonSkillSlot;
  id: string;
  name: string;
  shortLabel: string;
  unlockLevel: number;
  unlockStageLabel: string;
  cooldown: number; // base seconds
  description: string;
  accentColor: string;
}

export interface CompanionDragonState {
  dragonId: DragonId;
  unlocked: boolean;
  level: number;
  xp: number;
  totalKillsAssisted: number;
  hatchedAt: number | null;
  training?: DragonTrainingStats;
}

export interface JournalEntry {
  id: string;
  timestamp: number;
  category: 'historia' | 'pista' | 'masmorra' | 'guardiao' | 'ovo' | 'dragao';
  title: string;
  text: string;
  regionId?: CampaignRegionId;
  eggId?: DragonId;
}

export interface CampaignState {
  eggs: Record<DragonId, EggProgressState>;
  dragons: Record<DragonId, CompanionDragonState>;
  activeDragonId: DragonId | null;
  elementalEssence: number; // earned by gameplay to fuel real incubation & training
  ancestralFragments: number; // earned by gameplay from monsters, chests & bosses
  journal: JournalEntry[];
  fiveDragonsMasteryClaimed?: boolean; // Phase 1 Completion Milestone: +10% all attributes & "Senhor dos Cinco Dragões" title
}

export interface GameSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  bgmEnabled: boolean;
  bgmVolume: number; // 0..1
  joystickMode: 'dynamic' | 'fixed';
  showDamageNumbers: boolean;
  screenShake: boolean;
  performanceMode: 'high' | 'balanced' | 'mobile_eco';
  targetFps: 30 | 60;
  resolutionScale: 0.75 | 1.0 | 1.25;
  bloomEnabled: boolean;
  shadowsEnabled: boolean;
  showFpsCounter: boolean;
  matchDurationSec: 120 | 180 | 300;
  autoLevelUp?: boolean;
}

export interface BattlePassState {
  seasonId: 'season_1_dragons';
  level: number; // 1..30
  xp: number;
  isPremium: boolean;
  claimedFreeLevels: number[];
  claimedPremiumLevels: number[];
}

export type PlayableArenaMode = 'darkoria_hunt' | 'survival';

export interface PlayerProfile {
  schemaVersion: number;
  playerId: string;
  playerName: string;
  accountLevel: number;
  accountXp: number;
  coins: number;
  crystals: number;
  selectedHeroId: HeroId;
  selectedMapId: MapId;
  selectedGameMode?: PlayableArenaMode;
  unlockedHeroes: HeroId[];
  heroLevels: Record<HeroId, number>;
  heroXp: Record<HeroId, number>;
  skillTrees: Record<HeroId, Record<string, number>>;
  inventory: EquipmentItem[];
  equipped: {
    weapon: string | null;
    armor: string | null;
    relic: string | null;
  };
  missions: DailyMission[];
  lastMissionResetDate: string;
  weeklyMissions: DailyMission[];
  lastWeeklyResetKey: string;
  claimedAchievements: string[];
  equippedTitleId: string | null;
  forgedAscensionsCount: number;
  stats: {
    matchesPlayed: number;
    matchesWon: number;
    totalKills: number;
    bossesDefeated: number;
    highestLevel: number;
    totalDamageDealt: number;
    bestSurvivalSec?: number;
    bestSurvivalKills?: number;
  };
  matchHistory: MatchHistoryEntry[];
  settings: GameSettings;
  campaign: CampaignState;
  economy?: EconomyState;
  battlePass?: BattlePassState;
}

/**
 * Multiplayer-ready input command contract.
 * Keeps local input identical to future Colyseus / WebSocket network packets.
 */
export interface NetworkInputCommand {
  tick: number;
  playerId: string;
  moveX: number; // -1..1
  moveY: number; // -1..1
  castSpecial: boolean;
  basicAttack?: boolean;
  dodge?: boolean;
  castSkillIndex?: 1 | 2 | 3 | 4 | null;
  commandDragon?: boolean;
  commandDragonSkill?: DragonSkillSlot | null;
}

export interface ExpeditionHudState {
  regionId: CampaignRegionId;
  eggId: DragonId;
  eggName: string;
  eggAlreadyOwned: boolean;
  cluesFound: number;
  cluesTotal: number;
  dungeonUnlocked: boolean;
  dungeonEntered: boolean;
  guardianSpawned: boolean;
  guardianDefeated: boolean;
  eggManifested: boolean;
  eggCollectedThisMatch: boolean;
  latestClueTitle: string | null;
  latestClueText: string | null;
  latestNotice: string | null;
  noticeTimerSec: number;
}

export interface CompanionSkillHudState {
  slot: DragonSkillSlot;
  id: string;
  name: string;
  shortLabel: string;
  unlocked: boolean;
  unlockLevel: number;
  cooldown: number;
  maxCooldown: number;
  ready: boolean;
  accentColor: string;
}

export interface CompanionHudState {
  dragonId: DragonId;
  name: string;
  level: number;
  element: DragonElement;
  accentColor: string;
  skillCooldown: number;
  skillMaxCooldown: number;
  stealthActiveSec: number;
  evolutionStage: DragonEvolutionStage;
  evolutionLabel: string;
  synergyName: string;
  isSupremeAffinity: boolean;
  commandReady: boolean;
  skills: CompanionSkillHudState[];
}

export interface HudSkillSnapshot {
  slot: 1 | 2 | 3 | 'ultimate';
  id: string;
  name: string;
  shortLabel: string;
  cooldown: number;
  maxCooldown: number;
  color: string;
  chargePct?: number; // 0..100 for ultimate
}

export type ChestRarity = 'comum' | 'raro' | 'epico';

export interface WorldQuestHudState {
  id: string;
  npcName: string;
  npcTitle: string;
  title: string;
  description: string;
  kind: 'kills' | 'chests' | 'rare_elite';
  progress: number;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  status: 'available' | 'active' | 'completed';
}

export interface WorldEventHudState {
  kind: 'invasion' | 'rare_creature';
  title: string;
  subtitle: string;
  remainingSec: number;
  totalSec: number;
  accentColor: string;
}

export interface OpenWorldHudState {
  chestsOpened: number;
  chestsTotal: number;
  npc: {
    name: string;
    title: string;
    greeting: string;
    loreText: string;
    nearby: boolean;
    quest: WorldQuestHudState;
  } | null;
  portal: {
    name: string;
    active: boolean;
    engaged: boolean;
    cleared: boolean;
    nearby: boolean;
    remainingEnemies: number;
  } | null;
  worldEvent: WorldEventHudState | null;
  worldNotice: string | null;
  worldNoticeTimerSec: number;
  rareElitesAlive: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  kills: number;
  timeRemainingSec: number;
  totalDurationSec: number;
  isSurvival?: boolean;
  survivalWave?: number;
  specialCooldown: number;
  specialMaxCooldown: number;
  skills: HudSkillSnapshot[];
  dodge: {
    cooldown: number;
    maxCooldown: number;
    active: boolean;
  };
  combo: {
    count: number;
    multiplier: number;
    timerPct: number;
    tierLabel: string;
    basicStep: 1 | 2 | 3;
  };
  shieldActiveSec: number;
  playerDebuffs?: {
    slowSec: number;
    poisonSec: number;
    burnSec: number;
  };
  bossWarningSec: number;
  bossActive: {
    id: BossId | string;
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2 | 3;
    phaseName: string;
    phaseBannerTimerSec: number;
    category?: EnemyCategory;
    modifiers?: EliteModifierId[];
    shieldHp?: number;
    shieldMaxHp?: number;
    isEggGuardian?: boolean;
    mechanicNote?: string;
  } | null;
  miniBossActive?: {
    id: string;
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    category: EnemyCategory;
    modifiers: EliteModifierId[];
    accentColor: string;
    shieldHp?: number;
    shieldMaxHp?: number;
  } | null;
  latestLootBanner?: {
    name: string;
    rarity: ItemRarity;
    sourceName: string;
    timerSec: number;
  } | null;
  bossDefeated: boolean;
  coinsCollectedInMatch: number;
  activeEvolutions: Array<{ id: string; name: string; stacks: number; accentColor: string }>;
  isPaused: boolean;
  pendingLevelUpChoices: EvolutionDefinition[] | null;
  autoLevelNotice?: {
    level: number;
    evolutionName: string;
    summary: string;
    accentColor: string;
    timerSec: number;
  } | null;
  fps: number;
  expedition: ExpeditionHudState | null;
  companion: CompanionHudState | null;
  openWorld: OpenWorldHudState;
  pendingEggDiscovery: {
    eggId: DragonId;
    regionId: CampaignRegionId;
    serverVerified: boolean;
  } | null;
}

export interface MatchResult {
  victory: boolean;
  victoryType: 'boss_slain' | 'survived' | 'defeated';
  isSurvival?: boolean;
  survivalWaveReached?: number;
  heroId: HeroId;
  mapId: MapId;
  bossId: BossId;
  bossDefeated: boolean;
  kills: number;
  elitesDefeated?: number;
  miniBossesDefeated?: number;
  levelReached: number;
  damageDealt: number;
  specialCasts: number;
  durationPlayedSec: number;
  totalDurationSec: number;
  rewards: {
    coins: number;
    crystals: number;
    accountXp: number;
    heroXp: number;
    elementalEssence: number;
    ancestralFragments?: number;
    dragonXp: number;
    incubationGain: number;
  };
  lootDrops?: MatchLootDrop[];
  bossLootVerified?: boolean;
  bossLootSignature?: string;
  expeditionSummary?: {
    regionId: CampaignRegionId;
    eggId: DragonId;
    cluesFoundIndices: number[];
    dungeonUnlocked: boolean;
    guardianDefeated: boolean;
    eggCollected: boolean;
    serverVerified: boolean;
    verificationSignature?: string;
  };
}
