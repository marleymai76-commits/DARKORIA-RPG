import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import {
  ensureModelManifestSynced,
  isManifestAssetAvailable,
  ModelLodTier,
  resolveModelManifestUrls,
} from './modelManifest3d';

export interface GlbLoadingProgress {
  isLoading: boolean;
  loaded: number;
  total: number;
  progress: number; // 0..1
  currentUrl: string | null;
  hasError: boolean;
}

export interface LoadedGlbSuccess {
  status: 'loaded';
  key: string;
  url: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  geometries: Set<THREE.BufferGeometry>;
  textures: Set<THREE.Texture>;
  materials: Set<THREE.Material>;
}

export interface LoadedGlbMissing {
  status: 'missing';
  key: string;
  url: string;
}

export type LoadedGlbAsset = LoadedGlbSuccess | LoadedGlbMissing;

interface CachedGlbEntry {
  key: string;
  url: string;
  refCount: number;
  promise: Promise<LoadedGlbAsset>;
  resolved: LoadedGlbAsset | null;
}

export type GlbProgressListener = (state: GlbLoadingProgress) => void;

const SCENE_TRANSITION_GRACE_MS = 320;

export const EXTERNAL_GLB_ENABLED =
  typeof import.meta !== 'undefined' &&
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_ENABLE_GLB === 'true';

function isValidGltfPayload(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  // Binary .glb magic header: 'glTF' (0x46546C67 little-endian)
  if (view.getUint32(0, true) === 0x46546c67) {
    return true;
  }
  // Plain JSON .gltf fallback (must start with '{', never '<' HTML from SPA fallback)
  const bytes = new Uint8Array(buffer, 0, Math.min(64, buffer.byteLength));
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) continue;
    return b === 0x7b;
  }
  return false;
}

function collectGlbResources(
  root: THREE.Object3D,
  maxAnisotropy: number
): {
  geometries: Set<THREE.BufferGeometry>;
  textures: Set<THREE.Texture>;
  materials: Set<THREE.Material>;
} {
  const geometries = new Set<THREE.BufferGeometry>();
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const cappedAniso = Math.max(1, Math.min(isMobile ? 2 : 4, maxAnisotropy));

  const inspectMaterial = (mat: THREE.Material | null | undefined) => {
    if (!mat) return;
    materials.add(mat);
    const values = Object.values(mat as unknown as Record<string, unknown>);
    for (let i = 0; i < values.length; i++) {
      const val = values[i];
      if (val instanceof THREE.Texture) {
        val.anisotropy = Math.min(val.anisotropy || cappedAniso, cappedAniso);
        textures.add(val);
      }
    }
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry instanceof THREE.BufferGeometry) {
      geometries.add(mesh.geometry);
    }
    if (Array.isArray(mesh.material)) {
      for (let i = 0; i < mesh.material.length; i++) {
        inspectMaterial(mesh.material[i]);
      }
    } else if (mesh.material) {
      inspectMaterial(mesh.material);
    }
  });

  return { geometries, textures, materials };
}

function disposeResolvedResources(asset: LoadedGlbAsset | null): void {
  if (!asset || asset.status !== 'loaded') return;
  asset.geometries.forEach((geo) => geo.dispose());
  asset.textures.forEach((tex) => {
    const img = tex.image as { close?: () => void } | undefined;
    if (img && typeof img.close === 'function') {
      try {
        img.close();
      } catch {
        // Ignore already-closed ImageBitmap
      }
    }
    tex.dispose();
  });
  asset.materials.forEach((mat) => mat.dispose());
  asset.geometries.clear();
  asset.textures.clear();
  asset.materials.clear();
  THREE.Cache.remove(asset.url);
}

/**
 * Centralized asynchronous GLB loader & reference-counted GPU resource cache.
 * Coordinates downloads via THREE.LoadingManager and guarantees deterministic
 * dispose() of geometries, textures and materials across scene transitions
 * to maintain stable 60 FPS on Android/mobile devices.
 */
class GlbAssetManager {
  public readonly loadingManager: THREE.LoadingManager;
  private readonly gltfLoader: GLTFLoader;
  private readonly dracoLoader: DRACOLoader;
  private ktx2Loader: KTX2Loader | null = null;
  private readonly cache = new Map<string, CachedGlbEntry>();
  private readonly releaseTimers = new Map<string, number>();
  private readonly listeners = new Set<GlbProgressListener>();
  private readonly failedAssets = new Map<
    string,
    { urls: string[]; reason: string; ts: number }
  >();

