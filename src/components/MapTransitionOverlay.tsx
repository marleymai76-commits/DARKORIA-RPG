import { useEffect, useRef, useState } from 'react';
import { Compass, Lightbulb } from 'lucide-react';
import { WORLD_BIOME_META } from '../data/worldMap';
import type { GameNoticeItem } from '../data/tipsAndEvents';
import type { WorldMapTile } from '../types/game';

export interface MapTransitionState {
  id: number;
  tile: WorldMapTile;
  tip: GameNoticeItem;
}

interface MapTransitionOverlayProps {
  transition: MapTransitionState | null;
  minDisplayMs?: number;
  tapGuardMs?: number;
  onComplete: () => void;
}

const DEFAULT_MIN_DISPLAY_MS = 7000;
const DEFAULT_TAP_GUARD_MS = 450;
const FADE_OUT_MS = 280;

/**
 * Tela preta de transição entre setores do Mundo Aberto.
 * Garante tempo mínimo de leitura da dica (7s por padrão) com barra de progresso suave
 * e permite avançar ao tocar na tela assim que o mapa estiver carregado.
 */
export function MapTransitionOverlay({
  transition,
  minDisplayMs = DEFAULT_MIN_DISPLAY_MS,
  tapGuardMs = DEFAULT_TAP_GUARD_MS,
  onComplete,
}: MapTransitionOverlayProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);
  const closingRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const canDismissByTap = elapsedMs >= tapGuardMs && !fadingOut;
  const progressPct = Math.min(100, (elapsedMs / Math.max(1000, minDisplayMs)) * 100);

  const triggerClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => {
      onCompleteRef.current();
    }, FADE_OUT_MS);
  };

  useEffect(() => {
    if (!transition) return;
    closingRef.current = false;
    setFadingOut(false);
    setElapsedMs(0);

    const startTime = performance.now();
    const tickId = window.setInterval(() => {
      const next = performance.now() - startTime;
      setElapsedMs(next);
      if (next >= minDisplayMs) {
        window.clearInterval(tickId);
        triggerClose();
      }
    }, 50);

    return () => {
      window.clearInterval(tickId);
    };
  }, [transition?.id, minDisplayMs]);

  if (!transition) return null;

  const biomeMeta = WORLD_BIOME_META[transition.tile.biome];
  const accentColor = biomeMeta?.color ?? '#d4af37';

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={`Carregando ${transition.tile.name}`}
      onClick={() => {
        if (canDismissByTap) {
          triggerClose();
        }
      }}
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-between px-6 py-10 text-center select-none transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100 cursor-pointer'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 38%, rgba(28, 20, 44, 0.96) 0%, rgba(9, 7, 14, 0.99) 55%, rgba(4, 3, 7, 1) 100%)',
        paddingTop: 'max(40px, calc(32px + env(safe-area-inset-top, 0px)))',
        paddingBottom: 'max(36px, calc(28px + env(safe-area-inset-bottom, 0px)))',
      }}
    >
      {/* Topo: Nome do setor e coordenadas */}
      <div className="flex flex-col items-center gap-2 max-w-md">
        <div
          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]"
          style={{
            borderColor: `${accentColor}66`,
            backgroundColor: 'rgba(10, 8, 16, 0.72)',
            color: accentColor,
          }}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>{biomeMeta?.shortLabel ?? 'Mundo Aberto'}</span>
          <span className="opacity-65">
            [{transition.tile.coords.x}, {transition.tile.coords.y}]
          </span>
        </div>

        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-amber-100 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          {transition.tile.name}
        </h2>
      </div>

      {/* Centro: Dica em destaque para leitura confortável */}
      <div className="w-full max-w-md rounded-2xl border border-amber-400/35 bg-[#0D0A16]/90 px-5 py-5 shadow-[0_14px_40px_rgba(0,0,0,0.75)] flex flex-col items-center gap-3">
        <div className="inline-flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-[0.2em]">
          <Lightbulb className="w-4 h-4" />
          <span>Dica de Darkoria</span>
        </div>

        <h3 className="font-display text-base sm:text-lg font-bold text-slate-50 leading-snug">
          {transition.tip.title}
        </h3>

        <p className="text-sm sm:text-[15px] text-slate-200/90 leading-relaxed">
          {transition.tip.message}
        </p>
      </div>

      {/* Base: Barra de leitura e indicação de toque para continuar */}
      <div className="w-full max-w-xs flex flex-col items-center gap-2.5">
        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden border border-amber-400/25">
          <div
            className="h-full rounded-full transition-[width] duration-75"
            style={{
              width: `${progressPct}%`,
              background: `linear-gradient(90deg, ${accentColor}, #f5d37a)`,
            }}
          />
        </div>

        <p className="text-xs font-medium tracking-wide text-amber-100/80">
          {canDismissByTap
            ? 'Toque na tela para continuar'
            : 'Preparando o setor...'}
        </p>
      </div>
    </div>
  );
}
