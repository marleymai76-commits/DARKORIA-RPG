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
  aGrad.addColorStop(0, '#32244d');
  aGrad.addColorStop(0.5, '#211638');
  aGrad.addColorStop(1, '#120b21');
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
  spCtx.clearRect(0, 0, 64, 64);
  const spGrad = spCtx.createRadialGradient(32, 32, 1, 32, 32, 25);
  spGrad.addColorStop(0, 'rgba(243,232,255,0.95)');
  spGrad.addColorStop(0.32, 'rgba(216,180,254,0.85)');
  spGrad.addColorStop(0.68, 'rgba(168,85,247,0.34)');
  spGrad.addColorStop(1, 'rgba(88,28,135,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const voidSparkSprite = new THREE.CanvasTexture(sparkCanvas);
  voidSparkSprite.colorSpace = THREE.SRGBColorSpace;

  // 6. Sacred Ritual Magic Circle for Apocalipse do Oráculo (Ultimate)
  const sealSize = isMobileEco ? 256 : 512;
  const sealCanvas = document.createElement('canvas');
  sealCanvas.width = sealSize;
  sealCanvas.height = sealSize;
  const slCtx = sealCanvas.getContext('2d')!;
  slCtx.clearRect(0, 0, sealSize, sealSize);
  slCtx.scale(sealSize / 512, sealSize / 512);
  const cx = 256;
  const cy = 256;

  const sGrad = slCtx.createRadialGradient(cx, cy, 74, cx, cy, 246);
  sGrad.addColorStop(0, 'rgba(192, 132, 252, 0)');
  sGrad.addColorStop(0.28, 'rgba(147, 51, 234, 0.1)');
  sGrad.addColorStop(0.68, 'rgba(192, 132, 252, 0.34)');
  sGrad.addColorStop(0.86, 'rgba(232, 121, 249, 0.24)');
  sGrad.addColorStop(1, 'rgba(88, 28, 135, 0)');
  slCtx.fillStyle = sGrad;
  slCtx.beginPath();
  slCtx.arc(cx, cy, 246, 0, Math.PI * 2);
  slCtx.fill();

  slCtx.strokeStyle = 'rgba(245, 208, 254, 0.3)';
  slCtx.lineWidth = 9;
  slCtx.beginPath();
  slCtx.arc(cx, cy, 228, 0, Math.PI * 2);
  slCtx.stroke();

  slCtx.strokeStyle = '#f5d0fe';
  slCtx.lineWidth = 4;
  slCtx.beginPath();
  slCtx.arc(cx, cy, 228, 0, Math.PI * 2);
  slCtx.stroke();

  slCtx.strokeStyle = '#c084fc';
  slCtx.lineWidth = 2.6;
  slCtx.beginPath();
  slCtx.arc(cx, cy, 188, 0, Math.PI * 2);
  slCtx.stroke();
  slCtx.strokeStyle = 'rgba(192, 132, 252, 0.58)';
  slCtx.lineWidth = 2;
  slCtx.beginPath();
  slCtx.arc(cx, cy, 134, 0, Math.PI * 2);
  slCtx.stroke();

  // Hexagram dark oracle star clipped outside center aperture so Morvan's silhouette pops cleanly
  slCtx.save();
  slCtx.beginPath();
  slCtx.arc(cx, cy, 228, 0, Math.PI * 2);
  slCtx.arc(cx, cy, 134, 0, Math.PI * 2, true);
  slCtx.clip();

  slCtx.strokeStyle = '#e879f9';
  slCtx.lineWidth = 2.8;
  for (let k = 0; k < 2; k++) {
    slCtx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i * Math.PI * 2) / 3 + (k * Math.PI) / 3 - Math.PI / 2;
      const px = cx + Math.cos(a) * 188;
      const py = cy + Math.sin(a) * 188;
      if (i === 0) slCtx.moveTo(px, py);
      else slCtx.lineTo(px, py);
    }
    slCtx.stroke();
  }
  slCtx.restore();

  // 12 outer runic glyphs
  slCtx.strokeStyle = '#faf5ff';
  slCtx.lineWidth = 3.2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    slCtx.save();
    slCtx.translate(cx + Math.cos(a) * 208, cy + Math.sin(a) * 208);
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
 * Builds a draped, pleated 3D cloth cloak or vestment segment with natural vertical folds and jagged tattered hem.
 */
function createDrapedShadowCloakGeo(
  topHalfW: number,
  botHalfW: number,
  height: number,
  foldAmp: number,
  jaggedHem: boolean,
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
      if (jaggedHem && v > 0.72) {
        const edgeFactor = (v - 0.72) / 0.28;
        const jag =
          Math.sin(u * Math.PI * 6.5) * 0.045 +
          Math.cos(u * Math.PI * 11.0) * 0.024;
        y -= Math.max(0, jag + 0.025) * edgeFactor;
      }

      const wrapZ = (1 - su * su) * -0.05 * (1 - v * 0.42);
      const foldZ = Math.sin(su * Math.PI * 2.5) * foldAmp * (0.25 + v * 0.75);
      const swayZ = -v * 0.038;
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

function createSculptedMorvanPlateGeo(
  topW: number,
  botW: number,
  height: number,
  depth: number
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topW * 0.5, height * 0.5);
  s.quadraticCurveTo(0, height * 0.58, topW * 0.5, height * 0.5);
  s.quadraticCurveTo(topW * 0.54, 0, botW * 0.5, -height * 0.46);
  s.quadraticCurveTo(0, -height * 0.58, -botW * 0.5, -height * 0.46);
  s.quadraticCurveTo(-topW * 0.54, 0, -topW * 0.5, height * 0.5);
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

function createMorvanBootGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.066, -0.038);
  s.lineTo(0.066, -0.038);
  s.quadraticCurveTo(0.078, 0.09, 0.066, 0.195);
  s.quadraticCurveTo(0.04, 0.255, 0, 0.28);
  s.quadraticCurveTo(-0.04, 0.255, -0.066, 0.195);
  s.quadraticCurveTo(-0.078, 0.09, -0.066, -0.038);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.078,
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

function createSkullJawGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.028, 0.018);
  s.lineTo(0.028, 0.018);
  s.lineTo(0.021, -0.028);
  s.quadraticCurveTo(0, -0.04, -0.021, -0.028);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.032,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  geo.center();
  return geo;
}

/**
 * Vertex-sculpted pleated open-front sorcerer coat skirt with natural fabric folds and arched hem drape.
 */
