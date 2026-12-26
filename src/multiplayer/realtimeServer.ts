import crypto from 'crypto';
import { createDefaultPubSubAdapter } from './pubsubAdapter.ts';
import { filterChatText, isChatSpam } from '../services/chatFilter.ts';
import { dedupePresenceByPlayer } from './presence.ts';

export function buildMapRoomKey(x: number, y: number): string {
  const cx = Math.max(-3, Math.min(3, Math.round(Number(x) || 0)));
  const cy = Math.max(-3, Math.min(3, Math.round(Number(y) || 0)));
  return `map_${cx}_${cy}`;
}

export const MAP_ROOM_PUBSUB_PLACEHOLDER = createDefaultPubSubAdapter;
import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  CampaignDifficulty,
  DragonEvolutionStage,
  DragonId,
  DragonSkillSlot,
  HeroId,
  MapId,
} from '../types/game.ts';
import type {
  ChatMessage,
  MultiplayerMode,
  MultiplayerRoomSummary,
  OnlinePlayerSummary,
  RemoteAnimState,
  RemoteDragonSkillEvent,
  RoomMemberInfo,
  WorldBossContributor,
  WorldBossLiveState,
} from '../types/multiplayer.ts';
import {
  CAMPAIGN_DIFFICULTY_MAP,
  CAMPAIGN_STAGE_MAP,
} from '../data/campaign.ts';
import {
  DRAGON_MAX_LEVEL,
  DRAGON_SKILL_MIN_COOLDOWN_MS,
  DRAGON_SKILL_UNLOCK_LEVELS,
  resolveDragonEvolutionStage,
} from './colyseusProtocol.ts';

const VALID_HERO_IDS: ReadonlySet<string> = new Set([
  'kael',
  'lunara',
  'morvan',
  'ryker',
  'theron',
]);

const VALID_MAP_IDS: ReadonlySet<string> = new Set([
  'cursed_forest',
  'abyssal_cavern',
  'eldoria_ruins',
  'deep_dungeon',
  'lost_volcano',
  'frozen_valley',
  'shadow_forest',
  'ancestral_forest',
  'celestial_temple',
]);

const VALID_DRAGON_IDS: ReadonlySet<string> = new Set([
  'ignar',
  'glacius',
  'noxar',
  'sylvara',
  'aetherion',
]);

const VALID_MODES: ReadonlySet<string> = new Set([
  'coop_dungeon',
  'world_boss',
  'pvp_arena',
]);

const VALID_ANIMS: ReadonlySet<string> = new Set([
  'idle',
  'run',
  'attack',
  'skill',
  'dodge',
]);

const VALID_MOUNT_PHASES: ReadonlySet<string> = new Set([
  'dismounted',
  'mounted_ground',
  'taking_off',
  'flying',
  'gliding',
  'landing',
]);

const WORLD_BOSS_ROTATION: ReadonlyArray<{
  bossId: 'malgrath' | 'drakor' | 'vorax';
  name: string;
  title: string;
  regionName: string;
  mapId: MapId;
  maxHp: number;
}> = [
  {
    bossId: 'malgrath',
    name: 'MALGRATH',
    title: 'O Devorador de Reinos',
    regionName: 'Ruínas de Eldoria',
    mapId: 'eldoria_ruins',
    maxHp: 60000,
  },
  {
    bossId: 'drakor',
    name: 'DRAKOR',
    title: 'Arquidragão das Cinzas',
    regionName: 'Vulcão Perdido',
    mapId: 'lost_volcano',
    maxHp: 74000,
  },
  {
    bossId: 'vorax',
    name: 'VORAX',
    title: 'Soberano do Abismo',
    regionName: 'Caverna Abissal',
    mapId: 'abyssal_cavern',
    maxHp: 67000,
  },
];

interface ServerClient {
  clientId: string;
  ws: WebSocket;
  isAlive: boolean;
  authenticated: boolean;
  playerId: string;
  playerName: string;
  heroId: HeroId;
  heroLevel: number;
  accountLevel: number;
  powerScore: number;
  titleName: string;
  dragonId: DragonId | null;
  dragonLevel: number;
  dragonStage: DragonEvolutionStage | null;
  guildTag: string;
  roomId: string | null;
  mapRoomKey: string | null;
  mapCoords: { x: number; y: number } | null;
  mapX: number;
  mapY: number;
  mapFacing: number;
  mapAnim: RemoteAnimState;
  mapMountPhase?: string | null;
  mapMountAltitude?: number;
  status: 'lobby' | 'in_room' | 'in_match';
  connectedAt: number;
  authenticatedAt: number;
  lastSeenAt: number;
  lastChatAt: number;
  lastChatText?: string;
  lastHitAt: number;
  lastPvpHitAt: number;
  lastDragonSkillAt: Record<DragonSkillSlot, number>;
}

import type { SeasonalEventsBroadcastPayload } from '../data/globalEventLocations.ts';

export interface RealtimeServerHooks {
  resolveAuthoritativeDragon?: (
    playerId: string,
    dragonId: DragonId
  ) => { level: number; evolutionStage: DragonEvolutionStage } | null;
  verifySessionToken?: (
    token: string,
    expectedPlayerId: string
  ) => { ok: boolean; authMode: 'firebase' | 'guest' } | null;
  isPlayerBanned?: (playerId: string) => { banned: boolean; reason?: string } | null;
  isPlayerMuted?: (playerId: string) => { muted: boolean; untilMs?: number } | null;
  getSeasonalEventsSnapshot?: () => SeasonalEventsBroadcastPayload;
}

export interface RealtimeAdminSnapshot {
  onlineCount: number;
  roomCount: number;
  worldBossHp: number;
  players: Array<{
    clientId: string;
    playerId: string;
    playerName: string;
    guildTag: string;
    heroId: HeroId;
    heroLevel: number;
    accountLevel: number;
    dragonId: DragonId | null;
    status: string;
    mapRoomKey: string | null;
    mapCoords: { x: number; y: number } | null;
  }>;
  quadrants: Record<string, Array<{ clientId: string; playerId: string; playerName: string; guildTag: string; heroId: HeroId }>>;
  globalChat: ChatMessage[];
  worldChat: Array<{
    id: string;
    channel: 'local' | 'global' | 'guild';
    senderId: string;
    senderName: string;
    guildTag: string;
    text: string;
    timestamp: number;
    room: string | null;
  }>;
}

const WS_PLAYER_ID_REGEX = /^[a-zA-Z0-9_-]{4,48}$/;

