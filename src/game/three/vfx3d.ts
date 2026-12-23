import * as THREE from 'three';
import {
  DarkoriaEngine,
  PickupEntity,
  ProjectileEntity,
  RingEffect,
  SlashEffect,
  TelegraphZone,
} from '../engine';
import { safeFinite } from './graphicsIntegrity';
import {
  computeBloomEmissiveIntensity,
  ProceduralTexturePack,
  setHdrBloomColor,
  toWorldSize,
  toWorldX,
  toWorldZ,
} from './materials';

interface Particle3D {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: THREE.Color;
  life: number;
  maxLife: number;
  gravity: number;
  swirl: number;
}

interface SmokeParticle3D {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  startSize: number;
  endSize: number;
  spin: number;
  angle: number;
  color: THREE.Color;
  life: number;
  maxLife: number;
}

interface ProjectilePoolSlot {
  inUse: boolean;
  projId: number;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  trailMesh: THREE.Mesh;
  trailMat: THREE.MeshBasicMaterial;
  ribbonGroup: THREE.Group;
  ribbonMat: THREE.MeshBasicMaterial;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  lastStyle: ProjectileEntity['style'] | null;
  trailEmitAccum: number;
}

interface SlashPoolItem {
  group: THREE.Group;
  outerMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
}

interface DynamicMeshPoolItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface LocalShockwaveItem {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startRadius: number;
  endRadius: number;
}

interface PillarPoolItem {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseRadius: number;
}

interface ScorchPoolItem {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface ImpactFlashItem {
  active: boolean;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface RunicCircleItem {
  active: boolean;
  group: THREE.Group;
  haloMesh: THREE.Mesh;
  innerMesh: THREE.Mesh;
  outerMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  outerMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  targetRadius: number;
}

interface ArcaneLightningItem {
  active: boolean;
  delay: number;
  group: THREE.Group;
  outerMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  targetLength: number;
  flickerPhase: number;
}

interface WhirlwindItem {
  active: boolean;
  followPlayer: boolean;
  group: THREE.Group;
  ribbons: THREE.Mesh[];
  mats: THREE.MeshBasicMaterial[];
  life: number;
  maxLife: number;
  radius: number;
  sparkAccum: number;
}

interface ArcaneMeteorItem {
  active: boolean;
  delay: number;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  tailMesh: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  tailMat: THREE.MeshBasicMaterial;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetX: number;
  targetZ: number;
  colorHex: string;
  secondaryHex: string;
}

interface EnemyTrackInfo {
  x: number;
  y: number;
  hp: number;
  color: string;
  isBoss: boolean;
}

function createCurvedSlashRibbonGeo(
  innerR: number,
  outerR: number,
  startAngle: number,
  arcAngle: number,
  segments: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = startAngle + u * arcAngle;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // Taper width near tail (u=0) and sharp tip (u=1) for commercial ARPG crescent look
    const taper = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const rIn = outerR - (outerR - innerR) * (0.24 + taper * 0.76);
    const yLift = Math.sin(u * Math.PI) * 0.16;

    positions.push(cos * rIn, yLift * 0.35, sin * rIn);
    uvs.push(u, 0);

    positions.push(cos * outerR, yLift, sin * outerR);
    uvs.push(u, 1);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createBranchingLightningGeo(
  seedVariant: number,
  ribbonHalfWidth: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushRibbonSegment = (
    pts: Array<[number, number, number]>,
    halfWStart: number,
    halfWEnd: number
  ) => {
    const startVert = positions.length / 3;
    const count = pts.length;
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const [px, py, pz] = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(count - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dz = next[2] - prev[2];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const hw = THREE.MathUtils.lerp(halfWStart, halfWEnd, t);
      positions.push(px + nx * hw, py, pz + nz * hw);
      uvs.push(t, 0);
      positions.push(px - nx * hw, py, pz - nz * hw);
      uvs.push(t, 1);
      if (i < count - 1) {
        const b = startVert + i * 2;
        indices.push(b, b + 1, b + 2);
        indices.push(b + 1, b + 3, b + 2);
      }
    }
  };

  // Deterministic jagged primary bolt along +X (0.18 -> 1.0) so center character stays unobstructed
  const mainPts: Array<[number, number, number]> = [];
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = 0.16 + t * 0.84;
    const envelope = Math.sin(t * Math.PI);
    const jitterZ =
      (Math.sin(t * 19.3 + seedVariant * 2.17) * 0.095 +
        Math.cos(t * 31.7 + seedVariant * 1.43) * 0.045) *
      envelope;
    const liftY = 0.04 + Math.abs(Math.sin(t * 11.4 + seedVariant)) * 0.16 * envelope;
    mainPts.push([x, liftY, jitterZ]);
  }
  pushRibbonSegment(mainPts, ribbonHalfWidth, ribbonHalfWidth * 0.28);

  // Two clean forked sub-branches radiating outward at ~32-46 deg
  const branchConfigs = [
    { attachIdx: 3, side: 1, len: 0.38, angle: 0.56 },
    { attachIdx: 6, side: -1, len: 0.34, angle: -0.62 },
    { attachIdx: 4, side: -1, len: 0.24, angle: -0.44 },
  ];
  for (let b = 0; b < branchConfigs.length; b++) {
    const cfg = branchConfigs[b];
    if (b === 2 && seedVariant % 2 === 0) continue;
    const origin = mainPts[cfg.attachIdx];
    const bPts: Array<[number, number, number]> = [];
    const bSegs = 5;
    for (let j = 0; j <= bSegs; j++) {
      const bt = j / bSegs;
      const dist = bt * cfg.len;
      const ang = cfg.angle + Math.sin(bt * 9.5 + seedVariant + b) * 0.16;
      const bx = origin[0] + Math.cos(ang) * dist;
      const bz = origin[2] + Math.sin(ang) * dist;
      const by = Math.max(0.02, origin[1] * (1 - bt * 0.55));
      bPts.push([bx, by, bz]);
    }
    pushRibbonSegment(bPts, ribbonHalfWidth * 0.72, ribbonHalfWidth * 0.15);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class VfxManager3D {
  public readonly group = new THREE.Group();

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];
  private readonly disposableTextures: THREE.Texture[] = [];

  // Pre-allocated Zero-GC Projectile Pool (shared geometries + recycled materials)
  private readonly projectilePool: ProjectilePoolSlot[] = [];
  private readonly projActiveMap = new Map<number, ProjectilePoolSlot>();
  private readonly arrowGeo: THREE.BufferGeometry;
  private readonly orbGeo: THREE.OctahedronGeometry;
  private readonly daggerGeo: THREE.ExtrudeGeometry;
  private readonly trailConeGeo: THREE.ConeGeometry;
  private readonly arrowRibbonGeo: THREE.PlaneGeometry;

  // Pickups (reuses shared geometries & cached PBR materials)
  private readonly pickupMap = new Map<number, THREE.Mesh>();
  private readonly xpCrystalGeo: THREE.OctahedronGeometry;
  private readonly coinGeo: THREE.CylinderGeometry;
  private readonly healGeo: THREE.SphereGeometry;
  private readonly pickupMats: Record<PickupEntity['kind'], THREE.MeshStandardMaterial>;

  // Pooled Combat VFX: Slashes, Rings, Local Shockwaves, Pillars, Scorch, Flashes, Telegraphs
  private readonly slashPool: SlashPoolItem[] = [];
  private readonly ringPool: DynamicMeshPoolItem[] = [];
  private readonly localRingPool: LocalShockwaveItem[] = [];
  private readonly pillarPool: PillarPoolItem[] = [];
  private readonly scorchPool: ScorchPoolItem[] = [];
  private readonly flashPool: ImpactFlashItem[] = [];
  private readonly runicCirclePool: RunicCircleItem[] = [];
  private readonly lightningPool: ArcaneLightningItem[] = [];
  private readonly whirlwindPool: WhirlwindItem[] = [];
  private readonly meteorPool: ArcaneMeteorItem[] = [];
  private readonly telegraphPool: Array<{
    group: THREE.Group;
    circleContrast: THREE.Mesh;
    circleBase: THREE.Mesh;
    circleOuter: THREE.Mesh;
    circleInner: THREE.Mesh;
    coneContrast: THREE.Mesh;
    coneBase: THREE.Mesh;
    coneOuter: THREE.Mesh;
    coneInner: THREE.Mesh;
    coneEdgeL: THREE.Mesh;
    coneEdgeR: THREE.Mesh;
    contrastMat: THREE.MeshBasicMaterial;
    baseMat: THREE.MeshBasicMaterial;
    outerMat: THREE.MeshBasicMaterial;
    innerMat: THREE.MeshBasicMaterial;
    sparkAccum: number;
  }> = [];

  // Zero-GC InstancedMesh 3D Energy/Spark Particle Pool
  private readonly maxParticles: number;
  private readonly particles: Particle3D[] = [];
  private particleCursor = 0;
  private readonly particleMesh: THREE.InstancedMesh;

  // Zero-GC InstancedMesh Rising Arcane Smoke / Soul Wisp Pool (camera-facing billboards)
  private readonly maxSmoke: number;
  private readonly smokeParticles: SmokeParticle3D[] = [];
  private smokeCursor = 0;
  private readonly smokeMesh: THREE.InstancedMesh;

  // Pre-allocated reusable math helpers & containers (zero per-frame GC)
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly _colorFade = new THREE.Color();
  private readonly _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly _activeProjIds = new Set<number>();
  private readonly _activePickupIds = new Set<number>();
  private prevEnemies = new Map<number, EnemyTrackInfo>();
  private currEnemies = new Map<number, EnemyTrackInfo>();

  // Dedicated 1.2s Cinematic Golden Level-Up Pillar (CylinderGeometry with additive glow, animates on realDt even while Level-Up modal pauses combat)
  private readonly levelUpPillarGroup = new THREE.Group();
  private readonly levelUpOuterBeam: THREE.Mesh;
  private readonly levelUpInnerBeam: THREE.Mesh;
  private readonly levelUpHaloRing: THREE.Mesh;
  private readonly levelUpOuterMat: THREE.MeshBasicMaterial;
  private readonly levelUpInnerMat: THREE.MeshBasicMaterial;
  private readonly levelUpHaloMat: THREE.MeshBasicMaterial;
  private levelUpPillarLife = 0;
  private readonly levelUpPillarDuration = 1.2;

  // Boss Telegraph completion tracker for heavy-attack ground shockwaves (zero-GC ping-pong Maps)
  private prevTelegraphs = new Map<number, { x: number; y: number; radius: number }>();
  private currTelegraphs = new Map<number, { x: number; y: number; radius: number }>();

  // State change trackers (zero engine changes needed)
  private prevPlayerHp = -1;
  private prevPlayerLevel = 1;
  private prevSpecialCasts = 0;
  private readonly seenSlashes = new WeakSet<SlashEffect>();
  private readonly seenRings = new WeakSet<RingEffect>();

  // Combat dynamic flash light signal exposed to DarkoriaScene3D
  public pendingFlashColor: number | null = null;
  public pendingFlashX = 0;
  public pendingFlashZ = 0;
  public pendingFlashEnergy = 0;

  constructor(
    textures: ProceduralTexturePack,
    quality: 'high' | 'balanced' | 'mobile_eco'
  ) {
    this.maxParticles = quality === 'mobile_eco' ? 160 : quality === 'balanced' ? 260 : 380;
    this.maxSmoke = quality === 'mobile_eco' ? 56 : quality === 'balanced' ? 96 : 140;

    // 1. Shared Projectile Geometries (Arrowhead, Arcane Orb, Dagger, Motion Cone, Crossed Glowing Tail Ribbon)
    this.arrowGeo = this.trackGeo(new THREE.ConeGeometry(0.115, 0.88, 6));
    this.arrowGeo.rotateX(Math.PI / 2);
    this.orbGeo = this.trackGeo(new THREE.OctahedronGeometry(0.24, 1));
    const daggerShape = new THREE.Shape();
    daggerShape.moveTo(0, 0.34);
    daggerShape.quadraticCurveTo(0.075, 0.08, 0.045, -0.18);
    daggerShape.lineTo(0.08, -0.22);
    daggerShape.lineTo(0.025, -0.34);
    daggerShape.lineTo(-0.025, -0.34);
    daggerShape.lineTo(-0.08, -0.22);
    daggerShape.lineTo(-0.045, -0.18);
    daggerShape.quadraticCurveTo(-0.075, 0.08, 0, 0.34);
    this.daggerGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(daggerShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      })
    );
    this.daggerGeo.center();
    this.daggerGeo.rotateX(Math.PI / 2);
    this.trailConeGeo = this.trackGeo(new THREE.ConeGeometry(0.17, 1.35, 6, 1, true));
    this.trailConeGeo.rotateX(-Math.PI / 2);
    this.trailConeGeo.translate(0, 0, -0.78);

    // Tapered elongated ribbon plane behind Lunara's arcane arrows (u=1 bright tip at arrowhead, u=0 fades back along -Z)
    this.arrowRibbonGeo = this.trackGeo(new THREE.PlaneGeometry(2.35, 0.42));
    this.arrowRibbonGeo.rotateY(-Math.PI / 2);
    this.arrowRibbonGeo.translate(0, 0, -1.25);

    const projPoolSize = quality === 'mobile_eco' ? 48 : 76;
    for (let i = 0; i < projPoolSize; i++) {
      const g = new THREE.Group();
      g.visible = false;

      const coreMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x38bdf8,
          emissiveIntensity: 1.1,
          roughness: 0.25,
          metalness: 0.6,
        })
      );
      const coreMesh = new THREE.Mesh(this.orbGeo, coreMat);
      g.add(coreMesh);

