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
  | 'battle_pass'
  | 'skins'
  | 'professions'
  | 'ilha_ninhos';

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

export type HeroRarity = 'comum' | 'raro' | 'raro_superior' | 'epico';

export interface HeroDefinition {
  id: HeroId;
  name: string;
  title: string;
  role: string;
  rarity: HeroRarity;
  rarityPowerMultiplier: number;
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
  allowCoinUnlock: boolean;
  unlockMethodLabel: string;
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
  | 'solaris'
  | 'goblin_king'
  | 'infernal_guardian'
  | 'giant_king'
  | 'soul_lord'
  | 'ancient_colossus'
  | 'fallen_angel'
  | 'azrak';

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
  phaseNames?: [string, string, string];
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

export type EquipmentSlot = 'weapon' | 'armor' | 'helm' | 'boots' | 'amulet' | 'relic';

export type EquippedLoadout = Record<EquipmentSlot, string | null>;

export interface HeroLoadoutPassives {
  elementalDamagePct: number;
  cooldownReductionPct: number;
  hpRegenPerSec: number;
  dodgeCooldownPct: number;
}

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
  | 'amulet'
  | 'ring'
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
  elementalDamagePct?: number;
  cooldownReductionPct?: number;
  hpRegenPerSec?: number;
  dodgeCooldownPct?: number;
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
  type:
    | 'kills'
    | 'matches_won'
    | 'bosses'
    | 'reach_level'
    | 'special_casts'
    | 'campaign_stages'
    | 'campaign_side_quests'
    | 'elites'
    | 'chests';
  target: number;
  progress: number;
  rewardCoins: number;
  rewardCrystals: number;
  rewardAccountXp: number;
  /** Essência Elemental (treino/evolução de dragão e forja). */
  rewardEssence?: number;
  /** Fragmentos Ancestrais (forja de alto nível). */
  rewardFragments?: number;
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
  | 'accountLevel'
  | 'campaignStagesCleared'
  | 'campaignChaptersCleared'
  | 'nightmareCleared';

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
  campaignStageId?: string | null;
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
  ritualPaid?: boolean;
  ritualStartedAt?: number | null;
  incubationEndsAt?: number | null;
  bindingDuelWon?: boolean;
  /** Último dia local em que o jogador cuidou do ovo (acelera a eclosão). */
  lastCareDate?: string;
  /** Ovo já pronto antes da regra de dias: não perde o nascimento. */
  hatchTimeWaived?: boolean;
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

export type CampaignChapterId =
  | 'cap_1'
  | 'cap_2'
  | 'cap_3'
  | 'cap_4'
  | 'cap_5'
  | 'cap_6'
  | 'cap_7';

export type CampaignDifficulty = 'normal' | 'dificil' | 'lendaria' | 'pesadelo';

export type CampaignObjectiveType =
  | 'rescue_npcs'
  | 'destroy_portals'
  | 'find_artifacts'
  | 'protect_npc'
  | 'survive_waves'
  | 'defeat_boss'
  | 'explore_secret';

export interface StoryDialogueLine {
  speaker: string;
  role: string;
  accentColor: string;
  text: string;
  side?: 'hero' | 'ally' | 'villain' | 'dragon';
}

export interface CampaignStageRewardBundle {
  coins: number;
  crystals: number;
  accountXp: number;
  heroXp: number;
  elementalEssence: number;
  ancestralFragments: number;
  materials: Array<{ itemId: string; name: string; qty: number }>;
  dragonEggId?: DragonId;
  unlockTitleId?: string;
}

export interface CampaignStageDefinition {
  id: string;
  chapterId: CampaignChapterId;
  stageNumber: 1 | 2 | 3 | 4;
  name: string;
  subtitle: string;
  description: string;
  mapId: MapId;
  scenarioLabel: string;
  enemyPool: MonsterTypeId[];
  objectiveType: CampaignObjectiveType;
  objectiveLabel: string;
  objectiveTarget: number;
  sideQuestTitle: string;
  sideQuestKind: 'chests' | 'kills' | 'secret_area';
  sideQuestTarget: number;
  secretAreaName: string;
  secretChestsCount: number;
  miniBossName: string;
  miniBossMonsterType: MonsterTypeId;
  bossId?: BossId;
  durationSec: 120 | 150 | 180 | 600;
  coopCompatible: boolean;
  maxCoopPlayers: 4;
  introDialogues: StoryDialogueLine[];
  midDialogues: StoryDialogueLine[];
  victoryDialogues: StoryDialogueLine[];
  firstClearRewards: CampaignStageRewardBundle;
  replayRewards: CampaignStageRewardBundle;
}

export interface CampaignChapterDefinition {
  id: CampaignChapterId;
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: string;
  subtitle: string;
  regionLabel: string;
  loreSummary: string;
  mapId: MapId;
  bossId: BossId;
  dragonEggId?: DragonId;
  accentColor: string;
  worldMapCoords: { xPct: number; yPct: number };
  milestoneReward: {
    coins: number;
    crystals: number;
    elementalEssence: number;
    ancestralFragments: number;
    label: string;
  };
  stages: CampaignStageDefinition[];
}

export interface StageCompletionRecord {
  stageId: string;
  completedDifficulties: CampaignDifficulty[];
  firstClearedAt: number;
  lastClearedAt: number;
  clearCount: number;
  bestTimeSec: number;
  sideQuestCompleted: boolean;
}

export interface NarrativeCampaignState {
  selectedChapterId: CampaignChapterId;
  selectedStageId: string;
  selectedDifficulty: CampaignDifficulty;
  completedStages: Record<string, StageCompletionRecord>;
  claimedChapterRewards: CampaignChapterId[];
  nightmareUnlocked: boolean;
  azrakDefeated: boolean;
  season1CompletedAt?: number | null;
  season2Unlocked?: boolean;
  lastSyncedAt: number | null;
}

export interface CampaignState {
  eggs: Record<DragonId, EggProgressState>;
  dragons: Record<DragonId, CompanionDragonState>;
  activeDragonId: DragonId | null;
  elementalEssence: number; // earned by gameplay to fuel real incubation & training
  ancestralFragments: number; // earned by gameplay from monsters, chests & bosses
  journal: JournalEntry[];
  fiveDragonsMasteryClaimed?: boolean; // Phase 1 Completion Milestone: +10% all attributes & "Senhor dos Cinco Dragões" title
  narrative?: NarrativeCampaignState;
  regionalQuestsClaimed?: string[];
  regionalQuestProgress?: Record<string, number>;
  heroOriginStagesClaimed?: Partial<Record<HeroId, number>>;
  discoveredLoreIds?: string[];
  codexUnlockedAt?: Record<string, number>;
  ruptureArcStagesClaimed?: Partial<Record<'ato_1' | 'ato_2' | 'ato_3' | 'ato_4' | 'ato_5', number>>;
}

export interface GameSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  bgmEnabled: boolean;
  bgmVolume: number; // 0..1
  joystickMode: 'dynamic' | 'fixed';
  showDamageNumbers: boolean;
  screenShake: boolean;
  performanceMode: 'auto' | 'high' | 'balanced' | 'mobile_eco';
  targetFps: 30 | 60;
  resolutionScale: 0.75 | 1.0 | 1.25 | 1.5;
  bloomEnabled: boolean;
  shadowsEnabled: boolean;
  showFpsCounter: boolean;
  matchDurationSec: 120 | 180 | 300 | 600;
  autoLevelUp?: boolean;
  tipsAndEventsEnabled?: boolean;
  showTips?: boolean;
  showEvents?: boolean;
  controlMode?: 'two_hand' | 'one_hand';
  controlSensitivity?: number; // 0.6..1.6
  hudButtonScale?: number; // 0.75..1.25
  hudOpacity?: number; // 0.45..1.0
  swapControlSides?: boolean;
  actionClusterOffsetX?: number; // -80..80 px
  actionClusterOffsetY?: number; // -60..60 px
  mountClusterOffsetX?: number; // -80..80 px
  mountClusterOffsetY?: number; // -60..60 px
  autoGlideEnabled?: boolean;
}

