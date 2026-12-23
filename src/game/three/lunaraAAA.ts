import * as THREE from 'three';
import { PlayerEntity } from '../engine';
import { HeroShowcaseAction } from './kaelAAA';
import { computeBloomEmissiveIntensity } from './materials';
import {
  attachHeroEquipmentVisuals,
  buildArticulatedHandRig,
  buildDetailedHumanEyesAndEars,
  createAnatomicalJointBridgeGeo,
  createAnatomicalLimbGeo,
  createAnatomicalPelvisGeo,
  createAnatomicalTorsoGeo,
  createAnatomySkinMaps,
  createHairStrandMaps,
  createSculptedHumanHeadGeo,
  createTaperedHairLockGeo,
  FaceRigHandle,
  FacialExpressionState,
  HandRigHandle,
  HeroVisualLoadout,
} from './realisticAnatomy3d';
import type { MountPoseState } from './models3d';

export interface LunaraPbrTextures {
  midnightArmorColor: THREE.CanvasTexture;
  midnightArmorBump: THREE.CanvasTexture;
  midnightArmorRoughness: THREE.CanvasTexture;
  silverFiligreeBump: THREE.CanvasTexture;
  purpleCloakColor: THREE.CanvasTexture;
  arcaneSparkSprite: THREE.CanvasTexture;
  arcaneRingTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export interface LunaraAAAHeroHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponPivot: THREE.Group;
  cape: THREE.Group;
  shieldDome: THREE.Group;
  auraRing: THREE.Mesh;
  faceRig?: FaceRigHandle;
  hands?: { left?: HandRigHandle; right?: HandRigHandle };
  hitFlashMeshes: THREE.MeshStandardMaterial[];
  specialSpinTimer: number;
  lastSpecialCooldown: number;
  deathProgress: number;
  setShowcaseAction: (action: HeroShowcaseAction) => void;
  setMountPose?: (pose: MountPoseState | null) => void;
  applyLoadout?: (loadout: HeroVisualLoadout | null) => void;
  update: (player: PlayerEntity, elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

function makeSeededRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createLunaraPbrTextures(
  anisotropy: number,
  isMobileEco: boolean
): LunaraPbrTextures {
  const res = isMobileEco ? 256 : 512;
  const maxAniso = Math.min(isMobileEco ? 2 : 8, Math.max(1, anisotropy));

  // 1. Twilight Purple & Silver Engraved Elven Armor PBR Color Map
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = res;
  colorCanvas.height = res;
  const cCtx = colorCanvas.getContext('2d')!;
  const randA = makeSeededRand(51923);

  const grad = cCtx.createLinearGradient(0, 0, 0, res);
  grad.addColorStop(0, '#4a2185');
  grad.addColorStop(0.5, '#2d1157');
  grad.addColorStop(1, '#180832');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, res, res);

  // Subtle brushed twilight metallic sheen
  for (let i = 0; i < 360; i++) {
    const y = randA() * res;
    const alpha = 0.03 + randA() * 0.045;
    cCtx.strokeStyle =
      randA() > 0.48
        ? `rgba(216, 180, 254, ${alpha})`
        : `rgba(14, 6, 30, ${alpha * 1.4})`;
    cCtx.lineWidth = 1;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(res, y + (randA() - 0.5) * 3);
    cCtx.stroke();
  }

  // Delicate elven silver filigree arcs & lunar scrollwork
  cCtx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
  cCtx.lineWidth = Math.max(1.2, res / 240);
  for (let row = 0; row < 4; row++) {
    const cy = (row + 0.5) * (res / 4);
    cCtx.beginPath();
    for (let x = 0; x <= res; x += 12) {
      const yy = cy + Math.sin((x / res) * Math.PI * 4) * (res * 0.045);
      if (x === 0) cCtx.moveTo(x, yy);
      else cCtx.lineTo(x, yy);
    }
    cCtx.stroke();
  }

  // Soft Ambient Occlusion vignette
  const aoGrad = cCtx.createRadialGradient(
    res * 0.5,
    res * 0.5,
    res * 0.18,
    res * 0.5,
    res * 0.5,
    res * 0.72
  );
  aoGrad.addColorStop(0, 'rgba(0,0,0,0)');
  aoGrad.addColorStop(1, 'rgba(4, 10, 24, 0.36)');
  cCtx.fillStyle = aoGrad;
  cCtx.fillRect(0, 0, res, res);

  const midnightArmorColor = new THREE.CanvasTexture(colorCanvas);
  midnightArmorColor.colorSpace = THREE.SRGBColorSpace;
  midnightArmorColor.wrapS = THREE.RepeatWrapping;
  midnightArmorColor.wrapT = THREE.RepeatWrapping;
  midnightArmorColor.anisotropy = maxAniso;

  // 2. Armor Bump & Roughness Maps
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = res;
  bumpCanvas.height = res;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, res, res);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = res;
  roughCanvas.height = res;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#4a4a4a'; // Smooth satin-polished steel (~0.29)
  rCtx.fillRect(0, 0, res, res);

  bCtx.strokeStyle = '#bcbcbc';
  bCtx.lineWidth = Math.max(1.5, res / 180);
  rCtx.strokeStyle = '#262626'; // Shinier engraved silver channels
  rCtx.lineWidth = Math.max(1.5, res / 180);
  for (let row = 0; row < 4; row++) {
    const cy = (row + 0.5) * (res / 4);
    bCtx.beginPath();
    rCtx.beginPath();
    for (let x = 0; x <= res; x += 12) {
      const yy = cy + Math.sin((x / res) * Math.PI * 4) * (res * 0.045);
      if (x === 0) {
        bCtx.moveTo(x, yy);
        rCtx.moveTo(x, yy);
      } else {
        bCtx.lineTo(x, yy);
        rCtx.lineTo(x, yy);
      }
    }
    bCtx.stroke();
    rCtx.stroke();
  }

  const midnightArmorBump = new THREE.CanvasTexture(bumpCanvas);
  midnightArmorBump.wrapS = THREE.RepeatWrapping;
  midnightArmorBump.wrapT = THREE.RepeatWrapping;
  midnightArmorBump.anisotropy = maxAniso;

  const midnightArmorRoughness = new THREE.CanvasTexture(roughCanvas);
  midnightArmorRoughness.wrapS = THREE.RepeatWrapping;
  midnightArmorRoughness.wrapT = THREE.RepeatWrapping;
  midnightArmorRoughness.anisotropy = maxAniso;

  // 3. Silver Filigree Bump
  const silCanvas = document.createElement('canvas');
  silCanvas.width = 256;
  silCanvas.height = 256;
  const sCtx = silCanvas.getContext('2d')!;
  sCtx.fillStyle = '#808080';
  sCtx.fillRect(0, 0, 256, 256);
  sCtx.strokeStyle = '#dadada';
  sCtx.lineWidth = 2.5;
  for (let y = 16; y < 256; y += 28) {
    sCtx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const yy = y + Math.cos((x / 24) * Math.PI) * 5;
      if (x === 0) sCtx.moveTo(x, yy);
      else sCtx.lineTo(x, yy);
    }
    sCtx.stroke();
  }
  const silverFiligreeBump = new THREE.CanvasTexture(silCanvas);
  silverFiligreeBump.wrapS = THREE.RepeatWrapping;
  silverFiligreeBump.wrapT = THREE.RepeatWrapping;

  // 4. Purple Magic Cloak & Twilight Tabard Texture (with silver-cyan border & crescent motifs)
  const cloakCanvas = document.createElement('canvas');
  cloakCanvas.width = 256;
  cloakCanvas.height = 512;
  const clCtx = cloakCanvas.getContext('2d')!;
  const clGrad = clCtx.createLinearGradient(0, 0, 0, 512);
  clGrad.addColorStop(0, '#4c1d95');
  clGrad.addColorStop(0.55, '#3b126b');
  clGrad.addColorStop(1, '#1e083d');
  clCtx.fillStyle = clGrad;
  clCtx.fillRect(0, 0, 256, 512);

  // Fine woven velvet shimmer
  clCtx.strokeStyle = 'rgba(196, 181, 253, 0.05)';
  clCtx.lineWidth = 1;
  for (let y = 0; y < 512; y += 5) {
    clCtx.beginPath();
    clCtx.moveTo(0, y);
    clCtx.lineTo(256, y);
    clCtx.stroke();
  }

  // Silver-cyan twilight embroidery edges
  clCtx.strokeStyle = '#94a3b8';
  clCtx.lineWidth = 7;
  clCtx.strokeRect(12, 12, 232, 488);
  clCtx.strokeStyle = '#0284c7';
  clCtx.lineWidth = 2.5;
  clCtx.strokeRect(24, 24, 208, 464);

  // Subtle crescent moon & twilight star emblems down center
  clCtx.strokeStyle = '#7dd3fc';
  clCtx.lineWidth = 4;
  for (const cy of [120, 260, 400]) {
    clCtx.beginPath();
    clCtx.arc(128, cy, 24, 0.4, Math.PI * 1.65);
    clCtx.stroke();
    clCtx.beginPath();
    clCtx.moveTo(128, cy - 12);
    clCtx.lineTo(135, cy);
    clCtx.lineTo(128, cy + 12);
    clCtx.lineTo(121, cy);
    clCtx.closePath();
    clCtx.stroke();
  }
  const purpleCloakColor = new THREE.CanvasTexture(cloakCanvas);
  purpleCloakColor.colorSpace = THREE.SRGBColorSpace;
  purpleCloakColor.anisotropy = maxAniso;

  // 5. Luminous Cyan-Blue Arcane Spark Sprite
  const sparkCanvas = document.createElement('canvas');
  sparkCanvas.width = 64;
  sparkCanvas.height = 64;
  const spCtx = sparkCanvas.getContext('2d')!;
  spCtx.clearRect(0, 0, 64, 64);
  const spGrad = spCtx.createRadialGradient(32, 32, 1, 32, 32, 25);
  spGrad.addColorStop(0, 'rgba(224,242,254,0.95)');
  spGrad.addColorStop(0.32, 'rgba(125,211,252,0.85)');
  spGrad.addColorStop(0.68, 'rgba(56,189,248,0.34)');
  spGrad.addColorStop(1, 'rgba(59,130,246,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const arcaneSparkSprite = new THREE.CanvasTexture(sparkCanvas);
  arcaneSparkSprite.colorSpace = THREE.SRGBColorSpace;

  // 6. Bow Firing Arcane Magic Rune Ring
  const ringCanvas = document.createElement('canvas');
  ringCanvas.width = 256;
  ringCanvas.height = 256;
  const rnCtx = ringCanvas.getContext('2d')!;
  rnCtx.clearRect(0, 0, 256, 256);
  rnCtx.strokeStyle = '#7dd3fc';
  rnCtx.lineWidth = 4;
  rnCtx.beginPath();
  rnCtx.arc(128, 128, 110, 0, Math.PI * 2);
  rnCtx.stroke();
  rnCtx.lineWidth = 2;
  rnCtx.strokeStyle = '#e0f2fe';
  rnCtx.beginPath();
  rnCtx.arc(128, 128, 86, 0, Math.PI * 2);
  rnCtx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rnCtx.beginPath();
    rnCtx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
    rnCtx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
    rnCtx.stroke();
  }
  const arcaneRingTexture = new THREE.CanvasTexture(ringCanvas);
  arcaneRingTexture.colorSpace = THREE.SRGBColorSpace;

  return {
    midnightArmorColor,
    midnightArmorBump,
    midnightArmorRoughness,
    silverFiligreeBump,
    purpleCloakColor,
    arcaneSparkSprite,
    arcaneRingTexture,
    dispose: () => {
      midnightArmorColor.dispose();
      midnightArmorBump.dispose();
      midnightArmorRoughness.dispose();
      silverFiligreeBump.dispose();
      purpleCloakColor.dispose();
      arcaneSparkSprite.dispose();
      arcaneRingTexture.dispose();
    },
  };
}

