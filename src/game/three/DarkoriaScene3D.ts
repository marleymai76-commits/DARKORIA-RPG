import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { getDragonEvolutionStage } from '../../data/dragons';
import { ENCHANTMENT_COLORS } from '../../data/equipment';
import { ELITE_MODIFIER_META, ENEMY_CATEGORY_META } from '../../data/villains';
import { DragonEvolutionStage, DragonId, HeroId } from '../../types/game';
import { RemotePlayer3DState } from '../../types/multiplayer';
import { CompanionDragonEntity, DarkoriaEngine, PlayerEntity } from '../engine';
import { buildEnvironment3D, Environment3DHandle } from './environment3d';
import { ExpeditionObjects3D } from './expedition3d';
import {
  BIOME_PALETTES,
  createProceduralTexturePack,
  ProceduralTexturePack,
  toWorldSize,
  toWorldX,
  toWorldZ,
} from './materials';
import { CompanionDragonRig3D, EnemyRig3D, HeroRig3D, ModelFactory3D } from './models3d';
import { OpenWorldObjects3D } from './openWorld3d';
import { VfxManager3D } from './vfx3d';

const _projVec = new THREE.Vector3();

interface DyingEnemyRig {
  rig: EnemyRig3D;
  elapsed: number;
  duration: number;
  wispAccum: number;
}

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

export class DarkoriaScene3D {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;

  private readonly envTexture: THREE.Texture;
  private readonly textures: ProceduralTexturePack;
  private readonly env3D: Environment3DHandle;
  private readonly expedition3D: ExpeditionObjects3D | null = null;
  private readonly openWorld3D: OpenWorldObjects3D;
  private readonly modelFactory: ModelFactory3D;
  private readonly heroRig: HeroRig3D;
  private readonly weaponAuraGroup: THREE.Group | null = null;
  private readonly weaponAuraMotes: THREE.Mesh[] = [];
  private readonly weaponAuraGeo: THREE.BufferGeometry[] = [];
  private readonly weaponAuraMat: THREE.Material[] = [];
  private readonly companionRig: CompanionDragonRig3D | null = null;
  private readonly vfx: VfxManager3D;
  private readonly enemyRigs = new Map<number, { rig: EnemyRig3D; isBoss: boolean }>();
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
  private readonly quality: 'high' | 'balanced' | 'mobile_eco';
  private readonly resolutionScale: number;

  // Selective HDR Arcane Bloom post-processing pipeline (hardware GPU only; bypassed on software WebGL)
  private composer: EffectComposer | null = null;
  private composerRenderTarget: THREE.WebGLRenderTarget | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private readonly baseBloomStrength = 0.28;

  // Dynamic 3-point & reusable 3-PointLight combat pool (zero runtime light instantiation for Android 60 FPS)
  private readonly keyLight: THREE.DirectionalLight;
  private readonly heroLight: THREE.PointLight;
  private readonly combatLightPool: Array<{
    light: THREE.PointLight;
    energy: number;
  }> = [];
  private readonly tmpLightColor = new THREE.Color();
  private readonly colorArcanePurple = new THREE.Color(0xa855f7);
  private readonly colorIceBlue = new THREE.Color(0x38bdf8);
  private readonly colorRadiantGold = new THREE.Color(0xfbbf24);
  private fxLightEnergy = 0;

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
  private disposed = false;

