import * as THREE from 'three';
import { DRAGON_EGG_MAP } from '../../data/dragons';
import { DragonEvolutionStage, DragonId } from '../../types/game';
import { CompanionDragonEntity, PlayerEntity } from '../engine';
import { computeBloomEmissiveIntensity } from './materials';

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
  cape: THREE.Group;
  shieldDome: THREE.Group;
  auraRing: THREE.Mesh;
  hitFlashMeshes: THREE.MeshStandardMaterial[];
  specialSpinTimer: number;
  lastSpecialCooldown: number;
  deathProgress: number;
  setShowcaseAction: (action: HeroShowcaseAction) => void;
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
  steelGrad.addColorStop(0, '#2a303f');
  steelGrad.addColorStop(0.45, '#1d222f');
  steelGrad.addColorStop(1, '#12151f');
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

  // 5. Runic Greatsword Glowing Runes Texture
  const runeSwordCanvas = document.createElement('canvas');
  runeSwordCanvas.width = 128;
  runeSwordCanvas.height = 512;
  const rCtx = runeSwordCanvas.getContext('2d')!;
  rCtx.clearRect(0, 0, 128, 512);

  // Glowing golden central fuller channel
  const fullerGrad = rCtx.createLinearGradient(0, 20, 0, 480);
  fullerGrad.addColorStop(0, 'rgba(254, 243, 199, 0.95)');
  fullerGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.92)');
  fullerGrad.addColorStop(0.9, 'rgba(245, 158, 11, 0.65)');
  fullerGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  rCtx.fillStyle = fullerGrad;
  rCtx.fillRect(59, 26, 10, 435);

  // Carved glowing runes spaced down the blade
  rCtx.strokeStyle = '#fffbeb';
  rCtx.shadowColor = '#f59e0b';
  rCtx.shadowBlur = 12;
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
 * Builds the 8-point glowing runic star emblem worn on Kael's breastplate.
 */
function createRunicStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 8;
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 4 === 0;
    const isMinor = i % 4 === 2;
    const r = isMajor ? 0.21 : isMinor ? 0.145 : 0.058;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.009,
    bevelThickness: 0.008,
  });
}

/**
 * Builds Kael's sculpted, large, pointed ornate knight pauldron shell.
 */
function createPointedPauldronGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, -0.1);
  shape.quadraticCurveTo(-0.26, 0.14, -0.04, 0.24);
  shape.quadraticCurveTo(0.18, 0.28, 0.36, 0.18); // Swept pointed outer wing tip
  shape.quadraticCurveTo(0.24, -0.02, 0.18, -0.16);
  shape.quadraticCurveTo(0.0, -0.18, -0.22, -0.1);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.045,
  });
  geo.center();
  return geo;
}

/**
 * Builds the tattered lower segment of Kael's dark-crimson cape.
 */
function createTatteredCapeSegmentGeo(
  topHalfW: number,
  botHalfW: number,
  height: number,
  tattered: boolean
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topHalfW, 0);
  s.lineTo(topHalfW, 0);
  s.lineTo(botHalfW, -height);
  if (tattered) {
    // Dramatic battle-worn tattered hem
    s.lineTo(botHalfW * 0.72, -height * 0.8);
    s.lineTo(botHalfW * 0.45, -height * 1.12);
    s.lineTo(botHalfW * 0.18, -height * 0.85);
    s.lineTo(0, -height * 1.18);
    s.lineTo(-botHalfW * 0.2, -height * 0.84);
    s.lineTo(-botHalfW * 0.48, -height * 1.1);
    s.lineTo(-botHalfW * 0.75, -height * 0.78);
    s.lineTo(-botHalfW, -height * 1.02);
  } else {
    s.lineTo(-botHalfW, -height);
  }
  s.closePath();

  return new THREE.ExtrudeGeometry(s, {
    depth: 0.032,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.01,
    bevelThickness: 0.01,
  });
}

/**
 * Builds the ornate winged golden crossguard of the Espada Rúnica — Lâmina da Vigília.
 */
function createRunicCrossguardGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.34, 0.05);
  s.quadraticCurveTo(-0.24, 0.13, -0.1, 0.07);
  s.lineTo(0, 0.11);
  s.lineTo(0.1, 0.07);
  s.quadraticCurveTo(0.24, 0.13, 0.34, 0.05);
  s.lineTo(0.28, -0.04);
  s.quadraticCurveTo(0.14, 0.0, 0.07, -0.07);
  s.lineTo(0, -0.09);
  s.lineTo(-0.07, -0.07);
  s.quadraticCurveTo(-0.14, 0.0, -0.28, -0.04);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.085,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.016,
    bevelThickness: 0.016,
  });
  geo.center();
  return geo;
}

/**
 * Builds the heavy beveled greatsword blade aligned along +Z.
 */
function createVigilBladeGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.105, 0);
  s.lineTo(0.105, 0);
  s.lineTo(0.088, 1.18);
  s.lineTo(0, 1.52);
  s.lineTo(-0.088, 1.18);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.022,
    bevelThickness: 0.018,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Creates Kael — Lâmina da Vigília AAA 3D Hero Rig with:
 * - Polished black steel armor with battle scratches & gilded trim
 * - Closed knight helm with horizontal glowing gold visor
 * - Large pointed ornate pauldrons
 * - Breastplate with 8-point glowing golden runic star
 * - Metallic belt with glowing red magic gem & embroidered crimson battle skirt
 * - Heavy gauntlets, knee poleyns, armored greaves & knight sabatons
 * - 3-segment tattered crimson cape with traveling wind wave
 * - Espada Rúnica — Lâmina da Vigília (dark steel, gold edges, glowing runes,
 *   winged gold guard, golden core, orbiting sword particles & golden slash trail)
 * - 6 articulated animations: idle, attack, defend, victory, damage, move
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

  // --- PBR Materials ---
  const blackSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.blackSteelColor,
      roughnessMap: pbr.blackSteelRoughness,
      bumpMap: pbr.blackSteelBump,
      bumpScale: 0.036,
      roughness: 0.34,
      metalness: 0.88,
    }),
    true
  );

  const obsidianUnderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161923,
      roughness: 0.56,
      metalness: 0.65,
      bumpMap: pbr.blackSteelBump,
      bumpScale: 0.025,
    }),
    true
  );

  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf0b840,
      roughness: 0.22,
      metalness: 0.94,
      bumpMap: pbr.goldFiligreeBump,
      bumpScale: 0.02,
    }),
    true
  );

  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d161b,
      roughness: 0.84,
      metalness: 0.12,
    }),
    true
  );

  const crimsonCapeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7a121b,
      roughness: 0.82,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
    true
  );

  const crimsonTabardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.crimsonTabardColor,
      roughness: 0.76,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
    true
  );

  const goldGlowCol = new THREE.Color(0xfbbf24);
  const goldGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: goldGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(goldGlowCol, 1.8, 2.2, 4.6),
      roughness: 0.12,
      metalness: 0.2,
    })
  );

  const redGemCol = new THREE.Color(0xef4444);
  const redGemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: redGemCol,
      emissiveIntensity: computeBloomEmissiveIntensity(redGemCol, 1.9, 2.4, 4.8),
      roughness: 0.1,
      metalness: 0.35,
    })
  );

  // --- Shared Local Sculpted Geometries ---
  const boxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.5, 16, 12));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 14));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.5, 1, 10));
  const octaGeo = trackGeo(new THREE.OctahedronGeometry(0.5, 0));
  const torusGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.08, 10, 28));
  const limbCapGeo = trackGeo(new THREE.CapsuleGeometry(0.115, 0.34, 6, 12));

  // Heroic V-Tapered Knight Cuirass
  const cuirassGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.24, 0.02),
        new THREE.Vector2(0.25, 0.16),
        new THREE.Vector2(0.32, 0.36),
        new THREE.Vector2(0.41, 0.62),
        new THREE.Vector2(0.43, 0.72),
        new THREE.Vector2(0.34, 0.81),
        new THREE.Vector2(0.21, 0.85),
      ],
      18
    )
  );

  // Contoured Knight Greave / Vambrace
  const greaveGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.105, 0.0),
        new THREE.Vector2(0.145, 0.16),
        new THREE.Vector2(0.165, 0.35),
        new THREE.Vector2(0.125, 0.39),
      ],
      12
    )
  );

  // Closed Medieval Knight Helm
  const helmDomeGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.23, -0.21),
        new THREE.Vector2(0.275, -0.04),
        new THREE.Vector2(0.27, 0.14),
        new THREE.Vector2(0.2, 0.27),
        new THREE.Vector2(0.08, 0.34),
        new THREE.Vector2(0.0, 0.36),
      ],
      18
    )
  );

  const runicStarGeo = trackGeo(createRunicStarGeometry());
  const pauldronShellGeo = trackGeo(createPointedPauldronGeometry());
  const crossguardGeo = trackGeo(createRunicCrossguardGeo());
  const vigilBladeGeo = trackGeo(createVigilBladeGeo());

  // --- Ground Contact Shadow & Combat Aura Ring ---
  const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  contactShadow.position.y = 0.015;
  contactShadow.scale.set(1.02, 1, 1.02);
  root.add(contactShadow);

  const auraGeo = trackGeo(new THREE.RingGeometry(0.72, 0.88, 36));
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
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

  // --- 1. ARTICULATED ARMORED LEGS, KNEE GUARDS & HEAVY KNIGHT BOOTS ---
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.2, 0.72, 0);

    // Armored thigh cuisse
    addMesh(leg, limbCapGeo, obsidianUnderMat, 1.08, 1.08, 1.12, 0, -0.22, 0);
    addMesh(leg, boxGeo, blackSteelMat, 0.22, 0.3, 0.24, side * 0.02, -0.18, 0.04);
    addMesh(leg, boxGeo, goldTrimMat, 0.24, 0.035, 0.26, side * 0.02, -0.05, 0.04);

    // Sculpted pointed knee guard (poleyn) with gilded ridge
    const knee = addMesh(leg, octaGeo, blackSteelMat, 0.24, 0.26, 0.24, 0, -0.32, 0.12);
    knee.rotation.x = 0.2;
    addMesh(leg, octaGeo, goldTrimMat, 0.14, 0.18, 0.14, 0, -0.32, 0.19);
    // Side knee wing plate
    addMesh(leg, boxGeo, goldTrimMat, 0.06, 0.16, 0.14, side * 0.13, -0.32, 0.06);

    // Heavy armored shin greave
    addMesh(leg, greaveGeo, blackSteelMat, 1.02, 1.12, 1.08, 0, -0.68, 0.01);
    addMesh(leg, boxGeo, goldTrimMat, 0.045, 0.34, 0.06, 0, -0.5, 0.16);
    const ankleRing = addMesh(leg, torusGeo, goldTrimMat, 0.27, 0.27, 0.32, 0, -0.62, 0);
    ankleRing.rotation.x = Math.PI / 2;

    // Heavy articulated knight sabaton boot
    addMesh(leg, boxGeo, blackSteelMat, 0.23, 0.15, 0.4, 0, -0.65, 0.08);
    const toeCap = addMesh(leg, sphereGeo, blackSteelMat, 0.24, 0.16, 0.26, 0, -0.65, 0.23);
    toeCap.scale.y = 0.15;
    addMesh(leg, boxGeo, goldTrimMat, 0.245, 0.035, 0.12, 0, -0.59, 0.18);
    // Armored heel spur
    addMesh(leg, boxGeo, obsidianUnderMat, 0.22, 0.12, 0.16, 0, -0.66, -0.09);

    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // --- 2. BREASTPLATE CUIRASS + GLOWING GOLDEN RUNIC STAR ---
  addMesh(bodyPivot, cuirassGeo, blackSteelMat, 1.12, 1.02, 0.84, 0, 0.68, 0);

  // Sculpted dark-steel pectoral plates & gilded V-collar trim
  for (const side of [-1, 1] as const) {
    const pec = addMesh(bodyPivot, boxGeo, blackSteelMat, 0.32, 0.28, 0.16, side * 0.17, 1.2, 0.24);
    pec.rotation.set(-0.14, -side * 0.24, side * 0.08);
    const collarRim = addMesh(bodyPivot, boxGeo, goldTrimMat, 0.34, 0.04, 0.06, side * 0.17, 1.38, 0.24);
    collarRim.rotation.set(0, -side * 0.26, -side * 0.24);
  }

  // Abdominal articulated armor faulds
  for (let i = 0; i < 3; i++) {
    const abBand = addMesh(
      bodyPivot,
      torusGeo,
      i === 1 ? goldTrimMat : obsidianUnderMat,
      0.66 - i * 0.04,
      0.52 - i * 0.03,
      0.34,
      0,
      0.86 + i * 0.09,
      0.02
    );
    abBand.rotation.x = Math.PI / 2;
  }

  // Large Glowing Golden Runic Star Emblem on Center Chest
  const starFrame = addMesh(bodyPivot, runicStarGeo, goldTrimMat, 1.15, 1.15, 1.0, 0, 1.18, 0.32);
  starFrame.rotation.z = 0;
  const starCore = addMesh(bodyPivot, runicStarGeo, goldGlowMat, 0.84, 0.84, 1.15, 0, 1.18, 0.335);
  addMesh(bodyPivot, octaGeo, goldGlowMat, 0.13, 0.13, 0.1, 0, 1.18, 0.37);

  // Protective High Armored Gorget (neck collar)
  const gorget = addMesh(bodyPivot, torusGeo, blackSteelMat, 0.44, 0.44, 0.85, 0, 1.48, 0.02);
  gorget.rotation.x = Math.PI / 2;
  const gorgetTrim = addMesh(bodyPivot, torusGeo, goldTrimMat, 0.46, 0.46, 0.32, 0, 1.52, 0.02);
  gorgetTrim.rotation.x = Math.PI / 2;

  // --- 3. METALLIC BELT WITH GLOWING RED MAGIC GEM + CRIMSON BATTLE SKIRT ---
  const belt = addMesh(bodyPivot, torusGeo, blackSteelMat, 0.72, 0.62, 0.72, 0, 0.74, 0);
  belt.rotation.x = Math.PI / 2;
  const beltGoldUpper = addMesh(bodyPivot, torusGeo, goldTrimMat, 0.74, 0.64, 0.22, 0, 0.78, 0);
  beltGoldUpper.rotation.x = Math.PI / 2;
  const beltGoldLower = addMesh(bodyPivot, torusGeo, goldTrimMat, 0.74, 0.64, 0.22, 0, 0.7, 0);
  beltGoldLower.rotation.x = Math.PI / 2;

  // Ornate Buckle + Glowing Red Magic Gem at Center
  addMesh(bodyPivot, boxGeo, goldTrimMat, 0.24, 0.2, 0.1, 0, 0.74, 0.32);
  addMesh(bodyPivot, octaGeo, redGemMat, 0.145, 0.18, 0.12, 0, 0.74, 0.375);

  // Crimson Front & Back Battle Skirt / Tabard with Embroidered Golden Symbols
  const tabardPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.36, 0.62, 2, 4));
  const frontTabard = addMesh(bodyPivot, tabardPlaneGeo, crimsonTabardMat, 1, 1, 1, 0, 0.42, 0.31);
  frontTabard.rotation.x = -0.1;

  const backTabard = addMesh(bodyPivot, tabardPlaneGeo, crimsonTabardMat, 1.05, 1, 1, 0, 0.42, -0.28);
  backTabard.rotation.y = Math.PI;
  backTabard.rotation.x = -0.08;

  // Articulated Side Hip Tasset Plates (Black Steel + Gold Borders)
  for (const side of [-1, 1] as const) {
    const tasset = new THREE.Group();
    tasset.position.set(side * 0.35, 0.66, 0.02);
    tasset.rotation.z = side * 0.16;
    addMesh(tasset, boxGeo, blackSteelMat, 0.07, 0.34, 0.32, 0, -0.14, 0);
    addMesh(tasset, boxGeo, goldTrimMat, 0.085, 0.04, 0.34, 0, -0.3, 0);
    addMesh(tasset, boxGeo, goldTrimMat, 0.085, 0.35, 0.04, 0, -0.14, 0.16);
    bodyPivot.add(tasset);
  }

  // --- 4. LARGE POINTED ORNATE PAULDRONS ---
  const shoulderX = 0.56;
  for (const side of [-1, 1] as const) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * shoulderX, 1.38, 0);
    pGroup.rotation.z = -side * 0.18;

    // Main swept pointed ornate black-steel pauldron wing
    const mainPlate = addMesh(
      pGroup,
      pauldronShellGeo,
      blackSteelMat,
      side * 1.18,
      1.12,
      1.26,
      side * 0.08,
      0.08,
      0
    );
    mainPlate.rotation.z = side * 0.14;

    // Golden embossed outer frame rim
    const goldFrame = addMesh(
      pGroup,
      pauldronShellGeo,
      goldTrimMat,
      side * 1.24,
      1.18,
      0.42,
      side * 0.08,
      0.09,
      0.13
    );
    goldFrame.rotation.z = side * 0.14;
    const goldFrameBack = addMesh(
      pGroup,
      pauldronShellGeo,
      goldTrimMat,
      side * 1.24,
      1.18,
      0.42,
      side * 0.08,
      0.09,
      -0.13
    );
    goldFrameBack.rotation.z = side * 0.14;

    // Secondary lower layered shoulder lame
    const lowerPlate = addMesh(
      pGroup,
      boxGeo,
      obsidianUnderMat,
      0.34,
      0.18,
      0.36,
      side * 0.09,
      -0.12,
      0
    );
    lowerPlate.rotation.z = -side * 0.24;
    addMesh(
      pGroup,
      boxGeo,
      goldTrimMat,
      0.36,
      0.038,
      0.38,
      side * 0.1,
      -0.2,
      0
    );

    // Ornate golden spike crest atop pauldron
    const topSpike = addMesh(pGroup, coneGeo, goldTrimMat, 0.09, 0.34, 0.09, side * 0.24, 0.28, 0);
    topSpike.rotation.z = -side * 0.56;
    addMesh(pGroup, octaGeo, goldGlowMat, 0.085, 0.12, 0.085, side * 0.06, 0.08, 0.22);

    bodyPivot.add(pGroup);
  }

  // --- 5. CLOSED KNIGHT HELM WITH HORIZONTAL GLOWING GOLDEN VISOR ---
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0.02);

  // Polished dark-steel knight helm dome
  addMesh(head, helmDomeGeo, blackSteelMat, 1.04, 1.08, 1.12, 0, 0.04, -0.01);

  // Pointed medieval face-plate visor & angular cheek guards
  const faceMask = addMesh(head, boxGeo, blackSteelMat, 0.38, 0.28, 0.22, 0, -0.04, 0.18);
  faceMask.rotation.x = 0.08;
  // Angular prow chin ridge
  const chinProw = addMesh(head, coneGeo, blackSteelMat, 0.26, 0.26, 0.22, 0, -0.1, 0.24);
  chinProw.rotation.x = Math.PI * 0.55;

  // Golden crown brow band & vertical nose-guard trim
  addMesh(head, boxGeo, goldTrimMat, 0.42, 0.042, 0.26, 0, 0.095, 0.17);
  addMesh(head, boxGeo, goldTrimMat, 0.04, 0.24, 0.08, 0, -0.03, 0.295);
  // Subtle recessed dark eye shadow trough behind glowing visor
  addMesh(head, boxGeo, leatherMat, 0.35, 0.072, 0.08, 0, 0.04, 0.265);
  // Horizontal Glowing Golden Visor Slit
  const visorGlowMesh = addMesh(head, boxGeo, goldGlowMat, 0.32, 0.042, 0.06, 0, 0.04, 0.285);

  // Swept metallic medieval helmet crest fin (black steel + gold spine)
  const crestMain = addMesh(head, boxGeo, blackSteelMat, 0.055, 0.22, 0.56, 0, 0.33, -0.05);
  crestMain.rotation.x = -0.22;
  const crestTrim = addMesh(head, boxGeo, goldTrimMat, 0.068, 0.055, 0.58, 0, 0.43, -0.07);
  crestTrim.rotation.x = -0.22;

  bodyPivot.add(head);

  // --- 6. MULTI-SEGMENT LONG TATTERED DARK-CRIMSON CAPE ---
  const cape = new THREE.Group();
  cape.position.set(0, 1.46, -0.24);

  // Forged golden shoulder clasps pinning the cape
  for (const side of [-1, 1] as const) {
    addMesh(cape, octaGeo, goldTrimMat, 0.14, 0.14, 0.12, side * 0.28, -0.02, 0.08);
    addMesh(cape, sphereGeo, redGemMat, 0.065, 0.065, 0.065, side * 0.28, -0.02, 0.13);
  }

  const capeUpperGeo = trackGeo(createTatteredCapeSegmentGeo(0.32, 0.42, 0.46, false));
  const capeMidGeo = trackGeo(createTatteredCapeSegmentGeo(0.42, 0.52, 0.46, false));
  const capeLowerGeo = trackGeo(createTatteredCapeSegmentGeo(0.52, 0.62, 0.52, true));

  const capeSeg1 = new THREE.Group();
  capeSeg1.rotation.x = 0.14;
  addMesh(capeSeg1, capeUpperGeo, crimsonCapeMat, 1, 1, 1, 0, 0, -0.02);
  // Golden collar border along top of cape
  addMesh(capeSeg1, boxGeo, goldTrimMat, 0.66, 0.045, 0.05, 0, -0.01, -0.01);

  const capeSeg2 = new THREE.Group();
  capeSeg2.position.set(0, -0.45, 0);
  addMesh(capeSeg2, capeMidGeo, crimsonCapeMat, 1, 1, 1, 0, 0, 0);
  capeSeg1.add(capeSeg2);

  const capeSeg3 = new THREE.Group();
  capeSeg3.position.set(0, -0.45, 0);
  addMesh(capeSeg3, capeLowerGeo, crimsonCapeMat, 1, 1, 1, 0, 0, 0);
  capeSeg2.add(capeSeg3);

  cape.add(capeSeg1);
  bodyPivot.add(cape);

  // --- 7. ROBUST ARMORED ARMS, BRACERS & DETAILED KNIGHT GAUNTLETS ---
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderX + 0.04), 1.32, 0);

    // Upper arm rerebrace
    addMesh(arm, limbCapGeo, obsidianUnderMat, 0.96, 0.94, 0.96, 0, -0.2, 0);
    // Armored elbow couter
    addMesh(arm, octaGeo, goldTrimMat, 0.19, 0.19, 0.19, side * 0.04, -0.34, -0.04);
    // Heavy metallic forearm bracer (vambrace)
    addMesh(arm, greaveGeo, blackSteelMat, 0.94, 0.96, 0.94, 0, -0.62, 0);
    const wristRim = addMesh(arm, torusGeo, goldTrimMat, 0.25, 0.25, 0.32, 0, -0.58, 0);
    wristRim.rotation.x = Math.PI / 2;
    const upperBracerRim = addMesh(arm, torusGeo, goldTrimMat, 0.28, 0.28, 0.28, 0, -0.39, 0);
    upperBracerRim.rotation.x = Math.PI / 2;

    // Articulated armored knight gauntlet fist with gilded knuckle plates
    addMesh(arm, boxGeo, blackSteelMat, 0.17, 0.18, 0.19, 0, -0.66, 0.03);
    addMesh(arm, boxGeo, goldTrimMat, 0.185, 0.045, 0.12, 0, -0.65, 0.11);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyPivot.add(leftArm, rightArm);

  // --- 8. ESPADA RÚNICA — LÂMINA DA VIGÍLIA (Right Hand) ---
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.64, 0.1);
  rightArm.add(weaponPivot);

  // Leather-wrapped long hilt + ornate golden pommel
  const grip = addMesh(weaponPivot, cylGeo, leatherMat, 0.075, 0.38, 0.075, 0, 0, 0.02);
  grip.rotation.x = Math.PI / 2;
  for (let r = 0; r < 3; r++) {
    addMesh(weaponPivot, torusGeo, goldTrimMat, 0.095, 0.095, 0.3, 0, 0, -0.07 + r * 0.09);
  }
  addMesh(weaponPivot, octaGeo, goldTrimMat, 0.17, 0.17, 0.17, 0, 0, -0.2);
  addMesh(weaponPivot, octaGeo, redGemMat, 0.085, 0.085, 0.085, 0, 0, -0.27);

  // Ornate Winged Golden Crossguard + Golden Energy Core
  const guard = addMesh(weaponPivot, crossguardGeo, goldTrimMat, 1.05, 1.0, 1.05, 0, 0, 0.24);
  guard.rotation.x = Math.PI / 2;
  const guardCore = addMesh(weaponPivot, octaGeo, goldGlowMat, 0.14, 0.16, 0.14, 0, 0, 0.25);

  // Dark Polished Steel Greatsword Blade + Golden Beveled Edge Strips
  addMesh(weaponPivot, vigilBladeGeo, blackSteelMat, 1.08, 1.0, 1.08, 0, 0, 1.06);

  // Forged golden beveled outer edge rails along the blade
  for (const side of [-1, 1] as const) {
    const edgeStrip = addMesh(
      weaponPivot,
      boxGeo,
      goldTrimMat,
      0.026,
      0.042,
      1.26,
      side * 0.105,
      0,
      0.92
    );
    edgeStrip.rotation.y = -side * 0.016;
  }

  // Glowing Magical Runes on Both Sides of the Blade
  const bladeRuneGeo = trackGeo(new THREE.PlaneGeometry(0.16, 1.32));
  const bladeRuneMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.swordRunesAlpha,
      color: 0xffd166,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const topRuneStrip = new THREE.Mesh(bladeRuneGeo, bladeRuneMat);
  topRuneStrip.rotation.x = -Math.PI / 2;
  topRuneStrip.position.set(0, 0.042, 0.96);
  weaponPivot.add(topRuneStrip);

  const botRuneStrip = new THREE.Mesh(bladeRuneGeo, bladeRuneMat);
  botRuneStrip.rotation.x = Math.PI / 2;
  botRuneStrip.position.set(0, -0.042, 0.96);
  weaponPivot.add(botRuneStrip);

  // Subtle translucent golden aura sheath around the blade
  const bladeAuraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const bladeAuraMesh = new THREE.Mesh(vigilBladeGeo, bladeAuraMat);
  bladeAuraMesh.scale.set(1.24, 1.4, 1.13);
  bladeAuraMesh.position.set(0, 0, 1.06);
  weaponPivot.add(bladeAuraMesh);

  // Orbiting Magic Particles along the Runic Blade (pre-allocated zero GC)
  const SWORD_MOTES = isMobileEco ? 8 : 14;
  const motePos = new Float32Array(SWORD_MOTES * 3);
  const motePhases = new Float32Array(SWORD_MOTES);
  const moteRadii = new Float32Array(SWORD_MOTES);
  const moteSpans = new Float32Array(SWORD_MOTES);
  for (let i = 0; i < SWORD_MOTES; i++) {
    motePhases[i] = (i / SWORD_MOTES) * Math.PI * 2;
    moteRadii[i] = 0.08 + (i % 3) * 0.045;
    moteSpans[i] = 0.34 + (i / SWORD_MOTES) * 1.32;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  const motePosAttr = new THREE.BufferAttribute(motePos, 3);
  moteGeo.setAttribute('position', motePosAttr);
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.11,
      map: pbr.emberSprite,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const swordMotes = new THREE.Points(moteGeo, moteMat);
  weaponPivot.add(swordMotes);

  // --- 9. LUMINOUS GOLDEN SLASH TRAIL ARC (Activated during Attack Showcase / Swings) ---
  const slashArcGeo = trackGeo(new THREE.RingGeometry(1.05, 1.92, 24, 1, -Math.PI * 0.65, Math.PI * 1.18));
  slashArcGeo.rotateX(-Math.PI / 2);
  const slashArcMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const slashArcMesh = new THREE.Mesh(slashArcGeo, slashArcMat);
  slashArcMesh.position.set(0, 1.18, 0.25);
  slashArcMesh.visible = false;
  root.add(slashArcMesh);

  // --- 10. PROTECTIVE SHIELD DOME (Combat compatibility + Defense ward shimmer) ---
  const shieldDome = new THREE.Group();
  shieldDome.position.y = 1.04;
  shieldDome.visible = false;
  const domeGeo = trackGeo(new THREE.IcosahedronGeometry(1.26, 1));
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

  // --- Animation State ---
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

  const rig: KaelAAAHeroHandle = {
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
        heroRecoilPitch = -0.26;
      }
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
        bodyPivot.rotation.set(-ease * Math.PI * 0.48, ease * 0.25, ease * 0.18);
        bodyPivot.position.set(0, -ease * 0.44, 0);
        leftArm.rotation.set(-ease * 0.85, 0, -ease * 0.9);
        rightArm.rotation.set(-ease * 0.7, 0, ease * 0.95);
        leftLeg.rotation.x = ease * 0.35;
        rightLeg.rotation.x = -ease * 0.25;
        head.rotation.x = -ease * 0.45;
        auraRing.visible = false;
        shieldDome.visible = false;
        slashArcMesh.visible = false;
        return;
      }
      rig.deathProgress = 0;
      auraRing.visible = true;

      // Root orientation (with Whirlwind Spin on Fúria da Lâmina)
      if (rig.specialSpinTimer > 0) {
        const spinT = 1 - rig.specialSpinTimer / 0.52;
        root.rotation.y = targetYaw + spinT * Math.PI * 4;
      } else {
        root.rotation.y = targetYaw;
      }

      // Compute gait speed (combat movement OR showcase 'move' preview)
      const combatSpeed = Math.hypot(player.vx, player.vy);
      const isShowcaseMove = showcaseAction === 'move' && combatSpeed < 8;
      const refSpeed = Math.max(150, player.moveSpeed);
      const rawSpeedRatio = isShowcaseMove
        ? 0.92
        : combatSpeed > 8
          ? THREE.MathUtils.clamp(combatSpeed / refSpeed, 0.15, 1.35)
          : 0;
      animSpeedRatio = THREE.MathUtils.damp(animSpeedRatio, rawSpeedRatio, 13, dt);
      const moveWeight = Math.min(1, animSpeedRatio);
      const idleWeight = 1 - moveWeight;

      const phase = isShowcaseMove ? elapsedSec * 9.5 : player.walkPhase;
      const breath = Math.sin(elapsedSec * 2.5);
      const stride = Math.sin(phase) * 0.72 * animSpeedRatio;

      // Default Heroic Idle / Walk Target Joint Angles
      let targetLeftLegX = stride;
      let targetRightLegX = -stride;
      let targetLeftLegZ = -0.05 * idleWeight;
      let targetRightLegZ = 0.05 * idleWeight;
      let targetLeftArmX = -stride * 0.58 + (0.08 + breath * 0.05) * idleWeight;
      let targetLeftArmY = 0.12 * idleWeight;
      let targetLeftArmZ = -0.14 * idleWeight;
      let targetRightArmX = stride * 0.58 + (-0.28 - breath * 0.055) * idleWeight;
      let targetRightArmY = -0.1 * idleWeight;
      let targetRightArmZ = 0.18 * idleWeight;
      let targetWeaponRotX = -0.22 * idleWeight;
      let targetWeaponRotY = 0.08 * idleWeight;
      let targetWeaponRotZ = 0.16 * idleWeight;
      let targetTorsoPitch = 0.15 * animSpeedRatio + breath * 0.022 * idleWeight + heroRecoilPitch;
      let targetTorsoTwist = Math.sin(phase) * 0.14 * animSpeedRatio;
      let targetTorsoRoll = Math.cos(phase) * 0.05 * animSpeedRatio;
      let targetBodyY =
        Math.abs(Math.sin(phase)) * 0.12 * animSpeedRatio +
        (0.015 + breath * 0.028) * idleWeight;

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
          // Dramatic wind-up (0..0.32) -> Explosive Cleave (0.32..0.64) -> Heavy Recovery (0.64..1.0)
          if (p < 0.32) {
            const w = p / 0.32;
            targetRightArmX = -1.75 * w - 0.28 * (1 - w);
            targetRightArmY = -1.25 * dir * w;
            targetRightArmZ = 0.42 * dir * w;
            targetLeftArmX = -0.58 * w;
            targetTorsoTwist = -0.55 * dir * w;
            targetTorsoPitch = -0.1 * w;
            targetWeaponRotX = -0.35 * w;
          } else if (p < 0.64) {
            const s = (p - 0.32) / 0.32;
            const cleave = Math.pow(s, 0.55);
            targetRightArmX = -1.75 + cleave * 1.1;
            targetRightArmY = (-1.25 + cleave * 2.65) * dir;
            targetRightArmZ = (0.42 - cleave * 0.55) * dir;
            targetLeftArmX = -0.85;
            targetTorsoTwist = (-0.55 + cleave * 1.15) * dir;
            targetTorsoPitch = 0.22 * Math.sin(s * Math.PI);
            targetWeaponRotX = 0.42 * Math.sin(s * Math.PI);
            targetWeaponRotY = 0.4 * dir;
            slashOpacity = Math.sin(s * Math.PI) * 0.85;
            slashRotY = (-0.9 + cleave * 1.8) * dir;
            slashTiltZ = 0.3 * dir;
            runeBoost = 0.9;
          } else {
            const r = (p - 0.64) / 0.36;
            targetRightArmX = THREE.MathUtils.lerp(-0.65, -0.28, r);
            targetRightArmY = THREE.MathUtils.lerp(1.4 * dir, -0.1, r);
            targetTorsoTwist = THREE.MathUtils.lerp(0.6 * dir, 0, r);
            targetLeftArmX = THREE.MathUtils.lerp(-0.85, 0.08, r);
          }
        } else {
          // Fast responsive combat cleave
          const slashEase =
            p < 0.22 ? (p / 0.22) * 0.14 : 0.14 + Math.pow((p - 0.22) / 0.78, 0.55) * 0.86;
          targetRightArmX = -1.18 - Math.sin(p * Math.PI) * 0.28;
          targetRightArmY = (-1.45 + slashEase * 2.95) * dir;
          targetRightArmZ = 0.28 * dir;
          targetWeaponRotX = 0.35 * Math.sin(p * Math.PI);
          targetWeaponRotY = 0.42 * dir * (slashEase - 0.5);
          targetLeftArmX = -0.65;
          targetTorsoTwist = (-0.42 + slashEase * 0.88) * dir;
          targetTorsoPitch += 0.14 * Math.sin(p * Math.PI);
          slashOpacity = Math.sin(p * Math.PI) * 0.68;
          slashRotY = (-0.8 + slashEase * 1.6) * dir;
          slashTiltZ = 0.26 * dir;
          runeBoost = 0.75;
        }
      } else if (showcaseAction === 'defend') {
        // Iron Guard Defensive Stance — sword braced diagonally across chest
        const guardBreath = Math.sin(elapsedSec * 3.1) * 0.025;
        targetBodyY = -0.08 + guardBreath;
        targetLeftLegX = -0.24;
        targetRightLegX = 0.26;
        targetLeftLegZ = -0.12;
        targetRightLegZ = 0.12;
        targetTorsoPitch = 0.14;
        targetTorsoTwist = -0.34;
        targetRightArmX = -1.22 + guardBreath;
        targetRightArmY = -0.68;
        targetRightArmZ = -0.45;
        targetWeaponRotX = -0.82;
        targetWeaponRotY = 0.35;
        targetWeaponRotZ = 1.05;
        targetLeftArmX = -1.15;
        targetLeftArmY = 0.55;
        targetLeftArmZ = 0.32;
        defendShieldActive = true;
        runeBoost = 0.45;
      } else if (showcaseAction === 'victory') {
        // Heroic Triumph — Runic Sword raised high to the heavens
        const pulse = Math.sin(elapsedSec * 3.2);
        targetBodyY = 0.05 + pulse * 0.025;
        targetLeftLegX = -0.14;
        targetRightLegX = 0.14;
        targetLeftLegZ = -0.1;
        targetRightLegZ = 0.1;
        targetTorsoPitch = -0.1;
        targetTorsoTwist = 0.12;
        targetRightArmX = -2.65 + pulse * 0.06;
        targetRightArmY = 0.18;
        targetRightArmZ = 0.26;
        targetWeaponRotX = -0.38;
        targetWeaponRotY = 0;
        targetWeaponRotZ = -0.08;
        targetLeftArmX = -0.32;
        targetLeftArmZ = -0.42;
        runeBoost = 1.15;
      } else if (showcaseAction === 'damage') {
        // Looping hit stagger demonstration in showcase
        const dmgT = actionElapsed % 1.25;
        if (dmgT < 0.08) {
          heroFlashCountdown = 0.08;
        }
        const stagger = dmgT < 0.35 ? Math.sin((dmgT / 0.35) * Math.PI) : 0;
        targetBodyY = -0.05 * stagger;
        targetTorsoPitch = -0.34 * stagger;
        targetTorsoTwist = -0.28 * stagger;
        targetTorsoRoll = 0.18 * stagger;
        targetRightArmX = -0.4 + 0.48 * stagger;
        targetRightArmZ = 0.22 + 0.42 * stagger;
        targetLeftArmX = -0.82 * stagger;
        targetLeftArmZ = -0.2 - 0.35 * stagger;
      }

      // Special Whirlwind Stance (Fúria da Lâmina)
      if (rig.specialSpinTimer > 0) {
        const st = 1 - rig.specialSpinTimer / 0.52;
        targetBodyY += Math.sin(st * Math.PI) * 0.44;
        targetRightArmX = -1.42;
        targetRightArmY = 0.65;
        targetRightArmZ = 0.85;
        targetLeftArmX = -0.95;
        targetLeftArmZ = -0.55;
        targetTorsoPitch = 0.24;
        slashOpacity = 0.9;
        slashRotY = elapsedSec * 18;
        runeBoost = 1.2;
      }

      // Breathing & Hit Squash
      const hitSquash = heroFlashCountdown > 0 ? 0.06 : 0;
      const breathScaleY = 1 + breath * 0.018 * idleWeight - hitSquash;
      const breathScaleXZ = 1 - breath * 0.009 * idleWeight + hitSquash * 0.8;
      bodyPivot.scale.set(breathScaleXZ, breathScaleY, breathScaleXZ);

      // Apply Framerate-Independent Damping
      const jointLambda = player.swingAnimTimer > 0 || isShowcaseAttack ? 24 : 14;
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, targetLeftLegX, 16, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, targetRightLegX, 16, dt);
      leftLeg.rotation.z = THREE.MathUtils.damp(leftLeg.rotation.z, targetLeftLegZ, 14, dt);
      rightLeg.rotation.z = THREE.MathUtils.damp(rightLeg.rotation.z, targetRightLegZ, 14, dt);

      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, jointLambda, dt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, targetLeftArmY, jointLambda, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 14, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, jointLambda, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRightArmY, jointLambda, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, jointLambda, dt);

      weaponPivot.rotation.x = THREE.MathUtils.damp(weaponPivot.rotation.x, targetWeaponRotX, 20, dt);
      weaponPivot.rotation.y = THREE.MathUtils.damp(weaponPivot.rotation.y, targetWeaponRotY, 20, dt);
      weaponPivot.rotation.z = THREE.MathUtils.damp(weaponPivot.rotation.z, targetWeaponRotZ, 20, dt);

      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, targetBodyY, 16, dt);
      bodyPivot.position.z = heroRecoilZ;
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, targetTorsoPitch, 16, dt);
      bodyPivot.rotation.y = THREE.MathUtils.damp(bodyPivot.rotation.y, targetTorsoTwist, 16, dt);
      bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, targetTorsoRoll, 15, dt);

      // Head Stabilization & Heroic Gaze
      const targetHeadY =
        -bodyPivot.rotation.y * 0.65 +
        (showcaseAction === 'victory' ? 0 : Math.sin(elapsedSec * 1.25) * 0.08 * idleWeight);
      const targetHeadX =
        showcaseAction === 'victory'
          ? -0.22
          : -bodyPivot.rotation.x * 0.35 + breath * 0.025 * idleWeight;
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 12, dt);
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, targetHeadX, 12, dt);

      // Natural Multi-Segment Traveling Wind Wave on Tattered Crimson Cape
      const windAmp =
        (0.24 + animSpeedRatio * 0.32) * moveWeight +
        (showcaseAction === 'victory' ? 0.22 : 0.09) * idleWeight;
      const windSpeed = moveWeight > 0.2 ? 6.8 : showcaseAction === 'victory' ? 4.2 : 2.3;
      const w1 = Math.sin(elapsedSec * windSpeed);
      const w2 = Math.sin(elapsedSec * windSpeed - 0.9);
      const w3 = Math.sin(elapsedSec * windSpeed - 1.8);

      capeSeg1.rotation.x = THREE.MathUtils.damp(capeSeg1.rotation.x, 0.14 + windAmp + w1 * 0.07, 10, dt);
      capeSeg1.rotation.z = THREE.MathUtils.damp(capeSeg1.rotation.z, Math.cos(elapsedSec * 1.6) * 0.035, 10, dt);
      capeSeg2.rotation.x = THREE.MathUtils.damp(capeSeg2.rotation.x, 0.08 + windAmp * 0.55 + w2 * 0.11, 10, dt);
      capeSeg2.rotation.z = THREE.MathUtils.damp(capeSeg2.rotation.z, Math.sin(elapsedSec * 1.9 - 0.6) * 0.045, 10, dt);
      capeSeg3.rotation.x = THREE.MathUtils.damp(capeSeg3.rotation.x, 0.05 + windAmp * 0.4 + w3 * 0.15, 10, dt);
      capeSeg3.rotation.z = THREE.MathUtils.damp(capeSeg3.rotation.z, Math.cos(elapsedSec * 2.1 - 1.2) * 0.055, 10, dt);

      // Subtle Front Tabard Sway
      frontTabard.rotation.x = -0.1 + Math.max(0, stride * 0.35) + Math.sin(elapsedSec * 2.1) * 0.025;

      // Golden Runic Pulse (Breastplate Star, Visor, Sword Runes & Aura)
      const pulse = 0.85 + Math.sin(elapsedSec * 3.0) * 0.18 + runeBoost * 0.55;
      goldGlowMat.emissiveIntensity =
        computeBloomEmissiveIntensity(goldGlowCol, 1.75, 2.1, 4.4) * pulse;
      bladeRuneMat.opacity = Math.min(1, 0.82 + Math.sin(elapsedSec * 3.4) * 0.16 + runeBoost * 0.2);
      bladeAuraMat.opacity = Math.min(0.42, 0.11 + Math.sin(elapsedSec * 2.8) * 0.04 + runeBoost * 0.16);
      guardCore.rotation.y = elapsedSec * 2.2;
      starCore.scale.setScalar(0.84 + Math.sin(elapsedSec * 3.0) * 0.025);
      visorGlowMesh.scale.y = 0.042 + Math.sin(elapsedSec * 4.0) * 0.004;

      // Update Orbiting Sword Magic Particles
      const mArr = motePosAttr.array as Float32Array;
      for (let i = 0; i < SWORD_MOTES; i++) {
        const idx = i * 3;
        const a = motePhases[i] + elapsedSec * (1.8 + runeBoost * 1.6);
        const r = moteRadii[i] * (1 + runeBoost * 0.25);
        let zSpan = moteSpans[i] + ((elapsedSec * 0.35 + i * 0.11) % 1.25) - 0.6;
        if (zSpan < 0.28) zSpan += 1.25;
        if (zSpan > 1.68) zSpan -= 1.25;
        mArr[idx] = Math.cos(a) * r;
        mArr[idx + 1] = Math.sin(a) * r * 0.65;
        mArr[idx + 2] = zSpan;
      }
      motePosAttr.needsUpdate = true;

      // Golden Attack Slash Trail Ribbon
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

      // Crisp 80ms Emissive Hit Flash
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
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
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

  // Local sculpted dragon geometries
  const boxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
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
  shadow.position.y = 0.02;
  shadow.scale.setScalar(shadowScales[tier - 1]);
  root.add(shadow);

  const s = bodyScales[tier - 1];
  const wingSpan = wingSpanScales[tier - 1];

  // 1. Sculpted Scaled Torso + Overlapping Ventral Armor Plates
  const torso = new THREE.Mesh(torsoGeo, scaleBodyMat);
  torso.scale.set(s * 0.72, s * 0.88, s * 0.68);
  torso.rotation.x = Math.PI * 0.46;
  torso.castShadow = castShadows;
  bodyPivot.add(torso);

  for (let i = 0; i < 4; i++) {
    const plate = new THREE.Mesh(boxGeo, bellyPlateMat);
    plate.scale.set(s * (0.48 - i * 0.04), s * 0.14, s * 0.26);
    plate.position.set(0, -s * 0.22 + i * s * 0.04, s * 0.34 - i * s * 0.24);
    plate.rotation.x = 0.28;
    bodyPivot.add(plate);
  }

  // Reinforced Armored Shoulder Pauldrons (Adulto+)
  if (isAdultoPlus) {
    for (const side of [-1, 1] as const) {
      const pauldron = new THREE.Mesh(
        boxGeo,
        isLendario ? imperialCrownMat : bellyPlateMat
      );
      pauldron.scale.set(s * 0.24, s * 0.16, s * 0.38);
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

  // Armored Skull & Tapered Snout
  const skull = new THREE.Mesh(boxGeo, scaleBodyMat);
  skull.scale.set(s * 0.46, s * 0.34, s * 0.58);
  headGroup.add(skull);

  const snout = new THREE.Mesh(boxGeo, scaleBodyMat);
  snout.scale.set(s * 0.3, s * 0.2, s * 0.48);
  snout.position.set(0, -s * 0.02, s * 0.44);
  headGroup.add(snout);

  // Articulated Lower Jaw with Glowing Fiery Maw Energy
  const lowerJaw = new THREE.Group();
  lowerJaw.position.set(0, -s * 0.12, s * 0.12);
  const jawBone = new THREE.Mesh(boxGeo, bellyPlateMat);
  jawBone.scale.set(s * 0.28, s * 0.11, s * 0.52);
  jawBone.position.set(0, -s * 0.02, s * 0.28);
  lowerJaw.add(jawBone);
  // Fiery mouth energy core
  const mouthFireCore = new THREE.Mesh(sphereGeo, glowEyeMat);
  mouthFireCore.scale.set(s * 0.22, s * 0.12, s * 0.28);
  mouthFireCore.position.set(0, s * 0.04, s * 0.24);
  lowerJaw.add(mouthFireCore);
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

  // Elemental local aura glow light
  const auraIntensities = [1.7, 2.2, 2.7, 3.2, 3.9] as const;
  const auraDistances = [7.5, 8.2, 9.0, 10.2, 11.6] as const;
  const baseAura = auraIntensities[tier - 1];
  const auraLight = new THREE.PointLight(
    glowCol.getHex(),
    baseAura,
    auraDistances[tier - 1],
    1.7
  );
  auraLight.position.set(0, 0.2, 0.3);
  bodyPivot.add(auraLight);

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

      auraLight.intensity = isFireBreathing
        ? baseAura * 2.0 + Math.sin(elapsedSec * 24) * 0.8
        : baseAura + Math.sin(elapsedSec * 4.2) * 0.35;
    },
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
    },
  };
}
