import * as THREE from 'three';

export type EntityKindDiag = 'hero' | 'dragon' | 'remote_hero' | 'remote_dragon' | 'boss';

export type EntityModelSource = 'procedural' | 'glb' | 'fallback';

export interface EntityRigHealthReport {
  meshCount: number;
  visibleMeshCount: number;
  materialCount: number;
  missingUvCount: number;
  zeroOpacityOpaqueCount: number;
  colorWriteDisabledCount: number;
  nonFiniteVertexCount: number;
  textureErrorCount: number;
  textureErrors: string[];
  worldScalePositive: boolean;
  hasGeometry: boolean;
}

export interface EntityDiagRecord {
  entityKey: string;
  kind: EntityKindDiag;
  modelId: string;
  stage?: string;
  source: EntityModelSource;
  loadStatus: 'loading' | 'ready' | 'error';
  loadTimeMs: number;
  position: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
  rootVisible: boolean;
  bodyPivotVisible: boolean;
  lodLevel: number;
  cameraDistance: number;
  health: EntityRigHealthReport;
  animationErrorCount: number;
  lastAnimationError: string | null;
  lastUpdatedAtMs: number;
}

export interface EntityDiagnosticsSnapshot {
  worldTileId: string | null;
  worldSize: number;
  isMobileDevice: boolean;
  isSoftwareGl: boolean;
  cameraDistanceToHero: number;
  entities: Record<string, EntityDiagRecord>;
  recentErrors: Array<{
    timestampMs: number;
    entityKey: string;
    category: 'load' | 'texture' | 'animation' | 'visibility' | 'transform';
    message: string;
  }>;
}

const MAX_RECENT_ERRORS = 40;
const VISIBILITY_LOG_COOLDOWN_MS = 4000;

export function inspectEntityRigHealth(
  root: THREE.Object3D,
  bodyPivot?: THREE.Object3D | null
): EntityRigHealthReport {
  let meshCount = 0;
  let visibleMeshCount = 0;
  let missingUvCount = 0;
  let zeroOpacityOpaqueCount = 0;
  let colorWriteDisabledCount = 0;
  let nonFiniteVertexCount = 0;
  let textureErrorCount = 0;
  const textureErrors: string[] = [];
  const seenMats = new Set<THREE.Material>();
  const target = bodyPivot ?? root;

  const checkTexture = (tex: unknown, label: string) => {
    if (!(tex instanceof THREE.Texture)) return;
    const img = tex.image as { width?: number; height?: number; complete?: boolean } | undefined;
    if (!img) {
      textureErrorCount += 1;
      if (textureErrors.length < 8) textureErrors.push(`${label}:missing_image`);
      return;
    }
    if (
      (typeof img.width === 'number' && img.width === 0) ||
      (typeof img.height === 'number' && img.height === 0)
    ) {
      textureErrorCount += 1;
      if (textureErrors.length < 8) textureErrors.push(`${label}:zero_size`);
    }
  };

  target.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshCount += 1;
    if (mesh.visible) visibleMeshCount += 1;

    const geo = mesh.geometry;
    if (geo) {
      const posAttr = geo.getAttribute('position');
      if (posAttr && posAttr.count > 0) {
        const sampleCount = Math.min(posAttr.count, 32);
        const step = Math.max(1, Math.floor(posAttr.count / sampleCount));
        for (let i = 0; i < posAttr.count; i += step) {
          if (
            !Number.isFinite(posAttr.getX(i)) ||
            !Number.isFinite(posAttr.getY(i)) ||
            !Number.isFinite(posAttr.getZ(i))
          ) {
            nonFiniteVertexCount += 1;
            break;
          }
        }
      }

      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      const hasUv = Boolean(geo.getAttribute('uv'));

      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat) continue;
        if (!seenMats.has(mat)) {
          seenMats.add(mat);
          if (mat.colorWrite === false) {
            colorWriteDisabledCount += 1;
          }
          if (!mat.transparent && mat.opacity <= 0) {
            zeroOpacityOpaqueCount += 1;
          }
          const std = mat as THREE.MeshStandardMaterial;
          if (!hasUv && (std.map || std.normalMap || std.aoMap || std.roughnessMap || std.bumpMap)) {
            missingUvCount += 1;
          }
          checkTexture(std.map, `${mat.type}.map`);
          checkTexture(std.normalMap, `${mat.type}.normalMap`);
          checkTexture(std.aoMap, `${mat.type}.aoMap`);
          checkTexture(std.roughnessMap, `${mat.type}.roughnessMap`);
          checkTexture(std.bumpMap, `${mat.type}.bumpMap`);
        }
      }
    }
  });

  const worldScalePositive =
    Number.isFinite(root.scale.x) &&
    Number.isFinite(root.scale.y) &&
    Number.isFinite(root.scale.z) &&
    root.scale.x > 0 &&
    root.scale.y > 0 &&
    root.scale.z > 0;

  return {
    meshCount,
    visibleMeshCount,
    materialCount: seenMats.size,
    missingUvCount,
    zeroOpacityOpaqueCount,
    colorWriteDisabledCount,
    nonFiniteVertexCount,
    textureErrorCount,
    textureErrors,
    worldScalePositive,
    hasGeometry: meshCount > 0,
  };
}

