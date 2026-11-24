import * as THREE from 'three';
import { Obstacle } from '../engine';
import { MapDefinition } from '../../types/game';
import {
  applyAntiTilingGroundShader,
  BIOME_PALETTES,
  computeBloomEmissiveIntensity,
  ProceduralTexturePack,
  toWorldSize,
  toWorldX,
  toWorldZ,
  WORLD_SCALE,
} from './materials';

export interface Environment3DHandle {
  group: THREE.Group;
  update: (elapsedSec: number, dt: number) => void;
  updateOcclusion: (cameraPos: THREE.Vector3, playerX: number, playerZ: number, dt: number) => void;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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
    // Smooth organic bark taper with slight gnarl
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(u, 0.85));

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      // Slight radial gnarl for stylized twisted wood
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
 * Builds a stylized organic faceted foliage/rock clump (non-spherical displaced polyhedron)
 * designed for crisp low-poly flatShading silhouettes under isometric lighting.
 */
function createOrganicFacetedClump(radius: number, detail: number, seed: number, squashY = 0.72): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Deterministic spatial wave displacement (keeps shared seam vertices welded cleanly)
    const n1 = Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 - seed * 0.7);
    const n2 = Math.sin(v.z * 3.5 + seed * 1.3) * 0.5;
    const scale = 0.84 + (n1 + n2) * 0.16;
    // Slightly flatten bottom & puff outward organically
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
    // Side tangent perpendicular to lean direction
    const tx = -sa;
    const tz = ca;

    // 5 vertices per curved tapered blade: base L/R, mid L/R, sharp tip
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
 * Builds a single merged BufferGeometry containing a 3-shard faceted arcane crystal cluster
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

    // Base ring (y = -0.05), shoulder ring (y = h * 0.68), sharp apex (y = h)
    const localPts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      localPts.push(new THREE.Vector3(Math.cos(a) * sh.r * 0.85, -0.05, Math.sin(a) * sh.r * 0.85));
    }
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      localPts.push(new THREE.Vector3(Math.cos(a) * sh.r, sh.h * 0.66, Math.sin(a) * sh.r));
    }
    localPts.push(new THREE.Vector3(0, sh.h, 0)); // apex index = segs * 2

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
      // Side walls
      indices.push(b0, b1, s1);
      indices.push(b0, s1, s0);
      // Faceted pyramid tip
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

