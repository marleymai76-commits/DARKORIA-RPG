import { useEffect, useMemo, useState } from 'react';
import {
  type ActiveSeasonalEventPayload,
  type SeasonalEventsBroadcastPayload,
  extractActiveSeasonalEventsFromState,
} from '../data/globalEventLocations.ts';
import {
  SEASONAL_EVENTS_CATALOG,
  type SeasonalEventsServerState,
  tickSeasonalEvents,
} from '../data/seasonalEventsCatalog.ts';
import { apiUrl } from '../config/apiConfig';
import { subscribeSeasonalEventsFromFirestore } from './firebaseLazy.ts';
import { multiplayerService } from './multiplayer.ts';

export interface GlobalSeasonalEventsState {
  activeEvents: ActiveSeasonalEventPayload[];
  serverNowMs: number;
  clientSyncedAtMs: number;
  lastChangeKind: SeasonalEventsBroadcastPayload['changeKind'];
  lastChangedEventId: string | null;
  pendingWorldAlert: ActiveSeasonalEventPayload | null;
  hydrated: boolean;
}

type StateListener = (state: GlobalSeasonalEventsState) => void;

const SEEN_STORAGE_PREFIX = 'darkoria_seen_event_alerts_';

export function getSeenAlertsStorageKey(playerId: string): string {
  return `${SEEN_STORAGE_PREFIX}${playerId || 'guest'}`;
}

