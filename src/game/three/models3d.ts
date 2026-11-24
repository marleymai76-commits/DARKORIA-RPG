import * as THREE from 'three';
import { DRAGON_EGG_MAP } from '../../data/dragons';
import { BossId, DragonEvolutionStage, DragonId, HeroId, MonsterTypeId } from '../../types/game';
import { CompanionDragonEntity, EnemyEntity, PlayerEntity } from '../engine';
import { computeBloomEmissiveIntensity, ProceduralTexturePack, toWorldSize } from './materials';
import {
  buildCompanionDragonAAARig,
  buildKaelAAAHeroRig,
  createKaelPbrTextures,
  HeroShowcaseAction,
  KaelPbrTextures,
} from './kaelAAA';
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

export type { HeroShowcaseAction };

export interface HeroRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  weaponPivot: THREE.Object3D;
  cape?: THREE.Object3D;
  orbMesh?: THREE.Object3D;
  shieldDome: THREE.Group;
  auraRing: THREE.Mesh;
  hitFlashMeshes: THREE.MeshStandardMaterial[];
  specialSpinTimer: number;
  lastSpecialCooldown: number;
  deathProgress: number;
  setShowcaseAction?: (action: HeroShowcaseAction) => void;
  update: (player: PlayerEntity, elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

export interface EnemyRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup?: THREE.Object3D;
  headGroup?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftLimb?: THREE.Object3D;
  rightLimb?: THREE.Object3D;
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
  update: (enemy: EnemyEntity, elapsedSec: number, dt: number) => void;
  setDeathState: (progress: number) => void;
}

export interface CompanionDragonRig3D {
  root: THREE.Group;
  triggerFireBreath?: (durationSec?: number) => void;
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
  private kaelPbr: KaelPbrTextures | null = null;
  private lunaraPbr: LunaraPbrTextures | null = null;
  private morvanPbr: MorvanPbrTextures | null = null;
  private rykerPbr: RykerPbrTextures | null = null;
  private theronPbr: TheronPbrTextures | null = null;

  // Base stylized primitives
  private readonly boxGeo: THREE.BoxGeometry;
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
  private readonly sculptedJawGeo: THREE.ExtrudeGeometry;

  constructor(textures: ProceduralTexturePack, castShadows: boolean, isMobileEco = false) {
    this.castShadows = castShadows;
    this.metalBrushedBump = textures.metalBrushedBump;
    this.isMobileEco = isMobileEco;

    // Base geometries
    this.boxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    this.sphereGeo = this.trackGeo(new THREE.SphereGeometry(0.5, 12, 10));
    this.cylGeo = this.trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
    this.coneGeo = this.trackGeo(new THREE.ConeGeometry(0.5, 1, 8));
    this.octaGeo = this.trackGeo(new THREE.OctahedronGeometry(0.5, 0));
    this.torusGeo = this.trackGeo(new THREE.TorusGeometry(0.5, 0.085, 7, 20));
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

    // 29. Sculpted Protruding Hunter Jaw / Mandible
    const jawShape = new THREE.Shape();
    jawShape.moveTo(-0.14, 0.06);
    jawShape.lineTo(0.14, 0.06);
    jawShape.lineTo(0.11, -0.1);
    jawShape.quadraticCurveTo(0, -0.14, -0.11, -0.1);
    jawShape.closePath();
    this.sculptedJawGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(jawShape, {
        depth: 0.18,
        bevelEnabled: true,
        bevelSegments: 1,
        steps: 1,
        bevelSize: 0.016,
        bevelThickness: 0.016,
      })
    );
    this.sculptedJawGeo.center();

    this.shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowTexture,
        transparent: true,
        opacity: 0.62,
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

  private makeMesh(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    px = 0,
    py = 0,
    pz = 0
  ): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    m.castShadow = this.castShadows;
    m.receiveShadow = true;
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