  constructor(container: HTMLElement, engine: DarkoriaEngine) {
    this.isSoftwareGl = detectSoftwareWebGL();
    const quality = engine.settings.performanceMode;
    this.quality = quality;
    this.resolutionScale = engine.settings.resolutionScale ?? 1.0;
    const castShadows =
      !this.isSoftwareGl &&
      (engine.settings.shadowsEnabled ?? true) &&
      quality !== 'mobile_eco';
    const palette = BIOME_PALETTES[engine.map.id];

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && quality !== 'mobile_eco',
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    // Guarantee pixel ratio <= 2 on mobile/desktop GPUs (1 on software WebGL), scaled by Android optimization setting
    const initialDpr = this.isSoftwareGl
      ? 1
      : Math.min(2, Math.max(0.65, (window.devicePixelRatio || 1) * this.resolutionScale));
    this.renderer.setPixelRatio(initialDpr);

    this.renderer.shadowMap.enabled = castShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const domEl = this.renderer.domElement;
    domEl.style.display = 'block';
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(domEl);

    // Scene & subtle edge FogExp2 for atmospheric depth
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(palette.fogColor);
    this.scene.fog = new THREE.FogExp2(palette.fogColor, 0.0135);

    // Studio IBL reflections for realistic metallic armor, weapons & wet ground sheen
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envTexture;
    roomEnv.dispose();
    pmrem.dispose();

    // Angled Isometric 3D Camera (shallow 38° FOV for rich tabletop ARPG depth)
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 165);

    // HemisphereLight: dark slate-violet sky (#4a4e69) + deep dark-brown ground bounce (#22223b)
    const hemi = new THREE.HemisphereLight(0x4a4e69, 0x22223b, 1.05);
    this.scene.add(hemi);

