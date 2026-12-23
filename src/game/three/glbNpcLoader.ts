import * as THREE from 'three';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { WorldNpcRole } from '../../types/game';
import { glbAssetManager } from './glbAssetManager';
import { isManifestAssetAvailable, resolveModelManifestUrls } from './modelManifest3d';
import {
  buildArticulatedHandRig,
  buildDetailedHumanEyesAndEars,
  createAnatomicalLimbGeo,
  createAnatomicalTorsoGeo,
  createSculptedHumanHeadGeo,
  createAnatomicalJointBridgeGeo,
  FaceRigHandle,
} from './realisticAnatomy3d';

export type NpcRoleKey = WorldNpcRole | 'aliado';

export interface NpcRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  lanternOrb?: THREE.Mesh;
  questMarker?: THREE.Mesh;
  faceRig?: FaceRigHandle;
  lod: THREE.LOD;
  setLodCastShadow: (allow: boolean) => void;
  update: (elapsedSec: number, dt: number, isNearby?: boolean) => void;
  dispose: () => void;
}

export interface BuildNpcRigOptions {
  role: NpcRoleKey;
  accentColorHex: number;
  skinMat: THREE.Material;
  cloakMat: THREE.Material;
  leatherMat: THREE.Material;
  trimGoldMat: THREE.Material;
  woodMat: THREE.Material;
  glowMat: THREE.Material;
  hairBeardMat: THREE.Material;
  castShadows: boolean;
  isMobileEco?: boolean;
  sceneTracker?: Set<string>;
  maxAnisotropy?: number;
}

/**
 * Builds a draped open-front hooded cowl via sculpted non-spherical vertex profile
 * so NPC hoods look tailored and layered instead of an inverted primitive sphere.
 */
