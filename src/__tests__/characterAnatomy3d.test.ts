import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DragonId, HeroId, MonsterTypeId, BossId } from '../types/game';
import type { CompanionDragonEntity, EnemyEntity, PlayerEntity } from '../game/engine';
import { createProceduralTexturePack } from '../game/three/materials';
import { buildUniversalHeroRig, ModelFactory3D } from '../game/three/models3d';
import {
  buildArticulatedHandRig,
  buildDetailedHumanEyesAndEars,
  createAnatomySkinMaps,
  createSculptedHumanHeadGeo,
} from '../game/three/realisticAnatomy3d';

function installCanvasMock(): void {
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
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
      }),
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
          width: 128,
          height: 128,
          getContext: () => ctxProxy,
        };
      }
      return {};
    },
  };
}

function collectBoxGeometries(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry instanceof THREE.BoxGeometry) {
      found.push(mesh);
    }
  });
  return found;
}

function assertAllTransformsFinite(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    const p = obj.position;
    const r = obj.rotation;
    const s = obj.scale;
    expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).toBe(true);
    expect(Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.z)).toBe(true);
    expect(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z)).toBe(true);
  });
}

function createSamplePlayer(overrides: Partial<PlayerEntity> = {}): PlayerEntity {
  return {
    x: 1100,
    y: 1100,
    vx: 0,
    vy: 0,
    radius: 18,
    facingAngle: 0,
    hp: 500,
    maxHp: 500,
    damage: 45,
    attackSpeed: 1.4,
    moveSpeed: 210,
    range: 70,
    critChance: 0.2,
    critMultiplier: 1.8,
    armor: 25,
    extraProjectiles: 0,
    pickupRadius: 110,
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
    xpToNext: 100,
    level: 5,
    ...overrides,
  };
}

function createSampleEnemy(overrides: Partial<EnemyEntity>): EnemyEntity {
  return {
    id: 1,
    kind: 'monster',
    name: 'Test Monster',
    x: 1200,
    y: 1200,
    vx: 20,
    vy: 10,
    radius: 22,
    hp: 200,
    maxHp: 200,
    damage: 25,
    speed: 120,
    xpValue: 30,
    facingAngle: 0.4,
    walkPhase: 1.2,
    hitFlashTimer: 0,
    primaryColor: '#4b5563',
    accentColor: '#f59e0b',
    behavior: 'chase',
    actionTimer: 0.4,
    secondaryTimer: 0.2,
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
    ...overrides,
  };
}

function createSampleDragon(dragonId: DragonId): CompanionDragonEntity {
  return {
    dragonId,
    level: 8,
    x: 1130,
    y: 1120,
    vx: 15,
    vy: 0,
    facingAngle: 0.2,
    wingPhase: 1.1,
    attackTimer: 0,
    skillTimer: 0,
    skillMaxCooldown: 10,
    attackAnimTimer: 0.12,
    skillAnimTimer: 0,
  };
}

