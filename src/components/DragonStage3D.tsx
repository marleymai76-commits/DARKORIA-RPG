import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DRAGON_EGG_MAP } from '../data/dragons';
import { CompanionDragonEntity } from '../game/engine';
import { glbAssetManager } from '../game/three/glbAssetManager';
import { createProceduralTexturePack } from '../game/three/materials';
import { DragonElementalFx, type FxPreset } from '../game/three/dragonElementalFx';
import { CompanionDragonRig3D, ModelFactory3D } from '../game/three/models3d';
import { isEcoPerformanceMode, isSoftwareWebGL } from '../game/three/webglCapability';
import { applySkinTintToModel, type SkinTintColors } from '../game/three/skinTint3d';
import { DragonEvolutionStage, DragonId } from '../types/game';

interface DragonStage3DProps {
  dragonId: DragonId;
  mode: 'showcase' | 'hatch';
  evolutionStage?: DragonEvolutionStage;
  lockedEggPreview?: boolean;
  roarNonce?: number;
  bondNonce?: number;
  /** Preset gráfico p/ efeitos elementais do dragão (eco desliga). */
  performanceMode?: FxPreset;
  /** Skin equipada do dragão (só cor/brilho das escamas). */
  skinTint?: SkinTintColors | null;
  onHatchRevealed?: () => void;
  className?: string;
}

function createEggTextures(
  primaryHex: string,
  secondaryHex: string,
  glowHex: string
): { colorMap: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const c = colCanvas.getContext('2d')!;

  const grad = c.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, secondaryHex);
  grad.addColorStop(0.45, primaryHex);
  grad.addColorStop(1, '#120C1C');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);

  c.strokeStyle = 'rgba(10, 6, 18, 0.55)';
  c.lineWidth = 2;
  const rows = 14;
  const cols = 12;
  for (let r = 0; r < rows; r++) {
    const y = (r / rows) * size;
    const offset = r % 2 === 0 ? 0 : size / cols / 2;
    for (let k = -1; k <= cols; k++) {
      const x = (k / cols) * size + offset;
      c.beginPath();
      c.arc(x, y, size / cols / 1.75, 0.1 * Math.PI, 0.9 * Math.PI);
      c.stroke();
    }
  }

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const e = emCanvas.getContext('2d')!;
  e.fillStyle = '#000000';
  e.fillRect(0, 0, size, size);

  e.strokeStyle = glowHex;
  e.shadowColor = glowHex;
  e.shadowBlur = 10;
  e.lineCap = 'round';

  const drawCrack = (sx: number, sy: number, segs: number, spread: number, width: number) => {
    e.lineWidth = width;
    e.beginPath();
    let x = sx;
    let y = sy;
    e.moveTo(x, y);
    for (let i = 0; i < segs; i++) {
      x += Math.sin(i * 2.1 + sx) * spread;
      y += size / (segs + 1);
      e.lineTo(x, y);
    }
    e.stroke();
  };

  drawCrack(size * 0.24, 18, 7, 18, 3.2);
  drawCrack(size * 0.55, 12, 8, 22, 4.0);
  drawCrack(size * 0.78, 28, 6, 16, 3.0);

  c.globalAlpha = 0.55;
  c.drawImage(emCanvas, 0, 0);
  c.globalAlpha = 1;

  const colorMap = new THREE.CanvasTexture(colCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;

  return { colorMap, emissiveMap };
}

function createEggLatheGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * Math.PI;
    const taper = 1 - t * 0.28;
    const r = Math.sin(angle) * 0.58 * taper;
    const y = (t - 0.5) * 1.48;
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  return new THREE.LatheGeometry(pts, 24);
}

