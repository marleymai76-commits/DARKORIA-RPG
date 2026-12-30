import * as THREE from 'three';
import { DRAGON_EGG_MAP } from '../../data/dragons';
import { BossId, DragonEvolutionStage, DragonId, HeroId, MonsterTypeId } from '../../types/game';
import { CompanionDragonEntity, EnemyEntity, PlayerEntity } from '../engine';
import { computeBloomEmissiveIntensity, ProceduralTexturePack, toWorldSize } from './materials';
import {
  buildKaelAAAHeroRig,
  createKaelPbrTextures,
  HeroShowcaseAction,
  KaelPbrTextures,
} from './kaelAAA';
import {
  buildDistinctDragonAAARig,
  DragonShowcaseAction,
} from './dragonsAAA';
import type {
  FaceRigHandle,
  HandRigHandle,
  HeroVisualLoadout,
} from './realisticAnatomy3d';
import {
  buildLunaraAAAHeroRig,
  createLunaraPbrTextures,
  LunaraPbrTextures,
} from './lunaraAAA';
import {
  buildMorvanAAAHeroRig,
  createMorvanPbrTextures,
  MorvanPbrTextures,
} from './morvanAAA';
import {
  buildRykerAAAHeroRig,
  createRykerPbrTextures,
  RykerPbrTextures,
} from './rykerAAA';
import {
  buildTheronAAAHeroRig,
  createTheronPbrTextures,
  TheronPbrTextures,
} from './theronAAA';
import { EXTERNAL_GLB_ENABLED, glbAssetManager } from './glbAssetManager';
import { attachGlbDragonSupport, getDragonGlbCandidateUrls } from './glbDragonLoader';
import { attachGlbEnemySupport, getEnemyGlbCandidateUrls } from './glbEnemyLoader';
import { attachGlbHeroSupport, getHeroGlbCandidateUrls } from './glbHeroLoader';
import {
  ensureModelManifestSynced,
  isManifestAssetAvailable,
  isModelManifestSynced,
  resolveDragonManifestKey,
} from './modelManifest3d';
import { createCreaturePbrPack, CreaturePbrPack } from './creatureTextures3d';
import { createCreatureGeometryBank, CreatureGeometryBank } from './creatureAnatomy3d';
import { buildRealisticEnemyRig, MonsterMaterialPool } from './monstersAndBossesAAA';
import {
  buildUniversalHeroRig,
  type CanonicalHumanoidSkeleton,
  HeroAnimator,
  type HeroAppearanceController,
} from './universalHeroRig';

export type {
  HeroShowcaseAction,
  DragonShowcaseAction,
  CanonicalHumanoidSkeleton,
  HeroAppearanceController,
};
export { HeroAnimator, buildUniversalHeroRig };

import type { DragonMountPhase } from '../../data/dragonMount';

export interface MountPoseState {
  active: boolean;
  blend: number;
  phase: DragonMountPhase;
  leanPitch: number;
  bankRoll: number;
  isMoving: boolean;
  isBoosting?: boolean;
}

export interface DragonMountCosmeticAppearance {
  saddleId?: string | null;
  armorId?: string | null;
  flightVfxId?: string | null;
  landingVfxId?: string | null;
  riderStyleId?: string | null;
}

export interface HeroRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  weaponPivot: THREE.Object3D;
  leftWeaponPivot?: THREE.Object3D;
  weaponAnchors?: THREE.Object3D[];
  cape?: THREE.Object3D;
  orbMesh?: THREE.Object3D;
  shieldDome: THREE.Group;
  auraRing: THREE.Mesh;
  hitFlashMeshes: THREE.MeshStandardMaterial[];
  faceRig?: FaceRigHandle;
  hands?: {
    left?: HandRigHandle;
    right?: HandRigHandle;
  };
  specialSpinTimer: number;
  lastSpecialCooldown: number;
  deathProgress: number;
  setShowcaseAction?: (action: HeroShowcaseAction) => void;
  setMountPose?: (pose: MountPoseState | null) => void;
  setAlwaysFullBody?: (enabled: boolean) => void;
  applyLoadout?: (loadout: HeroVisualLoadout | null) => void;
  lod?: THREE.LOD;
  update: (player: PlayerEntity, elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

export interface EnemyRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup?: THREE.Object3D;
  headGroup?: THREE.Object3D;
  jawPivot?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftForearm?: THREE.Object3D;
  rightForearm?: THREE.Object3D;
  leftLimb?: THREE.Object3D;
  rightLimb?: THREE.Object3D;
  leftKnee?: THREE.Object3D;
  rightKnee?: THREE.Object3D;
  hindLeftLimb?: THREE.Object3D;
  hindRightLimb?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  leftWingTip?: THREE.Object3D;
  rightWingTip?: THREE.Object3D;
  tailGroup?: THREE.Object3D;
  orbitGroup?: THREE.Object3D;
  secondaryOrbit?: THREE.Object3D;
  accentHex: number;
  coreMaterials: THREE.MeshStandardMaterial[];
  ownedMaterials: THREE.Material[];
  baseEmissives: number[];
  baseEmissiveIntensities: number[];
  lod?: THREE.LOD;
  update: (enemy: EnemyEntity, elapsedSec: number, dt: number) => void;
  setDeathState: (progress: number) => void;
  dispose?: () => void;
}

