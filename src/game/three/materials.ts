import * as THREE from 'three';
import { CampaignChapterId, MapId } from '../../types/game';
import { createNormalMapFromHeightCanvas } from './pbrMaps';

/**
 * World coordinate conversion:
 * Engine arena is 2200x2200 units (center = 1100).
 * 1 Three.js meter = 32 engine units => 68.75m x 68.75m 3D arena.
 */
export const WORLD_SCALE = 1 / 32;
export const WORLD_HALF_PX = 1100;

let activeWorldHalfPx = WORLD_HALF_PX;

export function setActiveWorldSizePx(worldSizePx: number): void {
  const safe = Number.isFinite(worldSizePx) && worldSizePx >= 800 ? worldSizePx : 2200;
  activeWorldHalfPx = safe * 0.5;
}

export function resetActiveWorldSizePx(): void {
  activeWorldHalfPx = WORLD_HALF_PX;
}

export function getActiveWorldHalfPx(): number {
  return activeWorldHalfPx;
}

export function toWorldX(engineX: number, worldSizePx?: number): number {
  const halfPx = worldSizePx !== undefined ? worldSizePx * 0.5 : activeWorldHalfPx;
  return (engineX - halfPx) * WORLD_SCALE;
}

export function toWorldZ(engineY: number, worldSizePx?: number): number {
  const halfPx = worldSizePx !== undefined ? worldSizePx * 0.5 : activeWorldHalfPx;
  return (engineY - halfPx) * WORLD_SCALE;
}

export function toWorldSize(engineDist: number): number {
  return engineDist * WORLD_SCALE;
}

export interface BiomePalette3D {
  fogColor: number;
  fogDensity: number;
  skyTint: number;
  groundTint: number;
  keyLightColor: number;
  keyLightIntensity: number;
  rimLightColor: number;
  rimLightIntensity: number;
  accentHex: string;
  accentNum: number;
  secondaryHex: string;
  secondaryNum: number;
  stoneBase: string;
  stoneLight: string;
  stoneDark: string;
  mortarColor: string;
  crackGlow: string;
  macroTintA: number;
  macroTintB: number;
}

export const BIOME_PALETTES: Record<MapId, BiomePalette3D> = {
  cursed_forest: {
    fogColor: 0x0b0816,
    fogDensity: 0.0155,
    skyTint: 0x6747b8,
    groundTint: 0x161c22,
    keyLightColor: 0xe3d2ff,
    keyLightIntensity: 2.35,
    rimLightColor: 0xa855f7,
    rimLightIntensity: 1.35,
    accentHex: '#A855F7',
    accentNum: 0xa855f7,
    secondaryHex: '#22C55E',
    secondaryNum: 0x22c55e,
    stoneBase: '#3d4a5e',
    stoneLight: '#5d6f8a',
    stoneDark: '#28313f',
    mortarColor: '#0d1018',
    crackGlow: '#8b5cf6',
    macroTintA: 0x2e4a3a,
    macroTintB: 0x342052,
  },
  eldoria_ruins: {
    fogColor: 0x120d1b,
    fogDensity: 0.0145,
    skyTint: 0x8d6bb5,
    groundTint: 0x2b2018,
    keyLightColor: 0xffe4b5,
    keyLightIntensity: 2.55,
    rimLightColor: 0xf59e0b,
    rimLightIntensity: 1.3,
    accentHex: '#F59E0B',
    accentNum: 0xf59e0b,
    secondaryHex: '#C084FC',
    secondaryNum: 0xc084fc,
    stoneBase: '#4e4468',
    stoneLight: '#74648f',
    stoneDark: '#372d4d',
    mortarColor: '#171221',
    crackGlow: '#f59e0b',
    macroTintA: 0x54402c,
    macroTintB: 0x30234d,
  },
  abyssal_cavern: {
    fogColor: 0x070d1c,
    fogDensity: 0.0165,
    skyTint: 0x3884d6,
    groundTint: 0x0d172a,
    keyLightColor: 0xc9ecff,
    keyLightIntensity: 2.3,
    rimLightColor: 0x38bdf8,
    rimLightIntensity: 1.5,
    accentHex: '#38BDF8',
    accentNum: 0x38bdf8,
    secondaryHex: '#818CF8',
    secondaryNum: 0x818cf8,
    stoneBase: '#314a6b',
    stoneLight: '#4a719c',
    stoneDark: '#22344d',
    mortarColor: '#0b1524',
    crackGlow: '#38bdf8',
    macroTintA: 0x17415e,
    macroTintB: 0x262257,
  },
  deep_dungeon: {
    fogColor: 0x15080f,
    fogDensity: 0.017,
    skyTint: 0x992525,
    groundTint: 0x220d14,
    keyLightColor: 0xffcca6,
    keyLightIntensity: 2.4,
    rimLightColor: 0xef4444,
    rimLightIntensity: 1.45,
    accentHex: '#EF4444',
    accentNum: 0xef4444,
    secondaryHex: '#F59E0B',
    secondaryNum: 0xf59e0b,
    stoneBase: '#513243',
    stoneLight: '#75485e',
    stoneDark: '#38222e',
    mortarColor: '#150a11',
    crackGlow: '#ef4444',
    macroTintA: 0x57202a,
    macroTintB: 0x2c1833,
  },
  lost_volcano: {
    fogColor: 0x1b0b08,
    fogDensity: 0.016,
    skyTint: 0xb9381c,
    groundTint: 0x28110c,
    keyLightColor: 0xffb37a,
    keyLightIntensity: 2.55,
    rimLightColor: 0xf97316,
    rimLightIntensity: 1.65,
    accentHex: '#F97316',
    accentNum: 0xf97316,
    secondaryHex: '#EF4444',
    secondaryNum: 0xef4444,
    stoneBase: '#59362c',
    stoneLight: '#855847',
    stoneDark: '#3d2620',
    mortarColor: '#1a0d0b',
    crackGlow: '#f97316',
    macroTintA: 0x6b2a18,
    macroTintB: 0x3a1a1c,
  },
  frozen_valley: {
    fogColor: 0x091322,
    fogDensity: 0.0155,
    skyTint: 0x5aa8e6,
    groundTint: 0x102236,
    keyLightColor: 0xdff5ff,
    keyLightIntensity: 2.45,
    rimLightColor: 0x38bdf8,
    rimLightIntensity: 1.55,
    accentHex: '#38BDF8',
    accentNum: 0x38bdf8,
    secondaryHex: '#E0F2FE',
    secondaryNum: 0xe0f2fe,
    stoneBase: '#3e6084',
    stoneLight: '#6390b8',
    stoneDark: '#2a4662',
    mortarColor: '#101f30',
    crackGlow: '#7dd3fc',
    macroTintA: 0x24567e,
    macroTintB: 0x20365f,
  },
  shadow_forest: {
    fogColor: 0x0b0618,
    fogDensity: 0.0165,
    skyTint: 0x6b21a8,
    groundTint: 0x150d26,
    keyLightColor: 0xd9b8ff,
    keyLightIntensity: 2.25,
    rimLightColor: 0x9333ea,
    rimLightIntensity: 1.6,
    accentHex: '#9333EA',
    accentNum: 0x9333ea,
    secondaryHex: '#C084FC',
    secondaryNum: 0xc084fc,
    stoneBase: '#3e3162',
    stoneLight: '#5c4a8c',
    stoneDark: '#2a2049',
    mortarColor: '#0f0a1e',
    crackGlow: '#a855f7',
    macroTintA: 0x35205c,
    macroTintB: 0x1e173d,
  },
  ancestral_forest: {
    fogColor: 0x071510,
    fogDensity: 0.015,
    skyTint: 0x22996e,
    groundTint: 0x10241b,
    keyLightColor: 0xd9ffe8,
    keyLightIntensity: 2.4,
    rimLightColor: 0x10b981,
    rimLightIntensity: 1.5,
    accentHex: '#10B981',
    accentNum: 0x10b981,
    secondaryHex: '#34D399',
    secondaryNum: 0x34d399,
    stoneBase: '#33584a',
    stoneLight: '#4d856c',
    stoneDark: '#234034',
    mortarColor: '#0d1a13',
    crackGlow: '#34d399',
    macroTintA: 0x1f563b,
    macroTintB: 0x27452f,
  },
  celestial_temple: {
    fogColor: 0x17110a,
    fogDensity: 0.014,
    skyTint: 0xc89948,
    groundTint: 0x2c2214,
    keyLightColor: 0xfff1cc,
    keyLightIntensity: 2.65,
    rimLightColor: 0xf59e0b,
    rimLightIntensity: 1.55,
    accentHex: '#F59E0B',
    accentNum: 0xf59e0b,
    secondaryHex: '#FEF3C7',
    secondaryNum: 0xfef3c7,
    stoneBase: '#66553d',
    stoneLight: '#8f7a58',
    stoneDark: '#473a2a',
    mortarColor: '#1e170f',
    crackGlow: '#fbbf24',
    macroTintA: 0x66502c,
    macroTintB: 0x403322,
  },
};

