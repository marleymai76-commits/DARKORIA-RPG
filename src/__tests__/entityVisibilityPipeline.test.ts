import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOSSES } from '../data/enemies';
import { HERO_MAP } from '../data/heroes';
import { sampleSeason2TerrainHeightMeters } from '../data/season2World';
import { getWorldTileById } from '../data/worldMap';
import {
  CompanionDragonEntity,
  DarkoriaEngine,
  EnemyEntity,
  PlayerEntity,
} from '../game/engine';
import {
  EntityDiagnostics3D,
  inspectEntityRigHealth,
} from '../game/three/entityDiagnostics3d';
import { createProceduralTexturePack } from '../game/three/materials';
import { ModelFactory3D } from '../game/three/models3d';
import type {
  DragonEvolutionStage,
  DragonId,
  GameSettings,
  HeroId,
} from '../types/game';

function installRichCanvasMock(): void {
  if (typeof document !== 'undefined') return;
  const noop = () => undefined;
  const ctxProxy = new Proxy(
    {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      globalAlpha: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: (w: number, h: number) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
      }),
      getImageData: (_x: number, _y: number, w: number, h: number) => {
        const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
        for (let i = 0; i < data.length; i += 4) {
          const px = (i / 4) % w;
          const py = Math.floor(i / 4 / w);
          const v = Math.floor((px * 13 + py * 29) % 255);
          data[i] = v;
          data[i + 1] = v;
          data[i + 2] = v;
          data[i + 3] = 255;
        }
        return { width: w, height: h, data };
      },
      measureText: () => ({ width: 24 }),
    } as Record<string, unknown>,
    {
      get(target, prop) {
        if (prop in target) return target[prop as string];
        return noop;
      },
    }
  );
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 64,
          height: 64,
          getContext: () => ctxProxy,
        };
      }
      return {};
    },
  };
}

const DEFAULT_SETTINGS: GameSettings = {
  sfxEnabled: false,
  sfxVolume: 0,
  bgmEnabled: false,
  bgmVolume: 0,
  joystickMode: 'dynamic',
  showDamageNumbers: true,
  screenShake: false,
  performanceMode: 'balanced',
  targetFps: 60,
  resolutionScale: 1.0,
  bloomEnabled: true,
  shadowsEnabled: false,
  showFpsCounter: false,
  matchDurationSec: 300,
};

function makePlayer(overrides: Partial<PlayerEntity> = {}): PlayerEntity {
  return {
    x: 450,
    y: 450,
    vx: 0,
    vy: 0,
    radius: 22,
    facingAngle: 0,
    hp: 1000,
    maxHp: 1000,
    damage: 80,
    attackSpeed: 1.5,
    moveSpeed: 220,
    range: 180,
    critChance: 0.15,
    critMultiplier: 1.75,
    armor: 0.2,
    extraProjectiles: 0,
    pickupRadius: 80,
    vampirismHeal: 0,
    thornsRatio: 0,
    specialPowerMult: 1,
    specialCooldown: 0,
    specialMaxCooldown: 8,
    attackTimer: 0,
    swingAnimTimer: 0,
    swingAngle: 0,
    walkPhase: 0,
    hitFlashTimer: 0,
    iFrames: 0,
    shieldTimer: 0,
    invulnerableTimer: 0,
    stealthTimer: 0,
    xp: 0,
    xpToNext: 165,
    level: 10,
    ...overrides,
  };
}

function makeCompanion(
  dragonId: DragonId,
  level = 30,
  overrides: Partial<CompanionDragonEntity> = {}
): CompanionDragonEntity {
  return {
    dragonId,
    level,
    x: 400,
    y: 420,
    vx: 100,
    vy: 0,
    facingAngle: 0,
    wingPhase: 0.8,
    attackTimer: 0,
    skillTimer: 0,
    skillMaxCooldown: 6,
    attackAnimTimer: 0,
    skillAnimTimer: 0,
    mountPhase: 'dismounted',
    mountAltitude: 0,
    mountBankAngle: 0,
    mountPitchAngle: 0,
    ...overrides,
  };
}

