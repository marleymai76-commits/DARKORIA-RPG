import { apiUrl } from '../config/apiConfig';
import {
  DragonEvolutionStage,
  DragonId,
  DragonPersistenceStatus,
  DragonSkillSlot,
  DragonTrainingAttribute,
} from '../types/game';
import {
  ensureServerSession,
  getAuthHeaders,
  invalidateServerSession,
  isRetryableSessionAuthError,
} from './clientAuth';
import type { ServerWalletBalances } from './economyApi';

export type IncubationAdvanceSource =
  | 'fragments'
  | 'essence'
  | 'mission'
  | 'match'
  | 'coins';

export interface ServerDragonLedgerEgg {
  eggId: DragonId;
  status: 'not_found' | 'found' | 'hatched';
  incubationProgress: number;
  incubationRequired: number;
  isIncubating: boolean;
  ownerPlayerId: string;
  updatedAt: number;
  signature?: string;
}

export interface ServerDragonLedgerRecord {
  dragonId: DragonId;
  ownerPlayerId: string;
  unlocked: boolean;
  level: number;
  xp: number;
  evolutionStage: DragonEvolutionStage;
  training: Record<DragonTrainingAttribute, number>;
  hatchedAt: number | null;
  updatedAt: number;
  signature?: string;
}

export interface DragonSyncStateResponse {
  synced: boolean;
  status: DragonPersistenceStatus;
  storageEngine: string;
  playerId: string;
  eggs?: Record<string, ServerDragonLedgerEgg>;
  dragons?: Record<string, ServerDragonLedgerRecord>;
}

export interface DragonIncubationSyncResult {
  synced: boolean;
  offline?: boolean;
  status: DragonPersistenceStatus;
  storageEngine: string;
  eggId: DragonId;
  incubationProgress?: number;
  incubationRequired?: number;
  isIncubating?: boolean;
  signature?: string;
  error?: string;
  serverBalances?: ServerWalletBalances;
}