export type ParticleDriftMode = 'rise' | 'snow' | 'float';

export interface ChapterAtmosphere3D {
  chapterId: CampaignChapterId;
  label: string;
  fogColor: number;
  fogDensity: number;
  skyTint: number;
  groundTint: number;
  keyLightColor: number;
  keyLightIntensity: number;
  rimLightColor: number;
  rimLightIntensity: number;
  backRimColor: number;
  accentHex: string;
  accentNum: number;
  secondaryHex: string;
  secondaryNum: number;
  crackGlow: string;
  stoneDark?: string;
  stoneLight?: string;
  macroTintA?: number;
  macroTintB?: number;
  fissureGain: number;
  particlePrimaryHex: number;
  particleSecondaryHex: number;
  particleDriftMode: ParticleDriftMode;
}

export interface ResolvedScenePalette3D extends BiomePalette3D {
  chapterId: CampaignChapterId | null;
  backRimColor: number;
  fissureGain: number;
  particlePrimaryHex: number;
  particleSecondaryHex: number;
  particleDriftMode: ParticleDriftMode;
}

export const CHAPTER_ATMOSPHERE_BY_ID: Record<CampaignChapterId, ChapterAtmosphere3D> = {
  cap_1: {
    chapterId: 'cap_1',
    label: 'Fronteira Sombria ao Alvorecer',
    fogColor: 0x0b1116,
    fogDensity: 0.0135,
    skyTint: 0x4b7f6e,
    groundTint: 0x16221c,
    keyLightColor: 0xfde8c8,
    keyLightIntensity: 2.45,
    rimLightColor: 0x34d399,
    rimLightIntensity: 1.38,
    backRimColor: 0x93c5fd,
    accentHex: '#A855F7',
    accentNum: 0xa855f7,
    secondaryHex: '#34D399',
    secondaryNum: 0x34d399,
    crackGlow: '#34d399',
    macroTintA: 0x193428,
    macroTintB: 0x211938,
    fissureGain: 1.0,
    particlePrimaryHex: 0x34d399,
    particleSecondaryHex: 0xfde68a,
    particleDriftMode: 'float',
  },
  cap_2: {
    chapterId: 'cap_2',
    label: 'Brasas do Vulcão Perdido',
    fogColor: 0x1d0b07,
    fogDensity: 0.0155,
    skyTint: 0xc2410c,
    groundTint: 0x2b120b,
    keyLightColor: 0xffb370,
    keyLightIntensity: 2.6,
    rimLightColor: 0xf97316,
    rimLightIntensity: 1.7,
    backRimColor: 0xfb923c,
    accentHex: '#F97316',
    accentNum: 0xf97316,
    secondaryHex: '#FACC15',
    secondaryNum: 0xfacc15,
    crackGlow: '#fb923c',
    macroTintA: 0x481a10,
    macroTintB: 0x29110f,
    fissureGain: 1.28,
    particlePrimaryHex: 0xf97316,
    particleSecondaryHex: 0xfde047,
    particleDriftMode: 'rise',
  },
  cap_3: {
    chapterId: 'cap_3',
    label: 'Nevasca do Vale Congelado',
    fogColor: 0x091628,
    fogDensity: 0.0148,
    skyTint: 0x67b8f0,
    groundTint: 0x11253d,
    keyLightColor: 0xe6f7ff,
    keyLightIntensity: 2.55,
    rimLightColor: 0x38bdf8,
    rimLightIntensity: 1.6,
    backRimColor: 0xbae6fd,
    accentHex: '#38BDF8',
    accentNum: 0x38bdf8,
    secondaryHex: '#E0F2FE',
    secondaryNum: 0xe0f2fe,
    crackGlow: '#7dd3fc',
    macroTintA: 0x1a3f5e,
    macroTintB: 0x142646,
    fissureGain: 1.08,
    particlePrimaryHex: 0xe0f2fe,
    particleSecondaryHex: 0x38bdf8,
    particleDriftMode: 'snow',
  },
  cap_4: {
    chapterId: 'cap_4',
    label: 'Bruma Espectral da Cripta Sombria',
    fogColor: 0x0a0518,
    fogDensity: 0.0168,
    skyTint: 0x7e22ce,
    groundTint: 0x160c28,
    keyLightColor: 0xdcc4ff,
    keyLightIntensity: 2.25,
    rimLightColor: 0xa855f7,
    rimLightIntensity: 1.65,
    backRimColor: 0xc084fc,
    accentHex: '#9333EA',
    accentNum: 0x9333ea,
    secondaryHex: '#E879F9',
    secondaryNum: 0xe879f9,
    crackGlow: '#a855f7',
    macroTintA: 0x24133e,
    macroTintB: 0x120a24,
    fissureGain: 1.15,
    particlePrimaryHex: 0xa855f7,
    particleSecondaryHex: 0xe879f9,
    particleDriftMode: 'float',
  },
  cap_5: {
    chapterId: 'cap_5',
    label: 'Santuário Bioluminescente Ancestral',
    fogColor: 0x071711,
    fogDensity: 0.0145,
    skyTint: 0x1f9e72,
    groundTint: 0x10271d,
    keyLightColor: 0xdcffec,
    keyLightIntensity: 2.48,
    rimLightColor: 0x10b981,
    rimLightIntensity: 1.55,
    backRimColor: 0x6ee7b7,
    accentHex: '#10B981',
    accentNum: 0x10b981,
    secondaryHex: '#A7F3D0',
    secondaryNum: 0xa7f3d0,
    crackGlow: '#34d399',
    macroTintA: 0x143d2b,
    macroTintB: 0x173022,
    fissureGain: 1.12,
    particlePrimaryHex: 0x34d399,
    particleSecondaryHex: 0xfef08a,
    particleDriftMode: 'float',
  },
  cap_6: {
    chapterId: 'cap_6',
    label: 'Esplendor Dourado do Templo Celestial',
    fogColor: 0x191208,
    fogDensity: 0.0128,
    skyTint: 0xdca74c,
    groundTint: 0x2e2313,
    keyLightColor: 0xfff5d6,
    keyLightIntensity: 2.75,
    rimLightColor: 0xfbbf24,
    rimLightIntensity: 1.62,
    backRimColor: 0xfef08a,
    accentHex: '#FBBF24',
    accentNum: 0xfbbf24,
    secondaryHex: '#FEF3C7',
    secondaryNum: 0xfef3c7,
    crackGlow: '#fde047',
    macroTintA: 0x4c3a20,
    macroTintB: 0x31261a,
    fissureGain: 1.18,
    particlePrimaryHex: 0xfde047,
    particleSecondaryHex: 0xfffbeb,
    particleDriftMode: 'float',
  },
  cap_7: {
    chapterId: 'cap_7',
    label: 'Cidadela de Obsidiana e Fissuras de Azrak',
    fogColor: 0x10040e,
    fogDensity: 0.0158,
    skyTint: 0x86198f,
    groundTint: 0x140712,
    keyLightColor: 0xffc4dc,
    keyLightIntensity: 2.45,
    rimLightColor: 0xf43f5e,
    rimLightIntensity: 1.85,
    backRimColor: 0xa855f7,
    accentHex: '#F43F5E',
    accentNum: 0xf43f5e,
    secondaryHex: '#A855F7',
    secondaryNum: 0xa855f7,
    crackGlow: '#f43f5e',
    stoneDark: '#0b050f',
    stoneLight: '#28132b',
    macroTintA: 0x260918,
    macroTintB: 0x200a36,
    fissureGain: 1.48,
    particlePrimaryHex: 0xf43f5e,
    particleSecondaryHex: 0xa855f7,
    particleDriftMode: 'rise',
  },
};