export interface BattlePassState {
  seasonId: 'season_1_dragons';
  level: number; // 1..30
  xp: number;
  isPremium: boolean;
  claimedFreeLevels: number[];
  claimedPremiumLevels: number[];
  bonusLevel?: number; // Infinite repeatable bonus levels after reaching level 30
  claimedBonusLevels?: number; // Number of Endgame Dragon Chests claimed
}

export type PlayableArenaMode = 'darkoria_hunt' | 'survival' | 'open_world';

export interface WorldCoords {
  x: number;
  y: number;
}

export type WorldEdgeDirection = 'north' | 'south' | 'east' | 'west';

export type WorldBiomeId =
  | 'bastilha_hub'
  | 'cursed_forest'
  | 'noxar_swamp'
  | 'ancient_ruins'
  | 'aetherion_sanctuary'
  | 'ignar_volcanic'
  | 'glacius_peaks';

export type WorldNpcRole = 'forja' | 'mercador' | 'missoes' | 'zaap' | 'guia';

export interface WorldNpcDefinition {
  id: string;
  name: string;
  title: string;
  role: WorldNpcRole;
  xPct: number; // 0..1 relative to arena width
  yPct: number; // 0..1 relative to arena height
  accentColor: string;
  greeting: string;
  actionLabel: string;
}

