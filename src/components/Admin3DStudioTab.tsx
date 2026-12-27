import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CURRENT_MODELS_3D,
  validateModelBytes,
  type ModelCategory3d,
  type ModelValidation3d,
} from '../game/three/modelValidation3d';

/**
 * DARKORIA 3D Studio (admin): importar GLB/glTF, inspecionar em 3D,
 * testar animações, validar contra o padrão dark fantasy realista,
 * comparar com o modelo atual, aprovar/reprovar com histórico.
 * Aprovar aqui NÃO troca o modelo do jogo: a troca é versionada e
 * feita depois, com rollback. Progresso dos jogadores não é tocado.
 */

interface StudioDecision {
  id: string;
  at: string;
  modelKey: string;
  fileName: string;
  category: ModelCategory3d;
  decision: 'aprovado' | 'reprovado';
  score: number;
  triangles: number;
  failures: string[];
}

const HISTORY_KEY = 'darkoria-3d-studio-history-v1';

function loadHistory(): StudioDecision[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as StudioDecision[]) : [];
  } catch {
    return [];
  }
}

export const Admin3DStudioTab: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    mixer: THREE.AnimationMixer | null;
    clips: THREE.AnimationClip[];
    model: THREE.Object3D | null;
    azimuth: number;
    polar: number;
    distance: number;
    target: THREE.Vector3;
    raf: number;
    frames: number;
    fpsAt: number;
  } | null>(null);

  const [category, setCategory] = useState<ModelCategory3d>('hero');
  const [modelKey, setModelKey] = useState('hero:kael');
  const [fileName, setFileName] = useState('');
  const [validation, setValidation] = useState<ModelValidation3d | null>(null);
  const [currentValidation, setCurrentValidation] = useState<ModelValidation3d | null>(null);
  const [animations, setAnimations] = useState<string[]>([]);
  const [materials, setMaterials] = useState<string[]>([]);
  const [playing, setPlaying] = useState('');
  const [status, setStatus] = useState('Escolha um modelo atual ou importe um GLB novo.');
  const [fps, setFps] = useState(0);
  const [drawCalls, setDrawCalls] = useState(0);
  const [history, setHistory] = useState<StudioDecision[]>(loadHistory);

  const placeCamera = useCallback(() => {
    const s = sceneRef.current;
    if (!s) return;
    const sp = Math.sin(s.polar);
    s.camera.position.set(
      s.target.x + s.distance * sp * Math.sin(s.azimuth),
      s.target.y + s.distance * Math.cos(s.polar),
      s.target.z + s.distance * sp * Math.cos(s.azimuth)
    );
    s.camera.lookAt(s.target);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    mount.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x120b1f);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xd8c8ff, 0x1a0f24, 1.1));
    const key = new THREE.DirectionalLight(0xffe6b8, 2.4);
    key.position.set(3, 6, 4);
    key.castShadow = true;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8a5cff, 1.2);
    rim.position.set(-4, 3, -4);
    scene.add(rim);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(3, 48),
      new THREE.MeshStandardMaterial({ color: 0x241631, roughness: 0.9 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const state = {
      renderer, scene, camera, mixer: null as THREE.AnimationMixer | null,
      clips: [] as THREE.AnimationClip[], model: null as THREE.Object3D | null,
      azimuth: 0.4, polar: 1.15, distance: 5, target: new THREE.Vector3(0, 1, 0),
      raf: 0, frames: 0, fpsAt: performance.now(),
    };
    sceneRef.current = state;
    const resize = () => {
      const w = mount.clientWidth || 320;
      const h = 380;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);
    const clock = new THREE.Clock();
    const loop = () => {
      state.raf = requestAnimationFrame(loop);
      state.mixer?.update(clock.getDelta());
      placeCamera();
      renderer.render(scene, camera);
      state.frames += 1;
      const now = performance.now();
      if (now - state.fpsAt >= 1000) {
        setFps(state.frames);
        setDrawCalls(renderer.info.render.calls);
        state.frames = 0;
        state.fpsAt = now;
      }
    };
    loop();

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const el = renderer.domElement;
    el.style.touchAction = 'none';
    const down = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      state.azimuth -= (e.clientX - lastX) * 0.01;
      state.polar = THREE.MathUtils.clamp(state.polar - (e.clientY - lastY) * 0.01, 0.15, 1.5);
      lastX = e.clientX; lastY = e.clientY;
    };
    const up = () => { dragging = false; };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      state.distance = THREE.MathUtils.clamp(state.distance + e.deltaY * 0.01, 1.5, 14);
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(state.raf);
      window.removeEventListener('resize', resize);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('wheel', wheel);
      renderer.dispose();
      mount.removeChild(el);
      sceneRef.current = null;
    };
  }, [placeCamera]);

  const showModel = useCallback(async (bytes: Uint8Array, name: string, cat: ModelCategory3d) => {
    const s = sceneRef.current;
    if (!s) return;
    setStatus(`Carregando ${name}…`);
    const result = validateModelBytes(bytes, cat);
    setValidation(result);
    setFileName(name);
    try {
      const loader = new GLTFLoader();
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const gltf = await loader.parseAsync(buffer, '');
      if (s.model) s.scene.remove(s.model);
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
      const height = Math.max(size.y, 0.001);
      s.target.set(0, height / 2, 0);
      s.distance = Math.max(3, height * 2.6);
      model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.frustumCulled = false;
        }
      });
      s.scene.add(model);
      s.model = model;
      s.clips = gltf.animations;
      s.mixer = new THREE.AnimationMixer(model);
      setAnimations(gltf.animations.map((a) => a.name));
      const mats = new Set<string>();
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          list.forEach((m) => mats.add(`${m.name || m.type} (${m.type})`));
        }
      });
      setMaterials([...mats]);
      const idle = gltf.animations.find((a) => a.name.toLowerCase() === 'idle') ?? gltf.animations[0];
      if (idle) {
        s.mixer.clipAction(idle).play();
        setPlaying(idle.name);
      }
      setStatus(result.approved
        ? `${name}: APROVADO no padrão (nota ${result.score}).`
        : `${name}: REPROVADO no padrão (nota ${result.score}) — veja os motivos.`);
    } catch (err) {
      setStatus(`Erro ao carregar ${name}: ${err instanceof Error ? err.message : 'falha desconhecida'}`);
      setAnimations([]);
      setMaterials([]);
    }
  }, []);

  const loadCurrent = useCallback(async (key: string) => {
    const entry = CURRENT_MODELS_3D.find((m) => m.key === key);
    if (!entry) return;
    setModelKey(key);
    setCategory(entry.category);
    try {
      const res = await fetch(entry.url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      setCurrentValidation(validateModelBytes(bytes, entry.category));
      await showModel(bytes, `${entry.label} (atual)`, entry.category);
    } catch (err) {
      setStatus(`Não consegui baixar ${entry.url}: ${err instanceof Error ? err.message : 'erro'}`);
    }
  }, [showModel]);

  useEffect(() => { void loadCurrent('hero:kael'); }, [loadCurrent]);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    await showModel(bytes, file.name, category);
  };

  const playAnimation = (name: string) => {
    const s = sceneRef.current;
    if (!s?.mixer) return;
    s.mixer.stopAllAction();
    const clip = s.clips.find((c) => c.name === name);
    if (clip) {
      s.mixer.clipAction(clip).reset().play();
      setPlaying(name);
    }
  };

  const setView = (azimuth: number, polar = 1.15) => {
    const s = sceneRef.current;
    if (!s) return;
    s.azimuth = azimuth;
    s.polar = polar;
  };

  const decide = (decision: 'aprovado' | 'reprovado') => {
    if (!validation) return;
    if (decision === 'aprovado' && !validation.approved) {
      setStatus('Não pode aprovar: o modelo falhou na validação. Corrija e importe de novo.');
      return;
    }
    const entry: StudioDecision = {
      id: `${Date.now()}`,
      at: new Date().toISOString(),
      modelKey,
      fileName,
      category,
      decision,
      score: validation.score,
      triangles: validation.inspection.triangles,
      failures: validation.failures,
    };
    const next = [entry, ...history].slice(0, 100);
    setHistory(next);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* histórico local */ }
    setStatus(decision === 'aprovado'
      ? 'Aprovado e registrado. A troca no jogo é versionada, com rollback — nada muda para os jogadores ainda.'
      : 'Reprovado e registrado no histórico.');
  };

  const exportHistory = () => {
    const blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'darkoria-3d-studio-historico.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const insp = validation?.inspection;
  const cur = currentValidation?.inspection;

  return (
    <div className="flex flex-col gap-3 text-zinc-200">
      <div className="rounded-xl border border-amber-500/35 bg-[#120b1f] p-4">
        <h2 className="font-display text-sm font-bold text-amber-200">DARKORIA 3D Studio</h2>
        <p className="text-xs text-zinc-300 mt-1">
          Padrão: dark fantasy realista. Proibido bloco/Roblox. Arraste para girar, roda do mouse
          ou botões para aproximar. Aprovar aqui não troca o modelo do jogo nem toca em contas,
          progresso ou inventário.
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <select
            value={modelKey}
            onChange={(e) => void loadCurrent(e.target.value)}
            className="bg-black/50 border border-zinc-700 rounded-lg px-2 py-2 text-xs"
            aria-label="Modelo atual do jogo"
          >
            {CURRENT_MODELS_3D.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ModelCategory3d)}
            className="bg-black/50 border border-zinc-700 rounded-lg px-2 py-2 text-xs"
            aria-label="Categoria do modelo importado"
          >
            <option value="hero">Herói</option>
            <option value="dragon">Dragão</option>
            <option value="npc">NPC</option>
            <option value="monster">Monstro</option>
            <option value="boss">Chefe</option>
          </select>
          <label className="bg-amber-500/20 border border-amber-400/70 text-amber-200 rounded-lg px-3 py-2 text-xs font-bold cursor-pointer">
            Importar GLB/glTF
            <input
              type="file"
              accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
              className="hidden"
              onChange={(e) => void onImport(e.target.files?.[0])}
            />
          </label>
        </div>
        <p className="text-xs mt-2 text-purple-200">{status}</p>
      </div>

      <div ref={mountRef} className="rounded-xl overflow-hidden border border-purple-900/60 bg-[#120b1f]" />
      <div className="flex flex-wrap gap-2">
        {[
          ['Frente', 0], ['Costas', Math.PI], ['Esquerda', Math.PI / 2], ['Direita', -Math.PI / 2],
        ].map(([label, az]) => (
          <button key={label as string} type="button" onClick={() => setView(az as number)}
            className="px-3 py-2 rounded-lg text-xs font-bold border border-zinc-700 bg-black/40">
            {label}
          </button>
        ))}
        <button type="button" onClick={() => setView(0.4, 0.35)}
          className="px-3 py-2 rounded-lg text-xs font-bold border border-zinc-700 bg-black/40">Cima</button>
        <button type="button" onClick={() => { const s = sceneRef.current; if (s) s.distance = Math.max(1.5, s.distance - 0.8); }}
          className="px-3 py-2 rounded-lg text-xs font-bold border border-zinc-700 bg-black/40">Aproximar +</button>
        <button type="button" onClick={() => { const s = sceneRef.current; if (s) s.distance = Math.min(14, s.distance + 0.8); }}
          className="px-3 py-2 rounded-lg text-xs font-bold border border-zinc-700 bg-black/40">Afastar −</button>
        <span className="px-3 py-2 text-xs text-zinc-400">{fps} FPS · {drawCalls} draw calls neste aparelho</span>
      </div>

      {animations.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-black/30 p-3">
          <h3 className="text-xs font-bold text-amber-200 mb-2">Animações ({animations.length}) — tocando: {playing || 'nenhuma'}</h3>
          <div className="flex flex-wrap gap-2">
            {animations.map((name) => (
              <button key={name} type="button" onClick={() => playAnimation(name)}
                className={`px-3 py-2 rounded-lg text-xs font-bold border ${playing === name ? 'border-amber-400 text-amber-200 bg-amber-500/20' : 'border-zinc-700 bg-black/40'}`}>
                {name}
              </button>
            ))}
          </div>
        </div>
      )}

      {insp && validation && (
        <div className="rounded-xl border border-zinc-800 bg-black/30 p-3 text-xs flex flex-col gap-2">
          <h3 className="font-bold text-amber-200">
            Validação: {validation.approved ? '✅ APROVADO' : '❌ REPROVADO'} · nota {validation.score}/100
          </h3>
          <p>
            {fileName} · {insp.format.toUpperCase()} · {(insp.fileBytes / 1024).toFixed(0)} KB ·{' '}
            {insp.triangles.toLocaleString('pt-BR')} triângulos · {insp.meshCount} malhas ·{' '}
            {insp.materialCount} materiais · {insp.imageCount} imagens ·{' '}
            skinning {insp.hasSkinning ? `sim (${insp.jointCount} ossos)` : 'NÃO'} ·{' '}
            PBR base/normal/MR: {insp.baseColorTextureCount}/{insp.normalTextureCount}/{insp.metallicRoughnessTextureCount}
          </p>
          {cur && fileName && !fileName.includes('(atual)') && (
            <p className="text-zinc-400">
              Comparando com o atual ({modelKey}): {cur.triangles.toLocaleString('pt-BR')} triângulos,{' '}
              {(cur.fileBytes / 1024).toFixed(0)} KB, nota {currentValidation?.score}/100.
            </p>
          )}
          {validation.failures.map((f) => <p key={f} className="text-rose-300">❌ {f}</p>)}
          {validation.warnings.map((w) => <p key={w} className="text-amber-300">⚠️ {w}</p>)}
          {materials.length > 0 && <p className="text-zinc-400">Materiais: {materials.join(' · ')}</p>}
          <div className="flex flex-wrap gap-2 mt-1">
            <button type="button" onClick={() => decide('aprovado')}
              className="px-4 py-2 rounded-lg text-xs font-bold border border-emerald-400/70 bg-emerald-500/20 text-emerald-200">
              Aprovar versão
            </button>
            <button type="button" onClick={() => decide('reprovado')}
              className="px-4 py-2 rounded-lg text-xs font-bold border border-rose-400/70 bg-rose-500/20 text-rose-200">
              Reprovar versão
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-zinc-800 bg-black/30 p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-amber-200">Histórico de versões ({history.length})</h3>
          <button type="button" onClick={exportHistory}
            className="px-3 py-1.5 rounded-lg border border-zinc-700 bg-black/40 font-bold">Exportar JSON</button>
        </div>
        {history.length === 0 && <p className="text-zinc-400 mt-2">Nenhuma decisão registrada ainda.</p>}
        {history.slice(0, 12).map((h) => (
          <p key={h.id} className="mt-1 text-zinc-300">
            {new Date(h.at).toLocaleString('pt-BR')} · {h.decision === 'aprovado' ? '✅' : '❌'} {h.fileName} ({h.modelKey}) · nota {h.score}
          </p>
        ))}
      </div>
    </div>
  );
};
