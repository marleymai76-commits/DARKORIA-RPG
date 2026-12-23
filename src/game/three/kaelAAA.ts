import * as THREE from 'three';
import { DRAGON_EGG_MAP } from '../../data/dragons';
import { DragonEvolutionStage, DragonId } from '../../types/game';
import { CompanionDragonEntity, PlayerEntity } from '../engine';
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
import { synthesizeNormalFromTexture } from './pbrMaps';

export type HeroShowcaseAction =
  | 'idle'
  | 'walk'
  | 'run'
  | 'attack'
  | 'skill'
  | 'spell_nova'
  | 'spell_storm'
  | 'shadow_step'
  | 'blade_dance'
  | 'ultimate'
  | 'defend'
  | 'victory'
  | 'damage'
  | 'move';

export interface KaelPbrTextures {
  blackSteelColor: THREE.CanvasTexture;
  blackSteelBump: THREE.CanvasTexture;
  blackSteelRoughness: THREE.CanvasTexture;
  goldFiligreeBump: THREE.CanvasTexture;
  crimsonTabardColor: THREE.CanvasTexture;
  swordRunesAlpha: THREE.CanvasTexture;
  dragonScaleColor: THREE.CanvasTexture;
  dragonScaleBump: THREE.CanvasTexture;
  dragonWingMembrane: THREE.CanvasTexture;
  emberSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export interface KaelAAAHeroHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponPivot: THREE.Group;
  weaponAnchors?: THREE.Object3D[];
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

export interface CompanionDragonAAAHandle {
  root: THREE.Group;
  triggerFireBreath: (durationSec?: number) => void;
  update: (companion: CompanionDragonEntity, elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

function makeDeterministicRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createKaelPbrTextures(
  anisotropy: number,
  isMobileEco: boolean
): KaelPbrTextures {
  const res = isMobileEco ? 256 : 512;
  const maxAniso = Math.min(isMobileEco ? 2 : 8, Math.max(1, anisotropy));

  // 1. Polished Black Steel Color + Battle Scratches + Subtle AO
  const steelColorCanvas = document.createElement('canvas');
  steelColorCanvas.width = res;
  steelColorCanvas.height = res;
  const scCtx = steelColorCanvas.getContext('2d')!;
  const randSteel = makeDeterministicRand(90421);

  const steelGrad = scCtx.createLinearGradient(0, 0, 0, res);
  steelGrad.addColorStop(0, '#4a556e');
  steelGrad.addColorStop(0.45, '#313a4e');
  steelGrad.addColorStop(1, '#1c2230');
  scCtx.fillStyle = steelGrad;
  scCtx.fillRect(0, 0, res, res);

  // Fine brushed grain
  for (let i = 0; i < 420; i++) {
    const y = randSteel() * res;
    const alpha = 0.03 + randSteel() * 0.05;
    scCtx.strokeStyle =
      randSteel() > 0.5
        ? `rgba(180, 196, 225, ${alpha})`
        : `rgba(8, 10, 16, ${alpha * 1.4})`;
    scCtx.lineWidth = 1;
    scCtx.beginPath();
    scCtx.moveTo(0, y);
    scCtx.lineTo(res, y + (randSteel() - 0.5) * 4);
    scCtx.stroke();
  }

  // Realistic battle scratches & edge nick highlights
  for (let i = 0; i < 48; i++) {
    const x = randSteel() * res;
    const y = randSteel() * res;
    const len = (10 + randSteel() * 34) * (res / 512);
    const ang = (randSteel() - 0.5) * 1.4;
    scCtx.strokeStyle = `rgba(195, 210, 238, ${0.12 + randSteel() * 0.16})`;
    scCtx.lineWidth = 1 + randSteel() * 0.8;
    scCtx.beginPath();
    scCtx.moveTo(x, y);
    scCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    scCtx.stroke();
  }

  // Subtle ambient occlusion edge border vignette
  const aoGrad = scCtx.createRadialGradient(
    res * 0.5,
    res * 0.5,
    res * 0.16,
    res * 0.5,
    res * 0.5,
    res * 0.72
  );
  aoGrad.addColorStop(0, 'rgba(0,0,0,0)');
  aoGrad.addColorStop(1, 'rgba(4,5,10,0.34)');
  scCtx.fillStyle = aoGrad;
  scCtx.fillRect(0, 0, res, res);

  const blackSteelColor = new THREE.CanvasTexture(steelColorCanvas);
  blackSteelColor.colorSpace = THREE.SRGBColorSpace;
  blackSteelColor.wrapS = THREE.RepeatWrapping;
  blackSteelColor.wrapT = THREE.RepeatWrapping;
  blackSteelColor.anisotropy = maxAniso;

  // 2. Black Steel Bump & Roughness Maps
  const steelBumpCanvas = document.createElement('canvas');
  steelBumpCanvas.width = res;
  steelBumpCanvas.height = res;
  const sbCtx = steelBumpCanvas.getContext('2d')!;
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, res, res);

  const steelRoughCanvas = document.createElement('canvas');
  steelRoughCanvas.width = res;
  steelRoughCanvas.height = res;
  const srCtx = steelRoughCanvas.getContext('2d')!;
  srCtx.fillStyle = '#404040'; // Polished dark steel base (~0.25 roughness)
  srCtx.fillRect(0, 0, res, res);

  const randWear = makeDeterministicRand(31177);
  for (let i = 0; i < 65; i++) {
    const x = randWear() * res;
    const y = randWear() * res;
    const len = (12 + randWear() * 38) * (res / 512);
    const ang = (randWear() - 0.5) * 1.8;
    // Recessed scratch in bump
    sbCtx.strokeStyle = 'rgba(35,35,35,0.65)';
    sbCtx.lineWidth = 1.4;
    sbCtx.beginPath();
    sbCtx.moveTo(x, y);
    sbCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    sbCtx.stroke();
    // Brighter metallic glint along scratched edge in roughness
    srCtx.strokeStyle = 'rgba(130,130,130,0.45)';
    srCtx.lineWidth = 1.6;
    srCtx.beginPath();
    srCtx.moveTo(x, y);
    srCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    srCtx.stroke();
  }

  const blackSteelBump = new THREE.CanvasTexture(steelBumpCanvas);
  blackSteelBump.wrapS = THREE.RepeatWrapping;
  blackSteelBump.wrapT = THREE.RepeatWrapping;
  blackSteelBump.anisotropy = maxAniso;

  const blackSteelRoughness = new THREE.CanvasTexture(steelRoughCanvas);
  blackSteelRoughness.wrapS = THREE.RepeatWrapping;
  blackSteelRoughness.wrapT = THREE.RepeatWrapping;
  blackSteelRoughness.anisotropy = maxAniso;

  // 3. Gold Filigree Bump
  const goldCanvas = document.createElement('canvas');
  goldCanvas.width = 256;
  goldCanvas.height = 256;
  const gCtx = goldCanvas.getContext('2d')!;
  gCtx.fillStyle = '#808080';
  gCtx.fillRect(0, 0, 256, 256);
  gCtx.strokeStyle = '#d4d4d4';
  gCtx.lineWidth = 3;
  for (let y = 16; y < 256; y += 32) {
    gCtx.beginPath();
    gCtx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) {
      gCtx.lineTo(x, y + Math.sin((x / 32) * Math.PI) * 7);
    }
    gCtx.stroke();
  }
  const goldFiligreeBump = new THREE.CanvasTexture(goldCanvas);
  goldFiligreeBump.wrapS = THREE.RepeatWrapping;
  goldFiligreeBump.wrapT = THREE.RepeatWrapping;

  // 4. Crimson Battle Skirt / Tabard with Embroidered Golden Runic Symbols
  const tabCanvas = document.createElement('canvas');
  tabCanvas.width = 256;
  tabCanvas.height = 512;
  const tCtx = tabCanvas.getContext('2d')!;
  const tabGrad = tCtx.createLinearGradient(0, 0, 0, 512);
  tabGrad.addColorStop(0, '#7c121a');
  tabGrad.addColorStop(0.55, '#5e0d14');
  tabGrad.addColorStop(1, '#3b070c');
  tCtx.fillStyle = tabGrad;
  tCtx.fillRect(0, 0, 256, 512);

  // Subtle woven cloth texture
  tCtx.strokeStyle = 'rgba(255,210,180,0.04)';
  tCtx.lineWidth = 1;
  for (let y = 0; y < 512; y += 6) {
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.lineTo(256, y);
    tCtx.stroke();
  }

  // Ornate golden borders
  tCtx.strokeStyle = '#f5b841';
  tCtx.lineWidth = 10;
  tCtx.strokeRect(14, 14, 228, 480);
  tCtx.strokeStyle = '#fde68a';
  tCtx.lineWidth = 3;
  tCtx.strokeRect(26, 26, 204, 456);

  // Vertical golden medieval runic emblems along center of tabard
  tCtx.strokeStyle = '#fbbf24';
  tCtx.fillStyle = '#fbbf24';
  tCtx.lineWidth = 5;
  tCtx.lineCap = 'round';
  const symbolYs = [110, 225, 340, 435];
  symbolYs.forEach((sy, idx) => {
    tCtx.save();
    tCtx.translate(128, sy);
    tCtx.beginPath();
    if (idx === 0) {
      // 8-point miniature vigil star
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? 34 : 14;
        if (i === 0) tCtx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else tCtx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      tCtx.closePath();
      tCtx.stroke();
    } else if (idx === 1) {
      tCtx.moveTo(0, -34);
      tCtx.lineTo(26, 0);
      tCtx.lineTo(0, 34);
      tCtx.lineTo(-26, 0);
      tCtx.closePath();
      tCtx.moveTo(0, -40);
      tCtx.lineTo(0, 40);
      tCtx.stroke();
    } else if (idx === 2) {
      tCtx.moveTo(-24, -22);
      tCtx.lineTo(0, 26);
      tCtx.lineTo(24, -22);
      tCtx.moveTo(-18, 0);
      tCtx.lineTo(18, 0);
      tCtx.stroke();
    } else {
      tCtx.moveTo(-28, 0);
      tCtx.lineTo(0, -24);
      tCtx.lineTo(28, 0);
      tCtx.lineTo(0, 24);
      tCtx.closePath();
      tCtx.stroke();
    }
    tCtx.restore();
  });

  const crimsonTabardColor = new THREE.CanvasTexture(tabCanvas);
  crimsonTabardColor.colorSpace = THREE.SRGBColorSpace;
  crimsonTabardColor.anisotropy = maxAniso;

  // 5. Runic Greatsword Glowing BLUE Runes Texture
  const runeSwordCanvas = document.createElement('canvas');
  runeSwordCanvas.width = 128;
  runeSwordCanvas.height = 512;
  const rCtx = runeSwordCanvas.getContext('2d')!;
  rCtx.clearRect(0, 0, 128, 512);

  // Glowing arcane-blue central fuller channel
  const fullerGrad = rCtx.createLinearGradient(0, 20, 0, 480);
  fullerGrad.addColorStop(0, 'rgba(224, 242, 254, 0.96)');
  fullerGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.94)');
  fullerGrad.addColorStop(0.9, 'rgba(14, 165, 233, 0.72)');
  fullerGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
  rCtx.fillStyle = fullerGrad;
  rCtx.fillRect(59, 26, 10, 435);

  // Carved glowing blue runes spaced down the blade
  rCtx.strokeStyle = '#e0f2fe';
  rCtx.shadowColor = '#0ea5e9';
  rCtx.shadowBlur = 14;
  rCtx.lineWidth = 4.5;
  rCtx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const ry = 70 + i * 54;
    rCtx.save();
    rCtx.translate(64, ry);
    rCtx.beginPath();
    if (i % 3 === 0) {
      rCtx.moveTo(0, -16);
      rCtx.lineTo(15, 0);
      rCtx.lineTo(0, 16);
      rCtx.lineTo(-15, 0);
      rCtx.closePath();
    } else if (i % 3 === 1) {
      rCtx.moveTo(-14, -14);
      rCtx.lineTo(14, 14);
      rCtx.moveTo(14, -14);
      rCtx.lineTo(-14, 14);
    } else {
      rCtx.moveTo(-13, 12);
      rCtx.lineTo(0, -16);
      rCtx.lineTo(13, 12);
      rCtx.moveTo(-9, 2);
      rCtx.lineTo(9, 2);
    }
    rCtx.stroke();
    rCtx.restore();
  }
  const swordRunesAlpha = new THREE.CanvasTexture(runeSwordCanvas);
  swordRunesAlpha.colorSpace = THREE.SRGBColorSpace;
  swordRunesAlpha.anisotropy = maxAniso;

  // 6. Overlapping Dragon Scale PBR Color & Bump Maps
  const dRes = isMobileEco ? 256 : 512;
  const dsColorCanvas = document.createElement('canvas');
  dsColorCanvas.width = dRes;
  dsColorCanvas.height = dRes;
  const dscCtx = dsColorCanvas.getContext('2d')!;

  const dsBumpCanvas = document.createElement('canvas');
  dsBumpCanvas.width = dRes;
  dsBumpCanvas.height = dRes;
  const dsbCtx = dsBumpCanvas.getContext('2d')!;

  dscCtx.fillStyle = '#1b0a0e';
  dscCtx.fillRect(0, 0, dRes, dRes);
  dsbCtx.fillStyle = '#202020';
  dsbCtx.fillRect(0, 0, dRes, dRes);

  const cols = 10;
  const rows = 12;
  const cw = dRes / cols;
  const ch = dRes / rows;
  const randScale = makeDeterministicRand(77413);

  for (let row = -1; row <= rows; row++) {
    for (let col = -1; col <= cols; col++) {
      const ox = (row % 2 === 0 ? 0 : cw * 0.5) + col * cw;
      const oy = row * ch;
      const shade = 0.8 + randScale() * 0.35;

      // Color scale with dark obsidian rim & crimson-tinted ridge
      const g = dscCtx.createRadialGradient(
        ox + cw * 0.5,
        oy + ch * 0.35,
        cw * 0.08,
        ox + cw * 0.5,
        oy + ch * 0.55,
        cw * 0.65
      );
      g.addColorStop(
        0,
        `rgb(${Math.round(78 * shade)}, ${Math.round(22 * shade)}, ${Math.round(28 * shade)})`
      );
      g.addColorStop(
        0.65,
        `rgb(${Math.round(32 * shade)}, ${Math.round(14 * shade)}, ${Math.round(20 * shade)})`
      );
      g.addColorStop(1, '#0b0508');

      dscCtx.fillStyle = g;
      dscCtx.beginPath();
      dscCtx.moveTo(ox + cw * 0.5, oy);
      dscCtx.quadraticCurveTo(ox + cw * 0.98, oy + ch * 0.48, ox + cw * 0.5, oy + ch * 1.15);
      dscCtx.quadraticCurveTo(ox + cw * 0.02, oy + ch * 0.48, ox + cw * 0.5, oy);
      dscCtx.fill();

      dscCtx.strokeStyle = 'rgba(220, 60, 45, 0.22)';
      dscCtx.lineWidth = 1.2;
      dscCtx.stroke();

      // Height bump
      const bg = dsbCtx.createRadialGradient(
        ox + cw * 0.5,
        oy + ch * 0.4,
        cw * 0.05,
        ox + cw * 0.5,
        oy + ch * 0.55,
        cw * 0.6
      );
      bg.addColorStop(0, '#f2f2f2');
      bg.addColorStop(0.7, '#8a8a8a');
      bg.addColorStop(1, '#121212');
      dsbCtx.fillStyle = bg;
      dsbCtx.beginPath();
      dsbCtx.moveTo(ox + cw * 0.5, oy);
      dsbCtx.quadraticCurveTo(ox + cw * 0.98, oy + ch * 0.48, ox + cw * 0.5, oy + ch * 1.15);
      dsbCtx.quadraticCurveTo(ox + cw * 0.02, oy + ch * 0.48, ox + cw * 0.5, oy);
      dsbCtx.fill();
    }
  }

  const dragonScaleColor = new THREE.CanvasTexture(dsColorCanvas);
  dragonScaleColor.colorSpace = THREE.SRGBColorSpace;
  dragonScaleColor.wrapS = THREE.RepeatWrapping;
  dragonScaleColor.wrapT = THREE.RepeatWrapping;
  dragonScaleColor.repeat.set(2, 2);
  dragonScaleColor.anisotropy = maxAniso;

  const dragonScaleBump = new THREE.CanvasTexture(dsBumpCanvas);
  dragonScaleBump.wrapS = THREE.RepeatWrapping;
  dragonScaleBump.wrapT = THREE.RepeatWrapping;
  dragonScaleBump.repeat.set(2, 2);
  dragonScaleBump.anisotropy = maxAniso;

  // 7. Incandescent Red Veined Dragon Wing Membrane Texture
  const wingCanvas = document.createElement('canvas');
  wingCanvas.width = 256;
  wingCanvas.height = 256;
  const wCtx = wingCanvas.getContext('2d')!;
  const wGrad = wCtx.createRadialGradient(32, 32, 16, 128, 128, 220);
  wGrad.addColorStop(0, '#ef4444');
  wGrad.addColorStop(0.35, '#991b1b');
  wGrad.addColorStop(0.75, '#450a0a');
  wGrad.addColorStop(1, '#1c0508');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 256, 256);

  // Glowing magma veins radiating across membrane
  wCtx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
  wCtx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const ang = 0.25 + i * 0.23;
    wCtx.beginPath();
    wCtx.moveTo(12, 18);
    wCtx.quadraticCurveTo(
      Math.cos(ang) * 140,
      Math.sin(ang) * 110 + 30,
      Math.cos(ang) * 260,
      Math.sin(ang) * 260
    );
    wCtx.stroke();
  }
  const dragonWingMembrane = new THREE.CanvasTexture(wingCanvas);
  dragonWingMembrane.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft Glowing Ember Sprite
  const emberCanvas = document.createElement('canvas');
  emberCanvas.width = 64;
  emberCanvas.height = 64;
  const eCtx = emberCanvas.getContext('2d')!;
  const eGrad = eCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  eGrad.addColorStop(0, 'rgba(255,255,255,1)');
  eGrad.addColorStop(0.35, 'rgba(255,220,120,0.9)');
  eGrad.addColorStop(0.7, 'rgba(249,115,22,0.42)');
  eGrad.addColorStop(1, 'rgba(220,38,38,0)');
  eCtx.fillStyle = eGrad;
  eCtx.fillRect(0, 0, 64, 64);
  const emberSprite = new THREE.CanvasTexture(emberCanvas);
  emberSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    blackSteelColor,
    blackSteelBump,
    blackSteelRoughness,
    goldFiligreeBump,
    crimsonTabardColor,
    swordRunesAlpha,
    dragonScaleColor,
    dragonScaleBump,
    dragonWingMembrane,
    emberSprite,
    dispose: () => {
      blackSteelColor.dispose();
      blackSteelBump.dispose();
      blackSteelRoughness.dispose();
      goldFiligreeBump.dispose();
      crimsonTabardColor.dispose();
      swordRunesAlpha.dispose();
      dragonScaleColor.dispose();
      dragonScaleBump.dispose();
      dragonWingMembrane.dispose();
      emberSprite.dispose();
    },
  };
}