interface ServerRoom {
  roomId: string;
  name: string;
  mode: MultiplayerMode;
  mapId: MapId;
  hostClientId: string;
  status: 'waiting' | 'in_match' | 'finished';
  maxPlayers: number;
  members: Map<string, RoomMemberInfo>;
  chatHistory: ChatMessage[];
  createdAt: number;
  winnerName: string | null;
  campaignStageId: string | null;
  campaignDifficulty: CampaignDifficulty | null;
}

function sanitizeText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function safeHeroId(val: unknown): HeroId {
  return typeof val === 'string' && VALID_HERO_IDS.has(val) ? (val as HeroId) : 'kael';
}

function safeMapId(val: unknown): MapId {
  return typeof val === 'string' && VALID_MAP_IDS.has(val)
    ? (val as MapId)
    : 'eldoria_ruins';
}

function safeDragonId(val: unknown): DragonId | null {
  return typeof val === 'string' && VALID_DRAGON_IDS.has(val)
    ? (val as DragonId)
    : null;
}

function safeAnimState(val: unknown): RemoteAnimState {
  return typeof val === 'string' && VALID_ANIMS.has(val)
    ? (val as RemoteAnimState)
    : 'idle';
}

function safeDragonSkillSlot(val: unknown): DragonSkillSlot | null {
  if (val === 1 || val === 2 || val === 3) return val;
  return null;
}

