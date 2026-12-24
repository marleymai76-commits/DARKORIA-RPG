import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DRAGON_EGG_MAP, getDragonEvolutionStage } from '../data/dragons';
import { HERO_MAP } from '../data/heroes';
import type { CompanionDragonEntity, PlayerEntity } from '../game/engine';
import { AdaptiveMobileScaler, computeResponsiveDpr } from '../game/three/adaptiveQuality';
import { EXTERNAL_GLB_ENABLED, glbAssetManager } from '../game/three/glbAssetManager';
import type { HeroShowcaseAction } from '../game/three/kaelAAA';
import {
  createProceduralTexturePack,
  optimizeGroupMaterialsForMobile,
} from '../game/three/materials';
import {
  ensureModelManifestSynced,
  isManifestAssetAvailable,
  resolveDragonManifestKey,
} from '../game/three/modelManifest3d';
import {
  CompanionDragonRig3D,
  HeroRig3D,
  ModelFactory3D,
} from '../game/three/models3d';
import type { HeroVisualLoadout } from '../game/three/realisticAnatomy3d';
import {
  isSoftwareWebGL,
  resolvePerformancePreset,
} from '../game/three/webglCapability';
import { DragonId, GameSettings, HeroId } from '../types/game';
import { HeroAvatar } from './HeroAvatar';
import type { LobbySpinState } from './lobbySpinGesture';
const darkoriaCleanLobbyBg = '/assets/images/darkoria_lobby_clean_bg_1797958429542.webp';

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
  /**
   * Rotação controlada de fora (gesto "girar" do lobby híbrido arte↔3D):
   * quando presente, o turntable segue este estado (arrasto + inércia),
   * permitindo que o gesto comece sobre a arte pintada e continue sem
   * interrupção quando a cena 3D monta. Sem ele, vale o arrasto interno.
   */
  externalSpinRef?: React.RefObject<LobbySpinState | null>;
  /** Avisado a cada interação de giro (down/move/up) — ex.: resetar o
   *  temporizador de retorno automático para a arte pintada. */
  onSpinInteract?: () => void;
}

type QualityTier = 'high' | 'balanced' | 'mobile_eco';

const IDLE_CYCLE_ACTIONS: HeroShowcaseAction[] = ['idle'];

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
 * Generates an emissive vertical Norse/Gothic rune glyph texture for flanking cathedral pillars.
 */
function createPillarRuneTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = '#ff5a2b';
  ctx.shadowColor = '#ff2a14';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const glyphs = [
    (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 22);
      ctx.lineTo(cx, cy + 22);
      ctx.moveTo(cx - 14, cy - 12);
      ctx.lineTo(cx + 14, cy + 12);
      ctx.moveTo(cx + 14, cy - 12);
      ctx.lineTo(cx - 14, cy + 12);
      ctx.stroke();
    },
    (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 22);
      ctx.lineTo(cx - 12, cy + 22);
      ctx.moveTo(cx - 12, cy - 20);
      ctx.lineTo(cx + 14, cy - 4);
      ctx.lineTo(cx - 12, cy + 10);
      ctx.stroke();
    },
    (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 22);
      ctx.lineTo(cx, cy + 22);
      ctx.moveTo(cx - 15, cy - 4);
      ctx.lineTo(cx, cy - 20);
      ctx.lineTo(cx + 15, cy - 4);
      ctx.stroke();
    },
    (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 20);
      ctx.lineTo(cx + 12, cy);
      ctx.lineTo(cx - 12, cy + 20);
      ctx.moveTo(cx + 12, cy - 20);
      ctx.lineTo(cx - 12, cy);
      ctx.lineTo(cx + 12, cy + 20);
      ctx.stroke();
    },
  ];

  for (let i = 0; i < 6; i++) {
    glyphs[i % glyphs.length](w * 0.5, 48 + i * 82);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a deep blood-crimson stained-glass rose/lancet texture with dark Gothic vignette edges
 * so the cathedral backdrop never appears like a flat pink/red cutout.
 */
function createStainedGlassVignetteTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, 12, w * 0.5, h * 0.5, h * 0.54);
  grad.addColorStop(0, '#9f1239');
  grad.addColorStop(0.45, '#580a1c');
  grad.addColorStop(0.78, '#24050e');
  grad.addColorStop(1, '#08050a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(12, 8, 14, 0.78)';
  ctx.lineWidth = 4;
  for (let r = 36; r <= 150; r += 36) {
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.44, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.44);
    ctx.lineTo(w * 0.5 + Math.cos(a) * 165, h * 0.44 + Math.sin(a) * 165);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an organic multi-lobe volumetric fog puff texture for creeping cathedral mist.
 */
function createMistPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const lobes = [
    { x: 0.5, y: 0.52, r: 0.44, a: 0.38 },
    { x: 0.34, y: 0.55, r: 0.3, a: 0.28 },
    { x: 0.66, y: 0.5, r: 0.31, a: 0.26 },
    { x: 0.48, y: 0.38, r: 0.26, a: 0.22 },
  ];
  for (let i = 0; i < lobes.length; i++) {
    const l = lobes[i];
    const cx = size * l.x;
    const cy = size * l.y;
    const rad = size * l.r;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    g.addColorStop(0, `rgba(255, 255, 255, ${l.a})`);
    g.addColorStop(0.5, `rgba(230, 240, 255, ${l.a * 0.45})`);
    g.addColorStop(1, 'rgba(200, 220, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a perched stone Gothic gargoyle statue flanking the cathedral arch.
 */
function buildColumnGargoyle(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  stoneMat: THREE.Material,
  side: -1 | 1,
  castShadows: boolean
): THREE.Group {
  const g = new THREE.Group();

  // Carved stone corbel pedestal
  const corbelGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.34),
        new THREE.Vector2(0.11, -0.26),
        new THREE.Vector2(0.2, -0.14),
        new THREE.Vector2(0.3, -0.02),
        new THREE.Vector2(0.28, 0.02),
      ],
      10
    )
  );
  const corbel = new THREE.Mesh(corbelGeo, stoneMat);
  g.add(corbel);

  // Sculpted hunched stone gargoyle torso (ribbed Lathe chest + spinal crest)
  const torsoGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.08, -0.14),
        new THREE.Vector2(0.13, -0.04),
        new THREE.Vector2(0.175, 0.08),
        new THREE.Vector2(0.15, 0.17),
        new THREE.Vector2(0.075, 0.22),
      ],
      12
    )
  );
  const torso = new THREE.Mesh(torsoGeo, stoneMat);
  torso.position.set(0, 0.16, 0.02);
  torso.scale.set(0.92, 1, 1.08);
  torso.rotation.x = 0.34;
  torso.castShadow = castShadows;
  g.add(torso);

  // Contoured gargoyle skull & projecting snout (curved Extrude profile)
  const skullShape = new THREE.Shape();
  skullShape.moveTo(-0.08, -0.06);
  skullShape.lineTo(0.08, -0.06);
  skullShape.lineTo(0.11, 0.02);
  skullShape.lineTo(0.06, 0.09);
  skullShape.lineTo(-0.06, 0.09);
  skullShape.lineTo(-0.11, 0.02);
  skullShape.closePath();
  const skullGeo = trackGeo(
    new THREE.ExtrudeGeometry(skullShape, {
      depth: 0.15,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    })
  );
  skullGeo.center();
  const head = new THREE.Mesh(skullGeo, stoneMat);
  head.position.set(0, 0.37, 0.14);
  head.rotation.x = 0.26;
  g.add(head);

  // Curved swept stone horns via TubeGeometry
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.02, 0.06, -0.04),
    new THREE.Vector3(0.055, 0.13, -0.09),
  ]);
  const hornGeo = trackGeo(new THREE.TubeGeometry(hornCurve, 6, 0.02, 6, false));
  for (const hs of [-1, 1] as const) {
    const horn = new THREE.Mesh(hornGeo, stoneMat);
    horn.position.set(hs * 0.06, 0.43, 0.08);
    horn.scale.x = hs;
    g.add(horn);
  }

  // Clawed perched forelimbs
  const limbGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.036, 0),
        new THREE.Vector2(0.028, 0.09),
        new THREE.Vector2(0.042, 0.18),
      ],
      8
    )
  );
  for (const ls of [-1, 1] as const) {
    const arm = new THREE.Mesh(limbGeo, stoneMat);
    arm.position.set(ls * 0.13, 0.03, 0.14);
    arm.rotation.x = -0.35;
    g.add(arm);
  }

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.22, 0.34, 0.42, 0.26);
  wingShape.lineTo(0.32, -0.06);
  wingShape.lineTo(0.16, 0.02);
  wingShape.closePath();
  const wingGeo = trackGeo(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 1,
    })
  );
  for (const ws of [-1, 1] as const) {
    const wing = new THREE.Mesh(wingGeo, stoneMat);
    wing.position.set(ws * 0.08, 0.22, -0.06);
    wing.scale.x = ws;
    wing.rotation.y = ws * -0.35;
    wing.rotation.z = ws * 0.22;
    g.add(wing);
  }

  g.rotation.y = side * -0.22;
  return g;
}