function createRunicPedestalTextures(
  primaryHex: string,
  glowHex: string
): { colorMap: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const c = colCanvas.getContext('2d')!;

  // Dark carved basalt base
  const cx = size / 2;
  const cy = size / 2;
  const baseGrad = c.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.52);
  baseGrad.addColorStop(0, '#2a2238');
  baseGrad.addColorStop(0.55, '#191326');
  baseGrad.addColorStop(1, '#0e0a16');
  c.fillStyle = baseGrad;
  c.fillRect(0, 0, size, size);

  // Carved stone grain specks
  for (let i = 0; i < 420; i++) {
    const x = ((i * 73) % size);
    const y = ((i * 137) % size);
    c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.22)';
    c.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
  }

  // Concentric chiseled grooves
  c.strokeStyle = 'rgba(0,0,0,0.55)';
  c.lineWidth = 4;
  c.beginPath();
  c.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
  c.stroke();

  // Emissive glowing elemental fissures & etched runes
  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const e = emCanvas.getContext('2d')!;
  e.fillStyle = '#000000';
  e.fillRect(0, 0, size, size);

  e.strokeStyle = glowHex;
  e.shadowColor = primaryHex;
  e.shadowBlur = 12;
  e.lineCap = 'round';

  // Inner glowing runic ring
  e.lineWidth = 4;
  e.beginPath();
  e.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  e.stroke();

  // Radial magma/ice/emerald/void/starlight fissures
  e.lineWidth = 3;
  const fissureCount = 8;
  for (let i = 0; i < fissureCount; i++) {
    const baseAngle = (i / fissureCount) * Math.PI * 2;
    e.beginPath();
    for (let s = 0; s <= 5; s++) {
      const r = size * (0.1 + s * 0.072);
      const jitter = Math.sin(i * 3.1 + s * 2.4) * 0.07;
      const x = cx + Math.cos(baseAngle + jitter) * r;
      const y = cy + Math.sin(baseAngle + jitter) * r;
      if (s === 0) e.moveTo(x, y);
      else e.lineTo(x, y);
    }
    e.stroke();
  }

  // Etched rune glyphs around the outer bezel
  e.lineWidth = 2.6;
  const runeCount = 12;
  for (let i = 0; i < runeCount; i++) {
    const a = (i / runeCount) * Math.PI * 2;
    const rx = cx + Math.cos(a) * size * 0.39;
    const ry = cy + Math.sin(a) * size * 0.39;
    e.save();
    e.translate(rx, ry);
    e.rotate(a + Math.PI / 2);
    e.beginPath();
    e.moveTo(0, -10);
    e.lineTo(0, 10);
    if (i % 3 === 0) {
      e.moveTo(-6, -4);
      e.lineTo(6, 4);
    } else if (i % 3 === 1) {
      e.moveTo(-5, -6);
      e.lineTo(0, -1);
      e.lineTo(5, -6);
    } else {
      e.moveTo(-5, 0);
      e.lineTo(0, -8);
      e.lineTo(5, 0);
    }
    e.stroke();
    e.restore();
  }

  c.globalAlpha = 0.65;
  c.drawImage(emCanvas, 0, 0);
  c.globalAlpha = 1;

  const colorMap = new THREE.CanvasTexture(colCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { colorMap, emissiveMap };
}

function createRunicHaloTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';

  // Outer & inner hairline arcs
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.37, 0, Math.PI * 2);
  ctx.stroke();

  // Radial rune ticks
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 3;
  const ticks = 24;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    const inner = i % 2 === 0 ? size * 0.375 : size * 0.395;
    const outer = i % 2 === 0 ? size * 0.445 : size * 0.428;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }

  // Subtle geometric diamond points at cardinal directions
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const px = cx + Math.cos(a) * size * 0.45;
    const py = cy + Math.sin(a) * size * 0.45;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(0, 6);
    ctx.lineTo(-10, 0);
    ctx.lineTo(0, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftParticleSprite(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.68, 'rgba(255,255,255,0.2)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStubDragonEntity(dragonId: DragonId, level: number): CompanionDragonEntity {
  return {
    dragonId,
    level,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facingAngle: Math.PI / 2,
    attackTimer: 0,
    skillTimer: 0,
    skillMaxCooldown: 6,
    attackAnimTimer: 0,
    skillAnimTimer: 0,
    wingPhase: 0,
  };
}

interface ShellShard {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
}

interface DragonStageRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  altarLight: THREE.PointLight;
  rimLight: THREE.DirectionalLight;
  backFillRimLight: THREE.DirectionalLight;
  pedestalTopMat: THREE.MeshStandardMaterial;
  pedestalColorMap: THREE.CanvasTexture;
  pedestalEmissiveMap: THREE.CanvasTexture;
  pedestalTrimMat: THREE.MeshStandardMaterial;
  runeRingMat: THREE.MeshBasicMaterial;
  backHaloMat: THREE.MeshBasicMaterial;
  eggGroup: THREE.Group;
  eggMat: THREE.MeshStandardMaterial;
  eggColorMap: THREE.CanvasTexture;
  eggEmissiveMap: THREE.CanvasTexture;
  shardGroup: THREE.Group;
  shardMat: THREE.MeshStandardMaterial;
  shards: ShellShard[];
  shockMesh: THREE.Mesh;
  shockMat: THREE.MeshBasicMaterial;
  emberMat: THREE.PointsMaterial;
  dragonHolder: THREE.Group;
  modelFactory: ModelFactory3D;
  isSoftwareGl: boolean;
  activeDragonRig: CompanionDragonRig3D | null;
  elementalFx: DragonElementalFx | null;
  fxDragonId: DragonId;
  dragonStub: CompanionDragonEntity;
  mode: 'showcase' | 'hatch';
  effectiveStage: DragonEvolutionStage;
  lockedEggPreview: boolean;
  baseHolderScale: number;
  baseCamZ: number;
  aspectRatio: number;
  elapsed: number;
  bondTimer: number;
  roarZoomTimer: number;
  shockTimer: number;
  hatchRevealedNotified: boolean;
  hatchBurstTriggered: boolean;
  resetShards: () => void;
}

const STAGE_STUB_LEVEL_MAP: Record<DragonEvolutionStage, number> = {
  filhote: 1,
  jovem: 15,
  adulto: 25,
  ancestral: 35,
  lendario: 45,
};

const STAGE_HOLDER_SCALE_MAP: Record<DragonEvolutionStage, number> = {
  filhote: 1.0,
  jovem: 0.9,
  adulto: 0.78,
  ancestral: 0.68,
  lendario: 0.6,
};