  public createHeroRig(heroId: HeroId): HeroRig3D {
    if (heroId === 'kael') {
      return buildKaelAAAHeroRig(
        this.getKaelPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    }
    if (heroId === 'lunara') {
      return buildLunaraAAAHeroRig(
        this.getLunaraPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    }
    if (heroId === 'morvan') {
      return buildMorvanAAAHeroRig(
        this.getMorvanPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    }
    if (heroId === 'ryker') {
      return buildRykerAAAHeroRig(
        this.getRykerPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    }
    if (heroId === 'theron') {
      return buildTheronAAAHeroRig(
        this.getTheronPbr(),
        this.shadowPlaneGeo,
        this.shadowMat,
        this.castShadows,
        this.isMobileEco
      );
    }
    return this.createStandardHeroRig(heroId);
  }

  private createStandardHeroRig(heroId: HeroId): HeroRig3D {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const localMats: THREE.Material[] = [];
    const localGeos: THREE.BufferGeometry[] = [];
    const hitFlashMeshes: THREE.MeshStandardMaterial[] = [];

    const stdMat = (
      color: number,
      roughness: number,
      metalness: number,
      emissive = 0x000000,
      emissiveIntensity = 0,
      brushedMetal = false
    ) => {
      const m = new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive,
        emissiveIntensity,
        bumpMap: brushedMetal ? this.metalBrushedBump : null,
        bumpScale: brushedMetal ? 0.035 : 0,
      });
      localMats.push(m);
      if (emissiveIntensity === 0) hitFlashMeshes.push(m);
      return m;
    };

    const palettes: Record<
      HeroId,
      {
        armor: number;
        armorDark: number;
        cloth: number;
        trim: number;
        glow: number;
        skin: number;
      }
    > = {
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
    const pal = palettes[heroId];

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
      computeBloomEmissiveIntensity(heroGlowCol, 1.52, 2.0, 4.4)
    );

    // Contact shadow disc
    const contactShadow = new THREE.Mesh(this.shadowPlaneGeo, this.shadowMat);
    contactShadow.position.y = 0.02;
    contactShadow.scale.set(0.95, 1, 0.95);
    root.add(contactShadow);

    // Hero glowing ground seal ring (isometric combat clarity)
    const auraGeo = new THREE.RingGeometry(0.7, 0.84, 32);
    auraGeo.rotateX(-Math.PI / 2);
    localGeos.push(auraGeo);
    const auraMat = new THREE.MeshBasicMaterial({
      color: pal.glow,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMats.push(auraMat);
    const auraRing = new THREE.Mesh(auraGeo, auraMat);
    auraRing.position.y = 0.04;
    root.add(auraRing);

    // Proportioned Articulated Legs with Armored Greaves & Knee Guards
    const makeLeg = (xSign: number) => {
      const leg = new THREE.Group();
      leg.position.set(xSign * 0.19, 0.68, 0);
      // Thigh & calf capsule
      leg.add(this.makeMesh(this.limbGeo, darkLeatherMat, 1.05, 1.08, 1.08, 0, -0.26, 0));
      // Flared Armored Greave
      leg.add(this.makeMesh(this.gauntletGeo, armorMat, 0.95, 1.05, 1.05, 0, -0.56, 0));
      // Knee plate
      leg.add(this.makeMesh(this.sphereGeo, trimMat, 0.2, 0.2, 0.2, 0, -0.27, 0.1));
      // Sabaton armored boot
      leg.add(this.makeMesh(this.sphereGeo, armorDarkMat, 0.24, 0.18, 0.38, 0, -0.6, 0.07));
      return leg;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    bodyPivot.add(leftLeg, rightLeg);

    // Sculpted V-Tapered Armored Cuirass + Flared Hip Tassets / Robe Skirt
    const chestScaleX = heroId === 'theron' ? 1.18 : heroId === 'kael' ? 1.08 : 0.94;
    const chestScaleZ = heroId === 'theron' ? 0.92 : 0.78;
    const cuirass = this.makeMesh(
      this.cuirassGeo,
      heroId === 'morvan' ? clothMat : armorMat,
      chestScaleX,
      0.98,
      chestScaleZ,
      0,
      0.66,
      0
    );
    bodyPivot.add(cuirass);

    // Armored hip tassets / flowing battle skirt (extra long for Morvan)
    const skirtHeight = heroId === 'morvan' ? 0.92 : 0.44;
    const skirtY = heroId === 'morvan' ? 0.06 : 0.4;
    const skirt = this.makeMesh(
      this.skirtGeo,
      heroId === 'kael' || heroId === 'theron' ? clothMat : armorDarkMat,
      chestScaleX * 0.95,
      skirtHeight,
      chestScaleZ * 0.96,
      0,
      skirtY,
      0
    );
    bodyPivot.add(skirt);

    // Gilded Belt & Forged Buckle + Glowing Arcane Chest Core
    const beltRing = this.makeMesh(this.torusGeo, trimMat, chestScaleX * 0.62, chestScaleZ * 0.56, 0.42, 0, 0.7, 0);
    beltRing.rotation.x = Math.PI / 2;
    bodyPivot.add(beltRing);
    bodyPivot.add(this.makeMesh(this.octaGeo, glowMat, 0.16, 0.22, 0.12, 0, 1.12, 0.29 * chestScaleZ));
    bodyPivot.add(this.makeMesh(this.torusGeo, trimMat, 0.22, 0.22, 0.22, 0, 1.12, 0.28 * chestScaleZ));

    // Sculpted Domed Pauldrons with Gilded Trim Rims
    const pScale = heroId === 'theron' ? 0.66 : heroId === 'kael' ? 0.6 : 0.48;
    const shoulderX = chestScaleX * 0.42 + 0.08;
    for (const side of [-1, 1]) {
      const pGroup = new THREE.Group();
      pGroup.position.set(side * shoulderX, 1.28, 0);
      pGroup.rotation.z = -side * 0.34;
      pGroup.add(
        this.makeMesh(this.pauldronGeo, heroId === 'theron' ? trimMat : armorMat, pScale, pScale, pScale * 1.1)
      );
      const rim = this.makeMesh(this.torusGeo, trimMat, pScale * 0.92, pScale * 0.92, pScale * 0.45, 0, 0.02, 0);
      rim.rotation.x = Math.PI / 2;
      pGroup.add(rim);
      if (heroId === 'ryker' || heroId === 'morvan') {
        // Sharp stylized pauldron blade/spike
        const spk = this.makeMesh(this.coneGeo, trimMat, 0.12, 0.36, 0.12, side * 0.14, 0.26, 0);
        spk.rotation.z = -side * 0.5;
        pGroup.add(spk);
      }
      bodyPivot.add(pGroup);
    }

    // Flowing Tapered Hero Cape (ExtrudeGeometry)
    const cape = new THREE.Group();
    cape.position.set(0, 1.38, -0.24 * chestScaleZ);
    const capeMesh = this.makeMesh(this.capeGeo, clothMat, chestScaleX * 0.98, 1.0, 1.0, 0, 0, -0.02);
    capeMesh.rotation.x = 0.16;
    cape.add(capeMesh);
    // Cloak clasp at shoulders
    cape.add(this.makeMesh(this.sphereGeo, trimMat, 0.14, 0.14, 0.14, -0.24, -0.02, 0.04));
    cape.add(this.makeMesh(this.sphereGeo, trimMat, 0.14, 0.14, 0.14, 0.24, -0.02, 0.04));
    bodyPivot.add(cape);

    // Sculpted Head + Hero-Specific Helm / Hood / Crown
    const head = new THREE.Group();
    head.position.set(0, 1.62, 0.02);
    head.add(this.makeMesh(this.sphereGeo, skinMat, 0.4, 0.44, 0.41, 0, 0, 0));

    if (heroId === 'kael') {
      // Sculpted Knight Bascinet Helm + Swept Gold Plume Crest + Glowing Visor Slit
      head.add(this.makeMesh(this.helmDomeGeo, armorMat, 1.0, 1.0, 1.05, 0, 0.04, -0.01));
      head.add(this.makeMesh(this.boxGeo, armorDarkMat, 0.42, 0.16, 0.22, 0, -0.04, 0.14));
      head.add(this.makeMesh(this.boxGeo, glowMat, 0.3, 0.055, 0.09, 0, 0.03, 0.24));
      // Curved crest fin
      const crest = this.makeMesh(this.curvedDaggerGeo, trimMat, 1.15, 0.72, 0.72, 0, 0.28, -0.22);
      crest.rotation.set(-0.6, Math.PI / 2, 0);
      head.add(crest);
    } else if (heroId === 'lunara') {
      // Draped Elven Ranger Hood + Glowing Eyes + Arrow Quiver with Feathered Shafts
      head.add(this.makeMesh(this.hoodGeo, clothMat, 0.92, 0.96, 1.04, 0, 0.06, -0.04));
      head.add(this.makeMesh(this.boxGeo, glowMat, 0.24, 0.055, 0.07, 0, 0.03, 0.21));
      // Quiver on back
      const quiverGrp = new THREE.Group();
      quiverGrp.position.set(-0.22, 1.12, -0.28);
      quiverGrp.rotation.z = -0.36;
      quiverGrp.add(this.makeMesh(this.cylGeo, darkLeatherMat, 0.18, 0.64, 0.18, 0, 0, 0));
      for (let a = -1; a <= 1; a++) {
        quiverGrp.add(this.makeMesh(this.cylGeo, trimMat, 0.035, 0.3, 0.035, a * 0.045, 0.38, a * 0.03));
      }
      bodyPivot.add(quiverGrp);
    } else if (heroId === 'morvan') {
      // Deep Shadow Hood + Curved Twin Arcane Horns + Glowing Violet Eyes
      head.add(this.makeMesh(this.hoodGeo, clothMat, 1.0, 1.12, 1.08, 0, 0.08, -0.03));
      head.add(this.makeMesh(this.boxGeo, glowMat, 0.26, 0.06, 0.08, 0, 0.02, 0.21));
      const hL = this.makeMesh(this.curvedHornGeo, trimMat, -0.58, 0.58, 0.58, -0.14, 0.16, 0.06);
      const hR = this.makeMesh(this.curvedHornGeo, trimMat, 0.58, 0.58, 0.58, 0.14, 0.16, 0.06);
      head.add(hL, hR);
    } else if (heroId === 'ryker') {
      // Sleek Shadow Assassin Cowl + Crimson Scarf Mask + Glowing Crimson Eyes
      head.add(this.makeMesh(this.helmDomeGeo, armorMat, 0.96, 0.98, 1.0, 0, 0.04, -0.02));
      const scarf = this.makeMesh(this.torusGeo, clothMat, 0.56, 0.56, 0.9, 0, -0.14, 0.02);
      scarf.rotation.x = Math.PI / 2;
      head.add(scarf);
      head.add(this.makeMesh(this.boxGeo, glowMat, 0.26, 0.055, 0.08, 0, 0.04, 0.22));
    } else {
      // Theron: Crowned Gilded Paladin Greathelm with Radiant Winged Crest
      head.add(this.makeMesh(this.helmDomeGeo, armorMat, 1.04, 1.06, 1.04, 0, 0.04, 0));
      const crown = this.makeMesh(this.torusGeo, trimMat, 0.56, 0.56, 0.56, 0, 0.22, 0);
      crown.rotation.x = Math.PI / 2;
      head.add(crown);
      // Winged helm accents
      for (const s of [-1, 1]) {
        const wing = this.makeMesh(this.curvedDaggerGeo, trimMat, s * 0.55, 0.55, 0.55, s * 0.26, 0.14, -0.04);
        wing.rotation.set(-0.5, 0, -s * 0.7);
        head.add(wing);
      }
      head.add(this.makeMesh(this.boxGeo, glowMat, 0.3, 0.065, 0.09, 0, 0.05, 0.24));
    }
    bodyPivot.add(head);

    // Sculpted Articulated Arms with Flared Gauntlets
    const makeArm = (xSign: number) => {
      const arm = new THREE.Group();
      arm.position.set(xSign * (shoulderX + 0.04), 1.24, 0);
      arm.add(this.makeMesh(this.limbGeo, armorDarkMat, 0.92, 0.94, 0.92, 0, -0.22, 0));
      arm.add(this.makeMesh(this.gauntletGeo, armorMat, 0.84, 0.88, 0.84, 0, -0.48, 0));
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    bodyPivot.add(leftArm, rightArm);

    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0, -0.46, 0.12);
    rightArm.add(weaponPivot);

    let orbMesh: THREE.Object3D | undefined;

    if (heroId === 'kael') {
      // Sculpted Runic Greatsword with Beveled Blade, Winged Crossguard & Molten Core
      const grip = this.makeMesh(this.cylGeo, darkLeatherMat, 0.075, 0.34, 0.075, 0, 0, 0.08);
      grip.rotation.x = Math.PI / 2;
      const pommel = this.makeMesh(this.octaGeo, trimMat, 0.14, 0.14, 0.14, 0, 0, -0.1);
      const guard = this.makeMesh(this.boxGeo, trimMat, 0.52, 0.09, 0.11, 0, 0, 0.26);
      const guardGem = this.makeMesh(this.octaGeo, glowMat, 0.12, 0.12, 0.12, 0, 0, 0.28);
      const blade = this.makeMesh(this.greatswordBladeGeo, armorMat, 1.15, 1.0, 1.08, 0, 0, 1.02);
      const runeFuller = this.makeMesh(this.boxGeo, glowMat, 0.048, 0.075, 1.16, 0, 0, 0.94);
      weaponPivot.add(grip, pommel, guard, guardGem, blade, runeFuller);
    } else if (heroId === 'lunara') {
      // Sculpted Recurve Elven Longbow (TubeGeometry) + Luminous String & Energy Arrow
      const bowGroup = new THREE.Group();
      bowGroup.position.set(0, -0.44, 0.2);
      bowGroup.add(this.makeMesh(this.bowGeo, trimMat, 1.0, 1.0, 1.0, 0, 0, 0));
      bowGroup.add(this.makeMesh(this.cylGeo, glowMat, 0.02, 1.38, 0.02, 0, 0, -0.06));
      const arrow = this.makeMesh(this.cylGeo, glowMat, 0.036, 0.96, 0.036, 0, 0, 0.34);
      arrow.rotation.x = Math.PI / 2;
      const arrowTip = this.makeMesh(this.coneGeo, glowMat, 0.09, 0.2, 0.09, 0, 0, 0.84);
      arrowTip.rotation.x = Math.PI / 2;
      bowGroup.add(arrow, arrowTip);
      leftArm.add(bowGroup);
    } else if (heroId === 'morvan') {
      // Twisted Helical Arcane Shadow Staff + Faceted Levitating Orb inside Gold Gyro Rings
      const shaft = this.makeMesh(this.staffGeo, darkLeatherMat, 1.0, 1.05, 1.0, 0, 0, 0.18);
      shaft.rotation.x = 0.22;
      const orbGroup = new THREE.Group();
      orbGroup.position.set(0, 1.44, 0.5);
      orbGroup.add(this.makeMesh(this.octaGeo, glowMat, 0.36, 0.42, 0.36, 0, 0, 0));
      const ringA = this.makeMesh(this.torusGeo, trimMat, 0.44, 0.44, 0.44, 0, 0, 0);
      const ringB = this.makeMesh(this.torusGeo, trimMat, 0.34, 0.34, 0.34, 0, 0, 0);
      ringB.rotation.x = Math.PI / 2;
      orbGroup.add(ringA, ringB);
      orbMesh = orbGroup;
      weaponPivot.add(shaft, orbGroup);
    } else if (heroId === 'ryker') {
      // Twin Curved Crimson Kukri Assassin Daggers (both hands)
      const makeDagger = (mirror: number) => {
        const g = new THREE.Group();
        const grip = this.makeMesh(this.cylGeo, darkLeatherMat, 0.06, 0.24, 0.06, 0, 0, 0.06);
        grip.rotation.x = Math.PI / 2;
        g.add(grip);
        g.add(this.makeMesh(this.boxGeo, trimMat, 0.22, 0.06, 0.07, 0, 0, 0.16));
        g.add(this.makeMesh(this.curvedDaggerGeo, glowMat, mirror * 1.1, 1.1, 1.12, 0, 0, 0.16));
        return g;
      };
      weaponPivot.add(makeDagger(1));
      const offHand = makeDagger(-1);
      offHand.position.set(0, -0.46, 0.12);
      leftArm.add(offHand);
    } else {
      // Theron: Ornate Winged Holy Warhammer + Sculpted Gothic Heater Shield
      const shaft = this.makeMesh(this.cylGeo, darkLeatherMat, 0.085, 1.38, 0.085, 0, 0, 0.52);
      shaft.rotation.x = Math.PI / 2;
      const headMesh = this.makeMesh(this.hammerHeadGeo, trimMat, 1.0, 1.0, 1.0, 0, 0, 1.18);
      const core = this.makeMesh(this.octaGeo, glowMat, 0.24, 0.24, 0.48, 0, 0, 1.18);
      weaponPivot.add(shaft, headMesh, core);

      const shieldGrp = new THREE.Group();
      shieldGrp.position.set(-0.18, -0.34, 0.24);
      shieldGrp.rotation.y = -0.38;
      shieldGrp.add(this.makeMesh(this.shieldGeo, armorMat, 1.02, 1.04, 1.0));
      shieldGrp.add(this.makeMesh(this.shieldGeo, trimMat, 1.08, 1.08, 0.5, 0, 0, -0.02));
      shieldGrp.add(this.makeMesh(this.octaGeo, glowMat, 0.18, 0.34, 0.12, 0, 0.02, 0.08));
      leftArm.add(shieldGrp);
    }

    // Layered Protective Arcane Shield Dome (inner translucent shell + outer rotating lattice)
    const shieldDome = new THREE.Group();
    shieldDome.position.y = 0.98;
    shieldDome.visible = false;
    const domeGeo = new THREE.IcosahedronGeometry(1.22, 1);
    const domeInnerGeo = new THREE.SphereGeometry(1.15, 14, 10);
    localGeos.push(domeGeo, domeInnerGeo);
    const domeColor = heroId === 'theron' ? 0xfde047 : 0x38bdf8;
    const domeWireMat = new THREE.MeshBasicMaterial({
      color: domeColor,
      transparent: true,
      opacity: 0.34,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const domeShellMat = new THREE.MeshBasicMaterial({
      color: domeColor,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    localMats.push(domeWireMat, domeShellMat);
    shieldDome.add(new THREE.Mesh(domeGeo, domeWireMat), new THREE.Mesh(domeInnerGeo, domeShellMat));
    root.add(shieldDome);

    // Procedural animation state for framerate-independent smooth damping & combat feedback
    let animSpeedRatio = 0;
    let prevSwingTimer = 0;
    let swingParity = 1;
    let prevHitFlashTimer = 0;
    let prevHeroHp = -1;
    let heroFlashCountdown = 0; // Crisp 80ms (0.08s) white/red emissive flash
    let heroRecoilZ = 0;
    let heroRecoilPitch = 0;

    const rig: HeroRig3D = {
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
      hitFlashMeshes,
      specialSpinTimer: 0,
      lastSpecialCooldown: 0,
      deathProgress: 0,
      update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
        if (dt <= 0) return;
        const targetYaw = Math.PI / 2 - player.facingAngle;

        if (player.specialCooldown > rig.lastSpecialCooldown + 1.5) {
          rig.specialSpinTimer = 0.52;
        }
        rig.lastSpecialCooldown = player.specialCooldown;
        if (rig.specialSpinTimer > 0) {
          rig.specialSpinTimer = Math.max(0, rig.specialSpinTimer - dt);
        }

        // Detect fresh basic attack to alternate forehand/backhand combo swings
        if (player.swingAnimTimer > prevSwingTimer + 0.004) {
          swingParity = -swingParity;
        }
        prevSwingTimer = player.swingAnimTimer;

        // Detect fresh incoming hit reliably across any FPS (30/60/120Hz) -> 80ms flash & visual knockback
        const heroHitNow =
          (prevHeroHp > 0 && player.hp < prevHeroHp) ||
          player.hitFlashTimer > prevHitFlashTimer + 0.002;
        if (heroHitNow) {
          heroFlashCountdown = 0.08;
          heroRecoilZ = -0.3;
          heroRecoilPitch = -0.24;
        }
        prevHeroHp = player.hp;
        prevHitFlashTimer = player.hitFlashTimer;
        if (heroFlashCountdown > 0) {
          heroFlashCountdown = Math.max(0, heroFlashCountdown - dt);
        }
        heroRecoilZ = THREE.MathUtils.damp(heroRecoilZ, 0, 14, dt);
        heroRecoilPitch = THREE.MathUtils.damp(heroRecoilPitch, 0, 14, dt);

        // Smooth Articulated Hero Death Fall
        if (player.hp <= 0) {
          rig.deathProgress = Math.min(1, rig.deathProgress + dt * 2.2);
          const ease = 1 - Math.pow(1 - rig.deathProgress, 2);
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
          shieldDome.visible = false;
          return;
        }
        rig.deathProgress = 0;
        auraRing.visible = true;

        // Special Spin or Normal Facing
        if (rig.specialSpinTimer > 0 && (heroId === 'kael' || heroId === 'theron')) {
          const spinT = 1 - rig.specialSpinTimer / 0.52;
          // Double fast whirlwind spin for Kael's Fúria da Lâmina, single righteous spin for Theron
          const turns = heroId === 'kael' ? Math.PI * 4 : Math.PI * 2;
          root.rotation.y = targetYaw + spinT * turns;
        } else {
          root.rotation.y = targetYaw;
        }

        // Velocity-proportional normalized run speed (smoothly damped for fluid start/stop inertia)
        const speed = Math.hypot(player.vx, player.vy);
        const refSpeed = Math.max(150, player.moveSpeed);
        const rawSpeedRatio = speed > 8 ? THREE.MathUtils.clamp(speed / refSpeed, 0.15, 1.35) : 0;
        animSpeedRatio = THREE.MathUtils.damp(animSpeedRatio, rawSpeedRatio, 13, dt);
        const moveWeight = Math.min(1, animSpeedRatio);
        const idleWeight = 1 - moveWeight;

        const phase = player.walkPhase;
        const breath = Math.sin(elapsedSec * 2.7);
        const stride = Math.sin(phase) * 0.78 * animSpeedRatio;

        // Target joint poses blending fluid run gait + calm breathing idle
        const targetLeftLegX = stride;
        const targetRightLegX = -stride;
        let targetLeftArmX = -stride * 0.62 + breath * 0.055 * idleWeight;
        let targetLeftArmZ = -0.06 * idleWeight;
        let targetRightArmX = stride * 0.62 - breath * 0.055 * idleWeight;
        let targetRightArmY = 0;
        let targetRightArmZ = 0.06 * idleWeight;
        let targetWeaponRotX = 0;
        let targetWeaponRotY = 0;
        let targetTorsoPitch = 0.16 * animSpeedRatio + breath * 0.024 * idleWeight + heroRecoilPitch;
        let targetTorsoTwist = Math.sin(phase) * 0.14 * animSpeedRatio;
        const targetTorsoRoll = Math.cos(phase) * 0.055 * animSpeedRatio;
        let targetBodyY =
          Math.abs(Math.sin(phase)) * 0.135 * animSpeedRatio +
          (0.025 + breath * 0.036) * idleWeight;

        // Subtle Idle Breathing Expansion + Hit Squash/Stretch
        const hitSquash = heroFlashCountdown > 0 ? 0.07 : 0;
        const breathScaleY = 1 + breath * 0.02 * idleWeight - hitSquash;
        const breathScaleXZ = 1 - breath * 0.01 * idleWeight + hitSquash * 0.85;
        bodyPivot.scale.set(breathScaleXZ, breathScaleY, breathScaleXZ);

        // Dynamic Hero-Specific Basic Attack Animations (Wind-up -> Explosive Strike -> Follow-Through)
        if (player.swingAnimTimer > 0) {
          const p = 1 - player.swingAnimTimer / 0.22;
          // Snappy attack curve: quick acceleration into impact, smooth follow-through
          const slashEase = p < 0.22 ? (p / 0.22) * 0.14 : 0.14 + Math.pow((p - 0.22) / 0.78, 0.55) * 0.86;
          if (heroId === 'kael' || heroId === 'theron') {
            const dir = swingParity;
            const sweep = (-1.45 + slashEase * 2.95) * dir;
            targetRightArmX = -1.18 - Math.sin(p * Math.PI) * 0.28;
            targetRightArmY = sweep;
            targetRightArmZ = 0.28 * dir;
            targetWeaponRotX = 0.35 * Math.sin(p * Math.PI);
            targetWeaponRotY = 0.42 * dir * (slashEase - 0.5);
            targetLeftArmX = -0.65;
            targetTorsoTwist = (-0.42 + slashEase * 0.88) * dir;
            targetTorsoPitch += 0.14 * Math.sin(p * Math.PI);
          } else if (heroId === 'lunara') {
            // Crisp archer stance: torso angles sideways, bow arm locks forward, draw arm pulls & snaps
            const draw = Math.sin(p * Math.PI);
            targetLeftArmX = -1.48;
            targetRightArmX = -1.32 + draw * 0.68;
            targetRightArmY = -0.35 * draw;
            targetTorsoTwist = 0.44 - draw * 0.14;
            targetTorsoPitch += 0.06;
          } else if (heroId === 'morvan') {
            // Arcane staff thrust & channel arc
            const pulse = Math.sin(p * Math.PI);
            targetRightArmX = -1.58 - pulse * 0.44;
            targetRightArmY = -0.22 + slashEase * 0.52;
            targetLeftArmX = -0.98 - pulse * 0.25;
            targetTorsoTwist = -0.32 * pulse;
            targetTorsoPitch += 0.12 * pulse;
          } else {
            // Ryker twin curved dagger cross-flurry
            const alt = Math.sin(p * Math.PI);
            const dir = swingParity;
            targetRightArmX = -1.35 + alt * 1.12 * dir;
            targetRightArmY = 0.42 * dir;
            targetLeftArmX = -1.35 - alt * 1.05 * dir;
            targetTorsoTwist = (slashEase - 0.5) * 0.88 * dir;
            targetTorsoPitch += 0.16;
          }
        }

        // Special Ability Heroic Flourish (Kael extended blade whirlwind stance, Lunara arcane volley lift)
        if (rig.specialSpinTimer > 0) {
          const st = 1 - rig.specialSpinTimer / 0.52;
          targetBodyY += Math.sin(st * Math.PI) * 0.44;
          if (heroId === 'kael') {
            targetRightArmX = -1.42;
            targetRightArmY = 0.65;
            targetRightArmZ = 0.85;
            targetLeftArmX = -0.95;
            targetLeftArmZ = -0.55;
            targetTorsoPitch = 0.24;
          } else if (heroId === 'lunara') {
            targetLeftArmX = -1.72;
            targetRightArmX = -1.52;
            targetTorsoPitch = -0.14;
          }
        }

        // Apply framerate-independent exponential damping to all articulated hero joints
        const jointLambda = player.swingAnimTimer > 0 ? 28 : 16;
        leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, targetLeftLegX, 18, dt);
        rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, targetRightLegX, 18, dt);
        leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, jointLambda, dt);
        leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 16, dt);
        rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, jointLambda, dt);
        rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRightArmY, jointLambda, dt);
        rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, jointLambda, dt);
        weaponPivot.rotation.x = THREE.MathUtils.damp(weaponPivot.rotation.x, targetWeaponRotX, 24, dt);
        weaponPivot.rotation.y = THREE.MathUtils.damp(weaponPivot.rotation.y, targetWeaponRotY, 24, dt);

        bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, targetBodyY, 18, dt);
        bodyPivot.position.z = heroRecoilZ;
        bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, targetTorsoPitch, 18, dt);
        bodyPivot.rotation.y = THREE.MathUtils.damp(bodyPivot.rotation.y, targetTorsoTwist, 18, dt);
        bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, targetTorsoRoll, 16, dt);

        // Counter-stabilize head toward facing direction + calm idle scan
        const targetHeadY = -bodyPivot.rotation.y * 0.68 + Math.sin(elapsedSec * 1.45) * 0.08 * idleWeight;
        const targetHeadX = -bodyPivot.rotation.x * 0.35 + breath * 0.03 * idleWeight;
        head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 14, dt);
        head.rotation.x = THREE.MathUtils.damp(head.rotation.x, targetHeadX, 14, dt);