/**
 * Builds an ornate Gothic sanctuary weapon armory rack (forged iron shelves + gleaming dark-fantasy blades)
 * flanking the right wing of the cathedral hall using beveled gothic stonework and forged blades (zero BoxGeometry).
 */
function buildSanctuaryArmoryRack(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  stoneMat: THREE.Material,
  ironMat: THREE.Material,
  goldMat: THREE.Material,
  bladeMat: THREE.Material,
  emberMat: THREE.Material,
  castShadows: boolean
): THREE.Group {
  const rack = new THREE.Group();

  // Backing pointed gothic arch stone slab
  const slabShape = new THREE.Shape();
  slabShape.moveTo(-1.05, 0);
  slabShape.lineTo(1.05, 0);
  slabShape.lineTo(1.05, 2.55);
  slabShape.quadraticCurveTo(0.65, 2.95, 0, 3.02);
  slabShape.quadraticCurveTo(-0.65, 2.95, -1.05, 2.55);
  slabShape.closePath();
  const backSlabGeo = trackGeo(
    new THREE.ExtrudeGeometry(slabShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    })
  );
  const backSlab = new THREE.Mesh(backSlabGeo, stoneMat);
  backSlab.position.set(0, 0.06, -0.18);
  backSlab.receiveShadow = true;
  rack.add(backSlab);

  // Carved chamfered stone plinth
  const plinthShape = new THREE.Shape();
  plinthShape.moveTo(-1.18, 0);
  plinthShape.lineTo(1.18, 0);
  plinthShape.lineTo(1.1, 0.34);
  plinthShape.lineTo(-1.1, 0.34);
  plinthShape.closePath();
  const plinthGeo = trackGeo(
    new THREE.ExtrudeGeometry(plinthShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 1,
    })
  );
  const plinth = new THREE.Mesh(plinthGeo, stoneMat);
  plinth.position.set(0, 0, -0.18);
  plinth.receiveShadow = true;
  rack.add(plinth);

  const pierGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 2.7, 10));
  for (const sx of [-1.02, 1.02]) {
    const pier = new THREE.Mesh(pierGeo, ironMat);
    pier.position.set(sx, 1.5, 0.04);
    pier.castShadow = castShadows;
    rack.add(pier);
  }

  // Beveled gothic cornice crown
  const corniceShape = new THREE.Shape();
  corniceShape.moveTo(-1.16, 0);
  corniceShape.lineTo(1.16, 0);
  corniceShape.lineTo(1.24, 0.22);
  corniceShape.lineTo(-1.24, 0.22);
  corniceShape.closePath();
  const corniceGeo = trackGeo(
    new THREE.ExtrudeGeometry(corniceShape, {
      depth: 0.3,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    })
  );
  const cornice = new THREE.Mesh(corniceGeo, ironMat);
  cornice.position.set(0, 2.9, -0.13);
  rack.add(cornice);

  // Horizontal forged iron racks + 3 fuller-ground dark-fantasy greatswords
  const barGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.032, -0.94),
        new THREE.Vector2(0.024, -0.86),
        new THREE.Vector2(0.024, 0.86),
        new THREE.Vector2(0.032, 0.94),
      ],
      10
    )
  );
  barGeo.rotateZ(Math.PI / 2);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.055);
  bladeShape.lineTo(0.95, -0.038);
  bladeShape.lineTo(1.26, 0);
  bladeShape.lineTo(0.95, 0.038);
  bladeShape.lineTo(0, 0.055);
  bladeShape.closePath();
  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    })
  );
  bladeGeo.translate(-0.36, 0, -0.008);

  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.02, -0.13);
  guardShape.quadraticCurveTo(0.03, 0, -0.02, 0.13);
  guardShape.lineTo(0.025, 0.1);
  guardShape.quadraticCurveTo(0.055, 0, 0.025, -0.1);
  guardShape.closePath();
  const guardGeo = trackGeo(
    new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.034,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
    })
  );
  guardGeo.translate(0, 0, -0.017);

  const hiltGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.032, -0.14),
        new THREE.Vector2(0.018, -0.11),
        new THREE.Vector2(0.018, 0.11),
        new THREE.Vector2(0.024, 0.13),
      ],
      8
    )
  );
  hiltGeo.rotateZ(Math.PI / 2);
  const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.032, 0));

  const rackHeights = [0.95, 1.65, 2.35];
  for (let i = 0; i < rackHeights.length; i++) {
    const ry = rackHeights[i];
    const bar = new THREE.Mesh(barGeo, ironMat);
    bar.position.set(0, ry, 0.06);
    rack.add(bar);

    const sword = new THREE.Group();
    sword.position.set(i % 2 === 0 ? -0.1 : 0.1, ry + 0.08, 0.09);

    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    sword.add(blade);

    const guard = new THREE.Mesh(guardGeo, goldMat);
    guard.position.x = -0.38;
    sword.add(guard);

    const hilt = new THREE.Mesh(hiltGeo, ironMat);
    hilt.position.x = -0.53;
    sword.add(hilt);

    const gem = new THREE.Mesh(gemGeo, emberMat);
    gem.position.set(-0.38, 0, 0.035);
    sword.add(gem);

    rack.add(sword);
  }

  return rack;
}

