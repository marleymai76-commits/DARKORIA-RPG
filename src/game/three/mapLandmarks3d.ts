import * as THREE from 'three';
import {
  EnvPropKind,
  getWorldMapArtSpec,
  MapWeatherKind,
  MonumentKind,
  WorldMapArtSpec,
} from '../../data/worldMapArt';
import { merchantStallLayouts } from '../../data/marketLayout';
import type { WorldMapTile } from '../../types/game';
import { buildMarketStalls3D } from './marketStall3d';
import { ProceduralTexturePack, toWorldSize, toWorldX, toWorldZ } from './materials';

export interface MapLandmarks3DHandle {
  group: THREE.Group;
  artSpec: WorldMapArtSpec;
  update: (elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1337;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function getWeatherPalette(weather: MapWeatherKind, accentHex: number): {
  color: number;
  size: number;
  riseSpeed: number;
  drift: number;
  opacity: number;
} {
  switch (weather) {
    case 'embers':
      return { color: 0xff8a3d, size: 0.42, riseSpeed: 1.65, drift: 0.7, opacity: 0.82 };
    case 'snow':
      return { color: 0xe6f4ff, size: 0.46, riseSpeed: -1.15, drift: 1.25, opacity: 0.75 };
    case 'spores':
      return { color: 0x6ee7b7, size: 0.38, riseSpeed: 0.55, drift: 0.9, opacity: 0.72 };
    case 'ash':
      return { color: 0xb8b2ad, size: 0.36, riseSpeed: -0.65, drift: 1.1, opacity: 0.58 };
    case 'mist':
      return { color: accentHex, size: 0.85, riseSpeed: 0.18, drift: 0.6, opacity: 0.24 };
    case 'starlight':
      return { color: 0xfde68a, size: 0.44, riseSpeed: 0.48, drift: 0.55, opacity: 0.85 };
    case 'void_motes':
    default:
      return { color: 0xc084fc, size: 0.44, riseSpeed: 0.85, drift: 0.85, opacity: 0.78 };
  }
}

/**
 * Builds an exclusive monumental 3D landmark, outer elevation cliffs/peaks,
 * three unique environmental prop families, and animated weather particles
 * for each of DARKORIA's 25 open-world maps while preserving gameplay bounds.
 */
export function buildMapLandmarks3D(
  worldTile: WorldMapTile,
  worldSize: number,
  textures: ProceduralTexturePack,
  isMobileEco: boolean
): MapLandmarks3DHandle | null {
  const artSpec = getWorldMapArtSpec(worldTile.id);
  if (!artSpec) return null;

  const group = new THREE.Group();
  group.name = `map_landmarks_${worldTile.id}`;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const ownTex: THREE.Texture[] = [];
  const animSpinners: Array<{ obj: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }> = [];
  const animBobbers: Array<{ obj: THREE.Object3D; baseY: number; amp: number; speed: number; phase: number }> = [];
  const animPulses: Array<{ mat: THREE.MeshStandardMaterial; base: number; amp: number; speed: number; phase: number }> = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const rand = makeRng(hashSeed(worldTile.id));
  const halfSpan = toWorldSize(worldSize) * 0.5;
  const ringRadius = halfSpan + 3.2;

  const stoneMat = regMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(artSpec.cliffHex).lerp(new THREE.Color(0xffffff), 0.16),
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.08,
      roughness: 0.84,
      metalness: 0.14,
    })
  );

  const trimMat = regMat(
    new THREE.MeshStandardMaterial({
      color: artSpec.secondaryHex,
      roughness: 0.34,
      metalness: 0.68,
    })
  );

  const glowMat = regMat(
    new THREE.MeshStandardMaterial({
      color: artSpec.accentHex,
      emissive: artSpec.accentHex,
      emissiveIntensity: 1.65,
      roughness: 0.25,
      metalness: 0.2,
    })
  );
  animPulses.push({ mat: glowMat, base: 1.35, amp: 0.35, speed: 1.8, phase: rand() * Math.PI * 2 });

  const barkMat = regMat(
    new THREE.MeshStandardMaterial({
      color: artSpec.region === 'ignar' ? 0x1e1514 : artSpec.region === 'glacius' ? 0x2a3542 : 0x3b2a1e,
      roughness: 0.92,
      metalness: 0.04,
    })
  );

  // ------------------------------------------------------------------
  // 1. OUTER TERRAIN CLIFFS / PEAKS / RIDGES (unique height & rhythm)
  // ------------------------------------------------------------------
  const cliffCount = isMobileEco ? 10 : 18;
  const cliffGeo = regGeo(new THREE.DodecahedronGeometry(1, 1));
  const cliffInst = new THREE.InstancedMesh(cliffGeo, stoneMat, cliffCount);
  cliffInst.receiveShadow = true;
  cliffInst.castShadow = !isMobileEco;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < cliffCount; i++) {
    const angle = (i / cliffCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const dist = ringRadius + 1.5 + rand() * 8.5;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    // Keep northern monument vista and cardinal exits clear
    if (Math.abs(x) < 6 && z < -halfSpan + 2) {
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.position.set(0, -10, 0);
    } else {
      const sx = 2.6 + rand() * 3.8;
      const sy = (2.4 + rand() * 4.8) * artSpec.elevationScale;
      const sz = 2.4 + rand() * 3.6;
      dummy.position.set(x, sy * 0.35 - 0.6, z);
      dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
      dummy.scale.set(sx, sy, sz);
    }
    dummy.updateMatrix();
    cliffInst.setMatrixAt(i, dummy.matrix);
  }
  cliffInst.instanceMatrix.needsUpdate = true;
  group.add(cliffInst);

  // ------------------------------------------------------------------
  // 2. EXCLUSIVE MONUMENTAL LANDMARK (North Vista outside combat arena)
  // ------------------------------------------------------------------
  const monumentGroup = buildMonument(artSpec.monument, {
    regGeo,
    stoneMat,
    trimMat,
    glowMat,
    barkMat,
    accentHex: artSpec.accentHex,
    secondaryHex: artSpec.secondaryHex,
    regMat,
    animSpinners,
    animBobbers,
  });
  const monScale = 1.0 + (artSpec.elevationScale - 1.0) * 0.22;
  monumentGroup.scale.setScalar(Math.max(0.88, Math.min(1.25, monScale)));
  monumentGroup.position.set(0, 0, -(halfSpan + 1.8));
  group.add(monumentGroup);

  // Warm/cool accent rim light on monument (desktop/balanced only for Android perf)
  if (!isMobileEco) {
    const monLight = new THREE.PointLight(artSpec.accentHex, 14, 24, 1.5);
    monLight.position.set(0, 5.2, -(halfSpan + 0.5));
    group.add(monLight);
  }

  // ------------------------------------------------------------------
  // 3. THREE EXCLUSIVE ENVIRONMENTAL PROP FAMILIES (perimeter grounded)
  // ------------------------------------------------------------------
  const propCountPerFamily = isMobileEco ? 3 : 5;
  const totalSlots = artSpec.envProps.length * propCountPerFamily;
  for (let i = 0; i < totalSlots; i++) {
    const kind = artSpec.envProps[i % artSpec.envProps.length];
    const angle = (i / totalSlots) * Math.PI * 2 + 0.18 + (rand() - 0.5) * 0.18;
    const dist = halfSpan + 1.7 + rand() * 3.0;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;

    // Leave cardinal portal transitions & monument entrance clear
    if (Math.abs(px) < 4.2 || Math.abs(pz) < 4.2) continue;

    const prop = buildEnvProp(kind, {
      regGeo,
      regMat,
      stoneMat,
      trimMat,
      glowMat,
      barkMat,
      accentHex: artSpec.accentHex,
      secondaryHex: artSpec.secondaryHex,
      animBobbers,
      phase: rand() * Math.PI * 2,
      rand,
    });
    const s = 0.68 + rand() * 0.32;
    prop.scale.setScalar(s);
    prop.position.set(px, 0, pz);
    prop.rotation.y = rand() * Math.PI * 2;
    group.add(prop);
  }

  // ------------------------------------------------------------------
  // 3B. BARRACAS DE MERCADO junto do NPC mercador (ex.: Eldrin na Bastilha)
  // ------------------------------------------------------------------
  for (const npc of worldTile.npcs ?? []) {
    if (npc.role !== 'mercador') continue;
    const npcX = npc.xPct * worldSize;
    const npcY = npc.yPct * worldSize;
    const stalls = buildMarketStalls3D(
      merchantStallLayouts().map((layout) => ({
        x: toWorldX(npcX + layout.dxPx, worldSize),
        z: toWorldZ(npcY + layout.dyPx, worldSize),
        rotationY: layout.rotationY,
        variant: layout.variant,
      })),
      { eco: isMobileEco, castShadows: !isMobileEco, regGeo, regMat }
    );
    group.add(stalls);
  }

  // ------------------------------------------------------------------
  // 4. ANIMATED WEATHER / ATMOSPHERIC PARTICLES
  // ------------------------------------------------------------------
  const wp = getWeatherPalette(artSpec.weather, artSpec.accentHex);
  const particleCount = Math.round((isMobileEco ? 38 : 96) * artSpec.weatherIntensity);
  const pPos = new Float32Array(particleCount * 3);
  const pPhase = new Float32Array(particleCount);
  const span = halfSpan * 1.45;
  for (let i = 0; i < particleCount; i++) {
    pPos[i * 3] = (rand() - 0.5) * span * 2;
    pPos[i * 3 + 1] = 0.4 + rand() * 14;
    pPos[i * 3 + 2] = (rand() - 0.5) * span * 2;
    pPhase[i] = rand() * Math.PI * 2;
  }
  const pGeo = regGeo(new THREE.BufferGeometry());
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const spriteTex = createSoftParticleTexture();
  ownTex.push(spriteTex);
  const pMat = regMat(
    new THREE.PointsMaterial({
      color: wp.color,
      map: spriteTex,
      size: wp.size,
      transparent: true,
      opacity: wp.opacity,
      depthWrite: false,
      blending: artSpec.weather === 'ash' || artSpec.weather === 'mist'
        ? THREE.NormalBlending
        : THREE.AdditiveBlending,
    })
  );
  const weatherPoints = new THREE.Points(pGeo, pMat);
  weatherPoints.frustumCulled = false;
  group.add(weatherPoints);

  return {
    group,
    artSpec,
    update(elapsedSec: number, dt: number) {
      const safeDt = Math.min(0.05, Math.max(0, dt));
      for (const s of animSpinners) {
        s.obj.rotation[s.axis] += s.speed * safeDt;
      }
      for (const b of animBobbers) {
        b.obj.position.y = b.baseY + Math.sin(elapsedSec * b.speed + b.phase) * b.amp;
      }
      for (const p of animPulses) {
        p.mat.emissiveIntensity = p.base + Math.sin(elapsedSec * p.speed + p.phase) * p.amp;
      }
      const attr = pGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        const idx = i * 3;
        arr[idx] += Math.sin(elapsedSec * 0.7 + pPhase[i]) * wp.drift * safeDt;
        arr[idx + 1] += wp.riseSpeed * safeDt;
        if (wp.riseSpeed >= 0 && arr[idx + 1] > 14.5) arr[idx + 1] = 0.4;
        if (wp.riseSpeed < 0 && arr[idx + 1] < 0.25) arr[idx + 1] = 14.5;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of ownTex) t.dispose();
    },
  };
}

