import type { WorldBiomeId, WorldCoords } from '../types/game.ts';
import type { SeasonalEventDef, SeasonalEventRuntime, SeasonalEventStatus } from './seasonalEventsCatalog.ts';
import { getWorldCoordsKey, getWorldTileByCoords } from './worldMap.ts';

export type SeasonalEventMarkerCategory =
  | 'fire'
  | 'ice'
  | 'roots'
  | 'shadow_portal'
  | 'celestial'
  | 'dragon'
  | 'boss'
  | 'treasure'
  | 'undead'
  | 'arena'
  | 'portal'
  | 'celebration';

export interface ActiveSeasonalEventPayload extends SeasonalEventDef {
  runtime: SeasonalEventRuntime;
}

export interface SeasonalEventsBroadcastPayload {
  serverNowMs: number;
  updatedAtMs?: number;
  activeEvents: ActiveSeasonalEventPayload[];
  changeKind: 'snapshot' | 'activated' | 'deactivated' | 'renewed' | 'expired' | 'config_updated';
  changedEventId: string | null;
}

export interface EventMapLocation {
  eventId: string;
  mapId: string;
  mapName: string;
  coords: WorldCoords;
  coordsKey: string;
  biome: WorldBiomeId;
  region: string;
  activityType: string;
  status: SeasonalEventStatus;
  levelRange: [number, number];
}

export interface SeasonalMapCluster {
  coordsKey: string;
  coords: WorldCoords;
  mapId: string;
  mapName: string;
  events: ActiveSeasonalEventPayload[];
  primaryEvent: ActiveSeasonalEventPayload;
}

export interface RegionalEventGuidance {
  event: ActiveSeasonalEventPayload;
  markerCategory: SeasonalEventMarkerCategory;
  targetLocation: EventMapLocation;
  inCurrentSector: boolean;
  inAffectedRegion: boolean;
  sectorDistance: number | null;
  bearingDeg: number | null;
  compassLabel: string | null;
}

export const EVENT_MARKER_CATEGORY_BY_ID: Record<string, SeasonalEventMarkerCategory> = {
  invasao_das_chamas: 'fire',
  a_grande_nevasca: 'ice',
  corrupcao_floresta_ancestral: 'roots',
  ruptura_do_abismo: 'shadow_portal',
  chuva_de_estrelas: 'celestial',
  despertar_dos_dragoes: 'dragon',
  cacada_dos_dez_chefes: 'boss',
  tesouros_perdidos: 'treasure',
  noite_dos_condenados: 'undead',
  torneio_dos_campeoes: 'arena',
  portais_dimensionais: 'portal',
  festival_dos_reinos: 'celebration',
};

export const EVENT_MARKER_CATEGORY_LABEL: Record<SeasonalEventMarkerCategory, string> = {
  fire: 'Fogo',
  ice: 'Gelo',
  roots: 'Raízes',
  shadow_portal: 'Portal Sombrio',
  celestial: 'Celestial',
  dragon: 'Dragão',
  boss: 'Chefe',
  treasure: 'Tesouro',
  undead: 'Mortos-Vivos',
  arena: 'Arena',
  portal: 'Portal',
  celebration: 'Celebração',
};

export function getMarkerCategoryForEvent(eventId: string): SeasonalEventMarkerCategory {
  return EVENT_MARKER_CATEGORY_BY_ID[eventId] ?? 'portal';
}

export type SeasonalElementThemeId = 'fire' | 'ice' | 'shadow' | 'nature' | 'aether';

export interface SeasonalElementThemeTokens {
  themeId: SeasonalElementThemeId;
  accent: string;
  accentStrong: string;
  glow: string;
  border: string;
  bgTop: string;
  orbBg: string;
  pillBg: string;
  pillText: string;
  btnText: string;
}