export class EntityDiagnostics3D {
  private readonly entities = new Map<string, EntityDiagRecord>();
  private readonly recentErrors: EntityDiagnosticsSnapshot['recentErrors'] = [];
  private readonly lastWarnAt = new Map<string, number>();
  private worldTileId: string | null;
  private worldSize: number;
  private readonly isMobileDevice: boolean;
  private readonly isSoftwareGl: boolean;
  private cameraDistanceToHero = 0;

  constructor(params: {
    worldTileId: string | null;
    worldSize: number;
    isMobileDevice: boolean;
    isSoftwareGl: boolean;
  }) {
    this.worldTileId = params.worldTileId;
    this.worldSize = params.worldSize;
    this.isMobileDevice = params.isMobileDevice;
    this.isSoftwareGl = params.isSoftwareGl;
    this.exposeOnWindow();
  }

  private pushError(
    entityKey: string,
    category: EntityDiagnosticsSnapshot['recentErrors'][number]['category'],
    message: string
  ): void {
    const now = Date.now();
    this.recentErrors.push({ timestampMs: now, entityKey, category, message });
    if (this.recentErrors.length > MAX_RECENT_ERRORS) {
      this.recentErrors.splice(0, this.recentErrors.length - MAX_RECENT_ERRORS);
    }
    const throttleKey = `${entityKey}:${category}:${message}`;
    const last = this.lastWarnAt.get(throttleKey) ?? 0;
    if (now - last >= VISIBILITY_LOG_COOLDOWN_MS) {
      this.lastWarnAt.set(throttleKey, now);
      console.warn('[Darkoria 3D Entity]', {
        event: category,
        entityKey,
        tile: this.worldTileId,
        message,
      });
    }
  }

  public recordEntityLoaded(params: {
    entityKey: string;
    kind: EntityKindDiag;
    modelId: string;
    stage?: string;
    source: EntityModelSource;
    loadTimeMs: number;
    root: THREE.Object3D;
    bodyPivot?: THREE.Object3D | null;
    lod?: THREE.LOD | null;
  }): EntityDiagRecord {
    const health = inspectEntityRigHealth(params.root, params.bodyPivot);
    const record: EntityDiagRecord = {
      entityKey: params.entityKey,
      kind: params.kind,
      modelId: params.modelId,
      stage: params.stage,
      source: params.source,
      loadStatus: health.hasGeometry ? 'ready' : 'error',
      loadTimeMs: Math.round(params.loadTimeMs * 100) / 100,
      position: {
        x: Math.round(params.root.position.x * 100) / 100,
        y: Math.round(params.root.position.y * 100) / 100,
        z: Math.round(params.root.position.z * 100) / 100,
      },
      scale: {
        x: Math.round(params.root.scale.x * 1000) / 1000,
        y: Math.round(params.root.scale.y * 1000) / 1000,
        z: Math.round(params.root.scale.z * 1000) / 1000,
      },
      rootVisible: params.root.visible,
      bodyPivotVisible: params.bodyPivot ? params.bodyPivot.visible : params.root.visible,
      lodLevel: params.lod ? params.lod.getCurrentLevel() : 0,
      cameraDistance: 0,
      health,
      animationErrorCount: 0,
      lastAnimationError: null,
      lastUpdatedAtMs: Date.now(),
    };
    this.entities.set(params.entityKey, record);

    if (!health.hasGeometry) {
      this.pushError(params.entityKey, 'load', `Modelo "${params.modelId}" carregado sem malhas 3D.`);
    }
    if (!health.worldScalePositive) {
      this.pushError(params.entityKey, 'transform', `Escala inválida detectada em "${params.modelId}".`);
    }
    if (health.nonFiniteVertexCount > 0) {
      this.pushError(params.entityKey, 'transform', `${health.nonFiniteVertexCount} malha(s) com vértices não-finitos.`);
    }
    if (health.textureErrorCount > 0) {
      this.pushError(
        params.entityKey,
        'texture',
        `Erros de textura em "${params.modelId}": ${health.textureErrors.join(', ')}`
      );
    }

    if (typeof console !== 'undefined' && typeof console.debug === 'function') {
      console.debug('[Darkoria 3D Entity]', {
        event: 'entity_loaded',
        entityKey: params.entityKey,
        kind: params.kind,
        modelId: params.modelId,
        stage: params.stage,
        source: params.source,
        loadTimeMs: record.loadTimeMs,
        meshes: health.meshCount,
        visibleMeshes: health.visibleMeshCount,
        materials: health.materialCount,
        missingUv: health.missingUvCount,
        textureErrors: health.textureErrorCount,
        tile: this.worldTileId,
      });
    }

    return record;
  }

