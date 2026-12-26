import {
  AccountEggsSnapshotResponse,
  COLYSEUS_ROOM_NAME,
  RecordClueResponse,
  RecordGuardianDefeatResponse,
  StartExpeditionSessionResponse,
  ValidateEggDiscoveryResponse,
} from '../multiplayer/colyseusProtocol';
import { CampaignDifficulty, CampaignRegionId, DragonId, DragonSkillSlot, HeroId, MapId } from '../types/game';
import type { SeasonalEventsBroadcastPayload } from '../data/globalEventLocations';
import {
  ChatMessage,
  MultiplayerMode,
  MultiplayerRoomSummary,
  OnlinePlayerSummary,
  PvPDamageEvent,
  RemoteAnimState,
  RemoteDragonSkillEvent,
  RemotePlayer3DState,
  WorldBossLiveState,
} from '../types/multiplayer';
import { apiUrl, getWebSocketUrl } from '../config/apiConfig';
import { ensureServerSession, getAuthHeaders } from './clientAuth';
import { filterChatText } from './chatFilter';
import { dedupePresenceByPlayer, dedupedOnlineCount } from '../multiplayer/presence';

/**
 * Authoritative multiplayer client service (REST Expedition Validation + Live WebSocket Real-Time Engine).
 * - Holds the server-issued Bearer session token strictly in memory (never localStorage).
 * - Maintains a resilient auto-reconnecting WebSocket connection to /ws/multiplayer for:
 *   live presence, global/room chat, Co-op Dungeons, World Boss Raids, and PvP Arena.
 */

export interface RealtimeAuthIdentity {
  playerId: string;
  playerName: string;
  heroId: HeroId;
  heroLevel: number;
  accountLevel: number;
  powerScore: number;
  titleName: string;
  dragonId: DragonId | null;
  dragonLevel: number;
  guildTag: string;
}

export interface WorldBossDefeatedNotice {
  bossInstanceId: string;
  bossName: string;
  regionName: string;
  topContributorName: string;
  totalDamage: number;
  participantCount: number;
}

export interface PvPMatchEndedNotice {
  roomId: string;
  winnerClientId: string;
  winnerName: string;
  loserClientId: string;
  loserName: string;
}

export interface WorldChatMessage {
  id: string;
  channel: 'local' | 'global' | 'guild';
  senderId: string;
  senderName: string;
  guildTag?: string;
  text: string;
  timestamp: number;
  room?: string | null;
}

export interface AdminAnnouncement {
  id: string;
  text: string;
  sender: string;
  timestamp: number;
}

export interface RealtimeSnapshot {
  connected: boolean;
  reconnecting: boolean;
  pingMs: number | null;
  currentMapRoom: string | null;
  adminAnnouncement: AdminAnnouncement | null;
  clientId: string | null;
  onlineCount: number;
  onlinePlayers: OnlinePlayerSummary[];
  rooms: MultiplayerRoomSummary[];
  currentRoomId: string | null;
  worldBoss: WorldBossLiveState | null;
  globalChat: ChatMessage[];
  roomChat: ChatMessage[];
  localChat: WorldChatMessage[];
  guildChat: WorldChatMessage[];
  worldGlobalChat: WorldChatMessage[];
  seasonalEvents: SeasonalEventsBroadcastPayload | null;
  lastError: string | null;
}

type SnapshotListener = (snapshot: RealtimeSnapshot) => void;
type MatchStartListener = (room: MultiplayerRoomSummary) => void;
type PvPDamageListener = (event: PvPDamageEvent) => void;
type PvPEndListener = (notice: PvPMatchEndedNotice) => void;
type WorldBossDefeatedListener = (summary: WorldBossDefeatedNotice) => void;
type RemoteDragonSkillListener = (event: RemoteDragonSkillEvent) => void;
type SeasonalEventsListener = (payload: SeasonalEventsBroadcastPayload) => void;

class DarkoriaMultiplayerService {
  private authToken: string | null = null;
  private activeSessionId: string | null = null;
  private activeRegionId: CampaignRegionId | null = null;
  private colyseusEndpoint: string | null = null;

  // --- Real-Time WebSocket State ---
  private ws: WebSocket | null = null;
  private identity: RealtimeAuthIdentity | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private shouldStayConnected = false;
  private seenChatIds = new Set<string>();
  private lastStateSentAt = 0;