export function attachRealtimeMultiplayerServer(
  httpServer: HttpServer,
  hooks: RealtimeServerHooks = {}
): {
  getStats: () => { onlineCount: number; roomCount: number; worldBossHp: number };
  getLiveAdminSnapshot: () => RealtimeAdminSnapshot;
  broadcastAnnouncement: (text: string, adminEmail: string) => { id: string; text: string; sentTo: number; timestamp: number };
  broadcastSeasonalEvents: (payload: SeasonalEventsBroadcastPayload) => number;
  kickClient: (target: { clientId?: string; playerId?: string; reason?: string }) => number;
  deleteChatMessage: (messageId: string) => boolean;
  close: () => void;
} {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 16 * 1024,
  });

  wss.on('error', (err) => {
    console.error('[realtimeServer] WebSocketServer error:', err);
  });

  const handleUpgrade = (
    req: Parameters<HttpServer['emit']>[1] extends never ? never : import('http').IncomingMessage,
    socket: import('stream').Duplex,
    head: Buffer
  ) => {
    try {
      const reqPath = (req.url || '').split('?')[0];
      if (reqPath !== '/ws/multiplayer') return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch (err) {
      console.error('[realtimeServer] Upgrade error:', err);
      socket.destroy();
    }
  };

  httpServer.on('upgrade', handleUpgrade);

  const clients = new Map<string, ServerClient>();
  const rooms = new Map<string, ServerRoom>();
  const mapRooms = new Map<string, Set<string>>();
  const globalChatHistory: ChatMessage[] = [];
  const worldChatHistory: Array<{
    id: string;
    channel: 'local' | 'global' | 'guild';
    senderId: string;
    senderName: string;
    guildTag: string;
    text: string;
    timestamp: number;
    room: string | null;
  }> = [];

  function makeMapRoomKey(x: number, y: number): string {
    return buildMapRoomKey(x, y);
  }

  function serializeMapPlayer(c: ServerClient): Record<string, unknown> {
    return {
      clientId: c.clientId,
      playerId: c.playerId,
      playerName: c.playerName,
      guildTag: c.guildTag,
      heroId: c.heroId,
      heroLevel: c.heroLevel,
      dragonId: c.dragonId,
      dragonLevel: c.dragonLevel,
      dragonStage: c.dragonStage,
      x: c.mapX,
      y: c.mapY,
      facingAngle: c.mapFacing,
      animState: c.mapAnim,
      mountPhase: c.mapMountPhase ?? null,
      mountAltitude: c.mapMountAltitude ?? 0,
      room: c.mapRoomKey,
    };
  }

  function broadcastMapRoom(
    mapRoomKey: string,
    payload: Record<string, unknown>,
    excludeClientId?: string
  ): void {
    const members = mapRooms.get(mapRoomKey);
    if (!members) return;
    const raw = JSON.stringify(payload);
    for (const memberId of members) {
      if (excludeClientId && memberId === excludeClientId) continue;
      const member = clients.get(memberId);
      if (member && member.ws.readyState === WebSocket.OPEN) {
        member.ws.send(raw);
      }
    }
  }

  function removeClientFromCurrentMapRoom(client: ServerClient): void {
    if (!client.mapRoomKey) return;
    const prevKey = client.mapRoomKey;
    const members = mapRooms.get(prevKey);
    if (members) {
      members.delete(client.clientId);
      if (members.size === 0) {
        mapRooms.delete(prevKey);
      }
    }
    broadcastMapRoom(
      prevKey,
      {
        type: 'map_player_left',
        room: prevKey,
        clientId: client.clientId,
        playerId: client.playerId,
      },
      client.clientId
    );
    client.mapRoomKey = null;
    client.mapCoords = null;
  }

  // Authoritative Global World Boss State
  let bossRotationIdx = 0;
  const wbContributors = new Map<string, WorldBossContributor>();
  let wbRespawnTimer: NodeJS.Timeout | null = null;

  const createWorldBossState = (index: number, lastDefeatedBy: string | null = null): WorldBossLiveState => {
    const def = WORLD_BOSS_ROTATION[index % WORLD_BOSS_ROTATION.length];
    wbContributors.clear();
    return {
      bossInstanceId: `wb_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      bossId: def.bossId,
      name: def.name,
      title: def.title,
      regionName: def.regionName,
      mapId: def.mapId,
      hp: def.maxHp,
      maxHp: def.maxHp,
      phase: 1,
      active: true,
      respawnAt: null,
      totalParticipants: 0,
      contributors: [],
      lastDefeatedBy,
    };
  };

  let worldBoss: WorldBossLiveState = createWorldBossState(0);

  function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastAll(payload: Record<string, unknown>, excludeClientId?: string): void {
    const raw = JSON.stringify(payload);
    for (const [id, c] of clients) {
      if (excludeClientId && id === excludeClientId) continue;
      if (c.authenticated && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(raw);
      }
    }
  }

  function broadcastRoom(
    room: ServerRoom,
    payload: Record<string, unknown>,
    excludeClientId?: string
  ): void {
    const raw = JSON.stringify(payload);
    for (const memberId of room.members.keys()) {
      if (excludeClientId && memberId === excludeClientId) continue;
      const client = clients.get(memberId);
      if (client && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(raw);
      }
    }
  }

  // Uma entrada por conta: a mesma pessoa em duas abas/aparelhos, ou com
  // uma sessão antiga/zumbi ainda aberta, conta uma vez só — a mais recente.
  // Conexão sem sinal de vida há mais de 45s (heartbeat pinga a cada 20s)
  // é zumbi e não entra na presença.
  function dedupedOnlineClients(): ServerClient[] {
    const now = Date.now();
    return dedupePresenceByPlayer(
      Array.from(clients.values()).filter(
        (c) =>
          c.authenticated &&
          c.ws.readyState === WebSocket.OPEN &&
          now - c.lastSeenAt <= 45000
      )
    );
  }

  function serializePresence(): { onlineCount: number; players: OnlinePlayerSummary[] } {
    const players: OnlinePlayerSummary[] = [];
    for (const c of dedupedOnlineClients()) {
      players.push({
        clientId: c.clientId,
        playerId: c.playerId,
        playerName: c.playerName,
        heroId: c.heroId,
        heroLevel: c.heroLevel,
        accountLevel: c.accountLevel,
        powerScore: c.powerScore,
        titleName: c.titleName,
        guildTag: c.guildTag,
        dragonId: c.dragonId,
        dragonLevel: c.dragonLevel,
        dragonStage: c.dragonStage,
        roomId: c.roomId,
        status: c.status,
        lastSeenAt: c.lastSeenAt,
      });
    }
    players.sort((a, b) => b.powerScore - a.powerScore);
    return {
      onlineCount: players.length,
      players: players.slice(0, 60),
    };
  }

  function serializeRoom(room: ServerRoom): MultiplayerRoomSummary {
    const hostMember = room.members.get(room.hostClientId);
    return {
      roomId: room.roomId,
      name: room.name,
      mode: room.mode,
      mapId: room.mapId,
      hostClientId: room.hostClientId,
      hostName: hostMember?.playerName ?? 'Líder',
      status: room.status,
      maxPlayers: room.maxPlayers,
      members: Array.from(room.members.values()),
      createdAt: room.createdAt,
      winnerName: room.winnerName,
      campaignStageId: room.campaignStageId,
      campaignDifficulty: room.campaignDifficulty,
    };
  }

  function serializeRooms(): MultiplayerRoomSummary[] {
    return Array.from(rooms.values())
      .map(serializeRoom)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  function serializeWorldBoss(): WorldBossLiveState {
    const sortedContributors = Array.from(wbContributors.values())
      .sort((a, b) => b.damage - a.damage)
      .slice(0, 12);
    return {
      ...worldBoss,
      totalParticipants: wbContributors.size,
      contributors: sortedContributors,
    };
  }

  function broadcastPresence(): void {
    broadcastAll({ type: 'presence_update', ...serializePresence() });
  }

  function broadcastRooms(): void {
    broadcastAll({ type: 'rooms_update', rooms: serializeRooms() });
  }

  function removeClientFromCurrentRoom(client: ServerClient): void {
    if (!client.roomId) return;
    const room = rooms.get(client.roomId);
    client.roomId = null;
    client.status = 'lobby';

    if (!room) return;
    room.members.delete(client.clientId);

    broadcastRoom(room, {
      type: 'room_player_left',
      roomId: room.roomId,
      clientId: client.clientId,
    });

    if (room.members.size === 0) {
      rooms.delete(room.roomId);
    } else if (room.hostClientId === client.clientId) {
      const nextHost = room.members.values().next().value as RoomMemberInfo | undefined;
      if (nextHost) {
        room.hostClientId = nextHost.clientId;
        nextHost.isHost = true;
      }
    }
    broadcastRooms();
    broadcastPresence();
  }

  function makeRoomMember(client: ServerClient, isHost: boolean, index: number): RoomMemberInfo {
    const startX = index % 2 === 0 ? 1120 : 1280;
    const startY = 1200 + (index >= 2 ? 110 : -40);
    const estMaxHp = Math.max(220, Math.min(2500, 260 + client.heroLevel * 28));
    return {
      clientId: client.clientId,
      playerId: client.playerId,
      playerName: client.playerName,
      heroId: client.heroId,
      heroLevel: client.heroLevel,
      accountLevel: client.accountLevel,
      powerScore: client.powerScore,
      dragonId: client.dragonId,
      dragonLevel: client.dragonLevel,
      dragonStage: client.dragonStage,
      activeDragonSkillSlot: null,
      ready: isHost,
      isHost,
      hp: estMaxHp,
      maxHp: estMaxHp,
      x: startX,
      y: startY,
      facingAngle: 0,
      animState: 'idle',
      isAttacking: false,
      activeSkillSlot: null,
      kills: 0,
      damageDealt: 0,
    };
  }

  // Heartbeat interval to drop dead connections cleanly
  const heartbeatInterval = setInterval(() => {
    for (const [clientId, client] of clients) {
      if (!client.isAlive) {
        client.ws.terminate();
        removeClientFromCurrentMapRoom(client);
        removeClientFromCurrentRoom(client);
        clients.delete(clientId);
        broadcastPresence();
        continue;
      }
      client.isAlive = false;
      try {
        client.ws.ping();
      } catch {
        // Ignore ping errors on closing sockets
      }
    }
  }, 20000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
    if (wbRespawnTimer) clearTimeout(wbRespawnTimer);
  });

  wss.on('connection', (ws) => {
    const clientId = `c_${crypto.randomBytes(6).toString('hex')}`;
    const client: ServerClient = {
      clientId,
      ws,
      isAlive: true,
      authenticated: false,
      playerId: clientId,
      playerName: 'Caçador',
      heroId: 'kael',
      heroLevel: 1,
      accountLevel: 1,
      powerScore: 500,
      titleName: 'Caçador de Darkoria',
      dragonId: null,
      dragonLevel: 1,
      dragonStage: null,
      guildTag: '',
      roomId: null,
      mapRoomKey: null,
      mapCoords: null,
      mapX: 900,
      mapY: 900,
      mapFacing: 0,
      mapAnim: 'idle',
      status: 'lobby',
      connectedAt: Date.now(),
      authenticatedAt: 0,
      lastSeenAt: Date.now(),
      lastChatAt: 0,
      lastHitAt: 0,
      lastPvpHitAt: 0,
      lastDragonSkillAt: { 1: 0, 2: 0, 3: 0 },
    };

    clients.set(clientId, client);

    ws.on('pong', () => {
      client.isAlive = true;
      client.lastSeenAt = Date.now();
    });

    ws.on('close', () => {
      removeClientFromCurrentMapRoom(client);
      removeClientFromCurrentRoom(client);
      clients.delete(clientId);
      if (client.authenticated) {
        broadcastPresence();
      }
    });

    ws.on('error', () => {
      // Handled by close lifecycle
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawBuf.toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';
      if (!type) return;
      client.lastSeenAt = Date.now();
      client.isAlive = true;

      // 0. Latency Ping / Pong
      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Number(msg.ts) || Date.now() });
        return;
      }

      // 0b. Open World Map Quadrant Rooms ("map_x_y") across official 7x7 grid (-3..3)
      if (type === 'join_map' && client.authenticated) {
        const cx = Math.max(-3, Math.min(3, Math.round(Number(msg.x) || 0)));
        const cy = Math.max(-3, Math.min(3, Math.round(Number(msg.y) || 0)));
        const nextRoomKey = makeMapRoomKey(cx, cy);
        if (client.mapRoomKey && client.mapRoomKey !== nextRoomKey) {
          removeClientFromCurrentMapRoom(client);
        }
        client.mapCoords = { x: cx, y: cy };
        client.mapRoomKey = nextRoomKey;
        client.mapX = Number.isFinite(Number(msg.px)) ? Math.max(0, Math.min(2400, Number(msg.px))) : 900;
        client.mapY = Number.isFinite(Number(msg.py)) ? Math.max(0, Math.min(2400, Number(msg.py))) : 900;
        let members = mapRooms.get(nextRoomKey);
        if (!members) {
          members = new Set<string>();
          mapRooms.set(nextRoomKey, members);
        }
        members.add(client.clientId);

        const existingPlayers: Array<Record<string, unknown>> = [];
        for (const memberId of members) {
          if (memberId === client.clientId) continue;
          const m = clients.get(memberId);
          if (m && m.authenticated) {
            existingPlayers.push(serializeMapPlayer(m));
          }
        }
        sendJson(ws, {
          type: 'map_players_snapshot',
          room: nextRoomKey,
          coords: { x: cx, y: cy },
          players: existingPlayers,
        });
        broadcastMapRoom(
          nextRoomKey,
          {
            type: 'map_player_joined',
            room: nextRoomKey,
            player: serializeMapPlayer(client),
          },
          client.clientId
        );
        return;
      }

      if (type === 'leave_map' && client.authenticated) {
        removeClientFromCurrentMapRoom(client);
        return;
      }

      if (type === 'map_move' && client.authenticated && client.mapRoomKey) {
        const moveNow = Date.now();
        const lastMoveAt = (client as ServerClient & { lastMapMoveAt?: number }).lastMapMoveAt ?? 0;
        if (moveNow - lastMoveAt < 35) {
          return;
        }
        (client as ServerClient & { lastMapMoveAt?: number }).lastMapMoveAt = moveNow;
        client.mapX = Number.isFinite(Number(msg.x)) ? Math.max(0, Math.min(2400, Number(msg.x))) : client.mapX;
        client.mapY = Number.isFinite(Number(msg.y)) ? Math.max(0, Math.min(2400, Number(msg.y))) : client.mapY;
        client.mapFacing = Number.isFinite(Number(msg.facingAngle)) ? Number(msg.facingAngle) : client.mapFacing;
        const animRaw = typeof msg.animState === 'string' ? msg.animState : 'idle';
        client.mapAnim = VALID_ANIMS.has(animRaw) ? (animRaw as RemoteAnimState) : 'idle';
        const mpRaw = typeof msg.mountPhase === 'string' ? msg.mountPhase : '';
        client.mapMountPhase = VALID_MOUNT_PHASES.has(mpRaw) ? mpRaw : null;
        client.mapMountAltitude = clampFloat(msg.mountAltitude, 0, 240, 0);
        broadcastMapRoom(
          client.mapRoomKey,
          {
            type: 'map_player_moved',
            room: client.mapRoomKey,
            player: serializeMapPlayer(client),
          },
          client.clientId
        );
        return;
      }

      if (type === 'world_chat' && client.authenticated) {
        const now = Date.now();
        const muteInfo = hooks.isPlayerMuted?.(client.playerId);
        if (muteInfo?.muted) {
          sendJson(ws, { type: 'error', message: 'Sua conta está temporariamente silenciada no chat.' });
          return;
        }
        if (now - client.lastChatAt < 380) return;
        const rawText = sanitizeText(msg.text, 180, '');
        if (!rawText) return;
        const text = filterChatText(rawText).text;
        if (!text) return;
        if (
          isChatSpam(
            client.lastChatText
              ? { text: client.lastChatText, atMs: client.lastChatAt }
              : null,
            text,
            now
          )
        ) {
          sendJson(ws, {
            type: 'error',
            message: 'Mensagem repetida detectada. Aguarde um pouco para repetir.',
          });
          return;
        }
        client.lastChatAt = now;
        client.lastChatText = text;
        const channelRaw = typeof msg.channel === 'string' ? msg.channel : 'local';
        const channel: 'local' | 'global' | 'guild' =
          channelRaw === 'global' || channelRaw === 'guild' ? channelRaw : 'local';
        const chatMsg = {
          id: `wchat_${now.toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          channel,
          senderId: client.playerId,
          senderName: client.playerName,
          guildTag: client.guildTag,
          text,
          timestamp: now,
          room: client.mapRoomKey,
        };
        worldChatHistory.push(chatMsg);
        if (worldChatHistory.length > 120) {
          worldChatHistory.splice(0, worldChatHistory.length - 120);
        }
        if (channel === 'local' && client.mapRoomKey) {
          broadcastMapRoom(client.mapRoomKey, { type: 'world_chat_message', message: chatMsg });
        } else if (channel === 'guild' && client.guildTag) {
          const raw = JSON.stringify({ type: 'world_chat_message', message: chatMsg });
          for (const c of clients.values()) {
            if (c.authenticated && c.guildTag === client.guildTag && c.ws.readyState === WebSocket.OPEN) {
              c.ws.send(raw);
            }
          }
        } else {
          broadcastAll({ type: 'world_chat_message', message: chatMsg });
        }
        return;
      }

      // 1. Handshake & Identity Sync
      if (type === 'auth') {
        const rawPlayerId = sanitizeText(msg.playerId, 48, '');
        if (!WS_PLAYER_ID_REGEX.test(rawPlayerId)) {
          sendJson(ws, { type: 'error', message: 'Identificador de conta inválido.' });
          ws.close(4001, 'invalid_player_id');
          return;
        }

        if (hooks.verifySessionToken) {
          const wsToken = typeof msg.wsToken === 'string' ? msg.wsToken.trim() : '';
          const verified = wsToken ? hooks.verifySessionToken(wsToken, rawPlayerId) : null;
          if (!verified?.ok) {
            sendJson(ws, {
              type: 'error',
              message: 'Sessão multiplayer inválida ou expirada. Reconecte-se.',
            });
            ws.close(4001, 'unauthorized');
            return;
          }
        }

        const banInfo = hooks.isPlayerBanned?.(rawPlayerId);
        if (banInfo?.banned) {
          sendJson(ws, {
            type: 'admin_kicked',
            reason: banInfo.reason || 'Conta suspensa pela administração.',
          });
          ws.close(4003, 'banned');
          return;
        }

        client.playerId = rawPlayerId;
        client.playerName = sanitizeText(msg.playerName, 36, 'Caçador');
        client.heroId = safeHeroId(msg.heroId);
        client.heroLevel = clampInt(msg.heroLevel, 1, 60, 1);
        client.accountLevel = clampInt(msg.accountLevel, 1, 200, 1);
        client.powerScore = clampInt(msg.powerScore, 100, 250000, 500);
        client.titleName = sanitizeText(msg.titleName, 50, 'Caçador de Darkoria');

        const requestedDragonId = safeDragonId(msg.dragonId);
        if (requestedDragonId && hooks.resolveAuthoritativeDragon) {
          const authoritativeDragon = hooks.resolveAuthoritativeDragon(
            client.playerId,
            requestedDragonId
          );
          if (authoritativeDragon) {
            client.dragonId = requestedDragonId;
            client.dragonLevel = clampInt(authoritativeDragon.level, 1, DRAGON_MAX_LEVEL, 1);
            client.dragonStage = authoritativeDragon.evolutionStage;
          } else {
            client.dragonId = null;
            client.dragonLevel = 1;
            client.dragonStage = null;
          }
        } else if (requestedDragonId) {
          client.dragonId = requestedDragonId;
          client.dragonLevel = clampInt(msg.dragonLevel, 1, DRAGON_MAX_LEVEL, 1);
          client.dragonStage = resolveDragonEvolutionStage(client.dragonLevel);
        } else {
          client.dragonId = null;
          client.dragonLevel = 1;
          client.dragonStage = null;
        }

        client.guildTag = sanitizeText(msg.guildTag, 6, '').toUpperCase();
        client.authenticated = true;
        client.authenticatedAt = Date.now();
        client.lastSeenAt = client.authenticatedAt;

        // If already in a room, sync member metadata
        if (client.roomId) {
          const room = rooms.get(client.roomId);
          const m = room?.members.get(client.clientId);
          if (room && m) {
            m.playerName = client.playerName;
            m.heroId = client.heroId;
            m.heroLevel = client.heroLevel;
            m.accountLevel = client.accountLevel;
            m.powerScore = client.powerScore;
            m.dragonId = client.dragonId;
            m.dragonLevel = client.dragonLevel;
            m.dragonStage = client.dragonStage;
            broadcastRooms();
          }
        }

        sendJson(ws, {
          type: 'welcome',
          clientId: client.clientId,
          presence: serializePresence(),
          rooms: serializeRooms(),
          worldBoss: serializeWorldBoss(),
          globalChat: globalChatHistory,
          seasonalEvents: hooks.getSeasonalEventsSnapshot?.() ?? null,
        });
        broadcastPresence();
        return;
      }

      if (!client.authenticated) return;

      // 2. Real-Time Global & Room Chat
      if (type === 'chat_send') {
        const muteInfo = hooks.isPlayerMuted?.(client.playerId);
        if (muteInfo?.muted) {
          sendJson(ws, { type: 'error', message: 'Sua conta está temporariamente silenciada no chat.' });
          return;
        }
        const now = Date.now();
        if (now - client.lastChatAt < 700) {
          sendJson(ws, { type: 'error', message: 'Aguarde um instante antes de enviar outra mensagem.' });
          return;
        }
        const rawText = sanitizeText(msg.text, 220);
        if (!rawText) return;
        const text = filterChatText(rawText).text;
        if (!text) return;
        if (
          isChatSpam(
            client.lastChatText
              ? { text: client.lastChatText, atMs: client.lastChatAt }
              : null,
            text,
            now
          )
        ) {
          sendJson(ws, {
            type: 'error',
            message: 'Mensagem repetida detectada. Aguarde um pouco para repetir.',
          });
          return;
        }
        client.lastChatAt = now;
        client.lastChatText = text;

        const channel: 'global' | 'room' = msg.channel === 'room' && client.roomId ? 'room' : 'global';
        const chatMsg: ChatMessage = {
          id: `msg_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          channel,
          roomId: channel === 'room' ? client.roomId : null,
          senderClientId: client.clientId,
          senderName: client.playerName,
          heroId: client.heroId,
          guildTag: client.guildTag,
          text,
          timestamp: now,
        };

        if (channel === 'room' && client.roomId) {
          const room = rooms.get(client.roomId);
          if (!room) return;
          room.chatHistory.push(chatMsg);
          if (room.chatHistory.length > 40) room.chatHistory.shift();
          broadcastRoom(room, { type: 'chat_message', message: chatMsg });
        } else {
          globalChatHistory.push(chatMsg);
          if (globalChatHistory.length > 50) globalChatHistory.shift();
          broadcastAll({ type: 'chat_message', message: chatMsg });
        }
        return;
      }

      // 3. Create Multiplayer Room
      if (type === 'room_create') {
        const modeRaw = typeof msg.mode === 'string' && VALID_MODES.has(msg.mode)
          ? (msg.mode as MultiplayerMode)
          : 'coop_dungeon';
        const campaignStageId =
          modeRaw === 'coop_dungeon' &&
          typeof msg.campaignStageId === 'string' &&
          msg.campaignStageId in CAMPAIGN_STAGE_MAP
            ? msg.campaignStageId
            : null;
        const campaignDifficulty: CampaignDifficulty | null = campaignStageId
          ? typeof msg.campaignDifficulty === 'string' && msg.campaignDifficulty in CAMPAIGN_DIFFICULTY_MAP
            ? (msg.campaignDifficulty as CampaignDifficulty)
            : 'normal'
          : null;
        const stageDef = campaignStageId ? CAMPAIGN_STAGE_MAP[campaignStageId] : null;
        const defaultName =
          modeRaw === 'world_boss'
            ? `Raid: ${worldBoss.name}`
            : modeRaw === 'pvp_arena'
              ? `Duelo PvP de ${client.playerName}`
              : stageDef
                ? `Co-op: ${stageDef.name}`
                : `Grupo de ${client.playerName}`;
        const name = sanitizeText(msg.name, 36, defaultName);
        const mapId: MapId =
          modeRaw === 'world_boss'
            ? worldBoss.mapId
            : stageDef
              ? stageDef.mapId
              : safeMapId(msg.mapId);
        const maxPlayers = modeRaw === 'world_boss' ? 8 : modeRaw === 'pvp_arena' ? 2 : 4;

        removeClientFromCurrentRoom(client);

        const roomId = `rm_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
        const room: ServerRoom = {
          roomId,
          name,
          mode: modeRaw,
          mapId,
          hostClientId: client.clientId,
          status: 'waiting',
          maxPlayers,
          members: new Map(),
          chatHistory: [],
          createdAt: Date.now(),
          winnerName: null,
          campaignStageId,
          campaignDifficulty,
        };
        room.members.set(client.clientId, makeRoomMember(client, true, 0));
        rooms.set(roomId, room);
        client.roomId = roomId;
        client.status = 'in_room';

        sendJson(ws, { type: 'room_joined', room: serializeRoom(room), roomChat: [] });
        broadcastRooms();
        broadcastPresence();
        return;
      }

      // 4. Join Multiplayer Room
      if (type === 'room_join') {
        const roomId = sanitizeText(msg.roomId, 64);
        const room = rooms.get(roomId);
        if (!room) {
          sendJson(ws, { type: 'error', message: 'Sala não encontrada ou já encerrada.' });
          return;
        }
        if (room.members.has(client.clientId)) {
          sendJson(ws, { type: 'room_joined', room: serializeRoom(room), roomChat: room.chatHistory });
          return;
        }
        if (room.members.size >= room.maxPlayers) {
          sendJson(ws, { type: 'error', message: 'Esta sala já atingiu a lotação máxima.' });
          return;
        }
        if (room.mode === 'pvp_arena' && room.status === 'in_match') {
          sendJson(ws, { type: 'error', message: 'Este duelo PvP já está em andamento.' });
          return;
        }

        removeClientFromCurrentRoom(client);

        const member = makeRoomMember(client, false, room.members.size);
        room.members.set(client.clientId, member);
        client.roomId = room.roomId;
        client.status = room.status === 'in_match' ? 'in_match' : 'in_room';

        sendJson(ws, {
          type: 'room_joined',
          room: serializeRoom(room),
          roomChat: room.chatHistory,
        });

        // Hot-join into active Co-op or World Boss match
        if (room.status === 'in_match') {
          sendJson(ws, {
            type: 'match_started',
            room: serializeRoom(room),
          });
        }

        broadcastRooms();
        broadcastPresence();
        return;
      }

      // 5. Leave Room
      if (type === 'room_leave') {
        removeClientFromCurrentRoom(client);
        sendJson(ws, { type: 'room_left' });
        return;
      }

      // 6. Toggle Ready
      if (type === 'room_ready') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const member = room?.members.get(client.clientId);
        if (!room || !member) return;
        member.ready = typeof msg.ready === 'boolean' ? msg.ready : !member.ready;
        broadcastRooms();
        return;
      }

      // 7. Launch Match (Host Authoritative)
      if (type === 'room_start') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.hostClientId !== client.clientId) return;

        room.status = 'in_match';
        room.winnerName = null;

        let idx = 0;
        for (const [mId, member] of room.members) {
          member.hp = member.maxHp;
          member.kills = 0;
          member.damageDealt = 0;
          if (room.mode === 'pvp_arena') {
            member.x = idx === 0 ? 860 : 1540;
            member.y = 1200;
            member.facingAngle = idx === 0 ? 0 : Math.PI;
          } else {
            member.x = 1120 + (idx % 3) * 85;
            member.y = 1160 + Math.floor(idx / 3) * 85;
          }
          const c = clients.get(mId);
          if (c) c.status = 'in_match';
          idx += 1;
        }

        broadcastRoom(room, {
          type: 'match_started',
          room: serializeRoom(room),
        });
        broadcastRooms();
        broadcastPresence();
        return;
      }

      // 8. Return from match back to room lobby
      if (type === 'room_return_lobby') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room) return;
        client.status = 'in_room';
        const member = room.members.get(client.clientId);
        if (member) {
          member.hp = member.maxHp;
        }
        if (room.hostClientId === client.clientId) {
          room.status = 'waiting';
          for (const m of room.members.values()) {
            m.hp = m.maxHp;
          }
        }
        broadcastRooms();
        broadcastPresence();
        return;
      }

      // 9. Real-Time 3D Position & Combat State Sync
      if (type === 'player_state') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const member = room?.members.get(client.clientId);
        if (!room || !member || room.status !== 'in_match') return;

        member.x = clampFloat(msg.x, 40, 2360, member.x);
        member.y = clampFloat(msg.y, 40, 2360, member.y);
        member.facingAngle = clampFloat(msg.facingAngle, -Math.PI * 4, Math.PI * 4, member.facingAngle);
        const reportedMaxHp = clampInt(msg.maxHp, 100, 10000, member.maxHp);
        member.maxHp = reportedMaxHp;
        // In PvP Arena, server owns HP reduction; in Co-op/World Boss, sync client HP cleanly
        if (room.mode !== 'pvp_arena') {
          member.hp = clampInt(msg.hp, 0, reportedMaxHp, member.hp);
        }
        member.animState = safeAnimState(msg.animState);
        member.isAttacking = Boolean(msg.isAttacking);
        member.activeSkillSlot =
          typeof msg.activeSkillSlot === 'number' &&
          msg.activeSkillSlot >= 1 &&
          msg.activeSkillSlot <= 4
            ? Math.round(msg.activeSkillSlot)
            : null;
        member.activeDragonSkillSlot = safeDragonSkillSlot(msg.activeDragonSkillSlot);
        if (typeof msg.kills === 'number' && Number.isFinite(msg.kills)) {
          member.kills = clampInt(msg.kills, 0, 100000, member.kills);
        }
        const rawMountPhase = typeof msg.mountPhase === 'string' ? msg.mountPhase : '';
        const safeMountPhase =
          VALID_MOUNT_PHASES.has(rawMountPhase)
            ? room.mode === 'pvp_arena' && rawMountPhase !== 'dismounted'
              ? 'mounted_ground'
              : rawMountPhase
            : null;
        const safeMountAltitude =
          room.mode === 'pvp_arena' ? 0 : clampFloat(msg.mountAltitude, 0, 240, 0);

        broadcastRoom(
          room,
          {
            type: 'room_player_state',
            roomId: room.roomId,
            player: {
              clientId: member.clientId,
              playerId: member.playerId,
              playerName: member.playerName,
              heroId: member.heroId,
              x: member.x,
              y: member.y,
              facingAngle: member.facingAngle,
              hp: member.hp,
              maxHp: member.maxHp,
              level: clampInt(msg.level, 1, 99, member.heroLevel),
              animState: member.animState,
              isAttacking: member.isAttacking,
              activeSkillSlot: member.activeSkillSlot,
              dragonId: member.dragonId,
              dragonLevel: member.dragonLevel,
              dragonStage: member.dragonStage,
              activeDragonSkillSlot: member.activeDragonSkillSlot,
              mountPhase: safeMountPhase,
              mountAltitude: safeMountAltitude,
              isEnemyInPvP: room.mode === 'pvp_arena',
            },
          },
          client.clientId
        );
        return;
      }

      // 9b. Authoritative Companion Dragon Skill Validation & Room Broadcast
      if (type === 'dragon_skill_cast') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const member = room?.members.get(client.clientId);
        if (!room || !member || room.status !== 'in_match') return;

        const requestedDragonId = safeDragonId(msg.dragonId);
        const skillSlot = safeDragonSkillSlot(msg.skillSlot);
        if (!requestedDragonId || !skillSlot || client.dragonId !== requestedDragonId) {
          sendJson(ws, {
            type: 'dragon_skill_rejected',
            reason: 'invalid_dragon_or_slot',
          });
          return;
        }

        const authoritative = hooks.resolveAuthoritativeDragon
          ? hooks.resolveAuthoritativeDragon(client.playerId, requestedDragonId)
          : null;
        const effectiveLevel = authoritative ? authoritative.level : client.dragonLevel;
        const effectiveStage = authoritative
          ? authoritative.evolutionStage
          : resolveDragonEvolutionStage(effectiveLevel);

        const requiredLevel = DRAGON_SKILL_UNLOCK_LEVELS[skillSlot];
        if (effectiveLevel < requiredLevel) {
          sendJson(ws, {
            type: 'dragon_skill_rejected',
            reason: 'skill_locked',
            requiredLevel,
            authoritativeLevel: effectiveLevel,
          });
          return;
        }

        const now = Date.now();
        const minCooldown = DRAGON_SKILL_MIN_COOLDOWN_MS[skillSlot];
        const elapsedSinceLast = now - (client.lastDragonSkillAt[skillSlot] || 0);
        if (elapsedSinceLast < minCooldown) {
          sendJson(ws, {
            type: 'dragon_skill_rejected',
            reason: 'cooldown_active',
            retryAfterMs: minCooldown - elapsedSinceLast,
          });
          return;
        }

        client.lastDragonSkillAt[skillSlot] = now;
        member.dragonLevel = effectiveLevel;
        member.dragonStage = effectiveStage;
        member.activeDragonSkillSlot = skillSlot;

        const skillEvent: RemoteDragonSkillEvent = {
          clientId: client.clientId,
          playerId: client.playerId,
          playerName: client.playerName,
          dragonId: requestedDragonId,
          dragonLevel: effectiveLevel,
          dragonStage: effectiveStage,
          skillSlot,
          x: clampFloat(msg.x, 40, 2360, member.x),
          y: clampFloat(msg.y, 40, 2360, member.y),
          timestamp: now,
        };

        broadcastRoom(
          room,
          {
            type: 'room_dragon_skill',
            roomId: room.roomId,
            event: skillEvent,
          },
          client.clientId
        );
        return;
      }

      // 10. Authoritative World Boss Hit Validation & Global Sync
      if (type === 'world_boss_hit') {
        const now = Date.now();
        if (!worldBoss.active || worldBoss.hp <= 0) return;
        if (typeof msg.damage !== 'number' || !Number.isFinite(msg.damage) || msg.damage <= 0) return;
        if (now - client.lastHitAt < 90) return; // Max ~11 hits/sec per hunter
        client.lastHitAt = now;

        const maxAllowedHit = Math.max(450, Math.min(2400, Math.round(client.powerScore * 0.45)));
        const dmg = clampInt(msg.damage, 1, maxAllowedHit, 40);

        worldBoss.hp = Math.max(0, worldBoss.hp - dmg);
        const ratio = worldBoss.hp / Math.max(1, worldBoss.maxHp);
        worldBoss.phase = ratio <= 0.3 ? 3 : ratio <= 0.65 ? 2 : 1;

        const existingContrib = wbContributors.get(client.playerId);
        if (existingContrib) {
          existingContrib.damage += dmg;
          existingContrib.playerName = client.playerName;
          existingContrib.heroId = client.heroId;
        } else {
          wbContributors.set(client.playerId, {
            playerId: client.playerId,
            playerName: client.playerName,
            heroId: client.heroId,
            damage: dmg,
          });
        }

        if (worldBoss.hp <= 0) {
          worldBoss.active = false;
          worldBoss.respawnAt = now + 25000;
          const sorted = Array.from(wbContributors.values()).sort((a, b) => b.damage - a.damage);
          const top = sorted[0];
          const totalDamage = sorted.reduce((acc, c) => acc + c.damage, 0);
          const defeatedSummary = {
            bossInstanceId: worldBoss.bossInstanceId,
            bossName: `${worldBoss.name} — ${worldBoss.title}`,
            regionName: worldBoss.regionName,
            topContributorName: top?.playerName ?? client.playerName,
            totalDamage: Math.max(worldBoss.maxHp, totalDamage),
            participantCount: Math.max(1, wbContributors.size),
          };
          worldBoss.lastDefeatedBy = defeatedSummary.topContributorName;

          broadcastAll({
            type: 'world_boss_defeated',
            summary: defeatedSummary,
            worldBoss: serializeWorldBoss(),
          });

          // Announce in Global Chat
          const sysMsg: ChatMessage = {
            id: `sys_${now.toString(36)}`,
            channel: 'global',
            roomId: null,
            senderClientId: 'system',
            senderName: 'ARAUTO DE DARKORIA',
            heroId: 'theron',
            guildTag: 'RAID',
            text: `${worldBoss.name} caiu! Maior dano: ${defeatedSummary.topContributorName} (${defeatedSummary.participantCount} caçadores). Novo Chefe Mundial em 25s!`,
            timestamp: now,
          };
          globalChatHistory.push(sysMsg);
          if (globalChatHistory.length > 50) globalChatHistory.shift();
          broadcastAll({ type: 'chat_message', message: sysMsg });

          if (wbRespawnTimer) clearTimeout(wbRespawnTimer);
          wbRespawnTimer = setTimeout(() => {
            bossRotationIdx = (bossRotationIdx + 1) % WORLD_BOSS_ROTATION.length;
            worldBoss = createWorldBossState(bossRotationIdx, defeatedSummary.topContributorName);
            broadcastAll({
              type: 'world_boss_update',
              worldBoss: serializeWorldBoss(),
            });
          }, 25000);
        } else {
          broadcastAll({
            type: 'world_boss_update',
            worldBoss: serializeWorldBoss(),
          });
        }
        return;
      }

      // 11. Authoritative PvP Arena Hit Resolution
      if (type === 'pvp_hit') {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room || room.mode !== 'pvp_arena' || room.status !== 'in_match') return;
        if (typeof msg.damage !== 'number' || !Number.isFinite(msg.damage) || msg.damage <= 0) return;

        const now = Date.now();
        if (now - client.lastPvpHitAt < 180) return;

        const targetClientId = sanitizeText(msg.targetClientId, 64);
        if (!targetClientId || targetClientId === client.clientId) return;

        const attacker = room.members.get(client.clientId);
        const target = room.members.get(targetClientId);
        if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0) return;

        const dist = Math.hypot(attacker.x - target.x, attacker.y - target.y);
        if (dist > 520) return;

        client.lastPvpHitAt = now;
        const maxPvpDmg = Math.max(90, Math.min(480, Math.round(client.powerScore * 0.12)));
        const dmg = clampInt(msg.damage, 5, maxPvpDmg, 28);
        const isCrit = Boolean(msg.isCrit);
        const skillName = sanitizeText(msg.skillName, 40, 'Ataque');

        target.hp = Math.max(0, target.hp - dmg);
        attacker.damageDealt += dmg;
        const knockout = target.hp <= 0;

        broadcastRoom(room, {
          type: 'pvp_damage',
          event: {
            attackerClientId: attacker.clientId,
            attackerName: attacker.playerName,
            targetClientId: target.clientId,
            damage: dmg,
            isCrit,
            skillName,
            targetRemainingHp: target.hp,
            knockout,
          },
        });

        if (knockout) {
          room.status = 'waiting';
          room.winnerName = attacker.playerName;
          for (const mId of room.members.keys()) {
            const c = clients.get(mId);
            if (c) c.status = 'in_room';
          }
          broadcastRoom(room, {
            type: 'pvp_match_ended',
            roomId: room.roomId,
            winnerClientId: attacker.clientId,
            winnerName: attacker.playerName,
            loserClientId: target.clientId,
            loserName: target.playerName,
          });
          broadcastRooms();
          broadcastPresence();
        }
      }
    });
  });

  return {
    getStats: () => ({
      onlineCount: serializePresence().onlineCount,
      roomCount: rooms.size,
      worldBossHp: worldBoss.hp,
    }),
    getLiveAdminSnapshot: (): RealtimeAdminSnapshot => {
      const players: RealtimeAdminSnapshot['players'] = [];
      const quadrants: RealtimeAdminSnapshot['quadrants'] = {};
      for (const c of dedupedOnlineClients()) {
        players.push({
          clientId: c.clientId,
          playerId: c.playerId,
          playerName: c.playerName,
          guildTag: c.guildTag,
          heroId: c.heroId,
          heroLevel: c.heroLevel,
          accountLevel: c.accountLevel,
          dragonId: c.dragonId,
          status: c.status,
          mapRoomKey: c.mapRoomKey,
          mapCoords: c.mapCoords,
        });
        const qKey = c.mapRoomKey ?? 'lobby';
        if (!quadrants[qKey]) quadrants[qKey] = [];
        quadrants[qKey].push({
          clientId: c.clientId,
          playerId: c.playerId,
          playerName: c.playerName,
          guildTag: c.guildTag,
          heroId: c.heroId,
        });
      }
      return {
        onlineCount: players.length,
        roomCount: rooms.size,
        worldBossHp: worldBoss.hp,
        players,
        quadrants,
        globalChat: [...globalChatHistory].slice(-60),
        worldChat: [...worldChatHistory].slice(-80),
      };
    },
    broadcastAnnouncement: (text: string, adminEmail: string) => {
      const clean = sanitizeText(text, 260, '');
      const id = `ann_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
      const timestamp = Date.now();
      let sentTo = 0;
      const payload = JSON.stringify({
        type: 'admin_announcement',
        announcement: {
          id,
          text: clean,
          sender: sanitizeText(adminEmail, 80, 'Administração'),
          timestamp,
        },
      });
      for (const c of clients.values()) {
        if (c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(payload);
          sentTo += 1;
        }
      }
      return { id, text: clean, sentTo, timestamp };
    },
    broadcastSeasonalEvents: (payload: SeasonalEventsBroadcastPayload) => {
      const raw = JSON.stringify({
        type: 'seasonal_events_update',
        ...payload,
      });
      let sentTo = 0;
      for (const c of clients.values()) {
        if (c.authenticated && c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(raw);
          sentTo += 1;
        }
      }
      return sentTo;
    },
    kickClient: (target: { clientId?: string; playerId?: string; reason?: string }) => {
      const reason = sanitizeText(target.reason, 140, 'Desconectado pela administração.');
      let kicked = 0;
      for (const c of clients.values()) {
        const matchClient = target.clientId && c.clientId === target.clientId;
        const matchPlayer = target.playerId && c.playerId === target.playerId;
        if (matchClient || matchPlayer) {
          sendJson(c.ws, { type: 'admin_kicked', reason });
          try {
            c.ws.close(4002, 'kicked_by_admin');
          } catch {
            // ignore
          }
          kicked += 1;
        }
      }
      return kicked;
    },
    deleteChatMessage: (messageId: string) => {
      let removed = false;
      const gIdx = globalChatHistory.findIndex((m) => m.id === messageId);
      if (gIdx >= 0) {
        globalChatHistory.splice(gIdx, 1);
        removed = true;
      }
      const wIdx = worldChatHistory.findIndex((m) => m.id === messageId);
      if (wIdx >= 0) {
        worldChatHistory.splice(wIdx, 1);
        removed = true;
      }
      for (const room of rooms.values()) {
        const rIdx = room.chatHistory.findIndex((m) => m.id === messageId);
        if (rIdx >= 0) {
          room.chatHistory.splice(rIdx, 1);
          removed = true;
        }
      }
      if (removed) {
        broadcastAll({ type: 'admin_chat_deleted', messageId });
      }
      return removed;
    },
    close: () => {
      httpServer.off('upgrade', handleUpgrade);
      clearInterval(heartbeatInterval);
      if (wbRespawnTimer) {
        clearTimeout(wbRespawnTimer);
        wbRespawnTimer = null;
      }
      for (const client of clients.values()) {
        try {
          client.ws.terminate();
        } catch {
          // Ignore closing errors
        }
      }
      clients.clear();
      wss.close();
    },
  };
}
