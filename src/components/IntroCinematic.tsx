import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { audioEngine } from '../services/audio';

interface IntroCinematicProps {
  performanceMode?: string;
  onClose: () => void;
}

/**
 * Abertura do convidado: trailer aprovado de movimento real com narração
 * natural (nada de imagem estática nem voz robótica do aparelho).
 * Começa mudo por regra do navegador; "Ouvir narração" liga o som.
 * Pular sempre visível — nunca prende o jogador.
 */
export function IntroCinematic({ onClose }: IntroCinematicProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const closedRef = useRef(false);
  const [src, setSrc] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);

  const finish = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    audioEngine.setBgmTrack('menu');
    onClose();
  }, [onClose]);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    audioEngine.setBgmTrack(null);
    import('../assets/introTrailerVideo')
      .then((mod) => {
        if (cancelled) return;
        url = mod.introTrailerBlobUrl();
        setSrc(url);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted) void video.play().catch(() => undefined);
  };

  return (
    <div
      className="darkoria-intro fixed inset-0 z-[90] overflow-hidden bg-black text-white select-none"
      role="dialog"
      aria-label="Abertura de Darkoria"
    >
      {src && !failed ? (
        <video
          ref={videoRef}
          src={src}
          className="absolute inset-0 h-full w-full object-cover"
          autoPlay
          muted={muted}
          playsInline
          preload="auto"
          onEnded={() => setEnded(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#120a24] to-black px-6 text-center">
          <h1 className="font-display text-5xl font-extrabold text-amber-200">DARKORIA</h1>
          <p className="text-sm text-white/80">
            {failed
              ? 'Cinco heróis. Cinco dragões lendários. Ache o ovo, voe montado.'
              : 'Carregando a abertura…'}
          </p>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 to-transparent" />

      <button
        type="button"
        onClick={toggleSound}
        className="absolute left-4 top-4 z-10 flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-black/65 px-4 text-sm font-bold text-white cursor-pointer"
        aria-label={muted ? 'Ouvir narração' : 'Silenciar narração'}
        aria-pressed={!muted}
      >
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        {muted ? 'Ouvir narração' : 'Narração ligada'}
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

      {(ended || failed) && (
        <button
          type="button"
          onClick={finish}
          className="absolute bottom-8 left-1/2 z-10 flex min-h-[52px] -translate-x-1/2 items-center gap-2 rounded-full border border-amber-300/70 bg-gradient-to-b from-amber-500 to-amber-700 px-8 text-base font-extrabold uppercase tracking-wider text-white shadow-[0_8px_30px_rgba(245,158,11,0.45)] cursor-pointer"
        >
          <Play className="h-5 w-5" />
          Começar
        </button>
      )}
    </div>
  );
}