function makeDragonIdempotencyKey(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Authoritative Dragon Collection & Incubation persistence client.
 * Communicates with the Express/Colyseus API (/api/dragons/*)
 * and distinguishes server-side 4xx business rejections from 'local_offline' network failures.
 */
class DragonPersistenceService {
  private lastKnownStatus: DragonPersistenceStatus = 'local_offline';
  private lastKnownEngine = 'local_browser_storage';

  public getLastStatus(): {
    status: DragonPersistenceStatus;
    storageEngine: string;
  } {
    return {
      status: this.lastKnownStatus,
      storageEngine: this.lastKnownEngine,
    };
  }

  private async postJson<T extends Record<string, unknown>>(
    path: string,
    playerId: string,
    body: Record<string, unknown>
  ): Promise<{ ok: boolean; statusCode: number; data: T; networkError: boolean }> {
    const execute = async (retryOnUnauthorized: boolean): Promise<Response> => {
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(apiUrl(path), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(body),
      });
      if (retryOnUnauthorized) {
        if (res.status === 401) {
          invalidateServerSession(playerId);
          await ensureServerSession(playerId, true);
          return execute(false);
        }
        if (res.status === 403) {
          const peek = (await res.clone().json().catch(() => ({}))) as { error?: unknown };
          if (isRetryableSessionAuthError(403, peek.error)) {
            invalidateServerSession(playerId);
            await ensureServerSession(playerId, true);
            return execute(false);
          }
        }
      }
      return res;
    };

    try {
      const res = await execute(true);
      const data = (await res.json().catch(() => ({}))) as T;
      return { ok: res.ok, statusCode: res.status, data, networkError: res.status >= 500 };
    } catch {
      return { ok: false, statusCode: 0, data: {} as T, networkError: true };
    }
  }

  public async fetchServerState(playerId: string): Promise<DragonSyncStateResponse> {
    try {
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(
        apiUrl(`/api/dragons/state/${encodeURIComponent(playerId)}`),
        {
          method: 'GET',
          headers: { Accept: 'application/json', ...authHeaders },
        }
      );
      if (!res.ok) {
        this.lastKnownStatus = 'local_offline';
        this.lastKnownEngine = 'local_browser_storage';
        return {
          synced: false,
          status: 'local_offline',
          storageEngine: 'local_browser_storage',
          playerId,
        };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        storageEngine?: string;
        eggs?: Record<string, ServerDragonLedgerEgg>;
        dragons?: Record<string, ServerDragonLedgerRecord>;
      };
      if (data.ok) {
        this.lastKnownStatus = 'server_synced';
        this.lastKnownEngine = data.storageEngine ?? 'colyseus_api';
        return {
          synced: true,
          status: 'server_synced',
          storageEngine: this.lastKnownEngine,
          playerId,
          eggs: data.eggs,
          dragons: data.dragons,
        };
      }
    } catch {
      // Network unreachable — fall back to local_offline
    }
    this.lastKnownStatus = 'local_offline';
    this.lastKnownEngine = 'local_browser_storage';
    return {
      synced: false,
      status: 'local_offline',
      storageEngine: 'local_browser_storage',
      playerId,
    };
  }

  public async startIncubation(
    playerId: string,
    eggId: DragonId,
    currentProgress: number
  ): Promise<DragonIncubationSyncResult> {
    const resp = await this.postJson<{
      ok?: boolean;
      storageEngine?: string;
      incubationProgress?: number;
      incubationRequired?: number;
      isIncubating?: boolean;
      signature?: string;
      error?: string;
    }>('/api/dragons/incubate/start', playerId, {
      playerId,
      eggId,
      currentProgress,
    });

    if (resp.networkError) {
      this.lastKnownStatus = 'local_offline';
      this.lastKnownEngine = 'local_browser_storage';
      return {
        synced: false,
        offline: true,
        status: 'local_offline',
        storageEngine: 'local_browser_storage',
        eggId,
        error: 'offline_fallback',
      };
    }

    this.lastKnownStatus = 'server_synced';
    this.lastKnownEngine = resp.data.storageEngine ?? 'colyseus_api';

    if (!resp.ok || !resp.data.ok) {
      return {
        synced: false,
        offline: false,
        status: 'server_synced',
        storageEngine: this.lastKnownEngine,
        eggId,
        error: resp.data.error ?? `http_${resp.statusCode}`,
      };
    }

    return {
      synced: true,
      offline: false,
      status: 'server_synced',
      storageEngine: this.lastKnownEngine,
      eggId,
      incubationProgress: resp.data.incubationProgress,
      incubationRequired: resp.data.incubationRequired,
      isIncubating: resp.data.isIncubating,
      signature: resp.data.signature,
    };
  }

  public async advanceIncubation(payload: {
    playerId: string;
    eggId: DragonId;
    source: IncubationAdvanceSource;
    delta: number;
    currentProgress: number;
    missionId?: string;
    idempotencyKey?: string;
  }): Promise<DragonIncubationSyncResult> {
    const body = {
      ...payload,
      idempotencyKey: payload.idempotencyKey ?? makeDragonIdempotencyKey(`inc_${payload.source}`),
    };
    const resp = await this.postJson<{
      ok?: boolean;
      storageEngine?: string;
      incubationProgress?: number;
      incubationRequired?: number;
      isIncubating?: boolean;
      signature?: string;
      error?: string;
      serverBalances?: ServerWalletBalances;
    }>('/api/dragons/incubate/advance', payload.playerId, body);

    if (resp.networkError) {
      this.lastKnownStatus = 'local_offline';
      this.lastKnownEngine = 'local_browser_storage';
      return {
        synced: false,
        offline: true,
        status: 'local_offline',
        storageEngine: 'local_browser_storage',
        eggId: payload.eggId,
        error: 'offline_fallback',
      };
    }

    this.lastKnownStatus = 'server_synced';
    this.lastKnownEngine = resp.data.storageEngine ?? 'colyseus_api';

    if (!resp.ok || !resp.data.ok) {
      return {
        synced: false,
        offline: false,
        status: 'server_synced',
        storageEngine: this.lastKnownEngine,
        eggId: payload.eggId,
        incubationProgress: resp.data.incubationProgress,
        incubationRequired: resp.data.incubationRequired,
        error: resp.data.error ?? `http_${resp.statusCode}`,
        serverBalances: resp.data.serverBalances,
      };
    }

    return {
      synced: true,
      offline: false,
      status: 'server_synced',
      storageEngine: this.lastKnownEngine,
      eggId: payload.eggId,
      incubationProgress: resp.data.incubationProgress,
      incubationRequired: resp.data.incubationRequired,
      isIncubating: resp.data.isIncubating,
      signature: resp.data.signature,
      serverBalances: resp.data.serverBalances,
    };
  }

  public async hatchEgg(
    playerId: string,
    eggId: DragonId
  ): Promise<DragonIncubationSyncResult & { hatchedAt?: number }> {
    const resp = await this.postJson<{
      ok?: boolean;
      storageEngine?: string;
      incubationProgress?: number;
      incubationRequired?: number;
      hatchedAt?: number;
      signature?: string;
      error?: string;
    }>('/api/dragons/hatch', playerId, { playerId, eggId });

    if (resp.networkError) {
      this.lastKnownStatus = 'local_offline';
      this.lastKnownEngine = 'local_browser_storage';
      return {
        synced: false,
        offline: true,
        status: 'local_offline',
        storageEngine: 'local_browser_storage',
        eggId,
        error: 'offline_fallback',
      };
    }

    this.lastKnownStatus = 'server_synced';
    this.lastKnownEngine = resp.data.storageEngine ?? 'colyseus_api';

    if (!resp.ok || !resp.data.ok) {
      return {
        synced: false,
        offline: false,
        status: 'server_synced',
        storageEngine: this.lastKnownEngine,
        eggId,
        incubationProgress: resp.data.incubationProgress,
        incubationRequired: resp.data.incubationRequired,
        error: resp.data.error ?? `http_${resp.statusCode}`,
      };
    }

    return {
      synced: true,
      offline: false,
      status: 'server_synced',
      storageEngine: this.lastKnownEngine,
      eggId,
      hatchedAt: resp.data.hatchedAt,
      signature: resp.data.signature,
    };
  }

  public async syncDragonEvolution(
    playerId: string,
    dragonId: DragonId,
    level: number,
    xp: number,
    options?: { consumeEssence?: boolean; idempotencyKey?: string }
  ): Promise<{
    synced: boolean;
    offline?: boolean;
    status: DragonPersistenceStatus;
    oldLevel?: number;
    level?: number;
    xp?: number;
    evolutionStage?: DragonEvolutionStage;
    signature?: string;
    error?: string;
    serverBalances?: ServerWalletBalances;
  }> {
    const consumeEssence = Boolean(options?.consumeEssence);
    const resp = await this.postJson<{
      ok?: boolean;
      oldLevel?: number;
      level?: number;
      xp?: number;
      evolutionStage?: DragonEvolutionStage;
      signature?: string;
      error?: string;
      serverBalances?: ServerWalletBalances;
    }>('/api/dragons/evolve', playerId, {
      playerId,
      dragonId,
      level,
      xp,
      consumeEssence,
      idempotencyKey: consumeEssence
        ? options?.idempotencyKey ?? makeDragonIdempotencyKey('evo')
        : undefined,
    });

    if (resp.networkError) {
      this.lastKnownStatus = 'local_offline';
      return {
        synced: false,
        offline: true,
        status: 'local_offline',
        error: 'offline_fallback',
      };
    }

    this.lastKnownStatus = 'server_synced';
    if (!resp.ok || !resp.data.ok) {
      return {
        synced: false,
        offline: false,
        status: 'server_synced',
        error: resp.data.error ?? `http_${resp.statusCode}`,
        serverBalances: resp.data.serverBalances,
      };
    }

    return {
      synced: true,
      offline: false,
      status: 'server_synced',
      oldLevel: resp.data.oldLevel,
      level: resp.data.level,
      xp: resp.data.xp,
      evolutionStage: resp.data.evolutionStage,
      signature: resp.data.signature,
      serverBalances: resp.data.serverBalances,
    };
  }

  public async syncDragonTraining(payload: {
    playerId: string;
    dragonId: DragonId;
    attribute: DragonTrainingAttribute;
    rank: number;
    level: number;
    xp: number;
    consumeResources?: boolean;
    idempotencyKey?: string;
  }): Promise<{
    synced: boolean;
    offline?: boolean;
    status: DragonPersistenceStatus;
    attribute?: DragonTrainingAttribute;
    rank?: number;
    training?: Record<DragonTrainingAttribute, number>;
    oldLevel?: number;
    level?: number;
    xp?: number;
    evolutionStage?: DragonEvolutionStage;
    signature?: string;
    error?: string;
    serverBalances?: ServerWalletBalances;
  }> {
    const consumeResources = payload.consumeResources ?? true;
    const resp = await this.postJson<{
      ok?: boolean;
      attribute?: DragonTrainingAttribute;
      rank?: number;
      training?: Record<DragonTrainingAttribute, number>;
      oldLevel?: number;
      level?: number;
      xp?: number;
      evolutionStage?: DragonEvolutionStage;
      signature?: string;
      error?: string;
      serverBalances?: ServerWalletBalances;
    }>('/api/dragons/train', payload.playerId, {
      ...payload,
      consumeResources,
      idempotencyKey: payload.idempotencyKey ?? makeDragonIdempotencyKey('train'),
    });

    if (resp.networkError) {
      this.lastKnownStatus = 'local_offline';
      return {
        synced: false,
        offline: true,
        status: 'local_offline',
        error: 'offline_fallback',
      };
    }

    this.lastKnownStatus = 'server_synced';
    if (!resp.ok || !resp.data.ok) {
      return {
        synced: false,
        offline: false,
        status: 'server_synced',
        error: resp.data.error ?? `http_${resp.statusCode}`,
        serverBalances: resp.data.serverBalances,
      };
    }

    return {
      synced: true,
      offline: false,
      status: 'server_synced',
      attribute: resp.data.attribute,
      rank: resp.data.rank,
      training: resp.data.training,
      oldLevel: resp.data.oldLevel,
      level: resp.data.level,
      xp: resp.data.xp,
      evolutionStage: resp.data.evolutionStage,
      signature: resp.data.signature,
      serverBalances: resp.data.serverBalances,
    };
  }

  public async validateDragonSkill(payload: {
    playerId: string;
    dragonId: DragonId;
    skillSlot: DragonSkillSlot;
    level: number;
  }): Promise<{
    synced: boolean;
    allowed: boolean;
    authoritativeLevel?: number;
    evolutionStage?: DragonEvolutionStage;
    retryAfterMs?: number;
    rejectionReason?: string;
    signature?: string;
  }> {
    try {
      const authHeaders = await getAuthHeaders(payload.playerId);
      const res = await fetch(apiUrl('/api/dragons/validate-skill'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        allowed?: boolean;
        authoritativeLevel?: number;
        evolutionStage?: DragonEvolutionStage;
        retryAfterMs?: number;
        rejectionReason?: string;
        signature?: string;
      };
      if (res.ok && data.ok && data.allowed) {
        this.lastKnownStatus = 'server_synced';
        return {
          synced: true,
          allowed: true,
          authoritativeLevel: data.authoritativeLevel,
          evolutionStage: data.evolutionStage,
          signature: data.signature,
        };
      }
      return {
        synced: true,
        allowed: false,
        authoritativeLevel: data.authoritativeLevel,
        evolutionStage: data.evolutionStage,
        retryAfterMs: data.retryAfterMs,
        rejectionReason: data.rejectionReason ?? `http_${res.status}`,
      };
    } catch {
      return {
        synced: false,
        allowed: true,
        rejectionReason: 'offline_fallback',
      };
    }
  }
}

export const dragonPersistenceService = new DragonPersistenceService();
