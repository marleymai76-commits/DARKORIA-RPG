import * as THREE from 'three';
import { ENCHANTMENT_COLORS, RARITY_META } from '../../data/equipment';
import {
  EquipmentItem,
  EquipmentSlot,
  EquipmentSubType,
  EquippedLoadout,
  ItemRarity,
} from '../../types/game';
import {
  createCavityAoMapFromHeightCanvas,
  createNormalMapFromHeightCanvas,
} from './pbrMaps';

export interface EquippedSlotVisual {
  slot: EquipmentSlot;
  name: string;
  rarity: ItemRarity;
  rarityOrder: number;
  rarityHex: number;
  subType?: EquipmentSubType;
  level: number;
  enchantmentHex?: number;
  enchantmentTier?: number;
}

export interface HeroVisualLoadout {
  weapon: EquippedSlotVisual | null;
  armor: EquippedSlotVisual | null;
  helm: EquippedSlotVisual | null;
  boots: EquippedSlotVisual | null;
  amulet: EquippedSlotVisual | null;
  relic: EquippedSlotVisual | null;
}

function toSlotVisual(
  slot: EquipmentSlot,
  itemId: string | null | undefined,
  byId: Map<string, EquipmentItem>
): EquippedSlotVisual | null {
  if (!itemId) return null;
  const item = byId.get(itemId);
  if (!item) return null;
  const rMeta = RARITY_META[item.rarity] ?? RARITY_META.comum;
  const rarityHex = new THREE.Color(rMeta.color).getHex();
  const enchHexStr = item.enchantment
    ? ENCHANTMENT_COLORS[item.enchantment.element]
    : undefined;
  return {
    slot,
    name: item.name,
    rarity: item.rarity,
    rarityOrder: rMeta.order,
    rarityHex,
    subType: item.subType,
    level: item.level ?? 1,
    enchantmentHex: enchHexStr ? new THREE.Color(enchHexStr).getHex() : undefined,
    enchantmentTier: item.enchantment?.tier,
  };
}

export function resolveHeroVisualLoadout(
  equipped?: EquippedLoadout | null,
  inventory?: EquipmentItem[] | null
): HeroVisualLoadout | null {
  if (!equipped || !Array.isArray(inventory)) return null;
  const byId = new Map<string, EquipmentItem>();
  for (let i = 0; i < inventory.length; i++) {
    const item = inventory[i];
    if (item && item.instanceId) {
      byId.set(item.instanceId, item);
    }
  }
  return {
    weapon: toSlotVisual('weapon', equipped.weapon, byId),
    armor: toSlotVisual('armor', equipped.armor, byId),
    helm: toSlotVisual('helm', equipped.helm, byId),
    boots: toSlotVisual('boots', equipped.boots, byId),
    amulet: toSlotVisual('amulet', equipped.amulet, byId),
    relic: toSlotVisual('relic', equipped.relic, byId),
  };
}

export type SkinTonePreset = 'warrior' | 'paladin' | 'elven' | 'gaunt' | 'assassin';

export interface AnatomySkinMaps {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  lipColorHex: number;
  dispose: () => void;
}

function makeDeterministicRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const SKIN_LIP_TONES: Record<SkinTonePreset, number> = {
  warrior: 0x8d443c,
  paladin: 0x9c5145,
  elven: 0xb45562,
  gaunt: 0x694566,
  assassin: 0x883f3d,
};

