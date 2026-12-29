import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import {
  INTRO_SCENES,
  INTRO_TOTAL_DURATION_MS,
  introImageUrls,
  type IntroCameraMove,
} from '../data/introCinematic';
import { audioEngine } from '../services/audio';
import { readAloud, readAloudSupported, stopReadingAloud } from '../services/freeVoice';
import { isEcoPerformanceMode } from '../game/three/webglCapability';

interface IntroCinematicProps {
  /** Preset gráfico do perfil: 'mobile_eco' reduz efeitos (sem brasas/câmera). */
  performanceMode?: string;
  onClose: () => void;
}

const CAMERA_ANIMATION: Record<IntroCameraMove, string> = {
  'zoom-in': 'darkoria-intro-zoom-in',
  'zoom-out': 'darkoria-intro-zoom-out',
  'pan-left': 'darkoria-intro-pan-left',
  'pan-right': 'darkoria-intro-pan-right',
};

/**
 * Abertura cinematográfica do DARKORIA: sequência animada com as artes
 * oficiais, câmera lenta, parallax de brasas, legendas e trilha procedural.
 * Botão Pular sempre visível — nunca prende o jogador.
 */
export function IntroCinematic({ performanceMode, onClose }: IntroCinematicProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [narrationOn, setNarrationOn] = useState(true);
  const closedRef = useRef(false);
  const sceneStartedAtRef = useRef(0);
  const narrationDoneRef = useRef(true);
  const advanceTimerRef = useRef<number | null>(null);
  const eco = isEcoPerformanceMode(performanceMode as never);
  const scene = INTRO_SCENES[sceneIndex];
  const isFinale = scene.kind === 'finale';

  const finish = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    stopReadingAloud();
    audioEngine.setBgmTrack('menu');
    onClose();
  }, [onClose]);

  const next = useCallback(() => {
    stopReadingAloud();
    audioEngine.playUiClick();
    if (sceneIndex >= INTRO_SCENES.length - 1) {
      finish();
    } else {
      setSceneIndex((index) => index + 1);
    }
  }, [finish, sceneIndex]);

  // Narração conduz a cena: sem música procedural (o dono achou esquisita).
  // A cena avança quando a voz termina E o tempo mínimo passou; teto de
  // segurança para a voz nunca prender o jogador. Sem voz, só a legenda.
  useEffect(() => {
    sceneStartedAtRef.current = performance.now();
    narrationDoneRef.current = true;
    const baseElapsed = INTRO_SCENES.slice(0, sceneIndex).reduce(
      (sum, item) => sum + item.durationMs,
      0
    );
    setElapsedMs(baseElapsed);
    const tick = window.setInterval(() => {
      setElapsedMs(baseElapsed + (performance.now() - sceneStartedAtRef.current));
    }, 120);

    const advance = () => {
      if (closedRef.current) return;
      if (sceneIndex >= INTRO_SCENES.length - 1) finish();
      else setSceneIndex((index) => index + 1);
    };
    const scheduleAdvance = () => {
      const waited = performance.now() - sceneStartedAtRef.current;
      const remaining = Math.max(0, scene.durationMs - waited);
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = window.setTimeout(advance, remaining);
    };

    audioEngine.unlockAudio();
    audioEngine.setBgmTrack(null);
    let spoken = false;
    if (narrationOn && readAloudSupported()) {
      narrationDoneRef.current = false;
      spoken = readAloud(
        scene.caption,
        () => {
          narrationDoneRef.current = true;
          scheduleAdvance();
        },
        { rate: 0.92, pitch: 0.82 }
      );
      if (!spoken) narrationDoneRef.current = true;
    }
    if (!spoken) scheduleAdvance();
    // Teto: mesmo se a voz travar, a cena anda.
    const cap = window.setTimeout(advance, scene.durationMs + 4500);

    const onVisibility = () => {
      if (document.hidden) stopReadingAloud();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(cap);
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      document.removeEventListener('visibilitychange', onVisibility);
      stopReadingAloud();
    };
  }, [finish, narrationOn, scene.caption, scene.durationMs, sceneIndex]);

  // Pré-carga preguiçosa das artes seguintes, sem travar a entrada.
  useEffect(() => {
    const urls = introImageUrls();
    let cancelled = false;
    const loadNext = (index: number) => {
      if (cancelled || index >= urls.length) return;
      const img = new Image();
      img.onload = () => loadNext(index + 1);
      img.onerror = () => loadNext(index + 1);
      img.src = urls[index];
    };
    loadNext(0);
    return () => {
      cancelled = true;
    };
  }, []);

  // Teclado: Esc pula, espaço/seta avança.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish();
      if (event.key === ' ' || event.key === 'ArrowRight') {
        event.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, next]);

  const embers = useMemo(() => {
    if (eco) return [];
    const count = performanceMode === 'high' ? 26 : 8;
    return Array.from({ length: count }, (_, index) => {
      const seed = (index * 37 + 13) % 100;
      return {
        left: `${(seed * 0.97) % 100}%`,
        size: 2 + (seed % 3),
        delay: `${(seed % 40) / 5}s`,
        duration: `${7 + (seed % 5)}s`,
        drift: `${((seed % 9) - 4) * 14}px`,
      };
    });
  }, [eco, performanceMode]);

  const progress = Math.min(1, elapsedMs / INTRO_TOTAL_DURATION_MS);
  // Easy em tudo: aceleração suave nas pontas, sem movimento robô.
  const cameraStyle = eco
    ? undefined
    : {
        animation: `${CAMERA_ANIMATION[scene.camera]} ${scene.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) both`,
        willChange: 'transform',
      };
  // Split text: legenda palavra por palavra, no ritmo da cena.
  const captionWords = scene.caption.split(' ');

  return (
    <div
      className="darkoria-intro fixed inset-0 z-[90] overflow-hidden bg-black text-white select-none"
      role="dialog"
      aria-label="Abertura de Darkoria"
    >
      {/* Cena atual com crossfade e câmera lenta */}
      <div
        key={scene.id}
        className={`darkoria-intro-scene absolute inset-0 ${
          performanceMode === 'high' && scene.tone === 'threat' ? 'darkoria-intro-glitch' : ''
        }`}
      >
        {scene.kind === 'dragons' || scene.kind === 'heroes' ? (
          <div className="absolute inset-0 flex" style={cameraStyle}>
            {scene.images?.map((src, index) => (
              <div
                key={src}
                className="relative h-full flex-1 overflow-hidden"
                style={{
                  animation: eco
                    ? undefined
                    : `darkoria-intro-fade-in 0.9s ease-out ${index * 0.45}s both, darkoria-intro-panel-drift ${scene.durationMs}ms ease-in-out ${index * 0.3}s both`,
                }}
              >
                <img
                  src={src}
                  alt=""
                  className="h-full w-full object-cover"
                  draggable={false}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
              </div>
            ))}
          </div>
        ) : (
          <div className="absolute inset-0" style={cameraStyle}>
            <img
              src={scene.image}
              alt=""
              className="h-full w-full object-cover"
              draggable={false}
            />
          </div>
        )}
      </div>

      {/* Vinheta cinematográfica + tom de ameaça */}
      <div
        className={`pointer-events-none absolute inset-0 ${
          scene.tone === 'threat'
            ? 'bg-[radial-gradient(ellipse_at_center,transparent_38%,rgba(90,0,0,0.55)_100%)]'
            : 'bg-[radial-gradient(ellipse_at_center,transparent_52%,rgba(0,0,0,0.55)_100%)]'
        }`}
      />
      {/* Névoa e feixe de luz em camadas: movimento real sobre a arte,
          sem arquivo de vídeo pesado e sem bloquear o toque. */}
      {!eco && (
        <>
          <div aria-hidden="true" className="darkoria-intro-fog pointer-events-none absolute inset-x-[-20%] bottom-[-10%] h-1/2" />
          <div aria-hidden="true" className="darkoria-intro-light pointer-events-none absolute inset-0" />
        </>
      )}
      {/* Grain leve de filme, só na abertura e fora do preset eco.
          Sem toque e abaixo dos botões: nunca prende o jogador. */}
      {performanceMode === 'high' && (
        <div
          aria-hidden="true"
          className="darkoria-intro-grain pointer-events-none absolute inset-0"
        />
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/80 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/92 via-black/55 to-transparent" />

      {/* Brasas em parallax (desligadas no preset eco) */}
      {embers.map((ember, index) => (
        <span
          key={index}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[-4vh] rounded-full bg-amber-300 shadow-[0_0_8px_2px_rgba(251,191,36,0.75)]"
          style={
            {
              left: ember.left,
              width: ember.size,
              height: ember.size,
              animation: `darkoria-intro-ember-rise ${ember.duration} linear ${ember.delay} infinite`,
              '--ember-drift': ember.drift,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Título no final */}
      {isFinale && (
        <div className="absolute inset-x-0 top-[16%] flex flex-col items-center px-6 text-center">
          <h1
            aria-label="DARKORIA"
            className="darkoria-intro-title font-display darkoria-metallic-title text-5xl font-extrabold leading-none sm:text-6xl"
          >
            <span aria-hidden="true">DARKORIA</span>
          </h1>
          <p className="darkoria-intro-subtitle mt-2 text-[11px] font-bold uppercase tracking-[0.34em] text-amber-200/90">
            A Lenda dos Dragões
          </p>
        </div>
      )}

      {/* Legenda narrada */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-6 pb-24 pt-10 text-center sm:pb-28">
        <p
          key={scene.id}
          aria-label={scene.caption}
          className="font-display max-w-xl text-lg font-semibold leading-snug text-amber-50 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] sm:text-2xl"
        >
          {captionWords.map((word, index) => (
            <span
              key={`${word}-${index}`}
              aria-hidden="true"
              className={eco ? undefined : 'darkoria-intro-word'}
              style={
                eco
                  ? undefined
                  : { animationDelay: `${0.35 + Math.min(index, 14) * 0.09}s` }
              }
            >
              {word}
              {index < captionWords.length - 1 ? ' ' : ''}
            </span>
          ))}
        </p>
      </div>

      {/* Controles: pular sempre visível, avançar cena, progresso */}
      <button
        type="button"
        onClick={() => {
          if (narrationOn) stopReadingAloud();
          setNarrationOn((value) => !value);
        }}
        className="absolute left-4 top-4 z-10 flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-black/65 px-4 text-sm font-bold text-white cursor-pointer"
        aria-label={narrationOn ? 'Desligar narração' : 'Ligar narração'}
        aria-pressed={narrationOn}
      >
        {narrationOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        Narração
      </button>
      <button
        type="button"
        onClick={finish}
        className="absolute right-4 top-4 z-10 flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-black/65 px-4 text-sm font-bold text-white cursor-pointer"
        aria-label="Pular abertura"
      >
        Pular
        <SkipForward className="h-4 w-4" />
      </button>

      {isFinale ? (
        <button
          type="button"
          onClick={finish}
          className="absolute bottom-8 left-1/2 z-10 flex min-h-[52px] -translate-x-1/2 items-center gap-2 rounded-full border border-amber-300/70 bg-gradient-to-b from-amber-500 to-amber-700 px-8 text-base font-extrabold uppercase tracking-wider text-white shadow-[0_8px_30px_rgba(245,158,11,0.45)] cursor-pointer"
        >
          <Play className="h-5 w-5" />
          Começar
        </button>
      ) : (
        <button
          type="button"
          onClick={next}
          className="absolute bottom-8 right-4 z-10 flex min-h-[44px] items-center gap-1 rounded-full border border-white/20 bg-black/65 px-4 text-sm font-semibold text-white/90 cursor-pointer"
          aria-label="Próxima cena"
        >
          Próxima
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 px-4 pb-3">
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {INTRO_SCENES.map((item, index) => (
            <span
              key={item.id}
              className={`h-1.5 rounded-full transition-all duration-500 ${
                index === sceneIndex ? 'w-6 bg-amber-300' : 'w-1.5 bg-white/35'
              }`}
            />
          ))}
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-150"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