export function readSeenAlertOccurrences(playerId: string): Set<string> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(getSeenAlertsStorageKey(playerId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function persistSeenAlertOccurrences(playerId: string, seen: Set<string>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const trimmed = Array.from(seen).slice(-120);
    window.localStorage.setItem(getSeenAlertsStorageKey(playerId), JSON.stringify(trimmed));
  } catch {
    // Non-fatal storage error
  }
}

/**
 * Pure selector determining whether a World Alert should pop for an occurrence & player.
 * Guarantees an occurrence triggers at most ONCE per player across map changes and reconnects.
 */
export function evaluateWorldAlertCandidate(
  activeEvents: ActiveSeasonalEventPayload[],
  seenOccurrences: Set<string>,
  nowMs: number
): ActiveSeasonalEventPayload | null {
  const candidates = activeEvents.filter((ev) => {
    if (ev.runtime?.status !== 'active') return false;
    if (ev.runtime.endsAtMs && ev.runtime.endsAtMs <= nowMs) return false;
    const occId = ev.runtime.currentOccurrenceId;
    if (!occId) return false;
    return !seenOccurrences.has(occId);
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => (b.runtime.startedAtMs ?? 0) - (a.runtime.startedAtMs ?? 0));
  return candidates[0] ?? null;
}

class GlobalSeasonalEventsSyncStore {
  private state: GlobalSeasonalEventsState = {
    activeEvents: [],
    serverNowMs: Date.now(),
    clientSyncedAtMs: Date.now(),
    lastChangeKind: 'snapshot',
    lastChangedEventId: null,
    pendingWorldAlert: null,
    hydrated: false,
  };

  private listeners = new Set<StateListener>();
  private currentPlayerId = 'guest';
  private seenOccurrences = new Set<string>();
  private lastUpdatedAtMs = 0;
  private wsUnsubscribe: (() => void) | null = null;
  private firestoreUnsubscribe: (() => void) | null = null;
  private bootstrapPromise: Promise<void> | null = null;
  private expirationTimer: number | null = null;

  private notify(): void {
    const snap = this.state;
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public getState(): GlobalSeasonalEventsState {
    return this.state;
  }

  public setPlayerContext(playerId: string): void {
    const normalized = playerId || 'guest';
    if (normalized !== this.currentPlayerId) {
      this.currentPlayerId = normalized;
      this.seenOccurrences = readSeenAlertOccurrences(normalized);
      // Re-evaluate pending alert against this player's seen records
      const nowMs = this.getLiveServerNowMs();
      const candidate = evaluateWorldAlertCandidate(
        this.state.activeEvents,
        this.seenOccurrences,
        nowMs
      );
      if (candidate !== this.state.pendingWorldAlert) {
        this.state = {
          ...this.state,
          pendingWorldAlert: candidate,
        };
        this.notify();
      }
    } else if (this.seenOccurrences.size === 0) {
      this.seenOccurrences = readSeenAlertOccurrences(normalized);
    }
    this.ensureListenersStarted();
  }

  public getLiveServerNowMs(): number {
    return this.state.serverNowMs + Math.max(0, Date.now() - this.state.clientSyncedAtMs);
  }

  public applyStateSnapshot(
    serverState: SeasonalEventsServerState,
    serverNowMs = Date.now(),
    changeKind: SeasonalEventsBroadcastPayload['changeKind'] = 'snapshot',
    changedEventId: string | null = null
  ): void {
    const ticked = tickSeasonalEvents(serverState, serverNowMs);
    const updatedAtMs = typeof ticked.updatedAtMs === 'number' ? ticked.updatedAtMs : serverNowMs;
    if (changeKind === 'snapshot' && updatedAtMs < this.lastUpdatedAtMs) {
      return;
    }
    const activeEvents = extractActiveSeasonalEventsFromState(
      ticked,
      SEASONAL_EVENTS_CATALOG,
      serverNowMs
    );
    this.applyServerPayload({
      serverNowMs,
      updatedAtMs,
      activeEvents,
      changeKind,
      changedEventId,
    });
  }

  public applyServerPayload(payload: SeasonalEventsBroadcastPayload): void {
    const incomingUpdatedAt =
      typeof payload.updatedAtMs === 'number' ? payload.updatedAtMs : null;
    if (
      payload.changeKind === 'snapshot' &&
      incomingUpdatedAt !== null &&
      incomingUpdatedAt < this.lastUpdatedAtMs
    ) {
      return;
    }
    if (incomingUpdatedAt !== null && incomingUpdatedAt >= this.lastUpdatedAtMs) {
      this.lastUpdatedAtMs = incomingUpdatedAt;
    }

    const serverNow = typeof payload.serverNowMs === 'number' ? payload.serverNowMs : Date.now();
    const validActive = (payload.activeEvents ?? []).filter(
      (ev) =>
        ev.runtime?.status === 'active' &&
        (!ev.runtime.endsAtMs || ev.runtime.endsAtMs > serverNow)
    );

    // If the currently displayed world alert event ended/deactivated, clear it cleanly
    let nextPendingAlert = this.state.pendingWorldAlert;
    if (nextPendingAlert) {
      const stillActive = validActive.find(
        (ev) =>
          ev.id === nextPendingAlert!.id &&
          ev.runtime.currentOccurrenceId === nextPendingAlert!.runtime.currentOccurrenceId
      );
      if (!stillActive) {
        nextPendingAlert = null;
      }
    }

    // Check if there is an unseen active occurrence for this player
    if (!nextPendingAlert) {
      nextPendingAlert = evaluateWorldAlertCandidate(validActive, this.seenOccurrences, serverNow);
    }

    this.state = {
      activeEvents: validActive,
      serverNowMs: serverNow,
      clientSyncedAtMs: Date.now(),
      lastChangeKind: payload.changeKind,
      lastChangedEventId: payload.changedEventId,
      pendingWorldAlert: nextPendingAlert,
      hydrated: true,
    };
    this.scheduleNextExpirationCheck();
    this.notify();
  }

  public dismissWorldAlert(occurrenceId?: string | null): void {
    const targetOcc =
      occurrenceId ?? this.state.pendingWorldAlert?.runtime.currentOccurrenceId ?? null;
    if (targetOcc) {
      this.seenOccurrences.add(targetOcc);
      persistSeenAlertOccurrences(this.currentPlayerId, this.seenOccurrences);
    }
    // Check if another unseen concurrent event still needs an alert, otherwise null
    const nextCandidate = evaluateWorldAlertCandidate(
      this.state.activeEvents,
      this.seenOccurrences,
      this.getLiveServerNowMs()
    );
    this.state = {
      ...this.state,
      pendingWorldAlert: nextCandidate,
    };
    this.notify();
  }

  public markAllActiveAlertsSeen(): void {
    let changed = false;
    for (const ev of this.state.activeEvents) {
      const occ = ev.runtime.currentOccurrenceId;
      if (occ && !this.seenOccurrences.has(occ)) {
        this.seenOccurrences.add(occ);
        changed = true;
      }
    }
    if (changed) {
      persistSeenAlertOccurrences(this.currentPlayerId, this.seenOccurrences);
    }
    if (this.state.pendingWorldAlert) {
      this.state = { ...this.state, pendingWorldAlert: null };
      this.notify();
    }
  }

  private scheduleNextExpirationCheck(): void {
    if (typeof window === 'undefined') return;
    if (this.expirationTimer !== null) {
      window.clearTimeout(this.expirationTimer);
      this.expirationTimer = null;
    }
    const nowMs = this.getLiveServerNowMs();
    let soonestEnd = Infinity;
    for (const ev of this.state.activeEvents) {
      if (ev.runtime.endsAtMs && ev.runtime.endsAtMs > nowMs) {
        soonestEnd = Math.min(soonestEnd, ev.runtime.endsAtMs);
      }
    }
    if (!Number.isFinite(soonestEnd)) return;
    const delay = Math.max(1000, Math.min(3_600_000, soonestEnd - nowMs + 1500));
    this.expirationTimer = window.setTimeout(() => {
      this.expirationTimer = null;
      void this.refreshFromServer();
    }, delay);
  }

  private ensureListenersStarted(): void {
    if (!this.wsUnsubscribe) {
      this.wsUnsubscribe = multiplayerService.onSeasonalEventsUpdate((payload) => {
        this.applyServerPayload(payload);
      });
    }
    if (!this.firestoreUnsubscribe && typeof window !== 'undefined') {
      // Firebase lazy: assina quando o chunk chegar (sem bloquear a splash).
      this.firestoreUnsubscribe = () => {};
      subscribeSeasonalEventsFromFirestore((firestoreState) => {
        this.applyStateSnapshot(firestoreState, Date.now(), 'snapshot', null);
      })
        .then((unsub) => {
          this.firestoreUnsubscribe = unsub;
        })
        .catch(() => {
          // Ignore in offline/non-browser environments
          this.firestoreUnsubscribe = null;
        });
    }
    if (!this.bootstrapPromise) {
      this.bootstrapPromise = this.refreshFromServer().finally(() => {
        this.bootstrapPromise = null;
      });
    }
  }

  public async refreshFromServer(): Promise<void> {
    try {
      if (typeof fetch !== 'function') return;
      const res = await fetch(apiUrl('/api/seasonal-events/active'));
      if (!res.ok) return;
      const data = (await res.json()) as {
        serverNowMs?: number;
        updatedAtMs?: number;
        activeEvents?: ActiveSeasonalEventPayload[];
      };
      this.applyServerPayload({
        serverNowMs: typeof data.serverNowMs === 'number' ? data.serverNowMs : Date.now(),
        updatedAtMs: typeof data.updatedAtMs === 'number' ? data.updatedAtMs : undefined,
        activeEvents: Array.isArray(data.activeEvents) ? data.activeEvents : [],
        changeKind: 'snapshot',
        changedEventId: null,
      });
    } catch {
      // Server offline/unreachable: Firestore onSnapshot keeps state alive
    }
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    this.ensureListenersStarted();
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const globalSeasonalEventsSync = new GlobalSeasonalEventsSyncStore();

export function useGlobalSeasonalEvents(playerId?: string): {
  activeEvents: ActiveSeasonalEventPayload[];
  serverNowMs: number;
  pendingWorldAlert: ActiveSeasonalEventPayload | null;
  dismissWorldAlert: (occurrenceId?: string | null) => void;
  hydrated: boolean;
} {
  const [state, setState] = useState<GlobalSeasonalEventsState>(() =>
    globalSeasonalEventsSync.getState()
  );
  const [minuteTick, setMinuteTick] = useState(0);

  useEffect(() => {
    if (playerId) {
      globalSeasonalEventsSync.setPlayerContext(playerId);
    }
    const unsub = globalSeasonalEventsSync.subscribe(setState);
    return unsub;
  }, [playerId]);

  useEffect(() => {
    if (state.activeEvents.length === 0) return;
    const id = window.setInterval(() => setMinuteTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, [state.activeEvents.length]);

  const liveServerNowMs = useMemo(
    () => state.serverNowMs + Math.max(0, Date.now() - state.clientSyncedAtMs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.serverNowMs, state.clientSyncedAtMs, minuteTick]
  );

  const visibleActive = useMemo(
    () =>
      state.activeEvents.filter(
        (ev) => !ev.runtime.endsAtMs || ev.runtime.endsAtMs > liveServerNowMs
      ),
    [state.activeEvents, liveServerNowMs]
  );

  return {
    activeEvents: visibleActive,
    serverNowMs: liveServerNowMs,
    pendingWorldAlert: state.pendingWorldAlert,
    dismissWorldAlert: (occId) => globalSeasonalEventsSync.dismissWorldAlert(occId),
    hydrated: state.hydrated,
  };
}
