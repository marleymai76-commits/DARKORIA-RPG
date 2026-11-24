import * as THREE from 'three';
import { DRAGON_EGG_MAP } from '../../data/dragons';
import { DragonId } from '../../types/game';
import { DarkoriaEngine } from '../engine';
import {
  computeBloomEmissiveIntensity,
  ProceduralTexturePack,
  toWorldX,
  toWorldZ,
} from './materials';

interface ClueNode3D {
  group: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
}

/**
 * Renders the 3D exploration elements for "A Lenda dos Cinco Dragões Perdidos":
 * - 3 Ancient Clue Runestone Obelisks (scattered across the region)
 * - Secret Dungeon Sanctum Altar & Elemental Portal (hidden until all 3 clues are found)
 * - Sculpted 3D Elemental Dragon Egg hovering on the Altar (appears ONLY after Guardian falls)
 * - Subtle Ground Arcane Compass Pointer around the hero guiding toward the active objective
 */
export class ExpeditionObjects3D {
  public readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly clueNodes: ClueNode3D[] = [];
  private readonly sanctumGroup = new THREE.Group();
  private readonly sanctumPortalRing: THREE.Mesh;
  private readonly sanctumPillarBeam: THREE.Mesh;
  private readonly sanctumSealDisc: THREE.Mesh;

  private readonly eggGroup = new THREE.Group();
  private readonly eggCoreMesh: THREE.Mesh;
  private readonly eggHaloRing: THREE.Mesh;
  private readonly eggBeam: THREE.Mesh;
  private readonly eggLight: THREE.PointLight;

  private readonly compassPivot = new THREE.Group();
  private readonly compassArrow: THREE.Mesh;

