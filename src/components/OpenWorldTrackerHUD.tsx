import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Compass,
  Navigation2,
  ScrollText,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  DynamicSectorEventDef,
  SectorBiomeHazardInfo,
  TrackedObjectiveInfo,
} from '../data/worldQuestsAndEvents';
import type { ActiveBlessingBuff } from '../types/game';
import type { GuideArrow } from '../data/nextStepGuide';

const HUD_CARD_AUTO_HIDE_MS = 8000;
const HUD_CARD_FADE_MS = 250;

interface AutoDismissHudSlotProps {
  cardId: string;
  onDismiss: (id: string) => void;
  /** Objetivo da missão nunca some sozinho (fechamento T2). */
  persistent?: boolean;
  children: React.ReactNode;
}

const AutoDismissHudSlot: React.FC<AutoDismissHudSlotProps> = ({
  cardId,
  onDismiss,
  persistent = false,
  children,
}) => {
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
      onDismissRef.current(cardId);
    }, HUD_CARD_FADE_MS);
  }, [cardId]);

  useEffect(() => {
    startedRef.current = false;
    setClosing(false);
    if (persistent) return;
    const autoTimer = window.setTimeout(triggerClose, HUD_CARD_AUTO_HIDE_MS);
    return () => {
      window.clearTimeout(autoTimer);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, [cardId, triggerClose, persistent]);

  return (
    <div
      className={`relative pointer-events-auto transition-all [transition-duration:250ms] ${
        closing ? 'opacity-0 -translate-x-2 pointer-events-none' : 'opacity-100 translate-x-0'
      } w-fit max-w-full`}
    >
      {children}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          triggerClose();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label="Fechar aviso"
        className="pointer-events-auto absolute -top-1.5 -right-1.5 z-50 min-w-[28px] min-h-[28px] w-7 h-7 flex items-center justify-center rounded-full bg-black/85 border border-white/25 text-gray-200 hover:bg-white/25 hover:text-white active:scale-90 shadow-md cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

interface OpenWorldTrackerHUDProps {
  trackedObjective: TrackedObjectiveInfo | null;
  biomeHazard: SectorBiomeHazardInfo | null;
  activeEvent: DynamicSectorEventDef | null;
  eventTimerSec: number;
  activeBlessing?: ActiveBlessingBuff | null;
  blizzardImmune?: boolean;
  isInCombat?: boolean;
  /** Guia Visível: seta para o lugar novo do dia (sempre visível no mundo). */
  dailyGuideArrow?: GuideArrow | null;
  /** Bússola do Pergaminho de Rastreio ativa neste mapa. */
  trackingCompass?: {
    eggName: string;
    direction: string;
    distMeters: number;
    secondsLeft: number;
  } | null;
  onOpenQuestAction?: () => void;
  onInteractEvent?: () => void;
  onOpenWorldMap?: () => void;
}

export const OpenWorldTrackerHUD: React.FC<OpenWorldTrackerHUDProps> = ({
  trackedObjective,
  biomeHazard,
  activeEvent,
  eventTimerSec,
  activeBlessing,
  blizzardImmune,
  isInCombat = false,
  dailyGuideArrow,
  trackingCompass,
  onOpenQuestAction,
  onInteractEvent,
  onOpenWorldMap,
}) => {
  const [questExpanded, setQuestExpanded] = useState(false);
  const [eventExpanded, setEventExpanded] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Record<string, true>>({});

  const dismissCard = useCallback((id: string) => {
    setDismissedIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const hasBlessing = Boolean(activeBlessing && activeBlessing.expiresAt > Date.now());
  const blessingMinsLeft = hasBlessing
    ? Math.max(1, Math.ceil((activeBlessing!.expiresAt - Date.now()) / 60000))
    : 0;

  const questCardId = trackedObjective
    ? `quest:${trackedObjective.questTitle}:${trackedObjective.objectiveLabel}`
    : null;
  const hazardCardId = biomeHazard ? `hazard:${biomeHazard.kind}:${biomeHazard.label}` : null;
  const eventCardId = activeEvent
    ? `event:${activeEvent.title}:${activeEvent.actionLabel}`
    : null;
  const blessingCardId = hasBlessing
    ? `blessing:${activeBlessing!.label}:${activeBlessing!.expiresAt}`
    : null;

  const showQuest = Boolean(trackedObjective && questCardId && !dismissedIds[questCardId]);
  const showHazard = Boolean(biomeHazard && hazardCardId && !dismissedIds[hazardCardId]);
  const showEvent = Boolean(activeEvent && eventCardId && !dismissedIds[eventCardId]);
  const showBlessing = Boolean(hasBlessing && blessingCardId && !dismissedIds[blessingCardId]);

  if (!showQuest && !showHazard && !showEvent && !showBlessing && !dailyGuideArrow && !trackingCompass) {
    return null;
  }

  const showQuestCompact = isInCombat && !questExpanded;
  const showEventCompact = isInCombat && !eventExpanded;

  return (
    <div className="pointer-events-none flex flex-col gap-[8px] w-full max-w-full">
      {/* Guia Visível no mundo: seta + distância até o lugar novo do dia.
          Tocar abre o mapa com o marcador. Não some sozinho. */}
      {dailyGuideArrow && (
        <button
          type="button"
          onClick={onOpenWorldMap}
          aria-label={`Guia de hoje: ${dailyGuideArrow.label}. Abrir mapa`}
          className="pointer-events-auto flex w-fit max-w-full items-center gap-1.5 rounded-full border border-amber-400/60 bg-[#171126]/92 px-2.5 py-1.5 text-left shadow-md cursor-pointer"
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/25 border border-amber-300/60" aria-hidden="true">
            {dailyGuideArrow.arrived ? (
              <Sparkles className="w-3 h-3 text-amber-200" />
            ) : (
              <Navigation2
                className="w-3 h-3 text-amber-200 transition-transform duration-300"
                style={{ transform: `rotate(${dailyGuideArrow.rotationDeg}deg)` }}
              />
            )}
          </span>
          <span className={`truncate text-[10.5px] font-extrabold text-amber-100 ${isInCombat ? 'max-w-[130px]' : ''}`}>
            Hoje: {dailyGuideArrow.label}
          </span>
        </button>
      )}

      {/* Pergaminho de Rastreio: direção e distância do ninho neste mapa. */}
      {trackingCompass && (
        <div
          role="status"
          aria-label={`Bússola de rastreio: ${trackingCompass.eggName} a ${trackingCompass.distMeters} metros para ${trackingCompass.direction}, ${trackingCompass.secondsLeft} segundos restantes`}
          className="pointer-events-auto flex w-fit max-w-full items-center gap-1.5 rounded-full border border-sky-400/60 bg-[#0B1626]/92 px-2.5 py-1.5 shadow-md"
        >
          <Compass className="w-3.5 h-3.5 shrink-0 text-sky-300" aria-hidden="true" />
          <span className="truncate text-[10.5px] font-extrabold text-sky-100">
            {trackingCompass.eggName}: {trackingCompass.distMeters}m · {trackingCompass.direction} · {trackingCompass.secondsLeft}s
          </span>
        </div>
      )}

      {/* Active Side Quest / Clue Compass Tracker */}
      {showQuest && trackedObjective && questCardId && (
        <AutoDismissHudSlot cardId={questCardId} onDismiss={dismissCard} persistent>
          {showQuestCompact ? (
            <button
              type="button"
              onClick={() => setQuestExpanded(true)}
              className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-[#0b0914]/88 hover:bg-[#131024]/95 px-2.5 pr-7 py-1.5 text-left shadow-md transition cursor-pointer w-fit max-w-full"
              aria-label="Expandir pista ou missão ativa"
            >
              <ChevronRight className="w-3 h-3 text-amber-300 shrink-0" />
              <Sparkles
                className="w-3 h-3 shrink-0"
                style={{ color: trackedObjective.accentColor }}
              />
              <span className="text-[10px] font-bold text-amber-200 truncate">
                {trackedObjective.questTitle}
              </span>
              <span className="font-mono-num text-[9px] text-zinc-400 shrink-0">
                {trackedObjective.inCurrentSector
                  ? 'AQUI'
                  : `${trackedObjective.distance}s`}
              </span>
            </button>
          ) : (
            <div className="pointer-events-auto rounded-lg border border-amber-500/40 bg-[#0b0914]/90 shadow-lg w-full max-w-full overflow-hidden pr-6">
              <div className="flex items-start gap-1.5 px-2 py-1.5">
                <button
                  type="button"
                  onClick={trackedObjective.inCurrentSector ? onOpenQuestAction : onOpenWorldMap}
                  className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                >
                  <span
                    className="w-5 h-5 rounded-full border flex items-center justify-center shrink-0"
                    style={{
                      borderColor: `${trackedObjective.accentColor}99`,
                      background: `${trackedObjective.accentColor}22`,
                    }}
                    aria-hidden="true"
                  >
                    {trackedObjective.inCurrentSector ? (
                      <Sparkles
                        className="w-3 h-3"
                        style={{ color: trackedObjective.accentColor }}
                      />
                    ) : (
                      <Navigation2
                        className="w-3 h-3 transition-transform duration-300"
                        style={{
                          color: trackedObjective.accentColor,
                          transform: `rotate(${trackedObjective.bearingDeg}deg)`,
                        }}
                      />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 break-words">
                        {trackedObjective.questTitle}
                      </span>
                      <span className="font-mono-num text-[9px] text-zinc-400 shrink-0">
                        {trackedObjective.inCurrentSector
                          ? 'AQUI'
                          : `${trackedObjective.distance}s`}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-200 leading-tight break-words">
                      {trackedObjective.objectiveLabel}
                    </p>
                  </div>
                </button>
                {isInCombat && (
                  <button
                    type="button"
                    onClick={() => setQuestExpanded(false)}
                    className="shrink-0 p-0.5 text-zinc-400 hover:text-amber-200 cursor-pointer"
                    aria-label="Recolher pista"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </AutoDismissHudSlot>
      )}

      {/* Active Biome Environmental Mechanic Chip (e.g., Fissuras de Magma) */}
      {showHazard && biomeHazard && hazardCardId && (
        <AutoDismissHudSlot cardId={hazardCardId} onDismiss={dismissCard}>
          <div
            className="flex items-center gap-1.5 rounded-lg border bg-[#0b0914]/88 px-2.5 pr-7 py-1.5 text-[10px] w-fit max-w-full shadow-md"
            style={{ borderColor: `${biomeHazard.accentColor}66` }}
          >
            <AlertTriangle
              className="w-3 h-3 shrink-0"
              style={{ color: biomeHazard.accentColor }}
            />
            <span className="font-semibold text-zinc-100 truncate">
              {biomeHazard.label}
              {biomeHazard.kind === 'blizzard' && blizzardImmune ? ' (Imune)' : ''}
            </span>
          </div>
        </AutoDismissHudSlot>
      )}

      {/* Active Dynamic Sector Event Banner (e.g., Mercador Errante, Fenda Arcana Instável) */}
      {showEvent && activeEvent && eventCardId && (
        <AutoDismissHudSlot cardId={eventCardId} onDismiss={dismissCard}>
          {showEventCompact ? (
            <button
              type="button"
              onClick={() => setEventExpanded(true)}
              className="pointer-events-auto flex items-center gap-1.5 rounded-lg border px-2.5 pr-7 py-1.5 bg-[#120d22]/90 hover:bg-[#1a1330] text-left shadow-md transition cursor-pointer w-fit max-w-full"
              style={{ borderColor: `${activeEvent.accentColor}88` }}
              aria-label="Expandir evento do setor"
            >
              <ChevronRight className="w-3 h-3 text-amber-200 shrink-0" />
              <Compass className="w-3 h-3 shrink-0" style={{ color: activeEvent.accentColor }} />
              <span className="text-[10px] font-bold text-amber-100 truncate">
                {activeEvent.title}
              </span>
              <span className="font-mono-num text-[10px] font-bold text-amber-300 shrink-0">
                {Math.max(0, Math.ceil(eventTimerSec))}s
              </span>
            </button>
          ) : (
            <div
              className="pointer-events-auto rounded-lg border bg-[#120d22]/92 shadow-lg w-full max-w-full overflow-hidden pr-6"
              style={{ borderColor: `${activeEvent.accentColor}88` }}
            >
              <div className="flex items-start gap-1.5 px-2.5 py-1.5">
                <button
                  type="button"
                  onClick={onInteractEvent}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-[10px] font-bold text-amber-100 truncate">
                      <Compass className="w-3 h-3 shrink-0" style={{ color: activeEvent.accentColor }} />
                      {activeEvent.title}
                    </span>
                    <span className="font-mono-num text-[10px] font-bold text-amber-300 shrink-0">
                      {Math.max(0, Math.ceil(eventTimerSec))}s
                    </span>
                  </div>
                  <p className="text-[9.5px] text-zinc-300 leading-tight mt-0.5 line-clamp-2">
                    {activeEvent.actionLabel} · {activeEvent.rewardSummary}
                  </p>
                </button>
                {isInCombat && (
                  <button
                    type="button"
                    onClick={() => setEventExpanded(false)}
                    className="shrink-0 p-0.5 text-zinc-400 hover:text-amber-200 cursor-pointer"
                    aria-label="Recolher evento"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </AutoDismissHudSlot>
      )}

      {/* Active 15-min Altar Blessing (e.g., Altar dos Juramentos) */}
      {showBlessing && blessingCardId && (
        <AutoDismissHudSlot cardId={blessingCardId} onDismiss={dismissCard}>
          <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/65 px-2.5 pr-7 py-1.5 text-[10px] text-amber-100 w-fit max-w-full shadow-md">
            <ScrollText className="w-3 h-3 text-amber-300 shrink-0" />
            <span className="truncate">
              {activeBlessing!.label} · {blessingMinsLeft}m
            </span>
          </div>
        </AutoDismissHudSlot>
      )}
    </div>
  );
};
