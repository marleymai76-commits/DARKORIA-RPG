import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { DRAGON_EGG_MAP, getDragonEvolutionStage } from '../../data/dragons';
import type { DragonMountPhase } from '../../data/dragonMount';
import { resolveMountedRiderSeatY } from '../../data/dragonMount';
import { BIOME_MONSTER_POOLS } from '../../data/enemies';
import { isDragonOnlyEnemy, offscreenIndicator } from '../../data/autonomousDragon';
import { ENCHANTMENT_COLORS } from '../../data/equipment';
import { ELITE_MODIFIER_META, ENEMY_CATEGORY_META } from '../../data/villains';
import { DragonEvolutionStage, DragonId, GameSettings, HeroId, MonsterTypeId, WorldMapTile } from '../../types/game';
import { RemotePlayer3DState } from '../../types/multiplayer';
import { CompanionDragonEntity, DarkoriaEngine, PlayerEntity } from '../engine';
import { buildEnvironment3D, Environment3DHandle } from './environment3d';
import { ExpeditionObjects3D } from './expedition3d';
import { glbAssetManager, GlbLoadingProgress } from './glbAssetManager';
import {
  BLACK_FRAME_PROBE_INTERVAL_SEC,
  checkActiveFramebufferComplete,
  decideBlackFrameRecovery,
  GraphicsDiagnosticsSnapshot,
  GraphicsIntegrityMonitor,
  isMatrix4Finite,
  isVector3Finite,
  safeDamp,
  safeFinite,
  sanitizeObject3DTransforms,
  verifyFramebufferNotPureBlack,
} from './graphicsIntegrity';
import {
  createProceduralTexturePack,
  ProceduralTexturePack,
  resolveBiomePaletteForScene,
  setActiveWorldSizePx,
  toWorldSize,
  toWorldX,
  toWorldZ,
} from './materials';
import {
  CompanionDragonRig3D,
  DragonMountCosmeticAppearance,
  EnemyRig3D,
  HeroRig3D,
  ModelFactory3D,
  MountPoseState,
} from './models3d';
import { OpenWorldObjects3D } from './openWorld3d';
import type { HeroVisualLoadout } from './realisticAnatomy3d';
import {
  AdaptiveMobileScaler,
  AdaptiveQualityState,
  computeResponsiveDpr,
} from './adaptiveQuality';
import { DragonElementalFx } from './dragonElementalFx';
import { applySkinTintToModel, type SkinTintColors } from './skinTint3d';
import { VfxManager3D } from './vfx3d';
import { isSoftwareWebGL, resolvePerformancePreset } from './webglCapability';
import {
  AmbientParticlesHandle,
  buildAmbientParticles,
  buildCinematicFinalPass,
  buildNightEnvironmentScene,
  buildNightSkyDome,
  buildVolumetricBeams,
  CinematicFinalPassHandle,
  CinematicProfile,
  CinematicSkyHandle,
  computeMotionBlurAmount,
  resolveCinematicProfile,
  VolumetricBeamsHandle,
} from './cinematicGraphics3d';
import type { ResolvedScenePalette3D } from './materials';
import { WorldTransitions3D } from './worldTransitions3d';
import { buildMapLandmarks3D, MapLandmarks3DHandle } from './mapLandmarks3d';
import { isSeason2TileId } from '../../data/season2World';
import {
  buildSeason2Environment3D,
  Season2EnvironmentHandle,
} from './season2Environment3d';
import {
  EntityDiagnostics3D,
  type EntityDiagnosticsSnapshot,
} from './entityDiagnostics3d';

export interface DarkoriaScene3DOptions {
  monitor?: GraphicsIntegrityMonitor;
  onIntegrityChange?: (snapshot: GraphicsDiagnosticsSnapshot) => void;
  onRequestSceneRebuild?: (reason: string) => void;
  disableComposer?: boolean;
  worldTile?: WorldMapTile | null;
  mountCosmetics?: DragonMountCosmeticAppearance | null;
  /** Skin equipada do herói (só cor/brilho dos materiais). */
  heroSkinTint?: SkinTintColors | null;
  /** Skin equipada por dragão companheiro (só cor/brilho). */
  dragonSkinTints?: Partial<Record<DragonId, SkinTintColors>>;
}

const _projVec = new THREE.Vector3();
const _tmpSaddleWorldPos = new THREE.Vector3();
const _tmpCullSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);
const _tmpRiderMountPose: MountPoseState = {
  active: false,
  blend: 0,
  phase: 'dismounted',
  leanPitch: 0,
  bankRoll: 0,
  isMoving: false,
  isBoosting: false,
};
const _tmpRemoteMountPose: MountPoseState = {
  active: false,
  blend: 1,
  phase: 'flying',
  leanPitch: 0,
  bankRoll: 0,
  isMoving: false,
  isBoosting: false,
};

interface DyingEnemyRig {
  rig: EnemyRig3D;
  elapsed: number;
  duration: number;
  wispAccum: number;
}

export class DarkoriaScene3D {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;
  public readonly integrityMonitor: GraphicsIntegrityMonitor;

  private readonly container: HTMLElement;
  private readonly fallbackBgHex: number;
  private envTexture: THREE.Texture;
  private readonly textures: ProceduralTexturePack;
  private readonly env3D: Environment3DHandle;
  private readonly expedition3D: ExpeditionObjects3D | null = null;
  private readonly openWorld3D: OpenWorldObjects3D;
  private readonly worldTransitions3D: WorldTransitions3D | null = null;
  private readonly mapLandmarks3D: MapLandmarks3DHandle | null = null;
  private readonly season2Env3D: Season2EnvironmentHandle | null = null;
  private readonly modelFactory: ModelFactory3D;
  private readonly heroRig: HeroRig3D;
  private readonly weaponAuraGroups: THREE.Group[] = [];
  private readonly weaponAuraMotes: THREE.Mesh[][] = [];
  private readonly weaponAuraGeo: THREE.BufferGeometry[] = [];
  private readonly weaponAuraMat: THREE.Material[] = [];
  private companionRig: CompanionDragonRig3D | null = null;
  private companionFx: DragonElementalFx | null = null;
  private companionKey: string | null = null;
  private readonly entityDiag: EntityDiagnostics3D;
  private readonly vfx: VfxManager3D;
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly enemyRigs = new Map<
    number,
    {
      rig: EnemyRig3D;
      isBoss: boolean;
      lastAnimElapsed: number;
      shadowCasters: THREE.Mesh[];
      shadowsActive: boolean;
    }
  >();
  private readonly activeEnemyIds = new Set<number>();
  private readonly dyingRigs: DyingEnemyRig[] = [];
  private readonly remoteHeroRigs = new Map<
    string,
    {
      rig: HeroRig3D;
      heroId: HeroId;
      curX: number;
      curZ: number;
      walkPhase: number;
      state: RemotePlayer3DState;
      proxyEntity: PlayerEntity;
      dragonRig: CompanionDragonRig3D | null;
      dragonId: DragonId | null;
      dragonStage: DragonEvolutionStage | null;
      dragonCurX: number;
      dragonCurZ: number;
      dragonBreathTimer: number;
      dragonProxy: CompanionDragonEntity | null;
    }
  >();
  private readonly activeRemoteIds = new Set<string>();
  private quality: 'high' | 'balanced' | 'mobile_eco';
  private resolutionScale: number;
  private readonly isMobileDevice: boolean;
  private userBloomEnabled: boolean;
  private userShadowsEnabled: boolean;
  private disableComposer: boolean;
  private readonly adaptiveScaler: AdaptiveMobileScaler;
  private renderFrameCount = 0;
  private readonly unsubMonitor: (() => void) | null = null;
  private readonly onRequestSceneRebuild?: (reason: string) => void;
  private rebuildRequested = false;
  // Sonda de quadro preto: acumula tempo e lê 5 pixels a cada ~0,35s.
  // Antes lia só a cada 300 quadros (~5s), então a tela ficava preta
  // por segundos até a recuperação perceber.
  private blackProbeAccumSec = BLACK_FRAME_PROBE_INTERVAL_SEC;
  private consecutiveBlackProbes = 0;
  private blackEmergencyResetAttempted = false;
  private lastBlackRebuildAtMs = 0;
  private vfxHiddenUntilElapsedSec = 0;
  private initialFogDensity = 0.012;
  private checkGlErrorNextFrame = true;

  // Selective HDR Arcane Bloom post-processing pipeline (hardware GPU only; bypassed on software WebGL)
  private composer: EffectComposer | null = null;
  private composerRenderTarget: THREE.WebGLRenderTarget | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private baseBloomStrength = 0.24;
  // Pacote cinematográfico: céu noturno, partículas da região, feixes
  // volumétricos e passe final (color grading + motion blur leve).
  private cinematicProfile: CinematicProfile | null = null;
  private cinematicPalette: ResolvedScenePalette3D | null = null;
  private cinematicMapId: DarkoriaEngine['map']['id'] | null = null;
  private nightSky: CinematicSkyHandle | null = null;
  private ambientParticles: AmbientParticlesHandle | null = null;
  private volumetricBeams: VolumetricBeamsHandle | null = null;
  private cinematicFinalPass: CinematicFinalPassHandle | null = null;

  // Dynamic 3-point & reusable 3-PointLight combat pool (zero runtime light instantiation for Android 60 FPS)
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly backRimLight: THREE.DirectionalLight;
  private readonly heroLight: THREE.PointLight;
  private readonly heroRimLight: THREE.PointLight;
  private readonly heroFaceFillLight: THREE.PointLight;
  private readonly heroFootRingGroup: THREE.Group;
  private readonly heroFootRingMat: THREE.MeshBasicMaterial;
  private readonly combatLightPool: Array<{
    light: THREE.PointLight;
    energy: number;
  }> = [];
  private readonly tmpLightColor = new THREE.Color();
  private readonly colorArcanePurple = new THREE.Color(0xa855f7);
  private readonly colorIceBlue = new THREE.Color(0x38bdf8);
  private readonly colorRadiantGold = new THREE.Color(0xfbbf24);
  private fxLightEnergy = 0;
  private readonly weaponEnchantHex: string | null = null;
  private readonly weaponSwingSparkHex: string | null = null;
  private prevSwingAnimTimer = 0;
  private prevDodgeActiveTimer = 0;
  private companionTier = 2;
  private dragonTrailAccum = 0;
  private prevDragonSkillAnim = 0;
  private prevDragonAttackAnim = 0;
  private prevDragonFrenzyTimer = 0;
  private frenzyRingAccum = 0;
  private mountAppearance: DragonMountCosmeticAppearance | null = null;
  private heroSkinTint: SkinTintColors | null = null;
  private dragonSkinTints: Partial<Record<DragonId, SkinTintColors>> = {};
  private localMountBlend = 0;
  private prevMountPhase: DragonMountPhase = 'dismounted';
  private activeMountAltWorld = 0;
  private activeMountBoost = false;

  // Smooth damped isometric camera & 100ms tactical impact micro-shake state
  private camTargetX = 0;
  private camTargetZ = 0;
  private zoomFactor = 1.0;
  private targetZoom = 1.0;
  private prevCritHits = 0;
  private prevSpecialCasts = 0;
  private microShakeTime = 0;
  private microShakeDuration = 0.1;
  private microShakeMag = 0;
  private width = 1;
  private height = 1;
  private cachedTargetDpr = 1;
  private lowHpVignetteGrad: CanvasGradient | null = null;
  private lowHpVignetteW = 0;
  private lowHpVignetteH = 0;
  private disposed = false;
  private contextLost = false;
  private readonly handleContextLost: (ev: Event) => void;
  private readonly handleContextRestored: () => void;

  constructor(
    container: HTMLElement,
    engine: DarkoriaEngine,
    visualLoadout?: HeroVisualLoadout | null,
    options?: DarkoriaScene3DOptions
  ) {
    this.container = container;
    setActiveWorldSizePx(engine.worldSize);
    this.isSoftwareGl = isSoftwareWebGL();
    this.integrityMonitor = options?.monitor ?? new GraphicsIntegrityMonitor(3);
    this.onRequestSceneRebuild = options?.onRequestSceneRebuild;
    this.disableComposer = Boolean(options?.disableComposer);
    this.mountAppearance = options?.mountCosmetics ?? null;
    this.heroSkinTint = options?.heroSkinTint ?? null;
    this.dragonSkinTints = options?.dragonSkinTints ?? {};
    if (options?.onIntegrityChange) {
      this.unsubMonitor = this.integrityMonitor.subscribe(options.onIntegrityChange);
    }

    // 'auto' é resolvido para o tier concreto do hardware; a cena trabalha só com presets concretos
    const quality = resolvePerformancePreset(engine.settings.performanceMode);
    this.quality = quality;
    this.resolutionScale = engine.settings.resolutionScale ?? 1.0;
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        window.innerWidth <= 920 ||
        quality === 'mobile_eco' ||
        /android|iphone|ipad|ipod/i.test(navigator.userAgent || ''));
    this.userBloomEnabled = engine.settings.bloomEnabled ?? true;
    this.userShadowsEnabled = engine.settings.shadowsEnabled ?? true;
    this.adaptiveScaler = new AdaptiveMobileScaler({
      quality,
      targetFps: engine.settings.targetFps === 30 ? 30 : 60,
      userBloomEnabled: this.userBloomEnabled,
      userShadowsEnabled: this.userShadowsEnabled,
      isSoftwareGl: this.isSoftwareGl,
      isMobileDevice: this.isMobileDevice,
    });
    this.entityDiag = new EntityDiagnostics3D({
      worldTileId: options?.worldTile?.id ?? null,
      worldSize: engine.worldSize,
      isMobileDevice: this.isMobileDevice,
      isSoftwareGl: this.isSoftwareGl,
    });
    // Sombras reais também no celular de gama alta (S25 Ultra, preset
    // high); balanced/eco no celular seguem sem shadow map (A25 leve).
    const castShadows =
      !this.isSoftwareGl &&
      (!this.isMobileDevice || quality === 'high') &&
      this.userShadowsEnabled &&
      quality !== 'mobile_eco';
    const chapterId = engine.campaignStageDef?.chapterId ?? null;
    const palette = resolveBiomePaletteForScene(engine.map.id, chapterId);
    this.cinematicPalette = palette;
    this.cinematicMapId = engine.map.id;
    this.cinematicProfile = resolveCinematicProfile(quality, engine.map.id);
    this.baseBloomStrength = this.cinematicProfile.bloomStrength || 0.24;
    this.fallbackBgHex = palette.fogColor || 0x0b0816;

    this.renderer = new THREE.WebGLRenderer({
      // AA custa caro em GPU móvel de entrada; no celular só o preset alto mantém.
      antialias:
        !this.isSoftwareGl && quality !== 'mobile_eco' && (!this.isMobileDevice || quality === 'high'),
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.42;

    // Cap DPR at 1.5 on mobile/touch/eco devices (max 2 on desktop, 1 on software WebGL)
    this.cachedTargetDpr = this.computeTargetDpr();
    this.renderer.setPixelRatio(this.cachedTargetDpr);

    this.renderer.shadowMap.enabled = castShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    glbAssetManager.configureRenderer(this.renderer);

    const domEl = this.renderer.domElement;
    domEl.style.display = 'block';
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(domEl);

    this.handleContextLost = (ev: Event) => {
      ev.preventDefault();
      this.contextLost = true;
      this.integrityMonitor.markContextLost('Contexto WebGL perdido durante o combate.');
    };
    this.handleContextRestored = () => {
      this.contextLost = false;
      glbAssetManager.invalidateGpuResourcesForContextLoss();
      if (this.onRequestSceneRebuild) {
        // Reconstrução completa garante recriação limpa de VAOs, CanvasTextures de heróis/dragões e FBOs
        this.integrityMonitor.markContextRestored('Contexto WebGL restaurado; recriando cena 3D');
        this.integrityMonitor.setMode('rebuilding', 'Contexto WebGL restaurado; reconstruindo cena 3D');
        this.onRequestSceneRebuild('webglcontextrestored');
        return;
      }
      const restored = this.rebuildGpuResourcesInPlace(container);
      if (restored) {
        void this.retryFailedAssets();
      }
    };
    domEl.addEventListener('webglcontextlost', this.handleContextLost);
    domEl.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Scene & biome-coherent soft FogExp2 (hides horizon cutoff while preserving combat contrast)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.fallbackBgHex);
    const rawFogDensity = Math.min(0.0155, Math.max(0.0108, palette.fogDensity * 0.8));
    const clampedFogDensity = engine.worldSize > 3000 ? rawFogDensity * 0.65 : rawFogDensity;
    this.initialFogDensity = clampedFogDensity;
    this.scene.fog = new THREE.FogExp2(this.fallbackBgHex, clampedFogDensity);

    // Studio IBL reflections for realistic metallic armor, weapons & wet ground sheen.
    // No eco ele sai: amostragem de ambiente em todo material PBR pesa na
    // GPU de entrada (Mali-G68) e o hemisfério compensa o brilho.
    this.envTexture = this.createEnvTexture();
    this.scene.environment = quality === 'mobile_eco' ? null : this.envTexture;
    // Intensidade contida: reflexo noturno sem lavar o dark fantasy.
    this.scene.environmentIntensity = 0.68;

    // Angled Isometric 3D Camera (shallow 38° FOV for rich tabletop ARPG depth)
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, engine.worldSize > 3000 ? 240 : 165);

    // Biome-coherent HemisphereLight blended with neutral sky lift so dark regions stay readable
    const hemiSky = new THREE.Color(palette.skyTint).lerp(new THREE.Color(0x5c6488), 0.48);
    this.hemiLight = new THREE.HemisphereLight(hemiSky.getHex(), palette.groundTint, 1.55);
    this.scene.add(this.hemiLight);

