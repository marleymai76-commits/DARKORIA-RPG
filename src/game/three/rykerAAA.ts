import * as THREE from 'three';
import { PlayerEntity } from '../engine';
import { computeBloomEmissiveIntensity } from './materials';
import type { HeroShowcaseAction } from './kaelAAA';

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
    grad.addColorStop(0, '#14131c');
    grad.addColorStop(0.5, '#1e1b29');
    grad.addColorStop(1, '#0e0d15');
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
    const pg = pctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    pg.addColorStop(0, 'rgba(255, 245, 245, 1)');
    pg.addColorStop(0.32, 'rgba(244, 63, 94, 0.85)');
    pg.addColorStop(0.7, 'rgba(127, 29, 29, 0.32)');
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
    ectx.scale(scale, scale);
    const cx = 256;
    const cy = 256;

    const eg = ectx.createRadialGradient(cx, cy, 18, cx, cy, 242);
    eg.addColorStop(0, 'rgba(239, 68, 68, 0.42)');
    eg.addColorStop(0.45, 'rgba(126, 34, 206, 0.25)');
    eg.addColorStop(0.84, 'rgba(244, 63, 94, 0.52)');
    eg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ectx.fillStyle = eg;
    ectx.beginPath();
    ectx.arc(cx, cy, 242, 0, Math.PI * 2);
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

  // --- PBR Materials ---
  const darkArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262333,
      map: pbr.darkArmorColor,
      bumpMap: pbr.darkArmorBump,
      bumpScale: 0.032,
      roughnessMap: pbr.darkArmorRoughness,
      roughness: 0.36,
      metalness: 0.82,
      transparent: true,
      opacity: 1,
    })
  );

  const obsidianLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14121d,
      roughness: 0.78,
      metalness: 0.14,
      transparent: true,
      opacity: 1,
    })
  );

  const crimsonMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      bumpMap: pbr.darkArmorBump,
      bumpScale: 0.02,
      roughness: 0.24,
      metalness: 0.9,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 1,
    })
  );

  const crimsonClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc81e32,
      map: pbr.crimsonClothColor,
      roughness: 0.84,
      metalness: 0.06,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
    })
  );

  const tatteredCloakMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241221,
      map: pbr.crimsonClothColor,
      roughness: 0.88,
      metalness: 0.08,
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

  const hoodVoidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x09070f,
      roughness: 0.95,
      metalness: 0.05,
      transparent: true,
      opacity: 1,
    })
  );

  const visorGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd1d9,
      emissive: 0xff1e42,
      emissiveIntensity: computeBloomEmissiveIntensity(2.4),
      roughness: 0.15,
      metalness: 0.2,
    })
  );

  const daggerSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22202d,
      bumpMap: pbr.darkArmorBump,
      bumpScale: 0.02,
      roughness: 0.2,
      metalness: 0.95,
    })
  );

  const daggerEdgeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe4e6,
      emissive: 0xef4444,
      emissiveIntensity: computeBloomEmissiveIntensity(2.35),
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

  const familiarEyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff1f2,
      emissive: 0xff2244,
      emissiveIntensity: computeBloomEmissiveIntensity(2.8),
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
    hoodVoidMat,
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
  shadow.position.y = 0.015;
  shadow.scale.set(1.22, 1, 1.22);
  root.add(shadow);

  // Combat ground aura ring (hidden in Lobby, shown in Combat)
  const auraRingGeo = trackGeo(new THREE.RingGeometry(0.54, 0.72, 32));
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
  const shieldGeo = trackGeo(new THREE.SphereGeometry(0.96, 18, 14));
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

  const pelvisGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.155, 0.16, 12));
  pelvisGroup.add(makeMesh(pelvisGeo, obsidianLeatherMat, 0, 0, 0));

  // Utility Belt + Crimson Buckle + Throwing Knife Pouches
  const beltGeo = trackGeo(new THREE.TorusGeometry(0.188, 0.032, 8, 20));
  beltGeo.rotateX(Math.PI / 2);
  pelvisGroup.add(makeMesh(beltGeo, obsidianLeatherMat, 0, 0.05, 0));

  const buckleGeo = trackGeo(new THREE.OctahedronGeometry(0.052, 0));
  const buckle = makeMesh(buckleGeo, crimsonMetalMat, 0, 0.05, 0.19);
  buckle.scale.set(1.15, 0.85, 0.45);
  pelvisGroup.add(buckle);

  const pouchGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.085, 0.052));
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

  // Athletic Tapered Assassin Cuirass (LatheGeometry — slim waist, defined broad chest)
  const chestProfile = [
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.168, 0.12),
    new THREE.Vector2(0.228, 0.34),
    new THREE.Vector2(0.242, 0.46),
    new THREE.Vector2(0.165, 0.56),
    new THREE.Vector2(0.105, 0.6),
  ];
  const cuirassGeo = trackGeo(new THREE.LatheGeometry(chestProfile, 16));
  const cuirass = makeMesh(cuirassGeo, darkArmorMat, 0, 0, 0);
  cuirass.scale.set(1.04, 1, 0.78);
  torsoPivot.add(cuirass);

  // Sculpted V-Shaped Crimson Armor Ribbing & Stealth Harness on Chest
  const chestVGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.34, 0.04));
  const chestVL = makeMesh(chestVGeo, crimsonMetalMat, -0.088, 0.34, 0.168);
  chestVL.rotation.set(-0.08, 0.18, 0.34);
  torsoPivot.add(chestVL);
  const chestVR = makeMesh(chestVGeo, crimsonMetalMat, 0.088, 0.34, 0.168);
  chestVR.rotation.set(-0.08, -0.18, -0.34);
  torsoPivot.add(chestVR);

  // Glowing Crimson Core Slit on Sternum
  const coreSlitGeo = trackGeo(new THREE.OctahedronGeometry(0.042, 0));
  const coreSlit = makeMesh(coreSlitGeo, visorGlowMat, 0, 0.35, 0.185);
  coreSlit.scale.set(0.52, 1.85, 0.36);
  torsoPivot.add(coreSlit);

  // Segmented Stealth Ab Plates
  const abPlateGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.055, 0.05));
  for (let i = 0; i < 3; i++) {
    const ab = makeMesh(abPlateGeo, darkArmorMat, 0, 0.09 + i * 0.068, 0.14 + i * 0.012);
    ab.scale.x = 0.82 + i * 0.1;
    torsoPivot.add(ab);
  }

  // Spine Armor Plates on Back
  const spinePlateGeo = trackGeo(new THREE.ConeGeometry(0.045, 0.11, 4));
  for (let i = 0; i < 4; i++) {
    const sp = makeMesh(spinePlateGeo, crimsonMetalMat, 0, 0.16 + i * 0.11, -0.175);
    sp.rotation.x = -Math.PI * 0.65;
    torsoPivot.add(sp);
  }

  // --- Layered Angular Spined Pauldrons ---
  const pauldronShellGeo = trackGeo(new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56));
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

  // --- Voluminous Crimson Scarf + Dual Articulated Flowing Tails ---
  const scarfCollarGeo = trackGeo(new THREE.TorusGeometry(0.165, 0.068, 10, 20));
  scarfCollarGeo.rotateX(Math.PI / 2);
  const scarfCollar = makeMesh(scarfCollarGeo, crimsonClothMat, 0, 0.56, 0.01);
  scarfCollar.scale.set(1.08, 1.0, 1.12);
  torsoPivot.add(scarfCollar);

  const scarfUpperFoldGeo = trackGeo(new THREE.TorusGeometry(0.148, 0.046, 8, 18));
  scarfUpperFoldGeo.rotateX(Math.PI / 2);
  const scarfUpperFold = makeMesh(scarfUpperFoldGeo, crimsonClothMat, 0, 0.615, 0.025);
  scarfUpperFold.rotation.z = 0.12;
  torsoPivot.add(scarfUpperFold);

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

  // --- Tattered Rear Shadow Cloak (5 Articulated Independent Strips) ---
  const cape = new THREE.Group();
  cape.position.set(0, 0.52, -0.16);
  torsoPivot.add(cape);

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

  // --- Pointed Hooded Assassin Helm + Narrow Luminous Crimson Visor ---
  const head = new THREE.Group();
  head.position.set(0, 0.65, 0.02);
  torsoPivot.add(head);

  // Dark inner void head
  const innerHeadGeo = trackGeo(new THREE.SphereGeometry(0.145, 14, 12));
  head.add(makeMesh(innerHeadGeo, hoodVoidMat, 0, 0.11, -0.01));

  // Stealth Metallic Lower Faceplate Mask
  const maskGeo = trackGeo(new THREE.CylinderGeometry(0.125, 0.092, 0.14, 8));
  const mask = makeMesh(maskGeo, darkArmorMat, 0, 0.05, 0.035);
  mask.scale.set(1.0, 1.0, 0.92);
  head.add(mask);

  // Crimson Cheek Guards on Mask
  const cheekGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.09, 0.08));
  const cheekL = makeMesh(cheekGeo, crimsonMetalMat, -0.105, 0.055, 0.055);
  cheekL.rotation.y = 0.45;
  head.add(cheekL);
  const cheekR = makeMesh(cheekGeo, crimsonMetalMat, 0.105, 0.055, 0.055);
  cheekR.rotation.y = -0.45;
  head.add(cheekR);

  // Narrow Razor-Sharp Luminous Crimson Visor Eyes
  const visorSlitGeo = trackGeo(new THREE.BoxGeometry(0.072, 0.018, 0.026));
  const visorL = makeMesh(visorSlitGeo, visorGlowMat, -0.048, 0.115, 0.132);
  visorL.rotation.set(0, 0.24, -0.2);
  head.add(visorL);
  const visorR = makeMesh(visorSlitGeo, visorGlowMat, 0.048, 0.115, 0.132);
  visorR.rotation.set(0, -0.24, 0.2);
  head.add(visorR);

  // Sculpted Pointed Assassin Hood Shell
  const hoodProfile = [
    new THREE.Vector2(0.185, 0.0),
    new THREE.Vector2(0.205, 0.12),
    new THREE.Vector2(0.19, 0.23),
    new THREE.Vector2(0.125, 0.31),
    new THREE.Vector2(0.02, 0.36),
  ];
  const hoodGeo = trackGeo(new THREE.LatheGeometry(hoodProfile, 14, Math.PI * 0.24, Math.PI * 1.52));
  const hoodMesh = makeMesh(hoodGeo, darkArmorMat, 0, -0.02, -0.01);
  hoodMesh.rotation.y = Math.PI;
  hoodMesh.scale.set(1.04, 1.02, 1.15);
  head.add(hoodMesh);

  // Iconic Assassin Pointed Forehead Beak & Swept Rear Hood Tip
  const hoodBeakGeo = trackGeo(new THREE.ConeGeometry(0.09, 0.2, 4));
  const hoodBeak = makeMesh(hoodBeakGeo, darkArmorMat, 0, 0.235, 0.11);
  hoodBeak.rotation.x = Math.PI * 0.56;
  hoodBeak.scale.set(1.05, 1, 0.45);
  head.add(hoodBeak);

  const hoodBeakTrim = makeMesh(hoodBeakGeo, crimsonMetalMat, 0, 0.23, 0.125);
  hoodBeakTrim.rotation.x = Math.PI * 0.56;
  hoodBeakTrim.scale.set(0.62, 0.9, 0.26);
  head.add(hoodBeakTrim);

  const hoodTailGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.32, 6));
  const hoodTail = makeMesh(hoodTailGeo, tatteredCloakMat, 0, 0.22, -0.22);
  hoodTail.rotation.x = -Math.PI * 0.62;
  head.add(hoodTail);

  // --- Arms, Bandaged Forearms, Gauntlets & Twin Crimson Daggers ---
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.24, 6, 10));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.062, 0.25, 6, 10));
  const bracerGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.058, 0.19, 8));
  const handGeo = trackGeo(new THREE.BoxGeometry(0.076, 0.088, 0.088));

  const daggerBladeCoreGeo = trackGeo(createCurvedDaggerBladeGeo(false));
  const daggerBladeEdgeGeo = trackGeo(createCurvedDaggerBladeGeo(true));
  const hiltGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 0.16, 8));
  const guardGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.032, 0.042));
  const guardTalonGeo = trackGeo(new THREE.ConeGeometry(0.018, 0.085, 5));
  const pommelGeo = trackGeo(new THREE.OctahedronGeometry(0.028, 0));

  // Curved luminous red slash ribbon per dagger (visible during attacks/skills)
  const daggerTrailGeo = trackGeo(new THREE.PlaneGeometry(0.92, 0.92));
  const rightTrailMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.slashArcTexture,
      color: 0xff2a4b,
      transparent: true,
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
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const buildLegendaryDagger = (reverseGrip: boolean, trailMat: THREE.MeshBasicMaterial): THREE.Group => {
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

    // Slash Arc Trail anchored on blade plane
    const trail = new THREE.Mesh(daggerTrailGeo, trailMat);
    trail.position.set(0.05, 0.38, 0);
    trail.rotation.y = Math.PI * 0.5;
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

    return dg;
  };

  // Right Arm (Forward Grip Dagger)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 0.47, 0.02);
  torsoPivot.add(rightArm);
  rightArm.add(makeMesh(upperArmGeo, obsidianLeatherMat, 0, -0.14, 0));

  const rightForearm = new THREE.Group();
  rightForearm.position.set(0, -0.28, 0);
  rightArm.add(rightForearm);
  rightForearm.add(makeMesh(forearmGeo, bandageMat, 0, -0.14, 0));
  rightForearm.add(makeMesh(bracerGeo, darkArmorMat, 0, -0.17, 0));
  const rBracerTrim = makeMesh(new THREE.BoxGeometry(0.02, 0.17, 0.076), crimsonMetalMat, 0.068, -0.17, 0);
  localGeos.push(rBracerTrim.geometry);
  rightForearm.add(rBracerTrim);
  rightForearm.add(makeMesh(handGeo, darkArmorMat, 0, -0.3, 0));

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.32, 0.03);
  rightForearm.add(weaponPivot);
  const rightDagger = buildLegendaryDagger(false, rightTrailMat);
  weaponPivot.add(rightDagger);

  // Left Arm (Reverse Grip Dagger)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.28, 0.47, 0.02);
  torsoPivot.add(leftArm);
  leftArm.add(makeMesh(upperArmGeo, obsidianLeatherMat, 0, -0.14, 0));

  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.28, 0);
  leftArm.add(leftForearm);
  leftForearm.add(makeMesh(forearmGeo, bandageMat, 0, -0.14, 0));
  leftForearm.add(makeMesh(bracerGeo, darkArmorMat, 0, -0.17, 0));
  const lBracerTrim = makeMesh(rBracerTrim.geometry, crimsonMetalMat, -0.068, -0.17, 0);
  leftForearm.add(lBracerTrim);
  leftForearm.add(makeMesh(handGeo, darkArmorMat, 0, -0.3, 0));

  const leftWeaponPivot = new THREE.Group();
  leftWeaponPivot.position.set(0, -0.32, 0.02);
  leftForearm.add(leftWeaponPivot);
  const leftDagger = buildLegendaryDagger(true, leftTrailMat);
  leftWeaponPivot.add(leftDagger);

  // --- Agile Athletic Legs, Bandages, Knee Guards & Assassin Boots ---
  const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.084, 0.28, 6, 10));
  const shinGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.28, 6, 10));
  const kneeGuardGeo = trackGeo(new THREE.ConeGeometry(0.066, 0.14, 4));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.115, 0.11, 0.24));
  const bootToeGeo = trackGeo(new THREE.ConeGeometry(0.056, 0.12, 4));

  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, -0.04, 0);
    pelvisGroup.add(hip);
    hip.add(makeMesh(thighGeo, obsidianLeatherMat, 0, -0.19, 0));

    // Thigh leather strap with crimson buckle
    const strap = makeMesh(trackGeo(new THREE.TorusGeometry(0.088, 0.015, 6, 14)), crimsonMetalMat, 0, -0.16, 0);
    strap.rotation.x = Math.PI / 2;
    hip.add(strap);

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);

    const kGuard = makeMesh(kneeGuardGeo, darkArmorMat, 0, 0.01, 0.085);
    kGuard.rotation.x = Math.PI * 0.15;
    knee.add(kGuard);

    knee.add(makeMesh(shinGeo, bandageMat, 0, -0.2, 0));
    const greave = makeMesh(trackGeo(new THREE.BoxGeometry(0.085, 0.26, 0.048)), darkArmorMat, 0, -0.22, 0.068);
    knee.add(greave);
    const greaveTrim = makeMesh(trackGeo(new THREE.BoxGeometry(0.024, 0.24, 0.054)), crimsonMetalMat, 0, -0.22, 0.072);
    knee.add(greaveTrim);

    // Silent Assassin Boot
    knee.add(makeMesh(bootGeo, darkArmorMat, 0, -0.41, 0.045));
    const toe = makeMesh(bootToeGeo, crimsonMetalMat, 0, -0.42, 0.19);
    toe.rotation.x = Math.PI * 0.5;
    knee.add(toe);

    return { hip, knee };
  };

  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;

  // --- SHADOW FAMILIAR DRAGON (Perched on Ryker's Right Shoulder / Upper Back) ---
  const familiarPivot = new THREE.Group();
  familiarPivot.position.set(0.32, 0.64, -0.07);
  torsoPivot.add(familiarPivot);

  const familiarBody = new THREE.Group();
  familiarPivot.add(familiarBody);

  // Lithe Dragon Torso & Chest
  const fTorsoGeo = trackGeo(new THREE.CapsuleGeometry(0.058, 0.18, 6, 10));
  const fTorso = makeMesh(fTorsoGeo, familiarScaleMat, 0, 0.05, 0);
  fTorso.rotation.x = 0.42;
  familiarBody.add(fTorso);

  // Curved Sinuous Neck & Horned Head
  const fNeckGeo = trackGeo(new THREE.CapsuleGeometry(0.036, 0.11, 5, 8));
  const fNeck = makeMesh(fNeckGeo, familiarScaleMat, 0, 0.16, 0.065);
  fNeck.rotation.x = 0.28;
  familiarBody.add(fNeck);

  const familiarHead = new THREE.Group();
  familiarHead.position.set(0, 0.23, 0.11);
  familiarBody.add(familiarHead);

  const fSkullGeo = trackGeo(new THREE.ConeGeometry(0.052, 0.15, 6));
  const fSkull = makeMesh(fSkullGeo, familiarScaleMat, 0, 0, 0.04);
  fSkull.rotation.x = Math.PI * 0.52;
  familiarHead.add(fSkull);

  const fJawGeo = trackGeo(new THREE.ConeGeometry(0.034, 0.11, 5));
  const fJaw = makeMesh(fJawGeo, familiarScaleMat, 0, -0.025, 0.03);
  fJaw.rotation.x = Math.PI * 0.58;
  familiarHead.add(fJaw);

  // Swept Crimson-Tipped Horns
  const fHornGeo = trackGeo(new THREE.ConeGeometry(0.014, 0.12, 5));
  const fHornL = makeMesh(fHornGeo, crimsonMetalMat, -0.032, 0.038, -0.035);
  fHornL.rotation.set(-0.78, 0, 0.34);
  familiarHead.add(fHornL);
  const fHornR = makeMesh(fHornGeo, crimsonMetalMat, 0.032, 0.038, -0.035);
  fHornR.rotation.set(-0.78, 0, -0.34);
  familiarHead.add(fHornR);

  // Glowing Crimson Familiar Eyes
  const fEyeGeo = trackGeo(new THREE.SphereGeometry(0.013, 8, 6));
  familiarHead.add(makeMesh(fEyeGeo, familiarEyeMat, -0.026, 0.012, 0.055));
  familiarHead.add(makeMesh(fEyeGeo, familiarEyeMat, 0.026, 0.012, 0.055));

  // 3-Segment Curling Tail with Spade Tip
  const fTailSegGeo = trackGeo(new THREE.CapsuleGeometry(0.022, 0.12, 4, 6));
  const fTail1 = new THREE.Group();
  fTail1.position.set(0, -0.04, -0.09);
  fTail1.add(makeMesh(fTailSegGeo, familiarScaleMat, 0, -0.05, -0.04));
  familiarBody.add(fTail1);

  const fTail2 = new THREE.Group();
  fTail2.position.set(0, -0.11, -0.08);
  fTail2.add(makeMesh(fTailSegGeo, familiarScaleMat, 0, -0.05, -0.04));
  fTail2.scale.setScalar(0.8);
  fTail1.add(fTail2);

  const fTail3 = new THREE.Group();
  fTail3.position.set(0, -0.11, -0.07);
  const fSpadeGeo = trackGeo(new THREE.ConeGeometry(0.034, 0.09, 4));
  const fSpade = makeMesh(fSpadeGeo, crimsonMetalMat, 0, -0.04, -0.04);
  fSpade.rotation.x = -Math.PI * 0.65;
  fTail3.add(fSpade);
  fTail2.add(fTail3);

  // Articulated Translucent Crimson Wings
  const wingMembraneGeo = trackGeo(createFamiliarWingMembraneGeo());
  const wingArmGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.014, 0.34, 6));

  const buildFamiliarWing = (side: -1 | 1): THREE.Group => {
    const wg = new THREE.Group();
    wg.position.set(side * 0.045, 0.11, -0.02);

    const bone = makeMesh(wingArmGeo, familiarScaleMat, side * 0.14, 0.075, 0);
    bone.rotation.z = side * -1.1;
    wg.add(bone);

    const mem = new THREE.Mesh(wingMembraneGeo, familiarMembraneMat);
    if (side === -1) {
      mem.scale.x = -1;
    }
    wg.add(mem);

    return wg;
  };

  const familiarWingL = buildFamiliarWing(-1);
  const familiarWingR = buildFamiliarWing(1);
  familiarBody.add(familiarWingL);
  familiarBody.add(familiarWingR);

  // Crimson Flame Aura around Shadow Familiar (blazes brightly during Silent Execution)
  const familiarFlameGeo = trackGeo(new THREE.SphereGeometry(0.22, 12, 10));
  const familiarFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff2244,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    })
  );
  const familiarFlameAura = new THREE.Mesh(familiarFlameGeo, familiarFlameMat);
  familiarFlameAura.position.set(0, 0.1, 0);
  familiarBody.add(familiarFlameAura);

  // --- ABILITY VFX SYSTEMS (World/Root Space) ---

  // 1. Shadow Afterimage Ghost Silhouette (for Corte Carmesim dash)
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
  const ghostTorso = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.19, 0.56, 6, 10)), afterimageMat);
  ghostTorso.position.y = 1.15;
  afterimageGroup.add(ghostTorso);
  const ghostHead = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.15, 0.34, 8)), afterimageMat);
  ghostHead.position.y = 1.66;
  afterimageGroup.add(ghostHead);
  afterimageGroup.visible = false;
  root.add(afterimageGroup);

  // 2. Crimson "X" Cross-Slash + Multi-Slash Aerial Storm Pool (8 Reusable Slash Meshes)
  const slashPoolGeo = trackGeo(new THREE.PlaneGeometry(1.55, 1.55));
  const slashPool: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  for (let i = 0; i < 8; i++) {
    const sMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: pbr.slashArcTexture,
        color: i % 2 === 0 ? 0xff2a4b : 0xf43f5e,
        transparent: true,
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
  const execSigilGeo = trackGeo(new THREE.PlaneGeometry(3.35, 3.35));
  execSigilGeo.rotateX(-Math.PI / 2);
  const execSigilMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.execSigilTexture,
      color: 0xff2e55,
      transparent: true,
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

  const execDomeGeo = trackGeo(new THREE.SphereGeometry(1.15, 18, 12));
  const execDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const execDome = new THREE.Mesh(execDomeGeo, execDomeMat);
  execDome.position.y = 0.9;
  execDome.visible = false;
  root.add(execDome);

  // 4. Permanent Swirling Shadow Mist & Crimson Sparks Particle System
  const sparkCount = isMobileEco ? 30 : 54;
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
    sparkRadii[i] = 0.3 + randP() * 0.56;
    sparkSpeeds[i] = 0.55 + randP() * 0.95;
    sparkPositions[i * 3 + 1] = randP() * 1.9;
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
      size: 0.135,
      map: pbr.sparkSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  root.add(sparkPoints);

  // --- Animation State Machine ---
  let showcaseAction: HeroShowcaseAction = 'idle';
  let actionTimer = 0;

  const setShowcaseAction = (action: HeroShowcaseAction) => {
    showcaseAction = action;
    actionTimer = 0;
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
    cape,
    shieldDome,
    auraRing,
    hitFlashMeshes,
    specialSpinTimer: 0,
    lastSpecialCooldown: 0,
    deathProgress: 0,
    setShowcaseAction,
    update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
      actionTimer += dt;

      // Detect combat special activation
      if (player.specialCooldown > handle.lastSpecialCooldown + 1.0) {
        handle.specialSpinTimer = 1.25;
      }
      handle.lastSpecialCooldown = player.specialCooldown;
      if (handle.specialSpinTimer > 0) {
        handle.specialSpinTimer = Math.max(0, handle.specialSpinTimer - dt);
      }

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
      let headPitch = -0.16;
      let headYaw = 0.16;

      let lHipX = -0.34;
      let lKneeX = 0.44;
      let rHipX = 0.24;
      let rKneeX = 0.36;

      let rArmX = -0.52;
      let rArmZ = 0.28;
      let rArmY = 0.15;
      let rForeX = -0.72;
      let rDaggerSpin = 0;

      let lArmX = -0.28;
      let lArmZ = -0.34;
      let lArmY = -0.22;
      let lForeX = -0.88;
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
        // Low stealth assassin guard: rapid poised breathing, slight crouch bounce
        pelvisY = 0.83 + breath * 0.014;
        torsoPitch = 0.22 + breath * 0.025;
        torsoYaw = -0.2 + Math.sin(elapsedSec * 1.4) * 0.05;
        rArmX = -0.48 + breath * 0.04;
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
      } else if (mode === 'damage') {
        const recoil = Math.sin(Math.min(1, actionTimer * 4) * Math.PI);
        torsoPitch = -0.22 * recoil;
        bodyZ = -0.18 * recoil;
      }

      // Apply smooth kinematics
      bodyPivot.position.set(0, bodyY, bodyZ);
      bodyPivot.rotation.y = bodyRotY;
      pelvisGroup.position.y = pelvisY;
      torsoPivot.rotation.set(torsoPitch, torsoYaw, 0);
      head.rotation.set(headPitch, headYaw, 0);

      leftLegRig.hip.rotation.x = lHipX;
      leftLegRig.knee.rotation.x = lKneeX;
      rightLegRig.hip.rotation.x = rHipX;
      rightLegRig.knee.rotation.x = rKneeX;

      rightArm.rotation.set(rArmX, rArmY, rArmZ);
      rightForearm.rotation.x = rForeX;
      weaponPivot.rotation.x = rDaggerSpin;

      leftArm.rotation.set(lArmX, lArmY, lArmZ);
      leftForearm.rotation.x = lForeX;
      leftWeaponPivot.rotation.x = lDaggerSpin;

      // Apply Shadow Step transparency & Critical Blade Glow
      for (let i = 0; i < fadeableBodyMats.length; i++) {
        fadeableBodyMats[i].opacity = bodyOpacity;
      }
      daggerEdgeGlowMat.emissiveIntensity = computeBloomEmissiveIntensity(2.2 * edgeGlowBoost);
      visorGlowMat.emissiveIntensity = computeBloomEmissiveIntensity(2.3 * Math.min(2.2, edgeGlowBoost));

      // Scarf Tails & 5-Strip Tattered Cloak Wind Physics
      const windWave = elapsedSec * (2.6 + windIntensity * 0.75);
      scarfTail1A.rotation.x = 0.32 + windIntensity * 0.14 + Math.sin(windWave) * 0.18;
      scarfTail1A.rotation.z = -0.26 + Math.cos(windWave * 0.85) * 0.12;
      scarfTail1B.rotation.x = 0.28 + Math.sin(windWave - 1.1) * 0.25;

      scarfTail2A.rotation.x = 0.24 + windIntensity * 0.12 + Math.sin(windWave + 1.2) * 0.16;
      scarfTail2A.rotation.z = -0.12 + Math.cos(windWave * 0.9 + 0.8) * 0.1;
      scarfTail2B.rotation.x = 0.32 + Math.sin(windWave + 0.1) * 0.24;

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
        let py = posArr[idx + 1] + sparkSpeeds[i] * dt * (mode === 'run' ? 1.5 : 1.0);
        if (py > 2.15) py = 0.06;
        const ang = sparkPhases[i] + elapsedSec * sparkSpinSpeed * (i % 2 === 0 ? 1 : -0.8);
        const rad = sparkRadii[i] * sparkSpread * (0.85 + Math.sin(elapsedSec * 2.4 + sparkPhases[i]) * 0.15);
        posArr[idx] = Math.cos(ang) * rad;
        posArr[idx + 1] = py;
        posArr[idx + 2] = Math.sin(ang) * rad - (mode === 'run' ? 0.32 : 0);
      }
      sparkPosAttr.needsUpdate = true;

      // Combat Shield Dome & Hit Flash
      shieldDome.visible = player.shieldTimer > 0 || player.invulnerableTimer > 0;
      if (shieldDome.visible) {
        shieldDome.rotation.y = elapsedSec * 2.8;
      }
      if (player.hitFlashTimer > 0) {
        darkArmorMat.emissive.setHex(0xffffff);
        darkArmorMat.emissiveIntensity = 0.85;
      } else {
        darkArmorMat.emissive.setHex(0x000000);
        darkArmorMat.emissiveIntensity = 0;
      }
    },
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };

  return handle;
}