/**
 * Builds a draped, pleated 3D cloth cape segment with natural vertical folds and wrap-around curvature.
 */
function createDrapedCapeSegmentGeo(
  topHalfW: number,
  botHalfW: number,
  height: number,
  foldAmp: number,
  tattered: boolean,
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
      const u = ix / segX; // 0..1
      const su = u * 2 - 1; // -1..1
      const idx = iy * cols + ix;

      const x = su * halfW;
      let y = -v * height;
      if (tattered && v > 0.72) {
        const edgeFactor = (v - 0.72) / 0.28;
        const jag =
          Math.sin(u * Math.PI * 7.0) * 0.042 +
          Math.cos(u * Math.PI * 13.0) * 0.022;
        y -= Math.max(0, jag + 0.028) * edgeFactor;
      }

      // Wrap shoulder curvature + natural vertical cloth folds
      const wrapZ = (1 - su * su) * -0.055 * (1 - v * 0.45);
      const foldZ = Math.sin(su * Math.PI * 2.5) * foldAmp * (0.25 + v * 0.75);
      const swayZ = -v * 0.04;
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
 * Builds the ornate winged golden crossguard of the Espada Rúnica — Lâmina da Vigília.
 */
function createRunicCrossguardGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.22, 0.032);
  s.quadraticCurveTo(-0.15, 0.082, -0.065, 0.045);
  s.lineTo(0, 0.072);
  s.lineTo(0.065, 0.045);
  s.quadraticCurveTo(0.15, 0.082, 0.22, 0.032);
  s.lineTo(0.18, -0.026);
  s.quadraticCurveTo(0.09, 0.0, 0.045, -0.046);
  s.lineTo(0, -0.06);
  s.lineTo(-0.045, -0.046);
  s.quadraticCurveTo(-0.09, 0.0, -0.18, -0.026);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.011,
    bevelThickness: 0.011,
  });
  geo.center();
  return geo;
}

/**
 * Builds the sleek elongated beveled greatsword blade aligned along +Z (1.44m blade).
 */
function createVigilBladeGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.058, 0);
  s.lineTo(0.058, 0);
  s.lineTo(0.044, 1.15);
  s.lineTo(0, 1.44);
  s.lineTo(-0.044, 1.15);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.01,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Builds sculpted winged dragon crest emblem for Kael's breastplate.
 */
function createDragonCrestGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.1);
  s.lineTo(0.036, 0.056);
  s.lineTo(0.155, 0.105);
  s.quadraticCurveTo(0.125, 0.028, 0.085, -0.015);
  s.lineTo(0.135, -0.042);
  s.quadraticCurveTo(0.056, -0.065, 0.022, -0.108);
  s.lineTo(0, -0.145);
  s.lineTo(-0.022, -0.108);
  s.quadraticCurveTo(-0.056, -0.065, -0.135, -0.042);
  s.lineTo(-0.085, -0.015);
  s.quadraticCurveTo(-0.125, 0.028, -0.155, 0.105);
  s.lineTo(-0.036, 0.056);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  geo.center();
  return geo;
}

/**
 * Builds sculpted anatomical armor plate (pectoral, cuisse, or hip tasset).
 */
function createSculptedArmorPlateGeo(
  topW: number,
  botW: number,
  height: number,
  depth: number
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topW * 0.5, height * 0.5);
  s.quadraticCurveTo(0, height * 0.58, topW * 0.5, height * 0.5);
  s.quadraticCurveTo(topW * 0.54, 0, botW * 0.5, -height * 0.45);
  s.quadraticCurveTo(0, -height * 0.58, -botW * 0.5, -height * 0.45);
  s.quadraticCurveTo(-topW * 0.54, 0, -topW * 0.5, height * 0.5);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: Math.min(0.016, depth * 0.45),
    bevelThickness: Math.min(0.016, depth * 0.45),
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

/**
 * Builds sculpted sleek knight sabaton boot profile grounded cleanly on y = 0.
 */
function createSculptedBootGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.06, -0.04);
  s.lineTo(0.06, -0.04);
  s.quadraticCurveTo(0.072, 0.09, 0.062, 0.21);
  s.quadraticCurveTo(0.042, 0.28, 0, 0.305);
  s.quadraticCurveTo(-0.042, 0.28, -0.062, 0.21);
  s.quadraticCurveTo(-0.072, 0.09, -0.06, -0.04);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.068,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.016,
    bevelThickness: 0.016,
    curveSegments: 10,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Builds sculpted swept-back knight cranium & contoured dark beard/hair geometries (zero flat wedges).
 */
function createKnightBeardGeo(): THREE.LatheGeometry {
  const geo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -0.078),
      new THREE.Vector2(0.036, -0.06),
      new THREE.Vector2(0.066, -0.022),
      new THREE.Vector2(0.074, 0.008),
      new THREE.Vector2(0.068, 0.018),
    ],
    18,
    -Math.PI * 0.56,
    Math.PI * 1.12
  );
  return geo;
}

function createSweptHairWaveGeo(
  arcLen: number,
  radius: number,
  archHeight: number
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, archHeight * 0.85, -arcLen * 0.34),
    new THREE.Vector3(0, archHeight * 0.55, -arcLen * 0.72),
    new THREE.Vector3(0, -archHeight * 0.35, -arcLen),
  ]);
  return new THREE.TubeGeometry(curve, 10, radius, 8, false);
}

function createVigilRuneInlayGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.016, 0.06);
  s.lineTo(0.016, 0.06);
  s.lineTo(0.012, 0.96);
  s.lineTo(0, 1.08);
  s.lineTo(-0.012, 0.96);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.026,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Builds sculpted heater shield crest plate worn on Kael's left chest.
 */
function createHeaterShieldBadgeGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.062, 0.068);
  s.quadraticCurveTo(0, 0.082, 0.062, 0.068);
  s.quadraticCurveTo(0.064, -0.01, 0, -0.085);
  s.quadraticCurveTo(-0.064, -0.01, -0.062, 0.068);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Builds procedural crimson cape texture with warm golden outer borders & cloth weave.
 */
