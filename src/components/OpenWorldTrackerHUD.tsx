import React from 'react';
import {
  AlertTriangle,
  Compass,
  Navigation2,
  ScrollText,
  Sparkles,
} from 'lucide-react';
import type {
  DynamicSectorEventDef,
  SectorBiomeHazardInfo,
  TrackedObjectiveInfo,
} from '../data/worldQuestsAndEvents';
import type { ActiveBlessingBuff } from '../types/game';

interface OpenWorldTrackerHUDProps {
  trackedObjective: TrackedObjectiveInfo | null;
  biomeHazard: SectorBiomeHazardInfo | null;
  activeEvent: DynamicSectorEventDef | null;
  eventTimerSec: number;
  activeBlessing?: ActiveBlessingBuff | null;
  blizzardImmune?: boolean;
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
  onOpenQuestAction,
  onInteractEvent,
  onOpenWorldMap,
}) => {
  const hasBlessing = Boolean(activeBlessing && activeBlessing.expiresAt > Date.now());
  const blessingMinsLeft = hasBlessing
    ? Math.max(1, Math.ceil((activeBlessing!.expiresAt - Date.now()) / 60000))
    : 0;

  return (
    <div className="pointer-events-none fixed left-2 sm:left-3 top-[74px] sm:top-[84px] z-30 flex flex-col gap-1.5 max-w-[235px] sm:max-w-[270px]">
      {/* Active Side Quest / Clue Compass Tracker */}
      {trackedObjective && (
        <button
          type="button"
          onClick={trackedObjective.inCurrentSector ? onOpenQuestAction : onOpenWorldMap}
          className="pointer-events-auto text-left rounded-lg border border-amber-500/40 bg-[#0b0914]/88 hover:bg-[#131024]/95 px-2.5 py-1.5 shadow-lg transition cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <span
              className="w-6 h-6 rounded-full border flex items-center justify-center shrink-0"
              style={{
                borderColor: `${trackedObjective.accentColor}99`,
                background: `${trackedObjective.accentColor}22`,
              }}
              aria-hidden="true"
            >
              {trackedObjective.inCurrentSector ? (
                <Sparkles
                  className="w-3.5 h-3.5"
                  style={{ color: trackedObjective.accentColor }}
                />
              ) : (
                <Navigation2
                  className="w-3.5 h-3.5 transition-transform duration-300"
                  style={{
                    color: trackedObjective.accentColor,
                    transform: `rotate(${trackedObjective.bearingDeg}deg)`,
                  }}
                />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
                  {trackedObjective.questTitle}
                </span>
                <span className="font-mono-num text-[9px] text-zinc-400 shrink-0">
                  {trackedObjective.inCurrentSector
                    ? 'AQUI'
                    : `${trackedObjective.distance}s`}
                </span>
              </div>
              <p className="text-[10px] text-zinc-200 leading-tight line-clamp-2">
                {trackedObjective.objectiveLabel}
              </p>
            </div>
          </div>
        </button>
      )}

      {/* Active Biome Environmental Mechanic Chip */}
      {biomeHazard && (
        <div
          className="flex items-center gap-1.5 rounded-lg border bg-[#0b0914]/82 px-2 py-1 text-[10px]"
          style={{ borderColor: `${biomeHazard.accentColor}55` }}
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
      )}

      {/* Active Dynamic Sector Event Banner */}
      {activeEvent && (
        <button
          type="button"
          onClick={onInteractEvent}
          className="pointer-events-auto text-left rounded-lg border px-2.5 py-1.5 bg-[#120d22]/92 hover:bg-[#1a1330] shadow-lg transition cursor-pointer"
          style={{ borderColor: `${activeEvent.accentColor}88` }}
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
      )}

      {/* Active 15-min Altar Blessing */}
      {hasBlessing && (
        <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/55 px-2 py-1 text-[10px] text-amber-100">
          <ScrollText className="w-3 h-3 text-amber-300 shrink-0" />
          <span className="truncate">
            {activeBlessing!.label} · {blessingMinsLeft}m
          </span>
        </div>
      )}
    </div>
  );
};