interface BuildCtx {
  regGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  regMat: <T extends THREE.Material>(m: T) => T;
  stoneMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshStandardMaterial;
  barkMat: THREE.MeshStandardMaterial;
  accentHex: number;
  secondaryHex: number;
  animSpinners: Array<{ obj: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }>;
  animBobbers: Array<{ obj: THREE.Object3D; baseY: number; amp: number; speed: number; phase: number }>;
}

function buildMonument(kind: MonumentKind, ctx: BuildCtx): THREE.Group {
  const g = new THREE.Group();
  const baseGeo = ctx.regGeo(new THREE.CylinderGeometry(4.2, 5.2, 1.0, 10));
  const base = new THREE.Mesh(baseGeo, ctx.stoneMat);
  base.position.y = 0.5;
  base.receiveShadow = true;
  g.add(base);

  // Degrau e borda do terraço do monumento, no estilo de pátio aprovado.
  const terraceGeo = ctx.regGeo(new THREE.CylinderGeometry(5.35, 5.95, 0.34, 10));
  const terrace = new THREE.Mesh(terraceGeo, ctx.stoneMat);
  terrace.position.y = 0.17;
  terrace.receiveShadow = true;
  g.add(terrace);
  const terraceTrimGeo = ctx.regGeo(new THREE.TorusGeometry(5.05, 0.09, 6, 36));
  const terraceTrim = new THREE.Mesh(terraceTrimGeo, ctx.trimMat);
  terraceTrim.rotation.x = Math.PI / 2;
  terraceTrim.position.y = 0.38;
  g.add(terraceTrim);

  if (
    kind === 'celestial_armillary' ||
    kind === 'golden_throne_dais' ||
    kind === 'floating_spire_cluster'
  ) {
    // Rotating gilded armillary rings or floating celestial spire
    const coreGeo = ctx.regGeo(new THREE.OctahedronGeometry(1.15, 0));
    const core = new THREE.Mesh(coreGeo, ctx.glowMat);
    core.position.y = 5.4;
    g.add(core);
    ctx.animBobbers.push({ obj: core, baseY: 5.4, amp: 0.38, speed: 1.5, phase: 0 });
    ctx.animSpinners.push({ obj: core, speed: 0.9, axis: 'y' });

    const ringGeoA = ctx.regGeo(new THREE.TorusGeometry(2.7, 0.16, 10, 40));
    const ringA = new THREE.Mesh(ringGeoA, ctx.trimMat);
    ringA.position.y = 5.4;
    g.add(ringA);
    ctx.animSpinners.push({ obj: ringA, speed: 0.45, axis: 'y' });

    const ringGeoB = ctx.regGeo(new THREE.TorusGeometry(2.1, 0.12, 10, 32));
    const ringB = new THREE.Mesh(ringGeoB, ctx.glowMat);
    ringB.position.y = 5.4;
    ringB.rotation.x = Math.PI * 0.35;
    g.add(ringB);
    ctx.animSpinners.push({ obj: ringB, speed: -0.6, axis: 'x' });

    const pillarGeo = ctx.regGeo(new THREE.CylinderGeometry(0.45, 0.62, 6.0, 8));
    for (const sx of [-2.9, 2.9]) {
      const p = new THREE.Mesh(pillarGeo, ctx.stoneMat);
      p.position.set(sx, 3.0, 0);
      g.add(p);
    }
    return g;
  }

  if (
    kind === 'ancient_world_tree' ||
    kind === 'emerald_root_arch' ||
    kind === 'moss_sanctuary_bell'
  ) {
    const trunkGeo = ctx.regGeo(new THREE.CylinderGeometry(0.85, 1.85, 6.5, 9));
    const trunk = new THREE.Mesh(trunkGeo, ctx.barkMat);
    trunk.position.y = 3.2;
    g.add(trunk);

    const canopyMat = ctx.regMat(
      new THREE.MeshStandardMaterial({
        color: kind === 'emerald_root_arch' ? 0x115e46 : 0x0f4c36,
        emissive: ctx.accentHex,
        emissiveIntensity: 0.12,
        roughness: 0.85,
      })
    );
    const canopyGeo = ctx.regGeo(new THREE.DodecahedronGeometry(2.7, 1));
    for (const [cx, cy, cz, sc] of [
      [0, 6.8, 0, 1.25],
      [-2.1, 5.9, 0.6, 0.85],
      [2.1, 6.0, -0.5, 0.9],
    ]) {
      const leaf = new THREE.Mesh(canopyGeo, canopyMat);
      leaf.position.set(cx, cy, cz);
      leaf.scale.set(sc, sc * 0.68, sc);
      g.add(leaf);
    }
    const heartGeo = ctx.regGeo(new THREE.OctahedronGeometry(0.65, 0));
    const heart = new THREE.Mesh(heartGeo, ctx.glowMat);
    heart.position.set(0, 3.4, 1.3);
    g.add(heart);
    ctx.animBobbers.push({ obj: heart, baseY: 3.4, amp: 0.22, speed: 2.0, phase: 0.6 });
    return g;
  }

  if (
    kind === 'magma_caldera' ||
    kind === 'frost_fire_monolith' ||
    kind === 'basalt_spire'
  ) {
    const spireGeo = ctx.regGeo(new THREE.ConeGeometry(1.75, 7.6, 7));
    const spire = new THREE.Mesh(spireGeo, ctx.stoneMat);
    spire.position.y = 4.2;
    g.add(spire);

    const fissureGeo = ctx.regGeo(new THREE.OctahedronGeometry(0.95, 0));
    const fissure = new THREE.Mesh(fissureGeo, ctx.glowMat);
    fissure.position.set(0, 3.1, 1.15);
    g.add(fissure);
    ctx.animBobbers.push({ obj: fissure, baseY: 3.1, amp: 0.25, speed: 1.9, phase: 0 });

    if (kind === 'frost_fire_monolith') {
      const iceMat = ctx.regMat(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.9,
          roughness: 0.14,
          metalness: 0.25,
        })
      );
      const shardGeo = ctx.regGeo(new THREE.ConeGeometry(0.95, 4.4, 5));
      const shard = new THREE.Mesh(shardGeo, iceMat);
      shard.position.set(2.2, 2.3, 0.5);
      shard.rotation.z = -0.28;
      g.add(shard);
    }
    return g;
  }

  if (
    kind === 'frozen_obelisk' ||
    kind === 'mirror_altar' ||
    kind === 'glacial_citadel_gate' ||
    kind === 'boreal_arch'
  ) {
    const crystalMat = ctx.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: ctx.accentHex,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.3,
        transparent: true,
        opacity: 0.9,
      })
    );
    const colGeo = ctx.regGeo(new THREE.CylinderGeometry(0.55, 0.95, 6.8, 6));
    for (const sx of [-2.2, 2.2]) {
      const col = new THREE.Mesh(colGeo, crystalMat);
      col.position.set(sx, 3.6, 0);
      col.rotation.z = sx < 0 ? 0.14 : -0.14;
      g.add(col);
    }
    const prismGeo = ctx.regGeo(new THREE.OctahedronGeometry(1.15, 0));
    const prism = new THREE.Mesh(prismGeo, ctx.glowMat);
    prism.position.y = 4.6;
    g.add(prism);
    ctx.animBobbers.push({ obj: prism, baseY: 4.6, amp: 0.32, speed: 1.4, phase: 0.5 });
    ctx.animSpinners.push({ obj: prism, speed: 0.75, axis: 'y' });
    return g;
  }

  // Default grand gothic arch / citadel / crypt / rift monument
  const archGeo = ctx.regGeo(new THREE.TorusGeometry(3.1, 0.58, 10, 28, Math.PI));
  const arch = new THREE.Mesh(archGeo, ctx.stoneMat);
  arch.position.y = 2.6;
  g.add(arch);

  const pilGeo = ctx.regGeo(new THREE.CylinderGeometry(0.68, 0.92, 4.2, 8));
  for (const sx of [-3.1, 3.1]) {
    const pil = new THREE.Mesh(pilGeo, ctx.stoneMat);
    pil.position.set(sx, 2.1, 0);
    g.add(pil);
  }
  const sealGeo = ctx.regGeo(new THREE.TorusGeometry(1.6, 0.12, 8, 28));
  const seal = new THREE.Mesh(sealGeo, ctx.glowMat);
  seal.position.y = 3.5;
  g.add(seal);
  ctx.animSpinners.push({ obj: seal, speed: 0.55, axis: 'z' });

  return g;
}