  private snapshot: RealtimeSnapshot = {
    connected: false,
    reconnecting: false,
    pingMs: null,
    currentMapRoom: null,
    adminAnnouncement: null,
    clientId: null,
    onlineCount: 0,
    onlinePlayers: [],
    rooms: [],
    currentRoomId: null,
    worldBoss: null,
    globalChat: [],
    roomChat: [],
    localChat: [],
    guildChat: [],
    worldGlobalChat: [],
    seasonalEvents: null,
    lastError: null,
  };
  private lastMapMoveSentAt = 0;

  // Real-time 3D remote players map (mutated smoothly for 60 FPS scene reads without React re-renders)
  private remotePlayers = new Map<string, RemotePlayer3DState>();

  private snapshotListeners = new Set<SnapshotListener>();
  private matchStartListeners = new Set<MatchStartListener>();
  private pvpDamageListeners = new Set<PvPDamageListener>();
  private pvpEndListeners = new Set<PvPEndListener>();
  private worldBossDefeatedListeners = new Set<WorldBossDefeatedListener>();
  private remoteDragonSkillListeners = new Set<RemoteDragonSkillListener>();
  private seasonalEventListeners = new Set<SeasonalEventsListener>();

  // =========================================================================
  // 1. Authoritative Expedition Egg REST API (preserved 100%)
  // =========================================================================

  public getColyseusStatus(): {
    roomName: string;
    endpoint: string | null;
    sessionActive: boolean;
  } {
    return {
      roomName: COLYSEUS_ROOM_NAME,
      endpoint: this.colyseusEndpoint,
      sessionActive: Boolean(this.activeSessionId && this.authToken),
    };
  }

  public async startExpeditionSession(
    playerId: string,
    regionId: CampaignRegionId
  ): Promise<StartExpeditionSessionResponse | null> {
    try {
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(apiUrl('/api/multiplayer/session'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ playerId, regionId }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as StartExpeditionSessionResponse;
      if (data.ok && data.authToken && data.sessionId) {
        this.authToken = data.authToken;
        this.activeSessionId = data.sessionId;
        this.activeRegionId = regionId;
        this.colyseusEndpoint = data.colyseusEndpoint ?? null;
        return data;
      }
      return null;
    } catch {
      return null;
    }
  }

  public async recordClueFound(
    playerId: string,
    regionId: CampaignRegionId,
    clueIndex: number
  ): Promise<RecordClueResponse | null> {
    if (!this.authToken || !this.activeSessionId || this.activeRegionId !== regionId) {
      await this.startExpeditionSession(playerId, regionId);
    }
    if (!this.authToken || !this.activeSessionId) return null;

    try {
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(apiUrl('/api/multiplayer/clue'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
          ...authHeaders,
        },
        body: JSON.stringify({
          sessionId: this.activeSessionId,
          playerId,
          regionId,
          clueIndex,
        }),
      });
      if (!res.ok) return null;
      return (await res.json()) as RecordClueResponse;
    } catch {
      return null;
    }
  }

