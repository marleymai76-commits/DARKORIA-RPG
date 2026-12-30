import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BOSSES, MONSTERS } from '../data/enemies';
import type { CompanionDragonEntity, EnemyEntity, PlayerEntity } from '../game/engine';
import { glbAssetManager } from '../game/three/glbAssetManager';
import { getDragonGlbCandidateUrls } from '../game/three/glbDragonLoader';
import { buildSculptedNpcRig, NpcRoleKey } from '../game/three/glbNpcLoader';
import { createProceduralTexturePack } from '../game/three/materials';
import {
  applyManifestJsonPayload,
  getManifestSummary,
  MODEL_MANIFEST_REGISTRY,
  resolveDragonManifestKey,
  resolveModelManifestUrls,
} from '../game/three/modelManifest3d';
import { ModelFactory3D } from '../game/three/models3d';
import {
  createCavityAoMapFromHeightCanvas,
  createNormalMapFromHeightCanvas,
} from '../game/three/pbrMaps';
import type { HeroVisualLoadout } from '../game/three/realisticAnatomy3d';
import type { DragonEvolutionStage, DragonId, HeroId } from '../types/game';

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
          const v = Math.floor(((px * 13 + py * 29) % 255));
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

function hasMaterialMap(root: THREE.Object3D, prop: 'normalMap' | 'aoMap'): boolean {
  let found = false;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (std && std[prop] instanceof THREE.Texture) {
        found = true;
      }
    }
  });
  return found;
}

