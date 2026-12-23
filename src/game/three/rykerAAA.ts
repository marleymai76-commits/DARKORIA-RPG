import * as THREE from 'three';
import { PlayerEntity } from '../engine';
import { computeBloomEmissiveIntensity } from './materials';
import type { HeroShowcaseAction } from './kaelAAA';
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

export interface RykerPbrTextures {
  darkArmorColor: THREE.CanvasTexture;
  darkArmorBump: THREE.CanvasTexture;
  darkArmorRoughness: THREE.CanvasTexture;
  crimsonClothColor: THREE.CanvasTexture;
  bandageBump: THREE.CanvasTexture;
  dragonMembraneColor: THREE.CanvasTexture;
  slashArcTexture: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  execSigilTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export interface RykerAAAHeroHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponPivot: THREE.Group;
  leftWeaponPivot?: THREE.Group;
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

function makeDeterministicRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')];
}

export function createRykerPbrTextures(
  anisotropy: number,
  isMobileEco: boolean
): RykerPbrTextures {
  const texSize = isMobileEco ? 256 : 512;
  const maxAniso = Math.min(8, Math.max(1, anisotropy));
  const rand = makeDeterministicRand(91477);

  // 1. Darkened Stealth Steel Armor (Color + Bump + Roughness)
  const [ac, actx] = createCanvas(texSize);
  const [ab, abctx] = createCanvas(texSize);
  const [ar, arctx] = createCanvas(texSize);

  if (actx && abctx && arctx) {
    const grad = actx.createLinearGradient(0, 0, texSize, texSize);
    grad.addColorStop(0, '#2a263a');
    grad.addColorStop(0.5, '#38334c');
    grad.addColorStop(1, '#1d1a29');
    actx.fillStyle = grad;
    actx.fillRect(0, 0, texSize, texSize);

    abctx.fillStyle = '#787878';
    abctx.fillRect(0, 0, texSize, texSize);

    arctx.fillStyle = '#5a5a5a';
    arctx.fillRect(0, 0, texSize, texSize);

    // Fine directional forged brushed steel grain
    for (let i = 0; i < (isMobileEco ? 360 : 880); i++) {
      const x = rand() * texSize;
      const y = rand() * texSize;
      const len = 10 + rand() * 34;
      const bright = rand() > 0.52;
      actx.strokeStyle = bright ? 'rgba(90, 82, 112, 0.14)' : 'rgba(5, 4, 10, 0.24)';
      actx.lineWidth = 0.8 + rand() * 1.2;
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(x + len * 0.7, y + len * 0.35);
      actx.stroke();

      abctx.strokeStyle = bright ? 'rgba(195,195,195,0.22)' : 'rgba(55,55,55,0.25)';
      abctx.lineWidth = 1;
      abctx.beginPath();
      abctx.moveTo(x, y);
      abctx.lineTo(x + len * 0.7, y + len * 0.35);
      abctx.stroke();
    }

    // Angular stealth plate panel seams & dark crimson trim accents
    const step = texSize / 4;
    for (let row = 0; row < 4; row++) {
      const y = row * step;
      actx.strokeStyle = 'rgba(4, 3, 8, 0.82)';
      actx.lineWidth = Math.max(2, texSize * 0.008);
      actx.beginPath();
      actx.moveTo(0, y);
      actx.lineTo(texSize, y + step * 0.12);
      actx.stroke();

      // Subtle crimson bevel glint along panel seams
      actx.strokeStyle = 'rgba(220, 38, 38, 0.22)';
      actx.lineWidth = Math.max(1, texSize * 0.004);
      actx.beginPath();
      actx.moveTo(0, y + 3);
      actx.lineTo(texSize, y + step * 0.12 + 3);
      actx.stroke();

      abctx.strokeStyle = '#242424';
      abctx.lineWidth = Math.max(2, texSize * 0.01);
      abctx.beginPath();
      abctx.moveTo(0, y);
      abctx.lineTo(texSize, y + step * 0.12);
      abctx.stroke();

      arctx.strokeStyle = '#9c9c9c';
      arctx.lineWidth = Math.max(2, texSize * 0.012);
      arctx.beginPath();
      arctx.moveTo(0, y);
      arctx.lineTo(texSize, y + step * 0.12);
      arctx.stroke();
    }

    // Micro battle scratches
    for (let i = 0; i < (isMobileEco ? 36 : 80); i++) {
      const sx = rand() * texSize;
      const sy = rand() * texSize;
      const ang = rand() * Math.PI;
      const l = 6 + rand() * 22;
      actx.strokeStyle = 'rgba(180, 175, 200, 0.2)';
      actx.lineWidth = 0.8;
      actx.beginPath();
      actx.moveTo(sx, sy);
      actx.lineTo(sx + Math.cos(ang) * l, sy + Math.sin(ang) * l);
      actx.stroke();

      arctx.strokeStyle = '#262626';
      arctx.lineWidth = 1.2;
      arctx.beginPath();
      arctx.moveTo(sx, sy);
      arctx.lineTo(sx + Math.cos(ang) * l, sy + Math.sin(ang) * l);
      arctx.stroke();
    }
  }

  const darkArmorColor = new THREE.CanvasTexture(ac);
  darkArmorColor.colorSpace = THREE.SRGBColorSpace;
  darkArmorColor.wrapS = THREE.RepeatWrapping;
  darkArmorColor.wrapT = THREE.RepeatWrapping;
  darkArmorColor.anisotropy = maxAniso;

  const darkArmorBump = new THREE.CanvasTexture(ab);
  darkArmorBump.wrapS = THREE.RepeatWrapping;
  darkArmorBump.wrapT = THREE.RepeatWrapping;
  darkArmorBump.anisotropy = maxAniso;

  const darkArmorRoughness = new THREE.CanvasTexture(ar);
  darkArmorRoughness.wrapS = THREE.RepeatWrapping;
  darkArmorRoughness.wrapT = THREE.RepeatWrapping;
  darkArmorRoughness.anisotropy = maxAniso;

  // 2. Crimson Scarf & Tattered Shadow Cloth Color Texture
  const [cc, cctx] = createCanvas(texSize);
  if (cctx) {
    const cg = cctx.createLinearGradient(0, 0, 0, texSize);
    cg.addColorStop(0, '#991b1b');
    cg.addColorStop(0.45, '#7f1d1d');
    cg.addColorStop(0.82, '#450a0a');
    cg.addColorStop(1, '#180509');
    cctx.fillStyle = cg;
    cctx.fillRect(0, 0, texSize, texSize);

    // Woven fabric diagonal threads
    for (let i = 0; i < (isMobileEco ? 240 : 540); i++) {
      const y = rand() * texSize;
      cctx.strokeStyle = rand() > 0.5 ? 'rgba(239, 68, 68, 0.14)' : 'rgba(12, 4, 8, 0.25)';
      cctx.lineWidth = 1;
      cctx.beginPath();
      cctx.moveTo(0, y);
      cctx.lineTo(texSize, y + (rand() - 0.5) * 14);
      cctx.stroke();
    }

    // Subtle dark-crimson embroidered border stripe near hem
    cctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
    cctx.fillRect(0, texSize * 0.84, texSize, texSize * 0.025);
  }
  const crimsonClothColor = new THREE.CanvasTexture(cc);
  crimsonClothColor.colorSpace = THREE.SRGBColorSpace;
  crimsonClothColor.wrapS = THREE.RepeatWrapping;
  crimsonClothColor.wrapT = THREE.ClampToEdgeWrapping;
  crimsonClothColor.anisotropy = maxAniso;

  // 3. Wrapped Arm & Shin Bandage Bump Texture
  const [bc, bctx] = createCanvas(isMobileEco ? 128 : 256);
  if (bctx) {
    const bSize = bc.width;
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, bSize, bSize);
    const stripes = 10;
    const h = bSize / stripes;
    for (let i = -2; i < stripes + 2; i++) {
      const y = i * h;
      const g = bctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, '#2a2a2a');
      g.addColorStop(0.18, '#d4d4d4');
      g.addColorStop(0.72, '#9a9a9a');
      g.addColorStop(1, '#202020');
      bctx.fillStyle = g;
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(bSize, y + h * 0.45);
      bctx.lineTo(bSize, y + h * 1.45);
      bctx.lineTo(0, y + h);
      bctx.closePath();
      bctx.fill();
    }
  }
  const bandageBump = new THREE.CanvasTexture(bc);
  bandageBump.wrapS = THREE.RepeatWrapping;
  bandageBump.wrapT = THREE.RepeatWrapping;
  bandageBump.anisotropy = maxAniso;

  // 4. Shadow Familiar Translucent Veined Crimson Wing Membrane
  const [mc, mctx] = createCanvas(isMobileEco ? 128 : 256);
  if (mctx) {
    const mSize = mc.width;
    const mg = mctx.createRadialGradient(
      mSize * 0.2,
      mSize * 0.25,
      mSize * 0.05,
      mSize * 0.5,
      mSize * 0.55,
      mSize * 0.85
    );
    mg.addColorStop(0, '#450a0a');
    mg.addColorStop(0.45, '#b91c1c');
    mg.addColorStop(0.8, '#ef4444');
    mg.addColorStop(1, '#1e060b');
    mctx.fillStyle = mg;
    mctx.fillRect(0, 0, mSize, mSize);

    // Glowing organic dark-crimson wing veins
    mctx.strokeStyle = 'rgba(254, 140, 140, 0.52)';
    mctx.lineWidth = Math.max(1.5, mSize * 0.012);
    for (let i = 0; i < 6; i++) {
      mctx.beginPath();
      mctx.moveTo(mSize * 0.1, mSize * 0.15);
      mctx.quadraticCurveTo(
        mSize * (0.45 + i * 0.05),
        mSize * (0.25 + i * 0.1),
        mSize * (0.92 - i * 0.06),
        mSize * (0.18 + i * 0.14)
      );
      mctx.stroke();
    }
  }
  const dragonMembraneColor = new THREE.CanvasTexture(mc);
  dragonMembraneColor.colorSpace = THREE.SRGBColorSpace;
  dragonMembraneColor.anisotropy = maxAniso;

  // 5. Razor-Sharp Crimson Crescent Slash Arc Texture
  const [sc, sctx] = createCanvas(isMobileEco ? 128 : 256);
  if (sctx) {
    const sz = sc.width;
    const cx = sz * 0.5;
    const cy = sz * 0.5;
    sctx.clearRect(0, 0, sz, sz);

    // Outer deep shadow-violet aura
    sctx.save();
    sctx.strokeStyle = 'rgba(139, 92, 246, 0.38)';
    sctx.lineWidth = sz * 0.16;
    sctx.lineCap = 'round';
    sctx.beginPath();
    sctx.arc(cx, cy, sz * 0.36, -Math.PI * 0.42, Math.PI * 0.42);
    sctx.stroke();

    // Mid blazing crimson blade trail
    const sg = sctx.createLinearGradient(0, 0, sz, sz);
    sg.addColorStop(0, 'rgba(220, 38, 38, 0.0)');
    sg.addColorStop(0.25, 'rgba(239, 68, 68, 0.92)');
    sg.addColorStop(0.65, 'rgba(254, 100, 100, 1.0)');
    sg.addColorStop(1, 'rgba(185, 28, 28, 0.0)');
    sctx.strokeStyle = sg;
    sctx.lineWidth = sz * 0.095;
    sctx.beginPath();
    sctx.arc(cx, cy, sz * 0.39, -Math.PI * 0.46, Math.PI * 0.46);
    sctx.stroke();

    // Hot white-crimson razor edge
    sctx.strokeStyle = 'rgba(255, 240, 240, 0.98)';
    sctx.lineWidth = sz * 0.032;
    sctx.beginPath();
    sctx.arc(cx, cy, sz * 0.42, -Math.PI * 0.38, Math.PI * 0.38);
    sctx.stroke();
    sctx.restore();
  }
  const slashArcTexture = new THREE.CanvasTexture(sc);
  slashArcTexture.colorSpace = THREE.SRGBColorSpace;
  slashArcTexture.anisotropy = maxAniso;

  // 6. Soft Spark / Smoke Sprite
  const [pc, pctx] = createCanvas(64);
  if (pctx) {
    pctx.clearRect(0, 0, 64, 64);
    const pg = pctx.createRadialGradient(32, 32, 1, 32, 32, 25);
    pg.addColorStop(0, 'rgba(255, 228, 232, 0.95)');
    pg.addColorStop(0.32, 'rgba(244, 63, 94, 0.82)');
    pg.addColorStop(0.7, 'rgba(127, 29, 29, 0.28)');
    pg.addColorStop(1, 'rgba(15, 5, 18, 0)');
    pctx.fillStyle = pg;
    pctx.fillRect(0, 0, 64, 64);
  }
  const sparkSprite = new THREE.CanvasTexture(pc);
  sparkSprite.colorSpace = THREE.SRGBColorSpace;

  // 7. Execution Ground Sigil Texture (Crimson & Deep Violet Assassin Mark)
  const [ec, ectx] = createCanvas(isMobileEco ? 256 : 512);
  if (ectx) {
    const sz = ec.width;
    const scale = sz / 512;
    ectx.clearRect(0, 0, sz, sz);
    ectx.scale(scale, scale);
    const cx = 256;
    const cy = 256;

    const eg = ectx.createRadialGradient(cx, cy, 18, cx, cy, 236);
    eg.addColorStop(0, 'rgba(239, 68, 68, 0.36)');
    eg.addColorStop(0.45, 'rgba(126, 34, 206, 0.22)');
    eg.addColorStop(0.84, 'rgba(244, 63, 94, 0.45)');
    eg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ectx.fillStyle = eg;
    ectx.beginPath();
    ectx.arc(cx, cy, 236, 0, Math.PI * 2);
    ectx.fill();

    // Outer sharp crimson ring
    ectx.strokeStyle = 'rgba(254, 202, 202, 0.96)';
    ectx.lineWidth = 5;
    ectx.beginPath();
    ectx.arc(cx, cy, 224, 0, Math.PI * 2);
    ectx.stroke();

    ectx.strokeStyle = 'rgba(244, 63, 94, 0.88)';
    ectx.lineWidth = 3;
    ectx.beginPath();
    ectx.arc(cx, cy, 186, 0, Math.PI * 2);
    ectx.stroke();

    // Sharp X-Execution Cross Blades inside Sigil
    ectx.strokeStyle = 'rgba(255, 228, 230, 0.95)';
    ectx.lineWidth = 7;
    ectx.beginPath();
    ectx.moveTo(cx - 145, cy - 145);
    ectx.lineTo(cx + 145, cy + 145);
    ectx.moveTo(cx + 145, cy - 145);
    ectx.lineTo(cx - 145, cy + 145);
    ectx.stroke();

    // 12 Assassin Fang/Dagger Runes around perimeter
    ectx.fillStyle = 'rgba(254, 202, 202, 0.96)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ectx.save();
      ectx.translate(cx + Math.cos(a) * 204, cy + Math.sin(a) * 204);
      ectx.rotate(a + Math.PI / 2);
      ectx.beginPath();
      ectx.moveTo(0, -14);
      ectx.lineTo(6, 4);
      ectx.lineTo(0, 12);
      ectx.lineTo(-6, 4);
      ectx.closePath();
      ectx.fill();
      ectx.restore();
    }
  }
  const execSigilTexture = new THREE.CanvasTexture(ec);
  execSigilTexture.colorSpace = THREE.SRGBColorSpace;
  execSigilTexture.anisotropy = maxAniso;

  return {
    darkArmorColor,
    darkArmorBump,
    darkArmorRoughness,
    crimsonClothColor,
    bandageBump,
    dragonMembraneColor,
    slashArcTexture,
    sparkSprite,
    execSigilTexture,
    dispose: () => {
      darkArmorColor.dispose();
      darkArmorBump.dispose();
      darkArmorRoughness.dispose();
      crimsonClothColor.dispose();
      bandageBump.dispose();
      dragonMembraneColor.dispose();
      slashArcTexture.dispose();
      sparkSprite.dispose();
      execSigilTexture.dispose();
    },
  };
}

