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
  runeRing: THREE.Mesh;
  ring: THREE.Mesh;
}

/**
 * Generates procedural scaled dragon egg albedo + bump + roughness maps
 * tailored to each legendary dragon's elemental palette.
 */
function createElementalEggTextures(
  primaryHex: string,
  secondaryHex: string,
  glowHex: string
): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = size;
  bCan.height = size;
  const bCtx = bCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;

  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, secondaryHex);
  grad.addColorStop(0.55, primaryHex);
  grad.addColorStop(1, '#120f1c');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#686868';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#585858';
  rCtx.fillRect(0, 0, size, size);

  // Overlapping diamond-teardrop dragon shell scales
  const rows = 14;
  const cols = 12;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let row = -1; row <= rows; row++) {
    for (let col = -1; col <= cols; col++) {
      const cx = (col + (row % 2 === 0 ? 0.5 : 0)) * cellW;
      const cy = row * cellH;

      // Scale shade + ridge
      cCtx.beginPath();
      cCtx.moveTo(cx, cy - cellH * 0.55);
      cCtx.quadraticCurveTo(cx + cellW * 0.56, cy, cx, cy + cellH * 0.65);
      cCtx.quadraticCurveTo(cx - cellW * 0.56, cy, cx, cy - cellH * 0.55);
      cCtx.closePath();
      cCtx.fillStyle = (row + col) % 3 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(10,8,18,0.28)';
      cCtx.fill();
      cCtx.strokeStyle = glowHex;
      cCtx.globalAlpha = 0.28;
      cCtx.lineWidth = 1.4;
      cCtx.stroke();
      cCtx.globalAlpha = 1.0;

      // Bump height per scale dome
      const bGrad = bCtx.createRadialGradient(cx, cy, 1, cx, cy, cellW * 0.52);
      bGrad.addColorStop(0, '#dcdcdc');
      bGrad.addColorStop(0.72, '#8e8e8e');
      bGrad.addColorStop(1, '#343434');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.arc(cx, cy, cellW * 0.5, 0, Math.PI * 2);
      bCtx.fill();

      // Glossy apex / rougher seam
      rCtx.strokeStyle = '#a8a8a8';
      rCtx.lineWidth = 2;
      rCtx.beginPath();
      rCtx.arc(cx, cy, cellW * 0.45, 0, Math.PI * 2);
      rCtx.stroke();
    }
  }

  const colorMap = new THREE.CanvasTexture(cCan);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(rCan);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    colorMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Renders the 3D exploration elements for "A Lenda dos Cinco Dragões Perdidos":
 * - 3 Ancient Carved Clue Runestone Obelisks (scattered across the region)
 * - Secret Dungeon Sanctum Altar with Fluted Stone Columns, Gothic Arch & Elemental Portal
 * - Sculpted High-Detail Scaled Dragon Egg cradled over forged dragon-claw stone prongs
 * - Subtle Ground Arcane Compass Pointer around the hero guiding toward the active objective
 */
export class ExpeditionObjects3D {
  public readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly eggTextures: { dispose: () => void };

  private readonly clueNodes: ClueNode3D[] = [];
  private readonly sanctumGroup = new THREE.Group();
  private readonly sanctumPortalRing: THREE.Mesh;
  private readonly sanctumPillarBeam: THREE.Mesh;
  private readonly sanctumSealDisc: THREE.Mesh;