  private progressState: GlbLoadingProgress = {
    isLoading: false,
    loaded: 0,
    total: 0,
    progress: 1,
    currentUrl: null,
    hasError: false,
  };

  constructor() {
    this.loadingManager = new THREE.LoadingManager();

    this.loadingManager.onStart = (url, itemsLoaded, itemsTotal) => {
      this.updateProgress({
        isLoading: itemsLoaded < itemsTotal,
        loaded: itemsLoaded,
        total: itemsTotal,
        progress: itemsTotal > 0 ? Math.min(1, itemsLoaded / itemsTotal) : 1,
        currentUrl: url || null,
        hasError: false,
      });
    };

    this.loadingManager.onProgress = (url, itemsLoaded, itemsTotal) => {
      this.updateProgress({
        isLoading: itemsLoaded < itemsTotal,
        loaded: itemsLoaded,
        total: itemsTotal,
        progress: itemsTotal > 0 ? Math.min(1, itemsLoaded / itemsTotal) : 1,
        currentUrl: url || null,
        hasError: this.progressState.hasError,
      });
    };

    this.loadingManager.onLoad = () => {
      const total = this.progressState.total;
      this.updateProgress({
        isLoading: false,
        loaded: total,
        total,
        progress: 1,
        currentUrl: null,
        hasError: false,
      });
    };

    this.loadingManager.onError = (url) => {
      this.updateProgress({
        ...this.progressState,
        currentUrl: url || null,
        hasError: true,
      });
    };

    this.dracoLoader = new DRACOLoader(this.loadingManager);
    this.dracoLoader.setDecoderPath(
      'https://www.gstatic.com/draco/versioned/decoders/1.5.7/'
    );

    this.gltfLoader = new GLTFLoader(this.loadingManager);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
  }

  public configureRenderer(renderer: THREE.WebGLRenderer): void {
    if (this.ktx2Loader) return;
    try {
      const ktx2 = new KTX2Loader(this.loadingManager);
      ktx2.setTranscoderPath(
        'https://www.gstatic.com/basis-universal/versioned/2021-04-15-ba1c3e4/'
      );
      ktx2.detectSupport(renderer);
      this.gltfLoader.setKTX2Loader(ktx2);
      this.ktx2Loader = ktx2;
    } catch {
      // KTX2 optional: fallback cleanly if transcoder/WebGL support is unavailable
    }
  }

  private updateProgress(next: GlbLoadingProgress): void {
    this.progressState = next;
    this.listeners.forEach((listener) => {
      try {
        listener(next);
      } catch {
        // Isolate subscriber errors from loader pipeline
      }
    });
  }

  public getProgress(): GlbLoadingProgress {
    return this.progressState;
  }

