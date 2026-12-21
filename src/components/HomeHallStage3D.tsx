import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DRAGON_EGG_MAP, getDragonEvolutionStage } from '../data/dragons';
import { HERO_MAP } from '../data/heroes';
import type { CompanionDragonEntity, PlayerEntity } from '../game/engine';
import { AdaptiveMobileScaler } from '../game/three/adaptiveQuality';
import type { HeroShowcaseAction } from '../game/three/kaelAAA';
import { createProceduralTexturePack } from '../game/three/materials';
import {
  CompanionDragonRig3D,
  HeroRig3D,
  ModelFactory3D,
} from '../game/three/models3d';
import type { HeroVisualLoadout } from '../game/three/realisticAnatomy3d';
import { isSoftwareWebGL } from '../game/three/webglCapability';
import { DragonId, GameSettings, HeroId } from '../types/game';
import { HeroAvatar } from './HeroAvatar';

export interface HomeHallStage3DProps {
  heroId: HeroId;
  activeDragonId?: DragonId | null;
  activeDragonLevel?: number;
  previewEggId?: DragonId | null;
  equippedLoadout?: HeroVisualLoadout | null;
  settings: Pick<
    GameSettings,
    'performanceMode' | 'targetFps' | 'resolutionScale' | 'shadowsEnabled' | 'bloomEnabled'
  >;
  className?: string;
}

type QualityTier = 'high' | 'balanced' | 'mobile_eco';

const IDLE_CYCLE_ACTIONS: HeroShowcaseAction[] = ['idle', 'idle', 'defend', 'idle', 'victory'];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function createHallPlayerProxy(): PlayerEntity {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 22,
    facingAngle: Math.PI / 2,
    hp: 1000,
    maxHp: 1000,
    damage: 140,
    attackSpeed: 1,
    moveSpeed: 260,
    range: 140,
    critChance: 0.2,
    critMultiplier: 1.8,
    armor: 15,
    extraProjectiles: 0,
    pickupRadius: 80,
    vampirismHeal: 0,
    thornsRatio: 0,
    specialPowerMult: 1,
    specialCooldown: 0,
    specialMaxCooldown: 8,
    attackTimer: 0,
    swingAnimTimer: 0,
    swingAngle: 0,
    walkPhase: 0,
    hitFlashTimer: 0,
    iFrames: 0,
    shieldTimer: 0,
    invulnerableTimer: 0,
    stealthTimer: 0,
    xp: 0,
    xpToNext: 100,
    level: 1,
  };
}

function createHallCompanionProxy(
  dragonId: DragonId,
  level: number
): CompanionDragonEntity {
  return {
    dragonId,
    level,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facingAngle: Math.PI / 2,
    wingPhase: 0.22,
    attackTimer: 0,
    skillTimer: 0,
    skillMaxCooldown: 8,
    attackAnimTimer: 0,
    skillAnimTimer: 0,
  };
}

function createEggLatheGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * Math.PI;
    const taper = 1 - t * 0.26;
    const r = Math.sin(angle) * 0.28 * taper;
    const y = t * 0.72;
    pts.push(new THREE.Vector2(Math.max(0.002, r), y));
  }
  return new THREE.LatheGeometry(pts, 20);
}

function createEggScaleTextures(primaryHex: string, glowHex: string): {
  colorMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const c = cCan.getContext('2d')!;
  const grad = c.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(0.55, '#2b1318');
  grad.addColorStop(1, '#100811');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);

  c.strokeStyle = 'rgba(0,0,0,0.52)';
  c.lineWidth = 2;
  for (let r = 0; r < 12; r++) {
    const y = (r / 12) * size;
    const off = r % 2 === 0 ? 0 : size / 20;
    for (let k = -1; k <= 10; k++) {
      const x = (k / 10) * size + off;
      c.beginPath();
      c.arc(x, y, size / 18, 0.1 * Math.PI, 0.9 * Math.PI);
      c.stroke();
    }
  }

  const eCan = document.createElement('canvas');
  eCan.width = size;
  eCan.height = size;
  const e = eCan.getContext('2d')!;
  e.fillStyle = '#000000';
  e.fillRect(0, 0, size, size);
  e.strokeStyle = glowHex;
  e.lineWidth = 3;
  e.lineCap = 'round';
  const fissures = [0.22, 0.52, 0.78];
  for (const fx of fissures) {
    e.beginPath();
    let x = size * fx;
    let y = 18;
    e.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += Math.sin(s * 2.2 + fx * 10) * 14;
      y += size / 7;
      e.lineTo(x, y);
    }
    e.stroke();
  }

  const colorMap = new THREE.CanvasTexture(cCan);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(eCan);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { colorMap, emissiveMap };
}

function createGothicArchShape(width: number, height: number, thickness: number): THREE.Shape {
  const outer = new THREE.Shape();
  const hw = width * 0.5;
  const springY = height * 0.56;
  outer.moveTo(-hw, 0);
  outer.lineTo(-hw, springY);
  outer.quadraticCurveTo(-hw * 0.68, height * 0.88, 0, height);
  outer.quadraticCurveTo(hw * 0.68, height * 0.88, hw, springY);
  outer.lineTo(hw, 0);

  const ihw = Math.max(0.2, hw - thickness);
  const iHeight = Math.max(0.4, height - thickness * 1.15);
  outer.lineTo(ihw, 0);
  outer.lineTo(ihw, springY);
  outer.quadraticCurveTo(ihw * 0.68, iHeight * 0.88, 0, iHeight);
  outer.quadraticCurveTo(-ihw * 0.68, iHeight * 0.88, -ihw, springY);
  outer.lineTo(-ihw, 0);
  outer.closePath();
  return outer;
}

/**
 * Generates procedural magma-fissure pelt texture for the Shadow Wolf Guardian 3D companion.
 */
function createWolfFurMagmaTextures(): {
  colorMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const c = cCan.getContext('2d')!;
  const grad = c.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#141722');
  grad.addColorStop(0.55, '#0d0f17');
  grad.addColorStop(1, '#1b0a0c');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);

  const bCan = document.createElement('canvas');
  bCan.width = size;
  bCan.height = size;
  const b = bCan.getContext('2d')!;
  b.fillStyle = '#707070';
  b.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = ((i * 73) % 1000) / 1000 * size;
    const y = ((i * 41) % 1000) / 1000 * size;
    const len = 8 + (i % 9);
    const shade = i % 2 === 0 ? 'rgba(60,72,96,0.34)' : 'rgba(6,7,12,0.5)';
    c.strokeStyle = shade;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + ((i % 5) - 2) * 1.4, y + len);
    c.stroke();

    b.strokeStyle = i % 2 === 0 ? 'rgba(185,185,185,0.4)' : 'rgba(40,40,40,0.45)';
    b.lineWidth = 1.2;
    b.beginPath();
    b.moveTo(x, y);
    b.lineTo(x + ((i % 5) - 2) * 1.4, y + len);
    b.stroke();
  }

  const eCan = document.createElement('canvas');
  eCan.width = size;
  eCan.height = size;
  const e = eCan.getContext('2d')!;
  e.fillStyle = '#000000';
  e.fillRect(0, 0, size, size);
  e.strokeStyle = '#ff331a';
  e.lineWidth = 3.2;
  e.lineCap = 'round';
  const veinSeeds = [0.16, 0.34, 0.56, 0.72, 0.86];
  for (const vs of veinSeeds) {
    e.beginPath();
    let vx = vs * size;
    let vy = 10;
    e.moveTo(vx, vy);
    for (let s = 0; s < 6; s++) {
      vx += Math.sin(s * 2.1 + vs * 12) * 13;
      vy += size / 7;
      e.lineTo(vx, vy);
    }
    e.stroke();
  }

  const colorMap = new THREE.CanvasTexture(cCan);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(eCan);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.colorSpace = THREE.NoColorSpace;
  return { colorMap, emissiveMap, bumpMap };
}

interface ShadowWolfHandle {
  group: THREE.Group;
  update: (elapsedSec: number) => void;
  triggerAlert: () => void;
  dispose: () => void;
}

/**
 * Builds an articulated 3D Shadow Wolf Guardian with magma fissures, sculpted mane spines,
 * muscular stance planted cleanly on y = 0, glowing crimson eyes, and animated head/jaw/tail.
 */
