import * as THREE from 'three';
import { ENCHANTMENT_COLORS, RARITY_META } from '../../data/equipment';
import {
  EquipmentItem,
  EquipmentSlot,
  EquipmentSubType,
  EquippedLoadout,
  ItemRarity,
} from '../../types/game';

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
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeDeterministicRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createAnatomySkinMaps(
  preset: SkinTonePreset,
  anisotropy: number,
  isMobileEco: boolean
): AnatomySkinMaps {
  const res = isMobileEco ? 128 : 256;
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
      top: '#e2ab8a',
      mid: '#ce916e',
      shadow: '#9b6247',
      flush: 'rgba(186, 72, 58, 0.16)',
    },
    paladin: {
      top: '#eac09d',
      mid: '#d5a079',
      shadow: '#a87452',
      flush: 'rgba(194, 88, 66, 0.14)',
    },
    elven: {
      top: '#f2d9cb',
      mid: '#e3bfb0',
      shadow: '#b88f84',
      flush: 'rgba(210, 118, 130, 0.14)',
    },
    gaunt: {
      top: '#c7b8c9',
      mid: '#a899b0',
      shadow: '#6e5e7d',
      flush: 'rgba(126, 86, 152, 0.16)',
    },
    assassin: {
      top: '#cfa28a',
      mid: '#b08069',
      shadow: '#734a3e',
      flush: 'rgba(155, 62, 62, 0.15)',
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
  const poreCount = isMobileEco ? 360 : 920;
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

  const roughnessMap = new THREE.CanvasTexture(rCan);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAniso;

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

export interface SculptedHumanHeadOptions {
  width?: number;
  height?: number;
  depth?: number;
  jawWidth?: number; // 0.72 feminine/gaunt .. 1.04 square warrior
  cheekHollow?: number; // 0..1
  browProminence?: number; // 0.6..1.35
  noseProminence?: number; // 0.7..1.3
  isMobileEco?: boolean;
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
  const segW = opts.isMobileEco ? 20 : 30;
  const segH = opts.isMobileEco ? 16 : 24;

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
      z -= Math.pow(-uz, 1.3) * d * 0.14 * Math.max(0, 1 - Math.abs(uy) * 0.6);
    }
    if (uy > 0.1 && Math.abs(ux) > 0.65 && uz > 0) {
      x *= 0.93;
    }

    // 2. Jaw taper & strong chin toward lower face
    if (uy < -0.1) {
      const lowerT = Math.min(1, (-uy - 0.1) / 0.85);
      const widthScale = THREE.MathUtils.lerp(1.0, jawWidth * 0.66, lowerT * 0.92);
      x *= widthScale;
      // Subtle cheek hollow under cheekbones
      if (uz > 0.1 && Math.abs(ux) > 0.35 && uy > -0.55) {
        x *= 1 - cheekHollow * 0.11 * Math.sin(lowerT * Math.PI);
      }
      // Chin projection & jaw bottom flattening
      if (uz > 0.35 && Math.abs(ux) < 0.45 && uy < -0.5) {
        const chinFactor = (1 - Math.abs(ux) / 0.45) * Math.min(1, (-uy - 0.5) / 0.45);
        z += chinFactor * d * 0.15;
      }
    }

    // 3. Facial landmarks on anterior hemisphere (uz > 0.25)
    if (uz > 0.2) {
      const frontBlend = Math.min(1, (uz - 0.2) / 0.65);

      // Brow ridge (supraorbital arch)
      const browDist = Math.abs(uy - 0.28);
      if (browDist < 0.2 && Math.abs(ux) < 0.68) {
        const arch = (1 - browDist / 0.2) * (1 - Math.pow(Math.abs(ux) / 0.68, 2));
        z += arch * d * 0.085 * browProm * frontBlend;
      }

      // Recessed orbital eye sockets
      const eyeX = Math.abs(ux) - 0.34;
      const eyeY = uy - 0.12;
      const eyeDist = Math.hypot(eyeX * 1.45, eyeY * 2.2);
      if (eyeDist < 0.28) {
        const socket = 1 - eyeDist / 0.28;
        z -= socket * socket * d * 0.11 * frontBlend;
      }

      // Prominent cheekbones
      const cheekX = Math.abs(ux) - 0.52;
      const cheekY = uy + 0.06;
      const cheekDist = Math.hypot(cheekX * 1.5, cheekY * 1.9);
      if (cheekDist < 0.34) {
        const cb = 1 - cheekDist / 0.34;
        z += cb * d * 0.085 * frontBlend;
        x += Math.sign(ux) * cb * w * 0.065 * frontBlend;
      }

      // Contoured Nasal Bridge + Nasal Tip + Alar Wings
      if (Math.abs(ux) < 0.2 && uy > -0.22 && uy < 0.32) {
        const bridgeProfile =
          uy > 0
            ? 1 - Math.abs(uy - 0.05) / 0.28
            : Math.max(0, 1 - Math.abs(uy + 0.08) / 0.16);
        const noseSide = 1 - Math.abs(ux) / 0.2;
        const tipBoost = Math.exp(-Math.pow((uy + 0.08) / 0.09, 2)) * 1.35;
        z +=
          (bridgeProfile * 0.12 + tipBoost * 0.11) *
          noseSide *
          noseSide *
          d *
          noseProm *
          frontBlend;
      }

      // Upper & lower lips + subtle mouth cleft
      if (Math.abs(ux) < 0.26 && uy > -0.46 && uy < -0.18) {
        const lipW = 1 - Math.pow(Math.abs(ux) / 0.26, 2);
        const upperLip = Math.exp(-Math.pow((uy + 0.26) / 0.045, 2));
        const lowerLip = Math.exp(-Math.pow((uy + 0.36) / 0.05, 2));
        const cleft = Math.exp(-Math.pow((uy + 0.31) / 0.022, 2));
        z += (upperLip * 0.068 + lowerLip * 0.062 - cleft * 0.036) * lipW * d * frontBlend;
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

  const segR = opts.isMobileEco ? 12 : 18;
  const segH = opts.isMobileEco ? 10 : 16;

  const geo = new THREE.CylinderGeometry(1, 1, len, segR, segH, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const rawZ = pos.getZ(i);
    const radialLen = Math.hypot(rawX, rawZ);
    // t = 0 at top joint, 1 at bottom joint
    const t = THREE.MathUtils.clamp((len * 0.5 - rawY) / len, 0, 1);
    if (radialLen < 1e-4) continue;

    const angle = Math.atan2(rawX, rawZ);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    let r =
      t < 0.45
        ? THREE.MathUtils.lerp(rTop, rMid, t / 0.45)
        : THREE.MathUtils.lerp(rMid, rBot, (t - 0.45) / 0.55);

    // Subtle organic joint rounding at ends
    if (t < 0.08) r *= 0.88 + (t / 0.08) * 0.12;
    if (t > 0.92) r *= 0.9 + ((1 - t) / 0.08) * 0.1;

    let x = sinA * r * radialLen;
    let z = cosA * r * radialLen;

    if (radialLen > 0.5) {
      if (part === 'thigh') {
        // Quadriceps anterior curve + teardrop vastus medialis above knee
        const quad = Math.exp(-Math.pow((t - 0.36) / 0.28, 2));
        if (cosA > 0) z += quad * rTop * 0.22 * tone * cosA;
        // Hamstring posterior sweep
        const ham = Math.exp(-Math.pow((t - 0.4) / 0.25, 2));
        if (cosA < 0) z += ham * rTop * 0.14 * tone * cosA;
        // Slight lateral IT-band flattening
        x *= 0.92;
        z *= 1.08;
      } else if (part === 'shin') {
        // High gastrocnemius calf belly on posterior-upper shin (t ~ 0.28)
        const calfBelly = Math.exp(-Math.pow((t - 0.28) / 0.18, 2));
        if (cosA < 0) {
          z += calfBelly * rTop * 0.34 * tone * cosA;
          x *= 1 + calfBelly * 0.12 * tone;
        }
        // Defined anterior tibia ridge
        if (cosA > 0.4) {
          z += (1 - t * 0.4) * rTop * 0.08 * cosA;
        }
        // Slender Achilles taper near ankle (t > 0.72)
        if (t > 0.72) {
          const ankleK = (t - 0.72) / 0.28;
          x *= 1 - ankleK * 0.18;
        }
      } else if (part === 'upper_arm') {
        // Deltoid cap near shoulder (t ~ 0.16)
        const deltoid = Math.exp(-Math.pow((t - 0.16) / 0.15, 2));
        x += Math.sign(sinA) * deltoid * rTop * 0.16 * tone * Math.abs(sinA);
        // Bicep anterior belly (t ~ 0.52) & tricep posterior horseshoe
        const bicep = Math.exp(-Math.pow((t - 0.52) / 0.22, 2));
        if (cosA > 0) z += bicep * rTop * 0.18 * tone * cosA;
        if (cosA < 0) z += bicep * rTop * 0.14 * tone * cosA;
      } else {
        // Forearm brachioradialis bulge near elbow (t ~ 0.24) tapering to oval wrist
        const flex = Math.exp(-Math.pow((t - 0.24) / 0.2, 2));
        x *= 1.06 + flex * 0.12 * tone;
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

export interface DetailedHumanEyesOptions {
  eyeOffsetX?: number;
  eyeOffsetY?: number;
  eyeOffsetZ?: number;
  eyeScale?: number;
  irisColor?: number;
  irisEmissive?: number;
  irisEmissiveIntensity?: number;
  browColor?: number;
  skinMat: THREE.Material;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  eyebrowArchTilt?: number;
  includeEyelashes?: boolean;
  elvenEars?: boolean;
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

  const grad = ctx.createRadialGradient(cx, cy, rad * 0.18, cx, cy, rad);
  grad.addColorStop(0, '#040509');
  grad.addColorStop(0.28, '#040509');
  grad.addColorStop(0.34, `#${lightCol.getHexString()}`);
  grad.addColorStop(0.68, `#${col.getHexString()}`);
  grad.addColorStop(0.92, `#${darkCol.getHexString()}`);
  grad.addColorStop(1, '#07090f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fibers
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

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Adds anatomically recessed 3D sclera globes, spherical textured iris/cornea domes,
 * curved upper & lower sculpted eyelids, tapered contoured eyebrows, and human/elven ears.
 */
export function buildDetailedHumanEyesAndEars(
  head: THREE.Group,
  opts: DetailedHumanEyesOptions
): void {
  const ex = opts.eyeOffsetX ?? 0.035;
  const ey = opts.eyeOffsetY ?? 0.052;
  const ez = opts.eyeOffsetZ ?? 0.094;
  const sc = opts.eyeScale ?? 1.0;

  const scleraGeo = opts.trackGeo(new THREE.SphereGeometry(0.0135 * sc, 12, 10));
  // Spherical forward cornea/iris dome (no flat circle stickers!)
  const corneaGeo = opts.trackGeo(
    new THREE.SphereGeometry(0.0086 * sc, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.42)
  );
  corneaGeo.rotateX(Math.PI / 2);

  const upperLidGeo = opts.trackGeo(
    new THREE.TorusGeometry(0.0142 * sc, 0.0033 * sc, 6, 12, Math.PI * 0.96)
  );
  const lowerLidGeo = opts.trackGeo(
    new THREE.TorusGeometry(0.0136 * sc, 0.0022 * sc, 5, 10, Math.PI * 0.85)
  );

  const browCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.016 * sc, -0.002 * sc, 0.002 * sc),
    new THREE.Vector3(-0.003 * sc, 0.0035 * sc, 0.004 * sc),
    new THREE.Vector3(0.014 * sc, -0.0015 * sc, 0.0),
  ]);
  const browGeo = opts.trackGeo(new THREE.TubeGeometry(browCurve, 8, 0.0036 * sc, 6, false));

  const scleraMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xece8e1,
      roughness: 0.24,
      metalness: 0.0,
    })
  );
  const irisTex = createProceduralIrisTexture(opts.irisColor ?? 0x3b82f6);
  const irisMat = opts.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: irisTex,
      emissive: opts.irisEmissive ?? 0x000000,
      emissiveIntensity: opts.irisEmissiveIntensity ?? 0,
      roughness: 0.14,
      metalness: 0.08,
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
      roughness: 0.85,
      metalness: 0.05,
    })
  );

  for (const side of [-1, 1] as const) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * ex, ey, ez);
    eyeGroup.rotation.y = side * 0.15;

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.16, 0.66, 0.66);
    eyeGroup.add(sclera);

    const irisDome = new THREE.Mesh(corneaGeo, irisMat);
    irisDome.position.set(0, 0, 0.0015 * sc);
    irisDome.scale.set(0.95, 0.95, 1.05);
    eyeGroup.add(irisDome);

    // Upper & Lower sculpted eyelids curving around eyeball
    const upperLid = new THREE.Mesh(upperLidGeo, opts.skinMat);
    upperLid.position.set(0, 0.0015 * sc, 0.0022 * sc);
    upperLid.rotation.set(0.28, 0, 0.06);
    eyeGroup.add(upperLid);

    const lowerLid = new THREE.Mesh(lowerLidGeo, opts.skinMat);
    lowerLid.position.set(0, -0.002 * sc, 0.0018 * sc);
    lowerLid.rotation.set(-0.22, 0, Math.PI + 0.24);
    eyeGroup.add(lowerLid);

    if (opts.includeEyelashes) {
      const lash = new THREE.Mesh(upperLidGeo, browMat);
      lash.position.set(0, 0.003 * sc, 0.0035 * sc);
      lash.scale.setScalar(1.03);
      eyeGroup.add(lash);
    }

    head.add(eyeGroup);

    // Sculpted Contoured Eyebrow Arch
    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side * (ex + 0.001), ey + 0.0165 * sc, ez + 0.004);
    brow.scale.x = side;
    brow.rotation.set(0.14, side * 0.16, side * (opts.eyebrowArchTilt ?? -0.18));
    head.add(brow);
  }

  // Sculpted Human or Elven Ears framing the head
  const earShape = new THREE.Shape();
  if (opts.elvenEars) {
    earShape.moveTo(0, -0.022);
    earShape.quadraticCurveTo(0.022, -0.014, 0.044, 0.016);
    earShape.quadraticCurveTo(0.068, 0.042, 0.088, 0.058);
    earShape.quadraticCurveTo(0.045, 0.038, 0.018, 0.026);
    earShape.quadraticCurveTo(0, 0.016, 0, -0.022);
  } else {
    earShape.moveTo(0, -0.022);
    earShape.quadraticCurveTo(0.016, -0.022, 0.022, -0.004);
    earShape.quadraticCurveTo(0.024, 0.02, 0.012, 0.026);
    earShape.quadraticCurveTo(0.0, 0.02, 0, -0.022);
  }
  const earGeo = opts.trackGeo(
    new THREE.ExtrudeGeometry(earShape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    })
  );
  earGeo.center();

  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, opts.skinMat);
    ear.position.set(side * (ex * 2.55), ey - 0.008, -0.002);
    ear.scale.x = side;
    ear.rotation.set(0.06, -side * (opts.elvenEars ? 0.55 : 0.72), side * 0.08);
    head.add(ear);
  }
}