function createCrimsonCapeBorderTexture(isMobileEco: boolean): THREE.CanvasTexture {
  const w = isMobileEco ? 128 : 256;
  const h = isMobileEco ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#8d1421');
  grad.addColorStop(0.55, '#6b0d17');
  grad.addColorStop(1, '#3d060c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Vertical shaded cloth pleats
  for (let i = 0; i < 7; i++) {
    const x = (i / 6) * w;
    const fold = ctx.createLinearGradient(x - w * 0.08, 0, x + w * 0.08, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0)');
    fold.addColorStop(0.5, i % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(220,65,65,0.12)');
    fold.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fold;
    ctx.fillRect(0, 0, w, h);
  }

  // Ornate golden left & right outer borders matching the illustration
  const borderW = Math.max(8, Math.round(w * 0.075));
  const innerLine = Math.max(2, Math.round(w * 0.016));
  const goldGradL = ctx.createLinearGradient(0, 0, borderW, 0);
  goldGradL.addColorStop(0, '#c98824');
  goldGradL.addColorStop(0.5, '#f6c352');
  goldGradL.addColorStop(1, '#b6741b');
  ctx.fillStyle = goldGradL;
  ctx.fillRect(0, 0, borderW, h);

  const goldGradR = ctx.createLinearGradient(w - borderW, 0, w, 0);
  goldGradR.addColorStop(0, '#b6741b');
  goldGradR.addColorStop(0.5, '#f6c352');
  goldGradR.addColorStop(1, '#c98824');
  ctx.fillStyle = goldGradR;
  ctx.fillRect(w - borderW, 0, borderW, h);

  ctx.fillStyle = '#fef08a';
  ctx.fillRect(borderW + 2, 0, innerLine, h);
  ctx.fillRect(w - borderW - 2 - innerLine, 0, innerLine, h);

  // Subtle dark tattered bottom edge shading
  const hemGrad = ctx.createLinearGradient(0, h * 0.8, 0, h);
  hemGrad.addColorStop(0, 'rgba(10,4,8,0)');
  hemGrad.addColorStop(1, 'rgba(10,4,8,0.58)');
  ctx.fillStyle = hemGrad;
  ctx.fillRect(0, h * 0.8, w, h * 0.2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates Kael — Lâmina da Vigília AAA 3D Hero Rig faithful to official character art:
 * - Unhelmeted bearded warrior with swept-back dark hair, determined eyes & cheek scar
 * - High dark-steel armored gorget collar with warm golden trim
 * - Scratched dark-steel cuirass, diagonal leather baldric with round golden clasp & buckle
 * - Left-chest dragon heater shield badge & asymmetrical layered knight pauldrons
 * - Flowing crimson cape with golden borders, crimson waist sash & gold-rimmed tassets
 * - Broad steel runic greatsword with winged gold crossguard, cyan diamond gem & blue runes
 * - Full articulated bone hierarchy & clean dispose() of all geometries, textures & materials
 */
export function buildKaelAAAHeroRig(
  pbr: KaelPbrTextures,
  shadowPlaneGeo: THREE.BufferGeometry,
  shadowMat: THREE.Material,
  castShadows: boolean,
  isMobileEco: boolean
): KaelAAAHeroHandle {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTexs: THREE.Texture[] = [];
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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTexs.push(t);
    return t;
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

  const steelNormalMap = trackTex(
    synthesizeNormalFromTexture(pbr.blackSteelBump, 1.85)
  );
  const goldNormalMap = trackTex(
    synthesizeNormalFromTexture(pbr.goldFiligreeBump, 1.65)
  );

  // --- Calibrated PBR Materials (Aged Steel, Warm Gold, Weathered Leather, Cloth & Skin) ---
  const blackSteelMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xd0d6e2,
          map: pbr.blackSteelColor,
          roughnessMap: pbr.blackSteelRoughness,
          normalMap: steelNormalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          bumpMap: pbr.blackSteelBump,
          bumpScale: 0.022,
          roughness: 0.34,
          metalness: 0.84,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xa4afc4,
          map: pbr.blackSteelColor,
          roughnessMap: pbr.blackSteelRoughness,
          normalMap: steelNormalMap,
          normalScale: new THREE.Vector2(0.9, 0.9),
          bumpMap: pbr.blackSteelBump,
          bumpScale: 0.024,
          roughness: 0.34,
          metalness: 0.88,
          anisotropy: 0.65,
          anisotropyRotation: 0.35,
          clearcoat: 0.12,
          clearcoatRoughness: 0.44,
        }),
    true
  );

  const obsidianUnderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262d3f,
      roughness: 0.52,
      metalness: 0.65,
      normalMap: steelNormalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
    }),
    true
  );

  const goldTrimMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          roughness: 0.25,
          metalness: 0.92,
          normalMap: goldNormalMap,
          normalScale: new THREE.Vector2(0.65, 0.65),
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xf59e0b,
          roughness: 0.24,
          metalness: 0.92,
          anisotropy: 0.72,
          anisotropyRotation: 0.2,
          normalMap: goldNormalMap,
          normalScale: new THREE.Vector2(0.7, 0.7),
          clearcoat: 0.16,
          clearcoatRoughness: 0.3,
        }),
    true
  );

  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2318,
      normalMap: steelNormalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.8,
      metalness: 0.08,
    }),
    true
  );

  const skinMaps = createAnatomySkinMaps('warrior', isMobileEco ? 2 : 4, isMobileEco);
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: skinMaps.colorMap,
      normalMap: skinMaps.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.006,
      roughnessMap: skinMaps.roughnessMap,
      aoMap: skinMaps.aoMap,
      aoMapIntensity: 0.45,
      roughness: 0.56,
      metalness: 0.03,
    }),
    true
  );

  const hairMaps = createHairStrandMaps(0x221d20, isMobileEco);
  trackTex(hairMaps.colorMap);
  trackTex(hairMaps.bumpMap);
  trackTex(hairMaps.roughnessMap);
  const beardHairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hairMaps.colorMap,
      bumpMap: hairMaps.bumpMap,
      bumpScale: 0.018,
      roughnessMap: hairMaps.roughnessMap,
      roughness: 0.68,
      metalness: 0.12,
    }),
    true
  );

  const crimsonCapeBorderTex = trackTex(createCrimsonCapeBorderTexture(isMobileEco));
  const crimsonCapeMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: crimsonCapeBorderTex,
          bumpMap: pbr.crimsonTabardColor,
          bumpScale: 0.014,
          roughness: 0.8,
          metalness: 0.08,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: crimsonCapeBorderTex,
          bumpMap: pbr.crimsonTabardColor,
          bumpScale: 0.016,
          roughness: 0.8,
          metalness: 0.08,
          sheen: 0.68,
          sheenRoughness: 0.54,
          sheenColor: new THREE.Color(0xef4444),
          side: THREE.DoubleSide,
        }),
    true
  );

  const crimsonClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7e1420,
      roughness: 0.82,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    true
  );

  const eyeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.35,
      metalness: 0.02,
    })
  );

  const scarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa15c4a,
      roughness: 0.72,
      metalness: 0.02,
    })
  );

  const coolBladeSteelMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xa5b4cc,
          roughnessMap: pbr.blackSteelRoughness,
          normalMap: steelNormalMap,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughness: 0.24,
          metalness: 0.9,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xa5b4cc,
          roughnessMap: pbr.blackSteelRoughness,
          normalMap: steelNormalMap,
          normalScale: new THREE.Vector2(0.6, 0.6),
          roughness: 0.22,
          metalness: 0.92,
          anisotropy: 0.75,
          clearcoat: 0.16,
          clearcoatRoughness: 0.3,
        }),
    true
  );

  const crimsonTabardMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xf2e8e8,
          map: pbr.crimsonTabardColor,
          roughness: 0.78,
          metalness: 0.12,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xf2e8e8,
          map: pbr.crimsonTabardColor,
          roughness: 0.78,
          metalness: 0.12,
          sheen: 0.58,
          sheenRoughness: 0.56,
          sheenColor: new THREE.Color(0xfca5a5),
          side: THREE.DoubleSide,
        }),
    true
  );

  const blueRuneCol = new THREE.Color(0x0284c7);
  const blueRuneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: blueRuneCol,
      emissiveIntensity: computeBloomEmissiveIntensity(blueRuneCol, 0.9, 1.0, 1.5),
      roughness: 0.16,
      metalness: 0.2,
    })
  );

  // --- Shared Sculpted Anatomical Geometries (Sleek 1:8.0 Knight Proportions, Zero Boxes) ---
  const segS = isMobileEco ? 14 : 18;
  const segR = isMobileEco ? 14 : 20;
  const segT = isMobileEco ? 20 : 28;
  const segL = isMobileEco ? 18 : 24;

  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.5, segS, segR));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, segR));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.5, 1, isMobileEco ? 10 : 14));
  const octaGeo = trackGeo(new THREE.OctahedronGeometry(0.5, 0));
  const torusGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.042, isMobileEco ? 7 : 10, segT));

  // Sculpted anatomical muscle limb segments (quads, calves, deltoid-bicep-tricep)
  const thighCapGeo = trackGeo(
    createAnatomicalLimbGeo('thigh', {
      length: 0.46,
      radiusTop: 0.068,
      radiusMid: 0.064,
      radiusBot: 0.048,
      muscleTone: 1.08,
      isMobileEco,
    })
  );
  const shinCapGeo = trackGeo(
    createAnatomicalLimbGeo('shin', {
      length: 0.45,
      radiusTop: 0.052,
      radiusMid: 0.057,
      radiusBot: 0.036,
      muscleTone: 1.12,
      isMobileEco,
    })
  );
  const upperArmCapGeo = trackGeo(
    createAnatomicalLimbGeo('upper_arm', {
      length: 0.34,
      radiusTop: 0.054,
      radiusMid: 0.05,
      radiusBot: 0.04,
      muscleTone: 1.1,
      isMobileEco,
    })
  );

  // Vertex-sculpted Athletic V-Tapered Knight Cuirass (pectorals, sternum, clavicles, dorsal furrow)
  const cuirassGeo = trackGeo(
    createAnatomicalTorsoGeo({
      height: 0.67,
      waistRadius: 0.142,
      chestRadius: 0.225,
      depthRatio: 0.96,
      muscularity: 1.12,
      isMobileEco,
    })
  );

  // Anatomical sculpted Pelvis Core
  const pelvisGeo = trackGeo(
    createAnatomicalPelvisGeo({
      width: 0.156,
      height: 0.175,
      depthRatio: 0.88,
      isMobileEco,
    })
  );

  // Sleek Contoured Knight Shin Greave & Forearm Vambrace
  const greaveGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.052, 0.0),
        new THREE.Vector2(0.068, 0.19),
        new THREE.Vector2(0.078, 0.38),
        new THREE.Vector2(0.06, 0.43),
      ],
      segR
    )
  );

  const vambraceGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.044, 0.0),
        new THREE.Vector2(0.06, 0.15),
        new THREE.Vector2(0.066, 0.27),
        new THREE.Vector2(0.052, 0.31),
      ],
      segR
    )
  );

  // Compact Aerodynamic Layered Shoulder Pauldron Dome (no oversized shoulder boxes)
  const pauldronDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.118, segS, segR, 0, Math.PI * 2, 0, Math.PI * 0.56)
  );

  // Slim Anatomical Plates & Knight Features (Faithful to Kael Illustration)
  const cuissePlateGeo = trackGeo(createSculptedArmorPlateGeo(0.112, 0.088, 0.27, 0.032));
  const strapPlateGeo = trackGeo(createSculptedArmorPlateGeo(0.022, 0.02, 0.33, 0.01));
  const pecPlateGeo = trackGeo(createSculptedArmorPlateGeo(0.155, 0.13, 0.17, 0.04));
  const tassetUpperGeo = trackGeo(createSculptedArmorPlateGeo(0.145, 0.126, 0.155, 0.028));
  const tassetLowerGeo = trackGeo(createSculptedArmorPlateGeo(0.126, 0.095, 0.175, 0.026));
  const pouchGeo = trackGeo(createSculptedArmorPlateGeo(0.095, 0.082, 0.098, 0.044));
  const sabatonGeo = trackGeo(createSculptedBootGeo());
  const buckleGeo = trackGeo(createSculptedArmorPlateGeo(0.092, 0.078, 0.084, 0.026));
  const dragonCrestGeo = trackGeo(createDragonCrestGeo());
  const heaterShieldGeo = trackGeo(createHeaterShieldBadgeGeo());
  const beardGeo = trackGeo(createKnightBeardGeo());
  const hairTopWaveGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0, 0.0, 0.0),
        new THREE.Vector3(0, 0.03, -0.054),
        new THREE.Vector3(0, 0.018, -0.116),
        new THREE.Vector3(0, -0.02, -0.168),
      ],
      0.032,
      0.018,
      isMobileEco ? 7 : 10
    )
  );
  const hairBackWaveGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0, 0.0, 0.0),
        new THREE.Vector3(0, 0.014, -0.048),
        new THREE.Vector3(0, -0.024, -0.096),
        new THREE.Vector3(0, -0.068, -0.118),
      ],
      0.028,
      0.015,
      isMobileEco ? 6 : 9
    )
  );
  const hairForelockGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0, 0.0, 0.0),
        new THREE.Vector3(0.012, 0.012, -0.028),
        new THREE.Vector3(0.018, -0.012, -0.062),
        new THREE.Vector3(0.012, -0.036, -0.084),
      ],
      0.018,
      0.011,
      isMobileEco ? 6 : 8
    )
  );
  const crossguardGeo = trackGeo(createRunicCrossguardGeo());
  const vigilBladeGeo = trackGeo(createVigilBladeGeo());
  const vigilRuneInlayGeo = trackGeo(createVigilRuneInlayGeo());

  const swordGripGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.022, -0.155),
        new THREE.Vector2(0.026, -0.09),
        new THREE.Vector2(0.021, 0.0),
        new THREE.Vector2(0.027, 0.11),
        new THREE.Vector2(0.031, 0.16),
      ],
      segR
    )
  );
  swordGripGeo.rotateX(Math.PI / 2);

  const swordPommelGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.052),
        new THREE.Vector2(0.038, -0.03),
        new THREE.Vector2(0.052, 0.0),
        new THREE.Vector2(0.036, 0.032),
        new THREE.Vector2(0.024, 0.048),
      ],
      segR
    )
  );
  swordPommelGeo.rotateX(Math.PI / 2);

  const gemFacetGeo = trackGeo(createSculptedArmorPlateGeo(0.056, 0.056, 0.072, 0.034));

  // Sculpted Open-Front Armored Gorget Collar (phi=0 at +Z -> [0.28PI..1.72PI] opens cleanly forward!)
  const highGorgetGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.122, 0.0),
        new THREE.Vector2(0.112, 0.042),
        new THREE.Vector2(0.118, 0.084),
      ],
      segL,
      Math.PI * 0.28,
      Math.PI * 1.44
    )
  );

  // Diagonal Leather Baldric Chest Strap Curve
  const baldricCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.135, 0.56, 0.125),
    new THREE.Vector3(-0.07, 0.45, 0.175),
    new THREE.Vector3(0.01, 0.32, 0.18),
    new THREE.Vector3(0.09, 0.18, 0.155),
    new THREE.Vector3(0.145, 0.04, 0.115),
    new THREE.Vector3(0.155, -0.02, -0.05),
    new THREE.Vector3(0.03, 0.26, -0.17),
    new THREE.Vector3(-0.125, 0.55, -0.105),
    new THREE.Vector3(-0.135, 0.56, 0.125),
  ]);
  const baldricGeo = trackGeo(new THREE.TubeGeometry(baldricCurve, 32, 0.026, 8, false));

  // --- Ground Contact Shadow & Combat Aura Ring ---
  const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  contactShadow.name = 'heroContactShadow';
  contactShadow.position.y = 0.015;
  contactShadow.scale.set(0.95, 1, 0.95);
  root.add(contactShadow);

  const auraGeo = trackGeo(new THREE.RingGeometry(0.62, 0.78, isMobileEco ? 24 : 36));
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

  // --- Pelvis Group (1.03m hip height for sleek >50% leg-to-height knight silhouette) ---
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 1.03, 0);
  bodyPivot.add(pelvisGroup);
  addMesh(pelvisGroup, pelvisGeo, obsidianUnderMat, 1.0, 1.0, 0.84, 0, 0, 0);

  // --- 1. LONG ARTICULATED ANATOMICAL LEGS (HIP -> KNEE -> GREAVE -> SABATON) ---
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.122, -0.02, 0);

    // Slim upper thigh & sculpted curved cuisse armor plate + snug leather strap
    addMesh(hip, thighCapGeo, obsidianUnderMat, 1.0, 1.0, 1.04, 0, -0.235, 0);
    const cuisse = addMesh(hip, cuissePlateGeo, blackSteelMat, 1, 1, 1, side * 0.01, -0.22, 0.058);
    cuisse.rotation.y = side * 0.12;
    const thighTrim = addMesh(hip, torusGeo, leatherMat, 0.138, 0.138, 0.18, 0, -0.26, 0);
    thighTrim.rotation.x = Math.PI / 2;

    // Articulated Knee Joint (y = 0.54m)
    const knee = new THREE.Group();
    knee.position.set(0, -0.47, 0);
    hip.add(knee);

    // Compact sculpted poleyn knee guard with contoured gold crest (zero boxy shapes)
    const poleyn = addMesh(knee, sphereGeo, blackSteelMat, 0.13, 0.145, 0.12, 0, 0.01, 0.056);
    poleyn.rotation.x = 0.14;
    const poleynRim = addMesh(knee, torusGeo, goldTrimMat, 0.132, 0.132, 0.16, 0, 0.01, 0.054);
    poleynRim.rotation.x = Math.PI / 2 - 0.22;
    addMesh(knee, sphereGeo, goldTrimMat, 0.036, 0.052, 0.026, 0, 0.01, 0.106);

    // Slim shin capsule + contoured steel greave & sculpted gilded trim
    addMesh(knee, shinCapGeo, obsidianUnderMat, 1.0, 1.0, 1.0, 0, -0.23, 0);
    addMesh(knee, greaveGeo, blackSteelMat, 1.0, 1.04, 1.02, 0, -0.465, 0.004);
    addMesh(knee, cuissePlateGeo, goldTrimMat, 0.24, 0.72, 0.42, 0, -0.23, 0.064);
    const calfTopTrim = addMesh(knee, torusGeo, goldTrimMat, 0.15, 0.15, 0.18, 0, -0.11, 0.008);
    calfTopTrim.rotation.x = Math.PI / 2;
    const ankleRing = addMesh(knee, torusGeo, goldTrimMat, 0.13, 0.13, 0.18, 0, -0.42, 0);
    ankleRing.rotation.x = Math.PI / 2;

    // Sleek sculpted knight sabaton boot seated flush on y = 0.00
    addMesh(knee, sabatonGeo, blackSteelMat, 1.0, 1.0, 1.04, 0, -0.49, 0.064);
    const toeCap = addMesh(knee, cuissePlateGeo, goldTrimMat, 0.54, 0.3, 0.56, 0, -0.468, 0.134);
    toeCap.rotation.x = -Math.PI * 0.36;

    return { hip, knee };
  };
  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  pelvisGroup.add(leftLeg, rightLeg);

  // --- 2. WEATHERED LEATHER BELT, CRIMSON SASH, TABARD & GOLD-BORDERED TASSETS ---
  // Crimson waist sash beneath leather belt
  const waistSash = addMesh(pelvisGroup, torusGeo, crimsonClothMat, 0.325, 0.275, 0.52, 0, 0.01, 0);
  waistSash.rotation.x = Math.PI / 2;

  const belt = addMesh(pelvisGroup, torusGeo, leatherMat, 0.34, 0.29, 0.44, 0, 0.038, 0);
  belt.rotation.x = Math.PI / 2;
  const beltGoldRim = addMesh(pelvisGroup, torusGeo, goldTrimMat, 0.345, 0.295, 0.15, 0, 0.058, 0);
  beltGoldRim.rotation.x = Math.PI / 2;

  // Belt buckle + sapphire gem + leather hip pouch on left waist
  addMesh(pelvisGroup, buckleGeo, goldTrimMat, 1, 1, 1, 0, 0.036, 0.156);
  addMesh(pelvisGroup, gemFacetGeo, blueRuneMat, 0.72, 0.72, 0.65, 0, 0.036, 0.172);
  const hipPouch = addMesh(pelvisGroup, pouchGeo, leatherMat, 1, 1, 1, -0.165, 0.0, 0.078);
  hipPouch.rotation.y = -0.65;
  addMesh(hipPouch, sphereGeo, goldTrimMat, 0.022, 0.022, 0.016, 0, 0.012, 0.026);

  // Crimson Loincloth Tabard + Two Contoured Leather Straps with Rounded Golden Rivets
  const tabardPlaneGeo = trackGeo(createDrapedCapeSegmentGeo(0.098, 0.122, 0.48, 0.012, true, isMobileEco ? 6 : 8, 4));
  const frontTabard = addMesh(pelvisGroup, tabardPlaneGeo, crimsonTabardMat, 1, 1, 1, 0, -0.02, 0.15);
  frontTabard.rotation.x = -0.07;
  for (const side of [-1, 1] as const) {
    addMesh(frontTabard, strapPlateGeo, leatherMat, 1, 1, 1, side * 0.042, -0.18, 0.012);
    addMesh(frontTabard, sphereGeo, goldTrimMat, 0.024, 0.024, 0.016, side * 0.042, -0.33, 0.018);
  }

  // Curved Dark-Steel Hip Tassets with Prominent Golden Borders (matching illustration)
  for (const side of [-1, 1] as const) {
    const tasset = new THREE.Group();
    tasset.position.set(side * 0.172, -0.012, 0.012);
    tasset.rotation.z = side * 0.12;
    const upperGold = addMesh(tasset, tassetUpperGeo, goldTrimMat, 1.08, 1.07, 0.55, side * 0.008, -0.068, 0);
    upperGold.rotation.y = side * (Math.PI / 2);
    const upperPlate = addMesh(tasset, tassetUpperGeo, blackSteelMat, 0.96, 0.96, 1.05, 0, -0.068, 0);
    upperPlate.rotation.y = side * (Math.PI / 2);

    const lowerGold = addMesh(tasset, tassetLowerGeo, goldTrimMat, 1.08, 1.07, 0.55, side * 0.016, -0.205, 0);
    lowerGold.rotation.y = side * (Math.PI / 2);
    const lowerPlate = addMesh(tasset, tassetLowerGeo, blackSteelMat, 0.96, 0.96, 1.05, side * 0.008, -0.205, 0);
    lowerPlate.rotation.y = side * (Math.PI / 2);

    addMesh(tasset, sphereGeo, goldTrimMat, 0.022, 0.022, 0.02, side * 0.028, -0.068, 0.024);
    pelvisGroup.add(tasset);
  }

  // --- 3. SLEEK ATHLETIC V-TAPERED TORSO, DIAGONAL BALDRIC & DRAGON SHIELD BADGE ---
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.06, 0);
  pelvisGroup.add(torsoPivot);

  addMesh(torsoPivot, cuirassGeo, blackSteelMat, 1.0, 1.0, 0.76, 0, -0.03, 0);

  // Sculpted back plates & golden collar trim (chest contours come cleanly from sculpted cuirassGeo)
  for (const side of [-1, 1] as const) {
    const backPlate = addMesh(torsoPivot, pecPlateGeo, blackSteelMat, 0.92, 0.96, 0.9, side * 0.082, 0.4, -0.135);
    backPlate.rotation.set(0.12, -side * 0.22, -side * 0.08);
    const collarRim = addMesh(torsoPivot, strapPlateGeo, goldTrimMat, 0.9, 0.5, 1.2, side * 0.092, 0.54, 0.142);
    collarRim.rotation.set(0.1, -side * 0.24, side * 1.18);
  }

  // Back Heraldic Gold Crest (clean sculpted front chest without boxy vertical bar)
  addMesh(torsoPivot, heaterShieldGeo, goldTrimMat, 0.75, 0.9, 0.65, 0, 0.43, -0.17);

  // Articulated Overlapping Sculpted Abdominal Armor Faulds with gold edge accents
  const abLameGeo = trackGeo(createSculptedArmorPlateGeo(0.195, 0.172, 0.074, 0.03));
  for (let i = 0; i < 3; i++) {
    const abLame = addMesh(
      torsoPivot,
      abLameGeo,
      i === 1 ? obsidianUnderMat : blackSteelMat,
      1.0 + i * 0.05,
      1.0,
      1.0,
      0,
      0.08 + i * 0.074,
      0.118 + i * 0.01
    );
    abLame.rotation.x = -0.06;
    const abBack = addMesh(
      torsoPivot,
      abLameGeo,
      obsidianUnderMat,
      0.95 + i * 0.04,
      1.0,
      0.95,
      0,
      0.08 + i * 0.074,
      -0.11 - i * 0.008
    );
    abBack.rotation.x = 0.06;
    addMesh(torsoPivot, sphereGeo, goldTrimMat, 0.022, 0.022, 0.018, 0, 0.08 + i * 0.074, 0.138 + i * 0.01);
  }

  // Diagonal Leather Chest Baldric Strap + Golden Clasp Brooch (right collar) + Circular Gold Ring Clasp
  addMesh(torsoPivot, baldricGeo, leatherMat, 1.0, 1.0, 0.72, 0, 0, 0);
  const rightCollarBrooch = addMesh(torsoPivot, torusGeo, goldTrimMat, 0.078, 0.078, 0.18, -0.138, 0.548, 0.145);
  rightCollarBrooch.rotation.set(-0.22, -0.32, 0);
  addMesh(torsoPivot, sphereGeo, goldTrimMat, 0.052, 0.052, 0.028, -0.138, 0.548, 0.148);
  const chestStrapRing = addMesh(torsoPivot, torusGeo, goldTrimMat, 0.088, 0.088, 0.16, -0.02, 0.36, 0.178);
  chestStrapRing.rotation.set(-0.1, -0.06, 0);
  addMesh(chestStrapRing, sphereGeo, leatherMat, 0.028, 0.028, 0.02, 0, 0, 0.008);

  // Left-Chest Heraldic Dragon Shield Badge (exact placement from illustration)
  const chestBadge = new THREE.Group();
  chestBadge.position.set(0.138, 0.455, 0.162);
  chestBadge.rotation.set(-0.18, 0.32, -0.08);
  addMesh(chestBadge, heaterShieldGeo, goldTrimMat, 1.12, 1.12, 0.78, 0, 0, -0.002);
  addMesh(chestBadge, heaterShieldGeo, blackSteelMat, 0.98, 0.98, 1.05, 0, 0, 0.002);
  addMesh(chestBadge, dragonCrestGeo, goldTrimMat, 0.36, 0.42, 0.52, 0, 0.004, 0.014);
  torsoPivot.add(chestBadge);

  // Anatomical Neck + High Open-Front Armored Gorget Collar with Golden Filigree Trim
  const neckCoifGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.074, 0.0),
        new THREE.Vector2(0.056, 0.06),
        new THREE.Vector2(0.055, 0.125),
        new THREE.Vector2(0.062, 0.165),
      ],
      segR
    )
  );
  addMesh(torsoPivot, neckCoifGeo, skinMat, 1.0, 1.0, 0.96, 0, 0.625, 0.01);

  const gorgetShell = addMesh(torsoPivot, highGorgetGeo, blackSteelMat, 1.0, 1.0, 0.92, 0, 0.545, 0.01);
  const gorgetTopGold = addMesh(torsoPivot, torusGeo, goldTrimMat, 0.23, 0.215, 0.18, 0, 0.625, 0.008);
  gorgetTopGold.rotation.x = Math.PI / 2 - 0.08;
  const gorgetBaseGold = addMesh(torsoPivot, torusGeo, goldTrimMat, 0.246, 0.23, 0.18, 0, 0.548, 0.012);
  gorgetBaseGold.rotation.x = Math.PI / 2 + 0.12;

  // --- 4. ASYMMETRICAL LAYERED KNIGHT PAULDRONS (Faithful to Illustration, Zero Boxes) ---
  const shoulderX = 0.248;
  for (const side of [-1, 1] as const) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * shoulderX, 0.54, 0);
    pGroup.rotation.z = -side * 0.28;

    if (side === -1) {
      // Right Shoulder (viewer's left): 4 sleek overlapping steel shoulder/bicep lames with gold trim edges
      for (let l = 0; l < 4; l++) {
        const sc = 1.0 - l * 0.09;
        const lame = addMesh(
          pGroup,
          pauldronDomeGeo,
          l % 2 === 0 ? blackSteelMat : obsidianUnderMat,
          sc * 0.95,
          sc * 0.62,
          sc * 1.0,
          -0.018 - l * 0.022,
          0.018 - l * 0.056,
          0
        );
        lame.rotation.z = 0.34 + l * 0.14;
        const lameGold = addMesh(
          pGroup,
          torusGeo,
          goldTrimMat,
          0.228 * sc,
          0.236 * sc,
          0.16,
          -0.022 - l * 0.022,
          0.004 - l * 0.056,
          0
        );
        lameGold.rotation.set(Math.PI / 2, 0, 0.34 + l * 0.14);
      }
    } else {
      // Left Shoulder (viewer's right): Sculpted steel pauldron dome + golden border + dragon relief + crimson cape fold
      const mainDome = addMesh(pGroup, pauldronDomeGeo, blackSteelMat, 1.08, 0.94, 1.12, 0.014, 0.02, 0);
      mainDome.rotation.z = -0.3;
      const domeGoldRim = addMesh(pGroup, torusGeo, goldTrimMat, 0.262, 0.272, 0.19, 0.022, -0.002, 0);
      domeGoldRim.rotation.set(Math.PI / 2, 0, -0.3);

      const lowerLame = addMesh(pGroup, pauldronDomeGeo, obsidianUnderMat, 0.88, 0.62, 0.96, 0.044, -0.068, 0);
      lowerLame.rotation.z = -0.56;
      const lowerGold = addMesh(pGroup, torusGeo, goldTrimMat, 0.214, 0.222, 0.16, 0.048, -0.08, 0);
      lowerGold.rotation.set(Math.PI / 2, 0, -0.56);

      // Raised Golden Dragon Crest Relief on Outer Left Pauldron
      const shoulderDragon = addMesh(pGroup, dragonCrestGeo, goldTrimMat, 0.42, 0.44, 0.65, 0.108, 0.036, 0.018);
      shoulderDragon.rotation.set(-0.22, Math.PI / 2 - 0.2, 0.28);

      // Draped Crimson Cape Mantle with Gold Edge over Top of Left Shoulder
      const capeShoulderMantle = addMesh(pGroup, pauldronDomeGeo, crimsonClothMat, 0.82, 0.54, 0.96, -0.036, 0.072, -0.022);
      capeShoulderMantle.rotation.set(-0.18, 0, 0.22);
      const mantleGoldRim = addMesh(pGroup, torusGeo, goldTrimMat, 0.195, 0.21, 0.14, -0.036, 0.062, -0.022);
      mantleGoldRim.rotation.set(Math.PI / 2 - 0.18, 0, 0.22);
    }

    torsoPivot.add(pGroup);
  }

  // --- 5. UNHELMETED WARRIOR HEAD (SCULPTED CRANIUM, EYES, EARS, SWEPT DARK HAIR, BEARD & SCAR) ---
  const head = new THREE.Group();
  head.position.set(0, 0.745, 0.014);

  const kaelSkullGeo = trackGeo(
    createSculptedHumanHeadGeo({
      width: 0.098,
      height: 0.122,
      depth: 0.106,
      jawWidth: 0.98,
      cheekHollow: 0.25,
      browProminence: 1.15,
      noseProminence: 1.08,
      isMobileEco,
    })
  );
  addMesh(head, kaelSkullGeo, skinMat, 1, 1, 1, 0, 0.04, 0.008);
  addMesh(head, beardGeo, beardHairMat, 0.98, 0.92, 1.0, 0, -0.029, 0.012);

  // Tapered sculpted moustache arched cleanly above upper lip + full articulated FaceRig (lips, mouth, teeth, tongue, jaw, eyes, lids, brows, ears)
  const stacheGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0.004, 0.019, 0.105),
        new THREE.Vector3(0.021, 0.015, 0.102),
        new THREE.Vector3(0.036, 0.001, 0.092),
      ],
      0.0068,
      0.0048,
      6
    )
  );
  for (const side of [-1, 1] as const) {
    addMesh(head, stacheGeo, beardHairMat, side, 1, 1, 0, 0, 0);
  }
  const faceRig = buildDetailedHumanEyesAndEars(head, {
    eyeOffsetX: 0.036,
    eyeOffsetY: 0.052,
    eyeOffsetZ: 0.104,
    eyeScale: 1.0,
    irisColor: 0x3b82f6,
    browColor: 0x1e191c,
    skinMat,
    trackGeo,
    trackMat,
    eyebrowArchTilt: -0.24,
    skinPreset: 'warrior',
    headCenterY: 0.04,
    headCenterZ: 0.008,
    headWidth: 0.098,
    headHeight: 0.122,
    headDepth: 0.106,
  });
  const cheekScarGeo = trackGeo(new THREE.CapsuleGeometry(0.0032, 0.034, 3, 5));
  const cheekScar = addMesh(head, cheekScarGeo, scarMat, 1, 1, 0.7, 0.05, 0.04, 0.096);
  cheekScar.rotation.z = -0.52;

  // Contoured cranial hair shell + multi-layered swept-back dark hair ribbons (zero bare sphere hair)
  const scalpShellGeo = trackGeo(
    new THREE.SphereGeometry(0.104, segS, segR, 0, Math.PI * 2, 0, Math.PI * 0.62)
  );
  const scalpShell = addMesh(head, scalpShellGeo, beardHairMat, 0.96, 1.06, 1.12, 0, 0.062, -0.01);
  scalpShell.rotation.x = -0.34;

  // Swept-back top crown locks (7 layered overlapping strands)
  for (let i = -3; i <= 3; i++) {
    const absI = Math.abs(i);
    const lock = addMesh(
      head,
      hairTopWaveGeo,
      beardHairMat,
      1.0 - absI * 0.07,
      1.0,
      1.0,
      i * 0.021,
      0.122 - absI * 0.008,
      0.072 - absI * 0.012
    );
    lock.rotation.set(0.08, i * 0.13, i * 0.07);
  }

  // Layered swept nape & temple hair locks
  for (let i = -3; i <= 3; i++) {
    const absI = Math.abs(i);
    const backLock = addMesh(
      head,
      hairBackWaveGeo,
      beardHairMat,
      1.0,
      1.0,
      1.0,
      i * 0.026,
      0.066 - absI * 0.008,
      -0.06
    );
    backLock.rotation.set(0.92, i * 0.14, i * 0.06);
  }

  // Signature swept forelocks & sculpted sideburns blending smoothly into dark beard
  const forelock = addMesh(head, hairForelockGeo, beardHairMat, 1.0, 1.0, 1.0, -0.022, 0.108, 0.082);
  forelock.rotation.set(0.45, 0.2, -0.22);
  const forelockR = addMesh(head, hairForelockGeo, beardHairMat, -0.85, 0.9, 0.9, 0.026, 0.106, 0.08);
  forelockR.rotation.set(0.5, -0.18, 0.24);
  for (const side of [-1, 1] as const) {
    const sideburn = addMesh(head, hairForelockGeo, beardHairMat, side * 0.85, 1.05, 0.85, side * 0.084, 0.066, 0.036);
    sideburn.rotation.set(1.22, side * 0.18, side * -0.12);
  }

  torsoPivot.add(head);

  // --- 6. SEAMLESS DRAPED FLOWING CRIMSON CAPE WITH GOLD BORDER (Vertex-Wave Animated) ---
  const cape = new THREE.Group();
  cape.position.set(0, 0.61, -0.142);

  // Subtle crimson shoulder mantle wrap connecting cape across upper back/shoulders
  const shoulderDrape = addMesh(cape, torusGeo, crimsonClothMat, 0.4, 0.19, 0.16, 0, 0.0, 0.04);
  shoulderDrape.rotation.x = Math.PI / 2 + 0.18;
  const shoulderDrapeGold = addMesh(cape, torusGeo, goldTrimMat, 0.405, 0.195, 0.1, 0, 0.015, 0.04);
  shoulderDrapeGold.rotation.x = Math.PI / 2 + 0.18;

  const capeSegX = isMobileEco ? 10 : 14;
  const capeSegY = isMobileEco ? 10 : 14;
  const capeSheetGeo = trackGeo(createDrapedCapeSegmentGeo(0.21, 0.46, 1.32, 0.042, true, capeSegX, capeSegY));
  const capePosAttr = capeSheetGeo.getAttribute('position') as THREE.BufferAttribute;
  const capeUvAttr = capeSheetGeo.getAttribute('uv') as THREE.BufferAttribute;
  const capeRestPos = Float32Array.from(capePosAttr.array as Float32Array);

  const capeSeg1 = new THREE.Group();
  capeSeg1.rotation.x = 0.17;
  addMesh(capeSeg1, capeSheetGeo, crimsonCapeMat, 1, 1, 1, 0, 0, -0.01);

  cape.add(capeSeg1);
  torsoPivot.add(cape);

  // --- 7. LONGER PROPORTIONAL ARTICULATED ARMS (SHOULDER -> ELBOW/FOREARM -> VAMBRACE -> 5-FINGER GAUNTLET) ---
  const elbowBridgeGeo = trackGeo(createAnatomicalJointBridgeGeo(0.052, isMobileEco));
  const buildArm = (
    side: -1 | 1
  ): { arm: THREE.Group; forearm: THREE.Group; handRig: HandRigHandle } => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderX + 0.008), 0.505, 0);

    // Chainmail/dark upper arm + gold bicep band
    addMesh(arm, upperArmCapGeo, obsidianUnderMat, 1.0, 1.0, 1.0, 0, -0.17, 0);
    const upperBand = addMesh(arm, torusGeo, goldTrimMat, 0.128, 0.128, 0.17, 0, -0.305, 0);
    upperBand.rotation.x = Math.PI / 2;

    // Articulated Forearm Pivot
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.34, 0);
    arm.add(forearm);

    // Anatomical elbow joint bridge + couter plate & contoured steel vambrace with golden trim accent
    addMesh(forearm, elbowBridgeGeo, obsidianUnderMat, 1.0, 1.0, 1.0, 0, 0.0, 0);
    addMesh(forearm, pecPlateGeo, blackSteelMat, 0.36, 0.42, 0.42, side * 0.022, 0.004, -0.048);
    addMesh(forearm, vambraceGeo, blackSteelMat, 1.0, 1.02, 1.0, 0, -0.32, 0);
    addMesh(forearm, pecPlateGeo, goldTrimMat, 0.2, 0.32, 0.26, 0, -0.17, 0.056);
    const wristRim = addMesh(forearm, torusGeo, goldTrimMat, 0.116, 0.116, 0.18, 0, -0.29, 0);
    wristRim.rotation.x = Math.PI / 2;

    // Proportional articulated 5-finger armored gauntlet hand (wrist aligned naturally at hip level)
    const handRig = buildArticulatedHandRig({
      palmMat: blackSteelMat,
      fingerMat: blackSteelMat,
      knuckleMat: goldTrimMat,
      scale: 1.05,
      side,
      gripCurl: side === 1 ? 0.88 : 0.45,
      trackGeo,
    });
    handRig.group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = castShadows;
        child.receiveShadow = true;
      }
    });
    handRig.group.position.set(0, -0.34, 0.018);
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

  // --- 8. ESPADA RÚNICA — LÂMINA DA VIGÍLIA (Broad Steel Greatsword with Gold Guard & Cyan Runic Fuller) ---
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.33, 0.055);
  rightForearm.add(weaponPivot);

  // Contoured leather-wrapped hilt + rounded golden pommel (zero stacked blocks)
  addMesh(weaponPivot, swordGripGeo, leatherMat, 1, 1, 1, 0, 0, 0);
  addMesh(weaponPivot, swordPommelGeo, goldTrimMat, 1, 1, 1, 0, 0, -0.175);

  // Winged Golden Crossguard + Faceted Cyan-Blue Gem in Center
  const guard = addMesh(weaponPivot, crossguardGeo, goldTrimMat, 1.08, 0.96, 1.06, 0, 0, 0.175);
  guard.rotation.x = Math.PI / 2;
  const guardCore = addMesh(weaponPivot, gemFacetGeo, blueRuneMat, 1.05, 1.05, 1.0, 0, 0, 0.185);
  addMesh(weaponPivot, torusGeo, goldTrimMat, 0.138, 0.074, 0.3, 0, 0, 0.25);

  // Broad Forged Cool-Steel Outer Blade + Dark Steel Inner Fuller + Flush Recessed Cyan Runic Core
  addMesh(weaponPivot, vigilBladeGeo, coolBladeSteelMat, 1.18, 0.92, 1.02, 0, 0, 0.91);
  addMesh(weaponPivot, vigilBladeGeo, blackSteelMat, 0.72, 1.08, 0.98, 0, 0, 0.9);
  addMesh(weaponPivot, vigilRuneInlayGeo, blueRuneMat, 1, 1, 1, 0, 0, 0.8);

  // --- 9. LUMINOUS BLUE SLASH TRAIL ARC (Activated during Attack Showcase / Swings) ---
  const slashArcGeo = trackGeo(
    new THREE.RingGeometry(1.06, 1.9, isMobileEco ? 18 : 24, 1, -Math.PI * 0.65, Math.PI * 1.18)
  );
  slashArcGeo.rotateX(-Math.PI / 2);
  const slashArcMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const slashArcMesh = new THREE.Mesh(slashArcGeo, slashArcMat);
  slashArcMesh.position.set(0, 1.28, 0.25);
  slashArcMesh.visible = false;
  root.add(slashArcMesh);

  // --- 10. PROTECTIVE SHIELD DOME (Combat compatibility + Defense ward shimmer) ---
  const shieldDome = new THREE.Group();
  shieldDome.position.y = 1.04;
  shieldDome.visible = false;
  const domeGeo = trackGeo(new THREE.IcosahedronGeometry(1.18, 1));
  const domeWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const domeShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shieldDome.add(new THREE.Mesh(domeGeo, domeWireMat), new THREE.Mesh(domeGeo, domeShellMat));
  root.add(shieldDome);

  // --- Initial Heroic Idle Pose & Animation State ---
  rightArm.rotation.set(-0.18, -0.22, 0.44);
  rightForearm.rotation.x = -0.38;
  weaponPivot.rotation.set(-0.96, 0.52, -0.22);
  torsoPivot.rotation.set(0.075, -0.12, 0);

  let showcaseAction: HeroShowcaseAction = 'idle';
  let actionElapsed = 0;
  let animSpeedRatio = 0;
  let prevSwingTimer = 0;
  let swingParity = 1;
  let prevHitFlashTimer = 0;
  let prevHeroHp = -1;
  let heroFlashCountdown = 0;
  let heroRecoilZ = 0;
  let heroRecoilPitch = 0;
  let mountPose: MountPoseState | null = null;

  const applyLoadout = attachHeroEquipmentVisuals({
    head,
    torsoPivot,
    leftForearm,
    weaponPivot,
    armorMats: [blackSteelMat],
    trimMats: [goldTrimMat],
    weaponGlowMats: [blueRuneMat],
    baseTrimHex: 0xd49b38,
    baseWeaponGlowHex: 0x38bdf8,
    helmStyle: 'warrior_crown',
    helmScale: 1.02,
    helmOffsetY: 0.042,
    hasNativeShield: false,
    trackGeo,
    trackMat,
    castShadows,
  });

  const rig: KaelAAAHeroHandle = {
    root,
    bodyPivot,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponPivot,
    weaponAnchors: [weaponPivot],
    cape,
    shieldDome,
    auraRing,
    faceRig,
    hands: { left: leftHandRig, right: rightHandRig },
    hitFlashMeshes,
    specialSpinTimer: 0,
    lastSpecialCooldown: 0,
    deathProgress: 0,
    applyLoadout,
    setShowcaseAction: (action: HeroShowcaseAction) => {
      if (showcaseAction !== action) {
        showcaseAction = action;
        actionElapsed = 0;
      }
      if (action === 'damage') {
        heroFlashCountdown = 0.14;
        heroRecoilZ = -0.26;
        heroRecoilPitch = -0.26;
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

      if (player.swingAnimTimer > prevSwingTimer + 0.004) {
        swingParity = -swingParity;
      }
      prevSwingTimer = player.swingAnimTimer;

      // Hit detection for 80ms emissive flash & visual knockback
      const heroHitNow =
        (prevHeroHp > 0 && player.hp < prevHeroHp) ||
        player.hitFlashTimer > prevHitFlashTimer + 0.002;
      if (heroHitNow) {
        heroFlashCountdown = 0.08;
        heroRecoilZ = -0.3;
        heroRecoilPitch = -0.24;
      }
      prevHeroHp = player.hp;
      prevHitFlashTimer = player.hitFlashTimer;
      if (heroFlashCountdown > 0) {
        heroFlashCountdown = Math.max(0, heroFlashCountdown - dt);
      }
      heroRecoilZ = THREE.MathUtils.damp(heroRecoilZ, 0, 14, dt);
      heroRecoilPitch = THREE.MathUtils.damp(heroRecoilPitch, 0, 14, dt);

      // Articulated Death Fall (Combat)
      if (player.hp <= 0) {
        rig.deathProgress = Math.min(1, rig.deathProgress + dt * 2.2);
        const ease = 1 - Math.pow(1 - rig.deathProgress, 2);
        bodyPivot.scale.set(1, 1, 1);
        bodyPivot.rotation.set(-ease * Math.PI * 0.48, ease * 0.25, ease * 0.18);
        bodyPivot.position.set(0, -ease * 0.52, 0);
        leftArm.rotation.set(-ease * 0.85, 0, -ease * 0.9);
        rightArm.rotation.set(-ease * 0.7, 0, ease * 0.95);
        leftForearm.rotation.x = -ease * 0.35;
        rightForearm.rotation.x = -ease * 0.3;
        leftLeg.rotation.x = ease * 0.35;
        rightLeg.rotation.x = -ease * 0.25;
        leftLegRig.knee.rotation.x = ease * 0.45;
        rightLegRig.knee.rotation.x = ease * 0.3;
        head.rotation.x = -ease * 0.45;
        auraRing.visible = false;
        contactShadow.visible = false;
        shieldDome.visible = false;
        slashArcMesh.visible = false;
        return;
      }
      rig.deathProgress = 0;
      const mountBlend = mountPose?.active ? THREE.MathUtils.clamp(mountPose.blend, 0, 1) : 0;
      const isMounted = mountBlend > 0.02;
      auraRing.visible = !isMounted;
      contactShadow.visible = !isMounted;
      bodyPivot.rotation.set(0, 0, 0);

      // Root orientation (with Whirlwind Spin on Fúria da Lâmina or Showcase skill/ultimate)
      const isShowcaseSpecial =
        (showcaseAction === 'skill' || showcaseAction === 'ultimate') &&
        rig.specialSpinTimer <= 0 &&
        player.swingAnimTimer <= 0;
      if (rig.specialSpinTimer > 0) {
        const spinT = 1 - rig.specialSpinTimer / 0.52;
        root.rotation.y = targetYaw + spinT * Math.PI * 4;
      } else if (isShowcaseSpecial) {
        const cyc = (actionElapsed % 1.45) / 1.45;
        root.rotation.y = targetYaw + (cyc < 0.72 ? (cyc / 0.72) * Math.PI * 4 : 0);
      } else {
        root.rotation.y = targetYaw;
      }

      // Compute gait speed (combat movement OR showcase 'walk'/'run'/'move' preview)
      const combatSpeed = Math.hypot(player.vx, player.vy);
      const isShowcaseWalk = showcaseAction === 'walk' && combatSpeed < 8;
      const isShowcaseMove = (showcaseAction === 'move' || showcaseAction === 'run') && combatSpeed < 8;
      const refSpeed = Math.max(150, player.moveSpeed);
      const rawSpeedRatio = isShowcaseMove
        ? 0.96
        : isShowcaseWalk
          ? 0.52
          : combatSpeed > 8
            ? THREE.MathUtils.clamp(combatSpeed / refSpeed, 0.15, 1.35)
            : 0;
      animSpeedRatio = THREE.MathUtils.damp(animSpeedRatio, rawSpeedRatio, 13, dt);
      const moveWeight = Math.min(1, animSpeedRatio);
      const idleWeight = 1 - moveWeight;

      const phase = isShowcaseMove
        ? elapsedSec * 9.8
        : isShowcaseWalk
          ? elapsedSec * 6.2
          : player.walkPhase;
      const breath = Math.sin(elapsedSec * 2.5);
      const stride = Math.sin(phase) * 0.64 * animSpeedRatio;

      // Articulated Joint Targets (Hips, Knees, Pelvis, Torso, Shoulders, Elbows, Wrists)
      let targetLeftLegX = stride - 0.06 * idleWeight;
      let targetRightLegX = -stride + 0.05 * idleWeight;
      let targetLeftKneeX = Math.max(0.08 * idleWeight, -stride * 0.65) + 0.12 * animSpeedRatio;
      let targetRightKneeX = Math.max(0.05 * idleWeight, stride * 0.65) + 0.12 * animSpeedRatio;
      let targetLeftLegZ = -0.04 * idleWeight;
      let targetRightLegZ = 0.04 * idleWeight;

      let targetLeftArmX = -stride * 0.52 + (0.06 + breath * 0.045) * idleWeight;
      let targetLeftArmY = 0.14 * idleWeight;
      let targetLeftArmZ = -0.13 * idleWeight;
      let targetLeftForearmX = -0.3 * idleWeight - Math.max(0, stride) * 0.35;

      let targetRightArmX = stride * 0.52 + (-0.18 - breath * 0.045) * idleWeight;
      let targetRightArmY = -0.22 * idleWeight;
      let targetRightArmZ = 0.44 * idleWeight;
      let targetRightForearmX = -0.38 * idleWeight - Math.max(0, -stride) * 0.35;

      let targetWeaponRotX = -0.96 * idleWeight;
      let targetWeaponRotY = 0.52 * idleWeight;
      let targetWeaponRotZ = -0.22 * idleWeight;

      let targetTorsoPitch = 0.075 * idleWeight + 0.16 * animSpeedRatio + breath * 0.02 * idleWeight + heroRecoilPitch;
      let targetTorsoTwist = -0.12 * idleWeight + Math.sin(phase) * 0.14 * animSpeedRatio;
      let targetTorsoRoll = Math.cos(phase) * 0.05 * animSpeedRatio;
      let targetBodyY =
        Math.abs(Math.sin(phase)) * 0.09 * animSpeedRatio +
        (0.003 + breath * 0.008) * idleWeight;

      let slashOpacity = 0;
      let slashRotY = 0;
      let slashTiltZ = 0.22;
      let runeBoost = 0;
      let defendShieldActive = false;

      // Combat swing OR Showcase 'attack' looping heroic greatsword combo
      const isShowcaseAttack = showcaseAction === 'attack' && player.swingAnimTimer <= 0;
      if (player.swingAnimTimer > 0 || isShowcaseAttack) {
        const cycleDur = isShowcaseAttack ? 1.15 : 0.22;
        const p = isShowcaseAttack
          ? (actionElapsed % cycleDur) / cycleDur
          : 1 - player.swingAnimTimer / 0.22;
        const dir = isShowcaseAttack ? (Math.floor(actionElapsed / cycleDur) % 2 === 0 ? 1 : -1) : swingParity;

        if (isShowcaseAttack) {
          if (p < 0.32) {
            const w = p / 0.32;
            targetRightArmX = -1.55 * w - 0.24 * (1 - w);
            targetRightArmY = -1.15 * dir * w;
            targetRightArmZ = 0.4 * dir * w;
            targetRightForearmX = -0.45 * w;
            targetLeftArmX = -0.52 * w;
            targetLeftForearmX = -0.42 * w;
            targetTorsoTwist = -0.52 * dir * w;
            targetTorsoPitch = -0.1 * w;
            targetWeaponRotX = -0.3 * w;
          } else if (p < 0.64) {
            const s = (p - 0.32) / 0.32;
            const cleave = Math.pow(s, 0.55);
            targetRightArmX = -1.55 + cleave * 1.05;
            targetRightArmY = (-1.15 + cleave * 2.5) * dir;
            targetRightArmZ = (0.4 - cleave * 0.52) * dir;
            targetRightForearmX = -0.18;
            targetLeftArmX = -0.78;
            targetLeftForearmX = -0.35;
            targetTorsoTwist = (-0.52 + cleave * 1.1) * dir;
            targetTorsoPitch = 0.2 * Math.sin(s * Math.PI);
            targetWeaponRotX = 0.38 * Math.sin(s * Math.PI);
            targetWeaponRotY = 0.38 * dir;
            slashOpacity = Math.sin(s * Math.PI) * 0.8;
            slashRotY = (-0.9 + cleave * 1.8) * dir;
            slashTiltZ = 0.3 * dir;
            runeBoost = 0.85;
          } else {
            const r = (p - 0.64) / 0.36;
            targetRightArmX = THREE.MathUtils.lerp(-0.5, -0.24, r);
            targetRightArmY = THREE.MathUtils.lerp(1.35 * dir, -0.1, r);
            targetRightForearmX = THREE.MathUtils.lerp(-0.18, -0.34, r);
            targetTorsoTwist = THREE.MathUtils.lerp(0.58 * dir, 0, r);
            targetLeftArmX = THREE.MathUtils.lerp(-0.78, 0.08, r);
          }
        } else {
          // Fast responsive combat cleave
          const slashEase =
            p < 0.22 ? (p / 0.22) * 0.14 : 0.14 + Math.pow((p - 0.22) / 0.78, 0.55) * 0.86;
          targetRightArmX = -1.06 - Math.sin(p * Math.PI) * 0.24;
          targetRightArmY = (-1.4 + slashEase * 2.85) * dir;
          targetRightArmZ = 0.26 * dir;
          targetRightForearmX = -0.22;
          targetWeaponRotX = 0.32 * Math.sin(p * Math.PI);
          targetWeaponRotY = 0.4 * dir * (slashEase - 0.5);
          targetLeftArmX = -0.6;
          targetLeftForearmX = -0.34;
          targetTorsoTwist = (-0.4 + slashEase * 0.84) * dir;
          targetTorsoPitch += 0.14 * Math.sin(p * Math.PI);
          slashOpacity = Math.sin(p * Math.PI) * 0.66;
          slashRotY = (-0.8 + slashEase * 1.6) * dir;
          slashTiltZ = 0.26 * dir;
          runeBoost = 0.7;
        }
      } else if (showcaseAction === 'defend') {
        const guardBreath = Math.sin(elapsedSec * 3.1) * 0.025;
        targetBodyY = -0.07 + guardBreath;
        targetLeftLegX = -0.28;
        targetRightLegX = 0.22;
        targetLeftKneeX = 0.34;
        targetRightKneeX = 0.16;
        targetLeftLegZ = -0.12;
        targetRightLegZ = 0.12;
        targetTorsoPitch = 0.14;
        targetTorsoTwist = -0.34;
        targetRightArmX = -1.05 + guardBreath;
        targetRightArmY = -0.62;
        targetRightArmZ = -0.42;
        targetRightForearmX = -0.45;
        targetWeaponRotX = -0.78;
        targetWeaponRotY = 0.35;
        targetWeaponRotZ = 1.05;
        targetLeftArmX = -0.98;
        targetLeftArmY = 0.52;
        targetLeftArmZ = 0.3;
        targetLeftForearmX = -0.48;
        defendShieldActive = true;
        runeBoost = 0.45;
      } else if (showcaseAction === 'victory') {
        const pulse = Math.sin(elapsedSec * 3.2);
        targetBodyY = 0.04 + pulse * 0.02;
        targetLeftLegX = -0.14;
        targetRightLegX = 0.14;
        targetLeftKneeX = 0.12;
        targetRightKneeX = 0.08;
        targetLeftLegZ = -0.1;
        targetRightLegZ = 0.1;
        targetTorsoPitch = -0.1;
        targetTorsoTwist = 0.12;
        targetRightArmX = -2.42 + pulse * 0.06;
        targetRightArmY = 0.18;
        targetRightArmZ = 0.26;
        targetRightForearmX = -0.28;
        targetWeaponRotX = -0.35;
        targetWeaponRotY = 0;
        targetWeaponRotZ = -0.08;
        targetLeftArmX = -0.3;
        targetLeftArmZ = -0.42;
        targetLeftForearmX = -0.38;
        runeBoost = 1.05;
      } else if (showcaseAction === 'damage') {
        const dmgT = actionElapsed % 1.25;
        if (dmgT < 0.08) {
          heroFlashCountdown = 0.08;
        }
        const stagger = dmgT < 0.35 ? Math.sin((dmgT / 0.35) * Math.PI) : 0;
        targetBodyY = -0.05 * stagger;
        targetLeftKneeX = 0.28 * stagger;
        targetRightKneeX = 0.24 * stagger;
        targetTorsoPitch = -0.32 * stagger;
        targetTorsoTwist = -0.26 * stagger;
        targetTorsoRoll = 0.16 * stagger;
        targetRightArmX = -0.35 + 0.42 * stagger;
        targetRightArmZ = 0.22 + 0.4 * stagger;
        targetRightForearmX = -0.5 * stagger;
        targetLeftArmX = -0.75 * stagger;
        targetLeftArmZ = -0.2 - 0.32 * stagger;
        targetLeftForearmX = -0.45 * stagger;
      }

      // Special Whirlwind Stance (Fúria da Lâmina)
      if (rig.specialSpinTimer > 0 || isShowcaseSpecial) {
        const st =
          rig.specialSpinTimer > 0
            ? 1 - rig.specialSpinTimer / 0.52
            : Math.min(1, ((actionElapsed % 1.45) / 1.45) / 0.72);
        targetBodyY += Math.sin(st * Math.PI) * 0.44;
        targetRightArmX = -1.28;
        targetRightArmY = 0.62;
        targetRightArmZ = 0.82;
        targetRightForearmX = -0.2;
        targetLeftArmX = -0.88;
        targetLeftArmZ = -0.52;
        targetLeftForearmX = -0.35;
        targetTorsoPitch = 0.24;
        slashOpacity = 0.88;
        slashRotY = elapsedSec * 18;
        runeBoost = 1.1;
      }

      // Mounted Dragon Rider Seated Straddle, Rein Grip & Flight Lean
      if (mountBlend > 0.005 && mountPose) {
        const mb = mountBlend;
        targetLeftLegX = THREE.MathUtils.lerp(targetLeftLegX, -0.78, mb);
        targetRightLegX = THREE.MathUtils.lerp(targetRightLegX, -0.78, mb);
        targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 1.15, mb);
        targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 1.15, mb);
        targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, -0.52, mb);
        targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, 0.52, mb);
        if (player.swingAnimTimer <= 0 && rig.specialSpinTimer <= 0) {
          targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -0.76, mb);
          targetLeftArmY = THREE.MathUtils.lerp(targetLeftArmY, 0.12, mb);
          targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, -0.14, mb);
          targetLeftForearmX = THREE.MathUtils.lerp(targetLeftForearmX, -0.54, mb);
        }
        targetBodyY = THREE.MathUtils.lerp(targetBodyY, 0, mb);
        targetTorsoPitch = THREE.MathUtils.lerp(
          targetTorsoPitch,
          0.14 + mountPose.leanPitch + heroRecoilPitch,
          mb
        );
        targetTorsoRoll = THREE.MathUtils.lerp(targetTorsoRoll, mountPose.bankRoll * 0.45, mb);
      }

      // Breathing & Hit Squash
      const hitSquash = heroFlashCountdown > 0 ? 0.06 : 0;
      const breathScaleY = 1 + breath * 0.015 * idleWeight - hitSquash;
      const breathScaleXZ = 1 - breath * 0.008 * idleWeight + hitSquash * 0.8;
      bodyPivot.scale.set(breathScaleXZ, breathScaleY, breathScaleXZ);

      // Apply Framerate-Independent Damping across full skeletal hierarchy
      const jointLambda = player.swingAnimTimer > 0 || isShowcaseAttack ? 24 : 14;
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, targetLeftLegX, 16, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, targetRightLegX, 16, dt);
      leftLeg.rotation.z = THREE.MathUtils.damp(leftLeg.rotation.z, targetLeftLegZ, 14, dt);
      rightLeg.rotation.z = THREE.MathUtils.damp(rightLeg.rotation.z, targetRightLegZ, 14, dt);
      leftLegRig.knee.rotation.x = THREE.MathUtils.damp(leftLegRig.knee.rotation.x, targetLeftKneeX, 16, dt);
      rightLegRig.knee.rotation.x = THREE.MathUtils.damp(rightLegRig.knee.rotation.x, targetRightKneeX, 16, dt);

      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, jointLambda, dt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, targetLeftArmY, jointLambda, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 14, dt);
      leftForearm.rotation.x = THREE.MathUtils.damp(leftForearm.rotation.x, targetLeftForearmX, jointLambda, dt);

      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, jointLambda, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRightArmY, jointLambda, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, jointLambda, dt);
      rightForearm.rotation.x = THREE.MathUtils.damp(rightForearm.rotation.x, targetRightForearmX, jointLambda, dt);

      weaponPivot.rotation.x = THREE.MathUtils.damp(weaponPivot.rotation.x, targetWeaponRotX, 20, dt);
      weaponPivot.rotation.y = THREE.MathUtils.damp(weaponPivot.rotation.y, targetWeaponRotY, 20, dt);
      weaponPivot.rotation.z = THREE.MathUtils.damp(weaponPivot.rotation.z, targetWeaponRotZ, 20, dt);

      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, targetBodyY, 16, dt);
      bodyPivot.position.z = heroRecoilZ;
      torsoPivot.rotation.x = THREE.MathUtils.damp(torsoPivot.rotation.x, targetTorsoPitch, 16, dt);
      torsoPivot.rotation.y = THREE.MathUtils.damp(torsoPivot.rotation.y, targetTorsoTwist, 16, dt);
      torsoPivot.rotation.z = THREE.MathUtils.damp(torsoPivot.rotation.z, targetTorsoRoll, 15, dt);

      // Head Stabilization & Heroic Gaze
      const targetHeadY =
        -torsoPivot.rotation.y * 0.85 +
        (showcaseAction === 'victory' ? 0 : Math.sin(elapsedSec * 1.25) * 0.07 * idleWeight);
      const targetHeadX =
        showcaseAction === 'victory'
          ? -0.22
          : -torsoPivot.rotation.x * 0.55 + breath * 0.022 * idleWeight;
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 12, dt);
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, targetHeadX, 12, dt);

      // Natural Traveling Wind Wave on Seamless Pleated Crimson Cape
      const mountWindExtra = mountPose?.active
        ? mountPose.isBoosting
          ? 0.48
          : mountPose.isMoving
            ? 0.28
            : 0.14
        : 0;
      const windAmp =
        (0.18 + animSpeedRatio * 0.28) * moveWeight +
        (showcaseAction === 'victory' ? 0.18 : 0.08) * idleWeight +
        mountWindExtra * mountBlend;
      const windSpeed =
        mountPose?.active && (mountPose.isMoving || mountPose.isBoosting)
          ? mountPose.isBoosting
            ? 10.5
            : 7.4
          : moveWeight > 0.2
            ? 6.8
            : showcaseAction === 'victory'
              ? 4.2
              : 2.3;
      const w1 = Math.sin(elapsedSec * windSpeed);

      capeSeg1.rotation.x = THREE.MathUtils.damp(capeSeg1.rotation.x, 0.16 + windAmp * 0.72 + w1 * 0.06, 10, dt);
      capeSeg1.rotation.z = THREE.MathUtils.damp(capeSeg1.rotation.z, Math.cos(elapsedSec * 1.6) * 0.035, 10, dt);

      const cArr = capePosAttr.array as Float32Array;
      for (let i = 0; i < capePosAttr.count; i++) {
        const v = 1 - capeUvAttr.getY(i);
        const u = capeUvAttr.getX(i) * 2 - 1;
        const idx = i * 3;
        cArr[idx] = capeRestPos[idx] + Math.sin(elapsedSec * (windSpeed * 0.65) - v * 2.2) * 0.024 * v;
        cArr[idx + 1] = capeRestPos[idx + 1];
        cArr[idx + 2] =
          capeRestPos[idx + 2] +
          Math.sin(elapsedSec * windSpeed - v * 3.8 + u * 0.85) * (0.04 + windAmp * 0.16) * v * v;
      }
      capePosAttr.needsUpdate = true;
      if (!isMobileEco) {
        capeSheetGeo.computeVertexNormals();
      }

      // Subtle Front Tabard Sway
      frontTabard.rotation.x = -0.08 + Math.max(0, stride * 0.35) + Math.sin(elapsedSec * 2.1) * 0.025;

      // Arcane Blue Sword Runes + Crossguard Gem Pulse
      const pulse = 0.88 + Math.sin(elapsedSec * 3.0) * 0.12 + runeBoost * 0.3;
      blueRuneMat.emissiveIntensity =
        computeBloomEmissiveIntensity(blueRuneCol, 0.9, 1.0, 1.5) * pulse;
      const gcPulse = 1.0 + Math.sin(elapsedSec * 3.0) * 0.04;
      guardCore.scale.set(1.05 * gcPulse, 1.05 * gcPulse, 1.0 * gcPulse);

      // Arcane Slash Trail Ribbon
      slashArcMesh.visible = slashOpacity > 0.02;
      if (slashArcMesh.visible) {
        slashArcMat.opacity = slashOpacity;
        slashArcMesh.rotation.set(0.15, slashRotY, slashTiltZ);
      }

      // Shield Dome (Combat Shield OR Defense Posture Ward)
      const shieldOn = player.shieldTimer > 0 || player.invulnerableTimer > 0 || defendShieldActive;
      shieldDome.visible = shieldOn;
      if (shieldOn) {
        shieldDome.rotation.y = elapsedSec * 1.6;
        shieldDome.rotation.x = Math.sin(elapsedSec * 2.1) * 0.18;
        const sScale = defendShieldActive ? 0.96 + Math.sin(elapsedSec * 6) * 0.02 : 1 + Math.sin(elapsedSec * 8) * 0.03;
        shieldDome.scale.setScalar(sScale);
      }

      auraRing.rotation.z = elapsedSec * 0.65;

      // Facial expressions (blink, brow furrow, jaw roar/battle cry) & 5-finger articulation
      const faceExpr: FacialExpressionState =
        heroFlashCountdown > 0 || showcaseAction === 'damage'
          ? 'damage'
          : player.swingAnimTimer > 0 ||
              isShowcaseAttack ||
              rig.specialSpinTimer > 0 ||
              isShowcaseSpecial
            ? 'attack'
            : defendShieldActive
              ? 'defend'
              : showcaseAction === 'victory'
                ? 'victory'
                : moveWeight > 0.25
                  ? 'move'
                  : 'idle';
      faceRig.update(faceExpr, elapsedSec, dt, 1.0);
      rightHandRig.setPose(
        faceExpr === 'attack' ? 0.98 : 0.88,
        faceExpr === 'attack' ? 0.02 : 0.05
      );
      leftHandRig.setPose(
        defendShieldActive ? 0.85 : faceExpr === 'victory' ? 0.25 : 0.48 + breath * 0.06,
        faceExpr === 'victory' ? 0.14 : 0.07
      );

      // Crisp 80ms Emissive Hit Flash
      const flashActive = heroFlashCountdown > 0;
      const flashHex = heroFlashCountdown > 0.04 ? 0xffffff : 0xef4444;
      const flashInt = heroFlashCountdown > 0.04 ? 1.65 : 1.35;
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
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTexs.forEach((t) => t.dispose());
      ownedGeos.length = 0;
      ownedMats.length = 0;
      ownedTexs.length = 0;
      hitFlashMeshes.length = 0;
    },
  };

  return rig;
}

