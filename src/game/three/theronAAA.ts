import * as THREE from 'three';
import { PlayerEntity } from '../engine';
import { computeBloomEmissiveIntensity } from './materials';
import type { HeroShowcaseAction } from './kaelAAA';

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

export function createTheronPbrTextures(
  anisotropy: number,
  isMobileEco: boolean
): TheronPbrTextures {
  const texSize = isMobileEco ? 256 : 512;
  const maxAniso = Math.min(8, Math.max(1, anisotropy));
  const rand = makeDeterministicRand(44821);

  // 1. Forged Cathedral Ivory-Silver Steel Armor (Color + Bump + Roughness)
  const [ac, actx] = createCanvas(texSize);
  const [ab, abctx] = createCanvas(texSize);
  const [ar, arctx] = createCanvas(texSize);

  if (actx && abctx && arctx) {
    const grad = actx.createLinearGradient(0, 0, texSize, texSize);
    grad.addColorStop(0, '#ebe6da');
    grad.addColorStop(0.5, '#d8d0be');
    grad.addColorStop(1, '#bdb39e');
    actx.fillStyle = grad;
    actx.fillRect(0, 0, texSize, texSize);

    abctx.fillStyle = '#808080';
    abctx.fillRect(0, 0, texSize, texSize);

    arctx.fillStyle = '#484848';
    arctx.fillRect(0, 0, texSize, texSize);

    // Fine brushed hammered steel luster
    for (let i = 0; i < (isMobileEco ? 320 : 780); i++) {
      const x = rand() * texSize;
      const y = rand() * texSize;
      const len = 12 + rand() * 30;
      const bright = rand() > 0.48;
      actx.strokeStyle = bright ? 'rgba(255, 252, 240, 0.18)' : 'rgba(92, 82, 66, 0.14)';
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

    // Engraved cathedral plate seams & fine gold inlay lines
    const step = texSize / 4;
    for (let row = 0; row < 4; row++) {
      const y = row * step;
      actx.strokeStyle = 'rgba(72, 62, 48, 0.55)';
      actx.lineWidth = Math.max(2, texSize * 0.008);
      actx.beginPath();
      actx.moveTo(0, y);
      actx.lineTo(texSize, y);
      actx.stroke();

      actx.strokeStyle = 'rgba(245, 158, 11, 0.36)';
      actx.lineWidth = Math.max(1.5, texSize * 0.005);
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

      arctx.strokeStyle = '#909090';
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
      actx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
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
    sctx.scale(scale, scale);
    const cx = 256;
    const cy = 256;

    const grad = sctx.createRadialGradient(cx, cy, 20, cx, cy, 244);
    grad.addColorStop(0, 'rgba(254, 249, 195, 0.55)');
    grad.addColorStop(0.42, 'rgba(245, 158, 11, 0.32)');
    grad.addColorStop(0.84, 'rgba(251, 191, 36, 0.56)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(cx, cy, 244, 0, Math.PI * 2);
    sctx.fill();

    // Double consecrated cathedral rings
    sctx.strokeStyle = 'rgba(254, 243, 199, 0.96)';
    sctx.lineWidth = 5;
    sctx.beginPath();
    sctx.arc(cx, cy, 226, 0, Math.PI * 2);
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
    const eg = ectx.createRadialGradient(32, 32, 1, 32, 32, 30);
    eg.addColorStop(0, 'rgba(255, 253, 235, 1)');
    eg.addColorStop(0.35, 'rgba(253, 224, 71, 0.9)');
    eg.addColorStop(0.7, 'rgba(245, 158, 11, 0.36)');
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

function createMantlePanelGeo(topW: number, botW: number, len: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topW * 0.5, 0);
  s.lineTo(topW * 0.5, 0);
  s.quadraticCurveTo(botW * 0.48, -len * 0.5, botW * 0.5, -len);
  s.lineTo(0, -len * 1.04);
  s.lineTo(-botW * 0.5, -len);
  s.quadraticCurveTo(-botW * 0.48, -len * 0.5, -topW * 0.5, 0);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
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

  // --- PBR Paladin Cathedral Materials ---
  const ivoryPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e0d2,
      map: pbr.ivoryPlateColor,
      bumpMap: pbr.ivoryPlateBump,
      bumpScale: 0.032,
      roughnessMap: pbr.ivoryPlateRoughness,
      roughness: 0.28,
      metalness: 0.84,
    })
  );

  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      bumpMap: pbr.ivoryPlateBump,
      bumpScale: 0.025,
      roughness: 0.42,
      metalness: 0.78,
    })
  );

  const royalGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5b832,
      bumpMap: pbr.goldFiligreeBump,
      bumpScale: 0.028,
      roughness: 0.22,
      metalness: 0.94,
    })
  );

  const royalClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9e241b,
      map: pbr.royalTabardColor,
      roughness: 0.82,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );

  const darkLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261a16,
      roughness: 0.84,
      metalness: 0.12,
    })
  );

  const radiantGlowCol = new THREE.Color(0xfef08a);
  const holyGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfbbf24,
      emissiveIntensity: computeBloomEmissiveIntensity(radiantGlowCol, 1.8, 2.2, 4.6),
      roughness: 0.14,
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
  shadow.position.y = 0.015;
  shadow.scale.set(1.36, 1, 1.36);
  root.add(shadow);

  // Ground combat aura ring (shown in gameplay, hidden in lobby)
  const auraRingGeo = trackGeo(new THREE.RingGeometry(0.62, 0.8, 32));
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

  // Consecrated Ground Sunburst Sigil (flares on skills / defense / ultimate)
  const sigilGeo = trackGeo(new THREE.PlaneGeometry(2.7, 2.7));
  sigilGeo.rotateX(-Math.PI / 2);
  const sigilMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.sacredSigilTexture,
      color: 0xfde047,
      transparent: true,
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

  // Radiant Golden Aegis Dome (combat shield / Égide Sagrada ultimate)
  const shieldDome = new THREE.Group();
  const domeGeo = trackGeo(new THREE.SphereGeometry(1.18, 22, 16));
  const domeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: false,
      side: THREE.DoubleSide,
    })
  );
  const domeWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    })
  );
  const domeCore = new THREE.Mesh(domeGeo, domeMat);
  domeCore.position.y = 1.05;
  const domeWire = new THREE.Mesh(domeGeo, domeWireMat);
  domeWire.position.y = 1.05;
  domeWire.scale.setScalar(1.02);
  shieldDome.add(domeCore, domeWire);
  shieldDome.visible = false;
  root.add(shieldDome);

  // Expanding Golden Hammer Shockwave Ring (attack / skill impact)
  const shockwaveGeo = trackGeo(new THREE.RingGeometry(0.42, 0.72, 28));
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

  const pelvisGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.2, 14));
  pelvisGroup.add(makeMesh(pelvisGeo, darkSteelMat, 0, 0, 0));

  const beltGeo = trackGeo(new THREE.TorusGeometry(0.255, 0.044, 10, 22));
  beltGeo.rotateX(Math.PI / 2);
  pelvisGroup.add(makeMesh(beltGeo, royalGoldMat, 0, 0.06, 0));

  const buckleGeo = trackGeo(new THREE.OctahedronGeometry(0.074, 0));
  const buckle = makeMesh(buckleGeo, holyGlowMat, 0, 0.06, 0.26);
  buckle.scale.set(1.15, 1.05, 0.52);
  pelvisGroup.add(buckle);

  // Front & Rear Royal Tabard Banner Flaps
  const tabardGeo = trackGeo(createMantlePanelGeo(0.24, 0.3, 0.54));
  const frontTabard = makeMesh(tabardGeo, royalClothMat, 0, 0.03, 0.24);
  frontTabard.rotation.x = -0.09;
  pelvisGroup.add(frontTabard);

  const backTabard = makeMesh(tabardGeo, royalClothMat, 0, 0.03, -0.24);
  backTabard.rotation.x = 0.1;
  pelvisGroup.add(backTabard);

  // Sculpted Side Hip Tasset Plates
  const tassetGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.34, 0.24));
  for (const s of [-1, 1]) {
    const tasset = makeMesh(tassetGeo, ivoryPlateMat, s * 0.265, -0.09, 0.01);
    tasset.rotation.z = s * -0.18;
    pelvisGroup.add(tasset);
    const tTrim = makeMesh(
      trackGeo(new THREE.BoxGeometry(0.075, 0.05, 0.255)),
      royalGoldMat,
      s * 0.275,
      -0.23,
      0.01
    );
    tTrim.rotation.z = s * -0.18;
    pelvisGroup.add(tTrim);
  }

  // --- Massive Heroic Cathedral Torso ---
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.08, 0);
  pelvisGroup.add(torsoPivot);

  const chestProfile = [
    new THREE.Vector2(0.19, 0.0),
    new THREE.Vector2(0.22, 0.15),
    new THREE.Vector2(0.32, 0.38),
    new THREE.Vector2(0.34, 0.54),
    new THREE.Vector2(0.25, 0.65),
    new THREE.Vector2(0.15, 0.7),
  ];
  const cuirassGeo = trackGeo(new THREE.LatheGeometry(chestProfile, 16));
  const cuirass = makeMesh(cuirassGeo, ivoryPlateMat, 0, 0, 0);
  cuirass.scale.set(1.06, 1.0, 0.82);
  torsoPivot.add(cuirass);

  // Raised Golden Gorget Collar
  const gorgetGeo = trackGeo(new THREE.TorusGeometry(0.21, 0.042, 8, 18));
  gorgetGeo.rotateX(Math.PI / 2);
  torsoPivot.add(makeMesh(gorgetGeo, royalGoldMat, 0, 0.65, 0.01));

  // Sunburst Golden Chest Relief & Radiant Sacred Core
  const chestRingGeo = trackGeo(new THREE.TorusGeometry(0.115, 0.022, 8, 20));
  torsoPivot.add(makeMesh(chestRingGeo, royalGoldMat, 0, 0.42, 0.268));

  const chestCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.068, 0));
  const chestCore = makeMesh(chestCoreGeo, holyGlowMat, 0, 0.42, 0.278);
  chestCore.scale.set(0.85, 1.25, 0.48);
  torsoPivot.add(chestCore);

  // Diagonal Golden Cathedral Chest Straps
  const chestBarGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.42, 0.036));
  const barL = makeMesh(chestBarGeo, royalGoldMat, -0.145, 0.4, 0.245);
  barL.rotation.set(-0.08, 0.24, 0.36);
  torsoPivot.add(barL);
  const barR = makeMesh(chestBarGeo, royalGoldMat, 0.145, 0.4, 0.245);
  barR.rotation.set(-0.08, -0.24, -0.36);
  torsoPivot.add(barR);

  // --- Colossal Winged Paladin Pauldrons ---
  const pauldronDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.21, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)
  );
  const pauldronRimGeo = trackGeo(new THREE.TorusGeometry(0.205, 0.028, 8, 18));
  pauldronRimGeo.rotateX(Math.PI / 2);
  const wingGeo = trackGeo(createPaladinWingGeo());

  const buildPaladinPauldron = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    const dome = makeMesh(pauldronDomeGeo, ivoryPlateMat, 0, 0, 0);
    dome.scale.set(1.18, 1.02, 1.14);
    dome.rotation.z = side * -0.42;
    g.add(dome);

    const rim = makeMesh(pauldronRimGeo, royalGoldMat, side * 0.02, -0.02, 0);
    rim.scale.set(1.18, 1.0, 1.14);
    rim.rotation.z = side * -0.42;
    g.add(rim);

    // Lower armored lamination plate
    const lower = makeMesh(pauldronDomeGeo, darkSteelMat, side * 0.05, -0.08, 0);
    lower.scale.set(1.05, 0.72, 1.02);
    lower.rotation.z = side * -0.62;
    g.add(lower);

    // Swept golden cathedral wing ornament on each pauldron
    const wing = makeMesh(wingGeo, royalGoldMat, side * 0.14, 0.14, -0.02);
    wing.scale.set(side * 1.12, 1.12, 1.12);
    wing.rotation.set(-0.18, side * 0.22, side * -0.24);
    g.add(wing);

    return g;
  };

  const leftPauldron = buildPaladinPauldron(-1);
  leftPauldron.position.set(-0.37, 0.56, 0);
  torsoPivot.add(leftPauldron);

  const rightPauldron = buildPaladinPauldron(1);
  rightPauldron.position.set(0.37, 0.56, 0);
  torsoPivot.add(rightPauldron);

  // --- Flowing Two-Segment Royal Paladin Mantle ---
  const cape = new THREE.Group();
  cape.position.set(0, 0.62, -0.24);
  torsoPivot.add(cape);

  const claspGeo = trackGeo(new THREE.OctahedronGeometry(0.056, 0));
  cape.add(makeMesh(claspGeo, royalGoldMat, -0.22, 0.0, 0.04));
  cape.add(makeMesh(claspGeo, royalGoldMat, 0.22, 0.0, 0.04));

  const capeUpperGeo = trackGeo(createMantlePanelGeo(0.52, 0.64, 0.64));
  const capeLowerGeo = trackGeo(createMantlePanelGeo(0.64, 0.74, 0.56));
  const capeUpper = new THREE.Group();
  capeUpper.add(makeMesh(capeUpperGeo, royalClothMat, 0, 0, 0));
  const capeLower = new THREE.Group();
  capeLower.position.set(0, -0.6, 0);
  capeLower.add(makeMesh(capeLowerGeo, royalClothMat, 0, 0, 0));
  capeUpper.add(capeLower);
  cape.add(capeUpper);

  // --- Crowned Winged Paladin Greathelm ---
  const head = new THREE.Group();
  head.position.set(0, 0.74, 0.02);
  torsoPivot.add(head);

  const helmProfile = [
    new THREE.Vector2(0.165, -0.06),
    new THREE.Vector2(0.195, 0.05),
    new THREE.Vector2(0.19, 0.18),
    new THREE.Vector2(0.145, 0.28),
    new THREE.Vector2(0.0, 0.32),
  ];
  const helmDomeGeo = trackGeo(new THREE.LatheGeometry(helmProfile, 16));
  head.add(makeMesh(helmDomeGeo, ivoryPlateMat, 0, 0.02, 0));

  // Reinforced golden faceplate & cheek bevels
  const faceplateGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.18, 0.16));
  head.add(makeMesh(faceplateGeo, darkSteelMat, 0, 0.04, 0.1));

  const noseGuardGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.22, 0.065));
  head.add(makeMesh(noseGuardGeo, royalGoldMat, 0, 0.1, 0.18));

  // Radiant Golden Horizontal Visor Slit
  const visorGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.036, 0.05));
  const visorMesh = makeMesh(visorGeo, holyGlowMat, 0, 0.135, 0.172);
  head.add(visorMesh);

  // Royal Golden Crown Band & Central Crest Plume
  const crownGeo = trackGeo(new THREE.TorusGeometry(0.188, 0.026, 8, 20));
  crownGeo.rotateX(Math.PI / 2);
  head.add(makeMesh(crownGeo, royalGoldMat, 0, 0.23, 0));

  const crestSpikeGeo = trackGeo(new THREE.ConeGeometry(0.032, 0.14, 4));
  for (let i = -1; i <= 1; i++) {
    const sp = makeMesh(crestSpikeGeo, royalGoldMat, i * 0.095, 0.29, 0.12 - Math.abs(i) * 0.04);
    sp.rotation.z = -i * 0.2;
    head.add(sp);
  }

  // Twin Winged Helm Flanks
  for (const s of [-1, 1]) {
    const hWing = makeMesh(wingGeo, royalGoldMat, s * 0.2, 0.18, -0.02);
    hWing.scale.set(s * 0.85, 0.88, 0.85);
    hWing.rotation.set(-0.28, s * 0.32, s * -0.18);
    head.add(hWing);
  }

  // --- Articulated Heavy Arms, Gauntlets, Holy Warhammer & Radiant Tower Shield ---
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.094, 0.26, 6, 10));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.088, 0.26, 6, 10));
  const gauntletCuffGeo = trackGeo(new THREE.CylinderGeometry(0.115, 0.092, 0.24, 10));
  const fistGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.12, 0.12));

  // Right Arm (Colossal Runic Warhammer — Martelo do Juízo)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.38, 0.52, 0.02);
  torsoPivot.add(rightArm);
  rightArm.add(makeMesh(upperArmGeo, darkSteelMat, 0, -0.15, 0));

  const rightForearm = new THREE.Group();
  rightForearm.position.set(0, -0.3, 0);
  rightArm.add(rightForearm);
  rightForearm.add(makeMesh(forearmGeo, ivoryPlateMat, 0, -0.14, 0));
  rightForearm.add(makeMesh(gauntletCuffGeo, royalGoldMat, 0, -0.18, 0));
  rightForearm.add(makeMesh(fistGeo, ivoryPlateMat, 0, -0.33, 0));

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.34, 0.06);
  rightForearm.add(weaponPivot);

  // Build Colossal Holy Warhammer
  const hammerGroup = new THREE.Group();
  const haftGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.04, 1.56, 10));
  const haft = makeMesh(haftGeo, darkLeatherMat, 0, 0.42, 0);
  hammerGroup.add(haft);

  const haftRingGeo = trackGeo(new THREE.TorusGeometry(0.048, 0.015, 6, 14));
  haftRingGeo.rotateX(Math.PI / 2);
  hammerGroup.add(makeMesh(haftRingGeo, royalGoldMat, 0, -0.18, 0));
  hammerGroup.add(makeMesh(haftRingGeo, royalGoldMat, 0, 0.18, 0));
  hammerGroup.add(makeMesh(haftRingGeo, royalGoldMat, 0, 0.88, 0));

  const pommelGeo = trackGeo(new THREE.OctahedronGeometry(0.072, 0));
  hammerGroup.add(makeMesh(pommelGeo, royalGoldMat, 0, -0.38, 0));

  const hammerHeadGeo = trackGeo(createHammerHeadGeo());
  const hammerHead = makeMesh(hammerHeadGeo, ivoryPlateMat, 0, 1.14, 0);
  hammerGroup.add(hammerHead);

  // Burnished Golden Hammer Flanges & Solar Core
  const flangeGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.065, 0.29));
  hammerGroup.add(makeMesh(flangeGeo, royalGoldMat, 0, 1.28, 0));
  hammerGroup.add(makeMesh(flangeGeo, royalGoldMat, 0, 1.0, 0));

  const hammerCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.13, 0));
  const hammerCore = makeMesh(hammerCoreGeo, holyGlowMat, 0, 1.14, 0);
  hammerCore.scale.set(2.35, 0.95, 1.15);
  hammerGroup.add(hammerCore);

  const finialGeo = trackGeo(new THREE.ConeGeometry(0.078, 0.22, 4));
  hammerGroup.add(makeMesh(finialGeo, royalGoldMat, 0, 1.42, 0));

  // Orient hammer forward/upward heroically
  hammerGroup.rotation.set(Math.PI * 0.44, 0, 0);
  weaponPivot.add(hammerGroup);

  // Left Arm (Radiant Gothic Tower Shield — Égide do Bastião)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.38, 0.52, 0.02);
  torsoPivot.add(leftArm);
  leftArm.add(makeMesh(upperArmGeo, darkSteelMat, 0, -0.15, 0));

  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.3, 0);
  leftArm.add(leftForearm);
  leftForearm.add(makeMesh(forearmGeo, ivoryPlateMat, 0, -0.14, 0));
  leftForearm.add(makeMesh(gauntletCuffGeo, royalGoldMat, 0, -0.18, 0));
  leftForearm.add(makeMesh(fistGeo, ivoryPlateMat, 0, -0.33, 0));

  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(-0.14, -0.2, 0.14);
  shieldGroup.rotation.set(0.08, -0.58, 0.08);
  leftForearm.add(shieldGroup);

  const shieldRimGeo = trackGeo(createTowerShieldGeo(1.12, 1.12, 0.048));
  const shieldFaceGeo = trackGeo(createTowerShieldGeo(0.96, 0.96, 0.056));
  shieldGroup.add(makeMesh(shieldRimGeo, royalGoldMat, 0, 0, -0.01));
  shieldGroup.add(makeMesh(shieldFaceGeo, ivoryPlateMat, 0, 0, 0.012));

  // Glowing Sunburst Cross on Shield Face
  const shieldCrossV = makeMesh(
    trackGeo(new THREE.BoxGeometry(0.075, 0.62, 0.036)),
    royalGoldMat,
    0,
    0.02,
    0.052
  );
  const shieldCrossH = makeMesh(
    trackGeo(new THREE.BoxGeometry(0.42, 0.075, 0.036)),
    royalGoldMat,
    0,
    0.12,
    0.052
  );
  const shieldGem = makeMesh(
    trackGeo(new THREE.OctahedronGeometry(0.092, 0)),
    holyGlowMat,
    0,
    0.12,
    0.072
  );
  shieldGem.scale.set(0.95, 1.25, 0.48);
  shieldGroup.add(shieldCrossV, shieldCrossH, shieldGem);

  // --- Heavy Articulated Paladin Legs, Greaves & Armored Sabatons ---
  const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.112, 0.28, 6, 10));
  const shinGeo = trackGeo(new THREE.CapsuleGeometry(0.095, 0.29, 6, 10));
  const greaveGeo = trackGeo(new THREE.CylinderGeometry(0.118, 0.096, 0.34, 10));
  const kneePlateGeo = trackGeo(new THREE.OctahedronGeometry(0.09, 0));
  const sabatonGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.13, 0.3));

  const buildHeavyLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.165, -0.05, 0);
    pelvisGroup.add(hip);
    hip.add(makeMesh(thighGeo, darkSteelMat, 0, -0.2, 0));

    const cuisse = makeMesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.24, 0.16)),
      ivoryPlateMat,
      side * 0.02,
      -0.18,
      0.04
    );
    hip.add(cuisse);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const kp = makeMesh(kneePlateGeo, royalGoldMat, 0, 0.01, 0.115);
    kp.scale.set(1.05, 1.15, 0.72);
    knee.add(kp);

    knee.add(makeMesh(shinGeo, darkSteelMat, 0, -0.21, 0));
    knee.add(makeMesh(greaveGeo, ivoryPlateMat, 0, -0.22, 0.01));

    const boot = makeMesh(sabatonGeo, ivoryPlateMat, 0, -0.42, 0.055);
    knee.add(boot);
    const bootTrim = makeMesh(
      trackGeo(new THREE.BoxGeometry(0.168, 0.045, 0.14)),
      royalGoldMat,
      0,
      -0.44,
      0.165
    );
    knee.add(bootTrim);

    return { hip, knee };
  };

  const leftLegRig = buildHeavyLeg(-1);
  const rightLegRig = buildHeavyLeg(1);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;

  // --- Rising Golden Divine Embers (Zero GC Particle Pool) ---
  const emberCount = isMobileEco ? 22 : 42;
  const emberPositions = new Float32Array(emberCount * 3);
  const emberPhases = new Float32Array(emberCount);
  const emberRadii = new Float32Array(emberCount);
  const emberSpeeds = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    emberPhases[i] = (i / emberCount) * Math.PI * 2;
    emberRadii[i] = 0.42 + (i % 7) * 0.1;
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
      size: 0.135,
      map: pbr.emberSprite,
      color: 0xfde047,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  root.add(emberPoints);

  // --- Showcase & Combat Kinematics State ---
  let showcaseAction: HeroShowcaseAction = 'idle';
  let actionTimer = 0;

  const handle: TheronAAAHeroHandle = {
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
      showcaseAction = action;
      actionTimer = 0;
    },
    update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
      actionTimer += dt;

      // Detect gameplay special skill trigger via cooldown jump
      if (player.specialCooldown > handle.lastSpecialCooldown + 0.5) {
        handle.specialSpinTimer = 1.05;
      }
      handle.lastSpecialCooldown = player.specialCooldown;
      if (handle.specialSpinTimer > 0) {
        handle.specialSpinTimer = Math.max(0, handle.specialSpinTimer - dt);
      }

      // Death state fall
      if (handle.deathProgress > 0) {
        const dp = Math.min(1, handle.deathProgress);
        bodyPivot.rotation.x = -dp * Math.PI * 0.48;
        bodyPivot.position.y = -dp * 0.55;
        return;
      }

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
      let headPitch = 0;
      let headYaw = 0.14;

      let lHipX = -0.06;
      let lKneeX = 0.1;
      let rHipX = 0.08;
      let rKneeX = 0.12;

      let rArmX = -0.24;
      let rArmY = 0.14;
      let rArmZ = 0.24;
      let rForeX = -0.35;

      let lArmX = -0.58;
      let lArmY = 0.26;
      let lArmZ = -0.16;
      let lForeX = -0.62;

      let glowBoost = 1.0;
      let windIntensity = 0.65;
      let emberSpin = 0.95;
      let emberSpread = 1.0;
      let forceDome = false;

      if (mode === 'idle') {
        const breath = Math.sin(elapsedSec * 2.1);
        pelvisY = 0.92 + breath * 0.015;
        torsoPitch = 0.04 + breath * 0.018;
        rArmX = -0.24 + breath * 0.04;
        lArmX = -0.56 - breath * 0.03;
        headPitch = breath * 0.02;
        glowBoost = 1.0 + Math.sin(elapsedSec * 3.0) * 0.14;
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
        const recoil = Math.sin(Math.min(1, actionTimer * 4) * Math.PI);
        torsoPitch = -0.2 * recoil;
        bodyZ = -0.15 * recoil;
      }

      // Apply kinematics
      bodyPivot.position.set(0, bodyY, bodyZ);
      bodyPivot.rotation.set(0, bodyRotY, 0);
      pelvisGroup.position.y = pelvisY;
      torsoPivot.rotation.set(torsoPitch, torsoYaw, 0);
      head.rotation.set(headPitch, headYaw, 0);

      leftLegRig.hip.rotation.x = lHipX;
      leftLegRig.knee.rotation.x = lKneeX;
      rightLegRig.hip.rotation.x = rHipX;
      rightLegRig.knee.rotation.x = rKneeX;

      rightArm.rotation.set(rArmX, rArmY, rArmZ);
      rightForearm.rotation.x = rForeX;

      leftArm.rotation.set(lArmX, lArmY, lArmZ);
      leftForearm.rotation.x = lForeX;

      // Sacred Gold Mantle Wind Kinematics
      const wave = elapsedSec * (2.2 + windIntensity * 0.65);
      capeUpper.rotation.x = 0.16 + windIntensity * 0.1 + Math.sin(wave) * 0.08;
      capeLower.rotation.x = 0.12 + Math.sin(wave - 0.9) * 0.14;

      // Holy Emissive Glow Pulse
      holyGlowMat.emissiveIntensity = computeBloomEmissiveIntensity(
        radiantGlowCol,
        1.65 * glowBoost,
        2.0,
        5.0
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

      // Radiant Shield Dome (Gameplay or Showcase Ultimate)
      const showDome = forceDome || player.shieldTimer > 0 || player.invulnerableTimer > 0;
      shieldDome.visible = showDome;
      if (showDome) {
        shieldDome.rotation.y = elapsedSec * 1.4;
        const sPulse = 1 + Math.sin(elapsedSec * 5.2) * 0.035;
        shieldDome.scale.setScalar(sPulse);
      }

      // Hit Flash Feedback
      if (player.hitFlashTimer > 0) {
        ivoryPlateMat.emissive.setHex(0xffffff);
        ivoryPlateMat.emissiveIntensity = 0.85;
      } else {
        ivoryPlateMat.emissive.setHex(0x000000);
        ivoryPlateMat.emissiveIntensity = 0;
      }
    },
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };

  return handle;
}