export function createAnatomySkinMaps(
  preset: SkinTonePreset,
  anisotropy: number,
  isMobileEco: boolean
): AnatomySkinMaps {
  const res = isMobileEco ? 192 : 256;
  const maxAniso = Math.min(isMobileEco ? 2 : 4, Math.max(1, anisotropy));
  const rand = makeDeterministicRand(
    preset === 'warrior'
      ? 10291
      : preset === 'paladin'
        ? 20483
        : preset === 'elven'
          ? 30711
          : preset === 'gaunt'
            ? 40993
            : 51207
  );

  const toneColors: Record<
    SkinTonePreset,
    { top: string; mid: string; shadow: string; flush: string }
  > = {
    warrior: {
      top: '#cf9473',
      mid: '#b87a58',
      shadow: '#854e37',
      flush: 'rgba(176, 66, 52, 0.2)',
    },
    paladin: {
      top: '#d9a784',
      mid: '#c18a64',
      shadow: '#936040',
      flush: 'rgba(182, 76, 58, 0.18)',
    },
    elven: {
      top: '#d6ac9c',
      mid: '#bf8e7e',
      shadow: '#8c5d53',
      flush: 'rgba(184, 82, 98, 0.2)',
    },
    gaunt: {
      top: '#b3a3b8',
      mid: '#92829d',
      shadow: '#5b4b6b',
      flush: 'rgba(110, 72, 136, 0.2)',
    },
    assassin: {
      top: '#bc8d76',
      mid: '#9d6c57',
      shadow: '#653e33',
      flush: 'rgba(148, 56, 56, 0.18)',
    },
  };

  const pal = toneColors[preset];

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

  const grad = cCtx.createLinearGradient(0, 0, 0, res);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(0.55, pal.mid);
  grad.addColorStop(1, pal.shadow);
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, res, res);

  // Subtle subsurface warmth on upper cheeks / brow center
  const flushGrad = cCtx.createRadialGradient(
    res * 0.5,
    res * 0.45,
    res * 0.04,
    res * 0.5,
    res * 0.48,
    res * 0.45
  );
  flushGrad.addColorStop(0, pal.flush);
  flushGrad.addColorStop(1, 'rgba(0,0,0,0)');
  cCtx.fillStyle = flushGrad;
  cCtx.fillRect(0, 0, res, res);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, res, res);

  rCtx.fillStyle = '#8c8c8c'; // ~0.55 matte skin base
  rCtx.fillRect(0, 0, res, res);

  // Realistic organic micro-pores & fine skin grain
  const poreCount = isMobileEco ? 480 : 960;
  for (let i = 0; i < poreCount; i++) {
    const x = rand() * res;
    const y = rand() * res;
    const rad = 0.6 + rand() * 1.1;
    const light = rand() > 0.52;
    cCtx.fillStyle = light ? 'rgba(255,244,234,0.05)' : 'rgba(42,18,12,0.06)';
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = light ? 'rgba(164,164,164,0.22)' : 'rgba(92,92,92,0.24)';
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();

    rCtx.fillStyle = light ? 'rgba(118,118,118,0.18)' : 'rgba(162,162,162,0.18)';
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  const colorMap = new THREE.CanvasTexture(cCan);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAniso;

  const normalMap = createNormalMapFromHeightCanvas(bCan, 1.85, maxAniso, 1, 1);

  const roughnessMap = new THREE.CanvasTexture(rCan);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAniso;

  const aoMap = createCavityAoMapFromHeightCanvas(bCan, 0.42, maxAniso, 1, 1);

  return {
    colorMap,
    bumpMap,
    normalMap,
    roughnessMap,
    aoMap,
    lipColorHex: SKIN_LIP_TONES[preset],
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

export interface SculptedHumanHeadOptions {
  width?: number;
  height?: number;
  depth?: number;
  jawWidth?: number; // 0.72 feminine/gaunt .. 1.04 square warrior
  cheekHollow?: number; // 0..1
  browProminence?: number; // 0.6..1.35
  noseProminence?: number; // 0.7..1.3
  isMobileEco?: boolean;
  lodLevel?: 0 | 1 | 2;
}

/**
 * Generates an anatomically contoured human cranium & face BufferGeometry:
 * defined forehead, supraorbital brow ridge, recessed orbital sockets, sculpted nose bridge & tip,
 * prominent zygomatic cheekbones, upper/lower lip cushion, tapered jawline, and strong chin.
 */
export function createSculptedHumanHeadGeo(
  opts: SculptedHumanHeadOptions = {}
): THREE.BufferGeometry {
  const w = opts.width ?? 0.098;
  const h = opts.height ?? 0.122;
  const d = opts.depth ?? 0.106;
  const jawWidth = opts.jawWidth ?? 0.9;
  const cheekHollow = opts.cheekHollow ?? 0.3;
  const browProm = opts.browProminence ?? 1.0;
  const noseProm = opts.noseProminence ?? 1.0;
  const lod = opts.lodLevel ?? 0;
  const segW = lod === 2 ? 16 : lod === 1 ? 26 : opts.isMobileEco ? 32 : 42;
  const segH = lod === 2 ? 12 : lod === 1 ? 20 : opts.isMobileEco ? 26 : 34;

  const geo = new THREE.SphereGeometry(1, segW, segH);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    let x = ux * w;
    let y = uy * h;
    let z = uz * d;

    // 1. Cranial vault depth at back + subtle temporal narrowing on upper sides
    if (uz < -0.05) {
      z -= Math.pow(-uz, 1.3) * d * 0.16 * Math.max(0, 1 - Math.abs(uy) * 0.55);
    }
    if (uy > 0.08 && Math.abs(ux) > 0.62 && uz > 0) {
      x *= 0.92;
    }

    // 2. Jaw taper, gonial angle & strong chin toward lower face
    if (uy < -0.08) {
      const lowerT = Math.min(1, (-uy - 0.08) / 0.87);
      const widthScale = THREE.MathUtils.lerp(1.0, jawWidth * 0.67, lowerT * 0.9);
      x *= widthScale;
      if (uz > 0.08 && Math.abs(ux) > 0.34 && uy > -0.58) {
        x *= 1 - cheekHollow * 0.13 * Math.sin(lowerT * Math.PI);
      }
      if (Math.abs(ux) > 0.52 && uy < -0.34 && uy > -0.72 && uz > -0.25 && uz < 0.35) {
        const jawCorner = Math.exp(-Math.pow((uy + 0.5) / 0.16, 2));
        x += Math.sign(ux) * jawCorner * w * Math.max(0, jawWidth - 0.72) * 0.18;
      }
      if (uz > 0.32 && Math.abs(ux) < 0.44 && uy < -0.48) {
        const chinFactor = (1 - Math.abs(ux) / 0.44) * Math.min(1, (-uy - 0.48) / 0.44);
        z += chinFactor * d * 0.18;
      }
    }

    // 3. Facial landmarks on anterior hemisphere
    if (uz > 0.18) {
      const frontBlend = Math.min(1, (uz - 0.18) / 0.62);

      // Brow ridge (supraorbital arch)
      const browDist = Math.abs(uy - 0.27);
      if (browDist < 0.2 && Math.abs(ux) < 0.7) {
        const arch = (1 - browDist / 0.2) * (1 - Math.pow(Math.abs(ux) / 0.7, 2));
        z += arch * d * 0.1 * browProm * frontBlend;
      }

      // Recessed orbital eye sockets
      const eyeX = Math.abs(ux) - 0.34;
      const eyeY = uy - 0.12;
      const eyeDist = Math.hypot(eyeX * 1.45, eyeY * 2.15);
      if (eyeDist < 0.3) {
        const socket = 1 - eyeDist / 0.3;
        z -= socket * socket * d * 0.135 * frontBlend;
      }

      // Prominent cheekbones
      const cheekX = Math.abs(ux) - 0.5;
      const cheekY = uy + 0.06;
      const cheekDist = Math.hypot(cheekX * 1.45, cheekY * 1.85);
      if (cheekDist < 0.35) {
        const cb = 1 - cheekDist / 0.35;
        z += cb * d * 0.1 * frontBlend;
        x += Math.sign(ux) * cb * w * 0.075 * frontBlend;
      }

      // Contoured Nasal Bridge + Nasal Tip + Alar Wings
      if (Math.abs(ux) < 0.23 && uy > -0.22 && uy < 0.32) {
        const bridgeProfile =
          uy > 0
            ? 1 - Math.abs(uy - 0.05) / 0.28
            : Math.max(0, 1 - Math.abs(uy + 0.08) / 0.15);
        const noseSide = 1 - Math.abs(ux) / 0.2;
        const tipBoost = Math.exp(-Math.pow((uy + 0.09) / 0.085, 2)) * 1.48;
        if (Math.abs(ux) < 0.2) {
          z +=
            (bridgeProfile * 0.145 + tipBoost * 0.13) *
            noseSide *
            noseSide *
            d *
            noseProm *
            frontBlend;
        }
        const alarWing =
          Math.exp(-Math.pow((uy + 0.115) / 0.055, 2)) *
          Math.exp(-Math.pow((Math.abs(ux) - 0.105) / 0.065, 2));
        z += alarWing * d * 0.08 * noseProm * frontBlend;
        x += Math.sign(ux) * alarWing * w * 0.032 * frontBlend;
      }

      // Philtrum dimple under nose leading down to upper lip
      if (Math.abs(ux) < 0.08 && uy > -0.25 && uy < -0.13) {
        const phil = (1 - Math.abs(ux) / 0.08) * Math.sin(((uy + 0.25) / 0.12) * Math.PI);
        z -= phil * d * 0.025 * frontBlend;
      }

      // Oral socket bed & mentolabial fold beneath lower lip (supports dedicated 3D lip/jaw meshes)
      if (Math.abs(ux) < 0.28 && uy > -0.52 && uy < -0.2) {
        const lipW = 1 - Math.pow(Math.abs(ux) / 0.28, 2);
        const oralRecess = Math.exp(-Math.pow((uy + 0.31) / 0.075, 2));
        const chinFold = Math.exp(-Math.pow((uy + 0.46) / 0.045, 2));
        z += (oralRecess * 0.024 - chinFold * 0.034) * lipW * d * frontBlend;
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export interface AnatomicalTorsoOptions {
  height?: number;
  waistRadius?: number;
  chestRadius?: number;
  depthRatio?: number;
  isFemale?: boolean;
  muscularity?: number; // 0.6 gaunt .. 1.35 colossus
  isMobileEco?: boolean;
}

/**
 * Generates an anatomically sculpted human torso BufferGeometry with:
 * - Bilateral trapezius & clavicle ridge
 * - Sculpted pectorals / female bust contour & sternum hollow
 * - Tapered ribcage, oblique waist pinch & abdominal rectus contours
 * - Dorsal spinal furrow & scapula musculature (eliminates symmetric lathe cylinders)
 */
export function createAnatomicalTorsoGeo(
  opts: AnatomicalTorsoOptions = {}
): THREE.BufferGeometry {
  const height = opts.height ?? 0.62;
  const waistR = opts.waistRadius ?? 0.145;
  const chestR = opts.chestRadius ?? 0.225;
  const depthRatio = opts.depthRatio ?? 0.76;
  const isFemale = opts.isFemale ?? false;
  const musc = opts.muscularity ?? 1.0;
  const segR = opts.isMobileEco ? 18 : 28;
  const segH = opts.isMobileEco ? 14 : 22;

  const geo = new THREE.CylinderGeometry(1, 1, height, segR, segH, false);
  // Shift cylinder so y runs from 0 (pelvis junction) to height (neck base)
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const rawZ = pos.getZ(i);
    const t = THREE.MathUtils.clamp(rawY / height, 0, 1);

    const radialLen = Math.hypot(rawX, rawZ);
    if (radialLen < 1e-4) {
      // Center cap vertices
      pos.setY(i, rawY);
      continue;
    }
    const angle = Math.atan2(rawX, rawZ); // 0 = front (+Z), PI = back (-Z)
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Base V-taper profile along height
    let rx: number;
    let rz: number;
    if (t < 0.22) {
      const k = t / 0.22;
      rx = THREE.MathUtils.lerp(waistR * 1.04, waistR * (isFemale ? 0.92 : 0.98), k);
      rz = rx * depthRatio * 1.04;
    } else if (t < 0.74) {
      const k = (t - 0.22) / 0.52;
      const smooth = k * k * (3 - 2 * k);
      rx = THREE.MathUtils.lerp(waistR * (isFemale ? 0.92 : 0.98), chestR, smooth);
      rz = rx * THREE.MathUtils.lerp(depthRatio * 1.04, depthRatio * 0.96, smooth);
    } else {
      const k = (t - 0.74) / 0.26;
      const smooth = k * k * (3 - 2 * k);
      rx = THREE.MathUtils.lerp(chestR, waistR * 0.62, smooth);
      rz = THREE.MathUtils.lerp(chestR * depthRatio * 0.96, waistR * 0.56, smooth);
    }

    let x = sinA * rx * radialLen;
    let z = cosA * rz * radialLen;
    let y = rawY;

    if (radialLen > 0.5) {
      const absSin = Math.abs(sinA);
      // Anterior chest & abdomen sculpting
      if (cosA > 0) {
        // Pectoral / Bust contour (t in 0.52..0.82)
        const pecZone = Math.exp(-Math.pow((t - (isFemale ? 0.63 : 0.67)) / 0.14, 2));
        const pecBilat = Math.exp(-Math.pow((absSin - 0.42) / 0.28, 2));
        z += pecZone * pecBilat * chestR * (isFemale ? 0.24 : 0.17 * musc) * cosA;

        // Central sternum depression between pectorals
        const sternumHollow = pecZone * Math.exp(-Math.pow(absSin / 0.18, 2));
        z -= sternumHollow * chestR * 0.065;

        // Ribcage arch & abdominal rectus definition
        const abZone = Math.exp(-Math.pow((t - 0.28) / 0.2, 2));
        const rectus = Math.exp(-Math.pow((absSin - 0.18) / 0.18, 2));
        z += abZone * rectus * waistR * 0.09 * musc * cosA;
        // Linea alba center groove
        z -= abZone * Math.exp(-Math.pow(absSin / 0.08, 2)) * waistR * 0.045;
      } else {
        // Dorsal spinal furrow + sculpted latissimus/scapula
        const backCos = -cosA;
        const spineGroove = Math.exp(-Math.pow(absSin / 0.14, 2)) * Math.sin(t * Math.PI);
        z += spineGroove * chestR * 0.085; // Push inward toward center (less -Z)

        const scapula =
          Math.exp(-Math.pow((t - 0.68) / 0.16, 2)) *
          Math.exp(-Math.pow((absSin - 0.45) / 0.24, 2));
        z -= scapula * chestR * 0.12 * musc * backCos;
      }

      // Clavicle ridge near t ~ 0.84
      if (cosA > 0.15) {
        const clav = Math.exp(-Math.pow((t - 0.84) / 0.045, 2)) * Math.sin(absSin * Math.PI * 0.85);
        z += clav * chestR * 0.055;
      }

      // Slight forward thoracic posture lean on upper chest
      z += Math.sin(t * Math.PI) * chestR * 0.05;
      // Trapezius shoulder slope
      if (t > 0.78 && absSin > 0.45) {
        y -= (t - 0.78) * height * 0.14 * (absSin - 0.45);
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export interface AnatomicalPelvisOptions {
  width?: number;
  height?: number;
  depthRatio?: number;
  isFemale?: boolean;
  isMobileEco?: boolean;
}

/**
 * Generates an anatomical hip/pelvis core with iliac crest, hip curve, and gluteal contour.
 */
export function createAnatomicalPelvisGeo(
  opts: AnatomicalPelvisOptions = {}
): THREE.BufferGeometry {
  const w = opts.width ?? 0.155;
  const h = opts.height ?? 0.175;
  const depthRatio = opts.depthRatio ?? 0.82;
  const isFemale = opts.isFemale ?? false;
  const segR = opts.isMobileEco ? 16 : 24;
  const segH = opts.isMobileEco ? 10 : 14;

  const geo = new THREE.CylinderGeometry(1, 1, h, segR, segH, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const rawZ = pos.getZ(i);
    const t = THREE.MathUtils.clamp((rawY + h * 0.5) / h, 0, 1);
    const radialLen = Math.hypot(rawX, rawZ);
    if (radialLen < 1e-4) continue;

    const angle = Math.atan2(rawX, rawZ);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Wider across hips near t=0.45, tapered at groin & waist
    const hipCurve = Math.sin(t * Math.PI * 0.92 + 0.15);
    const rx = w * (0.78 + hipCurve * (isFemale ? 0.3 : 0.24));
    const rz = rx * depthRatio;

    let x = sinA * rx * radialLen;
    let z = cosA * rz * radialLen;

    if (radialLen > 0.5) {
      // Gluteal posterior contour
      if (cosA < -0.1) {
        const glute =
          Math.exp(-Math.pow((t - 0.38) / 0.28, 2)) *
          Math.exp(-Math.pow((Math.abs(sinA) - 0.44) / 0.34, 2));
        z -= glute * w * (isFemale ? 0.22 : 0.17);
      }
    }

    pos.setXYZ(i, x, rawY, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export type AnatomicalLimbPart = 'thigh' | 'shin' | 'upper_arm' | 'forearm';

export interface AnatomicalLimbOptions {
  length?: number;
  radiusTop?: number;
  radiusMid?: number;
  radiusBot?: number;
  muscleTone?: number;
  isMobileEco?: boolean;
}

/**
 * Generates vertex-sculpted muscular limb geometry (quadriceps/hamstrings, gastrocnemius calf,
 * deltoid-bicep-tricep upper arm, or brachioradialis forearm) replacing CapsuleGeometry tube limbs.
 */
export function createAnatomicalLimbGeo(
  part: AnatomicalLimbPart,
  opts: AnatomicalLimbOptions = {}
): THREE.BufferGeometry {
  const len =
    opts.length ??
    (part === 'thigh' ? 0.46 : part === 'shin' ? 0.46 : part === 'upper_arm' ? 0.32 : 0.3);
  const rTop =
    opts.radiusTop ??
    (part === 'thigh' ? 0.074 : part === 'shin' ? 0.056 : part === 'upper_arm' ? 0.056 : 0.048);
  const rMid =
    opts.radiusMid ??
    (part === 'thigh' ? 0.068 : part === 'shin' ? 0.062 : part === 'upper_arm' ? 0.052 : 0.044);
  const rBot =
    opts.radiusBot ??
    (part === 'thigh' ? 0.052 : part === 'shin' ? 0.038 : part === 'upper_arm' ? 0.042 : 0.032);
  const tone = opts.muscleTone ?? 1.0;

  const segR = opts.isMobileEco ? 16 : 22;
  const segH = opts.isMobileEco ? 12 : 18;

  const geo = new THREE.CylinderGeometry(1, 1, len, segR, segH, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const rawZ = pos.getZ(i);
    const radialLen = Math.hypot(rawX, rawZ);
    const t = THREE.MathUtils.clamp((len * 0.5 - rawY) / len, 0, 1);
    if (radialLen < 1e-4) continue;

    const angle = Math.atan2(rawX, rawZ);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    let r =
      t < 0.45
        ? THREE.MathUtils.lerp(rTop, rMid, t / 0.45)
        : THREE.MathUtils.lerp(rMid, rBot, (t - 0.45) / 0.55);

    if (t < 0.08) r *= 0.9 + (t / 0.08) * 0.1;
    if (t > 0.92) r *= 0.92 + ((1 - t) / 0.08) * 0.08;

    let x = sinA * r * radialLen;
    let z = cosA * r * radialLen;

    if (radialLen > 0.5) {
      if (part === 'thigh') {
        const quad = Math.exp(-Math.pow((t - 0.36) / 0.28, 2));
        if (cosA > 0) z += quad * rTop * 0.24 * tone * cosA;
        const ham = Math.exp(-Math.pow((t - 0.4) / 0.25, 2));
        if (cosA < 0) z += ham * rTop * 0.15 * tone * cosA;
        x *= 0.92;
        z *= 1.08;
      } else if (part === 'shin') {
        const calfBelly = Math.exp(-Math.pow((t - 0.28) / 0.18, 2));
        if (cosA < 0) {
          z += calfBelly * rTop * 0.36 * tone * cosA;
          x *= 1 + calfBelly * 0.14 * tone;
        }
        if (cosA > 0.4) {
          z += (1 - t * 0.4) * rTop * 0.09 * cosA;
        }
        if (t > 0.72) {
          const ankleK = (t - 0.72) / 0.28;
          x *= 1 - ankleK * 0.18;
        }
      } else if (part === 'upper_arm') {
        const deltoid = Math.exp(-Math.pow((t - 0.16) / 0.15, 2));
        x += Math.sign(sinA) * deltoid * rTop * 0.18 * tone * Math.abs(sinA);
        const bicep = Math.exp(-Math.pow((t - 0.52) / 0.22, 2));
        if (cosA > 0) z += bicep * rTop * 0.2 * tone * cosA;
        if (cosA < 0) z += bicep * rTop * 0.16 * tone * cosA;
      } else {
        const flex = Math.exp(-Math.pow((t - 0.24) / 0.2, 2));
        x *= 1.06 + flex * 0.14 * tone;
        z *= 0.86 + (1 - t) * 0.12;
      }
    }

    pos.setXYZ(i, x, rawY, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a subtle sculpted joint transition capsule (patella/olecranon bridge)
 * replacing bare geometric spheres on knees and elbows.
 */
export function createAnatomicalJointBridgeGeo(
  radius = 0.048,
  isMobileEco = false
): THREE.BufferGeometry {
  const segR = isMobileEco ? 12 : 16;
  const segH = isMobileEco ? 8 : 12;
  const geo = new THREE.SphereGeometry(radius, segR, segH);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setXYZ(i, x * 0.86, y * 1.18, z * (z > 0 ? 1.05 : 0.85));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Procedural anisotropic hair-fiber maps (albedo + bump + roughness) eliminating plastic hair.
 */
export function createHairStrandMaps(
  baseHex: number,
  isMobileEco: boolean
): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const res = isMobileEco ? 128 : 256;
  const rand = makeDeterministicRand((baseHex ^ 0x51a7b3) >>> 0);
  const baseCol = new THREE.Color(baseHex);
  const darkCol = baseCol.clone().multiplyScalar(0.55);
  const highCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.24);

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

  cCtx.fillStyle = `#${baseCol.getHexString()}`;
  cCtx.fillRect(0, 0, res, res);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, res, res);
  rCtx.fillStyle = '#8e8e8e';
  rCtx.fillRect(0, 0, res, res);

  const strandCount = isMobileEco ? 180 : 380;
  for (let i = 0; i < strandCount; i++) {
    const x = rand() * res;
    const w = 0.8 + rand() * 1.8;
    const isLight = rand() > 0.48;
    cCtx.strokeStyle = isLight
      ? `rgba(${Math.round(highCol.r * 255)},${Math.round(highCol.g * 255)},${Math.round(highCol.b * 255)},0.26)`
      : `rgba(${Math.round(darkCol.r * 255)},${Math.round(darkCol.g * 255)},${Math.round(darkCol.b * 255)},0.34)`;
    cCtx.lineWidth = w;
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.bezierCurveTo(
      x + (rand() - 0.5) * 10,
      res * 0.33,
      x + (rand() - 0.5) * 10,
      res * 0.66,
      x + (rand() - 0.5) * 6,
      res
    );
    cCtx.stroke();

    bCtx.strokeStyle = isLight ? 'rgba(215,215,215,0.4)' : 'rgba(42,42,42,0.42)';
    bCtx.lineWidth = w;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, res);
    bCtx.stroke();

    rCtx.strokeStyle = isLight ? 'rgba(105,105,105,0.28)' : 'rgba(175,175,175,0.26)';
    rCtx.lineWidth = w;
    rCtx.beginPath();
    rCtx.moveTo(x, 0);
    rCtx.lineTo(x, res);
    rCtx.stroke();
  }

  const colorMap = new THREE.CanvasTexture(cCan);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(rCan);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return {
    colorMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates an organic tapered hair lock ribbon (thick at root, feathered taper to point).
 */
export function createTaperedHairLockGeo(
  points: THREE.Vector3[],
  baseWidth: number,
  thickness: number,
  segments = 10
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPoint(t);
    const widthCurve = Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.5) * (1 - Math.pow(t, 1.45));
    const halfW = Math.max(0.0018, baseWidth * (0.28 + 0.72 * widthCurve));
    const halfD = Math.max(0.0014, thickness * (1 - t * 0.78));

    const n = frames.normals[i];
    const b = frames.binormals[i];

    // Diamond/crescent 4-vertex cross-section per ring for crisp 3D volume
    const ringOffsets: Array<[number, number]> = [
      [-halfW, 0],
      [0, halfD],
      [halfW, 0],
      [0, -halfD * 0.55],
    ];
    for (let k = 0; k < 4; k++) {
      const [ow, od] = ringOffsets[k];
      positions.push(
        pt.x + b.x * ow + n.x * od,
        pt.y + b.y * ow + n.y * od,
        pt.z + b.z * ow + n.z * od
      );
      uvs.push(k / 3, t);
    }

    if (i < segments) {
      const r0 = i * 4;
      const r1 = (i + 1) * 4;
      for (let k = 0; k < 4; k++) {
        const kn = (k + 1) % 4;
        indices.push(r0 + k, r1 + k, r1 + kn);
        indices.push(r0 + k, r1 + kn, r0 + kn);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export type FacialExpressionState =
  | 'idle'
  | 'move'
  | 'attack'
  | 'defend'
  | 'damage'
  | 'victory'
  | 'cast';

export interface FaceRigHandle {
  jawPivot: THREE.Group;
  upperLipMesh: THREE.Mesh;
  lowerLipMesh: THREE.Mesh;
  leftEyeGroup: THREE.Group;
  rightEyeGroup: THREE.Group;
  leftUpperLid: THREE.Group;
  rightUpperLid: THREE.Group;
  leftBrow: THREE.Group;
  rightBrow: THREE.Group;
  lipMat: THREE.MeshStandardMaterial;
  update: (
    expression: FacialExpressionState,
    elapsedSec: number,
    dt: number,
    intensity?: number
  ) => void;
}

export interface DetailedHumanEyesOptions {
  eyeOffsetX?: number;
  eyeOffsetY?: number;
  eyeOffsetZ?: number;
  eyeScale?: number;
  irisColor?: number;
  irisEmissive?: number;
  irisEmissiveIntensity?: number;
  browColor?: number;
  lipColor?: number;
  headCenterY?: number;
  headCenterZ?: number;
  headWidth?: number;
  headHeight?: number;
  headDepth?: number;
  skinMat: THREE.Material;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  eyebrowArchTilt?: number;
  includeEyelashes?: boolean;
  elvenEars?: boolean;
  skinPreset?: SkinTonePreset;
}

function createProceduralIrisTexture(irisColorHex: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(irisColorHex);
  const darkCol = col.clone().multiplyScalar(0.32);
  const lightCol = col.clone().lerp(new THREE.Color(0xffffff), 0.35);

  ctx.fillStyle = `#${darkCol.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const rad = size * 0.48;

  const grad = ctx.createRadialGradient(cx, cy, rad * 0.16, cx, cy, rad);
  grad.addColorStop(0, '#040509');
  grad.addColorStop(0.28, '#040509');
  grad.addColorStop(0.35, `#${lightCol.getHexString()}`);
  grad.addColorStop(0.68, `#${col.getHexString()}`);
  grad.addColorStop(0.92, `#${darkCol.getHexString()}`);
  grad.addColorStop(1, '#07090f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rad * 0.33, cy + Math.sin(a) * rad * 0.33);
    ctx.lineTo(cx + Math.cos(a) * rad * 0.88, cy + Math.sin(a) * rad * 0.88);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.beginPath();
  ctx.arc(cx - rad * 0.22, cy - rad * 0.22, rad * 0.09, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a sculpted 3D lip ribbon geometry (upper Cupid's bow OR lower pillowed lip)
 * wrapping naturally around the dental arc so it catches light from all camera angles.
 */
export function createSculptedLipGeo(
  isUpper: boolean,
  mouthWidth: number,
  lipThickness: number,
  archDepth: number
): THREE.BufferGeometry {
  const segU = 18;
  const segV = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const crossAngle = (v - 0.5) * Math.PI * 1.04;
    const crossOut = Math.cos(crossAngle);
    const crossY = Math.sin(crossAngle) * (isUpper ? -1 : 1);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const nx = u * 2 - 1;
      const absX = Math.abs(nx);
      const cornerTaper = Math.max(0.1, Math.pow(Math.max(0, 1 - absX * absX), 0.72));

      const x = nx * mouthWidth * 0.5;
      const wrapZ = -absX * absX * archDepth;

      let bowShape = 1.0;
      if (isUpper) {
        const peak = Math.exp(-Math.pow((absX - 0.24) / 0.18, 2));
        const dip = Math.exp(-Math.pow(absX / 0.11, 2));
        bowShape = 0.85 + peak * 0.34 - dip * 0.14;
      } else {
        const centerFull = Math.exp(-Math.pow(absX / 0.48, 2));
        bowShape = 0.78 + centerFull * 0.34;
      }

      const localH = lipThickness * cornerTaper * bowShape;
      const z = wrapZ + crossOut * localH * 0.94;
      const y = (isUpper ? 1 : -1) * (localH * 0.34 + crossY * localH * 0.54);

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      if (isUpper) {
        indices.push(a, b, c);
        indices.push(b, d, c);
      } else {
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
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
 * Generates an anatomically contoured curved 3D ear shell (human or pointed elven pinna).
 */
export function createSculptedEarGeo(elven = false, scale = 1.0): THREE.BufferGeometry {
  const segU = 10;
  const segV = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = v * Math.PI * 1.15 - 0.15;
      const hSpan = elven ? 0.056 : 0.042;
      const wSpan = elven ? 0.042 : 0.022;

      let y = (v - 0.42) * hSpan * scale;
      let x = Math.sin(theta) * u * wSpan * scale;
      if (elven && v > 0.55) {
        const pt = (v - 0.55) / 0.45;
        x += pt * u * 0.028 * scale;
        y += pt * u * 0.016 * scale;
      }
      const helixRidge = Math.sin(u * Math.PI) * 0.004 * scale;
      const bowl = Math.sin(u * Math.PI * 0.85) * Math.sin(v * Math.PI) * 0.006 * scale;
      const flareBack = -u * u * 0.012 * scale;
      const z = flareBack + (u > 0.72 ? helixRidge : -bowl);

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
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
 * Generates an organic tapered 3D eyebrow curve (thick inner brow head -> sculpted arch -> fine tail).
 */
export function createTaperedBrowGeo(scale = 1.0): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.017 * scale, -0.0015 * scale, 0.003 * scale),
    new THREE.Vector3(-0.004 * scale, 0.0042 * scale, 0.0045 * scale),
    new THREE.Vector3(0.015 * scale, -0.0018 * scale, -0.001 * scale),
  ]);
  const segs = 10;
  const radSegs = 6;
  const frames = curve.computeFrenetFrames(segs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPoint(t);
    const r = (0.0044 - t * 0.0024) * scale;
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j < radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r * 0.72;
      positions.push(pt.x + n.x * ca + b.x * sa, pt.y + n.y * ca + b.y * sa, pt.z + n.z * ca + b.z * sa);
      uvs.push(t, j / radSegs);
    }
    if (i < segs) {
      const r0 = i * radSegs;
      const r1 = (i + 1) * radSegs;
      for (let j = 0; j < radSegs; j++) {
        const jn = (j + 1) % radSegs;
        indices.push(r0 + j, r1 + j, r1 + jn);
        indices.push(r0 + j, r1 + jn, r0 + jn);
      }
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
 * Adds anatomically recessed 3D sclera globes, spherical textured iris/cornea domes,
 * pivoted blinking upper eyelids & lashes, sculpted eyebrows, curved 3D human/elven ears,
 * and a COMPLETE 3D articulated Mouth + Upper/Lower Lips + Oral Cavity + Teeth + Tongue + Jaw
 * returning a FaceRigHandle for blinking, speech/roar jaw articulation & facial expressions.
 */
export function buildDetailedHumanEyesAndEars(
  head: THREE.Group,
  opts: DetailedHumanEyesOptions
): FaceRigHandle {
  const ex = opts.eyeOffsetX ?? 0.035;
  const ey = opts.eyeOffsetY ?? 0.052;
  const ez = opts.eyeOffsetZ ?? 0.094;
  const sc = opts.eyeScale ?? 1.0;

  const skullW = opts.headWidth ?? Math.max(0.092, ex * 2.72);
  const skullH = opts.headHeight ?? skullW * 1.24;
  const skullD = opts.headDepth ?? Math.max(0.098, ez * 1.02);
  const headCy = opts.headCenterY ?? ey - skullH * 0.12;
  const headCz = opts.headCenterZ ?? ez - skullD * 0.91;

  const scleraGeo = opts.trackGeo(new THREE.SphereGeometry(0.0145 * sc, 16, 12));
  const corneaGeo = opts.trackGeo(
    new THREE.SphereGeometry(0.0102 * sc, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.46)
  );
  corneaGeo.rotateX(Math.PI / 2);

  const upperLidDomeGeo = opts.trackGeo(
    new THREE.SphereGeometry(0.0162 * sc, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48)
  );
  const upperLidLashGeo = opts.trackGeo(
    new THREE.TorusGeometry(0.0158 * sc, 0.0022 * sc, 6, 14, Math.PI * 0.92)
  );
  const lowerLidGeo = opts.trackGeo(
    new THREE.TorusGeometry(0.0148 * sc, 0.002 * sc, 6, 12, Math.PI * 0.88)
  );
  const browGeo = opts.trackGeo(createTaperedBrowGeo(sc));

  const scleraMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f0e8,
      roughness: 0.24,
      metalness: 0.0,
    })
  );
  const irisTex = createProceduralIrisTexture(opts.irisColor ?? 0x3b82f6);
  const irisMat = opts.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: irisTex,
      emissive: opts.irisEmissive ?? 0x000000,
      emissiveIntensity: opts.irisEmissiveIntensity ?? 0,
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );
  const origIrisDispose = irisMat.dispose.bind(irisMat);
  irisMat.dispose = () => {
    irisTex.dispose();
    origIrisDispose();
  };

  const browMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: opts.browColor ?? 0x1a1514,
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  const lashContrastMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181115,
      roughness: 0.72,
      metalness: 0.05,
    })
  );

  const eyeGroups: THREE.Group[] = [];
  const upperLids: THREE.Group[] = [];
  const browPivots: THREE.Group[] = [];
  const baseBrowTilt = opts.eyebrowArchTilt ?? -0.18;
  const baseBrowY = ey + 0.0185 * sc;

  for (const side of [-1, 1] as const) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * ex, ey, ez + 0.0015);
    eyeGroup.rotation.y = side * 0.13;

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.16, 0.86, 0.78);
    eyeGroup.add(sclera);

    const irisDome = new THREE.Mesh(corneaGeo, irisMat);
    irisDome.position.set(0, 0, 0.0022 * sc);
    irisDome.scale.set(1.0, 1.0, 1.08);
    eyeGroup.add(irisDome);

    const upperLidPivot = new THREE.Group();
    upperLidPivot.rotation.x = -0.54;
    const upperLidMesh = new THREE.Mesh(upperLidDomeGeo, opts.skinMat);
    upperLidMesh.scale.set(1.15, 0.86, 0.86);
    upperLidPivot.add(upperLidMesh);

    const lashRim = new THREE.Mesh(
      upperLidLashGeo,
      opts.includeEyelashes ? browMat : lashContrastMat
    );
    lashRim.position.set(0, 0.0005 * sc, 0.0024 * sc);
    lashRim.rotation.set(Math.PI * 0.42, 0, 0.08);
    lashRim.scale.set(1.08, opts.includeEyelashes ? 1.24 : 0.96, 0.92);
    upperLidPivot.add(lashRim);

    eyeGroup.add(upperLidPivot);
    upperLids.push(upperLidPivot);

    const lowerLid = new THREE.Mesh(lowerLidGeo, opts.skinMat);
    lowerLid.position.set(0, -0.0028 * sc, 0.0022 * sc);
    lowerLid.rotation.set(-0.24, 0, Math.PI + 0.22);
    eyeGroup.add(lowerLid);

    head.add(eyeGroup);
    eyeGroups.push(eyeGroup);

    const browPivot = new THREE.Group();
    browPivot.position.set(side * (ex + 0.001), baseBrowY, ez + 0.0045);
    browPivot.scale.x = side;
    browPivot.rotation.set(0.14, side * 0.16, side * baseBrowTilt);
    const browMesh = new THREE.Mesh(browGeo, browMat);
    browPivot.add(browMesh);
    head.add(browPivot);
    browPivots.push(browPivot);
  }

  // Sculpted 3D Recessed Nostrils
  const noseMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a1414,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const nostrilGeo = opts.trackGeo(new THREE.SphereGeometry(0.0024 * sc, 6, 6));
  for (const side of [-1, 1] as const) {
    const nostril = new THREE.Mesh(nostrilGeo, noseMat);
    nostril.scale.set(1.25, 0.65, 1.4);
    nostril.position.set(
      side * 0.0062 * sc,
      headCy - skullH * 0.138,
      headCz + skullD * 1.07
    );
    head.add(nostril);
  }

  // Sculpted 3D Curved Ears
  const earGeo = opts.trackGeo(createSculptedEarGeo(Boolean(opts.elvenEars), sc));
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, opts.skinMat);
    ear.position.set(side * (skullW * 0.94), ey - 0.01 * sc, headCz + 0.002);
    ear.scale.x = side;
    ear.rotation.set(0.06, -side * (opts.elvenEars ? 0.52 : 0.68), side * 0.06);
    head.add(ear);
  }

  // --- COMPLETE ARTICULATED 3D MOUTH, LIPS, ORAL CAVITY, TEETH, TONGUE & JAW ---
  const mouthW = skullW * 0.46;
  const lipThick = Math.max(0.0076, skullH * 0.068);
  const mouthArchD = skullD * 0.11;
  const mouthY = headCy - skullH * 0.31;
  const mouthZ = headCz + skullD * 0.996;

  const lipColorHex =
    opts.lipColor ??
    (opts.skinPreset ? SKIN_LIP_TONES[opts.skinPreset] : SKIN_LIP_TONES.warrior);

  const lipMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: lipColorHex,
      roughness: 0.42,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const oralCavityMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b070c,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const teethMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6decb,
      roughness: 0.28,
      metalness: 0.04,
    })
  );
  const tongueMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b444c,
      roughness: 0.42,
      metalness: 0.02,
    })
  );

  const upperLipGeo = opts.trackGeo(createSculptedLipGeo(true, mouthW, lipThick, mouthArchD));
  const lowerLipGeo = opts.trackGeo(createSculptedLipGeo(false, mouthW * 0.92, lipThick * 1.06, mouthArchD));

  const upperLipMesh = new THREE.Mesh(upperLipGeo, lipMat);
  upperLipMesh.position.set(0, mouthY + lipThick * 0.32, mouthZ + 0.003);
  head.add(upperLipMesh);

  const oralBackGeo = opts.trackGeo(new THREE.SphereGeometry(mouthW * 0.34, 12, 8));
  const oralBack = new THREE.Mesh(oralBackGeo, oralCavityMat);
  oralBack.scale.set(1.0, 0.52, 0.45);
  oralBack.position.set(0, mouthY - 0.001, mouthZ - 0.009);
  head.add(oralBack);

  const teethArcGeo = opts.trackGeo(
    new THREE.CylinderGeometry(
      mouthW * 0.32,
      mouthW * 0.32,
      lipThick * 0.55,
      12,
      1,
      true,
      -Math.PI * 0.32,
      Math.PI * 0.64
    )
  );
  const upperTeeth = new THREE.Mesh(teethArcGeo, teethMat);
  upperTeeth.position.set(0, mouthY + lipThick * 0.06, mouthZ - mouthW * 0.31);
  head.add(upperTeeth);

  const lipPartLineGeo = opts.trackGeo(
    createSculptedLipGeo(false, mouthW * 0.9, lipThick * 0.28, mouthArchD * 0.96)
  );
  const lipPartLine = new THREE.Mesh(lipPartLineGeo, oralCavityMat);
  lipPartLine.position.set(0, mouthY - lipThick * 0.02, mouthZ + 0.0016);
  head.add(lipPartLine);

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, headCy - skullH * 0.16, headCz + skullD * 0.28);
  head.add(jawPivot);

  const relMouthY = mouthY - jawPivot.position.y;
  const relMouthZ = mouthZ - jawPivot.position.z;

  const lowerLipMesh = new THREE.Mesh(lowerLipGeo, lipMat);
  lowerLipMesh.position.set(0, relMouthY - lipThick * 0.32, relMouthZ + 0.0024);
  jawPivot.add(lowerLipMesh);

  const lowerTeeth = new THREE.Mesh(teethArcGeo, teethMat);
  lowerTeeth.position.set(0, relMouthY - lipThick * 0.12, relMouthZ - mouthW * 0.32);
  jawPivot.add(lowerTeeth);

  const tongueGeo = opts.trackGeo(new THREE.SphereGeometry(mouthW * 0.22, 10, 8));
  const tongue = new THREE.Mesh(tongueGeo, tongueMat);
  tongue.scale.set(0.92, 0.35, 1.2);
  tongue.position.set(0, relMouthY - lipThick * 0.16, relMouthZ - 0.01);
  jawPivot.add(tongue);

  let currentJawOpen = 0;
  let currentBlink = 0;
  let currentBrowSlant = 0;
  let currentBrowLift = 0;

  return {
    jawPivot,
    upperLipMesh,
    lowerLipMesh,
    leftEyeGroup: eyeGroups[0],
    rightEyeGroup: eyeGroups[1],
    leftUpperLid: upperLids[0],
    rightUpperLid: upperLids[1],
    leftBrow: browPivots[0],
    rightBrow: browPivots[1],
    lipMat,
    update: (
      expression: FacialExpressionState,
      elapsedSec: number,
      dt: number,
      intensity = 1.0
    ) => {
      const safeDt = Math.min(0.1, Math.max(0.001, dt));
      const breathPulse = Math.sin(elapsedSec * 2.4) * 0.5 + 0.5;

      const blinkCycle = (elapsedSec * 0.95) % 4.1;
      const naturalBlink =
        blinkCycle < 0.15 ? Math.sin((blinkCycle / 0.15) * Math.PI) : 0;

      let targetJaw = 0.012 + breathPulse * 0.015;
      let targetBlink = naturalBlink;
      let targetSlant = 0;
      let targetLift = 0;

      if (expression === 'attack' || expression === 'cast') {
        targetJaw = (0.14 + Math.sin(elapsedSec * 8.5) * 0.06 + 0.06) * intensity;
        targetBlink = Math.max(naturalBlink, 0.18 * intensity);
        targetSlant = 0.2 * intensity;
        targetLift = -0.0022 * sc;
      } else if (expression === 'damage') {
        targetJaw = 0.21 * intensity;
        targetBlink = Math.max(naturalBlink, 0.68 * intensity);
        targetSlant = 0.24 * intensity;
        targetLift = -0.0028 * sc;
      } else if (expression === 'defend') {
        targetJaw = 0.0;
        targetBlink = Math.max(naturalBlink, 0.15);
        targetSlant = 0.16;
        targetLift = -0.0016 * sc;
      } else if (expression === 'victory') {
        targetJaw = 0.075 + breathPulse * 0.03;
        targetSlant = -0.08;
        targetLift = 0.0022 * sc;
      } else if (expression === 'move') {
        targetJaw = 0.03 + breathPulse * 0.02;
        targetSlant = 0.06;
      }

      currentJawOpen = THREE.MathUtils.damp(currentJawOpen, targetJaw, 18, safeDt);
      currentBlink = THREE.MathUtils.damp(currentBlink, targetBlink, 26, safeDt);
      currentBrowSlant = THREE.MathUtils.damp(currentBrowSlant, targetSlant, 14, safeDt);
      currentBrowLift = THREE.MathUtils.damp(currentBrowLift, targetLift, 14, safeDt);

      jawPivot.rotation.x = currentJawOpen;
      const lidAngle = THREE.MathUtils.lerp(-0.54, 0.34, THREE.MathUtils.clamp(currentBlink, 0, 1));
      upperLids[0].rotation.x = lidAngle;
      upperLids[1].rotation.x = lidAngle;

      browPivots[0].position.y = baseBrowY + currentBrowLift;
      browPivots[1].position.y = baseBrowY + currentBrowLift;
      browPivots[0].rotation.z = -(baseBrowTilt - currentBrowSlant);
      browPivots[1].rotation.z = baseBrowTilt - currentBrowSlant;
    },
  };
}

export interface FingerBonePair {
  prox: THREE.Group;
  dist: THREE.Group;
  baseSpread: number;
}

export interface HandRigHandle {
  group: THREE.Group;
  fingers: FingerBonePair[];
  thumb: FingerBonePair;
  setPose: (gripCurl: number, spread?: number) => void;
}

export interface SculptedHandOptions {
  palmMat: THREE.Material;
  fingerMat: THREE.Material;
  knuckleMat: THREE.Material;
  scale?: number;
  side: -1 | 1;
  gripCurl?: number; // 0.15 open .. 1.0 closed fist
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
}

function createSculptedPalmGeo(scale: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.036 * scale, 12, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const yt = THREE.MathUtils.clamp((y + 0.036 * scale) / (0.072 * scale), 0, 1);
    const wScale = THREE.MathUtils.lerp(1.02, 0.72, yt);
    x *= wScale * 0.96;
    y *= 1.05;
    z *= 0.44;
    if (z > 0) z *= 1.05;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an articulated 5-finger anatomical hand / armored gauntlet returning HandRigHandle
 * for real-time finger curl & splay animation (weapon grip, cast splay, bow pinch, fist).
 */
export function buildArticulatedHandRig(opts: SculptedHandOptions): HandRigHandle {
  const g = new THREE.Group();
  const s = opts.scale ?? 1.0;
  const initCurl = opts.gripCurl ?? 0.65;

  const palmGeo = opts.trackGeo(createSculptedPalmGeo(s));
  const proxPhalanxGeo = opts.trackGeo(
    new THREE.CylinderGeometry(0.0074 * s, 0.0061 * s, 0.026 * s, 8)
  );
  const distPhalanxGeo = opts.trackGeo(
    new THREE.CylinderGeometry(0.0059 * s, 0.0042 * s, 0.02 * s, 8)
  );
  const jointCapGeo = opts.trackGeo(new THREE.SphereGeometry(0.0066 * s, 8, 6));
  const knucklePlateGeo = opts.trackGeo(new THREE.SphereGeometry(0.0086 * s, 8, 6));

  const palm = new THREE.Mesh(palmGeo, opts.palmMat);
  g.add(palm);

  const fingerSpecs = [
    { x: -0.024, len: 0.95, spread: -0.09 },
    { x: -0.008, len: 1.08, spread: -0.02 },
    { x: 0.009, len: 0.98, spread: 0.03 },
    { x: 0.025, len: 0.8, spread: 0.1 },
  ];

  const fingers: FingerBonePair[] = [];

  for (let i = 0; i < fingerSpecs.length; i++) {
    const spec = fingerSpecs[i];
    const xPos = (opts.side === 1 ? spec.x : -spec.x) * s;

    const kn = new THREE.Mesh(knucklePlateGeo, opts.knuckleMat);
    kn.position.set(xPos, -0.032 * s, 0.01 * s);
    kn.scale.set(0.95, 0.72, 0.68);
    g.add(kn);

    const proxPivot = new THREE.Group();
    proxPivot.position.set(xPos, -0.034 * s, 0.002 * s);

    const proxMesh = new THREE.Mesh(proxPhalanxGeo, opts.fingerMat);
    proxMesh.scale.set(1.0, spec.len, 1.0);
    proxMesh.position.y = -0.013 * s * spec.len;
    proxPivot.add(proxMesh);

    const midJoint = new THREE.Mesh(jointCapGeo, opts.fingerMat);
    midJoint.position.y = -0.025 * s * spec.len;
    proxPivot.add(midJoint);

    const distPivot = new THREE.Group();
    distPivot.position.y = -0.025 * s * spec.len;

    const distMesh = new THREE.Mesh(distPhalanxGeo, opts.fingerMat);
    distMesh.scale.set(1.0, spec.len, 1.0);
    distMesh.position.y = -0.01 * s * spec.len;
    distPivot.add(distMesh);

    const tipCap = new THREE.Mesh(jointCapGeo, opts.fingerMat);
    tipCap.scale.setScalar(0.68);
    tipCap.position.y = -0.02 * s * spec.len;
    distPivot.add(tipCap);

    proxPivot.add(distPivot);
    g.add(proxPivot);
    fingers.push({ prox: proxPivot, dist: distPivot, baseSpread: spec.spread });
  }

  const thumbProxPivot = new THREE.Group();
  thumbProxPivot.position.set(-opts.side * 0.032 * s, -0.009 * s, 0.012 * s);

  const thumbProx = new THREE.Mesh(proxPhalanxGeo, opts.fingerMat);
  thumbProx.scale.set(1.12, 0.84, 1.12);
  thumbProx.position.y = -0.01 * s;
  thumbProxPivot.add(thumbProx);

  const thumbDistPivot = new THREE.Group();
  thumbDistPivot.position.y = -0.02 * s;

  const thumbDist = new THREE.Mesh(distPhalanxGeo, opts.fingerMat);
  thumbDist.scale.set(1.08, 0.84, 1.08);
  thumbDist.position.y = -0.008 * s;
  thumbDistPivot.add(thumbDist);

  thumbProxPivot.add(thumbDistPivot);
  g.add(thumbProxPivot);

  const thumb: FingerBonePair = {
    prox: thumbProxPivot,
    dist: thumbDistPivot,
    baseSpread: 0.65,
  };

  const setPose = (gripCurl: number, spread = 1.0) => {
    const c = THREE.MathUtils.clamp(gripCurl, 0, 1.15);
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      f.prox.rotation.set(0.22 + c * 0.82, 0, opts.side * f.baseSpread * spread);
      f.dist.rotation.x = 0.28 + c * 0.96;
    }
    thumb.prox.rotation.set(0.38 + c * 0.42, 0, opts.side * (0.68 - c * 0.14));
    thumb.dist.rotation.set(0.28 + c * 0.62, 0, -opts.side * 0.34);
  };

  setPose(initCurl, 1.0);
  const rig: HandRigHandle = { group: g, fingers, thumb, setPose };
  g.userData.handRig = rig;
  return rig;
}

export function buildSculptedHandGroup(opts: SculptedHandOptions): THREE.Group {
  return buildArticulatedHandRig(opts).group;
}

/**
 * Builds Theron's Legendary Carved Gold & Forged Steel Paladin Sword (replaces hammer).
 */
export function buildLegendaryPaladinSword(
  steelMat: THREE.Material,
  darkSteelMat: THREE.Material,
  goldMat: THREE.Material,
  leatherMat: THREE.Material,
  holyGlowMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  castShadows: boolean
): THREE.Group {
  const sword = new THREE.Group();

  // Contoured Leather Grip & Sunburst Pommel
  const gripGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.28, 10));
  const grip = new THREE.Mesh(gripGeo, leatherMat);
  grip.position.set(0, 0.02, 0);
  sword.add(grip);

  const pommelGeo = trackGeo(new THREE.OctahedronGeometry(0.056, 1));
  const pommel = new THREE.Mesh(pommelGeo, goldMat);
  pommel.position.set(0, -0.145, 0);
  pommel.scale.set(1.1, 1.25, 0.72);
  sword.add(pommel);

  const pommelGemGeo = trackGeo(new THREE.OctahedronGeometry(0.024, 0));
  const pommelGem = new THREE.Mesh(pommelGemGeo, holyGlowMat);
  pommelGem.position.set(0, -0.145, 0.032);
  sword.add(pommelGem);

  // Winged Cathedral Crossguard
  const guardShape = new THREE.Shape();
  guardShape.moveTo(0, 0.045);
  guardShape.quadraticCurveTo(0.11, 0.025, 0.24, 0.088);
  guardShape.quadraticCurveTo(0.19, 0.005, 0.14, -0.022);
  guardShape.lineTo(0.038, -0.036);
  guardShape.lineTo(-0.038, -0.036);
  guardShape.lineTo(-0.14, -0.022);
  guardShape.quadraticCurveTo(-0.19, 0.005, -0.24, 0.088);
  guardShape.quadraticCurveTo(-0.11, 0.025, 0, 0.045);
  const guardGeo = trackGeo(
    new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.046,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    })
  );
  guardGeo.center();
  const guard = new THREE.Mesh(guardGeo, goldMat);
  guard.position.set(0, 0.18, 0);
  sword.add(guard);

  const guardGem = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.044, 0)),
    holyGlowMat
  );
  guardGem.position.set(0, 0.185, 0.028);
  guardGem.scale.set(0.95, 1.25, 0.55);
  sword.add(guardGem);

  // Tapered Broad Forged Blade + Dark Fuller + Glowing Holy Runic Channel
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.072, 0);
  bladeShape.lineTo(-0.068, 0.25);
  bladeShape.quadraticCurveTo(-0.062, 0.72, -0.046, 0.98);
  bladeShape.lineTo(0, 1.18);
  bladeShape.lineTo(0.046, 0.98);
  bladeShape.quadraticCurveTo(0.062, 0.72, 0.068, 0.25);
  bladeShape.lineTo(0.072, 0);
  bladeShape.closePath();

  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.011,
      bevelSize: 0.014,
      bevelSegments: 2,
    })
  );
  bladeGeo.translate(0, 0, -0.012);
  const blade = new THREE.Mesh(bladeGeo, steelMat);
  blade.position.set(0, 0.19, 0);
  sword.add(blade);

  const fullerGeo = trackGeo(new THREE.CapsuleGeometry(0.016, 0.78, 4, 8));
  const fuller = new THREE.Mesh(fullerGeo, darkSteelMat);
  fuller.scale.set(1.3, 1.0, 0.55);
  fuller.position.set(0, 0.64, 0);
  sword.add(fuller);

  const runeChannelGeo = trackGeo(new THREE.CapsuleGeometry(0.008, 0.66, 3, 6));
  const runeChannel = new THREE.Mesh(runeChannelGeo, holyGlowMat);
  runeChannel.position.set(0, 0.63, 0);
  runeChannel.scale.set(1.15, 1.0, 1.25);
  sword.add(runeChannel);

  if (castShadows) {
    sword.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
      }
    });
  }
  return sword;
}

