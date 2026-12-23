import * as THREE from 'three';
import { HeroId } from '../../types/game';
import type { PlayerEntity } from '../engine';
import type { HeroShowcaseAction } from './kaelAAA';
import { safeDamp, safeFinite } from './graphicsIntegrity';
import { computeBloomEmissiveIntensity } from './materials';
import type { HeroRig3D, MountPoseState } from './models3d';
import {
  attachHeroEquipmentVisuals,
  buildArticulatedHandRig,
  buildDetailedHumanEyesAndEars,
  createAnatomicalJointBridgeGeo,
  createAnatomicalLimbGeo,
  createAnatomicalPelvisGeo,
  createAnatomicalTorsoGeo,
  createAnatomySkinMaps,
  createSculptedHumanHeadGeo,
  createTaperedHairLockGeo,
  type FaceRigHandle,
  type FacialExpressionState,
  type HandRigHandle,
  type HeroVisualLoadout,
  type SkinTonePreset,
} from './realisticAnatomy3d';

export interface CanonicalHumanoidSkeleton {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  pelvisGroup: THREE.Group;
  torsoPivot: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee?: THREE.Group;
  rightKnee?: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm?: THREE.Group;
  weaponPivot: THREE.Group;
  leftWeaponPivot: THREE.Group;
  weaponAnchors: THREE.Object3D[];
  cape: THREE.Group;
  orbMesh?: THREE.Object3D;
  shieldDome: THREE.Group;
  auraRing: THREE.Mesh;
  faceRig?: FaceRigHandle;
  leftHandRig?: HandRigHandle;
  rightHandRig?: HandRigHandle;
}

export interface HeroAppearanceController {
  hitFlashMeshes: THREE.MeshStandardMaterial[];
  trimMats: THREE.MeshStandardMaterial[];
  weaponGlowMats: THREE.MeshStandardMaterial[];
  bootTrimMats: THREE.MeshStandardMaterial[];
  applyLoadout: (loadout: HeroVisualLoadout | null) => void;
  applyHitFlash: (flashCountdown: number) => void;
}

export interface HeroAnimatorState {
  specialSpinTimer: number;
  lastSpecialCooldown: number;
  deathProgress: number;
  showcaseAction: HeroShowcaseAction;
}

export interface UniversalHeroSharedGeos {
  shadowPlaneGeo: THREE.BufferGeometry;
  shadowMat: THREE.Material;
  sphereGeo: THREE.BufferGeometry;
  cylGeo: THREE.BufferGeometry;
  coneGeo: THREE.BufferGeometry;
  octaGeo: THREE.BufferGeometry;
  torusGeo: THREE.BufferGeometry;
  cuirassGeo: THREE.BufferGeometry;
  skirtGeo: THREE.BufferGeometry;
  pauldronGeo: THREE.BufferGeometry;
  capeGeo: THREE.BufferGeometry;
  limbGeo: THREE.BufferGeometry;
  gauntletGeo: THREE.BufferGeometry;
  helmDomeGeo: THREE.BufferGeometry;
  hoodGeo: THREE.BufferGeometry;
  greatswordBladeGeo: THREE.BufferGeometry;
  curvedDaggerGeo: THREE.BufferGeometry;
  bowGeo: THREE.BufferGeometry;
  staffGeo: THREE.BufferGeometry;
  shieldGeo: THREE.BufferGeometry;
  hammerHeadGeo: THREE.BufferGeometry;
  curvedHornGeo: THREE.BufferGeometry;
}

export interface UniversalHeroRigOptions {
  heroId: HeroId;
  castShadows: boolean;
  metalBrushedBump: THREE.Texture;
  sharedGeos: UniversalHeroSharedGeos;
}

interface HeroPaletteDef {
  armor: number;
  armorDark: number;
  cloth: number;
  trim: number;
  glow: number;
  skinPreset: SkinTonePreset;
  iris: number;
  hair: number;
}

const UNIVERSAL_HERO_PALETTES: Record<HeroId, HeroPaletteDef> = {
  kael: {
    armor: 0x454e66,
    armorDark: 0x252b3b,
    cloth: 0x991b1b,
    trim: 0xf59e0b,
    glow: 0xfbbf24,
    skinPreset: 'warrior',
    iris: 0x3b82f6,
    hair: 0x1e191c,
  },
  lunara: {
    armor: 0x1d3f63,
    armorDark: 0x12263d,
    cloth: 0x411c66,
    trim: 0x38bdf8,
    glow: 0x38bdf8,
    skinPreset: 'elven',
    iris: 0x38bdf8,
    hair: 0x1a1732,
  },
  morvan: {
    armor: 0x1f1636,
    armorDark: 0x120d21,
    cloth: 0x581c87,
    trim: 0xc084fc,
    glow: 0xa855f7,
    skinPreset: 'gaunt',
    iris: 0xc084fc,
    hair: 0x140d1c,
  },
  ryker: {
    armor: 0x231b29,
    armorDark: 0x120e17,
    cloth: 0x881337,
    trim: 0xef4444,
    glow: 0xf43f5e,
    skinPreset: 'assassin',
    iris: 0xf43f5e,
    hair: 0x16121a,
  },
  theron: {
    armor: 0xe4dfd3,
    armorDark: 0x9b9282,
    cloth: 0x7c2d12,
    trim: 0xf59e0b,
    glow: 0xfde047,
    skinPreset: 'paladin',
    iris: 0xf59e0b,
    hair: 0x3b2314,
  },
};