  public subscribeProgress(listener: GlbProgressListener): () => void {
    this.listeners.add(listener);
    listener(this.progressState);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async acquireGlb(
    key: string,
    urlOrUrls: string | string[],
    sceneTracker?: Set<string>,
    maxAnisotropy = 4,
    lodTier: ModelLodTier = 'lod0'
  ): Promise<LoadedGlbAsset> {
    await ensureModelManifestSynced();
    const rawUrls = Array.isArray(urlOrUrls)
      ? urlOrUrls.filter((u) => Boolean(u))
      : [urlOrUrls];
    const candidateUrls = resolveModelManifestUrls(key, lodTier, rawUrls);
    const primaryUrl = candidateUrls[0] ?? rawUrls[0] ?? '';

    const assetAllowed = EXTERNAL_GLB_ENABLED || isManifestAssetAvailable(key);
    if (!assetAllowed) {
      return { status: 'missing', key, url: primaryUrl };
    }

    const pendingTimer = this.releaseTimers.get(key);
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      this.releaseTimers.delete(key);
    }

    const existing = this.cache.get(key);
    if (existing) {
      if (sceneTracker) {
        if (!sceneTracker.has(key)) {
          sceneTracker.add(key);
          existing.refCount += 1;
        }
      } else {
        existing.refCount += 1;
      }
      return existing.promise;
    }

    const entry: CachedGlbEntry = {
      key,
      url: primaryUrl,
      refCount: 1,
      promise: Promise.resolve({ status: 'missing', key, url: primaryUrl }),
      resolved: null,
    };

    if (sceneTracker) {
      sceneTracker.add(key);
    }

    entry.promise = (async (): Promise<LoadedGlbAsset> => {
      if (typeof fetch === 'undefined' || candidateUrls.length === 0) {
        const missing: LoadedGlbMissing = { status: 'missing', key, url: primaryUrl };
        entry.resolved = missing;
        return missing;
      }

      for (let i = 0; i < candidateUrls.length; i++) {
        const candidateUrl = candidateUrls[i];
        this.loadingManager.itemStart(candidateUrl);
        try {
          const res = await fetch(candidateUrl, { cache: 'default' });
          if (!res.ok) {
            this.loadingManager.itemEnd(candidateUrl);
            continue;
          }

          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          if (contentType.includes('text/html') || contentType.includes('text/plain')) {
            this.loadingManager.itemEnd(candidateUrl);
            continue;
          }

          const contentLength = Number(res.headers.get('content-length') || 0);
          let buffer: ArrayBuffer;
          if (res.body && contentLength > 0) {
            const reader = res.body.getReader();
            const chunks: Uint8Array[] = [];
            let received = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                chunks.push(value);
                received += value.byteLength;
                this.updateProgress({
                  ...this.progressState,
                  isLoading: true,
                  currentUrl: candidateUrl,
                  progress: Math.min(0.99, received / contentLength),
                });
              }
            }
            const merged = new Uint8Array(received);
            let offset = 0;
            for (let c = 0; c < chunks.length; c++) {
              merged.set(chunks[c], offset);
              offset += chunks[c].byteLength;
            }
            buffer = merged.buffer;
          } else {
            buffer = await res.arrayBuffer();
          }

          if (!isValidGltfPayload(buffer)) {
            this.loadingManager.itemEnd(candidateUrl);
            continue;
          }

          const baseSlash = candidateUrl.lastIndexOf('/');
          const resourcePath = baseSlash >= 0 ? candidateUrl.slice(0, baseSlash + 1) : '/';

          const gltf = await new Promise<GLTF>((resolve, reject) => {
            this.gltfLoader.parse(buffer, resourcePath, resolve, reject);
          });

          if (!gltf || !gltf.scene) {
            this.loadingManager.itemEnd(candidateUrl);
            continue;
          }

          const { geometries, textures, materials } = collectGlbResources(
            gltf.scene,
            maxAnisotropy
          );

          entry.url = candidateUrl;
          const loaded: LoadedGlbSuccess = {
            status: 'loaded',
            key,
            url: candidateUrl,
            scene: gltf.scene,
            animations: gltf.animations ?? [],
            geometries,
            textures,
            materials,
          };
          entry.resolved = loaded;
          this.failedAssets.delete(key);
          this.loadingManager.itemEnd(candidateUrl);
          return loaded;
        } catch (err) {
          this.loadingManager.itemEnd(candidateUrl);
          const reason = err instanceof Error ? err.message : String(err);
          this.failedAssets.set(key, {
            urls: candidateUrls,
            reason,
            ts: Date.now(),
          });
        }
      }

      if (!this.failedAssets.has(key) && candidateUrls.length > 0) {
        this.failedAssets.set(key, {
          urls: candidateUrls,
          reason: 'Asset GLB ausente ou inválido',
          ts: Date.now(),
        });
      }
      const missing: LoadedGlbMissing = { status: 'missing', key, url: primaryUrl };
      entry.resolved = missing;
      return missing;
    })();

    this.cache.set(key, entry);
    return entry.promise;
  }

  public async preloadGlbBatch(
    items: Array<{ key: string; url: string | string[] }>,
    sceneTracker?: Set<string>,
    maxAnisotropy = 4
  ): Promise<void> {
    if (items.length === 0) return;
    await ensureModelManifestSynced();
    const allowed = items.filter(
      (item) => EXTERNAL_GLB_ENABLED || isManifestAssetAvailable(item.key)
    );
    if (allowed.length === 0) return;
    await Promise.all(
      allowed.map((item) =>
        this.acquireGlb(item.key, item.url, sceneTracker, maxAnisotropy)
      )
    );
  }

  private disposeEntryIfUnused(key: string): void {
    const entry = this.cache.get(key);
    if (!entry || entry.refCount > 0) return;

    const timer = this.releaseTimers.get(key);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      this.releaseTimers.delete(key);
    }

    this.cache.delete(key);
    if (entry.resolved) {
      disposeResolvedResources(entry.resolved);
    } else {
      void entry.promise.then((resolved) => {
        // Double-check it wasn't re-acquired while async parse finished
        if (!this.cache.has(key)) {
          disposeResolvedResources(resolved);
        }
      });
    }
  }

  /**
   * Releases all GLB cache references held by an unmounting 3D scene.
   * Disposes unused BufferGeometries, Textures and Materials deterministically.
   */
  public releaseSceneAssets(
    sceneTracker: Set<string>,
    immediate = false
  ): void {
    if (sceneTracker.size === 0) return;
    const keys = Array.from(sceneTracker);
    sceneTracker.clear();

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const entry = this.cache.get(key);
      if (!entry) continue;
      entry.refCount = Math.max(0, entry.refCount - 1);
      if (entry.refCount === 0) {
        if (immediate || typeof window === 'undefined') {
          this.disposeEntryIfUnused(key);
        } else {
          const prevTimer = this.releaseTimers.get(key);
          if (prevTimer !== undefined) {
            window.clearTimeout(prevTimer);
          }
          const timerId = window.setTimeout(() => {
            this.releaseTimers.delete(key);
            this.disposeEntryIfUnused(key);
          }, SCENE_TRANSITION_GRACE_MS);
          this.releaseTimers.set(key, timerId);
        }
      }
    }
  }

  public purgeUnusedNow(): void {
    const keys = Array.from(this.cache.keys());
    for (let i = 0; i < keys.length; i++) {
      this.disposeEntryIfUnused(keys[i]);
    }
  }

  public getCachedStats(): {
    entries: number;
    loadedCount: number;
    geometries: number;
    textures: number;
  } {
    let loadedCount = 0;
    let geometries = 0;
    let textures = 0;
    this.cache.forEach((entry) => {
      if (entry.resolved?.status === 'loaded') {
        loadedCount += 1;
        geometries += entry.resolved.geometries.size;
        textures += entry.resolved.textures.size;
      }
    });
    return {
      entries: this.cache.size,
      loadedCount,
      geometries,
      textures,
    };
  }

  public getFailedAssetKeys(): Array<{ key: string; reason: string }> {
    return Array.from(this.failedAssets.entries()).map(([key, info]) => ({
      key,
      reason: info.reason,
    }));
  }

  public async retryFailedAssets(
    sceneTracker?: Set<string>,
    maxAnisotropy = 4
  ): Promise<string[]> {
    if (this.failedAssets.size === 0) return [];
    await ensureModelManifestSynced();
    const failed = Array.from(this.failedAssets.entries());
    const recovered: string[] = [];
    for (let i = 0; i < failed.length; i++) {
      const [key, info] = failed[i];
      if (!EXTERNAL_GLB_ENABLED && !isManifestAssetAvailable(key)) continue;
      this.cache.delete(key);
      const res = await this.acquireGlb(key, info.urls, sceneTracker, maxAnisotropy);
      if (res.status === 'loaded') {
        recovered.push(key);
      }
    }
    return recovered;
  }

  public invalidateGpuResourcesForContextLoss(): void {
    this.releaseTimers.forEach((timerId) => window.clearTimeout(timerId));
    this.releaseTimers.clear();
    const keys = Array.from(this.cache.keys());
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const entry = this.cache.get(key);
      if (!entry) continue;
      if (entry.resolved?.status === 'loaded') {
        disposeResolvedResources(entry.resolved);
        this.cache.delete(key);
      }
    }
    THREE.Cache.clear();
  }

  public disposeAll(): void {
    this.releaseTimers.forEach((timerId) => window.clearTimeout(timerId));
    this.releaseTimers.clear();
    this.failedAssets.clear();
    const keys = Array.from(this.cache.keys());
    for (let i = 0; i < keys.length; i++) {
      const entry = this.cache.get(keys[i]);
      if (entry) {
        entry.refCount = 0;
        this.disposeEntryIfUnused(keys[i]);
      }
    }
    this.dracoLoader.dispose();
    this.ktx2Loader?.dispose();
    this.ktx2Loader = null;
    THREE.Cache.clear();
  }
}

export const glbAssetManager = new GlbAssetManager();

export function clearHeroGlbCache(): void {
  glbAssetManager.purgeUnusedNow();
}
