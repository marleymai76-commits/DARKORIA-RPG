import React, { useEffect, useMemo, useState } from 'react';
import { Compass, Lock, MapPin, ScrollText, Shield, Sparkles, X } from 'lucide-react';
import {
  type ActiveSeasonalEventPayload,
  clusterMapMarkers,
  formatEventRemainingTime,
} from '../data/globalEventLocations';
import {
  getWorldCoordsKey,
  getWorldTileByCoords,
  WORLD_BIOME_META,
  WORLD_GRID_MAX,
  WORLD_GRID_MIN,
  WORLD_MAP_TILES,
} from '../data/worldMap';
import { getQuestsInSector } from '../data/worldQuestsAndEvents';
import { WorldCoords, WorldMapTile } from '../types/game';
import { SeasonalEventIcon } from './SeasonalEventIcon';

interface WorldMapModalProps {
  open: boolean;
  onClose: () => void;
  currentCoords: WorldCoords;
  discoveredMaps: string[];
  unlockedZaaps: string[];
  isOpenWorld: boolean;
  onTeleportZaap: (tile: WorldMapTile) => void;
  radarContent: React.ReactNode;
  initialSelectedKey?: string | null;
  activeSeasonalEvents?: ActiveSeasonalEventPayload[];
  serverNowMs?: number;
  onSelectSeasonalEvent?: (event: ActiveSeasonalEventPayload) => void;
  onOpenChronicles?: () => void;
}

const GRID_ROWS = (() => {
  const rows: number[] = [];
  for (let y = WORLD_GRID_MAX; y >= WORLD_GRID_MIN; y--) rows.push(y);
  return rows;
})();

