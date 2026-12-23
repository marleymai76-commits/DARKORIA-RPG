import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Clock, ScrollText, X } from 'lucide-react';
import {
  type ActiveSeasonalEventPayload,
  type EventLocationAssessment,
  type EventThreatScope,
  formatCompactBadgeCountdown,
  formatEventRemainingTime,
  getSeasonalEventPresentation,
  prioritizeEventsForLocation,
} from '../data/globalEventLocations';
import { LOBBY_I18N_PT_PT } from '../data/lobbyI18n';
import { MAX_CONCURRENT_SEASONAL_EVENTS } from '../data/seasonalEventsCatalog';
import type { WorldBiomeId, WorldCoords } from '../types/game';
import { SeasonalEventIcon } from './SeasonalEventIcon';

interface GlobalActiveEventsIndicatorProps {
  activeEvents: ActiveSeasonalEventPayload[];
  serverNowMs: number;
  variant?: 'lobby' | 'gameplay';
  popoverDirection?: 'down' | 'up';
  popoverAlign?: 'left' | 'right';
  compact?: boolean;
  sleekPortrait?: boolean;
  currentCoords?: WorldCoords | null;
  currentBiome?: WorldBiomeId | null;
  onSelectEvent: (event: ActiveSeasonalEventPayload) => void;
  onOpenChronicles: () => void;
}

function getScopePresentation(scope: EventThreatScope): {
  label: string;
  shortLabel: string;
  badgeClass: string;
} {
  if (scope === 'local') {
    return {
      label: 'AMEAÇA LOCAL',
      shortLabel: 'LOCAL',
      badgeClass: 'bg-rose-500/25 border-rose-400/60 text-rose-200',
    };
  }
  if (scope === 'regional') {
    return {
      label: 'AMEAÇA REGIONAL',
      shortLabel: 'REGIONAL',
      badgeClass: 'bg-orange-500/25 border-orange-400/60 text-orange-200',
    };
  }
  return {
    label: 'EVENTO MUNDIAL',
    shortLabel: 'MUNDIAL',
    badgeClass: 'bg-amber-500/20 border-amber-400/55 text-amber-200',
  };
}

function formatAffectedRegionSummary(assessment: EventLocationAssessment): string {
  const { event, scope, targetLocation } = assessment;
  if (targetLocation) {
    if (scope === 'local') {
      return `${targetLocation.mapName} [${targetLocation.coordsKey}] · AQUI`;
    }
    return `${targetLocation.mapName} [${targetLocation.coordsKey}]`;
  }
  return event.regions[0] ?? 'Mundo de Darkoria';
}

