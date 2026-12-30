import * as THREE from 'three';
import { BossId, MonsterTypeId } from '../../types/game';
import { EnemyEntity } from '../engine';
import { safeDamp } from './graphicsIntegrity';
import { computeBloomEmissiveIntensity, toWorldSize } from './materials';
import { CreatureGeometryBank } from './creatureAnatomy3d';
import { CreaturePbrPack } from './creatureTextures3d';
import type { EnemyRig3D } from './models3d';

export class MonsterMaterialPool {
  private readonly mats: THREE.Material[] = [];
  private readonly darkByKey = new Map<string, THREE.MeshStandardMaterial>();
  private readonly eyeByHex = new Map<number, THREE.MeshStandardMaterial>();
  private readonly lodByKey = new Map<string, THREE.MeshBasicMaterial>();
  private readonly fastTier: boolean;
  private leatherMat: THREE.MeshStandardMaterial | null = null;
  private forgedSteelMat: THREE.MeshStandardMaterial | null = null;
  private rustedIronMat: THREE.MeshStandardMaterial | null = null;
  private goldTrimMat: THREE.MeshStandardMaterial | null = null;
  private boneMat: THREE.MeshStandardMaterial | null = null;

  constructor(isFastMaterialTier = false) {
    this.fastTier = isFastMaterialTier;
  }

  private track<T extends THREE.Material>(mat: T): T {
    this.mats.push(mat);
    return mat;
  }

  private makeTierMaterial(
    params: THREE.MeshStandardMaterialParameters
  ): THREE.MeshStandardMaterial {
    if (!this.fastTier) {
      return this.track(new THREE.MeshStandardMaterial(params));
    }
    const lambert = new THREE.MeshLambertMaterial({
      color: params.color,
      map: params.map,
      emissive: params.emissive,
      emissiveIntensity: params.emissiveIntensity,
      transparent: params.transparent,
      opacity: params.opacity,
      side: params.side,
    });
    return this.track(lambert as unknown as THREE.MeshStandardMaterial);
  }

  public getLeather(pbr: CreaturePbrPack): THREE.MeshStandardMaterial {
    if (!this.leatherMat) {
      this.leatherMat = this.makeTierMaterial({
        color: 0x462c1c,
        normalMap: pbr.fabricNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: pbr.fabricRoughness,
        roughness: 0.82,
        metalness: 0.08,
      });
    }
    return this.leatherMat;
  }

  public getForgedSteel(pbr: CreaturePbrPack): THREE.MeshStandardMaterial {
    if (!this.forgedSteelMat) {
      this.forgedSteelMat = this.makeTierMaterial({
        color: 0x5d6574,
        normalMap: pbr.forgedMetalNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: pbr.forgedMetalRoughness,
        roughness: 0.36,
        metalness: 0.86,
      });
    }
    return this.forgedSteelMat;
  }

  public getRustedIron(pbr: CreaturePbrPack): THREE.MeshStandardMaterial {
    if (!this.rustedIronMat) {
      this.rustedIronMat = this.makeTierMaterial({
        color: 0x6b4632,
        normalMap: pbr.forgedMetalNormal,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughnessMap: pbr.forgedMetalRoughness,
        roughness: 0.58,
        metalness: 0.7,
      });
    }
    return this.rustedIronMat;
  }

  public getGoldTrim(pbr: CreaturePbrPack): THREE.MeshStandardMaterial {
    if (!this.goldTrimMat) {
      this.goldTrimMat = this.makeTierMaterial({
        color: 0xcfa144,
        normalMap: pbr.forgedMetalNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: pbr.forgedMetalRoughness,
        roughness: 0.28,
        metalness: 0.92,
      });
    }
    return this.goldTrimMat;
  }

  public getBone(pbr: CreaturePbrPack): THREE.MeshStandardMaterial {
    if (!this.boneMat) {
      this.boneMat = this.makeTierMaterial({
        color: 0xded5be,
        map: pbr.boneColor,
        normalMap: pbr.boneNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughnessMap: pbr.boneRoughness,
        roughness: 0.72,
        metalness: 0.05,
      });
    }
    return this.boneMat;
  }

  public getDark(
    primaryHex: number,
    useCloth: boolean,
    pbr: CreaturePbrPack
  ): THREE.MeshStandardMaterial {
    const key = `${primaryHex}_${useCloth ? 'c' : 'f'}`;
    let mat = this.darkByKey.get(key);
    if (!mat) {
      mat = this.makeTierMaterial({
        color: new THREE.Color(primaryHex).multiplyScalar(0.42),
        normalMap: useCloth ? pbr.fabricNormal : pbr.fleshNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: useCloth ? pbr.fabricRoughness : pbr.fleshRoughness,
        roughness: 0.84,
        metalness: 0.14,
      });
      this.darkByKey.set(key, mat);
    }
    return mat;
  }

  public getEyeGlow(eyeHex: number): THREE.MeshStandardMaterial {
    let mat = this.eyeByHex.get(eyeHex);
    if (!mat) {
      const eyeEmissiveCol = new THREE.Color(eyeHex).lerp(new THREE.Color(0xffffff), 0.14);
      const eyeBloomIntensity = computeBloomEmissiveIntensity(eyeEmissiveCol, 1.65, 2.35, 4.8);
      mat = this.makeTierMaterial({
        color: eyeHex,
        emissive: eyeEmissiveCol,
        emissiveIntensity: eyeBloomIntensity,
        roughness: 0.14,
        metalness: 0.08,
      });
      this.eyeByHex.set(eyeHex, mat);
    }
    return mat;
  }

  public getLod(accentHex: number, isBoss: boolean): THREE.MeshBasicMaterial {
    const key = `${accentHex}_${isBoss ? 1 : 0}`;
    let mat = this.lodByKey.get(key);
    if (!mat) {
      mat = this.track(
        new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: isBoss ? 0.36 : 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.lodByKey.set(key, mat);
    }
    return mat;
  }

  public dispose(): void {
    for (let i = 0; i < this.mats.length; i++) {
      this.mats[i].dispose();
    }
    this.mats.length = 0;
    this.darkByKey.clear();
    this.eyeByHex.clear();
    this.lodByKey.clear();
    this.leatherMat = null;
    this.forgedSteelMat = null;
    this.rustedIronMat = null;
    this.goldTrimMat = null;
    this.boneMat = null;
  }
}

export interface EnemyBuildContext {
  enemy: EnemyEntity;
  geos: CreatureGeometryBank;
  pbr: CreaturePbrPack;
  shadowPlaneGeo: THREE.BufferGeometry;
  shadowMat: THREE.Material;
  castShadows: boolean;
  isMobileEco: boolean;
  isFastMaterialTier?: boolean;
  materialPool?: MonsterMaterialPool;
}

function makeMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  castShadows: boolean,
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
  m.castShadow = castShadows;
  m.receiveShadow = castShadows;
  return m;
}

function keepDetailMat<T extends THREE.Object3D>(obj: T): T {
  obj.userData.preserveDetailMaterial = true;
  return obj;
}

function addRecessedEyes(
  head: THREE.Group,
  geos: CreatureGeometryBank,
  eyeMat: THREE.Material,
  castShadows: boolean,
  spreadX: number,
  y: number,
  z: number,
  scale = 1
): void {
  head.add(keepDetailMat(makeMesh(geos.eyeOrbGeo, eyeMat, false, 1.15 * scale, 0.78 * scale, 0.85 * scale, -spreadX, y, z)));
  head.add(keepDetailMat(makeMesh(geos.eyeOrbGeo, eyeMat, false, 1.15 * scale, 0.78 * scale, 0.85 * scale, spreadX, y, z)));
  void castShadows;
}