export const HomeHallStage3D: React.FC<HomeHallStage3DProps> = ({
  heroId,
  activeDragonId = null,
  activeDragonLevel = 1,
  previewEggId = 'ignar',
  equippedLoadout = null,
  settings,
  className = '',
  externalSpinRef,
  onSpinInteract,
}) => {
  const hero = HERO_MAP[heroId];
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [fallbackImgStage, setFallbackImgStage] = useState<0 | 1 | 2>(0);
  const [manifestSynced, setManifestSynced] = useState(false);

  const showcaseDragonId: DragonId = activeDragonId ?? previewEggId ?? 'ignar';
  const showcaseStage = activeDragonId
    ? getDragonEvolutionStage(activeDragonLevel).stage
    : ('ancestral' as const);
  const heroGlbAvailable =
    manifestSynced && (EXTERNAL_GLB_ENABLED || isManifestAssetAvailable(`hero:${heroId}`));
  const dragonManifestKey = resolveDragonManifestKey(showcaseDragonId, showcaseStage);
  const dragonGlbAvailable =
    manifestSynced && (EXTERNAL_GLB_ENABLED || isManifestAssetAvailable(dragonManifestKey));

  const equippedLoadoutRef = useRef<HeroVisualLoadout | null>(equippedLoadout);
  equippedLoadoutRef.current = equippedLoadout;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const stageStateRef = useRef({
    // Com rotação externa, já nasce no ângulo do gesto (sem "pulo" frontal).
    yaw: externalSpinRef?.current?.targetYaw ?? 0.04,
    targetYaw: externalSpinRef?.current?.targetYaw ?? 0.04,
    angularVelocity: 0,
    parallaxX: 0,
    parallaxY: 0,
    targetParallaxX: 0,
    targetParallaxY: 0,
    gyroParallaxX: 0,
    gyroParallaxY: 0,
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

  // Estado de giro vigente: o externo (gesto do lobby) ou o interno.
  const getSpinState = (): LobbySpinState =>
    externalSpinRef?.current ?? stageStateRef.current;

  interface HallRuntime {
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    sanctuaryGroup: THREE.Group;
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
    hiddenDragonOverlays: THREE.Object3D[];
    scaler: AdaptiveMobileScaler;
    applyQualityConfig: (s: HomeHallStage3DProps['settings']) => void;
    syncSize: () => void;
  }

  const runtimeRef = useRef<HallRuntime | null>(null);
  const effectiveQualityKey = `${settings.performanceMode}:${settings.targetFps}:${settings.resolutionScale}:${settings.shadowsEnabled}`;

  useEffect(() => {
    let active = true;
    void ensureModelManifestSynced().then(() => {
      if (active) setManifestSynced(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Throttled mobile gyroscope parallax listener (kept relative to resting hold angle)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return;
    let baseBeta: number | null = null;
    let baseGamma: number | null = null;
    let lastSampleMs = 0;

    const handleOrientation = (ev: DeviceOrientationEvent) => {
      if (ev.beta == null || ev.gamma == null) return;
      const now = performance.now();
      if (now - lastSampleMs < 32) return;
      lastSampleMs = now;

      if (baseBeta === null || baseGamma === null) {
        baseBeta = ev.beta;
        baseGamma = ev.gamma;
        return;
      }

      const dGamma = clamp((ev.gamma - baseGamma) / 22, -1, 1);
      const dBeta = clamp((ev.beta - baseBeta) / 22, -1, 1);
      stageStateRef.current.gyroParallaxX = dGamma;
      stageStateRef.current.gyroParallaxY = dBeta;
    };

    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, []);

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
    const resolvedInitQuality: QualityTier = resolvePerformancePreset(initSettings.performanceMode);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobile && resolvedInitQuality === 'high',
        alpha: false,
        powerPreference: 'high-performance',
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
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(0x0b0c14, 1);
      glbAssetManager.configureRenderer(renderer);

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b0c14);
      // Deep slate-indigo atmospheric depth fog separating foreground hero, dragon, and Gothic arch
      scene.fog = new THREE.FogExp2(0x0b0e1c, 0.056);

      // PMREM studio environment so armor steel, gold, and arsenal blades gleam realistically (skipped on Low to save fragment shader cost)
      if (!isSoftwareGl && resolvedInitQuality !== 'mobile_eco') {
        try {
          pmremGenerator = new THREE.PMREMGenerator(renderer);
          const roomEnv = new RoomEnvironment();
          envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
          roomEnv.dispose();
          scene.environment = envTarget.texture;
        } catch {
          envTarget?.dispose();
          pmremGenerator?.dispose();
          envTarget = null;
          pmremGenerator = null;
        }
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
    const baseCamPos = new THREE.Vector3(0.0, 1.32, 7.05);
    const baseLookAt = new THREE.Vector3(0.0, 1.18, -0.35);

    // Lower heroic camera angle tuned separately for portrait (vertical) & landscape (horizontal) phones
    const syncCameraFraming = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      const isNarrowPortrait = aspect < 0.72;
      const isSquareTablet = aspect >= 0.72 && aspect < 1.25;
      const isCompactPhoneLandscape = aspect >= 1.55 && h < 540;

      if (isNarrowPortrait) {
        // Vertical phone: frame centered hero + rearing great dragon behind cleanly between header & dock
        camera.fov = 45;
        baseCamPos.set(0.0, 1.42, 7.35);
        baseLookAt.set(0.0, 1.34, -0.35);
      } else if (isSquareTablet) {
        camera.fov = 42;
        baseCamPos.set(0.02, 1.38, 6.85);
        baseLookAt.set(0.02, 1.28, -0.35);
      } else if (isCompactPhoneLandscape) {
        // Horizontal phone: heroic wide shot displaying cathedral columns, great dragon & hero
        camera.fov = 43;
        baseCamPos.set(0.04, 1.4, 6.6);
        baseLookAt.set(0.04, 1.34, -0.45);
      } else {
        camera.fov = 43;
        baseCamPos.set(0.04, 1.46, 7.0);
        baseLookAt.set(0.04, 1.4, -0.45);
      }
      camera.position.copy(baseCamPos);
      camera.lookAt(baseLookAt);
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
      const resolvedQ = resolvePerformancePreset(s.performanceMode);
      const dpr = computeResponsiveDpr({
        devicePixelRatio: window.devicePixelRatio || 1,
        userResolutionScale: s.resolutionScale || 1,
        adaptiveScaleMultiplier: adaptiveScaleMult,
        isMobileDevice: isMobile,
        quality: resolvedQ,
        isSoftwareGl,
      });
      const w = Math.max(240, viewport.clientWidth || 360);
      const h = Math.max(320, viewport.clientHeight || 640);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      const enableShadows =
        !isSoftwareGl &&
        !isMobile &&
        s.shadowsEnabled &&
        resolvedQ === 'high' &&
        allowDynamicShadows;
      renderer.shadowMap.enabled = enableShadows;
      keyLight.castShadow = enableShadows;
    };

    // --- Bimodal Cinematic Lighting: Balanced Cool Blue & Warm Ember Rim Lights without blown-out frontal fill ---
    const hemiLight = new THREE.HemisphereLight(0x9a7bff, 0x2a0a12, 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xedf4ff, 1.42);
    keyLight.position.set(2.8, 5.0, 3.6);
    keyLight.castShadow =
      !isSoftwareGl && !isMobile && initSettings.shadowsEnabled && resolvedInitQuality === 'high';
    const shadowRes = resolvedInitQuality === 'high' ? (isMobile ? 1024 : 2048) : 512;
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

    // syncSize placed after keyLight so applyRendererQuality can update keyLight.castShadow safely
    const syncSize = () => {
      const w = Math.max(240, viewport.clientWidth || 360);
      const h = Math.max(320, viewport.clientHeight || 640);
      syncCameraFraming(w, h);
      const qState = scaler.getState(false);
      applyRendererQuality(settingsRef.current, qState.scaleMultiplier, qState.allowDynamicShadows);
    };
    syncSize();

    // Cool blue side fill giving metallic armor & mist cinematic separation
    const coolFillLight = new THREE.DirectionalLight(0x8b5cf6, 1.05);
    coolFillLight.position.set(-4.4, 2.5, 1.8);
    scene.add(coolFillLight);

    // Deep crimson cathedral portal rim lighting hero & dragon silhouette
    const rimLight = new THREE.DirectionalLight(0xdc2626, 2.9);
    rimLight.position.set(0.0, 3.8, -5.2);
    scene.add(rimLight);

    // Cool arcane-blue portal rim light carving crisp edge highlights on dragon wings & horns
    const portalBlueRimLight = new THREE.DirectionalLight(0xa855f7, 2.4);
    portalBlueRimLight.position.set(-2.9, 3.3, -4.3);
    portalBlueRimLight.visible = resolvedInitQuality !== 'mobile_eco';
    scene.add(portalBlueRimLight);

    // Warm ember-orange rim light balancing the cool blue edge light
    const goldRimLight = new THREE.DirectionalLight(0xf97316, 2.25);
    goldRimLight.position.set(2.9, 2.8, -3.5);
    goldRimLight.visible = resolvedInitQuality !== 'mobile_eco';
    scene.add(goldRimLight);

    // Extra PointLights disabled on Low / mobile Medium to avoid multi-light Mali/Adreno fragment stalls
    const allowFullPointLights = !isSoftwareGl && resolvedInitQuality === 'high';
    const allowAccentPointLight = !isSoftwareGl && resolvedInitQuality !== 'mobile_eco';

    const faceFillLight = new THREE.PointLight(0xffe4d0, 0.58, 3.6, 1.7);
    faceFillLight.position.set(0.12, 1.56, 1.54);
    faceFillLight.visible = allowFullPointLights;
    scene.add(faceFillLight);

    // Molten orange-crimson underglow radiating upward from the floor rune circle
    const runeGlowLight = new THREE.PointLight(0xff521b, 4.2, 8.0, 1.5);
    runeGlowLight.position.set(0, 0.34, 0.28);
    runeGlowLight.visible = allowAccentPointLight;
    scene.add(runeGlowLight);

    const brazierLightL = new THREE.PointLight(0xff5b1a, 3.2, 11, 1.5);
    brazierLightL.position.set(-2.95, 1.45, -0.4);
    brazierLightL.visible = allowFullPointLights;
    scene.add(brazierLightL);

    const brazierLightR = new THREE.PointLight(0xff6b24, 3.2, 11, 1.5);
    brazierLightR.position.set(2.95, 1.45, -0.4);
    brazierLightR.visible = allowFullPointLights;
    scene.add(brazierLightR);

    const portalLight = new THREE.PointLight(0xb91c1c, 4.2, 16, 1.35);
    portalLight.position.set(0, 3.8, -6.6);
    portalLight.visible = allowFullPointLights;
    scene.add(portalLight);

    // --- Procedural PBR Textures & Rig Factory ---
    const maxAniso =
      resolvedInitQuality === 'mobile_eco'
        ? 1
        : resolvedInitQuality === 'balanced'
          ? Math.min(2, renderer.capabilities.getMaxAnisotropy())
          : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const texQuality: QualityTier = isSoftwareGl ? 'mobile_eco' : resolvedInitQuality;
    const texturePack = createProceduralTexturePack('lost_volcano', maxAniso, texQuality);
    const modelFactory = new ModelFactory3D(
      texturePack,
      !isSoftwareGl && !isMobile && initSettings.shadowsEnabled && resolvedInitQuality === 'high',
      texQuality === 'mobile_eco',
      texQuality !== 'high'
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
        roughness: 0.22,
        metalness: 0.52,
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
    const armoryBladeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9aa6bd,
        roughness: 0.22,
        metalness: 0.92,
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
    const sanctuaryGroup = new THREE.Group();
    scene.add(sanctuaryGroup);

    const stainedGlassTex = createStainedGlassVignetteTexture();
    const stainedGlassMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: stainedGlassTex,
        color: 0xc81d38,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      })
    );

    // --- 1. Reflective Dark Basalt Floor ---
    const hallFloorGeo = trackGeo(new THREE.PlaneGeometry(36, 36));
    hallFloorGeo.rotateX(-Math.PI / 2);
    const hallFloor = new THREE.Mesh(hallFloorGeo, basaltFloorMat);
    hallFloor.position.y = -0.02;
    hallFloor.receiveShadow = true;
    sanctuaryGroup.add(hallFloor);

    // Glowing Crimson Arcane Rune Circle directly beneath Hero + Soft Floor Glow & Boot Contact Shadow
    const runeCircleGeo = trackGeo(new THREE.PlaneGeometry(3.1, 3.1));
    runeCircleGeo.rotateX(-Math.PI / 2);
    const runeCircleMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: texturePack.arcaneRuneCircleTexture,
        color: 0xff5a1f,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const runeCircleMesh = new THREE.Mesh(runeCircleGeo, runeCircleMat);
    runeCircleMesh.position.set(0, 0.008, 0.28);
    runeCircleMesh.renderOrder = 2;
    sanctuaryGroup.add(runeCircleMesh);

    const innerRingGeo = trackGeo(new THREE.TorusGeometry(1.12, 0.018, 8, 56));
    innerRingGeo.rotateX(Math.PI / 2);
    const innerRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff7b29,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.set(0, 0.012, 0.28);
    innerRing.renderOrder = 2;
    sanctuaryGroup.add(innerRing);

    const outerGlowGeo = trackGeo(new THREE.PlaneGeometry(4.3, 4.3));
    outerGlowGeo.rotateX(-Math.PI / 2);
    const outerGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: texturePack.glowSpriteTexture,
        color: 0xff551a,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerRingGeo = trackGeo(new THREE.TorusGeometry(1.48, 0.014, 8, 64));
    outerRingGeo.rotateX(Math.PI / 2);
    const outerRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff3d1e,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.position.set(0, 0.012, 0.28);
    outerRing.renderOrder = 2;
    sanctuaryGroup.add(outerRing);

    const outerGlow = new THREE.Mesh(outerGlowGeo, outerGlowMat);
    outerGlow.position.set(0, 0.004, 0.28);
    outerGlow.renderOrder = 1;
    sanctuaryGroup.add(outerGlow);

    // Crisp grounded contact shadow anchoring Heroine's boots onto the glowing rune floor
    const heroFloorShadowGeo = trackGeo(new THREE.PlaneGeometry(1.18, 0.92));
    heroFloorShadowGeo.rotateX(-Math.PI / 2);
    const heroFloorShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: texturePack.contactShadowTexture,
        color: 0x020206,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const heroFloorShadow = new THREE.Mesh(heroFloorShadowGeo, heroFloorShadowMat);
    heroFloorShadow.position.set(0, 0.015, 0.28);
    heroFloorShadow.renderOrder = 3;
    sanctuaryGroup.add(heroFloorShadow);

    // Subtle stone dais rim flush beneath actors
    const daisGeo = trackGeo(new THREE.CylinderGeometry(1.42, 1.56, 0.04, 16));
    const daisMesh = new THREE.Mesh(daisGeo, carvedStoneMat);
    daisMesh.position.set(0, -0.02, 0.28);
    daisMesh.receiveShadow = true;
    sanctuaryGroup.add(daisMesh);

    // --- 1b. Cathedral steps behind the hero: the great dragon perches on the top tier ---
    const stepEdgeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff4b24,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const stepTiers = [
      { w: 6.4, top: 0.21, zFront: -1.15, zBack: -1.75 },
      { w: 5.6, top: 0.42, zFront: -1.75, zBack: -2.35 },
      { w: 4.9, top: 0.62, zFront: -2.35, zBack: -5.1 },
    ];
    for (const tier of stepTiers) {
      const depth = tier.zFront - tier.zBack;
      const stepGeo = trackGeo(new THREE.BoxGeometry(tier.w, tier.top, depth));
      const step = new THREE.Mesh(stepGeo, carvedStoneMat);
      step.position.set(0, tier.top / 2 - 0.02, tier.zBack + depth / 2);
      step.receiveShadow = true;
      sanctuaryGroup.add(step);
      const edgeGeo = trackGeo(new THREE.BoxGeometry(tier.w, 0.022, 0.022));
      const edge = new THREE.Mesh(edgeGeo, stepEdgeMat);
      edge.position.set(0, tier.top - 0.01, tier.zFront + 0.005);
      edge.renderOrder = 2;
      sanctuaryGroup.add(edge);
    }

    // --- 2. Gothic Cathedral Colonnade, Glowing Rune Pillars & Perched Gargoyles ---
    const pillarRuneTex = createPillarRuneTexture();
    const pillarRuneMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: pillarRuneTex,
        color: 0xff4b24,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const pillarRunePlaneGeo = trackGeo(new THREE.PlaneGeometry(0.46, 2.25));

    const pillarShaftGeo = trackGeo(new THREE.CylinderGeometry(0.4, 0.46, 7.6, 12));
    const pillarBaseGeo = trackGeo(new THREE.BoxGeometry(1.22, 0.65, 1.22));
    const pillarCapGeo = trackGeo(new THREE.BoxGeometry(1.34, 0.55, 1.34));
    const bannerClothGeo = trackGeo(new THREE.PlaneGeometry(0.88, 2.65, 4, 8));
    const bannerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.1, 8));
    bannerPoleGeo.rotateZ(Math.PI / 2);

    const archShape = createGothicArchShape(8.4, 6.8, 0.66);
    const archGeo = trackGeo(
      new THREE.ExtrudeGeometry(archShape, {
        depth: 0.58,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 2,
      })
    );
    archGeo.translate(0, 0, -0.29);

    const banners: Array<{ mesh: THREE.Mesh; phase: number }> = [];
    const bayZCoords = [-2.2, -4.15];
    for (let bi = 0; bi < bayZCoords.length; bi++) {
      const bz = bayZCoords[bi];
      const arch = new THREE.Mesh(archGeo, darkStoneMat);
      arch.position.set(0, -0.02, bz);
      arch.receiveShadow = true;
      sanctuaryGroup.add(arch);

      for (const side of [-1, 1] as const) {
        const px = side * (bi === 0 ? 3.55 : 4.25);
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

        // Glowing crimson vertical runes carved onto foreground sanctuary columns
        if (bi === 0) {
          const runeStrip = new THREE.Mesh(pillarRunePlaneGeo, pillarRuneMat);
          runeStrip.position.set(-side * 0.2, 1.72, 0.43);
          runeStrip.rotation.y = side * -0.24;
          pGroup.add(runeStrip);

          const gargoyle = buildColumnGargoyle(trackGeo, carvedStoneMat, side, !isSoftwareGl);
          gargoyle.position.set(-side * 0.54, 2.55, 0.48);
          pGroup.add(gargoyle);
        }

        if (bi === 1) {
          const pole = new THREE.Mesh(bannerPoleGeo, goldMat);
          pole.position.set(-side * 0.52, 4.75, 0.45);
          pGroup.add(pole);

          const banner = new THREE.Mesh(bannerClothGeo, bannerMat);
          banner.position.set(-side * 0.52, 3.35, 0.46);
          banner.rotation.y = side * -0.18;
          pGroup.add(banner);
          banners.push({ mesh: banner, phase: bi * 1.3 + side * 0.5 });
        }

        sanctuaryGroup.add(pGroup);
      }
    }

    // Back Sanctuary Wall + Monumental Deep-Crimson Vignetted Stained-Glass Cathedral Arch behind Dragon
    const backWallGeo = trackGeo(new THREE.BoxGeometry(18, 11, 0.7));
    const backWall = new THREE.Mesh(backWallGeo, darkStoneMat);
    backWall.position.set(0, 5.2, -8.3);
    backWall.receiveShadow = true;
    sanctuaryGroup.add(backWall);

    const portalFrameGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.22, 10, 28));
    const portalFrame = new THREE.Mesh(portalFrameGeo, forgedIronMat);
    portalFrame.position.set(0, 3.6, -7.75);
    portalFrame.scale.set(1.1, 1.6, 1);
    sanctuaryGroup.add(portalFrame);

    const portalGlowGeo = trackGeo(new THREE.CircleGeometry(2.22, 24));
    const portalGlow = new THREE.Mesh(portalGlowGeo, stainedGlassMat);
    portalGlow.position.set(0, 3.6, -7.82);
    portalGlow.scale.set(1.08, 1.58, 1);
    sanctuaryGroup.add(portalGlow);

    // Gothic iron lancet mullions across the crimson stained-glass arch
    const mullionGeo = trackGeo(new THREE.BoxGeometry(0.1, 5.6, 0.12));
    for (const mx of [-0.92, 0, 0.92]) {
      const m = new THREE.Mesh(mullionGeo, forgedIronMat);
      m.position.set(mx * 1.15, 3.6, -7.66);
      sanctuaryGroup.add(m);
    }

    // Ornate Gothic Armory Weapon Rack along right cathedral wall (frames wide/landscape views)
    const armoryRack = buildSanctuaryArmoryRack(
      trackGeo,
      carvedStoneMat,
      forgedIronMat,
      goldMat,
      armoryBladeMat,
      hearthEmberMat,
      !isSoftwareGl
    );
    armoryRack.position.set(3.25, -0.02, -3.2);
    armoryRack.rotation.y = -0.44;
    sanctuaryGroup.add(armoryRack);

    // --- 4. Forged Iron Fire Braziers flanking the Cathedral Steps ---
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
    for (const bx of [-2.85, 2.85]) {
      const bz = -0.85;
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

      sanctuaryGroup.add(bGroup);
    }

    // --- 5. Volumetric Rising Embers, Arcane Dust & Creeping Cathedral Mist (Always Active) ---
    const mistPuffTex = createMistPuffTexture();

    const emberCount = isSoftwareGl
      ? 28
      : resolvedInitQuality === 'mobile_eco'
        ? 36
        : resolvedInitQuality === 'high'
          ? 100
          : 60;
    const emberPositions = new Float32Array(emberCount * 3);
    const emberColors = new Float32Array(emberCount * 3);
    const emberSpeeds = new Float32Array(emberCount);
    const emberPhases = new Float32Array(emberCount);

    const cEmberHot = new THREE.Color(0xffb338);
    const cEmberCrimson = new THREE.Color(0xff4224);
    for (let i = 0; i < emberCount; i++) {
      emberPositions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 6.8;
      emberPositions[i * 3 + 1] = 0.05 + (((i * 37) % 100) / 100) * 4.5;
      emberPositions[i * 3 + 2] = -3.6 + (((i * 53) % 100) / 100) * 5.4;
      emberSpeeds[i] = 0.34 + (((i * 29) % 100) / 100) * 0.62;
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
        size: 0.14,
        map: texturePack.glowSpriteTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        fog: false,
      })
    );
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    emberPoints.renderOrder = 6;
    scene.add(emberPoints);

    // Fine drifting arcane violet & golden dust motes rising across the hall
    const arcaneDustCount = isSoftwareGl || resolvedInitQuality === 'mobile_eco' ? 16 : 36;
    const arcaneDustPos = new Float32Array(arcaneDustCount * 3);
    const arcaneDustColors = new Float32Array(arcaneDustCount * 3);
    const arcaneDustSpeeds = new Float32Array(arcaneDustCount);
    const cArcaneViolet = new THREE.Color(0xc084fc);
    const cArcaneGold = new THREE.Color(0xfcd34d);
    for (let i = 0; i < arcaneDustCount; i++) {
      arcaneDustPos[i * 3] = (((i * 47) % 100) / 100 - 0.5) * 5.6;
      arcaneDustPos[i * 3 + 1] = 0.08 + (((i * 83) % 100) / 100) * 4.1;
      arcaneDustPos[i * 3 + 2] = -2.4 + (((i * 31) % 100) / 100) * 3.8;
      arcaneDustSpeeds[i] = 0.18 + (((i * 23) % 100) / 100) * 0.28;
      const col = i % 3 === 0 ? cArcaneGold : cArcaneViolet;
      arcaneDustColors[i * 3] = col.r;
      arcaneDustColors[i * 3 + 1] = col.g;
      arcaneDustColors[i * 3 + 2] = col.b;
    }
    const arcaneDustGeo = trackGeo(new THREE.BufferGeometry());
    const arcaneDustAttr = new THREE.BufferAttribute(arcaneDustPos, 3);
    arcaneDustGeo.setAttribute('position', arcaneDustAttr);
    arcaneDustGeo.setAttribute('color', new THREE.BufferAttribute(arcaneDustColors, 3));
    const arcaneDustMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.088,
        map: texturePack.glowSpriteTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        fog: false,
      })
    );
    const arcaneDustPoints = new THREE.Points(arcaneDustGeo, arcaneDustMat);
    arcaneDustPoints.renderOrder = 6;
    scene.add(arcaneDustPoints);

    // Cool steel-blue creeping mist sprites drifting near the cathedral floor
    const smokeCount = isSoftwareGl || resolvedInitQuality === 'mobile_eco' ? 8 : 16;
    const smokePositions = new Float32Array(smokeCount * 3);
    const smokeSpeeds = new Float32Array(smokeCount);
    for (let i = 0; i < smokeCount; i++) {
      smokePositions[i * 3] = (((i * 61) % 100) / 100 - 0.5) * 7.6;
      smokePositions[i * 3 + 1] = 0.12 + (((i * 41) % 100) / 100) * 1.4;
      smokePositions[i * 3 + 2] = -3.8 + (((i * 89) % 100) / 100) * 5.8;
      smokeSpeeds[i] = 0.14 + (((i * 19) % 100) / 100) * 0.18;
    }
    const smokeGeo = trackGeo(new THREE.BufferGeometry());
    const smokePosAttr = new THREE.BufferAttribute(smokePositions, 3);
    smokeGeo.setAttribute('position', smokePosAttr);
    const smokeMat = trackMat(
      new THREE.PointsMaterial({
        size: 2.65,
        color: 0x3b5888,
        map: mistPuffTex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        sizeAttenuation: true,
        fog: false,
      })
    );
    const smokePoints = new THREE.Points(smokeGeo, smokeMat);
    smokePoints.renderOrder = 2;
    scene.add(smokePoints);

    // Discrete floating magic-circle motes spiraling upward around the floor rune perimeter
    const circleMoteCount = isSoftwareGl || resolvedInitQuality === 'mobile_eco' ? 14 : 24;
    const circleMotePos = new Float32Array(circleMoteCount * 3);
    const circleMoteAngles = new Float32Array(circleMoteCount);
    const circleMoteRadii = new Float32Array(circleMoteCount);
    const circleMoteSpeeds = new Float32Array(circleMoteCount);
    for (let i = 0; i < circleMoteCount; i++) {
      circleMoteAngles[i] = (i / circleMoteCount) * Math.PI * 2 + (i % 3) * 0.21;
      circleMoteRadii[i] = 0.84 + (((i * 37) % 100) / 100) * 0.56;
      circleMoteSpeeds[i] = 0.28 + (((i * 17) % 100) / 100) * 0.34;
      circleMotePos[i * 3] = Math.cos(circleMoteAngles[i]) * circleMoteRadii[i];
      circleMotePos[i * 3 + 1] = 0.04 + (((i * 53) % 100) / 100) * 1.65;
      circleMotePos[i * 3 + 2] = 0.28 + Math.sin(circleMoteAngles[i]) * circleMoteRadii[i];
    }
    const circleMoteGeo = trackGeo(new THREE.BufferGeometry());
    const circleMoteAttr = new THREE.BufferAttribute(circleMotePos, 3);
    circleMoteGeo.setAttribute('position', circleMoteAttr);
    const circleMoteMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.088,
        color: 0xffa447,
        map: texturePack.glowSpriteTexture,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
        fog: false,
      })
    );
    const circleMotePoints = new THREE.Points(circleMoteGeo, circleMoteMat);
    circleMotePoints.renderOrder = 7;
    scene.add(circleMotePoints);

    // Animated drifting cathedral mist veils (lateral creeping fog + depth separation)
    const mistVeilGeo = trackGeo(new THREE.PlaneGeometry(8.8, 4.4));
    const heroDragonMistMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: mistPuffTex,
        color: 0x263f6b,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        fog: false,
      })
    );
    const heroDragonMist = new THREE.Mesh(mistVeilGeo, heroDragonMistMat);
    heroDragonMist.position.set(0, 1.35, -1.25);
    scene.add(heroDragonMist);

    const dragonPortalMistMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: mistPuffTex,
        color: 0x6b1426,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        fog: false,
      })
    );
    const dragonPortalMist = new THREE.Mesh(mistVeilGeo, dragonPortalMistMat);
    dragonPortalMist.position.set(0, 2.4, -5.4);
    scene.add(dragonPortalMist);

    // Side creeping floor mist planes (left cool arcane blue, right warm crimson ember)
    const sideMistGeo = trackGeo(new THREE.PlaneGeometry(4.8, 2.4));
    const sideMistLeftMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: mistPuffTex,
        color: 0x2c4c80,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        fog: false,
      })
    );
    const sideMistLeft = new THREE.Mesh(sideMistGeo, sideMistLeftMat);
    sideMistLeft.position.set(-2.3, 0.52, 0.85);
    sideMistLeft.renderOrder = 3;
    scene.add(sideMistLeft);

    const sideMistRightMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: mistPuffTex,
        color: 0x6e2329,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        fog: false,
      })
    );
    const sideMistRight = new THREE.Mesh(sideMistGeo, sideMistRightMat);
    sideMistRight.position.set(2.3, 0.54, 0.85);
    sideMistRight.renderOrder = 3;
    scene.add(sideMistRight);

    if (texQuality !== 'high') {
      optimizeGroupMaterialsForMobile(sanctuaryGroup, texQuality);
    }

    // --- 6. Central Turntable holding the 3D Hero + Guardian Dragon ---
    const actorTurntable = new THREE.Group();
    scene.add(actorTurntable);

    const runtime: HallRuntime = {
      renderer,
      scene,
      camera,
      sanctuaryGroup,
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
      hiddenDragonOverlays: [],
      scaler,
      applyQualityConfig: (nextSettings) => {
        const qState = scaler.getState(false);
        const resolvedNext = resolvePerformancePreset(nextSettings.performanceMode);
        applyRendererQuality(nextSettings, qState.scaleMultiplier, qState.allowDynamicShadows);
        emberPoints.visible = true;
        smokePoints.visible = resolvedNext !== 'mobile_eco';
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
      glbAssetManager.invalidateGpuResourcesForContextLoss();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : mesh.material
            ? [mesh.material]
            : [];
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i] as THREE.MeshStandardMaterial & Record<string, unknown>;
          if (!mat) continue;
          const texKeys = ['map', 'bumpMap', 'normalMap', 'aoMap', 'roughnessMap', 'emissiveMap'];
          for (let k = 0; k < texKeys.length; k++) {
            const tex = mat[texKeys[k]] as THREE.Texture | undefined;
            if (tex && tex.isTexture) tex.needsUpdate = true;
          }
          mat.needsUpdate = true;
        }
      });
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

        const spin = externalSpinRef?.current ?? st;
        if (!spin.isDragging && Math.abs(spin.angularVelocity) > 0.002) {
          spin.targetYaw = clamp(
            spin.targetYaw + spin.angularVelocity * rawDt,
            -Math.PI * 0.85,
            Math.PI * 0.85
          );
          spin.angularVelocity *= Math.pow(0.08, rawDt);
        } else if (!spin.isDragging) {
          spin.angularVelocity = 0;
        }

        const yawDiff = normalizeAngleDiff(spin.targetYaw, st.yaw);
        st.yaw += yawDiff * Math.min(1, rawDt * 10);
        actorTurntable.rotation.y = st.yaw;

        // Update 3D hero rig front-and-center on the cathedral dais
        playerProxy.facingAngle = Math.PI / 2;
        if (runtime.activeHeroRig) {
          runtime.activeHeroRig.root.visible = true;
          runtime.activeHeroRig.lod?.update(camera);
          runtime.activeHeroRig.update(playerProxy, elapsedSec, rawDt);
          runtime.activeHeroRig.auraRing.visible = false;
        }

        // Update 3D guardian dragon framed behind the hero
        if (runtime.activeDragonRig && runtime.companionProxy && runtime.activeDragonAnchor) {
          runtime.activeDragonAnchor.visible = true;
          runtime.activeDragonRig.lod?.update(camera);
          runtime.companionProxy.facingAngle =
            Math.PI / 2 - 0.08 + Math.sin(elapsedSec * 0.35) * 0.05;
          runtime.activeDragonRig.update(runtime.companionProxy, elapsedSec, rawDt);
          for (let i = 0; i < runtime.hiddenDragonOverlays.length; i++) {
            runtime.hiddenDragonOverlays[i].visible = false;
          }
        }

        // Smoothly damp interactive pointer/touch + gyro parallax (exponential decay)
        const targetPx = clamp(st.targetParallaxX + st.gyroParallaxX * 0.65, -1, 1);
        const targetPy = clamp(st.targetParallaxY + st.gyroParallaxY * 0.65, -1, 1);
        const dampAlpha = 1 - Math.exp(-5.5 * rawDt);
        st.parallaxX += (targetPx - st.parallaxX) * dampAlpha;
        st.parallaxY += (targetPy - st.parallaxY) * dampAlpha;

        const camSwayX = Math.sin(elapsedSec * 0.44) * 0.065;
        const camSwayY = Math.cos(elapsedSec * 0.68) * 0.032;

        // Continuous lateral & ground creeping mist drift over the cathedral basalt floor
        sideMistLeft.position.x = -2.3 + Math.sin(elapsedSec * 0.32) * 0.58;
        sideMistLeft.position.y = 0.52 + Math.cos(elapsedSec * 0.45) * 0.08;
        sideMistLeftMat.opacity = 0.24 + Math.sin(elapsedSec * 0.55) * 0.06;

        sideMistRight.position.x = 2.3 + Math.cos(elapsedSec * 0.29) * 0.58;
        sideMistRight.position.y = 0.54 + Math.sin(elapsedSec * 0.42) * 0.08;
        sideMistRightMat.opacity = 0.22 + Math.cos(elapsedSec * 0.52) * 0.06;

        heroDragonMist.position.x = Math.sin(elapsedSec * 0.21) * 0.72;
        heroDragonMistMat.opacity = 0.16 + Math.sin(elapsedSec * 0.48) * 0.04;

        dragonPortalMist.position.x = Math.cos(elapsedSec * 0.18) * 0.68;
        dragonPortalMistMat.opacity = 0.14 + Math.cos(elapsedSec * 0.42) * 0.04;

        // Animate 3D sanctuary lights, braziers, banners & glowing rune circle
        const flickerA = Math.sin(elapsedSec * 6.8) * 0.28 + Math.sin(elapsedSec * 14.3) * 0.14;
        const flickerB = Math.cos(elapsedSec * 6.2) * 0.26 + Math.sin(elapsedSec * 12.1) * 0.12;
        brazierLightL.intensity = 2.9 + flickerA;
        brazierLightR.intensity = 2.9 + flickerB;
        portalLight.intensity = 4.6 + Math.sin(elapsedSec * 1.9) * 0.5;
        runeGlowLight.intensity = 3.8 + Math.sin(elapsedSec * 2.6) * 0.6;
        runeCircleMesh.rotation.y = elapsedSec * 0.2;
        runeCircleMat.opacity = 0.78 + Math.sin(elapsedSec * 2.6) * 0.14;
        innerRingMat.opacity = 0.84 + Math.sin(elapsedSec * 3.1) * 0.14;
        outerRingMat.opacity = 0.72 + Math.sin(elapsedSec * 2.6 + 1.1) * 0.18;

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
          eArr[idx] += Math.sin(elapsedSec * 1.5 + emberPhases[i]) * 0.18 * rawDt;
          if (eArr[idx + 1] > 4.6) eArr[idx + 1] = 0.05;
        }
        emberPosAttr.needsUpdate = true;

        const adArr = arcaneDustAttr.array as Float32Array;
        for (let i = 0; i < arcaneDustCount; i++) {
          const idx = i * 3;
          adArr[idx + 1] += arcaneDustSpeeds[i] * rawDt;
          adArr[idx] += Math.cos(elapsedSec * 1.1 + i * 0.9) * 0.12 * rawDt;
          if (adArr[idx + 1] > 4.2) adArr[idx + 1] = 0.08;
        }
        arcaneDustAttr.needsUpdate = true;

        if (smokePoints.visible) {
          const sArr = smokePosAttr.array as Float32Array;
          for (let i = 0; i < smokeCount; i++) {
            const idx = i * 3;
            sArr[idx + 1] += smokeSpeeds[i] * rawDt;
            sArr[idx] += Math.sin(elapsedSec * 0.48 + i * 1.1) * 0.3 * rawDt;
            if (sArr[idx + 1] > 1.55) sArr[idx + 1] = 0.12;
            if (sArr[idx] > 4.2) sArr[idx] = -4.2;
            if (sArr[idx] < -4.2) sArr[idx] = 4.2;
          }
          smokePosAttr.needsUpdate = true;
        }

        const cmArr = circleMoteAttr.array as Float32Array;
        const runeCenterY = 0.04;
        const runeCenterZ = 0.28;
        for (let i = 0; i < circleMoteCount; i++) {
          const idx = i * 3;
          cmArr[idx + 1] += circleMoteSpeeds[i] * rawDt;
          if (cmArr[idx + 1] > runeCenterY + 1.9) cmArr[idx + 1] = runeCenterY;
          const swirlA = circleMoteAngles[i] + elapsedSec * 0.34;
          cmArr[idx] = Math.cos(swirlA) * circleMoteRadii[i];
          cmArr[idx + 2] = runeCenterZ + Math.sin(swirlA) * circleMoteRadii[i];
        }
        circleMoteAttr.needsUpdate = true;

        // Subtle camera breathing + pointer/gyro parallax for genuine 3D sanctuary depth
        const camParallaxX = st.parallaxX * 0.22;
        const camParallaxY = -st.parallaxY * 0.14;
        camera.position.set(
          baseCamPos.x + camSwayX + camParallaxX,
          baseCamPos.y + camSwayY + camParallaxY,
          baseCamPos.z
        );
        camera.lookAt(
          baseLookAt.x + camSwayX * 0.25 + camParallaxX * 0.32,
          baseLookAt.y + camSwayY * 0.35 + camParallaxY * 0.32,
          baseLookAt.z
        );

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
      runtime.hiddenDragonOverlays.length = 0;
      modelFactory.dispose();
      texturePack.dispose();
      pillarRuneTex.dispose();
      stainedGlassTex.dispose();
      mistPuffTex.dispose();
      hallGeos.forEach((g) => g.dispose());
      hallMats.forEach((m) => m.dispose());
      hemiLight.dispose();
      keyLight.shadow.map?.dispose();
      keyLight.dispose();
      coolFillLight.dispose();
      rimLight.dispose();
      portalBlueRimLight.dispose();
      goldRimLight.dispose();
      faceFillLight.dispose();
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

  // Instantiate live 3D hero + companion dragon centered on the cathedral dais (with seamless .glb upgrade when manifest marks available)
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    let cancelled = false;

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
    rt.hiddenDragonOverlays = [];
    rt.companionProxy = null;

    try {
      if (heroGlbAvailable || dragonGlbAvailable) {
        void rt.modelFactory.preloadSceneGlbModels(
          heroId,
          [],
          [],
          showcaseDragonId,
          showcaseStage
        );
      }

      const heroRig = rt.modelFactory.createHeroRig(
        heroId,
        equippedLoadoutRef.current
      );
      heroRig.root.position.set(0, 0.0, 0.28);
      heroRig.root.scale.setScalar(1.15);
      heroRig.auraRing.visible = false;
      heroRig.root.visible = true;
      rt.actorTurntable.add(heroRig.root);
      rt.activeHeroRig = heroRig;

      const swapProxy = createHallPlayerProxy();
      heroRig.update(swapProxy, 0.016, 0.016);
      heroRig.auraRing.visible = false;

      const dragonRig = rt.modelFactory.createCompanionDragonRig(
        showcaseDragonId,
        showcaseStage
      );
      const stageTierScale =
        showcaseStage === 'filhote'
          ? 0.68
          : showcaseStage === 'jovem'
            ? 0.82
            : showcaseStage === 'adulto'
              ? 0.96
              : showcaseStage === 'ancestral'
                ? 1.08
                : 1.2;
      // Reference composition: the dragon towers behind the hero (head well above
      // the hero, wings spread across the hall), perched on the cathedral steps.
      const targetVisualScale =
        showcaseStage === 'filhote'
          ? 1.83
          : showcaseStage === 'jovem'
            ? 1.91
            : showcaseStage === 'adulto'
              ? 1.99
              : showcaseStage === 'ancestral'
                ? 2.04
                : 2.12;

      const hiddenOverlays: THREE.Object3D[] = [];
      dragonRig.root.traverse((obj) => {
        if (
          obj.name === 'dragonGroundShadow' ||
          obj.name === 'dragonGroundAura' ||
          obj.userData?.isGroundShadow === true
        ) {
          obj.visible = false;
          hiddenOverlays.push(obj);
        }
      });
      rt.hiddenDragonOverlays = hiddenOverlays;

      const anchor = new THREE.Group();
      anchor.position.set(0.0, 0.62, -3.45);
      anchor.rotation.set(0.0, 0.0, 0.0);
      anchor.scale.setScalar((targetVisualScale * 1.07) / stageTierScale);
      anchor.visible = true;
      dragonRig.root.position.set(0, 0, 0);
      dragonRig.setShowcaseAction?.('sanctuary');

      const companionProxy = createHallCompanionProxy(
        showcaseDragonId,
        activeDragonId ? activeDragonLevel : 45
      );
      companionProxy.facingAngle = Math.PI / 2 - 0.08;
      dragonRig.update(companionProxy, 0.016, 0.016);
      hiddenOverlays.forEach((obj) => {
        obj.visible = false;
      });
      anchor.add(dragonRig.root);
      rt.actorTurntable.add(anchor);
      rt.activeDragonRig = dragonRig;
      rt.activeDragonAnchor = anchor;
      rt.companionProxy = companionProxy;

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
      if (!cancelled) setWebglFailed(true);
    }

    return () => {
      cancelled = true;
    };
  }, [
    heroId,
    activeDragonId,
    activeDragonLevel,
    showcaseDragonId,
    showcaseStage,
    heroGlbAvailable,
    dragonGlbAvailable,
  ]);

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
      getSpinState().isDragging = true;
      getSpinState().angularVelocity = 0;
      onSpinInteract?.();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const vp = viewportRef.current;
    if (vp) {
      const rect = vp.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
        const ny = clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
        stageStateRef.current.targetParallaxX = nx;
        stageStateRef.current.targetParallaxY = ny;
      }
    }

    if (dragPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lastDragXRef.current;
    lastDragXRef.current = e.clientX;
    dragMovedPxRef.current += Math.abs(dx);
    const deltaRad = dx * 0.012;
    const spin = getSpinState();
    spin.targetYaw = clamp(
      spin.targetYaw + deltaRad,
      -Math.PI * 0.85,
      Math.PI * 0.85
    );
    spin.angularVelocity = clamp(deltaRad * 26, -6, 6);
    onSpinInteract?.();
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
      getSpinState().isDragging = false;
      onSpinInteract?.();
      if (dragMovedPxRef.current < 8 && runtimeRef.current) {
        stageStateRef.current.action = 'attack';
        stageStateRef.current.actionTimer = 1.4;
        runtimeRef.current.activeHeroRig?.setShowcaseAction?.('attack');
        runtimeRef.current.activeDragonRig?.triggerInteract?.();
        runtimeRef.current.activeDragonRig?.triggerFireBreath?.(1.3);
      }
    }
  };

  const displayDragonDef = useMemo(
    () => DRAGON_EGG_MAP[activeDragonId ?? previewEggId ?? 'ignar'] ?? null,
    [activeDragonId, previewEggId]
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
        displayDragonDef ? ` com ${displayDragonDef.dragonName}` : ' com Grande Dragão Guardião'
      } atrás do personagem. Arraste para girar ou toque para interagir.`}
    >
      {/* RESILIENT 2D FALLBACK (Only shown if WebGL context is unavailable) */}
      {webglFailed && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#080910]">
          {fallbackImgStage < 2 ? (
            <img
              src={
                fallbackImgStage === 0
                  ? darkoriaCleanLobbyBg
                  : '/assets/images/darkoria_official_home_bg_1795430454058.webp'
              }
              alt={`Catedral de Darkoria — ${hero.name}${
                displayDragonDef ? ` e ${displayDragonDef.dragonName}` : ''
              }`}
              referrerPolicy="no-referrer"
              onError={() =>
                setFallbackImgStage((prev) => (prev === 0 ? 1 : 2))
              }
              className="w-full h-full object-cover object-center select-none"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <HeroAvatar heroId={heroId} size="lg" />
            </div>
          )}
        </div>
      )}

      {/* LIVE 3D CATHEDRAL, HERO & GUARDIAN DRAGON CANVAS */}
      {!webglFailed && (
        <div
          ref={canvasMountRef}
          className="pointer-events-none absolute inset-0 z-10 w-full h-full"
        />
      )}

      {/* Subtle cool/dark top & bottom framing vignette keeping the entire stage luminous */}
      <div
        className="pointer-events-none absolute inset-0 z-20"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,10,18,0.72) 0%, rgba(8,10,18,0.06) 16%, rgba(8,10,18,0.03) 76%, rgba(8,8,14,0.86) 100%)',
        }}
        aria-hidden="true"
      />
    </div>
  );
};