  public recordAnimationError(entityKey: string, err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    const rec = this.entities.get(entityKey);
    if (rec) {
      rec.animationErrorCount += 1;
      rec.lastAnimationError = msg;
      rec.lastUpdatedAtMs = Date.now();
    }
    this.pushError(entityKey, 'animation', msg);
  }

  public updateRuntimeState(params: {
    entityKey: string;
    root: THREE.Object3D;
    bodyPivot?: THREE.Object3D | null;
    lod?: THREE.LOD | null;
    cameraPos: THREE.Vector3;
  }): void {
    const rec = this.entities.get(params.entityKey);
    if (!rec) return;
    const dist = params.cameraPos.distanceTo(params.root.position);
    rec.position.x = Math.round(params.root.position.x * 100) / 100;
    rec.position.y = Math.round(params.root.position.y * 100) / 100;
    rec.position.z = Math.round(params.root.position.z * 100) / 100;
    rec.scale.x = Math.round(params.root.scale.x * 1000) / 1000;
    rec.scale.y = Math.round(params.root.scale.y * 1000) / 1000;
    rec.scale.z = Math.round(params.root.scale.z * 1000) / 1000;
    rec.rootVisible = params.root.visible;
    rec.bodyPivotVisible = params.bodyPivot ? params.bodyPivot.visible : params.root.visible;
    rec.lodLevel = params.lod ? params.lod.getCurrentLevel() : 0;
    rec.cameraDistance = Math.round(dist * 100) / 100;
    rec.lastUpdatedAtMs = Date.now();

    if (params.entityKey === 'local_hero') {
      this.cameraDistanceToHero = rec.cameraDistance;
    }

    if (!rec.rootVisible || !rec.bodyPivotVisible) {
      this.pushError(
        params.entityKey,
        'visibility',
        `Entidade ficou invisível (root=${rec.rootVisible}, bodyPivot=${rec.bodyPivotVisible}, dist=${rec.cameraDistance}m, lod=${rec.lodLevel}).`
      );
    }
  }

  public removeEntity(entityKey: string): void {
    this.entities.delete(entityKey);
  }

  public getSnapshot(): EntityDiagnosticsSnapshot {
    const entitiesObj: Record<string, EntityDiagRecord> = {};
    this.entities.forEach((value, key) => {
      entitiesObj[key] = {
        ...value,
        position: { ...value.position },
        scale: { ...value.scale },
        health: {
          ...value.health,
          textureErrors: [...value.health.textureErrors],
        },
      };
    });
    return {
      worldTileId: this.worldTileId,
      worldSize: this.worldSize,
      isMobileDevice: this.isMobileDevice,
      isSoftwareGl: this.isSoftwareGl,
      cameraDistanceToHero: this.cameraDistanceToHero,
      entities: entitiesObj,
      recentErrors: [...this.recentErrors],
    };
  }

  private exposeOnWindow(): void {
    if (typeof window === 'undefined') return;
    const win = window as unknown as Record<string, unknown>;
    win.__DARKORIA_ENTITY_DIAG__ = () => this.getSnapshot();
  }

  public dispose(): void {
    this.entities.clear();
    this.recentErrors.length = 0;
    this.lastWarnAt.clear();
    if (typeof window !== 'undefined') {
      const win = window as unknown as Record<string, unknown>;
      delete win.__DARKORIA_ENTITY_DIAG__;
    }
  }
}