function buildEnvProp(
  kind: EnvPropKind,
  ctx: {
    regGeo: <T extends THREE.BufferGeometry>(g: T) => T;
    regMat: <T extends THREE.Material>(m: T) => T;
    stoneMat: THREE.MeshStandardMaterial;
    trimMat: THREE.MeshStandardMaterial;
    glowMat: THREE.MeshStandardMaterial;
    barkMat: THREE.MeshStandardMaterial;
    accentHex: number;
    secondaryHex: number;
    animBobbers: Array<{ obj: THREE.Object3D; baseY: number; amp: number; speed: number; phase: number }>;
    phase: number;
    rand: () => number;
  }
): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'ice_crystal' || kind === 'obsidian_shard' || kind === 'floating_crystal') {
    const shardGeo = ctx.regGeo(new THREE.ConeGeometry(0.45, 2.3, 5));
    const mat = kind === 'obsidian_shard' ? ctx.stoneMat : ctx.glowMat;
    const mesh = new THREE.Mesh(shardGeo, mat);
    mesh.position.y = kind === 'floating_crystal' ? 2.1 : 1.1;
    mesh.rotation.z = (ctx.rand() - 0.5) * 0.25;
    g.add(mesh);
    if (kind === 'floating_crystal') {
      ctx.animBobbers.push({ obj: mesh, baseY: 2.1, amp: 0.35, speed: 1.6, phase: ctx.phase });
    }
    return g;
  }

  if (kind === 'frost_pine' || kind === 'ancient_oak' || kind === 'charred_trunk' || kind === 'dead_tree') {
    const tGeo = ctx.regGeo(new THREE.CylinderGeometry(0.18, 0.34, 2.6, 6));
    const trunk = new THREE.Mesh(tGeo, ctx.barkMat);
    trunk.position.y = 1.3;
    g.add(trunk);
    if (kind === 'frost_pine' || kind === 'ancient_oak') {
      const fMat = ctx.regMat(
        new THREE.MeshStandardMaterial({
          color: kind === 'frost_pine' ? 0x2a5670 : 0x164e38,
          roughness: 0.85,
        })
      );
      const cGeo = ctx.regGeo(
        kind === 'frost_pine'
          ? new THREE.ConeGeometry(1.15, 2.6, 7)
          : new THREE.DodecahedronGeometry(1.15, 0)
      );
      const crown = new THREE.Mesh(cGeo, fMat);
      crown.position.y = kind === 'frost_pine' ? 3.1 : 2.9;
      g.add(crown);
    }
    return g;
  }

  if (kind === 'ember_brazier' || kind === 'sun_brazier' || kind === 'swamp_lantern') {
    const standGeo = ctx.regGeo(new THREE.CylinderGeometry(0.14, 0.26, 1.5, 6));
    const stand = new THREE.Mesh(standGeo, ctx.trimMat);
    stand.position.y = 0.75;
    g.add(stand);
    const orbGeo = ctx.regGeo(new THREE.SphereGeometry(0.28, 10, 8));
    const orb = new THREE.Mesh(orbGeo, ctx.glowMat);
    orb.position.y = 1.65;
    g.add(orb);
    return g;
  }

  if (kind === 'giant_mushroom') {
    const stemMat = ctx.regMat(new THREE.MeshLambertMaterial({ color: 0xe7dcc8 }));
    const stemGeo = ctx.regGeo(new THREE.CylinderGeometry(0.1, 0.16, 0.85, 8));
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = 0.42;
    g.add(stem);
    const capMat = ctx.regMat(
      new THREE.MeshLambertMaterial({
        color: new THREE.Color(ctx.accentHex).lerp(new THREE.Color(0xd8cfc0), 0.45),
        emissive: ctx.accentHex,
        emissiveIntensity: 0.05,
      })
    );
    const capGeo = ctx.regGeo(
      new THREE.SphereGeometry(0.42, 13, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)
    );
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 0.82;
    cap.scale.y = 0.78;
    g.add(cap);
    const spotGeo = ctx.regGeo(new THREE.SphereGeometry(0.055, 7, 5));
    for (const [sx, sy, sz] of [
      [-0.16, 1.02, 0.08],
      [0.13, 1.05, -0.09],
      [0.04, 0.97, 0.22],
    ]) {
      const spot = new THREE.Mesh(spotGeo, stemMat);
      spot.position.set(sx, sy, sz);
      spot.scale.y = 0.45;
      g.add(spot);
    }
    return g;
  }

  if (kind === 'golden_urn') {
    const urnGeo = ctx.regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.03, 0),
          new THREE.Vector2(0.34, 0.03),
          new THREE.Vector2(0.46, 0.24),
          new THREE.Vector2(0.34, 0.62),
          new THREE.Vector2(0.27, 0.92),
          new THREE.Vector2(0.44, 1.12),
          new THREE.Vector2(0.5, 1.24),
        ],
        10
      )
    );
    const urnMat = ctx.regMat(new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 0.55, metalness: 0.35 }));
    const urn = new THREE.Mesh(urnGeo, urnMat);
    g.add(urn);
    const rimGeo = ctx.regGeo(new THREE.TorusGeometry(0.46, 0.055, 6, 18));
    const rim = new THREE.Mesh(rimGeo, urnMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.24;
    g.add(rim);
    return g;
  }

  if (kind === 'war_banner') {
    const poleGeo = ctx.regGeo(new THREE.CylinderGeometry(0.055, 0.075, 3.2, 7));
    const pole = new THREE.Mesh(poleGeo, ctx.trimMat);
    pole.position.y = 1.6;
    g.add(pole);
    const clothMat = ctx.regMat(
      new THREE.MeshLambertMaterial({
        color: ctx.accentHex,
        emissive: ctx.accentHex,
        emissiveIntensity: 0.18,
        side: THREE.DoubleSide,
      })
    );
    const clothGeo = ctx.regGeo(new THREE.PlaneGeometry(0.92, 1.45));
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(0.49, 2.32, 0);
    g.add(cloth);
    const capGeo = ctx.regGeo(new THREE.OctahedronGeometry(0.16, 0));
    const cap = new THREE.Mesh(capGeo, ctx.glowMat);
    cap.position.y = 3.32;
    g.add(cap);
    return g;
  }

  if (kind === 'emerald_ferns' || kind === 'reed_cluster') {
    const leafMat = ctx.regMat(
      new THREE.MeshLambertMaterial({
        color: kind === 'emerald_ferns' ? 0x22c55e : 0x2dd4bf,
        emissive: ctx.accentHex,
        emissiveIntensity: 0.12,
      })
    );
    const bladeGeo = ctx.regGeo(new THREE.ConeGeometry(0.16, 1.35, 5));
    for (let i = 0; i < 6; i++) {
      const blade = new THREE.Mesh(bladeGeo, leafMat);
      const angle = (i / 6) * Math.PI * 2;
      blade.position.set(Math.cos(angle) * 0.28, 0.58, Math.sin(angle) * 0.28);
      blade.rotation.set(Math.sin(angle) * 0.42, angle, -Math.cos(angle) * 0.42);
      blade.scale.set(0.72, 0.82 + (i % 3) * 0.18, 0.28);
      g.add(blade);
    }
    return g;
  }

  if (kind === 'snow_drift' || kind === 'ash_mound') {
    const moundMat = ctx.regMat(
      new THREE.MeshLambertMaterial({ color: kind === 'snow_drift' ? 0xe8f4fc : 0x8a7f78 })
    );
    const moundGeo = ctx.regGeo(new THREE.DodecahedronGeometry(0.95, 1));
    const mound = new THREE.Mesh(moundGeo, moundMat);
    mound.position.y = 0.24;
    mound.scale.set(1.35, 0.42, 1.05);
    g.add(mound);
    return g;
  }

  if (kind === 'magma_vent') {
    const ventGeo = ctx.regGeo(new THREE.ConeGeometry(0.85, 1.15, 8));
    const vent = new THREE.Mesh(ventGeo, ctx.stoneMat);
    vent.position.y = 0.55;
    g.add(vent);
    const coreGeo = ctx.regGeo(new THREE.SphereGeometry(0.34, 9, 6));
    const core = new THREE.Mesh(coreGeo, ctx.glowMat);
    core.position.y = 1.08;
    core.scale.y = 0.45;
    g.add(core);
    return g;
  }

  if (kind === 'tombstone') {
    const slabGeo = ctx.regGeo(new THREE.BoxGeometry(0.82, 1.35, 0.18));
    const slab = new THREE.Mesh(slabGeo, ctx.stoneMat);
    slab.position.y = 0.68;
    slab.rotation.z = -0.06;
    g.add(slab);
    const topGeo = ctx.regGeo(new THREE.CylinderGeometry(0.41, 0.41, 0.18, 12));
    const top = new THREE.Mesh(topGeo, ctx.stoneMat);
    top.rotation.x = Math.PI / 2;
    top.position.y = 1.36;
    g.add(top);
    const runeGeo = ctx.regGeo(new THREE.OctahedronGeometry(0.14, 0));
    const rune = new THREE.Mesh(runeGeo, ctx.glowMat);
    rune.position.set(0, 0.86, 0.14);
    g.add(rune);
    return g;
  }

  if (kind === 'bone_cairn') {
    const boneMat = ctx.regMat(new THREE.MeshLambertMaterial({ color: 0xe8dcc4 }));
    const skullGeo = ctx.regGeo(new THREE.SphereGeometry(0.34, 9, 7));
    for (const [sx, sy, sz, sc] of [
      [-0.34, 0.28, 0.05, 0.9],
      [0.3, 0.26, -0.12, 0.78],
      [0, 0.62, 0.12, 0.68],
    ]) {
      const skull = new THREE.Mesh(skullGeo, boneMat);
      skull.position.set(sx, sy, sz);
      skull.scale.set(sc, sc * 0.82, sc);
      g.add(skull);
    }
    const boneGeo = ctx.regGeo(new THREE.CylinderGeometry(0.055, 0.055, 1.25, 6));
    for (const rz of [-0.72, 0.72]) {
      const bone = new THREE.Mesh(boneGeo, boneMat);
      bone.position.y = 0.72;
      bone.rotation.z = rz;
      g.add(bone);
    }
    return g;
  }

  if (kind === 'ruined_arch_stone') {
    const archGeo = ctx.regGeo(new THREE.TorusGeometry(1.05, 0.2, 7, 18, Math.PI));
    const arch = new THREE.Mesh(archGeo, ctx.stoneMat);
    arch.position.y = 1.25;
    g.add(arch);
    const legGeo = ctx.regGeo(new THREE.CylinderGeometry(0.2, 0.28, 1.45, 7));
    for (const sx of [-1.05, 1.05]) {
      const leg = new THREE.Mesh(legGeo, ctx.stoneMat);
      leg.position.set(sx, 0.72, 0);
      g.add(leg);
    }
    return g;
  }

  if (kind === 'moss_monolith') {
    const monolithGeo = ctx.regGeo(new THREE.CylinderGeometry(0.42, 0.62, 2.25, 4));
    const monolith = new THREE.Mesh(monolithGeo, ctx.stoneMat);
    monolith.position.y = 1.12;
    monolith.rotation.y = Math.PI * 0.25;
    g.add(monolith);
    const mossMat = ctx.regMat(new THREE.MeshLambertMaterial({ color: 0x22c55e }));
    const mossGeo = ctx.regGeo(new THREE.BoxGeometry(0.72, 0.16, 0.72));
    const moss = new THREE.Mesh(mossGeo, mossMat);
    moss.position.y = 2.3;
    moss.rotation.y = Math.PI * 0.25;
    g.add(moss);
    return g;
  }

  if (kind === 'willow_root') {
    const rootGeo = ctx.regGeo(new THREE.CylinderGeometry(0.11, 0.24, 1.65, 6));
    for (let i = 0; i < 4; i++) {
      const root = new THREE.Mesh(rootGeo, ctx.barkMat);
      const angle = (i / 4) * Math.PI * 2;
      root.position.set(Math.cos(angle) * 0.42, 0.62, Math.sin(angle) * 0.42);
      root.rotation.set(Math.sin(angle) * 0.58, angle, -Math.cos(angle) * 0.58);
      g.add(root);
    }
    const leafMat = ctx.regMat(new THREE.MeshLambertMaterial({ color: 0x2e9458 }));
    const leafGeo = ctx.regGeo(new THREE.DodecahedronGeometry(0.62, 0));
    const leaves = new THREE.Mesh(leafGeo, leafMat);
    leaves.position.y = 1.55;
    leaves.scale.y = 0.68;
    g.add(leaves);
    return g;
  }

  // Coluna de pedra com base, capitel e cristal — nunca um cilindro pelado.
  const pillarHeight = 2.4 + ctx.rand() * 1.4;
  const pGeo = ctx.regGeo(new THREE.CylinderGeometry(0.28, 0.42, pillarHeight, 8));
  const pillar = new THREE.Mesh(pGeo, ctx.stoneMat);
  pillar.position.y = pillarHeight * 0.5;
  g.add(pillar);
  const baseGeo = ctx.regGeo(new THREE.CylinderGeometry(0.58, 0.68, 0.28, 8));
  const base = new THREE.Mesh(baseGeo, ctx.trimMat);
  base.position.y = 0.14;
  g.add(base);
  const capitalGeo = ctx.regGeo(new THREE.BoxGeometry(0.78, 0.24, 0.78));
  const capital = new THREE.Mesh(capitalGeo, ctx.trimMat);
  capital.position.y = pillarHeight + 0.1;
  g.add(capital);
  const capGeo = ctx.regGeo(new THREE.OctahedronGeometry(0.3, 0));
  const cap = new THREE.Mesh(capGeo, ctx.glowMat);
  cap.position.y = pillarHeight + 0.52;
  g.add(cap);
  return g;
}