  public async recordGuardianDefeated(
    playerId: string,
    regionId: CampaignRegionId,
    bossDefeated = false
  ): Promise<RecordGuardianDefeatResponse | null> {
    if (!this.authToken || !this.activeSessionId || this.activeRegionId !== regionId) {
      return null;
    }
    try {
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(apiUrl('/api/multiplayer/guardian-defeated'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
          ...authHeaders,
        },
        body: JSON.stringify({
          sessionId: this.activeSessionId,
          playerId,
          regionId,
          bossDefeated,
        }),
      });
      if (!res.ok) return null;
      return (await res.json()) as RecordGuardianDefeatResponse;
    } catch {
      return null;
    }
  }

  public async validateEggDiscovery(
    playerId: string,
    regionId: CampaignRegionId,
    eggId: DragonId
  ): Promise<ValidateEggDiscoveryResponse> {
    if (!this.authToken || !this.activeSessionId) {
      return {
        ok: false,
        verified: false,
        ownerPlayerId: playerId,
        eggId,
        regionId,
        rejectionReason: 'offline_or_uninitialized_session',
      };
    }

    try {
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(apiUrl('/api/multiplayer/validate-egg-discovery'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
          ...authHeaders,
        },
        body: JSON.stringify({
          sessionId: this.activeSessionId,
          playerId,
          regionId,
          eggId,
        }),
      });
      return (await res.json()) as ValidateEggDiscoveryResponse;
    } catch {
      return {
        ok: false,
        verified: false,
        ownerPlayerId: playerId,
        eggId,
        regionId,
        rejectionReason: 'network_unavailable',
      };
    }
  }

  public async fetchAccountVerifiedEggs(
    playerId: string
  ): Promise<AccountEggsSnapshotResponse | null> {
    if (!this.authToken) return null;
    try {
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(
        apiUrl(`/api/multiplayer/account/${encodeURIComponent(playerId)}/eggs`),
        {
          headers: {
            Authorization: `Bearer ${this.authToken}`,
            ...authHeaders,
          },
        }
      );
      if (!res.ok) return null;
      return (await res.json()) as AccountEggsSnapshotResponse;
    } catch {
      return null;
    }
  }

  // =========================================================================
  // 2. Real-Time WebSocket Multiplayer Engine (Rooms, Chat, World Boss, PvP)
  // =========================================================================

  public getSnapshot(): RealtimeSnapshot {
    return this.snapshot;
  }

  public getRemotePlayers(): RemotePlayer3DState[] {
    const now = performance.now();
    const active: RemotePlayer3DState[] = [];
    for (const [id, rp] of this.remotePlayers) {
      if (now - rp.lastSeenMs > 12000) {
        this.remotePlayers.delete(id);
        continue;
      }
      active.push(rp);
    }
    return active;
  }

  public clearRemotePlayers(): void {
    this.remotePlayers.clear();
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  public onMatchStarted(listener: MatchStartListener): () => void {
    this.matchStartListeners.add(listener);
    return () => {
      this.matchStartListeners.delete(listener);
    };
  }

  public onPvPDamage(listener: PvPDamageListener): () => void {
    this.pvpDamageListeners.add(listener);
    return () => {
      this.pvpDamageListeners.delete(listener);
    };
  }

  public onPvPMatchEnded(listener: PvPEndListener): () => void {
    this.pvpEndListeners.add(listener);
    return () => {
      this.pvpEndListeners.delete(listener);
    };
  }

  public onWorldBossDefeated(listener: WorldBossDefeatedListener): () => void {
    this.worldBossDefeatedListeners.add(listener);
    return () => {
      this.worldBossDefeatedListeners.delete(listener);
    };
  }

  public onRemoteDragonSkill(listener: RemoteDragonSkillListener): () => void {
    this.remoteDragonSkillListeners.add(listener);
    return () => {
      this.remoteDragonSkillListeners.delete(listener);
    };
  }

  public onSeasonalEventsUpdate(listener: SeasonalEventsListener): () => void {
    this.seasonalEventListeners.add(listener);
    if (this.snapshot.seasonalEvents) {
      listener(this.snapshot.seasonalEvents);
    }
    return () => {
      this.seasonalEventListeners.delete(listener);
    };
  }

  private emitSnapshot(): void {
    const next = { ...this.snapshot };
    this.snapshot = next;
    for (const listener of this.snapshotListeners) {
      listener(next);
    }
  }

  private async sendAuthenticatedIdentity(identity: RealtimeAuthIdentity): Promise<void> {
    const session = await ensureServerSession(identity.playerId);
    if (
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.identity?.playerId === identity.playerId
    ) {
      this.send({
        type: 'auth',
        ...identity,
        wsToken: session?.wsToken ?? '',
      });
    }
  }

  public connectRealtime(identity: RealtimeAuthIdentity): void {
    this.identity = identity;
    this.shouldStayConnected = true;
    void ensureServerSession(identity.playerId);

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      void this.sendAuthenticatedIdentity(identity);
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    this.openSocket();
  }

  public updateIdentity(identity: RealtimeAuthIdentity): void {
    this.identity = identity;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      void this.sendAuthenticatedIdentity(identity);
    }
  }

  public disconnectRealtime(): void {
    this.shouldStayConnected = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.remotePlayers.clear();
    this.snapshot = {
      ...this.snapshot,
      connected: false,
      reconnecting: false,
      currentRoomId: null,
    };
    this.emitSnapshot();
  }

  private pendingMapRoom: { x: number; y: number; px: number; py: number } | null = null;

  private buildWebSocketUrl(): string {
    return getWebSocketUrl(this.colyseusEndpoint);
  }

  private scheduleReconnect(): void {
    if (!this.shouldStayConnected) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const delay = Math.min(8000, 900 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 12);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldStayConnected) {
        this.openSocket();
      }
    }, delay);
  }

  private openSocket(): void {
    if (typeof window === 'undefined') return;
    const wsUrl = this.buildWebSocketUrl();

    try {
      if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
        return;
      }
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.snapshot = {
          ...this.snapshot,
          connected: true,
          reconnecting: false,
          lastError: null,
        };
        if (this.identity) {
          void this.sendAuthenticatedIdentity(this.identity);
        }
        this.emitSnapshot();
      };

      socket.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
          this.handleServerMessage(msg);
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
        this.snapshot = {
          ...this.snapshot,
          connected: false,
          reconnecting: this.shouldStayConnected,
        };
        this.emitSnapshot();
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        // Socket close handler triggers reconnect cleanly
      };
    } catch {
      this.ws = null;
      this.snapshot = {
        ...this.snapshot,
        connected: false,
        reconnecting: this.shouldStayConnected,
        lastError: 'Não foi possível conectar ao servidor em tempo real.',
      };
      this.emitSnapshot();
      this.scheduleReconnect();
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleServerMessage(msg: Record<string, unknown>): void {
    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'welcome') {
      const presence = msg.presence as
        | { onlineCount?: number; players?: OnlinePlayerSummary[] }
        | undefined;
      const globalChat = Array.isArray(msg.globalChat) ? (msg.globalChat as ChatMessage[]) : [];
      for (const m of globalChat) this.seenChatIds.add(m.id);

      const seasonalEvents =
        msg.seasonalEvents && typeof msg.seasonalEvents === 'object'
          ? (msg.seasonalEvents as SeasonalEventsBroadcastPayload)
          : this.snapshot.seasonalEvents;

      const rawPresencePlayers = presence?.players ?? [];
      const dedupedPresencePlayers = dedupePresenceByPlayer(rawPresencePlayers);
      this.snapshot = {
        ...this.snapshot,
        connected: true,
        reconnecting: false,
        clientId: typeof msg.clientId === 'string' ? msg.clientId : this.snapshot.clientId,
        onlineCount: dedupedOnlineCount(
          presence?.onlineCount ?? dedupedPresencePlayers.length,
          rawPresencePlayers.length,
          dedupedPresencePlayers.length
        ),
        onlinePlayers: dedupedPresencePlayers,
        rooms: Array.isArray(msg.rooms) ? (msg.rooms as MultiplayerRoomSummary[]) : [],
        worldBoss: (msg.worldBoss as WorldBossLiveState | undefined) ?? this.snapshot.worldBoss,
        globalChat,
        seasonalEvents,
        lastError: null,
      };
      this.emitSnapshot();
      if (seasonalEvents) {
        for (const listener of this.seasonalEventListeners) {
          listener(seasonalEvents);
        }
      }
      // Server sends 'welcome' once auth is verified; immediately join any pending open-world quadrant and measure ping.
      if (this.pendingMapRoom) {
        const { x, y, px, py } = this.pendingMapRoom;
        this.send({ type: 'join_map', x, y, px: Math.round(px), py: Math.round(py) });
      }
      this.sendPing();
      return;
    }

    if (type === 'presence_update') {
      const rawPlayers = Array.isArray(msg.players)
        ? (msg.players as OnlinePlayerSummary[])
        : null;
      const dedupedPlayers = rawPlayers ? dedupePresenceByPlayer(rawPlayers) : null;
      this.snapshot = {
        ...this.snapshot,
        onlineCount:
          typeof msg.onlineCount === 'number'
            ? rawPlayers && dedupedPlayers
              ? dedupedOnlineCount(msg.onlineCount, rawPlayers.length, dedupedPlayers.length)
              : msg.onlineCount
            : this.snapshot.onlineCount,
        onlinePlayers: dedupedPlayers ?? this.snapshot.onlinePlayers,
      };
      this.emitSnapshot();
      return;
    }

    if (type === 'rooms_update') {
      const rooms = Array.isArray(msg.rooms) ? (msg.rooms as MultiplayerRoomSummary[]) : [];
      const stillInRoom =
        this.snapshot.currentRoomId &&
        rooms.some(
          (r) =>
            r.roomId === this.snapshot.currentRoomId &&
            r.members.some((m) => m.clientId === this.snapshot.clientId)
        );
      this.snapshot = {
        ...this.snapshot,
        rooms,
        currentRoomId: stillInRoom ? this.snapshot.currentRoomId : null,
      };
      this.emitSnapshot();
      return;
    }

    if (type === 'room_joined') {
      const room = msg.room as MultiplayerRoomSummary | undefined;
      const roomChat = Array.isArray(msg.roomChat) ? (msg.roomChat as ChatMessage[]) : [];
      for (const m of roomChat) this.seenChatIds.add(m.id);
      if (room) {
        this.remotePlayers.clear();
        this.snapshot = {
          ...this.snapshot,
          currentRoomId: room.roomId,
          roomChat,
          lastError: null,
        };
        this.emitSnapshot();
      }
      return;
    }

    if (type === 'room_left') {
      this.remotePlayers.clear();
      this.snapshot = {
        ...this.snapshot,
        currentRoomId: null,
        roomChat: [],
      };
      this.emitSnapshot();
      return;
    }

    if (type === 'pong') {
      const ts = Number(msg.ts);
      if (Number.isFinite(ts) && ts > 0) {
        const rtt = Math.max(1, Math.min(9999, Date.now() - ts));
        this.snapshot = { ...this.snapshot, pingMs: rtt };
        this.emitSnapshot();
      }
      return;
    }

    if (type === 'map_players_snapshot') {
      const roomKey = typeof msg.room === 'string' ? msg.room : null;
      const list = Array.isArray(msg.players) ? (msg.players as Array<Record<string, unknown>>) : [];
      this.remotePlayers.clear();
      const now = performance.now();
      for (const p of list) {
        const cid = typeof p.clientId === 'string' ? p.clientId : '';
        if (!cid || cid === this.snapshot.clientId) continue;
        this.remotePlayers.set(cid, {
          clientId: cid,
          playerId: typeof p.playerId === 'string' ? p.playerId : cid,
          playerName: typeof p.playerName === 'string' ? p.playerName : 'Caçador',
          heroId: (p.heroId as RemotePlayer3DState['heroId']) ?? 'kael',
          x: Number(p.x) || 900,
          y: Number(p.y) || 900,
          facingAngle: Number(p.facingAngle) || 0,
          hp: 100,
          maxHp: 100,
          level: Number(p.heroLevel) || 1,
          dragonId: (p.dragonId as DragonId | null) ?? null,
          dragonLevel: Number(p.dragonLevel) || 1,
          dragonStage: (p.dragonStage as RemotePlayer3DState['dragonStage']) ?? null,
          animState: (p.animState as RemoteAnimState) ?? 'idle',
          isAttacking: false,
          activeSkillSlot: null,
          activeDragonSkillSlot: null,
          mountPhase: typeof p.mountPhase === 'string' ? p.mountPhase : null,
          mountAltitude: Number.isFinite(Number(p.mountAltitude)) ? Number(p.mountAltitude) : 0,
          isEnemyInPvP: false,
          lastSeenMs: now,
        });
      }
      this.snapshot = { ...this.snapshot, currentMapRoom: roomKey, localChat: [] };
      this.emitSnapshot();
      return;
    }

    if (type === 'map_player_joined' || type === 'map_player_moved') {
      const p = msg.player as Record<string, unknown> | undefined;
      if (!p || typeof p.clientId !== 'string' || p.clientId === this.snapshot.clientId) return;
      const now = performance.now();
      this.remotePlayers.set(p.clientId, {
        clientId: p.clientId,
        playerId: typeof p.playerId === 'string' ? p.playerId : p.clientId,
        playerName: typeof p.playerName === 'string' ? p.playerName : 'Caçador',
        heroId: (p.heroId as RemotePlayer3DState['heroId']) ?? 'kael',
        x: Number(p.x) || 900,
        y: Number(p.y) || 900,
        facingAngle: Number(p.facingAngle) || 0,
        hp: 100,
        maxHp: 100,
        level: Number(p.heroLevel) || 1,
        dragonId: (p.dragonId as DragonId | null) ?? null,
        dragonLevel: Number(p.dragonLevel) || 1,
        dragonStage: (p.dragonStage as RemotePlayer3DState['dragonStage']) ?? null,
        animState: (p.animState as RemoteAnimState) ?? 'idle',
        isAttacking: false,
        activeSkillSlot: null,
        activeDragonSkillSlot: null,
        mountPhase: typeof p.mountPhase === 'string' ? p.mountPhase : null,
        mountAltitude: Number.isFinite(Number(p.mountAltitude)) ? Number(p.mountAltitude) : 0,
        isEnemyInPvP: false,
        lastSeenMs: now,
      });
      return;
    }

    if (type === 'map_player_left') {
      const cid = typeof msg.clientId === 'string' ? msg.clientId : '';
      if (cid) this.remotePlayers.delete(cid);
      return;
    }

    if (type === 'world_chat_message') {
      const chat = msg.message as WorldChatMessage | undefined;
      if (!chat || this.seenChatIds.has(chat.id)) return;
      this.seenChatIds.add(chat.id);
      if (chat.channel === 'local') {
        this.snapshot = {
          ...this.snapshot,
          localChat: [...this.snapshot.localChat, chat].slice(-40),
        };
      } else if (chat.channel === 'guild') {
        this.snapshot = {
          ...this.snapshot,
          guildChat: [...this.snapshot.guildChat, chat].slice(-40),
        };
      } else {
        this.snapshot = {
          ...this.snapshot,
          worldGlobalChat: [...this.snapshot.worldGlobalChat, chat].slice(-50),
        };
      }
      this.emitSnapshot();
      return;
    }

    if (type === 'chat_message') {
      const chat = msg.message as ChatMessage | undefined;
      if (!chat || this.seenChatIds.has(chat.id)) return;
      this.seenChatIds.add(chat.id);
      if (this.seenChatIds.size > 400) {
        const first = this.seenChatIds.values().next().value;
        if (first) this.seenChatIds.delete(first);
      }

      if (chat.channel === 'room') {
        this.snapshot = {
          ...this.snapshot,
          roomChat: [...this.snapshot.roomChat, chat].slice(-40),
        };
      } else {
        this.snapshot = {
          ...this.snapshot,
          globalChat: [...this.snapshot.globalChat, chat].slice(-50),
        };
      }
      this.emitSnapshot();
      return;
    }

    if (type === 'match_started') {
      const room = msg.room as MultiplayerRoomSummary | undefined;
      if (!room) return;
      this.remotePlayers.clear();
      // Pre-populate other room members immediately so they appear on frame 1 in 3D
      const now = performance.now();
      for (const m of room.members) {
        if (m.clientId === this.snapshot.clientId) continue;
        this.remotePlayers.set(m.clientId, {
          clientId: m.clientId,
          playerId: m.playerId,
          playerName: m.playerName,
          heroId: m.heroId,
          x: m.x,
          y: m.y,
          facingAngle: m.facingAngle,
          hp: m.hp,
          maxHp: m.maxHp,
          level: m.heroLevel,
          animState: m.animState,
          isAttacking: m.isAttacking,
          activeSkillSlot: m.activeSkillSlot,
          dragonId: m.dragonId,
          dragonLevel: m.dragonLevel,
          dragonStage: m.dragonStage,
          activeDragonSkillSlot: m.activeDragonSkillSlot,
          isEnemyInPvP: room.mode === 'pvp_arena',
          lastSeenMs: now,
        });
      }
      for (const listener of this.matchStartListeners) {
        listener(room);
      }
      return;
    }

    if (type === 'room_player_state') {
      const p = msg.player as Omit<RemotePlayer3DState, 'lastSeenMs'> | undefined;
      if (!p || p.clientId === this.snapshot.clientId) return;
      const existing = this.remotePlayers.get(p.clientId);
      this.remotePlayers.set(p.clientId, {
        ...p,
        dragonId: p.dragonId ?? existing?.dragonId ?? null,
        dragonLevel: p.dragonLevel ?? existing?.dragonLevel ?? 1,
        dragonStage: p.dragonStage ?? existing?.dragonStage ?? null,
        activeDragonSkillSlot: p.activeDragonSkillSlot ?? null,
        lastSeenMs: performance.now(),
      });
      return;
    }

    if (type === 'room_dragon_skill') {
      const ev = msg.event as RemoteDragonSkillEvent | undefined;
      if (!ev || ev.clientId === this.snapshot.clientId) return;
      const remote = this.remotePlayers.get(ev.clientId);
      if (remote) {
        remote.dragonId = ev.dragonId;
        remote.dragonLevel = ev.dragonLevel;
        remote.dragonStage = ev.dragonStage;
        remote.activeDragonSkillSlot = ev.skillSlot;
        remote.lastSeenMs = performance.now();
      }
      for (const listener of this.remoteDragonSkillListeners) {
        listener(ev);
      }
      return;
    }

    if (type === 'room_player_left') {
      const cid = typeof msg.clientId === 'string' ? msg.clientId : '';
      if (cid) this.remotePlayers.delete(cid);
      return;
    }

    if (type === 'world_boss_update') {
      const wb = msg.worldBoss as WorldBossLiveState | undefined;
      if (wb) {
        this.snapshot = {
          ...this.snapshot,
          worldBoss: wb,
        };
        this.emitSnapshot();
      }
      return;
    }

    if (type === 'world_boss_defeated') {
      const wb = msg.worldBoss as WorldBossLiveState | undefined;
      const summary = msg.summary as WorldBossDefeatedNotice | undefined;
      if (wb) {
        this.snapshot = { ...this.snapshot, worldBoss: wb };
        this.emitSnapshot();
      }
      if (summary) {
        for (const listener of this.worldBossDefeatedListeners) {
          listener(summary);
        }
      }
      return;
    }

    if (type === 'pvp_damage') {
      const ev = msg.event as PvPDamageEvent | undefined;
      if (!ev) return;
      const remoteTarget = this.remotePlayers.get(ev.targetClientId);
      if (remoteTarget) {
        remoteTarget.hp = ev.targetRemainingHp;
      }
      for (const listener of this.pvpDamageListeners) {
        listener(ev);
      }
      return;
    }

    if (type === 'pvp_match_ended') {
      const notice: PvPMatchEndedNotice = {
        roomId: String(msg.roomId ?? ''),
        winnerClientId: String(msg.winnerClientId ?? ''),
        winnerName: String(msg.winnerName ?? 'Caçador'),
        loserClientId: String(msg.loserClientId ?? ''),
        loserName: String(msg.loserName ?? 'Oponente'),
      };
      for (const listener of this.pvpEndListeners) {
        listener(notice);
      }
      return;
    }

    if (type === 'admin_announcement') {
      const ann = msg.announcement as AdminAnnouncement | undefined;
      if (ann && typeof ann.text === 'string' && ann.text.trim()) {
        this.snapshot = {
          ...this.snapshot,
          adminAnnouncement: {
            id: String(ann.id ?? Date.now()),
            text: ann.text.trim().slice(0, 260),
            sender: typeof ann.sender === 'string' ? ann.sender : 'Administração',
            timestamp: Number(ann.timestamp) || Date.now(),
          },
        };
        this.emitSnapshot();
      }
      return;
    }

    if (type === 'seasonal_events_update') {
      const payload: SeasonalEventsBroadcastPayload = {
        serverNowMs: typeof msg.serverNowMs === 'number' ? msg.serverNowMs : Date.now(),
        activeEvents: Array.isArray(msg.activeEvents)
          ? (msg.activeEvents as SeasonalEventsBroadcastPayload['activeEvents'])
          : [],
        changeKind: (typeof msg.changeKind === 'string'
          ? msg.changeKind
          : 'snapshot') as SeasonalEventsBroadcastPayload['changeKind'],
        changedEventId: typeof msg.changedEventId === 'string' ? msg.changedEventId : null,
      };
      this.snapshot = {
        ...this.snapshot,
        seasonalEvents: payload,
      };
      this.emitSnapshot();
      for (const listener of this.seasonalEventListeners) {
        listener(payload);
      }
      return;
    }

    if (type === 'admin_chat_deleted') {
      const mid = typeof msg.messageId === 'string' ? msg.messageId : '';
      if (mid) {
        this.snapshot = {
          ...this.snapshot,
          globalChat: this.snapshot.globalChat.filter((m) => m.id !== mid),
          roomChat: this.snapshot.roomChat.filter((m) => m.id !== mid),
          localChat: this.snapshot.localChat.filter((m) => m.id !== mid),
          worldGlobalChat: this.snapshot.worldGlobalChat.filter((m) => m.id !== mid),
          guildChat: this.snapshot.guildChat.filter((m) => m.id !== mid),
        };
        this.emitSnapshot();
      }
      return;
    }

    if (type === 'admin_kicked') {
      this.shouldStayConnected = false;
      const reason = typeof msg.reason === 'string' ? msg.reason : 'Desconectado pela administração.';
      this.snapshot = {
        ...this.snapshot,
        connected: false,
        reconnecting: false,
        lastError: reason,
      };
      this.emitSnapshot();
      return;
    }

    if (type === 'error') {
      this.snapshot = {
        ...this.snapshot,
        lastError: typeof msg.message === 'string' ? msg.message : 'Erro no servidor multiplayer.',
      };
      this.emitSnapshot();
    }
  }

  public dismissAdminAnnouncement(): void {
    if (!this.snapshot.adminAnnouncement) return;
    this.snapshot = { ...this.snapshot, adminAnnouncement: null };
    this.emitSnapshot();
  }

  // --- Client Actions ---

  public sendChatMessage(channel: 'global' | 'room', text: string): void {
    const clean = filterChatText(text.trim().slice(0, 220)).text;
    if (!clean) return;
    this.send({ type: 'chat_send', channel, text: clean });
  }

  public createRoom(
    mode: MultiplayerMode,
    mapId: MapId,
    name?: string,
    campaignStageId?: string | null,
    campaignDifficulty?: CampaignDifficulty | null
  ): void {
    this.send({
      type: 'room_create',
      mode,
      mapId,
      name,
      campaignStageId: campaignStageId ?? null,
      campaignDifficulty: campaignDifficulty ?? null,
    });
  }

  public joinRoom(roomId: string): void {
    this.send({ type: 'room_join', roomId });
  }

  public leaveRoom(): void {
    this.send({ type: 'room_leave' });
  }

  public toggleReady(ready?: boolean): void {
    this.send({ type: 'room_ready', ready });
  }

  public startRoomMatch(): void {
    this.send({ type: 'room_start' });
  }

  public returnToRoomLobby(): void {
    this.remotePlayers.clear();
    this.send({ type: 'room_return_lobby' });
  }

  public sendPlayerCombatState(state: {
    x: number;
    y: number;
    facingAngle: number;
    hp: number;
    maxHp: number;
    level: number;
    animState: RemoteAnimState;
    isAttacking: boolean;
    activeSkillSlot: number | null;
    activeDragonSkillSlot?: DragonSkillSlot | null;
    mountPhase?: string | null;
    mountAltitude?: number;
    kills: number;
  }): void {
    const now = performance.now();
    if (now - this.lastStateSentAt < 55) return; // ~18 Hz smooth real-time sync
    this.lastStateSentAt = now;
    this.send({ type: 'player_state', ...state });
  }

  public sendDragonSkillCast(
    dragonId: DragonId,
    skillSlot: DragonSkillSlot,
    x: number,
    y: number
  ): void {
    this.send({
      type: 'dragon_skill_cast',
      dragonId,
      skillSlot,
      x: Math.round(x),
      y: Math.round(y),
    });
  }

  public sendWorldBossHit(damage: number, isCrit: boolean): void {
    if (damage <= 0) return;
    this.send({ type: 'world_boss_hit', damage: Math.round(damage), isCrit });
  }

  public sendPvPHit(
    targetClientId: string,
    damage: number,
    isCrit: boolean,
    skillName: string
  ): void {
    if (damage <= 0) return;
    this.send({
      type: 'pvp_hit',
      targetClientId,
      damage: Math.round(damage),
      isCrit,
      skillName,
    });
  }

  public joinMapRoom(x: number, y: number, px = 900, py = 900): void {
    this.pendingMapRoom = { x, y, px: Math.round(px), py: Math.round(py) };
    this.send({ type: 'join_map', x, y, px: Math.round(px), py: Math.round(py) });
  }

  public leaveMapRoom(): void {
    this.pendingMapRoom = null;
    this.remotePlayers.clear();
    this.send({ type: 'leave_map' });
  }

  public sendMapMove(
    x: number,
    y: number,
    facingAngle: number,
    animState: RemoteAnimState,
    mountPhase?: string | null,
    mountAltitude?: number
  ): void {
    const now = performance.now();
    if (now - this.lastMapMoveSentAt < 85) return;
    this.lastMapMoveSentAt = now;
    this.send({
      type: 'map_move',
      x: Math.round(x),
      y: Math.round(y),
      facingAngle: Number(facingAngle.toFixed(2)),
      animState,
      mountPhase: mountPhase ?? null,
      mountAltitude: Number.isFinite(mountAltitude) ? Math.round(mountAltitude ?? 0) : 0,
    });
  }

  public sendWorldChat(channel: 'local' | 'global' | 'guild', text: string): void {
    const clean = filterChatText(text.trim().slice(0, 180)).text;
    if (!clean) return;
    this.send({ type: 'world_chat', channel, text: clean });
  }

  public sendPing(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ type: 'ping', ts: Date.now() });
    }
  }

  public forceReconnectIfNeeded(): void {
    if (!this.identity) return;
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.reconnectAttempts = 0;
      this.shouldStayConnected = true;
      this.connectRealtime(this.identity);
    }
  }
}

export const multiplayerService = new DarkoriaMultiplayerService();
