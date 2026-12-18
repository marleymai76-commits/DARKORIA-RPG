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
    wingPhase: 0.35,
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
    yaw: 0.08,
    targetYaw: 0.08,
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
    rimLight: THREE.DirectionalLight;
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

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x0c0508, 1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0508);
    scene.fog = new THREE.FogExp2(0x16080b, 0.044);

    // IBL reflections so steel, gold, and rune trim gleam naturally
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.045);
    roomEnv.dispose();
    scene.environment = envTarget.texture;

    const initialW = Math.max(240, viewport.clientWidth || 360);
    const initialH = Math.max(320, viewport.clientHeight || 640);
    const camera = new THREE.PerspectiveCamera(40, initialW / initialH, 0.15, 70);

    const syncCameraFraming = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      const isNarrowPortrait = aspect < 0.78;
      // Pull camera back on narrow phones so head-to-toe hero + companion dragon fit cleanly between top/bottom HUD
      const z = isNarrowPortrait ? 6.95 : aspect < 1.1 ? 5.95 : 5.35;
      const y = isNarrowPortrait ? 1.52 : 1.46;
      const lookY = isNarrowPortrait ? 0.92 : 1.02;
      camera.fov = isNarrowPortrait ? 43 : 38;
      camera.aspect = aspect;
      camera.position.set(0.08, y, z);
      camera.lookAt(0.18, lookY, 0);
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

    // --- Cinematic Crimson & Amber Medieval Fortress Lighting ---
    const hemiLight = new THREE.HemisphereLight(0xfde6c4, 0x1a080c, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffdfb8, 2.25);
    keyLight.position.set(2.8, 5.8, 4.2);
    keyLight.castShadow = !isSoftwareGl && initSettings.shadowsEnabled && initSettings.performanceMode !== 'mobile_eco';
    const shadowRes =
      initSettings.performanceMode === 'high' ? (isMobile ? 1024 : 2048) : 1024;
    keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x7c8aa6, 0.85);
    fillLight.position.set(-3.8, 2.6, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xdc2626, 2.6);
    rimLight.position.set(-1.6, 3.8, -5.5);
    scene.add(rimLight);

    const goldRimLight = new THREE.DirectionalLight(0xf59e0b, 1.9);
    goldRimLight.position.set(2.8, 3.1, -4.6);
    scene.add(goldRimLight);

    const brazierLightL = new THREE.PointLight(0xff5b1a, 3.4, 11, 1.5);
    brazierLightL.position.set(-2.35, 1.45, 0.55);
    scene.add(brazierLightL);

    const brazierLightR = new THREE.PointLight(0xff6b24, 3.4, 11, 1.5);
    brazierLightR.position.set(2.45, 1.45, 0.45);
    scene.add(brazierLightR);

    const portalLight = new THREE.PointLight(0xef4444, 4.8, 18, 1.35);
    portalLight.position.set(0, 3.6, -8.8);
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
      isMobile || isSoftwareGl || initSettings.performanceMode === 'mobile_eco'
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

    const basaltFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x261c22,
        map: texturePack.stoneColor,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.055,
        roughness: 0.72,
        metalness: 0.16,
      })
    );
    const darkStoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a1319,
        map: texturePack.stoneColor,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.07,
        roughness: 0.84,
        metalness: 0.14,
      })
    );
    const carvedStoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2f252c,
        map: texturePack.stoneColor,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.05,
        roughness: 0.76,
        metalness: 0.2,
      })
    );
    const goldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd99b26,
        roughness: 0.28,
        metalness: 0.92,
        anisotropy: 0.72,
        emissive: 0x291503,
        emissiveIntensity: 0.22,
      })
    );
    const forgedIronMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c1922,
        roughness: 0.42,
        metalness: 0.82,
      })
    );
    const crimsonCarpetMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c1118,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.015,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    const bannerMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7a121b,
        roughness: 0.85,
        metalness: 0.08,
        side: THREE.DoubleSide,
      })
    );
    const hearthEmberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff4512,
        emissive: 0xff5a1f,
        emissiveIntensity: 2.2,
        roughness: 0.35,
      })
    );
    const flameMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff8a2b,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const stainedGlassMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xdc381f,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    // --- 1. Monumental Gothic Hall Floor & Ceremonial Carpet ---
    const hallFloorGeo = trackGeo(new THREE.PlaneGeometry(34, 34));
    hallFloorGeo.rotateX(-Math.PI / 2);
    const hallFloor = new THREE.Mesh(hallFloorGeo, basaltFloorMat);
    hallFloor.position.y = -0.22;
    hallFloor.receiveShadow = true;
    scene.add(hallFloor);

    const carpetGeo = trackGeo(new THREE.BoxGeometry(2.35, 0.024, 16));
    const carpet = new THREE.Mesh(carpetGeo, crimsonCarpetMat);
    carpet.position.set(0, -0.205, -3.4);
    carpet.receiveShadow = true;
    scene.add(carpet);

    const carpetTrimGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.028, 16));
    for (const sx of [-1.2, 1.2]) {
      const trim = new THREE.Mesh(carpetTrimGeo, goldMat);
      trim.position.set(sx, -0.202, -3.4);
      scene.add(trim);
    }

    // --- 2. Sculpted Hero & Companion Runic Stone Dais ---
    const daisGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.22),
          new THREE.Vector2(2.38, -0.22),
          new THREE.Vector2(2.26, -0.11),
          new THREE.Vector2(2.08, -0.05),
          new THREE.Vector2(1.98, 0.0),
          new THREE.Vector2(0.0, 0.0),
        ],
        8 // Octagonal monumental stone plinth
      )
    );
    const daisMesh = new THREE.Mesh(daisGeo, carvedStoneMat);
    daisMesh.receiveShadow = true;
    daisMesh.castShadow = !isSoftwareGl;
    scene.add(daisMesh);

    const daisGoldRingGeo = trackGeo(new THREE.TorusGeometry(1.96, 0.026, 8, 8));
    daisGoldRingGeo.rotateX(Math.PI / 2);
    const daisGoldRing = new THREE.Mesh(daisGoldRingGeo, goldMat);
    daisGoldRing.position.y = 0.004;
    scene.add(daisGoldRing);

    const runeCircleGeo = trackGeo(new THREE.PlaneGeometry(3.2, 3.2));
    runeCircleGeo.rotateX(-Math.PI / 2);
    const runeCircleMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: texturePack.arcaneRuneCircleTexture,
        color: 0xf97316,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const runeCircleMesh = new THREE.Mesh(runeCircleGeo, runeCircleMat);
    runeCircleMesh.position.y = 0.012;
    scene.add(runeCircleMesh);

    // --- 3. Gothic Colonnade Pillars, Pointed Arches & Medieval Banners ---
    const pillarShaftGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.48, 7.6, 12));
    const pillarBaseGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.65, 1.24));
    const pillarCapGeo = trackGeo(new THREE.BoxGeometry(1.36, 0.55, 1.36));
    const bannerClothGeo = trackGeo(new THREE.PlaneGeometry(0.95, 2.75, 4, 8));
    const bannerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.18, 8));
    bannerPoleGeo.rotateZ(Math.PI / 2);

    const archShape = createGothicArchShape(8.6, 7.2, 0.68);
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
    const bayZCoords = [-1.8, -5.6, -9.4];
    for (let bi = 0; bi < bayZCoords.length; bi++) {
      const bz = bayZCoords[bi];
      // Overhead Gothic pointed rib arch spanning left-to-right pillars
      const arch = new THREE.Mesh(archGeo, darkStoneMat);
      arch.position.set(0, -0.22, bz);
      arch.receiveShadow = true;
      scene.add(arch);

      for (const side of [-1, 1]) {
        const px = side * 4.25;
        const pGroup = new THREE.Group();
        pGroup.position.set(px, -0.22, bz);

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

        // Hanging Crimson Medieval Banner facing inwards
        const pole = new THREE.Mesh(bannerPoleGeo, goldMat);
        pole.position.set(-side * 0.52, 4.75, 0.45);
        pGroup.add(pole);

        const banner = new THREE.Mesh(bannerClothGeo, bannerMat);
        banner.position.set(-side * 0.52, 3.35, 0.46);
        banner.rotation.y = side * -0.18;
        pGroup.add(banner);
        banners.push({ mesh: banner, phase: bi * 1.3 + side * 0.5 });

        scene.add(pGroup);
      }
    }

    // Back Wall Sanctuary & Crimson-Amber Stained Rose Window / Throne Arch
    const backWallGeo = trackGeo(new THREE.BoxGeometry(18, 11, 0.8));
    const backWall = new THREE.Mesh(backWallGeo, darkStoneMat);
    backWall.position.set(0, 5.2, -12.4);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const roseFrameGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.22, 10, 28));
    const roseFrame = new THREE.Mesh(roseFrameGeo, forgedIronMat);
    roseFrame.position.set(0, 4.2, -11.9);
    scene.add(roseFrame);

    const roseGlowGeo = trackGeo(new THREE.CircleGeometry(2.2, 24));
    const roseGlow = new THREE.Mesh(roseGlowGeo, stainedGlassMat);
    roseGlow.position.set(0, 4.2, -11.96);
    scene.add(roseGlow);

    // Distant Medieval Throne Silhouette beneath the Crimson Rose Window
    const throneSeatGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.72, 1.1));
    const throneBackGeo = trackGeo(new THREE.BoxGeometry(1.4, 2.3, 0.28));
    const throneGroup = new THREE.Group();
    throneGroup.position.set(0, -0.2, -10.8);
    const tSeat = new THREE.Mesh(throneSeatGeo, darkStoneMat);
    tSeat.position.y = 0.45;
    throneGroup.add(tSeat);
    const tBack = new THREE.Mesh(throneBackGeo, forgedIronMat);
    tBack.position.set(0, 1.6, -0.45);
    throneGroup.add(tBack);
    scene.add(throneGroup);

    // --- 4. Forged Iron Fire Braziers Flanking the Dais ---
    const brazierBowlGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.26, 0.04),
          new THREE.Vector2(0.38, 0.22),
          new THREE.Vector2(0.42, 0.26),
          new THREE.Vector2(0.34, 0.26),
          new THREE.Vector2(0.0, 0.14),
        ],
        12
      )
    );
    const brazierPedGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 1.05, 8));
    const emberPileGeo = trackGeo(new THREE.SphereGeometry(0.26, 10, 8));
    const flameConeGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.68, 8));

    const brazierFlames: THREE.Mesh[] = [];
    for (const bx of [-2.45, 2.55]) {
      const bz = bx < 0 ? 0.35 : 0.22;
      const bGroup = new THREE.Group();
      bGroup.position.set(bx, -0.22, bz);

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

      const flame = new THREE.Mesh(flameConeGeo, flameMat);
      flame.position.y = 1.56;
      bGroup.add(flame);
      brazierFlames.push(flame);

      scene.add(bGroup);
    }

    // --- 5. Volumetric Rising Embers & Warm Smoke Particles ---
    const emberCount = isSoftwareGl
      ? 24
      : initSettings.performanceMode === 'mobile_eco'
        ? 28
        : initSettings.performanceMode === 'high'
          ? 76
          : 48;
    const emberPositions = new Float32Array(emberCount * 3);
    const emberColors = new Float32Array(emberCount * 3);
    const emberSpeeds = new Float32Array(emberCount);
    const emberPhases = new Float32Array(emberCount);

    const cEmberHot = new THREE.Color(0xff9b26);
    const cEmberCrimson = new THREE.Color(0xef4444);
    for (let i = 0; i < emberCount; i++) {
      emberPositions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 8.2;
      emberPositions[i * 3 + 1] = (((i * 37) % 100) / 100) * 4.4;
      emberPositions[i * 3 + 2] = -7.5 + (((i * 53) % 100) / 100) * 10.0;
      emberSpeeds[i] = 0.28 + (((i * 29) % 100) / 100) * 0.55;
      emberPhases[i] = i * 0.71;
      const col = i % 3 === 0 ? cEmberCrimson : cEmberHot;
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
        size: 0.09,
        map: texturePack.glowSpriteTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.76,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    scene.add(emberPoints);

    // Subtle rising smoke sprites near the hall floor/braziers
    const smokeCount = isSoftwareGl || initSettings.performanceMode === 'mobile_eco' ? 6 : 14;
    const smokePositions = new Float32Array(smokeCount * 3);
    const smokeSpeeds = new Float32Array(smokeCount);
    for (let i = 0; i < smokeCount; i++) {
      smokePositions[i * 3] = (((i * 61) % 100) / 100 - 0.5) * 7.5;
      smokePositions[i * 3 + 1] = 0.1 + (((i * 41) % 100) / 100) * 2.2;
      smokePositions[i * 3 + 2] = -6.0 + (((i * 89) % 100) / 100) * 8.0;
      smokeSpeeds[i] = 0.12 + (((i * 19) % 100) / 100) * 0.16;
    }
    const smokeGeo = trackGeo(new THREE.BufferGeometry());
    const smokePosAttr = new THREE.BufferAttribute(smokePositions, 3);
    smokeGeo.setAttribute('position', smokePosAttr);
    const smokeMat = trackMat(
      new THREE.PointsMaterial({
        size: 1.9,
        color: 0x3b181c,
        map: texturePack.glowSpriteTexture,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const smokePoints = new THREE.Points(smokeGeo, smokeMat);
    scene.add(smokePoints);

    // --- 6. Central Turntable Group (Hero + Companion Dragon / Ancestral Egg Altar) ---
    const actorTurntable = new THREE.Group();
    scene.add(actorTurntable);

    const runtime: HallRuntime = {
      renderer,
      scene,
      camera,
      keyLight,
      rimLight,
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
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncSize())
        : null;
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

        // Android adaptive frame-time protection
        const qUpdate = scaler.recordFrame(rawDt, false);
        if (qUpdate.changed) {
          applyRendererQuality(
            settingsRef.current,
            qUpdate.scaleMultiplier,
            qUpdate.allowDynamicShadows
          );
        }

        const st = stageStateRef.current;

        // Subtle living hero idle variation (weight shift + periodic battle-ready poise)
        if (st.actionTimer > 0) {
          st.actionTimer = Math.max(0, st.actionTimer - rawDt);
          if (st.actionTimer === 0 && st.action !== 'idle') {
            st.action = 'idle';
            runtime.activeHeroRig?.setShowcaseAction?.('idle');
          }
        } else {
          st.idlePulseTimer -= rawDt;
          if (st.idlePulseTimer <= 0) {
            st.idlePulseTimer = 4.2 + (st.idlePulseIndex % 3) * 1.1;
            st.idlePulseIndex = (st.idlePulseIndex + 1) % IDLE_CYCLE_ACTIONS.length;
            const nextAction = IDLE_CYCLE_ACTIONS[st.idlePulseIndex];
            st.action = nextAction;
            st.actionTimer = nextAction === 'idle' ? 0 : 1.75;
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

        // Update hero full-body rig (breathing, stance, armor & weapon sync)
        playerProxy.facingAngle = Math.PI / 2;
        if (runtime.activeHeroRig) {
          runtime.activeHeroRig.update(playerProxy, elapsedSec, rawDt);
          runtime.activeHeroRig.auraRing.visible = false;
        }

        // Update companion dragon standing grounded beside hero (natural head/wing breathing + subtle look)
        if (runtime.activeDragonRig && runtime.companionProxy && runtime.activeDragonAnchor) {
          runtime.companionProxy.facingAngle = Math.PI / 2 + Math.sin(elapsedSec * 0.55) * 0.16;
          runtime.activeDragonRig.update(runtime.companionProxy, elapsedSec, rawDt);
        } else if (runtime.eggMesh) {
          runtime.eggMesh.rotation.y = Math.sin(elapsedSec * 0.6) * 0.14;
          runtime.eggMesh.rotation.z = Math.sin(elapsedSec * 2.4) * 0.025;
        }

        // Living Hall Lighting (torch flicker + crimson portal pulse + banner cloth sway)
        const flickerA = Math.sin(elapsedSec * 6.8) * 0.28 + Math.sin(elapsedSec * 14.3) * 0.14;
        const flickerB = Math.cos(elapsedSec * 6.2) * 0.26 + Math.sin(elapsedSec * 12.1) * 0.12;
        brazierLightL.intensity = 3.3 + flickerA;
        brazierLightR.intensity = 3.3 + flickerB;
        portalLight.intensity = 4.6 + Math.sin(elapsedSec * 1.9) * 0.55;
        runeCircleMesh.rotation.y = elapsedSec * 0.22;
        runeCircleMat.opacity = 0.34 + Math.sin(elapsedSec * 2.4) * 0.08;

        for (let i = 0; i < brazierFlames.length; i++) {
          const fl = brazierFlames[i];
          const fWave = 1 + Math.sin(elapsedSec * (9 + i * 2.1)) * 0.14;
          fl.scale.set(0.95, fWave, 0.95);
          fl.rotation.z = Math.sin(elapsedSec * 5.2 + i) * 0.08;
        }

        for (let i = 0; i < banners.length; i++) {
          const b = banners[i];
          b.mesh.rotation.x = 0.03 + Math.sin(elapsedSec * 1.6 + b.phase) * 0.035;
        }

        // Embers & smoke drift
        const eArr = emberPosAttr.array as Float32Array;
        for (let i = 0; i < emberCount; i++) {
          const idx = i * 3;
          eArr[idx + 1] += emberSpeeds[i] * rawDt;
          eArr[idx] += Math.sin(elapsedSec * 1.4 + emberPhases[i]) * 0.12 * rawDt;
          if (eArr[idx + 1] > 4.6) {
            eArr[idx + 1] = 0.05;
          }
        }
        emberPosAttr.needsUpdate = true;

        if (smokePoints.visible) {
          const sArr = smokePosAttr.array as Float32Array;
          for (let i = 0; i < smokeCount; i++) {
            const idx = i * 3;
            sArr[idx + 1] += smokeSpeeds[i] * rawDt;
            if (sArr[idx + 1] > 2.8) sArr[idx + 1] = 0.1;
          }
          smokePosAttr.needsUpdate = true;
        }

        renderer!.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      tick();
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
      fillLight.dispose();
      rimLight.dispose();
      goldRimLight.dispose();
      brazierLightL.dispose();
      brazierLightR.dispose();
      portalLight.dispose();
      envTarget.dispose();
      pmremGenerator.dispose();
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

  // Swap hero + companion dragon (or ancestral egg altar if no dragon is hatched yet)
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

    void rt.modelFactory.preloadSceneGlbModels(heroId);
    const heroRig = rt.modelFactory.createHeroRig(heroId, equippedLoadoutRef.current);
    // Position hero cleanly left-of-center so hero + companion dragon form an asymmetric duo silhouette
    heroRig.root.position.set(activeDragonId || previewEggId ? -0.34 : 0, 0, 0.12);
    heroRig.root.scale.setScalar(1.08);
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
      // Grounded beside hero on the stone hall dais (never floating mid-air)
      const stageMult =
        stageInfo.stage === 'filhote'
          ? 0.56
          : stageInfo.stage === 'jovem'
            ? 0.64
            : stageInfo.stage === 'adulto'
              ? 0.72
              : stageInfo.stage === 'ancestral'
                ? 0.78
                : 0.84;
      anchor.position.set(0.95, 0.02, -0.26);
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
      altarGroup.position.set(1.02, 0, -0.22);

      const pedGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.54, 8);
      const pedMat = new THREE.MeshStandardMaterial({
        color: 0x241d26,
        roughness: 0.76,
        metalness: 0.25,
      });
      const ped = new THREE.Mesh(pedGeo, pedMat);
      ped.position.y = 0.27;
      ped.castShadow = !rt.isSoftwareGl;
      ped.receiveShadow = true;
      altarGroup.add(ped);

      const eggGeo = createEggLatheGeo();
      const eggMat = new THREE.MeshStandardMaterial({
        map: tex.colorMap,
        emissiveMap: tex.emissiveMap,
        emissive: new THREE.Color(eggDef.glowColor),
        emissiveIntensity: 1.35,
        roughness: 0.34,
        metalness: 0.24,
      });
      const eggMesh = new THREE.Mesh(eggGeo, eggMat);
      eggMesh.position.y = 0.54;
      eggMesh.castShadow = !rt.isSoftwareGl;
      altarGroup.add(eggMesh);

      rt.actorTurntable.add(altarGroup);
      rt.eggGroup = altarGroup;
      rt.eggMesh = eggMesh;
    }

    if (!rt.isSoftwareGl) {
      try {
        rt.renderer.compile(rt.scene, rt.camera);
      } catch {
        // ignore compile warning
      }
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
      // Quick tap on the 3D stage triggers hero stance + companion reaction
      if (dragMovedPxRef.current < 8 && runtimeRef.current) {
        stageStateRef.current.action = 'attack';
        stageStateRef.current.actionTimer = 1.4;
        runtimeRef.current.activeHeroRig?.setShowcaseAction?.('attack');
        runtimeRef.current.activeDragonRig?.triggerInteract?.();
        runtimeRef.current.activeDragonRig?.triggerFireBreath?.(1.3);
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
      className={`fixed inset-0 z-0 overflow-hidden bg-[#0c0508] cursor-grab active:cursor-grabbing select-none ${className}`}
      style={{ touchAction: 'none' }}
      role="region"
      aria-label={`Grande Salão 3D de Darkoria — ${hero.name}${
        activeDragonDef ? ` e ${activeDragonDef.dragonName}` : ''
      }. Arraste para girar ou toque para interagir.`}
    >
      {!webglFailed ? (
        <div
          ref={canvasMountRef}
          className="pointer-events-none absolute inset-0 w-full h-full"
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0c0508]">
          {!fallbackImgFailed ? (
            <img
              src={hero.portraitUrl}
              alt={`${hero.name} — ${hero.role}`}
              referrerPolicy="no-referrer"
              onError={() => setFallbackImgFailed(true)}
              className="w-full h-full object-cover object-center opacity-45"
            />
          ) : (
            <HeroAvatar heroId={heroId} size="lg" />
          )}
        </div>
      )}

      {/* Subtle top/bottom vignette scrims to keep HUD legible without blocking the central 3D hall */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,4,8,0.72) 0%, rgba(8,4,8,0.08) 18%, rgba(8,4,8,0.04) 76%, rgba(8,4,8,0.82) 100%)',
        }}
        aria-hidden="true"
      />
    </div>
  );
};
