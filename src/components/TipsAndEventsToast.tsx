import { useEffect } from 'react';
import { BellOff, Lightbulb, Sparkles, X } from 'lucide-react';
import {
  type GameNoticeItem,
  NOTICE_AUTO_DISMISS_MS,
  type NoticeKind,
} from '../data/tipsAndEvents';

interface TipsAndEventsToastProps {
  notice: GameNoticeItem | null;
  onDismiss: () => void;
  onMuteKind: (kind: NoticeKind) => void;
}

/**
 * Aviso discreto e não intrusivo (não bloqueia toques no joystick, câmera ou botões de combate).
 * Posicionado no topo central com espaço seguro no mobile.
 */
export function TipsAndEventsToast({
  notice,
  onDismiss,
  onMuteKind,
}: TipsAndEventsToastProps) {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(onDismiss, NOTICE_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [notice, onDismiss]);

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
        className={`pointer-events-auto max-w-[300px] sm:max-w-xs w-full rounded-lg border px-2.5 py-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.78)] flex items-start gap-2 animate-darkoria-panel-in ${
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
            onClick={() => onMuteKind(notice.kind)}
            className="text-[9px] font-semibold text-slate-400 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
            title={`Desligar notificações de ${isTip ? 'dicas' : 'eventos'}`}
          >
            <BellOff className="w-2.5 h-2.5" />
            <span>Desligar {isTip ? 'dicas' : 'eventos'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          aria-label="Fechar aviso"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
