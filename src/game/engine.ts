import { isEcoPerformanceMode } from './three/webglCapability';
import {
  CAMPAIGN_CHAPTER_MAP,
  CAMPAIGN_DIFFICULTY_MAP,
  CAMPAIGN_STAGE_MAP,
} from '../data/campaign';
import {
  DRAGON_EGG_MAP,
  DRAGON_SKILLS_MAP,
  getDragonEffectiveStats,
  getDragonEvolutionStage,
  getDragonHeroSynergy,
  normalizeDragonTraining,
} from '../data/dragons';
import {
  DRAGON_MOUNT_PROFILES,
  DragonMountHudState,
  DragonMountMode,
  DragonMountPhase,
  evaluateMountAreaRules,
  getDragonMountTierPerks,
  isDragonMountUnlocked,
  MountAreaRules,
} from '../data/dragonMount';
import {
  buildBuildingColliders,
  BuildingCollider,
  resolveBuildingCollider,
} from '../data/buildingColliders';
import { BIOME_MONSTER_POOLS, BOSS_MAP, MONSTER_MAP, MONSTERS } from '../data/enemies';
import {
  AUTONOMOUS_ALTITUDE,
  autonomousBankAngle,
  autonomousHuntPosition,
  canDamageEnemy,
  DamageSource,
  isDragonOnlyEnemy,
  pickDragonTarget,
  recallStep,
} from '../data/autonomousDragon';
import { EVOLUTIONS } from '../data/evolutions';
import { ENCHANTMENT_COLORS } from '../data/equipment';
import {
  resolveHeroDragonSynergy,
} from '../data/balancedHeroes';
import { HERO_MAP } from '../data/heroes';
import {
  AETHERION_PREMIUM,
  isAetherion,
  premiumDamageMultiplier,
} from '../data/aetherionPremium';
import { MAP_LOOKUP } from '../data/maps';
import {
  getCompassDirectionLabel,
  getHiddenEggForTile,
  HIDDEN_EGG_PROXIMITY_METERS,
} from '../data/worldEggs';
import { REGIONAL_WORLD_CONFIG } from '../data/worldEvents';
import {
  NEUTRAL_SEASONAL_EVENT_MODIFIERS,
  SeasonalEventGameplayModifiers,
} from '../data/globalEventLocations';
import {
  BOSS_CATEGORY_BY_ID,
  calculateDynamicEnemyScaling,
  calculateDynamicHeroPower,
  DynamicEnemyScalingResult,
  EGG_GUARDIAN_MECHANICS,
  ELITE_MODIFIER_META,
  ENEMY_CATEGORY_META,
  getLootRarityColor,
  MINI_BOSS_BY_MAP,
  resolveBossFightStats,
  resolveIdleDanger,
  resolveMonsterDifficulty,
  rollEliteModifiers,
  rollNightmareStageEquipment,
  rollVillainLoot,
} from '../data/villains';
import { audioEngine } from '../services/audio';
import {
  BossDefinition,
  BossId,
  CampaignDifficulty,
  CampaignMatchSummary,
  CampaignRegionId,
  CampaignStageDefinition,
  CampaignStageHudState,
  ChestRarity,
  DragonId,
  DragonSkillSlot,
  DragonTrainingStats,
  EliteModifierId,
  EnemyCategory,
  EquipmentEnchantment,
  EvolutionDefinition,
  GameSettings,
  HeroDefinition,
  HeroLoadoutPassives,
  HeroStats,
  HudSnapshot,
  ItemRarity,
  MapDefinition,
  MatchLootDrop,
  MatchResult,
  MonsterTypeId,
  NetworkInputCommand,
  StoryDialogueLine,
  WorldEventHudState,
  WorldMapTile,
  WorldNpcDefinition,
  WorldQuestHudState,
  WorldResourceNode,
  WorldTerritorialBossDef,
} from '../types/game';
import { getResourceMaterialForNode } from '../data/worldMap';
import {
  getSeason2BlueprintById,
  isSeason2TileId,
  sampleSeason2TerrainHeightMeters,
} from '../data/season2World';
import { resolveSeason2MonsterVariant } from '../data/season2Progression';
import { ANDROID_MONSTER_PERF_BUDGET } from '../data/bestiaryExpansion';

export type OpenWorldCombatPhase = 'exploration' | 'battle';

export interface LiveMonsterGroup {
  id: string;
  name: string;
  members: Array<{
    monsterType: MonsterTypeId;
    count: number;
    level: number;
    isElite?: boolean;
    season2MonsterId?: string;
  }>;
  totalLevel: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  patrolAngle: number;
  patrolSpeed: number;
  patrolRadius: number;
  aggressive: boolean;
  aggroRadius: number;
  touchRadius: number;
  state: 'patrolling' | 'engaged' | 'respawning';
  respawnTimerSec: number;
  color: string;
}

export interface LiveResourceNode {
  id: string;
  name: string;
  kind: WorldResourceNode['kind'];
  itemId: string;
  materialName: string;
  color: string;
  x: number;
  y: number;
  gathered: boolean;
  respawnTimerSec: number;
}

export interface LiveBattleRing {
  x: number;
  y: number;
  radius: number;
  groupId: string;
  groupName: string;
  totalLevel: number;
  enemyIds: Set<number>;
  remainingEnemies: number;
}

export type OpenWorldInteractable =
  | { kind: 'npc'; npc: WorldNpcDefinition; dist: number }
  | { kind: 'resource'; node: LiveResourceNode; dist: number }
  | { kind: 'group'; group: LiveMonsterGroup; dist: number };
import {
  BalancedHeroDefinition,
  DragonSynergyDefinition,
  ResolvedHeroDragonSynergy,
} from '../types/synergy';

export interface Obstacle {
  x: number;
  y: number;
  radius: number;
  variant: number;
}

export interface PlayerEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facingAngle: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackSpeed: number;
  moveSpeed: number;
  range: number;
  critChance: number;
  critMultiplier: number;
  armor: number;
  extraProjectiles: number;
  pickupRadius: number;
  vampirismHeal: number;
  thornsRatio: number;
  specialPowerMult: number;
  specialCooldown: number;
  specialMaxCooldown: number;
  attackTimer: number;
  swingAnimTimer: number;
  swingAngle: number;
  walkPhase: number;
  hitFlashTimer: number;
  iFrames: number;
  shieldTimer: number;
  invulnerableTimer: number;
  stealthTimer: number;
  xp: number;
  xpToNext: number;
  level: number;
}

/**
 * Progresso da sessão de mundo aberto que atravessa portais/Zaaps.
 * A troca de tile remonta a tela e cria um motor novo; sem isto o XP,
 * o nível da partida e as evoluções escolhidas zeravam a cada portal.
 */
export interface OpenWorldSessionTransferState {
  xp: number;
  level: number;
  evolutionStacks: Record<string, number>;
  kills: number;
  coinsCollectedInMatch: number;
  damageDealt: number;
  critHits: number;
  specialCasts: number;
  elitesDefeated: number;
  miniBossesDefeated: number;
  lootDrops: MatchLootDrop[];
  hpRatio: number;
  ultimateCharge: number;
  /** Escolha de evolução aberta ao atravessar: não pode sumir no portal. */
  pendingLevelUpChoiceIds?: string[];
  /** XP/ouro ainda no chão (não coletados) ao atravessar o portal. */
  uncollectedXp?: number;
  uncollectedCoins?: number;
}

export interface EnemyEntity {
  id: number;
  kind: 'monster' | 'boss';
  enemyCategory?: EnemyCategory;
  modifiers?: EliteModifierId[];
  tacticalRole?: 'flanker' | 'kiter' | 'protector' | 'ambusher';
  flankSign?: 1 | -1;
  dodgeCooldown?: number;
  enraged?: boolean;
  modifierPulseTimer?: number;
  shieldHp?: number;
  shieldMaxHp?: number;
  vanishTimer?: number;
  isClone?: boolean;
  eggGuardianId?: DragonId;
  miniBossTitle?: string;
  summonType?: MonsterTypeId;
  isEggGuardian?: boolean;
  isRareElite?: boolean;
  isPortalTrialEnemy?: boolean;
  monsterType?: MonsterTypeId;
  season2MonsterId?: string;
  bossId?: BossId;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  xpValue: number;
  facingAngle: number;
  walkPhase: number;
  hitFlashTimer: number;
  primaryColor: string;
  accentColor: string;
  glowColor?: string;
  behavior: 'chase' | 'fast_lunge' | 'ranged' | 'phase' | 'swoop' | 'boss';
  actionTimer: number;
  secondaryTimer: number;
  chargeVx: number;
  chargeVy: number;
  chargeTimer: number;
  bossAttackIndex: number;
  bossPhase?: 1 | 2 | 3;
  bossEntranceTimer?: number;
  stunTimer?: number;
  slowTimer: number;
  poisonTimer: number;
  poisonDps: number;
  poisonTickAccum: number;
  burnTimer: number;
  burnDps: number;
  burnTickAccum: number;
  elementalVulnTimer?: number;
  reactionCooldownTimer?: number;
  poisonStacks?: number;
  attackSlowTimer?: number;
  noxMarked?: boolean;
  isTerritorialBoss?: boolean;
  territorialBossId?: string;
  territorialBossTitle?: string;
  patrolHomeX?: number;
  patrolHomeY?: number;
  patrolRadius?: number;
  aggroRadius?: number;
  territorialPatrolAngle?: number;
  isChasingPlayer?: boolean;
  dragonOnly?: boolean;
  divisionHintTimer?: number;
  lastDamageSource?: DamageSource;
  poisonSource?: DamageSource;
  burnSource?: DamageSource;
}

export interface ClueEntity {
  index: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface SecretSanctumEntity {
  x: number;
  y: number;
  unlocked: boolean;
  entered: boolean;
  guardianSpawned: boolean;
  guardianDefeated: boolean;
}

export interface DragonEggPickupEntity {
  eggId: DragonId;
  x: number;
  y: number;
  manifested: boolean;
  collected: boolean;
}

export interface WorldChestEntity {
  id: number;
  x: number;
  y: number;
  rarity: ChestRarity;
  opened: boolean;
  openAnim: number; // 0..1 lid hinge animation
  rewardCoins: number;
  rewardXp: number;
}

export interface WorldNpcEntity {
  x: number;
  y: number;
  name: string;
  title: string;
  accentColor: string;
  greeting: string;
  loreText: string;
  quest: WorldQuestHudState;
}

export interface WorldPortalEntity {
  x: number;
  y: number;
  name: string;
  accentColor: string;
  active: boolean;
  engaged: boolean;
  cleared: boolean;
  trialEnemyIds: Set<number>;
}

export interface CampaignStageObjectEntity {
  id: number;
  kind: 'cage' | 'portal' | 'artifact' | 'protect_ally' | 'secret_seal' | 'material_node';
  x: number;
  y: number;
  radius: number;
  label: string;
  hp?: number;
  maxHp?: number;
  collected: boolean;
  activated: boolean;
  accentColor: string;
  materialId?: string;
  materialName?: string;
}

export interface CompanionDragonEntity {
  dragonId: DragonId;
  level: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingAngle: number;
  wingPhase: number;
  attackTimer: number;
  skillTimer: number;
  skillMaxCooldown: number;
  attackAnimTimer: number;
  skillAnimTimer: number;
  training?: DragonTrainingStats;
  skillCooldowns?: [number, number, number];
  skillMaxCooldowns?: [number, number, number];
  mountPhase?: DragonMountPhase;
  mountMode?: DragonMountMode;
  mountAltitude?: number;
  mountMaxAltitude?: number;
  mountVerticalVelocity?: number;
  mountStamina?: number;
  mountMaxStamina?: number;
  mountBoost?: boolean;
  mountGlide?: boolean;
  mountSkillCooldown?: number;
  mountAttackCooldown?: number;
  mountSkillMaxCooldown?: number;
  mountBankAngle?: number;
  mountPitchAngle?: number;
  mountTransitionTimer?: number;
  mountJumpZ?: number;
  mountJumpVz?: number;
  autonomousAltitude?: number;
  autonomousTargetId?: number | null;
  autonomousBankAngle?: number;
}

export interface ProjectileEntity {
  id: number;
  fromPlayer: boolean;
  source?: DamageSource;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  isCrit: boolean;
  color: string;
  glowColor: string;
  life: number;
  pierce: number;
  hitEnemyIds: Set<number>;
  splashRadius: number;
  homing: boolean;
  style: 'arrow' | 'orb' | 'dagger' | 'enemy_bolt' | 'boss_fire' | 'void_orb';
}

export interface PickupEntity {
  id: number;
  kind: 'xp_common' | 'xp_rare' | 'xp_epic' | 'coin' | 'heal';
  x: number;
  y: number;
  value: number;
  bobPhase: number;
  magnetized: boolean;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  arc: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface RingEffect {
  x: number;
  y: number;
  startRadius: number;
  endRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface TelegraphZone {
  id: number;
  kind: 'circle' | 'cone';
  x: number;
  y: number;
  radius: number;
  angle: number;
  coneArc: number;
  elapsed: number;
  duration: number;
  damage: number;
  color: string;
  bossId: BossId;
  detonated: boolean;
  onHitDebuff?: 'slow' | 'root' | 'burn' | 'poison';
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export class DarkoriaEngine {
  public readonly worldSize: number;
  public readonly hero: HeroDefinition;
  public readonly map: MapDefinition;
  public readonly bossDef: BossDefinition;
  public settings: GameSettings;

  public tick = 0;
  public elapsedSec = 0;
  public totalDurationSec: number;
  public readonly isSurvivalMode: boolean;
  public readonly isPvpArena: boolean;
  public readonly isSafeZone: boolean;
  public readonly isOpenWorld: boolean;
  public readonly openWorldTile: WorldMapTile | null;
  public openWorldPhase: OpenWorldCombatPhase = 'exploration';
  public liveMonsterGroups: LiveMonsterGroup[] = [];
  public liveResourceNodes: LiveResourceNode[] = [];
  public liveTileNpcs: Array<{ npc: WorldNpcDefinition; x: number; y: number }> = [];
  public liveSecrets: Array<{
    id: string;
    title: string;
    kind: string;
    x: number;
    y: number;
    requiresFlight: boolean;
    discovered: boolean;
    accentColor: string;
  }> = [];
  public activeBattleRing: LiveBattleRing | null = null;
  public hiddenEggNest: {
    dragonId: DragonId;
    name: string;
    primaryColor: string;
    glowColor: string;
    mechanic: 'guardian' | 'ice_seal' | 'totems' | 'shadow_rift' | 'celestial_altar';
    guardianName: string;
    x: number;
    y: number;
    collected: boolean;
    ambushTriggered: boolean;
  } | null = null;
  public gatheringAnimTimer = 0;
  private territorialBossRespawnTimer = 0;
  private onOpenWorldResourceGathered?: (payload: {
    itemId: string;
    name: string;
    qty: number;
  }) => void;
  private onOpenWorldGroupDefeated?: (payload: {
    groupName: string;
    totalLevel: number;
    coins: number;
    xp: number;
    materials: Array<{ itemId: string; name: string; qty: number }>;
  }) => void;
  private onOpenWorldDefeat?: () => void;
  private onSeason2BossDefeated?: (bossId: string, bossName: string) => void;
  private onSeason2SecretDiscovered?: (secretId: string, title: string) => void;
  private openWorldDefeatTriggered = false;
  public readonly weaponEnchantment: EquipmentEnchantment | null;
  public readonly skillCooldownMultiplier: number;
  public readonly loadoutElementalDamagePct: number;
  public readonly loadoutHpRegenPerSec: number;
  private loadoutRegenBuffer = 0;
  private readonly dungeonKeysCount: number;
  public survivalWave = 1;
  public bossSpawnAtSec: number;
  public bossWarningSec = 0;
  public bossSpawned = false;
  public bossDefeated = false;

  public player: PlayerEntity;
  public obstacles: Obstacle[] = [];
  /** Paredes/torres/barracas: ninguém atravessa construção. */
  public buildingColliders: BuildingCollider[] = [];
  public enemies: EnemyEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public pickups: PickupEntity[] = [];
  public slashes: SlashEffect[] = [];
  public rings: RingEffect[] = [];
  public telegraphs: TelegraphZone[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];

  public clues: ClueEntity[] = [];
  public secretSanctum: SecretSanctumEntity | null = null;
  public dragonEggPickup: DragonEggPickupEntity | null = null;
  public companion: CompanionDragonEntity | null = null;
  public chests: WorldChestEntity[] = [];
  public worldNpc: WorldNpcEntity | null = null;
  public worldPortal: WorldPortalEntity | null = null;
  public activeWorldEvent: WorldEventHudState | null = null;
  private seasonalEventModifiers: SeasonalEventGameplayModifiers = {
    ...NEUTRAL_SEASONAL_EVENT_MODIFIERS,
  };
  public worldNotice: string | null = null;
  public worldNoticeTimerSec = 0;
  private rareEventTriggered = false;
  private invasionEventTriggered = false;
  public pendingEggDiscovery: {
    eggId: DragonId;
    regionId: CampaignRegionId;
    serverVerified: boolean;
  } | null = null;

  public cameraX: number;
  public cameraY: number;
  public shakeTime = 0;
  public shakeIntensity = 0;

  public kills = 0;
  public damageDealt = 0;
  public critHits = 0;
  public specialCasts = 0;
  public coinsCollectedInMatch = 0;
  public evolutionStacks: Record<string, number> = {};
  public pendingLevelUpChoices: EvolutionDefinition[] | null = null;
  public autoLevelNotice: HudSnapshot['autoLevelNotice'] = null;
  public isPaused = false;
  public isFinished = false;

  // Action-RPG Combat State (4 skills + chargeable Ultimate, tactical Dodge, Combo chain, Boss Phases)
  public skillCooldowns: [number, number, number, number] = [0, 0, 0, 0];
  public ultimateCharge = 45; // 0..100
  public dodgeCooldown = 0;
  public dodgeMaxCooldown = 3.5;
  public dodgeCharges = 2;
  public readonly dodgeMaxCharges = 2;
  public dodgeActiveTimer = 0;
  private dodgeVx = 0;
  private dodgeVy = 0;
  public manualAimAngle: number | null = null;
  public isDefending = false;
  public comboCount = 0;
  public comboTimer = 0;
  public readonly comboMaxTimer = 3.8;
  public basicComboStep: 1 | 2 | 3 = 1;
  private bossPhaseBannerTimerSec = 0;

  // FASE B — Villain System, Player Debuffs, Mini-Boss & Loot Tracking
  public playerSlowTimer = 0;
  public playerPoisonTimer = 0;
  private playerPoisonTick = 0;
  public playerBurnTimer = 0;
  private playerBurnTick = 0;
  private miniBossSpawned = false;
  private miniBossSpawnAtSec = 28;
  public elitesDefeated = 0;
  public miniBossesDefeated = 0;
  public lootDrops: MatchLootDrop[] = [];
  public latestLootBanner: {
    name: string;
    rarity: ItemRarity;
    sourceName: string;
    timerSec: number;
  } | null = null;

  public readonly campaignStageDef: CampaignStageDefinition | null = null;
  public readonly campaignDifficulty: CampaignDifficulty = 'normal';
  private readonly campaignIsFirstClear: boolean = true;
  public campaignStageObjects: CampaignStageObjectEntity[] = [];
  private campaignObjectiveProgress = 0;
  private campaignObjectiveCompleted = false;
  private campaignSideQuestProgress = 0;
  private campaignSideQuestCompleted = false;
  private campaignSecretDiscovered = false;
  private campaignMaterialsEarned: Record<string, { itemId: string; name: string; quantity: number }> = {};
  private campaignDialogueQueue: StoryDialogueLine[] = [];
  private campaignMidDialogueTriggered = false;
  private campaignVictoryDialogueTriggered = false;
  private campaignStageNotice: string | null = null;
  private campaignStageNoticeTimerSec = 0;
  private campaignWaveIndex = 0;
  private campaignWaveTimer = 0;
  private campaignProtectTickTimer = 0;
  private pendingVictoryTimer = 0;
  private pendingVictoryType: MatchResult['victoryType'] | null = null;

  private nextEntityId = 1;
  private spawnTimer = 0.6;
  private waveDrainTimer = 0;
  private pendingWaveSpawns: Array<{
    nearStart: boolean;
    forcedType?: MonsterTypeId;
    forcedX?: number;
    forcedY?: number;
    isPortalTrial?: boolean;
    onSpawned?: (enemy: EnemyEntity) => void;
  }> = [];
  private passiveRegenTimer = 0;
  /** Segundos sem nenhum comando do jogador (perigo de ficar parado). */
  private idleSec = 0;
  private idleWarned = false;
  private lastFps = 60;
  private eggAlreadyOwned = false;
  private eggServerVerified = false;
  private eggVerificationSignature?: string;
  private latestClueTitle: string | null = null;
  private latestClueText: string | null = null;
  private latestNotice: string | null = null;
  private noticeTimerSec = 0;
  public readonly synergyResolution: ResolvedHeroDragonSynergy;
  public readonly heroBalanceDef: BalancedHeroDefinition;
  public readonly dragonSynergyDef: DragonSynergyDefinition | null;
  private rykerTempoStacks = 0;
  private rykerTempoTimer = 0;
  private reactionActiveLock = false;
  // Fonte do dano da seção atual (divisão herói/dragão desmontado).
  private activeDamageSource: DamageSource = 'other';
  private noxMoveBuffTimer = 0;
  private sylvaGroundHealTimer = 0;
  private sylvaGroundHealAccum = 0;
  public playerAbsorbShieldHp = 0;
  public readonly heroEffectivePower: number;
  public readonly chapterNumber: number;
  public dragonFrenzyTimer = 0;
  private aetherionBreathTimer = 1.2;
  private aetherionSpearTimer = 3.5;
  private theronHitCounter = 0;
  private theronShockwaveLock = false;
  private prevToggleMountInput = false;
  private prevTakeoffInput = false;
  private prevLandInput = false;
  private prevMountJumpInput = false;
  private prevMountSkillInput = false;
  private dismountAfterLanding = false;
  private mountAreaNoticeShown = false;
  private readonly enemySnapOuter: EnemyEntity[] = [];
  private readonly enemySnapInner: EnemyEntity[] = [];
  private readonly closestEnemyScratch: EnemyEntity[] = [];
  private readonly closestDistScratch: number[] = [];
  private onFinishCallback?: (result: MatchResult) => void;
  private onClueCollectedCallback?: (regionId: CampaignRegionId, clueIndex: number) => void;
  private onGuardianDefeatedCallback?: (regionId: CampaignRegionId) => void;
  private onEggCollectedCallback?: (
    regionId: CampaignRegionId,
    eggId: DragonId,
    cluesFound: number[]
  ) => void;

  private fillEnemySnapshot(target: EnemyEntity[] = this.enemySnapOuter): EnemyEntity[] {
    target.length = 0;
    const src = this.enemies;
    for (let i = 0; i < src.length; i++) {
      target.push(src[i]);
    }
    return target;
  }

  private fillClosestEnemies(refX: number, refY: number, limit: number): EnemyEntity[] {
    const out = this.closestEnemyScratch;
    const dists = this.closestDistScratch;
    out.length = 0;
    dists.length = 0;
    const src = this.enemies;
    if (src.length === 0 || limit <= 0) return out;
    // Fast O(N * K) insertion without cloning or sorting the whole enemy array
    for (let i = 0; i < src.length; i++) {
      const e = src[i];
      // Skills do dragão desmontado miram só os monstros dele.
      if (!canDamageEnemy(this.activeDamageSource, e)) continue;
      const dx = e.x - refX;
      const dy = e.y - refY;
      const dSq = dx * dx + dy * dy;
      if (out.length < limit) {
        let pos = out.length;
        while (pos > 0 && dists[pos - 1] > dSq) {
          pos--;
        }
        out.splice(pos, 0, e);
        dists.splice(pos, 0, dSq);
      } else if (dSq < dists[limit - 1]) {
        let pos = limit - 1;
        while (pos > 0 && dists[pos - 1] > dSq) {
          out[pos] = out[pos - 1];
          dists[pos] = dists[pos - 1];
          pos--;
        }
        out[pos] = e;
        dists[pos] = dSq;
      }
    }
    return out;
  }

  constructor(options: {
    heroId: HeroDefinition['id'];
    heroLevel?: number;
    equippedPowerPct?: number;
    mapId: MapDefinition['id'];
    effectiveStats: HeroStats;
    settings: GameSettings;
    activeDragon?: {
      dragonId: DragonId;
      level: number;
      training?: Partial<DragonTrainingStats>;
    } | null;
    initialMountState?: {
      mounted: boolean;
      mode: DragonMountMode;
      altitude: number;
    } | null;
    initialSessionState?: OpenWorldSessionTransferState | null;
    eggAlreadyOwned?: boolean;
    isSurvivalMode?: boolean;
    isPvpArena?: boolean;
    isSafeZone?: boolean;
    isOpenWorld?: boolean;
    worldSize?: number;
    openWorldTile?: WorldMapTile | null;
    initialSpawn?: { x: number; y: number; facingAngle?: number };
    onOpenWorldResourceGathered?: (payload: { itemId: string; name: string; qty: number }) => void;
    onOpenWorldGroupDefeated?: (payload: {
      groupName: string;
      totalLevel: number;
      coins: number;
      xp: number;
      materials: Array<{ itemId: string; name: string; qty: number }>;
    }) => void;
    onOpenWorldDefeat?: () => void;
    onSeason2BossDefeated?: (bossId: string, bossName: string) => void;
    onSeason2SecretDiscovered?: (secretId: string, title: string) => void;
    weaponEnchantment?: EquipmentEnchantment | null;
    skillCooldownMultiplier?: number;
    loadoutPassives?: HeroLoadoutPassives;
    dungeonKeysCount?: number;
    campaignStage?: {
      stageId: string;
      difficulty: CampaignDifficulty;
      isFirstClear: boolean;
    };
    onClueCollected?: (regionId: CampaignRegionId, clueIndex: number) => void;
    onGuardianDefeated?: (regionId: CampaignRegionId) => void;
    onEggCollected?: (
      regionId: CampaignRegionId,
      eggId: DragonId,
      cluesFound: number[]
    ) => void;
    onFinish?: (result: MatchResult) => void;
  }) {
    this.worldSize = Math.max(
      1200,
      Math.round(options.worldSize ?? options.openWorldTile?.worldSizePx ?? 2200)
    );
    this.hero = HERO_MAP[options.heroId];
    this.synergyResolution = resolveHeroDragonSynergy(
      options.heroId,
      options.activeDragon?.dragonId ?? null
    );
    this.heroBalanceDef = this.synergyResolution.heroBalance;
    this.dragonSynergyDef = this.synergyResolution.dragonSynergy;
    this.campaignStageDef =
      options.campaignStage?.stageId && CAMPAIGN_STAGE_MAP[options.campaignStage.stageId]
        ? CAMPAIGN_STAGE_MAP[options.campaignStage.stageId]
        : null;
    this.campaignDifficulty = options.campaignStage?.difficulty ?? 'normal';
    this.campaignIsFirstClear = options.campaignStage?.isFirstClear ?? true;

    const effectiveMapId = this.campaignStageDef ? this.campaignStageDef.mapId : options.mapId;
    this.map = MAP_LOOKUP[effectiveMapId];
    const chapterDef = this.campaignStageDef
      ? CAMPAIGN_CHAPTER_MAP[this.campaignStageDef.chapterId]
      : null;
    const parsedChapter = this.campaignStageDef
      ? parseInt(this.campaignStageDef.chapterId.replace('cap_', ''), 10)
      : Math.round(1 + Math.max(0, this.map.rewardMultiplier - 1) * 4.2);
    this.chapterNumber = Number.isFinite(parsedChapter) && parsedChapter >= 1 ? parsedChapter : 1;
    this.heroEffectivePower = calculateDynamicHeroPower({
      heroId: options.heroId,
      heroLevel: options.heroLevel ?? 1,
      equippedPowerPct: options.equippedPowerPct ?? 0,
      activeDragonLevel: options.activeDragon?.level ?? 0,
    });
    this.bossDef =
      this.campaignStageDef?.bossId
        ? BOSS_MAP[this.campaignStageDef.bossId]
        : chapterDef?.bossId
          ? BOSS_MAP[chapterDef.bossId]
          : BOSS_MAP[this.map.bossId];

    this.settings = options.settings;
    this.isPvpArena = Boolean(options.isPvpArena);
    this.openWorldTile = options.openWorldTile ?? null;
    this.isSafeZone = Boolean(options.isSafeZone ?? this.openWorldTile?.isSafeZone);
    this.isOpenWorld = Boolean(options.isOpenWorld || this.openWorldTile || this.isSafeZone);
    this.onOpenWorldResourceGathered = options.onOpenWorldResourceGathered;
    this.onOpenWorldGroupDefeated = options.onOpenWorldGroupDefeated;
    this.onOpenWorldDefeat = options.onOpenWorldDefeat;
    this.onSeason2BossDefeated = options.onSeason2BossDefeated;
    this.onSeason2SecretDiscovered = options.onSeason2SecretDiscovered;
    this.isSurvivalMode =
      Boolean(options.isSurvivalMode) &&
      !this.campaignStageDef &&
      !this.isPvpArena &&
      !this.isOpenWorld;
    this.weaponEnchantment = options.weaponEnchantment ?? null;
    this.skillCooldownMultiplier = Math.max(0.45, Math.min(1, options.skillCooldownMultiplier ?? 1));
    this.loadoutElementalDamagePct = Math.max(0, options.loadoutPassives?.elementalDamagePct ?? 0);
    this.loadoutHpRegenPerSec = Math.max(0, options.loadoutPassives?.hpRegenPerSec ?? 0);
    this.dungeonKeysCount = Math.max(0, options.dungeonKeysCount ?? 0);
    this.totalDurationSec = this.campaignStageDef
      ? this.campaignStageDef.durationSec
      : options.settings.matchDurationSec || 600;
    this.bossSpawnAtSec = this.campaignStageDef
      ? this.campaignStageDef.objectiveType === 'defeat_boss'
        ? Math.max(45, Math.round(this.totalDurationSec * 0.52))
        : Math.round(this.totalDurationSec * 0.78)
      : this.isSurvivalMode
        ? 120
        : Math.round(this.totalDurationSec * 0.48);
    this.miniBossSpawnAtSec = this.campaignStageDef
      ? Math.max(24, Math.round(this.totalDurationSec * 0.25))
      : this.isSurvivalMode
        ? 35
        : Math.max(22, Math.round(this.totalDurationSec * 0.24));
    this.eggAlreadyOwned = Boolean(options.eggAlreadyOwned);
    this.onClueCollectedCallback = options.onClueCollected;
    this.onGuardianDefeatedCallback = options.onGuardianDefeated;
    this.onEggCollectedCallback = options.onEggCollected;
    this.onFinishCallback = options.onFinish;

    const center = this.worldSize / 2;
    const spawnX =
      options.initialSpawn && Number.isFinite(options.initialSpawn.x)
        ? Math.max(72, Math.min(this.worldSize - 72, options.initialSpawn.x))
        : center;
    const spawnY =
      options.initialSpawn && Number.isFinite(options.initialSpawn.y)
        ? Math.max(72, Math.min(this.worldSize - 72, options.initialSpawn.y))
        : center;
    const spawnFacing =
      options.initialSpawn && Number.isFinite(options.initialSpawn.facingAngle)
        ? options.initialSpawn.facingAngle!
        : 0;
    const st = options.effectiveStats;

    this.player = {
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: 0,
      radius: 21,
      facingAngle: spawnFacing,
      hp: st.maxHp,
      maxHp: st.maxHp,
      damage: st.damage,
      attackSpeed: st.attackSpeed,
      moveSpeed: st.moveSpeed,
      range: st.range,
      critChance: st.critChance,
      critMultiplier: 1.75,
      armor: st.armor,
      extraProjectiles: 0,
      pickupRadius: 112,
      vampirismHeal: 0,
      thornsRatio: 0,
      specialPowerMult: 1,
      specialCooldown: 0,
      specialMaxCooldown: this.hero.specialSkill.cooldown,
      attackTimer: 0.25,
      swingAnimTimer: 0,
      swingAngle: 0,
      walkPhase: 0,
      hitFlashTimer: 0,
      iFrames: 0,
      shieldTimer: 0,
      invulnerableTimer: 0,
      stealthTimer: 0,
      xp: 0,
      xpToNext: this.getXpToNextLevel(1),
      level: 1,
    };

    const baseDodgeCd = 3.5;
    const dodgeReduction = Math.min(0.45, options.loadoutPassives?.dodgeCooldownPct ?? 0);
    this.dodgeMaxCooldown = Math.max(1.4, +(baseDodgeCd * (1 - dodgeReduction)).toFixed(2));
    this.dodgeCharges = this.dodgeMaxCharges;
    this.dodgeCooldown = 0;
    this.skillCooldowns = [0, 0, 0, 0];
    this.ultimateCharge = 45;

    if (options.initialSessionState) {
      this.restoreSessionTransferState(options.initialSessionState);
    }

    this.cameraX = spawnX;
    this.cameraY = spawnY;

    if (options.activeDragon) {
      const training = normalizeDragonTraining(options.activeDragon.training);
      const dStats = getDragonEffectiveStats(
        options.activeDragon.dragonId,
        options.activeDragon.level,
        training
      );
      const skillDefs = DRAGON_SKILLS_MAP[options.activeDragon.dragonId];
      const maxCds: [number, number, number] = [
        Math.max(2.4, +(skillDefs[0].cooldown * dStats.cooldownMultiplier).toFixed(2)),
        Math.max(3.6, +(skillDefs[1].cooldown * dStats.cooldownMultiplier).toFixed(2)),
        Math.max(5.5, +(skillDefs[2].cooldown * dStats.cooldownMultiplier).toFixed(2)),
      ];
      const mountProfile = DRAGON_MOUNT_PROFILES[options.activeDragon.dragonId];
      const mountPerks = getDragonMountTierPerks(options.activeDragon.level);
      const areaRules = this.getMountAreaRules();
      const maxMountStamina = Math.round(mountProfile.maxStamina * mountPerks.staminaMultiplier);
      const maxMountAltitude = Math.min(
        areaRules.canFly ? areaRules.maxAllowedAltitude : mountProfile.maxAltitude,
        Math.round(mountProfile.maxAltitude * mountPerks.maxAltitudeMultiplier)
      );

      let initPhase: DragonMountPhase = 'dismounted';
      let initMode: DragonMountMode = 'ground';
      let initAltitude = 0;

      if (options.initialMountState?.mounted && mountPerks.mountUnlocked && areaRules.canMount) {
        if (options.initialMountState.mode === 'air' && areaRules.canFly && !areaRules.autoLandOnEnter) {
          initPhase = 'flying';
          initMode = 'air';
          initAltitude = Math.min(
            maxMountAltitude,
            Math.max(
              mountProfile.minFlightAltitude,
              options.initialMountState.altitude || mountProfile.minFlightAltitude
            )
          );
        } else {
          initPhase = 'mounted_ground';
          initMode = 'ground';
          initAltitude = 0;
        }
      }

      const compStartX = initPhase !== 'dismounted' ? spawnX : Math.max(60, Math.min(this.worldSize - 60, spawnX - 72));
      const compStartY = initPhase !== 'dismounted' ? spawnY : Math.max(60, Math.min(this.worldSize - 60, spawnY - 48));

      this.companion = {
        dragonId: options.activeDragon.dragonId,
        level: options.activeDragon.level,
        x: compStartX,
        y: compStartY,
        vx: 0,
        vy: 0,
        facingAngle: spawnFacing,
        wingPhase: 0,
        attackTimer: 0.75,
        skillTimer: Math.min(2.6, maxCds[0] * 0.4),
        skillMaxCooldown: maxCds[0],
        attackAnimTimer: 0,
        skillAnimTimer: 0,
        training,
        skillCooldowns: [
          Math.min(2.6, maxCds[0] * 0.4),
          Math.min(4.2, maxCds[1] * 0.45),
          Math.min(6.0, maxCds[2] * 0.45),
        ],
        skillMaxCooldowns: maxCds,
        mountPhase: initPhase,
        mountMode: initMode,
        mountAltitude: initAltitude,
        mountMaxAltitude: maxMountAltitude,
        mountVerticalVelocity: 0,
        mountStamina: maxMountStamina,
        mountMaxStamina: maxMountStamina,
        mountBoost: false,
        mountGlide: false,
        mountSkillCooldown: 0,
        mountSkillMaxCooldown: mountProfile.specialSkill.cooldownSec,
        mountBankAngle: 0,
        mountPitchAngle: 0,
        mountTransitionTimer: 0,
        mountJumpZ: 0,
        mountJumpVz: 0,
      };

      // Apply dragon aura & favored elemental synergy passive to the hero
      if (this.dragonSynergyDef) {
        const auraPct = Math.max(0, this.dragonSynergyDef.passiveAura.heroBuffPct);
        if (this.dragonSynergyDef.dragonId === 'ignar') {
          // Brasa do Soberano: +10% dano de fogo/elemental e +10% dano crítico
          this.loadoutElementalDamagePct = +(this.loadoutElementalDamagePct + auraPct).toFixed(3);
          this.player.critMultiplier = +(this.player.critMultiplier + auraPct).toFixed(3);
        } else if (this.dragonSynergyDef.dragonId === 'aetherion') {
          // Égide do Alvorecer: +15% poder de Ultimate e dano contra Chefes
          this.player.specialPowerMult = +(this.player.specialPowerMult * (1 + auraPct)).toFixed(3);
        } else if (this.dragonSynergyDef.dragonId === 'noxar') {
          // Manto Noturno: +10% chance de esquiva/recarga de dash e roubo de vida
          this.dodgeMaxCooldown = Math.max(1.25, +(this.dodgeMaxCooldown * (1 - auraPct)).toFixed(2));
        }

        if (this.synergyResolution.isFavoredElement) {
          const synPct = this.heroBalanceDef.synergyPassive.elementalSynergyBonusPct;
          if (this.hero.id === 'kael') {
            this.player.critMultiplier = +(this.player.critMultiplier + synPct).toFixed(3);
          } else if (this.hero.id === 'ryker') {
            this.player.attackSpeed = +(this.player.attackSpeed * (1 + synPct)).toFixed(2);
          }
        }
      }
    }

    this.generateObstacles();
    if (this.isOpenWorld && this.openWorldTile) {
      this.setupOpenWorldPhase2(this.openWorldTile);
    } else if (!this.isPvpArena && !this.isSafeZone) {
      if (this.campaignStageDef) {
        this.setupNarrativeCampaignStage();
      } else if (this.map.isCampaignRegion && this.map.eggId) {
        this.setupCampaignExpedition(this.map.eggId);
      }
      this.setupOpenWorld();

      // Doubled initial encounter density (6 -> 12), progressively queued above safe mobile cap
      for (let i = 0; i < 12; i++) {
        this.queueOrSpawnMonster(true);
      }
    }
  }

  public sampleTerrainHeight(x: number, y: number): number {
    if (this.openWorldTile && isSeason2TileId(this.openWorldTile.id)) {
      return sampleSeason2TerrainHeightMeters(this.openWorldTile.id, x, y, this.worldSize);
    }
    return 0;
  }

  private spawnTerritorialBoss(tb: WorldTerritorialBossDef, tile: WorldMapTile): void {
    const ws = this.worldSize;
    const base = this.bossDef;
    const spawnX = Math.max(220, Math.min(ws - 220, Math.round(tb.xPct * ws)));
    const spawnY = Math.max(220, Math.min(ws - 220, Math.round(tb.yPct * ws)));
    const levelMid = Math.round((tile.levelRange[0] + tile.levelRange[1]) * 0.5);
    const scale = 1 + Math.max(0, levelMid - 10) * 0.055;
    const fight = resolveBossFightStats({
      scaledHp: Math.round(base.hp * scale * tb.hpMultiplier),
      scaledDamage: Math.round(base.damage * (0.92 + Math.max(0, levelMid - 10) * 0.032)),
      heroEffectivePower: this.heroEffectivePower,
      playerMaxHp: this.player.maxHp,
      kind: 'territorial_boss',
    });
    const hp = fight.hp;
    const damage = fight.damage;
    const speed = Math.round(base.speed * tb.speedMultiplier);

    const bossEntity: EnemyEntity = {
      id: this.nextEntityId++,
      kind: 'boss',
      enemyCategory: 'chefe_lendario',
      modifiers: ['blindado'],
      tacticalRole: 'protector',
      flankSign: 1,
      dodgeCooldown: 0,
      modifierPulseTimer: 4.0,
      bossId: base.id,
      name: tb.name,
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: 0,
      radius: Math.round(base.radius * 1.15),
      hp,
      maxHp: hp,
      damage,
      speed,
      xpValue: 560,
      facingAngle: Math.atan2(this.player.y - spawnY, this.player.x - spawnX),
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: tb.color,
      accentColor: tb.accentColor,
      glowColor: tb.accentColor,
      behavior: 'boss',
      actionTimer: 2.2,
      secondaryTimer: 0,
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      bossPhase: 1,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickAccum: 0,
      isTerritorialBoss: true,
      territorialBossId: tb.id,
      territorialBossTitle: tb.title,
      patrolHomeX: spawnX,
      patrolHomeY: spawnY,
      patrolRadius: tb.patrolRadius,
      aggroRadius: tb.aggroRadius,
      territorialPatrolAngle: 0,
      isChasingPlayer: false,
    };

    this.resolveWorldAndObstacleCollision(bossEntity);
    this.enemies.push(bossEntity);
  }

  private setupOpenWorldPhase2(tile: WorldMapTile): void {
    const ws = this.worldSize;
    this.liveTileNpcs = tile.npcs.map((npc) => ({
      npc,
      x: Math.round(npc.xPct * ws),
      y: Math.round(npc.yPct * ws),
    }));

    const bp = getSeason2BlueprintById(tile.id);
    this.liveSecrets = (bp?.secrets ?? []).map((sec) => ({
      id: sec.id,
      title: sec.title,
      kind: sec.kind,
      x: Math.max(180, Math.min(ws - 180, Math.round(sec.xPct * ws))),
      y: Math.max(180, Math.min(ws - 180, Math.round(sec.yPct * ws))),
      requiresFlight: Boolean(sec.requiresFlight),
      discovered: false,
      accentColor: sec.accentColor,
    }));

    if (tile.isSafeZone) {
      this.liveMonsterGroups = [];
      this.liveResourceNodes = [];
      return;
    }

    // Build biome resource gathering nodes
    const nodesSource =
      tile.resourceNodes.length > 0
        ? tile.resourceNodes
        : [
            { id: `${tile.id}_res_1`, name: 'Veio Natural', kind: 'erva' as const, xPct: 0.28, yPct: 0.72 },
            { id: `${tile.id}_res_2`, name: 'Veio Natural', kind: 'minerio' as const, xPct: 0.74, yPct: 0.28 },
          ];
    this.liveResourceNodes = nodesSource.map((res, idx) => {
      const mat = getResourceMaterialForNode(res.kind);
      return {
        id: res.id || `${tile.id}_res_${idx}`,
        name: res.name || mat.name,
        kind: res.kind,
        itemId: mat.itemId,
        materialName: mat.name,
        color: mat.color,
        x: Math.max(190, Math.min(ws - 190, Math.round(res.xPct * ws))),
        y: Math.max(190, Math.min(ws - 190, Math.round(res.yPct * ws))),
        gathered: false,
        respawnTimerSec: 0,
      };
    });

    // Build 6 to 10 visible roaming monster groups (~2x density, no infinite random spawning!)
    const groupAnchors: Array<[number, number]> = [
      [0.24, 0.26],
      [0.5, 0.22],
      [0.76, 0.26],
      [0.22, 0.5],
      [0.78, 0.5],
      [0.26, 0.74],
      [0.5, 0.78],
      [0.74, 0.74],
      [0.38, 0.42],
      [0.62, 0.58],
    ];
    const basePool = tile.monsterGroups.length > 0 ? tile.monsterGroups : [];
    const targetCount = Math.max(6, Math.min(10, Math.max(6, basePool.length * 2)));
    const biomePrefixes: Record<string, string> = {
      cursed_forest: 'Bando da Floresta',
      noxar_swamp: 'Matilha do Pântano',
      ancient_ruins: 'Guarda das Ruínas',
      aetherion_sanctuary: 'Corte de Aetherion',
      ignar_volcanic: 'Horda Vulcânica',
      glacius_peaks: 'Tropa Glacial',
      bastilha_hub: 'Patrulha',
    };
    const prefix = biomePrefixes[tile.biome] ?? 'Bando Sombrio';

    this.liveMonsterGroups = [];
    for (let i = 0; i < targetCount; i++) {
      const primary = basePool[i % Math.max(1, basePool.length)];
      const secondary = basePool[(i + 1) % Math.max(1, basePool.length)];
      const members: LiveMonsterGroup['members'] = [];
      if (primary) {
        members.push({
          monsterType: primary.monsterType,
          season2MonsterId: primary.season2MonsterId,
          count: Math.max(2, Math.min(6, primary.count || 4)),
          level: primary.level || tile.levelRange[0],
          isElite: primary.isElite,
        });
      } else {
        members.push({ monsterType: 'shadow_wolf', count: 4, level: tile.levelRange[0] });
      }
      if (secondary && secondary.id !== primary?.id) {
        members.push({
          monsterType: secondary.monsterType,
          season2MonsterId: secondary.season2MonsterId,
          count: 2,
          level: secondary.level || tile.levelRange[1],
          isElite: secondary.isElite || i === targetCount - 1,
        });
      }
      const totalLevel = members.reduce((sum, m) => sum + m.level * m.count, 0);
      const [ax, ay] = groupAnchors[i % groupAnchors.length];
      const homeX = Math.round(ax * ws);
      const homeY = Math.round(ay * ws);
      const aggressive = i % 2 === 1 || tile.levelRange[0] >= 11;
      this.liveMonsterGroups.push({
        id: `${tile.id}_grp_${i + 1}`,
        name:
          resolveSeason2MonsterVariant(primary?.season2MonsterId)?.def.name ??
          `${prefix} #${i + 1}`,
        members,
        totalLevel,
        x: homeX,
        y: homeY,
        homeX,
        homeY,
        patrolAngle: (Math.PI * 2 * i) / targetCount,
        patrolSpeed: 0.42 + (i % 3) * 0.14,
        patrolRadius: 72 + (i % 2) * 28,
        aggressive,
        aggroRadius: aggressive ? 148 : 0,
        touchRadius: 68,
        state: 'patrolling',
        respawnTimerSec: 0,
        color: aggressive ? '#EF4444' : '#F59E0B',
      });
    }

    // Populate hidden dragon egg nest if this tile hosts one
    const hiddenDef = getHiddenEggForTile(tile.id);
    if (hiddenDef) {
      this.hiddenEggNest = {
        dragonId: hiddenDef.dragonId,
        name: hiddenDef.name,
        primaryColor: hiddenDef.primaryColor,
        glowColor: hiddenDef.glowColor,
        mechanic: hiddenDef.mechanic,
        guardianName: hiddenDef.guardianName,
        x: Math.max(200, Math.min(ws - 200, Math.round(hiddenDef.nestPct.x * ws))),
        y: Math.max(200, Math.min(ws - 200, Math.round(hiddenDef.nestPct.y * ws))),
        collected: false,
        ambushTriggered: false,
      };
    } else {
      this.hiddenEggNest = null;
    }

    if (tile.territorialBoss) {
      this.spawnTerritorialBoss(tile.territorialBoss, tile);
    }
  }

  public getHiddenEggProximity(): {
    distMeters: number;
    withinAura: boolean;
    canInteract: boolean;
  } | null {
    const nest = this.hiddenEggNest;
    if (!nest || nest.collected) return null;
    const distPx = Math.hypot(nest.x - this.player.x, nest.y - this.player.y);
    const distMeters = Math.max(0, Math.round(distPx / 36));
    return {
      distMeters,
      withinAura: distMeters <= HIDDEN_EGG_PROXIMITY_METERS,
      canInteract: distPx <= 130,
    };
  }

  public getTrackingScrollDirection(): {
    eggName: string;
    direction: string;
    distMeters: number;
  } | null {
    const nest = this.hiddenEggNest;
    if (!nest || nest.collected) return null;
    const distPx = Math.hypot(nest.x - this.player.x, nest.y - this.player.y);
    return {
      eggName: nest.name,
      direction: getCompassDirectionLabel(this.player.x, this.player.y, nest.x, nest.y),
      distMeters: Math.max(0, Math.round(distPx / 36)),
    };
  }

  public getNearestOpenWorldInteractable(): OpenWorldInteractable | null {
    if (!this.isOpenWorld) return null;
    const px = this.player.x;
    const py = this.player.y;
    let best: OpenWorldInteractable | null = null;

    if (this.openWorldPhase === 'exploration') {
      for (const entry of this.liveTileNpcs) {
        const d = Math.hypot(entry.x - px, entry.y - py);
        if (d <= 125 && (!best || d < best.dist)) {
          best = { kind: 'npc', npc: entry.npc, dist: d };
        }
      }
      for (const node of this.liveResourceNodes) {
        if (node.gathered) continue;
        const d = Math.hypot(node.x - px, node.y - py);
        if (d <= 112 && (!best || d < best.dist)) {
          best = { kind: 'resource', node, dist: d };
        }
      }
      for (const grp of this.liveMonsterGroups) {
        if (grp.state !== 'patrolling') continue;
        const d = Math.hypot(grp.x - px, grp.y - py);
        if (d <= 135 && (!best || d < best.dist)) {
          best = { kind: 'group', group: grp, dist: d };
        }
      }
    }
    return best;
  }

  public gatherResourceNode(nodeId: string): { itemId: string; name: string; qty: number } | null {
    const node = this.liveResourceNodes.find((n) => n.id === nodeId);
    if (!node || node.gathered) return null;
    node.gathered = true;
    node.respawnTimerSec = 30;
    this.gatheringAnimTimer = 0.55;
    this.player.swingAnimTimer = 0.35;
    const qty = 1 + (Math.random() < 0.35 ? 1 : 0);
    audioEngine.playXpPickup();
    this.spawnBurst(node.x, node.y, node.color, 12);
    this.addFloatingText(node.x, node.y - 36, `+${qty} ${node.materialName}`, node.color, 1.05);
    this.pushWorldNotice(`Coletado: ${qty}x ${node.materialName}`, 2.8);
    const payload = { itemId: node.itemId, name: node.materialName, qty };
    this.onOpenWorldResourceGathered?.(payload);
    return payload;
  }

  public engageMonsterGroup(groupId: string): boolean {
    if (!this.isOpenWorld || this.openWorldPhase === 'battle') return false;
    const grp = this.liveMonsterGroups.find((g) => g.id === groupId && g.state === 'patrolling');
    if (!grp) return false;

    const ringX = Math.max(380, Math.min(this.worldSize - 380, (this.player.x + grp.x) * 0.5));
    const ringY = Math.max(380, Math.min(this.worldSize - 380, (this.player.y + grp.y) * 0.5));
    const radius = 360;

    grp.state = 'engaged';
    this.openWorldPhase = 'battle';
    const enemyIds = new Set<number>();

    let idx = 0;
    const totalEnemies = grp.members.reduce((acc, m) => acc + m.count, 0);
    for (const member of grp.members) {
      for (let c = 0; c < member.count; c++) {
        const angle = (Math.PI * 2 * idx) / Math.max(1, totalEnemies) + 0.4;
        const sx = ringX + Math.cos(angle) * 180;
        const sy = ringY + Math.sin(angle) * 180;
        const spawned = this.spawnMonster(Boolean(member.isElite), member.monsterType, sx, sy, member.season2MonsterId);
        enemyIds.add(spawned.id);
        idx++;
      }
    }

    this.activeBattleRing = {
      x: ringX,
      y: ringY,
      radius,
      groupId: grp.id,
      groupName: grp.name,
      totalLevel: grp.totalLevel,
      enemyIds,
      remainingEnemies: enemyIds.size,
    };

    audioEngine.playPortalActivate();
    this.spawnRing(ringX, ringY, 40, radius, '#A855F7', 0.65, 8);
    this.addFloatingText(ringX, ringY - 48, `BATALHA · ${grp.name.toUpperCase()}`, '#FDE047', 1.2);
    this.pushWorldNotice(`Combate iniciado contra ${grp.name} (Nv. ${grp.totalLevel})!`, 3.6);
    return true;
  }

  private updateOpenWorldPhase2(dt: number): void {
    if (this.gatheringAnimTimer > 0) {
      this.gatheringAnimTimer = Math.max(0, this.gatheringAnimTimer - dt);
    }

    // Respawn territorial boss after cooldown if defeated
    if (this.territorialBossRespawnTimer > 0) {
      this.territorialBossRespawnTimer = Math.max(0, this.territorialBossRespawnTimer - dt);
      if (
        this.territorialBossRespawnTimer === 0 &&
        this.openWorldTile?.territorialBoss &&
        !this.enemies.some((e) => e.isTerritorialBoss)
      ) {
        this.spawnTerritorialBoss(this.openWorldTile.territorialBoss, this.openWorldTile);
        this.pushWorldNotice(
          `${this.openWorldTile.territorialBoss.name} retornou à patrulha territorial!`,
          4.5
        );
      }
    }

    // Detect Season 2 secret POI discovery (ground or aerial flight altitude)
    const mountAlt = this.companion?.mountAltitude ?? 0;
    for (const sec of this.liveSecrets) {
      if (sec.discovered) continue;
      if (sec.requiresFlight && mountAlt < 58) continue;
      if (Math.hypot(this.player.x - sec.x, this.player.y - sec.y) <= 175) {
        sec.discovered = true;
        this.spawnRing(sec.x, sec.y, 20, 190, sec.accentColor, 0.72, 6);
        this.spawnBurst(sec.x, sec.y, sec.accentColor, 18);
        this.addFloatingText(sec.x, sec.y - 42, `DESCOBERTO: ${sec.title.toUpperCase()}`, sec.accentColor, 1.18);
        this.pushWorldNotice(`Local Secreto Descoberto: ${sec.title}`, 5.0);
        audioEngine.playQuestComplete();
        this.onSeason2SecretDiscovered?.(sec.id, sec.title);
      }
    }

    // Tick resource node respawn timers
    for (const node of this.liveResourceNodes) {
      if (node.gathered && node.respawnTimerSec > 0) {
        node.respawnTimerSec = Math.max(0, node.respawnTimerSec - dt);
        if (node.respawnTimerSec === 0) {
          node.gathered = false;
        }
      }
    }

    // Tick patrolling & respawning monster groups
    for (const grp of this.liveMonsterGroups) {
      if (grp.state === 'respawning') {
        grp.respawnTimerSec = Math.max(0, grp.respawnTimerSec - dt);
        if (grp.respawnTimerSec === 0) {
          grp.state = 'patrolling';
          grp.x = grp.homeX;
          grp.y = grp.homeY;
        }
      } else if (grp.state === 'patrolling' && this.openWorldPhase === 'exploration') {
        grp.patrolAngle += grp.patrolSpeed * dt;
        grp.x = grp.homeX + Math.cos(grp.patrolAngle) * grp.patrolRadius;
        grp.y = grp.homeY + Math.sin(grp.patrolAngle * 0.85) * (grp.patrolRadius * 0.72);

        const dist = Math.hypot(this.player.x - grp.x, this.player.y - grp.y);
        const lowFlightForAmbush = (this.companion?.mountAltitude ?? 0) < 58;
        if (
          this.elapsedSec >= 1.2 &&
          lowFlightForAmbush &&
          (dist <= grp.touchRadius || (grp.aggressive && dist <= grp.aggroRadius))
        ) {
          this.engageMonsterGroup(grp.id);
          break;
        }
      }
    }

    // Enforce circular runic battle perimeter and detect victory
    if (this.openWorldPhase === 'battle' && this.activeBattleRing) {
      const ring = this.activeBattleRing;
      const clampInsideRing = (ent: { x: number; y: number }, margin: number) => {
        const dx = ent.x - ring.x;
        const dy = ent.y - ring.y;
        const d = Math.hypot(dx, dy);
        const maxR = Math.max(60, ring.radius - margin);
        if (d > maxR && d > 0.001) {
          ent.x = ring.x + (dx / d) * maxR;
          ent.y = ring.y + (dy / d) * maxR;
        }
      };
      clampInsideRing(this.player, this.player.radius + 8);

      let alive = 0;
      for (const e of this.enemies) {
        if (ring.enemyIds.has(e.id) && e.hp > 0) {
          alive++;
          clampInsideRing(e, e.radius + 8);
        }
      }
      ring.remainingEnemies = alive;

      if (alive === 0) {
        const defeatedGrp = this.liveMonsterGroups.find((g) => g.id === ring.groupId);
        if (defeatedGrp) {
          defeatedGrp.state = 'respawning';
          defeatedGrp.respawnTimerSec = 45;
        }
        const coins = Math.round(80 + ring.totalLevel * 18);
        const xp = Math.round(60 + ring.totalLevel * 14);
        const dropMat =
          this.openWorldTile?.biome === 'ancient_ruins' ||
          this.openWorldTile?.biome === 'aetherion_sanctuary'
            ? { itemId: 'mat_ancient_scale', name: 'Escama Antiga', qty: 1 }
            : this.openWorldTile?.biome === 'ignar_volcanic' ||
                this.openWorldTile?.biome === 'glacius_peaks'
              ? { itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 2 }
              : { itemId: 'mat_arcane_herb', name: 'Erva Arcana', qty: 1 };

        this.player.xp += xp;
        this.spawnBurst(this.player.x, this.player.y, '#FBBF24', 18);
        this.addFloatingText(this.player.x, this.player.y - 44, `VITÓRIA! +${coins}🪙 +${xp}XP`, '#FDE047', 1.2);
        this.pushWorldNotice(`Grupo derrotado! +${coins} moedas, +${dropMat.qty}x ${dropMat.name}`, 4.5);
        this.onOpenWorldGroupDefeated?.({
          groupName: ring.groupName,
          totalLevel: ring.totalLevel,
          coins,
          xp,
          materials: [dropMat],
        });
        this.activeBattleRing = null;
        this.openWorldPhase = 'exploration';
      }
    }
  }

  public getDynamicEnemyScaling(): DynamicEnemyScalingResult {
    const progressRatio = this.isSurvivalMode
      ? Math.min(1.5, this.elapsedSec / 240)
      : Math.min(1.2, this.elapsedSec / Math.max(1, this.totalDurationSec));
    return calculateDynamicEnemyScaling({
      heroEffectivePower: this.heroEffectivePower,
      chapterNumber: this.chapterNumber,
      difficulty: this.campaignDifficulty,
      progressRatio,
    });
  }

  public acceptNpcQuest(): void {
    if (!this.worldNpc || this.worldNpc.quest.status !== 'available') return;
    this.worldNpc.quest.status = 'active';
    audioEngine.playUiClick();
    if (this.worldNpc.quest.kind === 'chests') {
      const openedNow = this.chests.filter((c) => c.opened).length;
      this.worldNpc.quest.progress = Math.min(this.worldNpc.quest.target, openedNow);
      if (this.worldNpc.quest.progress >= this.worldNpc.quest.target) {
        this.completeNpcQuest();
        return;
      }
    }
    this.pushWorldNotice(`Missão Aceita: ${this.worldNpc.quest.title}`, 4.5);
  }

  public activateDungeonPortal(): void {
    const portal = this.worldPortal;
    if (!portal || !portal.active || portal.engaged || portal.cleared) return;
    portal.engaged = true;
    audioEngine.playPortalActivate();
    this.triggerShake(0.32, 7);
    this.spawnRing(portal.x, portal.y, 24, 240, portal.accentColor, 0.72, 7);
    this.spawnBurst(portal.x, portal.y, portal.accentColor, 20);
    this.addFloatingText(portal.x, portal.y - 44, `${portal.name.toUpperCase()} ABERTA!`, portal.accentColor, 1.2);
    this.pushWorldNotice(`Desafio da Fenda: elimine os guardiões de ${portal.name}!`, 5.5);

    const biomePool = BIOME_MONSTER_POOLS[this.map.id] ?? ['goblin', 'skeleton', 'orc'];
    // Doubled rift guardian pack (4 -> 8) with progressive queue above mobile cap
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.3;
      const sx = Math.max(120, Math.min(this.worldSize - 120, portal.x + Math.cos(a) * 135));
      const sy = Math.max(120, Math.min(this.worldSize - 120, portal.y + Math.sin(a) * 135));
      const type = biomePool[i % biomePool.length];
      this.queueOrSpawnMonster(false, type, sx, sy, true, (spawned) => {
        spawned.isPortalTrialEnemy = true;
        portal.trialEnemyIds.add(spawned.id);
      });
    }

    // Spawn 1 Rift Warden Elite at portal center
    const cfg = REGIONAL_WORLD_CONFIG[this.map.id];
    const warden = this.spawnRareElite(
      cfg.rareEliteMonsterType,
      `Guardião de ${portal.name}`,
      portal.x + 28,
      portal.y - 24,
      true
    );
    portal.trialEnemyIds.add(warden.id);
  }

  private pushWorldNotice(text: string, duration = 4.0): void {
    this.worldNotice = text;
    this.worldNoticeTimerSec = Math.min(duration, 7.0);
  }

  public advanceCampaignDialogue(): void {
    if (this.campaignDialogueQueue.length > 0) {
      this.campaignDialogueQueue.shift();
      audioEngine.playUiClick();
    }
  }

  public skipCampaignDialogues(): void {
    if (this.campaignDialogueQueue.length > 0) {
      this.campaignDialogueQueue = [];
      audioEngine.playUiClick();
    }
  }

  private pushCampaignNotice(text: string, duration = 3.0): void {
    this.campaignStageNotice = text;
    this.campaignStageNoticeTimerSec = Math.min(duration, 3.5);
  }

  private addCampaignMaterial(itemId: string, name: string, qty: number): void {
    const existing = this.campaignMaterialsEarned[itemId];
    if (existing) {
      existing.quantity += qty;
    } else {
      this.campaignMaterialsEarned[itemId] = { itemId, name, quantity: qty };
    }
  }

  private setupNarrativeCampaignStage(): void {
    const st = this.campaignStageDef;
    if (!st) return;
    const ch = CAMPAIGN_CHAPTER_MAP[st.chapterId];
    const diffCfg = CAMPAIGN_DIFFICULTY_MAP[this.campaignDifficulty];
    const hpMult = diffCfg.enemyHpMult;

    this.campaignDialogueQueue = [...st.introDialogues];
    this.pushCampaignNotice(`${ch.title} — ${st.name}: ${st.objectiveLabel}`, 6.5);

    const objType = st.objectiveType;
    if (objType === 'rescue_npcs') {
      const angles = [Math.PI * 0.18, Math.PI * 0.92, Math.PI * 1.56, Math.PI * 0.55];
      for (let i = 0; i < st.objectiveTarget; i++) {
        const pt = this.findClearWorldPoint(angles[i % angles.length], 450 + i * 90);
        this.campaignStageObjects.push({
          id: this.nextEntityId++,
          kind: 'cage',
          x: pt.x,
          y: pt.y,
          radius: 34,
          label: `Prisioneiro ${i + 1}`,
          collected: false,
          activated: false,
          accentColor: '#34D399',
        });
      }
    } else if (objType === 'destroy_portals') {
      const angles = [Math.PI * 0.25, Math.PI * 0.78, Math.PI * 1.35, Math.PI * 1.85];
      for (let i = 0; i < st.objectiveTarget; i++) {
        const pt = this.findClearWorldPoint(angles[i % angles.length], 470 + i * 75);
        const portalHp = Math.round(280 * hpMult);
        this.campaignStageObjects.push({
          id: this.nextEntityId++,
          kind: 'portal',
          x: pt.x,
          y: pt.y,
          radius: 42,
          label: `Portal Profano ${i + 1}`,
          hp: portalHp,
          maxHp: portalHp,
          collected: false,
          activated: true,
          accentColor: '#A855F7',
        });
      }
    } else if (objType === 'find_artifacts') {
      const angles = [Math.PI * 0.15, Math.PI * 0.88, Math.PI * 1.48, Math.PI * 1.92];
      for (let i = 0; i < st.objectiveTarget; i++) {
        const pt = this.findClearWorldPoint(angles[i % angles.length], 480 + i * 95);
        this.campaignStageObjects.push({
          id: this.nextEntityId++,
          kind: 'artifact',
          x: pt.x,
          y: pt.y,
          radius: 32,
          label: `Relíquia ${i + 1}`,
          collected: false,
          activated: false,
          accentColor: '#FBBF24',
        });
      }
    } else if (objType === 'explore_secret') {
      const angles = [Math.PI * 0.2, Math.PI * 1.05, Math.PI * 1.65];
      for (let i = 0; i < st.objectiveTarget; i++) {
        const pt = this.findClearWorldPoint(angles[i % angles.length], 490 + i * 90);
        this.campaignStageObjects.push({
          id: this.nextEntityId++,
          kind: 'secret_seal',
          x: pt.x,
          y: pt.y,
          radius: 36,
          label: `Selo Secreto ${i + 1}`,
          collected: false,
          activated: false,
          accentColor: '#C084FC',
        });
      }
    } else if (objType === 'protect_npc') {
      const center = this.worldSize / 2;
      const allyHp = Math.round(680 * hpMult);
      this.campaignStageObjects.push({
        id: this.nextEntityId++,
        kind: 'protect_ally',
        x: center + 85,
        y: center - 45,
        radius: 38,
        label: st.objectiveLabel,
        hp: allyHp,
        maxHp: allyHp,
        collected: false,
        activated: true,
        accentColor: '#34D399',
      });
      const protectWaveInterval = Math.max(
        14,
        Math.min(28, Math.round((this.totalDurationSec * 0.68) / 3))
      );
      this.campaignWaveIndex = 1;
      this.campaignWaveTimer = protectWaveInterval;
    } else if (objType === 'survive_waves') {
      const surviveWaveInterval = Math.max(
        14,
        Math.min(28, Math.round((this.totalDurationSec * 0.68) / Math.max(1, st.objectiveTarget)))
      );
      this.campaignWaveIndex = 1;
      this.campaignWaveTimer = surviveWaveInterval;
    }

    // Secret area landmark for side quests when objective is not already explore_secret
    if (st.sideQuestKind === 'secret_area' && objType !== 'explore_secret') {
      const secretPt = this.findClearWorldPoint(Math.PI * 1.72, 690);
      this.campaignStageObjects.push({
        id: this.nextEntityId++,
        kind: 'secret_seal',
        x: secretPt.x,
        y: secretPt.y,
        radius: 40,
        label: st.secretAreaName,
        collected: false,
        activated: false,
        accentColor: '#C084FC',
      });
    }

    // Spawn 3 collectible crafting material nodes around the map
    const matNodes: Array<{ itemId: string; name: string; color: string; angle: number; dist: number }> = [
      { itemId: 'mat_dark_ore', name: 'Minério Sombrio', color: '#94A3B8', angle: Math.PI * 0.42, dist: 380 },
      { itemId: 'mat_monster_leather', name: 'Couro de Monstro', color: '#D97706', angle: Math.PI * 1.18, dist: 440 },
      { itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', color: '#38BDF8', angle: Math.PI * 1.78, dist: 520 },
    ];
    for (const node of matNodes) {
      const pt = this.findClearWorldPoint(node.angle, node.dist);
      this.campaignStageObjects.push({
        id: this.nextEntityId++,
        kind: 'material_node',
        x: pt.x,
        y: pt.y,
        radius: 26,
        label: node.name,
        collected: false,
        activated: false,
        accentColor: node.color,
        materialId: node.itemId,
        materialName: node.name,
      });
    }
  }

  private findClearWorldPoint(angle: number, dist: number): { x: number; y: number } {
    const center = this.worldSize / 2;
    let x = Math.max(210, Math.min(this.worldSize - 210, center + Math.cos(angle) * dist));
    let y = Math.max(210, Math.min(this.worldSize - 210, center + Math.sin(angle) * dist));
    for (const obs of this.obstacles) {
      const dx = x - obs.x;
      const dy = y - obs.y;
      const d = Math.hypot(dx, dy) || 1;
      const minD = obs.radius + 78;
      if (d < minD) {
        x = Math.max(200, Math.min(this.worldSize - 200, obs.x + (dx / d) * minD));
        y = Math.max(200, Math.min(this.worldSize - 200, obs.y + (dy / d) * minD));
      }
    }
    return { x, y };
  }

  private setupOpenWorld(): void {
    const cfg = REGIONAL_WORLD_CONFIG[this.map.id];

    // 1. Place Regional 3D NPC near an early exploration clearing
    const npcPt = this.findClearWorldPoint(Math.PI * 1.18, 290);
    this.worldNpc = {
      x: npcPt.x,
      y: npcPt.y,
      name: cfg.npcName,
      title: cfg.npcTitle,
      accentColor: cfg.npcAccentColor,
      greeting: cfg.greeting,
      loreText: cfg.loreText,
      quest: {
        id: cfg.questId,
        npcName: cfg.npcName,
        npcTitle: cfg.npcTitle,
        title: cfg.questTitle,
        description: cfg.questDescription,
        kind: cfg.questKind,
        progress: 0,
        target: cfg.questTarget,
        rewardCoins: cfg.questRewardCoins,
        rewardXp: cfg.questRewardXp,
        status: 'available',
      },
    };

    // 2. Place 4 Hidden Treasure Chests across outer biomes (+1 bonus Epic chest & +35% loot with Chave de Masmorra Sombria)
    const chestSpecs: Array<{ angle: number; dist: number; rarity: ChestRarity; coins: number; xp: number }> = [
      { angle: Math.PI * 0.44, dist: 460, rarity: 'comum', coins: 42, xp: 60 },
      { angle: Math.PI * 1.66, dist: 540, rarity: 'comum', coins: 48, xp: 70 },
      { angle: Math.PI * 0.96, dist: 720, rarity: 'raro', coins: 82, xp: 105 },
      { angle: Math.PI * 0.08, dist: 810, rarity: 'epico', coins: 130, xp: 160 },
    ];
    if (this.dungeonKeysCount > 0) {
      chestSpecs.push({ angle: Math.PI * 1.38, dist: 510, rarity: 'epico', coins: 155, xp: 185 });
    }
    const keyLootMult = this.dungeonKeysCount > 0 ? 1.35 : 1.0;
    this.chests = chestSpecs.map((spec, idx) => {
      const pt = this.findClearWorldPoint(spec.angle + (Math.random() - 0.5) * 0.16, spec.dist);
      return {
        id: idx + 1,
        x: pt.x,
        y: pt.y,
        rarity: spec.rarity,
        opened: false,
        openAnim: 0,
        rewardCoins: Math.round(spec.coins * this.map.rewardMultiplier * keyLootMult),
        rewardXp: Math.round(spec.xp * this.map.rewardMultiplier * keyLootMult),
      };
    });

    // 3. Place Secret Arcane Dungeon Portal in an outer quadrant (activates at 22s)
    const portalPt = this.findClearWorldPoint(Math.PI * 1.32, 650);
    this.worldPortal = {
      x: portalPt.x,
      y: portalPt.y,
      name: cfg.portalName,
      accentColor: cfg.portalAccentColor,
      active: false,
      engaged: false,
      cleared: false,
      trialEnemyIds: new Set<number>(),
    };
  }

  private completeNpcQuest(): void {
    if (!this.worldNpc || this.worldNpc.quest.status === 'completed') return;
    const q = this.worldNpc.quest;
    q.status = 'completed';
    q.progress = q.target;
    this.coinsCollectedInMatch += q.rewardCoins;
    this.gainXp(q.rewardXp);
    const heal = Math.round(this.player.maxHp * 0.3);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
    this.ultimateCharge = Math.min(100, this.ultimateCharge + 30);
    audioEngine.playQuestComplete();
    this.spawnRing(this.player.x, this.player.y, 18, 175, '#FDE047', 0.6, 6);
    this.spawnBurst(this.player.x, this.player.y, '#FBBF24', 18);
    this.addFloatingText(this.player.x, this.player.y - 46, `MISSÃO CONCLUÍDA! +${q.rewardCoins} OURO`, '#FDE047', 1.24);
    this.pushWorldNotice(`Missão "${q.title}" concluída! +${q.rewardCoins} Ouro e +${q.rewardXp} XP`, 5.5);
  }

  private assignTacticalRole(
    monsterType: MonsterTypeId,
    behavior: EnemyEntity['behavior']
  ): 'flanker' | 'kiter' | 'protector' | 'ambusher' {
    if (behavior === 'ranged') return 'kiter';
    if (behavior === 'phase' || monsterType === 'shadow_creature') return 'ambusher';
    if (monsterType === 'orc' || monsterType === 'zombie' || monsterType === 'gargoyle') {
      return 'protector';
    }
    return 'flanker';
  }

  private applyModifierSpawnStats(entity: EnemyEntity): void {
    const mods = entity.modifiers ?? [];
    for (const mod of mods) {
      const meta = ELITE_MODIFIER_META[mod];
      if (!meta) continue;
      if (meta.speedMult) {
        entity.speed = Math.round(entity.speed * meta.speedMult);
      }
      if (meta.damageMult) {
        entity.damage = Math.round(entity.damage * meta.damageMult);
      }
    }
  }

  private spawnRareElite(
    monsterType: MonsterTypeId,
    customName: string,
    x: number,
    y: number,
    isPortalTrial = false
  ): EnemyEntity {
    const def = MONSTER_MAP[monsterType];
    const dynScale = this.getDynamicEnemyScaling();
    const campDiff = this.campaignStageDef
      ? CAMPAIGN_DIFFICULTY_MAP[this.campaignDifficulty]
      : null;
    const difficultyMult =
      (1 + (this.map.rewardMultiplier - 1) * 0.55) *
      (campDiff ? campDiff.enemyHpMult : 1) *
      dynScale.hpMult;
    const dmgMult =
      (1 + (this.map.rewardMultiplier - 1) * 0.55) *
      (campDiff ? campDiff.enemyDamageMult : 1) *
      dynScale.damageMult;
    const timeScale = 1 + (this.elapsedSec / Math.max(1, this.totalDurationSec)) * 0.9;
    const catMeta = ENEMY_CATEGORY_META.elite;
    const monsterDiff = resolveMonsterDifficulty({
      heroEffectivePower: this.heroEffectivePower,
      category: 'elite',
    });
    const hp = Math.round(def.hp * difficultyMult * timeScale * catMeta.hpMult * monsterDiff.hpMult);
    const dmg = Math.min(
      Math.round(def.damage * dmgMult * catMeta.damageMult * monsterDiff.damageMult),
      Math.max(8, Math.round(this.player.maxHp * monsterDiff.damageCapRatio))
    );
    const modifiers = rollEliteModifiers(Math.min(3, dynScale.maxModifiers));

    const elite: EnemyEntity = {
      id: this.nextEntityId++,
      kind: 'monster',
      enemyCategory: 'elite',
      modifiers,
      tacticalRole: this.assignTacticalRole(def.id, def.behavior),
      flankSign: Math.random() < 0.5 ? 1 : -1,
      dodgeCooldown: 0,
      modifierPulseTimer: 2.2,
      isRareElite: true,
      isPortalTrialEnemy: isPortalTrial,
      monsterType: def.id,
      name: customName,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: Math.round(def.radius * catMeta.radiusMult),
      hp,
      maxHp: hp,
      damage: dmg,
      speed: Math.round(def.speed * 1.1 * monsterDiff.speedMult),
      xpValue: Math.round(def.xpValue * catMeta.xpMult * monsterDiff.xpMult),
      facingAngle: 0,
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: '#F59E0B',
      accentColor: '#FDE047',
      glowColor: '#FBBF24',
      behavior: def.behavior,
      actionTimer: Math.max(0.6, +(1.2 / dynScale.aggressionMult).toFixed(2)),
      secondaryTimer: Math.max(1.8, +(3.0 / dynScale.aggressionMult).toFixed(2)),
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickAccum: 0,
    };

    this.applyModifierSpawnStats(elite);
    this.resolveWorldAndObstacleCollision(elite);
    this.enemies.push(elite);
    this.spawnRing(elite.x, elite.y, 16, 150, '#FDE047', 0.58, 5);
    this.spawnBurst(elite.x, elite.y, '#FBBF24', 14);
    return elite;
  }

  private spawnMiniBoss(forceRepeatedWave = false): void {
    if (this.miniBossSpawned && !forceRepeatedWave) return;
    this.miniBossSpawned = true;
    const dynScale = this.getDynamicEnemyScaling();
    const mbDef = MINI_BOSS_BY_MAP[this.map.id];
    const baseDef = MONSTER_MAP[
      this.campaignStageDef ? this.campaignStageDef.miniBossMonsterType : mbDef.monsterType
    ];
    const miniBossDisplayName = this.campaignStageDef
      ? this.campaignStageDef.miniBossName
      : mbDef.name;
    const campDiff = this.campaignStageDef
      ? CAMPAIGN_DIFFICULTY_MAP[this.campaignDifficulty]
      : null;
    const catMeta = ENEMY_CATEGORY_META.mini_chefe;
    const difficultyMult =
      (1 + (this.map.rewardMultiplier - 1) * 0.6) *
      (campDiff ? campDiff.enemyHpMult : 1) *
      dynScale.hpMult;
    const dmgDiffMult =
      (1 + (this.map.rewardMultiplier - 1) * 0.6) *
      (campDiff ? campDiff.enemyDamageMult : 1) *
      dynScale.damageMult;
    const survivalScale = this.isSurvivalMode
      ? 1 + (this.survivalWave - 1) * 0.36
      : 1 + (this.elapsedSec / Math.max(1, this.totalDurationSec)) * 0.7;

    const angle = Math.random() * Math.PI * 2;
    const x = Math.max(180, Math.min(this.worldSize - 180, this.player.x + Math.cos(angle) * 400));
    const y = Math.max(180, Math.min(this.worldSize - 180, this.player.y + Math.sin(angle) * 400));

    const fight = resolveBossFightStats({
      scaledHp: Math.round(baseDef.hp * difficultyMult * survivalScale * catMeta.hpMult),
      scaledDamage: Math.round(
        baseDef.damage *
          dmgDiffMult *
          (this.isSurvivalMode ? 1 + (this.survivalWave - 1) * 0.22 : 1) *
          catMeta.damageMult
      ),
      heroEffectivePower: this.heroEffectivePower,
      playerMaxHp: this.player.maxHp,
      kind: 'mini_boss',
    });
    const hp = fight.hp;
    const dmg = fight.damage;
    const modifiers = rollEliteModifiers(Math.min(3, dynScale.maxModifiers), mbDef.preferredModifiers);

    const miniBoss: EnemyEntity = {
      id: this.nextEntityId++,
      kind: 'monster',
      enemyCategory: 'mini_chefe',
      modifiers,
      tacticalRole: 'protector',
      flankSign: 1,
      dodgeCooldown: 0,
      modifierPulseTimer: 2.8,
      miniBossTitle: this.campaignStageDef ? `Mini-Chefe · ${this.campaignStageDef.name}` : mbDef.title,
      summonType: mbDef.summonType,
      isRareElite: true,
      monsterType: baseDef.id,
      name: miniBossDisplayName,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: Math.round(baseDef.radius * catMeta.radiusMult),
      hp,
      maxHp: hp,
      damage: dmg,
      speed: Math.round(baseDef.speed * 1.05),
      xpValue: Math.round(baseDef.xpValue * catMeta.xpMult * 1.6),
      facingAngle: Math.atan2(this.player.y - y, this.player.x - x),
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: mbDef.primaryColor,
      accentColor: mbDef.accentColor,
      glowColor: mbDef.accentColor,
      behavior: baseDef.behavior,
      actionTimer: Math.max(1.2, +(2.2 / dynScale.aggressionMult).toFixed(2)),
      secondaryTimer: Math.max(2.6, +(5.0 / dynScale.aggressionMult).toFixed(2)),
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickAccum: 0,
    };

    this.applyModifierSpawnStats(miniBoss);
    this.resolveWorldAndObstacleCollision(miniBoss);
    this.enemies.push(miniBoss);
    this.spawnRing(miniBoss.x, miniBoss.y, 20, 210, mbDef.accentColor, 0.7, 7);
    this.spawnBurst(miniBoss.x, miniBoss.y, mbDef.accentColor, 22);
    this.triggerShake(0.32, 8);
    audioEngine.playRareSpawn();
    this.pushWorldNotice(
      `MINI-CHEFE DESPERTOU: ${miniBossDisplayName} (${modifiers.map((m) => ELITE_MODIFIER_META[m].label).join(' · ')})!`,
      5.5
    );
  }

  private updateOpenWorld(dt: number): void {
    const p = this.player;
    const cfg = REGIONAL_WORLD_CONFIG[this.map.id];

    if (this.worldNoticeTimerSec > 0) {
      this.worldNoticeTimerSec = Math.max(0, this.worldNoticeTimerSec - dt);
      if (this.worldNoticeTimerSec === 0) this.worldNotice = null;
    }

    if (this.activeWorldEvent) {
      this.activeWorldEvent.remainingSec = Math.max(0, this.activeWorldEvent.remainingSec - dt);
      if (this.activeWorldEvent.remainingSec <= 0) {
        if (this.activeWorldEvent.kind === 'invasion') {
          this.pushWorldNotice('Invasão contida! Bônus de sobrevivência +50 Ouro!', 4.5);
          this.coinsCollectedInMatch += 50;
          audioEngine.playQuestComplete();
        }
        this.activeWorldEvent = null;
      }
    }

    // 1. Hidden Treasure Chests (auto-open on close proximity + smooth lid animation)
    for (const chest of this.chests) {
      if (chest.opened) {
        if (chest.openAnim < 1) {
          chest.openAnim = Math.min(1, chest.openAnim + dt * 3.8);
        }
        continue;
      }
      if (Math.hypot(p.x - chest.x, p.y - chest.y) <= 68) {
        chest.opened = true;
        this.coinsCollectedInMatch += chest.rewardCoins;
        this.gainXp(chest.rewardXp);
        const heal = Math.round(p.maxHp * (chest.rarity === 'epico' ? 0.28 : 0.18));
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this.ultimateCharge = Math.min(100, this.ultimateCharge + (chest.rarity === 'epico' ? 22 : 14));
        audioEngine.playChestOpen();
        const burstColor =
          chest.rarity === 'epico' ? '#C084FC' : chest.rarity === 'raro' ? '#38BDF8' : '#FBBF24';
        this.spawnRing(chest.x, chest.y, 14, 130, burstColor, 0.5, 5);
        this.spawnBurst(chest.x, chest.y, burstColor, 18);
        this.addFloatingText(
          chest.x,
          chest.y - 34,
          `BAÚ ${chest.rarity.toUpperCase()}! +${chest.rewardCoins} OURO`,
          burstColor,
          1.15
        );
        this.pushWorldNotice(
          `Baú ${chest.rarity} aberto: +${chest.rewardCoins} Ouro, +${chest.rewardXp} XP e +${heal} HP!`,
          4.2
        );

        if (this.worldNpc && this.worldNpc.quest.status === 'active' && this.worldNpc.quest.kind === 'chests') {
          this.worldNpc.quest.progress = Math.min(
            this.worldNpc.quest.target,
            this.worldNpc.quest.progress + 1
          );
          if (this.worldNpc.quest.progress >= this.worldNpc.quest.target) {
            this.completeNpcQuest();
          }
        }
        if (this.campaignStageDef && this.campaignStageDef.sideQuestKind === 'chests' && !this.campaignSideQuestCompleted) {
          this.campaignSideQuestProgress = Math.min(
            this.campaignStageDef.sideQuestTarget,
            this.campaignSideQuestProgress + 1
          );
          if (this.campaignSideQuestProgress >= this.campaignStageDef.sideQuestTarget) {
            this.campaignSideQuestCompleted = true;
            this.pushCampaignNotice(`Missão Secundária concluída: ${this.campaignStageDef.sideQuestTitle}!`, 4.8);
          }
        }
      }
    }

    // 2. Arcane Dungeon Portal Activation (scales cleanly with stage duration)
    const portalUnlockSec = Math.min(45, Math.max(22, Math.round(this.totalDurationSec * 0.08)));
    if (this.worldPortal) {
      if (!this.worldPortal.active && this.elapsedSec >= portalUnlockSec) {
        this.worldPortal.active = true;
        audioEngine.playPortalActivate();
        this.spawnRing(this.worldPortal.x, this.worldPortal.y, 20, 190, this.worldPortal.accentColor, 0.65, 6);
        this.pushWorldNotice(
          `Portal Arcano manifestado: ${this.worldPortal.name}! Veja no Minimapa.`,
          5.2
        );
      }
      if (
        this.worldPortal.active &&
        !this.worldPortal.engaged &&
        !this.worldPortal.cleared &&
        Math.hypot(p.x - this.worldPortal.x, p.y - this.worldPortal.y) <= 58
      ) {
        this.activateDungeonPortal();
      }
    }

    // 3. Dynamic World Event 1: Rare Elite Creature Spawn (~22% match duration)
    const rareTriggerSec = Math.max(34, Math.round(this.totalDurationSec * 0.22));
    if (!this.rareEventTriggered && this.elapsedSec >= rareTriggerSec) {
      this.rareEventTriggered = true;
      const angle = Math.random() * Math.PI * 2;
      const rx = Math.max(170, Math.min(this.worldSize - 170, p.x + Math.cos(angle) * 410));
      const ry = Math.max(170, Math.min(this.worldSize - 170, p.y + Math.sin(angle) * 410));
      this.spawnRareElite(cfg.rareEliteMonsterType, cfg.rareEliteName, rx, ry, false);
      audioEngine.playRareSpawn();
      this.activeWorldEvent = {
        kind: 'rare_creature',
        title: `CRIATURA RARA: ${cfg.rareEliteName}`,
        subtitle: 'Abata o monstro dourado no minimapa por tesouro épico!',
        remainingSec: 32,
        totalSec: 32,
        accentColor: '#FBBF24',
      };
      this.pushWorldNotice(`Criatura Rara avistada: ${cfg.rareEliteName}!`, 5.0);
    }

    // 4. Dynamic World Event 2: Darkoria Invasion Surge (~42% match duration)
    const invasionTriggerSec = Math.max(75, Math.round(this.totalDurationSec * 0.42));
    if (
      !this.invasionEventTriggered &&
      this.elapsedSec >= invasionTriggerSec &&
      this.totalDurationSec >= 120
    ) {
      this.invasionEventTriggered = true;
      audioEngine.playPortalActivate();
      this.triggerShake(0.28, 6);
      this.activeWorldEvent = {
        kind: 'invasion',
        title: cfg.invasionTitle.toUpperCase(),
        subtitle: 'Horda intensificada · 1,5x Ouro e XP por abates!',
        remainingSec: 18,
        totalSec: 18,
        accentColor: '#C084FC',
      };
      this.pushWorldNotice(`Evento Dinâmico: ${cfg.invasionTitle}!`, 5.0);
      for (let i = 0; i < 4; i++) {
        this.spawnMonster(false);
      }
    }
  }

  public dismissEggDiscovery(): void {
    this.pendingEggDiscovery = null;
  }

  public markEggServerVerified(verified: boolean, signature?: string): void {
    this.eggServerVerified = verified;
    if (signature) this.eggVerificationSignature = signature;
    if (this.pendingEggDiscovery) {
      this.pendingEggDiscovery = {
        ...this.pendingEggDiscovery,
        serverVerified: verified,
      };
    }
  }

  private setupCampaignExpedition(eggId: DragonId): void {
    const center = this.worldSize / 2;
    const angles = [
      Math.PI * 0.22 + (Math.random() - 0.5) * 0.25,
      Math.PI * 0.85 + (Math.random() - 0.5) * 0.25,
      Math.PI * 1.48 + (Math.random() - 0.5) * 0.25,
    ];
    const sanctumAngle = Math.PI * 1.85 + (Math.random() - 0.5) * 0.22;

    const findClearPoint = (angle: number, dist: number): { x: number; y: number } => {
      let x = Math.max(240, Math.min(this.worldSize - 240, center + Math.cos(angle) * dist));
      let y = Math.max(240, Math.min(this.worldSize - 240, center + Math.sin(angle) * dist));
      for (const obs of this.obstacles) {
        const dx = x - obs.x;
        const dy = y - obs.y;
        const d = Math.hypot(dx, dy) || 1;
        const minD = obs.radius + 78;
        if (d < minD) {
          x = Math.max(220, Math.min(this.worldSize - 220, obs.x + (dx / d) * minD));
          y = Math.max(220, Math.min(this.worldSize - 220, obs.y + (dy / d) * minD));
        }
      }
      return { x, y };
    };

    this.clues = angles.map((a, index) => {
      const pt = findClearPoint(a, 500 + index * 95);
      return {
        index,
        x: pt.x,
        y: pt.y,
        collected: false,
      };
    });

    const sanctumPt = findClearPoint(sanctumAngle, 690);
    this.secretSanctum = {
      x: sanctumPt.x,
      y: sanctumPt.y,
      unlocked: false,
      entered: false,
      guardianSpawned: false,
      guardianDefeated: false,
    };

    // The egg NEVER starts visible — it only manifests after all 3 clues + Guardian defeat
    this.dragonEggPickup = {
      eggId,
      x: sanctumPt.x,
      y: sanctumPt.y,
      manifested: false,
      collected: false,
    };

    const def = DRAGON_EGG_MAP[eggId];
    this.latestNotice = `Explore ${def.regionName}: encontre as 3 pistas antigas para revelar a ${def.secretDungeonName}.`;
    this.noticeTimerSec = 6.5;
  }

  private generateObstacles(): void {
    this.buildingColliders = buildBuildingColliders(this.openWorldTile, this.worldSize);
    const center = this.worldSize / 2;
    const isLargeS2 = this.worldSize > 3000;
    const isSeason2 = Boolean(this.openWorldTile && isSeason2TileId(this.openWorldTile.id));
    const count = isLargeS2 ? 46 : 24;
    let seed =
      this.map.id === 'cursed_forest'
        ? 1337
        : this.map.id === 'eldoria_ruins'
          ? 2441
          : this.map.id === 'abyssal_cavern'
            ? 3907
            : this.map.id === 'lost_volcano'
              ? 6121
              : this.map.id === 'frozen_valley'
                ? 7331
                : this.map.id === 'shadow_forest'
                  ? 8219
                  : this.map.id === 'ancestral_forest'
                    ? 9103
                    : this.map.id === 'celestial_temple'
                      ? 9743
                      : 5119;

    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    let attempts = 0;
    const maxAttempts = isLargeS2 ? 750 : 300;
    while (this.obstacles.length < count && attempts < maxAttempts) {
      attempts++;
      const margin = isLargeS2 ? 260 : 180;
      const x = margin + nextRand() * (this.worldSize - margin * 2);
      const y = margin + nextRand() * (this.worldSize - margin * 2);
      const radius = (isLargeS2 ? 32 : 26) + nextRand() * 22;

      if (Math.hypot(x - center, y - center) < (isLargeS2 ? 380 : 260)) continue;

      if (isSeason2 && this.openWorldTile) {
        // Preserve clear royal plazas, main NS/EW arterial roads, bridges and landing pads
        if (Math.abs(x - center) < 190 || Math.abs(y - center) < 190) continue;
        if (
          (this.openWorldTile.id === 's2_07' || this.openWorldTile.id === 's2_01') &&
          Math.abs(x - this.worldSize * 0.52) < 220
        ) {
          continue;
        }
        if (this.openWorldTile.id === 's2_05' && Math.abs(y - this.worldSize * 0.5) < 220) {
          continue;
        }
        if (this.openWorldTile.id === 's2_12' && Math.abs(x - this.worldSize * 0.5) < 230) {
          continue;
        }
        let blocksFeature = false;
        for (const npc of this.openWorldTile.npcs) {
          if (Math.hypot(x - npc.xPct * this.worldSize, y - npc.yPct * this.worldSize) < 210) {
            blocksFeature = true;
            break;
          }
        }
        if (!blocksFeature && this.openWorldTile.landingZones) {
          for (const lz of this.openWorldTile.landingZones) {
            if (Math.hypot(x - lz.xPct * this.worldSize, y - lz.yPct * this.worldSize) < 240) {
              blocksFeature = true;
              break;
            }
          }
        }
        if (blocksFeature) continue;
      }

      let overlaps = false;
      for (const obs of this.obstacles) {
        if (Math.hypot(x - obs.x, y - obs.y) < radius + obs.radius + (isLargeS2 ? 155 : 115)) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      // Pedra/árvore aleatória nunca nasce dentro de construção ou barraca.
      const probe = { x, y, radius: radius + 70 };
      if (this.buildingColliders.some((c) => resolveBuildingCollider({ ...probe }, c))) {
        continue;
      }

      this.obstacles.push({
        x,
        y,
        radius,
        variant: Math.floor(nextRand() * 3),
      });
    }
  }

  public setPaused(paused: boolean): void {
    if (this.isFinished) return;
    this.isPaused = paused;
  }

  public getSeasonalEventModifiers(): SeasonalEventGameplayModifiers {
    return {
      ...this.seasonalEventModifiers,
      localEventIds: [...this.seasonalEventModifiers.localEventIds],
      localEventNames: [...this.seasonalEventModifiers.localEventNames],
    };
  }

  public setActiveSeasonalEventModifiers(mods: SeasonalEventGameplayModifiers | null): void {
    const prevLocalIds = new Set(this.seasonalEventModifiers.localEventIds);
    const next: SeasonalEventGameplayModifiers = mods
      ? {
          xpMultiplier: Math.max(1, Math.min(1.75, Number.isFinite(mods.xpMultiplier) ? mods.xpMultiplier : 1)),
          goldMultiplier: Math.max(1, Math.min(1.75, Number.isFinite(mods.goldMultiplier) ? mods.goldMultiplier : 1)),
          essenceMultiplier: Math.max(1, Math.min(1.6, Number.isFinite(mods.essenceMultiplier) ? mods.essenceMultiplier : 1)),
          dragonXpMultiplier: Math.max(1, Math.min(1.6, Number.isFinite(mods.dragonXpMultiplier) ? mods.dragonXpMultiplier : 1)),
          localEventIds: Array.isArray(mods.localEventIds) ? [...mods.localEventIds] : [],
          localEventNames: Array.isArray(mods.localEventNames) ? [...mods.localEventNames] : [],
          globalActiveCount: Math.max(0, Math.round(mods.globalActiveCount || 0)),
        }
      : { ...NEUTRAL_SEASONAL_EVENT_MODIFIERS };

    const newlyActivatedName = next.localEventNames.find(
      (_, idx) => next.localEventIds[idx] && !prevLocalIds.has(next.localEventIds[idx])
    );
    this.seasonalEventModifiers = next;

    if (newlyActivatedName && !this.isFinished) {
      const xpPct = Math.round((next.xpMultiplier - 1) * 100);
      const goldPct = Math.round((next.goldMultiplier - 1) * 100);
      this.pushWorldNotice(
        `Evento Mundial ativo: ${newlyActivatedName} (+${xpPct}% XP · +${goldPct}% Ouro)!`,
        5.5
      );
    }
  }

  /**
   * Synchronizes the player's unlocked companion dragon if profile/cloud data finishes
   * loading after entering the open world (does not re-stack passive hero buffs or erase
   * an existing live companion during transient auth reloads).
   */
  public syncActiveDragon(
    activeDragon: {
      dragonId: DragonId;
      level: number;
      training?: Partial<DragonTrainingStats>;
    } | null
  ): void {
    if (this.isFinished || !activeDragon) return;

    const training = normalizeDragonTraining(activeDragon.training);
    const dStats = getDragonEffectiveStats(
      activeDragon.dragonId,
      activeDragon.level,
      training
    );
    const skillDefs = DRAGON_SKILLS_MAP[activeDragon.dragonId];
    const maxCds: [number, number, number] = [
      Math.max(2.4, +(skillDefs[0].cooldown * dStats.cooldownMultiplier).toFixed(2)),
      Math.max(3.6, +(skillDefs[1].cooldown * dStats.cooldownMultiplier).toFixed(2)),
      Math.max(5.5, +(skillDefs[2].cooldown * dStats.cooldownMultiplier).toFixed(2)),
    ];
    const mountProfile = DRAGON_MOUNT_PROFILES[activeDragon.dragonId];
    const mountPerks = getDragonMountTierPerks(activeDragon.level);
    const areaRules = this.getMountAreaRules();
    const maxMountStamina = Math.round(mountProfile.maxStamina * mountPerks.staminaMultiplier);
    const maxMountAltitude = Math.min(
      areaRules.canFly ? areaRules.maxAllowedAltitude : mountProfile.maxAltitude,
      Math.round(mountProfile.maxAltitude * mountPerks.maxAltitudeMultiplier)
    );

    if (this.companion && this.companion.dragonId === activeDragon.dragonId) {
      this.companion.level = activeDragon.level;
      this.companion.training = training;
      this.companion.skillMaxCooldown = maxCds[0];
      this.companion.skillMaxCooldowns = maxCds;
      this.companion.mountMaxAltitude = maxMountAltitude;
      this.companion.mountMaxStamina = maxMountStamina;
      this.companion.mountStamina = Math.min(
        maxMountStamina,
        this.companion.mountStamina ?? maxMountStamina
      );
      return;
    }

    const compStartX = Math.max(60, Math.min(this.worldSize - 60, this.player.x - 72));
    const compStartY = Math.max(60, Math.min(this.worldSize - 60, this.player.y - 48));
    this.companion = {
      dragonId: activeDragon.dragonId,
      level: activeDragon.level,
      x: compStartX,
      y: compStartY,
      vx: 0,
      vy: 0,
      facingAngle: this.player.facingAngle,
      wingPhase: 0,
      attackTimer: 0.75,
      skillTimer: Math.min(2.6, maxCds[0] * 0.4),
      skillMaxCooldown: maxCds[0],
      attackAnimTimer: 0,
      skillAnimTimer: 0,
      training,
      skillCooldowns: [
        Math.min(2.6, maxCds[0] * 0.4),
        Math.min(4.2, maxCds[1] * 0.45),
        Math.min(6.0, maxCds[2] * 0.45),
      ],
      skillMaxCooldowns: maxCds,
      mountPhase: 'dismounted',
      mountMode: 'ground',
      mountAltitude: 0,
      mountMaxAltitude: maxMountAltitude,
      mountVerticalVelocity: 0,
      mountStamina: maxMountStamina,
      mountMaxStamina: maxMountStamina,
      mountBoost: false,
      mountGlide: false,
      mountSkillCooldown: 0,
      mountSkillMaxCooldown: mountProfile.specialSkill.cooldownSec,
      mountBankAngle: 0,
      mountPitchAngle: 0,
      mountTransitionTimer: 0,
      mountJumpZ: 0,
      mountJumpVz: 0,
    };
  }

  private getXpToNextLevel(level: number): number {
    // 2.2x base XP (75 -> 165) with smooth 16% scaling per level so upgrades land every ~35-50s
    return Math.round(165 * Math.pow(1.16, Math.max(0, level - 1)));
  }

  private applyEvolution(chosen: EvolutionDefinition): void {
    this.evolutionStacks[chosen.id] = (this.evolutionStacks[chosen.id] ?? 0) + 1;

    switch (chosen.effect) {
      case 'damage':
        this.player.damage = Math.round(this.player.damage * (1 + chosen.value));
        break;
      case 'attack_speed':
        this.player.attackSpeed = +(this.player.attackSpeed * (1 + chosen.value)).toFixed(2);
        break;
      case 'move_speed':
        this.player.moveSpeed = Math.round(this.player.moveSpeed * (1 + chosen.value));
        break;
      case 'max_hp': {
        const gain = Math.round(this.player.maxHp * chosen.value);
        this.player.maxHp += gain;
        this.player.hp = Math.min(
          this.player.maxHp,
          this.player.hp + Math.round(this.player.maxHp * 0.35)
        );
        break;
      }
      case 'range':
        this.player.range = Math.round(this.player.range * (1 + chosen.value));
        this.player.pickupRadius = Math.round(this.player.pickupRadius * 1.18);
        break;
      case 'multi_shot':
        this.player.extraProjectiles += chosen.value;
        break;
      case 'special_mastery':
        this.player.specialMaxCooldown = Math.max(
          3.2,
          +(this.player.specialMaxCooldown * (1 - chosen.value)).toFixed(2)
        );
        this.player.specialCooldown = Math.min(
          this.player.specialCooldown,
          this.player.specialMaxCooldown
        );
        this.player.specialPowerMult += 0.3;
        break;
      case 'crit_strike':
        this.player.critChance = Math.min(0.95, this.player.critChance + chosen.value);
        this.player.critMultiplier += 0.35;
        break;
      case 'vampirism':
        this.player.vampirismHeal += chosen.value;
        break;
      case 'runic_shield':
        this.player.armor = Math.min(0.75, this.player.armor + chosen.value);
        this.player.thornsRatio += 0.25;
        break;
    }

    this.spawnRing(this.player.x, this.player.y, 20, 120, chosen.accentColor, 0.45, 5);
    this.addFloatingText(this.player.x, this.player.y - 36, chosen.name, chosen.accentColor, 1.15);
  }

  private pickBestAutoEvolution(choices: EvolutionDefinition[]): EvolutionDefinition {
    const hpRatio = this.player.hp / Math.max(1, this.player.maxHp);
    const isRanged = this.hero.id === 'lunara' || this.hero.id === 'morvan';
    const isVanguard = this.hero.id === 'theron';
    const isCritOrSpeed = this.hero.id === 'ryker' || this.hero.id === 'kael';

    let best = choices[0];
    let bestScore = -Infinity;

    for (const evo of choices) {
      let score = evo.rarity === 'epico' ? 300 : evo.rarity === 'raro' ? 160 : 60;
      const stacks = this.evolutionStacks[evo.id] ?? 0;
      score += stacks * 12;

      if (isRanged) {
        if (evo.effect === 'multi_shot') score += 90;
        else if (evo.effect === 'range') score += 60;
        else if (evo.effect === 'attack_speed') score += 50;
        else if (evo.effect === 'special_mastery') score += 45;
      } else if (isVanguard) {
        if (evo.effect === 'runic_shield') score += 85;
        else if (evo.effect === 'max_hp') score += 75;
        else if (evo.effect === 'vampirism') score += 60;
        else if (evo.effect === 'damage') score += 45;
      } else if (isCritOrSpeed) {
        if (evo.effect === 'crit_strike') score += 80;
        else if (evo.effect === 'damage') score += 65;
        else if (evo.effect === 'attack_speed') score += 60;
        else if (evo.effect === 'vampirism') score += 55;
      }

      if (hpRatio < 0.55) {
        if (evo.effect === 'vampirism') score += 70;
        else if (evo.effect === 'max_hp') score += 65;
        else if (evo.effect === 'runic_shield') score += 55;
      }

      if (score > bestScore) {
        bestScore = score;
        best = evo;
      }
    }

    return best;
  }

  private formatEvolutionSummary(evo: EvolutionDefinition): string {
    switch (evo.effect) {
      case 'damage':
        return `+${Math.round(evo.value * 100)}% ${evo.name}`;
      case 'attack_speed':
        return `+${Math.round(evo.value * 100)}% ${evo.name}`;
      case 'move_speed':
        return `+${Math.round(evo.value * 100)}% ${evo.name}`;
      case 'max_hp':
        return `+${Math.round(evo.value * 100)}% ${evo.name}`;
      case 'range':
        return `+${Math.round(evo.value * 100)}% ${evo.name}`;
      case 'multi_shot':
        return `+${evo.value} ${evo.name}`;
      case 'special_mastery':
        return `-${Math.round(evo.value * 100)}% CD ${evo.name}`;
      case 'crit_strike':
        return `+${Math.round(evo.value * 100)}% Crítico ${evo.name}`;
      case 'vampirism':
        return `+${evo.value} HP ${evo.name}`;
      case 'runic_shield':
        return `-${Math.round(evo.value * 100)}% Dano ${evo.name}`;
    }
  }

  public selectEvolution(evolutionId: string): void {
    if (!this.pendingLevelUpChoices) return;
    const chosen = this.pendingLevelUpChoices.find((e) => e.id === evolutionId);
    if (!chosen) return;

    this.applyEvolution(chosen);
    audioEngine.playUiClick();

    this.pendingLevelUpChoices = null;
    this.triggerNextLevelUpIfReady();
  }

  public autoSelectPendingEvolution(): void {
    if (!this.pendingLevelUpChoices || this.pendingLevelUpChoices.length === 0) return;
    const best = this.pickBestAutoEvolution(this.pendingLevelUpChoices);
    this.applyEvolution(best);
    this.autoLevelNotice = {
      level: this.player.level,
      evolutionName: best.name,
      summary: this.formatEvolutionSummary(best),
      accentColor: best.accentColor,
      timerSec: 3.8,
    };
    audioEngine.playUiClick();
    this.pendingLevelUpChoices = null;
    this.triggerNextLevelUpIfReady();
  }

  public step(rawDt: number, input: NetworkInputCommand): void {
    const safeRawDt = Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0.016;
    const dt = Math.min(0.05, Math.max(0.001, safeRawDt));
    this.lastFps = Math.round(this.lastFps * 0.9 + (1 / Math.max(0.004, safeRawDt)) * 0.1);

    if (this.isPaused || this.isFinished || this.pendingLevelUpChoices || this.pendingEggDiscovery) {
      return;
    }

    this.tick++;
    this.elapsedSec += dt;
    if (this.noticeTimerSec > 0) {
      this.noticeTimerSec = Math.max(0, this.noticeTimerSec - dt);
    }
    if (this.campaignStageNoticeTimerSec > 0) {
      this.campaignStageNoticeTimerSec = Math.max(0, this.campaignStageNoticeTimerSec - dt);
      if (this.campaignStageNoticeTimerSec === 0) this.campaignStageNotice = null;
    }
    if (this.autoLevelNotice) {
      this.autoLevelNotice.timerSec = Math.max(0, this.autoLevelNotice.timerSec - dt);
      if (this.autoLevelNotice.timerSec <= 0) {
        this.autoLevelNotice = null;
      }
    }

    if (this.pendingVictoryTimer > 0) {
      this.pendingVictoryTimer = Math.max(0, this.pendingVictoryTimer - dt);
      this.updateVisualEffects(dt);
      if (this.pendingVictoryTimer === 0 && this.pendingVictoryType) {
        this.finishMatch(true, this.pendingVictoryType);
        return;
      }
    }

    if (
      !this.isSurvivalMode &&
      !this.campaignStageDef &&
      !this.isPvpArena &&
      !this.isOpenWorld &&
      this.elapsedSec >= this.totalDurationSec
    ) {
      this.finishMatch(true, 'survived');
      return;
    }

    if (
      !this.isPvpArena &&
      this.campaignStageDef &&
      !this.campaignObjectiveCompleted &&
      this.elapsedSec >= this.totalDurationSec
    ) {
      if (
        this.campaignStageDef.objectiveType === 'survive_waves' ||
        this.campaignStageDef.objectiveType === 'protect_npc'
      ) {
        this.campaignObjectiveProgress = this.campaignStageDef.objectiveTarget;
        this.checkNarrativeObjectiveCompletion();
      } else {
        this.finishMatch(false, 'defeated');
        return;
      }
    }

    // Survival Mode: Progressive wave & mini-boss escalation every 60 seconds
    if (!this.isPvpArena && this.isSurvivalMode) {
      const targetWave = Math.floor(this.elapsedSec / 60) + 1;
      if (targetWave > this.survivalWave) {
        this.survivalWave = targetWave;
        const pctBonus = Math.round((this.survivalWave - 1) * 35);
        this.spawnRing(this.player.x, this.player.y, 24, 240, '#F59E0B', 0.65, 7);
        this.addFloatingText(
          this.player.x,
          this.player.y - 48,
          `ONDA ${this.survivalWave} · PODER +${pctBonus}%`,
          '#FDE047',
          1.25
        );
        this.pushWorldNotice(
          `ONDA DE SOBREVIVÊNCIA ${this.survivalWave} — Hordas e Mini-Chefe fortalecidos (+${pctBonus}%)!`,
          4.8
        );
        this.spawnMiniBoss(true);

        const anyBossAlive = this.enemies.some((e) => e.kind === 'boss');
        if (this.survivalWave >= 3 && this.survivalWave % 2 === 1 && !anyBossAlive) {
          this.spawnBoss(true);
        }
      }
    }

    if (!this.isPvpArena && !this.isSafeZone && !this.miniBossSpawned && this.elapsedSec >= this.miniBossSpawnAtSec) {
      this.spawnMiniBoss(false);
    }

    const shouldSpawnBoss =
      !this.isPvpArena &&
      !this.isSafeZone &&
      !this.bossSpawned &&
      (!this.campaignStageDef || this.campaignStageDef.objectiveType === 'defeat_boss');

    if (shouldSpawnBoss && this.elapsedSec >= this.bossSpawnAtSec - 3) {
      if (this.bossWarningSec <= 0 && this.elapsedSec < this.bossSpawnAtSec) {
        this.bossWarningSec = Math.max(0.1, this.bossSpawnAtSec - this.elapsedSec);
        audioEngine.playBossWarning();
      } else if (this.elapsedSec < this.bossSpawnAtSec) {
        this.bossWarningSec = Math.max(0, this.bossSpawnAtSec - this.elapsedSec);
      } else {
        this.bossWarningSec = 0;
        this.spawnBoss(false);
      }
    }

    this.updatePlayer(dt, input);
    this.updateCompanionDragon(
      dt,
      Boolean(input.commandDragon),
      input.commandDragonSkill ?? null
    );
    if (this.isOpenWorld) {
      this.updateOpenWorldPhase2(dt);
    } else if (!this.isPvpArena && !this.isSafeZone) {
      if (this.campaignStageDef) {
        this.updateNarrativeCampaign(dt);
      } else {
        this.updateExpedition(dt);
      }
      this.updateOpenWorld(dt);
      this.updateSpawner(dt);
    }
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateTelegraphs(dt);
    this.updatePickups(dt);
    this.updateVisualEffects(dt);

    if (!Number.isFinite(this.cameraX)) this.cameraX = this.player.x;
    if (!Number.isFinite(this.cameraY)) this.cameraY = this.player.y;
    const lerp = Math.min(1, dt * 8.5);
    this.cameraX += (this.player.x - this.cameraX) * lerp;
    this.cameraY += (this.player.y - this.cameraY) * lerp;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }
    // Fonte não vaza para o próximo passo/chamada externa.
    this.activeDamageSource = 'other';
  }

  private damageCampaignPortalsAt(x: number, y: number, radius: number, amount: number): void {
    if (!this.campaignStageDef) return;
    for (const obj of this.campaignStageObjects) {
      if (obj.kind !== 'portal' || obj.collected) continue;
      if (Math.hypot(obj.x - x, obj.y - y) <= radius + obj.radius) {
        obj.hp = Math.max(0, (obj.hp ?? 0) - amount);
        this.spawnBurst(obj.x, obj.y, obj.accentColor, 5);
        this.addFloatingText(obj.x, obj.y - obj.radius - 10, `-${amount}`, '#E879F9', 0.96);
        if (obj.hp <= 0) {
          obj.collected = true;
          obj.activated = false;
          audioEngine.playPortalActivate();
          this.spawnRing(obj.x, obj.y, 18, 180, '#C084FC', 0.55, 6);
          this.addFloatingText(obj.x, obj.y - 42, 'PORTAL DESTRUÍDO!', '#FDE047', 1.25);
          this.campaignObjectiveProgress++;
          this.checkNarrativeObjectiveCompletion();
        }
      }
    }
  }

  private checkNarrativeObjectiveCompletion(): void {
    const st = this.campaignStageDef;
    if (!st || this.campaignObjectiveCompleted) return;
    if (this.campaignObjectiveProgress >= st.objectiveTarget) {
      this.campaignObjectiveCompleted = true;
      audioEngine.playQuestComplete();
      this.spawnRing(this.player.x, this.player.y, 24, 260, '#FDE047', 0.72, 8);
      if (!this.campaignVictoryDialogueTriggered && st.victoryDialogues.length > 0) {
        this.campaignVictoryDialogueTriggered = true;
        this.campaignDialogueQueue.push(...st.victoryDialogues);
      }
      this.pushCampaignNotice(`Objetivo concluído: ${st.objectiveLabel}!`, 5.5);
      if (this.pendingVictoryTimer <= 0) {
        this.pendingVictoryTimer = 1.65;
        this.pendingVictoryType = 'campaign_cleared';
      }
    }
  }

  private updateNarrativeCampaign(dt: number): void {
    const st = this.campaignStageDef;
    if (!st) return;
    const p = this.player;

    if (!this.campaignMidDialogueTriggered && this.elapsedSec >= this.totalDurationSec * 0.38) {
      this.campaignMidDialogueTriggered = true;
      if (st.midDialogues.length > 0) {
        this.campaignDialogueQueue.push(...st.midDialogues);
      }
    }

    for (const obj of this.campaignStageObjects) {
      if (obj.collected) continue;
      if (obj.kind === 'portal') continue;

      if (obj.kind === 'protect_ally') {
        this.campaignProtectTickTimer += dt;
        if (this.campaignProtectTickTimer >= 0.75) {
          this.campaignProtectTickTimer = 0;
          let totalAllyDmg = 0;
          for (const e of this.enemies) {
            if (Math.hypot(e.x - obj.x, e.y - obj.y) <= obj.radius + e.radius + 16) {
              totalAllyDmg += Math.max(4, Math.round(e.damage * 0.45));
            }
          }
          if (totalAllyDmg > 0) {
            obj.hp = Math.max(0, (obj.hp ?? 0) - totalAllyDmg);
            this.addFloatingText(obj.x, obj.y - obj.radius - 10, `-${totalAllyDmg} ALIADO`, '#EF4444', 0.9);
            if (obj.hp <= 0) {
              this.pushCampaignNotice('O aliado foi derrotado!', 4.0);
              this.finishMatch(false, 'defeated');
              return;
            }
          }
        }
        continue;
      }

      if (Math.hypot(p.x - obj.x, p.y - obj.y) <= obj.radius + p.radius + 32) {
        obj.collected = true;
        obj.activated = true;
        if (obj.kind === 'material_node' && obj.materialId && obj.materialName) {
          this.addCampaignMaterial(obj.materialId, obj.materialName, 1);
          audioEngine.playCoinPickup();
          this.spawnBurst(obj.x, obj.y, obj.accentColor, 14);
          this.addFloatingText(obj.x, obj.y - 32, `+1 ${obj.materialName}`, obj.accentColor, 1.08);
          continue;
        }
        if (obj.kind === 'secret_seal') {
          this.campaignSecretDiscovered = true;
          this.coinsCollectedInMatch += 65;
          this.gainXp(95);
          audioEngine.playClueFound();
          this.spawnRing(obj.x, obj.y, 16, 170, '#C084FC', 0.58, 6);
          if (st.objectiveType === 'explore_secret') {
            this.campaignObjectiveProgress++;
            this.addFloatingText(obj.x, obj.y - 36, `SELO ${this.campaignObjectiveProgress}/${st.objectiveTarget}!`, '#E879F9', 1.2);
          } else {
            this.addFloatingText(obj.x, obj.y - 36, `ÁREA SECRETA: ${st.secretAreaName}`, '#E879F9', 1.2);
          }
          if (st.sideQuestKind === 'secret_area' && !this.campaignSideQuestCompleted) {
            this.campaignSideQuestProgress = 1;
            this.campaignSideQuestCompleted = true;
            this.pushCampaignNotice(`Área Secreta descoberta: ${st.secretAreaName}!`, 5.0);
          }
          this.checkNarrativeObjectiveCompletion();
          continue;
        }

        // 'cage' or 'artifact'
        audioEngine.playQuestComplete();
        this.spawnRing(obj.x, obj.y, 16, 160, obj.accentColor, 0.55, 5);
        this.spawnBurst(obj.x, obj.y, obj.accentColor, 16);
        this.coinsCollectedInMatch += 45;
        this.gainXp(70);
        this.campaignObjectiveProgress++;
        this.addFloatingText(
          obj.x,
          obj.y - 36,
          `${obj.kind === 'cage' ? 'RESGATADO' : 'RELÍQUIA'} ${this.campaignObjectiveProgress}/${st.objectiveTarget}!`,
          obj.accentColor,
          1.2
        );
        this.checkNarrativeObjectiveCompletion();
      }
    }

    if ((st.objectiveType === 'survive_waves' || st.objectiveType === 'protect_npc') && !this.campaignObjectiveCompleted) {
      const totalWaves = st.objectiveType === 'protect_npc' ? 3 : st.objectiveTarget;
      const waveInterval = Math.max(
        14,
        Math.min(28, Math.round((this.totalDurationSec * 0.68) / Math.max(1, totalWaves)))
      );
      this.campaignWaveTimer -= dt;
      if (this.campaignWaveTimer <= 0) {
        if (st.objectiveType === 'survive_waves') {
          this.campaignObjectiveProgress = Math.min(st.objectiveTarget, this.campaignWaveIndex);
        }
        if (this.campaignWaveIndex >= totalWaves) {
          this.campaignObjectiveProgress = st.objectiveTarget;
          this.checkNarrativeObjectiveCompletion();
        } else {
          this.campaignWaveIndex++;
          this.campaignWaveTimer = waveInterval;
          const allyObj =
            st.objectiveType === 'protect_npc'
              ? this.campaignStageObjects.find((o) => o.kind === 'protect_ally' && !o.collected)
              : undefined;
          const anchorX = allyObj ? allyObj.x : p.x;
          const anchorY = allyObj ? allyObj.y : p.y;
          this.spawnRing(anchorX, anchorY, 20, 220, '#F59E0B', 0.6, 6);
          this.pushCampaignNotice(`Onda ${this.campaignWaveIndex}/${totalWaves} se aproxima!`, 4.2);
          // Doubled campaign wave count (3 -> 6), queued cleanly if near active entity cap
          for (let i = 0; i < 6; i++) {
            if (allyObj) {
              const ang = Math.random() * Math.PI * 2;
              const dist = 360 + Math.random() * 140;
              const sx = Math.max(90, Math.min(this.worldSize - 90, allyObj.x + Math.cos(ang) * dist));
              const sy = Math.max(90, Math.min(this.worldSize - 90, allyObj.y + Math.sin(ang) * dist));
              this.queueOrSpawnMonster(false, undefined, sx, sy);
            } else {
              this.queueOrSpawnMonster(false);
            }
          }
        }
      }
    }
  }

  private updateExpedition(_dt: number): void {
    if (!this.map.isCampaignRegion || !this.map.eggId) return;
    const regionId = this.map.id as CampaignRegionId;
    const eggId = this.map.eggId;
    const def = DRAGON_EGG_MAP[eggId];
    const p = this.player;

    // 1. Check discovery of Ancient Clues
    for (const clue of this.clues) {
      if (clue.collected) continue;
      if (Math.hypot(p.x - clue.x, p.y - clue.y) <= 76) {
        clue.collected = true;
        audioEngine.playClueFound();
        this.spawnRing(clue.x, clue.y, 16, 150, def.primaryColor, 0.55, 5);
        this.spawnBurst(clue.x, clue.y, def.glowColor, 16);
        const lore = def.clues[clue.index];
        this.latestClueTitle = lore.title;
        this.latestClueText = lore.excerpt;
        const foundCount = this.clues.filter((c) => c.collected).length;
        this.addFloatingText(clue.x, clue.y - 36, `PISTA ${foundCount}/3 DESCOBERTA!`, def.glowColor, 1.2);
        this.onClueCollectedCallback?.(regionId, clue.index);

        if (foundCount >= 3 && this.secretSanctum && !this.secretSanctum.unlocked) {
          this.secretSanctum.unlocked = true;
          audioEngine.playDungeonUnlocked();
          this.triggerShake(0.32, 7);
          this.spawnRing(this.secretSanctum.x, this.secretSanctum.y, 24, 240, def.primaryColor, 0.8, 7);
          this.latestNotice = `MASMORRA SECRETA REVELADA: ${def.secretDungeonName}! Siga o farol até o santuário.`;
          this.noticeTimerSec = 7.5;
        } else {
          this.latestNotice = `${lore.title}: ${lore.hint}`;
          this.noticeTimerSec = 5.5;
        }
      }
    }

    // 2. Check entry into Secret Dungeon Sanctum -> awaken Egg Guardian
    const sanctum = this.secretSanctum;
    if (sanctum && sanctum.unlocked && !sanctum.guardianSpawned) {
      if (Math.hypot(p.x - sanctum.x, p.y - sanctum.y) <= 160) {
        sanctum.entered = true;
        sanctum.guardianSpawned = true;
        this.spawnEggGuardian(sanctum.x, sanctum.y, eggId);
        this.latestNotice = `${def.guardianName} despertou para proteger ${def.eggName}! Derrote-o para quebrar o selo!`;
        this.noticeTimerSec = 6.5;
      }
    }

    // 3. Collect manifested Dragon Egg after Guardian defeat
    const eggPickup = this.dragonEggPickup;
    if (eggPickup && eggPickup.manifested && !eggPickup.collected) {
      if (Math.hypot(p.x - eggPickup.x, p.y - eggPickup.y) <= 62) {
        eggPickup.collected = true;
        audioEngine.playEggDiscovered();
        this.triggerShake(0.35, 9);
        this.spawnRing(eggPickup.x, eggPickup.y, 20, 260, def.glowColor, 0.8, 8);
        this.spawnBurst(eggPickup.x, eggPickup.y, def.primaryColor, 28);
        this.addFloatingText(p.x, p.y - 44, `${def.eggName.toUpperCase()} RECUPERADO!`, '#FDE68A', 1.3);
        this.coinsCollectedInMatch += 90;
        this.latestNotice = `${def.eggName} foi salvo em Tesouros Ancestrais!`;
        this.noticeTimerSec = 6.0;

        this.pendingEggDiscovery = {
          eggId,
          regionId,
          serverVerified: this.eggServerVerified,
        };
        const foundIndices = this.clues.filter((c) => c.collected).map((c) => c.index);
        this.onEggCollectedCallback?.(regionId, eggId, foundIndices);
      }
    }
  }

  private spawnEggGuardian(sx: number, sy: number, eggId: DragonId): void {
    const def = DRAGON_EGG_MAP[eggId];
    const mech = EGG_GUARDIAN_MECHANICS[eggId];
    const difficultyMult = 1 + (this.map.rewardMultiplier - 1) * 0.58;
    const fight = resolveBossFightStats({
      scaledHp: Math.round(mech.baseHp * difficultyMult),
      scaledDamage: Math.round(mech.baseDamage * difficultyMult),
      heroEffectivePower: this.heroEffectivePower,
      playerMaxHp: this.player.maxHp,
      kind: 'mini_boss',
    });
    const hp = fight.hp;
    const dmg = fight.damage;

    const guardianType: MonsterTypeId =
      eggId === 'ignar'
        ? 'demon'
        : eggId === 'glacius'
          ? 'elemental'
          : eggId === 'noxar'
            ? 'shadow_creature'
            : eggId === 'sylvara'
              ? 'orc'
              : 'gargoyle';

    const shieldMax = eggId === 'aetherion' ? Math.round(hp * 0.24) : 0;

    const guardian: EnemyEntity = {
      id: this.nextEntityId++,
      kind: 'monster',
      enemyCategory: mech.category,
      modifiers: [...mech.preferredModifiers],
      tacticalRole: eggId === 'noxar' ? 'ambusher' : 'protector',
      flankSign: 1,
      dodgeCooldown: 0,
      modifierPulseTimer: 3.0,
      shieldHp: shieldMax,
      shieldMaxHp: shieldMax,
      vanishTimer: 0,
      eggGuardianId: eggId,
      isEggGuardian: true,
      monsterType: guardianType,
      name: def.guardianName,
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      radius: 38,
      hp,
      maxHp: hp,
      damage: dmg,
      speed: eggId === 'noxar' ? 136 : 114,
      xpValue: 420,
      facingAngle: Math.atan2(this.player.y - sy, this.player.x - sx),
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: def.primaryColor,
      accentColor: def.glowColor,
      glowColor: def.primaryColor,
      behavior: 'fast_lunge',
      actionTimer: 1.8,
      secondaryTimer: 4.5,
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      bossPhase: 1,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickAccum: 0,
    };

    this.applyModifierSpawnStats(guardian);
    this.resolveWorldAndObstacleCollision(guardian);
    this.enemies.push(guardian);

    this.bossPhaseBannerTimerSec = 2.6;
    this.spawnRing(guardian.x, guardian.y, 20, 210, def.primaryColor, 0.68, 7);
    this.triggerShake(0.35, 9);
    audioEngine.playBossWarning();
  }

  private updateCompanionDragon(
    dt: number,
    commandTriggered = false,
    requestedSkillSlot: DragonSkillSlot | null = null
  ): void {
    const comp = this.companion;
    if (!comp) return;
    this.activeDamageSource =
      !comp.mountPhase || comp.mountPhase === 'dismounted' || comp.mountPhase === 'mounting'
        ? 'dragon'
        : 'mounted';
    const p = this.player;
    const def = DRAGON_EGG_MAP[comp.dragonId];
    const skillDefs = DRAGON_SKILLS_MAP[comp.dragonId];
    const stats = getDragonEffectiveStats(comp.dragonId, comp.level, comp.training);
    const evo = getDragonEvolutionStage(comp.level);
    const isElder = evo.tierIndex >= 4;
    const isLegendary = evo.tierIndex === 5;

    if (!comp.skillCooldowns) {
      comp.skillCooldowns = [comp.skillTimer, 0, 0];
    }
    if (!comp.skillMaxCooldowns) {
      comp.skillMaxCooldowns = [
        Math.max(2.4, +(skillDefs[0].cooldown * stats.cooldownMultiplier).toFixed(2)),
        Math.max(3.6, +(skillDefs[1].cooldown * stats.cooldownMultiplier).toFixed(2)),
        Math.max(5.5, +(skillDefs[2].cooldown * stats.cooldownMultiplier).toFixed(2)),
      ];
    }

    if (comp.attackAnimTimer > 0) comp.attackAnimTimer = Math.max(0, comp.attackAnimTimer - dt);
    if (comp.skillAnimTimer > 0) comp.skillAnimTimer = Math.max(0, comp.skillAnimTimer - dt);
    const frenzyRateMult = this.dragonFrenzyTimer > 0 ? 2.0 : 1.0;
    const combatDt = dt * frenzyRateMult;
    const speedFactor = Math.max(1, stats.flightSpeed / 290);
    comp.wingPhase += dt * (1.35 * speedFactor * (this.dragonFrenzyTimer > 0 ? 1.45 : 1));

    // Dragão autônomo (2026-12-30): desmontado, voa sozinho no alto caçando
    // os monstros dele (voadores); sem alvo dele, volta a orbitar o herói e
    // ajudar nos monstros do herói. Montar chama a descida (updateDragonMount).
    let autonomousTarget: EnemyEntity | null = null;
    if (!comp.mountPhase || comp.mountPhase === 'dismounted') {
      autonomousTarget = this.isSafeZone || this.idleSec >= 3.5 || this.idleDanger().autoCombatPaused
        ? null
        : pickDragonTarget(this.enemies, comp, p);
      comp.autonomousTargetId = autonomousTarget?.id ?? null;
      const desired = autonomousTarget
        ? autonomousHuntPosition(autonomousTarget, this.elapsedSec)
        : (() => {
            const orbitAngle = this.elapsedSec * (1.1 + speedFactor * 0.14) + Math.PI * 0.72;
            return {
              x: p.x + Math.cos(orbitAngle) * 110,
              y: p.y + Math.sin(orbitAngle) * 110,
              altitude: this.isSafeZone ? 0 : 40,
            };
          })();
      const dx = desired.x - comp.x;
      const dy = desired.y - comp.y;
      const followRate = Math.min(1, dt * (autonomousTarget ? 3.4 * speedFactor : 6.2 * speedFactor));
      comp.vx = (dx * followRate) / Math.max(0.001, dt);
      comp.vy = (dy * followRate) / Math.max(0.001, dt);
      comp.x += dx * followRate;
      comp.y += dy * followRate;
      const curAlt = comp.autonomousAltitude ?? 0;
      comp.autonomousAltitude = curAlt + (desired.altitude - curAlt) * Math.min(1, dt * 2.2);

      const prevFacing = comp.facingAngle;
      if (autonomousTarget) {
        comp.facingAngle = Math.atan2(autonomousTarget.y - comp.y, autonomousTarget.x - comp.x);
      } else if (Math.hypot(comp.vx, comp.vy) > 12) {
        comp.facingAngle = Math.atan2(comp.vy, comp.vx);
      }
      // Bank próprio do voo autônomo: inclina na virada, volta ao reto.
      const bankTarget =
        (comp.autonomousAltitude ?? 0) > 4
          ? autonomousBankAngle(prevFacing, comp.facingAngle, dt)
          : 0;
      comp.autonomousBankAngle =
        (comp.autonomousBankAngle ?? 0) +
        (bankTarget - (comp.autonomousBankAngle ?? 0)) * Math.min(1, dt * 5);
    } else {
      comp.autonomousTargetId = null;
    }
    const isDismounted = !comp.mountPhase || comp.mountPhase === 'dismounted';
    const nearest = isDismounted
      ? autonomousTarget &&
        Math.hypot(autonomousTarget.x - comp.x, autonomousTarget.y - comp.y) <= 430
        ? autonomousTarget
        : null
      : this.findNearestEnemy(comp.x, comp.y, 430);

    const synMults = this.dragonSynergyDef?.multipliers;
    const dDmgMult = synMults?.damageMultiplier ?? 1;
    const dAspdMult = Math.max(0.5, synMults?.attackSpeedMultiplier ?? 1);
    const dStatusMult = synMults?.statusPotencyMultiplier ?? 1;
    const ccPower = this.heroBalanceDef.balance.crowdControlPower;

    // 1. Companion Dragon Auto-Attack (disabled in SafeZone or airborne PvP; 2x faster under Frenzy)
    const areaRules = this.getMountAreaRules();
    const allowDragonCombat =
      !this.isSafeZone &&
      !(this.isPvpArena && this.isPlayerAirborneMounted()) &&
      areaRules.canUseMountedCombat !== false &&
      // Parado e cercado, o dragão não luta sozinho pelo jogador ausente.
      !this.idleDanger().autoCombatPaused;
    comp.attackTimer -= combatDt;
    if (comp.attackTimer <= 0 && nearest && allowDragonCombat) {
      comp.attackTimer = stats.attackCooldown / dAspdMult;
      comp.attackAnimTimer = 0.45;
      // Sopro pela boca também no ataque automático: a animação de sopro
      // (skillAnimTimer) dispara o fogo visual no modelo 3D.
      comp.skillAnimTimer = Math.max(comp.skillAnimTimer, 0.45);
      const a = Math.atan2(nearest.y - comp.y, nearest.x - comp.x);
      comp.facingAngle = a;
      const premium = isAetherion(comp.dragonId);
      const baseCrit = premium
        ? AETHERION_PREMIUM.critChance
        : comp.dragonId === 'noxar' && comp.level >= 3
          ? 0.34
          : isElder
            ? 0.26
            : 0.14;
      const isCrit = Math.random() < Math.min(0.85, baseCrit + stats.critChanceBonus);
      const dmg = Math.round(
        stats.attackDamage *
          premiumDamageMultiplier(comp.dragonId, 'auto') *
          dDmgMult *
          (isCrit ? (premium ? AETHERION_PREMIUM.critDamageMultiplier : 1.65) : 1)
      );
      // Rajada de sopro saindo da boca, em leque, com a cor da raça —
      // no chão, acompanhando e voando montado. O projétil central leva
      // o dano cheio; os laterais levam parte e aplicam o efeito da raça.
      this.spawnDragonBreathFan(comp.x, comp.y, a, comp.dragonId, dmg, isCrit);
      this.applyDragonBreathStatus(nearest, comp.dragonId, stats.elementalPower);
    }

    // 1b. Poderes premium só do Aetherion: sopro de luz dourada pela boca
    // (cone à frente) e chuva de lanças solares. Os outros dragões não têm.
    if (isAetherion(comp.dragonId) && allowDragonCombat && nearest) {
      this.aetherionBreathTimer -= combatDt;
      this.aetherionSpearTimer -= combatDt;
      if (this.aetherionBreathTimer <= 0) {
        this.aetherionBreathTimer = AETHERION_PREMIUM.breathIntervalSec;
        comp.skillAnimTimer = Math.max(comp.skillAnimTimer, 0.85);
        const breathAng = Math.atan2(nearest.y - comp.y, nearest.x - comp.x);
        comp.facingAngle = breathAng;
        this.addFloatingText(comp.x, comp.y - 34, 'SOPRO DE LUZ DOURADA!', '#FDE047', 1.15);
        this.spawnRing(comp.x, comp.y, 14, 170, '#F59E0B', 0.4, 6);
        this.spawnBurst(
          comp.x + Math.cos(breathAng) * 150,
          comp.y + Math.sin(breathAng) * 150,
          '#FEF08A',
          26
        );
        // Rajada visível saindo da boca, em leque.
        for (let i = -2; i <= 2; i++) {
          const ang = breathAng + i * 0.13;
          this.spawnProjectile({
            fromPlayer: true,
            x: comp.x + Math.cos(ang) * 26,
            y: comp.y + Math.sin(ang) * 26,
            vx: Math.cos(ang) * 720,
            vy: Math.sin(ang) * 720,
            radius: 15,
            damage: Math.round(
              stats.attackDamage * premiumDamageMultiplier(comp.dragonId, 'breath') * 0.45
            ),
            isCrit: true,
            color: '#F59E0B',
            glowColor: '#FEF08A',
            life: 0.55,
            pierce: 6,
            splashRadius: 64,
            homing: false,
            style: 'orb',
          });
        }
        for (const e of this.fillEnemySnapshot()) {
          const dx = e.x - comp.x;
          const dy = e.y - comp.y;
          const dist = Math.hypot(dx, dy);
          if (dist > AETHERION_PREMIUM.breathRange + e.radius) continue;
          let diff = Math.atan2(dy, dx) - breathAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > AETHERION_PREMIUM.breathHalfAngleRad) continue;
          const bossBonus = e.kind === 'boss' ? 1.35 : 1.0;
          this.damageEnemy(
            e,
            Math.round(
              (stats.attackDamage + stats.elementalPower) *
                premiumDamageMultiplier(comp.dragonId, 'breath') *
                bossBonus *
                dDmgMult
            ),
            true,
            Math.cos(breathAng) * 260,
            Math.sin(breathAng) * 260
          );
        }
      }
      if (this.aetherionSpearTimer <= 0) {
        this.aetherionSpearTimer = AETHERION_PREMIUM.spearIntervalSec;
        const targets = this.fillClosestEnemies(p.x, p.y, AETHERION_PREMIUM.spearCount);
        if (targets.length > 0) {
          this.addFloatingText(comp.x, comp.y - 40, 'CHUVA DE LANÇAS SOLARES!', '#FEF08A', 1.15);
          for (const t of targets) {
            this.spawnRing(t.x, t.y, 10, 120, '#FDE047', 0.42, 6);
            this.spawnBurst(t.x, t.y, '#F59E0B', 16);
            for (const e of this.fillEnemySnapshot()) {
              if (Math.hypot(e.x - t.x, e.y - t.y) <= 120 + e.radius) {
                this.damageEnemy(
                  e,
                  Math.round(
                    (stats.attackDamage * 1.4 + stats.elementalPower) *
                      premiumDamageMultiplier(comp.dragonId, 'spear') *
                      dDmgMult
                  ),
                  true,
                  0,
                  0
                );
              }
            }
          }
        }
      }
    }

    // 2. Tick all 3 Companion Skill Cooldowns independently (2x rate under Frenzy)
    for (let i = 0; i < 3; i++) {
      comp.skillCooldowns[i] = Math.max(-1.0, comp.skillCooldowns[i] - combatDt);
    }

    const isSlotUnlocked = (idx: number) => comp.level >= skillDefs[idx].unlockLevel;
    const needsSupport =
      (comp.dragonId === 'sylvara' && p.hp < p.maxHp * 0.85) ||
      (comp.dragonId === 'aetherion' && p.shieldTimer <= 0.25 && this.enemies.length > 0);

    // Determine which skill slot to cast (explicit click > [V] highest-ready > autonomous AI)
    let castSlotIdx: 0 | 1 | 2 | null = null;
    let manualCast = false;

    if (requestedSkillSlot !== null) {
      const idx = (requestedSkillSlot - 1) as 0 | 1 | 2;
      if (isSlotUnlocked(idx) && comp.skillCooldowns[idx] <= 0) {
        castSlotIdx = idx;
        manualCast = true;
      }
    } else if (commandTriggered) {
      for (const idx of [2, 1, 0] as const) {
        if (isSlotUnlocked(idx) && comp.skillCooldowns[idx] <= 0) {
          castSlotIdx = idx;
          manualCast = true;
          break;
        }
      }
    } else if (((nearest && !autonomousTarget) || needsSupport) && !this.idleDanger().autoCombatPaused) {
      for (const idx of [2, 1, 0] as const) {
        if (isSlotUnlocked(idx) && comp.skillCooldowns[idx] <= -0.65) {
          castSlotIdx = idx;
          manualCast = false;
          break;
        }
      }
    }

    if (castSlotIdx !== null) {
      const skillDef = skillDefs[castSlotIdx];
      const slotCd = comp.skillMaxCooldowns[castSlotIdx];
      comp.skillCooldowns[castSlotIdx] = slotCd;
      comp.skillAnimTimer = manualCast ? 0.78 : 0.54;

      audioEngine.playDragonElementalRoar(comp.dragonId);
      if (manualCast) {
        audioEngine.playDragonSkill();
      }

      const bondMult =
        (manualCast ? 1.35 : 1.0) * dDmgMult * premiumDamageMultiplier(comp.dragonId, 'skill');
      const areaMult = stats.elementalAreaMultiplier * (isLegendary ? 1.15 : isElder ? 1.08 : 1);
      const protMult = stats.protectionMultiplier * dStatusMult;
      const calloutPrefix = manualCast ? 'VÍNCULO · ' : '';

      if (manualCast) {
        this.triggerShake(castSlotIdx === 2 ? 0.3 : 0.2, castSlotIdx === 2 ? 9 : 6);
        this.spawnRing(comp.x, comp.y, 12, 150, skillDef.accentColor, 0.38, 4);
      }

      // Execute Dragon-Specific 3-Skill Kit (15 Exclusive Skills)
      if (comp.dragonId === 'ignar') {
        if (castSlotIdx === 0) {
          // Skill 1: Sopro Vulcânico
          const tx = nearest ? nearest.x : p.x + Math.cos(p.facingAngle) * 130;
          const ty = nearest ? nearest.y : p.y + Math.sin(p.facingAngle) * 130;
          const radius = Math.round(185 * areaMult);
          this.spawnRing(tx, ty, 18, radius, '#F97316', 0.42, 6);
          this.spawnBurst(tx, ty, '#EF4444', isElder ? 24 : 18);
          this.addFloatingText(comp.x, comp.y - 26, `${calloutPrefix}SOPRO VULCÂNICO!`, '#FB923C', 1.05);
          for (const e of this.fillEnemySnapshot()) {
            if (Math.hypot(e.x - tx, e.y - ty) <= radius + e.radius) {
              const dmg = Math.round(stats.attackDamage * 2.05 * bondMult);
              this.damageEnemy(e, dmg, manualCast || isElder, 0, 0);
            }
          }
        } else if (castSlotIdx === 1) {
          // Skill 2: Anel de Magma (knockback nova + burn DoT around hero)
          const radius = Math.round(230 * areaMult);
          this.spawnRing(p.x, p.y, 20, radius, '#F97316', 0.48, 7);
          this.spawnBurst(p.x, p.y, '#FACC15', 22);
          this.addFloatingText(p.x, p.y - 34, `${calloutPrefix}ANEL DE MAGMA!`, '#F97316', 1.1);
          const burnDps = Math.round(stats.elementalPower * 0.9 * bondMult * dStatusMult);
          for (const e of this.fillEnemySnapshot()) {
            const dist = Math.hypot(e.x - p.x, e.y - p.y);
            if (dist <= radius + e.radius) {
              const ang = Math.atan2(e.y - p.y, e.x - p.x);
              e.burnTimer = Math.max(e.burnTimer, 3.6 * stats.elementalAreaMultiplier * dStatusMult); e.burnSource = this.activeDamageSource;
              e.burnDps = Math.max(e.burnDps, burnDps);
              this.damageEnemy(
                e,
                Math.round(stats.attackDamage * 2.25 * bondMult),
                manualCast,
                Math.cos(ang) * 240,
                Math.sin(ang) * 240
              );
            }
          }
        } else {
          // Skill 3 Ultimate: Cataclismo de Ignar (3 volcanic meteor impacts)
          this.addFloatingText(comp.x, comp.y - 30, `${calloutPrefix}CATACLISMO DE IGNAR!`, '#FACC15', 1.2);
          this.triggerShake(0.32, 9);
          const meteorTargets = this.fillClosestEnemies(p.x, p.y, 3);
          const impactPoints =
            meteorTargets.length > 0
              ? meteorTargets.map((t) => ({ x: t.x, y: t.y }))
              : [
                  { x: p.x + 120, y: p.y },
                  { x: p.x - 100, y: p.y + 80 },
                  { x: p.x, y: p.y - 110 },
                ];
          const mRad = Math.round(210 * areaMult);
          for (const pt of impactPoints) {
            this.spawnRing(pt.x, pt.y, 22, mRad, '#FACC15', 0.55, 8);
            this.spawnBurst(pt.x, pt.y, '#EF4444', 28);
            for (const e of this.fillEnemySnapshot()) {
              if (Math.hypot(e.x - pt.x, e.y - pt.y) <= mRad + e.radius) {
                const dmg = Math.round((stats.attackDamage * 2.75 + stats.elementalPower * 1.2) * bondMult);
                this.damageEnemy(e, dmg, true, 0, 0);
              }
            }
          }
        }
      } else if (comp.dragonId === 'glacius') {
        if (castSlotIdx === 0) {
          // Skill 1: Zero Glacial
          const radius = Math.round(235 * areaMult);
          this.spawnRing(p.x, p.y, 18, radius, '#38BDF8', 0.48, 6);
          this.spawnBurst(comp.x, comp.y, '#E0F2FE', 18);
          this.addFloatingText(comp.x, comp.y - 26, `${calloutPrefix}ZERO GLACIAL!`, '#7DD3FC', 1.05);
          for (const e of this.fillEnemySnapshot()) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              e.slowTimer = Math.max(
                e.slowTimer,
                Math.min(6.5, 3.1 * stats.elementalAreaMultiplier * dStatusMult * ccPower * (manualCast ? 1.25 : 1))
              );
              this.damageEnemy(e, Math.round(stats.attackDamage * 1.55 * bondMult), manualCast, 0, 0);
            }
          }
        } else if (castSlotIdx === 1) {
          // Skill 2: Lanças de Geada (5 homing piercing frost lances)
          this.addFloatingText(comp.x, comp.y - 28, `${calloutPrefix}LANÇAS DE GEADA!`, '#7DD3FC', 1.1);
          const targets = this.fillClosestEnemies(comp.x, comp.y, 5);
          for (let i = 0; i < 5; i++) {
            const target = targets[i % Math.max(1, targets.length)];
            const ang = target
              ? Math.atan2(target.y - comp.y, target.x - comp.x) + (i - 2) * 0.08
              : p.facingAngle + (i - 2) * 0.24;
            this.spawnProjectile({
              fromPlayer: true,
              x: comp.x,
              y: comp.y,
              vx: Math.cos(ang) * 680,
              vy: Math.sin(ang) * 680,
              radius: 10,
              damage: Math.round(stats.attackDamage * 1.65 * bondMult),
              isCrit: manualCast || isElder,
              color: '#38BDF8',
              glowColor: '#E0F2FE',
              life: 1.05,
              pierce: 3,
              splashRadius: 42,
              homing: true,
              style: 'arrow',
            });
            if (target) {
              target.slowTimer = Math.max(target.slowTimer, 3.2 * stats.elementalAreaMultiplier);
            }
          }
        } else {
          // Skill 3 Ultimate: Inverno Eterno (massive blizzard + frost barrier on hero)
          const radius = Math.round(320 * areaMult);
          p.shieldTimer = Math.max(p.shieldTimer, 2.6 * protMult + (manualCast ? 0.8 : 0));
          this.spawnRing(p.x, p.y, 24, radius, '#E0F2FE', 0.62, 8);
          this.spawnBurst(p.x, p.y, '#38BDF8', 30);
          this.addFloatingText(p.x, p.y - 36, `${calloutPrefix}INVERNO ETERNO!`, '#E0F2FE', 1.2);
          for (const e of this.fillEnemySnapshot()) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              e.slowTimer = Math.max(
                e.slowTimer,
                Math.min(6.8, 5.2 * stats.elementalAreaMultiplier * dStatusMult * ccPower)
              );
              const dmg = Math.round((stats.attackDamage * 2.3 + stats.elementalPower * 1.35) * bondMult);
              this.damageEnemy(e, dmg, true, 0, 0);
            }
          }
        }
      } else if (comp.dragonId === 'noxar') {
        if (castSlotIdx === 0) {
          // Skill 1: Véu Sombrio
          p.stealthTimer = Math.max(
            p.stealthTimer,
            (2.8 + (comp.level >= 15 ? 0.8 : 0)) * protMult + (manualCast ? 0.8 : 0)
          );
          this.spawnRing(p.x, p.y, 14, Math.round(165 * areaMult), '#9333EA', 0.42, 5);
          this.addFloatingText(p.x, p.y - 36, `${calloutPrefix}VÉU SOMBRIO!`, '#C084FC', 1.05);
          const targets = this.fillClosestEnemies(comp.x, comp.y, isElder ? 5 : 3);
          for (const target of targets) {
            const a = Math.atan2(target.y - comp.y, target.x - comp.x);
            this.spawnProjectile({
              fromPlayer: true,
              x: comp.x,
              y: comp.y,
              vx: Math.cos(a) * 680,
              vy: Math.sin(a) * 680,
              radius: 9,
              damage: Math.round(stats.attackDamage * 1.85 * bondMult),
              isCrit: true,
              color: '#9333EA',
              glowColor: '#C084FC',
              life: 0.9,
              pierce: 2,
              splashRadius: 0,
              homing: true,
              style: 'dagger',
            });
          }
        } else if (castSlotIdx === 1) {
          // Skill 2: Lâminas do Eclipse (6 fan piercing shadow blades + hero lifesteal)
          this.addFloatingText(comp.x, comp.y - 28, `${calloutPrefix}LÂMINAS DO ECLIPSE!`, '#C084FC', 1.1);
          const baseAng = nearest
            ? Math.atan2(nearest.y - comp.y, nearest.x - comp.x)
            : p.facingAngle;
          for (let i = 0; i < 6; i++) {
            const ang = baseAng + (i - 2.5) * 0.22;
            this.spawnProjectile({
              fromPlayer: true,
              x: comp.x,
              y: comp.y,
              vx: Math.cos(ang) * 700,
              vy: Math.sin(ang) * 700,
              radius: 10,
              damage: Math.round(stats.attackDamage * 1.75 * bondMult),
              isCrit: true,
              color: '#A855F7',
              glowColor: '#E879F9',
              life: 0.95,
              pierce: 3,
              splashRadius: 0,
              homing: false,
              style: 'dagger',
            });
          }
          const drainHeal = Math.max(8, Math.round(p.maxHp * 0.06 * protMult));
          p.hp = Math.min(p.maxHp, p.hp + drainHeal);
          this.addFloatingText(p.x, p.y - 24, `+${drainHeal} DRENO`, '#D8B4FE', 0.95);
        } else {
          // Skill 3 Ultimate: Abismo de Noxar (vortex pull + guaranteed crit detonation + stealth)
          const tx = nearest ? nearest.x : p.x + Math.cos(p.facingAngle) * 140;
          const ty = nearest ? nearest.y : p.y + Math.sin(p.facingAngle) * 140;
          const radius = Math.round(270 * areaMult);
          p.stealthTimer = Math.max(p.stealthTimer, 3.6 * protMult);
          this.spawnRing(tx, ty, 24, radius, '#E879F9', 0.6, 8);
          this.spawnBurst(tx, ty, '#9333EA', 30);
          this.addFloatingText(tx, ty - 28, `${calloutPrefix}ABISMO DE NOXAR!`, '#E879F9', 1.2);
          for (const e of this.fillEnemySnapshot()) {
            const dist = Math.hypot(e.x - tx, e.y - ty);
            if (dist <= radius + e.radius) {
              // Pull enemies toward rift center
              e.x += (tx - e.x) * 0.35;
              e.y += (ty - e.y) * 0.35;
              this.resolveWorldAndObstacleCollision(e);
              const dmg = Math.round((stats.attackDamage * 2.85 + stats.elementalPower * 1.25) * bondMult);
              this.damageEnemy(e, dmg, true, 0, 0);
            }
          }
        }
      } else if (comp.dragonId === 'sylvara') {
        if (castSlotIdx === 0) {
          // Skill 1: Seiva Ancestral (heal + poison spore cloud)
          const healPct = 0.11 * protMult * (manualCast ? 1.25 : 1);
          const healAmt = Math.max(12, Math.round(p.maxHp * healPct));
          p.hp = Math.min(p.maxHp, p.hp + healAmt);
          const radius = Math.round(235 * areaMult);
          this.spawnRing(p.x, p.y, 16, radius, '#10B981', 0.5, 5);
          this.addFloatingText(p.x, p.y - 34, `${calloutPrefix}+${healAmt} HP · SEIVA!`, '#4ADE80', 1.05);
          const poisonDps = Math.round(stats.elementalPower * 0.85 * bondMult * dStatusMult);
          for (const e of this.fillEnemySnapshot()) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              e.poisonTimer = Math.max(e.poisonTimer, 4.4 * stats.elementalAreaMultiplier * dStatusMult); e.poisonSource = this.activeDamageSource;
              e.poisonDps = Math.max(e.poisonDps, poisonDps);
              e.poisonStacks = Math.min(5, (e.poisonStacks ?? 0) + 1);
              this.damageEnemy(e, Math.round(stats.attackDamage * 0.95 * bondMult), false, 0, 0);
            }
          }
        } else if (castSlotIdx === 1) {
          // Skill 2: Raízes Aprisionadoras (heavy slow + strong poison)
          const radius = Math.round(265 * areaMult);
          this.spawnRing(p.x, p.y, 18, radius, '#34D399', 0.55, 6);
          this.spawnBurst(p.x, p.y, '#10B981', 22);
          this.addFloatingText(p.x, p.y - 34, `${calloutPrefix}RAÍZES APRISIONADORAS!`, '#34D399', 1.1);
          const poisonDps = Math.round(stats.elementalPower * 1.15 * bondMult * dStatusMult);
          for (const e of this.fillEnemySnapshot()) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              e.slowTimer = Math.max(
                e.slowTimer,
                Math.min(6.5, 4.0 * stats.elementalAreaMultiplier * dStatusMult * ccPower)
              );
              e.poisonTimer = Math.max(e.poisonTimer, 5.0 * stats.elementalAreaMultiplier * dStatusMult); e.poisonSource = this.activeDamageSource;
              e.poisonDps = Math.max(e.poisonDps, poisonDps);
              e.poisonStacks = Math.min(5, (e.poisonStacks ?? 0) + 2);
              this.damageEnemy(e, Math.round(stats.attackDamage * 1.6 * bondMult), manualCast, 0, 0);
            }
          }
        } else {
          // Skill 3 Ultimate: Despertar da Floresta (major heal + 8 radial piercing venom thorns)
          const healAmt = Math.max(20, Math.round(p.maxHp * 0.22 * protMult * (manualCast ? 1.2 : 1)));
          p.hp = Math.min(p.maxHp, p.hp + healAmt);
          this.spawnRing(p.x, p.y, 20, Math.round(285 * areaMult), '#86EFAC', 0.6, 7);
          this.addFloatingText(p.x, p.y - 36, `${calloutPrefix}DESPERTAR +${healAmt} HP!`, '#86EFAC', 1.2);
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + this.elapsedSec * 0.3;
            this.spawnProjectile({
              fromPlayer: true,
              x: p.x,
              y: p.y,
              vx: Math.cos(ang) * 620,
              vy: Math.sin(ang) * 620,
              radius: 11,
              damage: Math.round((stats.attackDamage * 2.1 + stats.elementalPower) * bondMult),
              isCrit: true,
              color: '#10B981',
              glowColor: '#86EFAC',
              life: 1.0,
              pierce: 4,
              splashRadius: 38,
              homing: false,
              style: 'arrow',
            });
          }
        }
      } else if (comp.dragonId === 'aetherion') {
        if (castSlotIdx === 0) {
          // Skill 1: Égide da Aurora
          p.shieldTimer = Math.max(
            p.shieldTimer,
            (3.2 * protMult) + (manualCast ? 0.9 : 0)
          );
          this.spawnRing(p.x, p.y, 16, Math.round(190 * areaMult), '#F59E0B', 0.48, 6);
          this.addFloatingText(p.x, p.y - 36, `${calloutPrefix}ÉGIDE DA AURORA!`, '#FDE68A', 1.05);
          const targets = this.fillClosestEnemies(p.x, p.y, isElder ? 6 : 4);
          for (const t of targets) {
            const bossBonus = t.kind === 'boss' ? 1.35 : 1.0;
            const dmg = Math.round(stats.attackDamage * 1.95 * bossBonus * bondMult);
            this.spawnRing(t.x, t.y, 10, 86, '#FDE68A', 0.35, 4);
            this.damageEnemy(t, dmg, true, 0, 0);
          }
        } else if (castSlotIdx === 1) {
          // Skill 2: Raios Solares (5 celestial light pillars on closest enemies)
          this.addFloatingText(comp.x, comp.y - 28, `${calloutPrefix}RAIOS SOLARES!`, '#FDE047', 1.1);
          const targets = this.fillClosestEnemies(p.x, p.y, 5);
          const pillarRad = Math.round(105 * areaMult);
          for (const t of targets) {
            this.spawnRing(t.x, t.y, 12, pillarRad, '#FDE047', 0.42, 6);
            this.spawnBurst(t.x, t.y, '#FEF08A', 14);
            for (const e of this.fillEnemySnapshot()) {
              if (Math.hypot(e.x - t.x, e.y - t.y) <= pillarRad + e.radius) {
                const dmg = Math.round((stats.attackDamage * 2.1 + stats.elementalPower * 0.9) * bondMult);
                this.damageEnemy(e, dmg, true, 0, 0);
              }
            }
          }
        } else {
          // Skill 3 Ultimate: Julgamento Celestial (supernova + extended shield + heal)
          const radius = Math.round(310 * areaMult);
          p.shieldTimer = Math.max(p.shieldTimer, 4.6 * protMult + (manualCast ? 1.0 : 0));
          const healAmt = Math.max(15, Math.round(p.maxHp * 0.14 * protMult));
          p.hp = Math.min(p.maxHp, p.hp + healAmt);
          this.spawnRing(p.x, p.y, 26, radius, '#FEF08A', 0.65, 9);
          this.spawnBurst(p.x, p.y, '#F59E0B', 32);
          this.addFloatingText(p.x, p.y - 38, `${calloutPrefix}JULGAMENTO CELESTIAL!`, '#FEF08A', 1.2);
          for (const e of this.fillEnemySnapshot()) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              const bossBonus = e.kind === 'boss' ? 1.4 : 1.0;
              const dmg = Math.round((stats.attackDamage * 2.8 + stats.elementalPower * 1.4) * bossBonus * bondMult);
              this.damageEnemy(e, dmg, true, 0, 0);
            }
          }
        }
      }

      // Ancestral & Lendário stages emit an extra radial Elemental Resonance Nova around the hero
      if (isElder) {
        const novaRad = Math.round((isLegendary ? 290 : 255) * stats.elementalAreaMultiplier);
        this.spawnRing(p.x, p.y, 20, novaRad, def.glowColor, 0.52, 5);
        for (const e of this.fillEnemySnapshot()) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= novaRad + e.radius) {
            this.damageEnemy(
              e,
              Math.round(stats.elementalPower * (isLegendary ? 1.85 : 1.45) * bondMult),
              isLegendary,
              0,
              0
            );
          }
        }
      }
    }

    // Keep legacy scalar skillTimer synced to shortest unlocked cooldown for 3D rig compatibility
    let bestCd = comp.skillCooldowns[0];
    let bestMax = comp.skillMaxCooldowns[0];
    for (let i = 0; i < 3; i++) {
      if (isSlotUnlocked(i) && comp.skillCooldowns[i] < bestCd) {
        bestCd = comp.skillCooldowns[i];
        bestMax = comp.skillMaxCooldowns[i];
      }
    }
    comp.skillTimer = bestCd;
    comp.skillMaxCooldown = bestMax;
  }

  private getComboMultiplier(): number {
    if (this.comboCount >= 50) return 1.5;
    if (this.comboCount >= 30) return 1.35;
    if (this.comboCount >= 15) return 1.2;
    if (this.comboCount >= 5) return 1.1;
    return 1.0;
  }

  private getComboTierLabel(): string {
    if (this.comboCount >= 50) return 'LENDÁRIO +50%';
    if (this.comboCount >= 30) return 'IMPLACÁVEL +35%';
    if (this.comboCount >= 15) return 'FRENÉTICO +20%';
    if (this.comboCount >= 5) return 'RITMO +10%';
    return 'COMBO';
  }

  /** Juntos de verdade (montado), excluindo a descida do Montar. */
  private isTogetherMounted(): boolean {
    const phase = this.companion?.mountPhase;
    return Boolean(
      this.companion && phase && phase !== 'dismounted' && phase !== 'mounting'
    );
  }

  public isPlayerMounted(): boolean {
    const phase = this.companion?.mountPhase;
    return Boolean(this.companion && phase && phase !== 'dismounted');
  }

  public isPlayerAirborneMounted(): boolean {
    const comp = this.companion;
    if (!comp) return false;
    const p = comp.mountPhase;
    return (
      p === 'taking_off' ||
      p === 'flying' ||
      p === 'gliding' ||
      p === 'landing' ||
      (comp.mountAltitude ?? 0) > 10
    );
  }

  public getMountAreaRules(): MountAreaRules {
    return evaluateMountAreaRules({
      mapId: this.map.id,
      isSafeZone: this.isSafeZone,
      isDungeon: this.map.id === 'deep_dungeon',
      isPvpArena: this.isPvpArena,
      isCampaignSanctum: Boolean(this.secretSanctum?.entered),
      openWorldTile: this.openWorldTile,
    });
  }

  public getActiveMountTransferState(): {
    mounted: boolean;
    mode: DragonMountMode;
    altitude: number;
  } | null {
    const comp = this.companion;
    if (!comp || !comp.mountPhase || comp.mountPhase === 'dismounted') {
      return null;
    }
    return {
      mounted: true,
      mode: this.isPlayerAirborneMounted() ? 'air' : 'ground',
      altitude: Math.max(0, Math.round(comp.mountAltitude ?? 0)),
    };
  }

  /** Fotografa o progresso da sessão para atravessar portal/Zaap sem zerar. */
  public getSessionTransferState(): OpenWorldSessionTransferState {
    return {
      xp: Math.max(0, this.player.xp),
      level: Math.max(1, this.player.level),
      evolutionStacks: { ...this.evolutionStacks },
      kills: this.kills,
      coinsCollectedInMatch: this.coinsCollectedInMatch,
      damageDealt: this.damageDealt,
      critHits: this.critHits,
      specialCasts: this.specialCasts,
      elitesDefeated: this.elitesDefeated,
      miniBossesDefeated: this.miniBossesDefeated,
      lootDrops: [...this.lootDrops],
      hpRatio:
        this.player.maxHp > 0
          ? Math.max(0, Math.min(1, this.player.hp / this.player.maxHp))
          : 1,
      ultimateCharge: Math.max(0, Math.min(100, this.ultimateCharge)),
      pendingLevelUpChoiceIds: this.pendingLevelUpChoices?.map((e) => e.id),
      uncollectedXp: this.pickups
        .filter((item) => item.kind !== 'coin' && item.kind !== 'heal')
        .reduce((sum, item) => sum + Math.max(0, item.value), 0),
      uncollectedCoins: this.pickups
        .filter((item) => item.kind === 'coin')
        .reduce((sum, item) => sum + Math.max(0, item.value), 0),
    };
  }

  private restoreSessionTransferState(state: OpenWorldSessionTransferState): void {
    const safeInt = (value: number, min: number, max: number): number =>
      Number.isFinite(value) ? Math.max(min, Math.min(max, Math.floor(value))) : min;

    // Reaplica as evoluções escolhidas antes do portal (atributos acompanham).
    this.evolutionStacks = {};
    for (const def of EVOLUTIONS) {
      const stacks = safeInt(state.evolutionStacks?.[def.id] ?? 0, 0, def.maxStacks);
      for (let i = 0; i < stacks; i++) {
        this.applyEvolution(def);
      }
    }

    this.player.level = safeInt(state.level, 1, 99);
    this.player.xpToNext = this.getXpToNextLevel(this.player.level);
    // Sem cortar no xpToNext: XP bônus ganho com a escolha de evolução
    // aberta passa do limite e sumia ao atravessar o portal.
    this.player.xp = Number.isFinite(state.xp)
      ? Math.max(0, Math.min(state.xp, 10_000_000))
      : 0;

    this.kills = safeInt(state.kills, 0, 1_000_000);
    this.coinsCollectedInMatch = safeInt(state.coinsCollectedInMatch, 0, 10_000_000);
    this.damageDealt = Number.isFinite(state.damageDealt)
      ? Math.max(0, state.damageDealt)
      : 0;
    this.critHits = safeInt(state.critHits, 0, 1_000_000);
    this.specialCasts = safeInt(state.specialCasts, 0, 1_000_000);
    this.elitesDefeated = safeInt(state.elitesDefeated, 0, 1_000_000);
    this.miniBossesDefeated = safeInt(state.miniBossesDefeated, 0, 1_000_000);
    this.lootDrops = Array.isArray(state.lootDrops) ? [...state.lootDrops] : [];
    this.ultimateCharge = Number.isFinite(state.ultimateCharge)
      ? Math.max(0, Math.min(100, state.ultimateCharge))
      : 45;

    const hpRatio = Number.isFinite(state.hpRatio)
      ? Math.max(0.01, Math.min(1, state.hpRatio))
      : 1;
    this.player.hp = Math.max(1, Math.round(this.player.maxHp * hpRatio));

    // Escolha de evolução que estava aberta volta aberta do outro lado.
    const pendingIds = Array.isArray(state.pendingLevelUpChoiceIds)
      ? state.pendingLevelUpChoiceIds
      : [];
    const pendingChoices = EVOLUTIONS.filter((evo) => pendingIds.includes(evo.id));
    this.pendingLevelUpChoices = pendingChoices.length > 0 ? pendingChoices : null;

    // XP/ouro que estavam no chão entram na conta, sem duplicar no
    // próximo portal (o motor novo nasce sem esses itens no chão).
    const bonusCoins = safeInt(state.uncollectedCoins ?? 0, 0, 10_000_000);
    if (bonusCoins > 0) this.coinsCollectedInMatch += bonusCoins;
    const bonusXp = safeInt(state.uncollectedXp ?? 0, 0, 10_000_000);
    if (bonusXp > 0) {
      this.gainXp(bonusXp);
    } else if (!this.pendingLevelUpChoices) {
      this.triggerNextLevelUpIfReady();
    }
  }

  private isSafeToLandAt(x: number, y: number, radius: number): boolean {
    for (const obs of this.obstacles) {
      if (Math.hypot(x - obs.x, y - obs.y) < radius + obs.radius - 4) {
        return false;
      }
    }
    return true;
  }

  private resolveMountCollision(
    entity: { x: number; y: number; radius: number },
    altitude: number,
    clearanceAltitude: number
  ): void {
    const center = this.worldSize * 0.5;
    if (!Number.isFinite(entity.x)) entity.x = center;
    if (!Number.isFinite(entity.y)) entity.y = center;
    const pad = (Number.isFinite(entity.radius) ? entity.radius : 22) + 26;
    const airborneAboveLowObstacles = altitude >= clearanceAltitude;

    for (let pass = 0; pass < 2; pass++) {
      if (entity.x < pad) entity.x = pad;
      if (entity.y < pad) entity.y = pad;
      if (entity.x > this.worldSize - pad) entity.x = this.worldSize - pad;
      if (entity.y > this.worldSize - pad) entity.y = this.worldSize - pad;

      for (const obs of this.obstacles) {
        // Low ground obstacles can be flown over above obstacleClearanceAltitude; tall spires (variant === 2) still block flight
        if (airborneAboveLowObstacles && obs.variant !== 2) continue;
        const dx = entity.x - obs.x;
        const dy = entity.y - obs.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minDist = entity.radius + (obs.variant === 2 && airborneAboveLowObstacles ? obs.radius * 0.82 : obs.radius);
        if (dist < minDist) {
          const push = minDist - dist;
          entity.x += (dx / dist) * push;
          entity.y += (dy / dist) * push;
        }
      }

      // Construções altas também barram o voo (castelo, torres, barracas).
      for (const collider of this.buildingColliders) {
        resolveBuildingCollider(entity, collider);
      }
    }
  }

  /**
   * Rajada visível do sopro: leque de projéteis elementais saindo da boca
   * do dragão, na cor da raça. Usada no ataque acompanhando, montado no
   * chão e voando — sem ela o dano acontecia sem fogo nenhum na tela.
   */
  private spawnDragonBreathFan(
    x: number,
    y: number,
    angle: number,
    dragonId: DragonId,
    centerDamage: number,
    isCrit: boolean,
    source: DamageSource = 'dragon'
  ): void {
    const def = DRAGON_EGG_MAP[dragonId];
    const mouthX = x + Math.cos(angle) * 34;
    const mouthY = y + Math.sin(angle) * 34;
    for (let i = -3; i <= 3; i++) {
      const ang = angle + i * 0.12;
      const speed = 780 - Math.abs(i) * 45;
      this.spawnProjectile({
        fromPlayer: true,
        source,
        x: mouthX,
        y: mouthY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        radius: i === 0 ? 17 : 14,
        damage: Math.max(1, Math.round(centerDamage * (i === 0 ? 1 : 0.35))),
        isCrit,
        color: def.primaryColor,
        glowColor: def.glowColor,
        life: 0.42,
        pierce: 6,
        splashRadius: dragonId === 'ignar' || dragonId === 'aetherion' ? 64 : 44,
        homing: false,
        style: 'orb',
      });
    }
    this.spawnBurst(mouthX, mouthY, def.glowColor, 10);
  }

  /** Efeito da raça aplicado pelo sopro: queimar, gelar, envenenar, marcar. */
  private applyDragonBreathStatus(
    e: EnemyEntity,
    dragonId: DragonId,
    elementalPower: number
  ): void {
    if (!canDamageEnemy(this.activeDamageSource, e)) return;
    if (dragonId === 'ignar') {
      e.burnTimer = Math.max(e.burnTimer, 3.2); e.burnSource = this.activeDamageSource;
      e.burnSource = this.activeDamageSource;
      e.burnDps = Math.max(e.burnDps, Math.round(elementalPower * 0.9));
    } else if (dragonId === 'glacius') {
      e.slowTimer = Math.max(e.slowTimer, 3.4);
    } else if (dragonId === 'sylvara') {
      e.poisonTimer = Math.max(e.poisonTimer, 4.0); e.poisonSource = this.activeDamageSource;
      e.poisonSource = this.activeDamageSource;
      e.poisonDps = Math.max(e.poisonDps, Math.round(elementalPower * 0.85));
      e.poisonStacks = Math.min(5, (e.poisonStacks ?? 0) + 1);
    } else if (dragonId === 'noxar') {
      e.noxMarked = true;
      e.slowTimer = Math.max(e.slowTimer, 1.6);
    }
    // Aetherion: sopro de luz já empurra e crita; sem status extra.
  }

  /** Ataque básico do dragão montado: sopro em cone à frente, no chão e voando. */
  private triggerMountedBasicAttack(): void {
    this.activeDamageSource = 'mounted';
    const comp = this.companion;
    if (!comp || comp.mountPhase === 'dismounted' || comp.mountPhase === 'mounting') return;
    if ((comp.mountAttackCooldown ?? 0) > 0) return;
    const rules = this.getMountAreaRules();
    if (!rules.canUseMountedCombat) {
      this.pushWorldNotice(rules.lockReason ?? 'Combate montado indisponível nesta área.', 3.2);
      return;
    }
    comp.mountAttackCooldown = 0.55;
    comp.attackAnimTimer = Math.max(comp.attackAnimTimer ?? 0, 0.5);
    comp.skillAnimTimer = Math.max(comp.skillAnimTimer ?? 0, 0.5);
    const p = this.player;
    const profile = DRAGON_MOUNT_PROFILES[comp.dragonId];
    const dragonStats = getDragonEffectiveStats(comp.dragonId, comp.level, comp.training);
    const damage = Math.round(
      (dragonStats.attackDamage * 1.15 + dragonStats.elementalPower * 0.6) *
        premiumDamageMultiplier(comp.dragonId, 'breath')
    );
    // Mira assistida: voando sobre os monstros, o dragão vira a cabeça
    // para o inimigo mais próximo e cospe nele, em vez de soprar no vazio
    // na direção do voo.
    const target = this.findNearestEnemy(p.x, p.y, 400);
    if (target) {
      const aim = Math.atan2(target.y - p.y, target.x - p.x);
      comp.facingAngle = aim;
      p.facingAngle = aim;
    }
    const dir = comp.facingAngle;
    const range = 310;
    const coneCos = Math.cos(0.66);
    audioEngine.playDragonElementalRoar(comp.dragonId);
    this.spawnDragonBreathFan(p.x, p.y, dir, comp.dragonId, Math.round(damage * 0.35), true, 'mounted');
    this.spawnRing(p.x + Math.cos(dir) * 110, p.y + Math.sin(dir) * 110, 14, 140, profile.accentColor, 0.4, 6);
    this.spawnBurst(p.x + Math.cos(dir) * 150, p.y + Math.sin(dir) * 150, profile.accentColor, 18);
    for (const e of this.fillEnemySnapshot()) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > range + e.radius || dist < 1) continue;
      if ((dx * Math.cos(dir) + dy * Math.sin(dir)) / dist < coneCos) continue;
      this.damageEnemy(e, damage, true, Math.cos(dir) * 210, Math.sin(dir) * 210, true, 'mounted');
      // Efeito depois do dano: a reação elemental do golpe não consome
      // o efeito que o próprio sopro acabou de aplicar.
      this.applyDragonBreathStatus(e, comp.dragonId, dragonStats.elementalPower);
    }
  }

  private triggerMountedSpecialSkill(): void {
    this.activeDamageSource = 'mounted';
    const comp = this.companion;
    if (!comp) return;
    const p = this.player;
    const rules = this.getMountAreaRules();
    if (!rules.canUseMountedCombat) {
      this.pushWorldNotice(rules.lockReason ?? 'Combate montado indisponível nesta área.', 3.2);
      return;
    }

    const profile = DRAGON_MOUNT_PROFILES[comp.dragonId];
    const perks = getDragonMountTierPerks(comp.level);
    const skill = profile.specialSkill;
    if ((comp.mountSkillCooldown ?? 0) > 0) return;
    if ((comp.mountStamina ?? 0) < skill.staminaCost) {
      this.pushWorldNotice('Stamina da montaria insuficiente para habilidade!', 2.6);
      return;
    }

    comp.mountSkillCooldown = skill.cooldownSec;
    comp.mountSkillMaxCooldown = skill.cooldownSec;
    comp.mountStamina = Math.max(0, (comp.mountStamina ?? 0) - skill.staminaCost);
    comp.skillAnimTimer = 0.72;

    const dragonStats = getDragonEffectiveStats(comp.dragonId, comp.level, comp.training);
    const baseDamage = Math.round(
      (dragonStats.attackDamage + p.damage * 0.75) * skill.damageFactor * perks.skillPowerMultiplier
    );
    const radius = Math.round(skill.radius * (perks.ancestralUpgradeUnlocked ? 1.14 : 1.0));
    const dir = comp.facingAngle;

    audioEngine.playDragonElementalRoar(comp.dragonId);
    audioEngine.playDragonSkill();
    this.triggerShake(0.24, 7);
    this.spawnRing(p.x, p.y, 18, radius, skill.accentColor, 0.52, 7);
    this.spawnBurst(p.x, p.y, skill.accentColor, 22);
    this.addFloatingText(p.x, p.y - 44, `${skill.name.toUpperCase()}!`, skill.accentColor, 1.18);

    if (comp.dragonId === 'ignar') {
      // Surto Meteórico: forward surge + burn magma wave
      const targetX = p.x + Math.cos(dir) * 145;
      const targetY = p.y + Math.sin(dir) * 145;
      p.x = targetX;
      p.y = targetY;
      this.resolveMountCollision(p, comp.mountAltitude ?? 0, profile.obstacleClearanceAltitude);
      comp.x = p.x;
      comp.y = p.y;
      for (const e of this.fillEnemySnapshot()) {
        if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
          e.burnTimer = Math.max(e.burnTimer, 3.8); e.burnSource = this.activeDamageSource;
          e.burnDps = Math.max(e.burnDps, Math.round(dragonStats.elementalPower * 1.15));
          const ang = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, baseDamage, true, Math.cos(ang) * 210, Math.sin(ang) * 210, true);
        }
      }
    } else if (comp.dragonId === 'glacius') {
      // Tempestade de Asas: freeze slow + rider shield
      p.shieldTimer = Math.max(p.shieldTimer, 3.2);
      for (const e of this.fillEnemySnapshot()) {
        if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 4.2);
          const ang = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, baseDamage, true, Math.cos(ang) * 170, Math.sin(ang) * 170, true);
        }
      }
    } else if (comp.dragonId === 'sylvara') {
      // Ciclone Esmeralda: 12% heal + poison wave
      const healAmt = Math.max(15, Math.round(p.maxHp * 0.12 * (perks.ancestralUpgradeUnlocked ? 1.18 : 1.0)));
      p.hp = Math.min(p.maxHp, p.hp + healAmt);
      this.addFloatingText(p.x, p.y - 62, `+${healAmt} HP`, '#4ADE80', 1.08);
      for (const e of this.fillEnemySnapshot()) {
        if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
          e.poisonTimer = Math.max(e.poisonTimer, 4.6); e.poisonSource = this.activeDamageSource;
          e.poisonDps = Math.max(e.poisonDps, Math.round(dragonStats.elementalPower * 1.05));
          e.poisonStacks = Math.min(5, (e.poisonStacks ?? 0) + 2);
          this.damageEnemy(e, baseDamage, false, 0, 0, true);
        }
      }
    } else if (comp.dragonId === 'noxar') {
      // Investida do Vazio: dash + stealth veil + 6 void blades
      p.stealthTimer = Math.max(p.stealthTimer, 2.6);
      p.iFrames = Math.max(p.iFrames, 0.45);
      p.x += Math.cos(dir) * 135;
      p.y += Math.sin(dir) * 135;
      this.resolveMountCollision(p, comp.mountAltitude ?? 0, profile.obstacleClearanceAltitude);
      comp.x = p.x;
      comp.y = p.y;
      for (const e of this.fillEnemySnapshot()) {
        if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
          e.noxMarked = true;
          this.damageEnemy(e, baseDamage, true, 0, 0, true);
        }
      }
      for (let i = 0; i < 6; i++) {
        const a = dir + (i - 2.5) * 0.22;
        this.spawnProjectile({
          fromPlayer: true,
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * 680,
          vy: Math.sin(a) * 680,
          radius: 10,
          damage: Math.round(baseDamage * 0.65),
          isCrit: true,
          color: '#A855F7',
          glowColor: '#E879F9',
          life: 0.78,
          pierce: 3,
          splashRadius: 0,
          homing: false,
          style: 'dagger',
        });
      }
    } else {
      // Aetherion — Soberania Solar: shield + push + stamina restore
      const shieldAmt = Math.max(18, Math.round(p.maxHp * 0.16));
      this.playerAbsorbShieldHp = Math.max(this.playerAbsorbShieldHp, shieldAmt);
      p.shieldTimer = Math.max(p.shieldTimer, 3.6);
      comp.mountStamina = Math.min(comp.mountMaxStamina ?? 135, (comp.mountStamina ?? 0) + 28);
      for (const e of this.fillEnemySnapshot()) {
        if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
          const ang = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, baseDamage, true, Math.cos(ang) * 265, Math.sin(ang) * 265, true);
        }
      }
    }
  }

  private updateDragonMount(
    dt: number,
    input: NetworkInputCommand,
    mx: number,
    my: number,
    len: number
  ): { handledMovement: boolean } {
    const comp = this.companion;
    const toggleMountPressed = Boolean(input.toggleMount && !this.prevToggleMountInput);
    const takeoffPressed = Boolean(input.mountTakeoff && !this.prevTakeoffInput);
    const landPressed = Boolean(input.mountLand && !this.prevLandInput);
    const jumpPressed = Boolean(input.mountJump && !this.prevMountJumpInput);
    const skillPressed = Boolean(input.mountSkill && !this.prevMountSkillInput);
    // ATQ segurando repete o sopro (o cooldown de 0,55s limita o ritmo);
    // o botão de ataque básico também vira sopro quando está montado.
    const attackPressed = Boolean(input.mountAttack || input.basicAttack);

    this.prevToggleMountInput = Boolean(input.toggleMount);
    this.prevTakeoffInput = Boolean(input.mountTakeoff);
    this.prevLandInput = Boolean(input.mountLand);
    this.prevMountJumpInput = Boolean(input.mountJump);
    this.prevMountSkillInput = Boolean(input.mountSkill);

    if (!comp) {
      if (toggleMountPressed) {
        this.pushWorldNotice('Choque e equipe um dragão para usar montaria!', 3.2);
      }
      return { handledMovement: false };
    }

    const p = this.player;
    const profile = DRAGON_MOUNT_PROFILES[comp.dragonId];
    const perks = getDragonMountTierPerks(comp.level);
    const rules = this.getMountAreaRules();

    if (comp.mountSkillCooldown && comp.mountSkillCooldown > 0) {
      comp.mountSkillCooldown = Math.max(0, comp.mountSkillCooldown - dt);
    }
    if (comp.mountAttackCooldown && comp.mountAttackCooldown > 0) {
      comp.mountAttackCooldown = Math.max(0, comp.mountAttackCooldown - dt);
    }
    if (!Number.isFinite(comp.mountMaxStamina ?? NaN) || (comp.mountMaxStamina ?? 0) <= 0) {
      comp.mountMaxStamina = Math.round(profile.maxStamina * perks.staminaMultiplier);
      comp.mountStamina = comp.mountMaxStamina;
    }
    const maxMountStamina = comp.mountMaxStamina ?? Math.round(profile.maxStamina * perks.staminaMultiplier);
    let curMountStamina = comp.mountStamina ?? maxMountStamina;
    comp.mountMaxStamina = maxMountStamina;
    comp.mountStamina = curMountStamina;
    comp.mountMaxAltitude = Math.min(
      rules.canFly ? rules.maxAllowedAltitude : profile.maxAltitude,
      Math.round(profile.maxAltitude * perks.maxAltitudeMultiplier)
    );
    comp.mountPhase = comp.mountPhase ?? 'dismounted';
    comp.mountMode = comp.mountMode ?? 'ground';
    comp.mountAltitude = comp.mountAltitude ?? 0;
    comp.mountVerticalVelocity = comp.mountVerticalVelocity ?? 0;

    // Enforce area rules dynamically (e.g. sanctum interior entry, safe zone, PvP)
    if (comp.mountPhase !== 'dismounted' && (!perks.mountUnlocked || !rules.canMount)) {
      comp.mountPhase = 'dismounted';
      comp.mountMode = 'ground';
      comp.mountAltitude = 0;
      comp.mountVerticalVelocity = 0;
      comp.mountBoost = false;
      comp.mountGlide = false;
      this.dismountAfterLanding = false;
      if (!this.mountAreaNoticeShown && rules.lockReason) {
        this.mountAreaNoticeShown = true;
        this.pushWorldNotice(rules.lockReason, 4.0);
      }
      return { handledMovement: false };
    }

    if (comp.mountPhase !== 'dismounted' && !rules.canFly && this.isPlayerAirborneMounted()) {
      comp.mountPhase = 'mounted_ground';
      comp.mountMode = 'ground';
      comp.mountAltitude = 0;
      comp.mountVerticalVelocity = 0;
      comp.mountGlide = false;
      if (!this.mountAreaNoticeShown && rules.lockReason) {
        this.mountAreaNoticeShown = true;
        this.pushWorldNotice(rules.lockReason, 4.0);
      }
    }

    // Handle Mount / Dismount toggle
    if (toggleMountPressed) {
      if (!perks.mountUnlocked) {
        this.pushWorldNotice(
          `${profile.name}: ${perks.unlockRequirementLabel}`,
          3.8
        );
      } else if (!rules.canMount) {
        this.pushWorldNotice(rules.lockReason ?? 'Montaria indisponível aqui.', 3.4);
      } else if (comp.mountPhase === 'dismounted') {
        comp.mountPhase = 'mounting';
        comp.mountMode = 'ground';
        comp.mountAltitude = 0;
        comp.mountTransitionTimer = 0.24;
        comp.mountBoost = false;
        comp.mountGlide = false;
        this.dismountAfterLanding = false;
        audioEngine.playDragonRoar(comp.dragonId);
        this.spawnRing(p.x, p.y, 14, 95, profile.accentColor, 0.35, 4);
      } else {
        if ((comp.mountAltitude ?? 0) > 8 || this.isPlayerAirborneMounted()) {
          comp.mountPhase = 'landing';
          this.dismountAfterLanding = true;
          this.pushWorldNotice('Pousando antes de desmontar...', 2.2);
        } else {
          comp.mountPhase = 'dismounted';
          comp.mountMode = 'ground';
          comp.mountAltitude = 0;
          comp.mountVerticalVelocity = 0;
          comp.mountBoost = false;
          comp.mountGlide = false;
          comp.mountBankAngle = 0;
          comp.mountPitchAngle = 0;
          comp.mountJumpZ = 0;
          comp.mountJumpVz = 0;
          this.spawnRing(p.x, p.y, 12, 76, profile.secondaryColor, 0.28, 3);
        }
      }
    }

    if (comp.mountPhase === 'dismounted') {
      comp.mountAltitude = 0;
      comp.mountBoost = false;
      comp.mountGlide = false;
      comp.mountBankAngle = 0;
      comp.mountPitchAngle = 0;
      curMountStamina = Math.min(
        maxMountStamina,
        curMountStamina + profile.groundStaminaRegen * perks.staminaMultiplier * dt * 1.15
      );
      comp.mountStamina = curMountStamina;
      return { handledMovement: false };
    }

    // Montar = chamar o dragão: ele desce do voo autônomo de onde está,
    // retorna ao herói e só então monta (montar em qualquer lugar mantido).
    if (comp.mountPhase === 'mounting') {
      comp.mountTransitionTimer = Math.max(0, (comp.mountTransitionTimer ?? 0.24) - dt);
      const step = recallStep(
        { x: comp.x, y: comp.y, altitude: comp.autonomousAltitude ?? 0 },
        p,
        dt
      );
      comp.x = step.x;
      comp.y = step.y;
      comp.autonomousAltitude = step.altitude;
      comp.autonomousTargetId = null;
      const prevFacing = comp.facingAngle;
      comp.facingAngle = Math.atan2(p.y - comp.y, p.x - comp.x) || p.facingAngle;
      // Bank continua vivo na descida e decai ao pousar (não congela inclinado).
      const bankTarget =
        step.altitude > 4 ? autonomousBankAngle(prevFacing, comp.facingAngle, dt) : 0;
      comp.autonomousBankAngle =
        (comp.autonomousBankAngle ?? 0) +
        (bankTarget - (comp.autonomousBankAngle ?? 0)) * Math.min(1, dt * 5);
      if (step.arrived && comp.mountTransitionTimer <= 0) {
        comp.mountPhase = 'mounted_ground';
        comp.mountMode = 'ground';
        comp.x = p.x;
        comp.y = p.y;
        comp.autonomousAltitude = 0;
        comp.facingAngle = p.facingAngle;
        return { handledMovement: true };
      }
      return { handledMovement: false };
    }

    if (attackPressed) {
      this.triggerMountedBasicAttack();
    }

    // Mounted special skill trigger
    if (skillPressed) {
      this.triggerMountedSpecialSkill();
      curMountStamina = comp.mountStamina ?? curMountStamina;
    }

    // Takeoff / Land transitions
    const altDelta = Number.isFinite(input.altitudeDelta) ? Math.max(-1, Math.min(1, Number(input.altitudeDelta))) : 0;

    if (comp.mountPhase === 'mounted_ground' && (takeoffPressed || altDelta > 0.35)) {
      if (!rules.canFly) {
        this.pushWorldNotice(rules.lockReason ?? 'Voo aéreo bloqueado nesta zona.', 3.2);
      } else if (curMountStamina < 12) {
        this.pushWorldNotice('Stamina da montaria insuficiente para decolar!', 2.6);
      } else {
        comp.mountPhase = 'taking_off';
        comp.mountMode = 'air';
        comp.mountJumpZ = 0;
        comp.mountJumpVz = 0;
        this.dismountAfterLanding = false;
        audioEngine.playDragonElementalRoar(comp.dragonId);
        this.spawnRing(p.x, p.y, 16, 125, profile.accentColor, 0.42, 5);
        this.spawnBurst(p.x, p.y, profile.accentColor, 12);
      }
    } else if (
      (comp.mountPhase === 'flying' || comp.mountPhase === 'gliding' || comp.mountPhase === 'taking_off') &&
      landPressed
    ) {
      comp.mountPhase = 'landing';
      this.dismountAfterLanding = false;
    }

    // Altitude State Machine + Stamina Budget
    let verticalVel = 0;
    let boostActive = Boolean(input.mountBoost && curMountStamina > 2);
    let glideActive = false;

    if (comp.mountPhase === 'taking_off') {
      verticalVel = profile.climbRate * 1.45;
      comp.mountAltitude += verticalVel * dt;
      curMountStamina = Math.max(0, curMountStamina - profile.flightStaminaDrain * 1.3 * dt);
      if (comp.mountAltitude >= profile.minFlightAltitude) {
        comp.mountAltitude = profile.minFlightAltitude;
        comp.mountPhase = 'flying';
        comp.mountMode = 'air';
      }
    } else if (comp.mountPhase === 'landing') {
      verticalVel = -profile.descendRate * 1.45;
      comp.mountAltitude = Math.max(0, comp.mountAltitude + verticalVel * dt);
      if (comp.mountAltitude <= 1) {
        comp.mountAltitude = 0;
        verticalVel = 0;
        this.resolveWorldAndObstacleCollision(p);
        this.spawnRing(p.x, p.y, 14, 118, profile.secondaryColor, 0.36, 5);
        this.spawnBurst(p.x, p.y, profile.accentColor, 10);
        if (this.dismountAfterLanding) {
          comp.mountPhase = 'dismounted';
          comp.mountMode = 'ground';
          this.dismountAfterLanding = false;
        } else {
          comp.mountPhase = 'mounted_ground';
          comp.mountMode = 'ground';
        }
        boostActive = false;
      }
    } else if (comp.mountPhase === 'flying' || comp.mountPhase === 'gliding') {
      comp.mountMode = 'air';
      if (altDelta > 0.1) {
        verticalVel = profile.climbRate * altDelta * perks.turnMultiplier;
        comp.mountPhase = 'flying';
      } else if (altDelta < -0.1) {
        verticalVel = profile.descendRate * altDelta;
        comp.mountPhase = 'flying';
      } else if (this.settings.autoGlideEnabled !== false && !input.mountBoost && curMountStamina > 0.1) {
        glideActive = true;
        comp.mountPhase = 'gliding';
        verticalVel = comp.mountAltitude > profile.minFlightAltitude + 4 ? -8 : 0;
      } else {
        comp.mountPhase = 'flying';
      }

      comp.mountAltitude = Math.max(
        0,
        Math.min(comp.mountMaxAltitude, comp.mountAltitude + verticalVel * dt)
      );

      if (altDelta < -0.25 && comp.mountAltitude <= profile.minFlightAltitude * 0.52) {
        comp.mountPhase = 'landing';
      }

      const staminaRate = glideActive
        ? -profile.glideStaminaRegen * perks.staminaMultiplier
        : (profile.flightStaminaDrain + (boostActive ? profile.boostStaminaDrain : 0));
      curMountStamina = Math.max(
        0,
        Math.min(maxMountStamina, curMountStamina - staminaRate * dt)
      );

      if (curMountStamina <= 0.1) {
        comp.mountPhase = 'landing';
        this.dismountAfterLanding = false;
        boostActive = false;
        this.pushWorldNotice('Stamina aérea esgotada — pousando com segurança!', 3.0);
      }
    } else {
      // mounted_ground
      comp.mountMode = 'ground';
      comp.mountAltitude = 0;
      if (jumpPressed && (comp.mountJumpZ ?? 0) <= 0.5) {
        comp.mountJumpVz = 310;
        this.spawnBurst(p.x, p.y, profile.accentColor, 6);
      }
      if ((comp.mountJumpZ ?? 0) > 0 || (comp.mountJumpVz ?? 0) > 0) {
        comp.mountJumpVz = (comp.mountJumpVz ?? 0) - 960 * dt;
        comp.mountJumpZ = Math.max(0, (comp.mountJumpZ ?? 0) + comp.mountJumpVz * dt);
        if (comp.mountJumpZ <= 0) {
          comp.mountJumpVz = 0;
        }
      }
      if (boostActive && len > 0.08) {
        curMountStamina = Math.max(0, curMountStamina - profile.boostStaminaDrain * 0.55 * dt);
        if (curMountStamina <= 0.1) boostActive = false;
      } else {
        boostActive = false;
        curMountStamina = Math.min(
          maxMountStamina,
          curMountStamina + profile.groundStaminaRegen * perks.staminaMultiplier * dt
        );
      }
    }

    comp.mountStamina = curMountStamina;
    comp.mountVerticalVelocity = verticalVel;
    comp.mountBoost = boostActive;
    comp.mountGlide = glideActive;

    // Stealth on boost for Noxar
    if (boostActive && profile.stealthOnBoost) {
      p.stealthTimer = Math.max(p.stealthTimer, 0.28);
    }

    // Horizontal Movement, Turning & Banking
    const isAirborne = this.isPlayerAirborneMounted();
    const baseSpeed = isAirborne
      ? glideActive
        ? profile.flightSpeed * profile.glideSpeedMultiplier
        : profile.flightSpeed
      : len > 0.65
        ? profile.groundRunSpeed
        : profile.groundWalkSpeed;
    const boostMult = boostActive ? (isAirborne ? profile.boostMultiplier : profile.boostMultiplier * 0.88) : 1.0;
    const slowPenalty =
      this.playerSlowTimer > 0 ? 1 - 0.44 * (1 - (profile.hazardResistance === 'slow' || profile.hazardResistance === 'all_debuffs' ? profile.resistancePct : 0)) : 1.0;
    const totalSpeed = baseSpeed * perks.speedMultiplier * boostMult * slowPenalty;

    if (len > 0.08) {
      const desiredAngle = Math.atan2(my, mx);
      const diff = this.normalizeAngle(desiredAngle - p.facingAngle);
      const maxTurn = profile.turnRate * perks.turnMultiplier * dt;
      if (Math.abs(diff) <= maxTurn) {
        p.facingAngle = desiredAngle;
      } else {
        p.facingAngle = this.normalizeAngle(p.facingAngle + Math.sign(diff) * maxTurn);
      }
      comp.mountBankAngle = Math.max(-0.55, Math.min(0.55, diff * 0.85));
      p.vx = mx * totalSpeed;
      p.vy = my * totalSpeed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.walkPhase += dt * (8 + totalSpeed * 0.022);
    } else {
      p.vx = 0;
      p.vy = 0;
      comp.mountBankAngle = (comp.mountBankAngle ?? 0) * Math.max(0, 1 - dt * 8);
    }

    comp.mountPitchAngle = Math.max(-0.38, Math.min(0.38, verticalVel / 220));
    this.resolveMountCollision(p, comp.mountAltitude ?? 0, profile.obstacleClearanceAltitude);

    comp.x = p.x;
    comp.y = p.y;
    comp.vx = p.vx;
    comp.vy = p.vy;
    comp.facingAngle = p.facingAngle;
    comp.wingPhase += dt * (isAirborne ? (boostActive ? 3.1 : 2.1) : 1.45);

    return { handledMovement: true };
  }

  private updatePlayer(dt: number, input: NetworkInputCommand): void {
    const p = this.player;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      p.x = this.worldSize * 0.5;
      p.y = this.worldSize * 0.5;
    }
    if (!Number.isFinite(p.facingAngle)) {
      p.facingAngle = 0;
    }

    let mx = Number.isFinite(input.moveX) ? input.moveX : 0;
    let my = Number.isFinite(input.moveY) ? input.moveY : 0;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    // Perigo de ficar parado: qualquer comando zera a pressão do enxame.
    const aimInputLen = Math.hypot(
      Number.isFinite(input.aimX) ? Number(input.aimX) : 0,
      Number.isFinite(input.aimY) ? Number(input.aimY) : 0
    );
    const hasCommand =
      len > 0.08 ||
      aimInputLen > 0.15 ||
      Boolean(
        input.dodge ||
          input.basicAttack ||
          input.castSpecial ||
          input.castSkillIndex ||
          input.commandDragon ||
          input.commandDragonSkill ||
          input.defend ||
          input.mountSkill ||
          input.mountAttack ||
          input.mountBoost ||
          input.mountJump
      );
    if (hasCommand || this.isSafeZone || this.isFinished || p.hp <= 0) {
      this.idleSec = 0;
      this.idleWarned = false;
    } else {
      this.idleSec += dt;
      if (!this.idleWarned && this.idleSec >= 2.5 && this.countNearbyEnemies() > 0) {
        this.idleWarned = true;
        this.addFloatingText(p.x, p.y - 64, '⚠ MEXA-SE! O ENXAME ESTÁ TE CERCANDO', '#FCA5A5', 1.15);
      }
    }

    // Cooldowns (2-charge Dodge recharge + Dragon Frenzy), loot banner & player debuffs
    if (this.dodgeCharges < this.dodgeMaxCharges) {
      this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
      if (this.dodgeCooldown <= 0) {
        this.dodgeCharges = Math.min(this.dodgeMaxCharges, this.dodgeCharges + 1);
        this.dodgeCooldown =
          this.dodgeCharges < this.dodgeMaxCharges ? this.dodgeMaxCooldown : 0;
      }
    } else {
      this.dodgeCooldown = 0;
    }
    if (this.dragonFrenzyTimer > 0) {
      this.dragonFrenzyTimer = Math.max(0, this.dragonFrenzyTimer - dt);
    }
    if (this.bossPhaseBannerTimerSec > 0) {
      this.bossPhaseBannerTimerSec = Math.max(0, this.bossPhaseBannerTimerSec - dt);
    }
    if (this.latestLootBanner) {
      this.latestLootBanner.timerSec = Math.max(0, this.latestLootBanner.timerSec - dt);
      if (this.latestLootBanner.timerSec <= 0) {
        this.latestLootBanner = null;
      }
    }
    if (this.playerSlowTimer > 0) {
      this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);
    }
    if (this.playerPoisonTimer > 0) {
      this.playerPoisonTimer = Math.max(0, this.playerPoisonTimer - dt);
      this.playerPoisonTick += dt;
      if (this.playerPoisonTick >= 0.95) {
        this.playerPoisonTick = 0;
        const dot = Math.max(2, Math.round(p.maxHp * 0.016));
        if (p.invulnerableTimer <= 0 && !this.isFinished) {
          p.hp = Math.max(1, p.hp - dot);
          this.addFloatingText(p.x, p.y - 26, `-${dot} VENENO`, '#4ADE80', 0.85);
        }
      }
    }
    if (this.playerBurnTimer > 0) {
      this.playerBurnTimer = Math.max(0, this.playerBurnTimer - dt);
      this.playerBurnTick += dt;
      if (this.playerBurnTick >= 0.8) {
        this.playerBurnTick = 0;
        const dot = Math.max(3, Math.round(p.maxHp * 0.019));
        if (p.invulnerableTimer <= 0 && !this.isFinished) {
          p.hp = Math.max(1, p.hp - dot);
          this.addFloatingText(p.x, p.y - 28, `-${dot} CHAMAS`, '#FB923C', 0.85);
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      if (this.skillCooldowns[i] > 0) {
        this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
      }
    }
    // Passive HP regeneration from equipped Amulet / Helm / Relics
    // (pausa cercado e parado: regeneração não pode segurar o enxame sozinha)
    if (
      this.loadoutHpRegenPerSec > 0 &&
      !this.isFinished &&
      p.hp > 0 &&
      p.hp < p.maxHp &&
      !this.idleDanger().regenPaused
    ) {
      this.loadoutRegenBuffer += this.loadoutHpRegenPerSec * dt;
      if (this.loadoutRegenBuffer >= 1) {
        const healAmt = Math.floor(this.loadoutRegenBuffer);
        this.loadoutRegenBuffer -= healAmt;
        p.hp = Math.min(p.maxHp, p.hp + healAmt);
      }
    }
    // Passive ultimate charge trickle (+2.4%/s)
    if (this.ultimateCharge < 100) {
      this.ultimateCharge = Math.min(100, this.ultimateCharge + dt * 2.4);
    }
    // Combo decay timer & Ryker Cadência Letal timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
        this.basicComboStep = 1;
      }
    }
    if (this.rykerTempoTimer > 0) {
      this.rykerTempoTimer = Math.max(0, this.rykerTempoTimer - dt);
      if (this.rykerTempoTimer === 0) {
        this.rykerTempoStacks = 0;
      }
    }

    const aimX = Number.isFinite(input.aimX) ? Number(input.aimX) : 0;
    const aimY = Number.isFinite(input.aimY) ? Number(input.aimY) : 0;
    const aimLen = Math.hypot(aimX, aimY);
    this.manualAimAngle = aimLen > 0.15 ? Math.atan2(aimY, aimX) : null;
    this.isDefending = Boolean(
      input.defend &&
        (this.hero.id === 'kael' || this.hero.id === 'theron') &&
        this.dodgeActiveTimer <= 0
    );

    // Tactical 2-Charge Dodge / Dash with 0.35s i-frames
    if (input.dodge && this.dodgeCharges > 0 && this.dodgeActiveTimer <= 0) {
      const dashAngle = len > 0.12 ? Math.atan2(my, mx) : p.facingAngle;
      const dashSpeed = p.moveSpeed * 3.05;
      this.dodgeVx = Math.cos(dashAngle) * dashSpeed;
      this.dodgeVy = Math.sin(dashAngle) * dashSpeed;
      this.dodgeActiveTimer = 0.22;
      this.dodgeCharges = Math.max(0, this.dodgeCharges - 1);
      if (this.dodgeCooldown <= 0) {
        this.dodgeCooldown = this.dodgeMaxCooldown;
      }
      p.iFrames = Math.max(p.iFrames, 0.35);
      p.facingAngle = dashAngle;
      audioEngine.playDodge();
      this.spawnBurst(p.x, p.y, this.hero.accentColor, 14);
      this.spawnRing(p.x, p.y, 12, 76, this.hero.secondaryColor, 0.26, 4);

      // Detect Perfect Dodge (dodging inside or right next to an active telegraph or enemy attack)
      const nearDanger =
        this.telegraphs.some((t) => Math.hypot(p.x - t.x, p.y - t.y) <= t.radius + 40) ||
        this.enemies.some((e) => Math.hypot(p.x - e.x, p.y - e.y) <= e.radius + 78);
      if (nearDanger) {
        this.ultimateCharge = Math.min(100, this.ultimateCharge + 10);
        this.addFloatingText(p.x, p.y - 36, 'ESQUIVA PERFEITA!', '#38BDF8', 1.08);
      } else {
        this.addFloatingText(
          p.x,
          p.y - 32,
          `ESQUIVA (${this.dodgeCharges}/${this.dodgeMaxCharges})`,
          '#E2E8F0',
          0.88
        );
      }
    }

    if (this.noxMoveBuffTimer > 0) {
      this.noxMoveBuffTimer = Math.max(0, this.noxMoveBuffTimer - dt);
    }
    if (this.sylvaGroundHealTimer > 0) {
      this.sylvaGroundHealTimer = Math.max(0, this.sylvaGroundHealTimer - dt);
      this.sylvaGroundHealAccum += dt;
      if (this.sylvaGroundHealAccum >= 1.0 && p.hp > 0 && !this.isFinished) {
        this.sylvaGroundHealAccum -= 1.0;
        const healAmt = Math.max(3, Math.round(p.maxHp * 0.025 * this.getHealPotencyMultiplier()));
        p.hp = Math.min(p.maxHp, p.hp + healAmt);
        this.spawnRing(p.x, p.y, 14, 72, '#10B981', 0.3, 3);
        this.addFloatingText(p.x, p.y - 30, `+${healAmt} SEIVA`, '#4ADE80', 0.9);
      }
    }

    const mountTick = this.updateDragonMount(dt, input, mx, my, len);

    if (mountTick.handledMovement) {
      // Mounted entity handles velocity, steering & altitude collisions
    } else if (this.dodgeActiveTimer > 0) {
      this.dodgeActiveTimer = Math.max(0, this.dodgeActiveTimer - dt);
      p.vx = this.dodgeVx;
      p.vy = this.dodgeVy;
      this.moveEntitySwept(p, p.x + p.vx * dt, p.y + p.vy * dt);
      if (Math.random() < 0.85) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 10,
          y: p.y + (Math.random() - 0.5) * 10,
          vx: -p.vx * 0.14,
          vy: -p.vy * 0.14,
          size: 6,
          color: this.hero.accentColor,
          life: 0.24,
          maxLife: 0.24,
        });
      }
    } else {
      const slowFactor = this.playerSlowTimer > 0 ? 0.56 : 1.0;
      const noxSpeedMult = this.noxMoveBuffTimer > 0 ? 1.12 : 1.0;
      const defendSlowMult = this.isDefending ? 0.6 : 1.0;
      p.vx = mx * p.moveSpeed * slowFactor * noxSpeedMult * defendSlowMult;
      p.vy = my * p.moveSpeed * slowFactor * noxSpeedMult * defendSlowMult;
      this.moveEntitySwept(p, p.x + p.vx * dt, p.y + p.vy * dt);
    }

    if (!mountTick.handledMovement) {
      if (this.manualAimAngle !== null && this.dodgeActiveTimer <= 0) {
        p.facingAngle = this.manualAimAngle;
        if (len > 0.08) {
          p.walkPhase += dt * (9 + p.moveSpeed * 0.02);
        }
      } else if (len > 0.08 && this.dodgeActiveTimer <= 0) {
        p.walkPhase += dt * (9 + p.moveSpeed * 0.02);
        if (p.swingAnimTimer <= 0) {
          p.facingAngle = Math.atan2(my, mx);
        }
      }

      this.resolveWorldAndObstacleCollision(p);
    }

    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    if (p.iFrames > 0) p.iFrames = Math.max(0, p.iFrames - dt);
    if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.invulnerableTimer > 0) p.invulnerableTimer = Math.max(0, p.invulnerableTimer - dt);
    if (p.stealthTimer > 0) p.stealthTimer = Math.max(0, p.stealthTimer - dt);
    if (p.swingAnimTimer > 0) p.swingAnimTimer = Math.max(0, p.swingAnimTimer - dt);
    if (p.specialCooldown > 0) p.specialCooldown = Math.max(0, p.specialCooldown - dt);

    if (this.hero.id === 'theron' && p.hp < p.maxHp && !this.idleDanger().regenPaused) {
      this.passiveRegenTimer += dt;
      if (this.passiveRegenTimer >= 2.5) {
        this.passiveRegenTimer = 0;
        const heal = Math.max(2, Math.round(p.maxHp * 0.02));
        p.hp = Math.min(p.maxHp, p.hp + heal);
      }
    }

    // Active 4-Skill + Ultimate Dispatch (and backward-compatible castSpecial shortcut)
    const requestedSkill =
      input.castSkillIndex ??
      (input.castSpecial
        ? this.ultimateCharge >= 100 && this.skillCooldowns[3] <= 0
          ? 4
          : 3
        : null);

    if (!this.isSafeZone && !(this.isPvpArena && this.isPlayerAirborneMounted())) {
      if (requestedSkill) {
        this.castSkillSlot(requestedSkill);
      }

      // Attack Timer (supports dual-hand manual 360° aim, manual Basic Attack hold, and fluid ARPG auto-attack)
      // Montado, quem ataca é o dragão (sopro no ATQ + automático dele):
      // o herói não fica balançando a arma nas costas do dragão.
      p.attackTimer -= dt;
      if (p.attackTimer <= 0 && !mountTick.handledMovement) {
        if (this.manualAimAngle !== null) {
          this.performDirectionalBasicAttack();
          p.attackTimer = 1 / Math.max(0.4, p.attackSpeed);
        } else {
          // Parado e cercado, o ataque automático para: quem não joga, não farma.
          const target = this.idleDanger().autoCombatPaused
            ? null
            : this.findNearestEnemy(p.x, p.y, p.range, undefined, (e) => !isDragonOnlyEnemy(e));
          if (target) {
            this.performAutoAttack(target);
            p.attackTimer = 1 / Math.max(0.4, p.attackSpeed);
          } else if (input.basicAttack) {
            this.performDirectionalBasicAttack();
            p.attackTimer = 1 / Math.max(0.4, p.attackSpeed);
          } else {
            p.attackTimer = 0.05;
          }
        }
      }
    }
  }

  private performDirectionalBasicAttack(): void {
    const p = this.player;
    const dummyTarget: EnemyEntity = {
      id: -1,
      kind: 'monster',
      name: '',
      x: p.x + Math.cos(p.facingAngle) * Math.max(120, p.range * 0.8),
      y: p.y + Math.sin(p.facingAngle) * Math.max(120, p.range * 0.8),
      vx: 0,
      vy: 0,
      radius: 10,
      hp: 1,
      maxHp: 1,
      damage: 0,
      speed: 0,
      xpValue: 0,
      facingAngle: 0,
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: '#fff',
      accentColor: '#fff',
      behavior: 'chase',
      actionTimer: 0,
      secondaryTimer: 0,
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickAccum: 0,
    };
    this.performAutoAttack(dummyTarget);
  }

  private performAutoAttack(target: EnemyEntity): void {
    this.activeDamageSource = this.isTogetherMounted() ? 'mounted' : 'hero';
    const p = this.player;
    const angle =
      this.manualAimAngle !== null
        ? this.manualAimAngle
        : Math.atan2(target.y - p.y, target.x - p.x);
    p.facingAngle = angle;
    p.swingAngle = angle;

    // 3-Hit Action-RPG Combo Chain (3rd hit = empowered Combo Finisher)
    const isFinisher = this.basicComboStep === 3;
    this.basicComboStep = this.basicComboStep === 1 ? 2 : this.basicComboStep === 2 ? 3 : 1;
    p.swingAnimTimer = isFinisher ? 0.28 : 0.21;

    const archetype = this.hero.archetype;
    if (isFinisher) {
      audioEngine.playComboFinisher();
    } else {
      audioEngine.playAttack(archetype);
    }

    const distToTarget = Math.hypot(target.x - p.x, target.y - p.y);
    const distRatio = Math.max(0, Math.min(1, distToTarget / Math.max(120, p.range)));
    const distanceCritBonus = this.heroBalanceDef.balance.rangeDistanceCritBonus * distRatio;
    const rykerTempoMult = this.hero.id === 'ryker' ? 1 + this.rykerTempoStacks * 0.05 : 1;

    const comboMult = this.getComboMultiplier() * (isFinisher ? 1.38 : 1.0) * rykerTempoMult;
    const rollDamage = (mult = 1) => {
      const stealthCritBonus = p.stealthTimer > 0 ? 0.35 : 0;
      const finisherCritBonus = isFinisher ? 0.14 : 0;
      const isCrit =
        Math.random() <
        Math.min(0.98, p.critChance + stealthCritBonus + finisherCritBonus + distanceCritBonus);
      const dmg = Math.round(p.damage * mult * comboMult * (isCrit ? p.critMultiplier : 1));
      return { dmg, isCrit };
    };

    if (archetype === 'melee_cleave' || archetype === 'holy_hammer') {
      const arc = archetype === 'melee_cleave' ? 1.85 : 2.15;
      const hitRadius = p.range + 16;
      const slashColor = archetype === 'melee_cleave' ? '#F59E0B' : '#FDE68A';

      this.slashes.push({
        x: p.x,
        y: p.y,
        angle,
        arc,
        radius: hitRadius,
        color: slashColor,
        life: 0.22,
        maxLife: 0.22,
      });

      if (archetype === 'holy_hammer') {
        this.spawnRing(
          p.x + Math.cos(angle) * 58,
          p.y + Math.sin(angle) * 58,
          14,
          96,
          '#F59E0B',
          0.26,
          4
        );
      }

      this.damageCampaignPortalsAt(
        p.x + Math.cos(angle) * 44,
        p.y + Math.sin(angle) * 44,
        hitRadius,
        rollDamage(1).dmg
      );
      for (const enemy of this.fillEnemySnapshot()) {
        const dx = enemy.x - p.x;
        const dy = enemy.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= hitRadius + enemy.radius) {
          const enemyAngle = Math.atan2(dy, dx);
          const diff = Math.abs(this.normalizeAngle(enemyAngle - angle));
          if (diff <= arc * 0.58 || dist < 44) {
            const { dmg, isCrit } = rollDamage(1);
            this.damageEnemy(
              enemy,
              dmg,
              isCrit,
              Math.cos(enemyAngle) * 110,
              Math.sin(enemyAngle) * 110,
              true
            );
          }
        }
      }

      if (p.extraProjectiles > 0) {
        const count = p.extraProjectiles;
        for (let i = 0; i < count; i++) {
          const spread = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.5;
          const a = angle + spread;
          const { dmg, isCrit } = rollDamage(0.75);
          this.spawnProjectile({
            fromPlayer: true,
            x: p.x + Math.cos(a) * 24,
            y: p.y + Math.sin(a) * 24,
            vx: Math.cos(a) * 460,
            vy: Math.sin(a) * 460,
            radius: 10,
            damage: dmg,
            isCrit,
            color: slashColor,
            glowColor: this.hero.accentColor,
            life: 0.65,
            pierce: 2,
            splashRadius: 0,
            homing: false,
            style: 'orb',
          });
        }
      }
      return;
    }

    const baseCount = archetype === 'fast_daggers' ? 2 : 1;
    const totalCount = baseCount + p.extraProjectiles;
    const speed =
      archetype === 'ranged_arrow'
        ? 640
        : archetype === 'fast_daggers'
          ? 600
          : 440;
    const spreadStep = archetype === 'fast_daggers' ? 0.14 : 0.17;

    for (let i = 0; i < totalCount; i++) {
      const offset = (i - (totalCount - 1) / 2) * spreadStep;
      const a = angle + offset;
      const { dmg, isCrit } = rollDamage(archetype === 'fast_daggers' ? 0.72 : 1);

      const lunaraBonusPierce =
        archetype === 'ranged_arrow' && this.synergyResolution.isFavoredElement ? 1 : 0;
      const morvanSplashMult =
        archetype === 'magic_orb' && this.synergyResolution.isFavoredElement
          ? 1 + this.heroBalanceDef.synergyPassive.elementalSynergyBonusPct
          : 1;

      this.spawnProjectile({
        fromPlayer: true,
        x: p.x + Math.cos(a) * 22,
        y: p.y + Math.sin(a) * 22,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: archetype === 'magic_orb' ? 11 : 7,
        damage: dmg,
        isCrit,
        color: this.hero.accentColor,
        glowColor: this.hero.secondaryColor,
        life: (p.range + 120) / speed,
        pierce: archetype === 'ranged_arrow' ? 1 + lunaraBonusPierce : 0,
        splashRadius: archetype === 'magic_orb' ? Math.round(68 * morvanSplashMult) : 0,
        homing: archetype === 'magic_orb',
        style:
          archetype === 'ranged_arrow'
            ? 'arrow'
            : archetype === 'magic_orb'
              ? 'orb'
              : 'dagger',
      });
    }
  }

  private castSkillSlot(slot: 1 | 2 | 3 | 4): void {
    this.activeDamageSource = this.isTogetherMounted() ? 'mounted' : 'hero';
    const idx = slot - 1;
    const skillDef = this.hero.skills[idx];
    if (!skillDef) return;
    if (this.skillCooldowns[idx] > 0) return;
    if (slot === 4 && this.ultimateCharge < 100) return;

    const p = this.player;
    const cdScale =
      Math.max(0.55, p.specialMaxCooldown / Math.max(1, this.hero.specialSkill.cooldown)) *
      this.skillCooldownMultiplier;
    this.skillCooldowns[idx] = skillDef.cooldown * cdScale;
    if (slot === 4) {
      this.ultimateCharge = 0;
      p.specialCooldown = this.skillCooldowns[idx];
      this.specialCasts++;
    } else if (slot === 3) {
      p.specialCooldown = this.skillCooldowns[idx];
      this.specialCasts++;
    }

    p.swingAnimTimer = 0.34;
    audioEngine.playHeroSignature(this.hero.id, slot);
    this.triggerShake(slot === 4 ? 0.35 : 0.18, slot === 4 ? 10 : 5);

    const power =
      p.specialPowerMult *
      this.getComboMultiplier() *
      (1 + this.loadoutElementalDamagePct * 0.28);
    this.damageCampaignPortalsAt(p.x, p.y, 220, Math.round(p.damage * 2.1 * power));
    const nearest = this.findNearestEnemy(p.x, p.y, 520, undefined, (e) => !isDragonOnlyEnemy(e));
    const aimAngle =
      this.manualAimAngle !== null
        ? this.manualAimAngle
        : nearest
          ? Math.atan2(nearest.y - p.y, nearest.x - p.x)
          : p.facingAngle;
    p.facingAngle = aimAngle;
    p.swingAngle = aimAngle;

    this.addFloatingText(
      p.x,
      p.y - 38,
      `${skillDef.name.toUpperCase()}!`,
      skillDef.color,
      slot === 4 ? 1.24 : 1.02
    );

    // Aetherion Reaction ("Julgamento Solar"): activating Ultimate grants 20% maxHp shield + 150% solar beam AoE
    if (slot === 4 && this.dragonSynergyDef?.reaction.id === 'aether_ward_burst') {
      const beamShield = Math.max(12, Math.round(p.maxHp * 0.2));
      this.playerAbsorbShieldHp = Math.max(this.playerAbsorbShieldHp, beamShield);
      p.shieldTimer = Math.max(p.shieldTimer, 4.0);
      const bx = nearest ? nearest.x : p.x + Math.cos(aimAngle) * 140;
      const by = nearest ? nearest.y : p.y + Math.sin(aimAngle) * 140;
      this.spawnRing(bx, by, 20, 150, '#FDE047', 0.45, 7);
      this.spawnBurst(bx, by, '#FEF08A', 22);
      this.addFloatingText(p.x, p.y - 54, `JULGAMENTO SOLAR! +${beamShield} ESCUDO`, '#FEF08A', 1.15);
      const beamDmg = Math.max(10, Math.round(p.damage * 1.5 * power));
      for (const e of this.fillEnemySnapshot()) {
        if (Math.hypot(e.x - bx, e.y - by) <= 150 + e.radius) {
          this.damageEnemy(e, beamDmg, true, 0, 0, false);
        }
      }
    }

    const heroId = this.hero.id;

    // --- KAEL (Guerreiro — Lâmina da Vigília) ---
    if (heroId === 'kael') {
      if (slot === 1) {
        // Corte Rúnico: forward lunge + piercing golden wave
        this.moveEntitySwept(p, p.x + Math.cos(aimAngle) * 75, p.y + Math.sin(aimAngle) * 75);
        this.slashes.push({
          x: p.x,
          y: p.y,
          angle: aimAngle,
          arc: 2.2,
          radius: 175,
          color: '#F59E0B',
          life: 0.28,
          maxLife: 0.28,
        });
        for (const e of this.fillEnemySnapshot()) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 178 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            if (Math.abs(this.normalizeAngle(a - aimAngle)) <= 1.15 || d < 52) {
              this.damageEnemy(e, Math.round(p.damage * 2.1 * power), true, Math.cos(a) * 180, Math.sin(a) * 180, true);
            }
          }
        }
        this.spawnProjectile({
          fromPlayer: true,
          x: p.x + Math.cos(aimAngle) * 24,
          y: p.y + Math.sin(aimAngle) * 24,
          vx: Math.cos(aimAngle) * 560,
          vy: Math.sin(aimAngle) * 560,
          radius: 15,
          damage: Math.round(p.damage * 1.7 * power),
          isCrit: false,
          color: '#FBBF24',
          glowColor: '#DC2626',
          life: 0.72,
          pierce: 4,
          splashRadius: 48,
          homing: false,
          style: 'orb',
        });
      } else if (slot === 2) {
        // Bastilha de Aço: Runic shield + AoE shockwave knockback
        p.shieldTimer = Math.max(p.shieldTimer, 4.0);
        this.spawnRing(p.x, p.y, 18, 185, '#EF4444', 0.36, 6);
        this.spawnBurst(p.x, p.y, '#F59E0B', 16);
        for (const e of this.fillEnemySnapshot()) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 188 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.slowTimer = Math.max(
              e.slowTimer,
              Math.min(6.0, 2.2 * this.heroBalanceDef.balance.crowdControlPower)
            );
            this.damageEnemy(e, Math.round(p.damage * 1.65 * power), false, Math.cos(a) * 280, Math.sin(a) * 280, true);
          }
        }
      } else if (slot === 3) {
        // Fúria da Lâmina: 360° whirlwind
        p.shieldTimer = Math.max(p.shieldTimer, 3.5);
        this.slashes.push({
          x: p.x,
          y: p.y,
          angle: p.facingAngle,
          arc: Math.PI * 2,
          radius: 198,
          color: '#F59E0B',
          life: 0.36,
          maxLife: 0.36,
        });
        this.spawnRing(p.x, p.y, 24, 204, '#DC2626', 0.38, 6);
        for (const e of this.fillEnemySnapshot()) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 204 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            this.damageEnemy(e, Math.round(p.damage * 2.75 * power), true, Math.cos(a) * 260, Math.sin(a) * 260, true);
          }
        }
      } else {
        // SUPREMA — Julgamento do Vigia
        const heal = Math.round(p.maxHp * 0.18);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        p.invulnerableTimer = Math.max(p.invulnerableTimer, 1.2);
        p.shieldTimer = Math.max(p.shieldTimer, 4.5);
        this.spawnRing(p.x, p.y, 20, 290, '#FBBF24', 0.55, 8);
        this.spawnRing(p.x, p.y, 35, 220, '#DC2626', 0.42, 6);
        this.spawnBurst(p.x, p.y, '#FDE047', 28);
        this.addFloatingText(p.x, p.y - 56, `+${heal} HP`, '#4ADE80', 1.05);
        for (const e of this.fillEnemySnapshot()) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 295 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            this.damageEnemy(e, Math.round(p.damage * 4.2 * power), true, Math.cos(a) * 340, Math.sin(a) * 340, true);
          }
        }
      }
      return;
    }

    // --- LUNARA (Arqueira — Caçadora do Crepúsculo) ---
    if (heroId === 'lunara') {
      if (slot === 1) {
        // Disparo Perfurante: 3 high-velocity piercing arrows
        for (let i = -1; i <= 1; i++) {
          const a = aimAngle + i * 0.1;
          this.spawnProjectile({
            fromPlayer: true,
            x: p.x + Math.cos(a) * 22,
            y: p.y + Math.sin(a) * 22,
            vx: Math.cos(a) * 780,
            vy: Math.sin(a) * 780,
            radius: 9,
            damage: Math.round(p.damage * 1.95 * power),
            isCrit: i === 0,
            color: '#38BDF8',
            glowColor: '#818CF8',
            life: 0.9,
            pierce: 4,
            splashRadius: 0,
            homing: false,
            style: 'arrow',
          });
        }
      } else if (slot === 2) {
        // Salto do Crepúsculo: Acrobatic backflip with i-frames + 5 fan arrows
        p.iFrames = Math.max(p.iFrames, 0.5);
        this.spawnBurst(p.x, p.y, '#818CF8', 12);
        this.moveEntitySwept(p, p.x - Math.cos(aimAngle) * 115, p.y - Math.sin(aimAngle) * 115);
        this.spawnRing(p.x, p.y, 12, 95, '#38BDF8', 0.3, 4);
        for (let i = -2; i <= 2; i++) {
          const a = aimAngle + i * 0.15;
          this.spawnProjectile({
            fromPlayer: true,
            x: p.x + Math.cos(a) * 20,
            y: p.y + Math.sin(a) * 20,
            vx: Math.cos(a) * 700,
            vy: Math.sin(a) * 700,
            radius: 8,
            damage: Math.round(p.damage * 1.55 * power),
            isCrit: true,
            color: '#818CF8',
            glowColor: '#38BDF8',
            life: 0.85,
            pierce: 2,
            splashRadius: 0,
            homing: false,
            style: 'arrow',
          });
        }
      } else if (slot === 3) {
        // Chuva Arcana: 9 piercing fan arrows
        this.spawnRing(p.x, p.y, 18, 95, '#38BDF8', 0.28, 4);
        for (let i = 0; i < 9; i++) {
          const a = aimAngle + (i - 4) * 0.14;
          this.spawnProjectile({
            fromPlayer: true,
            x: p.x + Math.cos(a) * 22,
            y: p.y + Math.sin(a) * 22,
            vx: Math.cos(a) * 740,
            vy: Math.sin(a) * 740,
            radius: 9,
            damage: Math.round(p.damage * 1.9 * power),
            isCrit: true,
            color: '#38BDF8',
            glowColor: '#9333EA',
            life: 0.85,
            pierce: 4,
            splashRadius: 0,
            homing: false,
            style: 'arrow',
          });
        }
      } else {
        // SUPREMA — Tempestade Estelar
        const cx = nearest ? nearest.x : p.x + Math.cos(aimAngle) * 200;
        const cy = nearest ? nearest.y : p.y + Math.sin(aimAngle) * 200;
        this.spawnRing(cx, cy, 24, 260, '#38BDF8', 0.6, 7);
        this.spawnRing(cx, cy, 18, 190, '#A855F7', 0.48, 6);
        this.spawnBurst(cx, cy, '#38BDF8', 28);
        for (const e of this.fillEnemySnapshot()) {
          if (Math.hypot(e.x - cx, e.y - cy) <= 265 + e.radius) {
            e.slowTimer = Math.max(
              e.slowTimer,
              Math.min(6.0, 3.2 * this.heroBalanceDef.balance.crowdControlPower)
            );
            this.damageEnemy(e, Math.round(p.damage * 4.0 * power), true, 0, 0, true);
          }
        }
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * 2 * i) / 12 + aimAngle;
          this.spawnProjectile({
            fromPlayer: true,
            x: cx,
            y: cy,
            vx: Math.cos(a) * 620,
            vy: Math.sin(a) * 620,
            radius: 9,
            damage: Math.round(p.damage * 1.45 * power),
            isCrit: true,
            color: '#C084FC',
            glowColor: '#38BDF8',
            life: 0.55,
            pierce: 3,
            splashRadius: 0,
            homing: false,
            style: 'arrow',
          });
        }
      }
      return;
    }

    // --- MORVAN (Mago — Oráculo das Sombras) ---
    if (heroId === 'morvan') {
      const aoeScale = this.synergyResolution.isFavoredElement
        ? 1 + this.heroBalanceDef.synergyPassive.elementalSynergyBonusPct
        : 1;
      const ccPower = this.heroBalanceDef.balance.crowdControlPower;
      if (slot === 1) {
        // Orbe das Sombras: 3 charged homing splash orbs
        for (let i = -1; i <= 1; i++) {
          const a = aimAngle + i * 0.28;
          this.spawnProjectile({
            fromPlayer: true,
            x: p.x + Math.cos(a) * 24,
            y: p.y + Math.sin(a) * 24,
            vx: Math.cos(a) * 460,
            vy: Math.sin(a) * 460,
            radius: 13,
            damage: Math.round(p.damage * 1.8 * power),
            isCrit: i === 0,
            color: '#C084FC',
            glowColor: '#9333EA',
            life: 1.25,
            pierce: 1,
            splashRadius: Math.round(85 * aoeScale),
            homing: true,
            style: 'orb',
          });
        }
      } else if (slot === 2) {
        // Explosão Arcana: Circular violet shockwave + knockback + slow
        const blastRadius = Math.round(225 * aoeScale);
        this.spawnRing(p.x, p.y, 18, blastRadius, '#A855F7', 0.42, 6);
        this.spawnBurst(p.x, p.y, '#C084FC', 20);
        for (const e of this.fillEnemySnapshot()) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= blastRadius + 3 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.slowTimer = Math.max(e.slowTimer, Math.min(6.0, 2.8 * ccPower));
            this.damageEnemy(e, Math.round(p.damage * 2.2 * power), false, Math.cos(a) * 240, Math.sin(a) * 240, true);
          }
        }
      } else if (slot === 3) {
        // Tempestade Sombria: 6 spiraling homing orbs
        this.spawnRing(p.x, p.y, 18, Math.round(160 * aoeScale), '#9333EA', 0.4, 5);
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6 + aimAngle;
          this.spawnProjectile({
            fromPlayer: true,
            x: p.x + Math.cos(a) * 26,
            y: p.y + Math.sin(a) * 26,
            vx: Math.cos(a) * 430,
            vy: Math.sin(a) * 430,
            radius: 12,
            damage: Math.round(p.damage * 1.85 * power),
            isCrit: true,
            color: '#9333EA',
            glowColor: '#E879F9',
            life: 1.45,
            pierce: 1,
            splashRadius: Math.round(78 * aoeScale),
            homing: true,
            style: 'orb',
          });
        }
      } else {
        // SUPREMA — Apocalipse do Oráculo: Gravity pull + massive void detonation
        const ultRadius = Math.round(305 * aoeScale);
        this.spawnRing(p.x, p.y, 280, 35, '#9333EA', 0.45, 7);
        this.spawnRing(p.x, p.y, 24, ultRadius, '#E879F9', 0.56, 7);
        this.spawnBurst(p.x, p.y, '#C084FC', 30);
        for (const e of this.fillEnemySnapshot()) {
          const dx = p.x - e.x;
          const dy = p.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= ultRadius + e.radius) {
            if (e.kind === 'monster' && dist > 60) {
              e.x += (dx / dist) * 85;
              e.y += (dy / dist) * 85;
              this.resolveWorldAndObstacleCollision(e);
            }
            this.damageEnemy(e, Math.round(p.damage * 4.35 * power), true, 0, 0, true);
          }
        }
      }
      return;
    }

    // --- RYKER (Assassino — Lâmina Silenciosa) ---
    if (heroId === 'ryker') {
      if (slot === 1) {
        // Corte Carmesim: Rapid forward dash + double X-slash
        p.iFrames = Math.max(p.iFrames, 0.35);
        this.spawnBurst(p.x, p.y, '#EF4444', 10);
        this.moveEntitySwept(p, p.x + Math.cos(aimAngle) * 125, p.y + Math.sin(aimAngle) * 125);
        this.slashes.push({
          x: p.x,
          y: p.y,
          angle: aimAngle + 0.35,
          arc: 1.8,
          radius: 165,
          color: '#EF4444',
          life: 0.26,
          maxLife: 0.26,
        });
        this.slashes.push({
          x: p.x,
          y: p.y,
          angle: aimAngle - 0.35,
          arc: 1.8,
          radius: 165,
          color: '#FB7185',
          life: 0.26,
          maxLife: 0.26,
        });
        for (const e of this.fillEnemySnapshot()) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= 172 + e.radius) {
            this.damageEnemy(e, Math.round(p.damage * 2.4 * power), true, 0, 0, true);
          }
        }
      } else if (slot === 2) {
        // Passo das Sombras: Stealth veil + crit overdrive
        p.stealthTimer = Math.max(p.stealthTimer, 2.8);
        p.iFrames = Math.max(p.iFrames, 0.45);
        this.spawnRing(p.x, p.y, 14, 150, '#9333EA', 0.36, 5);
        this.spawnBurst(p.x, p.y, '#EF4444', 18);
      } else if (slot === 3) {
        // Dança das Lâminas: 10 piercing crimson daggers in 360°
        p.invulnerableTimer = Math.max(p.invulnerableTimer, 0.55);
        this.spawnRing(p.x, p.y, 18, 175, '#F43F5E', 0.32, 5);
        for (let i = 0; i < 10; i++) {
          const a = (Math.PI * 2 * i) / 10;
          this.spawnProjectile({
            fromPlayer: true,
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * 680,
            vy: Math.sin(a) * 680,
            radius: 9,
            damage: Math.round(p.damage * 2.25 * power),
            isCrit: true,
            color: '#EF4444',
            glowColor: '#F43F5E',
            life: 0.65,
            pierce: 2,
            splashRadius: 0,
            homing: false,
            style: 'dagger',
          });
        }
      } else {
        // SUPREMA — Execução Silenciosa
        p.invulnerableTimer = Math.max(p.invulnerableTimer, 1.1);
        p.stealthTimer = Math.max(p.stealthTimer, 2.0);
        const destX = nearest ? nearest.x : p.x + Math.cos(aimAngle) * 185;
        const destY = nearest ? nearest.y : p.y + Math.sin(aimAngle) * 185;
        this.spawnBurst(p.x, p.y, '#EF4444', 16);
        if (nearest) {
          p.x = destX;
          p.y = destY;
          this.resolveWorldAndObstacleCollision(p);
        } else {
          this.moveEntitySwept(p, destX, destY);
        }
        this.spawnRing(p.x, p.y, 20, 265, '#EF4444', 0.48, 7);
        this.spawnRing(p.x, p.y, 28, 210, '#9333EA', 0.4, 5);
        for (const e of this.fillEnemySnapshot()) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= 265 + e.radius) {
            this.damageEnemy(e, Math.round(p.damage * 4.4 * power), true, 0, 0, true);
          }
        }
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * 2 * i) / 12;
          this.spawnProjectile({
            fromPlayer: true,
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * 700,
            vy: Math.sin(a) * 700,
            radius: 10,
            damage: Math.round(p.damage * 1.8 * power),
            isCrit: true,
            color: '#FB7185',
            glowColor: '#9333EA',
            life: 0.65,
            pierce: 3,
            splashRadius: 0,
            homing: false,
            style: 'dagger',
          });
        }
      }
      return;
    }

    // --- THERON (Paladino — Bastião Dourado) ---
    if (slot === 1) {
      // Golpe Consagrado: Frontal hammer slam + slowing shockwave
      const sx = p.x + Math.cos(aimAngle) * 78;
      const sy = p.y + Math.sin(aimAngle) * 78;
      this.spawnRing(sx, sy, 18, 155, '#F59E0B', 0.36, 6);
      this.slashes.push({
        x: p.x,
        y: p.y,
        angle: aimAngle,
        arc: 2.3,
        radius: 165,
        color: '#FDE68A',
        life: 0.28,
        maxLife: 0.28,
      });
      for (const e of this.fillEnemySnapshot()) {
        if (Math.hypot(e.x - sx, e.y - sy) <= 160 + e.radius) {
          e.slowTimer = Math.max(
            e.slowTimer,
            Math.min(6.0, 2.5 * this.heroBalanceDef.balance.crowdControlPower)
          );
          this.damageEnemy(
            e,
            Math.round(p.damage * 2.25 * power),
            true,
            Math.cos(aimAngle) * 200,
            Math.sin(aimAngle) * 200,
            true
          );
        }
      }
    } else if (slot === 2) {
      // Voto de Luz: Heal 22% HP + repelling holy ring
      const healAmount = Math.round(p.maxHp * 0.22);
      p.hp = Math.min(p.maxHp, p.hp + healAmount);
      p.shieldTimer = Math.max(p.shieldTimer, 2.5);
      this.spawnRing(p.x, p.y, 16, 185, '#4ADE80', 0.42, 6);
      this.addFloatingText(p.x, p.y - 54, `+${healAmount} HP`, '#4ADE80', 1.1);
      for (const e of this.fillEnemySnapshot()) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d <= 185 + e.radius) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, Math.round(p.damage * 1.6 * power), false, Math.cos(a) * 260, Math.sin(a) * 260, true);
        }
      }
    } else if (slot === 3) {
      // Martelo do Juízo: 4 explosive piercing holy hammers
      for (let i = 0; i < 4; i++) {
        const a = aimAngle + (i - 1.5) * 0.38;
        this.spawnProjectile({
          fromPlayer: true,
          x: p.x + Math.cos(a) * 24,
          y: p.y + Math.sin(a) * 24,
          vx: Math.cos(a) * 520,
          vy: Math.sin(a) * 520,
          radius: 13,
          damage: Math.round(p.damage * 2.15 * power),
          isCrit: true,
          color: '#FBBF24',
          glowColor: '#FEF08A',
          life: 0.95,
          pierce: 3,
          splashRadius: 72,
          homing: false,
          style: 'orb',
        });
      }
    } else {
      // SUPREMA — Égide Sagrada & Convocação Suprema (Frenesi 2x no Dragão por 6s)
      const healAmount = Math.round(p.maxHp * 0.35 * Math.min(1.4, power));
      p.hp = Math.min(p.maxHp, p.hp + healAmount);
      p.invulnerableTimer = Math.max(p.invulnerableTimer, 3.0);
      p.shieldTimer = Math.max(p.shieldTimer, 3.5);
      this.spawnRing(p.x, p.y, 20, 285, '#F59E0B', 0.54, 8);
      this.spawnRing(p.x, p.y, 30, 220, '#A855F7', 0.44, 6);
      this.addFloatingText(p.x, p.y - 58, `+${healAmount} HP`, '#4ADE80', 1.15);
      if (this.companion) {
        this.dragonFrenzyTimer = Math.max(this.dragonFrenzyTimer, 6.0);
        this.spawnRing(this.companion.x, this.companion.y, 16, 155, '#A855F7', 0.55, 6);
        this.spawnBurst(this.companion.x, this.companion.y, '#FBBF24', 20);
        this.addFloatingText(p.x, p.y - 78, 'CONVOCAÇÃO SUPREMA · FRENESI 2X!', '#FDE047', 1.18);
      }
      for (const e of this.fillEnemySnapshot()) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d <= 285 + e.radius) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, Math.round(p.damage * 3.85 * power), true, Math.cos(a) * 340, Math.sin(a) * 340, true);
        }
      }
    }
  }

  private getSafeConcurrentEnemyCap(): number {
    const baseCap =
      isEcoPerformanceMode(this.settings.performanceMode)
        ? 18
        : ANDROID_MONSTER_PERF_BUDGET.maxConcurrentMonsters; // 36 mobile-safe cap
    return this.isSurvivalMode
      ? Math.min(
          isEcoPerformanceMode(this.settings.performanceMode) ? 26 : 44,
          baseCap + Math.floor((this.survivalWave - 1) * 1.5)
        )
      : baseCap;
  }

  private queueOrSpawnMonster(
    nearStart: boolean,
    forcedType?: MonsterTypeId,
    forcedX?: number,
    forcedY?: number,
    isPortalTrial?: boolean,
    onSpawned?: (enemy: EnemyEntity) => void
  ): void {
    if (this.enemies.length < this.getSafeConcurrentEnemyCap()) {
      const spawned = this.spawnMonster(nearStart, forcedType, forcedX, forcedY);
      onSpawned?.(spawned);
      return;
    }
    // Progressive wave deferral to avoid FPS drops when many enemies are already on screen
    if (this.pendingWaveSpawns.length < 32) {
      this.pendingWaveSpawns.push({
        nearStart,
        forcedType,
        forcedX,
        forcedY,
        isPortalTrial,
        onSpawned,
      });
    }
  }

  private updateSpawner(dt: number): void {
    const maxEntities = this.getSafeConcurrentEnemyCap();

    // Progressively drain queued wave spawns as active enemies are cleared
    this.waveDrainTimer -= dt;
    if (this.pendingWaveSpawns.length > 0 && this.waveDrainTimer <= 0 && this.enemies.length < maxEntities) {
      this.waveDrainTimer = 0.25;
      const drainBudget = Math.min(2, this.pendingWaveSpawns.length, maxEntities - this.enemies.length);
      for (let i = 0; i < drainBudget; i++) {
        const next = this.pendingWaveSpawns.shift();
        if (!next) break;
        const spawned = this.spawnMonster(next.nearStart, next.forcedType, next.forcedX, next.forcedY);
        next.onSpawned?.(spawned);
      }
    }

    const progress = this.isSurvivalMode
      ? Math.min(1.6, this.elapsedSec / 240)
      : this.elapsedSec / this.totalDurationSec;
    const invasionMult = this.activeWorldEvent?.kind === 'invasion' ? 0.68 : 1;
    const interval = Math.max(0.34, (1.55 - progress * 0.9) * invasionMult);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < maxEntities) {
      this.spawnTimer = interval;
      // ~2x monster pack density (2..6), overflowing excess cleanly into progressive waves
      const basePackSize =
        this.activeWorldEvent?.kind === 'invasion'
          ? 6
          : this.isSurvivalMode
            ? Math.min(8, 2 + Math.floor(this.survivalWave / 2) * 2)
            : progress > 0.6
              ? 6
              : progress > 0.25
                ? 4
                : 2;
      const immediateCap = Math.min(basePackSize, Math.max(1, maxEntities - this.enemies.length));
      for (let i = 0; i < basePackSize; i++) {
        if (i < immediateCap && this.enemies.length < maxEntities) {
          this.spawnMonster(false);
        } else {
          this.queueOrSpawnMonster(false);
        }
      }
    }
  }

  private spawnMonster(
    nearStart: boolean,
    forcedType?: MonsterTypeId,
    forcedX?: number,
    forcedY?: number,
    season2MonsterId?: string
  ): EnemyEntity {
    const s2Variant = resolveSeason2MonsterVariant(season2MonsterId);
    const dynScale = this.getDynamicEnemyScaling();
    const campDiff = this.campaignStageDef
      ? CAMPAIGN_DIFFICULTY_MAP[this.campaignDifficulty]
      : null;
    const difficultyMult =
      (1 + (this.map.rewardMultiplier - 1) * 0.55) *
      (campDiff ? campDiff.enemyHpMult : 1) *
      dynScale.hpMult;
    const dmgDiffMult =
      (1 + (this.map.rewardMultiplier - 1) * 0.55) *
      (campDiff ? campDiff.enemyDamageMult : 1) *
      dynScale.damageMult;
    const timeScale = this.isSurvivalMode
      ? 1 + (this.survivalWave - 1) * 0.35 + ((this.elapsedSec % 60) / 60) * 0.22
      : 1 + (this.elapsedSec / this.totalDurationSec) * 0.95;

    let def = forcedType ? MONSTER_MAP[forcedType] : null;
    if (!def) {
      const scaledElapsed = this.isSurvivalMode
        ? Math.min(140, this.elapsedSec * 0.85)
        : (this.elapsedSec / this.totalDurationSec) * 110;
      const biomeIds = this.campaignStageDef
        ? this.campaignStageDef.enemyPool
        : BIOME_MONSTER_POOLS[this.map.id];
      const biomeEligible = biomeIds
        ? biomeIds
            .map((id) => MONSTER_MAP[id])
            .filter((m) => m && m.minWaveSec <= scaledElapsed + 18)
        : [];
      const globalEligible = MONSTERS.filter((m) => m.minWaveSec <= scaledElapsed);
      const pool =
        biomeEligible.length > 0 && Math.random() < 0.82
          ? biomeEligible
          : globalEligible.length > 0
            ? globalEligible
            : [MONSTERS[0]];
      def = pool[Math.floor(Math.random() * pool.length)];
    }

    let x = forcedX ?? 0;
    let y = forcedY ?? 0;
    if (forcedX === undefined || forcedY === undefined) {
      const minClearDist = nearStart ? 240 : 320;
      for (let attempt = 0; attempt < 5; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = nearStart ? 320 + Math.random() * 140 : 460 + Math.random() * 210;
        const cx = Math.max(80, Math.min(this.worldSize - 80, this.player.x + Math.cos(angle) * dist));
        const cy = Math.max(80, Math.min(this.worldSize - 80, this.player.y + Math.sin(angle) * dist));
        x = cx;
        y = cy;
        if (Math.hypot(cx - this.player.x, cy - this.player.y) >= minClearDist) {
          break;
        }
      }
    }

    // Natural Elite promotion after 14% match elapsed (escalates dynamically with hero power & difficulty)
    const activeElites = this.enemies.filter((e) => e.enemyCategory === 'elite').length;
    const maxActiveElites = this.isSurvivalMode ? Math.min(7, 3 + this.survivalWave) : 4;
    const baseEliteChance = this.isSurvivalMode
      ? Math.min(0.32, 0.14 + (this.survivalWave - 1) * 0.03)
      : 0.14;
    const eliteChance = Math.min(0.42, baseEliteChance + dynScale.eliteChanceBonus);
    const shouldPromoteElite =
      !nearStart &&
      !forcedType &&
      (this.isSurvivalMode ? this.elapsedSec >= 20 : this.elapsedSec >= this.totalDurationSec * 0.14) &&
      activeElites < maxActiveElites &&
      Math.random() < eliteChance;

    const category: EnemyCategory = shouldPromoteElite ? 'elite' : 'comum';
    const catMeta = ENEMY_CATEGORY_META[category];
    const modCount = shouldPromoteElite
      ? Math.random() < 0.42
        ? Math.min(3, dynScale.maxModifiers)
        : 1
      : 0;
    const modifiers = shouldPromoteElite ? rollEliteModifiers(modCount) : [];

    const monsterDiff = resolveMonsterDifficulty({
      heroEffectivePower: this.heroEffectivePower,
      category: shouldPromoteElite ? 'elite' : 'comum',
    });
    const hp = Math.round(
      def.hp *
        difficultyMult *
        timeScale *
        catMeta.hpMult *
        monsterDiff.hpMult *
        (s2Variant?.hpMult ?? 1)
    );
    const dmg = Math.min(
      Math.round(
        def.damage *
          dmgDiffMult *
          (0.9 + timeScale * 0.25) *
          catMeta.damageMult *
          monsterDiff.damageMult *
          (s2Variant?.damageMult ?? 1)
      ),
      Math.max(8, Math.round(this.player.maxHp * monsterDiff.damageCapRatio))
    );

    const entity: EnemyEntity = {
      id: this.nextEntityId++,
      kind: 'monster',
      enemyCategory: category,
      modifiers,
      tacticalRole: this.assignTacticalRole(def.id, def.behavior),
      flankSign: Math.random() < 0.5 ? 1 : -1,
      dodgeCooldown: 0,
      modifierPulseTimer: 2.5 + Math.random() * 1.5,
      monsterType: def.id,
      season2MonsterId: s2Variant?.def.id,
      name: s2Variant
        ? s2Variant.def.name
        : shouldPromoteElite
          ? `${def.name} Elite`
          : def.name,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: Math.round(def.radius * catMeta.radiusMult * (s2Variant?.radiusMult ?? 1)),
      hp,
      maxHp: hp,
      damage: dmg,
      speed: Math.round(def.speed * monsterDiff.speedMult),
      // XP acompanha a dificuldade maior dos monstros (2026-12-26)
      xpValue: Math.max(
        1,
        Math.round(def.xpValue * catMeta.xpMult * 0.72 * monsterDiff.xpMult * (s2Variant?.xpMult ?? 1))
      ),
      facingAngle: 0,
      walkPhase: Math.random() * Math.PI * 2,
      hitFlashTimer: 0,
      primaryColor: s2Variant
        ? s2Variant.primaryColor
        : shouldPromoteElite
          ? '#0EA5E9'
          : def.primaryColor,
      accentColor: s2Variant
        ? s2Variant.accentColor
        : shouldPromoteElite
          ? '#38BDF8'
          : def.accentColor,
      glowColor: s2Variant
        ? s2Variant.accentColor
        : shouldPromoteElite
          ? '#38BDF8'
          : undefined,
      behavior: def.behavior,
      actionTimer: Math.max(0.55, +((1.4 + Math.random() * 1.4) / dynScale.aggressionMult).toFixed(2)),
      secondaryTimer: shouldPromoteElite
        ? Math.max(1.8, +((2.8 + Math.random() * 1.4) / dynScale.aggressionMult).toFixed(2))
        : 0,
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickAccum: 0,
    };
    this.applyModifierSpawnStats(entity);
    this.resolveWorldAndObstacleCollision(entity);
    this.enemies.push(entity);
    return entity;
  }

  private spawnBoss(forceRepeatedWave = false): void {
    if (this.bossSpawned && !forceRepeatedWave) return;
    this.bossSpawned = true;
    const dynScale = this.getDynamicEnemyScaling();
    const b = this.bossDef;
    const category = BOSS_CATEGORY_BY_ID[b.id] ?? 'chefe_lendario';
    const catMeta = ENEMY_CATEGORY_META[category];
    const campDiff = this.campaignStageDef
      ? CAMPAIGN_DIFFICULTY_MAP[this.campaignDifficulty]
      : null;
    const survivalBossMult = this.isSurvivalMode ? 1 + (this.survivalWave - 1) * 0.3 : 1;
    const difficultyMult =
      (1 + (this.map.rewardMultiplier - 1) * 0.65) *
      survivalBossMult *
      (campDiff ? campDiff.enemyHpMult : 1) *
      dynScale.hpMult;
    const dmgDiffMult =
      (1 + (this.map.rewardMultiplier - 1) * 0.65) *
      survivalBossMult *
      (campDiff ? campDiff.enemyDamageMult : 1) *
      dynScale.damageMult;
    const angle = Math.random() * Math.PI * 2;
    const x = Math.max(
      180,
      Math.min(this.worldSize - 180, this.player.x + Math.cos(angle) * 420)
    );
    const y = Math.max(
      180,
      Math.min(this.worldSize - 180, this.player.y + Math.sin(angle) * 420)
    );
    const isNightmareBoss = Boolean(
      this.campaignStageDef && this.campaignDifficulty === 'pesadelo'
    );
    const nightmareHpBoost = isNightmareBoss ? 1.45 : 1;
    const nightmareDmgBoost = isNightmareBoss ? 1.25 : 1;
    const nightmareSpeedBoost = isNightmareBoss ? 1.15 : 1;

    const fight = resolveBossFightStats({
      scaledHp: Math.round(b.hp * difficultyMult * catMeta.hpMult * nightmareHpBoost),
      scaledDamage: Math.round(b.damage * dmgDiffMult * catMeta.damageMult * nightmareDmgBoost),
      heroEffectivePower: this.heroEffectivePower,
      playerMaxHp: this.player.maxHp,
      kind: 'boss',
    });
    const hp = fight.hp;

    const thematicMod: EliteModifierId =
      b.id === 'drakor' || b.id === 'pyrox' || b.id === 'infernal_guardian'
        ? 'flamejante'
        : b.id === 'kryon' || b.id === 'vorax' || b.id === 'giant_king'
          ? 'congelante'
          : b.id === 'malgrath' || b.id === 'umbrax' || b.id === 'soul_lord' || b.id === 'azrak'
            ? 'sombrio'
            : b.id === 'thornax' || b.id === 'ancient_colossus' || b.id === 'goblin_king'
              ? 'venenoso'
              : 'blindado';
    const modifiers = rollEliteModifiers(
      isNightmareBoss ? 3 : category === 'chefe_lendario' ? 2 : 1,
      [thematicMod]
    );

    const bossEntity: EnemyEntity = {
      id: this.nextEntityId++,
      kind: 'boss',
      enemyCategory: category,
      modifiers,
      tacticalRole: 'protector',
      flankSign: 1,
      dodgeCooldown: 0,
      modifierPulseTimer: 3.5,
      bossId: b.id,
      name: b.name,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: Math.round(b.radius * catMeta.radiusMult),
      hp,
      maxHp: hp,
      damage: fight.damage,
      speed: Math.round(b.speed * nightmareSpeedBoost),
      xpValue: Math.round(b.xpValue * catMeta.xpMult * 1.8),
      facingAngle: Math.atan2(this.player.y - y, this.player.x - x),
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: b.primaryColor,
      accentColor: b.accentColor,
      glowColor: b.glowColor,
      behavior: 'boss',
      actionTimer: Math.max(1.1, +((isNightmareBoss ? 1.7 : 2.2) / dynScale.aggressionMult).toFixed(2)),
      secondaryTimer: 0,
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      bossPhase: 1,
      bossEntranceTimer: this.campaignStageDef ? 1.6 : 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
      burnTimer: 0,
      burnDps: 0,
      burnTickAccum: 0,
    };

    this.resolveWorldAndObstacleCollision(bossEntity);
    this.enemies.push(bossEntity);
    this.bossPhaseBannerTimerSec = 2.8;
    this.spawnRing(bossEntity.x, bossEntity.y, 25, 240, b.glowColor, 0.75, 8);
    if (bossEntity.bossEntranceTimer && bossEntity.bossEntranceTimer > 0) {
      this.addFloatingText(
        bossEntity.x,
        bossEntity.y - bossEntity.radius - 26,
        isNightmareBoss ? `${b.name.toUpperCase()} · PESADELO!` : `${b.name.toUpperCase()} DESPERTOU!`,
        isNightmareBoss ? '#FB7185' : b.glowColor,
        1.35
      );
    }
    this.triggerShake(0.45, 10);
    audioEngine.playBossWarning();
  }

  private dotSource(src?: DamageSource): DamageSource {
    if (!src) return 'other';
    return src === 'mounted' && !this.isTogetherMounted() ? 'dragon' : src;
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const protectAlly =
      this.campaignStageDef?.objectiveType === 'protect_npc' && !this.campaignObjectiveCompleted
        ? this.campaignStageObjects.find((o) => o.kind === 'protect_ally' && !o.collected)
        : undefined;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e) continue;
      if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      if (e.divisionHintTimer && e.divisionHintTimer > 0)
        e.divisionHintTimer = Math.max(0, e.divisionHintTimer - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.stunTimer && e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);

      // Poison DoT from Sylvara companion dragon
      if (e.poisonTimer > 0) {
        e.poisonTimer = Math.max(0, e.poisonTimer - dt);
        e.poisonTickAccum += dt;
        if (e.poisonTickAccum >= 0.6) {
          e.poisonTickAccum = 0;
          const tickDmg = Math.max(4, Math.round(e.poisonDps * 0.6));
          this.damageEnemy(e, tickDmg, false, 0, 0, false, this.dotSource(e.poisonSource));
          if (e.hp <= 0) continue;
        }
      }

      // Fire Burn DoT from Ignar companion dragon
      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickAccum += dt;
        if (e.burnTickAccum >= 0.6) {
          e.burnTickAccum = 0;
          const tickDmg = Math.max(4, Math.round(e.burnDps * 0.6));
          this.damageEnemy(e, tickDmg, false, 0, 0, false, this.dotSource(e.burnSource));
          if (e.hp <= 0) continue;
        }
      }

      if (e.dodgeCooldown && e.dodgeCooldown > 0) {
        e.dodgeCooldown = Math.max(0, e.dodgeCooldown - dt);
      }
      if (e.vanishTimer && e.vanishTimer > 0) {
        e.vanishTimer = Math.max(0, e.vanishTimer - dt);
      }
      if (e.elementalVulnTimer && e.elementalVulnTimer > 0) {
        e.elementalVulnTimer = Math.max(0, e.elementalVulnTimer - dt);
      }
      if (e.reactionCooldownTimer && e.reactionCooldownTimer > 0) {
        e.reactionCooldownTimer = Math.max(0, e.reactionCooldownTimer - dt);
      }
      if (e.attackSlowTimer && e.attackSlowTimer > 0) {
        e.attackSlowTimer = Math.max(0, e.attackSlowTimer - dt);
      }

      // Stunned enemies (e.g. Theron Esmagamento Rúnico) are frozen: no movement, AI, or contact damage
      if (e.stunTimer && e.stunTimer > 0) {
        for (let j = i - 1; j >= 0; j--) {
          const o = this.enemies[j];
          const sdx = e.x - o.x;
          const sdy = e.y - o.y;
          const sdist = Math.hypot(sdx, sdy) || 0.01;
          const minDist = (e.radius + o.radius) * 0.86;
          if (sdist < minDist) {
            const push = (minDist - sdist) * 0.5;
            const nx = sdx / sdist;
            const ny = sdy / sdist;
            e.x += nx * push;
            e.y += ny * push;
            o.x -= nx * push;
            o.y -= ny * push;
            this.resolveWorldAndObstacleCollision(o);
          }
        }
        this.resolveWorldAndObstacleCollision(e);
        continue;
      }

      // Flamejante Modifier periodic fire nova aura
      if (e.modifiers?.includes('flamejante')) {
        e.modifierPulseTimer = (e.modifierPulseTimer ?? 3.2) - dt;
        if (e.modifierPulseTimer <= 0) {
          e.modifierPulseTimer = 3.6;
          const auraRadius = e.radius + 78;
          this.spawnRing(e.x, e.y, e.radius * 0.6, auraRadius, '#F97316', 0.38, 4);
          if (Math.hypot(p.x - e.x, p.y - e.y) <= auraRadius + p.radius * 0.5) {
            this.playerBurnTimer = Math.max(this.playerBurnTimer, 2.8);
            this.damagePlayer(Math.max(4, Math.round(e.damage * 0.55)), e);
          }
        }
      }

      // Sombrio Modifier periodic shadow blink ambush (for elites / mini-bosses)
      if (e.modifiers?.includes('sombrio') && !e.isEggGuardian && e.kind !== 'boss') {
        e.modifierPulseTimer = (e.modifierPulseTimer ?? 4.2) - dt;
        if (e.modifierPulseTimer <= 0) {
          e.modifierPulseTimer = 4.6;
          const dHero = Math.hypot(p.x - e.x, p.y - e.y);
          if (dHero > 120 && dHero < 380) {
            this.spawnBurst(e.x, e.y, '#A855F7', 10);
            const behindAng = p.facingAngle + Math.PI + (Math.random() - 0.5) * 0.7;
            this.moveEntitySwept(e, p.x + Math.cos(behindAng) * 86, p.y + Math.sin(behindAng) * 86);
            this.spawnRing(e.x, e.y, 12, 68, '#A855F7', 0.3, 4);
          }
        }
      }

      const dragonPrey =
        isDragonOnlyEnemy(e) &&
        this.companion &&
        (!this.companion.mountPhase || this.companion.mountPhase === 'dismounted')
          ? this.companion
          : null;
      const dxHero = (dragonPrey ? dragonPrey.x : p.x) - e.x;
      const dyHero = (dragonPrey ? dragonPrey.y : p.y) - e.y;
      const distHero = Math.hypot(dxHero, dyHero) || 1;
      let targetDx = dxHero;
      let targetDy = dyHero;
      let dist = distHero;
      if (protectAlly && e.kind !== 'boss' && !e.isEggGuardian) {
        const dxAlly = protectAlly.x - e.x;
        const dyAlly = protectAlly.y - e.y;
        const distAlly = Math.hypot(dxAlly, dyAlly) || 1;
        if (distAlly < distHero * 1.35) {
          targetDx = dxAlly;
          targetDy = dyAlly;
          dist = distAlly;
        }
      }
      const dirX = targetDx / dist;
      const dirY = targetDy / dist;
      e.facingAngle = Math.atan2(targetDy, targetDx);
      const slowMult = e.slowTimer > 0 ? 0.45 : 1.0;
      const attackSlowMult = e.attackSlowTimer && e.attackSlowTimer > 0 ? 0.75 : 1.0;
      const stealthMult = p.stealthTimer > 0 && e.kind !== 'boss' && !e.isEggGuardian ? 0.35 : 1.0;
      const effDt = dt * slowMult * stealthMult * attackSlowMult;
      e.walkPhase += effDt * 7;

      if (e.bossEntranceTimer && e.bossEntranceTimer > 0) {
        e.bossEntranceTimer = Math.max(0, e.bossEntranceTimer - dt);
        e.walkPhase += dt * 4;
        continue;
      }

      if (e.kind === 'boss') {
        this.updateBossAI(e, dt * slowMult * attackSlowMult, dist, dirX, dirY);
      } else if (e.isEggGuardian && e.eggGuardianId) {
        this.updateEggGuardianAI(e, dt * slowMult * attackSlowMult, dist, dirX, dirY);
      } else {
        this.updateMonsterAI(e, effDt, dist, dirX, dirY);
      }

      for (let j = i - 1; j >= 0; j--) {
        const o = this.enemies[j];
        const sdx = e.x - o.x;
        const sdy = e.y - o.y;
        const sdist = Math.hypot(sdx, sdy) || 0.01;
        const minDist = (e.radius + o.radius) * 0.86;
        if (sdist < minDist) {
          const push = (minDist - sdist) * 0.5;
          const nx = sdx / sdist;
          const ny = sdy / sdist;
          e.x += nx * push;
          e.y += ny * push;
          o.x -= nx * push;
          o.y -= ny * push;
          this.resolveWorldAndObstacleCollision(o);
        }
      }

      this.resolveWorldAndObstacleCollision(e);

      const touchDist = Math.hypot(p.x - e.x, p.y - e.y);
      const playerAirborneHigh = (this.companion?.mountAltitude ?? 0) >= 52;
      if (
        touchDist < p.radius + e.radius - 2 &&
        !playerAirborneHigh &&
        !(e.vanishTimer && e.vanishTimer > 0) &&
        // Monstro só do dragão voa no dragão: não pune o herói que não pode matá-lo.
        !(isDragonOnlyEnemy(e) && (!this.companion?.mountPhase || this.companion.mountPhase === 'dismounted'))
      ) {
        if (p.stealthTimer <= 0 || e.kind === 'boss' || e.isEggGuardian) {
          this.damagePlayer(e.damage, e);
        }
      }
    }
  }

  private updateMonsterAI(
    e: EnemyEntity,
    dt: number,
    dist: number,
    dirX: number,
    dirY: number
  ): void {
    const frenzyCdMult = e.modifiers?.includes('frenetico') ? 1.35 : 1.0;

    if (e.chargeTimer > 0) {
      e.chargeTimer -= dt;
      this.moveEntitySwept(e, e.x + e.chargeVx * dt, e.y + e.chargeVy * dt);
      return;
    }

    // Elite periodic crimson telegraph heavy strike
    if (e.enemyCategory === 'elite' && !e.isEggGuardian) {
      e.secondaryTimer -= dt * frenzyCdMult;
      if (e.secondaryTimer <= 0 && dist < 245) {
        e.secondaryTimer = 3.8 + Math.random() * 1.2;
        this.telegraphs.push({
          id: this.nextEntityId++,
          kind: 'circle',
          x: this.player.x,
          y: this.player.y,
          radius: 78,
          angle: 0,
          coneArc: Math.PI * 2,
          elapsed: 0,
          duration: 0.95,
          damage: Math.round(e.damage * 1.35),
          color: '#EF4444',
          bossId: this.bossDef.id,
          detonated: false,
          onHitDebuff: e.modifiers?.includes('congelante')
            ? 'slow'
            : e.modifiers?.includes('flamejante')
              ? 'burn'
              : e.modifiers?.includes('venenoso')
                ? 'poison'
                : undefined,
        });
      }
    }

    // Mini-Boss dedicated telegraphed slam & minion summoning
    if (e.enemyCategory === 'mini_chefe') {
      e.secondaryTimer -= dt * frenzyCdMult;
      if (e.secondaryTimer <= 0) {
        const pattern = e.bossAttackIndex % 3;
        e.bossAttackIndex++;
        if (pattern === 0) {
          e.secondaryTimer = 4.4;
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: this.player.x,
            y: this.player.y,
            radius: 108,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.05,
            damage: Math.round(e.damage * 1.45),
            color: '#EF4444',
            bossId: this.bossDef.id,
            detonated: false,
            onHitDebuff: e.modifiers?.includes('congelante')
              ? 'slow'
              : e.modifiers?.includes('flamejante')
                ? 'burn'
                : undefined,
          });
        } else if (pattern === 1 && this.enemies.length < 36) {
          e.secondaryTimer = 6.2;
          this.spawnRing(e.x, e.y, 18, 130, e.accentColor, 0.45, 5);
          this.addFloatingText(e.x, e.y - e.radius - 14, 'INVOCAR LACAIOS!', e.accentColor, 1.05);
          for (let s = 0; s < 2; s++) {
            const ang = (Math.PI * 2 * s) / 2 + Math.random();
            this.spawnMonster(
              false,
              e.summonType ?? 'goblin',
              e.x + Math.cos(ang) * 70,
              e.y + Math.sin(ang) * 70
            );
          }
        } else {
          e.secondaryTimer = 3.8;
          e.chargeTimer = 0.44;
          e.chargeVx = dirX * e.speed * 2.6;
          e.chargeVy = dirY * e.speed * 2.6;
          return;
        }
      }
    }

    const hpRatio = e.hp / Math.max(1, e.maxHp);
    const perpX = -dirY * (e.flankSign ?? 1);
    const perpY = dirX * (e.flankSign ?? 1);

    // 1. Tactical Ranged Kiting + Strafing + Low-HP Retreat
    if (e.behavior === 'ranged' || e.tacticalRole === 'kiter') {
      const def = e.monsterType ? MONSTER_MAP[e.monsterType] : null;
      const range = def?.attackRange ?? 260;

      if (hpRatio < 0.25 && dist < range * 0.95) {
        // Low-HP tactical retreat while strafing
        e.x += (-dirX * 0.72 + perpX * 0.55) * e.speed * dt;
        e.y += (-dirY * 0.72 + perpY * 0.55) * e.speed * dt;
      } else if (dist > range * 0.86) {
        e.x += (dirX * 0.9 + perpX * 0.25) * e.speed * dt;
        e.y += (dirY * 0.9 + perpY * 0.25) * e.speed * dt;
      } else if (dist < range * 0.52) {
        // Kite away from approaching hero
        e.x += (-dirX * 0.65 + perpX * 0.52) * e.speed * dt;
        e.y += (-dirY * 0.65 + perpY * 0.52) * e.speed * dt;
      } else {
        // Lateral strafe at optimal firing range
        e.x += perpX * e.speed * 0.55 * dt;
        e.y += perpY * e.speed * 0.55 * dt;
      }

      e.actionTimer -= dt * frenzyCdMult;
      if (e.actionTimer <= 0 && dist <= range + 80) {
        e.actionTimer = def?.fireCooldown ?? 2.5;
        this.spawnProjectile({
          fromPlayer: false,
          x: e.x + dirX * (e.radius + 6),
          y: e.y + dirY * (e.radius + 6),
          vx: dirX * 275,
          vy: dirY * 275,
          radius: 7,
          damage: e.damage,
          isCrit: false,
          color: e.accentColor,
          glowColor: e.primaryColor,
          life: 1.9,
          pierce: 0,
          splashRadius: 0,
          homing: false,
          style: 'enemy_bolt',
        });
      }
      return;
    }

    // 2. Bruiser / Protector Enrage & Ally Escort Positioning
    if (e.tacticalRole === 'protector') {
      if (!e.enraged && hpRatio <= 0.4) {
        e.enraged = true;
        e.speed = Math.round(e.speed * 1.22);
        this.spawnRing(e.x, e.y, 12, 58, '#EF4444', 0.3, 3);
      }
      // Look for nearby ranged ally to body-block in front of
      let guardTarget: EnemyEntity | null = null;
      if (dist > 95 && dist < 340) {
        for (const ally of this.enemies) {
          if (ally.id !== e.id && ally.behavior === 'ranged') {
            const dAlly = Math.hypot(ally.x - e.x, ally.y - e.y);
            if (dAlly < 190) {
              guardTarget = ally;
              break;
            }
          }
        }
      }
      if (guardTarget) {
        const gx = guardTarget.x + dirX * 52;
        const gy = guardTarget.y + dirY * 52;
        const gdx = gx - e.x;
        const gdy = gy - e.y;
        const gd = Math.hypot(gdx, gdy) || 1;
        e.x += (gdx / gd) * e.speed * 0.92 * dt;
        e.y += (gdy / gd) * e.speed * 0.92 * dt;
        return;
      }
    }

    // 3. Fast Lunge / Swoop
    if (e.behavior === 'fast_lunge' || e.behavior === 'swoop') {
      e.actionTimer -= dt * frenzyCdMult;
      if (e.actionTimer <= 0 && dist < 245 && dist > 62) {
        e.actionTimer = e.behavior === 'fast_lunge' ? 2.6 : 3.0;
        e.chargeTimer = 0.34;
        e.chargeVx = dirX * e.speed * 2.18;
        e.chargeVy = dirY * e.speed * 2.18;
        return;
      }
    }

    // 4. Phase / Ambush Blink
    if (e.behavior === 'phase') {
      e.actionTimer -= dt * frenzyCdMult;
      if (e.actionTimer <= 0 && dist > 135 && dist < 360) {
        e.actionTimer = 3.4;
        this.spawnBurst(e.x, e.y, '#A855F7', 8);
        this.moveEntitySwept(e, e.x + dirX * 105 + perpX * 42, e.y + dirY * 105 + perpY * 42);
        this.spawnBurst(e.x, e.y, '#C084FC', 8);
        return;
      }
    }

    // 5. Flanking Encirclement Steering (avoids stacking in a single straight line)
    if (e.tacticalRole === 'flanker' && dist > 70 && dist < 285) {
      const steerX = dirX * 0.82 + perpX * 0.56;
      const steerY = dirY * 0.82 + perpY * 0.56;
      const slen = Math.hypot(steerX, steerY) || 1;
      e.x += (steerX / slen) * e.speed * dt;
      e.y += (steerY / slen) * e.speed * dt;
      return;
    }

    e.x += dirX * e.speed * dt;
    e.y += dirY * e.speed * dt;
  }

  /**
   * Dedicated 3-Phase Elemental AI for all 5 Dragon Egg Guardians:
   * - Ignar: Lava hazard pools + fire minions
   * - Glacius: Frost storm AoE + ice prison + heavy slow
   * - Noxar: Shadow vanish + shadow clones + ambush behind hero
   * - Sylvara: Entangling root zones + ancestral self-heal + forest minions
   * - Aetherion: Radiant beam cones + magic shield + solar supernova
   */
  private updateEggGuardianAI(
    g: EnemyEntity,
    dt: number,
    dist: number,
    dirX: number,
    dirY: number
  ): void {
    const eggId = g.eggGuardianId!;
    const def = DRAGON_EGG_MAP[eggId];
    const hpRatio = g.hp / Math.max(1, g.maxHp);
    const prevPhase: 1 | 2 | 3 = g.bossPhase ?? 1;
    const nextPhase: 1 | 2 | 3 = hpRatio <= 0.3 ? 3 : hpRatio <= 0.65 ? 2 : 1;

    if (nextPhase > prevPhase) {
      g.bossPhase = nextPhase;
      this.bossPhaseBannerTimerSec = 3.0;
      audioEngine.playBossPhaseShift();
      this.triggerShake(0.38, 10);
      this.spawnRing(g.x, g.y, 24, 240, def.glowColor, 0.6, 7);
      this.addFloatingText(
        g.x,
        g.y - g.radius - 22,
        nextPhase === 2 ? 'GUARDIÃO ENFURECIDO!' : 'DESPERTAR ANCESTRAL!',
        def.glowColor,
        1.25
      );
      // Aetherion refreshes magic shield on phase shifts
      if (eggId === 'aetherion') {
        const shieldAmt = Math.round(g.maxHp * 0.22);
        g.shieldHp = shieldAmt;
        g.shieldMaxHp = shieldAmt;
        this.addFloatingText(g.x, g.y - g.radius - 42, 'ÉGIDE SOLAR ATIVADA!', '#FDE047', 1.12);
      }
    }

    const phase = g.bossPhase ?? 1;
    const phaseSpeed = phase === 3 ? 1.28 : phase === 2 ? 1.14 : 1.0;
    const phaseCd = phase === 3 ? 0.72 : phase === 2 ? 0.85 : 1.0;

    // Handle Noxar vanish ambush teleport finish
    if (g.vanishTimer && g.vanishTimer > 0) {
      if (g.vanishTimer <= dt + 0.02) {
        const behindAngle = this.player.facingAngle + Math.PI;
        g.x = Math.max(120, Math.min(this.worldSize - 120, this.player.x + Math.cos(behindAngle) * 78));
        g.y = Math.max(120, Math.min(this.worldSize - 120, this.player.y + Math.sin(behindAngle) * 78));
        this.spawnRing(g.x, g.y, 16, 125, '#A855F7', 0.42, 6);
        this.addFloatingText(g.x, g.y - 36, 'EMBOSCADA SOMBRIA!', '#C084FC', 1.2);
        this.telegraphs.push({
          id: this.nextEntityId++,
          kind: 'circle',
          x: this.player.x,
          y: this.player.y,
          radius: 102,
          angle: 0,
          coneArc: Math.PI * 2,
          elapsed: 0,
          duration: 0.72,
          damage: Math.round(g.damage * 1.45),
          color: '#A855F7',
          bossId: this.bossDef.id,
          detonated: false,
        });
      }
      return;
    }

    if (g.chargeTimer > 0) {
      g.chargeTimer -= dt;
      this.moveEntitySwept(g, g.x + g.chargeVx * dt, g.y + g.chargeVy * dt);
      return;
    }

    const moveMult = (dist > 105 ? 1 : 0.45) * phaseSpeed;
    g.x += dirX * g.speed * moveMult * dt;
    g.y += dirY * g.speed * moveMult * dt;

    g.actionTimer -= dt / phaseCd;
    if (g.actionTimer > 0) return;

    const pattern = g.bossAttackIndex % 3;
    g.bossAttackIndex++;

    if (eggId === 'ignar') {
      // IGNAR GUARDIAN: Lava pools + fire minions + fiery burst
      if (pattern === 0) {
        g.actionTimer = 3.2;
        this.addFloatingText(g.x, g.y - g.radius - 16, 'RIOS DE LAVA!', '#F97316', 1.15);
        const pools = phase >= 2 ? 3 : 2;
        for (let i = 0; i < pools; i++) {
          const ang = (Math.PI * 2 * i) / pools + Math.random() * 0.5;
          const rad = i === 0 ? 0 : 120;
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: this.player.x + Math.cos(ang) * rad,
            y: this.player.y + Math.sin(ang) * rad,
            radius: 105,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.05 + i * 0.16,
            damage: Math.round(g.damage * 1.35),
            color: '#F97316',
            bossId: 'pyrox',
            detonated: false,
            onHitDebuff: 'burn',
          });
        }
      } else if (pattern === 1) {
        g.actionTimer = 4.0;
        this.addFloatingText(g.x, g.y - g.radius - 16, 'CONVOCAÇÃO ÍGNEA!', '#FB923C', 1.12);
        this.spawnRing(g.x, g.y, 20, 150, '#EF4444', 0.48, 5);
        if (this.enemies.length < 36) {
          for (let s = 0; s < 2; s++) {
            const a = (Math.PI * 2 * s) / 2 + Math.random();
            this.spawnMonster(false, s === 0 ? 'demon' : 'goblin', g.x + Math.cos(a) * 80, g.y + Math.sin(a) * 80);
          }
        }
      } else {
        g.actionTimer = 2.7;
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8 + g.facingAngle;
          this.spawnProjectile({
            fromPlayer: false,
            x: g.x + Math.cos(a) * g.radius,
            y: g.y + Math.sin(a) * g.radius,
            vx: Math.cos(a) * 290,
            vy: Math.sin(a) * 290,
            radius: 10,
            damage: g.damage,
            isCrit: false,
            color: '#F97316',
            glowColor: '#DC2626',
            life: 2.0,
            pierce: 0,
            splashRadius: 0,
            homing: false,
            style: 'boss_fire',
          });
        }
      }
    } else if (eggId === 'glacius') {
      // GLACIUS GUARDIAN: Frost Storm AoE + Ice Prison + Frost Lances (heavy slow)
      if (pattern === 0) {
        g.actionTimer = 3.2;
        this.addFloatingText(g.x, g.y - g.radius - 16, 'TEMPESTADE GLACIAL!', '#38BDF8', 1.15);
        this.telegraphs.push({
          id: this.nextEntityId++,
          kind: 'circle',
          x: this.player.x,
          y: this.player.y,
          radius: 145,
          angle: 0,
          coneArc: Math.PI * 2,
          elapsed: 0,
          duration: 1.05,
          damage: Math.round(g.damage * 1.4),
          color: '#38BDF8',
          bossId: 'kryon',
          detonated: false,
          onHitDebuff: 'slow',
        });
      } else if (pattern === 1) {
        g.actionTimer = 3.0;
        this.addFloatingText(g.x, g.y - g.radius - 16, 'PRISÃO DE GELO!', '#7DD3FC', 1.12);
        const bolts = phase >= 2 ? 12 : 8;
        for (let k = 0; k < bolts; k++) {
          const a = (Math.PI * 2 * k) / bolts;
          this.spawnProjectile({
            fromPlayer: false,
            x: g.x + Math.cos(a) * g.radius,
            y: g.y + Math.sin(a) * g.radius,
            vx: Math.cos(a) * 255,
            vy: Math.sin(a) * 255,
            radius: 9,
            damage: g.damage,
            isCrit: false,
            color: '#38BDF8',
            glowColor: '#0284C7',
            life: 2.2,
            pierce: 0,
            splashRadius: 0,
            homing: false,
            style: 'void_orb',
          });
        }
      } else {
        g.actionTimer = 2.8;
        this.telegraphs.push({
          id: this.nextEntityId++,
          kind: 'cone',
          x: g.x,
          y: g.y,
          radius: 260,
          angle: g.facingAngle,
          coneArc: 1.1,
          elapsed: 0,
          duration: 0.98,
          damage: Math.round(g.damage * 1.35),
          color: '#7DD3FC',
          bossId: 'kryon',
          detonated: false,
          onHitDebuff: 'slow',
        });
      }
    } else if (eggId === 'noxar') {
      // NOXAR GUARDIAN: Vanish + Shadow Clones + Ambush
      if (pattern === 0) {
        g.actionTimer = 3.6;
        g.vanishTimer = 1.45;
        this.spawnBurst(g.x, g.y, '#9333EA', 18);
        this.addFloatingText(g.x, g.y - g.radius - 16, 'VÉU DAS SOMBRAS!', '#C084FC', 1.18);
      } else if (pattern === 1) {
        g.actionTimer = 3.8;
        this.addFloatingText(g.x, g.y - g.radius - 16, 'CLONES SOMBRIOS!', '#A855F7', 1.14);
        const cloneCount = this.enemies.filter((x) => x.isClone).length;
        if (cloneCount < 2 && this.enemies.length < 36) {
          for (let c = 0; c < 2; c++) {
            const ang = g.facingAngle + (c === 0 ? 1.2 : -1.2);
            const clone = this.spawnMonster(
              false,
              'shadow_creature',
              g.x + Math.cos(ang) * 75,
              g.y + Math.sin(ang) * 75
            );
            clone.isClone = true;
            clone.name = 'Clone de Noxar';
            clone.hp = Math.max(45, Math.round(g.maxHp * 0.12));
            clone.maxHp = clone.hp;
            clone.primaryColor = '#6B21A8';
            clone.accentColor = '#C084FC';
            this.spawnBurst(clone.x, clone.y, '#A855F7', 10);
          }
        }
      } else {
        g.actionTimer = 2.6;
        g.chargeTimer = 0.45;
        g.chargeVx = dirX * g.speed * 2.9;
        g.chargeVy = dirY * g.speed * 2.9;
      }
    } else if (eggId === 'sylvara') {
      // SYLVARA GUARDIAN: Entangling Root Zones + Self-Heal + Plant Minions
      if (pattern === 0) {
        g.actionTimer = 3.2;
        this.addFloatingText(g.x, g.y - g.radius - 16, 'RAÍZES APRISIONADORAS!', '#34D399', 1.15);
        for (let r = 0; r < 2; r++) {
          const offset = r === 0 ? 0 : 95;
          const a = Math.random() * Math.PI * 2;
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: this.player.x + Math.cos(a) * offset,
            y: this.player.y + Math.sin(a) * offset,
            radius: 112,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.0,
            damage: Math.round(g.damage * 1.25),
            color: '#10B981',
            bossId: 'thornax',
            detonated: false,
            onHitDebuff: 'root',
          });
        }
      } else if (pattern === 1) {
        g.actionTimer = 4.2;
        const healAmt = Math.round(g.maxHp * 0.08);
        g.hp = Math.min(g.maxHp, g.hp + healAmt);
        this.spawnRing(g.x, g.y, 16, 155, '#4ADE80', 0.55, 6);
        this.addFloatingText(g.x, g.y - g.radius - 18, `REGENERAÇÃO +${healAmt} HP!`, '#4ADE80', 1.16);
      } else {
        g.actionTimer = 3.5;
        this.addFloatingText(g.x, g.y - g.radius - 16, 'ENXAME DA FLORESTA!', '#86EFAC', 1.12);
        if (this.enemies.length < 36) {
          for (let s = 0; s < 2; s++) {
            const a = (Math.PI * 2 * s) / 2 + Math.random();
            this.spawnMonster(false, 'giant_spider', g.x + Math.cos(a) * 85, g.y + Math.sin(a) * 85);
          }
        }
      }
    } else {
      // AETHERION GUARDIAN: Radiant Light Cones + Golden Magic Shield + Solar Nova
      if (pattern === 0) {
        g.actionTimer = 3.0;
        this.addFloatingText(g.x, g.y - g.radius - 16, 'RAIOS CELESTIAIS!', '#FDE047', 1.16);
        this.telegraphs.push({
          id: this.nextEntityId++,
          kind: 'cone',
          x: g.x,
          y: g.y,
          radius: 285,
          angle: g.facingAngle,
          coneArc: 0.95,
          elapsed: 0,
          duration: 0.96,
          damage: Math.round(g.damage * 1.48),
          color: '#FDE047',
          bossId: 'solaris',
          detonated: false,
        });
      } else if (pattern === 1) {
        g.actionTimer = 3.8;
        const shieldAmt = Math.round(g.maxHp * 0.18);
        g.shieldHp = Math.max(g.shieldHp ?? 0, shieldAmt);
        g.shieldMaxHp = Math.max(g.shieldMaxHp ?? shieldAmt, shieldAmt);
        this.spawnRing(g.x, g.y, 20, 145, '#FDE68A', 0.52, 6);
        this.addFloatingText(g.x, g.y - g.radius - 18, 'ESCUDO RADIANTE!', '#FEF08A', 1.15);
      } else {
        g.actionTimer = 3.1;
        this.telegraphs.push({
          id: this.nextEntityId++,
          kind: 'circle',
          x: g.x,
          y: g.y,
          radius: 185,
          angle: 0,
          coneArc: Math.PI * 2,
          elapsed: 0,
          duration: 1.05,
          damage: Math.round(g.damage * 1.5),
          color: '#F59E0B',
          bossId: 'solaris',
          detonated: false,
        });
      }
    }
  }

  private updateBossAI(
    boss: EnemyEntity,
    dt: number,
    dist: number,
    dirX: number,
    dirY: number
  ): void {
    // Dynamic 3-Phase Boss Mechanics (Phase 1: 100-65%, Phase 2: 65-30%, Phase 3: <=30%)
    const hpRatio = boss.hp / Math.max(1, boss.maxHp);
    const currentPhase: 1 | 2 | 3 = boss.bossPhase ?? 1;
    const nextPhase: 1 | 2 | 3 = hpRatio <= 0.3 ? 3 : hpRatio <= 0.65 ? 2 : 1;
    if (nextPhase > currentPhase) {
      boss.bossPhase = nextPhase;
      this.bossPhaseBannerTimerSec = 3.4;
      audioEngine.playBossPhaseShift();
      this.triggerShake(0.42, 11);
      this.spawnRing(boss.x, boss.y, 26, 285, boss.glowColor ?? '#EF4444', 0.65, 8);
      this.spawnBurst(boss.x, boss.y, boss.accentColor, 26);
      const label =
        nextPhase === 2 ? 'FASE II — FÚRIA ARCANA!' : 'FASE III — COLAPSO FINAL!';
      this.addFloatingText(boss.x, boss.y - boss.radius - 26, label, '#FDE047', 1.3);

      // Phase transition signature multi-telegraph attack
      const hazardCount = nextPhase === 3 ? 3 : 2;
      for (let h = 0; h < hazardCount; h++) {
        const ang = (Math.PI * 2 * h) / hazardCount + Math.random() * 0.5;
        const radDist = h === 0 ? 0 : 125;
        this.telegraphs.push({
          id: this.nextEntityId++,
          kind: 'circle',
          x: this.player.x + Math.cos(ang) * radDist,
          y: this.player.y + Math.sin(ang) * radDist,
          radius: nextPhase === 3 ? 115 : 102,
          angle: 0,
          coneArc: Math.PI * 2,
          elapsed: 0,
          duration: 1.05 + h * 0.18,
          damage: Math.round(boss.damage * (nextPhase === 3 ? 1.55 : 1.35)),
          color: boss.glowColor ?? '#EF4444',
          bossId: boss.bossId ?? 'drakor',
          detonated: false,
        });
      }
    }

    const phase: 1 | 2 | 3 = boss.bossPhase ?? 1;
    const isNightmareBoss = Boolean(
      this.campaignStageDef && this.campaignDifficulty === 'pesadelo'
    );
    const phaseSpeedMult = (phase === 3 ? 1.32 : phase === 2 ? 1.18 : 1.0) * (isNightmareBoss ? 1.08 : 1.0);
    const phaseCdMult = (phase === 3 ? 0.72 : phase === 2 ? 0.84 : 1.0) * (isNightmareBoss ? 0.84 : 1.0);

    if (boss.chargeTimer > 0) {
      boss.chargeTimer -= dt;
      this.moveEntitySwept(boss, boss.x + boss.chargeVx * dt, boss.y + boss.chargeVy * dt);
      if (Math.random() < 0.4) {
        this.particles.push({
          x: boss.x,
          y: boss.y,
          vx: (Math.random() - 0.5) * 60,
          vy: (Math.random() - 0.5) * 60,
          size: 7,
          color: boss.accentColor,
          life: 0.3,
          maxLife: 0.3,
        });
      }
      return;
    }

    if (boss.isTerritorialBoss) {
      const homeX = boss.patrolHomeX ?? boss.x;
      const homeY = boss.patrolHomeY ?? boss.y;
      const aggroR = boss.aggroRadius ?? 520;
      const patrolR = boss.patrolRadius ?? 280;
      const playerAirHigh = (this.companion?.mountAltitude ?? 0) >= 120;
      const distFromHome = Math.hypot(boss.x - homeX, boss.y - homeY);
      // Chegada pelo Zaap (centro do território) é área segura: o chefe
      // territorial não persegue quem acabou de teleportar, e larga a
      // perseguição se o jogador voltar para junto do obelisco.
      const zaapCenter = this.worldSize * 0.5;
      const playerAtZaap =
        Boolean(this.openWorldTile?.hasZaap) &&
        Math.hypot(this.player.x - zaapCenter, this.player.y - zaapCenter) <= 460;
      if (playerAtZaap && boss.isChasingPlayer) {
        boss.isChasingPlayer = false;
      }

      if (!boss.isChasingPlayer && !playerAirHigh && !playerAtZaap && dist <= aggroR) {
        boss.isChasingPlayer = true;
        this.pushWorldNotice(`${boss.name} (${boss.territorialBossTitle ?? 'Chefe Territorial'}) entrou em perseguição!`, 4.0);
        this.addFloatingText(boss.x, boss.y - boss.radius - 26, 'PERSEGUIÇÃO ATIVA!', boss.accentColor, 1.2);
      } else if (boss.isChasingPlayer && dist > aggroR * 1.65 && distFromHome > patrolR + aggroR) {
        boss.isChasingPlayer = false;
      }

      if (!boss.isChasingPlayer) {
        boss.territorialPatrolAngle = (boss.territorialPatrolAngle ?? 0) + dt * 0.62;
        const targetX = homeX + Math.cos(boss.territorialPatrolAngle) * patrolR * 0.85;
        const targetY = homeY + Math.sin(boss.territorialPatrolAngle * 0.78) * patrolR * 0.68;
        const pdx = targetX - boss.x;
        const pdy = targetY - boss.y;
        const pdist = Math.hypot(pdx, pdy) || 1;
        boss.facingAngle = Math.atan2(pdy, pdx);
        const patrolStep = Math.min(pdist, boss.speed * 0.7 * dt);
        boss.x += (pdx / pdist) * patrolStep;
        boss.y += (pdy / pdist) * patrolStep;
        return;
      }
    }

    const moveMult = (dist > 110 ? 1 : 0.45) * phaseSpeedMult;
    boss.x += dirX * boss.speed * moveMult * dt;
    boss.y += dirY * boss.speed * moveMult * dt;

    boss.actionTimer -= dt / phaseCdMult;
    if (boss.actionTimer <= 0) {
      const pattern = boss.bossAttackIndex % 3;
      boss.bossAttackIndex++;

      // Phase 2 & 3 bonus hazard ring alongside regular pattern
      if (phase >= 2 && pattern === 1) {
        this.telegraphs.push({
          id: this.nextEntityId++,
          kind: 'circle',
          x: this.player.x,
          y: this.player.y,
          radius: phase === 3 ? 120 : 96,
          angle: 0,
          coneArc: Math.PI * 2,
          elapsed: 0,
          duration: phase === 3 ? 0.92 : 1.08,
          damage: Math.round(boss.damage * 1.35),
          color: boss.glowColor ?? '#F59E0B',
          bossId: boss.bossId ?? 'drakor',
          detonated: false,
        });
      }

      if (boss.bossId === 'goblin_king') {
        if (pattern === 0) {
          boss.actionTimer = 3.0;
          this.addFloatingText(boss.x, boss.y - boss.radius - 16, 'BOMBAS DO TESOURO!', '#A3E635', 1.15);
          for (let h = 0; h < (phase >= 2 ? 3 : 2); h++) {
            const a = (Math.PI * 2 * h) / 3 + Math.random();
            this.telegraphs.push({
              id: this.nextEntityId++,
              kind: 'circle',
              x: this.player.x + Math.cos(a) * (h === 0 ? 0 : 105),
              y: this.player.y + Math.sin(a) * (h === 0 ? 0 : 105),
              radius: 95,
              angle: 0,
              coneArc: Math.PI * 2,
              elapsed: 0,
              duration: 1.0,
              damage: Math.round(boss.damage * 1.35),
              color: '#84CC16',
              bossId: 'goblin_king',
              detonated: false,
            });
          }
        } else if (pattern === 1) {
          boss.actionTimer = 3.8;
          this.addFloatingText(boss.x, boss.y - boss.radius - 16, 'CHAMAR GUARDA REAL!', '#FBBF24', 1.15);
          if (this.enemies.length < 34) {
            for (let s = 0; s < 3; s++) {
              const a = (Math.PI * 2 * s) / 3;
              this.spawnMonster(false, s === 0 ? 'orc' : 'goblin', boss.x + Math.cos(a) * 75, boss.y + Math.sin(a) * 75);
            }
          }
        } else {
          boss.actionTimer = 2.6;
          boss.chargeTimer = 0.5;
          boss.chargeVx = dirX * boss.speed * 3.15;
          boss.chargeVy = dirY * boss.speed * 3.15;
        }
      } else if (boss.bossId === 'infernal_guardian') {
        if (pattern === 0) {
          boss.actionTimer = 3.0;
          this.addFloatingText(boss.x, boss.y - boss.radius - 16, 'ERUPÇÃO INFERNAL!', '#FB923C', 1.15);
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'cone',
            x: boss.x,
            y: boss.y,
            radius: 270,
            angle: boss.facingAngle,
            coneArc: 1.1,
            elapsed: 0,
            duration: 1.0,
            damage: Math.round(boss.damage * 1.45),
            color: '#F97316',
            bossId: 'infernal_guardian',
            detonated: false,
            onHitDebuff: 'burn',
          });
        } else if (pattern === 1) {
          boss.actionTimer = 2.8;
          const bolts = phase >= 2 ? 12 : 9;
          for (let k = 0; k < bolts; k++) {
            const a = (Math.PI * 2 * k) / bolts + boss.facingAngle;
            this.spawnProjectile({
              fromPlayer: false,
              x: boss.x + Math.cos(a) * boss.radius,
              y: boss.y + Math.sin(a) * boss.radius,
              vx: Math.cos(a) * 295,
              vy: Math.sin(a) * 295,
              radius: 10,
              damage: boss.damage,
              isCrit: false,
              color: '#F97316',
              glowColor: '#DC2626',
              life: 2.2,
              pierce: 0,
              splashRadius: 0,
              homing: false,
              style: 'boss_fire',
            });
          }
        } else {
          boss.actionTimer = 3.2;
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: this.player.x,
            y: this.player.y,
            radius: 132,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.0,
            damage: Math.round(boss.damage * 1.42),
            color: '#EF4444',
            bossId: 'infernal_guardian',
            detonated: false,
            onHitDebuff: 'burn',
          });
        }
      } else if (boss.bossId === 'giant_king') {
        if (pattern === 0) {
          boss.actionTimer = 3.1;
          this.addFloatingText(boss.x, boss.y - boss.radius - 16, 'TERREMOTO GLACIAL!', '#7DD3FC', 1.15);
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: boss.x,
            y: boss.y,
            radius: 195,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.02,
            damage: Math.round(boss.damage * 1.48),
            color: '#38BDF8',
            bossId: 'giant_king',
            detonated: false,
            onHitDebuff: 'slow',
          });
        } else if (pattern === 1) {
          boss.actionTimer = 2.6;
          boss.chargeTimer = 0.56;
          boss.chargeVx = dirX * boss.speed * 3.1;
          boss.chargeVy = dirY * boss.speed * 3.1;
        } else {
          boss.actionTimer = 2.8;
          for (let k = -2; k <= 2; k++) {
            const a = boss.facingAngle + k * 0.24;
            this.spawnProjectile({
              fromPlayer: false,
              x: boss.x + Math.cos(a) * boss.radius,
              y: boss.y + Math.sin(a) * boss.radius,
              vx: Math.cos(a) * 280,
              vy: Math.sin(a) * 280,
              radius: 11,
              damage: boss.damage,
              isCrit: false,
              color: '#7DD3FC',
              glowColor: '#0284C7',
              life: 2.2,
              pierce: 0,
              splashRadius: 0,
              homing: false,
              style: 'void_orb',
            });
          }
        }
      } else if (boss.bossId === 'soul_lord') {
        if (pattern === 0) {
          boss.actionTimer = 3.0;
          this.addFloatingText(boss.x, boss.y - boss.radius - 16, 'COLHEITA DE ALMAS!', '#C084FC', 1.15);
          for (let h = 0; h < 2; h++) {
            const a = Math.random() * Math.PI * 2;
            this.telegraphs.push({
              id: this.nextEntityId++,
              kind: 'circle',
              x: this.player.x + Math.cos(a) * (h === 0 ? 0 : 110),
              y: this.player.y + Math.sin(a) * (h === 0 ? 0 : 110),
              radius: 116,
              angle: 0,
              coneArc: Math.PI * 2,
              elapsed: 0,
              duration: 1.0,
              damage: Math.round(boss.damage * 1.4),
              color: '#A855F7',
              bossId: 'soul_lord',
              detonated: false,
              onHitDebuff: 'slow',
            });
          }
        } else if (pattern === 1) {
          boss.actionTimer = 3.8;
          if (this.enemies.length < 34) {
            for (let s = 0; s < 3; s++) {
              const a = (Math.PI * 2 * s) / 3;
              this.spawnMonster(false, 'shadow_creature', boss.x + Math.cos(a) * 78, boss.y + Math.sin(a) * 78);
            }
          }
        } else {
          boss.actionTimer = 2.6;
          const bolts = 10;
          for (let k = 0; k < bolts; k++) {
            const a = (Math.PI * 2 * k) / bolts + this.elapsedSec;
            this.spawnProjectile({
              fromPlayer: false,
              x: boss.x + Math.cos(a) * boss.radius,
              y: boss.y + Math.sin(a) * boss.radius,
              vx: Math.cos(a) * 285,
              vy: Math.sin(a) * 285,
              radius: 10,
              damage: boss.damage,
              isCrit: false,
              color: '#C084FC',
              glowColor: '#6D28D9',
              life: 2.2,
              pierce: 0,
              splashRadius: 0,
              homing: false,
              style: 'void_orb',
            });
          }
        }
      } else if (boss.bossId === 'ancient_colossus') {
        if (pattern === 0) {
          boss.actionTimer = 3.1;
          this.addFloatingText(boss.x, boss.y - boss.radius - 16, 'RAÍZES DO COLOSSO!', '#34D399', 1.15);
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: this.player.x,
            y: this.player.y,
            radius: 135,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.0,
            damage: Math.round(boss.damage * 1.4),
            color: '#10B981',
            bossId: 'ancient_colossus',
            detonated: false,
            onHitDebuff: 'root',
          });
        } else if (pattern === 1) {
          boss.actionTimer = 4.0;
          const healAmt = Math.round(boss.maxHp * 0.05);
          boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
          this.spawnRing(boss.x, boss.y, 18, 175, '#4ADE80', 0.55, 6);
          this.addFloatingText(boss.x, boss.y - boss.radius - 16, `+${healAmt} SEIVA`, '#4ADE80', 1.1);
        } else {
          boss.actionTimer = 2.9;
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: boss.x,
            y: boss.y,
            radius: 190,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.05,
            damage: Math.round(boss.damage * 1.45),
            color: '#34D399',
            bossId: 'ancient_colossus',
            detonated: false,
          });
        }
      } else if (boss.bossId === 'fallen_angel') {
        if (pattern === 0) {
          boss.actionTimer = 2.9;
          this.addFloatingText(boss.x, boss.y - boss.radius - 16, 'JULGAMENTO CAÍDO!', '#FDE047', 1.16);
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'cone',
            x: boss.x,
            y: boss.y,
            radius: 295,
            angle: boss.facingAngle,
            coneArc: 1.0,
            elapsed: 0,
            duration: 0.96,
            damage: Math.round(boss.damage * 1.45),
            color: '#FDE047',
            bossId: 'fallen_angel',
            detonated: false,
          });
        } else if (pattern === 1) {
          boss.actionTimer = 3.8;
          const shieldAmt = Math.round(boss.maxHp * 0.16);
          boss.shieldHp = Math.max(boss.shieldHp ?? 0, shieldAmt);
          boss.shieldMaxHp = Math.max(boss.shieldMaxHp ?? shieldAmt, shieldAmt);
          this.spawnRing(boss.x, boss.y, 20, 150, '#FEF08A', 0.5, 6);
        } else {
          boss.actionTimer = 2.7;
          const bolts = 12;
          for (let k = 0; k < bolts; k++) {
            const a = (Math.PI * 2 * k) / bolts + boss.facingAngle;
            this.spawnProjectile({
              fromPlayer: false,
              x: boss.x + Math.cos(a) * boss.radius,
              y: boss.y + Math.sin(a) * boss.radius,
              vx: Math.cos(a) * 310,
              vy: Math.sin(a) * 310,
              radius: 9,
              damage: boss.damage,
              isCrit: false,
              color: '#FDE68A',
              glowColor: '#F59E0B',
              life: 2.2,
              pierce: 0,
              splashRadius: 0,
              homing: false,
              style: 'boss_fire',
            });
          }
        }
      } else if (boss.bossId === 'azrak') {
        if (pattern === 0) {
          boss.actionTimer = 2.8;
          this.addFloatingText(boss.x, boss.y - boss.radius - 20, 'COLAPSO DO ABISMO!', '#F43F5E', 1.25);
          for (let h = 0; h < (phase === 3 ? 4 : 3); h++) {
            const a = (Math.PI * 2 * h) / 3 + this.elapsedSec * 0.5;
            this.telegraphs.push({
              id: this.nextEntityId++,
              kind: 'circle',
              x: this.player.x + Math.cos(a) * (h === 0 ? 0 : 128),
              y: this.player.y + Math.sin(a) * (h === 0 ? 0 : 128),
              radius: 120,
              angle: 0,
              coneArc: Math.PI * 2,
              elapsed: 0,
              duration: 0.98,
              damage: Math.round(boss.damage * 1.48),
              color: '#F43F5E',
              bossId: 'azrak',
              detonated: false,
              onHitDebuff: phase >= 2 ? 'burn' : 'slow',
            });
          }
        } else if (pattern === 1) {
          boss.actionTimer = 3.5;
          if (this.enemies.length < 34) {
            for (let s = 0; s < 3; s++) {
              const a = (Math.PI * 2 * s) / 3;
              this.spawnMonster(false, s === 0 ? 'demon' : 'shadow_creature', boss.x + Math.cos(a) * 85, boss.y + Math.sin(a) * 85);
            }
          }
          const bolts = phase === 3 ? 14 : 10;
          for (let k = 0; k < bolts; k++) {
            const a = (Math.PI * 2 * k) / bolts + boss.facingAngle;
            this.spawnProjectile({
              fromPlayer: false,
              x: boss.x + Math.cos(a) * boss.radius,
              y: boss.y + Math.sin(a) * boss.radius,
              vx: Math.cos(a) * 320,
              vy: Math.sin(a) * 320,
              radius: 10,
              damage: boss.damage,
              isCrit: false,
              color: '#F43F5E',
              glowColor: '#9333EA',
              life: 2.3,
              pierce: 0,
              splashRadius: 0,
              homing: false,
              style: 'void_orb',
            });
          }
        } else {
          boss.actionTimer = 2.5;
          boss.chargeTimer = 0.55;
          boss.chargeVx = dirX * boss.speed * 3.3;
          boss.chargeVy = dirY * boss.speed * 3.3;
        }
      } else if (boss.bossId === 'drakor' || boss.bossId === 'pyrox' || boss.bossId === 'solaris') {
        const bId = boss.bossId;
        const boltColor = bId === 'solaris' ? '#FDE68A' : '#F97316';
        const glowColor = bId === 'solaris' ? '#F59E0B' : '#DC2626';
        if (pattern === 0) {
          boss.actionTimer = 3.2;
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'cone',
            x: boss.x,
            y: boss.y,
            radius: 265,
            angle: boss.facingAngle,
            coneArc: 1.05,
            elapsed: 0,
            duration: 1.05,
            damage: Math.round(boss.damage * 1.4),
            color: bId === 'solaris' ? '#F59E0B' : '#EF4444',
            bossId: bId,
            detonated: false,
          });
        } else if (pattern === 1) {
          boss.actionTimer = 2.8;
          const bolts = 10;
          for (let k = 0; k < bolts; k++) {
            const a = (Math.PI * 2 * k) / bolts + boss.facingAngle;
            this.spawnProjectile({
              fromPlayer: false,
              x: boss.x + Math.cos(a) * boss.radius,
              y: boss.y + Math.sin(a) * boss.radius,
              vx: Math.cos(a) * 290,
              vy: Math.sin(a) * 290,
              radius: 10,
              damage: boss.damage,
              isCrit: false,
              color: boltColor,
              glowColor,
              life: 2.2,
              pierce: 0,
              splashRadius: 0,
              homing: false,
              style: 'boss_fire',
            });
          }
          this.spawnRing(boss.x, boss.y, 40, 160, boltColor, 0.35, 5);
        } else {
          boss.actionTimer = 2.6;
          boss.chargeTimer = 0.52;
          boss.chargeVx = dirX * boss.speed * 3.1;
          boss.chargeVy = dirY * boss.speed * 3.1;
        }
      } else if (boss.bossId === 'malgrath' || boss.bossId === 'umbrax') {
        if (pattern === 0) {
          boss.actionTimer = 3.0;
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: this.player.x,
            y: this.player.y,
            radius: 118,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.1,
            damage: Math.round(boss.damage * 1.35),
            color: '#A855F7',
            bossId: 'malgrath',
            detonated: false,
          });
        } else if (pattern === 1) {
          boss.actionTimer = 3.6;
          this.spawnRing(boss.x, boss.y, 20, 140, '#9333EA', 0.45, 5);
          if (this.enemies.length < 36) {
            for (let s = 0; s < 3; s++) {
              const a = (Math.PI * 2 * s) / 3;
              this.spawnMonster(
                false,
                'skeleton',
                boss.x + Math.cos(a) * 76,
                boss.y + Math.sin(a) * 76
              );
            }
          }
        } else {
          boss.actionTimer = 2.5;
          for (let k = -2; k <= 2; k++) {
            const a = boss.facingAngle + k * 0.22;
            this.spawnProjectile({
              fromPlayer: false,
              x: boss.x + Math.cos(a) * boss.radius,
              y: boss.y + Math.sin(a) * boss.radius,
              vx: Math.cos(a) * 305,
              vy: Math.sin(a) * 305,
              radius: 9,
              damage: boss.damage,
              isCrit: false,
              color: '#C084FC',
              glowColor: '#6D28D9',
              life: 2.1,
              pierce: 0,
              splashRadius: 0,
              homing: false,
              style: 'void_orb',
            });
          }
        }
      } else {
        if (pattern === 0) {
          boss.actionTimer = 3.1;
          this.telegraphs.push({
            id: this.nextEntityId++,
            kind: 'circle',
            x: boss.x,
            y: boss.y,
            radius: 175,
            angle: 0,
            coneArc: Math.PI * 2,
            elapsed: 0,
            duration: 1.0,
            damage: Math.round(boss.damage * 1.45),
            color: '#38BDF8',
            bossId: 'vorax',
            detonated: false,
          });
        } else if (pattern === 1) {
          boss.actionTimer = 2.4;
          boss.chargeTimer = 0.58;
          boss.chargeVx = dirX * boss.speed * 3.25;
          boss.chargeVy = dirY * boss.speed * 3.25;
        } else {
          boss.actionTimer = 2.7;
          const count = 12;
          for (let k = 0; k < count; k++) {
            const a = (Math.PI * 2 * k) / count + this.elapsedSec;
            this.spawnProjectile({
              fromPlayer: false,
              x: boss.x + Math.cos(a) * boss.radius,
              y: boss.y + Math.sin(a) * boss.radius,
              vx: Math.cos(a) * 265,
              vy: Math.sin(a) * 265,
              radius: 9,
              damage: boss.damage,
              isCrit: false,
              color: '#38BDF8',
              glowColor: '#6D28D9',
              life: 2.3,
              pierce: 0,
              splashRadius: 0,
              homing: false,
              style: 'void_orb',
            });
          }
        }
      }
    }
  }

  private updateTelegraphs(dt: number): void {
    const p = this.player;
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.elapsed += dt;
      if (t.elapsed >= t.duration && !t.detonated) {
        t.detonated = true;
        this.triggerShake(0.22, 8);
        this.spawnRing(t.x, t.y, 16, t.radius, t.color, 0.36, 6);
        this.spawnBurst(t.x, t.y, t.color, 18);

        const dx = p.x - t.x;
        const dy = p.y - t.y;
        const dist = Math.hypot(dx, dy);

        let hit = false;
        if (t.kind === 'circle') {
          if (dist <= t.radius + p.radius * 0.6) {
            hit = true;
          }
        } else if (t.kind === 'cone') {
          const angle = Math.atan2(dy, dx);
          const diff = Math.abs(this.normalizeAngle(angle - t.angle));
          if (dist <= t.radius + p.radius * 0.45 && diff <= t.coneArc * 0.51) {
            hit = true;
          }
        }

        if (hit) {
          this.damagePlayer(t.damage);
          if (t.onHitDebuff === 'slow') {
            this.playerSlowTimer = Math.max(this.playerSlowTimer, 2.6);
            this.addFloatingText(p.x, p.y - 44, 'CONGELADO!', '#38BDF8', 0.96);
          } else if (t.onHitDebuff === 'root') {
            this.playerSlowTimer = Math.max(this.playerSlowTimer, 3.0);
            this.addFloatingText(p.x, p.y - 44, 'ENRAIZADO!', '#34D399', 0.96);
          } else if (t.onHitDebuff === 'burn') {
            this.playerBurnTimer = Math.max(this.playerBurnTimer, 3.2);
          } else if (t.onHitDebuff === 'poison') {
            this.playerPoisonTimer = Math.max(this.playerPoisonTimer, 3.6);
          }
        }
        this.telegraphs.splice(i, 1);
      }
    }
  }

  private spawnProjectile(data: Omit<ProjectileEntity, 'id' | 'hitEnemyIds'>): void {
    this.projectiles.push({
      ...data,
      source: data.source ?? (data.fromPlayer ? this.activeDamageSource : 'other'),
      id: this.nextEntityId++,
      hitEnemyIds: new Set<number>(),
    });
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= dt;
      if (proj.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (proj.fromPlayer && proj.homing) {
        const target = this.findNearestEnemy(proj.x, proj.y, 260, proj.hitEnemyIds, (e) =>
          canDamageEnemy(proj.source ?? 'hero', e)
        );
        if (target) {
          const speed = Math.hypot(proj.vx, proj.vy) || 400;
          const desiredAngle = Math.atan2(target.y - proj.y, target.x - proj.x);
          const currentAngle = Math.atan2(proj.vy, proj.vx);
          const diff = this.normalizeAngle(desiredAngle - currentAngle);
          const nextAngle = currentAngle + Math.max(-5 * dt, Math.min(5 * dt, diff));
          proj.vx = Math.cos(nextAngle) * speed;
          proj.vy = Math.sin(nextAngle) * speed;
        }
      }

      const prevX = proj.x;
      const prevY = proj.y;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      let blocked =
        proj.x < 10 ||
        proj.y < 10 ||
        proj.x > this.worldSize - 10 ||
        proj.y > this.worldSize - 10;

      if (!blocked) {
        for (const obs of this.obstacles) {
          const hitObsR = obs.radius + proj.radius * 0.6;
          if (this.distPointToSegmentSq(obs.x, obs.y, prevX, prevY, proj.x, proj.y) < hitObsR * hitObsR) {
            blocked = true;
            this.spawnBurst(proj.x, proj.y, proj.color, 5);
            break;
          }
        }
      }
      if (blocked) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (proj.fromPlayer) {
        let destroyed = false;
        if (this.campaignStageDef) {
          for (const obj of this.campaignStageObjects) {
            if (obj.kind !== 'portal' || obj.collected) continue;
            const portalKey = -obj.id;
            if (proj.hitEnemyIds.has(portalKey)) continue;
            const hitPortalR = obj.radius + proj.radius;
            if (this.distPointToSegmentSq(obj.x, obj.y, prevX, prevY, proj.x, proj.y) <= hitPortalR * hitPortalR) {
              proj.hitEnemyIds.add(portalKey);
              this.damageCampaignPortalsAt(obj.x, obj.y, obj.radius + 4, proj.damage);
              if (proj.pierce > 0) {
                proj.pierce--;
              } else {
                destroyed = true;
                break;
              }
            }
          }
        }
        const projSource: DamageSource =
          proj.source === 'mounted' && !this.isTogetherMounted()
            ? 'dragon'
            : (proj.source ?? 'hero');
        for (const enemy of this.fillEnemySnapshot(this.enemySnapOuter)) {
          if (destroyed) break;
          if (proj.hitEnemyIds.has(enemy.id)) continue;
          // Atravessa quem ele não pode matar, sem gastar o projétil.
          if (!canDamageEnemy(projSource, enemy)) continue;
          const hitEnemyR = enemy.radius + proj.radius;
          if (this.distPointToSegmentSq(enemy.x, enemy.y, prevX, prevY, proj.x, proj.y) <= hitEnemyR * hitEnemyR) {
            proj.hitEnemyIds.add(enemy.id);
            const kbAngle = Math.atan2(proj.vy, proj.vx);
            this.damageEnemy(
              enemy,
              proj.damage,
              proj.isCrit,
              Math.cos(kbAngle) * 70,
              Math.sin(kbAngle) * 70,
              projSource === 'hero' || projSource === 'mounted',
              projSource
            );

            if (proj.splashRadius > 0) {
              this.spawnRing(proj.x, proj.y, 12, proj.splashRadius, proj.color, 0.25, 3);
              for (const other of this.fillEnemySnapshot(this.enemySnapInner)) {
                if (other.id === enemy.id) continue;
                if (Math.hypot(other.x - proj.x, other.y - proj.y) <= proj.splashRadius) {
                  this.damageEnemy(other, Math.round(proj.damage * 0.6), false, 0, 0, false, projSource);
                }
              }
            }

            if (proj.pierce > 0) {
              proj.pierce--;
            } else {
              destroyed = true;
              break;
            }
          }
        }
        if (destroyed) {
          this.projectiles.splice(i, 1);
        }
      } else {
        const hitPlayerR = p.radius + proj.radius;
        if (this.distPointToSegmentSq(p.x, p.y, prevX, prevY, proj.x, proj.y) <= hitPlayerR * hitPlayerR) {
          this.damagePlayer(proj.damage);
          this.spawnBurst(proj.x, proj.y, proj.color, 6);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private getHealPotencyMultiplier(): number {
    return this.dragonSynergyDef?.dragonId === 'sylvara'
      ? 1 + this.dragonSynergyDef.passiveAura.heroBuffPct
      : 1;
  }

  private triggerNoxSiphon(): void {
    const p = this.player;
    const healAmt = Math.max(
      3,
      Math.round(p.maxHp * 0.04 * this.getHealPotencyMultiplier())
    );
    p.hp = Math.min(p.maxHp, p.hp + healAmt);
    this.noxMoveBuffTimer = 3.0;
    this.addFloatingText(p.x, p.y - 26, `+${healAmt} SIFÃO · +12% VEL`, '#D8B4FE', 0.94);
  }

  private triggerElementalReaction(
    enemy: EnemyEntity,
    baseHitDamage: number,
    isCrit: boolean
  ): void {
    const dSyn = this.dragonSynergyDef;
    if (!dSyn || this.reactionActiveLock || (enemy.reactionCooldownTimer ?? 0) > 0) return;

    const p = this.player;
    const rx = dSyn.reaction;
    const vulnMult = enemy.elementalVulnTimer && enemy.elementalVulnTimer > 0 ? 1.1 : 1;
    const bonusMult = rx.bonusMultiplier * vulnMult;

    let triggered = false;
    this.reactionActiveLock = true;
    try {
      if (rx.id === 'ignis_detonation' && isCrit && enemy.burnTimer > 0) {
        triggered = true;
        enemy.reactionCooldownTimer = 2.6;
        // 140% do dano base como dano de fogo em área (110px)
        const boomDmg = Math.max(6, Math.round(p.damage * bonusMult));
        this.spawnRing(enemy.x, enemy.y, 12, 110, '#F97316', 0.34, 5);
        this.spawnBurst(enemy.x, enemy.y, '#FACC15', 14);
        this.addFloatingText(enemy.x, enemy.y - enemy.radius - 22, 'DETONAÇÃO ÍGNEA!', '#FB923C', 1.0);
        for (const other of this.fillEnemySnapshot(this.enemySnapInner)) {
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 110 + other.radius) {
            this.damageEnemy(other, boomDmg, false, 0, 0, false);
          }
        }
      } else if (rx.id === 'glacies_shatter' && enemy.slowTimer > 0 && (isCrit || baseHitDamage >= p.damage * 1.4)) {
        triggered = true;
        enemy.reactionCooldownTimer = 2.4;
        // Consome o gelo para causar +35% de dano bônus e reduzir velocidade de ataque do alvo em 25%
        enemy.slowTimer = 0;
        enemy.attackSlowTimer = 3.5;
        const shatterDmg = Math.max(5, Math.round(baseHitDamage * (rx.bonusMultiplier - 1) * vulnMult));
        this.spawnRing(enemy.x, enemy.y, 10, 96, '#38BDF8', 0.3, 4);
        this.spawnBurst(enemy.x, enemy.y, '#E0F2FE', 12);
        this.addFloatingText(enemy.x, enemy.y - enemy.radius - 22, 'ESTILHAÇO GÉLIDO!', '#7DD3FC', 1.0);
        this.damageEnemy(enemy, shatterDmg, true, 0, 0, false);
      } else if (rx.id === 'nox_drain' && (isCrit || p.stealthTimer > 0 || enemy.noxMarked)) {
        triggered = true;
        enemy.reactionCooldownTimer = 2.5;
        enemy.noxMarked = true;
        this.spawnBurst(enemy.x, enemy.y, '#A855F7', 10);
        this.triggerNoxSiphon();
      } else if (
        rx.id === 'sylva_venom_bloom' &&
        (enemy.poisonStacks ?? 0) >= 3 &&
        (enemy.modifiers?.includes('blindado') ||
          enemy.enemyCategory !== 'comum' ||
          enemy.kind === 'boss' ||
          (enemy.shieldHp ?? 0) > 0)
      ) {
        triggered = true;
        enemy.reactionCooldownTimer = 2.8;
        enemy.poisonStacks = 0;
        // Detona acúmulos ignorando 50% da armadura e gera cura contínua no solo por 4s
        const bloomDmg = Math.max(8, Math.round(p.damage * bonusMult));
        this.sylvaGroundHealTimer = 4.0;
        this.sylvaGroundHealAccum = 0.75;
        this.spawnRing(enemy.x, enemy.y, 14, 115, '#10B981', 0.4, 5);
        this.addFloatingText(enemy.x, enemy.y - enemy.radius - 22, 'ESPOROS CORROSIVOS!', '#4ADE80', 1.0);
        const armorPenFactor = enemy.modifiers?.includes('blindado') ? 1.18 : 1.0;
        this.damageEnemy(enemy, Math.round(bloomDmg * armorPenFactor), true, 0, 0, false);
      }
      if (triggered && enemy.hp <= 0) return;
    } finally {
      this.reactionActiveLock = false;
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    isCrit: boolean,
    knockX: number,
    knockY: number,
    isHeroDirectHit = false,
    source: DamageSource = 'other'
  ): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    // Divisão do dono (2026-12-31): desmontado, cada um mata os seus.
    // Herói dano zero no monstro só do dragão; dragão autônomo dano zero
    // no monstro do herói. Montado juntos ('mounted') pode os dois.
    if (source === 'other') source = this.activeDamageSource;
    if (!canDamageEnemy(source, enemy)) {
      if ((enemy.divisionHintTimer ?? 0) <= 0 && (source === 'hero' || source === 'dragon')) {
        enemy.divisionHintTimer = 1.6;
        this.addFloatingText(
          enemy.x,
          enemy.y - enemy.radius - 14,
          isDragonOnlyEnemy(enemy) ? 'SÓ O DRAGÃO!' : 'SÓ O HERÓI!',
          isDragonOnlyEnemy(enemy) ? '#C084FC' : '#7DD3FC',
          1.0
        );
      }
      return;
    }
    enemy.lastDamageSource = source;
    this.activeDamageSource = source;
    const idx = this.enemies.findIndex((item) => item.id === enemy.id);
    if (idx === -1) return;

    // Noxar Guardian vanished state & Boss cinematic entrance are untargetable
    if ((enemy.vanishTimer && enemy.vanishTimer > 0) || (enemy.bossEntranceTimer && enemy.bossEntranceTimer > 0)) return;

    // Sombrio Modifier tactical shadow-step dodge
    if (
      enemy.modifiers?.includes('sombrio') &&
      (enemy.dodgeCooldown ?? 0) <= 0 &&
      Math.random() < 0.16
    ) {
      enemy.dodgeCooldown = 2.8;
      const sideAngle = enemy.facingAngle + (Math.random() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5);
      enemy.x = Math.max(80, Math.min(this.worldSize - 80, enemy.x + Math.cos(sideAngle) * 58));
      enemy.y = Math.max(80, Math.min(this.worldSize - 80, enemy.y + Math.sin(sideAngle) * 58));
      this.resolveWorldAndObstacleCollision(enemy);
      this.spawnBurst(enemy.x, enemy.y, '#A855F7', 8);
      this.addFloatingText(enemy.x, enemy.y - enemy.radius - 10, 'ESQUIVOU!', '#C084FC', 0.92);
      return;
    }

    const bal = this.heroBalanceDef.balance;
    let finalAmount = amount;

    // Hero tactical role: Boss / Guardian / Mini-boss multiplier + Dragon boss bonus
    if (
      isHeroDirectHit &&
      (enemy.kind === 'boss' || enemy.isEggGuardian || enemy.enemyCategory === 'mini_chefe')
    ) {
      const dragonBossPct = this.dragonSynergyDef?.multipliers.bossDamageBonusPct ?? 0;
      finalAmount = Math.max(
        1,
        Math.round(finalAmount * bal.bossDamageMultiplier * (1 + dragonBossPct))
      );
    }

    // Morvan Ressonância Arcana: elemental vulnerability +10% for 4s
    if (enemy.elementalVulnTimer && enemy.elementalVulnTimer > 0 && (!isHeroDirectHit || this.weaponEnchantment)) {
      finalAmount = Math.max(1, Math.round(finalAmount * 1.1));
    }
    if (isHeroDirectHit && this.hero.id === 'morvan') {
      enemy.elementalVulnTimer = 4.0;
    }

    // Ryker & Hero Crit Mechanics: 2-charge Dash cooldown reduction + Ryker Cadência Letal stacks
    if (isCrit && isHeroDirectHit) {
      if (bal.dashCooldownReductionSec > 0 && this.dodgeCharges < this.dodgeMaxCharges) {
        this.dodgeCooldown = Math.max(0, +(this.dodgeCooldown - bal.dashCooldownReductionSec).toFixed(3));
        if (this.dodgeCooldown <= 0) {
          this.dodgeCharges = Math.min(this.dodgeMaxCharges, this.dodgeCharges + 1);
          this.dodgeCooldown =
            this.dodgeCharges < this.dodgeMaxCharges ? this.dodgeMaxCooldown : 0;
        }
      }
      if (this.hero.id === 'ryker') {
        this.rykerTempoStacks = Math.min(4, this.rykerTempoStacks + 1);
        this.rykerTempoTimer = 5.0;
      }
    }

    // Blindado Modifier armor reduction (32%), mitigated by hero shieldBreakMultiplier
    if (enemy.modifiers?.includes('blindado')) {
      const baseArmor = ELITE_MODIFIER_META.blindado.armorBonus ?? 0.32;
      const effectiveBreak = isHeroDirectHit ? Math.max(0.85, bal.shieldBreakMultiplier) : 1;
      const effectiveArmor = Math.max(0.05, Math.min(0.45, baseArmor / effectiveBreak));
      finalAmount = Math.max(1, Math.round(finalAmount * (1 - effectiveArmor)));
      if (isHeroDirectHit && bal.shieldBreakMultiplier >= 1.5) {
        enemy.slowTimer = Math.max(enemy.slowTimer, Math.min(4.5, 1.15 * bal.crowdControlPower));
      }
    }

    // Elemental Weapon Enchantment proc on direct hero weapon attacks
    if (isHeroDirectHit && this.weaponEnchantment) {
      const ench = this.weaponEnchantment;
      const elemMult = ench.element === 'fogo' ? 0.65 : ench.element === 'natureza' || ench.element === 'vampirico' ? 0.42 : 0.52;
      const elemBonus = Math.max(
        2,
        Math.round(finalAmount * ench.bonusPct * elemMult * (1 + this.loadoutElementalDamagePct))
      );
      finalAmount += elemBonus;
      const elemColor = ENCHANTMENT_COLORS[ench.element] ?? '#FBBF24';
      this.spawnBurst(enemy.x, enemy.y, elemColor, 4);
      if (ench.element === 'gelo') {
        enemy.slowTimer = Math.max(enemy.slowTimer, Math.min(6.0, 1.8 * bal.crowdControlPower));
      } else if (ench.element === 'natureza' || ench.element === 'vampirico') {
        const leach = Math.max(1, Math.min(5, Math.round(elemBonus * 0.35)));
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + leach);
      }
    }

    // Aetherion Guardian / Magic Shield absorption with shieldBreakMultiplier
    if (enemy.shieldHp && enemy.shieldHp > 0) {
      const shieldMult = isHeroDirectHit ? Math.max(0.75, bal.shieldBreakMultiplier) : 1;
      const shieldDamage = Math.max(1, Math.round(finalAmount * shieldMult));
      const absorbed = Math.min(enemy.shieldHp, shieldDamage);
      enemy.shieldHp -= absorbed;
      const overflowRatio = Math.max(0, (shieldDamage - absorbed) / Math.max(1, shieldDamage));
      finalAmount = Math.round(finalAmount * overflowRatio);
      this.spawnRing(enemy.x, enemy.y, enemy.radius * 0.9, enemy.radius * 1.4, '#FDE047', 0.2, 3);
      if (enemy.shieldHp <= 0) {
        this.addFloatingText(enemy.x, enemy.y - enemy.radius - 18, 'ESCUDO QUEBRADO!', '#FEF08A', 1.15);
        if (isHeroDirectHit && bal.shieldBreakMultiplier >= 1.35) {
          enemy.slowTimer = Math.max(enemy.slowTimer, Math.min(5.0, 1.6 * bal.crowdControlPower));
          if (this.hero.id === 'theron' && this.synergyResolution.isFavoredElement) {
            const healAmt = Math.max(6, Math.round(this.player.maxHp * 0.06));
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
            this.spawnRing(this.player.x, this.player.y, 18, 165, '#4ADE80', 0.4, 5);
            this.addFloatingText(this.player.x, this.player.y - 34, `+${healAmt} QUEBRA-SELO!`, '#4ADE80', 1.05);
          }
        }
      }
      if (finalAmount <= 0) {
        enemy.hitFlashTimer = 0.08;
        this.addFloatingText(enemy.x, enemy.y - enemy.radius - 6, `ABSORVIDO`, '#FDE68A', 0.85);
        return;
      }
    }

    enemy.hp -= finalAmount;
    enemy.hitFlashTimer = isCrit ? 0.13 : 0.105;
    this.damageDealt += finalAmount;
    if (isCrit) {
      this.critHits++;
    }

    // Increment Action-RPG Combo & charge Ultimate
    this.comboCount++;
    this.comboTimer = this.comboMaxTimer;
    this.ultimateCharge = Math.min(100, this.ultimateCharge + (isCrit ? 2.4 : 1.4));

    const kbMult =
      enemy.kind === 'boss' || enemy.isEggGuardian || enemy.enemyCategory === 'mini_chefe'
        ? 0.12
        : 1;
    enemy.x += knockX * 0.16 * kbMult;
    enemy.y += knockY * 0.16 * kbMult;
    if (knockX !== 0 || knockY !== 0) {
      this.resolveWorldAndObstacleCollision(enemy);
    }

    audioEngine.playHit(isCrit);
    if (isCrit && isHeroDirectHit) {
      this.triggerShake(0.11, 5.8);
    } else if (isHeroDirectHit && (enemy.kind === 'boss' || finalAmount >= this.player.damage * 1.45)) {
      this.triggerShake(0.08, 3.0);
    }
    if (this.settings.showDamageNumbers) {
      const isHeavyCrit = isCrit && finalAmount >= this.player.damage * 1.85;
      this.addFloatingText(
        enemy.x + (Math.random() - 0.5) * 20,
        enemy.y - enemy.radius - (isCrit ? 12 : 6),
        isCrit ? `${finalAmount}!` : `${finalAmount}`,
        isHeavyCrit ? '#FF5E5B' : isCrit ? '#FDE047' : '#FFFFFF',
        isHeavyCrit ? 1.56 : isCrit ? 1.38 : 1.0
      );
    }

    this.spawnBurst(enemy.x, enemy.y, enemy.accentColor, isCrit ? 8 : 4);

    // Theron (Épico) Passive — Esmagamento Rúnico: every 3rd direct hit stuns 1.15s + AoE shockwave
    if (isHeroDirectHit && this.hero.id === 'theron' && !this.theronShockwaveLock) {
      this.theronHitCounter++;
      if (this.theronHitCounter >= 3) {
        this.theronHitCounter = 0;
        if (enemy.hp > 0) {
          enemy.stunTimer = Math.max(enemy.stunTimer ?? 0, 1.15);
        }
        this.spawnRing(enemy.x, enemy.y, 16, 130, '#A855F7', 0.42, 6);
        this.spawnRing(enemy.x, enemy.y, 12, 95, '#FBBF24', 0.34, 4);
        this.spawnBurst(enemy.x, enemy.y, '#FDE047', 14);
        this.addFloatingText(
          enemy.x,
          enemy.y - enemy.radius - 26,
          'ESMAGAMENTO RÚNICO!',
          '#FDE047',
          1.08
        );
        const shockDmg = Math.max(8, Math.round(this.player.damage * 1.25));
        this.theronShockwaveLock = true;
        try {
          for (const other of this.fillEnemySnapshot(this.enemySnapInner)) {
            if (other.id === enemy.id) continue;
            if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 130 + other.radius) {
              other.stunTimer = Math.max(other.stunTimer ?? 0, 1.15);
              this.damageEnemy(other, shockDmg, true, 0, 0, false);
            }
          }
        } finally {
          this.theronShockwaveLock = false;
        }
      }
    }

    if (enemy.hp <= 0) {
      this.ultimateCharge = Math.min(100, this.ultimateCharge + (enemy.kind === 'boss' ? 35 : 5));
      if (
        this.dragonSynergyDef?.reaction.id === 'nox_drain' &&
        (enemy.noxMarked || isHeroDirectHit)
      ) {
        this.triggerNoxSiphon();
      }
      this.handleEnemyKilled(enemy, idx);
      return;
    }

    if (isHeroDirectHit) {
      if (this.dragonSynergyDef?.dragonId === 'sylvara' && enemy.poisonTimer > 0) {
        enemy.poisonStacks = Math.min(5, (enemy.poisonStacks ?? 0) + 1);
      } else if (this.dragonSynergyDef?.dragonId === 'noxar') {
        enemy.noxMarked = true;
      }
      this.triggerElementalReaction(enemy, finalAmount, isCrit);
    }
  }

  private awardVillainLoot(enemy: EnemyEntity): void {
    const category = enemy.enemyCategory;
    if (!category || category === 'comum' || enemy.isClone) return;

    const drops = rollVillainLoot({
      category,
      sourceName: enemy.name,
      rewardMultiplier: this.map.rewardMultiplier,
      eggId: enemy.eggGuardianId ?? this.map.eggId,
      difficulty: this.campaignStageDef ? this.campaignDifficulty : undefined,
    });
    if (drops.length === 0) return;

    // Pick highest-rarity drop for dramatic visual callout & HUD loot banner
    const rarityOrder: Record<ItemRarity, number> = {
      comum: 1,
      incomum: 2,
      raro: 3,
      epico: 4,
      lendario: 5,
      mitico: 6,
      ancestral: 7,
    };
    let bestDrop = drops[0];
    for (const d of drops) {
      this.lootDrops.push(d);
      if (rarityOrder[d.rarity] > rarityOrder[bestDrop.rarity]) {
        bestDrop = d;
      }
    }

    const color = getLootRarityColor(bestDrop.rarity);
    this.spawnRing(enemy.x, enemy.y, 18, 175, color, 0.72, 6);
    this.spawnBurst(enemy.x, enemy.y, color, 20);
    this.addFloatingText(
      enemy.x,
      enemy.y - 42,
      `★ ${bestDrop.name}`,
      color,
      0.92
    );

    if (rarityOrder[bestDrop.rarity] >= 3 || bestDrop.kind === 'equipment') {
      this.latestLootBanner = {
        name: bestDrop.name,
        rarity: bestDrop.rarity,
        sourceName: enemy.name,
        timerSec: 2.6,
      };
    }
  }

  private handleEnemyKilled(enemy: EnemyEntity, idx: number): void {
    this.enemies.splice(idx, 1);

    // Shadow clones vanish without inflating kill/loot stats
    if (enemy.isClone) {
      this.spawnBurst(enemy.x, enemy.y, '#A855F7', 12);
      return;
    }

    this.kills++;
    if (this.campaignStageDef && this.campaignStageDef.sideQuestKind === 'kills' && !this.campaignSideQuestCompleted) {
      this.campaignSideQuestProgress = Math.min(
        this.campaignStageDef.sideQuestTarget,
        this.campaignSideQuestProgress + 1
      );
      if (this.campaignSideQuestProgress >= this.campaignStageDef.sideQuestTarget) {
        this.campaignSideQuestCompleted = true;
        this.pushCampaignNotice(`Missão Secundária concluída: ${this.campaignStageDef.sideQuestTitle}!`, 4.8);
      }
    }
    if (enemy.enemyCategory === 'elite') {
      this.elitesDefeated++;
    } else if (enemy.enemyCategory === 'mini_chefe') {
      this.miniBossesDefeated++;
      const mbCoins = Math.round(185 * this.map.rewardMultiplier);
      this.coinsCollectedInMatch += mbCoins;
      this.gainXp(Math.round(330 * this.map.rewardMultiplier));
      this.ultimateCharge = Math.min(100, this.ultimateCharge + 28);
      audioEngine.playQuestComplete();
      this.pushWorldNotice(`Mini-chefe ${enemy.name} abatido (+${mbCoins} Ouro)`, 2.8);
    }

    this.spawnBurst(enemy.x, enemy.y, enemy.primaryColor, enemy.kind === 'boss' ? 32 : 12);

    // Roll & announce authoritative villain loot table drops
    this.awardVillainLoot(enemy);

    if (this.player.vampirismHeal > 0) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.vampirismHeal);
    }

    if (enemy.isEggGuardian && this.secretSanctum && this.dragonEggPickup && this.map.isCampaignRegion) {
      const regionId = this.map.id as CampaignRegionId;
      const def = DRAGON_EGG_MAP[this.dragonEggPickup.eggId];
      this.secretSanctum.guardianDefeated = true;
      this.dragonEggPickup.manifested = true;
      this.spawnRing(this.dragonEggPickup.x, this.dragonEggPickup.y, 18, 220, def.glowColor, 0.75, 7);
      this.addFloatingText(enemy.x, enemy.y - 36, 'SELO DO ALTAR QUEBRADO!', '#FDE68A', 1.25);
      this.latestNotice = `${def.guardianName} derrotado! Aproxime-se do altar para coletar ${def.eggName}!`;
      this.noticeTimerSec = 7.0;
      this.onGuardianDefeatedCallback?.(regionId);
    }

    if (enemy.kind === 'boss') {
      if (enemy.isTerritorialBoss) {
        const tCoins = 460;
        const tXp = 780;
        const healAmt = Math.round(this.player.maxHp * 0.3);
        this.coinsCollectedInMatch += tCoins;
        this.gainXp(tXp);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
        this.ultimateCharge = Math.min(100, this.ultimateCharge + 40);
        this.spawnRing(enemy.x, enemy.y, 24, 280, enemy.accentColor, 0.75, 8);
        this.triggerShake(0.48, 11);
        audioEngine.playQuestComplete();
        this.addFloatingText(enemy.x, enemy.y - 44, `${enemy.name.toUpperCase()} ABATIDO!`, '#FDE047', 1.32);
        this.pushWorldNotice(
          `Chefe Territorial ${enemy.name} derrotado! +${tCoins} Ouro, +${tXp} XP e cura completa parcial.`,
          5.5
        );
        this.territorialBossRespawnTimer = 90;
        this.onSeason2BossDefeated?.(enemy.territorialBossId ?? enemy.name, enemy.name);
        return;
      }
      this.bossDefeated = true;
      this.spawnRing(enemy.x, enemy.y, 20, 260, '#F59E0B', 0.6, 8);
      this.triggerShake(0.5, 12);
      this.coinsCollectedInMatch += Math.round(220 * this.map.rewardMultiplier);
      if (this.campaignStageDef) {
        if (this.campaignStageDef.objectiveType === 'defeat_boss') {
          this.campaignObjectiveProgress = 1;
          this.checkNarrativeObjectiveCompletion();
          if (this.pendingVictoryTimer <= 0) {
            this.pendingVictoryTimer = 1.25;
            this.pendingVictoryType = 'campaign_cleared';
          }
          return;
        }
      }
      if (this.secretSanctum && this.secretSanctum.unlocked && !this.secretSanctum.guardianDefeated && this.dragonEggPickup && this.map.isCampaignRegion) {
        this.secretSanctum.guardianDefeated = true;
        this.dragonEggPickup.manifested = true;
        this.onGuardianDefeatedCallback?.(this.map.id as CampaignRegionId);
      }
      if (this.isSurvivalMode) {
        const healAmt = Math.round(this.player.maxHp * 0.25);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
        this.gainXp(Math.round(520 * this.map.rewardMultiplier));
        this.pushWorldNotice(
          `CHEFE ABATIDO (${enemy.name})! +${Math.round(220 * this.map.rewardMultiplier)} Ouro, +${healAmt} HP — A sobrevivência continua!`,
          5.0
        );
        return;
      }
      this.finishMatch(true, 'boss_slain');
      return;
    }

    // Open-World Side-Quest Progress (kills / rare_elite)
    if (this.worldNpc && this.worldNpc.quest.status === 'active') {
      const q = this.worldNpc.quest;
      if (q.kind === 'kills' || (q.kind === 'rare_elite' && (enemy.isRareElite || enemy.enemyCategory === 'elite'))) {
        q.progress = Math.min(q.target, q.progress + 1);
        if (q.progress >= q.target) {
          this.completeNpcQuest();
        }
      }
    }

    // Rare Elite Kill Rewards
    if (enemy.isRareElite && enemy.enemyCategory !== 'mini_chefe') {
      const bonusCoins = Math.round(95 * this.map.rewardMultiplier);
      const bonusXp = Math.round(170 * this.map.rewardMultiplier);
      this.coinsCollectedInMatch += bonusCoins;
      this.gainXp(bonusXp);
      this.ultimateCharge = Math.min(100, this.ultimateCharge + 22);
      audioEngine.playQuestComplete();
      this.spawnRing(enemy.x, enemy.y, 18, 190, '#FDE047', 0.62, 6);
      this.addFloatingText(enemy.x, enemy.y - 42, `ELITE RARO! +${bonusCoins} OURO`, '#FDE047', 1.25);
      if (this.activeWorldEvent?.kind === 'rare_creature') {
        const anyRareLeft = this.enemies.some((e) => e.isRareElite && !e.isPortalTrialEnemy && e.enemyCategory !== 'mini_chefe');
        if (!anyRareLeft) {
          this.activeWorldEvent = null;
          this.pushWorldNotice(`Criatura Rara abatida! +${bonusCoins} Ouro e +${bonusXp} XP!`, 4.8);
        }
      }
    }

    // Arcane Dungeon Portal Trial Tracking
    if (enemy.isPortalTrialEnemy && this.worldPortal && this.worldPortal.engaged && !this.worldPortal.cleared) {
      this.worldPortal.trialEnemyIds.delete(enemy.id);
      const hasQueuedPortalGuardians = this.pendingWaveSpawns.some((q) => q.isPortalTrial);
      if (this.worldPortal.trialEnemyIds.size === 0 && !hasQueuedPortalGuardians) {
        this.worldPortal.cleared = true;
        const relicCoins = Math.round(140 * this.map.rewardMultiplier);
        const relicXp = Math.round(210 * this.map.rewardMultiplier);
        this.coinsCollectedInMatch += relicCoins;
        this.gainXp(relicXp);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.4));
        this.ultimateCharge = Math.min(100, this.ultimateCharge + 30);
        audioEngine.playQuestComplete();
        this.spawnRing(this.worldPortal.x, this.worldPortal.y, 24, 240, '#C084FC', 0.72, 7);
        this.addFloatingText(this.player.x, this.player.y - 50, 'FENDA CONQUISTADA!', '#E9D5FF', 1.3);
        this.pushWorldNotice(
          `${this.worldPortal.name} conquistada! Relíquia: +${relicCoins} Ouro, +${relicXp} XP e cura!`,
          5.8
        );
      }
    }

    const invasionBonus = this.activeWorldEvent?.kind === 'invasion' ? 1.5 : 1;
    const seasonalXpMult = this.seasonalEventModifiers.xpMultiplier;
    const seasonalGoldMult = this.seasonalEventModifiers.goldMultiplier;
    const xpKind: PickupEntity['kind'] =
      enemy.xpValue >= 55 ? 'xp_epic' : enemy.xpValue >= 32 ? 'xp_rare' : 'xp_common';
    this.pickups.push({
      id: this.nextEntityId++,
      kind: xpKind,
      x: enemy.x,
      y: enemy.y,
      value: Math.round(enemy.xpValue * invasionBonus * seasonalXpMult),
      bobPhase: Math.random() * Math.PI * 2,
      magnetized: false,
    });

    const def = enemy.monsterType ? MONSTER_MAP[enemy.monsterType] : null;
    const monsterCoinMult =
      enemy.enemyCategory === 'comum' || enemy.enemyCategory === 'elite' ? 1.6 : 1;
    if (
      Math.random() <
      Math.min(0.85, (def?.coinDropChance ?? 0.35) * invasionBonus * (monsterCoinMult > 1 ? 1.25 : 1))
    ) {
      this.pickups.push({
        id: this.nextEntityId++,
        kind: 'coin',
        x: enemy.x + (Math.random() - 0.5) * 26,
        y: enemy.y + (Math.random() - 0.5) * 26,
        value: Math.round((4 + Math.random() * 5) * invasionBonus * seasonalGoldMult * monsterCoinMult),
        bobPhase: Math.random() * Math.PI * 2,
        magnetized: false,
      });
    }

    if (this.player.hp < this.player.maxHp * 0.78 && Math.random() < 0.085) {
      this.pickups.push({
        id: this.nextEntityId++,
        kind: 'heal',
        x: enemy.x + (Math.random() - 0.5) * 24,
        y: enemy.y + (Math.random() - 0.5) * 24,
        value: Math.round(this.player.maxHp * 0.16),
        bobPhase: Math.random() * Math.PI * 2,
        magnetized: false,
      });
    }
  }

  private countNearbyEnemies(radius = 190): number {
    const p = this.player;
    let count = 0;
    for (const e of this.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) count++;
    }
    return count;
  }

  private idleDanger() {
    return resolveIdleDanger({
      idleSec: this.idleSec,
      nearbyEnemies: this.countNearbyEnemies(),
    });
  }

  private damagePlayer(rawDamage: number, attacker?: EnemyEntity): void {
    const p = this.player;
    if (p.iFrames > 0 || p.invulnerableTimer > 0 || this.isFinished) return;
    const idleDanger = this.idleDanger();
    rawDamage = Math.round(rawDamage * idleDanger.damageTakenMult);

    // Noxar Passive Aura ("Manto Noturno"): +10% evasion chance
    if (this.dragonSynergyDef?.dragonId === 'noxar' && Math.random() < 0.1) {
      this.spawnBurst(p.x, p.y, '#A855F7', 6);
      this.addFloatingText(p.x, p.y - 30, 'MANTO NOTURNO!', '#C084FC', 0.9);
      return;
    }

    const shieldReduction = p.shieldTimer > 0 ? 0.4 : 0;
    const guardReduction = this.isDefending ? 0.38 : 0;
    // Glacius Passive Aura ("Geada Protetora"): -12% damage from nearby enemies
    const nearbyFrostReduction =
      this.dragonSynergyDef?.dragonId === 'glacius' &&
      attacker &&
      Math.hypot(attacker.x - p.x, attacker.y - p.y) <= 220 + attacker.radius
        ? this.dragonSynergyDef.passiveAura.heroBuffPct
        : 0;
    const mountedMitigation =
      this.isPlayerMounted() && this.companion
        ? DRAGON_MOUNT_PROFILES[this.companion.dragonId].hazardResistance === 'all_debuffs'
          ? 0.1
          : 0.06
        : 0;
    const totalReduction = Math.min(
      0.84,
      p.armor + shieldReduction + guardReduction + nearbyFrostReduction + mountedMitigation
    );
    let finalDmg = Math.max(1, Math.round(rawDamage * (1 - totalReduction)));
    if (this.isDefending) {
      this.spawnBurst(p.x, p.y, '#93C5FD', 5);
      this.addFloatingText(p.x, p.y - 42, 'BLOQUEIO!', '#93C5FD', 0.85);
    }

    // Aetherion Shield absorption ("Julgamento Solar" 20% maxHp shield)
    if (this.playerAbsorbShieldHp > 0) {
      const absorbed = Math.min(this.playerAbsorbShieldHp, finalDmg);
      this.playerAbsorbShieldHp -= absorbed;
      finalDmg -= absorbed;
      if (finalDmg <= 0) {
        p.hitFlashTimer = 0.08;
        p.iFrames = Math.min(0.25, idleDanger.iFramesSec);
        this.addFloatingText(p.x, p.y - 30, `ABSORVIDO (${absorbed})`, '#FEF08A', 0.9);
        return;
      }
    }

    p.hp = Math.max(0, p.hp - finalDmg);
    p.hitFlashTimer = 0.2;
    p.iFrames = idleDanger.iFramesSec;

    audioEngine.playPlayerHurt();
    this.triggerShake(0.18, 6);
    this.addFloatingText(p.x, p.y - 30, `-${finalDmg}`, '#EF4444', 1.05);

    if (attacker) {
      if (p.thornsRatio > 0) {
        const reflected = Math.max(4, Math.round(rawDamage * p.thornsRatio));
        this.damageEnemy(attacker, reflected, false, 0, 0, false, 'hero');
      }
      // Apply Elite Modifiers on hero hit (venenoso, congelante, vampirico, flamejante)
      if (attacker.modifiers?.includes('venenoso')) {
        this.playerPoisonTimer = Math.max(this.playerPoisonTimer, 3.6);
      }
      if (attacker.modifiers?.includes('congelante')) {
        this.playerSlowTimer = Math.max(this.playerSlowTimer, 2.4);
      }
      if (attacker.modifiers?.includes('flamejante')) {
        this.playerBurnTimer = Math.max(this.playerBurnTimer, 2.6);
      }
      if (attacker.modifiers?.includes('vampirico') && attacker.hp > 0) {
        const lifesteal = Math.max(6, Math.round(finalDmg * (ELITE_MODIFIER_META.vampirico.lifestealRatio ?? 0.45)));
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + lifesteal);
        this.addFloatingText(attacker.x, attacker.y - attacker.radius - 10, `+${lifesteal} VAMP`, '#FB7185', 0.88);
      }
    }

    if (p.hp <= 0) {
      if (this.isPvpArena) {
        return;
      }
      if (this.isOpenWorld) {
        if (!this.openWorldDefeatTriggered) {
          this.openWorldDefeatTriggered = true;
          this.activeBattleRing = null;
          this.openWorldPhase = 'exploration';
          p.hp = p.maxHp;
          this.onOpenWorldDefeat?.();
        }
        return;
      }
      if (this.isSurvivalMode) {
        const survivedFirstWave = this.elapsedSec >= 60;
        this.finishMatch(
          survivedFirstWave,
          survivedFirstWave ? 'survived' : 'defeated'
        );
      } else {
        this.finishMatch(false, 'defeated');
      }
    }
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.bobPhase += dt * 4.5;

      const dx = p.x - item.x;
      const dy = p.y - item.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (dist <= p.pickupRadius) {
        item.magnetized = true;
      }

      if (item.magnetized) {
        const pullSpeed = 480;
        item.x += (dx / dist) * pullSpeed * dt;
        item.y += (dy / dist) * pullSpeed * dt;
      }

      if (dist <= p.radius + 14) {
        if (item.kind === 'coin') {
          this.coinsCollectedInMatch += item.value;
          audioEngine.playCoinPickup();
          this.addFloatingText(p.x, p.y - 24, `+${item.value} ouro`, '#FBBF24', 0.88);
        } else if (item.kind === 'heal') {
          p.hp = Math.min(p.maxHp, p.hp + item.value);
          audioEngine.playXpPickup();
          this.addFloatingText(p.x, p.y - 28, `+${item.value} HP`, '#4ADE80', 0.96);
        } else {
          audioEngine.playXpPickup();
          this.gainXp(item.value);
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  private gainXp(amount: number): void {
    this.player.xp += amount;
    this.triggerNextLevelUpIfReady();
  }

  private triggerNextLevelUpIfReady(): void {
    const p = this.player;
    if (this.settings.autoLevelUp) {
      let guard = 0;
      while (p.xp >= p.xpToNext && guard < 10) {
        guard++;
        p.xp -= p.xpToNext;
        p.level += 1;
        p.xpToNext = this.getXpToNextLevel(p.level);
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.12));

        audioEngine.playLevelUp();
        this.spawnRing(p.x, p.y, 16, 140, '#F59E0B', 0.5, 6);

        const choices = this.rollEvolutionChoices();
        if (choices.length > 0) {
          const best = this.pickBestAutoEvolution(choices);
          this.applyEvolution(best);
          this.autoLevelNotice = {
            level: p.level,
            evolutionName: best.name,
            summary: this.formatEvolutionSummary(best),
            accentColor: best.accentColor,
            timerSec: 3.8,
          };
        }
        this.pendingLevelUpChoices = null;
      }
      return;
    }

    if (!this.pendingLevelUpChoices && p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level += 1;
      p.xpToNext = this.getXpToNextLevel(p.level);
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.12));

      audioEngine.playLevelUp();
      this.spawnRing(p.x, p.y, 16, 140, '#F59E0B', 0.5, 6);
      this.pendingLevelUpChoices = this.rollEvolutionChoices();
    }
  }

  private rollEvolutionChoices(): EvolutionDefinition[] {
    const available = EVOLUTIONS.filter(
      (evo) => (this.evolutionStacks[evo.id] ?? 0) < evo.maxStacks
    );
    const pool = available.length >= 3 ? [...available] : [...EVOLUTIONS];

    const selected: EvolutionDefinition[] = [];
    while (selected.length < 3 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      selected.push(pool.splice(idx, 1)[0]);
    }
    return selected;
  }

  private updateVisualEffects(dt: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt;
      if (this.rings[i].life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private finishMatch(
    victory: boolean,
    victoryType: MatchResult['victoryType']
  ): void {
    if (this.isFinished) return;
    this.isFinished = true;
    this.pendingLevelUpChoices = null;

    if (victory) {
      audioEngine.playVictory();
    } else {
      audioEngine.playDefeat();
    }

    const mult = this.map.rewardMultiplier;
    const sGold = this.seasonalEventModifiers.goldMultiplier;
    const sXp = this.seasonalEventModifiers.xpMultiplier;
    const sEssence = this.seasonalEventModifiers.essenceMultiplier;
    const sDragonXp = this.seasonalEventModifiers.dragonXpMultiplier;
    let coins = Math.round(
      (this.coinsCollectedInMatch +
        this.kills * 3 +
        this.player.level * 12 +
        (victory ? 120 : 35) +
        (this.bossDefeated ? 180 : 0)) *
        mult *
        sGold
    );

    let crystals = Math.round(
      ((victory ? 10 : 2) +
        (this.bossDefeated ? 14 : 0) +
        Math.floor(this.kills / 18)) *
        mult
    );

    let accountXp = Math.round(
      (55 + this.kills * 4 + this.player.level * 16 + (this.bossDefeated ? 140 : 0)) * mult * sXp
    );
    let heroXp = Math.round(accountXp * 0.85);
    const cluesCollectedCount = this.clues.filter((c) => c.collected).length;
    let elementalEssence = Math.round(
      (12 + this.kills * 0.8 + cluesCollectedCount * 10 + (this.bossDefeated ? 35 : 0) + (victory ? 18 : 6)) *
        mult *
        sEssence
    );
    let ancestralFragments = 0;
    const dragonXp = this.companion
      ? Math.round((70 + this.kills * 4 + (this.bossDefeated ? 140 : 0) + (victory ? 60 : 18)) * mult * sDragonXp)
      : 0;
    const incubationGain = Math.round(
      14 +
        Math.min(45, this.kills * 1.1) +
        (this.bossDefeated ? 35 : 0) +
        (victory ? 22 : 8) +
        cluesCollectedCount * 6
    );

    let campaignSummary: CampaignMatchSummary | undefined;
    if (this.campaignStageDef) {
      const st = this.campaignStageDef;
      const ch = CAMPAIGN_CHAPTER_MAP[st.chapterId];
      const diffCfg = CAMPAIGN_DIFFICULTY_MAP[this.campaignDifficulty];
      const rewardMult = diffCfg.rewardMult;
      const sideBonus = this.campaignSideQuestCompleted ? 1.18 : 1.0;

      if (victory && this.campaignObjectiveCompleted) {
        const tier = this.campaignIsFirstClear ? st.firstClearRewards : st.replayRewards;
        coins = Math.round((tier.coins + this.coinsCollectedInMatch * 0.5) * rewardMult * sideBonus);
        crystals = Math.round(tier.crystals * rewardMult);
        accountXp = Math.round(tier.accountXp * rewardMult * sideBonus);
        heroXp = Math.round(tier.heroXp * rewardMult * sideBonus);
        elementalEssence = Math.round(tier.elementalEssence * rewardMult);
        ancestralFragments = Math.max(0, Math.round(tier.ancestralFragments * rewardMult));
        for (const m of tier.materials) {
          this.addCampaignMaterial(m.itemId, m.name, m.qty);
        }
      }

      let nightmareRankingBonus = 0;
      let nightmareEquipmentRewarded = false;
      if (victory && this.campaignObjectiveCompleted && this.campaignDifficulty === 'pesadelo') {
        nightmareRankingBonus =
          450 + (this.bossDefeated ? 450 : 0) + (st.id === 'cap7_s4' ? 600 : 0);
        const hasEndgameGear = this.lootDrops.some(
          (d) => d.kind === 'equipment' && (d.rarity === 'mitico' || d.rarity === 'ancestral')
        );
        if (!hasEndgameGear) {
          this.lootDrops.push(
            rollNightmareStageEquipment(`${st.name} (Pesadelo)`, st.id === 'cap7_s4')
          );
        }
        nightmareEquipmentRewarded = true;
      }

      campaignSummary = {
        stageId: st.id,
        chapterId: st.chapterId,
        stageName: st.name,
        chapterTitle: ch.title,
        difficulty: this.campaignDifficulty,
        objectiveType: st.objectiveType,
        objectiveCompleted: Boolean(victory && this.campaignObjectiveCompleted),
        sideQuestCompleted: this.campaignSideQuestCompleted,
        secretAreaDiscovered: this.campaignSecretDiscovered,
        chestsOpened: this.chests.filter((c) => c.opened).length,
        materialsCollected: Object.values(this.campaignMaterialsEarned),
        isFirstClear: this.campaignIsFirstClear,
        unlockedDragonEggId:
          victory && this.campaignObjectiveCompleted && this.campaignIsFirstClear
            ? st.firstClearRewards.dragonEggId ?? null
            : null,
        unlockedNightmare: Boolean(
          victory && this.campaignObjectiveCompleted && st.id === 'cap7_s4'
        ),
        serverVerified: false,
        nightmareRankingBonus: nightmareRankingBonus > 0 ? nightmareRankingBonus : undefined,
        nightmareEquipmentRewarded,
      };
    }

    const expeditionSummary =
      !this.campaignStageDef && this.map.isCampaignRegion && this.map.eggId
        ? {
            regionId: this.map.id as CampaignRegionId,
            eggId: this.map.eggId,
            cluesFoundIndices: this.clues.filter((c) => c.collected).map((c) => c.index),
            dungeonUnlocked: Boolean(this.secretSanctum?.unlocked),
            guardianDefeated: Boolean(this.secretSanctum?.guardianDefeated),
            eggCollected: Boolean(this.dragonEggPickup?.collected),
            eggAlreadyOwnedBeforeMatch: this.eggAlreadyOwned,
            serverVerified: this.eggServerVerified,
            verificationSignature: this.eggVerificationSignature,
          }
        : undefined;

    const result: MatchResult = {
      victory,
      victoryType,
      isSurvival: this.isSurvivalMode,
      survivalWaveReached: this.isSurvivalMode ? this.survivalWave : undefined,
      heroId: this.hero.id,
      mapId: this.map.id,
      bossId: this.bossDef.id,
      bossDefeated: this.bossDefeated,
      kills: this.kills,
      elitesDefeated: this.elitesDefeated,
      miniBossesDefeated: this.miniBossesDefeated,
      levelReached: this.player.level,
      damageDealt: Math.round(this.damageDealt),
      specialCasts: this.specialCasts,
      durationPlayedSec: this.elapsedSec,
      totalDurationSec: this.totalDurationSec,
      rewards: {
        coins,
        crystals,
        accountXp,
        heroXp,
        elementalEssence,
        ancestralFragments: ancestralFragments > 0 ? ancestralFragments : undefined,
        dragonXp,
        incubationGain,
      },
      lootDrops: [...this.lootDrops],
      expeditionSummary,
      campaignSummary,
    };

    if (this.onFinishCallback) {
      this.onFinishCallback(result);
    }
  }

  private findNearestEnemy(
    x: number,
    y: number,
    maxRange: number,
    ignoreIds?: Set<number>,
    filter?: (e: EnemyEntity) => boolean
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxRange;

    for (const enemy of this.enemies) {
      if (ignoreIds?.has(enemy.id)) continue;
      if (filter && !filter(enemy)) continue;
      const d = Math.hypot(enemy.x - x, enemy.y - y) - enemy.radius;
      if (d <= bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  private distPointToSegmentSq(
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
  ): number {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq <= 0.0001) {
      const dx = px - ax;
      const dy = py - ay;
      return dx * dx + dy * dy;
    }
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy;
  }

  private moveEntitySwept(
    entity: { x: number; y: number; radius: number },
    targetX: number,
    targetY: number
  ): void {
    if (!Number.isFinite(entity.x) || !Number.isFinite(entity.y)) {
      this.resolveWorldAndObstacleCollision(entity);
      return;
    }
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) {
      return;
    }
    const dx = targetX - entity.x;
    const dy = targetY - entity.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return;
    const stepMax = Math.max(8, entity.radius * 0.7);
    const steps = Math.min(24, Math.max(1, Math.ceil(dist / stepMax)));
    const sx = dx / steps;
    const sy = dy / steps;
    for (let s = 0; s < steps; s++) {
      entity.x += sx;
      entity.y += sy;
      this.resolveWorldAndObstacleCollision(entity);
    }
  }

  private resolveWorldAndObstacleCollision(entity: {
    x: number;
    y: number;
    radius: number;
  }): void {
    const center = this.worldSize * 0.5;
    if (!Number.isFinite(entity.x)) entity.x = center;
    if (!Number.isFinite(entity.y)) entity.y = center;
    const pad = (Number.isFinite(entity.radius) ? entity.radius : 20) + 24;
    for (let pass = 0; pass < 2; pass++) {
      if (entity.x < pad) entity.x = pad;
      if (entity.y < pad) entity.y = pad;
      if (entity.x > this.worldSize - pad) entity.x = this.worldSize - pad;
      if (entity.y > this.worldSize - pad) entity.y = this.worldSize - pad;

      for (const obs of this.obstacles) {
        const dx = entity.x - obs.x;
        const dy = entity.y - obs.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minDist = entity.radius + obs.radius;
        if (dist < minDist) {
          const push = minDist - dist;
          entity.x += (dx / dist) * push;
          entity.y += (dy / dist) * push;
        }
      }

      // Construções (castelo, torres, hospedaria, barracas): parede é parede.
      for (const collider of this.buildingColliders) {
        resolveBuildingCollider(entity, collider);
      }
    }
    if (entity.x < pad) entity.x = pad;
    if (entity.y < pad) entity.y = pad;
    if (entity.x > this.worldSize - pad) entity.x = this.worldSize - pad;
    if (entity.y > this.worldSize - pad) entity.y = this.worldSize - pad;
  }

  private spawnRing(
    x: number,
    y: number,
    startRadius: number,
    endRadius: number,
    color: string,
    duration: number,
    lineWidth: number
  ): void {
    this.rings.push({
      x,
      y,
      startRadius,
      endRadius,
      color,
      life: duration,
      maxLife: duration,
      lineWidth,
    });
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    const maxParticles = isEcoPerformanceMode(this.settings.performanceMode) ? 40 : 140;
    const adjusted =
      isEcoPerformanceMode(this.settings.performanceMode) ? Math.ceil(count * 0.35) : count;
    for (let i = 0; i < adjusted; i++) {
      if (this.particles.length >= maxParticles) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 180;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3 + Math.random() * 4.5,
        color,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
      });
    }
  }

  private addFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    if (this.floatingTexts.length > 35) this.floatingTexts.shift();
    const isBigPop = scale >= 1.3;
    this.floatingTexts.push({
      x,
      y,
      vy: isBigPop ? -58 : -44,
      text,
      color,
      scale,
      life: isBigPop ? 0.84 : 0.72,
      maxLife: isBigPop ? 0.84 : 0.72,
    });
  }

  private triggerShake(duration: number, intensity: number): void {
    if (!this.settings.screenShake) return;
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private normalizeAngle(a: number): number {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  public getHudSnapshot(): HudSnapshot {
    const activeEvolutions = Object.entries(this.evolutionStacks).map(([id, stacks]) => {
      const def = EVOLUTIONS.find((e) => e.id === id);
      return {
        id,
        name: def?.name ?? id,
        stacks,
        accentColor: def?.accentColor ?? '#A855F7',
      };
    });

    const expedition =
      this.map.isCampaignRegion && this.map.eggId
        ? {
            regionId: this.map.id as CampaignRegionId,
            eggId: this.map.eggId,
            eggName: DRAGON_EGG_MAP[this.map.eggId].eggName,
            eggAlreadyOwned: this.eggAlreadyOwned,
            cluesFound: this.clues.filter((c) => c.collected).length,
            cluesTotal: this.clues.length,
            dungeonUnlocked: Boolean(this.secretSanctum?.unlocked),
            dungeonEntered: Boolean(this.secretSanctum?.entered),
            guardianSpawned: Boolean(this.secretSanctum?.guardianSpawned),
            guardianDefeated: Boolean(this.secretSanctum?.guardianDefeated),
            eggManifested: Boolean(this.dragonEggPickup?.manifested),
            eggCollectedThisMatch: Boolean(this.dragonEggPickup?.collected),
            latestClueTitle: this.latestClueTitle,
            latestClueText: this.latestClueText,
            latestNotice: this.latestNotice,
            noticeTimerSec: this.noticeTimerSec,
          }
        : null;

    const companionHud = this.companion
      ? (() => {
          const comp = this.companion;
          const d = DRAGON_EGG_MAP[comp.dragonId];
          const evo = getDragonEvolutionStage(comp.level);
          const syn = getDragonHeroSynergy(comp.dragonId, comp.level, this.hero.id);
          const skillDefs = DRAGON_SKILLS_MAP[comp.dragonId];
          const cds = comp.skillCooldowns ?? [comp.skillTimer, 0, 0];
          const maxCds = comp.skillMaxCooldowns ?? [
            comp.skillMaxCooldown,
            skillDefs[1].cooldown,
            skillDefs[2].cooldown,
          ];
          const skills = skillDefs.map((s, idx) => {
            const unlocked = comp.level >= s.unlockLevel;
            const cd = Math.max(0, cds[idx] ?? 0);
            return {
              slot: s.slot,
              id: s.id,
              name: s.name,
              shortLabel: s.shortLabel,
              unlocked,
              unlockLevel: s.unlockLevel,
              cooldown: cd,
              maxCooldown: maxCds[idx] ?? s.cooldown,
              ready: unlocked && cd <= 0,
              accentColor: s.accentColor,
            };
          });
          return {
            dragonId: comp.dragonId,
            name: d.dragonName,
            level: comp.level,
            element: d.element,
            accentColor: d.primaryColor,
            skillCooldown: Math.max(0, comp.skillTimer),
            skillMaxCooldown: comp.skillMaxCooldown,
            stealthActiveSec: this.player.stealthTimer,
            evolutionStage: evo.stage,
            evolutionLabel: evo.label,
            synergyName: syn.name,
            isSupremeAffinity: syn.isSupremeAffinity,
            commandReady: skills.some((s) => s.ready),
            frenzySec: this.dragonFrenzyTimer,
            skills,
          };
        })()
      : null;

    const dragonMountHud: DragonMountHudState | null = this.companion
      ? (() => {
          const comp = this.companion;
          const profile = DRAGON_MOUNT_PROFILES[comp.dragonId];
          const perks = getDragonMountTierPerks(comp.level);
          const rules = this.getMountAreaRules();
          const maxAlt = comp.mountMaxAltitude ?? Math.round(profile.maxAltitude * perks.maxAltitudeMultiplier);
          const curAlt = Math.max(0, Math.round(comp.mountAltitude ?? 0));
          const maxStam = comp.mountMaxStamina ?? Math.round(profile.maxStamina * perks.staminaMultiplier);
          const curStam = Math.max(0, Math.round(comp.mountStamina ?? maxStam));
          const phase = comp.mountPhase ?? 'dismounted';
          const mode = comp.mountMode ?? 'ground';
          const mounted = phase !== 'dismounted';
          const inFlight = this.isPlayerAirborneMounted();
          const skillCd = Math.max(0, comp.mountSkillCooldown ?? 0);
          const skillMaxCd = comp.mountSkillMaxCooldown ?? profile.specialSkill.cooldownSec;
          return {
            unlocked: perks.mountUnlocked,
            unlockRequirementLabel: perks.unlockRequirementLabel,
            tier: perks.stage,
            tierLabel: perks.stageLabel,
            phase,
            mode,
            mounted,
            inFlight,
            altitude: curAlt,
            maxAltitude: maxAlt,
            altitudePct: maxAlt > 0 ? Math.min(100, Math.round((curAlt / maxAlt) * 100)) : 0,
            speed: Math.round(Math.hypot(this.player.vx, this.player.vy)),
            stamina: curStam,
            maxStamina: maxStam,
            staminaPct: maxStam > 0 ? Math.min(100, Math.round((curStam / maxStam) * 100)) : 0,
            boostActive: Boolean(comp.mountBoost),
            glideActive: Boolean(comp.mountGlide),
            canMountHere: rules.canMount,
            canFlyHere: rules.canFly,
            canUseCombatHere: rules.canUseMountedCombat,
            lockReason: rules.lockReason,
            mountSkillCooldown: skillCd,
            mountSkillMaxCooldown: skillMaxCd,
            mountSkillReady: mounted && rules.canUseMountedCombat && skillCd <= 0 && curStam >= profile.specialSkill.staminaCost,
            mountSkillName: profile.specialSkill.name,
            mountSkillShortLabel: profile.specialSkill.shortLabel,
            dragonId: comp.dragonId,
            dragonName: profile.name,
            accentColor: profile.accentColor,
            ancestralUnlocked: perks.ancestralUpgradeUnlocked,
            legendaryVisualUnlocked: perks.legendaryVisualUnlocked,
            specialFeatureLabel: profile.specialFeatureLabel,
            hasSafeLandingBelow: this.isSafeToLandAt(this.player.x, this.player.y, this.player.radius),
          };
        })()
      : null;

    const activeMainBoss = this.enemies.find((e) => e.kind === 'boss') ?? null;
    const activeGuardian = this.enemies.find((e) => e.isEggGuardian) ?? null;
    const featuredBoss = activeMainBoss ?? activeGuardian;
    const activeMiniBoss = this.enemies.find((e) => e.enemyCategory === 'mini_chefe') ?? null;

    const bossPhase: 1 | 2 | 3 = featuredBoss?.bossPhase ?? 1;
    const bespokePhaseName =
      !featuredBoss?.isEggGuardian && this.bossDef.phaseNames
        ? this.bossDef.phaseNames[bossPhase - 1]
        : undefined;
    const bossPhaseName =
      bespokePhaseName ??
      (bossPhase === 3
        ? 'FASE III · COLAPSO FINAL'
        : bossPhase === 2
          ? 'FASE II · FÚRIA ARCANA'
          : featuredBoss?.isEggGuardian
            ? 'FASE I · GUARDIÃO DO OVO'
            : 'FASE I · DESPERTAR');

    const cdScale =
      Math.max(
        0.55,
        this.player.specialMaxCooldown / Math.max(1, this.hero.specialSkill.cooldown)
      ) * this.skillCooldownMultiplier;

    const skills = this.hero.skills.map((s, idx) => ({
      slot: s.slot,
      id: s.id,
      name: s.name,
      shortLabel: s.shortLabel,
      cooldown: this.skillCooldowns[idx],
      maxCooldown: s.cooldown * cdScale,
      color: s.color,
      chargePct: s.slot === 'ultimate' ? Math.round(this.ultimateCharge) : undefined,
    }));

    return {
      hp: Math.ceil(this.player.hp),
      maxHp: Math.ceil(this.player.maxHp),
      xp: Math.floor(this.player.xp),
      xpToNext: Math.ceil(this.player.xpToNext),
      level: this.player.level,
      kills: this.kills,
      timeRemainingSec: this.isSurvivalMode
        ? this.elapsedSec
        : Math.max(0, this.totalDurationSec - this.elapsedSec),
      totalDurationSec: this.totalDurationSec,
      isSurvival: this.isSurvivalMode,
      survivalWave: this.survivalWave,
      specialCooldown: this.skillCooldowns[2],
      specialMaxCooldown: this.hero.skills[2].cooldown * cdScale,
      skills,
      dodge: {
        cooldown: this.dodgeCooldown,
        maxCooldown: this.dodgeMaxCooldown,
        active: this.dodgeActiveTimer > 0,
        charges: this.dodgeCharges,
        maxCharges: this.dodgeMaxCharges,
        chargeCooldown: this.dodgeCooldown,
      },
      combo: {
        count: this.comboCount,
        multiplier: this.getComboMultiplier(),
        timerPct:
          this.comboTimer > 0 ? Math.min(100, (this.comboTimer / this.comboMaxTimer) * 100) : 0,
        tierLabel: this.getComboTierLabel(),
        basicStep: this.basicComboStep,
      },
      shieldActiveSec: Math.max(this.player.shieldTimer, this.player.invulnerableTimer),
      playerDebuffs: {
        slowSec: this.playerSlowTimer,
        poisonSec: this.playerPoisonTimer,
        burnSec: this.playerBurnTimer,
      },
      bossWarningSec: this.bossWarningSec,
      bossActive: featuredBoss
        ? {
            id: featuredBoss.isEggGuardian
              ? `guardian_${featuredBoss.eggGuardianId}`
              : this.bossDef.id,
            name: featuredBoss.name,
            title:
              featuredBoss.isEggGuardian && featuredBoss.eggGuardianId
                ? EGG_GUARDIAN_MECHANICS[featuredBoss.eggGuardianId].title
                : this.bossDef.title,
            hp: Math.max(0, Math.ceil(featuredBoss.hp)),
            maxHp: Math.ceil(featuredBoss.maxHp),
            phase: bossPhase,
            phaseName: bossPhaseName,
            phaseBannerTimerSec: this.bossPhaseBannerTimerSec,
            category: featuredBoss.enemyCategory ?? 'chefe_lendario',
            modifiers: featuredBoss.modifiers ?? [],
            shieldHp: featuredBoss.shieldHp ? Math.ceil(featuredBoss.shieldHp) : undefined,
            shieldMaxHp: featuredBoss.shieldMaxHp ? Math.ceil(featuredBoss.shieldMaxHp) : undefined,
            isEggGuardian: Boolean(featuredBoss.isEggGuardian),
            mechanicNote:
              featuredBoss.isEggGuardian && featuredBoss.eggGuardianId
                ? EGG_GUARDIAN_MECHANICS[featuredBoss.eggGuardianId].mechanicNote
                : undefined,
            isEntrancePlaying: Boolean(
              featuredBoss.bossEntranceTimer && featuredBoss.bossEntranceTimer > 0
            ),
          }
        : null,
      miniBossActive: activeMiniBoss
        ? {
            id: `mb_${activeMiniBoss.id}`,
            name: activeMiniBoss.name,
            title: activeMiniBoss.miniBossTitle ?? 'Mini-Chefe Regional',
            hp: Math.max(0, Math.ceil(activeMiniBoss.hp)),
            maxHp: Math.ceil(activeMiniBoss.maxHp),
            category: 'mini_chefe',
            modifiers: activeMiniBoss.modifiers ?? [],
            accentColor: activeMiniBoss.accentColor,
            shieldHp: activeMiniBoss.shieldHp ? Math.ceil(activeMiniBoss.shieldHp) : undefined,
            shieldMaxHp: activeMiniBoss.shieldMaxHp
              ? Math.ceil(activeMiniBoss.shieldMaxHp)
              : undefined,
          }
        : null,
      latestLootBanner: this.latestLootBanner ? { ...this.latestLootBanner } : null,
      bossDefeated: this.bossDefeated,
      coinsCollectedInMatch: this.coinsCollectedInMatch,
      activeEvolutions,
      isPaused: this.isPaused,
      pendingLevelUpChoices: this.pendingLevelUpChoices,
      autoLevelNotice: this.autoLevelNotice ? { ...this.autoLevelNotice } : null,
      fps: this.lastFps,
      expedition,
      campaignStage: this.campaignStageDef
        ? (() => {
            const st = this.campaignStageDef;
            const ch = CAMPAIGN_CHAPTER_MAP[st.chapterId];
            const allyObj = this.campaignStageObjects.find((o) => o.kind === 'protect_ally');
            return {
              stageId: st.id,
              chapterId: st.chapterId,
              chapterTitle: ch.title,
              stageName: st.name,
              difficulty: this.campaignDifficulty,
              objectiveType: st.objectiveType,
              objectiveLabel: st.objectiveLabel,
              objectiveProgress: this.campaignObjectiveProgress,
              objectiveTarget: st.objectiveTarget,
              objectiveCompleted: this.campaignObjectiveCompleted,
              sideQuestTitle: st.sideQuestTitle,
              sideQuestProgress: this.campaignSideQuestProgress,
              sideQuestTarget: st.sideQuestTarget,
              sideQuestCompleted: this.campaignSideQuestCompleted,
              secretAreaName: st.secretAreaName,
              secretAreaDiscovered: this.campaignSecretDiscovered,
              protectNpcHp: allyObj?.hp,
              protectNpcMaxHp: allyObj?.maxHp,
              waveCurrent:
                st.objectiveType === 'survive_waves' || st.objectiveType === 'protect_npc'
                  ? Math.max(1, this.campaignWaveIndex)
                  : undefined,
              waveTotal:
                st.objectiveType === 'survive_waves'
                  ? st.objectiveTarget
                  : st.objectiveType === 'protect_npc'
                    ? 3
                    : undefined,
              materialsCollected: Object.values(this.campaignMaterialsEarned).reduce(
                (acc, m) => acc + m.quantity,
                0
              ),
              activeDialogue: this.campaignDialogueQueue[0] ?? null,
              dialogueQueueCount: this.campaignDialogueQueue.length,
              stageNotice: this.campaignStageNotice,
              stageNoticeTimerSec: this.campaignStageNoticeTimerSec,
            };
          })()
        : null,
      companion: companionHud,
      dragonMount: dragonMountHud,
      openWorld: {
        chestsOpened: this.chests.filter((c) => c.opened).length,
        chestsTotal: this.chests.length,
        npc: this.worldNpc
          ? {
              name: this.worldNpc.name,
              title: this.worldNpc.title,
              greeting: this.worldNpc.greeting,
              loreText: this.worldNpc.loreText,
              nearby:
                Math.hypot(this.player.x - this.worldNpc.x, this.player.y - this.worldNpc.y) <= 115,
              quest: { ...this.worldNpc.quest },
            }
          : null,
        portal: this.worldPortal
          ? {
              name: this.worldPortal.name,
              active: this.worldPortal.active,
              engaged: this.worldPortal.engaged,
              cleared: this.worldPortal.cleared,
              nearby:
                this.worldPortal.active &&
                !this.worldPortal.engaged &&
                !this.worldPortal.cleared &&
                Math.hypot(this.player.x - this.worldPortal.x, this.player.y - this.worldPortal.y) <=
                  125,
              remainingEnemies: this.worldPortal.trialEnemyIds.size,
            }
          : null,
        worldEvent: this.activeWorldEvent ? { ...this.activeWorldEvent } : null,
        worldNotice: this.worldNotice,
        worldNoticeTimerSec: this.worldNoticeTimerSec,
        rareElitesAlive: this.enemies.filter((e) => e.isRareElite).length,
      },
      pendingEggDiscovery: this.pendingEggDiscovery,
    };
  }
}