// Helper: Curved Wicked Assassin Dagger Blade Geometry
function createCurvedDaggerBladeGeo(isEdgeGlow: boolean): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  if (!isEdgeGlow) {
    // Dark obsidian core blade (slight forward recurve + sinister serration notch)
    s.moveTo(0, 0);
    s.lineTo(0.036, 0.01);
    s.quadraticCurveTo(0.048, 0.16, 0.032, 0.32);
    s.quadraticCurveTo(0.014, 0.44, -0.022, 0.54);
    s.quadraticCurveTo(-0.024, 0.42, -0.028, 0.28);
    s.lineTo(-0.014, 0.22);
    s.lineTo(-0.032, 0.16);
    s.quadraticCurveTo(-0.034, 0.08, -0.026, 0);
    s.closePath();
  } else {
    // Glowing crimson cutting edge hugging the outer curved spine
    s.moveTo(0.03, 0.01);
    s.lineTo(0.044, 0.02);
    s.quadraticCurveTo(0.058, 0.17, 0.042, 0.34);
    s.quadraticCurveTo(0.02, 0.47, -0.026, 0.56);
    s.quadraticCurveTo(0.008, 0.44, 0.026, 0.31);
    s.quadraticCurveTo(0.04, 0.16, 0.03, 0.01);
    s.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: isEdgeGlow ? 0.012 : 0.02,
    bevelEnabled: true,
    bevelThickness: isEdgeGlow ? 0.004 : 0.007,
    bevelSize: isEdgeGlow ? 0.004 : 0.006,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.center();
  // Shift pivot so hilt attaches at y = 0 and tip extends upward along +Y
  geo.translate(0, 0.27, 0);
  return geo;
}

// Helper: Tattered Cloak Strip Shape
function createTatteredStripGeo(width: number, length: number, jaggedOffset: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width * 0.5, 0);
  s.lineTo(width * 0.5, 0);
  s.lineTo(width * 0.42, -length * 0.48);
  s.lineTo(width * 0.55, -length * 0.72);
  s.lineTo(width * 0.18 + jaggedOffset, -length);
  s.lineTo(-width * 0.06, -length * 0.8);
  s.lineTo(-width * 0.38, -length * 0.94);
  s.lineTo(-width * 0.46, -length * 0.52);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: false,
    curveSegments: 4,
  });
  return geo;
}

// Helper: Sculpted Wing Membrane for the Shadow Familiar Dragon
function createFamiliarWingMembraneGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.32, 0.16);
  shape.quadraticCurveTo(0.42, 0.05, 0.46, -0.08);
  shape.quadraticCurveTo(0.33, -0.04, 0.27, -0.14);
  shape.quadraticCurveTo(0.18, -0.07, 0.13, -0.16);
  shape.quadraticCurveTo(0.06, -0.08, 0, -0.12);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 8);
}

// Helper: Sculpted Beveled Assassin Armor / Ab / Pouch Plate (replaces BoxGeometry)
function createSculptedRykerPlateGeo(
  topHalfW: number,
  botHalfW: number,
  height: number,
  depth: number
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topHalfW, height * 0.5);
  s.quadraticCurveTo(0, height * 0.58, topHalfW, height * 0.5);
  s.lineTo(botHalfW, -height * 0.42);
  s.quadraticCurveTo(0, -height * 0.62, -botHalfW, -height * 0.42);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.008, depth * 0.28),
    bevelSize: Math.min(0.008, topHalfW * 0.12),
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

// Helper: Razor-Curved Luminous Visor Eye Slit
function createVisorSlitGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.036, -0.004);
  s.quadraticCurveTo(0, 0.012, 0.038, 0.004);
  s.quadraticCurveTo(0.005, -0.006, -0.036, -0.004);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

// Helper: Seamless Vertex-Sculpted Draped Assassin Hood with Brow Beak & Swept Rear Tail
function createSculptedAssassinHoodGeo(isMobileEco: boolean): THREE.BufferGeometry {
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
        ? THREE.MathUtils.lerp(-0.015, 0.275, v / 0.72)
        : THREE.MathUtils.lerp(0.275, 0.195, (v - 0.72) / 0.28);
    const sweepBackZ = v < 0.44 ? 0 : -Math.pow((v - 0.44) / 0.56, 1.45) * 0.25;
    const baseR =
      v < 0.25
        ? THREE.MathUtils.lerp(0.178, 0.198, v / 0.25)
        : THREE.MathUtils.lerp(0.198, 0.012, Math.pow((v - 0.25) / 0.75, 1.2));

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const su = u * 2 - 1;
      const maxSpan = THREE.MathUtils.lerp(Math.PI * 0.76, Math.PI * 0.98, Math.min(1, v * 1.35));
      const angle = su * maxSpan;
      const pleat = Math.sin(su * Math.PI * 4) * 0.01 * (1 - v * 0.55);
      // Iconic pointed assassin brow beak at front upper edge
      const frontBrowPinch =
        v > 0.42 && v < 0.75 ? Math.pow(Math.max(0, 1 - Math.abs(Math.abs(su) - 0.85) * 2.5), 2) * 0.032 : 0;
      const r = baseR + pleat;
      const x = Math.sin(angle) * r;
      const z = -Math.cos(angle) * r * 1.1 + sweepBackZ + frontBrowPinch;
      const y = baseY - frontBrowPinch * 0.35;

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

// Helper: Tapered Curved Tube Geometry for Ryker Familiar Neck/Body/Wings/Trims
function createTaperedRykerCurveGeo(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  radialSeg: number,
  tubularSeg: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSeg, 1, radialSeg, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const vert = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, uv.getX(i)));
    curve.getPointAt(t, center);
    vert.fromBufferAttribute(pos, i).sub(center);
    const radius = THREE.MathUtils.lerp(rStart, rEnd, t);
    vert.multiplyScalar(radius).add(center);
    pos.setXYZ(i, vert.x, vert.y, vert.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Helper: Sculpted Winged Talon Crossguard for Ryker's Daggers
function createTalonCrossguardGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.075, 0.014);
  s.quadraticCurveTo(-0.028, 0.022, 0, 0.018);
  s.quadraticCurveTo(0.028, 0.022, 0.075, 0.014);
  s.lineTo(0.056, -0.014);
  s.quadraticCurveTo(0, -0.022, -0.056, -0.014);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