function createShadowWolfGuardian3D(castShadows: boolean): ShadowWolfHandle {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tex = createWolfFurMagmaTextures();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const peltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161924,
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.04,
      emissive: 0xff2a14,
      emissiveMap: tex.emissiveMap,
      emissiveIntensity: 0.95,
      roughness: 0.72,
      metalness: 0.22,
    })
  );
  const darkFurMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0e1018,
      bumpMap: tex.bumpMap,
      bumpScale: 0.045,
      roughness: 0.85,
      metalness: 0.12,
    })
  );
  const clawMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241d22,
      roughness: 0.35,
      metalness: 0.65,
    })
  );
  const eyeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff3b1f,
    })
  );
  const fissureMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff451a,
      transparent: true,
      opacity: 0.9,
    })
  );

  // Body pivot for organic breathing
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.56, 0);
  group.add(bodyPivot);

  // Muscular hunched chest & ribcage
  const chestGeo = trackGeo(new THREE.SphereGeometry(0.28, 16, 12));
  chestGeo.scale(0.86, 0.92, 1.32);
  const chest = new THREE.Mesh(chestGeo, peltMat);
  chest.position.set(0, 0.08, 0.18);
  chest.castShadow = castShadows;
  chest.receiveShadow = true;
  bodyPivot.add(chest);

  // Narrow wolf waist & haunches
  const abdomenGeo = trackGeo(new THREE.SphereGeometry(0.22, 14, 10));
  abdomenGeo.scale(0.76, 0.82, 1.25);
  const abdomen = new THREE.Mesh(abdomenGeo, peltMat);
  abdomen.position.set(0, 0.01, -0.22);
  abdomen.castShadow = castShadows;
  bodyPivot.add(abdomen);

  // Sculpted glowing chest magma fissure crest (beveled tapered shard, zero BoxGeometry)
  const crackShape = new THREE.Shape();
  crackShape.moveTo(0, 0.13);
  crackShape.lineTo(0.022, 0.02);
  crackShape.lineTo(0.012, -0.13);
  crackShape.lineTo(-0.016, -0.02);
  crackShape.closePath();
  const crackGeo = trackGeo(
    new THREE.ExtrudeGeometry(crackShape, {
      depth: 0.038,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.006,
      bevelSegments: 2,
    })
  );
  crackGeo.center();
  for (let i = -1; i <= 1; i++) {
    const cr = new THREE.Mesh(crackGeo, fissureMat);
    cr.position.set(i * 0.085, 0.04, 0.51);
    cr.rotation.z = i * 0.34;
    cr.rotation.x = -0.35;
    bodyPivot.add(cr);
  }

  // Swept obsidian mane & back fur spines along shoulders
  const spineGeo = trackGeo(new THREE.ConeGeometry(0.065, 0.28, 8));
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(spineGeo, darkFurMat);
    const t = i / 5;
    sp.position.set((i % 2 === 0 ? -1 : 1) * 0.04, 0.32 - t * 0.12, 0.34 - t * 0.48);
    sp.rotation.x = -0.82 - t * 0.18;
    sp.castShadow = castShadows;
    bodyPivot.add(sp);
  }

  // Shoulder ruff spikes for ferocious wide silhouette
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const ruff = new THREE.Mesh(spineGeo, darkFurMat);
      ruff.scale.set(0.9, 1.05 - k * 0.14, 0.9);
      ruff.position.set(side * (0.21 + k * 0.03), 0.24 - k * 0.08, 0.26 - k * 0.11);
      ruff.rotation.z = side * -0.58;
      ruff.rotation.x = -0.65;
      bodyPivot.add(ruff);
    }
  }

  // Articulated Neck & Sculpted Wolf Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.22, 0.44);
  bodyPivot.add(headPivot);

  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.21, 0.28, 14));
  neckGeo.rotateX(Math.PI * 0.28);
  const neck = new THREE.Mesh(neckGeo, peltMat);
  neck.position.set(0, 0.03, 0.07);
  neck.castShadow = castShadows;
  headPivot.add(neck);

  const craniumGeo = trackGeo(new THREE.SphereGeometry(0.165, 18, 14));
  craniumGeo.scale(0.92, 0.88, 1.18);
  const cranium = new THREE.Mesh(craniumGeo, peltMat);
  cranium.position.set(0, 0.12, 0.22);
  cranium.castShadow = castShadows;
  headPivot.add(cranium);

  // Tapered sculpted wolf snout + brow ridges
  const snoutGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.1, 0.24, 14));
  snoutGeo.rotateX(Math.PI / 2);
  const snout = new THREE.Mesh(snoutGeo, darkFurMat);
  snout.scale.set(1.06, 0.86, 1.0);
  snout.position.set(0, 0.095, 0.39);
  snout.castShadow = castShadows;
  headPivot.add(snout);

  const noseGeo = trackGeo(new THREE.SphereGeometry(0.042, 12, 10));
  noseGeo.scale(1.1, 0.82, 1.0);
  const nose = new THREE.Mesh(noseGeo, clawMat);
  nose.position.set(0, 0.105, 0.51);
  headPivot.add(nose);

  // Sculpted lower canine mandible + fangs + tongue (zero BoxGeometry)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.045, 0.24);
  headPivot.add(jawPivot);
  const mandibleGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.074, 0.22, 12));
  mandibleGeo.rotateX(Math.PI / 2);
  const jaw = new THREE.Mesh(mandibleGeo, darkFurMat);
  jaw.scale.set(1.05, 0.62, 1.0);
  jaw.position.set(0, -0.008, 0.125);
  jawPivot.add(jaw);

  const fangMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe7dfd5,
      roughness: 0.32,
      metalness: 0.08,
    })
  );
  const tongueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9f2b3b,
      roughness: 0.45,
    })
  );
  const fangGeo = trackGeo(new THREE.ConeGeometry(0.013, 0.046, 8));
  for (const side of [-1, 1] as const) {
    const upperFang = new THREE.Mesh(fangGeo, fangMat);
    upperFang.rotation.x = Math.PI;
    upperFang.position.set(side * 0.038, 0.052, 0.445);
    headPivot.add(upperFang);

    const lowerFang = new THREE.Mesh(fangGeo, fangMat);
    lowerFang.scale.setScalar(0.84);
    lowerFang.position.set(side * 0.032, 0.018, 0.205);
    jawPivot.add(lowerFang);
  }
  const tongueGeo = trackGeo(new THREE.SphereGeometry(0.034, 10, 8));
  tongueGeo.scale(0.85, 0.3, 2.2);
  const tongue = new THREE.Mesh(tongueGeo, tongueMat);
  tongue.position.set(0, 0.008, 0.12);
  jawPivot.add(tongue);

  // Glowing crimson eyes + angry brow ridges
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.025, 12, 10));
  const browGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.06, 4, 8));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.072, 0.155, 0.355);
    headPivot.add(eye);
    const brow = new THREE.Mesh(browGeo, darkFurMat);
    brow.position.set(side * 0.072, 0.184, 0.352);
    brow.rotation.set(0.2, 0, side * -0.45);
    headPivot.add(brow);
  }

  // Pointed wolf ears
  const earGeo = trackGeo(new THREE.ConeGeometry(0.052, 0.19, 8));
  const earL = new THREE.Mesh(earGeo, darkFurMat);
  earL.position.set(-0.095, 0.28, 0.17);
  earL.rotation.z = 0.24;
  earL.rotation.x = 0.12;
  headPivot.add(earL);
  const earR = new THREE.Mesh(earGeo, darkFurMat);
  earR.position.set(0.095, 0.28, 0.17);
  earR.rotation.z = -0.24;
  earR.rotation.x = 0.12;
  headPivot.add(earR);

  // Anatomical muscular forelegs & hindlegs (shoulder/haunch musculature, elbow/hock joints, tapered pasterns & clawed paws)
  const shoulderMuscleGeo = trackGeo(new THREE.SphereGeometry(0.115, 14, 10));
  shoulderMuscleGeo.scale(0.86, 1.32, 1.08);
  const haunchMuscleGeo = trackGeo(new THREE.SphereGeometry(0.135, 14, 10));
  haunchMuscleGeo.scale(0.88, 1.4, 1.24);
  const upperLegGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.056, 0.34, 14));
  const lowerLegGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.036, 0.31, 14));
  const jointCapGeo = trackGeo(new THREE.SphereGeometry(0.056, 12, 10));
  const pawGeo = trackGeo(new THREE.SphereGeometry(0.068, 12, 10));
  pawGeo.scale(0.95, 0.56, 1.42);

  const legSpecs = [
    { x: -0.18, z: 0.35, front: true },
    { x: 0.18, z: 0.35, front: true },
    { x: -0.17, z: -0.35, front: false },
    { x: 0.17, z: -0.35, front: false },
  ];
  for (const ls of legSpecs) {
    const legRoot = new THREE.Group();
    legRoot.position.set(ls.x, 0.56, ls.z);

    // Muscular sculpted shoulder / hindquarter cap seamlessly bridging torso into upper leg
    const shoulderCap = new THREE.Mesh(ls.front ? shoulderMuscleGeo : haunchMuscleGeo, peltMat);
    shoulderCap.position.set(ls.x > 0 ? -0.015 : 0.015, -0.04, ls.front ? 0.01 : -0.02);
    shoulderCap.rotation.x = ls.front ? 0.28 : -0.35;
    shoulderCap.castShadow = castShadows;
    legRoot.add(shoulderCap);

    // Upper limb angled along canine shoulder/femur bone line
    const upper = new THREE.Mesh(upperLegGeo, peltMat);
    upper.position.set(0, -0.17, ls.front ? -0.03 : 0.04);
    upper.rotation.x = ls.front ? 0.28 : -0.44;
    upper.castShadow = castShadows;
    legRoot.add(upper);

    // Pronounced canine elbow (back) / hock (rearward knee) joint
    const jointZ = ls.front ? -0.075 : -0.07;
    const jointY = ls.front ? -0.3 : -0.29;
    const kneeCap = new THREE.Mesh(jointCapGeo, darkFurMat);
    kneeCap.position.set(0, jointY, jointZ);
    legRoot.add(kneeCap);

    // Tapered forearm / hock-to-pastern lower leg
    const lower = new THREE.Mesh(lowerLegGeo, darkFurMat);
    lower.position.set(0, -0.41, ls.front ? -0.01 : -0.015);
    lower.rotation.x = ls.front ? -0.24 : 0.34;
    lower.castShadow = castShadows;
    legRoot.add(lower);

    const paw = new THREE.Mesh(pawGeo, darkFurMat);
    paw.position.set(0, -0.53, ls.front ? 0.065 : 0.045);
    paw.receiveShadow = true;
    paw.castShadow = castShadows;
    legRoot.add(paw);

    group.add(legRoot);
  }

  // Bushy sweeping shadow tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.04, -0.44);
  bodyPivot.add(tailPivot);
  const tailGeo = trackGeo(new THREE.ConeGeometry(0.095, 0.58, 8));
  tailGeo.rotateX(-Math.PI * 0.62);
  const tail = new THREE.Mesh(tailGeo, darkFurMat);
  tail.position.set(0, -0.08, -0.24);
  tail.castShadow = castShadows;
  tailPivot.add(tail);

  let alertTimer = 0;

  return {
    group,
    triggerAlert: () => {
      alertTimer = 1.4;
    },
    update: (elapsedSec: number) => {
      if (alertTimer > 0) alertTimer = Math.max(0, alertTimer - 0.016);
      const breath = Math.sin(elapsedSec * 2.25);
      const alertBoost = alertTimer > 0 ? Math.sin(alertTimer * Math.PI) : 0;

      bodyPivot.position.y = 0.56 + breath * 0.018;
      bodyPivot.scale.set(1 + breath * 0.014, 1 + breath * 0.018, 1);
      headPivot.rotation.y = Math.sin(elapsedSec * 0.72) * 0.16 + alertBoost * 0.1;
      headPivot.rotation.x = -0.04 + Math.sin(elapsedSec * 1.4) * 0.035 - alertBoost * 0.16;
      jawPivot.rotation.x = 0.08 + Math.max(0, breath) * 0.05 + alertBoost * 0.28;
      earL.rotation.z = 0.24 + Math.sin(elapsedSec * 3.1) * 0.04;
      earR.rotation.z = -0.24 - Math.sin(elapsedSec * 3.6 + 1.0) * 0.04;
      tailPivot.rotation.y = Math.sin(elapsedSec * 1.85) * 0.2;
      tailPivot.rotation.x = Math.cos(elapsedSec * 1.2) * 0.06;
      peltMat.emissiveIntensity = 0.78 + Math.sin(elapsedSec * 2.9) * 0.26 + alertBoost * 0.85;
      fissureMat.opacity = 0.74 + Math.sin(elapsedSec * 2.9) * 0.22;
    },
    dispose: () => {
      tex.colorMap.dispose();
      tex.emissiveMap.dispose();
      tex.bumpMap.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Builds the Right-Side 3D Gothic Weapon & Armor Arsenal Wall inspired by the reference hall.
 */
function buildArsenalRackWall(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  forgedIronMat: THREE.Material,
  darkStoneMat: THREE.Material,
  goldMat: THREE.Material,
  isSoftwareGl: boolean
): THREE.Group {
  const arsenal = new THREE.Group();

  const bladeSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f9db5,
      roughness: 0.22,
      metalness: 0.94,
    })
  );
  const crimsonStripMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.82,
    })
  );
  const shieldRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c242d,
      roughness: 0.36,
      metalness: 0.86,
    })
  );

  // Monumental stone backing panel & forged iron vault frame
  const backPanelGeo = trackGeo(new THREE.BoxGeometry(3.4, 3.85, 0.28));
  const backPanel = new THREE.Mesh(backPanelGeo, darkStoneMat);
  backPanel.position.set(0, 1.9, -0.16);
  backPanel.receiveShadow = true;
  arsenal.add(backPanel);

  const sidePostGeo = trackGeo(new THREE.BoxGeometry(0.24, 4.0, 0.44));
  for (const sx of [-1.62, 1.62]) {
    const post = new THREE.Mesh(sidePostGeo, forgedIronMat);
    post.position.set(sx, 1.98, 0);
    post.castShadow = !isSoftwareGl;
    arsenal.add(post);
  }
  const topBeamGeo = trackGeo(new THREE.BoxGeometry(3.6, 0.28, 0.48));
  const topBeam = new THREE.Mesh(topBeamGeo, forgedIronMat);
  topBeam.position.set(0, 3.92, 0.02);
  arsenal.add(topBeam);

  // Subtle glowing crimson recessed backlights illuminating weapon silhouettes
  const stripGeo = trackGeo(new THREE.BoxGeometry(2.96, 0.05, 0.04));
  for (const sy of [0.95, 1.95, 2.95]) {
    const strip = new THREE.Mesh(stripGeo, crimsonStripMat);
    strip.position.set(0, sy + 0.36, -0.01);
    arsenal.add(strip);

    const shelfGeo = trackGeo(new THREE.BoxGeometry(3.08, 0.08, 0.36));
    const shelf = new THREE.Mesh(shelfGeo, forgedIronMat);
    shelf.position.set(0, sy - 0.14, 0.06);
    shelf.receiveShadow = true;
    arsenal.add(shelf);
  }

  // Sculpted beveled 3D Greatswords & Blades horizontally displayed on top two shelves
  const swordBladeShape = new THREE.Shape();
  swordBladeShape.moveTo(-0.74, -0.052);
  swordBladeShape.lineTo(0.56, -0.044);
  swordBladeShape.lineTo(0.8, 0);
  swordBladeShape.lineTo(0.56, 0.044);
  swordBladeShape.lineTo(-0.74, 0.052);
  swordBladeShape.closePath();
  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(swordBladeShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.006,
      bevelSegments: 2,
    })
  );
  bladeGeo.center();

  const hiltGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.36, 12));
  hiltGeo.rotateZ(Math.PI / 2);

  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.022, -0.16);
  guardShape.quadraticCurveTo(0.035, -0.05, 0.028, 0);
  guardShape.quadraticCurveTo(0.035, 0.05, -0.022, 0.16);
  guardShape.lineTo(-0.045, 0.12);
  guardShape.lineTo(-0.032, 0);
  guardShape.lineTo(-0.045, -0.12);
  guardShape.closePath();
  const guardGeo = trackGeo(
    new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.048,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.006,
      bevelSegments: 2,
    })
  );
  guardGeo.center();
  const pommelGeo = trackGeo(new THREE.OctahedronGeometry(0.046, 1));

  const rackSlots = [
    { x: -0.45, y: 2.98, scale: 1.02 },
    { x: 0.48, y: 2.52, scale: 0.9 },
    { x: -0.25, y: 2.02, scale: 0.96 },
    { x: 0.42, y: 1.56, scale: 0.84 },
  ];
  for (const slot of rackSlots) {
    const sword = new THREE.Group();
    sword.position.set(slot.x, slot.y, 0.12);
    sword.scale.setScalar(slot.scale);

    const blade = new THREE.Mesh(bladeGeo, bladeSteelMat);
    sword.add(blade);

    const guard = new THREE.Mesh(guardGeo, goldMat);
    guard.position.set(-0.78, 0, 0);
    sword.add(guard);

    const hilt = new THREE.Mesh(hiltGeo, forgedIronMat);
    hilt.position.set(-0.98, 0, 0);
    sword.add(hilt);

    const pommel = new THREE.Mesh(pommelGeo, goldMat);
    pommel.position.set(-1.18, 0, 0);
    sword.add(pommel);

    arsenal.add(sword);
  }

  // Forged Metal Shields & Vertical Spears on bottom shelf
  const shieldGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.28, 0.08, 8));
  shieldGeo.rotateX(Math.PI / 2);
  const bossGeo = trackGeo(new THREE.SphereGeometry(0.095, 10, 8));
  for (const sx of [-0.95, 0.0, 0.95]) {
    const sh = new THREE.Mesh(shieldGeo, shieldRimMat);
    sh.position.set(sx, 0.88, 0.14);
    arsenal.add(sh);

    const rim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.32, 0.022, 6, 8)),
      goldMat
    );
    rim.position.set(sx, 0.88, 0.18);
    arsenal.add(rim);

    const boss = new THREE.Mesh(bossGeo, goldMat);
    boss.position.set(sx, 0.88, 0.19);
    arsenal.add(boss);
  }

  return arsenal;
}