export interface CompanionDragonRig3D {
  root: THREE.Group;
  bodyPivot?: THREE.Group;
  saddleAnchor?: THREE.Group;
  mouthAnchor?: THREE.Group;
  lod?: THREE.LOD;
  triggerFireBreath?: (durationSec?: number) => void;
  triggerInteract?: () => void;
  setShowcaseAction?: (action: DragonShowcaseAction) => void;
  setAlwaysVisible?: (enabled: boolean) => void;
  applyMountCosmetics?: (appearance: DragonMountCosmeticAppearance | null) => void;
  update: (companion: CompanionDragonEntity, elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

export class ModelFactory3D {
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly castShadows: boolean;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly metalBrushedBump: THREE.CanvasTexture;
  private readonly isMobileEco: boolean;
  private readonly acquiredGlbKeys = new Set<string>();
  private readonly maxAnisotropy: number;
  private readonly isFastMaterialTier: boolean;
  private kaelPbr: KaelPbrTextures | null = null;
  private lunaraPbr: LunaraPbrTextures | null = null;
  private morvanPbr: MorvanPbrTextures | null = null;
  private rykerPbr: RykerPbrTextures | null = null;
  private theronPbr: TheronPbrTextures | null = null;
  private creaturePbr: CreaturePbrPack | null = null;
  private creatureGeos: CreatureGeometryBank | null = null;
  private monsterMaterialPool: MonsterMaterialPool | null = null;

  // Base stylized primitives
  private readonly sphereGeo: THREE.SphereGeometry;
  private readonly cylGeo: THREE.CylinderGeometry;
  private readonly coneGeo: THREE.ConeGeometry;
  private readonly octaGeo: THREE.OctahedronGeometry;
  private readonly torusGeo: THREE.TorusGeometry;
  private readonly shadowPlaneGeo: THREE.PlaneGeometry;

  // Sculpted hero, weapon & creature geometries (shared, zero per-rig GC)
  private readonly cuirassGeo: THREE.LatheGeometry;
  private readonly skirtGeo: THREE.LatheGeometry;
  private readonly pauldronGeo: THREE.LatheGeometry;
  private readonly capeGeo: THREE.ExtrudeGeometry;
  private readonly limbGeo: THREE.CapsuleGeometry;
  private readonly gauntletGeo: THREE.LatheGeometry;
  private readonly helmDomeGeo: THREE.LatheGeometry;
  private readonly hoodGeo: THREE.LatheGeometry;
  private readonly greatswordBladeGeo: THREE.ExtrudeGeometry;
  private readonly curvedDaggerGeo: THREE.ExtrudeGeometry;
  private readonly bowGeo: THREE.TubeGeometry;
  private readonly staffGeo: THREE.TubeGeometry;
  private readonly shieldGeo: THREE.ExtrudeGeometry;
  private readonly hammerHeadGeo: THREE.ExtrudeGeometry;
  private readonly batWingGeo: THREE.ExtrudeGeometry;
  private readonly dragonWingOuterGeo: THREE.ExtrudeGeometry;
  private readonly dragonTorsoGeo: THREE.LatheGeometry;
  private readonly dragonScalePlateGeo: THREE.ExtrudeGeometry;
  private readonly dragonSpineGeo: THREE.ExtrudeGeometry;
  private readonly curvedHornGeo: THREE.TubeGeometry;
  private readonly dragonNeckGeo: THREE.BufferGeometry;
  private readonly tailGeo: THREE.BufferGeometry;
  private readonly scytheBladeGeo: THREE.ExtrudeGeometry;
  private readonly axeBladeGeo: THREE.ExtrudeGeometry;
  private readonly spiderAbdomenGeo: THREE.LatheGeometry;
  private readonly tentacleGeo: THREE.TubeGeometry;
  private readonly serratedDaggerGeo: THREE.ExtrudeGeometry;
  private readonly spikedClubGeo: THREE.LatheGeometry;
  private readonly brokenHelmGeo: THREE.LatheGeometry;
  private readonly rustySwordGeo: THREE.ExtrudeGeometry;
  private readonly roundWoodShieldGeo: THREE.CylinderGeometry;
  private readonly pointedEarGeo: THREE.ExtrudeGeometry;

  constructor(
    textures: ProceduralTexturePack,
    castShadows: boolean,
    isMobileEco = false,
    isFastMaterialTier = isMobileEco
  ) {
    this.castShadows = castShadows;
    this.metalBrushedBump = textures.metalBrushedBump;
    this.isMobileEco = isMobileEco;
    this.isFastMaterialTier = isFastMaterialTier;
    this.maxAnisotropy = Math.max(
      1,
      Math.min(4, textures.metalBrushedBump.anisotropy || 4)
    );

    // Base geometries
    this.sphereGeo = this.trackGeo(new THREE.SphereGeometry(0.5, 12, 10));
    this.cylGeo = this.trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
    this.coneGeo = this.trackGeo(new THREE.ConeGeometry(0.5, 1, 8));
    this.octaGeo = this.trackGeo(new THREE.OctahedronGeometry(0.5, 0));
    this.torusGeo = this.trackGeo(new THREE.TorusGeometry(0.5, 0.048, 8, 24));
    this.shadowPlaneGeo = this.trackGeo(new THREE.PlaneGeometry(2, 2));
    this.shadowPlaneGeo.rotateX(-Math.PI / 2);

    // 1. V-tapered Armored Cuirass (LatheGeometry, heroic silhouette)
    this.cuirassGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.24, 0.02),
          new THREE.Vector2(0.26, 0.18),
          new THREE.Vector2(0.36, 0.45),
          new THREE.Vector2(0.41, 0.68),
          new THREE.Vector2(0.33, 0.78),
          new THREE.Vector2(0.2, 0.82),
        ],
        12
      )
    );

    // 2. Flared Armored Tasset / Robe Skirt (LatheGeometry)
    this.skirtGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.44, 0.0),
          new THREE.Vector2(0.39, 0.25),
          new THREE.Vector2(0.32, 0.52),
          new THREE.Vector2(0.27, 0.74),
        ],
        12
      )
    );

    // 3. Domed Flared Pauldron Shell (LatheGeometry)
    this.pauldronGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.46, 0.0),
          new THREE.Vector2(0.42, 0.14),
          new THREE.Vector2(0.32, 0.28),
          new THREE.Vector2(0.16, 0.36),
          new THREE.Vector2(0.0, 0.39),
        ],
        10
      )
    );

    // 4. Tapered Billowing Hero Cape (ExtrudeGeometry)
    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.28, 0);
    capeShape.lineTo(0.28, 0);
    capeShape.quadraticCurveTo(0.36, -0.5, 0.44, -0.96);
    capeShape.lineTo(0.18, -0.88);
    capeShape.lineTo(0, -1.02);
    capeShape.lineTo(-0.18, -0.88);
    capeShape.lineTo(-0.44, -0.96);
    capeShape.quadraticCurveTo(-0.36, -0.5, -0.28, 0);
    this.capeGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(capeShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.015,
        bevelThickness: 0.015,
      })
    );

    // 5. Smooth Articulated Limb Capsule
    this.limbGeo = this.trackGeo(new THREE.CapsuleGeometry(0.105, 0.36, 4, 8));

    // 6. Flared Gauntlet / Greave Armor Cuff
    this.gauntletGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.11, 0.0),
          new THREE.Vector2(0.135, 0.16),
          new THREE.Vector2(0.155, 0.32),
          new THREE.Vector2(0.115, 0.34),
        ],
        8
      )
    );

    // 7. Contoured Knight Helm Dome
    this.helmDomeGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.24, -0.18),
          new THREE.Vector2(0.27, -0.02),
          new THREE.Vector2(0.26, 0.14),
          new THREE.Vector2(0.18, 0.26),
          new THREE.Vector2(0.0, 0.31),
        ],
        12
      )
    );

    // 8. Draped Ranger / Necromancer Hood Cowl
    this.hoodGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.35, -0.22),
          new THREE.Vector2(0.31, 0.02),
          new THREE.Vector2(0.27, 0.18),
          new THREE.Vector2(0.15, 0.32),
          new THREE.Vector2(0.02, 0.42),
        ],
        10
      )
    );

    // 9. Sculpted Tapered Greatsword Blade (aligned along +Z after rotation)
    const swordShape = new THREE.Shape();
    swordShape.moveTo(-0.085, 0);
    swordShape.lineTo(0.085, 0);
    swordShape.lineTo(0.068, 1.08);
    swordShape.lineTo(0, 1.38);
    swordShape.lineTo(-0.068, 1.08);
    swordShape.closePath();
    this.greatswordBladeGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(swordShape, {
        depth: 0.032,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.018,
        bevelThickness: 0.016,
      })
    );
    this.greatswordBladeGeo.center();
    this.greatswordBladeGeo.rotateX(Math.PI / 2);

    // 10. Wicked Curved Assassin Dagger / Kukri Blade
    const dagShape = new THREE.Shape();
    dagShape.moveTo(-0.035, 0);
    dagShape.lineTo(0.045, 0);
    dagShape.quadraticCurveTo(0.12, 0.34, 0.01, 0.72);
    dagShape.quadraticCurveTo(-0.04, 0.36, -0.035, 0);
    this.curvedDaggerGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(dagShape, {
        depth: 0.02,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.01,
        bevelThickness: 0.01,
      })
    );
    this.curvedDaggerGeo.rotateX(Math.PI / 2);

    // 11. Recurve Elven Longbow
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.72, -0.08),
      new THREE.Vector3(0, 0.44, 0.22),
      new THREE.Vector3(0, 0.0, 0.14),
      new THREE.Vector3(0, -0.44, 0.22),
      new THREE.Vector3(0, -0.72, -0.08),
    ]);
    this.bowGeo = this.trackGeo(new THREE.TubeGeometry(bowCurve, 18, 0.034, 6, false));

    // 12. Twisted Arcane Shadow Staff
    const staffCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.42, 0),
      new THREE.Vector3(0.03, 0.15, 0.02),
      new THREE.Vector3(-0.04, 0.65, -0.02),
      new THREE.Vector3(0.05, 1.12, 0.04),
      new THREE.Vector3(0, 1.38, 0.08),
    ]);
    this.staffGeo = this.trackGeo(new THREE.TubeGeometry(staffCurve, 14, 0.042, 6, false));

    // 13. Gothic Heraldic Heater Shield
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.32, 0.36);
    shieldShape.quadraticCurveTo(0, 0.44, 0.32, 0.36);
    shieldShape.lineTo(0.3, -0.04);
    shieldShape.quadraticCurveTo(0.22, -0.34, 0, -0.46);
    shieldShape.quadraticCurveTo(-0.22, -0.34, -0.3, -0.04);
    shieldShape.closePath();
    this.shieldGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(shieldShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.025,
        bevelThickness: 0.02,
      })
    );
    this.shieldGeo.center();

    // 14. Flanged Holy Warhammer Head
    const hamShape = new THREE.Shape();
    hamShape.moveTo(-0.34, -0.18);
    hamShape.lineTo(-0.24, -0.22);
    hamShape.lineTo(0.24, -0.22);
    hamShape.lineTo(0.34, -0.18);
    hamShape.lineTo(0.34, 0.18);
    hamShape.lineTo(0.24, 0.22);
    hamShape.lineTo(-0.24, 0.22);
    hamShape.lineTo(-0.34, 0.18);
    hamShape.closePath();
    this.hammerHeadGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(hamShape, {
        depth: 0.26,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.03,
        bevelThickness: 0.03,
      })
    );
    this.hammerHeadGeo.center();

    // 15. Scalloped Bat / Dragon Wing Membrane (extends along +X, -Z)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(0.65, 0.48);
    wingShape.lineTo(1.55, 0.38);
    wingShape.lineTo(1.85, -0.18);
    wingShape.quadraticCurveTo(1.38, -0.1, 1.15, -0.58);
    wingShape.quadraticCurveTo(0.84, -0.22, 0.56, -0.68);
    wingShape.quadraticCurveTo(0.3, -0.3, 0, -0.45);
    wingShape.closePath();
    this.batWingGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.014,
        bevelThickness: 0.014,
      })
    );
    this.batWingGeo.rotateX(-Math.PI / 2);

    // 15B. Articulated Outer Dragon Wing Membrane (extends from elbow/wrist outward along +X, -Z)
    const outerWingShape = new THREE.Shape();
    outerWingShape.moveTo(0, 0.24);
    outerWingShape.lineTo(0.88, 0.42);
    outerWingShape.lineTo(1.72, 0.14);
    outerWingShape.lineTo(1.96, -0.34);
    outerWingShape.quadraticCurveTo(1.42, -0.18, 1.12, -0.82);
    outerWingShape.quadraticCurveTo(0.76, -0.36, 0.42, -0.94);
    outerWingShape.quadraticCurveTo(0.18, -0.45, 0, -0.68);
    outerWingShape.closePath();
    this.dragonWingOuterGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(outerWingShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.012,
        bevelThickness: 0.012,
      })
    );
    this.dragonWingOuterGeo.rotateX(-Math.PI / 2);

    // 15C. Sculpted Muscular Dragon Torso (broad deep-chested ribcage tapering to strong haunches)
    this.dragonTorsoGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -1.05),
          new THREE.Vector2(0.36, -0.92),
          new THREE.Vector2(0.56, -0.62),
          new THREE.Vector2(0.52, -0.22),
          new THREE.Vector2(0.68, 0.22),
          new THREE.Vector2(0.76, 0.62),
          new THREE.Vector2(0.62, 0.94),
          new THREE.Vector2(0.38, 1.12),
          new THREE.Vector2(0.0, 1.18),
        ],
        12
      )
    );
    this.dragonTorsoGeo.rotateX(Math.PI / 2);

    // 15D. Overlapping Beveled Armored Dragon Chest Scale Plate
    const scaleShape = new THREE.Shape();
    scaleShape.moveTo(-0.34, 0.14);
    scaleShape.quadraticCurveTo(0, 0.24, 0.34, 0.14);
    scaleShape.lineTo(0.28, -0.1);
    scaleShape.lineTo(0, -0.22);
    scaleShape.lineTo(-0.28, -0.1);
    scaleShape.closePath();
    this.dragonScalePlateGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(scaleShape, {
        depth: 0.085,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.024,
        bevelThickness: 0.022,
      })
    );
    this.dragonScalePlateGeo.center();

    // 15E. Sharp Swept-Back Dorsal Spine Blade (along neck, spine crest & tail)
    const spineShape = new THREE.Shape();
    spineShape.moveTo(-0.08, 0);
    spineShape.lineTo(0.14, 0);
    spineShape.quadraticCurveTo(0.06, 0.34, -0.22, 0.66);
    spineShape.quadraticCurveTo(-0.14, 0.28, -0.08, 0);
    spineShape.closePath();
    this.dragonSpineGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(spineShape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.015,
        bevelThickness: 0.015,
      })
    );
    this.dragonSpineGeo.center();
    this.dragonSpineGeo.rotateY(Math.PI / 2);

    // 16. Swept Curved Demon / Dragon Horn
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.14, 0.24, -0.04),
      new THREE.Vector3(0.26, 0.52, -0.16),
      new THREE.Vector3(0.2, 0.78, -0.28),
    ]);
    this.curvedHornGeo = this.trackGeo(new THREE.TubeGeometry(hornCurve, 10, 0.068, 6, false));

    // Helper for smoothly tapered muscular organic tubes (dragon neck & tail)
    const buildTaperedOrganTube = (
      pts: THREE.Vector3[],
      segs: number,
      rStart: number,
      rEnd: number,
      radSegs: number
    ): THREE.BufferGeometry => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const frames = curve.computeFrenetFrames(segs, false);
      const pos: number[] = [];
      const idx: number[] = [];
      const c = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        curve.getPointAt(u, c);
        const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.85));
        const N = frames.normals[i];
        const B = frames.binormals[i];
        for (let j = 0; j <= radSegs; j++) {
          const a = (j / radSegs) * Math.PI * 2;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          // Slightly taller vertically for muscular ridge silhouette
          pos.push(
            c.x + r * (cos * N.x + sin * B.x),
            c.y + r * (cos * N.y + sin * B.y) * 1.08,
            c.z + r * (cos * N.z + sin * B.z)
          );
        }
      }
      for (let i = 1; i <= segs; i++) {
        for (let j = 1; j <= radSegs; j++) {
          const a = (radSegs + 1) * (i - 1) + (j - 1);
          const b = (radSegs + 1) * i + (j - 1);
          const cc = (radSegs + 1) * i + j;
          const d = (radSegs + 1) * (i - 1) + j;
          idx.push(a, b, d, b, cc, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };

    // 17. Sculpted Muscular S-Curved Tapered Dragon Neck (thick shoulders -> sleek skull base)
    this.dragonNeckGeo = this.trackGeo(
      buildTaperedOrganTube(
        [
          new THREE.Vector3(0, 0.0, 0.0),
          new THREE.Vector3(0, 0.36, 0.38),
          new THREE.Vector3(0, 0.86, 0.56),
          new THREE.Vector3(0, 1.22, 0.94),
        ],
        12,
        0.38,
        0.2,
        9
      )
    );

    // 18. Sinuous Sweeping Tapered Dragon / Demon Tail
    this.tailGeo = this.trackGeo(
      buildTaperedOrganTube(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0.08, -0.1, -0.58),
          new THREE.Vector3(-0.1, -0.02, -1.2),
          new THREE.Vector3(0.06, 0.18, -1.85),
        ],
        12,
        0.24,
        0.045,
        7
      )
    );

    // 19. Crescent Reaper Scythe Blade
    const scytheShape = new THREE.Shape();
    scytheShape.moveTo(0, 0);
    scytheShape.quadraticCurveTo(-0.55, 0.26, -1.18, -0.22);
    scytheShape.quadraticCurveTo(-0.62, 0.04, 0, -0.18);
    scytheShape.closePath();
    this.scytheBladeGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(scytheShape, {
        depth: 0.035,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.015,
        bevelThickness: 0.015,
      })
    );

    // 20. Heavy Bearded Orc Double-Battleaxe Blade
    const axeShape = new THREE.Shape();
    axeShape.moveTo(-0.08, -0.16);
    axeShape.lineTo(0.08, -0.16);
    axeShape.quadraticCurveTo(0.32, -0.34, 0.46, -0.36);
    axeShape.quadraticCurveTo(0.54, 0, 0.46, 0.36);
    axeShape.quadraticCurveTo(0.32, 0.34, 0.08, 0.16);
    axeShape.lineTo(-0.08, 0.16);
    axeShape.quadraticCurveTo(-0.28, 0.32, -0.4, 0.32);
    axeShape.quadraticCurveTo(-0.46, 0, -0.4, -0.32);
    axeShape.quadraticCurveTo(-0.28, -0.32, -0.08, -0.16);
    this.axeBladeGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(axeShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.016,
        bevelThickness: 0.016,
      })
    );
    this.axeBladeGeo.center();

    // 21. Bulbous Teardrop Spider Abdomen
    this.spiderAbdomenGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.32, 0.14),
          new THREE.Vector2(0.54, 0.46),
          new THREE.Vector2(0.46, 0.82),
          new THREE.Vector2(0.22, 1.04),
          new THREE.Vector2(0.0, 1.12),
        ],
        12
      )
    );
    this.spiderAbdomenGeo.rotateX(-Math.PI / 2);

    // 22. Writhing Eldritch Tentacle
    const tentCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.35, -0.18, 0.32),
      new THREE.Vector3(0.68, 0.06, 0.72),
      new THREE.Vector3(0.42, 0.36, 1.05),
    ]);
    this.tentacleGeo = this.trackGeo(new THREE.TubeGeometry(tentCurve, 12, 0.11, 6, false));

    // 23. Jagged Serrated Goblin Dagger (notched spine + wicked curved point)
    const serShape = new THREE.Shape();
    serShape.moveTo(-0.04, 0);
    serShape.lineTo(0.05, 0);
    serShape.lineTo(0.08, 0.14);
    serShape.lineTo(0.045, 0.22);
    serShape.lineTo(0.095, 0.34);
    serShape.lineTo(0.05, 0.42);
    serShape.lineTo(0.085, 0.54);
    serShape.lineTo(0.01, 0.76);
    serShape.quadraticCurveTo(-0.06, 0.4, -0.04, 0);
    this.serratedDaggerGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(serShape, {
        depth: 0.022,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.008,
        bevelThickness: 0.008,
      })
    );
    this.serratedDaggerGeo.rotateX(Math.PI / 2);

    // 24. Gnarled Tapered Wooden War-Club (LatheGeometry)
    this.spikedClubGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.05, 0.04),
          new THREE.Vector2(0.045, 0.26),
          new THREE.Vector2(0.085, 0.48),
          new THREE.Vector2(0.145, 0.72),
          new THREE.Vector2(0.13, 0.88),
          new THREE.Vector2(0.05, 0.96),
          new THREE.Vector2(0.0, 0.98),
        ],
        8
      )
    );
    this.spikedClubGeo.rotateX(Math.PI / 2);

    // 25. Chipped / Broken Undead Iron Helm Dome
    this.brokenHelmGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.27, -0.08),
          new THREE.Vector2(0.29, 0.04),
          new THREE.Vector2(0.26, 0.16),
          new THREE.Vector2(0.16, 0.26),
          new THREE.Vector2(0.0, 0.29),
        ],
        9,
        0.15,
        Math.PI * 1.78
      )
    );

    // 26. Notched Rusted Undead Broadsword Blade
    const rustyShape = new THREE.Shape();
    rustyShape.moveTo(-0.055, 0);
    rustyShape.lineTo(0.055, 0);
    rustyShape.lineTo(0.052, 0.34);
    rustyShape.lineTo(0.024, 0.4);
    rustyShape.lineTo(0.05, 0.46);
    rustyShape.lineTo(0.045, 0.84);
    rustyShape.lineTo(0.0, 1.06);
    rustyShape.lineTo(-0.045, 0.86);
    rustyShape.lineTo(-0.048, 0.62);
    rustyShape.lineTo(-0.02, 0.56);
    rustyShape.lineTo(-0.052, 0.48);
    rustyShape.closePath();
    this.rustySwordGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(rustyShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.01,
        bevelThickness: 0.01,
      })
    );
    this.rustySwordGeo.rotateX(Math.PI / 2);

    // 27. Round Wooden / Iron-Rimmed Shield
    this.roundWoodShieldGeo = this.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 12));
    this.roundWoodShieldGeo.rotateX(Math.PI / 2);

    // 28. Sculpted Swept Pointed Goblin / Orc Ear
    const earShape = new THREE.Shape();
    earShape.moveTo(0, -0.05);
    earShape.lineTo(0.36, 0.1);
    earShape.lineTo(0.24, -0.02);
    earShape.lineTo(0.18, -0.08);
    earShape.lineTo(0, -0.1);
    earShape.closePath();
    this.pointedEarGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(earShape, {
        depth: 0.032,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.01,
        bevelThickness: 0.01,
      })
    );
    this.pointedEarGeo.center();

    this.shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowTexture,
        transparent: true,
        opacity: castShadows ? 0.52 : 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.sharedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.sharedMats.push(m);
    return m;
  }

  private getKaelPbr(): KaelPbrTextures {
    if (!this.kaelPbr) {
      this.kaelPbr = createKaelPbrTextures(
        this.metalBrushedBump.anisotropy || 4,
        this.isMobileEco
      );
    }
    return this.kaelPbr;
  }

  private getLunaraPbr(): LunaraPbrTextures {
    if (!this.lunaraPbr) {
      this.lunaraPbr = createLunaraPbrTextures(
        this.metalBrushedBump.anisotropy || 4,
        this.isMobileEco
      );
    }
    return this.lunaraPbr;
  }

  private getMorvanPbr(): MorvanPbrTextures {
    if (!this.morvanPbr) {
      this.morvanPbr = createMorvanPbrTextures(
        this.metalBrushedBump.anisotropy || 4,
        this.isMobileEco
      );
    }
    return this.morvanPbr;
  }

  private getRykerPbr(): RykerPbrTextures {
    if (!this.rykerPbr) {
      this.rykerPbr = createRykerPbrTextures(
        this.metalBrushedBump.anisotropy || 4,
        this.isMobileEco
      );
    }
    return this.rykerPbr;
  }

  private getTheronPbr(): TheronPbrTextures {
    if (!this.theronPbr) {
      this.theronPbr = createTheronPbrTextures(
        this.metalBrushedBump.anisotropy || 4,
        this.isMobileEco
      );
    }
    return this.theronPbr;
  }

  private getCreaturePbr(): CreaturePbrPack {
    if (!this.creaturePbr) {
      this.creaturePbr = createCreaturePbrPack(
        this.metalBrushedBump.anisotropy || 4,
        this.isMobileEco
      );
    }
    return this.creaturePbr;
  }

  private getCreatureGeos(): CreatureGeometryBank {
    if (!this.creatureGeos) {
      this.creatureGeos = createCreatureGeometryBank(this.isMobileEco);
    }
    return this.creatureGeos;
  }

  public createHeroRig(
    heroId: HeroId,
    visualLoadout?: HeroVisualLoadout | null,
    onGlbReady?: () => void
  ): HeroRig3D {
    let rig: HeroRig3D;
    if (heroId === 'kael') {
      rig = buildKaelAAAHeroRig(
        this.getKaelPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    } else if (heroId === 'lunara') {
      rig = buildLunaraAAAHeroRig(
        this.getLunaraPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    } else if (heroId === 'morvan') {
      rig = buildMorvanAAAHeroRig(
        this.getMorvanPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    } else if (heroId === 'ryker') {
      rig = buildRykerAAAHeroRig(
        this.getRykerPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    } else if (heroId === 'theron') {
      rig = buildTheronAAAHeroRig(
        this.getTheronPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    } else {
      rig = this.createStandardHeroRig(heroId);
    }

    rig.applyLoadout?.(visualLoadout ?? null);

    // Attach Real 3-Tier THREE.LOD (LOD0 full facial/hand/armor detail, LOD1 mid simplified, LOD2 far silhouette + shadow off)
    const heroLod = new THREE.LOD();
    const heroLodMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const heroShadowCasters: THREE.Mesh[] = [];
    rig.bodyPivot.traverse((node) => {
      const m = node as THREE.Mesh;
      if (m.isMesh && m.castShadow) heroShadowCasters.push(m);
    });

    const highLodGroup = new THREE.Group();
    const highRing = new THREE.Mesh(this.torusGeo, heroLodMat);
    highRing.rotation.x = Math.PI / 2;
    highRing.scale.set(1.52, 1.52, 0.35);
    highLodGroup.add(highRing);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const runeDot = new THREE.Mesh(this.octaGeo, heroLodMat);
      runeDot.scale.setScalar(0.11);
      runeDot.position.set(Math.cos(a) * 0.78, 0.04, Math.sin(a) * 0.78);
      highLodGroup.add(runeDot);
    }
    const midLodGroup = new THREE.Group();
    const midRing = new THREE.Mesh(this.torusGeo, heroLodMat);
    midRing.rotation.x = Math.PI / 2;
    midRing.scale.set(1.52, 1.52, 0.25);
    midLodGroup.add(midRing);

    const farLodGroup = new THREE.Group();
    const farRing = new THREE.Mesh(this.torusGeo, heroLodMat);
    farRing.rotation.x = Math.PI / 2;
    farRing.scale.set(1.48, 1.48, 0.2);
    farLodGroup.add(farRing);

    heroLod.addLevel(highLodGroup, 0);
    heroLod.addLevel(midLodGroup, 16);
    heroLod.addLevel(farLodGroup, 30);
    rig.auraRing.add(heroLod);
    rig.lod = heroLod;

    let alwaysFullBody = false;
    let prevHeroLodTier = -1;
    const applyHeroLodState = () => {
      const lvl = heroLod.getCurrentLevel();
      if (lvl === prevHeroLodTier) return;
      prevHeroLodTier = lvl;
      const near = alwaysFullBody || lvl === 0;
      const midOrNear = alwaysFullBody || lvl < 2;
      // Never hide the hero's sculpted body pivot at gameplay camera distances (e.g. portrait Android 34m+, boss/flight zoom)
      rig.bodyPivot.visible = true;
      if (rig.faceRig) {
        rig.faceRig.upperLipMesh.visible = near;
        rig.faceRig.lowerLipMesh.visible = near;
        rig.faceRig.leftUpperLid.visible = near;
        rig.faceRig.rightUpperLid.visible = near;
        rig.faceRig.leftBrow.visible = near;
        rig.faceRig.rightBrow.visible = near;
      }
      if (rig.hands?.left) rig.hands.left.group.visible = near;
      if (rig.hands?.right) rig.hands.right.group.visible = near;
      for (let i = 0; i < heroShadowCasters.length; i++) {
        heroShadowCasters[i].castShadow = this.castShadows && midOrNear;
      }
    };

    rig.setAlwaysFullBody = (enabled: boolean) => {
      alwaysFullBody = enabled;
      prevHeroLodTier = -1;
      applyHeroLodState();
    };

    const rawHeroUpdate = rig.update;
    rig.update = (player, elapsedSec, dt) => {
      applyHeroLodState();
      rawHeroUpdate(player, elapsedSec, dt);
      rig.bodyPivot.visible = true;
    };

    const prevDispose = rig.dispose;
    rig.dispose = () => {
      heroLodMat.dispose();
      prevDispose();
    };

    // Corrida do manifest: na primeira cena ele pode não ter voltado.
    // Só pula o GLB se o manifest JÁ sincronizou e diz indisponível;
    // senão anexa e acquireGlb aguarda o manifest para decidir.
    if (!EXTERNAL_GLB_ENABLED && isModelManifestSynced() && !isManifestAssetAvailable(`hero:${heroId}`)) {
      return rig;
    }
    return attachGlbHeroSupport(
      rig,
      heroId,
      this.castShadows,
      this.acquiredGlbKeys,
      this.maxAnisotropy,
      onGlbReady
    );
  }

  private createStandardHeroRig(heroId: HeroId): HeroRig3D {
    return buildUniversalHeroRig({
      heroId,
      castShadows: this.castShadows,
      metalBrushedBump: this.metalBrushedBump,
      sharedGeos: {
        shadowPlaneGeo: this.shadowPlaneGeo,
        shadowMat: this.shadowMat,
        sphereGeo: this.sphereGeo,
        cylGeo: this.cylGeo,
        coneGeo: this.coneGeo,
        octaGeo: this.octaGeo,
        torusGeo: this.torusGeo,
        cuirassGeo: this.cuirassGeo,
        skirtGeo: this.skirtGeo,
        pauldronGeo: this.pauldronGeo,
        capeGeo: this.capeGeo,
        limbGeo: this.limbGeo,
        gauntletGeo: this.gauntletGeo,
        helmDomeGeo: this.helmDomeGeo,
        hoodGeo: this.hoodGeo,
        greatswordBladeGeo: this.greatswordBladeGeo,
        curvedDaggerGeo: this.curvedDaggerGeo,
        bowGeo: this.bowGeo,
        staffGeo: this.staffGeo,
        shieldGeo: this.shieldGeo,
        hammerHeadGeo: this.hammerHeadGeo,
        curvedHornGeo: this.curvedHornGeo,
      },
    });
  }

  public createEnemyRig(enemy: EnemyEntity): EnemyRig3D {
    if (!this.monsterMaterialPool) {
      this.monsterMaterialPool = new MonsterMaterialPool(this.isFastMaterialTier);
    }
    const baseRig = buildRealisticEnemyRig({
      enemy,
      geos: this.getCreatureGeos(),
      pbr: this.getCreaturePbr(),
      shadowPlaneGeo: this.shadowPlaneGeo,
      shadowMat: this.shadowMat,
      castShadows: this.castShadows,
      isMobileEco: this.isMobileEco,
      isFastMaterialTier: this.isFastMaterialTier,
      materialPool: this.monsterMaterialPool,
    });

    const enemyKey = enemy.kind === 'boss' && enemy.bossId
      ? `boss:${enemy.bossId}`
      : `monster:${enemy.monsterType ?? 'goblin'}`;
    if (!EXTERNAL_GLB_ENABLED && isModelManifestSynced() && !isManifestAssetAvailable(enemyKey)) {
      return baseRig;
    }
    return attachGlbEnemySupport(
      baseRig,
      enemy,
      this.castShadows,
      this.acquiredGlbKeys,
      this.maxAnisotropy
    );
  }

  public async preloadSceneGlbModels(
    heroId: HeroId,
    bossIds: BossId[] = [],
    monsterTypes: MonsterTypeId[] = [],
    dragonId?: DragonId | null,
    evolutionStage: DragonEvolutionStage = 'jovem'
  ): Promise<void> {
    await ensureModelManifestSynced();
    const seen = new Set<string>();
    const items: Array<{ key: string; url: string | string[] }> = [];

    const addItem = (key: string, url: string | string[]) => {
      if (seen.has(key)) return;
      if (!EXTERNAL_GLB_ENABLED && !isManifestAssetAvailable(key)) return;
      seen.add(key);
      items.push({ key, url });
    };

    addItem(`hero:${heroId}`, getHeroGlbCandidateUrls(heroId));
    if (dragonId) {
      const dragonKey = resolveDragonManifestKey(dragonId, evolutionStage);
      addItem(
        dragonKey,
        getDragonGlbCandidateUrls(dragonId, evolutionStage)
      );
    }
    for (let i = 0; i < bossIds.length; i++) {
      const bId = bossIds[i];
      addItem(`boss:${bId}`, getEnemyGlbCandidateUrls({ kind: 'boss', bossId: bId }));
    }
    for (let i = 0; i < monsterTypes.length; i++) {
      const mType = monsterTypes[i];
      addItem(`monster:${mType}`, getEnemyGlbCandidateUrls({ kind: 'monster', monsterType: mType }));
    }

    if (items.length === 0) {
      return;
    }

    return glbAssetManager.preloadGlbBatch(
      items,
      this.acquiredGlbKeys,
      this.maxAnisotropy
    );
  }

  public createCompanionDragonRig(
    dragonId: DragonId | 'kael_guardian' | 'lunara_guardian',
    evolutionStage: DragonEvolutionStage = 'jovem',
    onGlbReady?: () => void
  ): CompanionDragonRig3D {
    const rig = buildDistinctDragonAAARig(
      dragonId,
      this.isMobileEco ? 2 : 4,
      this.shadowPlaneGeo,
      this.shadowMat,
      this.castShadows,
      this.isMobileEco,
      evolutionStage
    );
    const dragonKey = resolveDragonManifestKey(dragonId, evolutionStage);
    if (!EXTERNAL_GLB_ENABLED && isModelManifestSynced() && !isManifestAssetAvailable(dragonKey)) {
      return rig;
    }
    return attachGlbDragonSupport(
      rig,
      dragonId,
      evolutionStage,
      this.castShadows,
      this.acquiredGlbKeys,
      this.maxAnisotropy,
      onGlbReady
    );
  }

  public disposeEnemyRig(rig: EnemyRig3D): void {
    rig.dispose?.();
    // O(N) deterministic cleanup of all per-instance materials; shared geometries & shadowMat remain intact
    for (let i = 0; i < rig.ownedMaterials.length; i++) {
      rig.ownedMaterials[i].dispose();
    }
  }

  public dispose(immediateGlbRelease = false): void {
    glbAssetManager.releaseSceneAssets(this.acquiredGlbKeys, immediateGlbRelease);
    this.kaelPbr?.dispose();
    this.kaelPbr = null;
    this.lunaraPbr?.dispose();
    this.lunaraPbr = null;
    this.morvanPbr?.dispose();
    this.morvanPbr = null;
    this.rykerPbr?.dispose();
    this.rykerPbr = null;
    this.theronPbr?.dispose();
    this.theronPbr = null;
    this.creaturePbr?.dispose();
    this.creaturePbr = null;
    this.creatureGeos?.dispose();
    this.creatureGeos = null;
    this.monsterMaterialPool?.dispose();
    this.monsterMaterialPool = null;
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}
