import * as THREE from 'three';
import { Obstacle } from '../engine';
import { CampaignChapterId, MapDefinition, MapId, WorldMapTile } from '../../types/game';
import { getWorldMapArtSpec, MapRegionArtId } from '../../data/worldMapArt';
import {
  applyAnimatedWaterShader,
  applyAntiTilingGroundShader,
  computeBloomEmissiveIntensity,
  ProceduralTexturePack,
  resolveBiomePaletteForScene,
  toWorldSize,
  toWorldX,
  toWorldZ,
  WORLD_SCALE,
} from './materials';
import { buildMapCourtyardStyle3D } from './mapCourtyardStyle3d';
import { resolveCinematicProfile } from './cinematicGraphics3d';

export interface EnvironmentVisualDiagnostics {
  worldTileId: string | null;
  mapId: MapId;
  artTitle: string;
  region: MapRegionArtId | 'legacy_fallback';
  groundColorHex: string;
  foliageColorHex: string;
  accentColorHex: string;
  usedFallback: boolean;
}

export interface Environment3DHandle {
  group: THREE.Group;
  diagnostics: EnvironmentVisualDiagnostics;
  update: (elapsedSec: number, dt: number) => void;
  updateOcclusion: (cameraPos: THREE.Vector3, playerX: number, playerZ: number, dt: number) => void;
  dispose: () => void;
}

interface BiomeVisualSpec {
  barkHex: number;
  foliageA: number;
  foliageB: number;
  foliageC: number;
  grassColors: [number, number, number];
  metalHex: number;
  stoneTintMul: number;
  crystalRoughness: number;
  crystalMetalness: number;
  hasVolcanicFlames: boolean;
  hasFrostSheen: boolean;
  isShadowForest: boolean;
  isCelestial: boolean;
}

const BIOME_VISUAL_SPECS: Record<MapId, BiomeVisualSpec> = {
  cursed_forest: {
    barkHex: 0x2b1d2e,
    foliageA: 0x3d2066,
    foliageB: 0x2c2766,
    foliageC: 0x5a3194,
    grassColors: [0x2d1f4d, 0x233834, 0x3a245e],
    metalHex: 0x64748b,
    stoneTintMul: 1.24,
    crystalRoughness: 0.22,
    crystalMetalness: 0.28,
    hasVolcanicFlames: false,
    hasFrostSheen: false,
    isShadowForest: false,
    isCelestial: false,
  },
  shadow_forest: {
    barkHex: 0x161022,
    foliageA: 0x2c1650,
    foliageB: 0x211240,
    foliageC: 0x52218a,
    grassColors: [0x1c1233, 0x291547, 0x151b2c],
    metalHex: 0x4c1d95,
    stoneTintMul: 1.05,
    crystalRoughness: 0.18,
    crystalMetalness: 0.36,
    hasVolcanicFlames: false,
    hasFrostSheen: false,
    isShadowForest: true,
    isCelestial: false,
  },
  ancestral_forest: {
    barkHex: 0x2e281d,
    foliageA: 0x17663f,
    foliageB: 0x1f7a4d,
    foliageC: 0x2a995f,
    grassColors: [0x184730, 0x23593a, 0x1b3d28],
    metalHex: 0xb45309,
    stoneTintMul: 1.2,
    crystalRoughness: 0.24,
    crystalMetalness: 0.22,
    hasVolcanicFlames: false,
    hasFrostSheen: false,
    isShadowForest: false,
    isCelestial: false,
  },
  eldoria_ruins: {
    barkHex: 0x2b2432,
    foliageA: 0x3d2f5c,
    foliageB: 0x2f2749,
    foliageC: 0x554276,
    grassColors: [0x32332a, 0x2c2242, 0x403528],
    metalHex: 0xd97706,
    stoneTintMul: 1.25,
    crystalRoughness: 0.24,
    crystalMetalness: 0.34,
    hasVolcanicFlames: false,
    hasFrostSheen: false,
    isShadowForest: false,
    isCelestial: false,
  },
  celestial_temple: {
    barkHex: 0x3b3123,
    foliageA: 0x3d3221,
    foliageB: 0x4a3d27,
    foliageC: 0x6b5632,
    grassColors: [0x423822, 0x2f3b28, 0x574829],
    metalHex: 0xfbbf24,
    stoneTintMul: 1.48,
    crystalRoughness: 0.16,
    crystalMetalness: 0.48,
    hasVolcanicFlames: false,
    hasFrostSheen: false,
    isShadowForest: false,
    isCelestial: true,
  },
  abyssal_cavern: {
    barkHex: 0x1c2436,
    foliageA: 0x162238,
    foliageB: 0x1e2e4a,
    foliageC: 0x263f63,
    grassColors: [0x182b3f, 0x241e4a, 0x1a3842],
    metalHex: 0x475569,
    stoneTintMul: 1.22,
    crystalRoughness: 0.16,
    crystalMetalness: 0.38,
    hasVolcanicFlames: false,
    hasFrostSheen: false,
    isShadowForest: false,
    isCelestial: false,
  },
  lost_volcano: {
    barkHex: 0x241512,
    foliageA: 0x2e1714,
    foliageB: 0x3c1b15,
    foliageC: 0x4a1f16,
    grassColors: [0x331c17, 0x401e14, 0x291513],
    metalHex: 0x7c2d12,
    stoneTintMul: 1.18,
    crystalRoughness: 0.28,
    crystalMetalness: 0.3,
    hasVolcanicFlames: true,
    hasFrostSheen: false,
    isShadowForest: false,
    isCelestial: false,
  },
  frozen_valley: {
    barkHex: 0x1e344a,
    foliageA: 0x1a3852,
    foliageB: 0x244c6e,
    foliageC: 0x336991,
    grassColors: [0x1d3b54, 0x285272, 0x172c42],
    metalHex: 0x94a3b8,
    stoneTintMul: 1.38,
    crystalRoughness: 0.12,
    crystalMetalness: 0.24,
    hasVolcanicFlames: false,
    hasFrostSheen: true,
    isShadowForest: false,
    isCelestial: false,
  },
  deep_dungeon: {
    barkHex: 0x26151e,
    foliageA: 0x2c141d,
    foliageB: 0x201018,
    foliageC: 0x3e1a27,
    grassColors: [0x331c29, 0x281b30, 0x3d2224],
    metalHex: 0x64748b,
    stoneTintMul: 1.22,
    crystalRoughness: 0.24,
    crystalMetalness: 0.35,
    hasVolcanicFlames: true,
    hasFrostSheen: false,
    isShadowForest: false,
    isCelestial: false,
  },
};

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createOrganicBarkBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const can = document.createElement('canvas');
  can.width = size;
  can.height = size;
  const ctx = can.getContext('2d')!;
  ctx.fillStyle = '#7e7e7e';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRand(91421);
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 14 + rand() * 34;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(32,32,32,0.52)' : 'rgba(216,216,216,0.36)';
    ctx.fillRect(x, y, 1.8 + rand() * 1.4, h);
  }
  const tex = new THREE.CanvasTexture(can);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  return tex;
}

function createOrganicLeafBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const can = document.createElement('canvas');
  can.width = size;
  can.height = size;
  const ctx = can.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRand(44197);
  for (let i = 0; i < 260; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 3 + rand() * 6;
    const ry = 2 + rand() * 4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(42,42,42,0.4)' : 'rgba(205,205,205,0.34)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(can);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Builds a tapered organic TubeGeometry along a 3D CatmullRomCurve3
 * so twisted trunks, roots, and branches taper smoothly from thick base to narrow tip.
 */
function createTaperedTubeGeometry(
  points: THREE.Vector3[],
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const vertex = new THREE.Vector3();
  const center = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, center);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(u, 0.85));

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const gnarl = 1.0 + Math.sin(u * Math.PI * 3 + j * 1.7) * 0.08;
      const r = radius * gnarl;
      vertex.x = center.x + r * (cos * N.x + sin * B.x);
      vertex.y = center.y + r * (cos * N.y + sin * B.y);
      vertex.z = center.z + r * (cos * N.z + sin * B.z);
      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(j / radialSegments, u * 2.5);
    }
  }

  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth sculpted organic foliage/boulder volume (no low-poly flat triangles)
 * with continuous vertex displacement and smooth vertex normals.
 */