export function buildRealisticEnemyRig(ctx: EnemyBuildContext): EnemyRig3D {
  const { enemy, geos, pbr, shadowPlaneGeo, shadowMat, castShadows, materialPool, isFastMaterialTier } = ctx;
  const useFastLambert = Boolean(isFastMaterialTier || ctx.isMobileEco);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  let seed = ((enemy.id * 2654435761) ^ 0x9e3779b9) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const isBoss = enemy.kind === 'boss';
  // Chefe territorial: silhueta de titã bípede (corpo, cabeça, braços) na
  // cor do elemento dele, com escala contida — antes herdava o dragão do
  // mapa gigante e a asa/bloco escuro engolia a câmera na luta.
  const isTerritorialBoss = Boolean(enemy.isTerritorialBoss);
  const radiusM = isTerritorialBoss
    ? Math.min(toWorldSize(enemy.radius), 1.3)
    : toWorldSize(enemy.radius);
  const scaleJitter = isBoss ? 1.0 : 0.92 + rand() * 0.18;
  const widthJitter = isBoss ? 1.0 : 0.94 + rand() * 0.13;
  const baseScaleX = scaleJitter * widthJitter;
  const baseScaleY = scaleJitter * (isBoss ? 1.0 : 0.94 + rand() * 0.13);
  const baseScaleZ = scaleJitter;
  const baseLeanX = isBoss ? 0.0 : (rand() - 0.5) * 0.12;
  const baseCantZ = isBoss ? 0.0 : (rand() - 0.5) * 0.08;
  const variantIdx = Math.floor(rand() * 4);

  const hueShift = isBoss ? 0 : (rand() - 0.5) * 0.05;
  const satShift = isBoss ? 0 : (rand() - 0.5) * 0.09;
  const lightShift = isBoss ? 0 : (rand() - 0.5) * 0.07;

  const shiftColor = (hex: number, hMul = 1, lMul = 1) =>
    new THREE.Color(hex).offsetHSL(hueShift * hMul, satShift, lightShift * lMul);

  const primaryHex = new THREE.Color(enemy.primaryColor).getHex();
  const accentHex = new THREE.Color(enemy.accentColor).getHex();
  const glowHex = enemy.glowColor ? new THREE.Color(enemy.glowColor).getHex() : accentHex;

  const coreMaterials: THREE.MeshStandardMaterial[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const baseEmissives: number[] = [];
  const baseEmissiveIntensities: number[] = [];

  const regCore = (
    params: THREE.MeshStandardMaterialParameters,
    baseEmissiveHex = 0x000000,
    baseEmissiveInt = 0
  ): THREE.MeshStandardMaterial => {
    const mat = useFastLambert
      ? (new THREE.MeshLambertMaterial({
          color: params.color,
          map: params.map,
          emissive: baseEmissiveHex !== 0 ? baseEmissiveHex : params.emissive,
          emissiveIntensity: baseEmissiveHex !== 0 ? baseEmissiveInt : (params.emissiveIntensity ?? 1),
          transparent: params.transparent,
          opacity: params.opacity,
          side: params.side,
        }) as unknown as THREE.MeshStandardMaterial)
      : new THREE.MeshStandardMaterial(params);
    if (!useFastLambert && baseEmissiveHex !== 0) {
      mat.emissive.setHex(baseEmissiveHex);
      mat.emissiveIntensity = baseEmissiveInt;
    }
    coreMaterials.push(mat);
    ownedMaterials.push(mat);
    baseEmissives.push(baseEmissiveHex);
    baseEmissiveIntensities.push(baseEmissiveInt);
    return mat;
  };

  // Shared per-rig creature PBR materials
  const mType: MonsterTypeId = enemy.monsterType ?? 'goblin';
  const bossId: BossId = isTerritorialBoss ? 'ancient_colossus' : (enemy.bossId ?? 'drakor');

  const useScaleOnPrimary =
    isBoss && (bossId === 'drakor' || bossId === 'pyrox' || bossId === 'azrak' || bossId === 'infernal_guardian');
  const useFurOnPrimary = mType === 'shadow_wolf' && !isBoss;
  const useChitinOnPrimary = (mType === 'giant_spider' && !isBoss) || (isBoss && bossId === 'vorax');
  const useStoneBarkOnPrimary =
    (mType === 'gargoyle' || mType === 'elemental') && !isBoss ||
    (isBoss && (bossId === 'kryon' || bossId === 'ancient_colossus' || bossId === 'thornax'));
  const useClothOnPrimary =
    (!isBoss && mType === 'shadow_creature') ||
    (isBoss && (bossId === 'malgrath' || bossId === 'umbrax' || bossId === 'soul_lord'));

  const primaryMat = regCore({
    color: shiftColor(primaryHex),
    ...(useScaleOnPrimary ? { map: pbr.scaleColor, aoMap: pbr.scaleAo, aoMapIntensity: 0.42 } : {}),
    normalMap: useScaleOnPrimary
      ? pbr.scaleNormal
      : useFurOnPrimary
        ? pbr.furNormal
        : useChitinOnPrimary
          ? pbr.chitinNormal
          : useStoneBarkOnPrimary
            ? pbr.stoneBarkNormal
            : useClothOnPrimary
              ? pbr.fabricNormal
              : pbr.fleshNormal,
    normalScale: new THREE.Vector2(useScaleOnPrimary ? 0.9 : 0.72, useScaleOnPrimary ? 0.9 : 0.72),
    roughnessMap: useScaleOnPrimary
      ? pbr.scaleRoughness
      : useFurOnPrimary
        ? pbr.furRoughness
        : useChitinOnPrimary
          ? pbr.chitinRoughness
          : useStoneBarkOnPrimary
            ? pbr.stoneBarkRoughness
            : useClothOnPrimary
              ? pbr.fabricRoughness
              : pbr.fleshRoughness,
    roughness: useChitinOnPrimary ? 0.42 : useStoneBarkOnPrimary ? 0.72 : 0.78,
    metalness: useChitinOnPrimary ? 0.24 : useScaleOnPrimary ? 0.22 : 0.08,
  });

  const usePoolForCommon = !isBoss && Boolean(materialPool);

  const darkMat = usePoolForCommon
    ? materialPool!.getDark(primaryHex, useClothOnPrimary, pbr)
    : regCore({
        color: shiftColor(primaryHex, 0.8, 0.8).multiplyScalar(0.42),
        normalMap: useClothOnPrimary ? pbr.fabricNormal : pbr.fleshNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: useClothOnPrimary ? pbr.fabricRoughness : pbr.fleshRoughness,
        roughness: 0.84,
        metalness: 0.14,
      });

  const leatherMat = usePoolForCommon
    ? materialPool!.getLeather(pbr)
    : regCore({
        color: shiftColor(0x462c1c, 1.1, 1.2),
        normalMap: pbr.fabricNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: pbr.fabricRoughness,
        roughness: 0.82,
        metalness: 0.08,
      });

  const forgedSteelMat = usePoolForCommon
    ? materialPool!.getForgedSteel(pbr)
    : regCore({
        color: shiftColor(0x5d6574, 0.5, 1.2),
        normalMap: pbr.forgedMetalNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: pbr.forgedMetalRoughness,
        roughness: 0.36,
        metalness: 0.86,
      });

  const rustedIronMat = usePoolForCommon
    ? materialPool!.getRustedIron(pbr)
    : regCore({
        color: shiftColor(0x6b4632, 0.7, 1.1),
        normalMap: pbr.forgedMetalNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: pbr.forgedMetalRoughness,
        roughness: 0.58,
        metalness: 0.7,
      });

  const goldTrimMat = usePoolForCommon
    ? materialPool!.getGoldTrim(pbr)
    : regCore({
        color: shiftColor(0xcfa144, 0.3, 0.7),
        normalMap: pbr.forgedMetalNormal,
        normalScale: new THREE.Vector2(0.62, 0.62),
        roughnessMap: pbr.forgedMetalRoughness,
        roughness: 0.28,
        metalness: 0.92,
      });

  const boneMat = usePoolForCommon
    ? materialPool!.getBone(pbr)
    : regCore({
        color: shiftColor(0xded5be, 0.3, 0.85),
        map: pbr.boneColor,
        normalMap: pbr.boneNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: pbr.boneRoughness,
        roughness: 0.72,
        metalness: 0.05,
      });

  const accentMat = regCore(
    {
      color: shiftColor(accentHex, 0.5, 0.6),
      roughness: 0.32,
      metalness: 0.52,
      normalMap: pbr.forgedMetalNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
    },
    accentHex,
    0.38
  );

  const finalEyeHex =
    !isBoss && mType === 'goblin'
      ? variantIdx % 2 === 0
        ? 0xfacc15
        : 0xef4444
      : !isBoss && mType === 'orc'
        ? variantIdx % 2 === 0
          ? 0xef4444
          : 0xf97316
        : glowHex;

  let eyeGlowMat: THREE.MeshStandardMaterial;
  if (usePoolForCommon) {
    eyeGlowMat = materialPool!.getEyeGlow(finalEyeHex);
  } else {
    const eyeEmissiveCol = new THREE.Color(finalEyeHex).lerp(new THREE.Color(0xffffff), 0.14);
    const eyeBloomIntensity = computeBloomEmissiveIntensity(eyeEmissiveCol, 1.65, 2.35, 4.8);
    eyeGlowMat = new THREE.MeshStandardMaterial({
      color: finalEyeHex,
      emissive: eyeEmissiveCol,
      emissiveIntensity: eyeBloomIntensity,
      roughness: 0.14,
      metalness: 0.08,
    });
    ownedMaterials.push(eyeGlowMat);
  }

  // Ground contact shadow
  const shadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  shadow.position.y = 0.02;
  shadow.scale.set(radiusM * 1.42 * baseScaleX, 1, radiusM * 1.42 * baseScaleZ);
  root.add(shadow);

  let torsoGroup: THREE.Object3D | undefined;
  let headGroup: THREE.Object3D | undefined;
  let jawPivot: THREE.Object3D | undefined;
  let leftArm: THREE.Object3D | undefined;
  let rightArm: THREE.Object3D | undefined;
  let leftForearm: THREE.Object3D | undefined;
  let rightForearm: THREE.Object3D | undefined;
  let leftLimb: THREE.Object3D | undefined;
  let rightLimb: THREE.Object3D | undefined;
  let leftKnee: THREE.Object3D | undefined;
  let rightKnee: THREE.Object3D | undefined;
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
  let defaultLeftForearmX = -0.22;
  let defaultRightForearmX = -0.22;
  let defaultJawPitch = 0.08;

  const szScale = (v: number) => Math.max(0.5, Math.abs(v) * 0.65);

  const addHumanoidArm = (
    parent: THREE.Object3D,
    side: -1 | 1,
    sx: number,
    sy: number,
    sz: number,
    armMat: THREE.Material,
    forearmMat: THREE.Material,
    withPauldronMat: THREE.Material | null
  ): { shoulder: THREE.Group; forearm: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx, sy, sz);
    if (withPauldronMat) {
      const paul = makeMesh(geos.pauldronGeo, withPauldronMat, castShadows, 0.72 * szScale(sy), 0.72 * szScale(sy), 0.72 * szScale(sy), side * 0.04, 0.04, 0);
      paul.rotation.z = -side * 0.34;
      shoulder.add(paul);
    }
    const upper = makeMesh(geos.limbUpperGeo, armMat, castShadows, 1, 1, 1, 0, -0.18, 0);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.36, 0.01);
    elbowPivot.rotation.x = -0.22;
    const elbowCap = makeMesh(geos.jointBridgeGeo, armMat, castShadows, 1.05, 1.05, 1.05, 0, 0, 0);
    const fore = makeMesh(geos.limbForearmGeo, forearmMat, castShadows, 1, 1, 1, 0, -0.16, 0.01);
    const hand = makeMesh(geos.clawedHandGeo, armMat, castShadows, 1.05, 1.05, 1.05, 0, -0.38, 0.03);
    hand.rotation.x = -0.14;
    elbowPivot.add(elbowCap, fore, hand);

    shoulder.add(upper, elbowPivot);
    parent.add(shoulder);
    return { shoulder, forearm: elbowPivot };
  };

  const addSculptedMonsterLeg = (
    parent: THREE.Object3D,
    px: number,
    py: number,
    pz: number,
    widthScale: number,
    lengthScale: number,
    thighMat: THREE.Material,
    shinMat: THREE.Material,
    footMat: THREE.Material,
    clawedFoot = true
  ): { hip: THREE.Group; knee: THREE.Group } => {
    const leg = new THREE.Group();
    leg.position.set(px, py, pz);
    const thigh = makeMesh(
      geos.limbUpperGeo,
      thighMat,
      castShadows,
      widthScale,
      lengthScale * 0.56,
      widthScale,
      0,
      -0.16 * lengthScale,
      0.015 * lengthScale
    );
    thigh.rotation.x = -0.06;

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.31 * lengthScale, 0.01 * lengthScale);
    const kneeCap = makeMesh(
      geos.jointBridgeGeo,
      thighMat,
      castShadows,
      widthScale * 0.96,
      widthScale * 0.96,
      widthScale * 0.96,
      0,
      0,
      0
    );
    const shin = makeMesh(
      geos.limbForearmGeo,
      shinMat,
      castShadows,
      widthScale * 0.96,
      lengthScale * 0.62,
      widthScale * 0.96,
      0,
      -0.13 * lengthScale,
      -0.03 * lengthScale
    );
    shin.rotation.x = 0.08;
    const foot = makeMesh(
      clawedFoot ? geos.clawedHandGeo : geos.dragonScalePlateGeo,
      footMat,
      castShadows,
      widthScale * 0.92,
      widthScale * 0.72,
      widthScale * 1.15,
      0,
      -0.32 * lengthScale,
      0.07 * widthScale
    );
    foot.rotation.x = clawedFoot ? Math.PI * 0.48 : 0.08;
    kneePivot.add(kneeCap, shin, foot);

    leg.add(thigh, kneePivot);
    parent.add(leg);
    return { hip: leg, knee: kneePivot };
  };

  // ============================================================================
  // BOSS BUILDERS (15 DISTINCT AAA BOSSES)
  // ============================================================================
  if (isBoss) {
    const s = radiusM * 0.98;
    const isDragonOrSeraph =
      bossId === 'drakor' ||
      bossId === 'pyrox' ||
      bossId === 'solaris' ||
      bossId === 'infernal_guardian' ||
      bossId === 'fallen_angel' ||
      bossId === 'azrak';
    const isNecro = bossId === 'malgrath' || bossId === 'umbrax' || bossId === 'soul_lord';

    if (!isDragonOrSeraph) {
      const bossRing = new THREE.Mesh(geos.orbRingGeo, eyeGlowMat);
      bossRing.rotation.x = Math.PI / 2;
      bossRing.scale.set(radiusM * 2.15, radiusM * 2.15, 0.38);
      bossRing.position.y = 0.07;
      root.add(bossRing);
    }

    if (
      bossId === 'drakor' ||
      bossId === 'pyrox' ||
      bossId === 'azrak' ||
      bossId === 'infernal_guardian'
    ) {
      // DRAKOR / PYROX / AZRAK / INFERNAL GUARDIAN: Winged Abyssal / Volcanic / Void Dragon Titans
      const scaleMat = regCore({
        color:
          bossId === 'pyrox'
            ? 0x5c1a0e
            : bossId === 'azrak'
              ? 0x230b36
              : bossId === 'infernal_guardian'
                ? 0x451212
                : 0x3b1018,
        map: pbr.scaleColor,
        normalMap: pbr.scaleNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        aoMap: pbr.scaleAo,
        aoMapIntensity: 0.45,
        roughnessMap: pbr.scaleRoughness,
        roughness: 0.36,
        metalness: 0.56,
      });

      const wingMembraneMat = regCore(
        {
          color: bossId === 'azrak' ? 0x1a0728 : bossId === 'pyrox' ? 0x2e0b06 : 0x250a12,
          normalMap: pbr.fleshNormal,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughness: 0.68,
          metalness: 0.14,
          side: THREE.DoubleSide,
        },
        bossId === 'pyrox' ? 0x7c2d12 : bossId === 'azrak' ? 0x4c1d95 : 0x450a0a,
        0.32
      );

      defaultTorsoPitch = 0.22;
      const tg = new THREE.Group();
      tg.position.set(0, 0.88 * s, 0.04 * s);

      // Muscular draconic chest + armored chest scale plates
      const torso = makeMesh(geos.dragonTorsoGeo, primaryMat, castShadows, 1.08 * s, 1.15 * s, 1.08 * s, 0, -0.05 * s, 0);
      torso.rotation.x = 0.28;
      tg.add(torso);

      for (let row = 0; row < 4; row++) {
        const plate = makeMesh(
          geos.dragonScalePlateGeo,
          scaleMat,
          castShadows,
          (1.22 - row * 0.14) * s,
          (0.95 - row * 0.08) * s,
          s,
          0,
          (0.84 - row * 0.21) * s,
          (0.36 - row * 0.04) * s
        );
        plate.rotation.x = -0.18;
        tg.add(plate);
      }

      // Volcanic magma fissures on Pyrox / Infernal Guardian
      if (bossId === 'pyrox' || bossId === 'infernal_guardian') {
        tg.add(makeMesh(geos.crystalMonolithGeo, eyeGlowMat, false, 0.48 * s, 0.42 * s, 0.32 * s, 0, 0.62 * s, 0.32 * s));
      }

      // Dorsal spine ridge
      for (let sp = 0; sp < 5; sp++) {
        const spScale = (1.15 - sp * 0.14) * s;
        const spine = makeMesh(
          geos.dragonSpineGeo,
          accentMat,
          castShadows,
          spScale,
          spScale * 1.4,
          spScale,
          0,
          (0.98 - sp * 0.22) * s,
          (-0.34 - sp * 0.03) * s
        );
        spine.rotation.x = -0.58;
        tg.add(spine);
      }

      // S-curve Neck + Horned Dragon Skull & Articulated Jaw
      const neck = makeMesh(geos.dragonNeckGeo, primaryMat, castShadows, 1.05 * s, 1.05 * s, 1.05 * s, 0, 0.96 * s, 0.06 * s);
      tg.add(neck);

      const hg = new THREE.Group();
      hg.position.set(0, 1.56 * s, 0.44 * s);
      const skull = makeMesh(geos.dragonSkullGeo, scaleMat, castShadows, 1.24 * s, 1.15 * s, 1.28 * s, 0, 0.04 * s, 0.04 * s);
      const bossJaw = new THREE.Group();
      bossJaw.position.set(0, -0.09 * s, 0.04 * s);
      const lowerJaw = makeMesh(geos.dragonJawGeo, darkMat, castShadows, 1.05 * s, 0.9 * s, 1.08 * s, 0, -0.03 * s, 0.1 * s);
      bossJaw.add(lowerJaw);
      defaultJawPitch = 0.18;
      bossJaw.rotation.x = defaultJawPitch;
      jawPivot = bossJaw;
      hg.add(skull, bossJaw);

      // Fangs inside upper & lower jaws
      for (const side of [-1, 1]) {
        const fang = keepDetailMat(makeMesh(geos.fangGeo, boneMat, castShadows, 1.1 * s, 1.2 * s, 1.1 * s, side * 0.12 * s, -0.04 * s, 0.42 * s));
        fang.rotation.x = Math.PI;
        hg.add(fang);

        const lowerFang = keepDetailMat(makeMesh(geos.fangGeo, boneMat, castShadows, 0.88 * s, 0.95 * s, 0.88 * s, side * 0.1 * s, 0.02 * s, 0.34 * s));
        bossJaw.add(lowerFang);
      }

      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.18 * s, 0.08 * s, 0.2 * s, 1.35 * s);

      for (const side of [-1, 1]) {
        const horn = makeMesh(geos.curvedHornGeo, forgedSteelMat, castShadows, side * 1.45 * s, 1.55 * s, 1.45 * s, side * 0.18 * s, 0.14 * s, -0.08 * s);
        horn.rotation.set(-0.45, 0, -side * 0.34);
        hg.add(horn);
      }
      headGroup = hg;
      tg.add(hg);

      // Muscular Dragon Forearms / Clawed Limbs
      defaultLeftArmX = -0.3;
      defaultRightArmX = -0.3;
      leftArm = new THREE.Group();
      leftArm.position.set(-0.56 * s, 0.88 * s, 0.16 * s);
      leftArm.add(makeMesh(geos.limbUpperGeo, primaryMat, castShadows, 1.35 * s, 1.2 * s, 1.35 * s, 0, -0.22 * s, 0));
      leftArm.add(makeMesh(geos.clawedHandGeo, scaleMat, castShadows, 1.45 * s, 1.45 * s, 1.45 * s, 0, -0.52 * s, 0.1 * s));

      rightArm = new THREE.Group();
      rightArm.position.set(0.56 * s, 0.88 * s, 0.16 * s);
      rightArm.add(makeMesh(geos.limbUpperGeo, primaryMat, castShadows, 1.35 * s, 1.2 * s, 1.35 * s, 0, -0.22 * s, 0));
      rightArm.add(makeMesh(geos.clawedHandGeo, scaleMat, castShadows, 1.45 * s, 1.45 * s, 1.45 * s, 0, -0.52 * s, 0.1 * s));

      // Infernal Guardian wields blazing abyssal warhammer; Azrak wields Void Soulblade
      if (bossId === 'infernal_guardian') {
        const haft = makeMesh(geos.limbForearmGeo, forgedSteelMat, castShadows, 0.65 * s, 2.5 * s, 0.65 * s, 0, -0.45 * s, 0.45 * s);
        haft.rotation.x = Math.PI / 2;
        const head = makeMesh(geos.warhammerHeadGeo, forgedSteelMat, castShadows, 1.25 * s, 1.25 * s, 1.25 * s, 0, -0.45 * s, 0.96 * s);
        const core = makeMesh(geos.crystalMonolithGeo, eyeGlowMat, false, 0.55 * s, 0.55 * s, 0.55 * s, 0, -0.45 * s, 0.96 * s);
        rightArm.add(haft, head, core);
      } else if (bossId === 'azrak') {
        const blade = makeMesh(geos.greatswordBladeGeo, eyeGlowMat, castShadows, 1.25 * s, 1.25 * s, 1.4 * s, 0, -0.42 * s, 0.72 * s);
        const guard = makeMesh(geos.dragonScalePlateGeo, goldTrimMat, castShadows, 0.85 * s, 0.55 * s, 0.55 * s, 0, -0.42 * s, 0.2 * s);
        rightArm.add(blade, guard);
      }
      tg.add(leftArm, rightArm);

      // Two-Stage Articulated Draconic Wings
      leftWing = new THREE.Group();
      leftWing.position.set(-0.34 * s, 0.96 * s, -0.22 * s);
      leftWing.add(makeMesh(geos.dragonWingInnerGeo, wingMembraneMat, castShadows, -1.18 * s, 1.12 * s, 1.18 * s, 0, 0, 0));
      leftWingTip = new THREE.Group();
      leftWingTip.position.set(-1.12 * s, 0.31 * s, 0);
      leftWingTip.add(makeMesh(geos.dragonWingOuterGeo, wingMembraneMat, castShadows, -1.16 * s, 1.12 * s, 1.16 * s, 0, 0, 0));
      leftWing.add(leftWingTip);

      rightWing = new THREE.Group();
      rightWing.position.set(0.34 * s, 0.96 * s, -0.22 * s);
      rightWing.add(makeMesh(geos.dragonWingInnerGeo, wingMembraneMat, castShadows, 1.18 * s, 1.12 * s, 1.18 * s, 0, 0, 0));
      rightWingTip = new THREE.Group();
      rightWingTip.position.set(1.12 * s, 0.31 * s, 0);
      rightWingTip.add(makeMesh(geos.dragonWingOuterGeo, wingMembraneMat, castShadows, 1.16 * s, 1.12 * s, 1.16 * s, 0, 0, 0));
      rightWing.add(rightWingTip);
      tg.add(leftWing, rightWing);

      // Sweeping Tail
      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.14 * s, -0.34 * s);
      tailGroup.add(makeMesh(geos.dragonTailGeo, scaleMat, castShadows, 1.2 * s, 1.2 * s, 1.25 * s, 0, 0, 0));
      tailGroup.add(makeMesh(geos.dragonSpineGeo, accentMat, castShadows, 1.2 * s, 1.4 * s, 1.2 * s, 0, 0.18 * s, -1.35 * s));
      tg.add(tailGroup);

      torsoGroup = tg;
      bodyPivot.add(tg);

      // 4 Digitigrade Clawed Dragon Legs
      const dLegFL = addSculptedMonsterLeg(bodyPivot, -0.36 * s, 0.8 * s, 0.08 * s, 1.38 * s, 1.24 * s, primaryMat, scaleMat, forgedSteelMat, true);
      const dLegFR = addSculptedMonsterLeg(bodyPivot, 0.36 * s, 0.8 * s, 0.08 * s, 1.38 * s, 1.24 * s, primaryMat, scaleMat, forgedSteelMat, true);
      leftLimb = dLegFL.hip;
      rightLimb = dLegFR.hip;
      leftKnee = dLegFL.knee;
      rightKnee = dLegFR.knee;
      hindLeftLimb = addSculptedMonsterLeg(bodyPivot, -0.34 * s, 0.68 * s, -0.28 * s, 1.26 * s, 1.08 * s, darkMat, scaleMat, forgedSteelMat, true).hip;
      hindRightLimb = addSculptedMonsterLeg(bodyPivot, 0.34 * s, 0.68 * s, -0.28 * s, 1.26 * s, 1.08 * s, darkMat, scaleMat, forgedSteelMat, true).hip;

      // Azrak: 5 Orbiting Stolen Dragon Soul Orbs
      if (bossId === 'azrak') {
        orbitGroup = new THREE.Group();
        orbitGroup.position.y = 1.45 * s;
        const soulColors = [0xf97316, 0x38bdf8, 0xa855f7, 0x10b981, 0xfef08a];
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5;
          const orbMat = new THREE.MeshStandardMaterial({
            color: soulColors[i],
            emissive: soulColors[i],
            emissiveIntensity: 2.1,
            roughness: 0.15,
          });
          ownedMaterials.push(orbMat);
          orbitGroup.add(
            keepDetailMat(
              makeMesh(geos.eyeOrbGeo, orbMat, false, 2.2 * s, 2.2 * s, 2.2 * s, Math.cos(a) * 1.12 * s, Math.sin(a * 2) * 0.18 * s, Math.sin(a) * 1.12 * s)
            )
          );
        }
        bodyPivot.add(orbitGroup);
      }
    } else if (bossId === 'solaris' || bossId === 'fallen_angel') {
      // SOLARIS / FALLEN ANGEL: Corrupted Seraphim Armored Knight with Sweeping Feathered Wings, Halo & Greatsword
      const isFallen = bossId === 'fallen_angel';
      const armorMat = regCore({
        color: isFallen ? 0x382a1e : 0x854d0e,
        bumpMap: pbr.forgedMetalBump,
        bumpScale: 0.036,
        roughnessMap: pbr.forgedMetalRoughness,
        roughness: 0.3,
        metalness: 0.88,
      });
      const featherWingMat = regCore(
        {
          color: isFallen ? 0x1e1326 : 0xfef3c7,
          bumpMap: pbr.fabricBump,
          bumpScale: 0.025,
          roughness: 0.56,
          metalness: 0.18,
          side: THREE.DoubleSide,
        },
        isFallen ? 0x7c2d12 : 0xd97706,
        isFallen ? 0.32 : 0.45
      );

      defaultTorsoPitch = 0.08;
      const tg = new THREE.Group();
      tg.position.set(0, 0.92 * s, 0);

      tg.add(makeMesh(geos.muscularTorsoGeo, armorMat, castShadows, 1.35 * s, 1.28 * s, 1.25 * s, 0, 0.42 * s, 0));
      tg.add(makeMesh(geos.tatteredRobeGeo, isFallen ? darkMat : goldTrimMat, castShadows, 1.05 * s, 0.96 * s, 1.05 * s, 0, -0.52 * s, 0));
      tg.add(makeMesh(geos.dragonScalePlateGeo, goldTrimMat, castShadows, 1.12 * s, 0.92 * s, 1.0 * s, 0, 0.62 * s, 0.32 * s));

      const hg = new THREE.Group();
      hg.position.set(0, 1.16 * s, 0.02 * s);
      hg.add(makeMesh(geos.humanoidCraniumGeo, armorMat, castShadows, 1.15 * s, 1.18 * s, 1.15 * s, 0, 0, 0));
      const halo = makeMesh(geos.seraphHaloGeo, eyeGlowMat, false, 1.1 * s, 1.1 * s, 1.1 * s, 0, 0.24 * s, -0.14 * s);
      halo.rotation.x = 0.28;
      hg.add(halo);
      if (isFallen) {
        for (const side of [-1, 1]) {
          const horn = makeMesh(geos.curvedHornGeo, forgedSteelMat, castShadows, side * s, 1.1 * s, s, side * 0.16 * s, 0.12 * s, -0.02 * s);
          horn.rotation.set(-0.35, 0, -side * 0.32);
          hg.add(horn);
        }
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.11 * s, 0.03 * s, 0.22 * s, 1.05 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.2;
      defaultRightArmX = -0.38;
      const solLArm = addHumanoidArm(tg, -1, -0.56 * s, 0.8 * s, 0, armorMat, goldTrimMat, goldTrimMat);
      solLArm.shoulder.scale.setScalar(1.06 * s);
      leftArm = solLArm.shoulder;
      leftForearm = solLArm.forearm;

      const solRArm = addHumanoidArm(tg, 1, 0.56 * s, 0.8 * s, 0, armorMat, goldTrimMat, goldTrimMat);
      solRArm.shoulder.scale.setScalar(1.06 * s);
      rightArm = solRArm.shoulder;
      rightForearm = solRArm.forearm;
      rightForearm.add(keepDetailMat(makeMesh(geos.greatswordBladeGeo, eyeGlowMat, castShadows, 1.08, 1.08, 1.3, 0, -0.38, 0.72)));
      rightForearm.add(makeMesh(geos.dragonScalePlateGeo, goldTrimMat, castShadows, 0.85, 0.42, 0.52, 0, -0.38, 0.16));

      // Sweeping Seraphim Feathered Wings
      leftWing = new THREE.Group();
      leftWing.position.set(-0.3 * s, 0.78 * s, -0.22 * s);
      leftWing.add(makeMesh(geos.seraphWingGeo, featherWingMat, castShadows, -1.25 * s, 1.18 * s, 1.25 * s, 0, 0, 0));

      rightWing = new THREE.Group();
      rightWing.position.set(0.3 * s, 0.78 * s, -0.22 * s);
      rightWing.add(makeMesh(geos.seraphWingGeo, featherWingMat, castShadows, 1.25 * s, 1.18 * s, 1.25 * s, 0, 0, 0));
      tg.add(leftWing, rightWing);

      torsoGroup = tg;
      bodyPivot.add(tg);

      const sLegL = addSculptedMonsterLeg(bodyPivot, -0.24 * s, 0.88 * s, 0, 1.22 * s, 1.36 * s, armorMat, goldTrimMat, armorMat, false);
      const sLegR = addSculptedMonsterLeg(bodyPivot, 0.24 * s, 0.88 * s, 0, 1.22 * s, 1.36 * s, armorMat, goldTrimMat, armorMat, false);
      leftLimb = sLegL.hip;
      rightLimb = sLegR.hip;
      leftKnee = sLegL.knee;
      rightKnee = sLegR.knee;
    } else if (isNecro) {
      // MALGRATH / UMBRAX / SOUL LORD: Lich Sovereign in Tattered Robes, Bone Cuirass, Crowned Skull & Great Scythe
      const tg = new THREE.Group();
      tg.position.set(0, 0.34 * s, 0);

      tg.add(makeMesh(geos.tatteredRobeGeo, primaryMat, castShadows, 1.32 * s, 1.55 * s, 1.32 * s, 0, 0, 0));
      tg.add(makeMesh(geos.ribcageGeo, boneMat, castShadows, 1.12 * s, 1.05 * s, 1.05 * s, 0, 0.92 * s, 0.08 * s));
      const cape = makeMesh(geos.capeGeo, darkMat, castShadows, 1.28 * s, 1.38 * s, 1.0 * s, 0, 1.52 * s, -0.26 * s);
      cape.rotation.x = 0.14;
      tg.add(cape);

      const hg = new THREE.Group();
      hg.position.set(0, 1.72 * s, 0.04 * s);
      hg.add(makeMesh(geos.hoodedCowlGeo, darkMat, castShadows, 1.18 * s, 1.28 * s, 1.22 * s, 0, 0.04 * s, -0.02 * s));
      hg.add(makeMesh(geos.humanoidCraniumGeo, boneMat, castShadows, 1.05 * s, 1.08 * s, 1.05 * s, 0, 0.02 * s, 0.08 * s));
      const necroJaw = new THREE.Group();
      necroJaw.position.set(0, -0.1 * s, 0.06 * s);
      necroJaw.add(makeMesh(geos.jawGeo, boneMat, castShadows, 0.95 * s, 0.85 * s, 0.95 * s, 0, -0.04 * s, 0.08 * s));
      defaultJawPitch = 0.1;
      necroJaw.rotation.x = defaultJawPitch;
      jawPivot = necroJaw;
      hg.add(necroJaw);
      hg.add(keepDetailMat(makeMesh(geos.jaggedCrownGeo, goldTrimMat, castShadows, 0.95 * s, 1.1 * s, 0.95 * s, 0, 0.2 * s, 0.06 * s)));
      if (bossId === 'umbrax') {
        for (const side of [-1, 1]) {
          const h = makeMesh(geos.curvedHornGeo, forgedSteelMat, castShadows, side * 0.9 * s, s, 0.9 * s, side * 0.15 * s, 0.12 * s, 0);
          h.rotation.set(-0.35, 0, -side * 0.28);
          hg.add(h);
        }
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.095 * s, 0.04 * s, 0.26 * s, 1.05 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.25;
      defaultRightArmX = -0.35;
      const necroLArm = addHumanoidArm(tg, -1, -0.52 * s, 1.42 * s, 0.05 * s, boneMat, boneMat, forgedSteelMat);
      necroLArm.shoulder.scale.set(0.92 * s, 1.02 * s, 0.92 * s);
      leftArm = necroLArm.shoulder;
      leftForearm = necroLArm.forearm;

      const necroRArm = addHumanoidArm(tg, 1, 0.52 * s, 1.42 * s, 0.05 * s, boneMat, boneMat, forgedSteelMat);
      necroRArm.shoulder.scale.set(0.92 * s, 1.02 * s, 0.92 * s);
      rightArm = necroRArm.shoulder;
      rightForearm = necroRArm.forearm;

      // Great Necromancer Scythe / Soul Staff
      const staff = makeMesh(geos.limbForearmGeo, darkMat, castShadows, 0.55, 3.5, 0.55, 0, 0.08, 0.28);
      staff.rotation.x = 0.32;
      const scythe = keepDetailMat(makeMesh(geos.scytheBladeGeo, eyeGlowMat, castShadows, 1.12, 1.12, 1.12, 0, 0.72, 0.54));
      scythe.rotation.y = Math.PI / 2;
      rightForearm.add(staff, scythe);

      torsoGroup = tg;
      bodyPivot.add(tg);

      orbitGroup = new THREE.Group();
      orbitGroup.position.y = 1.38 * s;
      const orbCount = bossId === 'soul_lord' ? 5 : 4;
      for (let i = 0; i < orbCount; i++) {
        const a = (i * Math.PI * 2) / orbCount;
        const orbMesh = makeMesh(
          bossId === 'soul_lord' ? geos.humanoidCraniumGeo : geos.crystalMonolithGeo,
          eyeGlowMat,
          false,
          0.42 * s,
          0.42 * s,
          0.42 * s,
          Math.cos(a) * 0.92 * s,
          Math.sin(a * 2) * 0.14 * s,
          Math.sin(a) * 0.92 * s
        );
        orbitGroup.add(orbMesh);
      }
      bodyPivot.add(orbitGroup);
    } else if (bossId === 'goblin_king') {
      // GOBLIN KING: Hulking Scarred Goblin Monarch with Scrap-Gold Crown, Fur Cape, War-Cleaver & Spiked Buckler
      defaultTorsoPitch = 0.24;
      const tg = new THREE.Group();
      tg.position.set(0, 0.72 * s, 0);

      tg.add(makeMesh(geos.muscularTorsoGeo, primaryMat, castShadows, 1.48 * s, 1.24 * s, 1.34 * s, 0, 0.42 * s, 0));
      tg.add(makeMesh(geos.pelvisGeo, leatherMat, castShadows, 1.35 * s, 1.0 * s, 1.25 * s, 0, 0.04 * s, 0));
      const cape = makeMesh(geos.capeGeo, darkMat, castShadows, 1.2 * s, 1.1 * s, 1.0 * s, 0, 0.94 * s, -0.34 * s);
      cape.rotation.x = 0.22;
      tg.add(cape);

      const hg = new THREE.Group();
      hg.position.set(0, 1.02 * s, 0.24 * s);
      hg.add(makeMesh(geos.beastCraniumGeo, primaryMat, castShadows, 1.45 * s, 1.32 * s, 1.45 * s, 0, 0, 0));
      const gkJaw = new THREE.Group();
      gkJaw.position.set(0, -0.1 * s, 0.06 * s);
      gkJaw.add(makeMesh(geos.jawGeo, darkMat, castShadows, 1.22 * s, 0.95 * s, 1.2 * s, 0, -0.04 * s, 0.08 * s));
      for (const side of [-1, 1]) {
        const tusk = keepDetailMat(makeMesh(geos.fangGeo, boneMat, castShadows, 1.0 * s, 1.2 * s, 1.0 * s, side * 0.1 * s, 0.02 * s, 0.22 * s));
        gkJaw.add(tusk);
      }
      defaultJawPitch = 0.12;
      gkJaw.rotation.x = defaultJawPitch;
      jawPivot = gkJaw;
      hg.add(gkJaw);
      hg.add(keepDetailMat(makeMesh(geos.jaggedCrownGeo, goldTrimMat, castShadows, 1.28 * s, 1.25 * s, 1.28 * s, 0, 0.2 * s, 0)));
      for (const side of [-1, 1]) {
        const ear = makeMesh(geos.pointedEarGeo, primaryMat, castShadows, side * 1.6 * s, 1.35 * s, 1.2 * s, side * 0.34 * s, 0.05 * s, -0.02 * s);
        ear.rotation.z = side * 0.28;
        hg.add(ear);
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.12 * s, 0.04 * s, 0.26 * s, 1.1 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.18;
      defaultRightArmX = -0.45;
      const gkLArm = addHumanoidArm(tg, -1, -0.62 * s, 0.72 * s, 0.06 * s, primaryMat, leatherMat, rustedIronMat);
      leftArm = gkLArm.shoulder;
      leftForearm = gkLArm.forearm;
      leftForearm.add(keepDetailMat(makeMesh(geos.spikedBucklerGeo, goldTrimMat, castShadows, 1.22 * s, 1.22 * s, 1.1 * s, -0.14 * s, -0.14 * s, 0.16 * s)));

      const gkRArm = addHumanoidArm(tg, 1, 0.62 * s, 0.72 * s, 0.06 * s, primaryMat, leatherMat, rustedIronMat);
      rightArm = gkRArm.shoulder;
      rightForearm = gkRArm.forearm;
      rightForearm.add(keepDetailMat(makeMesh(geos.cleaverBladeGeo, forgedSteelMat, castShadows, 1.38 * s, 1.38 * s, 1.55 * s, 0, -0.3 * s, 0.26 * s)));

      torsoGroup = tg;
      bodyPivot.add(tg);

      const gkLegL = addSculptedMonsterLeg(bodyPivot, -0.28 * s, 0.72 * s, 0, 1.28 * s, 1.14 * s, primaryMat, leatherMat, rustedIronMat, true);
      const gkLegR = addSculptedMonsterLeg(bodyPivot, 0.28 * s, 0.72 * s, 0, 1.28 * s, 1.14 * s, primaryMat, leatherMat, rustedIronMat, true);
      leftLimb = gkLegL.hip;
      rightLimb = gkLegR.hip;
      leftKnee = gkLegL.knee;
      rightKnee = gkLegR.knee;
    } else if (bossId === 'giant_king' || bossId === 'kryon') {
      // GIANT KING / KRYON: Frost Jotun Monarch vs Crystalline Glacier Colossus
      const isKryon = bossId === 'kryon';
      const iceMat = regCore(
        {
          color: isKryon ? 0x7dd3fc : 0x38bdf8,
          bumpMap: pbr.stoneBarkBump,
          bumpScale: 0.04,
          roughness: 0.22,
          metalness: 0.35,
          transparent: true,
          opacity: 0.9,
        },
        0x0284c7,
        isKryon ? 0.55 : 0.32
      );

      defaultTorsoPitch = 0.08;
      const tg = new THREE.Group();
      tg.position.set(0, 1.02 * s, 0);

      tg.add(makeMesh(isKryon ? geos.rockBustGeo : geos.muscularTorsoGeo, primaryMat, castShadows, 1.68 * s, 1.55 * s, 1.48 * s, 0, 0.52 * s, 0));
      tg.add(makeMesh(geos.crystalMonolithGeo, iceMat, castShadows, 0.95 * s, 1.1 * s, 0.85 * s, 0, 0.62 * s, 0.38 * s));
      for (const side of [-1, 1]) {
        const sp = makeMesh(geos.crystalMonolithGeo, iceMat, castShadows, 0.72 * s, 0.98 * s, 0.72 * s, side * 0.52 * s, 1.05 * s, -0.18 * s);
        sp.rotation.z = -side * 0.42;
        tg.add(sp);
      }

      const hg = new THREE.Group();
      hg.position.set(0, 1.32 * s, 0.08 * s);
      hg.add(makeMesh(isKryon ? geos.crystalMonolithGeo : geos.beastCraniumGeo, isKryon ? iceMat : primaryMat, castShadows, 1.25 * s, 1.15 * s, 1.25 * s, 0, 0.04 * s, 0));
      hg.add(keepDetailMat(makeMesh(geos.jaggedCrownGeo, iceMat, castShadows, 1.15 * s, 1.45 * s, 1.15 * s, 0, 0.24 * s, 0)));
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.12 * s, 0.04 * s, 0.26 * s, 1.25 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.14;
      defaultRightArmX = -0.34;
      const giLArm = addHumanoidArm(tg, -1, -0.78 * s, 0.92 * s, 0, primaryMat, iceMat, iceMat);
      leftArm = giLArm.shoulder;
      leftForearm = giLArm.forearm;
      const giRArm = addHumanoidArm(tg, 1, 0.78 * s, 0.92 * s, 0, primaryMat, iceMat, iceMat);
      rightArm = giRArm.shoulder;
      rightForearm = giRArm.forearm;

      if (!isKryon) {
        const haft = makeMesh(geos.limbForearmGeo, forgedSteelMat, castShadows, 0.72 * s, 2.8 * s, 0.72 * s, 0, -0.28 * s, 0.36 * s);
        haft.rotation.x = Math.PI / 2;
        const hammer = makeMesh(geos.warhammerHeadGeo, iceMat, castShadows, 1.45 * s, 1.45 * s, 1.45 * s, 0, -0.28 * s, 0.92 * s);
        rightForearm.add(haft, hammer);
      } else {
        rightForearm.add(makeMesh(geos.crystalMonolithGeo, iceMat, castShadows, 0.72 * s, 1.15 * s, 0.72 * s, 0, -0.4 * s, 0.1 * s));
      }

      torsoGroup = tg;
      bodyPivot.add(tg);

      const giLegL = addSculptedMonsterLeg(bodyPivot, -0.34 * s, 0.98 * s, 0, 1.5 * s, 1.48 * s, primaryMat, iceMat, iceMat, false);
      const giLegR = addSculptedMonsterLeg(bodyPivot, 0.34 * s, 0.98 * s, 0, 1.5 * s, 1.48 * s, primaryMat, iceMat, iceMat, false);
      leftLimb = giLegL.hip;
      rightLimb = giLegR.hip;
      leftKnee = giLegL.knee;
      rightKnee = giLegR.knee;

      if (isKryon) {
        orbitGroup = new THREE.Group();
        orbitGroup.position.y = 1.45 * s;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI * 2) / 4;
          orbitGroup.add(makeMesh(geos.crystalMonolithGeo, iceMat, false, 0.34 * s, 0.56 * s, 0.34 * s, Math.cos(a) * 1.05 * s, 0, Math.sin(a) * 1.05 * s));
        }
        bodyPivot.add(orbitGroup);
      }
    } else if (bossId === 'ancient_colossus' || bossId === 'thornax') {
      // ANCIENT COLOSSUS / THORNAX: Living Elder-Wood & Stone Forest Titan with Antlers & Glowing Spore Core
      const barkMat = regCore({
        color: isTerritorialBoss ? primaryHex : bossId === 'thornax' ? 0x1b3324 : 0x2c3a2b,
        bumpMap: pbr.stoneBarkBump,
        bumpScale: 0.055,
        roughnessMap: pbr.stoneBarkRoughness,
        roughness: 0.88,
        metalness: 0.06,
      });

      defaultTorsoPitch = 0.14;
      const tg = new THREE.Group();
      tg.position.set(0, 0.96 * s, 0);

      tg.add(makeMesh(geos.rockBustGeo, barkMat, castShadows, 1.72 * s, 1.55 * s, 1.44 * s, 0, 0.54 * s, 0));
      tg.add(makeMesh(geos.crystalMonolithGeo, eyeGlowMat, false, 0.62 * s, 0.72 * s, 0.52 * s, 0, 0.58 * s, 0.42 * s));

      const hg = new THREE.Group();
      hg.position.set(0, 1.24 * s, 0.14 * s);
      hg.add(makeMesh(geos.rockBustGeo, barkMat, castShadows, 0.82 * s, 0.78 * s, 0.85 * s, 0, 0, 0));
      for (const side of [-1, 1]) {
        const ant = makeMesh(geos.elderAntlerGeo, barkMat, castShadows, side * 1.35 * s, 1.35 * s, 1.35 * s, side * 0.2 * s, 0.14 * s, -0.02 * s);
        hg.add(ant);
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.14 * s, 0.05 * s, 0.3 * s, 1.25 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.22;
      defaultRightArmX = -0.28;
      const acLArm = addHumanoidArm(tg, -1, -0.78 * s, 0.88 * s, 0.04 * s, barkMat, primaryMat, barkMat);
      leftArm = acLArm.shoulder;
      leftForearm = acLArm.forearm;
      const acRArm = addHumanoidArm(tg, 1, 0.78 * s, 0.88 * s, 0.04 * s, barkMat, primaryMat, barkMat);
      rightArm = acRArm.shoulder;
      rightForearm = acRArm.forearm;
      rightForearm.add(makeMesh(geos.spikedClubGeo, barkMat, castShadows, 1.25 * s, 1.25 * s, 1.25 * s, 0, -0.34 * s, 0.16 * s));

      torsoGroup = tg;
      bodyPivot.add(tg);

      const acLegL = addSculptedMonsterLeg(bodyPivot, -0.36 * s, 0.92 * s, 0, 1.56 * s, 1.44 * s, barkMat, primaryMat, barkMat, true);
      const acLegR = addSculptedMonsterLeg(bodyPivot, 0.36 * s, 0.92 * s, 0, 1.56 * s, 1.44 * s, barkMat, primaryMat, barkMat, true);
      leftLimb = acLegL.hip;
      rightLimb = acLegR.hip;
      leftKnee = acLegL.knee;
      rightKnee = acLegR.knee;

      orbitGroup = new THREE.Group();
      orbitGroup.position.y = 1.35 * s;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI * 2) / 4;
        orbitGroup.add(keepDetailMat(makeMesh(geos.eyeOrbGeo, eyeGlowMat, false, 1.9 * s, 1.9 * s, 1.9 * s, Math.cos(a) * 0.95 * s, Math.sin(a) * 0.14 * s, Math.sin(a) * 0.95 * s)));
      }
      bodyPivot.add(orbitGroup);
    } else {
      // VORAX: Eldritch Abyssal Void Colossus (sculpted armored carapace, cyclopean triad eyes, writhing void tentacles & monolith plates)
      defaultTorsoPitch = 0.12;
      const tg = new THREE.Group();
      tg.position.set(0, 0.94 * s, 0);

      tg.add(makeMesh(geos.muscularTorsoGeo, primaryMat, castShadows, 1.65 * s, 1.48 * s, 1.45 * s, 0, 0.52 * s, 0));
      tg.add(makeMesh(geos.dragonScalePlateGeo, darkMat, castShadows, 1.3 * s, 1.1 * s, 1.15 * s, 0, 0.62 * s, 0.4 * s));

      const hg = new THREE.Group();
      hg.position.set(0, 1.24 * s, 0.12 * s);
      hg.add(makeMesh(geos.beastCraniumGeo, primaryMat, castShadows, 1.32 * s, 1.24 * s, 1.32 * s, 0, 0, 0));
      // 3 Abyssal eyes (left, right, center crown)
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.13 * s, 0.02 * s, 0.26 * s, 1.15 * s);
      hg.add(keepDetailMat(makeMesh(geos.eyeOrbGeo, eyeGlowMat, false, 1.4 * s, 1.0 * s, 1.0 * s, 0, 0.14 * s, 0.25 * s)));
      for (const side of [-1, 1]) {
        const h = makeMesh(geos.curvedHornGeo, forgedSteelMat, castShadows, side * 1.1 * s, 1.2 * s, 1.1 * s, side * 0.18 * s, 0.1 * s, -0.05 * s);
        h.rotation.set(-0.4, 0, -side * 0.42);
        hg.add(h);
      }
      headGroup = hg;
      tg.add(hg);

      // 4 Writhing Back Void Tentacles
      for (let t = 0; t < 4; t++) {
        const side = t % 2 === 0 ? -1 : 1;
        const row = Math.floor(t / 2);
        const tent = makeMesh(
          geos.eldritchTentacleGeo,
          darkMat,
          castShadows,
          side * 1.15 * s,
          1.15 * s,
          -1.15 * s,
          side * (0.34 + row * 0.14) * s,
          (0.86 - row * 0.24) * s,
          -0.28 * s
        );
        tent.rotation.y = side * (0.3 + row * 0.25);
        tg.add(tent);
      }

      defaultLeftArmX = -0.25;
      defaultRightArmX = -0.25;
      const vLArm = addHumanoidArm(tg, -1, -0.76 * s, 0.88 * s, 0.08 * s, primaryMat, darkMat, forgedSteelMat);
      leftArm = vLArm.shoulder;
      leftForearm = vLArm.forearm;
      const vRArm = addHumanoidArm(tg, 1, 0.76 * s, 0.88 * s, 0.08 * s, primaryMat, darkMat, forgedSteelMat);
      rightArm = vRArm.shoulder;
      rightForearm = vRArm.forearm;

      torsoGroup = tg;
      bodyPivot.add(tg);

      const vLegL = addSculptedMonsterLeg(bodyPivot, -0.34 * s, 0.9 * s, 0, 1.48 * s, 1.42 * s, primaryMat, darkMat, forgedSteelMat, true);
      const vLegR = addSculptedMonsterLeg(bodyPivot, 0.34 * s, 0.9 * s, 0, 1.48 * s, 1.42 * s, primaryMat, darkMat, forgedSteelMat, true);
      leftLimb = vLegL.hip;
      rightLimb = vLegR.hip;
      leftKnee = vLegL.knee;
      rightKnee = vLegR.knee;

      orbitGroup = new THREE.Group();
      orbitGroup.position.y = 1.38 * s;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI * 2) / 4;
        orbitGroup.add(makeMesh(geos.crystalMonolithGeo, eyeGlowMat, false, 0.36 * s, 0.62 * s, 0.32 * s, Math.cos(a) * 1.15 * s, 0, Math.sin(a) * 1.15 * s));
      }
      bodyPivot.add(orbitGroup);
    }
  } else {
    // ============================================================================
    // 10 REALISTIC DARK-FANTASY MONSTERS
    // ============================================================================
    const s = radiusM * 1.36;

    if (mType === 'goblin') {
      // 1. GOBLIN: Hunched Feral Raider with Pointed Ears, Fanged Jaw, Leather Harness & Rusty Blade/Club
      defaultTorsoPitch = 0.28;
      const tg = new THREE.Group();
      tg.position.set(0, 0.44 * s, 0);
      tg.add(makeMesh(geos.gauntTorsoGeo, primaryMat, castShadows, 0.92 * s, 0.78 * s, 0.88 * s, 0, 0.26 * s, 0));
      tg.add(makeMesh(geos.pelvisGeo, leatherMat, castShadows, 0.85 * s, 0.72 * s, 0.82 * s, 0, 0.02 * s, 0));
      if (variantIdx >= 2) {
        tg.add(makeMesh(geos.pauldronGeo, rustedIronMat, castShadows, 0.56 * s, 0.56 * s, 0.56 * s, -0.32 * s, 0.56 * s, 0));
      }

      const hg = new THREE.Group();
      hg.position.set(0, 0.68 * s, 0.14 * s);
      hg.add(makeMesh(geos.beastCraniumGeo, primaryMat, castShadows, 0.98 * s, 0.92 * s, 0.98 * s, 0, 0, 0));
      const gJaw = new THREE.Group();
      gJaw.position.set(0, -0.06 * s, 0.04 * s);
      gJaw.add(makeMesh(geos.jawGeo, darkMat, castShadows, 0.82 * s, 0.72 * s, 0.82 * s, 0, -0.03 * s, 0.06 * s));
      defaultJawPitch = 0.1;
      gJaw.rotation.x = defaultJawPitch;
      jawPivot = gJaw;
      hg.add(gJaw);
      for (const side of [-1, 1]) {
        const ear = makeMesh(geos.pointedEarGeo, primaryMat, castShadows, side * 1.15 * s, 0.9 * s, 0.9 * s, side * 0.22 * s, 0.04 * s, -0.02 * s);
        ear.rotation.z = side * 0.26;
        const fang = keepDetailMat(makeMesh(geos.fangGeo, boneMat, castShadows, 0.52 * s, 0.62 * s, 0.52 * s, side * 0.06 * s, 0.015 * s, 0.14 * s));
        gJaw.add(fang);
        hg.add(ear);
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.082 * s, 0.035 * s, 0.2 * s, 0.85 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.22;
      defaultRightArmX = -0.44;
      const gLArm = addHumanoidArm(tg, -1, -0.34 * s, 0.52 * s, 0.04 * s, primaryMat, leatherMat, null);
      leftArm = gLArm.shoulder;
      leftForearm = gLArm.forearm;
      if (variantIdx % 2 === 1) {
        leftForearm.add(makeMesh(geos.spikedBucklerGeo, leatherMat, castShadows, 0.68 * s, 0.68 * s, 0.68 * s, -0.1 * s, -0.1 * s, 0.1 * s));
      }
      const gRArm = addHumanoidArm(tg, 1, 0.34 * s, 0.52 * s, 0.04 * s, primaryMat, leatherMat, null);
      rightArm = gRArm.shoulder;
      rightForearm = gRArm.forearm;
      if (variantIdx === 0 || variantIdx === 2) {
        rightForearm.add(keepDetailMat(makeMesh(geos.serratedDaggerGeo, rustedIronMat, castShadows, 0.92 * s, 0.92 * s, 0.95 * s, 0, -0.26 * s, 0.12 * s)));
      } else {
        rightForearm.add(makeMesh(geos.spikedClubGeo, leatherMat, castShadows, 0.72 * s, 0.72 * s, 0.72 * s, 0, -0.26 * s, 0.12 * s));
      }

      torsoGroup = tg;
      bodyPivot.add(tg);

      const gLegL = addSculptedMonsterLeg(bodyPivot, -0.14 * s, 0.46 * s, 0, 0.72 * s, 0.72 * s, primaryMat, leatherMat, darkMat, true);
      const gLegR = addSculptedMonsterLeg(bodyPivot, 0.14 * s, 0.46 * s, 0, 0.72 * s, 0.72 * s, primaryMat, leatherMat, darkMat, true);
      leftLimb = gLegL.hip;
      rightLimb = gLegR.hip;
      leftKnee = gLegL.knee;
      rightKnee = gLegR.knee;
    } else if (mType === 'skeleton') {
      // 2. SKELETON: Anatomical Ribcage, Spine, Pelvis, Pitted Cranium & Shield/Blade
      defaultTorsoPitch = 0.06;
      const tg = new THREE.Group();
      tg.position.set(0, 0.58 * s, 0);

      tg.add(makeMesh(geos.ribcageGeo, boneMat, castShadows, 0.85 * s, 0.82 * s, 0.85 * s, 0, 0.14 * s, 0));
      tg.add(makeMesh(geos.pelvisGeo, boneMat, castShadows, 0.88 * s, 0.75 * s, 0.82 * s, 0, -0.02 * s, 0));
      if (variantIdx % 2 === 0) {
        tg.add(makeMesh(geos.pauldronGeo, rustedIronMat, castShadows, 0.58 * s, 0.58 * s, 0.58 * s, -0.32 * s, 0.64 * s, 0));
      }

      const hg = new THREE.Group();
      hg.position.set(0, 0.84 * s, 0.02 * s);
      hg.add(makeMesh(geos.humanoidCraniumGeo, boneMat, castShadows, 0.92 * s, 0.96 * s, 0.94 * s, 0, 0, 0));
      const skJaw = new THREE.Group();
      skJaw.position.set(0, -0.08 * s, 0.03 * s);
      skJaw.add(makeMesh(geos.jawGeo, boneMat, castShadows, 0.82 * s, 0.72 * s, 0.82 * s, 0, -0.03 * s, 0.06 * s));
      defaultJawPitch = 0.08;
      skJaw.rotation.x = defaultJawPitch;
      jawPivot = skJaw;
      hg.add(skJaw);
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.078 * s, 0.025 * s, 0.19 * s, 0.84 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.16;
      defaultRightArmX = -0.38;
      const skLArm = addHumanoidArm(tg, -1, -0.34 * s, 0.64 * s, 0, boneMat, boneMat, null);
      leftArm = skLArm.shoulder;
      leftForearm = skLArm.forearm;
      if (variantIdx % 2 === 1) {
        leftForearm.add(makeMesh(geos.spikedBucklerGeo, rustedIronMat, castShadows, 0.78 * s, 0.78 * s, 0.78 * s, -0.1 * s, -0.12 * s, 0.12 * s));
      }
      const skRArm = addHumanoidArm(tg, 1, 0.34 * s, 0.64 * s, 0, boneMat, boneMat, null);
      rightArm = skRArm.shoulder;
      rightForearm = skRArm.forearm;
      rightForearm.add(keepDetailMat(makeMesh(geos.greatswordBladeGeo, forgedSteelMat, castShadows, 0.68 * s, 0.68 * s, 0.78 * s, 0, -0.26 * s, 0.36 * s)));

      torsoGroup = tg;
      bodyPivot.add(tg);

      const skLegL = addSculptedMonsterLeg(bodyPivot, -0.14 * s, 0.58 * s, 0, 0.58 * s, 0.92 * s, boneMat, boneMat, rustedIronMat, true);
      const skLegR = addSculptedMonsterLeg(bodyPivot, 0.14 * s, 0.58 * s, 0, 0.58 * s, 0.92 * s, boneMat, boneMat, rustedIronMat, true);
      leftLimb = skLegL.hip;
      rightLimb = skLegR.hip;
      leftKnee = skLegL.knee;
      rightKnee = skLegR.knee;
    } else if (mType === 'shadow_wolf') {
      // 3. SHADOW WOLF: Sculpted Lupine Torso, Fur Ruff, Canine Snout/Fangs, 4 Articulated Legs & Bushy Tail
      defaultTorsoPitch = 0.04;
      const tg = new THREE.Group();
      tg.position.set(0, 0.52 * s, 0);

      tg.add(makeMesh(geos.wolfTorsoGeo, primaryMat, castShadows, 0.95 * s, 0.95 * s, 0.95 * s, 0, 0.04 * s, 0));
      // Dorsal fur hackles along spine
      for (let h = 0; h < 3; h++) {
        const sp = makeMesh(geos.dragonSpineGeo, darkMat, castShadows, 0.75 * s, 0.9 * s, 0.85 * s, 0, 0.24 * s, (0.28 - h * 0.26) * s);
        sp.rotation.x = -0.5;
        tg.add(sp);
      }

      const hg = new THREE.Group();
      hg.position.set(0, 0.24 * s, 0.62 * s);
      hg.add(makeMesh(geos.wolfHeadGeo, primaryMat, castShadows, 1.05 * s, 1.02 * s, 1.08 * s, 0, 0, 0));
      const wolfJawGroup = new THREE.Group();
      wolfJawGroup.position.set(0, -0.07 * s, 0.05 * s);
      wolfJawGroup.add(makeMesh(geos.wolfJawGeo, darkMat, castShadows, 0.95 * s, 0.85 * s, 0.95 * s, 0, -0.02 * s, 0.1 * s));
      defaultJawPitch = 0.18;
      wolfJawGroup.rotation.x = defaultJawPitch;
      jawPivot = wolfJawGroup;
      hg.add(wolfJawGroup);
      for (const side of [-1, 1]) {
        const ear = makeMesh(geos.pointedEarGeo, darkMat, castShadows, side * 0.95 * s, 1.15 * s, 0.9 * s, side * 0.12 * s, 0.16 * s, -0.05 * s);
        ear.rotation.z = side * 0.18;
        const fang = keepDetailMat(makeMesh(geos.fangGeo, boneMat, castShadows, 0.65 * s, 0.72 * s, 0.65 * s, side * 0.06 * s, -0.04 * s, 0.28 * s));
        fang.rotation.x = Math.PI;
        const lFang = keepDetailMat(makeMesh(geos.fangGeo, boneMat, castShadows, 0.52 * s, 0.58 * s, 0.52 * s, side * 0.05 * s, 0.02 * s, 0.21 * s));
        wolfJawGroup.add(lFang);
        hg.add(ear, fang);
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.095 * s, 0.06 * s, 0.18 * s, 0.82 * s);
      headGroup = hg;
      tg.add(hg);

      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.12 * s, -0.54 * s);
      tailGroup.add(makeMesh(geos.wolfTailGeo, darkMat, castShadows, 1.05 * s, 1.05 * s, 1.05 * s, 0, 0, 0));
      tg.add(tailGroup);

      torsoGroup = tg;
      bodyPivot.add(tg);

      leftLimb = new THREE.Group();
      leftLimb.position.set(-0.18 * s, 0.5 * s, 0.36 * s);
      leftLimb.add(makeMesh(geos.wolfLegGeo, primaryMat, castShadows, s, s, s, 0, -0.22 * s, 0));
      rightLimb = new THREE.Group();
      rightLimb.position.set(0.18 * s, 0.5 * s, 0.36 * s);
      rightLimb.add(makeMesh(geos.wolfLegGeo, primaryMat, castShadows, s, s, s, 0, -0.22 * s, 0));

      hindLeftLimb = new THREE.Group();
      hindLeftLimb.position.set(-0.17 * s, 0.48 * s, -0.38 * s);
      hindLeftLimb.add(makeMesh(geos.wolfLegGeo, darkMat, castShadows, s, s, s, 0, -0.22 * s, 0));
      hindRightLimb = new THREE.Group();
      hindRightLimb.position.set(0.17 * s, 0.48 * s, -0.38 * s);
      hindRightLimb.add(makeMesh(geos.wolfLegGeo, darkMat, castShadows, s, s, s, 0, -0.22 * s, 0));
      bodyPivot.add(leftLimb, rightLimb, hindLeftLimb, hindRightLimb);
    } else if (mType === 'giant_spider') {
      // 4. GIANT SPIDER: Sculpted Cephalothorax, Grooved Abdomen, Chelicerae Fangs, 8-Eye Cluster & 8 Multi-Segment Legs
      const tg = new THREE.Group();
      tg.position.set(0, 0.36 * s, 0);

      tg.add(makeMesh(geos.spiderThoraxGeo, darkMat, castShadows, s, s, s, 0, 0.05 * s, 0.16 * s));
      tg.add(makeMesh(geos.spiderAbdomenGeo, primaryMat, castShadows, 1.05 * s, 1.05 * s, 1.05 * s, 0, 0.12 * s, -0.05 * s));

      const hg = new THREE.Group();
      hg.position.set(0, 0.06 * s, 0.42 * s);
      for (const side of [-1, 1]) {
        const chel = makeMesh(geos.spiderCheliceraGeo, darkMat, castShadows, side * s, s, s, side * 0.09 * s, -0.02 * s, 0.06 * s);
        const fang = keepDetailMat(makeMesh(geos.fangGeo, boneMat, castShadows, 0.72 * s, 0.85 * s, 0.72 * s, side * 0.08 * s, -0.1 * s, 0.22 * s));
        fang.rotation.x = Math.PI * 0.85;
        hg.add(chel, fang);
      }
      // Clustered arachnid eyes (2 main + 4 secondary)
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.075 * s, 0.06 * s, 0.06 * s, 0.78 * s);
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.135 * s, 0.04 * s, 0.02 * s, 0.52 * s);
      headGroup = hg;
      tg.add(hg);

      const makeSpiderSideLegs = (side: -1 | 1): THREE.Group => {
        const cluster = new THREE.Group();
        cluster.position.set(side * 0.2 * s, 0.06 * s, 0.12 * s);
        for (let i = 0; i < 4; i++) {
          const zOff = (1.5 - i) * 0.18 * s;
          const yaw = (1.5 - i) * 0.34 * side;
          const legPivot = new THREE.Group();
          legPivot.position.set(0, 0, zOff);
          legPivot.rotation.y = yaw;
          const upper = makeMesh(geos.spiderLegUpperGeo, darkMat, castShadows, s, s, s, side * 0.22 * s, 0.16 * s, 0);
          upper.rotation.z = side * 0.82;
          const lower = makeMesh(geos.spiderLegLowerGeo, primaryMat, castShadows, s, s, s, side * 0.54 * s, -0.06 * s, 0);
          lower.rotation.z = -side * 0.34;
          legPivot.add(upper, lower);
          cluster.add(legPivot);
        }
        return cluster;
      };
      leftLimb = makeSpiderSideLegs(-1);
      rightLimb = makeSpiderSideLegs(1);
      tg.add(leftLimb, rightLimb);

      torsoGroup = tg;
      bodyPivot.add(tg);
    } else if (mType === 'zombie') {
      // 5. ZOMBIE: Gaunt Sunken Necrotic Torso, Crooked Cranium/Jaw, Torn Clothing & Outstretched Clawed Arms
      defaultTorsoPitch = 0.22;
      const tg = new THREE.Group();
      tg.position.set(0, 0.56 * s, 0);
      tg.add(makeMesh(geos.gauntTorsoGeo, primaryMat, castShadows, 1.05 * s, 0.96 * s, 0.98 * s, 0, 0.32 * s, 0));
      tg.add(makeMesh(geos.ribcageGeo, boneMat, castShadows, 0.65 * s, 0.58 * s, 0.68 * s, 0.04 * s, 0.34 * s, 0.08 * s));
      tg.add(makeMesh(geos.pelvisGeo, leatherMat, castShadows, 0.92 * s, 0.82 * s, 0.88 * s, 0, 0.02 * s, 0));

      const hg = new THREE.Group();
      hg.position.set(0, 0.8 * s, 0.1 * s);
      hg.add(makeMesh(geos.humanoidCraniumGeo, primaryMat, castShadows, 0.98 * s, 1.0 * s, 0.98 * s, 0, 0, 0));
      const zJaw = new THREE.Group();
      zJaw.position.set(0, -0.08 * s, 0.03 * s);
      zJaw.add(makeMesh(geos.jawGeo, darkMat, castShadows, 0.84 * s, 0.78 * s, 0.84 * s, 0, -0.03 * s, 0.06 * s));
      defaultJawPitch = 0.18;
      zJaw.rotation.x = defaultJawPitch;
      jawPivot = zJaw;
      hg.add(zJaw);
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.08 * s, 0.03 * s, 0.2 * s, 0.8 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -1.08;
      defaultRightArmX = -1.08;
      defaultLeftForearmX = -0.14;
      defaultRightForearmX = -0.14;
      const zLArm = addHumanoidArm(tg, -1, -0.35 * s, 0.62 * s, 0.08 * s, primaryMat, darkMat, null);
      const zRArm = addHumanoidArm(tg, 1, 0.35 * s, 0.62 * s, 0.08 * s, primaryMat, darkMat, null);
      leftArm = zLArm.shoulder;
      leftForearm = zLArm.forearm;
      rightArm = zRArm.shoulder;
      rightForearm = zRArm.forearm;

      torsoGroup = tg;
      bodyPivot.add(tg);

      const zLegL = addSculptedMonsterLeg(bodyPivot, -0.16 * s, 0.56 * s, 0, 0.76 * s, 0.88 * s, darkMat, leatherMat, darkMat, true);
      const zLegR = addSculptedMonsterLeg(bodyPivot, 0.16 * s, 0.56 * s, 0, 0.76 * s, 0.88 * s, darkMat, leatherMat, darkMat, true);
      leftLimb = zLegL.hip;
      rightLimb = zLegR.hip;
      leftKnee = zLegL.knee;
      rightKnee = zLegR.knee;
    } else if (mType === 'orc') {
      // 6. ORC BRUTE: Broad Muscular Shoulders, Iron Pauldrons, Tusked Beast Skull & Battleaxe/Warhammer
      defaultTorsoPitch = 0.16;
      const tg = new THREE.Group();
      tg.position.set(0, 0.64 * s, 0);
      tg.add(makeMesh(geos.muscularTorsoGeo, primaryMat, castShadows, 1.24 * s, 1.08 * s, 1.16 * s, 0, 0.36 * s, 0));
      tg.add(makeMesh(geos.pelvisGeo, leatherMat, castShadows, 1.15 * s, 0.9 * s, 1.08 * s, 0, 0.04 * s, 0));

      const hg = new THREE.Group();
      hg.position.set(0, 0.88 * s, 0.12 * s);
      hg.add(makeMesh(geos.beastCraniumGeo, primaryMat, castShadows, 1.12 * s, 1.06 * s, 1.12 * s, 0, 0, 0));
      const oJaw = new THREE.Group();
      oJaw.position.set(0, -0.09 * s, 0.04 * s);
      oJaw.add(makeMesh(geos.jawGeo, darkMat, castShadows, 0.98 * s, 0.88 * s, 0.98 * s, 0, -0.03 * s, 0.07 * s));
      for (const side of [-1, 1]) {
        const tusk = keepDetailMat(makeMesh(geos.fangGeo, boneMat, castShadows, 0.82 * s, 1.05 * s, 0.82 * s, side * 0.08 * s, 0.03 * s, 0.18 * s));
        oJaw.add(tusk);
      }
      defaultJawPitch = 0.1;
      oJaw.rotation.x = defaultJawPitch;
      jawPivot = oJaw;
      hg.add(oJaw);
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.09 * s, 0.035 * s, 0.22 * s, 0.9 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.14;
      defaultRightArmX = -0.34;
      const oLArm = addHumanoidArm(tg, -1, -0.46 * s, 0.68 * s, 0.04 * s, primaryMat, forgedSteelMat, rustedIronMat);
      leftArm = oLArm.shoulder;
      leftForearm = oLArm.forearm;
      const oRArm = addHumanoidArm(tg, 1, 0.46 * s, 0.68 * s, 0.04 * s, primaryMat, forgedSteelMat, rustedIronMat);
      rightArm = oRArm.shoulder;
      rightForearm = oRArm.forearm;
      if (variantIdx % 2 === 0) {
        const haft = makeMesh(geos.limbForearmGeo, leatherMat, castShadows, 0.45 * s, 1.95 * s, 0.45 * s, 0, -0.28 * s, 0.28 * s);
        haft.rotation.x = Math.PI / 2;
        const axe = keepDetailMat(makeMesh(geos.warAxeBladeGeo, forgedSteelMat, castShadows, 1.12 * s, 1.12 * s, 1.12 * s, 0, -0.28 * s, 0.64 * s));
        axe.rotation.y = Math.PI / 2;
        rightForearm.add(haft, axe);
      } else {
        rightForearm.add(keepDetailMat(makeMesh(geos.cleaverBladeGeo, forgedSteelMat, castShadows, 1.05 * s, 1.05 * s, 1.18 * s, 0, -0.32 * s, 0.16 * s)));
      }

      torsoGroup = tg;
      bodyPivot.add(tg);

      const oLegL = addSculptedMonsterLeg(bodyPivot, -0.22 * s, 0.64 * s, 0, 1.02 * s, 1.02 * s, primaryMat, leatherMat, rustedIronMat, false);
      const oLegR = addSculptedMonsterLeg(bodyPivot, 0.22 * s, 0.64 * s, 0, 1.02 * s, 1.02 * s, primaryMat, leatherMat, rustedIronMat, false);
      leftLimb = oLegL.hip;
      rightLimb = oLegR.hip;
      leftKnee = oLegL.knee;
      rightKnee = oLegR.knee;
    } else if (mType === 'gargoyle') {
      // 7. GARGOYLE: Sculpted Stone-Carved Winged Beast with Curved Horns, Taloned Arms & Sweeping Wings
      defaultTorsoPitch = 0.2;
      const tg = new THREE.Group();
      tg.position.set(0, 0.66 * s, 0);
      tg.add(makeMesh(geos.muscularTorsoGeo, primaryMat, castShadows, 1.18 * s, 1.08 * s, 1.12 * s, 0, 0.34 * s, 0));

      const hg = new THREE.Group();
      hg.position.set(0, 0.86 * s, 0.12 * s);
      hg.add(makeMesh(geos.beastCraniumGeo, primaryMat, castShadows, 1.08 * s, 1.05 * s, 1.12 * s, 0, 0, 0));
      const gaJaw = new THREE.Group();
      gaJaw.position.set(0, -0.07 * s, 0.04 * s);
      gaJaw.add(makeMesh(geos.jawGeo, darkMat, castShadows, 0.86 * s, 0.72 * s, 0.9 * s, 0, -0.02 * s, 0.06 * s));
      defaultJawPitch = 0.08;
      gaJaw.rotation.x = defaultJawPitch;
      jawPivot = gaJaw;
      hg.add(gaJaw);
      for (const side of [-1, 1]) {
        const h = makeMesh(geos.curvedHornGeo, darkMat, castShadows, side * 0.78 * s, 0.88 * s, 0.78 * s, side * 0.13 * s, 0.1 * s, -0.02 * s);
        h.rotation.set(-0.4, 0, -side * 0.34);
        hg.add(h);
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.09 * s, 0.03 * s, 0.22 * s, 0.9 * s);
      headGroup = hg;
      tg.add(hg);

      const gaLArm = addHumanoidArm(tg, -1, -0.44 * s, 0.66 * s, 0.05 * s, primaryMat, darkMat, null);
      const gaRArm = addHumanoidArm(tg, 1, 0.44 * s, 0.66 * s, 0.05 * s, primaryMat, darkMat, null);
      leftArm = gaLArm.shoulder;
      leftForearm = gaLArm.forearm;
      rightArm = gaRArm.shoulder;
      rightForearm = gaRArm.forearm;

      leftWing = new THREE.Group();
      leftWing.position.set(-0.28 * s, 0.64 * s, -0.2 * s);
      leftWing.add(makeMesh(geos.dragonWingInnerGeo, darkMat, castShadows, -0.88 * s, 0.88 * s, 0.88 * s, 0, 0, 0));
      rightWing = new THREE.Group();
      rightWing.position.set(0.28 * s, 0.64 * s, -0.2 * s);
      rightWing.add(makeMesh(geos.dragonWingInnerGeo, darkMat, castShadows, 0.88 * s, 0.88 * s, 0.88 * s, 0, 0, 0));
      tg.add(leftWing, rightWing);

      torsoGroup = tg;
      bodyPivot.add(tg);

      const gaLegL = addSculptedMonsterLeg(bodyPivot, -0.2 * s, 0.64 * s, 0, 0.94 * s, 1.02 * s, primaryMat, darkMat, darkMat, true);
      const gaLegR = addSculptedMonsterLeg(bodyPivot, 0.2 * s, 0.64 * s, 0, 0.94 * s, 1.02 * s, primaryMat, darkMat, darkMat, true);
      leftLimb = gaLegL.hip;
      rightLimb = gaLegR.hip;
      leftKnee = gaLegL.knee;
      rightKnee = gaLegR.knee;
    } else if (mType === 'demon') {
      // 8. DEMON: Muscular Abyssal Fiend with Sweeping Horns, Bat Wings & Ember Claws
      defaultTorsoPitch = 0.14;
      const tg = new THREE.Group();
      tg.position.set(0, 0.64 * s, 0);
      tg.add(makeMesh(geos.muscularTorsoGeo, primaryMat, castShadows, 1.2 * s, 1.12 * s, 1.12 * s, 0, 0.36 * s, 0));
      tg.add(makeMesh(geos.dragonScalePlateGeo, darkMat, castShadows, 0.92 * s, 0.78 * s, 0.82 * s, 0, 0.42 * s, 0.28 * s));

      const hg = new THREE.Group();
      hg.position.set(0, 0.9 * s, 0.08 * s);
      hg.add(makeMesh(geos.beastCraniumGeo, primaryMat, castShadows, 1.06 * s, 1.04 * s, 1.08 * s, 0, 0, 0));
      const dJaw = new THREE.Group();
      dJaw.position.set(0, -0.08 * s, 0.03 * s);
      dJaw.add(makeMesh(geos.jawGeo, darkMat, castShadows, 0.92 * s, 0.82 * s, 0.92 * s, 0, -0.02 * s, 0.06 * s));
      defaultJawPitch = 0.12;
      dJaw.rotation.x = defaultJawPitch;
      jawPivot = dJaw;
      hg.add(dJaw);
      for (const side of [-1, 1]) {
        const h = makeMesh(geos.curvedHornGeo, darkMat, castShadows, side * 0.92 * s, 1.05 * s, 0.92 * s, side * 0.14 * s, 0.12 * s, -0.02 * s);
        h.rotation.set(-0.35, 0, -side * 0.32);
        hg.add(h);
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.088 * s, 0.03 * s, 0.22 * s, 0.92 * s);
      headGroup = hg;
      tg.add(hg);

      const dLArm = addHumanoidArm(tg, -1, -0.45 * s, 0.68 * s, 0.04 * s, primaryMat, darkMat, null);
      const dRArm = addHumanoidArm(tg, 1, 0.45 * s, 0.68 * s, 0.04 * s, primaryMat, darkMat, null);
      leftArm = dLArm.shoulder;
      leftForearm = dLArm.forearm;
      rightArm = dRArm.shoulder;
      rightForearm = dRArm.forearm;
      rightForearm.add(keepDetailMat(makeMesh(geos.greatswordBladeGeo, eyeGlowMat, castShadows, 0.72 * s, 0.72 * s, 0.88 * s, 0, -0.28 * s, 0.4 * s)));

      leftWing = new THREE.Group();
      leftWing.position.set(-0.28 * s, 0.68 * s, -0.2 * s);
      leftWing.add(makeMesh(geos.dragonWingInnerGeo, darkMat, castShadows, -0.82 * s, 0.82 * s, 0.82 * s, 0, 0, 0));
      rightWing = new THREE.Group();
      rightWing.position.set(0.28 * s, 0.68 * s, -0.2 * s);
      rightWing.add(makeMesh(geos.dragonWingInnerGeo, darkMat, castShadows, 0.82 * s, 0.82 * s, 0.82 * s, 0, 0, 0));
      tg.add(leftWing, rightWing);

      torsoGroup = tg;
      bodyPivot.add(tg);

      const dLegL = addSculptedMonsterLeg(bodyPivot, -0.2 * s, 0.62 * s, 0, 0.92 * s, 1.02 * s, darkMat, primaryMat, darkMat, true);
      const dLegR = addSculptedMonsterLeg(bodyPivot, 0.2 * s, 0.62 * s, 0, 0.92 * s, 1.02 * s, darkMat, primaryMat, darkMat, true);
      leftLimb = dLegL.hip;
      rightLimb = dLegR.hip;
      leftKnee = dLegL.knee;
      rightKnee = dLegR.knee;
    } else if (mType === 'elemental') {
      // 9. ELEMENTAL: Floating Craggy Stone/Crystal Golem Bust with Fractured Glowing Core & Orbiting Monolith Shards
      const tg = new THREE.Group();
      tg.position.set(0, 0.72 * s, 0);
      tg.add(makeMesh(geos.rockBustGeo, primaryMat, castShadows, 1.05 * s, 1.08 * s, 0.96 * s, 0, 0.42 * s, 0));
      tg.add(makeMesh(geos.crystalMonolithGeo, eyeGlowMat, false, 0.56 * s, 0.62 * s, 0.48 * s, 0, 0.44 * s, 0.28 * s));

      const hg = new THREE.Group();
      hg.position.set(0, 0.96 * s, 0.05 * s);
      hg.add(makeMesh(geos.rockBustGeo, darkMat, castShadows, 0.62 * s, 0.66 * s, 0.62 * s, 0, 0, 0));
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.095 * s, 0.03 * s, 0.24 * s, 0.95 * s);
      headGroup = hg;
      tg.add(hg);

      const elLArm = addHumanoidArm(tg, -1, -0.52 * s, 0.64 * s, 0, primaryMat, eyeGlowMat, primaryMat);
      const elRArm = addHumanoidArm(tg, 1, 0.52 * s, 0.64 * s, 0, primaryMat, eyeGlowMat, primaryMat);
      leftArm = elLArm.shoulder;
      leftForearm = elLArm.forearm;
      rightArm = elRArm.shoulder;
      rightForearm = elRArm.forearm;
      torsoGroup = tg;
      bodyPivot.add(tg);

      orbitGroup = new THREE.Group();
      orbitGroup.position.y = 1.15 * s;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI * 2) / 4;
        orbitGroup.add(
          makeMesh(
            geos.crystalMonolithGeo,
            primaryMat,
            castShadows,
            0.34 * s,
            0.58 * s,
            0.34 * s,
            Math.cos(a) * 0.72 * s,
            ((k % 2) - 0.5) * 0.24 * s,
            Math.sin(a) * 0.72 * s
          )
        );
      }
      const ringA = makeMesh(geos.orbRingGeo, accentMat, false, 1.24 * s, 1.24 * s, 1.24 * s, 0, 0, 0);
      ringA.rotation.x = Math.PI / 2;
      orbitGroup.add(ringA);
      bodyPivot.add(orbitGroup);

      secondaryOrbit = new THREE.Group();
      secondaryOrbit.position.y = 1.15 * s;
      const ringB = makeMesh(geos.orbRingGeo, eyeGlowMat, false, 0.95 * s, 0.95 * s, 0.95 * s, 0, 0, 0);
      ringB.rotation.set(0.65, 0, 0.45);
      secondaryOrbit.add(ringB);
      bodyPivot.add(secondaryOrbit);
    } else {
      // 10. SHADOW CREATURE: Floating Tattered Shroud, Ribcage, Horned Skull Visage & Curved Spectral Scythes
      const tg = new THREE.Group();
      tg.position.set(0, 0.22 * s, 0);
      tg.add(makeMesh(geos.tatteredRobeGeo, primaryMat, castShadows, 1.05 * s, 1.24 * s, 1.05 * s, 0, 0, 0));
      tg.add(makeMesh(geos.ribcageGeo, boneMat, castShadows, 0.78 * s, 0.76 * s, 0.78 * s, 0, 0.72 * s, 0.08 * s));

      const hg = new THREE.Group();
      hg.position.set(0, 1.32 * s, 0.02 * s);
      hg.add(makeMesh(geos.hoodedCowlGeo, darkMat, castShadows, 0.98 * s, 1.08 * s, 1.04 * s, 0, 0, -0.02 * s));
      hg.add(makeMesh(geos.humanoidCraniumGeo, boneMat, castShadows, 0.85 * s, 0.88 * s, 0.85 * s, 0, 0, 0.06 * s));
      for (const side of [-1, 1]) {
        const h = makeMesh(geos.curvedHornGeo, darkMat, castShadows, side * 0.62 * s, 0.72 * s, 0.62 * s, side * 0.12 * s, 0.1 * s, 0);
        h.rotation.set(-0.35, 0, -side * 0.3);
        hg.add(h);
      }
      addRecessedEyes(hg, geos, eyeGlowMat, castShadows, 0.08 * s, 0.03 * s, 0.22 * s, 0.9 * s);
      headGroup = hg;
      tg.add(hg);

      defaultLeftArmX = -0.35;
      defaultRightArmX = -0.35;
      const shLArm = addHumanoidArm(tg, -1, -0.4 * s, 1.04 * s, 0.08 * s, darkMat, boneMat, null);
      leftArm = shLArm.shoulder;
      leftForearm = shLArm.forearm;
      const scL = keepDetailMat(makeMesh(geos.scytheBladeGeo, eyeGlowMat, castShadows, 0.72 * s, 0.72 * s, 0.72 * s, 0, -0.2 * s, 0.16 * s));
      scL.rotation.set(Math.PI / 2, 0, -0.45);
      leftForearm.add(scL);

      const shRArm = addHumanoidArm(tg, 1, 0.4 * s, 1.04 * s, 0.08 * s, darkMat, boneMat, null);
      rightArm = shRArm.shoulder;
      rightForearm = shRArm.forearm;
      const scR = keepDetailMat(makeMesh(geos.scytheBladeGeo, eyeGlowMat, castShadows, -0.72 * s, 0.72 * s, 0.72 * s, 0, -0.2 * s, 0.16 * s));
      scR.rotation.set(Math.PI / 2, 0, 0.45);
      rightForearm.add(scR);

      torsoGroup = tg;
      bodyPivot.add(tg);

      orbitGroup = new THREE.Group();
      orbitGroup.position.y = 0.92 * s;
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3;
        orbitGroup.add(makeMesh(geos.crystalMonolithGeo, eyeGlowMat, false, 0.24 * s, 0.4 * s, 0.24 * s, Math.cos(a) * 0.68 * s, 0, Math.sin(a) * 0.68 * s));
      }
      bodyPivot.add(orbitGroup);
    }
  }

  // Apply organic scale
  bodyPivot.scale.set(baseScaleX, baseScaleY, baseScaleZ);

  // Per-instance animation & combat state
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

  const isWingedDragon =
    isBoss &&
    (bossId === 'drakor' ||
      bossId === 'pyrox' ||
      bossId === 'azrak' ||
      bossId === 'infernal_guardian');

  const isFloatingEntity =
    (!isBoss && (mType === 'elemental' || mType === 'shadow_creature')) ||
    (isBoss && (bossId === 'malgrath' || bossId === 'umbrax' || bossId === 'soul_lord'));

  const baseRig: EnemyRig3D = {
    root,
    bodyPivot,
    torsoGroup,
    headGroup,
    jawPivot,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLimb,
    rightLimb,
    leftKnee,
    rightKnee,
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
      if (!Number.isFinite(dt) || dt <= 0) return;
      const safeDt = Math.max(0.001, Math.min(0.1, dt));
      const safeFacing = Number.isFinite(e.facingAngle) ? e.facingAngle : 0;
      const safeEx = Number.isFinite(e.x) ? e.x : prevEx;
      const safeEy = Number.isFinite(e.y) ? e.y : prevEy;
      const safeSpeed = Number.isFinite(e.speed) ? e.speed : 80;
      const safePhase = Number.isFinite(e.walkPhase) ? e.walkPhase : 0;
      const safeCharge = Number.isFinite(e.chargeTimer) ? e.chargeTimer : 0;
      const safeActionTimer = Number.isFinite(e.actionTimer) ? e.actionTimer : 0;
      const safeHitFlash = Number.isFinite(e.hitFlashTimer) ? e.hitFlashTimer : 0;
      const safeHp = Number.isFinite(e.hp) ? e.hp : prevEnemyHp;

      root.rotation.y = Math.PI / 2 - safeFacing;

      let instSpeed = safeSpeed;
      if (hasPrevPos) {
        instSpeed = Math.hypot(safeEx - prevEx, safeEy - prevEy) / safeDt;
      }
      prevEx = safeEx;
      prevEy = safeEy;
      hasPrevPos = true;

      const refSpd = Math.max(45, safeSpeed);
      const rawRatio = instSpeed > 6 ? THREE.MathUtils.clamp(instSpeed / refSpd, 0.12, 1.65) : 0;
      smoothSpeedRatio = safeDamp(smoothSpeedRatio, rawRatio, 10, safeDt, 0);
      const moveW = Math.min(1, smoothSpeedRatio);
      const idleW = 1 - moveW;

      const phase = safePhase;
      const isCharging = safeCharge > 0;
      const breath = Math.sin(elapsedSec * 3.1 + (Number.isFinite(e.id) ? e.id : 1) * 1.3);

      if (safeActionTimer > prevActionTimer + 0.5) {
        attackSwingTimer = 0.34;
      }
      prevActionTimer = safeActionTimer;
      if (attackSwingTimer > 0) {
        attackSwingTimer = Math.max(0, attackSwingTimer - safeDt);
      }

      const enemyHitNow = safeHp < prevEnemyHp || safeHitFlash > prevHitFlash + 0.002;
      if (enemyHitNow) {
        flashTimer80ms = 0.08;
        recoilZ = isBoss ? -0.2 : -0.38;
        recoilPitch = isBoss ? -0.12 : -0.28;
      }
      prevEnemyHp = safeHp;
      prevHitFlash = safeHitFlash;
      if (flashTimer80ms > 0) {
        flashTimer80ms = Math.max(0, flashTimer80ms - safeDt);
      }
      recoilZ = safeDamp(recoilZ, 0, 14, safeDt, 0);
      recoilPitch = safeDamp(recoilPitch, 0, 14, safeDt, 0);

      let targetBodyY: number;
      if (isFloatingEntity) {
        targetBodyY = 0.22 + Math.sin(elapsedSec * 4.2 + e.id) * 0.14;
      } else {
        targetBodyY =
          Math.abs(Math.sin(phase)) * (isBoss ? 0.16 : 0.11) * smoothSpeedRatio +
          (0.014 + breath * 0.022) * idleW;
      }
      bodyPivot.position.y = safeDamp(bodyPivot.position.y, targetBodyY, 16, safeDt, 0);
      bodyPivot.position.z = recoilZ;

      const targetBodyPitch = (isCharging ? 0.28 : 0.03 + 0.1 * smoothSpeedRatio) + recoilPitch;
      const targetBodyRoll =
        !isBoss && mType === 'zombie'
          ? baseCantZ + Math.sin(phase) * 0.16 * moveW
          : baseCantZ * 0.5 + Math.sin(phase) * 0.045 * moveW;
      bodyPivot.rotation.x = safeDamp(bodyPivot.rotation.x, targetBodyPitch, 16, safeDt, 0);
      bodyPivot.rotation.z = safeDamp(bodyPivot.rotation.z, targetBodyRoll, 14, safeDt, 0);

      const atkP = attackSwingTimer > 0 ? 1 - attackSwingTimer / 0.34 : 0;
      const atkPulse = atkP > 0 ? Math.sin(atkP * Math.PI) : 0;

      if (torsoGroup) {
        const tPitch =
          defaultTorsoPitch +
          (isCharging ? 0.18 : 0.08 * smoothSpeedRatio) +
          breath * 0.032 +
          atkPulse * 0.22;
        const tTwist =
          Math.sin(phase) * 0.14 * smoothSpeedRatio +
          (atkP > 0 ? -0.42 + atkP * 0.88 : 0);
        torsoGroup.rotation.x = safeDamp(torsoGroup.rotation.x, tPitch, 16, safeDt, defaultTorsoPitch);
        torsoGroup.rotation.y = safeDamp(torsoGroup.rotation.y, tTwist, 18, safeDt, 0);
      }

      if (headGroup) {
        const targetHeadY = Math.sin(elapsedSec * 2.2 + e.id * 1.7) * (0.14 + 0.08 * idleW);
        const targetHeadX = (!isBoss && mType === 'goblin' ? -0.14 : 0) + recoilPitch * 0.8 + breath * 0.04 * idleW;
        headGroup.rotation.y = safeDamp(headGroup.rotation.y, targetHeadY, 12, safeDt, 0);
        headGroup.rotation.x = safeDamp(headGroup.rotation.x, targetHeadX, 14, safeDt, 0);
        if (!isBoss && (mType === 'zombie' || mType === 'skeleton')) {
          headGroup.rotation.z = -0.12 + Math.sin(phase * 0.5 + e.id) * 0.1;
        }
      }

      if (jawPivot) {
        const jawOpen =
          isCharging
            ? defaultJawPitch + 0.34
            : atkP > 0
              ? defaultJawPitch + atkPulse * 0.42
              : defaultJawPitch + Math.max(0, breath) * 0.09 * idleW;
        jawPivot.rotation.x = safeDamp(jawPivot.rotation.x, jawOpen, 18, safeDt, defaultJawPitch);
      }

      if (leftLimb && rightLimb) {
        const swing = Math.sin(phase) * (isCharging ? 0.96 : 0.66) * smoothSpeedRatio;
        leftLimb.rotation.x = safeDamp(leftLimb.rotation.x, swing, 18, safeDt, 0);
        rightLimb.rotation.x = safeDamp(rightLimb.rotation.x, -swing, 18, safeDt, 0);
        if (leftKnee && rightKnee) {
          const lKneeFlex = Math.max(0, -swing) * 0.72 + (isCharging ? 0.14 : 0);
          const rKneeFlex = Math.max(0, swing) * 0.72 + (isCharging ? 0.14 : 0);
          leftKnee.rotation.x = safeDamp(leftKnee.rotation.x, lKneeFlex, 18, safeDt, 0);
          rightKnee.rotation.x = safeDamp(rightKnee.rotation.x, rKneeFlex, 18, safeDt, 0);
        }
        if (hindLeftLimb && hindRightLimb) {
          hindLeftLimb.rotation.x = safeDamp(hindLeftLimb.rotation.x, -swing * 0.92, 18, safeDt, 0);
          hindRightLimb.rotation.x = safeDamp(hindRightLimb.rotation.x, swing * 0.92, 18, safeDt, 0);
        }
      }

      if (leftArm && rightArm) {
        const armAmp = !isBoss && mType === 'zombie' ? 0.22 : 0.56;
        const armSwing = Math.sin(phase) * armAmp * smoothSpeedRatio;
        const targetLArmX = defaultLeftArmX - armSwing + breath * 0.05 * idleW - atkPulse * 0.35;
        const targetRArmX = isCharging
          ? defaultRightArmX - 0.92 + Math.sin(elapsedSec * 15) * 0.42
          : atkP > 0
            ? defaultRightArmX - 1.05 + atkP * 1.45
            : defaultRightArmX + armSwing - breath * 0.05 * idleW;
        const targetRArmY = atkP > 0 ? -0.45 + atkP * 0.95 : 0;

        leftArm.rotation.x = safeDamp(leftArm.rotation.x, targetLArmX, 18, safeDt, defaultLeftArmX);
        rightArm.rotation.x = safeDamp(rightArm.rotation.x, targetRArmX, 20, safeDt, defaultRightArmX);
        rightArm.rotation.y = safeDamp(rightArm.rotation.y, targetRArmY, 20, safeDt, 0);

        if (leftForearm) {
          const targetLForeX = defaultLeftForearmX - Math.max(0, armSwing) * 0.38 - atkPulse * 0.25;
          leftForearm.rotation.x = safeDamp(leftForearm.rotation.x, targetLForeX, 18, safeDt, defaultLeftForearmX);
        }
        if (rightForearm) {
          const targetRForeX = isCharging
            ? defaultRightForearmX - 0.32
            : atkP > 0
              ? defaultRightForearmX - 0.48 + atkP * 0.72
              : defaultRightForearmX - Math.max(0, -armSwing) * 0.38;
          rightForearm.rotation.x = safeDamp(rightForearm.rotation.x, targetRForeX, 20, safeDt, defaultRightForearmX);
        }
      } else if (rightArm) {
        const targetRArmX =
          defaultRightArmX + Math.sin(elapsedSec * 3.5 + e.id) * 0.35 - atkPulse * 0.95;
        rightArm.rotation.x = safeDamp(rightArm.rotation.x, targetRArmX, 18, safeDt, defaultRightArmX);
      }

      if (leftWing && rightWing) {
        if (isWingedDragon || bossId === 'solaris' || bossId === 'fallen_angel') {
          const wFreq = isCharging ? 10.5 : atkP > 0 ? 9.2 : 5.2;
          const wPhase = elapsedSec * wFreq + e.id;
          const downstrokeWave = Math.sin(wPhase) + 0.24 * Math.sin(wPhase * 2 - 0.55);
          const targetRoll = -0.14 + downstrokeWave * (isCharging ? 0.58 : 0.44);
          const targetSweep = -0.18 + Math.cos(wPhase) * 0.22;
          const targetPitch = 0.14 + Math.sin(wPhase - 0.65) * 0.16;

          leftWing.rotation.z = safeDamp(leftWing.rotation.z, targetRoll, 16, safeDt, 0);
          rightWing.rotation.z = safeDamp(rightWing.rotation.z, -targetRoll, 16, safeDt, 0);
          leftWing.rotation.y = safeDamp(leftWing.rotation.y, targetSweep, 14, safeDt, 0);
          rightWing.rotation.y = safeDamp(rightWing.rotation.y, -targetSweep, 14, safeDt, 0);
          leftWing.rotation.x = safeDamp(leftWing.rotation.x, targetPitch, 14, safeDt, 0);
          rightWing.rotation.x = safeDamp(rightWing.rotation.x, targetPitch, 14, safeDt, 0);

          if (leftWingTip && rightWingTip) {
            const tipFlex = Math.sin(wPhase - 0.85) * 0.42 - 0.16;
            leftWingTip.rotation.z = safeDamp(leftWingTip.rotation.z, tipFlex, 16, safeDt, 0);
            rightWingTip.rotation.z = safeDamp(rightWingTip.rotation.z, -tipFlex, 16, safeDt, 0);
          }

          bodyPivot.position.y += Math.max(0, -downstrokeWave) * 0.16;
        } else {
          const flap = Math.sin(elapsedSec * (isCharging ? 15.5 : 8.2) + e.id) * 0.58;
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
        const orbitSpeed = e.bossPhase === 3 ? 5.2 : e.bossPhase === 2 ? 3.8 : 2.5;
        orbitGroup.rotation.y = elapsedSec * orbitSpeed + e.id;
      }
      if (secondaryOrbit) {
        secondaryOrbit.rotation.y = -elapsedSec * 3.2;
        secondaryOrbit.rotation.x = elapsedSec * 1.8;
      }

      let entranceScale = 1;
      if (e.bossEntranceTimer && e.bossEntranceTimer > 0) {
        const t = Math.min(1, e.bossEntranceTimer / 1.6);
        bodyPivot.position.y += t * 3.6;
        entranceScale = 0.72 + (1 - t) * 0.34;
      }
      const phaseScale = isBoss ? (e.bossPhase === 3 ? 1.14 : e.bossPhase === 2 ? 1.07 : 1.0) : 1.0;

      const hitActive = flashTimer80ms > 0;
      const hitXZ = hitActive ? 1.14 : 1 - breath * 0.012 * idleW;
      const hitY = hitActive ? 0.86 : 1 + breath * 0.022 * idleW;
      bodyPivot.scale.set(
        baseScaleX * hitXZ * phaseScale * entranceScale,
        baseScaleY * hitY * phaseScale * entranceScale,
        baseScaleZ * hitXZ * phaseScale * entranceScale
      );

      const flashHex = flashTimer80ms > 0.025 ? 0xffffff : 0xfca5a5;
      const flashIntensity = flashTimer80ms > 0.025 ? 2.65 : 1.75;
      const phaseEmissiveBoost =
        e.bossEntranceTimer && e.bossEntranceTimer > 0
          ? 1.6
          : e.bossPhase === 3
            ? 1.45
            : e.bossPhase === 2
              ? 1.2
              : 1.0;
      for (let i = 0; i < coreMaterials.length; i++) {
        const m = coreMaterials[i];
        if (hitActive) {
          m.emissive.setHex(flashHex);
          m.emissiveIntensity = flashIntensity;
        } else {
          m.emissive.setHex(baseEmissives[i]);
          m.emissiveIntensity = baseEmissiveIntensities[i] * phaseEmissiveBoost;
        }
      }
    },
    setDeathState: (progress: number) => {
      const p = Math.max(0, Math.min(1, progress));
      const fallT = Math.min(1, p / 0.48);
      const fallEase = 1 - Math.pow(1 - fallT, 3);
      const impactBounce = p > 0.48 ? Math.sin(Math.min(1, (p - 0.48) / 0.22) * Math.PI) * 0.09 : 0;
      const dissolveT = Math.max(0, (p - 0.45) / 0.55);

      bodyPivot.rotation.x = -fallEase * (Math.PI * 0.48);
      bodyPivot.rotation.z = fallEase * 0.34 * deathFallDir;
      bodyPivot.position.y = Math.sin(fallT * Math.PI) * 0.24 - fallEase * 0.42 + impactBounce;
      bodyPivot.position.z = -fallEase * 0.45;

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
      if (leftLimb) leftLimb.rotation.x = 0.48 * fallEase;
      if (rightLimb) rightLimb.rotation.x = -0.35 * fallEase;

      const shrink = Math.max(0.01, 1 - Math.pow(dissolveT, 1.35));
      bodyPivot.scale.set(baseScaleX * shrink, baseScaleY * shrink, baseScaleZ * shrink);
      shadow.scale.set(radiusM * 1.42 * baseScaleX * shrink, 1, radiusM * 1.42 * baseScaleZ * shrink);

      for (let i = 0; i < coreMaterials.length; i++) {
        const m = coreMaterials[i];
        m.emissive.setHex(p < 0.18 ? 0xffffff : p < 0.4 ? 0xef4444 : accentHex);
        m.emissiveIntensity = (1 - p * 0.7) * 2.2;
      }
    },
    dispose: () => {
      for (let i = 0; i < ownedMaterials.length; i++) {
        ownedMaterials[i].dispose();
      }
      ownedMaterials.length = 0;
      const variantMats = root.userData?.clonedVariantMats as THREE.Material[] | undefined;
      if (Array.isArray(variantMats)) {
        for (let i = 0; i < variantMats.length; i++) {
          variantMats[i].dispose();
        }
        variantMats.length = 0;
      }
    },
  };

  // Collect body shadow casters & close-range micro-detail meshes for structural multi-tier LOD
  const shadowCasters: THREE.Mesh[] = [];
  const microDetailMeshes: THREE.Object3D[] = [];
  bodyPivot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.castShadow) shadowCasters.push(mesh);
    if (
      mesh.geometry === geos.fangGeo ||
      mesh.geometry === geos.crystalMonolithGeo
    ) {
      microDetailMeshes.push(mesh);
    }
  });
  let prevEnemyLodTier = -1;

  // Real 3-Tier THREE.LOD (near full mesh + micro details, mid hides micro-details/orbits, far single proxy + shadow off)
  const enemyLod = new THREE.LOD();
  let lodMat: THREE.MeshBasicMaterial;
  if (materialPool) {
    lodMat = materialPool.getLod(accentHex, isBoss);
  } else {
    lodMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: isBoss ? 0.36 : 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    ownedMaterials.push(lodMat);
  }

  const lodR = Math.max(0.55, radiusM * 1.15);
  const lodNear = new THREE.Group();
  const lodNearRing = new THREE.Mesh(geos.orbRingGeo, lodMat);
  lodNearRing.rotation.x = Math.PI / 2;
  lodNearRing.scale.set(lodR * 2, lodR * 2, 0.22);
  lodNear.add(lodNearRing);
  const lodMid = new THREE.Group();
  const lodMidRing = new THREE.Mesh(geos.orbRingGeo, lodMat);
  lodMidRing.rotation.x = Math.PI / 2;
  lodMidRing.scale.set(lodR * 2, lodR * 2, 0.16);
  lodMid.add(lodMidRing);

  const lodFar = new THREE.Group();
  // Silhueta distante é criatura de verdade (cabeça, patas/braços, cauda ou
  // asas por tipo), nunca um cone/pirâmide solto (dono: "Esses monstros ai
  // esta feio"). Poucas peças com geometria compartilhada: leve no celular.
  const farSilhouette = new THREE.Group();
  const proxyScale = Math.max(0.55, radiusM * 0.9);
  const farPart = (
    geo: THREE.BufferGeometry,
    x: number, y: number, z: number,
    sx = 1, sy = 1, sz = 1, rz = 0, rx = 0
  ) => {
    const part = new THREE.Mesh(geo, primaryMat);
    part.position.set(x * proxyScale, y * proxyScale, z * proxyScale);
    part.scale.set(sx * proxyScale, sy * proxyScale, sz * proxyScale);
    part.rotation.z = rz;
    part.rotation.x = rx;
    farSilhouette.add(part);
    return part;
  };
  if (mType === 'shadow_wolf' && !isBoss) {
    farPart(geos.wolfTorsoGeo, 0, 0.62, 0);
    farPart(geos.wolfHeadGeo, 0, 0.82, 0.62);
    farPart(geos.wolfTailGeo, 0, 0.72, -0.62, 1, 1, 1, 0, 0.7);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      farPart(geos.wolfLegGeo, sx * 0.2, 0.28, sz * 0.34);
  } else if (mType === 'giant_spider' && !isBoss) {
    farPart(geos.spiderThoraxGeo, 0, 0.55, 0.18);
    farPart(geos.spiderAbdomenGeo, 0, 0.62, -0.42);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++)
      farPart(geos.spiderLegUpperGeo, sx * 0.55, 0.42, 0.3 - i * 0.3, 1, 1, 1, sx * 0.9);
  } else if (isWingedDragon) {
    farPart(geos.dragonTorsoGeo, 0, 0.78, 0);
    farPart(geos.dragonSkullGeo, 0, 1.18, 0.55);
    farPart(geos.dragonTailGeo, 0, 0.66, -0.7, 1, 1, 1, 0, 0.9);
    for (const sx of [-1, 1]) {
      farPart(geos.dragonWingInnerGeo, sx * 0.62, 1.05, -0.05, sx, 1, 1, sx * 0.35);
      farPart(geos.limbUpperGeo, sx * 0.26, 0.34, 0.3);
      farPart(geos.limbUpperGeo, sx * 0.26, 0.34, -0.34);
    }
  } else {
    farPart(geos.muscularTorsoGeo, 0, 0.92, 0);
    farPart(geos.humanoidCraniumGeo, 0, 1.52, 0.04);
    for (const sx of [-1, 1]) {
      farPart(geos.limbUpperGeo, sx * 0.44, 0.98, 0, 1, 1, 1, sx * 0.28);
      farPart(geos.limbUpperGeo, sx * 0.2, 0.36, 0);
      if (mType === 'gargoyle' || mType === 'demon')
        farPart(geos.dragonWingInnerGeo, sx * 0.55, 1.18, -0.18, sx * 0.8, 0.8, 0.8, sx * 0.4);
    }
  }
  farSilhouette.scale.set(baseScaleX, baseScaleY, baseScaleZ);
  lodFar.add(farSilhouette);

  enemyLod.addLevel(lodNear, 0);
  enemyLod.addLevel(lodMid, 16);
  enemyLod.addLevel(lodFar, 30);
  enemyLod.position.y = 0.025;
  root.add(enemyLod);
  baseRig.lod = enemyLod;

  const rawUpdate = baseRig.update;
  baseRig.update = (curEnemy: EnemyEntity, elapsedSec: number, dt: number) => {
    const lodLevel = enemyLod.getCurrentLevel();
    if (lodLevel !== prevEnemyLodTier) {
      prevEnemyLodTier = lodLevel;
      const isNear = lodLevel === 0;
      const isMidOrNear = lodLevel < 2;
      // Corpo do inimigo SEMPRE visível em qualquer distância da câmera:
      // a câmera fica a ~26m do jogador, então inimigo na tela caía no
      // LOD distante e sobrava só a silhueta minúscula flutuando
      // ("gota grande voando" que só virava inimigo ao encostar).
      bodyPivot.visible = true;
      farSilhouette.visible = false;
      if (secondaryOrbit) secondaryOrbit.visible = isNear || isBoss;
      for (let i = 0; i < microDetailMeshes.length; i++) {
        microDetailMeshes[i].visible = isNear || isBoss;
      }
      for (let i = 0; i < shadowCasters.length; i++) {
        shadowCasters[i].castShadow = castShadows && (isNear || (isMidOrNear && isBoss));
      }
    }
    // Sem congelar longe: corpo visível também anda/ataca animado
    // (a cena já reduz a frequência de animação com a distância).
    rawUpdate(curEnemy, elapsedSec, dt);
  };

  return baseRig;
}