export class HeroAnimator {
  public readonly state: HeroAnimatorState = {
    specialSpinTimer: 0,
    lastSpecialCooldown: 0,
    deathProgress: 0,
    showcaseAction: 'idle',
  };

  private readonly heroId: HeroId;
  private readonly skeleton: CanonicalHumanoidSkeleton;
  private readonly appearance: HeroAppearanceController;

  private animSpeedRatio = 0;
  private prevSwingTimer = 0;
  private swingParity = 1;
  private prevHitFlashTimer = 0;
  private prevHeroHp = -1;
  private heroFlashCountdown = 0;
  private heroRecoilZ = 0;
  private heroRecoilPitch = 0;
  private mountPose: MountPoseState | null = null;

  constructor(
    heroId: HeroId,
    skeleton: CanonicalHumanoidSkeleton,
    appearance: HeroAppearanceController
  ) {
    this.heroId = heroId;
    this.skeleton = skeleton;
    this.appearance = appearance;
  }

  public setShowcaseAction(action: HeroShowcaseAction): void {
    this.state.showcaseAction = action;
  }

  public setMountPose(pose: MountPoseState | null): void {
    this.mountPose = pose;
  }

  public update(player: PlayerEntity, elapsedSec: number, dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = Math.min(0.1, dt);
    const safeElapsed = safeFinite(elapsedSec, 0);

    const {
      root,
      bodyPivot,
      head,
      leftLeg,
      rightLeg,
      leftKnee,
      rightKnee,
      leftArm,
      rightArm,
      leftForearm,
      rightForearm,
      weaponPivot,
      cape,
      orbMesh,
      shieldDome,
      auraRing,
      faceRig,
      leftHandRig,
      rightHandRig,
    } = this.skeleton;

    const targetYaw = Math.PI / 2 - safeFinite(player.facingAngle, 0);

    if (player.specialCooldown > this.state.lastSpecialCooldown + 1.5) {
      this.state.specialSpinTimer = 0.52;
    }
    this.state.lastSpecialCooldown = safeFinite(player.specialCooldown, 0);
    if (this.state.specialSpinTimer > 0) {
      this.state.specialSpinTimer = Math.max(0, this.state.specialSpinTimer - safeDt);
    }

    if (player.swingAnimTimer > this.prevSwingTimer + 0.004) {
      this.swingParity = -this.swingParity;
    }
    this.prevSwingTimer = safeFinite(player.swingAnimTimer, 0);

    const showcaseDamage = this.state.showcaseAction === 'damage';
    const heroHitNow =
      (this.prevHeroHp > 0 && player.hp < this.prevHeroHp) ||
      player.hitFlashTimer > this.prevHitFlashTimer + 0.002 ||
      (showcaseDamage && this.heroFlashCountdown <= 0);
    if (heroHitNow) {
      this.heroFlashCountdown = showcaseDamage ? 0.14 : 0.08;
      this.heroRecoilZ = -0.3;
      this.heroRecoilPitch = -0.24;
    }
    this.prevHeroHp = safeFinite(player.hp, this.prevHeroHp);
    this.prevHitFlashTimer = safeFinite(player.hitFlashTimer, 0);
    if (this.heroFlashCountdown > 0) {
      this.heroFlashCountdown = Math.max(0, this.heroFlashCountdown - safeDt);
    }
    this.heroRecoilZ = safeDamp(this.heroRecoilZ, 0, 14, safeDt, 0);
    this.heroRecoilPitch = safeDamp(this.heroRecoilPitch, 0, 14, safeDt, 0);

    if (player.hp <= 0) {
      this.state.deathProgress = Math.min(1, this.state.deathProgress + safeDt * 2.2);
      const ease = 1 - Math.pow(Math.max(0, 1 - this.state.deathProgress), 2);
      bodyPivot.rotation.x = -ease * (Math.PI * 0.48);
      bodyPivot.rotation.y = ease * 0.25;
      bodyPivot.rotation.z = ease * 0.18;
      bodyPivot.position.set(0, -ease * 0.44, 0);
      leftArm.rotation.x = -ease * 0.85;
      leftArm.rotation.z = -ease * 0.9;
      rightArm.rotation.x = -ease * 0.7;
      rightArm.rotation.z = ease * 0.95;
      leftLeg.rotation.x = ease * 0.35;
      rightLeg.rotation.x = -ease * 0.25;
      head.rotation.x = -ease * 0.45;
      auraRing.visible = false;
      const contactShadowObj = root.getObjectByName('heroContactShadow');
      if (contactShadowObj) contactShadowObj.visible = false;
      shieldDome.visible = false;
      faceRig?.update('damage', safeElapsed, safeDt, 0.7);
      return;
    }
    this.state.deathProgress = 0;
    const mountBlend = this.mountPose?.active ? THREE.MathUtils.clamp(this.mountPose.blend, 0, 1) : 0;
    const isMounted = mountBlend > 0.02;
    auraRing.visible = !isMounted;
    const contactShadowObj = root.getObjectByName('heroContactShadow');
    if (contactShadowObj) contactShadowObj.visible = !isMounted;

    const showcaseSpecial =
      this.state.showcaseAction === 'skill' ||
      this.state.showcaseAction === 'ultimate' ||
      this.state.showcaseAction === 'spell_nova';
    if ((this.state.specialSpinTimer > 0 || showcaseSpecial) && (this.heroId === 'kael' || this.heroId === 'theron')) {
      const spinT =
        this.state.specialSpinTimer > 0
          ? 1 - this.state.specialSpinTimer / 0.52
          : (elapsedSec * 1.4) % 1;
      const turns = this.heroId === 'kael' ? Math.PI * 4 : Math.PI * 2;
      root.rotation.y = targetYaw + spinT * turns;
    } else {
      root.rotation.y = targetYaw;
    }

    const speed = Math.hypot(safeFinite(player.vx, 0), safeFinite(player.vy, 0));
    const refSpeed = Math.max(150, safeFinite(player.moveSpeed, 220) || 220);
    const isMovingShowcase =
      this.state.showcaseAction === 'walk' ||
      this.state.showcaseAction === 'run' ||
      this.state.showcaseAction === 'move';
    const rawSpeedRatio =
      speed > 8
        ? THREE.MathUtils.clamp(speed / refSpeed, 0.15, 1.35)
        : isMovingShowcase
          ? this.state.showcaseAction === 'walk'
            ? 0.58
            : 1.0
          : 0;
    this.animSpeedRatio = safeDamp(this.animSpeedRatio, rawSpeedRatio, 13, safeDt, 0);
    const moveWeight = Math.min(1, this.animSpeedRatio);
    const idleWeight = 1 - moveWeight;

    const phase = isMovingShowcase ? safeElapsed * 7.2 : safeFinite(player.walkPhase, 0);
    const breath = Math.sin(safeElapsed * 2.7);
    const stride = Math.sin(phase) * 0.72 * this.animSpeedRatio;

    let targetLeftLegX = stride;
    let targetRightLegX = -stride;
    let targetLeftKneeX = Math.max(0.06, -stride * 0.85) * moveWeight + 0.06 * idleWeight;
    let targetRightKneeX = Math.max(0.06, stride * 0.85) * moveWeight + 0.06 * idleWeight;
    let targetLeftLegZ = 0;
    let targetRightLegZ = 0;
    let targetLeftArmX = -stride * 0.55 + breath * 0.045 * idleWeight;
    let targetLeftArmZ = -0.08 * idleWeight;
    let targetLeftForearmX = -0.28 - Math.max(0, -stride) * 0.35;
    let targetRightArmX = stride * 0.55 - breath * 0.045 * idleWeight;
    let targetRightArmY = 0;
    let targetRightArmZ = 0.08 * idleWeight;
    let targetRightForearmX = -0.32 - Math.max(0, stride) * 0.35;
    let targetWeaponRotX = 0;
    let targetWeaponRotY = 0;
    let targetTorsoPitch =
      0.14 * this.animSpeedRatio + breath * 0.022 * idleWeight + this.heroRecoilPitch;
    let targetTorsoTwist = Math.sin(phase) * 0.14 * this.animSpeedRatio;
    let targetTorsoRoll = Math.cos(phase) * 0.05 * this.animSpeedRatio;
    let targetBodyY =
      Math.abs(Math.sin(phase)) * 0.11 * this.animSpeedRatio +
      (0.02 + breath * 0.03) * idleWeight;

    const hitSquash = this.heroFlashCountdown > 0 ? 0.06 : 0;
    const breathScaleY = 1 + breath * 0.018 * idleWeight - hitSquash;
    const breathScaleXZ = 1 - breath * 0.009 * idleWeight + hitSquash * 0.8;
    bodyPivot.scale.set(breathScaleXZ, breathScaleY, breathScaleXZ);

    const effectiveSwingTimer =
      player.swingAnimTimer > 0
        ? safeFinite(player.swingAnimTimer, 0)
        : this.state.showcaseAction === 'attack'
          ? ((1 - ((safeElapsed * 2.2) % 1)) * 0.22)
          : 0;

    let expression: FacialExpressionState = moveWeight > 0.2 ? 'move' : 'idle';
    if (this.heroFlashCountdown > 0 || showcaseDamage) expression = 'damage';

    if (effectiveSwingTimer > 0) {
      expression = 'attack';
      const p = Math.max(0, Math.min(1, 1 - effectiveSwingTimer / 0.22));
      const slashEase =
        p < 0.22 ? (p / 0.22) * 0.14 : 0.14 + Math.pow(Math.max(0, (p - 0.22) / 0.78), 0.55) * 0.86;
      if (this.heroId === 'kael' || this.heroId === 'theron') {
        const dir = this.swingParity;
        const sweep = (-1.45 + slashEase * 2.95) * dir;
        targetRightArmX = -1.18 - Math.sin(p * Math.PI) * 0.28;
        targetRightArmY = sweep;
        targetRightArmZ = 0.28 * dir;
        targetRightForearmX = -0.22;
        targetWeaponRotX = 0.35 * Math.sin(p * Math.PI);
        targetWeaponRotY = 0.42 * dir * (slashEase - 0.5);
        targetLeftArmX = -0.65;
        targetLeftForearmX = -0.4;
        targetTorsoTwist = (-0.42 + slashEase * 0.88) * dir;
        targetTorsoPitch += 0.14 * Math.sin(p * Math.PI);
      } else if (this.heroId === 'lunara') {
        const draw = Math.sin(p * Math.PI);
        targetLeftArmX = -1.48;
        targetLeftForearmX = -0.18;
        targetRightArmX = -1.32 + draw * 0.68;
        targetRightArmY = -0.35 * draw;
        targetRightForearmX = -0.82;
        targetTorsoTwist = 0.44 - draw * 0.14;
        targetTorsoPitch += 0.06;
      } else if (this.heroId === 'morvan') {
        const pulse = Math.sin(p * Math.PI);
        targetRightArmX = -1.58 - pulse * 0.44;
        targetRightArmY = -0.22 + slashEase * 0.52;
        targetLeftArmX = -0.98 - pulse * 0.25;
        targetTorsoTwist = -0.32 * pulse;
        targetTorsoPitch += 0.12 * pulse;
      } else {
        const alt = Math.sin(p * Math.PI);
        const dir = this.swingParity;
        targetRightArmX = -1.35 + alt * 1.12 * dir;
        targetRightArmY = 0.42 * dir;
        targetLeftArmX = -1.35 - alt * 1.05 * dir;
        targetTorsoTwist = (slashEase - 0.5) * 0.88 * dir;
        targetTorsoPitch += 0.16;
      }
    } else if (this.state.showcaseAction === 'defend') {
      expression = 'defend';
      targetLeftArmX = -1.25;
      targetLeftArmZ = 0.38;
      targetLeftForearmX = -0.5;
      targetRightArmX = -0.78;
      targetRightForearmX = -0.45;
      targetTorsoPitch = 0.12;
      targetTorsoTwist = 0.36;
    } else if (this.state.showcaseAction === 'victory') {
      expression = 'victory';
      targetRightArmX = -2.35;
      targetRightArmZ = 0.35;
      targetRightForearmX = -0.26;
      targetLeftArmX = -1.65;
      targetLeftArmZ = -0.35;
      targetLeftForearmX = -0.34;
      targetBodyY += Math.abs(Math.sin(safeElapsed * 4.2)) * 0.12;
    }

    if (this.state.specialSpinTimer > 0) {
      expression = 'attack';
      const st = 1 - this.state.specialSpinTimer / 0.52;
      targetBodyY += Math.sin(st * Math.PI) * 0.44;
      if (this.heroId === 'kael') {
        targetRightArmX = -1.42;
        targetRightArmY = 0.65;
        targetRightArmZ = 0.85;
        targetLeftArmX = -0.95;
        targetLeftArmZ = -0.55;
        targetTorsoPitch = 0.24;
      } else if (this.heroId === 'lunara') {
        targetLeftArmX = -1.72;
        targetRightArmX = -1.52;
        targetTorsoPitch = -0.14;
      }
    }

    if (mountBlend > 0.005 && this.mountPose) {
      const mb = mountBlend;
      targetLeftLegX = THREE.MathUtils.lerp(targetLeftLegX, -0.58, mb);
      targetRightLegX = THREE.MathUtils.lerp(targetRightLegX, -0.58, mb);
      targetLeftKneeX = THREE.MathUtils.lerp(targetLeftKneeX, 1.05, mb);
      targetRightKneeX = THREE.MathUtils.lerp(targetRightKneeX, 1.05, mb);
      targetLeftLegZ = THREE.MathUtils.lerp(targetLeftLegZ, -0.54, mb);
      targetRightLegZ = THREE.MathUtils.lerp(targetRightLegZ, 0.54, mb);
      if (effectiveSwingTimer <= 0 && this.state.specialSpinTimer <= 0) {
        targetLeftArmX = THREE.MathUtils.lerp(targetLeftArmX, -0.82, mb);
        targetLeftArmZ = THREE.MathUtils.lerp(targetLeftArmZ, -0.14, mb);
      }
      targetBodyY = THREE.MathUtils.lerp(targetBodyY, 0, mb);
      targetTorsoPitch = THREE.MathUtils.lerp(
        targetTorsoPitch,
        0.14 + this.mountPose.leanPitch + this.heroRecoilPitch,
        mb
      );
      targetTorsoRoll = THREE.MathUtils.lerp(targetTorsoRoll, this.mountPose.bankRoll * 0.45, mb);
    }

    const jointLambda = effectiveSwingTimer > 0 ? 28 : 16;
    leftLeg.rotation.x = safeDamp(leftLeg.rotation.x, targetLeftLegX, 18, safeDt, 0);
    rightLeg.rotation.x = safeDamp(rightLeg.rotation.x, targetRightLegX, 18, safeDt, 0);
    leftLeg.rotation.z = safeDamp(leftLeg.rotation.z, targetLeftLegZ, 16, safeDt, 0);
    rightLeg.rotation.z = safeDamp(rightLeg.rotation.z, targetRightLegZ, 16, safeDt, 0);
    if (leftKnee) leftKnee.rotation.x = safeDamp(leftKnee.rotation.x, targetLeftKneeX, 18, safeDt, 0);
    if (rightKnee) rightKnee.rotation.x = safeDamp(rightKnee.rotation.x, targetRightKneeX, 18, safeDt, 0);

    leftArm.rotation.x = safeDamp(leftArm.rotation.x, targetLeftArmX, jointLambda, safeDt, 0);
    leftArm.rotation.z = safeDamp(leftArm.rotation.z, targetLeftArmZ, 16, safeDt, 0);
    leftForearm.rotation.x = safeDamp(leftForearm.rotation.x, targetLeftForearmX, jointLambda, safeDt, 0);
    rightArm.rotation.x = safeDamp(rightArm.rotation.x, targetRightArmX, jointLambda, safeDt, 0);
    rightArm.rotation.y = safeDamp(rightArm.rotation.y, targetRightArmY, jointLambda, safeDt, 0);
    rightArm.rotation.z = safeDamp(rightArm.rotation.z, targetRightArmZ, jointLambda, safeDt, 0);
    if (rightForearm) {
      rightForearm.rotation.x = safeDamp(rightForearm.rotation.x, targetRightForearmX, jointLambda, safeDt, 0);
    }
    weaponPivot.rotation.x = safeDamp(weaponPivot.rotation.x, targetWeaponRotX, 24, safeDt, 0);
    weaponPivot.rotation.y = safeDamp(weaponPivot.rotation.y, targetWeaponRotY, 24, safeDt, 0);

    bodyPivot.position.y = safeDamp(bodyPivot.position.y, targetBodyY, 18, safeDt, 0);
    bodyPivot.position.z = this.heroRecoilZ;
    bodyPivot.rotation.x = safeDamp(bodyPivot.rotation.x, targetTorsoPitch, 18, safeDt, 0);
    bodyPivot.rotation.y = safeDamp(bodyPivot.rotation.y, targetTorsoTwist, 18, safeDt, 0);
    bodyPivot.rotation.z = safeDamp(bodyPivot.rotation.z, targetTorsoRoll, 16, safeDt, 0);

    const targetHeadY =
      -bodyPivot.rotation.y * 0.68 + Math.sin(safeElapsed * 1.45) * 0.08 * idleWeight;
    const targetHeadX = -bodyPivot.rotation.x * 0.35 + breath * 0.03 * idleWeight;
    head.rotation.y = safeDamp(head.rotation.y, targetHeadY, 14, safeDt, 0);
    head.rotation.x = safeDamp(head.rotation.x, targetHeadX, 14, safeDt, 0);

    faceRig?.update(expression, safeElapsed, safeDt);
    const rightGrip = effectiveSwingTimer > 0 ? 0.96 : 0.84;
    const leftGrip = this.heroId === 'morvan' ? (effectiveSwingTimer > 0 ? 0.25 : 0.42) : 0.78;
    rightHandRig?.setPose(rightGrip, 1.0);
    leftHandRig?.setPose(leftGrip, this.heroId === 'morvan' ? 1.3 : 1.0);

    const capeFlightBoost = this.mountPose?.active
      ? this.mountPose.isBoosting
        ? 0.45
        : this.mountPose.isMoving
          ? 0.25
          : 0.1
      : 0;
    const targetCapeX =
      (0.28 + this.animSpeedRatio * 0.28 + Math.sin(phase * 1.5) * 0.14) * moveWeight +
      (0.08 + Math.sin(safeElapsed * 2.3) * 0.05) * idleWeight +
      capeFlightBoost * mountBlend;
    const targetCapeZ =
      Math.cos(phase) * 0.09 * moveWeight + Math.sin(safeElapsed * 1.7) * 0.03 * idleWeight;
    cape.rotation.x = safeDamp(cape.rotation.x, targetCapeX, 12, safeDt, 0);
    cape.rotation.z = safeDamp(cape.rotation.z, targetCapeZ, 12, safeDt, 0);

    if (orbMesh) {
      orbMesh.rotation.y = safeElapsed * 2.8;
      orbMesh.rotation.x = safeElapsed * 1.6;
    }

    const shieldOn =
      player.shieldTimer > 0 ||
      player.invulnerableTimer > 0 ||
      this.state.showcaseAction === 'defend';
    shieldDome.visible = shieldOn;
    if (shieldOn) {
      shieldDome.rotation.y = safeElapsed * 1.9;
      shieldDome.rotation.x = Math.sin(safeElapsed * 2.4) * 0.25;
      const pulse = 1 + Math.sin(safeElapsed * 8) * 0.03;
      shieldDome.scale.setScalar(pulse);
    }

    auraRing.rotation.z = safeElapsed * 0.65;
    this.appearance.applyHitFlash(this.heroFlashCountdown);
  }
}

