import * as THREE from 'three';
import { PlayerEntity } from '../engine';
import { computeBloomEmissiveIntensity } from './materials';
import type { HeroShowcaseAction } from './kaelAAA';
import {
  attachHeroEquipmentVisuals,
  buildArticulatedHandRig,
  buildDetailedHumanEyesAndEars,
  buildLegendaryPaladinSword,
  buildMedievalCrestedShield,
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

export interface TheronPbrTextures {
  ivoryPlateColor: THREE.CanvasTexture;
  ivoryPlateBump: THREE.CanvasTexture;
  ivoryPlateRoughness: THREE.CanvasTexture;
  goldFiligreeBump: THREE.CanvasTexture;
  royalTabardColor: THREE.CanvasTexture;
  sacredSigilTexture: THREE.CanvasTexture;
  emberSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export interface TheronAAAHeroHandle {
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

export function createTheronPbrTextures(
  anisotropy: number,
  isMobileEco: boolean
): TheronPbrTextures {
  const texSize = isMobileEco ? 256 : 512;
  const maxAniso = Math.min(8, Math.max(1, anisotropy));
  const rand = makeDeterministicRand(44821);

  // 1. Forged Obsidian-Black & Gold Inlay Paladin Steel Armor (Color + Bump + Roughness)
  const [ac, actx] = createCanvas(texSize);
  const [ab, abctx] = createCanvas(texSize);
  const [ar, arctx] = createCanvas(texSize);

  if (actx && abctx && arctx) {
    const grad = actx.createLinearGradient(0, 0, texSize, texSize);
    grad.addColorStop(0, '#4c576e');
    grad.addColorStop(0.5, '#313a4d');
    grad.addColorStop(1, '#1d2331');
    actx.fillStyle = grad;
    actx.fillRect(0, 0, texSize, texSize);

    abctx.fillStyle = '#808080';
    abctx.fillRect(0, 0, texSize, texSize);

    arctx.fillStyle = '#424242';
    arctx.fillRect(0, 0, texSize, texSize);

    // Fine brushed hammered dark steel luster
    for (let i = 0; i < (isMobileEco ? 320 : 780); i++) {
      const x = rand() * texSize;
      const y = rand() * texSize;
      const len = 12 + rand() * 30;
      const bright = rand() > 0.48;
      actx.strokeStyle = bright ? 'rgba(148, 163, 184, 0.14)' : 'rgba(5, 7, 12, 0.24)';
      actx.lineWidth = 0.9 + rand() * 1.1;
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(x + len * 0.85, y + len * 0.25);
      actx.stroke();

      abctx.strokeStyle = bright ? 'rgba(205,205,205,0.22)' : 'rgba(55,55,55,0.22)';
      abctx.lineWidth = 1;
      abctx.beginPath();
      abctx.moveTo(x, y);
      abctx.lineTo(x + len * 0.85, y + len * 0.25);
      abctx.stroke();
    }

    // Engraved cathedral plate seams & burnished gold inlay lines
    const step = texSize / 4;
    for (let row = 0; row < 4; row++) {
      const y = row * step;
      actx.strokeStyle = 'rgba(4, 6, 12, 0.72)';
      actx.lineWidth = Math.max(2, texSize * 0.008);
      actx.beginPath();
      actx.moveTo(0, y);
      actx.lineTo(texSize, y);
      actx.stroke();

      actx.strokeStyle = 'rgba(251, 191, 36, 0.56)';
      actx.lineWidth = Math.max(1.5, texSize * 0.006);
      actx.beginPath();
      actx.moveTo(0, y + 4);
      actx.lineTo(texSize, y + 4);
      actx.stroke();

      abctx.strokeStyle = '#303030';
      abctx.lineWidth = Math.max(2, texSize * 0.01);
      abctx.beginPath();
      abctx.moveTo(0, y);
      abctx.lineTo(texSize, y);
      abctx.stroke();

      arctx.strokeStyle = '#858585';
      arctx.lineWidth = Math.max(2, texSize * 0.01);
      arctx.beginPath();
      arctx.moveTo(0, y);
      arctx.lineTo(texSize, y);
      arctx.stroke();
    }

    // Subtle heroic battle scratches
    for (let i = 0; i < (isMobileEco ? 30 : 65); i++) {
      const sx = rand() * texSize;
      const sy = rand() * texSize;
      const ang = rand() * Math.PI;
      const l = 6 + rand() * 18;
      actx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
      actx.lineWidth = 0.8;
      actx.beginPath();
      actx.moveTo(sx, sy);
      actx.lineTo(sx + Math.cos(ang) * l, sy + Math.sin(ang) * l);
      actx.stroke();

      arctx.strokeStyle = '#242424';
      arctx.lineWidth = 1.1;
      arctx.beginPath();
      arctx.moveTo(sx, sy);
      arctx.lineTo(sx + Math.cos(ang) * l, sy + Math.sin(ang) * l);
      arctx.stroke();
    }
  }

  const ivoryPlateColor = new THREE.CanvasTexture(ac);
  ivoryPlateColor.colorSpace = THREE.SRGBColorSpace;
  ivoryPlateColor.wrapS = THREE.RepeatWrapping;
  ivoryPlateColor.wrapT = THREE.RepeatWrapping;
  ivoryPlateColor.anisotropy = maxAniso;

  const ivoryPlateBump = new THREE.CanvasTexture(ab);
  ivoryPlateBump.wrapS = THREE.RepeatWrapping;
  ivoryPlateBump.wrapT = THREE.RepeatWrapping;
  ivoryPlateBump.anisotropy = maxAniso;

  const ivoryPlateRoughness = new THREE.CanvasTexture(ar);
  ivoryPlateRoughness.wrapS = THREE.RepeatWrapping;
  ivoryPlateRoughness.wrapT = THREE.RepeatWrapping;
  ivoryPlateRoughness.anisotropy = maxAniso;

  // 2. Royal Gold Filigree Bump Map
  const [gc, gctx] = createCanvas(isMobileEco ? 128 : 256);
  if (gctx) {
    const gSize = gc.width;
    gctx.fillStyle = '#787878';
    gctx.fillRect(0, 0, gSize, gSize);
    gctx.strokeStyle = '#dcdcdc';
    gctx.lineWidth = Math.max(2, gSize * 0.018);
    const cells = 4;
    const cw = gSize / cells;
    for (let x = 0; x < cells; x++) {
      for (let y = 0; y < cells; y++) {
        const cx = (x + 0.5) * cw;
        const cy = (y + 0.5) * cw;
        gctx.beginPath();
        gctx.arc(cx, cy, cw * 0.34, 0, Math.PI * 2);
        gctx.stroke();
        gctx.beginPath();
        gctx.moveTo(cx - cw * 0.4, cy);
        gctx.lineTo(cx + cw * 0.4, cy);
        gctx.moveTo(cx, cy - cw * 0.4);
        gctx.lineTo(cx, cy + cw * 0.4);
        gctx.stroke();
      }
    }
  }
  const goldFiligreeBump = new THREE.CanvasTexture(gc);
  goldFiligreeBump.wrapS = THREE.RepeatWrapping;
  goldFiligreeBump.wrapT = THREE.RepeatWrapping;
  goldFiligreeBump.anisotropy = maxAniso;

  // 3. Royal Crimson & Burnished Gold Sacred Tabard & Cape Cloth
  const [tc, tctx] = createCanvas(texSize);
  if (tctx) {
    const cg = tctx.createLinearGradient(0, 0, 0, texSize);
    cg.addColorStop(0, '#7c2d12');
    cg.addColorStop(0.5, '#991b1b');
    cg.addColorStop(0.86, '#6b1414');
    cg.addColorStop(1, '#3b0909');
    tctx.fillStyle = cg;
    tctx.fillRect(0, 0, texSize, texSize);

    // Woven brocade diagonal shimmer
    for (let i = 0; i < (isMobileEco ? 220 : 500); i++) {
      const y = rand() * texSize;
      tctx.strokeStyle = rand() > 0.5 ? 'rgba(251, 191, 36, 0.11)' : 'rgba(20, 6, 4, 0.22)';
      tctx.lineWidth = 1;
      tctx.beginPath();
      tctx.moveTo(0, y);
      tctx.lineTo(texSize, y + (rand() - 0.5) * 10);
      tctx.stroke();
    }

    // Gold embroidered hem trim & central solar cross emblem
    tctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
    tctx.fillRect(0, texSize * 0.86, texSize, texSize * 0.032);
    tctx.fillRect(0, texSize * 0.915, texSize, texSize * 0.015);

    const cx = texSize * 0.5;
    const cy = texSize * 0.45;
    tctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
    tctx.lineWidth = Math.max(3, texSize * 0.016);
    tctx.beginPath();
    tctx.moveTo(cx, cy - texSize * 0.18);
    tctx.lineTo(cx, cy + texSize * 0.22);
    tctx.moveTo(cx - texSize * 0.13, cy - texSize * 0.02);
    tctx.lineTo(cx + texSize * 0.13, cy - texSize * 0.02);
    tctx.stroke();
  }
  const royalTabardColor = new THREE.CanvasTexture(tc);
  royalTabardColor.colorSpace = THREE.SRGBColorSpace;
  royalTabardColor.wrapS = THREE.RepeatWrapping;
  royalTabardColor.wrapT = THREE.ClampToEdgeWrapping;
  royalTabardColor.anisotropy = maxAniso;

  // 4. Consecrated Sunburst Ground Sigil Texture (Égide Sagrada / Golpe Consagrado)
  const [sc, sctx] = createCanvas(isMobileEco ? 256 : 512);
  if (sctx) {
    const sz = sc.width;
    const scale = sz / 512;
    sctx.clearRect(0, 0, sz, sz);
    sctx.scale(scale, scale);
    const cx = 256;
    const cy = 256;

    const grad = sctx.createRadialGradient(cx, cy, 20, cx, cy, 236);
    grad.addColorStop(0, 'rgba(254, 249, 195, 0.48)');
    grad.addColorStop(0.42, 'rgba(245, 158, 11, 0.28)');
    grad.addColorStop(0.84, 'rgba(251, 191, 36, 0.48)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(cx, cy, 236, 0, Math.PI * 2);
    sctx.fill();

    // Double consecrated cathedral rings
    sctx.strokeStyle = 'rgba(254, 243, 199, 0.96)';
    sctx.lineWidth = 5;
    sctx.beginPath();
    sctx.arc(cx, cy, 222, 0, Math.PI * 2);
    sctx.stroke();

    sctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
    sctx.lineWidth = 3;
    sctx.beginPath();
    sctx.arc(cx, cy, 182, 0, Math.PI * 2);
    sctx.stroke();

    // 8-point radiant paladin sunburst star
    sctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      sctx.save();
      sctx.translate(cx, cy);
      sctx.rotate(a);
      sctx.beginPath();
      sctx.moveTo(0, -172);
      sctx.lineTo(14, -54);
      sctx.lineTo(0, -24);
      sctx.lineTo(-14, -54);
      sctx.closePath();
      sctx.fill();
      sctx.restore();
    }
  }
  const sacredSigilTexture = new THREE.CanvasTexture(sc);
  sacredSigilTexture.colorSpace = THREE.SRGBColorSpace;
  sacredSigilTexture.anisotropy = maxAniso;

  // 5. Divine Golden Ember Sprite
  const [ec, ectx] = createCanvas(64);
  if (ectx) {
    ectx.clearRect(0, 0, 64, 64);
    const eg = ectx.createRadialGradient(32, 32, 1, 32, 32, 25);
    eg.addColorStop(0, 'rgba(254, 243, 199, 0.95)');
    eg.addColorStop(0.35, 'rgba(253, 224, 71, 0.84)');
    eg.addColorStop(0.7, 'rgba(245, 158, 11, 0.3)');
    eg.addColorStop(1, 'rgba(180, 83, 9, 0)');
    ectx.fillStyle = eg;
    ectx.fillRect(0, 0, 64, 64);
  }
  const emberSprite = new THREE.CanvasTexture(ec);
  emberSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    ivoryPlateColor,
    ivoryPlateBump,
    ivoryPlateRoughness,
    goldFiligreeBump,
    royalTabardColor,
    sacredSigilTexture,
    emberSprite,
    dispose: () => {
      ivoryPlateColor.dispose();
      ivoryPlateBump.dispose();
      ivoryPlateRoughness.dispose();
      goldFiligreeBump.dispose();
      royalTabardColor.dispose();
      sacredSigilTexture.dispose();
      emberSprite.dispose();
    },
  };
}

function createTowerShieldGeo(scaleX: number, scaleY: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.3 * scaleX, 0.42 * scaleY);
  s.quadraticCurveTo(0, 0.52 * scaleY, 0.3 * scaleX, 0.42 * scaleY);
  s.lineTo(0.34 * scaleX, 0.14 * scaleY);
  s.lineTo(0.28 * scaleX, -0.22 * scaleY);
  s.quadraticCurveTo(0.16 * scaleX, -0.44 * scaleY, 0, -0.54 * scaleY);
  s.quadraticCurveTo(-0.16 * scaleX, -0.44 * scaleY, -0.28 * scaleX, -0.22 * scaleY);
  s.lineTo(-0.34 * scaleX, 0.14 * scaleY);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

function createHammerHeadGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.26, -0.14);
  s.lineTo(-0.2, -0.18);
  s.lineTo(0.2, -0.18);
  s.lineTo(0.26, -0.14);
  s.lineTo(0.29, -0.08);
  s.lineTo(0.29, 0.08);
  s.lineTo(0.26, 0.14);
  s.lineTo(0.2, 0.18);
  s.lineTo(-0.2, 0.18);
  s.lineTo(-0.26, 0.14);
  s.lineTo(-0.29, 0.08);
  s.lineTo(-0.29, -0.08);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.024,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createPaladinWingGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.08, 0.08);
  s.lineTo(0.28, 0.34);
  s.lineTo(0.18, 0.19);
  s.lineTo(0.24, 0.16);
  s.lineTo(0.12, 0.07);
  s.lineTo(0.16, 0.02);
  s.lineTo(0.03, -0.04);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

