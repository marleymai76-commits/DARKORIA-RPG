import * as THREE from 'three';
import { PlayerEntity } from '../engine';
import { HeroShowcaseAction } from './kaelAAA';
import { computeBloomEmissiveIntensity } from './materials';

export interface MorvanPbrTextures {
  obsidianArmorColor: THREE.CanvasTexture;
  obsidianArmorBump: THREE.CanvasTexture;
  obsidianArmorRoughness: THREE.CanvasTexture;
  violetMetalBump: THREE.CanvasTexture;
  sorcererRobeColor: THREE.CanvasTexture;
  sorcererRobeRunes: THREE.CanvasTexture;
  voidSparkSprite: THREE.CanvasTexture;
  apocalypseSealTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export interface MorvanAAAHeroHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponPivot: THREE.Group;
  cape: THREE.Group;
  orbMesh: THREE.Group;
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

function makeSeededRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createMorvanPbrTextures(
  anisotropy: number,
  isMobileEco: boolean
): MorvanPbrTextures {
  const res = isMobileEco ? 256 : 512;
  const maxAniso = Math.min(isMobileEco ? 2 : 8, Math.max(1, anisotropy));

  // 1. Obsidian Arcane Armor PBR Color + Subtle Violet Veins & AO
  const armorCanvas = document.createElement('canvas');
  armorCanvas.width = res;
  armorCanvas.height = res;
  const aCtx = armorCanvas.getContext('2d')!;
  const rand = makeSeededRand(66191);

  const aGrad = aCtx.createLinearGradient(0, 0, 0, res);
  aGrad.addColorStop(0, '#1e1433');
  aGrad.addColorStop(0.5, '#120b20');
  aGrad.addColorStop(1, '#080510');
  aCtx.fillStyle = aGrad;
  aCtx.fillRect(0, 0, res, res);

  // Subtle metallic obsidian brushing
  for (let i = 0; i < 340; i++) {
    const y = rand() * res;
    const alpha = 0.03 + rand() * 0.045;
    aCtx.strokeStyle =
      rand() > 0.5
        ? `rgba(168, 85, 247, ${alpha})`
        : `rgba(5, 3, 12, ${alpha * 1.4})`;
    aCtx.lineWidth = 1;
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(res, y + (rand() - 0.5) * 4);
    aCtx.stroke();
  }

  // Engraved violet geometric arcane lines
  aCtx.strokeStyle = 'rgba(192, 132, 252, 0.28)';
  aCtx.lineWidth = Math.max(1.2, res / 220);
  for (let i = 0; i < 6; i++) {
    const y = ((i + 0.5) / 6) * res;
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    for (let x = 0; x <= res; x += res / 8) {
      aCtx.lineTo(x, y + (x % (res / 4) === 0 ? -res * 0.025 : res * 0.025));
    }
    aCtx.stroke();
  }

  // Ambient occlusion border depth
  const aoGrad = aCtx.createRadialGradient(
    res * 0.5,
    res * 0.5,
    res * 0.16,
    res * 0.5,
    res * 0.5,
    res * 0.74
  );
  aoGrad.addColorStop(0, 'rgba(0,0,0,0)');
  aoGrad.addColorStop(1, 'rgba(3,1,8,0.42)');
  aCtx.fillStyle = aoGrad;
  aCtx.fillRect(0, 0, res, res);

  const obsidianArmorColor = new THREE.CanvasTexture(armorCanvas);
  obsidianArmorColor.colorSpace = THREE.SRGBColorSpace;
  obsidianArmorColor.wrapS = THREE.RepeatWrapping;
  obsidianArmorColor.wrapT = THREE.RepeatWrapping;
  obsidianArmorColor.anisotropy = maxAniso;

  // 2. Obsidian Armor Bump & Roughness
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
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, res, res);

  bCtx.strokeStyle = '#c8c8c8';
  bCtx.lineWidth = Math.max(1.4, res / 200);
  rCtx.strokeStyle = '#222222';
  rCtx.lineWidth = Math.max(1.4, res / 200);
  for (let i = 0; i < 6; i++) {
    const y = ((i + 0.5) / 6) * res;
    bCtx.beginPath();
    rCtx.beginPath();
    bCtx.moveTo(0, y);
    rCtx.moveTo(0, y);
    for (let x = 0; x <= res; x += res / 8) {
      const yy = y + (x % (res / 4) === 0 ? -res * 0.025 : res * 0.025);
      bCtx.lineTo(x, yy);
      rCtx.lineTo(x, yy);
    }
    bCtx.stroke();
    rCtx.stroke();
  }

  const obsidianArmorBump = new THREE.CanvasTexture(bumpCanvas);
  obsidianArmorBump.wrapS = THREE.RepeatWrapping;
  obsidianArmorBump.wrapT = THREE.RepeatWrapping;
  obsidianArmorBump.anisotropy = maxAniso;

  const obsidianArmorRoughness = new THREE.CanvasTexture(roughCanvas);
  obsidianArmorRoughness.wrapS = THREE.RepeatWrapping;
  obsidianArmorRoughness.wrapT = THREE.RepeatWrapping;
  obsidianArmorRoughness.anisotropy = maxAniso;