/**
 * Builds a Medieval Kite Shield with Raised Gold Border, Central Boss, and Embossed Lion/Dragon Crest.
 */
export function buildMedievalCrestedShield(
  plateMat: THREE.Material,
  trimMat: THREE.Material,
  crestMat: THREE.Material,
  glowMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  castShadows: boolean,
  scale = 1.0
): THREE.Group {
  const shield = new THREE.Group();

  const kiteShape = (w: number, h: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, h * 0.48);
    sh.quadraticCurveTo(w * 0.44, h * 0.48, w * 0.48, h * 0.25);
    sh.bezierCurveTo(w * 0.48, -h * 0.08, w * 0.26, -h * 0.42, 0, -h * 0.6);
    sh.bezierCurveTo(-w * 0.26, -h * 0.42, -w * 0.48, -h * 0.08, -w * 0.48, h * 0.25);
    sh.quadraticCurveTo(-w * 0.44, h * 0.48, 0, h * 0.48);
    return sh;
  };

  const rimGeo = trackGeo(
    new THREE.ExtrudeGeometry(kiteShape(0.68 * scale, 1.02 * scale), {
      depth: 0.028 * scale,
      bevelEnabled: true,
      bevelThickness: 0.014 * scale,
      bevelSize: 0.014 * scale,
      bevelSegments: 2,
    })
  );
  rimGeo.center();
  const bodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(kiteShape(0.58 * scale, 0.9 * scale), {
      depth: 0.036 * scale,
      bevelEnabled: true,
      bevelThickness: 0.012 * scale,
      bevelSize: 0.012 * scale,
      bevelSegments: 2,
    })
  );
  bodyGeo.center();

  const rim = new THREE.Mesh(rimGeo, trimMat);
  rim.position.set(0, 0, -0.008 * scale);
  const face = new THREE.Mesh(bodyGeo, plateMat);
  face.position.set(0, 0, 0.012 * scale);
  shield.add(rim, face);

  // Embossed Heraldic Crest (Winged Lion / Sun Emblem)
  const crestShape = new THREE.Shape();
  crestShape.moveTo(0, 0.16);
  crestShape.lineTo(0.055, 0.08);
  crestShape.lineTo(0.145, 0.115);
  crestShape.lineTo(0.09, 0.01);
  crestShape.lineTo(0.115, -0.1);
  crestShape.lineTo(0.04, -0.06);
  crestShape.lineTo(0, -0.18);
  crestShape.lineTo(-0.04, -0.06);
  crestShape.lineTo(-0.115, -0.1);
  crestShape.lineTo(-0.09, 0.01);
  crestShape.lineTo(-0.145, 0.115);
  crestShape.lineTo(-0.055, 0.08);
  crestShape.closePath();

  const crestGeo = trackGeo(
    new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.02 * scale,
      bevelEnabled: true,
      bevelThickness: 0.006 * scale,
      bevelSize: 0.006 * scale,
      bevelSegments: 2,
    })
  );
  crestGeo.center();
  const crest = new THREE.Mesh(crestGeo, crestMat);
  crest.position.set(0, 0.05 * scale, 0.046 * scale);
  crest.scale.setScalar(scale * 1.1);
  shield.add(crest);

  const ring = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.14 * scale, 0.016 * scale, 6, 18)),
    trimMat
  );
  ring.position.set(0, 0.05 * scale, 0.042 * scale);
  shield.add(ring);

  const gem = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.048 * scale, 0)),
    glowMat
  );
  gem.position.set(0, 0.05 * scale, 0.062 * scale);
  gem.scale.set(0.95, 1.25, 0.55);
  shield.add(gem);

  if (castShadows) {
    shield.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
      }
    });
  }
  return shield;
}