export const SEASONAL_ELEMENT_THEMES: Record<SeasonalElementThemeId, SeasonalElementThemeTokens> = {
  fire: {
    themeId: 'fire',
    accent: '#ff9d3b',
    accentStrong: '#fb8500',
    glow: 'rgba(255, 115, 29, 0.35)',
    border: 'rgba(255, 157, 59, 0.55)',
    bgTop: '#2b161d',
    orbBg: 'radial-gradient(circle at 30% 30%, #9a3412, #2a0c0e)',
    pillBg: 'rgba(251, 146, 60, 0.16)',
    pillText: '#fdba74',
    btnText: '#1c0d00',
  },
  ice: {
    themeId: 'ice',
    accent: '#38bdf8',
    accentStrong: '#0284c7',
    glow: 'rgba(56, 189, 248, 0.35)',
    border: 'rgba(56, 189, 248, 0.55)',
    bgTop: '#112436',
    orbBg: 'radial-gradient(circle at 30% 30%, #0369a1, #0c192c)',
    pillBg: 'rgba(56, 189, 248, 0.16)',
    pillText: '#bae6fd',
    btnText: '#041524',
  },
  shadow: {
    themeId: 'shadow',
    accent: '#c084fc',
    accentStrong: '#9333ea',
    glow: 'rgba(192, 132, 252, 0.35)',
    border: 'rgba(192, 132, 252, 0.55)',
    bgTop: '#221333',
    orbBg: 'radial-gradient(circle at 30% 30%, #6b21a8, #140a24)',
    pillBg: 'rgba(192, 132, 252, 0.16)',
    pillText: '#e9d5ff',
    btnText: '#160526',
  },
  nature: {
    themeId: 'nature',
    accent: '#4ade80',
    accentStrong: '#16a34a',
    glow: 'rgba(74, 222, 128, 0.32)',
    border: 'rgba(74, 222, 128, 0.55)',
    bgTop: '#11291e',
    orbBg: 'radial-gradient(circle at 30% 30%, #15803d, #091c14)',
    pillBg: 'rgba(74, 222, 128, 0.16)',
    pillText: '#bbf7d0',
    btnText: '#041c0d',
  },
  aether: {
    themeId: 'aether',
    accent: '#facc15',
    accentStrong: '#eab308',
    glow: 'rgba(250, 204, 21, 0.38)',
    border: 'rgba(250, 204, 21, 0.6)',
    bgTop: '#292212',
    orbBg: 'radial-gradient(circle at 30% 30%, #a16207, #1c1608)',
    pillBg: 'rgba(250, 204, 21, 0.16)',
    pillText: '#fef08a',
    btnText: '#1c1400',
  },
};

const EVENT_PRESENTATION_MAP: Record<
  string,
  { themeId: SeasonalElementThemeId; hudTag: string; actionLabel: string }
> = {
  invasao_das_chamas: { themeId: 'fire', hudTag: 'INVASÃO', actionLabel: 'Ir para Ignar' },
  a_grande_nevasca: { themeId: 'ice', hudTag: 'NEVASCA', actionLabel: 'Ir para Glacius' },
  corrupcao_floresta_ancestral: { themeId: 'nature', hudTag: 'FLORESTA', actionLabel: 'Ir para Floresta' },
  ruptura_do_abismo: { themeId: 'shadow', hudTag: 'ABISMO', actionLabel: 'Ir para Noxar' },
  chuva_de_estrelas: { themeId: 'aether', hudTag: 'ÉTER', actionLabel: 'Ir para Aetherion' },
  despertar_dos_dragoes: { themeId: 'fire', hudTag: 'DRAGÕES', actionLabel: 'Ir para Bastilha' },
  cacada_dos_dez_chefes: { themeId: 'fire', hudTag: 'CAÇADA', actionLabel: 'Ir para Região' },
  tesouros_perdidos: { themeId: 'aether', hudTag: 'TESOURO', actionLabel: 'Ir para Ruínas' },
  noite_dos_condenados: { themeId: 'shadow', hudTag: 'ECLIPSE', actionLabel: 'Ir para Noxar' },
  torneio_dos_campeoes: { themeId: 'nature', hudTag: 'TORNEIO', actionLabel: 'Ir para Arena' },
  portais_dimensionais: { themeId: 'ice', hudTag: 'PORTAIS', actionLabel: 'Ir para Fronteira' },
  festival_dos_reinos: { themeId: 'aether', hudTag: 'FESTIVAL', actionLabel: 'Ir para Bastilha' },
};

export function getSeasonalEventPresentation(eventId: string): {
  themeId: SeasonalElementThemeId;
  tokens: SeasonalElementThemeTokens;
  hudTag: string;
  actionLabel: string;
} {
  const cfg = EVENT_PRESENTATION_MAP[eventId] ?? {
    themeId: 'aether' as SeasonalElementThemeId,
    hudTag: 'EVENTO',
    actionLabel: 'Ir para a Região',
  };
  return {
    ...cfg,
    tokens: SEASONAL_ELEMENT_THEMES[cfg.themeId],
  };
}