/**
 * Builds Kael's Red & Black AAA Companion Dragon (or any elemental Campaign Dragon with AAA detailing):
 * - Obsidian-black & deep crimson textured realistic scales
 * - Huge articulated multi-bone 3D wings with incandescent veined red membranes
 * - Pointed swept horns, glowing crimson eyes & articulated fiery jaw
 * - 4 detailed clawed legs + 3-segment sinuous articulated spiked tail
 * - Independent animations: wing flapping, head look, breathing, tail wave,
 *   magic fire/ember particles, and volumetric fire-breath bursts!
 */
export function buildCompanionDragonAAARig(
  dragonId: DragonId | 'kael_guardian' | 'lunara_guardian',
  pbr: KaelPbrTextures,
  shadowPlaneGeo: THREE.BufferGeometry,
  shadowMat: THREE.Material,
  castShadows: boolean,
  isMobileEco: boolean,
  evolutionStage: DragonEvolutionStage = 'jovem'
): CompanionDragonAAAHandle {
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
  const def =
    isKaelGuardian || isLunaraGuardian
      ? DRAGON_EGG_MAP.ignar
      : DRAGON_EGG_MAP[dragonId];

  const primaryCol = isKaelGuardian
    ? new THREE.Color(0x281016) // Deep obsidian-black crimson scales
    : isLunaraGuardian
      ? new THREE.Color(0xc81e1e) // Vibrant ruby-red dragon scales
      : new THREE.Color(def.primaryColor);
  const secondaryCol = isKaelGuardian
    ? new THREE.Color(0xb91c1c) // Rich crimson armor belly/plates
    : isLunaraGuardian
      ? new THREE.Color(0xf97316) // Blazing molten-orange belly/crests
      : new THREE.Color(def.secondaryColor);
  const glowCol = isKaelGuardian
    ? new THREE.Color(0xff3b2f) // Piercing fiery crimson-orange eyes & fire
    : isLunaraGuardian
      ? new THREE.Color(0xff8c1a) // Bright amber-orange eyes & fire
      : new THREE.Color(def.glowColor);
  const membraneCol = isKaelGuardian
    ? new THREE.Color(0xdc2626)
    : isLunaraGuardian
      ? new THREE.Color(0xea580c)
      : new THREE.Color(def.primaryColor);
  const imperialGoldCol = new THREE.Color(0xfde047);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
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

  const scaleBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isKaelGuardian ? 0xffffff : primaryCol,
      map: isKaelGuardian ? pbr.dragonScaleColor : null,
      bumpMap: pbr.dragonScaleBump,
      bumpScale: 0.055 + (tier - 1) * 0.008,
      roughness: Math.max(0.22, 0.38 - (tier - 1) * 0.035),
      metalness: Math.min(0.74, 0.46 + (tier - 1) * 0.065),
    })
  );

  const bellyPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: secondaryCol,
      roughness: Math.max(0.26, 0.44 - (tier - 1) * 0.04),
      metalness: Math.min(0.68, 0.36 + (tier - 1) * 0.07),
      emissive: membraneCol,
      emissiveIntensity: 0.18 + (tier - 1) * 0.09,
      bumpMap: pbr.dragonScaleBump,
      bumpScale: 0.03,
    })
  );

  const boneHornMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isLendario ? 0x3b2d18 : 0x1e161a,
      roughness: isLendario ? 0.24 : 0.36,
      metalness: isLendario ? 0.82 : 0.58,
      emissive: isLendario ? imperialGoldCol : 0x000000,
      emissiveIntensity: isLendario ? 0.28 : 0,
    })
  );

  const wingMembraneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isKaelGuardian || isLunaraGuardian ? 0xffffff : membraneCol,
      map: isKaelGuardian || isLunaraGuardian ? pbr.dragonWingMembrane : null,
      emissive: glowCol,
      emissiveIntensity:
        (isKaelGuardian || isLunaraGuardian ? 0.68 : 0.34) + (tier - 1) * 0.12,
      roughness: Math.max(0.32, 0.52 - (tier - 1) * 0.04),
      metalness: 0.12 + (tier - 1) * 0.04,
      side: THREE.DoubleSide,
    })
  );

  const glowEyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff1f2,
      emissive: glowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(
        glowCol,
        1.8 + (tier - 1) * 0.25,
        2.5,
        5.5
      ),
      roughness: 0.1,
      metalness: 0.1,
    })
  );

  const imperialCrownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: imperialGoldCol,
      emissiveIntensity: isLendario ? 1.85 : 0.9,
      roughness: 0.18,
      metalness: 0.85,
    })
  );

  // Local sculpted dragon geometries (zero BoxGeometry)
  const dragonPlateGeo = trackGeo(createSculptedArmorPlateGeo(0.92, 0.78, 0.62, 0.24));
  dragonPlateGeo.rotateX(Math.PI / 2);
  const skullGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.32),
        new THREE.Vector2(0.24, -0.22),
        new THREE.Vector2(0.28, 0.02),
        new THREE.Vector2(0.22, 0.22),
        new THREE.Vector2(0.12, 0.34),
        new THREE.Vector2(0.0, 0.38),
      ],
      12
    )
  );
  skullGeo.rotateX(Math.PI / 2);
  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.5, 14, 10));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.5, 1, 8));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));

  const torsoGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.78),
        new THREE.Vector2(0.24, -0.62),
        new THREE.Vector2(0.42, -0.22),
        new THREE.Vector2(0.52, 0.18),
        new THREE.Vector2(0.44, 0.54),
        new THREE.Vector2(0.24, 0.78),
        new THREE.Vector2(0.0, 0.84),
      ],
      14
    )
  );

  // Swept curved dragon horn
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.06, 0.22, -0.14),
    new THREE.Vector3(0.14, 0.42, -0.36),
    new THREE.Vector3(0.1, 0.56, -0.52),
  ]);
  const hornGeo = trackGeo(new THREE.TubeGeometry(hornCurve, 10, 0.045, 7, false));

  // Large scalloped bat-like inner & outer wing membranes
  const innerWingShape = new THREE.Shape();
  innerWingShape.moveTo(0, 0);
  innerWingShape.lineTo(0.92, 0.28);
  innerWingShape.lineTo(0.86, -0.46);
  innerWingShape.quadraticCurveTo(0.52, -0.26, 0.22, -0.52);
  innerWingShape.quadraticCurveTo(0.08, -0.28, 0, -0.35);
  innerWingShape.closePath();
  const innerWingGeo = trackGeo(new THREE.ShapeGeometry(innerWingShape, 6));

  const outerWingShape = new THREE.Shape();
  outerWingShape.moveTo(0, 0.26);
  outerWingShape.lineTo(1.22, 0.46);
  outerWingShape.quadraticCurveTo(0.98, -0.12, 0.88, -0.54);
  outerWingShape.quadraticCurveTo(0.58, -0.26, 0.36, -0.64);
  outerWingShape.quadraticCurveTo(0.16, -0.34, 0, -0.46);
  outerWingShape.closePath();
  const outerWingGeo = trackGeo(new THREE.ShapeGeometry(outerWingShape, 6));

  const shadowScales = [0.85, 1.05, 1.18, 1.32, 1.46] as const;
  const bodyScales = [0.56, 0.68, 0.78, 0.86, 0.94] as const;
  const wingSpanScales = [0.88, 1.0, 1.12, 1.2, 1.28] as const;
  const hornScales = [0.68, 1.08, 1.26, 1.44, 1.62] as const;
  const hoverBases = [1.92, 2.04, 2.12, 2.2, 2.28] as const;

  // Ground shadow disc (hidden automatically when hovered as shoulder showcase companion)
  const shadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  shadow.name = 'dragonGroundShadow';
  shadow.position.y = 0.02;
  shadow.scale.setScalar(shadowScales[tier - 1]);
  root.add(shadow);

  // Elemental combat ground seal (kept at y < 0.1 so studio pedestals hide it automatically while arena combat displays it)
  const groundAuraGeo = trackGeo(new THREE.RingGeometry(0.62, 0.74, 28));
  groundAuraGeo.rotateX(-Math.PI / 2);
  const groundAuraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: glowCol,
      transparent: true,
      opacity: 0.36 + (tier - 1) * 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const groundAuraMesh = new THREE.Mesh(groundAuraGeo, groundAuraMat);
  groundAuraMesh.name = 'dragonGroundAura';
  groundAuraMesh.position.y = 0.055;
  groundAuraMesh.scale.setScalar(shadowScales[tier - 1] * 1.04);
  root.add(groundAuraMesh);

  const s = bodyScales[tier - 1];
  const wingSpan = wingSpanScales[tier - 1];

  // 1. Sculpted Scaled Torso + Overlapping Ventral Armor Plates
  const torso = new THREE.Mesh(torsoGeo, scaleBodyMat);
  torso.scale.set(s * 0.72, s * 0.88, s * 0.68);
  torso.rotation.x = Math.PI * 0.46;
  torso.castShadow = castShadows;
  bodyPivot.add(torso);

  for (let i = 0; i < 4; i++) {
    const plate = new THREE.Mesh(dragonPlateGeo, bellyPlateMat);
    plate.scale.set(s * (0.52 - i * 0.045), s * 0.56, s * 0.42);
    plate.position.set(0, -s * 0.22 + i * s * 0.04, s * 0.34 - i * s * 0.24);
    plate.rotation.x = 0.28;
    bodyPivot.add(plate);
  }

  // Reinforced Armored Shoulder Pauldrons (Adulto+)
  if (isAdultoPlus) {
    for (const side of [-1, 1] as const) {
      const pauldron = new THREE.Mesh(
        dragonPlateGeo,
        isLendario ? imperialCrownMat : bellyPlateMat
      );
      pauldron.scale.set(s * 0.28, s * 0.62, s * 0.58);
      pauldron.position.set(side * s * 0.38, s * 0.14, s * 0.22);
      pauldron.rotation.set(0.18, side * 0.24, -side * 0.36);
      bodyPivot.add(pauldron);

      const shoulderSpike = new THREE.Mesh(
        coneGeo,
        isAncestralPlus ? glowEyeMat : boneHornMat
      );
      shoulderSpike.scale.set(s * 0.085, s * (isLendario ? 0.4 : 0.3), s * 0.085);
      shoulderSpike.position.set(side * s * 0.48, s * 0.28, s * 0.18);
      shoulderSpike.rotation.set(-0.25, 0, -side * 0.52);
      bodyPivot.add(shoulderSpike);
    }
  }

  // Dorsal Obsidian & Glowing Spines along back (grow taller and more luminous per tier)
  const spineCount = isAncestralPlus ? 6 : 5;
  const spineHeightBoost = 1 + (tier - 1) * 0.14;
  for (let i = 0; i < spineCount; i++) {
    const useGlow =
      isLendario
        ? i % 2 === 0
        : isAncestralPlus
          ? i % 2 === 1 || i === 0
          : i % 2 === 1;
    const spMat = isLendario && i === 0 ? imperialCrownMat : useGlow ? glowEyeMat : boneHornMat;
    const sp = new THREE.Mesh(coneGeo, spMat);
    sp.scale.set(
      s * (0.11 + (tier - 1) * 0.008),
      s * (0.34 - i * 0.032) * spineHeightBoost,
      s * 0.14
    );
    sp.position.set(0, s * 0.28 - i * s * 0.028, s * 0.42 - i * s * 0.21);
    sp.rotation.x = -0.38;
    bodyPivot.add(sp);
  }

  // 2. Muscular S-Curved Neck + Fierce Horned Head + Articulated Jaw + Fire Breath Cone
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, s * 0.16, s * 0.56);
  const neck1 = new THREE.Mesh(cylGeo, scaleBodyMat);
  neck1.scale.set(s * 0.34, s * 0.66, s * 0.34);
  neck1.position.set(0, s * 0.22, s * 0.22);
  neck1.rotation.x = 0.65;
  neckGroup.add(neck1);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, s * 0.52, s * 0.54);

  // Sculpted Armored Skull & Tapered Snout
  const skull = new THREE.Mesh(skullGeo, scaleBodyMat);
  skull.scale.set(s * 0.92, s * 0.72, s * 0.88);
  headGroup.add(skull);

  const snout = new THREE.Mesh(skullGeo, scaleBodyMat);
  snout.scale.set(s * 0.62, s * 0.44, s * 0.76);
  snout.position.set(0, -s * 0.02, s * 0.4);
  headGroup.add(snout);

  // Articulated Lower Jaw with Sculpted Mandible, Fangs & Glowing Fiery Tongue
  const lowerJaw = new THREE.Group();
  lowerJaw.position.set(0, -s * 0.12, s * 0.12);
  const compMandibleGeo = trackGeo(new THREE.SphereGeometry(s * 0.22, 14, 10));
  const jmPos = compMandibleGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < jmPos.count; i++) {
    const vx = jmPos.getX(i);
    const vy = jmPos.getY(i);
    const vz = jmPos.getZ(i);
    const nz = vz / (s * 0.22);
    const newX = vx * (nz > 0 ? 0.92 * (1 - nz * 0.42) : 1.04);
    const newY = vy * 0.42;
    const newZ = vz * 1.65;
    jmPos.setXYZ(i, newX, newY, newZ);
  }
  compMandibleGeo.computeVertexNormals();
  const jawBone = new THREE.Mesh(compMandibleGeo, bellyPlateMat);
  jawBone.position.set(0, -s * 0.02, s * 0.26);
  lowerJaw.add(jawBone);

  // Fiery mouth tongue & maw energy core
  const mouthFireCore = new THREE.Mesh(sphereGeo, glowEyeMat);
  mouthFireCore.scale.set(s * 0.16, s * 0.07, s * 0.34);
  mouthFireCore.position.set(0, s * 0.02, s * 0.26);
  lowerJaw.add(mouthFireCore);

  const compFangGeo = trackGeo(new THREE.ConeGeometry(s * 0.028, s * 0.11, 7));
  for (const side of [-1, 1] as const) {
    const uf = new THREE.Mesh(compFangGeo, boneHornMat);
    uf.position.set(side * s * 0.11, -s * 0.1, s * 0.52);
    uf.rotation.x = Math.PI;
    headGroup.add(uf);

    const lf = new THREE.Mesh(compFangGeo, boneHornMat);
    lf.scale.setScalar(0.8);
    lf.position.set(side * s * 0.09, s * 0.03, s * 0.4);
    lowerJaw.add(lf);
  }
  headGroup.add(lowerJaw);

  // Glowing Eyes + Swept Pointed Horns (scale & crown complexity grow per Evolution Stage)
  const hornScaleMult = hornScales[tier - 1];
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(sphereGeo, glowEyeMat);
    eye.scale.set(s * 0.11, s * 0.085, s * 0.12);
    eye.position.set(side * s * 0.2, s * 0.08, s * 0.24);
    headGroup.add(eye);

    const primaryHornMat = isLendario
      ? imperialCrownMat
      : isAncestralPlus
        ? bellyPlateMat
        : boneHornMat;
    const horn = new THREE.Mesh(hornGeo, primaryHornMat);
    horn.scale.set(side * s * hornScaleMult, s * hornScaleMult, s * hornScaleMult);
    horn.position.set(side * s * 0.14, s * 0.14, -s * 0.08);
    headGroup.add(horn);

    // Cheek barb horn (Jovem+)
    if (!isFilhote) {
      const barb = new THREE.Mesh(coneGeo, isAncestralPlus ? bellyPlateMat : boneHornMat);
      barb.scale.set(s * 0.09, s * (0.28 + (tier - 1) * 0.055), s * 0.09);
      barb.position.set(side * s * 0.26, -s * 0.02, -s * 0.12);
      barb.rotation.set(-0.65, 0, -side * 0.78);
      headGroup.add(barb);
    }

    // Secondary luminous crown crest horns (Ancestral+)
    if (isAncestralPlus) {
      const crownHorn = new THREE.Mesh(hornGeo, glowEyeMat);
      const crownScale = isLendario ? 0.94 : 0.78;
      crownHorn.scale.set(side * s * crownScale, s * (crownScale + 0.1), s * crownScale);
      crownHorn.position.set(side * s * 0.08, s * 0.2, -s * 0.14);
      crownHorn.rotation.x = 0.28;
      headGroup.add(crownHorn);
    }
  }

  // Imperial Central Crown Spire & Brow Jewel (Lendário exclusive)
  if (isLendario) {
    const centralSpire = new THREE.Mesh(coneGeo, imperialCrownMat);
    centralSpire.scale.set(s * 0.12, s * 0.54, s * 0.12);
    centralSpire.position.set(0, s * 0.34, -s * 0.06);
    centralSpire.rotation.x = -0.22;
    headGroup.add(centralSpire);

    const browGem = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(s * 0.09, 0)),
      glowEyeMat
    );
    browGem.position.set(0, s * 0.18, s * 0.26);
    headGroup.add(browGem);
  }

  // Dynamic Volumetric Fire Breath Stream (erupting from dragon mouth)
  const fireBreathGroup = new THREE.Group();
  fireBreathGroup.position.set(0, -s * 0.06, s * 0.66);
  fireBreathGroup.visible = false;

  const fireOuterGeo = trackGeo(new THREE.ConeGeometry(0.42, 2.3, 12, 1, true));
  fireOuterGeo.translate(0, 1.15, 0);
  fireOuterGeo.rotateX(Math.PI / 2);
  const fireOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: isKaelGuardian || isLunaraGuardian ? 0xff4500 : primaryCol,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const fireInnerGeo = trackGeo(new THREE.ConeGeometry(0.22, 1.9, 10, 1, true));
  fireInnerGeo.translate(0, 0.95, 0);
  fireInnerGeo.rotateX(Math.PI / 2);
  const fireInnerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: isKaelGuardian || isLunaraGuardian ? 0xfef08a : glowCol,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  fireBreathGroup.add(
    new THREE.Mesh(fireOuterGeo, fireOuterMat),
    new THREE.Mesh(fireInnerGeo, fireInnerMat)
  );
  headGroup.add(fireBreathGroup);

  neckGroup.add(headGroup);
  bodyPivot.add(neckGroup);

  // 3. Detailed Clawed Dragon Limbs (4 legs with curved obsidian talons)
  const legDefs = [
    { x: -0.32, y: -0.22, z: 0.32 },
    { x: 0.32, y: -0.22, z: 0.32 },
    { x: -0.3, y: -0.24, z: -0.34 },
    { x: 0.3, y: -0.24, z: -0.34 },
  ];
  for (const ld of legDefs) {
    const legG = new THREE.Group();
    legG.position.set(ld.x * s, ld.y * s, ld.z * s);
    const upper = new THREE.Mesh(cylGeo, scaleBodyMat);
    upper.scale.set(s * 0.16, s * 0.36, s * 0.16);
    upper.rotation.x = 0.45;
    legG.add(upper);
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(coneGeo, boneHornMat);
      claw.scale.set(s * 0.055, s * 0.22, s * 0.055);
      claw.position.set(c * s * 0.06, -s * 0.24, s * 0.14);
      claw.rotation.x = Math.PI * 0.62;
      legG.add(claw);
    }
    bodyPivot.add(legG);
  }

  // 4. Long Articulated 3-Segment Sinuous Tail with Spiked Fin Tip (+ Twin Elemental Blades for Adulto+)
  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, -s * 0.04, -s * 0.62);
  const tMesh1 = new THREE.Mesh(cylGeo, scaleBodyMat);
  tMesh1.scale.set(s * 0.26, s * 0.68, s * 0.26);
  tMesh1.rotation.x = Math.PI / 2;
  tMesh1.position.z = -s * 0.34;
  tailSeg1.add(tMesh1);

  const tailSeg2 = new THREE.Group();
  tailSeg2.position.set(0, 0, -s * 0.66);
  const tMesh2 = new THREE.Mesh(cylGeo, scaleBodyMat);
  tMesh2.scale.set(s * 0.18, s * 0.68, s * 0.18);
  tMesh2.rotation.x = Math.PI / 2;
  tMesh2.position.z = -s * 0.34;
  tailSeg2.add(tMesh2);
  tailSeg1.add(tailSeg2);

  const tailSeg3 = new THREE.Group();
  tailSeg3.position.set(0, 0, -s * 0.64);
  const tMesh3 = new THREE.Mesh(coneGeo, scaleBodyMat);
  tMesh3.scale.set(s * 0.14, s * 0.66, s * 0.14);
  tMesh3.rotation.x = -Math.PI / 2;
  tMesh3.position.z = -s * 0.32;
  tailSeg3.add(tMesh3);

  const tailSpade = new THREE.Mesh(
    coneGeo,
    isLendario ? imperialCrownMat : bellyPlateMat
  );
  tailSpade.scale.set(s * (0.24 + (tier - 1) * 0.03), s * (0.36 + (tier - 1) * 0.04), s * 0.08);
  tailSpade.rotation.x = -Math.PI / 2;
  tailSpade.position.z = -s * 0.56;
  tailSeg3.add(tailSpade);

  if (isAdultoPlus) {
    for (const side of [-1, 1] as const) {
      const twinFin = new THREE.Mesh(coneGeo, glowEyeMat);
      twinFin.scale.set(s * 0.13, s * (isAncestralPlus ? 0.42 : 0.32), s * 0.06);
      twinFin.position.set(side * s * 0.16, 0, -s * 0.46);
      twinFin.rotation.set(-Math.PI / 2, 0, side * 0.48);
      tailSeg3.add(twinFin);
    }
  }

  tailSeg2.add(tailSeg3);
  bodyPivot.add(tailSeg1);

  // 5. Huge Detailed Articulated Wings (Bone Spars + Thumb Claws + Progressive Wingspan)
  const buildWing = (side: -1 | 1) => {
    const wingRoot = new THREE.Group();
    wingRoot.position.set(side * s * 0.28, s * 0.2, s * 0.12);
    const ws = s * wingSpan;

    // Leading arm bone spar
    const innerBone = new THREE.Mesh(cylGeo, boneHornMat);
    innerBone.scale.set(s * 0.085, ws * 1.0, s * 0.085);
    innerBone.position.set(side * ws * 0.46, ws * 0.14, 0);
    innerBone.rotation.z = side * (Math.PI * 0.41);
    wingRoot.add(innerBone);

    // Inner incandescent membrane
    const innerMem = new THREE.Mesh(innerWingGeo, wingMembraneMat);
    innerMem.scale.set(side * ws * 1.0, ws * 1.0, s);
    innerMem.castShadow = castShadows;
    wingRoot.add(innerMem);

    // Outer articulated wing tip (wrist joint + clawed thumb + finger spars + outer membrane)
    const wingTip = new THREE.Group();
    wingTip.position.set(side * ws * 0.9, ws * 0.26, 0);

    const thumbClaw = new THREE.Mesh(
      coneGeo,
      isLendario ? imperialCrownMat : boneHornMat
    );
    thumbClaw.scale.set(s * 0.075, s * (0.26 + (tier - 1) * 0.04), s * 0.075);
    thumbClaw.position.set(side * ws * 0.04, ws * 0.14, s * 0.06);
    thumbClaw.rotation.set(0.4, 0, -side * 0.35);
    wingTip.add(thumbClaw);

    // 3 radiating wing finger bones
    const fingerAngles = [0.24, -0.22, -0.68];
    const fingerLens = [1.28, 1.05, 0.85];
    for (let f = 0; f < 3; f++) {
      const fBone = new THREE.Mesh(cylGeo, boneHornMat);
      fBone.scale.set(s * 0.055, ws * fingerLens[f], s * 0.055);
      const ang = fingerAngles[f];
      fBone.position.set(
        side * Math.cos(ang) * ws * fingerLens[f] * 0.5,
        Math.sin(ang) * ws * fingerLens[f] * 0.5,
        0
      );
      fBone.rotation.z = side * (Math.PI / 2 - ang);
      wingTip.add(fBone);
    }

    const outerMem = new THREE.Mesh(outerWingGeo, wingMembraneMat);
    outerMem.scale.set(side * ws * 1.0, ws * 1.0, s);
    outerMem.castShadow = castShadows;
    wingTip.add(outerMem);

    wingRoot.add(wingTip);
    bodyPivot.add(wingRoot);
    return { wingRoot, wingTip };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // 6. Magical Ember Particles Orbiting Dragon (Pre-allocated, scales with evolution tier)
  const DRAGON_PARTICLES = isMobileEco
    ? 10 + (tier - 1) * 2
    : 18 + (tier - 1) * 5;
  const dpPos = new Float32Array(DRAGON_PARTICLES * 3);
  const dpPhase = new Float32Array(DRAGON_PARTICLES);
  const dpRad = new Float32Array(DRAGON_PARTICLES);
  for (let i = 0; i < DRAGON_PARTICLES; i++) {
    dpPhase[i] = (i / DRAGON_PARTICLES) * Math.PI * 2;
    dpRad[i] = 0.52 + (i % 4) * (0.22 + (tier - 1) * 0.03);
  }
  const dpGeo = trackGeo(new THREE.BufferGeometry());
  const dpPosAttr = new THREE.BufferAttribute(dpPos, 3);
  dpGeo.setAttribute('position', dpPosAttr);
  const dpMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.12 + (tier - 1) * 0.018,
      map: pbr.emberSprite,
      color: isLendario ? imperialGoldCol : glowCol,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const dragonMotes = new THREE.Points(dpGeo, dpMat);
  bodyPivot.add(dragonMotes);

  // 7. Ancestral & Lendário Evolution Celestial Elemental Halos & Orbiting Runic Shards
  let elderHaloGroup: THREE.Group | null = null;
  let legendaryOuterHaloGroup: THREE.Group | null = null;
  if (isAncestralPlus) {
    elderHaloGroup = new THREE.Group();
    elderHaloGroup.position.set(0, s * 0.28, -s * 0.34);

    const haloGeo = trackGeo(new THREE.TorusGeometry(s * 1.05, s * 0.036, 8, 36));
    const haloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: glowCol,
        transparent: true,
        opacity: isLendario ? 0.9 : 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const haloRing = new THREE.Mesh(haloGeo, haloMat);
    elderHaloGroup.add(haloRing);

    const shardCount = isLendario ? 8 : 6;
    const shardGeo = trackGeo(new THREE.OctahedronGeometry(s * (isLendario ? 0.12 : 0.105), 0));
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2;
      const shard = new THREE.Mesh(
        shardGeo,
        isLendario && i % 2 === 0 ? imperialCrownMat : glowEyeMat
      );
      shard.position.set(Math.cos(ang) * s * 1.05, Math.sin(ang) * s * 1.05, 0);
      shard.rotation.z = ang;
      elderHaloGroup.add(shard);
    }

    bodyPivot.add(elderHaloGroup);

    // Dual Counter-Rotating Celestial Ring for Stage 5 (Lendário)
    if (isLendario) {
      legendaryOuterHaloGroup = new THREE.Group();
      legendaryOuterHaloGroup.position.set(0, s * 0.28, -s * 0.42);
      legendaryOuterHaloGroup.rotation.x = 0.22;

      const outerHaloGeo = trackGeo(new THREE.TorusGeometry(s * 1.44, s * 0.028, 8, 44));
      const outerHaloMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: imperialGoldCol,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      legendaryOuterHaloGroup.add(new THREE.Mesh(outerHaloGeo, outerHaloMat));

      const spireGeo = trackGeo(new THREE.OctahedronGeometry(s * 0.14, 0));
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const spire = new THREE.Mesh(spireGeo, imperialCrownMat);
        spire.scale.set(0.75, 1.55, 0.75);
        spire.position.set(Math.cos(ang) * s * 1.44, Math.sin(ang) * s * 1.44, 0);
        spire.rotation.z = ang - Math.PI / 2;
        legendaryOuterHaloGroup.add(spire);
      }

      bodyPivot.add(legendaryOuterHaloGroup);
    }
  }

  // Hover altitude base (visual aura is handled via groundAuraMesh, halos, and particles without spawning extra PointLights)
  const hoverBaseY = hoverBases[tier - 1];
  bodyPivot.position.y = hoverBaseY;

  let smoothYaw = 0;
  let fireBreathTimer = 0;
  let periodicSnortCooldown = 4.2;

  return {
    root,
    triggerFireBreath: (durationSec = 1.65) => {
      fireBreathTimer = Math.max(fireBreathTimer, durationSec);
    },
    update: (companion: CompanionDragonEntity, elapsedSec: number, dt: number) => {
      const safeDt = Math.max(0.001, Math.min(0.05, dt));
      const targetYaw = Math.PI / 2 - companion.facingAngle;
      let diff = targetYaw - smoothYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      smoothYaw += diff * Math.min(1, safeDt * 12);
      root.rotation.y = smoothYaw;

      // Periodic subtle flame snort when idle, plus explicit triggered bursts (Victory / Combat skills)
      if (fireBreathTimer > 0) {
        fireBreathTimer = Math.max(0, fireBreathTimer - safeDt);
      } else {
        periodicSnortCooldown -= safeDt;
        if (periodicSnortCooldown <= 0) {
          fireBreathTimer = 0.62;
          periodicSnortCooldown = 5.5 + (Math.sin(elapsedSec * 1.7) + 1) * 1.8;
        }
      }

      const isFireBreathing =
        fireBreathTimer > 0 || companion.skillAnimTimer > 0 || companion.attackAnimTimer > 0;
      const speed = Math.hypot(companion.vx, companion.vy);

      // Powerful Articulated Wing Flapping
      const wFreq = isFireBreathing ? 8.8 : speed > 80 ? 8.4 : 5.4;
      const wPhase = elapsedSec * wFreq + companion.wingPhase;
      const downstroke = Math.sin(wPhase) + 0.24 * Math.sin(wPhase * 2 - 0.5);

      const wingSpread = isFireBreathing ? 0.32 : 0;
      const targetRoll = -0.06 + downstroke * (isFireBreathing ? 0.62 : 0.48);
      leftWing.wingRoot.rotation.z = THREE.MathUtils.damp(
        leftWing.wingRoot.rotation.z,
        targetRoll,
        14,
        safeDt
      );
      rightWing.wingRoot.rotation.z = THREE.MathUtils.damp(
        rightWing.wingRoot.rotation.z,
        -targetRoll,
        14,
        safeDt
      );
      leftWing.wingRoot.rotation.y = THREE.MathUtils.damp(
        leftWing.wingRoot.rotation.y,
        -0.18 - wingSpread + Math.cos(wPhase) * 0.22,
        12,
        safeDt
      );
      rightWing.wingRoot.rotation.y = THREE.MathUtils.damp(
        rightWing.wingRoot.rotation.y,
        0.18 + wingSpread - Math.cos(wPhase) * 0.22,
        12,
        safeDt
      );

      const tipFlex = Math.sin(wPhase - 0.85) * 0.48 - 0.14;
      leftWing.wingTip.rotation.z = THREE.MathUtils.damp(leftWing.wingTip.rotation.z, tipFlex, 15, safeDt);
      rightWing.wingTip.rotation.z = THREE.MathUtils.damp(rightWing.wingTip.rotation.z, -tipFlex, 15, safeDt);

      // Breathing & Hover Altitude
      const breath = Math.sin(elapsedSec * 2.8);
      torso.scale.set(
        s * (0.72 + breath * 0.025),
        s * 0.88,
        s * (0.68 + breath * 0.025)
      );
      const hoverY = hoverBaseY + Math.sin(elapsedSec * 2.8) * 0.18 + Math.max(0, -downstroke) * 0.14;
      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, hoverY, 12, safeDt);
      bodyPivot.rotation.x = THREE.MathUtils.damp(
        bodyPivot.rotation.x,
        isFireBreathing ? -0.14 : Math.min(0.2, speed * 0.0006),
        12,
        safeDt
      );
      bodyPivot.rotation.z = THREE.MathUtils.damp(
        bodyPivot.rotation.z,
        THREE.MathUtils.clamp(-diff * 0.5, -0.32, 0.32),
        10,
        safeDt
      );

      // Independent Head Look + Articulated Jaw Opening for Fire Breath
      headGroup.rotation.y = Math.sin(elapsedSec * 1.45) * 0.22;
      headGroup.rotation.x = isFireBreathing
        ? -0.2 + Math.sin(elapsedSec * 16) * 0.04
        : Math.sin(elapsedSec * 2.2) * 0.08;
      lowerJaw.rotation.x = THREE.MathUtils.damp(
        lowerJaw.rotation.x,
        isFireBreathing ? 0.52 : 0.08 + Math.max(0, breath) * 0.06,
        16,
        safeDt
      );

      // Fire Breath Volumetric Cone Animation
      fireBreathGroup.visible = isFireBreathing;
      if (isFireBreathing) {
        const flicker = 0.85 + Math.sin(elapsedSec * 36) * 0.22;
        const burstLen = fireBreathTimer > 0.7 ? 1.2 + (tier - 1) * 0.12 : 0.78 + (tier - 1) * 0.08;
        fireBreathGroup.scale.set(flicker * 0.85, flicker * 0.85, burstLen * flicker);
        fireOuterMat.opacity = 0.55 + Math.sin(elapsedSec * 28) * 0.18;
        fireInnerMat.opacity = 0.75 + Math.cos(elapsedSec * 32) * 0.2;
      }

      // 3-Segment Sinuous Articulated Tail Wave
      tailSeg1.rotation.y = Math.sin(elapsedSec * 3.8) * 0.26;
      tailSeg1.rotation.x = Math.cos(elapsedSec * 2.9) * 0.1;
      tailSeg2.rotation.y = Math.sin(elapsedSec * 3.8 - 0.9) * 0.34;
      tailSeg2.rotation.x = Math.cos(elapsedSec * 2.9 - 0.8) * 0.12;
      tailSeg3.rotation.y = Math.sin(elapsedSec * 3.8 - 1.8) * 0.42;

      // Orbiting Elemental Magic Particles around Dragon
      const dArr = dpPosAttr.array as Float32Array;
      for (let i = 0; i < DRAGON_PARTICLES; i++) {
        const idx = i * 3;
        const a = dpPhase[i] + elapsedSec * (1.4 + (isFireBreathing ? 1.5 : 0));
        const r = dpRad[i];
        dArr[idx] = Math.cos(a) * r;
        dArr[idx + 1] = Math.sin(elapsedSec * 2.2 + i) * 0.45 + ((elapsedSec * 0.3 + i * 0.17) % 0.8) - 0.3;
        dArr[idx + 2] = Math.sin(a) * r;
      }
      dpPosAttr.needsUpdate = true;

      if (elderHaloGroup) {
        elderHaloGroup.rotation.z = elapsedSec * (isFireBreathing ? 2.1 : 0.85);
        const haloPulse = 1 + Math.sin(elapsedSec * 3.4) * 0.06;
        elderHaloGroup.scale.setScalar(haloPulse);
      }

      if (legendaryOuterHaloGroup) {
        legendaryOuterHaloGroup.rotation.z = -elapsedSec * (isFireBreathing ? 1.65 : 0.58);
        legendaryOuterHaloGroup.rotation.y = Math.sin(elapsedSec * 1.1) * 0.18;
        const outerPulse = 1 + Math.cos(elapsedSec * 2.6) * 0.05;
        legendaryOuterHaloGroup.scale.setScalar(outerPulse);
      }

      const groundAuraScale = shadowScales[tier - 1] * (1.02 + Math.sin(elapsedSec * 3.6) * 0.06 + (isFireBreathing ? 0.14 : 0));
      groundAuraMesh.scale.setScalar(Number.isFinite(groundAuraScale) ? Math.max(0.1, groundAuraScale) : 1);
      groundAuraMesh.rotation.y = elapsedSec * (isFireBreathing ? 2.4 : 0.9);
      groundAuraMat.opacity = (isFireBreathing ? 0.62 : 0.34 + (tier - 1) * 0.05) + Math.sin(elapsedSec * 4.5) * 0.06;
    },
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedGeos.length = 0;
      ownedMats.length = 0;
    },
  };
}
