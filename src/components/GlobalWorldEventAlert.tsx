import React, { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import type { ActiveSeasonalEventPayload } from '../data/globalEventLocations';
import { SeasonalEventIcon } from './SeasonalEventIcon';

interface GlobalWorldEventAlertProps {
  event: ActiveSeasonalEventPayload | null;
  onViewEvent: (event: ActiveSeasonalEventPayload) => void;
  onDismiss: (occurrenceId?: string | null) => void;
}

const ALERT_AUTO_HIDE_MS = 10_000;

export const GlobalWorldEventAlert: React.FC<GlobalWorldEventAlertProps> = ({
  event,
  onViewEvent,
  onDismiss,
}) => {
  const [closing, setClosing] = useState(false);

  const occurrenceId = event?.runtime.currentOccurrenceId ?? event?.id ?? null;

  useEffect(() => {
    if (!event) return;
    setClosing(false);
    const timer = window.setTimeout(() => {
      setClosing(true);
      window.setTimeout(() => onDismiss(occurrenceId), 240);
    }, ALERT_AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [occurrenceId]);

  if (!event) return null;

  const description = event.runtime.customDescription?.trim() || event.description;

  const handleClose = (e?: React.MouseEvent | React.PointerEvent) => {
    e?.stopPropagation();
    setClosing(true);
    window.setTimeout(() => onDismiss(occurrenceId), 200);
  };

  return (
    <div className="pointer-events-none fixed top-3 inset-x-0 z-[95] flex justify-center px-3">
      <div
        role="alert"
        className={`pointer-events-auto relative w-full max-w-lg rounded-2xl border-2 bg-gradient-to-b from-[#1E142C]/98 via-[#120C1E]/98 to-[#0B0812]/98 p-3.5 pr-11 shadow-[0_14px_38px_rgba(0,0,0,0.8)] transition-all duration-200 ${
          closing ? 'opacity-0 -translate-y-2' : 'opacity-100 translate-y-0'
        }`}
        style={{ borderColor: `${event.accentColor}CC` }}
      >
        <button
          type="button"
          onClick={handleClose}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Fechar alerta de evento mundial"
          className="absolute top-2 right-2 z-50 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-black/60 border border-white/20 text-slate-200 hover:bg-white/20 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 bg-[#0A0712]"
            style={{
              borderColor: `${event.accentColor}88`,
              boxShadow: `0 0 18px ${event.accentColor}44`,
            }}
          >
            <SeasonalEventIcon eventId={event.id} size={24} />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
              EVENTO MUNDIAL INICIADO!
            </div>
            <h3 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-white truncate">
              {event.name}
            </h3>
            <p className="text-xs text-slate-300 leading-snug line-clamp-2">{description}</p>

            <div className="pt-1.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(occurrenceId);
                  onViewEvent(event);
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
                Ver Evento
              </button>
              <span className="text-[11px] text-slate-400 truncate">
                {event.regions.join(' · ')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
