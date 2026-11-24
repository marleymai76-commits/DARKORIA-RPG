import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DRAGON_EGG_MAP } from '../data/dragons';
import { CompanionDragonEntity } from '../game/engine';
import { createProceduralTexturePack } from '../game/three/materials';
import { CompanionDragonRig3D, ModelFactory3D } from '../game/three/models3d';
import { DragonEvolutionStage, DragonId } from '../types/game';

interface DragonStage3DProps {
  dragonId: DragonId;
  mode: 'showcase' | 'hatch';
  evolutionStage?: DragonEvolutionStage;
  lockedEggPreview?: boolean;
  roarNonce?: number;
  bondNonce?: number;
  onHatchRevealed?: () => void;
  className?: string;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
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

  // Overlapping dragon-egg scales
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

  // Glowing elemental fracture veins canvas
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

  // Also paint faint crack lines into albedo so shell reads even under low emissive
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
    const t = i / steps; // 0 bottom -> 1 top
    const angle = t * Math.PI;
    // Tapered upper half for authentic dragon-egg silhouette
    const taper = 1 - t * 0.28;
    const r = Math.sin(angle) * 0.58 * taper;
    const y = (t - 0.5) * 1.48;
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  return new THREE.LatheGeometry(pts, 24);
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

export function DragonStage3D({
  dragonId,
  mode,
  evolutionStage = 'filhote',
  lockedEggPreview = false,
  roarNonce = 0,
  bondNonce = 0,
  onHatchRevealed,
  className = '',
}: DragonStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onRevealedRef = useRef(onHatchRevealed);
  onRevealedRef.current = onHatchRevealed;

  const actionTriggerRef = useRef<{
    roar: () => void;
    bond: () => void;
  }>({
    roar: () => {},
    bond: () => {},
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

    const def = DRAGON_EGG_MAP[dragonId];
    const isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth || 360);
    const height = Math.max(1, container.clientHeight || 280);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    camera.position.set(0, 1.95, 5.1);
    camera.lookAt(0, 1.2, 0);

    // Balanced 3-Point Studio + Elemental Lighting
    const hemiLight = new THREE.HemisphereLight(0xcbd5ff, 0x160f24, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(3.6, 5.6, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const primaryColor = new THREE.Color(def.primaryColor);
    const glowColor = new THREE.Color(def.glowColor);

    const rimLight = new THREE.DirectionalLight(glowColor, 1.9);
    rimLight.position.set(-3.4, 2.8, -3.5);
    scene.add(rimLight);

    const altarLight = new THREE.PointLight(primaryColor, 2.8, 9, 1.6);
    altarLight.position.set(0, 0.9, 0.4);
    scene.add(altarLight);

    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];
    const ownedTexs: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      ownedGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      ownedMats.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      ownedTexs.push(t);
      return t;
    };

    const textures = createProceduralTexturePack(
      def.regionId,
      renderer.capabilities.getMaxAnisotropy(),
      isSoftwareGl ? 'mobile_eco' : 'high'
    );
    const modelFactory = new ModelFactory3D(textures, !isSoftwareGl, isSoftwareGl);

    // Root turntable for interactive 360 drag
    const turntable = new THREE.Group();
    scene.add(turntable);

    // Sculpted Runic Pedestal
    const pedestalGeo = trackGeo(new THREE.CylinderGeometry(1.38, 1.62, 0.28, 28));
    const pedestalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b1529,
        roughness: 0.55,
        metalness: 0.42,
      })
    );
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.14;
    pedestal.receiveShadow = true;
    turntable.add(pedestal);

    const runeRingGeo = trackGeo(new THREE.RingGeometry(1.02, 1.24, 36));
    runeRingGeo.rotateX(-Math.PI / 2);
    const runeRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const runeRing = new THREE.Mesh(runeRingGeo, runeRingMat);
    runeRing.position.y = 0.02;
    turntable.add(runeRing);

    // Sculpted 3D Elemental Egg Group (used in hatch mode & lockedEggPreview)
    const eggGroup = new THREE.Group();
    eggGroup.position.set(0, 0.92, 0);
    const { colorMap: eggColMap, emissiveMap: eggEmMap } = createEggTextures(
      def.primaryColor,
      def.secondaryColor,
      def.glowColor
    );
    eggColMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
    trackTex(eggColMap);
    trackTex(eggEmMap);

    const eggGeo = trackGeo(createEggLatheGeometry());
    const eggMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: eggColMap,
        emissive: glowColor,
        emissiveMap: eggEmMap,
        emissiveIntensity: mode === 'hatch' ? 1.2 : 0.85,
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

    const showEggInitially = mode === 'hatch' || lockedEggPreview;
    eggGroup.visible = showEggInitially;
    turntable.add(eggGroup);

    // Eggshell Rupture Shards (for Hatch Cinematic)
    interface ShellShard {
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      rx: number;
      ry: number;
    }
    const shards: ShellShard[] = [];
    const shardGroup = new THREE.Group();
    shardGroup.visible = false;
    turntable.add(shardGroup);

    if (mode === 'hatch') {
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
        const angle = (i / 14) * Math.PI * 2;
        const elev = (i % 3) * 0.35 + 0.15;
        m.scale.set(1.2, 0.55, 0.9);
        m.position.set(Math.cos(angle) * 0.25, 0.95 + (i % 4) * 0.12, Math.sin(angle) * 0.25);
        shardGroup.add(m);
        shards.push({
          mesh: m,
          vx: Math.cos(angle) * (2.6 + (i % 3) * 0.8),
          vy: 2.2 + elev * 3.1,
          vz: Math.sin(angle) * (2.6 + (i % 3) * 0.8),
          rx: 4.5 + (i % 5),
          ry: 3.2 + (i % 4),
        });
      }
    }

    // Expanding Elemental Shockwave Ring (Hatch Burst & Bond Pulse)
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

    // 3D Companion Dragon Rig
    let dragonRig: CompanionDragonRig3D | null = null;
    const dragonHolder = new THREE.Group();
    turntable.add(dragonHolder);

    const effectiveStage: DragonEvolutionStage = mode === 'hatch' ? 'filhote' : evolutionStage;
    const stageStubLevelMap: Record<DragonEvolutionStage, number> = {
      filhote: 1,
      jovem: 15,
      adulto: 25,
      ancestral: 35,
      lendario: 45,
    };
    const stageCameraZMap: Record<DragonEvolutionStage, number> = {
      filhote: 4.85,
      jovem: 5.15,
      adulto: 5.5,
      ancestral: 5.95,
      lendario: 6.35,
    };
    const baseCamZ = lockedEggPreview ? 5.1 : stageCameraZMap[effectiveStage] ?? 5.15;
    camera.position.z = baseCamZ;
    const stubLevel = stageStubLevelMap[effectiveStage] ?? 1;
    const dragonStub = createStubDragonEntity(dragonId, stubLevel);

    if (!lockedEggPreview) {
      dragonRig = modelFactory.createCompanionDragonRig(dragonId, effectiveStage);
      // Hide flat ground shadow plane inside studio stage so pedestal reads crisply
      dragonRig.root.children.forEach((child, idx) => {
        if (idx === 0 && child.position.y < 0.1) {
          child.visible = false;
        }
      });
      dragonHolder.position.set(0, -0.42, 0);
      dragonHolder.add(dragonRig.root);
      if (mode === 'hatch') {
        dragonHolder.visible = false;
        dragonHolder.scale.setScalar(0.05);
      } else {
        dragonHolder.scale.setScalar(0.95);
      }
    }

    // Orbiting Elemental Embers (Pre-allocated Float32Array)
    const EMBER_COUNT = isSoftwareGl ? 18 : 34;
    const emberPos = new Float32Array(EMBER_COUNT * 3);
    const emberSeed = new Float32Array(EMBER_COUNT);
    for (let i = 0; i < EMBER_COUNT; i++) {
      emberSeed[i] = (i / EMBER_COUNT) * Math.PI * 2;
    }
    const emberGeo = trackGeo(new THREE.BufferGeometry());
    const emberAttr = new THREE.BufferAttribute(emberPos, 3);
    emberGeo.setAttribute('position', emberAttr);
    const emberMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.14,
        color: glowColor,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const embers = new THREE.Points(emberGeo, emberMat);
    scene.add(embers);

    // Interactive 360 Drag Controls (zero OrbitControls overhead, buttery damping)
    let isDragging = false;
    let lastPointerX = 0;
    let targetYaw = 0.25;
    let currentYaw = 0.25;
    let bondTimer = 0;
    let roarZoomTimer = 0;
    let shockTimer = 0;
    let hatchRevealedNotified = false;
    let hatchBurstTriggered = false;

    actionTriggerRef.current = {
      roar: () => {
        if (dragonRig) {
          dragonRig.triggerFireBreath?.(1.75);
          roarZoomTimer = 1.4;
          shockTimer = 0.75;
        }
      },
      bond: () => {
        bondTimer = 1.5;
        shockTimer = 0.85;
        if (dragonRig) {
          dragonRig.triggerFireBreath?.(0.75);
        }
      },
    };

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      lastPointerX = ev.clientX;
      renderer.domElement.setPointerCapture(ev.pointerId);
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
        renderer.domElement.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore if already released
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      if (!isDragging) {
        targetYaw += dt * (mode === 'hatch' ? 0.42 : 0.28);
      }
      currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 8, dt);
      turntable.rotation.y = currentYaw;

      // Rune ring slow spin
      runeRing.rotation.z = elapsed * 0.55;

      // Mode-specific Animation State Machine
      if (mode === 'hatch') {
        if (elapsed < 1.45) {
          // Phase 1: Intensifying Energy Charge & Escalating Egg Tremor
          const p = elapsed / 1.45;
          const shakeAmp = 0.02 + p * p * 0.14;
          eggGroup.position.x = Math.sin(elapsed * 48) * shakeAmp;
          eggGroup.position.z = Math.cos(elapsed * 42) * shakeAmp;
          eggGroup.position.y = 0.92 + Math.sin(elapsed * 6) * 0.06 + p * 0.24;
          eggGroup.rotation.z = Math.sin(elapsed * 38) * (0.04 + p * 0.22);
          eggMat.emissiveIntensity = 1.0 + p * p * 4.5;
          altarLight.intensity = 2.6 + p * 5.0;
        } else {
          // Phase 2 & 3: Explosive Rupture -> Dragon Ascent
          if (!hatchBurstTriggered) {
            hatchBurstTriggered = true;
            eggGroup.visible = false;
            shardGroup.visible = true;
            shockTimer = 0.9;
            if (dragonRig) {
              dragonHolder.visible = true;
              dragonRig.triggerFireBreath?.(2.0);
            }
          }

          const burstT = elapsed - 1.45;
          // Animate flying shell fragments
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
            const fadeMat = shards[0]?.mesh.material as THREE.MeshStandardMaterial | undefined;
            if (fadeMat) {
              fadeMat.opacity = Math.max(0, 1 - burstT / 1.25);
            }
          } else {
            shardGroup.visible = false;
          }

          // Smooth Dragon Ascent from Hatch Burst
          const nextScale = THREE.MathUtils.damp(dragonHolder.scale.x, 1.02, 5.5, dt);
          dragonHolder.scale.setScalar(nextScale);
          dragonHolder.position.y = THREE.MathUtils.damp(dragonHolder.position.y, -0.36, 4.5, dt);
          altarLight.intensity = THREE.MathUtils.damp(altarLight.intensity, 3.2, 4, dt);

          if (!hatchRevealedNotified && burstT >= 0.65) {
            hatchRevealedNotified = true;
            onRevealedRef.current?.();
          }
        }
      } else if (lockedEggPreview) {
        // Hovering sealed egg preview
        eggGroup.position.y = 0.94 + Math.sin(elapsed * 2.2) * 0.08;
        eggGroup.rotation.y = elapsed * 0.45;
        eggMat.emissiveIntensity = 0.75 + Math.sin(elapsed * 3.0) * 0.25;
      }

      // Bond happy spin & roar camera zoom
      if (bondTimer > 0) {
        bondTimer = Math.max(0, bondTimer - dt);
        const progress = 1 - bondTimer / 1.5;
        dragonHolder.position.y = -0.42 + Math.sin(progress * Math.PI) * 0.42;
        dragonHolder.rotation.y = Math.sin(progress * Math.PI * 2) * 0.65;
      } else if (mode === 'showcase') {
        dragonHolder.position.y = THREE.MathUtils.damp(dragonHolder.position.y, -0.42, 6, dt);
        dragonHolder.rotation.y = THREE.MathUtils.damp(dragonHolder.rotation.y, 0, 6, dt);
      }

      if (roarZoomTimer > 0) {
        roarZoomTimer = Math.max(0, roarZoomTimer - dt);
      }
      const targetCamZ =
        roarZoomTimer > 0
          ? Math.max(4.4, baseCamZ - 0.65)
          : mode === 'hatch' && elapsed < 1.45
            ? 4.5
            : baseCamZ;
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 5, dt);
      camera.lookAt(0, effectiveStage === 'lendario' || effectiveStage === 'ancestral' ? 1.4 : 1.25, 0);

      // Shockwave Ring expansion
      if (shockTimer > 0) {
        shockTimer = Math.max(0, shockTimer - dt);
        const sp = 1 - shockTimer / 0.9;
        shockMesh.visible = true;
        shockMesh.scale.setScalar(0.8 + sp * 4.4);
        shockMat.opacity = Math.max(0, (1 - sp) * 0.85);
      } else {
        shockMesh.visible = false;
      }

      // Update Dragon Rig
      if (dragonRig && dragonHolder.visible) {
        dragonRig.update(dragonStub, elapsed, dt);
      }

      // Orbiting elemental particles (spiral inward during egg charge, upward celebration after)
      const arr = emberAttr.array as Float32Array;
      const isCharging = mode === 'hatch' && elapsed < 1.45;
      for (let i = 0; i < EMBER_COUNT; i++) {
        const idx = i * 3;
        const seed = emberSeed[i];
        const speed = isCharging ? 3.4 : bondTimer > 0 ? 2.8 : 1.1;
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
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);

      if (dragonRig) {
        dragonRig.dispose();
      }
      modelFactory.dispose();
      textures.dispose();
      envTarget.dispose();
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTexs.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [dragonId, mode, evolutionStage, lockedEggPreview]);

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full select-none cursor-grab active:cursor-grabbing ${className}`}
      aria-label={`Visualização 3D do dragão ${DRAGON_EGG_MAP[dragonId].dragonName}`}
    />
  );
}