    // Warm golden DirectionalLight (#ffd166) casting soft 1024x1024 shadows (60 FPS Android target)
    this.keyLight = new THREE.DirectionalLight(0xffd166, 2.35);
    this.keyLight.position.set(14, 28, 16);
    if (castShadows) {
      this.keyLight.castShadow = true;
      const shadowMapRes = quality === 'high' ? 1024 : 512;
      this.keyLight.shadow.mapSize.set(shadowMapRes, shadowMapRes);
      const d = 22;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 75;
      this.keyLight.shadow.bias = -0.00045;
      this.keyLight.shadow.normalBias = 0.026;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(palette.rimLightColor, palette.rimLightIntensity * 0.85);
    rimLight.position.set(-18, 14, -18);
    this.scene.add(rimLight);

    // Enchanted Hero Weapon / Lantern Local Glow Light
    this.heroLight = new THREE.PointLight(
      new THREE.Color(engine.hero.accentColor).getHex(),
      3.8,
      15,
      1.55
    );
    this.heroLight.position.set(0, 2.4, 0);
    this.scene.add(this.heroLight);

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

    // Procedural PBR + Anti-Tiling + VFX textures
    this.textures = createProceduralTexturePack(
      engine.map.id,
      this.renderer.capabilities.getMaxAnisotropy(),
      quality
    );

    // Build 3D Biome Environment (anti-tiling terrain, sculpted landmarks & atmospheric motes)
    this.env3D = buildEnvironment3D(
      engine.map,
      engine.obstacles,
      engine.worldSize,
      this.textures,
      castShadows,
      quality
    );
    this.scene.add(this.env3D.group);

    // Build Sculpted 3D Hero, Optional 3D Companion Dragon & Campaign Expedition Objects
    this.modelFactory = new ModelFactory3D(
      this.textures,
      castShadows,
      quality === 'mobile_eco'
    );
    this.heroRig = this.modelFactory.createHeroRig(engine.hero.id);
    this.scene.add(this.heroRig.root);

    if (engine.weaponEnchantment) {
      const hexStr = ENCHANTMENT_COLORS[engine.weaponEnchantment.element] ?? '#FBBF24';
      const elemColor = new THREE.Color(hexStr);
      this.heroLight.color.lerp(elemColor, 0.58);

      const auraGroup = new THREE.Group();
      const ringGeo = new THREE.TorusGeometry(0.32, 0.028, 8, 24);
      const ringMat = new THREE.MeshStandardMaterial({
        color: elemColor,
        emissive: elemColor,
        emissiveIntensity: 2.15,
        roughness: 0.2,
        metalness: 0.6,
        transparent: true,
        opacity: 0.88,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI * 0.5;
      ringMesh.position.y = 0.25;
      auraGroup.add(ringMesh);
      this.weaponAuraGeo.push(ringGeo);
      this.weaponAuraMat.push(ringMat);

      const moteGeo = new THREE.OctahedronGeometry(0.065, 0);
      const moteMat = new THREE.MeshStandardMaterial({
        color: elemColor,
        emissive: elemColor,
        emissiveIntensity: 2.4,
        roughness: 0.15,
        metalness: 0.3,
      });
      this.weaponAuraGeo.push(moteGeo);
      this.weaponAuraMat.push(moteMat);

      const moteCount = quality === 'mobile_eco' ? 2 : 4;
      for (let m = 0; m < moteCount; m++) {
        const mote = new THREE.Mesh(moteGeo, moteMat);
        const angle = (Math.PI * 2 * m) / moteCount;
        mote.position.set(Math.cos(angle) * 0.34, 0.22 + m * 0.14, Math.sin(angle) * 0.34);
        auraGroup.add(mote);
        this.weaponAuraMotes.push(mote);
      }

      this.heroRig.weaponPivot.add(auraGroup);
      this.weaponAuraGroup = auraGroup;
    }

    if (engine.companion) {
      const evoStage = getDragonEvolutionStage(engine.companion.level).stage;
      this.companionRig = this.modelFactory.createCompanionDragonRig(
        engine.companion.dragonId,
        evoStage
      );
      this.companionRig.root.position.set(
        toWorldX(engine.companion.x),
        0,
        toWorldZ(engine.companion.y)
      );
      this.scene.add(this.companionRig.root);
    }

    if (engine.map.isCampaignRegion && engine.map.eggId) {
      this.expedition3D = new ExpeditionObjects3D(engine.map.eggId, this.textures);
      this.scene.add(this.expedition3D.group);
    }

    // Build Open-World 3D Landmarks (Hidden Chests, Regional NPC, Arcane Portal, Rare Elite Halos)
    this.openWorld3D = new OpenWorldObjects3D(engine, this.textures);
    this.scene.add(this.openWorld3D.group);

    // Build 3D Combat VFX Manager
    this.vfx = new VfxManager3D(this.textures, quality);
    this.scene.add(this.vfx.group);

    // Initial camera & player position
    this.prevCritHits = engine.critHits;
    this.prevSpecialCasts = engine.specialCasts;
    this.camTargetX = toWorldX(engine.player.x);
    this.camTargetZ = toWorldZ(engine.player.y);
    this.heroRig.root.position.set(this.camTargetX, 0, this.camTargetZ);
    this.updateCameraTransform(0.016, engine);

    const initW = Math.max(1, container.clientWidth || window.innerWidth);
    const initH = Math.max(1, container.clientHeight || window.innerHeight);

    // Setup Selective High-Threshold HDR Bloom (threshold: 0.85, strength: 0.45, radius: 0.36) on hardware GPUs
    // Only HDR emissive elements (>0.85 linear luminance: arrows, crystals, monster eyes, purple fissures, specials)
    // emit a real optical halo while terrain, trees, rocks & armor remain 100% razor-sharp.
    if (!this.isSoftwareGl && (engine.settings.bloomEnabled ?? true)) {
      const gl = this.renderer.getContext();
      const isWebGL2 = this.renderer.capabilities.isWebGL2;
      const hasColorBufferFloat = isWebGL2 && Boolean(gl.getExtension('EXT_color_buffer_float'));
      const hasColorBufferHalfFloat =
        isWebGL2 && Boolean(gl.getExtension('EXT_color_buffer_half_float'));
      const supportsHalfFloatRT = hasColorBufferFloat || hasColorBufferHalfFloat;

      // Spec-safe MSAA: WebGL2 guarantees multisampled RGBA16F only with EXT_color_buffer_float
      const allowMsaa = isWebGL2 && (!supportsHalfFloatRT || hasColorBufferFloat);
      const dpr = initialDpr;
      const rt = new THREE.WebGLRenderTarget(
        Math.max(1, Math.round(initW * dpr)),
        Math.max(1, Math.round(initH * dpr)),
        {
          type: supportsHalfFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType,
          samples: allowMsaa ? (quality === 'high' ? 4 : quality === 'balanced' ? 2 : 0) : 0,
        }
      );
      this.composerRenderTarget = rt;
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.setPixelRatio(dpr);

      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);

      const bloomScale = quality === 'mobile_eco' ? 0.5 : 1.0;
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(initW * dpr * bloomScale)),
          Math.max(1, Math.floor(initH * dpr * bloomScale))
        ),
        this.baseBloomStrength, // strength: 0.28 (balanced, refined arcane glow)
        0.4, // radius: 0.4
        0.9 // threshold: 0.9 (high cutoff — affects ONLY HDR emissives in 3D canvas)
      );
      this.composer.addPass(this.bloomPass);

