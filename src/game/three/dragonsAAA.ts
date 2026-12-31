import * as THREE from 'three';
import { DRAGON_EGG_MAP } from '../../data/dragons';
import { isDragonSaddleVisible } from '../../data/dragonMount';
import { dragonWingFlap, isAetherion } from '../../data/aetherionPremium';
import { DragonEvolutionStage, DragonId } from '../../types/game';
import { CompanionDragonEntity } from '../engine';
import { computeBloomEmissiveIntensity } from './materials';
import {
  createCavityAoMapFromHeightCanvas,
  createNormalMapFromHeightCanvas,
} from './pbrMaps';

export type DragonShowcaseAction =
  | 'idle'
  | 'fly'
  | 'takeoff'
  | 'land'
  | 'walk'
  | 'attack'
  | 'breath'
  | 'interact'
  | 'sanctuary';

import type { DragonMountCosmeticAppearance } from './models3d';

export interface DistinctDragonRigHandle {
  root: THREE.Group;
  bodyPivot?: THREE.Group;
  saddleAnchor: THREE.Group;
  mouthAnchor: THREE.Group;
  lod?: THREE.LOD;
  triggerFireBreath: (durationSec?: number) => void;
  triggerInteract: () => void;
  setShowcaseAction: (action: DragonShowcaseAction) => void;
  setAlwaysVisible?: (enabled: boolean) => void;
  applyMountCosmetics: (appearance: DragonMountCosmeticAppearance | null) => void;
  update: (companion: CompanionDragonEntity, elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

type DragonArchetypeKey = 'ignar' | 'glacius' | 'noxar' | 'sylvara' | 'aetherion';

interface DragonStyleSpec {
  key: DragonArchetypeKey;
  primaryHex: number;
  secondaryHex: number;
  bellyHex: number;
  hornHex: number;
  glowHex: number;
  membraneBaseHex: number;
  membraneVeinHex: number;
  metalness: number;
  roughness: number;
  wingSpanMult: number;
  neckLengthMult: number;
  hornStyle: 'swept_magma' | 'frost_crystal' | 'void_crescent' | 'verdant_antler' | 'solar_crown';
  tailTipStyle: 'magma_axe' | 'ice_mace' | 'void_scythe' | 'thorn_bloom' | 'solar_spear';
  membraneOpacity: number;
}

const DRAGON_STYLE_SPECS: Record<DragonArchetypeKey, DragonStyleSpec> = {
  ignar: {
    key: 'ignar',
    primaryHex: 0x3b1214,
    secondaryHex: 0xb91c1c,
    bellyHex: 0x7c2d12,
    hornHex: 0x1c1416,
    glowHex: 0xff5a1f,
    membraneBaseHex: 0x7f1d1d,
    membraneVeinHex: 0xfb923c,
    metalness: 0.42,
    roughness: 0.36,
    wingSpanMult: 1.08,
    neckLengthMult: 1.0,
    hornStyle: 'swept_magma',
    tailTipStyle: 'magma_axe',
    membraneOpacity: 0.92,
  },
  glacius: {
    key: 'glacius',
    primaryHex: 0x164e63,
    secondaryHex: 0x38bdf8,
    bellyHex: 0x0e7490,
    hornHex: 0xbae6fd,
    glowHex: 0x7dd3fc,
    membraneBaseHex: 0x0891b2,
    membraneVeinHex: 0xe0f2fe,
    metalness: 0.56,
    roughness: 0.22,
    wingSpanMult: 1.04,
    neckLengthMult: 1.08,
    hornStyle: 'frost_crystal',
    tailTipStyle: 'ice_mace',
    membraneOpacity: 0.84,
  },
  noxar: {
    key: 'noxar',
    primaryHex: 0x181026,
    secondaryHex: 0x6b21a8,
    bellyHex: 0x2e1065,
    hornHex: 0x0f0a19,
    glowHex: 0xc084fc,
    membraneBaseHex: 0x3b0764,
    membraneVeinHex: 0xe879f9,
    metalness: 0.48,
    roughness: 0.32,
    wingSpanMult: 1.14,
    neckLengthMult: 1.05,
    hornStyle: 'void_crescent',
    tailTipStyle: 'void_scythe',
    membraneOpacity: 0.88,
  },
  sylvara: {
    key: 'sylvara',
    primaryHex: 0x14432a,
    secondaryHex: 0x10b981,
    bellyHex: 0x166534,
    hornHex: 0x3f2e1d,
    glowHex: 0x6ee7b7,
    membraneBaseHex: 0x065f46,
    membraneVeinHex: 0xa7f3d0,
    metalness: 0.28,
    roughness: 0.44,
    wingSpanMult: 1.06,
    neckLengthMult: 1.12,
    hornStyle: 'verdant_antler',
    tailTipStyle: 'thorn_bloom',
    membraneOpacity: 0.88,
  },
  aetherion: {
    key: 'aetherion',
    primaryHex: 0xc28a14,
    secondaryHex: 0xfde047,
    bellyHex: 0xfef08a,
    hornHex: 0xfbbf24,
    glowHex: 0xfef08a,
    membraneBaseHex: 0x78350f,
    membraneVeinHex: 0xfef08a,
    metalness: 0.86,
    roughness: 0.19,
    wingSpanMult: 1.18,
    neckLengthMult: 1.1,
    hornStyle: 'solar_crown',
    tailTipStyle: 'solar_spear',
    membraneOpacity: 0.9,
  },
};

function makeRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface DragonPbrMaps {
  scaleColor: THREE.CanvasTexture;
  scaleBump: THREE.CanvasTexture;
  scaleNormal: THREE.CanvasTexture;
  scaleAo: THREE.CanvasTexture;
  scaleRoughness: THREE.CanvasTexture;
  membraneColor: THREE.CanvasTexture;
  membraneEmissive: THREE.CanvasTexture;
  emberSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function createElementalDragonMaps(
  spec: DragonStyleSpec,
  isKaelGuardian: boolean,
  isLunaraGuardian: boolean,
  anisotropy: number,
  isMobileEco: boolean
): DragonPbrMaps {
  const res = isMobileEco ? 256 : 512;
  const maxAniso = Math.min(isMobileEco ? 2 : 6, Math.max(1, anisotropy));
  const rand = makeRand(spec.primaryHex ^ 0x51a9d3);

  const primary = new THREE.Color(
    isKaelGuardian ? 0x220c12 : isLunaraGuardian ? 0x991b1b : spec.primaryHex
  );
  const secondary = new THREE.Color(
    isKaelGuardian ? 0xb91c1c : isLunaraGuardian ? 0xf97316 : spec.secondaryHex
  );
  const glow = new THREE.Color(
    isKaelGuardian ? 0xff4526 : isLunaraGuardian ? 0xff9f1c : spec.glowHex
  );

  // 1. Overlapping Directional Reptilian Scale Color + Bump + Roughness
  const cCan = document.createElement('canvas');
  cCan.width = res;
  cCan.height = res;
  const cCtx = cCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = res;
  bCan.height = res;
  const bCtx = bCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = res;
  rCan.height = res;
  const rCtx = rCan.getContext('2d')!;

  cCtx.fillStyle = `#${primary.getHexString()}`;
  cCtx.fillRect(0, 0, res, res);
  bCtx.fillStyle = '#4a4a4a';
  bCtx.fillRect(0, 0, res, res);
  rCtx.fillStyle = '#707070';
  rCtx.fillRect(0, 0, res, res);

  const cols = isMobileEco ? 10 : 14;
  const rows = isMobileEco ? 12 : 16;
  const cellW = res / cols;
  const cellH = res / rows;

  const tmpC = new THREE.Color();
  for (let row = -1; row <= rows; row++) {
    const offset = (row % 2) * (cellW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const cx = col * cellW + offset;
      const cy = row * cellH;
      const rx = cellW * 0.54;
      const ry = cellH * 0.62;

      tmpC.copy(primary).lerp(secondary, (spec.key === 'aetherion' ? 0.28 : 0.14) + rand() * 0.36);
      const scaleGrad = cCtx.createRadialGradient(
        cx,
        cy - ry * 0.18,
        rx * 0.1,
        cx,
        cy,
        ry
      );
      scaleGrad.addColorStop(0, `#${tmpC.getHexString()}`);
      scaleGrad.addColorStop(0.76, `#${primary.getHexString()}`);
      scaleGrad.addColorStop(1, spec.key === 'aetherion' ? '#2c1904' : '#08060c');

      cCtx.fillStyle = scaleGrad;
      cCtx.beginPath();
      cCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      cCtx.fill();

      // Scale ridge highlight (crisp brushed metallic specular rim for gold scales)
      cCtx.strokeStyle =
        spec.key === 'aetherion'
          ? `rgba(255, 251, 224, ${0.24 + rand() * 0.18})`
          : `rgba(${Math.round(glow.r * 255)}, ${Math.round(
              glow.g * 255
            )}, ${Math.round(glow.b * 255)}, ${0.08 + rand() * 0.12})`;
      cCtx.lineWidth = Math.max(1, res * (spec.key === 'aetherion' ? 0.0045 : 0.003));
      cCtx.beginPath();
      cCtx.ellipse(cx, cy - ry * 0.06, rx * 0.72, ry * 0.62, 0, Math.PI * 1.1, Math.PI * 1.9);
      cCtx.stroke();

      // Bump scale crown
      const bGrad = bCtx.createRadialGradient(cx, cy - ry * 0.14, rx * 0.08, cx, cy, ry);
      bGrad.addColorStop(0, '#ededed');
      bGrad.addColorStop(0.74, '#9a9a9a');
      bGrad.addColorStop(1, '#262626');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();

      // Roughness variation (smoother shiny scale crowns, rougher seams)
      const rGrad = rCtx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, ry);
      rGrad.addColorStop(0, spec.key === 'aetherion' ? '#2e2e2e' : '#444444');
      rGrad.addColorStop(0.8, spec.key === 'aetherion' ? '#4a4a4a' : '#666666');
      rGrad.addColorStop(1, '#a8a8a8');
      rCtx.fillStyle = rGrad;
      rCtx.beginPath();
      rCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // 2. Veined Translucent Dragon Wing Membrane Texture + Luminous Wing-Edge Emissive Mask
  const mCan = document.createElement('canvas');
  mCan.width = res;
  mCan.height = res;
  const mCtx = mCan.getContext('2d')!;

  const meCan = document.createElement('canvas');
  meCan.width = res;
  meCan.height = res;
  const meCtx = meCan.getContext('2d')!;

  const memBase = new THREE.Color(spec.membraneBaseHex);
  const memVein = new THREE.Color(spec.membraneVeinHex);

  const memGrad = mCtx.createLinearGradient(0, 0, res, res);
  memGrad.addColorStop(0, `#${primary.getHexString()}`);
  memGrad.addColorStop(0.42, `#${memBase.getHexString()}`);
  memGrad.addColorStop(0.82, `#${memVein.getHexString()}`);
  memGrad.addColorStop(1, `#${glow.getHexString()}`);
  mCtx.fillStyle = memGrad;
  mCtx.fillRect(0, 0, res, res);

  // Dark inner membrane core with glowing scalloped trailing & outer tip borders
  meCtx.fillStyle = '#181818';
  meCtx.fillRect(0, 0, res, res);
  const edgeGradV = meCtx.createLinearGradient(0, res * 0.45, 0, res);
  edgeGradV.addColorStop(0, 'rgba(255, 255, 255, 0)');
  edgeGradV.addColorStop(0.65, 'rgba(255, 255, 255, 0.34)');
  edgeGradV.addColorStop(1, 'rgba(255, 255, 255, 0.96)');
  meCtx.fillStyle = edgeGradV;
  meCtx.fillRect(0, 0, res, res);
  const edgeGradH = meCtx.createLinearGradient(res * 0.55, 0, res, 0);
  edgeGradH.addColorStop(0, 'rgba(255, 255, 255, 0)');
  edgeGradH.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
  meCtx.fillStyle = edgeGradH;
  meCtx.fillRect(0, 0, res, res);

  // Bright rim highlight along trailing edge on color texture too
  const colorRimGrad = mCtx.createLinearGradient(0, res * 0.7, 0, res);
  colorRimGrad.addColorStop(0, 'rgba(255,255,255,0)');
  colorRimGrad.addColorStop(1, `rgba(${Math.round(glow.r * 255)}, ${Math.round(glow.g * 255)}, ${Math.round(glow.b * 255)}, 0.55)`);
  mCtx.fillStyle = colorRimGrad;
  mCtx.fillRect(0, 0, res, res);

  // Branching biological wing veins (drawn into both diffuse color and emissive mask)
  mCtx.strokeStyle = `rgba(${Math.round(memVein.r * 255)}, ${Math.round(
    memVein.g * 255
  )}, ${Math.round(memVein.b * 255)}, 0.48)`;
  meCtx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  for (let v = 0; v < 14; v++) {
    const lw = Math.max(1, res * (0.004 + (v % 3) * 0.002));
    mCtx.lineWidth = lw;
    meCtx.lineWidth = lw * 1.15;
    const startY = (v / 14) * res;
    const cp1y = startY + (rand() - 0.5) * res * 0.25;
    const cp2y = startY + (rand() - 0.5) * res * 0.35;
    const endY = startY + (rand() - 0.5) * res * 0.22;

    mCtx.beginPath();
    mCtx.moveTo(0, startY);
    mCtx.bezierCurveTo(res * 0.35, cp1y, res * 0.68, cp2y, res, endY);
    mCtx.stroke();

    meCtx.beginPath();
    meCtx.moveTo(0, startY);
    meCtx.bezierCurveTo(res * 0.35, cp1y, res * 0.68, cp2y, res, endY);
    meCtx.stroke();
  }

  // 3. Soft Elemental Breath / Ember Sprite
  const sCan = document.createElement('canvas');
  sCan.width = 128;
  sCan.height = 128;
  const sCtx = sCan.getContext('2d')!;
  sCtx.clearRect(0, 0, 128, 128);
  const sGrad = sCtx.createRadialGradient(64, 64, 2, 64, 64, 52);
  sGrad.addColorStop(0, `rgba(${Math.round(THREE.MathUtils.lerp(glow.r, 1, 0.5) * 255)}, ${Math.round(THREE.MathUtils.lerp(glow.g, 1, 0.5) * 255)}, ${Math.round(THREE.MathUtils.lerp(glow.b, 1, 0.5) * 255)}, 0.95)`);
  sGrad.addColorStop(0.35, `rgba(${Math.round(glow.r * 255)}, ${Math.round(glow.g * 255)}, ${Math.round(glow.b * 255)}, 0.78)`);
  sGrad.addColorStop(0.75, `rgba(${Math.round(glow.r * 255)}, ${Math.round(glow.g * 255)}, ${Math.round(glow.b * 255)}, 0.18)`);
  sGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);

  const scaleColor = new THREE.CanvasTexture(cCan);
  scaleColor.colorSpace = THREE.SRGBColorSpace;
  scaleColor.wrapS = THREE.RepeatWrapping;
  scaleColor.wrapT = THREE.RepeatWrapping;
  scaleColor.repeat.set(2, 2);
  scaleColor.anisotropy = maxAniso;

  const scaleBump = new THREE.CanvasTexture(bCan);
  scaleBump.colorSpace = THREE.NoColorSpace;
  scaleBump.wrapS = THREE.RepeatWrapping;
  scaleBump.wrapT = THREE.RepeatWrapping;
  scaleBump.repeat.set(2, 2);
  scaleBump.anisotropy = maxAniso;

  const scaleNormal = createNormalMapFromHeightCanvas(bCan, 2.2, maxAniso, 2, 2);
  const scaleAo = createCavityAoMapFromHeightCanvas(bCan, 0.52, maxAniso, 2, 2);

  const scaleRoughness = new THREE.CanvasTexture(rCan);
  scaleRoughness.colorSpace = THREE.NoColorSpace;
  scaleRoughness.wrapS = THREE.RepeatWrapping;
  scaleRoughness.wrapT = THREE.RepeatWrapping;
  scaleRoughness.repeat.set(2, 2);
  scaleRoughness.anisotropy = maxAniso;

  const membraneColor = new THREE.CanvasTexture(mCan);
  membraneColor.colorSpace = THREE.SRGBColorSpace;
  membraneColor.anisotropy = maxAniso;

  const membraneEmissive = new THREE.CanvasTexture(meCan);
  membraneEmissive.colorSpace = THREE.NoColorSpace;
  membraneEmissive.anisotropy = maxAniso;

  const emberSprite = new THREE.CanvasTexture(sCan);
  emberSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    scaleColor,
    scaleBump,
    scaleNormal,
    scaleAo,
    scaleRoughness,
    membraneColor,
    membraneEmissive,
    emberSprite,
    dispose: () => {
      scaleColor.dispose();
      scaleBump.dispose();
      scaleNormal.dispose();
      scaleAo.dispose();
      scaleRoughness.dispose();
      membraneColor.dispose();
      membraneEmissive.dispose();
      emberSprite.dispose();
    },
  };
}

/**
 * Creates a contoured 3D curved dragon wing membrane between the shoulder, wrist,
 * and 3 curved splayed phalange wingtips, with scalloped dark-fantasy trailing edges.
 */
function createContouredDragonWingGeo(
  spanX: number,
  chordZ: number,
  archY: number,
  isMobileEco: boolean
): THREE.BufferGeometry {
  const segX = isMobileEco ? 8 : 14;
  const segZ = isMobileEco ? 5 : 8;
  const geo = new THREE.PlaneGeometry(spanX, chordZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(spanX * 0.5, 0, -chordZ * 0.36);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = THREE.MathUtils.clamp(x / spanX, 0, 1); // root -> tip
    const v = THREE.MathUtils.clamp((-z + chordZ * 0.14) / chordZ, 0, 1); // leading -> trailing edge

    // Taper leading & trailing edge sweep with scalloped bat/dragon arches
    const sweepZ =
      u * chordZ * 0.22 -
      v * chordZ * (0.45 + Math.sin(u * Math.PI * 0.9) * 0.42);
    const scallop =
      v > 0.72
        ? Math.pow(Math.abs(Math.sin(u * Math.PI * 3)), 0.7) * 0.14 * chordZ * ((v - 0.72) / 0.28)
        : 0;
    // Aerodynamic camber & billowing arch across wing fingers
    const camberY =
      Math.sin(u * Math.PI) * archY +
      Math.sin(v * Math.PI) * 0.09 * spanX * (0.4 + u * 0.6) -
      Math.abs(Math.sin(u * Math.PI * 3)) * 0.025 * v;

    pos.setXYZ(i, x * (1 + v * 0.08), camberY, sweepZ + scallop);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a realistic sculpted anatomical Dragon Skull upper cranium + tapered snout + brow crests.
 */
function createSculptedDragonSkullGeo(
  isMobileEco: boolean,
  stageTier: 1 | 2 | 3 | 4 | 5 = 2
): THREE.BufferGeometry {
  const segW = isMobileEco ? 14 : 22;
  const segH = isMobileEco ? 12 : 18;
  const geo = new THREE.SphereGeometry(0.18, segW, segH);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const snoutLen = stageTier === 1 ? 1.48 : stageTier === 2 ? 1.78 : stageTier === 3 ? 1.94 : stageTier === 4 ? 2.04 : 2.14;
  const browBonus = stageTier === 1 ? 0.65 : 0.85 + (stageTier - 1) * 0.16;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const isFront = z > 0;
    if (isFront) {
      // Taper and elongate snout forward according to evolution stage
      const snoutT = Math.min(1, z / 0.18);
      z *= snoutLen;
      x *= THREE.MathUtils.lerp(1.0, stageTier === 1 ? 0.54 : 0.42, snoutT * 0.92);
      y *= THREE.MathUtils.lerp(0.92, stageTier === 1 ? 0.62 : 0.52, snoutT);

      // Nasal bridge crest & flared nostrils near snout tip
      if (y > 0 && Math.abs(x) < 0.05) {
        y += Math.sin(snoutT * Math.PI) * 0.022 * browBonus;
      }
      if (snoutT > 0.72 && Math.abs(x) > 0.025 && y > -0.02) {
        x += Math.sign(x) * 0.015;
        y += 0.012;
      }
      // Heavy supraorbital dragon brow ridges above eye sockets
      if (snoutT > 0.12 && snoutT < 0.56 && Math.abs(x) > 0.045) {
        if (y > 0.02) {
          y += 0.026 * browBonus;
          x += Math.sign(x) * 0.014 * browBonus;
        } else if (y > -0.04) {
          // Recessed eye socket hollow
          x *= 0.86;
        }
      }
    } else {
      // Muscular cranium & zygomatic flare at rear jaw hinge
      z *= 1.15;
      x *= stageTier >= 4 ? 1.2 : 1.12;
      y *= stageTier === 1 ? 0.96 : 0.88;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a bilateral vertex-sculpted Dragon Torso with deep keel sternum,
 * muscular pectoral & scapula shoulder sockets, ribcage curvature, narrow waist,
 * pelvic haunches, and dorsal spinal groove.
 */
function createSculptedDragonTorsoGeo(isMobileEco: boolean): THREE.BufferGeometry {
  const segW = isMobileEco ? 14 : 22;
  const segH = isMobileEco ? 12 : 18;
  const geo = new THREE.SphereGeometry(0.36, segW, segH);
  geo.rotateX(Math.PI * 0.5);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const zNorm = THREE.MathUtils.clamp(z / 0.36, -1, 1); // -1 tail base .. +1 chest/neck
    z *= 1.56; // Elongate body ~1.12m long

    // Width profile: narrow hips (-0.65), pinched waist (-0.15), broad muscular chest (+0.45), taper to neck (+1.0)
    let widthScale = 0.78;
    if (zNorm >= 0.05) {
      const t = (zNorm - 0.05) / 0.95;
      widthScale = THREE.MathUtils.lerp(0.68, 1.04, Math.sin(t * Math.PI * 0.68));
      if (t > 0.72) {
        widthScale *= THREE.MathUtils.lerp(1.0, 0.56, (t - 0.72) / 0.28);
      }
    } else {
      const t = (-zNorm + 0.05) / 1.05;
      widthScale = THREE.MathUtils.lerp(0.68, 0.44, Math.pow(t, 1.15));
      // Hip/haunch flare around zNorm ~ -0.55
      widthScale += Math.exp(-Math.pow((zNorm + 0.52) / 0.24, 2)) * 0.22;
    }

    // Height profile: deep keel chest forward, tucked belly in waist
    let heightScale = 0.78;
    if (zNorm > -0.1) {
      const ct = THREE.MathUtils.clamp((zNorm + 0.1) / 1.1, 0, 1);
      heightScale = THREE.MathUtils.lerp(0.68, 1.06, Math.sin(ct * Math.PI * 0.62));
    } else {
      const ht = THREE.MathUtils.clamp((-zNorm - 0.1) / 0.9, 0, 1);
      heightScale = THREE.MathUtils.lerp(0.68, 0.48, ht);
    }

    x *= widthScale;
    y *= heightScale;

    // Prominent avian/draconic keel sternum on lower chest
    if (y < -0.02 && zNorm > 0.05 && zNorm < 0.85) {
      const keel = Math.max(0, 1 - Math.abs(x) / 0.18) * Math.sin(((zNorm - 0.05) / 0.8) * Math.PI);
      y -= keel * 0.085;
    }

    // Subtle ribcage lateral arches
    if (zNorm > -0.15 && zNorm < 0.58 && Math.abs(x) > 0.08) {
      const ribRipple = Math.sin(zNorm * 34) * 0.012 * Math.max(0, 1 - Math.abs(y) / 0.28);
      x += Math.sign(x) * ribRipple;
    }

    // Muscular shoulder/scapula ridge & dorsal spinal furrow
    if (y > 0.04) {
      if (Math.abs(x) < 0.055) {
        y -= 0.016; // Spinal furrow between back muscles
      } else if (zNorm > 0.18 && zNorm < 0.65 && Math.abs(x) > 0.1) {
        y += 0.028; // Scapula muscle mass
      }
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled overlapping chevron ventral scute armor plate (replaces squashed SphereGeometry).
 */
function createVentralScuteGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, 0.06);
  shape.quadraticCurveTo(0, 0.1, 0.18, 0.06);
  shape.lineTo(0.14, -0.07);
  shape.lineTo(0, -0.13);
  shape.lineTo(-0.14, -0.07);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.014,
    bevelThickness: 0.014,
  });
  geo.center();
  geo.rotateX(Math.PI * 0.5);
  // Subtle concave wrap along ribcage
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setY(i, y + (x * x) * 1.15);
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved swept dorsal osteoderm fin / horn plate tailored by dragon element.
 */
function createDorsalOsteodermGeo(key: DragonArchetypeKey): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (key === 'glacius') {
    shape.moveTo(-0.045, 0);
    shape.lineTo(0.03, 0);
    shape.lineTo(0.06, 0.14);
    shape.lineTo(-0.02, 0.24);
    shape.lineTo(-0.065, 0.09);
  } else if (key === 'sylvara') {
    shape.moveTo(-0.055, 0);
    shape.lineTo(0.04, 0);
    shape.quadraticCurveTo(0.05, 0.12, -0.04, 0.22);
    shape.quadraticCurveTo(-0.08, 0.1, -0.055, 0);
  } else {
    shape.moveTo(-0.055, 0);
    shape.lineTo(0.042, 0);
    shape.quadraticCurveTo(0.025, 0.11, -0.055, 0.22);
    shape.quadraticCurveTo(-0.06, 0.1, -0.055, 0);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  geo.center();
  geo.rotateY(Math.PI * 0.5);
  return geo;
}

/**
 * Sculpted digitigrade draconic limb segment (femur / tibia / metatarsus) replacing CapsuleGeometry.
 */
function createDragonLimbSegmentGeo(
  part: 'femur' | 'tibia' | 'metatarsus',
  isMobileEco: boolean
): THREE.BufferGeometry {
  const segsR = isMobileEco ? 9 : 13;
  const segsH = isMobileEco ? 7 : 10;
  const len = part === 'femur' ? 0.3 : part === 'tibia' ? 0.28 : 0.18;
  const geo = new THREE.CylinderGeometry(1, 1, len, segsR, segsH, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const t = THREE.MathUtils.clamp((y + len * 0.5) / len, 0, 1); // 0 bottom .. 1 top
    let radX = 0.06;
    let radZ = 0.06;

    if (part === 'femur') {
      const belly = Math.sin(t * Math.PI);
      radX = THREE.MathUtils.lerp(0.054, 0.095, Math.pow(t, 0.7)) + belly * 0.018;
      radZ = THREE.MathUtils.lerp(0.062, 0.115, Math.pow(t, 0.72)) + belly * 0.024;
      if (z > 0) z *= 1.12; // Quad sweep
    } else if (part === 'tibia') {
      const calf = Math.exp(-Math.pow((t - 0.64) / 0.25, 2));
      radX = THREE.MathUtils.lerp(0.036, 0.062, t) + calf * 0.018;
      radZ = THREE.MathUtils.lerp(0.04, 0.068, t) + calf * 0.022;
      if (z < 0) radZ *= 1.14;
    } else {
      // sinewy metatarsus / ankle
      radX = THREE.MathUtils.lerp(0.042, 0.034, Math.sin(t * Math.PI * 0.8));
      radZ = THREE.MathUtils.lerp(0.048, 0.038, Math.sin(t * Math.PI * 0.8));
    }

    const r = Math.hypot(x, z);
    if (r > 0.0001) {
      x = (x / r) * radX;
      z = (z / r) * radZ;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved tapered raptor talon claw using TubeGeometry with tapered cross-section.
 */
function createCurvedDragonTalonGeo(lengthScale = 1.0): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.008 * lengthScale, 0.055 * lengthScale),
    new THREE.Vector3(0, -0.022 * lengthScale, 0.11 * lengthScale),
    new THREE.Vector3(0, -0.068 * lengthScale, 0.145 * lengthScale),
  ]);
  const tubSegs = 8;
  const radSegs = 6;
  const geo = new THREE.TubeGeometry(curve, tubSegs, 0.019 * lengthScale, radSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubSegs; i++) {
    const u = i / tubSegs;
    curve.getPointAt(u, center);
    const taper = Math.max(0.06, 1.0 - Math.pow(u, 1.25));
    for (let j = 0; j <= radSegs; j++) {
      const idx = i * (radSegs + 1) + j;
      if (idx < pos.count) {
        v.fromBufferAttribute(pos, idx);
        v.sub(center).multiplyScalar(taper).add(center);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tapered curved structural wing spar bone along a CatmullRomCurve3 so wing bones
 * match the contoured aerodynamic camber of the wing membrane.
 */
function createTaperedCurveBoneGeo(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubSegs: number,
  radSegs: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubSegs, 1.0, radSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubSegs; i++) {
    const u = i / tubSegs;
    curve.getPointAt(u, center);
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(u, 0.85));
    for (let j = 0; j <= radSegs; j++) {
      const idx = i * (radSegs + 1) + j;
      if (idx < pos.count) {
        v.fromBufferAttribute(pos, idx);
        v.sub(center).multiplyScalar(radius).add(center);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function buildDistinctDragonAAARig(
  dragonId: DragonId | 'kael_guardian' | 'lunara_guardian',
  anisotropy: number,
  shadowPlaneGeo: THREE.BufferGeometry,
  shadowMat: THREE.Material,
  castShadows: boolean,
  isMobileEco: boolean,
  evolutionStage: DragonEvolutionStage = 'jovem'
): DistinctDragonRigHandle {
  const stageTierMap: Record<DragonEvolutionStage, 1 | 2 | 3 | 4 | 5> = {
    filhote: 1,
    jovem: 2,
    adulto: 3,
    ancestral: 4,
    lendario: 5,
  };
  const tier = stageTierMap[evolutionStage] ?? 2;
  const isFilhote = tier === 1;
  const isAdultoPlus = tier >= 3;
  const isAncestralPlus = tier >= 4;
  const isLendario = tier === 5;

  const isKaelGuardian = dragonId === 'kael_guardian';
  const isLunaraGuardian = dragonId === 'lunara_guardian';
  const archetypeKey: DragonArchetypeKey =
    isKaelGuardian || isLunaraGuardian ? 'ignar' : (dragonId as DragonArchetypeKey) in DRAGON_STYLE_SPECS
      ? (dragonId as DragonArchetypeKey)
      : 'ignar';
  const spec = DRAGON_STYLE_SPECS[archetypeKey];
  const eggDef = DRAGON_EGG_MAP[archetypeKey];

  const maps = createElementalDragonMaps(
    spec,
    isKaelGuardian,
    isLunaraGuardian,
    anisotropy,
    isMobileEco
  );

  const glowCol = new THREE.Color(
    isKaelGuardian ? 0xff4526 : isLunaraGuardian ? 0xff8c1a : eggDef.glowColor
  );
  const imperialGoldCol = new THREE.Color(0xfde047);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.85;
  root.add(bodyPivot);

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

  // PBR Dragon Materials (Normal + Roughness + Cavity AO)
  const scaleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: maps.scaleColor,
      normalMap: maps.scaleNormal,
      normalScale: new THREE.Vector2(0.85 + (tier - 1) * 0.08, 0.85 + (tier - 1) * 0.08),
      aoMap: maps.scaleAo,
      aoMapIntensity: 0.45,
      roughnessMap: maps.scaleRoughness,
      roughness: Math.max(0.16, spec.roughness - (tier - 1) * 0.025),
      metalness: Math.min(0.92, spec.metalness + (tier - 1) * 0.03),
      clearcoat: spec.key === 'glacius' ? 0.55 : spec.key === 'aetherion' ? 0.48 : isLendario ? 0.35 : 0.14,
      clearcoatRoughness: spec.key === 'glacius' ? 0.18 : spec.key === 'aetherion' ? 0.22 : 0.38,
    })
  );

  const bellyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.bellyHex,
      normalMap: maps.scaleNormal,
      normalScale: new THREE.Vector2(0.52, 0.52),
      aoMap: maps.scaleAo,
      aoMapIntensity: 0.35,
      roughness: spec.key === 'aetherion' ? 0.28 : 0.42,
      metalness: (spec.key === 'aetherion' ? 0.58 : 0.28) + (tier - 1) * 0.05,
      emissive: glowCol,
      emissiveIntensity: 0.14 + (tier - 1) * 0.07,
    })
  );

  const hornMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isLendario && spec.key === 'aetherion' ? 0xfde047 : spec.hornHex,
      roughness: spec.key === 'glacius' ? 0.14 : spec.key === 'aetherion' ? 0.2 : 0.3,
      metalness: spec.key === 'glacius' ? 0.2 : spec.key === 'aetherion' ? 0.85 : isLendario ? 0.78 : 0.52,
      emissive: spec.key === 'glacius' || spec.key === 'aetherion' || isLendario ? glowCol : 0x000000,
      emissiveIntensity: spec.key === 'glacius' ? 0.36 : spec.key === 'aetherion' ? 0.22 : isLendario ? 0.24 : 0,
    })
  );

  const membraneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: maps.membraneColor,
      emissive: glowCol,
      emissiveMap: maps.membraneEmissive,
      emissiveIntensity: (spec.key === 'aetherion' ? 0.72 : 0.5) + (tier - 1) * 0.12,
      roughness: spec.key === 'glacius' ? 0.24 : 0.42,
      metalness: spec.key === 'glacius' ? 0.18 : spec.key === 'aetherion' ? 0.28 : 0.08,
      transparent: true,
      opacity: spec.key === 'glacius' ? Math.max(0.76, spec.membraneOpacity) : spec.membraneOpacity,
      side: THREE.DoubleSide,
    })
  );

  const eyeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: glowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(glowCol, 2.0, 2.3, 3.6),
      roughness: 0.1,
      metalness: 0.0,
    })
  );

  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x05050a,
    })
  );

  const breathFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: glowCol,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const shadowCasters: THREE.Mesh[] = [];
  const lod0DetailObjs: THREE.Object3D[] = [];
  const lod1OptionalObjs: THREE.Object3D[] = [];

  const makeMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (castShadows) {
      m.castShadow = true;
      m.receiveShadow = true;
      shadowCasters.push(m);
    }
    return m;
  };

  // --- Ground Shadow & Elemental Aura (named for studio hiding) ---
  const shadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  shadow.name = 'dragonGroundShadow';
  // Geometria já horizontal (rotateX no models3d): girar de novo deixava vertical/invisível.
  shadow.position.y = 0.025;
  shadow.scale.setScalar(1.35 + (tier - 1) * 0.18);
  root.add(shadow);

  const auraGeo = trackGeo(
    new THREE.RingGeometry(0.46, isAetherion(spec.key) ? 0.95 : 0.62, isMobileEco ? 20 : 32)
  );
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: isLendario ? imperialGoldCol : glowCol,
      transparent: true,
      opacity: (isAetherion(spec.key) ? 0.62 : 0.34) + (tier - 1) * 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const groundAura = new THREE.Mesh(auraGeo, auraMat);
  groundAura.name = 'dragonGroundAura';
  groundAura.position.y = 0.035;
  root.add(groundAura);

  // --- Muscular Sculpted Keel Torso, Interlocking Ventral Scutes & Curved Dorsal Osteoderms ---
  const torsoGeo = trackGeo(createSculptedDragonTorsoGeo(isMobileEco));
  const torsoMesh = makeMesh(torsoGeo, scaleMat, 0, 0.04, 0);
  torsoMesh.scale.set(1.04, 1.02, 1.06);
  bodyPivot.add(torsoMesh);

  // Overlapping Beveled Ventral Chest & Belly Scutes
  const bellyPlateGeo = trackGeo(createVentralScuteGeo());
  for (let b = 0; b < 6; b++) {
    const t = b / 5;
    const scuteWidth = 1.08 - Math.pow(t, 1.3) * 0.42;
    const bp = makeMesh(
      bellyPlateGeo,
      bellyMat,
      0,
      -0.24 + Math.sin(t * Math.PI * 0.7) * 0.035 + b * 0.008,
      0.36 - b * 0.145
    );
    bp.scale.set(scuteWidth, 0.86, 0.92);
    bp.rotation.x = 0.22 - t * 0.14;
    bodyPivot.add(bp);
  }

  // Sculpted Curved Dorsal Osteoderm Fins + Adult+/Ancestral+ Pectoral Carapace Armor
  const spineGeo = trackGeo(createDorsalOsteodermGeo(spec.key));
  const spineCount = isLendario ? 9 : isAdultoPlus ? 8 : 6;
  for (let i = 0; i < spineCount; i++) {
    const t = i / (spineCount - 1);
    const sp = makeMesh(
      spineGeo,
      i % 2 === 0 ? hornMat : bellyMat,
      0,
      0.24 + Math.sin(t * Math.PI) * 0.075,
      0.28 - t * 0.74
    );
    const finScale = (1.05 - Math.abs(t - 0.35) * 0.45) * (isFilhote ? 0.72 : isLendario ? 1.32 : isAncestralPlus ? 1.14 : 1.0);
    sp.scale.set(finScale * 0.9, finScale, finScale * 1.15);
    sp.rotation.x = -0.34;
    if (i % 2 === 1) lod0DetailObjs.push(sp);
    bodyPivot.add(sp);
  }
  if (isAdultoPlus) {
    for (const side of [-1, 1] as const) {
      const shoulderPlate = makeMesh(
        bellyPlateGeo,
        isLendario ? hornMat : scaleMat,
        side * 0.25,
        0.1,
        0.26
      );
      shoulderPlate.scale.set(0.95 + (tier - 3) * 0.14, 0.85, 1.05 + (tier - 3) * 0.12);
      shoulderPlate.rotation.set(-0.35, side * 0.42, -side * 0.58);
      bodyPivot.add(shoulderPlate);
      if (isAncestralPlus) {
        const flankSpur = makeMesh(
          spineGeo,
          hornMat,
          side * 0.29,
          0.16,
          0.18
        );
        flankSpur.scale.set(0.75, 0.92, 0.92);
        flankSpur.rotation.set(-0.65, side * 0.25, -side * 0.5);
        lod1OptionalObjs.push(flankSpur);
        bodyPivot.add(flankSpur);
      }
    }
  }

  // --- Multi-Segment S-Curved Articulated Neck & Sculpted Dragon Skull ---
  const neckBase = new THREE.Group();
  neckBase.position.set(0, 0.16, 0.4);
  bodyPivot.add(neckBase);

  const neckSegLen = 0.36 * spec.neckLengthMult;
  const neckLowerGeo = trackGeo(
    createTaperedCurveBoneGeo(
      [
        new THREE.Vector3(0, -0.02, -0.04),
        new THREE.Vector3(0, neckSegLen * 0.48, neckSegLen * 0.16),
        new THREE.Vector3(0, neckSegLen * 0.92, neckSegLen * 0.36),
      ],
      0.165,
      0.132,
      8,
      isMobileEco ? 9 : 13
    )
  );
  const neckLower = makeMesh(neckLowerGeo, scaleMat, 0, 0, 0);
  neckBase.add(neckLower);

  // Lower neck dorsal crest fin
  for (let nc = 0; nc < 2; nc++) {
    const fin = makeMesh(spineGeo, hornMat, 0, 0.14 + nc * 0.14, 0.04 + nc * 0.1);
    fin.scale.setScalar(0.75);
    fin.rotation.x = -0.7;
    neckBase.add(fin);
  }

  const neckMid = new THREE.Group();
  neckMid.position.set(0, neckSegLen * 0.86, neckSegLen * 0.34);
  neckBase.add(neckMid);

  const neckUpperGeo = trackGeo(
    createTaperedCurveBoneGeo(
      [
        new THREE.Vector3(0, -0.02, -0.02),
        new THREE.Vector3(0, neckSegLen * 0.46, neckSegLen * 0.08),
        new THREE.Vector3(0, neckSegLen * 0.86, neckSegLen * 0.2),
      ],
      0.132,
      0.106,
      8,
      isMobileEco ? 9 : 13
    )
  );
  const neckUpper = makeMesh(neckUpperGeo, scaleMat, 0, 0, 0);
  neckMid.add(neckUpper);

  // Cervical Throat Scute Plates along Neck
  for (let c = 0; c < 3; c++) {
    const tp = makeMesh(bellyPlateGeo, bellyMat, 0, 0.06 + c * 0.085, 0.1 + c * 0.045);
    tp.scale.set(0.56 - c * 0.06, 0.65, 0.65);
    tp.rotation.x = 1.25;
    neckMid.add(tp);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, neckSegLen * 0.84, neckSegLen * 0.22);
  neckMid.add(headPivot);

  const skullGeo = trackGeo(createSculptedDragonSkullGeo(isMobileEco, tier));
  const skull = makeMesh(skullGeo, scaleMat, 0, 0.02, 0.14);
  if (isFilhote) {
    skull.scale.set(1.12, 1.12, 0.94);
  } else if (isAncestralPlus) {
    skull.scale.set(1.04, 1.02, 1.08);
  }
  headPivot.add(skull);

  // Articulated Lower Jaw + Fangs + Inner Throat Glow
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.055, 0.06);
  headPivot.add(jawPivot);

  const createSculptedDragonMandibleGeo = (): THREE.BufferGeometry => {
    const geo = new THREE.SphereGeometry(0.145, isMobileEco ? 14 : 18, isMobileEco ? 10 : 12);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const nx = v.x / 0.145;
      const ny = v.y / 0.145;
      const nz = v.z / 0.145;
      v.x *= 0.72;
      v.y *= 0.44;
      v.z *= 1.62;
      if (nz > 0) {
        v.x *= 1 - nz * 0.48;
        v.y *= 1 - nz * 0.32;
        if (ny < -0.15 && Math.abs(nx) < 0.45) {
          v.y -= 0.012;
        }
      } else {
        v.x *= 1.12;
      }
      if (ny > 0.15 && Math.abs(nx) < 0.52 && nz > -0.2) {
        v.y -= 0.016 * (1 - Math.abs(nx) / 0.52);
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const jawGeo = trackGeo(createSculptedDragonMandibleGeo());
  const lowerJaw = makeMesh(jawGeo, bellyMat, 0, -0.018, 0.18);
  jawPivot.add(lowerJaw);

  // Sculpted Dragon Tongue inside Mandible
  const tongueGeo = trackGeo(new THREE.SphereGeometry(0.052, 10, 8));
  tongueGeo.scale(0.86, 0.36, 2.65);
  const dragonTongueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9f2836,
      emissive: glowCol,
      emissiveIntensity: 0.32,
      roughness: 0.34,
      metalness: 0.08,
    })
  );
  const dragonTongue = makeMesh(tongueGeo, dragonTongueMat, 0, 0.008, 0.2);
  dragonTongue.rotation.x = 0.08;
  jawPivot.add(dragonTongue);

  // Curved Dragon Fangs (Upper & Lower Dental Arch — LOD0 close detail)
  const fangGeo = trackGeo(new THREE.ConeGeometry(0.014, 0.058, 8));
  const ivoryFangMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1eee9, roughness: 0.24, metalness: 0.12 })
  );
  for (const side of [-1, 1] as const) {
    const uf1 = makeMesh(fangGeo, ivoryFangMat, side * 0.052, -0.045, 0.35);
    uf1.rotation.x = Math.PI;
    lod0DetailObjs.push(uf1);
    headPivot.add(uf1);

    const uf2 = makeMesh(fangGeo, ivoryFangMat, side * 0.068, -0.045, 0.25);
    uf2.scale.setScalar(0.82);
    uf2.rotation.x = Math.PI;
    lod0DetailObjs.push(uf2);
    headPivot.add(uf2);

    const uf3 = makeMesh(fangGeo, ivoryFangMat, side * 0.076, -0.042, 0.16);
    uf3.scale.setScalar(0.68);
    uf3.rotation.x = Math.PI;
    lod0DetailObjs.push(uf3);
    headPivot.add(uf3);

    const lf1 = makeMesh(fangGeo, ivoryFangMat, side * 0.044, 0.014, 0.31);
    lf1.scale.setScalar(0.76);
    lod0DetailObjs.push(lf1);
    jawPivot.add(lf1);

    const lf2 = makeMesh(fangGeo, ivoryFangMat, side * 0.062, 0.012, 0.21);
    lf2.scale.setScalar(0.62);
    lod0DetailObjs.push(lf2);
    jawPivot.add(lf2);
  }

  // Fiery Inner Throat Glow Mesh (pulses during breath/attack)
  const throatGlow = makeMesh(
    trackGeo(new THREE.SphereGeometry(0.065, 10, 8)),
    eyeGlowMat,
    0,
    -0.018,
    0.18
  );
  lod0DetailObjs.push(throatGlow);
  headPivot.add(throatGlow);

  // Sculpted Slit-Pupil Dragon Eyes
  const dragonEyeGeo = trackGeo(new THREE.SphereGeometry(0.03, 10, 8));
  const slitGeo = trackGeo(new THREE.CapsuleGeometry(0.005, 0.022, 3, 5));
  for (const side of [-1, 1] as const) {
    const eye = makeMesh(dragonEyeGeo, eyeGlowMat, side * 0.102, 0.048, 0.21);
    eye.scale.set(0.65, 0.78, 1.12);
    headPivot.add(eye);

    const slit = makeMesh(slitGeo, pupilMat, side * 0.122, 0.048, 0.218);
    slit.rotation.y = side * 0.2;
    lod0DetailObjs.push(slit);
    headPivot.add(slit);
  }

  // Element-Specific Cranial Horns & Crown Ornamentation
  const hornScale = isFilhote ? 0.65 : 1.0 + (tier - 2) * 0.14;
  for (const side of [-1, 1] as const) {
    if (spec.hornStyle === 'swept_magma') {
      const hGeo = trackGeo(
        createTaperedCurveBoneGeo(
          [
            new THREE.Vector3(side * 0.09, 0.09, 0.06),
            new THREE.Vector3(side * 0.18, 0.2, -0.14),
            new THREE.Vector3(side * 0.24, 0.34, -0.38),
          ],
          0.044 * hornScale,
          0.008 * hornScale,
          12,
          7
        )
      );
      headPivot.add(makeMesh(hGeo, hornMat));
      const subHorn = makeMesh(
        trackGeo(createCurvedDragonTalonGeo(1.1)),
        hornMat,
        side * 0.13,
        0.04,
        -0.02
      );
      subHorn.rotation.set(-0.85, side * 2.6, 0);
      headPivot.add(subHorn);
    } else if (spec.hornStyle === 'frost_crystal') {
      const spire = makeMesh(
        trackGeo(new THREE.OctahedronGeometry(0.062, 0)),
        hornMat,
        side * 0.13,
        0.19,
        -0.14
      );
      spire.scale.set(0.55 * hornScale, 3.2 * hornScale, 0.55 * hornScale);
      spire.rotation.set(-0.72, 0, -side * 0.32);
      headPivot.add(spire);
      const shard = makeMesh(
        trackGeo(new THREE.OctahedronGeometry(0.042, 0)),
        eyeGlowMat,
        side * 0.18,
        0.12,
        -0.06
      );
      shard.scale.set(0.45, 2.2, 0.45);
      shard.rotation.set(-0.55, 0, -side * 0.65);
      headPivot.add(shard);
    } else if (spec.hornStyle === 'void_crescent') {
      const hGeo = trackGeo(
        createTaperedCurveBoneGeo(
          [
            new THREE.Vector3(side * 0.08, 0.08, 0.06),
            new THREE.Vector3(side * 0.24, 0.24, -0.08),
            new THREE.Vector3(side * 0.16, 0.42, -0.26),
          ],
          0.038 * hornScale,
          0.006 * hornScale,
          12,
          7
        )
      );
      headPivot.add(makeMesh(hGeo, hornMat));
    } else if (spec.hornStyle === 'verdant_antler') {
      headPivot.add(
        makeMesh(
          trackGeo(
            createTaperedCurveBoneGeo(
              [
                new THREE.Vector3(side * 0.08, 0.09, 0.05),
                new THREE.Vector3(side * 0.2, 0.25, -0.1),
                new THREE.Vector3(side * 0.28, 0.42, -0.22),
              ],
              0.034 * hornScale,
              0.008 * hornScale,
              10,
              6
            )
          ),
          hornMat
        )
      );
      const tine = makeMesh(
        trackGeo(createCurvedDragonTalonGeo(1.0)),
        eyeGlowMat,
        side * 0.19,
        0.25,
        -0.08
      );
      tine.rotation.set(-0.65, side * 0.4, -side * 0.35);
      headPivot.add(tine);
    } else {
      // solar_crown (Aetherion)
      headPivot.add(
        makeMesh(
          trackGeo(
            createTaperedCurveBoneGeo(
              [
                new THREE.Vector3(side * 0.08, 0.09, 0.08),
                new THREE.Vector3(side * 0.16, 0.28, -0.08),
                new THREE.Vector3(side * 0.12, 0.48, -0.24),
              ],
              0.04 * hornScale,
              0.008 * hornScale,
              12,
              7
            )
          ),
          hornMat
        )
      );
    }
  }

  // Ancestral / Lendário Imperial Brow Crest & Halo
  if (isAncestralPlus) {
    const crestSpire = makeMesh(
      trackGeo(new THREE.OctahedronGeometry(0.048, 0)),
      isLendario ? hornMat : eyeGlowMat,
      0,
      0.16,
      0.06
    );
    crestSpire.scale.set(0.6, 1.8, 1.5);
    crestSpire.rotation.x = -0.35;
    headPivot.add(crestSpire);
  }
  const crownHalo = isLendario || spec.key === 'aetherion'
    ? makeMesh(
        trackGeo(new THREE.TorusGeometry(0.28, 0.018, 6, 22)),
        eyeGlowMat,
        0,
        0.22,
        -0.16
      )
    : null;
  if (crownHalo) {
    crownHalo.rotation.x = 0.45;
    headPivot.add(crownHalo);
  }

  // --- Volumetric Elemental Breath Stream (Cone + Inner Core) ---
  const flameStream = new THREE.Group();
  flameStream.position.set(0, -0.02, 0.36);
  const outerConeGeo = trackGeo(new THREE.ConeGeometry(0.34, 1.9, isMobileEco ? 10 : 14, 1, true));
  outerConeGeo.rotateX(Math.PI * 0.5);
  outerConeGeo.translate(0, 0, 0.95);
  const outerFlame = new THREE.Mesh(outerConeGeo, breathFlameMat);
  const innerConeGeo = trackGeo(new THREE.ConeGeometry(0.16, 1.45, 8));
  innerConeGeo.rotateX(Math.PI * 0.5);
  innerConeGeo.translate(0, 0, 0.72);
  const innerFlame = new THREE.Mesh(innerConeGeo, breathFlameMat);
  flameStream.add(outerFlame, innerFlame);
  flameStream.visible = false;
  headPivot.add(flameStream);

  // --- 4 Digitigrade Articulated Dragon Limbs (Hip -> Knee -> Ankle + 4 Curved Talons + Dewclaw) ---
  const femurGeo = trackGeo(createDragonLimbSegmentGeo('femur', isMobileEco));
  const tibiaGeo = trackGeo(createDragonLimbSegmentGeo('tibia', isMobileEco));
  const metatarsusGeo = trackGeo(createDragonLimbSegmentGeo('metatarsus', isMobileEco));
  const curvedTalonGeo = trackGeo(createCurvedDragonTalonGeo(0.95));
  const ankleSpurGeo = trackGeo(createCurvedDragonTalonGeo(0.62));
  const jointCapGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.052),
        new THREE.Vector2(0.052, -0.02),
        new THREE.Vector2(0.056, 0.015),
        new THREE.Vector2(0.01, 0.048),
      ],
      10
    )
  );

  interface DragonLimbRig {
    hip: THREE.Group;
    knee: THREE.Group;
    ankle: THREE.Group;
  }

  const buildDragonLimb = (
    x: number,
    y: number,
    z: number,
    isFront: boolean
  ): DragonLimbRig => {
    const leg = new THREE.Group();
    leg.position.set(x, y, z);

    const hipBoss = makeMesh(jointCapGeo, scaleMat, 0, 0, 0);
    hipBoss.scale.set(1.22, 1.08, 1.22);
    leg.add(hipBoss);

    const femur = makeMesh(femurGeo, scaleMat, 0, -0.11, isFront ? 0.03 : -0.04);
    femur.rotation.x = isFront ? 0.32 : -0.44;
    leg.add(femur);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.2, isFront ? 0.055 : -0.065);
    const kneeBoss = makeMesh(jointCapGeo, scaleMat, 0, 0, 0);
    kneeBoss.scale.set(0.86, 0.86, 0.92);
    kneePivot.add(kneeBoss);

    const tibia = makeMesh(tibiaGeo, scaleMat, 0, -0.1, isFront ? -0.065 : 0.085);
    tibia.rotation.x = isFront ? -0.45 : 0.52;
    kneePivot.add(tibia);

    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -0.17, isFront ? -0.075 : 0.11);
    const meta = makeMesh(metatarsusGeo, scaleMat, 0, -0.055, isFront ? 0.025 : -0.025);
    meta.rotation.x = isFront ? 0.25 : -0.35;
    anklePivot.add(meta);

    // 4 splayed curved raptor talons
    const toeAngles = [-0.42, -0.14, 0.14, 0.42];
    for (let t = 0; t < toeAngles.length; t++) {
      const ang = toeAngles[t];
      const scaleLen = t === 1 || t === 2 ? 1.05 : 0.85;
      const talon = makeMesh(
        curvedTalonGeo,
        hornMat,
        Math.sin(ang) * 0.048,
        -0.11,
        0.045 + Math.cos(ang) * 0.025
      );
      talon.rotation.y = ang;
      talon.scale.setScalar(scaleLen);
      if (t === 0 || t === 3) lod0DetailObjs.push(talon);
      anklePivot.add(talon);
    }

    // Rear dewclaw / ankle spur
    const dew = makeMesh(ankleSpurGeo, hornMat, 0, -0.085, -0.04);
    dew.rotation.y = Math.PI;
    lod0DetailObjs.push(dew);
    anklePivot.add(dew);

    kneePivot.add(anklePivot);
    leg.add(kneePivot);
    bodyPivot.add(leg);
    return { hip: leg, knee: kneePivot, ankle: anklePivot };
  };

  const legFL = buildDragonLimb(-0.27, -0.06, 0.3, true);
  const legFR = buildDragonLimb(0.27, -0.06, 0.3, true);
  const legBL = buildDragonLimb(-0.25, -0.08, -0.28, false);
  const legBR = buildDragonLimb(0.25, -0.08, -0.28, false);

  // --- 4-Segment Sinuous Sculpted Tail + Lateral Osteoderms + Element-Specific Tail Weapon ---
  const tailSegments: THREE.Group[] = [];
  let tailParent: THREE.Group = bodyPivot;
  const tailWidths = [0.15, 0.115, 0.082, 0.052];
  const tailEnds = [0.114, 0.082, 0.052, 0.026];
  const tailLengths = [0.34, 0.33, 0.31, 0.29];

  for (let i = 0; i < tailWidths.length; i++) {
    const tg = new THREE.Group();
    tg.position.set(0, i === 0 ? 0.02 : 0.008, i === 0 ? -0.46 : -tailLengths[i - 1] * 0.9);
    const tGeo = trackGeo(
      createTaperedCurveBoneGeo(
        [
          new THREE.Vector3(0, 0, 0.02),
          new THREE.Vector3(0, -0.01, -tailLengths[i] * 0.5),
          new THREE.Vector3(0, 0.01, -tailLengths[i]),
        ],
        tailWidths[i],
        tailEnds[i],
        7,
        isMobileEco ? 7 : 10
      )
    );
    tg.add(makeMesh(tGeo, scaleMat, 0, 0, 0));

    // Dorsal osteoderm fin + ventral scute ridge on tail
    if (i < 3) {
      const ridge = makeMesh(spineGeo, hornMat, 0, tailWidths[i] * 0.85, -tailLengths[i] * 0.5);
      ridge.scale.set(0.65, 0.78, 1.0);
      ridge.rotation.x = -0.45;
      tg.add(ridge);

      const underScute = makeMesh(bellyPlateGeo, bellyMat, 0, -tailWidths[i] * 0.72, -tailLengths[i] * 0.45);
      underScute.scale.set(0.38 - i * 0.07, 0.5, 0.75);
      tg.add(underScute);
    }
    tailParent.add(tg);
    tailSegments.push(tg);
    tailParent = tg;
  }

  // Element-Distinct Sculpted Beveled Tail Weapon
  const tailTipGroup = new THREE.Group();
  tailTipGroup.position.set(0, 0, -0.28);
  tailParent.add(tailTipGroup);
  if (spec.tailTipStyle === 'magma_axe' || spec.tailTipStyle === 'void_scythe') {
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0, 0.04);
    axeShape.quadraticCurveTo(0.16, 0.02, 0.21, -0.14);
    axeShape.quadraticCurveTo(0.08, -0.18, 0, -0.32);
    axeShape.quadraticCurveTo(-0.08, -0.18, -0.21, -0.14);
    axeShape.quadraticCurveTo(-0.16, 0.02, 0, 0.04);
    axeShape.closePath();
    const bladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(axeShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.008,
        bevelThickness: 0.008,
      })
    );
    bladeGeo.center();
    bladeGeo.rotateX(Math.PI * 0.5);
    const blade = makeMesh(bladeGeo, hornMat, 0, 0, -0.12);
    tailTipGroup.add(blade);
  } else if (spec.tailTipStyle === 'ice_mace') {
    const maceShape = new THREE.Shape();
    maceShape.moveTo(0, 0.14);
    maceShape.lineTo(0.08, 0.04);
    maceShape.lineTo(0.11, -0.06);
    maceShape.lineTo(0, -0.16);
    maceShape.lineTo(-0.11, -0.06);
    maceShape.lineTo(-0.08, 0.04);
    maceShape.closePath();
    const maceGeo = trackGeo(
      new THREE.ExtrudeGeometry(maceShape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.016,
        bevelThickness: 0.016,
      })
    );
    maceGeo.center();
    maceGeo.rotateX(Math.PI * 0.5);
    tailTipGroup.add(makeMesh(maceGeo, hornMat, 0, 0, -0.09));
  } else if (spec.tailTipStyle === 'thorn_bloom') {
    for (let p = 0; p < 3; p++) {
      const ang = (p / 3) * Math.PI * 2;
      const petal = makeMesh(
        trackGeo(createCurvedDragonTalonGeo(1.15)),
        bellyMat,
        Math.cos(ang) * 0.036,
        Math.sin(ang) * 0.036,
        -0.06
      );
      petal.rotation.set(Math.PI * 0.55, ang, 0);
      tailTipGroup.add(petal);
    }
  } else {
    const spearShape = new THREE.Shape();
    spearShape.moveTo(0, 0.18);
    spearShape.quadraticCurveTo(0.07, 0.02, 0.055, -0.1);
    spearShape.lineTo(0, -0.18);
    spearShape.lineTo(-0.055, -0.1);
    spearShape.quadraticCurveTo(-0.07, 0.02, 0, 0.18);
    spearShape.closePath();
    const spearGeo = trackGeo(
      new THREE.ExtrudeGeometry(spearShape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.01,
        bevelThickness: 0.01,
      })
    );
    spearGeo.center();
    spearGeo.rotateX(Math.PI * 0.5);
    tailTipGroup.add(makeMesh(spearGeo, hornMat, 0, 0, -0.12));
  }

  // --- 2-Stage Articulated Curved-Bone Multi-Phalange Wings ---
  const wingSpanScale = (0.84 + (tier - 1) * 0.14) * spec.wingSpanMult;
  const innerSpan = 0.78 * wingSpanScale;
  const outerSpan = 1.02 * wingSpanScale;
  const innerChord = 0.92 * wingSpanScale;
  const outerChord = 1.06 * wingSpanScale;

  const innerWingMemGeo = trackGeo(
    createContouredDragonWingGeo(innerSpan, innerChord, 0.12, isMobileEco)
  );
  const outerWingMemGeo = trackGeo(
    createContouredDragonWingGeo(outerSpan, outerChord, 0.08, isMobileEco)
  );

  // Curved arched humerus + ulna wing arm bone matching membrane camber
  const armBoneGeo = trackGeo(
    createTaperedCurveBoneGeo(
      [
        new THREE.Vector3(0, 0, 0.02),
        new THREE.Vector3(innerSpan * 0.5, 0.12, 0.05),
        new THREE.Vector3(innerSpan, 0.08, -0.07),
      ],
      0.046,
      0.032,
      8,
      7
    )
  );

  // 4 Arched curved finger phalanges fanning cleanly across outer membrane
  const fingerAngles = [0.06, 0.34, 0.64, 0.94];
  const fingerScales = [1.02, 0.95, 0.82, 0.64];
  const fingerPhalangeGeos = fingerAngles.map((_, idx) => {
    const len = outerSpan * fingerScales[idx];
    return trackGeo(
      createTaperedCurveBoneGeo(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(len * 0.5, 0.085, 0.06),
          new THREE.Vector3(len, -0.015, 0.08),
        ],
        0.028 - idx * 0.003,
        0.008,
        8,
        6
      )
    );
  });

  const thumbClawGeo = trackGeo(createCurvedDragonTalonGeo(1.05));
  const wristJointGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.048),
        new THREE.Vector2(0.052, -0.01),
        new THREE.Vector2(0.046, 0.03),
        new THREE.Vector2(0.01, 0.05),
      ],
      10
    )
  );

  const buildArticulatedWing = (side: -1 | 1): { root: THREE.Group; elbow: THREE.Group } => {
    const wRoot = new THREE.Group();
    wRoot.position.set(side * 0.22, 0.2, 0.14);
    if (side === -1) {
      wRoot.scale.x = -1;
    }

    wRoot.add(makeMesh(armBoneGeo, scaleMat, 0, 0, 0));
    wRoot.add(makeMesh(innerWingMemGeo, membraneMat, 0, 0, 0));

    const elbow = new THREE.Group();
    elbow.position.set(innerSpan, 0.08, -0.07);
    wRoot.add(elbow);

    // Sculpted wrist joint boss + curved wing-thumb spur
    const wristBoss = makeMesh(wristJointGeo, scaleMat, 0, 0, 0);
    wristBoss.scale.set(1.2, 0.95, 1.15);
    elbow.add(wristBoss);

    const claw = makeMesh(thumbClawGeo, hornMat, 0.02, 0.03, 0.05);
    claw.rotation.set(-0.3, 0.2, 0.15);
    elbow.add(claw);

    // 4 curved finger phalanges
    for (let f = 0; f < fingerAngles.length; f++) {
      const spar = makeMesh(fingerPhalangeGeos[f], scaleMat, 0, 0, 0);
      spar.rotation.y = fingerAngles[f];
      elbow.add(spar);
    }

    // Species-exclusive wing ridge ornament
    if (spec.key === 'glacius') {
      const iceBlade = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.065, 0)), hornMat, 0.18, 0.08, 0.02);
      iceBlade.scale.set(2.4, 0.35, 0.55);
      iceBlade.rotation.y = 0.25;
      elbow.add(iceBlade);
    } else if (spec.key === 'aetherion') {
      const pinion = makeMesh(spineGeo, hornMat, 0.22, 0.04, -0.14);
      pinion.scale.set(1.2, 1.35, 0.8);
      pinion.rotation.z = -1.2;
      elbow.add(pinion);
    } else if (spec.key === 'ignar' || spec.key === 'noxar') {
      const spur = makeMesh(thumbClawGeo, eyeGlowMat, innerSpan * 0.52, 0.11, 0.04);
      spur.rotation.set(-0.5, 0.3, -0.3);
      wRoot.add(spur);
    }

    elbow.add(makeMesh(outerWingMemGeo, membraneMat, 0, 0, 0));

    bodyPivot.add(wRoot);
    return { root: wRoot, elbow };
  };

  const leftWing = buildArticulatedWing(-1);
  const rightWing = buildArticulatedWing(1);

  // --- Rising Elemental Wing/Body Embers (Pre-Allocated Float32Array) ---
  const EMBER_COUNT = isMobileEco ? 12 : 24;
  const emberPos = new Float32Array(EMBER_COUNT * 3);
  const emberPhase = new Float32Array(EMBER_COUNT);
  for (let i = 0; i < EMBER_COUNT; i++) {
    emberPhase[i] = (i / EMBER_COUNT) * Math.PI * 2;
  }
  const emberGeo = trackGeo(new THREE.BufferGeometry());
  const emberPosAttr = new THREE.BufferAttribute(emberPos, 3);
  emberGeo.setAttribute('position', emberPosAttr);
  const emberMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.115,
      map: maps.emberSprite,
      color: glowCol,
      transparent: true,
      alphaTest: 0.03,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const embers = new THREE.Points(emberGeo, emberMat);
  bodyPivot.add(embers);

  // --- 3D Sculpted Saddle, Reins, Ornamental Mount Armor & World-Space Rider Anchor ---
  const saddleBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2218,
      roughness: 0.58,
      metalness: 0.24,
    })
  );
  const saddleTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isLendario ? 0xfbbf24 : spec.secondaryHex,
      roughness: 0.28,
      metalness: 0.78,
      emissive: glowCol,
      emissiveIntensity: isLendario ? 0.55 : 0.22,
    })
  );
  const mountArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isLendario ? 0xeab308 : 0x475569,
      roughness: 0.26,
      metalness: 0.86,
      emissive: glowCol,
      emissiveIntensity: isLendario ? 0.45 : 0.16,
    })
  );
  const reinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c341d,
      roughness: 0.52,
      metalness: 0.35,
      emissive: glowCol,
      emissiveIntensity: 0.18,
    })
  );

  // Saddle Assembly mounted securely behind neck/shoulders on bodyPivot
  const saddleGroup = new THREE.Group();
  saddleGroup.position.set(0, 0.25, 0.08);
  // Sela só montado: nasce escondida e o update liga/desliga pela fase.
  saddleGroup.visible = false;
  bodyPivot.add(saddleGroup);

  const seatGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.04),
        new THREE.Vector2(0.19, -0.03),
        new THREE.Vector2(0.175, 0.03),
        new THREE.Vector2(0.12, 0.052),
        new THREE.Vector2(0.01, 0.045),
      ],
      isMobileEco ? 10 : 14
    )
  );
  const seatMesh = makeMesh(seatGeo, saddleBaseMat, 0, 0.02, 0);
  seatMesh.scale.set(1.08, 0.9, 1.38);
  saddleGroup.add(seatMesh);

  // Raised Front Pommel & Rear Cantle Crest (frames the seated rider cleanly)
  const pommelGeo = trackGeo(new THREE.TorusGeometry(0.15, 0.028, 6, 14, Math.PI));
  const pommel = makeMesh(pommelGeo, saddleTrimMat, 0, 0.06, 0.19);
  pommel.rotation.x = -0.3;
  saddleGroup.add(pommel);

  const cantle = makeMesh(pommelGeo, saddleTrimMat, 0, 0.08, -0.2);
  cantle.scale.set(1.12, 1.25, 1.0);
  cantle.rotation.x = 0.38;
  saddleGroup.add(cantle);

  // Contoured Beveled Leather Saddle Skirts & Golden Stirrups
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-0.13, 0.1);
  flapShape.quadraticCurveTo(0, 0.12, 0.13, 0.1);
  flapShape.quadraticCurveTo(0.14, -0.05, 0.09, -0.12);
  flapShape.quadraticCurveTo(0, -0.14, -0.09, -0.12);
  flapShape.quadraticCurveTo(-0.14, -0.05, -0.13, 0.1);
  flapShape.closePath();
  const saddleFlapGeo = trackGeo(
    new THREE.ExtrudeGeometry(flapShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.008,
      bevelThickness: 0.008,
    })
  );
  saddleFlapGeo.center();
  saddleFlapGeo.rotateY(Math.PI * 0.5);

  const trimRailGeo = trackGeo(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.01, -0.13),
        new THREE.Vector3(0.01, 0.022, 0),
        new THREE.Vector3(0, 0.01, 0.13),
      ]),
      10,
      0.014,
      8,
      false
    )
  );
  const stirrupRingGeo = trackGeo(new THREE.TorusGeometry(0.055, 0.012, 8, 14));
  for (const side of [-1, 1] as const) {
    const flap = makeMesh(saddleFlapGeo, saddleBaseMat, side * 0.21, -0.08, 0.02);
    flap.rotation.z = side * 0.26;
    saddleGroup.add(flap);

    const trimRail = makeMesh(
      trimRailGeo,
      saddleTrimMat,
      side * 0.22,
      -0.02,
      0.02
    );
    trimRail.scale.x = side;
    trimRail.rotation.z = side * 0.26;
    saddleGroup.add(trimRail);

    const stirrup = makeMesh(stirrupRingGeo, saddleTrimMat, side * 0.26, -0.24, 0.08);
    stirrup.rotation.y = Math.PI * 0.5;
    saddleGroup.add(stirrup);
  }

  // Twin Swept Reins bridging Saddle Pommel to Dragon Neck
  for (const side of [-1, 1] as const) {
    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.12, 0.09, 0.16),
      new THREE.Vector3(side * 0.14, 0.16, 0.32),
      new THREE.Vector3(side * 0.09, 0.28, 0.5),
    ]);
    const reinGeo = trackGeo(new THREE.TubeGeometry(reinCurve, 8, 0.012, 5, false));
    saddleGroup.add(makeMesh(reinGeo, reinMat));
  }

  // Ornamental Mount Armor (chestplate + shoulder barding; unlocked visually via Ancestral+/Cosmetic)
  const mountArmorGroup = new THREE.Group();
  mountArmorGroup.visible = false;
  bodyPivot.add(mountArmorGroup);

  const breastplate = makeMesh(
    trackGeo(new THREE.TorusGeometry(0.24, 0.038, 7, 16, Math.PI * 1.15)),
    mountArmorMat,
    0,
    0.04,
    0.34
  );
  breastplate.rotation.set(Math.PI * 0.45, 0, -Math.PI * 0.075);
  mountArmorGroup.add(breastplate);

  for (const side of [-1, 1] as const) {
    const flankPlate = makeMesh(
      trackGeo(new THREE.ConeGeometry(0.11, 0.36, 5)),
      mountArmorMat,
      side * 0.26,
      0.1,
      0.16
    );
    flankPlate.rotation.set(-Math.PI * 0.52, 0, side * -0.45);
    mountArmorGroup.add(flankPlate);
  }

  // World-Space Seat Anchor read every frame by DarkoriaScene3D to lock hero rig to saddle
  const saddleAnchor = new THREE.Group();
  saddleAnchor.name = 'dragonSaddleAnchor';
  saddleAnchor.position.set(0, 0.34, 0.06);
  bodyPivot.add(saddleAnchor);

  // Âncora da boca: o sopro nasce aqui (cabeça), nunca no centro do corpo.
  const mouthAnchor = new THREE.Group();
  mouthAnchor.name = 'dragonMouthAnchor';
  mouthAnchor.position.set(0, -0.02, 0.42);
  headPivot.add(mouthAnchor);

  const tierScale =
    tier === 1 ? 0.56 : tier === 2 ? 0.78 : tier === 3 ? 1.45 : tier === 4 ? 1.72 : 2.0;
  const baseShadowScale = 1.28 + (tier - 1) * 0.22;

  // Real 3-Tier THREE.LOD (LOD0 full detail 0m, LOD1 mid simplified 16m, LOD2 far silhouette + no shadow 32m)
  const dragonLod = new THREE.LOD();
  const lod0Group = new THREE.Group();
  const lod1Group = new THREE.Group();
  const lod2Group = new THREE.Group();
  const farProxyBody = new THREE.Mesh(torsoGeo, scaleMat);
  farProxyBody.position.set(0, 0.9, 0);
  farProxyBody.scale.set(1.12, 1.08, 1.25);
  const farProxyWings = new THREE.Mesh(innerWingMemGeo, membraneMat);
  farProxyWings.position.set(-innerSpan * 0.5, 1.05, 0.05);
  farProxyWings.scale.set(1.4, 1, 1);
  lod2Group.add(farProxyBody, farProxyWings);
  dragonLod.addLevel(lod0Group, 0);
  dragonLod.addLevel(lod1Group, 16);
  dragonLod.addLevel(lod2Group, 32);
  root.add(dragonLod);

  let fireBreathTimer = 0;
  let interactTimer = 0;
  let showcaseAction: DragonShowcaseAction = 'idle';
  let showcaseTimer = 0;
  let mountWalkPhase = 0;
  let currentCosmeticArmor = false;
  let hasActiveMountAppearance = false;
  let alwaysVisible = false;
  let prevLodTier = -1;

  const applyDragonLodState = () => {
    const lodLevel = dragonLod.getCurrentLevel();
    if (lodLevel === prevLodTier) return;
    prevLodTier = lodLevel;
    const near = alwaysVisible || lodLevel === 0;
    const midOrNear = alwaysVisible || lodLevel < 2;
    bodyPivot.visible = midOrNear;
    farProxyBody.visible = !alwaysVisible;
    farProxyWings.visible = !alwaysVisible;
    embers.visible = near;
    for (let i = 0; i < lod0DetailObjs.length; i++) {
      lod0DetailObjs[i].visible = near;
    }
    for (let i = 0; i < lod1OptionalObjs.length; i++) {
      lod1OptionalObjs[i].visible = midOrNear;
    }
    for (let i = 0; i < shadowCasters.length; i++) {
      shadowCasters[i].castShadow = castShadows && (near || (midOrNear && isLendario));
    }
  };

  const rig: DistinctDragonRigHandle = {
    root,
    bodyPivot,
    saddleAnchor,
    mouthAnchor,
    lod: dragonLod,
    triggerFireBreath: (durationSec = 1.65) => {
      fireBreathTimer = Math.max(fireBreathTimer, durationSec);
    },
    triggerInteract: () => {
      interactTimer = 1.4;
    },
    setShowcaseAction: (action: DragonShowcaseAction) => {
      showcaseAction = action;
      showcaseTimer = 0;
      if (action === 'breath') {
        fireBreathTimer = 1.65;
      } else if (action === 'interact') {
        interactTimer = 1.4;
      }
    },
    setAlwaysVisible: (enabled: boolean) => {
      alwaysVisible = enabled;
      prevLodTier = -1;
      applyDragonLodState();
    },
    applyMountCosmetics: (appearance: DragonMountCosmeticAppearance | null) => {
      const saddleId = appearance?.saddleId ?? null;
      const armorId = appearance?.armorId ?? null;
      const flightVfxId = appearance?.flightVfxId ?? null;

      if (saddleId === 'mount_saddle_imperio_forja') {
        saddleBaseMat.color.setHex(0x451212);
        saddleTrimMat.color.setHex(0xf59e0b);
        saddleTrimMat.emissive.setHex(0xf97316);
        saddleTrimMat.emissiveIntensity = 0.52;
      } else if (saddleId === 'mount_saddle_cristal_boreal') {
        saddleBaseMat.color.setHex(0x0f2942);
        saddleTrimMat.color.setHex(0x7dd3fc);
        saddleTrimMat.emissive.setHex(0x38bdf8);
        saddleTrimMat.emissiveIntensity = 0.62;
      } else {
        saddleBaseMat.color.setHex(0x3b2218);
        saddleTrimMat.color.setHex(isLendario ? 0xfbbf24 : spec.secondaryHex);
        saddleTrimMat.emissive.copy(glowCol);
        saddleTrimMat.emissiveIntensity = isLendario ? 0.55 : 0.22;
      }

      if (armorId === 'mount_armor_bastilha_aco') {
        currentCosmeticArmor = true;
        mountArmorMat.color.setHex(0xcbd5e1);
        mountArmorMat.emissive.setHex(0xfbbf24);
        mountArmorMat.emissiveIntensity = 0.36;
      } else {
        currentCosmeticArmor = false;
        mountArmorMat.color.setHex(isLendario ? 0xeab308 : 0x475569);
        mountArmorMat.emissive.copy(glowCol);
        mountArmorMat.emissiveIntensity = isLendario ? 0.45 : 0.16;
      }

      if (flightVfxId === 'mount_flight_rastro_astral') {
        emberMat.color.setHex(0xe879f9);
      } else {
        emberMat.color.copy(glowCol);
      }

      hasActiveMountAppearance = Boolean(saddleId || armorId);
      mountArmorGroup.visible = currentCosmeticArmor || isAncestralPlus;
    },
    update: (companion: CompanionDragonEntity, elapsedSec: number, dt: number) => {
      const safeDt = Math.min(0.05, Math.max(0.001, Number.isFinite(dt) ? dt : 0.016));
      const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
      const safeVx = Number.isFinite(companion.vx) ? companion.vx : 0;
      const safeVy = Number.isFinite(companion.vy) ? companion.vy : 0;
      const safeFacing = Number.isFinite(companion.facingAngle) ? companion.facingAngle : Math.PI / 2;
      const safeWingPhase = Number.isFinite(companion.wingPhase) ? companion.wingPhase : 0;
      const safeAttackTimer = Number.isFinite(companion.attackAnimTimer) ? companion.attackAnimTimer : 0;
      const safeSkillTimer = Number.isFinite(companion.skillAnimTimer) ? companion.skillAnimTimer : 0;
      const mountPhase = companion.mountPhase ?? 'dismounted';
      const mountAlt = Number.isFinite(companion.mountAltitude) ? (companion.mountAltitude as number) : 0;
      const mountBank = Number.isFinite(companion.mountBankAngle) ? (companion.mountBankAngle as number) : 0;
      const mountPitch = Number.isFinite(companion.mountPitchAngle) ? (companion.mountPitchAngle as number) : 0;
      const mountJumpZ = Number.isFinite(companion.mountJumpZ) ? (companion.mountJumpZ as number) : 0;
      const isBoosting = Boolean(companion.mountBoost);
      const isMountedState = mountPhase !== 'dismounted';

      showcaseTimer += safeDt;

      if (fireBreathTimer > 0) {
        fireBreathTimer = Math.max(0, fireBreathTimer - safeDt);
      }
      if (interactTimer > 0) {
        interactTimer = Math.max(0, interactTimer - safeDt);
      }

      const speed = Math.hypot(safeVx, safeVy);
      if (isMountedState && (mountPhase === 'mounted_ground' || mountPhase === 'mounting' || mountPhase === 'dismounting')) {
        mountWalkPhase += safeDt * (speed > 20 ? THREE.MathUtils.clamp(speed / 44, 5.5, 13.5) : 0);
      }

      const isSkill = safeSkillTimer > 0 || fireBreathTimer > 0 || showcaseAction === 'breath';
      const isAtk = safeAttackTimer > 0 || showcaseAction === 'attack';
      const isWalk = showcaseAction === 'walk' || (mountPhase === 'mounted_ground' && speed > 18);
      const isMountedIdleGround = mountPhase === 'mounted_ground' && speed <= 18;
      const isTakeoff = showcaseAction === 'takeoff' || mountPhase === 'taking_off';
      const isGlide = mountPhase === 'gliding';
      const isFly = mountPhase === 'flying';
      const isLand = showcaseAction === 'land' || mountPhase === 'landing';
      const isMountTransition = mountPhase === 'mounting' || mountPhase === 'dismounting';
      const isInteracting = interactTimer > 0 || showcaseAction === 'interact';
      const isSanctuary = showcaseAction === 'sanctuary';

      // Cosmético de sela equipado não força sela visível desmontado:
      // sela só com o caçador montado (coração da Temporada 2).
      void hasActiveMountAppearance;
      saddleGroup.visible = isAdultoPlus && isDragonSaddleVisible(mountPhase);
      mountArmorGroup.visible = (currentCosmeticArmor || isAncestralPlus) && (isMountedState || isAdultoPlus);

      root.rotation.y = Math.PI / 2 - safeFacing;
      root.scale.setScalar(tierScale);

      // Sombra no chão também no voo autônomo desmontado: altitude efetiva
      // é a maior entre montado e autônomo, sombra fica ancorada no solo.
      const autonomousAlt =
        mountPhase === 'dismounted' || mountPhase === 'mounting'
          ? Math.max(0, Number.isFinite(companion.autonomousAltitude) ? (companion.autonomousAltitude as number) : 0)
          : 0;
      const effectiveAlt = Math.max(mountAlt, autonomousAlt);
      const altWorldOffset = effectiveAlt * 0.045;
      const altNorm = Math.min(1, effectiveAlt / 220);
      shadow.position.y = (0.025 - altWorldOffset) / Math.max(0.4, tierScale);
      shadow.scale.setScalar(baseShadowScale * (1.0 - altNorm * 0.42));
      groundAura.position.y = (0.035 - altWorldOffset) / Math.max(0.4, tierScale);
      groundAura.visible = altNorm < 0.75;

      // Altitude & Pitch/Bank Kinematics per Mount State
      const wingCycle = safeWingPhase || safeElapsed * 5.2;
      let hoverY = 0.88 + Math.sin(safeElapsed * 2.6) * 0.14;
      let pitch = 0.08 + Math.min(0.24, speed / 950);
      const autonomousBank =
        autonomousAlt > 4 && Number.isFinite(companion.autonomousBankAngle)
          ? (companion.autonomousBankAngle as number)
          : 0;
      let roll = isMountedState ? mountBank : autonomousBank;

      if (isSanctuary) {
        // Rearing cathedral canopy stance towering behind the hero
        hoverY = 0.96 + Math.sin(safeElapsed * 1.45) * 0.038;
        pitch = -0.46 + Math.sin(safeElapsed * 1.45) * 0.022;
      } else if (isMountTransition) {
        hoverY = 0.46 + Math.sin(safeElapsed * 3.0) * 0.02;
        pitch = 0.02;
      } else if (isMountedIdleGround) {
        hoverY = 0.48 + Math.sin(safeElapsed * 2.2) * 0.025 + mountJumpZ * 0.045;
        pitch = 0.03;
      } else if (isWalk) {
        hoverY = 0.48 + Math.abs(Math.sin(mountPhase === 'mounted_ground' ? mountWalkPhase : safeElapsed * 7.2)) * 0.065 + mountJumpZ * 0.045;
        pitch = isBoosting ? 0.12 : 0.05;
      } else if (isTakeoff) {
        const t = showcaseAction === 'takeoff' ? Math.min(1, showcaseTimer / 0.8) : 0.65;
        hoverY = THREE.MathUtils.lerp(0.5, 1.05, t);
        pitch = -0.32;
      } else if (isLand) {
        hoverY = 0.62 + Math.sin(safeElapsed * 6.0) * 0.04;
        pitch = 0.24;
      } else if (isGlide) {
        hoverY = 0.86 + Math.sin(safeElapsed * 2.1) * 0.08;
        pitch = 0.06 + mountPitch;
      } else if (isFly) {
        hoverY = 0.88 + Math.sin(safeElapsed * (isBoosting ? 7.2 : 5.0)) * 0.12;
        pitch = (isBoosting ? 0.22 : 0.12) + mountPitch;
      } else if (autonomousAlt > 4) {
        // Voo autônomo próprio: sobe/desce com a batida, focinho no rumo.
        hoverY = 0.92 + Math.sin(safeElapsed * 5.4) * 0.13;
        pitch = 0.14 + Math.min(0.16, speed / 1400);
      } else if (isInteracting) {
        const p = 1 - interactTimer / 1.4;
        hoverY = 0.92 + Math.sin(p * Math.PI * 2) * 0.16;
        pitch = -0.18 * Math.sin(p * Math.PI);
      }

      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, hoverY, 11, safeDt);
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, pitch, 10, safeDt);
      bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, roll, 10, safeDt);

      // 2-Stage Articulated Wing Flap, Glide Spread & Ground-Fold Kinematics
      // Batida de asa de verdade, visível de cima, em todo estado.
      // Aetherion bate mais amplo e mais rápido (premium).
      const flapState = isSanctuary
        ? 'sanctuary'
        : isSkill || isTakeoff || isAtk || isLand
          ? 'skill'
          : isGlide
            ? 'glide'
            : isWalk || isMountedIdleGround || isMountTransition
              ? 'ground'
              : isFly || autonomousAlt > 4
                ? 'fly'
                : 'idle';
      const flap = dragonWingFlap(spec.key, flapState);
      const flapSpeed = flap.speed;
      const flapAmp = flap.amplitude;
      const flapSin = Math.sin(safeElapsed * flapSpeed + wingCycle * 0.2);
      const outerLag = Math.sin(safeElapsed * flapSpeed + wingCycle * 0.2 - 0.65);

      const wingRestRoll = isSanctuary
        ? 0.52
        : isWalk || isMountedIdleGround || isMountTransition
          ? 0.5
          : isGlide
            ? 0.04
            : isLand
              ? 0.28
              : 0.05;
      const wingSweepYaw = isSanctuary
        ? 0.34
        : isWalk || isMountedIdleGround || isMountTransition
          ? 0.64
          : isGlide
            ? 0.12
            : isLand
              ? 0.34
              : 0.22;
      const elbowFoldRoll = isSanctuary
        ? -0.68
        : isWalk || isMountedIdleGround || isMountTransition
          ? 0.84
          : isGlide
            ? 0.06
            : isLand
              ? 0.36
              : 0.18;

      leftWing.root.rotation.z = THREE.MathUtils.damp(
        leftWing.root.rotation.z,
        -(wingRestRoll + flapSin * flapAmp),
        14,
        safeDt
      );
      leftWing.root.rotation.y = THREE.MathUtils.damp(
        leftWing.root.rotation.y,
        -wingSweepYaw + flapSin * 0.12,
        14,
        safeDt
      );
      leftWing.elbow.rotation.z = THREE.MathUtils.damp(
        leftWing.elbow.rotation.z,
        isSanctuary
          ? elbowFoldRoll + outerLag * (flapAmp * 0.45)
          : -(elbowFoldRoll + outerLag * (flapAmp * 0.62)),
        14,
        safeDt
      );

      rightWing.root.rotation.z = THREE.MathUtils.damp(
        rightWing.root.rotation.z,
        wingRestRoll + flapSin * flapAmp,
        14,
        safeDt
      );
      rightWing.root.rotation.y = THREE.MathUtils.damp(
        rightWing.root.rotation.y,
        wingSweepYaw - flapSin * 0.12,
        14,
        safeDt
      );
      rightWing.elbow.rotation.z = THREE.MathUtils.damp(
        rightWing.elbow.rotation.z,
        elbowFoldRoll + outerLag * (flapAmp * (isSanctuary ? 0.45 : 0.62)),
        14,
        safeDt
      );

      // Muscular Neck & Head Tracking / Bite / Breath Roar
      const breathPower = isSkill ? 1.0 : isAtk ? 0.55 : 0.0;
      const neckPitch = isSanctuary
        ? isSkill
          ? 0.12
          : 0.46 + Math.sin(elapsedSec * 1.45) * 0.03
        : isSkill
          ? -0.24
          : isTakeoff
            ? -0.16
            : isInteracting
              ? -0.2 + Math.sin(elapsedSec * 7) * 0.12
              : Math.sin(elapsedSec * 2.2) * 0.05;
      const neckYaw = isSanctuary
        ? -0.14 + Math.sin(elapsedSec * 0.65) * 0.08
        : isInteracting
          ? Math.sin(elapsedSec * 4.2) * 0.34
          : THREE.MathUtils.clamp(-mountBank * 0.65 + Math.sin(elapsedSec * 1.4) * 0.08, -0.45, 0.45);

      neckBase.rotation.x = THREE.MathUtils.damp(neckBase.rotation.x, neckPitch * 0.6, 12, safeDt);
      neckBase.rotation.y = THREE.MathUtils.damp(neckBase.rotation.y, neckYaw * 0.5, 10, safeDt);
      neckMid.rotation.x = THREE.MathUtils.damp(neckMid.rotation.x, neckPitch * 0.4, 12, safeDt);
      headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, neckYaw * 0.6, 12, safeDt);
      headPivot.rotation.x = THREE.MathUtils.damp(
        headPivot.rotation.x,
        isSanctuary
          ? isSkill
            ? -0.04
            : 0.24 + Math.sin(elapsedSec * 1.9) * 0.03
          : isSkill
            ? -0.22
            : isAtk
              ? 0.18 * Math.sin(elapsedSec * 14)
              : 0.06,
        14,
        safeDt
      );

      // Articulated Jaw Opening & Elemental Breath Cone
      const jawOpen = isSkill
        ? 0.58
        : isAtk
          ? 0.42
          : isInteracting
            ? 0.36
            : isSanctuary
              ? 0.32 + Math.sin(elapsedSec * 2.1) * 0.05
              : 0.06 + Math.sin(elapsedSec * 2.6) * 0.04;
      jawPivot.rotation.x = THREE.MathUtils.damp(jawPivot.rotation.x, jawOpen, 18, safeDt);

      flameStream.visible = isSkill || breathPower > 0.7;
      if (flameStream.visible) {
        breathFlameMat.opacity = 0.65 + Math.sin(elapsedSec * 26) * 0.2;
        const fPulse = 0.92 + Math.sin(elapsedSec * 22) * 0.16;
        const premiumBreath = isAetherion(spec.key) ? 1.7 : 1.0;
        flameStream.scale.set(
          fPulse * premiumBreath,
          fPulse * premiumBreath,
          (1.0 + Math.sin(elapsedSec * 18) * 0.12) * premiumBreath
        );
      }

      // Sync 3-tier LOD visibility & shadow casting
      applyDragonLodState();
      if (alwaysVisible) {
        bodyPivot.visible = true;
        farProxyBody.visible = false;
        farProxyWings.visible = false;
      }

      // Subtle muscular ribcage breathing cycle
      const ribBreath = Math.sin(safeElapsed * 2.4);
      torsoMesh.scale.set(
        1.04 + ribBreath * 0.016,
        1.02 + ribBreath * 0.026,
        1.06
      );

      // 4-Limb Quadruped Stride (Hip + Knee + Ankle), Brace (Landing), or Flight Tuck
      let targetFL = 0.38;
      let targetFR = 0.38;
      let targetBL = 0.52;
      let targetBR = 0.52;
      let targetKneeF = 0.14;
      let targetKneeB = -0.18;
      let targetAnkleF = -0.08;
      let targetAnkleB = 0.14;

      if (isSanctuary) {
        targetFL = -0.26;
        targetFR = -0.26;
        targetBL = 0.48;
        targetBR = 0.48;
        targetKneeF = -0.42;
        targetKneeB = -0.24;
        targetAnkleF = 0.28;
        targetAnkleB = 0.16;
      } else if (isMountedIdleGround || isMountTransition) {
        targetFL = -0.05;
        targetFR = -0.05;
        targetBL = 0.06;
        targetBR = 0.06;
        targetKneeF = 0.06;
        targetKneeB = -0.08;
      } else if (isWalk) {
        const wPh = mountPhase === 'mounted_ground' ? mountWalkPhase : elapsedSec * 7.2;
        const wSwing = Math.sin(wPh) * (isBoosting ? 0.64 : 0.48);
        targetFL = wSwing;
        targetFR = -wSwing;
        targetBL = -wSwing * 0.95;
        targetBR = wSwing * 0.95;
        targetKneeF = Math.max(0, wSwing) * 0.55;
        targetKneeB = -Math.max(0, -wSwing) * 0.5;
        targetAnkleF = -Math.sin(wPh) * 0.22;
        targetAnkleB = Math.sin(wPh) * 0.22;
      } else if (isLand) {
        targetFL = -0.46;
        targetFR = -0.46;
        targetBL = -0.28;
        targetBR = -0.28;
        targetKneeF = -0.48;
        targetKneeB = 0.36;
        targetAnkleF = 0.32;
        targetAnkleB = -0.24;
      } else if (isFly || isGlide || isTakeoff) {
        targetFL = 0.54;
        targetFR = 0.54;
        targetBL = 0.72;
        targetBR = 0.72;
        targetKneeF = 0.52;
        targetKneeB = -0.46;
        targetAnkleF = -0.35;
        targetAnkleB = 0.34;
      }

      legFL.hip.rotation.x = THREE.MathUtils.damp(legFL.hip.rotation.x, targetFL, 14, safeDt);
      legFR.hip.rotation.x = THREE.MathUtils.damp(legFR.hip.rotation.x, targetFR, 14, safeDt);
      legBL.hip.rotation.x = THREE.MathUtils.damp(legBL.hip.rotation.x, targetBL, 14, safeDt);
      legBR.hip.rotation.x = THREE.MathUtils.damp(legBR.hip.rotation.x, targetBR, 14, safeDt);

      const walkKneeOsc = isWalk ? Math.cos(mountPhase === 'mounted_ground' ? mountWalkPhase : elapsedSec * 7.2) * 0.32 : 0;
      legFL.knee.rotation.x = THREE.MathUtils.damp(legFL.knee.rotation.x, targetKneeF + walkKneeOsc, 14, safeDt);
      legFR.knee.rotation.x = THREE.MathUtils.damp(legFR.knee.rotation.x, targetKneeF - walkKneeOsc, 14, safeDt);
      legBL.knee.rotation.x = THREE.MathUtils.damp(legBL.knee.rotation.x, targetKneeB - walkKneeOsc, 14, safeDt);
      legBR.knee.rotation.x = THREE.MathUtils.damp(legBR.knee.rotation.x, targetKneeB + walkKneeOsc, 14, safeDt);

      legFL.ankle.rotation.x = THREE.MathUtils.damp(legFL.ankle.rotation.x, targetAnkleF, 14, safeDt);
      legFR.ankle.rotation.x = THREE.MathUtils.damp(legFR.ankle.rotation.x, -targetAnkleF, 14, safeDt);
      legBL.ankle.rotation.x = THREE.MathUtils.damp(legBL.ankle.rotation.x, targetAnkleB, 14, safeDt);
      legBR.ankle.rotation.x = THREE.MathUtils.damp(legBR.ankle.rotation.x, -targetAnkleB, 14, safeDt);

      // 4-Segment Sinuous Tail Wave
      const tailFreq = isSkill ? 5.2 : isFly || isGlide ? 3.4 : 2.6;
      const tailAmp = isInteracting ? 0.36 : isGlide ? 0.1 : 0.18;
      for (let i = 0; i < tailSegments.length; i++) {
        tailSegments[i].rotation.y = Math.sin(elapsedSec * tailFreq - i * 0.78) * tailAmp + mountBank * 0.22;
        tailSegments[i].rotation.x = -0.06 + Math.cos(elapsedSec * tailFreq - i * 0.6) * 0.07;
      }

      if (crownHalo) {
        crownHalo.rotation.z = elapsedSec * (isFly || isBoosting ? 2.2 : 1.1);
      }

      groundAura.rotation.z = elapsedSec * 0.75;
      groundAura.scale.setScalar((1 - altNorm * 0.35) * (1 + Math.sin(elapsedSec * 3) * 0.06));

      // Update Subtle Trailing & Orbiting Embers (skip when LOD >= 1)
      if (embers.visible) {
        const arr = emberPosAttr.array as Float32Array;
        const speedNorm = Math.min(1, speed / 220);
        for (let i = 0; i < EMBER_COUNT; i++) {
          const idx = i * 3;
          const t = ((elapsedSec * (isBoosting ? 0.95 : 0.58) + i / EMBER_COUNT) % 1);
          const ang = emberPhase[i] + elapsedSec * (isSkill || isBoosting ? 3.0 : 1.35);
          const rad = (0.38 + Math.sin(t * Math.PI) * 0.58) * (1 - t * 0.2);
          arr[idx] = Math.cos(ang) * rad;
          arr[idx + 1] = -0.15 + t * 0.95;
          arr[idx + 2] = Math.sin(ang) * rad - t * (0.28 + speedNorm * 0.55);
        }
        emberPosAttr.needsUpdate = true;
      }
    },
    dispose: () => {
      maps.dispose();
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedGeos.length = 0;
      ownedMats.length = 0;
    },
  };

  return rig;
}
