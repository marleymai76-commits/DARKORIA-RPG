import {
  BestiaryRegionId,
  EXPANDED_CREATURE_MAP,
  REGIONAL_BOSS_EVENTS,
} from './bestiaryExpansion.ts';
import {
  BossAwakeningRegistry,
  BossAwakeningState,
  createInitialBossAwakeningRegistry,
  recoverInterruptedEvents,
  tickBossAwakeningRegistry,
} from './bossAwakeningSystem.ts';
import { getWorldTileByCoords } from './worldMap.ts';

export const THREAT_CHRONICLES_STORAGE_KEY = 'darkoria_threat_chronicles_v1';
export const THREAT_CHRONICLES_SCHEMA_VERSION = 1;

export type ThreatOutcome = 'vitoria' | 'derrota' | 'encerramento' | 'expiracao';

export interface ThreatHistoryEntry {
  eventInstanceId: string;
  eventName: string;
  bossId: string;
  bossName: string;
  region: BestiaryRegionId;
  coordsKey: string;
  mapName: string;
  outcome: ThreatOutcome;
  durationSec: number;
  timestampMs: number;
  playerParticipated: boolean;
  description: string;
  finalState: BossAwakeningState;
  rewardGold: number;
  rewardXp: number;
  firstKillCosmetic?: string;
}

export interface PerBossPlayerRecord {
  victories: number;
  defeats: number;
  lastOccurrenceMs: number | null;
}

export interface PlayerHuntStats {
  huntsStarted: number;
  bossesDefeated: number;
  victories: number;
  defeats: number;
  participations: number;
  totalGoldEarned: number;
  totalXpEarned: number;
  bestDurationSec: number | null;
  perBoss: Record<string, PerBossPlayerRecord>;
}

export interface ThreatChroniclesState {
  schemaVersion: number;
  registry: BossAwakeningRegistry;
  history: ThreatHistoryEntry[];
  playerStats: PlayerHuntStats;
}

export interface ThreatHistoryFilters {
  outcome: 'all' | ThreatOutcome;
  region: 'all' | BestiaryRegionId;
  bossId: 'all' | string;
}

export function createEmptyPlayerHuntStats(): PlayerHuntStats {
  return {
    huntsStarted: 0,
    bossesDefeated: 0,
    victories: 0,
    defeats: 0,
    participations: 0,
    totalGoldEarned: 0,
    totalXpEarned: 0,
    bestDurationSec: null,
    perBoss: {},
  };
}

export function createInitialThreatChroniclesState(
  nowMs = Date.now()
): ThreatChroniclesState {
  return {
    schemaVersion: THREAT_CHRONICLES_SCHEMA_VERSION,
    registry: createInitialBossAwakeningRegistry(nowMs),
    history: [], // Strictly ZERO fake historical records
    playerStats: createEmptyPlayerHuntStats(),
  };
}

/**
 * Safe loader compatible with missing/older/corrupt saves.
 */
export function loadThreatChroniclesState(
  nowMs = Date.now(),
  storageKey = THREAT_CHRONICLES_STORAGE_KEY
): ThreatChroniclesState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createInitialThreatChroniclesState(nowMs);
    }
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return createInitialThreatChroniclesState(nowMs);
    const parsed = JSON.parse(raw) as Partial<ThreatChroniclesState>;
    if (!parsed || typeof parsed !== 'object') {
      return createInitialThreatChroniclesState(nowMs);
    }

    const base = createInitialThreatChroniclesState(nowMs);
    const mergedRegistry: BossAwakeningRegistry = { ...base.registry };
    if (parsed.registry && typeof parsed.registry === 'object') {
      for (const bossId of Object.keys(base.registry)) {
        const saved = parsed.registry[bossId];
        if (saved && typeof saved === 'object' && typeof saved.state === 'string') {
          mergedRegistry[bossId] = { ...base.registry[bossId], ...saved };
        }
      }
    }

    const recovered = tickBossAwakeningRegistry(
      recoverInterruptedEvents(mergedRegistry, nowMs),
      nowMs
    );

    const history = Array.isArray(parsed.history)
      ? parsed.history.filter(
          (e): e is ThreatHistoryEntry =>
            Boolean(e) && typeof e.eventInstanceId === 'string' && typeof e.bossId === 'string'
        )
      : [];

    const playerStats: PlayerHuntStats = {
      ...createEmptyPlayerHuntStats(),
      ...(parsed.playerStats && typeof parsed.playerStats === 'object'
        ? parsed.playerStats
        : {}),
      perBoss:
        parsed.playerStats?.perBoss && typeof parsed.playerStats.perBoss === 'object'
          ? parsed.playerStats.perBoss
          : {},
    };

    return {
      schemaVersion: THREAT_CHRONICLES_SCHEMA_VERSION,
      registry: recovered,
      history,
      playerStats,
    };
  } catch {
    return createInitialThreatChroniclesState(nowMs);
  }
}

export function saveThreatChroniclesState(
  state: ThreatChroniclesState,
  storageKey = THREAT_CHRONICLES_STORAGE_KEY
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors safely on mobile webviews
  }
}