export interface WorldResourceNode {
  id: string;
  name: string;
  kind: 'minerio' | 'erva' | 'cristal' | 'madeira';
  xPct: number;
  yPct: number;
}

export interface WorldMonsterGroup {
  id: string;
  monsterType: MonsterTypeId;
  count: number;
  level: number;
  isElite?: boolean;
  /** Monstro inédito da Temporada 2 (nome/cor/força próprios sobre o arquétipo base). */
  season2MonsterId?: string;
}

export type WorldContinentId = 'darkoria_classic' | 'despertar_dos_ceus';

export interface WorldLandingZoneDef {
  id: string;
  label: string;
  xPct: number;
  yPct: number;
  radiusPct: number;
  elevated?: boolean;
  elevationMeters?: number;
}

export interface WorldTerritorialBossDef {
  id: string;
  name: string;
  title: string;
  xPct: number;
  yPct: number;
  patrolRadius: number;
  aggroRadius: number;
  color: string;
  accentColor: string;
  hpMultiplier: number;
  speedMultiplier: number;
  canChase: boolean;
}

export interface WorldMapTile {
  id: string;
  coords: WorldCoords;
  name: string;
  biome: WorldBiomeId;
  biomeLabel: string;
  mapId: MapId; // Visual 3D biome template
  levelRange: [number, number];
  isSafeZone: boolean;
  neighbors: {
    north?: string;
    south?: string;
    east?: string;
    west?: string;
  };
  hasZaap: boolean;
  accentColor: string;
  description: string;
  npcs: WorldNpcDefinition[];
  resourceNodes: WorldResourceNode[];
  monsterGroups: WorldMonsterGroup[];
  continentId?: WorldContinentId;
  territoryNumber?: number; // 1..16 on Season 2 4x4 grid
  worldSizePx?: number; // 2200 for Classic T1, 5280 for Season 2
  isCentralRegion?: boolean; // true for Season 2 central block 06, 07, 10, 11
  prototypePlayable?: boolean; // true when unlocked in current release
  subBiomeTag?: string;
  landingZones?: WorldLandingZoneDef[];
  territorialBoss?: WorldTerritorialBossDef;
}

export interface Season2PlayerState {
  activeContinent: WorldContinentId;
  currentTerritoryNumber: number; // 1..16 (default 6 = Capital Ancestral)
  discoveredTerritories: string[]; // tile IDs e.g. ['s2_06']
  unlockedZaaps: string[]; // tile IDs e.g. ['s2_06']
  defeatedTerritorialBosses: string[];
  discoveredSecrets: string[];
  /** Fases secundárias da Temporada 2 concluídas (ids s2_side_XX). */
  completedSideStages?: string[];
  unlockedDungeons: string[];
  season1CompletedAt?: number | null;
  season2Unlocked?: boolean;
}