  // 3. Violet Metallic Engraving Bump
  const vmCanvas = document.createElement('canvas');
  vmCanvas.width = 256;
  vmCanvas.height = 256;
  const vmCtx = vmCanvas.getContext('2d')!;
  vmCtx.fillStyle = '#808080';
  vmCtx.fillRect(0, 0, 256, 256);
  vmCtx.strokeStyle = '#e0e0e0';
  vmCtx.lineWidth = 3;
  for (let y = 16; y < 256; y += 32) {
    vmCtx.beginPath();
    vmCtx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) {
      vmCtx.lineTo(x, y + Math.sin((x / 32) * Math.PI) * 6);
    }
    vmCtx.stroke();
  }
  const violetMetalBump = new THREE.CanvasTexture(vmCanvas);
  violetMetalBump.wrapS = THREE.RepeatWrapping;
  violetMetalBump.wrapT = THREE.RepeatWrapping;

  // 4. Dark-Purple Sorcerer Robe & Black Border Color + Emissive Arcane Runes
  const robeCanvas = document.createElement('canvas');
  robeCanvas.width = 256;
  robeCanvas.height = 512;
  const rbCtx = robeCanvas.getContext('2d')!;
  const rbGrad = rbCtx.createLinearGradient(0, 0, 0, 512);
  rbGrad.addColorStop(0, '#36135c');
  rbGrad.addColorStop(0.5, '#240b42');
  rbGrad.addColorStop(1, '#0e051c');
  rbCtx.fillStyle = rbGrad;
  rbCtx.fillRect(0, 0, 256, 512);

  // Obsidian black outer panel frame
  rbCtx.strokeStyle = '#090612';
  rbCtx.lineWidth = 22;
  rbCtx.strokeRect(11, 11, 234, 490);
  // Metallic violet trim piping
  rbCtx.strokeStyle = '#a855f7';
  rbCtx.lineWidth = 4;
  rbCtx.strokeRect(24, 24, 208, 464);

  const robeRuneCanvas = document.createElement('canvas');
  robeRuneCanvas.width = 256;
  robeRuneCanvas.height = 512;
  const rrCtx = robeRuneCanvas.getContext('2d')!;
  rrCtx.fillStyle = '#000000';
  rrCtx.fillRect(0, 0, 256, 512);

  // Draw glowing violet runes along both robe color and emissive map
  const drawRunes = (ctx: CanvasRenderingContext2D, stroke: string, blur: number) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.shadowColor = '#c084fc';
    ctx.shadowBlur = blur;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    const ys = [92, 186, 280, 374, 452];
    ys.forEach((ry, idx) => {
      ctx.save();
      ctx.translate(128, ry);
      ctx.beginPath();
      if (idx % 3 === 0) {
        // Arcane Eye of the Oracle
        ctx.moveTo(-28, 0);
        ctx.quadraticCurveTo(0, -22, 28, 0);
        ctx.quadraticCurveTo(0, 22, -28, 0);
        ctx.moveTo(0, -10);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-7, 0);
        ctx.closePath();
      } else if (idx % 3 === 1) {
        // Void hourglass rune
        ctx.moveTo(-20, -22);
        ctx.lineTo(20, -22);
        ctx.lineTo(-20, 22);
        ctx.lineTo(20, 22);
        ctx.closePath();
      } else {
        // Descending shadow sigil
        ctx.moveTo(0, -24);
        ctx.lineTo(20, 0);
        ctx.lineTo(0, 24);
        ctx.lineTo(-20, 0);
        ctx.closePath();
        ctx.moveTo(0, -30);
        ctx.lineTo(0, 30);
      }
      ctx.stroke();
      ctx.restore();
    });
    // Side glowing filigree stripes
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(36, 40);
    ctx.lineTo(36, 472);
    ctx.moveTo(220, 40);
    ctx.lineTo(220, 472);
    ctx.stroke();
    ctx.restore();
  };

  drawRunes(rbCtx, '#d8b4fe', 4);
  drawRunes(rrCtx, '#e879f9', 14);

  const sorcererRobeColor = new THREE.CanvasTexture(robeCanvas);
  sorcererRobeColor.colorSpace = THREE.SRGBColorSpace;
  sorcererRobeColor.anisotropy = maxAniso;

  const sorcererRobeRunes = new THREE.CanvasTexture(robeRuneCanvas);
  sorcererRobeRunes.colorSpace = THREE.SRGBColorSpace;
  sorcererRobeRunes.anisotropy = maxAniso;

  // 5. Soft Violet-Magenta Arcane Energy Spark Sprite
  const sparkCanvas = document.createElement('canvas');
  sparkCanvas.width = 64;
  sparkCanvas.height = 64;
  const spCtx = sparkCanvas.getContext('2d')!;
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,255,255,1)');
  spGrad.addColorStop(0.3, 'rgba(233,213,255,0.92)');
  spGrad.addColorStop(0.66, 'rgba(168,85,247,0.48)');
  spGrad.addColorStop(1, 'rgba(88,28,135,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const voidSparkSprite = new THREE.CanvasTexture(sparkCanvas);
  voidSparkSprite.colorSpace = THREE.SRGBColorSpace;

  // 6. Enormous Sacred Ritual Magic Circle for Apocalipse do Oráculo (Ultimate)
  const sealSize = isMobileEco ? 256 : 512;
  const sealCanvas = document.createElement('canvas');
  sealCanvas.width = sealSize;
  sealCanvas.height = sealSize;
  const slCtx = sealCanvas.getContext('2d')!;
  slCtx.scale(sealSize / 512, sealSize / 512);
  const cx = 256;
  const cy = 256;

  const sGrad = slCtx.createRadialGradient(cx, cy, 12, cx, cy, 248);
  sGrad.addColorStop(0, 'rgba(232, 121, 249, 0.42)');
  sGrad.addColorStop(0.45, 'rgba(147, 51, 234, 0.25)');
  sGrad.addColorStop(0.84, 'rgba(192, 132, 252, 0.5)');
  sGrad.addColorStop(1, 'rgba(88, 28, 135, 0)');
  slCtx.fillStyle = sGrad;
  slCtx.beginPath();
  slCtx.arc(cx, cy, 248, 0, Math.PI * 2);
  slCtx.fill();

  slCtx.strokeStyle = '#f5d0fe';
  slCtx.lineWidth = 5;
  slCtx.beginPath();
  slCtx.arc(cx, cy, 234, 0, Math.PI * 2);
  slCtx.stroke();

  slCtx.strokeStyle = '#c084fc';
  slCtx.lineWidth = 3;
  slCtx.beginPath();
  slCtx.arc(cx, cy, 192, 0, Math.PI * 2);
  slCtx.stroke();
  slCtx.beginPath();
  slCtx.arc(cx, cy, 138, 0, Math.PI * 2);
  slCtx.stroke();

  // Hexagram dark oracle star
  slCtx.strokeStyle = '#e879f9';
  slCtx.lineWidth = 3.2;
  for (let k = 0; k < 2; k++) {
    slCtx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i * Math.PI * 2) / 3 + (k * Math.PI) / 3 - Math.PI / 2;
      const px = cx + Math.cos(a) * 190;
      const py = cy + Math.sin(a) * 190;
      if (i === 0) slCtx.moveTo(px, py);
      else slCtx.lineTo(px, py);
    }
    slCtx.stroke();
  }

  // 12 outer runic glyphs
  slCtx.strokeStyle = '#faf5ff';
  slCtx.lineWidth = 3.5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    slCtx.save();
    slCtx.translate(cx + Math.cos(a) * 213, cy + Math.sin(a) * 213);
    slCtx.rotate(a + Math.PI / 2);
    slCtx.beginPath();
    slCtx.moveTo(-7, -9);
    slCtx.lineTo(0, 9);
    slCtx.lineTo(7, -9);
    slCtx.moveTo(-6, 0);
    slCtx.lineTo(6, 0);
    slCtx.stroke();
    slCtx.restore();
  }

  const apocalypseSealTexture = new THREE.CanvasTexture(sealCanvas);
  apocalypseSealTexture.colorSpace = THREE.SRGBColorSpace;
  apocalypseSealTexture.anisotropy = maxAniso;

  return {
    obsidianArmorColor,
    obsidianArmorBump,
    obsidianArmorRoughness,
    violetMetalBump,
    sorcererRobeColor,
    sorcererRobeRunes,
    voidSparkSprite,
    apocalypseSealTexture,
    dispose: () => {
      obsidianArmorColor.dispose();
      obsidianArmorBump.dispose();
      obsidianArmorRoughness.dispose();
      violetMetalBump.dispose();
      sorcererRobeColor.dispose();
      sorcererRobeRunes.dispose();
      voidSparkSprite.dispose();
      apocalypseSealTexture.dispose();
    },
  };
}

/**
 * Builds an articulated shadowy tattered cloak segment for Morvan.
 */
function createOracleCloakSegmentGeo(
  topHalfW: number,
  botHalfW: number,
  height: number,
  jaggedHem: boolean
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topHalfW, 0);
  s.lineTo(topHalfW, 0);
  s.lineTo(botHalfW, -height);
  if (jaggedHem) {
    s.lineTo(botHalfW * 0.66, -height * 0.78);
    s.lineTo(botHalfW * 0.36, -height * 1.18);
    s.lineTo(0, -height * 0.86);
    s.lineTo(-botHalfW * 0.36, -height * 1.18);
    s.lineTo(-botHalfW * 0.66, -height * 0.78);
    s.lineTo(-botHalfW, -height * 1.05);
  } else {
    s.lineTo(-botHalfW, -height);
  }
  s.closePath();

  return new THREE.ExtrudeGeometry(s, {
    depth: 0.026,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
}

/**
 * Builds Morvan's jagged obsidian-violet arcane shoulder mantle.
 */
function createArcanePauldronGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.2, -0.09);
  s.quadraticCurveTo(-0.22, 0.14, 0.0, 0.22);
  s.lineTo(0.24, 0.34); // Upward swept obsidian wing-horn
  s.quadraticCurveTo(0.32, 0.12, 0.24, -0.14);
  s.quadraticCurveTo(0.02, -0.18, -0.2, -0.09);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.032,
    bevelThickness: 0.035,
  });
  geo.center();
  return geo;
}

/**
 * Builds MORVAN — Oráculo das Sombras AAA 3D Dark Sorcerer:
 * - Sculpted imposing robed sorcerer with obsidian-black PBR arcane armor & metallic violet trim
 * - Deep pointed magic hood, twin curved obsidian horns & piercing glowing violet eyes
 * - Embedded glowing amethyst crystals on chest, belt, gauntlets & spiked pauldrons
 * - Glowing arcane runes running across dark-purple robes & 3-segment flowing shadow cloak
 * - Swirling dark-violet shadow energy ribbons & rising particles around body
 * - Legendary Obsidian Staff with large levitating purple crystal inside twin gyro-rings,
 *   helical violet energy coil & permanent orbiting magic sparks
 * - THREE SIGNATURE SEEKING ORBS (Orbes Perseguidores) with glowing cores, spinning rune rings,
 *   independent orbit animations, homing pursuit trajectories & AOE violet explosions
 * - Full spell animations: Idle, Walk, Run, Attack (Orbe das Sombras), Explosão Arcana,
 *   Tempestade Sombria, Ultimate (Apocalipse do Oráculo), Victory!
 */