export function buildLocationsForSeasonalEvent(
  event: Pick<SeasonalEventDef, 'id' | 'compatibleCoords' | 'activities' | 'regions'> & {
    runtime?: Pick<SeasonalEventRuntime, 'status'>;
  }
): EventMapLocation[] {
  const out: EventMapLocation[] = [];
  const seen = new Set<string>();
  const activityType = event.activities[0] ?? 'Atividade Sazonal';
  const status: SeasonalEventStatus = event.runtime?.status ?? 'inactive';

  for (const rawKey of event.compatibleCoords) {
    const [x, y] = rawKey.split(',').map(Number);
    if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
    const tile = getWorldTileByCoords(x, y);
    if (!tile) continue;
    const coordsKey = getWorldCoordsKey(tile.coords);
    if (seen.has(coordsKey)) continue;
    seen.add(coordsKey);

    out.push({
      eventId: event.id,
      mapId: tile.id,
      mapName: tile.name,
      coords: { ...tile.coords },
      coordsKey,
      biome: tile.biome,
      region: event.regions[0] ?? tile.name,
      activityType,
      status,
      levelRange: tile.levelRange,
    });
  }

  return out;
}

export function getPrimaryLocationForEvent(
  event: Pick<SeasonalEventDef, 'id' | 'compatibleCoords' | 'activities' | 'regions'> & {
    runtime?: Pick<SeasonalEventRuntime, 'status'>;
  }
): EventMapLocation | null {
  const locations = buildLocationsForSeasonalEvent(event);
  return locations[0] ?? null;
}

export function getRecommendedLevelForEvent(
  event: Pick<SeasonalEventDef, 'id' | 'compatibleCoords' | 'activities' | 'regions'>
): number {
  const locs = buildLocationsForSeasonalEvent(event);
  if (locs.length === 0) return 1;
  const sum = locs.reduce((acc, l) => acc + Math.round((l.levelRange[0] + l.levelRange[1]) / 2), 0);
  return Math.max(1, Math.round(sum / locs.length));
}

export function clusterMapMarkers(
  activeEvents: ActiveSeasonalEventPayload[],
  primaryOnly = false
): Map<string, SeasonalMapCluster> {
  const clusters = new Map<string, SeasonalMapCluster>();

  for (const ev of activeEvents) {
    if (ev.runtime?.status !== 'active') continue;
    const locs = primaryOnly
      ? (() => {
          const p = getPrimaryLocationForEvent(ev);
          return p ? [p] : [];
        })()
      : buildLocationsForSeasonalEvent(ev);

    for (const loc of locs) {
      const existing = clusters.get(loc.coordsKey);
      if (existing) {
        if (!existing.events.some((e) => e.id === ev.id)) {
          existing.events.push(ev);
        }
      } else {
        clusters.set(loc.coordsKey, {
          coordsKey: loc.coordsKey,
          coords: loc.coords,
          mapId: loc.mapId,
          mapName: loc.mapName,
          events: [ev],
          primaryEvent: ev,
        });
      }
    }
  }

  return clusters;
}

const COMPASS_DIRS = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'] as const;

export function getCompassBearingForCoords(
  from: WorldCoords,
  to: WorldCoords
): { bearingDeg: number; compassLabel: string; sectorDistance: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y; // +y = North in Darkoria 7x7 grid
  const sectorDistance = Math.abs(dx) + Math.abs(dy);
  // 0 deg = North (+Y), 90 deg = East (+X)
  const rad = Math.atan2(dx, dy);
  const bearingDeg = ((rad * 180) / Math.PI + 360) % 360;
  const dirIdx = Math.round(bearingDeg / 45) % 8;
  return {
    bearingDeg,
    compassLabel: COMPASS_DIRS[dirIdx],
    sectorDistance,
  };
}

/**
 * Computes non-spoiling regional/local guidance for active events.
 * Only computes direction/distance when valid target coordinates exist;
 * never leaks hidden chest/egg nests or undiscovered secrets.
 */