// Helper: Sculpted Tapered Assassin Stealth Boot
function createAssassinBootGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.09, -0.052);
  s.lineTo(0.11, -0.052);
  s.quadraticCurveTo(0.14, -0.02, 0.125, 0.024);
  s.quadraticCurveTo(0.04, 0.048, -0.065, 0.056);
  s.quadraticCurveTo(-0.1, 0.01, -0.09, -0.052);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.088,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export function buildRykerAAAHeroRig(
  pbr: RykerPbrTextures,
  shadowPlaneGeo: THREE.PlaneGeometry,
  shadowMat: THREE.MeshBasicMaterial,
  castShadows: boolean,
  isMobileEco: boolean
): RykerAAAHeroHandle {
  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  const segS = isMobileEco ? 14 : 18;
  const segR = isMobileEco ? 14 : 20;
  const segT = isMobileEco ? 20 : 28;
  const segL = isMobileEco ? 16 : 24;

  // --- PBR Materials (Collectible Miniature Finish) ---
  const darkArmorMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x3b364f,
          map: pbr.darkArmorColor,
          bumpMap: pbr.darkArmorBump,
          bumpScale: 0.036,
          roughnessMap: pbr.darkArmorRoughness,
          roughness: 0.34,
          metalness: 0.82,
          transparent: true,
          opacity: 1,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x3b364f,
          map: pbr.darkArmorColor,
          bumpMap: pbr.darkArmorBump,
          bumpScale: 0.036,
          roughnessMap: pbr.darkArmorRoughness,
          roughness: 0.32,
          metalness: 0.84,
          anisotropy: 0.7,
          transparent: true,
          opacity: 1,
        })
  );

  const obsidianLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x221d2d,
      bumpMap: pbr.darkArmorBump,
      bumpScale: 0.024,
      roughness: 0.76,
      metalness: 0.12,
      transparent: true,
      opacity: 1,
    })
  );

  const crimsonMetalMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x881322,
          bumpMap: pbr.darkArmorBump,
          bumpScale: 0.024,
          roughness: 0.28,
          metalness: 0.86,
          emissive: 0x3b0710,
          emissiveIntensity: 0.14,
          transparent: true,
          opacity: 1,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x881322,
          bumpMap: pbr.darkArmorBump,
          bumpScale: 0.024,
          roughness: 0.26,
          metalness: 0.88,
          anisotropy: 0.72,
          emissive: 0x3b0710,
          emissiveIntensity: 0.14,
          transparent: true,
          opacity: 1,
        })
  );

  const crimsonClothMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x7f1120,
          map: pbr.crimsonClothColor,
          roughness: 0.84,
          metalness: 0.04,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 1,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x7f1120,
          map: pbr.crimsonClothColor,
          roughness: 0.84,
          metalness: 0.04,
          sheen: 0.28,
          sheenRoughness: 0.56,
          sheenColor: new THREE.Color(0x991b1b),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 1,
        })
  );

  const tatteredCloakMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x281424,
          map: pbr.crimsonClothColor,
          roughness: 0.86,
          metalness: 0.06,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 1,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x281424,
          map: pbr.crimsonClothColor,
          roughness: 0.86,
          metalness: 0.06,
          sheen: 0.35,
          sheenRoughness: 0.6,
          sheenColor: new THREE.Color(0x7f1d1d),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 1,
        })
  );

  const bandageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2433,
      bumpMap: pbr.bandageBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.05,
      transparent: true,
      opacity: 1,
    })
  );

  const skinMaps = createAnatomySkinMaps('assassin', isMobileEco ? 2 : 4, isMobileEco);
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: skinMaps.colorMap,
      normalMap: skinMaps.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.01,
      roughnessMap: skinMaps.roughnessMap,
      aoMap: skinMaps.aoMap,
      aoMapIntensity: 0.45,
      roughness: 0.68,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
    })
  );

  const scarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b4a4a,
      roughness: 0.72,
      metalness: 0.02,
      transparent: true,
      opacity: 1,
    })
  );

  const hairMaps = createHairStrandMaps(0x13111c, isMobileEco);
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hairMaps.colorMap,
      bumpMap: hairMaps.bumpMap,
      bumpScale: 0.016,
      roughnessMap: hairMaps.roughnessMap,
      roughness: 0.65,
      metalness: 0.1,
      transparent: true,
      opacity: 1,
    })
  );

  const visorGlowCol = new THREE.Color(0xdc2626);
  const visorGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: visorGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(visorGlowCol, 0.88, 0.98, 1.35),
      roughness: 0.16,
      metalness: 0.2,
    })
  );

  const daggerSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2736,
      bumpMap: pbr.darkArmorBump,
      bumpScale: 0.02,
      roughness: 0.22,
      metalness: 0.94,
    })
  );

  const daggerGlowCol = new THREE.Color(0xdc2626);
  const daggerEdgeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: daggerGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(daggerGlowCol, 0.85, 0.98, 1.35),
      roughness: 0.16,
      metalness: 0.45,
    })
  );

  const familiarScaleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1324,
      bumpMap: pbr.darkArmorBump,
      bumpScale: 0.028,
      roughness: 0.34,
      metalness: 0.58,
      emissive: 0x3b0716,
      emissiveIntensity: 0.32,
    })
  );

  const familiarMembraneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      map: pbr.dragonMembraneColor,
      emissive: 0x991b1b,
      emissiveIntensity: 0.65,
      roughness: 0.42,
      metalness: 0.12,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  const familiarEyeCol = new THREE.Color(0xff2244);
  const familiarEyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff1f2,
      emissive: familiarEyeCol,
      emissiveIntensity: computeBloomEmissiveIntensity(familiarEyeCol, 1.55, 1.85, 3.0),
      roughness: 0.1,
    })
  );

  const fadeableBodyMats = [
    darkArmorMat,
    obsidianLeatherMat,
    crimsonMetalMat,
    crimsonClothMat,
    tatteredCloakMat,
    bandageMat,
    skinMat,
    scarMat,
    hairMat,
  ];
  const hitFlashMeshes: THREE.MeshStandardMaterial[] = [
    darkArmorMat,
    crimsonMetalMat,
    crimsonClothMat,
  ];

  const makeMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    px = 0,
    py = 0,
    pz = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = castShadows;
    m.receiveShadow = true;
    return m;
  };

  // --- Root & Articulated Hierarchy ---
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Ground contact shadow
  const shadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  shadow.name = 'heroContactShadow';
  shadow.position.y = 0.015;
  shadow.scale.set(1.22, 1, 1.22);
  root.add(shadow);

  // Combat ground aura ring (hidden in Lobby, shown in Combat)
  const auraRingGeo = trackGeo(new THREE.RingGeometry(0.54, 0.72, isMobileEco ? 22 : 32));
  auraRingGeo.rotateX(-Math.PI / 2);
  const auraRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const auraRing = new THREE.Mesh(auraRingGeo, auraRingMat);
  auraRing.position.y = 0.03;
  root.add(auraRing);

  // Shield Dome (used for invulnerability/stealth visual ring in combat)
  const shieldDome = new THREE.Group();
  const shieldGeo = trackGeo(new THREE.SphereGeometry(0.96, isMobileEco ? 14 : 18, isMobileEco ? 10 : 14));
  const shieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    })
  );
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.y = 0.98;
  shieldDome.add(shieldMesh);
  shieldDome.visible = false;
  root.add(shieldDome);

  // --- Pelvis, Utility Belt & Sculpted Lean Assassin Torso ---
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.88, 0);
  bodyPivot.add(pelvisGroup);

  const pelvisGeo = trackGeo(
    createAnatomicalPelvisGeo({
      width: 0.165,
      height: 0.17,
      depthRatio: 0.88,
      isMobileEco,
    })
  );
  const pelvisMesh = makeMesh(pelvisGeo, obsidianLeatherMat, 0, 0, 0);
  pelvisGroup.add(pelvisMesh);

  // Utility Belt + Crimson Buckle + Throwing Knife Pouches
  const beltGeo = trackGeo(new THREE.TorusGeometry(0.188, 0.032, isMobileEco ? 6 : 8, segT));
  beltGeo.rotateX(Math.PI / 2);
  pelvisGroup.add(makeMesh(beltGeo, obsidianLeatherMat, 0, 0.05, 0));

  const buckleGeo = trackGeo(new THREE.OctahedronGeometry(0.052, 0));
  const buckle = makeMesh(buckleGeo, crimsonMetalMat, 0, 0.05, 0.19);
  buckle.scale.set(1.15, 0.85, 0.45);
  pelvisGroup.add(buckle);

  const pouchGeo = trackGeo(createSculptedRykerPlateGeo(0.032, 0.028, 0.082, 0.042));
  const pouchCoords = [
    [-0.175, 0.02, 0.09, 0.45],
    [0.175, 0.02, 0.09, -0.45],
    [-0.19, 0.03, -0.05, 1.3],
    [0.19, 0.03, -0.05, -1.3],
  ];
  for (const [px, py, pz, ry] of pouchCoords) {
    const p = makeMesh(pouchGeo, darkArmorMat, px, py, pz);
    p.rotation.y = ry;
    pelvisGroup.add(p);
  }

  // Front & Side Crimson Waist Sash Flaps (stealth split tassets)
  const frontSashGeo = trackGeo(createTatteredStripGeo(0.16, 0.44, 0.02));
  const frontSash = makeMesh(frontSashGeo, crimsonClothMat, 0, 0.02, 0.17);
  frontSash.rotation.x = -0.14;
  pelvisGroup.add(frontSash);

  const sideTassetGeo = trackGeo(createTatteredStripGeo(0.13, 0.38, -0.015));
  const leftTasset = makeMesh(sideTassetGeo, darkArmorMat, -0.19, 0.02, 0.02);
  leftTasset.rotation.set(0, -Math.PI * 0.46, -0.16);
  pelvisGroup.add(leftTasset);
  const rightTasset = makeMesh(sideTassetGeo, darkArmorMat, 0.19, 0.02, 0.02);
  rightTasset.rotation.set(0, Math.PI * 0.46, 0.16);
  pelvisGroup.add(rightTasset);

  // Upper Torso Pivot (allows forward stealth lean, twist & fast breathing)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.07, 0);
  pelvisGroup.add(torsoPivot);

  // Athletic Tapered Assassin Cuirass (sculpted pectorals, sternum, clavicle, slim waist)
  const cuirassGeo = trackGeo(
    createAnatomicalTorsoGeo({
      height: 0.6,
      waistRadius: 0.146,
      chestRadius: 0.238,
      depthRatio: 0.94,
      muscularity: 1.05,
      isMobileEco,
    })
  );
  const cuirass = makeMesh(cuirassGeo, darkArmorMat, 0, 0, 0);
  torsoPivot.add(cuirass);

  // Contoured Curved Crimson Clavicle Ribbing & Stealth Harness on Chest (replaces straight cylinders)
  const chestCurveGeo = trackGeo(
    createTaperedRykerCurveGeo(
      [
        new THREE.Vector3(0.02, 0.2, 0.185),
        new THREE.Vector3(0.088, 0.35, 0.175),
        new THREE.Vector3(0.155, 0.5, 0.125),
      ],
      0.014,
      0.02,
      7,
      isMobileEco ? 8 : 12
    )
  );
  torsoPivot.add(makeMesh(chestCurveGeo, crimsonMetalMat, 0, 0, 0));
  const chestCurveL = makeMesh(chestCurveGeo, crimsonMetalMat, 0, 0, 0);
  chestCurveL.scale.x = -1;
  torsoPivot.add(chestCurveL);

  // Recessed Dark Medallion + Subtle Ruby Core Slit on Sternum
  const coreMedallionGeo = trackGeo(new THREE.OctahedronGeometry(0.05, 0));
  const coreMedallion = makeMesh(coreMedallionGeo, darkArmorMat, 0, 0.35, 0.178);
  coreMedallion.scale.set(0.68, 1.15, 0.34);
  torsoPivot.add(coreMedallion);
  const coreSlitGeo = trackGeo(new THREE.OctahedronGeometry(0.03, 0));
  const coreSlit = makeMesh(coreSlitGeo, visorGlowMat, 0, 0.35, 0.188);
  coreSlit.scale.set(0.32, 1.05, 0.28);
  torsoPivot.add(coreSlit);

  // Segmented Stealth Ab Plates (sculpted curved plates)
  const abPlateGeo = trackGeo(createSculptedRykerPlateGeo(0.09, 0.072, 0.052, 0.038));
  for (let i = 0; i < 3; i++) {
    const ab = makeMesh(abPlateGeo, darkArmorMat, 0, 0.09 + i * 0.068, 0.14 + i * 0.012);
    ab.scale.x = 0.82 + i * 0.1;
    torsoPivot.add(ab);
  }

  // Sculpted Curved Dorsal Spine Fins on Back (tucked cleanly under cloak mantle)
  const spinePlateGeo = trackGeo(createSculptedRykerPlateGeo(0.032, 0.012, 0.088, 0.02));
  for (let i = 0; i < 4; i++) {
    const sp = makeMesh(spinePlateGeo, crimsonMetalMat, 0, 0.14 + i * 0.1, -0.155);
    sp.rotation.x = -0.32;
    torsoPivot.add(sp);
  }

  // --- Layered Angular Spined Pauldrons ---
  const pauldronShellGeo = trackGeo(new THREE.SphereGeometry(0.15, segS, segR, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const spikeGeo = trackGeo(new THREE.ConeGeometry(0.028, 0.18, 6));

  const buildPauldron = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    const outerPlate = makeMesh(pauldronShellGeo, darkArmorMat, 0, 0, 0);
    outerPlate.scale.set(1.22, 0.88, 1.12);
    outerPlate.rotation.z = side * -0.45;
    g.add(outerPlate);

    const lowerLayer = makeMesh(pauldronShellGeo, crimsonMetalMat, side * 0.04, -0.05, 0);
    lowerLayer.scale.set(1.05, 0.72, 1.0);
    lowerLayer.rotation.z = side * -0.62;
    g.add(lowerLayer);

    // Two swept curved crimson-tipped assassin spikes
    const sp1 = makeMesh(spikeGeo, crimsonMetalMat, side * 0.09, 0.1, -0.02);
    sp1.rotation.set(-0.18, 0, side * -0.78);
    g.add(sp1);

    const sp2 = makeMesh(spikeGeo, darkArmorMat, side * 0.14, 0.03, 0.05);
    sp2.scale.set(0.75, 0.78, 0.75);
    sp2.rotation.set(0.15, 0, side * -1.08);
    g.add(sp2);

    return g;
  };

  const leftPauldron = buildPauldron(-1);
  leftPauldron.position.set(-0.27, 0.49, 0);
  torsoPivot.add(leftPauldron);

  const rightPauldron = buildPauldron(1);
  rightPauldron.position.set(0.27, 0.49, 0);
  torsoPivot.add(rightPauldron);

  // --- Sculpted Draped Crimson Assassin Cowl Collar + Dual Flowing Tails ---
  const scarfCollarGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.22, -0.055),
        new THREE.Vector2(0.185, -0.01),
        new THREE.Vector2(0.135, 0.035),
        new THREE.Vector2(0.145, 0.068),
      ],
      segT
    )
  );
  const scarfCollar = makeMesh(scarfCollarGeo, crimsonClothMat, 0, 0.56, 0.0);
  scarfCollar.scale.set(1.06, 1.0, 0.96);
  torsoPivot.add(scarfCollar);

  const scarfUpperFoldGeo = trackGeo(new THREE.TorusGeometry(0.142, 0.022, isMobileEco ? 6 : 8, segT));
  scarfUpperFoldGeo.rotateX(Math.PI / 2);
  const scarfUpperFold = makeMesh(scarfUpperFoldGeo, crimsonClothMat, 0, 0.605, 0.018);
  scarfUpperFold.rotation.set(0.16, 0, -0.14);
  torsoPivot.add(scarfUpperFold);

  const neckBridgeGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.082, 0.0),
        new THREE.Vector2(0.062, 0.05),
        new THREE.Vector2(0.06, 0.11),
        new THREE.Vector2(0.072, 0.145),
      ],
      segR
    )
  );
  torsoPivot.add(makeMesh(neckBridgeGeo, skinMat, 0, 0.56, 0.01));

  // Two multi-segment fluttering scarf tails sweeping from neck/left shoulder
  const scarfTailSegGeoA = trackGeo(createTatteredStripGeo(0.14, 0.46, 0.02));
  const scarfTailSegGeoB = trackGeo(createTatteredStripGeo(0.11, 0.48, -0.02));

  const scarfTail1A = new THREE.Group();
  scarfTail1A.position.set(-0.12, 0.55, -0.11);
  scarfTail1A.add(makeMesh(scarfTailSegGeoA, crimsonClothMat, 0, 0, 0));
  const scarfTail1B = new THREE.Group();
  scarfTail1B.position.set(0, -0.4, 0);
  scarfTail1B.add(makeMesh(scarfTailSegGeoB, crimsonClothMat, 0, 0, 0));
  scarfTail1A.add(scarfTail1B);
  torsoPivot.add(scarfTail1A);

  const scarfTail2A = new THREE.Group();
  scarfTail2A.position.set(-0.04, 0.54, -0.14);
  scarfTail2A.add(makeMesh(scarfTailSegGeoB, crimsonClothMat, 0, 0, 0));
  const scarfTail2B = new THREE.Group();
  scarfTail2B.position.set(0, -0.42, 0);
  scarfTail2B.add(makeMesh(scarfTailSegGeoB, crimsonClothMat, 0, 0, 0));
  scarfTail2B.scale.set(0.82, 0.9, 1);
  scarfTail2A.add(scarfTail2B);
  torsoPivot.add(scarfTail2A);

  // --- Cohesive Pleated Shadow Cloak Mantle + 5 Articulated Tattered Hem Strips ---
  const cape = new THREE.Group();
  cape.position.set(0, 0.52, -0.178);
  torsoPivot.add(cape);

  const mantleBackGeo = trackGeo(createTatteredStripGeo(0.42, 0.72, 0.025));
  const mantleBack = makeMesh(mantleBackGeo, tatteredCloakMat, 0, 0.02, 0.01);
  mantleBack.rotation.x = 0.18;
  cape.add(mantleBack);

  const cloakStrips: { upper: THREE.Group; lower: THREE.Group; phase: number; baseSpread: number }[] = [];
  const stripSpecs = [
    { x: 0, w: 0.22, l1: 0.56, l2: 0.54, spread: 0, phase: 0, mat: tatteredCloakMat },
    { x: -0.15, w: 0.14, l1: 0.5, l2: 0.46, spread: -0.14, phase: 0.9, mat: tatteredCloakMat },
    { x: 0.15, w: 0.14, l1: 0.5, l2: 0.46, spread: 0.14, phase: 1.7, mat: tatteredCloakMat },
    { x: -0.25, w: 0.095, l1: 0.42, l2: 0.38, spread: -0.24, phase: 2.4, mat: crimsonClothMat },
    { x: 0.25, w: 0.095, l1: 0.42, l2: 0.38, spread: 0.24, phase: 3.1, mat: crimsonClothMat },
  ];

  for (const sp of stripSpecs) {
    const uGeo = trackGeo(createTatteredStripGeo(sp.w, sp.l1, sp.spread * 0.08));
    const lGeo = trackGeo(createTatteredStripGeo(sp.w * 0.85, sp.l2, -sp.spread * 0.08));
    const upper = new THREE.Group();
    upper.position.set(sp.x, 0, 0);
    upper.add(makeMesh(uGeo, sp.mat, 0, 0, 0));
    const lower = new THREE.Group();
    lower.position.set(0, -sp.l1 * 0.88, 0);
    lower.add(makeMesh(lGeo, sp.mat, 0, 0, 0));
    upper.add(lower);
    cape.add(upper);
    cloakStrips.push({ upper, lower, phase: sp.phase, baseSpread: sp.spread });
  }

  // --- Hooded Assassin Head with Complete Sculpted Face, Expressive Eyes, Nose, 3D Lips, Chin & Temple Guards ---
  const head = new THREE.Group();
  head.position.set(0, 0.65, 0.02);
  torsoPivot.add(head);

  const sculptedHeadGeo = trackGeo(
    createSculptedHumanHeadGeo({
      width: 0.102,
      height: 0.126,
      depth: 0.11,
      jawWidth: 0.82,
      cheekHollow: 0.62,
      browProminence: 1.24,
      noseProminence: 1.05,
      isMobileEco,
    })
  );
  head.add(makeMesh(sculptedHeadGeo, skinMat, 0, 0.088, 0.016));

  const faceRig = buildDetailedHumanEyesAndEars(head, {
    eyeOffsetX: 0.038,
    eyeOffsetY: 0.098,
    eyeOffsetZ: 0.114,
    eyeScale: 1.0,
    irisColor: 0xef4444,
    irisEmissive: 0xdc2626,
    irisEmissiveIntensity: 0.82,
    browColor: 0x16121f,
    headCenterY: 0.088,
    headCenterZ: 0.016,
    headWidth: 0.102,
    headHeight: 0.126,
    headDepth: 0.11,
    skinPreset: 'assassin',
    skinMat,
    trackGeo,
    trackMat,
    eyebrowArchTilt: -0.26,
  });
  faceRig.lipMat.transparent = true;
  fadeableBodyMats.push(faceRig.lipMat);

  // Subtle cheekbone scar & dark temple hair strands framing the face cleanly
  const scarGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(-0.044, 0.094, 0.112),
        new THREE.Vector3(-0.049, 0.074, 0.114),
        new THREE.Vector3(-0.052, 0.058, 0.108),
      ],
      0.004,
      0.0022,
      6
    )
  );
  head.add(makeMesh(scarGeo, scarMat, 0, 0, 0));

  const templeLockGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0, 0.155, 0.04),
        new THREE.Vector3(0.056, 0.105, 0.082),
        new THREE.Vector3(0.068, 0.042, 0.066),
        new THREE.Vector3(0.052, -0.015, 0.042),
      ],
      0.022,
      0.012,
      isMobileEco ? 8 : 12
    )
  );
  for (const s of [-1, 1] as const) {
    const lock = makeMesh(templeLockGeo, hairMat, 0, 0, 0);
    lock.scale.x = s;
    head.add(lock);
  }

  // Contoured lower crimson neck-gaiter collar strictly BELOW chin & jawline (face & 3D mouth remain 100% visible)
  const collarGaiterGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.096, -0.065),
        new THREE.Vector2(0.086, -0.042),
        new THREE.Vector2(0.09, -0.022),
        new THREE.Vector2(0.082, -0.014),
      ],
      segR
    )
  );
  head.add(makeMesh(collarGaiterGeo, crimsonClothMat, 0, 0.004, 0.012));

  // Dark sculpted cranial hair & layered swept bangs framing forehead cleanly above eyebrows
  const browHairCapGeo = trackGeo(
    new THREE.SphereGeometry(0.106, isMobileEco ? 12 : 16, isMobileEco ? 10 : 12, 0, Math.PI * 2, 0, Math.PI * 0.54)
  );
  const browHairCap = makeMesh(browHairCapGeo, hairMat, 0, 0.114, 0.012);
  browHairCap.scale.set(1.03, 1.12, 1.12);
  browHairCap.rotation.x = -0.22;
  head.add(browHairCap);

  const bangSpecs: Array<[number, number, number]> = [
    [-0.044, -0.018, 0.112],
    [-0.014, 0.012, 0.115],
    [0.016, 0.038, 0.112],
    [0.042, 0.062, 0.098],
  ];
  for (let i = 0; i < bangSpecs.length; i++) {
    const [bxStart, bxTip, bzTip] = bangSpecs[i];
    const bangGeo = trackGeo(
      createTaperedHairLockGeo(
        [
          new THREE.Vector3(bxStart * 0.6, 0.194, 0.056),
          new THREE.Vector3(bxStart, 0.168, 0.108),
          new THREE.Vector3(bxTip, 0.144 - (i % 2) * 0.005, bzTip),
        ],
        0.017,
        0.007,
        isMobileEco ? 6 : 10
      )
    );
    head.add(makeMesh(bangGeo, hairMat, 0, 0, 0));
  }

  // Seamless Vertex-Sculpted Draped Assassin Hood enveloping crown naturally
  const hoodGeo = trackGeo(createSculptedAssassinHoodGeo(isMobileEco));
  const hoodMesh = makeMesh(hoodGeo, darkArmorMat, 0, 0.006, 0.034);
  hoodMesh.scale.set(1.04, 1.06, 1.08);
  head.add(hoodMesh);

  // --- Arms, Bandaged Forearms, Gauntlets & Twin Crimson Daggers ---
  const upperArmGeo = trackGeo(
    createAnatomicalLimbGeo('upper_arm', {
      length: 0.31,
      radiusTop: 0.068,
      radiusMid: 0.06,
      radiusBot: 0.048,
      muscleTone: 1.08,
      isMobileEco,
    })
  );
  const forearmGeo = trackGeo(
    createAnatomicalLimbGeo('forearm', {
      length: 0.31,
      radiusTop: 0.058,
      radiusMid: 0.052,
      radiusBot: 0.038,
      muscleTone: 1.06,
      isMobileEco,
    })
  );
  const bracerGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.056, -0.095),
        new THREE.Vector2(0.068, -0.02),
        new THREE.Vector2(0.074, 0.07),
        new THREE.Vector2(0.062, 0.095),
      ],
      segR
    )
  );
  const bracerRidgeGeo = trackGeo(createSculptedRykerPlateGeo(0.022, 0.014, 0.17, 0.02));

  const daggerBladeCoreGeo = trackGeo(createCurvedDaggerBladeGeo(false));
  const daggerBladeEdgeGeo = trackGeo(createCurvedDaggerBladeGeo(true));
  const hiltGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 0.16, 8));
  const guardGeo = trackGeo(createTalonCrossguardGeo());
  const guardTalonGeo = trackGeo(new THREE.ConeGeometry(0.018, 0.085, 5));
  const pommelGeo = trackGeo(new THREE.OctahedronGeometry(0.028, 0));

  // Curved luminous red slash ribbon per dagger (starts hidden until attack/skill!)
  const daggerTrailGeo = trackGeo(new THREE.PlaneGeometry(0.92, 0.92));
  const rightTrailMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.slashArcTexture,
      color: 0xff2a4b,
      transparent: true,
      alphaTest: 0.02,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const leftTrailMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.slashArcTexture,
      color: 0xff2a4b,
      transparent: true,
      alphaTest: 0.02,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const buildLegendaryDagger = (
    reverseGrip: boolean,
    trailMat: THREE.MeshBasicMaterial
  ): { group: THREE.Group; trail: THREE.Mesh } => {
    const dg = new THREE.Group();

    // Hilt & Pommel
    dg.add(makeMesh(hiltGeo, obsidianLeatherMat, 0, -0.06, 0));
    dg.add(makeMesh(pommelGeo, crimsonMetalMat, 0, -0.155, 0));

    // Ornate Talon Crossguard
    dg.add(makeMesh(guardGeo, darkArmorMat, 0, 0.025, 0));
    const tL = makeMesh(guardTalonGeo, crimsonMetalMat, -0.07, 0.055, 0);
    tL.rotation.z = 0.55;
    dg.add(tL);
    const tR = makeMesh(guardTalonGeo, crimsonMetalMat, 0.07, 0.055, 0);
    tR.rotation.z = -0.55;
    dg.add(tR);

    // Curved Obsidian Blade + Incandescent Crimson Cutting Edge
    const bladeCore = makeMesh(daggerBladeCoreGeo, daggerSteelMat, 0, 0.03, 0);
    const bladeEdge = makeMesh(daggerBladeEdgeGeo, daggerEdgeGlowMat, 0, 0.03, 0);
    dg.add(bladeCore);
    dg.add(bladeEdge);

    // Slash Arc Trail anchored on blade plane (hidden by default)
    const trail = new THREE.Mesh(daggerTrailGeo, trailMat);
    trail.position.set(0.05, 0.38, 0);
    trail.rotation.y = Math.PI * 0.5;
    trail.visible = false;
    dg.add(trail);

    if (reverseGrip) {
      // Left hand: reverse assassin ice-pick grip (blade swept backward along forearm)
      dg.rotation.set(-Math.PI * 0.55, 0, Math.PI);
      dg.position.set(0, -0.02, -0.03);
    } else {
      // Right hand: lethal forward slash grip
      dg.rotation.set(Math.PI * 0.44, 0, 0);
      dg.position.set(0, -0.02, 0.04);
    }

    return { group: dg, trail };
  };

  // Right Arm (Forward Grip Dagger)
  const elbowBridgeGeo = trackGeo(createAnatomicalJointBridgeGeo(0.046, isMobileEco));
  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 0.47, 0.02);
  torsoPivot.add(rightArm);
  rightArm.add(makeMesh(upperArmGeo, obsidianLeatherMat, 0, -0.14, 0));

  const rightForearm = new THREE.Group();
  rightForearm.position.set(0, -0.28, 0);
  rightArm.add(rightForearm);
  rightForearm.add(makeMesh(elbowBridgeGeo, obsidianLeatherMat, 0, 0, -0.01));
  rightForearm.add(makeMesh(forearmGeo, bandageMat, 0, -0.14, 0));
  rightForearm.add(makeMesh(bracerGeo, darkArmorMat, 0, -0.17, 0));
  const rBracerTrim = makeMesh(bracerRidgeGeo, crimsonMetalMat, 0.068, -0.17, 0);
  rBracerTrim.rotation.y = Math.PI * 0.5;
  rightForearm.add(rBracerTrim);
  const rightHandRig = buildArticulatedHandRig({
    palmMat: darkArmorMat,
    fingerMat: skinMat,
    knuckleMat: crimsonMetalMat,
    scale: 0.96,
    side: 1,
    gripCurl: 0.9,
    trackGeo,
  });
  rightHandRig.group.position.set(0, -0.3, 0);
  rightForearm.add(rightHandRig.group);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.32, 0.03);
  rightForearm.add(weaponPivot);
  const rightDaggerBuilt = buildLegendaryDagger(false, rightTrailMat);
  const rightDagger = rightDaggerBuilt.group;
  const rightTrailMesh = rightDaggerBuilt.trail;
  weaponPivot.add(rightDagger);

  // Left Arm (Reverse Grip Dagger)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.28, 0.47, 0.02);
  torsoPivot.add(leftArm);
  leftArm.add(makeMesh(upperArmGeo, obsidianLeatherMat, 0, -0.14, 0));

  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.28, 0);
  leftArm.add(leftForearm);
  leftForearm.add(makeMesh(elbowBridgeGeo, obsidianLeatherMat, 0, 0, -0.01));
  leftForearm.add(makeMesh(forearmGeo, bandageMat, 0, -0.14, 0));
  leftForearm.add(makeMesh(bracerGeo, darkArmorMat, 0, -0.17, 0));
  const lBracerTrim = makeMesh(bracerRidgeGeo, crimsonMetalMat, -0.068, -0.17, 0);
  lBracerTrim.rotation.y = -Math.PI * 0.5;
  leftForearm.add(lBracerTrim);
  const leftHandRig = buildArticulatedHandRig({
    palmMat: darkArmorMat,
    fingerMat: skinMat,
    knuckleMat: crimsonMetalMat,
    scale: 0.96,
    side: -1,
    gripCurl: 0.9,
    trackGeo,
  });
  leftHandRig.group.position.set(0, -0.3, 0);
  leftForearm.add(leftHandRig.group);

  const leftWeaponPivot = new THREE.Group();
  leftWeaponPivot.position.set(0, -0.32, 0.02);
  leftForearm.add(leftWeaponPivot);
  const leftDaggerBuilt = buildLegendaryDagger(true, leftTrailMat);
  const leftDagger = leftDaggerBuilt.group;
  const leftTrailMesh = leftDaggerBuilt.trail;
  leftWeaponPivot.add(leftDagger);

  // --- Agile Athletic Legs, Bandages, Knee Guards & Assassin Boots ---
  const thighGeo = trackGeo(
    createAnatomicalLimbGeo('thigh', {
      length: 0.4,
      radiusTop: 0.084,
      radiusMid: 0.074,
      radiusBot: 0.056,
      muscleTone: 1.06,
      isMobileEco,
    })
  );
  const shinGeo = trackGeo(
    createAnatomicalLimbGeo('shin', {
      length: 0.4,
      radiusTop: 0.065,
      radiusMid: 0.068,
      radiusBot: 0.044,
      muscleTone: 1.1,
      isMobileEco,
    })
  );
  const kneeGuardGeo = trackGeo(createSculptedRykerPlateGeo(0.056, 0.038, 0.125, 0.034));
  const greaveGeo = trackGeo(createSculptedRykerPlateGeo(0.048, 0.036, 0.25, 0.036));
  const greaveRidgeGeo = trackGeo(createSculptedRykerPlateGeo(0.015, 0.008, 0.22, 0.016));
  const bootGeo = trackGeo(createAssassinBootGeo());
  const bootToeGeo = trackGeo(createSculptedRykerPlateGeo(0.036, 0.018, 0.078, 0.026));

  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, -0.04, 0);
    pelvisGroup.add(hip);
    hip.add(makeMesh(thighGeo, obsidianLeatherMat, 0, -0.19, 0));

    // Thigh leather strap seated flush on mid-thigh with compact crimson clasp
    const strap = makeMesh(trackGeo(new THREE.TorusGeometry(0.072, 0.011, 6, isMobileEco ? 10 : 14)), obsidianLeatherMat, 0, -0.16, 0);
    strap.rotation.x = Math.PI / 2;
    hip.add(strap);
    const strapClasp = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.018, 0)), crimsonMetalMat, 0, -0.16, 0.074);
    strapClasp.scale.set(1.1, 0.85, 0.5);
    hip.add(strapClasp);

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);

    const kGuard = makeMesh(kneeGuardGeo, darkArmorMat, 0, 0.01, 0.075);
    kGuard.rotation.x = -0.14;
    knee.add(kGuard);

    knee.add(makeMesh(shinGeo, bandageMat, 0, -0.2, 0));
    const greave = makeMesh(greaveGeo, darkArmorMat, 0, -0.22, 0.066);
    knee.add(greave);
    const greaveTrim = makeMesh(greaveRidgeGeo, crimsonMetalMat, 0, -0.22, 0.084);
    knee.add(greaveTrim);

    // Silent Assassin Boot
    knee.add(makeMesh(bootGeo, darkArmorMat, 0, -0.41, 0.035));
    const toe = makeMesh(bootToeGeo, crimsonMetalMat, 0, -0.418, 0.165);
    toe.rotation.x = -Math.PI * 0.36;
    knee.add(toe);

    return { hip, knee };
  };

  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;

  // --- SHADOW FAMILIAR DRAGON (Sculpted Organic Curves, Perched on Ryker's Right Shoulder) ---
  const familiarPivot = new THREE.Group();
  familiarPivot.position.set(0.32, 0.64, -0.07);
  torsoPivot.add(familiarPivot);

  const familiarBody = new THREE.Group();
  familiarPivot.add(familiarBody);

  // Sculpted Sinuous Dragon Torso & Neck
  const fTorsoGeo = trackGeo(
    createTaperedRykerCurveGeo(
      [
        new THREE.Vector3(0, -0.05, -0.09),
        new THREE.Vector3(0, 0.05, 0.0),
        new THREE.Vector3(0, 0.14, 0.06),
      ],
      0.044,
      0.064,
      8,
      10
    )
  );
  familiarBody.add(makeMesh(fTorsoGeo, familiarScaleMat, 0, 0, 0));

  const fNeckGeo = trackGeo(
    createTaperedRykerCurveGeo(
      [
        new THREE.Vector3(0, 0.13, 0.055),
        new THREE.Vector3(0, 0.19, 0.075),
        new THREE.Vector3(0, 0.23, 0.105),
      ],
      0.044,
      0.028,
      7,
      8
    )
  );
  familiarBody.add(makeMesh(fNeckGeo, familiarScaleMat, 0, 0, 0));

  const familiarHead = new THREE.Group();
  familiarHead.position.set(0, 0.23, 0.11);
  familiarBody.add(familiarHead);

  const fSkullGeo = trackGeo(createSculptedRykerPlateGeo(0.042, 0.018, 0.125, 0.044));
  const fSkull = makeMesh(fSkullGeo, familiarScaleMat, 0, 0.005, 0.04);
  fSkull.rotation.x = Math.PI * 0.5;
  familiarHead.add(fSkull);

  const fJawGeo = trackGeo(createSculptedRykerPlateGeo(0.032, 0.012, 0.095, 0.022));
  const fJaw = makeMesh(fJawGeo, familiarScaleMat, 0, -0.022, 0.032);
  fJaw.rotation.x = Math.PI * 0.56;
  familiarHead.add(fJaw);

  // Swept Curved Crimson-Tipped Horns
  const fHornGeo = trackGeo(
    createTaperedRykerCurveGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.015, 0.045, -0.035),
        new THREE.Vector3(0.022, 0.085, -0.075),
      ],
      0.013,
      0.003,
      6,
      6
    )
  );
  const fHornL = makeMesh(fHornGeo, crimsonMetalMat, -0.024, 0.022, -0.015);
  fHornL.scale.x = -1;
  familiarHead.add(fHornL);
  familiarHead.add(makeMesh(fHornGeo, crimsonMetalMat, 0.024, 0.022, -0.015));

  // Glowing Crimson Familiar Eyes
  const fEyeGeo = trackGeo(new THREE.SphereGeometry(0.012, 8, 6));
  familiarHead.add(makeMesh(fEyeGeo, familiarEyeMat, -0.024, 0.012, 0.055));
  familiarHead.add(makeMesh(fEyeGeo, familiarEyeMat, 0.024, 0.012, 0.055));

  // 3-Segment Sculpted Curling Tail with Spade Tip
  const fTailSegGeo = trackGeo(
    createTaperedRykerCurveGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.05, -0.04),
        new THREE.Vector3(0, -0.1, -0.08),
      ],
      0.026,
      0.016,
      6,
      6
    )
  );
  const fTail1 = new THREE.Group();
  fTail1.position.set(0, -0.04, -0.09);
  fTail1.add(makeMesh(fTailSegGeo, familiarScaleMat, 0, 0, 0));
  familiarBody.add(fTail1);

  const fTail2 = new THREE.Group();
  fTail2.position.set(0, -0.1, -0.08);
  fTail2.add(makeMesh(fTailSegGeo, familiarScaleMat, 0, 0, 0));
  fTail2.scale.setScalar(0.8);
  fTail1.add(fTail2);

  const fTail3 = new THREE.Group();
  fTail3.position.set(0, -0.1, -0.07);
  const fSpadeGeo = trackGeo(createSculptedRykerPlateGeo(0.032, 0.008, 0.078, 0.012));
  const fSpade = makeMesh(fSpadeGeo, crimsonMetalMat, 0, -0.035, -0.035);
  fSpade.rotation.x = -Math.PI * 0.38;
  fTail3.add(fSpade);
  fTail2.add(fTail3);

  // Articulated Translucent Crimson Wings
  const wingMembraneGeo = trackGeo(createFamiliarWingMembraneGeo());
  const wingArmGeo = trackGeo(
    createTaperedRykerCurveGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.16, 0.1, 0),
        new THREE.Vector3(0.32, 0.16, 0),
      ],
      0.015,
      0.007,
      6,
      7
    )
  );

  const buildFamiliarWing = (side: -1 | 1): THREE.Group => {
    const wg = new THREE.Group();
    wg.position.set(side * 0.045, 0.11, -0.02);

    const bone = makeMesh(wingArmGeo, familiarScaleMat, 0, 0, 0);
    const mem = new THREE.Mesh(wingMembraneGeo, familiarMembraneMat);
    if (side === -1) {
      bone.scale.x = -1;
      mem.scale.x = -1;
    }
    wg.add(bone, mem);

    return wg;
  };

  const familiarWingL = buildFamiliarWing(-1);
  const familiarWingR = buildFamiliarWing(1);
  familiarBody.add(familiarWingL);
  familiarBody.add(familiarWingR);

  // Subtle Crimson Flame Halo Ring around Shadow Familiar (zero blocky wireframe lines)
  const familiarFlameGeo = trackGeo(new THREE.TorusGeometry(0.2, 0.012, 8, 22));
  const familiarFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff2244,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const familiarFlameAura = new THREE.Mesh(familiarFlameGeo, familiarFlameMat);
  familiarFlameAura.position.set(0, 0.1, 0);
  familiarFlameAura.visible = false;
  familiarBody.add(familiarFlameAura);

  // --- ABILITY VFX SYSTEMS (World/Root Space) ---

  // 1. Shadow Afterimage Ghost Silhouette (sculpted torso & cowl)
  const afterimageGroup = new THREE.Group();
  const afterimageMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x9f1239,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ghostTorso = new THREE.Mesh(cuirassGeo, afterimageMat);
  ghostTorso.position.y = 0.88;
  afterimageGroup.add(ghostTorso);
  const ghostHead = new THREE.Mesh(hoodGeo, afterimageMat);
  ghostHead.position.y = 1.5;
  afterimageGroup.add(ghostHead);
  afterimageGroup.visible = false;
  root.add(afterimageGroup);

  // 2. Crimson "X" Cross-Slash + Multi-Slash Aerial Storm Pool (8 Reusable Slash Meshes)
  const slashPoolGeo = trackGeo(new THREE.PlaneGeometry(1.45, 1.45));
  const slashPool: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  for (let i = 0; i < 8; i++) {
    const sMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: pbr.slashArcTexture,
        color: i % 2 === 0 ? 0xff2a4b : 0xf43f5e,
        transparent: true,
        alphaTest: 0.02,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const sMesh = new THREE.Mesh(slashPoolGeo, sMat);
    sMesh.visible = false;
    root.add(sMesh);
    slashPool.push({ mesh: sMesh, mat: sMat });
  }

  // 3. Shadow Step & Silent Execution Ground Sigil + Impact Shockwave Dome
  const execSigilGeo = trackGeo(new THREE.PlaneGeometry(2.15, 2.15));
  execSigilGeo.rotateX(-Math.PI / 2);
  const execSigilMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.execSigilTexture,
      color: 0xff2e55,
      transparent: true,
      alphaTest: 0.02,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const execSigil = new THREE.Mesh(execSigilGeo, execSigilMat);
  execSigil.position.y = 0.035;
  execSigil.visible = false;
  root.add(execSigil);

  const execDomeGeo = trackGeo(new THREE.SphereGeometry(0.95, 18, 12));
  const execDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  const execDome = new THREE.Mesh(execDomeGeo, execDomeMat);
  execDome.position.y = 0.9;
  execDome.visible = false;
  root.add(execDome);

  // 4. Permanent Swirling Shadow Mist & Crimson Sparks Particle System
  const sparkCount = isMobileEco ? 26 : 44;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkColors = new Float32Array(sparkCount * 3);
  const sparkPhases = new Float32Array(sparkCount);
  const sparkRadii = new Float32Array(sparkCount);
  const sparkSpeeds = new Float32Array(sparkCount);
  const cCrimson = new THREE.Color(0xff2e4c);
  const cViolet = new THREE.Color(0x7e22ce);
  const cEmber = new THREE.Color(0xfb7185);
  const randP = makeDeterministicRand(77412);

  for (let i = 0; i < sparkCount; i++) {
    sparkPhases[i] = randP() * Math.PI * 2;
    sparkRadii[i] = 0.45 + randP() * 0.48;
    sparkSpeeds[i] = 0.5 + randP() * 0.85;
    sparkPositions[i * 3 + 1] = randP() * 1.85;
    const col = i % 3 === 0 ? cCrimson : i % 3 === 1 ? cViolet : cEmber;
    sparkColors[i * 3] = col.r;
    sparkColors[i * 3 + 1] = col.g;
    sparkColors[i * 3 + 2] = col.b;
  }

  const sparkGeo = trackGeo(new THREE.BufferGeometry());
  const sparkPosAttr = new THREE.BufferAttribute(sparkPositions, 3);
  sparkGeo.setAttribute('position', sparkPosAttr);
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
  const sparkMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.095,
      map: pbr.sparkSprite,
      vertexColors: true,
      transparent: true,
      alphaTest: 0.03,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  root.add(sparkPoints);

  const applyLoadout = attachHeroEquipmentVisuals({
    head,
    torsoPivot,
    leftForearm,
    weaponPivot,
    armorMats: [darkArmorMat],
    trimMats: [crimsonMetalMat],
    weaponGlowMats: [daggerEdgeGlowMat, visorGlowMat],
    baseTrimHex: 0xb91c1c,
    baseWeaponGlowHex: 0xef4444,
    helmStyle: 'assassin_crest',
    helmScale: 1.02,
    helmOffsetY: 0.085,
    hasNativeShield: true,
    trackGeo,
    trackMat,
    castShadows,
  });

  // --- Initial Stealth Guard Pose & Animation State Machine ---
  pelvisGroup.position.y = 0.83;
  torsoPivot.rotation.set(0.2, -0.18, 0);
  head.rotation.set(-0.16, 0.16, 0);
  rightArm.rotation.set(-0.46, -0.36, 0.52);
  rightForearm.rotation.x = -0.78;
  leftArm.rotation.set(-0.34, 0.36, -0.52);
  leftForearm.rotation.x = -0.82;

  let showcaseAction: HeroShowcaseAction = 'idle';
  let actionTimer = 0;
  let prevSwingTimer = 0;
  let swingParity = 1;
  let rykerMountPose: MountPoseState | null = null;

  const setShowcaseAction = (action: HeroShowcaseAction) => {
    if (showcaseAction !== action) {
      showcaseAction = action;
      actionTimer = 0;
    }
  };

  const handle: RykerAAAHeroHandle = {
    root,
    bodyPivot,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponPivot,
    leftWeaponPivot,
    weaponAnchors: [weaponPivot, leftWeaponPivot],
    cape,
    shieldDome,
    auraRing,
    faceRig,
    hands: { left: leftHandRig, right: rightHandRig },
    hitFlashMeshes,
    specialSpinTimer: 0,
    lastSpecialCooldown: 0,
    deathProgress: 0,
    setShowcaseAction,
    setMountPose: (pose: MountPoseState | null) => {
      rykerMountPose = pose;
    },
    applyLoadout,
    update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
      if (dt <= 0) return;
      const safeDt = Math.min(0.05, dt);
      actionTimer += safeDt;
      root.rotation.y = Math.PI / 2 - player.facingAngle;

      // Detect combat special activation
      if (player.specialCooldown > handle.lastSpecialCooldown + 1.0) {
        handle.specialSpinTimer = 1.25;
      }
      handle.lastSpecialCooldown = player.specialCooldown;
      if (handle.specialSpinTimer > 0) {
        handle.specialSpinTimer = Math.max(0, handle.specialSpinTimer - safeDt);
      }

      if (player.swingAnimTimer > prevSwingTimer + 0.004) {
        swingParity = -swingParity;
      }
      prevSwingTimer = player.swingAnimTimer;

      // Articulated Death Fall (Combat)
      if (player.hp <= 0) {
        handle.deathProgress = Math.min(1, handle.deathProgress + safeDt * 2.2);
        const ease = 1 - Math.pow(1 - handle.deathProgress, 2);
        bodyPivot.rotation.set(-ease * Math.PI * 0.48, ease * 0.24, ease * 0.18);
        bodyPivot.position.set(0, -ease * 0.5, 0);
        torsoPivot.rotation.set(0, 0, 0);
        leftArm.rotation.set(-ease * 0.85, 0, -ease * 0.9);
        rightArm.rotation.set(-ease * 0.72, 0, ease * 0.92);
        leftForearm.rotation.x = -ease * 0.32;
        rightForearm.rotation.x = -ease * 0.3;
        leftLegRig.hip.rotation.x = ease * 0.34;
        rightLegRig.hip.rotation.x = -ease * 0.24;
        leftLegRig.knee.rotation.x = ease * 0.42;
        rightLegRig.knee.rotation.x = ease * 0.3;
        head.rotation.x = -ease * 0.44;
        auraRing.visible = false;
        shadow.visible = false;
        shieldDome.visible = false;
        afterimageGroup.visible = false;
        execSigil.visible = false;
        execDome.visible = false;
        rightTrailMesh.visible = false;
        leftTrailMesh.visible = false;
        familiarFlameAura.visible = false;
        for (let i = 0; i < slashPool.length; i++) {
          slashPool[i].mesh.visible = false;
        }
        for (let i = 0; i < fadeableBodyMats.length; i++) {
          fadeableBodyMats[i].opacity = 1.0;
        }
        return;
      }
      handle.deathProgress = 0;
      const mountBlend = rykerMountPose?.active ? THREE.MathUtils.clamp(rykerMountPose.blend, 0, 1) : 0;
      const isMounted = mountBlend > 0.02;
      auraRing.visible = !isMounted;
      shadow.visible = !isMounted;

      const speedSq = player.vx * player.vx + player.vy * player.vy;
      const isMovingCombat = speedSq > 144;
      const isStealthCombat = player.stealthTimer > 0 || player.invulnerableTimer > 0;
      const isSwingCombat = player.swingAnimTimer > 0;

      // Determine active animation mode (Combat overrides lobby showcase automatically)
      const mode: HeroShowcaseAction =
        handle.specialSpinTimer > 0
          ? 'ultimate'
          : isStealthCombat
            ? 'shadow_step'
            : isSwingCombat
              ? 'attack'
              : isMovingCombat
                ? 'run'
                : showcaseAction;

      // Reset transient VFX defaults cleanly every frame
      let defendShieldActive = false;
      let isDamageFlash = false;
      afterimageGroup.visible = false;
      execSigil.visible = false;
      execDome.visible = false;
      rightTrailMat.opacity = 0;
      leftTrailMat.opacity = 0;
      familiarFlameMat.opacity = 0;
      for (let i = 0; i < slashPool.length; i++) {
        slashPool[i].mesh.visible = false;
      }

      // Base low stealth guard targets
      let bodyY = 0;
      let bodyZ = 0;
      let bodyRotY = 0;
      let pelvisY = 0.84;
      let torsoPitch = 0.22; // Athletic forward stealth crouch lean
      let torsoYaw = -0.18;
      let torsoRoll = 0;
      let headPitch = -0.16;
      let headYaw = 0.16;

      let lHipX = -0.34;
      let lKneeX = 0.44;
      let rHipX = 0.24;
      let rKneeX = 0.36;
      let lHipZ = -0.04;
      let rHipZ = 0.04;

      let rArmX = -0.28;
      let rArmZ = 0.66;
      let rArmY = -0.18;
      let rForeX = -0.46;
      let rDaggerSpin = 0;

      let lArmX = -0.22;
      let lArmZ = -0.66;
      let lArmY = 0.18;
      let lForeX = -0.48;
      let lDaggerSpin = 0;

      let bodyOpacity = 1.0;
      let edgeGlowBoost = 1.0;
      let windIntensity = 1.0;
      let familiarWingSpeed = 4.6;
      let familiarWingAmp = 0.34;
      let familiarOffsetX = 0.32;
      let familiarOffsetY = 0.64;
      let familiarOffsetZ = -0.07;
      let familiarScale = 1.0;
      let sparkSpread = 1.0;
      let sparkSpinSpeed = 1.3;

      const breath = Math.sin(elapsedSec * 3.8);

      if (mode === 'idle') {
        // Low stealth assassin guard: rapid poised breathing, twin daggers framed outward keeping face unobstructed
        pelvisY = 0.83 + breath * 0.014;
        torsoPitch = 0.2 + breath * 0.025;
        torsoYaw = -0.14 + Math.sin(elapsedSec * 1.4) * 0.05;
        rArmX = -0.32 + breath * 0.04;
        lArmX = -0.24 - breath * 0.04;
        familiarOffsetY = 0.64 + Math.sin(elapsedSec * 3.1) * 0.022;
      } else if (mode === 'walk') {
        // Stealth prowling stride: agile low knees, hushed forward posture
        const p = elapsedSec * 5.6;
        const s = Math.sin(p);
        pelvisY = 0.82 + Math.abs(Math.cos(p)) * 0.032;
        torsoPitch = 0.28;
        torsoYaw = s * 0.16;
        lHipX = -0.22 + s * 0.48;
        lKneeX = 0.38 + Math.max(0, -s) * 0.42;
        rHipX = -0.22 - s * 0.48;
        rKneeX = 0.38 + Math.max(0, s) * 0.42;
        rArmX = -0.36 - s * 0.35;
        rArmZ = 0.26;
        lArmX = -0.2 + s * 0.35;
        lArmZ = -0.28;
        windIntensity = 1.65;
        familiarWingSpeed = 6.2;
      } else if (mode === 'run' || mode === 'move') {
        // High-speed ninja/assassin sprint: deep forward lean, daggers swept backward, shadow sparks
        const p = elapsedSec * 11.4;
        const s = Math.sin(p);
        pelvisY = 0.78 + Math.abs(Math.cos(p)) * 0.055;
        torsoPitch = 0.56;
        headPitch = -0.42;
        torsoYaw = s * 0.14;
        lHipX = -0.28 + s * 0.78;
        lKneeX = 0.48 + Math.max(0, -s) * 0.65;
        rHipX = -0.28 - s * 0.78;
        rKneeX = 0.48 + Math.max(0, s) * 0.65;
        // Both arms & twin daggers swept sleekly backward
        rArmX = 0.82 + s * 0.16;
        rArmZ = 0.42;
        rForeX = -0.28;
        lArmX = 0.88 - s * 0.16;
        lArmZ = -0.42;
        lForeX = -0.22;
        windIntensity = 3.2;
        sparkSpinSpeed = 3.1;
        sparkSpread = 1.28;
        familiarWingSpeed = 10.5;
        familiarWingAmp = 0.52;
        familiarOffsetY = 0.68 + Math.sin(p) * 0.04;
        familiarOffsetZ = -0.14;
      } else if (mode === 'attack' || mode === 'skill') {
        if (isSwingCombat) {
          // Fast combat swing synchronized directly to player.swingAnimTimer (alternating hand & cross-slash)
          const p = THREE.MathUtils.clamp(1 - player.swingAnimTimer / 0.28, 0, 1);
          const dir = swingParity;
          const ease = p < 0.22 ? (p / 0.22) * 0.16 : 0.16 + Math.pow((p - 0.22) / 0.78, 0.55) * 0.84;
          torsoPitch = 0.34;
          torsoYaw = (-0.42 + ease * 0.92) * dir;
          if (dir > 0) {
            rArmX = THREE.MathUtils.lerp(-1.28, 0.38, ease);
            rArmZ = THREE.MathUtils.lerp(0.84, -0.36, ease);
            rForeX = -0.32;
            lArmX = -0.62;
            lArmZ = -0.46;
            rightTrailMat.opacity = Math.sin(p * Math.PI) * 0.92;
          } else {
            lArmX = THREE.MathUtils.lerp(-1.28, 0.38, ease);
            lArmZ = THREE.MathUtils.lerp(-0.84, 0.36, ease);
            lForeX = -0.32;
            rArmX = -0.62;
            rArmZ = 0.46;
            leftTrailMat.opacity = Math.sin(p * Math.PI) * 0.92;
          }
          const s0 = slashPool[0];
          s0.mesh.visible = true;
          s0.mesh.position.set(0, 1.05, 0.76);
          s0.mesh.rotation.set(0.18, (-0.55 + ease * 1.1) * dir, dir * Math.PI * 0.22);
          s0.mesh.scale.setScalar(0.82 + ease * 0.45);
          s0.mat.opacity = Math.sin(p * Math.PI) * 0.88;
          edgeGlowBoost = 2.15;
        } else {
          // Habilidade 1 — Corte Carmesim + Alternating Rapid Twin Dagger Combos & Shadow Afterimage + X Slash
          const cycle = (actionTimer % 1.35) / 1.35;
          if (cycle < 0.22) {
            // Dash windup + shadow dash forward leaving translucent crimson-dark afterimage
            const u = cycle / 0.22;
            bodyZ = THREE.MathUtils.lerp(-0.28, 0.34, u);
            torsoPitch = 0.48;
            rArmX = -1.25;
            rArmZ = 0.82;
            lArmX = -1.15;
            lArmZ = -0.82;
            afterimageGroup.visible = true;
            afterimageGroup.position.set(0, 0, -0.42);
            afterimageMat.opacity = 0.55 * (1 - u * 0.35);
            edgeGlowBoost = 1.85;
          } else if (cycle < 0.62) {
            // Blazing double "X" crimson cross-slash!
            const u = (cycle - 0.22) / 0.4;
            bodyZ = 0.34 - u * 0.22;
            torsoPitch = 0.34;
            torsoYaw = Math.sin(u * Math.PI * 2) * 0.48;
            rArmX = THREE.MathUtils.lerp(-1.25, 0.42, Math.min(1, u * 1.8));
            rArmZ = THREE.MathUtils.lerp(0.85, -0.48, Math.min(1, u * 1.8));
            lArmX = THREE.MathUtils.lerp(-1.15, 0.38, Math.min(1, u * 1.8));
            lArmZ = THREE.MathUtils.lerp(-0.85, 0.48, Math.min(1, u * 1.8));
            rightTrailMat.opacity = 0.92 * (1 - u * 0.7);
            leftTrailMat.opacity = 0.92 * (1 - u * 0.7);
            edgeGlowBoost = 2.4;

            afterimageGroup.visible = true;
            afterimageGroup.position.set(0, 0, -0.32 - u * 0.15);
            afterimageMat.opacity = 0.48 * (1 - u);

            // Dramatic Twin Crimson "X" Cross Slashes in front of Ryker
            const s0 = slashPool[0];
            const s1 = slashPool[1];
            s0.mesh.visible = true;
            s1.mesh.visible = true;
            const xScale = 0.85 + u * 0.65;
            s0.mesh.position.set(0, 1.08, 0.78);
            s0.mesh.rotation.set(0, 0, Math.PI * 0.25);
            s0.mesh.scale.setScalar(xScale);
            s0.mat.opacity = Math.sin(u * Math.PI) * 0.95;

            s1.mesh.position.set(0, 1.08, 0.82);
            s1.mesh.rotation.set(0, 0, -Math.PI * 0.25);
            s1.mesh.scale.setScalar(xScale);
            s1.mat.opacity = Math.sin(u * Math.PI) * 0.95;
          } else {
            // Rapid alternating dual-dagger follow-up flurry
            const u = (cycle - 0.62) / 0.38;
            const flurry = Math.sin(u * Math.PI * 4);
            torsoYaw = flurry * 0.45;
            rArmX = -0.65 + flurry * 0.65;
            lArmX = -0.65 - flurry * 0.65;
            rArmZ = 0.25 + Math.abs(flurry) * 0.35;
            lArmZ = -0.25 - Math.abs(flurry) * 0.35;
            rightTrailMat.opacity = 0.65;
            leftTrailMat.opacity = 0.65;
            edgeGlowBoost = 1.75;
          }
        }
        windIntensity = 2.6;
        familiarWingSpeed = 12;
        familiarWingAmp = 0.6;
        familiarOffsetY = 0.74;
      } else if (mode === 'shadow_step') {
        // Habilidade 2 — Passo das Sombras: Partial smoke dissolve + blazing crit daggers
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6.5);
        bodyOpacity = 0.34 + pulse * 0.16;
        pelvisY = 0.8 + Math.sin(elapsedSec * 4.5) * 0.03;
        torsoPitch = 0.32;
        torsoYaw = -0.35 + Math.sin(elapsedSec * 2.4) * 0.12;
        rArmX = -0.82;
        rArmZ = 0.52;
        lArmX = -0.78;
        lArmZ = -0.52;
        edgeGlowBoost = 3.2 + pulse * 0.8;
        sparkSpread = 1.55;
        sparkSpinSpeed = 3.8;
        windIntensity = 2.4;

        execSigil.visible = true;
        execSigil.rotation.y = elapsedSec * 1.8;
        execSigil.scale.setScalar(0.88 + pulse * 0.12);
        execSigilMat.opacity = 0.55 + pulse * 0.25;

        afterimageGroup.visible = true;
        afterimageGroup.position.set(Math.sin(elapsedSec * 4) * 0.28, 0, -0.22);
        afterimageMat.opacity = 0.38;

        familiarWingSpeed = 9.0;
        familiarOffsetY = 0.76 + Math.sin(elapsedSec * 5) * 0.05;
        familiarFlameMat.opacity = 0.38 + pulse * 0.2;
      } else if (mode === 'blade_dance') {
        // Habilidade 3 — Dança das Lâminas: Frenetic rapid multi-slash storm around target
        const spin = elapsedSec * 9.5;
        bodyRotY = spin;
        pelvisY = 0.84 + Math.sin(elapsedSec * 14) * 0.04;
        torsoPitch = 0.38;
        rArmX = -0.55 + Math.sin(elapsedSec * 22) * 0.55;
        rArmZ = 0.92;
        lArmX = -0.55 - Math.sin(elapsedSec * 22) * 0.55;
        lArmZ = -0.92;
        rightTrailMat.opacity = 0.95;
        leftTrailMat.opacity = 0.95;
        edgeGlowBoost = 2.75;
        windIntensity = 3.8;
        sparkSpread = 1.85;
        sparkSpinSpeed = 5.4;

        // 6 blazing aerial crimson slashes flashing around the arena
        for (let i = 0; i < 6; i++) {
          const sp = slashPool[i];
          const phase = (elapsedSec * 4.4 + i * 0.37) % 1;
          const ang = (i / 6) * Math.PI * 2 + elapsedSec * 2.4;
          sp.mesh.visible = true;
          sp.mesh.position.set(
            Math.cos(ang) * 0.85,
            0.72 + (i % 3) * 0.38,
            Math.sin(ang) * 0.85
          );
          sp.mesh.rotation.set(i * 0.55, -ang + Math.PI * 0.5, i * 0.9 + elapsedSec * 5);
          sp.mesh.scale.setScalar(0.68 + phase * 0.52);
          sp.mat.opacity = Math.sin(phase * Math.PI) * 0.9;
        }

        familiarWingSpeed = 14;
        familiarWingAmp = 0.65;
        familiarOffsetX = Math.cos(elapsedSec * 5) * 0.55;
        familiarOffsetY = 0.95 + Math.sin(elapsedSec * 6) * 0.14;
        familiarOffsetZ = Math.sin(elapsedSec * 5) * 0.55;
        familiarFlameMat.opacity = 0.45;
      } else if (mode === 'ultimate') {
        // Habilidade Suprema — Execução Silenciosa:
        // Vanish into shadow -> soar high with flaming Shadow Familiar -> rain of lethal slashes -> dark-crimson impact blast
        const uCycle = (actionTimer % 2.4) / 2.4;
        execSigil.visible = true;
        execSigil.rotation.y = elapsedSec * 2.5;
        edgeGlowBoost = 3.4;
        windIntensity = 4.0;
        sparkSpread = 2.0;
        sparkSpinSpeed = 6.2;

        if (uCycle < 0.22) {
          // Phase 1: Dissolve into shadows & prepare ambush
          const t = uCycle / 0.22;
          bodyOpacity = 1 - t * 0.82;
          pelvisY = 0.72;
          torsoPitch = 0.55;
          execSigil.scale.setScalar(0.5 + t * 0.75);
          execSigilMat.opacity = 0.85 * t;
          familiarFlameMat.opacity = 0.6 * t;
          familiarOffsetY = 0.8 + t * 0.35;
        } else if (uCycle < 0.74) {
          // Phase 2: Reappear high above/behind with blazing Familiar & unleash lethal slash rain
          const t = (uCycle - 0.22) / 0.52;
          bodyOpacity = 0.85;
          bodyY = 0.46 + Math.sin(t * Math.PI) * 0.24;
          bodyZ = -0.18 + Math.sin(t * Math.PI * 2) * 0.22;
          bodyRotY = Math.sin(t * Math.PI * 4) * 0.9;
          torsoPitch = 0.44;
          rArmX = -1.2 + Math.sin(t * Math.PI * 8) * 0.75;
          lArmX = -1.2 - Math.sin(t * Math.PI * 8) * 0.75;
          rArmZ = 0.75;
          lArmZ = -0.75;
          rightTrailMat.opacity = 0.95;
          leftTrailMat.opacity = 0.95;

          execSigil.scale.setScalar(1.25);
          execSigilMat.opacity = 0.92;

          familiarOffsetX = 0.48;
          familiarOffsetY = 0.92 + Math.sin(t * Math.PI * 4) * 0.14;
          familiarOffsetZ = -0.15;
          familiarScale = 1.24;
          familiarWingSpeed = 16;
          familiarWingAmp = 0.72;
          familiarFlameMat.opacity = 0.82;
          familiarFlameAura.rotation.y = elapsedSec * 6;

          // Rain of 8 crisscross lethal slashes below & around Ryker
          for (let i = 0; i < slashPool.length; i++) {
            const sp = slashPool[i];
            const lp = (t * 3.2 + i * 0.23) % 1;
            const ang = (i / slashPool.length) * Math.PI * 2 + elapsedSec * 3;
            sp.mesh.visible = true;
            sp.mesh.position.set(
              Math.cos(ang) * 0.75,
              0.42 + (i % 4) * 0.34,
              Math.sin(ang) * 0.75
            );
            sp.mesh.rotation.set(i * 0.7, ang, (i % 2 === 0 ? 1 : -1) * Math.PI * 0.25 + lp * 2.2);
            sp.mesh.scale.setScalar(0.85 + lp * 0.65);
            sp.mat.opacity = Math.sin(lp * Math.PI) * 0.96;
          }
        } else {
          // Phase 3: Explosive shadow-crimson detonation on landing!
          const t = (uCycle - 0.74) / 0.26;
          bodyOpacity = 1.0;
          bodyY = THREE.MathUtils.lerp(0.35, 0, Math.min(1, t * 2.4));
          pelvisY = 0.74 + t * 0.08;
          torsoPitch = 0.42 - t * 0.16;
          rArmX = -0.25;
          rArmZ = 0.88;
          lArmX = -0.25;
          lArmZ = -0.88;

          execSigil.scale.setScalar(1.25 + t * 0.45);
          execSigilMat.opacity = (1 - t) * 0.95;

          execDome.visible = true;
          execDome.scale.setScalar(0.5 + t * 1.65);
          execDomeMat.opacity = (1 - t) * 0.68;

          familiarWingSpeed = 12;
          familiarWingAmp = 0.7;
          familiarFlameMat.opacity = (1 - t) * 0.75;
        }
      } else if (mode === 'victory') {
        // Victory: Ryker spins both daggers rapidly, then crosses arms in lethal guard while familiar spreads wings!
        const vc = Math.min(1, actionTimer / 1.35);
        pelvisY = 0.88;
        torsoPitch = 0.08;
        torsoYaw = 0;
        headPitch = -0.04;
        headYaw = 0;
        lHipX = -0.14;
        lKneeX = 0.16;
        rHipX = 0.14;
        rKneeX = 0.16;

        if (vc < 0.55) {
          // Rapid dagger flourish twirl
          const t = vc / 0.55;
          rArmX = -0.78;
          rArmZ = 0.52;
          lArmX = -0.78;
          lArmZ = -0.52;
          rDaggerSpin = t * Math.PI * 6;
          lDaggerSpin = -t * Math.PI * 6;
          rightTrailMat.opacity = 0.75;
          leftTrailMat.opacity = 0.75;
          edgeGlowBoost = 2.0;
        } else {
          // Crossed-arms iconic lethal assassin guard pose
          const settle = Math.min(1, (vc - 0.55) / 0.45);
          rArmX = THREE.MathUtils.lerp(-0.78, -0.88, settle);
          rArmZ = THREE.MathUtils.lerp(0.52, -0.42, settle);
          rArmY = -0.45 * settle;
          rForeX = -0.95;
          lArmX = THREE.MathUtils.lerp(-0.78, -0.82, settle);
          lArmZ = THREE.MathUtils.lerp(-0.52, 0.42, settle);
          lArmY = 0.45 * settle;
          lForeX = -0.95;
          edgeGlowBoost = 1.65 + Math.sin(elapsedSec * 4) * 0.25;
        }

        // Familiar proudly lifts slightly and spreads wings wide
        familiarOffsetX = 0.34;
        familiarOffsetY = 0.74 + Math.sin(elapsedSec * 2.8) * 0.03;
        familiarWingSpeed = 2.4;
        familiarWingAmp = 0.12;
        familiarScale = 1.12;
      } else if (mode === 'defend') {
        // Crossed-dagger assassin parry stance with shadow veil dome
        const pulse = Math.sin(elapsedSec * 5.2);
        pelvisY = 0.78 + pulse * 0.012;
        torsoPitch = 0.28;
        torsoYaw = -0.14;
        headPitch = -0.18;
        lHipX = -0.38;
        lKneeX = 0.5;
        rHipX = 0.28;
        rKneeX = 0.42;
        rArmX = -0.84;
        rArmZ = -0.36;
        rArmY = -0.42;
        rForeX = -1.04;
        lArmX = -0.78;
        lArmZ = 0.36;
        lArmY = 0.42;
        lForeX = -1.04;
        edgeGlowBoost = 2.15 + pulse * 0.25;
        defendShieldActive = true;
        familiarWingSpeed = 7.4;
        familiarWingAmp = 0.48;
      } else if (mode === 'damage') {
        const dmgT = actionTimer % 1.2;
        const recoil = Math.sin(Math.min(1, dmgT * 3.2) * Math.PI);
        isDamageFlash = dmgT < 0.14;
        pelvisY = 0.83 - recoil * 0.06;
        torsoPitch = -0.26 * recoil;
        headPitch = -0.2 * recoil;
        bodyZ = -0.22 * recoil;
        rArmX = -0.32 + recoil * 0.58;
        rArmZ = 0.42 + recoil * 0.24;
        lArmX = -0.24 + recoil * 0.52;
        lArmZ = -0.42 - recoil * 0.24;
      }

      if (mountBlend > 0.005 && rykerMountPose) {
        const mb = mountBlend;
        lHipX = THREE.MathUtils.lerp(lHipX, -0.78, mb);
        rHipX = THREE.MathUtils.lerp(rHipX, -0.78, mb);
        lKneeX = THREE.MathUtils.lerp(lKneeX, 1.15, mb);
        rKneeX = THREE.MathUtils.lerp(rKneeX, 1.15, mb);
        lHipZ = THREE.MathUtils.lerp(lHipZ, -0.52, mb);
        rHipZ = THREE.MathUtils.lerp(rHipZ, 0.52, mb);
        if (!isSwingCombat && handle.specialSpinTimer <= 0) {
          lArmX = THREE.MathUtils.lerp(lArmX, -0.76, mb);
          lArmY = THREE.MathUtils.lerp(lArmY, 0.14, mb);
          lArmZ = THREE.MathUtils.lerp(lArmZ, -0.14, mb);
          lForeX = THREE.MathUtils.lerp(lForeX, -0.54, mb);
        }
        bodyY = THREE.MathUtils.lerp(bodyY, 0, mb);
        pelvisY = THREE.MathUtils.lerp(pelvisY, 0.88, mb);
        torsoPitch = THREE.MathUtils.lerp(torsoPitch, 0.16 + rykerMountPose.leanPitch, mb);
        torsoRoll = THREE.MathUtils.lerp(torsoRoll, rykerMountPose.bankRoll * 0.45, mb);
        windIntensity = Math.max(windIntensity, rykerMountPose.isBoosting ? 3.8 : rykerMountPose.isMoving ? 2.8 : 1.6);
      }

      // Apply smooth kinematics via frame-rate-independent damping
      const jointK = 16;
      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, bodyY, jointK, safeDt);
      bodyPivot.position.z = THREE.MathUtils.damp(bodyPivot.position.z, bodyZ, jointK, safeDt);
      bodyPivot.rotation.set(0, bodyRotY, 0);
      pelvisGroup.position.y = THREE.MathUtils.damp(pelvisGroup.position.y, pelvisY, jointK, safeDt);
      torsoPivot.rotation.x = THREE.MathUtils.damp(torsoPivot.rotation.x, torsoPitch, jointK, safeDt);
      torsoPivot.rotation.y = THREE.MathUtils.damp(torsoPivot.rotation.y, torsoYaw, jointK, safeDt);
      torsoPivot.rotation.z = THREE.MathUtils.damp(torsoPivot.rotation.z, torsoRoll, jointK, safeDt);
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, headPitch, jointK, safeDt);
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, headYaw, jointK, safeDt);

      leftLegRig.hip.rotation.x = THREE.MathUtils.damp(leftLegRig.hip.rotation.x, lHipX, jointK, safeDt);
      leftLegRig.hip.rotation.z = THREE.MathUtils.damp(leftLegRig.hip.rotation.z, lHipZ, jointK, safeDt);
      leftLegRig.knee.rotation.x = THREE.MathUtils.damp(leftLegRig.knee.rotation.x, lKneeX, jointK, safeDt);
      rightLegRig.hip.rotation.x = THREE.MathUtils.damp(rightLegRig.hip.rotation.x, rHipX, jointK, safeDt);
      rightLegRig.hip.rotation.z = THREE.MathUtils.damp(rightLegRig.hip.rotation.z, rHipZ, jointK, safeDt);
      rightLegRig.knee.rotation.x = THREE.MathUtils.damp(rightLegRig.knee.rotation.x, rKneeX, jointK, safeDt);

      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, rArmX, jointK, safeDt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, rArmY, jointK, safeDt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, rArmZ, jointK, safeDt);
      rightForearm.rotation.x = THREE.MathUtils.damp(rightForearm.rotation.x, rForeX, jointK, safeDt);
      weaponPivot.rotation.x = rDaggerSpin;

      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, lArmX, jointK, safeDt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, lArmY, jointK, safeDt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, lArmZ, jointK, safeDt);
      leftForearm.rotation.x = THREE.MathUtils.damp(leftForearm.rotation.x, lForeX, jointK, safeDt);
      leftWeaponPivot.rotation.x = lDaggerSpin;

      // Apply Shadow Step transparency & Critical Blade Glow
      for (let i = 0; i < fadeableBodyMats.length; i++) {
        fadeableBodyMats[i].opacity = bodyOpacity;
      }
      daggerEdgeGlowMat.emissiveIntensity = computeBloomEmissiveIntensity(
        daggerGlowCol,
        0.85 * Math.min(1.4, edgeGlowBoost),
        0.98,
        1.35
      );
      visorGlowMat.emissiveIntensity = computeBloomEmissiveIntensity(
        visorGlowCol,
        0.88 * Math.min(1.4, edgeGlowBoost),
        0.98,
        1.35
      );

      // Scarf Tails, Mantle & 5-Strip Tattered Cloak Wind Physics
      const windWave = elapsedSec * (2.6 + windIntensity * 0.75);
      scarfTail1A.rotation.x = 0.32 + windIntensity * 0.14 + Math.sin(windWave) * 0.18;
      scarfTail1A.rotation.z = -0.26 + Math.cos(windWave * 0.85) * 0.12;
      scarfTail1B.rotation.x = 0.28 + Math.sin(windWave - 1.1) * 0.25;

      scarfTail2A.rotation.x = 0.24 + windIntensity * 0.12 + Math.sin(windWave + 1.2) * 0.16;
      scarfTail2A.rotation.z = -0.12 + Math.cos(windWave * 0.9 + 0.8) * 0.1;
      scarfTail2B.rotation.x = 0.32 + Math.sin(windWave + 0.1) * 0.24;

      mantleBack.rotation.x = 0.18 + windIntensity * 0.09 + Math.sin(windWave * 0.85) * 0.08;
      for (let i = 0; i < cloakStrips.length; i++) {
        const cs = cloakStrips[i];
        cs.upper.rotation.x = 0.22 + windIntensity * 0.12 + Math.sin(windWave + cs.phase) * 0.15;
        cs.upper.rotation.z = cs.baseSpread + Math.cos(windWave * 0.7 + cs.phase) * 0.06;
        cs.lower.rotation.x = 0.18 + Math.sin(windWave - 1.0 + cs.phase) * 0.24;
      }

      // Shadow Familiar Dragon Independent Animation
      familiarPivot.position.set(familiarOffsetX, familiarOffsetY, familiarOffsetZ);
      familiarPivot.scale.setScalar(familiarScale);
      familiarBody.position.y = Math.sin(elapsedSec * 4.2) * 0.018;
      familiarHead.rotation.y = Math.sin(elapsedSec * 1.9) * 0.24;
      familiarHead.rotation.x = Math.sin(elapsedSec * 2.6) * 0.1;

      const wingFlap =
        mode === 'victory'
          ? 0.65 + Math.sin(elapsedSec * 2.4) * 0.12
          : Math.sin(elapsedSec * familiarWingSpeed) * familiarWingAmp;
      familiarWingL.rotation.z = -0.25 - wingFlap;
      familiarWingL.rotation.y = 0.35 + wingFlap * 0.22;
      familiarWingR.rotation.z = 0.25 + wingFlap;
      familiarWingR.rotation.y = -0.35 - wingFlap * 0.22;

      fTail1.rotation.y = Math.sin(elapsedSec * 3.1) * 0.25;
      fTail2.rotation.y = Math.sin(elapsedSec * 3.1 - 0.9) * 0.32;
      fTail3.rotation.y = Math.sin(elapsedSec * 3.1 - 1.8) * 0.38;

      // Swirling Shadow Mist & Crimson Spark Particles around Ryker
      const posArr = sparkPosAttr.array as Float32Array;
      for (let i = 0; i < sparkCount; i++) {
        const idx = i * 3;
        let py = posArr[idx + 1] + sparkSpeeds[i] * safeDt * (mode === 'run' ? 1.5 : 1.0);
        if (py > 2.15) py = 0.06;
        const ang = sparkPhases[i] + elapsedSec * sparkSpinSpeed * (i % 2 === 0 ? 1 : -0.8);
        const rad = sparkRadii[i] * sparkSpread * (0.85 + Math.sin(elapsedSec * 2.4 + sparkPhases[i]) * 0.15);
        posArr[idx] = Math.cos(ang) * rad;
        posArr[idx + 1] = py;
        posArr[idx + 2] = Math.sin(ang) * rad - (mode === 'run' ? 0.32 : 0);
      }
      sparkPosAttr.needsUpdate = true;

      // Toggle dagger slash trails & familiar flame halo visibility cleanly (prevents empty/white planes at rest)
      rightTrailMesh.visible = rightTrailMat.opacity > 0.02;
      leftTrailMesh.visible = leftTrailMat.opacity > 0.02;
      familiarFlameAura.visible = familiarFlameMat.opacity > 0.02;

      const rykerFaceExpr: FacialExpressionState =
        isDamageFlash || player.hitFlashTimer > 0
          ? 'damage'
          : mode === 'ultimate' || mode === 'blade_dance'
            ? 'cast'
            : mode === 'attack' || mode === 'skill'
              ? 'attack'
              : mode === 'defend'
                ? 'defend'
                : mode === 'victory'
                  ? 'victory'
                  : mode === 'walk' || mode === 'run' || mode === 'move'
                    ? 'move'
                    : 'idle';
      faceRig.update(rykerFaceExpr, elapsedSec, safeDt, mode === 'ultimate' ? 1.0 : 0.78);

      const daggerGrip = mode === 'attack' || mode === 'skill' || mode === 'ultimate' ? 1.02 : 0.88;
      rightHandRig.setPose(daggerGrip, 1.0);
      leftHandRig.setPose(daggerGrip, 1.0);

      // Combat Shield Dome & Hit Flash
      shieldDome.visible = defendShieldActive || player.shieldTimer > 0 || player.invulnerableTimer > 0;
      if (shieldDome.visible) {
        shieldDome.rotation.y = elapsedSec * 2.8;
      }
      if (player.hitFlashTimer > 0 || isDamageFlash) {
        darkArmorMat.emissive.setHex(0xffffff);
        darkArmorMat.emissiveIntensity = 0.85;
      } else {
        darkArmorMat.emissive.setHex(0x000000);
        darkArmorMat.emissiveIntensity = 0;
      }
    },
    dispose: () => {
      skinMaps.dispose();
      hairMaps.dispose();
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
      localGeos.length = 0;
      localMats.length = 0;
      hitFlashMeshes.length = 0;
      fadeableBodyMats.length = 0;
    },
  };

  return handle;
}