export function buildMorvanAAAHeroRig(
  pbr: MorvanPbrTextures,
  shadowPlaneGeo: THREE.BufferGeometry,
  shadowMat: THREE.Material,
  castShadows: boolean,
  isMobileEco: boolean
): MorvanAAAHeroHandle {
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
  const obsidianArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.obsidianArmorColor,
      roughnessMap: pbr.obsidianArmorRoughness,
      bumpMap: pbr.obsidianArmorBump,
      bumpScale: 0.036,
      roughness: 0.3,
      metalness: 0.88,
    }),
    true
  );

  const darkUnderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d0916,
      roughness: 0.72,
      metalness: 0.32,
    }),
    true
  );

  const violetTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9f67ff,
      roughness: 0.24,
      metalness: 0.92,
      bumpMap: pbr.violetMetalBump,
      bumpScale: 0.022,
    }),
    true
  );

  const runicRobeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.sorcererRobeColor,
      emissive: new THREE.Color(0xc084fc),
      emissiveMap: pbr.sorcererRobeRunes,
      emissiveIntensity: 1.4,
      roughness: 0.78,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
    true
  );

  const shadowClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a0f4a,
      roughness: 0.82,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    true
  );

  const voidFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x05020a,
      roughness: 0.95,
      metalness: 0.05,
    })
  );

  const violetGlowCol = new THREE.Color(0xc084fc);
  const crystalGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5d0fe,
      emissive: violetGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(violetGlowCol, 2.0, 2.5, 5.0),
      roughness: 0.1,
      metalness: 0.25,
    })
  );

  const magentaGlowCol = new THREE.Color(0xe879f9);
  const eyeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: magentaGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(magentaGlowCol, 2.2, 2.8, 5.2),
      roughness: 0.08,
      metalness: 0.1,
    })
  );

  // --- Shared Local Geometries ---
  const boxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.5, 16, 12));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.5, 1, 8));
  const octaGeo = trackGeo(new THREE.OctahedronGeometry(0.5, 0));
  const icosaGeo = trackGeo(new THREE.IcosahedronGeometry(0.5, 1));
  const torusGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.075, 10, 28));
  const limbCapGeo = trackGeo(new THREE.CapsuleGeometry(0.095, 0.34, 6, 12));

  // Contoured Robed Arcane Torso
  const torsoGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.24, 0.02),
        new THREE.Vector2(0.23, 0.22),
        new THREE.Vector2(0.32, 0.46),
        new THREE.Vector2(0.38, 0.68),
        new THREE.Vector2(0.3, 0.8),
        new THREE.Vector2(0.18, 0.84),
      ],
      18
    )
  );

  // Long Flowing Sorcerer Lower Robe Skirt
  const longRobeGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.46, 0.0),
        new THREE.Vector2(0.41, 0.24),
        new THREE.Vector2(0.34, 0.52),
        new THREE.Vector2(0.25, 0.78),
      ],
      18
    )
  );

  // Deep Sophisticated Magic Sorcerer Hood
  const oracleHoodGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.38, -0.22),
        new THREE.Vector2(0.33, 0.02),
        new THREE.Vector2(0.29, 0.2),
        new THREE.Vector2(0.18, 0.34),
        new THREE.Vector2(0.04, 0.46),
        new THREE.Vector2(0.0, 0.5),
      ],
      18
    )
  );

  // Swept Curved Obsidian Crown Horns
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.09, 0.14, 0.04),
    new THREE.Vector3(0.16, 0.34, -0.06),
    new THREE.Vector3(0.08, 0.5, -0.18),
  ]);
  const hornGeo = trackGeo(new THREE.TubeGeometry(hornCurve, 12, 0.036, 7, false));

  // Bracer Cuff
  const cuffGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.095, 0.0),
        new THREE.Vector2(0.13, 0.16),
        new THREE.Vector2(0.16, 0.34),
        new THREE.Vector2(0.115, 0.38),
      ],
      12
    )
  );

  const pauldronGeo = trackGeo(createArcanePauldronGeo());

  // --- Ground Contact Shadow & Combat Aura Ring ---
  const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  contactShadow.position.y = 0.015;
  contactShadow.scale.set(0.98, 1, 0.98);
  root.add(contactShadow);

  const auraGeo = trackGeo(new THREE.RingGeometry(0.72, 0.88, 36));
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.position.y = 0.038;
  root.add(auraRing);

  // --- 1. ROBED LEGS & OBSIDIAN SORCERER BOOTS ---
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.16, 0.72, 0);
    addMesh(leg, limbCapGeo, darkUnderMat, 0.94, 1.08, 0.94, 0, -0.24, 0);
    addMesh(leg, cuffGeo, obsidianArmorMat, 0.94, 1.05, 0.98, 0, -0.66, 0);
    addMesh(leg, boxGeo, obsidianArmorMat, 0.18, 0.13, 0.34, 0, -0.65, 0.06);
    addMesh(leg, boxGeo, violetTrimMat, 0.19, 0.035, 0.12, 0, -0.6, 0.15);
    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // --- 2. DARK-PURPLE RUNIC ROBE, OBSIDIAN ARMOR & EMBEDDED PURPLE CRYSTALS ---
  addMesh(bodyPivot, torsoGeo, obsidianArmorMat, 1.04, 1.02, 0.84, 0, 0.68, 0);
  addMesh(bodyPivot, longRobeGeo, shadowClothMat, 1.02, 1.0, 0.96, 0, 0.04, 0);

  // Sculpted obsidian chest mantle with metallic violet trim & embedded glowing amethyst crystal
  for (const side of [-1, 1] as const) {
    const chestPlate = addMesh(bodyPivot, boxGeo, obsidianArmorMat, 0.25, 0.24, 0.15, side * 0.15, 1.18, 0.22);
    chestPlate.rotation.set(-0.14, -side * 0.24, side * 0.1);
    const vTrim = addMesh(bodyPivot, boxGeo, violetTrimMat, 0.3, 0.036, 0.055, side * 0.15, 1.35, 0.22);
    vTrim.rotation.set(0, -side * 0.26, -side * 0.28);
  }

  // Central Sternum Glowing Purple Crystal framed in Metallic Violet
  const chestFrame = addMesh(bodyPivot, torusGeo, violetTrimMat, 0.24, 0.28, 0.26, 0, 1.16, 0.28);
  chestFrame.rotation.z = Math.PI / 4;
  const chestCrystal = addMesh(bodyPivot, octaGeo, crystalGlowMat, 0.14, 0.24, 0.12, 0, 1.16, 0.31);

  // High Pointed Arcane Sorcerer Collar rising behind the hood
  const highCollar = addMesh(bodyPivot, torusGeo, obsidianArmorMat, 0.46, 0.46, 1.15, 0, 1.5, -0.02);
  highCollar.rotation.x = Math.PI / 2 - 0.18;
  const collarTrim = addMesh(bodyPivot, torusGeo, violetTrimMat, 0.48, 0.48, 0.32, 0, 1.56, -0.04);
  collarTrim.rotation.x = Math.PI / 2 - 0.18;

  // Armored Arcane Belt + Embedded Belt Crystal + Long Front & Back Runic Robe Vestments
  const belt = addMesh(bodyPivot, torusGeo, obsidianArmorMat, 0.62, 0.54, 0.72, 0, 0.76, 0);
  belt.rotation.x = Math.PI / 2;
  const beltTrim = addMesh(bodyPivot, torusGeo, violetTrimMat, 0.64, 0.56, 0.24, 0, 0.76, 0);
  beltTrim.rotation.x = Math.PI / 2;
  addMesh(bodyPivot, octaGeo, violetTrimMat, 0.18, 0.2, 0.1, 0, 0.76, 0.28);
  addMesh(bodyPivot, octaGeo, crystalGlowMat, 0.1, 0.15, 0.09, 0, 0.76, 0.33);

  const frontVestGeo = trackGeo(new THREE.PlaneGeometry(0.38, 0.74, 2, 5));
  const frontVestment = addMesh(bodyPivot, frontVestGeo, runicRobeMat, 1, 1, 1, 0, 0.38, 0.32);
  frontVestment.rotation.x = -0.11;

  // Side armored obsidian hip fins with violet crystal accents
  for (const side of [-1, 1] as const) {
    const hipPanel = new THREE.Group();
    hipPanel.position.set(side * 0.34, 0.72, 0.02);
    hipPanel.rotation.z = side * 0.16;
    addMesh(hipPanel, boxGeo, obsidianArmorMat, 0.06, 0.4, 0.28, 0, -0.18, 0);
    addMesh(hipPanel, boxGeo, violetTrimMat, 0.075, 0.036, 0.3, 0, -0.37, 0);
    addMesh(hipPanel, octaGeo, crystalGlowMat, 0.06, 0.14, 0.06, side * 0.04, -0.18, 0.02);
    bodyPivot.add(hipPanel);
  }

  // --- 3. SPIKED OBSIDIAN-VIOLET PAULDRONS WITH EMBEDDED CRYSTALS ---
  const shoulderX = 0.5;
  for (const side of [-1, 1] as const) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * shoulderX, 1.38, 0);
    pGroup.rotation.z = -side * 0.15;

    addMesh(pGroup, pauldronGeo, obsidianArmorMat, side * 1.15, 1.12, 1.18, side * 0.06, 0.06, 0);
    addMesh(pGroup, pauldronGeo, violetTrimMat, side * 1.2, 1.17, 0.38, side * 0.06, 0.07, 0.12);

    // Embedded glowing purple crystal cluster erupting from pauldron crest
    const crystalMain = addMesh(pGroup, coneGeo, crystalGlowMat, 0.11, 0.38, 0.11, side * 0.16, 0.3, 0);
    crystalMain.rotation.z = -side * 0.42;
    const crystalSub = addMesh(pGroup, coneGeo, crystalGlowMat, 0.075, 0.24, 0.075, side * 0.26, 0.22, 0.06);
    crystalSub.rotation.z = -side * 0.68;

    bodyPivot.add(pGroup);
  }

  // --- 4. SOPHISTICATED MAGIC HOOD, OBSIDIAN HORNS & INTENSE GLOWING VIOLET EYES ---
  const head = new THREE.Group();
  head.position.set(0, 1.7, 0.02);

  // Shadowed void face inside deep cowl
  addMesh(head, sphereGeo, voidFaceMat, 0.36, 0.41, 0.36, 0, 0, 0.01);

  // Sculpted Dark Sorcerer Hood + Swept Pointed Peak + Metallic Violet Rim
  const hood = addMesh(head, oracleHoodGeo, shadowClothMat, 1.0, 1.06, 1.15, 0, 0.06, -0.04);
  hood.rotation.x = -0.08;
  const hoodPeak = addMesh(head, coneGeo, shadowClothMat, 0.26, 0.48, 0.26, 0, 0.22, -0.32);
  hoodPeak.rotation.x = -1.18;

  // Metallic Violet Brow Diadem + Forehead Amethyst Gem
  const hoodRim = addMesh(head, torusGeo, violetTrimMat, 0.48, 0.48, 0.26, 0, 0.1, 0.06);
  hoodRim.rotation.x = Math.PI / 2 - 0.16;
  addMesh(head, octaGeo, crystalGlowMat, 0.08, 0.14, 0.07, 0, 0.18, 0.24);

  // Twin Curved Obsidian Arcane Horns emerging through hood
  for (const side of [-1, 1] as const) {
    const horn = addMesh(head, hornGeo, obsidianArmorMat, side * 0.92, 0.92, 0.92, side * 0.14, 0.18, 0.04);
    horn.rotation.z = -side * 0.08;
    // Intense Piercing Glowing Violet Eyes
    addMesh(head, sphereGeo, eyeGlowMat, 0.085, 0.042, 0.05, side * 0.082, 0.03, 0.19);
  }
  bodyPivot.add(head);

  // --- 5. 3-SEGMENT PHYSICAL FLOWING SHADOW CLOAK WITH GLOWING RUNES ---
  const cape = new THREE.Group();
  cape.position.set(0, 1.46, -0.22);

  for (const side of [-1, 1] as const) {
    addMesh(cape, octaGeo, violetTrimMat, 0.13, 0.13, 0.11, side * 0.26, -0.02, 0.08);
    addMesh(cape, octaGeo, crystalGlowMat, 0.07, 0.09, 0.07, side * 0.26, -0.02, 0.13);
  }

  const capeUpperGeo = trackGeo(createOracleCloakSegmentGeo(0.32, 0.44, 0.48, false));
  const capeMidGeo = trackGeo(createOracleCloakSegmentGeo(0.44, 0.56, 0.48, false));
  const capeLowerGeo = trackGeo(createOracleCloakSegmentGeo(0.56, 0.68, 0.56, true));

  const capeSeg1 = new THREE.Group();
  capeSeg1.rotation.x = 0.14;
  addMesh(capeSeg1, capeUpperGeo, runicRobeMat, 1, 1, 1, 0, 0, -0.02);
  addMesh(capeSeg1, boxGeo, violetTrimMat, 0.64, 0.04, 0.05, 0, -0.01, -0.01);

  const capeSeg2 = new THREE.Group();
  capeSeg2.position.set(0, -0.46, 0);
  addMesh(capeSeg2, capeMidGeo, runicRobeMat, 1, 1, 1, 0, 0, 0);
  capeSeg1.add(capeSeg2);

  const capeSeg3 = new THREE.Group();
  capeSeg3.position.set(0, -0.46, 0);
  addMesh(capeSeg3, capeLowerGeo, shadowClothMat, 1, 1, 1, 0, 0, 0);
  capeSeg2.add(capeSeg3);

  cape.add(capeSeg1);
  bodyPivot.add(cape);

  // --- 6. ARMORED ARCANE ARMS, GAUNTLETS & CHANNELING LEFT HAND ---
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderX + 0.03), 1.3, 0);
    addMesh(arm, limbCapGeo, shadowClothMat, 0.88, 0.94, 0.88, 0, -0.19, 0);
    addMesh(arm, cuffGeo, obsidianArmorMat, 0.94, 0.96, 0.94, 0, -0.58, 0);
    const rim = addMesh(arm, torusGeo, violetTrimMat, 0.24, 0.24, 0.26, 0, -0.54, 0);
    rim.rotation.x = Math.PI / 2;
    addMesh(arm, octaGeo, crystalGlowMat, 0.065, 0.12, 0.065, side * 0.1, -0.46, 0.04);
    addMesh(arm, boxGeo, obsidianArmorMat, 0.15, 0.16, 0.17, 0, -0.63, 0.02);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Left-hand channeling magic glow sphere (flares when casting!)
  const leftHandAuraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const leftHandAura = new THREE.Mesh(icosaGeo, leftHandAuraMat);
  leftHandAura.scale.setScalar(0.24);
  leftHandAura.position.set(0, -0.66, 0.14);
  leftArm.add(leftHandAura);

  // --- 7. LEGENDARY SHADOW STAFF (Right Hand) ---
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.6, 0.14);
  rightArm.add(weaponPivot);

  // Twisted Obsidian Metallic Staff Shaft
  const shaftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.82, 0),
    new THREE.Vector3(0.03, -0.25, 0.02),
    new THREE.Vector3(-0.03, 0.35, -0.02),
    new THREE.Vector3(0.02, 0.88, 0.03),
    new THREE.Vector3(0, 1.32, 0.06),
  ]);
  const staffShaftGeo = trackGeo(new THREE.TubeGeometry(shaftCurve, 24, 0.044, 8, false));
  addMesh(weaponPivot, staffShaftGeo, obsidianArmorMat);

  // Helical Violet Energy Ribbon Circulating Along the Staff
  const energyCoilPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = t * Math.PI * 6;
    const r = 0.072 + Math.sin(t * Math.PI) * 0.02;
    energyCoilPts.push(new THREE.Vector3(Math.cos(a) * r, -0.68 + t * 1.98, Math.sin(a) * r + 0.02));
  }
  const staffCoilGeo = trackGeo(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(energyCoilPts), 36, 0.015, 6, false)
  );
  const staffCoilMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd8b4fe,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const staffCoilMesh = new THREE.Mesh(staffCoilGeo, staffCoilMat);
  weaponPivot.add(staffCoilMesh);

  // Ornate Metallic Violet Staff Collars & Curved Obsidian Cradle Prongs
  for (const sy of [-0.72, 0.08, 0.92, 1.24]) {
    const col = addMesh(weaponPivot, torusGeo, violetTrimMat, 0.13, 0.13, 0.36, 0, sy, 0.03);
    col.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const prong = addMesh(
      weaponPivot,
      hornGeo,
      obsidianArmorMat,
      0.55,
      0.65,
      0.55,
      Math.cos(a) * 0.08,
      1.26,
      0.06 + Math.sin(a) * 0.08
    );
    prong.rotation.y = a;
  }

  // Large Floating Faceted Purple Crystal at Staff Tip inside Twin Gyro-Rings
  const staffCrownGroup = new THREE.Group();
  staffCrownGroup.position.set(0, 1.66, 0.08);
  const staffCrystal = addMesh(staffCrownGroup, octaGeo, crystalGlowMat, 0.28, 0.44, 0.28, 0, 0, 0);
  const gyroA = addMesh(staffCrownGroup, torusGeo, violetTrimMat, 0.46, 0.46, 0.28, 0, 0, 0);
  const gyroB = addMesh(staffCrownGroup, torusGeo, crystalGlowMat, 0.34, 0.34, 0.22, 0, 0, 0);
  gyroB.rotation.x = Math.PI / 2;
  weaponPivot.add(staffCrownGroup);

  // Permanent Magic Particles Around the Staff Crown
  const STAFF_MOTES = isMobileEco ? 10 : 16;
  const sMotePos = new Float32Array(STAFF_MOTES * 3);
  const sMotePhase = new Float32Array(STAFF_MOTES);
  for (let i = 0; i < STAFF_MOTES; i++) {
    sMotePhase[i] = (i / STAFF_MOTES) * Math.PI * 2;
  }
  const sMoteGeo = trackGeo(new THREE.BufferGeometry());
  const sMoteAttr = new THREE.BufferAttribute(sMotePos, 3);
  sMoteGeo.setAttribute('position', sMoteAttr);
  const sMoteMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.115,
      map: pbr.voidSparkSprite,
      color: 0xe879f9,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  staffCrownGroup.add(new THREE.Points(sMoteGeo, sMoteMat));

  // --- 8. DARK ENERGY CIRCULATING AROUND MORVAN'S BODY ---
  const bodyEnergyGroup = new THREE.Group();
  bodyPivot.add(bodyEnergyGroup);

  const tendrilMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  for (let tIdx = 0; tIdx < 2; tIdx++) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const a = u * Math.PI * 3.2 + tIdx * Math.PI;
      const r = 0.54 + Math.sin(u * Math.PI) * 0.16;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.22 + u * 1.48, Math.sin(a) * r));
    }
    const tGeo = trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.018, 5, false));
    bodyEnergyGroup.add(new THREE.Mesh(tGeo, tendrilMat));
  }

  // --- 9. THREE SIGNATURE SEEKING ORBS (ORBES PERSEGUIDORES) + STORM EXTRA ORBS ---
  const orbMesh = new THREE.Group();
  root.add(orbMesh);

  interface SeekingOrbUnit {
    group: THREE.Group;
    core: THREE.Mesh;
    shell: THREE.Mesh;
    ring: THREE.Mesh;
    explosionMesh: THREE.Mesh;
    explosionMat: THREE.MeshBasicMaterial;
    basePhase: number;
    baseHeight: number;
    baseRadius: number;
    isExtraStormOrb: boolean;
  }

  const orbShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const seekingOrbs: SeekingOrbUnit[] = [];
  const TOTAL_ORBS = isMobileEco ? 5 : 7; // 3 permanent signature orbs + extra storm/apocalypse orbs

  for (let i = 0; i < TOTAL_ORBS; i++) {
    const isExtra = i >= 3;
    const g = new THREE.Group();
    const core = new THREE.Mesh(icosaGeo, eyeGlowMat);
    core.scale.setScalar(isExtra ? 0.2 : 0.24);
    const shell = new THREE.Mesh(sphereGeo, orbShellMat);
    shell.scale.setScalar(isExtra ? 0.36 : 0.44);
    const ring = new THREE.Mesh(torusGeo, violetTrimMat);
    ring.scale.setScalar(isExtra ? 0.42 : 0.5);

    // Per-orb AOE explosion flash sphere
    const expMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe879f9,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const expMesh = new THREE.Mesh(sphereGeo, expMat);
    expMesh.visible = false;
    g.add(core, shell, ring, expMesh);
    g.visible = !isExtra;
    orbMesh.add(g);

    seekingOrbs.push({
      group: g,
      core,
      shell,
      ring,
      explosionMesh: expMesh,
      explosionMat: expMat,
      basePhase: (i / 3) * Math.PI * 2,
      baseHeight: 1.28 + (i % 3) * 0.24,
      baseRadius: 0.94 + (i % 2) * 0.14,
      isExtraStormOrb: isExtra,
    });
  }

  // --- 10. SPELL VFX: EXPLOSÃO ARCANA SHOCKWAVE + APOCALIPSE DO ORÁCULO GROUND CIRCLE ---
  // Arcane Nova circular blast shockwave + expanding dome
  const novaRingGeo = trackGeo(new THREE.RingGeometry(0.45, 0.92, 36));
  novaRingGeo.rotateX(-Math.PI / 2);
  const novaRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const novaRingMesh = new THREE.Mesh(novaRingGeo, novaRingMat);
  novaRingMesh.position.y = 0.08;
  novaRingMesh.visible = false;
  root.add(novaRingMesh);

  const novaDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const novaDomeMesh = new THREE.Mesh(icosaGeo, novaDomeMat);
  novaDomeMesh.position.y = 1.05;
  novaDomeMesh.visible = false;
  root.add(novaDomeMesh);

  // Ultimate: Enormous Rotating Ground Magic Circle + Ascension Void Pillar
  const ultimateCircleGeo = trackGeo(new THREE.PlaneGeometry(3.8, 3.8));
  ultimateCircleGeo.rotateX(-Math.PI / 2);
  const ultimateCircleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.apocalypseSealTexture,
      color: 0xe879f9,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const ultimateCircleMesh = new THREE.Mesh(ultimateCircleGeo, ultimateCircleMat);
  ultimateCircleMesh.position.y = 0.025;
  ultimateCircleMesh.visible = false;
  root.add(ultimateCircleMesh);

  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.72, 1.05, 3.1, 18, 1, true));
  const pillarMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const ultimatePillarMesh = new THREE.Mesh(pillarGeo, pillarMat);
  ultimatePillarMesh.position.y = 1.55;
  ultimatePillarMesh.visible = false;
  root.add(ultimatePillarMesh);

  // Run-Trail Violet Magic Particles
  const BODY_MOTES = isMobileEco ? 14 : 24;
  const bMotePos = new Float32Array(BODY_MOTES * 3);
  const bMotePhase = new Float32Array(BODY_MOTES);
  for (let i = 0; i < BODY_MOTES; i++) {
    bMotePhase[i] = (i / BODY_MOTES) * Math.PI * 2;
  }
  const bMoteGeo = trackGeo(new THREE.BufferGeometry());
  const bMoteAttr = new THREE.BufferAttribute(bMotePos, 3);
  bMoteGeo.setAttribute('position', bMoteAttr);
  const bMoteMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.13,
      map: pbr.voidSparkSprite,
      color: 0xc084fc,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  root.add(new THREE.Points(bMoteGeo, bMoteMat));

  // --- 11. PROTECTIVE SHIELD DOME (Combat Compatibility) ---
  const shieldDome = new THREE.Group();
  shieldDome.position.y = 1.08;
  shieldDome.visible = false;
  const domeGeo = trackGeo(new THREE.IcosahedronGeometry(1.24, 1));
  const domeWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.34,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const domeShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.1,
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
  let prevHitFlashTimer = 0;
  let prevHeroHp = -1;
  let heroFlashCountdown = 0;
  let heroRecoilZ = 0;
  let heroRecoilPitch = 0;

  const rig: MorvanAAAHeroHandle = {
    root,
    bodyPivot,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponPivot,
    cape,
    orbMesh,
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
        heroRecoilPitch = -0.22;
      }
    },
    update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
      if (dt <= 0) return;
      actionElapsed += dt;
      const targetYaw = Math.PI / 2 - player.facingAngle;

      if (player.specialCooldown > rig.lastSpecialCooldown + 1.5) {
        rig.specialSpinTimer = 0.85;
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

      // Articulated Death Fall (Combat)
      if (player.hp <= 0) {
        rig.deathProgress = Math.min(1, rig.deathProgress + dt * 2.2);
        const ease = 1 - Math.pow(1 - rig.deathProgress, 2);
        bodyPivot.rotation.set(-ease * Math.PI * 0.48, ease * 0.25, ease * 0.18);
        bodyPivot.position.set(0, -ease * 0.44, 0);
        leftArm.rotation.set(-ease * 0.85, 0, -ease * 0.9);
        rightArm.rotation.set(-ease * 0.7, 0, ease * 0.95);
        auraRing.visible = false;
        shieldDome.visible = false;
        ultimateCircleMesh.visible = false;
        ultimatePillarMesh.visible = false;
        return;
      }
      rig.deathProgress = 0;
      auraRing.visible = true;
      root.rotation.y = targetYaw;

      const combatSpeed = Math.hypot(player.vx, player.vy);
      const isShowcaseWalk = showcaseAction === 'walk' && combatSpeed < 8;
      const isShowcaseRun = (showcaseAction === 'run' || showcaseAction === 'move') && combatSpeed < 8;
      const refSpeed = Math.max(150, player.moveSpeed);
      const rawSpeedRatio = isShowcaseRun
        ? 1.12
        : isShowcaseWalk
          ? 0.5
          : combatSpeed > 8
            ? THREE.MathUtils.clamp(combatSpeed / refSpeed, 0.15, 1.35)
            : 0;
      animSpeedRatio = THREE.MathUtils.damp(animSpeedRatio, rawSpeedRatio, 13, dt);
      const moveWeight = Math.min(1, animSpeedRatio);
      const idleWeight = 1 - moveWeight;

      const phase = isShowcaseRun
        ? elapsedSec * 9.8
        : isShowcaseWalk
          ? elapsedSec * 5.8
          : player.walkPhase;
      const hover = Math.sin(elapsedSec * 2.2);
      const stride = Math.sin(phase) * (isShowcaseWalk ? 0.42 : 0.58) * animSpeedRatio;

      // Default Mystical Hovering Idle / Walk / Run Poses
      let targetLeftLegX = isShowcaseRun ? 0.28 : stride;
      let targetRightLegX = isShowcaseRun ? 0.42 : -stride;
      let targetLeftArmX = -0.35 - stride * 0.35 + hover * 0.08 * idleWeight;
      let targetLeftArmY = 0.2 * idleWeight;
      let targetLeftArmZ = -0.22 * idleWeight;
      let targetRightArmX = -0.58 + stride * 0.28 - hover * 0.06 * idleWeight;
      let targetRightArmY = -0.1 * idleWeight;
      let targetRightArmZ = 0.24 * idleWeight;
      let targetWeaponRotX = 0.36;
      let targetWeaponRotZ = -0.14;
      let targetTorsoPitch =
        (isShowcaseRun ? 0.28 : 0.1) * animSpeedRatio +
        hover * 0.024 * idleWeight +
        heroRecoilPitch;
      let targetTorsoTwist = Math.sin(phase) * 0.1 * animSpeedRatio;
      let targetTorsoRoll = Math.cos(phase) * 0.04 * animSpeedRatio;
      // Subtle arcane levitation during Idle & Run!
      let targetBodyY = isShowcaseRun
        ? 0.2 + Math.sin(elapsedSec * 4.5) * 0.06
        : isShowcaseWalk
          ? Math.abs(Math.sin(phase)) * 0.06
          : (0.14 + hover * 0.055) * idleWeight + Math.abs(Math.sin(phase)) * 0.08 * moveWeight;

      let spellBoost = 0;
      let novaRingOp = 0;
      let novaRingScale = 0.6;
      let novaDomeOp = 0;
      let novaDomeScale = 0.6;
      let ultimateCircleOp = 0;
      let ultimatePillarOp = 0;

      // --- SPELL & ABILITY CHOREOGRAPHY ---
      const isShowcaseAttack = showcaseAction === 'attack' && player.swingAnimTimer <= 0;
      const isNova = showcaseAction === 'spell_nova';
      const isStorm = showcaseAction === 'spell_storm' || showcaseAction === 'skill';
      const isUltimate = showcaseAction === 'ultimate' || rig.specialSpinTimer > 0;
      const isVictory = showcaseAction === 'victory';

      if (player.swingAnimTimer > 0 || isShowcaseAttack) {
        // Habilidade 1 — Orbe das Sombras (Hand & Staff Cast)
        const cycle = isShowcaseAttack ? 1.4 : 0.22;
        const p = isShowcaseAttack
          ? (actionElapsed % cycle) / cycle
          : 1 - player.swingAnimTimer / 0.22;
        const pulse = Math.sin(Math.min(1, p * 1.45) * Math.PI);
        targetRightArmX = -1.35 - pulse * 0.35;
        targetRightArmY = -0.2 + pulse * 0.45;
        targetLeftArmX = -1.42 - pulse * 0.25;
        targetLeftArmZ = -0.15;
        targetTorsoTwist = -0.28 * pulse;
        targetTorsoPitch = 0.12 * pulse;
        targetWeaponRotX = 0.55;
        spellBoost = 0.9 * pulse;
      } else if (isNova) {
        // Habilidade 2 — Explosão Arcana (Gather inward -> Explosive Outward Blast)
        const p = (actionElapsed % 1.8) / 1.8;
        if (p < 0.42) {
          const ch = p / 0.42;
          targetBodyY = 0.18 + ch * 0.18;
          targetLeftArmX = -1.15;
          targetLeftArmY = 0.65 * ch;
          targetRightArmX = -1.15;
          targetRightArmY = -0.65 * ch;
          targetTorsoPitch = 0.18 * ch;
          spellBoost = ch * 1.1;
        } else {
          const ex = (p - 0.42) / 0.58;
          const burst = Math.pow(ex, 0.55);
          targetBodyY = 0.36 - ex * 0.14;
          targetLeftArmX = -1.35;
          targetLeftArmZ = -1.15 * Math.sin(Math.min(1, ex * 1.4) * Math.PI * 0.5);
          targetRightArmX = -1.35;
          targetRightArmZ = 1.15 * Math.sin(Math.min(1, ex * 1.4) * Math.PI * 0.5);
          targetTorsoPitch = -0.18 * (1 - ex);
          novaRingOp = Math.max(0, (1 - ex) * 0.95);
          novaRingScale = 0.5 + burst * 2.8;
          novaDomeOp = Math.max(0, (1 - ex * 1.35) * 0.52);
          novaDomeScale = 0.8 + burst * 3.4;
          spellBoost = Math.max(0.2, 1.5 - ex * 1.2);
        }
      } else if (isStorm) {
        // Habilidade 3 — Tempestade Sombria (Channel Staff + Multi-Orb Swarm)
        const sPulse = Math.sin(elapsedSec * 4.2);
        targetBodyY = 0.26 + sPulse * 0.06;
        targetRightArmX = -2.05 + sPulse * 0.12;
        targetRightArmZ = 0.45;
        targetLeftArmX = -1.45;
        targetLeftArmZ = -0.58;
        targetTorsoPitch = -0.1;
        targetWeaponRotX = -0.12;
        ultimateCircleOp = 0.42 + sPulse * 0.12;
        spellBoost = 1.25;
      } else if (isUltimate) {
        // Habilidade Suprema — Apocalipse do Oráculo (High Levitation + Huge Ground Seal + Meteor Orbs)
        const uCycle = 2.6;
        const p =
          rig.specialSpinTimer > 0
            ? 1 - rig.specialSpinTimer / 0.85
            : (actionElapsed % uCycle) / uCycle;
        const rise = Math.sin(Math.min(1, p * 1.25) * Math.PI * 0.5);
        targetBodyY = 0.46 + rise * 0.24 + Math.sin(elapsedSec * 5.0) * 0.04;
        targetLeftLegX = 0.22;
        targetRightLegX = 0.36;
        targetRightArmX = -2.62;
        targetRightArmZ = 0.24;
        targetLeftArmX = -2.25;
        targetLeftArmZ = -0.55;
        targetTorsoPitch = -0.16;
        targetWeaponRotX = -0.32;
        ultimateCircleOp = 0.88 + Math.sin(elapsedSec * 8) * 0.12;
        ultimatePillarOp = 0.28 + Math.sin(elapsedSec * 10) * 0.1;
        novaRingOp = p > 0.45 ? Math.max(0, (1 - ((p - 0.45) / 0.55)) * 0.88) : 0;
        novaRingScale = 0.8 + Math.max(0, p - 0.45) * 4.2;
        spellBoost = 1.6;
      } else if (isVictory) {
        // Victory — Majestic Levitation Summoning the 3 Radiant Orbs Around Him
        const vPulse = Math.sin(elapsedSec * 2.8);
        targetBodyY = 0.24 + vPulse * 0.045;
        targetRightArmX = -1.95 + vPulse * 0.06;
        targetRightArmZ = 0.42;
        targetLeftArmX = -1.45;
        targetLeftArmZ = -0.52;
        targetTorsoPitch = -0.08;
        targetWeaponRotX = -0.15;
        ultimateCircleOp = 0.55 + vPulse * 0.14;
        spellBoost = 1.15;
      }

      // Apply Framerate-Independent Damping to All Sorcerer Joints
      const jointLambda = isShowcaseAttack || isNova ? 20 : 13;
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, targetLeftLegX, 14, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, targetRightLegX, 14, dt);
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, jointLambda, dt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, targetLeftArmY, jointLambda, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 14, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, jointLambda, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRightArmY, jointLambda, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, 14, dt);
      weaponPivot.rotation.x = THREE.MathUtils.damp(weaponPivot.rotation.x, targetWeaponRotX, 16, dt);
      weaponPivot.rotation.z = THREE.MathUtils.damp(weaponPivot.rotation.z, targetWeaponRotZ, 16, dt);

      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, targetBodyY, 12, dt);
      bodyPivot.position.z = heroRecoilZ;
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, targetTorsoPitch, 14, dt);
      bodyPivot.rotation.y = THREE.MathUtils.damp(bodyPivot.rotation.y, targetTorsoTwist, 14, dt);
      bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, targetTorsoRoll, 14, dt);

      const targetHeadY =
        -bodyPivot.rotation.y * 0.65 +
        (showcaseAction === 'idle' ? Math.sin(elapsedSec * 1.15) * 0.1 : 0);
      const targetHeadX = isUltimate ? -0.24 : -bodyPivot.rotation.x * 0.3 + hover * 0.03 * idleWeight;
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 12, dt);
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, targetHeadX, 12, dt);

      // 3-Segment Physical Shadow Cloak Wave
      const windAmp =
        (isShowcaseRun ? 0.52 : 0.24 + animSpeedRatio * 0.26) * moveWeight +
        (isUltimate || isStorm || isVictory ? 0.26 : 0.11) * idleWeight;
      const windSpeed = isShowcaseRun ? 7.6 : isUltimate ? 5.2 : 2.4;
      const w1 = Math.sin(elapsedSec * windSpeed);
      const w2 = Math.sin(elapsedSec * windSpeed - 0.85);
      const w3 = Math.sin(elapsedSec * windSpeed - 1.7);

      capeSeg1.rotation.x = THREE.MathUtils.damp(capeSeg1.rotation.x, 0.14 + windAmp + w1 * 0.08, 10, dt);
      capeSeg1.rotation.z = THREE.MathUtils.damp(capeSeg1.rotation.z, Math.cos(elapsedSec * 1.5) * 0.04, 10, dt);
      capeSeg2.rotation.x = THREE.MathUtils.damp(capeSeg2.rotation.x, 0.08 + windAmp * 0.58 + w2 * 0.12, 10, dt);
      capeSeg2.rotation.z = THREE.MathUtils.damp(capeSeg2.rotation.z, Math.sin(elapsedSec * 1.8 - 0.6) * 0.055, 10, dt);
      capeSeg3.rotation.x = THREE.MathUtils.damp(capeSeg3.rotation.x, 0.05 + windAmp * 0.45 + w3 * 0.16, 10, dt);
      capeSeg3.rotation.z = THREE.MathUtils.damp(capeSeg3.rotation.z, Math.cos(elapsedSec * 2.1 - 1.2) * 0.065, 10, dt);

      frontVestment.rotation.x = -0.11 + Math.max(0, stride * 0.3) + Math.sin(elapsedSec * 2.2) * 0.03;

      // Staff Floating Crystal, Gyro-Rings & Helical Energy Coil
      staffCrystal.rotation.y = elapsedSec * (2.2 + spellBoost * 2.4);
      staffCrystal.position.y = Math.sin(elapsedSec * 3.4) * 0.045;
      gyroA.rotation.y = elapsedSec * (2.6 + spellBoost * 2.0);
      gyroA.rotation.x = elapsedSec * 1.2;
      gyroB.rotation.z = -elapsedSec * (3.1 + spellBoost * 2.2);
      staffCoilMat.opacity = Math.min(1, 0.62 + Math.sin(elapsedSec * 4.2) * 0.18 + spellBoost * 0.25);

      // Left-Hand Magic Channeling Glow & Swirling Body Shadow Tendrils
      leftHandAuraMat.opacity = Math.min(0.95, 0.3 + Math.sin(elapsedSec * 4.5) * 0.14 + spellBoost * 0.4);
      leftHandAura.scale.setScalar(0.22 + spellBoost * 0.12 + Math.sin(elapsedSec * 6) * 0.03);
      bodyEnergyGroup.rotation.y = elapsedSec * (0.95 + spellBoost * 1.2);
      tendrilMat.opacity = Math.min(0.72, 0.26 + spellBoost * 0.24 + Math.sin(elapsedSec * 3.2) * 0.06);

      // Glowing Robe Runes & Crystal Emissive Pulse
      const glowPulse = 0.88 + Math.sin(elapsedSec * 3.1) * 0.16 + spellBoost * 0.5;
      crystalGlowMat.emissiveIntensity =
        computeBloomEmissiveIntensity(violetGlowCol, 2.0, 2.5, 5.0) * glowPulse;
      runicRobeMat.emissiveIntensity = 1.2 + Math.sin(elapsedSec * 2.8) * 0.35 + spellBoost * 0.8;
      chestCrystal.scale.setScalar(1 + Math.sin(elapsedSec * 3.1) * 0.05);

      // --- UPDATE THREE SIGNATURE SEEKING ORBS (+ STORM / ULTIMATE ORBS) ---
      for (let i = 0; i < seekingOrbs.length; i++) {
        const orb = seekingOrbs[i];
        const showOrb = !orb.isExtraStormOrb || isStorm || isUltimate;
        orb.group.visible = showOrb;
        if (!showOrb) continue;

        orb.ring.rotation.x = elapsedSec * 2.8 + i;
        orb.ring.rotation.y = elapsedSec * 3.4 - i;
        orb.core.rotation.y = -elapsedSec * 2.5;
        orb.explosionMesh.visible = false;

        if (isShowcaseAttack && i === 0) {
          // Habilidade 1 — Orbe das Sombras: Orb 0 detaches, seeks forward in curve & explodes!
          const p = (actionElapsed % 1.4) / 1.4;
          if (p < 0.72) {
            const t = p / 0.72;
            const curveX = Math.sin(t * Math.PI * 1.5) * 0.55 * (1 - t);
            const curveY = 1.38 + Math.sin(t * Math.PI) * 0.28;
            const curveZ = 0.25 + t * 2.25;
            orb.group.position.set(curveX, curveY, curveZ);
            orb.core.visible = true;
            orb.shell.visible = true;
            orb.ring.visible = true;
          } else {
            // AOE Violet Explosion at target impact!
            const ex = (p - 0.72) / 0.28;
            orb.group.position.set(0, 1.35, 2.5);
            orb.core.visible = false;
            orb.shell.visible = false;
            orb.ring.visible = false;
            orb.explosionMesh.visible = true;
            orb.explosionMesh.scale.setScalar(0.45 + ex * 1.45);
            orb.explosionMat.opacity = (1 - ex) * 0.92;
          }
          continue;
        }

        orb.core.visible = true;
        orb.shell.visible = true;
        orb.ring.visible = true;

        if (isNova) {
          // Habilidade 2 — Explosão Arcana: Orbs compress inward then sling outward
          const p = (actionElapsed % 1.8) / 1.8;
          const r = p < 0.42 ? THREE.MathUtils.lerp(1.0, 0.36, p / 0.42) : THREE.MathUtils.lerp(0.36, 1.65, (p - 0.42) / 0.58);
          const a = orb.basePhase + elapsedSec * 3.8;
          orb.group.position.set(Math.cos(a) * r, 1.25 + Math.sin(elapsedSec * 4 + i) * 0.16, Math.sin(a) * r);
        } else if (isStorm) {
          // Habilidade 3 — Tempestade Sombria: Multiple seeking orbs spiral out and burst!
          const cycle = (actionElapsed * 0.85 + i * 0.21) % 1;
          const a = i * ((Math.PI * 2) / seekingOrbs.length) + cycle * Math.PI * 2.2;
          if (cycle < 0.78) {
            const t = cycle / 0.78;
            const r = 0.55 + t * 1.55;
            orb.group.position.set(Math.cos(a) * r, 1.35 + Math.sin(t * Math.PI) * 0.55, Math.sin(a) * r);
          } else {
            const ex = (cycle - 0.78) / 0.22;
            const r = 2.1;
            orb.group.position.set(Math.cos(a) * r, 1.2, Math.sin(a) * r);
            orb.core.visible = false;
            orb.shell.visible = false;
            orb.ring.visible = false;
            orb.explosionMesh.visible = true;
            orb.explosionMesh.scale.setScalar(0.35 + ex * 1.15);
            orb.explosionMat.opacity = (1 - ex) * 0.88;
          }
        } else if (isUltimate) {
          // Habilidade Suprema — Apocalipse do Oráculo: Orbs summon high overhead and slam down into ground seal!
          const cycle = (actionElapsed * 0.72 + i * 0.18) % 1;
          const a = i * ((Math.PI * 2) / seekingOrbs.length) + elapsedSec * 0.9;
          const r = 1.05 + (i % 2) * 0.55;
          if (cycle < 0.68) {
            const drop = Math.pow(cycle / 0.68, 1.6);
            orb.group.position.set(Math.cos(a) * r, THREE.MathUtils.lerp(2.75, 0.22, drop), Math.sin(a) * r);
          } else {
            const ex = (cycle - 0.68) / 0.32;
            orb.group.position.set(Math.cos(a) * r, 0.24, Math.sin(a) * r);
            orb.core.visible = false;
            orb.shell.visible = false;
            orb.ring.visible = false;
            orb.explosionMesh.visible = true;
            orb.explosionMesh.scale.setScalar(0.45 + ex * 1.5);
            orb.explosionMat.opacity = (1 - ex) * 0.95;
          }
        } else if (isVictory) {
          // Victory: The 3 signature orbs form a radiant elevated crown halo around Morvan!
          const a = orb.basePhase + elapsedSec * 2.3;
          orb.group.position.set(
            Math.cos(a) * 1.05,
            1.78 + Math.sin(elapsedSec * 3.0 + i * 2.1) * 0.14,
            Math.sin(a) * 1.05
          );
        } else {
          // Idle / Walk / Run: Independent majestic 3-orb orbit around Morvan
          const speedMult = isShowcaseRun ? 2.4 : 1.15;
          const a = orb.basePhase + elapsedSec * speedMult;
          const r = orb.baseRadius + Math.sin(elapsedSec * 1.9 + i * 1.7) * 0.12;
          const y =
            bodyPivot.position.y +
            orb.baseHeight +
            Math.sin(elapsedSec * 2.6 + i * 2.1) * 0.18;
          orb.group.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        }
      }

      // --- UPDATE SPELL SHOCKWAVE & APOCALIPSE GROUND CIRCLE ---
      novaRingMesh.visible = novaRingOp > 0.02;
      if (novaRingMesh.visible) {
        novaRingMat.opacity = novaRingOp;
        novaRingMesh.scale.setScalar(novaRingScale);
        novaRingMesh.rotation.y = elapsedSec * 2.2;
      }
      novaDomeMesh.visible = novaDomeOp > 0.02;
      if (novaDomeMesh.visible) {
        novaDomeMat.opacity = novaDomeOp;
        novaDomeMesh.scale.setScalar(novaDomeScale);
      }
      ultimateCircleMesh.visible = ultimateCircleOp > 0.02;
      if (ultimateCircleMesh.visible) {
        ultimateCircleMat.opacity = ultimateCircleOp;
        ultimateCircleMesh.rotation.y = elapsedSec * 0.65;
      }
      ultimatePillarMesh.visible = ultimatePillarOp > 0.02;
      if (ultimatePillarMesh.visible) {
        pillarMat.opacity = ultimatePillarOp;
        ultimatePillarMesh.rotation.y = -elapsedSec * 1.8;
      }

      // --- UPDATE PERMANENT STAFF & BODY MAGIC PARTICLES ---
      const sArr = sMoteAttr.array as Float32Array;
      for (let i = 0; i < STAFF_MOTES; i++) {
        const idx = i * 3;
        const a = sMotePhase[i] + elapsedSec * (2.4 + spellBoost * 1.6);
        const r = 0.24 + (i % 3) * 0.08 + spellBoost * 0.08;
        sArr[idx] = Math.cos(a) * r;
        sArr[idx + 1] = Math.sin(elapsedSec * 2.8 + i) * 0.26;
        sArr[idx + 2] = Math.sin(a) * r;
      }
      sMoteAttr.needsUpdate = true;

      const bArr = bMoteAttr.array as Float32Array;
      for (let i = 0; i < BODY_MOTES; i++) {
        const idx = i * 3;
        const a = bMotePhase[i] + elapsedSec * (isShowcaseRun ? 2.5 : 1.1 + spellBoost);
        const r = 0.58 + (i % 4) * 0.16;
        const y = ((elapsedSec * (0.45 + spellBoost * 0.4) + i / BODY_MOTES) % 1) * 2.15;
        bArr[idx] = Math.cos(a) * r;
        bArr[idx + 1] = y;
        bArr[idx + 2] = Math.sin(a) * r - (isShowcaseRun ? 0.42 : 0);
      }
      bMoteAttr.needsUpdate = true;

      // Shield Dome (Combat)
      const shieldOn = player.shieldTimer > 0 || player.invulnerableTimer > 0;
      shieldDome.visible = shieldOn;
      if (shieldOn) {
        shieldDome.rotation.y = elapsedSec * 1.9;
        shieldDome.rotation.x = Math.sin(elapsedSec * 2.4) * 0.25;
        shieldDome.scale.setScalar(1 + Math.sin(elapsedSec * 8) * 0.03);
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