/**
 * Builds a draped, pleated 3D cloth cape or tabard segment with natural vertical folds and wrap curvature.
 */
function createDrapedTwilightCapeGeo(
  topHalfW: number,
  botHalfW: number,
  height: number,
  foldAmp: number,
  forkedHem: boolean,
  segX: number,
  segY: number
): THREE.BufferGeometry {
  const cols = segX + 1;
  const rows = segY + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const halfW = THREE.MathUtils.lerp(topHalfW, botHalfW, v);
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const su = u * 2 - 1;
      const idx = iy * cols + ix;

      const x = su * halfW;
      let y = -v * height;
      if (forkedHem && v > 0.7) {
        const edgeFactor = (v - 0.7) / 0.3;
        const swallowtail =
          Math.cos(su * Math.PI * 1.5) * 0.045 +
          (1 - Math.abs(su)) * 0.04;
        y -= Math.max(0, swallowtail + 0.025) * edgeFactor;
      }

      const wrapZ = (1 - su * su) * -0.045 * (1 - v * 0.4);
      const foldZ = Math.sin(su * Math.PI * 2.5) * foldAmp * (0.25 + v * 0.75);
      const swayZ = -v * 0.035;
      const z = wrapZ + foldZ + swayZ;

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - v;
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted pointed elven ears peeking out under Lunara's hood.
 */
function createElvenEarGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.022);
  s.quadraticCurveTo(0.055, -0.012, 0.115, 0.036);
  s.quadraticCurveTo(0.064, 0.036, 0.016, 0.026);
  s.quadraticCurveTo(-0.008, 0.012, 0, -0.022);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.012,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

function createSculptedLunaraPlateGeo(
  topW: number,
  botW: number,
  height: number,
  depth: number
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topW * 0.5, height * 0.5);
  s.quadraticCurveTo(0, height * 0.58, topW * 0.5, height * 0.5);
  s.quadraticCurveTo(topW * 0.52, 0, botW * 0.5, -height * 0.45);
  s.quadraticCurveTo(0, -height * 0.58, -botW * 0.5, -height * 0.45);
  s.quadraticCurveTo(-topW * 0.52, 0, -topW * 0.5, height * 0.5);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: Math.min(0.014, depth * 0.45),
    bevelThickness: Math.min(0.014, depth * 0.45),
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

function createRangerBootGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.062, -0.036);
  s.lineTo(0.062, -0.036);
  s.quadraticCurveTo(0.074, 0.085, 0.062, 0.19);
  s.quadraticCurveTo(0.038, 0.25, 0, 0.27);
  s.quadraticCurveTo(-0.038, 0.25, -0.062, 0.19);
  s.quadraticCurveTo(-0.074, 0.085, -0.062, -0.036);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.074,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.016,
    bevelThickness: 0.016,
    curveSegments: 10,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createArrowFinGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.042, 0.026);
  s.lineTo(0.009, 0.14);
  s.lineTo(0, 0.12);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.007,
    bevelEnabled: false,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Seamless sculpted draped twilight ranger cowl with organic pleats & swept rear tail.
 */
