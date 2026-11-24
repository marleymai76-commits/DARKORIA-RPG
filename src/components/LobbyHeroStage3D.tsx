import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { getDragonEvolutionStage } from '../data/dragons';
import { DragonId, HeroId } from '../types/game';
import { CompanionDragonEntity, PlayerEntity } from '../game/engine';
import {
  createProceduralTexturePack,
  ProceduralTexturePack,
} from '../game/three/materials';
import {
  CompanionDragonRig3D,
  HeroRig3D,
  HeroShowcaseAction,
  ModelFactory3D,
} from '../game/three/models3d';
import { HeroAvatar } from './HeroAvatar';

interface LobbyHeroStage3DProps {
  heroId: HeroId;
  accentColor: string;
  activeDragonId?: DragonId | null;
  activeDragonLevel?: number;
  showActionControls?: boolean;
  className?: string;
}

const KAEL_ACTIONS: { id: HeroShowcaseAction; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'attack', label: 'Ataque' },
  { id: 'defend', label: 'Defesa' },
  { id: 'victory', label: 'Vitória' },
  { id: 'damage', label: 'Dano' },
  { id: 'move', label: 'Mover' },
];

const LUNARA_ACTIONS: { id: HeroShowcaseAction; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'attack', label: 'Attack' },
  { id: 'skill', label: 'Skill' },
  { id: 'victory', label: 'Victory' },
];

const MORVAN_ACTIONS: { id: HeroShowcaseAction; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'attack', label: 'Orbe' },
  { id: 'spell_nova', label: 'Explosão' },
  { id: 'spell_storm', label: 'Tempestade' },
  { id: 'ultimate', label: 'Apocalipse' },
  { id: 'victory', label: 'Victory' },
];

const RYKER_ACTIONS: { id: HeroShowcaseAction; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'attack', label: 'Corte X' },
  { id: 'shadow_step', label: 'Sombra' },
  { id: 'blade_dance', label: 'Dança' },
  { id: 'ultimate', label: 'Execução' },
  { id: 'victory', label: 'Victory' },
];

const THERON_ACTIONS: { id: HeroShowcaseAction; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'attack', label: 'Golpe' },
  { id: 'defend', label: 'Égide' },
  { id: 'skill', label: 'Martelos' },
  { id: 'ultimate', label: 'Suprema' },
  { id: 'victory', label: 'Vitória' },
];

type ViewPresetId = 'front' | 'side' | 'back';

const VIEW_PRESETS: { id: ViewPresetId; label: string; yaw: number }[] = [
  { id: 'front', label: 'Frente', yaw: 0.2 },
  { id: 'side', label: 'Lado', yaw: Math.PI * 0.5 },
  { id: 'back', label: 'Costas', yaw: Math.PI },
];

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function detectMobileEcoDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return isMobile && (cores <= 6 || (typeof mem === 'number' && mem <= 4));
}

function createRuneCircleTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const scale = size / 512;
    ctx.scale(scale, scale);
    const cx = 256;
    const cy = 256;
    ctx.clearRect(0, 0, 512, 512);

    const grad = ctx.createRadialGradient(cx, cy, 16, cx, cy, 244);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(0.84, 'rgba(255, 255, 255, 0.42)');
    grad.addColorStop(0.95, 'rgba(255, 255, 255, 0.06)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 244, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 226, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.8;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.arc(cx, cy, 184, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 2.2;
    for (let offset = 0; offset < 2; offset++) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const angle = (i * Math.PI * 2) / 4 + (offset * Math.PI) / 4 - Math.PI / 2;
        const px = cx + Math.cos(angle) * 134;
        const py = cy + Math.sin(angle) * 134;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const runeCount = 16;
    for (let i = 0; i < runeCount; i++) {
      const a = (i / runeCount) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 204, cy + Math.sin(a) * 204);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      const variant = i % 4;
      if (variant === 0) {
        ctx.moveTo(0, -12);
        ctx.lineTo(0, 12);
        ctx.moveTo(0, -6);
        ctx.lineTo(8, -12);
        ctx.moveTo(0, 1);
        ctx.lineTo(8, -4);
      } else if (variant === 1) {
        ctx.moveTo(-6, -11);
        ctx.lineTo(6, 0);
        ctx.lineTo(-6, 11);
        ctx.moveTo(0, -11);
        ctx.lineTo(0, 11);
      } else if (variant === 2) {
        ctx.moveTo(0, -12);
        ctx.lineTo(8, 0);
        ctx.lineTo(0, 12);
        ctx.lineTo(-8, 0);
        ctx.closePath();
      } else {
        ctx.moveTo(-6, 11);
        ctx.lineTo(0, -12);
        ctx.lineTo(6, 11);
        ctx.moveTo(-4, 2);
        ctx.lineTo(4, 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 159, cy + Math.sin(a) * 159);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(0, 4.8);
      ctx.lineTo(-9, 0);
      ctx.lineTo(0, -4.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftRadialTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba: string
): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.45, midRgba);
    grad.addColorStop(1, outerRgba);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createIdlePlayerStub(): PlayerEntity {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 20,
    facingAngle: Math.PI / 2,
    hp: 1000,
    maxHp: 1000,
    damage: 100,
    attackSpeed: 1.5,
    moveSpeed: 230,
    range: 90,
    critChance: 0.15,
    critMultiplier: 1.8,
    armor: 10,
    extraProjectiles: 0,
    pickupRadius: 110,
    vampirismHeal: 0,
    thornsRatio: 0,
    specialPowerMult: 1,
    specialCooldown: 0,
    specialMaxCooldown: 10,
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

function createIdleCompanionStub(dragonId: DragonId): CompanionDragonEntity {
  return {
    dragonId,
    level: 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facingAngle: Math.PI / 2 - 0.22,
    wingPhase: 0.6,
    attackTimer: 0,
    skillTimer: 0,
    skillMaxCooldown: 10,
    attackAnimTimer: 0,
    skillAnimTimer: 0,
  };
}

interface StageContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  turntableGroup: THREE.Group;
  heroSlot: THREE.Group;
  dragonSlot: THREE.Group;
  modelFactory: ModelFactory3D;
  runeMat: THREE.MeshBasicMaterial;
  outerRuneMat: THREE.MeshBasicMaterial;
  energyRingMat: THREE.MeshBasicMaterial;
  rimLightPrimary: THREE.DirectionalLight;
  rimLightSecondary: THREE.DirectionalLight;
  uplight: THREE.PointLight;
  particleColorsAttr: THREE.BufferAttribute;
  particleCount: number;
  heroRig: HeroRig3D | null;
  companionRig: CompanionDragonRig3D | null;
  companionStub: CompanionDragonEntity | null;
  activeHeroId: HeroId;
  targetYaw: number;
  currentYaw: number;
  angularVelocity: number;
  baseCameraDist: number;
  zoomFactor: number;
  currentZoomFactor: number;
  isDragging: boolean;
  currentAction: HeroShowcaseAction;
}

const DEFAULT_HERO_YAW = 0.2;
const MIN_ZOOM = 0.68; // Close-up detail inspection
const MAX_ZOOM = 1.28; // Scenic wide stage view

export const LobbyHeroStage3D: React.FC<LobbyHeroStage3DProps> = ({
  heroId,
  accentColor,
  activeDragonId = null,
  activeDragonLevel = 5,
  showActionControls = true,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<StageContext | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const dragPointerIdRef = useRef<number | null>(null);
  const lastDragXRef = useRef<number>(0);

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [activeAction, setActiveAction] = useState<HeroShowcaseAction>('idle');
  const [activeView, setActiveView] = useState<ViewPresetId | null>('front');

  // Initialize persistent HD 3D Dark-Fantasy Studio Stage once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobileEco = detectMobileEcoDevice();
    const particleCount = isSoftwareGl ? 28 : isMobileEco ? 38 : 64;
    const rockCount = isSoftwareGl || isMobileEco ? 4 : 7;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const basePixelRatio = isSoftwareGl
      ? 1
      : isMobileEco
        ? Math.min(window.devicePixelRatio || 1, 1.85)
        : Math.min(window.devicePixelRatio || 1, 2.5);
    let currentDpr = basePixelRatio;
    renderer.setPixelRatio(currentDpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const initW = Math.max(120, container.clientWidth);
    const initH = Math.max(120, container.clientHeight);
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Metallic PBR Reflections via RoomEnvironment PMREM
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    const envTexture = envTarget.texture;
    scene.environment = envTexture;
    scene.environmentIntensity = 0.92;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 45);
    camera.position.set(0, 1.48, 5.15);
    camera.lookAt(0, 1.0, 0);

    // Cinematographic Dynamic 3-Point Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xd8b4fe, 0x150d22, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe8c7, 2.55);
    keyLight.position.set(2.4, 4.5, 4.0);
    keyLight.target.position.set(0, 1.0, 0);
    scene.add(keyLight.target);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      const shadowRes = isMobileEco ? 512 : 1024;
      keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -2.3;
      keyLight.shadow.camera.right = 2.3;
      keyLight.shadow.camera.top = 2.8;
      keyLight.shadow.camera.bottom = -1.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.024;
      keyLight.shadow.radius = 3;
    }
    scene.add(keyLight);

    const arcaneFillDir = new THREE.DirectionalLight(0xa855f7, 1.55);
    arcaneFillDir.position.set(-3.6, 2.2, 1.6);
    scene.add(arcaneFillDir);

    const arcaneFillPoint = new THREE.PointLight(0x9333ea, 2.6, 9, 1.5);
    arcaneFillPoint.position.set(-2.0, 1.5, 1.2);
    scene.add(arcaneFillPoint);

    const rimLightPrimary = new THREE.DirectionalLight(0xfbbf24, 2.75);
    rimLightPrimary.position.set(1.8, 3.4, -3.9);
    scene.add(rimLightPrimary);

    const rimLightSecondary = new THREE.DirectionalLight(0xf97316, 1.65);
    rimLightSecondary.position.set(-2.2, 2.9, -3.7);
    scene.add(rimLightSecondary);

    const uplight = new THREE.PointLight(new THREE.Color(accentColor), 2.2, 5.8, 1.6);
    uplight.position.set(0, 0.24, 0.45);
    scene.add(uplight);

    const textures: ProceduralTexturePack = createProceduralTexturePack(
      'eldoria_ruins',
      renderer.capabilities.getMaxAnisotropy(),
      isSoftwareGl || isMobileEco ? 'mobile_eco' : 'high'
    );
    const modelFactory = new ModelFactory3D(
      textures,
      !isSoftwareGl,
      isSoftwareGl || isMobileEco
    );

    const localGeos: THREE.BufferGeometry[] = [];
    const localMats: THREE.Material[] = [];
    const localTexs: THREE.Texture[] = [];

    // --- 360-Degree Turntable Group ---
    const turntableGroup = new THREE.Group();
    turntableGroup.rotation.y = DEFAULT_HERO_YAW;
    scene.add(turntableGroup);

    // Medieval Circular Carved Dark-Stone Platform
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x221e33,
      roughness: 0.72,
      metalness: 0.24,
      bumpMap: textures.stoneBump,
      bumpScale: 0.045,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x131021,
      roughness: 0.84,
      metalness: 0.18,
      bumpMap: textures.stoneBump,
      bumpScale: 0.052,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe6b13c,
      roughness: 0.25,
      metalness: 0.9,
      bumpMap: textures.metalBrushedBump,
      bumpScale: 0.02,
    });
    localMats.push(stoneMat, darkStoneMat, goldTrimMat);

    const segs = isMobileEco ? 24 : 36;
    const baseGeo = new THREE.CylinderGeometry(1.32, 1.48, 0.22, segs);
    const midGeo = new THREE.CylinderGeometry(1.14, 1.26, 0.2, segs);
    const topGeo = new THREE.CylinderGeometry(1.04, 1.12, 0.08, segs);
    const trimRingGeo = new THREE.TorusGeometry(1.08, 0.03, 10, segs + 12);
    const lowerTrimGeo = new THREE.TorusGeometry(1.28, 0.024, 10, segs + 12);
    const studGeo = new THREE.OctahedronGeometry(0.058, 0);
    localGeos.push(baseGeo, midGeo, topGeo, trimRingGeo, lowerTrimGeo, studGeo);

    const baseMesh = new THREE.Mesh(baseGeo, darkStoneMat);
    baseMesh.position.y = -0.37;
    baseMesh.receiveShadow = true;
    turntableGroup.add(baseMesh);

    const midMesh = new THREE.Mesh(midGeo, stoneMat);
    midMesh.position.y = -0.17;
    midMesh.receiveShadow = true;
    turntableGroup.add(midMesh);

    const topMesh = new THREE.Mesh(topGeo, stoneMat);
    topMesh.position.y = -0.04;
    topMesh.receiveShadow = true;
    turntableGroup.add(topMesh);

    const trimRing = new THREE.Mesh(trimRingGeo, goldTrimMat);
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = -0.015;
    turntableGroup.add(trimRing);

    const lowerTrim = new THREE.Mesh(lowerTrimGeo, goldTrimMat);
    lowerTrim.rotation.x = Math.PI / 2;
    lowerTrim.position.y = -0.26;
    turntableGroup.add(lowerTrim);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const stud = new THREE.Mesh(studGeo, goldTrimMat);
      stud.position.set(Math.cos(a) * 1.2, -0.14, Math.sin(a) * 1.2);
      stud.rotation.y = -a;
      turntableGroup.add(stud);
    }

    // Glowing Magic Runes + Concentric Luminous Energy Rings
    const runeTex = createRuneCircleTexture(isMobileEco ? 256 : 512);
    runeTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    localTexs.push(runeTex);

    const runePlaneGeo = new THREE.PlaneGeometry(2.04, 2.04);
    const outerRunePlaneGeo = new THREE.PlaneGeometry(2.85, 2.85);
    const energyRingGeo = new THREE.RingGeometry(1.12, 1.22, segs);
    energyRingGeo.rotateX(-Math.PI / 2);
    localGeos.push(runePlaneGeo, outerRunePlaneGeo, energyRingGeo);

    const initialAccent = new THREE.Color(accentColor);
    const runeMat = new THREE.MeshBasicMaterial({
      map: runeTex,
      color: initialAccent,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerRuneMat = new THREE.MeshBasicMaterial({
      map: runeTex,
      color: new THREE.Color(0xa855f7),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const energyRingMat = new THREE.MeshBasicMaterial({
      color: initialAccent,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMats.push(runeMat, outerRuneMat, energyRingMat);

    const runeDisc = new THREE.Mesh(runePlaneGeo, runeMat);
    runeDisc.rotation.x = -Math.PI / 2;
    runeDisc.position.y = 0.008;
    turntableGroup.add(runeDisc);

    const outerRuneDisc = new THREE.Mesh(outerRunePlaneGeo, outerRuneMat);
    outerRuneDisc.rotation.x = -Math.PI / 2;
    outerRuneDisc.position.y = -0.46;
    turntableGroup.add(outerRuneDisc);

    const floatingEnergyRing = new THREE.Mesh(energyRingGeo, energyRingMat);
    floatingEnergyRing.position.y = 0.05;
    turntableGroup.add(floatingEnergyRing);

    // --- Magical Mist Layers ---
    const mistTex = createSoftRadialTexture(
      'rgba(168, 85, 247, 0.36)',
      'rgba(59, 130, 246, 0.16)',
      'rgba(24, 12, 48, 0)'
    );
    localTexs.push(mistTex);

    const mistGeo = new THREE.PlaneGeometry(4.6, 4.6);
    mistGeo.rotateX(-Math.PI / 2);
    localGeos.push(mistGeo);

    const mistMatA = new THREE.MeshBasicMaterial({
      map: mistTex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mistMatB = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: 0xc084fc,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    localMats.push(mistMatA, mistMatB);

    const mistLayerA = new THREE.Mesh(mistGeo, mistMatA);
    mistLayerA.position.y = -0.44;
    scene.add(mistLayerA);

    const mistLayerB = new THREE.Mesh(mistGeo, mistMatB);
    mistLayerB.position.y = -0.32;
    mistLayerB.scale.setScalar(0.84);
    scene.add(mistLayerB);

    // --- Suspended Dark-Fantasy Rocks around the Rear Background ---
    const rockGeo = new THREE.DodecahedronGeometry(0.28, 0);
    localGeos.push(rockGeo);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x1f1930,
      roughness: 0.85,
      metalness: 0.22,
      bumpMap: textures.stoneBump,
      bumpScale: 0.05,
      emissive: 0x3b0764,
      emissiveIntensity: 0.28,
    });
    localMats.push(rockMat);

    const floatingRocks: {
      mesh: THREE.Mesh;
      baseY: number;
      phase: number;
      bobAmp: number;
      rotSpeed: number;
    }[] = [];

    const rockConfigs = [
      { x: -1.75, y: 0.72, z: -1.55, s: 0.85 },
      { x: 1.82, y: 1.15, z: -1.68, s: 0.72 },
      { x: -1.42, y: 1.92, z: -2.1, s: 0.55 },
      { x: 1.48, y: 0.38, z: -1.35, s: 0.62 },
      { x: -2.15, y: 1.48, z: -2.25, s: 0.68 },
      { x: 2.08, y: 2.05, z: -2.35, s: 0.52 },
      { x: 0.15, y: 2.38, z: -2.6, s: 0.48 },
    ];

    for (let i = 0; i < rockCount; i++) {
      const rc = rockConfigs[i % rockConfigs.length];
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(rc.x, rc.y, rc.z);
      rock.scale.set(rc.s * 1.15, rc.s * 0.88, rc.s);
      rock.rotation.set(i * 0.8, i * 1.3, i * 0.5);
      scene.add(rock);
      floatingRocks.push({
        mesh: rock,
        baseY: rc.y,
        phase: i * 1.15,
        bobAmp: 0.08 + (i % 3) * 0.03,
        rotSpeed: 0.18 + (i % 4) * 0.08,
      });
    }

    // Slots for Hero and Companion Dragon
    const heroSlot = new THREE.Group();
    turntableGroup.add(heroSlot);

    const dragonSlot = new THREE.Group();
    turntableGroup.add(dragonSlot);

    // --- Floating Magical Ember & Twilight Particles ---
    const particlePositions = new Float32Array(particleCount * 3);
    const particleColors = new Float32Array(particleCount * 3);
    const particleAngles = new Float32Array(particleCount);
    const particleRadii = new Float32Array(particleCount);
    const particleSpeeds = new Float32Array(particleCount);
    const particlePhases = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.6 + Math.random() * 1.05;
      const y = -0.3 + Math.random() * 2.95;
      particleAngles[i] = a;
      particleRadii[i] = r;
      particleSpeeds[i] = 0.22 + Math.random() * 0.44;
      particlePhases[i] = Math.random() * Math.PI * 2;
      particlePositions[i * 3] = Math.cos(a) * r;
      particlePositions[i * 3 + 1] = y;
      particlePositions[i * 3 + 2] = Math.sin(a) * r;
    }

    const particleGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(particlePositions, 3);
    const colAttr = new THREE.BufferAttribute(particleColors, 3);
    particleGeo.setAttribute('position', posAttr);
    particleGeo.setAttribute('color', colAttr);
    localGeos.push(particleGeo);

    const emberTex = createSoftRadialTexture(
      'rgba(255, 255, 255, 1)',
      'rgba(210, 235, 255, 0.75)',
      'rgba(147, 51, 234, 0)'
    );
    localTexs.push(emberTex);

    const particleMat = new THREE.PointsMaterial({
      size: 0.145,
      map: emberTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    localMats.push(particleMat);

    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    const stage: StageContext = {
      scene,
      camera,
      turntableGroup,
      heroSlot,
      dragonSlot,
      modelFactory,
      runeMat,
      outerRuneMat,
      energyRingMat,
      rimLightPrimary,
      rimLightSecondary,
      uplight,
      particleColorsAttr: colAttr,
      particleCount,
      heroRig: null,
      companionRig: null,
      companionStub: null,
      activeHeroId: heroId,
      targetYaw: DEFAULT_HERO_YAW,
      currentYaw: DEFAULT_HERO_YAW,
      angularVelocity: 0,
      baseCameraDist: 5.15,
      zoomFactor: 1.0,
      currentZoomFactor: 1.0,
      isDragging: false,
      currentAction: 'idle',
    };
    stageRef.current = stage;

    const updateCameraSize = (w: number, h: number) => {
      const safeW = Math.max(100, Math.floor(w));
      const safeH = Math.max(100, Math.floor(h));
      camera.aspect = safeW / safeH;
      const aspectRatio = safeW / safeH;
      stage.baseCameraDist = aspectRatio < 0.78 ? 5.65 : aspectRatio > 1.25 ? 4.85 : 5.15;
      camera.updateProjectionMatrix();
      renderer.setSize(safeW, safeH, false);
    };
    updateCameraSize(initW, initH);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cr = entry.contentRect;
        if (cr.width > 0 && cr.height > 0) {
          updateCameraSize(cr.width, cr.height);
        }
      }
    });
    ro.observe(container);

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        lastTimeMs = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Animation Loop with Adaptive Android FPS Guard & Software WebGL fenceSync
    const idlePlayer = createIdlePlayerStub();
    let rafId = 0;
    let fenceTimer = 0;
    let disposed = false;
    let lastTimeMs = performance.now();
    let elapsedSec = 0;
    let slowFrameCount = 0;

    const afterDraw = (next: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(next);
        return;
      }
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          const poll = () => {
            if (disposed) {
              gl.deleteSync(sync);
              return;
            }
            const status = gl.clientWaitSync(sync, 0, 0);
            if (status === gl.WAIT_FAILED || status !== gl.TIMEOUT_EXPIRED) {
              gl.deleteSync(sync);
              rafId = requestAnimationFrame(next);
            } else {
              fenceTimer = window.setTimeout(poll, 16);
            }
          };
          fenceTimer = window.setTimeout(poll, 16);
          return;
        }
      }
      rafId = requestAnimationFrame(next);
    };

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const rawFrameMs = nowMs - lastTimeMs;
      lastTimeMs = nowMs;

      if (!isVisible || document.visibilityState === 'hidden') {
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (!isSoftwareGl && rawFrameMs > 40 && currentDpr > 1.1) {
        slowFrameCount++;
        if (slowFrameCount > 18) {
          currentDpr = Math.max(1.0, currentDpr - 0.25);
          renderer.setPixelRatio(currentDpr);
          slowFrameCount = 0;
        }
      } else {
        slowFrameCount = Math.max(0, slowFrameCount - 1);
      }

      const dt = Math.min(0.05, Math.max(0.001, rawFrameMs / 1000));
      elapsedSec += dt;

      // Smooth damped camera zoom
      stage.currentZoomFactor = THREE.MathUtils.damp(
        stage.currentZoomFactor,
        stage.zoomFactor,
        12,
        dt
      );
      const camZ = stage.baseCameraDist * stage.currentZoomFactor;
      const camY = THREE.MathUtils.lerp(1.48, 1.32, Math.max(0, 1 - stage.currentZoomFactor));
      camera.position.set(0, camY, camZ);
      camera.lookAt(0, 1.0, 0);

      // 360-degree turntable inertia + subtle heroic idle sway
      if (!stage.isDragging) {
        if (Math.abs(stage.angularVelocity) > 0.0004) {
          stage.targetYaw += stage.angularVelocity * dt;
          stage.angularVelocity *= Math.exp(-4.6 * dt);
        } else {
          stage.angularVelocity = 0;
        }
      }

      stage.currentYaw = THREE.MathUtils.damp(stage.currentYaw, stage.targetYaw, 14, dt);
      const idleBreathYaw = stage.isDragging ? 0 : Math.sin(elapsedSec * 0.62) * 0.045;
      turntableGroup.rotation.y = stage.currentYaw + idleBreathYaw;

      // Update Hero Articulated Animations
      const heroRig = stage.heroRig;
      if (heroRig) {
        heroRig.update(idlePlayer, elapsedSec, dt);
        heroRig.auraRing.visible = false;
      }

      // Companion Dragon Flight & Companion Behavior
      if (stage.companionRig && stage.companionStub) {
        if (stage.activeHeroId === 'lunara') {
          // Graceful sweeping orbital flight curving beside & behind Lunara
          const orbitSpeed =
            stage.currentAction === 'skill' || stage.currentAction === 'victory' ? 1.15 : 0.62;
          const orbitAng = -0.85 + Math.sin(elapsedSec * orbitSpeed) * 0.95;
          const radius = stage.currentAction === 'victory' ? 0.96 : 1.08;
          const dx = Math.cos(orbitAng) * radius;
          const dz = Math.sin(orbitAng) * radius - 0.16;
          stage.dragonSlot.position.x = THREE.MathUtils.damp(stage.dragonSlot.position.x, dx, 6, dt);
          stage.dragonSlot.position.z = THREE.MathUtils.damp(stage.dragonSlot.position.z, dz, 6, dt);
          stage.dragonSlot.position.y = THREE.MathUtils.damp(
            stage.dragonSlot.position.y,
            stage.currentAction === 'victory' ? 0.55 : 0.34 + Math.sin(elapsedSec * 1.4) * 0.12,
            6,
            dt
          );
          // Turn dragon head gently forward/inward as it banks along arc
          stage.companionStub.facingAngle =
            Math.PI / 2 - 0.18 + Math.cos(elapsedSec * orbitSpeed) * 0.28;
        } else {
          // Kael & other heroes: commanding hover behind shoulder
          stage.dragonSlot.position.x = 0.78 + Math.sin(elapsedSec * 1.25) * 0.08;
          stage.dragonSlot.position.z = -0.58 + Math.cos(elapsedSec * 1.05) * 0.08;
          stage.dragonSlot.position.y = 0.36;
          stage.companionStub.facingAngle = Math.PI / 2 - 0.22;
        }
        stage.companionRig.update(stage.companionStub, elapsedSec, dt);
      }

      // Platform Runes, Energy Rings & Dynamic Rim Lighting Shimmer
      const runePulse = 0.8 + Math.sin(elapsedSec * 2.6) * 0.18;
      runeMat.opacity = runePulse;
      runeDisc.rotation.z = elapsedSec * 0.16;
      outerRuneDisc.rotation.z = -elapsedSec * 0.11;
      outerRuneMat.opacity = 0.28 + Math.sin(elapsedSec * 2.1 + 1.1) * 0.09;
      floatingEnergyRing.position.y = 0.055 + Math.sin(elapsedSec * 2.3) * 0.025;
      energyRingMat.opacity = 0.34 + Math.sin(elapsedSec * 3.1) * 0.14;

      uplight.intensity = 2.0 + Math.sin(elapsedSec * 2.6) * 0.45;
      rimLightPrimary.intensity = 2.65 + Math.sin(elapsedSec * 1.8) * 0.25;

      mistLayerA.rotation.y = elapsedSec * 0.08;
      mistLayerB.rotation.y = -elapsedSec * 0.12;

      for (let i = 0; i < floatingRocks.length; i++) {
        const fr = floatingRocks[i];
        fr.mesh.position.y = fr.baseY + Math.sin(elapsedSec * 1.1 + fr.phase) * fr.bobAmp;
        fr.mesh.rotation.y += fr.rotSpeed * dt;
        fr.mesh.rotation.x += fr.rotSpeed * 0.45 * dt;
      }

      const posArr = posAttr.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        const idx = i * 3;
        let y = posArr[idx + 1] + particleSpeeds[i] * dt;
        if (y > 2.7) {
          y = -0.28;
        }
        const swirl = particleAngles[i] + elapsedSec * 0.32 + particlePhases[i];
        const r =
          particleRadii[i] *
          (0.94 + Math.sin(elapsedSec * 1.35 + particlePhases[i]) * 0.08);
        posArr[idx] = Math.cos(swirl) * r;
        posArr[idx + 1] = y;
        posArr[idx + 2] = Math.sin(swirl) * r;
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (fenceTimer) window.clearTimeout(fenceTimer);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);

      if (stage.heroRig) {
        stage.heroRig.dispose();
        stage.heroRig = null;
      }
      if (stage.companionRig) {
        stage.companionRig.dispose();
        stage.companionRig = null;
      }

      modelFactory.dispose();
      textures.dispose();
      envTexture.dispose();
      envTarget.dispose();
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
      localTexs.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      stageRef.current = null;
    };
    // Persistent stage initializes once; hero/dragon/accent swaps happen live below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Instantaneous live swap of Hero, Companion Dragon, Lighting & Platform Accent
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    stage.activeHeroId = heroId;

    // 1. Swap Hero Rig
    if (stage.heroRig) {
      stage.heroSlot.remove(stage.heroRig.root);
      stage.heroRig.dispose();
      stage.heroRig = null;
    }
    const newHeroRig = stage.modelFactory.createHeroRig(heroId);
    newHeroRig.auraRing.visible = false;
    newHeroRig.setShowcaseAction?.('idle');
    stage.heroSlot.add(newHeroRig.root);
    stage.heroRig = newHeroRig;
    stage.currentAction = 'idle';
    setActiveAction('idle');

    // 2. Swap Companion Dragon (Equipped campaign dragon OR Kael/Lunara signature guardian dragon)
    if (stage.companionRig) {
      stage.dragonSlot.remove(stage.companionRig.root);
      stage.companionRig.dispose();
      stage.companionRig = null;
      stage.companionStub = null;
    }

    const dragonToShow: DragonId | 'kael_guardian' | 'lunara_guardian' | null =
      activeDragonId ??
      (heroId === 'kael'
        ? 'kael_guardian'
        : heroId === 'lunara'
          ? 'lunara_guardian'
          : null);

    if (dragonToShow) {
      const evoStage = activeDragonId
        ? getDragonEvolutionStage(activeDragonLevel).stage
        : 'jovem';
      const compRig = stage.modelFactory.createCompanionDragonRig(dragonToShow, evoStage);
      compRig.root.children.forEach((child, idx) => {
        if (idx > 0 && child.position.y < 0.1) {
          child.visible = false;
        }
      });
      const scale =
        dragonToShow === 'kael_guardian'
          ? 0.68
          : dragonToShow === 'lunara_guardian'
            ? 0.64
            : 0.62;
      compRig.root.scale.setScalar(scale);
      stage.dragonSlot.position.set(0.78, 0.36, -0.58);
      stage.dragonSlot.add(compRig.root);
      stage.companionRig = compRig;
      stage.companionStub = createIdleCompanionStub(
        dragonToShow === 'kael_guardian' || dragonToShow === 'lunara_guardian'
          ? 'ignar'
          : dragonToShow
      );
    }

    // 3. Tune Studio Rim Lights, Platform Runes & Floating Particles to Hero Palette
    const isLunara = heroId === 'lunara';
    const isKael = heroId === 'kael';
    const isMorvan = heroId === 'morvan';
    const isRyker = heroId === 'ryker';
    const isTheron = heroId === 'theron';

    const primaryAccent = new THREE.Color(
      isKael
        ? '#FBBF24'
        : isLunara
          ? '#38BDF8'
          : isMorvan
            ? '#C084FC'
            : isRyker
              ? '#EF4444'
              : isTheron
                ? '#FDE047'
                : accentColor
    );
    const secondaryAccent = new THREE.Color(
      isKael
        ? 0xef4444
        : isLunara
          ? 0xa855f7
          : isMorvan
            ? 0x7e22ce
            : isRyker
              ? 0x6b21a8
              : isTheron
                ? 0xf59e0b
                : 0xc084fc
    );
    const tertiaryAccent = new THREE.Color(
      isKael
        ? 0xfbbf24
        : isLunara
          ? 0xf97316
          : isMorvan
            ? 0xe879f9
            : isRyker
              ? 0xfb7185
              : isTheron
                ? 0xfffbeb
                : 0xfbbf24
    );

    stage.runeMat.color.copy(primaryAccent);
    stage.energyRingMat.color.copy(primaryAccent);
    stage.outerRuneMat.color.copy(secondaryAccent);
    stage.uplight.color.copy(primaryAccent);
    stage.rimLightPrimary.color.setHex(
      isLunara
        ? 0x60a5fa
        : isMorvan
          ? 0xc084fc
          : isRyker
            ? 0xf43f5e
            : isTheron
              ? 0xfef08a
              : 0xfbbf24
    );
    stage.rimLightSecondary.color.setHex(
      isLunara
        ? 0xf97316
        : isMorvan
          ? 0x7e22ce
          : isRyker
            ? 0x7e22ce
            : isTheron
              ? 0xf59e0b
              : 0xf97316
    );

    const colArr = stage.particleColorsAttr.array as Float32Array;
    const tmpCol = new THREE.Color();
    for (let i = 0; i < stage.particleCount; i++) {
      const mod = i % 3;
      if (mod === 0) tmpCol.copy(primaryAccent);
      else if (mod === 1) tmpCol.copy(secondaryAccent);
      else tmpCol.copy(tertiaryAccent);
      colArr[i * 3] = tmpCol.r;
      colArr[i * 3 + 1] = tmpCol.g;
      colArr[i * 3 + 2] = tmpCol.b;
    }
    stage.particleColorsAttr.needsUpdate = true;
  }, [heroId, activeDragonId, activeDragonLevel, accentColor]);

  // 360-degree touch & mouse drag + two-finger pinch-to-zoom handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      dragPointerIdRef.current = e.pointerId;
      lastDragXRef.current = e.clientX;
      stage.isDragging = true;
      stage.angularVelocity = 0;
    } else if (activePointersRef.current.size === 2) {
      // Begin mobile two-finger pinch zoom
      const pts = Array.from(activePointersRef.current.values());
      pinchStartDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartZoomRef.current = stage.zoomFactor;
      stage.isDragging = false;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage || !activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size >= 2 && pinchStartDistRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 10) {
        const ratio = pinchStartDistRef.current / dist;
        stage.zoomFactor = THREE.MathUtils.clamp(
          pinchStartZoomRef.current * ratio,
          MIN_ZOOM,
          MAX_ZOOM
        );
      }
      return;
    }

    if (dragPointerIdRef.current === e.pointerId) {
      const dx = e.clientX - lastDragXRef.current;
      lastDragXRef.current = e.clientX;
      const deltaRad = dx * 0.0135;
      stage.targetYaw += deltaRad;
      stage.angularVelocity = THREE.MathUtils.clamp(deltaRad * 42, -9, 9);
      if (Math.abs(dx) > 1.5 && activeView !== null) {
        setActiveView(null);
      }
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    activePointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (activePointersRef.current.size < 2) {
      pinchStartDistRef.current = null;
    }
    if (dragPointerIdRef.current === e.pointerId) {
      dragPointerIdRef.current = null;
      if (stage) {
        stage.isDragging = false;
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;
    const step = e.deltaY > 0 ? 0.08 : -0.08;
    stage.zoomFactor = THREE.MathUtils.clamp(stage.zoomFactor + step, MIN_ZOOM, MAX_ZOOM);
  };

  const handleAdjustZoom = (e: React.MouseEvent<HTMLButtonElement>, delta: number) => {
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    stage.zoomFactor = THREE.MathUtils.clamp(stage.zoomFactor + delta, MIN_ZOOM, MAX_ZOOM);
  };

  const handleSelectViewPreset = (
    e: React.MouseEvent<HTMLButtonElement>,
    preset: { id: ViewPresetId; yaw: number }
  ) => {
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    stage.angularVelocity = 0;
    stage.targetYaw = preset.yaw;
    setActiveView(preset.id);
  };

  const handleSelectAction = (
    e: React.MouseEvent<HTMLButtonElement>,
    action: HeroShowcaseAction
  ) => {
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    stage.currentAction = action;
    stage.heroRig?.setShowcaseAction?.(action);
    if (action === 'victory' || action === 'ultimate') {
      stage.companionRig?.triggerFireBreath?.(2.6);
    } else if (
      action === 'skill' ||
      action === 'spell_nova' ||
      action === 'spell_storm' ||
      action === 'shadow_step' ||
      action === 'blade_dance'
    ) {
      stage.companionRig?.triggerFireBreath?.(1.85);
    } else if (action === 'attack') {
      stage.companionRig?.triggerFireBreath?.(0.95);
    }
    setActiveAction(action);
  };

  if (webglUnavailable) {
    return (
      <HeroAvatar
        heroId={heroId}
        size="xl"
        className={`w-full h-full aspect-square border-amber-400/50 shadow-[0_0_28px_rgba(147,51,234,0.28)] ${className}`}
      />
    );
  }

  const actionsList =
    heroId === 'kael'
      ? KAEL_ACTIONS
      : heroId === 'lunara'
        ? LUNARA_ACTIONS
        : heroId === 'morvan'
          ? MORVAN_ACTIONS
          : heroId === 'ryker'
            ? RYKER_ACTIONS
            : heroId === 'theron'
              ? THERON_ACTIONS
              : null;

  const stageBgGradient =
    heroId === 'lunara'
      ? 'radial-gradient(ellipse at 50% 32%, rgba(56,189,248,0.28) 0%, rgba(88,28,135,0.58) 38%, rgba(15,16,42,0.95) 72%, rgba(7,8,20,0.99) 100%)'
      : heroId === 'morvan'
        ? 'radial-gradient(ellipse at 50% 32%, rgba(168,85,247,0.34) 0%, rgba(76,29,149,0.58) 34%, rgba(19,9,36,0.96) 68%, rgba(5,3,11,0.99) 100%)'
        : heroId === 'ryker'
          ? 'radial-gradient(ellipse at 50% 32%, rgba(220,38,38,0.32) 0%, rgba(91,18,52,0.56) 34%, rgba(20,7,24,0.96) 68%, rgba(6,3,10,0.99) 100%)'
          : heroId === 'theron'
            ? 'radial-gradient(ellipse at 50% 30%, rgba(251,191,36,0.34) 0%, rgba(124,45,18,0.52) 34%, rgba(26,15,24,0.96) 70%, rgba(8,6,14,0.99) 100%)'
            : 'radial-gradient(ellipse at 50% 34%, rgba(107,33,168,0.48) 0%, rgba(28,14,50,0.94) 54%, rgba(8,6,16,0.99) 100%)';

  return (
    <div
      className={`relative w-full h-full rounded-2xl overflow-hidden border border-amber-400/45 select-none cursor-grab active:cursor-grabbing shadow-[inset_0_0_34px_rgba(88,28,135,0.48),0_0_28px_rgba(147,51,234,0.26)] ${className}`}
      style={{
        touchAction: 'none',
        background: stageBgGradient,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onWheel={handleWheel}
      role="region"
      aria-label="Palco 3D interativo do herói — arraste para girar 360 graus ou use o zoom"
    >
      {/* Dedicated isolated WebGL canvas host */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Subtle studio vignette frame (strictly zero backdrop-filter over WebGL) */}
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl"
        style={{
          boxShadow:
            'inset 0 -28px 34px rgba(7, 5, 14, 0.78), inset 0 1px 0 rgba(251, 191, 36, 0.28)',
        }}
        aria-hidden="true"
      />

      {/* Top Camera Bar: 360° badge, Front/Side/Back presets & Zoom In/Out */}
      <div
        className="absolute top-2 inset-x-2 flex items-center justify-between gap-1 flex-wrap"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1">
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#0b0816]/82 border border-amber-400/30 text-[10px] font-medium text-amber-200/95 tracking-wide pointer-events-none">
            <RotateCw className="w-2.5 h-2.5 text-amber-400" />
            360°
          </span>
          {VIEW_PRESETS.map((vp) => {
            const isCurr = activeView === vp.id;
            return (
              <button
                key={vp.id}
                type="button"
                onClick={(e) => handleSelectViewPreset(e, vp)}
                className={`px-1.5 py-0.5 rounded-md text-[9px] font-semibold transition-colors cursor-pointer border ${
                  isCurr
                    ? 'bg-sky-500/85 text-[#08101e] border-sky-300'
                    : 'bg-[#0b0816]/82 text-slate-200 border-purple-400/30 hover:border-amber-400/55 hover:text-amber-200'
                }`}
              >
                {vp.label}
              </button>
            );
          })}
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => handleAdjustZoom(e, -0.14)}
            className="w-6 h-6 rounded-md bg-[#0b0816]/85 hover:bg-purple-900/85 border border-purple-400/35 text-slate-200 hover:text-amber-200 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Aproximar câmera"
            title="Aproximar"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => handleAdjustZoom(e, 0.14)}
            className="w-6 h-6 rounded-md bg-[#0b0816]/85 hover:bg-purple-900/85 border border-purple-400/35 text-slate-200 hover:text-amber-200 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Afastar câmera"
            title="Afastar"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Interactive Hero-Specific 3D Animation Controls */}
      {showActionControls && actionsList && (
        <div
          className="absolute bottom-2 inset-x-2 flex flex-wrap items-center justify-center gap-1"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {actionsList.map((act) => {
            const selected = activeAction === act.id;
            return (
              <button
                key={act.id}
                type="button"
                onClick={(e) => handleSelectAction(e, act.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide transition-colors cursor-pointer border ${
                  selected
                    ? heroId === 'lunara'
                      ? 'bg-sky-400/95 text-[#08101e] border-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.55)]'
                      : heroId === 'morvan'
                        ? 'bg-purple-500/95 text-white border-purple-200 shadow-[0_0_12px_rgba(168,85,247,0.65)]'
                        : heroId === 'ryker'
                          ? 'bg-rose-600/95 text-white border-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.65)]'
                          : 'bg-amber-500/95 text-[#0b0816] border-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                    : 'bg-[#0b0816]/82 text-slate-200 border-purple-400/35 hover:border-amber-400/60 hover:text-amber-200'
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