function createMantlePanelGeo(
  topW: number,
  botW: number,
  len: number,
  segX = 8,
  segY = 5
): THREE.BufferGeometry {
  const cols = segX + 1;
  const rows = segY + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const halfW = THREE.MathUtils.lerp(topW * 0.5, botW * 0.5, v);
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const su = u * 2 - 1;
      const idx = iy * cols + ix;
      const x = su * halfW;
      const tipPoint = v > 0.78 ? (1 - Math.abs(su)) * 0.04 * len * ((v - 0.78) / 0.22) : 0;
      const y = -v * len - tipPoint;
      const wrapZ = (1 - su * su) * -0.036 * (1 - v * 0.4);
      const foldZ = Math.sin(su * Math.PI * 2.5) * 0.014 * (0.25 + v * 0.75);
      const z = wrapZ + foldZ;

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

function createLionCrestGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Roaring Golden Lion mane sunburst medallion silhouette
  const spikes = 10;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 0.145 : 0.095;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createSculptedTheronPlateGeo(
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
    bevelSize: Math.min(0.02, depth * 0.45),
    bevelThickness: Math.min(0.02, depth * 0.45),
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

function createTheronSabatonGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.088, -0.05);
  s.lineTo(0.088, -0.05);
  s.quadraticCurveTo(0.105, 0.1, 0.09, 0.21);
  s.quadraticCurveTo(0.065, 0.28, 0, 0.3);
  s.quadraticCurveTo(-0.065, 0.28, -0.09, 0.21);
  s.quadraticCurveTo(-0.105, 0.1, -0.088, -0.05);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.095,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    curveSegments: 10,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createPaladinBeardGeo(): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -0.104),
      new THREE.Vector2(0.042, -0.078),
      new THREE.Vector2(0.078, -0.03),
      new THREE.Vector2(0.088, 0.014),
      new THREE.Vector2(0.082, 0.03),
    ],
    18,
    -Math.PI * 0.56,
    Math.PI * 1.12
  );
}

