import * as THREE from 'three';
import { DarkoriaEngine } from '../engine';
import {
  computeBloomEmissiveIntensity,
  ProceduralTexturePack,
  toWorldX,
  toWorldZ,
} from './materials';

interface ChestNode3D {
  group: THREE.Group;
  lidPivot: THREE.Group;
  glowCore: THREE.Mesh;
  groundRing: THREE.Mesh;
  beaconCrystal: THREE.Mesh;
}

/**
 * Renders interactive Open-World 3D landmarks in Darkoria:
 * - 4 Hidden Treasure Chests (Comum / Raro / Épico) with animated hinged lids
 * - 1 Regional 3D NPC with hooded cloak, lantern staff & floating quest crystal
 * - 1 Secret Arcane Dungeon Portal with stone monolith pillars & spinning vortex ring
 * - Pooled Golden Crown Halo rings beneath active Rare Elite monsters
 */
export class OpenWorldObjects3D {
  public readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly chestNodes: ChestNode3D[] = [];

  private readonly npcGroup = new THREE.Group();
  private readonly npcBodyPivot = new THREE.Group();
  private readonly npcLanternOrb: THREE.Mesh;
  private readonly npcQuestMarker: THREE.Mesh;
  private readonly npcRing: THREE.Mesh;

  private readonly portalGroup = new THREE.Group();
  private readonly portalVortexRing: THREE.Mesh;
  private readonly portalDisc: THREE.Mesh;
  private readonly portalSeal: THREE.Mesh;
  private readonly portalBeam: THREE.Mesh;

  private readonly rareEliteRings: THREE.Mesh[] = [];