function createOrganicSculptedClump(
  radius: number,
  detail: number,
  seed: number,
  squashY = 0.72
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 - seed * 0.7);
    const n2 = Math.sin(v.z * 3.5 + seed * 1.3) * 0.5;
    const scale = 0.86 + (n1 + n2) * 0.14;
    const yFactor = v.y < 0 ? squashY * 0.78 : squashY * 1.08;
    pos.setXYZ(i, v.x * scale, v.y * scale * yFactor, v.z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single BufferGeometry containing a stylized 5-blade arched grass tuft
 * so hundreds of tufts render in 1 single InstancedMesh draw call.
 */
function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const blades = [
    { angle: 0.0, lean: 0.22, h: 0.58, w: 0.085, offX: 0.0, offZ: 0.0 },
    { angle: 1.28, lean: 0.28, h: 0.48, w: 0.075, offX: 0.05, offZ: 0.04 },
    { angle: 2.52, lean: 0.25, h: 0.54, w: 0.08, offX: -0.05, offZ: 0.05 },
    { angle: 3.78, lean: 0.3, h: 0.44, w: 0.07, offX: -0.04, offZ: -0.05 },
    { angle: 5.05, lean: 0.24, h: 0.52, w: 0.075, offX: 0.05, offZ: -0.04 },
  ];

  for (const b of blades) {
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const tx = -sa;
    const tz = ca;

    const p0x = b.offX - tx * b.w * 0.5;
    const p0z = b.offZ - tz * b.w * 0.5;
    const p1x = b.offX + tx * b.w * 0.5;
    const p1z = b.offZ + tz * b.w * 0.5;

    const midLean = b.lean * 0.42;
    const p2x = b.offX + ca * midLean - tx * b.w * 0.32;
    const p2y = b.h * 0.54;
    const p2z = b.offZ + sa * midLean - tz * b.w * 0.32;
    const p3x = b.offX + ca * midLean + tx * b.w * 0.32;
    const p3y = b.h * 0.54;
    const p3z = b.offZ + sa * midLean + tz * b.w * 0.32;

    const p4x = b.offX + ca * b.lean;
    const p4y = b.h;
    const p4z = b.offZ + sa * b.lean;

    positions.push(
      p0x, 0, p0z,
      p1x, 0, p1z,
      p2x, p2y, p2z,
      p3x, p3y, p3z,
      p4x, p4y, p4z
    );
    for (let k = 0; k < 5; k++) normals.push(ca * 0.3, 0.92, sa * 0.3);

    indices.push(
      vertOffset + 0, vertOffset + 1, vertOffset + 2,
      vertOffset + 1, vertOffset + 3, vertOffset + 2,
      vertOffset + 2, vertOffset + 3, vertOffset + 4
    );
    vertOffset += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single merged BufferGeometry containing a 3-shard sculpted arcane crystal cluster
 * so dozens of glowing clusters render in 1 InstancedMesh draw call.
 */
function createArcaneCrystalClusterGeometry(): THREE.BufferGeometry {
  const shards = [
    { r: 0.16, h: 0.92, ox: 0, oz: 0, rx: 0.06, rz: -0.05 },
    { r: 0.115, h: 0.62, ox: 0.14, oz: 0.09, rx: 0.22, rz: -0.36 },
    { r: 0.105, h: 0.52, ox: -0.13, oz: -0.07, rx: -0.25, rz: 0.34 },
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const tmp = new THREE.Vector3();

  for (const sh of shards) {
    const segs = 6;
    euler.set(sh.rx, 0, sh.rz);
    quat.setFromEuler(euler);

    const localPts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      localPts.push(new THREE.Vector3(Math.cos(a) * sh.r * 0.85, -0.05, Math.sin(a) * sh.r * 0.85));
    }
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      localPts.push(new THREE.Vector3(Math.cos(a) * sh.r, sh.h * 0.66, Math.sin(a) * sh.r));
    }
    localPts.push(new THREE.Vector3(0, sh.h, 0));

    for (const p of localPts) {
      tmp.copy(p).applyQuaternion(quat);
      positions.push(tmp.x + sh.ox, tmp.y, tmp.z + sh.oz);
    }

    const apex = vOffset + segs * 2;
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      const b0 = vOffset + i;
      const b1 = vOffset + next;
      const s0 = vOffset + segs + i;
      const s1 = vOffset + segs + next;
      indices.push(b0, b1, s1);
      indices.push(b0, s1, s0);
      indices.push(s0, s1, apex);
    }
    vOffset += localPts.length;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a sharp stratified craggy dark-fantasy mountain peak (replaces rounded horizon blobs).
 */
function createStratifiedMountainPeakGeo(isEco: boolean): THREE.BufferGeometry {
  const segsR = isEco ? 10 : 14;
  const segsH = isEco ? 6 : 9;
  const geo = new THREE.ConeGeometry(5.6, 13.5, segsR, segsH);
  geo.translate(0, 6.75, 0);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const hT = THREE.MathUtils.clamp(v.y / 13.5, 0, 1);
    const ang = Math.atan2(v.z, v.x);
    // Sharp angular ridge ribs + stratified rock shelves
    const ridge = Math.abs(Math.sin(ang * 3.0 + hT * 1.4)) * 0.34;
    const strata = Math.sin(hT * Math.PI * 7) * 0.08 * (1 - hT);
    const radialScale = (1.0 + ridge + strata) * (1.0 - hT * 0.14);
    v.x *= radialScale;
    v.z *= radialScale * 0.88;
    // Slight wind-carved peak shear
    v.x += hT * hT * 0.85;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled crenellated stone fortress curtain wall (ExtrudeGeometry, zero BoxGeometry).
 */
function createBattlementWallGeo(width: number, height: number, depth: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height);
  // Crenellated merlons across top edge
  const merlons = 5;
  const step = width / merlons;
  for (let m = merlons - 1; m >= 0; m--) {
    const xR = -hw + (m + 1) * step;
    const xL = -hw + m * step;
    const gap = step * 0.34;
    shape.lineTo(xR, height);
    shape.lineTo(xR - gap * 0.5, height);
    shape.lineTo(xR - gap * 0.5, height + 0.58);
    shape.lineTo(xL + gap * 0.5, height + 0.58);
    shape.lineTo(xL + gap * 0.5, height);
  }
  shape.lineTo(-hw, height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.06,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Pointed gothic cathedral arch & buttress pier silhouette (ExtrudeGeometry).
 */
function createGothicCathedralArchGeo(span: number, height: number, depth: number): THREE.BufferGeometry {
  const hw = span * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw - 0.55, 0);
  shape.lineTo(-hw + 0.15, 0);
  shape.lineTo(-hw + 0.15, height * 0.62);
  shape.quadraticCurveTo(-hw * 0.4, height * 0.94, 0, height);
  shape.quadraticCurveTo(hw * 0.4, height * 0.94, hw - 0.15, height * 0.62);
  shape.lineTo(hw - 0.15, 0);
  shape.lineTo(hw + 0.55, 0);
  shape.lineTo(hw + 0.68, height * 0.66);
  shape.quadraticCurveTo(hw * 0.45, height * 1.12, 0, height * 1.18);
  shape.quadraticCurveTo(-hw * 0.45, height * 1.12, -hw - 0.68, height * 0.66);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.07,
    bevelThickness: 0.07,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Octagonal buttressed medieval watchtower body (LatheGeometry with cornice & battlements).
 */
function createMedievalBastionTowerGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.95, 0.0),
    new THREE.Vector2(1.85, 0.7),
    new THREE.Vector2(1.52, 1.3),
    new THREE.Vector2(1.42, 5.2),
    new THREE.Vector2(1.74, 5.55),
    new THREE.Vector2(1.78, 6.25),
    new THREE.Vector2(1.48, 6.25),
    new THREE.Vector2(1.48, 5.7),
    new THREE.Vector2(0.0, 5.7),
  ];
  return new THREE.LatheGeometry(pts, 8);
}

/**
 * Steep gothic spire roof for medieval castle towers.
 */
function createGothicSpireRoofGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(1.86, 0.0),
    new THREE.Vector2(1.42, 0.8),
    new THREE.Vector2(0.84, 2.2),
    new THREE.Vector2(0.26, 3.8),
    new THREE.Vector2(0.0, 4.6),
  ];
  return new THREE.LatheGeometry(pts, 8);
}