const STAGE_CAMERA_Z_MAP: Record<DragonEvolutionStage, number> = {
  filhote: 4.9,
  jovem: 5.25,
  adulto: 5.55,
  ancestral: 5.9,
  lendario: 6.2,
};

export function DragonStage3D({
  dragonId,
  mode,
  evolutionStage = 'filhote',
  lockedEggPreview = false,
  roarNonce = 0,
  bondNonce = 0,
  performanceMode = 'auto',
  skinTint = null,
  onHatchRevealed,
  className = '',
}: DragonStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onRevealedRef = useRef(onHatchRevealed);
  onRevealedRef.current = onHatchRevealed;
  const runtimeRef = useRef<DragonStageRuntime | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [fallbackImgFailed, setFallbackImgFailed] = useState(false);
  const initialPropsRef = useRef({
    dragonId,
    mode,
    evolutionStage,
    lockedEggPreview,
  });

  useEffect(() => {
    setFallbackImgFailed(false);
  }, [dragonId]);

  const actionTriggerRef = useRef<{
    roar: () => void;
    bond: () => void;
  }>({
    roar: () => {
      const rt = runtimeRef.current;
      if (!rt?.activeDragonRig) return;
      rt.activeDragonRig.triggerFireBreath?.(1.75);
      rt.elementalFx?.burst(1.4);
      rt.roarZoomTimer = 1.4;
      rt.shockTimer = 0.75;
    },
    bond: () => {
      const rt = runtimeRef.current;
      if (!rt) return;
      rt.bondTimer = 1.5;
      rt.shockTimer = 0.85;
      if (rt.activeDragonRig) {
        rt.elementalFx?.burst(1.0);
        if (rt.activeDragonRig.triggerInteract) {
          rt.activeDragonRig.triggerInteract();
        } else {
          rt.activeDragonRig.triggerFireBreath?.(0.75);
        }
      }
    },
  });

  useEffect(() => {
    if (roarNonce > 0) {
      actionTriggerRef.current.roar();
    }
  }, [roarNonce]);

  useEffect(() => {
    if (bondNonce > 0) {
      actionTriggerRef.current.bond();
    }
  }, [bondNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setWebglFailed(false);
    const init = initialPropsRef.current;
    const def = DRAGON_EGG_MAP[init.dragonId];
    const isSoftwareGl = isSoftwareWebGL();
    const ecoStage = isSoftwareGl || isEcoPerformanceMode(performanceMode);

    const width = Math.max(120, container.clientWidth || 360);
    const height = Math.max(120, container.clientHeight || 280);

    const isMobileViewport =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 920);
    const getTargetDpr = () =>
      ecoStage ? Math.min(window.devicePixelRatio || 1, 1) : Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.5 : 2);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !ecoStage,
        alpha: true,
        powerPreference: isMobileViewport ? 'default' : 'high-performance',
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

    renderer.setPixelRatio(getTargetDpr());
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !ecoStage;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    glbAssetManager.configureRenderer(renderer);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const initialAspect = width / height;
    const camera = new THREE.PerspectiveCamera(40, initialAspect, 0.1, 60);
    camera.position.set(0, 1.95, 5.2);
    camera.lookAt(0, 1.15, 0);

    const hemiLight = new THREE.HemisphereLight(0xcbd5ff, 0x160f24, 1.1);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.25);
    keyLight.position.set(3.6, 5.6, 4.2);
    keyLight.castShadow = !ecoStage;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const primaryColor = new THREE.Color(def.primaryColor);
    const glowColor = new THREE.Color(def.glowColor);

    const rimLight = new THREE.DirectionalLight(glowColor, 2.25);
    rimLight.position.set(-3.2, 3.0, -3.2);
    scene.add(rimLight);

    // Secondary opposing rim light to catch scale ridges along both wings
    const backFillRimLight = new THREE.DirectionalLight(
      primaryColor.clone().lerp(new THREE.Color(0xfef3c7), 0.35),
      1.25
    );
    backFillRimLight.position.set(3.2, 2.4, -2.8);
    scene.add(backFillRimLight);

    const altarLight = new THREE.PointLight(primaryColor, 3.1, 10, 1.55);
    altarLight.position.set(0, 0.9, 0.4);
    scene.add(altarLight);

    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      ownedGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      ownedMats.push(m);
      return m;
    };

    const textures = createProceduralTexturePack(
      def.regionId,
      Math.min(8, renderer.capabilities.getMaxAnisotropy()),
      ecoStage ? 'mobile_eco' : 'high'
    );
    const modelFactory = new ModelFactory3D(textures, !isSoftwareGl, false);

    const turntable = new THREE.Group();
    scene.add(turntable);

    // Sculpted Runic Stone Pedestal with glowing elemental fissures
    const { colorMap: pedColMap, emissiveMap: pedEmMap } = createRunicPedestalTextures(
      def.primaryColor,
      def.glowColor
    );
    const pedestalGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, -0.34),
          new THREE.Vector2(1.78, -0.34),
          new THREE.Vector2(1.74, -0.22),
          new THREE.Vector2(1.56, -0.16),
          new THREE.Vector2(1.48, -0.06),
          new THREE.Vector2(1.58, -0.02),
          new THREE.Vector2(1.52, 0.02),
          new THREE.Vector2(0, 0.02),
        ],
        28
      )
    );
    const pedestalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e162e,
        roughness: 0.72,
        metalness: 0.25,
      })
    );
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.receiveShadow = true;
    turntable.add(pedestal);

    // Top carved stone dais cap carrying the glowing elemental fissures & runes
    const pedestalTopGeo = trackGeo(new THREE.CircleGeometry(1.46, 40));
    pedestalTopGeo.rotateX(-Math.PI / 2);
    const pedestalTopMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: pedColMap,
        emissive: glowColor,
        emissiveMap: pedEmMap,
        emissiveIntensity: 1.45,
        roughness: 0.58,
        metalness: 0.28,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const pedestalTop = new THREE.Mesh(pedestalTopGeo, pedestalTopMat);
    pedestalTop.position.y = 0.024;
    pedestalTop.receiveShadow = true;
    turntable.add(pedestalTop);

    // Glowing waist fissure band around the stone pedestal
    const pedestalTrimGeo = trackGeo(new THREE.TorusGeometry(1.5, 0.028, 8, 40));
    pedestalTrimGeo.rotateX(Math.PI / 2);
    const pedestalTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: primaryColor,
        emissive: glowColor,
        emissiveIntensity: 1.6,
        roughness: 0.22,
        metalness: 0.65,
      })
    );
    const pedestalTrim = new THREE.Mesh(pedestalTrimGeo, pedestalTrimMat);
    pedestalTrim.position.y = -0.14;
    turntable.add(pedestalTrim);

    const runeRingGeo = trackGeo(new THREE.RingGeometry(1.06, 1.24, 40));
    runeRingGeo.rotateX(-Math.PI / 2);
    const runeRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const runeRing = new THREE.Mesh(runeRingGeo, runeRingMat);
    runeRing.position.y = 0.032;
    turntable.add(runeRing);

    // Translucent vertical Runic Halo Ring framing the dragon behind the pedestal
    const backHaloTex = createRunicHaloTexture();
    const backHaloGeo = trackGeo(new THREE.PlaneGeometry(3.85, 3.85));
    const backHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: backHaloTex,
        color: glowColor,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const backHalo = new THREE.Mesh(backHaloGeo, backHaloMat);
    backHalo.position.set(0, 1.48, -1.65);
    scene.add(backHalo);

    const eggGroup = new THREE.Group();
    eggGroup.position.set(0, 0.92, 0);
    const { colorMap: eggColMap, emissiveMap: eggEmMap } = createEggTextures(
      def.primaryColor,
      def.secondaryColor,
      def.glowColor
    );
    eggColMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const eggGeo = trackGeo(createEggLatheGeometry());
    const eggMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: eggColMap,
        emissive: glowColor,
        emissiveMap: eggEmMap,
        emissiveIntensity: init.mode === 'hatch' ? 1.2 : 0.85,
        roughness: 0.28,
        metalness: 0.36,
      })
    );
    const eggMesh = new THREE.Mesh(eggGeo, eggMat);
    eggMesh.castShadow = !isSoftwareGl;
    eggGroup.add(eggMesh);

    const eggBaseCollarGeo = trackGeo(new THREE.TorusGeometry(0.42, 0.07, 10, 24));
    eggBaseCollarGeo.rotateX(Math.PI / 2);
    const eggBaseCollarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2f52,
        roughness: 0.35,
        metalness: 0.72,
      })
    );
    const eggCollar = new THREE.Mesh(eggBaseCollarGeo, eggBaseCollarMat);
    eggCollar.position.y = -0.68;
    eggGroup.add(eggCollar);
    eggGroup.visible = init.mode === 'hatch' || init.lockedEggPreview;
    turntable.add(eggGroup);

    const shards: ShellShard[] = [];
    const shardGroup = new THREE.Group();
    shardGroup.visible = false;
    turntable.add(shardGroup);

    const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));
    const shardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: primaryColor,
        emissive: glowColor,
        emissiveIntensity: 0.7,
        roughness: 0.35,
        metalness: 0.45,
        transparent: true,
        opacity: 1,
      })
    );
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(shardGeo, shardMat);
      m.scale.set(1.2, 0.55, 0.9);
      shardGroup.add(m);
      shards.push({
        mesh: m,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 4.5 + (i % 5),
        ry: 3.2 + (i % 4),
      });
    }

    const resetShards = () => {
      for (let i = 0; i < shards.length; i++) {
        const angle = (i / shards.length) * Math.PI * 2;
        const elev = (i % 3) * 0.35 + 0.15;
        const sh = shards[i];
        sh.mesh.position.set(
          Math.cos(angle) * 0.25,
          0.95 + (i % 4) * 0.12,
          Math.sin(angle) * 0.25
        );
        sh.mesh.rotation.set(0, 0, 0);
        sh.vx = Math.cos(angle) * (2.6 + (i % 3) * 0.8);
        sh.vy = 2.2 + elev * 3.1;
        sh.vz = Math.sin(angle) * (2.6 + (i % 3) * 0.8);
      }
      shardMat.opacity = 1;
      shardGroup.visible = false;
    };
    resetShards();

    const shockGeo = trackGeo(new THREE.RingGeometry(0.35, 0.52, 36));
    shockGeo.rotateX(-Math.PI / 2);
    const shockMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const shockMesh = new THREE.Mesh(shockGeo, shockMat);
    shockMesh.position.y = 0.22;
    shockMesh.visible = false;
    turntable.add(shockMesh);

    const dragonHolder = new THREE.Group();
    dragonHolder.position.set(0, -0.15, 0);
    turntable.add(dragonHolder);

    const EMBER_COUNT = isSoftwareGl ? 24 : 46;
    const emberPos = new Float32Array(EMBER_COUNT * 3);
    const emberSeed = new Float32Array(EMBER_COUNT);
    for (let i = 0; i < EMBER_COUNT; i++) {
      emberSeed[i] = (i / EMBER_COUNT) * Math.PI * 2;
    }
    const emberGeo = trackGeo(new THREE.BufferGeometry());
    const emberAttr = new THREE.BufferAttribute(emberPos, 3);
    emberGeo.setAttribute('position', emberAttr);
    const emberSpriteTex = createSoftParticleSprite();
    const emberMat = trackMat(
      new THREE.PointsMaterial({
        map: emberSpriteTex,
        size: 0.24,
        color: glowColor,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const embers = new THREE.Points(emberGeo, emberMat);
    scene.add(embers);

    const initStage: DragonEvolutionStage =
      init.mode === 'hatch' ? 'filhote' : init.evolutionStage;

    const runtime: DragonStageRuntime = {
      renderer,
      scene,
      camera,
      altarLight,
      rimLight,
      backFillRimLight,
      pedestalTopMat,
      pedestalColorMap: pedColMap,
      pedestalEmissiveMap: pedEmMap,
      pedestalTrimMat,
      runeRingMat,
      backHaloMat,
      eggGroup,
      eggMat,
      eggColorMap: eggColMap,
      eggEmissiveMap: eggEmMap,
      shardGroup,
      shardMat,
      shards,
      shockMesh,
      shockMat,
      emberMat,
      dragonHolder,
      modelFactory,
      isSoftwareGl,
      activeDragonRig: null,
      elementalFx: null,
      fxDragonId: init.dragonId,
      dragonStub: createStubDragonEntity(init.dragonId, STAGE_STUB_LEVEL_MAP[initStage] ?? 1),
      mode: init.mode,
      effectiveStage: initStage,
      lockedEggPreview: init.lockedEggPreview,
      baseHolderScale: STAGE_HOLDER_SCALE_MAP[initStage] ?? 0.9,
      baseCamZ: init.lockedEggPreview ? 5.1 : STAGE_CAMERA_Z_MAP[initStage] ?? 5.25,
      aspectRatio: initialAspect,
      elapsed: 0,
      bondTimer: 0,
      roarZoomTimer: 0,
      shockTimer: 0,
      hatchRevealedNotified: false,
      hatchBurstTriggered: false,
      resetShards,
    };
    runtimeRef.current = runtime;

    let isDragging = false;
    let lastPointerX = 0;
    let targetYaw = 0.25;
    let currentYaw = 0.25;

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      lastPointerX = ev.clientX;
      try {
        renderer?.domElement.setPointerCapture(ev.pointerId);
      } catch {
        // ignore pointer capture failure
      }
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (!isDragging) return;
      const dx = ev.clientX - lastPointerX;
      lastPointerX = ev.clientX;
      targetYaw += dx * 0.011;
    };
    const onPointerUp = (ev: PointerEvent) => {
      isDragging = false;
      try {
        if (renderer?.domElement.hasPointerCapture(ev.pointerId)) {
          renderer.domElement.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // ignore if already released
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const syncSize = (wRaw: number, hRaw: number) => {
      if (!renderer) return;
      const w = Math.max(120, Math.floor(wRaw));
      const h = Math.max(120, Math.floor(hRaw));
      renderer.setPixelRatio(getTargetDpr());
      runtime.aspectRatio = w / h;
      camera.aspect = runtime.aspectRatio;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              syncSize(entry.contentRect.width, entry.contentRect.height);
            }
          })
        : null;
    resizeObserver?.observe(container);

    let disposed = false;
    let contextLost = false;
    let frameId = 0;
    let timeoutId = 0;
    let lastTs = performance.now();

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
      syncSize(container.clientWidth || width, container.clientHeight || height);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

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
          const state = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.SIGNALED;
          if (state === gl2.UNSIGNALED) {
            timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 5);
      } else {
        timeoutId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed || !renderer) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      if (contextLost || (typeof document !== 'undefined' && document.hidden)) {
        frameId = requestAnimationFrame(tick);
        return;
      }

      runtime.elapsed += dt;
      const elapsed = runtime.elapsed;

      if (!isDragging) {
        targetYaw += dt * (runtime.mode === 'hatch' ? 0.42 : 0.28);
      }
      currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 8, dt);
      turntable.rotation.y = currentYaw;
      runeRing.rotation.z = elapsed * 0.55;
      backHalo.rotation.z = -elapsed * 0.12;
      backHaloMat.opacity = 0.22 + Math.sin(elapsed * 1.9) * 0.06;
      pedestalTopMat.emissiveIntensity = 1.32 + Math.sin(elapsed * 2.4) * 0.22;

      if (runtime.mode === 'hatch') {
        if (elapsed < 1.45) {
          const p = elapsed / 1.45;
          const shakeAmp = 0.02 + p * p * 0.14;
          eggGroup.position.x = Math.sin(elapsed * 48) * shakeAmp;
          eggGroup.position.z = Math.cos(elapsed * 42) * shakeAmp;
          eggGroup.position.y = 0.92 + Math.sin(elapsed * 6) * 0.06 + p * 0.24;
          eggGroup.rotation.z = Math.sin(elapsed * 38) * (0.04 + p * 0.22);
          eggMat.emissiveIntensity = 1.0 + p * p * 4.5;
          altarLight.intensity = 2.6 + p * 5.0;
        } else {
          if (!runtime.hatchBurstTriggered) {
            runtime.hatchBurstTriggered = true;
            eggGroup.visible = false;
            shardGroup.visible = true;
            runtime.shockTimer = 0.9;
            if (runtime.activeDragonRig) {
              dragonHolder.visible = true;
              runtime.activeDragonRig.triggerFireBreath?.(2.0);
              runtime.elementalFx?.burst(1.8);
            }
          }

          const burstT = elapsed - 1.45;
          if (burstT < 1.35) {
            for (let i = 0; i < shards.length; i++) {
              const sh = shards[i];
              sh.mesh.position.x += sh.vx * dt;
              sh.mesh.position.y += sh.vy * dt;
              sh.mesh.position.z += sh.vz * dt;
              sh.vy -= 7.8 * dt;
              sh.mesh.rotation.x += sh.rx * dt;
              sh.mesh.rotation.y += sh.ry * dt;
            }
            shardMat.opacity = Math.max(0, 1 - burstT / 1.25);
          } else {
            shardGroup.visible = false;
          }

          const nextScale = THREE.MathUtils.damp(
            dragonHolder.scale.x,
            runtime.baseHolderScale,
            5.5,
            dt
          );
          dragonHolder.scale.setScalar(nextScale);
          dragonHolder.position.y = THREE.MathUtils.damp(dragonHolder.position.y, -0.15, 4.5, dt);
          altarLight.intensity = THREE.MathUtils.damp(altarLight.intensity, 3.2, 4, dt);

          if (!runtime.hatchRevealedNotified && burstT >= 0.65) {
            runtime.hatchRevealedNotified = true;
            onRevealedRef.current?.();
          }
        }
      } else if (runtime.lockedEggPreview) {
        eggGroup.position.x = 0;
        eggGroup.position.z = 0;
        eggGroup.position.y = 0.94 + Math.sin(elapsed * 2.2) * 0.08;
        eggGroup.rotation.y = elapsed * 0.45;
        eggGroup.rotation.z = 0;
        eggMat.emissiveIntensity = 0.75 + Math.sin(elapsed * 3.0) * 0.25;
      }

      if (runtime.bondTimer > 0) {
        runtime.bondTimer = Math.max(0, runtime.bondTimer - dt);
        const progress = 1 - runtime.bondTimer / 1.5;
        dragonHolder.position.y = -0.15 + Math.sin(progress * Math.PI) * 0.42;
        dragonHolder.rotation.y = Math.sin(progress * Math.PI * 2) * 0.65;
      } else if (runtime.mode === 'showcase') {
        dragonHolder.position.y = THREE.MathUtils.damp(dragonHolder.position.y, -0.15, 6, dt);
        dragonHolder.rotation.y = THREE.MathUtils.damp(dragonHolder.rotation.y, 0, 6, dt);
        dragonHolder.scale.setScalar(
          THREE.MathUtils.damp(dragonHolder.scale.x, runtime.baseHolderScale, 8, dt)
        );
      }

      if (runtime.roarZoomTimer > 0) {
        runtime.roarZoomTimer = Math.max(0, runtime.roarZoomTimer - dt);
      }

      // Responsive horizontal framing for narrow mobile viewports so wings never clip
      const narrowBoost = runtime.aspectRatio < 1.25 ? (1.25 - runtime.aspectRatio) * 1.45 : 0;
      const baseZ = runtime.baseCamZ + narrowBoost;
      const targetCamZ =
        runtime.roarZoomTimer > 0
          ? Math.max(4.4, baseZ - 0.55)
          : runtime.mode === 'hatch' && elapsed < 1.45
            ? 4.6
            : baseZ;
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 5, dt);
      camera.lookAt(0, 1.05, 0);

      if (runtime.shockTimer > 0) {
        runtime.shockTimer = Math.max(0, runtime.shockTimer - dt);
        const sp = 1 - runtime.shockTimer / 0.9;
        shockMesh.visible = true;
        shockMesh.scale.setScalar(0.8 + sp * 4.4);
        shockMat.opacity = Math.max(0, (1 - sp) * 0.85);
      } else {
        shockMesh.visible = false;
      }

      if (runtime.activeDragonRig && dragonHolder.visible) {
        runtime.activeDragonRig.lod?.update(camera);
        runtime.activeDragonRig.update(runtime.dragonStub, elapsed, dt);
        runtime.elementalFx?.update(dt);
      }

      const arr = emberAttr.array as Float32Array;
      const isCharging = runtime.mode === 'hatch' && elapsed < 1.45;
      for (let i = 0; i < EMBER_COUNT; i++) {
        const idx = i * 3;
        const seed = emberSeed[i];
        const speed = isCharging ? 3.4 : runtime.bondTimer > 0 ? 2.8 : 1.1;
        const ang = seed + elapsed * speed;
        const rad = isCharging
          ? Math.max(0.25, 2.2 - (elapsed / 1.45) * 1.55 + (i % 3) * 0.18)
          : 1.05 + (i % 5) * 0.24;
        const yLoop = ((elapsed * (isCharging ? 0.9 : 0.45) + i * 0.21) % 2.4) + 0.15;
        arr[idx] = Math.cos(ang) * rad;
        arr[idx + 1] = yLoop;
        arr[idx + 2] = Math.sin(ang) * rad;
      }
      emberAttr.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timeoutId);
      resizeObserver?.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer?.domElement.removeEventListener('pointermove', onPointerMove);
      renderer?.domElement.removeEventListener('pointerup', onPointerUp);
      renderer?.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer?.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer?.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      runtimeRef.current = null;
      if (runtime.elementalFx) {
        dragonHolder.remove(runtime.elementalFx.group);
        runtime.elementalFx.dispose();
        runtime.elementalFx = null;
      }
      if (runtime.activeDragonRig) {
        dragonHolder.remove(runtime.activeDragonRig.root);
        runtime.activeDragonRig.dispose();
        runtime.activeDragonRig = null;
      }
      runtime.eggColorMap.dispose();
      runtime.eggEmissiveMap.dispose();
      runtime.pedestalColorMap.dispose();
      runtime.pedestalEmissiveMap.dispose();
      backHaloTex.dispose();
      emberSpriteTex.dispose();
      modelFactory.dispose();
      textures.dispose();
      envTarget.dispose();
      hemiLight.dispose();
      keyLight.shadow.map?.dispose();
      keyLight.dispose();
      rimLight.dispose();
      backFillRimLight.dispose();
      altarLight.dispose();
      scene.environment = null;
      scene.clear();
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      renderer?.renderLists?.dispose?.();
      renderer?.dispose();
      if (renderer && !contextLost) {
        try {
          renderer.forceContextLoss();
        } catch {
          // Ignora se contexto já foi liberado pelo navegador
        }
      }
      if (renderer && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;

    const def = DRAGON_EGG_MAP[dragonId];
    const effectiveStage: DragonEvolutionStage = mode === 'hatch' ? 'filhote' : evolutionStage;

    if (runtime.elementalFx) {
      runtime.dragonHolder.remove(runtime.elementalFx.group);
      runtime.elementalFx.dispose();
      runtime.elementalFx = null;
    }
    if (runtime.activeDragonRig) {
      runtime.dragonHolder.remove(runtime.activeDragonRig.root);
      runtime.activeDragonRig.dispose();
      runtime.activeDragonRig = null;
    }

    const nextPrimary = new THREE.Color(def.primaryColor);
    const nextGlow = new THREE.Color(def.glowColor);
    runtime.rimLight.color.copy(nextGlow);
    runtime.backFillRimLight.color.copy(
      nextPrimary.clone().lerp(new THREE.Color(0xfef3c7), 0.35)
    );
    runtime.altarLight.color.copy(nextPrimary);
    runtime.altarLight.intensity = 3.1;
    runtime.runeRingMat.color.copy(nextGlow);
    runtime.backHaloMat.color.copy(nextGlow);
    runtime.pedestalTrimMat.color.copy(nextPrimary);
    runtime.pedestalTrimMat.emissive.copy(nextGlow);
    runtime.shockMat.color.copy(nextGlow);
    runtime.emberMat.color.copy(nextGlow);
    runtime.shardMat.color.copy(nextPrimary);
    runtime.shardMat.emissive.copy(nextGlow);

    const { colorMap: nextPedColMap, emissiveMap: nextPedEmMap } = createRunicPedestalTextures(
      def.primaryColor,
      def.glowColor
    );
    const prevPedCol = runtime.pedestalColorMap;
    const prevPedEm = runtime.pedestalEmissiveMap;
    runtime.pedestalColorMap = nextPedColMap;
    runtime.pedestalEmissiveMap = nextPedEmMap;
    runtime.pedestalTopMat.map = nextPedColMap;
    runtime.pedestalTopMat.emissive.copy(nextGlow);
    runtime.pedestalTopMat.emissiveMap = nextPedEmMap;
    runtime.pedestalTopMat.needsUpdate = true;
    prevPedCol.dispose();
    prevPedEm.dispose();

    const { colorMap: nextEggColMap, emissiveMap: nextEggEmMap } = createEggTextures(
      def.primaryColor,
      def.secondaryColor,
      def.glowColor
    );
    nextEggColMap.anisotropy = Math.min(8, runtime.renderer.capabilities.getMaxAnisotropy());

    const prevEggColMap = runtime.eggColorMap;
    const prevEggEmMap = runtime.eggEmissiveMap;
    runtime.eggColorMap = nextEggColMap;
    runtime.eggEmissiveMap = nextEggEmMap;
    runtime.eggMat.map = nextEggColMap;
    runtime.eggMat.emissive.copy(nextGlow);
    runtime.eggMat.emissiveMap = nextEggEmMap;
    runtime.eggMat.emissiveIntensity = mode === 'hatch' ? 1.2 : 0.85;
    runtime.eggMat.needsUpdate = true;
    prevEggColMap.dispose();
    prevEggEmMap.dispose();

    runtime.eggGroup.position.set(0, 0.92, 0);
    runtime.eggGroup.rotation.set(0, 0, 0);
    runtime.eggGroup.visible = mode === 'hatch' || lockedEggPreview;
    runtime.resetShards();

    runtime.mode = mode;
    runtime.effectiveStage = effectiveStage;
    runtime.lockedEggPreview = lockedEggPreview;
    runtime.baseHolderScale = STAGE_HOLDER_SCALE_MAP[effectiveStage] ?? 0.9;
    runtime.baseCamZ = lockedEggPreview ? 5.1 : STAGE_CAMERA_Z_MAP[effectiveStage] ?? 5.25;
    runtime.camera.position.z = runtime.baseCamZ;
    runtime.elapsed = 0;
    runtime.bondTimer = 0;
    runtime.roarZoomTimer = 0;
    runtime.shockTimer = 0;
    runtime.hatchRevealedNotified = false;
    runtime.hatchBurstTriggered = false;
    runtime.dragonStub = createStubDragonEntity(dragonId, STAGE_STUB_LEVEL_MAP[effectiveStage] ?? 1);

    if (!lockedEggPreview) {
      void runtime.modelFactory.preloadSceneGlbModels('kael', [], [], dragonId, effectiveStage);
      const nextRig = runtime.modelFactory.createCompanionDragonRig(
        dragonId,
        effectiveStage,
        () => {
          if (skinTint) applySkinTintToModel(nextRig.root, skinTint);
        }
      );
      if (skinTint) applySkinTintToModel(nextRig.root, skinTint);
      nextRig.root.traverse((obj) => {
        if (
          obj.name === 'dragonGroundShadow' ||
          obj.name === 'dragonGroundAura' ||
          obj.userData?.isGroundShadow === true
        ) {
          obj.visible = false;
        }
      });
      nextRig.update(runtime.dragonStub, 0.016, 0.016);
      runtime.dragonHolder.position.set(0, -0.15, 0);
      runtime.dragonHolder.rotation.set(0, 0, 0);
      runtime.dragonHolder.add(nextRig.root);
      runtime.activeDragonRig = nextRig;
      // Efeitos elementais da raça (brasas/flocos/sombra/pólen/luz),
      // respeitando o preset gráfico; software GL cai para eco.
      runtime.fxDragonId = dragonId;
      runtime.elementalFx = new DragonElementalFx(
        dragonId,
        runtime.isSoftwareGl ? 'mobile_eco' : performanceMode
      );
      runtime.dragonHolder.add(runtime.elementalFx.group);
      if (mode === 'hatch') {
        runtime.dragonHolder.visible = false;
        runtime.dragonHolder.scale.setScalar(0.05);
      } else {
        runtime.dragonHolder.visible = true;
        runtime.dragonHolder.scale.setScalar(runtime.baseHolderScale);
      }
    } else {
      runtime.dragonHolder.visible = false;
    }

    if (!runtime.isSoftwareGl) {
      try {
        runtime.renderer.compile(runtime.scene, runtime.camera);
      } catch {
        // Ignore transient compile error if context unavailable
      }
    }
    // skinTint entra pelas cores (primitivas): objeto novo a cada render
    // não pode reconstruir o dragão do palco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragonId, mode, evolutionStage, lockedEggPreview, performanceMode, skinTint?.primaryColor, skinTint?.accentColor]);

  const def = DRAGON_EGG_MAP[dragonId];

  if (webglFailed) {
    return (
      <div
        className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-[#080610] ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 45%, ${def.primaryColor}33 0%, #0A0714 72%)`,
        }}
        aria-label={`Visualização do dragão ${def.dragonName}`}
      >
        {!fallbackImgFailed ? (
          <img
            src={def.dragonImageUrl}
            alt={`Dragão ${def.dragonName}`}
            referrerPolicy="no-referrer"
            onError={() => setFallbackImgFailed(true)}
            className="max-h-[82%] max-w-[82%] object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 px-4 text-center">
            <div
              className="w-20 h-20 rounded-full border-2 flex items-center justify-center font-display text-3xl font-extrabold"
              style={{
                borderColor: def.glowColor,
                backgroundColor: `${def.primaryColor}28`,
                color: def.glowColor,
              }}
            >
              {def.dragonName[0]}
            </div>
            <div className="font-display text-sm font-bold text-amber-100 tracking-wider">
              {def.dragonName}
            </div>
            <div className="text-[11px] text-slate-400">{def.elementLabel}</div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full select-none cursor-grab active:cursor-grabbing ${className}`}
      aria-label={`Visualização 3D do dragão ${def.dragonName}`}
    />
  );
}