function createTailoredHoodCowlGeo(radius = 0.19): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(radius * 1.12, -0.14),
    new THREE.Vector2(radius * 1.04, -0.05),
    new THREE.Vector2(radius * 0.98, 0.04),
    new THREE.Vector2(radius * 0.94, 0.12),
    new THREE.Vector2(radius * 0.72, 0.19),
    new THREE.Vector2(radius * 0.34, 0.23),
    new THREE.Vector2(0.01, 0.24),
  ];
  const geo = new THREE.LatheGeometry(pts, 18, Math.PI * 0.22, Math.PI * 1.56);
  geo.rotateY(Math.PI * 0.5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Drape peak rearward and pinch cowl brim subtly forward at forehead
    const topT = Math.max(0, y / 0.24);
    pos.setZ(i, z - topT * 0.045 + (y > 0.14 && z > 0 ? 0.025 : 0));
    pos.setX(i, x * (1 - topT * 0.08));
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildSculptedNpcRig(opts: BuildNpcRigOptions): NpcRig3D {
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const shadowMeshes: THREE.Mesh[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();

  // Real 3-Tier LOD Groups (lod0 near full detail, lod1 simplified attire, lod2 distant silhouette)
  const lod = new THREE.LOD();
  const lod0Group = new THREE.Group();
  const lod1Group = new THREE.Group();
  const lod2Group = new THREE.Group();

  // --- Shared Anatomical Torso / Layered Cloak / Shoulder Mantle ---
  const tunicGeo = regGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0.02),
        new THREE.Vector2(0.38, 0.04),
        new THREE.Vector2(0.34, 0.45),
        new THREE.Vector2(0.28, 0.92),
        new THREE.Vector2(0.3, 1.32),
        new THREE.Vector2(0.24, 1.62),
        new THREE.Vector2(0.11, 1.72),
      ],
      18
    )
  );
  const mantleGeo = regGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.42, 1.24),
        new THREE.Vector2(0.44, 1.48),
        new THREE.Vector2(0.36, 1.68),
        new THREE.Vector2(0.13, 1.76),
      ],
      18
    )
  );
  const anatomicalChestGeo = regGeo(
    createAnatomicalTorsoGeo({
      chestRadius: 0.23,
      waistRadius: 0.16,
      height: 0.54,
      isFemale: false,
      muscularity: 0.95,
    })
  );

  const tunicMesh = new THREE.Mesh(tunicGeo, opts.cloakMat);
  tunicMesh.castShadow = opts.castShadows;
  tunicMesh.receiveShadow = true;
  shadowMeshes.push(tunicMesh);
  lod0Group.add(tunicMesh);

  const chestMesh = new THREE.Mesh(anatomicalChestGeo, opts.leatherMat);
  chestMesh.position.set(0, 1.12, 0.03);
  chestMesh.castShadow = opts.castShadows;
  shadowMeshes.push(chestMesh);
  lod0Group.add(chestMesh);

  const mantleMesh = new THREE.Mesh(mantleGeo, opts.cloakMat);
  mantleMesh.castShadow = opts.castShadows;
  shadowMeshes.push(mantleMesh);
  lod0Group.add(mantleMesh);

  const stolePts = [
    new THREE.Vector2(-0.1, 0),
    new THREE.Vector2(0.1, 0),
    new THREE.Vector2(0.13, -1.08),
    new THREE.Vector2(0, -1.24),
    new THREE.Vector2(-0.13, -1.08),
  ];
  const stoleGeo = regGeo(
    new THREE.ExtrudeGeometry(new THREE.Shape(stolePts), {
      depth: 0.035,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.008,
      bevelThickness: 0.008,
    })
  );
  const frontStole = new THREE.Mesh(stoleGeo, opts.leatherMat);
  frontStole.position.set(0, 1.62, 0.27);
  lod0Group.add(frontStole);

  const sashBeltGeo = regGeo(new THREE.TorusGeometry(0.28, 0.045, 8, 20));
  const sashBelt = new THREE.Mesh(sashBeltGeo, opts.trimGoldMat);
  sashBelt.rotation.x = Math.PI / 2;
  sashBelt.position.set(0, 1.16, 0.01);
  lod0Group.add(sashBelt);

  const backCapeShape = new THREE.Shape([
    new THREE.Vector2(-0.26, 0),
    new THREE.Vector2(0.26, 0),
    new THREE.Vector2(0.4, -1.36),
    new THREE.Vector2(0, -1.52),
    new THREE.Vector2(-0.4, -1.36),
  ]);
  const backCapeGeo = regGeo(
    new THREE.ExtrudeGeometry(backCapeShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.01,
      bevelThickness: 0.01,
    })
  );
  const backCape = new THREE.Mesh(backCapeGeo, opts.cloakMat);
  backCape.position.set(0, 1.66, -0.22);
  backCape.rotation.x = 0.12;
  backCape.castShadow = opts.castShadows;
  shadowMeshes.push(backCape);
  lod0Group.add(backCape);

  // --- Sculpted Human Head + Facial Anatomy + Beard + Tailored Hood Cowl (zero SphereGeometry hood) ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.88, 0.03);
  const headGeo = regGeo(
    createSculptedHumanHeadGeo({
      width: 0.135,
      height: 0.165,
      depth: 0.145,
      jawWidth: 0.88,
      noseProminence: 1.08,
      isMobileEco: opts.isMobileEco,
    })
  );
  headGroup.add(new THREE.Mesh(headGeo, opts.skinMat));

  const faceRig = buildDetailedHumanEyesAndEars(headGroup, {
    eyeOffsetX: 0.048,
    eyeOffsetY: 0.025,
    eyeOffsetZ: 0.125,
    eyeScale: 1.32,
    irisColor: opts.accentColorHex,
    irisEmissive: opts.accentColorHex,
    irisEmissiveIntensity: 0.9,
    browColor: 0x2b2226,
    headCenterY: 0,
    headCenterZ: 0,
    headWidth: 0.135,
    headHeight: 0.165,
    headDepth: 0.145,
    skinMat: opts.skinMat,
    trackGeo: regGeo,
    trackMat: regMat,
  });

  if (opts.role !== 'aliado') {
    const beardGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.02, -0.15),
          new THREE.Vector2(0.078, -0.075),
          new THREE.Vector2(0.104, -0.015),
          new THREE.Vector2(0.076, 0.022),
        ],
        16,
        -Math.PI * 0.44,
        Math.PI * 0.88
      )
    );
    const beard = new THREE.Mesh(beardGeo, opts.hairBeardMat);
    beard.position.set(0, -0.102, 0.048);
    headGroup.add(beard);
  }

  const hoodCowl = new THREE.Mesh(regGeo(createTailoredHoodCowlGeo(0.19)), opts.cloakMat);
  hoodCowl.position.set(0, 0.02, -0.015);
  headGroup.add(hoodCowl);
  lod0Group.add(headGroup);

  // --- Articulated Two-Segment Arms & 5-Finger Hands ---
  const upperArmGeo = regGeo(
    createAnatomicalLimbGeo('upper_arm', {
      length: 0.27,
      radiusTop: 0.068,
      radiusMid: 0.06,
      radiusBot: 0.05,
      muscleTone: 0.88,
      isMobileEco: opts.isMobileEco,
    })
  );
  const forearmGeo = regGeo(
    createAnatomicalLimbGeo('forearm', {
      length: 0.26,
      radiusTop: 0.056,
      radiusMid: 0.05,
      radiusBot: 0.038,
      muscleTone: 0.85,
      isMobileEco: opts.isMobileEco,
    })
  );
  const elbowGeo = regGeo(createAnatomicalJointBridgeGeo(0.048, opts.isMobileEco));

  const buildArm = (side: -1 | 1, curl: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.35, 1.56, side === 1 ? 0.05 : 0);
    arm.rotation.set(side === 1 ? -0.3 : 0, 0, -side * 0.14);
    const upper = new THREE.Mesh(upperArmGeo, opts.cloakMat);
    upper.position.y = -0.13;
    arm.add(upper);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.26, 0);
    forearm.rotation.x = side === 1 ? -0.35 : -0.22;
    forearm.add(new THREE.Mesh(elbowGeo, opts.cloakMat));
    const lower = new THREE.Mesh(forearmGeo, opts.cloakMat);
    lower.position.y = -0.13;
    forearm.add(lower);

    const handRig = buildArticulatedHandRig({
      palmMat: opts.skinMat,
      fingerMat: opts.skinMat,
      knuckleMat: opts.leatherMat,
      scale: 1.32,
      side,
      gripCurl: curl,
      trackGeo: regGeo,
    });
    handRig.group.position.set(0, -0.27, 0.015);
    forearm.add(handRig.group);
    arm.add(forearm);
    return arm;
  };

  const leftArm = buildArm(-1, 0.4);
  const rightArm = buildArm(1, 0.85);
  lod0Group.add(leftArm, rightArm);

  // --- Lantern Staff Prop (Lod0 detail) ---
  const staffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.52, 0.24, 0.2),
    new THREE.Vector3(0.54, 1.15, 0.22),
    new THREE.Vector3(0.52, 1.98, 0.22),
    new THREE.Vector3(0.58, 2.38, 0.3),
    new THREE.Vector3(0.68, 2.48, 0.36),
    new THREE.Vector3(0.72, 2.36, 0.34),
  ]);
  const staffMesh = new THREE.Mesh(
    regGeo(new THREE.TubeGeometry(staffCurve, 16, 0.038, 7, false)),
    opts.woodMat
  );
  staffMesh.castShadow = opts.castShadows;
  shadowMeshes.push(staffMesh);
  lod0Group.add(staffMesh);

  const lanternRing = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.18, 0.022, 6, 14)),
    opts.trimGoldMat
  );
  lanternRing.position.set(0.72, 2.18, 0.34);
  lod0Group.add(lanternRing);

  const lanternOrb = new THREE.Mesh(
    regGeo(new THREE.OctahedronGeometry(0.14, 1)),
    opts.glowMat
  );
  lanternOrb.position.set(0.72, 2.18, 0.34);
  lod0Group.add(lanternOrb);

  // --- LOD1 (Mid Distance: Cloak + Hood + Limbs, zero fine face/hand submeshes) ---
  const lod1Tunic = new THREE.Mesh(tunicGeo, opts.cloakMat);
  const lod1Mantle = new THREE.Mesh(mantleGeo, opts.cloakMat);
  const lod1Head = new THREE.Mesh(
    regGeo(createSculptedHumanHeadGeo({ width: 0.135, height: 0.165, depth: 0.145, lodLevel: 2 })),
    opts.skinMat
  );
  lod1Head.position.set(0, 1.88, 0.03);
  const lod1Hood = new THREE.Mesh(regGeo(createTailoredHoodCowlGeo(0.19)), opts.cloakMat);
  lod1Hood.position.set(0, 1.9, 0.015);
  const lod1Orb = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.14, 0)), opts.glowMat);
  lod1Orb.position.set(0.72, 2.18, 0.34);
  lod1Group.add(lod1Tunic, lod1Mantle, lod1Head, lod1Hood, lod1Orb);

  // --- LOD2 (Far Distance: Lightweight Cloak + Hooded Silhouette) ---
  const farRobeGeo = regGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0.02),
        new THREE.Vector2(0.38, 0.04),
        new THREE.Vector2(0.31, 0.85),
        new THREE.Vector2(0.36, 1.55),
        new THREE.Vector2(0.18, 1.96),
        new THREE.Vector2(0.01, 2.08),
      ],
      10
    )
  );
  const farRobe = new THREE.Mesh(farRobeGeo, opts.cloakMat);
  lod2Group.add(farRobe);

  lod.addLevel(lod0Group, 0);
  lod.addLevel(lod1Group, 16);
  lod.addLevel(lod2Group, 32);
  bodyPivot.add(lod);
  root.add(bodyPivot);

  // Floating Quest Marker above NPC head
  const questMarkerMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.5,
    })
  );
  const questMarker = new THREE.Mesh(
    regGeo(new THREE.OctahedronGeometry(0.28, 0)),
    questMarkerMat
  );
  questMarker.scale.set(0.7, 1.45, 0.7);
  questMarker.position.y = 2.95;
  root.add(questMarker);

  // Optional external GLB NPC hook when artist sculpted NPC asset is present in manifest
  let glbModel: THREE.Group | null = null;
  let glbMixer: THREE.AnimationMixer | null = null;
  const glbMats: THREE.Material[] = [];
  const npcKey = `npc:${opts.role}`;
  if (isManifestAssetAvailable(npcKey)) {
    void glbAssetManager
      .acquireGlb(
        npcKey,
        resolveModelManifestUrls(npcKey, 'lod0'),
        opts.sceneTracker,
        opts.maxAnisotropy ?? 4,
        'lod0'
      )
      .then((loaded) => {
        if (loaded.status !== 'loaded') return;
        const cloned = cloneSkinnedScene(loaded.scene) as THREE.Group;
        cloned.traverse((n) => {
          const m = n as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = opts.castShadows;
          m.receiveShadow = true;
          if (m.material && !Array.isArray(m.material)) {
            const c = m.material.clone();
            glbMats.push(c);
            m.material = c;
          }
        });
        bodyPivot.visible = false;
        root.add(cloned);
        glbModel = cloned;
        if (loaded.animations.length > 0) {
          glbMixer = new THREE.AnimationMixer(cloned);
          glbMixer.clipAction(loaded.animations[0]).play();
        }
      });
  }

  let disposed = false;

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    lanternOrb,
    questMarker,
    faceRig,
    lod,
    setLodCastShadow: (allow: boolean) => {
      const en = allow && opts.castShadows;
      for (let i = 0; i < shadowMeshes.length; i++) {
        shadowMeshes[i].castShadow = en;
      }
    },
    update: (elapsedSec: number, dt: number, isNearby = false) => {
      if (disposed) return;
      if (glbMixer) {
        glbMixer.update(Math.min(0.05, Math.max(0.001, dt)));
      }
      bodyPivot.position.y = Math.sin(elapsedSec * 2.1) * 0.035;
      headGroup.rotation.y = Math.sin(elapsedSec * 1.15) * (isNearby ? 0.24 : 0.14);
      headGroup.rotation.x = Math.sin(elapsedSec * 1.6) * 0.05;
      leftArm.rotation.x = Math.sin(elapsedSec * 1.8) * 0.06;
      rightArm.rotation.x = -0.3 + Math.cos(elapsedSec * 1.7) * 0.05;
      faceRig?.update(isNearby ? 'victory' : 'idle', elapsedSec, dt, isNearby ? 0.65 : 0.45);

      lanternOrb.rotation.y = elapsedSec * 1.5;
      lanternOrb.position.y = 2.18 + Math.sin(elapsedSec * 3.1) * 0.04;

      if (questMarker.visible) {
        questMarker.position.y = 2.95 + Math.sin(elapsedSec * 3.2) * 0.14;
        questMarker.rotation.y = elapsedSec * 2.1;
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      if (glbMixer) {
        glbMixer.stopAllAction();
        if (glbModel) glbMixer.uncacheRoot(glbModel);
        glbMixer = null;
      }
      for (let i = 0; i < glbMats.length; i++) glbMats[i].dispose();
      glbMats.length = 0;
      for (let i = 0; i < ownedGeos.length; i++) ownedGeos[i].dispose();
      for (let i = 0; i < ownedMats.length; i++) ownedMats[i].dispose();
      ownedGeos.length = 0;
      ownedMats.length = 0;
    },
  };
}