export const HomeHallStage3D: React.FC<HomeHallStage3DProps> = ({
  heroId,
  activeDragonId = null,
  activeDragonLevel = 1,
  previewEggId = 'ignar',
  equippedLoadout = null,
  settings,
  className = '',
}) => {
  const hero = HERO_MAP[heroId];
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [fallbackImgFailed, setFallbackImgFailed] = useState(false);

  const equippedLoadoutRef = useRef<HeroVisualLoadout | null>(equippedLoadout);
  equippedLoadoutRef.current = equippedLoadout;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const stageStateRef = useRef({
    yaw: 0.04,
    targetYaw: 0.04,
    angularVelocity: 0,
    isDragging: false,
    action: 'idle' as HeroShowcaseAction,
    actionTimer: 0,
    idlePulseTimer: 4.5,
    idlePulseIndex: 0,
  });

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragPointerIdRef = useRef<number | null>(null);
  const lastDragXRef = useRef<number>(0);
  const dragMovedPxRef = useRef<number>(0);

  interface HallRuntime {
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    keyLight: THREE.DirectionalLight;
    coolFillLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    runeGlowLight: THREE.PointLight;
    brazierLightL: THREE.PointLight;
    brazierLightR: THREE.PointLight;
    portalLight: THREE.PointLight;
    actorTurntable: THREE.Group;
    modelFactory: ModelFactory3D;
    isSoftwareGl: boolean;
    isMobile: boolean;
    activeHeroRig: HeroRig3D | null;
    activeDragonRig: CompanionDragonRig3D | null;
    activeDragonAnchor: THREE.Group | null;
    companionProxy: CompanionDragonEntity | null;
    wolfHandle: ShadowWolfHandle | null;
    eggGroup: THREE.Group | null;
    eggMesh: THREE.Mesh | null;
    eggTextures: { colorMap: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null;
    scaler: AdaptiveMobileScaler;
    applyQualityConfig: (s: HomeHallStage3DProps['settings']) => void;
    syncSize: () => void;
  }

  const runtimeRef = useRef<HallRuntime | null>(null);
  const effectiveQualityKey = `${settings.performanceMode}:${settings.targetFps}:${settings.resolutionScale}:${settings.shadowsEnabled}`;

  useEffect(() => {
    const viewport = viewportRef.current;
    const mount = canvasMountRef.current;
    if (!viewport || !mount) return;

    setWebglFailed(false);
    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const isSoftwareGl = isSoftwareWebGL();
    const initSettings = settingsRef.current;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && initSettings.performanceMode !== 'mobile_eco',
        alpha: false,
        powerPreference: isMobile ? 'default' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const glCtx = renderer.getContext();
    if (!glCtx) {
      renderer.dispose();
      setWebglFailed(true);
      return;
    }

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    mount.replaceChildren(canvas);

    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    let scene: THREE.Scene;
    try {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(0x0b0c14, 1);

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b0c14);
      // Cool slate-blue depth fog contrasting against warm crimson core
      scene.fog = new THREE.FogExp2(0x111524, 0.046);

      // PMREM studio environment so armor steel, gold, and arsenal blades gleam realistically
      try {
        pmremGenerator = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
        roomEnv.dispose();
        scene.environment = envTarget.texture;
      } catch {
        // Fallback cleanly to directional lights if PMREM shader fails on restricted GPU drivers
        envTarget?.dispose();
        pmremGenerator?.dispose();
        envTarget = null;
        pmremGenerator = null;
      }
    } catch {
      try {
        renderer.dispose();
      } catch {
        // ignore
      }
      mount.replaceChildren();
      setWebglFailed(true);
      return;
    }

    const initialW = Math.max(240, viewport.clientWidth || 360);
    const initialH = Math.max(320, viewport.clientHeight || 640);
    const camera = new THREE.PerspectiveCamera(40, initialW / initialH, 0.15, 70);

    // Lower heroic camera angle tuned separately for portrait (vertical) & landscape (horizontal) phones
    const syncCameraFraming = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      const isNarrowPortrait = aspect < 0.72;
      const isSquareTablet = aspect >= 0.72 && aspect < 1.25;
      const isCompactPhoneLandscape = aspect >= 1.55 && h < 540;

      if (isNarrowPortrait) {
        // Vertical phone: pull back cleanly so hero + dragon + wolf fit head-to-toe between header & dock
        camera.fov = 44;
        camera.position.set(0.02, 1.24, 6.75);
        camera.lookAt(0.04, 0.96, -0.2);
      } else if (isSquareTablet) {
        camera.fov = 40;
        camera.position.set(0.06, 1.2, 5.55);
        camera.lookAt(0.08, 0.98, -0.25);
      } else if (isCompactPhoneLandscape) {
        // Horizontal phone: heroic low-angle wide shot displaying arsenal wall, dragon, hero & wolf
        camera.fov = 39;
        camera.position.set(0.12, 1.12, 4.95);
        camera.lookAt(0.14, 0.95, -0.35);
      } else {
        camera.fov = 37;
        camera.position.set(0.1, 1.18, 5.1);
        camera.lookAt(0.12, 0.98, -0.35);
      }
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    };

    const scaler = new AdaptiveMobileScaler({
      quality: initSettings.performanceMode,
      targetFps: initSettings.targetFps,
      userBloomEnabled: initSettings.bloomEnabled,
      userShadowsEnabled: initSettings.shadowsEnabled,
      isSoftwareGl,
      isMobileDevice: isMobile,
    });

    const applyRendererQuality = (
      s: HomeHallStage3DProps['settings'],
      adaptiveScaleMult: number,
      allowDynamicShadows: boolean
    ) => {
      if (!renderer) return;
      const maxDpr = isSoftwareGl
        ? 1
        : s.performanceMode === 'mobile_eco'
          ? 1.0
          : s.performanceMode === 'balanced'
            ? isMobile
              ? 1.35
              : 1.5
            : isMobile
              ? 1.75
              : 2.0;
      const rawDpr = (window.devicePixelRatio || 1) * (s.resolutionScale || 1) * adaptiveScaleMult;
      const dpr = clamp(Math.round(rawDpr * 20) / 20, 0.7, maxDpr);
      const w = Math.max(240, viewport.clientWidth || 360);
      const h = Math.max(320, viewport.clientHeight || 640);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      renderer.shadowMap.enabled =
        !isSoftwareGl && s.shadowsEnabled && s.performanceMode !== 'mobile_eco' && allowDynamicShadows;
    };

    const syncSize = () => {
      const w = Math.max(240, viewport.clientWidth || 360);
      const h = Math.max(320, viewport.clientHeight || 640);
      syncCameraFraming(w, h);
      const qState = scaler.getState(false);
      applyRendererQuality(settingsRef.current, qState.scaleMultiplier, qState.allowDynamicShadows);
    };
    syncSize();

    // --- Bimodal Cinematic Lighting: Cool Steel Blue Edges vs Crimson/Amber Core ---
    const hemiLight = new THREE.HemisphereLight(0x9bb7dc, 0x26090e, 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xeef3ff, 2.05);
    keyLight.position.set(2.4, 5.2, 4.4);
    keyLight.castShadow =
      !isSoftwareGl && initSettings.shadowsEnabled && initSettings.performanceMode !== 'mobile_eco';
    const shadowRes =
      initSettings.performanceMode === 'high' ? (isMobile ? 1024 : 2048) : 1024;
    keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -4.6;
    keyLight.shadow.camera.right = 4.6;
    keyLight.shadow.camera.top = 4.4;
    keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    // Cool blue side fill giving metallic armor & mist cinematic separation
    const coolFillLight = new THREE.DirectionalLight(0x6398dc, 1.55);
    coolFillLight.position.set(-4.2, 2.4, 2.6);
    scene.add(coolFillLight);

    // Intense crimson portal silhouette rim behind hero, dragon & wolf
    const rimLight = new THREE.DirectionalLight(0xe11d48, 3.1);
    rimLight.position.set(-1.2, 3.6, -5.6);
    scene.add(rimLight);

    const goldRimLight = new THREE.DirectionalLight(0xf59e0b, 1.6);
    goldRimLight.position.set(3.2, 2.8, -3.6);
    scene.add(goldRimLight);

    // Crimson underglow radiating directly upward from the glowing floor rune circle
    const runeGlowLight = new THREE.PointLight(0xff2a14, 4.2, 7.2, 1.6);
    runeGlowLight.position.set(0, 0.34, 0.25);
    scene.add(runeGlowLight);

    const brazierLightL = new THREE.PointLight(0xff5b1a, 3.2, 11, 1.5);
    brazierLightL.position.set(-2.95, 1.45, 0.25);
    scene.add(brazierLightL);

    const brazierLightR = new THREE.PointLight(0xff6b24, 3.2, 11, 1.5);
    brazierLightR.position.set(3.15, 1.55, -0.45);
    scene.add(brazierLightR);

    const portalLight = new THREE.PointLight(0xef2a2a, 6.4, 22, 1.28);
    portalLight.position.set(0, 3.7, -9.2);
    scene.add(portalLight);

    // --- Procedural PBR Textures & Rig Factory ---
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const texQuality: QualityTier =
      isSoftwareGl || initSettings.performanceMode === 'mobile_eco'
        ? 'mobile_eco'
        : initSettings.performanceMode === 'high'
          ? 'high'
          : 'balanced';
    const texturePack = createProceduralTexturePack('lost_volcano', maxAniso, texQuality);
    const modelFactory = new ModelFactory3D(
      texturePack,
      !isSoftwareGl && initSettings.shadowsEnabled && initSettings.performanceMode !== 'mobile_eco',
      false
    );

    const hallGeos: THREE.BufferGeometry[] = [];
    const hallMats: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      hallGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      hallMats.push(m);
      return m;
    };

    // Polished dark wet basalt floor reflecting cool & crimson lights
    const basaltFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b1c26,
        map: texturePack.stoneColor,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.032,
        roughness: 0.28,
        metalness: 0.44,
      })
    );
    const darkStoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x141520,
        map: texturePack.stoneColor,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.065,
        roughness: 0.78,
        metalness: 0.18,
      })
    );
    const carvedStoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x242633,
        map: texturePack.stoneColor,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.048,
        roughness: 0.56,
        metalness: 0.3,
      })
    );
    const goldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd99b26,
        roughness: 0.24,
        metalness: 0.94,
        anisotropy: 0.75,
        emissive: 0x291503,
        emissiveIntensity: 0.24,
      })
    );
    const forgedIronMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b1e29,
        roughness: 0.34,
        metalness: 0.88,
      })
    );
    const bannerMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7c121b,
        roughness: 0.84,
        metalness: 0.08,
        side: THREE.DoubleSide,
      })
    );
    const hearthEmberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff4512,
        emissive: 0xff5a1f,
        emissiveIntensity: 2.3,
        roughness: 0.35,
      })
    );
    const flameMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff8a2b,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const stainedGlassMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe11d2a,
        transparent: true,
        opacity: 0.84,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    // --- 1. Reflective Dark Basalt Floor ---
    const hallFloorGeo = trackGeo(new THREE.PlaneGeometry(36, 36));
    hallFloorGeo.rotateX(-Math.PI / 2);
    const hallFloor = new THREE.Mesh(hallFloorGeo, basaltFloorMat);
    hallFloor.position.y = -0.02;
    hallFloor.receiveShadow = true;
    scene.add(hallFloor);

    // Glowing Crimson Arcane Rune Circle directly beneath Hero
    const runeCircleGeo = trackGeo(new THREE.PlaneGeometry(2.65, 2.65));
    runeCircleGeo.rotateX(-Math.PI / 2);
    const runeCircleMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: texturePack.arcaneRuneCircleTexture,
        color: 0xff2b14,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const runeCircleMesh = new THREE.Mesh(runeCircleGeo, runeCircleMat);
    runeCircleMesh.position.set(0, 0.008, 0.28);
    scene.add(runeCircleMesh);

    const innerRingGeo = trackGeo(new THREE.TorusGeometry(0.92, 0.018, 8, 48));
    innerRingGeo.rotateX(Math.PI / 2);
    const innerRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff5722,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.set(0, 0.012, 0.28);
    scene.add(innerRing);

    const outerGlowGeo = trackGeo(new THREE.CircleGeometry(1.55, 36));
    outerGlowGeo.rotateX(-Math.PI / 2);
    const outerGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xdc2626,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerGlow = new THREE.Mesh(outerGlowGeo, outerGlowMat);
    outerGlow.position.set(0, 0.004, 0.28);
    scene.add(outerGlow);

    // Subtle stone dais rim flush beneath actors
    const daisGeo = trackGeo(new THREE.CylinderGeometry(1.42, 1.56, 0.04, 16));
    const daisMesh = new THREE.Mesh(daisGeo, carvedStoneMat);
    daisMesh.position.set(0, -0.02, 0.28);
    daisMesh.receiveShadow = true;
    scene.add(daisMesh);

    // --- 2. Right-Side 3D Weapon & Armor Arsenal Wall ---
    const arsenalWall = buildArsenalRackWall(
      trackGeo,
      trackMat,
      forgedIronMat,
      darkStoneMat,
      goldMat,
      isSoftwareGl
    );
    arsenalWall.position.set(3.25, -0.02, -3.15);
    arsenalWall.rotation.y = -0.58;
    scene.add(arsenalWall);

    // --- 3. Gothic Colonnade Pillars, Pointed Arches & Medieval Banners ---
    const pillarShaftGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.48, 7.6, 12));
    const pillarBaseGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.65, 1.24));
    const pillarCapGeo = trackGeo(new THREE.BoxGeometry(1.36, 0.55, 1.36));
    const bannerClothGeo = trackGeo(new THREE.PlaneGeometry(0.92, 2.75, 4, 8));
    const bannerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.15, 8));
    bannerPoleGeo.rotateZ(Math.PI / 2);

    const archShape = createGothicArchShape(9.4, 7.4, 0.68);
    const archGeo = trackGeo(
      new THREE.ExtrudeGeometry(archShape, {
        depth: 0.62,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 2,
      })
    );
    archGeo.translate(0, 0, -0.31);

    const banners: Array<{ mesh: THREE.Mesh; phase: number }> = [];
    const bayZCoords = [-2.6, -6.2, -9.8];
    for (let bi = 0; bi < bayZCoords.length; bi++) {
      const bz = bayZCoords[bi];
      const arch = new THREE.Mesh(archGeo, darkStoneMat);
      arch.position.set(0, -0.02, bz);
      arch.receiveShadow = true;
      scene.add(arch);

      for (const side of [-1, 1]) {
        const px = side * 4.65;
        const pGroup = new THREE.Group();
        pGroup.position.set(px, -0.02, bz);

        const base = new THREE.Mesh(pillarBaseGeo, darkStoneMat);
        base.position.y = 0.32;
        base.receiveShadow = true;
        pGroup.add(base);

        const shaft = new THREE.Mesh(pillarShaftGeo, carvedStoneMat);
        shaft.position.y = 3.85;
        shaft.castShadow = !isSoftwareGl;
        shaft.receiveShadow = true;
        pGroup.add(shaft);

        const cap = new THREE.Mesh(pillarCapGeo, darkStoneMat);
        cap.position.y = 7.45;
        pGroup.add(cap);

        if (side === -1 || bi > 0) {
          const pole = new THREE.Mesh(bannerPoleGeo, goldMat);
          pole.position.set(-side * 0.52, 4.75, 0.45);
          pGroup.add(pole);

          const banner = new THREE.Mesh(bannerClothGeo, bannerMat);
          banner.position.set(-side * 0.52, 3.35, 0.46);
          banner.rotation.y = side * -0.18;
          pGroup.add(banner);
          banners.push({ mesh: banner, phase: bi * 1.3 + side * 0.5 });
        }

        scene.add(pGroup);
      }
    }

    // Back Sanctuary Wall + Monumental Crimson Pointed Stained-Glass Arch
    const backWallGeo = trackGeo(new THREE.BoxGeometry(20, 12, 0.8));
    const backWall = new THREE.Mesh(backWallGeo, darkStoneMat);
    backWall.position.set(0, 5.6, -12.8);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const portalFrameGeo = trackGeo(new THREE.TorusGeometry(2.55, 0.24, 10, 28));
    const portalFrame = new THREE.Mesh(portalFrameGeo, forgedIronMat);
    portalFrame.position.set(0, 3.65, -12.3);
    portalFrame.scale.set(0.88, 1.32, 1);
    scene.add(portalFrame);

    const portalGlowGeo = trackGeo(new THREE.CircleGeometry(2.38, 24));
    const portalGlow = new THREE.Mesh(portalGlowGeo, stainedGlassMat);
    portalGlow.position.set(0, 3.65, -12.36);
    portalGlow.scale.set(0.86, 1.3, 1);
    scene.add(portalGlow);

    // Subtle gothic mullions across stained-glass portal
    const mullionGeo = trackGeo(new THREE.BoxGeometry(0.11, 5.9, 0.14));
    for (const mx of [-0.9, 0, 0.9]) {
      const m = new THREE.Mesh(mullionGeo, forgedIronMat);
      m.position.set(mx, 3.65, -12.22);
      scene.add(m);
    }

    // --- 4. Forged Iron Fire Braziers ---
    const brazierBowlGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.24, 0.04),
          new THREE.Vector2(0.36, 0.2),
          new THREE.Vector2(0.4, 0.24),
          new THREE.Vector2(0.32, 0.24),
          new THREE.Vector2(0.0, 0.12),
        ],
        12
      )
    );
    const brazierPedGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.26, 1.05, 8));
    const emberPileGeo = trackGeo(new THREE.SphereGeometry(0.24, 10, 8));
    const flamePlumeGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.16, 0.08),
          new THREE.Vector2(0.13, 0.24),
          new THREE.Vector2(0.07, 0.42),
          new THREE.Vector2(0.015, 0.56),
          new THREE.Vector2(0.0, 0.62),
        ],
        10
      )
    );
    const flameCoreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const brazierFlames: THREE.Group[] = [];
    for (const bx of [-3.15, 2.95]) {
      const bz = bx < 0 ? -0.4 : -1.2;
      const bGroup = new THREE.Group();
      bGroup.position.set(bx, -0.02, bz);

      const ped = new THREE.Mesh(brazierPedGeo, forgedIronMat);
      ped.position.y = 0.52;
      ped.castShadow = !isSoftwareGl;
      bGroup.add(ped);

      const bowl = new THREE.Mesh(brazierBowlGeo, forgedIronMat);
      bowl.position.y = 1.02;
      bGroup.add(bowl);

      const coals = new THREE.Mesh(emberPileGeo, hearthEmberMat);
      coals.scale.set(1.1, 0.45, 1.1);
      coals.position.y = 1.24;
      bGroup.add(coals);

      // Multi-tongue sculpted fire cluster (bright core + twisting outer flame tongues)
      const flameCluster = new THREE.Group();
      flameCluster.position.y = 1.22;
      const coreMesh = new THREE.Mesh(flamePlumeGeo, flameCoreMat);
      coreMesh.scale.set(0.75, 0.85, 0.75);
      flameCluster.add(coreMesh);
      const tongueAngles = [0, 2.09, 4.18];
      for (let t = 0; t < tongueAngles.length; t++) {
        const ang = tongueAngles[t];
        const tongue = new THREE.Mesh(flamePlumeGeo, flameMat);
        tongue.position.set(Math.cos(ang) * 0.08, 0.02, Math.sin(ang) * 0.08);
        tongue.rotation.set(Math.sin(ang) * 0.16, ang, Math.cos(ang) * 0.18);
        tongue.scale.set(0.78, 0.86 + (t % 2) * 0.18, 0.78);
        flameCluster.add(tongue);
      }
      bGroup.add(flameCluster);
      brazierFlames.push(flameCluster);

      scene.add(bGroup);
    }

    // --- 5. Volumetric Rising Embers & Cool Drifting Mist ---
    const emberCount = isSoftwareGl
      ? 24
      : initSettings.performanceMode === 'mobile_eco'
        ? 28
        : initSettings.performanceMode === 'high'
          ? 84
          : 52;
    const emberPositions = new Float32Array(emberCount * 3);
    const emberColors = new Float32Array(emberCount * 3);
    const emberSpeeds = new Float32Array(emberCount);
    const emberPhases = new Float32Array(emberCount);

    const cEmberHot = new THREE.Color(0xff9b26);
    const cEmberCrimson = new THREE.Color(0xff3824);
    for (let i = 0; i < emberCount; i++) {
      emberPositions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 9.0;
      emberPositions[i * 3 + 1] = (((i * 37) % 100) / 100) * 4.5;
      emberPositions[i * 3 + 2] = -8.0 + (((i * 53) % 100) / 100) * 10.5;
      emberSpeeds[i] = 0.3 + (((i * 29) % 100) / 100) * 0.58;
      emberPhases[i] = i * 0.71;
      const col = i % 2 === 0 ? cEmberCrimson : cEmberHot;
      emberColors[i * 3] = col.r;
      emberColors[i * 3 + 1] = col.g;
      emberColors[i * 3 + 2] = col.b;
    }

    const emberGeo = trackGeo(new THREE.BufferGeometry());
    const emberPosAttr = new THREE.BufferAttribute(emberPositions, 3);
    emberGeo.setAttribute('position', emberPosAttr);
    emberGeo.setAttribute('color', new THREE.BufferAttribute(emberColors, 3));
    const emberMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.085,
        map: texturePack.glowSpriteTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    scene.add(emberPoints);

    // Cool steel-blue mist sprites drifting near the floor
    const smokeCount = isSoftwareGl || initSettings.performanceMode === 'mobile_eco' ? 6 : 16;
    const smokePositions = new Float32Array(smokeCount * 3);
    const smokeSpeeds = new Float32Array(smokeCount);
    for (let i = 0; i < smokeCount; i++) {
      smokePositions[i * 3] = (((i * 61) % 100) / 100 - 0.5) * 8.4;
      smokePositions[i * 3 + 1] = 0.14 + (((i * 41) % 100) / 100) * 1.8;
      smokePositions[i * 3 + 2] = -6.8 + (((i * 89) % 100) / 100) * 8.8;
      smokeSpeeds[i] = 0.1 + (((i * 19) % 100) / 100) * 0.14;
    }
    const smokeGeo = trackGeo(new THREE.BufferGeometry());
    const smokePosAttr = new THREE.BufferAttribute(smokePositions, 3);
    smokeGeo.setAttribute('position', smokePosAttr);
    const smokeMat = trackMat(
      new THREE.PointsMaterial({
        size: 2.25,
        color: 0x2a3b58,
        map: texturePack.glowSpriteTexture,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const smokePoints = new THREE.Points(smokeGeo, smokeMat);
    scene.add(smokePoints);

    // --- 6. Central 3-Character Turntable (Hero Center + Dragon/Egg Left-Rear + Shadow Wolf Right) ---
    const actorTurntable = new THREE.Group();
    scene.add(actorTurntable);

    const wolfHandle = createShadowWolfGuardian3D(
      !isSoftwareGl && initSettings.shadowsEnabled && initSettings.performanceMode !== 'mobile_eco'
    );
    wolfHandle.group.position.set(1.26, 0.0, -0.32);
    wolfHandle.group.rotation.y = -0.36;
    wolfHandle.group.scale.setScalar(1.06);
    actorTurntable.add(wolfHandle.group);

    const runtime: HallRuntime = {
      renderer,
      scene,
      camera,
      keyLight,
      coolFillLight,
      rimLight,
      runeGlowLight,
      brazierLightL,
      brazierLightR,
      portalLight,
      actorTurntable,
      modelFactory,
      isSoftwareGl,
      isMobile,
      activeHeroRig: null,
      activeDragonRig: null,
      activeDragonAnchor: null,
      companionProxy: null,
      wolfHandle,
      eggGroup: null,
      eggMesh: null,
      eggTextures: null,
      scaler,
      applyQualityConfig: (nextSettings) => {
        const qState = scaler.getState(false);
        applyRendererQuality(nextSettings, qState.scaleMultiplier, qState.allowDynamicShadows);
        emberPoints.visible = true;
        smokePoints.visible = nextSettings.performanceMode !== 'mobile_eco';
      },
      syncSize,
    };
    runtimeRef.current = runtime;

    const playerProxy = createHallPlayerProxy();
    let contextLost = false;
    let isInViewport = true;
    let isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let frameId = 0;
    let disposed = false;
    let prevNow = performance.now();
    let elapsedSec = 0;

    const afterDraw = (cb: () => void) => {
      const gl2 = renderer?.getContext() as WebGL2RenderingContext | null;
      if (gl2 && typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const status = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.SIGNALED;
          if (status === gl2.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
      syncSize();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => syncSize()) : null;
    resizeObserver?.observe(viewport);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some((entry) => entry.isIntersecting);
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(viewport);

    const handleVisibilityChange = () => {
      isTabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;

      if (!contextLost && isInViewport && isTabVisible) {
        elapsedSec += rawDt;

        const qUpdate = scaler.recordFrame(rawDt, false);
        if (qUpdate.changed) {
          applyRendererQuality(
            settingsRef.current,
            qUpdate.scaleMultiplier,
            qUpdate.allowDynamicShadows
          );
        }

        const st = stageStateRef.current;

        if (st.actionTimer > 0) {
          st.actionTimer = Math.max(0, st.actionTimer - rawDt);
          if (st.actionTimer === 0 && st.action !== 'idle') {
            st.action = 'idle';
            runtime.activeHeroRig?.setShowcaseAction?.('idle');
          }
        } else {
          st.idlePulseTimer -= rawDt;
          if (st.idlePulseTimer <= 0) {
            st.idlePulseTimer = 4.4 + (st.idlePulseIndex % 3) * 1.1;
            st.idlePulseIndex = (st.idlePulseIndex + 1) % IDLE_CYCLE_ACTIONS.length;
            const nextAction = IDLE_CYCLE_ACTIONS[st.idlePulseIndex];
            st.action = nextAction;
            st.actionTimer = nextAction === 'idle' ? 0 : 1.7;
            runtime.activeHeroRig?.setShowcaseAction?.(nextAction);
          }
        }

        if (!st.isDragging && Math.abs(st.angularVelocity) > 0.002) {
          st.targetYaw += st.angularVelocity * rawDt;
          st.angularVelocity *= Math.pow(0.08, rawDt);
        } else if (!st.isDragging) {
          st.angularVelocity = 0;
        }

        const yawDiff = normalizeAngleDiff(st.targetYaw, st.yaw);
        st.yaw += yawDiff * Math.min(1, rawDt * 10);
        actorTurntable.rotation.y = st.yaw;

        // Update hero rig front-and-center
        playerProxy.facingAngle = Math.PI / 2;
        if (runtime.activeHeroRig) {
          runtime.activeHeroRig.update(playerProxy, elapsedSec, rawDt);
          runtime.activeHeroRig.auraRing.visible = false;
        }

        // Update crouched guardian dragon on left-rear (or ancestral egg altar)
        if (runtime.activeDragonRig && runtime.companionProxy && runtime.activeDragonAnchor) {
          runtime.companionProxy.facingAngle = Math.PI / 2 + 0.34 + Math.sin(elapsedSec * 0.48) * 0.1;
          runtime.activeDragonRig.update(runtime.companionProxy, elapsedSec, rawDt);
        } else if (runtime.eggMesh) {
          runtime.eggMesh.rotation.y = Math.sin(elapsedSec * 0.6) * 0.14;
          runtime.eggMesh.rotation.z = Math.sin(elapsedSec * 2.4) * 0.025;
        }

        // Update Shadow Wolf Guardian on right
        runtime.wolfHandle?.update(elapsedSec);

        // Animate glowing rune circle + bimodal lighting pulse
        const flickerA = Math.sin(elapsedSec * 6.8) * 0.28 + Math.sin(elapsedSec * 14.3) * 0.14;
        const flickerB = Math.cos(elapsedSec * 6.2) * 0.26 + Math.sin(elapsedSec * 12.1) * 0.12;
        brazierLightL.intensity = 3.1 + flickerA;
        brazierLightR.intensity = 3.1 + flickerB;
        portalLight.intensity = 6.2 + Math.sin(elapsedSec * 1.9) * 0.7;
        runeGlowLight.intensity = 4.0 + Math.sin(elapsedSec * 2.6) * 0.65;
        runeCircleMesh.rotation.y = elapsedSec * 0.2;
        runeCircleMat.opacity = 0.72 + Math.sin(elapsedSec * 2.6) * 0.14;
        innerRingMat.opacity = 0.8 + Math.sin(elapsedSec * 3.1) * 0.15;

        for (let i = 0; i < brazierFlames.length; i++) {
          const fl = brazierFlames[i];
          const fWave = 1 + Math.sin(elapsedSec * (9 + i * 2.1)) * 0.14;
          fl.scale.set(0.96, fWave, 0.96);
          fl.rotation.y = elapsedSec * 1.6 + i * 1.2;
          fl.rotation.z = Math.sin(elapsedSec * 5.2 + i) * 0.08;
        }

        for (let i = 0; i < banners.length; i++) {
          const b = banners[i];
          b.mesh.rotation.x = 0.03 + Math.sin(elapsedSec * 1.6 + b.phase) * 0.035;
        }

        const eArr = emberPosAttr.array as Float32Array;
        for (let i = 0; i < emberCount; i++) {
          const idx = i * 3;
          eArr[idx + 1] += emberSpeeds[i] * rawDt;
          eArr[idx] += Math.sin(elapsedSec * 1.4 + emberPhases[i]) * 0.14 * rawDt;
          if (eArr[idx + 1] > 4.7) eArr[idx + 1] = 0.05;
        }
        emberPosAttr.needsUpdate = true;

        if (smokePoints.visible) {
          const sArr = smokePosAttr.array as Float32Array;
          for (let i = 0; i < smokeCount; i++) {
            const idx = i * 3;
            sArr[idx + 1] += smokeSpeeds[i] * rawDt;
            if (sArr[idx + 1] > 2.4) sArr[idx + 1] = 0.12;
          }
          smokePosAttr.needsUpdate = true;
        }

        try {
          renderer!.render(scene, camera);
        } catch {
          disposed = true;
          setWebglFailed(true);
          return;
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 0);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      runtimeRef.current = null;
      runtime.activeHeroRig?.dispose();
      runtime.activeDragonRig?.dispose();
      runtime.wolfHandle?.dispose();
      if (runtime.eggTextures) {
        runtime.eggTextures.colorMap.dispose();
        runtime.eggTextures.emissiveMap.dispose();
      }
      modelFactory.dispose();
      texturePack.dispose();
      hallGeos.forEach((g) => g.dispose());
      hallMats.forEach((m) => m.dispose());
      hemiLight.dispose();
      keyLight.shadow.map?.dispose();
      keyLight.dispose();
      coolFillLight.dispose();
      rimLight.dispose();
      goldRimLight.dispose();
      runeGlowLight.dispose();
      brazierLightL.dispose();
      brazierLightR.dispose();
      portalLight.dispose();
      envTarget?.dispose();
      pmremGenerator?.dispose();
      renderer?.renderLists?.dispose?.();
      renderer?.dispose();
      if (renderer && !contextLost) {
        try {
          renderer.forceContextLoss();
        } catch {
          // ignore
        }
      }
      mount.replaceChildren();
    };
  }, []);

  // Re-apply graphics preset changes immediately without tearing down WebGL context
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.applyQualityConfig(settings);
    rt.syncSize();
  }, [effectiveQualityKey, settings]);

  // Swap hero + left-rear crouched dragon (or ancestral egg altar before hatching)
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    if (rt.activeHeroRig) {
      rt.actorTurntable.remove(rt.activeHeroRig.root);
      rt.activeHeroRig.dispose();
      rt.activeHeroRig = null;
    }
    if (rt.activeDragonAnchor) {
      rt.actorTurntable.remove(rt.activeDragonAnchor);
      rt.activeDragonAnchor = null;
    }
    if (rt.activeDragonRig) {
      rt.activeDragonRig.dispose();
      rt.activeDragonRig = null;
    }
    if (rt.eggGroup) {
      rt.actorTurntable.remove(rt.eggGroup);
      rt.eggGroup.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else (m.material as THREE.Material | undefined)?.dispose?.();
      });
      rt.eggGroup = null;
      rt.eggMesh = null;
    }
    if (rt.eggTextures) {
      rt.eggTextures.colorMap.dispose();
      rt.eggTextures.emissiveMap.dispose();
      rt.eggTextures = null;
    }
    rt.companionProxy = null;

    try {
      void rt.modelFactory.preloadSceneGlbModels(heroId);
      const heroRig = rt.modelFactory.createHeroRig(heroId, equippedLoadoutRef.current);
      // Front-and-center commanding hero stance right over the glowing crimson rune circle
      heroRig.root.position.set(0, 0.0, 0.28);
      heroRig.root.scale.setScalar(1.15);
      heroRig.auraRing.visible = false;
      rt.actorTurntable.add(heroRig.root);
      rt.activeHeroRig = heroRig;

      if (activeDragonId) {
        const stageInfo = getDragonEvolutionStage(activeDragonLevel);
        const dragonRig = rt.modelFactory.createCompanionDragonRig(
          activeDragonId,
          stageInfo.stage
        );
        const anchor = new THREE.Group();
        const stageMult =
          stageInfo.stage === 'filhote'
            ? 0.62
            : stageInfo.stage === 'jovem'
              ? 0.72
              : stageInfo.stage === 'adulto'
                ? 0.84
                : stageInfo.stage === 'ancestral'
                  ? 0.92
                  : 0.98;
        // Left-rear grounded imposing dragon silhouette framing the hero
        anchor.position.set(-1.58, 0.0, -1.28);
        anchor.rotation.y = 0.42;
        anchor.scale.setScalar(stageMult);
        dragonRig.root.position.set(0, 0, 0);
        dragonRig.setShowcaseAction?.('idle');

        const companionProxy = createHallCompanionProxy(activeDragonId, activeDragonLevel);
        dragonRig.update(companionProxy, 0.016, 0.016);
        anchor.add(dragonRig.root);
        rt.actorTurntable.add(anchor);
        rt.activeDragonRig = dragonRig;
        rt.activeDragonAnchor = anchor;
        rt.companionProxy = companionProxy;
      } else if (previewEggId) {
        const eggDef = DRAGON_EGG_MAP[previewEggId] ?? DRAGON_EGG_MAP.ignar;
        const tex = createEggScaleTextures(eggDef.primaryColor, eggDef.glowColor);
        rt.eggTextures = tex;

        const altarGroup = new THREE.Group();
        altarGroup.position.set(-1.42, 0, -0.96);

        const pedGeo = new THREE.CylinderGeometry(0.34, 0.46, 0.56, 8);
        const pedMat = new THREE.MeshStandardMaterial({
          color: 0x1e202c,
          roughness: 0.7,
          metalness: 0.3,
        });
        const ped = new THREE.Mesh(pedGeo, pedMat);
        ped.position.y = 0.28;
        ped.castShadow = !rt.isSoftwareGl;
        ped.receiveShadow = true;
        altarGroup.add(ped);

        const eggGeo = createEggLatheGeo();
        const eggMat = new THREE.MeshStandardMaterial({
          map: tex.colorMap,
          emissiveMap: tex.emissiveMap,
          emissive: new THREE.Color(eggDef.glowColor),
          emissiveIntensity: 1.45,
          roughness: 0.32,
          metalness: 0.28,
        });
        const eggMesh = new THREE.Mesh(eggGeo, eggMat);
        eggMesh.position.y = 0.56;
        eggMesh.castShadow = !rt.isSoftwareGl;
        altarGroup.add(eggMesh);

        rt.actorTurntable.add(altarGroup);
        rt.eggGroup = altarGroup;
        rt.eggMesh = eggMesh;
      }

      const swapProxy = createHallPlayerProxy();
      heroRig.update(swapProxy, 0.016, 0.016);
      heroRig.auraRing.visible = false;

      if (!rt.isSoftwareGl) {
        try {
          rt.renderer.compile(rt.scene, rt.camera);
        } catch {
          // ignore compile warning
        }
      }
      try {
        rt.renderer.render(rt.scene, rt.camera);
      } catch {
        // ignore if context temporarily unavailable
      }
    } catch {
      setWebglFailed(true);
    }
  }, [heroId, activeDragonId, activeDragonLevel, previewEggId]);

  useEffect(() => {
    equippedLoadoutRef.current = equippedLoadout ?? null;
    runtimeRef.current?.activeHeroRig?.applyLoadout?.(equippedLoadout ?? null);
  }, [equippedLoadout]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointersRef.current.size === 1) {
      dragPointerIdRef.current = e.pointerId;
      lastDragXRef.current = e.clientX;
      dragMovedPxRef.current = 0;
      stageStateRef.current.isDragging = true;
      stageStateRef.current.angularVelocity = 0;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lastDragXRef.current;
    lastDragXRef.current = e.clientX;
    dragMovedPxRef.current += Math.abs(dx);
    const deltaRad = dx * 0.012;
    stageStateRef.current.targetYaw = clamp(
      stageStateRef.current.targetYaw + deltaRad,
      -Math.PI * 0.85,
      Math.PI * 0.85
    );
    stageStateRef.current.angularVelocity = clamp(deltaRad * 26, -6, 6);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (dragPointerIdRef.current === e.pointerId) {
      dragPointerIdRef.current = null;
      stageStateRef.current.isDragging = false;
      if (dragMovedPxRef.current < 8 && runtimeRef.current) {
        stageStateRef.current.action = 'attack';
        stageStateRef.current.actionTimer = 1.4;
        runtimeRef.current.activeHeroRig?.setShowcaseAction?.('attack');
        runtimeRef.current.activeDragonRig?.triggerInteract?.();
        runtimeRef.current.activeDragonRig?.triggerFireBreath?.(1.3);
        runtimeRef.current.wolfHandle?.triggerAlert();
      }
    }
  };

  const activeDragonDef = useMemo(
    () => (activeDragonId ? DRAGON_EGG_MAP[activeDragonId] ?? null : null),
    [activeDragonId]
  );

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`fixed inset-0 z-0 overflow-hidden bg-[#0b0c14] cursor-grab active:cursor-grabbing select-none ${className}`}
      style={{ touchAction: 'none' }}
      role="region"
      aria-label={`Grande Salão 3D de Darkoria — ${hero.name}${
        activeDragonDef ? ` e ${activeDragonDef.dragonName}` : ''
      } com Lobo Guardião das Sombras. Arraste para girar ou toque para interagir.`}
    >
      {!webglFailed ? (
        <div
          ref={canvasMountRef}
          className="pointer-events-none absolute inset-0 w-full h-full"
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0b0c14]">
          {!fallbackImgFailed ? (
            <img
              src="/assets/aistudio/IMG-20261221-WA0000_1__215691fe.jpg"
              alt={`Catedral de Darkoria — ${hero.name}`}
              referrerPolicy="no-referrer"
              onError={() => setFallbackImgFailed(true)}
              className="w-full h-full object-cover object-center opacity-70"
            />
          ) : (
            <HeroAvatar heroId={heroId} size="lg" />
          )}
        </div>
      )}

      {/* Subtle cool/dark top & bottom framing vignette keeping the entire 3D stage luminous */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,10,18,0.7) 0%, rgba(8,10,18,0.06) 16%, rgba(8,10,18,0.03) 76%, rgba(8,8,14,0.84) 100%)',
        }}
        aria-hidden="true"
      />
    </div>
  );
};
