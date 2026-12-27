import { useEffect, useRef, useState } from 'react';
import { Rotate3d } from 'lucide-react';
import { DRAGON_EGG_MAP } from '../data/dragons';
import { HERO_MAP } from '../data/heroes';
import type { DragonId, HeroId } from '../types/game';
import { getLobbyArtAngleUrl, getLobbyArtUrl } from './HomeLobbyArt';
import {
  angleBlendWeights,
  applyAngleDragDelta,
  LOBBY_ART_ANGLE_KEYS,
  normalizeAnglePosition,
} from './lobbySpinGesture';

/**
 * Vitrine do herói em arte pintada (Perfil e Heróis).
 *
 * O modelo 3D procedural nessas telas de vitrine não se parecia com a
 * referência aprovada (relato com foto, 2026-12-26). A vitrine usa as
 * mesmas 12 artes de ângulo do lobby: arrastar gira 360°, os botões
 * levam a Frente/Lado/Costas e "Girar 360°" dá a volta completa.
 * O 3D continua só na gameplay.
 */
export function HeroArtShowcase({
  heroId,
  activeDragonId,
  className = '',
  skinFilter,
}: {
  heroId: HeroId;
  activeDragonId?: DragonId | null;
  className?: string;
  /** Tingimento da skin equipada sobre a arte pintada (sem deformar). */
  skinFilter?: string;
}) {
  const [anglePosition, setAnglePosition] = useState(0);
  const [loadedAngles, setLoadedAngles] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const angleRef = useRef(0);
  const animRef = useRef<number | null>(null);
  const dragRef = useRef<{ pointerId: number; lastX: number } | null>(null);

  const hero = HERO_MAP[heroId];
  const dragon = activeDragonId ? DRAGON_EGG_MAP[activeDragonId] : null;

  const setAngle = (position: number) => {
    angleRef.current = position;
    setAnglePosition(position);
  };

  const stopAnim = () => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
  };

  // Trocar de herói volta para a arte frontal.
  useEffect(() => {
    stopAnim();
    setAngle(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroId]);

  useEffect(() => stopAnim, []);

  // Pré-carrega os ângulos depois da frontal, um a um.
  useEffect(() => {
    let cancelled = false;
    const queue = LOBBY_ART_ANGLE_KEYS.filter((a) => a !== 'frontal');
    const loadNext = () => {
      if (cancelled) return;
      const angle = queue.shift();
      if (!angle) return;
      const key = `${heroId}:${angle}`;
      const img = new Image();
      img.decoding = 'async';
      img.src = getLobbyArtAngleUrl(heroId, angle);
      const done = () => {
        if (cancelled) return;
        setLoadedAngles((prev) => new Set(prev).add(key));
        loadNext();
      };
      if (typeof img.decode === 'function') {
        img.decode().then(done, loadNext);
      } else {
        img.onload = done;
        img.onerror = loadNext;
      }
    };
    const timer = window.setTimeout(loadNext, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [heroId]);

  const animateTo = (target: number, durationMs = 700) => {
    stopAnim();
    const start = angleRef.current;
    // Caminho mais curto no anel de 12 ângulos.
    let delta = normalizeAnglePosition(target - start);
    if (delta > 6) delta -= 12;
    const startedAt = performance.now();
    const tick = (ts: number) => {
      const t = Math.min(1, (ts - startedAt) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setAngle(start + delta * eased);
      animRef.current = t < 1 ? requestAnimationFrame(tick) : null;
    };
    animRef.current = requestAnimationFrame(tick);
  };

  const spinFullTurn = () => {
    stopAnim();
    const start = angleRef.current;
    const startedAt = performance.now();
    const durationMs = 2400;
    const tick = (ts: number) => {
      const t = Math.min(1, (ts - startedAt) / durationMs);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setAngle(start + 12 * eased);
      animRef.current = t < 1 ? requestAnimationFrame(tick) : null;
    };
    animRef.current = requestAnimationFrame(tick);
  };

  const weights = angleBlendWeights(anglePosition);
  const lowerKey =
    LOBBY_ART_ANGLE_KEYS[Math.floor(normalizeAnglePosition(anglePosition))];

  const viewButtons: Array<{ label: string; target: number }> = [
    { label: 'Frente', target: 0 },
    { label: 'Lado', target: 3 },
    { label: 'Costas', target: 6 },
  ];

  return (
    <div
      data-hero-art-showcase={heroId}
      className={`relative h-full w-full select-none overflow-hidden bg-[#06040B] ${className}`}
    >
      {/* Fundo desfocado da mesma arte: preenche o cartão sem cortar a cena. */}
      <img
        src={getLobbyArtUrl(heroId)}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl"
      />
      {/* Arte frontal inteira: base do giro, sempre por baixo. */}
      <img
        src={getLobbyArtUrl(heroId)}
        alt={hero ? `${hero.name} em arte oficial` : 'Herói em arte oficial'}
        draggable={false}
        className="absolute inset-0 h-full w-full object-contain"
        style={skinFilter ? { filter: skinFilter } : undefined}
      />
      {LOBBY_ART_ANGLE_KEYS.filter((angle) => angle !== 'frontal').map(
        (angle) => {
          const key = `${heroId}:${angle}`;
          if (!loadedAngles.has(key)) return null;
          const rawWeight = weights[angle] ?? 0;
          const weight =
            angle === lowerKey && !('frontal' in weights) && rawWeight > 0
              ? 1
              : rawWeight;
          return (
            <img
              key={key}
              src={getLobbyArtAngleUrl(heroId, angle)}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute inset-0 h-full w-full object-contain"
              style={{ opacity: weight, filter: skinFilter }}
            />
          );
        }
      )}

      {/* Vinheta para os botões lerem sobre a arte. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,4,12,0.55) 0%, transparent 22%, transparent 72%, rgba(6,4,12,0.65) 100%)',
        }}
      />

      {/* Zona de arrasto para girar. */}
      <div
        role="button"
        aria-label={`Arraste para girar ${hero?.name ?? 'o herói'}`}
        className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
        onPointerDown={(e) => {
          stopAnim();
          dragRef.current = { pointerId: e.pointerId, lastX: e.clientX };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== e.pointerId) return;
          const dx = e.clientX - drag.lastX;
          drag.lastX = e.clientX;
          if (dx !== 0) setAngle(applyAngleDragDelta(angleRef.current, dx));
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      />

      {dragon && (
        <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-2 rounded-full border border-amber-400/40 bg-black/55 py-1 pl-1 pr-3 backdrop-blur-sm">
          <img
            src={dragon.dragonImageUrl}
            alt=""
            aria-hidden="true"
            className="h-7 w-7 rounded-full object-cover"
          />
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
            {dragon.dragonName}
          </span>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-3 flex flex-wrap items-center justify-center gap-1.5 px-3">
        <button
          type="button"
          onClick={spinFullTurn}
          className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-amber-400/45 bg-black/55 px-3 text-[11px] font-bold text-amber-100 backdrop-blur-sm cursor-pointer"
        >
          <Rotate3d className="h-3.5 w-3.5 text-amber-300" />
          Girar 360°
        </button>
        {viewButtons.map((view) => (
          <button
            key={view.label}
            type="button"
            onClick={() => animateTo(view.target)}
            className="min-h-[36px] rounded-full border border-white/20 bg-black/55 px-3 text-[11px] font-semibold text-slate-100 backdrop-blur-sm cursor-pointer"
          >
            {view.label}
          </button>
        ))}
      </div>
      <p className="pointer-events-none absolute inset-x-0 bottom-[52px] text-center text-[10px] font-medium text-slate-200/80">
        Arraste para girar
      </p>
    </div>
  );
}