export interface DynamicEquipmentHooks {
  head: THREE.Group;
  torsoPivot: THREE.Group;
  leftForearm: THREE.Group;
  weaponPivot: THREE.Group;
  armorMats?: THREE.MeshStandardMaterial[];
  trimMats?: THREE.MeshStandardMaterial[];
  weaponGlowMats?: THREE.MeshStandardMaterial[];
  bootTrimMats?: THREE.MeshStandardMaterial[];
  baseTrimHex: number;
  baseWeaponGlowHex: number;
  helmStyle?: 'warrior_crown' | 'paladin_crown' | 'ranger_circlet' | 'sorcerer_horns' | 'assassin_crest';
  helmScale?: number;
  helmOffsetY?: number;
  hasNativeShield?: boolean;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  castShadows: boolean;
}

/**
 * Attaches real-time 3D equipment sockets (Armored War Helm, Amulet Medallion,
 * Orbiting Relic Crystal, Optional Left-Arm Shield, Weapon Enchantment Aura & Rarity Trim)
 * returning an applyLoadout(loadout) function for live updates in Lobby & Combat.
 */
export function attachHeroEquipmentVisuals(
  hooks: DynamicEquipmentHooks
): (loadout: HeroVisualLoadout | null) => void {
  const trimDynamicMat = hooks.trackMat(
    new THREE.MeshStandardMaterial({
      color: hooks.baseTrimHex,
      roughness: 0.24,
      metalness: 0.86,
      emissive: new THREE.Color(hooks.baseTrimHex),
      emissiveIntensity: 0.16,
    })
  );
  const darkMetalDynamicMat = hooks.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2230,
      roughness: 0.28,
      metalness: 0.84,
    })
  );
  const gemDynamicMat = hooks.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0e2f6,
      emissive: new THREE.Color(hooks.baseWeaponGlowHex),
      emissiveIntensity: 1.35,
      roughness: 0.16,
      metalness: 0.28,
    })
  );

  // 1. Equipped Helm / Armored War-Crown Overlay (visible ONLY when helm slot is equipped)
  const helmOverlay = new THREE.Group();
  const hScale = hooks.helmScale ?? 1.0;
  helmOverlay.position.set(0, hooks.helmOffsetY ?? 0.04, 0);
  helmOverlay.scale.setScalar(hScale);
  helmOverlay.visible = false;

  const browBandGeo = hooks.trackGeo(
    new THREE.TorusGeometry(0.114, 0.015, 6, 18, Math.PI * 1.45)
  );
  const browBand = new THREE.Mesh(browBandGeo, trimDynamicMat);
  browBand.position.set(0, 0.056, 0.008);
  browBand.rotation.set(Math.PI * 0.45, 0, Math.PI * 0.275);
  helmOverlay.add(browBand);

  const helmCrestGeo = hooks.trackGeo(new THREE.ConeGeometry(0.022, 0.11, 6));
  const helmCrest = new THREE.Mesh(helmCrestGeo, trimDynamicMat);
  helmCrest.position.set(0, 0.135, 0.045);
  helmCrest.rotation.x = 0.28;
  helmOverlay.add(helmCrest);

  const helmGem = new THREE.Mesh(
    hooks.trackGeo(new THREE.OctahedronGeometry(0.022, 0)),
    gemDynamicMat
  );
  helmGem.position.set(0, 0.078, 0.118);
  helmGem.scale.set(0.85, 1.25, 0.65);
  helmOverlay.add(helmGem);

  // Full sculpted open-face armored brow & cheek plates when helm subType === 'helmet'
  const heavyHelmPlateGroup = new THREE.Group();
  const crownCapGeo = hooks.trackGeo(
    new THREE.SphereGeometry(0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.46)
  );
  const crownCap = new THREE.Mesh(crownCapGeo, darkMetalDynamicMat);
  crownCap.position.set(0, 0.036, -0.004);
  crownCap.rotation.x = -0.18;
  heavyHelmPlateGroup.add(crownCap);

  const cheekPlateShape = new THREE.Shape();
  cheekPlateShape.moveTo(0, 0.045);
  cheekPlateShape.lineTo(0.038, 0.015);
  cheekPlateShape.lineTo(0.024, -0.068);
  cheekPlateShape.lineTo(-0.015, -0.045);
  cheekPlateShape.closePath();
  const cheekPlateGeo = hooks.trackGeo(
    new THREE.ExtrudeGeometry(cheekPlateShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
    })
  );
  for (const side of [-1, 1] as const) {
    const cp = new THREE.Mesh(cheekPlateGeo, darkMetalDynamicMat);
    cp.position.set(side * 0.096, 0.015, 0.032);
    cp.rotation.y = side * 1.15;
    cp.scale.x = side;
    heavyHelmPlateGroup.add(cp);
  }
  helmOverlay.add(heavyHelmPlateGroup);
  hooks.head.add(helmOverlay);

  // 2. Equipped Chest Amulet Pendant (visible ONLY when amulet slot is equipped)
  const amuletGroup = new THREE.Group();
  amuletGroup.position.set(0, 0.44, 0.158);
  amuletGroup.visible = false;
  const amuletFrame = new THREE.Mesh(
    hooks.trackGeo(new THREE.TorusGeometry(0.042, 0.009, 6, 14)),
    trimDynamicMat
  );
  const amuletCore = new THREE.Mesh(
    hooks.trackGeo(new THREE.OctahedronGeometry(0.028, 0)),
    gemDynamicMat
  );
  amuletCore.scale.set(0.95, 1.3, 0.55);
  amuletGroup.add(amuletFrame, amuletCore);
  hooks.torsoPivot.add(amuletGroup);

  // 3. Equipped Relic Talisman Shard over Left Shoulder (visible ONLY when relic slot is equipped)
  const relicGroup = new THREE.Group();
  relicGroup.position.set(-0.36, 0.72, -0.14);
  relicGroup.visible = false;
  const relicRing = new THREE.Mesh(
    hooks.trackGeo(new THREE.TorusGeometry(0.085, 0.01, 6, 18)),
    trimDynamicMat
  );
  relicRing.rotation.x = 0.55;
  const relicShard = new THREE.Mesh(
    hooks.trackGeo(new THREE.OctahedronGeometry(0.056, 0)),
    gemDynamicMat
  );
  relicShard.scale.set(0.75, 1.45, 0.75);
  relicGroup.add(relicRing, relicShard);
  hooks.torsoPivot.add(relicGroup);

  // 4. Optional Equipped Offhand Shield (when armor.subType === 'shield' on heroes without a native shield)
  let equippedShieldAddon: THREE.Group | null = null;
  if (!hooks.hasNativeShield) {
    equippedShieldAddon = buildMedievalCrestedShield(
      darkMetalDynamicMat,
      trimDynamicMat,
      trimDynamicMat,
      gemDynamicMat,
      hooks.trackGeo,
      hooks.castShadows,
      0.72
    );
    equippedShieldAddon.position.set(-0.11, -0.18, 0.11);
    equippedShieldAddon.rotation.set(0.08, -0.62, 0.08);
    equippedShieldAddon.visible = false;
    hooks.leftForearm.add(equippedShieldAddon);
  }

  // 5. Equipped Weapon Enchantment Collar Ring on weaponPivot
  const weaponAuraRing = new THREE.Mesh(
    hooks.trackGeo(new THREE.TorusGeometry(0.085, 0.012, 6, 16)),
    gemDynamicMat
  );
  weaponAuraRing.position.set(0, 0.06, 0.22);
  weaponAuraRing.visible = false;
  hooks.weaponPivot.add(weaponAuraRing);

  const tmpColor = new THREE.Color();
  const baseTrimColor = new THREE.Color(hooks.baseTrimHex);
  const baseWeaponGlowColor = new THREE.Color(hooks.baseWeaponGlowHex);

  return (loadout: HeroVisualLoadout | null) => {
    if (!loadout) {
      helmOverlay.visible = false;
      amuletGroup.visible = false;
      relicGroup.visible = false;
      if (equippedShieldAddon) equippedShieldAddon.visible = false;
      weaponAuraRing.visible = false;
      if (hooks.trimMats) {
        for (let i = 0; i < hooks.trimMats.length; i++) {
          hooks.trimMats[i].color.copy(baseTrimColor);
          hooks.trimMats[i].emissive.setHex(0x000000);
          hooks.trimMats[i].emissiveIntensity = 0;
        }
      }
      if (hooks.weaponGlowMats) {
        for (let i = 0; i < hooks.weaponGlowMats.length; i++) {
          hooks.weaponGlowMats[i].emissive.copy(baseWeaponGlowColor);
        }
      }
      return;
    }

    // Helm Slot
    if (loadout.helm) {
      helmOverlay.visible = true;
      heavyHelmPlateGroup.visible = loadout.helm.subType === 'helmet';
      tmpColor.setHex(loadout.helm.rarityHex);
      trimDynamicMat.color.copy(baseTrimColor).lerp(tmpColor, 0.55);
      trimDynamicMat.emissive.copy(tmpColor);
      trimDynamicMat.emissiveIntensity = 0.2 + loadout.helm.rarityOrder * 0.08;
      gemDynamicMat.emissive.copy(tmpColor);
      gemDynamicMat.emissiveIntensity = 1.6 + loadout.helm.rarityOrder * 0.22;
    } else {
      helmOverlay.visible = false;
    }

    // Armor Slot & Trim Tint + Optional Shield
    if (loadout.armor) {
      if (loadout.armor.rarityOrder >= 2) {
        tmpColor.setHex(loadout.armor.rarityHex);
        const blend = Math.min(0.6, 0.18 + (loadout.armor.rarityOrder - 1) * 0.08);
        if (hooks.trimMats) {
          for (let i = 0; i < hooks.trimMats.length; i++) {
            hooks.trimMats[i].color.copy(baseTrimColor).lerp(tmpColor, blend);
            hooks.trimMats[i].emissive.copy(tmpColor);
            hooks.trimMats[i].emissiveIntensity =
              loadout.armor.rarityOrder >= 4 ? 0.18 + (loadout.armor.rarityOrder - 3) * 0.08 : 0.04;
          }
        }
      } else if (hooks.trimMats) {
        for (let i = 0; i < hooks.trimMats.length; i++) {
          hooks.trimMats[i].color.copy(baseTrimColor);
          hooks.trimMats[i].emissive.setHex(0x000000);
          hooks.trimMats[i].emissiveIntensity = 0;
        }
      }
      if (equippedShieldAddon) {
        equippedShieldAddon.visible = loadout.armor.subType === 'shield';
      }
    } else {
      if (hooks.trimMats) {
        for (let i = 0; i < hooks.trimMats.length; i++) {
          hooks.trimMats[i].color.copy(baseTrimColor);
          hooks.trimMats[i].emissive.setHex(0x000000);
          hooks.trimMats[i].emissiveIntensity = 0;
        }
      }
      if (equippedShieldAddon) {
        equippedShieldAddon.visible = false;
      }
    }

    // Boots Slot Accent
    if (loadout.boots && hooks.bootTrimMats) {
      tmpColor.setHex(loadout.boots.rarityHex);
      for (let i = 0; i < hooks.bootTrimMats.length; i++) {
        hooks.bootTrimMats[i].emissive.copy(tmpColor);
        hooks.bootTrimMats[i].emissiveIntensity = 0.14 + loadout.boots.rarityOrder * 0.06;
      }
    } else if (hooks.bootTrimMats) {
      for (let i = 0; i < hooks.bootTrimMats.length; i++) {
        hooks.bootTrimMats[i].emissive.setHex(0x000000);
        hooks.bootTrimMats[i].emissiveIntensity = 0;
      }
    }

    // Weapon Slot & Enchantment Glow
    if (loadout.weapon) {
      const targetHex = loadout.weapon.enchantmentHex ?? loadout.weapon.rarityHex;
      tmpColor.setHex(targetHex);
      if (hooks.weaponGlowMats) {
        const wBlend = loadout.weapon.enchantmentHex ? 0.85 : 0.48;
        for (let i = 0; i < hooks.weaponGlowMats.length; i++) {
          hooks.weaponGlowMats[i].emissive.copy(baseWeaponGlowColor).lerp(tmpColor, wBlend);
        }
      }
      weaponAuraRing.visible =
        Boolean(loadout.weapon.enchantmentHex) || loadout.weapon.rarityOrder >= 4;
      gemDynamicMat.emissive.copy(tmpColor);
    } else {
      if (hooks.weaponGlowMats) {
        for (let i = 0; i < hooks.weaponGlowMats.length; i++) {
          hooks.weaponGlowMats[i].emissive.copy(baseWeaponGlowColor);
        }
      }
      weaponAuraRing.visible = false;
    }

    // Amulet Slot
    if (loadout.amulet) {
      amuletGroup.visible = true;
      tmpColor.setHex(loadout.amulet.rarityHex);
      gemDynamicMat.emissive.copy(tmpColor);
      gemDynamicMat.emissiveIntensity = 1.9 + loadout.amulet.rarityOrder * 0.25;
    } else {
      amuletGroup.visible = false;
    }

    // Relic Slot
    if (loadout.relic) {
      relicGroup.visible = true;
      tmpColor.setHex(loadout.relic.rarityHex);
      gemDynamicMat.emissive.copy(tmpColor);
      gemDynamicMat.emissiveIntensity = 2.0 + loadout.relic.rarityOrder * 0.25;
    } else {
      relicGroup.visible = false;
    }
  };
}
