import * as THREE from 'three';
import { HeroId } from '../../types/game';
import type { PlayerEntity } from '../engine';
import type { HeroShowcaseAction } from './kaelAAA';
import { safeDamp, safeFinite } from './graphicsIntegrity';
import { computeBloomEmissiveIntensity } from './materials';
import type { HeroRig3D, MountPoseState } from './models3d';
import { attachHeroEquipmentVisuals, type HeroVisualLoadout } from './realisticAnatomy3d';

export interface CanonicalHumanoidSkeleton {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  pelvisGroup: THREE.Group;
  torsoPivot: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  weaponPivot: THREE.Group;
  leftWeaponPivot: THREE.Group;
  weaponAnchors: THREE.Object3D[];
  cape: THREE.Group;
  orbMesh?: THREE.Object3D;
  shieldDome: THREE.Group;
  auraRing: THREE.Mesh;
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
  skin: number;
}

const UNIVERSAL_HERO_PALETTES: Record<HeroId, HeroPaletteDef> = {
  kael: {
    armor: 0x454e66,
    armorDark: 0x252b3b,
    cloth: 0x991b1b,
    trim: 0xf59e0b,
    glow: 0xfbbf24,
    skin: 0xd9b399,
  },
  lunara: {
    armor: 0x1d3f63,
    armorDark: 0x12263d,
    cloth: 0x411c66,
    trim: 0x38bdf8,
    glow: 0x38bdf8,
    skin: 0xe6c8b0,
  },
  morvan: {
    armor: 0x1f1636,
    armorDark: 0x120d21,
    cloth: 0x581c87,
    trim: 0xc084fc,
    glow: 0xa855f7,
    skin: 0xcabbd0,
  },
  ryker: {
    armor: 0x231b29,
    armorDark: 0x120e17,
    cloth: 0x881337,
    trim: 0xef4444,
    glow: 0xf43f5e,
    skin: 0xd4b5a2,
  },
  theron: {
    armor: 0xe4dfd3,
    armorDark: 0x9b9282,
    cloth: 0x7c2d12,
    trim: 0xf59e0b,
    glow: 0xfde047,
    skin: 0xe0ba9d,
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
      leftArm,
      rightArm,
      weaponPivot,
      cape,
      orbMesh,
      shieldDome,
      auraRing,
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
    const stride = Math.sin(phase) * 0.78 * this.animSpeedRatio;

    let targetLeftLegX = stride;
    let targetRightLegX = -stride;
    let targetLeftLegZ = 0;
    let targetRightLegZ = 0;
    let targetLeftArmX = -stride * 0.62 + breath * 0.055 * idleWeight;
    let targetLeftArmZ = -0.06 * idleWeight;
    let targetRightArmX = stride * 0.62 - breath * 0.055 * idleWeight;
    let targetRightArmY = 0;
    let targetRightArmZ = 0.06 * idleWeight;
    let targetWeaponRotX = 0;
    let targetWeaponRotY = 0;
    let targetTorsoPitch =
      0.16 * this.animSpeedRatio + breath * 0.024 * idleWeight + this.heroRecoilPitch;
    let targetTorsoTwist = Math.sin(phase) * 0.14 * this.animSpeedRatio;
    let targetTorsoRoll = Math.cos(phase) * 0.055 * this.animSpeedRatio;
    let targetBodyY =
      Math.abs(Math.sin(phase)) * 0.135 * this.animSpeedRatio +
      (0.025 + breath * 0.036) * idleWeight;

    const hitSquash = this.heroFlashCountdown > 0 ? 0.07 : 0;
    const breathScaleY = 1 + breath * 0.02 * idleWeight - hitSquash;
    const breathScaleXZ = 1 - breath * 0.01 * idleWeight + hitSquash * 0.85;
    bodyPivot.scale.set(breathScaleXZ, breathScaleY, breathScaleXZ);

    const effectiveSwingTimer =
      player.swingAnimTimer > 0
        ? safeFinite(player.swingAnimTimer, 0)
        : this.state.showcaseAction === 'attack'
          ? ((1 - ((safeElapsed * 2.2) % 1)) * 0.22)
          : 0;

    if (effectiveSwingTimer > 0) {
      const p = Math.max(0, Math.min(1, 1 - effectiveSwingTimer / 0.22));
      const slashEase =
        p < 0.22 ? (p / 0.22) * 0.14 : 0.14 + Math.pow(Math.max(0, (p - 0.22) / 0.78), 0.55) * 0.86;
      if (this.heroId === 'kael' || this.heroId === 'theron') {
        const dir = this.swingParity;
        const sweep = (-1.45 + slashEase * 2.95) * dir;
        targetRightArmX = -1.18 - Math.sin(p * Math.PI) * 0.28;
        targetRightArmY = sweep;
        targetRightArmZ = 0.28 * dir;
        targetWeaponRotX = 0.35 * Math.sin(p * Math.PI);
        targetWeaponRotY = 0.42 * dir * (slashEase - 0.5);
        targetLeftArmX = -0.65;
        targetTorsoTwist = (-0.42 + slashEase * 0.88) * dir;
        targetTorsoPitch += 0.14 * Math.sin(p * Math.PI);
      } else if (this.heroId === 'lunara') {
        const draw = Math.sin(p * Math.PI);
        targetLeftArmX = -1.48;
        targetRightArmX = -1.32 + draw * 0.68;
        targetRightArmY = -0.35 * draw;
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
      targetLeftArmX = -1.25;
      targetLeftArmZ = 0.38;
      targetRightArmX = -0.78;
      targetTorsoPitch = 0.12;
      targetTorsoTwist = 0.36;
    } else if (this.state.showcaseAction === 'victory') {
      targetRightArmX = -2.35;
      targetRightArmZ = 0.35;
      targetLeftArmX = -1.65;
      targetLeftArmZ = -0.35;
      targetBodyY += Math.abs(Math.sin(safeElapsed * 4.2)) * 0.14;
    }

    if (this.state.specialSpinTimer > 0) {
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
    leftArm.rotation.x = safeDamp(leftArm.rotation.x, targetLeftArmX, jointLambda, safeDt, 0);
    leftArm.rotation.z = safeDamp(leftArm.rotation.z, targetLeftArmZ, 16, safeDt, 0);
    rightArm.rotation.x = safeDamp(rightArm.rotation.x, targetRightArmX, jointLambda, safeDt, 0);
    rightArm.rotation.y = safeDamp(rightArm.rotation.y, targetRightArmY, jointLambda, safeDt, 0);
    rightArm.rotation.z = safeDamp(rightArm.rotation.z, targetRightArmZ, jointLambda, safeDt, 0);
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
  const skinMat = stdMat(pal.skin, 0.72, 0.04);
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

  // Hero glowing ground seal ring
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
  pelvisGroup.position.set(0, 0.68, 0);
  bodyPivot.add(pelvisGroup);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.68, 0);
  bodyPivot.add(torsoPivot);

  const makeLeg = (xSign: number) => {
    const leg = new THREE.Group();
    leg.position.set(xSign * 0.19, 0.68, 0);
    leg.add(makeMesh(sharedGeos.limbGeo, darkLeatherMat, 1.05, 1.08, 1.08, 0, -0.26, 0));
    leg.add(makeMesh(sharedGeos.gauntletGeo, armorMat, 0.95, 1.05, 1.05, 0, -0.56, 0));
    leg.add(makeMesh(sharedGeos.sphereGeo, trimMat, 0.2, 0.2, 0.2, 0, -0.27, 0.1));
    leg.add(makeMesh(sharedGeos.sphereGeo, armorDarkMat, 0.24, 0.18, 0.38, 0, -0.6, 0.07));
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  const chestScaleX = heroId === 'theron' ? 1.18 : heroId === 'kael' ? 1.08 : 0.94;
  const chestScaleZ = heroId === 'theron' ? 0.92 : 0.78;
  const cuirass = makeMesh(
    sharedGeos.cuirassGeo,
    heroId === 'morvan' ? clothMat : armorMat,
    chestScaleX,
    0.98,
    chestScaleZ,
    0,
    -0.02,
    0
  );
  torsoPivot.add(cuirass);

  const skirtHeight = heroId === 'morvan' ? 0.92 : 0.44;
  const skirtY = heroId === 'morvan' ? -0.62 : -0.28;
  const skirt = makeMesh(
    sharedGeos.skirtGeo,
    heroId === 'kael' || heroId === 'theron' ? clothMat : armorDarkMat,
    chestScaleX * 0.95,
    skirtHeight,
    chestScaleZ * 0.96,
    0,
    skirtY,
    0
  );
  pelvisGroup.add(skirt);

  const beltRing = makeMesh(
    sharedGeos.torusGeo,
    trimMat,
    chestScaleX * 0.62,
    chestScaleZ * 0.56,
    0.42,
    0,
    0.02,
    0
  );
  beltRing.rotation.x = Math.PI / 2;
  pelvisGroup.add(beltRing);
  torsoPivot.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.16, 0.22, 0.12, 0, 0.44, 0.29 * chestScaleZ));
  torsoPivot.add(makeMesh(sharedGeos.torusGeo, trimMat, 0.22, 0.22, 0.22, 0, 0.44, 0.28 * chestScaleZ));

  const pScale = heroId === 'theron' ? 0.66 : heroId === 'kael' ? 0.6 : 0.48;
  const shoulderX = chestScaleX * 0.42 + 0.08;
  for (const side of [-1, 1]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * shoulderX, 0.6, 0);
    pGroup.rotation.z = -side * 0.34;
    pGroup.add(
      makeMesh(sharedGeos.pauldronGeo, heroId === 'theron' ? trimMat : armorMat, pScale, pScale, pScale * 1.1)
    );
    const rim = makeMesh(sharedGeos.torusGeo, trimMat, pScale * 0.92, pScale * 0.92, pScale * 0.45, 0, 0.02, 0);
    rim.rotation.x = Math.PI / 2;
    pGroup.add(rim);
    if (heroId === 'ryker' || heroId === 'morvan') {
      const spk = makeMesh(sharedGeos.coneGeo, trimMat, 0.12, 0.36, 0.12, side * 0.14, 0.26, 0);
      spk.rotation.z = -side * 0.5;
      pGroup.add(spk);
    }
    torsoPivot.add(pGroup);
  }

  const cape = new THREE.Group();
  cape.position.set(0, 0.7, -0.24 * chestScaleZ);
  const capeMesh = makeMesh(sharedGeos.capeGeo, clothMat, chestScaleX * 0.98, 1.0, 1.0, 0, 0, -0.02);
  capeMesh.rotation.x = 0.16;
  cape.add(capeMesh);
  cape.add(makeMesh(sharedGeos.sphereGeo, trimMat, 0.14, 0.14, 0.14, -0.24, -0.02, 0.04));
  cape.add(makeMesh(sharedGeos.sphereGeo, trimMat, 0.14, 0.14, 0.14, 0.24, -0.02, 0.04));
  torsoPivot.add(cape);

  const head = new THREE.Group();
  head.position.set(0, 1.62, 0.02);
  head.add(makeMesh(sharedGeos.sphereGeo, skinMat, 0.4, 0.44, 0.41, 0, 0, 0));

  if (heroId === 'kael') {
    head.add(makeMesh(sharedGeos.helmDomeGeo, armorMat, 1.02, 1.04, 1.06, 0, 0.04, -0.01));
    const visorChin = makeMesh(sharedGeos.helmDomeGeo, armorDarkMat, 0.94, 0.62, 0.98, 0, -0.03, 0.05);
    visorChin.rotation.x = Math.PI * 0.92;
    head.add(visorChin);
    const browTrim = makeMesh(sharedGeos.torusGeo, trimMat, 0.44, 0.42, 0.26, 0, 0.06, 0.02);
    browTrim.rotation.x = Math.PI / 2 - 0.14;
    head.add(browTrim);
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.085, 0.036, 0.06, -0.075, 0.035, 0.235));
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.085, 0.036, 0.06, 0.075, 0.035, 0.235));
    const crest = makeMesh(sharedGeos.curvedDaggerGeo, trimMat, 1.15, 0.72, 0.72, 0, 0.28, -0.22);
    crest.rotation.set(-0.6, Math.PI / 2, 0);
    head.add(crest);
  } else if (heroId === 'lunara') {
    head.add(makeMesh(sharedGeos.hoodGeo, clothMat, 0.92, 0.96, 1.04, 0, 0.06, -0.04));
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.07, 0.038, 0.06, -0.068, 0.03, 0.21));
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.07, 0.038, 0.06, 0.068, 0.03, 0.21));
    const quiverGrp = new THREE.Group();
    quiverGrp.position.set(-0.22, 0.44, -0.28);
    quiverGrp.rotation.z = -0.36;
    quiverGrp.add(makeMesh(sharedGeos.cylGeo, darkLeatherMat, 0.18, 0.64, 0.18, 0, 0, 0));
    for (let a = -1; a <= 1; a++) {
      quiverGrp.add(makeMesh(sharedGeos.cylGeo, trimMat, 0.035, 0.3, 0.035, a * 0.045, 0.38, a * 0.03));
    }
    torsoPivot.add(quiverGrp);
  } else if (heroId === 'morvan') {
    head.add(makeMesh(sharedGeos.hoodGeo, clothMat, 1.0, 1.12, 1.08, 0, 0.08, -0.03));
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.075, 0.042, 0.06, -0.07, 0.02, 0.21));
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.075, 0.042, 0.06, 0.07, 0.02, 0.21));
    const hL = makeMesh(sharedGeos.curvedHornGeo, trimMat, -0.58, 0.58, 0.58, -0.14, 0.16, 0.06);
    const hR = makeMesh(sharedGeos.curvedHornGeo, trimMat, 0.58, 0.58, 0.58, 0.14, 0.16, 0.06);
    head.add(hL, hR);
  } else if (heroId === 'ryker') {
    head.add(makeMesh(sharedGeos.helmDomeGeo, armorMat, 0.96, 0.98, 1.0, 0, 0.04, -0.02));
    const scarf = makeMesh(sharedGeos.torusGeo, clothMat, 0.56, 0.56, 0.9, 0, -0.14, 0.02);
    scarf.rotation.x = Math.PI / 2;
    head.add(scarf);
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.075, 0.038, 0.06, -0.072, 0.04, 0.22));
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.075, 0.038, 0.06, 0.072, 0.04, 0.22));
  } else {
    head.add(makeMesh(sharedGeos.helmDomeGeo, armorMat, 1.04, 1.06, 1.04, 0, 0.04, 0));
    const crown = makeMesh(sharedGeos.torusGeo, trimMat, 0.56, 0.56, 0.56, 0, 0.22, 0);
    crown.rotation.x = Math.PI / 2;
    head.add(crown);
    for (const s of [-1, 1]) {
      const wing = makeMesh(sharedGeos.curvedDaggerGeo, trimMat, s * 0.55, 0.55, 0.55, s * 0.26, 0.14, -0.04);
      wing.rotation.set(-0.5, 0, -s * 0.7);
      head.add(wing);
    }
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.085, 0.042, 0.06, -0.075, 0.05, 0.235));
    head.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.085, 0.042, 0.06, 0.075, 0.05, 0.235));
  }
  bodyPivot.add(head);

  const makeArm = (xSign: number) => {
    const arm = new THREE.Group();
    arm.position.set(xSign * (shoulderX + 0.04), 1.24, 0);
    arm.add(makeMesh(sharedGeos.limbGeo, armorDarkMat, 0.92, 0.94, 0.92, 0, -0.22, 0));
    arm.add(makeMesh(sharedGeos.gauntletGeo, armorMat, 0.84, 0.88, 0.84, 0, -0.48, 0));
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.24, 0);
  leftArm.add(leftForearm);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.46, 0.12);
  rightArm.add(weaponPivot);

  const leftWeaponPivot = new THREE.Group();
  leftWeaponPivot.position.set(0, -0.46, 0.12);
  leftArm.add(leftWeaponPivot);

  const weaponAnchors: THREE.Object3D[] = [weaponPivot];
  let orbMesh: THREE.Object3D | undefined;

  if (heroId === 'kael') {
    const grip = makeMesh(sharedGeos.cylGeo, darkLeatherMat, 0.075, 0.34, 0.075, 0, 0, 0.08);
    grip.rotation.x = Math.PI / 2;
    const pommel = makeMesh(sharedGeos.octaGeo, trimMat, 0.14, 0.14, 0.14, 0, 0, -0.1);
    const guard = makeMesh(sharedGeos.cylGeo, trimMat, 0.09, 0.54, 0.09, 0, 0, 0.26);
    guard.rotation.z = Math.PI / 2;
    const guardTipL = makeMesh(sharedGeos.octaGeo, trimMat, 0.1, 0.09, 0.11, -0.27, 0, 0.27);
    const guardTipR = makeMesh(sharedGeos.octaGeo, trimMat, 0.1, 0.09, 0.11, 0.27, 0, 0.27);
    const guardGem = makeMesh(sharedGeos.octaGeo, glowMat, 0.12, 0.12, 0.12, 0, 0, 0.28);
    const blade = makeMesh(sharedGeos.greatswordBladeGeo, armorMat, 1.15, 1.0, 1.08, 0, 0, 1.02);
    const runeFuller = makeMesh(sharedGeos.greatswordBladeGeo, glowMat, 0.38, 1.12, 0.88, 0, 0, 0.96);
    weaponPivot.add(grip, pommel, guard, guardTipL, guardTipR, guardGem, blade, runeFuller);
  } else if (heroId === 'lunara') {
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.02, 0.08);
    bowGroup.add(makeMesh(sharedGeos.bowGeo, trimMat, 1.0, 1.0, 1.0, 0, 0, 0));
    bowGroup.add(makeMesh(sharedGeos.cylGeo, glowMat, 0.02, 1.38, 0.02, 0, 0, -0.06));
    const arrow = makeMesh(sharedGeos.cylGeo, glowMat, 0.036, 0.96, 0.036, 0, 0, 0.34);
    arrow.rotation.x = Math.PI / 2;
    const arrowTip = makeMesh(sharedGeos.coneGeo, glowMat, 0.09, 0.2, 0.09, 0, 0, 0.84);
    arrowTip.rotation.x = Math.PI / 2;
    bowGroup.add(arrow, arrowTip);
    leftWeaponPivot.add(bowGroup);
    weaponAnchors.push(leftWeaponPivot);
  } else if (heroId === 'morvan') {
    const shaft = makeMesh(sharedGeos.staffGeo, darkLeatherMat, 1.0, 1.05, 1.0, 0, 0, 0.18);
    shaft.rotation.x = 0.22;
    const orbGroup = new THREE.Group();
    orbGroup.position.set(0, 1.44, 0.5);
    orbGroup.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.36, 0.42, 0.36, 0, 0, 0));
    const ringA = makeMesh(sharedGeos.torusGeo, trimMat, 0.44, 0.44, 0.44, 0, 0, 0);
    const ringB = makeMesh(sharedGeos.torusGeo, trimMat, 0.34, 0.34, 0.34, 0, 0, 0);
    ringB.rotation.x = Math.PI / 2;
    orbGroup.add(ringA, ringB);
    orbMesh = orbGroup;
    weaponPivot.add(shaft, orbGroup);
  } else if (heroId === 'ryker') {
    const makeDagger = (mirror: number) => {
      const g = new THREE.Group();
      const grip = makeMesh(sharedGeos.cylGeo, darkLeatherMat, 0.06, 0.24, 0.06, 0, 0, 0.06);
      grip.rotation.x = Math.PI / 2;
      g.add(grip);
      g.add(makeMesh(sharedGeos.octaGeo, trimMat, 0.22, 0.065, 0.08, 0, 0, 0.16));
      g.add(makeMesh(sharedGeos.curvedDaggerGeo, glowMat, mirror * 1.1, 1.1, 1.12, 0, 0, 0.16));
      return g;
    };
    weaponPivot.add(makeDagger(1));
    leftWeaponPivot.add(makeDagger(-1));
    weaponAnchors.push(leftWeaponPivot);
  } else {
    const shaft = makeMesh(sharedGeos.cylGeo, darkLeatherMat, 0.085, 1.38, 0.085, 0, 0, 0.52);
    shaft.rotation.x = Math.PI / 2;
    const headMesh = makeMesh(sharedGeos.hammerHeadGeo, trimMat, 1.0, 1.0, 1.0, 0, 0, 1.18);
    const core = makeMesh(sharedGeos.octaGeo, glowMat, 0.24, 0.24, 0.48, 0, 0, 1.18);
    weaponPivot.add(shaft, headMesh, core);

    const shieldGrp = new THREE.Group();
    shieldGrp.position.set(-0.18, 0.12, 0.12);
    shieldGrp.rotation.y = -0.38;
    shieldGrp.add(makeMesh(sharedGeos.shieldGeo, armorMat, 1.02, 1.04, 1.0));
    shieldGrp.add(makeMesh(sharedGeos.shieldGeo, trimMat, 1.08, 1.08, 0.5, 0, 0, -0.02));
    shieldGrp.add(makeMesh(sharedGeos.octaGeo, glowMat, 0.18, 0.34, 0.12, 0, 0.02, 0.08));
    leftWeaponPivot.add(shieldGrp);
  }

  const shieldDome = new THREE.Group();
  shieldDome.position.y = 0.98;
  shieldDome.visible = false;
  const domeGeo = trackGeo(new THREE.IcosahedronGeometry(1.22, 1));
  const domeInnerGeo = trackGeo(new THREE.SphereGeometry(1.15, 14, 10));
  const domeColor = heroId === 'theron' ? 0xfde047 : 0x38bdf8;
  const domeWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: domeColor,
      transparent: true,
      opacity: 0.34,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const domeShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: domeColor,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shieldDome.add(new THREE.Mesh(domeGeo, domeWireMat), new THREE.Mesh(domeInnerGeo, domeShellMat));
  root.add(shieldDome);

  const helmStyleMap: Record<
    HeroId,
    'warrior_crown' | 'paladin_crown' | 'ranger_circlet' | 'sorcerer_horns' | 'assassin_crest'
  > = {
    kael: 'warrior_crown',
    theron: 'paladin_crown',
    lunara: 'ranger_circlet',
    morvan: 'sorcerer_horns',
    ryker: 'assassin_crest',
  };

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
    helmStyle: helmStyleMap[heroId],
    helmScale: 1.0,
    helmOffsetY: 0.04,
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
    leftArm,
    rightArm,
    leftForearm,
    weaponPivot,
    leftWeaponPivot,
    weaponAnchors,
    cape,
    orbMesh,
    shieldDome,
    auraRing,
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
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };

  return rig;
}
