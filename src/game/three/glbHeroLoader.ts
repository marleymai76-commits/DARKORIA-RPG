import * as THREE from 'three';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { HeroId } from '../../types/game';
import { PlayerEntity } from '../engine';
import {
  clearHeroGlbCache,
  glbAssetManager,
  LoadedGlbAsset,
} from './glbAssetManager';
import { safeDamp, safeFinite } from './graphicsIntegrity';
import type { HeroShowcaseAction } from './kaelAAA';
import { resolveModelManifestUrls } from './modelManifest3d';
import type { HeroRig3D, MountPoseState } from './models3d';

export { clearHeroGlbCache };

export type GlbAnimSlot =
  | 'idle'
  | 'run'
  | 'walk'
  | 'attack'
  | 'skill'
  | 'defend'
  | 'hit'
  | 'victory'
  | 'death';

interface FlashableGlbMaterial {
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
}

export function getHeroGlbCandidateUrls(heroId: HeroId): string[] {
  const legacyFallbacks =
    heroId === 'kael'
      ? [
          './models/heroes/kael.glb',
          './hero_kael_1795260114237.glb',
          './models/hero_kael_1795260114237.glb',
          './models/kael.glb',
          './kael.glb',
        ]
      : [`./models/heroes/${heroId}.glb`, `./models/${heroId}.glb`, `./${heroId}.glb`];
  return resolveModelManifestUrls(`hero:${heroId}`, 'lod0', legacyFallbacks);
}

export function loadHeroGlbTemplate(
  heroId: HeroId,
  sceneTracker?: Set<string>,
  maxAnisotropy = 4
): Promise<LoadedGlbAsset> {
  return glbAssetManager.acquireGlb(
    `hero:${heroId}`,
    getHeroGlbCandidateUrls(heroId),
    sceneTracker,
    maxAnisotropy
  );
}

function normalizeClipName(raw: string): string {
  const pipeIdx = raw.lastIndexOf('|');
  const tail = pipeIdx >= 0 ? raw.slice(pipeIdx + 1) : raw;
  return tail
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_.\-/]+/g, ' ')
    .trim();
}

export interface MatchedGlbClips {
  clips: Record<GlbAnimSlot, THREE.AnimationClip | null>;
  hasExact: Record<GlbAnimSlot, boolean>;
}

export function matchGlbClips(animations: THREE.AnimationClip[]): MatchedGlbClips {
  const valid = animations.filter((c) => c && c.tracks && c.tracks.length > 0);

  const findClip = (
    pattern: RegExp,
    excludePattern?: RegExp
  ): THREE.AnimationClip | null => {
    for (const clip of valid) {
      const n = normalizeClipName(clip.name);
      if (excludePattern && excludePattern.test(n)) continue;
      if (pattern.test(n)) return clip;
    }
    for (const clip of valid) {
      const n = clip.name.toLowerCase();
      if (excludePattern && excludePattern.test(n)) continue;
      if (pattern.test(n)) return clip;
    }
    return null;
  };

  const attackExclude = /\b(hit|dano|damage|hurt|pain|get.?hit|take.?damage)\b/i;
  const hitExclude = /\b(attack|ataque|slash|combo|strike|swing|bite|claw)\b/i;

  const exactIdle = findClip(/\b(idle|stand|breath|breathe|breathing|wait|rest|parado|espera|hover|float)\b/i);
  const exactRun = findClip(/\b(run|running|sprint|jog|correr|corrida|mover|move|dash|fly|flight|charge)\b/i);
  const exactWalk = findClip(/\b(walk|walking|andar|caminhar|locomotion|crawl|slither)\b/i);
  const exactAttack = findClip(
    /\b(attack|ataque|atacar|slash|strike|swing|shoot|bow|cast|golpe|sword|combo|melee|punch|bite|claw|smash|slam|lunge|spit|pounce)\b/i,
    attackExclude
  );
  const exactSkill = findClip(
    /\b(skill|special|spell|ultimate|ult|suprema|magic|magia|habilidade|nova|storm|chuva|sombra|shadow|aoe|poder|roar|breath|rugido|sopro)\b/i
  );
  const exactDefend = findClip(
    /\b(defend|defesa|defender|block|guard|shield|parry|escudo|bloquear)\b/i
  );
  const exactHit = findClip(
    /\b(hit|dano|damage|hurt|pain|recoil|impact|ferido|stagger|knockback|take.?damage|get.?hit)\b/i,
    hitExclude
  );
  const exactVictory = findClip(
    /\b(victory|vitoria|vitória|win|celebrate|celebration|cheer|triumph|vencer|emote|pose)\b/i
  );
  const exactDeath = findClip(
    /\b(death|die|dying|morte|morrer|dead|fall|defeat|derrota|knockdown)\b/i
  );

  const fallbackBase = exactIdle ?? valid[0] ?? null;

  const clips: Record<GlbAnimSlot, THREE.AnimationClip | null> = {
    idle: fallbackBase,
    run: exactRun ?? exactWalk ?? fallbackBase,
    walk: exactWalk ?? exactRun ?? fallbackBase,
    attack: exactAttack ?? exactSkill ?? fallbackBase,
    skill: exactSkill ?? exactAttack ?? fallbackBase,
    defend: exactDefend ?? fallbackBase,
    hit: exactHit ?? fallbackBase,
    victory: exactVictory ?? fallbackBase,
    death: exactDeath ?? null,
  };

  const hasExact: Record<GlbAnimSlot, boolean> = {
    idle: Boolean(exactIdle || valid.length > 0),
    run: Boolean(exactRun || exactWalk),
    walk: Boolean(exactWalk || exactRun),
    attack: Boolean(exactAttack || exactSkill),
    skill: Boolean(exactSkill || exactAttack),
    defend: Boolean(exactDefend),
    hit: Boolean(exactHit),
    victory: Boolean(exactVictory),
    death: Boolean(exactDeath),
  };

  return { clips, hasExact };
}