export function resolveBiomePaletteForScene(
  mapId: MapId,
  chapterId?: CampaignChapterId | null
): ResolvedScenePalette3D {
  const base = BIOME_PALETTES[mapId];
  const chapterAtmo = chapterId ? CHAPTER_ATMOSPHERE_BY_ID[chapterId] : undefined;
  if (!chapterAtmo) {
    return {
      ...base,
      chapterId: null,
      backRimColor: 0x93c5fd,
      fissureGain: 1.0,
      particlePrimaryHex: base.accentNum,
      particleSecondaryHex: base.secondaryNum,
      particleDriftMode:
        mapId === 'frozen_valley'
          ? 'snow'
          : mapId === 'lost_volcano' || mapId === 'deep_dungeon'
            ? 'rise'
            : 'float',
    };
  }
  return {
    ...base,
    chapterId: chapterAtmo.chapterId,
    fogColor: chapterAtmo.fogColor,
    fogDensity: chapterAtmo.fogDensity,
    skyTint: chapterAtmo.skyTint,
    groundTint: chapterAtmo.groundTint,
    keyLightColor: chapterAtmo.keyLightColor,
    keyLightIntensity: chapterAtmo.keyLightIntensity,
    rimLightColor: chapterAtmo.rimLightColor,
    rimLightIntensity: chapterAtmo.rimLightIntensity,
    backRimColor: chapterAtmo.backRimColor,
    accentHex: chapterAtmo.accentHex,
    accentNum: chapterAtmo.accentNum,
    secondaryHex: chapterAtmo.secondaryHex,
    secondaryNum: chapterAtmo.secondaryNum,
    crackGlow: chapterAtmo.crackGlow,
    stoneDark: chapterAtmo.stoneDark ?? base.stoneDark,
    stoneLight: chapterAtmo.stoneLight ?? base.stoneLight,
    macroTintA: chapterAtmo.macroTintA ?? base.macroTintA,
    macroTintB: chapterAtmo.macroTintB ?? base.macroTintB,
    fissureGain: chapterAtmo.fissureGain,
    particlePrimaryHex: chapterAtmo.particlePrimaryHex,
    particleSecondaryHex: chapterAtmo.particleSecondaryHex,
    particleDriftMode: chapterAtmo.particleDriftMode,
  };
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface ProceduralTexturePack {
  groundColor: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  groundNormal: THREE.CanvasTexture;
  groundRoughness: THREE.CanvasTexture;
  stoneColor: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  metalBrushedBump: THREE.CanvasTexture;
  runeSealTexture: THREE.CanvasTexture;
  arcaneRuneCircleTexture: THREE.CanvasTexture;
  smokePuffTexture: THREE.CanvasTexture;
  contactShadowTexture: THREE.CanvasTexture;
  glowSpriteTexture: THREE.CanvasTexture;
  scorchDecalTexture: THREE.CanvasTexture;
  slashGradientTexture: THREE.CanvasTexture;
  waterNormalTexture: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Computes a luminance-calibrated HDR emissive intensity (BT.709 linear luminance)
 * so saturated hues like purple, crimson, and cyan reliably cross UnrealBloomPass's
 * high threshold (0.85) without washing out brighter yellows.
 */
export function computeBloomEmissiveIntensity(
  colorOrHex: THREE.Color | number | string,
  targetLuminance = 1.45,
  minIntensity = 1.5,
  maxIntensity = 4.6
): number {
  const c = colorOrHex instanceof THREE.Color ? colorOrHex : new THREE.Color(colorOrHex);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (!Number.isFinite(lum)) return minIntensity;
  return THREE.MathUtils.clamp(targetLuminance / Math.max(0.18, lum), minIntensity, maxIntensity);
}

/**
 * Scales a THREE.Color into linear HDR space for additive MeshBasicMaterial / SpriteMaterial
 * so selective high-threshold bloom (0.85) wraps arcane projectiles, slashes & specials in a real halo.
 */
export function setHdrBloomColor(
  target: THREE.Color,
  colorOrHex: THREE.Color | number | string,
  targetLuminance = 1.38,
  coreMix = 0.12
): THREE.Color {
  if (colorOrHex instanceof THREE.Color) {
    target.copy(colorOrHex);
  } else {
    target.set(colorOrHex);
  }
  if (!Number.isFinite(target.r) || !Number.isFinite(target.g) || !Number.isFinite(target.b)) {
    target.setHex(0xffffff);
  }
  if (coreMix > 0) {
    target.r = THREE.MathUtils.lerp(target.r, 1, coreMix);
    target.g = THREE.MathUtils.lerp(target.g, 1, coreMix);
    target.b = THREE.MathUtils.lerp(target.b, 1, coreMix);
  }
  const lum = 0.2126 * target.r + 0.7152 * target.g + 0.0722 * target.b;
  const gain = THREE.MathUtils.clamp(targetLuminance / Math.max(0.18, lum), 1.35, 3.8);
  target.multiplyScalar(gain);
  target.r = Math.min(16, Math.max(0, target.r));
  target.g = Math.min(16, Math.max(0, target.g));
  target.b = Math.min(16, Math.max(0, target.b));
  return target;
}

export interface GroundFissureHandle {
  update: (elapsedSec: number) => void;
}

/**
 * Applies world-space multi-layer procedural terrain blending (dark earth, winding stone trails,
 * ridged fractures/cracks, organic moss patches, and wet stone specular roughness variation)
 * completely eliminating texture repetition or square grid patterns while keeping full PBR lighting & shadows.
 * Injects HDR emissive arcane fissures into #include <emissivemap_fragment> so ONLY the glowing
 * cracks cross the selective bloom threshold (0.85) while the rest of the terrain stays razor-sharp.
 */
export function applyAntiTilingGroundShader(
  material: THREE.MeshStandardMaterial,
  palette: BiomePalette3D | ResolvedScenePalette3D,
  wetness = 0.4
): GroundFissureHandle {
  const groundWetness = Math.min(1, Math.max(0, Number.isFinite(wetness) ? wetness : 0.4));
  const skyReflectCol = new THREE.Color(palette.skyTint)
    .lerp(new THREE.Color(0xbdd2ff), 0.45)
    .multiplyScalar(0.55);
  const soilCol = new THREE.Color(palette.stoneDark).multiplyScalar(0.98);
  const trailCol = new THREE.Color(palette.stoneLight).multiplyScalar(1.1);
  const mossCol = new THREE.Color(palette.macroTintA).multiplyScalar(1.14);
  const deepTintCol = new THREE.Color(palette.macroTintB).multiplyScalar(1.06);
  const glowCol = new THREE.Color(palette.accentNum);
  const fissureGain = 'fissureGain' in palette ? palette.fissureGain : 1.0;

  // Calibrate linear HDR emissive color for purple/biome arcane ground fissures (> 0.85 bloom threshold)
  const fissureHdr = new THREE.Color(palette.crackGlow).lerp(new THREE.Color(0xffffff), 0.14);
  fissureHdr.multiplyScalar(
    computeBloomEmissiveIntensity(fissureHdr, 0.8, 0.75, 1.5) * fissureGain
  );

  const timeUniform = { value: 0 };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSoilCol = { value: soilCol };
    shader.uniforms.uTrailCol = { value: trailCol };
    shader.uniforms.uMossCol = { value: mossCol };
    shader.uniforms.uDeepTintCol = { value: deepTintCol };
    shader.uniforms.uGlowTint = { value: glowCol };
    shader.uniforms.uFissureHdr = { value: fissureHdr };
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uWetness = { value: groundWetness };
    shader.uniforms.uSkyReflect = { value: skyReflectCol };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDarkoriaWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vDarkoriaWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDarkoriaWorldPos;
        uniform vec3 uSoilCol;
        uniform vec3 uTrailCol;
        uniform vec3 uMossCol;
        uniform vec3 uDeepTintCol;
        uniform vec3 uGlowTint;
        uniform vec3 uFissureHdr;
        uniform float uTime;
        uniform float uWetness;
        uniform vec3 uSkyReflect;
        float dkPuddle = 0.0;

        float dkHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float dkNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(dkHash(i + vec2(0.0, 0.0)), dkHash(i + vec2(1.0, 0.0)), u.x),
            mix(dkHash(i + vec2(0.0, 1.0)), dkHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float dkFbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * dkNoise(p);
            p = rot * p * 2.04 + vec2(13.7, 7.9);
            a *= 0.5;
          }
          return v;
        }
        float dkRidged(vec2 p) {
          float n = dkFbm(p);
          float r = 1.0 - abs(n * 2.0 - 1.0);
          return r * r;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wp = vDarkoriaWorldPos.xz;

        // Domain-warped organic coordinates eliminate any axis-aligned or tiled appearance
        vec2 warp = vec2(
          dkFbm(wp * 0.055 + vec2(4.2, -7.1)),
          dkFbm(wp * 0.055 + vec2(-11.3, 6.4))
        ) * 5.2;
        vec2 wwp = wp + warp;

        float soilMask = dkFbm(wwp * 0.075);
        float mossNoise = dkFbm(wwp * 0.135 + vec2(29.4, -17.8));
        float distCenter = length(wp);

        // Organic winding stone trails radiating from central runic clearing toward cardinal gateways
        float pathN = abs(wp.x + sin(wp.y * 0.14 + warp.x * 0.35) * 2.4);
        float pathE = abs(wp.y + cos(wp.x * 0.14 + warp.y * 0.35) * 2.4);
        float ringPath = abs(distCenter - 15.5 + (soilMask - 0.5) * 4.5);
        float rawTrail = max(
          max(1.0 - smoothstep(1.2, 4.2, pathN), 1.0 - smoothstep(1.2, 4.2, pathE)),
          max(1.0 - smoothstep(0.9, 3.4, ringPath), 1.0 - smoothstep(5.0, 10.5, distCenter))
        );
        // Erode stone trails organically with noise so borders look naturally weathered
        float trailMask = smoothstep(0.32, 0.72, rawTrail * 0.85 + dkFbm(wp * 0.28) * 0.35);

        // Lajes grandes do pátio aprovado: juntas escuras e variação por pedra,
        // deformadas pelo mesmo warp orgânico para não virar grade quadrada.
        vec2 slabUv = mat2(0.86, 0.5, -0.5, 0.86) * wwp;
        vec2 slabCell = abs(fract(slabUv / 2.7) - 0.5);
        float slabJoint = 1.0 - smoothstep(0.484, 0.5, max(slabCell.x, slabCell.y));
        float slabTone = dkHash(floor(slabUv / 2.7));

        // Layer 1: Rich dark earth base blended with high-res micro canvas detail
        vec3 baseLayer = mix(diffuseColor.rgb * 1.04 + uSoilCol * 0.34, diffuseColor.rgb * 1.14 + uDeepTintCol * 0.26, smoothstep(0.28, 0.75, soilMask));

        // Layer 2: Winding weathered stone trail
        vec3 stoneTrail = diffuseColor.rgb * 1.02 + uTrailCol * 0.5;
        vec3 terrainCol = mix(baseLayer, stoneTrail, trailMask * 0.8);
        terrainCol *= 0.985 + slabTone * 0.03 * trailMask;
        terrainCol *= 1.0 - slabJoint * trailMask * 0.06;

        // Layer 3: Organic moss & twilight lichen beds along trail edges & basins
        float mossEdge = smoothstep(0.46, 0.78, mossNoise) * (1.0 - trailMask * 0.62);
        terrainCol = mix(terrainCol, terrainCol * 0.48 + uMossCol * 0.72, mossEdge * 0.68);

        // Layer 4: Sharp meandering dark cracks & deep fissures
        float crackA = dkRidged(wp * 0.22 + warp * 0.28);
        float crackLine = smoothstep(0.962, 0.995, crackA);
        terrainCol = mix(terrainCol, terrainCol * 0.72, crackLine * 0.35);

        // Veio arcano fino e discreto: linha estreita, sem faixa clara larga
        float centralFocus = 1.0 - smoothstep(7.0, 40.0, distCenter);
        float arcaneVein = 0.0;
        terrainCol += uGlowTint * arcaneVein * 0.07;

        float fissurePulse = 0.88 + 0.12 * sin(uTime * 2.1 + wp.x * 0.22 - wp.y * 0.18);
        float dkArcaneFissure = 0.0;

        // Subtle battlefield lighting focus (brighter combat center, deeper shadowed border)
        terrainCol *= (0.94 + centralFocus * 0.14);

        // Poças molhadas: ruído procedural de baixa frequência; água escurece
        // o chão e (no roughness/emissive) reflete o céu — fosco não brilha.
        float puddleNoise = dkFbm(wp * 0.062 + vec2(-8.4, 12.9));
        dkPuddle = smoothstep(0.56, 0.74, puddleNoise) * uWetness;
        dkPuddle *= 0.45 + 0.55 * trailMask;
        terrainCol *= 1.0 - dkPuddle * 0.38;

        diffuseColor.rgb = terrainCol;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        vec2 wpR = vDarkoriaWorldPos.xz;
        float dampPatch = smoothstep(0.54, 0.76, dkFbm(wpR * 0.09 + vec2(6.3, -4.1)));
        float stoneSheen = smoothstep(0.5, 0.85, dkFbm(wpR * 0.16 + vec2(-3.2, 8.7)));
        roughnessFactor = mix(roughnessFactor, 0.32, dampPatch * 0.55);
        roughnessFactor = mix(roughnessFactor, 0.52, stoneSheen * 0.25);
        // Molhado brilha: poça com roughness quase de espelho; o resto fosco.
        roughnessFactor = mix(roughnessFactor, 0.06, dkPuddle);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += uFissureHdr * dkArcaneFissure;
        // Reflexo do céu/lua na poça: forte no ângulo rasante (fresnel).
        vec3 dkViewDir = normalize(cameraPosition - vDarkoriaWorldPos);
        float dkFresnel = pow(1.0 - clamp(abs(dkViewDir.y), 0.0, 1.0), 2.2);
        float dkRipple = 0.85 + 0.15 * sin(uTime * 2.6 + vDarkoriaWorldPos.x * 3.1 + vDarkoriaWorldPos.z * 2.7);
        totalEmissiveRadiance += uSkyReflect * dkPuddle * (0.12 + dkFresnel * 0.75) * dkRipple;`
      );
  };
  const cacheCh = 'chapterId' in palette && palette.chapterId ? palette.chapterId : 'biome';
  material.customProgramCacheKey = () =>
    `darkoria_ground_v8_${cacheCh}_${palette.accentNum}_${palette.crackGlow}_${groundWetness.toFixed(2)}`;

  return {
    update: (elapsedSec: number) => {
      timeUniform.value = Number.isFinite(elapsedSec) ? elapsedSec : 0;
    },
  };
}

export interface AnimatedWaterHandle {
  update: (elapsedSec: number) => void;
}

/**
 * Enhances a MeshPhysicalMaterial water surface with dual-octave animated ripple normals,
 * Fresnel grazing reflection boost, and subtle abyssal/bioluminescent depth caustics.
 */
export function applyAnimatedWaterShader(
  material: THREE.MeshPhysicalMaterial,
  palette: BiomePalette3D,
  isVolcanicLava = false
): AnimatedWaterHandle {
  const deepCol = new THREE.Color(isVolcanicLava ? 0x260805 : palette.stoneDark).lerp(
    new THREE.Color(isVolcanicLava ? 0x7c2d12 : palette.fogColor),
    0.55
  );
  const sheenCol = new THREE.Color(isVolcanicLava ? 0xfb923c : palette.skyTint).lerp(
    new THREE.Color(palette.accentNum),
    0.35
  );
  const timeUniform = { value: 0 };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = timeUniform;
    shader.uniforms.uWaterDeep = { value: deepCol };
    shader.uniforms.uWaterSheen = { value: sheenCol };
    shader.uniforms.uIsLava = { value: isVolcanicLava ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterTime;
        varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wpTmp = modelMatrix * vec4(transformed, 1.0);
        float swell = sin(wpTmp.x * 0.45 + uWaterTime * 1.35) * cos(wpTmp.z * 0.42 - uWaterTime * 1.05);
        transformed.y += swell * 0.035;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterTime;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterSheen;
        uniform float uIsLava;
        varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wuv = vWaterWorldPos.xz;
        float rA = sin(wuv.x * 1.9 + uWaterTime * 1.8) * cos(wuv.y * 1.7 - uWaterTime * 1.4);
        float rB = sin((wuv.x + wuv.y) * 2.8 - uWaterTime * 2.1);
        float caustic = smoothstep(0.35, 0.98, 0.5 + 0.28 * rA + 0.22 * rB);
        diffuseColor.rgb = mix(uWaterDeep, diffuseColor.rgb + uWaterSheen * 0.28, caustic * 0.52);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        vec2 ruv = vWaterWorldPos.xz;
        float ripple = 0.5 + 0.5 * sin(ruv.x * 3.1 + uWaterTime * 2.2) * cos(ruv.y * 2.9 - uWaterTime * 1.7);
        roughnessFactor = mix(roughnessFactor, uIsLava > 0.5 ? 0.48 : 0.06, ripple * 0.6);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 viewDelta = cameraPosition - vWaterWorldPos;
        float viewLen = length(viewDelta);
        vec3 viewDirW = viewLen > 0.0001 ? viewDelta / viewLen : vec3(0.0, 1.0, 0.0);
        float fresnel = pow(max(0.0001, 1.0 - clamp(abs(viewDirW.y), 0.0, 0.9999)), 2.6);
        float shimmer = 0.5 + 0.5 * sin(vWaterWorldPos.x * 2.4 + uWaterTime * 2.3 + cos(vWaterWorldPos.z * 2.1 - uWaterTime * 1.6));
        totalEmissiveRadiance += uWaterSheen * fresnel * (0.28 + shimmer * 0.24);`
      );
  };
  material.customProgramCacheKey = () =>
    `darkoria_water_v1_${palette.accentNum}_${isVolcanicLava ? 1 : 0}`;

  return {
    update: (elapsedSec: number) => {
      timeUniform.value = Number.isFinite(elapsedSec) ? elapsedSec : 0;
    },
  };
}