  private readonly eggGroup = new THREE.Group();
  private readonly eggCoreMesh: THREE.Mesh;
  private readonly eggHaloRing: THREE.Mesh;
  private readonly eggBeam: THREE.Mesh;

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
        color: 0x2c263d,
        map: textures.stoneColor,
        roughness: 0.76,
        metalness: 0.18,
        bumpMap: textures.stoneBump,
        bumpScale: 0.06,
      })
    );

    const obsidianBronzeMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x3a2c22,
        roughness: 0.34,
        metalness: 0.82,
        bumpMap: textures.metalBrushedBump,
        bumpScale: 0.04,
      })
    );

    const clueCrystalMat = regMat(
      new THREE.MeshStandardMaterial({
        color: secondaryCol,
        emissive: primaryCol,
        emissiveIntensity: bloomPrimary,
        roughness: 0.2,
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

    // 1. Sculpted Clue Runestone Obelisks (stepped plinth + carved stele + orbiting rune ring)
    const pedestalGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.74, 0),
          new THREE.Vector2(0.66, 0.16),
          new THREE.Vector2(0.52, 0.34),
          new THREE.Vector2(0.42, 0.44),
          new THREE.Vector2(0, 0.44),
        ],
        14
      )
    );
    const steleShape = new THREE.Shape();
    steleShape.moveTo(-0.24, 0);
    steleShape.lineTo(0.24, 0);
    steleShape.lineTo(0.16, 0.92);
    steleShape.lineTo(0, 1.24);
    steleShape.lineTo(-0.16, 0.92);
    steleShape.closePath();
    const steleGeo = regGeo(
      new THREE.ExtrudeGeometry(steleShape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.025,
        bevelSegments: 2,
      })
    );
    steleGeo.center();

    const obeliskCrystalGeo = regGeo(new THREE.OctahedronGeometry(0.32, 1));
    const obeliskRuneRingGeo = regGeo(new THREE.TorusGeometry(0.54, 0.032, 7, 22));
    const ringGeo = regGeo(new THREE.PlaneGeometry(2.9, 2.9));

    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(pedestalGeo, stoneMat);
      base.receiveShadow = true;
      g.add(base);

      const stele = new THREE.Mesh(steleGeo, stoneMat);
      stele.position.y = 0.88;
      stele.castShadow = true;
      g.add(stele);

      const crystal = new THREE.Mesh(obeliskCrystalGeo, clueCrystalMat);
      crystal.position.y = 1.72;
      crystal.scale.set(0.75, 1.38, 0.75);
      g.add(crystal);

      const runeRing = new THREE.Mesh(obeliskRuneRingGeo, clueCrystalMat);
      runeRing.position.y = 1.72;
      runeRing.rotation.x = Math.PI * 0.36;
      g.add(runeRing);

      const ring = new THREE.Mesh(ringGeo, clueRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(ring);

      g.visible = false;
      this.group.add(g);
      this.clueNodes.push({ group: g, crystal, runeRing, ring });
    }

    // 2. Secret Dungeon Sanctum Altar (Stepped Dais + Fluted Columns + Gothic Archway)
    const sanctumBaseGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(2.72, 0),
          new THREE.Vector2(2.58, 0.16),
          new THREE.Vector2(2.34, 0.24),
          new THREE.Vector2(2.22, 0.42),
          new THREE.Vector2(0, 0.42),
        ],
        24
      )
    );
    const sanctumBase = new THREE.Mesh(sanctumBaseGeo, stoneMat);
    sanctumBase.receiveShadow = true;
    this.sanctumGroup.add(sanctumBase);

    const flutedPillarGeo = regGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.4, 0),
          new THREE.Vector2(0.36, 0.2),
          new THREE.Vector2(0.28, 0.32),
          new THREE.Vector2(0.23, 2.2),
          new THREE.Vector2(0.34, 2.42),
          new THREE.Vector2(0.4, 2.62),
          new THREE.Vector2(0, 2.62),
        ],
        12
      )
    );
    const pillarOrbGeo = regGeo(new THREE.OctahedronGeometry(0.18, 1));
    for (let p = 0; p < 4; p++) {
      const a = (Math.PI * 2 * p) / 4 + Math.PI / 4;
      const px = Math.cos(a) * 2.02;
      const pz = Math.sin(a) * 2.02;
      const pil = new THREE.Mesh(flutedPillarGeo, stoneMat);
      pil.position.set(px, 0.34, pz);
      pil.castShadow = true;
      this.sanctumGroup.add(pil);

      const capGem = new THREE.Mesh(pillarOrbGeo, clueCrystalMat);
      capGem.position.set(px, 3.16, pz);
      this.sanctumGroup.add(capGem);
    }

    const sanctumArchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.42, 2.85, -1.42),
      new THREE.Vector3(-0.95, 3.65, -0.95),
      new THREE.Vector3(0, 4.05, 0),
      new THREE.Vector3(0.95, 3.65, 0.95),
      new THREE.Vector3(1.42, 2.85, 1.42),
    ]);
    const sanctumArch = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(sanctumArchCurve, 18, 0.16, 8, false)),
      stoneMat
    );
    this.sanctumGroup.add(sanctumArch);

    const portalTorusGeo = regGeo(new THREE.TorusGeometry(1.65, 0.12, 10, 32));
    const portalMat = regMat(
      new THREE.MeshStandardMaterial({
        color: secondaryCol,
        emissive: primaryCol,
        emissiveIntensity: bloomGlow,
        roughness: 0.22,
        metalness: 0.65,
      })
    );
    this.sanctumPortalRing = new THREE.Mesh(portalTorusGeo, portalMat);
    this.sanctumPortalRing.rotation.x = Math.PI / 2;
    this.sanctumPortalRing.position.y = 0.56;
    this.sanctumGroup.add(this.sanctumPortalRing);

    const sealPlaneGeo = regGeo(new THREE.PlaneGeometry(5.4, 5.4));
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

    const beamGeo = regGeo(new THREE.CylinderGeometry(0.45, 1.15, 7.2, 14, 1, true));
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

    // 3. Sculpted 3D Elemental Dragon Egg with Scale Texture + Obsidian Claw Cradle
    const eggTex = createElementalEggTextures(
      def.primaryColor,
      def.secondaryColor,
      def.glowColor
    );
    this.eggTextures = eggTex;

    const nestCradle = new THREE.Mesh(pedestalGeo, stoneMat);
    nestCradle.scale.set(1.25, 0.9, 1.25);
    this.eggGroup.add(nestCradle);

    const clawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.58, 0.32, 0),
      new THREE.Vector3(0.68, 0.95, 0),
      new THREE.Vector3(0.52, 1.48, 0),
      new THREE.Vector3(0.36, 1.62, 0),
    ]);
    const clawGeo = regGeo(new THREE.TubeGeometry(clawCurve, 12, 0.055, 7, false));
    for (let c = 0; c < 4; c++) {
      const claw = new THREE.Mesh(clawGeo, obsidianBronzeMat);
      claw.rotation.y = (c * Math.PI * 2) / 4 + Math.PI / 4;
      claw.castShadow = true;
      this.eggGroup.add(claw);
    }

    const eggPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const y = (t - 0.5) * 1.42;
      const r = Math.sin(t * Math.PI) * (0.5 - t * 0.12);
      eggPts.push(new THREE.Vector2(Math.max(0.01, r), y));
    }
    const eggGeo = regGeo(new THREE.LatheGeometry(eggPts, 28));
    const eggMat = regMat(
      new THREE.MeshStandardMaterial({
        map: eggTex.colorMap,
        bumpMap: eggTex.bumpMap,
        bumpScale: 0.055,
        roughnessMap: eggTex.roughnessMap,
        roughness: 0.34,
        metalness: 0.42,
        emissive: glowCol,
        emissiveIntensity: bloomGlow * 0.55,
      })
    );
    this.eggCoreMesh = new THREE.Mesh(eggGeo, eggMat);
    this.eggCoreMesh.position.y = 1.48;
    this.eggCoreMesh.castShadow = true;
    this.eggGroup.add(this.eggCoreMesh);

    const eggHaloGeo = regGeo(new THREE.TorusGeometry(0.82, 0.055, 8, 32));
    this.eggHaloRing = new THREE.Mesh(eggHaloGeo, portalMat);
    this.eggHaloRing.position.y = 1.48;
    this.eggGroup.add(this.eggHaloRing);

    const eggBeamGeo = regGeo(new THREE.CylinderGeometry(0.18, 0.72, 9.5, 12, 1, true));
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

    this.eggGroup.visible = false;
    this.group.add(this.eggGroup);

    // 4. Subtle Ground Arcane Compass Arrow orbiting near the Hero to guide exploration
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
      node.crystal.position.y = 1.72 + Math.sin(elapsedSec * 3.1 + i * 1.4) * 0.14;
      node.crystal.rotation.y = elapsedSec * 1.6 + i;
      node.runeRing.position.y = node.crystal.position.y;
      node.runeRing.rotation.z = elapsedSec * 1.3;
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
      this.sanctumPortalRing.position.y = 0.56 + Math.sin(elapsedSec * 2.5) * 0.1;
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
      this.eggGroup.position.set(
        Number.isFinite(ex) ? ex : 0,
        0,
        Number.isFinite(ez) ? ez : 0
      );
      this.eggCoreMesh.position.y = 1.52 + Math.sin(elapsedSec * 3.6) * 0.18;
      this.eggCoreMesh.rotation.y = elapsedSec * 1.3;
      this.eggHaloRing.position.y = this.eggCoreMesh.position.y;
      this.eggHaloRing.rotation.x = Math.PI * 0.32 + Math.sin(elapsedSec * 2.1) * 0.35;
      this.eggHaloRing.rotation.y = elapsedSec * 2.4;
      this.eggBeam.rotation.y = -elapsedSec * 1.5;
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
      if (Number.isFinite(dist) && dist > 2.4) {
        this.compassPivot.visible = true;
        this.compassPivot.position.set(
          Number.isFinite(px) ? px : 0,
          0,
          Number.isFinite(pz) ? pz : 0
        );
        this.compassPivot.rotation.y = Math.atan2(dx, dz);
        const pulse = 1 + Math.sin(elapsedSec * 6) * 0.14;
        this.compassArrow.scale.setScalar(Number.isFinite(pulse) ? Math.max(0.2, pulse) : 1);
      } else {
        this.compassPivot.visible = false;
      }
    } else {
      this.compassPivot.visible = false;
    }
  }

  public dispose(): void {
    this.eggTextures.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