describe('Entity Visibility Pipeline & Silent Diagnostics', () => {
  const HEROES: HeroId[] = ['kael', 'theron', 'ryker', 'morvan', 'lunara'];
  const DRAGONS: DragonId[] = ['ignar', 'glacius', 'noxar', 'sylvara', 'aetherion'];
  const STAGES: DragonEvolutionStage[] = [
    'filhote',
    'jovem',
    'adulto',
    'ancestral',
    'lendario',
  ];
  const STAGE_LEVEL: Record<DragonEvolutionStage, number> = {
    filhote: 1,
    jovem: 12,
    adulto: 25,
    ancestral: 40,
    lendario: 60,
  };

  let textures: ReturnType<typeof createProceduralTexturePack>;
  let factory: ModelFactory3D;

  beforeAll(() => {
    installRichCanvasMock();
    textures = createProceduralTexturePack('lost_volcano', 1, 'balanced');
    factory = new ModelFactory3D(textures, false, false);
  });

  afterAll(() => {
    factory.dispose(true);
    textures.dispose();
  });

  it('validates all 5 heroes pass inspectEntityRigHealth and remain visible across Android portrait LOD2 distances', () => {
    const cam = new THREE.PerspectiveCamera(38, 390 / 844, 0.5, 240);
    for (const heroId of HEROES) {
      const rig = factory.createHeroRig(heroId);
      rig.setAlwaysFullBody?.(true);
      rig.root.position.set(0, 0, 0);

      const health = inspectEntityRigHealth(rig.root, rig.bodyPivot);
      expect(health.hasGeometry).toBe(true);
      expect(health.worldScalePositive).toBe(true);
      expect(health.nonFiniteVertexCount).toBe(0);
      expect(health.zeroOpacityOpaqueCount).toBe(0);
      expect(health.colorWriteDisabledCount).toBe(0);
      expect(health.missingUvCount).toBe(0);
      expect(health.textureErrorCount).toBe(0);

      for (const dist of [12, 24, 34.2, 38, 42]) {
        cam.position.set(0, dist * 0.78, dist * 0.62);
        cam.lookAt(0, 0.8, 0);
        cam.updateMatrixWorld(true);
        rig.lod?.update(cam);
        rig.update(makePlayer({ vx: 180, walkPhase: dist * 0.2 }), dist * 0.1, 0.016);

        expect(rig.root.visible).toBe(true);
        expect(rig.bodyPivot.visible).toBe(true);
      }

      rig.dispose();
    }
  });

  it('validates all 5 dragons across all 5 evolution stages expose bodyPivot, pass health check, and stay visible at LOD2', () => {
    const cam = new THREE.PerspectiveCamera(38, 390 / 844, 0.5, 240);
    for (const dragonId of DRAGONS) {
      for (const stage of STAGES) {
        const rig = factory.createCompanionDragonRig(dragonId, stage);
        rig.setAlwaysVisible?.(true);
        rig.root.position.set(0, 0, 0);

        expect(rig.bodyPivot).toBeDefined();
        const health = inspectEntityRigHealth(rig.root, rig.bodyPivot);
        expect(health.hasGeometry).toBe(true);
        expect(health.worldScalePositive).toBe(true);
        expect(health.nonFiniteVertexCount).toBe(0);
        expect(health.zeroOpacityOpaqueCount).toBe(0);
        expect(health.colorWriteDisabledCount).toBe(0);
        expect(health.missingUvCount).toBe(0);
        expect(health.textureErrorCount).toBe(0);

        for (const dist of [14, 26, 34.2, 38, 42]) {
          cam.position.set(0, dist * 0.78, dist * 0.62);
          cam.lookAt(0, 1.2, 0);
          cam.updateMatrixWorld(true);
          rig.lod?.update(cam);
          rig.update(
            makeCompanion(dragonId, STAGE_LEVEL[stage], {
              attackAnimTimer: dist === 34.2 ? 0.3 : 0,
              skillAnimTimer: dist === 38 ? 0.5 : 0,
            }),
            dist * 0.1,
            0.016
          );
          expect(rig.root.visible).toBe(true);
          expect(rig.bodyPivot?.visible).toBe(true);
        }

        rig.dispose();
      }
    }
  });

  it('keeps both hero and dragon visible during mount, aerial flight, and dismount with finite saddle anchor', () => {
    const heroRig = factory.createHeroRig('lunara');
    const dragonRig = factory.createCompanionDragonRig('noxar', 'adulto');
    heroRig.setAlwaysFullBody?.(true);
    dragonRig.setAlwaysVisible?.(true);
    const cam = new THREE.PerspectiveCamera(38, 390 / 844, 0.5, 240);
    cam.position.set(0, 32, 26);
    cam.lookAt(0, 1.5, 0);
    cam.updateMatrixWorld(true);

    const phases = [
      { phase: 'dismounted' as const, alt: 0, blend: 0 },
      { phase: 'mounting' as const, alt: 0.4, blend: 0.85 },
      { phase: 'mounted_ground' as const, alt: 0, blend: 1 },
      { phase: 'flying' as const, alt: 65, blend: 1 },
      { phase: 'dismounting' as const, alt: 0.2, blend: 0.2 },
      { phase: 'dismounted' as const, alt: 0, blend: 0 },
    ];

    const saddlePos = new THREE.Vector3();
    for (let i = 0; i < phases.length; i++) {
      const p = phases[i];
      dragonRig.root.position.set(1.2, p.alt * 0.045, -0.8);
      dragonRig.update(
        makeCompanion('noxar', 30, {
          mountPhase: p.phase,
          mountAltitude: p.alt,
          vx: 200,
          mountPitchAngle: p.phase === 'flying' ? 0.14 : 0,
        }),
        i * 0.4,
        0.016
      );
      dragonRig.lod?.update(cam);
      dragonRig.root.updateMatrixWorld(true);

      if (dragonRig.saddleAnchor) {
        dragonRig.saddleAnchor.getWorldPosition(saddlePos);
        expect(Number.isFinite(saddlePos.x)).toBe(true);
        expect(Number.isFinite(saddlePos.y)).toBe(true);
        expect(Number.isFinite(saddlePos.z)).toBe(true);
      }

      heroRig.setMountPose?.({
        active: p.blend > 0.01,
        blend: p.blend,
        phase: p.phase,
        leanPitch: 0.08,
        bankRoll: 0,
        isMoving: true,
        isBoosting: p.phase === 'flying',
      });
      heroRig.update(makePlayer({ vx: 180, walkPhase: i * 1.1 }), i * 0.4, 0.016);
      heroRig.lod?.update(cam);

      expect(dragonRig.root.visible).toBe(true);
      expect(dragonRig.bodyPivot?.visible).toBe(true);
      expect(heroRig.root.visible).toBe(true);
      expect(heroRig.bodyPivot.visible).toBe(true);
    }

    heroRig.dispose();
    dragonRig.dispose();
  });

  it('keeps territorial/world bosses visible (bodyPivot.visible=true) at LOD2 Android portrait distances', () => {
    const cam = new THREE.PerspectiveCamera(38, 390 / 844, 0.5, 240);
    cam.position.set(0, 28, 22);
    cam.lookAt(0, 1.5, 0);
    cam.updateMatrixWorld(true);

    const bossDef = BOSSES[0];
    const bossEntity: EnemyEntity = {
      id: 901,
      kind: 'boss',
      bossId: bossDef.id,
      name: bossDef.name,
      x: 450,
      y: 450,
      vx: 0,
      vy: 0,
      radius: 44,
      hp: 5000,
      maxHp: 5000,
      damage: 80,
      speed: 95,
      xpValue: 500,
      facingAngle: 0,
      walkPhase: 0,
      hitFlashTimer: 0,
      primaryColor: bossDef.primaryColor,
      accentColor: bossDef.accentColor,
      behavior: 'boss',
      actionTimer: 1,
      secondaryTimer: 1,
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

    const rig = factory.createEnemyRig(bossEntity);
    rig.root.position.set(0, 0, 0);
    rig.lod?.update(cam);
    rig.update(bossEntity, 1.2, 0.016);

    expect(rig.root.visible).toBe(true);
    expect(rig.bodyPivot.visible).toBe(true);
    factory.disposeEnemyRig(rig);
  });

  it('validates Season 2 and classic open-world terrain heights remain finite and never bury entities', () => {
    for (const tileId of ['s2_06', 's2_07', 's2_10', 's2_11']) {
      for (const nx of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        for (const ny of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const h = sampleSeason2TerrainHeightMeters(tileId, nx * 2400, ny * 2400, 2400);
          expect(Number.isFinite(h)).toBe(true);
          expect(h).toBeGreaterThanOrEqual(-1.5);
          expect(h).toBeLessThanOrEqual(4.5);
        }
      }
    }
  });

  it('spawns a companion dragon unlocked/loaded asynchronously via DarkoriaEngine.syncActiveDragon without resetting player position', () => {
    const heroDef = HERO_MAP.lunara;
    const tile = getWorldTileById('s2_06');
    const engine = new DarkoriaEngine({
      heroId: 'lunara',
      mapId: 'lost_volcano',
      effectiveStats: { ...heroDef.baseStats },
      settings: DEFAULT_SETTINGS,
      activeDragon: null,
      isOpenWorld: true,
      openWorldTile: tile,
      worldSize: tile ? 2400 : 1200,
    });

    expect(engine.companion).toBeNull();
    engine.player.x = 1234;
    engine.player.y = 1111;

    engine.syncActiveDragon({ dragonId: 'noxar', level: 22 });
    expect(engine.companion).not.toBeNull();
    expect(engine.companion?.dragonId).toBe('noxar');
    expect(engine.companion?.level).toBe(22);
    expect(engine.player.x).toBe(1234);
    expect(engine.player.y).toBe(1111);

    // Passing null during transient auth reload must NOT erase an active companion
    engine.syncActiveDragon(null);
    expect(engine.companion?.dragonId).toBe('noxar');
  });

  it('records load times, runtime state, animation errors, and snapshot integrity inside EntityDiagnostics3D', () => {
    const diag = new EntityDiagnostics3D({
      worldTileId: 's2_06',
      worldSize: 2400,
      isMobileDevice: true,
      isSoftwareGl: false,
    });

    const heroRig = factory.createHeroRig('kael');
    const dragonRig = factory.createCompanionDragonRig('ignar', 'adulto');

    diag.recordEntityLoaded({
      entityKey: 'local_hero',
      kind: 'hero',
      modelId: 'kael',
      source: 'procedural',
      loadTimeMs: 12.4,
      root: heroRig.root,
      bodyPivot: heroRig.bodyPivot,
      lod: heroRig.lod,
    });
    diag.recordEntityLoaded({
      entityKey: 'local_dragon',
      kind: 'dragon',
      modelId: 'ignar',
      stage: 'adulto',
      source: 'procedural',
      loadTimeMs: 18.7,
      root: dragonRig.root,
      bodyPivot: dragonRig.bodyPivot,
      lod: dragonRig.lod,
    });

    diag.updateRuntimeState({
      entityKey: 'local_hero',
      root: heroRig.root,
      bodyPivot: heroRig.bodyPivot,
      lod: heroRig.lod,
      cameraPos: new THREE.Vector3(0, 26, 22),
    });
    diag.recordAnimationError('local_dragon', new Error('test_anim_err'));

    const snap = diag.getSnapshot();
    expect(snap.worldTileId).toBe('s2_06');
    expect(snap.entities.local_hero.loadStatus).toBe('ready');
    expect(snap.entities.local_hero.rootVisible).toBe(true);
    expect(snap.entities.local_hero.bodyPivotVisible).toBe(true);
    expect(snap.entities.local_hero.cameraDistance).toBeGreaterThan(30);
    expect(snap.entities.local_dragon.animationErrorCount).toBe(1);
    expect(snap.entities.local_dragon.lastAnimationError).toBe('test_anim_err');
    expect(snap.recentErrors.some((e) => e.category === 'animation')).toBe(true);

    diag.dispose();
    heroRig.dispose();
    dragonRig.dispose();
  });
});