function createSculptedRangerHoodGeo(isMobileEco: boolean): THREE.BufferGeometry {
  const segU = isMobileEco ? 16 : 24;
  const segV = isMobileEco ? 10 : 14;
  const cols = segU + 1;
  const rows = segV + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const baseY =
      v < 0.72
        ? THREE.MathUtils.lerp(-0.025, 0.2, v / 0.72)
        : THREE.MathUtils.lerp(0.2, 0.13, (v - 0.72) / 0.28);
    const sweepBackZ = v < 0.42 ? 0 : -Math.pow((v - 0.42) / 0.58, 1.45) * 0.21;
    const baseR =
      v < 0.25
        ? THREE.MathUtils.lerp(0.14, 0.158, v / 0.25)
        : THREE.MathUtils.lerp(0.158, 0.01, Math.pow((v - 0.25) / 0.75, 1.2));

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const su = u * 2 - 1;
      const maxSpan = THREE.MathUtils.lerp(Math.PI * 0.74, Math.PI * 0.96, Math.min(1, v * 1.4));
      const angle = su * maxSpan;
      const pleat = Math.sin(su * Math.PI * 4) * 0.009 * (1 - v * 0.55);
      const r = baseR + pleat;
      const x = Math.sin(angle) * r;
      const z = -Math.cos(angle) * r * 1.06 + sweepBackZ;
      const y = baseY;

      const idx = iv * cols + iu;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds Lunara — Arqueira Caçadora do Crepúsculo AAA 3D Hero Rig:
 * - Slender, agile 1:7.8 elven archer proportions (matching collectible figure illustration)
 * - Midnight-blue & silver metallic PBR fantasy armor with leather cross-strap harness
 * - Fitted twilight ranger hood + dark hair locks + silver moon-crest circlet + glowing sapphire eyes
 * - Layered domed curved elven pauldrons & pleated flowing purple twilight cloak
 * - Back leather/silver quiver with glowing cyan arcane-tipped arrows
 * - Proportional recurve arcane longbow with pulsing blue energy veins, animated drawing
 *   bowstring, glowing magic arrow nock, charge rune ring, and streaking fired energy arrows!
 * - Full animations: Idle, Walk, Run, Attack, Defend, Skill (Flecha Mágica), Victory (+ Damage/Combat)
 */
export function buildLunaraAAAHeroRig(
  pbr: LunaraPbrTextures,
  shadowPlaneGeo: THREE.BufferGeometry,
  shadowMat: THREE.Material,
  castShadows: boolean,
  isMobileEco: boolean
): LunaraAAAHeroHandle {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const hitFlashMeshes: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T, flashable = false): T => {
    ownedMats.push(m);
    if (flashable && m instanceof THREE.MeshStandardMaterial) {
      hitFlashMeshes.push(m);
    }
    return m;
  };
  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx = 1,
    sy = 1,
    sz = 1,
    px = 0,
    py = 0,
    pz = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    m.castShadow = castShadows;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const segS = isMobileEco ? 12 : 16;
  const segR = isMobileEco ? 10 : 14;
  const segT = isMobileEco ? 16 : 24;
  const segL = isMobileEco ? 14 : 20;

  // --- PBR Materials ---
  const blueArmorMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xc2b2d8,
          map: pbr.midnightArmorColor,
          roughnessMap: pbr.midnightArmorRoughness,
          bumpMap: pbr.midnightArmorBump,
          bumpScale: 0.036,
          roughness: 0.34,
          metalness: 0.88,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xc2b2d8,
          map: pbr.midnightArmorColor,
          roughnessMap: pbr.midnightArmorRoughness,
          bumpMap: pbr.midnightArmorBump,
          bumpScale: 0.038,
          roughness: 0.32,
          metalness: 0.88,
          anisotropy: 0.58,
          clearcoat: 0.18,
          clearcoatRoughness: 0.36,
        }),
    true
  );

  const bowFrameMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x3b2c58,
          roughnessMap: pbr.midnightArmorRoughness,
          bumpMap: pbr.midnightArmorBump,
          bumpScale: 0.026,
          roughness: 0.28,
          metalness: 0.9,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x3b2c58,
          roughnessMap: pbr.midnightArmorRoughness,
          bumpMap: pbr.midnightArmorBump,
          bumpScale: 0.028,
          roughness: 0.24,
          metalness: 0.92,
          anisotropy: 0.72,
          clearcoat: 0.24,
          clearcoatRoughness: 0.28,
        }),
    true
  );

  const navyLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d1130,
      bumpMap: pbr.midnightArmorBump,
      bumpScale: 0.024,
      roughness: 0.72,
      metalness: 0.18,
    }),
    true
  );

  const strapLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2638,
      bumpMap: pbr.midnightArmorBump,
      bumpScale: 0.02,
      roughness: 0.78,
      metalness: 0.1,
    }),
    true
  );

  const silverTrimMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x8c9bb3,
          roughness: 0.28,
          metalness: 0.92,
          bumpMap: pbr.silverFiligreeBump,
          bumpScale: 0.026,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x8c9bb3,
          roughness: 0.25,
          metalness: 0.94,
          anisotropy: 0.78,
          anisotropyRotation: 0.25,
          bumpMap: pbr.silverFiligreeBump,
          bumpScale: 0.026,
          clearcoat: 0.18,
          clearcoatRoughness: 0.26,
        }),
    true
  );

  const purpleCapeMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: pbr.purpleCloakColor,
          roughness: 0.78,
          metalness: 0.06,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: pbr.purpleCloakColor,
          roughness: 0.78,
          metalness: 0.06,
          sheen: 0.74,
          sheenRoughness: 0.52,
          sheenColor: new THREE.Color(0xc084fc),
          side: THREE.DoubleSide,
        }),
    true
  );

  const hoodPurpleMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x4b1d84,
          roughness: 0.78,
          metalness: 0.06,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x4b1d84,
          roughness: 0.78,
          metalness: 0.06,
          sheen: 0.68,
          sheenRoughness: 0.56,
          sheenColor: new THREE.Color(0xa855f7),
          side: THREE.DoubleSide,
        }),
    true
  );

  const skinMaps = createAnatomySkinMaps('elven', isMobileEco ? 2 : 4, isMobileEco);
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbe8de,
      map: skinMaps.colorMap,
      normalMap: skinMaps.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.008,
      roughnessMap: skinMaps.roughnessMap,
      aoMap: skinMaps.aoMap,
      aoMapIntensity: 0.42,
      roughness: 0.64,
      metalness: 0.02,
    }),
    true
  );

  const hairMaps = createHairStrandMaps(0x5b2d90, isMobileEco);
  const hairMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xe6d4ff,
          map: hairMaps.colorMap,
          bumpMap: hairMaps.bumpMap,
          bumpScale: 0.018,
          roughnessMap: hairMaps.roughnessMap,
          roughness: 0.38,
          metalness: 0.16,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xe8d9ff,
          map: hairMaps.colorMap,
          bumpMap: hairMaps.bumpMap,
          bumpScale: 0.018,
          roughnessMap: hairMaps.roughnessMap,
          roughness: 0.34,
          metalness: 0.18,
          clearcoat: 0.36,
          clearcoatRoughness: 0.28,
          sheen: 0.65,
          sheenRoughness: 0.42,
          sheenColor: new THREE.Color(0xd8b4fe),
        }),
    true
  );

  const cyanGlowCol = new THREE.Color(0x0284c7);
  const cyanGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: cyanGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(cyanGlowCol, 0.72, 0.85, 1.2),
      roughness: 0.18,
      metalness: 0.28,
    })
  );

  const violetGlowCol = new THREE.Color(0x9333ea);
  const violetGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: violetGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(violetGlowCol, 0.75, 0.88, 1.25),
      roughness: 0.18,
      metalness: 0.24,
    })
  );

  // --- Shared Local Sculpted Geometries (Realistic 1:7.8 Proportions, Zero Blocks) ---
  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.5, segS, segR));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, segR));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.5, 1, isMobileEco ? 8 : 12));
  const octaGeo = trackGeo(new THREE.OctahedronGeometry(0.5, 0));
  const torusGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.042, isMobileEco ? 7 : 10, segT));

  const thighCapGeo = trackGeo(
    createAnatomicalLimbGeo('thigh', {
      length: 0.39,
      radiusTop: 0.068,
      radiusMid: 0.06,
      radiusBot: 0.044,
      muscleTone: 0.92,
      isMobileEco,
    })
  );
  const shinCapGeo = trackGeo(
    createAnatomicalLimbGeo('shin', {
      length: 0.38,
      radiusTop: 0.052,
      radiusMid: 0.054,
      radiusBot: 0.034,
      muscleTone: 0.96,
      isMobileEco,
    })
  );
  const upperArmCapGeo = trackGeo(
    createAnatomicalLimbGeo('upper_arm', {
      length: 0.27,
      radiusTop: 0.048,
      radiusMid: 0.044,
      radiusBot: 0.036,
      muscleTone: 0.85,
      isMobileEco,
    })
  );
  const forearmCapGeo = trackGeo(
    createAnatomicalLimbGeo('forearm', {
      length: 0.25,
      radiusTop: 0.042,
      radiusMid: 0.038,
      radiusBot: 0.028,
      muscleTone: 0.85,
      isMobileEco,
    })
  );

  const thighPlateGeo = trackGeo(createSculptedLunaraPlateGeo(0.115, 0.095, 0.18, 0.034));
  const chestPlateGeo = trackGeo(createSculptedLunaraPlateGeo(0.145, 0.12, 0.145, 0.038));
  const hipWingGeo = trackGeo(createSculptedLunaraPlateGeo(0.15, 0.11, 0.24, 0.03));
  const wristGuardGeo = trackGeo(createSculptedLunaraPlateGeo(0.085, 0.072, 0.19, 0.02));
  const rangerBootGeo = trackGeo(createRangerBootGeo());
  const elvenEarGeo = trackGeo(createElvenEarGeo());
  const arrowFinGeo = trackGeo(createArrowFinGeo());

  // Slender Athletic Feminine Elven Archer Cuirass (sculpted bust, slim waist, clavicle & dorsal contour)
  const archerCuirassGeo = trackGeo(
    createAnatomicalTorsoGeo({
      height: 0.59,
      waistRadius: 0.132,
      chestRadius: 0.196,
      depthRatio: 0.98,
      isFemale: true,
      muscularity: 0.86,
      isMobileEco,
    })
  );

  // Tapered Feminine Pelvis Core
  const pelvisGeo = trackGeo(
    createAnatomicalPelvisGeo({
      width: 0.148,
      height: 0.165,
      depthRatio: 0.88,
      isFemale: true,
      isMobileEco,
    })
  );

  // Sleek Contoured Ranger Shin Boot & Forearm Bracer Cuff
  const greaveGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.056, 0.0),
        new THREE.Vector2(0.076, 0.14),
        new THREE.Vector2(0.084, 0.31),
        new THREE.Vector2(0.068, 0.35),
      ],
      segR
    )
  );

  const bracerGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.044, 0.0),
        new THREE.Vector2(0.06, 0.11),
        new THREE.Vector2(0.066, 0.21),
        new THREE.Vector2(0.052, 0.24),
      ],
      segR
    )
  );

  // Curved Domed Shoulder Pauldron Cap
  const pauldronDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.115, segS, segR, 0, Math.PI * 2, 0, Math.PI * 0.58)
  );

  // Seamless Draped Elven Ranger Hood (human head scale, zero separate cones)
  const rangerHoodGeo = trackGeo(createSculptedRangerHoodGeo(isMobileEco));
  const lunaraClavFiligreeGeo = trackGeo(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.014, 0.39, 0.155),
        new THREE.Vector3(0.082, 0.47, 0.135),
        new THREE.Vector3(0.145, 0.535, 0.08),
      ]),
      isMobileEco ? 8 : 12,
      0.01,
      6,
      false
    )
  );

  // Sculpted Tapered Elven Hair Locks Framing Face Under Hood
  const hairLockGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0, 0.11, 0.026),
        new THREE.Vector3(0.042, 0.04, 0.072),
        new THREE.Vector3(0.052, -0.048, 0.064),
        new THREE.Vector3(0.038, -0.145, 0.032),
      ],
      0.026,
      0.015,
      isMobileEco ? 8 : 12
    )
  );
  const hairCrownShellGeo = trackGeo(
    new THREE.SphereGeometry(0.104, segS, segR, 0, Math.PI * 2, 0, Math.PI * 0.6)
  );

  // --- Ground Contact Shadow & Combat Aura Ring ---
  const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  contactShadow.name = 'heroContactShadow';
  contactShadow.position.y = 0.015;
  contactShadow.scale.set(0.86, 1, 0.86);
  root.add(contactShadow);

  const auraGeo = trackGeo(new THREE.RingGeometry(0.58, 0.72, isMobileEco ? 24 : 36));
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.position.y = 0.038;
  root.add(auraRing);

  // --- Articulated Pelvis & Torso Hierarchy (0.89m hip height for realistic 1:7.8 silhouette) ---
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.89, 0);
  bodyPivot.add(pelvisGroup);
  addMesh(pelvisGroup, pelvisGeo, navyLeatherMat, 1.0, 1.0, 0.8, 0, 0, 0);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.05, 0);
  pelvisGroup.add(torsoPivot);

  // --- 1. ATHLETIC ELVEN LEGS (Hip + Knee Pivot), KNEE GUARDS & KNEE-HIGH BOOTS ---
  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, -0.02, 0);

    addMesh(hip, thighCapGeo, navyLeatherMat, 0.98, 1.0, 1.02, 0, -0.19, 0);
    const tp = addMesh(hip, thighPlateGeo, blueArmorMat, 1, 1, 1, side * 0.015, -0.17, 0.064);
    tp.rotation.y = side * 0.15;
    const thighStrap = addMesh(hip, torusGeo, strapLeatherMat, 0.16, 0.16, 0.18, 0, -0.22, 0);
    thighStrap.rotation.x = Math.PI / 2;

    const knee = new THREE.Group();
    knee.position.set(0, -0.39, 0);
    hip.add(knee);

    // Sculpted silver-trimmed elven knee guard
    const kneeGuard = addMesh(knee, sphereGeo, silverTrimMat, 0.115, 0.135, 0.095, 0, 0.01, 0.056);
    kneeGuard.rotation.x = 0.15;
    addMesh(knee, octaGeo, cyanGlowMat, 0.036, 0.058, 0.036, 0, 0.01, 0.104);

    // Sleek knee-high armored twilight boot & contoured silver shin crest
    addMesh(knee, shinCapGeo, navyLeatherMat, 0.98, 1.0, 1.0, 0, -0.21, 0);
    addMesh(knee, greaveGeo, blueArmorMat, 0.98, 1.06, 1.02, 0, -0.41, 0.004);
    addMesh(knee, thighPlateGeo, silverTrimMat, 0.28, 1.05, 0.45, 0, -0.21, 0.078);
    const bootTopRim = addMesh(knee, torusGeo, silverTrimMat, 0.17, 0.17, 0.2, 0, -0.11, 0.008);
    bootTopRim.rotation.x = Math.PI / 2;

    // Agile sculpted ranger boot seated cleanly on y = 0
    addMesh(knee, rangerBootGeo, blueArmorMat, 1, 1, 1, 0, -0.425, 0.062);
    const bootCap = addMesh(knee, chestPlateGeo, silverTrimMat, 0.56, 0.34, 0.52, 0, -0.408, 0.138);
    bootCap.rotation.x = -Math.PI * 0.36;

    return { hip, knee };
  };
  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  pelvisGroup.add(leftLeg, rightLeg);

  // --- 2. SLENDER TWILIGHT & SILVER CUIRASS, CROSS-STRAP HARNESS & SPLIT TABARD ---
  addMesh(torsoPivot, archerCuirassGeo, blueArmorMat, 1.02, 1.0, 0.78, 0, -0.03, 0);

  // Diagonal leather quiver chest cross-strap
  const crossStrap = addMesh(torsoPivot, torusGeo, strapLeatherMat, 0.36, 0.42, 0.2, 0, 0.28, 0.01);
  crossStrap.rotation.set(Math.PI / 2 + 0.18, 0, 0.62);
  addMesh(torsoPivot, octaGeo, silverTrimMat, 0.045, 0.045, 0.04, 0.06, 0.32, 0.155);

  for (const side of [-1, 1] as const) {
    addMesh(torsoPivot, lunaraClavFiligreeGeo, silverTrimMat, side, 1, 1, 0, 0, 0);
  }

  // Luminous Lunar Sapphire Chest Core framed in Silver
  const chestRing = addMesh(torsoPivot, torusGeo, silverTrimMat, 0.12, 0.12, 0.18, 0, 0.33, 0.175);
  chestRing.rotation.z = Math.PI / 4;
  const chestGem = addMesh(torsoPivot, octaGeo, cyanGlowMat, 0.056, 0.09, 0.048, 0, 0.33, 0.188);

  // Silver-Trimmed Utility Belt + Twilight Gem Buckle
  const belt = addMesh(pelvisGroup, torusGeo, strapLeatherMat, 0.33, 0.27, 0.44, 0, 0.03, 0);
  belt.rotation.x = Math.PI / 2;
  const beltSilver = addMesh(pelvisGroup, torusGeo, silverTrimMat, 0.34, 0.28, 0.18, 0, 0.05, 0);
  beltSilver.rotation.x = Math.PI / 2;
  addMesh(pelvisGroup, octaGeo, silverTrimMat, 0.095, 0.095, 0.052, 0, 0.03, 0.145);
  addMesh(pelvisGroup, octaGeo, cyanGlowMat, 0.048, 0.072, 0.045, 0, 0.03, 0.168);

  // Pleated Flowing Split Ranger Tabard / Sculpted Hip Wings
  const tabardGeo = trackGeo(createDrapedTwilightCapeGeo(0.095, 0.12, 0.42, 0.012, true, isMobileEco ? 6 : 8, 4));
  const frontTabard = addMesh(pelvisGroup, tabardGeo, purpleCapeMat, 1, 1, 1, 0, -0.02, 0.145);
  frontTabard.rotation.x = -0.08;

  for (const side of [-1, 1] as const) {
    const hipWing = new THREE.Group();
    hipWing.position.set(side * 0.175, -0.02, 0.01);
    hipWing.rotation.z = side * 0.18;
    const hw = addMesh(hipWing, hipWingGeo, blueArmorMat, 1, 1, 1, 0, -0.11, 0);
    hw.rotation.y = side * Math.PI * 0.5;
    const hwTrim = addMesh(hipWing, torusGeo, silverTrimMat, 0.135, 0.08, 0.12, 0, -0.22, 0);
    hwTrim.rotation.set(Math.PI * 0.5, side * Math.PI * 0.5, 0);
    pelvisGroup.add(hipWing);
  }

  // --- 3. CURVED LAYERED ELVEN PAULDRONS (Asymmetric Bow Shoulder, Zero Slabs) ---
  const shoulderX = 0.235;
  for (const side of [-1, 1] as const) {
    const isBowSide = side === -1;
    const pScale = isBowSide ? 1.0 : 0.82;
    const pGroup = new THREE.Group();
    pGroup.position.set(side * shoulderX, 0.475, 0);
    pGroup.rotation.z = -side * 0.24;

    const topCap = addMesh(pGroup, pauldronDomeGeo, blueArmorMat, pScale * 1.05, pScale * 0.88, pScale * 1.05, side * 0.01, 0.015, 0);
    topCap.rotation.z = -side * 0.34;
    const silverRim = addMesh(pGroup, torusGeo, silverTrimMat, 0.23 * pScale, 0.24 * pScale, 0.18, side * 0.015, -0.005, 0);
    silverRim.rotation.set(Math.PI / 2, 0, -side * 0.34);

    const lowCap = addMesh(pGroup, pauldronDomeGeo, navyLeatherMat, pScale * 0.9, pScale * 0.66, pScale * 0.95, side * 0.036, -0.045, 0);
    lowCap.rotation.z = -side * 0.54;

    if (isBowSide) {
      const crescentFin = addMesh(pGroup, coneGeo, silverTrimMat, 0.045, 0.18, 0.045, -0.08, 0.13, 0);
      crescentFin.rotation.z = 0.48;
      addMesh(pGroup, octaGeo, cyanGlowMat, 0.042, 0.065, 0.042, -0.03, 0.02, 0.105);
    }
    torsoPivot.add(pGroup);
  }

  // --- 4. BACK QUIVER WITH GLOWING ARCANE ARROWS ---
  const quiverGroup = new THREE.Group();
  quiverGroup.position.set(0.14, 0.34, -0.19);
  quiverGroup.rotation.z = 0.36;
  quiverGroup.rotation.x = 0.08;
  addMesh(quiverGroup, cylGeo, strapLeatherMat, 0.135, 0.52, 0.135, 0, 0, 0);
  const qBandTop = addMesh(quiverGroup, torusGeo, silverTrimMat, 0.15, 0.15, 0.24, 0, 0.21, 0);
  qBandTop.rotation.x = Math.PI / 2;
  const qBandBot = addMesh(quiverGroup, torusGeo, silverTrimMat, 0.145, 0.145, 0.22, 0, -0.18, 0);
  qBandBot.rotation.x = Math.PI / 2;

  const arrowOffsets = [
    [-0.028, -0.016],
    [0.028, -0.016],
    [0, 0.028],
    [-0.02, 0.02],
    [0.02, 0.02],
  ];
  for (const [ax, az] of arrowOffsets) {
    addMesh(quiverGroup, cylGeo, silverTrimMat, 0.016, 0.24, 0.016, ax, 0.33, az);
    addMesh(quiverGroup, coneGeo, cyanGlowMat, 0.036, 0.072, 0.036, ax, 0.44, az);
  }
  torsoPivot.add(quiverGroup);

  // --- 5. HUMAN-SCALE ELVEN HEAD, SWEPT HAIR LOCKS & FITTED TWILIGHT HOOD ---
  const head = new THREE.Group();
  head.position.set(0, 0.64, 0.015);

  // Sculpted feminine elven face, detailed eyes/lashes, elven ears & dark hair locks framing cheeks
  const sculptedHeadGeo = trackGeo(
    createSculptedHumanHeadGeo({
      width: 0.1,
      height: 0.122,
      depth: 0.106,
      jawWidth: 0.76,
      cheekHollow: 0.22,
      browProminence: 0.85,
      noseProminence: 0.95,
      isMobileEco,
    })
  );
  const faceMesh = addMesh(head, sculptedHeadGeo, skinMat, 1, 1, 1, 0, 0.052, 0.01);
  faceMesh.receiveShadow = false;
  const faceRig = buildDetailedHumanEyesAndEars(head, {
    eyeOffsetX: 0.036,
    eyeOffsetY: 0.064,
    eyeOffsetZ: 0.104,
    eyeScale: 0.96,
    irisColor: 0x0284c7,
    irisEmissive: 0x0369a1,
    irisEmissiveIntensity: 0.35,
    browColor: 0x3b1d68,
    skinMat,
    trackGeo,
    trackMat,
    eyebrowArchTilt: -0.1,
    includeEyelashes: true,
    elvenEars: true,
    skinPreset: 'elven',
    headCenterY: 0.052,
    headCenterZ: 0.01,
    headWidth: 0.1,
    headHeight: 0.122,
    headDepth: 0.106,
  });
  const scalp = addMesh(head, hairCrownShellGeo, hairMat, 0.98, 1.04, 1.06, 0, 0.068, -0.01);
  scalp.rotation.x = -0.32;
  scalp.castShadow = false;
  for (const side of [-1, 1] as const) {
    const lock = addMesh(head, hairLockGeo, hairMat, side, 1, 1, side * 0.052, 0.0, 0.015);
    lock.rotation.y = side * 0.16;
    lock.castShadow = false;
    const lockInner = addMesh(head, hairLockGeo, hairMat, side * 0.72, 0.86, 0.85, side * 0.038, 0.018, 0.024);
    lockInner.rotation.set(0.08, side * 0.24, 0);
    lockInner.castShadow = false;
  }

  // Seamless Draped Purple Twilight Hood (disabled shadow cast so brow never bands dark shadow over eyes)
  const rangerHoodMesh = addMesh(head, rangerHoodGeo, hoodPurpleMat, 1.0, 1.0, 1.0, 0, 0.0, 0.0);
  rangerHoodMesh.castShadow = false;

  // Delicate Silver Moon-Crest Diadem & Brow Gem
  const browRim = addMesh(head, torusGeo, silverTrimMat, 0.28, 0.3, 0.2, 0, 0.125, 0.0);
  browRim.rotation.x = Math.PI / 2 - 0.12;
  browRim.castShadow = false;
  const browGem = addMesh(head, octaGeo, violetGlowMat, 0.042, 0.068, 0.038, 0, 0.135, 0.145);
  browGem.castShadow = false;

  // Lower twilight collar / sculpted anatomical neck bridge
  const neckBridgeGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.075, 0.0),
        new THREE.Vector2(0.056, 0.05),
        new THREE.Vector2(0.054, 0.1),
        new THREE.Vector2(0.064, 0.13),
      ],
      segR
    )
  );
  addMesh(torsoPivot, neckBridgeGeo, skinMat, 1, 1, 0.95, 0, 0.56, 0.01);
  const cowlCollarGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.155, -0.038),
        new THREE.Vector2(0.132, -0.005),
        new THREE.Vector2(0.098, 0.025),
        new THREE.Vector2(0.105, 0.046),
      ],
      segT
    )
  );
  const cowlCollar = addMesh(torsoPivot, cowlCollarGeo, hoodPurpleMat, 1.04, 1.0, 0.94, 0, 0.555, 0.0);
  cowlCollar.rotation.x = 0.08;

  torsoPivot.add(head);

  // --- 6. SEAMLESS DRAPED FLOWING PURPLE TWILIGHT CAPE (Vertex-Wave Animated) ---
  const cape = new THREE.Group();
  cape.position.set(0, 0.49, -0.155);

  for (const side of [-1, 1] as const) {
    addMesh(cape, octaGeo, silverTrimMat, 0.075, 0.075, 0.065, side * 0.17, -0.01, 0.04);
    addMesh(cape, sphereGeo, cyanGlowMat, 0.032, 0.032, 0.032, side * 0.17, -0.01, 0.072);
  }

  const capeSheetGeo = trackGeo(
    createDrapedTwilightCapeGeo(
      0.18,
      0.39,
      1.18,
      0.036,
      true,
      isMobileEco ? 10 : 14,
      isMobileEco ? 10 : 14
    )
  );
  const capePosAttr = capeSheetGeo.getAttribute('position') as THREE.BufferAttribute;
  const capeUvAttr = capeSheetGeo.getAttribute('uv') as THREE.BufferAttribute;
  const capeRestPos = Float32Array.from(capePosAttr.array as Float32Array);

  const capeSeg1 = new THREE.Group();
  capeSeg1.rotation.x = 0.14;
  addMesh(capeSeg1, capeSheetGeo, purpleCapeMat, 1, 1, 1, 0, 0, -0.01);
  const capeTrimArc = addMesh(capeSeg1, torusGeo, silverTrimMat, 0.36, 0.16, 0.18, 0, -0.008, 0);
  capeTrimArc.rotation.x = Math.PI / 2;

  cape.add(capeSeg1);
  torsoPivot.add(cape);

  // --- 7. ARTICULATED ARCHER ARMS (0.26m + 0.27m), BRACERS & SCULPTED 5-FINGER GLOVES ---
  const elbowBridgeGeo = trackGeo(createAnatomicalJointBridgeGeo(0.042, isMobileEco));
  const buildArm = (
    side: -1 | 1
  ): { arm: THREE.Group; forearm: THREE.Group; handRig: HandRigHandle } => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderX + 0.02), 0.455, 0);

    addMesh(arm, upperArmCapGeo, navyLeatherMat, 0.94, 1.0, 0.94, 0, -0.14, 0);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.26, 0);
    arm.add(forearm);

    addMesh(forearm, elbowBridgeGeo, navyLeatherMat, 1.0, 1.0, 1.0, 0, 0, 0);
    addMesh(forearm, forearmCapGeo, navyLeatherMat, 0.94, 1.0, 0.94, 0, -0.13, 0);
    addMesh(forearm, bracerGeo, blueArmorMat, 1.0, 1.0, 1.0, 0, -0.24, 0);
    const cuff = addMesh(forearm, torusGeo, silverTrimMat, 0.13, 0.13, 0.18, 0, -0.21, 0);
    cuff.rotation.x = Math.PI / 2;
    if (side === -1) {
      const wg = addMesh(forearm, wristGuardGeo, silverTrimMat, 1, 1, 1, 0.056, -0.12, 0.025);
      wg.rotation.y = Math.PI * 0.5;
    }
    const handRig = buildArticulatedHandRig({
      palmMat: navyLeatherMat,
      fingerMat: skinMat,
      knuckleMat: silverTrimMat,
      scale: 0.92,
      side,
      gripCurl: side === -1 ? 0.85 : 0.65,
      trackGeo,
    });
    handRig.group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = castShadows;
        child.receiveShadow = true;
      }
    });
    handRig.group.position.set(0, -0.26, 0.015);
    handRig.group.rotation.x = 0.28;
    forearm.add(handRig.group);

    return { arm, forearm, handRig };
  };
  const leftArmRig = buildArm(-1);
  const rightArmRig = buildArm(1);
  const leftArm = leftArmRig.arm;
  const rightArm = rightArmRig.arm;
  const leftForearm = leftArmRig.forearm;
  const rightForearm = rightArmRig.forearm;
  const leftHandRig = leftArmRig.handRig;
  const rightHandRig = rightArmRig.handRig;
  torsoPivot.add(leftArm, rightArm);

  // Keep weaponPivot on rightForearm for HeroRig3D interface compatibility
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.25, 0.06);
  rightForearm.add(weaponPivot);

  // --- 8. PROPORTIONAL LEGENDARY ARCANE RECURVE LONGBOW (~1.30m span) ---
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, -0.24, 0.1);
  leftForearm.add(bowGroup);

  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.65, -0.17),
    new THREE.Vector3(0, -0.42, 0.14),
    new THREE.Vector3(0, -0.16, 0.06),
    new THREE.Vector3(0, 0, 0.11),
    new THREE.Vector3(0, 0.16, 0.06),
    new THREE.Vector3(0, 0.42, 0.14),
    new THREE.Vector3(0, 0.65, -0.17),
  ]);
  const bowTubeSeg = isMobileEco ? 18 : 28;
  const bowRadSeg = isMobileEco ? 6 : 8;
  const bowLimbGeo = trackGeo(new THREE.TubeGeometry(bowCurve, bowTubeSeg, 0.03, bowRadSeg, false));
  addMesh(bowGroup, bowLimbGeo, bowFrameMat);

  const bowEnergyGeo = trackGeo(new THREE.TubeGeometry(bowCurve, bowTubeSeg, 0.016, 6, false));
  const bowEnergyMesh = addMesh(bowGroup, bowEnergyGeo, violetGlowMat, 1, 1, 1, 0, 0, 0.022);

  addMesh(bowGroup, cylGeo, silverTrimMat, 0.062, 0.25, 0.08, 0, 0, 0.1);
  const bowCoreGem = addMesh(bowGroup, octaGeo, violetGlowMat, 0.08, 0.13, 0.08, 0, 0, 0.16);

  for (const ySign of [-1, 1] as const) {
    const tipBlade = addMesh(bowGroup, coneGeo, silverTrimMat, 0.056, 0.22, 0.1, 0, ySign * 0.7, -0.2);
    tipBlade.rotation.x = ySign * -0.52;
    addMesh(bowGroup, octaGeo, cyanGlowMat, 0.048, 0.048, 0.048, 0, ySign * 0.6, -0.11);
  }

  // Animated 2-Segment Luminous Bowstring
  const stringTopMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    })
  );
  const stringSegGeo = trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 1, 6));
  const stringTopMesh = new THREE.Mesh(stringSegGeo, stringTopMat);
  const stringBotMesh = new THREE.Mesh(stringSegGeo, stringTopMat);
  bowGroup.add(stringTopMesh, stringBotMesh);

  // Nocked Glowing Energy Arrow
  const nockedArrowGroup = new THREE.Group();
  const arrowShaft = addMesh(nockedArrowGroup, cylGeo, cyanGlowMat, 0.02, 0.86, 0.02, 0, 0, 0.34);
  arrowShaft.rotation.x = Math.PI / 2;
  const arrowHead = addMesh(nockedArrowGroup, coneGeo, cyanGlowMat, 0.072, 0.19, 0.072, 0, 0, 0.8);
  arrowHead.rotation.x = Math.PI / 2;
  for (const rotZ of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const fin = addMesh(nockedArrowGroup, arrowFinGeo, violetGlowMat, 1, 1, 1, 0, 0, -0.02);
    fin.rotation.z = rotZ;
  }
  bowGroup.add(nockedArrowGroup);

  // Expanding Arcane Charge & Muzzle Ring (starts hidden until attack/skill!)
  const chargeRingGeo = trackGeo(new THREE.PlaneGeometry(0.76, 0.76));
  const chargeRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.arcaneRingTexture,
      color: 0x38bdf8,
      transparent: true,
      alphaTest: 0.02,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const chargeRingMesh = new THREE.Mesh(chargeRingGeo, chargeRingMat);
  chargeRingMesh.position.set(0, 0, 0.36);
  chargeRingMesh.visible = false;
  bowGroup.add(chargeRingMesh);

  // Fired Magic Arrow Volley
  const firedArrows: {
    group: THREE.Group;
    mat: THREE.MeshBasicMaterial;
    offsetAngle: number;
  }[] = [];
  for (let i = 0; i < 3; i++) {
    const fg = new THREE.Group();
    const fMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: i === 1 ? 0xe0f2fe : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const fShaft = new THREE.Mesh(cylGeo, fMat);
    fShaft.scale.set(0.024, 1.0, 0.024);
    fShaft.rotation.x = Math.PI / 2;
    const fTip = new THREE.Mesh(coneGeo, fMat);
    fTip.scale.set(0.085, 0.21, 0.085);
    fTip.rotation.x = Math.PI / 2;
    fTip.position.z = 0.56;
    fg.add(fShaft, fTip);
    fg.visible = false;
    bowGroup.add(fg);
    firedArrows.push({
      group: fg,
      mat: fMat,
      offsetAngle: (i - 1) * 0.22,
    });
  }

  // Luminous Particles Swirling along the Bow
  const BOW_MOTES = isMobileEco ? 10 : 18;
  const bMotePos = new Float32Array(BOW_MOTES * 3);
  const bMotePhase = new Float32Array(BOW_MOTES);
  for (let i = 0; i < BOW_MOTES; i++) {
    bMotePhase[i] = (i / BOW_MOTES) * Math.PI * 2;
  }
  const bMoteGeo = trackGeo(new THREE.BufferGeometry());
  const bMoteAttr = new THREE.BufferAttribute(bMotePos, 3);
  bMoteGeo.setAttribute('position', bMoteAttr);
  const bMoteMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.08,
      map: pbr.arcaneSparkSprite,
      color: 0x7dd3fc,
      transparent: true,
      alphaTest: 0.03,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const bowMotes = new THREE.Points(bMoteGeo, bMoteMat);
  bowGroup.add(bowMotes);

  // --- 9. PROTECTIVE ARCANE SHIELD DOME (Smooth Aura + Orbital Rings) ---
  const shieldDome = new THREE.Group();
  shieldDome.position.y = 1.02;
  shieldDome.visible = false;
  const domeGeo = trackGeo(new THREE.SphereGeometry(0.96, isMobileEco ? 16 : 24, isMobileEco ? 12 : 18));
  const domeShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  const domeRingGeo = trackGeo(new THREE.TorusGeometry(0.96, 0.015, 8, isMobileEco ? 24 : 36));
  const domeRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const domeRingA = new THREE.Mesh(domeRingGeo, domeRingMat);
  domeRingA.rotation.x = Math.PI * 0.35;
  const domeRingB = new THREE.Mesh(domeRingGeo, domeRingMat);
  domeRingB.rotation.y = Math.PI * 0.42;
  shieldDome.add(new THREE.Mesh(domeGeo, domeShellMat), domeRingA, domeRingB);
  root.add(shieldDome);

  // Reusable scratch vectors for zero-GC dynamic bowstring alignment
  const _topTip = new THREE.Vector3(0, 0.65, -0.17);
  const _botTip = new THREE.Vector3(0, -0.65, -0.17);
  const _nockPt = new THREE.Vector3();
  const _midPt = new THREE.Vector3();
  const _segDir = new THREE.Vector3();
  const _upVec = new THREE.Vector3(0, 1, 0);

  const updateBowstring = (pullAmount: number) => {
    _nockPt.set(0, 0, -0.17 - pullAmount * 0.44);

    _midPt.addVectors(_topTip, _nockPt).multiplyScalar(0.5);
    _segDir.subVectors(_nockPt, _topTip);
    const lenTop = _segDir.length();
    stringTopMesh.position.copy(_midPt);
    stringTopMesh.scale.set(1, lenTop, 1);
    stringTopMesh.quaternion.setFromUnitVectors(_upVec, _segDir.normalize());

    _midPt.addVectors(_botTip, _nockPt).multiplyScalar(0.5);
    _segDir.subVectors(_nockPt, _botTip);
    const lenBot = _segDir.length();
    stringBotMesh.position.copy(_midPt);
    stringBotMesh.scale.set(1, lenBot, 1);
    stringBotMesh.quaternion.setFromUnitVectors(_upVec, _segDir.normalize());
  };

  // --- Initial Ranger Idle Pose & Animation State ---
  leftArm.rotation.set(-0.42, -0.26, -0.36);
  leftForearm.rotation.x = -0.36;
  torsoPivot.rotation.y = 0.12;

  let showcaseAction: HeroShowcaseAction = 'idle';
  let actionElapsed = 0;
  let animSpeedRatio = 0;
  let prevHitFlashTimer = 0;
  let prevHeroHp = -1;
  let heroFlashCountdown = 0;
  let heroRecoilZ = 0;
  let heroRecoilPitch = 0;
  let mountPose: MountPoseState | null = null;

  const rig: LunaraAAAHeroHandle = {
    root,
    bodyPivot,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponPivot,
    cape,
    shieldDome,
    auraRing,
    faceRig,
    hands: { left: leftHandRig, right: rightHandRig },
    hitFlashMeshes,
    specialSpinTimer: 0,
    lastSpecialCooldown: 0,
    deathProgress: 0,
    setShowcaseAction: (action: HeroShowcaseAction) => {
      if (showcaseAction !== action) {
        showcaseAction = action;
        actionElapsed = 0;
      }
      if (action === 'damage') {
        heroFlashCountdown = 0.14;
        heroRecoilZ = -0.26;
        heroRecoilPitch = -0.22;
      }
    },
    setMountPose: (pose: MountPoseState | null) => {
      mountPose = pose;
    },
    update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
      if (dt <= 0) return;
      actionElapsed += dt;
      const targetYaw = Math.PI / 2 - player.facingAngle;

      if (player.specialCooldown > rig.lastSpecialCooldown + 1.5) {
        rig.specialSpinTimer = 0.52;
      }
      rig.lastSpecialCooldown = player.specialCooldown;
      if (rig.specialSpinTimer > 0) {
        rig.specialSpinTimer = Math.max(0, rig.specialSpinTimer - dt);
      }

      const heroHitNow =
        (prevHeroHp > 0 && player.hp < prevHeroHp) ||
        player.hitFlashTimer > prevHitFlashTimer + 0.002;
      if (heroHitNow) {
        heroFlashCountdown = 0.08;
        heroRecoilZ = -0.28;
        heroRecoilPitch = -0.22;
      }
      prevHeroHp = player.hp;
      prevHitFlashTimer = player.hitFlashTimer;
      if (heroFlashCountdown > 0) {
        heroFlashCountdown = Math.max(0, heroFlashCountdown - dt);
      }
      heroRecoilZ = THREE.MathUtils.damp(heroRecoilZ, 0, 14, dt);
      heroRecoilPitch = THREE.MathUtils.damp(heroRecoilPitch, 0, 14, dt);

      if (player.hp <= 0) {
        rig.deathProgress = Math.min(1, rig.deathProgress + dt * 2.2);
        const ease = 1 - Math.pow(1 - rig.deathProgress, 2);
        bodyPivot.rotation.set(-ease * Math.PI * 0.48, ease * 0.25, ease * 0.18);
        bodyPivot.position.set(0, -ease * 0.44, 0);
        torsoPivot.rotation.set(0, 0, 0);
        leftArm.rotation.set(-ease * 0.85, 0, -ease * 0.9);
        rightArm.rotation.set(-ease * 0.7, 0, ease * 0.95);
        leftForearm.rotation.x = -ease * 0.2;
        rightForearm.rotation.x = -ease * 0.2;
        leftLeg.rotation.x = ease * 0.35;
        rightLeg.rotation.x = -ease * 0.25;
        leftLegRig.knee.rotation.x = ease * 0.25;
        rightLegRig.knee.rotation.x = ease * 0.35;
        head.rotation.x = -ease * 0.45;
        auraRing.visible = false;
        contactShadow.visible = false;
        shieldDome.visible = false;
        return;
      }
      rig.deathProgress = 0;
      const mountBlend = mountPose?.active ? THREE.MathUtils.clamp(mountPose.blend, 0, 1) : 0;
      const isMounted = mountBlend > 0.02;
      auraRing.visible = !isMounted;
      contactShadow.visible = !isMounted;
      root.rotation.y = targetYaw;

      const combatSpeed = Math.hypot(player.vx, player.vy);
      const isShowcaseWalk = showcaseAction === 'walk' && combatSpeed < 8;
      const isShowcaseRun = (showcaseAction === 'run' || showcaseAction === 'move') && combatSpeed < 8;
      const refSpeed = Math.max(150, player.moveSpeed);
      const rawSpeedRatio = isShowcaseRun
        ? 1.15
        : isShowcaseWalk
          ? 0.52
          : combatSpeed > 8
            ? THREE.MathUtils.clamp(combatSpeed / refSpeed, 0.15, 1.35)
            : 0;
      animSpeedRatio = THREE.MathUtils.damp(animSpeedRatio, rawSpeedRatio, 13, dt);
      const moveWeight = Math.min(1, animSpeedRatio);
      const idleWeight = 1 - moveWeight;

      const phase = isShowcaseRun
        ? elapsedSec * 11.2
        : isShowcaseWalk
          ? elapsedSec * 6.4
          : player.walkPhase;
      const breath = Math.sin(elapsedSec * 2.45);
      const stride = Math.sin(phase) * (isShowcaseWalk ? 0.52 : 0.82) * animSpeedRatio;

      let targetLeftLegX = stride;
      let targetRightLegX = -stride;
      let targetLeftKneeX = (0.06 + Math.max(0, -Math.sin(phase)) * 0.65) * moveWeight + 0.05 * idleWeight;
      let targetRightKneeX = (0.06 + Math.max(0, Math.sin(phase)) * 0.65) * moveWeight + 0.05 * idleWeight;
      let targetLeftLegZ = -0.04 * idleWeight;
      let targetRightLegZ = 0.04 * idleWeight;

      let targetLeftArmX = -0.42 - stride * 0.42 + breath * 0.04 * idleWeight;
      let targetLeftArmY = -0.26 * idleWeight;
      let targetLeftArmZ = -0.36 * idleWeight;
      let targetLeftForeX = -0.36 * idleWeight - Math.max(0, -stride) * 0.35;

      let targetRightArmX = stride * 0.48 - breath * 0.045 * idleWeight;
      let targetRightArmY = -0.08 * idleWeight;
      let targetRightArmZ = 0.12 * idleWeight;
      let targetRightForeX = -0.24 * idleWeight - Math.max(0, stride) * 0.35;

      let targetTorsoPitch =
        (isShowcaseRun ? 0.22 : 0.1) * animSpeedRatio +
        breath * 0.022 * idleWeight +
        heroRecoilPitch;
      let targetTorsoTwist = Math.sin(phase) * 0.14 * animSpeedRatio + 0.12 * idleWeight;
      let targetTorsoRoll = Math.cos(phase) * 0.045 * animSpeedRatio;
      let targetBodyY =
        Math.abs(Math.sin(phase)) * (isShowcaseRun ? 0.12 : 0.06) * animSpeedRatio +
        (0.012 + breath * 0.018) * idleWeight;

      let bowPull = 0;
      let arrowVisible = true;
      let chargeRingOpacity = 0;
      let chargeRingScale = 0.6;
      let energyBoost = 0;
      let fireProgress = -1;
      let fireVolleyCount = 1;
      let defendShieldActive = false;

      const isShowcaseAttack = showcaseAction === 'attack' && player.swingAnimTimer <= 0;
      if (player.swingAnimTimer > 0 || isShowcaseAttack) {
        const cycleDur = isShowcaseAttack ? 1.35 : 0.22;
        const p = isShowcaseAttack
          ? (actionElapsed % cycleDur) / cycleDur
          : 1 - player.swingAnimTimer / 0.22;

        if (isShowcaseAttack) {
          if (p < 0.55) {
            const draw = Math.sin((p / 0.55) * (Math.PI / 2));
            bowPull = draw * 0.92;
            targetTorsoTwist = 0.52 * draw;
            targetLeftArmX = -1.38;
            targetLeftArmY = -0.45 * draw;
            targetLeftForeX = -0.14;
            targetRightArmX = -1.16 + draw * 0.26;
            targetRightArmY = -0.58 * draw;
            targetRightArmZ = 0.28 * draw;
            targetRightForeX = -0.35 - draw * 0.45;
            chargeRingOpacity = draw * 0.72;
            chargeRingScale = 0.45 + draw * 0.45;
            energyBoost = draw * 0.9;
          } else {
            const rel = (p - 0.55) / 0.45;
            bowPull = Math.max(0, 1 - rel * 6) * 0.3;
            arrowVisible = rel > 0.55;
            targetTorsoTwist = 0.52 * (1 - rel * 0.35);
            targetLeftArmX = -1.38 - Math.max(0, 0.12 - rel * 0.4);
            targetLeftArmY = -0.45;
            targetLeftForeX = -0.14;
            targetRightArmX = -0.95 + rel * 0.32;
            targetRightArmY = -0.25;
            targetRightForeX = -0.52 + rel * 0.25;
            fireProgress = Math.min(1, rel * 1.45);
            fireVolleyCount = 1;
            chargeRingOpacity = Math.max(0, (1 - rel * 2.4) * 0.9);
            chargeRingScale = 0.9 + rel * 0.85;
            energyBoost = Math.max(0, 1 - rel * 1.6);
          }
        } else {
          const draw = Math.sin(p * Math.PI);
          bowPull = draw * 0.85;
          targetLeftArmX = -1.38;
          targetLeftForeX = -0.12;
          targetRightArmX = -1.12 + draw * 0.52;
          targetRightArmY = -0.35 * draw;
          targetRightForeX = -0.42 - draw * 0.32;
          targetTorsoTwist = 0.44 - draw * 0.14;
          targetTorsoPitch += 0.06;
          chargeRingOpacity = draw * 0.6;
          chargeRingScale = 0.6 + draw * 0.4;
          energyBoost = draw * 0.85;
          if (p > 0.5) {
            fireProgress = (p - 0.5) * 2;
            fireVolleyCount = 1;
          }
        }
      } else if (showcaseAction === 'defend') {
        const dPulse = Math.sin(elapsedSec * 3.8);
        defendShieldActive = true;
        targetBodyY = -0.04;
        targetLeftLegX = -0.22;
        targetRightLegX = 0.22;
        targetLeftKneeX = 0.32;
        targetRightKneeX = 0.26;
        targetLeftLegZ = -0.07;
        targetRightLegZ = 0.07;
        targetTorsoPitch = 0.12;
        targetTorsoTwist = 0.42;
        targetLeftArmX = -0.95;
        targetLeftArmY = -0.62;
        targetLeftArmZ = 0.34;
        targetLeftForeX = -0.45;
        targetRightArmX = -0.58;
        targetRightArmY = 0.46;
        targetRightArmZ = -0.18;
        targetRightForeX = -0.52;
        chargeRingOpacity = 0.58 + dPulse * 0.18;
        chargeRingScale = 0.95 + dPulse * 0.06;
        energyBoost = 0.85 + dPulse * 0.2;
      } else if (showcaseAction === 'skill' || rig.specialSpinTimer > 0) {
        const cycleDur = 1.65;
        const p =
          rig.specialSpinTimer > 0
            ? 1 - rig.specialSpinTimer / 0.52
            : (actionElapsed % cycleDur) / cycleDur;

        if (p < 0.58) {
          const ch = Math.pow(p / 0.58, 0.85);
          bowPull = ch * 1.05;
          targetBodyY = 0.08 + Math.sin(ch * Math.PI * 0.5) * 0.14;
          targetTorsoPitch = -0.14 * ch;
          targetTorsoTwist = 0.56 * ch;
          targetLeftArmX = -1.52;
          targetLeftArmY = -0.46 * ch;
          targetLeftForeX = -0.18;
          targetRightArmX = -1.24 + ch * 0.32;
          targetRightArmY = -0.62 * ch;
          targetRightArmZ = 0.34 * ch;
          targetRightForeX = -0.42 - ch * 0.4;
          chargeRingOpacity = 0.35 + ch * 0.65;
          chargeRingScale = 0.65 + ch * 0.8;
          energyBoost = 0.5 + ch * 1.1;
        } else {
          const rel = (p - 0.58) / 0.42;
          bowPull = Math.max(0, 1 - rel * 7) * 0.35;
          arrowVisible = rel > 0.62;
          targetBodyY = 0.22 * (1 - rel);
          targetTorsoPitch = -0.14 * (1 - rel);
          targetTorsoTwist = 0.56 * (1 - rel * 0.4);
          targetLeftArmX = -1.52 - Math.max(0, 0.18 - rel * 0.5);
          targetLeftArmY = -0.46;
          targetLeftForeX = -0.18;
          targetRightArmX = -0.94 + rel * 0.4;
          targetRightForeX = -0.58 + rel * 0.3;
          fireProgress = Math.min(1, rel * 1.45);
          fireVolleyCount = 3;
          chargeRingOpacity = Math.max(0, (1 - rel * 2.0) * 1.0);
          chargeRingScale = 1.4 + rel * 0.9;
          energyBoost = Math.max(0.2, 1.5 - rel * 1.4);
        }
      } else if (showcaseAction === 'victory') {
        const vPulse = Math.sin(elapsedSec * 3.0);
        targetBodyY = 0.03 + vPulse * 0.02;
        targetLeftLegX = -0.12;
        targetRightLegX = 0.12;
        targetLeftKneeX = 0.1;
        targetRightKneeX = 0.12;
        targetLeftLegZ = -0.07;
        targetRightLegZ = 0.07;
        targetTorsoPitch = -0.08;
        targetTorsoTwist = -0.16;
        targetLeftArmX = -2.32 + vPulse * 0.06;
        targetLeftArmY = -0.22;
        targetLeftArmZ = -0.35;
        targetLeftForeX = -0.18;
        targetRightArmX = -0.32;
        targetRightArmY = 0.28;
        targetRightArmZ = 0.42;
        targetRightForeX = -0.45;
        chargeRingOpacity = 0.55 + vPulse * 0.2;
        chargeRingScale = 0.85 + vPulse * 0.1;
        energyBoost = 1.1;
      } else if (showcaseAction === 'damage') {
        const dmgT = actionElapsed % 1.2;
        if (dmgT < 0.08) heroFlashCountdown = 0.08;
        const stagger = dmgT < 0.35 ? Math.sin((dmgT / 0.35) * Math.PI) : 0;
        targetTorsoPitch = -0.3 * stagger;
        targetTorsoTwist = -0.24 * stagger;
        targetTorsoRoll = 0.16 * stagger;
        targetRightArmZ = 0.16 + 0.4 * stagger;
        targetLeftArmZ = -0.14 - 0.35 * stagger;
        targetLeftKneeX = 0.22 * stagger;
        targetRightKneeX = 0.22 * stagger;
      }

      if (mountBlend > 0.005 && mountPose) {
        const mb = mountBlend;
        targetLeftLegX = THREE.MathUtils.lerp(targetLeftLegX, -0.78, mb);
        targetRightLegX = THREE.MathUtils.lerp(targetRightLegX, -0.78, mb);
        targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 1.15, mb);
        targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 1.15, mb);
        targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, -0.52, mb);
        targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, 0.52, mb);
        if (player.swingAnimTimer <= 0 && rig.specialSpinTimer <= 0) {
          targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -0.74, mb);
          targetLeftArmY = THREE.MathUtils.lerp(targetLeftArmY, 0.1, mb);
          targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, -0.16, mb);
          targetLeftForeX = THREE.MathUtils.lerp(targetLeftForeX, -0.52, mb);
        }
        targetBodyY = THREE.MathUtils.lerp(targetBodyY, 0, mb);
        targetTorsoPitch = THREE.MathUtils.lerp(
          targetTorsoPitch,
          0.14 + mountPose.leanPitch + heroRecoilPitch,
          mb
        );
        targetTorsoRoll = THREE.MathUtils.lerp(targetTorsoRoll, mountPose.bankRoll * 0.45, mb);
      }

      const hitSquash = heroFlashCountdown > 0 ? 0.06 : 0;
      const breathScaleY = 1 + breath * 0.016 * idleWeight - hitSquash;
      const breathScaleXZ = 1 - breath * 0.008 * idleWeight + hitSquash * 0.8;
      bodyPivot.scale.set(breathScaleXZ, breathScaleY, breathScaleXZ);

      const jointLambda = player.swingAnimTimer > 0 || isShowcaseAttack || showcaseAction === 'skill' ? 22 : 14;
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, targetLeftLegX, 16, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, targetRightLegX, 16, dt);
      leftLegRig.knee.rotation.x = THREE.MathUtils.damp(leftLegRig.knee.rotation.x, targetLeftKneeX, 16, dt);
      rightLegRig.knee.rotation.x = THREE.MathUtils.damp(rightLegRig.knee.rotation.x, targetRightKneeX, 16, dt);
      leftLeg.rotation.z = THREE.MathUtils.damp(leftLeg.rotation.z, targetLeftLegZ, 14, dt);
      rightLeg.rotation.z = THREE.MathUtils.damp(rightLeg.rotation.z, targetRightLegZ, 14, dt);

      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, jointLambda, dt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, targetLeftArmY, jointLambda, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 14, dt);
      leftForearm.rotation.x = THREE.MathUtils.damp(leftForearm.rotation.x, targetLeftForeX, jointLambda, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, jointLambda, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRightArmY, jointLambda, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, 14, dt);
      rightForearm.rotation.x = THREE.MathUtils.damp(rightForearm.rotation.x, targetRightForeX, jointLambda, dt);

      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, targetBodyY, 16, dt);
      bodyPivot.position.z = heroRecoilZ;
      bodyPivot.rotation.set(0, 0, 0);
      torsoPivot.rotation.x = THREE.MathUtils.damp(torsoPivot.rotation.x, targetTorsoPitch, 16, dt);
      torsoPivot.rotation.y = THREE.MathUtils.damp(torsoPivot.rotation.y, targetTorsoTwist, 16, dt);
      torsoPivot.rotation.z = THREE.MathUtils.damp(torsoPivot.rotation.z, targetTorsoRoll, 15, dt);

      const targetHeadY =
        -torsoPivot.rotation.y * 0.78 +
        (showcaseAction === 'idle' ? Math.sin(elapsedSec * 1.3) * 0.09 : 0);
      const targetHeadX =
        showcaseAction === 'victory'
          ? -0.18
          : -torsoPivot.rotation.x * 0.35 + breath * 0.025 * idleWeight;
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 14, dt);
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, targetHeadX, 14, dt);

      const mountWindExtra = mountPose?.active
        ? mountPose.isBoosting
          ? 0.46
          : mountPose.isMoving
            ? 0.26
            : 0.12
        : 0;
      const windAmp =
        (isShowcaseRun ? 0.54 : 0.24 + animSpeedRatio * 0.26) * moveWeight +
        (showcaseAction === 'victory' || showcaseAction === 'skill' ? 0.22 : 0.09) * idleWeight +
        mountWindExtra * mountBlend;
      const windSpeed =
        mountPose?.active && (mountPose.isMoving || mountPose.isBoosting)
          ? mountPose.isBoosting
            ? 10.4
            : 7.4
          : isShowcaseRun
            ? 8.2
            : moveWeight > 0.2
              ? 5.2
              : 2.5;
      const w1 = Math.sin(elapsedSec * windSpeed);

      capeSeg1.rotation.x = THREE.MathUtils.damp(capeSeg1.rotation.x, 0.14 + windAmp * 0.7 + w1 * 0.06, 10, dt);
      capeSeg1.rotation.z = THREE.MathUtils.damp(capeSeg1.rotation.z, Math.cos(elapsedSec * 1.7) * 0.035, 10, dt);

      const cArr = capePosAttr.array as Float32Array;
      for (let i = 0; i < capePosAttr.count; i++) {
        const v = 1 - capeUvAttr.getY(i);
        const u = capeUvAttr.getX(i) * 2 - 1;
        const idx = i * 3;
        const flutter = Math.sin(elapsedSec * windSpeed - v * 3.8 + u * 0.9) * (0.038 + windAmp * 0.14) * v * v;
        cArr[idx] = capeRestPos[idx] + Math.sin(elapsedSec * (windSpeed * 0.6) - v * 2.4) * 0.022 * v;
        cArr[idx + 1] = capeRestPos[idx + 1];
        cArr[idx + 2] = capeRestPos[idx + 2] + flutter;
      }
      capePosAttr.needsUpdate = true;
      if (!isMobileEco) {
        capeSheetGeo.computeVertexNormals();
      }

      frontTabard.rotation.x = -0.08 + Math.max(0, stride * 0.34) + Math.sin(elapsedSec * 2.3) * 0.028;

      bowGroup.rotation.z = Math.sin(elapsedSec * 1.45) * 0.028 * idleWeight;
      bowGroup.rotation.x = Math.cos(elapsedSec * 1.15) * 0.018 * idleWeight;

      updateBowstring(bowPull);
      nockedArrowGroup.visible = arrowVisible;
      nockedArrowGroup.position.set(0, 0, -0.17 - bowPull * 0.44);

      chargeRingMesh.visible = chargeRingOpacity > 0.02;
      if (chargeRingMesh.visible) {
        chargeRingMat.opacity = chargeRingOpacity;
        chargeRingMesh.scale.setScalar(chargeRingScale);
        chargeRingMesh.rotation.z = elapsedSec * 3.8;
      }

      for (let i = 0; i < firedArrows.length; i++) {
        const fa = firedArrows[i];
        const activeArrow =
          fireProgress >= 0 &&
          fireProgress < 1 &&
          (fireVolleyCount === 3 || i === 1);
        fa.group.visible = activeArrow;
        if (activeArrow) {
          const dist = 0.4 + fireProgress * 2.2;
          fa.group.position.set(Math.sin(fa.offsetAngle) * dist * 0.55, 0, dist);
          fa.group.rotation.y = fa.offsetAngle;
          fa.mat.opacity = (1 - fireProgress) * 0.95;
        }
      }

      const pulse = 0.85 + Math.sin(elapsedSec * 3.2) * 0.16 + energyBoost * 0.3;
      cyanGlowMat.emissiveIntensity =
        computeBloomEmissiveIntensity(cyanGlowCol, 0.72, 0.85, 1.2) * pulse;
      violetGlowMat.emissiveIntensity =
        computeBloomEmissiveIntensity(violetGlowCol, 0.75, 0.88, 1.25) * pulse;
      bowCoreGem.rotation.y = elapsedSec * 2.6;
      bowEnergyMesh.scale.setScalar(1 + Math.sin(elapsedSec * 4.5) * 0.015);
      const gemPulse = 1 + Math.sin(elapsedSec * 2.8) * 0.04;
      chestGem.scale.set(0.056 * gemPulse, 0.09 * gemPulse, 0.048 * gemPulse);

      const mArr = bMoteAttr.array as Float32Array;
      for (let i = 0; i < BOW_MOTES; i++) {
        const idx = i * 3;
        const t = ((elapsedSec * (0.55 + energyBoost * 0.45) + i / BOW_MOTES) % 1);
        const y = -0.64 + t * 1.28;
        const a = bMotePhase[i] + elapsedSec * (2.4 + energyBoost * 1.8);
        const r = 0.065 + Math.sin(t * Math.PI) * (0.08 + energyBoost * 0.06);
        mArr[idx] = Math.cos(a) * r;
        mArr[idx + 1] = y;
        mArr[idx + 2] = 0.1 + Math.sin(a) * r;
      }
      bMoteAttr.needsUpdate = true;

      const shieldOn = defendShieldActive || player.shieldTimer > 0 || player.invulnerableTimer > 0;
      shieldDome.visible = shieldOn;
      if (shieldOn) {
        shieldDome.rotation.y = elapsedSec * 1.9;
        shieldDome.rotation.x = Math.sin(elapsedSec * 2.4) * 0.25;
        shieldDome.scale.setScalar(1 + Math.sin(elapsedSec * 8) * 0.03);
      }
      auraRing.rotation.z = elapsedSec * 0.65;

      // Facial expressions & dynamic bow/arrow finger articulation
      const faceExpr: FacialExpressionState =
        heroFlashCountdown > 0 || showcaseAction === 'damage'
          ? 'damage'
          : player.swingAnimTimer > 0 || isShowcaseAttack || showcaseAction === 'skill' || rig.specialSpinTimer > 0
            ? 'attack'
            : defendShieldActive
              ? 'defend'
              : showcaseAction === 'victory'
                ? 'victory'
                : moveWeight > 0.25
                  ? 'move'
                  : 'idle';
      faceRig.update(faceExpr, elapsedSec, dt, 0.92);
      leftHandRig.setPose(bowPull > 0.1 ? 0.92 : 0.82, 0.04);
      rightHandRig.setPose(
        bowPull > 0.15 ? 0.86 : faceExpr === 'victory' ? 0.25 : 0.48 + breath * 0.05,
        faceExpr === 'victory' ? 0.16 : 0.08
      );

      const flashActive = heroFlashCountdown > 0;
      const flashHex = heroFlashCountdown > 0.04 ? 0xffffff : 0xef4444;
      const flashInt = heroFlashCountdown > 0.04 ? 1.85 : 1.45;
      for (let i = 0; i < hitFlashMeshes.length; i++) {
        const m = hitFlashMeshes[i];
        if (flashActive) {
          m.emissive.setHex(flashHex);
          m.emissiveIntensity = flashInt;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    },
    dispose: () => {
      skinMaps.dispose();
      hairMaps.dispose();
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedGeos.length = 0;
      ownedMats.length = 0;
      hitFlashMeshes.length = 0;
    },
  };

  rig.applyLoadout = attachHeroEquipmentVisuals({
    head,
    torsoPivot,
    leftForearm,
    weaponPivot,
    armorMats: [blueArmorMat],
    trimMats: [silverTrimMat],
    weaponGlowMats: [cyanGlowMat, violetGlowMat],
    baseTrimHex: 0x8c9bb3,
    baseWeaponGlowHex: 0x38bdf8,
    helmStyle: 'ranger_circlet',
    helmScale: 0.95,
    helmOffsetY: 0.045,
    hasNativeShield: true,
    trackGeo,
    trackMat,
    castShadows,
  });

  return rig;
}