export interface ExplorationJournalState {
  /** NPCs com quem o jogador já conversou (ids únicos, não repetem). */
  knownNpcIds: string[];
  /** Marcos de % por mapa já resgatados: `${mapId}:${25|50|75|100}`. */
  claimedMilestones: string[];
  /**
   * Crônicas dos Heróis (Kael/Morvan/Lunara), guardadas DENTRO do diário
   * de propósito: o perfil está no limite de chaves do Firestore e
   * nenhuma chave nova pode entrar sem regra publicada antes.
   */
  heroChronicles?: {
    discoveredChapterIds: string[];
    completedChapterIds: string[];
  };
}

/**
 * Fase 1 da estratégia — Objetivo do dia.
 * Contratos das cidades renovam por dia sem punir quem perde um dia;
 * o baú do dragão acumula offline (teto de 12h) entre resgates.
 */
export interface DailyObjectiveState {
  /** Dia local dos contratos atuais (YYYY-MM-DD). */
  date: string;
  /** Progresso por id do contrato do dia. */
  contractProgress: Record<string, number>;
  /** Marcos da barra diária já resgatados hoje: 40 | 70 | 100. */
  claimedMilestones: number[];
  /** Início do acúmulo do baú do dragão (epoch ms). */
  dragonChestSince: number;
  /**
   * Calendário de login de 7 dias "O Despertar do Ovo", guardado DENTRO
   * do dailyObjective de propósito: o perfil está no limite de 40 chaves
   * do Firestore e nenhuma chave nova pode entrar sem regra publicada.
   * Conta dias jogados (não consecutivos): faltar nunca zera nem pune.
   */
  loginCalendar?: {
    /** Dias já resgatados: 0..7, sempre em ordem. */
    claimedDays: number;
    /** Data local (YYYY-MM-DD) do último resgate, ou null. */
    lastClaimDate: string | null;
  };
}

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
  currentCoords?: WorldCoords;
  unlockedZaaps?: string[];
  discoveredMaps?: string[];
  unlockedHeroes: HeroId[];
  heroLevels: Record<HeroId, number>;
  heroXp: Record<HeroId, number>;
  skillTrees: Record<HeroId, Record<string, number>>;
  inventory: EquipmentItem[];
  equipped: EquippedLoadout;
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
    nightmareClears?: number;
    nightmareBossClears?: number;
    nightmareRankingPoints?: number;
  };
  matchHistory: MatchHistoryEntry[];
  settings: GameSettings;
  campaign: CampaignState;
  economy?: EconomyState;
  battlePass?: BattlePassState;
  worldExploration?: WorldExplorationState;
  premiumEconomy?: PremiumPlayerState;
  season2?: Season2PlayerState;
  explorationJournal?: ExplorationJournalState;
  dailyObjective?: DailyObjectiveState;
  /** Coleção de skins/emotes/títulos cosméticos (só visual, nunca poder). */
  skins?: SkinCollectionState;
  /** Profissões (ferreiro/alquimista/caçador) e mercado. */
  professions?: import('../data/professions').ProfessionState;
  /** Portais de travessia apagados: chave da aresta -> quando reacende (ms). */
  portalCooldowns?: Record<string, number>;
}

export type WorldSideQuestId =
  | 'ignar_torin_ashes'
  | 'glacius_sentinel_lament'
  | 'noxar_veil_whispers'
  | 'sylvara_memory_roots'
  | 'aetherion_last_oath';

export type DynamicSectorEventType =
  | 'fenda_arcana'
  | 'altar_juramentos'
  | 'mercador_errante'
  | 'bau_enigma';

export type BiomeHazardKind =
  | 'magma_fissure'
  | 'blizzard'
  | 'ambush_wraiths'
  | 'healing_spores'
  | 'shield_crystals';

export interface PermanentExplorationBuffs {
  damagePct: number;
  critDamagePct: number;
  attackSpeedPct: number;
  blizzardImmunity: boolean;
  eggEnergyReductionPct: number;
  armorPct: number;
  fogVisionPct: number;
  critChancePct: number;
  moveSpeedPct: number;
  outOfCombatRegenPct: number;
  materialDropPct: number;
  flatMaxHp: number;
  elementalEssencePct: number;
  elementalDamagePct: number;
  allBaseStatsPct: number;
}