  constructor(engine: DarkoriaEngine, textures: ProceduralTexturePack) {
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    const stoneMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x252136,
        roughness: 0.78,
        metalness: 0.22,
        bumpMap: textures.stoneBump,
        bumpScale: 0.04,
      })
    );

    // ------------------------------------------------------------------
    // 1. HIDDEN TREASURE CHESTS (4 per map, rarity-tinted metal & glow)
    // ------------------------------------------------------------------
    const chestBaseGeo = regGeo(new THREE.BoxGeometry(1.16, 0.56, 0.78));
    const chestLidGeo = regGeo(new THREE.CylinderGeometry(0.39, 0.39, 1.18, 10, 1, false, 0, Math.PI));
    chestLidGeo.rotateZ(Math.PI / 2);
    const chestBandGeo = regGeo(new THREE.BoxGeometry(0.12, 0.6, 0.84));
    const chestLockGeo = regGeo(new THREE.BoxGeometry(0.18, 0.22, 0.08));
    const chestCoreGeo = regGeo(new THREE.BoxGeometry(0.96, 0.14, 0.58));
    const crystalGeo = regGeo(new THREE.OctahedronGeometry(0.22, 0));
    const ringGeo = regGeo(new THREE.PlaneGeometry(2.35, 2.35));

    const woodMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2316,
        roughness: 0.72,
        metalness: 0.15,
      })
    );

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
          roughness: 0.3,
          metalness: 0.85,
          emissive: accentCol,
          emissiveIntensity: 0.32,
        })
      );

      const glowMat = regMat(
        new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentCol,
          emissiveIntensity: bloomIntensity,
          roughness: 0.2,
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
      root.rotation.y = (i * 1.57) + 0.35;

      const base = new THREE.Mesh(chestBaseGeo, woodMat);
      base.position.y = 0.28;
      root.add(base);

      // Decorative metal bands
      const bandL = new THREE.Mesh(chestBandGeo, trimMat);
      bandL.position.set(-0.38, 0.29, 0);
      root.add(bandL);
      const bandR = new THREE.Mesh(chestBandGeo, trimMat);
      bandR.position.set(0.38, 0.29, 0);
      root.add(bandR);

      const lock = new THREE.Mesh(chestLockGeo, trimMat);
      lock.position.set(0, 0.44, 0.41);
      root.add(lock);

      const glowCore = new THREE.Mesh(chestCoreGeo, glowMat);
      glowCore.position.y = 0.54;
      root.add(glowCore);

      // Hinged lid pivoting from the rear edge
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.56, -0.39);
      const lidMesh = new THREE.Mesh(chestLidGeo, woodMat);
      lidMesh.position.set(0, 0, 0.39);
      lidPivot.add(lidMesh);

      const lidTrim = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(1.2, 0.08, 0.14)),
        trimMat
      );
      lidTrim.position.set(0, 0.02, 0.74);
      lidPivot.add(lidTrim);
      root.add(lidPivot);

      const beaconCrystal = new THREE.Mesh(crystalGeo, glowMat);
      beaconCrystal.position.y = 1.48;
      root.add(beaconCrystal);

      const groundRing = new THREE.Mesh(ringGeo, ringMat);
      groundRing.rotation.x = -Math.PI / 2;
      groundRing.position.y = 0.05;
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
    // 2. REGIONAL 3D NPC (Hooded Chronicler / Guardian + Lantern Staff)
    // ------------------------------------------------------------------
    const npcColorHex = engine.worldNpc
      ? new THREE.Color(engine.worldNpc.accentColor).getHex()
      : 0x34d399;
    const npcCol = new THREE.Color(npcColorHex);
    const npcBloom = computeBloomEmissiveIntensity(npcCol, 1.5, 1.6, 3.8);

    const npcPad = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(1.25, 1.52, 0.22, 8)),
      stoneMat
    );
    npcPad.position.y = 0.11;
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
    this.npcRing = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(3.5, 3.5)), npcRingMat);
    this.npcRing.rotation.x = -Math.PI / 2;
    this.npcRing.position.y = 0.05;
    this.npcGroup.add(this.npcRing);

    const cloakMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e1830,
        roughness: 0.72,
        metalness: 0.18,
      })
    );
    const trimGoldMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.32,
        metalness: 0.82,
      })
    );
    const npcGlowMat = regMat(
      new THREE.MeshStandardMaterial({
        color: npcCol,
        emissive: npcCol,
        emissiveIntensity: npcBloom,
        roughness: 0.2,
        metalness: 0.2,
      })
    );

    const robe = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.56, 1.48, 10)), cloakMat);
    robe.position.y = 0.96;
    this.npcBodyPivot.add(robe);

    const shoulders = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.42, 0.48, 0.24, 8)), trimGoldMat);
    shoulders.position.y = 1.46;
    this.npcBodyPivot.add(shoulders);

    const hood = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.32, 10, 8)), cloakMat);
    hood.position.y = 1.82;
    this.npcBodyPivot.add(hood);

    const eyeGlow = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.24, 0.06, 0.08)), npcGlowMat);
    eyeGlow.position.set(0, 1.82, 0.28);
    this.npcBodyPivot.add(eyeGlow);

    // Arcane Lantern Staff
    const staffShaft = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.045, 0.055, 2.05, 6)), trimGoldMat);
    staffShaft.position.set(0.54, 1.24, 0.16);
    this.npcBodyPivot.add(staffShaft);

    this.npcLanternOrb = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.18, 1)), npcGlowMat);
    this.npcLanternOrb.position.set(0.54, 2.34, 0.16);
    this.npcBodyPivot.add(this.npcLanternOrb);

    this.npcGroup.add(this.npcBodyPivot);

    // Floating Quest Diamond Marker above NPC head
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
    // 3. SECRET ARCANE DUNGEON PORTAL (Stone Arch + Spinning Vortex)
    // ------------------------------------------------------------------
    const portalHex = engine.worldPortal
      ? new THREE.Color(engine.worldPortal.accentColor).getHex()
      : 0xa855f7;
    const portalCol = new THREE.Color(portalHex);
    const portalBloom = computeBloomEmissiveIntensity(portalCol, 1.65, 1.8, 4.4);

    const portalBase = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(1.9, 2.3, 0.34, 8)),
      stoneMat
    );
    portalBase.position.y = 0.17;
    this.portalGroup.add(portalBase);

    const archPillarGeo = regGeo(new THREE.BoxGeometry(0.46, 3.0, 0.52));
    const pillarL = new THREE.Mesh(archPillarGeo, stoneMat);
    pillarL.position.set(-1.55, 1.55, 0);
    pillarL.rotation.z = -0.08;
    this.portalGroup.add(pillarL);

    const pillarR = new THREE.Mesh(archPillarGeo, stoneMat);
    pillarR.position.set(1.55, 1.55, 0);
    pillarR.rotation.z = 0.08;
    this.portalGroup.add(pillarR);

    const archTop = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.4, 0.42, 0.58)), stoneMat);
    archTop.position.set(0, 3.12, 0);
    this.portalGroup.add(archTop);

    const portalVortexMat = regMat(
      new THREE.MeshStandardMaterial({
        color: portalCol,
        emissive: portalCol,
        emissiveIntensity: portalBloom,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    this.portalVortexRing = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(1.18, 0.11, 10, 28)),
      portalVortexMat
    );
    this.portalVortexRing.position.set(0, 1.68, 0);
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
    this.portalDisc.position.set(0, 1.68, 0);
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
      regGeo(new THREE.CylinderGeometry(0.32, 1.05, 8.2, 10, 1, true)),
      beamMat
    );
    this.portalBeam.position.y = 4.1;
    this.portalGroup.add(this.portalBeam);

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
        node.beaconCrystal.position.y = 1.48 + Math.sin(elapsedSec * 3.4 + i) * 0.16;
        node.beaconCrystal.rotation.y = elapsedSec * 2.1 + i;
        node.groundRing.rotation.z = elapsedSec * 0.85;
      }
    }

    // 2. Sync Regional 3D NPC
    if (engine.worldNpc) {
      this.npcGroup.visible = true;
      const dx = toWorldX(engine.player.x) - this.npcGroup.position.x;
      const dz = toWorldZ(engine.player.y) - this.npcGroup.position.z;
      this.npcBodyPivot.rotation.y = Math.atan2(dx, dz);
      this.npcBodyPivot.position.y = Math.sin(elapsedSec * 2.2) * 0.04;
      this.npcLanternOrb.position.y = 2.34 + Math.sin(elapsedSec * 3.8) * 0.08;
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
      ring.position.set(toWorldX(e.x), 0.08, toWorldZ(e.y));
      ring.rotation.z = -elapsedSec * 1.9;
      const pulse = 1 + Math.sin(elapsedSec * 6.5) * 0.1;
      ring.scale.setScalar(pulse);
    }
    for (let i = ringIdx; i < this.rareEliteRings.length; i++) {
      this.rareEliteRings[i].visible = false;
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
