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

  // --- Corpo de personagem legível de cima: pernas, quadril, tronco com
  // armadura e ombreiras. Nada de manto em cone até o chão (era isso que
  // fazia o NPC parecer um objeto/totem na tela do jogador).
  const legGeo = regGeo(new THREE.CylinderGeometry(0.105, 0.072, 0.86, 10));
  const bootGeo = regGeo(new THREE.CylinderGeometry(0.085, 0.105, 0.18, 10));
  const bootToeGeo = regGeo(new THREE.SphereGeometry(0.095, 10, 8));
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Mesh(legGeo, opts.leatherMat);
    leg.name = side < 0 ? 'npc_leg_left' : 'npc_leg_right';
    leg.position.set(side * 0.17, 0.55, 0);
    leg.rotation.z = -side * 0.05;
    leg.castShadow = opts.castShadows;
    shadowMeshes.push(leg);
    lod0Group.add(leg);

    const boot = new THREE.Mesh(bootGeo, opts.leatherMat);
    boot.name = side < 0 ? 'npc_boot_left' : 'npc_boot_right';
    boot.position.set(side * 0.19, 0.09, 0.01);
    boot.castShadow = opts.castShadows;
    lod0Group.add(boot);

    const toe = new THREE.Mesh(bootToeGeo, opts.leatherMat);
    toe.scale.set(0.95, 0.55, 1.45);
    toe.position.set(side * 0.19, 0.055, 0.11);
    lod0Group.add(toe);
  }

  const hipsGeo = regGeo(new THREE.CylinderGeometry(0.27, 0.24, 0.3, 14));
  const hipsMesh = new THREE.Mesh(hipsGeo, opts.leatherMat);
  hipsMesh.name = 'npc_hips';
  hipsMesh.scale.set(1, 1, 0.78);
  hipsMesh.position.y = 1.0;
  hipsMesh.castShadow = opts.castShadows;
  shadowMeshes.push(hipsMesh);
  lod0Group.add(hipsMesh);

  // Saia curta de tiras (tassets) só até a coxa: as pernas continuam visíveis.
  const tassetsGeo = regGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.36, 0.78),
        new THREE.Vector2(0.33, 0.94),
        new THREE.Vector2(0.29, 1.1),
      ],
      14
    )
  );
  const tassetsMesh = new THREE.Mesh(tassetsGeo, opts.cloakMat);
  tassetsMesh.name = 'npc_tassets';
  tassetsMesh.castShadow = opts.castShadows;
  lod0Group.add(tassetsMesh);

  const anatomicalChestGeo = regGeo(
    createAnatomicalTorsoGeo({
      chestRadius: 0.3,
      waistRadius: 0.21,
      height: 0.62,
      isFemale: false,
      muscularity: 0.95,
    })
  );
  const chestMesh = new THREE.Mesh(anatomicalChestGeo, opts.cloakMat);
  chestMesh.name = 'npc_torso';
  chestMesh.position.set(0, 1.14, 0.02);
  chestMesh.castShadow = opts.castShadows;
  shadowMeshes.push(chestMesh);
  lod0Group.add(chestMesh);

  // Peitoral/armadura na frente, na cor de destaque do NPC.
  const breastplateGeo = regGeo(new THREE.SphereGeometry(0.25, 14, 12));
  const breastplate = new THREE.Mesh(breastplateGeo, opts.trimGoldMat);
  breastplate.name = 'npc_breastplate';
  breastplate.scale.set(1.12, 1.28, 0.5);
  breastplate.position.set(0, 1.42, 0.17);
  breastplate.castShadow = opts.castShadows;
  lod0Group.add(breastplate);

  const shoulderGeo = regGeo(new THREE.SphereGeometry(0.175, 12, 10));
  for (const side of [-1, 1] as const) {
    const shoulder = new THREE.Mesh(shoulderGeo, opts.trimGoldMat);
    shoulder.name = side < 0 ? 'npc_shoulder_left' : 'npc_shoulder_right';
    shoulder.scale.set(1.25, 0.78, 1.12);
    shoulder.position.set(side * 0.4, 1.6, 0.01);
    shoulder.castShadow = opts.castShadows;
    shadowMeshes.push(shoulder);
    lod0Group.add(shoulder);
  }

  const stolePts = [
    new THREE.Vector2(-0.09, 0),
    new THREE.Vector2(0.09, 0),
    new THREE.Vector2(0.11, -0.52),
    new THREE.Vector2(0, -0.64),
    new THREE.Vector2(-0.11, -0.52),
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
  frontStole.position.set(0, 1.66, 0.3);
  lod0Group.add(frontStole);

  const sashBeltGeo = regGeo(new THREE.TorusGeometry(0.27, 0.05, 8, 20));
  const sashBelt = new THREE.Mesh(sashBeltGeo, opts.trimGoldMat);
  sashBelt.name = 'npc_belt';
  sashBelt.rotation.x = Math.PI / 2;
  sashBelt.scale.set(1, 0.8, 1);
  sashBelt.position.set(0, 1.12, 0.01);
  lod0Group.add(sashBelt);

  const backCapeShape = new THREE.Shape([
    new THREE.Vector2(-0.3, 0),
    new THREE.Vector2(0.3, 0),
    new THREE.Vector2(0.38, -0.95),
    new THREE.Vector2(0, -1.08),
    new THREE.Vector2(-0.38, -0.95),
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
  headGroup.name = 'npc_head';
  headGroup.position.set(0, 1.84, 0.03);
  const headGeo = regGeo(
    createSculptedHumanHeadGeo({
      width: 0.16,
      height: 0.19,
      depth: 0.17,
      jawWidth: 0.88,
      noseProminence: 1.08,
      isMobileEco: opts.isMobileEco,
    })
  );
  const headMesh = new THREE.Mesh(headGeo, opts.skinMat);
  headMesh.name = 'npc_head_mesh';
  headMesh.castShadow = opts.castShadows;
  headGroup.add(headMesh);

  // Cabelo visível por cima/atrás da cabeça (o capuz escondia o rosto e
  // ajudava o NPC a parecer um cone).
  const hairGeo = regGeo(new THREE.SphereGeometry(0.175, 14, 12));
  const hairMesh = new THREE.Mesh(hairGeo, opts.hairBeardMat);
  hairMesh.name = 'npc_hair';
  hairMesh.scale.set(0.98, 0.92, 1.02);
  hairMesh.position.set(0, 0.075, -0.045);
  headGroup.add(hairMesh);

  const faceRig = buildDetailedHumanEyesAndEars(headGroup, {
    eyeOffsetX: 0.056,
    eyeOffsetY: 0.03,
    eyeOffsetZ: 0.148,
    eyeScale: 1.32,
    irisColor: opts.accentColorHex,
    irisEmissive: opts.accentColorHex,
    irisEmissiveIntensity: 0.9,
    browColor: 0x2b2226,
    headCenterY: 0,
    headCenterZ: 0,
    headWidth: 0.16,
    headHeight: 0.19,
    headDepth: 0.17,
    skinMat: opts.skinMat,
    trackGeo: regGeo,
    trackMat: regMat,
  });

  if (opts.role === 'forja' || opts.role === 'guia') {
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

  if (opts.role === 'guia') {
    const hoodCowl = new THREE.Mesh(regGeo(createTailoredHoodCowlGeo(0.21)), opts.cloakMat);
    hoodCowl.name = 'npc_hood';
    hoodCowl.position.set(0, 0.03, -0.02);
    headGroup.add(hoodCowl);
  }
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
    arm.name = side < 0 ? 'npc_arm_left' : 'npc_arm_right';
    arm.position.set(side * 0.44, 1.56, side === 1 ? 0.05 : 0);
    // Braços afastados do tronco: de cima, lê-se ombro-braço-mão, não cone.
    arm.rotation.set(side === 1 ? -0.3 : 0, 0, -side * 0.42);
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

  // --- Acessório por papel: cajado com lanterna só para o guia; os demais
  // levam espada na cintura ou bolsa, sem objeto brilhante escondendo o corpo.
  let lanternOrb: THREE.Mesh | undefined;
  if (opts.role === 'guia') {
    const staffCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.62, 0.1, 0.2),
      new THREE.Vector3(0.64, 1.0, 0.22),
      new THREE.Vector3(0.62, 1.78, 0.22),
      new THREE.Vector3(0.68, 2.08, 0.3),
      new THREE.Vector3(0.78, 2.16, 0.36),
      new THREE.Vector3(0.82, 2.05, 0.34),
    ]);
    const staffMesh = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(staffCurve, 16, 0.035, 7, false)),
      opts.woodMat
    );
    staffMesh.name = 'npc_staff';
    staffMesh.castShadow = opts.castShadows;
    shadowMeshes.push(staffMesh);
    lod0Group.add(staffMesh);

    const lanternRing = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.15, 0.02, 6, 14)),
      opts.trimGoldMat
    );
    lanternRing.position.set(0.82, 1.9, 0.34);
    lod0Group.add(lanternRing);

    lanternOrb = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.11, 1)), opts.glowMat);
    lanternOrb.name = 'npc_lantern_orb';
    lanternOrb.position.set(0.82, 1.9, 0.34);
    lod0Group.add(lanternOrb);
  } else if (opts.role === 'mercador') {
    const pouch = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.16, 10, 8)), opts.woodMat);
    pouch.name = 'npc_pouch';
    pouch.scale.set(1, 1.15, 0.8);
    pouch.position.set(-0.36, 0.92, 0.14);
    lod0Group.add(pouch);
  } else {
    const blade = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.012, 0.045, 0.78, 6)),
      opts.trimGoldMat
    );
    blade.name = 'npc_sword';
    blade.position.set(0.4, 0.72, 0.1);
    blade.rotation.z = 0.5;
    lod0Group.add(blade);
    const guard = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.09, 0.022, 6, 12)),
      opts.leatherMat
    );
    guard.position.set(0.29, 1.06, 0.1);
    guard.rotation.z = 0.5;
    lod0Group.add(guard);
  }

  // --- LOD1/LOD2: silhueta de pessoa também de longe (pernas + tronco +
  // cabeça + braços), nunca manto em cone.
  const buildSimplePerson = (group: THREE.Group, detail: boolean) => {
    for (const side of [-1, 1] as const) {
      const leg = new THREE.Mesh(legGeo, opts.leatherMat);
      leg.name = side < 0 ? 'npc_leg_left' : 'npc_leg_right';
      leg.position.set(side * 0.17, 0.55, 0);
      group.add(leg);
      const arm = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.065, 0.05, 0.62, 8)),
        opts.cloakMat
      );
      arm.name = side < 0 ? 'npc_arm_left' : 'npc_arm_right';
      arm.position.set(side * 0.5, 1.28, 0.02);
      arm.rotation.z = -side * 0.42;
      group.add(arm);
      if (detail) {
        const shoulder = new THREE.Mesh(shoulderGeo, opts.trimGoldMat);
        shoulder.scale.set(1.25, 0.78, 1.12);
        shoulder.position.set(side * 0.4, 1.6, 0.01);
        group.add(shoulder);
      }
    }
    const torso = new THREE.Mesh(anatomicalChestGeo, opts.cloakMat);
    torso.name = 'npc_torso';
    torso.position.set(0, 1.14, 0.02);
    group.add(torso);
    const hips = new THREE.Mesh(hipsGeo, opts.leatherMat);
    hips.scale.set(1, 1, 0.78);
    hips.position.y = 1.0;
    group.add(hips);
    const head = new THREE.Mesh(
      regGeo(
        createSculptedHumanHeadGeo({ width: 0.16, height: 0.19, depth: 0.17, lodLevel: 2 })
      ),
      opts.skinMat
    );
    head.name = 'npc_head_mesh';
    head.position.set(0, 1.84, 0.03);
    group.add(head);
    const hair = new THREE.Mesh(hairGeo, opts.hairBeardMat);
    hair.name = 'npc_hair';
    hair.scale.set(0.98, 0.92, 1.02);
    hair.position.set(0, 1.915, -0.015);
    group.add(hair);
  };
  buildSimplePerson(lod1Group, true);
  buildSimplePerson(lod2Group, false);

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
    regGeo(new THREE.OctahedronGeometry(0.13, 0)),
    questMarkerMat
  );
  questMarker.name = 'npc_quest_marker';
  questMarker.scale.set(0.7, 1.45, 0.7);
  questMarker.position.y = 2.32;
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

      if (lanternOrb) {
        lanternOrb.rotation.y = elapsedSec * 1.5;
        lanternOrb.position.y = 1.9 + Math.sin(elapsedSec * 3.1) * 0.04;
      }

      if (questMarker.visible) {
        questMarker.position.y = 2.32 + Math.sin(elapsedSec * 3.2) * 0.08;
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