function findRightHandBone(model: THREE.Object3D): THREE.Object3D | null {
  let best: THREE.Object3D | null = null;
  model.traverse((obj) => {
    if (best) return;
    const name = obj.name.toLowerCase();
    if (
      /weapon.?r|hand.?r|right.?hand|r.?hand|mixamorigrighthand|wrist.?r|rightwrist/i.test(
        name
      )
    ) {
      best = obj;
    }
  });
  return best;
}

const TARGET_GLB_HERO_HEIGHT = 2.0;
const MAX_GLB_HERO_FOOTPRINT = 2.2;
const _flashColor = new THREE.Color(0xffffff);
const _hitCrimson = new THREE.Color(0xef4444);

export function attachGlbHeroSupport(
  baseRig: HeroRig3D,
  heroId: HeroId,
  castShadows: boolean,
  sceneTracker?: Set<string>,
  maxAnisotropy = 4,
  onGlbReady?: () => void
): HeroRig3D {
  const baseWeaponChildrenCount = baseRig.weaponPivot.children.length;
  const baseSetShowcaseAction = baseRig.setShowcaseAction?.bind(baseRig);
  const baseUpdate = baseRig.update.bind(baseRig);
  const baseDispose = baseRig.dispose.bind(baseRig);

  let disposed = false;
  let baseRigDisposed = false;
  let glbActive = false;
  let showcaseAction: HeroShowcaseAction = 'idle';
  let actionElapsed = 0;
  let mountPose: MountPoseState | null = null;

  let specialSpinTimerVal = baseRig.specialSpinTimer;
  let lastSpecialCooldownVal = baseRig.lastSpecialCooldown;
  let deathProgressVal = baseRig.deathProgress;

  let glbAnchor: THREE.Group | null = null;
  let glbModel: THREE.Group | null = null;
  let glbWeaponMount: THREE.Group | null = null;
  let glbAuraRing: THREE.Mesh | null = null;
  let glbShieldDome: THREE.Group | null = null;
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
  const glbExtraGeos: THREE.BufferGeometry[] = [];
  const glbExtraMats: THREE.Material[] = [];
  const glbFlashTargets: FlashableGlbMaterial[] = [];

  let prevHeroHp = -1;
  let prevHitFlashTimer = 0;
  let prevSwingAnimTimer = 0;
  let glbHitCooldown = 0;
  let glbFlashCountdown = 0;
  let glbRecoilZ = 0;
  let glbRecoilPitch = 0;
  let glbLungeZ = 0;
  let glbDeathProgress = 0;

  const reparentExternalWeaponChildren = () => {
    if (!glbWeaponMount) return;
    if (!baseRigDisposed) {
      while (baseRig.weaponPivot.children.length > baseWeaponChildrenCount) {
        const child = baseRig.weaponPivot.children[baseWeaponChildrenCount];
        if (!child) break;
        glbWeaponMount.add(child);
      }
    }
  };

  const transitionToSlot = (
    targetSlot: GlbAnimSlot,
    timeScale = 1,
    fadeDuration = 0.16,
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

  void loadHeroGlbTemplate(heroId, sceneTracker, maxAnisotropy)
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
        clonedMat.envMapIntensity = Math.max(clonedMat.envMapIntensity ?? 1, 0.9);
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
    const getOrMakeAction = (clip: THREE.AnimationClip | null): THREE.AnimationAction | undefined => {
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

    // Bind idle pose before measuring bounding box so skinned meshes measure accurately
    if (actions.idle) {
      actions.idle.play();
      localMixer.update(0);
      currentSlot = 'idle';
      currentAction = actions.idle;
    }

    const syncSkinnedBounds = (obj: THREE.Object3D) => {
      obj.updateMatrixWorld(true);
      obj.traverse((node) => {
        const sm = node as THREE.SkinnedMesh;
        if (sm.isSkinnedMesh) {
          sm.skeleton?.update();
          if (typeof sm.computeBoundingBox === 'function') {
            sm.computeBoundingBox();
          }
        }
      });
    };

    syncSkinnedBounds(cloned);
    const rawBox = new THREE.Box3().setFromObject(cloned);
    const rawSize = rawBox.isEmpty()
      ? new THREE.Vector3(1, TARGET_GLB_HERO_HEIGHT, 1)
      : rawBox.getSize(new THREE.Vector3());
    const rawMaxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.05);
    const safeHeight = rawSize.y > 0.05 ? rawSize.y : rawMaxDim;
    let normScale = TARGET_GLB_HERO_HEIGHT / safeHeight;
    const maxHorizontal = Math.max(rawSize.x, rawSize.z);
    if (rawMaxDim >= 20 && rawSize.y >= rawMaxDim * 0.65) {
      // Large exported sculptures (~100 units) scale cleanly by maxDim to 2.0m
      normScale = TARGET_GLB_HERO_HEIGHT / rawMaxDim;
    } else if (maxHorizontal * normScale > MAX_GLB_HERO_FOOTPRINT) {
      normScale = Math.min(
        normScale,
        MAX_GLB_HERO_FOOTPRINT / Math.max(0.05, maxHorizontal)
      );
    }
    normScale = THREE.MathUtils.clamp(normScale, 0.00001, 500);

    cloned.scale.multiplyScalar(normScale);
    syncSkinnedBounds(cloned);

    const normBox = new THREE.Box3().setFromObject(cloned);
    if (!normBox.isEmpty()) {
      const normCenter = normBox.getCenter(new THREE.Vector3());
      cloned.position.x -= normCenter.x;
      cloned.position.z -= normCenter.z;
      cloned.position.y -= normBox.min.y;
    }

    const anchor = new THREE.Group();
    anchor.add(cloned);

    const weaponMount = new THREE.Group();
    const handBone = findRightHandBone(cloned);
    if (handBone) {
      const boneWorldScale = new THREE.Vector3(1, 1, 1);
      handBone.getWorldScale(boneWorldScale);
      weaponMount.scale.set(
        1 / Math.max(0.001, Math.abs(boneWorldScale.x)),
        1 / Math.max(0.001, Math.abs(boneWorldScale.y)),
        1 / Math.max(0.001, Math.abs(boneWorldScale.z))
      );
      handBone.add(weaponMount);
    } else {
      weaponMount.position.set(0.34, 1.04, 0.32);
      anchor.add(weaponMount);
    }

    // Preserve combat auraRing & shieldDome with clean independent resources
    const prevAuraVisible = baseRig.auraRing.visible;
    const prevAuraMat = baseRig.auraRing.material as THREE.MeshBasicMaterial | undefined;
    const auraColor = prevAuraMat?.color ? prevAuraMat.color.clone() : new THREE.Color(0x38bdf8);

    const auraGeo = new THREE.RingGeometry(0.62, 0.78, 32);
    auraGeo.rotateX(-Math.PI / 2);
    const auraMat = new THREE.MeshBasicMaterial({
      color: auraColor,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    glbExtraGeos.push(auraGeo);
    glbExtraMats.push(auraMat);
    const replacementAura = new THREE.Mesh(auraGeo, auraMat);
    replacementAura.position.y = 0.038;
    replacementAura.visible = prevAuraVisible;

    const replacementShield = new THREE.Group();
    replacementShield.position.y = 1.04;
    replacementShield.visible = false;
    const domeGeo = new THREE.IcosahedronGeometry(1.18, 1);
    const domeWireMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const domeShellMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    glbExtraGeos.push(domeGeo);
    glbExtraMats.push(domeWireMat, domeShellMat);
    replacementShield.add(
      new THREE.Mesh(domeGeo, domeWireMat),
      new THREE.Mesh(domeGeo, domeShellMat)
    );

    glbAnchor = anchor;
    glbModel = cloned;
    glbWeaponMount = weaponMount;
    glbAuraRing = replacementAura;
    glbShieldDome = replacementShield;
    mixer = localMixer;
    glbActive = true;

    // Move any external combat mounts (e.g. weaponAuraGroup) before discarding base procedural rig
    reparentExternalWeaponChildren();

    // Completely remove & dispose procedural hero meshes/geometries/materials (keep only shared contactShadow if present)
    for (let i = baseRig.root.children.length - 1; i >= 0; i--) {
      const child = baseRig.root.children[i];
      if (child.name !== 'heroContactShadow') {
        baseRig.root.remove(child);
      }
    }
    if (!baseRigDisposed) {
      baseRigDisposed = true;
      baseDispose();
    }

    baseRig.root.add(replacementAura);
    baseRig.root.add(replacementShield);
    baseRig.root.add(anchor);

    // Sync immediately to any showcase action clicked while loading
    if (showcaseAction !== 'idle') {
      if (showcaseAction === 'move' || showcaseAction === 'walk' || showcaseAction === 'run') {
        transitionToSlot('run', 1, 0.12);
      } else if (showcaseAction === 'attack') {
        transitionToSlot('attack', 1, 0.1);
      } else if (showcaseAction === 'defend') {
        transitionToSlot('defend', 1, 0.14);
      } else if (showcaseAction === 'victory') {
        transitionToSlot('victory', 1, 0.16);
      } else if (showcaseAction === 'damage') {
        transitionToSlot('hit', 1, 0.08);
      } else {
        transitionToSlot('skill', 1, 0.12);
      }
    }
    onGlbReady?.();
      } catch (err) {
        console.warn('[Darkoria GLB Hero] Fallback procedural mantido após erro no modelo:', heroId, err);
        glbActive = false;
      }
    })
    .catch((err) => {
      console.warn('[Darkoria GLB Hero] Erro ao carregar GLB, mantendo fallback procedural:', heroId, err);
    });

  const rig: HeroRig3D = {
    root: baseRig.root,
    get bodyPivot() {
      return glbAnchor ?? baseRig.bodyPivot;
    },
    head: baseRig.head,
    leftLeg: baseRig.leftLeg,
    rightLeg: baseRig.rightLeg,
    leftArm: baseRig.leftArm,
    rightArm: baseRig.rightArm,
    get weaponPivot() {
      return glbWeaponMount ?? baseRig.weaponPivot;
    },
    cape: baseRig.cape,
    orbMesh: baseRig.orbMesh,
    get shieldDome() {
      return glbShieldDome ?? baseRig.shieldDome;
    },
    get auraRing() {
      return glbAuraRing ?? baseRig.auraRing;
    },
    get lod() {
      return baseRigDisposed || glbActive ? undefined : baseRig.lod;
    },
    hitFlashMeshes: baseRig.hitFlashMeshes,
    get specialSpinTimer() {
      return baseRigDisposed ? specialSpinTimerVal : baseRig.specialSpinTimer;
    },
    set specialSpinTimer(val: number) {
      specialSpinTimerVal = val;
      if (!baseRigDisposed) baseRig.specialSpinTimer = val;
    },
    get lastSpecialCooldown() {
      return baseRigDisposed ? lastSpecialCooldownVal : baseRig.lastSpecialCooldown;
    },
    set lastSpecialCooldown(val: number) {
      lastSpecialCooldownVal = val;
      if (!baseRigDisposed) baseRig.lastSpecialCooldown = val;
    },
    get deathProgress() {
      return baseRigDisposed ? deathProgressVal : baseRig.deathProgress;
    },
    set deathProgress(val: number) {
      deathProgressVal = val;
      if (!baseRigDisposed) baseRig.deathProgress = val;
    },
    setShowcaseAction: (action: HeroShowcaseAction) => {
      if (!baseRigDisposed) {
        baseSetShowcaseAction?.(action);
      }
      if (showcaseAction !== action) {
        showcaseAction = action;
        actionElapsed = 0;
      }
      if (action === 'damage') {
        glbHitCooldown = 0.35;
        glbFlashCountdown = 0.14;
        glbRecoilZ = -0.22;
        glbRecoilPitch = -0.22;
      } else if (action === 'attack') {
        glbLungeZ = 0.14;
      }
    },
    setMountPose: (pose: MountPoseState | null) => {
      mountPose = pose;
      if (!baseRigDisposed) {
        baseRig.setMountPose?.(pose);
      }
    },
    setAlwaysFullBody: (enabled: boolean) => {
      if (!baseRigDisposed) {
        baseRig.setAlwaysFullBody?.(enabled);
      }
    },
    update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
      if (disposed) return;

      if (!glbActive || !glbAnchor || !mixer) {
        if (!baseRigDisposed) {
          baseUpdate(player, elapsedSec, dt);
        }
        return;
      }

      if (!Number.isFinite(dt) || dt <= 0) return;
      const safeDt = Math.min(0.1, dt);
      const safeElapsed = safeFinite(elapsedSec, 0);

      reparentExternalWeaponChildren();
      actionElapsed += safeDt;

      if (player.specialCooldown > lastSpecialCooldownVal + 1.5) {
        specialSpinTimerVal = 0.52;
      }
      lastSpecialCooldownVal = safeFinite(player.specialCooldown, 0);
      if (specialSpinTimerVal > 0) {
        specialSpinTimerVal = Math.max(0, specialSpinTimerVal - safeDt);
      }

      const heroHitNow =
        (prevHeroHp > 0 && player.hp < prevHeroHp) ||
        player.hitFlashTimer > prevHitFlashTimer + 0.002;
      if (heroHitNow) {
        glbHitCooldown = 0.28;
        glbFlashCountdown = 0.1;
        glbRecoilZ = -0.24;
        glbRecoilPitch = -0.22;
      }
      if (player.swingAnimTimer > prevSwingAnimTimer + 0.004) {
        glbLungeZ = 0.12;
      }
      prevHeroHp = safeFinite(player.hp, prevHeroHp);
      prevHitFlashTimer = safeFinite(player.hitFlashTimer, 0);
      prevSwingAnimTimer = safeFinite(player.swingAnimTimer, 0);

      if (glbHitCooldown > 0) glbHitCooldown = Math.max(0, glbHitCooldown - safeDt);
      if (glbFlashCountdown > 0) glbFlashCountdown = Math.max(0, glbFlashCountdown - safeDt);
      glbRecoilZ = safeDamp(glbRecoilZ, 0, 14, safeDt, 0);
      glbRecoilPitch = safeDamp(glbRecoilPitch, 0, 14, safeDt, 0);
      glbLungeZ = safeDamp(glbLungeZ, 0, 12, safeDt, 0);

      // Update GLB hit-flash emissive pulse
      if (glbFlashCountdown > 0) {
        const flashFactor = THREE.MathUtils.clamp(glbFlashCountdown / 0.12, 0, 1);
        for (let i = 0; i < glbFlashTargets.length; i++) {
          const item = glbFlashTargets[i];
          item.mat.emissive.copy(item.baseEmissive).lerp(_hitCrimson, 0.55 * flashFactor).lerp(_flashColor, 0.35 * flashFactor);
          item.mat.emissiveIntensity = Math.max(item.baseIntensity, 1.35 * flashFactor);
        }
      } else {
        for (let i = 0; i < glbFlashTargets.length; i++) {
          const item = glbFlashTargets[i];
          item.mat.emissive.copy(item.baseEmissive);
          item.mat.emissiveIntensity = item.baseIntensity;
        }
      }

      // Handle Death State
      if (player.hp <= 0) {
        glbDeathProgress = Math.min(1, glbDeathProgress + safeDt * 2.2);
        deathProgressVal = glbDeathProgress;
        if (glbAuraRing) glbAuraRing.visible = false;
        if (glbShieldDome) glbShieldDome.visible = false;
        if (hasExactClip.death) {
          transitionToSlot('death', 1, 0.14, true);
          mixer.update(safeDt);
          glbAnchor.position.set(0, 0, 0);
          glbAnchor.rotation.set(0, 0, 0);
        } else {
          const ease = 1 - Math.pow(Math.max(0, 1 - glbDeathProgress), 2);
          glbAnchor.rotation.set(-ease * Math.PI * 0.46, ease * 0.2, ease * 0.14);
          glbAnchor.position.set(0, -ease * 0.44, 0);
          mixer.update(safeDt * 0.15);
        }
        return;
      }
      glbDeathProgress = 0;
      deathProgressVal = 0;

      // Root orientation (including whirlwind spin on special)
      const targetYaw = Math.PI / 2 - safeFinite(player.facingAngle, 0);
      if (specialSpinTimerVal > 0) {
        const spinT = 1 - specialSpinTimerVal / 0.52;
        baseRig.root.rotation.y = targetYaw + spinT * Math.PI * 4;
      } else {
        baseRig.root.rotation.y = targetYaw;
      }

      const mountBlend = mountPose?.active ? THREE.MathUtils.clamp(mountPose.blend, 0, 1) : 0;
      const isMounted = mountBlend > 0.02;
      const contactShadowObj = baseRig.root.getObjectByName('heroContactShadow');
      if (contactShadowObj) {
        contactShadowObj.visible = !isMounted;
      }

      if (glbAuraRing) {
        glbAuraRing.visible = !isMounted;
        glbAuraRing.rotation.z = safeElapsed * 0.65;
      }

      // Determine Desired Animation Clip Slot
      const combatSpeed = Math.hypot(safeFinite(player.vx, 0), safeFinite(player.vy, 0));
      const isShowcaseMove =
        showcaseAction === 'move' || showcaseAction === 'walk' || showcaseAction === 'run';
      const isMoving = combatSpeed > 8 || isShowcaseMove;
      const isAttacking = player.swingAnimTimer > 0 || showcaseAction === 'attack';
      const isSkill =
        specialSpinTimerVal > 0 ||
        showcaseAction === 'skill' ||
        showcaseAction === 'spell_nova' ||
        showcaseAction === 'spell_storm' ||
        showcaseAction === 'shadow_step' ||
        showcaseAction === 'blade_dance' ||
        showcaseAction === 'ultimate';
      const isDefend =
        showcaseAction === 'defend' ||
        (player.shieldTimer > 0 && !isMoving && !isAttacking && !isSkill);
      const isHit = showcaseAction === 'damage' || glbHitCooldown > 0;
      const isVictory = showcaseAction === 'victory';

      if (glbShieldDome) {
        const shieldOn =
          player.shieldTimer > 0 || player.invulnerableTimer > 0 || isDefend;
        glbShieldDome.visible = shieldOn;
        if (shieldOn) {
          glbShieldDome.rotation.y = safeElapsed * 1.6;
          glbShieldDome.rotation.x = Math.sin(safeElapsed * 2.1) * 0.18;
          const sScale = isDefend
            ? 0.96 + Math.sin(safeElapsed * 6) * 0.02
            : 1 + Math.sin(safeElapsed * 8) * 0.03;
          glbShieldDome.scale.setScalar(sScale);
        }
      }

      let targetSlot: GlbAnimSlot = 'idle';
      let targetTimeScale = 1.0;
      let fadeDur = 0.18;

      if (isHit) {
        targetSlot = 'hit';
        fadeDur = 0.08;
      } else if (isVictory) {
        targetSlot = 'victory';
        fadeDur = 0.18;
      } else if (isSkill) {
        targetSlot = 'skill';
        fadeDur = 0.12;
      } else if (isAttacking) {
        targetSlot = 'attack';
        targetTimeScale =
          player.swingAnimTimer > 0
            ? THREE.MathUtils.clamp(safeFinite(player.attackSpeed, 1) || 1, 0.95, 1.8)
            : 1.0;
        fadeDur = 0.1;
      } else if (isDefend) {
        targetSlot = 'defend';
        fadeDur = 0.14;
      } else if (isMoving) {
        targetSlot = 'run';
        if (combatSpeed > 8) {
          const refSpeed = Math.max(150, safeFinite(player.moveSpeed, 220) || 220);
          targetTimeScale = THREE.MathUtils.clamp(combatSpeed / refSpeed, 0.78, 1.45);
        } else {
          targetTimeScale = 1.0;
        }
        fadeDur = 0.14;
      }

      transitionToSlot(targetSlot, targetTimeScale, fadeDur, false);
      mixer.update(safeDt);

      // Subtle procedural root/anchor physical feedback when a .glb lacks a specific animation clip
      let posY = 0;
      let posZ = glbRecoilZ + glbLungeZ;
      let rotX = glbRecoilPitch;
      let rotY = 0;
      let rotZ = 0;

      if (isMoving && !hasExactClip.run) {
        const strideFreq = elapsedSec * 10;
        posY += Math.abs(Math.sin(strideFreq)) * 0.055;
        rotX += 0.08;
        rotZ += Math.sin(strideFreq) * 0.035;
      } else if (targetSlot === 'idle' && !hasExactClip.idle) {
        posY += Math.sin(elapsedSec * 2.4) * 0.015;
      }
      if (isAttacking && !hasExactClip.attack) {
        const pulse = Math.sin(actionElapsed * 9);
        rotX += Math.max(0, pulse) * 0.14;
        rotY += pulse * 0.18;
      }
      if (isDefend && !hasExactClip.defend) {
        rotX -= 0.06;
        posY -= 0.03;
      }
      if (isVictory && !hasExactClip.victory) {
        posY += Math.abs(Math.sin(actionElapsed * 5.2)) * 0.08;
      }
      if (mountBlend > 0.005 && mountPose) {
        posY -= 0.12 * mountBlend;
        rotX += (0.14 + mountPose.leanPitch) * mountBlend;
        rotZ += mountPose.bankRoll * 0.35 * mountBlend;
      }

      glbAnchor.position.set(0, posY, posZ);
      glbAnchor.rotation.set(rotX, rotY, rotZ);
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
      if (glbAuraRing && glbAuraRing.parent) {
        glbAuraRing.parent.remove(glbAuraRing);
      }
      if (glbShieldDome && glbShieldDome.parent) {
        glbShieldDome.parent.remove(glbShieldDome);
      }
      for (let i = 0; i < glbOwnedMats.length; i++) {
        glbOwnedMats[i].dispose();
      }
      for (let i = 0; i < glbExtraGeos.length; i++) {
        glbExtraGeos[i].dispose();
      }
      for (let i = 0; i < glbExtraMats.length; i++) {
        glbExtraMats[i].dispose();
      }
      glbOwnedMats.length = 0;
      glbExtraGeos.length = 0;
      glbExtraMats.length = 0;
      glbFlashTargets.length = 0;
      glbAnchor = null;
      glbModel = null;
      glbWeaponMount = null;
      glbAuraRing = null;
      glbShieldDome = null;
      actions = {};
      currentAction = null;
      currentSlot = null;
      if (!baseRigDisposed) {
        baseRigDisposed = true;
        baseDispose();
      }
    },
  };

  return rig;
}
