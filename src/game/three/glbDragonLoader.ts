import * as THREE from 'three';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { DragonEvolutionStage, DragonId } from '../../types/game';
import { isDragonSaddleVisible } from '../../data/dragonMount';
import { CompanionDragonEntity } from '../engine';
import type { DragonShowcaseAction } from './dragonsAAA';
import { glbAssetManager, LoadedGlbAsset } from './glbAssetManager';
import { safeDamp, safeFinite } from './graphicsIntegrity';
import {
  ModelLodTier,
  resolveDragonManifestKey,
  resolveModelManifestUrls,
} from './modelManifest3d';
import type { CompanionDragonRig3D, DragonMountCosmeticAppearance } from './models3d';

type DragonGlbClipSlot =
  | 'idle'
  | 'walk'
  | 'fly'
  | 'glide'
  | 'takeoff'
  | 'land'
  | 'attack'
  | 'breath'
  | 'sanctuary';

export function getDragonGlbCandidateUrls(
  dragonId: DragonId | 'kael_guardian' | 'lunara_guardian',
  evolutionStage: DragonEvolutionStage = 'jovem',
  lodTier: ModelLodTier = 'lod0'
): string[] {
  const resolvedKey = resolveDragonManifestKey(dragonId, evolutionStage);
  return resolveModelManifestUrls(resolvedKey, lodTier, [
    `./models/dragons/${dragonId}_${evolutionStage}.glb`,
    `./models/dragons/${dragonId}.glb`,
  ]);
}

export function loadDragonGlbTemplate(
  dragonId: DragonId | 'kael_guardian' | 'lunara_guardian',
  evolutionStage: DragonEvolutionStage = 'jovem',
  sceneTracker?: Set<string>,
  maxAnisotropy = 4,
  lodTier: ModelLodTier = 'lod0'
): Promise<LoadedGlbAsset> {
  const resolvedKey = resolveDragonManifestKey(dragonId, evolutionStage);
  const fullKey = `dragon:${dragonId}:${evolutionStage}:${lodTier}`;
  return glbAssetManager.acquireGlb(
    resolvedKey,
    getDragonGlbCandidateUrls(dragonId, evolutionStage, lodTier),
    sceneTracker,
    maxAnisotropy,
    lodTier
  ).then((res) => ({ ...res, key: fullKey }));
}

function matchDragonGlbClips(animations: THREE.AnimationClip[]): {
  clips: Record<DragonGlbClipSlot, THREE.AnimationClip | null>;
  hasExact: Record<DragonGlbClipSlot, boolean>;
} {
  const valid = animations.filter((c) => c && c.tracks && c.tracks.length > 0);
  const find = (re: RegExp): THREE.AnimationClip | null => {
    for (const clip of valid) {
      if (re.test(clip.name.toLowerCase())) return clip;
    }
    return null;
  };
  const idle = find(/idle|stand|hover|breathe|rest|parado/);
  const walk = find(/walk|run|trot|stride|andar|correr/);
  const fly = find(/fly|flight|flap|soar|voo|voar/);
  const glide = find(/glide|plan|planar/);
  const takeoff = find(/takeoff|launch|decol/);
  const land = find(/land|pous/);
  const attack = find(/attack|bite|claw|strike|ataque/);
  const breath = find(/breath|roar|fire|skill|sopro|rugido/);
  const sanctuary = find(/sanctuary|rear|pose|perch|santuario/);
  const fallback = idle ?? fly ?? valid[0] ?? null;

  return {
    clips: {
      idle: fallback,
      walk: walk ?? fallback,
      fly: fly ?? fallback,
      glide: glide ?? fly ?? fallback,
      takeoff: takeoff ?? fly ?? fallback,
      land: land ?? fallback,
      attack: attack ?? breath ?? fallback,
      breath: breath ?? attack ?? fallback,
      sanctuary: sanctuary ?? idle ?? fallback,
    },
    hasExact: {
      idle: Boolean(idle || valid.length > 0),
      walk: Boolean(walk),
      fly: Boolean(fly),
      glide: Boolean(glide),
      takeoff: Boolean(takeoff),
      land: Boolean(land),
      attack: Boolean(attack),
      breath: Boolean(breath),
      sanctuary: Boolean(sanctuary),
    },
  };
}