      const trailMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x9333ea,
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const trailMesh = new THREE.Mesh(this.trailConeGeo, trailMat);
      g.add(trailMesh);

      // Crossed additive glowing tail ribbons (gives Lunara's arrows unmistakable radiant comet wake)
      const ribbonGroup = new THREE.Group();
      const ribbonMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.slashGradientTexture,
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const ribA = new THREE.Mesh(this.arrowRibbonGeo, ribbonMat);
      const ribB = new THREE.Mesh(this.arrowRibbonGeo, ribbonMat);
      ribB.rotation.z = Math.PI / 2;
      ribbonGroup.add(ribA, ribB);
      ribbonGroup.visible = false;
      g.add(ribbonGroup);

      const spriteMat = this.trackMat(
        new THREE.SpriteMaterial({
          map: textures.glowSpriteTexture,
          color: 0xffffff,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const sprite = new THREE.Sprite(spriteMat);
      g.add(sprite);

      this.group.add(g);
      this.projectilePool.push({
        inUse: false,
        projId: -1,
        group: g,
        coreMesh,
        coreMat,
        trailMesh,
        trailMat,
        ribbonGroup,
        ribbonMat,
        sprite,
        spriteMat,
        lastStyle: null,
        trailEmitAccum: 0,
      });
    }

    // 2. Pickup Geometries & Cached Luminous PBR Materials
    this.xpCrystalGeo = this.trackGeo(new THREE.OctahedronGeometry(0.27, 0));
    this.coinGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12));
    this.coinGeo.rotateX(Math.PI / 2);
    this.healGeo = this.trackGeo(new THREE.SphereGeometry(0.24, 10, 8));

    const mkPickupMat = (color: number, emissive: number, metalness = 0.35, roughness = 0.2) => {
      const emCol = new THREE.Color(emissive).lerp(new THREE.Color(0xffffff), 0.14);
      return this.trackMat(
        new THREE.MeshStandardMaterial({
          color,
          emissive: emCol,
          emissiveIntensity: computeBloomEmissiveIntensity(emCol, 1.24, 1.55, 3.2),
          metalness,
          roughness,
        })
      );
    };

    this.pickupMats = {
      xp_common: mkPickupMat(0x38bdf8, 0x0284c7),
      xp_rare: mkPickupMat(0xc084fc, 0x9333ea),
      xp_epic: mkPickupMat(0xf472b6, 0xdb2777),
      coin: mkPickupMat(0xfbbf24, 0xd97706, 0.9, 0.18),
      heal: mkPickupMat(0x4ade80, 0x16a34a),
    };

    // 3. Pre-allocate Dual-Layer Tapered 3D Curved Sword Slash Trails (12 simultaneous)
    const outerSlashGeo = this.trackGeo(createCurvedSlashRibbonGeo(0.42, 1.08, -1.25, 2.5, 24));
    const coreSlashGeo = this.trackGeo(createCurvedSlashRibbonGeo(0.78, 1.05, -1.1, 2.2, 20));
    for (let i = 0; i < 12; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const outerMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.slashGradientTexture,
          color: 0xf59e0b,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const coreMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.slashGradientTexture,
          color: 0xfffbeb,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const outerMesh = new THREE.Mesh(outerSlashGeo, outerMat);
      const coreMesh = new THREE.Mesh(coreSlashGeo, coreMat);
      coreMesh.position.y = 0.035;
      grp.add(outerMesh, coreMesh);
      this.group.add(grp);
      this.slashPool.push({ group: grp, outerMesh, coreMesh, outerMat, coreMat });
    }