export function getRegionalEventGuidance(
  activeEvents: ActiveSeasonalEventPayload[],
  playerCoords: WorldCoords,
  currentTileBiome?: WorldBiomeId | null
): RegionalEventGuidance[] {
  const playerKey = getWorldCoordsKey(playerCoords);
  const results: RegionalEventGuidance[] = [];

  for (const ev of activeEvents) {
    if (ev.runtime?.status !== 'active') continue;
    const locs = buildLocationsForSeasonalEvent(ev);
    if (locs.length === 0) continue;

    // Pick closest valid event sector
    let closest = locs[0];
    let bestDist = Infinity;
    for (const loc of locs) {
      const d = Math.abs(loc.coords.x - playerCoords.x) + Math.abs(loc.coords.y - playerCoords.y);
      if (d < bestDist) {
        bestDist = d;
        closest = loc;
      }
    }

    const inCurrentSector = locs.some((l) => l.coordsKey === playerKey);
    const inAffectedRegion =
      inCurrentSector ||
      (Boolean(currentTileBiome) && locs.some((l) => l.biome === currentTileBiome));

    if (!inAffectedRegion) continue;

    const { bearingDeg, compassLabel, sectorDistance } = getCompassBearingForCoords(
      playerCoords,
      closest.coords
    );

    results.push({
      event: ev,
      markerCategory: getMarkerCategoryForEvent(ev.id),
      targetLocation: closest,
      inCurrentSector,
      inAffectedRegion,
      sectorDistance: inCurrentSector ? 0 : sectorDistance,
      bearingDeg: inCurrentSector ? null : bearingDeg,
      compassLabel: inCurrentSector ? 'AQUI' : compassLabel,
    });
  }

  return results;
}

export type EventThreatScope = 'local' | 'regional' | 'global';

export interface EventLocationAssessment {
  event: ActiveSeasonalEventPayload;
  scope: EventThreatScope;
  targetLocation: EventMapLocation | null;
  currentSectorLocation: EventMapLocation | null;
  sectorDistance: number | null;
  compassLabel: string | null;
  bearingDeg: number | null;
}

export function extractActiveSeasonalEventsFromState(
  state: { events?: Record<string, SeasonalEventRuntime> } | null | undefined,
  catalog: SeasonalEventDef[],
  nowMs = Date.now()
): ActiveSeasonalEventPayload[] {
  if (!state?.events) return [];
  const active: ActiveSeasonalEventPayload[] = [];
  for (const def of catalog) {
    const rt = state.events[def.id];
    if (!rt || rt.status !== 'active') continue;
    if (rt.endsAtMs !== null && rt.endsAtMs <= nowMs) continue;
    active.push({ ...def, runtime: rt });
  }
  return active;
}

export function evaluateEventThreatScopeForLocation(
  event: ActiveSeasonalEventPayload,
  playerCoords?: WorldCoords | null,
  currentTileBiome?: WorldBiomeId | null
): EventLocationAssessment {
  const locs = buildLocationsForSeasonalEvent(event);
  if (locs.length === 0) {
    return {
      event,
      scope: 'global',
      targetLocation: null,
      currentSectorLocation: null,
      sectorDistance: null,
      compassLabel: null,
      bearingDeg: null,
    };
  }

  if (!playerCoords) {
    return {
      event,
      scope: 'global',
      targetLocation: locs[0],
      currentSectorLocation: null,
      sectorDistance: null,
      compassLabel: null,
      bearingDeg: null,
    };
  }

  const playerKey = getWorldCoordsKey(playerCoords);
  const currentSectorLocation = locs.find((l) => l.coordsKey === playerKey) ?? null;

  let closest = locs[0];
  let bestDist = Infinity;
  for (const loc of locs) {
    const d = Math.abs(loc.coords.x - playerCoords.x) + Math.abs(loc.coords.y - playerCoords.y);
    if (d < bestDist) {
      bestDist = d;
      closest = loc;
    }
  }

  if (currentSectorLocation) {
    return {
      event,
      scope: 'local',
      targetLocation: currentSectorLocation,
      currentSectorLocation,
      sectorDistance: 0,
      compassLabel: 'AQUI',
      bearingDeg: null,
    };
  }

  const inAffectedRegion =
    Boolean(currentTileBiome) && locs.some((l) => l.biome === currentTileBiome);
  const { bearingDeg, compassLabel, sectorDistance } = getCompassBearingForCoords(
    playerCoords,
    closest.coords
  );

  return {
    event,
    scope: inAffectedRegion ? 'regional' : 'global',
    targetLocation: closest,
    currentSectorLocation: null,
    sectorDistance,
    compassLabel,
    bearingDeg,
  };
}