function findDragonBone(
  root: THREE.Object3D,
  pattern: RegExp
): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (found) return;
    if (pattern.test(obj.name)) found = obj;
  });
  return found;
}

/**
 * Altura-alvo do dragão na gameplay (2026-12-26, dono: "o dragão adulto
 * precisa ser grande" / "na visão jogando estão do mesmo tamanho").
 * Herói tem ~1,85: filhote pequeno, jovem médio, adulto bem maior que o
 * herói, ancestral e lendário ainda maiores, sem tampar a tela.
 */
export const DRAGON_STAGE_TARGET_HEIGHT: Record<DragonEvolutionStage, number> = {
  filhote: 0.95,
  jovem: 1.45,
  adulto: 2.65,
  ancestral: 3.15,
  lendario: 3.65,
};

export type DragonGlbWingFlapState = 'idle' | 'walk' | 'fly' | 'glide' | 'sanctuary';

/**
 * Batida de asa aditiva sobre o clip do GLB (2026-12-26, dono: "O dragão
 * nao bate as asas"). Causa: o clip idle do GLB gira a asa só ~13° em 3,8s
 * (invisível de cima) e o flap procedural do PR #68 era removido junto com
 * o corpo procedural quando o GLB carregava. Aqui a batida é aplicada nos
 * ossos WingL1/R1/L2/R2 depois do mixer, em todo estado.
 */
export function dragonGlbWingFlap(
  dragonId: string,
  state: DragonGlbWingFlapState
): { amplitude: number; speed: number } {
  const base =
    state === 'fly'
      ? { amplitude: 0.3, speed: 5.2 }
      : state === 'walk'
        ? { amplitude: 0.5, speed: 3.6 }
        : state === 'glide'
          ? { amplitude: 0.2, speed: 2.4 }
          : state === 'sanctuary'
            ? { amplitude: 0.34, speed: 2.0 }
            : { amplitude: 0.42, speed: 2.3 };
  if (dragonId === 'aetherion') {
    return {
      amplitude: Math.min(0.68, base.amplitude * 1.35),
      speed: base.speed * 1.15,
    };
  }
  return base;
}