    // 4. Pre-allocate Engine-Synced & Local Ground Shockwave Ring Pools
    const ringGeo = this.trackGeo(new THREE.RingGeometry(0.75, 1.0, 36));
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.ringPool.push({ mesh, mat });
    }

    for (let i = 0; i < 16; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xa855f7,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.localRingPool.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.4,
        startRadius: 0.4,
        endRadius: 3.5,
      });
    }

    // 5. Pre-allocate 3D Vertical Spell & Special Energy Pillars (8 simultaneous)
    const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.62, 1.0, 5.4, 16, 1, true));
    pillarGeo.translate(0, 2.7, 0);
    for (let i = 0; i < 8; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xa855f7,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(pillarGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pillarPool.push({ active: false, mesh, mat, life: 0, maxLife: 0.45, baseRadius: 1 });
    }

    // 5b. Dedicated 1.2s Cinematic Golden Level-Up Vertical Light Pillar (dual concentric CylinderGeometry + rising ground halo)
    const lvlOuterGeo = this.trackGeo(new THREE.CylinderGeometry(1.05, 1.55, 11.5, 24, 1, true));
    lvlOuterGeo.translate(0, 5.75, 0);
    const lvlInnerGeo = this.trackGeo(new THREE.CylinderGeometry(0.45, 0.78, 12.2, 20, 1, true));
    lvlInnerGeo.translate(0, 6.1, 0);
    const lvlHaloGeo = this.trackGeo(new THREE.RingGeometry(0.82, 1.0, 40));
    lvlHaloGeo.rotateX(-Math.PI / 2);

    this.levelUpOuterMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: setHdrBloomColor(new THREE.Color(), '#F59E0B', 1.48, 0.18),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.levelUpInnerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: setHdrBloomColor(new THREE.Color(), '#FEF08A', 1.72, 0.28),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.levelUpHaloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: setHdrBloomColor(new THREE.Color(), '#FDE047', 1.6, 0.22),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );

    this.levelUpOuterBeam = new THREE.Mesh(lvlOuterGeo, this.levelUpOuterMat);
    this.levelUpInnerBeam = new THREE.Mesh(lvlInnerGeo, this.levelUpInnerMat);
    this.levelUpHaloRing = new THREE.Mesh(lvlHaloGeo, this.levelUpHaloMat);
    this.levelUpHaloRing.position.y = 0.14;
    this.levelUpPillarGroup.add(
      this.levelUpOuterBeam,
      this.levelUpInnerBeam,
      this.levelUpHaloRing
    );
    this.levelUpPillarGroup.visible = false;
    this.group.add(this.levelUpPillarGroup);

    // 6. Pre-allocate Ground Scorch / Impact Crack Decals (12 simultaneous)
    const scorchGeo = this.trackGeo(new THREE.PlaneGeometry(2.4, 2.4));
    scorchGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.scorchDecalTexture,
          color: 0xf59e0b,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      const mesh = new THREE.Mesh(scorchGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.scorchPool.push({ active: false, mesh, mat, life: 0, maxLife: 1.4 });
    }

    // 7. Pre-allocate Hit Impact Starburst Flashes (16 simultaneous)
    for (let i = 0; i < 16; i++) {
      const mat = this.trackMat(
        new THREE.SpriteMaterial({
          map: textures.glowSpriteTexture,
          color: 0xfffbeb,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.flashPool.push({ active: false, sprite, mat, life: 0, maxLife: 0.14, maxScale: 1.6 });
    }

    // 8. Pre-allocate Layered Glowing Runic Ground Circles (4 simultaneous — outer rune ring + soft radial halo + inner runes)
    const outerRuneCanvas = document.createElement('canvas');
    outerRuneCanvas.width = 512;
    outerRuneCanvas.height = 512;
    const orCtx = outerRuneCanvas.getContext('2d');
    if (orCtx) {
      orCtx.clearRect(0, 0, 512, 512);
      orCtx.translate(256, 256);

      // Transparent inner window (r < 146) keeps center character crisp & unobstructed
      const bandGrad = orCtx.createRadialGradient(0, 0, 146, 0, 0, 252);
      bandGrad.addColorStop(0, 'rgba(255,255,255,0)');
      bandGrad.addColorStop(0.32, 'rgba(255,255,255,0.2)');
      bandGrad.addColorStop(0.68, 'rgba(255,255,255,0.26)');
      bandGrad.addColorStop(1, 'rgba(255,255,255,0)');
      orCtx.fillStyle = bandGrad;
      orCtx.beginPath();
      orCtx.arc(0, 0, 252, 0, Math.PI * 2);
      orCtx.fill();

      orCtx.strokeStyle = 'rgba(255,255,255,0.92)';
      orCtx.lineWidth = 3.2;
      orCtx.beginPath();
      orCtx.arc(0, 0, 232, 0, Math.PI * 2);
      orCtx.stroke();

      orCtx.strokeStyle = 'rgba(255,255,255,0.68)';
      orCtx.lineWidth = 2;
      orCtx.beginPath();
      orCtx.arc(0, 0, 186, 0, Math.PI * 2);
      orCtx.stroke();

      orCtx.strokeStyle = 'rgba(255,255,255,0.88)';
      orCtx.lineWidth = 2.2;
      for (let k = 0; k < 32; k++) {
        const a = (Math.PI * 2 * k) / 32;
        orCtx.save();
        orCtx.rotate(a);
        orCtx.beginPath();
        orCtx.moveTo(192, -4);
        orCtx.lineTo(222, 0);
        orCtx.lineTo(192, 4);
        if (k % 2 === 0) {
          orCtx.moveTo(208, -7);
          orCtx.lineTo(208, 7);
        }
        orCtx.stroke();
        orCtx.restore();
      }
    }
    const arcaneOuterRuneTexture = new THREE.CanvasTexture(outerRuneCanvas);
    arcaneOuterRuneTexture.colorSpace = THREE.SRGBColorSpace;
    this.disposableTextures.push(arcaneOuterRuneTexture);

    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 256;
    haloCanvas.height = 256;
    const hCtx = haloCanvas.getContext('2d');
    if (hCtx) {
      hCtx.clearRect(0, 0, 256, 256);
      hCtx.translate(128, 128);
      const hg = hCtx.createRadialGradient(0, 0, 42, 0, 0, 126);
      hg.addColorStop(0, 'rgba(255,255,255,0)');
      hg.addColorStop(0.45, 'rgba(255,255,255,0.28)');
      hg.addColorStop(0.75, 'rgba(255,255,255,0.16)');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      hCtx.fillStyle = hg;
      hCtx.beginPath();
      hCtx.arc(0, 0, 126, 0, Math.PI * 2);
      hCtx.fill();
    }
    const arcaneHaloTexture = new THREE.CanvasTexture(haloCanvas);
    arcaneHaloTexture.colorSpace = THREE.SRGBColorSpace;
    this.disposableTextures.push(arcaneHaloTexture);

    const runePlaneGeo = this.trackGeo(new THREE.PlaneGeometry(2, 2));
    runePlaneGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const haloMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: arcaneHaloTexture,
          color: 0x9333ea,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      const innerMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.arcaneRuneCircleTexture,
          color: 0xc084fc,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      const outerMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: arcaneOuterRuneTexture,
          color: 0x7c3aed,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      const haloMesh = new THREE.Mesh(runePlaneGeo, haloMat);
      haloMesh.position.y = 0.05;
      haloMesh.scale.setScalar(1.26);
      const innerMesh = new THREE.Mesh(runePlaneGeo, innerMat);
      innerMesh.position.y = 0.065;
      innerMesh.scale.setScalar(0.95);
      const outerMesh = new THREE.Mesh(runePlaneGeo, outerMat);
      outerMesh.position.y = 0.08;
      outerMesh.scale.setScalar(1.13);
      grp.add(haloMesh, innerMesh, outerMesh);
      this.group.add(grp);
      this.runicCirclePool.push({
        active: false,
        group: grp,
        haloMesh,
        innerMesh,
        outerMesh,
        haloMat,
        innerMat,
        outerMat,
        life: 0,
        maxLife: 1.2,
        targetRadius: 4.5,
      });
    }

    // 8b. Pre-allocate Zero-GC Branching Purple Lightning Arc Pool (16 simultaneous forked arcs)
    const lightningVariants = 4;
    const lightningOuterGeos: THREE.BufferGeometry[] = [];
    const lightningCoreGeos: THREE.BufferGeometry[] = [];
    for (let v = 0; v < lightningVariants; v++) {
      lightningOuterGeos.push(this.trackGeo(createBranchingLightningGeo(v + 1, 0.11)));
      lightningCoreGeos.push(this.trackGeo(createBranchingLightningGeo(v + 1, 0.036)));
    }
    for (let i = 0; i < 16; i++) {
      const variantIdx = i % lightningVariants;
      const grp = new THREE.Group();
      grp.visible = false;
      const outerMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.slashGradientTexture,
          color: 0xa855f7,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const coreMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.slashGradientTexture,
          color: 0xf5d0fe,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const outerMesh = new THREE.Mesh(lightningOuterGeos[variantIdx], outerMat);
      const coreMesh = new THREE.Mesh(lightningCoreGeos[variantIdx], coreMat);
      coreMesh.position.y = 0.015;
      grp.add(outerMesh, coreMesh);
      this.group.add(grp);
      this.lightningPool.push({
        active: false,
        delay: 0,
        group: grp,
        outerMesh,
        coreMesh,
        outerMat,
        coreMat,
        life: 0,
        maxLife: 0.34,
        targetLength: 4.5,
        flickerPhase: i * 1.7,
      });
    }

    // 9. Pre-allocate 3D Blade Whirlwind Vortex Rigs (2 simultaneous — Kael 'Fúria da Lâmina')
    const whirlArcGeo = this.trackGeo(createCurvedSlashRibbonGeo(0.45, 1.05, 0, Math.PI * 1.85, 28));
    for (let i = 0; i < 2; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const ribbons: THREE.Mesh[] = [];
      const mats: THREE.MeshBasicMaterial[] = [];
      const layerDefs: Array<{ y: number; tiltX: number; tiltZ: number; scale: number; col: number }> = [
        { y: 0.45, tiltX: 0.14, tiltZ: 0.08, scale: 0.88, col: 0xdc2626 },
        { y: 0.98, tiltX: -0.1, tiltZ: 0.14, scale: 1.06, col: 0xf59e0b },
        { y: 1.52, tiltX: 0.12, tiltZ: -0.12, scale: 0.78, col: 0xfef08a },
      ];
      for (const l of layerDefs) {
        const m = this.trackMat(
          new THREE.MeshBasicMaterial({
            map: textures.slashGradientTexture,
            color: setHdrBloomColor(new THREE.Color(), l.col, 1.48, 0.14),
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const mesh = new THREE.Mesh(whirlArcGeo, m);
        mesh.position.y = l.y;
        mesh.rotation.set(l.tiltX, Math.random() * Math.PI * 2, l.tiltZ);
        mesh.scale.set(l.scale, 1.35, l.scale);
        grp.add(mesh);
        ribbons.push(mesh);
        mats.push(m);
      }
      this.group.add(grp);
      this.whirlwindPool.push({
        active: false,
        followPlayer: true,
        group: grp,
        ribbons,
        mats,
        life: 0,
        maxLife: 0.62,
        radius: 5.8,
        sparkAccum: 0,
      });
    }

    // 10. Pre-allocate Falling Arcane Meteors / Purple Lightning Bolts (14 simultaneous — Lunara 'Chuva Arcana')
    const meteorCoreGeo = this.trackGeo(new THREE.OctahedronGeometry(0.26, 1));
    const meteorTailGeo = this.trackGeo(new THREE.ConeGeometry(0.24, 3.4, 7, 1, true));
    meteorTailGeo.translate(0, 1.7, 0);
    for (let i = 0; i < 14; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const coreMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xe879f9,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const tailMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x9333ea,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const coreMesh = new THREE.Mesh(meteorCoreGeo, coreMat);
      const tailMesh = new THREE.Mesh(meteorTailGeo, tailMat);
      grp.add(coreMesh, tailMesh);
      this.group.add(grp);
      this.meteorPool.push({
        active: false,
        delay: 0,
        group: grp,
        coreMesh,
        tailMesh,
        coreMat,
        tailMat,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: -32,
        vz: 0,
        targetX: 0,
        targetZ: 0,
        colorHex: '#A855F7',
        secondaryHex: '#38BDF8',
      });
    }

    // 11. Pre-allocate Boss AoE Telegraph pool (6 simultaneous — High-Contrast Obsidian-Backed Crimson Circle & Cone wedges)
    const teleCircleGeo = this.trackGeo(new THREE.CircleGeometry(1, 40));
    teleCircleGeo.rotateX(-Math.PI / 2);
    const teleBorderGeo = this.trackGeo(new THREE.RingGeometry(0.885, 1.0, 40));
    teleBorderGeo.rotateX(-Math.PI / 2);

    // Matches Drakor's exact 1.05 rad breath cone arc (-0.525..+0.525)
    const teleConeGeo = this.trackGeo(new THREE.CircleGeometry(1, 24, -0.525, 1.05));
    teleConeGeo.rotateX(-Math.PI / 2);
    const teleConeBorderGeo = this.trackGeo(new THREE.RingGeometry(0.88, 1.0, 24, 1, -0.525, 1.05));
    teleConeBorderGeo.rotateX(-Math.PI / 2);

    // Crisp radial edge strips framing the left & right limits of a boss cone telegraph
    const teleEdgeGeo = this.trackGeo(new THREE.PlaneGeometry(1.0, 0.068));
    teleEdgeGeo.rotateX(-Math.PI / 2);
    teleEdgeGeo.translate(0.5, 0, 0);

    for (let i = 0; i < 6; i++) {
      const tg = new THREE.Group();
      tg.visible = false;
      const contrastMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x160309,
          transparent: true,
          opacity: 0.44,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      const baseMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xdc2626,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      const outerMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xff3b3b,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      const innerMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      const circleContrast = new THREE.Mesh(teleCircleGeo, contrastMat);
      const circleBase = new THREE.Mesh(teleCircleGeo, baseMat);
      const circleOuter = new THREE.Mesh(teleBorderGeo, outerMat);
      const circleInner = new THREE.Mesh(teleCircleGeo, innerMat);
      const coneContrast = new THREE.Mesh(teleConeGeo, contrastMat);
      const coneBase = new THREE.Mesh(teleConeGeo, baseMat);
      const coneOuter = new THREE.Mesh(teleConeBorderGeo, outerMat);
      const coneInner = new THREE.Mesh(teleConeGeo, innerMat);
      const coneEdgeL = new THREE.Mesh(teleEdgeGeo, outerMat);
      const coneEdgeR = new THREE.Mesh(teleEdgeGeo, outerMat);

      circleContrast.position.y = 0.044;
      circleBase.position.y = 0.05;
      circleInner.position.y = 0.058;
      circleOuter.position.y = 0.072;
      coneContrast.position.y = 0.044;
      coneBase.position.y = 0.05;
      coneInner.position.y = 0.058;
      coneOuter.position.y = 0.072;
      coneEdgeL.position.y = 0.072;
      coneEdgeR.position.y = 0.072;
      coneEdgeL.rotation.y = 0.525;
      coneEdgeR.rotation.y = -0.525;

      tg.add(
        circleContrast,
        circleBase,
        circleOuter,
        circleInner,
        coneContrast,
        coneBase,
        coneOuter,
        coneInner,
        coneEdgeL,
        coneEdgeR
      );
      this.group.add(tg);
      this.telegraphPool.push({
        group: tg,
        circleContrast,
        circleBase,
        circleOuter,
        circleInner,
        coneContrast,
        coneBase,
        coneOuter,
        coneInner,
        coneEdgeL,
        coneEdgeR,
        contrastMat,
        baseMat,
        outerMat,
        innerMat,
        sparkAccum: 0,
      });
    }

    // 12. Pre-allocate 3D Energy/Spark Particle InstancedMesh (1 draw call)
    const partGeo = this.trackGeo(new THREE.OctahedronGeometry(0.14, 0));
    const partMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, this.maxParticles);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        color: new THREE.Color(0xffffff),
        life: 0,
        maxLife: 1,
        gravity: 6,
        swirl: 0,
      });
      this.particleMesh.setMatrixAt(i, this._zeroMatrix);
      this.particleMesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.particleMesh);

    // 13. Pre-allocate Rising Arcane Smoke / Soul Wisp InstancedMesh (1 draw call, billboarded to isometric camera)
    const smokeGeo = this.trackGeo(new THREE.PlaneGeometry(0.95, 0.95));
    const smokeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.smokePuffTexture,
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, this.maxSmoke);
    this.smokeMesh.frustumCulled = false;
    for (let i = 0; i < this.maxSmoke; i++) {
      this.smokeParticles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startSize: 0.6,
        endSize: 1.8,
        spin: 0,
        angle: 0,
        color: new THREE.Color(0xa855f7),
        life: 0,
        maxLife: 1,
      });
      this.smokeMesh.setMatrixAt(i, this._zeroMatrix);
      this.smokeMesh.setColorAt(i, this._color.setHex(0xa855f7));
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.smokeMesh);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMats.push(m);
    return m;
  }

  private allocParticle(): Particle3D {
    // O(1) amortized ring-buffer search so huge hordes never stall
    for (let n = 0; n < this.maxParticles; n++) {
      const idx = (this.particleCursor + n) % this.maxParticles;
      if (!this.particles[idx].active) {
        this.particleCursor = (idx + 1) % this.maxParticles;
        return this.particles[idx];
      }
    }
    const recycled = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.maxParticles;
    return recycled;
  }

  private allocSmoke(): SmokeParticle3D {
    for (let n = 0; n < this.maxSmoke; n++) {
      const idx = (this.smokeCursor + n) % this.maxSmoke;
      if (!this.smokeParticles[idx].active) {
        this.smokeCursor = (idx + 1) % this.maxSmoke;
        return this.smokeParticles[idx];
      }
    }
    const recycled = this.smokeParticles[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.maxSmoke;
    return recycled;
  }

  public spawnBurst3D(
    wx: number,
    wy: number,
    wz: number,
    hexColor: string,
    count: number,
    speed = 5.5,
    size = 1.0,
    gravity = 9.5
  ): void {
    setHdrBloomColor(this._color, hexColor, 1.42, 0.16);
    for (let k = 0; k < count; k++) {
      const p = this.allocParticle();
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      p.active = true;
      p.x = wx;
      p.y = wy;
      p.z = wz;
      p.vx = Math.cos(a) * spd;
      p.vy = 2.0 + Math.random() * 4.6;
      p.vz = Math.sin(a) * spd;
      p.size = size * (0.65 + Math.random() * 0.78);
      p.color.copy(this._color);
      p.maxLife = 0.28 + Math.random() * 0.38;
      p.life = p.maxLife;
      p.gravity = gravity;
      p.swirl = 0;
    }
  }

  /**
   * Spawns rising spiraling arcane energy motes + soft billowing arcane smoke puffs (used on enemy death).
   */
  public spawnDeathSmokeAndEnergy(
    wx: number,
    wz: number,
    accentHex: string,
    isBoss: boolean
  ): void {
    const smokeCount = isBoss ? 14 : 6;
    const energyCount = isBoss ? 22 : 9;

    // 1. Rising arcane smoke clouds (blend dark violet soul mist + creature accent tint)
    for (let k = 0; k < smokeCount; k++) {
      const s = this.allocSmoke();
      const ang = Math.random() * Math.PI * 2;
      const rad = (isBoss ? 1.15 : 0.42) * Math.random();
      s.active = true;
      s.x = wx + Math.cos(ang) * rad;
      s.y = 0.25 + Math.random() * 0.55;
      s.z = wz + Math.sin(ang) * rad;
      s.vx = Math.cos(ang) * (0.35 + Math.random() * 0.75);
      s.vy = (isBoss ? 2.4 : 1.75) + Math.random() * 1.45;
      s.vz = Math.sin(ang) * (0.35 + Math.random() * 0.75);
      s.startSize = (isBoss ? 1.25 : 0.58) + Math.random() * 0.35;
      s.endSize = s.startSize * (2.1 + Math.random() * 0.65);
      s.angle = Math.random() * Math.PI * 2;
      s.spin = (Math.random() - 0.5) * 1.9;
      s.color.set(k % 2 === 0 ? '#7C3AED' : accentHex).multiplyScalar(0.75);
      s.maxLife = (isBoss ? 1.05 : 0.68) + Math.random() * 0.35;
      s.life = s.maxLife;
    }

    // 2. Spiraling upward glowing arcane soul motes (negative gravity => gentle float skyward)
    for (let k = 0; k < energyCount; k++) {
      const p = this.allocParticle();
      const ang = Math.random() * Math.PI * 2;
      const rad = (isBoss ? 1.1 : 0.38) * Math.random();
      p.active = true;
      p.x = wx + Math.cos(ang) * rad;
      p.y = 0.2 + Math.random() * 0.6;
      p.z = wz + Math.sin(ang) * rad;
      p.vx = Math.cos(ang) * (0.65 + Math.random() * 1.1);
      p.vy = (isBoss ? 2.8 : 2.1) + Math.random() * 1.8;
      p.vz = Math.sin(ang) * (0.65 + Math.random() * 1.1);
      p.size = (isBoss ? 1.45 : 0.85) + Math.random() * 0.45;
      setHdrBloomColor(p.color, k % 3 === 0 ? '#C084FC' : accentHex, 1.38, 0.14);
      p.maxLife = (isBoss ? 0.95 : 0.58) + Math.random() * 0.34;
      p.life = p.maxLife;
      p.gravity = -1.6;
      p.swirl = (k % 2 === 0 ? 1 : -1) * (2.6 + Math.random() * 2.2);
    }
  }

  public spawnDeathWispTick(wx: number, wz: number, accentHex: number): void {
    const s = this.allocSmoke();
    const ang = Math.random() * Math.PI * 2;
    s.active = true;
    s.x = wx + Math.cos(ang) * 0.32;
    s.y = 0.28;
    s.z = wz + Math.sin(ang) * 0.32;
    s.vx = Math.cos(ang) * 0.35;
    s.vy = 1.9 + Math.random() * 0.9;
    s.vz = Math.sin(ang) * 0.35;
    s.startSize = 0.52;
    s.endSize = 1.45;
    s.angle = Math.random() * Math.PI * 2;
    s.spin = (Math.random() - 0.5) * 2.0;
    s.color.setHex(accentHex).lerp(this._color.setHex(0x8b5cf6), 0.55).multiplyScalar(0.75);
    s.maxLife = 0.58;
    s.life = 0.58;
  }

  /**
   * Emits a lightweight zero-GC elemental trail wisp + luminous spark behind flying companion dragons.
   */
  public spawnDragonTrailMote(
    wx: number,
    wy: number,
    wz: number,
    primaryHex: string,
    glowHex: string,
    tier: number
  ): void {
    const p = this.allocParticle();
    p.active = true;
    p.x = wx + (Math.random() - 0.5) * 0.24;
    p.y = wy + (Math.random() - 0.5) * 0.14;
    p.z = wz + (Math.random() - 0.5) * 0.24;
    p.vx = (Math.random() - 0.5) * 0.55;
    p.vy = 0.22 + Math.random() * 0.38;
    p.vz = (Math.random() - 0.5) * 0.55;
    p.size = 0.34 + tier * 0.065 + Math.random() * 0.16;
    setHdrBloomColor(p.color, Math.random() > 0.35 ? glowHex : primaryHex, 1.42, 0.16);
    p.maxLife = 0.32 + tier * 0.028;
    p.life = p.maxLife;
    p.gravity = -0.3;
    p.swirl = 1.25;

    if (tier >= 2) {
      const s = this.allocSmoke();
      s.active = true;
      s.x = wx;
      s.y = wy - 0.06;
      s.z = wz;
      s.vx = (Math.random() - 0.5) * 0.24;
      s.vy = 0.28 + Math.random() * 0.28;
      s.vz = (Math.random() - 0.5) * 0.24;
      s.startSize = 0.24 + tier * 0.035;
      s.endSize = 0.52 + tier * 0.08;
      s.angle = Math.random() * Math.PI * 2;
      s.spin = (Math.random() - 0.5) * 1.4;
      s.color.set(primaryHex).multiplyScalar(0.45);
      s.maxLife = 0.36;
      s.life = 0.36;
    }
  }

  /**
   * Emits subtle elemental sparks along the hero's weapon swing when an enchantment is equipped.
   */
  public spawnWeaponEnchantSpark(wx: number, wz: number, angle: number, hexColor: string): void {
    setHdrBloomColor(this._color, hexColor, 1.6, 0.18);
    for (let i = 0; i < 3; i++) {
      const spread = angle + (i - 1) * 0.42;
      const p = this.allocParticle();
      p.active = true;
      p.x = wx + Math.cos(spread) * 1.05;
      p.y = 1.05 + (Math.random() - 0.5) * 0.22;
      p.z = wz + Math.sin(spread) * 1.05;
      p.vx = Math.cos(spread) * 2.6 + (Math.random() - 0.5) * 0.8;
      p.vy = 0.9 + Math.random() * 1.2;
      p.vz = Math.sin(spread) * 2.6 + (Math.random() - 0.5) * 0.8;
      p.size = 0.55 + Math.random() * 0.28;
      p.color.copy(this._color);
      p.maxLife = 0.24;
      p.life = 0.24;
      p.gravity = 2.5;
      p.swirl = 0;
    }
  }

  /**
   * Emits crisp directional afterimage sparks & initial speed ring during a tactical dodge roll.
   */
  public spawnDashTrailVfx(
    wx: number,
    wz: number,
    facingAngle: number,
    accentHex: string,
    isBurst: boolean
  ): void {
    if (isBurst) {
      this.spawnLocalRing(wx, wz, '#38BDF8', 0.35, 1.95, 0.28);
    }
    const backAngle = facingAngle + Math.PI;
    const count = isBurst ? 8 : 3;
    for (let i = 0; i < count; i++) {
      const spread = backAngle + (Math.random() - 0.5) * 0.85;
      const p = this.allocParticle();
      p.active = true;
      p.x = wx + (Math.random() - 0.5) * 0.36;
      p.y = 0.72 + Math.random() * 0.65;
      p.z = wz + (Math.random() - 0.5) * 0.36;
      p.vx = Math.cos(spread) * (3.2 + Math.random() * 2.4);
      p.vy = 0.7 + Math.random() * 1.1;
      p.vz = Math.sin(spread) * (3.2 + Math.random() * 2.4);
      p.size = isBurst ? 0.72 + Math.random() * 0.35 : 0.48 + Math.random() * 0.24;
      setHdrBloomColor(p.color, i % 2 === 0 ? '#7DD3FC' : accentHex, 1.52, 0.16);
      p.maxLife = isBurst ? 0.28 : 0.2;
      p.life = p.maxLife;
      p.gravity = 1.6;
      p.swirl = 0;
    }
  }

  public spawnLocalRing(
    wx: number,
    wz: number,
    hexColor: string,
    startRadius: number,
    endRadius: number,
    duration = 0.38
  ): void {
    let slot = this.localRingPool.find((r) => !r.active);
    if (!slot) {
      slot = this.localRingPool.reduce((a, b) => (a.life < b.life ? a : b));
    }
    slot.active = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.startRadius = startRadius;
    slot.endRadius = endRadius;
    slot.mesh.visible = true;
    slot.mesh.position.set(wx, 0.14, wz);
    slot.mesh.scale.set(startRadius, 1, startRadius);
    setHdrBloomColor(slot.mat.color, hexColor, 1.42, 0.14);
    slot.mat.opacity = 0.95;
  }

  public spawnRunicCircle(
    wx: number,
    wz: number,
    primaryHex: string,
    secondaryHex: string,
    radius: number,
    duration = 1.25
  ): void {
    let slot = this.runicCirclePool.find((c) => !c.active);
    if (!slot) {
      slot = this.runicCirclePool.reduce((a, b) => (a.life < b.life ? a : b));
    }
    slot.active = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.targetRadius = radius;
    slot.group.visible = true;
    slot.group.position.set(wx, 0, wz);
    slot.group.scale.setScalar(radius * 0.3);
    setHdrBloomColor(slot.haloMat.color, primaryHex, 1.15, 0.08);
    setHdrBloomColor(slot.innerMat.color, primaryHex, 1.48, 0.14);
    setHdrBloomColor(slot.outerMat.color, secondaryHex, 1.4, 0.12);
    slot.haloMat.opacity = 0.56;
    slot.innerMat.opacity = 0.94;
    slot.outerMat.opacity = 0.88;
  }

  public spawnArcaneLightning(
    wx: number,
    wz: number,
    yaw: number,
    length: number,
    outerHex = '#9333EA',
    coreHex = '#F5D0FE',
    duration = 0.36,
    delay = 0
  ): void {
    let slot = this.lightningPool.find((l) => !l.active);
    if (!slot) {
      slot = this.lightningPool.reduce((a, b) => (a.life < b.life ? a : b));
    }
    slot.active = true;
    slot.delay = Math.max(0, delay);
    slot.life = duration;
    slot.maxLife = duration;
    slot.targetLength = Math.max(1.2, length);
    slot.group.position.set(wx, 0.16, wz);
    slot.group.rotation.set(0, yaw, 0);
    slot.group.scale.set(slot.targetLength * 0.5, 1, slot.targetLength * 0.5);
    setHdrBloomColor(slot.outerMat.color, outerHex, 1.45, 0.12);
    setHdrBloomColor(slot.coreMat.color, coreHex, 1.75, 0.22);
    slot.outerMat.opacity = 0.92;
    slot.coreMat.opacity = 0.98;
    slot.group.visible = delay <= 0;
  }

  public spawnWhirlwind(wx: number, wz: number, radius: number, duration = 0.62): void {
    let slot = this.whirlwindPool.find((w) => !w.active);
    if (!slot) slot = this.whirlwindPool[0];
    slot.active = true;
    slot.followPlayer = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.radius = radius;
    slot.sparkAccum = 0;
    slot.group.visible = true;
    slot.group.position.set(wx, 0, wz);
    slot.group.scale.set(radius * 0.35, 1, radius * 0.35);
    for (const m of slot.mats) m.opacity = 0.96;
  }

  public spawnArcaneMeteor(
    targetX: number,
    targetZ: number,
    delay: number,
    colorHex = '#A855F7',
    secondaryHex = '#38BDF8'
  ): void {
    const slot = this.meteorPool.find((m) => !m.active);
    if (!slot) return;
    slot.active = true;
    slot.delay = delay;
    slot.targetX = targetX;
    slot.targetZ = targetZ;
    slot.colorHex = colorHex;
    slot.secondaryHex = secondaryHex;

    // Steep dramatic diagonal fall from sky into runic circle
    const height = 16.5 + Math.random() * 3.5;
    const slantX = (Math.random() - 0.5) * 3.6;
    const slantZ = -2.8 - Math.random() * 2.0;
    const fallTime = 0.32 + Math.random() * 0.08;
    slot.x = targetX + slantX;
    slot.y = height;
    slot.z = targetZ + slantZ;
    slot.vx = -slantX / fallTime;
    slot.vy = -height / fallTime;
    slot.vz = -slantZ / fallTime;

    setHdrBloomColor(slot.coreMat.color, secondaryHex, 1.85, 0.24);
    setHdrBloomColor(slot.tailMat.color, colorHex, 1.42, 0.12);
    slot.group.position.set(slot.x, slot.y, slot.z);
    // Align tail along incoming velocity vector
    slot.group.rotation.set(
      Math.atan2(slot.vz, -slot.vy),
      0,
      -Math.atan2(slot.vx, -slot.vy)
    );
    slot.group.visible = delay <= 0;
  }

  public spawnEnergyPillar(wx: number, wz: number, hexColor: string, radius = 1.4, duration = 0.48): void {
    for (let i = 0; i < this.pillarPool.length; i++) {
      const p = this.pillarPool[i];
      if (!p.active) {
        p.active = true;
        p.life = duration;
        p.maxLife = duration;
        p.baseRadius = radius;
        p.mesh.visible = true;
        p.mesh.position.set(wx, 0.04, wz);
        p.mesh.scale.set(radius, 0.2, radius);
        p.mat.color.set(hexColor);
        p.mat.opacity = 0.55;
        return;
      }
    }
  }

  public spawnScorchDecal(wx: number, wz: number, hexColor: string, scale = 1.2, duration = 1.55): void {
    let slot = this.scorchPool.find((s) => !s.active);
    if (!slot) {
      slot = this.scorchPool.reduce((a, b) => (a.life < b.life ? a : b));
    }
    slot.active = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.mesh.visible = true;
    slot.mesh.position.set(wx, 0.045, wz);
    slot.mesh.rotation.y = Math.random() * Math.PI * 2;
    slot.mesh.scale.setScalar(scale);
    slot.mat.color.set(hexColor);
    slot.mat.opacity = 0.65;
  }

  public spawnImpactFlash(wx: number, wy: number, wz: number, hexColor: string, maxScale = 1.7): void {
    for (let i = 0; i < this.flashPool.length; i++) {
      const f = this.flashPool[i];
      if (!f.active) {
        f.active = true;
        f.life = 0.14;
        f.maxLife = 0.14;
        f.maxScale = maxScale;
        f.sprite.visible = true;
        f.sprite.position.set(wx, wy, wz);
        f.sprite.scale.setScalar(maxScale * 0.4);
        setHdrBloomColor(f.mat.color, hexColor, 1.65, 0.25);
        f.mat.opacity = 0.95;
        return;
      }
    }
  }

  private triggerSpecialSignatureVfx(engine: DarkoriaEngine): void {
    const px = toWorldX(engine.player.x);
    const pz = toWorldZ(engine.player.y);
    const heroId = engine.hero.id;

    if (heroId === 'kael') {
      // 'Fúria da Lâmina': 3D Blazing Whirlwind Energy Vortex + Double Ground Shockwave + Scorch + Flash
      this.spawnWhirlwind(px, pz, 6.2, 0.64);
      this.spawnLocalRing(px, pz, '#FDE047', 0.6, 6.6, 0.44);
      this.spawnLocalRing(px, pz, '#DC2626', 0.4, 7.2, 0.54);
      this.spawnScorchDecal(px, pz, '#F59E0B', 2.8, 2.0);
      this.spawnEnergyPillar(px, pz, '#F59E0B', 2.2, 0.46);
      this.spawnBurst3D(px, 0.9, pz, '#FDE047', 26, 9.2, 1.35, 7.5);
      this.spawnImpactFlash(px, 1.2, pz, '#FEF08A', 4.4);
      this.pendingFlashColor = 0xf59e0b;
      this.pendingFlashX = px;
      this.pendingFlashZ = pz;
      this.pendingFlashEnergy = 11.5;
    } else if (heroId === 'lunara') {
      // 'Chuva Arcana': Glowing Runic Ground Circle + Falling Purple Meteors/Bolts with Impact Explosions
      let aimAngle = engine.player.facingAngle;
      let bestDistSq = 520 * 520;
      let targetWx = px + Math.cos(aimAngle) * 5.2;
      let targetWz = pz + Math.sin(aimAngle) * 5.2;
      for (let i = 0; i < engine.enemies.length; i++) {
        const e = engine.enemies[i];
        const dx = e.x - engine.player.x;
        const dy = e.y - engine.player.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          aimAngle = Math.atan2(dy, dx);
          targetWx = toWorldX(e.x);
          targetWz = toWorldZ(e.y);
        }
      }
      // Anchor glowing arcane runic circle over the target strike area ahead of Lunara
      const circleDist = Math.min(7.2, Math.max(3.8, Math.hypot(targetWx - px, targetWz - pz) * 0.78));
      const cx = px + Math.cos(aimAngle) * circleDist;
      const cz = pz + Math.sin(aimAngle) * circleDist;
      const circleRadius = 4.9;

      this.spawnRunicCircle(cx, cz, '#A855F7', '#C084FC', circleRadius, 1.35);
      this.spawnLocalRing(cx, cz, '#C084FC', 0.8, circleRadius * 1.05, 0.48);
      this.spawnBurst3D(px, 1.1, pz, '#C084FC', 14, 6.4, 1.05, 5.0);

      // Radiate 5 branching purple lightning arcs outward around the circle perimeter
      for (let b = 0; b < 5; b++) {
        const arcYaw = (b / 5) * Math.PI * 2 + Math.random() * 0.45;
        this.spawnArcaneLightning(
          cx,
          cz,
          arcYaw,
          circleRadius * 1.12,
          '#9333EA',
          '#F5D0FE',
          0.42,
          b * 0.055
        );
      }

      // Rain 11 staggered glowing purple meteors/bolts down into the runic circle
      const meteorCount = 11;
      for (let m = 0; m < meteorCount; m++) {
        const ang = (m / meteorCount) * Math.PI * 2 + Math.random() * 0.45;
        const rad = Math.sqrt(Math.random()) * (circleRadius * 0.84);
        const mx = cx + Math.cos(ang) * rad;
        const mz = cz + Math.sin(ang) * rad;
        const delay = m * 0.048 + Math.random() * 0.03;
        this.spawnArcaneMeteor(
          mx,
          mz,
          delay,
          m % 3 === 0 ? '#C084FC' : '#9333EA',
          m % 2 === 0 ? '#E879F9' : '#F5D0FE'
        );
      }

      this.pendingFlashColor = 0xa855f7;
      this.pendingFlashX = cx;
      this.pendingFlashZ = cz;
      this.pendingFlashEnergy = 10.5;
    } else if (heroId === 'morvan') {
      // 'Apocalipse do Oráculo': Giant Violet Runic Circle + Branching Lightning Arcs + Dual AOE Shockwaves + Explosive Shadow Orbs
      this.spawnRunicCircle(px, pz, '#9333EA', '#E879F9', 7.4, 1.45);
      this.spawnLocalRing(px, pz, '#C084FC', 0.7, 7.6, 0.52);
      this.spawnLocalRing(px, pz, '#A855F7', 1.2, 5.4, 0.38);
      this.spawnEnergyPillar(px, pz, '#A855F7', 3.1, 0.78);
      this.spawnBurst3D(px, 1.35, pz, '#E879F9', 16, 7.2, 1.15, 5.4);
      this.spawnDeathSmokeAndEnergy(px, pz, '#C084FC', true);

      // 6 radial branching violet lightning arcs surging outward while keeping Morvan clearly readable at center
      for (let b = 0; b < 6; b++) {
        const arcYaw = (b / 6) * Math.PI * 2 + Math.random() * 0.32;
        this.spawnArcaneLightning(
          px,
          pz,
          arcYaw,
          7.6,
          b % 2 === 0 ? '#9333EA' : '#A855F7',
          '#F5D0FE',
          0.46,
          b * 0.045
        );
      }

      // Summon 9 explosive violet shadow orbs slamming down in a spiral around Morvan
      const orbBurstCount = 9;
      for (let i = 0; i < orbBurstCount; i++) {
        const ang = (i / orbBurstCount) * Math.PI * 2 + Math.random() * 0.35;
        const rad = 2.0 + (i % 3) * 1.65 + Math.random() * 0.55;
        const ox = px + Math.cos(ang) * rad;
        const oz = pz + Math.sin(ang) * rad;
        const delay = i * 0.045 + Math.random() * 0.025;
        this.spawnArcaneMeteor(
          ox,
          oz,
          delay,
          i % 2 === 0 ? '#9333EA' : '#7E22CE',
          i % 3 === 0 ? '#E879F9' : '#C084FC'
        );
      }

      this.pendingFlashColor = 0xa855f7;
      this.pendingFlashX = px;
      this.pendingFlashZ = pz;
      this.pendingFlashEnergy = 11.5;
    } else if (heroId === 'ryker') {
      // 'Passo Sombrio / Execução Silenciosa': Crimson & Deep-Violet Execution Circle + Razor Shockwaves + Lightning Arcs
      this.spawnRunicCircle(px, pz, '#EF4444', '#A855F7', 5.8, 1.2);
      this.spawnLocalRing(px, pz, '#F43F5E', 0.5, 6.2, 0.36);
      this.spawnLocalRing(px, pz, '#DC2626', 0.9, 4.4, 0.26);
      this.spawnBurst3D(px, 1.15, pz, '#FB7185', 16, 8.0, 0.9, 4.5);
      this.spawnDeathSmokeAndEnergy(px, pz, '#F43F5E', true);
      this.spawnImpactFlash(px, 1.1, pz, '#EF4444', 4.2);
      for (let b = 0; b < 4; b++) {
        this.spawnArcaneLightning(
          px,
          pz,
          (b / 4) * Math.PI * 2 + 0.3,
          5.6,
          '#9333EA',
          '#FDA4AF',
          0.32,
          b * 0.03
        );
      }
      this.pendingFlashColor = 0xef4444;
      this.pendingFlashX = px;
      this.pendingFlashZ = pz;
      this.pendingFlashEnergy = 11.0;
    } else if (heroId === 'theron') {
      // 'Égide Sagrada': Golden Sanctuary Runic Circle + Holy Pillar + Double Shockwave
      this.spawnRunicCircle(px, pz, '#F59E0B', '#FEF08A', 6.4, 1.25);
      this.spawnLocalRing(px, pz, '#FDE047', 0.6, 6.9, 0.48);
      this.spawnEnergyPillar(px, pz, '#FDE047', 2.5, 0.72);
      this.pendingFlashColor = 0xfde047;
      this.pendingFlashX = px;
      this.pendingFlashZ = pz;
      this.pendingFlashEnergy = 11.0;
    }
  }

  public sync(
    engine: DarkoriaEngine,
    elapsedSec: number,
    dt: number,
    cameraQuat: THREE.Quaternion,
    realDt = dt
  ): void {
    const pxNow = toWorldX(engine.player.x);
    const pzNow = toWorldZ(engine.player.y);

    // Detect fresh Level Up even if combat immediately freezes for the Evolution Choice modal
    if (engine.player.level > this.prevPlayerLevel) {
      this.prevPlayerLevel = engine.player.level;
      this.levelUpPillarLife = this.levelUpPillarDuration;
      this.levelUpPillarGroup.visible = true;
      this.levelUpPillarGroup.position.set(pxNow, 0.04, pzNow);
      this.spawnLocalRing(pxNow, pzNow, '#FDE047', 0.45, 5.2, 0.56);
      this.spawnLocalRing(pxNow, pzNow, '#F59E0B', 0.8, 6.4, 0.78);
      this.spawnRunicCircle(pxNow, pzNow, '#FDE047', '#F59E0B', 3.8, 1.15);
      this.spawnBurst3D(pxNow, 1.25, pzNow, '#FDE047', 26, 7.2, 1.3, 4.2);
      this.pendingFlashColor = 0xfde047;
      this.pendingFlashX = pxNow;
      this.pendingFlashZ = pzNow;
      this.pendingFlashEnergy = 11.5;
    } else if (engine.player.level < this.prevPlayerLevel) {
      this.prevPlayerLevel = engine.player.level;
    }

    // Advance 1.2s Cinematic Golden Level-Up Light Pillar on realDt so it gleams smoothly during Level-Up choice
    this.stepLevelUpPillar(realDt, pxNow, pzNow);

    // Keep camera-facing smoke billboards aligned even when paused, without advancing combat timers
    if (dt <= 0) {
      this.stepSmokeParticles(0, cameraQuat);
      return;
    }

    // 0. Trigger Signature Special Ability 3D VFX on fresh special cast
    if (engine.specialCasts > this.prevSpecialCasts) {
      this.triggerSpecialSignatureVfx(engine);
    }
    this.prevSpecialCasts = engine.specialCasts;

    // 1. Detect enemy hits/kills reliably via exact HP delta (30/60/120Hz safe, zero-GC ping-pong Maps)
    this.currEnemies.clear();
    for (let i = 0; i < engine.enemies.length; i++) {
      const e = engine.enemies[i];
      const prev = this.prevEnemies.get(e.id);
      this.currEnemies.set(e.id, {
        x: e.x,
        y: e.y,
        hp: e.hp,
        color: e.accentColor,
        isBoss: e.kind === 'boss',
      });
      if (prev && e.hp < prev.hp) {
        const wx = toWorldX(e.x);
        const wz = toWorldZ(e.y);
        this.spawnBurst3D(wx, 0.95, wz, e.accentColor, 6, 5.0, 0.95);
        this.spawnImpactFlash(wx, 1.05, wz, '#FFFBEB', e.kind === 'boss' ? 2.6 : 1.6);
      }
    }
    this.prevEnemies.forEach((info, id) => {
      if (!this.currEnemies.has(id)) {
        const wx = toWorldX(info.x);
        const wz = toWorldZ(info.y);
        this.spawnBurst3D(
          wx,
          0.95,
          wz,
          info.color,
          info.isBoss ? 38 : 12,
          info.isBoss ? 9.8 : 5.8,
          info.isBoss ? 1.85 : 1.1
        );
        // Rising smoke + spiraling arcane energy on enemy death
        this.spawnDeathSmokeAndEnergy(wx, wz, info.color, info.isBoss);
        this.spawnImpactFlash(wx, 1.15, wz, info.color, info.isBoss ? 4.8 : 2.1);
        this.spawnScorchDecal(wx, wz, info.color, info.isBoss ? 2.8 : 0.95, info.isBoss ? 2.4 : 1.35);
        if (info.isBoss) {
          this.spawnEnergyPillar(wx, wz, info.color, 2.6, 0.9);
          this.spawnLocalRing(wx, wz, '#FDE047', 0.8, 8.2, 0.65);
        }
      }
    });
    // Swap maps instead of allocating new Map() every frame
    const tmp = this.prevEnemies;
    this.prevEnemies = this.currEnemies;
    this.currEnemies = tmp;

    if (this.prevPlayerHp > 0 && engine.player.hp < this.prevPlayerHp) {
      const px = toWorldX(engine.player.x);
      const pz = toWorldZ(engine.player.y);
      this.spawnBurst3D(px, 1.1, pz, '#EF4444', 9, 5.2, 1.0);
      this.spawnImpactFlash(px, 1.15, pz, '#EF4444', 2.0);
    }
    this.prevPlayerHp = engine.player.hp;

    // 2. Sync Zero-GC Pooled 3D Projectiles (with glowing arrow tails for Lunara & spark trails)
    this._activeProjIds.clear();
    for (let i = 0; i < engine.projectiles.length; i++) {
      const proj = engine.projectiles[i];
      this._activeProjIds.add(proj.id);
      let slot = this.projActiveMap.get(proj.id);
      if (!slot) {
        slot = this.acquireProjectileSlot(proj);
        if (!slot) continue;
        this.projActiveMap.set(proj.id, slot);
      }

      const wx = toWorldX(proj.x);
      const wz = toWorldZ(proj.y);
      slot.group.position.set(wx, 0.98, wz);
      const angle = Math.atan2(proj.vy, proj.vx);
      slot.group.rotation.y = Math.PI / 2 - angle;

      if (proj.style === 'dagger') {
        slot.coreMesh.rotation.z = elapsedSec * 24;
      } else if (proj.style === 'arrow') {
        slot.coreMesh.rotation.set(0, 0, 0);
        // Subtle shimmer on Lunara's glowing arcane arrow tail ribbon
        slot.ribbonGroup.rotation.z = elapsedSec * 9.5;
        slot.trailEmitAccum += dt;
        if (slot.trailEmitAccum >= 0.036) {
          slot.trailEmitAccum = 0;
          const p = this.allocParticle();
          p.active = true;
          p.x = wx - Math.cos(angle) * 0.45 + (Math.random() - 0.5) * 0.14;
          p.y = 0.96 + (Math.random() - 0.5) * 0.14;
          p.z = wz - Math.sin(angle) * 0.45 + (Math.random() - 0.5) * 0.14;
          p.vx = -Math.cos(angle) * 1.4 + (Math.random() - 0.5) * 0.7;
          p.vy = 0.4 + Math.random() * 0.6;
          p.vz = -Math.sin(angle) * 1.4 + (Math.random() - 0.5) * 0.7;
          p.size = 0.52 + Math.random() * 0.35;
          setHdrBloomColor(p.color, proj.glowColor || proj.color, 1.55, 0.18);
          p.maxLife = 0.24;
          p.life = 0.24;
          p.gravity = 0.5;
          p.swirl = 0;
        }
      } else {
        slot.coreMesh.rotation.y = elapsedSec * 7.5;
        slot.coreMesh.rotation.x = elapsedSec * 5.2;
      }
    }

    this.projActiveMap.forEach((slot, id) => {
      if (!this._activeProjIds.has(id)) {
        slot.inUse = false;
        slot.projId = -1;
        slot.group.visible = false;
        this.projActiveMap.delete(id);
      }
    });

    // 3. Sync 3D Pickups (XP crystals, Gold Coins, Heal Orbs)
    this._activePickupIds.clear();
    for (let i = 0; i < engine.pickups.length; i++) {
      const pk = engine.pickups[i];
      this._activePickupIds.add(pk.id);
      let mesh = this.pickupMap.get(pk.id);
      if (!mesh) {
        const geo =
          pk.kind === 'coin'
            ? this.coinGeo
            : pk.kind === 'heal'
              ? this.healGeo
              : this.xpCrystalGeo;
        mesh = new THREE.Mesh(geo, this.pickupMats[pk.kind]);
        const s = pk.kind === 'xp_epic' ? 1.38 : pk.kind === 'xp_rare' ? 1.15 : 0.98;
        mesh.scale.set(s, s * (pk.kind.startsWith('xp') ? 1.45 : 1), s);
        this.pickupMap.set(pk.id, mesh);
        this.group.add(mesh);
      }
      const bob = Math.sin(elapsedSec * 4.5 + pk.bobPhase) * 0.14;
      mesh.position.set(toWorldX(pk.x), 0.46 + bob, toWorldZ(pk.y));
      mesh.rotation.y = elapsedSec * 2.8 + pk.bobPhase;
    }
    this.pickupMap.forEach((mesh, id) => {
      if (!this._activePickupIds.has(id)) {
        this.group.remove(mesh);
        this.pickupMap.delete(id);
      }
    });

    // 4. Sync Curved Sword Slash Trails (+ spawn blade arc sparks)
    this.syncSlashes(engine.slashes);

    // 5. Sync Engine Shockwave Rings (+ energy pillars & ground scorch decals)
    this.syncRings(engine.rings);

    // 6. Sync 3D Boss Telegraphs
    this.syncTelegraphs(engine.telegraphs, dt);

    // 7. Step All Pooled Special Effects (Whirlwinds, Runic Circles, Falling Meteors, Local Rings, Pillars, Scorch, Flashes)
    this.stepSpecialAndTransientPools(
      dt,
      toWorldX(engine.player.x),
      toWorldZ(engine.player.y)
    );

    // 8. Step Zero-GC InstancedMesh Particles & Rising Arcane Smoke
    this.stepParticles(dt);
    this.stepSmokeParticles(dt, cameraQuat);
  }

  private acquireProjectileSlot(proj: ProjectileEntity): ProjectilePoolSlot | undefined {
    let slot: ProjectilePoolSlot | undefined;
    for (let i = 0; i < this.projectilePool.length; i++) {
      if (!this.projectilePool[i].inUse) {
        slot = this.projectilePool[i];
        break;
      }
    }
    if (!slot) return undefined;

    slot.inUse = true;
    slot.projId = proj.id;
    slot.trailEmitAccum = 0;
    slot.group.visible = true;

    const isArrow = proj.style === 'arrow';
    const isDagger = proj.style === 'dagger';
    const isMetallic = isArrow || isDagger;

    if (slot.lastStyle !== proj.style) {
      slot.coreMesh.geometry = isArrow
        ? this.arrowGeo
        : isDagger
          ? this.daggerGeo
          : this.orbGeo;
      slot.lastStyle = proj.style;
    }

    slot.coreMat.color.set(proj.color);
    slot.coreMat.emissive.set(proj.color).lerp(this._color.setHex(0xffffff), isArrow ? 0.18 : 0.12);
    slot.coreMat.emissiveIntensity = isArrow
      ? computeBloomEmissiveIntensity(slot.coreMat.emissive, 1.88, 2.2, 4.6)
      : isDagger
        ? computeBloomEmissiveIntensity(slot.coreMat.emissive, 1.35, 1.5, 3.4)
        : computeBloomEmissiveIntensity(slot.coreMat.emissive, 1.65, 2.0, 4.4);
    slot.coreMat.roughness = isMetallic ? 0.22 : 0.3;
    slot.coreMat.metalness = isMetallic ? 0.8 : 0.22;

    const rScale = Math.max(0.82, toWorldSize(proj.radius) * 3.15);
    slot.coreMesh.scale.setScalar(rScale);

    // Additive motion cone & Lunara's luminous crossed arcane arrow tail (calibrated HDR for crisp selective bloom)
    setHdrBloomColor(slot.trailMat.color, proj.glowColor || proj.color, isArrow ? 1.5 : 1.32, 0.14);
    slot.trailMat.opacity = isArrow ? 0.72 : 0.46;
    slot.trailMesh.scale.set(
      rScale * (isArrow ? 0.95 : 0.9),
      rScale * (isArrow ? 0.95 : 0.9),
      rScale * (isArrow ? 1.75 : 1.15)
    );

    slot.ribbonGroup.visible = isArrow;
    if (isArrow) {
      setHdrBloomColor(slot.ribbonMat.color, proj.color, 1.68, 0.2);
      slot.ribbonMat.opacity = 0.92;
      slot.ribbonGroup.scale.set(rScale * 1.15, rScale * 1.05, rScale * 1.25);
    }

    setHdrBloomColor(slot.spriteMat.color, proj.glowColor || proj.color, isArrow ? 1.55 : 1.28, 0.2);
    slot.spriteMat.opacity = isArrow ? 0.94 : 0.8;
    slot.sprite.scale.setScalar(rScale * (isArrow ? 1.85 : 1.55));

    return slot;
  }

  private syncSlashes(slashes: SlashEffect[]): void {
    // Emit bright tangential sword sparks along the curved arc on every fresh slash (WeakSet prevents same-tick misses)
    for (let sIdx = 0; sIdx < slashes.length; sIdx++) {
      const latest = slashes[sIdx];
      if (!this.seenSlashes.has(latest)) {
        this.seenSlashes.add(latest);
        const wx = toWorldX(latest.x);
        const wz = toWorldZ(latest.y);
        const r = toWorldSize(latest.radius) * 0.88;
        const sparkCount = latest.arc > Math.PI * 1.6 ? 12 : 6;
        for (let k = 0; k < sparkCount; k++) {
          const frac = (k / Math.max(1, sparkCount - 1) - 0.5) * Math.min(latest.arc, Math.PI * 1.8);
          const a = latest.angle + frac;
          const p = this.allocParticle();
          p.active = true;
          p.x = wx + Math.cos(a) * r;
          p.y = 0.95 + (Math.random() - 0.5) * 0.25;
          p.z = wz + Math.sin(a) * r;
          p.vx = Math.cos(a) * 3.8 + (Math.random() - 0.5) * 1.6;
          p.vy = 1.6 + Math.random() * 2.2;
          p.vz = Math.sin(a) * 3.8 + (Math.random() - 0.5) * 1.6;
          p.size = 0.65 + Math.random() * 0.45;
          setHdrBloomColor(p.color, k % 2 === 0 ? '#FEF08A' : latest.color, 1.55, 0.2);
          p.maxLife = 0.22 + Math.random() * 0.16;
          p.life = p.maxLife;
          p.gravity = 5.5;
          p.swirl = 0;
        }
      }
    }

    for (let i = 0; i < this.slashPool.length; i++) {
      const slot = this.slashPool[i];
      if (i < slashes.length) {
        const s = slashes[i];
        const t = Math.max(0, s.life / Math.max(0.01, s.maxLife));
        const prog = 1 - t;
        const r = toWorldSize(s.radius);
        slot.group.visible = true;
        slot.group.position.set(toWorldX(s.x), 1.02, toWorldZ(s.y));
        // Alternating dynamic 3D diagonal roll tilt + smooth sweeping arc progression
        const dir = i % 2 === 0 ? 1 : -1;
        const tilt = 0.22 * dir;
        const sweepRot = (-0.42 + prog * 0.95) * dir;
        slot.group.rotation.set(0.08, -s.angle + sweepRot, tilt);
        const popScale = 0.86 + Math.sin(Math.min(1, prog * 2.2) * (Math.PI / 2)) * 0.22;
        const scaleFactor = (s.arc > Math.PI * 1.6 ? r * 1.12 : r * 1.06) * popScale;
        slot.group.scale.set(scaleFactor, 1.15, scaleFactor);
        setHdrBloomColor(slot.outerMat.color, s.color, 1.38, 0.1);
        slot.outerMat.opacity = Math.min(1, t * 1.15);
        slot.coreMat.color.setHex(0xfffbeb).multiplyScalar(1.55);
        slot.coreMat.opacity = Math.min(1, t * 1.3);
      } else {
        slot.group.visible = false;
      }
    }
  }

  private syncRings(rings: RingEffect[]): void {
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const latest = rings[rIdx];
      if (!this.seenRings.has(latest)) {
        this.seenRings.add(latest);
        const wx = toWorldX(latest.x);
        const wz = toWorldZ(latest.y);
        const endR = toWorldSize(latest.endRadius);
        this.spawnBurst3D(wx, 0.8, wz, latest.color, 16, 7.2, 1.25);
        this.spawnScorchDecal(wx, wz, latest.color, Math.max(1.0, endR * 0.55), 1.6);
        if (endR >= 2.8) {
          this.spawnEnergyPillar(wx, wz, latest.color, Math.min(2.8, endR * 0.42), 0.52);
        }
      }
    }

    for (let i = 0; i < this.ringPool.length; i++) {
      const slot = this.ringPool[i];
      if (i < rings.length) {
        const r = rings[i];
        const progress = THREE.MathUtils.clamp(
          1 - Math.max(0, safeFinite(r.life, 0) / Math.max(0.01, safeFinite(r.maxLife, 1))),
          0,
          1
        );
        const currR = Math.max(
          0.1,
          safeFinite(toWorldSize(r.startRadius + (r.endRadius - r.startRadius) * progress), 0.5)
        );
        slot.mesh.visible = true;
        slot.mesh.position.set(
          safeFinite(toWorldX(r.x), 0),
          0.14 + progress * 0.36,
          safeFinite(toWorldZ(r.y), 0)
        );
        slot.mesh.scale.set(currR, 1, currR);
        setHdrBloomColor(slot.mat.color, r.color, 1.4, 0.14);
        slot.mat.opacity = (1 - progress) * 0.9;
      } else {
        slot.mesh.visible = false;
      }
    }
  }

  private syncTelegraphs(telegraphs: TelegraphZone[], dt: number): void {
    // Detect Boss Heavy Attack detonation the exact frame a telegraph completes -> crisp RingGeometry ground shockwave
    this.currTelegraphs.clear();
    for (let i = 0; i < telegraphs.length; i++) {
      const t = telegraphs[i];
      this.currTelegraphs.set(t.id, { x: t.x, y: t.y, radius: t.radius });
    }
    this.prevTelegraphs.forEach((info, id) => {
      if (!this.currTelegraphs.has(id)) {
        const wx = toWorldX(info.x);
        const wz = toWorldZ(info.y);
        const worldR = Math.max(2.6, toWorldSize(info.radius));
        this.spawnLocalRing(wx, wz, '#EF4444', 0.45, worldR * 1.15, 0.42);
        this.spawnLocalRing(wx, wz, '#F59E0B', 0.75, worldR * 1.35, 0.56);
        this.spawnScorchDecal(wx, wz, '#DC2626', Math.max(1.4, worldR * 0.65), 1.65);
        this.spawnBurst3D(wx, 0.65, wz, '#F97316', 18, 7.8, 1.25, 8.5);
        this.pendingFlashColor = 0xf97316;
        this.pendingFlashX = wx;
        this.pendingFlashZ = wz;
        this.pendingFlashEnergy = Math.max(this.pendingFlashEnergy, 9.8);
      }
    });
    const swap = this.prevTelegraphs;
    this.prevTelegraphs = this.currTelegraphs;
    this.currTelegraphs = swap;

    for (let i = 0; i < this.telegraphPool.length; i++) {
      const slot = this.telegraphPool[i];
      if (i < telegraphs.length) {
        const t = telegraphs[i];
        const p = Math.max(0.04, Math.min(1, t.elapsed / Math.max(0.05, t.duration)));
        const r = toWorldSize(t.radius);
        const isCone = t.kind === 'cone';
        const wx = toWorldX(t.x);
        const wz = toWorldZ(t.y);

        // Urgent pulsing heartbeat accelerates during the final 35% of the telegraph wind-up
        const pulseRate = p > 0.65 ? 26 : 12;
        const pulse = 0.5 + 0.5 * Math.sin(t.elapsed * pulseRate);
        const sweepEase = Math.pow(p, 0.85);

        slot.group.visible = true;
        slot.group.position.set(wx, 0, wz);
        slot.group.rotation.y = isCone ? -t.angle : 0;

        slot.circleContrast.visible = !isCone;
        slot.circleBase.visible = !isCone;
        slot.circleOuter.visible = !isCone;
        slot.circleInner.visible = !isCone;
        slot.coneContrast.visible = isCone;
        slot.coneBase.visible = isCone;
        slot.coneOuter.visible = isCone;
        slot.coneInner.visible = isCone;
        slot.coneEdgeL.visible = isCone;
        slot.coneEdgeR.visible = isCone;

        if (isCone) {
          const halfArc = t.coneArc * 0.5;
          const coneArcScaleZ = r * (Math.sin(halfArc) / Math.sin(0.525));
          slot.coneEdgeL.rotation.y = halfArc;
          slot.coneEdgeR.rotation.y = -halfArc;
          slot.coneContrast.scale.set(r, 1, coneArcScaleZ);
          slot.coneBase.scale.set(r, 1, coneArcScaleZ);
          slot.coneOuter.scale.set(r, 1, coneArcScaleZ);
          slot.coneInner.scale.set(r * sweepEase, 1, coneArcScaleZ * sweepEase);
          slot.coneEdgeL.scale.set(r, 1, 1);
          slot.coneEdgeR.scale.set(r, 1, 1);
        } else {
          slot.circleContrast.scale.set(r, 1, r);
          slot.circleBase.scale.set(r, 1, r);
          slot.circleOuter.scale.set(r, 1, r);
          slot.circleInner.scale.set(r * sweepEase, 1, r * sweepEase);
        }

        // High-contrast obsidian-backed danger zone -> crimson warning -> urgent amber-gold flash before impact
        const urgentImpact = p > 0.72;
        slot.contrastMat.color.setHex(0x140207);
        slot.contrastMat.opacity = 0.4 + p * 0.14;

        slot.baseMat.color.setHex(urgentImpact ? 0xea580c : 0xdc2626);
        slot.baseMat.opacity = 0.24 + p * 0.14 + pulse * 0.08;

        setHdrBloomColor(slot.outerMat.color, urgentImpact ? '#FDE047' : '#FF3344', 1.52, 0.16);
        slot.outerMat.opacity = 0.76 + p * 0.22;

        slot.innerMat.color.setHex(urgentImpact ? 0xfacc15 : 0xef4444);
        slot.innerMat.opacity = 0.28 + p * 0.36 + pulse * 0.1;

        // Rising crimson/amber warning embers inside the danger zone
        slot.sparkAccum += dt;
        if (slot.sparkAccum >= 0.09) {
          slot.sparkAccum = 0;
          const ang = isCone
            ? t.angle + (Math.random() - 0.5) * t.coneArc
            : Math.random() * Math.PI * 2;
          const dist = Math.sqrt(Math.random()) * r * 0.92;
          const sp = this.allocParticle();
          sp.active = true;
          sp.x = wx + Math.cos(ang) * dist;
          sp.y = 0.14;
          sp.z = wz + Math.sin(ang) * dist;
          sp.vx = (Math.random() - 0.5) * 0.7;
          sp.vy = 2.2 + Math.random() * 1.8;
          sp.vz = (Math.random() - 0.5) * 0.7;
          sp.size = 0.65 + p * 0.45;
          setHdrBloomColor(sp.color, p > 0.7 ? '#FDE047' : '#FF3344', 1.48, 0.15);
          sp.maxLife = 0.36;
          sp.life = 0.36;
          sp.gravity = -1.2;
          sp.swirl = 0;
        }
      } else {
        slot.group.visible = false;
        slot.sparkAccum = 0;
      }
    }
  }

  private stepSpecialAndTransientPools(dt: number, playerWx: number, playerWz: number): void {
    // 1. Kael 'Fúria da Lâmina' 3D Whirlwind Energy Vortex
    for (let i = 0; i < this.whirlwindPool.length; i++) {
      const w = this.whirlwindPool[i];
      if (!w.active) continue;
      w.life -= dt;
      if (w.life <= 0) {
        w.active = false;
        w.group.visible = false;
        continue;
      }
      if (w.followPlayer) {
        w.group.position.set(playerWx, 0, playerWz);
      }
      const prog = THREE.MathUtils.clamp(1 - w.life / Math.max(0.01, w.maxLife), 0, 1);
      const expand = Math.min(1, prog * 4.5);
      const currR = Math.max(0.1, safeFinite(w.radius * (0.45 + expand * 0.58), 1));
      w.group.scale.set(currR, 1 + prog * 0.25, currR);
      for (let r = 0; r < w.ribbons.length; r++) {
        const dir = r % 2 === 0 ? 1 : -1;
        w.ribbons[r].rotation.y += dt * (17 + r * 4.5) * dir;
        w.mats[r].opacity = Math.min(1, (1 - prog) * 1.45);
      }
      // Continuous outward spiraling blade sparks
      w.sparkAccum += dt;
      if (w.sparkAccum >= 0.03) {
        w.sparkAccum = 0;
        const a = Math.random() * Math.PI * 2;
        const rad = currR * (0.55 + Math.random() * 0.4);
        const p = this.allocParticle();
        p.active = true;
        p.x = w.group.position.x + Math.cos(a) * rad;
        p.y = 0.55 + Math.random() * 1.05;
        p.z = w.group.position.z + Math.sin(a) * rad;
        p.vx = -Math.sin(a) * 6.2 + Math.cos(a) * 2.5;
        p.vy = 2.4 + Math.random() * 2.2;
        p.vz = Math.cos(a) * 6.2 + Math.sin(a) * 2.5;
        p.size = 0.95 + Math.random() * 0.55;
        setHdrBloomColor(p.color, Math.random() > 0.4 ? '#FDE047' : '#EF4444', 1.55, 0.18);
        p.maxLife = 0.34;
        p.life = 0.34;
        p.gravity = 3.5;
        p.swirl = 4.2;
      }
    }

    // 2. Layered Glowing Arcane Runic Ground Circles ('Chuva Arcana', 'Nova do Abismo', 'Égide Sagrada')
    for (let i = 0; i < this.runicCirclePool.length; i++) {
      const c = this.runicCirclePool[i];
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        c.group.visible = false;
        continue;
      }
      const prog = THREE.MathUtils.clamp(1 - c.life / Math.max(0.01, c.maxLife), 0, 1);
      const openEase = Math.min(1, prog / 0.16);
      const fadeOut = prog > 0.7 ? 1 - (prog - 0.7) / 0.3 : 1;
      const pulse = 0.86 + Math.sin(prog * Math.PI * 10) * 0.14;
      const curScale = Math.max(
        0.1,
        safeFinite(c.targetRadius * (0.35 + (1 - Math.pow(1 - openEase, 3)) * 0.65), 1)
      );
      c.group.scale.setScalar(curScale);
      c.innerMesh.rotation.y += dt * 1.35;
      c.outerMesh.rotation.y -= dt * 0.92;
      c.haloMat.opacity = 0.52 * fadeOut * (0.9 + Math.sin(prog * Math.PI * 6) * 0.1);
      c.innerMat.opacity = 0.9 * fadeOut * pulse;
      c.outerMat.opacity = 0.84 * fadeOut;
    }

    // 2b. Branching Purple Lightning Arcs
    for (let i = 0; i < this.lightningPool.length; i++) {
      const l = this.lightningPool[i];
      if (!l.active) continue;
      if (l.delay > 0) {
        l.delay -= dt;
        if (l.delay <= 0) {
          l.group.visible = true;
        }
        continue;
      }
      l.life -= dt;
      if (l.life <= 0) {
        l.active = false;
        l.group.visible = false;
        continue;
      }
      const prog = THREE.MathUtils.clamp(1 - l.life / Math.max(0.01, l.maxLife), 0, 1);
      const reach = Math.min(1, 0.38 + prog * 2.2);
      const fade = Math.max(0, 1 - Math.pow(prog, 1.45));
      const flicker = 0.68 + 0.32 * Math.sin((prog * 48) + l.flickerPhase);
      l.group.scale.set(l.targetLength * reach, 1, l.targetLength * (0.85 + reach * 0.15));
      l.outerMat.opacity = 0.88 * fade * flicker;
      l.coreMat.opacity = 0.98 * fade * flicker;
    }

    // 3. Falling Purple Arcane Meteors / Lightning Bolts ('Chuva Arcana')
    for (let i = 0; i < this.meteorPool.length; i++) {
      const m = this.meteorPool[i];
      if (!m.active) continue;
      if (m.delay > 0) {
        m.delay -= dt;
        if (m.delay <= 0) {
          m.group.visible = true;
        }
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      m.group.position.set(safeFinite(m.x, 0), safeFinite(m.y, 1), safeFinite(m.z, 0));
      m.coreMesh.rotation.y += dt * 12;

      // Ground impact detonation!
      if (m.y <= 0.15) {
        m.active = false;
        m.group.visible = false;
        this.spawnImpactFlash(m.targetX, 0.75, m.targetZ, m.secondaryHex, 2.75);
        this.spawnLocalRing(m.targetX, m.targetZ, m.colorHex, 0.25, 2.25, 0.34);
        this.spawnArcaneLightning(
          m.targetX,
          m.targetZ,
          Math.random() * Math.PI * 2,
          2.6,
          m.colorHex,
          m.secondaryHex,
          0.28,
          0
        );
        this.spawnScorchDecal(m.targetX, m.targetZ, m.colorHex, 1.05, 1.15);
        this.spawnBurst3D(m.targetX, 0.45, m.targetZ, m.colorHex, 9, 6.4, 1.15, 9.2);
        this.spawnBurst3D(m.targetX, 0.55, m.targetZ, m.secondaryHex, 5, 4.8, 0.85, 6.0);
        // Subtle rising arcane smoke puff at meteor crater
        const sm = this.allocSmoke();
        sm.active = true;
        sm.x = m.targetX;
        sm.y = 0.3;
        sm.z = m.targetZ;
        sm.vx = (Math.random() - 0.5) * 0.5;
        sm.vy = 2.0 + Math.random() * 0.8;
        sm.vz = (Math.random() - 0.5) * 0.5;
        sm.startSize = 0.65;
        sm.endSize = 1.65;
        sm.angle = Math.random() * Math.PI * 2;
        sm.spin = (Math.random() - 0.5) * 2.2;
        sm.color.set(m.colorHex).multiplyScalar(0.75);
        sm.maxLife = 0.55;
        sm.life = 0.55;
      }
    }

    // 4. Local Shockwave Rings
    for (let i = 0; i < this.localRingPool.length; i++) {
      const r = this.localRingPool[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const prog = THREE.MathUtils.clamp(1 - r.life / Math.max(0.01, r.maxLife), 0, 1);
      const ease = 1 - Math.pow(1 - prog, 2);
      const curR = Math.max(0.08, safeFinite(r.startRadius + (r.endRadius - r.startRadius) * ease, 0.5));
      r.mesh.scale.set(curR, 1, curR);
      r.mesh.position.y = 0.14 + prog * 0.24;
      r.mat.opacity = (1 - prog) * 0.92;
    }

    // 5. Vertical Energy Pillars
    for (let i = 0; i < this.pillarPool.length; i++) {
      const p = this.pillarPool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const prog = THREE.MathUtils.clamp(1 - p.life / Math.max(0.01, p.maxLife), 0, 1);
      const rad = Math.max(0.08, safeFinite(p.baseRadius * (0.7 + prog * 0.65), 0.5));
      const heightScale = Math.max(0.1, safeFinite(Math.min(1.15, prog * 3.8) * (1 - prog * 0.25), 0.5));
      p.mesh.scale.set(rad, heightScale, rad);
      p.mat.opacity = (1 - prog) * 0.52;
    }

    // 6. Ground Scorch Decals
    for (let i = 0; i < this.scorchPool.length; i++) {
      const s = this.scorchPool[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const ratio = s.life / Math.max(0.01, s.maxLife);
      s.mat.opacity = Math.min(0.65, Math.max(0, safeFinite(ratio, 0) * 0.92));
    }

    // 7. Hit Impact Starburst Flashes
    for (let i = 0; i < this.flashPool.length; i++) {
      const f = this.flashPool[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.sprite.visible = false;
        continue;
      }
      const prog = THREE.MathUtils.clamp(1 - f.life / Math.max(0.01, f.maxLife), 0, 1);
      const fs = Math.max(0.08, safeFinite(f.maxScale * (0.45 + prog * 0.8), 0.5));
      f.sprite.scale.setScalar(fs);
      f.mat.opacity = (1 - prog) * 0.92;
    }
  }

  private stepParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0 || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
        p.active = false;
        this.particleMesh.setMatrixAt(i, this._zeroMatrix);
        continue;
      }
      if (p.swirl !== 0) {
        const ang = p.swirl * dt;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const nvx = p.vx * cos - p.vz * sin;
        const nvz = p.vx * sin + p.vz * cos;
        p.vx = nvx;
        p.vz = nvz;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.08, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const ratio = THREE.MathUtils.clamp(p.life / Math.max(0.01, p.maxLife), 0, 1);
      const s = Math.max(0.01, safeFinite(p.size * ratio, 0.1));
      this._dummy.position.set(safeFinite(p.x, 0), safeFinite(p.y, 0.2), safeFinite(p.z, 0));
      this._dummy.rotation.set(p.life * 7, p.life * 5, 0);
      this._dummy.scale.setScalar(s);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private stepSmokeParticles(dt: number, cameraQuat: THREE.Quaternion): void {
    let dirty = false;
    for (let i = 0; i < this.maxSmoke; i++) {
      const s = this.smokeParticles[i];
      if (!s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0 || !Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z)) {
        s.active = false;
        this.smokeMesh.setMatrixAt(i, this._zeroMatrix);
        continue;
      }
      const prog = THREE.MathUtils.clamp(1 - s.life / Math.max(0.01, s.maxLife), 0, 1);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= 0.96;
      s.vz *= 0.96;
      s.angle += s.spin * dt;

      const scale = Math.max(0.05, safeFinite(s.startSize + (s.endSize - s.startSize) * prog, 0.5));
      // Smooth fade-in then graceful fade-out encoded into additive instance color brightness
      const brightness = Math.min(1, prog * 5) * (1 - prog) * (1 - prog);
      this._colorFade.copy(s.color).multiplyScalar(safeFinite(brightness, 0));

      this._dummy.position.set(safeFinite(s.x, 0), safeFinite(s.y, 0.3), safeFinite(s.z, 0));
      this._dummy.quaternion.copy(cameraQuat);
      this._dummy.rotateZ(safeFinite(s.angle, 0));
      this._dummy.scale.setScalar(scale);
      this._dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, this._dummy.matrix);
      this.smokeMesh.setColorAt(i, this._colorFade);
    }
    if (dirty) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
      if (this.smokeMesh.instanceColor) {
        this.smokeMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private stepLevelUpPillar(dt: number, playerWx: number, playerWz: number): void {
    if (this.levelUpPillarLife <= 0) return;
    this.levelUpPillarLife = Math.max(0, this.levelUpPillarLife - Math.min(0.05, Math.max(0, dt)));
    if (this.levelUpPillarLife <= 0) {
      this.levelUpPillarGroup.visible = false;
      this.levelUpOuterMat.opacity = 0;
      this.levelUpInnerMat.opacity = 0;
      this.levelUpHaloMat.opacity = 0;
      return;
    }

    const prog = THREE.MathUtils.clamp(
      1 - this.levelUpPillarLife / Math.max(0.01, this.levelUpPillarDuration),
      0,
      1
    );
    const riseEase = Math.min(1, prog / 0.14);
    const fadeOut = prog > 0.58 ? 1 - (prog - 0.58) / 0.42 : 1;
    const shimmer = 0.88 + Math.sin(prog * Math.PI * 12) * 0.12;

    this.levelUpPillarGroup.position.set(safeFinite(playerWx, 0), 0.04, safeFinite(playerWz, 0));

    const beamHeight = Math.max(0.1, 0.25 + (1 - Math.pow(1 - riseEase, 3)) * 0.85);
    const outerRadius = 0.88 + prog * 0.45;
    const innerRadius = 0.72 + Math.sin(prog * Math.PI) * 0.35;

    this.levelUpOuterBeam.scale.set(outerRadius, beamHeight, outerRadius);
    this.levelUpOuterBeam.rotation.y += dt * 2.2;
    this.levelUpOuterMat.opacity = 0.42 * fadeOut * shimmer;

    this.levelUpInnerBeam.scale.set(innerRadius, beamHeight * 1.06, innerRadius);
    this.levelUpInnerBeam.rotation.y -= dt * 3.6;
    this.levelUpInnerMat.opacity = 0.58 * fadeOut;

    const haloScale = 0.9 + prog * 3.8;
    this.levelUpHaloRing.scale.set(haloScale, 1, haloScale);
    this.levelUpHaloRing.position.y = 0.14 + prog * 2.2;
    this.levelUpHaloMat.opacity = 0.78 * (1 - prog);
  }

  public dispose(): void {
    this.projActiveMap.clear();
    this.pickupMap.clear();
    this.prevEnemies.clear();
    this.currEnemies.clear();
    this.prevTelegraphs.clear();
    this.currTelegraphs.clear();
    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableTextures.forEach((t) => t.dispose());
  }
}
