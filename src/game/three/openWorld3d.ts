import * as THREE from 'three';
import { DarkoriaEngine } from '../engine';
import { safeFinite } from './graphicsIntegrity';
import {
  computeBloomEmissiveIntensity,
  ProceduralTexturePack,
  toWorldX,
  toWorldZ,
} from './materials';
import {
  AnatomySkinMaps,
  buildArticulatedHandRig,
  buildDetailedHumanEyesAndEars,
  createAnatomicalJointBridgeGeo,
  createAnatomicalLimbGeo,
  createAnatomySkinMaps,
  createSculptedHumanHeadGeo,
  FaceRigHandle,
} from './realisticAnatomy3d';

interface ChestNode3D {
  group: THREE.Group;
  lidPivot: THREE.Group;
  glowCore: THREE.Mesh;
  groundRing: THREE.Mesh;
  beaconCrystal: THREE.Mesh;
}

type CampaignKind =
  | 'cage'
  | 'portal'
  | 'artifact'
  | 'protect_ally'
  | 'secret_seal'
  | 'material_node';

interface CampaignNode3D {
  group: THREE.Group;
  animPivot: THREE.Group;
  ring: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  kindGroups: Record<CampaignKind, THREE.Group>;
}

/**
 * Generates a procedural weathered oak & forged iron wood-plank texture pack
 * so treasure chests and wooden relics exhibit crisp realistic grain under PBR lighting.
 */
