import React from 'react';
import { Calendar, Clock, Gem, MapPin, ScrollText, Swords, Trophy, X } from 'lucide-react';
import {
  type ActiveSeasonalEventPayload,
  type EventMapLocation,
  buildLocationsForSeasonalEvent,
  formatEventDatePtBr,
  formatEventRemainingTime,
  getSeasonalEventPresentation,
} from '../data/globalEventLocations';
import { SeasonalEventIcon } from './SeasonalEventIcon';

interface SeasonalEventDetailsModalProps {
  event: ActiveSeasonalEventPayload | null;
  serverNowMs: number;
  isAdminPreview?: boolean;
  onClose: () => void;
  onLocateOnMap: (event: ActiveSeasonalEventPayload, primaryLocation: EventMapLocation | null) => void;
  onParticipate?: (event: ActiveSeasonalEventPayload, primaryLocation: EventMapLocation | null) => void;
  onOpenChronicles?: () => void;
  onOpenEventTreasures?: () => void;
}

export const SeasonalEventDetailsModal: React.FC<SeasonalEventDetailsModalProps> = ({
  event,
  serverNowMs,
  isAdminPreview = false,
  onClose,
  onLocateOnMap,
  onParticipate,
  onOpenChronicles,
  onOpenEventTreasures,
}) => {
  if (!event) return null;

  const locations = buildLocationsForSeasonalEvent(event);
  const primaryLoc = locations[0] ?? null;
  const presentation = getSeasonalEventPresentation(event.id);
  const tokens = presentation.tokens;
  const description = event.runtime.customDescription?.trim() || event.description;
  const remaining = formatEventRemainingTime(event.runtime.endsAtMs, serverNowMs);
  const status = event.runtime.status ?? 'inactive';

  const statusLabel = isAdminPreview
    ? 'PRÉVIA DO ADMIN'
    : status === 'active'
      ? '● EVENTO ATIVO'
      : status === 'scheduled'
        ? 'PROGRAMADO'
        : 'INATIVO';

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-[#06050A]/80 backdrop-blur-[6px] sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dk-event-title"
    >
      <div
        className="w-full sm:max-w-[440px] max-h-[92dvh] flex flex-col rounded-t-[22px] sm:rounded-[20px] border-[1.5px] text-[#F3EFFA] overflow-hidden"
        style={{
          background: `linear-gradient(180deg, ${tokens.bgTop} 0%, #130F1C 100%)`,
          borderColor: tokens.border,
          boxShadow: `0 22px 55px rgba(0, 0, 0, 0.85), 0 0 32px ${tokens.glow}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho temático elemental */}
        <div
          className="px-5 pt-5 pb-4 border-b border-white/10 shrink-0"
          style={{
            background: `radial-gradient(circle at top right, ${tokens.glow}, transparent 68%)`,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
                <span
                  className={`text-[11px] font-extrabold tracking-[0.05em] uppercase px-2.5 py-0.5 rounded-full border ${
                    isAdminPreview
                      ? 'text-amber-300 bg-amber-500/15 border-amber-400/35'
                      : status === 'active'
                        ? 'text-emerald-400 bg-emerald-500/15 border-emerald-400/35'
                        : 'text-sky-300 bg-sky-500/15 border-sky-400/35'
                  }`}
                >
                  {statusLabel}
                </span>

                <span
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border truncate max-w-[230px]"
                  style={{
                    color: tokens.pillText,
                    backgroundColor: tokens.pillBg,
                    borderColor: tokens.border,
                  }}
                >
                  {event.regions.join(' · ')}
                </span>
              </div>

              <div className="flex items-center gap-3 mb-2">
                <div
                  className="w-11 h-11 rounded-full grid place-items-center border-[1.5px] shrink-0"
                  style={{
                    background: tokens.orbBg,
                    borderColor: tokens.accent,
                    boxShadow: `inset 0 0 10px rgba(255,255,255,0.18), 0 0 12px ${tokens.glow}`,
                  }}
                >
                  <SeasonalEventIcon eventId={event.id} size={22} />
                </div>
                <h2
                  id="dk-event-title"
                  className="font-display text-[20px] sm:text-[21px] font-extrabold uppercase tracking-[0.04em] leading-tight"
                  style={{
                    color: tokens.accent,
                    textShadow: `0 2px 14px ${tokens.glow}`,
                  }}
                >
                  {event.name}
                </h2>
              </div>

              <p className="text-[13.5px] leading-relaxed text-[#D8D0E5]">{description}</p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-black/45 border border-white/15 flex items-center justify-center text-slate-200 hover:bg-white/15 cursor-pointer shrink-0"
              aria-label="Fechar detalhes do evento"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Corpo organizado em blocos */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Atividades */}
          <div>
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A99BC2] mb-2">
              <Swords className="w-3.5 h-3.5" style={{ color: tokens.accent }} />
              Atividades do Evento
            </span>
            <div className="flex flex-wrap gap-[7px]">
              {event.activities.map((act) => (
                <span
                  key={act}
                  className="text-xs font-semibold text-slate-50 bg-white/[0.06] border border-white/12 px-2.5 py-1.5 rounded-[10px]"
                >
                  {act}
                </span>
              ))}
            </div>
          </div>

          {/* Recompensas */}
          <div>
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A99BC2] mb-2">
              <Trophy className="w-3.5 h-3.5" style={{ color: tokens.accent }} />
              Recompensas em Destaque
            </span>
            <div className="grid grid-cols-2 gap-2">
              {event.rewardsSummary.map((rew) => (
                <div
                  key={rew}
                  className="flex items-center gap-2 text-[12.5px] font-semibold px-2.5 py-2 rounded-[10px] border text-white"
                  style={{
                    backgroundColor: tokens.pillBg,
                    borderColor: tokens.border,
                  }}
                >
                  <Trophy className="w-3.5 h-3.5 shrink-0" style={{ color: tokens.accent }} />
                  <span className="truncate">{rew}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11.5px] text-[#9488AB] italic">
              * Este evento não concede ovos ou dragões.
            </p>
          </div>

          {/* Cronograma e Setores 7×7 (modo jogador ativo) */}
          {!isAdminPreview && (
            <>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-xl bg-black/30 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3" style={{ color: tokens.accent }} /> Início
                  </div>
                  <div className="font-mono-num font-semibold text-slate-100 mt-0.5 truncate">
                    {formatEventDatePtBr(event.runtime.startedAtMs)}
                  </div>
                </div>
                <div className="rounded-xl bg-black/30 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-rose-300" /> Fim
                  </div>
                  <div className="font-mono-num font-semibold text-slate-100 mt-0.5 truncate">
                    {formatEventDatePtBr(event.runtime.endsAtMs)}
                  </div>
                </div>
                <div className="rounded-xl bg-black/30 border border-emerald-500/35 p-2.5">
                  <div className="text-[10px] text-emerald-300 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Restante
                  </div>
                  <div className="font-mono-num font-bold text-emerald-200 mt-0.5 truncate">
                    {remaining}
                  </div>
                </div>
              </div>

              {locations.length > 0 && (
                <div>
                  <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A99BC2] mb-2">
                    <MapPin className="w-3.5 h-3.5" style={{ color: tokens.accent }} />
                    Setores 7×7 Afetados ({locations.length})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {locations.map((loc) => (
                      <button
                        key={loc.coordsKey}
                        type="button"
                        onClick={() => onLocateOnMap(event, loc)}
                        className="min-h-[40px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-left cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {loc.mapName}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            [{loc.coordsKey}] · Nv. {loc.levelRange[0]}–{loc.levelRange[1]}
                          </div>
                        </div>
                        <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: tokens.accent }} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Rodapé com ação */}
        <div className="px-5 pt-2 pb-5 border-t border-white/10 bg-black/25 flex flex-wrap items-center gap-2.5 shrink-0">
          {isAdminPreview ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl font-extrabold text-[13.5px] cursor-pointer active:scale-[0.98] transition"
              style={{
                color: tokens.btnText,
                background: `linear-gradient(135deg, ${tokens.accent} 0%, ${tokens.accentStrong} 100%)`,
                boxShadow: `0 6px 18px ${tokens.glow}`,
              }}
            >
              Fechar Prévia
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] px-3 py-2.5 rounded-xl text-[13.5px] font-bold text-[#E2D9F3] bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 cursor-pointer transition-colors"
              >
                Fechar
              </button>

              {onOpenChronicles && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenChronicles();
                  }}
                  aria-label="Abrir Crônicas das Ameaças"
                  title="Crônicas das Ameaças"
                  className="min-h-[44px] px-3 py-2.5 rounded-xl text-xs font-semibold text-[#E2D9F3] bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ScrollText className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Crônicas</span>
                </button>
              )}

              {onOpenEventTreasures && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEventTreasures();
                  }}
                  aria-label="Tesouro dos Eventos"
                  title="Cosméticos e Coleções Comemorativas de Eventos"
                  className="min-h-[44px] px-3 py-2.5 rounded-xl text-xs font-bold text-sky-200 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Gem className="w-4 h-4 text-sky-300 shrink-0" />
                  <span className="hidden sm:inline">Tesouro</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onParticipate ? onParticipate(event, primaryLoc) : onLocateOnMap(event, primaryLoc)
                }
                className="flex-[1.4] min-h-[44px] px-4 py-2.5 rounded-xl font-extrabold text-[13.5px] cursor-pointer active:scale-[0.98] transition whitespace-nowrap"
                style={{
                  color: tokens.btnText,
                  background: `linear-gradient(135deg, ${tokens.accent} 0%, ${tokens.accentStrong} 100%)`,
                  boxShadow: `0 6px 18px ${tokens.glow}`,
                }}
              >
                {presentation.actionLabel}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