export function optimizeGroupMaterialsForMobile(
  root: THREE.Object3D,
  quality: 'high' | 'balanced' | 'mobile_eco'
): void {
  if (quality === 'high') return;
  const converted = new Map<THREE.Material, THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const convertOne = (mat: THREE.Material): THREE.Material => {
      if (!mat || mat.userData?.preservePbrMaterial) return mat;
      const existing = converted.get(mat);
      if (existing) return existing;
      if (
        !(mat instanceof THREE.MeshStandardMaterial) &&
        !(mat instanceof THREE.MeshPhysicalMaterial)
      ) {
        return mat;
      }
      // Keep materials with custom vertex/fragment shader injections untouched
      if (mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) {
        return mat;
      }
      const lambert = new THREE.MeshLambertMaterial({
        color: mat.color,
        map: mat.map,
        emissive: mat.emissive,
        emissiveMap: mat.emissiveMap,
        emissiveIntensity: mat.emissiveIntensity,
        aoMap: quality === 'balanced' ? mat.aoMap : null,
        aoMapIntensity: mat.aoMapIntensity,
        transparent: mat.transparent,
        opacity: mat.opacity,
        alphaTest: mat.alphaTest,
        side: mat.side,
        depthWrite: mat.depthWrite,
        depthTest: mat.depthTest,
        vertexColors: mat.vertexColors,
        fog: mat.fog,
      });
      lambert.name = mat.name;
      lambert.userData = { ...mat.userData, convertedFromPbr: true };
      converted.set(mat, lambert);
      return lambert;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(convertOne);
    } else if (mesh.material) {
      mesh.material = convertOne(mesh.material);
    }
  });
  converted.forEach((_replacement, orig) => {
    orig.dispose();
  });
}