export interface WorldSideQuestProgress {
  questId: WorldSideQuestId;
  dragonId: DragonId;
  currentStage: number; // 0, 1, 2 (or 3 when completed)
  completedStages: number[]; // indices 0, 1, 2
  completed: boolean;
  stageObjectiveProgress: number; // e.g., kills / cores / totems for current stage
}

export interface ActiveBlessingBuff {
  id: 'speed' | 'crit' | 'xp';
  label: string;
  expiresAt: number; // epoch ms
}

export interface WorldExplorationState {
  discoveredSectors: string[]; // "x,y" keys across 7x7 grid (-3..3)
  completedPois: string[];
  sideQuests: Record<WorldSideQuestId, WorldSideQuestProgress>;
  permanentExplorationBuffs: PermanentExplorationBuffs;
  activeBlessing?: ActiveBlessingBuff | null;
  activeTrackedQuestId?: WorldSideQuestId | null;
  compassTargetCoords?: WorldCoords | null;
  dynamicEventsCompleted: number;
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
  aimX?: number; // -1..1 independent right-hand aim direction
  aimY?: number; // -1..1
  defend?: boolean; // tactical defense/guard posture when supported
  toggleMount?: boolean;
  mountTakeoff?: boolean;
  mountLand?: boolean;
  altitudeDelta?: number; // -1..1 vertical flight control
  mountBoost?: boolean;
  mountJump?: boolean;
  mountSkill?: boolean;
  mountAttack?: boolean;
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
  frenzySec?: number;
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

export interface CampaignStageHudState {
  stageId: string;
  chapterId: CampaignChapterId;
  chapterTitle: string;
  stageName: string;
  difficulty: CampaignDifficulty;
  objectiveType: CampaignObjectiveType;
  objectiveLabel: string;
  objectiveProgress: number;
  objectiveTarget: number;
  objectiveCompleted: boolean;
  sideQuestTitle: string;
  sideQuestProgress: number;
  sideQuestTarget: number;
  sideQuestCompleted: boolean;
  secretAreaName: string;
  secretAreaDiscovered: boolean;
  protectNpcHp?: number;
  protectNpcMaxHp?: number;
  waveCurrent?: number;
  waveTotal?: number;
  materialsCollected: number;
  activeDialogue: StoryDialogueLine | null;
  dialogueQueueCount: number;
  stageNotice: string | null;
  stageNoticeTimerSec: number;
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
    charges: number;
    maxCharges: number;
    chargeCooldown: number;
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
    isEntrancePlaying?: boolean;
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
  campaignStage: CampaignStageHudState | null;
  companion: CompanionHudState | null;
  dragonMount: import('../data/dragonMount').DragonMountHudState | null;
  openWorld: OpenWorldHudState;
  pendingEggDiscovery: {
    eggId: DragonId;
    regionId: CampaignRegionId;
    serverVerified: boolean;
  } | null;
}

export interface CampaignMatchSummary {
  stageId: string;
  chapterId: CampaignChapterId;
  stageName: string;
  chapterTitle: string;
  difficulty: CampaignDifficulty;
  objectiveType: CampaignObjectiveType;
  objectiveCompleted: boolean;
  sideQuestCompleted: boolean;
  secretAreaDiscovered: boolean;
  chestsOpened: number;
  materialsCollected: Array<{ itemId: string; name: string; quantity: number }>;
  isFirstClear?: boolean;
  unlockedDragonEggId?: DragonId | null;
  unlockedNightmare?: boolean;
  unlockedNextStageId?: string | null;
  serverVerified?: boolean;
  completionSignature?: string;
  nightmareRankingBonus?: number;
  nightmareEquipmentRewarded?: boolean;
}

export interface MatchResult {
  victory: boolean;
  victoryType: 'boss_slain' | 'survived' | 'defeated' | 'campaign_cleared';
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
  campaignSummary?: CampaignMatchSummary;
  expeditionSummary?: {
    regionId: CampaignRegionId;
    eggId: DragonId;
    cluesFoundIndices: number[];
    dungeonUnlocked: boolean;
    guardianDefeated: boolean;
    eggCollected: boolean;
    eggAlreadyOwnedBeforeMatch?: boolean;
    essenceReward?: { dragonId: DragonId; materialId: string; name: string; rarityLabel: string; quantity: number } | null;
    serverVerified: boolean;
    verificationSignature?: string;
  };
}

// =========================================================================
// DARKORIA — ECONOMIA PREMIUM & UTILIDADE DOS DIAMANTES (ZERO PAY-TO-WIN)
// =========================================================================

export type PremiumCategoryId =
  | 'destaques'
  | 'personagens'
  | 'armas_armaduras'
  | 'montarias'
  | 'efeitos'
  | 'reliquias'
  | 'conveniencia'
  | 'temporadas';

export type PremiumUtilityType =
  | 'hero_skin'
  | 'weapon_skin'
  | 'armor_skin'
  | 'mount_appearance'
  | 'mount_saddle'
  | 'mount_armor'
  | 'mount_flight_vfx'
  | 'mount_landing_vfx'
  | 'mount_rider_style'
  | 'skill_vfx'
  | 'entrance_effect'
  | 'emote'
  | 'title'
  | 'astral_craft'
  | 'astral_transmog'
  | 'astral_material'
  | 'cooldown_accel'
  | 'relic_piece'
  | 'storage_expansion'
  | 'loadout_preset_slot'
  | 'auto_organize'
  | 'event_treasure';

export interface PremiumProductDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  category: Exclude<PremiumCategoryId, 'destaques'>;
  utilityType: PremiumUtilityType;
  rarity: ItemRarity;
  priceDiamonds: number;
  featured: boolean;
  active: boolean;
  consumable: boolean;
  maxPurchases?: number;
  heroId?: HeroId;
  mountId?: string;
  cosmeticColor?: string;
  secondaryColor?: string;
  relicSetId?: string;
  titleId?: string;
  eventTag?: string;
  seasonTag?: string;
  iconKey: string;
  createdAt: number;
  updatedAt: number;
}