export function buildEnvironment3D(
  map: MapDefinition,
  obstacles: Obstacle[],
  worldSizePx: number,
  textures: ProceduralTexturePack,
  castShadows: boolean,
  quality: 'high' | 'balanced' | 'mobile_eco'
): Environment3DHandle {
  const group = new THREE.Group();
  const palette = BIOME_PALETTES[map.id];
  const arenaSize = worldSizePx * WORLD_SCALE; // 68.75m
  const halfArena = arenaSize * 0.5;

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // 1. Extended Ground Plane with High-Res Multi-Layer Procedural PBR Shader (zero squares / tiling)
  const groundSize = 180;
  const groundGeo = trackGeo(new THREE.PlaneGeometry(groundSize, groundSize));
  groundGeo.rotateX(-Math.PI / 2);

  // Non-integer organic scale footprint + world-space multi-layer FBM soil/trail/moss/crack shader
  const tileScale = groundSize / 9.2;
  textures.groundColor.repeat.set(tileScale, tileScale);
  textures.groundBump.repeat.set(tileScale, tileScale);
  textures.groundRoughness.repeat.set(tileScale, tileScale);

  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.groundColor,
      bumpMap: textures.groundBump,
      bumpScale: 0.26,
      roughnessMap: textures.groundRoughness,
      roughness: 0.9,
      metalness: 0.08,
    })
  );
  const groundFissures = applyAntiTilingGroundShader(groundMat, palette);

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
      color: new THREE.Color(palette.stoneLight).multiplyScalar(1.15),
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.12,
      roughness: 0.72,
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

  // Shared PBR materials for biome architecture & stylized foliage
  const darkStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(map.obstaclePrimary).multiplyScalar(1.32),
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.16,
      roughness: 0.84,
      metalness: 0.12,
    })
  );
  const weatheredStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.stoneLight).multiplyScalar(1.22),
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.15,
      roughness: 0.78,
      metalness: 0.14,
    })
  );
  const forgedMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: map.obstacleStyle === 'ruins' ? 0xeab308 : 0x64748b,
      bumpMap: textures.metalBrushedBump,
      bumpScale: 0.06,
      roughness: 0.26,
      metalness: 0.88,
    })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c1e2a,
      bumpMap: textures.stoneBump,
      bumpScale: 0.2,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    })
  );
  // Stylized faceted canopy materials (soft flatShading in deep purple & indigo tones)
  const foliageDeepPurpleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a1447,
      roughness: 0.84,
      metalness: 0.05,
      flatShading: true,
    })
  );
  const foliageIndigoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.86,
      metalness: 0.06,
      flatShading: true,
    })
  );
  const foliageVioletHighlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x432070,
      roughness: 0.78,
      metalness: 0.06,
      flatShading: true,
    })
  );
  const accentEmissiveCol = new THREE.Color(palette.accentNum).lerp(new THREE.Color(0xffffff), 0.12);
  const accentBloomInt = computeBloomEmissiveIntensity(accentEmissiveCol, 1.5, 2.0, 4.4);
  const glowAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.accentNum,
      emissive: accentEmissiveCol,
      emissiveIntensity: accentBloomInt,
      roughness: 0.18,
      metalness: 0.28,
      flatShading: true,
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
      color: map.obstacleStyle === 'dungeon' ? 0xf97316 : palette.accentNum,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Sculpted reusable geometries
  const shadowDiscGeo = trackGeo(new THREE.PlaneGeometry(2, 2));
  shadowDiscGeo.rotateX(-Math.PI / 2);

  // Sculpted fluted pillar & broken ruin pillar via LatheGeometry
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
  const sculptedPillarGeo = trackGeo(new THREE.LatheGeometry(pillarLathePts, 10));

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
  const brokenPillarGeo = trackGeo(new THREE.LatheGeometry(brokenPillarPts, 9));

  // Stylized Twisted Gnarled Tree Trunks (2 organic variants) + Arched Exposed Roots + Forked Branches
  const twistedTrunkGeoA = trackGeo(
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(0.0, -0.05, 0.0),
        new THREE.Vector3(0.18, 0.85, 0.14),
        new THREE.Vector3(-0.16, 1.85, 0.2),
        new THREE.Vector3(0.12, 2.8, -0.1),
        new THREE.Vector3(0.04, 3.55, 0.02),
      ],
      11,
      0.56,
      0.16,
      7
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
      11,
      0.58,
      0.17,
      7
    )
  );

  // Exposed arched root gripping and plunging into dark soil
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
      6
    )
  );

  // Reaching forked upper bough supporting faceted foliage clusters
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
      5
    )
  );

  // Non-spherical faceted organic foliage clump geometries (2 distinct sculpted forms)
  const foliageClumpGeoA = trackGeo(createOrganicFacetedClump(1.08, 1, 1.7, 0.68));
  const foliageClumpGeoB = trackGeo(createOrganicFacetedClump(0.96, 1, 4.3, 0.74));

  // Sculpted gothic brazier urn via LatheGeometry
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
  const sculptedBrazierGeo = trackGeo(new THREE.LatheGeometry(brazierPts, 10));

  const rockGeo = trackGeo(createOrganicFacetedClump(1.0, 1, 2.9, 0.75));
  const crystalGeo = trackGeo(new THREE.ConeGeometry(0.42, 1.9, 6));
  const mushroomCapGeo = trackGeo(new THREE.SphereGeometry(0.32, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const mushroomStemGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.12, 0.32, 6));
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.46, 1.32, 7));
  const ringCollarGeo = trackGeo(new THREE.TorusGeometry(0.84, 0.09, 6, 14));
  ringCollarGeo.rotateX(Math.PI / 2);

  // Archway geometry for monumental perimeter gateways
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.6, 0, 0),
    new THREE.Vector3(-2.4, 3.4, 0),
    new THREE.Vector3(0, 5.1, 0),
    new THREE.Vector3(2.4, 3.4, 0),
    new THREE.Vector3(2.6, 0, 0),
  ]);
  const archTubeGeo = trackGeo(new THREE.TubeGeometry(archCurve, 18, 0.58, 7, false));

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
          deepPurple: foliageDeepPurpleMat,
          indigo: foliageIndigoMat,
          violet: foliageVioletHighlightMat,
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

    // Contact shadow
    const sh = new THREE.Mesh(shadowDiscGeo, shadowDecalMat);
    sh.position.y = 0.024;
    sh.scale.set(radiusM * 1.65, 1, radiusM * 1.65);
    prop.add(sh);

    if (map.obstacleStyle === 'forest') {
      const sc = Math.max(0.8, radiusM * 0.9);
      const heightVar = 0.92 + (variant % 3) * 0.14;

      // 1. Twisted Gnarled Trunk
      const trunk = new THREE.Mesh(variant % 2 === 0 ? twistedTrunkGeoA : twistedTrunkGeoB, barkMat);
      trunk.scale.set(sc, sc * heightVar, sc);
      trunk.castShadow = castShadows;
      trunk.receiveShadow = true;
      prop.add(trunk);

      // 2. 5 Exposed Arched Roots gripping the dark soil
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

      // 3. 3 Forking Twisted Limbs supporting the layered canopy
      for (let b = 0; b < 3; b++) {
        const br = new THREE.Mesh(twistedBranchGeo, barkMat);
        br.scale.set(sc * 0.95, sc * heightVar, sc * 0.95);
        br.rotation.y = (b * Math.PI * 2) / 3 + variant * 0.7;
        br.castShadow = castShadows;
        prop.add(br);
      }

      // 4. Multi-Cluster Faceted Organic Canopy (6 overlapping flatShading clusters in deep purple & indigo)
      const clusterSpecs = [
        { x: 0.0, y: 3.72, z: 0.0, sx: 1.25, sy: 0.95, sz: 1.18, mat: foliageDeepPurpleMat, matKey: 'deepPurple', geo: foliageClumpGeoA },
        { x: 0.92, y: 3.28, z: 0.32, sx: 0.92, sy: 0.78, sz: 0.88, mat: foliageIndigoMat, matKey: 'indigo', geo: foliageClumpGeoB },
        { x: -0.88, y: 3.35, z: 0.48, sx: 0.96, sy: 0.8, sz: 0.9, mat: foliageVioletHighlightMat, matKey: 'violet', geo: foliageClumpGeoA },
        { x: -0.25, y: 3.18, z: -0.92, sx: 0.95, sy: 0.76, sz: 0.92, mat: foliageIndigoMat, matKey: 'indigo', geo: foliageClumpGeoB },
        { x: 0.56, y: 3.92, z: -0.45, sx: 0.78, sy: 0.72, sz: 0.75, mat: foliageVioletHighlightMat, matKey: 'violet', geo: foliageClumpGeoB },
        { x: -0.42, y: 4.18, z: 0.15, sx: 0.72, sy: 0.68, sz: 0.7, mat: foliageDeepPurpleMat, matKey: 'deepPurple', geo: foliageClumpGeoA },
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

      // Bioluminescent mushrooms tucked between exposed roots + soft ground glow pool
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

      const glowPool = new THREE.Mesh(shadowDiscGeo, groundLightPoolMat);
      glowPool.position.y = 0.032;
      glowPool.scale.set(radiusM * 2.25, 1, radiusM * 2.25);
      prop.add(glowPool);
    } else if (map.obstacleStyle === 'ruins') {
      const sc = Math.max(0.78, radiusM * 0.86);
      const pillar = new THREE.Mesh(
        variant === 1 ? brokenPillarGeo : sculptedPillarGeo,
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

      if (variant !== 1) {
        const upperRing = new THREE.Mesh(ringCollarGeo, forgedMetalMat);
        upperRing.scale.setScalar(sc * 0.94);
        upperRing.position.y = 2.85 * sc;
        prop.add(upperRing);
        pillarMeshes.push({ mesh: upperRing, opaqueMat: forgedMetalMat, matKey: 'metal' });
      }

      const rune = new THREE.Mesh(crystalGeo, glowAccentMat);
      rune.scale.set(0.32 * sc, 0.42 * sc, 0.32 * sc);
      rune.position.set(0, (variant === 1 ? 2.45 : 3.75) * sc, 0);
      prop.add(rune);
      animatedCrystals.push({ mesh: rune, phase: idx * 0.85, baseY: rune.position.y });
      pillarMeshes.push({ mesh: rune, opaqueMat: glowAccentMat, matKey: 'glow' });

      occluders.push({
        wx,
        wz,
        centerY: (variant === 1 ? 1.55 : 2.15) * sc,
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

      const count = variant === 0 ? 5 : 4;
      for (let c = 0; c < count; c++) {
        const ca = (c * Math.PI * 2) / count + idx * 0.35;
        const h = radiusM * (0.95 + (c % 2) * 0.55);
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
      occluders.push({
        wx,
        wz,
        centerY: radiusM * 1.45,
        hitRadius: Math.max(1.55, radiusM * 1.65),
        meshes: cavernMeshes,
        currentOpacity: 1.0,
        poolSlotIndex: -1,
      });

      const glowPool = new THREE.Mesh(shadowDiscGeo, groundLightPoolMat);
      glowPool.position.y = 0.032;
      glowPool.scale.set(radiusM * 2.7, 1, radiusM * 2.7);
      prop.add(glowPool);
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

  // Helper to verify cosmetic scatter avoids center spawn seal & obstacle interiors
  const isClearOfObstacles = (x: number, z: number, pad: number): boolean => {
    if (x * x + z * z < 49) return false; // Keep central runic seal crisp & readable
    for (let i = 0; i < obstacleCoords.length; i++) {
      const o = obstacleCoords[i];
      const dx = x - o.x;
      const dz = z - o.z;
      const minD = o.r + pad;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  };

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
  const perimeterCount = quality === 'mobile_eco' ? 32 : 48;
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
  // 6. HIGH-PERFORMANCE INSTANCEDMESH DEPTH LAYERS (4 Draw Calls -> 60 FPS Android)
  // ============================================================================
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  // 6A. InstancedMesh #1: Fractured / Broken Rocks (flatShading PBR)
  const rockCount = quality === 'mobile_eco' ? 85 : quality === 'balanced' ? 140 : 195;
  const brokenRockGeo = trackGeo(createOrganicFacetedClump(0.36, 0, 5.1, 0.62));
  const brokenRockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: textures.stoneBump,
      bumpScale: 0.12,
      roughness: 0.86,
      metalness: 0.12,
      flatShading: true,
    })
  );
  const brokenRockMesh = new THREE.InstancedMesh(brokenRockGeo, brokenRockMat, rockCount);
  brokenRockMesh.receiveShadow = true;
  const stoneBaseCol = new THREE.Color(palette.stoneLight);

  for (let i = 0; i < rockCount; i++) {
    let rx = 0;
    let rz = 0;
    // Cluster ~35% near obstacle bases for grounded natural transition, rest scattered organically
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
  const ruinPillarCount = quality === 'mobile_eco' ? 22 : quality === 'balanced' ? 32 : 42;
  const ruinPillarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.15,
      roughness: 0.78,
      metalness: 0.16,
      flatShading: true,
    })
  );
  const ruinPillarMesh = new THREE.InstancedMesh(brokenPillarGeo, ruinPillarMat, ruinPillarCount);
  ruinPillarMesh.castShadow = castShadows;
  ruinPillarMesh.receiveShadow = true;

  for (let i = 0; i < ruinPillarCount; i++) {
    const angle = (i / ruinPillarCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    // Place outside playable arena edge or in scenic corners so collision matches engine 100%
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

  // 6C. InstancedMesh #3: Stylized Multi-Blade Grass Tufts (1 draw call for dense organic flora)
  const grassCount = quality === 'mobile_eco' ? 180 : quality === 'balanced' ? 300 : 420;
  const grassGeo = trackGeo(createGrassTuftGeometry());
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.04,
      flatShading: true,
      side: THREE.DoubleSide,
    })
  );
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassMesh.receiveShadow = true;

  const grassPalette =
    map.obstacleStyle === 'forest'
      ? [new THREE.Color(0x2d1f4d), new THREE.Color(0x233834), new THREE.Color(0x3a245e)]
      : map.obstacleStyle === 'ruins'
        ? [new THREE.Color(0x32332a), new THREE.Color(0x2c2242), new THREE.Color(0x403528)]
        : map.obstacleStyle === 'cavern'
          ? [new THREE.Color(0x182b3f), new THREE.Color(0x241e4a), new THREE.Color(0x1a3842)]
          : [new THREE.Color(0x331c29), new THREE.Color(0x281b30), new THREE.Color(0x3d2224)];

  for (let i = 0; i < grassCount; i++) {
    let gx = 0;
    let gz = 0;
    // Grow lushly around obstacle bases, stone path edges, and scenic periphery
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

  // 6D. InstancedMesh #4: Arcane Glowing Crystal Clusters (calibrated HDR emissive self-glow -> blooms selectively above 0.85)
  const crystalClusterCount = quality === 'mobile_eco' ? 34 : quality === 'balanced' ? 54 : 76;
  const crystalClusterGeo = trackGeo(createArcaneCrystalClusterGeometry());
  const crystalEmissiveCol = new THREE.Color(palette.accentNum).lerp(new THREE.Color(0xffffff), 0.16);
  const crystalBaseEmissiveInt = computeBloomEmissiveIntensity(crystalEmissiveCol, 1.38, 1.85, 3.8);
  const arcaneCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: crystalEmissiveCol,
      emissiveIntensity: crystalBaseEmissiveInt,
      roughness: 0.18,
      metalness: 0.32,
      flatShading: true,
    })
  );
  const arcaneCrystalMesh = new THREE.InstancedMesh(crystalClusterGeo, arcaneCrystalMat, crystalClusterCount);

  const crystalTintA = new THREE.Color(palette.accentNum);
  const crystalTintB = new THREE.Color(palette.secondaryNum);

  for (let i = 0; i < crystalClusterCount; i++) {
    let cx = 0;
    let cz = 0;
    // Tuck ~55% beside obstacle roots/rocks, rest framing perimeter ruins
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

  // 7. Atmospheric Floating Arcane Spores & Glowing Embers (THREE.Points — 1 single draw call, Android 60 FPS safe)
  const moteCount = quality === 'mobile_eco' ? 60 : quality === 'balanced' ? 120 : 190;
  const motePositions = new Float32Array(moteCount * 3);
  const moteColors = new Float32Array(moteCount * 3);
  const moteSpeeds = new Float32Array(moteCount);
  const motePhases = new Float32Array(moteCount);

  const sporeColorA = new THREE.Color(palette.accentNum).lerp(new THREE.Color(0xc084fc), 0.35);
  const sporeColorB = new THREE.Color(0x38bdf8);
  const emberColorA = new THREE.Color(0xfb923c);
  const emberColorB = new THREE.Color(0xfde047);
  const tmpMoteCol = new THREE.Color();

  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (rand() - 0.5) * (arenaSize + 6);
    motePositions[i * 3 + 1] = 0.35 + rand() * 6.2;
    motePositions[i * 3 + 2] = (rand() - 0.5) * (arenaSize + 6);
    moteSpeeds[i] = 0.32 + rand() * 0.88;
    motePhases[i] = rand() * Math.PI * 2;

    // Mix glowing arcane spores (violet/cyan) and warm embers (amber/gold) per biome
    const isEmber = map.obstacleStyle === 'dungeon' ? i % 3 !== 0 : i % 3 === 0;
    if (isEmber) {
      tmpMoteCol.copy(i % 2 === 0 ? emberColorA : emberColorB);
    } else {
      tmpMoteCol.copy(i % 4 === 0 ? sporeColorB : sporeColorA);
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
      size: quality === 'mobile_eco' ? 0.5 : 0.58,
      transparent: true,
      opacity: 0.78,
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
    update: (elapsedSec: number, dt: number) => {
      groundFissures.update(elapsedSec);

      sealMesh.rotation.z = elapsedSec * 0.14;
      sealMat.opacity = 0.66 + Math.sin(elapsedSec * 2.2) * 0.15;

      // Subtle living HDR pulse on instanced arcane crystal clusters (stays cleanly above 0.85 bloom threshold)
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

      for (let i = 0; i < animatedCrystals.length; i++) {
        const c = animatedCrystals[i];
        c.mesh.rotation.y += dt * 1.1;
        c.mesh.position.y = c.baseY + Math.sin(elapsedSec * 2.4 + c.phase) * 0.14;
      }

      const posAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      const halfBound = (arenaSize + 6) * 0.5;
      for (let i = 0; i < moteCount; i++) {
        const ph = motePhases[i];
        let y = posAttr.getY(i) + moteSpeeds[i] * dt;
        let x = posAttr.getX(i) + Math.sin(elapsedSec * 0.95 + ph) * 0.34 * dt;
        let z = posAttr.getZ(i) + Math.cos(elapsedSec * 0.8 + ph) * 0.28 * dt;
        if (y > 6.8) {
          y = 0.32;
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

        // Fast broadphase filter: obstacle must be near player laterally and toward camera (+Z)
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

        // Claim a pre-warmed transparent X-Ray slot if needed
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
            // Fully restored -> swap back to shared opaque material (zero alpha blending overdraw)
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
            }
          }
        }
      }
    },
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
