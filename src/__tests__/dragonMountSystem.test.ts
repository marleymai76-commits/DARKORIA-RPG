import { describe, expect, it } from 'vitest';
import {
  DRAGON_MOUNT_PROFILES,
  evaluateMountAreaRules,
  getAll49MapMountCompatibility,
  getDragonMountTierPerks,
  isDragonMountUnlocked,
} from '../data/dragonMount';
import { HERO_MAP } from '../data/heroes';
import {
  DEFAULT_PREMIUM_PRODUCTS,
  isAllowedPremiumProduct,
} from '../data/premiumEconomy';
import { WORLD_MAP_TILES } from '../data/worldMap';
import { DarkoriaEngine } from '../game/engine';
import { createDefaultProfile, normalizeProfile } from '../services/storage';
import { DragonId, GameSettings, NetworkInputCommand } from '../types/game';

const ALL_DRAGON_IDS: DragonId[] = ['ignar', 'glacius', 'sylvara', 'noxar', 'aetherion'];

function createTestSettings(overrides?: Partial<GameSettings>): GameSettings {
  const base = createDefaultProfile().settings;
  return {
    ...base,
    sfxEnabled: false,
    bgmEnabled: false,
    autoGlideEnabled: true,
    ...overrides,
  };
}

function makeInput(overrides?: Partial<NetworkInputCommand>): NetworkInputCommand {
  return {
    tick: 1,
    playerId: 'mount_test_player',
    moveX: 0,
    moveY: 0,
    castSpecial: false,
    ...overrides,
  };
}

function stepFrames(
  engine: DarkoriaEngine,
  frames: number,
  dt: number,
  inputOrFactory: Partial<NetworkInputCommand> | ((frame: number) => Partial<NetworkInputCommand>)
): void {
  for (let i = 0; i < frames; i++) {
    if (engine.pendingLevelUpChoices && engine.pendingLevelUpChoices.length > 0) {
      engine.selectEvolution(engine.pendingLevelUpChoices[0].id);
    }
    const patch = typeof inputOrFactory === 'function' ? inputOrFactory(i) : inputOrFactory;
    engine.step(dt, makeInput({ tick: i + 1, ...patch }));
  }
}

function mountAndSettle(engine: DarkoriaEngine): void {
  engine.step(0.016, makeInput({ toggleMount: true }));
  stepFrames(engine, 16, 0.02, {});
}