export interface SculptedHandOptions {
  palmMat: THREE.Material;
  fingerMat: THREE.Material;
  knuckleMat: THREE.Material;
  scale?: number;
  side: -1 | 1;
  gripCurl?: number; // 0.25 open .. 1.0 closed fist
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
}

/**
 * Builds an anatomically correct 5-finger articulated hand / armored gauntlet:
 * beveled metacarpal palm, knuckle plate ridge, 2-segment angled thumb, and
 * 4 individually proportioned 2-phalanx curved fingers (index, middle, ring, pinky).
 */
export function buildSculptedHandGroup(opts: SculptedHandOptions): THREE.Group {
  const g = new THREE.Group();
  const s = opts.scale ?? 1.0;
  const curl = opts.gripCurl ?? 0.65;

  // Sculpted beveled metacarpal palm
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.026 * s, 0.026 * s);
  palmShape.lineTo(0.026 * s, 0.026 * s);
  palmShape.quadraticCurveTo(0.036 * s, -0.005 * s, 0.032 * s, -0.034 * s);
  palmShape.lineTo(-0.032 * s, -0.034 * s);
  palmShape.quadraticCurveTo(-0.036 * s, -0.005 * s, -0.026 * s, 0.026 * s);
  palmShape.closePath();

  const palmGeo = opts.trackGeo(
    new THREE.ExtrudeGeometry(palmShape, {
      depth: 0.018 * s,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.005 * s,
      bevelThickness: 0.005 * s,
    })
  );
  palmGeo.center();

  const proxPhalanxGeo = opts.trackGeo(
    new THREE.CylinderGeometry(0.0072 * s, 0.006 * s, 0.026 * s, 6)
  );
  const distPhalanxGeo = opts.trackGeo(
    new THREE.CylinderGeometry(0.0058 * s, 0.0044 * s, 0.02 * s, 6)
  );
  const knucklePlateGeo = opts.trackGeo(new THREE.OctahedronGeometry(0.01 * s, 0));

  const palm = new THREE.Mesh(palmGeo, opts.palmMat);
  g.add(palm);

  // 4-knuckle dorsal guard plates
  const fingerSpecs = [
    { x: -0.024, len: 0.95, spread: -0.08 }, // index / pinky depending on side
    { x: -0.008, len: 1.08, spread: -0.02 },
    { x: 0.009, len: 0.98, spread: 0.03 },
    { x: 0.025, len: 0.8, spread: 0.09 },
  ];

  for (let i = 0; i < fingerSpecs.length; i++) {
    const spec = fingerSpecs[i];
    const xPos = (opts.side === 1 ? spec.x : -spec.x) * s;

    const kn = new THREE.Mesh(knucklePlateGeo, opts.knuckleMat);
    kn.position.set(xPos, -0.032 * s, 0.012 * s);
    kn.scale.set(0.9, 0.72, 0.72);
    g.add(kn);

    // Proximal phalanx pivot
    const proxPivot = new THREE.Group();
    proxPivot.position.set(xPos, -0.034 * s, 0.002 * s);
    proxPivot.rotation.set(0.35 + curl * 0.72, 0, opts.side * spec.spread);

    const proxMesh = new THREE.Mesh(proxPhalanxGeo, opts.fingerMat);
    proxMesh.scale.set(1.0, spec.len, 1.0);
    proxMesh.position.y = -0.013 * s * spec.len;
    proxPivot.add(proxMesh);

    // Distal phalanx joint curling inward
    const distPivot = new THREE.Group();
    distPivot.position.y = -0.025 * s * spec.len;
    distPivot.rotation.x = 0.42 + curl * 0.85;

    const distMesh = new THREE.Mesh(distPhalanxGeo, opts.fingerMat);
    distMesh.scale.set(1.0, spec.len, 1.0);
    distMesh.position.y = -0.01 * s * spec.len;
    distPivot.add(distMesh);

    proxPivot.add(distPivot);
    g.add(proxPivot);
  }

  // 2-Segment Articulated Opposable Thumb
  const thumbProxPivot = new THREE.Group();
  thumbProxPivot.position.set(-opts.side * 0.032 * s, -0.01 * s, 0.012 * s);
  thumbProxPivot.rotation.set(0.45 + curl * 0.35, 0, opts.side * 0.65);

  const thumbProx = new THREE.Mesh(proxPhalanxGeo, opts.fingerMat);
  thumbProx.scale.set(1.12, 0.82, 1.12);
  thumbProx.position.y = -0.01 * s;
  thumbProxPivot.add(thumbProx);

  const thumbDistPivot = new THREE.Group();
  thumbDistPivot.position.y = -0.02 * s;
  thumbDistPivot.rotation.set(0.35 + curl * 0.55, 0, -opts.side * 0.32);

  const thumbDist = new THREE.Mesh(distPhalanxGeo, opts.fingerMat);
  thumbDist.scale.set(1.08, 0.82, 1.08);
  thumbDist.position.y = -0.008 * s;
  thumbDistPivot.add(thumbDist);

  thumbProxPivot.add(thumbDistPivot);
  g.add(thumbProxPivot);

  return g;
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
      color: 0xffffff,
      emissive: new THREE.Color(hooks.baseWeaponGlowHex),
      emissiveIntensity: 2.2,
      roughness: 0.14,
      metalness: 0.25,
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