  constructor(eggId: DragonId, textures: ProceduralTexturePack) {
    const def = DRAGON_EGG_MAP[eggId];
    const primaryCol = new THREE.Color(def.primaryColor);
    const secondaryCol = new THREE.Color(def.secondaryColor);
    const glowCol = new THREE.Color(def.glowColor);
    const bloomPrimary = computeBloomEmissiveIntensity(primaryCol, 1.55, 1.8, 4.2);
    const bloomGlow = computeBloomEmissiveIntensity(glowCol, 1.7, 2.0, 4.6);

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
        color: 0x262135,
        roughness: 0.78,
        metalness: 0.2,
        bumpMap: textures.stoneBump,
        bumpScale: 0.04,
      })
    );

    const clueCrystalMat = regMat(
      new THREE.MeshStandardMaterial({
        color: secondaryCol,
        emissive: primaryCol,
        emissiveIntensity: bloomPrimary,
        roughness: 0.22,
        metalness: 0.35,
      })
    );

    const clueRingMat = regMat(
      new THREE.MeshBasicMaterial({
        map: textures.arcaneRuneCircleTexture,
        color: glowCol,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const pedestalGeo = regGeo(new THREE.CylinderGeometry(0.42, 0.56, 0.45, 6));
    const obeliskGeo = regGeo(new THREE.OctahedronGeometry(0.46, 0));
    const ringGeo = regGeo(new THREE.PlaneGeometry(2.8, 2.8));

    // 3 Ancient Clue Obelisks
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(pedestalGeo, stoneMat);
      base.position.y = 0.22;
      g.add(base);

      const crystal = new THREE.Mesh(obeliskGeo, clueCrystalMat);
      crystal.position.y = 1.25;
      crystal.scale.set(0.72, 1.48, 0.72);
      g.add(crystal);

      const ring = new THREE.Mesh(ringGeo, clueRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(ring);

      g.visible = false;
      this.group.add(g);
      this.clueNodes.push({ group: g, crystal, ring });
    }

    // Secret Dungeon Sanctum Altar (appears when 3/3 clues are found)
    const sanctumBaseGeo = regGeo(new THREE.CylinderGeometry(2.1, 2.55, 0.38, 8));
    const sanctumBase = new THREE.Mesh(sanctumBaseGeo, stoneMat);
    sanctumBase.position.y = 0.19;
    this.sanctumGroup.add(sanctumBase);

    const pillarGeo = regGeo(new THREE.CylinderGeometry(0.22, 0.3, 2.4, 6));
    for (let p = 0; p < 4; p++) {
      const a = (Math.PI * 2 * p) / 4 + Math.PI / 4;
      const pil = new THREE.Mesh(pillarGeo, stoneMat);
      pil.position.set(Math.cos(a) * 1.95, 1.2, Math.sin(a) * 1.95);
      this.sanctumGroup.add(pil);
    }

    const portalTorusGeo = regGeo(new THREE.TorusGeometry(1.65, 0.12, 10, 32));
    const portalMat = regMat(
      new THREE.MeshStandardMaterial({
        color: secondaryCol,
        emissive: primaryCol,
        emissiveIntensity: bloomGlow,
        roughness: 0.25,
        metalness: 0.6,
      })
    );
    this.sanctumPortalRing = new THREE.Mesh(portalTorusGeo, portalMat);
    this.sanctumPortalRing.rotation.x = Math.PI / 2;
    this.sanctumPortalRing.position.y = 0.55;
    this.sanctumGroup.add(this.sanctumPortalRing);

    const sealPlaneGeo = regGeo(new THREE.PlaneGeometry(5.2, 5.2));
    const sealMat = regMat(
      new THREE.MeshBasicMaterial({
        map: textures.runeSealTexture,
        color: primaryCol,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.sanctumSealDisc = new THREE.Mesh(sealPlaneGeo, sealMat);
    this.sanctumSealDisc.rotation.x = -Math.PI / 2;
    this.sanctumSealDisc.position.y = 0.06;
    this.sanctumGroup.add(this.sanctumSealDisc);

    const beamGeo = regGeo(new THREE.CylinderGeometry(0.45, 1.15, 7.2, 12, 1, true));
    const beamMat = regMat(
      new THREE.MeshBasicMaterial({
        color: glowCol,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.sanctumPillarBeam = new THREE.Mesh(beamGeo, beamMat);
    this.sanctumPillarBeam.position.y = 3.6;
    this.sanctumGroup.add(this.sanctumPillarBeam);

    this.sanctumGroup.visible = false;
    this.group.add(this.sanctumGroup);

    // Sculpted 3D Elemental Dragon Egg (Lathe profile with glowing shell & halo)
    const eggPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const y = (t - 0.5) * 1.38;
      // Classic ovoid dragon egg taper (fuller bottom, sculpted apex)
      const r = Math.sin(t * Math.PI) * (0.48 - t * 0.11);
      eggPts.push(new THREE.Vector2(Math.max(0.01, r), y));
    }
    const eggGeo = regGeo(new THREE.LatheGeometry(eggPts, 16));
    const eggMat = regMat(
      new THREE.MeshStandardMaterial({
        color: primaryCol,
        emissive: glowCol,
        emissiveIntensity: bloomGlow * 0.9,
        roughness: 0.28,
        metalness: 0.52,
        bumpMap: textures.stoneBump,
        bumpScale: 0.045,
      })
    );
    this.eggCoreMesh = new THREE.Mesh(eggGeo, eggMat);
    this.eggCoreMesh.position.y = 1.45;
    this.eggGroup.add(this.eggCoreMesh);

    const eggHaloGeo = regGeo(new THREE.TorusGeometry(0.76, 0.055, 8, 28));
    this.eggHaloRing = new THREE.Mesh(eggHaloGeo, portalMat);
    this.eggHaloRing.position.y = 1.45;
    this.eggGroup.add(this.eggHaloRing);

    const eggBeamGeo = regGeo(new THREE.CylinderGeometry(0.18, 0.72, 9.5, 10, 1, true));
    const eggBeamMat = regMat(
      new THREE.MeshBasicMaterial({
        color: secondaryCol,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.eggBeam = new THREE.Mesh(eggBeamGeo, eggBeamMat);
    this.eggBeam.position.y = 4.75;
    this.eggGroup.add(this.eggBeam);

    this.eggLight = new THREE.PointLight(primaryCol.getHex(), 4.8, 14, 1.5);
    this.eggLight.position.set(0, 1.8, 0);
    this.eggGroup.add(this.eggLight);

    this.eggGroup.visible = false;
    this.group.add(this.eggGroup);

    // Subtle Ground Arcane Compass Arrow orbiting near the Hero to guide exploration
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.42);
    arrowShape.lineTo(0.24, -0.18);
    arrowShape.lineTo(0, -0.04);
    arrowShape.lineTo(-0.24, -0.18);
    arrowShape.closePath();
    const arrowGeo = regGeo(new THREE.ShapeGeometry(arrowShape));
    arrowGeo.rotateX(-Math.PI / 2);
    const arrowMat = regMat(
      new THREE.MeshBasicMaterial({
        color: glowCol,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.compassArrow = new THREE.Mesh(arrowGeo, arrowMat);
    this.compassArrow.position.set(0, 0.14, 1.55);
    this.compassPivot.add(this.compassArrow);
    this.compassPivot.visible = false;
    this.group.add(this.compassPivot);
  }

  public sync(engine: DarkoriaEngine, elapsedSec: number): void {
    const px = toWorldX(engine.player.x);
    const pz = toWorldZ(engine.player.y);

    // 1. Sync 3 Ancient Clue Runestones
    let nearestTargetX: number | null = null;
    let nearestTargetZ: number | null = null;
    let nearestDistSq = Infinity;

    for (let i = 0; i < this.clueNodes.length; i++) {
      const node = this.clueNodes[i];
      const clue = engine.clues[i];
      if (!clue || clue.collected) {
        node.group.visible = false;
        continue;
      }
      node.group.visible = true;
      const wx = toWorldX(clue.x);
      const wz = toWorldZ(clue.y);
      node.group.position.set(wx, 0, wz);
      node.crystal.position.y = 1.25 + Math.sin(elapsedSec * 3.1 + i * 1.4) * 0.18;
      node.crystal.rotation.y = elapsedSec * 1.6 + i;
      node.ring.rotation.z = elapsedSec * 0.9;

      const dSq = (wx - px) * (wx - px) + (wz - pz) * (wz - pz);
      if (dSq < nearestDistSq) {
        nearestDistSq = dSq;
        nearestTargetX = wx;
        nearestTargetZ = wz;
      }
    }

    // 2. Sync Secret Dungeon Sanctum Altar
    const sanctum = engine.secretSanctum;
    if (sanctum && sanctum.unlocked) {
      this.sanctumGroup.visible = true;
      const sx = toWorldX(sanctum.x);
      const sz = toWorldZ(sanctum.y);
      this.sanctumGroup.position.set(sx, 0, sz);
      this.sanctumPortalRing.rotation.z = elapsedSec * 1.4;
      this.sanctumPortalRing.position.y = 0.52 + Math.sin(elapsedSec * 2.5) * 0.1;
      this.sanctumSealDisc.rotation.z = -elapsedSec * 0.65;
      this.sanctumPillarBeam.rotation.y = elapsedSec * 0.9;
      this.sanctumPillarBeam.visible = !sanctum.entered || !engine.dragonEggPickup?.collected;

      if (!engine.dragonEggPickup?.collected) {
        nearestTargetX = sx;
        nearestTargetZ = sz;
      }
    } else {
      this.sanctumGroup.visible = false;
    }

    // 3. Sync Sculpted 3D Elemental Dragon Egg
    const eggPickup = engine.dragonEggPickup;
    if (eggPickup && eggPickup.manifested && !eggPickup.collected) {
      this.eggGroup.visible = true;
      const ex = toWorldX(eggPickup.x);
      const ez = toWorldZ(eggPickup.y);
      this.eggGroup.position.set(ex, 0, ez);
      this.eggCoreMesh.position.y = 1.48 + Math.sin(elapsedSec * 3.6) * 0.22;
      this.eggCoreMesh.rotation.y = elapsedSec * 1.3;
      this.eggHaloRing.position.y = this.eggCoreMesh.position.y;
      this.eggHaloRing.rotation.x = Math.PI * 0.32 + Math.sin(elapsedSec * 2.1) * 0.35;
      this.eggHaloRing.rotation.y = elapsedSec * 2.4;
      this.eggBeam.rotation.y = -elapsedSec * 1.5;
      this.eggLight.intensity = 4.2 + Math.sin(elapsedSec * 6.5) * 1.1;
      nearestTargetX = ex;
      nearestTargetZ = ez;
    } else {
      this.eggGroup.visible = false;
    }

    // 4. Sync Compass Arrow around Hero pointing toward nearest Clue / Sanctum / Egg
    if (nearestTargetX !== null && nearestTargetZ !== null) {
      const dx = nearestTargetX - px;
      const dz = nearestTargetZ - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.4) {
        this.compassPivot.visible = true;
        this.compassPivot.position.set(px, 0, pz);
        this.compassPivot.rotation.y = Math.atan2(dx, dz);
        const pulse = 1 + Math.sin(elapsedSec * 6) * 0.14;
        this.compassArrow.scale.setScalar(pulse);
      } else {
        this.compassPivot.visible = false;
      }
    } else {
      this.compassPivot.visible = false;
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