        if (cape) {
          const targetCapeX =
            (0.28 + animSpeedRatio * 0.28 + Math.sin(phase * 1.5) * 0.14) * moveWeight +
            (0.08 + Math.sin(elapsedSec * 2.3) * 0.05) * idleWeight;
          const targetCapeZ =
            Math.cos(phase) * 0.09 * moveWeight + Math.sin(elapsedSec * 1.7) * 0.03 * idleWeight;
          cape.rotation.x = THREE.MathUtils.damp(cape.rotation.x, targetCapeX, 12, dt);
          cape.rotation.z = THREE.MathUtils.damp(cape.rotation.z, targetCapeZ, 12, dt);
        }

        if (orbMesh) {
          orbMesh.rotation.y = elapsedSec * 2.8;
          orbMesh.rotation.x = elapsedSec * 1.6;
        }

        // Shield Dome
        const shieldOn = player.shieldTimer > 0 || player.invulnerableTimer > 0;
        shieldDome.visible = shieldOn;
        if (shieldOn) {
          shieldDome.rotation.y = elapsedSec * 1.9;
          shieldDome.rotation.x = Math.sin(elapsedSec * 2.4) * 0.25;
          const pulse = 1 + Math.sin(elapsedSec * 8) * 0.03;
          shieldDome.scale.setScalar(pulse);
        }

        auraRing.rotation.z = elapsedSec * 0.65;