export function attachGlbDragonSupport(
  baseRig: CompanionDragonRig3D,
  dragonId: DragonId | 'kael_guardian' | 'lunara_guardian',
  evolutionStage: DragonEvolutionStage,
  castShadows: boolean,
  sceneTracker?: Set<string>,
  maxAnisotropy = 4,
  onGlbReady?: () => void
): CompanionDragonRig3D {
  const baseUpdate = baseRig.update.bind(baseRig);
  const baseDispose = baseRig.dispose.bind(baseRig);
  const baseTriggerBreath = baseRig.triggerFireBreath?.bind(baseRig);
  const baseTriggerInteract = baseRig.triggerInteract?.bind(baseRig);
  const baseSetShowcase = baseRig.setShowcaseAction?.bind(baseRig);
  const baseApplyCosmetics = baseRig.applyMountCosmetics?.bind(baseRig);

  let disposed = false;
  let baseRigDisposed = false;
  let glbActive = false;
  let showcaseAction: DragonShowcaseAction = 'idle';
  let breathTimer = 0;
  let interactTimer = 0;

  let glbAnchor: THREE.Group | null = null;
  let glbModel: THREE.Group | null = null;
  let glbSaddleSocket: THREE.Group | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let actions: Partial<Record<DragonGlbClipSlot, THREE.AnimationAction>> = {};
  let hasExactClip: Partial<Record<DragonGlbClipSlot, boolean>> = {};
  let currentSlot: DragonGlbClipSlot | null = null;
  let currentAction: THREE.AnimationAction | null = null;
  let wingL1: THREE.Object3D | null = null;
  let wingR1: THREE.Object3D | null = null;
  let wingL2: THREE.Object3D | null = null;
  let wingR2: THREE.Object3D | null = null;
  // Malhas da sela assadas no GLB (material "saddle"): só visíveis montado.
  let saddleMeshes: THREE.Mesh[] = [];
  let breathCone: THREE.Points | null = null;
  let groundShadow: THREE.Object3D | null = null;
  let groundShadowBaseScale = 1;
  let breathConeMat: THREE.PointsMaterial | null = null;
  const glbMats: THREE.Material[] = [];

  const transitionToSlot = (slot: DragonGlbClipSlot, timeScale = 1, fadeDur = 0.16) => {
    if (!mixer) return;
    const next = actions[slot] ?? actions.idle ?? null;
    if (!next) return;
    if (currentSlot === slot && currentAction === next) {
      next.setEffectiveTimeScale(timeScale);
      return;
    }
    next.enabled = true;
    next.reset();
    next.setEffectiveTimeScale(timeScale);
    next.setEffectiveWeight(1);
    next.setLoop(THREE.LoopRepeat, Infinity);
    if (currentAction && currentAction !== next) {
      currentAction.crossFadeTo(next, fadeDur, true);
    } else {
      next.fadeIn(fadeDur);
    }
    next.play();
    currentSlot = slot;
    currentAction = next;
  };

  void loadDragonGlbTemplate(dragonId, evolutionStage, sceneTracker, maxAnisotropy, 'lod0')
    .then((loaded) => {
      if (disposed || loaded.status !== 'loaded') return;
      try {
        const cloned = cloneSkinnedScene(loaded.scene) as THREE.Group;
        saddleMeshes = [];
        const matCache = new Map<THREE.Material, THREE.Material>();
        cloned.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = castShadows;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          const cloneOne = (m: THREE.Material): THREE.Material => {
            const cached = matCache.get(m);
            if (cached) return cached;
            const c = m.clone();
            if (
              c instanceof THREE.MeshStandardMaterial ||
              c instanceof THREE.MeshPhysicalMaterial
            ) {
              c.envMapIntensity = Math.max(c.envMapIntensity ?? 1, 0.95);
            }
            matCache.set(m, c);
            glbMats.push(c);
            return c;
          };
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map(cloneOne);
          } else if (mesh.material) {
            mesh.material = cloneOne(mesh.material);
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          if (mats.some((m) => m && /saddle/i.test(m.name))) {
            // Sela assada no GLB nasce escondida; o update mostra só montado.
            mesh.visible = false;
            saddleMeshes.push(mesh);
          }
        });
        matCache.clear();

        const matched = matchDragonGlbClips(loaded.animations);
        hasExactClip = matched.hasExact;
        const localMixer = new THREE.AnimationMixer(cloned);
        const actMap = new Map<THREE.AnimationClip, THREE.AnimationAction>();
        const mk = (clip: THREE.AnimationClip | null) => {
          if (!clip) return undefined;
          let act = actMap.get(clip);
          if (!act) {
            act = localMixer.clipAction(clip);
            actMap.set(clip, act);
          }
          return act;
        };
        actions = {
          idle: mk(matched.clips.idle),
          walk: mk(matched.clips.walk),
          fly: mk(matched.clips.fly),
          glide: mk(matched.clips.glide),
          takeoff: mk(matched.clips.takeoff),
          land: mk(matched.clips.land),
          attack: mk(matched.clips.attack),
          breath: mk(matched.clips.breath),
          sanctuary: mk(matched.clips.sanctuary),
        };
        if (actions.idle) {
          actions.idle.play();
          localMixer.update(0);
          currentSlot = 'idle';
          currentAction = actions.idle;
        }

        cloned.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(cloned);
        const rawSize = rawBox.isEmpty()
          ? new THREE.Vector3(2, DRAGON_STAGE_TARGET_HEIGHT[evolutionStage], 2)
          : rawBox.getSize(new THREE.Vector3());
        const targetH = DRAGON_STAGE_TARGET_HEIGHT[evolutionStage] ?? 1.5;
        const scale = THREE.MathUtils.clamp(
          targetH / Math.max(0.1, rawSize.y),
          0.001,
          250
        );
        cloned.scale.multiplyScalar(scale);
        cloned.updateMatrixWorld(true);

        const normBox = new THREE.Box3().setFromObject(cloned);
        if (!normBox.isEmpty()) {
          const c = normBox.getCenter(new THREE.Vector3());
          cloned.position.x -= c.x;
          cloned.position.z -= c.z;
          cloned.position.y -= normBox.min.y;
        }

        const anchor = new THREE.Group();
        anchor.add(cloned);

        const saddleSocket = new THREE.Group();
        // Âncora exata do modelo primeiro: o regex antigo casava "Spine"
        // antes de "dragonSaddleAnchor" e o assento ficava baixo, com o
        // herói dentro do dragão em vez de sobre a sela.
        const saddleAnchorNode = findDragonBone(cloned, /^dragonSaddleAnchor$/i);
        const spineBone =
          saddleAnchorNode ?? findDragonBone(cloned, /spine2|spine|back|torso/i);
        if (spineBone) {
          saddleSocket.position.set(0, saddleAnchorNode ? 0.02 : 0.4, 0.02);
          spineBone.add(saddleSocket);
        } else {
          saddleSocket.position.set(0, targetH * 0.62, 0.08);
          anchor.add(saddleSocket);
        }

        // Completely remove & dispose procedural dragon body so zero procedural pieces mix with the GLB
        for (let i = baseRig.root.children.length - 1; i >= 0; i--) {
          const child = baseRig.root.children[i];
          if (child.name === 'dragonGroundShadow') {
            // Sombra no chão sobrevive ao GLB (nome real do rig procedural).
            groundShadow = child;
            groundShadowBaseScale = child.scale.x || 1;
          } else {
            baseRig.root.remove(child);
          }
        }
        if (!baseRigDisposed) {
          baseRigDisposed = true;
          baseDispose();
        }
        baseRig.root.add(anchor);

        // Cone de sopro preso à boca do modelo GLB. Antes o fogo morava
        // no corpo procedural, que é removido quando o GLB carrega —
        // o dragão atacava sem soltar fogo nenhum pela boca.
        {
          const breathColors: Record<string, string> = {
            ignar: '#F97316',
            glacius: '#38BDF8',
            sylvara: '#4ADE80',
            noxar: '#A855F7',
            aetherion: '#FDE047',
            kael_guardian: '#F97316',
            lunara_guardian: '#A855F7',
          };
          const count = 90;
          const positions = new Float32Array(count * 3);
          for (let i = 0; i < count; i++) {
            const t = Math.random();
            const spread = 0.08 + t * 0.55;
            positions[i * 3] = (Math.random() - 0.5) * 2 * spread;
            positions[i * 3 + 1] = targetH * 0.78 - t * targetH * 0.34 + (Math.random() - 0.5) * spread;
            positions[i * 3 + 2] = 0.75 + t * 3.1;
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          breathConeMat = new THREE.PointsMaterial({
            color: new THREE.Color(breathColors[dragonId] ?? '#F97316'),
            size: 0.22,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          breathCone = new THREE.Points(geo, breathConeMat);
          breathCone.frustumCulled = false;
          breathCone.visible = false;
          anchor.add(breathCone);
        }

        wingL1 = findDragonBone(cloned, /^WingL1$/);
        wingR1 = findDragonBone(cloned, /^WingR1$/);
        wingL2 = findDragonBone(cloned, /^WingL2$/);
        wingR2 = findDragonBone(cloned, /^WingR2$/);
        glbAnchor = anchor;
        glbModel = cloned;
        glbSaddleSocket = saddleSocket;
        mixer = localMixer;
        glbActive = true;
        onGlbReady?.();
      } catch (err) {
        console.warn('[Darkoria GLB Dragon] Mantendo dragão procedural após erro:', dragonId, err);
        glbActive = false;
      }
    })
    .catch((err) => {
      console.warn('[Darkoria GLB Dragon] Falha ao carregar GLB, mantendo dragão procedural:', dragonId, err);
    });

  return {
    root: baseRig.root,
    get bodyPivot() {
      return glbAnchor ?? baseRig.bodyPivot;
    },
    get saddleAnchor() {
      return glbSaddleSocket ?? baseRig.saddleAnchor;
    },
    get lod() {
      return baseRigDisposed || glbActive ? undefined : baseRig.lod;
    },
    triggerFireBreath: (durationSec = 1.2) => {
      breathTimer = Math.max(breathTimer, durationSec);
      baseTriggerBreath?.(durationSec);
    },
    triggerInteract: () => {
      interactTimer = 1.4;
      baseTriggerInteract?.();
    },
    setShowcaseAction: (action: DragonShowcaseAction) => {
      showcaseAction = action;
      baseSetShowcase?.(action);
    },
    setAlwaysVisible: (enabled: boolean) => {
      if (!baseRigDisposed) {
        baseRig.setAlwaysVisible?.(enabled);
      }
      if (glbAnchor && enabled) {
        glbAnchor.visible = true;
      }
    },
    applyMountCosmetics: (appearance: DragonMountCosmeticAppearance | null) => {
      baseApplyCosmetics?.(appearance);
    },
    update: (companion: CompanionDragonEntity, elapsedSec: number, dt: number) => {
      if (disposed) return;
      if (!glbActive || !glbAnchor || !mixer) {
        baseUpdate(companion, elapsedSec, dt);
        return;
      }
      glbAnchor.visible = true;
      const safeDt = Math.min(0.05, Math.max(0.001, safeFinite(dt, 0.016)));
      if (breathTimer > 0) breathTimer = Math.max(0, breathTimer - safeDt);
      if (breathCone && breathConeMat) {
        const breathing =
          breathTimer > 0 ||
          safeFinite(companion.skillAnimTimer, 0) > 0 ||
          safeFinite(companion.attackAnimTimer, 0) > 0;
        breathCone.visible = breathing;
        if (breathing) {
          breathConeMat.opacity = 0.55 + Math.sin(safeFinite(elapsedSec, 0) * 34) * 0.25;
          breathConeMat.size = 0.2 + Math.sin(safeFinite(elapsedSec, 0) * 27) * 0.05;
        }
      }
      if (interactTimer > 0) interactTimer = Math.max(0, interactTimer - safeDt);

      const safeFacing = safeFinite(companion.facingAngle, Math.PI / 2);
      const speed = Math.hypot(safeFinite(companion.vx, 0), safeFinite(companion.vy, 0));
      const phase = companion.mountPhase ?? 'dismounted';
      const saddleVisible = isDragonSaddleVisible(phase);
      for (let i = 0; i < saddleMeshes.length; i++) {
        saddleMeshes[i].visible = saddleVisible;
      }

      baseRig.root.rotation.y = Math.PI / 2 - safeFacing;

      let slot: DragonGlbClipSlot = 'idle';
      if (showcaseAction === 'sanctuary') slot = 'sanctuary';
      else if (breathTimer > 0 || safeFinite(companion.skillAnimTimer, 0) > 0 || showcaseAction === 'breath') slot = 'breath';
      else if (safeFinite(companion.attackAnimTimer, 0) > 0 || showcaseAction === 'attack') slot = 'attack';
      else if (phase === 'taking_off' || showcaseAction === 'takeoff') slot = 'takeoff';
      else if (phase === 'landing' || showcaseAction === 'land') slot = 'land';
      else if (phase === 'gliding') slot = 'glide';
      else if (
        phase === 'flying' ||
        showcaseAction === 'fly' ||
        // Voo autônomo desmontado usa clip/batida de voo, não idle deslizando.
        ((phase === 'dismounted' || phase === 'mounting') &&
          safeFinite(companion.autonomousAltitude ?? 0, 0) > 4)
      )
        slot = 'fly';
      else if ((phase === 'mounted_ground' && speed > 18) || showcaseAction === 'walk') slot = 'walk';

      transitionToSlot(slot, companion.mountBoost ? 1.28 : 1.0, 0.16);
      mixer.update(safeDt);

      // Batida de asa visível em todo estado (parado lento, andando médio,
      // voando/montado forte), aditiva sobre o clip — nunca acumula porque
      // o mixer reescreve a rotação dos ossos a cada frame.
      if (wingL1 && wingR1) {
        const flapState: DragonGlbWingFlapState =
          slot === 'fly' || slot === 'takeoff' || slot === 'land'
            ? 'fly'
            : slot === 'glide'
              ? 'glide'
              : slot === 'walk' || speed > 18
                ? 'walk'
                : slot === 'sanctuary'
                  ? 'sanctuary'
                  : 'idle';
        const flap = dragonGlbWingFlap(dragonId, flapState);
        const t = safeFinite(elapsedSec, 0) * flap.speed;
        const main = Math.sin(t) * flap.amplitude;
        const outer = Math.sin(t - 0.65) * flap.amplitude * 0.55;
        wingL1.rotateZ(main);
        wingR1.rotateZ(-main);
        wingL2?.rotateZ(outer);
        wingR2?.rotateZ(-outer);
      }

      // Lobby 'sanctuary' pose (reference): wings spread wide and swept back so the
      // tips frame the hero inside the hall instead of cropping off-screen, tips
      // raised. The sanctuary/idle clips animate WingL1/WingR1 every frame, so this
      // additive delta is applied on top of the clip pose and never accumulates.
      if (showcaseAction === 'sanctuary' && currentAction && wingL1 && wingR1) {
        const sweep = 0.5; // rad, tips swept back
        const raise = 0.1; // rad, tips raised
        wingL1.rotateY(sweep);
        wingL1.rotateZ(raise);
        wingR1.rotateY(-sweep);
        wingR1.rotateZ(-raise);
      }

      const autonomousFlying =
        (phase === 'dismounted' || phase === 'mounting') &&
        safeFinite(companion.autonomousAltitude ?? 0, 0) > 4;
      const isAirborne = phase === 'flying' || phase === 'gliding' || autonomousFlying;
      const hasLobbyMotionClip = Boolean(hasExactClip.sanctuary || hasExactClip.idle);
      const hoverY = isAirborne
        ? 0.25 + Math.sin(safeFinite(elapsedSec, 0) * 2.8) * 0.08
        : showcaseAction === 'sanctuary' && !hasLobbyMotionClip
          ? Math.sin(safeFinite(elapsedSec, 0) * 2.1) * 0.025
          : 0;
      const bank = autonomousFlying
        ? safeFinite(companion.autonomousBankAngle ?? 0, 0)
        : safeFinite(companion.mountBankAngle ?? 0, 0);
      const pitch = safeFinite(companion.mountPitchAngle ?? 0, 0);
      glbAnchor.position.y = safeDamp(glbAnchor.position.y, hoverY, 10, safeDt, hoverY);
      glbAnchor.rotation.z = safeDamp(glbAnchor.rotation.z, bank, 10, safeDt, bank);
      glbAnchor.rotation.x = safeDamp(glbAnchor.rotation.x, pitch, 10, safeDt, pitch);
      if (groundShadow) {
        // Ancora a sombra no solo conforme altitude (montado ou autônomo).
        const effAlt = Math.max(
          safeFinite(companion.mountAltitude ?? 0, 0),
          autonomousFlying || phase === 'mounting'
            ? safeFinite(companion.autonomousAltitude ?? 0, 0)
            : 0
        );
        groundShadow.position.y = 0.025 - effAlt * 0.045;
        groundShadow.scale.setScalar(
          groundShadowBaseScale * (1 - Math.min(1, effAlt / 220) * 0.42)
        );
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      if (mixer) {
        mixer.stopAllAction();
        if (glbModel) mixer.uncacheRoot(glbModel);
        mixer = null;
      }
      if (glbAnchor && glbAnchor.parent) glbAnchor.parent.remove(glbAnchor);
      for (let i = 0; i < glbMats.length; i++) glbMats[i].dispose();
      glbMats.length = 0;
      glbAnchor = null;
      glbModel = null;
      wingL1 = null;
      wingR1 = null;
      wingL2 = null;
      wingR2 = null;
      if (breathCone) {
        breathCone.geometry.dispose();
        breathCone = null;
      }
      if (breathConeMat) {
        breathConeMat.dispose();
        breathConeMat = null;
      }
      glbSaddleSocket = null;
      actions = {};
      if (!baseRigDisposed) {
        baseRigDisposed = true;
        baseDispose();
      }
    },
  };
}