export function buildUniversalHeroRig(opts: UniversalHeroRigOptions): HeroRig3D {
  const { heroId, castShadows, metalBrushedBump, sharedGeos } = opts;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const localMats: THREE.Material[] = [];
  const localGeos: THREE.BufferGeometry[] = [];
  const hitFlashMeshes: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  const stdMat = (
    color: number,
    roughness: number,
    metalness: number,
    emissive = 0x000000,
    emissiveIntensity = 0,
    brushedMetal = false
  ) => {
    const m = trackMat(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive,
        emissiveIntensity,
        bumpMap: brushedMetal ? metalBrushedBump : null,
        bumpScale: brushedMetal ? 0.035 : 0,
      })
    );
    if (emissiveIntensity === 0) hitFlashMeshes.push(m);
    return m;
  };

  const makeMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    px = 0,
    py = 0,
    pz = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    m.castShadow = castShadows;
    m.receiveShadow = true;
    return m;
  };

  const pal = UNIVERSAL_HERO_PALETTES[heroId];
  const isHeavyArmor = heroId === 'kael' || heroId === 'theron';
  const skinMaps = createAnatomySkinMaps(pal.skinPreset, 4, false);

  const armorMat = stdMat(
    pal.armor,
    isHeavyArmor ? 0.25 : 0.42,
    isHeavyArmor ? 0.88 : 0.52,
    0x000000,
    0,
    true
  );
  const armorDarkMat = stdMat(pal.armorDark, 0.36, 0.72, 0x000000, 0, true);
  const clothMat = stdMat(pal.cloth, 0.88, 0.04);
  const trimMat = stdMat(pal.trim, 0.22, 0.92, 0x000000, 0, true);
  const darkLeatherMat = stdMat(0x1b1622, 0.8, 0.14);
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: skinMaps.colorMap,
      normalMap: skinMaps.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      bumpMap: skinMaps.bumpMap,
      bumpScale: 0.008,
      roughnessMap: skinMaps.roughnessMap,
      aoMap: skinMaps.aoMap,
      aoMapIntensity: 0.45,
      roughness: 0.55,
      metalness: 0.02,
    })
  );
  hitFlashMeshes.push(skinMat);

  const heroGlowCol = new THREE.Color(pal.glow).lerp(new THREE.Color(0xffffff), 0.12);
  const glowMat = stdMat(
    pal.glow,
    0.15,
    0.2,
    heroGlowCol.getHex(),
    computeBloomEmissiveIntensity(heroGlowCol, 0.85, 0.98, 1.45)
  );

  // Contact shadow disc
  const contactShadow = new THREE.Mesh(sharedGeos.shadowPlaneGeo, sharedGeos.shadowMat);
  contactShadow.name = 'heroContactShadow';
  contactShadow.userData.isGroundShadow = true;
  contactShadow.position.y = 0.02;
  contactShadow.scale.set(0.95, 1, 0.95);
  root.add(contactShadow);

  const auraGeo = trackGeo(new THREE.RingGeometry(0.7, 0.84, 32));
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: pal.glow,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.position.y = 0.04;
  root.add(auraRing);

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.72, 0);
  bodyPivot.add(pelvisGroup);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.72, 0);
  bodyPivot.add(torsoPivot);

  const isFemale = heroId === 'lunara';
  const torsoGeo = trackGeo(
    createAnatomicalTorsoGeo({
      height: 0.62,
      waistRadius: isFemale ? 0.13 : 0.155,
      chestRadius: isHeavyArmor ? 0.235 : 0.205,
      isFemale,
      muscularity: isHeavyArmor ? 1.18 : 0.98,
    })
  );
  const pelvisGeo = trackGeo(
    createAnatomicalPelvisGeo({
      width: isFemale ? 0.15 : 0.165,
      height: 0.175,
      isFemale,
    })
  );
  pelvisGroup.add(makeMesh(pelvisGeo, armorDarkMat, 1, 1, 1, 0, -0.02, 0));

  const torsoMat = heroId === 'morvan' ? clothMat : armorMat;
  torsoPivot.add(makeMesh(torsoGeo, torsoMat, 1, 1, 1, 0, 0, 0));

  // Anatomical sculpted neck column with sternocleidomastoid flare
  const neckGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.078, -0.075),
        new THREE.Vector2(0.064, -0.02),
        new THREE.Vector2(0.056, 0.035),
        new THREE.Vector2(0.061, 0.075),
      ],
      16
    )
  );
  torsoPivot.add(makeMesh(neckGeo, skinMat, 1, 1, 0.94, 0, 0.63, 0.008));

  // Sculpted 2-Segment Articulated Legs
  const thighGeo = trackGeo(
    createAnatomicalLimbGeo('thigh', { length: 0.38, radiusTop: 0.088, radiusMid: 0.078, radiusBot: 0.06 })
  );
  const shinGeo = trackGeo(
    createAnatomicalLimbGeo('shin', { length: 0.38, radiusTop: 0.068, radiusMid: 0.072, radiusBot: 0.048 })
  );
  const kneeJointGeo = trackGeo(createAnatomicalJointBridgeGeo(0.056));
  const bootGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.068, 0.02),
        new THREE.Vector2(0.062, 0.07),
        new THREE.Vector2(0.048, 0.11),
      ],
      14
    )
  );
  const makeLeg = (xSign: number) => {
    const hip = new THREE.Group();
    hip.position.set(xSign * 0.145, 0.7, 0);
    hip.add(makeMesh(thighGeo, darkLeatherMat, 1, 1, 1, 0, -0.19, 0));

    const knee = new THREE.Group();
    knee.position.set(0, -0.37, 0);
    knee.add(makeMesh(kneeJointGeo, armorMat, 1.04, 1.04, 1.08, 0, 0, 0.01));
    knee.add(makeMesh(shinGeo, armorMat, 1, 1, 1, 0, -0.19, 0));
    const boot = makeMesh(bootGeo, armorDarkMat, 1.0, 1.0, 1.85, 0, -0.39, 0.045);
    knee.add(boot);
    hip.add(knee);
    return { hip, knee };
  };
  const leftLegRig = makeLeg(-1);
  const rightLegRig = makeLeg(1);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  bodyPivot.add(leftLeg, rightLeg);

  const beltRing = makeMesh(sharedGeos.torusGeo, trimMat, 0.36, 0.28, 0.36, 0, 0.03, 0);
  beltRing.rotation.x = Math.PI / 2;
  pelvisGroup.add(beltRing);
  torsoPivot.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.12, 0.16, 0.08, 0, 0.42, 0.18));

  const shoulderX = isHeavyArmor ? 0.25 : 0.22;
  for (const side of [-1, 1] as const) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * shoulderX, 0.56, 0);
    pGroup.rotation.z = -side * 0.3;
    pGroup.add(makeMesh(sharedGeos.pauldronGeo, armorMat, 0.52, 0.52, 0.56));
    torsoPivot.add(pGroup);
  }

  const cape = new THREE.Group();
  cape.position.set(0, 0.58, -0.16);
  const capeMesh = makeMesh(sharedGeos.capeGeo, clothMat, 0.92, 1.0, 1.0, 0, 0, -0.02);
  capeMesh.rotation.x = 0.16;
  cape.add(capeMesh);
  torsoPivot.add(cape);

  // Full Anatomical Sculpted Head + 3D Lips + Jaw + Blinking Eyes + Brows + Ears
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.015);
  const skullGeo = trackGeo(
    createSculptedHumanHeadGeo({
      width: 0.102,
      height: 0.128,
      depth: 0.11,
      jawWidth: isFemale ? 0.78 : 0.94,
      cheekHollow: isFemale ? 0.24 : 0.34,
      browProminence: isFemale ? 0.88 : 1.12,
      noseProminence: 1.04,
      isMobileEco: false,
    })
  );
  head.add(makeMesh(skullGeo, skinMat, 1, 1, 1, 0, 0.055, 0.008));

  const faceRig = buildDetailedHumanEyesAndEars(head, {
    eyeOffsetX: 0.036,
    eyeOffsetY: 0.07,
    eyeOffsetZ: 0.108,
    eyeScale: 1.0,
    irisColor: pal.iris,
    browColor: pal.hair,
    headCenterY: 0.055,
    headCenterZ: 0.008,
    headWidth: 0.102,
    headHeight: 0.128,
    headDepth: 0.11,
    skinMat,
    trackGeo,
    trackMat,
    includeEyelashes: isFemale,
    elvenEars: isFemale,
    skinPreset: pal.skinPreset,
  });

  if (heroId === 'lunara' || heroId === 'morvan') {
    head.add(makeMesh(sharedGeos.hoodGeo, clothMat, 0.96, 1.0, 1.04, 0, 0.02, -0.02));
  } else {
    const hairMat = stdMat(pal.hair, 0.72, 0.08);
    // Sculpted cranial hair crown + layered tapered hair locks (eliminates raw SphereGeometry dome)
    const hairCrownGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.005, 0.128),
          new THREE.Vector2(0.065, 0.118),
          new THREE.Vector2(0.098, 0.088),
          new THREE.Vector2(0.106, 0.035),
          new THREE.Vector2(0.094, -0.02),
        ],
        18
      )
    );
    const hairCrown = makeMesh(hairCrownGeo, hairMat, 0.98, 1.0, 1.08, 0, 0.055, -0.008);
    head.add(hairCrown);
    const lockOffsets = [-0.048, -0.018, 0.018, 0.048];
    for (let li = 0; li < lockOffsets.length; li++) {
      const lx = lockOffsets[li];
      const lockGeo = trackGeo(
        createTaperedHairLockGeo(
          [
            new THREE.Vector3(lx * 0.7, 0.155, 0.02),
            new THREE.Vector3(lx * 0.95, 0.135, -0.045),
            new THREE.Vector3(lx * 1.12, 0.055, -0.105),
            new THREE.Vector3(lx * 1.04, -0.025, -0.118),
          ],
          0.034,
          0.018,
          8
        )
      );
      head.add(makeMesh(lockGeo, hairMat, 1, 1, 1));
    }
  }
  torsoPivot.add(head);

  // Articulated 2-Segment Arms & 5-Finger Hands
  const upperArmGeo = trackGeo(
    createAnatomicalLimbGeo('upper_arm', { length: 0.28, radiusTop: 0.062, radiusMid: 0.054, radiusBot: 0.044 })
  );
  const forearmGeo = trackGeo(
    createAnatomicalLimbGeo('forearm', { length: 0.28, radiusTop: 0.052, radiusMid: 0.046, radiusBot: 0.034 })
  );
  const elbowJointGeo = trackGeo(createAnatomicalJointBridgeGeo(0.042));

  const buildArm = (xSign: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(xSign * (shoulderX + 0.02), 0.52, 0);
    arm.add(makeMesh(upperArmGeo, armorDarkMat, 1, 1, 1, 0, -0.14, 0));

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.27, 0);
    forearm.add(makeMesh(elbowJointGeo, armorMat, 1, 1, 1, 0, 0, 0));
    forearm.add(makeMesh(forearmGeo, armorMat, 1, 1, 1, 0, -0.14, 0));

    const handRig = buildArticulatedHandRig({
      palmMat: armorMat,
      fingerMat: skinMat,
      knuckleMat: trimMat,
      scale: 0.96,
      side: xSign,
      gripCurl: 0.72,
      trackGeo,
    });
    handRig.group.position.set(0, -0.285, 0.014);
    handRig.group.rotation.x = 0.28;
    forearm.add(handRig.group);

    arm.add(forearm);
    torsoPivot.add(arm);
    return { arm, forearm, handRig };
  };

  const leftArmRig = buildArm(-1);
  const rightArmRig = buildArm(1);
  const leftArm = leftArmRig.arm;
  const rightArm = rightArmRig.arm;
  const leftForearm = leftArmRig.forearm;
  const rightForearm = rightArmRig.forearm;

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.28, 0.08);
  rightForearm.add(weaponPivot);

  const leftWeaponPivot = new THREE.Group();
  leftWeaponPivot.position.set(0, -0.28, 0.08);
  leftForearm.add(leftWeaponPivot);

  const weaponAnchors: THREE.Object3D[] = [weaponPivot];
  let orbMesh: THREE.Object3D | undefined;

  if (heroId === 'kael') {
    const sculptedHiltGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.052, -0.19),
          new THREE.Vector2(0.032, -0.14),
          new THREE.Vector2(0.028, 0),
          new THREE.Vector2(0.038, 0.15),
          new THREE.Vector2(0.048, 0.17),
        ],
        12
      )
    );
    const grip = makeMesh(sculptedHiltGeo, darkLeatherMat, 1, 1, 1, 0, 0, 0.08);
    grip.rotation.x = Math.PI / 2;
    const blade = makeMesh(sharedGeos.greatswordBladeGeo, armorMat, 1.15, 1.0, 1.08, 0, 0, 1.02);
    weaponPivot.add(grip, blade);
  } else if (heroId === 'lunara') {
    const bowGroup = new THREE.Group();
    bowGroup.add(makeMesh(sharedGeos.bowGeo, trimMat, 1, 1, 1, 0, 0, 0));
    leftWeaponPivot.add(bowGroup);
    weaponAnchors.push(leftWeaponPivot);
  } else if (heroId === 'morvan') {
    const shaft = makeMesh(sharedGeos.staffGeo, darkLeatherMat, 1.0, 1.05, 1.0, 0, 0, 0.18);
    shaft.rotation.x = 0.22;
    const orbGroup = new THREE.Group();
    orbGroup.position.set(0, 1.44, 0.5);
    orbGroup.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.34, 0.4, 0.34, 0, 0, 0));
    orbMesh = orbGroup;
    weaponPivot.add(shaft, orbGroup);
  } else if (heroId === 'ryker') {
    weaponPivot.add(makeMesh(sharedGeos.curvedDaggerGeo, glowMat, 1.1, 1.1, 1.12, 0, 0, 0.16));
    leftWeaponPivot.add(makeMesh(sharedGeos.curvedDaggerGeo, glowMat, -1.1, 1.1, 1.12, 0, 0, 0.16));
    weaponAnchors.push(leftWeaponPivot);
  } else {
    const sculptedHaftGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.056, -0.69),
          new THREE.Vector2(0.036, -0.58),
          new THREE.Vector2(0.032, 0),
          new THREE.Vector2(0.044, 0.56),
          new THREE.Vector2(0.058, 0.69),
        ],
        12
      )
    );
    const shaft = makeMesh(sculptedHaftGeo, darkLeatherMat, 1, 1, 1, 0, 0, 0.52);
    shaft.rotation.x = Math.PI / 2;
    const headMesh = makeMesh(sharedGeos.hammerHeadGeo, trimMat, 1.0, 1.0, 1.0, 0, 0, 1.18);
    weaponPivot.add(shaft, headMesh);
  }

  const shieldDome = new THREE.Group();
  shieldDome.position.y = 0.98;
  shieldDome.visible = false;
  const domeGeo = trackGeo(new THREE.SphereGeometry(1.18, 20, 14));
  const domeColor = heroId === 'theron' ? 0xfde047 : 0x38bdf8;
  const domeShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: domeColor,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shieldDome.add(new THREE.Mesh(domeGeo, domeShellMat));
  root.add(shieldDome);

  const applyDynamicLoadout = attachHeroEquipmentVisuals({
    head,
    torsoPivot,
    leftForearm,
    weaponPivot,
    armorMats: [armorMat, armorDarkMat],
    trimMats: [trimMat],
    weaponGlowMats: [glowMat],
    bootTrimMats: [armorDarkMat],
    baseTrimHex: pal.trim,
    baseWeaponGlowHex: pal.glow,
    hasNativeShield: heroId === 'theron',
    trackGeo,
    trackMat,
    castShadows,
  });

  const skeleton: CanonicalHumanoidSkeleton = {
    root,
    bodyPivot,
    pelvisGroup,
    torsoPivot,
    head,
    leftLeg,
    rightLeg,
    leftKnee: leftLegRig.knee,
    rightKnee: rightLegRig.knee,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    weaponPivot,
    leftWeaponPivot,
    weaponAnchors,
    cape,
    orbMesh,
    shieldDome,
    auraRing,
    faceRig,
    leftHandRig: leftArmRig.handRig,
    rightHandRig: rightArmRig.handRig,
  };

  const appearance: HeroAppearanceController = {
    hitFlashMeshes,
    trimMats: [trimMat],
    weaponGlowMats: [glowMat],
    bootTrimMats: [armorDarkMat],
    applyLoadout: applyDynamicLoadout,
    applyHitFlash: (flashCountdown: number) => {
      const flashActive = flashCountdown > 0;
      const flashHex = flashCountdown > 0.04 ? 0xffffff : 0xef4444;
      const flashInt = flashCountdown > 0.04 ? 1.95 : 1.55;
      for (let i = 0; i < hitFlashMeshes.length; i++) {
        const m = hitFlashMeshes[i];
        if (flashActive) {
          m.emissive.setHex(flashHex);
          m.emissiveIntensity = flashInt;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    },
  };

  const animator = new HeroAnimator(heroId, skeleton, appearance);

  const rig: HeroRig3D = {
    root,
    bodyPivot,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponPivot,
    leftWeaponPivot,
    weaponAnchors,
    cape,
    orbMesh,
    shieldDome,
    auraRing,
    hitFlashMeshes,
    faceRig,
    hands: { left: leftArmRig.handRig, right: rightArmRig.handRig },
    specialSpinTimer: 0,
    lastSpecialCooldown: 0,
    deathProgress: 0,
    setShowcaseAction: (action) => animator.setShowcaseAction(action),
    setMountPose: (pose) => animator.setMountPose(pose),
    applyLoadout: (loadout) => appearance.applyLoadout(loadout),
    update: (player, elapsedSec, dt) => {
      animator.update(player, elapsedSec, dt);
      rig.specialSpinTimer = animator.state.specialSpinTimer;
      rig.lastSpecialCooldown = animator.state.lastSpecialCooldown;
      rig.deathProgress = animator.state.deathProgress;
    },
    dispose: () => {
      skinMaps.dispose();
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };

  return rig;
}
