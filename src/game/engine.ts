import {
  DRAGON_EGG_MAP,
  DRAGON_SKILLS_MAP,
  getDragonEffectiveStats,
  getDragonEvolutionStage,
  getDragonHeroSynergy,
  normalizeDragonTraining,
} from '../data/dragons';
import { BIOME_MONSTER_POOLS, BOSS_MAP, MONSTER_MAP, MONSTERS } from '../data/enemies';
import { EVOLUTIONS } from '../data/evolutions';
import { ENCHANTMENT_COLORS } from '../data/equipment';
import { HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import { REGIONAL_WORLD_CONFIG } from '../data/worldEvents';
import {
  BOSS_CATEGORY_BY_ID,
  EGG_GUARDIAN_MECHANICS,
  ELITE_MODIFIER_META,
  ENEMY_CATEGORY_META,
  getLootRarityColor,
  MINI_BOSS_BY_MAP,
  rollEliteModifiers,
  rollVillainLoot,
} from '../data/villains';
import { audioEngine } from '../services/audio';
import {
  BossDefinition,
  BossId,
  CampaignRegionId,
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
  HeroStats,
  HudSnapshot,
  ItemRarity,
  MapDefinition,
  MatchLootDrop,
  MatchResult,
  MonsterTypeId,
  NetworkInputCommand,
  WorldEventHudState,
  WorldQuestHudState,
} from '../types/game';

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
  slowTimer: number;
  poisonTimer: number;
  poisonDps: number;
  poisonTickAccum: number;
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
}

export interface ProjectileEntity {
  id: number;
  fromPlayer: boolean;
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
  public readonly worldSize = 2200;
  public readonly hero: HeroDefinition;
  public readonly map: MapDefinition;
  public readonly bossDef: BossDefinition;
  public settings: GameSettings;

  public tick = 0;
  public elapsedSec = 0;
  public totalDurationSec: number;
  public readonly isSurvivalMode: boolean;
  public readonly weaponEnchantment: EquipmentEnchantment | null;
  public readonly skillCooldownMultiplier: number;
  private readonly dungeonKeysCount: number;
  public survivalWave = 1;
  public bossSpawnAtSec: number;
  public bossWarningSec = 0;
  public bossSpawned = false;
  public bossDefeated = false;

  public player: PlayerEntity;
  public obstacles: Obstacle[] = [];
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
  public dodgeMaxCooldown = 2.4;
  public dodgeActiveTimer = 0;
  private dodgeVx = 0;
  private dodgeVy = 0;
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

  private nextEntityId = 1;
  private spawnTimer = 0.6;
  private passiveRegenTimer = 0;
  private lastFps = 60;
  private eggAlreadyOwned = false;
  private eggServerVerified = false;
  private eggVerificationSignature?: string;
  private latestClueTitle: string | null = null;
  private latestClueText: string | null = null;
  private latestNotice: string | null = null;
  private noticeTimerSec = 0;
  private onFinishCallback?: (result: MatchResult) => void;
  private onClueCollectedCallback?: (regionId: CampaignRegionId, clueIndex: number) => void;
  private onGuardianDefeatedCallback?: (regionId: CampaignRegionId) => void;
  private onEggCollectedCallback?: (
    regionId: CampaignRegionId,
    eggId: DragonId,
    cluesFound: number[]
  ) => void;

  constructor(options: {
    heroId: HeroDefinition['id'];
    mapId: MapDefinition['id'];
    effectiveStats: HeroStats;
    settings: GameSettings;
    activeDragon?: {
      dragonId: DragonId;
      level: number;
      training?: Partial<DragonTrainingStats>;
    } | null;
    eggAlreadyOwned?: boolean;
    isSurvivalMode?: boolean;
    weaponEnchantment?: EquipmentEnchantment | null;
    skillCooldownMultiplier?: number;
    dungeonKeysCount?: number;
    onClueCollected?: (regionId: CampaignRegionId, clueIndex: number) => void;
    onGuardianDefeated?: (regionId: CampaignRegionId) => void;
    onEggCollected?: (
      regionId: CampaignRegionId,
      eggId: DragonId,
      cluesFound: number[]
    ) => void;
    onFinish?: (result: MatchResult) => void;
  }) {
    this.hero = HERO_MAP[options.heroId];
    this.map = MAP_LOOKUP[options.mapId];
    this.bossDef = BOSS_MAP[this.map.bossId];
    this.settings = options.settings;
    this.isSurvivalMode = Boolean(options.isSurvivalMode);
    this.weaponEnchantment = options.weaponEnchantment ?? null;
    this.skillCooldownMultiplier = Math.max(0.5, Math.min(1, options.skillCooldownMultiplier ?? 1));
    this.dungeonKeysCount = Math.max(0, options.dungeonKeysCount ?? 0);
    this.totalDurationSec = options.settings.matchDurationSec;
    this.bossSpawnAtSec = this.isSurvivalMode
      ? 120
      : Math.round(this.totalDurationSec * 0.48);
    this.miniBossSpawnAtSec = this.isSurvivalMode
      ? 35
      : Math.max(22, Math.round(this.totalDurationSec * 0.24));
    this.eggAlreadyOwned = Boolean(options.eggAlreadyOwned);
    this.onClueCollectedCallback = options.onClueCollected;
    this.onGuardianDefeatedCallback = options.onGuardianDefeated;
    this.onEggCollectedCallback = options.onEggCollected;
    this.onFinishCallback = options.onFinish;

    const center = this.worldSize / 2;
    const st = options.effectiveStats;

    this.player = {
      x: center,
      y: center,
      vx: 0,
      vy: 0,
      radius: 21,
      facingAngle: 0,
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

    this.dodgeMaxCooldown =
      this.hero.id === 'ryker' ? 1.85 : this.hero.id === 'lunara' ? 2.15 : 2.45;
    this.skillCooldowns = [0, 0, 0, 0];
    this.ultimateCharge = 45;

    this.cameraX = center;
    this.cameraY = center;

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
      this.companion = {
        dragonId: options.activeDragon.dragonId,
        level: options.activeDragon.level,
        x: center - 72,
        y: center - 48,
        vx: 0,
        vy: 0,
        facingAngle: 0,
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
      };
    }

    this.generateObstacles();
    if (this.map.isCampaignRegion && this.map.eggId) {
      this.setupCampaignExpedition(this.map.eggId);
    }
    this.setupOpenWorld();

    for (let i = 0; i < 6; i++) {
      this.spawnMonster(true);
    }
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
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * 2 * i) / 4 + Math.random() * 0.4;
      const sx = Math.max(120, Math.min(this.worldSize - 120, portal.x + Math.cos(a) * 125));
      const sy = Math.max(120, Math.min(this.worldSize - 120, portal.y + Math.sin(a) * 125));
      const type = biomePool[i % biomePool.length];
      const spawned = this.spawnMonster(false, type, sx, sy);
      spawned.isPortalTrialEnemy = true;
      portal.trialEnemyIds.add(spawned.id);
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

