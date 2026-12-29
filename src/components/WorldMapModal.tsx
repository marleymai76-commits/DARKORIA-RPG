import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Crown,
  Feather,
  Lock,
  MapPin,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type ActiveSeasonalEventPayload,
  clusterMapMarkers,
  formatEventRemainingTime,
} from '../data/globalEventLocations';
import {
  evaluateSeason2Unlock,
  SEASON2_LOCK_MESSAGE,
  withSeason2AdminTestAccess,
} from '../data/season2Progression';
import {
  getSeason2TileById,
  SEASON2_CONTINENT_ID,
  SEASON2_CONTINENT_NAME,
  SEASON2_WORLD_TILES,
} from '../data/season2World';
import {
  getWorldCoordsKey,
  getWorldTileByCoords,
  WORLD_BIOME_META,
  WORLD_GRID_MAX,
  WORLD_GRID_MIN,
  WORLD_MAP_TILES,
} from '../data/worldMap';
import { getQuestsInSector } from '../data/worldQuestsAndEvents';
import {
  NarrativeCampaignState,
  Season2PlayerState,
  WorldContinentId,
  WorldCoords,
  WorldMapTile,
} from '../types/game';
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
  season2State?: Season2PlayerState | null;
  narrativeCampaign?: NarrativeCampaignState | null;
  currentTileId?: string | null;
  isAdmin?: boolean;
  /** Guia Visível: chave "x,y" do lugar novo do dia (marcador pulsante). */
  dailyGuideCoordsKey?: string | null;
  dailyGuidePlaceName?: string | null;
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
  season2State,
  narrativeCampaign,
  currentTileId,
  isAdmin = false,
  dailyGuideCoordsKey,
  dailyGuidePlaceName,
}) => {
  const s2Access = useMemo(
    () =>
      withSeason2AdminTestAccess(
        evaluateSeason2Unlock(narrativeCampaign, season2State),
        isAdmin
      ),
    [narrativeCampaign, season2State, isAdmin]
  );
  const isCurrentlySeason2 =
    Boolean(currentTileId?.startsWith('s2_')) ||
    season2State?.activeContinent === SEASON2_CONTINENT_ID;

  const [continentTab, setContinentTab] = useState<WorldContinentId>(
    isCurrentlySeason2 ? SEASON2_CONTINENT_ID : 'darkoria_classic'
  );
  const [activeTab, setActiveTab] = useState<'world' | 'radar'>(
    initialSelectedKey || isOpenWorld ? 'world' : 'radar'
  );
  const [selectedKey, setSelectedKey] = useState<string>(
    initialSelectedKey ?? getWorldCoordsKey(currentCoords)
  );
  const [selectedS2Id, setSelectedS2Id] = useState<string>(
    currentTileId && currentTileId.startsWith('s2_')
      ? currentTileId
      : `s2_${String(season2State?.currentTerritoryNumber ?? 6).padStart(2, '0')}`
  );

  useEffect(() => {
    if (open && initialSelectedKey) {
      setSelectedKey(initialSelectedKey);
      setContinentTab('darkoria_classic');
      setActiveTab('world');
    } else if (open) {
      setContinentTab(isCurrentlySeason2 ? SEASON2_CONTINENT_ID : 'darkoria_classic');
      if (currentTileId?.startsWith('s2_')) {
        setSelectedS2Id(currentTileId);
      }
    }
  }, [open, initialSelectedKey, isCurrentlySeason2, currentTileId]);

  const discoveredSet = useMemo(() => new Set(discoveredMaps), [discoveredMaps]);
  const zaapSet = useMemo(() => new Set(unlockedZaaps), [unlockedZaaps]);
  const s2DiscoveredSet = useMemo(
    () => new Set(season2State?.discoveredTerritories ?? ['s2_06']),
    [season2State]
  );
  const s2ZaapSet = useMemo(
    () => new Set(season2State?.unlockedZaaps ?? ['s2_06']),
    [season2State]
  );

  const seasonalClusters = useMemo(
    () => clusterMapMarkers(activeSeasonalEvents),
    [activeSeasonalEvents]
  );

  const currentKey = getWorldCoordsKey(currentCoords);
  const selectedClassicTile = useMemo(() => {
    const [sx, sy] = selectedKey.split(',').map(Number);
    return (
      getWorldTileByCoords(Number.isFinite(sx) ? sx : 0, Number.isFinite(sy) ? sy : 0) ??
      getWorldTileByCoords(currentCoords.x, currentCoords.y)
    );
  }, [selectedKey, currentCoords]);

  const selectedS2Tile = useMemo(
    () => getSeason2TileById(selectedS2Id) ?? getSeason2TileById('s2_06'),
    [selectedS2Id]
  );

  if (!open) return null;

  const isS2View = continentTab === SEASON2_CONTINENT_ID;
  const selectedTile = isS2View ? selectedS2Tile : selectedClassicTile;

  const selectedTileKey = selectedTile ? getWorldCoordsKey(selectedTile.coords) : '0,0';
  const selectedIsDiscovered = isS2View
    ? Boolean(
        selectedTile &&
          (s2DiscoveredSet.has(selectedTile.id) ||
            selectedTile.isSafeZone ||
            selectedTile.prototypePlayable === false)
      )
    : discoveredSet.has(selectedTileKey) || Boolean(selectedTile?.isSafeZone);
  const selectedIsZaapUnlocked = isS2View
    ? Boolean(
        selectedTile?.hasZaap &&
          selectedTile.prototypePlayable !== false &&
          (s2ZaapSet.has(selectedTile.id) || selectedTile.id === 's2_06')
      )
    : Boolean(selectedTile?.hasZaap && zaapSet.has(selectedTileKey));
  const selectedIsCurrent = isS2View
    ? Boolean(isOpenWorld && currentTileId === selectedTile?.id)
    : Boolean(isOpenWorld && !currentTileId?.startsWith('s2_') && selectedTileKey === currentKey);

  const canTeleportToSelected =
    Boolean(selectedTile) &&
    selectedIsZaapUnlocked &&
    !selectedIsCurrent &&
    (!isS2View || s2Access.unlocked);

  const selectedBiome = selectedTile ? WORLD_BIOME_META[selectedTile.biome] : null;
  const selectedCluster = !isS2View ? seasonalClusters.get(selectedTileKey) ?? null : null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/82 p-2 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Mapa Mundial de Darkoria"
    >
      <div
        className="w-full max-w-[940px] max-h-[94dvh] flex flex-col rounded-xl border border-amber-500/45 bg-[#0b0d14] text-zinc-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3 border-b border-amber-500/25 bg-[#121622] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold tracking-wide text-amber-200 truncate">
                {isS2View
                  ? `T2 · ${SEASON2_CONTINENT_NAME} (4×4)`
                  : 'Continente I · Terras Seladas (7×7)'}
              </h2>
              <p className="text-[10px] sm:text-xs text-zinc-400 truncate">
                {isS2View
                  ? `16 territórios 4×4 · 165m × 165m (27.225 m² cada) · ${s2DiscoveredSet.size}/16 explorados`
                  : `Posição atual [${currentCoords.x}, ${currentCoords.y}] · ${discoveredSet.size}/${WORLD_MAP_TILES.length} zonas descobertas`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
              Mapa-Múndi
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

        {/* Continent Switcher Bar */}
        {activeTab === 'world' && (
          <div className="flex items-center gap-2 px-3 py-2 border-b border-zinc-800/80 bg-[#0e111b] shrink-0">
            <button
              type="button"
              onClick={() => setContinentTab('darkoria_classic')}
              className={`flex-1 sm:flex-none min-h-[34px] px-3 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                !isS2View
                  ? 'bg-amber-500/20 border-amber-400/75 text-amber-100'
                  : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Continente I · Bastilha (7×7)
            </button>
            <button
              type="button"
              onClick={() => setContinentTab(SEASON2_CONTINENT_ID)}
              className={`flex-1 sm:flex-none min-h-[34px] px-3 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                isS2View
                  ? 'bg-sky-500/20 border-sky-400/80 text-sky-100'
                  : 'bg-zinc-900/60 border-zinc-800 text-zinc-300 hover:border-sky-500/40'
              }`}
            >
              {s2Access.unlocked ? (
                <Crown className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>
                Continente II · O Despertar dos Céus (4×4)
                {!s2Access.unlocked ? ` · ${s2Access.completedStageCount}/${s2Access.totalRequiredStages}` : ''}
              </span>
            </button>
          </div>
        )}

        {/* Body */}
        {activeTab === 'radar' ? (
          <div className="p-3 sm:p-4 overflow-y-auto flex-1 flex items-center justify-center">
            {radarContent}
          </div>
        ) : (
          <div className="p-2.5 sm:p-4 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-[1fr_290px] gap-3">
            {/* Continent Grid */}
            <div className="flex flex-col gap-2 min-w-0">
              {isS2View ? (
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  {SEASON2_WORLD_TILES.map((tile) => {
                    const num = String(tile.territoryNumber ?? 0).padStart(2, '0');
                    const isPlayable = tile.prototypePlayable !== false;
                    const isCentral = Boolean(tile.isCentralRegion);
                    const isCurrent = isOpenWorld && currentTileId === tile.id;
                    const isSelected = selectedS2Id === tile.id;
                    const hasUnlockedZaap =
                      tile.hasZaap && isPlayable && (s2ZaapSet.has(tile.id) || tile.id === 's2_06');

                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => setSelectedS2Id(tile.id)}
                        className={`relative min-h-[78px] sm:min-h-[92px] p-2 rounded-lg border text-left flex flex-col justify-between transition cursor-pointer ${
                          isSelected
                            ? 'ring-2 ring-sky-400 border-sky-300 z-10'
                            : isCurrent
                              ? 'border-amber-300'
                              : isCentral
                                ? 'border-amber-500/60 hover:border-amber-300'
                                : 'border-zinc-800 opacity-60 hover:opacity-90'
                        }`}
                        style={{
                          background: isPlayable
                            ? `linear-gradient(155deg, ${tile.accentColor}30, #0d121d)`
                            : 'linear-gradient(155deg, #101219, #080a0f)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1 w-full">
                          <span
                            className={`text-[11px] font-mono font-extrabold ${
                              isCentral ? 'text-amber-300' : 'text-zinc-400'
                            }`}
                          >
                            {num}
                          </span>
                          <div className="flex items-center gap-1">
                            {tile.isSafeZone && <Shield className="w-3.5 h-3.5 text-amber-300" />}
                            {tile.territorialBoss && (
                              <Skull className="w-3.5 h-3.5 text-rose-400" />
                            )}
                            {tile.hasZaap && (
                              <Sparkles
                                className={`w-3.5 h-3.5 ${
                                  hasUnlockedZaap ? 'text-sky-300' : 'text-zinc-600'
                                }`}
                              />
                            )}
                            {!isPlayable && <Lock className="w-3 h-3 text-zinc-500" />}
                          </div>
                        </div>

                        <div className="mt-1 min-w-0">
                          <div className="text-[10px] sm:text-[11px] font-bold leading-tight text-zinc-100 line-clamp-2">
                            {tile.name}
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-1">
                            <span
                              className="text-[9px] font-semibold truncate"
                              style={{ color: isPlayable ? tile.accentColor : '#71717a' }}
                            >
                              {isPlayable ? tile.subBiomeTag : 'Bloqueado'}
                            </span>
                            {isCurrent && (
                              <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
                  {GRID_ROWS.map((y) =>
                    GRID_COLS.map((x) => {
                      const tile = getWorldTileByCoords(x, y);
                      if (!tile) return <div key={`${x},${y}`} />;
                      const key = getWorldCoordsKey(tile.coords);
                      const isDiscovered = discoveredSet.has(key) || tile.isSafeZone;
                      const isCurrent =
                        isOpenWorld && !currentTileId?.startsWith('s2_') && key === currentKey;
                      const isSelected = key === selectedTileKey;
                      const isDailyGuide = Boolean(dailyGuideCoordsKey) && key === dailyGuideCoordsKey;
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
                            isDailyGuide
                              ? 'ring-2 ring-amber-300 border-amber-200 z-10 animate-pulse'
                              : isSelected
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
                            <span className="flex items-center gap-1">
                              <span className="text-[9px] sm:text-[10px] font-mono font-bold text-zinc-300/95">
                                [{x},{y}]
                              </span>
                              {isDailyGuide && (
                                <span className="rounded bg-amber-400 px-1 text-[8px] font-extrabold text-[#1c1003] leading-tight">
                                  HOJE
                                </span>
                              )}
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
              )}

              {/* Compact legend */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-400 px-1 pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-amber-300" /> Você
                </span>
                {dailyGuidePlaceName && (
                  <span className="inline-flex items-center gap-1 text-amber-200 font-bold">
                    <Compass className="w-3 h-3" /> Hoje: {dailyGuidePlaceName}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3 h-3 text-amber-300" /> Zona Segura
                </span>
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-sky-300" /> Zaap Desbloqueado
                </span>
                {isS2View && (
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <Skull className="w-3 h-3" /> Chefe Territorial Dinâmico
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
                      {isS2View
                        ? `Território ${String(selectedTile.territoryNumber ?? '').padStart(2, '0')} · ${selectedTile.isCentralRegion ? 'Região Central 2×2' : 'Fronteira Exterior'}`
                        : `[${selectedTile.coords.x}, ${selectedTile.coords.y}]`}{' '}
                      ·{' '}
                      {selectedTile.isSafeZone
                        ? 'Zona Segura'
                        : `Nível ${selectedTile.levelRange[0]}–${selectedTile.levelRange[1]}`}
                    </div>
                    <h3 className="text-sm font-bold text-zinc-100 leading-snug mt-0.5">
                      {selectedIsDiscovered ? selectedTile.name : 'Região Não Explorada'}
                    </h3>
                    <p
                      className="text-[11px] font-medium mt-0.5"
                      style={{ color: selectedTile.accentColor || selectedBiome.color }}
                    >
                      {selectedTile.subBiomeTag ?? selectedBiome.label}
                    </p>
                    {selectedTile.description && (
                      <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                        {selectedTile.description}
                      </p>
                    )}
                  </div>
                </div>

                {selectedTile.territorialBoss && (
                  <div className="border-t border-zinc-800 pt-2">
                    <div className="text-[10px] uppercase tracking-wider text-rose-400 font-semibold mb-1 flex items-center gap-1">
                      <Skull className="w-3.5 h-3.5" /> Chefe Territorial Móvel
                    </div>
                    <div className="rounded-lg border border-rose-500/35 bg-rose-950/20 px-2.5 py-1.5">
                      <div className="text-xs font-bold text-rose-200">
                        {selectedTile.territorialBoss.name}
                      </div>
                      <div className="text-[10px] text-zinc-300">
                        {selectedTile.territorialBoss.title} · Patrulha & Perseguição Ativa
                      </div>
                    </div>
                  </div>
                )}

                {selectedTile.landingZones && selectedTile.landingZones.length > 0 && (
                  <div className="border-t border-zinc-800 pt-2">
                    <div className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold mb-1 flex items-center gap-1">
                      <Feather className="w-3.5 h-3.5" /> Pistas de Pouso Dracônico
                    </div>
                    <div className="flex flex-col gap-1">
                      {selectedTile.landingZones.map((lz) => (
                        <div
                          key={lz.id}
                          className="text-[11px] px-2 py-1 rounded bg-sky-950/25 border border-sky-500/30 text-sky-100 flex items-center justify-between"
                        >
                          <span>{lz.label}</span>
                          {lz.elevated && (
                            <span className="text-[9px] font-bold text-amber-300">Aéreo</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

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
                  {isS2View && !s2Access.unlocked ? (
                    <div className="text-center text-[11px] text-amber-200 py-2 px-2.5 rounded-lg bg-amber-950/35 border border-amber-500/45 space-y-1">
                      <div className="flex items-center justify-center gap-1.5 font-bold">
                        <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                        <span>{SEASON2_LOCK_MESSAGE}</span>
                      </div>
                      <div className="text-[10px] text-zinc-300 font-mono">
                        Progresso T1: {s2Access.completedStageCount}/{s2Access.totalRequiredStages} ({s2Access.progressPct}%)
                      </div>
                    </div>
                  ) : selectedTile.prototypePlayable === false ? (
                    <div className="text-center text-[11px] text-amber-200/90 py-2 px-2 rounded-lg bg-amber-950/25 border border-amber-500/35 flex items-center justify-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      Território temporariamente selado
                    </div>
                  ) : selectedTile.hasZaap ? (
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