describe('DARKORIA — Sistema Completo de Montaria, Voo e Jornada Dracônica', () => {
  it('desbloqueia montaria apenas no estágio Adulto (Nv.21+) e aplica bônus em Ancestral e Lendário nos 5 dragões', () => {
    for (const dragonId of ALL_DRAGON_IDS) {
      expect(DRAGON_MOUNT_PROFILES[dragonId]).toBeDefined();
      expect(isDragonMountUnlocked(1)).toBe(false);
      expect(isDragonMountUnlocked(10)).toBe(false);
      expect(isDragonMountUnlocked(11)).toBe(false);
      expect(isDragonMountUnlocked(20)).toBe(false);
      expect(isDragonMountUnlocked(21)).toBe(true);
      expect(isDragonMountUnlocked(31)).toBe(true);
      expect(isDragonMountUnlocked(41)).toBe(true);

      const filhote = getDragonMountTierPerks(1);
      const jovem = getDragonMountTierPerks(15);
      const adulto = getDragonMountTierPerks(21);
      const ancestral = getDragonMountTierPerks(31);
      const lendario = getDragonMountTierPerks(45);

      expect(filhote.mountUnlocked).toBe(false);
      expect(jovem.mountUnlocked).toBe(false);
      expect(adulto.mountUnlocked).toBe(true);
      expect(adulto.ancestralUpgradeUnlocked).toBe(false);
      expect(adulto.legendaryVisualUnlocked).toBe(false);

      expect(ancestral.ancestralUpgradeUnlocked).toBe(true);
      expect(ancestral.speedMultiplier).toBeGreaterThan(adulto.speedMultiplier);
      expect(ancestral.staminaMultiplier).toBeGreaterThan(adulto.staminaMultiplier);

      expect(lendario.legendaryVisualUnlocked).toBe(true);
      expect(lendario.maxAltitudeMultiplier).toBeGreaterThan(ancestral.maxAltitudeMultiplier);
      expect(lendario.skillPowerMultiplier).toBeGreaterThan(ancestral.skillPowerMultiplier);
    }
  });

  it('bloqueia tentativa de montar em Filhote e Jovem no motor e permite no Adulto+', () => {
    const kaelStats = HERO_MAP.kael.baseStats;

    for (const lockedLevel of [1, 15]) {
      const eng = new DarkoriaEngine({
        heroId: 'kael',
        mapId: 'cursed_forest',
        effectiveStats: { ...kaelStats },
        settings: createTestSettings(),
        activeDragon: { dragonId: 'ignar', level: lockedLevel },
      });

      eng.step(0.016, makeInput({ toggleMount: true }));
      expect(eng.isPlayerMounted()).toBe(false);
      expect(eng.getHudSnapshot().dragonMount?.unlocked).toBe(false);
      expect(eng.getHudSnapshot().dragonMount?.mounted).toBe(false);
    }

    const adultEng = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...kaelStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'ignar', level: 21 },
    });

    mountAndSettle(adultEng);
    expect(adultEng.isPlayerMounted()).toBe(true);
    expect(adultEng.companion?.mountPhase).toBe('mounted_ground');
    expect(adultEng.getHudSnapshot().dragonMount?.unlocked).toBe(true);
    expect(adultEng.getHudSnapshot().dragonMount?.mode).toBe('ground');
  });

  it('executa o ciclo completo terrestre -> decolagem -> voo -> subida -> planagem -> boost -> exaustão/pouso seguro -> desmontar', () => {
    const engine = new DarkoriaEngine({
      heroId: 'lunara',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.lunara.baseStats },
      settings: createTestSettings({ autoGlideEnabled: true }),
      activeDragon: { dragonId: 'aetherion', level: 42 },
    });
    engine.obstacles = [];

    // 1. Montar em solo
    mountAndSettle(engine);
    expect(engine.isPlayerMounted()).toBe(true);
    expect(engine.companion?.mountPhase).toBe('mounted_ground');

    // 2. Decolar
    engine.step(0.016, makeInput({ mountTakeoff: true }));
    stepFrames(engine, 35, 0.02, { moveX: 1, altitudeDelta: 1 });
    expect(engine.isPlayerAirborneMounted()).toBe(true);
    expect(engine.companion!.mountAltitude).toBeGreaterThanOrEqual(70);

    // 3. Planagem suave quando solta altitudeDelta
    stepFrames(engine, 25, 0.02, { moveX: 1, altitudeDelta: 0 });
    expect(engine.companion?.mountPhase).toBe('gliding');
    expect(Number.isFinite(engine.player.x)).toBe(true);
    expect(Number.isFinite(engine.player.y)).toBe(true);
    expect(Number.isFinite(engine.companion!.mountAltitude)).toBe(true);

    // 4. Boost drena stamina e pouso seguro automático ocorre ao esgotar vigor
    const staminaBeforeBoost = engine.companion!.mountStamina ?? 0;
    stepFrames(engine, 20, 0.04, { moveX: 0.7, moveY: 0.7, mountBoost: true });
    expect(engine.companion!.mountStamina ?? 0).toBeLessThan(staminaBeforeBoost);

    // Esgotar vigor restante durante voo com turbo ativo -> pouso automático seguro
    if (engine.companion) {
      engine.companion.mountStamina = 3.0;
    }
    stepFrames(engine, 120, 0.03, { moveX: 0.5, mountBoost: true });
    expect(engine.isPlayerAirborneMounted()).toBe(false);
    expect(engine.companion?.mountAltitude ?? 0).toBe(0);
    expect(engine.companion?.mountPhase).toBe('mounted_ground');

    // 5. Desmontar em segurança
    engine.step(0.016, makeInput({ toggleMount: true }));
    expect(engine.isPlayerMounted()).toBe(false);
  });

  it('impede desmontagem instantânea no ar: inicia pouso seguro antes de concluir desmontagem', () => {
    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.kael.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'glacius', level: 28 },
    });
    engine.obstacles = [];

    mountAndSettle(engine);
    engine.step(0.016, makeInput({ mountTakeoff: true }));
    stepFrames(engine, 25, 0.02, { moveX: 1, altitudeDelta: 1 });
    expect(engine.isPlayerAirborneMounted()).toBe(true);

    // Pousar mantendo montaria (H) permanece montado no solo
    engine.step(0.016, makeInput({ mountLand: true }));
    expect(engine.companion?.mountPhase).toBe('landing');
    stepFrames(engine, 90, 0.03, {});
    expect(engine.companion?.mountAltitude ?? 0).toBe(0);
    expect(engine.companion?.mountPhase).toBe('mounted_ground');

    // Pressionar desmontar (C) no ar inicia pouso gradual e só desmonta ao tocar o chão
    engine.step(0.016, makeInput({ mountTakeoff: true }));
    stepFrames(engine, 25, 0.02, { moveX: 1, altitudeDelta: 1 });
    expect(engine.isPlayerAirborneMounted()).toBe(true);

    engine.step(0.016, makeInput({ toggleMount: true }));
    expect(engine.companion?.mountPhase).toBe('landing');
    expect(engine.isPlayerMounted()).toBe(true);

    stepFrames(engine, 90, 0.03, {});
    expect(engine.companion?.mountAltitude ?? 0).toBe(0);
    expect(engine.companion?.mountPhase).toBe('dismounted');
    expect(engine.isPlayerMounted()).toBe(false);
  });

  it('respeita limites da arena, supera obstáculos baixos no ar e bloqueia picos altos (variant 2)', () => {
    const openTile = WORLD_MAP_TILES.find((t) => t.coords.x === 1 && t.coords.y === 0)!;
    const engine = new DarkoriaEngine({
      heroId: 'ryker',
      mapId: openTile.mapId,
      effectiveStats: { ...HERO_MAP.ryker.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'sylvara', level: 35 },
      isOpenWorld: true,
      openWorldTile: openTile,
    });

    const obsY = engine.player.y;
    const lowX = engine.player.x + 80;
    const lowObstacle = { x: lowX, y: obsY, radius: 34, variant: 0 };
    engine.obstacles = [lowObstacle];

    mountAndSettle(engine);
    engine.step(0.016, makeInput({ mountTakeoff: true }));
    stepFrames(engine, 40, 0.02, { altitudeDelta: 1 });
    expect(engine.companion!.mountAltitude).toBeGreaterThanOrEqual(
      DRAGON_MOUNT_PROFILES.sylvara.obstacleClearanceAltitude
    );

    // Sobrevoa obstáculo baixo sem travar
    stepFrames(engine, 25, 0.02, { moveX: 1 });
    expect(engine.player.x).toBeGreaterThan(lowX);

    // Pico alto (variant 2) ainda bloqueia passagem aérea
    const spireX = engine.player.x + 75;
    engine.obstacles = [{ x: spireX, y: engine.player.y, radius: 36, variant: 2 }];
    stepFrames(engine, 30, 0.02, { moveX: 1 });
    expect(engine.player.x).toBeLessThan(spireX);
    expect(engine.player.x).toBeLessThanOrEqual(engine.worldSize - engine.player.radius);
  });

  it('monta em qualquer lugar: Zona Segura [0,0], Masmorras e todos os mapas (Arena PvP só terrestre) e cobre todos os 49 mapas 7x7', () => {
    const compat49 = getAll49MapMountCompatibility();
    expect(compat49.length).toBe(49);

    const hub = compat49.find((entry) => entry.coordsKey === '0,0');
    expect(hub?.rules.canMount).toBe(true);
    expect(hub?.rules.canFly).toBe(true);
    expect(hub?.rules.canUseMountedCombat).toBe(true);

    const wildTiles = compat49.filter((entry) => entry.coordsKey !== '0,0');
    expect(wildTiles.length).toBe(48);
    for (const wild of wildTiles) {
      expect(wild.rules.canMount).toBe(true);
      expect(wild.rules.canFly).toBe(true);
    }

    const dungeonRules = evaluateMountAreaRules({ mapId: 'deep_dungeon', isDungeon: true });
    expect(dungeonRules.canMount).toBe(true);
    expect(dungeonRules.canFly).toBe(true);
    expect(dungeonRules.canUseMountedCombat).toBe(true);
    expect(dungeonRules.autoDismountOnEnter).toBe(false);

    const pvpRules = evaluateMountAreaRules({ mapId: 'cursed_forest', isPvpArena: true });
    expect(pvpRules.canMount).toBe(true);
    expect(pvpRules.canFly).toBe(false);
    expect(pvpRules.canUseMountedCombat).toBe(false);

    // Regra do dono: montar/voar em qualquer lugar, inclusive Zona Segura
    const hubTile = WORLD_MAP_TILES.find((t) => t.coords.x === 0 && t.coords.y === 0)!;
    const hubEngine = new DarkoriaEngine({
      heroId: 'theron',
      mapId: hubTile.mapId,
      effectiveStats: { ...HERO_MAP.theron.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'ignar', level: 32 },
      isSafeZone: true,
      isOpenWorld: true,
      openWorldTile: hubTile,
      initialMountState: { mounted: true, mode: 'air', altitude: 140 },
    });
    expect(hubEngine.isPlayerMounted()).toBe(true);
    expect(hubEngine.isPlayerAirborneMounted()).toBe(true);
    expect(hubEngine.companion?.mountAltitude ?? 0).toBeGreaterThan(0);
  });

  it('fluxo inteiro na masmorra: montar, voar, atacar montado, pousar e apear', () => {
    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'deep_dungeon',
      effectiveStats: { ...HERO_MAP.kael.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'ignar', level: 32 },
    });
    engine.obstacles = [];
    mountAndSettle(engine);
    expect(engine.companion?.mountPhase).toBe('mounted_ground');
    engine.step(0.016, makeInput({ mountTakeoff: true }));
    stepFrames(engine, 35, 0.02, { moveX: 1, altitudeDelta: 1 });
    expect(engine.isPlayerAirborneMounted()).toBe(true);
    const cdBefore = engine.companion?.mountAttackCooldown ?? 0;
    engine.step(0.016, makeInput({ mountAttack: true }));
    stepFrames(engine, 5, 0.02, { mountAttack: true });
    expect(engine.companion?.mountAttackCooldown ?? 0).toBeGreaterThan(cdBefore);
    engine.step(0.016, makeInput({ mountLand: true }));
    stepFrames(engine, 120, 0.03, {});
    expect(engine.companion?.mountPhase).toBe('mounted_ground');
    engine.step(0.016, makeInput({ toggleMount: true }));
    expect(engine.isPlayerMounted()).toBe(false);
  });

  it('executa as habilidades especiais exclusivas de montaria para todos os 5 dragões', () => {
    for (const dragonId of ALL_DRAGON_IDS) {
      const engine = new DarkoriaEngine({
        heroId: 'morvan',
        mapId: 'cursed_forest',
        effectiveStats: { ...HERO_MAP.morvan.baseStats },
        settings: createTestSettings(),
        activeDragon: { dragonId, level: 34 },
      });
      engine.obstacles = [];
      engine.enemies = [
        {
          id: 901,
          kind: 'monster',
          name: 'Dummy',
          x: engine.player.x + 80,
          y: engine.player.y,
          vx: 0,
          vy: 0,
          radius: 18,
          hp: 500,
          maxHp: 500,
          damage: 0,
          speed: 0,
          xpValue: 10,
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
        },
      ];

      mountAndSettle(engine);
      const beforeStamina = engine.companion!.mountStamina ?? 0;
      engine.step(0.016, makeInput({ mountSkill: true }));

      expect(engine.companion!.mountSkillCooldown ?? 0).toBeGreaterThan(0);
      if (dragonId === 'aetherion') {
        expect(engine.player.shieldTimer).toBeGreaterThan(0);
      } else {
        expect(engine.companion!.mountStamina ?? 0).toBeLessThan(beforeStamina);
      }
      expect(engine.getHudSnapshot().dragonMount?.mountSkillName).toBe(
        DRAGON_MOUNT_PROFILES[dragonId].specialSkill.name
      );
    }
  });

  it('mantém loja de Diamantes 100% estética para montarias e preserva saves antigos retrocompatíveis', () => {
    const mountShopCosmetics = DEFAULT_PREMIUM_PRODUCTS.filter((p) =>
      [
        'mount_saddle',
        'mount_armor',
        'mount_flight_vfx',
        'mount_landing_vfx',
        'mount_rider_style',
      ].includes(p.utilityType)
    );
    expect(mountShopCosmetics.length).toBeGreaterThanOrEqual(5);
    for (const item of mountShopCosmetics) {
      expect(isAllowedPremiumProduct(item).ok).toBe(true);
    }

    // Garante que tentativa de vender desbloqueio de montaria ou evolução por diamantes é rejeitada
    expect(
      isAllowedPremiumProduct({
        id: 'illegal_mount_skip',
        name: 'Desbloqueio Instantâneo de Dragão Adulto',
        description: 'Pula evolução do dragão Ignar para montar imediatamente.',
        utilityType: 'mount_appearance',
      }).ok
    ).toBe(false);

    // Save legado sem campos novos de montaria é normalizado sem perder níveis/dragões
    const legacy = createDefaultProfile();
    legacy.coins = 7777;
    legacy.campaign.dragons.ignar.unlocked = true;
    legacy.campaign.dragons.ignar.level = 25;
    delete legacy.settings.mountClusterOffsetX;
    delete legacy.settings.mountClusterOffsetY;
    delete legacy.settings.autoGlideEnabled;

    const normalized = normalizeProfile(legacy);
    expect(normalized.coins).toBe(7777);
    expect(normalized.campaign.dragons.ignar.level).toBe(25);
    expect(normalized.settings.mountClusterOffsetX).toBe(0);
    expect(normalized.settings.mountClusterOffsetY).toBe(0);
    expect(normalized.settings.autoGlideEnabled).toBe(true);
  });
});