describe('Anatomia Realista 3D — Heróis, NPCs, Dragões, Monstros e Chefes', () => {
  let factory: ModelFactory3D;

  beforeAll(() => {
    installCanvasMock();
    const textures = createProceduralTexturePack('cursed_forest', 1, 'mobile_eco');
    factory = new ModelFactory3D(textures, false, false);
  });

  it('constrói cabeça anatômica completa com lábios superior/inferior e mão de 5 dedos sem BoxGeometry', () => {
    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      ownedGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      ownedMats.push(m);
      return m;
    };

    const skinMaps = createAnatomySkinMaps('warrior', 1, true);
    const headGeo = createSculptedHumanHeadGeo();
    expect(headGeo.getAttribute('position').count).toBeGreaterThan(200);

    const headGroup = new THREE.Group();
    const headMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd6a88a }));
    const face = buildDetailedHumanEyesAndEars(headGroup, {
      skinMat: headMat,
      skinPreset: 'warrior',
      irisColor: 0x38bdf8,
      trackGeo,
      trackMat,
    });

    expect(face.jawPivot).toBeDefined();
    expect(face.upperLipMesh).toBeInstanceOf(THREE.Mesh);
    expect(face.lowerLipMesh).toBeInstanceOf(THREE.Mesh);
    expect(face.leftUpperLid).toBeInstanceOf(THREE.Group);
    expect(face.rightUpperLid).toBeInstanceOf(THREE.Group);
    expect(face.leftBrow).toBeInstanceOf(THREE.Group);
    expect(face.rightBrow).toBeInstanceOf(THREE.Group);
    expect(collectBoxGeometries(headGroup)).toHaveLength(0);

    const leftHand = buildArticulatedHandRig({
      palmMat: headMat,
      fingerMat: headMat,
      knuckleMat: headMat,
      side: -1,
      trackGeo,
    });
    expect(leftHand.fingers).toHaveLength(4);
    expect(leftHand.thumb.prox).toBeInstanceOf(THREE.Group);
    expect(collectBoxGeometries(leftHand.group)).toHaveLength(0);

    face.update('attack', 0.5, 0.016, 1.0);
    assertAllTransformsFinite(headGroup);
    assertAllTransformsFinite(leftHand.group);

    skinMaps.dispose();
    headGeo.dispose();
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
  });

  it('todos os cinco heróis jogáveis possuem faceRig completo, mãos de 5 dedos e zero BoxGeometry', () => {
    const heroes: HeroId[] = ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
    const showcaseActions = ['idle', 'move', 'attack', 'defend', 'damage', 'victory'] as const;

    for (const heroId of heroes) {
      const rig = factory.createHeroRig(heroId);
      expect(rig.faceRig, `${heroId} precisa de faceRig`).toBeDefined();
      expect(rig.faceRig?.upperLipMesh).toBeInstanceOf(THREE.Mesh);
      expect(rig.faceRig?.lowerLipMesh).toBeInstanceOf(THREE.Mesh);
      expect(rig.faceRig?.jawPivot).toBeDefined();
      expect(rig.hands?.left?.fingers).toHaveLength(4);
      expect(rig.hands?.right?.fingers).toHaveLength(4);
      expect(rig.hands?.left?.thumb.prox).toBeInstanceOf(THREE.Group);
      expect(rig.hands?.right?.thumb.prox).toBeInstanceOf(THREE.Group);
      expect(collectBoxGeometries(rig.root), `${heroId} não pode usar BoxGeometry`).toHaveLength(0);

      for (const action of showcaseActions) {
        rig.setShowcaseAction?.(action);
        const player = createSamplePlayer({
          vx: action === 'move' ? 140 : 0,
          swingAnimTimer: action === 'attack' ? 0.18 : 0,
          shieldTimer: action === 'defend' ? 0.5 : 0,
          hitFlashTimer: action === 'damage' ? 0.1 : 0,
          walkPhase: action === 'move' ? 2.1 : 0,
        });
        rig.update(player, 1.25, 0.016);
        assertAllTransformsFinite(rig.root);
      }

      rig.dispose();
    }
  });

  it('rig universal canônico possui faceRig completo, mãos de 5 dedos e zero BoxGeometry', () => {
    const bump = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const sphereGeo = new THREE.SphereGeometry(0.5, 12, 10);
    const cylGeo = new THREE.CylinderGeometry(0.1, 0.1, 1, 10);
    const coneGeo = new THREE.ConeGeometry(0.1, 0.4, 10);
    const octaGeo = new THREE.OctahedronGeometry(0.2);
    const torusGeo = new THREE.TorusGeometry(0.5, 0.05, 8, 16);

    const rig = buildUniversalHeroRig({
      heroId: 'kael',
      castShadows: false,
      metalBrushedBump: bump,
      sharedGeos: {
        shadowPlaneGeo: shadowGeo,
        shadowMat,
        sphereGeo,
        cylGeo,
        coneGeo,
        octaGeo,
        torusGeo,
        cuirassGeo: sphereGeo,
        skirtGeo: coneGeo,
        pauldronGeo: sphereGeo,
        capeGeo: shadowGeo,
        limbGeo: cylGeo,
        gauntletGeo: sphereGeo,
        helmDomeGeo: sphereGeo,
        hoodGeo: coneGeo,
        greatswordBladeGeo: coneGeo,
        curvedDaggerGeo: coneGeo,
        bowGeo: torusGeo,
        staffGeo: cylGeo,
        shieldGeo: cylGeo,
        hammerHeadGeo: sphereGeo,
        curvedHornGeo: coneGeo,
      },
    });

    expect(rig.faceRig?.upperLipMesh).toBeInstanceOf(THREE.Mesh);
    expect(rig.faceRig?.lowerLipMesh).toBeInstanceOf(THREE.Mesh);
    expect(rig.hands?.left?.fingers).toHaveLength(4);
    expect(rig.hands?.right?.fingers).toHaveLength(4);
    expect(collectBoxGeometries(rig.root)).toHaveLength(0);

    rig.update(createSamplePlayer({ vx: 120, walkPhase: 1.4 }), 0.9, 0.016);
    assertAllTransformsFinite(rig.root);

    rig.dispose();
    bump.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    sphereGeo.dispose();
    cylGeo.dispose();
    coneGeo.dispose();
    octaGeo.dispose();
    torusGeo.dispose();
  });

  it('todos os cinco dragões (Ignar, Glacius, Sylvara, Noxar, Aetherion) não possuem BoxGeometry e animam sem NaN', () => {
    const dragons: DragonId[] = ['ignar', 'glacius', 'sylvara', 'noxar', 'aetherion'];
    const actions = ['idle', 'walk', 'fly', 'attack', 'breath', 'sanctuary'] as const;

    for (const dragonId of dragons) {
      const rig = factory.createCompanionDragonRig(dragonId, 'ancestral');
      expect(collectBoxGeometries(rig.root), `${dragonId} não pode usar BoxGeometry`).toHaveLength(0);

      for (const action of actions) {
        rig.setShowcaseAction?.(action);
        rig.update(createSampleDragon(dragonId), 1.4, 0.016);
        assertAllTransformsFinite(rig.root);
      }

      rig.dispose();
    }
  });

  it('monstros e chefes possuem articulações anatômicas (mandíbula, cotovelos, joelhos) e zero BoxGeometry', () => {
    const monsterSamples: MonsterTypeId[] = ['goblin', 'skeleton', 'shadow_wolf', 'orc'];
    for (const monsterType of monsterSamples) {
      const enemy = createSampleEnemy({
        id: monsterType.length,
        kind: 'monster',
        monsterType,
        name: monsterType,
        behavior: monsterType === 'shadow_wolf' ? 'fast_lunge' : 'chase',
      });
      const rig = factory.createEnemyRig(enemy);
      expect(collectBoxGeometries(rig.root), `${monsterType} não pode usar BoxGeometry`).toHaveLength(0);
      expect(rig.jawPivot, `${monsterType} deve ter jawPivot articulado`).toBeDefined();

      if (monsterType !== 'shadow_wolf') {
        expect(rig.leftForearm, `${monsterType} deve ter antebraço esquerdo articulado`).toBeDefined();
        expect(rig.rightForearm, `${monsterType} deve ter antebraço direito articulado`).toBeDefined();
        expect(rig.leftKnee, `${monsterType} deve ter joelho esquerdo articulado`).toBeDefined();
        expect(rig.rightKnee, `${monsterType} deve ter joelho direito articulado`).toBeDefined();
      }

      rig.update(enemy, 1.8, 0.016);
      assertAllTransformsFinite(rig.root);
      factory.disposeEnemyRig(rig);
    }

    const bossSamples: BossId[] = ['goblin_king', 'drakor', 'malgrath'];
    for (const bossId of bossSamples) {
      const boss = createSampleEnemy({
        id: bossId.length + 100,
        kind: 'boss',
        bossId,
        name: bossId,
        behavior: 'boss',
        actionTimer: 0.2,
      });
      const rig = factory.createEnemyRig(boss);
      expect(collectBoxGeometries(rig.root), `${bossId} não pode usar BoxGeometry`).toHaveLength(0);
      expect(rig.jawPivot, `${bossId} deve ter jawPivot articulado`).toBeDefined();
      if (bossId !== 'drakor') {
        expect(rig.leftForearm).toBeDefined();
        expect(rig.rightForearm).toBeDefined();
      }

      rig.update(boss, 2.2, 0.016);
      assertAllTransformsFinite(rig.root);
      factory.disposeEnemyRig(rig);
    }
  });
});