export interface PremiumTimedOffer {
  id: string;
  productId: string;
  label: string;
  promoPriceDiamonds: number;
  startAt: number;
  endAt: number;
  active: boolean;
  createdBy: string;
  createdAt: number;
}

export interface DiamondPackConfig {
  id: string;
  sku: string;
  tier: 'inicial' | 'aventureiro' | 'guerreiro' | 'lendario' | 'soberano';
  name: string;
  subtitle: string;
  baseDiamonds: number;
  bonusDiamonds: number;
  promoMultiplierPct: number;
  priceBrl: number;
  priceLabel: string;
  badge?: string;
  active: boolean;
  rarity: ItemRarity;
  updatedAt: number;
}

export interface PremiumCampaignConfig {
  id: string;
  title: string;
  subtitle: string;
  accentColor: string;
  active: boolean;
  startAt: number | null;
  endAt: number | null;
}

export interface FreeDiamondCapConfig {
  dailyCap: number;
  weeklyCap: number;
  eventBonusMultiplier: number;
  enabled: boolean;
}

export interface FreeDiamondMilestoneDef {
  id: string;
  title: string;
  description: string;
  source: 'weekly_mission' | 'achievement' | 'monthly_event' | 'boss_challenge' | 'progression';
  rewardDiamonds: number;
  metric:
    | 'totalKills'
    | 'bossesDefeated'
    | 'matchesWon'
    | 'accountLevel'
    | 'campaignStagesCleared'
    | 'nightmareClears';
  target: number;
}

export interface RelicSetMilestone {
  requiredCount: number;
  label: string;
  unlockTitleId?: string;
  unlockAuraId?: string;
  unlockAuraName?: string;
}

export interface RelicSetDefinition {
  id: string;
  name: string;
  subtitle: string;
  themeColor: string;
  pieceIds: string[];
  milestones: RelicSetMilestone[];
}