      // OutputPass applies ACESFilmicToneMapping + SRGBColorSpace cleanly after linear HDR bloom
      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);
    }

    this.resize(initW, initH);

    // Pre-warm shaders on hardware GPUs to eliminate first-frame combat hitch
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public adjustZoom(delta: number): void {
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom + delta, 0.78, 1.32);
  }

  public resize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const desiredDpr = this.isSoftwareGl
      ? 1
      : Math.min(2, Math.max(0.65, (window.devicePixelRatio || 1) * this.resolutionScale));
    const dprChanged = this.renderer.getPixelRatio() !== desiredDpr;
    if (dprChanged) {
      this.renderer.setPixelRatio(desiredDpr);
    }
    if (w === this.width && h === this.height && !dprChanged) return;
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);

    if (this.composer) {
      this.composer.setPixelRatio(desiredDpr);
      this.composer.setSize(w, h);
      if (this.bloomPass && this.quality === 'mobile_eco') {
        this.bloomPass.setSize(
          Math.max(1, Math.floor(w * desiredDpr * 0.5)),
          Math.max(1, Math.floor(h * desiredDpr * 0.5))
        );
      }
    }
  }

  private updateCameraTransform(dt: number, engine: DarkoriaEngine): void {
    const px = toWorldX(engine.player.x);
    const pz = toWorldZ(engine.player.y);

    // Smooth exponential camera follow (zero jitter)
    this.camTargetX = THREE.MathUtils.damp(this.camTargetX, px, 8.5, dt);
    this.camTargetZ = THREE.MathUtils.damp(this.camTargetZ, pz, 8.5, dt);

    // Automatically widen isometric framing slightly during boss encounters or portrait phones
    const aspect = this.width / Math.max(1, this.height);
    const portraitBoost = aspect < 0.85 ? 1.24 : aspect < 1.1 ? 1.12 : 1.0;
    const bossBoost = engine.enemies.some((e) => e.kind === 'boss') ? 1.1 : 1.0;
    const desiredZoom = this.targetZoom * portraitBoost * bossBoost;
    this.zoomFactor = THREE.MathUtils.damp(this.zoomFactor, desiredZoom, 4.5, dt);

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
      totalMag = Math.min(0.52, totalMag);
      if (totalMag > 0.001) {
        shakeX = (Math.random() - 0.5) * totalMag;
        shakeZ = (Math.random() - 0.5) * totalMag;
      }
    }

    // Isometric angled top-down offset (~52 deg pitch, cardinal screen alignment for natural joystick)
    const camHeight = 20.5 * this.zoomFactor;
    const camBack = 15.8 * this.zoomFactor;
    this.camera.position.set(
      this.camTargetX + shakeX,
      camHeight,
      this.camTargetZ + camBack + shakeZ
    );
    this.camera.lookAt(this.camTargetX + shakeX * 0.4, 0.75, this.camTargetZ + shakeZ * 0.4);

    // Keep shadow-casting directional key light tightly centered on hero
    this.keyLight.position.set(this.camTargetX + 14, 28, this.camTargetZ + 16);
    this.keyLight.target.position.set(this.camTargetX, 0, this.camTargetZ);
    this.keyLight.target.updateMatrixWorld();

    // Organic enchanted hero aura flicker
    this.heroLight.position.set(px, 2.35, pz);
    this.heroLight.intensity = 3.6 + Math.sin(engine.elapsedSec * 7.2) * 0.35;
  }

  public syncAndRender(engine: DarkoriaEngine, rawDt: number): void {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const frozen =
      engine.isPaused ||
      Boolean(engine.pendingLevelUpChoices) ||
      Boolean(engine.pendingEggDiscovery);
    const simDt = frozen ? 0 : dt;
    const elapsed = engine.elapsedSec;

    // 1. Update 3D Environment animations (seal, braziers, crystals, motes)
    if (!frozen) {
      this.env3D.update(elapsed, simDt);
    }
    if (this.expedition3D) {
      this.expedition3D.sync(engine, elapsed);
    }
    this.openWorld3D.sync(engine, elapsed);

    // 2. Sync & Animate Sculpted 3D Hero Rig & Optional Flying Companion Dragon
    const px = toWorldX(engine.player.x);
    const pz = toWorldZ(engine.player.y);
    this.heroRig.root.position.set(px, 0, pz);
    this.heroRig.update(engine.player, elapsed, simDt);
    if (this.weaponAuraGroup) {
      this.weaponAuraGroup.rotation.y = elapsed * 2.8;
      for (let m = 0; m < this.weaponAuraMotes.length; m++) {
        const mote = this.weaponAuraMotes[m];
        const a = elapsed * 3.4 + (Math.PI * 2 * m) / Math.max(1, this.weaponAuraMotes.length);
        mote.position.set(
          Math.cos(a) * 0.34,
          0.22 + Math.sin(elapsed * 4.2 + m * 1.4) * 0.16,
          Math.sin(a) * 0.34
        );
        mote.rotation.y = elapsed * 4.0 + m;
      }
    }

    if (this.companionRig && engine.companion) {
      this.companionRig.root.position.set(
        toWorldX(engine.companion.x),
        0,
        toWorldZ(engine.companion.y)
      );
      this.companionRig.update(engine.companion, elapsed, simDt);
    }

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
        burstSlot.energy = THREE.MathUtils.damp(burstSlot.energy, 0, 6.8, simDt);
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
          slot.light.position.set(toWorldX(pr.x), 1.45, toWorldZ(pr.y));
          const targetInt = pr.style === 'orb' ? maxProjLightIntensity : maxProjLightIntensity * 0.78;
          slot.energy = THREE.MathUtils.damp(slot.energy, targetInt, 14, simDt);
          slot.light.intensity = slot.energy;
        } else {
          // Fallback: if a second recent ring explosion exists, illuminate it briefly; otherwise fade smoothly
          const ringFallback = engine.rings.length > 1 + s ? engine.rings[engine.rings.length - 2 - s] : null;
          if (ringFallback && ringFallback.life > ringFallback.maxLife * 0.55) {
            slot.light.color.set(ringFallback.color);
            slot.light.position.set(toWorldX(ringFallback.x), 2.0, toWorldZ(ringFallback.y));
            slot.energy = THREE.MathUtils.damp(slot.energy, 5.5, 10, simDt);
            slot.light.intensity = slot.energy;
          } else if (slot.energy > 0.04) {
            slot.energy = THREE.MathUtils.damp(slot.energy, 0, 9.5, simDt);
            slot.light.intensity = slot.energy;
          } else {
            slot.energy = 0;
            slot.light.intensity = 0;
          }
        }
      }
    } else if (burstSlot && burstSlot.energy > 0.05) {
      // Allow Level-Up golden light burst to breathe & decay smoothly while Level-Up modal is displayed
      burstSlot.energy = THREE.MathUtils.damp(burstSlot.energy, 0, 2.2, dt);
      burstSlot.light.intensity = burstSlot.energy;
      this.fxLightEnergy = burstSlot.energy;
    }

    // 3. Sync & Animate 3D Enemies & Bosses (zero-GC activeEnemyIds reuse + articulated death queue)
    this.activeEnemyIds.clear();
    for (let i = 0; i < engine.enemies.length; i++) {
      const enemy = engine.enemies[i];
      this.activeEnemyIds.add(enemy.id);
      let entry = this.enemyRigs.get(enemy.id);
      if (!entry) {
        const rig = this.modelFactory.createEnemyRig(enemy);
        entry = { rig, isBoss: enemy.kind === 'boss' };
        this.enemyRigs.set(enemy.id, entry);
        this.scene.add(rig.root);
      }
      const isVanished = Boolean(enemy.vanishTimer && enemy.vanishTimer > 0);
      entry.rig.root.visible = !isVanished;
      entry.rig.root.position.set(toWorldX(enemy.x), 0, toWorldZ(enemy.y));
      if (!isVanished) {
        entry.rig.update(enemy, elapsed, simDt);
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

    // 4. Update Isometric Camera first so smoke billboards and X-Ray occlusion align with current frame's view
    this.updateCameraTransform(dt, engine);
    this.env3D.updateOcclusion(this.camera.position, px, pz, dt);

    // 5. Sync 3D Combat VFX, Pooled Projectiles, Slash Trails, Specials, Level-Up Pillar & Particle Pools
    this.vfx.sync(engine, elapsed, simDt, this.camera.quaternion, dt);

    // Apply signature special ability / Boss Impact / Level-Up flash light pulse onto Pool Slot 0
    if (this.vfx.pendingFlashColor !== null && burstSlot) {
      burstSlot.light.color.setHex(this.vfx.pendingFlashColor);
      burstSlot.light.position.set(this.vfx.pendingFlashX, 2.5, this.vfx.pendingFlashZ);
      burstSlot.energy = Math.max(burstSlot.energy, this.vfx.pendingFlashEnergy);
      burstSlot.light.intensity = burstSlot.energy;
      this.fxLightEnergy = burstSlot.energy;
      this.vfx.pendingFlashColor = null;
    }

    // Subtle dynamic bloom surge during special ability detonations, smoothly returning to 0.28
    if (this.bloomPass) {
      const surge = this.fxLightEnergy > 5.0 ? Math.min(0.07, (this.fxLightEnergy - 5.0) * 0.012) : 0;
      const targetStrength = this.baseBloomStrength + surge;
      this.bloomPass.strength = THREE.MathUtils.damp(this.bloomPass.strength, targetStrength, 10, dt);
    }

    // 6. Render Frame (Selective HDR Bloom Composer on GPU, direct render on software WebGL)
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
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

      const targetX = toWorldX(rp.x);
      const targetZ = toWorldZ(rp.y);
      const prevX = entry.curX;
      const prevZ = entry.curZ;
      entry.curX = THREE.MathUtils.damp(entry.curX, targetX, 14, clampedDt);
      entry.curZ = THREE.MathUtils.damp(entry.curZ, targetZ, 14, clampedDt);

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

      entry.rig.root.position.set(entry.curX, 0, entry.curZ);
      entry.rig.update(p, elapsed, clampedDt);

      // Sync & animate remote player's 3D companion dragon in its authoritative 5-stage evolution
      const desiredDragonId = rp.dragonId ?? null;
      const desiredDragonStage: DragonEvolutionStage | null = desiredDragonId
        ? rp.dragonStage ?? getDragonEvolutionStage(rp.dragonLevel || 1).stage
        : null;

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

        const orbitAngle = elapsed * 1.45 + i * 2.1;
        const desiredDX = entry.curX + Math.cos(orbitAngle) * 1.75;
        const desiredDZ = entry.curZ + Math.sin(orbitAngle) * 1.55;
        entry.dragonCurX = THREE.MathUtils.damp(entry.dragonCurX, desiredDX, 6.5, clampedDt);
        entry.dragonCurZ = THREE.MathUtils.damp(entry.dragonCurZ, desiredDZ, 6.5, clampedDt);

        entry.dragonProxy.level = rp.dragonLevel || 1;
        entry.dragonProxy.facingAngle = rp.facingAngle;
        entry.dragonProxy.wingPhase += clampedDt * (entry.dragonBreathTimer > 0 ? 14 : 9);
        entry.dragonProxy.skillAnimTimer = entry.dragonBreathTimer;
        entry.dragonProxy.attackAnimTimer = entry.dragonBreathTimer > 0 ? entry.dragonBreathTimer * 0.5 : 0;

        entry.dragonRig.root.position.set(entry.dragonCurX, 0, entry.dragonCurZ);
        entry.dragonRig.update(entry.dragonProxy, elapsed, clampedDt);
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

    // 1. Subtle Low-HP Crimson Vignette
    const hpRatio = engine.player.hp / Math.max(1, engine.player.maxHp);
    if (hpRatio <= 0.3) {
      const pulse = 0.22 + Math.sin(engine.elapsedSec * 7.5) * 0.1;
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.28,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(185, 28, 28, ${pulse.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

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
      if (e.hp >= e.maxHp && !isSpecialTier && !(e.shieldHp && e.shieldHp > 0)) continue;

      const headY = toWorldSize(e.radius) * 2.35 + 0.68;
      _projVec.set(toWorldX(e.x), headY, toWorldZ(e.y));
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;

      const sx = (_projVec.x * 0.5 + 0.5) * width;
      const sy = (-_projVec.y * 0.5 + 0.5) * height;
      if (sx < -80 || sx > width + 80 || sy < -40 || sy > height + 40) continue;

      const isMiniOrGuardian = e.enemyCategory === 'mini_chefe' || e.isEggGuardian;
      const barW = isMiniOrGuardian
        ? 82
        : isSpecialTier
          ? 68
          : Math.max(30, Math.min(54, e.radius * 1.9));
      const barH = isMiniOrGuardian ? 7 : isSpecialTier ? 6 : 5;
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
        const nx = (_projVec.x * 0.5 + 0.5) * width;
        const ny = (-_projVec.y * 0.5 + 0.5) * height;
        if (nx > -80 && nx < width + 80 && ny > -30 && ny < height + 30) {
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

    // Remote Multiplayer Hunters Projected Overhead Nameplates & HP Bars
    this.remoteHeroRigs.forEach((entry) => {
      const rp = entry.state;
      _projVec.set(entry.curX, 3.25, entry.curZ);
      _projVec.project(this.camera);
      if (_projVec.z > 1) return;

      const rx = (_projVec.x * 0.5 + 0.5) * width;
      const ry = (-_projVec.y * 0.5 + 0.5) * height;
      if (rx < -90 || rx > width + 90 || ry < -40 || ry > height + 40) return;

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

    // 3. Projected 3D Floating Damage Numbers & Skill Callouts
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of engine.floatingTexts) {
      const progress = 1 - ft.life / Math.max(0.01, ft.maxLife);
      const liftY = 1.65 + progress * 1.45;
      _projVec.set(toWorldX(ft.x), liftY, toWorldZ(ft.y));
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;

      const sx = (_projVec.x * 0.5 + 0.5) * width;
      const sy = (-_projVec.y * 0.5 + 0.5) * height;
      const alpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.45));
      const fontSize = Math.round(14 * ft.scale);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(7, 5, 14, 0.92)';
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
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
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (engine.companion) {
      const dx = x0 + engine.companion.x * scale;
      const dy = y0 + engine.companion.y * scale;
      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.arc(dx, dy, 2.3, 0, Math.PI * 2);
      ctx.fill();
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

    const px = x0 + engine.player.x * scale;
    const py = y0 + engine.player.y * scale;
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

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enemyRigs.forEach((entry) => this.modelFactory.disposeEnemyRig(entry.rig));
    this.enemyRigs.clear();
    for (const item of this.dyingRigs) {
      this.scene.remove(item.rig.root);
      this.modelFactory.disposeEnemyRig(item.rig);
    }
    this.dyingRigs.length = 0;
    this.heroRig.dispose();
    if (this.weaponAuraGroup && this.weaponAuraGroup.parent) {
      this.weaponAuraGroup.parent.remove(this.weaponAuraGroup);
    }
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
    if (this.companionRig) {
      this.companionRig.dispose();
    }
    if (this.expedition3D) {
      this.expedition3D.dispose();
    }
    this.openWorld3D.dispose();
    this.modelFactory.dispose();
    this.vfx.dispose();
    this.env3D.dispose();
    this.textures.dispose();
    this.envTexture.dispose();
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
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
