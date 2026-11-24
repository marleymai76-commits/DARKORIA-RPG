import {
  DragonEvolutionStage,
  DragonId,
  DragonPersistenceStatus,
  DragonSkillSlot,
  DragonTrainingAttribute,
} from '../types/game';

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
  status: DragonPersistenceStatus;
  storageEngine: string;
  eggId: DragonId;
  incubationProgress?: number;
  isIncubating?: boolean;
  signature?: string;
  error?: string;
}

/**
 * Firebase-free Dragon Collection & Incubation persistence client.
 * Communicates with the Colyseus-ready Node/Express API (/api/dragons/*)
 * structured for PostgreSQL (src/db/dragons_schema.sql).
 *
 * Explicitly reports 'server_synced' vs 'local_offline' so localStorage
 * is NEVER disguised as online persistence.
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

  public async fetchServerState(playerId: string): Promise<DragonSyncStateResponse> {
    try {
      const res = await fetch(
        `/api/dragons/state/${encodeURIComponent(playerId)}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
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
      // Network unreachable — honestly fall back to local_offline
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
    try {
      const res = await fetch('/api/dragons/incubate/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId,
          eggId,
          currentProgress,
        }),
      });
      if (!res.ok) {
        this.lastKnownStatus = 'local_offline';
        return {
          synced: false,
          status: 'local_offline',
          storageEngine: 'local_browser_storage',
          eggId,
          error: `http_${res.status}`,
        };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        storageEngine?: string;
        incubationProgress?: number;
        isIncubating?: boolean;
        signature?: string;
      };
      if (data.ok) {
        this.lastKnownStatus = 'server_synced';
        this.lastKnownEngine = data.storageEngine ?? 'colyseus_api';
        return {
          synced: true,
          status: 'server_synced',
          storageEngine: this.lastKnownEngine,
          eggId,
          incubationProgress: data.incubationProgress,
          isIncubating: data.isIncubating,
          signature: data.signature,
        };
      }
    } catch {
      // Offline fallback
    }
    this.lastKnownStatus = 'local_offline';
    return {
      synced: false,
      status: 'local_offline',
      storageEngine: 'local_browser_storage',
      eggId,
    };
  }

  public async advanceIncubation(payload: {
    playerId: string;
    eggId: DragonId;
    source: IncubationAdvanceSource;
    delta: number;
    currentProgress: number;
    missionId?: string;
  }): Promise<DragonIncubationSyncResult> {
    try {
      const res = await fetch('/api/dragons/incubate/advance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        this.lastKnownStatus = 'local_offline';
        return {
          synced: false,
          status: 'local_offline',
          storageEngine: 'local_browser_storage',
          eggId: payload.eggId,
          error: `http_${res.status}`,
        };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        storageEngine?: string;
        incubationProgress?: number;
        isIncubating?: boolean;
        signature?: string;
      };
      if (data.ok) {
        this.lastKnownStatus = 'server_synced';
        this.lastKnownEngine = data.storageEngine ?? 'colyseus_api';
        return {
          synced: true,
          status: 'server_synced',
          storageEngine: this.lastKnownEngine,
          eggId: payload.eggId,
          incubationProgress: data.incubationProgress,
          isIncubating: data.isIncubating,
          signature: data.signature,
        };
      }
    } catch {
      // Offline fallback
    }
    this.lastKnownStatus = 'local_offline';
    return {
      synced: false,
      status: 'local_offline',
      storageEngine: 'local_browser_storage',
      eggId: payload.eggId,
    };
  }

  public async hatchEgg(
    playerId: string,
    eggId: DragonId
  ): Promise<DragonIncubationSyncResult & { hatchedAt?: number }> {
    try {
      const res = await fetch('/api/dragons/hatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, eggId }),
      });
      if (!res.ok) {
        this.lastKnownStatus = 'local_offline';
        return {
          synced: false,
          status: 'local_offline',
          storageEngine: 'local_browser_storage',
          eggId,
          error: `http_${res.status}`,
        };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        storageEngine?: string;
        hatchedAt?: number;
        signature?: string;
      };
      if (data.ok) {
        this.lastKnownStatus = 'server_synced';
        this.lastKnownEngine = data.storageEngine ?? 'colyseus_api';
        return {
          synced: true,
          status: 'server_synced',
          storageEngine: this.lastKnownEngine,
          eggId,
          hatchedAt: data.hatchedAt,
          signature: data.signature,
        };
      }
    } catch {
      // Offline fallback
    }
    this.lastKnownStatus = 'local_offline';
    return {
      synced: false,
      status: 'local_offline',
      storageEngine: 'local_browser_storage',
      eggId,
    };
  }

  public async syncDragonEvolution(
    playerId: string,
    dragonId: DragonId,
    level: number,
    xp: number
  ): Promise<{
    synced: boolean;
    status: DragonPersistenceStatus;
    level?: number;
    evolutionStage?: string;
    signature?: string;
  }> {
    try {
      const res = await fetch('/api/dragons/evolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, dragonId, level, xp }),
      });
      if (!res.ok) {
        return { synced: false, status: 'local_offline' };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        level?: number;
        evolutionStage?: string;
        signature?: string;
      };
      if (data.ok) {
        this.lastKnownStatus = 'server_synced';
        return {
          synced: true,
          status: 'server_synced',
          level: data.level,
          evolutionStage: data.evolutionStage,
          signature: data.signature,
        };
      }
    } catch {
      // Offline fallback
    }
    return { synced: false, status: 'local_offline' };
  }

  public async syncDragonTraining(payload: {
    playerId: string;
    dragonId: DragonId;
    attribute: DragonTrainingAttribute;
    rank: number;
    level: number;
    xp: number;
  }): Promise<{
    synced: boolean;
    status: DragonPersistenceStatus;
    attribute?: DragonTrainingAttribute;
    rank?: number;
    evolutionStage?: string;
    signature?: string;
  }> {
    try {
      const res = await fetch('/api/dragons/train', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        return { synced: false, status: 'local_offline' };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        attribute?: DragonTrainingAttribute;
        rank?: number;
        evolutionStage?: string;
        signature?: string;
      };
      if (data.ok) {
        this.lastKnownStatus = 'server_synced';
        return {
          synced: true,
          status: 'server_synced',
          attribute: data.attribute,
          rank: data.rank,
          evolutionStage: data.evolutionStage,
          signature: data.signature,
        };
      }
    } catch {
      // Offline fallback
    }
    return { synced: false, status: 'local_offline' };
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
      const res = await fetch('/api/dragons/validate-skill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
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