export function createProceduralTexturePack(
  mapId: MapId,
  maxAnisotropy: number,
  quality: 'high' | 'balanced' | 'mobile_eco',
  paletteOverride?: BiomePalette3D | ResolvedScenePalette3D
): ProceduralTexturePack {
  const palette = paletteOverride ?? BIOME_PALETTES[mapId];
  const aniso =
    quality === 'mobile_eco'
      ? 1
      : quality === 'balanced'
        ? Math.min(2, Math.max(1, maxAnisotropy))
        : Math.min(8, Math.max(1, maxAnisotropy));

  // 1. High-Resolution Seamless Multi-Layer Organic Terrain (1024px on High, 512px on Balanced/Eco to prevent 1-3s startup hitches)
  // Uses toroidal wraparound drawing (dx/dy in {-size, 0, size}) for 100% seamless, non-repetitive micro-detail
  const size = quality === 'high' ? 1024 : quality === 'balanced' ? 512 : 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const rand = seededRandom(
    mapId === 'cursed_forest'
      ? 1091
      : mapId === 'eldoria_ruins'
        ? 2113
        : mapId === 'abyssal_cavern'
          ? 3499
          : 4817
  );

  // Seamless wrap helper so shapes crossing borders wrap identically onto the opposite side
  const drawTiled = (
    x: number,
    y: number,
    margin: number,
    fn: (tx: number, ty: number) => void
  ) => {
    const xs = [x];
    const ys = [y];
    if (x < margin) xs.push(x + size);
    if (x > size - margin) xs.push(x - size);
    if (y < margin) ys.push(y + size);
    if (y > size - margin) ys.push(y - size);
    for (let ix = 0; ix < xs.length; ix++) {
      for (let iy = 0; iy < ys.length; iy++) {
        fn(xs[ix], ys[iy]);
      }
    }
  };

  // Layer 1: Rich dark organic soil base
  cCtx.fillStyle = palette.stoneDark;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#525252';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e4e4e4';
  rCtx.fillRect(0, 0, size, size);

  const scaleFactor = size / 512;

  // Soft layered earth mounds & mineral sediment clouds (zero grid)
  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = (28 + rand() * 88) * scaleFactor;
    const ry = (22 + rand() * 72) * scaleFactor;
    const rot = rand() * Math.PI;
    const col = rand() > 0.52 ? palette.stoneBase : rand() > 0.35 ? palette.stoneLight : palette.mortarColor;
    const alpha = 0.25 + rand() * 0.35;
    drawTiled(x, y, Math.max(rx, ry), (tx, ty) => {
      const grad = cCtx.createRadialGradient(tx, ty, 2, tx, ty, Math.max(rx, ry));
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      cCtx.save();
      cCtx.globalAlpha = alpha;
      cCtx.fillStyle = grad;
      cCtx.beginPath();
      cCtx.ellipse(tx, ty, rx, ry, rot, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.restore();

      bCtx.fillStyle = 'rgba(135,135,135,0.16)';
      bCtx.beginPath();
      bCtx.ellipse(tx, ty, rx * 0.78, ry * 0.78, rot, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  // Layer 2: Organic moss & dark lichen patches
  const mossFillByMap: Record<MapId, string> = {
    cursed_forest: '#2e5a3c',
    eldoria_ruins: '#4c5a2e',
    abyssal_cavern: '#175a6b',
    deep_dungeon: '#5a2436',
    lost_volcano: '#6b3418',
    frozen_valley: '#2e6b8a',
    shadow_forest: '#3b2a6b',
    ancestral_forest: '#1f7a4d',
    celestial_temple: '#6b6b2e',
  };
  const mossFill = mossFillByMap[mapId];
  for (let m = 0; m < 64; m++) {
    const mx = rand() * size;
    const my = rand() * size;
    const mr = (18 + rand() * 52) * scaleFactor;
    drawTiled(mx, my, mr, (tx, ty) => {
      const grad = cCtx.createRadialGradient(tx, ty, 2, tx, ty, mr);
      grad.addColorStop(0, mossFill);
      grad.addColorStop(0.6, `${mossFill}88`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      cCtx.fillStyle = grad;
      cCtx.beginPath();
      cCtx.arc(tx, ty, mr, 0, Math.PI * 2);
      cCtx.fill();

      rCtx.fillStyle = 'rgba(240,240,240,0.28)';
      rCtx.beginPath();
      rCtx.arc(tx, ty, mr * 0.85, 0, Math.PI * 2);
      rCtx.fill();
    });
  }

  // Layer 3: Irregular organic embedded flagstones & weathered cobble clusters (completely free of square rows)
  const stoneCount = mapId === 'cursed_forest' ? 84 : 104;
  for (let s = 0; s < stoneCount; s++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const rad = (23 + rand() * 36) * scaleFactor;
    const sides = 5 + Math.floor(rand() * 3);
    const pts: Array<[number, number]> = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + (rand() - 0.5) * 0.4;
      const r = rad * (0.68 + rand() * 0.42);
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const tone = rand();
    const fill = tone > 0.62 ? palette.stoneLight : tone > 0.25 ? palette.stoneBase : palette.stoneDark;
    const bumpTone = tone > 0.55 ? '#d0d0d0' : '#a8a8a8';
    const roughTone = tone > 0.65 ? '#848484' : '#b2b2b2';

    drawTiled(sx, sy, rad * 1.25, (tx, ty) => {
      const trace = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath();
        ctx.moveTo(tx + pts[0][0], ty + pts[0][1]);
        for (let k = 1; k < pts.length; k++) {
          ctx.lineTo(tx + pts[k][0], ty + pts[k][1]);
        }
        ctx.closePath();
      };

      // Deep soil shadow socket around stone
      trace(cCtx);
      cCtx.strokeStyle = 'rgba(10, 8, 16, 0.38)';
      cCtx.lineWidth = 3.2 * scaleFactor;
      cCtx.stroke();
      cCtx.fillStyle = fill;
      cCtx.fill();

      // Subtle bevel rim catchlight
      cCtx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      cCtx.lineWidth = 2.0 * scaleFactor;
      cCtx.stroke();

      trace(bCtx);
      bCtx.fillStyle = bumpTone;
      bCtx.fill();
      bCtx.strokeStyle = '#1c1c1c';
      bCtx.lineWidth = 2.4 * scaleFactor;
      bCtx.stroke();

      trace(rCtx);
      rCtx.fillStyle = roughTone;
      rCtx.fill();
    });
  }

  // Layer 4: Branching micro-cracks & dry earth fissures (carved into both color and bump)
  const crackCount = 46;
  for (let f = 0; f < crackCount; f++) {
    let cx = rand() * size;
    let cy = rand() * size;
    let dir = rand() * Math.PI * 2;
    const segs = 5 + Math.floor(rand() * 5);
    const points: Array<[number, number]> = [[cx, cy]];
    for (let k = 0; k < segs; k++) {
      dir += (rand() - 0.5) * 1.15;
      const step = (14 + rand() * 24) * scaleFactor;
      cx += Math.cos(dir) * step;
      cy += Math.sin(dir) * step;
      points.push([cx, cy]);
    }

    const drawCrack = (ox: number, oy: number) => {
      cCtx.strokeStyle = 'rgba(10, 8, 16, 0.34)';
      cCtx.lineWidth = (1.3 + rand() * 1.2) * scaleFactor;
      cCtx.beginPath();
      cCtx.moveTo(points[0][0] + ox, points[0][1] + oy);
      for (let k = 1; k < points.length; k++) cCtx.lineTo(points[k][0] + ox, points[k][1] + oy);
      cCtx.stroke();

      bCtx.strokeStyle = '#141414';
      bCtx.lineWidth = 2.6 * scaleFactor;
      bCtx.beginPath();
      bCtx.moveTo(points[0][0] + ox, points[0][1] + oy);
      for (let k = 1; k < points.length; k++) bCtx.lineTo(points[k][0] + ox, points[k][1] + oy);
      bCtx.stroke();
    };

    drawCrack(0, 0);
    // Seamless border wrap for cracks
    if (cx < 0) drawCrack(size, 0);
    if (cx > size) drawCrack(-size, 0);
    if (cy < 0) drawCrack(0, size);
    if (cy > size) drawCrack(0, -size);
  }

  // Layer 5: High-frequency soil grit, gravel, and organic mineral grain
  const grainCount = Math.round((quality === 'mobile_eco' ? 620 : 1250) * scaleFactor);
  for (let i = 0; i < grainCount; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = (0.7 + rand() * 2.2) * scaleFactor;
    const bright = rand() > 0.54;
    cCtx.fillStyle = bright ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.24)';
    cCtx.beginPath();
    cCtx.arc(px, py, pr, 0, Math.PI * 2);
    cCtx.fill();
    bCtx.fillStyle = bright ? 'rgba(225,225,225,0.22)' : 'rgba(24,24,24,0.24)';
    bCtx.fillRect(px, py, pr, pr);
  }

  const groundColor = new THREE.CanvasTexture(colorCanvas);
  groundColor.colorSpace = THREE.SRGBColorSpace;
  groundColor.wrapS = THREE.RepeatWrapping;
  groundColor.wrapT = THREE.RepeatWrapping;
  groundColor.anisotropy = aniso;

  const groundBump = new THREE.CanvasTexture(bumpCanvas);
  groundBump.wrapS = THREE.RepeatWrapping;
  groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.anisotropy = aniso;

  // Normal map de verdade (relevo que reage à luz), derivado do heightmap
  // procedural do chão via Sobel — pedras e juntas ganham volume sem geometria.
  const groundNormal = createNormalMapFromHeightCanvas(
    bumpCanvas,
    quality === 'mobile_eco' ? 1.4 : 2.2,
    aniso
  );

  const groundRoughness = new THREE.CanvasTexture(roughCanvas);
  groundRoughness.wrapS = THREE.RepeatWrapping;
  groundRoughness.wrapT = THREE.RepeatWrapping;
  groundRoughness.anisotropy = aniso;

  // 2. Chiseled Stone Albedo + Bump (256x256)
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = 256;
  stoneCanvas.height = 256;
  const sCtx = stoneCanvas.getContext('2d')!;
  const stoneBumpCanvas = document.createElement('canvas');
  stoneBumpCanvas.width = 256;
  stoneBumpCanvas.height = 256;
  const sbCtx = stoneBumpCanvas.getContext('2d')!;

  sCtx.fillStyle = palette.stoneLight;
  sCtx.fillRect(0, 0, 256, 256);
  sbCtx.fillStyle = '#909090';
  sbCtx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 6; row++) {
    const y = row * 42;
    sCtx.fillStyle = row % 2 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.05)';
    sCtx.fillRect(0, y, 256, 20);
    sCtx.fillStyle = 'rgba(0,0,0,0.45)';
    sCtx.fillRect(0, y, 256, 2);
    sbCtx.fillStyle = '#2a2a2a';
    sbCtx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 360; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const w = 2 + rand() * 5;
    sCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.2)';
    sCtx.fillRect(px, py, w, w);
    sbCtx.fillStyle = rand() > 0.5 ? '#c4c4c4' : '#4a4a4a';
    sbCtx.fillRect(px, py, w, w);
  }

  const stoneColor = new THREE.CanvasTexture(stoneCanvas);
  stoneColor.colorSpace = THREE.SRGBColorSpace;
  stoneColor.wrapS = THREE.RepeatWrapping;
  stoneColor.wrapT = THREE.RepeatWrapping;
  stoneColor.anisotropy = aniso;

  const stoneBump = new THREE.CanvasTexture(stoneBumpCanvas);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.anisotropy = aniso;

  // 3. Hammered / Brushed Forged Metal Bump (128x128 for hero & boss armor plates)
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 128;
  metalCanvas.height = 128;
  const mCtx = metalCanvas.getContext('2d')!;
  mCtx.fillStyle = '#808080';
  mCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 160; i++) {
    mCtx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.16)' : 'rgba(30,30,30,0.18)';
    mCtx.fillRect(rand() * 128, rand() * 128, 12 + rand() * 28, 1 + rand() * 2);
  }
  const metalBrushedBump = new THREE.CanvasTexture(metalCanvas);
  metalBrushedBump.wrapS = THREE.RepeatWrapping;
  metalBrushedBump.wrapT = THREE.RepeatWrapping;

  // 4. Ornate Central Runic Arena Seal Texture (512x512)
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = 512;
  runeCanvas.height = 512;
  const rSealCtx = runeCanvas.getContext('2d')!;
  rSealCtx.clearRect(0, 0, 512, 512);
  rSealCtx.translate(256, 256);

  const radial = rSealCtx.createRadialGradient(0, 0, 10, 0, 0, 244);
  radial.addColorStop(0, `${palette.accentHex}44`);
  radial.addColorStop(0.5, `${palette.accentHex}16`);
  radial.addColorStop(1, 'rgba(0,0,0,0)');
  rSealCtx.fillStyle = radial;
  rSealCtx.beginPath();
  rSealCtx.arc(0, 0, 244, 0, Math.PI * 2);
  rSealCtx.fill();

  rSealCtx.strokeStyle = palette.accentHex;
  rSealCtx.globalAlpha = 0.72;
  rSealCtx.lineWidth = 4.5;
  rSealCtx.beginPath();
  rSealCtx.arc(0, 0, 228, 0, Math.PI * 2);
  rSealCtx.stroke();

  rSealCtx.lineWidth = 2.2;
  rSealCtx.beginPath();
  rSealCtx.arc(0, 0, 194, 0, Math.PI * 2);
  rSealCtx.stroke();

  rSealCtx.beginPath();
  rSealCtx.arc(0, 0, 122, 0, Math.PI * 2);
  rSealCtx.stroke();

  rSealCtx.strokeStyle = '#F59E0B';
  rSealCtx.globalAlpha = 0.65;
  rSealCtx.lineWidth = 2.6;
  for (let s = 0; s < 2; s++) {
    rSealCtx.save();
    rSealCtx.rotate((s * Math.PI) / 4);
    rSealCtx.strokeRect(-138, -138, 276, 276);
    rSealCtx.restore();
  }

  for (let k = 0; k < 24; k++) {
    const a = (Math.PI * 2 * k) / 24;
    rSealCtx.save();
    rSealCtx.rotate(a);
    rSealCtx.fillStyle = k % 2 === 0 ? '#FDE68A' : palette.accentHex;
    rSealCtx.fillRect(198, -3.5, 22, 7);
    rSealCtx.restore();
  }

  const runeSealTexture = new THREE.CanvasTexture(runeCanvas);
  runeSealTexture.colorSpace = THREE.SRGBColorSpace;
  runeSealTexture.anisotropy = aniso;

  // 5. Soft Radial Contact Shadow (128x128)
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  shGrad.addColorStop(0.52, 'rgba(0, 0, 0, 0.36)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowTexture = new THREE.CanvasTexture(shCanvas);

  // 6. Soft Additive Glow Sprite (128x128)
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 128;
  gCanvas.height = 128;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.clearRect(0, 0, 128, 128);
  const gGrad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 52);
  gGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  gGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.65)');
  gGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.16)');
  gGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 128, 128);
  const glowSpriteTexture = new THREE.CanvasTexture(gCanvas);
  glowSpriteTexture.colorSpace = THREE.SRGBColorSpace;

  // 7. Scorch / Impact Ground Crack Decal (256x256)
  const scCanvas = document.createElement('canvas');
  scCanvas.width = 256;
  scCanvas.height = 256;
  const scCtx = scCanvas.getContext('2d')!;
  scCtx.translate(128, 128);
  const scGrad = scCtx.createRadialGradient(0, 0, 6, 0, 0, 118);
  scGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  scGrad.addColorStop(0.32, 'rgba(255,255,255,0.45)');
  scGrad.addColorStop(0.7, 'rgba(255,255,255,0.1)');
  scGrad.addColorStop(1, 'rgba(255,255,255,0)');
  scCtx.fillStyle = scGrad;
  scCtx.beginPath();
  scCtx.arc(0, 0, 118, 0, Math.PI * 2);
  scCtx.fill();
  scCtx.strokeStyle = 'rgba(255,255,255,0.85)';
  scCtx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8 + 0.15;
    scCtx.beginPath();
    scCtx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    scCtx.lineTo(Math.cos(a + 0.1) * 62, Math.sin(a + 0.1) * 62);
    scCtx.lineTo(Math.cos(a - 0.08) * 108, Math.sin(a - 0.08) * 108);
    scCtx.stroke();
  }
  const scorchDecalTexture = new THREE.CanvasTexture(scCanvas);
  scorchDecalTexture.colorSpace = THREE.SRGBColorSpace;

  // 8. Tapered Sword Slash Trail Gradient (256x64) with razor-bright leading crescent & wispy tail
  const slCanvas = document.createElement('canvas');
  slCanvas.width = 256;
  slCanvas.height = 64;
  const slCtx = slCanvas.getContext('2d')!;
  const slGradX = slCtx.createLinearGradient(0, 0, 256, 0);
  slGradX.addColorStop(0, 'rgba(255,255,255,0)');
  slGradX.addColorStop(0.25, 'rgba(255,255,255,0.22)');
  slGradX.addColorStop(0.65, 'rgba(255,255,255,0.78)');
  slGradX.addColorStop(0.9, 'rgba(255,255,255,1)');
  slGradX.addColorStop(1, 'rgba(255,255,255,0.85)');
  slCtx.fillStyle = slGradX;
  slCtx.fillRect(0, 0, 256, 64);

  // Subtle longitudinal energy streaks inside the blade arc
  slCtx.fillStyle = 'rgba(255,255,255,0.45)';
  slCtx.fillRect(48, 44, 198, 5);
  slCtx.fillRect(80, 32, 162, 3);

  // Bright leading edge mask along outer rim
  slCtx.globalCompositeOperation = 'destination-in';
  const slGradY = slCtx.createLinearGradient(0, 0, 0, 64);
  slGradY.addColorStop(0, 'rgba(255,255,255,0)');
  slGradY.addColorStop(0.38, 'rgba(255,255,255,0.42)');
  slGradY.addColorStop(0.76, 'rgba(255,255,255,0.92)');
  slGradY.addColorStop(0.9, 'rgba(255,255,255,1)');
  slGradY.addColorStop(1, 'rgba(255,255,255,0)');
  slCtx.fillStyle = slGradY;
  slCtx.fillRect(0, 0, 256, 64);
  const slashGradientTexture = new THREE.CanvasTexture(slCanvas);
  slashGradientTexture.colorSpace = THREE.SRGBColorSpace;

  // 9. Tintable White-Alpha Arcane Runic Ground Circle Texture (512x512) with clear center aperture & soft radial falloff
  const arcCanvas = document.createElement('canvas');
  arcCanvas.width = 512;
  arcCanvas.height = 512;
  const aCtx = arcCanvas.getContext('2d')!;
  aCtx.clearRect(0, 0, 512, 512);
  aCtx.translate(256, 256);

  // Soft outer-band glow halo with clear center so hero remains crisp & unobstructed
  const arcBg = aCtx.createRadialGradient(0, 0, 72, 0, 0, 250);
  arcBg.addColorStop(0, 'rgba(255,255,255,0)');
  arcBg.addColorStop(0.28, 'rgba(255,255,255,0.06)');
  arcBg.addColorStop(0.62, 'rgba(255,255,255,0.26)');
  arcBg.addColorStop(0.82, 'rgba(255,255,255,0.16)');
  arcBg.addColorStop(1, 'rgba(255,255,255,0)');
  aCtx.fillStyle = arcBg;
  aCtx.beginPath();
  aCtx.arc(0, 0, 250, 0, Math.PI * 2);
  aCtx.fill();

  // Outer glowing ritual rings (layered thickness with soft secondary aura)
  aCtx.strokeStyle = 'rgba(255,255,255,0.28)';
  aCtx.lineWidth = 10;
  aCtx.beginPath();
  aCtx.arc(0, 0, 224, 0, Math.PI * 2);
  aCtx.stroke();

  aCtx.strokeStyle = 'rgba(255,255,255,0.94)';
  aCtx.lineWidth = 3.6;
  aCtx.beginPath();
  aCtx.arc(0, 0, 224, 0, Math.PI * 2);
  aCtx.stroke();

  aCtx.strokeStyle = 'rgba(255,255,255,0.72)';
  aCtx.lineWidth = 2.2;
  aCtx.beginPath();
  aCtx.arc(0, 0, 188, 0, Math.PI * 2);
  aCtx.stroke();

  aCtx.strokeStyle = 'rgba(255,255,255,0.52)';
  aCtx.lineWidth = 1.8;
  aCtx.beginPath();
  aCtx.arc(0, 0, 134, 0, Math.PI * 2);
  aCtx.stroke();

  // Inscribed 6-point arcane hexagram clipped to ring band (r >= 134) so center stays open
  aCtx.save();
  aCtx.beginPath();
  aCtx.arc(0, 0, 224, 0, Math.PI * 2);
  aCtx.arc(0, 0, 134, 0, Math.PI * 2, true);
  aCtx.clip();

  aCtx.lineWidth = 2.6;
  aCtx.strokeStyle = 'rgba(255,255,255,0.78)';
  for (let tri = 0; tri < 2; tri++) {
    aCtx.beginPath();
    for (let v = 0; v < 3; v++) {
      const ang = (v * Math.PI * 2) / 3 + (tri * Math.PI) / 3;
      const vx = Math.cos(ang) * 188;
      const vy = Math.sin(ang) * 188;
      if (v === 0) aCtx.moveTo(vx, vy);
      else aCtx.lineTo(vx, vy);
    }
    aCtx.closePath();
    aCtx.stroke();
  }
  aCtx.restore();

  // Stylized arcane rune ticks around perimeter band
  aCtx.strokeStyle = 'rgba(255,255,255,0.92)';
  aCtx.lineWidth = 2.4;
  for (let k = 0; k < 24; k++) {
    const a = (Math.PI * 2 * k) / 24;
    aCtx.save();
    aCtx.rotate(a);
    aCtx.beginPath();
    aCtx.moveTo(194, -4.5);
    aCtx.lineTo(214, 0);
    aCtx.lineTo(194, 4.5);
    if (k % 2 === 0) {
      aCtx.moveTo(203, -7);
      aCtx.lineTo(203, 7);
    }
    aCtx.stroke();
    aCtx.restore();
  }

  const arcaneRuneCircleTexture = new THREE.CanvasTexture(arcCanvas);
  arcaneRuneCircleTexture.colorSpace = THREE.SRGBColorSpace;
  arcaneRuneCircleTexture.anisotropy = aniso;

  // 10. Soft Arcane Smoke / Soul Wisp Puff Texture (128x128) for Rising Enemy Death Smoke
  const smCanvas = document.createElement('canvas');
  smCanvas.width = 128;
  smCanvas.height = 128;
  const smCtx = smCanvas.getContext('2d')!;
  smCtx.clearRect(0, 0, 128, 128);
  const puffs: Array<[number, number, number, number]> = [
    [64, 64, 48, 0.55],
    [48, 56, 32, 0.42],
    [80, 58, 30, 0.4],
    [60, 78, 34, 0.38],
    [72, 46, 26, 0.35],
  ];
  for (const [px, py, pr, alpha] of puffs) {
    const pg = smCtx.createRadialGradient(px, py, 2, px, py, pr);
    pg.addColorStop(0, `rgba(255,255,255,${alpha})`);
    pg.addColorStop(0.55, `rgba(255,255,255,${(alpha * 0.48).toFixed(2)})`);
    pg.addColorStop(1, 'rgba(255,255,255,0)');
    smCtx.fillStyle = pg;
    smCtx.beginPath();
    smCtx.arc(px, py, pr, 0, Math.PI * 2);
    smCtx.fill();
  }
  const smokePuffTexture = new THREE.CanvasTexture(smCanvas);
  smokePuffTexture.colorSpace = THREE.SRGBColorSpace;

  // 11. Seamless Water Ripple Bump/Normal Height Texture (256x256)
  const wSize = 256;
  const wCan = document.createElement('canvas');
  wCan.width = wSize;
  wCan.height = wSize;
  const wCtx = wCan.getContext('2d')!;
  wCtx.fillStyle = '#808080';
  wCtx.fillRect(0, 0, wSize, wSize);
  for (let i = 0; i < 140; i++) {
    const wx = rand() * wSize;
    const wy = rand() * wSize;
    const rx = 14 + rand() * 34;
    const ry = 6 + rand() * 14;
    const bright = rand() > 0.5 ? 'rgba(218,218,218,0.22)' : 'rgba(42,42,42,0.24)';
    drawTiled(wx, wy, Math.max(rx, ry), (tx, ty) => {
      const wg = wCtx.createRadialGradient(tx, ty, 1, tx, ty, rx);
      wg.addColorStop(0, bright);
      wg.addColorStop(1, 'rgba(128,128,128,0)');
      wCtx.fillStyle = wg;
      wCtx.beginPath();
      wCtx.ellipse(tx, ty, rx, ry, rand() * 0.5, 0, Math.PI * 2);
      wCtx.fill();
    });
  }
  const waterNormalTexture = new THREE.CanvasTexture(wCan);
  waterNormalTexture.wrapS = THREE.RepeatWrapping;
  waterNormalTexture.wrapT = THREE.RepeatWrapping;
  waterNormalTexture.repeat.set(8, 8);
  waterNormalTexture.anisotropy = aniso;

  return {
    groundColor,
    groundBump,
    groundNormal,
    groundRoughness,
    stoneColor,
    stoneBump,
    metalBrushedBump,
    runeSealTexture,
    arcaneRuneCircleTexture,
    smokePuffTexture,
    contactShadowTexture,
    glowSpriteTexture,
    scorchDecalTexture,
    slashGradientTexture,
    waterNormalTexture,
    dispose: () => {
      groundColor.dispose();
      groundBump.dispose();
      groundNormal.dispose();
      groundRoughness.dispose();
      stoneColor.dispose();
      stoneBump.dispose();
      metalBrushedBump.dispose();
      runeSealTexture.dispose();
      arcaneRuneCircleTexture.dispose();
      smokePuffTexture.dispose();
      contactShadowTexture.dispose();
      glowSpriteTexture.dispose();
      scorchDecalTexture.dispose();
      slashGradientTexture.dispose();
      waterNormalTexture.dispose();
    },
  };
}