export function prioritizeEventsForLocation(
  activeEvents: ActiveSeasonalEventPayload[],
  playerCoords?: WorldCoords | null,
  currentTileBiome?: WorldBiomeId | null
): EventLocationAssessment[] {
  const rank = (scope: EventThreatScope): number =>
    scope === 'local' ? 0 : scope === 'regional' ? 1 : 2;
  return activeEvents
    .map((ev) => evaluateEventThreatScopeForLocation(ev, playerCoords, currentTileBiome))
    .sort((a, b) => {
      const rDiff = rank(a.scope) - rank(b.scope);
      if (rDiff !== 0) return rDiff;
      return (b.event.runtime.startedAtMs ?? 0) - (a.event.runtime.startedAtMs ?? 0);
    });
}

export interface SeasonalEventGameplayModifiers {
  xpMultiplier: number;
  goldMultiplier: number;
  essenceMultiplier: number;
  dragonXpMultiplier: number;
  localEventIds: string[];
  localEventNames: string[];
  globalActiveCount: number;
}

export const NEUTRAL_SEASONAL_EVENT_MODIFIERS: SeasonalEventGameplayModifiers = {
  xpMultiplier: 1,
  goldMultiplier: 1,
  essenceMultiplier: 1,
  dragonXpMultiplier: 1,
  localEventIds: [],
  localEventNames: [],
  globalActiveCount: 0,
};

/**
 * Converte eventos sazonais ativos (controlados pelo servidor/Admin) em bônus reais
 * de gameplay para o setor atual do jogador, com limites seguros anti-inflação.
 * Nunca concede ovos nem dragões.
 */
export function computeActiveSeasonalEventModifiers(
  activeEvents: ActiveSeasonalEventPayload[],
  playerCoords?: WorldCoords | null,
  currentTileBiome?: WorldBiomeId | null
): SeasonalEventGameplayModifiers {
  if (!activeEvents || activeEvents.length === 0) {
    return { ...NEUTRAL_SEASONAL_EVENT_MODIFIERS };
  }

  let xpBonus = 0;
  let goldBonus = 0;
  let essenceBonus = 0;
  let dragonXpBonus = 0;
  const localEventIds: string[] = [];
  const localEventNames: string[] = [];

  for (const ev of activeEvents) {
    if (ev.containsEggOrDragon) continue;
    const scope = evaluateEventThreatScopeForLocation(ev, playerCoords, currentTileBiome).scope;
    const isLocalOrRegional = scope === 'local' || scope === 'regional';
    if (isLocalOrRegional) {
      localEventIds.push(ev.id);
      localEventNames.push(ev.name);
      xpBonus += scope === 'local' ? 0.25 : 0.15;
      goldBonus += scope === 'local' ? 0.2 : 0.12;
      essenceBonus += scope === 'local' ? 0.15 : 0.1;
      if (ev.id === 'despertar_dos_dragoes') {
        dragonXpBonus += 0.25;
      } else {
        dragonXpBonus += scope === 'local' ? 0.1 : 0.05;
      }
    } else {
      xpBonus += 0.05;
      goldBonus += 0.05;
      essenceBonus += 0.04;
      if (ev.id === 'despertar_dos_dragoes') {
        dragonXpBonus += 0.15;
      }
    }
  }

  return {
    xpMultiplier: Math.min(1.75, +(1 + xpBonus).toFixed(2)),
    goldMultiplier: Math.min(1.75, +(1 + goldBonus).toFixed(2)),
    essenceMultiplier: Math.min(1.6, +(1 + essenceBonus).toFixed(2)),
    dragonXpMultiplier: Math.min(1.6, +(1 + dragonXpBonus).toFixed(2)),
    localEventIds,
    localEventNames,
    globalActiveCount: activeEvents.length,
  };
}

export function formatEventRemainingTime(endsAtMs: number | null, serverNowMs: number): string {
  if (!endsAtMs) return 'Em andamento';
  const diffSec = Math.max(0, Math.floor((endsAtMs - serverNowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h restantes`;
  if (hours > 0) return `${hours}h ${mins}m restantes`;
  return `${Math.max(1, mins)}m restantes`;
}

export function formatCompactBadgeCountdown(
  endsAtMs: number | null,
  serverNowMs: number
): string {
  if (!endsAtMs) return 'ATIVO';
  const diffSec = Math.floor((endsAtMs - serverNowMs) / 1000);
  if (diffSec <= 0) return 'FIM';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, '0')}h`;
  }
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatEventDatePtBr(ms: number | null): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
