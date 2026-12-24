import * as THREE from 'three';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { DragonEvolutionStage, DragonId } from '../../types/game';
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

const STAGE_TARGET_HEIGHT: Record<DragonEvolutionStage, number> = {
  filhote: 0.95,
  jovem: 1.35,
  adulto: 1.75,
  ancestral: 2.05,
  lendario: 2.3,
};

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
  let neck1: THREE.Object3D | null = null;
  let dragonHead: THREE.Object3D | null = null;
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
          ? new THREE.Vector3(2, STAGE_TARGET_HEIGHT[evolutionStage], 2)
          : rawBox.getSize(new THREE.Vector3());
        const targetH = STAGE_TARGET_HEIGHT[evolutionStage] ?? 1.5;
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
        const spineBone = findDragonBone(cloned, /saddle|mount|spine2|spine|back|torso/i);
        if (spineBone) {
          saddleSocket.position.set(0, 0.14, 0.02);
          spineBone.add(saddleSocket);
        } else {
          saddleSocket.position.set(0, targetH * 0.62, 0.08);
          anchor.add(saddleSocket);
        }

        // Completely remove & dispose procedural dragon body so zero procedural pieces mix with the GLB
        for (let i = baseRig.root.children.length - 1; i >= 0; i--) {
          const child = baseRig.root.children[i];
          if (child.name !== 'dragonContactShadow') {
            baseRig.root.remove(child);
          }
        }
        if (!baseRigDisposed) {
          baseRigDisposed = true;
          baseDispose();
        }
        baseRig.root.add(anchor);

        wingL1 = findDragonBone(cloned, /^WingL1$/);
        wingR1 = findDragonBone(cloned, /^WingR1$/);
        neck1 = findDragonBone(cloned, /^Neck1$/);
        dragonHead = findDragonBone(cloned, /^Head$/);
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
      if (interactTimer > 0) interactTimer = Math.max(0, interactTimer - safeDt);

      const safeFacing = safeFinite(companion.facingAngle, Math.PI / 2);
      const speed = Math.hypot(safeFinite(companion.vx, 0), safeFinite(companion.vy, 0));
      const phase = companion.mountPhase ?? 'dismounted';

      baseRig.root.rotation.y = Math.PI / 2 - safeFacing;

      let slot: DragonGlbClipSlot = 'idle';
      if (showcaseAction === 'sanctuary') slot = 'sanctuary';
      else if (breathTimer > 0 || safeFinite(companion.skillAnimTimer, 0) > 0 || showcaseAction === 'breath') slot = 'breath';
      else if (safeFinite(companion.attackAnimTimer, 0) > 0 || showcaseAction === 'attack') slot = 'attack';
      else if (phase === 'taking_off' || showcaseAction === 'takeoff') slot = 'takeoff';
      else if (phase === 'landing' || showcaseAction === 'land') slot = 'land';
      else if (phase === 'gliding') slot = 'glide';
      else if (phase === 'flying' || showcaseAction === 'fly') slot = 'fly';
      else if ((phase === 'mounted_ground' && speed > 18) || showcaseAction === 'walk') slot = 'walk';

      transitionToSlot(slot, companion.mountBoost ? 1.28 : 1.0, 0.16);
      mixer.update(safeDt);

      // Lobby 'sanctuary' pose (Kael reference, user 2026-12-24): dragon lying
      // awake behind-left of the hero — wings FOLDED back/down along the body,
      // neck raised and head alert facing forward. Clips animate these bones
      // every frame, so deltas are additive on the clip pose, never accumulate.
      if (showcaseAction === 'sanctuary' && currentAction && wingL1 && wingR1) {
        const fold = 1.18; // rad, wings swept fully back against the body
        const droop = -0.52; // rad, wing tips lowered (folded, not spread)
        wingL1.rotateY(fold);
        wingL1.rotateZ(droop);
        wingR1.rotateY(-fold);
        wingR1.rotateZ(-droop);
        if (neck1) neck1.rotateX(-0.38); // neck raised
        if (dragonHead) dragonHead.rotateX(0.30); // head level, alert, forward
      }

      const isAirborne = phase === 'flying' || phase === 'gliding';
      const hasLobbyMotionClip = Boolean(hasExactClip.sanctuary || hasExactClip.idle);
      const hoverY = isAirborne
        ? 0.25 + Math.sin(safeFinite(elapsedSec, 0) * 2.8) * 0.08
        : showcaseAction === 'sanctuary' && !hasLobbyMotionClip
          ? Math.sin(safeFinite(elapsedSec, 0) * 2.1) * 0.025
          : 0;
      const bank = safeFinite(companion.mountBankAngle ?? 0, 0);
      const pitch = safeFinite(companion.mountPitchAngle ?? 0, 0);
      glbAnchor.position.y = safeDamp(glbAnchor.position.y, hoverY, 10, safeDt, hoverY);
      glbAnchor.rotation.z = safeDamp(glbAnchor.rotation.z, bank, 10, safeDt, bank);
      glbAnchor.rotation.x = safeDamp(glbAnchor.rotation.x, pitch, 10, safeDt, pitch);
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
      neck1 = null;
      dragonHead = null;
      glbSaddleSocket = null;
      actions = {};
      if (!baseRigDisposed) {
        baseRigDisposed = true;
        baseDispose();
      }
    },
  };
}
