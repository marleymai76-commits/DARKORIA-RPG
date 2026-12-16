import { useCallback, useEffect, useRef, useState } from 'react';
import { BellOff, Lightbulb, Sparkles, X } from 'lucide-react';
import {
  type GameNoticeItem,
  type NoticeKind,
} from '../data/tipsAndEvents';

const TOAST_DURATION_MS = 8000;
const TOAST_FADE_MS = 250;

interface TipsAndEventsToastProps {
  notice: GameNoticeItem | null;
  onDismiss: () => void;
  onMuteKind: (kind: NoticeKind) => void;
}

/**
 * Aviso discreto e não intrusivo (não bloqueia toques no joystick, câmera ou botões de combate).
 * Fecha automaticamente em 8 segundos com fade-out ou manualmente pelo botão × (mín. 28x28px).
 */
export function TipsAndEventsToast({
  notice,
  onDismiss,
  onMuteKind,
}: TipsAndEventsToastProps) {
  const [closing, setClosing] = useState(false);
  const startedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const triggerClose = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    setClosing(true);
    fadeTimerRef.current = window.setTimeout(() => {
      onDismissRef.current();
    }, TOAST_FADE_MS);
  }, []);

  useEffect(() => {
    if (!notice) return;
    startedRef.current = false;
    setClosing(false);
    const timer = window.setTimeout(triggerClose, TOAST_DURATION_MS);
    return () => {
      window.clearTimeout(timer);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, [notice, triggerClose]);

  if (!notice) return null;

  const isTip = notice.kind === 'tip';

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[55] flex justify-center px-3"
      style={{ top: 'max(86px, calc(86px + env(safe-area-inset-top, 0px)))' }}
      role="status"
      aria-live="polite"
    >
      <div
        className={`relative pointer-events-auto max-w-[300px] sm:max-w-xs w-full rounded-lg border px-2.5 pr-9 py-2 shadow-[0_8px_22px_rgba(0,0,0,0.78)] flex items-start gap-2 transition-all [transition-duration:250ms] ${
          closing ? 'opacity-0 -translate-y-1' : 'opacity-100 translate-y-0'
        } ${
          isTip
            ? 'bg-[#120D1F]/95 border-sky-400/40'
            : 'bg-[#1A1121]/95 border-amber-400/50'
        }`}
      >
        <div
          className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
            isTip
              ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
              : 'bg-amber-500/15 border-amber-400/45 text-amber-300'
          }`}
        >
          {isTip ? <Lightbulb className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <span
              className={`text-[8px] font-bold uppercase tracking-wider px-1 py-0.5 rounded leading-none ${
                isTip
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'bg-amber-500/20 text-amber-200'
              }`}
            >
              {isTip ? 'Dica' : 'Evento'}
            </span>
            <span className="font-display text-[10px] font-bold text-slate-100 truncate">
              {notice.title}
            </span>
          </div>
          <p className="text-[10px] text-slate-300 leading-snug line-clamp-2">
            {notice.message}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMuteKind(notice.kind);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="text-[9px] font-semibold text-slate-400 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
            title={`Desligar notificações de ${isTip ? 'dicas' : 'eventos'}`}
          >
            <BellOff className="w-2.5 h-2.5" />
            <span>Desligar {isTip ? 'dicas' : 'eventos'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerClose();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute top-1 right-1 z-50 min-w-[28px] min-h-[28px] w-7 h-7 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/25 active:scale-90 text-slate-200 hover:text-white cursor-pointer"
          aria-label="Fechar aviso"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