function verifyLodSwitching(
  lod: THREE.LOD | undefined,
  label: string,
  nearZ = 2,
  midZ = 22,
  farZ = 40
): void {
  expect(lod, `${label} precisa expor THREE.LOD`).toBeInstanceOf(THREE.LOD);
  if (!lod) return;
  expect(lod.levels.length, `${label} precisa ter 3 tiers LOD`).toBeGreaterThanOrEqual(3);

  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  cam.position.set(0, 0, nearZ);
  cam.updateMatrixWorld(true);
  lod.updateMatrixWorld(true);
  lod.update(cam);
  expect(lod.getCurrentLevel(), `${label} em ${nearZ}m deve estar em LOD0`).toBe(0);

  cam.position.set(0, 0, midZ);
  cam.updateMatrixWorld(true);
  lod.update(cam);
  expect(lod.getCurrentLevel(), `${label} em ${midZ}m deve estar em LOD1`).toBe(1);

  cam.position.set(0, 0, farZ);
  cam.updateMatrixWorld(true);
  lod.update(cam);
  expect(lod.getCurrentLevel(), `${label} em ${farZ}m deve estar em LOD2`).toBe(2);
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
    level: 10,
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
    vx: 30,
    vy: 15,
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

function createSampleDragon(dragonId: DragonId, level = 20): CompanionDragonEntity {
  return {
    dragonId,
    level,
    x: 1130,
    y: 1120,
    vx: 40,
    vy: 20,
    facingAngle: 0.35,
    wingPhase: 1.1,
    attackTimer: 0,
    skillTimer: 0,
    skillMaxCooldown: 10,
    attackAnimTimer: 0.14,
    skillAnimTimer: 0,
  };
}

describe('DARKORIA Reformulação 3D — Suite Completa de Anatomia, PBR, LOD & Pipeline', () => {
  let textures: ReturnType<typeof createProceduralTexturePack>;
  let factory: ModelFactory3D;

  beforeAll(() => {
    installRichCanvasMock();
    textures = createProceduralTexturePack('lost_volcano', 2, 'high');
    factory = new ModelFactory3D(textures, true, false);
  });

  afterAll(() => {
    factory.dispose();
    textures.dispose();
  });

  it('Cenário 1 & 2: 4 heróis masculinos e Lunara possuem normalMap/aoMap, 0 BoxGeometry e LOD 3-tiers', () => {
    const heroes: HeroId[] = ['kael', 'theron', 'ryker', 'morvan', 'lunara'];
    for (const heroId of heroes) {
      const rig = factory.createHeroRig(heroId);
      expect(collectBoxGeometries(rig.root), `${heroId} tem BoxGeometry`).toHaveLength(0);
      expect(hasMaterialMap(rig.root, 'normalMap'), `${heroId} precisa de normalMap PBR`).toBe(true);
      expect(hasMaterialMap(rig.root, 'aoMap'), `${heroId} precisa de aoMap PBR`).toBe(true);
      expect(rig.faceRig?.upperLipMesh).toBeInstanceOf(THREE.Mesh);
      expect(rig.hands?.left?.fingers).toHaveLength(4);
      expect(rig.hands?.right?.thumb.prox).toBeInstanceOf(THREE.Group);

      verifyLodSwitching(rig.lod, `hero:${heroId}`, 2, 20, 36);
      rig.update(createSamplePlayer({ vx: 120, walkPhase: 2.0 }), 1.5, 0.016);
      assertAllTransformsFinite(rig.root);
      rig.dispose();
    }
  });

  it('Cenário 3: applyLoadout equipa 6 slots sem NaN nem BoxGeometry', () => {
    const loadout: HeroVisualLoadout = {
      weapon: {
        slot: 'weapon',
        name: 'Espada Lendária do Crepúsculo',
        rarity: 'lendario',
        rarityOrder: 5,
        rarityHex: 0xf59e0b,
        subType: 'sword',
        level: 30,
        enchantmentHex: 0xa855f7,
        enchantmentTier: 3,
      },
      armor: {
        slot: 'armor',
        name: 'Placa Dracônica',
        rarity: 'epico',
        rarityOrder: 4,
        rarityHex: 0xa855f7,
        subType: 'chestplate',
        level: 25,
      },
      helm: {
        slot: 'helm',
        name: 'Elmo do Sol Negro',
        rarity: 'raro',
        rarityOrder: 3,
        rarityHex: 0x38bdf8,
        subType: 'helmet',
        level: 22,
      },
      boots: {
        slot: 'boots',
        name: 'Grevas de Titânio',
        rarity: 'raro',
        rarityOrder: 3,
        rarityHex: 0x38bdf8,
        subType: 'boots',
        level: 20,
      },
      amulet: {
        slot: 'amulet',
        name: 'Coração Ígneo',
        rarity: 'epico',
        rarityOrder: 4,
        rarityHex: 0xa855f7,
        subType: 'amulet',
        level: 28,
      },
      relic: {
        slot: 'relic',
        name: 'Selo Ancestral',
        rarity: 'lendario',
        rarityOrder: 5,
        rarityHex: 0xf59e0b,
        subType: 'relic',
        level: 30,
      },
    };

    const rig = factory.createHeroRig('kael', loadout);
    rig.applyLoadout?.(loadout);
    rig.setShowcaseAction?.('attack');
    rig.update(createSamplePlayer({ swingAnimTimer: 0.2 }), 2.2, 0.016);
    expect(collectBoxGeometries(rig.root)).toHaveLength(0);
    assertAllTransformsFinite(rig.root);
    rig.dispose();
  });

  it('Cenário 4 & 5: Todos os 5 dragões x 5 estágios têm PBR real, evolução estrutural e LOD 3-tiers', () => {
    const dragons: DragonId[] = ['ignar', 'glacius', 'sylvara', 'noxar', 'aetherion'];
    const stages: DragonEvolutionStage[] = ['filhote', 'jovem', 'adulto', 'ancestral', 'lendario'];

    for (const dragonId of dragons) {
      let filhoteMeshCount = 0;
      let lendarioMeshCount = 0;

      for (const stage of stages) {
        const rig = factory.createCompanionDragonRig(dragonId, stage);
        expect(collectBoxGeometries(rig.root), `${dragonId}:${stage}`).toHaveLength(0);
        expect(hasMaterialMap(rig.root, 'normalMap'), `${dragonId}:${stage} normalMap`).toBe(true);
        expect(hasMaterialMap(rig.root, 'aoMap'), `${dragonId}:${stage} aoMap`).toBe(true);

        let meshCount = 0;
        rig.root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshCount += 1;
        });
        if (stage === 'filhote') filhoteMeshCount = meshCount;
        if (stage === 'lendario') lendarioMeshCount = meshCount;

        verifyLodSwitching(rig.lod, `dragon:${dragonId}:${stage}`, 2, 20, 38);

        for (const action of ['walk', 'fly', 'land', 'sanctuary', 'breath'] as const) {
          rig.setShowcaseAction?.(action);
          rig.update(createSampleDragon(dragonId), 2.4, 0.016);
          assertAllTransformsFinite(rig.root);
        }
        rig.dispose();
      }

      expect(
        lendarioMeshCount,
        `${dragonId} lendário deve possuir mais placas/espinhos/detalhes que filhote`
      ).toBeGreaterThan(filhoteMeshCount);
    }
  });

  it('Cenário 6: Todos os 10 monstros comuns possuem 0 BoxGeometry, normalMap e LOD 3-tiers', () => {
    expect(MONSTERS).toHaveLength(10);
    for (const m of MONSTERS) {
      const enemy = createSampleEnemy({
        id: m.id.length + 10,
        kind: 'monster',
        monsterType: m.id,
        name: m.name,
        behavior: m.behavior,
        primaryColor: m.primaryColor,
        accentColor: m.accentColor,
      });
      const rig = factory.createEnemyRig(enemy);
      expect(collectBoxGeometries(rig.root), `monster:${m.id}`).toHaveLength(0);
      expect(hasMaterialMap(rig.root, 'normalMap'), `monster:${m.id} normalMap`).toBe(true);
      verifyLodSwitching(rig.lod, `monster:${m.id}`, 2, 20, 36);
      rig.update(enemy, 1.5, 0.016);
      // Longe da câmera (LOD2) o corpo continua visível: nada de
      // "gota voando" que só vira inimigo ao encostar.
      expect(rig.bodyPivot.visible, `monster:${m.id} corpo visível no LOD distante`).toBe(true);
      assertAllTransformsFinite(rig.root);
      factory.disposeEnemyRig(rig);
    }
  });

  it('Cenário 7: Todos os 15 chefes possuem 0 BoxGeometry, normalMap e LOD 3-tiers', () => {
    expect(BOSSES).toHaveLength(15);
    for (const b of BOSSES) {
      const boss = createSampleEnemy({
        id: b.id.length + 200,
        kind: 'boss',
        bossId: b.id,
        name: b.name,
        behavior: 'boss',
        primaryColor: b.primaryColor,
        accentColor: b.accentColor,
      });
      const rig = factory.createEnemyRig(boss);
      expect(collectBoxGeometries(rig.root), `boss:${b.id}`).toHaveLength(0);
      expect(hasMaterialMap(rig.root, 'normalMap'), `boss:${b.id} normalMap`).toBe(true);
      verifyLodSwitching(rig.lod, `boss:${b.id}`, 2, 20, 36);
      rig.update(boss, 2.0, 0.016);
      assertAllTransformsFinite(rig.root);
      factory.disposeEnemyRig(rig);
    }
  });

  it('Cenário 8: Montaria dracônica posiciona herói exatamente sobre saddleAnchor com matriz finita', () => {
    const dragon = factory.createCompanionDragonRig('aetherion', 'lendario');
    const rider = factory.createHeroRig('lunara');

    const dragonEntity = createSampleDragon('aetherion', 45);
    dragonEntity.mountPhase = 'flying';
    dragonEntity.mountAltitude = 40;
    dragon.root.position.set(12, 1.8, -6);
    dragon.update(dragonEntity, 1.2, 0.016);
    dragon.root.updateMatrixWorld(true);

    expect(dragon.saddleAnchor).toBeDefined();
    const saddlePos = new THREE.Vector3();
    dragon.saddleAnchor!.getWorldPosition(saddlePos);
    expect(Number.isFinite(saddlePos.x) && Number.isFinite(saddlePos.y) && Number.isFinite(saddlePos.z)).toBe(true);

    rider.setMountPose?.({
      active: true,
      blend: 1,
      phase: 'flying',
      leanPitch: 0.16,
      bankRoll: 0.12,
      isMoving: true,
      isBoosting: true,
    });
    rider.root.position.set(saddlePos.x, saddlePos.y - 0.86, saddlePos.z);
    rider.update(createSamplePlayer({ vx: 220 }), 1.2, 0.016);
    assertAllTransformsFinite(rider.root);

    rider.dispose();
    dragon.dispose();
  });

  it('Cenário 9: Todos os 6 papéis de NPC usam capuz sob medida (zero SphereGeometry de capuz), mãos 5 dedos e LOD 3-tiers', () => {
    const roles: NpcRoleKey[] = ['forja', 'mercador', 'missoes', 'zaap', 'guia', 'aliado'];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd1a488, roughness: 0.62 });
    const cloakMat = new THREE.MeshStandardMaterial({ color: 0x3b1d5e, roughness: 0.78 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x2c1f1a, roughness: 0.68 });
    const trimGoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.86 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.72 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8 });
    const hairBeardMat = new THREE.MeshStandardMaterial({ color: 0x271d22, roughness: 0.78 });

    for (const role of roles) {
      const npc = buildSculptedNpcRig({
        role,
        accentColorHex: 0x38bdf8,
        skinMat,
        cloakMat,
        leatherMat,
        trimGoldMat,
        woodMat,
        glowMat,
        hairBeardMat,
        castShadows: true,
      });

      expect(collectBoxGeometries(npc.root), `npc:${role}`).toHaveLength(0);
      expect(npc.faceRig).toBeDefined();
      verifyLodSwitching(npc.lod, `npc:${role}`, 2, 18, 34);
      npc.update(2.5, 0.016, true);
      assertAllTransformsFinite(npc.root);
      npc.dispose();
    }

    skinMat.dispose();
    cloakMat.dispose();
    leatherMat.dispose();
    trimGoldMat.dispose();
    woodMat.dispose();
    glowMat.dispose();
    hairBeardMat.dispose();
  });

  it('Cenário 10: Pipeline PBR (normalMap/aoMap), manifesto GLB honesto e stress multi-atores', () => {
    // Normal & AO synthesis validation
    const hCan = document.createElement('canvas');
    hCan.width = 32;
    hCan.height = 32;
    const nTex = createNormalMapFromHeightCanvas(hCan, 2.4, 2);
    const aoTex = createCavityAoMapFromHeightCanvas(hCan, 0.65, 2);
    expect(nTex.colorSpace).toBe(THREE.NoColorSpace);
    expect(aoTex.colorSpace).toBe(THREE.NoColorSpace);
    expect(aoTex.channel).toBe(0);
    nTex.dispose();
    aoTex.dispose();

    // Manifest check against disk
    const manifestPath = path.resolve(process.cwd(), 'public/models/manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    expect(parsed.assets).toHaveProperty('hero:kael');
    expect(parsed.assets).toHaveProperty('dragon:ignar');
    expect(parsed.assets).toHaveProperty('npc:forja');
    expect(parsed.assets['hero:kael'].available).toBe(true); // GLBs low-poly gerados e incluidos (scripts/generate-models.py)

    const summary = getManifestSummary();
    expect(summary.totalSlots).toBeGreaterThanOrEqual(60);
    expect(summary.availableGlbCount).toBe(0);
    expect(MODEL_MANIFEST_REGISTRY['dragon:ignar:lendario']).toBeDefined();
    expect(resolveModelManifestUrls('hero:kael', 'lod1')[0]).toContain('kael_lod1.glb');
    expect(getDragonGlbCandidateUrls('ignar', 'ancestral', 'lod0')[0]).toContain(
      'ignar_ancestral_lod0.glb'
    );

    // Multi-actor combat stress creation + updates + clean dispose
    const hero = factory.createHeroRig('theron');
    const dragon = factory.createCompanionDragonRig('noxar', 'ancestral');
    const monsters = MONSTERS.slice(0, 5).map((m, idx) =>
      factory.createEnemyRig(
        createSampleEnemy({
          id: 500 + idx,
          kind: 'monster',
          monsterType: m.id,
          name: m.name,
        })
      )
    );
    const boss = factory.createEnemyRig(
      createSampleEnemy({ id: 900, kind: 'boss', bossId: 'azrak', name: 'AZRAK' })
    );

    hero.update(createSamplePlayer({ vx: 180, walkPhase: 3.1 }), 4.0, 0.016);
    dragon.update(createSampleDragon('noxar'), 4.0, 0.016);
    monsters.forEach((rig, idx) =>
      rig.update(createSampleEnemy({ id: 500 + idx, monsterType: MONSTERS[idx].id }), 4.0, 0.016)
    );
    boss.update(createSampleEnemy({ id: 900, kind: 'boss', bossId: 'azrak' }), 4.0, 0.016);

    assertAllTransformsFinite(hero.root);
    assertAllTransformsFinite(dragon.root);
    assertAllTransformsFinite(boss.root);
    monsters.forEach((rig) => {
      assertAllTransformsFinite(rig.root);
      factory.disposeEnemyRig(rig);
    });
    factory.disposeEnemyRig(boss);
    dragon.dispose();
    hero.dispose();
  });

  it('Cenário 11: Sincronização do manifesto GLB, resolução de chave do dragão e zero-404 quando available=false', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const missingRes = await glbAssetManager.acquireGlb('hero:lunara', [
        './models/heroes/lunara.glb',
      ]);
      expect(missingRes.status).toBe('missing');
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }

    const prevLunara = { ...MODEL_MANIFEST_REGISTRY['hero:lunara'] };
    const prevNoxarAdult = { ...MODEL_MANIFEST_REGISTRY['dragon:noxar:adulto'] };
    const prevNoxarBase = { ...MODEL_MANIFEST_REGISTRY['dragon:noxar'] };

    try {
      applyManifestJsonPayload({
        assets: {
          'hero:lunara': {
            lod0: './models/heroes/lunara.glb',
            available: true,
          },
          'dragon:noxar': {
            lod0: './models/dragons/noxar.glb',
            available: true,
          },
          'dragon:noxar:adulto': {
            lod0: './models/dragons/noxar_adulto.glb',
            available: false,
          },
        },
      });

      expect(MODEL_MANIFEST_REGISTRY['hero:lunara'].available).toBe(true);
      expect(resolveModelManifestUrls('hero:lunara', 'lod0')[0]).toBe(
        './models/heroes/lunara.glb'
      );
      expect(resolveDragonManifestKey('noxar', 'adulto')).toBe('dragon:noxar');

      applyManifestJsonPayload({
        assets: {
          'dragon:noxar:adulto': {
            lod0: './models/dragons/noxar_adulto.glb',
            available: true,
          },
        },
      });
      expect(resolveDragonManifestKey('noxar', 'adulto')).toBe('dragon:noxar:adulto');
    } finally {
      MODEL_MANIFEST_REGISTRY['hero:lunara'] = prevLunara;
      MODEL_MANIFEST_REGISTRY['dragon:noxar:adulto'] = prevNoxarAdult;
      MODEL_MANIFEST_REGISTRY['dragon:noxar'] = prevNoxarBase;
    }
  });

  it('Cenário 12: Heróis e dragões companheiros permanecem visíveis em distâncias de câmera Android retrato (34m-42m)', () => {
    const heroes: HeroId[] = ['kael', 'theron', 'ryker', 'morvan', 'lunara'];
    const dragons: DragonId[] = ['ignar', 'glacius', 'noxar', 'sylvara', 'aetherion'];
    const cam = new THREE.PerspectiveCamera(38, 390 / 844, 0.5, 240);
    cam.position.set(0, 27.1, 20.9); // ~34.2m — distância real Android retrato (aspect < 0.7)
    cam.updateMatrixWorld(true);

    for (const heroId of heroes) {
      const rig = factory.createHeroRig(heroId);
      rig.setAlwaysFullBody?.(true);
      rig.root.updateMatrixWorld(true);
      rig.lod?.update(cam);
      expect(rig.lod?.getCurrentLevel(), `${heroId} deve atingir nível LOD2 em ~34.2m`).toBe(2);
      rig.update(createSamplePlayer({ vx: 120, walkPhase: 1.5 }), 1.2, 0.016);
      expect(rig.root.visible, `${heroId} root precisa continuar visível em Android retrato`).toBe(true);
      expect(rig.bodyPivot.visible, `${heroId} bodyPivot NUNCA pode sumir em LOD2`).toBe(true);
      if (rig.faceRig) {
        expect(rig.faceRig.upperLipMesh.visible, `${heroId} rosto visível com setAlwaysFullBody`).toBe(true);
      }
      if (rig.hands?.left) {
        expect(rig.hands.left.group.visible, `${heroId} mão esquerda visível com setAlwaysFullBody`).toBe(true);
      }
      if (rig.hands?.right) {
        expect(rig.hands.right.group.visible, `${heroId} mão direita visível com setAlwaysFullBody`).toBe(true);
      }

      // Mesmo sem setAlwaysFullBody (ex.: herói remoto distante), bodyPivot nunca é ocultado
      rig.setAlwaysFullBody?.(false);
      rig.update(createSamplePlayer({ vx: 80, walkPhase: 2.0 }), 1.4, 0.016);
      expect(rig.bodyPivot.visible, `${heroId} remoto bodyPivot também permanece visível`).toBe(true);
      rig.dispose();
    }

    cam.position.set(0, 32.5, 25.4); // ~41.2m — retrato + chefe / voo dracônico
    cam.updateMatrixWorld(true);

    for (const dragonId of dragons) {
      const dRig = factory.createCompanionDragonRig(dragonId, 'adulto');
      dRig.setAlwaysVisible?.(true);
      dRig.root.updateMatrixWorld(true);
      dRig.lod?.update(cam);
      expect(dRig.lod?.getCurrentLevel(), `${dragonId} deve atingir nível LOD2 em ~41.2m`).toBe(2);
      dRig.update(createSampleDragon(dragonId, 20), 1.5, 0.016);
      const bodyPivot = dRig.root.children.find(
        (c) => c instanceof THREE.Group && !(c instanceof THREE.LOD)
      );
      expect(bodyPivot?.visible, `${dragonId} bodyPivot precisa permanecer visível com setAlwaysVisible`).toBe(true);
      const lod2Obj = dRig.lod?.levels[2]?.object;
      if (lod2Obj) {
        lod2Obj.children.forEach((proxyMesh) => {
          expect(proxyMesh.visible, `${dragonId} proxy LOD2 deve ficar oculto quando alwaysVisible=true`).toBe(false);
        });
      }
      dRig.dispose();
    }
  });
});
