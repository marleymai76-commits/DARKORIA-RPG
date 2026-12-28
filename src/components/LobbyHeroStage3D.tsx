import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { DRAGON_EGG_MAP, getDragonEvolutionStage } from '../data/dragons';
import { HERO_MAP } from '../data/heroes';
import type { CompanionDragonEntity, PlayerEntity } from '../game/engine';
import { glbAssetManager } from '../game/three/glbAssetManager';
import type { HeroShowcaseAction } from '../game/three/kaelAAA';
import { createProceduralTexturePack } from '../game/three/materials';
import {
  CompanionDragonRig3D,
  HeroRig3D,
  ModelFactory3D,
} from '../game/three/models3d';
import type { HeroVisualLoadout } from '../game/three/realisticAnatomy3d';
import { isSoftwareWebGL } from '../game/three/webglCapability';
import { applySkinTintToModel, type SkinTintColors } from '../game/three/skinTint3d';
import { DragonId, HeroId } from '../types/game';
import { HeroAvatar } from './HeroAvatar';

interface LobbyHeroStage3DProps {
  heroId: HeroId;
  accentColor: string;
  activeDragonId?: DragonId | null;
  activeDragonLevel?: number;
  equippedLoadout?: HeroVisualLoadout | null;
  /** Skin equipada do herói: só cor/brilho sobre o modelo (pedido do dono: palco 3D no lobby). */
  heroSkinTint?: SkinTintColors | null;
  /** Skin equipada do dragão em par, quando houver. */
  dragonSkinTint?: SkinTintColors | null;
  showActionControls?: boolean;
  className?: string;
}

const CORE_ACTIONS: { id: HeroShowcaseAction; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'attack', label: 'Ataque' },
  { id: 'defend', label: 'Defesa' },
  { id: 'move', label: 'Mover' },
  { id: 'victory', label: 'Vitória' },
  { id: 'damage', label: 'Dano' },
];

const HERO_SIGNATURE_ACTION: Partial<
  Record<HeroId, { id: HeroShowcaseAction; label: string }>
> = {
  lunara: { id: 'skill', label: 'Chuva' },
  morvan: { id: 'spell_nova', label: 'Explosão' },
  ryker: { id: 'shadow_step', label: 'Sombra' },
  theron: { id: 'ultimate', label: 'Suprema' },
};

type ViewPresetId = 'front' | 'face' | 'side' | 'back';

const VIEW_PRESETS: { id: ViewPresetId; label: string; yaw: number; zoom?: number }[] = [
  { id: 'front', label: 'Frente', yaw: 0, zoom: 1.0 },
  { id: 'face', label: 'Rosto', yaw: 0, zoom: 2.8 },
  { id: 'side', label: 'Lado', yaw: 0.78, zoom: 1.0 },
  { id: 'back', label: 'Costas', yaw: Math.PI, zoom: 1.0 },
];

interface HeroStage3DPalette {
  runeHex: number;
  rimHex: number;
  keyHex: number;
  fogHex: number;
  emberPrimary: number;
  emberSecondary: number;
  studioBg: string;
}

const HERO_STAGE_PALETTES: Record<HeroId, HeroStage3DPalette> = {
  kael: {
    runeHex: 0x38bdf8,
    rimHex: 0xdc2626,
    keyHex: 0xfff0dc,
    fogHex: 0x0b0816,
    emberPrimary: 0x38bdf8,
    emberSecondary: 0xef4444,
    studioBg:
      'radial-gradient(ellipse at 50% 42%, rgba(56,189,248,0.16) 0%, rgba(185,28,28,0.14) 44%, #070510 82%)',
  },
  lunara: {
    runeHex: 0x38bdf8,
    rimHex: 0x9333ea,
    keyHex: 0xe6f2ff,
    fogHex: 0x09081a,
    emberPrimary: 0x38bdf8,
    emberSecondary: 0xc084fc,
    studioBg:
      'radial-gradient(ellipse at 50% 42%, rgba(56,189,248,0.2) 0%, rgba(126,34,206,0.16) 44%, #070510 82%)',
  },
  morvan: {
    runeHex: 0xa855f7,
    rimHex: 0xe879f9,
    keyHex: 0xf1e8ff,
    fogHex: 0x0c0719,
    emberPrimary: 0xc084fc,
    emberSecondary: 0x7e22ce,
    studioBg:
      'radial-gradient(ellipse at 50% 42%, rgba(168,85,247,0.22) 0%, rgba(88,28,135,0.18) 44%, #070510 82%)',
  },
  ryker: {
    runeHex: 0xf43f5e,
    rimHex: 0xe11d48,
    keyHex: 0xffe8ed,
    fogHex: 0x100610,
    emberPrimary: 0xf43f5e,
    emberSecondary: 0x9333ea,
    studioBg:
      'radial-gradient(ellipse at 50% 42%, rgba(244,63,94,0.2) 0%, rgba(136,19,55,0.18) 44%, #070510 82%)',
  },
  theron: {
    runeHex: 0xfbbf24,
    rimHex: 0xd97706,
    keyHex: 0xfff5dc,
    fogHex: 0x120c14,
    emberPrimary: 0xfde047,
    emberSecondary: 0xf59e0b,
    studioBg:
      'radial-gradient(ellipse at 50% 42%, rgba(251,191,36,0.22) 0%, rgba(180,83,9,0.16) 44%, #070510 82%)',
  },
};