const GRID_COLS = (() => {
  const cols: number[] = [];
  for (let x = WORLD_GRID_MIN; x <= WORLD_GRID_MAX; x++) cols.push(x);
  return cols;
})();

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  open,
  onClose,
  currentCoords,
  discoveredMaps,
  unlockedZaaps,
  isOpenWorld,
  onTeleportZaap,
  radarContent,
  initialSelectedKey,
  activeSeasonalEvents = [],
  serverNowMs = Date.now(),
  onSelectSeasonalEvent,
  onOpenChronicles,
}) => {
  const [activeTab, setActiveTab] = useState<'world' | 'radar'>(
    initialSelectedKey || isOpenWorld ? 'world' : 'radar'
  );
  const [selectedKey, setSelectedKey] = useState<string>(
    initialSelectedKey ?? getWorldCoordsKey(currentCoords)
  );

  useEffect(() => {
    if (open && initialSelectedKey) {
      setSelectedKey(initialSelectedKey);
      setActiveTab('world');
    }
  }, [open, initialSelectedKey]);

  const discoveredSet = useMemo(() => new Set(discoveredMaps), [discoveredMaps]);
  const zaapSet = useMemo(() => new Set(unlockedZaaps), [unlockedZaaps]);
  const seasonalClusters = useMemo(
    () => clusterMapMarkers(activeSeasonalEvents),
    [activeSeasonalEvents]
  );

  const currentKey = getWorldCoordsKey(currentCoords);
  const selectedTile = useMemo(() => {
    const [sx, sy] = selectedKey.split(',').map(Number);
    return (
      getWorldTileByCoords(Number.isFinite(sx) ? sx : 0, Number.isFinite(sy) ? sy : 0) ??
      getWorldTileByCoords(currentCoords.x, currentCoords.y)
    );
  }, [selectedKey, currentCoords]);

  if (!open) return null;

  const selectedTileKey = selectedTile ? getWorldCoordsKey(selectedTile.coords) : '0,0';
  const selectedIsDiscovered = discoveredSet.has(selectedTileKey) || selectedTile?.isSafeZone;
  const selectedIsZaapUnlocked = Boolean(selectedTile?.hasZaap && zaapSet.has(selectedTileKey));
  const selectedIsCurrent = isOpenWorld && selectedTileKey === currentKey;

  const canTeleportToSelected =
    Boolean(selectedTile) && selectedIsZaapUnlocked && !selectedIsCurrent;

  const selectedBiome = selectedTile ? WORLD_BIOME_META[selectedTile.biome] : null;
  const selectedCluster = seasonalClusters.get(selectedTileKey) ?? null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/82 p-2 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Mapa Mundial de Darkoria"
    >
      <div
        className="w-full max-w-[920px] max-h-[94dvh] flex flex-col rounded-xl border border-amber-500/45 bg-[#0b0d14] text-zinc-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3 border-b border-amber-500/25 bg-[#121622] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold tracking-wide text-amber-200 truncate">
                Mapa Mundial · Darkoria 7x7
              </h2>
              <p className="text-[10px] sm:text-xs text-zinc-400 truncate">
                Posição atual [{currentCoords.x}, {currentCoords.y}] · {discoveredSet.size}/{WORLD_MAP_TILES.length} zonas descobertas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenChronicles && activeSeasonalEvents.length > 0 && (
              <button
                type="button"
                onClick={onOpenChronicles}
                className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 inline-flex items-center gap-1 cursor-pointer"
                title="Abrir Crônicas das Ameaças"
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Crônicas ({activeSeasonalEvents.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('world')}
              className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold border transition cursor-pointer ${
                activeTab === 'world'
                  ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
                  : 'bg-zinc-900/70 border-zinc-700/70 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              Mundo 7x7
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('radar')}
              className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold border transition cursor-pointer ${
                activeTab === 'radar'
                  ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
                  : 'bg-zinc-900/70 border-zinc-700/70 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              Radar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 cursor-pointer"
              aria-label="Fechar mapa"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'radar' ? (
          <div className="p-3 sm:p-4 overflow-y-auto flex-1 flex items-center justify-center">
            {radarContent}
          </div>
        ) : (
          <div className="p-2.5 sm:p-4 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-[1fr_270px] gap-3">
            {/* 7x7 Grid */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
                {GRID_ROWS.map((y) =>
                  GRID_COLS.map((x) => {
                    const tile = getWorldTileByCoords(x, y);
                    if (!tile) return <div key={`${x},${y}`} />;
                    const key = getWorldCoordsKey(tile.coords);
                    const isDiscovered = discoveredSet.has(key) || tile.isSafeZone;
                    const isCurrent = isOpenWorld && key === currentKey;
                    const isSelected = key === selectedTileKey;
                    const hasUnlockedZaap = tile.hasZaap && zaapSet.has(key);
                    const biome = WORLD_BIOME_META[tile.biome];
                    const sectorQuests = getQuestsInSector(tile.coords);
                    const cluster = seasonalClusters.get(key) ?? null;

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedKey(key)}
                        title={`${tile.name} (${biome.shortLabel} · Nv.${tile.levelRange[0]}-${tile.levelRange[1]})${sectorQuests.length ? ' · Missão/Pista' : ''}${cluster ? ` · Evento: ${cluster.events.map((e) => e.name).join(', ')}` : ''}`}
                        className={`relative min-h-[42px] sm:min-h-[54px] p-0.5 sm:p-1 rounded-md border text-left flex flex-col justify-between transition cursor-pointer ${
                          isSelected
                            ? 'ring-2 ring-amber-400 border-amber-300 z-10'
                            : isCurrent
                              ? 'border-sky-400'
                              : cluster
                                ? 'border-amber-400/75 hover:border-amber-300'
                                : isDiscovered
                                  ? 'border-zinc-700/80 hover:border-amber-500/60'
                                  : 'border-zinc-800/90 opacity-80 hover:opacity-100'
                        }`}
                        style={{
                          background: isDiscovered
                            ? `linear-gradient(155deg, ${biome.color}33, #0d1018)`
                            : 'linear-gradient(155deg, #11131a, #090b10)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-0.5 w-full">
                          <span className="text-[9px] sm:text-[10px] font-mono font-bold text-zinc-300/95">
                            [{x},{y}]
                          </span>
                          <div className="flex items-center gap-0.5">
                            {cluster && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded px-0.5 bg-black/75 border border-amber-400/60"
                                title={cluster.events.map((e) => e.name).join(' · ')}
                              >
                                <SeasonalEventIcon eventId={cluster.primaryEvent.id} size={11} />
                                {cluster.events.length > 1 && (
                                  <span className="text-[8px] font-mono font-extrabold text-amber-200 leading-none">
                                    +{cluster.events.length - 1}
                                  </span>
                                )}
                              </span>
                            )}
                            {tile.isSafeZone && (
                              <Shield className="w-3 h-3 text-amber-300" aria-label="Zona Segura" />
                            )}
                            {tile.hasZaap && (
                              <Sparkles
                                className={`w-3 h-3 ${
                                  hasUnlockedZaap ? 'text-sky-300' : 'text-zinc-500'
                                }`}
                                aria-label={hasUnlockedZaap ? 'Zaap Ativo' : 'Zaap Bloqueado'}
                              />
                            )}
                          </div>
                        </div>

                        <div className="mt-0.5 min-w-0">
                          <div className="text-[9px] sm:text-[10px] font-semibold leading-tight truncate text-zinc-100">
                            {isDiscovered ? tile.name : 'Zona Oculta'}
                          </div>
                          <div className="flex items-center justify-between mt-0.5">
                            <span
                              className="text-[8px] sm:text-[9px] font-medium truncate"
                              style={{ color: isDiscovered ? biome.color : '#71717a' }}
                            >
                              {tile.isSafeZone ? 'Hub' : `Nv. ${tile.levelRange[0]}-${tile.levelRange[1]}`}
                            </span>
                            {isCurrent && (
                              <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Compact legend */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-400 px-1 pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-amber-300" /> Você
                </span>
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3 h-3 text-amber-300" /> Zona Segura
                </span>
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-sky-300" /> Zaap Desbloqueado
                </span>
                {activeSeasonalEvents.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-200">
                    <SeasonalEventIcon eventId={activeSeasonalEvents[0].id} size={12} /> Evento Mundial Ativo
                  </span>
                )}
              </div>
            </div>

            {/* Selected Tile Inspector & Zaap Teleport */}
            {selectedTile && selectedBiome && (
              <div className="rounded-xl border border-zinc-800 bg-[#111521] p-3 flex flex-col gap-2.5 h-fit">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono font-bold text-amber-400">
                      [{selectedTile.coords.x}, {selectedTile.coords.y}] ·{' '}
                      {selectedTile.isSafeZone
                        ? 'Zona Segura'
                        : `Nível ${selectedTile.levelRange[0]}–${selectedTile.levelRange[1]}`}
                    </div>
                    <h3 className="text-sm font-bold text-zinc-100 leading-snug mt-0.5">
                      {selectedIsDiscovered ? selectedTile.name : 'Região Não Explorada'}
                    </h3>
                    <p
                      className="text-[11px] font-medium mt-0.5"
                      style={{ color: selectedBiome.color }}
                    >
                      {selectedBiome.label}
                    </p>
                  </div>
                </div>

                {selectedCluster && (
                  <div className="border-t border-zinc-800 pt-2 space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                      Eventos Sazonais Ativos ({selectedCluster.events.length})
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {selectedCluster.events.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onSelectSeasonalEvent?.(ev)}
                          className="w-full min-h-[42px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-950/35 hover:bg-amber-950/55 border border-amber-400/45 text-left cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <SeasonalEventIcon eventId={ev.id} size={16} className="shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-amber-100 truncate">
                                {ev.name}
                              </div>
                              <div className="text-[9.5px] font-mono text-emerald-300">
                                {formatEventRemainingTime(ev.runtime.endsAtMs, serverNowMs)}
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-amber-300 shrink-0">
                            Ver
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedTile.npcs.length > 0 && selectedIsDiscovered && (
                  <div className="border-t border-zinc-800 pt-2">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                      NPCs da Região
                    </div>
                    <div className="flex flex-col gap-1">
                      {selectedTile.npcs.map((npc) => (
                        <div
                          key={npc.id}
                          className="flex items-center justify-between text-xs px-2 py-1 rounded bg-zinc-900/70 border border-zinc-800"
                        >
                          <span className="font-semibold text-zinc-200">{npc.name}</span>
                          <span className="text-[10px] text-amber-300/90">{npc.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedTile.monsterGroups.length > 0 && selectedIsDiscovered && (
                  <div className="border-t border-zinc-800 pt-2">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                      Ameaças
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {selectedTile.monsterGroups.map((grp) => (
                        <span
                          key={grp.id}
                          className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700/80 text-zinc-200"
                        >
                          {grp.count}x {grp.monsterType.replace(/_/g, ' ')} · Nv.{grp.level}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Zaap fast-travel CTA */}
                <div className="border-t border-zinc-800 pt-2.5">
                  {selectedTile.hasZaap ? (
                    selectedIsCurrent ? (
                      <div className="text-center text-[11px] font-semibold text-sky-300 py-2 rounded-lg bg-sky-500/10 border border-sky-500/30">
                        Você está neste Portal Zaap
                      </div>
                    ) : selectedIsZaapUnlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          onTeleportZaap(selectedTile);
                          onClose();
                        }}
                        disabled={!canTeleportToSelected}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        Viajar via Zaap
                      </button>
                    ) : (
                      <div className="text-center text-[11px] text-zinc-400 py-2 px-2 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        Explore esta zona para ativar o Zaap
                      </div>
                    )
                  ) : (
                    <div className="text-[11px] text-zinc-400 text-center py-1">
                      Sem Portal Zaap nesta zona. Caminhe pelas bordas rúnicas para explorar.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