    // Warm/biome-tinted DirectionalLight casting optimized shadows around the hero
    const keyCol = new THREE.Color(palette.keyLightColor).lerp(new THREE.Color(0xfff3dc), 0.3);
    this.keyLight = new THREE.DirectionalLight(keyCol.getHex(), palette.keyLightIntensity * 1.12);
    this.keyLight.position.set(14, 28, 16);
    if (castShadows) {
      this.keyLight.castShadow = true;
      const shadowMapRes = quality === 'high' ? 1536 : quality === 'balanced' ? 1024 : 512;
      this.keyLight.shadow.mapSize.set(shadowMapRes, shadowMapRes);
      this.keyLight.shadow.radius = 2.8;
      const d = 22;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 75;
      this.keyLight.shadow.bias = -0.00045;
      this.keyLight.shadow.normalBias = 0.022;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Primary biome rim light + cool slate opposing rim light for crisp silhouette separation
    this.rimLight = new THREE.DirectionalLight(
      palette.rimLightColor,
      palette.rimLightIntensity * 1.15
    );
    this.rimLight.position.set(-18, 12, -16);
    this.scene.add(this.rimLight);

    this.backRimLight = new THREE.DirectionalLight(palette.backRimColor, 0.95);
    this.backRimLight.position.set(15, 10, -16);
    this.scene.add(this.backRimLight);

    // Enchanted Hero Weapon / Lantern Local Glow Light
    this.heroLight = new THREE.PointLight(
      new THREE.Color(engine.hero.accentColor).getHex(),
      2.55,
      13,
      1.6
    );
    this.heroLight.position.set(0, 2.4, 0);
    this.scene.add(this.heroLight);

    // Soft Hero Rim Light behind/above the character for crisp silhouette contrast on dark floors
    const heroAccentColor = new THREE.Color(engine.hero.accentColor);
    const rimTint = heroAccentColor.clone().lerp(new THREE.Color(0xfde68a), 0.45);
    this.heroRimLight = new THREE.PointLight(rimTint.getHex(), 1.65, 7.5, 1.8);
    this.heroRimLight.castShadow = false;
    this.heroRimLight.position.set(-2.2, 2.9, -2.4);
    this.scene.add(this.heroRimLight);

    // Subtle frontal facial fill so 3D eyes, nose & sculpted lips remain crisp under isometric angles
    this.heroFaceFillLight = new THREE.PointLight(0xfff1dc, 0.65, 6.5, 1.6);
    this.heroFaceFillLight.castShadow = false;
    this.heroFaceFillLight.position.set(0.55, 1.85, 1.85);
    this.scene.add(this.heroFaceFillLight);

    // Discreet circular ground indicator ring under the hero's feet
    this.heroFootRingGroup = new THREE.Group();
    const footRingGeo = new THREE.RingGeometry(0.76, 0.85, 48);
    footRingGeo.rotateX(-Math.PI / 2);
    this.heroFootRingMat = new THREE.MeshBasicMaterial({
      color: heroAccentColor.clone().lerp(new THREE.Color(0xffffff), 0.2),
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const footRingMesh = new THREE.Mesh(footRingGeo, this.heroFootRingMat);
    footRingMesh.position.y = 0.045;
    this.heroFootRingGroup.add(footRingMesh);

    const footDiscGeo = new THREE.CircleGeometry(0.76, 48);
    footDiscGeo.rotateX(-Math.PI / 2);
    const footDiscMat = new THREE.MeshBasicMaterial({
      color: heroAccentColor,
      transparent: true,
      opacity: 0.04,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const footDiscMesh = new THREE.Mesh(footDiscGeo, footDiscMat);
    footDiscMesh.position.y = 0.04;
    this.heroFootRingGroup.add(footDiscMesh);
    this.scene.add(this.heroFootRingGroup);

    // Pre-allocated Reusable Pool of 3 Dynamic Combat PointLights (castShadow=false for Android 60 FPS):
    // Slot 0: Special explosions, shockwaves, boss heavy impacts & Level-Up radiance
    // Slots 1 & 2: Live projectiles & active spells dynamically lighting stone floors & nearby monsters
    const poolDefaults = [0xa855f7, 0x38bdf8, 0xfbbf24];
    const poolDistance = quality === 'mobile_eco' ? 11 : 15;
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(poolDefaults[i], 0, poolDistance, 1.5);
      pl.castShadow = false;
      pl.position.set(0, 2.0, 0);
      this.scene.add(pl);
      this.combatLightPool.push({ light: pl, energy: 0 });
    }

    // Cada luz extra entra no shader de todos os materiais PBR. Em aparelho
    // fraco cortamos as luzes de enfeite (visible=false sai do custo, ao
    // contrário de intensity=0): eco fica com o essencial, balanced no
    // celular perde o preenchimento facial e um slot de luz de combate.
    if (quality === 'mobile_eco') {
      this.rimLight.visible = false;
      this.backRimLight.visible = false;
      this.hemiLight.intensity += 0.35;
      this.heroRimLight.visible = false;
      this.heroFaceFillLight.visible = false;
      this.combatLightPool[1].light.visible = false;
      this.combatLightPool[2].light.visible = false;
    } else if (this.isMobileDevice && quality === 'balanced') {
      this.heroFaceFillLight.visible = false;
      this.combatLightPool[2].light.visible = false;
    }

    // Procedural PBR + Anti-Tiling + VFX textures
    this.textures = createProceduralTexturePack(
      engine.map.id,
      this.renderer.capabilities.getMaxAnisotropy(),
      quality,
      palette
    );

    // Build 3D Biome Environment (per-map PBR surface, sculpted landmarks & atmospheric motes)
    this.env3D = buildEnvironment3D(
      engine.map,
      engine.obstacles,
      engine.worldSize,
      this.textures,
      castShadows,
      quality,
      chapterId,
      options?.worldTile ?? null
    );
    this.scene.add(this.env3D.group);

    // Céu noturno procedural + partículas da região + feixes volumétricos.
    // No eco (Galaxy A25) céu/feixes nascem desligados e as partículas caem
    // para o mínimo; trocar de qualidade ao vivo só liga/desliga visibilidade.
    {
      const profile = this.cinematicProfile;
      this.nightSky = buildNightSkyDome(palette);
      this.nightSky.group.visible = profile.skyDome;
      this.scene.add(this.nightSky.group);
      this.volumetricBeams = buildVolumetricBeams(
        { ...profile, beamCount: Math.max(3, profile.beamCount) },
        palette
      );
      this.volumetricBeams.group.visible = profile.volumetricBeams;
      this.scene.add(this.volumetricBeams.group);
      this.ambientParticles = buildAmbientParticles(profile, palette, 900);
      this.scene.add(this.ambientParticles.points);
    }
    if (!this.env3D.diagnostics.usedFallback) {
      this.hemiLight.color.lerp(new THREE.Color(this.env3D.diagnostics.accentColorHex), 0.18);
      this.keyLight.color.lerp(new THREE.Color(this.env3D.diagnostics.accentColorHex), 0.14);
    }

    // Build Sculpted 3D Hero, Optional 3D Companion Dragon & Campaign Expedition Objects
    this.modelFactory = new ModelFactory3D(
      this.textures,
      castShadows,
      quality === 'mobile_eco'
    );
    const biomePool = BIOME_MONSTER_POOLS[engine.map.id] ?? [];
    const monsterSet = new Set<MonsterTypeId>(biomePool);
    for (let i = 0; i < engine.enemies.length; i++) {
      const mType = engine.enemies[i].monsterType;
      if (mType) monsterSet.add(mType);
    }
    const companionEvoStage = engine.companion
      ? getDragonEvolutionStage(engine.companion.level).stage
      : undefined;
    void this.modelFactory.preloadSceneGlbModels(
      engine.hero.id,
      [engine.bossDef.id],
      Array.from(monsterSet),
      engine.companion?.dragonId,
      companionEvoStage
    );
    const heroLoadStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.heroRig = this.modelFactory.createHeroRig(
      engine.hero.id,
      visualLoadout,
      () => {
        // GLB chegou depois: tinge os materiais novos da skin também.
        if (this.heroSkinTint) {
          applySkinTintToModel(this.heroRig.root, this.heroSkinTint);
        }
      }
    );
    if (this.heroSkinTint) {
      applySkinTintToModel(this.heroRig.root, this.heroSkinTint);
      // Aura/luz do herói acompanha a cor da skin.
      this.heroLight.color.set(this.heroSkinTint.accentColor);
      this.heroFootRingMat.color.set(this.heroSkinTint.accentColor);
    }
    const heroLoadTimeMs =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - heroLoadStartMs;
    this.heroRig.setAlwaysFullBody?.(true);
    this.heroRig.root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = false;
      }
    });
    this.heroRig.root.visible = true;
    this.heroRig.bodyPivot.visible = true;
    this.scene.add(this.heroRig.root);
    this.entityDiag.recordEntityLoaded({
      entityKey: 'local_hero',
      kind: 'hero',
      modelId: engine.hero.id,
      source: 'procedural',
      loadTimeMs: heroLoadTimeMs,
      root: this.heroRig.root,
      bodyPivot: this.heroRig.bodyPivot,
      lod: this.heroRig.lod,
    });

    const isTheronHero = engine.hero.id === 'theron';
    if (engine.weaponEnchantment || isTheronHero) {
      const hexStr = engine.weaponEnchantment
        ? ENCHANTMENT_COLORS[engine.weaponEnchantment.element] ?? '#FBBF24'
        : '#FBBF24';
      if (engine.weaponEnchantment) {
        this.weaponEnchantHex = hexStr;
      }
      this.weaponSwingSparkHex = hexStr;
      const elemColor = new THREE.Color(hexStr);
      const innerEmissiveColor = isTheronHero && !engine.weaponEnchantment
        ? new THREE.Color('#A855F7')
        : elemColor;
      this.heroLight.color.lerp(elemColor, engine.weaponEnchantment ? 0.58 : 0.42);

      const ringGeo = new THREE.TorusGeometry(isTheronHero ? 0.36 : 0.34, 0.032, 8, 28);
      const ringMat = new THREE.MeshStandardMaterial({
        color: elemColor,
        emissive: elemColor,
        emissiveIntensity: 2.35,
        roughness: 0.18,
        metalness: 0.62,
        transparent: true,
        opacity: 0.92,
      });
      this.weaponAuraGeo.push(ringGeo);
      this.weaponAuraMat.push(ringMat);

      const innerRingGeo = new THREE.TorusGeometry(0.21, 0.022, 6, 20);
      const innerRingMat = new THREE.MeshStandardMaterial({
        color: isTheronHero && !engine.weaponEnchantment ? 0xe9d5ff : 0xffffff,
        emissive: innerEmissiveColor,
        emissiveIntensity: 2.65,
        roughness: 0.15,
        metalness: 0.5,
        transparent: true,
        opacity: 0.84,
      });
      this.weaponAuraGeo.push(innerRingGeo);
      this.weaponAuraMat.push(innerRingMat);

      const moteGeo = new THREE.OctahedronGeometry(0.072, 0);
      const moteMat = new THREE.MeshStandardMaterial({
        color: innerEmissiveColor,
        emissive: innerEmissiveColor,
        emissiveIntensity: 2.55,
        roughness: 0.14,
        metalness: 0.32,
      });
      this.weaponAuraGeo.push(moteGeo);
      this.weaponAuraMat.push(moteMat);

      const anchors =
        this.heroRig.weaponAnchors && this.heroRig.weaponAnchors.length > 0
          ? this.heroRig.weaponAnchors
          : [this.heroRig.weaponPivot];
      const moteCount = quality === 'mobile_eco' ? 2 : 4;

      for (const anchor of anchors) {
        const auraGroup = new THREE.Group();
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI * 0.5;
        ringMesh.position.y = 0.25;
        auraGroup.add(ringMesh);

        const innerRingMesh = new THREE.Mesh(innerRingGeo, innerRingMat);
        innerRingMesh.rotation.x = Math.PI * 0.36;
        innerRingMesh.position.y = 0.28;
        auraGroup.add(innerRingMesh);

        const anchorMotes: THREE.Mesh[] = [];
        for (let m = 0; m < moteCount; m++) {
          const mote = new THREE.Mesh(moteGeo, moteMat);
          const angle = (Math.PI * 2 * m) / moteCount;
          mote.position.set(Math.cos(angle) * 0.36, 0.22 + m * 0.14, Math.sin(angle) * 0.36);
          auraGroup.add(mote);
          anchorMotes.push(mote);
        }

        anchor.add(auraGroup);
        this.weaponAuraGroups.push(auraGroup);
        this.weaponAuraMotes.push(anchorMotes);
      }
    }

    this.syncLocalCompanionRig(engine);

    if (engine.map.isCampaignRegion && engine.map.eggId) {
      this.expedition3D = new ExpeditionObjects3D(engine.map.eggId, this.textures);
      this.scene.add(this.expedition3D.group);
    }

    // Build Open-World 3D Landmarks (Hidden Chests, Regional NPC, Arcane Portal, Rare Elite Halos)
    this.openWorld3D = new OpenWorldObjects3D(engine, this.textures);
    this.scene.add(this.openWorld3D.group);

    if (options?.worldTile) {
      if (isSeason2TileId(options.worldTile.id)) {
        this.season2Env3D = buildSeason2Environment3D(
          options.worldTile,
          engine.worldSize,
          this.textures,
          palette,
          castShadows,
          quality
        );
        this.scene.add(this.season2Env3D.group);
      }
      this.worldTransitions3D = new WorldTransitions3D(
        options.worldTile,
        engine.worldSize,
        quality === 'mobile_eco'
      );
      this.scene.add(this.worldTransitions3D.group);
      this.mapLandmarks3D = buildMapLandmarks3D(
        options.worldTile,
        engine.worldSize,
        this.textures,
        quality === 'mobile_eco'
      );
      if (this.mapLandmarks3D) {
        this.scene.add(this.mapLandmarks3D.group);
        if (this.scene.fog) {
          this.scene.fog.color.lerp(
            new THREE.Color(this.mapLandmarks3D.artSpec.fogTintHex),
            this.mapLandmarks3D.artSpec.fogBlend
          );
        }
      }
    }

    // Build 3D Combat VFX Manager
    this.vfx = new VfxManager3D(this.textures, quality);
    this.scene.add(this.vfx.group);

    // Initial camera & player position
    this.prevCritHits = engine.critHits;
    this.prevSpecialCasts = engine.specialCasts;
    this.camTargetX = toWorldX(engine.player.x);
    this.camTargetZ = toWorldZ(engine.player.y);
    const initTerrainY = safeFinite(engine.sampleTerrainHeight(engine.player.x, engine.player.y), 0);
    this.heroRig.root.position.set(this.camTargetX, initTerrainY, this.camTargetZ);
    this.heroRig.root.visible = true;
    this.heroRig.bodyPivot.visible = true;
    this.updateCameraTransform(0.016, engine);

    const initW = Math.max(1, container.clientWidth || window.innerWidth || 1280);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 720);

    // Setup Selective High-Threshold HDR Bloom with runtime FBO completeness verification
    this.buildPostProcessingComposer(initW, initH);

    this.resize(initW, initH);