function createPleatedSorcererCoatGeo(isMobileEco: boolean): THREE.BufferGeometry {
  const segU = isMobileEco ? 18 : 26;
  const segV = isMobileEco ? 8 : 12;
  const cols = segU + 1;
  const rows = segV + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = waist top (y=0.68), 1 = lower hem (y=0.0)
    const y = THREE.MathUtils.lerp(0.68, 0.0, v);
    const baseR = THREE.MathUtils.lerp(0.168, 0.295, Math.pow(v, 0.88));

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      // Open-front wrap from +0.26*PI around back to 1.74*PI (leaves clean front split)
      const angle = THREE.MathUtils.lerp(Math.PI * 0.26, Math.PI * 1.74, u);
      const edgeTaper = Math.sin(u * Math.PI);
      const pleat =
        Math.sin(u * Math.PI * 7) * 0.018 * (0.2 + v * 0.85) * (0.35 + edgeTaper * 0.65);
      const hemWave =
        v > 0.72
          ? Math.sin(u * Math.PI * 9) * 0.022 * ((v - 0.72) / 0.28) * edgeTaper
          : 0;
      const r = baseR + pleat;
      const x = Math.sin(angle) * r;
      const z = Math.cos(angle) * r * 0.88;

      const idx = iv * cols + iu;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y - hemWave;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - v;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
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
 * Vertex-sculpted flared gothic sorcerer collar framing the back of the neck and clavicles.
 */
function createFlaredSorcererCollarGeo(isMobileEco: boolean): THREE.BufferGeometry {
  const segU = isMobileEco ? 16 : 22;
  const segV = isMobileEco ? 5 : 7;
  const cols = segU + 1;
  const rows = segV + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = base collar line, 1 = tall flared upper rim
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const su = u * 2 - 1; // -1..1 left to right across back
      const angle = su * Math.PI * 0.68; // wraps around back (-Z) toward sides
      const taperFront = Math.pow(Math.cos(su * Math.PI * 0.48), 0.72);
      const height = (0.045 + 0.145 * taperFront) * v;
      const radX = THREE.MathUtils.lerp(0.118, 0.168, v);
      const radZ = THREE.MathUtils.lerp(0.11, 0.155, v);
      const fold = Math.sin(su * Math.PI * 3) * 0.008 * v;

      const x = Math.sin(angle) * (radX + fold);
      const y = height - (1 - taperFront) * 0.03;
      const z = -Math.cos(angle) * (radZ + fold) - v * 0.03;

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
 * Seamless sculpted draped shadow cowl with overhanging brow folds and swept back peak.
 */
function createSculptedSorcererCowlGeo(isMobileEco: boolean): THREE.BufferGeometry {
  const segU = isMobileEco ? 16 : 24;
  const segV = isMobileEco ? 10 : 14;
  const cols = segU + 1;
  const rows = segV + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = lower neck drape -> 1 = swept rear cowl tip
    const baseY =
      v < 0.7
        ? THREE.MathUtils.lerp(-0.025, 0.215, v / 0.7)
        : THREE.MathUtils.lerp(0.215, 0.145, (v - 0.7) / 0.3);
    const sweepBackZ =
      v < 0.4
        ? 0
        : -Math.pow((v - 0.4) / 0.6, 1.5) * 0.24;
    const baseR =
      v < 0.25
        ? THREE.MathUtils.lerp(0.148, 0.168, v / 0.25)
        : THREE.MathUtils.lerp(0.168, 0.01, Math.pow((v - 0.25) / 0.75, 1.2));

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const su = u * 2 - 1; // -1..1
      // Open face arch in front (+Z); leaves face clear while framing cheekbones and overhanging brow
      const maxSpan = THREE.MathUtils.lerp(Math.PI * 0.78, Math.PI * 0.98, Math.min(1, v * 1.4));
      const angle = su * maxSpan;
      const drapePleat = Math.sin(su * Math.PI * 4) * 0.011 * (1 - v * 0.55);
      const browTip = v > 0.45 && v < 0.78 ? Math.cos(su * Math.PI) * -0.012 : 0;

      const r = baseR + drapePleat;
      const x = Math.sin(angle) * r;
      const z = -Math.cos(angle) * r * 1.08 + sweepBackZ;
      const y = baseY + browTip;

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
 * Faceted hexagonal arcane crystal prism (replaces plain cones/octahedrons).
 */
function createFacetedCrystalGeo(radius: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 0.14, radius, height, 6, 1, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > height * 0.45) {
      pos.setY(i, height * 0.62);
    } else if (y < -height * 0.45) {
      pos.setX(i, pos.getX(i) * 0.55);
      pos.setZ(i, pos.getZ(i) * 0.55);
      pos.setY(i, -height * 0.62);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Contoured anatomical skull cranium pendant (brow ridge, cheekbones, tapered cranium).
 */
function createSculptedSkullCraniumGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.044, 14, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (y < 0) {
      x *= 0.82;
      z *= 0.92;
    } else {
      z *= 1.08;
    }
    if (z > 0.02 && y > -0.01 && y < 0.025 && Math.abs(x) < 0.026) {
      z -= 0.008; // orbital eye indentation
    }
    pos.setXYZ(i, x, y * 1.12, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds MORVAN — Oráculo das Sombras AAA 3D Dark Sorcerer:
 * - Tall, gaunt 1:7.8 dark-fantasy sorcerer proportions (matching collectible figure illustration)
 * - Fitted pointed shadow cowl, gaunt shadowy face with dark hair strands, curved obsidian horns & glowing violet eyes
 * - Layered jagged cloth & obsidian shoulder mantle with embedded glowing amethyst crystals
 * - Bone skull talisman necklace, runic open-front battle robe coat & pleated 3-segment shadow cloak
 * - Swirling dark-violet energy ribbons, left-hand levitating orb & proportional twisted runic staff
 * - THREE SIGNATURE SEEKING ORBS (Orbes Perseguidores) + Tempestade & Apocalipse do Oráculo VFX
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

  const segS = isMobileEco ? 14 : 18;
  const segR = isMobileEco ? 14 : 20;
  const segT = isMobileEco ? 20 : 28;
  const segL = isMobileEco ? 16 : 24;

  // --- PBR Materials (Collectible Statue Finish) ---
  const obsidianArmorMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: pbr.obsidianArmorColor,
          roughnessMap: pbr.obsidianArmorRoughness,
          bumpMap: pbr.obsidianArmorBump,
          bumpScale: 0.04,
          roughness: 0.3,
          metalness: 0.88,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: pbr.obsidianArmorColor,
          roughnessMap: pbr.obsidianArmorRoughness,
          bumpMap: pbr.obsidianArmorBump,
          bumpScale: 0.04,
          roughness: 0.3,
          metalness: 0.88,
          anisotropy: 0.68,
        }),
    true
  );

  const darkUnderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0e0a18,
      roughness: 0.74,
      metalness: 0.22,
    }),
    true
  );

  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241630,
      bumpMap: pbr.obsidianArmorBump,
      bumpScale: 0.022,
      roughness: 0.78,
      metalness: 0.1,
    }),
    true
  );

  const violetTrimMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x9f67ff,
          roughness: 0.24,
          metalness: 0.92,
          bumpMap: pbr.violetMetalBump,
          bumpScale: 0.026,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x9f67ff,
          roughness: 0.22,
          metalness: 0.94,
          anisotropy: 0.76,
          bumpMap: pbr.violetMetalBump,
          bumpScale: 0.026,
          clearcoat: 0.16,
        }),
    true
  );

  const runicRobeMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: pbr.sorcererRobeColor,
          emissive: new THREE.Color(0xc084fc),
          emissiveMap: pbr.sorcererRobeRunes,
          emissiveIntensity: 1.25,
          roughness: 0.8,
          metalness: 0.06,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: pbr.sorcererRobeColor,
          emissive: new THREE.Color(0x9333ea),
          emissiveMap: pbr.sorcererRobeRunes,
          emissiveIntensity: 0.78,
          roughness: 0.8,
          metalness: 0.06,
          sheen: 0.72,
          sheenRoughness: 0.54,
          sheenColor: new THREE.Color(0xc084fc),
          side: THREE.DoubleSide,
        }),
    false
  );

  const shadowClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261042,
      roughness: 0.82,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
    true
  );

  const skinMaps = createAnatomySkinMaps('gaunt', isMobileEco ? 2 : 4, isMobileEco);
  const voidFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8d7ca6,
      map: skinMaps.colorMap,
      normalMap: skinMaps.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.012,
      roughnessMap: skinMaps.roughnessMap,
      aoMap: skinMaps.aoMap,
      aoMapIntensity: 0.5,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const skullSocketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0612,
      roughness: 0.9,
      metalness: 0.05,
    })
  );

  const hairMaps = createHairStrandMaps(0x161224, isMobileEco);
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hairMaps.colorMap,
      bumpMap: hairMaps.bumpMap,
      bumpScale: 0.016,
      roughnessMap: hairMaps.roughnessMap,
      roughness: 0.65,
      metalness: 0.1,
    }),
    true
  );

  const violetGlowCol = new THREE.Color(0x7e22ce);
  const crystalGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: violetGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(violetGlowCol, 0.65, 0.78, 1.15),
      roughness: 0.16,
      metalness: 0.22,
    })
  );

  const boneTalismanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa89fb8,
      roughness: 0.62,
      metalness: 0.1,
    }),
    true
  );

  const magentaGlowCol = new THREE.Color(0x9333ea);
  const eyeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: magentaGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(magentaGlowCol, 0.85, 0.98, 1.45),
      roughness: 0.12,
      metalness: 0.1,
    })
  );

  // --- Shared Local Sculpted Geometries (Realistic 1:7.8 Proportions, Zero Blocks) ---
  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.5, segS, segR));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, segR));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.5, 1, 8));
  const octaGeo = trackGeo(new THREE.OctahedronGeometry(0.5, 0));
  const icosaGeo = trackGeo(new THREE.IcosahedronGeometry(0.5, 1));
  const torusGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.042, isMobileEco ? 7 : 10, segT));
  const thinRingGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.022, isMobileEco ? 7 : 10, segT));

  const thighCapGeo = trackGeo(
    createAnatomicalLimbGeo('thigh', {
      length: 0.4,
      radiusTop: 0.072,
      radiusMid: 0.062,
      radiusBot: 0.046,
      muscleTone: 0.85,
      isMobileEco,
    })
  );
  const shinCapGeo = trackGeo(
    createAnatomicalLimbGeo('shin', {
      length: 0.4,
      radiusTop: 0.056,
      radiusMid: 0.056,
      radiusBot: 0.036,
      muscleTone: 0.85,
      isMobileEco,
    })
  );
  const upperArmCapGeo = trackGeo(
    createAnatomicalLimbGeo('upper_arm', {
      length: 0.28,
      radiusTop: 0.054,
      radiusMid: 0.048,
      radiusBot: 0.038,
      muscleTone: 0.84,
      isMobileEco,
    })
  );
  const forearmCapGeo = trackGeo(
    createAnatomicalLimbGeo('forearm', {
      length: 0.27,
      radiusTop: 0.046,
      radiusMid: 0.042,
      radiusBot: 0.031,
      muscleTone: 0.84,
      isMobileEco,
    })
  );

  const chestPlateGeo = trackGeo(createSculptedMorvanPlateGeo(0.16, 0.13, 0.16, 0.042));
  const hipPanelGeo = trackGeo(createSculptedMorvanPlateGeo(0.16, 0.12, 0.3, 0.032));
  const pouchGeo = trackGeo(createSculptedMorvanPlateGeo(0.095, 0.08, 0.1, 0.044));
  const morvanBootGeo = trackGeo(createMorvanBootGeo());
  const skullJawGeo = trackGeo(createSkullJawGeo());

  // Gaunt Contoured Robed Sorcerer Torso (sculpted ribcage, clavicles, narrow waist)
  const torsoGeo = trackGeo(
    createAnatomicalTorsoGeo({
      height: 0.61,
      waistRadius: 0.145,
      chestRadius: 0.228,
      depthRatio: 0.96,
      muscularity: 0.84,
      isMobileEco,
    })
  );

  // Tapered Sculpted Pelvis Core
  const pelvisGeo = trackGeo(
    createAnatomicalPelvisGeo({
      width: 0.158,
      height: 0.175,
      depthRatio: 0.88,
      isMobileEco,
    })
  );

  // Pleated Open-Front Sorcerer Coat / Robe Skirt (sculpted vertical cloth folds, legs visible in front)
  const longRobeGeo = trackGeo(createPleatedSorcererCoatGeo(isMobileEco));

  // Seamless Draped Shadow Sorcerer Cowl (replaces separate sphere + cone hood)
  const oracleHoodGeo = trackGeo(createSculptedSorcererCowlGeo(isMobileEco));
  const flaredCollarGeo = trackGeo(createFlaredSorcererCollarGeo(isMobileEco));
  const hexCrystalGeo = trackGeo(createFacetedCrystalGeo(0.038, 0.16));
  const skullCraniumGeo = trackGeo(createSculptedSkullCraniumGeo());
  const clavFiligreeGeo = trackGeo(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.015, 0.41, 0.175),
        new THREE.Vector3(0.092, 0.49, 0.155),
        new THREE.Vector3(0.165, 0.56, 0.095),
      ]),
      isMobileEco ? 8 : 12,
      0.011,
      6,
      false
    )
  );

  // Unkempt Tapered Dark Hair Locks Inside Cowl
  const hairLockGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0, 0.12, 0.028),
        new THREE.Vector3(0.048, 0.04, 0.075),
        new THREE.Vector3(0.056, -0.05, 0.065),
        new THREE.Vector3(0.038, -0.14, 0.032),
      ],
      0.024,
      0.014,
      isMobileEco ? 8 : 12
    )
  );

  // Swept Curved Obsidian Horns (proportional scale)
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.052, 0.08, 0.02),
    new THREE.Vector3(0.095, 0.2, -0.04),
    new THREE.Vector3(0.048, 0.3, -0.11),
  ]);
  const hornGeo = trackGeo(new THREE.TubeGeometry(hornCurve, isMobileEco ? 9 : 12, 0.022, 7, false));

  // Contoured Shin Boot & Forearm Vambrace Cuff
  const greaveGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.06, 0.0),
        new THREE.Vector2(0.082, 0.15),
        new THREE.Vector2(0.092, 0.32),
        new THREE.Vector2(0.074, 0.36),
      ],
      segR
    )
  );

  const cuffGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.05, 0.0),
        new THREE.Vector2(0.068, 0.12),
        new THREE.Vector2(0.076, 0.23),
        new THREE.Vector2(0.06, 0.26),
      ],
      segR
    )
  );

  // Curved Domed Shoulder Mantle Cap
  const pauldronDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.13, segS, segR, 0, Math.PI * 2, 0, Math.PI * 0.58)
  );
  const shoulderMantleStripGeo = trackGeo(
    createDrapedShadowCloakGeo(0.09, 0.13, 0.22, 0.014, true, isMobileEco ? 6 : 8, 4)
  );

  // --- Ground Contact Shadow & Combat Aura Ring ---
  const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  contactShadow.name = 'heroContactShadow';
  contactShadow.position.y = 0.015;
  contactShadow.scale.set(0.92, 1, 0.92);
  root.add(contactShadow);

  const auraGeo = trackGeo(new THREE.RingGeometry(0.62, 0.78, isMobileEco ? 24 : 36));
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

  // --- Articulated Pelvis & Torso Hierarchy (0.91m hip height for realistic 1:7.8 silhouette) ---
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.91, 0);
  bodyPivot.add(pelvisGroup);
  addMesh(pelvisGroup, pelvisGeo, darkUnderMat, 1.0, 1.0, 0.82, 0, 0, 0);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.06, 0);
  pelvisGroup.add(torsoPivot);

  // --- 1. ROBED LEGS (Hip + Knee Pivot) & SCULPTED OBSIDIAN SORCERER BOOTS ---
  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, -0.02, 0);
    addMesh(hip, thighCapGeo, darkUnderMat, 0.98, 1.0, 1.0, 0, -0.2, 0);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    addMesh(knee, shinCapGeo, darkUnderMat, 0.98, 1.0, 1.0, 0, -0.21, 0);
    addMesh(knee, greaveGeo, obsidianArmorMat, 0.98, 1.06, 1.02, 0, -0.42, 0.004);
    const bootTrim = addMesh(knee, torusGeo, violetTrimMat, 0.175, 0.175, 0.2, 0, -0.11, 0.008);
    bootTrim.rotation.x = Math.PI / 2;

    addMesh(knee, morvanBootGeo, obsidianArmorMat, 1, 1, 1, 0, -0.435, 0.065);
    const bootToePlate = addMesh(knee, chestPlateGeo, violetTrimMat, 0.58, 0.34, 0.52, 0, -0.418, 0.145);
    bootToePlate.rotation.x = -Math.PI * 0.36;

    return { hip, knee };
  };
  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  pelvisGroup.add(leftLeg, rightLeg);

  // --- 2. DARK-PURPLE RUNIC TUNIC, OPEN-FRONT COAT SKIRT, SKULL TALISMAN & CRYSTALS ---
  addMesh(torsoPivot, torsoGeo, obsidianArmorMat, 1.02, 1.0, 0.78, 0, -0.03, 0);
  addMesh(pelvisGroup, longRobeGeo, shadowClothMat, 1.02, 1.0, 0.96, 0, -0.66, 0);

  for (const side of [-1, 1] as const) {
    addMesh(torsoPivot, clavFiligreeGeo, violetTrimMat, side, 1, 1, 0, 0, 0);
  }

  // Skull Talisman Necklace Pendant over sternum/collarbone (contoured skull anatomy)
  const skullNeckCord = addMesh(torsoPivot, thinRingGeo, violetTrimMat, 0.21, 0.22, 0.14, 0, 0.56, 0.02);
  skullNeckCord.rotation.x = Math.PI / 2 + 0.34;
  const skullGroup = new THREE.Group();
  skullGroup.position.set(0, 0.5, 0.185);
  addMesh(skullGroup, skullCraniumGeo, boneTalismanMat, 1, 1, 1, 0, 0.015, 0);
  addMesh(skullGroup, skullJawGeo, boneTalismanMat, 1, 1, 1, 0, -0.028, 0.012);
  for (const s of [-1, 1] as const) {
    addMesh(skullGroup, sphereGeo, skullSocketMat, 0.022, 0.02, 0.018, s * 0.017, 0.014, 0.034);
  }
  torsoPivot.add(skullGroup);

  // Central Sternum Faceted Amethyst Crystal framed in Metallic Violet
  const chestFrame = addMesh(torsoPivot, torusGeo, violetTrimMat, 0.14, 0.16, 0.18, 0, 0.33, 0.195);
  chestFrame.rotation.z = Math.PI / 4;
  const chestCrystal = addMesh(torsoPivot, hexCrystalGeo, crystalGlowMat, 0.95, 0.85, 0.85, 0, 0.33, 0.215);

  // Flared Sculpted Gothic Arcane Collar & Anatomical Neck Bridge
  const neckBridgeGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.082, 0.0),
        new THREE.Vector2(0.062, 0.05),
        new THREE.Vector2(0.06, 0.11),
        new THREE.Vector2(0.07, 0.145),
      ],
      segR
    )
  );
  addMesh(torsoPivot, neckBridgeGeo, darkUnderMat, 1, 1, 0.95, 0, 0.57, 0.01);
  addMesh(torsoPivot, flaredCollarGeo, shadowClothMat, 1.0, 1.0, 1.0, 0, 0.54, 0.0);
  addMesh(torsoPivot, flaredCollarGeo, violetTrimMat, 1.03, 1.04, 1.03, 0, 0.545, -0.005);

  // Armored Arcane Belt + Twin Spell Pouches + Embedded Belt Crystal + Pleated Runic Vestment
  const belt = addMesh(pelvisGroup, torusGeo, leatherMat, 0.37, 0.31, 0.48, 0, 0.03, 0);
  belt.rotation.x = Math.PI / 2;
  const beltTrim = addMesh(pelvisGroup, torusGeo, violetTrimMat, 0.38, 0.32, 0.18, 0, 0.055, 0);
  beltTrim.rotation.x = Math.PI / 2;
  addMesh(pelvisGroup, chestPlateGeo, violetTrimMat, 0.65, 0.58, 0.62, 0, 0.03, 0.165);
  addMesh(pelvisGroup, hexCrystalGeo, crystalGlowMat, 0.72, 0.56, 0.72, 0, 0.03, 0.19);
  for (const side of [-1, 1] as const) {
    const pouch = addMesh(pelvisGroup, pouchGeo, leatherMat, 1, 1, 1, side * 0.17, 0.0, 0.085);
    pouch.rotation.y = side * 0.65;
    addMesh(pouch, hexCrystalGeo, violetTrimMat, 0.32, 0.25, 0.32, 0, 0.015, 0.03);
  }

  const frontVestGeo = trackGeo(createDrapedShadowCloakGeo(0.11, 0.15, 0.56, 0.015, true, isMobileEco ? 6 : 8, 5));
  const frontVestment = addMesh(pelvisGroup, frontVestGeo, runicRobeMat, 1, 1, 1, 0, -0.02, 0.165);
  frontVestment.rotation.x = -0.09;

  for (const side of [-1, 1] as const) {
    const hipPanel = new THREE.Group();
    hipPanel.position.set(side * 0.195, -0.02, 0.015);
    hipPanel.rotation.z = side * 0.16;
    const hp = addMesh(hipPanel, hipPanelGeo, obsidianArmorMat, 1, 1, 1, 0, -0.14, 0);
    hp.rotation.y = side * Math.PI * 0.5;
    const hpTrim = addMesh(hipPanel, torusGeo, violetTrimMat, 0.14, 0.08, 0.12, 0, -0.28, 0);
    hpTrim.rotation.set(Math.PI * 0.5, side * Math.PI * 0.5, 0);
    addMesh(hipPanel, hexCrystalGeo, crystalGlowMat, 0.52, 0.62, 0.52, side * 0.028, -0.14, 0.015);
    pelvisGroup.add(hipPanel);
  }

  // --- 3. JAGGED TATTERED CLOTH & OBSIDIAN SHOULDER MANTLE WITH FACETED CRYSTALS ---
  const shoulderX = 0.27;
  for (const side of [-1, 1] as const) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * shoulderX, 0.49, 0);
    pGroup.rotation.z = -side * 0.22;

    const topDome = addMesh(pGroup, pauldronDomeGeo, obsidianArmorMat, 1.05, 0.88, 1.08, side * 0.015, 0.015, 0);
    topDome.rotation.z = -side * 0.34;
    const trimRim = addMesh(pGroup, torusGeo, violetTrimMat, 0.26, 0.27, 0.18, side * 0.02, -0.005, 0);
    trimRim.rotation.set(Math.PI / 2, 0, -side * 0.34);

    // Jagged draped tattered mantle hanging off the outer shoulder
    const mantleDrape = addMesh(pGroup, shoulderMantleStripGeo, shadowClothMat, 1, 1, 1, side * 0.085, 0.01, 0);
    mantleDrape.rotation.set(0, side * Math.PI * 0.5, side * 0.38);

    const crystalMain = addMesh(pGroup, hexCrystalGeo, crystalGlowMat, 0.72, 1.15, 0.72, side * 0.06, 0.13, 0);
    crystalMain.rotation.z = -side * 0.42;
    const crystalSub = addMesh(pGroup, hexCrystalGeo, crystalGlowMat, 0.54, 0.78, 0.54, side * 0.11, 0.085, 0.04);
    crystalSub.rotation.z = -side * 0.68;

    torsoPivot.add(pGroup);
  }

  // --- 4. FITTED POINTED SHADOW COWL, GAUNT FACE, HAIR STRANDS & GLOWING VIOLET EYES ---
  const head = new THREE.Group();
  head.position.set(0, 0.67, 0.015);

  // Sculpted gaunt sorcerer face + detailed glowing eyes, brows & ears + unkempt dark hair locks framing cheeks
  const sculptedHeadGeo = trackGeo(
    createSculptedHumanHeadGeo({
      width: 0.098,
      height: 0.124,
      depth: 0.106,
      jawWidth: 0.78,
      cheekHollow: 0.94,
      browProminence: 1.35,
      noseProminence: 1.06,
      isMobileEco,
    })
  );
  addMesh(head, sculptedHeadGeo, voidFaceMat, 1, 1, 1, 0, 0.052, 0.01);
  const faceRig = buildDetailedHumanEyesAndEars(head, {
    eyeOffsetX: 0.037,
    eyeOffsetY: 0.064,
    eyeOffsetZ: 0.106,
    eyeScale: 0.98,
    irisColor: 0xc084fc,
    irisEmissive: 0x9333ea,
    irisEmissiveIntensity: 0.95,
    browColor: 0x140d1c,
    headCenterY: 0.052,
    headCenterZ: 0.01,
    headWidth: 0.098,
    headHeight: 0.124,
    headDepth: 0.106,
    skinPreset: 'gaunt',
    lipColor: 0x6b4b75,
    skinMat: voidFaceMat,
    trackGeo,
    trackMat,
    eyebrowArchTilt: -0.28,
  });
  for (const side of [-1, 1] as const) {
    const lock = addMesh(head, hairLockGeo, hairMat, side, 1, 1, side * 0.055, 0.0, 0.015);
    lock.rotation.y = side * 0.16;
  }

  // Seamless Sculpted Draped Sorcerer Cowl + Metallic Violet Diadem & Amethyst Gem
  addMesh(head, oracleHoodGeo, shadowClothMat, 1.0, 1.0, 1.0, 0, 0.0, 0.0);

  const hoodRim = addMesh(head, torusGeo, violetTrimMat, 0.3, 0.32, 0.16, 0, 0.125, 0.01);
  hoodRim.rotation.x = Math.PI / 2 - 0.14;
  addMesh(head, hexCrystalGeo, crystalGlowMat, 0.45, 0.42, 0.42, 0, 0.14, 0.155);

  // Twin Curved Obsidian Horns
  for (const side of [-1, 1] as const) {
    const horn = addMesh(head, hornGeo, obsidianArmorMat, side * 0.95, 0.95, 0.95, side * 0.085, 0.13, 0.02);
    horn.rotation.z = -side * 0.08;
  }
  torsoPivot.add(head);

  // --- 5. SEAMLESS DRAPED FLOWING SHADOW CLOAK WITH GLOWING RUNES ---
  const cape = new THREE.Group();
  cape.position.set(0, 0.51, -0.165);

  for (const side of [-1, 1] as const) {
    addMesh(cape, octaGeo, violetTrimMat, 0.08, 0.08, 0.07, side * 0.18, -0.015, 0.045);
    addMesh(cape, octaGeo, crystalGlowMat, 0.042, 0.058, 0.042, side * 0.18, -0.015, 0.08);
  }

  const capeSheetGeo = trackGeo(
    createDrapedShadowCloakGeo(0.2, 0.44, 1.32, 0.04, true, isMobileEco ? 10 : 14, isMobileEco ? 10 : 14)
  );
  const capePosAttr = capeSheetGeo.getAttribute('position') as THREE.BufferAttribute;
  const capeUvAttr = capeSheetGeo.getAttribute('uv') as THREE.BufferAttribute;
  const capeRestPos = Float32Array.from(capePosAttr.array as Float32Array);

  const capeSeg1 = new THREE.Group();
  capeSeg1.rotation.x = 0.14;
  addMesh(capeSeg1, capeSheetGeo, runicRobeMat, 1, 1, 1, 0, 0, -0.01);
  const capeCollarArc = addMesh(capeSeg1, torusGeo, violetTrimMat, 0.4, 0.18, 0.18, 0, -0.008, 0);
  capeCollarArc.rotation.x = Math.PI / 2;

  cape.add(capeSeg1);
  torsoPivot.add(cape);

  // --- 6. ARMORED ARCANE ARMS (0.28m + 0.28m), GAUNTLETS & LEVITATING LEFT-HAND ORB ---
  const elbowBridgeGeo = trackGeo(createAnatomicalJointBridgeGeo(0.044, isMobileEco));
  const buildArm = (side: -1 | 1): { arm: THREE.Group; forearm: THREE.Group; handRig: HandRigHandle } => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderX + 0.02), 0.475, 0);
    addMesh(arm, upperArmCapGeo, shadowClothMat, 0.94, 1.0, 0.94, 0, -0.15, 0);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.28, 0);
    arm.add(forearm);

    addMesh(forearm, elbowBridgeGeo, obsidianArmorMat, 1, 1, 1, side * 0.008, 0, -0.015);
    addMesh(forearm, forearmCapGeo, shadowClothMat, 0.94, 1.0, 0.94, 0, -0.14, 0);
    addMesh(forearm, cuffGeo, obsidianArmorMat, 1.0, 1.0, 1.0, 0, -0.26, 0);
    const rim = addMesh(forearm, torusGeo, violetTrimMat, 0.145, 0.145, 0.18, 0, -0.22, 0);
    rim.rotation.x = Math.PI / 2;
    addMesh(forearm, octaGeo, crystalGlowMat, 0.04, 0.075, 0.04, side * 0.062, -0.14, 0.025);
    const handRig = buildArticulatedHandRig({
      palmMat: obsidianArmorMat,
      fingerMat: voidFaceMat,
      knuckleMat: violetTrimMat,
      scale: 0.95,
      side,
      gripCurl: side === 1 ? 0.85 : 0.3,
      trackGeo,
    });
    handRig.group.position.set(0, -0.28, 0.018);
    handRig.group.rotation.x = 0.32;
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

  // Levitating Purple Arcane Energy Sphere hovering above open left palm
  const leftHandOrbGroup = new THREE.Group();
  leftHandOrbGroup.position.set(0, -0.26, 0.16);
  const leftHandCore = new THREE.Mesh(icosaGeo, crystalGlowMat);
  leftHandCore.scale.setScalar(0.085);
  const leftHandAuraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const leftHandAura = new THREE.Mesh(sphereGeo, leftHandAuraMat);
  leftHandAura.scale.setScalar(0.16);
  const leftHandRing = new THREE.Mesh(thinRingGeo, violetTrimMat);
  leftHandRing.scale.setScalar(0.21);
  leftHandOrbGroup.add(leftHandCore, leftHandAura, leftHandRing);
  leftForearm.add(leftHandOrbGroup);

  // --- 7. PROPORTIONAL TWISTED SHADOW STAFF (Right Hand) ---
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.26, 0.1);
  rightForearm.add(weaponPivot);

  const shaftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.68, 0),
    new THREE.Vector3(0.022, -0.2, 0.015),
    new THREE.Vector3(-0.022, 0.3, -0.015),
    new THREE.Vector3(0.015, 0.72, 0.02),
    new THREE.Vector3(0, 1.06, 0.045),
  ]);
  const staffShaftGeo = trackGeo(
    new THREE.TubeGeometry(shaftCurve, isMobileEco ? 16 : 24, 0.032, isMobileEco ? 6 : 8, false)
  );
  addMesh(weaponPivot, staffShaftGeo, obsidianArmorMat);

  const energyCoilPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = t * Math.PI * 6;
    const r = 0.054 + Math.sin(t * Math.PI) * 0.016;
    energyCoilPts.push(new THREE.Vector3(Math.cos(a) * r, -0.56 + t * 1.62, Math.sin(a) * r + 0.015));
  }
  const staffCoilGeo = trackGeo(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(energyCoilPts), isMobileEco ? 24 : 36, 0.012, 6, false)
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

  for (const sy of [-0.6, 0.06, 0.74, 1.0]) {
    const col = addMesh(weaponPivot, torusGeo, violetTrimMat, 0.095, 0.095, 0.28, 0, sy, 0.02);
    col.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const prong = addMesh(
      weaponPivot,
      hornGeo,
      obsidianArmorMat,
      0.75,
      0.85,
      0.75,
      Math.cos(a) * 0.06,
      1.02,
      0.045 + Math.sin(a) * 0.06
    );
    prong.rotation.y = a;
  }

  // Floating Faceted Purple Crystal at Staff Tip inside Twin Gyro-Rings
  const staffCrownGroup = new THREE.Group();
  staffCrownGroup.position.set(0, 1.32, 0.06);
  const staffCrystal = addMesh(staffCrownGroup, hexCrystalGeo, crystalGlowMat, 1.35, 1.4, 1.35, 0, 0, 0);
  const gyroA = addMesh(staffCrownGroup, thinRingGeo, violetTrimMat, 0.34, 0.34, 0.34, 0, 0, 0);
  const gyroB = addMesh(staffCrownGroup, thinRingGeo, crystalGlowMat, 0.24, 0.24, 0.24, 0, 0, 0);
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
      size: 0.08,
      map: pbr.voidSparkSprite,
      color: 0xe879f9,
      transparent: true,
      alphaTest: 0.03,
      opacity: 0.85,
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
      const r = 0.44 + Math.sin(u * Math.PI) * 0.14;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.2 + u * 1.44, Math.sin(a) * r));
    }
    const tGeo = trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.015, 5, false));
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
      color: 0x7e22ce,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const seekingOrbs: SeekingOrbUnit[] = [];
  const TOTAL_ORBS = isMobileEco ? 5 : 7;

  for (let i = 0; i < TOTAL_ORBS; i++) {
    const isExtra = i >= 3;
    const g = new THREE.Group();
    const core = new THREE.Mesh(icosaGeo, crystalGlowMat);
    core.scale.setScalar(isExtra ? 0.1 : 0.12);
    const shell = new THREE.Mesh(sphereGeo, orbShellMat);
    shell.scale.setScalar(isExtra ? 0.21 : 0.25);
    const ring = new THREE.Mesh(thinRingGeo, violetTrimMat);
    ring.scale.setScalar(isExtra ? 0.3 : 0.36);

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
      baseHeight: 1.24 + (i % 3) * 0.22,
      baseRadius: 0.84 + (i % 2) * 0.12,
      isExtraStormOrb: isExtra,
    });
  }

  // --- 10. SPELL VFX: EXPLOSÃO ARCANA SHOCKWAVE + APOCALIPSE DO ORÁCULO GROUND CIRCLE ---
  const novaRingGeo = trackGeo(new THREE.RingGeometry(0.45, 0.92, isMobileEco ? 24 : 36));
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

  const smoothNovaGeo = trackGeo(new THREE.SphereGeometry(0.5, isMobileEco ? 14 : 22, isMobileEco ? 10 : 16));
  const novaDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  const novaDomeMesh = new THREE.Mesh(smoothNovaGeo, novaDomeMat);
  novaDomeMesh.position.y = 1.05;
  novaDomeMesh.visible = false;
  root.add(novaDomeMesh);

  const ultimateCircleGeo = trackGeo(new THREE.PlaneGeometry(2.15, 2.15));
  ultimateCircleGeo.rotateX(-Math.PI / 2);
  const ultimateCircleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.apocalypseSealTexture,
      color: 0xe879f9,
      transparent: true,
      alphaTest: 0.02,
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

  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.58, 0.85, 2.7, isMobileEco ? 12 : 18, 1, true));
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
  ultimatePillarMesh.position.y = 1.35;
  ultimatePillarMesh.visible = false;
  root.add(ultimatePillarMesh);

  // Run-Trail Violet Magic Particles
  const BODY_MOTES = isMobileEco ? 12 : 20;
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
      size: 0.088,
      map: pbr.voidSparkSprite,
      color: 0xc084fc,
      transparent: true,
      alphaTest: 0.03,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  root.add(new THREE.Points(bMoteGeo, bMoteMat));

  // --- 11. PROTECTIVE SHIELD DOME (Refined Smooth Aura + Orbital Ward Rings, zero faceted lines) ---
  const shieldDome = new THREE.Group();
  shieldDome.position.y = 1.05;
  shieldDome.visible = false;
  const domeShellGeo = trackGeo(new THREE.SphereGeometry(0.95, isMobileEco ? 16 : 24, isMobileEco ? 12 : 18));
  const domeShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  const domeRingGeo = trackGeo(new THREE.TorusGeometry(0.95, 0.016, 8, isMobileEco ? 24 : 36));
  const domeRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd8b4fe,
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
  shieldDome.add(new THREE.Mesh(domeShellGeo, domeShellMat), domeRingA, domeRingB);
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
  let rigMountPose: MountPoseState | null = null;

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
      rigMountPose = pose;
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
        auraRing.visible = false;
        contactShadow.visible = false;
        shieldDome.visible = false;
        ultimateCircleMesh.visible = false;
        ultimatePillarMesh.visible = false;
        return;
      }
      rig.deathProgress = 0;
      const mountBlend = rigMountPose?.active ? THREE.MathUtils.clamp(rigMountPose.blend, 0, 1) : 0;
      const isMounted = mountBlend > 0.02;
      auraRing.visible = !isMounted;
      contactShadow.visible = !isMounted;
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

      let targetLeftLegX = isShowcaseRun ? 0.28 : stride;
      let targetRightLegX = isShowcaseRun ? 0.42 : -stride;
      let targetLeftKneeX = isShowcaseRun ? 0.32 : (0.06 + Math.max(0, -Math.sin(phase)) * 0.45) * moveWeight + 0.06 * idleWeight;
      let targetRightKneeX = isShowcaseRun ? 0.44 : (0.06 + Math.max(0, Math.sin(phase)) * 0.45) * moveWeight + 0.06 * idleWeight;
      let targetLeftLegZ = -0.04 * idleWeight;
      let targetRightLegZ = 0.04 * idleWeight;

      let targetLeftArmX = -0.52 * idleWeight + (-0.28 - stride * 0.35) * moveWeight + hover * 0.06 * idleWeight;
      let targetLeftArmY = 0.26 * idleWeight;
      let targetLeftArmZ = -0.2 * idleWeight;
      let targetLeftForeX = -0.45 * idleWeight - 0.22 * moveWeight;

      let targetRightArmX = -0.34 + stride * 0.28 - hover * 0.06 * idleWeight;
      let targetRightArmY = -0.1 * idleWeight;
      let targetRightArmZ = 0.2 * idleWeight;
      let targetRightForeX = -0.32 * idleWeight - 0.16 * moveWeight;

      let targetWeaponRotX = 0.36;
      let targetWeaponRotZ = -0.14;
      let targetTorsoPitch =
        (isShowcaseRun ? 0.24 : 0.09) * animSpeedRatio +
        hover * 0.024 * idleWeight +
        heroRecoilPitch;
      let targetTorsoTwist = Math.sin(phase) * 0.1 * animSpeedRatio;
      let targetTorsoRoll = Math.cos(phase) * 0.04 * animSpeedRatio;
      let targetBodyY = isShowcaseRun
        ? 0.16 + Math.sin(elapsedSec * 4.5) * 0.05
        : isShowcaseWalk
          ? Math.abs(Math.sin(phase)) * 0.055
          : (0.08 + hover * 0.04) * idleWeight + Math.abs(Math.sin(phase)) * 0.07 * moveWeight;

      let spellBoost = 0;
      let novaRingOp = 0;
      let novaRingScale = 0.6;
      let novaDomeOp = 0;
      let novaDomeScale = 0.6;
      let ultimateCircleOp = 0;
      let ultimatePillarOp = 0;
      let defendShieldActive = false;

      const isShowcaseAttack = showcaseAction === 'attack' && player.swingAnimTimer <= 0;
      const isDefend = showcaseAction === 'defend';
      const isDamage = showcaseAction === 'damage';
      const isNova = showcaseAction === 'spell_nova';
      const isStorm = showcaseAction === 'spell_storm' || showcaseAction === 'skill';
      const isUltimate = showcaseAction === 'ultimate' || rig.specialSpinTimer > 0;
      const isVictory = showcaseAction === 'victory';

      if (player.swingAnimTimer > 0 || isShowcaseAttack) {
        const cycle = isShowcaseAttack ? 1.4 : 0.22;
        const p = isShowcaseAttack
          ? (actionElapsed % cycle) / cycle
          : 1 - player.swingAnimTimer / 0.22;
        const pulse = Math.sin(Math.min(1, p * 1.45) * Math.PI);
        targetRightArmX = -1.12 - pulse * 0.35;
        targetRightArmY = -0.2 + pulse * 0.45;
        targetRightForeX = -0.34 + pulse * 0.14;
        targetLeftArmX = -1.18 - pulse * 0.25;
        targetLeftArmZ = -0.15;
        targetLeftForeX = -0.32 + pulse * 0.16;
        targetTorsoTwist = -0.28 * pulse;
        targetTorsoPitch = 0.12 * pulse;
        targetWeaponRotX = 0.55;
        spellBoost = 0.9 * pulse;
      } else if (isDefend) {
        const dPulse = Math.sin(elapsedSec * 4.0);
        defendShieldActive = true;
        targetBodyY = 0.12 + dPulse * 0.025;
        targetTorsoPitch = 0.08;
        targetTorsoTwist = -0.32;
        targetRightArmX = -0.82;
        targetRightArmY = 0.45;
        targetRightArmZ = 0.16;
        targetRightForeX = -0.45;
        targetLeftArmX = -0.96;
        targetLeftArmY = -0.24;
        targetLeftArmZ = -0.32;
        targetLeftForeX = -0.48;
        targetLeftKneeX = 0.18;
        targetRightKneeX = 0.24;
        targetWeaponRotX = -0.22;
        ultimateCircleOp = 0.44 + dPulse * 0.12;
        spellBoost = 1.1;
      } else if (isNova) {
        const p = (actionElapsed % 1.8) / 1.8;
        if (p < 0.42) {
          const ch = p / 0.42;
          targetBodyY = 0.14 + ch * 0.16;
          targetLeftArmX = -0.92;
          targetLeftArmY = 0.65 * ch;
          targetLeftForeX = -0.38;
          targetRightArmX = -0.92;
          targetRightArmY = -0.65 * ch;
          targetRightForeX = -0.38;
          targetTorsoPitch = 0.18 * ch;
          spellBoost = ch * 1.1;
        } else {
          const ex = (p - 0.42) / 0.58;
          const burst = Math.pow(ex, 0.55);
          targetBodyY = 0.3 - ex * 0.14;
          targetLeftArmX = -1.2;
          targetLeftArmZ = -1.15 * Math.sin(Math.min(1, ex * 1.4) * Math.PI * 0.5);
          targetLeftForeX = -0.15;
          targetRightArmX = -1.2;
          targetRightArmZ = 1.15 * Math.sin(Math.min(1, ex * 1.4) * Math.PI * 0.5);
          targetRightForeX = -0.15;
          targetTorsoPitch = -0.18 * (1 - ex);
          novaRingOp = Math.max(0, (1 - ex) * 0.85);
          novaRingScale = 0.45 + burst * 1.55;
          novaDomeOp = Math.max(0, (1 - ex * 1.45) * 0.28);
          novaDomeScale = 0.72 + burst * 1.35;
          spellBoost = Math.max(0.2, 1.5 - ex * 1.2);
        }
      } else if (isStorm) {
        const sPulse = Math.sin(elapsedSec * 4.2);
        targetBodyY = 0.2 + sPulse * 0.05;
        targetRightArmX = -1.82 + sPulse * 0.12;
        targetRightArmZ = 0.45;
        targetRightForeX = -0.26;
        targetLeftArmX = -1.25;
        targetLeftArmZ = -0.58;
        targetLeftForeX = -0.34;
        targetTorsoPitch = -0.1;
        targetWeaponRotX = -0.12;
        ultimateCircleOp = 0.42 + sPulse * 0.12;
        spellBoost = 1.25;
      } else if (isUltimate) {
        const uCycle = 2.6;
        const p =
          rig.specialSpinTimer > 0
            ? 1 - rig.specialSpinTimer / 0.85
            : (actionElapsed % uCycle) / uCycle;
        const rise = Math.sin(Math.min(1, p * 1.25) * Math.PI * 0.5);
        targetBodyY = 0.38 + rise * 0.22 + Math.sin(elapsedSec * 5.0) * 0.04;
        targetLeftLegX = 0.22;
        targetRightLegX = 0.36;
        targetLeftKneeX = 0.36;
        targetRightKneeX = 0.48;
        targetRightArmX = -2.35;
        targetRightArmZ = 0.24;
        targetRightForeX = -0.28;
        targetLeftArmX = -2.02;
        targetLeftArmZ = -0.55;
        targetLeftForeX = -0.25;
        targetTorsoPitch = -0.16;
        targetWeaponRotX = -0.32;
        ultimateCircleOp = 0.88 + Math.sin(elapsedSec * 8) * 0.12;
        ultimatePillarOp = 0.28 + Math.sin(elapsedSec * 10) * 0.1;
        novaRingOp = p > 0.45 ? Math.max(0, (1 - ((p - 0.45) / 0.55)) * 0.88) : 0;
        novaRingScale = 0.8 + Math.max(0, p - 0.45) * 4.2;
        spellBoost = 1.6;
      } else if (isVictory) {
        const vPulse = Math.sin(elapsedSec * 2.8);
        targetBodyY = 0.18 + vPulse * 0.04;
        targetRightArmX = -1.75 + vPulse * 0.06;
        targetRightArmZ = 0.42;
        targetRightForeX = -0.24;
        targetLeftArmX = -1.24;
        targetLeftArmZ = -0.52;
        targetLeftForeX = -0.32;
        targetTorsoPitch = -0.08;
        targetWeaponRotX = -0.15;
        ultimateCircleOp = 0.55 + vPulse * 0.14;
        spellBoost = 1.15;
      } else if (isDamage) {
        const dmgT = actionElapsed % 1.2;
        if (dmgT < 0.08) heroFlashCountdown = 0.08;
        const stagger = dmgT < 0.35 ? Math.sin((dmgT / 0.35) * Math.PI) : 0;
        targetTorsoPitch = -0.28 * stagger;
        targetTorsoTwist = -0.26 * stagger;
        targetTorsoRoll = 0.14 * stagger;
        targetRightArmZ = 0.2 + 0.44 * stagger;
        targetLeftArmZ = -0.2 - 0.38 * stagger;
        targetLeftKneeX = 0.24 * stagger;
        targetRightKneeX = 0.24 * stagger;
      }

      if (mountBlend > 0.005 && rigMountPose) {
        const mb = mountBlend;
        targetLeftLegX = THREE.MathUtils.lerp(targetLeftLegX, -0.78, mb);
        targetRightLegX = THREE.MathUtils.lerp(targetRightLegX, -0.78, mb);
        targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 1.15, mb);
        targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 1.15, mb);
        targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, -0.52, mb);
        targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, 0.52, mb);
        if (player.swingAnimTimer <= 0 && rig.specialSpinTimer <= 0) {
          targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -0.76, mb);
          targetLeftArmY = THREE.MathUtils.lerp(targetLeftArmY, 0.14, mb);
          targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, -0.14, mb);
          targetLeftForeX = THREE.MathUtils.lerp(targetLeftForeX, -0.52, mb);
        }
        targetBodyY = THREE.MathUtils.lerp(targetBodyY, 0, mb);
        targetTorsoPitch = THREE.MathUtils.lerp(
          targetTorsoPitch,
          0.12 + rigMountPose.leanPitch + heroRecoilPitch,
          mb
        );
        targetTorsoRoll = THREE.MathUtils.lerp(targetTorsoRoll, rigMountPose.bankRoll * 0.45, mb);
      }

      const jointLambda = isShowcaseAttack || isNova ? 20 : 13;
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, targetLeftLegX, 14, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, targetRightLegX, 14, dt);
      leftLeg.rotation.z = THREE.MathUtils.damp(leftLeg.rotation.z, targetLeftLegZ, 14, dt);
      rightLeg.rotation.z = THREE.MathUtils.damp(rightLeg.rotation.z, targetRightLegZ, 14, dt);
      leftLegRig.knee.rotation.x = THREE.MathUtils.damp(leftLegRig.knee.rotation.x, targetLeftKneeX, 14, dt);
      rightLegRig.knee.rotation.x = THREE.MathUtils.damp(rightLegRig.knee.rotation.x, targetRightKneeX, 14, dt);

      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, jointLambda, dt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, targetLeftArmY, jointLambda, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 14, dt);
      leftForearm.rotation.x = THREE.MathUtils.damp(leftForearm.rotation.x, targetLeftForeX, jointLambda, dt);

      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, jointLambda, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRightArmY, jointLambda, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, 14, dt);
      rightForearm.rotation.x = THREE.MathUtils.damp(rightForearm.rotation.x, targetRightForeX, jointLambda, dt);

      weaponPivot.rotation.x = THREE.MathUtils.damp(weaponPivot.rotation.x, targetWeaponRotX, 16, dt);
      weaponPivot.rotation.z = THREE.MathUtils.damp(weaponPivot.rotation.z, targetWeaponRotZ, 16, dt);

      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, targetBodyY, 12, dt);
      bodyPivot.position.z = heroRecoilZ;
      bodyPivot.rotation.set(0, 0, 0);
      torsoPivot.rotation.x = THREE.MathUtils.damp(torsoPivot.rotation.x, targetTorsoPitch, 14, dt);
      torsoPivot.rotation.y = THREE.MathUtils.damp(torsoPivot.rotation.y, targetTorsoTwist, 14, dt);
      torsoPivot.rotation.z = THREE.MathUtils.damp(torsoPivot.rotation.z, targetTorsoRoll, 14, dt);

      const targetHeadY =
        -torsoPivot.rotation.y * 0.65 +
        (showcaseAction === 'idle' ? Math.sin(elapsedSec * 1.15) * 0.1 : 0);
      const targetHeadX = isUltimate ? -0.24 : -torsoPivot.rotation.x * 0.3 + hover * 0.03 * idleWeight;
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 12, dt);
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, targetHeadX, 12, dt);

      const mountWindExtra = rigMountPose?.active
        ? rigMountPose.isBoosting
          ? 0.46
          : rigMountPose.isMoving
            ? 0.26
            : 0.12
        : 0;
      const windAmp =
        (isShowcaseRun ? 0.5 : 0.22 + animSpeedRatio * 0.25) * moveWeight +
        (isUltimate || isStorm || isVictory ? 0.24 : 0.1) * idleWeight +
        mountWindExtra * mountBlend;
      const windSpeed =
        rigMountPose?.active && (rigMountPose.isMoving || rigMountPose.isBoosting)
          ? rigMountPose.isBoosting
            ? 10.2
            : 7.2
          : isShowcaseRun
            ? 7.6
            : isUltimate
              ? 5.2
              : 2.4;
      const w1 = Math.sin(elapsedSec * windSpeed);

      capeSeg1.rotation.x = THREE.MathUtils.damp(capeSeg1.rotation.x, 0.14 + windAmp * 0.72 + w1 * 0.06, 10, dt);
      capeSeg1.rotation.z = THREE.MathUtils.damp(capeSeg1.rotation.z, Math.cos(elapsedSec * 1.5) * 0.035, 10, dt);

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

      frontVestment.rotation.x = -0.09 + Math.max(0, stride * 0.28) + Math.sin(elapsedSec * 2.2) * 0.025;

      staffCrystal.rotation.y = elapsedSec * (2.2 + spellBoost * 2.4);
      staffCrystal.position.y = Math.sin(elapsedSec * 3.4) * 0.035;
      gyroA.rotation.y = elapsedSec * (2.6 + spellBoost * 2.0);
      gyroA.rotation.x = elapsedSec * 1.2;
      gyroB.rotation.z = -elapsedSec * (3.1 + spellBoost * 2.2);
      staffCoilMat.opacity = Math.min(0.85, 0.52 + Math.sin(elapsedSec * 4.2) * 0.16 + spellBoost * 0.22);

      leftHandOrbGroup.position.y = -0.24 + Math.sin(elapsedSec * 3.8) * 0.026;
      leftHandCore.rotation.y = elapsedSec * 2.4;
      leftHandRing.rotation.x = elapsedSec * 2.8;
      leftHandRing.rotation.y = -elapsedSec * 2.1;
      leftHandAuraMat.opacity = Math.min(0.55, 0.22 + Math.sin(elapsedSec * 4.5) * 0.08 + spellBoost * 0.2);
      leftHandOrbGroup.scale.setScalar(1.0 + spellBoost * 0.26 + Math.sin(elapsedSec * 6) * 0.05);
      bodyEnergyGroup.rotation.y = elapsedSec * (0.95 + spellBoost * 1.2);
      tendrilMat.opacity = Math.min(0.58, 0.22 + spellBoost * 0.2 + Math.sin(elapsedSec * 3.2) * 0.06);

      const glowPulse = 0.88 + Math.sin(elapsedSec * 3.1) * 0.14 + spellBoost * 0.28;
      crystalGlowMat.emissiveIntensity =
        computeBloomEmissiveIntensity(violetGlowCol, 0.8, 0.92, 1.4) * glowPulse;
      runicRobeMat.emissiveIntensity = 0.68 + Math.sin(elapsedSec * 2.8) * 0.18 + spellBoost * 0.35;
      const ccPulse = 1 + Math.sin(elapsedSec * 3.1) * 0.05;
      chestCrystal.scale.set(0.95 * ccPulse, 0.85 * ccPulse, 0.85 * ccPulse);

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
          const p = (actionElapsed % 1.8) / 1.8;
          const r = p < 0.42 ? THREE.MathUtils.lerp(0.95, 0.34, p / 0.42) : THREE.MathUtils.lerp(0.34, 1.55, (p - 0.42) / 0.58);
          const a = orb.basePhase + elapsedSec * 3.8;
          orb.group.position.set(Math.cos(a) * r, 1.25 + Math.sin(elapsedSec * 4 + i) * 0.16, Math.sin(a) * r);
        } else if (isStorm) {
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
          const cycle = (actionElapsed * 0.72 + i * 0.18) % 1;
          const a = i * ((Math.PI * 2) / seekingOrbs.length) + elapsedSec * 0.9;
          const r = 1.0 + (i % 2) * 0.5;
          if (cycle < 0.68) {
            const drop = Math.pow(cycle / 0.68, 1.6);
            orb.group.position.set(Math.cos(a) * r, THREE.MathUtils.lerp(2.7, 0.22, drop), Math.sin(a) * r);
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
          const a = orb.basePhase + elapsedSec * 2.3;
          orb.group.position.set(
            Math.cos(a) * 0.95,
            1.72 + Math.sin(elapsedSec * 3.0 + i * 2.1) * 0.14,
            Math.sin(a) * 0.95
          );
        } else {
          const speedMult = isShowcaseRun ? 2.4 : 1.15;
          const a = orb.basePhase + elapsedSec * speedMult;
          const r = orb.baseRadius + Math.sin(elapsedSec * 1.9 + i * 1.7) * 0.1;
          const y =
            bodyPivot.position.y +
            orb.baseHeight +
            Math.sin(elapsedSec * 2.6 + i * 2.1) * 0.16;
          orb.group.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        }
      }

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

      const sArr = sMoteAttr.array as Float32Array;
      for (let i = 0; i < STAFF_MOTES; i++) {
        const idx = i * 3;
        const a = sMotePhase[i] + elapsedSec * (2.4 + spellBoost * 1.6);
        const r = 0.18 + (i % 3) * 0.06 + spellBoost * 0.06;
        sArr[idx] = Math.cos(a) * r;
        sArr[idx + 1] = Math.sin(elapsedSec * 2.8 + i) * 0.22;
        sArr[idx + 2] = Math.sin(a) * r;
      }
      sMoteAttr.needsUpdate = true;

      const bArr = bMoteAttr.array as Float32Array;
      for (let i = 0; i < BODY_MOTES; i++) {
        const idx = i * 3;
        const a = bMotePhase[i] + elapsedSec * (isShowcaseRun ? 2.5 : 1.1 + spellBoost);
        const r = 0.56 + (i % 4) * 0.08;
        const y = ((elapsedSec * (0.45 + spellBoost * 0.4) + i / BODY_MOTES) % 1) * 1.85;
        bArr[idx] = Math.cos(a) * r;
        bArr[idx + 1] = y;
        bArr[idx + 2] = Math.sin(a) * r - (isShowcaseRun ? 0.36 : 0);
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

      const morvanFaceExpr: FacialExpressionState =
        isDamage || heroFlashCountdown > 0
          ? 'damage'
          : isNova || isStorm || isUltimate
            ? 'cast'
            : isShowcaseAttack || player.swingAnimTimer > 0
              ? 'attack'
              : isDefend
                ? 'defend'
                : isVictory
                  ? 'victory'
                  : moveWeight > 0.25
                    ? 'move'
                    : 'idle';
      faceRig.update(
        morvanFaceExpr,
        elapsedSec,
        dt,
        isUltimate ? 1.0 : isNova || isStorm ? 0.9 : 0.72
      );

      const orbCurl =
        isNova || isStorm || isUltimate
          ? 0.14 + Math.sin(elapsedSec * 7.5) * 0.1
          : isDefend
            ? 0.55
            : 0.26 + Math.sin(elapsedSec * 2.8) * 0.08;
      leftHandRig.setPose(orbCurl, isNova || isUltimate ? 1.32 : 1.15);
      rightHandRig.setPose(
        isShowcaseAttack || player.swingAnimTimer > 0 || isUltimate ? 0.98 : 0.85,
        1.0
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
    armorMats: [obsidianArmorMat],
    trimMats: [violetTrimMat],
    weaponGlowMats: [crystalGlowMat],
    baseTrimHex: 0x9f67ff,
    baseWeaponGlowHex: 0xc084fc,
    helmStyle: 'sorcerer_horns',
    helmScale: 1.0,
    helmOffsetY: 0.05,
    hasNativeShield: true,
    trackGeo,
    trackMat,
    castShadows,
  });

  return rig;
}