function hashMapId(id: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

interface RegionSurfaceOverride {
  groundHex: number;
  groundRoughness: number;
  groundMetalness: number;
  groundBumpScale: number;
  barkHex: number;
  foliageA: number;
  foliageB: number;
  foliageC: number;
  accentHex: number;
}

const REGION_SURFACE_OVERRIDES: Record<MapRegionArtId, RegionSurfaceOverride> = {
  hub: {
    groundHex: 0x8a8198,
    groundRoughness: 0.78,
    groundMetalness: 0.14,
    groundBumpScale: 0.26,
    barkHex: 0x3b2c22,
    foliageA: 0x1f5636,
    foliageB: 0x2a7046,
    foliageC: 0x3a8f57,
    accentHex: 0xf59e0b,
  },
  ignar: {
    groundHex: 0x6e3a2c,
    groundRoughness: 0.86,
    groundMetalness: 0.12,
    groundBumpScale: 0.34,
    barkHex: 0x1e1310,
    foliageA: 0x4a1912,
    foliageB: 0x6b2114,
    foliageC: 0x9a3412,
    accentHex: 0xf97316,
  },
  glacius: {
    groundHex: 0xcbe3f2,
    groundRoughness: 0.42,
    groundMetalness: 0.18,
    groundBumpScale: 0.18,
    barkHex: 0x2d3f50,
    foliageA: 0x1f4e6b,
    foliageB: 0x2e7196,
    foliageC: 0x58a6cc,
    accentHex: 0x38bdf8,
  },
  sylvara: {
    groundHex: 0x447a55,
    groundRoughness: 0.88,
    groundMetalness: 0.04,
    groundBumpScale: 0.24,
    barkHex: 0x473322,
    foliageA: 0x17663f,
    foliageB: 0x228552,
    foliageC: 0x35ad68,
    accentHex: 0x34d399,
  },
  noxar: {
    groundHex: 0x3a4d4a,
    groundRoughness: 0.82,
    groundMetalness: 0.09,
    groundBumpScale: 0.3,
    barkHex: 0x201d26,
    foliageA: 0x1f4a3d,
    foliageB: 0x2a6350,
    foliageC: 0x37805f,
    accentHex: 0x10b981,
  },
  aetherion: {
    groundHex: 0xd8cbb2,
    groundRoughness: 0.48,
    groundMetalness: 0.2,
    groundBumpScale: 0.16,
    barkHex: 0x6b5638,
    foliageA: 0x7d6836,
    foliageB: 0xa68942,
    foliageC: 0xd4b259,
    accentHex: 0xfbbf24,
  },
};

function varyColor(hex: number, seed: number, hueAmt = 0.035, lightAmt = 0.06): THREE.Color {
  const col = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  const dh = (((seed & 0xff) / 255) - 0.5) * 2 * hueAmt;
  const dl = ((((seed >> 8) & 0xff) / 255) - 0.5) * 2 * lightAmt;
  col.setHSL((hsl.h + dh + 1) % 1, hsl.s, Math.max(0.08, Math.min(0.92, hsl.l + dl)));
  return col;
}

export function buildEnvironment3D(
  map: MapDefinition,
  obstacles: Obstacle[],
  worldSizePx: number,
  textures: ProceduralTexturePack,
  castShadows: boolean,
  quality: 'high' | 'balanced' | 'mobile_eco',
  chapterId?: CampaignChapterId | null,
  worldTile?: WorldMapTile | null
): Environment3DHandle {
  const group = new THREE.Group();
  const basePalette = resolveBiomePaletteForScene(map.id, chapterId);
  const artSpec = getWorldMapArtSpec(worldTile?.id);
  const regionOverride = artSpec ? REGION_SURFACE_OVERRIDES[artSpec.region] : null;
  const coordSalt = worldTile ? (worldTile.coords.x + 7) * 73856093 ^ (worldTile.coords.y + 7) * 19349663 : 0;
  const mapSeed = (worldTile?.id ? hashMapId(worldTile.id) : hashMapId(map.id)) ^ coordSalt;

  // Build effective biome visual spec and palette driven by the specific world tile
  const effectiveGroundCol = regionOverride
    ? varyColor(regionOverride.groundHex, mapSeed, 0.055, 0.085)
    : varyColor(0xffffff, mapSeed, 0.02, 0.03);
  const effectiveBarkCol = regionOverride
    ? varyColor(regionOverride.barkHex, mapSeed >> 2, 0.04, 0.06)
    : new THREE.Color(BIOME_VISUAL_SPECS[map.id].barkHex);
  const effectiveFoliageA = regionOverride
    ? varyColor(regionOverride.foliageA, mapSeed >> 3, 0.065, 0.085)
    : new THREE.Color(BIOME_VISUAL_SPECS[map.id].foliageA);
  const effectiveFoliageB = regionOverride
    ? varyColor(regionOverride.foliageB, mapSeed >> 4, 0.065, 0.085)
    : new THREE.Color(BIOME_VISUAL_SPECS[map.id].foliageB);
  const effectiveFoliageC = regionOverride
    ? varyColor(regionOverride.foliageC, mapSeed >> 5, 0.065, 0.085)
    : new THREE.Color(BIOME_VISUAL_SPECS[map.id].foliageC);
  const effectiveAccentHex = artSpec?.accentHex ?? basePalette.accentNum;

  const palette = artSpec
    ? {
        ...basePalette,
        accentNum: effectiveAccentHex,
        secondaryNum: artSpec.secondaryHex,
        crackGlow: artSpec.region === 'ignar'
          ? '#fb923c'
          : artSpec.region === 'glacius'
            ? '#7dd3fc'
            : artSpec.region === 'sylvara'
              ? '#4ade80'
              : artSpec.region === 'aetherion'
                ? '#fde047'
                : basePalette.crackGlow,
      }
    : basePalette;

  const baseBiomeSpec = BIOME_VISUAL_SPECS[map.id];
  const biomeSpec: BiomeVisualSpec = regionOverride
    ? {
        ...baseBiomeSpec,
        barkHex: effectiveBarkCol.getHex(),
        foliageA: effectiveFoliageA.getHex(),
        foliageB: effectiveFoliageB.getHex(),
        foliageC: effectiveFoliageC.getHex(),
        hasVolcanicFlames: artSpec!.region === 'ignar',
        hasFrostSheen: artSpec!.region === 'glacius',
        isShadowForest: artSpec!.region === 'noxar',
        isCelestial: artSpec!.region === 'aetherion',
      }
    : baseBiomeSpec;

  const diagnostics: EnvironmentVisualDiagnostics = {
    worldTileId: worldTile?.id ?? null,
    mapId: map.id,
    artTitle: artSpec?.artTitle ?? map.name,
    region: artSpec?.region ?? 'legacy_fallback',
    groundColorHex: `#${effectiveGroundCol.getHexString()}`,
    foliageColorHex: `#${effectiveFoliageB.getHexString()}`,
    accentColorHex: `#${new THREE.Color(effectiveAccentHex).getHexString()}`,
    usedFallback: !artSpec,
  };

  const arenaSize = worldSizePx * WORLD_SCALE;
  const halfArena = arenaSize * 0.5;
  const isEco = quality === 'mobile_eco';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTextures.push(t);
    return t;
  };

  const barkBumpTex = trackTex(createOrganicBarkBumpTexture());
  const leafBumpTex = trackTex(createOrganicLeafBumpTexture());

  // 1. Extended Ground Plane with Per-Map PBR Color, Roughness & Anti-Tiling Shader
  const groundSize = Math.max(200, Math.ceil(arenaSize + 130));
  const groundGeo = trackGeo(new THREE.PlaneGeometry(groundSize, groundSize));
  groundGeo.rotateX(-Math.PI / 2);

  const tileScale = groundSize / 9.2;
  textures.groundColor.repeat.set(tileScale, tileScale);
  textures.groundBump.repeat.set(tileScale, tileScale);
  textures.groundRoughness.repeat.set(tileScale, tileScale);
  textures.groundNormal.repeat.set(tileScale, tileScale);

  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: effectiveGroundCol,
      map: textures.groundColor,
      bumpMap: textures.groundBump,
      bumpScale: regionOverride ? regionOverride.groundBumpScale : 0.28,
      normalMap: textures.groundNormal,
      normalScale: new THREE.Vector2(isEco ? 0.45 : 0.85, isEco ? 0.45 : 0.85),
      roughnessMap: textures.groundRoughness,
      roughness: regionOverride
        ? regionOverride.groundRoughness
        : biomeSpec.hasFrostSheen
          ? 0.62
          : 0.88,
      metalness: regionOverride
        ? regionOverride.groundMetalness
        : biomeSpec.hasFrostSheen
          ? 0.14
          : 0.08,
    })
  );
  const groundFissures = applyAntiTilingGroundShader(
    groundMat,
    palette,
    resolveCinematicProfile(quality, map.id).groundWetness
  );

  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 2. Central Runic Arena Seal + Carved Stone Dais Rim
  const sealGeo = trackGeo(new THREE.PlaneGeometry(15.5, 15.5));
  sealGeo.rotateX(-Math.PI / 2);
  const sealMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.runeSealTexture,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const sealMesh = new THREE.Mesh(sealGeo, sealMat);
  sealMesh.position.y = 0.03;
  group.add(sealMesh);

  const daisRingGeo = trackGeo(new THREE.RingGeometry(7.2, 7.85, 48));
  daisRingGeo.rotateX(-Math.PI / 2);
  const daisRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.stoneLight).multiplyScalar(biomeSpec.stoneTintMul),
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.12,
      roughness: 0.7,
      metalness: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const daisRing = new THREE.Mesh(daisRingGeo, daisRingMat);
  daisRing.position.y = 0.022;
  daisRing.receiveShadow = true;
  group.add(daisRing);

  // Playable arena boundary arcane rune border
  const borderPts = [
    new THREE.Vector3(-halfArena, 0.06, -halfArena),
    new THREE.Vector3(halfArena, 0.06, -halfArena),
    new THREE.Vector3(halfArena, 0.06, halfArena),
    new THREE.Vector3(-halfArena, 0.06, halfArena),
    new THREE.Vector3(-halfArena, 0.06, -halfArena),
  ];
  const borderGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(borderPts));
  const borderMat = trackMat(
    new THREE.LineBasicMaterial({
      color: palette.accentNum,
      transparent: true,
      opacity: 0.42,
    })
  );
  group.add(new THREE.Line(borderGeo, borderMat));

  // Shared Smooth PBR Materials (zero flatShading — full bump/roughness micro-surface detail)
  const darkStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(map.obstaclePrimary).multiplyScalar(biomeSpec.stoneTintMul),
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.18,
      roughness: biomeSpec.hasFrostSheen ? 0.44 : 0.82,
      metalness: biomeSpec.hasFrostSheen ? 0.18 : 0.14,
    })
  );
  const weatheredStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.stoneLight).multiplyScalar(biomeSpec.stoneTintMul),
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.16,
      roughness: biomeSpec.isCelestial ? 0.48 : 0.74,
      metalness: biomeSpec.isCelestial ? 0.26 : 0.16,
    })
  );
  const forgedMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: biomeSpec.metalHex,
      bumpMap: textures.metalBrushedBump,
      bumpScale: 0.06,
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: biomeSpec.barkHex,
      bumpMap: barkBumpTex,
      bumpScale: 0.16,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const foliageDeepMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: biomeSpec.foliageA,
      bumpMap: leafBumpTex,
      bumpScale: 0.11,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const foliageMidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: biomeSpec.foliageB,
      bumpMap: leafBumpTex,
      bumpScale: 0.11,
      roughness: 0.8,
      metalness: 0.05,
    })
  );
  const foliageHighlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: biomeSpec.foliageC,
      bumpMap: leafBumpTex,
      bumpScale: 0.1,
      roughness: 0.74,
      metalness: 0.06,
    })
  );
  const accentEmissiveCol = new THREE.Color(palette.accentNum).lerp(new THREE.Color(0xffffff), 0.12);
  const accentBloomInt = computeBloomEmissiveIntensity(accentEmissiveCol, 1.5, 2.0, 4.4);
  const glowAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.accentNum,
      emissive: accentEmissiveCol,
      emissiveIntensity: accentBloomInt,
      roughness: biomeSpec.crystalRoughness,
      metalness: biomeSpec.crystalMetalness,
    })
  );
  const flameInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 2.35,
      roughness: 0.3,
      metalness: 0.05,
    })
  );
  const flameOuterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.85,
      roughness: 0.38,
      metalness: 0.0,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  const shadowDecalMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowTexture,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const groundLightPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.glowSpriteTexture,
      color: biomeSpec.hasVolcanicFlames ? 0xf97316 : palette.accentNum,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Sculpted reusable geometries (high-resolution smooth organic forms)
  const shadowDiscGeo = trackGeo(new THREE.PlaneGeometry(2, 2));
  shadowDiscGeo.rotateX(-Math.PI / 2);

  const pillarLathePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.18, 0.0),
    new THREE.Vector2(1.18, 0.28),
    new THREE.Vector2(0.98, 0.42),
    new THREE.Vector2(0.86, 0.58),
    new THREE.Vector2(0.76, 0.72),
    new THREE.Vector2(0.7, 2.85),
    new THREE.Vector2(0.84, 3.05),
    new THREE.Vector2(1.06, 3.35),
    new THREE.Vector2(0.0, 3.35),
  ];
  const sculptedPillarGeo = trackGeo(new THREE.LatheGeometry(pillarLathePts, isEco ? 12 : 18));

  const brokenPillarPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.16, 0.0),
    new THREE.Vector2(1.16, 0.28),
    new THREE.Vector2(0.95, 0.44),
    new THREE.Vector2(0.8, 0.62),
    new THREE.Vector2(0.74, 2.05),
    new THREE.Vector2(0.56, 2.34),
    new THREE.Vector2(0.24, 2.18),
    new THREE.Vector2(0.0, 2.05),
  ];
  const brokenPillarGeo = trackGeo(new THREE.LatheGeometry(brokenPillarPts, isEco ? 10 : 14));

  const twistedTrunkGeoA = trackGeo(
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(0.0, -0.05, 0.0),
        new THREE.Vector3(0.18, 0.85, 0.14),
        new THREE.Vector3(-0.16, 1.85, 0.2),
        new THREE.Vector3(0.12, 2.8, -0.1),
        new THREE.Vector3(0.04, 3.55, 0.02),
      ],
      12,
      0.56,
      0.16,
      isEco ? 8 : 10
    )
  );
  const twistedTrunkGeoB = trackGeo(
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(0.0, -0.05, 0.0),
        new THREE.Vector3(-0.2, 0.9, -0.1),
        new THREE.Vector3(0.18, 1.95, -0.18),
        new THREE.Vector3(-0.12, 2.9, 0.14),
        new THREE.Vector3(-0.04, 3.65, -0.02),
      ],
      12,
      0.58,
      0.17,
      isEco ? 8 : 10
    )
  );

  const exposedRootGeo = trackGeo(
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(0.18, 0.88, 0.0),
        new THREE.Vector3(0.54, 0.56, 0.14),
        new THREE.Vector3(0.95, 0.24, 0.24),
        new THREE.Vector3(1.34, -0.08, 0.18),
      ],
      8,
      0.24,
      0.06,
      7
    )
  );

  const twistedBranchGeo = trackGeo(
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(0.08, 2.15, 0.0),
        new THREE.Vector3(0.58, 2.68, 0.22),
        new THREE.Vector3(1.18, 3.12, 0.12),
        new THREE.Vector3(1.56, 3.35, -0.06),
      ],
      7,
      0.18,
      0.06,
      6
    )
  );

  const clumpDetail = isEco ? 1 : 2;
  const foliageClumpGeoA = trackGeo(createOrganicSculptedClump(1.08, clumpDetail, 1.7, 0.68));
  const foliageClumpGeoB = trackGeo(createOrganicSculptedClump(0.96, clumpDetail, 4.3, 0.74));

  const brazierPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.95, 0.0),
    new THREE.Vector2(0.88, 0.26),
    new THREE.Vector2(0.58, 0.55),
    new THREE.Vector2(0.44, 0.95),
    new THREE.Vector2(0.92, 1.25),
    new THREE.Vector2(1.02, 1.52),
    new THREE.Vector2(0.84, 1.52),
    new THREE.Vector2(0.72, 1.22),
    new THREE.Vector2(0.0, 1.22),
  ];
  const sculptedBrazierGeo = trackGeo(new THREE.LatheGeometry(brazierPts, isEco ? 12 : 16));

  const rockGeo = trackGeo(createOrganicSculptedClump(1.0, clumpDetail, 2.9, 0.75));
  const crystalGeo = trackGeo(new THREE.ConeGeometry(0.42, 1.9, 6));
  const mushroomCapGeo = trackGeo(
    new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)
  );
  const mushroomStemGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.12, 0.32, 8));
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.46, 1.32, 9));
  const ringCollarGeo = trackGeo(new THREE.TorusGeometry(0.84, 0.09, 8, 18));
  ringCollarGeo.rotateX(Math.PI / 2);

  // Archway geometry for monumental perimeter gateways
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.6, 0, 0),
    new THREE.Vector3(-2.4, 3.4, 0),
    new THREE.Vector3(0, 5.1, 0),
    new THREE.Vector3(2.4, 3.4, 0),
    new THREE.Vector3(2.6, 0, 0),
  ]);
  const archTubeGeo = trackGeo(new THREE.TubeGeometry(archCurve, 22, 0.58, 10, false));

  const animatedFlames: Array<{ mesh: THREE.Object3D; pool: THREE.Mesh; phase: number; baseY: number }> = [];
  const animatedCrystals: Array<{ mesh: THREE.Object3D; phase: number; baseY: number }> = [];

  // Smart X-Ray Obstacle Occlusion System (zero-GC pre-allocated material pool; 0.35 opacity when blocking hero)
  interface OccluderMeshRef {
    mesh: THREE.Mesh;
    opaqueMat: THREE.MeshStandardMaterial;
    matKey: string;
  }
  interface OccluderEntry {
    wx: number;
    wz: number;
    centerY: number;
    hitRadius: number;
    meshes: OccluderMeshRef[];
    currentOpacity: number;
    poolSlotIndex: number;
  }
  interface XrayPoolSlot {
    inUse: boolean;
    mats: Record<string, THREE.MeshStandardMaterial>;
    matList: THREE.MeshStandardMaterial[];
  }

  const occluders: OccluderEntry[] = [];
  const xrayBaseMats: Record<string, THREE.MeshStandardMaterial> =
    map.obstacleStyle === 'forest'
      ? {
          deepPurple: foliageDeepMat,
          indigo: foliageMidMat,
          violet: foliageHighlightMat,
        }
      : map.obstacleStyle === 'ruins'
        ? {
            stone: weatheredStoneMat,
            metal: forgedMetalMat,
            glow: glowAccentMat,
          }
        : map.obstacleStyle === 'cavern'
          ? {
              darkStone: darkStoneMat,
              stone: weatheredStoneMat,
              glow: glowAccentMat,
            }
          : {
              darkStone: darkStoneMat,
              metal: forgedMetalMat,
            };

  const xrayPool: XrayPoolSlot[] = [];
  const xrayPoolSize = 6;
  for (let sIdx = 0; sIdx < xrayPoolSize; sIdx++) {
    const mats: Record<string, THREE.MeshStandardMaterial> = {};
    const matList: THREE.MeshStandardMaterial[] = [];
    for (const key of Object.keys(xrayBaseMats)) {
      const cloned = trackMat(xrayBaseMats[key].clone());
      cloned.transparent = true;
      cloned.opacity = 1.0;
      cloned.depthWrite = true;
      mats[key] = cloned;
      matList.push(cloned);
    }
    xrayPool.push({ inUse: false, mats, matList });
  }

  const createBiomeProp = (wx: number, wz: number, radiusM: number, variant: number, idx: number) => {
    const prop = new THREE.Group();
    prop.position.set(wx, 0, wz);
    prop.rotation.y = (idx * 1.73 + variant * 1.1) % (Math.PI * 2);

    const sh = new THREE.Mesh(shadowDiscGeo, shadowDecalMat);
    sh.position.y = 0.024;
    sh.scale.set(radiusM * 1.65, 1, radiusM * 1.65);
    prop.add(sh);

    if (map.obstacleStyle === 'forest') {
      const sc = Math.max(0.8, radiusM * 0.9);
      const heightVar = 0.92 + (variant % 3) * 0.14;

      const trunk = new THREE.Mesh(variant % 2 === 0 ? twistedTrunkGeoA : twistedTrunkGeoB, barkMat);
      trunk.scale.set(sc, sc * heightVar, sc);
      trunk.castShadow = castShadows;
      trunk.receiveShadow = true;
      prop.add(trunk);

      const rootCount = 5;
      for (let r = 0; r < rootCount; r++) {
        const root = new THREE.Mesh(exposedRootGeo, barkMat);
        const rScale = sc * (0.82 + ((r + idx) % 3) * 0.12);
        root.scale.set(rScale, rScale * 0.92, rScale);
        root.rotation.y = (r * Math.PI * 2) / rootCount + (variant * 0.35 + (r % 2) * 0.18);
        root.castShadow = castShadows;
        root.receiveShadow = true;
        prop.add(root);
      }

      for (let b = 0; b < 3; b++) {
        const br = new THREE.Mesh(twistedBranchGeo, barkMat);
        br.scale.set(sc * 0.95, sc * heightVar, sc * 0.95);
        br.rotation.y = (b * Math.PI * 2) / 3 + variant * 0.7;
        br.castShadow = castShadows;
        prop.add(br);
      }

      const clusterSpecs = [
        { x: 0.0, y: 3.72, z: 0.0, sx: 1.25, sy: 0.95, sz: 1.18, mat: foliageDeepMat, matKey: 'deepPurple', geo: foliageClumpGeoA },
        { x: 0.92, y: 3.28, z: 0.32, sx: 0.92, sy: 0.78, sz: 0.88, mat: foliageMidMat, matKey: 'indigo', geo: foliageClumpGeoB },
        { x: -0.88, y: 3.35, z: 0.48, sx: 0.96, sy: 0.8, sz: 0.9, mat: foliageHighlightMat, matKey: 'violet', geo: foliageClumpGeoA },
        { x: -0.25, y: 3.18, z: -0.92, sx: 0.95, sy: 0.76, sz: 0.92, mat: foliageMidMat, matKey: 'indigo', geo: foliageClumpGeoB },
        { x: 0.56, y: 3.92, z: -0.45, sx: 0.78, sy: 0.72, sz: 0.75, mat: foliageHighlightMat, matKey: 'violet', geo: foliageClumpGeoB },
        { x: -0.42, y: 4.18, z: 0.15, sx: 0.72, sy: 0.68, sz: 0.7, mat: foliageDeepMat, matKey: 'deepPurple', geo: foliageClumpGeoA },
      ];
      const canopyMeshes: OccluderMeshRef[] = [];
      for (let c = 0; c < clusterSpecs.length; c++) {
        const spec = clusterSpecs[c];
        const clump = new THREE.Mesh(spec.geo, spec.mat);
        clump.position.set(spec.x * sc, spec.y * sc * heightVar, spec.z * sc);
        clump.scale.set(spec.sx * sc, spec.sy * sc, spec.sz * sc);
        clump.rotation.set(c * 0.4, c * 1.15 + variant, (c % 2 - 0.5) * 0.25);
        clump.castShadow = castShadows;
        clump.receiveShadow = true;
        prop.add(clump);
        canopyMeshes.push({ mesh: clump, opaqueMat: spec.mat, matKey: spec.matKey });
      }
      occluders.push({
        wx,
        wz,
        centerY: 3.52 * sc * heightVar,
        hitRadius: Math.max(2.15, 2.38 * sc),
        meshes: canopyMeshes,
        currentOpacity: 1.0,
        poolSlotIndex: -1,
      });

      if (biomeSpec.isShadowForest) {
        // Shadow Forest: glowing obsidian rune shards nestled among gnarled dark roots
        for (let m = 0; m < 3; m++) {
          const ma = m * 2.08 + idx * 0.8;
          const shard = new THREE.Mesh(crystalGeo, glowAccentMat);
          const sScale = 0.28 + (m % 2) * 0.14;
          shard.scale.set(sScale, sScale * 1.5, sScale);
          shard.position.set(Math.cos(ma) * radiusM * 0.84, sScale * 0.6, Math.sin(ma) * radiusM * 0.84);
          shard.rotation.set(0.18, ma, (m % 2 === 0 ? 1 : -1) * 0.22);
          prop.add(shard);
        }
      } else {
        // Cursed & Ancestral Forests: bioluminescent mushrooms & glowing spirit flora
        for (let m = 0; m < 3; m++) {
          const ma = m * 2.05 + idx * 0.7;
          const mx = Math.cos(ma) * (radiusM * 0.86);
          const mz = Math.sin(ma) * (radiusM * 0.86);
          const mScale = 0.72 + (m % 2) * 0.36;
          const stem = new THREE.Mesh(mushroomStemGeo, weatheredStoneMat);
          stem.scale.setScalar(mScale);
          stem.position.set(mx, 0.16 * mScale, mz);
          prop.add(stem);
          const cap = new THREE.Mesh(mushroomCapGeo, glowAccentMat);
          cap.scale.setScalar(mScale);
          cap.position.set(mx, 0.28 * mScale, mz);
          prop.add(cap);
        }
      }

      const glowPool = new THREE.Mesh(shadowDiscGeo, groundLightPoolMat);
      glowPool.position.y = 0.032;
      glowPool.scale.set(radiusM * 2.25, 1, radiusM * 2.25);
      prop.add(glowPool);
    } else if (map.obstacleStyle === 'ruins') {
      const sc = Math.max(0.78, radiusM * 0.86);
      const pillar = new THREE.Mesh(
        variant === 1 && !biomeSpec.isCelestial ? brokenPillarGeo : sculptedPillarGeo,
        weatheredStoneMat
      );
      pillar.scale.set(sc, sc * (0.95 + variant * 0.1), sc);
      pillar.castShadow = castShadows;
      pillar.receiveShadow = true;
      prop.add(pillar);

      const pillarMeshes: OccluderMeshRef[] = [
        { mesh: pillar, opaqueMat: weatheredStoneMat, matKey: 'stone' },
      ];

      const lowerRing = new THREE.Mesh(ringCollarGeo, forgedMetalMat);
      lowerRing.scale.setScalar(sc * 0.96);
      lowerRing.position.y = 0.68 * sc;
      prop.add(lowerRing);
      pillarMeshes.push({ mesh: lowerRing, opaqueMat: forgedMetalMat, matKey: 'metal' });

      if (variant !== 1 || biomeSpec.isCelestial) {
        const upperRing = new THREE.Mesh(ringCollarGeo, forgedMetalMat);
        upperRing.scale.setScalar(sc * 0.94);
        upperRing.position.y = 2.85 * sc;
        prop.add(upperRing);
        pillarMeshes.push({ mesh: upperRing, opaqueMat: forgedMetalMat, matKey: 'metal' });
      }

      if (biomeSpec.isCelestial) {
        // Celestial Temple: radiant floating solar halo + hovering golden prism above intact marble pillar
        const solarHalo = new THREE.Mesh(ringCollarGeo, glowAccentMat);
        solarHalo.scale.setScalar(sc * 0.65);
        solarHalo.position.set(0, 3.85 * sc, 0);
        solarHalo.rotation.x = Math.PI * 0.35;
        prop.add(solarHalo);
        animatedCrystals.push({ mesh: solarHalo, phase: idx * 0.7, baseY: solarHalo.position.y });
        pillarMeshes.push({ mesh: solarHalo, opaqueMat: glowAccentMat, matKey: 'glow' });
      }

      const rune = new THREE.Mesh(crystalGeo, glowAccentMat);
      rune.scale.set(0.32 * sc, 0.42 * sc, 0.32 * sc);
      rune.position.set(0, (variant === 1 && !biomeSpec.isCelestial ? 2.45 : 3.75) * sc, 0);
      prop.add(rune);
      animatedCrystals.push({ mesh: rune, phase: idx * 0.85, baseY: rune.position.y });
      pillarMeshes.push({ mesh: rune, opaqueMat: glowAccentMat, matKey: 'glow' });

      occluders.push({
        wx,
        wz,
        centerY: (variant === 1 && !biomeSpec.isCelestial ? 1.55 : 2.15) * sc,
        hitRadius: Math.max(1.55, 1.75 * sc),
        meshes: pillarMeshes,
        currentOpacity: 1.0,
        poolSlotIndex: -1,
      });

      const glowPool = new THREE.Mesh(shadowDiscGeo, groundLightPoolMat);
      glowPool.position.y = 0.032;
      glowPool.scale.set(radiusM * 2.1, 1, radiusM * 2.1);
      prop.add(glowPool);
    } else if (map.obstacleStyle === 'cavern') {
      const cavernMeshes: OccluderMeshRef[] = [];
      const baseRock = new THREE.Mesh(rockGeo, darkStoneMat);
      baseRock.scale.set(radiusM * 1.0, radiusM * 0.72, radiusM * 0.94);
      baseRock.position.y = radiusM * 0.42;
      baseRock.castShadow = castShadows;
      baseRock.receiveShadow = true;
      prop.add(baseRock);
      cavernMeshes.push({ mesh: baseRock, opaqueMat: darkStoneMat, matKey: 'darkStone' });

      const sideRock = new THREE.Mesh(rockGeo, weatheredStoneMat);
      sideRock.scale.set(radiusM * 0.62, radiusM * 0.48, radiusM * 0.56);
      sideRock.position.set(radiusM * 0.48, radiusM * 0.28, radiusM * 0.32);
      sideRock.castShadow = castShadows;
      prop.add(sideRock);
      cavernMeshes.push({ mesh: sideRock, opaqueMat: weatheredStoneMat, matKey: 'stone' });

      if (biomeSpec.hasVolcanicFlames) {
        // Lost Volcano: glowing lava fissures & live flame eruption atop volcanic caldera crag
        const magmaCore = new THREE.Mesh(rockGeo, glowAccentMat);
        magmaCore.scale.set(radiusM * 0.52, radiusM * 0.24, radiusM * 0.52);
        magmaCore.position.y = radiusM * 0.92;
        prop.add(magmaCore);
        cavernMeshes.push({ mesh: magmaCore, opaqueMat: glowAccentMat, matKey: 'glow' });

        const flameGroup = new THREE.Group();
        const fY = radiusM * 1.25;
        flameGroup.position.y = fY;
        const outer = new THREE.Mesh(flameGeo, flameOuterMat);
        outer.scale.set(radiusM * 0.95, radiusM * 1.15, radiusM * 0.95);
        const inner = new THREE.Mesh(flameGeo, flameInnerMat);
        inner.scale.set(radiusM * 0.48, radiusM * 0.75, radiusM * 0.48);
        flameGroup.add(outer, inner);
        prop.add(flameGroup);

        const glowPool = new THREE.Mesh(shadowDiscGeo, groundLightPoolMat);
        glowPool.position.y = 0.032;
        glowPool.scale.set(radiusM * 2.9, 1, radiusM * 2.9);
        prop.add(glowPool);
        animatedFlames.push({ mesh: flameGroup, pool: glowPool, phase: idx * 1.23, baseY: fY });
      } else {
        // Abyssal Cavern & Frozen Valley: towering faceted crystal / ice spire clusters
        const count = biomeSpec.hasFrostSheen ? 6 : variant === 0 ? 5 : 4;
        for (let c = 0; c < count; c++) {
          const ca = (c * Math.PI * 2) / count + idx * 0.35;
          const h = radiusM * ((biomeSpec.hasFrostSheen ? 1.18 : 0.95) + (c % 2) * 0.55);
          const shard = new THREE.Mesh(crystalGeo, glowAccentMat);
          shard.scale.set(radiusM * 0.48, h, radiusM * 0.48);
          shard.position.set(
            Math.cos(ca) * radiusM * 0.36,
            radiusM * 0.45 + h * 0.45,
            Math.sin(ca) * radiusM * 0.36
          );
          shard.rotation.set((c - 1.5) * 0.16, ca, (c % 2 === 0 ? 1 : -1) * 0.24);
          prop.add(shard);
          cavernMeshes.push({ mesh: shard, opaqueMat: glowAccentMat, matKey: 'glow' });
        }

        const glowPool = new THREE.Mesh(shadowDiscGeo, groundLightPoolMat);
        glowPool.position.y = 0.032;
        glowPool.scale.set(radiusM * 2.7, 1, radiusM * 2.7);
        prop.add(glowPool);
      }

      occluders.push({
        wx,
        wz,
        centerY: radiusM * 1.45,
        hitRadius: Math.max(1.55, radiusM * 1.65),
        meshes: cavernMeshes,
        currentOpacity: 1.0,
        poolSlotIndex: -1,
      });
    } else {
      const sc = Math.max(0.8, radiusM * 0.9);
      const urn = new THREE.Mesh(sculptedBrazierGeo, darkStoneMat);
      urn.scale.setScalar(sc);
      urn.castShadow = castShadows;
      urn.receiveShadow = true;
      prop.add(urn);

      const ironRim = new THREE.Mesh(ringCollarGeo, forgedMetalMat);
      ironRim.scale.setScalar(sc * 1.12);
      ironRim.position.y = 1.46 * sc;
      prop.add(ironRim);

      occluders.push({
        wx,
        wz,
        centerY: 1.35 * sc,
        hitRadius: Math.max(1.4, 1.55 * sc),
        meshes: [
          { mesh: urn, opaqueMat: darkStoneMat, matKey: 'darkStone' },
          { mesh: ironRim, opaqueMat: forgedMetalMat, matKey: 'metal' },
        ],
        currentOpacity: 1.0,
        poolSlotIndex: -1,
      });

      const embers = new THREE.Mesh(rockGeo, glowAccentMat);
      embers.scale.set(sc * 0.72, sc * 0.22, sc * 0.72);
      embers.position.y = 1.42 * sc;
      prop.add(embers);

      const flameGroup = new THREE.Group();
      flameGroup.position.y = 1.88 * sc;
      const outer = new THREE.Mesh(flameGeo, flameOuterMat);
      outer.scale.set(sc * 1.25, sc * 1.35, sc * 1.25);
      const inner = new THREE.Mesh(flameGeo, flameInnerMat);
      inner.scale.set(sc * 0.65, sc * 0.92, sc * 0.65);
      inner.position.y = -0.1 * sc;
      flameGroup.add(outer, inner);
      prop.add(flameGroup);

      const glowPool = new THREE.Mesh(shadowDiscGeo, groundLightPoolMat);
      glowPool.position.y = 0.032;
      glowPool.scale.set(radiusM * 3.1, 1, radiusM * 3.1);
      prop.add(glowPool);

      animatedFlames.push({ mesh: flameGroup, pool: glowPool, phase: idx * 1.37, baseY: 1.88 * sc });
    }

    return prop;
  };

  // 3. Place exact 3D obstacles matching DarkoriaEngine collision circles
  const obstacleCoords = obstacles.map((o) => ({
    x: toWorldX(o.x),
    z: toWorldZ(o.y),
    r: toWorldSize(o.radius),
  }));
  obstacles.forEach((obs, idx) => {
    group.add(createBiomeProp(toWorldX(obs.x), toWorldZ(obs.y), toWorldSize(obs.radius), obs.variant, idx));
  });

  const isClearOfObstacles = (x: number, z: number, pad: number): boolean => {
    if (x * x + z * z < 49) return false;
    for (let i = 0; i < obstacleCoords.length; i++) {
      const o = obstacleCoords[i];
      const dx = x - o.x;
      const dz = z - o.z;
      const minD = o.r + pad;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  };

  // 3B. Estilo de mapa aprovado nas prévias: pátio calçado, bordas/escadas
  // externas e props vivos por bioma, tudo instanciado e sem colisão nova.
  const courtyardStyle = buildMapCourtyardStyle3D({
    map,
    arenaSize,
    quality,
    seed: mapSeed,
    palette,
    textures,
    obstacles: obstacleCoords,
    castShadows,
  });
  group.add(courtyardStyle.group);

  // 4. Monumental Cardinal Gateways / Archways framing the perimeter
  const gatePositions = [
    { x: 0, z: -(halfArena + 2.4), ry: 0 },
    { x: 0, z: halfArena + 2.4, ry: Math.PI },
    { x: -(halfArena + 2.4), z: 0, ry: Math.PI / 2 },
    { x: halfArena + 2.4, z: 0, ry: -Math.PI / 2 },
  ];
  for (let g = 0; g < gatePositions.length; g++) {
    const gp = gatePositions[g];
    const gate = new THREE.Group();
    gate.position.set(gp.x, 0, gp.z);
    gate.rotation.y = gp.ry;
    const arch = new THREE.Mesh(archTubeGeo, weatheredStoneMat);
    arch.castShadow = castShadows;
    gate.add(arch);
    const keystone = new THREE.Mesh(crystalGeo, glowAccentMat);
    keystone.scale.set(0.55, 0.72, 0.55);
    keystone.position.set(0, 5.15, 0);
    gate.add(keystone);
    group.add(gate);
  }

  // 5. Layered Natural / Gothic Perimeter Framing
  const rand = seededRand(map.id.length * 7919 + 42);
  const perimeterCount = isEco ? 32 : 48;
  for (let i = 0; i < perimeterCount; i++) {
    const side = i % 4;
    const t = ((Math.floor(i / 4) + 0.5) / (perimeterCount / 4)) * 2 - 1;
    if (Math.abs(t) < 0.11) continue;

    const spread = halfArena + 3.2 + rand() * 4.8;
    const along = t * (halfArena + 4.0);
    let px = 0;
    let pz = 0;
    if (side === 0) {
      px = along;
      pz = -spread;
    } else if (side === 1) {
      px = along;
      pz = spread;
    } else if (side === 2) {
      px = -spread;
      pz = along;
    } else {
      px = spread;
      pz = along;
    }

    const rM = 1.55 + rand() * 1.1;
    if (map.obstacleStyle === 'dungeon') {
      const wallCol = new THREE.Mesh(sculptedPillarGeo, darkStoneMat);
      const colH = 1.55 + rand() * 0.45;
      wallCol.scale.set(1.5, colH, 1.5);
      wallCol.position.set(px, 0, pz);
      group.add(wallCol);
      if (side === 1) {
        occluders.push({
          wx: px,
          wz: pz,
          centerY: 2.35 * colH,
          hitRadius: 2.15,
          meshes: [{ mesh: wallCol, opaqueMat: darkStoneMat, matKey: 'darkStone' }],
          currentOpacity: 1.0,
          poolSlotIndex: -1,
        });
      }
    } else {
      group.add(createBiomeProp(px, pz, rM, i % 3, 200 + i));
    }
  }

  // ============================================================================
  // 6. HIGH-PERFORMANCE INSTANCEDMESH DEPTH LAYERS (Smooth PBR + Outer Horizon Ridge)
  // ============================================================================
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  // 6A. InstancedMesh #1: Sculpted Boulders & Crags (smooth PBR, zero flatShading)
  const rockCount = isEco ? 85 : quality === 'balanced' ? 140 : 195;
  const brokenRockGeo = trackGeo(createOrganicSculptedClump(0.36, 1, 5.1, 0.62));
  const brokenRockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      roughness: biomeSpec.hasFrostSheen ? 0.48 : 0.84,
      metalness: 0.12,
    })
  );
  const brokenRockMesh = new THREE.InstancedMesh(brokenRockGeo, brokenRockMat, rockCount);
  brokenRockMesh.receiveShadow = true;
  const stoneBaseCol = new THREE.Color(palette.stoneLight);

  for (let i = 0; i < rockCount; i++) {
    let rx = 0;
    let rz = 0;
    if (i < rockCount * 0.35 && obstacleCoords.length > 0) {
      const o = obstacleCoords[i % obstacleCoords.length];
      const ang = rand() * Math.PI * 2;
      const dist = o.r * (0.95 + rand() * 0.65);
      rx = o.x + Math.cos(ang) * dist;
      rz = o.z + Math.sin(ang) * dist;
    } else {
      rx = (rand() - 0.5) * (arenaSize + 18);
      rz = (rand() - 0.5) * (arenaSize + 18);
    }
    const s = 0.52 + rand() * 1.15;
    dummy.position.set(rx, s * 0.1, rz);
    dummy.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 0.5);
    dummy.scale.set(s * (0.85 + rand() * 0.55), s * (0.55 + rand() * 0.45), s * (0.85 + rand() * 0.55));
    dummy.updateMatrix();
    brokenRockMesh.setMatrixAt(i, dummy.matrix);

    tintColor.copy(stoneBaseCol).multiplyScalar(0.68 + rand() * 0.52);
    brokenRockMesh.setColorAt(i, tintColor);
  }
  brokenRockMesh.instanceMatrix.needsUpdate = true;
  if (brokenRockMesh.instanceColor) brokenRockMesh.instanceColor.needsUpdate = true;
  brokenRockMesh.computeBoundingSphere();
  group.add(brokenRockMesh);

  // 6B. InstancedMesh #2: Ancient Ruined Pillars (perimeter & background depth — never blocks combat)
  const ruinPillarCount = isEco ? 22 : quality === 'balanced' ? 32 : 42;
  const ruinPillarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.16,
      roughness: 0.76,
      metalness: 0.16,
    })
  );
  const ruinPillarMesh = new THREE.InstancedMesh(brokenPillarGeo, ruinPillarMat, ruinPillarCount);
  ruinPillarMesh.castShadow = castShadows;
  ruinPillarMesh.receiveShadow = true;

  for (let i = 0; i < ruinPillarCount; i++) {
    const angle = (i / ruinPillarCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const edgeDist = halfArena + 1.8 + rand() * 8.5;
    const rx = Math.cos(angle) * edgeDist;
    const rz = Math.sin(angle) * edgeDist;
    const sc = 0.62 + rand() * 0.65;
    const fallen = i % 4 === 0;
    dummy.position.set(rx, fallen ? 0.35 * sc : 0, rz);
    dummy.rotation.set(
      fallen ? Math.PI * 0.42 : (rand() - 0.5) * 0.14,
      rand() * Math.PI * 2,
      fallen ? (rand() - 0.5) * 0.3 : (rand() - 0.5) * 0.14
    );
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.55), sc);
    dummy.updateMatrix();
    ruinPillarMesh.setMatrixAt(i, dummy.matrix);

    tintColor.copy(stoneBaseCol).multiplyScalar(0.85 + rand() * 0.35);
    ruinPillarMesh.setColorAt(i, tintColor);
  }
  ruinPillarMesh.instanceMatrix.needsUpdate = true;
  if (ruinPillarMesh.instanceColor) ruinPillarMesh.instanceColor.needsUpdate = true;
  ruinPillarMesh.computeBoundingSphere();
  group.add(ruinPillarMesh);

  // 6C. InstancedMesh #3: Stylized Multi-Blade Grass Tufts (1 draw call)
  const grassCount = isEco ? 180 : quality === 'balanced' ? 300 : 420;
  const grassGeo = trackGeo(createGrassTuftGeometry());
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassMesh.receiveShadow = true;

  const grassPalette = biomeSpec.grassColors.map((hex) => new THREE.Color(hex));

  for (let i = 0; i < grassCount; i++) {
    let gx = 0;
    let gz = 0;
    if (i < grassCount * 0.42 && obstacleCoords.length > 0) {
      const o = obstacleCoords[i % obstacleCoords.length];
      const ang = rand() * Math.PI * 2;
      const dist = o.r * (0.92 + rand() * 1.15);
      gx = o.x + Math.cos(ang) * dist;
      gz = o.z + Math.sin(ang) * dist;
    } else {
      let tries = 0;
      do {
        gx = (rand() - 0.5) * (arenaSize + 14);
        gz = (rand() - 0.5) * (arenaSize + 14);
        tries++;
      } while (!isClearOfObstacles(gx, gz, 0.35) && tries < 4);
    }

    const s = 0.72 + rand() * 0.85;
    dummy.position.set(gx, 0.0, gz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.78 + rand() * 0.55), s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);

    const baseGrass = grassPalette[i % grassPalette.length];
    tintColor.copy(baseGrass).multiplyScalar(0.82 + rand() * 0.36);
    grassMesh.setColorAt(i, tintColor);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  group.add(grassMesh);

  // 6D. InstancedMesh #4: Arcane Glowing Crystal Clusters
  const crystalClusterCount = isEco ? 34 : quality === 'balanced' ? 54 : 76;
  const crystalClusterGeo = trackGeo(createArcaneCrystalClusterGeometry());
  const crystalEmissiveCol = new THREE.Color(palette.accentNum).lerp(new THREE.Color(0xffffff), 0.16);
  const crystalBaseEmissiveInt = computeBloomEmissiveIntensity(crystalEmissiveCol, 1.38, 1.85, 3.8);
  const arcaneCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: crystalEmissiveCol,
      emissiveIntensity: crystalBaseEmissiveInt,
      roughness: biomeSpec.crystalRoughness,
      metalness: biomeSpec.crystalMetalness,
    })
  );
  const arcaneCrystalMesh = new THREE.InstancedMesh(crystalClusterGeo, arcaneCrystalMat, crystalClusterCount);

  const crystalTintA = new THREE.Color(palette.accentNum);
  const crystalTintB = new THREE.Color(palette.secondaryNum);

  for (let i = 0; i < crystalClusterCount; i++) {
    let cx = 0;
    let cz = 0;
    if (i < crystalClusterCount * 0.55 && obstacleCoords.length > 0) {
      const o = obstacleCoords[i % obstacleCoords.length];
      const ang = rand() * Math.PI * 2;
      const dist = o.r * (0.98 + rand() * 0.55);
      cx = o.x + Math.cos(ang) * dist;
      cz = o.z + Math.sin(ang) * dist;
    } else {
      const a = rand() * Math.PI * 2;
      const dist = halfArena * (0.72 + rand() * 0.45);
      cx = Math.cos(a) * dist;
      cz = Math.sin(a) * dist;
    }

    const s = 0.65 + rand() * 0.78;
    dummy.position.set(cx, 0.0, cz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.8 + rand() * 0.55), s);
    dummy.updateMatrix();
    arcaneCrystalMesh.setMatrixAt(i, dummy.matrix);

    tintColor.copy(i % 3 === 0 ? crystalTintB : crystalTintA).multiplyScalar(0.85 + rand() * 0.3);
    arcaneCrystalMesh.setColorAt(i, tintColor);
  }
  arcaneCrystalMesh.instanceMatrix.needsUpdate = true;
  if (arcaneCrystalMesh.instanceColor) arcaneCrystalMesh.instanceColor.needsUpdate = true;
  arcaneCrystalMesh.computeBoundingSphere();
  group.add(arcaneCrystalMesh);

  // 6E. InstancedMesh #5: Stratified Craggy Dark-Fantasy Mountain Peaks & Horizon Ridge
  const ridgeCount = isEco ? 28 : 44;
  const ridgeGeo = trackGeo(createStratifiedMountainPeakGeo(isEco));
  const ridgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.stoneDark).lerp(new THREE.Color(palette.fogColor), 0.25),
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.28,
      roughness: biomeSpec.hasFrostSheen ? 0.52 : 0.9,
      metalness: 0.08,
    })
  );
  const horizonMesh = new THREE.InstancedMesh(ridgeGeo, ridgeMat, ridgeCount);
  for (let i = 0; i < ridgeCount; i++) {
    const ang = (i / ridgeCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const dist = halfArena + 21 + rand() * 24;
    const scX = 1.05 + rand() * 1.45;
    const scY = 0.85 + rand() * 1.35;
    dummy.position.set(Math.cos(ang) * dist, -0.35, Math.sin(ang) * dist);
    dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
    dummy.scale.set(scX, scY, scX * (0.78 + rand() * 0.36));
    dummy.updateMatrix();
    horizonMesh.setMatrixAt(i, dummy.matrix);
  }
  horizonMesh.instanceMatrix.needsUpdate = true;
  horizonMesh.computeBoundingSphere();
  group.add(horizonMesh);

  // 6F. Dense Outer Ancient Forest Ring (InstancedMesh trunks + canopies on natural/forest/ruin vistas)
  const outerTreeCount = isEco ? 22 : quality === 'balanced' ? 38 : 54;
  const outerTrunkMesh = new THREE.InstancedMesh(twistedTrunkGeoA, barkMat, outerTreeCount);
  const outerCanopyMesh = new THREE.InstancedMesh(foliageClumpGeoA, foliageDeepMat, outerTreeCount);
  outerTrunkMesh.receiveShadow = true;
  outerCanopyMesh.receiveShadow = true;
  for (let i = 0; i < outerTreeCount; i++) {
    const ang = (i / outerTreeCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    // Skip direct cardinal roadway lines so castle gates stay clear
    const sinAbs = Math.abs(Math.sin(ang * 2));
    const dist = halfArena + 9.5 + rand() * 11.5 + (sinAbs < 0.22 ? 4.5 : 0);
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    const sc = 1.05 + rand() * 0.85;
    dummy.position.set(tx, 0, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.95 + rand() * 0.35), sc);
    dummy.updateMatrix();
    outerTrunkMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 3.6 * sc, tz);
    dummy.scale.set(sc * 1.45, sc * 1.15, sc * 1.45);
    dummy.updateMatrix();
    outerCanopyMesh.setMatrixAt(i, dummy.matrix);
  }
  outerTrunkMesh.instanceMatrix.needsUpdate = true;
  outerCanopyMesh.instanceMatrix.needsUpdate = true;
  outerTrunkMesh.computeBoundingSphere();
  outerCanopyMesh.computeBoundingSphere();
  group.add(outerTrunkMesh, outerCanopyMesh);

  // 6G. Medieval Castles, Buttressed Bastion Towers & Gothic Cathedral Ruins (Scenic Outer Perimeter)
  const wallGeo = trackGeo(createBattlementWallGeo(8.2, 3.1, 0.85));
  const gothicArchGeo = trackGeo(createGothicCathedralArchGeo(3.6, 4.4, 0.65));
  const bastionTowerGeo = trackGeo(createMedievalBastionTowerGeo());
  const spireRoofGeo = trackGeo(createGothicSpireRoofGeo());
  const lancetGlowGeo = trackGeo(new THREE.CapsuleGeometry(0.18, 0.72, 4, 8));

  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: biomeSpec.isCelestial ? 0x92400e : 0x161925,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      roughness: 0.42,
      metalness: biomeSpec.isCelestial ? 0.65 : 0.38,
    })
  );

  // 4 Corner Bastion Keeps / Gothic Ruins flanking the arena outside playable bounds
  const cornerDist = halfArena + 9.2;
  const cornerCoords = [
    { x: -cornerDist, z: -cornerDist, ry: Math.PI * 0.25 },
    { x: cornerDist, z: -cornerDist, ry: -Math.PI * 0.25 },
    { x: -cornerDist, z: cornerDist, ry: Math.PI * 0.75 },
    { x: cornerDist, z: cornerDist, ry: -Math.PI * 0.75 },
  ];
  const bastionWarmLights: Array<{ light: THREE.PointLight; phase: number }> = [];
  for (let c = 0; c < cornerCoords.length; c++) {
    const cc = cornerCoords[c];
    const keep = new THREE.Group();
    keep.position.set(cc.x, 0, cc.z);
    keep.rotation.y = cc.ry;

    const tower = new THREE.Mesh(bastionTowerGeo, weatheredStoneMat);
    tower.castShadow = castShadows;
    tower.receiveShadow = true;
    keep.add(tower);

    // Intact spire roof on castles/temples/frozen citadels; broken gothic arch wing on ruins/forests
    if (c % 2 === 0 || biomeSpec.isCelestial || map.obstacleStyle === 'dungeon') {
      const roof = new THREE.Mesh(spireRoofGeo, roofMat);
      roof.position.y = 6.1;
      roof.castShadow = castShadows;
      keep.add(roof);
    }

    // Glowing gothic lancet embrasures facing the combat arena
    for (let w = 0; w < 2; w++) {
      const win = new THREE.Mesh(lancetGlowGeo, glowAccentMat);
      win.position.set((w - 0.5) * 0.85, 3.6, 1.38);
      keep.add(win);
    }

    // Flanking crenellated curtain walls & ruined gothic arches
    for (const side of [-1, 1] as const) {
      const wall = new THREE.Mesh(wallGeo, darkStoneMat);
      wall.position.set(side * 5.3, 0, 0);
      wall.rotation.y = side * 0.22;
      wall.castShadow = castShadows;
      wall.receiveShadow = true;
      keep.add(wall);

      const arch = new THREE.Mesh(gothicArchGeo, weatheredStoneMat);
      arch.position.set(side * 9.8, 0, -0.4);
      arch.rotation.y = side * 0.36;
      keep.add(arch);
    }

    // Warm amber torchlight wash on the two south-facing bastion keeps (non-eco)
    if (!isEco && c >= 2) {
      const torchLight = new THREE.PointLight(0xff9a38, 2.2, 22, 1.6);
      torchLight.castShadow = false;
      torchLight.position.set(0, 3.9, 2.2);
      keep.add(torchLight);
      bastionWarmLights.push({ light: torchLight, phase: c * 1.9 });
    }
    group.add(keep);
  }

  // 6H. Animated Fresnel-Reflective Water Moats & Scenic Pools (sunken stone-rimmed basin outside arena)
  const isLavaBiome = map.id === 'lost_volcano' || map.id === 'deep_dungeon';
  const moatInnerR = halfArena + 3.85;
  const moatOuterR = halfArena + 7.65;
  const waterGeo = trackGeo(new THREE.RingGeometry(moatInnerR, moatOuterR, isEco ? 36 : 56, 2));
  waterGeo.rotateX(-Math.PI / 2);

  const waterColor = isLavaBiome
    ? 0xd93814
    : biomeSpec.hasFrostSheen
      ? 0x38bdf8
      : new THREE.Color(palette.skyTint).lerp(new THREE.Color(0x0b1624), 0.52);
  const waterEmissive = isLavaBiome ? new THREE.Color(0xf97316) : new THREE.Color(palette.accentNum);

  let animatedWater: ReturnType<typeof applyAnimatedWaterShader> | null = null;
  let waterMat: THREE.Material;
  if (isEco) {
    waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: waterColor,
        normalMap: textures.waterNormalTexture,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughness: isLavaBiome ? 0.42 : 0.16,
        metalness: isLavaBiome ? 0.1 : 0.24,
        emissive: waterEmissive,
        emissiveIntensity: isLavaBiome ? 1.15 : 0.2,
        transparent: true,
        opacity: isLavaBiome ? 0.96 : 0.88,
      })
    );
  } else {
    const physicalWaterMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: waterColor,
        normalMap: textures.waterNormalTexture,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: isLavaBiome ? 0.36 : 0.08,
        metalness: isLavaBiome ? 0.12 : 0.28,
        clearcoat: isLavaBiome ? 0.2 : 0.95,
        clearcoatRoughness: 0.08,
        reflectivity: 0.92,
        emissive: waterEmissive,
        emissiveIntensity: isLavaBiome ? 1.25 : 0.22,
        transparent: true,
        opacity: isLavaBiome ? 0.96 : 0.88,
      })
    );
    animatedWater = applyAnimatedWaterShader(physicalWaterMat, palette, isLavaBiome);
    waterMat = physicalWaterMat;
  }
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.045;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Stone coping curb framing the inner edge of the moat (just outside arena border)
  const moatRimGeo = trackGeo(new THREE.RingGeometry(moatInnerR - 0.38, moatInnerR + 0.12, isEco ? 36 : 56));
  moatRimGeo.rotateX(-Math.PI / 2);
  const moatRim = new THREE.Mesh(moatRimGeo, darkStoneMat);
  moatRim.position.y = 0.055;
  moatRim.receiveShadow = true;
  group.add(moatRim);

  // 6I. Volumetric Ground Mist Strata & Atmospheric God-Ray Light Shafts
  const mistCount = isEco ? 22 : quality === 'balanced' ? 40 : 60;
  const mistPos = new Float32Array(mistCount * 3);
  const mistPhase = new Float32Array(mistCount);
  for (let i = 0; i < mistCount; i++) {
    const ang = (i / mistCount) * Math.PI * 2 + rand() * 0.2;
    const dist = halfArena + 2.2 + rand() * 14;
    mistPos[i * 3] = Math.cos(ang) * dist;
    mistPos[i * 3 + 1] = 0.35 + rand() * 1.1;
    mistPos[i * 3 + 2] = Math.sin(ang) * dist;
    mistPhase[i] = rand() * Math.PI * 2;
  }
  const mistGeo = trackGeo(new THREE.BufferGeometry());
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistMat = trackMat(
    new THREE.PointsMaterial({
      color: new THREE.Color(palette.skyTint).lerp(new THREE.Color(palette.fogColor), 0.4),
      map: textures.smokePuffTexture,
      size: isEco ? 6.5 : 8.2,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.frustumCulled = false;
  group.add(mistPoints);

  const shaftMeshes: THREE.Mesh[] = [];
  if (!isEco) {
    const shaftGeo = trackGeo(new THREE.ConeGeometry(4.2, 24, 14, 1, true));
    const shaftMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: palette.keyLightColor,
        transparent: true,
        opacity: 0.042,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const shaftLocations = [
      { x: -12, z: -14, rz: 0.22 },
      { x: 14, z: -10, rz: 0.18 },
      { x: -8, z: 12, rz: 0.24 },
    ];
    for (const sl of shaftLocations) {
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.set(sl.x, 10.5, sl.z);
      shaft.rotation.set(-0.22, 0, sl.rz);
      group.add(shaft);
      shaftMeshes.push(shaft);
    }
  }

  // 7. Atmospheric Floating Arcane Spores & Glowing Embers (THREE.Points — 1 draw call)
  const moteCount = isEco ? 76 : quality === 'balanced' ? 148 : 228;
  const motePositions = new Float32Array(moteCount * 3);
  const moteColors = new Float32Array(moteCount * 3);
  const moteSpeeds = new Float32Array(moteCount);
  const motePhases = new Float32Array(moteCount);

  const sporeColorA = new THREE.Color(palette.particlePrimaryHex);
  const sporeColorB = new THREE.Color(palette.particleSecondaryHex);
  const emberColorA = new THREE.Color(0xfb923c);
  const emberColorB = new THREE.Color(0xfde047);
  const tmpMoteCol = new THREE.Color();

  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (rand() - 0.5) * (arenaSize + 6);
    motePositions[i * 3 + 1] = 0.35 + rand() * 6.2;
    motePositions[i * 3 + 2] = (rand() - 0.5) * (arenaSize + 6);
    moteSpeeds[i] = 0.32 + rand() * 0.88;
    motePhases[i] = rand() * Math.PI * 2;

    if (palette.chapterId) {
      tmpMoteCol.copy(i % 3 === 0 ? sporeColorB : sporeColorA);
    } else {
      const isEmber = biomeSpec.hasVolcanicFlames ? i % 3 !== 0 : i % 4 === 0;
      if (isEmber && !biomeSpec.hasFrostSheen) {
        tmpMoteCol.copy(i % 2 === 0 ? emberColorA : emberColorB);
      } else {
        tmpMoteCol.copy(i % 3 === 0 ? sporeColorB : sporeColorA);
      }
    }
    const bright = 0.85 + rand() * 0.45;
    moteColors[i * 3] = tmpMoteCol.r * bright;
    moteColors[i * 3 + 1] = tmpMoteCol.g * bright;
    moteColors[i * 3 + 2] = tmpMoteCol.b * bright;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      vertexColors: true,
      map: textures.glowSpriteTexture,
      size: isEco ? 0.52 : 0.62,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  return {
    group,
    diagnostics,
    update: (elapsedSec: number, dt: number) => {
      groundFissures.update(elapsedSec);
      animatedWater?.update(elapsedSec);
      textures.waterNormalTexture.offset.set(elapsedSec * 0.035, elapsedSec * 0.022);

      // Drift volumetric ground mist softly around perimeter moats
      const mistAttr = mistGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < mistCount; i++) {
        const ph = mistPhase[i];
        mistAttr.setY(i, 0.42 + Math.sin(elapsedSec * 0.65 + ph) * 0.24);
      }
      mistAttr.needsUpdate = true;
      for (let s = 0; s < shaftMeshes.length; s++) {
        shaftMeshes[s].rotation.z = 0.2 + Math.sin(elapsedSec * 0.35 + s) * 0.03;
      }

      sealMesh.rotation.z = elapsedSec * 0.14;
      sealMat.opacity = 0.66 + Math.sin(elapsedSec * 2.2) * 0.15;

      arcaneCrystalMat.emissiveIntensity =
        crystalBaseEmissiveInt * (0.94 + Math.sin(elapsedSec * 2.6) * 0.16);

      for (let i = 0; i < animatedFlames.length; i++) {
        const f = animatedFlames[i];
        const flicker = 0.86 + Math.sin(elapsedSec * 15 + f.phase) * 0.18;
        f.mesh.scale.set(1, flicker, 1);
        f.mesh.rotation.y = elapsedSec * 2.8 + f.phase;
        f.mesh.position.y = f.baseY + (flicker - 1) * 0.14;
        (f.pool.material as THREE.MeshBasicMaterial).opacity = 0.24 + (flicker - 0.8) * 0.25;
      }

      for (let i = 0; i < bastionWarmLights.length; i++) {
        const bl = bastionWarmLights[i];
        bl.light.intensity = 2.05 + Math.sin(elapsedSec * 4.4 + bl.phase) * 0.28;
      }

      for (let i = 0; i < animatedCrystals.length; i++) {
        const c = animatedCrystals[i];
        c.mesh.rotation.y += dt * 1.1;
        c.mesh.position.y = c.baseY + Math.sin(elapsedSec * 2.4 + c.phase) * 0.14;
      }

      const posAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      const halfBound = (arenaSize + 6) * 0.5;
      const driftMode = palette.particleDriftMode;
      for (let i = 0; i < moteCount; i++) {
        const ph = motePhases[i];
        let y = posAttr.getY(i);
        let x = posAttr.getX(i);
        let z = posAttr.getZ(i);
        if (driftMode === 'snow') {
          y -= moteSpeeds[i] * 0.85 * dt;
          x += Math.sin(elapsedSec * 1.15 + ph) * 0.52 * dt;
          z += Math.cos(elapsedSec * 0.9 + ph) * 0.42 * dt;
          if (y < 0.25) y = 6.8;
        } else {
          const riseMult = driftMode === 'rise' ? 1.18 : 1.0;
          y += moteSpeeds[i] * riseMult * dt;
          x += Math.sin(elapsedSec * 0.95 + ph) * 0.34 * dt;
          z += Math.cos(elapsedSec * 0.8 + ph) * 0.28 * dt;
          if (y > 6.8) y = 0.32;
        }
        if (x > halfBound) x = -halfBound;
        else if (x < -halfBound) x = halfBound;
        if (z > halfBound) z = -halfBound;
        else if (z < -halfBound) z = halfBound;
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
      moteMat.opacity = 0.72 + Math.sin(elapsedSec * 1.8) * 0.12;
    },
    updateOcclusion: (cameraPos: THREE.Vector3, playerX: number, playerZ: number, dt: number) => {
      const safeDt = Math.max(0.001, Math.min(0.05, dt));
      const cx = cameraPos.x;
      const cy = cameraPos.y;
      const cz = cameraPos.z;
      const hx = playerX;
      const hy = 1.05;
      const hz = playerZ;

      const rdx = hx - cx;
      const rdy = hy - cy;
      const rdz = hz - cz;
      const lenSq = Math.max(0.0001, rdx * rdx + rdy * rdy + rdz * rdz);

      for (let i = 0; i < occluders.length; i++) {
        const occ = occluders[i];
        let isOccluding = false;

        const dzPlayer = occ.wz - hz;
        if (
          dzPlayer > -0.65 &&
          dzPlayer < 8.5 &&
          Math.abs(occ.wx - hx) < occ.hitRadius + 2.8
        ) {
          const t =
            ((occ.wx - cx) * rdx + (occ.centerY - cy) * rdy + (occ.wz - cz) * rdz) / lenSq;
          if (t > 0.05 && t < 1.04) {
            const pxOnRay = cx + rdx * t;
            const pyOnRay = cy + rdy * t;
            const pzOnRay = cz + rdz * t;
            const ddx = occ.wx - pxOnRay;
            const ddy = occ.centerY - pyOnRay;
            const ddz = occ.wz - pzOnRay;
            if (ddx * ddx + ddy * ddy + ddz * ddz < occ.hitRadius * occ.hitRadius) {
              isOccluding = true;
            }
          }
        }

        if (!isOccluding && occ.poolSlotIndex === -1 && occ.currentOpacity >= 0.999) {
          continue;
        }

        const targetOpacity = isOccluding ? 0.35 : 1.0;
        occ.currentOpacity = THREE.MathUtils.damp(
          occ.currentOpacity,
          targetOpacity,
          isOccluding ? 12 : 9,
          safeDt
        );

        if (occ.poolSlotIndex === -1 && occ.currentOpacity < 0.995) {
          let freeIdx = -1;
          for (let s = 0; s < xrayPool.length; s++) {
            if (!xrayPool[s].inUse) {
              freeIdx = s;
              break;
            }
          }
          if (freeIdx !== -1) {
            occ.poolSlotIndex = freeIdx;
            const slot = xrayPool[freeIdx];
            slot.inUse = true;
            for (let m = 0; m < occ.meshes.length; m++) {
              const ref = occ.meshes[m];
              const fadeMat = slot.mats[ref.matKey];
              if (fadeMat) {
                ref.mesh.material = fadeMat;
                ref.mesh.renderOrder = 2;
              }
            }
          }
        }

        if (occ.poolSlotIndex !== -1) {
          const slot = xrayPool[occ.poolSlotIndex];
          if (!isOccluding && occ.currentOpacity >= 0.992) {
            occ.currentOpacity = 1.0;
            for (let m = 0; m < occ.meshes.length; m++) {
              const ref = occ.meshes[m];
              ref.mesh.material = ref.opaqueMat;
              ref.mesh.renderOrder = 0;
            }
            slot.inUse = false;
            occ.poolSlotIndex = -1;
          } else {
            for (let m = 0; m < slot.matList.length; m++) {
              slot.matList[m].opacity = occ.currentOpacity;
            slot.matList[m].depthWrite = occ.currentOpacity >= 0.99;
            }
          }
        }
      }
    },
    dispose: () => {
      for (const bl of bastionWarmLights) {
        bl.light.dispose();
      }
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      courtyardStyle.dispose();
    },
  };
}
