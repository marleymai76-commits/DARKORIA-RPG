import * as THREE from 'three';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BossId, MonsterTypeId } from '../../types/game';
import { EnemyEntity } from '../engine';
import { glbAssetManager } from './glbAssetManager';
import { GlbAnimSlot, matchGlbClips } from './glbHeroLoader';
import { safeDamp, safeFinite } from './graphicsIntegrity';
import { toWorldSize } from './materials';
import { ModelLodTier, resolveModelManifestUrls } from './modelManifest3d';
import type { EnemyRig3D } from './models3d';

interface FlashableEnemyGlbMat {
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
}

const _flashWhite = new THREE.Color(0xffffff);
const _flashCrimson = new THREE.Color(0xef4444);
const _dissolveTarget = new THREE.Color();

export function getEnemyGlbCandidateUrls(
  enemy: Pick<EnemyEntity, 'kind' | 'bossId' | 'monsterType'>,
  lodTier: ModelLodTier = 'lod0'
): string[] {
  if (enemy.kind === 'boss') {
    const bossId: BossId = enemy.bossId ?? 'drakor';
    const key = `boss:${bossId}`;
    return resolveModelManifestUrls(key, lodTier, [`./models/bosses/${bossId}.glb`]);
  }
  const monsterType: MonsterTypeId = enemy.monsterType ?? 'goblin';
  const key = `monster:${monsterType}`;
  return resolveModelManifestUrls(key, lodTier, [`./models/monsters/${monsterType}.glb`]);
}

export function resolveEnemyGlbDescriptor(
  enemy: Pick<EnemyEntity, 'kind' | 'bossId' | 'monsterType'>
): {
  key: string;
  url: string[];
} {
  const key =
    enemy.kind === 'boss'
      ? `boss:${enemy.bossId ?? 'drakor'}`
      : `monster:${enemy.monsterType ?? 'goblin'}`;
  return {
    key,
    url: getEnemyGlbCandidateUrls(enemy, 'lod0'),
  };
}