        // Crisp 80ms Emissive Hit Flash (0-40ms bright white impact peak -> 40-80ms crimson flash)
        const flashActive = heroFlashCountdown > 0;
        const flashHex = heroFlashCountdown > 0.04 ? 0xffffff : 0xef4444;
        const flashInt = heroFlashCountdown > 0.04 ? 1.95 : 1.55;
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
      dispose: () => {
        localGeos.forEach((g) => g.dispose());
        localMats.forEach((m) => m.dispose());
      },
    };

    return rig;
  }

  public createEnemyRig(enemy: EnemyEntity): EnemyRig3D {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Deterministic per-instance PRNG for organic scale, posture, gear & armor tint variation
    let seed = ((enemy.id * 2654435761) ^ 0x9e3779b9) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const isBoss = enemy.kind === 'boss';
    const radiusM = toWorldSize(enemy.radius);

    // Organic per-instance scale & posture variation (kept tight on bosses so hitboxes stay exact)
    const scaleJitter = isBoss ? 1.0 : 0.91 + rand() * 0.21;
    const widthJitter = isBoss ? 1.0 : 0.94 + rand() * 0.14;
    const baseScaleX = scaleJitter * widthJitter;
    const baseScaleY = scaleJitter * (isBoss ? 1.0 : 0.94 + rand() * 0.14);
    const baseScaleZ = scaleJitter;
    const baseLeanX = isBoss ? 0.0 : (rand() - 0.5) * 0.14;
    const baseCantZ = isBoss ? 0.0 : (rand() - 0.5) * 0.1;
    const variantIdx = Math.floor(rand() * 4);

    // Subtle organic HSL shift per spawned monster so packs never look cloned
    const hueShift = isBoss ? 0 : (rand() - 0.5) * 0.055;
    const satShift = isBoss ? 0 : (rand() - 0.5) * 0.1;
    const lightShift = isBoss ? 0 : (rand() - 0.5) * 0.08;

    const shiftColor = (hex: number, hMul = 1, lMul = 1) =>
      new THREE.Color(hex).offsetHSL(hueShift * hMul, satShift, lightShift * lMul);

    const primaryHex = new THREE.Color(enemy.primaryColor).getHex();
    const accentHex = new THREE.Color(enemy.accentColor).getHex();
    const glowHex = enemy.glowColor ? new THREE.Color(enemy.glowColor).getHex() : accentHex;

    const isMetallicBody =
      enemy.monsterType === 'gargoyle' ||
      enemy.kind === 'boss';

    // Core per-rig PBR materials (all tracked in coreMaterials for synchronized hit-flash & death dissolve)
    const primaryMat = new THREE.MeshStandardMaterial({
      color: shiftColor(primaryHex),
      roughness: isMetallicBody ? 0.46 : 0.72,
      metalness: isMetallicBody ? 0.48 : 0.12,
      bumpMap: isMetallicBody ? this.metalBrushedBump : null,
      bumpScale: isMetallicBody ? 0.032 : 0,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: shiftColor(primaryHex, 0.8, 0.8).multiplyScalar(0.45),
      roughness: 0.82,
      metalness: 0.2,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: shiftColor(0x4a3121, 1.2, 1.3),
      roughness: 0.86,
      metalness: 0.08,
    });
    const rusticIronMat = new THREE.MeshStandardMaterial({
      color: shiftColor(0x565c68, 0.6, 1.4),
      roughness: 0.42,
      metalness: 0.78,
      bumpMap: this.metalBrushedBump,
      bumpScale: 0.04,
    });
    const rustyMetalMat = new THREE.MeshStandardMaterial({
      color: shiftColor(0x6b4532, 0.8, 1.2),
      roughness: 0.58,
      metalness: 0.68,
      bumpMap: this.metalBrushedBump,
      bumpScale: 0.045,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: shiftColor(0x523724, 1.0, 1.2),
      roughness: 0.9,
      metalness: 0.04,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: shiftColor(0xd8cfb8, 0.4, 0.9),
      roughness: 0.74,
      metalness: 0.08,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: shiftColor(accentHex, 0.5, 0.6),
      roughness: 0.34,
      metalness: 0.6,
      emissive: accentHex,
      emissiveIntensity: 0.34,
      bumpMap: this.metalBrushedBump,
      bumpScale: 0.025,
    });

    // Dedicated HDR glowing eyes (goblins alternate fiery yellow/red; undead keep eerie arcane glow)
    // Luminance-calibrated so yellow, crimson, violet & cyan eyes all cross UnrealBloomPass threshold (0.85)
    const finalEyeHex =
      enemy.monsterType === 'goblin'
        ? variantIdx % 2 === 0
          ? 0xfacc15
          : 0xef4444
        : enemy.monsterType === 'orc'
          ? variantIdx % 2 === 0
            ? 0xef4444
            : 0xf97316
          : glowHex;

    const eyeEmissiveCol = new THREE.Color(finalEyeHex).lerp(new THREE.Color(0xffffff), 0.14);
    const eyeBloomIntensity = computeBloomEmissiveIntensity(eyeEmissiveCol, 1.65, 2.35, 4.8);
    const eyeGlowMat = new THREE.MeshStandardMaterial({
      color: finalEyeHex,
      emissive: eyeEmissiveCol,
      emissiveIntensity: eyeBloomIntensity,
      roughness: 0.14,
      metalness: 0.08,
    });

    const coreMaterials = [
      primaryMat,
      darkMat,
      leatherMat,
      rusticIronMat,
      rustyMetalMat,
      woodMat,
      boneMat,
      accentMat,
    ];
    const ownedMaterials: THREE.Material[] = [...coreMaterials, eyeGlowMat];
    const baseEmissives = [0x000000, 0x000000, 0x000000, 0x000000, 0x000000, 0x000000, 0x000000, accentHex];
    const baseEmissiveIntensities = [0, 0, 0, 0, 0, 0, 0, 0.34];

    // Grounded Contact Shadow
    const shadow = new THREE.Mesh(this.shadowPlaneGeo, this.shadowMat);
    shadow.position.y = 0.02;
    shadow.scale.set(radiusM * 1.42 * baseScaleX, 1, radiusM * 1.42 * baseScaleZ);
    root.add(shadow);

    let torsoGroup: THREE.Object3D | undefined;
    let headGroup: THREE.Object3D | undefined;
    let leftArm: THREE.Object3D | undefined;
    let rightArm: THREE.Object3D | undefined;
    let leftLimb: THREE.Object3D | undefined;
    let rightLimb: THREE.Object3D | undefined;
    let hindLeftLimb: THREE.Object3D | undefined;
    let hindRightLimb: THREE.Object3D | undefined;
    let leftWing: THREE.Object3D | undefined;
    let rightWing: THREE.Object3D | undefined;
    let leftWingTip: THREE.Object3D | undefined;
    let rightWingTip: THREE.Object3D | undefined;
    let tailGroup: THREE.Object3D | undefined;
    let orbitGroup: THREE.Object3D | undefined;
    let secondaryOrbit: THREE.Object3D | undefined;
    let defaultTorsoPitch = baseLeanX;
    let defaultLeftArmX = 0;
    let defaultRightArmX = 0;

    if (isBoss) {
      const bossId: BossId = enemy.bossId ?? 'drakor';
      const isDragonBoss = bossId === 'drakor' || bossId === 'pyrox' || bossId === 'solaris';
      const isNecroBoss = bossId === 'malgrath' || bossId === 'umbrax';
      const s = radiusM * 0.96;

      // Imposing Boss Ground Seal (skip torus on winged dragon bosses so silhouette is 100% organic dragon)
      if (!isDragonBoss) {
        const bossRing = new THREE.Mesh(this.torusGeo, eyeGlowMat);
        bossRing.rotation.x = Math.PI / 2;
        bossRing.scale.set(radiusM * 2.2, radiusM * 2.2, 0.42);
        bossRing.position.y = 0.08;
        root.add(bossRing);
      }

      if (isDragonBoss) {
        // DRAKOR / PYROX / SOLARIS: Sculpted Muscular Dragon Torso, Overlapping Chest Scale Plates,
        // Graduated Dorsal Spine Ridge, Horned Skull with Jaw, 4 Clawed Legs & Two-Stage Articulated Wings
        const scalePlateMat = new THREE.MeshStandardMaterial({
          color:
            bossId === 'solaris'
              ? 0x7c5318
              : bossId === 'pyrox'
                ? 0x4b180e
                : 0x3b1219,
          roughness: 0.34,
          metalness: 0.62,
          bumpMap: this.metalBrushedBump,
          bumpScale: 0.036,
        });
        const wingMembraneMat = new THREE.MeshStandardMaterial({
          color: 0x260c14,
          roughness: 0.72,
          metalness: 0.14,
          emissive: 0x450a0a,
          emissiveIntensity: 0.25,
          side: THREE.DoubleSide,
        });
        coreMaterials.push(scalePlateMat, wingMembraneMat);
        ownedMaterials.push(scalePlateMat, wingMembraneMat);
        baseEmissives.push(0x000000, 0x450a0a);
        baseEmissiveIntensities.push(0, 0.25);

        const tg = new THREE.Group();
        tg.position.set(0, 1.18 * s, 0);

        // 1. Sculpted Muscular Barrel Torso & Broad Pectoral Chest (zero torus rings)
        const mainTorso = this.makeMesh(this.dragonTorsoGeo, primaryMat, 1.18 * s, 1.05 * s, 1.24 * s, 0, 0.14 * s, 0.02 * s);
        mainTorso.rotation.x = -0.22;
        tg.add(mainTorso);

        // Muscular shoulder haunch crests & deep pectoral muscles
        for (const side of [-1, 1]) {
          const shMuscle = this.makeMesh(this.sphereGeo, darkMat, 0.78 * s, 0.68 * s, 0.84 * s, side * 0.56 * s, 0.36 * s, 0.42 * s);
          tg.add(shMuscle);
          const hipMuscle = this.makeMesh(this.sphereGeo, darkMat, 0.68 * s, 0.62 * s, 0.78 * s, side * 0.46 * s, 0.02 * s, -0.68 * s);
          tg.add(hipMuscle);
        }

        // 2. 6 Overlapping Armored Chest & Ventral Scale Plates + Subtle Molten Ember Core Seams
        const chestPlates = [
          { y: 0.56, z: 0.96, sx: 1.05, sy: 0.85, rx: -0.58 },
          { y: 0.34, z: 1.08, sx: 1.32, sy: 0.95, rx: -0.34 },
          { y: 0.08, z: 1.02, sx: 1.44, sy: 1.02, rx: -0.14 },
          { y: -0.18, z: 0.82, sx: 1.28, sy: 0.96, rx: 0.22 },
          { y: -0.34, z: 0.46, sx: 1.12, sy: 0.88, rx: 0.62 },
          { y: -0.4, z: 0.06, sx: 0.96, sy: 0.82, rx: 0.92 },
        ];
        for (let pIdx = 0; pIdx < chestPlates.length; pIdx++) {
          const cp = chestPlates[pIdx];
          const plate = this.makeMesh(
            this.dragonScalePlateGeo,
            scalePlateMat,
            cp.sx * s,
            cp.sy * s,
            1.1 * s,
            0,
            cp.y * s,
            cp.z * s
          );
          plate.rotation.x = cp.rx;
          tg.add(plate);
          // Subtle molten lava ember glow peeking beneath the upper 3 breastplates
          if (pIdx < 3) {
            const seam = this.makeMesh(
              this.boxGeo,
              eyeGlowMat,
              (cp.sx * 0.44) * s,
              0.055 * s,
              0.07 * s,
              0,
              (cp.y - 0.1) * s,
              (cp.z + 0.04) * s
            );
            tg.add(seam);
          }
        }

        // 3. Tapered Muscular S-Curved Dragon Neck + Overlapping Throat Scales
        const neckMesh = this.makeMesh(this.dragonNeckGeo, primaryMat, 1.18 * s, 1.18 * s, 1.18 * s, 0, 0.36 * s, 0.68 * s);
        tg.add(neckMesh);

        // Throat armored scales running up the underside of the neck
        for (let nIdx = 0; nIdx < 3; nIdx++) {
          const t = nIdx / 2;
          const thScale = this.makeMesh(
            this.dragonScalePlateGeo,
            scalePlateMat,
            (0.76 - t * 0.18) * s,
            0.58 * s,
            0.78 * s,
            0,
            (0.76 + t * 0.48) * s,
            (1.18 + t * 0.36) * s
          );
          thScale.rotation.x = -0.68;
          tg.add(thScale);
        }

        // 4. Graduated Dorsal Spines Running Along Neck Ridge & Back Spine
        const dorsalSpines = [
          // Neck ridge spines
          { y: 1.56, z: 1.38, sc: 0.56, rx: -0.58 },
          { y: 1.32, z: 1.12, sc: 0.68, rx: -0.45 },
          { y: 1.06, z: 0.84, sc: 0.82, rx: -0.32 },
          // Towering shoulder & mid-back spine crest
          { y: 0.88, z: 0.52, sc: 1.05, rx: -0.18 },
          { y: 0.78, z: 0.18, sc: 1.14, rx: -0.1 },
          { y: 0.68, z: -0.18, sc: 1.02, rx: -0.06 },
          { y: 0.56, z: -0.54, sc: 0.88, rx: -0.02 },
          { y: 0.44, z: -0.88, sc: 0.74, rx: 0.04 },
        ];
        for (const sp of dorsalSpines) {
          const spine = this.makeMesh(
            this.dragonSpineGeo,
            accentMat,
            sp.sc * s,
            sp.sc * s,
            sp.sc * s,
            0,
            sp.y * s,
            sp.z * s
          );
          spine.rotation.x = sp.rx;
          tg.add(spine);
        }

        // 5. Fierce Sculpted Horned Dragon Skull + Snout Ridge + Articulated Jaw + Glowing Molten Eyes
        const skullGrp = new THREE.Group();
        skullGrp.position.set(0, 1.72 * s, 1.74 * s);
        skullGrp.add(this.makeMesh(this.sphereGeo, darkMat, 0.86 * s, 0.62 * s, 1.12 * s, 0, 0.08 * s, 0));
        // Armored brow ridges & tapering upper snout
        const snout = this.makeMesh(this.coneGeo, primaryMat, 0.62 * s, 0.96 * s, 0.44 * s, 0, 0.06 * s, 0.72 * s);
        snout.rotation.x = Math.PI / 2;
        skullGrp.add(snout);
        skullGrp.add(this.makeMesh(this.dragonSpineGeo, accentMat, 0.46 * s, 0.42 * s, 0.46 * s, 0, 0.28 * s, 0.48 * s));
        // Lower jaw + molten fiery maw glow + twin fangs
        skullGrp.add(this.makeMesh(this.sculptedJawGeo, darkMat, 1.55 * s, 1.2 * s, 2.15 * s, 0, -0.18 * s, 0.46 * s));
        skullGrp.add(this.makeMesh(this.boxGeo, eyeGlowMat, 0.34 * s, 0.09 * s, 0.52 * s, 0, -0.08 * s, 0.52 * s));
        skullGrp.add(this.makeMesh(this.coneGeo, boneMat, 0.08 * s, 0.22 * s, 0.08 * s, -0.15 * s, -0.08 * s, 0.82 * s));
        skullGrp.add(this.makeMesh(this.coneGeo, boneMat, 0.08 * s, 0.22 * s, 0.08 * s, 0.15 * s, -0.08 * s, 0.82 * s));
        // Fierce glowing molten dragon eyes
        skullGrp.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.19 * s, 0.13 * s, 0.18 * s, -0.26 * s, 0.18 * s, 0.4 * s));
        skullGrp.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.19 * s, 0.13 * s, 0.18 * s, 0.26 * s, 0.18 * s, 0.4 * s));
        // Swept twin obsidian dragon horns + cheek frill spikes
        skullGrp.add(this.makeMesh(this.curvedHornGeo, accentMat, -1.68 * s, 1.55 * s, 1.58 * s, -0.24 * s, 0.26 * s, -0.12 * s));
        skullGrp.add(this.makeMesh(this.curvedHornGeo, accentMat, 1.68 * s, 1.55 * s, 1.58 * s, 0.24 * s, 0.26 * s, -0.12 * s));
        const frillL = this.makeMesh(this.coneGeo, scalePlateMat, 0.16 * s, 0.48 * s, 0.16 * s, -0.44 * s, 0.04 * s, -0.18 * s);
        frillL.rotation.set(-0.6, 0, 0.8);
        const frillR = this.makeMesh(this.coneGeo, scalePlateMat, 0.16 * s, 0.48 * s, 0.16 * s, 0.44 * s, 0.04 * s, -0.18 * s);
        frillR.rotation.set(-0.6, 0, -0.8);
        skullGrp.add(frillL, frillR);
        headGroup = skullGrp;
        tg.add(skullGrp);

        // 6. Articulated Sweeping Dragon Tail with Graduated Dorsal Spines & Barbed Tip
        const tailGrp = new THREE.Group();
        tailGrp.position.set(0, 0.12 * s, -1.02 * s);
        tailGrp.add(this.makeMesh(this.tailGeo, darkMat, 1.55 * s, 1.42 * s, 1.58 * s, 0, 0, 0));
        for (let ts = 0; ts < 5; ts++) {
          const u = (ts + 0.5) / 5;
          const spScale = (0.68 - u * 0.34) * s;
          const tsp = this.makeMesh(
            this.dragonSpineGeo,
            accentMat,
            spScale,
            spScale,
            spScale,
            Math.sin(u * Math.PI * 2) * 0.08 * s,
            (0.18 - u * 0.04) * s,
            -(0.32 + u * 2.1) * s
          );
          tsp.rotation.x = 0.12;
          tailGrp.add(tsp);
        }
        // Barbed obsidian tail spear tip
        const tailBarb = this.makeMesh(this.greatswordBladeGeo, accentMat, 0.55 * s, 0.55 * s, 0.48 * s, 0.08 * s, 0.26 * s, -2.92 * s);
        tailBarb.rotation.y = Math.PI;
        tailGrp.add(tailBarb);
        tailGroup = tailGrp;
        tg.add(tailGrp);

        // 7. Two-Stage Articulated Ribbed Dragon Wings (Shoulder Inner Wing + Elbow/Wrist Outer WingTip)
        const buildDragonWing = (side: -1 | 1) => {
          const innerGrp = new THREE.Group();
          innerGrp.position.set(side * 0.64 * s, 0.66 * s, 0.24 * s);

          // Inner muscular wing arm bone + elbow spur claw + inner membrane
          const armBone = this.makeMesh(this.limbGeo, darkMat, 1.15 * s, 2.35 * s, 1.15 * s, side * 0.62 * s, 0.18 * s, -0.06 * s);
          armBone.rotation.z = -side * 1.32;
          innerGrp.add(armBone);
          innerGrp.add(this.makeMesh(this.batWingGeo, wingMembraneMat, side * 0.92 * s, 1.05 * s, 1.12 * s, 0, 0.04 * s, 0.08 * s));
          // Wing-elbow armored knuckle & sharp thumb claw spur
          innerGrp.add(this.makeMesh(this.sphereGeo, scalePlateMat, 0.28 * s, 0.28 * s, 0.28 * s, side * 1.24 * s, 0.34 * s, 0.06 * s));
          const thumbClaw = this.makeMesh(this.coneGeo, boneMat, 0.11 * s, 0.44 * s, 0.11 * s, side * 1.32 * s, 0.44 * s, 0.24 * s);
          thumbClaw.rotation.set(0.75, 0, -side * 0.3);
          innerGrp.add(thumbClaw);

          // Outer Wing Tip pivoted at the wing elbow for realistic fluid double-joint wingbeats!
          const tipGrp = new THREE.Group();
          tipGrp.position.set(side * 1.24 * s, 0.34 * s, 0.04 * s);
          tipGrp.add(this.makeMesh(this.dragonWingOuterGeo, wingMembraneMat, side * 1.16 * s, 1.1 * s, 1.18 * s, 0, 0, 0));

          // 3 Radiating Wing-Finger Bone Struts across the outer membrane
          const fingerSpecs = [
            { len: 2.15, z: -0.06, ry: -0.18, rz: -1.48 },
            { len: 1.72, z: -0.46, ry: -0.58, rz: -1.52 },
            { len: 1.32, z: -0.82, ry: -0.96, rz: -1.55 },
          ];
          for (const fs of fingerSpecs) {
            const rib = this.makeMesh(
              this.cylGeo,
              accentMat,
              0.085 * s,
              fs.len * s,
              0.085 * s,
              side * (fs.len * 0.46) * s,
              0.05 * s,
              fs.z * s
            );
            rib.rotation.set(0, side * fs.ry, side * fs.rz);
            tipGrp.add(rib);
          }

          innerGrp.add(tipGrp);
          return { innerGrp, tipGrp };
        };

        const builtLeftWing = buildDragonWing(-1);
        leftWing = builtLeftWing.innerGrp;
        leftWingTip = builtLeftWing.tipGrp;
        tg.add(leftWing);

        const builtRightWing = buildDragonWing(1);
        rightWing = builtRightWing.innerGrp;
        rightWingTip = builtRightWing.tipGrp;
        tg.add(rightWing);

        torsoGroup = tg;
        bodyPivot.add(tg);

        // 8. 4 Powerful Clawed Dragon Legs (Forelimbs + Hindlimbs) grounded under torso
        const mkDragonLeg = (xSign: number, zPos: number, isFront: boolean) => {
          const leg = new THREE.Group();
          leg.position.set(xSign * (isFront ? 0.72 : 0.62) * s, 0.92 * s, zPos * s);
          leg.add(this.makeMesh(this.limbGeo, darkMat, 2.0 * s, 1.55 * s, 2.0 * s, 0, -0.34 * s, 0));
          leg.add(this.makeMesh(this.gauntletGeo, scalePlateMat, 1.35 * s, 1.2 * s, 1.35 * s, 0, -0.78 * s, 0.04 * s));
          // 3 sharp obsidian talons
          for (let cl = -1; cl <= 1; cl++) {
            const talon = this.makeMesh(this.coneGeo, boneMat, 0.09 * s, 0.34 * s, 0.09 * s, cl * 0.14 * s, -0.82 * s, 0.28 * s);
            talon.rotation.x = Math.PI * 0.44;
            leg.add(talon);
          }
          return leg;
        };
        leftLimb = mkDragonLeg(-1, 0.54, true);
        rightLimb = mkDragonLeg(1, 0.54, true);
        hindLeftLimb = mkDragonLeg(-1, -0.66, false);
        hindRightLimb = mkDragonLeg(1, -0.66, false);
        bodyPivot.add(leftLimb, rightLimb, hindLeftLimb, hindRightLimb);
      } else if (isNecroBoss) {
        bodyPivot.add(this.makeMesh(this.skirtGeo, primaryMat, 2.2 * s, 2.4 * s, 2.2 * s, 0, 0.15 * s, 0));
        bodyPivot.add(this.makeMesh(this.cuirassGeo, darkMat, 2.0 * s, 1.8 * s, 1.65 * s, 0, 1.45 * s, 0));
        bodyPivot.add(this.makeMesh(this.pauldronGeo, accentMat, 1.5 * s, 1.35 * s, 1.5 * s, -1.05 * s, 2.45 * s, 0));
        bodyPivot.add(this.makeMesh(this.pauldronGeo, accentMat, 1.5 * s, 1.35 * s, 1.5 * s, 1.05 * s, 2.45 * s, 0));
        const lichHead = new THREE.Group();
        lichHead.position.set(0, 3.0 * s, 0);
        lichHead.add(this.makeMesh(this.hoodGeo, darkMat, 1.55 * s, 1.65 * s, 1.65 * s, 0, 0.05 * s, -0.05 * s));
        lichHead.add(this.makeMesh(this.sphereGeo, boneMat, 0.72 * s, 0.8 * s, 0.72 * s, 0, -0.02 * s, 0.16 * s));
        lichHead.add(this.makeMesh(this.boxGeo, eyeGlowMat, 0.44 * s, 0.13 * s, 0.12 * s, 0, 0.02 * s, 0.52 * s));
        const halo = this.makeMesh(this.torusGeo, eyeGlowMat, 1.15 * s, 1.15 * s, 0.7 * s, 0, 0.55 * s, -0.05 * s);
        halo.rotation.x = Math.PI / 2;
        lichHead.add(halo);
        headGroup = lichHead;
        bodyPivot.add(lichHead);

        rightArm = new THREE.Group();
        rightArm.position.set(1.12 * s, 2.25 * s, 0.25 * s);
        rightArm.add(this.makeMesh(this.staffGeo, darkMat, 2.1 * s, 2.15 * s, 2.1 * s, 0, -0.45 * s, 0.2 * s));
        rightArm.add(this.makeMesh(this.scytheBladeGeo, eyeGlowMat, 1.65 * s, 1.65 * s, 1.65 * s, 0, 2.45 * s, 0.35 * s));
        bodyPivot.add(rightArm);

        orbitGroup = new THREE.Group();
        orbitGroup.position.y = 2.15 * s;
        for (let k = 0; k < 5; k++) {
          const a = (k * Math.PI * 2) / 5;
          orbitGroup.add(
            this.makeMesh(this.octaGeo, eyeGlowMat, 0.34 * s, 0.56 * s, 0.34 * s, Math.cos(a) * 1.65 * s, 0, Math.sin(a) * 1.65 * s)
          );
        }
        bodyPivot.add(orbitGroup);
      } else {
        bodyPivot.add(this.makeMesh(this.spiderAbdomenGeo, primaryMat, 2.15 * s, 1.75 * s, 2.0 * s, 0, 1.25 * s, -0.95 * s));
        bodyPivot.add(this.makeMesh(this.cuirassGeo, darkMat, 2.2 * s, 1.7 * s, 1.9 * s, 0, 0.85 * s, 0.45 * s));
        for (let eIdx = -1; eIdx <= 1; eIdx++) {
          bodyPivot.add(
            this.makeMesh(
              this.sphereGeo,
              eyeGlowMat,
              0.26 * s,
              0.26 * s,
              0.26 * s,
              eIdx * 0.36 * s,
              1.68 * s + (eIdx === 0 ? 0.18 * s : 0),
              1.35 * s
            )
          );
        }
        for (let t = 0; t < 4; t++) {
          const side = t % 2 === 0 ? -1 : 1;
          const zOff = t < 2 ? 0.35 * s : -0.35 * s;
          const tent = this.makeMesh(this.tentacleGeo, primaryMat, side * 1.35 * s, 1.25 * s, 1.35 * s, side * 0.72 * s, 0.95 * s, zOff);
          tent.rotation.y = side * (t < 2 ? 0.45 : 1.15);
          bodyPivot.add(tent);
        }
        leftArm = new THREE.Group();
        leftArm.position.set(-1.15 * s, 1.35 * s, 0.65 * s);
        leftArm.add(this.makeMesh(this.limbGeo, darkMat, 2.4 * s, 2.2 * s, 2.4 * s, 0, -0.25 * s, 0.42 * s));
        const clawL = this.makeMesh(this.scytheBladeGeo, eyeGlowMat, 1.25 * s, 1.25 * s, 1.25 * s, 0, -0.25 * s, 1.05 * s);
        clawL.rotation.set(Math.PI / 2, 0, -0.45);
        leftArm.add(clawL);
        bodyPivot.add(leftArm);

        rightArm = new THREE.Group();
        rightArm.position.set(1.15 * s, 1.35 * s, 0.65 * s);
        rightArm.add(this.makeMesh(this.limbGeo, darkMat, 2.4 * s, 2.2 * s, 2.4 * s, 0, -0.25 * s, 0.42 * s));
        const clawR = this.makeMesh(this.scytheBladeGeo, eyeGlowMat, -1.25 * s, 1.25 * s, 1.25 * s, 0, -0.25 * s, 1.05 * s);
        clawR.rotation.set(Math.PI / 2, 0, 0.45);
        rightArm.add(clawR);
        bodyPivot.add(rightArm);

        orbitGroup = new THREE.Group();
        orbitGroup.position.y = 2.45 * s;
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI * 2) / 6;
          orbitGroup.add(
            this.makeMesh(this.octaGeo, eyeGlowMat, 0.32 * s, 0.85 * s, 0.32 * s, Math.cos(a) * 1.15 * s, 0, Math.sin(a) * 1.15 * s)
          );
        }
        bodyPivot.add(orbitGroup);
      }
    } else {
      // 10 Articulated Commercial-Quality Mobile RPG 3D Monsters
      const mType: MonsterTypeId = enemy.monsterType ?? 'goblin';
      const s = Math.max(0.76, radiusM * 1.5);

      if (mType === 'goblin') {
        // 1. GOBLIN HUNTER: Hunched Stalker Posture, Sculpted Jaw & Ears, Glowing Yellow/Red Eyes,
        //    Leather/Iron Vest, Loincloth, Asymmetric Spiked Pauldron & Serrated Dagger or Spiked Club
        defaultTorsoPitch = 0.28 + baseLeanX;

        // Articulated Hunched Legs with Leather Shin Wraps
        const mkGoblinLeg = (xSign: number) => {
          const leg = new THREE.Group();
          leg.position.set(xSign * 0.16 * s, 0.44 * s, -0.02 * s);
          leg.add(this.makeMesh(this.limbGeo, primaryMat, 0.82 * s, 0.72 * s, 0.85 * s, 0, -0.18 * s, 0.03 * s));
          leg.add(this.makeMesh(this.gauntletGeo, leatherMat, 0.74 * s, 0.62 * s, 0.74 * s, 0, -0.4 * s, 0.02 * s));
          leg.add(this.makeMesh(this.sphereGeo, darkMat, 0.16 * s, 0.1 * s, 0.26 * s, 0, -0.42 * s, 0.08 * s));
          return leg;
        };
        leftLimb = mkGoblinLeg(-1);
        rightLimb = mkGoblinLeg(1);
        bodyPivot.add(leftLimb, rightLimb);

        // Articulated Hunched Torso Group (leather vest + rustic iron chest plate + loincloth)
        const tg = new THREE.Group();
        tg.position.set(0, 0.42 * s, 0);
        tg.rotation.x = defaultTorsoPitch;
        tg.add(this.makeMesh(this.cuirassGeo, primaryMat, 0.76 * s, 0.64 * s, 0.68 * s, 0, 0.02 * s, 0));
        // Rustic leather & riveted iron vest overlay
        tg.add(this.makeMesh(this.cuirassGeo, leatherMat, 0.81 * s, 0.56 * s, 0.73 * s, 0, 0.06 * s, 0.01 * s));
        tg.add(this.makeMesh(this.boxGeo, rusticIronMat, 0.34 * s, 0.24 * s, 0.08 * s, 0, 0.34 * s, 0.24 * s));
        // Rope/leather belt & ragged loincloth
        const belt = this.makeMesh(this.torusGeo, leatherMat, 0.56 * s, 0.52 * s, 0.48 * s, 0, 0.06 * s, 0);
        belt.rotation.x = Math.PI / 2;
        tg.add(belt);
        tg.add(this.makeMesh(this.boxGeo, rusticIronMat, 0.12 * s, 0.11 * s, 0.08 * s, 0, 0.06 * s, 0.24 * s));
        tg.add(this.makeMesh(this.skirtGeo, leatherMat, 0.72 * s, 0.34 * s, 0.7 * s, 0, -0.18 * s, 0));

        // Asymmetric Rugged Iron Pauldron (left or right side depending on variant) + Leather Strap on other
        const pauldronSide = variantIdx % 2 === 0 ? -1 : 1;
        const asymPauldron = new THREE.Group();
        asymPauldron.position.set(pauldronSide * 0.34 * s, 0.46 * s, 0);
        asymPauldron.rotation.z = -pauldronSide * 0.42;
        asymPauldron.add(this.makeMesh(this.pauldronGeo, rusticIronMat, 0.58 * s, 0.52 * s, 0.62 * s));
        const pSpike1 = this.makeMesh(this.coneGeo, rustyMetalMat, 0.09 * s, 0.28 * s, 0.09 * s, pauldronSide * 0.08 * s, 0.24 * s, 0.02 * s);
        pSpike1.rotation.z = -pauldronSide * 0.35;
        const pSpike2 = this.makeMesh(this.coneGeo, rustyMetalMat, 0.07 * s, 0.22 * s, 0.07 * s, pauldronSide * 0.16 * s, 0.16 * s, -0.06 * s);
        pSpike2.rotation.z = -pauldronSide * 0.65;
        asymPauldron.add(pSpike1, pSpike2);
        tg.add(asymPauldron);

        // Opposite light leather shoulder guard
        const strapShoulder = this.makeMesh(this.pauldronGeo, leatherMat, 0.36 * s, 0.28 * s, 0.38 * s, -pauldronSide * 0.31 * s, 0.44 * s, 0);
        strapShoulder.rotation.z = pauldronSide * 0.35;
        tg.add(strapShoulder);

        // Sculpted Goblin Head (pivoted forward on hunched neck, distinct brow, jaw, pointed ears & glowing eyes)
        const hg = new THREE.Group();
        hg.position.set(0, 0.62 * s, 0.14 * s);
        hg.rotation.x = -0.16; // Head tilts up to lock onto prey despite hunched spine!
        // Cranium & prominent furrowed brow ridge
        hg.add(this.makeMesh(this.sphereGeo, primaryMat, 0.44 * s, 0.38 * s, 0.46 * s, 0, 0.04 * s, 0));
        hg.add(this.makeMesh(this.boxGeo, darkMat, 0.36 * s, 0.09 * s, 0.18 * s, 0, 0.12 * s, 0.18 * s));
        // Prominent sculpted lower jaw / chin + tiny ivory underbite fangs
        hg.add(this.makeMesh(this.sculptedJawGeo, primaryMat, 1.05 * s, 0.95 * s, 1.05 * s, 0, -0.09 * s, 0.14 * s));
        hg.add(this.makeMesh(this.coneGeo, boneMat, 0.045 * s, 0.11 * s, 0.045 * s, -0.08 * s, -0.03 * s, 0.24 * s));
        hg.add(this.makeMesh(this.coneGeo, boneMat, 0.045 * s, 0.11 * s, 0.045 * s, 0.08 * s, -0.03 * s, 0.24 * s));
        // Hooked goblin nose
        const nose = this.makeMesh(this.coneGeo, primaryMat, 0.13 * s, 0.28 * s, 0.13 * s, 0, 0.02 * s, 0.29 * s);
        nose.rotation.x = Math.PI * 0.56;
        hg.add(nose);
        // Sculpted swept pointed goblin ears (ExtrudeGeometry)
        const earL = this.makeMesh(this.pointedEarGeo, primaryMat, -1.05 * s, 1.05 * s, 1.0 * s, -0.34 * s, 0.08 * s, -0.04 * s);
        earL.rotation.set(0.1, -0.32, 0.26);
        const earR = this.makeMesh(this.pointedEarGeo, primaryMat, 1.05 * s, 1.05 * s, 1.0 * s, 0.34 * s, 0.08 * s, -0.04 * s);
        earR.rotation.set(0.1, 0.32, -0.26);
        hg.add(earL, earR);
        // Bright Glowing Yellow/Red Emissive Hunter Eyes
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.1 * s, 0.075 * s, 0.08 * s, -0.1 * s, 0.07 * s, 0.22 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.1 * s, 0.075 * s, 0.08 * s, 0.1 * s, 0.07 * s, 0.22 * s));
        headGroup = hg;
        tg.add(hg);

        // Articulated Goblin Arms + Serrated Dagger OR Spiked War-Club
        defaultLeftArmX = -0.35;
        defaultRightArmX = -0.55;
        const lArm = new THREE.Group();
        lArm.position.set(-0.34 * s, 0.44 * s, 0.04 * s);
        lArm.add(this.makeMesh(this.limbGeo, primaryMat, 0.72 * s, 0.78 * s, 0.72 * s, 0, -0.19 * s, 0));
        lArm.add(this.makeMesh(this.gauntletGeo, leatherMat, 0.65 * s, 0.52 * s, 0.65 * s, 0, -0.36 * s, 0));
        if (variantIdx === 0 || variantIdx === 2) {
          // Off-hand scrap iron buckler or secondary serrated shiv
          lArm.add(this.makeMesh(this.serratedDaggerGeo, rustyMetalMat, -0.75 * s, 0.75 * s, 0.78 * s, 0, -0.38 * s, 0.08 * s));
        }
        leftArm = lArm;
        tg.add(lArm);

        const rArm = new THREE.Group();
        rArm.position.set(0.34 * s, 0.44 * s, 0.04 * s);
        rArm.add(this.makeMesh(this.limbGeo, primaryMat, 0.72 * s, 0.78 * s, 0.72 * s, 0, -0.19 * s, 0));
        rArm.add(this.makeMesh(this.gauntletGeo, leatherMat, 0.65 * s, 0.52 * s, 0.65 * s, 0, -0.36 * s, 0));

        if (variantIdx % 2 === 0) {
          // Jagged Serrated Goblin Dagger
          const dagGrp = new THREE.Group();
          dagGrp.position.set(0, -0.38 * s, 0.06 * s);
          const grip = this.makeMesh(this.cylGeo, leatherMat, 0.055 * s, 0.22 * s, 0.055 * s, 0, 0, 0.04 * s);
          grip.rotation.x = Math.PI / 2;
          dagGrp.add(grip);
          dagGrp.add(this.makeMesh(this.boxGeo, rusticIronMat, 0.18 * s, 0.05 * s, 0.06 * s, 0, 0, 0.12 * s));
          dagGrp.add(this.makeMesh(this.serratedDaggerGeo, rusticIronMat, 1.02 * s, 1.02 * s, 1.08 * s, 0, 0, 0.14 * s));
          rArm.add(dagGrp);
        } else {
          // Spiked Gnarled Goblin War-Club
          const clubGrp = new THREE.Group();
          clubGrp.position.set(0, -0.38 * s, 0.06 * s);
          clubGrp.add(this.makeMesh(this.spikedClubGeo, woodMat, 0.92 * s, 0.92 * s, 0.96 * s, 0, 0, 0));
          // Rustic iron spikes embedded in club head
          for (let sp = 0; sp < 4; sp++) {
            const a = (sp * Math.PI) / 2;
            const spike = this.makeMesh(
              this.coneGeo,
              rustyMetalMat,
              0.065 * s,
              0.18 * s,
              0.065 * s,
              Math.cos(a) * 0.13 * s,
              Math.sin(a) * 0.13 * s,
              0.68 * s
            );
            spike.rotation.z = a - Math.PI / 2;
            clubGrp.add(spike);
          }
          rArm.add(clubGrp);
        }
        rightArm = rArm;
        tg.add(rArm);

        torsoGroup = tg;
        bodyPivot.add(tg);
      } else if (mType === 'skeleton') {
        // 2. SKELETON WARRIOR: Detailed Ribcage + Spine + Pelvis, Sculpted Skull with Glowing Sockets,
        //    Broken Iron Helm OR Tattered Hood, Wooden/Iron Shield & Notched Rusted Broadsword
        defaultTorsoPitch = 0.08 + baseLeanX;

        // Articulated Bony Legs with Knee Joints & Rusty Greave Straps
        const mkSkelLeg = (xSign: number) => {
          const leg = new THREE.Group();
          leg.position.set(xSign * 0.15 * s, 0.58 * s, 0);
          leg.add(this.makeMesh(this.cylGeo, boneMat, 0.085 * s, 0.56 * s, 0.085 * s, 0, -0.28 * s, 0));
          leg.add(this.makeMesh(this.sphereGeo, boneMat, 0.13 * s, 0.13 * s, 0.13 * s, 0, -0.28 * s, 0.02 * s));
          leg.add(this.makeMesh(this.gauntletGeo, rustyMetalMat, 0.58 * s, 0.58 * s, 0.58 * s, 0, -0.52 * s, 0));
          return leg;
        };
        leftLimb = mkSkelLeg(-1);
        rightLimb = mkSkelLeg(1);
        bodyPivot.add(leftLimb, rightLimb);

        // Articulated Skeletal Torso Group: Pelvis + Spine + Sternum + 4 Detailed Curved Ribs + Clavicles
        const tg = new THREE.Group();
        tg.position.set(0, 0.56 * s, 0);
        tg.rotation.x = defaultTorsoPitch;

        // Pelvis & ragged waist tatter
        tg.add(this.makeMesh(this.boxGeo, boneMat, 0.34 * s, 0.14 * s, 0.2 * s, 0, 0.04 * s, 0));
        tg.add(this.makeMesh(this.skirtGeo, darkMat, 0.62 * s, 0.36 * s, 0.58 * s, 0, -0.18 * s, 0));

        // Segmented Spine & Sternum
        tg.add(this.makeMesh(this.cylGeo, boneMat, 0.095 * s, 0.62 * s, 0.095 * s, 0, 0.34 * s, -0.05 * s));
        tg.add(this.makeMesh(this.boxGeo, boneMat, 0.08 * s, 0.38 * s, 0.05 * s, 0, 0.4 * s, 0.13 * s));

        // 4 Sculpted Layered Ribs forming an unmistakable dark-fantasy ribcage
        for (let r = 0; r < 4; r++) {
          const ribScaleX = (0.48 - r * 0.045) * s;
          const ribScaleZ = (0.31 - r * 0.025) * s;
          const rib = this.makeMesh(
            this.torusGeo,
            boneMat,
            ribScaleX,
            ribScaleZ,
            0.22 * s,
            0,
            (0.54 - r * 0.105) * s,
            0.01 * s
          );
          rib.rotation.x = Math.PI / 2;
          tg.add(rib);
        }
        // Shoulder clavicles + rusted iron pauldron on one shoulder
        tg.add(this.makeMesh(this.boxGeo, boneMat, 0.58 * s, 0.07 * s, 0.1 * s, 0, 0.6 * s, 0));
        const rustPauldron = this.makeMesh(
          this.pauldronGeo,
          rustyMetalMat,
          0.48 * s,
          0.42 * s,
          0.5 * s,
          (variantIdx % 2 === 0 ? 1 : -1) * 0.32 * s,
          0.6 * s,
          0
        );
        rustPauldron.rotation.z = (variantIdx % 2 === 0 ? -1 : 1) * 0.32;
        tg.add(rustPauldron);

        // Sculpted Undead Skull with Deep Dark Sockets, Glowing Eyes & Mandible + Broken Helm OR Tattered Hood
        const hg = new THREE.Group();
        hg.position.set(0, 0.84 * s, 0.04 * s);
        hg.add(this.makeMesh(this.sphereGeo, boneMat, 0.42 * s, 0.44 * s, 0.44 * s, 0, 0.05 * s, 0));
        // Cheekbones & Jawbone
        hg.add(this.makeMesh(this.sculptedJawGeo, boneMat, 0.9 * s, 0.9 * s, 0.92 * s, 0, -0.1 * s, 0.08 * s));
        // Dark hollow orbital sockets behind glowing pinpoint eyes
        hg.add(this.makeMesh(this.sphereGeo, darkMat, 0.13 * s, 0.12 * s, 0.08 * s, -0.095 * s, 0.05 * s, 0.2 * s));
        hg.add(this.makeMesh(this.sphereGeo, darkMat, 0.13 * s, 0.12 * s, 0.08 * s, 0.095 * s, 0.05 * s, 0.2 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.075 * s, 0.075 * s, 0.07 * s, -0.095 * s, 0.05 * s, 0.22 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.075 * s, 0.075 * s, 0.07 * s, 0.095 * s, 0.05 * s, 0.22 * s));

        if (variantIdx % 2 === 0) {
          // Chipped / Broken Tilted Iron Battle Helm
          const helm = this.makeMesh(this.brokenHelmGeo, rusticIronMat, 0.96 * s, 0.96 * s, 0.98 * s, 0, 0.08 * s, -0.01 * s);
          helm.rotation.set(-0.08, 0.35, 0.16);
          hg.add(helm);
        } else {
          // Tattered Dark Necrotic Hood Cowl
          hg.add(this.makeMesh(this.hoodGeo, darkMat, 0.88 * s, 0.96 * s, 0.98 * s, 0, 0.08 * s, -0.03 * s));
        }
        headGroup = hg;
        tg.add(hg);

        // Articulated Left Arm holding Wooden & Iron-Banded War Shield
        defaultLeftArmX = -0.52;
        defaultRightArmX = -0.45;
        const lArm = new THREE.Group();
        lArm.position.set(-0.34 * s, 0.56 * s, 0.02 * s);
        lArm.add(this.makeMesh(this.cylGeo, boneMat, 0.075 * s, 0.48 * s, 0.075 * s, 0, -0.22 * s, 0));
        lArm.add(this.makeMesh(this.sphereGeo, boneMat, 0.11 * s, 0.11 * s, 0.11 * s, 0, -0.22 * s, 0));
        const shGrp = new THREE.Group();
        shGrp.position.set(-0.14 * s, -0.32 * s, 0.16 * s);
        shGrp.rotation.y = -0.45;
        if (variantIdx < 2) {
          // Round Wooden Plank Shield with Riveted Iron Rim & Iron Boss
          shGrp.add(this.makeMesh(this.roundWoodShieldGeo, woodMat, 0.92 * s, 0.92 * s, 1.0 * s));
          const shRim = this.makeMesh(this.torusGeo, rustyMetalMat, 0.68 * s, 0.68 * s, 0.55 * s, 0, 0, 0);
          shGrp.add(shRim);
          shGrp.add(this.makeMesh(this.sphereGeo, rusticIronMat, 0.18 * s, 0.18 * s, 0.12 * s, 0, 0, 0.04 * s));
        } else {
          // Weathered Wooden Gothic Shield with Iron Trim
          shGrp.add(this.makeMesh(this.shieldGeo, woodMat, 0.85 * s, 0.88 * s, 0.85 * s));
          shGrp.add(this.makeMesh(this.shieldGeo, rustyMetalMat, 0.92 * s, 0.94 * s, 0.45 * s, 0, 0, -0.02 * s));
        }
        lArm.add(shGrp);
        leftArm = lArm;
        tg.add(lArm);

        // Articulated Right Arm wielding Notched Rusted Broadsword
        const rArm = new THREE.Group();
        rArm.position.set(0.34 * s, 0.56 * s, 0.02 * s);
        rArm.add(this.makeMesh(this.cylGeo, boneMat, 0.075 * s, 0.48 * s, 0.075 * s, 0, -0.22 * s, 0));
        rArm.add(this.makeMesh(this.gauntletGeo, rustyMetalMat, 0.56 * s, 0.48 * s, 0.56 * s, 0, -0.42 * s, 0));
        const swGrp = new THREE.Group();
        swGrp.position.set(0, -0.42 * s, 0.08 * s);
        const grip = this.makeMesh(this.cylGeo, leatherMat, 0.055 * s, 0.24 * s, 0.055 * s, 0, 0, 0.04 * s);
        grip.rotation.x = Math.PI / 2;
        swGrp.add(grip);
        swGrp.add(this.makeMesh(this.boxGeo, rustyMetalMat, 0.3 * s, 0.06 * s, 0.07 * s, 0, 0, 0.16 * s));
        swGrp.add(this.makeMesh(this.rustySwordGeo, rustyMetalMat, 0.92 * s, 0.92 * s, 0.95 * s, 0, 0, 0.16 * s));
        rArm.add(swGrp);
        rightArm = rArm;
        tg.add(rArm);

        torsoGroup = tg;
        bodyPivot.add(tg);
      } else if (mType === 'zombie') {
        // 3. UNDEAD ZOMBIE: Decaying Asymmetric Torso with Exposed Ribs, Rusted Manacles,
        //    Tattered Hood/Rags, Sculpted Jaw & Articulated Outstretched Grasping Arms
        defaultTorsoPitch = 0.24 + baseLeanX;

        const mkZomLeg = (xSign: number) => {
          const leg = new THREE.Group();
          leg.position.set(xSign * 0.18 * s, 0.52 * s, 0);
          leg.add(this.makeMesh(this.limbGeo, darkMat, 0.94 * s, 0.88 * s, 0.94 * s, 0, -0.24 * s, 0));
          return leg;
        };
        leftLimb = mkZomLeg(-1);
        rightLimb = mkZomLeg(1);
        bodyPivot.add(leftLimb, rightLimb);

        const tg = new THREE.Group();
        tg.position.set(0, 0.5 * s, 0);
        tg.rotation.set(defaultTorsoPitch, 0, 0.08 + baseCantZ);
        tg.add(this.makeMesh(this.cuirassGeo, primaryMat, 0.94 * s, 0.88 * s, 0.82 * s, 0, 0.02 * s, 0));
        tg.add(this.makeMesh(this.skirtGeo, leatherMat, 0.88 * s, 0.44 * s, 0.8 * s, 0, -0.2 * s, 0));
        // Exposed broken ribs protruding from chest tear
        for (let r = 0; r < 2; r++) {
          const rib = this.makeMesh(this.torusGeo, boneMat, 0.34 * s, 0.24 * s, 0.22 * s, 0.04 * s, (0.42 - r * 0.12) * s, 0.14 * s);
          rib.rotation.x = Math.PI / 2;
          tg.add(rib);
        }

        // Decaying Tilted Head with Jaw & Glowing Undead Eyes (+ variant tattered cowl)
        const hg = new THREE.Group();
        hg.position.set(0.04 * s, 0.82 * s, 0.12 * s);
        hg.rotation.z = -0.18;
        hg.add(this.makeMesh(this.sphereGeo, primaryMat, 0.44 * s, 0.44 * s, 0.45 * s, 0, 0.04 * s, 0));
        hg.add(this.makeMesh(this.sculptedJawGeo, primaryMat, 0.95 * s, 0.95 * s, 0.95 * s, 0, -0.11 * s, 0.1 * s));
        hg.add(this.makeMesh(this.sphereGeo, darkMat, 0.12 * s, 0.11 * s, 0.08 * s, -0.095 * s, 0.06 * s, 0.2 * s));
        hg.add(this.makeMesh(this.sphereGeo, darkMat, 0.12 * s, 0.11 * s, 0.08 * s, 0.095 * s, 0.06 * s, 0.2 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.07 * s, 0.07 * s, 0.07 * s, -0.095 * s, 0.06 * s, 0.22 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.07 * s, 0.07 * s, 0.07 * s, 0.095 * s, 0.06 * s, 0.22 * s));
        if (variantIdx % 2 === 1) {
          hg.add(this.makeMesh(this.hoodGeo, darkMat, 0.9 * s, 0.92 * s, 0.98 * s, 0, 0.06 * s, -0.03 * s));
        }
        headGroup = hg;
        tg.add(hg);

        // Articulated Outstretched Grasping Arms with Rusted Iron Shackles
        defaultLeftArmX = -1.28;
        defaultRightArmX = -1.16;
        const lArm = new THREE.Group();
        lArm.position.set(-0.38 * s, 0.58 * s, 0.04 * s);
        lArm.add(this.makeMesh(this.limbGeo, primaryMat, 0.84 * s, 1.05 * s, 0.84 * s, 0, -0.26 * s, 0));
        lArm.add(this.makeMesh(this.gauntletGeo, rustyMetalMat, 0.66 * s, 0.36 * s, 0.66 * s, 0, -0.44 * s, 0));
        leftArm = lArm;
        tg.add(lArm);

        const rArm = new THREE.Group();
        rArm.position.set(0.38 * s, 0.56 * s, 0.04 * s);
        rArm.add(this.makeMesh(this.limbGeo, primaryMat, 0.84 * s, 1.05 * s, 0.84 * s, 0, -0.26 * s, 0));
        rArm.add(this.makeMesh(this.gauntletGeo, rustyMetalMat, 0.66 * s, 0.36 * s, 0.66 * s, 0, -0.44 * s, 0));
        rightArm = rArm;
        tg.add(rArm);

        torsoGroup = tg;
        bodyPivot.add(tg);
      } else if (mType === 'orc') {
        // 4. ORC BERSERKER: Broad Muscular Green Brute, Heavy Jaw & Tusks, Swept Ears,
        //    Leather/Iron Harness, Asymmetric Spiked Pauldron & Articulated Double Battleaxe Arm
        defaultTorsoPitch = 0.16 + baseLeanX;

        const mkOrcLeg = (xSign: number) => {
          const leg = new THREE.Group();
          leg.position.set(xSign * 0.25 * s, 0.56 * s, 0);
          leg.add(this.makeMesh(this.limbGeo, primaryMat, 1.2 * s, 0.94 * s, 1.2 * s, 0, -0.24 * s, 0));
          leg.add(this.makeMesh(this.gauntletGeo, rusticIronMat, 1.02 * s, 0.78 * s, 1.02 * s, 0, -0.5 * s, 0));
          return leg;
        };
        leftLimb = mkOrcLeg(-1);
        rightLimb = mkOrcLeg(1);
        bodyPivot.add(leftLimb, rightLimb);

        const tg = new THREE.Group();
        tg.position.set(0, 0.54 * s, 0);
        tg.rotation.x = defaultTorsoPitch;
        tg.add(this.makeMesh(this.cuirassGeo, primaryMat, 1.38 * s, 1.08 * s, 1.18 * s, 0, 0.02 * s, 0));
        tg.add(this.makeMesh(this.skirtGeo, leatherMat, 1.24 * s, 0.48 * s, 1.08 * s, 0, -0.2 * s, 0));
        // Crossed leather & iron chest strap
        const strap = this.makeMesh(this.boxGeo, leatherMat, 0.98 * s, 0.14 * s, 0.54 * s, 0, 0.52 * s, 0.02 * s);
        strap.rotation.z = 0.48;
        tg.add(strap);
        const belt = this.makeMesh(this.torusGeo, rusticIronMat, 0.94 * s, 0.82 * s, 0.55 * s, 0, 0.08 * s, 0);
        belt.rotation.x = Math.PI / 2;
        tg.add(belt);

        // Asymmetric Massive Spiked Iron Pauldron + Smaller Leather Guard
        const pSide = variantIdx % 2 === 0 ? -1 : 1;
        const bigP = new THREE.Group();
        bigP.position.set(pSide * 0.62 * s, 0.72 * s, 0);
        bigP.rotation.z = -pSide * 0.35;
        bigP.add(this.makeMesh(this.pauldronGeo, rusticIronMat, 0.96 * s, 0.86 * s, 0.98 * s));
        bigP.add(this.makeMesh(this.coneGeo, boneMat, 0.14 * s, 0.42 * s, 0.14 * s, pSide * 0.12 * s, 0.36 * s, 0));
        tg.add(bigP);
        tg.add(this.makeMesh(this.pauldronGeo, leatherMat, 0.68 * s, 0.56 * s, 0.72 * s, -pSide * 0.58 * s, 0.68 * s, 0));

        // Fierce Orc Head with Heavy Jaw, Upward Ivory Tusks, Swept Ears & Glowing Eyes
        const hg = new THREE.Group();
        hg.position.set(0, 1.0 * s, 0.12 * s);
        hg.add(this.makeMesh(this.sphereGeo, primaryMat, 0.52 * s, 0.46 * s, 0.52 * s, 0, 0.04 * s, 0));
        hg.add(this.makeMesh(this.boxGeo, darkMat, 0.42 * s, 0.11 * s, 0.22 * s, 0, 0.14 * s, 0.18 * s));
        hg.add(this.makeMesh(this.sculptedJawGeo, primaryMat, 1.25 * s, 1.1 * s, 1.2 * s, 0, -0.1 * s, 0.14 * s));
        hg.add(this.makeMesh(this.coneGeo, boneMat, 0.08 * s, 0.24 * s, 0.08 * s, -0.14 * s, -0.02 * s, 0.28 * s));
        hg.add(this.makeMesh(this.coneGeo, boneMat, 0.08 * s, 0.24 * s, 0.08 * s, 0.14 * s, -0.02 * s, 0.28 * s));
        hg.add(this.makeMesh(this.pointedEarGeo, primaryMat, -0.92 * s, 0.85 * s, 0.9 * s, -0.34 * s, 0.05 * s, -0.02 * s));
        hg.add(this.makeMesh(this.pointedEarGeo, primaryMat, 0.92 * s, 0.85 * s, 0.9 * s, 0.34 * s, 0.05 * s, -0.02 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.11 * s, 0.08 * s, 0.08 * s, -0.11 * s, 0.08 * s, 0.25 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.11 * s, 0.08 * s, 0.08 * s, 0.11 * s, 0.08 * s, 0.25 * s));
        if (variantIdx === 1 || variantIdx === 3) {
          hg.add(this.makeMesh(this.brokenHelmGeo, rusticIronMat, 1.1 * s, 1.05 * s, 1.1 * s, 0, 0.09 * s, 0));
        }
        headGroup = hg;
        tg.add(hg);

        // Articulated Muscular Arms + Double-Bearded Orc Battleaxe
        defaultLeftArmX = -0.3;
        defaultRightArmX = -0.62;
        const lArm = new THREE.Group();
        lArm.position.set(-0.62 * s, 0.66 * s, 0.04 * s);
        lArm.add(this.makeMesh(this.limbGeo, primaryMat, 1.12 * s, 1.02 * s, 1.12 * s, 0, -0.26 * s, 0));
        lArm.add(this.makeMesh(this.gauntletGeo, rusticIronMat, 0.95 * s, 0.65 * s, 0.95 * s, 0, -0.46 * s, 0));
        leftArm = lArm;
        tg.add(lArm);

        const rArm = new THREE.Group();
        rArm.position.set(0.62 * s, 0.66 * s, 0.04 * s);
        rArm.add(this.makeMesh(this.limbGeo, primaryMat, 1.12 * s, 1.02 * s, 1.12 * s, 0, -0.26 * s, 0));
        rArm.add(this.makeMesh(this.gauntletGeo, rusticIronMat, 0.95 * s, 0.65 * s, 0.95 * s, 0, -0.46 * s, 0));
        const axeGrp = new THREE.Group();
        axeGrp.position.set(0, -0.48 * s, 0.1 * s);
        const axeShaft = this.makeMesh(this.cylGeo, woodMat, 0.095 * s, 1.3 * s, 0.095 * s, 0, 0, 0.24 * s);
        axeShaft.rotation.x = Math.PI / 2;
        axeGrp.add(axeShaft);
        const axeHead = this.makeMesh(this.axeBladeGeo, rusticIronMat, 0.98 * s, 0.98 * s, 0.98 * s, 0, 0, 0.78 * s);
        axeHead.rotation.y = Math.PI / 2;
        axeGrp.add(axeHead);
        rArm.add(axeGrp);
        rightArm = rArm;
        tg.add(rArm);

        torsoGroup = tg;
        bodyPivot.add(tg);
      } else if (mType === 'shadow_wolf') {
        // 5. SHADOW WOLF: Articulated Quadruped Dire Wolf with Snout, Jaw, Mane & Spectral Tail
        const body = this.makeMesh(this.limbGeo, primaryMat, 2.2 * s, 1.85 * s, 1.95 * s, 0, 0.6 * s, 0);
        body.rotation.x = Math.PI / 2;
        bodyPivot.add(body);
        bodyPivot.add(this.makeMesh(this.pauldronGeo, darkMat, 0.98 * s, 0.98 * s, 1.08 * s, 0, 0.64 * s, 0.42 * s));

        const hg = new THREE.Group();
        hg.position.set(0, 0.82 * s, 0.68 * s);
        hg.add(this.makeMesh(this.sphereGeo, darkMat, 0.42 * s, 0.38 * s, 0.52 * s, 0, 0, 0));
        const muzzle = this.makeMesh(this.coneGeo, primaryMat, 0.24 * s, 0.44 * s, 0.22 * s, 0, -0.04 * s, 0.34 * s);
        muzzle.rotation.x = Math.PI / 2;
        hg.add(muzzle);
        hg.add(this.makeMesh(this.sculptedJawGeo, darkMat, 0.8 * s, 0.7 * s, 1.15 * s, 0, -0.14 * s, 0.22 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.095 * s, 0.07 * s, 0.08 * s, -0.1 * s, 0.06 * s, 0.23 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.095 * s, 0.07 * s, 0.08 * s, 0.1 * s, 0.06 * s, 0.23 * s));
        hg.add(this.makeMesh(this.coneGeo, primaryMat, 0.11 * s, 0.28 * s, 0.11 * s, -0.15 * s, 0.26 * s, -0.05 * s));
        hg.add(this.makeMesh(this.coneGeo, primaryMat, 0.11 * s, 0.28 * s, 0.11 * s, 0.15 * s, 0.26 * s, -0.05 * s));
        headGroup = hg;
        bodyPivot.add(hg);

        bodyPivot.add(this.makeMesh(this.tailGeo, accentMat, 0.64 * s, 0.64 * s, 0.64 * s, 0, 0.68 * s, -0.52 * s));

        const mkWolfLeg = (x: number, z: number) => {
          const leg = new THREE.Group();
          leg.position.set(x, 0.5 * s, z);
          leg.add(this.makeMesh(this.limbGeo, darkMat, 0.78 * s, 0.86 * s, 0.78 * s, 0, -0.22 * s, 0));
          return leg;
        };
        leftLimb = mkWolfLeg(-0.22 * s, 0.36 * s);
        rightLimb = mkWolfLeg(0.22 * s, 0.36 * s);
        hindLeftLimb = mkWolfLeg(-0.22 * s, -0.36 * s);
        hindRightLimb = mkWolfLeg(0.22 * s, -0.36 * s);
        bodyPivot.add(leftLimb, rightLimb, hindLeftLimb, hindRightLimb);
      } else if (mType === 'giant_spider') {
        // 6. GIANT SPIDER: Teardrop Venomous Abdomen, Multi-Eye Cluster, Fangs & 8 Jointed Legs
        bodyPivot.add(this.makeMesh(this.sphereGeo, primaryMat, 0.66 * s, 0.48 * s, 0.7 * s, 0, 0.48 * s, 0.28 * s));
        bodyPivot.add(this.makeMesh(this.spiderAbdomenGeo, darkMat, 0.96 * s, 0.86 * s, 1.06 * s, 0, 0.56 * s, -0.05 * s));
        bodyPivot.add(this.makeMesh(this.octaGeo, eyeGlowMat, 0.36 * s, 0.28 * s, 0.46 * s, 0, 0.84 * s, -0.52 * s));
        // 4 glowing arachnid eyes + curved venom fangs
        for (const ex of [-0.14, -0.05, 0.05, 0.14]) {
          bodyPivot.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.075 * s, 0.075 * s, 0.075 * s, ex * s, 0.54 * s, 0.6 * s));
        }
        bodyPivot.add(this.makeMesh(this.curvedDaggerGeo, accentMat, 0.45 * s, 0.45 * s, 0.45 * s, -0.14 * s, 0.34 * s, 0.54 * s));
        bodyPivot.add(this.makeMesh(this.curvedDaggerGeo, accentMat, -0.45 * s, 0.45 * s, 0.45 * s, 0.14 * s, 0.34 * s, 0.54 * s));

        leftLimb = new THREE.Group();
        rightLimb = new THREE.Group();
        for (let l = 0; l < 4; l++) {
          const zOff = (l - 1.5) * 0.24 * s;
          for (const side of [-1, 1]) {
            const parent = side === -1 ? leftLimb : rightLimb;
            const femur = this.makeMesh(this.cylGeo, darkMat, 0.075 * s, 0.54 * s, 0.075 * s, side * 0.4 * s, 0.56 * s, zOff);
            femur.rotation.z = side * 1.15;
            const tibia = this.makeMesh(this.cylGeo, primaryMat, 0.06 * s, 0.64 * s, 0.06 * s, side * 0.72 * s, 0.28 * s, zOff);
            tibia.rotation.z = side * 0.26;
            parent.add(femur, tibia);
          }
        }
        bodyPivot.add(leftLimb, rightLimb);
      } else if (mType === 'gargoyle') {
        // 7. STONE GARGOYLE: Chiseled Granite Torso, Ram Horns, Articulated Clawed Arms & Bat Wings
        const tg = new THREE.Group();
        tg.position.set(0, 0.64 * s, 0);
        tg.add(this.makeMesh(this.cuirassGeo, primaryMat, 1.04 * s, 1.02 * s, 0.88 * s, 0, 0, 0));

        const hg = new THREE.Group();
        hg.position.set(0, 0.96 * s, 0.12 * s);
        hg.add(this.makeMesh(this.sphereGeo, primaryMat, 0.46 * s, 0.48 * s, 0.5 * s, 0, 0, 0));
        hg.add(this.makeMesh(this.sculptedJawGeo, darkMat, 0.95 * s, 0.95 * s, 0.95 * s, 0, -0.14 * s, 0.12 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.095 * s, 0.075 * s, 0.08 * s, -0.1 * s, 0.04 * s, 0.24 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.095 * s, 0.075 * s, 0.08 * s, 0.1 * s, 0.04 * s, 0.24 * s));
        hg.add(this.makeMesh(this.curvedHornGeo, darkMat, -0.64 * s, 0.64 * s, 0.64 * s, -0.16 * s, 0.16 * s, -0.04 * s));
        hg.add(this.makeMesh(this.curvedHornGeo, darkMat, 0.64 * s, 0.64 * s, 0.64 * s, 0.16 * s, 0.16 * s, -0.04 * s));
        headGroup = hg;
        tg.add(hg);

        defaultLeftArmX = -0.45;
        defaultRightArmX = -0.45;
        leftArm = new THREE.Group();
        leftArm.position.set(-0.46 * s, 0.64 * s, 0.06 * s);
        leftArm.add(this.makeMesh(this.limbGeo, primaryMat, 0.85 * s, 0.92 * s, 0.85 * s, 0, -0.24 * s, 0));
        rightArm = new THREE.Group();
        rightArm.position.set(0.46 * s, 0.64 * s, 0.06 * s);
        rightArm.add(this.makeMesh(this.limbGeo, primaryMat, 0.85 * s, 0.92 * s, 0.85 * s, 0, -0.24 * s, 0));
        tg.add(leftArm, rightArm);

        leftWing = new THREE.Group();
        leftWing.position.set(-0.34 * s, 0.68 * s, -0.16 * s);
        leftWing.add(this.makeMesh(this.batWingGeo, darkMat, -0.84 * s, 0.82 * s, 0.84 * s, 0, 0, 0));
        rightWing = new THREE.Group();
        rightWing.position.set(0.34 * s, 0.68 * s, -0.16 * s);
        rightWing.add(this.makeMesh(this.batWingGeo, darkMat, 0.84 * s, 0.82 * s, 0.84 * s, 0, 0, 0));
        tg.add(leftWing, rightWing);

        torsoGroup = tg;
        bodyPivot.add(tg);
      } else if (mType === 'demon') {
        // 8. CRIMSON DEMON: Articulated Horned Fiend with Magma Chest Core, Bat Wings & Barbed Tail
        const mkDemonLeg = (xSign: number) => {
          const leg = new THREE.Group();
          leg.position.set(xSign * 0.21 * s, 0.56 * s, 0);
          leg.add(this.makeMesh(this.limbGeo, darkMat, 1.0 * s, 0.94 * s, 1.0 * s, 0, -0.26 * s, 0));
          return leg;
        };
        leftLimb = mkDemonLeg(-1);
        rightLimb = mkDemonLeg(1);
        bodyPivot.add(leftLimb, rightLimb);

        const tg = new THREE.Group();
        tg.position.set(0, 0.54 * s, 0);
        tg.add(this.makeMesh(this.cuirassGeo, primaryMat, 1.15 * s, 1.08 * s, 0.96 * s, 0, 0.02 * s, 0));
        tg.add(this.makeMesh(this.octaGeo, eyeGlowMat, 0.32 * s, 0.42 * s, 0.18 * s, 0, 0.56 * s, 0.36 * s));
        tg.add(this.makeMesh(this.tailGeo, darkMat, 0.72 * s, 0.72 * s, 0.72 * s, 0, 0.12 * s, -0.28 * s));

        const hg = new THREE.Group();
        hg.position.set(0, 1.02 * s, 0.08 * s);
        hg.add(this.makeMesh(this.sphereGeo, primaryMat, 0.48 * s, 0.5 * s, 0.48 * s, 0, 0, 0));
        hg.add(this.makeMesh(this.sculptedJawGeo, darkMat, 0.95 * s, 0.9 * s, 0.95 * s, 0, -0.14 * s, 0.12 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.1 * s, 0.075 * s, 0.08 * s, -0.1 * s, 0.04 * s, 0.23 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.1 * s, 0.075 * s, 0.08 * s, 0.1 * s, 0.04 * s, 0.23 * s));
        hg.add(this.makeMesh(this.curvedHornGeo, darkMat, -0.84 * s, 0.84 * s, 0.84 * s, -0.18 * s, 0.18 * s, -0.02 * s));
        hg.add(this.makeMesh(this.curvedHornGeo, darkMat, 0.84 * s, 0.84 * s, 0.84 * s, 0.18 * s, 0.18 * s, -0.02 * s));
        headGroup = hg;
        tg.add(hg);

        defaultLeftArmX = -0.5;
        defaultRightArmX = -0.5;
        leftArm = new THREE.Group();
        leftArm.position.set(-0.5 * s, 0.72 * s, 0.04 * s);
        leftArm.add(this.makeMesh(this.limbGeo, primaryMat, 0.92 * s, 0.96 * s, 0.92 * s, 0, -0.24 * s, 0));
        leftArm.add(this.makeMesh(this.octaGeo, eyeGlowMat, 0.18 * s, 0.22 * s, 0.18 * s, 0, -0.46 * s, 0.06 * s));
        rightArm = new THREE.Group();
        rightArm.position.set(0.5 * s, 0.72 * s, 0.04 * s);
        rightArm.add(this.makeMesh(this.limbGeo, primaryMat, 0.92 * s, 0.96 * s, 0.92 * s, 0, -0.24 * s, 0));
        rightArm.add(this.makeMesh(this.octaGeo, eyeGlowMat, 0.18 * s, 0.22 * s, 0.18 * s, 0, -0.46 * s, 0.06 * s));
        tg.add(leftArm, rightArm);

        leftWing = new THREE.Group();
        leftWing.position.set(-0.38 * s, 0.7 * s, -0.18 * s);
        leftWing.add(this.makeMesh(this.batWingGeo, darkMat, -0.78 * s, 0.75 * s, 0.78 * s, 0, 0, 0));
        rightWing = new THREE.Group();
        rightWing.position.set(0.38 * s, 0.7 * s, -0.18 * s);
        rightWing.add(this.makeMesh(this.batWingGeo, darkMat, 0.78 * s, 0.75 * s, 0.78 * s, 0, 0, 0));
        tg.add(leftWing, rightWing);

        torsoGroup = tg;
        bodyPivot.add(tg);
      } else if (mType === 'elemental') {
        // 9. ELEMENTAL: Levitating Crystalline Core + Counter-Rotating Twin Gyro Rune Rings + Orbiting Shards
        bodyPivot.add(this.makeMesh(this.octaGeo, eyeGlowMat, 0.74 * s, 1.18 * s, 0.74 * s, 0, 1.2 * s, 0));
        orbitGroup = new THREE.Group();
        orbitGroup.position.y = 1.2 * s;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI * 2) / 4;
          orbitGroup.add(
            this.makeMesh(
              this.octaGeo,
              primaryMat,
              0.3 * s,
              0.52 * s,
              0.3 * s,
              Math.cos(a) * 0.76 * s,
              ((k % 2) - 0.5) * 0.26 * s,
              Math.sin(a) * 0.76 * s
            )
          );
        }
        const ringA = this.makeMesh(this.torusGeo, accentMat, 1.42 * s, 1.42 * s, 1.42 * s, 0, 0, 0);
        ringA.rotation.x = Math.PI / 2;
        orbitGroup.add(ringA);
        bodyPivot.add(orbitGroup);

        secondaryOrbit = new THREE.Group();
        secondaryOrbit.position.y = 1.2 * s;
        const ringB = this.makeMesh(this.torusGeo, eyeGlowMat, 1.1 * s, 1.1 * s, 1.1 * s, 0, 0, 0);
        ringB.rotation.set(0.65, 0, 0.45);
        secondaryOrbit.add(ringB);
        bodyPivot.add(secondaryOrbit);
      } else {
        // 10. SHADOW WRAITH: Tattered Cloak, Hooded Hollow Skull-Face, Articulated Scythe-Claw Arms & Wisps
        const tg = new THREE.Group();
        tg.position.set(0, 0.14 * s, 0);
        tg.add(this.makeMesh(this.skirtGeo, primaryMat, 1.25 * s, 1.65 * s, 1.25 * s, 0, 0, 0));

        const hg = new THREE.Group();
        hg.position.set(0, 1.36 * s, 0);
        hg.add(this.makeMesh(this.hoodGeo, darkMat, 1.05 * s, 1.18 * s, 1.12 * s, 0, 0, -0.02 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.095 * s, 0.08 * s, 0.08 * s, -0.09 * s, 0.04 * s, 0.24 * s));
        hg.add(this.makeMesh(this.sphereGeo, eyeGlowMat, 0.095 * s, 0.08 * s, 0.08 * s, 0.09 * s, 0.04 * s, 0.24 * s));
        headGroup = hg;
        tg.add(hg);

        defaultLeftArmX = -0.35;
        defaultRightArmX = -0.35;
        leftArm = new THREE.Group();
        leftArm.position.set(-0.46 * s, 1.0 * s, 0.14 * s);
        const scL = this.makeMesh(this.scytheBladeGeo, eyeGlowMat, 0.68 * s, 0.68 * s, 0.68 * s, 0, -0.1 * s, 0.2 * s);
        scL.rotation.set(Math.PI / 2, 0, -0.45);
        leftArm.add(scL);

        rightArm = new THREE.Group();
        rightArm.position.set(0.46 * s, 1.0 * s, 0.14 * s);
        const scR = this.makeMesh(this.scytheBladeGeo, eyeGlowMat, -0.68 * s, 0.68 * s, 0.68 * s, 0, -0.1 * s, 0.2 * s);
        scR.rotation.set(Math.PI / 2, 0, 0.45);
        rightArm.add(scR);
        tg.add(leftArm, rightArm);

        torsoGroup = tg;
        bodyPivot.add(tg);

        orbitGroup = new THREE.Group();
        orbitGroup.position.y = 0.88 * s;
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI * 2) / 3;
          orbitGroup.add(
            this.makeMesh(this.octaGeo, eyeGlowMat, 0.22 * s, 0.38 * s, 0.22 * s, Math.cos(a) * 0.68 * s, 0, Math.sin(a) * 0.68 * s)
          );
        }
        bodyPivot.add(orbitGroup);
      }
    }

    // Apply initial organic per-instance scale
    bodyPivot.scale.set(baseScaleX, baseScaleY, baseScaleZ);

    // Per-instance procedural animation & combat feedback state (zero engine mutations)
    let hasPrevPos = false;
    let prevEx = enemy.x;
    let prevEy = enemy.y;
    let smoothSpeedRatio = 0.6;
    let prevEnemyHp = enemy.hp;
    let prevHitFlash = 0;
    let flashTimer80ms = 0;
    let recoilZ = 0;
    let recoilPitch = 0;
    let prevActionTimer = enemy.actionTimer;
    let attackSwingTimer = 0;
    const deathFallDir = variantIdx % 2 === 0 ? 1 : -1;

    return {
      root,
      bodyPivot,
      torsoGroup,
      headGroup,
      leftArm,
      rightArm,
      leftLimb,
      rightLimb,
      hindLeftLimb,
      hindRightLimb,
      leftWing,
      rightWing,
      leftWingTip,
      rightWingTip,
      tailGroup,
      orbitGroup,
      secondaryOrbit,
      accentHex,
      coreMaterials,
      ownedMaterials,
      baseEmissives,
      baseEmissiveIntensities,
      update: (e: EnemyEntity, elapsedSec: number, dt: number) => {
        if (dt <= 0) return;
        const safeDt = Math.max(0.001, dt);
        root.rotation.y = Math.PI / 2 - e.facingAngle;

        // Derive actual movement velocity from displacement so gait & torso lean match real speed
        let instSpeed = e.speed;
        if (hasPrevPos) {
          instSpeed = Math.hypot(e.x - prevEx, e.y - prevEy) / safeDt;
        }
        prevEx = e.x;
        prevEy = e.y;
        hasPrevPos = true;

        const refSpd = Math.max(45, e.speed);
        const rawRatio = instSpeed > 6 ? THREE.MathUtils.clamp(instSpeed / refSpd, 0.12, 1.65) : 0;
        smoothSpeedRatio = THREE.MathUtils.damp(smoothSpeedRatio, rawRatio, 10, safeDt);
        const moveW = Math.min(1, smoothSpeedRatio);
        const idleW = 1 - moveW;

        const phase = e.walkPhase;
        const isCharging = e.chargeTimer > 0;
        const breath = Math.sin(elapsedSec * 3.1 + e.id * 1.3);

        // Detect ranged/boss cast trigger (actionTimer resets upward) -> procedural attack swing
        if (e.actionTimer > prevActionTimer + 0.5) {
          attackSwingTimer = 0.34;
        }
        prevActionTimer = e.actionTimer;
        if (attackSwingTimer > 0) {
          attackSwingTimer = Math.max(0, attackSwingTimer - safeDt);
        }

        // Detect fresh damage hit reliably across rapid multi-hits & any FPS -> 80ms white/red flash + knockback
        const enemyHitNow =
          e.hp < prevEnemyHp || e.hitFlashTimer > prevHitFlash + 0.002;
        if (enemyHitNow) {
          flashTimer80ms = 0.08;
          recoilZ = isBoss ? -0.2 : -0.38;
          recoilPitch = isBoss ? -0.12 : -0.28;
        }
        prevEnemyHp = e.hp;
        prevHitFlash = e.hitFlashTimer;
        if (flashTimer80ms > 0) {
          flashTimer80ms = Math.max(0, flashTimer80ms - safeDt);
        }
        recoilZ = THREE.MathUtils.damp(recoilZ, 0, 14, safeDt);
        recoilPitch = THREE.MathUtils.damp(recoilPitch, 0, 14, safeDt);

        // Vertical gait bounce or spectral levitation + gentle idle breathing
        let targetBodyY: number;
        if (
          e.monsterType === 'elemental' ||
          e.monsterType === 'shadow_creature' ||
          e.bossId === 'malgrath' ||
          e.bossId === 'umbrax'
        ) {
          targetBodyY = 0.22 + Math.sin(elapsedSec * 4.2 + e.id) * 0.14;
        } else {
          targetBodyY =
            Math.abs(Math.sin(phase)) * (isBoss ? 0.18 : 0.115) * smoothSpeedRatio +
            (0.015 + breath * 0.025) * idleW;
        }
        bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, targetBodyY, 16, safeDt);
        bodyPivot.position.z = recoilZ;

        // Forward lean proportional to velocity + charge lunge + hit knockback stagger
        const targetBodyPitch =
          (isCharging ? 0.28 : 0.04 + 0.11 * smoothSpeedRatio) + recoilPitch;
        const targetBodyRoll =
          e.monsterType === 'zombie'
            ? baseCantZ + Math.sin(phase) * 0.16 * moveW
            : baseCantZ * 0.5 + Math.sin(phase) * 0.05 * moveW;
        bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, targetBodyPitch, 16, safeDt);
        bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, targetBodyRoll, 14, safeDt);

        // Dynamic attack swing progression
        const atkP = attackSwingTimer > 0 ? 1 - attackSwingTimer / 0.34 : 0;
        const atkPulse = atkP > 0 ? Math.sin(atkP * Math.PI) : 0;

        // Articulated Torso Twist, Speed Lean & Breathing
        if (torsoGroup) {
          const tPitch =
            defaultTorsoPitch +
            (isCharging ? 0.18 : 0.08 * smoothSpeedRatio) +
            breath * 0.035 +
            atkPulse * 0.22;
          const tTwist =
            Math.sin(phase) * 0.14 * smoothSpeedRatio +
            (atkP > 0 ? (-0.42 + atkP * 0.88) : 0);
          torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, tPitch, 16, safeDt);
          torsoGroup.rotation.y = THREE.MathUtils.damp(torsoGroup.rotation.y, tTwist, 18, safeDt);
        }

        // Articulated Head Motion (hunter scan, idle breath nod, hit flinch)
        if (headGroup) {
          const targetHeadY = Math.sin(elapsedSec * 2.2 + e.id * 1.7) * (0.14 + 0.08 * idleW);
          const targetHeadX = (e.monsterType === 'goblin' ? -0.16 : 0) + recoilPitch * 0.8 + breath * 0.04 * idleW;
          headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadY, 12, safeDt);
          headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadX, 14, safeDt);
          if (e.monsterType === 'zombie' || e.monsterType === 'skeleton') {
            headGroup.rotation.z = -0.12 + Math.sin(phase * 0.5 + e.id) * 0.1;
          }
        }

        // Articulated Legs proportional to movement speed
        if (leftLimb && rightLimb) {
          const swing = Math.sin(phase) * (isCharging ? 0.98 : 0.68) * smoothSpeedRatio;
          leftLimb.rotation.x = THREE.MathUtils.damp(leftLimb.rotation.x, swing, 18, safeDt);
          rightLimb.rotation.x = THREE.MathUtils.damp(rightLimb.rotation.x, -swing, 18, safeDt);
          if (hindLeftLimb && hindRightLimb) {
            hindLeftLimb.rotation.x = THREE.MathUtils.damp(hindLeftLimb.rotation.x, -swing * 0.92, 18, safeDt);
            hindRightLimb.rotation.x = THREE.MathUtils.damp(hindRightLimb.rotation.x, swing * 0.92, 18, safeDt);
          }
        }

        // Articulated Arms (opposing run swing + idle breath sway + charge/cast cleave)
        if (leftArm && rightArm) {
          const armAmp = e.monsterType === 'zombie' ? 0.22 : 0.58;
          const armSwing = Math.sin(phase) * armAmp * smoothSpeedRatio;
          const targetLArmX = defaultLeftArmX - armSwing + breath * 0.05 * idleW - atkPulse * 0.35;
          const targetRArmX = isCharging
            ? defaultRightArmX - 0.92 + Math.sin(elapsedSec * 15) * 0.42
            : atkP > 0
              ? defaultRightArmX - 1.05 + atkP * 1.45
              : defaultRightArmX + armSwing - breath * 0.05 * idleW;
          const targetRArmY = atkP > 0 ? -0.45 + atkP * 0.95 : 0;

          leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLArmX, 18, safeDt);
          rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRArmX, 20, safeDt);
          rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRArmY, 20, safeDt);
        } else if (rightArm) {
          const targetRArmX =
            defaultRightArmX +
            Math.sin(elapsedSec * 3.5 + e.id) * 0.35 -
            atkPulse * 0.95;
          rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRArmX, 18, safeDt);
        }

        if (leftWing && rightWing) {
          if (e.bossId === 'drakor' || e.bossId === 'pyrox' || e.bossId === 'solaris') {
            // Fluid biomechanical dragon wingbeat: forceful downstroke + graceful folded recovery upstroke
            const wFreq = isCharging ? 10.5 : atkP > 0 ? 9.2 : 5.4;
            const wPhase = elapsedSec * wFreq + e.id;
            const downstrokeWave = Math.sin(wPhase) + 0.24 * Math.sin(wPhase * 2 - 0.55);
            const targetRoll = -0.14 + downstrokeWave * (isCharging ? 0.62 : 0.48);
            const targetSweep = -0.18 + Math.cos(wPhase) * 0.24;
            const targetPitch = 0.16 + Math.sin(wPhase - 0.65) * 0.18;

            leftWing.rotation.z = THREE.MathUtils.damp(leftWing.rotation.z, targetRoll, 16, safeDt);
            rightWing.rotation.z = THREE.MathUtils.damp(rightWing.rotation.z, -targetRoll, 16, safeDt);
            leftWing.rotation.y = THREE.MathUtils.damp(leftWing.rotation.y, targetSweep, 14, safeDt);
            rightWing.rotation.y = THREE.MathUtils.damp(rightWing.rotation.y, -targetSweep, 14, safeDt);
            leftWing.rotation.x = THREE.MathUtils.damp(leftWing.rotation.x, targetPitch, 14, safeDt);
            rightWing.rotation.x = THREE.MathUtils.damp(rightWing.rotation.x, targetPitch, 14, safeDt);

            // Phase-lagged outer wingtip flex (extends flat on power downstroke, folds inward on upstroke)
            if (leftWingTip && rightWingTip) {
              const tipFlex = Math.sin(wPhase - 0.85) * 0.44 - 0.16;
              leftWingTip.rotation.z = THREE.MathUtils.damp(leftWingTip.rotation.z, tipFlex, 16, safeDt);
              rightWingTip.rotation.z = THREE.MathUtils.damp(rightWingTip.rotation.z, -tipFlex, 16, safeDt);
              leftWingTip.rotation.y = THREE.MathUtils.damp(leftWingTip.rotation.y, Math.cos(wPhase - 0.6) * 0.18, 14, safeDt);
              rightWingTip.rotation.y = THREE.MathUtils.damp(rightWingTip.rotation.y, -Math.cos(wPhase - 0.6) * 0.18, 14, safeDt);
            }

            // Subtle buoyant aerodynamic lift synced with each heavy wing downstroke
            bodyPivot.position.y += Math.max(0, -downstrokeWave) * 0.18;
          } else {
            const flap = Math.sin(elapsedSec * (isCharging ? 15.5 : 8.2) + e.id) * 0.6;
            leftWing.rotation.z = flap;
            rightWing.rotation.z = -flap;
          }
        }

        if (tailGroup) {
          const tailFreq = isCharging ? 9.5 : 4.2;
          tailGroup.rotation.y = Math.sin(elapsedSec * tailFreq + e.id) * 0.34;
          tailGroup.rotation.x = Math.cos(elapsedSec * (tailFreq * 0.7) + e.id) * 0.1;
        }

        if (orbitGroup) {
          orbitGroup.rotation.y = elapsedSec * 2.5 + e.id;
        }
        if (secondaryOrbit) {
          secondaryOrbit.rotation.y = -elapsedSec * 3.2;
          secondaryOrbit.rotation.x = elapsedSec * 1.8;
        }

        // 80ms Emissive White->Red Hit Flash + Impact Squash/Stretch + Subtle Idle Breath Scale
        const hitActive = flashTimer80ms > 0;
        const hitXZ = hitActive ? 1.15 : 1 - breath * 0.012 * idleW;
        const hitY = hitActive ? 0.85 : 1 + breath * 0.022 * idleW;
        bodyPivot.scale.set(baseScaleX * hitXZ, baseScaleY * hitY, baseScaleZ * hitXZ);

        const flashHex = flashTimer80ms > 0.04 ? 0xffffff : 0xef4444;
        const flashIntensity = flashTimer80ms > 0.04 ? 2.1 : 1.65;
        for (let i = 0; i < coreMaterials.length; i++) {
          const m = coreMaterials[i];
          if (hitActive) {
            m.emissive.setHex(flashHex);
            m.emissiveIntensity = flashIntensity;
          } else {
            m.emissive.setHex(baseEmissives[i]);
            m.emissiveIntensity = baseEmissiveIntensities[i];
          }
        }
      },
      setDeathState: (progress: number) => {
        const p = Math.max(0, Math.min(1, progress));
        // Phase 1 (0..0.48): heavy articulated backward collapse; Phase 2 (0.48..1): settle bounce + arcane dissolve
        const fallT = Math.min(1, p / 0.48);
        const fallEase = 1 - Math.pow(1 - fallT, 3);
        const impactBounce = p > 0.48 ? Math.sin(Math.min(1, (p - 0.48) / 0.22) * Math.PI) * 0.09 : 0;
        const dissolveT = Math.max(0, (p - 0.45) / 0.55);

        bodyPivot.rotation.x = -fallEase * (Math.PI * 0.48);
        bodyPivot.rotation.z = fallEase * 0.34 * deathFallDir;
        bodyPivot.position.y = Math.sin(fallT * Math.PI) * 0.24 - fallEase * 0.42 + impactBounce;
        bodyPivot.position.z = -fallEase * 0.45;

        // Articulate head, torso, arms & legs dynamically during fall
        if (headGroup) {
          headGroup.rotation.x = -0.55 * fallEase;
          headGroup.rotation.z = 0.45 * deathFallDir * fallEase;
        }
        if (torsoGroup) {
          torsoGroup.rotation.x = defaultTorsoPitch - 0.32 * fallEase;
          torsoGroup.rotation.y = 0.38 * deathFallDir * fallEase;
        }
        if (leftArm) {
          leftArm.rotation.x = -0.95 * fallEase;
          leftArm.rotation.z = -0.88 * fallEase;
        }
        if (rightArm) {
          rightArm.rotation.x = -0.82 * fallEase;
          rightArm.rotation.z = 0.92 * fallEase;
        }
        if (leftLimb) {
          leftLimb.rotation.x = 0.48 * fallEase;
        }
        if (rightLimb) {
          rightLimb.rotation.x = -0.35 * fallEase;
        }

        // Preserve silhouette during fall, then shrink cleanly as arcane smoke rises
        const shrink = Math.max(0.01, 1 - Math.pow(dissolveT, 1.35));
        bodyPivot.scale.set(baseScaleX * shrink, baseScaleY * shrink, baseScaleZ * shrink);
        shadow.scale.set(radiusM * 1.42 * baseScaleX * shrink, 1, radiusM * 1.42 * baseScaleZ * shrink);

        for (let i = 0; i < coreMaterials.length; i++) {
          const m = coreMaterials[i];
          m.emissive.setHex(p < 0.18 ? 0xffffff : p < 0.4 ? 0xef4444 : accentHex);
          m.emissiveIntensity = (1 - p * 0.7) * 2.2;
        }
      },
    };
  }

  public createCompanionDragonRig(
    dragonId: DragonId | 'kael_guardian' | 'lunara_guardian',
    evolutionStage: DragonEvolutionStage = 'jovem'
  ): CompanionDragonRig3D {
    return buildCompanionDragonAAARig(
      dragonId,
      this.getKaelPbr(),
      this.shadowPlaneGeo,
      this.shadowMat,
      this.castShadows,
      this.isMobileEco,
      evolutionStage
    );
  }

  public disposeEnemyRig(rig: EnemyRig3D): void {
    // O(N) deterministic cleanup of all per-instance materials; shared geometries & shadowMat remain intact
    for (let i = 0; i < rig.ownedMaterials.length; i++) {
      rig.ownedMaterials[i].dispose();
    }
  }

  public dispose(): void {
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
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}