export function buildTheronAAAHeroRig(
  pbr: TheronPbrTextures,
  shadowPlaneGeo: THREE.PlaneGeometry,
  shadowMat: THREE.MeshBasicMaterial,
  castShadows: boolean,
  isMobileEco: boolean
): TheronAAAHeroHandle {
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
  const segL = isMobileEco ? 18 : 24;

  // --- PBR Paladin Black & Gold Lion Armor Materials (Collectible Statue Finish) ---
  const ivoryPlateMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: pbr.ivoryPlateColor,
          bumpMap: pbr.ivoryPlateBump,
          bumpScale: 0.04,
          roughnessMap: pbr.ivoryPlateRoughness,
          roughness: 0.28,
          metalness: 0.88,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: pbr.ivoryPlateColor,
          bumpMap: pbr.ivoryPlateBump,
          bumpScale: 0.04,
          roughnessMap: pbr.ivoryPlateRoughness,
          roughness: 0.26,
          metalness: 0.9,
          anisotropy: 0.72,
          anisotropyRotation: 0.3,
          clearcoat: 0.14,
          clearcoatRoughness: 0.38,
        })
  );

  const darkSteelMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x2b3346,
          bumpMap: pbr.ivoryPlateBump,
          bumpScale: 0.028,
          roughness: 0.38,
          metalness: 0.84,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x2b3346,
          bumpMap: pbr.ivoryPlateBump,
          bumpScale: 0.028,
          roughness: 0.36,
          metalness: 0.84,
          anisotropy: 0.6,
        })
  );

  const royalGoldMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0xf5b832,
          bumpMap: pbr.goldFiligreeBump,
          bumpScale: 0.03,
          roughness: 0.22,
          metalness: 0.93,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xf5b832,
          bumpMap: pbr.goldFiligreeBump,
          bumpScale: 0.03,
          roughness: 0.19,
          metalness: 0.95,
          anisotropy: 0.8,
          anisotropyRotation: 0.2,
          clearcoat: 0.22,
          clearcoatRoughness: 0.26,
        })
  );

  const royalClothMat = trackMat(
    isMobileEco
      ? new THREE.MeshStandardMaterial({
          color: 0x8e181b,
          map: pbr.royalTabardColor,
          roughness: 0.82,
          metalness: 0.04,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x8e181b,
          map: pbr.royalTabardColor,
          roughness: 0.82,
          metalness: 0.04,
          sheen: 0.74,
          sheenRoughness: 0.54,
          sheenColor: new THREE.Color(0xef4444),
          side: THREE.DoubleSide,
        })
  );

  const darkLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241713,
      bumpMap: pbr.ivoryPlateBump,
      bumpScale: 0.024,
      roughness: 0.78,
      metalness: 0.1,
    })
  );

  const skinMaps = createAnatomySkinMaps('paladin', isMobileEco ? 2 : 4, isMobileEco);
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
      roughness: 0.7,
      metalness: 0.03,
    })
  );

  const hairMaps = createHairStrandMaps(0x5c361e, isMobileEco);
  const beardHairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hairMaps.colorMap,
      bumpMap: hairMaps.bumpMap,
      bumpScale: 0.018,
      roughnessMap: hairMaps.roughnessMap,
      roughness: 0.72,
      metalness: 0.08,
    })
  );

  const radiantGlowCol = new THREE.Color(0xf59e0b);
  const holyGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: computeBloomEmissiveIntensity(radiantGlowCol, 0.85, 0.95, 1.45),
      roughness: 0.16,
      metalness: 0.35,
    })
  );

  const hitFlashMeshes: THREE.MeshStandardMaterial[] = [
    ivoryPlateMat,
    royalGoldMat,
    royalClothMat,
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

  const shadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  shadow.name = 'heroContactShadow';
  shadow.position.y = 0.015;
  shadow.scale.set(1.36, 1, 1.36);
  root.add(shadow);

  // Ground combat aura ring (shown in gameplay, hidden in lobby)
  const auraRingGeo = trackGeo(new THREE.RingGeometry(0.62, 0.8, isMobileEco ? 22 : 32));
  auraRingGeo.rotateX(-Math.PI / 2);
  const auraRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const auraRing = new THREE.Mesh(auraRingGeo, auraRingMat);
  auraRing.position.y = 0.03;
  root.add(auraRing);

  // Consecrated Ground Sunburst Sigil (flares cleanly inside pedestal on skills / defense / ultimate)
  const sigilGeo = trackGeo(new THREE.PlaneGeometry(2.15, 2.15));
  sigilGeo.rotateX(-Math.PI / 2);
  const sigilMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.sacredSigilTexture,
      color: 0xfde047,
      transparent: true,
      alphaTest: 0.02,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const sacredSigil = new THREE.Mesh(sigilGeo, sigilMat);
  sacredSigil.position.y = 0.04;
  sacredSigil.visible = false;
  root.add(sacredSigil);

  // Radiant Golden Aegis Dome (smooth aura shell + orbital ward rings, zero coarse wireframe)
  const shieldDome = new THREE.Group();
  const domeGeo = trackGeo(new THREE.SphereGeometry(0.98, isMobileEco ? 16 : 24, isMobileEco ? 12 : 18));
  const domeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  const domeRingGeo = trackGeo(new THREE.TorusGeometry(0.98, 0.016, 8, isMobileEco ? 24 : 36));
  const domeRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const domeCore = new THREE.Mesh(domeGeo, domeMat);
  domeCore.position.y = 1.05;
  const domeRingA = new THREE.Mesh(domeRingGeo, domeRingMat);
  domeRingA.position.y = 1.05;
  domeRingA.rotation.x = Math.PI * 0.35;
  const domeRingB = new THREE.Mesh(domeRingGeo, domeRingMat);
  domeRingB.position.y = 1.05;
  domeRingB.rotation.y = Math.PI * 0.42;
  shieldDome.add(domeCore, domeRingA, domeRingB);
  shieldDome.visible = false;
  root.add(shieldDome);

  // Expanding Golden Hammer Shockwave Ring (attack / skill impact)
  const shockwaveGeo = trackGeo(new THREE.RingGeometry(0.42, 0.72, isMobileEco ? 20 : 28));
  shockwaveGeo.rotateX(-Math.PI / 2);
  const shockwaveMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const shockwaveRing = new THREE.Mesh(shockwaveGeo, shockwaveMat);
  shockwaveRing.position.set(0, 0.06, 0.65);
  shockwaveRing.visible = false;
  root.add(shockwaveRing);

  // --- Pelvis, Heavy Belt, Armored Tassets & Royal Battle Tabard ---
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.92, 0);
  bodyPivot.add(pelvisGroup);

  const pelvisGeo = trackGeo(
    createAnatomicalPelvisGeo({
      width: 0.222,
      height: 0.2,
      depthRatio: 0.9,
      isMobileEco,
    })
  );
  const pelvisMesh = makeMesh(pelvisGeo, darkSteelMat, 0, 0, 0);
  pelvisGroup.add(pelvisMesh);

  const beltGeo = trackGeo(new THREE.TorusGeometry(0.23, 0.038, isMobileEco ? 7 : 10, segT));
  beltGeo.rotateX(Math.PI / 2);
  pelvisGroup.add(makeMesh(beltGeo, royalGoldMat, 0, 0.06, 0));

  const buckleGeo = trackGeo(new THREE.OctahedronGeometry(0.068, 0));
  const buckle = makeMesh(buckleGeo, holyGlowMat, 0, 0.06, 0.235);
  buckle.scale.set(1.15, 1.05, 0.52);
  pelvisGroup.add(buckle);

  // Front & Rear Royal Tabard Banner Flaps
  const tabardGeo = trackGeo(createMantlePanelGeo(0.22, 0.28, 0.54));
  const frontTabard = makeMesh(tabardGeo, royalClothMat, 0, 0.03, 0.22);
  frontTabard.rotation.x = -0.09;
  pelvisGroup.add(frontTabard);

  const backTabard = makeMesh(tabardGeo, royalClothMat, 0, 0.03, -0.22);
  backTabard.rotation.x = 0.1;
  pelvisGroup.add(backTabard);

  // Sculpted Side Hip Tasset Plates (zero BoxGeometry)
  const tassetGeo = trackGeo(createSculptedTheronPlateGeo(0.22, 0.17, 0.34, 0.05));
  for (const s of [-1, 1]) {
    const tasset = makeMesh(tassetGeo, ivoryPlateMat, s * 0.245, -0.1, 0.01);
    tasset.rotation.set(0, s * Math.PI * 0.5, s * -0.18);
    pelvisGroup.add(tasset);
    const tTrim = makeMesh(
      trackGeo(new THREE.TorusGeometry(0.105, 0.016, 6, isMobileEco ? 10 : 14, Math.PI)),
      royalGoldMat,
      s * 0.26,
      -0.23,
      0.01
    );
    tTrim.rotation.set(Math.PI * 0.5, s * Math.PI * 0.5, 0);
    pelvisGroup.add(tTrim);
  }

  // --- Balanced Heroic Steel & Gold Lion Torso ---
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.08, 0);
  pelvisGroup.add(torsoPivot);

  const cuirassGeo = trackGeo(
    createAnatomicalTorsoGeo({
      height: 0.7,
      waistRadius: 0.178,
      chestRadius: 0.285,
      depthRatio: 0.96,
      muscularity: 1.2,
      isMobileEco,
    })
  );
  const cuirass = makeMesh(cuirassGeo, ivoryPlateMat, 0, 0, 0);
  torsoPivot.add(cuirass);

  // Anatomical Neck Bridge & Raised Golden Gorget Collar
  const neckGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.105, 0.0),
        new THREE.Vector2(0.084, 0.06),
        new THREE.Vector2(0.08, 0.12),
        new THREE.Vector2(0.09, 0.16),
      ],
      segR
    )
  );
  torsoPivot.add(makeMesh(neckGeo, darkSteelMat, 0, 0.62, 0.01));
  const gorgetGeo = trackGeo(new THREE.TorusGeometry(0.185, 0.036, isMobileEco ? 6 : 8, segT));
  gorgetGeo.rotateX(Math.PI / 2);
  torsoPivot.add(makeMesh(gorgetGeo, royalGoldMat, 0, 0.65, 0.01));

  // Sculpted Golden Lion Chest Crest & Radiant Sacred Core
  const lionCrestGeo = trackGeo(createLionCrestGeo());
  const chestLion = makeMesh(lionCrestGeo, royalGoldMat, 0, 0.42, 0.242);
  chestLion.scale.set(1.06, 1.06, 1.0);
  torsoPivot.add(chestLion);

  const chestRingGeo = trackGeo(new THREE.TorusGeometry(0.096, 0.016, isMobileEco ? 6 : 8, segT));
  torsoPivot.add(makeMesh(chestRingGeo, royalGoldMat, 0, 0.42, 0.254));

  const chestCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.052, 0));
  const chestCore = makeMesh(chestCoreGeo, holyGlowMat, 0, 0.42, 0.262);
  chestCore.scale.set(0.95, 1.15, 0.52);
  torsoPivot.add(chestCore);

  // Curved Golden Cathedral Harness Straps (TubeGeometry)
  for (const side of [-1, 1] as const) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.06, 0.24, 0.21),
      new THREE.Vector3(side * 0.14, 0.42, 0.22),
      new THREE.Vector3(side * 0.19, 0.6, 0.14),
    ]);
    const strapGeo = trackGeo(new THREE.TubeGeometry(strapCurve, isMobileEco ? 8 : 12, 0.02, 6, false));
    torsoPivot.add(makeMesh(strapGeo, royalGoldMat));
  }

  // --- Sculpted Winged & Lion-Crested Paladin Pauldrons ---
  const pauldronDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.175, segS, segR, 0, Math.PI * 2, 0, Math.PI * 0.58)
  );
  const pauldronRimGeo = trackGeo(new THREE.TorusGeometry(0.172, 0.024, isMobileEco ? 6 : 8, segT));
  pauldronRimGeo.rotateX(Math.PI / 2);
  const wingGeo = trackGeo(createPaladinWingGeo());

  const buildPaladinPauldron = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    const dome = makeMesh(pauldronDomeGeo, ivoryPlateMat, 0, 0, 0);
    dome.scale.set(1.14, 1.0, 1.12);
    dome.rotation.z = side * -0.42;
    g.add(dome);

    const rim = makeMesh(pauldronRimGeo, royalGoldMat, side * 0.015, -0.02, 0);
    rim.scale.set(1.14, 1.0, 1.12);
    rim.rotation.z = side * -0.42;
    g.add(rim);

    // Lower armored lamination plate
    const lower = makeMesh(pauldronDomeGeo, darkSteelMat, side * 0.04, -0.075, 0);
    lower.scale.set(1.02, 0.7, 1.0);
    lower.rotation.z = side * -0.62;
    g.add(lower);

    // Golden Lion Medallion embossed on the outer pauldron flank
    const pLion = makeMesh(lionCrestGeo, royalGoldMat, side * 0.165, 0.01, 0.025);
    pLion.scale.setScalar(0.66);
    pLion.rotation.y = side * Math.PI * 0.45;
    g.add(pLion);

    // Swept golden cathedral wing ornament on each pauldron
    const wing = makeMesh(wingGeo, royalGoldMat, side * 0.12, 0.125, -0.02);
    wing.scale.set(side * 1.02, 1.02, 1.02);
    wing.rotation.set(-0.18, side * 0.22, side * -0.24);
    g.add(wing);

    return g;
  };

  const leftPauldron = buildPaladinPauldron(-1);
  leftPauldron.position.set(-0.315, 0.56, 0);
  torsoPivot.add(leftPauldron);

  const rightPauldron = buildPaladinPauldron(1);
  rightPauldron.position.set(0.315, 0.56, 0);
  torsoPivot.add(rightPauldron);

  // --- Seamless Single-Sheet Royal Crimson Mantle (Vertex-Wave Animated) ---
  const cape = new THREE.Group();
  cape.position.set(0, 0.62, -0.21);
  torsoPivot.add(cape);

  const claspGeo = trackGeo(new THREE.OctahedronGeometry(0.052, 0));
  cape.add(makeMesh(claspGeo, royalGoldMat, -0.2, 0.0, 0.035));
  cape.add(makeMesh(claspGeo, royalGoldMat, 0.2, 0.0, 0.035));

  const capeSheetGeo = trackGeo(
    createMantlePanelGeo(0.48, 0.72, 1.15, isMobileEco ? 8 : 12, isMobileEco ? 8 : 12)
  );
  const capePosAttr = capeSheetGeo.getAttribute('position') as THREE.BufferAttribute;
  const capeUvAttr = capeSheetGeo.getAttribute('uv') as THREE.BufferAttribute;
  const capeRestPos = Float32Array.from(capePosAttr.array as Float32Array);

  const capeUpper = new THREE.Group();
  capeUpper.add(makeMesh(capeSheetGeo, royalClothMat, 0, 0, 0));
  cape.add(capeUpper);

  // --- Open Bearded Paladin Lion-Crown Head (Zero Reversed Visor Wall) ---
  const head = new THREE.Group();
  head.position.set(0, 0.74, 0.015);
  torsoPivot.add(head);

  const hairCrownGeo = trackGeo(
    new THREE.SphereGeometry(0.128, segS, segR, 0, Math.PI * 2, 0, Math.PI * 0.62)
  );
  const paladinHairLockGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0, 0.0, 0.0),
        new THREE.Vector3(0.015, 0.01, -0.05),
        new THREE.Vector3(0.018, -0.045, -0.095),
        new THREE.Vector3(0.01, -0.115, -0.118),
      ],
      0.028,
      0.016,
      isMobileEco ? 7 : 10
    )
  );
  const sculptedHeadGeo = trackGeo(
    createSculptedHumanHeadGeo({
      width: 0.122,
      height: 0.152,
      depth: 0.134,
      jawWidth: 0.96,
      cheekHollow: 0.25,
      browProminence: 1.12,
      noseProminence: 1.05,
      isMobileEco,
    })
  );
  const beardGeo = trackGeo(createPaladinBeardGeo());
  const stacheLockGeo = trackGeo(
    createTaperedHairLockGeo(
      [
        new THREE.Vector3(0, 0.005, 0.004),
        new THREE.Vector3(0.024, -0.002, 0.002),
        new THREE.Vector3(0.046, -0.02, -0.008),
      ],
      0.014,
      0.01,
      6
    )
  );

  // Sculpted realistic bearded paladin face, recessed eyes, brows & ears
  const faceMesh = makeMesh(sculptedHeadGeo, skinMat, 0, 0.085, 0.01);
  head.add(faceMesh);
  const faceRig = buildDetailedHumanEyesAndEars(head, {
    eyeOffsetX: 0.041,
    eyeOffsetY: 0.1,
    eyeOffsetZ: 0.129,
    eyeScale: 1.06,
    irisColor: 0xf59e0b,
    irisEmissive: 0xd97706,
    irisEmissiveIntensity: 0.68,
    browColor: 0x3b2314,
    headCenterY: 0.085,
    headCenterZ: 0.01,
    headWidth: 0.122,
    headHeight: 0.152,
    headDepth: 0.134,
    skinPreset: 'paladin',
    skinMat,
    trackGeo,
    trackMat,
    eyebrowArchTilt: -0.2,
  });

  // Contoured paladin beard & tapered mustache hugging jawline cleanly without obscuring upper/lower lips
  const beardMesh = makeMesh(beardGeo, beardHairMat, 0, 0.008, 0.02);
  beardMesh.scale.set(1.06, 0.96, 1.18);
  head.add(beardMesh);
  for (const s of [-1, 1] as const) {
    const stache = makeMesh(stacheLockGeo, beardHairMat, s * 0.012, 0.06, 0.136);
    stache.scale.x = s;
    head.add(stache);
  }

  // Layered flowing brown mane locks framing sides & nape under lion crown
  const hairBack = makeMesh(hairCrownGeo, beardHairMat, 0, 0.11, -0.02);
  hairBack.rotation.x = -0.35;
  head.add(hairBack);
  for (let i = -3; i <= 3; i++) {
    const lock = makeMesh(
      paladinHairLockGeo,
      beardHairMat,
      i * 0.032,
      0.12 - Math.abs(i) * 0.012,
      -0.05
    );
    lock.rotation.set(0.35, i * 0.18, 0);
    head.add(lock);
  }

  // Open-faced LatheGeometry helmet (phi=0 is +Z, so [0.24PI..1.76PI] leaves front face cleanly open!)
  const openHelmGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.156, 0.0),
        new THREE.Vector2(0.172, 0.075),
        new THREE.Vector2(0.166, 0.165),
        new THREE.Vector2(0.125, 0.225),
      ],
      segL,
      Math.PI * 0.24,
      Math.PI * 1.52
    )
  );
  const openHelm = makeMesh(openHelmGeo, ivoryPlateMat, 0, 0.065, -0.005);
  head.add(openHelm);

  // Sculpted cheek armor guards framing beard without occluding cheeks
  const cheekGuardGeo = trackGeo(createSculptedTheronPlateGeo(0.076, 0.052, 0.145, 0.026));
  for (const s of [-1, 1] as const) {
    const cg = makeMesh(cheekGuardGeo, ivoryPlateMat, s * 0.132, 0.065, 0.035);
    cg.rotation.y = s * 1.18;
    cg.rotation.z = s * 0.12;
    head.add(cg);
  }

  // Royal Golden Crown Band, Lion Forehead Medallion & Compact Crown Points lifted cleanly above brow
  const crownGeo = trackGeo(new THREE.TorusGeometry(0.16, 0.02, isMobileEco ? 6 : 8, segT));
  crownGeo.rotateX(Math.PI / 2);
  head.add(makeMesh(crownGeo, royalGoldMat, 0, 0.21, 0.0));
  const browLion = makeMesh(lionCrestGeo, royalGoldMat, 0, 0.215, 0.155);
  browLion.scale.setScalar(0.46);
  head.add(browLion);

  const crestSpikeGeo = trackGeo(createSculptedTheronPlateGeo(0.022, 0.009, 0.068, 0.015));
  for (let i = -1; i <= 1; i++) {
    const sp = makeMesh(crestSpikeGeo, royalGoldMat, i * 0.072, 0.246, 0.09 - Math.abs(i) * 0.03);
    sp.rotation.z = -i * 0.18;
    head.add(sp);
  }

  // Twin Winged Helm Flanks
  for (const s of [-1, 1]) {
    const hWing = makeMesh(wingGeo, royalGoldMat, s * 0.168, 0.165, -0.02);
    hWing.scale.set(s * 0.78, 0.82, 0.78);
    hWing.rotation.set(-0.28, s * 0.32, s * -0.18);
    head.add(hWing);
  }

  // --- Articulated Heavy Arms, Contoured Gauntlets, Holy Warhammer & Golden Lion Tower Shield ---
  const upperArmGeo = trackGeo(
    createAnatomicalLimbGeo('upper_arm', {
      length: 0.34,
      radiusTop: 0.092,
      radiusMid: 0.084,
      radiusBot: 0.068,
      muscleTone: 1.22,
      isMobileEco,
    })
  );
  const forearmGeo = trackGeo(
    createAnatomicalLimbGeo('forearm', {
      length: 0.34,
      radiusTop: 0.082,
      radiusMid: 0.076,
      radiusBot: 0.056,
      muscleTone: 1.2,
      isMobileEco,
    })
  );
  const gauntletCuffGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.082, -0.12),
        new THREE.Vector2(0.105, -0.02),
        new THREE.Vector2(0.118, 0.09),
        new THREE.Vector2(0.094, 0.12),
      ],
      segR
    )
  );
  // Right Arm (Legendary Carved Gold & Forged Steel Paladin Sword)
  const elbowBridgeGeo = trackGeo(createAnatomicalJointBridgeGeo(0.058, isMobileEco));
  const rightArm = new THREE.Group();
  rightArm.position.set(0.325, 0.52, 0.02);
  torsoPivot.add(rightArm);
  rightArm.add(makeMesh(upperArmGeo, darkSteelMat, 0, -0.15, 0));

  const rightForearm = new THREE.Group();
  rightForearm.position.set(0, -0.3, 0);
  rightArm.add(rightForearm);
  rightForearm.add(makeMesh(elbowBridgeGeo, darkSteelMat, 0, 0, -0.01));
  rightForearm.add(makeMesh(forearmGeo, ivoryPlateMat, 0, -0.14, 0));
  rightForearm.add(makeMesh(gauntletCuffGeo, royalGoldMat, 0, -0.18, 0));
  const rightHandRig = buildArticulatedHandRig({
    palmMat: ivoryPlateMat,
    fingerMat: darkSteelMat,
    knuckleMat: royalGoldMat,
    scale: 1.14,
    side: 1,
    gripCurl: 0.9,
    trackGeo,
  });
  rightHandRig.group.position.set(0, -0.33, 0.01);
  rightHandRig.group.rotation.x = 0.35;
  rightForearm.add(rightHandRig.group);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.34, 0.06);
  rightForearm.add(weaponPivot);

  const paladinSword = buildLegendaryPaladinSword(
    ivoryPlateMat,
    darkSteelMat,
    royalGoldMat,
    darkLeatherMat,
    holyGlowMat,
    trackGeo,
    castShadows
  );
  paladinSword.scale.setScalar(1.1);
  paladinSword.position.set(0, -0.02, 0.06);
  paladinSword.rotation.set(Math.PI * 0.22, -0.18, -0.34);
  weaponPivot.add(paladinSword);

  // Left Arm (Medieval Crested Steel & Gold Kite Shield)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.325, 0.52, 0.02);
  torsoPivot.add(leftArm);
  leftArm.add(makeMesh(upperArmGeo, darkSteelMat, 0, -0.15, 0));

  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.3, 0);
  leftArm.add(leftForearm);
  leftForearm.add(makeMesh(elbowBridgeGeo, darkSteelMat, 0, 0, -0.01));
  leftForearm.add(makeMesh(forearmGeo, ivoryPlateMat, 0, -0.14, 0));
  leftForearm.add(makeMesh(gauntletCuffGeo, royalGoldMat, 0, -0.18, 0));
  const leftHandRig = buildArticulatedHandRig({
    palmMat: ivoryPlateMat,
    fingerMat: darkSteelMat,
    knuckleMat: royalGoldMat,
    scale: 1.18,
    side: -1,
    gripCurl: 0.9,
    trackGeo,
  });
  leftHandRig.group.position.set(0, -0.33, 0.01);
  leftHandRig.group.rotation.x = 0.35;
  leftForearm.add(leftHandRig.group);

  const shieldGroup = buildMedievalCrestedShield(
    ivoryPlateMat,
    royalGoldMat,
    royalGoldMat,
    holyGlowMat,
    trackGeo,
    castShadows,
    1.12
  );
  shieldGroup.position.set(-0.14, -0.2, 0.14);
  shieldGroup.rotation.set(0.08, -0.58, 0.08);
  leftForearm.add(shieldGroup);

  // --- Heavy Articulated Paladin Legs, Contoured Greaves & Sculpted Sabatons ---
  const thighGeo = trackGeo(
    createAnatomicalLimbGeo('thigh', {
      length: 0.42,
      radiusTop: 0.112,
      radiusMid: 0.1,
      radiusBot: 0.076,
      muscleTone: 1.24,
      isMobileEco,
    })
  );
  const shinGeo = trackGeo(
    createAnatomicalLimbGeo('shin', {
      length: 0.42,
      radiusTop: 0.09,
      radiusMid: 0.094,
      radiusBot: 0.062,
      muscleTone: 1.22,
      isMobileEco,
    })
  );
  const greaveGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.086, -0.17),
        new THREE.Vector2(0.112, -0.03),
        new THREE.Vector2(0.124, 0.12),
        new THREE.Vector2(0.102, 0.17),
      ],
      segR
    )
  );
  const kneePlateGeo = trackGeo(createSculptedTheronPlateGeo(0.11, 0.08, 0.13, 0.048));
  const cuissePlateGeo = trackGeo(createSculptedTheronPlateGeo(0.16, 0.13, 0.24, 0.06));
  const sabatonGeo = trackGeo(createTheronSabatonGeo());

  const buildHeavyLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.148, -0.05, 0);
    pelvisGroup.add(hip);
    hip.add(makeMesh(thighGeo, darkSteelMat, 0, -0.2, 0));

    const cuisse = makeMesh(cuissePlateGeo, ivoryPlateMat, side * 0.02, -0.18, 0.095);
    cuisse.rotation.y = side * 0.12;
    hip.add(cuisse);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const kp = makeMesh(kneePlateGeo, royalGoldMat, 0, 0.01, 0.102);
    kp.rotation.x = -0.14;
    knee.add(kp);

    knee.add(makeMesh(shinGeo, darkSteelMat, 0, -0.21, 0));
    knee.add(makeMesh(greaveGeo, ivoryPlateMat, 0, -0.22, 0.01));

    const boot = makeMesh(sabatonGeo, ivoryPlateMat, 0, -0.42, 0.08);
    knee.add(boot);
    const bootTrim = makeMesh(cuissePlateGeo, royalGoldMat, 0, -0.405, 0.16);
    bootTrim.scale.set(0.68, 0.34, 0.56);
    bootTrim.rotation.x = -Math.PI * 0.36;
    knee.add(bootTrim);

    return { hip, knee };
  };

  const leftLegRig = buildHeavyLeg(-1);
  const rightLegRig = buildHeavyLeg(1);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;

  // --- Rising Golden Divine Embers (Zero GC Particle Pool) ---
  const emberCount = isMobileEco ? 20 : 36;
  const emberPositions = new Float32Array(emberCount * 3);
  const emberPhases = new Float32Array(emberCount);
  const emberRadii = new Float32Array(emberCount);
  const emberSpeeds = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    emberPhases[i] = (i / emberCount) * Math.PI * 2;
    emberRadii[i] = 0.55 + (i % 7) * 0.09;
    emberSpeeds[i] = 0.34 + (i % 5) * 0.14;
    emberPositions[i * 3] = Math.cos(emberPhases[i]) * emberRadii[i];
    emberPositions[i * 3 + 1] = 0.1 + (i / emberCount) * 2.1;
    emberPositions[i * 3 + 2] = Math.sin(emberPhases[i]) * emberRadii[i];
  }
  const emberGeo = trackGeo(new THREE.BufferGeometry());
  const emberPosAttr = new THREE.BufferAttribute(emberPositions, 3);
  emberGeo.setAttribute('position', emberPosAttr);
  const emberMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.095,
      map: pbr.emberSprite,
      color: 0xfde047,
      transparent: true,
      alphaTest: 0.03,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  root.add(emberPoints);

  const applyLoadout = attachHeroEquipmentVisuals({
    head,
    torsoPivot,
    leftForearm,
    weaponPivot,
    armorMats: [ivoryPlateMat],
    trimMats: [royalGoldMat],
    weaponGlowMats: [holyGlowMat],
    baseTrimHex: 0xf5b832,
    baseWeaponGlowHex: 0xfbbf24,
    helmStyle: 'paladin_crown',
    helmScale: 1.12,
    helmOffsetY: 0.12,
    hasNativeShield: true,
    trackGeo,
    trackMat,
    castShadows,
  });

  // --- Showcase & Combat Kinematics State ---
  let showcaseAction: HeroShowcaseAction = 'idle';
  let actionTimer = 0;
  let theronMountPose: MountPoseState | null = null;

  const handle: TheronAAAHeroHandle = {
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
    setShowcaseAction: (action: HeroShowcaseAction) => {
      if (showcaseAction !== action) {
        showcaseAction = action;
        actionTimer = 0;
      }
    },
    setMountPose: (pose: MountPoseState | null) => {
      theronMountPose = pose;
    },
    applyLoadout,
    update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
      if (dt <= 0) return;
      actionTimer += dt;

      // Detect gameplay special skill trigger via cooldown jump
      if (player.specialCooldown > handle.lastSpecialCooldown + 0.5) {
        handle.specialSpinTimer = 1.05;
      }
      handle.lastSpecialCooldown = player.specialCooldown;
      if (handle.specialSpinTimer > 0) {
        handle.specialSpinTimer = Math.max(0, handle.specialSpinTimer - dt);
      }

      // Articulated Death Fall (Combat)
      if (player.hp <= 0) {
        handle.deathProgress = Math.min(1, handle.deathProgress + dt * 2.2);
        const ease = 1 - Math.pow(1 - handle.deathProgress, 2);
        bodyPivot.rotation.set(-ease * Math.PI * 0.48, ease * 0.22, ease * 0.16);
        bodyPivot.position.set(0, -ease * 0.52, 0);
        torsoPivot.rotation.set(0, 0, 0);
        leftArm.rotation.set(-ease * 0.85, 0, -ease * 0.85);
        rightArm.rotation.set(-ease * 0.7, 0, ease * 0.9);
        leftForearm.rotation.x = -ease * 0.3;
        rightForearm.rotation.x = -ease * 0.3;
        leftLegRig.hip.rotation.x = ease * 0.32;
        rightLegRig.hip.rotation.x = -ease * 0.24;
        leftLegRig.knee.rotation.x = ease * 0.42;
        rightLegRig.knee.rotation.x = ease * 0.3;
        head.rotation.x = -ease * 0.45;
        auraRing.visible = false;
        shadow.visible = false;
        shieldDome.visible = false;
        sacredSigil.visible = false;
        shockwaveRing.visible = false;
        return;
      }
      handle.deathProgress = 0;
      const mountBlend = theronMountPose?.active ? THREE.MathUtils.clamp(theronMountPose.blend, 0, 1) : 0;
      const isMounted = mountBlend > 0.02;
      auraRing.visible = !isMounted;
      shadow.visible = !isMounted;

      const speed = Math.hypot(player.vx, player.vy);
      const isInGameplayMove = speed > 14;
      const isGameplayAttack = player.swingAnimTimer > 0;
      const isGameplaySpecial = handle.specialSpinTimer > 0;

      // Determine effective mode
      let mode: HeroShowcaseAction = showcaseAction;
      if (isGameplaySpecial) {
        mode = 'ultimate';
      } else if (isGameplayAttack) {
        mode = 'attack';
      } else if (isInGameplayMove) {
        mode = 'run';
      }

      // Reset VFX defaults
      sacredSigil.visible = false;
      sigilMat.opacity = 0;
      shockwaveRing.visible = false;
      shockwaveMat.opacity = 0;

      // Neutral Paladin Guardian Stance
      let bodyY = 0;
      let bodyZ = 0;
      let bodyRotY = 0;
      let pelvisY = 0.92;
      let torsoPitch = 0.04;
      let torsoYaw = -0.14;
      let torsoRoll = 0;
      let headPitch = 0;
      let headYaw = 0.14;

      let lHipX = -0.06;
      let lKneeX = 0.1;
      let rHipX = 0.08;
      let rKneeX = 0.12;
      let lHipZ = -0.04;
      let rHipZ = 0.04;

      let rArmX = -0.32;
      let rArmY = -0.22;
      let rArmZ = 0.34;
      let rForeX = -0.52;

      let lArmX = -0.58;
      let lArmY = 0.26;
      let lArmZ = -0.16;
      let lForeX = -0.62;

      let glowBoost = 1.0;
      let windIntensity = 0.65;
      let emberSpin = 0.95;
      let emberSpread = 1.0;
      let forceDome = false;
      let isDamageFlash = false;
      root.rotation.y = Math.PI / 2 - player.facingAngle;

      if (mode === 'idle') {
        const breath = Math.sin(elapsedSec * 2.1);
        pelvisY = 0.92 + breath * 0.015;
        torsoPitch = 0.04 + breath * 0.018;
        rArmX = -0.32 + breath * 0.04;
        lArmX = -0.56 - breath * 0.03;
        headPitch = breath * 0.02;
        glowBoost = 1.0 + Math.sin(elapsedSec * 3.0) * 0.12;
      } else if (mode === 'walk' || mode === 'move') {
        const ph = elapsedSec * 5.6;
        const swing = Math.sin(ph);
        pelvisY = 0.91 + Math.abs(Math.cos(ph)) * 0.035;
        torsoPitch = 0.1;
        torsoYaw = -swing * 0.14;
        lHipX = swing * 0.42;
        lKneeX = Math.max(0.06, -swing * 0.45);
        rHipX = -swing * 0.42;
        rKneeX = Math.max(0.06, swing * 0.45);
        rArmX = -0.22 + swing * 0.28;
        lArmX = -0.62 - swing * 0.16;
        windIntensity = 1.5;
      } else if (mode === 'run') {
        const ph = isInGameplayMove ? player.walkPhase * 1.15 : elapsedSec * 8.4;
        const swing = Math.sin(ph);
        pelvisY = 0.89 + Math.abs(Math.cos(ph)) * 0.055;
        torsoPitch = 0.22;
        torsoYaw = -swing * 0.22;
        lHipX = swing * 0.68;
        lKneeX = Math.max(0.1, -swing * 0.72);
        rHipX = -swing * 0.68;
        rKneeX = Math.max(0.1, swing * 0.72);
        rArmX = -0.18 + swing * 0.44;
        rArmZ = 0.34;
        lArmX = -0.78 - swing * 0.18;
        lArmZ = -0.12;
        windIntensity = 2.4;
      } else if (mode === 'attack') {
        // Colossal Overhead Consecrated Warhammer Slam!
        const cyc = isGameplayAttack
          ? Math.max(0, Math.min(1, 1 - player.swingAnimTimer / 0.28))
          : (actionTimer % 1.25) / 1.25;

        if (cyc < 0.36) {
          // Windup: lift hammer high overhead, pull torso back
          const u = cyc / 0.36;
          pelvisY = 0.94 + u * 0.04;
          torsoPitch = -0.18 * u;
          torsoYaw = -0.35 * u;
          rArmX = THREE.MathUtils.lerp(-0.24, -2.55, u);
          rArmZ = 0.22 + u * 0.2;
          rForeX = -0.45;
          lArmX = -0.75;
          lArmZ = -0.25;
          glowBoost = 1.35 + u * 0.65;
        } else if (cyc < 0.64) {
          // Slam impact!
          const u = (cyc - 0.36) / 0.28;
          const ease = 1 - Math.pow(1 - u, 3);
          pelvisY = 0.98 - ease * 0.14;
          bodyZ = ease * 0.16;
          torsoPitch = THREE.MathUtils.lerp(-0.18, 0.36, ease);
          torsoYaw = THREE.MathUtils.lerp(-0.35, 0.42, ease);
          rArmX = THREE.MathUtils.lerp(-2.55, 0.38, ease);
          rForeX = -0.18;
          lArmX = -0.42;
          lArmZ = -0.42;
          glowBoost = 2.6;

          shockwaveRing.visible = true;
          shockwaveRing.scale.setScalar(0.55 + ease * 1.9);
          shockwaveMat.opacity = (1 - ease) * 0.95;

          sacredSigil.visible = true;
          sacredSigil.scale.setScalar(0.75 + ease * 0.55);
          sigilMat.opacity = (1 - ease) * 0.65;
        } else {
          // Heavy heroic follow-through recovery
          const u = (cyc - 0.64) / 0.36;
          pelvisY = THREE.MathUtils.lerp(0.84, 0.92, u);
          bodyZ = THREE.MathUtils.lerp(0.16, 0, u);
          torsoPitch = THREE.MathUtils.lerp(0.36, 0.04, u);
          torsoYaw = THREE.MathUtils.lerp(0.42, -0.14, u);
          rArmX = THREE.MathUtils.lerp(0.38, -0.24, u);
          lArmX = THREE.MathUtils.lerp(-0.42, -0.58, u);
          glowBoost = 1.5 - u * 0.5;
        }
        windIntensity = 2.0;
      } else if (mode === 'defend') {
        // Impenetrable Cathedral Bastion Guard — Tower Shield locked forward!
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.2);
        forceDome = true;
        pelvisY = 0.84;
        torsoPitch = 0.12;
        torsoYaw = 0.36;
        headYaw = -0.34;
        lHipX = -0.24;
        lKneeX = 0.28;
        rHipX = 0.22;
        rKneeX = 0.24;
        lArmX = -1.18;
        lArmY = 0.58;
        lArmZ = 0.16;
        lForeX = -0.68;
        rArmX = -0.65;
        rArmZ = 0.45;
        rForeX = -0.7;

        sacredSigil.visible = true;
        sacredSigil.rotation.y = elapsedSec * 0.85;
        sacredSigil.scale.setScalar(0.95 + pulse * 0.08);
        sigilMat.opacity = 0.62 + pulse * 0.24;
        glowBoost = 1.85 + pulse * 0.35;
        emberSpread = 1.3;
      } else if (mode === 'skill') {
        // Martelo do Juízo: Spinning Holy Hammer Wave & Radiant Sunburst
        const cyc = (actionTimer % 1.4) / 1.4;
        bodyRotY = cyc * Math.PI * 2;
        pelvisY = 0.92 + Math.sin(cyc * Math.PI) * 0.12;
        torsoPitch = 0.16;
        rArmX = -1.42;
        rArmZ = 0.72;
        lArmX = -0.88;
        lArmZ = -0.45;
        glowBoost = 2.4;
        windIntensity = 3.2;
        emberSpin = 4.2;
        emberSpread = 1.55;

        sacredSigil.visible = true;
        sacredSigil.rotation.y = -elapsedSec * 2.4;
        sacredSigil.scale.setScalar(1.05 + Math.sin(cyc * Math.PI) * 0.25);
        sigilMat.opacity = 0.85;

        shockwaveRing.visible = true;
        shockwaveRing.position.set(0, 0.08, 0);
        shockwaveRing.scale.setScalar(0.7 + cyc * 2.2);
        shockwaveMat.opacity = (1 - cyc) * 0.9;
      } else if (mode === 'ultimate') {
        // Égide Sagrada: Ascend briefly -> plant Hammer & Shield -> Golden Sanctuary Dome + Sunburst Blast
        const cyc = isGameplaySpecial
          ? Math.max(0, Math.min(1, 1 - handle.specialSpinTimer / 1.05))
          : (actionTimer % 2.3) / 2.3;
        forceDome = true;
        glowBoost = 2.9;
        windIntensity = 3.5;
        emberSpin = 5.0;
        emberSpread = 1.75;

        sacredSigil.visible = true;
        sacredSigil.rotation.y = elapsedSec * 1.9;
        sacredSigil.scale.setScalar(1.25 + Math.sin(cyc * Math.PI) * 0.25);
        sigilMat.opacity = 0.92;

        if (cyc < 0.35) {
          const u = cyc / 0.35;
          bodyY = Math.sin(u * Math.PI * 0.5) * 0.32;
          torsoPitch = -0.15 * u;
          rArmX = -2.45 * u;
          lArmX = -1.25 * u;
          lArmZ = -0.5 * u;
        } else {
          const u = (cyc - 0.35) / 0.65;
          bodyY = Math.max(0, 0.32 * (1 - u * 2.6));
          pelvisY = 0.84 + Math.min(1, u * 1.5) * 0.08;
          torsoPitch = 0.26 * (1 - u * 0.6);
          rArmX = THREE.MathUtils.lerp(-2.45, -0.35, Math.min(1, u * 2.2));
          lArmX = -0.95;
          lArmY = 0.45;
          shockwaveRing.visible = true;
          shockwaveRing.position.set(0, 0.08, 0);
          shockwaveRing.scale.setScalar(0.6 + u * 2.6);
          shockwaveMat.opacity = (1 - u) * 0.95;
        }
      } else if (mode === 'victory') {
        // Victory: Raises Holy Warhammer skyward in radiant triumph!
        const settle = Math.min(1, actionTimer / 0.65);
        pelvisY = 0.94;
        torsoPitch = -0.06 * settle;
        torsoYaw = 0;
        headPitch = -0.1 * settle;
        headYaw = 0;
        rArmX = THREE.MathUtils.lerp(-0.24, -2.75, settle);
        rArmZ = 0.28;
        rForeX = -0.12;
        lArmX = -0.78;
        lArmY = 0.36;
        lArmZ = -0.22;
        glowBoost = 2.0 + Math.sin(elapsedSec * 4.5) * 0.35;

        sacredSigil.visible = true;
        sacredSigil.rotation.y = elapsedSec * 0.9;
        sacredSigil.scale.setScalar(1.05);
        sigilMat.opacity = 0.72;
        emberSpread = 1.35;
      } else if (mode === 'damage') {
        const dmgT = actionTimer % 1.2;
        isDamageFlash = dmgT < 0.14;
        const recoil = dmgT < 0.38 ? Math.sin((dmgT / 0.38) * Math.PI) : 0;
        torsoPitch = -0.26 * recoil;
        torsoYaw = -0.24 * recoil;
        bodyZ = -0.18 * recoil;
        rArmZ = 0.24 + 0.42 * recoil;
        lArmX = -0.75 + 0.35 * recoil;
      }

      if (mountBlend > 0.005 && theronMountPose) {
        const mb = mountBlend;
        lHipX = THREE.MathUtils.lerp(lHipX, -0.78, mb);
        rHipX = THREE.MathUtils.lerp(rHipX, -0.78, mb);
        lKneeX = THREE.MathUtils.lerp(lKneeX, 1.15, mb);
        rKneeX = THREE.MathUtils.lerp(rKneeX, 1.15, mb);
        lHipZ = THREE.MathUtils.lerp(lHipZ, -0.52, mb);
        rHipZ = THREE.MathUtils.lerp(rHipZ, 0.52, mb);
        if (!isGameplayAttack && !isGameplaySpecial) {
          lArmX = THREE.MathUtils.lerp(lArmX, -0.74, mb);
          lArmY = THREE.MathUtils.lerp(lArmY, 0.12, mb);
          lArmZ = THREE.MathUtils.lerp(lArmZ, -0.14, mb);
          lForeX = THREE.MathUtils.lerp(lForeX, -0.52, mb);
        }
        bodyY = THREE.MathUtils.lerp(bodyY, 0, mb);
        pelvisY = THREE.MathUtils.lerp(pelvisY, 0.9, mb);
        torsoPitch = THREE.MathUtils.lerp(torsoPitch, 0.12 + theronMountPose.leanPitch, mb);
        torsoRoll = THREE.MathUtils.lerp(torsoRoll, theronMountPose.bankRoll * 0.45, mb);
        windIntensity = Math.max(
          windIntensity,
          theronMountPose.isBoosting ? 3.5 : theronMountPose.isMoving ? 2.5 : 1.2
        );
      }

      // Apply smooth framerate-independent kinematics
      const dampRate = mode === 'attack' || mode === 'skill' ? 22 : 14;
      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, bodyY, dampRate, dt);
      bodyPivot.position.z = THREE.MathUtils.damp(bodyPivot.position.z, bodyZ, dampRate, dt);
      bodyPivot.rotation.set(0, bodyRotY, 0);
      pelvisGroup.position.y = THREE.MathUtils.damp(pelvisGroup.position.y, pelvisY, dampRate, dt);
      torsoPivot.rotation.x = THREE.MathUtils.damp(torsoPivot.rotation.x, torsoPitch, dampRate, dt);
      torsoPivot.rotation.y = THREE.MathUtils.damp(torsoPivot.rotation.y, torsoYaw, dampRate, dt);
      torsoPivot.rotation.z = THREE.MathUtils.damp(torsoPivot.rotation.z, torsoRoll, dampRate, dt);
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, headPitch, 14, dt);
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, headYaw, 14, dt);

      leftLegRig.hip.rotation.x = THREE.MathUtils.damp(leftLegRig.hip.rotation.x, lHipX, 16, dt);
      leftLegRig.hip.rotation.z = THREE.MathUtils.damp(leftLegRig.hip.rotation.z, lHipZ, 16, dt);
      leftLegRig.knee.rotation.x = THREE.MathUtils.damp(leftLegRig.knee.rotation.x, lKneeX, 16, dt);
      rightLegRig.hip.rotation.x = THREE.MathUtils.damp(rightLegRig.hip.rotation.x, rHipX, 16, dt);
      rightLegRig.hip.rotation.z = THREE.MathUtils.damp(rightLegRig.hip.rotation.z, rHipZ, 16, dt);
      rightLegRig.knee.rotation.x = THREE.MathUtils.damp(rightLegRig.knee.rotation.x, rKneeX, 16, dt);

      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, rArmX, dampRate, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, rArmY, dampRate, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, rArmZ, dampRate, dt);
      rightForearm.rotation.x = THREE.MathUtils.damp(rightForearm.rotation.x, rForeX, dampRate, dt);

      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, lArmX, dampRate, dt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, lArmY, dampRate, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, lArmZ, dampRate, dt);
      leftForearm.rotation.x = THREE.MathUtils.damp(leftForearm.rotation.x, lForeX, dampRate, dt);

      // Sacred Crimson Mantle Wind Kinematics (Seamless Vertex-Wave Sheet)
      const wave = elapsedSec * (2.2 + windIntensity * 0.65);
      capeUpper.rotation.x = 0.16 + windIntensity * 0.08 + Math.sin(wave) * 0.06;
      const cArr = capePosAttr.array as Float32Array;
      for (let i = 0; i < capePosAttr.count; i++) {
        const v = 1 - capeUvAttr.getY(i);
        const u = capeUvAttr.getX(i) * 2 - 1;
        const idx = i * 3;
        cArr[idx] = capeRestPos[idx] + Math.sin(wave * 0.6 - v * 2.2) * 0.025 * v;
        cArr[idx + 1] = capeRestPos[idx + 1];
        cArr[idx + 2] =
          capeRestPos[idx + 2] +
          Math.sin(wave - v * 3.6 + u * 0.85) * (0.04 + windIntensity * 0.08) * v * v;
      }
      capePosAttr.needsUpdate = true;
      if (!isMobileEco) {
        capeSheetGeo.computeVertexNormals();
      }

      // Holy Emissive Glow Pulse
      holyGlowMat.emissiveIntensity = computeBloomEmissiveIntensity(
        radiantGlowCol,
        0.85 * Math.min(1.5, glowBoost),
        0.95,
        1.45
      );

      // Update Rising Golden Embers
      const posArr = emberPosAttr.array as Float32Array;
      for (let i = 0; i < emberCount; i++) {
        const idx = i * 3;
        let py = posArr[idx + 1] + emberSpeeds[i] * dt;
        if (py > 2.35) py = 0.08;
        const ang = emberPhases[i] + elapsedSec * emberSpin * (i % 2 === 0 ? 1 : -0.7);
        const rad = emberRadii[i] * emberSpread;
        posArr[idx] = Math.cos(ang) * rad;
        posArr[idx + 1] = py;
        posArr[idx + 2] = Math.sin(ang) * rad;
      }
      emberPosAttr.needsUpdate = true;

      // Radiant Shield Dome (Gameplay, Showcase Defend or Ultimate)
      const showDome = forceDome || player.shieldTimer > 0 || player.invulnerableTimer > 0;
      shieldDome.visible = showDome;
      if (showDome) {
        shieldDome.rotation.y = elapsedSec * 1.4;
        const sPulse = 1 + Math.sin(elapsedSec * 5.2) * 0.035;
        shieldDome.scale.setScalar(sPulse);
      }

      const theronFaceExpr: FacialExpressionState =
        isDamageFlash || player.hitFlashTimer > 0
          ? 'damage'
          : mode === 'skill' || mode === 'ultimate'
            ? 'cast'
            : mode === 'attack'
              ? 'attack'
              : mode === 'defend'
                ? 'defend'
                : mode === 'victory'
                  ? 'victory'
                  : mode === 'walk' || mode === 'run' || mode === 'move'
                    ? 'move'
                    : 'idle';
      faceRig.update(theronFaceExpr, elapsedSec, dt, mode === 'ultimate' ? 1.0 : 0.78);

      const swordGrip = mode === 'attack' || mode === 'skill' || mode === 'ultimate' ? 1.05 : 0.9;
      rightHandRig.setPose(swordGrip, 1.0);
      leftHandRig.setPose(mode === 'defend' ? 1.02 : 0.88, 1.0);

      // Hit Flash Feedback
      if (player.hitFlashTimer > 0 || isDamageFlash) {
        ivoryPlateMat.emissive.setHex(player.hitFlashTimer > 0 ? 0xffffff : 0xef4444);
        ivoryPlateMat.emissiveIntensity = 0.85;
      } else {
        ivoryPlateMat.emissive.setHex(0x000000);
        ivoryPlateMat.emissiveIntensity = 0;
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
    },
  };

  return handle;
}