export function appendHistoryEntryUnique(
  state: ThreatChroniclesState,
  entry: ThreatHistoryEntry
): ThreatChroniclesState {
  if (state.history.some((h) => h.eventInstanceId === entry.eventInstanceId)) {
    return state;
  }
  return {
    ...state,
    history: [entry, ...state.history].slice(0, 120),
  };
}

export function recordHuntParticipationStart(
  state: ThreatChroniclesState,
  bossId: string,
  nowMs = Date.now()
): ThreatChroniclesState {
  const prev = state.playerStats.perBoss[bossId] ?? {
    victories: 0,
    defeats: 0,
    lastOccurrenceMs: null,
  };
  return {
    ...state,
    playerStats: {
      ...state.playerStats,
      huntsStarted: state.playerStats.huntsStarted + 1,
      participations: state.playerStats.participations + 1,
      perBoss: {
        ...state.playerStats.perBoss,
        [bossId]: { ...prev, lastOccurrenceMs: nowMs },
      },
    },
  };
}

export function recordBossOutcome(
  state: ThreatChroniclesState,
  bossId: string,
  outcome: ThreatOutcome,
  nowMs = Date.now(),
  options?: {
    playerParticipated?: boolean;
    durationSec?: number;
    rewardGold?: number;
    rewardXp?: number;
    firstKillCosmetic?: string;
    instanceId?: string;
  }
): ThreatChroniclesState {
  const bossDef = EXPANDED_CREATURE_MAP[bossId];
  const evMeta = REGIONAL_BOSS_EVENTS[bossId];
  const rt = state.registry[bossId];
  if (!bossDef || !rt) return state;

  const [xStr, yStr] = rt.coordsKey.split(',');
  const tile = getWorldTileByCoords(Number(xStr), Number(yStr));
  const eventInstanceId = options?.instanceId ?? rt.huntInstanceId ?? `${bossId}_${nowMs}`;
  const durationSec = Math.max(
    1,
    Math.round(options?.durationSec ?? (nowMs - rt.stateEnteredAtMs) / 1000)
  );
  const playerParticipated = Boolean(options?.playerParticipated);
  const rewardGold = outcome === 'vitoria' ? Math.max(0, options?.rewardGold ?? 0) : 0;
  const rewardXp = outcome === 'vitoria' ? Math.max(0, options?.rewardXp ?? 0) : 0;

  const entry: ThreatHistoryEntry = {
    eventInstanceId,
    eventName: evMeta?.invasionTag ?? `Caçada: ${bossDef.name}`,
    bossId,
    bossName: bossDef.name,
    region: bossDef.region,
    coordsKey: rt.coordsKey,
    mapName: tile?.name ?? rt.coordsKey,
    outcome,
    durationSec,
    timestampMs: nowMs,
    playerParticipated,
    description: bossDef.description,
    finalState: rt.state,
    rewardGold,
    rewardXp,
    firstKillCosmetic: options?.firstKillCosmetic,
  };

  // Prevent duplicate records & duplicate stat increments
  if (state.history.some((h) => h.eventInstanceId === eventInstanceId)) {
    return state;
  }

  const nextState = appendHistoryEntryUnique(state, entry);
  if (!playerParticipated) return nextState;

  const prevBoss = nextState.playerStats.perBoss[bossId] ?? {
    victories: 0,
    defeats: 0,
    lastOccurrenceMs: null,
  };
  const isVictory = outcome === 'vitoria';
  const isDefeat = outcome === 'derrota';
  const prevBest = nextState.playerStats.bestDurationSec;

  return {
    ...nextState,
    playerStats: {
      ...nextState.playerStats,
      bossesDefeated: nextState.playerStats.bossesDefeated + (isVictory ? 1 : 0),
      victories: nextState.playerStats.victories + (isVictory ? 1 : 0),
      defeats: nextState.playerStats.defeats + (isDefeat ? 1 : 0),
      totalGoldEarned: nextState.playerStats.totalGoldEarned + rewardGold,
      totalXpEarned: nextState.playerStats.totalXpEarned + rewardXp,
      bestDurationSec:
        isVictory && (prevBest === null || durationSec < prevBest)
          ? durationSec
          : prevBest,
      perBoss: {
        ...nextState.playerStats.perBoss,
        [bossId]: {
          victories: prevBoss.victories + (isVictory ? 1 : 0),
          defeats: prevBoss.defeats + (isDefeat ? 1 : 0),
          lastOccurrenceMs: nowMs,
        },
      },
    },
  };
}

export function filterThreatHistory(
  history: ThreatHistoryEntry[],
  filters: ThreatHistoryFilters
): ThreatHistoryEntry[] {
  return history.filter((item) => {
    if (filters.outcome !== 'all' && item.outcome !== filters.outcome) return false;
    if (filters.region !== 'all' && item.region !== filters.region) return false;
    if (filters.bossId !== 'all' && item.bossId !== filters.bossId) return false;
    return true;
  });
}

export function paginateThreatHistory(
  items: ThreatHistoryEntry[],
  page: number,
  pageSize = 8
): { pageItems: ThreatHistoryEntry[]; totalPages: number; currentPage: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const start = (currentPage - 1) * pageSize;
  return {
    pageItems: items.slice(start, start + pageSize),
    totalPages,
    currentPage,
  };
}