  private pushWorldNotice(text: string, duration = 4.8): void {
    this.worldNotice = text;
    this.worldNoticeTimerSec = duration;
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
    const difficultyMult = 1 + (this.map.rewardMultiplier - 1) * 0.55;
    const timeScale = 1 + (this.elapsedSec / this.totalDurationSec) * 0.9;
    const catMeta = ENEMY_CATEGORY_META.elite;
    const hp = Math.round(def.hp * difficultyMult * timeScale * catMeta.hpMult);
    const dmg = Math.round(def.damage * difficultyMult * catMeta.damageMult);
    const modifiers = rollEliteModifiers(2);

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
      speed: Math.round(def.speed * 1.1),
      xpValue: Math.round(def.xpValue * catMeta.xpMult),
      facingAngle: 0,
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: '#F59E0B',
      accentColor: '#FDE047',
      glowColor: '#FBBF24',
      behavior: def.behavior,
      actionTimer: 1.2,
      secondaryTimer: 0,
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
    };

    this.applyModifierSpawnStats(elite);
    this.enemies.push(elite);
    this.spawnRing(x, y, 16, 150, '#FDE047', 0.58, 5);
    this.spawnBurst(x, y, '#FBBF24', 14);
    return elite;
  }

  private spawnMiniBoss(forceRepeatedWave = false): void {
    if (this.miniBossSpawned && !forceRepeatedWave) return;
    this.miniBossSpawned = true;
    const mbDef = MINI_BOSS_BY_MAP[this.map.id];
    const baseDef = MONSTER_MAP[mbDef.monsterType];
    const catMeta = ENEMY_CATEGORY_META.mini_chefe;
    const difficultyMult = 1 + (this.map.rewardMultiplier - 1) * 0.6;
    const survivalScale = this.isSurvivalMode
      ? 1 + (this.survivalWave - 1) * 0.36
      : 1 + (this.elapsedSec / this.totalDurationSec) * 0.7;

    const angle = Math.random() * Math.PI * 2;
    const x = Math.max(180, Math.min(this.worldSize - 180, this.player.x + Math.cos(angle) * 400));
    const y = Math.max(180, Math.min(this.worldSize - 180, this.player.y + Math.sin(angle) * 400));

    const hp = Math.round(baseDef.hp * difficultyMult * survivalScale * catMeta.hpMult);
    const dmg = Math.round(
      baseDef.damage *
        difficultyMult *
        (this.isSurvivalMode ? 1 + (this.survivalWave - 1) * 0.22 : 1) *
        catMeta.damageMult
    );
    const modifiers = rollEliteModifiers(2, mbDef.preferredModifiers);

    const miniBoss: EnemyEntity = {
      id: this.nextEntityId++,
      kind: 'monster',
      enemyCategory: 'mini_chefe',
      modifiers,
      tacticalRole: 'protector',
      flankSign: 1,
      dodgeCooldown: 0,
      modifierPulseTimer: 2.8,
      miniBossTitle: mbDef.title,
      summonType: mbDef.summonType,
      isRareElite: true,
      monsterType: baseDef.id,
      name: mbDef.name,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: Math.round(baseDef.radius * catMeta.radiusMult),
      hp,
      maxHp: hp,
      damage: dmg,
      speed: Math.round(baseDef.speed * 1.05),
      xpValue: Math.round(baseDef.xpValue * catMeta.xpMult),
      facingAngle: Math.atan2(this.player.y - y, this.player.x - x),
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: mbDef.primaryColor,
      accentColor: mbDef.accentColor,
      glowColor: mbDef.accentColor,
      behavior: baseDef.behavior,
      actionTimer: 2.2,
      secondaryTimer: 5.5,
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
    };

    this.applyModifierSpawnStats(miniBoss);
    this.enemies.push(miniBoss);
    this.spawnRing(x, y, 20, 210, mbDef.accentColor, 0.7, 7);
    this.spawnBurst(x, y, mbDef.accentColor, 22);
    this.triggerShake(0.32, 8);
    audioEngine.playRareSpawn();
    this.pushWorldNotice(
      `MINI-CHEFE DESPERTOU: ${mbDef.name} (${modifiers.map((m) => ELITE_MODIFIER_META[m].label).join(' · ')})!`,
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
      }
    }

    // 2. Arcane Dungeon Portal Activation (unlocks after 22s of exploration)
    if (this.worldPortal) {
      if (!this.worldPortal.active && this.elapsedSec >= 22) {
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

    // 3. Dynamic World Event 1: Rare Elite Creature Spawn (~34s)
    if (!this.rareEventTriggered && this.elapsedSec >= 34) {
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

    // 4. Dynamic World Event 2: Darkoria Invasion Surge (~78s)
    if (!this.invasionEventTriggered && this.elapsedSec >= 78 && this.totalDurationSec >= 120) {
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
    const center = this.worldSize / 2;
    const count = 24;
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
    while (this.obstacles.length < count && attempts < 300) {
      attempts++;
      const x = 180 + nextRand() * (this.worldSize - 360);
      const y = 180 + nextRand() * (this.worldSize - 360);
      const radius = 26 + nextRand() * 20;

      if (Math.hypot(x - center, y - center) < 260) continue;

      let overlaps = false;
      for (const obs of this.obstacles) {
        if (Math.hypot(x - obs.x, y - obs.y) < radius + obs.radius + 115) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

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
  }

  public step(rawDt: number, input: NetworkInputCommand): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.lastFps = Math.round(this.lastFps * 0.9 + (1 / Math.max(0.004, rawDt)) * 0.1);

    if (this.isPaused || this.isFinished || this.pendingLevelUpChoices || this.pendingEggDiscovery) {
      return;
    }

    this.tick++;
    this.elapsedSec += dt;
    if (this.noticeTimerSec > 0) {
      this.noticeTimerSec = Math.max(0, this.noticeTimerSec - dt);
    }
    if (this.autoLevelNotice) {
      this.autoLevelNotice.timerSec = Math.max(0, this.autoLevelNotice.timerSec - dt);
      if (this.autoLevelNotice.timerSec <= 0) {
        this.autoLevelNotice = null;
      }
    }

    if (!this.isSurvivalMode && this.elapsedSec >= this.totalDurationSec) {
      this.finishMatch(true, 'survived');
      return;
    }

    // Survival Mode: Progressive wave & mini-boss escalation every 60 seconds
    if (this.isSurvivalMode) {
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

    if (!this.miniBossSpawned && this.elapsedSec >= this.miniBossSpawnAtSec) {
      this.spawnMiniBoss(false);
    }

    if (!this.bossSpawned && this.elapsedSec >= this.bossSpawnAtSec - 3) {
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
    this.updateExpedition(dt);
    this.updateOpenWorld(dt);
    this.updateSpawner(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateTelegraphs(dt);
    this.updatePickups(dt);
    this.updateVisualEffects(dt);

    const lerp = Math.min(1, dt * 8.5);
    this.cameraX += (this.player.x - this.cameraX) * lerp;
    this.cameraY += (this.player.y - this.cameraY) * lerp;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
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
    const hp = Math.round(mech.baseHp * difficultyMult);
    const dmg = Math.round(mech.baseDamage * difficultyMult);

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
      xpValue: 260,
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
    };

    this.applyModifierSpawnStats(guardian);
    this.enemies.push(guardian);

    this.bossPhaseBannerTimerSec = 2.6;
    this.spawnRing(sx, sy, 20, 210, def.primaryColor, 0.68, 7);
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
    const speedFactor = Math.max(1, stats.flightSpeed / 290);
    comp.wingPhase += dt * (1.35 * speedFactor);

    // Smooth aerial orbital hover following the hero (faster follow with Velocidade training)
    const orbitAngle = this.elapsedSec * (1.1 + speedFactor * 0.14) + Math.PI * 0.72;
    const desiredX = p.x + Math.cos(orbitAngle) * 76;
    const desiredY = p.y + Math.sin(orbitAngle) * 76;
    const dx = desiredX - comp.x;
    const dy = desiredY - comp.y;
    const followRate = Math.min(1, dt * (6.2 * speedFactor));
    comp.vx = (dx * followRate) / Math.max(0.001, dt);
    comp.vy = (dy * followRate) / Math.max(0.001, dt);
    comp.x += dx * followRate;
    comp.y += dy * followRate;

    const nearest = this.findNearestEnemy(comp.x, comp.y, 430);
    if (nearest) {
      comp.facingAngle = Math.atan2(nearest.y - comp.y, nearest.x - comp.x);
    } else if (Math.hypot(p.vx, p.vy) > 12) {
      comp.facingAngle = Math.atan2(p.vy, p.vx);
    }

    // 1. Companion Dragon Auto-Attack
    comp.attackTimer -= dt;
    if (comp.attackTimer <= 0 && nearest) {
      comp.attackTimer = stats.attackCooldown;
      comp.attackAnimTimer = 0.28;
      const a = Math.atan2(nearest.y - comp.y, nearest.x - comp.x);
      const baseCrit =
        comp.dragonId === 'noxar' && comp.level >= 3 ? 0.34 : isElder ? 0.26 : 0.14;
      const isCrit = Math.random() < Math.min(0.85, baseCrit + stats.critChanceBonus);
      const dmg = Math.round(stats.attackDamage * (isCrit ? 1.65 : 1));
      this.spawnProjectile({
        fromPlayer: true,
        x: comp.x + Math.cos(a) * 18,
        y: comp.y + Math.sin(a) * 18,
        vx: Math.cos(a) * 580,
        vy: Math.sin(a) * 580,
        radius: isLegendary ? 13 : isElder ? 12 : 10,
        damage: dmg,
        isCrit,
        color: def.primaryColor,
        glowColor: def.glowColor,
        life: 0.95,
        pierce: comp.dragonId === 'glacius' && comp.level >= 3 ? 2 : isElder ? 2 : 1,
        splashRadius:
          comp.dragonId === 'ignar'
            ? Math.round((isElder ? 74 : 58) * stats.elementalAreaMultiplier)
            : 0,
        homing: true,
        style: 'orb',
      });
    }

    // 2. Tick all 3 Companion Skill Cooldowns independently
    for (let i = 0; i < 3; i++) {
      comp.skillCooldowns[i] = Math.max(-1.0, comp.skillCooldowns[i] - dt);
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
    } else if (nearest || needsSupport) {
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

      const bondMult = manualCast ? 1.35 : 1.0;
      const areaMult = stats.elementalAreaMultiplier * (isLegendary ? 1.15 : isElder ? 1.08 : 1);
      const protMult = stats.protectionMultiplier;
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
          for (const e of [...this.enemies]) {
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
          const burnDps = Math.round(stats.elementalPower * 0.9 * bondMult);
          for (const e of [...this.enemies]) {
            const dist = Math.hypot(e.x - p.x, e.y - p.y);
            if (dist <= radius + e.radius) {
              const ang = Math.atan2(e.y - p.y, e.x - p.x);
              e.poisonTimer = Math.max(e.poisonTimer, 3.6 * stats.elementalAreaMultiplier);
              e.poisonDps = Math.max(e.poisonDps, burnDps);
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
          const meteorTargets = [...this.enemies]
            .sort(
              (a, b) =>
                Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)
            )
            .slice(0, 3);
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
            for (const e of [...this.enemies]) {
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
          for (const e of [...this.enemies]) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              e.slowTimer = Math.max(e.slowTimer, 3.1 * stats.elementalAreaMultiplier * (manualCast ? 1.25 : 1));
              this.damageEnemy(e, Math.round(stats.attackDamage * 1.55 * bondMult), manualCast, 0, 0);
            }
          }
        } else if (castSlotIdx === 1) {
          // Skill 2: Lanças de Geada (5 homing piercing frost lances)
          this.addFloatingText(comp.x, comp.y - 28, `${calloutPrefix}LANÇAS DE GEADA!`, '#7DD3FC', 1.1);
          const targets = [...this.enemies]
            .sort((a, b) => Math.hypot(a.x - comp.x, a.y - comp.y) - Math.hypot(b.x - comp.x, b.y - comp.y))
            .slice(0, 5);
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
          for (const e of [...this.enemies]) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              e.slowTimer = Math.max(e.slowTimer, 5.2 * stats.elementalAreaMultiplier);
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
          const targets = [...this.enemies]
            .sort((a, b) => Math.hypot(a.x - comp.x, a.y - comp.y) - Math.hypot(b.x - comp.x, b.y - comp.y))
            .slice(0, isElder ? 5 : 3);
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
          for (const e of [...this.enemies]) {
            const dist = Math.hypot(e.x - tx, e.y - ty);
            if (dist <= radius + e.radius) {
              // Pull enemies toward rift center
              e.x += (tx - e.x) * 0.35;
              e.y += (ty - e.y) * 0.35;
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
          const poisonDps = Math.round(stats.elementalPower * 0.85 * bondMult);
          for (const e of [...this.enemies]) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              e.poisonTimer = Math.max(e.poisonTimer, 4.4 * stats.elementalAreaMultiplier);
              e.poisonDps = Math.max(e.poisonDps, poisonDps);
              this.damageEnemy(e, Math.round(stats.attackDamage * 0.95 * bondMult), false, 0, 0);
            }
          }
        } else if (castSlotIdx === 1) {
          // Skill 2: Raízes Aprisionadoras (heavy slow + strong poison)
          const radius = Math.round(265 * areaMult);
          this.spawnRing(p.x, p.y, 18, radius, '#34D399', 0.55, 6);
          this.spawnBurst(p.x, p.y, '#10B981', 22);
          this.addFloatingText(p.x, p.y - 34, `${calloutPrefix}RAÍZES APRISIONADORAS!`, '#34D399', 1.1);
          const poisonDps = Math.round(stats.elementalPower * 1.15 * bondMult);
          for (const e of [...this.enemies]) {
            if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
              e.slowTimer = Math.max(e.slowTimer, 4.0 * stats.elementalAreaMultiplier);
              e.poisonTimer = Math.max(e.poisonTimer, 5.0 * stats.elementalAreaMultiplier);
              e.poisonDps = Math.max(e.poisonDps, poisonDps);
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
          const targets = [...this.enemies]
            .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
            .slice(0, isElder ? 6 : 4);
          for (const t of targets) {
            const bossBonus = t.kind === 'boss' ? 1.35 : 1.0;
            const dmg = Math.round(stats.attackDamage * 1.95 * bossBonus * bondMult);
            this.spawnRing(t.x, t.y, 10, 86, '#FDE68A', 0.35, 4);
            this.damageEnemy(t, dmg, true, 0, 0);
          }
        } else if (castSlotIdx === 1) {
          // Skill 2: Raios Solares (5 celestial light pillars on closest enemies)
          this.addFloatingText(comp.x, comp.y - 28, `${calloutPrefix}RAIOS SOLARES!`, '#FDE047', 1.1);
          const targets = [...this.enemies]
            .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
            .slice(0, 5);
          const pillarRad = Math.round(105 * areaMult);
          for (const t of targets) {
            this.spawnRing(t.x, t.y, 12, pillarRad, '#FDE047', 0.42, 6);
            this.spawnBurst(t.x, t.y, '#FEF08A', 14);
            for (const e of [...this.enemies]) {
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
          for (const e of [...this.enemies]) {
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
        for (const e of [...this.enemies]) {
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

  private updatePlayer(dt: number, input: NetworkInputCommand): void {
    const p = this.player;

    let mx = input.moveX;
    let my = input.moveY;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    // Cooldowns, loot banner & player elemental debuffs
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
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
    // Passive ultimate charge trickle (+2.4%/s)
    if (this.ultimateCharge < 100) {
      this.ultimateCharge = Math.min(100, this.ultimateCharge + dt * 2.4);
    }
    // Combo decay timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
        this.basicComboStep = 1;
      }
    }

    // Tactical Dodge / Dash with i-frames
    if (input.dodge && this.dodgeCooldown <= 0 && this.dodgeActiveTimer <= 0) {
      const dashAngle = len > 0.12 ? Math.atan2(my, mx) : p.facingAngle;
      const dashSpeed = p.moveSpeed * 3.05;
      this.dodgeVx = Math.cos(dashAngle) * dashSpeed;
      this.dodgeVy = Math.sin(dashAngle) * dashSpeed;
      this.dodgeActiveTimer = 0.22;
      this.dodgeCooldown = this.dodgeMaxCooldown;
      p.iFrames = Math.max(p.iFrames, 0.34);
      p.facingAngle = dashAngle;
      audioEngine.playDodge();
      this.spawnBurst(p.x, p.y, this.hero.accentColor, 10);
      this.spawnRing(p.x, p.y, 12, 64, this.hero.secondaryColor, 0.24, 3);

      // Detect Perfect Dodge (dodging inside or right next to an active telegraph or enemy attack)
      const nearDanger =
        this.telegraphs.some((t) => Math.hypot(p.x - t.x, p.y - t.y) <= t.radius + 40) ||
        this.enemies.some((e) => Math.hypot(p.x - e.x, p.y - e.y) <= e.radius + 78);
      if (nearDanger) {
        this.ultimateCharge = Math.min(100, this.ultimateCharge + 10);
        this.addFloatingText(p.x, p.y - 36, 'ESQUIVA PERFEITA!', '#38BDF8', 1.08);
      } else {
        this.addFloatingText(p.x, p.y - 32, 'ESQUIVA', '#E2E8F0', 0.88);
      }
    }

    if (this.dodgeActiveTimer > 0) {
      this.dodgeActiveTimer = Math.max(0, this.dodgeActiveTimer - dt);
      p.vx = this.dodgeVx;
      p.vy = this.dodgeVy;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (Math.random() < 0.65) {
        this.particles.push({
          x: p.x,
          y: p.y,
          vx: -p.vx * 0.12,
          vy: -p.vy * 0.12,
          size: 5.5,
          color: this.hero.accentColor,
          life: 0.2,
          maxLife: 0.2,
        });
      }
    } else {
      const slowFactor = this.playerSlowTimer > 0 ? 0.56 : 1.0;
      p.vx = mx * p.moveSpeed * slowFactor;
      p.vy = my * p.moveSpeed * slowFactor;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    if (len > 0.08 && this.dodgeActiveTimer <= 0) {
      p.walkPhase += dt * (9 + p.moveSpeed * 0.02);
      if (p.swingAnimTimer <= 0) {
        p.facingAngle = Math.atan2(my, mx);
      }
    }

    this.resolveWorldAndObstacleCollision(p);

    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    if (p.iFrames > 0) p.iFrames = Math.max(0, p.iFrames - dt);
    if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.invulnerableTimer > 0) p.invulnerableTimer = Math.max(0, p.invulnerableTimer - dt);
    if (p.stealthTimer > 0) p.stealthTimer = Math.max(0, p.stealthTimer - dt);
    if (p.swingAnimTimer > 0) p.swingAnimTimer = Math.max(0, p.swingAnimTimer - dt);
    if (p.specialCooldown > 0) p.specialCooldown = Math.max(0, p.specialCooldown - dt);

    if (this.hero.id === 'theron' && p.hp < p.maxHp) {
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

    if (requestedSkill) {
      this.castSkillSlot(requestedSkill);
    }

    // Attack Timer (supports both manual Basic Attack button/hold and fluid ARPG auto-attack)
    p.attackTimer -= dt;
    if (p.attackTimer <= 0) {
      const target = this.findNearestEnemy(p.x, p.y, p.range);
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
    };
    this.performAutoAttack(dummyTarget);
  }

  private performAutoAttack(target: EnemyEntity): void {
    const p = this.player;
    const angle = Math.atan2(target.y - p.y, target.x - p.x);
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

    const comboMult = this.getComboMultiplier() * (isFinisher ? 1.38 : 1.0);
    const rollDamage = (mult = 1) => {
      const stealthCritBonus = p.stealthTimer > 0 ? 0.35 : 0;
      const finisherCritBonus = isFinisher ? 0.14 : 0;
      const isCrit =
        Math.random() < Math.min(0.98, p.critChance + stealthCritBonus + finisherCritBonus);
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

      for (const enemy of [...this.enemies]) {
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
        pierce: archetype === 'ranged_arrow' ? 1 : 0,
        splashRadius: archetype === 'magic_orb' ? 68 : 0,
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

    const power = p.specialPowerMult * this.getComboMultiplier();
    const nearest = this.findNearestEnemy(p.x, p.y, 520);
    const aimAngle = nearest ? Math.atan2(nearest.y - p.y, nearest.x - p.x) : p.facingAngle;
    p.facingAngle = aimAngle;
    p.swingAngle = aimAngle;

    this.addFloatingText(
      p.x,
      p.y - 38,
      `${skillDef.name.toUpperCase()}!`,
      skillDef.color,
      slot === 4 ? 1.24 : 1.02
    );

    const heroId = this.hero.id;

    // --- KAEL (Guerreiro — Lâmina da Vigília) ---
    if (heroId === 'kael') {
      if (slot === 1) {
        // Corte Rúnico: forward lunge + piercing golden wave
        p.x += Math.cos(aimAngle) * 75;
        p.y += Math.sin(aimAngle) * 75;
        this.resolveWorldAndObstacleCollision(p);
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
        for (const e of [...this.enemies]) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 178 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            if (Math.abs(this.normalizeAngle(a - aimAngle)) <= 1.15 || d < 52) {
              this.damageEnemy(e, Math.round(p.damage * 2.1 * power), true, Math.cos(a) * 180, Math.sin(a) * 180);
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
        for (const e of [...this.enemies]) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 188 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.slowTimer = Math.max(e.slowTimer, 2.2);
            this.damageEnemy(e, Math.round(p.damage * 1.65 * power), false, Math.cos(a) * 280, Math.sin(a) * 280);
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
        for (const e of [...this.enemies]) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 204 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            this.damageEnemy(e, Math.round(p.damage * 2.75 * power), true, Math.cos(a) * 260, Math.sin(a) * 260);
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
        for (const e of [...this.enemies]) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 295 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            this.damageEnemy(e, Math.round(p.damage * 4.2 * power), true, Math.cos(a) * 340, Math.sin(a) * 340);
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
        p.x -= Math.cos(aimAngle) * 115;
        p.y -= Math.sin(aimAngle) * 115;
        this.resolveWorldAndObstacleCollision(p);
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
        for (const e of [...this.enemies]) {
          if (Math.hypot(e.x - cx, e.y - cy) <= 265 + e.radius) {
            e.slowTimer = Math.max(e.slowTimer, 3.2);
            this.damageEnemy(e, Math.round(p.damage * 4.0 * power), true, 0, 0);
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
            splashRadius: 85,
            homing: true,
            style: 'orb',
          });
        }
      } else if (slot === 2) {
        // Explosão Arcana: Circular violet shockwave + knockback + slow
        this.spawnRing(p.x, p.y, 18, 225, '#A855F7', 0.42, 6);
        this.spawnBurst(p.x, p.y, '#C084FC', 20);
        for (const e of [...this.enemies]) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 228 + e.radius) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.slowTimer = Math.max(e.slowTimer, 2.8);
            this.damageEnemy(e, Math.round(p.damage * 2.2 * power), false, Math.cos(a) * 240, Math.sin(a) * 240);
          }
        }
      } else if (slot === 3) {
        // Tempestade Sombria: 6 spiraling homing orbs
        this.spawnRing(p.x, p.y, 18, 160, '#9333EA', 0.4, 5);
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
            splashRadius: 78,
            homing: true,
            style: 'orb',
          });
        }
      } else {
        // SUPREMA — Apocalipse do Oráculo: Gravity pull + massive void detonation
        this.spawnRing(p.x, p.y, 280, 35, '#9333EA', 0.45, 7);
        this.spawnRing(p.x, p.y, 24, 305, '#E879F9', 0.56, 7);
        this.spawnBurst(p.x, p.y, '#C084FC', 30);
        for (const e of [...this.enemies]) {
          const dx = p.x - e.x;
          const dy = p.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 305 + e.radius) {
            if (e.kind === 'monster' && dist > 60) {
              e.x += (dx / dist) * 85;
              e.y += (dy / dist) * 85;
            }
            this.damageEnemy(e, Math.round(p.damage * 4.35 * power), true, 0, 0);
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
        p.x += Math.cos(aimAngle) * 125;
        p.y += Math.sin(aimAngle) * 125;
        this.resolveWorldAndObstacleCollision(p);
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
        for (const e of [...this.enemies]) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= 172 + e.radius) {
            this.damageEnemy(e, Math.round(p.damage * 2.4 * power), true, 0, 0);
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
        p.x = destX;
        p.y = destY;
        this.resolveWorldAndObstacleCollision(p);
        this.spawnRing(p.x, p.y, 20, 265, '#EF4444', 0.48, 7);
        this.spawnRing(p.x, p.y, 28, 210, '#9333EA', 0.4, 5);
        for (const e of [...this.enemies]) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= 265 + e.radius) {
            this.damageEnemy(e, Math.round(p.damage * 4.4 * power), true, 0, 0);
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
      for (const e of [...this.enemies]) {
        if (Math.hypot(e.x - sx, e.y - sy) <= 160 + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 2.5);
          this.damageEnemy(e, Math.round(p.damage * 2.25 * power), true, Math.cos(aimAngle) * 200, Math.sin(aimAngle) * 200);
        }
      }
    } else if (slot === 2) {
      // Voto de Luz: Heal 22% HP + repelling holy ring
      const healAmount = Math.round(p.maxHp * 0.22);
      p.hp = Math.min(p.maxHp, p.hp + healAmount);
      p.shieldTimer = Math.max(p.shieldTimer, 2.5);
      this.spawnRing(p.x, p.y, 16, 185, '#4ADE80', 0.42, 6);
      this.addFloatingText(p.x, p.y - 54, `+${healAmount} HP`, '#4ADE80', 1.1);
      for (const e of [...this.enemies]) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d <= 185 + e.radius) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, Math.round(p.damage * 1.6 * power), false, Math.cos(a) * 260, Math.sin(a) * 260);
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
      // SUPREMA — Égide Sagrada
      const healAmount = Math.round(p.maxHp * 0.35 * Math.min(1.4, power));
      p.hp = Math.min(p.maxHp, p.hp + healAmount);
      p.invulnerableTimer = Math.max(p.invulnerableTimer, 3.0);
      p.shieldTimer = Math.max(p.shieldTimer, 3.5);
      this.spawnRing(p.x, p.y, 20, 285, '#F59E0B', 0.54, 8);
      this.spawnRing(p.x, p.y, 30, 220, '#FEF08A', 0.42, 6);
      this.addFloatingText(p.x, p.y - 58, `+${healAmount} HP`, '#4ADE80', 1.15);
      for (const e of [...this.enemies]) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d <= 285 + e.radius) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, Math.round(p.damage * 3.85 * power), true, Math.cos(a) * 340, Math.sin(a) * 340);
        }
      }
    }
  }

  private updateSpawner(dt: number): void {
    const baseMaxEntities = this.settings.performanceMode === 'mobile_eco' ? 26 : 42;
    const maxEntities = this.isSurvivalMode
      ? Math.min(58, baseMaxEntities + (this.survivalWave - 1) * 3)
      : baseMaxEntities;
    const progress = this.isSurvivalMode
      ? Math.min(1.6, this.elapsedSec / 240)
      : this.elapsedSec / this.totalDurationSec;
    const invasionMult = this.activeWorldEvent?.kind === 'invasion' ? 0.68 : 1;
    const interval = Math.max(0.36, (1.85 - progress * 1.1) * invasionMult);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < maxEntities) {
      this.spawnTimer = interval;
      const packSize =
        this.activeWorldEvent?.kind === 'invasion'
          ? 3
          : this.isSurvivalMode
            ? Math.min(4, 1 + Math.floor(this.survivalWave / 2))
            : progress > 0.6
              ? 3
              : progress > 0.25
                ? 2
                : 1;
      for (let i = 0; i < packSize; i++) {
        if (this.enemies.length < maxEntities) {
          this.spawnMonster(false);
        }
      }
    }
  }

  private spawnMonster(
    nearStart: boolean,
    forcedType?: MonsterTypeId,
    forcedX?: number,
    forcedY?: number
  ): EnemyEntity {
    const difficultyMult = 1 + (this.map.rewardMultiplier - 1) * 0.55;
    const timeScale = this.isSurvivalMode
      ? 1 + (this.survivalWave - 1) * 0.35 + ((this.elapsedSec % 60) / 60) * 0.22
      : 1 + (this.elapsedSec / this.totalDurationSec) * 0.95;

    let def = forcedType ? MONSTER_MAP[forcedType] : null;
    if (!def) {
      const scaledElapsed = this.isSurvivalMode
        ? Math.min(140, this.elapsedSec * 0.85)
        : (this.elapsedSec / this.totalDurationSec) * 110;
      const biomeIds = BIOME_MONSTER_POOLS[this.map.id];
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
      const angle = Math.random() * Math.PI * 2;
      const dist = nearStart ? 320 + Math.random() * 140 : 460 + Math.random() * 210;
      x = Math.max(80, Math.min(this.worldSize - 80, this.player.x + Math.cos(angle) * dist));
      y = Math.max(80, Math.min(this.worldSize - 80, this.player.y + Math.sin(angle) * dist));
    }

    // Natural Elite promotion after 14% match elapsed (~14% chance, scales up in Survival)
    const activeElites = this.enemies.filter((e) => e.enemyCategory === 'elite').length;
    const maxActiveElites = this.isSurvivalMode ? Math.min(7, 3 + this.survivalWave) : 4;
    const eliteChance = this.isSurvivalMode
      ? Math.min(0.32, 0.14 + (this.survivalWave - 1) * 0.03)
      : 0.14;
    const shouldPromoteElite =
      !nearStart &&
      !forcedType &&
      (this.isSurvivalMode ? this.elapsedSec >= 20 : this.elapsedSec >= this.totalDurationSec * 0.14) &&
      activeElites < maxActiveElites &&
      Math.random() < eliteChance;

    const category: EnemyCategory = shouldPromoteElite ? 'elite' : 'comum';
    const catMeta = ENEMY_CATEGORY_META[category];
    const modifiers = shouldPromoteElite
      ? rollEliteModifiers(Math.random() < 0.4 ? 2 : 1)
      : [];

    const hp = Math.round(def.hp * difficultyMult * timeScale * catMeta.hpMult);
    const dmg = Math.round(def.damage * difficultyMult * (0.9 + timeScale * 0.25) * catMeta.damageMult);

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
      name: shouldPromoteElite ? `${def.name} Elite` : def.name,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: Math.round(def.radius * catMeta.radiusMult),
      hp,
      maxHp: hp,
      damage: dmg,
      speed: def.speed,
      xpValue: Math.round(def.xpValue * catMeta.xpMult),
      facingAngle: 0,
      walkPhase: Math.random() * Math.PI * 2,
      hitFlashTimer: 0,
      primaryColor: shouldPromoteElite ? '#0EA5E9' : def.primaryColor,
      accentColor: shouldPromoteElite ? '#38BDF8' : def.accentColor,
      glowColor: shouldPromoteElite ? '#38BDF8' : undefined,
      behavior: def.behavior,
      actionTimer: 1.4 + Math.random() * 1.4,
      secondaryTimer: 0,
      chargeVx: 0,
      chargeVy: 0,
      chargeTimer: 0,
      bossAttackIndex: 0,
      slowTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonTickAccum: 0,
    };
    this.applyModifierSpawnStats(entity);
    this.enemies.push(entity);
    return entity;
  }

  private spawnBoss(forceRepeatedWave = false): void {
    if (this.bossSpawned && !forceRepeatedWave) return;
    this.bossSpawned = true;
    const b = this.bossDef;
    const category = BOSS_CATEGORY_BY_ID[b.id] ?? 'chefe_lendario';
    const catMeta = ENEMY_CATEGORY_META[category];
    const survivalBossMult = this.isSurvivalMode ? 1 + (this.survivalWave - 1) * 0.3 : 1;
    const difficultyMult = (1 + (this.map.rewardMultiplier - 1) * 0.65) * survivalBossMult;
    const angle = Math.random() * Math.PI * 2;
    const x = Math.max(
      180,
      Math.min(this.worldSize - 180, this.player.x + Math.cos(angle) * 420)
    );
    const y = Math.max(
      180,
      Math.min(this.worldSize - 180, this.player.y + Math.sin(angle) * 420)
    );
    const hp = Math.round(b.hp * difficultyMult * catMeta.hpMult);

    const thematicMod: EliteModifierId =
      b.id === 'drakor' || b.id === 'pyrox'
        ? 'flamejante'
        : b.id === 'kryon' || b.id === 'vorax'
          ? 'congelante'
          : b.id === 'malgrath' || b.id === 'umbrax'
            ? 'sombrio'
            : b.id === 'thornax'
              ? 'venenoso'
              : 'blindado';
    const modifiers = rollEliteModifiers(category === 'chefe_lendario' ? 2 : 1, [thematicMod]);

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
      damage: Math.round(b.damage * difficultyMult * catMeta.damageMult),
      speed: b.speed,
      xpValue: Math.round(b.xpValue * catMeta.xpMult),
      facingAngle: Math.atan2(this.player.y - y, this.player.x - x),
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: b.primaryColor,
      accentColor: b.accentColor,
      glowColor: b.glowColor,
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
    };

    this.enemies.push(bossEntity);
    this.bossPhaseBannerTimerSec = 2.8;
    this.spawnRing(x, y, 25, 220, b.glowColor, 0.7, 7);
    this.triggerShake(0.45, 10);
    audioEngine.playBossWarning();
  }

  private updateEnemies(dt: number): void {
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e) continue;
      if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);

      // Poison DoT from Sylvara companion dragon
      if (e.poisonTimer > 0) {
        e.poisonTimer = Math.max(0, e.poisonTimer - dt);
        e.poisonTickAccum += dt;
        if (e.poisonTickAccum >= 0.6) {
          e.poisonTickAccum = 0;
          const tickDmg = Math.max(4, Math.round(e.poisonDps * 0.6));
          this.damageEnemy(e, tickDmg, false, 0, 0);
          if (e.hp <= 0) continue;
        }
      }

      if (e.dodgeCooldown && e.dodgeCooldown > 0) {
        e.dodgeCooldown = Math.max(0, e.dodgeCooldown - dt);
      }
      if (e.vanishTimer && e.vanishTimer > 0) {
        e.vanishTimer = Math.max(0, e.vanishTimer - dt);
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
            e.x = Math.max(90, Math.min(this.worldSize - 90, p.x + Math.cos(behindAng) * 86));
            e.y = Math.max(90, Math.min(this.worldSize - 90, p.y + Math.sin(behindAng) * 86));
            this.spawnRing(e.x, e.y, 12, 68, '#A855F7', 0.3, 4);
          }
        }
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const dirX = dx / dist;
      const dirY = dy / dist;
      e.facingAngle = Math.atan2(dy, dx);
      const slowMult = e.slowTimer > 0 ? 0.45 : 1.0;
      const stealthMult = p.stealthTimer > 0 && e.kind !== 'boss' && !e.isEggGuardian ? 0.35 : 1.0;
      const effDt = dt * slowMult * stealthMult;
      e.walkPhase += effDt * 7;

      if (e.kind === 'boss') {
        this.updateBossAI(e, dt * slowMult, dist, dirX, dirY);
      } else if (e.isEggGuardian && e.eggGuardianId) {
        this.updateEggGuardianAI(e, dt * slowMult, dist, dirX, dirY);
      } else {
        this.updateMonsterAI(e, effDt, dist, dirX, dirY);
      }

      this.resolveWorldAndObstacleCollision(e);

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
        }
      }

      const touchDist = Math.hypot(p.x - e.x, p.y - e.y);
      if (touchDist < p.radius + e.radius - 2 && !(e.vanishTimer && e.vanishTimer > 0)) {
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
      e.x += e.chargeVx * dt;
      e.y += e.chargeVy * dt;
      return;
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
            color: e.accentColor,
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
        e.x += (dirX * 105) + (perpX * 42);
        e.y += (dirY * 105) + (perpY * 42);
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
      g.x += g.chargeVx * dt;
      g.y += g.chargeVy * dt;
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
    const phaseSpeedMult = phase === 3 ? 1.32 : phase === 2 ? 1.18 : 1.0;
    const phaseCdMult = phase === 3 ? 0.72 : phase === 2 ? 0.84 : 1.0;

    if (boss.chargeTimer > 0) {
      boss.chargeTimer -= dt;
      boss.x += boss.chargeVx * dt;
      boss.y += boss.chargeVy * dt;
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

      if (boss.bossId === 'drakor' || boss.bossId === 'pyrox' || boss.bossId === 'solaris') {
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
          if (dist <= t.radius + p.radius * 0.5 && diff <= t.coneArc * 0.55) {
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
        const target = this.findNearestEnemy(proj.x, proj.y, 260, proj.hitEnemyIds);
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

      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      let blocked =
        proj.x < 10 ||
        proj.y < 10 ||
        proj.x > this.worldSize - 10 ||
        proj.y > this.worldSize - 10;

      if (!blocked) {
        for (const obs of this.obstacles) {
          if (Math.hypot(proj.x - obs.x, proj.y - obs.y) < obs.radius + proj.radius * 0.6) {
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
        for (const enemy of [...this.enemies]) {
          if (proj.hitEnemyIds.has(enemy.id)) continue;
          const dist = Math.hypot(enemy.x - proj.x, enemy.y - proj.y);
          if (dist <= enemy.radius + proj.radius) {
            proj.hitEnemyIds.add(enemy.id);
            const kbAngle = Math.atan2(proj.vy, proj.vx);
            this.damageEnemy(
              enemy,
              proj.damage,
              proj.isCrit,
              Math.cos(kbAngle) * 70,
              Math.sin(kbAngle) * 70,
              true
            );

            if (proj.splashRadius > 0) {
              this.spawnRing(proj.x, proj.y, 12, proj.splashRadius, proj.color, 0.25, 3);
              for (const other of [...this.enemies]) {
                if (other.id === enemy.id) continue;
                if (Math.hypot(other.x - proj.x, other.y - proj.y) <= proj.splashRadius) {
                  this.damageEnemy(other, Math.round(proj.damage * 0.6), false, 0, 0);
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
        const dist = Math.hypot(p.x - proj.x, p.y - proj.y);
        if (dist <= p.radius + proj.radius) {
          this.damagePlayer(proj.damage);
          this.spawnBurst(proj.x, proj.y, proj.color, 6);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    isCrit: boolean,
    knockX: number,
    knockY: number,
    isHeroDirectHit = false
  ): void {
    const idx = this.enemies.findIndex((item) => item.id === enemy.id);
    if (idx === -1) return;

    // Noxar Guardian vanished state is untargetable
    if (enemy.vanishTimer && enemy.vanishTimer > 0) return;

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
      this.spawnBurst(enemy.x, enemy.y, '#A855F7', 8);
      this.addFloatingText(enemy.x, enemy.y - enemy.radius - 10, 'ESQUIVOU!', '#C084FC', 0.92);
      return;
    }

    // Blindado Modifier armor reduction (32%)
    let finalAmount = amount;
    if (enemy.modifiers?.includes('blindado')) {
      finalAmount = Math.max(1, Math.round(finalAmount * (1 - (ELITE_MODIFIER_META.blindado.armorBonus ?? 0.32))));
    }

    // Elemental Weapon Enchantment proc on direct hero weapon attacks
    if (isHeroDirectHit && this.weaponEnchantment) {
      const ench = this.weaponEnchantment;
      const elemMult = ench.element === 'fogo' ? 0.65 : ench.element === 'natureza' || ench.element === 'vampirico' ? 0.42 : 0.52;
      const elemBonus = Math.max(2, Math.round(finalAmount * ench.bonusPct * elemMult));
      finalAmount += elemBonus;
      const elemColor = ENCHANTMENT_COLORS[ench.element] ?? '#FBBF24';
      this.spawnBurst(enemy.x, enemy.y, elemColor, 4);
      if (ench.element === 'gelo') {
        enemy.slowTimer = Math.max(enemy.slowTimer, 1.8);
      } else if (ench.element === 'natureza' || ench.element === 'vampirico') {
        const leach = Math.max(1, Math.min(5, Math.round(elemBonus * 0.35)));
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + leach);
      }
    }

    // Aetherion Guardian / Magic Shield absorption
    if (enemy.shieldHp && enemy.shieldHp > 0) {
      const absorbed = Math.min(enemy.shieldHp, finalAmount);
      enemy.shieldHp -= absorbed;
      finalAmount -= absorbed;
      this.spawnRing(enemy.x, enemy.y, enemy.radius * 0.9, enemy.radius * 1.4, '#FDE047', 0.2, 3);
      if (enemy.shieldHp <= 0) {
        this.addFloatingText(enemy.x, enemy.y - enemy.radius - 18, 'ESCUDO QUEBRADO!', '#FEF08A', 1.15);
      }
      if (finalAmount <= 0) {
        enemy.hitFlashTimer = 0.08;
        this.addFloatingText(enemy.x, enemy.y - enemy.radius - 6, `ABSORVIDO`, '#FDE68A', 0.85);
        return;
      }
    }

    enemy.hp -= finalAmount;
    enemy.hitFlashTimer = 0.11;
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

    audioEngine.playHit(isCrit);
    if (this.settings.showDamageNumbers) {
      this.addFloatingText(
        enemy.x + (Math.random() - 0.5) * 18,
        enemy.y - enemy.radius - 6,
        isCrit ? `${finalAmount}!` : `${finalAmount}`,
        isCrit ? '#FDE047' : '#F8FAFC',
        isCrit ? 1.15 : 0.92
      );
    }

    this.spawnBurst(enemy.x, enemy.y, enemy.accentColor, isCrit ? 7 : 4);

    if (enemy.hp <= 0) {
      this.ultimateCharge = Math.min(100, this.ultimateCharge + (enemy.kind === 'boss' ? 35 : 5));
      this.handleEnemyKilled(enemy, idx);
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
      enemy.y - 46,
      `★ SAQUE ${bestDrop.rarity.toUpperCase()}: ${bestDrop.name}`,
      color,
      1.18
    );

    if (rarityOrder[bestDrop.rarity] >= 3 || bestDrop.kind === 'equipment') {
      this.latestLootBanner = {
        name: bestDrop.name,
        rarity: bestDrop.rarity,
        sourceName: enemy.name,
        timerSec: 4.5,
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
    if (enemy.enemyCategory === 'elite') {
      this.elitesDefeated++;
    } else if (enemy.enemyCategory === 'mini_chefe') {
      this.miniBossesDefeated++;
      const mbCoins = Math.round(115 * this.map.rewardMultiplier);
      this.coinsCollectedInMatch += mbCoins;
      this.gainXp(Math.round(210 * this.map.rewardMultiplier));
      this.ultimateCharge = Math.min(100, this.ultimateCharge + 28);
      audioEngine.playQuestComplete();
      this.pushWorldNotice(`MINI-CHEFE ABATIDO: ${enemy.name}! +${mbCoins} Ouro e Saque Épico!`, 5.2);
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
      this.bossDefeated = true;
      this.spawnRing(enemy.x, enemy.y, 20, 260, '#F59E0B', 0.6, 8);
      this.triggerShake(0.5, 12);
      this.coinsCollectedInMatch += 120;
      if (this.secretSanctum && this.secretSanctum.unlocked && !this.secretSanctum.guardianDefeated && this.dragonEggPickup && this.map.isCampaignRegion) {
        this.secretSanctum.guardianDefeated = true;
        this.dragonEggPickup.manifested = true;
        this.onGuardianDefeatedCallback?.(this.map.id as CampaignRegionId);
      }
      if (this.isSurvivalMode) {
        const healAmt = Math.round(this.player.maxHp * 0.25);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
        this.gainXp(Math.round(320 * this.map.rewardMultiplier));
        this.pushWorldNotice(
          `CHEFE ABATIDO (${enemy.name})! +120 Ouro, +${healAmt} HP — A sobrevivência continua!`,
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
      if (this.worldPortal.trialEnemyIds.size === 0) {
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
    const xpKind: PickupEntity['kind'] =
      enemy.xpValue >= 55 ? 'xp_epic' : enemy.xpValue >= 32 ? 'xp_rare' : 'xp_common';
    this.pickups.push({
      id: this.nextEntityId++,
      kind: xpKind,
      x: enemy.x,
      y: enemy.y,
      value: Math.round(enemy.xpValue * invasionBonus),
      bobPhase: Math.random() * Math.PI * 2,
      magnetized: false,
    });

    const def = enemy.monsterType ? MONSTER_MAP[enemy.monsterType] : null;
    if (Math.random() < (def?.coinDropChance ?? 0.35) * invasionBonus) {
      this.pickups.push({
        id: this.nextEntityId++,
        kind: 'coin',
        x: enemy.x + (Math.random() - 0.5) * 26,
        y: enemy.y + (Math.random() - 0.5) * 26,
        value: Math.round((4 + Math.random() * 5) * invasionBonus),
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

  private damagePlayer(rawDamage: number, attacker?: EnemyEntity): void {
    const p = this.player;
    if (p.iFrames > 0 || p.invulnerableTimer > 0 || this.isFinished) return;

    const shieldReduction = p.shieldTimer > 0 ? 0.4 : 0;
    const totalReduction = Math.min(0.82, p.armor + shieldReduction);
    const finalDmg = Math.max(1, Math.round(rawDamage * (1 - totalReduction)));

    p.hp = Math.max(0, p.hp - finalDmg);
    p.hitFlashTimer = 0.2;
    p.iFrames = 0.48;

    audioEngine.playPlayerHurt();
    this.triggerShake(0.18, 6);
    this.addFloatingText(p.x, p.y - 30, `-${finalDmg}`, '#EF4444', 1.05);

    if (attacker) {
      if (p.thornsRatio > 0) {
        const reflected = Math.max(4, Math.round(rawDamage * p.thornsRatio));
        this.damageEnemy(attacker, reflected, false, 0, 0);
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
    const p = this.player;
    p.xp += amount;

    if (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level += 1;
      p.xpToNext = this.getXpToNextLevel(p.level);
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.12));

      audioEngine.playLevelUp();
      this.spawnRing(p.x, p.y, 16, 140, '#F59E0B', 0.5, 6);

      const choices = this.rollEvolutionChoices();
      if (this.settings.autoLevelUp && choices.length > 0) {
        const best = this.pickBestAutoEvolution(choices);
        this.applyEvolution(best);
        this.autoLevelNotice = {
          level: p.level,
          evolutionName: best.name,
          summary: this.formatEvolutionSummary(best),
          accentColor: best.accentColor,
          timerSec: 3.8,
        };
        this.pendingLevelUpChoices = null;
      } else {
        this.pendingLevelUpChoices = choices;
      }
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
    const baseCoins =
      this.coinsCollectedInMatch +
      this.kills * 3 +
      this.player.level * 12 +
      (victory ? 120 : 35) +
      (this.bossDefeated ? 180 : 0);
    const coins = Math.round(baseCoins * mult);

    const crystals = Math.round(
      ((victory ? 10 : 2) +
        (this.bossDefeated ? 14 : 0) +
        Math.floor(this.kills / 18)) *
        mult
    );

    const accountXp = Math.round(
      (55 + this.kills * 4 + this.player.level * 16 + (this.bossDefeated ? 140 : 0)) * mult
    );
    const heroXp = Math.round(accountXp * 0.85);
    const cluesCollectedCount = this.clues.filter((c) => c.collected).length;
    const elementalEssence = Math.round(
      (12 + this.kills * 0.8 + cluesCollectedCount * 10 + (this.bossDefeated ? 35 : 0) + (victory ? 18 : 6)) *
        mult
    );
    const dragonXp = this.companion
      ? Math.round((45 + this.kills * 3 + (this.bossDefeated ? 95 : 0) + (victory ? 40 : 12)) * mult)
      : 0;
    const incubationGain = Math.round(
      14 +
        Math.min(45, this.kills * 1.1) +
        (this.bossDefeated ? 35 : 0) +
        (victory ? 22 : 8) +
        cluesCollectedCount * 6
    );

    const expeditionSummary =
      this.map.isCampaignRegion && this.map.eggId
        ? {
            regionId: this.map.id as CampaignRegionId,
            eggId: this.map.eggId,
            cluesFoundIndices: this.clues.filter((c) => c.collected).map((c) => c.index),
            dungeonUnlocked: Boolean(this.secretSanctum?.unlocked),
            guardianDefeated: Boolean(this.secretSanctum?.guardianDefeated),
            eggCollected: Boolean(this.dragonEggPickup?.collected),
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
        dragonXp,
        incubationGain,
      },
      lootDrops: [...this.lootDrops],
      expeditionSummary,
    };

    if (this.onFinishCallback) {
      this.onFinishCallback(result);
    }
  }

  private findNearestEnemy(
    x: number,
    y: number,
    maxRange: number,
    ignoreIds?: Set<number>
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxRange;

    for (const enemy of this.enemies) {
      if (ignoreIds?.has(enemy.id)) continue;
      const d = Math.hypot(enemy.x - x, enemy.y - y) - enemy.radius;
      if (d <= bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  private resolveWorldAndObstacleCollision(entity: {
    x: number;
    y: number;
    radius: number;
  }): void {
    const pad = entity.radius + 24;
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
    const maxParticles = this.settings.performanceMode === 'mobile_eco' ? 60 : 140;
    const adjusted =
      this.settings.performanceMode === 'mobile_eco' ? Math.ceil(count * 0.5) : count;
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
    this.floatingTexts.push({
      x,
      y,
      vy: -44,
      text,
      color,
      scale,
      life: 0.72,
      maxLife: 0.72,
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
            skills,
          };
        })()
      : null;

    const activeMainBoss = this.enemies.find((e) => e.kind === 'boss') ?? null;
    const activeGuardian = this.enemies.find((e) => e.isEggGuardian) ?? null;
    const featuredBoss = activeMainBoss ?? activeGuardian;
    const activeMiniBoss = this.enemies.find((e) => e.enemyCategory === 'mini_chefe') ?? null;

    const bossPhase: 1 | 2 | 3 = featuredBoss?.bossPhase ?? 1;
    const bossPhaseName =
      bossPhase === 3
        ? 'FASE III · COLAPSO FINAL'
        : bossPhase === 2
          ? 'FASE II · FÚRIA ARCANA'
          : featuredBoss?.isEggGuardian
            ? 'FASE I · GUARDIÃO DO OVO'
            : 'FASE I · DESPERTAR';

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
      companion: companionHud,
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
