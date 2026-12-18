import * as THREE from 'three';
import { WORLD_SCALE } from './materials';

export type QualityTier3D = 'high' | 'balanced' | 'mobile_eco';

export interface ChunkCell3D {
  col: number;
  row: number;
  key: string;
  centerWorldX: number;
  centerWorldZ: number;
  halfDiagMeters: number;
  group: THREE.Group;
  lod0Group: THREE.Group; // High-detail props, micro-ornaments, banners, lamps
  lod1Group: THREE.Group; // Primary structural silhouettes visible from mid-range
  visible: boolean;
  lodLevel: 0 | 1 | 2; // 0=full, 1=mid-LOD, 2=culled
}

export interface ChunkStreamingMetrics {
  gridSize: number;
  totalChunks: number;
  visibleChunks: number;
  lod0Chunks: number;
  lod1Chunks: number;
  culledChunks: number;
  activeRadiusMeters: number;
  lod0RadiusMeters: number;
}

/**
 * Spatial 4x4 Chunk Streaming & 3-Level LOD Manager for Darkoria Season 2 giant arenas (5280u / 165m).
 * Keeps Android draw calls and vertex load bounded regardless of world size.
 */
export class ChunkStreamer3D {
  public readonly root = new THREE.Group();
  public readonly gridSize: number;
  public readonly worldSizePx: number;
  public readonly chunkSizeMeters: number;

  private readonly chunks: ChunkCell3D[] = [];
  private readonly chunkMap = new Map<string, ChunkCell3D>();
  private lastActiveRadius = 92;
  private lastLod0Radius = 54;

  constructor(worldSizePx: number, gridSize = 4) {
    this.worldSizePx = worldSizePx;
    this.gridSize = Math.max(1, gridSize);
    const totalMeters = worldSizePx * WORLD_SCALE;
    this.chunkSizeMeters = totalMeters / this.gridSize;
    const halfWorldMeters = totalMeters * 0.5;
    const halfDiagMeters = Math.SQRT2 * (this.chunkSizeMeters * 0.5);

    this.root.name = `season2_chunk_root_${this.gridSize}x${this.gridSize}`;

    for (let row = 0; row < this.gridSize; row++) {
      for (let col = 0; col < this.gridSize; col++) {
        const key = `${col}_${row}`;
        const cx = -halfWorldMeters + (col + 0.5) * this.chunkSizeMeters;
        const cz = -halfWorldMeters + (row + 0.5) * this.chunkSizeMeters;

        const group = new THREE.Group();
        group.name = `s2_chunk_${key}`;

        const lod0Group = new THREE.Group();
        lod0Group.name = `s2_chunk_${key}_lod0`;

        const lod1Group = new THREE.Group();
        lod1Group.name = `s2_chunk_${key}_lod1`;

        group.add(lod1Group, lod0Group);
        this.root.add(group);

        const cell: ChunkCell3D = {
          col,
          row,
          key,
          centerWorldX: cx,
          centerWorldZ: cz,
          halfDiagMeters,
          group,
          lod0Group,
          lod1Group,
          visible: true,
          lodLevel: 0,
        };
        this.chunks.push(cell);
        this.chunkMap.set(key, cell);
      }
    }
  }

  public getChunkForWorldPos(worldX: number, worldZ: number): ChunkCell3D {
    const totalMeters = this.worldSizePx * WORLD_SCALE;
    const halfMeters = totalMeters * 0.5;
    const nx = Math.max(0, Math.min(0.9999, (worldX + halfMeters) / totalMeters));
    const nz = Math.max(0, Math.min(0.9999, (worldZ + halfMeters) / totalMeters));
    const col = Math.min(this.gridSize - 1, Math.max(0, Math.floor(nx * this.gridSize)));
    const row = Math.min(this.gridSize - 1, Math.max(0, Math.floor(nz * this.gridSize)));
    return this.chunkMap.get(`${col}_${row}`) ?? this.chunks[0];
  }

  public getChunkByGrid(col: number, row: number): ChunkCell3D | null {
    return this.chunkMap.get(`${col}_${row}`) ?? null;
  }

  /**
   * Adds an object into the chunk containing `(worldX, worldZ)` at the requested LOD detail tier.
   */
  public addObject(
    obj: THREE.Object3D,
    worldX: number,
    worldZ: number,
    detailTier: 'lod0_detail' | 'lod1_structure' = 'lod1_structure'
  ): ChunkCell3D {
    const cell = this.getChunkForWorldPos(worldX, worldZ);
    if (detailTier === 'lod0_detail') {
      cell.lod0Group.add(obj);
    } else {
      cell.lod1Group.add(obj);
    }
    return cell;
  }

  public update(
    focusWorldX: number,
    focusWorldZ: number,
    quality: QualityTier3D,
    adaptiveTier = 0
  ): void {
    const activeRadius =
      quality === 'mobile_eco' || adaptiveTier >= 2
        ? 56
        : quality === 'balanced' || adaptiveTier === 1
          ? 78
          : 96;
    const lod0Radius =
      quality === 'mobile_eco' || adaptiveTier >= 2
        ? 38
        : quality === 'balanced' || adaptiveTier === 1
          ? 48
          : 58;

    this.lastActiveRadius = activeRadius;
    this.lastLod0Radius = lod0Radius;

    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      const dx = c.centerWorldX - focusWorldX;
      const dz = c.centerWorldZ - focusWorldZ;
      const dist = Math.hypot(dx, dz);

      const shouldShow = dist <= activeRadius + c.halfDiagMeters;
      if (!shouldShow) {
        c.visible = false;
        c.lodLevel = 2;
        c.group.visible = false;
        continue;
      }

      c.visible = true;
      c.group.visible = true;

      const showLod0 = dist <= lod0Radius + c.halfDiagMeters * 0.55;
      c.lodLevel = showLod0 ? 0 : 1;
      c.lod0Group.visible = showLod0;
      c.lod1Group.visible = true;
    }
  }

  public getMetrics(): ChunkStreamingMetrics {
    let visibleChunks = 0;
    let lod0Chunks = 0;
    let lod1Chunks = 0;
    let culledChunks = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      if (!c.visible) {
        culledChunks++;
      } else {
        visibleChunks++;
        if (c.lodLevel === 0) lod0Chunks++;
        else lod1Chunks++;
      }
    }
    return {
      gridSize: this.gridSize,
      totalChunks: this.chunks.length,
      visibleChunks,
      lod0Chunks,
      lod1Chunks,
      culledChunks,
      activeRadiusMeters: this.lastActiveRadius,
      lod0RadiusMeters: this.lastLod0Radius,
    };
  }

  public dispose(): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geos.add(mesh.geometry);
      if (mesh.material) {
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of list) mats.add(m);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    this.root.clear();
    this.chunks.length = 0;
    this.chunkMap.clear();
  }
}