export const GlobalActiveEventsIndicator: React.FC<GlobalActiveEventsIndicatorProps> = ({
  activeEvents,
  serverNowMs,
  variant = 'lobby',
  popoverDirection = 'down',
  popoverAlign = 'left',
  compact = false,
  sleekPortrait = false,
  currentCoords = null,
  currentBiome = null,
  onSelectEvent,
  onOpenChronicles,
}) => {
  const [listOpen, setListOpen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Sync second-by-second offset cleanly whenever serverNowMs updates
  useEffect(() => {
    setElapsedSec(0);
    if (variant !== 'gameplay' || activeEvents.length === 0) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [variant, activeEvents.length, serverNowMs]);

  const liveNowMs = serverNowMs + elapsedSec * 1000;

  const prioritized = useMemo(
    () => prioritizeEventsForLocation(activeEvents, currentCoords, currentBiome),
    [activeEvents, currentCoords, currentBiome]
  );

  if (prioritized.length === 0) return null;

  const featuredAssessment = prioritized[0];
  const featured = featuredAssessment.event;
  const featuredScope = getScopePresentation(featuredAssessment.scope);
  const presentation = getSeasonalEventPresentation(featured.id);
  const themeTokens = presentation.tokens;
  const count = prioritized.length;
  const compactTimerText = formatCompactBadgeCountdown(
    featured.runtime.endsAtMs,
    liveNowMs
  );
  const badgeTagText =
    featuredAssessment.scope === 'local'
      ? 'LOCAL'
      : count > 1
        ? `${count} EVENTOS`
        : presentation.hudTag;

  const eventBannerI18n = LOBBY_I18N_PT_PT['lobby.event.banner'];
  const chroniclesI18n = LOBBY_I18N_PT_PT['lobby.event.chronicles'];

  const handlePrimaryClick = () => {
    if (count === 1) {
      onSelectEvent(featured);
    } else {
      setListOpen((v) => !v);
    }
  };

  return (
    <div
      className={`relative pointer-events-auto z-30 ${
        variant === 'gameplay' ? 'w-auto shrink-0' : 'w-full sm:w-auto max-w-full min-w-0'
      }`}
    >
      {variant === 'gameplay' ? (
        <button
          type="button"
          onClick={handlePrimaryClick}
          data-testid="gameplay-active-event-indicator"
          aria-label={
            count === 1
              ? `${featuredScope.label}: ${featured.name}. Toque para detalhes.`
              : `${count} eventos ativos no mundo (${featured.name}). Toque para abrir lista.`
          }
          title={`${featuredScope.label}: ${featured.name}`}
          style={{
            borderColor:
              featuredAssessment.scope === 'local'
                ? 'rgba(251, 113, 133, 0.85)'
                : themeTokens.border,
            boxShadow: `0 6px 18px rgba(0, 0, 0, 0.62), 0 0 14px ${themeTokens.glow}`,
          }}
          className={`static flex flex-col items-center border-[1.5px] bg-[#0F0C18]/92 text-white cursor-pointer transition-transform duration-150 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D061] ${
            sleekPortrait
              ? 'w-auto min-w-[78px] rounded-[12px] gap-[3px] px-[7px] py-[4px]'
              : compact
                ? 'w-auto min-w-[82px] rounded-[14px] gap-[3px] px-[8px] py-[4.5px]'
                : 'w-auto min-w-[90px] rounded-[14px] gap-[4px] px-[9px] py-[5px]'
          }`}
        >
          <span
            className={`font-extrabold tracking-[0.04em] uppercase leading-none rounded-full whitespace-nowrap ${
              sleekPortrait
                ? 'text-[8.5px] px-[5px] py-[1.5px]'
                : 'text-[9px] px-[6px] py-[1.5px]'
            }`}
            style={{
              backgroundColor:
                featuredAssessment.scope === 'local'
                  ? 'rgba(244, 63, 94, 0.24)'
                  : themeTokens.pillBg,
              color:
                featuredAssessment.scope === 'local'
                  ? '#FECDD3'
                  : themeTokens.pillText,
            }}
          >
            {badgeTagText}
          </span>

          <div
            className={`rounded-full grid place-items-center border-[1.5px] shrink-0 ${
              sleekPortrait
                ? 'w-[26px] h-[26px]'
                : compact
                  ? 'w-[30px] h-[30px]'
                  : 'w-[36px] h-[36px]'
            }`}
            style={{
              background: themeTokens.orbBg,
              borderColor: themeTokens.accent,
              boxShadow: `inset 0 0 10px rgba(255, 255, 255, 0.18), 0 0 10px ${themeTokens.glow}`,
            }}
          >
            <SeasonalEventIcon
              eventId={featured.id}
              size={sleekPortrait ? 13 : compact ? 15 : 18}
            />
          </div>

          <span
            className={`font-extrabold tabular-nums leading-none text-white bg-black/75 border border-white/12 rounded-md whitespace-nowrap ${
              sleekPortrait
                ? 'text-[9.5px] px-[5px] py-[2px]'
                : 'text-[10px] px-[6px] py-[2px]'
            }`}
          >
            {compactTimerText}
          </span>
        </button>
      ) : (
        <div className="w-full sm:w-auto max-w-full min-w-0 flex sm:inline-flex items-center justify-between gap-0.5 rounded-lg border border-amber-400/45 bg-[#100b1b]/82 shadow-[0_6px_18px_rgba(0,0,0,0.58)] backdrop-blur-md">
          <button
            type="button"
            onClick={handlePrimaryClick}
            data-i18n-key={eventBannerI18n.key}
            title={
              count === 1
                ? `${featured.name} — ${eventBannerI18n.tooltip}`
                : `${count} eventos ativos — Listar eventos`
            }
            aria-label={
              count === 1
                ? `${featuredScope.label}: ${featured.name}. ${eventBannerI18n.ariaLabel}`
                : `${count} eventos ativos no mundo. Toque para listar.`
            }
            className="min-h-[38px] flex-1 min-w-0 px-2 sm:px-2.5 py-1 flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer hover:bg-white/5 transition-colors rounded-l-lg overflow-hidden"
          >
            <span
              className="relative flex items-center justify-center shrink-0"
              style={{ filter: `drop-shadow(0 0 6px ${featured.accentColor}88)` }}
            >
              <SeasonalEventIcon eventId={featured.id} size={15} />
            </span>

            <div className="min-w-0 flex items-center gap-1 sm:gap-1.5 flex-1 overflow-hidden">
              <span className="text-[8.5px] sm:text-[9px] font-extrabold uppercase tracking-wider text-amber-300 leading-none shrink-0">
                {count > 1 ? `${count} Eventos` : featuredScope.label}
              </span>
              <span className="text-amber-300/40 text-[10px] leading-none shrink-0" aria-hidden="true">
                ·
              </span>
              <span className="font-display font-bold text-slate-100 truncate leading-tight text-[10.5px] sm:text-xs min-w-0">
                {featured.name}
              </span>
              {count > 1 ? (
                <ChevronDown
                  className={`w-3.5 h-3.5 text-amber-200 shrink-0 transition-transform ${
                    listOpen ? 'rotate-180' : ''
                  }`}
                />
              ) : (
                <span className="hidden sm:inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-amber-200/80 shrink-0 ml-0.5">
                  {eventBannerI18n.shortLabel}
                  <ChevronRight className="w-3 h-3" />
                </span>
              )}
            </div>
          </button>

          <span className="w-px h-5 bg-white/15 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenChronicles}
            data-i18n-key={chroniclesI18n.key}
            title={chroniclesI18n.tooltip}
            aria-label={chroniclesI18n.ariaLabel}
            className="min-h-[38px] px-2 sm:px-2.5 flex items-center justify-center gap-1 text-amber-200 hover:text-white hover:bg-white/10 rounded-r-lg cursor-pointer transition-colors shrink-0 whitespace-nowrap"
          >
            <ScrollText className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wide">
              {chroniclesI18n.label}
            </span>
          </button>
        </div>
      )}

      {/* Multi-event picker popover */}
      {listOpen && count > 1 && (
        <div
          className={`absolute w-72 sm:w-80 max-w-[calc(100vw-24px)] rounded-xl border border-amber-500/45 bg-[#0F0B1A]/98 shadow-2xl p-2.5 z-50 space-y-2 ${
            popoverAlign === 'right' ? 'right-0' : 'left-0'
          } ${popoverDirection === 'up' ? 'bottom-full mb-1.5' : 'mt-1.5'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-1 pb-1 border-b border-white/10">
            <span className="text-[11px] font-bold text-amber-200">
              Eventos Mundiais ({count}/{MAX_CONCURRENT_SEASONAL_EVENTS})
            </span>
            <button
              type="button"
              onClick={() => setListOpen(false)}
              className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md text-slate-400 hover:text-white cursor-pointer"
              aria-label="Fechar lista de eventos"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {prioritized.map((item) => {
              const ev = item.event;
              const scopeUi = getScopePresentation(item.scope);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setListOpen(false);
                    onSelectEvent(ev);
                  }}
                  className="w-full min-h-[44px] flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-[#171128] hover:bg-[#22193A] border border-white/10 text-left cursor-pointer transition-colors"
                >
                  <SeasonalEventIcon eventId={ev.id} size={20} className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-amber-100 truncate">
                        {ev.name}
                      </span>
                      <span
                        className={`px-1 py-0.5 rounded border text-[8px] font-bold shrink-0 ${scopeUi.badgeClass}`}
                      >
                        {scopeUi.shortLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
                      <Clock className="w-2.5 h-2.5 shrink-0" />
                      <span>{formatEventRemainingTime(ev.runtime.endsAtMs, liveNowMs)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{formatAffectedRegionSummary(item)}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setListOpen(false);
              onOpenChronicles();
            }}
            className="w-full min-h-[38px] rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ScrollText className="w-3.5 h-3.5" />
            Abrir Crônicas das Ameaças
          </button>
        </div>
      )}
    </div>
  );
};