function createWoodPbrTextures(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 128;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = size;
  bCan.height = size;
  const bCtx = bCan.getContext('2d')!;

  cCtx.fillStyle = '#4a2a18';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let s = 881721;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Horizontal plank seams & organic grain streaks
  for (let p = 0; p < 4; p++) {
    const y = (p * size) / 4;
    cCtx.fillStyle = p % 2 === 0 ? 'rgba(62, 34, 18, 0.45)' : 'rgba(92, 52, 28, 0.35)';
    cCtx.fillRect(0, y, size, size / 4);
    cCtx.fillStyle = '#241209';
    cCtx.fillRect(0, y, size, 2);
    bCtx.fillStyle = '#303030';
    bCtx.fillRect(0, y, size, 2);
  }

  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 16 + rand() * 44;
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(28, 14, 7, 0.35)' : 'rgba(128, 76, 44, 0.22)';
    cCtx.fillRect(x, y, len, 1.3);
    bCtx.fillStyle = rand() > 0.5 ? 'rgba(64,64,64,0.45)' : 'rgba(176,176,176,0.35)';
    bCtx.fillRect(x, y, len, 1.3);
  }

  const colorMap = new THREE.CanvasTexture(cCan);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return {
    colorMap,
    bumpMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Renders interactive Open-World 3D landmarks in Darkoria (Realistic Dark Fantasy 3D — zero BoxGeometry):
 * - 4 Hidden Treasure Chests (Comum / Raro / Épico) with curved timber/iron craft & animated hinged lids
 * - 1 Regional 3D NPC with sculpted human anatomy, hooded mantle, hands & ornate lantern staff
 * - 1 Secret Arcane Dungeon Portal with fluted monolith pillars, gothic arch & spinning vortex
 * - Pooled Golden Crown Halo rings beneath active Rare Elite monsters
 * - Distinct 3D Campaign Stage Objects (Cage, Portal, Artifact, Ally Warden, Secret Seal, Resource Vein)
 */
export class OpenWorldObjects3D {
  public readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly texturesToDispose: Array<{ dispose: () => void }> = [];
  private readonly npcSkinMaps: AnatomySkinMaps;

  private readonly chestNodes: ChestNode3D[] = [];

  private readonly npcGroup = new THREE.Group();
  private readonly npcBodyPivot = new THREE.Group();
  private readonly npcFaceRig: FaceRigHandle;
  private readonly npcLanternOrb: THREE.Mesh;
  private readonly npcQuestMarker: THREE.Mesh;
  private readonly npcRing: THREE.Mesh;
  private lastSyncSec = 0;

  private readonly portalGroup = new THREE.Group();
  private readonly portalVortexRing: THREE.Mesh;
  private readonly portalDisc: THREE.Mesh;
  private readonly portalSeal: THREE.Mesh;
  private readonly portalBeam: THREE.Mesh;
  private readonly portalWarmLight: THREE.PointLight;

  private readonly rareEliteRings: THREE.Mesh[] = [];
  private readonly campaignNodes: CampaignNode3D[] = [];

  private readonly eggNestGroup = new THREE.Group();
  private readonly eggNestEggMesh: THREE.Mesh;
  private readonly eggNestAuraRing: THREE.Mesh;
  private readonly eggNestEggMat: THREE.MeshStandardMaterial;
  private readonly eggNestAuraMat: THREE.MeshBasicMaterial;
  private readonly eggNestMotes: THREE.Mesh[] = [];
  private readonly eggNestMoteMat: THREE.MeshBasicMaterial;

  constructor(engine: DarkoriaEngine, textures: ProceduralTexturePack) {
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const woodTex = createWoodPbrTextures();
    this.texturesToDispose.push(woodTex);

    const stoneMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x2d2840,
        map: textures.stoneColor,
        roughness: 0.76,
        metalness: 0.18,
        bumpMap: textures.stoneBump,
        bumpScale: 0.06,
      })
    );

    const darkIronMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a2f3d,
        roughness: 0.36,
        metalness: 0.84,
        bumpMap: textures.metalBrushedBump,
        bumpScale: 0.04,
      })
    );

    const woodMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: woodTex.colorMap,
        bumpMap: woodTex.bumpMap,
        bumpScale: 0.045,
        roughness: 0.72,
        metalness: 0.12,
      })
    );

    // ------------------------------------------------------------------
    // 1. HIDDEN TREASURE CHESTS (Sculpted Bowed Timber & Forged Iron — zero BoxGeometry)
    // ------------------------------------------------------------------
    // Carved stone dais plinth beneath chest
    const chestDaisGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.95, 0),
          new THREE.Vector2(0.92, 0.08),
          new THREE.Vector2(0.84, 0.14),
          new THREE.Vector2(0, 0.14),
        ],
        12
      )
    );

    // Flared curved trapezoidal chest hull extruded cleanly with beveled edges
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.34, 0);
    hullShape.lineTo(0.34, 0);
    hullShape.quadraticCurveTo(0.41, 0.25, 0.39, 0.5);
    hullShape.lineTo(-0.39, 0.5);
    hullShape.quadraticCurveTo(-0.41, 0.25, -0.34, 0);
    hullShape.closePath();

    const chestBaseGeo = regGeo(
      new THREE.ExtrudeGeometry(hullShape, {
        depth: 1.06,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.03,
        bevelSegments: 2,
      })
    );
    chestBaseGeo.center();
    chestBaseGeo.rotateY(Math.PI / 2);

    // Arched iron rib band hugging chest hull & lid
    const bandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, -0.4),
      new THREE.Vector3(0, 0.52, -0.42),
      new THREE.Vector3(0, 0.88, -0.22),
      new THREE.Vector3(0, 0.94, 0),
      new THREE.Vector3(0, 0.88, 0.22),
      new THREE.Vector3(0, 0.52, 0.42),
      new THREE.Vector3(0, 0.02, 0.4),
    ]);
    const chestHullBandGeo = regGeo(new THREE.TubeGeometry(bandCurve, 18, 0.038, 7, false));

    const chestLidGeo = regGeo(
      new THREE.CylinderGeometry(0.41, 0.41, 1.12, 18, 1, false, 0, Math.PI)
    );
    chestLidGeo.rotateZ(Math.PI / 2);

    const lidArcBandGeo = regGeo(
      new THREE.TorusGeometry(0.42, 0.032, 7, 16, Math.PI)
    );
    lidArcBandGeo.rotateY(Math.PI / 2);

    // Ornate Heraldic Clasp Hasp
    const claspShape = new THREE.Shape();
    claspShape.moveTo(0, 0.14);
    claspShape.quadraticCurveTo(0.11, 0.11, 0.09, -0.02);
    claspShape.lineTo(0.05, -0.15);
    claspShape.lineTo(0, -0.19);
    claspShape.lineTo(-0.05, -0.15);
    claspShape.lineTo(-0.09, -0.02);
    claspShape.quadraticCurveTo(-0.11, 0.11, 0, 0.14);
    const chestLockGeo = regGeo(
      new THREE.ExtrudeGeometry(claspShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments: 2,
      })
    );
    chestLockGeo.center();

    // Glowing Treasure Core Bed (ellipsoid gem cluster inside chest)
    const chestCoreGeo = regGeo(new THREE.SphereGeometry(0.32, 14, 10));
    chestCoreGeo.scale(1.45, 0.45, 0.92);

    const crystalGeo = regGeo(new THREE.OctahedronGeometry(0.24, 1));
    const ringGeo = regGeo(new THREE.PlaneGeometry(2.55, 2.55));

    for (let i = 0; i < engine.chests.length; i++) {
      const chest = engine.chests[i];
      const accentHex =
        chest.rarity === 'epico'
          ? 0xc084fc
          : chest.rarity === 'raro'
            ? 0x38bdf8
            : 0xfbbf24;
      const accentCol = new THREE.Color(accentHex);
      const bloomIntensity = computeBloomEmissiveIntensity(accentCol, 1.35, 1.5, 3.6);

      const trimMat = regMat(
        new THREE.MeshStandardMaterial({
          color: accentHex,
          roughness: 0.26,
          metalness: 0.88,
          emissive: accentCol,
          emissiveIntensity: 0.3,
          bumpMap: textures.metalBrushedBump,
          bumpScale: 0.03,
        })
      );

      const glowMat = regMat(
        new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentCol,
          emissiveIntensity: bloomIntensity,
          roughness: 0.18,
          metalness: 0.25,
        })
      );

      const ringMat = regMat(
        new THREE.MeshBasicMaterial({
          map: textures.arcaneRuneCircleTexture,
          color: accentCol,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );

      const root = new THREE.Group();
      root.position.set(toWorldX(chest.x), 0, toWorldZ(chest.y));
      root.rotation.y = i * 1.57 + 0.35;

      const dais = new THREE.Mesh(chestDaisGeo, stoneMat);
      dais.receiveShadow = true;
      root.add(dais);

      const base = new THREE.Mesh(chestBaseGeo, woodMat);
      base.position.y = 0.39;
      base.castShadow = true;
      base.receiveShadow = true;
      root.add(base);

      // Decorative curved iron straps & gilded bands
      const bandL = new THREE.Mesh(chestHullBandGeo, darkIronMat);
      bandL.position.set(-0.36, 0.12, 0);
      bandL.scale.set(1, 0.62, 1.02);
      root.add(bandL);

      const bandR = new THREE.Mesh(chestHullBandGeo, darkIronMat);
      bandR.position.set(0.36, 0.12, 0);
      bandR.scale.set(1, 0.62, 1.02);
      root.add(bandR);

      const lockPlate = new THREE.Mesh(chestLockGeo, trimMat);
      lockPlate.position.set(0, 0.56, 0.42);
      root.add(lockPlate);

      const glowCore = new THREE.Mesh(chestCoreGeo, glowMat);
      glowCore.position.y = 0.62;
      root.add(glowCore);

      // Hinged arched lid pivoting from rear edge
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.65, -0.4);
      const lidMesh = new THREE.Mesh(chestLidGeo, woodMat);
      lidMesh.position.set(0, 0, 0.4);
      lidMesh.castShadow = true;
      lidPivot.add(lidMesh);

      for (const bx of [-0.36, 0.36]) {
        const lidBand = new THREE.Mesh(lidArcBandGeo, trimMat);
        lidBand.position.set(bx, 0, 0.4);
        lidPivot.add(lidBand);
      }

      const lidClasp = new THREE.Mesh(chestLockGeo, trimMat);
      lidClasp.scale.setScalar(0.75);
      lidClasp.position.set(0, 0.04, 0.82);
      lidPivot.add(lidClasp);

      root.add(lidPivot);

      const beaconCrystal = new THREE.Mesh(crystalGeo, glowMat);
      beaconCrystal.scale.set(0.85, 1.4, 0.85);
      beaconCrystal.position.y = 1.62;
      root.add(beaconCrystal);

      const groundRing = new THREE.Mesh(ringGeo, ringMat);
      groundRing.rotation.x = -Math.PI / 2;
      groundRing.position.y = 0.04;
      root.add(groundRing);

      this.group.add(root);
      this.chestNodes.push({
        group: root,
        lidPivot,
        glowCore,
        groundRing,
        beaconCrystal,
      });
    }

    // ------------------------------------------------------------------
    // 2. REGIONAL 3D NPC (Realistic Sculpted Human Chronicler + Hooded Mantle + Lantern Staff)
    // ------------------------------------------------------------------
    const npcColorHex = engine.worldNpc
      ? new THREE.Color(engine.worldNpc.accentColor).getHex()
      : 0x34d399;
    const npcCol = new THREE.Color(npcColorHex);
    const npcBloom = computeBloomEmissiveIntensity(npcCol, 1.5, 1.6, 3.8);

    this.npcSkinMaps = createAnatomySkinMaps('warrior', 4, false);
    const npcSkinMat = regMat(
      new THREE.MeshStandardMaterial({
        map: this.npcSkinMaps.colorMap,
        bumpMap: this.npcSkinMaps.bumpMap,
        bumpScale: 0.012,
        roughnessMap: this.npcSkinMaps.roughnessMap,
        roughness: 0.56,
        metalness: 0.02,
      })
    );

    const npcPadGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(1.58, 0),
          new THREE.Vector2(1.48, 0.12),
          new THREE.Vector2(1.32, 0.24),
          new THREE.Vector2(0, 0.24),
        ],
        18
      )
    );
    const npcPad = new THREE.Mesh(npcPadGeo, stoneMat);
    npcPad.receiveShadow = true;
    this.npcGroup.add(npcPad);

    const npcRingMat = regMat(
      new THREE.MeshBasicMaterial({
        map: textures.arcaneRuneCircleTexture,
        color: npcCol,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.npcRing = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(3.6, 3.6)), npcRingMat);
    this.npcRing.rotation.x = -Math.PI / 2;
    this.npcRing.position.y = 0.04;
    this.npcGroup.add(this.npcRing);

    const cloakMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d1832,
        roughness: 0.78,
        metalness: 0.12,
      })
    );
    const leatherMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2419,
        roughness: 0.72,
        metalness: 0.1,
      })
    );
    const trimGoldMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.26,
        metalness: 0.86,
        bumpMap: textures.metalBrushedBump,
        bumpScale: 0.03,
      })
    );
    const hairBeardMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x2f2930,
        roughness: 0.85,
        metalness: 0.05,
      })
    );
    const npcGlowMat = regMat(
      new THREE.MeshStandardMaterial({
        color: npcCol,
        emissive: npcCol,
        emissiveIntensity: npcBloom,
        roughness: 0.2,
        metalness: 0.22,
      })
    );

    // Sculpted layered lower robe + tunic waist + draped upper torso
    const robeSkirtGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.56, 0),
          new THREE.Vector2(0.46, 0.38),
          new THREE.Vector2(0.32, 0.76),
          new THREE.Vector2(0.24, 0.94),
        ],
        18
      )
    );
    const robeSkirt = new THREE.Mesh(robeSkirtGeo, cloakMat);
    robeSkirt.position.y = 0.24;
    robeSkirt.castShadow = true;
    this.npcBodyPivot.add(robeSkirt);

    const torsoGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.22, 0),
          new THREE.Vector2(0.25, 0.18),
          new THREE.Vector2(0.32, 0.44),
          new THREE.Vector2(0.29, 0.62),
          new THREE.Vector2(0.14, 0.7),
        ],
        18
      )
    );
    const torso = new THREE.Mesh(torsoGeo, leatherMat);
    torso.position.y = 1.02;
    torso.castShadow = true;
    this.npcBodyPivot.add(torso);

    // Ornate Shoulder Mantle & Draped Back Cloak
    const mantleGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.42, 0),
          new THREE.Vector2(0.36, 0.14),
          new THREE.Vector2(0.22, 0.24),
          new THREE.Vector2(0.14, 0.28),
        ],
        18
      )
    );
    const mantle = new THREE.Mesh(mantleGeo, cloakMat);
    mantle.position.y = 1.54;
    this.npcBodyPivot.add(mantle);

    const collarRing = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.19, 0.032, 7, 18)),
      trimGoldMat
    );
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = 1.66;
    this.npcBodyPivot.add(collarRing);

    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.26, 0);
    capeShape.lineTo(0.26, 0);
    capeShape.quadraticCurveTo(0.42, -0.65, 0.52, -1.35);
    capeShape.lineTo(0.15, -1.28);
    capeShape.lineTo(0, -1.42);
    capeShape.lineTo(-0.15, -1.28);
    capeShape.lineTo(-0.52, -1.35);
    capeShape.quadraticCurveTo(-0.42, -0.65, -0.26, 0);
    const capeGeo = regGeo(
      new THREE.ExtrudeGeometry(capeShape, {
        depth: 0.035,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      })
    );
    const backCape = new THREE.Mesh(capeGeo, cloakMat);
    backCape.position.set(0, 1.66, -0.22);
    backCape.rotation.x = 0.12;
    backCape.castShadow = true;
    this.npcBodyPivot.add(backCape);

    // Sculpted Human Head with real facial geometry, eyes, beard & open-front hood cowl
    const npcHead = new THREE.Group();
    npcHead.position.set(0, 1.88, 0.03);
    const headMesh = new THREE.Mesh(
      regGeo(
        createSculptedHumanHeadGeo({
          width: 0.135,
          height: 0.165,
          depth: 0.145,
          jawWidth: 0.88,
          noseProminence: 1.08,
          isMobileEco: false,
        })
      ),
      npcSkinMat
    );
    npcHead.add(headMesh);

    this.npcFaceRig = buildDetailedHumanEyesAndEars(npcHead, {
      eyeOffsetX: 0.048,
      eyeOffsetY: 0.025,
      eyeOffsetZ: 0.125,
      eyeScale: 1.32,
      irisColor: npcColorHex,
      irisEmissive: npcColorHex,
      irisEmissiveIntensity: 0.9,
      browColor: 0x2b2226,
      headCenterY: 0,
      headCenterZ: 0,
      headWidth: 0.135,
      headHeight: 0.165,
      headDepth: 0.145,
      skinMat: npcSkinMat,
      trackGeo: regGeo,
      trackMat: regMat,
    });

    // Sculpted beard seated strictly below lower lip + open-front hooded cowl framing the face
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
    const beard = new THREE.Mesh(beardGeo, hairBeardMat);
    beard.position.set(0, -0.102, 0.048);
    npcHead.add(beard);

    const hoodCowlGeo = regGeo(
      new THREE.SphereGeometry(0.195, 18, 14, Math.PI * 0.18, Math.PI * 1.64, 0, Math.PI * 0.74)
    );
    const hoodCowl = new THREE.Mesh(hoodCowlGeo, cloakMat);
    hoodCowl.rotation.y = Math.PI * 0.5;
    hoodCowl.position.set(0, 0.025, -0.025);
    npcHead.add(hoodCowl);
    this.npcBodyPivot.add(npcHead);

    // Sculpted Two-Segment Arms, Elbow Joint Bridges & Articulated 5-Finger Hands
    const npcUpperArmGeo = regGeo(
      createAnatomicalLimbGeo('upper_arm', {
        length: 0.27,
        radiusTop: 0.068,
        radiusMid: 0.06,
        radiusBot: 0.05,
        muscleTone: 0.88,
        isMobileEco: false,
      })
    );
    const npcForearmGeo = regGeo(
      createAnatomicalLimbGeo('forearm', {
        length: 0.26,
        radiusTop: 0.056,
        radiusMid: 0.05,
        radiusBot: 0.038,
        muscleTone: 0.85,
        isMobileEco: false,
      })
    );
    const npcElbowGeo = regGeo(createAnatomicalJointBridgeGeo(0.048, false));

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.34, 1.56, 0);
    leftArm.rotation.z = 0.14;
    const lUpper = new THREE.Mesh(npcUpperArmGeo, cloakMat);
    lUpper.position.y = -0.13;
    leftArm.add(lUpper);
    const lForearm = new THREE.Group();
    lForearm.position.set(0, -0.26, 0);
    lForearm.rotation.x = -0.22;
    lForearm.add(new THREE.Mesh(npcElbowGeo, cloakMat));
    const lLower = new THREE.Mesh(npcForearmGeo, cloakMat);
    lLower.position.y = -0.13;
    lForearm.add(lLower);
    const lHandRig = buildArticulatedHandRig({
      palmMat: npcSkinMat,
      fingerMat: npcSkinMat,
      knuckleMat: leatherMat,
      scale: 1.35,
      side: -1,
      gripCurl: 0.4,
      trackGeo: regGeo,
    });
    lHandRig.group.position.set(0, -0.27, 0.015);
    lForearm.add(lHandRig.group);
    leftArm.add(lForearm);
    this.npcBodyPivot.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.36, 1.56, 0.05);
    rightArm.rotation.set(-0.3, 0, -0.14);
    const rUpper = new THREE.Mesh(npcUpperArmGeo, cloakMat);
    rUpper.position.y = -0.13;
    rightArm.add(rUpper);
    const rForearm = new THREE.Group();
    rForearm.position.set(0, -0.26, 0);
    rForearm.rotation.x = -0.35;
    rForearm.add(new THREE.Mesh(npcElbowGeo, cloakMat));
    const rLower = new THREE.Mesh(npcForearmGeo, cloakMat);
    rLower.position.y = -0.13;
    rForearm.add(rLower);
    const rHandRig = buildArticulatedHandRig({
      palmMat: npcSkinMat,
      fingerMat: npcSkinMat,
      knuckleMat: leatherMat,
      scale: 1.35,
      side: 1,
      gripCurl: 0.85,
      trackGeo: regGeo,
    });
    rHandRig.group.position.set(0, -0.27, 0.02);
    rForearm.add(rHandRig.group);
    rightArm.add(rForearm);
    this.npcBodyPivot.add(rightArm);

    // Gnarled Arcane Lantern Staff (curved wooden crook + bronze lantern cage + glowing crystal)
    const staffCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.52, 0.24, 0.2),
      new THREE.Vector3(0.54, 1.15, 0.22),
      new THREE.Vector3(0.52, 1.98, 0.22),
      new THREE.Vector3(0.58, 2.38, 0.3),
      new THREE.Vector3(0.68, 2.48, 0.36),
      new THREE.Vector3(0.72, 2.36, 0.34),
    ]);
    const staffMesh = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(staffCurve, 18, 0.038, 7, false)),
      woodMat
    );
    staffMesh.castShadow = true;
    this.npcBodyPivot.add(staffMesh);

    const lanternRing = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.18, 0.022, 6, 16)),
      trimGoldMat
    );
    lanternRing.position.set(0.72, 2.18, 0.34);
    this.npcBodyPivot.add(lanternRing);

    this.npcLanternOrb = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.14, 1)), npcGlowMat);
    this.npcLanternOrb.position.set(0.72, 2.18, 0.34);
    this.npcBodyPivot.add(this.npcLanternOrb);

    this.npcGroup.add(this.npcBodyPivot);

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
    this.npcQuestMarker = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.28, 0)), questMarkerMat);
    this.npcQuestMarker.scale.set(0.7, 1.45, 0.7);
    this.npcQuestMarker.position.y = 2.95;
    this.npcGroup.add(this.npcQuestMarker);

    if (engine.worldNpc) {
      this.npcGroup.position.set(toWorldX(engine.worldNpc.x), 0, toWorldZ(engine.worldNpc.y));
    } else {
      this.npcGroup.visible = false;
    }
    this.group.add(this.npcGroup);

    // ------------------------------------------------------------------
    // 3. SECRET ARCANE DUNGEON PORTAL (Fluted Monolith Pillars + Gothic Arch — zero BoxGeometry)
    // ------------------------------------------------------------------
    const portalHex = engine.worldPortal
      ? new THREE.Color(engine.worldPortal.accentColor).getHex()
      : 0xa855f7;
    const portalCol = new THREE.Color(portalHex);
    const portalBloom = computeBloomEmissiveIntensity(portalCol, 1.65, 1.8, 4.4);

    const portalDaisGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(2.45, 0),
          new THREE.Vector2(2.38, 0.16),
          new THREE.Vector2(2.12, 0.24),
          new THREE.Vector2(2.02, 0.38),
          new THREE.Vector2(0, 0.38),
        ],
        20
      )
    );
    const portalBase = new THREE.Mesh(portalDaisGeo, stoneMat);
    portalBase.receiveShadow = true;
    this.portalGroup.add(portalBase);

    // Sculpted Fluted Stone Pillars flanking the portal
    const monolithGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.42, 0),
          new THREE.Vector2(0.38, 0.24),
          new THREE.Vector2(0.3, 0.36),
          new THREE.Vector2(0.26, 2.35),
          new THREE.Vector2(0.34, 2.58),
          new THREE.Vector2(0.4, 2.75),
          new THREE.Vector2(0, 2.75),
        ],
        10
      )
    );
    const pillarL = new THREE.Mesh(monolithGeo, stoneMat);
    pillarL.position.set(-1.52, 0.28, 0);
    pillarL.castShadow = true;
    this.portalGroup.add(pillarL);

    const pillarR = new THREE.Mesh(monolithGeo, stoneMat);
    pillarR.position.set(1.52, 0.28, 0);
    pillarR.castShadow = true;
    this.portalGroup.add(pillarR);

    // Gothic Stone Arch spanning top of monolith pillars
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.55, 2.75, 0),
      new THREE.Vector3(-1.35, 3.45, 0),
      new THREE.Vector3(0, 3.85, 0),
      new THREE.Vector3(1.35, 3.45, 0),
      new THREE.Vector3(1.55, 2.75, 0),
    ]);
    const archMesh = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(archCurve, 20, 0.26, 8, false)),
      stoneMat
    );
    archMesh.castShadow = true;
    this.portalGroup.add(archMesh);

    const keystoneShape = new THREE.Shape();
    keystoneShape.moveTo(-0.28, 0.34);
    keystoneShape.lineTo(0.28, 0.34);
    keystoneShape.lineTo(0.18, -0.28);
    keystoneShape.lineTo(0, -0.4);
    keystoneShape.lineTo(-0.18, -0.28);
    keystoneShape.closePath();
    const keystoneGeo = regGeo(
      new THREE.ExtrudeGeometry(keystoneShape, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      })
    );
    keystoneGeo.center();
    const keystone = new THREE.Mesh(keystoneGeo, stoneMat);
    keystone.position.set(0, 3.85, 0);
    this.portalGroup.add(keystone);

    const portalVortexMat = regMat(
      new THREE.MeshStandardMaterial({
        color: portalCol,
        emissive: portalCol,
        emissiveIntensity: portalBloom,
        roughness: 0.2,
        metalness: 0.5,
      })
    );

    const keystoneGem = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.16, 1)), portalVortexMat);
    keystoneGem.scale.set(0.85, 1.35, 0.85);
    keystoneGem.position.set(0, 3.84, 0.24);
    this.portalGroup.add(keystoneGem);

    this.portalVortexRing = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(1.18, 0.11, 10, 28)),
      portalVortexMat
    );
    this.portalVortexRing.position.set(0, 1.82, 0);
    this.portalGroup.add(this.portalVortexRing);

    const portalDiscMat = regMat(
      new THREE.MeshBasicMaterial({
        map: textures.runeSealTexture,
        color: portalCol,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.portalDisc = new THREE.Mesh(regGeo(new THREE.CircleGeometry(1.12, 24)), portalDiscMat);
    this.portalDisc.position.set(0, 1.82, 0);
    this.portalGroup.add(this.portalDisc);

    this.portalSeal = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(4.8, 4.8)), portalDiscMat);
    this.portalSeal.rotation.x = -Math.PI / 2;
    this.portalSeal.position.y = 0.06;
    this.portalGroup.add(this.portalSeal);

    const beamMat = regMat(
      new THREE.MeshBasicMaterial({
        color: portalCol,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.portalBeam = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.32, 1.05, 8.2, 12, 1, true)),
      beamMat
    );
    this.portalBeam.position.y = 4.1;
    this.portalGroup.add(this.portalBeam);

    // Warm amber/fire sconces flanking the portal pillars + soft local PointLight
    const sconceFlameMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xffa63a,
        transparent: true,
        opacity: 0.92,
      })
    );
    const sconceBowlGeo = regGeo(new THREE.CylinderGeometry(0.18, 0.1, 0.14, 8));
    const sconceFlameGeo = regGeo(new THREE.OctahedronGeometry(0.13, 0));
    for (const sx of [-1.52, 1.52] as const) {
      const bowl = new THREE.Mesh(sconceBowlGeo, stoneMat);
      bowl.position.set(sx, 2.98, 0.26);
      this.portalGroup.add(bowl);
      const flame = new THREE.Mesh(sconceFlameGeo, sconceFlameMat);
      flame.scale.set(0.85, 1.35, 0.85);
      flame.position.set(sx, 3.16, 0.26);
      this.portalGroup.add(flame);
    }

    this.portalWarmLight = new THREE.PointLight(0xff942e, 2.6, 14, 1.7);
    this.portalWarmLight.castShadow = false;
    this.portalWarmLight.position.set(0, 2.9, 1.2);
    this.portalGroup.add(this.portalWarmLight);

    if (engine.worldPortal) {
      this.portalGroup.position.set(toWorldX(engine.worldPortal.x), 0, toWorldZ(engine.worldPortal.y));
    }
    this.portalGroup.visible = false;
    this.group.add(this.portalGroup);

    // ------------------------------------------------------------------
    // 4. POOLED RARE ELITE GOLDEN GROUND HALOS (up to 3 simultaneous)
    // ------------------------------------------------------------------
    const rareHaloGeo = regGeo(new THREE.PlaneGeometry(3.2, 3.2));
    const rareHaloMat = regMat(
      new THREE.MeshBasicMaterial({
        map: textures.arcaneRuneCircleTexture,
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(rareHaloGeo, rareHaloMat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.08;
      m.visible = false;
      this.group.add(m);
      this.rareEliteRings.push(m);
    }

    // ------------------------------------------------------------------
    // 5. POOLED NARRATIVE CAMPAIGN STAGE OBJECTS (Distinct 3D Models per Kind, up to 16)
    // ------------------------------------------------------------------
    const campBaseGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(1.15, 0),
          new THREE.Vector2(1.04, 0.18),
          new THREE.Vector2(0.88, 0.3),
          new THREE.Vector2(0, 0.3),
        ],
        14
      )
    );
    const campRingGeo = regGeo(new THREE.PlaneGeometry(3.1, 3.1));

    // Shared geometries for distinct campaign object kinds
    const cageBarGeo = regGeo(new THREE.CylinderGeometry(0.036, 0.04, 1.75, 8));
    const cageCapRingGeo = regGeo(new THREE.TorusGeometry(0.68, 0.055, 7, 18));
    cageCapRingGeo.rotateX(Math.PI / 2);
    const cageWispGeo = regGeo(new THREE.SphereGeometry(0.32, 12, 10));

    const miniArchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78, 0.28, 0),
      new THREE.Vector3(-0.72, 1.55, 0),
      new THREE.Vector3(0, 2.15, 0),
      new THREE.Vector3(0.72, 1.55, 0),
      new THREE.Vector3(0.78, 0.28, 0),
    ]);
    const miniArchGeo = regGeo(new THREE.TubeGeometry(miniArchCurve, 14, 0.14, 7, false));
    const miniVortexGeo = regGeo(new THREE.TorusGeometry(0.58, 0.065, 8, 22));

    const chaliceGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.26, 0),
          new THREE.Vector2(0.1, 0.16),
          new THREE.Vector2(0.08, 0.42),
          new THREE.Vector2(0.32, 0.72),
          new THREE.Vector2(0.36, 0.92),
          new THREE.Vector2(0.28, 0.92),
          new THREE.Vector2(0, 0.68),
        ],
        12
      )
    );
    const relicOrbGeo = regGeo(new THREE.OctahedronGeometry(0.24, 1));
    const haloRingGeo = regGeo(new THREE.TorusGeometry(0.46, 0.035, 6, 20));

    const allyCloakGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.46, 0),
          new THREE.Vector2(0.36, 0.55),
          new THREE.Vector2(0.28, 1.15),
          new THREE.Vector2(0.18, 1.38),
        ],
        12
      )
    );
    const allyHeadGeo = regGeo(
      createSculptedHumanHeadGeo({
        width: 0.125,
        height: 0.155,
        depth: 0.135,
        isMobileEco: true,
      })
    );
    const allyShieldGeo = regGeo(new THREE.TorusGeometry(0.92, 0.04, 6, 22));
    allyShieldGeo.rotateX(Math.PI / 2);

    const steleShape = new THREE.Shape();
    steleShape.moveTo(-0.34, 0);
    steleShape.lineTo(0.34, 0);
    steleShape.lineTo(0.24, 1.55);
    steleShape.lineTo(0, 1.92);
    steleShape.lineTo(-0.24, 1.55);
    steleShape.closePath();
    const sealSteleGeo = regGeo(
      new THREE.ExtrudeGeometry(steleShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      })
    );
    sealSteleGeo.center();

    const veinRockGeo = regGeo(new THREE.IcosahedronGeometry(0.55, 1));
    veinRockGeo.scale(1.15, 0.65, 1.05);
    const veinShardGeo = regGeo(new THREE.ConeGeometry(0.14, 0.68, 6));

    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(campBaseGeo, stoneMat);
      base.receiveShadow = true;
      g.add(base);

      const mat = regMat(
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xfbbf24,
          emissiveIntensity: 1.65,
          roughness: 0.22,
          metalness: 0.48,
        })
      );

      const animPivot = new THREE.Group();
      animPivot.position.y = 0.3;
      g.add(animPivot);

      // Build distinct visual sub-assemblies per CampaignStageObjectEntity.kind
      const cageGrp = new THREE.Group();
      for (let b = 0; b < 8; b++) {
        const a = (b * Math.PI * 2) / 8;
        const bar = new THREE.Mesh(cageBarGeo, darkIronMat);
        bar.position.set(Math.cos(a) * 0.66, 0.88, Math.sin(a) * 0.66);
        cageGrp.add(bar);
      }
      const topRing = new THREE.Mesh(cageCapRingGeo, darkIronMat);
      topRing.position.y = 1.74;
      const prisonerSoul = new THREE.Mesh(cageWispGeo, mat);
      prisonerSoul.position.y = 0.86;
      cageGrp.add(topRing, prisonerSoul);
      animPivot.add(cageGrp);

      const campPortalGrp = new THREE.Group();
      const mArch = new THREE.Mesh(miniArchGeo, stoneMat);
      const mVortex = new THREE.Mesh(miniVortexGeo, mat);
      mVortex.position.y = 1.08;
      campPortalGrp.add(mArch, mVortex);
      animPivot.add(campPortalGrp);

      const artifactGrp = new THREE.Group();
      const chalice = new THREE.Mesh(chaliceGeo, trimGoldMat);
      chalice.position.y = 0.05;
      const orb = new THREE.Mesh(relicOrbGeo, mat);
      orb.position.y = 1.15;
      const halo = new THREE.Mesh(haloRingGeo, mat);
      halo.position.y = 1.15;
      artifactGrp.add(chalice, orb, halo);
      animPivot.add(artifactGrp);

      const allyGrp = new THREE.Group();
      const allyCloak = new THREE.Mesh(allyCloakGeo, cloakMat);
      const allyHeadPivot = new THREE.Group();
      allyHeadPivot.position.set(0, 1.54, 0.02);
      const allyHead = new THREE.Mesh(allyHeadGeo, npcSkinMat);
      allyHeadPivot.add(allyHead);
      buildDetailedHumanEyesAndEars(allyHeadPivot, {
        eyeOffsetX: 0.044,
        eyeOffsetY: 0.022,
        eyeOffsetZ: 0.118,
        eyeScale: 1.18,
        irisColor: 0x38bdf8,
        irisEmissive: 0x0284c7,
        irisEmissiveIntensity: 0.72,
        browColor: 0x2b2226,
        headCenterY: 0,
        headCenterZ: 0,
        headWidth: 0.125,
        headHeight: 0.155,
        headDepth: 0.135,
        skinMat: npcSkinMat,
        trackGeo: regGeo,
        trackMat: regMat,
      });
      const allyAura = new THREE.Mesh(allyShieldGeo, mat);
      allyAura.position.y = 0.85;
      allyGrp.add(allyCloak, allyHeadPivot, allyAura);
      animPivot.add(allyGrp);

      const sealGrp = new THREE.Group();
      const stele = new THREE.Mesh(sealSteleGeo, stoneMat);
      stele.position.y = 0.96;
      const sigilCore = new THREE.Mesh(relicOrbGeo, mat);
      sigilCore.position.set(0, 1.05, 0.16);
      const sealRing = new THREE.Mesh(haloRingGeo, mat);
      sealRing.position.y = 1.05;
      sealRing.rotation.x = Math.PI / 3;
      sealGrp.add(stele, sigilCore, sealRing);
      animPivot.add(sealGrp);

      const nodeGrp = new THREE.Group();
      const oreRock = new THREE.Mesh(veinRockGeo, stoneMat);
      oreRock.position.y = 0.25;
      nodeGrp.add(oreRock);
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const ang = (sIdx * Math.PI * 2) / 4 + 0.4;
        const shard = new THREE.Mesh(veinShardGeo, mat);
        shard.position.set(Math.cos(ang) * 0.26, 0.45 + (sIdx % 2) * 0.12, Math.sin(ang) * 0.26);
        shard.rotation.set((sIdx % 2 === 0 ? 1 : -1) * 0.22, ang, 0.28);
        nodeGrp.add(shard);
      }
      animPivot.add(nodeGrp);

      const kindGroups: Record<CampaignKind, THREE.Group> = {
        cage: cageGrp,
        portal: campPortalGrp,
        artifact: artifactGrp,
        protect_ally: allyGrp,
        secret_seal: sealGrp,
        material_node: nodeGrp,
      };

      const ringMat = regMat(
        new THREE.MeshBasicMaterial({
          map: textures.arcaneRuneCircleTexture,
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ring = new THREE.Mesh(campRingGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(ring);

      g.visible = false;
      this.group.add(g);
      this.campaignNodes.push({ group: g, animPivot, ring, mat, ringMat, kindGroups });
    }

    // ------------------------------------------------------------------
    // 6. HIDDEN WORLD DRAGON EGG NEST (Stylized Stone/Branch Nest + Aura)
    // ------------------------------------------------------------------
    const nestBaseGeo = regGeo(new THREE.TorusGeometry(0.92, 0.22, 10, 22));
    const nestBase = new THREE.Mesh(nestBaseGeo, stoneMat);
    nestBase.rotation.x = Math.PI / 2;
    nestBase.position.y = 0.16;
    nestBase.castShadow = true;
    nestBase.receiveShadow = true;
    this.eggNestGroup.add(nestBase);

    const nestTwigGeo = regGeo(new THREE.TorusGeometry(0.68, 0.11, 8, 18));
    const nestTwig = new THREE.Mesh(nestTwigGeo, woodMat);
    nestTwig.rotation.x = Math.PI / 2;
    nestTwig.position.y = 0.24;
    this.eggNestGroup.add(nestTwig);

    const eggGeo = regGeo(new THREE.SphereGeometry(0.56, 20, 20));
    eggGeo.scale(0.78, 1.18, 0.78);
    this.eggNestEggMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
        roughness: 0.28,
        metalness: 0.35,
      })
    );
    this.eggNestEggMesh = new THREE.Mesh(eggGeo, this.eggNestEggMat);
    this.eggNestEggMesh.position.y = 0.88;
    this.eggNestEggMesh.castShadow = true;
    this.eggNestGroup.add(this.eggNestEggMesh);

    const auraGeo = regGeo(new THREE.PlaneGeometry(3.2, 3.2));
    this.eggNestAuraMat = regMat(
      new THREE.MeshBasicMaterial({
        map: textures.arcaneRuneCircleTexture,
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.eggNestAuraRing = new THREE.Mesh(auraGeo, this.eggNestAuraMat);
    this.eggNestAuraRing.rotation.x = -Math.PI / 2;
    this.eggNestAuraRing.position.y = 0.06;
    this.eggNestGroup.add(this.eggNestAuraRing);

    const moteGeo = regGeo(new THREE.SphereGeometry(0.08, 8, 8));
    this.eggNestMoteMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    for (let i = 0; i < 6; i++) {
      const mote = new THREE.Mesh(moteGeo, this.eggNestMoteMat);
      this.eggNestGroup.add(mote);
      this.eggNestMotes.push(mote);
    }

    this.eggNestGroup.visible = false;
    this.group.add(this.eggNestGroup);
  }

  public sync(engine: DarkoriaEngine, elapsedSec: number): void {
    // 1. Sync Hidden Treasure Chests
    for (let i = 0; i < this.chestNodes.length; i++) {
      const node = this.chestNodes[i];
      const chest = engine.chests[i];
      if (!chest) continue;

      node.lidPivot.rotation.x = -chest.openAnim * 1.18;
      node.beaconCrystal.visible = !chest.opened;
      node.groundRing.visible = !chest.opened;
      node.glowCore.visible = !chest.opened || chest.openAnim < 0.9;

      if (!chest.opened) {
        node.beaconCrystal.position.y = 1.62 + Math.sin(elapsedSec * 3.4 + i) * 0.16;
        node.beaconCrystal.rotation.y = elapsedSec * 2.1 + i;
        node.groundRing.rotation.z = elapsedSec * 0.85;
      }
    }

    const syncDt =
      this.lastSyncSec > 0
        ? THREE.MathUtils.clamp(elapsedSec - this.lastSyncSec, 0.008, 0.05)
        : 0.016;
    this.lastSyncSec = elapsedSec;

    // 2. Sync Regional 3D NPC
    if (engine.worldNpc) {
      this.npcGroup.visible = true;
      const dx = toWorldX(engine.player.x) - this.npcGroup.position.x;
      const dz = toWorldZ(engine.player.y) - this.npcGroup.position.z;
      this.npcBodyPivot.rotation.y = Math.atan2(dx, dz);
      this.npcBodyPivot.position.y = Math.sin(elapsedSec * 2.2) * 0.035;
      this.npcFaceRig.update('idle', elapsedSec, syncDt, 0.72);
      this.npcLanternOrb.position.y = 2.18 + Math.sin(elapsedSec * 3.8) * 0.05;
      this.npcLanternOrb.rotation.y = elapsedSec * 1.8;
      this.npcRing.rotation.z = elapsedSec * 0.5;

      const questStatus = engine.worldNpc.quest.status;
      this.npcQuestMarker.visible = questStatus !== 'completed';
      if (this.npcQuestMarker.visible) {
        this.npcQuestMarker.position.y = 2.95 + Math.sin(elapsedSec * 4.2) * 0.16;
        this.npcQuestMarker.rotation.y = elapsedSec * 2.2;
        const mat = this.npcQuestMarker.material as THREE.MeshStandardMaterial;
        if (questStatus === 'active') {
          mat.color.setHex(0x34d399);
          mat.emissive.setHex(0x10b981);
        } else {
          mat.color.setHex(0xfde047);
          mat.emissive.setHex(0xf59e0b);
        }
      }
    }

    // 3. Sync Arcane Dungeon Portal
    if (engine.worldPortal && engine.worldPortal.active) {
      this.portalGroup.visible = true;
      const speed = engine.worldPortal.engaged ? 3.2 : 1.4;
      this.portalVortexRing.rotation.z = elapsedSec * speed;
      this.portalDisc.rotation.z = -elapsedSec * (speed * 0.85);
      this.portalSeal.rotation.z = elapsedSec * 0.7;
      this.portalBeam.visible = !engine.worldPortal.cleared;
      this.portalDisc.visible = !engine.worldPortal.cleared;
      this.portalBeam.rotation.y = elapsedSec * 0.9;
      this.portalWarmLight.intensity = 2.4 + Math.sin(elapsedSec * 5.2) * 0.35;
    } else {
      this.portalGroup.visible = false;
    }

    // 4. Sync Rare Elite Golden Ground Rings
    let ringIdx = 0;
    for (let i = 0; i < engine.enemies.length && ringIdx < this.rareEliteRings.length; i++) {
      const e = engine.enemies[i];
      if (!e.isRareElite) continue;
      const ring = this.rareEliteRings[ringIdx++];
      ring.visible = true;
      ring.position.set(safeFinite(toWorldX(e.x), 0), 0.08, safeFinite(toWorldZ(e.y), 0));
      ring.rotation.z = -elapsedSec * 1.9;
      const pulse = Math.max(0.2, safeFinite(1 + Math.sin(elapsedSec * 6.5) * 0.1, 1));
      ring.scale.setScalar(pulse);
    }
    for (let i = ringIdx; i < this.rareEliteRings.length; i++) {
      this.rareEliteRings[i].visible = false;
    }

    // 5. Sync Narrative Campaign Stage Objects
    const objs = engine.campaignStageObjects;
    const kinds: CampaignKind[] = [
      'cage',
      'portal',
      'artifact',
      'protect_ally',
      'secret_seal',
      'material_node',
    ];
    for (let i = 0; i < this.campaignNodes.length; i++) {
      const node = this.campaignNodes[i];
      const obj = objs[i];
      if (!obj || obj.collected) {
        node.group.visible = false;
        continue;
      }
      node.group.visible = true;
      node.group.position.set(safeFinite(toWorldX(obj.x), 0), 0, safeFinite(toWorldZ(obj.y), 0));
      node.mat.color.set(obj.accentColor);
      node.mat.emissive.set(obj.accentColor);
      node.ringMat.color.set(obj.accentColor);

      for (let k = 0; k < kinds.length; k++) {
        node.kindGroups[kinds[k]].visible = kinds[k] === obj.kind;
      }

      const hpScale =
        obj.maxHp && obj.hp !== undefined
          ? Math.max(0.2, safeFinite(0.68 + 0.32 * (obj.hp / Math.max(1, obj.maxHp)), 1))
          : 1;
      node.animPivot.scale.setScalar(hpScale);

      if (obj.kind === 'artifact') {
        node.animPivot.rotation.y = elapsedSec * 1.2 + i;
      } else if (obj.kind === 'portal') {
        node.animPivot.rotation.y = Math.sin(elapsedSec * 0.8 + i) * 0.2;
      } else if (obj.kind === 'protect_ally') {
        node.animPivot.position.y = 0.3 + Math.sin(elapsedSec * 2.5 + i) * 0.04;
      } else {
        node.animPivot.rotation.y = i * 0.7;
      }
      node.ring.rotation.z = elapsedSec * 1.1;
    }

    // 6. Sync Hidden World Dragon Egg Nest & 25m Proximity Elemental Aura
    const nest = engine.hiddenEggNest;
    if (nest && !nest.collected) {
      this.eggNestGroup.visible = true;
      this.eggNestGroup.position.set(
        safeFinite(toWorldX(nest.x), 0),
        0,
        safeFinite(toWorldZ(nest.y), 0)
      );
      const prox = engine.getHiddenEggProximity();
      const near = Boolean(prox?.withinAura);
      const proximityFactor = near
        ? Math.max(0.25, 1 - (prox?.distMeters ?? 25) / 25)
        : 0;

      this.eggNestEggMat.color.set(nest.glowColor);
      this.eggNestEggMat.emissive.set(nest.primaryColor);
      this.eggNestEggMat.emissiveIntensity = computeBloomEmissiveIntensity(
        near ? 0.65 + proximityFactor * 1.15 : 0.28
      );
      this.eggNestEggMesh.position.y =
        0.88 + Math.sin(elapsedSec * (near ? 3.2 : 1.6)) * (near ? 0.14 : 0.05);
      this.eggNestEggMesh.rotation.y = elapsedSec * (near ? 0.9 : 0.3);

      this.eggNestAuraMat.color.set(nest.glowColor);
      this.eggNestAuraMat.opacity = near ? 0.42 + proximityFactor * 0.45 : 0.16;
      this.eggNestAuraRing.rotation.z = elapsedSec * (near ? 1.15 : 0.35);
      const auraScale = near ? 1.0 + proximityFactor * 0.32 : 0.85;
      this.eggNestAuraRing.scale.setScalar(auraScale);

      this.eggNestMoteMat.color.set(nest.glowColor);
      this.eggNestMoteMat.opacity = near ? 0.55 + proximityFactor * 0.4 : 0.18;
      for (let i = 0; i < this.eggNestMotes.length; i++) {
        const mote = this.eggNestMotes[i];
        const ang = elapsedSec * (near ? 1.6 : 0.55) + (i * Math.PI * 2) / this.eggNestMotes.length;
        const rad = near ? 0.95 + Math.sin(elapsedSec * 2 + i) * 0.22 : 0.82;
        const h = 0.5 + ((elapsedSec * (near ? 0.9 : 0.35) + i * 0.45) % 1.8);
        mote.position.set(Math.cos(ang) * rad, h, Math.sin(ang) * rad);
        mote.scale.setScalar(near ? 1.0 + proximityFactor * 0.5 : 0.55);
      }
    } else {
      this.eggNestGroup.visible = false;
    }
  }

  public dispose(): void {
    this.portalWarmLight.dispose();
    this.npcSkinMaps.dispose();
    for (const t of this.texturesToDispose) t.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