const MIN_ZOOM = 0.78;
const MAX_ZOOM = 3.2;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function createLobbyPlayerProxy(): PlayerEntity {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 22,
    facingAngle: Math.PI / 2,
    hp: 1000,
    maxHp: 1000,
    damage: 120,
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

function createLobbyCompanionProxy(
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
    wingPhase: 0.4,
    attackTimer: 0,
    skillTimer: 0,
    skillMaxCooldown: 8,
    attackAnimTimer: 0,
    skillAnimTimer: 0,
  };
}

export const LobbyHeroStage3D: React.FC<LobbyHeroStage3DProps> = ({
  heroId,
  accentColor,
  activeDragonId = null,
  activeDragonLevel = 1,
  equippedLoadout = null,
  heroSkinTint = null,
  dragonSkinTint = null,
  showActionControls = false,
  className = '',
}) => {
  const hero = HERO_MAP[heroId];
  const palette = HERO_STAGE_PALETTES[heroId] ?? HERO_STAGE_PALETTES.kael;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [activeView, setActiveView] = useState<ViewPresetId | null>('front');
  const [autoSpin, setAutoSpin] = useState(false);
  const [activeAction, setActiveAction] = useState<HeroShowcaseAction>('idle');
  const [webglFailed, setWebglFailed] = useState(false);
  const [fallbackImgFailed, setFallbackImgFailed] = useState(false);

  const heroRigRef = useRef<HeroRig3D | null>(null);
  const dragonRigRef = useRef<CompanionDragonRig3D | null>(null);
  const equippedLoadoutRef = useRef<HeroVisualLoadout | null>(equippedLoadout);
  equippedLoadoutRef.current = equippedLoadout;

  const stageStateRef = useRef({
    yaw: 0,
    targetYaw: 0,
    angularVelocity: 0,
    autoSpin: false,
    zoom: 1,
    targetZoom: 1,
    isDragging: false,
    action: 'idle' as HeroShowcaseAction,
    actionElapsed: 0,
  });

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragPointerIdRef = useRef<number | null>(null);
  const lastDragXRef = useRef<number>(0);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);

  useEffect(() => {
    setFallbackImgFailed(false);
    setActiveAction('idle');
    setActiveView('front');
    stageStateRef.current.action = 'idle';
    stageStateRef.current.actionElapsed = 0;
    stageStateRef.current.targetYaw = 0;
    stageStateRef.current.yaw = 0;
    stageStateRef.current.targetZoom = 1;
    stageStateRef.current.zoom = 1;
    stageStateRef.current.angularVelocity = 0;
  }, [heroId]);

  useEffect(() => {
    stageStateRef.current.autoSpin = autoSpin;
  }, [autoSpin]);

  interface LobbyStageRuntime {
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    fog: THREE.FogExp2;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    counterRimLight: THREE.DirectionalLight;
    runeSideKicker: THREE.PointLight;
    accentPointLight: THREE.PointLight;
    runeDiscMat: THREE.MeshBasicMaterial;
    emberColors: Float32Array;
    emberColorAttr: THREE.BufferAttribute;
    emberCount: number;
    turntableGroup: THREE.Group;
    modelFactory: ModelFactory3D;
    isSoftwareGl: boolean;
    activeHeroRig: HeroRig3D | null;
    activeDragonRig: CompanionDragonRig3D | null;
    activeDragonAnchor: THREE.Group | null;
    companionProxy: CompanionDragonEntity | null;
    renderNow: () => void;
  }

  const stageRuntimeRef = useRef<LobbyStageRuntime | null>(null);
  const initialPaletteRef = useRef<HeroStage3DPalette>(palette);

  useEffect(() => {
    const viewport = viewportRef.current;
    const mount = canvasMountRef.current;
    if (!viewport || !mount) return;

    setWebglFailed(false);

    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const isSoftwareGl = isSoftwareWebGL();
    const maxPixelRatio = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
    const initPal = initialPaletteRef.current;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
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
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    glbAssetManager.configureRenderer(renderer);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(initPal.fogHex, 0.052);
    scene.fog = fog;

    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    try {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
      scene.environment = envTarget.texture;
    } catch {
      // Fallback cleanly to studio directional lights if PMREM shader fails on restricted GPU drivers
    }

    const initialW = Math.max(200, viewport.clientWidth || 320);
    const initialH = Math.max(220, viewport.clientHeight || 280);
    const camera = new THREE.PerspectiveCamera(34, initialW / initialH, 0.1, 45);
    camera.position.set(0, 1.46, 4.68);
    camera.lookAt(0, 0.98, 0);

    const syncSize = () => {
      const w = Math.max(200, viewport.clientWidth || 320);
      const h = Math.max(220, viewport.clientHeight || 280);
      const dpr = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
      renderer!.setPixelRatio(dpr);
      renderer!.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();

    // --- Studio 3-Point + Softbox + Hero Rim + Dynamic Arcane Accent Lighting ---
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x160f29, 0.74);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(initPal.keyHex, 2.05);
    keyLight.position.set(2.4, 4.6, 3.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x94a3b8, 0.9);
    fillLight.position.set(-2.8, 2.1, 2.2);
    scene.add(fillLight);

    const faceFillLight = new THREE.DirectionalLight(0xfff1dc, 0.58);
    faceFillLight.position.set(0.35, 1.55, 3.8);
    scene.add(faceFillLight);

    const rimLight = new THREE.DirectionalLight(initPal.rimHex, 2.3);
    rimLight.position.set(-1.8, 3.1, -3.3);
    scene.add(rimLight);

    const counterRimLight = new THREE.DirectionalLight(initPal.runeHex, 1.8);
    counterRimLight.position.set(2.1, 2.7, -3.1);
    scene.add(counterRimLight);

    const warmSideFill = new THREE.PointLight(0xffe7cc, 0.92, 9.0, 1.6);
    warmSideFill.position.set(-2.3, 2.1, 2.1);
    scene.add(warmSideFill);

    const runeSideKicker = new THREE.PointLight(initPal.runeHex, 1.35, 8.5, 1.6);
    runeSideKicker.position.set(2.4, 1.9, -1.5);
    scene.add(runeSideKicker);

    const accentPointLight = new THREE.PointLight(initPal.runeHex, 2.1, 6.5, 1.5);
    accentPointLight.position.set(0.35, 0.95, 1.45);
    scene.add(accentPointLight);

    // --- Persistent Procedural PBR Textures & Rig Factory ---
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const texQuality = isSoftwareGl || isMobile ? 'mobile_eco' : 'balanced';
    const texturePack = createProceduralTexturePack('cursed_forest', maxAniso, texQuality);
    const modelFactory = new ModelFactory3D(texturePack, !isSoftwareGl, false);

    const stageGeos: THREE.BufferGeometry[] = [];
    const stageMats: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      stageGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      stageMats.push(m);
      return m;
    };

    const carvedStoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a2638,
        map: texturePack.stoneColor,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.048,
        roughness: 0.78,
        metalness: 0.18,
      })
    );
    const darkBasaltMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x13111d,
        bumpMap: texturePack.stoneBump,
        bumpScale: 0.055,
        roughness: 0.86,
        metalness: 0.12,
      })
    );
    const pedestalGoldTrimMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe3af40,
        roughness: 0.24,
        metalness: 0.94,
        anisotropy: 0.76,
        emissive: 0x3b2606,
        emissiveIntensity: 0.22,
      })
    );

    const turntableGroup = new THREE.Group();
    scene.add(turntableGroup);

    const plinthGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.44),
          new THREE.Vector2(1.56, -0.44),
          new THREE.Vector2(1.54, -0.31),
          new THREE.Vector2(1.42, -0.25),
          new THREE.Vector2(1.36, -0.15),
          new THREE.Vector2(1.24, -0.09),
          new THREE.Vector2(1.18, 0.0),
          new THREE.Vector2(0.0, 0.0),
        ],
        36
      )
    );
    const stonePlinth = new THREE.Mesh(plinthGeo, carvedStoneMat);
    stonePlinth.receiveShadow = true;
    stonePlinth.castShadow = !isSoftwareGl;
    turntableGroup.add(stonePlinth);

    const shardGeo = trackGeo(new THREE.DodecahedronGeometry(0.16, 0));
    const shardCount = 10;
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2 + 0.18;
      const rad = 1.24 + (i % 2) * 0.09;
      const shard = new THREE.Mesh(shardGeo, darkBasaltMat);
      shard.position.set(Math.cos(ang) * rad, -0.14 - (i % 3) * 0.03, Math.sin(ang) * rad);
      shard.rotation.set(i * 0.6, ang, i * 0.45);
      shard.scale.set(1.1 + (i % 3) * 0.22, 0.75 + (i % 2) * 0.35, 0.95);
      shard.receiveShadow = true;
      turntableGroup.add(shard);
    }

    const rimTrimGeo = trackGeo(new THREE.TorusGeometry(1.18, 0.022, 10, 48));
    rimTrimGeo.rotateX(Math.PI / 2);
    const rimTrim = new THREE.Mesh(rimTrimGeo, pedestalGoldTrimMat);
    rimTrim.position.y = -0.005;
    turntableGroup.add(rimTrim);

    const runeDiscGeo = trackGeo(new THREE.PlaneGeometry(2.12, 2.12));
    runeDiscGeo.rotateX(-Math.PI / 2);
    const runeDiscMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: texturePack.arcaneRuneCircleTexture,
        color: initPal.runeHex,
        transparent: true,
        alphaTest: 0.02,
        opacity: 0.76,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const runeDisc = new THREE.Mesh(runeDiscGeo, runeDiscMat);
    runeDisc.position.y = 0.009;
    turntableGroup.add(runeDisc);

    const pillarSpecs: Array<[number, number, number, number, number]> = [
      [-3.5, -4.4, 0.42, 4.2, 0.22],
      [-2.1, -5.2, 0.34, 3.1, -0.15],
      [2.3, -5.0, 0.36, 3.4, 0.14],
      [3.7, -4.2, 0.45, 4.4, -0.2],
    ];
    for (const [px, pz, rad, h, tilt] of pillarSpecs) {
      const pGeo = trackGeo(new THREE.CylinderGeometry(rad * 0.72, rad, h, 8));
      const pillar = new THREE.Mesh(pGeo, darkBasaltMat);
      pillar.position.set(px, h * 0.5 - 0.8, pz);
      pillar.rotation.z = tilt;
      scene.add(pillar);
    }

    const emberCount = isSoftwareGl ? 20 : isMobile ? 30 : 44;
    const emberPositions = new Float32Array(emberCount * 3);
    const emberColors = new Float32Array(emberCount * 3);
    const emberSpeeds = new Float32Array(emberCount);
    const emberRadii = new Float32Array(emberCount);
    const emberPhases = new Float32Array(emberCount);
    const cPrim = new THREE.Color(initPal.emberPrimary);
    const cSec = new THREE.Color(initPal.emberSecondary);

    for (let i = 0; i < emberCount; i++) {
      const angle = (i / emberCount) * Math.PI * 2 + (i % 5) * 0.37;
      const rad = 0.88 + (((i * 73) % 100) / 100) * 0.68;
      emberPhases[i] = angle;
      emberRadii[i] = rad;
      emberSpeeds[i] = 0.3 + (((i * 37) % 100) / 100) * 0.44;
      emberPositions[i * 3] = Math.cos(angle) * rad;
      emberPositions[i * 3 + 1] = (((i * 29) % 100) / 100) * 2.35;
      emberPositions[i * 3 + 2] = Math.sin(angle) * rad;
      const c = i % 2 === 0 ? cPrim : cSec;
      emberColors[i * 3] = c.r;
      emberColors[i * 3 + 1] = c.g;
      emberColors[i * 3 + 2] = c.b;
    }

    const emberGeo = trackGeo(new THREE.BufferGeometry());
    const emberPosAttr = new THREE.BufferAttribute(emberPositions, 3);
    const emberColorAttr = new THREE.BufferAttribute(emberColors, 3);
    emberGeo.setAttribute('position', emberPosAttr);
    emberGeo.setAttribute('color', emberColorAttr);
    const emberMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.065,
        map: texturePack.glowSpriteTexture,
        vertexColors: true,
        transparent: true,
        alphaTest: 0.04,
        opacity: 0.64,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    turntableGroup.add(emberPoints);

    const headWorldPos = new THREE.Vector3();
    const playerProxy = createLobbyPlayerProxy();
    let contextLost = false;
    let isInViewport = true;
    let isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let frameId = 0;
    let disposed = false;
    let prevNow = performance.now();
    let elapsedSec = 0;

    const syncCameraAndRig = (stepDt: number) => {
      const state = stageStateRef.current;
      turntableGroup.rotation.y = state.yaw;

      playerProxy.facingAngle = Math.PI / 2;
      playerProxy.walkPhase =
        state.action === 'move' || state.action === 'walk' || state.action === 'run'
          ? elapsedSec * 9.5
          : 0;
      if (runtime.activeHeroRig) {
        runtime.activeHeroRig.lod?.update(camera);
        runtime.activeHeroRig.update(playerProxy, elapsedSec, stepDt);
        runtime.activeHeroRig.auraRing.visible = false;
      }

      if (runtime.activeDragonRig && runtime.companionProxy) {
        runtime.activeDragonRig.lod?.update(camera);
        if (runtime.activeDragonAnchor) {
          runtime.activeDragonAnchor.position.y = 1.15 + Math.sin(elapsedSec * 2.2) * 0.06;
        }
        runtime.activeDragonRig.update(runtime.companionProxy, elapsedSec, stepDt);
      }

      let targetHeadY = 1.54;
      if (runtime.activeHeroRig?.head) {
        runtime.activeHeroRig.root.updateWorldMatrix(true, true);
        runtime.activeHeroRig.head.getWorldPosition(headWorldPos);
        if (Number.isFinite(headWorldPos.y)) {
          targetHeadY = headWorldPos.y + 0.06;
        }
      }

      const camZ = 4.68 / state.zoom;
      const zoomPortT = clamp((state.zoom - 1) / (MAX_ZOOM - 1), 0, 1);
      const camY = THREE.MathUtils.lerp(1.46, targetHeadY + 0.03, zoomPortT);
      const lookY = THREE.MathUtils.lerp(0.98, targetHeadY, zoomPortT);
      camera.position.set(0, camY, camZ);
      camera.lookAt(0, lookY, 0);
    };

    const renderNow = () => {
      if (disposed || contextLost || !renderer) return;
      syncCameraAndRig(0.016);
      renderer.render(scene, camera);
    };

    const runtime: LobbyStageRuntime = {
      renderer,
      scene,
      camera,
      fog,
      keyLight,
      rimLight,
      counterRimLight,
      runeSideKicker,
      accentPointLight,
      runeDiscMat,
      emberColors,
      emberColorAttr,
      emberCount,
      turntableGroup,
      modelFactory,
      isSoftwareGl,
      activeHeroRig: null,
      activeDragonRig: null,
      activeDragonAnchor: null,
      companionProxy: null,
      renderNow,
    };
    stageRuntimeRef.current = runtime;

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

        const state = stageStateRef.current;
        state.actionElapsed += rawDt;

        if (state.autoSpin && !state.isDragging) {
          state.targetYaw += rawDt * 0.68;
        } else if (!state.isDragging && Math.abs(state.angularVelocity) > 0.002) {
          state.targetYaw += state.angularVelocity * rawDt;
          state.angularVelocity *= Math.pow(0.08, rawDt);
        } else if (!state.isDragging) {
          state.angularVelocity = 0;
        }

        const yawDiff = normalizeAngleDiff(state.targetYaw, state.yaw);
        state.yaw += yawDiff * Math.min(1, rawDt * 12);
        state.zoom += (state.targetZoom - state.zoom) * Math.min(1, rawDt * 10);

        syncCameraAndRig(rawDt);

        const isActionBoost = state.action !== 'idle';
        runeDisc.rotation.y = elapsedSec * (isActionBoost ? 1.15 : 0.42);
        runeDiscMat.opacity =
          (isActionBoost ? 0.9 : 0.72) + Math.sin(elapsedSec * 3.1) * 0.08;
        accentPointLight.intensity =
          (isActionBoost ? 2.9 : 2.15) + Math.sin(elapsedSec * 4.2) * 0.35;

        const posArr = emberPosAttr.array as Float32Array;
        const speedMult =
          state.action === 'move' || state.action === 'walk' || state.action === 'run'
            ? 1.7
            : state.action === 'victory' || state.action === 'ultimate'
              ? 1.45
              : 1.0;
        for (let i = 0; i < emberCount; i++) {
          const idx = i * 3;
          let py = posArr[idx + 1] + emberSpeeds[i] * speedMult * rawDt;
          if (py > 2.55) py = 0.05;
          const ang = emberPhases[i] + elapsedSec * 0.42;
          const r = emberRadii[i] * (0.94 + Math.sin(elapsedSec * 1.8 + i) * 0.06);
          posArr[idx] = Math.cos(ang) * r;
          posArr[idx + 1] = py;
          posArr[idx + 2] = Math.sin(ang) * r;
        }
        emberPosAttr.needsUpdate = true;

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

      stageRuntimeRef.current = null;
      heroRigRef.current = null;
      dragonRigRef.current = null;
      runtime.activeHeroRig?.dispose();
      runtime.activeDragonRig?.dispose();
      modelFactory.dispose();
      texturePack.dispose();
      stageGeos.forEach((g) => g.dispose());
      stageMats.forEach((m) => m.dispose());
      hemiLight.dispose();
      keyLight.shadow.map?.dispose();
      keyLight.dispose();
      fillLight.dispose();
      faceFillLight.dispose();
      rimLight.dispose();
      counterRimLight.dispose();
      warmSideFill.dispose();
      runeSideKicker.dispose();
      accentPointLight.dispose();
      envTarget?.dispose();
      pmremGenerator?.dispose();
      renderer?.renderLists?.dispose?.();
      renderer?.dispose();
      if (renderer && !contextLost) {
        try {
          renderer.forceContextLoss();
        } catch {
          // Ignora se contexto já foi liberado pelo navegador
        }
      }
      mount.replaceChildren();
    };
  }, []);

  // Swap only hero/dragon rigs and palette lighting while preserving WebGLRenderer & PMREM
  useEffect(() => {
    const runtime = stageRuntimeRef.current;
    if (!runtime) return;

    if (runtime.activeHeroRig) {
      runtime.turntableGroup.remove(runtime.activeHeroRig.root);
      runtime.activeHeroRig.dispose();
      runtime.activeHeroRig = null;
      heroRigRef.current = null;
    }
    if (runtime.activeDragonAnchor) {
      runtime.turntableGroup.remove(runtime.activeDragonAnchor);
      runtime.activeDragonAnchor = null;
    }
    if (runtime.activeDragonRig) {
      runtime.activeDragonRig.dispose();
      runtime.activeDragonRig = null;
      dragonRigRef.current = null;
    }
    runtime.companionProxy = null;

    runtime.fog.color.setHex(palette.fogHex);
    runtime.keyLight.color.setHex(palette.keyHex);
    runtime.rimLight.color.setHex(palette.rimHex);
    runtime.counterRimLight.color.setHex(palette.runeHex);
    runtime.runeSideKicker.color.setHex(palette.runeHex);
    runtime.accentPointLight.color.setHex(palette.runeHex);
    runtime.runeDiscMat.color.setHex(palette.runeHex);

    const nextPrim = new THREE.Color(palette.emberPrimary);
    const nextSec = new THREE.Color(palette.emberSecondary);
    for (let i = 0; i < runtime.emberCount; i++) {
      const c = i % 2 === 0 ? nextPrim : nextSec;
      runtime.emberColors[i * 3] = c.r;
      runtime.emberColors[i * 3 + 1] = c.g;
      runtime.emberColors[i * 3 + 2] = c.b;
    }
    runtime.emberColorAttr.needsUpdate = true;

    try {
      void runtime.modelFactory.preloadSceneGlbModels(heroId);
      const heroRig = runtime.modelFactory.createHeroRig(
        heroId,
        equippedLoadoutRef.current,
        () => {
          // GLB chegou depois: a skin equipada tinge os materiais novos também.
          if (heroSkinTint) applySkinTintToModel(heroRig.root, heroSkinTint);
        }
      );
      if (heroSkinTint) applySkinTintToModel(heroRig.root, heroSkinTint);
      heroRig.root.position.set(0, 0, 0);
      heroRig.setShowcaseAction?.(stageStateRef.current.action);
      heroRig.auraRing.visible = false;
      heroRig.root.traverse((obj) => {
        if (obj.name === 'heroContactShadow' || obj.userData?.isGroundShadow === true) {
          obj.visible = false;
        }
      });
      runtime.turntableGroup.add(heroRig.root);
      runtime.activeHeroRig = heroRig;
      heroRigRef.current = heroRig;

      if (activeDragonId) {
        const stage = getDragonEvolutionStage(activeDragonLevel).stage;
        const dragonRig = runtime.modelFactory.createCompanionDragonRig(
          activeDragonId,
          stage,
          () => {
            if (dragonSkinTint) applySkinTintToModel(dragonRig.root, dragonSkinTint);
          }
        );
        if (dragonSkinTint) applySkinTintToModel(dragonRig.root, dragonSkinTint);
        const stageTierScale =
          stage === 'filhote'
            ? 0.68
            : stage === 'jovem'
              ? 0.82
              : stage === 'adulto'
                ? 0.96
                : stage === 'ancestral'
                  ? 1.08
                  : 1.2;
        const targetStageVisualScale =
          stage === 'filhote'
            ? 0.48
            : stage === 'jovem'
              ? 0.51
              : stage === 'adulto'
                ? 0.54
                : stage === 'ancestral'
                  ? 0.57
                  : 0.6;
        const dragonAnchorGroup = new THREE.Group();
        dragonAnchorGroup.position.set(0.74, 1.15, 0.16);
        dragonAnchorGroup.scale.setScalar(targetStageVisualScale / stageTierScale);
        dragonRig.root.position.set(0, 0, 0);
        dragonRig.root.traverse((obj) => {
          if (
            obj.name === 'dragonGroundShadow' ||
            obj.name === 'dragonGroundAura' ||
            obj.userData?.isGroundShadow === true
          ) {
            obj.visible = false;
          }
        });
        const companionProxy = createLobbyCompanionProxy(activeDragonId, activeDragonLevel);
        dragonRig.update(companionProxy, 0.016, 0.016);
        dragonAnchorGroup.add(dragonRig.root);
        runtime.turntableGroup.add(dragonAnchorGroup);
        runtime.activeDragonRig = dragonRig;
        runtime.activeDragonAnchor = dragonAnchorGroup;
        runtime.companionProxy = companionProxy;
        dragonRigRef.current = dragonRig;
      }

      if (!runtime.isSoftwareGl) {
        try {
          runtime.renderer.compile(runtime.scene, runtime.camera);
        } catch {
          // Skip precompile if context was temporarily unavailable
        }
      }
      try {
        runtime.renderNow();
      } catch {
        // Ignore single-frame render error if context was temporarily unavailable
      }
    } catch {
      setWebglFailed(true);
    }
  }, [heroId, activeDragonId, activeDragonLevel, palette, heroSkinTint?.primaryColor, heroSkinTint?.accentColor, dragonSkinTint?.primaryColor, dragonSkinTint?.accentColor]);

  useEffect(() => {
    equippedLoadoutRef.current = equippedLoadout ?? null;
    heroRigRef.current?.applyLoadout?.(equippedLoadout ?? null);
  }, [equippedLoadout]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = stageStateRef.current;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchStartDistRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartZoomRef.current = state.targetZoom;
      dragPointerIdRef.current = null;
      state.isDragging = false;
      return;
    }

    if (activePointersRef.current.size === 1) {
      dragPointerIdRef.current = e.pointerId;
      lastDragXRef.current = e.clientX;
      state.isDragging = true;
      state.angularVelocity = 0;
      if (autoSpin) setAutoSpin(false);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = stageStateRef.current;
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchStartDistRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (dist > 0) {
        const ratio = dist / pinchStartDistRef.current;
        state.targetZoom = clamp(pinchStartZoomRef.current * ratio, MIN_ZOOM, MAX_ZOOM);
      }
      return;
    }

    if (dragPointerIdRef.current === e.pointerId) {
      const dx = e.clientX - lastDragXRef.current;
      lastDragXRef.current = e.clientX;
      const deltaRad = dx * 0.0155;
      state.targetYaw += deltaRad;
      state.angularVelocity = clamp(deltaRad * 38, -8, 8);
      if (Math.abs(dx) > 1.5 && activeView !== null) {
        setActiveView(null);
      }
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = stageStateRef.current;
    activePointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (activePointersRef.current.size < 2) {
      pinchStartDistRef.current = null;
    }
    if (dragPointerIdRef.current === e.pointerId) {
      dragPointerIdRef.current = null;
      state.isDragging = false;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const state = stageStateRef.current;
    const step = e.deltaY < 0 ? 0.1 : -0.1;
    state.targetZoom = clamp(state.targetZoom + step, MIN_ZOOM, MAX_ZOOM);
  };

  const handleAdjustZoom = (e: React.MouseEvent<HTMLButtonElement>, delta: number) => {
    e.stopPropagation();
    const state = stageStateRef.current;
    state.targetZoom = clamp(state.targetZoom + delta, MIN_ZOOM, MAX_ZOOM);
  };

  const handleToggleAutoSpin = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setAutoSpin((prev) => {
      const next = !prev;
      if (next) setActiveView(null);
      return next;
    });
  };

  const handleSelectViewPreset = (
    e: React.MouseEvent<HTMLButtonElement>,
    preset: { id: ViewPresetId; yaw: number; zoom?: number }
  ) => {
    e.stopPropagation();
    setAutoSpin(false);
    const state = stageStateRef.current;
    state.angularVelocity = 0;
    const currentCycle = Math.round(state.yaw / (Math.PI * 2)) * (Math.PI * 2);
    state.targetYaw = currentCycle + preset.yaw;
    if (preset.id === 'face') {
      state.targetZoom = preset.zoom ?? 2.8;
    } else if (activeView === 'face' || state.targetZoom > 1.75) {
      state.targetZoom = preset.zoom ?? 1.0;
    }
    state.yaw += normalizeAngleDiff(state.targetYaw, state.yaw);
    state.zoom = state.targetZoom;
    setActiveView(preset.id);
    stageRuntimeRef.current?.renderNow();
  };

  const handleSelectAction = (
    e: React.MouseEvent<HTMLButtonElement>,
    action: HeroShowcaseAction
  ) => {
    e.stopPropagation();
    const state = stageStateRef.current;
    state.action = action;
    state.actionElapsed = 0;
    setActiveAction(action);
    heroRigRef.current?.setShowcaseAction?.(action);
    if (action === 'victory' || action === 'ultimate' || action === 'spell_nova') {
      dragonRigRef.current?.triggerFireBreath?.(1.65);
    }
    stageRuntimeRef.current?.renderNow();
  };

  const actionsList = useMemo(() => {
    const sig = HERO_SIGNATURE_ACTION[heroId];
    return sig ? [...CORE_ACTIONS, sig] : CORE_ACTIONS;
  }, [heroId]);

  const activeDragonDef = activeDragonId ? DRAGON_EGG_MAP[activeDragonId] ?? null : null;
  const activeDragonStage = activeDragonId
    ? getDragonEvolutionStage(activeDragonLevel)
    : null;

  return (
    <div
      className={`flex flex-col w-full h-full min-h-[380px] rounded-2xl overflow-hidden border border-amber-400/50 bg-[#080612] select-none shadow-[inset_0_0_32px_rgba(88,28,135,0.36),0_0_28px_rgba(147,51,234,0.22)] ${className}`}
    >
      {/* Top Camera Toolbar (Dedicated bar — zero overlap with 3D model or dragon medallion) */}
      <div className="shrink-0 px-2.5 py-2 flex items-center justify-between gap-2 bg-[#0b0816] border-b border-amber-400/20 z-10">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleToggleAutoSpin}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold tracking-wide transition-colors cursor-pointer border whitespace-nowrap shrink-0 ${
              autoSpin
                ? 'bg-amber-500 text-[#0b0816] border-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.45)]'
                : 'bg-[#141024] text-amber-200 border-amber-400/40 hover:border-amber-300'
            }`}
            title={autoSpin ? 'Pausar rotação 360°' : 'Girar 360° automaticamente'}
          >
            <RotateCw
              className={`w-3 h-3 ${autoSpin ? 'animate-spin text-[#0b0816]' : 'text-amber-400'}`}
            />
            360°
          </button>
          {VIEW_PRESETS.map((vp) => {
            const isCurr = activeView === vp.id && !autoSpin;
            return (
              <button
                key={vp.id}
                type="button"
                onClick={(e) => handleSelectViewPreset(e, vp)}
                className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer border whitespace-nowrap shrink-0 ${
                  isCurr
                    ? 'bg-sky-400 text-[#08101e] border-sky-200'
                    : 'bg-[#141024] text-slate-200 border-purple-400/35 hover:border-amber-400/55 hover:text-amber-200'
                }`}
              >
                {vp.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => handleAdjustZoom(e, 0.14)}
            className="w-7 h-7 rounded-md bg-[#141024] hover:bg-purple-900/90 border border-purple-400/35 text-slate-200 hover:text-amber-200 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Aproximar câmera"
            title="Aproximar"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => handleAdjustZoom(e, -0.14)}
            className="w-7 h-7 rounded-md bg-[#141024] hover:bg-purple-900/90 border border-purple-400/35 text-slate-200 hover:text-amber-200 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Afastar câmera"
            title="Afastar"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center Unobstructed 3D WebGL Miniature Viewport */}
      <div
        ref={viewportRef}
        className="relative flex-1 min-h-[240px] cursor-grab active:cursor-grabbing overflow-hidden"
        style={{ touchAction: 'none', background: palette.studioBg }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onWheel={handleWheel}
        role="region"
        aria-label={`Visor 3D de miniatura colecionável de ${hero.name} — arraste para girar 360 graus ou use o zoom`}
      >
        {!webglFailed ? (
          <div
            ref={canvasMountRef}
            className="pointer-events-none absolute inset-0 w-full h-full"
          />
        ) : (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            {!fallbackImgFailed ? (
              <img
                src={hero.portraitUrl}
                alt={`${hero.name} — ${hero.role}`}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setFallbackImgFailed(true)}
                className="w-52 h-52 rounded-2xl object-cover object-center border shadow-2xl"
                style={{ borderColor: accentColor }}
              />
            ) : (
              <HeroAvatar heroId={heroId} size="xl" />
            )}
          </div>
        )}

        {/* Subtle Edge Vignette (zero backdrop-blur over WebGL canvas) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: 'inset 0 -22px 28px rgba(7, 5, 14, 0.72)',
          }}
          aria-hidden="true"
        />

        {/* Active Companion Dragon Medallion tucked safely inside viewport corner */}
        {activeDragonDef && (
          <div
            className="pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-1.5 rounded-lg bg-[#0b0816]/92 border border-amber-400/45 px-2 py-1 shadow-[0_4px_14px_rgba(0,0,0,0.65)]"
            title={`${activeDragonDef.dragonName} (${activeDragonStage?.label ?? 'Companheiro'} Nv.${activeDragonLevel})`}
          >
            <img
              src={activeDragonDef.dragonImageUrl}
              alt={activeDragonDef.dragonName}
              referrerPolicy="no-referrer"
              className="w-4 h-4 rounded object-cover border border-amber-300/60"
            />
            <span className="font-display text-[9px] font-bold tracking-wide text-amber-200 whitespace-nowrap">
              {activeDragonDef.dragonName}
            </span>
          </div>
        )}
      </div>

      {/* Bottom Interactive 3D Animation Controls Dock (Dedicated bar below stone base) */}
      {showActionControls && (
        <div className="shrink-0 px-2 py-2 flex flex-wrap items-center justify-center gap-1.5 bg-[#0b0816] border-t border-amber-400/20 z-10">
          {actionsList.map((act) => {
            const selected = activeAction === act.id;
            return (
              <button
                key={act.id}
                type="button"
                onClick={(e) => handleSelectAction(e, act.id)}
                className={`px-2.5 py-1 rounded-md text-[10px] font-semibold tracking-wide transition-colors cursor-pointer border whitespace-nowrap shrink-0 ${
                  selected
                    ? heroId === 'lunara'
                      ? 'bg-sky-400 text-[#08101e] border-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.45)]'
                      : heroId === 'morvan'
                        ? 'bg-purple-500 text-white border-purple-200 shadow-[0_0_10px_rgba(168,85,247,0.5)]'
                        : heroId === 'ryker'
                          ? 'bg-rose-600 text-white border-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.5)]'
                          : 'bg-amber-500 text-[#0b0816] border-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.45)]'
                    : 'bg-[#141024] text-slate-200 border-purple-400/35 hover:border-amber-400/60 hover:text-amber-200'
                }`}
              >
                {act.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