export interface AstralWorkshopRecipe {
  id: string;
  name: string;
  description: string;
  kind: 'transmog_style' | 'cosmetic_bundle' | 'cooldown_accel';
  rarity: ItemRarity;
  costDiamonds: number;
  styleTag?: string;
  styleColor?: string;
  cosmeticDustAmount?: number;
  iconKey: string;
}

export type DiamondLedgerType = 'earn' | 'spend' | 'purchase' | 'refund';

export type DiamondLedgerOrigin =
  | 'loja_premium'
  | 'oficina_astral'
  | 'conveniencia'
  | 'reliquia'
  | 'tesouro_evento'
  | 'pacote_diamantes'
  | 'google_play'
  | 'missao_diaria'
  | 'missao_semanal'
  | 'conquista'
  | 'evento_mensal'
  | 'desafio_chefe'
  | 'marco_progresso'
  | 'combate'
  | 'campanha'
  | 'recompensa_diaria'
  | 'objetivo_do_dia'
  | 'bau_do_dragao'
  | 'calendario_7_dias'
  | 'admin';

export type DiamondLedgerStatus = 'confirmed' | 'pending' | 'declined' | 'refunded';

export interface DiamondLedgerEntry {
  id: string;
  playerId: string;
  uid?: string;
  type: DiamondLedgerType;
  origin: DiamondLedgerOrigin;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  status: DiamondLedgerStatus;
  itemId?: string;
  itemName?: string;
  receiptRef?: string;
  timestamp: number;
}

export interface EquippedCosmeticsState {
  heroSkins: Partial<Record<HeroId, string>>;
  weaponSkinId: string | null;
  armorSkinId: string | null;
  mountId: string | null;
  mountSaddleId?: string | null;
  mountArmorId?: string | null;
  mountFlightVfxId?: string | null;
  mountLandingVfxId?: string | null;
  mountRiderStyleId?: string | null;
  skillVfxId: string | null;
  entranceEffectId: string | null;
  emoteId: string | null;
  collectionAuraId: string | null;
}

export interface PremiumLoadoutPreset {
  id: string;
  name: string;
  equipped: EquippedLoadout;
  heroSkinId?: string | null;
  weaponSkinId?: string | null;
  armorSkinId?: string | null;
  mountId?: string | null;
  updatedAt: number;
}

export interface EquipmentVisualCustomization {
  styleId: string;
  styleName: string;
  accentColor: string;
  appliedAt: number;
}

/**
 * Coleção cosmética salva na conta (local + nuvem, como o resto do perfil).
 * Skin muda só cor/brilho/detalhe: nunca corpo, rosto nem qualquer atributo.
 */
export interface SkinCollectionState {
  ownedHeroSkinIds: string[];
  ownedDragonSkinIds: string[];
  equippedHeroSkins: Partial<Record<HeroId, string | null>>;
  equippedDragonSkins: Partial<Record<DragonId, string | null>>;
  ownedEmoteIds: string[];
  equippedEmoteId: string | null;
  ownedTitleIds: string[];
  /** Pontos do Objetivo do dia acumulados na vida (contratos concluídos). */
  contractPointsLifetime: number;
}

export interface PremiumPlayerState {
  ownedProductIds: string[];
  ownedRelicIds: string[];
  claimedRelicMilestones: string[];
  unlockedTitleIds: string[];
  unlockedAuraIds: string[];
  unlockedTransmogStyles: string[];
  equipmentVisualStyles: Record<string, EquipmentVisualCustomization>;
  cosmeticDust: number;
  astralCooldownAccelCharges: number;
  storageExpansionTier: number; // 0..4 (+15 slots per tier)
  unlockedLoadoutPresets: number; // default 2, max 5
  autoOrganizeUnlocked: boolean;
  equippedCosmetics: EquippedCosmeticsState;
  loadoutPresets: PremiumLoadoutPreset[];
  claimedFreeMilestoneIds: string[];
  freeEarnedToday: number;
  freeEarnedTodayDate: string;
  freeEarnedWeek: number;
  freeEarnedWeekKey: string;
}