export function attachGlbEnemySupport(
  baseRig: EnemyRig3D,
  enemy: EnemyEntity,
  castShadows: boolean,
  sceneTracker?: Set<string>,
  maxAnisotropy = 4
): EnemyRig3D {
  const { key, url } = resolveEnemyGlbDescriptor(enemy);
  const isBoss = enemy.kind === 'boss';
  const radiusM = toWorldSize(enemy.radius);

  const baseUpdate = baseRig.update.bind(baseRig);
  const baseSetDeathState = baseRig.setDeathState.bind(baseRig);
  const baseDispose = baseRig.dispose?.bind(baseRig);

  let disposed = false;
  let glbActive = false;

  let glbAnchor: THREE.Group | null = null;
  let glbModel: THREE.Group | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let actions: Partial<Record<GlbAnimSlot, THREE.AnimationAction>> = {};
  let hasExactClip: Record<GlbAnimSlot, boolean> = {
    idle: false,
    run: false,
    walk: false,
    attack: false,
    skill: false,
    defend: false,
    hit: false,
    victory: false,
    death: false,
  };
  let currentSlot: GlbAnimSlot | null = null;
  let currentAction: THREE.AnimationAction | null = null;

  const glbOwnedMats: THREE.Material[] = [];
  const glbFlashTargets: FlashableEnemyGlbMat[] = [];

  // Deterministic subtle organic scale jitter on regular mobs (bosses stay exact for hitbox clarity)
  const seed = ((enemy.id * 2654435761) ^ 0x9e3779b9) >>> 0;
  const instanceScaleJitter = isBoss ? 1.0 : 0.92 + ((seed % 100) / 100) * 0.16;
  const deathFallDir = enemy.id % 2 === 0 ? 1 : -1;

  let prevEx = enemy.x;
  let prevEy = enemy.y;
  let hasPrevPos = false;
  let smoothSpeedRatio = 0;
  let prevActionTimer = enemy.actionTimer;
  let attackSwingTimer = 0;
  let prevEnemyHp = enemy.hp;
  let prevHitFlash = enemy.hitFlashTimer;
  let flashTimer80ms = 0;
  let hitAnimTimer = 0;
  let recoilZ = 0;
  let recoilPitch = 0;
  let prevDeathProgress = 0;

  const transitionToSlot = (
    targetSlot: GlbAnimSlot,
    timeScale = 1,
    fadeDuration = 0.14,
    isOneShot = false
  ) => {
    if (!mixer) return;
    const nextAction = actions[targetSlot] ?? actions.idle ?? null;
    if (!nextAction) return;

    if (currentSlot === targetSlot && currentAction === nextAction) {
      nextAction.setEffectiveTimeScale(timeScale);
      return;
    }

    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1);

    if (isOneShot) {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = true;
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.clampWhenFinished = false;
    }

    if (currentAction && currentAction !== nextAction) {
      currentAction.crossFadeTo(nextAction, fadeDuration, true);
    } else {
      nextAction.fadeIn(fadeDuration);
    }
    nextAction.play();
    currentSlot = targetSlot;
    currentAction = nextAction;
  };

  void glbAssetManager
    .acquireGlb(key, url, sceneTracker, maxAnisotropy)
    .then((loaded) => {
      if (disposed || loaded.status !== 'loaded') return;
      try {
        const cloned = cloneSkinnedScene(loaded.scene) as THREE.Group;
      const matCloneCache = new Map<THREE.Material, THREE.Material>();

      const cloneMat = (orig: THREE.Material): THREE.Material => {
        const cached = matCloneCache.get(orig);
        if (cached) return cached;
        const clonedMat = orig.clone();
        matCloneCache.set(orig, clonedMat);
        glbOwnedMats.push(clonedMat);

        if (
          clonedMat instanceof THREE.MeshStandardMaterial ||
          clonedMat instanceof THREE.MeshPhysicalMaterial
        ) {
          clonedMat.envMapIntensity = Math.max(clonedMat.envMapIntensity ?? 1, 0.85);
          glbFlashTargets.push({
            mat: clonedMat,
            baseEmissive: clonedMat.emissive.clone(),
            baseIntensity: clonedMat.emissiveIntensity ?? 0,
          });
        }
        return clonedMat;
      };

      cloned.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = castShadows;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(cloneMat);
        } else if (mesh.material) {
          mesh.material = cloneMat(mesh.material);
        }
      });
      matCloneCache.clear();

      const matched = matchGlbClips(loaded.animations);
      hasExactClip = matched.hasExact;

      const localMixer = new THREE.AnimationMixer(cloned);
      const createdActions = new Map<THREE.AnimationClip, THREE.AnimationAction>();
      const getOrMakeAction = (
        clip: THREE.AnimationClip | null
      ): THREE.AnimationAction | undefined => {
        if (!clip) return undefined;
        let act = createdActions.get(clip);
        if (!act) {
          act = localMixer.clipAction(clip);
          createdActions.set(clip, act);
        }
        return act;
      };

      actions = {
        idle: getOrMakeAction(matched.clips.idle),
        run: getOrMakeAction(matched.clips.run),
        walk: getOrMakeAction(matched.clips.walk),
        attack: getOrMakeAction(matched.clips.attack),
        skill: getOrMakeAction(matched.clips.skill),
        defend: getOrMakeAction(matched.clips.defend),
        hit: getOrMakeAction(matched.clips.hit),
        victory: getOrMakeAction(matched.clips.victory),
        death: getOrMakeAction(matched.clips.death),
      };

      if (actions.idle) {
        actions.idle.play();
        localMixer.update(0);
        currentSlot = 'idle';
        currentAction = actions.idle;
      }

      // Normalize bounding box to match arena collider radius & boss presence
      cloned.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(cloned);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const safeHeight =
        rawSize.y > 0.05 ? rawSize.y : Math.max(rawSize.x, rawSize.z, 1);

      const targetHeight = isBoss
        ? Math.max(2.6, radiusM * 2.15)
        : Math.max(1.28, radiusM * 2.35);
      const maxFootprint = Math.max(1.1, radiusM * 2.65);

      let normScale = targetHeight / safeHeight;
      const maxHorizontal = Math.max(rawSize.x, rawSize.z);
      if (maxHorizontal * normScale > maxFootprint) {
        normScale = Math.min(
          normScale,
          maxFootprint / Math.max(0.05, maxHorizontal)
        );
      }
      normScale = THREE.MathUtils.clamp(
        normScale * instanceScaleJitter,
        0.001,
        500
      );

      cloned.scale.multiplyScalar(normScale);
      cloned.updateMatrixWorld(true);

      const normBox = new THREE.Box3().setFromObject(cloned);
      const normCenter = normBox.getCenter(new THREE.Vector3());
      cloned.position.x -= normCenter.x;
      cloned.position.z -= normCenter.z;
      cloned.position.y -= normBox.min.y;

      const anchor = new THREE.Group();
      anchor.add(cloned);

      glbAnchor = anchor;
      glbModel = cloned;
      mixer = localMixer;
      glbActive = true;

      baseRig.bodyPivot.visible = false;
      baseRig.root.add(anchor);
      } catch (err) {
        console.warn('[Darkoria GLB Enemy] Mantendo rig procedural após erro:', key, err);
        glbActive = false;
        baseRig.bodyPivot.visible = true;
      }
    })
    .catch((err) => {
      console.warn('[Darkoria GLB Enemy] Falha ao carregar GLB, mantendo rig procedural:', key, err);
    });

  return {
    root: baseRig.root,
    bodyPivot: baseRig.bodyPivot,
    torsoGroup: baseRig.torsoGroup,
    headGroup: baseRig.headGroup,
    leftArm: baseRig.leftArm,
    rightArm: baseRig.rightArm,
    leftLimb: baseRig.leftLimb,
    rightLimb: baseRig.rightLimb,
    hindLeftLimb: baseRig.hindLeftLimb,
    hindRightLimb: baseRig.hindRightLimb,
    leftWing: baseRig.leftWing,
    rightWing: baseRig.rightWing,
    leftWingTip: baseRig.leftWingTip,
    rightWingTip: baseRig.rightWingTip,
    tailGroup: baseRig.tailGroup,
    orbitGroup: baseRig.orbitGroup,
    secondaryOrbit: baseRig.secondaryOrbit,
    accentHex: baseRig.accentHex,
    coreMaterials: baseRig.coreMaterials,
    ownedMaterials: baseRig.ownedMaterials,
    baseEmissives: baseRig.baseEmissives,
    baseEmissiveIntensities: baseRig.baseEmissiveIntensities,
    lod: baseRig.lod,
    update: (e: EnemyEntity, elapsedSec: number, dt: number) => {
      if (disposed || !Number.isFinite(dt) || dt <= 0) return;

      if (!glbActive || !glbAnchor || !mixer) {
        baseUpdate(e, elapsedSec, dt);
        return;
      }

      baseRig.bodyPivot.visible = false;
      const safeDt = Math.max(0.001, Math.min(0.1, dt));
      const safeFacing = safeFinite(e.facingAngle, 0);
      const safeEx = safeFinite(e.x, prevEx);
      const safeEy = safeFinite(e.y, prevEy);
      const safeSpeed = safeFinite(e.speed, 80);
      baseRig.root.rotation.y = Math.PI / 2 - safeFacing;

      let instSpeed = safeSpeed;
      if (hasPrevPos) {
        instSpeed = Math.hypot(safeEx - prevEx, safeEy - prevEy) / safeDt;
      }
      prevEx = safeEx;
      prevEy = safeEy;
      hasPrevPos = true;

      const refSpd = Math.max(45, safeSpeed);
      const rawRatio =
        instSpeed > 6 ? THREE.MathUtils.clamp(instSpeed / refSpd, 0.12, 1.65) : 0;
      smoothSpeedRatio = safeDamp(smoothSpeedRatio, rawRatio, 10, safeDt, 0);

      const isCharging = safeFinite(e.chargeTimer, 0) > 0;
      const safeActionTimer = safeFinite(e.actionTimer, 0);
      if (safeActionTimer > prevActionTimer + 0.5) {
        attackSwingTimer = 0.36;
      }
      prevActionTimer = safeActionTimer;
      if (attackSwingTimer > 0) {
        attackSwingTimer = Math.max(0, attackSwingTimer - safeDt);
      }

      const safeHp = safeFinite(e.hp, prevEnemyHp);
      const safeHitFlash = safeFinite(e.hitFlashTimer, 0);
      const enemyHitNow =
        safeHp < prevEnemyHp || safeHitFlash > prevHitFlash + 0.002;
      if (enemyHitNow) {
        flashTimer80ms = 0.08;
        hitAnimTimer = 0.2;
        recoilZ = isBoss ? -0.18 : -0.32;
        recoilPitch = isBoss ? -0.1 : -0.22;
      }
      prevEnemyHp = safeHp;
      prevHitFlash = safeHitFlash;

      if (flashTimer80ms > 0) flashTimer80ms = Math.max(0, flashTimer80ms - safeDt);
      if (hitAnimTimer > 0) hitAnimTimer = Math.max(0, hitAnimTimer - safeDt);
      recoilZ = safeDamp(recoilZ, 0, 14, safeDt, 0);
      recoilPitch = safeDamp(recoilPitch, 0, 14, safeDt, 0);

      // Clip selection
      let targetSlot: GlbAnimSlot = 'idle';
      let targetTimeScale = 1.0;
      let fadeDur = 0.15;

      if (hitAnimTimer > 0 && hasExactClip.hit) {
        targetSlot = 'hit';
        fadeDur = 0.07;
      } else if (attackSwingTimer > 0) {
        targetSlot = isBoss && hasExactClip.skill && e.bossAttackIndex % 2 === 1 ? 'skill' : 'attack';
        targetTimeScale = isBoss ? 1.15 : 1.05;
        fadeDur = 0.09;
      } else if (isCharging) {
        targetSlot = hasExactClip.run ? 'run' : 'attack';
        targetTimeScale = 1.35;
        fadeDur = 0.1;
      } else if (smoothSpeedRatio > 0.1) {
        targetSlot =
          smoothSpeedRatio < 0.55 && hasExactClip.walk ? 'walk' : 'run';
        targetTimeScale = THREE.MathUtils.clamp(smoothSpeedRatio, 0.72, 1.45);
        fadeDur = 0.14;
      }

      transitionToSlot(targetSlot, targetTimeScale, fadeDur, false);
      mixer.update(safeDt);

      // Boss Entrance Descent & 3-Phase Scale Escalation
      let entranceLift = 0;
      let entranceScale = 1;
      if (e.bossEntranceTimer && e.bossEntranceTimer > 0) {
        const t = Math.min(1, e.bossEntranceTimer / 1.6);
        entranceLift = t * 3.6;
        entranceScale = 0.72 + (1 - t) * 0.34;
      }
      const phaseScale = isBoss
        ? e.bossPhase === 3
          ? 1.14
          : e.bossPhase === 2
            ? 1.07
            : 1.0
        : 1.0;

      const hitActive = flashTimer80ms > 0;
      const hitXZ = hitActive ? 1.1 : 1.0;
      const hitY = hitActive ? 0.9 : 1.0;
      const uniformScale = phaseScale * entranceScale;
      glbAnchor.scale.set(
        uniformScale * hitXZ,
        uniformScale * hitY,
        uniformScale * hitXZ
      );

      let fallbackHoverY = 0;
      if (
        (e.monsterType === 'elemental' ||
          e.monsterType === 'shadow_creature' ||
          e.bossId === 'malgrath' ||
          e.bossId === 'umbrax') &&
        !hasExactClip.idle
      ) {
        fallbackHoverY = 0.18 + Math.sin(elapsedSec * 4.2 + e.id) * 0.1;
      }

      glbAnchor.position.set(0, entranceLift + fallbackHoverY, recoilZ);
      glbAnchor.rotation.set(
        recoilPitch + (isCharging && !hasExactClip.run ? 0.18 : 0),
        0,
        0
      );

      // 80ms Emissive White->Red Hit Flash + Boss Phase Glow
      const flashFactor = hitActive ? Math.min(1, flashTimer80ms / 0.08) : 0;
      const phaseBoost =
        e.bossEntranceTimer && e.bossEntranceTimer > 0
          ? 1.5
          : e.bossPhase === 3
            ? 1.4
            : e.bossPhase === 2
              ? 1.18
              : 1.0;
      for (let i = 0; i < glbFlashTargets.length; i++) {
        const item = glbFlashTargets[i];
        if (hitActive) {
          item.mat.emissive
            .copy(item.baseEmissive)
            .lerp(_flashCrimson, 0.6)
            .lerp(_flashWhite, flashFactor > 0.5 ? 0.65 : 0.15);
          item.mat.emissiveIntensity = Math.max(
            item.baseIntensity,
            flashFactor > 0.5 ? 2.0 : 1.55
          );
        } else {
          item.mat.emissive.copy(item.baseEmissive);
          item.mat.emissiveIntensity = item.baseIntensity * phaseBoost;
        }
      }
    },
    setDeathState: (progress: number) => {
      if (disposed) return;
      if (!glbActive || !glbAnchor || !mixer) {
        baseSetDeathState(progress);
        return;
      }

      const p = Math.max(0, Math.min(1, progress));
      const estDur = isBoss ? 0.92 : 0.56;
      const deltaP = Math.max(0.016, p - prevDeathProgress);
      prevDeathProgress = p;

      const dissolveT = Math.max(0, (p - 0.48) / 0.52);
      const shrink = Math.max(0.01, 1 - Math.pow(dissolveT, 1.35));

      if (hasExactClip.death) {
        transitionToSlot('death', 1, 0.08, true);
        mixer.update(deltaP * estDur);
        glbAnchor.position.set(0, 0, 0);
        glbAnchor.rotation.set(0, 0, 0);
      } else {
        const fallT = Math.min(1, p / 0.48);
        const fallEase = 1 - Math.pow(1 - fallT, 3);
        const impactBounce =
          p > 0.48
            ? Math.sin(Math.min(1, (p - 0.48) / 0.22) * Math.PI) * 0.09
            : 0;
        glbAnchor.rotation.set(
          -fallEase * (Math.PI * 0.48),
          0,
          fallEase * 0.32 * deathFallDir
        );
        glbAnchor.position.set(
          0,
          Math.sin(fallT * Math.PI) * 0.22 - fallEase * 0.36 + impactBounce,
          -fallEase * 0.38
        );
        mixer.update(deltaP * estDur * 0.15);
      }

      glbAnchor.scale.setScalar(shrink);

      _dissolveTarget.setHex(
        p < 0.18 ? 0xffffff : p < 0.4 ? 0xef4444 : baseRig.accentHex
      );
      const glowInt = (1 - p * 0.7) * 2.0;
      for (let i = 0; i < glbFlashTargets.length; i++) {
        const item = glbFlashTargets[i];
        item.mat.emissive.copy(_dissolveTarget);
        item.mat.emissiveIntensity = glowInt;
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      if (mixer) {
        mixer.stopAllAction();
        if (glbModel) {
          mixer.uncacheRoot(glbModel);
        }
        mixer = null;
      }
      if (glbAnchor && glbAnchor.parent) {
        glbAnchor.parent.remove(glbAnchor);
      }
      for (let i = 0; i < glbOwnedMats.length; i++) {
        glbOwnedMats[i].dispose();
      }
      glbOwnedMats.length = 0;
      glbFlashTargets.length = 0;
      glbAnchor = null;
      glbModel = null;
      actions = {};
      currentAction = null;
      currentSlot = null;
      baseDispose?.();
    },
  };
}