    // Pre-warm shaders on hardware GPUs to eliminate first-frame combat hitch
    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.integrityMonitor.reportRecoveredAnomaly(
          'SHADER_OR_FBO_ERROR',
          `Falha ao pré-compilar shaders: ${msg}`,
          'Compilação preguiçosa ativada'
        );
      }
    }
  }

  private createEnvTexture(): THREE.Texture {
    // HDRI procedural noturno do bioma (céu + lua + clarão) em vez do
    // ambiente de estúdio genérico: reflexo combina com o dark fantasy.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const palette = this.cinematicPalette;
    const envScene = palette
      ? buildNightEnvironmentScene(palette)
      : new THREE.Scene();
    const tex = pmrem.fromScene(envScene, 0.04).texture;
    envScene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const mat of mats) mat.dispose();
    });
    pmrem.dispose();
    return tex;
  }

  private disposePostProcessingComposer(): void {
    if (this.cinematicFinalPass) {
      this.cinematicFinalPass.dispose();
      this.cinematicFinalPass = null;
    }
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.outputPass) {
      this.outputPass.dispose();
      this.outputPass = null;
    }
    if (this.renderPass) {
      this.renderPass.dispose();
      this.renderPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this.composerRenderTarget) {
      this.composerRenderTarget.dispose();
      this.composerRenderTarget = null;
    }
  }

  private buildPostProcessingComposer(initW: number, initH: number): void {
    this.disposePostProcessingComposer();

    if (
      this.isSoftwareGl ||
      this.disableComposer ||
      !this.userBloomEnabled ||
      this.quality === 'mobile_eco'
    ) {
      // No preset econômico nem montamos o composer: bloom desligado de verdade
      // (antes o passe nascia ligado mesmo no eco e só desligava ao mudar de tier).
      this.integrityMonitor.setMode('direct', 'Renderização direta WebGL ativa');
      return;
    }

    const gl = this.renderer.getContext();
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const hasColorBufferFloat = isWebGL2 && Boolean(gl.getExtension('EXT_color_buffer_float'));
    const hasColorBufferHalfFloat =
      isWebGL2 && Boolean(gl.getExtension('EXT_color_buffer_half_float'));
    const supportsHalfFloatRT = hasColorBufferFloat || hasColorBufferHalfFloat;

    // Em GPUs móveis (Adreno/Mali), MSAA + HalfFloatType em WebGLRenderTarget é causa clássica de quadro preto silencioso
    const allowMsaa =
      isWebGL2 && !this.isMobileDevice && (!supportsHalfFloatRT || hasColorBufferFloat);
    const dpr = this.cachedTargetDpr;
    const rtW = Math.max(1, Math.round(initW * dpr));
    const rtH = Math.max(1, Math.round(initH * dpr));

    const candidates: Array<{ type: THREE.TextureDataType; samples: number; label: string }> = [
      {
        type: supportsHalfFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType,
        samples: allowMsaa ? (this.quality === 'high' ? 4 : this.quality === 'balanced' ? 2 : 0) : 0,
        label: 'HDR+MSAA',
      },
      {
        type: supportsHalfFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType,
        samples: 0,
        label: 'HDR no-MSAA',
      },
      {
        type: THREE.UnsignedByteType,
        samples: 0,
        label: 'LDR FBO',
      },
    ];

    let selectedRt: THREE.WebGLRenderTarget | null = null;
    const prevTarget = this.renderer.getRenderTarget();

    for (let i = 0; i < candidates.length; i++) {
      const cfg = candidates[i];
      if (i > 0 && cfg.samples === candidates[i - 1].samples && cfg.type === candidates[i - 1].type) {
        continue;
      }
      const rt = new THREE.WebGLRenderTarget(rtW, rtH, {
        type: cfg.type,
        samples: cfg.samples,
      });
      this.renderer.setRenderTarget(rt);
      const check = checkActiveFramebufferComplete(gl);
      if (check.complete) {
        selectedRt = rt;
        break;
      }
      rt.dispose();
    }

    this.renderer.setRenderTarget(prevTarget);

    if (!selectedRt) {
      this.integrityMonitor.reportRecoveredAnomaly(
        'SHADER_OR_FBO_ERROR',
        'Framebuffer HDR incompatível com o driver gráfico.',
        'Renderização direta segura ativada (sem FBO)'
      );
      this.integrityMonitor.setMode('direct');
      return;
    }

    try {
      this.composerRenderTarget = selectedRt;
      this.composer = new EffectComposer(this.renderer, selectedRt);
      this.composer.setPixelRatio(dpr);

      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);

      // Gama alta: bloom em resolução cheia; metade só balanced/eco.
      const bloomScale = this.isMobileDevice && this.quality !== 'high' ? 0.5 : 1.0;
      const profile = this.cinematicProfile;
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(initW * dpr * bloomScale)),
          Math.max(1, Math.floor(initH * dpr * bloomScale))
        ),
        this.baseBloomStrength,
        profile?.bloomRadius ?? 0.36,
        profile?.bloomThreshold ?? 0.92
      );
      this.bloomPass.enabled = this.adaptiveScaler.getState().allowBloom && this.userBloomEnabled;
      this.composer.addPass(this.bloomPass);

      // Passe final cinematográfico: color grading + motion blur leve.
      if (profile?.finalGradePass && this.cinematicPalette) {
        this.cinematicFinalPass = buildCinematicFinalPass(profile, this.cinematicPalette);
        this.composer.addPass(this.cinematicFinalPass.pass);
      }

      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);
      this.checkGlErrorNextFrame = true;
      this.integrityMonitor.setMode('composer', 'Pipeline HDR Bloom validado');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.disposePostProcessingComposer();
      this.integrityMonitor.reportRecoveredAnomaly(
        'SHADER_OR_FBO_ERROR',
        `Erro ao montar EffectComposer: ${msg}`,
        'Renderização direta segura ativada'
      );
      this.integrityMonitor.setMode('direct');
    }
  }

  private downgradeToDirectRender(reason: string): void {
    this.disableComposer = true;
    this.disposePostProcessingComposer();
    try {
      this.renderer.setRenderTarget(null);
      const gl = this.renderer.getContext();
      const dw = gl.drawingBufferWidth || Math.max(1, Math.round(this.width * this.cachedTargetDpr));
      const dh = gl.drawingBufferHeight || Math.max(1, Math.round(this.height * this.cachedTargetDpr));
      gl.viewport(0, 0, dw, dh);
    } catch {
      // Ignore if context is lost
    }
    this.integrityMonitor.reportRecoveredAnomaly(
      'SHADER_OR_FBO_ERROR',
      reason,
      'Alternado automaticamente para renderização WebGL direta'
    );
    this.integrityMonitor.setMode('direct');
  }

  public rebuildGpuResourcesInPlace(container?: HTMLElement): boolean {
    if (this.disposed) return false;
    try {
      const targetContainer = container ?? this.renderer.domElement.parentElement ?? this.container;
      const w = Math.max(1, targetContainer?.clientWidth || this.width || window.innerWidth || 1280);
      const h = Math.max(1, targetContainer?.clientHeight || this.height || window.innerHeight || 720);
      this.renderer.setRenderTarget(null);
      this.envTexture.dispose();
      this.envTexture = this.createEnvTexture();
      this.scene.environment = this.envTexture;
      for (const entry of Object.values(this.textures)) {
        if (entry && typeof entry === 'object' && 'isTexture' in entry) {
          (entry as THREE.Texture).needsUpdate = true;
        }
      }
      // Marca TODAS as texturas e materiais da cena (incluindo heróis, dragões, monstros e bioma) para re-upload na GPU
      this.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : mesh.material
            ? [mesh.material]
            : [];
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i] as THREE.MeshStandardMaterial & Record<string, unknown>;
          if (!mat) continue;
          const texKeys = ['map', 'bumpMap', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap'];
          for (let k = 0; k < texKeys.length; k++) {
            const tex = mat[texKeys[k]] as THREE.Texture | undefined;
            if (tex && tex.isTexture) {
              tex.needsUpdate = true;
            }
          }
          mat.needsUpdate = true;
        }
      });
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
      this.renderer.shadowMap.needsUpdate = true;
      this.buildPostProcessingComposer(w, h);
      this.width = 0;
      this.resize(w, h, true);
      this.checkGlErrorNextFrame = true;
      this.integrityMonitor.markContextRestored('Recursos GPU reconstruídos com sucesso');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.integrityMonitor.reportRenderFailure('CONTEXT_RESTORE_FAILED', msg);
      return false;
    }
  }

  public applyLiveSettings(settings: GameSettings): void {
    if (this.disposed) return;
    try {
      this.quality = resolvePerformancePreset(settings.performanceMode);
      this.adaptiveScaler.updateQuality(settings.performanceMode);
      this.resolutionScale = settings.resolutionScale ?? 1.0;
      this.userBloomEnabled = settings.bloomEnabled ?? true;
      this.userShadowsEnabled = settings.shadowsEnabled ?? true;

      // Eco ao vivo desliga o pesado na hora (céu, feixes, partículas e IBL).
      if (this.cinematicMapId) {
        this.cinematicProfile = resolveCinematicProfile(this.quality, this.cinematicMapId);
        this.baseBloomStrength = this.cinematicProfile.bloomStrength || this.baseBloomStrength;
        if (this.nightSky) this.nightSky.group.visible = this.cinematicProfile.skyDome;
        if (this.volumetricBeams) {
          this.volumetricBeams.group.visible = this.cinematicProfile.volumetricBeams;
        }
        this.ambientParticles?.setActiveCount(this.cinematicProfile.particleCount);
        this.scene.environment = this.cinematicProfile.environmentIbl ? this.envTexture : null;
      }

      const castShadows =
        !this.isSoftwareGl &&
        (!this.isMobileDevice || this.quality === 'high') &&
        this.userShadowsEnabled &&
        this.quality !== 'mobile_eco' &&
        this.adaptiveScaler.getState().allowDynamicShadows;
      this.keyLight.castShadow = castShadows;
      this.renderer.shadowMap.enabled = castShadows;
      if (castShadows) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      if (!this.userBloomEnabled || this.quality === 'mobile_eco') {
        this.disposePostProcessingComposer();
        this.renderer.setRenderTarget(null);
        if (this.integrityMonitor.getMode() === 'composer') {
          this.integrityMonitor.setMode('direct', 'Bloom desativado pelo jogador');
        }
      } else if (!this.isSoftwareGl && !this.disableComposer) {
        if (!this.composer) {
          this.buildPostProcessingComposer(Math.max(1, this.width), Math.max(1, this.height));
        } else if (this.bloomPass) {
          this.bloomPass.enabled = this.adaptiveScaler.getState().allowBloom;
          this.integrityMonitor.setMode(
            this.bloomPass.enabled ? 'composer' : 'direct',
            'Preferência de Bloom atualizada'
          );
        }
      }

      this.checkGlErrorNextFrame = true;
      if (this.width > 0 && this.height > 0) {
        this.resize(this.width, this.height, true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.downgradeToDirectRender(`Erro ao aplicar configurações de vídeo: ${msg}`);
    }
  }

  public getDiagnostics(): GraphicsDiagnosticsSnapshot {
    return this.integrityMonitor.getSnapshot();
  }

  public getEntityDiagnostics(): EntityDiagnosticsSnapshot {
    return this.entityDiag.getSnapshot();
  }

  public getRenderStats(): {
    renderFrameCount: number;
    width: number;
    height: number;
    contextLost: boolean;
    disposed: boolean;
    usingComposer: boolean;
    domConnected: boolean;
    cameraFinite: boolean;
    consecutiveBlackProbes: number;
  } {
    return {
      renderFrameCount: this.renderFrameCount,
      width: this.width,
      height: this.height,
      contextLost: this.contextLost,
      disposed: this.disposed,
      usingComposer:
        Boolean(this.composer) &&
        Boolean(this.bloomPass?.enabled) &&
        this.integrityMonitor.getMode() === 'composer',
      domConnected: Boolean(this.renderer.domElement?.parentElement),
      cameraFinite:
        isVector3Finite(this.camera.position) &&
        isMatrix4Finite(this.camera.matrixWorld) &&
        isMatrix4Finite(this.camera.projectionMatrix),
      consecutiveBlackProbes: this.consecutiveBlackProbes,
    };
  }

  private computeTargetDpr(): number {
    return computeResponsiveDpr({
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      userResolutionScale: this.resolutionScale,
      adaptiveScaleMultiplier: this.adaptiveScaler.getState().scaleMultiplier,
      isMobileDevice: this.isMobileDevice,
      quality: this.quality,
      isSoftwareGl: this.isSoftwareGl,
    });
  }

  public getAdaptiveQualityState(): AdaptiveQualityState {
    return this.adaptiveScaler.getState();
  }

  private applyAdaptiveQuality(state: AdaptiveQualityState): void {
    if (this.bloomPass) {
      const nextBloom = state.allowBloom && this.userBloomEnabled;
      this.bloomPass.enabled = nextBloom;
      if (!nextBloom && this.integrityMonitor.getMode() === 'composer') {
        this.renderer.setRenderTarget(null);
        this.integrityMonitor.setMode('direct', 'Qualidade adaptativa desativou Bloom');
      } else if (nextBloom && this.composer && this.integrityMonitor.getMode() === 'direct') {
        this.checkGlErrorNextFrame = true;
        this.integrityMonitor.setMode('composer', 'Qualidade adaptativa reativou Bloom');
      }
    }

    if (this.userShadowsEnabled && this.quality !== 'mobile_eco' && !this.isSoftwareGl) {
      this.keyLight.castShadow = state.allowDynamicShadows;
      this.renderer.shadowMap.enabled = state.allowDynamicShadows;
      this.renderer.shadowMap.autoUpdate = state.allowDynamicShadows && state.shadowUpdateInterval <= 1;
      if (state.allowDynamicShadows) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    if (this.width > 0 && this.height > 0) {
      this.resize(this.width, this.height, true);
    }
  }

  public adjustZoom(delta: number): void {
    if (!Number.isFinite(delta)) return;
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom + delta, 0.78, 1.32);
  }

  public setMountCosmetics(appearance: DragonMountCosmeticAppearance | null): void {
    this.mountAppearance = appearance;
    this.companionRig?.applyMountCosmetics?.(appearance);
  }

  public resize(width: number, height: number, forceDprRefresh = false): void {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      // Ignora colapsos transitórios de layout (0x0) sem destruir o buffer atual válido
      return;
    }
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height && !forceDprRefresh) return;

    if (w !== this.width || h !== this.height || forceDprRefresh) {
      this.cachedTargetDpr = this.computeTargetDpr();
    }
    const desiredDpr = safeFinite(this.cachedTargetDpr, 1);
    const dprChanged = Math.abs(this.renderer.getPixelRatio() - desiredDpr) >= 0.01;
    if (dprChanged) {
      this.renderer.setPixelRatio(desiredDpr);
    }
    if (w === this.width && h === this.height && !dprChanged) return;
    this.width = w;
    this.height = h;
    this.camera.aspect = THREE.MathUtils.clamp(w / Math.max(1, h), 0.25, 4.0);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);

    if (this.composer && this.composerRenderTarget) {
      try {
        this.composer.setPixelRatio(desiredDpr);
        this.composer.setSize(w, h);
        this.checkGlErrorNextFrame = true;
        if (this.bloomPass) {
          const bloomScale =
            this.quality === 'mobile_eco' || this.adaptiveScaler.getState().tier >= 1 ? 0.5 : 1.0;
          this.bloomPass.setSize(
            Math.max(1, Math.floor(w * desiredDpr * bloomScale)),
            Math.max(1, Math.floor(h * desiredDpr * bloomScale))
          );
        }
        // Valida completude do FBO após redimensionamento (crítico em Adreno/Mali durante troca de orientação Android)
        if (this.bloomPass?.enabled && this.integrityMonitor.getMode() === 'composer') {
          const gl = this.renderer.getContext();
          const prevTarget = this.renderer.getRenderTarget();
          this.renderer.setRenderTarget(this.composerRenderTarget);
          const check = checkActiveFramebufferComplete(gl);
          this.renderer.setRenderTarget(prevTarget);
          if (!check.complete) {
            this.downgradeToDirectRender(
              `Framebuffer HDR incompleto após redimensionamento (${check.status})`
            );
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.downgradeToDirectRender(`Erro ao redimensionar EffectComposer: ${msg}`);
      }
    }
  }

  private updateCameraTransform(dt: number, engine: DarkoriaEngine): void {
    const rawPx = toWorldX(safeFinite(engine.player.x, engine.worldSize * 0.5));
    const rawPz = toWorldZ(safeFinite(engine.player.y, engine.worldSize * 0.5));
    const px = safeFinite(rawPx, 0);
    const pz = safeFinite(rawPz, 0);

    // Smooth exponential camera follow (immune to NaN latching)
    this.camTargetX = safeDamp(this.camTargetX, px, 8.5, dt, px);
    this.camTargetZ = safeDamp(this.camTargetZ, pz, 8.5, dt, pz);

    // Automatically widen isometric framing slightly during boss encounters, portrait phones, or aerial flight
    const aspect = this.width / Math.max(1, this.height);
    const portraitBoost =
      aspect < 0.7 ? 1.32 : aspect < 0.88 ? 1.22 : aspect < 1.15 ? 1.1 : aspect > 1.85 ? 0.94 : 1.0;
    const bossBoost = engine.enemies.some((e) => e.kind === 'boss') ? 1.1 : 1.0;
    const altWorld = safeFinite(this.activeMountAltWorld, 0);
    const altNorm = THREE.MathUtils.clamp(altWorld / 4.2, 0, 1);
    const flightZoomBoost = 1 + altNorm * 0.28 + (this.activeMountBoost ? 0.06 : 0);
    const desiredZoom = safeFinite(this.targetZoom, 1.0) * portraitBoost * bossBoost * flightZoomBoost;
    this.zoomFactor = THREE.MathUtils.clamp(
      safeDamp(this.zoomFactor, desiredZoom, 4.5, dt, 1.0),
      0.72,
      1.95
    );

    const desiredFov = 38 + altNorm * 2.6 + (this.activeMountBoost ? 1.8 : 0);
    const nextFov = safeDamp(this.camera.fov, desiredFov, 5.5, dt, 38);
    if (Math.abs(nextFov - this.camera.fov) > 0.04) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.microShakeTime > 0) {
      this.microShakeTime = Math.max(0, this.microShakeTime - dt);
      if (this.microShakeTime === 0) {
        this.microShakeMag = 0;
      }
    }

    let shakeX = 0;
    let shakeZ = 0;
    if (engine.settings.screenShake) {
      let totalMag = 0;
      if (engine.shakeTime > 0) {
        totalMag += Math.min(0.45, engine.shakeIntensity * 0.032) * (engine.shakeTime / 0.25);
      }
      if (this.microShakeTime > 0) {
        const t = this.microShakeTime / Math.max(0.001, this.microShakeDuration);
        totalMag += this.microShakeMag * t * t;
      }
      totalMag = safeFinite(Math.min(0.52, totalMag), 0);
      if (totalMag > 0.001) {
        shakeX = (Math.random() - 0.5) * totalMag;
        shakeZ = (Math.random() - 0.5) * totalMag;
      }
    }

    // Isometric angled top-down offset (~52 deg pitch, cardinal screen alignment for natural joystick)
    const safeZoom = safeFinite(this.zoomFactor, 1.0);
    const camHeight = safeFinite(20.5 * safeZoom + altWorld * 0.72, 20.5);
    const camBack = safeFinite(15.8 * safeZoom, 15.8);
    const lookAtY = safeFinite(0.75 + altWorld * 0.65, 0.75);
    this.camera.position.set(
      safeFinite(this.camTargetX + shakeX, this.camTargetX),
      camHeight,
      safeFinite(this.camTargetZ + camBack + shakeZ, this.camTargetZ + camBack)
    );
    this.camera.lookAt(this.camTargetX + shakeX * 0.4, lookAtY, this.camTargetZ + shakeZ * 0.4);
    this.camera.updateMatrixWorld();

    if (
      !isVector3Finite(this.camera.position) ||
      !isMatrix4Finite(this.camera.matrixWorld) ||
      !isMatrix4Finite(this.camera.projectionMatrix)
    ) {
      this.camTargetX = px;
      this.camTargetZ = pz;
      this.zoomFactor = 1.0;
      this.camera.aspect = Math.max(0.25, this.width / Math.max(1, this.height));
      this.camera.updateProjectionMatrix();
      this.camera.position.set(px, 20.5, pz + 15.8);
      this.camera.lookAt(px, 0.75, pz);
      this.camera.updateMatrixWorld();
      this.integrityMonitor.reportRecoveredAnomaly(
        'NAN_CAMERA_OR_SCENE',
        'Matriz ou posição de câmera inválida detectada.',
        'Câmera reposicionada automaticamente no herói'
      );
    }

    // Keep shadow-casting directional key light tightly centered on hero
    this.keyLight.position.set(this.camTargetX + 14, 28, this.camTargetZ + 16);
    this.keyLight.target.position.set(this.camTargetX, 0, this.camTargetZ);
    this.keyLight.target.updateMatrixWorld();

    // Organic enchanted hero aura flicker + soft rim backlight + facial fill + foot indicator ring
    const elapsedSafe = safeFinite(engine.elapsedSec, 0);
    this.heroLight.position.set(px, 2.35 + altWorld, pz);
    this.heroLight.intensity = 2.45 + Math.sin(elapsedSafe * 7.2) * 0.25;
    this.heroRimLight.position.set(px - 2.2, 2.9 + altWorld, pz - 2.4);
    this.heroFaceFillLight.position.set(px + 0.55, 1.85 + altWorld, pz + 1.85);
    this.heroFootRingGroup.position.set(px, 0, pz);
    this.heroFootRingMat.opacity = 0.3 + Math.sin(elapsedSafe * 3.0) * 0.07;
  }

  private syncLocalCompanionRig(engine: DarkoriaEngine): void {
    if (!engine.companion) {
      if (this.companionFx) {
        this.companionFx.dispose();
        this.companionFx = null;
      }
      if (this.companionRig) {
        this.scene.remove(this.companionRig.root);
        this.companionRig.dispose();
        this.companionRig = null;
        this.companionKey = null;
        this.entityDiag.removeEntity('local_dragon');
      }
      return;
    }

    const evoStage = getDragonEvolutionStage(engine.companion.level).stage;
    const nextKey = `${engine.companion.dragonId}:${evoStage}`;
    if (this.companionRig && this.companionKey === nextKey) {
      return;
    }

    if (this.companionFx) {
      this.companionFx.dispose();
      this.companionFx = null;
    }
    if (this.companionRig) {
      this.scene.remove(this.companionRig.root);
      this.companionRig.dispose();
      this.companionRig = null;
    }

    const tierMap: Record<DragonEvolutionStage, number> = {
      filhote: 1,
      jovem: 2,
      adulto: 3,
      ancestral: 4,
      lendario: 5,
    };
    this.companionTier = tierMap[evoStage] ?? 2;
    const dragonLoadStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const companionDragonId = engine.companion.dragonId;
    this.companionRig = this.modelFactory.createCompanionDragonRig(
      companionDragonId,
      evoStage,
      () => {
        const tint = this.dragonSkinTints[companionDragonId];
        if (tint && this.companionRig) {
          applySkinTintToModel(this.companionRig.root, tint);
        }
      }
    );
    {
      const tint = this.dragonSkinTints[companionDragonId];
      if (tint) applySkinTintToModel(this.companionRig.root, tint);
    }
    const dragonLoadTimeMs =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - dragonLoadStartMs;
    this.companionRig.setAlwaysVisible?.(true);
    this.companionRig.root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = false;
      }
    });
    this.companionRig.root.visible = true;
    if (this.companionRig.bodyPivot) {
      this.companionRig.bodyPivot.visible = true;
    }
    this.companionRig.applyMountCosmetics?.(this.mountAppearance);
    const companionInitY = safeFinite(
      engine.sampleTerrainHeight(engine.companion.x, engine.companion.y),
      0
    );
    this.companionRig.root.position.set(
      toWorldX(engine.companion.x),
      companionInitY,
      toWorldZ(engine.companion.y)
    );
    this.scene.add(this.companionRig.root);
    // Efeitos elementais da raça no dragão do jogador (preset gráfico
    // respeitado: eco desliga). Remotos ficam sem FX p/ não pesar.
    this.companionFx = new DragonElementalFx(
      engine.companion.dragonId,
      this.isSoftwareGl ? 'mobile_eco' : this.quality
    );
    this.companionRig.root.add(this.companionFx.group);
    this.companionKey = nextKey;
    this.entityDiag.recordEntityLoaded({
      entityKey: 'local_dragon',
      kind: 'dragon',
      modelId: engine.companion.dragonId,
      stage: evoStage,
      source: 'procedural',
      loadTimeMs: dragonLoadTimeMs,
      root: this.companionRig.root,
      bodyPivot: this.companionRig.bodyPivot,
      lod: this.companionRig.lod,
    });
  }


  /** Lê 5 pixels do quadro recém-desenhado: false = tela 100% preta. */
  private probeFrameNotBlack(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
    const drawingW = gl.drawingBufferWidth || Math.round(this.width * this.cachedTargetDpr);
    const drawingH = gl.drawingBufferHeight || Math.round(this.height * this.cachedTargetDpr);
    return verifyFramebufferNotPureBlack(gl, drawingW, drawingH);
  }

  /**
   * Reset de emergência anti-tela-preta, sem reconstruir a cena:
   * restaura fundo/névoa/exposição/luzes, recoloca a câmera no herói e
   * oculta VFX e corpos em morte por instantes (efeito com valor inválido
   * envenena o bloom e apaga a tela inteira, inclusive após a vitória).
   */
  private emergencyResetRenderState(engine: DarkoriaEngine, px: number, pz: number): void {
    this.scene.background = new THREE.Color(this.fallbackBgHex);
    if (
      !(this.scene.fog instanceof THREE.FogExp2) ||
      !Number.isFinite(this.scene.fog.density) ||
      this.scene.fog.density > 0.03
    ) {
      this.scene.fog = new THREE.FogExp2(this.fallbackBgHex, this.initialFogDensity);
    }
    this.renderer.toneMappingExposure = 1.42;
    this.renderer.setRenderTarget(null);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, Math.max(1, this.width), Math.max(1, this.height));
    this.hemiLight.visible = true;
    this.hemiLight.intensity = Math.max(safeFinite(this.hemiLight.intensity, 0), 1.55);
    this.keyLight.visible = true;
    this.keyLight.intensity = Math.max(safeFinite(this.keyLight.intensity, 0), 1.6);
    this.rimLight.visible = true;
    this.rimLight.intensity = Math.max(safeFinite(this.rimLight.intensity, 0), 0.8);
    this.heroLight.visible = true;
    this.camTargetX = px;
    this.camTargetZ = pz;
    this.zoomFactor = 1.0;
    this.updateCameraTransform(0.016, engine);
    this.env3D.group.visible = true;
    if (this.season2Env3D) this.season2Env3D.group.visible = true;
    this.openWorld3D.group.visible = true;
    this.heroRig.root.visible = true;
    this.heroRig.bodyPivot.visible = true;
    if (this.companionRig) this.companionRig.root.visible = true;
    this.vfx.group.visible = false;
    this.vfxHiddenUntilElapsedSec = safeFinite(engine.elapsedSec, 0) + 1.5;
    for (let i = 0; i < this.dyingRigs.length; i++) {
      this.dyingRigs[i].rig.root.visible = false;
    }
  }

  /**
   * Recuperação escalonada da tela preta, no mesmo quadro em que a sonda
   * detecta: sai do composer, tenta o reset de emergência e só então pede
   * reconstrução completa (com cooldown). Retorna sempre true (quadro
   * tratado); quem chama encerra o quadro.
   */
  private recoverFromBlackFrame(
    engine: DarkoriaEngine,
    px: number,
    pz: number,
    useComposer: boolean,
    gl: WebGLRenderingContext | WebGL2RenderingContext
  ): void {
    this.consecutiveBlackProbes += 1;
    let action = decideBlackFrameRecovery({
      usingComposer: useComposer,
      emergencyResetAttempted: this.blackEmergencyResetAttempted,
      msSinceLastRebuild: Date.now() - this.lastBlackRebuildAtMs,
    });

    if (action === 'downgrade_direct') {
      this.downgradeToDirectRender(
        'Quadro preto silencioso detectado no EffectComposer HDR; ativando modo direto.'
      );
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      if (this.probeFrameNotBlack(gl)) {
        this.consecutiveBlackProbes = 0;
        this.blackEmergencyResetAttempted = false;
        return;
      }
      action = 'emergency_reset';
    }

    if (action === 'emergency_reset') {
      this.blackEmergencyResetAttempted = true;
      this.emergencyResetRenderState(engine, px, pz);
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      if (this.probeFrameNotBlack(gl)) {
        this.consecutiveBlackProbes = 0;
        this.integrityMonitor.reportRecoveredAnomaly(
          'BLACK_FRAME_DETECTED',
          'Tela preta detectada durante o combate.',
          'Câmera, luzes e fundo restaurados; VFX oculto por instantes'
        );
        return;
      }
      // Continua preto mesmo sem VFX: devolve a visibilidade e escala.
      this.vfx.group.visible = true;
      action = decideBlackFrameRecovery({
        usingComposer: false,
        emergencyResetAttempted: true,
        msSinceLastRebuild: Date.now() - this.lastBlackRebuildAtMs,
      });
    }

    if (action === 'rebuild_scene' && !this.rebuildRequested) {
      this.lastBlackRebuildAtMs = Date.now();
      const directive = this.integrityMonitor.reportRenderFailure(
        'BLACK_FRAME_DETECTED',
        'Buffer WebGL retornou apenas pixels pretos durante o combate.'
      );
      if (directive === 'rebuild_scene') {
        this.rebuildRequested = true;
        this.onRequestSceneRebuild?.('black_frame_detected');
      }
    }
    // 'wait': cooldown entre reconstruções; a sonda continua vigiando.
  }

  public syncAndRender(engine: DarkoriaEngine, rawDt: number): void {
    if (this.disposed) return;

    const gl = this.renderer.getContext();
    if (this.contextLost || gl.isContextLost?.()) {
      if (!this.contextLost) {
        this.contextLost = true;
        this.integrityMonitor.markContextLost('Contexto WebGL perdido durante o quadro de renderização.');
      }
      return;
    }

    // Garante que o canvas WebGL permaneça anexado ao contêiner da arena
    if (!this.renderer.domElement.parentElement && this.container?.isConnected) {
      this.container.appendChild(this.renderer.domElement);
    }

    // Garante que background e fog da cena nunca fiquem nulos ou preto puro
    if (!(this.scene.background instanceof THREE.Color)) {
      this.scene.background = new THREE.Color(this.fallbackBgHex);
    }

    if (this.width <= 1 || this.height <= 1) {
      const parent = this.renderer.domElement.parentElement ?? this.container;
      const pw = parent?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 0);
      const ph = parent?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 0);
      if (pw > 1 && ph > 1) {
        this.resize(pw, ph, true);
      }
    }

    const safeRawDt = safeFinite(rawDt, 0.016);
    const dt = Math.min(0.05, Math.max(0.001, safeRawDt));
    const frozen =
      engine.isPaused ||
      Boolean(engine.pendingLevelUpChoices) ||
      Boolean(engine.pendingEggDiscovery);
    const adaptiveState = this.adaptiveScaler.recordFrame(safeRawDt, frozen);
    if (adaptiveState.changed) {
      this.applyAdaptiveQuality(adaptiveState);
    }
    this.renderFrameCount += 1;
    if (
      adaptiveState.allowDynamicShadows &&
      adaptiveState.shadowUpdateInterval > 1 &&
      this.renderFrameCount % adaptiveState.shadowUpdateInterval === 0
    ) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    const simDt = frozen ? 0 : dt;
    const elapsed = safeFinite(engine.elapsedSec, 0);

    // 1. Update 3D Environment animations (seal, braziers, crystals, motes)
    if (!frozen) {
      this.env3D.update(elapsed, simDt);
    }
    if (this.expedition3D) {
      this.expedition3D.sync(engine, elapsed);
    }
    this.openWorld3D.sync(engine, elapsed);
    if (this.worldTransitions3D && !frozen) {
      this.worldTransitions3D.update(elapsed, engine);
    }
    if (this.mapLandmarks3D && !frozen) {
      this.mapLandmarks3D.update(elapsed, simDt);
    }

    // 2. Sync & Animate Sculpted 3D Hero Rig & Companion Dragon (including real Saddle Attachment & Aerial Flight)
    const px = safeFinite(toWorldX(safeFinite(engine.player.x, engine.worldSize * 0.5)), 0);
    const pz = safeFinite(toWorldZ(safeFinite(engine.player.y, engine.worldSize * 0.5)), 0);
    const terrainHeightY = safeFinite(engine.sampleTerrainHeight(engine.player.x, engine.player.y), 0);
    this.syncLocalCompanionRig(engine);

    const mountPhase: DragonMountPhase = engine.companion?.mountPhase ?? 'dismounted';
    const altMeters = safeFinite(engine.companion?.mountAltitude ?? 0, 0);
    // Voo autônomo desmontado e descida ao Montar também têm altitude visual.
    const autonomousAlt = safeFinite(engine.companion?.autonomousAltitude ?? 0, 0);
    const altWorld =
      mountPhase === 'dismounted' || mountPhase === 'mounting'
        ? Math.max(0, autonomousAlt * 0.045)
        : Math.max(0, altMeters * 0.045);
    const isMountBoost = Boolean(engine.companion?.mountBoost);
    // Câmera só sobe montado; dragão autônomo alto não arrasta a câmera do herói.
    this.activeMountAltWorld = mountPhase === 'dismounted' || mountPhase === 'mounting' ? 0 : altWorld;
    this.activeMountBoost = isMountBoost && mountPhase !== 'dismounted';

    // Céu/partículas/feixes acompanham o herói; motion blur segue a
    // velocidade e o voo (leve, com teto — parado é zero).
    if (!frozen) {
      if (this.nightSky?.group.visible) this.nightSky.update(elapsed, px, pz);
      if (this.volumetricBeams?.group.visible) {
        this.volumetricBeams.update(elapsed, px, pz);
      }
      this.ambientParticles?.update(elapsed, simDt, px, pz);
    }
    if (this.cinematicFinalPass && this.cinematicProfile) {
      const speed = Math.hypot(
        safeFinite(engine.player.vx, 0),
        safeFinite(engine.player.vy, 0)
      );
      const amount = frozen
        ? 0
        : computeMotionBlurAmount(
            speed,
            // Só voando de verdade: montado no chão lutando fica nítido.
            mountPhase === 'flying' || mountPhase === 'gliding',
            this.activeMountBoost,
            this.cinematicProfile
          );
      this.cinematicFinalPass.setMotion(
        amount,
        safeFinite(engine.player.vx, 0),
        -safeFinite(engine.player.vy, 0) * 0.7
      );
    }

    // Na descida do Montar o herói só sobe na sela quando o dragão chega
    // perto; antes disso ele fica no chão (sem teleporte atrás do dragão).
    const recallDist = engine.companion
      ? Math.hypot(engine.companion.x - engine.player.x, engine.companion.y - engine.player.y)
      : 0;
    const targetMountBlend =
      mountPhase === 'dismounted'
        ? 0
        : mountPhase === 'mounting'
          ? recallDist < 120 && autonomousAlt < 8
            ? 0.85
            : 0
          : mountPhase === 'dismounting'
            ? 0.2
            : 1.0;
    this.localMountBlend = THREE.MathUtils.clamp(
      safeDamp(this.localMountBlend, targetMountBlend, 14, dt, targetMountBlend),
      0,
      1
    );

    const dx = this.companionRig && engine.companion
      ? safeFinite(toWorldX(safeFinite(engine.companion.x, engine.player.x)), px)
      : px;
    const dz = this.companionRig && engine.companion
      ? safeFinite(toWorldZ(safeFinite(engine.companion.y, engine.player.y)), pz)
      : pz;
    const companionTerrainY = engine.companion
      ? safeFinite(engine.sampleTerrainHeight(engine.companion.x, engine.companion.y), 0)
      : terrainHeightY;

    if (this.companionRig && engine.companion) {
      this.companionRig.root.position.set(dx, companionTerrainY + altWorld, dz);
      this.companionRig.root.visible = true;
      if (this.companionRig.bodyPivot) {
        this.companionRig.bodyPivot.visible = true;
      }
      try {
        this.companionRig.update(engine.companion, elapsed, simDt);
      } catch (err) {
        this.entityDiag.recordAnimationError('local_dragon', err);
      }
      this.companionFx?.update(simDt);

      if (!frozen) {
        const dragonDef = DRAGON_EGG_MAP[engine.companion.dragonId];
        const frenzyActive = engine.dragonFrenzyTimer > 0;
        const astralTrail =
          this.mountAppearance?.flightVfxId === 'mount_flight_rastro_astral' &&
          mountPhase !== 'dismounted';
        const trailInterval = isMountBoost
          ? this.quality === 'mobile_eco' || adaptiveState.tier >= 2
            ? 0.065
            : 0.032
          : frenzyActive
            ? this.quality === 'mobile_eco' || adaptiveState.tier >= 2
              ? 0.085
              : 0.042
            : this.quality === 'mobile_eco' || adaptiveState.tier >= 2
              ? 0.14
              : 0.075;
        this.dragonTrailAccum += simDt;
        if (this.dragonTrailAccum >= trailInterval) {
          this.dragonTrailAccum = 0;
          const tailOffset = -0.48;
          const tx = dx - Math.cos(engine.companion.facingAngle) * tailOffset;
          const tz = dz - Math.sin(engine.companion.facingAngle) * tailOffset;
          this.vfx.spawnDragonTrailMote(
            tx,
            1.75 + this.companionTier * 0.08 + altWorld,
            tz,
            astralTrail
              ? '#E879F9'
              : frenzyActive
                ? '#A855F7'
                : dragonDef.primaryColor,
            astralTrail
              ? '#FDE047'
              : frenzyActive
                ? '#FBBF24'
                : dragonDef.glowColor,
            frenzyActive || isMountBoost
              ? Math.min(5, this.companionTier + 1)
              : this.companionTier
          );
        }

        // Landing impact burst when touching down from flight
        const wasAirborne =
          this.prevMountPhase === 'flying' ||
          this.prevMountPhase === 'gliding' ||
          this.prevMountPhase === 'landing' ||
          this.prevMountPhase === 'taking_off';
        if (
          wasAirborne &&
          (mountPhase === 'mounted_ground' || mountPhase === 'dismounted')
        ) {
          const solarLanding =
            this.mountAppearance?.landingVfxId === 'mount_landing_onda_solar';
          const landCol = solarLanding ? '#FDE047' : dragonDef.glowColor;
          this.vfx.spawnLocalRing(dx, dz, landCol, 0.55, 3.4 + this.companionTier * 0.35, 0.48);
          this.vfx.spawnBurst3D(
            dx,
            0.38,
            dz,
            landCol,
            this.quality === 'mobile_eco' ? 6 : 12,
            5.8,
            0.85,
            2.4
          );
        }

        if (frenzyActive) {
          const enteredFrenzy = this.prevDragonFrenzyTimer <= 0;
          this.frenzyRingAccum += simDt;
          if (enteredFrenzy || this.frenzyRingAccum >= 1.15) {
            this.frenzyRingAccum = 0;
            this.vfx.spawnLocalRing(
              dx,
              dz,
              '#FBBF24',
              0.45,
              2.8 + this.companionTier * 0.35,
              0.42
            );
            if (enteredFrenzy) {
              this.vfx.spawnBurst3D(dx, 1.5 + altWorld, dz, '#A855F7', 12, 6.2, 1.05, 3.0);
            }
          }
        } else {
          this.frenzyRingAccum = 0;
        }
        this.prevDragonFrenzyTimer = engine.dragonFrenzyTimer;

        if (engine.companion.skillAnimTimer > this.prevDragonSkillAnim + 0.1) {
          this.companionFx?.burst(1.6);
          this.vfx.spawnLocalRing(
            dx,
            dz,
            dragonDef.glowColor,
            0.45,
            2.2 + this.companionTier * 0.35,
            0.42
          );
        }
        // Sopro pela boca: quando o ataque do dragão dispara (acompanhando,
        // montado no chão ou voando), acende o fogo na boca do modelo e
        // joga a rajada elemental na direção que ele está olhando.
        if (
          engine.companion.attackAnimTimer > this.prevDragonAttackAnim + 0.1 ||
          engine.companion.skillAnimTimer > this.prevDragonSkillAnim + 0.1
        ) {
          this.companionRig?.triggerFireBreath?.(0.55);
          const face = engine.companion.facingAngle;
          // Origem na boca do modelo (âncora da cabeça); fallback calculado.
          let mouthX = dx + Math.cos(face) * 1.1;
          let mouthZ = dz + Math.sin(face) * 1.1;
          let mouthY = companionTerrainY + altWorld + 1.35 + this.companionTier * 0.12;
          if (this.companionRig?.mouthAnchor) {
            this.companionRig.root.updateMatrixWorld(true);
            this.companionRig.mouthAnchor.getWorldPosition(_tmpSaddleWorldPos);
            mouthX = _tmpSaddleWorldPos.x;
            mouthY = _tmpSaddleWorldPos.y;
            mouthZ = _tmpSaddleWorldPos.z;
          }
          for (let i = 0; i < 4; i++) {
            const dist = i * 1.05;
            this.vfx.spawnBurst3D(
              mouthX + Math.cos(face) * dist,
              mouthY - i * 0.16,
              mouthZ + Math.sin(face) * dist,
              i % 2 === 0 ? dragonDef.primaryColor : dragonDef.glowColor,
              this.quality === 'mobile_eco' ? 5 : 9,
              5.6,
              0.5,
              2.6
            );
          }
        }
        this.prevDragonSkillAnim = engine.companion.skillAnimTimer;
        this.prevDragonAttackAnim = engine.companion.attackAnimTimer;
      }
    }
    this.prevMountPhase = mountPhase;

    const riderMoving = Math.hypot(engine.player.vx, engine.player.vy) > 12;
    _tmpRiderMountPose.active = this.localMountBlend > 0.01;
    _tmpRiderMountPose.blend = this.localMountBlend;
    _tmpRiderMountPose.phase = mountPhase;
    _tmpRiderMountPose.leanPitch = safeFinite(engine.companion?.mountPitchAngle ?? 0, 0) * 0.55;
    _tmpRiderMountPose.bankRoll = safeFinite(engine.companion?.mountBankAngle ?? 0, 0);
    _tmpRiderMountPose.isMoving = riderMoving;
    _tmpRiderMountPose.isBoosting = isMountBoost;

    this.heroRig.root.visible = true;
    this.heroRig.bodyPivot.visible = true;
    try {
      this.heroRig.setMountPose?.(_tmpRiderMountPose);
      this.heroRig.update(engine.player, elapsed, simDt);
    } catch (err) {
      this.entityDiag.recordAnimationError('local_hero', err);
    }

    if (this.companionRig?.saddleAnchor && this.localMountBlend > 0.005) {
      this.companionRig.root.updateMatrixWorld(true);
      this.companionRig.saddleAnchor.getWorldPosition(_tmpSaddleWorldPos);
      // Montado = sobre o dorso: nunca no chão dentro do dragão, mesmo
      // se a âncora do modelo vier baixa (montaria é o coração da T2).
      const seatY = resolveMountedRiderSeatY({
        saddleWorldY: _tmpSaddleWorldPos.y,
        terrainY: terrainHeightY,
        altitudeWorldY: altWorld,
        tier: this.companionTier,
      });
      this.heroRig.root.position.set(
        THREE.MathUtils.lerp(px, _tmpSaddleWorldPos.x, this.localMountBlend),
        THREE.MathUtils.lerp(terrainHeightY, seatY, this.localMountBlend),
        THREE.MathUtils.lerp(pz, _tmpSaddleWorldPos.z, this.localMountBlend)
      );
      this.heroFootRingGroup.visible = mountPhase === 'dismounted';
    } else {
      this.heroRig.root.position.set(px, terrainHeightY, pz);
      this.heroFootRingGroup.position.y = terrainHeightY;
      this.heroFootRingGroup.visible = true;
    }

    if (this.weaponAuraGroups.length > 0) {
      const isSwinging = engine.player.swingAnimTimer > 0;
      const swingBoost = isSwinging ? 1.24 : 1.0;
      for (let g = 0; g < this.weaponAuraGroups.length; g++) {
        const auraGroup = this.weaponAuraGroups[g];
        const motes = this.weaponAuraMotes[g] ?? [];
        auraGroup.scale.setScalar(swingBoost);
        auraGroup.rotation.y = elapsed * (isSwinging ? 5.2 : 2.8) * (g % 2 === 0 ? 1 : -1);
        for (let m = 0; m < motes.length; m++) {
          const mote = motes[m];
          const a =
            elapsed * (isSwinging ? 5.8 : 3.4) +
            (Math.PI * 2 * m) / Math.max(1, motes.length);
          const orbitR = isSwinging ? 0.42 : 0.36;
          mote.position.set(
            Math.cos(a) * orbitR,
            0.22 + Math.sin(elapsed * 4.2 + m * 1.4) * 0.16,
            Math.sin(a) * orbitR
          );
          mote.rotation.y = elapsed * 4.0 + m;
        }
      }
    }
    if (
      !frozen &&
      engine.player.swingAnimTimer > this.prevSwingAnimTimer + 0.04
    ) {
      const heroId = engine.hero.id;
      const swingFxColor =
        this.weaponSwingSparkHex ??
        (heroId === 'kael'
          ? '#38BDF8'
          : heroId === 'morvan'
            ? '#C084FC'
            : engine.hero.accentColor);
      this.vfx.spawnWeaponEnchantSpark(px, pz, engine.player.swingAngle, swingFxColor);
      if (heroId === 'kael' || heroId === 'morvan') {
        const reach = heroId === 'kael' ? 1.55 : 1.75;
        const fxX = px + Math.cos(engine.player.swingAngle) * reach;
        const fxZ = pz + Math.sin(engine.player.swingAngle) * reach;
        const secColor = heroId === 'kael' ? '#F59E0B' : '#A855F7';
        this.vfx.spawnBurst3D(
          fxX,
          1.28 + altWorld,
          fxZ,
          secColor,
          this.quality === 'mobile_eco' ? 3 : 5,
          heroId === 'kael' ? 4.8 : 4.2,
          heroId === 'kael' ? 0.68 : 0.78,
          heroId === 'kael' ? 2.4 : 1.4
        );
      }
    }
    this.prevSwingAnimTimer = engine.player.swingAnimTimer;

    if (!frozen && engine.dodgeActiveTimer > 0) {
      const isBurst = this.prevDodgeActiveTimer <= 0;
      this.vfx.spawnDashTrailVfx(px, pz, engine.player.facingAngle, engine.hero.accentColor, isBurst);
    }
    this.prevDodgeActiveTimer = engine.dodgeActiveTimer;

    // Reusable 3-PointLight Combat Pool (Slot 0: Burst/Special/Shockwave, Slots 1-2: Live Projectiles & Spells)
    const burstSlot = this.combatLightPool[0];
    if (!frozen && burstSlot) {
      if (
        engine.rings.length > 0 &&
        engine.rings[engine.rings.length - 1].life > engine.rings[engine.rings.length - 1].maxLife * 0.84
      ) {
        const latest = engine.rings[engine.rings.length - 1];
        burstSlot.light.color.set(latest.color);
        burstSlot.light.position.set(toWorldX(latest.x), 2.3, toWorldZ(latest.y));
        burstSlot.energy = Math.max(burstSlot.energy, 9.2);
      } else if (engine.slashes.length > 0 && burstSlot.energy < 2.6) {
        const s = engine.slashes[engine.slashes.length - 1];
        burstSlot.light.color.set(s.color);
        burstSlot.light.position.set(toWorldX(s.x), 1.8, toWorldZ(s.y));
        burstSlot.energy = 3.2;
      }

      if (burstSlot.energy > 0.05) {
        burstSlot.energy = safeDamp(burstSlot.energy, 0, 6.8, simDt, 0);
        burstSlot.light.intensity = burstSlot.energy;
      } else {
        burstSlot.energy = 0;
        burstSlot.light.intensity = 0;
      }
      this.fxLightEnergy = burstSlot.energy;

      // Slots 1 & 2: Dynamically track the 2 most prominent active projectiles/spells near the hero
      let bestIdxA = -1;
      let bestDistA = Infinity;
      let bestIdxB = -1;
      let bestDistB = Infinity;
      const projList = engine.projectiles;
      for (let i = 0; i < projList.length; i++) {
        const pr = projList[i];
        const dx = pr.x - engine.player.x;
        const dy = pr.y - engine.player.y;
        const dSq = dx * dx + dy * dy;
        // Prioritize radiant orbs/arrows and nearby active spells
        const weight = pr.style === 'orb' ? 0.55 : pr.style === 'arrow' ? 0.72 : 1.0;
        const score = dSq * weight;
        if (score < bestDistA) {
          bestDistB = bestDistA;
          bestIdxB = bestIdxA;
          bestDistA = score;
          bestIdxA = i;
        } else if (score < bestDistB) {
          bestDistB = score;
          bestIdxB = i;
        }
      }

      const trackedIndices = [bestIdxA, bestIdxB];
      const maxProjLightIntensity = this.quality === 'mobile_eco' ? 3.2 : 4.8;
      for (let s = 0; s < 2; s++) {
        const slot = this.combatLightPool[s + 1];
        const pIdx = trackedIndices[s];
        if (pIdx >= 0 && pIdx < projList.length) {
          const pr = projList[pIdx];
          // Blend projectile's real hue with rich arcane purple / icy blue / golden illumination
          const rawHex = pr.glowColor || pr.color;
          this.tmpLightColor.set(rawHex);
          if (pr.style === 'arrow') {
            this.tmpLightColor.lerp(
              this.tmpLightColor.b > this.tmpLightColor.r ? this.colorIceBlue : this.colorRadiantGold,
              0.25
            );
          } else if (pr.style === 'orb') {
            this.tmpLightColor.lerp(
              this.tmpLightColor.r > 0.7 && this.tmpLightColor.g > 0.5
                ? this.colorRadiantGold
                : this.colorArcanePurple,
              0.22
            );
          }
          slot.light.color.copy(this.tmpLightColor);
          slot.light.position.set(
            safeFinite(toWorldX(pr.x), px),
            1.45,
            safeFinite(toWorldZ(pr.y), pz)
          );
          const targetInt = pr.style === 'orb' ? maxProjLightIntensity : maxProjLightIntensity * 0.78;
          slot.energy = safeDamp(slot.energy, targetInt, 14, simDt, 0);
          slot.light.intensity = slot.energy;
        } else {
          // Fallback: if a second recent ring explosion exists, illuminate it briefly; otherwise fade smoothly
          const ringFallback = engine.rings.length > 1 + s ? engine.rings[engine.rings.length - 2 - s] : null;
          if (ringFallback && ringFallback.life > ringFallback.maxLife * 0.55) {
            slot.light.color.set(ringFallback.color);
            slot.light.position.set(
              safeFinite(toWorldX(ringFallback.x), px),
              2.0,
              safeFinite(toWorldZ(ringFallback.y), pz)
            );
            slot.energy = safeDamp(slot.energy, 5.5, 10, simDt, 0);
            slot.light.intensity = slot.energy;
          } else if (slot.energy > 0.04) {
            slot.energy = safeDamp(slot.energy, 0, 9.5, simDt, 0);
            slot.light.intensity = slot.energy;
          } else {
            slot.energy = 0;
            slot.light.intensity = 0;
          }
        }
      }
    } else if (burstSlot && burstSlot.energy > 0.05) {
      // Allow Level-Up golden light burst to breathe & decay smoothly while Level-Up modal is displayed
      burstSlot.energy = safeDamp(burstSlot.energy, 0, 2.2, dt, 0);
      burstSlot.light.intensity = burstSlot.energy;
      this.fxLightEnergy = burstSlot.energy;
    }

    // Trigger subtle 100ms tactical micro-camera shake on critical hits and special activations
    if (!frozen) {
      if (engine.critHits > this.prevCritHits) {
        this.microShakeTime = 0.1;
        this.microShakeDuration = 0.1;
        this.microShakeMag = Math.max(this.microShakeMag, 0.14);
      }
      if (engine.specialCasts > this.prevSpecialCasts) {
        this.microShakeTime = 0.1;
        this.microShakeDuration = 0.1;
        this.microShakeMag = Math.max(this.microShakeMag, 0.24);
      }
      this.prevCritHits = engine.critHits;
      this.prevSpecialCasts = engine.specialCasts;
    }

    // 3. Update Isometric Camera & Frustum first so culling, LODs, X-Ray occlusion, and distance throttling use the live frame
    this.updateCameraTransform(dt, engine);
    this.env3D.updateOcclusion(this.camera.position, px, pz, dt);
    if (this.season2Env3D) {
      this.season2Env3D.update(
        elapsed,
        px,
        pz,
        this.quality,
        adaptiveState.tier,
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z
      );
    }
    this.projScreenMatrix.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse
    );
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);
    this.heroRig.lod?.update(this.camera);
    this.heroRig.root.visible = true;
    this.heroRig.bodyPivot.visible = true;
    this.companionRig?.lod?.update(this.camera);
    if (this.companionRig) {
      this.companionRig.root.visible = true;
      if (this.companionRig.bodyPivot) {
        this.companionRig.bodyPivot.visible = true;
      }
    }
    this.openWorld3D.updateLod(this.camera);
    this.remoteHeroRigs.forEach((remoteEntry) => {
      remoteEntry.rig.lod?.update(this.camera);
      remoteEntry.rig.root.visible = true;
      remoteEntry.rig.bodyPivot.visible = true;
      if (remoteEntry.dragonRig) {
        remoteEntry.dragonRig.lod?.update(this.camera);
        remoteEntry.dragonRig.root.visible = true;
        if (remoteEntry.dragonRig.bodyPivot) {
          remoteEntry.dragonRig.bodyPivot.visible = true;
        }
      }
    });

    // 4. Sync, Cull, LOD-Switch & Distance-Throttle 3D Enemies & Bosses
    const shadowsEnabledGlobal = this.renderer.shadowMap.enabled && this.keyLight.castShadow;
    const isEcoOrThrottled = this.quality === 'mobile_eco' || adaptiveState.tier >= 1;
    const shadowCutoffSq = (this.quality === 'high' ? 22 : 17) ** 2;
    this.activeEnemyIds.clear();
    for (let i = 0; i < engine.enemies.length; i++) {
      const enemy = engine.enemies[i];
      this.activeEnemyIds.add(enemy.id);
      let entry = this.enemyRigs.get(enemy.id);
      if (!entry) {
        const rig = this.modelFactory.createEnemyRig(enemy);
        const shadowCasters: THREE.Mesh[] = [];
        rig.root.traverse((node) => {
          const m = node as THREE.Mesh;
          if (m.isMesh && m.castShadow) shadowCasters.push(m);
        });
        entry = {
          rig,
          isBoss: enemy.kind === 'boss',
          lastAnimElapsed: elapsed,
          shadowCasters,
          shadowsActive: shadowsEnabledGlobal,
        };
        this.enemyRigs.set(enemy.id, entry);
        this.scene.add(rig.root);
      }
      const wx = safeFinite(toWorldX(enemy.x), px);
      const wy = safeFinite(engine.sampleTerrainHeight(enemy.x, enemy.y), 0);
      const wz = safeFinite(toWorldZ(enemy.y), pz);
      entry.rig.root.position.set(wx, wy, wz);

      const isVanished = Boolean(enemy.vanishTimer && enemy.vanishTimer > 0);
      if (isVanished) {
        entry.rig.root.visible = false;
        continue;
      }

      const distSq = this.camera.position.distanceToSquared(entry.rig.root.position);
      _tmpCullSphere.center.set(wx, wy + 1.1, wz);
      _tmpCullSphere.radius = entry.isBoss ? 5.2 : Math.max(2.6, toWorldSize(enemy.radius) * 2.2);
      const nearPlayerSq = (wx - px) ** 2 + (wz - pz) ** 2;
      const inView =
        entry.isBoss ||
        nearPlayerSq < 18 * 18 ||
        distSq < 15 * 15 ||
        this.frustum.intersectsSphere(_tmpCullSphere);

      if (!inView) {
        entry.rig.root.visible = false;
        continue;
      }

      entry.rig.root.visible = true;
      entry.rig.lod?.update(this.camera);
      // Inimigo/chefe em cena nunca invisível: corpo sempre visível
      // quando está na tela ou perto do jogador (LOD não apaga a luta).
      entry.rig.bodyPivot.visible = true;

      // Distance shadow culling for non-boss enemies preserves Android GPU budget
      if (!entry.isBoss && entry.shadowCasters.length > 0) {
        const wantShadow = shadowsEnabledGlobal && distSq < shadowCutoffSq;
        if (entry.shadowsActive !== wantShadow) {
          entry.shadowsActive = wantShadow;
          for (let s = 0; s < entry.shadowCasters.length; s++) {
            entry.shadowCasters[s].castShadow = wantShadow;
          }
        }
      }

      const showOrbitDetail = distSq < 26 * 26;
      if (entry.rig.orbitGroup) entry.rig.orbitGroup.visible = showOrbitDetail;
      if (entry.rig.secondaryOrbit) entry.rig.secondaryOrbit.visible = showOrbitDetail;
      if (entry.rig.jawPivot) entry.rig.jawPivot.visible = distSq < 22 * 22;

      // Distance-based animation throttling for non-boss enemies on mobile/Android
      let skipInterval = 1;
      if (!entry.isBoss) {
        if (distSq > 28 * 28) {
          skipInterval = isEcoOrThrottled ? 4 : 3;
        } else if (distSq > 18 * 18) {
          skipInterval = isEcoOrThrottled ? 3 : 2;
        } else if (adaptiveState.tier >= 2 && distSq > 13 * 13) {
          skipInterval = 2;
        }
      }

      if (skipInterval === 1 || (this.renderFrameCount + enemy.id) % skipInterval === 0) {
        const stepDt = frozen
          ? 0
          : skipInterval === 1
            ? simDt
            : Math.min(0.09, Math.max(simDt, elapsed - entry.lastAnimElapsed));
        entry.lastAnimElapsed = elapsed;
        entry.rig.update(enemy, elapsed, stepDt);
      }
    }

    this.enemyRigs.forEach((entry, id) => {
      if (!this.activeEnemyIds.has(id)) {
        this.enemyRigs.delete(id);
        this.dyingRigs.push({
          rig: entry.rig,
          elapsed: 0,
          duration: entry.isBoss ? 0.92 : 0.56,
          wispAccum: 0,
        });
      }
    });

    // Advance 3D Articulated Enemy Death Collapse & Rising Arcane Smoke Dissolve
    if (!frozen) {
      for (let i = this.dyingRigs.length - 1; i >= 0; i--) {
        const item = this.dyingRigs[i];
        item.elapsed += simDt;
        item.wispAccum += simDt;
        const p = Math.min(1, item.elapsed / item.duration);
        item.rig.setDeathState(p);
        if (item.wispAccum >= 0.14 && p < 0.85) {
          item.wispAccum = 0;
          this.vfx.spawnDeathWispTick(
            item.rig.root.position.x,
            item.rig.root.position.z,
            item.rig.accentHex
          );
        }
        if (item.elapsed >= item.duration) {
          this.scene.remove(item.rig.root);
          this.modelFactory.disposeEnemyRig(item.rig);
          this.dyingRigs.splice(i, 1);
        }
      }
    }

    // VFX oculto pelo reset anti-tela-preta volta sozinho depois de instantes
    if (!this.vfx.group.visible && elapsed >= this.vfxHiddenUntilElapsedSec) {
      this.vfx.group.visible = true;
    }
    // 5. Sync 3D Combat VFX, Pooled Projectiles, Slash Trails, Specials, Level-Up Pillar & Particle Pools
    this.vfx.sync(engine, elapsed, simDt, this.camera.quaternion, dt);

    // Apply signature special ability / Boss Impact / Level-Up flash light pulse onto Pool Slot 0
    if (this.vfx.pendingFlashColor !== null && burstSlot) {
      burstSlot.light.color.setHex(this.vfx.pendingFlashColor);
      burstSlot.light.position.set(
        safeFinite(this.vfx.pendingFlashX, px),
        2.5,
        safeFinite(this.vfx.pendingFlashZ, pz)
      );
      burstSlot.energy = Math.max(burstSlot.energy, safeFinite(this.vfx.pendingFlashEnergy, 6));
      burstSlot.light.intensity = burstSlot.energy;
      this.fxLightEnergy = burstSlot.energy;
      this.vfx.pendingFlashColor = null;
    }

    // Subtle dynamic bloom surge during special ability detonations, smoothly returning to 0.24
    if (this.bloomPass && this.bloomPass.enabled) {
      const surge = this.fxLightEnergy > 5.0 ? Math.min(0.07, (this.fxLightEnergy - 5.0) * 0.012) : 0;
      const targetStrength = this.baseBloomStrength + surge;
      this.bloomPass.strength = THREE.MathUtils.clamp(
        safeDamp(this.bloomPass.strength, targetStrength, 10, dt, this.baseBloomStrength),
        0,
        0.45
      );
    }

    // Sanitiza transformações de entidades principais, remotas e em morte antes de renderizar (previne NaN no Bloom HDR)
    sanitizeObject3DTransforms(this.heroRig.root, px, terrainHeightY + altWorld, pz);
    sanitizeObject3DTransforms(this.heroRig.bodyPivot, 0, 0, 0);
    if (this.companionRig) {
      sanitizeObject3DTransforms(this.companionRig.root, dx, companionTerrainY + altWorld, dz);
      if (this.companionRig.bodyPivot) {
        sanitizeObject3DTransforms(this.companionRig.bodyPivot, 0, 0, 0);
      }
    }
    this.enemyRigs.forEach((entry) => {
      sanitizeObject3DTransforms(entry.rig.root, px, 0, pz);
    });
    this.remoteHeroRigs.forEach((entry) => {
      sanitizeObject3DTransforms(entry.rig.root, px, 0, pz);
      if (entry.dragonRig) {
        sanitizeObject3DTransforms(entry.dragonRig.root, px, 0, pz);
      }
    });
    for (let i = 0; i < this.dyingRigs.length; i++) {
      sanitizeObject3DTransforms(this.dyingRigs[i].rig.root, px, 0, pz);
    }

    if (this.renderFrameCount === 1 || this.renderFrameCount % 60 === 0) {
      this.entityDiag.updateRuntimeState({
        entityKey: 'local_hero',
        root: this.heroRig.root,
        bodyPivot: this.heroRig.bodyPivot,
        lod: this.heroRig.lod,
        cameraPos: this.camera.position,
      });
      if (this.companionRig) {
        this.entityDiag.updateRuntimeState({
          entityKey: 'local_dragon',
          root: this.companionRig.root,
          bodyPivot: this.companionRig.bodyPivot,
          lod: this.companionRig.lod,
          cameraPos: this.camera.position,
        });
      }
    }

    // Check GLB asset warnings periodically during combat startup without blocking gameplay
    if (this.renderFrameCount % 120 === 1) {
      const failedGlbs = glbAssetManager.getFailedAssetKeys();
      for (let f = 0; f < failedGlbs.length; f++) {
        this.integrityMonitor.reportAssetWarning(failedGlbs[f].key, failedGlbs[f].reason);
      }
    }

    // 6. Render Frame with automatic composer->direct fallback, black-frame probe, and WebGL error recovery
    const useComposer =
      Boolean(this.composer) &&
      Boolean(this.bloomPass?.enabled) &&
      this.userBloomEnabled &&
      !this.disableComposer &&
      this.integrityMonitor.getMode() === 'composer';

    try {
      if (useComposer && this.composer) {
        this.composer.render();
        if (this.renderFrameCount <= 6 || this.checkGlErrorNextFrame || this.renderFrameCount % 120 === 0) {
          this.checkGlErrorNextFrame = false;
          const glErr = gl.getError();
          if (glErr !== gl.NO_ERROR) {
            this.downgradeToDirectRender(`Erro WebGL ${glErr} durante render HDR Bloom.`);
            this.renderer.render(this.scene, this.camera);
          }
        }
      } else {
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
      }

      // Sonda de quadro preto a cada ~0,35s (5 pixels): se a tela apagar
      // no meio da luta ou após a vitória, a recuperação começa no mesmo
      // quadro da detecção, sem esperar segundos.
      this.blackProbeAccumSec += dt;
      const shouldProbeBlackFrame =
        !this.isSoftwareGl &&
        (this.renderFrameCount <= 3 ||
          this.blackProbeAccumSec >= BLACK_FRAME_PROBE_INTERVAL_SEC);

      if (shouldProbeBlackFrame) {
        this.blackProbeAccumSec = 0;
        if (!this.probeFrameNotBlack(gl)) {
          this.recoverFromBlackFrame(engine, px, pz, useComposer, gl);
          return;
        }
        this.consecutiveBlackProbes = 0;
        this.blackEmergencyResetAttempted = false;
      }

      this.integrityMonitor.resetConsecutiveErrors();
      this.rebuildRequested = false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (useComposer) {
        this.downgradeToDirectRender(`Exceção no EffectComposer: ${msg}`);
        try {
          this.renderer.setRenderTarget(null);
          this.renderer.render(this.scene, this.camera);
          return;
        } catch (directErr) {
          const dMsg = directErr instanceof Error ? directErr.message : String(directErr);
          const directive = this.integrityMonitor.reportRenderFailure('RENDER_EXCEPTION', dMsg);
          if (directive === 'rebuild_scene' && !this.rebuildRequested) {
            this.rebuildRequested = true;
            this.onRequestSceneRebuild?.(`render_exception:${dMsg}`);
          }
          return;
        }
      }
      const directive = this.integrityMonitor.reportRenderFailure('RENDER_EXCEPTION', msg);
      if (directive === 'rebuild_scene' && !this.rebuildRequested) {
        this.rebuildRequested = true;
        this.onRequestSceneRebuild?.(`render_exception:${msg}`);
      }
    }
  }

  /**
   * Synchronizes and animates real-time remote multiplayer hunters in 3D world space.
   */
  public syncRemotePlayers(
    players: RemotePlayer3DState[],
    dt: number,
    elapsed: number
  ): void {
    if (this.disposed) return;
    const clampedDt = Math.min(dt, 0.05);
    this.activeRemoteIds.clear();

    for (let i = 0; i < players.length; i++) {
      const rp = players[i];
      this.activeRemoteIds.add(rp.clientId);

      let entry = this.remoteHeroRigs.get(rp.clientId);
      if (entry && entry.heroId !== rp.heroId) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        if (entry.dragonRig) {
          this.scene.remove(entry.dragonRig.root);
          entry.dragonRig.dispose();
        }
        this.remoteHeroRigs.delete(rp.clientId);
        entry = undefined;
      }

      if (!entry) {
        const rig = this.modelFactory.createHeroRig(rp.heroId);
        rig.setAlwaysFullBody?.(true);
        rig.root.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.frustumCulled = false;
          }
        });
        rig.root.visible = true;
        rig.bodyPivot.visible = true;
        const wx = toWorldX(rp.x);
        const wz = toWorldZ(rp.y);
        rig.root.position.set(wx, 0, wz);
        this.scene.add(rig.root);
        const proxyEntity: PlayerEntity = {
          x: rp.x,
          y: rp.y,
          vx: 0,
          vy: 0,
          radius: 24,
          facingAngle: rp.facingAngle,
          hp: rp.hp,
          maxHp: rp.maxHp,
          damage: 40,
          attackSpeed: 1.5,
          moveSpeed: 220,
          range: 160,
          critChance: 0.1,
          critMultiplier: 1.5,
          armor: 0.1,
          extraProjectiles: 0,
          pickupRadius: 80,
          vampirismHeal: 0,
          thornsRatio: 0,
          specialPowerMult: 1,
          specialCooldown: 0,
          specialMaxCooldown: 8,
          attackTimer: 0,
          swingAnimTimer: 0,
          swingAngle: rp.facingAngle,
          walkPhase: 0,
          hitFlashTimer: 0,
          iFrames: 0,
          shieldTimer: 0,
          invulnerableTimer: 0,
          stealthTimer: 0,
          xp: 0,
          xpToNext: 100,
          level: rp.level,
        };
        entry = {
          rig,
          heroId: rp.heroId,
          curX: wx,
          curZ: wz,
          walkPhase: 0,
          state: rp,
          proxyEntity,
          dragonRig: null,
          dragonId: null,
          dragonStage: null,
          dragonCurX: wx + 1.4,
          dragonCurZ: wz - 1.2,
          dragonBreathTimer: 0,
          dragonProxy: null,
        };
        this.remoteHeroRigs.set(rp.clientId, entry);
      }

      const targetX = safeFinite(toWorldX(rp.x), entry.curX);
      const targetZ = safeFinite(toWorldZ(rp.y), entry.curZ);
      const prevX = entry.curX;
      const prevZ = entry.curZ;
      entry.curX = safeDamp(entry.curX, targetX, 14, clampedDt, targetX);
      entry.curZ = safeDamp(entry.curZ, targetZ, 14, clampedDt, targetZ);

      const moveDist = Math.hypot(entry.curX - prevX, entry.curZ - prevZ);
      const isMoving = rp.animState === 'run' || moveDist > 0.015;
      if (isMoving) {
        entry.walkPhase += clampedDt * 11;
      }

      const p = entry.proxyEntity;
      p.x = rp.x;
      p.y = rp.y;
      p.vx = isMoving ? Math.cos(rp.facingAngle) * 180 : 0;
      p.vy = isMoving ? Math.sin(rp.facingAngle) * 180 : 0;
      p.facingAngle = rp.facingAngle;
      p.hp = rp.hp;
      p.maxHp = rp.maxHp;
      p.level = rp.level;
      p.walkPhase = entry.walkPhase;
      p.swingAnimTimer = rp.isAttacking || rp.animState === 'attack' || rp.animState === 'skill' ? 0.16 : 0;
      p.swingAngle = rp.facingAngle;
      p.specialCooldown = rp.activeSkillSlot === 4 ? 7.9 : 0;
      entry.state = rp;

      // Sync & animate remote player's 3D companion dragon in its authoritative 5-stage evolution
      const desiredDragonId = rp.dragonId ?? null;
      const desiredDragonStage: DragonEvolutionStage | null = desiredDragonId
        ? rp.dragonStage ?? getDragonEvolutionStage(rp.dragonLevel || 1).stage
        : null;

      const remoteMountPhase = (rp.mountPhase as DragonMountPhase | undefined) ?? 'dismounted';
      const isRemoteMounted = remoteMountPhase !== 'dismounted' && Boolean(desiredDragonId);
      const remoteAltWorld = isRemoteMounted
        ? Math.max(0, safeFinite(rp.mountAltitude ?? 0, 0) * 0.045)
        : 0;

      if (
        entry.dragonId !== desiredDragonId ||
        entry.dragonStage !== desiredDragonStage
      ) {
        if (entry.dragonRig) {
          this.scene.remove(entry.dragonRig.root);
          entry.dragonRig.dispose();
          entry.dragonRig = null;
        }
        entry.dragonId = desiredDragonId;
        entry.dragonStage = desiredDragonStage;
        entry.dragonProxy = null;

        if (desiredDragonId && desiredDragonStage) {
          const dRig = this.modelFactory.createCompanionDragonRig(
            desiredDragonId,
            desiredDragonStage
          );
          dRig.setAlwaysVisible?.(true);
          dRig.root.traverse((node) => {
            const mesh = node as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.frustumCulled = false;
            }
          });
          dRig.root.visible = true;
          if (dRig.bodyPivot) {
            dRig.bodyPivot.visible = true;
          }
          entry.dragonCurX = entry.curX + 1.5;
          entry.dragonCurZ = entry.curZ - 1.1;
          dRig.root.position.set(entry.dragonCurX, 0, entry.dragonCurZ);
          this.scene.add(dRig.root);
          entry.dragonRig = dRig;
          entry.dragonProxy = {
            dragonId: desiredDragonId,
            level: rp.dragonLevel || 1,
            x: rp.x + 56,
            y: rp.y - 44,
            vx: 0,
            vy: 0,
            facingAngle: rp.facingAngle,
            wingPhase: i * 1.3,
            attackTimer: 0,
            skillTimer: 0,
            skillMaxCooldown: 7.5,
            attackAnimTimer: 0,
            skillAnimTimer: 0,
          };
        }
      }

      if (entry.dragonRig && entry.dragonProxy) {
        if (rp.activeDragonSkillSlot) {
          entry.dragonBreathTimer = 0.65;
        } else if (entry.dragonBreathTimer > 0) {
          entry.dragonBreathTimer = Math.max(0, entry.dragonBreathTimer - clampedDt);
        }

        if (isRemoteMounted) {
          entry.dragonCurX = entry.curX;
          entry.dragonCurZ = entry.curZ;
          entry.dragonProxy.vx = isMoving ? Math.cos(rp.facingAngle) * 260 : 0;
          entry.dragonProxy.vy = isMoving ? Math.sin(rp.facingAngle) * 260 : 0;
        } else {
          const orbitAngle = elapsed * 1.45 + i * 2.1;
          const desiredDX = entry.curX + Math.cos(orbitAngle) * 1.75;
          const desiredDZ = entry.curZ + Math.sin(orbitAngle) * 1.55;
          entry.dragonCurX = safeDamp(entry.dragonCurX, desiredDX, 6.5, clampedDt, desiredDX);
          entry.dragonCurZ = safeDamp(entry.dragonCurZ, desiredDZ, 6.5, clampedDt, desiredDZ);
          entry.dragonProxy.vx = 0;
          entry.dragonProxy.vy = 0;
        }

        entry.dragonProxy.level = rp.dragonLevel || 1;
        entry.dragonProxy.facingAngle = rp.facingAngle;
        entry.dragonProxy.wingPhase += clampedDt * (entry.dragonBreathTimer > 0 ? 14 : 9);
        entry.dragonProxy.skillAnimTimer = entry.dragonBreathTimer;
        entry.dragonProxy.attackAnimTimer = entry.dragonBreathTimer > 0 ? entry.dragonBreathTimer * 0.5 : 0;
        entry.dragonProxy.mountPhase = isRemoteMounted ? remoteMountPhase : 'dismounted';
        entry.dragonProxy.mountAltitude = isRemoteMounted ? safeFinite(rp.mountAltitude ?? 0, 0) : 0;

        entry.dragonRig.root.position.set(entry.dragonCurX, remoteAltWorld, entry.dragonCurZ);
        entry.dragonRig.root.visible = true;
        if (entry.dragonRig.bodyPivot) {
          entry.dragonRig.bodyPivot.visible = true;
        }
        try {
          entry.dragonRig.update(entry.dragonProxy, elapsed, clampedDt);
        } catch (err) {
          this.entityDiag.recordAnimationError(`remote_dragon:${rp.clientId}`, err);
        }
      }

      entry.rig.root.visible = true;
      entry.rig.bodyPivot.visible = true;
      if (isRemoteMounted && entry.dragonRig?.saddleAnchor) {
        _tmpRemoteMountPose.active = true;
        _tmpRemoteMountPose.blend = 1;
        _tmpRemoteMountPose.phase = remoteMountPhase;
        _tmpRemoteMountPose.leanPitch = isMoving ? 0.14 : 0.04;
        _tmpRemoteMountPose.bankRoll = 0;
        _tmpRemoteMountPose.isMoving = isMoving;
        _tmpRemoteMountPose.isBoosting = false;
        try {
          entry.rig.setMountPose?.(_tmpRemoteMountPose);
          entry.rig.update(p, elapsed, clampedDt);
        } catch (err) {
          this.entityDiag.recordAnimationError(`remote_hero:${rp.clientId}`, err);
        }
        entry.dragonRig.root.updateMatrixWorld(true);
        entry.dragonRig.saddleAnchor.getWorldPosition(_tmpSaddleWorldPos);
        entry.rig.root.position.set(
          _tmpSaddleWorldPos.x,
          Math.max(0, _tmpSaddleWorldPos.y - 0.86),
          _tmpSaddleWorldPos.z
        );
      } else {
        entry.rig.root.position.set(entry.curX, 0, entry.curZ);
        try {
          entry.rig.setMountPose?.(null);
          entry.rig.update(p, elapsed, clampedDt);
        } catch (err) {
          this.entityDiag.recordAnimationError(`remote_hero:${rp.clientId}`, err);
        }
      }
    }

    this.remoteHeroRigs.forEach((entry, id) => {
      if (!this.activeRemoteIds.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        if (entry.dragonRig) {
          this.scene.remove(entry.dragonRig.root);
          entry.dragonRig.dispose();
        }
        this.remoteHeroRigs.delete(id);
      }
    });
  }

  /**
   * Renders crisp 2D screen-space HUD overlays projected directly from 3D world space:
   * - Enemy floating health bars
   * - Floating damage numbers
   * - Low-HP crimson edge pulse
   * - Ornate Dark Fantasy Minimap
   */
  public renderOverlay2D(
    ctx: CanvasRenderingContext2D,
    engine: DarkoriaEngine,
    width: number,
    height: number,
    showMinimap = true
  ): void {
    ctx.clearRect(0, 0, width, height);

    // 1. Subtle Low-HP Crimson Vignette (cached gradient + alpha modulation)
    const hpRatio = engine.player.hp / Math.max(1, engine.player.maxHp);
    if (hpRatio <= 0.3) {
      const pulse = 0.22 + Math.sin(engine.elapsedSec * 7.5) * 0.1;
      if (!this.lowHpVignetteGrad || this.lowHpVignetteW !== width || this.lowHpVignetteH !== height) {
        const vig = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          Math.min(width, height) * 0.28,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.72
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(185, 28, 28, 1)');
        this.lowHpVignetteGrad = vig;
        this.lowHpVignetteW = width;
        this.lowHpVignetteH = height;
      }
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = this.lowHpVignetteGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Top-left Hero Portrait / XP Bar HUD safe exclusion zone so projected labels never overlap the XP bar
    const isCompactHudViewport = width < 920 && height < 540;
    const xpExclRight = isCompactHudViewport ? 226 : 262;
    const xpExclBottom = isCompactHudViewport ? 86 : 98;
    const avoidXpBarOverlap = (
      rawX: number,
      rawY: number,
      halfW: number,
      topExtent: number
    ): [number, number] => {
      if (rawX - halfW < xpExclRight && rawY - topExtent < xpExclBottom) {
        if (rawX >= xpExclRight * 0.68) {
          return [xpExclRight + halfW + 8, rawY];
        }
        return [rawX, xpExclBottom + topExtent + 8];
      }
      return [rawX, rawY];
    };

    // 2. Projected 3D Enemy Overhead HP Bars, Category Badges, 7 Elite Modifier Tags & Magic Shields
    for (const e of engine.enemies) {
      if (e.vanishTimer && e.vanishTimer > 0) continue;
      if (e.kind === 'boss') continue;
      const isSpecialTier =
        e.isRareElite ||
        e.isEggGuardian ||
        e.enemyCategory === 'elite' ||
        e.enemyCategory === 'mini_chefe' ||
        e.enemyCategory === 'chefe_masmorra';
      const dragonOnly = isDragonOnlyEnemy(e);
      if (e.hp >= e.maxHp && !isSpecialTier && !dragonOnly && !(e.shieldHp && e.shieldHp > 0)) continue;

      const headY =
        safeFinite(engine.sampleTerrainHeight(e.x, e.y), 0) + toWorldSize(e.radius) * 2.35 + 0.68;
      _projVec.set(toWorldX(e.x), headY, toWorldZ(e.y));
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;

      const rawSx = (_projVec.x * 0.5 + 0.5) * width;
      const rawSy = (-_projVec.y * 0.5 + 0.5) * height;
      if (rawSx < -80 || rawSx > width + 80 || rawSy < -40 || rawSy > height + 40) continue;

      const isMiniOrGuardian = e.enemyCategory === 'mini_chefe' || e.isEggGuardian;
      const barW = isMiniOrGuardian
        ? 82
        : isSpecialTier
          ? 68
          : Math.max(30, Math.min(54, e.radius * 1.9));
      const barH = isMiniOrGuardian ? 7 : isSpecialTier ? 6 : 5;
      const topExtent = isSpecialTier ? (e.modifiers && e.modifiers.length > 0 ? 30 : 18) : 8;
      const [sx, sy] = avoidXpBarOverlap(rawSx, rawSy, Math.max(barW * 0.5, isSpecialTier ? 52 : 24), topExtent);
      const pct = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
      const catMeta = e.enemyCategory ? ENEMY_CATEGORY_META[e.enemyCategory] : null;

      if (isSpecialTier) {
        ctx.save();
        ctx.font = '800 10px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(7, 5, 14, 0.94)';
        const prefix =
          e.enemyCategory === 'mini_chefe'
            ? '♛ '
            : e.isEggGuardian
              ? '❖ '
              : '★ ';
        const labelY = e.modifiers && e.modifiers.length > 0 ? sy - 16 : sy - 4;
        ctx.strokeText(`${prefix}${e.name}`, sx, labelY);
        ctx.fillStyle = catMeta?.color ?? '#FDE047';
        ctx.fillText(`${prefix}${e.name}`, sx, labelY);

        // Render compact colored Elite Modifier tags above the HP bar
        if (e.modifiers && e.modifiers.length > 0) {
          const tags = e.modifiers.map((m) => ELITE_MODIFIER_META[m]).filter(Boolean);
          const tagGap = 4;
          ctx.font = '800 8px "Plus Jakarta Sans", system-ui, sans-serif';
          const widths = tags.map((t) => Math.max(26, ctx.measureText(t.shortTag).width + 8));
          const totalW = widths.reduce((a, b) => a + b, 0) + tagGap * Math.max(0, tags.length - 1);
          let curX = sx - totalW * 0.5;
          const tagY = sy - 14;
          tags.forEach((tag, idx) => {
            const tw = widths[idx];
            ctx.fillStyle = 'rgba(10, 8, 18, 0.9)';
            ctx.strokeStyle = tag.color;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(curX, tagY, tw, 11, 3);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = tag.color;
            ctx.textBaseline = 'middle';
            ctx.fillText(tag.shortTag, curX + tw * 0.5, tagY + 5.7);
            curX += tw + tagGap;
          });
        }
        ctx.restore();
      }

      // Magic Shield Bar (e.g. Aetherion Guardian)
      if (e.shieldHp && e.shieldHp > 0 && e.shieldMaxHp) {
        const shieldPct = Math.max(0, Math.min(1, e.shieldHp / Math.max(1, e.shieldMaxHp)));
        ctx.fillStyle = 'rgba(8, 6, 14, 0.85)';
        ctx.fillRect(sx - barW * 0.5 - 1, sy - 6, barW + 2, 4);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(sx - barW * 0.5, sy - 5, barW * shieldPct, 2.5);
      }

      ctx.fillStyle = 'rgba(8, 6, 14, 0.85)';
      ctx.fillRect(sx - barW * 0.5 - 1, sy - 1, barW + 2, barH + 2);
      if (dragonOnly) {
        // Marcador claro da divisão: asa roxa + texto, sempre visível.
        const bob = Math.sin(engine.elapsedSec * 5 + e.id) * 2;
        ctx.save();
        ctx.font = '800 10px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(7, 5, 14, 0.94)';
        const label = '◆ SÓ O DRAGÃO';
        ctx.strokeText(label, sx, sy - 8 + bob);
        ctx.fillStyle = '#E9D5FF';
        ctx.fillText(label, sx, sy - 8 + bob);
        ctx.restore();
      }
      ctx.fillStyle =
        e.enemyCategory === 'mini_chefe'
          ? '#F59E0B'
          : e.isEggGuardian
            ? '#C084FC'
            : isSpecialTier
              ? '#38BDF8'
              : pct > 0.4
                ? '#EF4444'
                : '#F97316';
      ctx.fillRect(sx - barW * 0.5, sy, barW * pct, barH);
    }

    // Regional 3D NPC Projected Overhead Label
    if (engine.worldNpc) {
      _projVec.set(toWorldX(engine.worldNpc.x), 3.45, toWorldZ(engine.worldNpc.y));
      _projVec.project(this.camera);
      if (_projVec.z <= 1) {
        const rawNx = (_projVec.x * 0.5 + 0.5) * width;
        const rawNy = (-_projVec.y * 0.5 + 0.5) * height;
        if (rawNx > -80 && rawNx < width + 80 && rawNy > -30 && rawNy < height + 30) {
          const [nx, ny] = avoidXpBarOverlap(rawNx, rawNy, 56, 10);
          const badge =
            engine.worldNpc.quest.status === 'available'
              ? '! '
              : engine.worldNpc.quest.status === 'active'
                ? '◆ '
                : '✓ ';
          ctx.save();
          ctx.font = '800 11px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = 'rgba(7, 5, 14, 0.92)';
          ctx.strokeText(`${badge}${engine.worldNpc.name}`, nx, ny);
          ctx.fillStyle = engine.worldNpc.accentColor;
          ctx.fillText(`${badge}${engine.worldNpc.name}`, nx, ny);
          ctx.restore();
        }
      }
    }

    // Narrative Campaign Stage Objects Projected Labels & HP Bars
    for (const obj of engine.campaignStageObjects) {
      if (obj.collected) continue;
      _projVec.set(toWorldX(obj.x), 2.85, toWorldZ(obj.y));
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;
      const rawOx = (_projVec.x * 0.5 + 0.5) * width;
      const rawOy = (-_projVec.y * 0.5 + 0.5) * height;
      if (rawOx < -90 || rawOx > width + 90 || rawOy < -40 || rawOy > height + 40) continue;

      const [ox, oy] = avoidXpBarOverlap(rawOx, rawOy, 54, obj.maxHp ? 20 : 14);
      ctx.save();
      ctx.font = '800 10px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(7, 5, 14, 0.94)';
      const icon =
        obj.kind === 'portal'
          ? '⬡ '
          : obj.kind === 'cage'
            ? '🗝 '
            : obj.kind === 'protect_ally'
              ? '🛡 '
              : obj.kind === 'secret_seal'
                ? '❖ '
                : obj.kind === 'material_node'
                  ? '✦ '
                  : '★ ';
      ctx.strokeText(`${icon}${obj.label}`, ox, oy - (obj.maxHp ? 8 : 2));
      ctx.fillStyle = obj.accentColor;
      ctx.fillText(`${icon}${obj.label}`, ox, oy - (obj.maxHp ? 8 : 2));

      if (obj.maxHp && obj.hp !== undefined) {
        const barW = 64;
        const pct = Math.max(0, Math.min(1, obj.hp / Math.max(1, obj.maxHp)));
        ctx.fillStyle = 'rgba(8, 6, 14, 0.88)';
        ctx.fillRect(ox - barW * 0.5 - 1, oy - 5, barW + 2, 7);
        ctx.fillStyle = obj.kind === 'protect_ally' ? '#34D399' : '#C084FC';
        ctx.fillRect(ox - barW * 0.5, oy - 4, barW * pct, 5);
      }
      ctx.restore();
    }

    // Remote Multiplayer Hunters Projected Overhead Nameplates & HP Bars
    this.remoteHeroRigs.forEach((entry) => {
      const rp = entry.state;
      _projVec.set(entry.curX, 3.25, entry.curZ);
      _projVec.project(this.camera);
      if (_projVec.z > 1) return;

      const rawRx = (_projVec.x * 0.5 + 0.5) * width;
      const rawRy = (-_projVec.y * 0.5 + 0.5) * height;
      if (rawRx < -90 || rawRx > width + 90 || rawRy < -40 || rawRy > height + 40) return;

      const [rx, ry] = avoidXpBarOverlap(rawRx, rawRy, 52, 18);
      const barW = 58;
      const barH = 5;
      const pct = Math.max(0, Math.min(1, rp.hp / Math.max(1, rp.maxHp)));
      const label = `${rp.playerName} Nv.${rp.level}`;

      ctx.save();
      ctx.font = '800 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(7, 5, 14, 0.94)';
      ctx.strokeText(label, rx, ry - 4);
      ctx.fillStyle = rp.isEnemyInPvP ? '#FDA4AF' : '#7DD3FC';
      ctx.fillText(label, rx, ry - 4);

      ctx.fillStyle = 'rgba(8, 6, 14, 0.88)';
      ctx.fillRect(rx - barW * 0.5 - 1, ry - 1, barW + 2, barH + 2);
      ctx.fillStyle = rp.isEnemyInPvP ? '#F43F5E' : '#38BDF8';
      ctx.fillRect(rx - barW * 0.5, ry, barW * pct, barH);
      ctx.restore();
    });

    // 3. Projected 3D Floating Damage Numbers & Skill Callouts (normal white, crit yellow/red larger)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const visibleFloating =
      engine.floatingTexts.length > 26
        ? engine.floatingTexts.slice(-26)
        : engine.floatingTexts;
    for (const ft of visibleFloating) {
      const progress = 1 - ft.life / Math.max(0.01, ft.maxLife);
      const isCritPop = ft.scale >= 1.3;
      const popEase =
        progress < 0.22
          ? 0.72 + (progress / 0.22) * (isCritPop ? 0.52 : 0.34)
          : (isCritPop ? 1.24 : 1.06) - ((progress - 0.22) / 0.78) * 0.18;
      const liftY = 1.65 + progress * (isCritPop ? 1.65 : 1.25);
      _projVec.set(toWorldX(ft.x), liftY, toWorldZ(ft.y));
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;

      const sx = (_projVec.x * 0.5 + 0.5) * width;
      const sy = (-_projVec.y * 0.5 + 0.5) * height;
      const alpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.45));
      const fontSize = Math.round(12 * Math.min(1.85, ft.scale) * popEase);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `${isCritPop ? 800 : 700} ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      if (isCritPop) {
        ctx.lineWidth = 4.2;
        ctx.strokeStyle = 'rgba(127, 29, 29, 0.72)';
        ctx.strokeText(ft.text, sx, sy);
      }
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(7, 5, 14, 0.92)';
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }

    // Indicador de borda: dragão autônomo fora da tela ganha seta roxa
    // na margem apontando para ele (com distância), sem poluir quando visível.
    if (engine.companion && (!engine.companion.mountPhase || engine.companion.mountPhase === 'dismounted')) {
      const comp = engine.companion;
      _projVec.set(
        toWorldX(comp.x),
        safeFinite(engine.sampleTerrainHeight(comp.x, comp.y), 0) +
          2.6 +
          Math.max(0, comp.autonomousAltitude ?? 0) * 0.045,
        toWorldZ(comp.y)
      );
      _projVec.project(this.camera);
      {
        // Atrás da câmera a projeção espelha: inverte para apontar certo.
        const behind = _projVec.z > 1;
        const rawX = ((behind ? -_projVec.x : _projVec.x) * 0.5 + 0.5) * width;
        const rawY = (-(behind ? -_projVec.y : _projVec.y) * 0.5 + 0.5) * height;
        const ind = offscreenIndicator(rawX, rawY, width, height, 40);
        if (ind) {
          const distM = Math.round(Math.hypot(comp.x - engine.player.x, comp.y - engine.player.y) / 10);
          ctx.save();
          ctx.translate(ind.x, ind.y);
          ctx.fillStyle = 'rgba(10, 8, 19, 0.88)';
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.95)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.rotate(ind.angle);
          ctx.fillStyle = '#E9D5FF';
          ctx.beginPath();
          ctx.moveTo(11, 0);
          ctx.lineTo(-4, -6);
          ctx.lineTo(-1, 0);
          ctx.lineTo(-4, 6);
          ctx.closePath();
          ctx.fill();
          ctx.rotate(-ind.angle);
          ctx.font = '800 9px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(7, 5, 14, 0.94)';
          ctx.strokeText(`DRAGÃO ${distM}m`, 0, 19);
          ctx.fillStyle = '#E9D5FF';
          ctx.fillText(`DRAGÃO ${distM}m`, 0, 19);
          ctx.restore();
        }
      }
    }

    // Indicador de borda do altar/ovo manifestado fora da tela (dono 2026-12-31)
    if (engine.dragonEggPickup?.manifested && !engine.dragonEggPickup.collected) {
      const egg = engine.dragonEggPickup;
      _projVec.set(toWorldX(egg.x), safeFinite(engine.sampleTerrainHeight(egg.x, egg.y), 0) + 2.2, toWorldZ(egg.y));
      _projVec.project(this.camera);
      const behind = _projVec.z > 1;
      const rawX = ((behind ? -_projVec.x : _projVec.x) * 0.5 + 0.5) * width;
      const rawY = (-(behind ? -_projVec.y : _projVec.y) * 0.5 + 0.5) * height;
      const ind = offscreenIndicator(rawX, rawY, width, height, 46);
      if (ind) {
        const distM = Math.round(Math.hypot(egg.x - engine.player.x, egg.y - engine.player.y) / 10);
        ctx.save(); ctx.translate(ind.x, ind.y);
        ctx.fillStyle = 'rgba(10, 8, 19, 0.9)'; ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.rotate(ind.angle); ctx.fillStyle = '#FDE047';
        ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-4, -6.5); ctx.lineTo(-1, 0); ctx.lineTo(-4, 6.5); ctx.closePath(); ctx.fill();
        ctx.rotate(-ind.angle);
        ctx.font = '800 9px "Plus Jakarta Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(7, 5, 14, 0.94)';
        const label = `ALTAR — OVO DO ${egg.eggId.toUpperCase()} ${distM}m`;
        ctx.strokeText(label, 0, 20); ctx.fillStyle = '#FDE047'; ctx.fillText(label, 0, 20);
        ctx.restore();
      }
    }

    // 4. Ornate Dark Fantasy Minimap (optional when rendered inside DOM HUD container)
    if (showMinimap) {
      this.drawMinimap(ctx, engine, width, height);
    }
  }

  /**
   * Renders the live tactical minimap into an exact square HUD canvas (x0=0, y0=0).
   */
  public renderMinimapStandalone(
    ctx: CanvasRenderingContext2D,
    engine: DarkoriaEngine,
    size: number
  ): void {
    ctx.clearRect(0, 0, size, size);
    this.drawMinimapBox(ctx, engine, 1, 1, Math.max(24, size - 2), size >= 104);
  }

  private drawMinimap(
    ctx: CanvasRenderingContext2D,
    engine: DarkoriaEngine,
    width: number,
    height: number
  ): void {
    const compact = width < 640;
    const size = compact ? 88 : 118;
    const x0 = width - size - (compact ? 14 : 20);
    const y0 = compact ? 76 : 86;
    this.drawMinimapBox(ctx, engine, x0, y0, size, !compact && height > 520);
  }

  private drawMinimapBox(
    ctx: CanvasRenderingContext2D,
    engine: DarkoriaEngine,
    x0: number,
    y0: number,
    size: number,
    showLabel: boolean
  ): void {
    const scale = size / engine.worldSize;

    ctx.save();

    ctx.fillStyle = 'rgba(10, 8, 19, 0.86)';
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x0, y0, size, size, 12);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(168, 85, 247, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0 + size * 0.5, y0 + 4);
    ctx.lineTo(x0 + size * 0.5, y0 + size - 4);
    ctx.moveTo(x0 + 4, y0 + size * 0.5);
    ctx.lineTo(x0 + size - 4, y0 + size * 0.5);
    ctx.stroke();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    for (const obs of engine.obstacles) {
      ctx.beginPath();
      ctx.arc(x0 + obs.x * scale, y0 + obs.y * scale, Math.max(1.8, obs.radius * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const e of engine.enemies) {
      const mx = x0 + e.x * scale;
      const my = y0 + e.y * scale;
      if (e.kind === 'boss' || e.isEggGuardian) {
        const pulseR = 4.5 + Math.sin(engine.elapsedSec * 7) * 1.4;
        ctx.strokeStyle = e.isEggGuardian ? 'rgba(192, 132, 252, 0.85)' : 'rgba(239, 68, 68, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, pulseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = e.isEggGuardian ? '#C084FC' : '#EF4444';
        ctx.beginPath();
        ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.enemyCategory === 'mini_chefe') {
        const pulseR = 4.2 + Math.sin(engine.elapsedSec * 8) * 1.3;
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, pulseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(mx, my - 3.6);
        ctx.lineTo(mx + 3.6, my);
        ctx.lineTo(mx, my + 3.6);
        ctx.lineTo(mx - 3.6, my);
        ctx.closePath();
        ctx.fill();
      } else if (e.isRareElite || e.enemyCategory === 'elite') {
        const pulseR = 3.6 + Math.sin(engine.elapsedSec * 8) * 1.1;
        ctx.strokeStyle = e.isRareElite ? 'rgba(253, 224, 71, 0.9)' : 'rgba(56, 189, 248, 0.9)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(mx, my, pulseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = e.isRareElite ? '#FDE047' : '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(mx, my - 2.8);
        ctx.lineTo(mx + 2.8, my);
        ctx.lineTo(mx, my + 2.8);
        ctx.lineTo(mx - 2.8, my);
        ctx.closePath();
        ctx.fill();
      } else if (isDragonOnlyEnemy(e)) {
        ctx.fillStyle = '#C084FC';
        ctx.beginPath();
        ctx.moveTo(mx, my - 3.4);
        ctx.lineTo(mx + 3.4, my);
        ctx.lineTo(mx, my + 3.4);
        ctx.lineTo(mx - 3.4, my);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(248, 113, 113, 0.82)';
        ctx.fillRect(mx - 1.3, my - 1.3, 2.6, 2.6);
      }
    }

    // Open-World Markers on Minimap: Hidden Treasure Chests, Regional NPC, Arcane Portal
    for (const chest of engine.chests) {
      if (chest.opened) continue;
      const cx = x0 + chest.x * scale;
      const cy = y0 + chest.y * scale;
      ctx.fillStyle =
        chest.rarity === 'epico' ? '#C084FC' : chest.rarity === 'raro' ? '#38BDF8' : '#FBBF24';
      ctx.fillRect(cx - 2.3, cy - 2.3, 4.6, 4.6);
    }

    if (engine.worldNpc) {
      const nx = x0 + engine.worldNpc.x * scale;
      const ny = y0 + engine.worldNpc.y * scale;
      if (engine.worldNpc.quest.status === 'available') {
        const pR = 4.0 + Math.sin(engine.elapsedSec * 5.5) * 1.2;
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(nx, ny, pR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.moveTo(nx, ny - 3.4);
      ctx.lineTo(nx + 3.4, ny);
      ctx.lineTo(nx, ny + 3.4);
      ctx.lineTo(nx - 3.4, ny);
      ctx.closePath();
      ctx.fill();
    }

    if (engine.worldPortal && engine.worldPortal.active && !engine.worldPortal.cleared) {
      const px2 = x0 + engine.worldPortal.x * scale;
      const py2 = y0 + engine.worldPortal.y * scale;
      const pR = 4.4 + Math.sin(engine.elapsedSec * 6.5) * 1.4;
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px2, py2, pR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#E9D5FF';
      ctx.beginPath();
      ctx.arc(px2, py2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Campaign Exploration Markers on Minimap (Clues, Unlocked Secret Sanctum, Manifested Dragon Egg)
    for (const clue of engine.clues) {
      if (clue.collected) continue;
      const cx = x0 + clue.x * scale;
      const cy = y0 + clue.y * scale;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Narrative Campaign Stage Markers on Minimap
    for (const obj of engine.campaignStageObjects) {
      if (obj.collected) continue;
      const mx = x0 + obj.x * scale;
      const my = y0 + obj.y * scale;
      ctx.fillStyle = obj.accentColor;
      ctx.beginPath();
      ctx.arc(mx, my, obj.kind === 'material_node' ? 2.1 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (obj.kind === 'portal' || obj.kind === 'protect_ally' || obj.kind === 'secret_seal') {
        ctx.strokeStyle = obj.accentColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(mx, my, 4.6 + Math.sin(engine.elapsedSec * 5.5) * 1.1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (engine.secretSanctum?.unlocked) {
      const sx = x0 + engine.secretSanctum.x * scale;
      const sy = y0 + engine.secretSanctum.y * scale;
      const pulse = 4.2 + Math.sin(engine.elapsedSec * 6) * 1.4;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, pulse, 0, Math.PI * 2);
      ctx.stroke();
      if (engine.dragonEggPickup?.manifested && !engine.dragonEggPickup.collected) {
        // Altar/ovo: marcador forte (dono não achou o altar em 2026-12-31)
        const eggPulse = 7 + Math.sin(engine.elapsedSec * 7) * 2;
        ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, eggPulse, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#F59E0B'; ctx.strokeStyle = '#0B0812'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(sx, sy, 4.2, 5.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = '800 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(7,5,14,0.94)';
        const lx = Math.max(x0 + 16, Math.min(x0 + size - 16, sx));
        const ly = sy + 9 > y0 + size - 10 ? sy - 18 : sy + 9;
        ctx.strokeText('ALTAR', lx, ly); ctx.fillStyle = '#FDE047'; ctx.fillText('ALTAR', lx, ly);
      }
    }

    if (engine.companion) {
      const dx = x0 + engine.companion.x * scale;
      const dy = y0 + engine.companion.y * scale;
      if (engine.companion.autonomousTargetId != null) {
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(dx, dy, 4.6 + Math.sin(engine.elapsedSec * 6) * 1.1, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#E9D5FF';
      ctx.strokeStyle = '#7C3AED';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Remote Multiplayer Hunters on Minimap
    this.remoteHeroRigs.forEach((entry) => {
      const rp = entry.state;
      const rx = x0 + rp.x * scale;
      const ry = y0 + rp.y * scale;
      ctx.fillStyle = rp.isEnemyInPvP ? '#F43F5E' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(rx, ry, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0B0812';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Não explorado: "?" discreto nos segredos ainda não descobertos
    // (dono 2026-12-30: jogador não encontra lugar sem marcador).
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const sec of engine.liveSecrets) {
      if (sec.discovered) continue;
      const sx2 = x0 + sec.x * scale;
      const sy2 = y0 + sec.y * scale;
      ctx.fillStyle = 'rgba(10,8,19,0.85)';
      ctx.beginPath(); ctx.arc(sx2, sy2, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(253,224,71,0.8)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.fillText('?', sx2, sy2 + 0.5);
    }
    if (engine.hiddenEggNest && !engine.hiddenEggNest.collected) {
      const hx = x0 + engine.hiddenEggNest.x * scale;
      const hy = y0 + engine.hiddenEggNest.y * scale;
      ctx.fillStyle = 'rgba(10,8,19,0.85)';
      ctx.beginPath(); ctx.arc(hx, hy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(192,132,252,0.9)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#E9D5FF';
      ctx.fillText('?', hx, hy + 0.5);
    }
    ctx.textBaseline = 'alphabetic';

    // Objetivo atual + seta-bússola a partir do jogador (um alvo só,
    // sem poluir): objeto da fase > pista > boss > NPC > portal.
    const objective =
      (engine.dragonEggPickup?.manifested && !engine.dragonEggPickup.collected
        ? engine.dragonEggPickup
        : null) ??
      engine.campaignStageObjects.find((o) => !o.collected) ??
      engine.clues.find((c) => !c.collected) ??
      engine.enemies.find((e) => e.kind === 'boss') ??
      (engine.worldNpc?.quest.status === 'available' ? engine.worldNpc : null) ??
      (engine.worldPortal?.active && !engine.worldPortal.cleared ? engine.worldPortal : null);
    const px = x0 + engine.player.x * scale;
    const py = y0 + engine.player.y * scale;
    if (objective) {
      const ox = x0 + objective.x * scale;
      const oy = y0 + objective.y * scale;
      const ang = Math.atan2(oy - py, ox - px);
      const dist = Math.hypot(objective.x - engine.player.x, objective.y - engine.player.y);
      if (dist > 120) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#0B0812';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(14, 0); ctx.lineTo(7, -4); ctx.lineTo(9, 0); ctx.lineTo(7, 4);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = '#0B0812';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox, oy - 5); ctx.lineTo(ox + 5, oy); ctx.lineTo(ox, oy + 5); ctx.lineTo(ox - 5, oy);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(engine.player.facingAngle);
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#0B0812';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(5.2, 0);
    ctx.lineTo(-3.6, -3.5);
    ctx.lineTo(-2.0, 0);
    ctx.lineTo(-3.6, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (showLabel) {
      ctx.font = '700 9px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(253, 230, 138, 0.72)';
      ctx.textAlign = 'center';
      ctx.fillText('MAPA 3D', x0 + size * 0.5, y0 + size - 7);
    }

    ctx.restore();
  }

  /**
   * Software-WebGL GPU fence pacing helper (keeps UI responsive on llvmpipe/SwiftShader)
   */
  public afterSoftwareDraw(cb: () => void): () => void {
    let cancelled = false;
    let timerId = 0;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (cancelled) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(() => {
            if (!cancelled) cb();
          }, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    } else {
      timerId = window.setTimeout(() => {
        if (!cancelled) cb();
      }, 80);
    }
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }

  public getGlbLoadingProgress(): GlbLoadingProgress {
    return glbAssetManager.getProgress();
  }

  public async retryFailedAssets(): Promise<string[]> {
    const recovered = await glbAssetManager.retryFailedAssets();
    for (let i = 0; i < recovered.length; i++) {
      this.integrityMonitor.clearAssetWarning(recovered[i]);
    }
    return recovered;
  }

  public getMapVisualDiagnostics() {
    const spec = this.mapLandmarks3D?.artSpec ?? null;
    return {
      ...this.env3D.diagnostics,
      monument: spec?.monument ?? null,
      envProps: spec?.envProps ?? [],
      weather: spec?.weather ?? null,
      elevationScale: spec?.elevationScale ?? 1.0,
      soundscapeHint: spec?.soundscapeHint ?? null,
      chunkMetrics: this.season2Env3D?.streamer.getMetrics() ?? null,
      objectCount: this.scene.children.length,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.entityDiag.dispose();
    this.unsubMonitor?.();
    this.enemyRigs.forEach((entry) => this.modelFactory.disposeEnemyRig(entry.rig));
    this.enemyRigs.clear();
    for (const item of this.dyingRigs) {
      this.scene.remove(item.rig.root);
      this.modelFactory.disposeEnemyRig(item.rig);
    }
    this.dyingRigs.length = 0;
    this.heroRig.dispose();
    for (const auraGroup of this.weaponAuraGroups) {
      if (auraGroup.parent) {
        auraGroup.parent.remove(auraGroup);
      }
    }
    this.weaponAuraGroups.length = 0;
    for (const geo of this.weaponAuraGeo) geo.dispose();
    for (const mat of this.weaponAuraMat) mat.dispose();
    this.weaponAuraGeo.length = 0;
    this.weaponAuraMat.length = 0;
    this.weaponAuraMotes.length = 0;
    this.remoteHeroRigs.forEach((entry) => {
      this.scene.remove(entry.rig.root);
      entry.rig.dispose();
      if (entry.dragonRig) {
        this.scene.remove(entry.dragonRig.root);
        entry.dragonRig.dispose();
      }
    });
    this.remoteHeroRigs.clear();
    if (this.companionFx) {
      this.companionFx.dispose();
      this.companionFx = null;
    }
    if (this.companionRig) {
      this.scene.remove(this.companionRig.root);
      this.companionRig.dispose();
      this.companionRig = null;
      this.companionKey = null;
    }
    if (this.expedition3D) {
      this.expedition3D.dispose();
    }
    this.openWorld3D.dispose();
    if (this.worldTransitions3D) {
      this.worldTransitions3D.dispose();
    }
    if (this.mapLandmarks3D) {
      this.mapLandmarks3D.dispose();
    }
    if (this.season2Env3D) {
      this.season2Env3D.dispose();
    }
    this.modelFactory.dispose(true);
    this.nightSky?.dispose();
    this.volumetricBeams?.dispose();
    this.ambientParticles?.dispose();
    this.vfx.dispose();
    this.env3D.dispose();
    this.textures.dispose();
    this.envTexture.dispose();
    this.hemiLight.dispose();
    this.keyLight.shadow.map?.dispose();
    this.keyLight.dispose();
    this.rimLight.dispose();
    this.backRimLight.dispose();
    this.heroLight.dispose();
    this.heroRimLight.dispose();
    this.heroFaceFillLight.dispose();
    for (const slot of this.combatLightPool) {
      slot.light.dispose();
    }
    this.combatLightPool.length = 0;
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposedTexs = new Set<THREE.Texture>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && typeof mesh.geometry.dispose === 'function' && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      for (const mat of mats) {
        if (!mat || disposedMats.has(mat)) continue;
        disposedMats.add(mat);
        const values = Object.values(mat as unknown as Record<string, unknown>);
        for (const val of values) {
          if (val instanceof THREE.Texture && !disposedTexs.has(val)) {
            disposedTexs.add(val);
            val.dispose();
          }
        }
        mat.dispose();
      }
    });
    this.scene.environment = null;
    this.scene.background = null;
    this.scene.fog = null;
    this.scene.clear();
    this.disposePostProcessingComposer();
    glbAssetManager.purgeUnusedNow();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    try {
      this.renderer.renderLists?.dispose?.();
      this.renderer.setRenderTarget(null);
    } catch {
      // Ignora se contexto já foi perdido
    }
    this.renderer.dispose();
    if (!this.contextLost) {
      try {
        // Libera o contexto de verdade: sem isso, reconstruções seguidas
        // acumulam contextos WebGL vivos e o navegador apaga o novo.
        this.renderer.forceContextLoss();
      } catch {
        // Ignora se o contexto já foi liberado pelo navegador
      }
    }
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
