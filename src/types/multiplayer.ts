import type {
  CampaignDifficulty,
  DragonEvolutionStage,
  DragonId,
  DragonSkillSlot,
  HeroId,
  MapId,
} from './game.ts';

export type MultiplayerMode = 'coop_dungeon' | 'world_boss' | 'pvp_arena';

export type RemoteAnimState = 'idle' | 'run' | 'attack' | 'skill' | 'dodge';

export interface OnlinePlayerSummary {
  clientId: string;
  playerId: string;
  playerName: string;
  heroId: HeroId;
  heroLevel: number;
  accountLevel: number;
  powerScore: number;
  titleName: string;
  guildTag: string;
  dragonId: DragonId | null;
  dragonLevel: number;
  dragonStage: DragonEvolutionStage | null;
  roomId: string | null;
  status: 'lobby' | 'in_room' | 'in_match';
  /** Última atividade da conexão; usado para ficar só com a sessão mais recente da conta. */
  lastSeenAt?: number;
}

export interface RoomMemberInfo {
  clientId: string;
  playerId: string;
  playerName: string;
  heroId: HeroId;
  heroLevel: number;
  accountLevel: number;
  powerScore: number;
  dragonId: DragonId | null;
  dragonLevel: number;
  dragonStage: DragonEvolutionStage | null;
  activeDragonSkillSlot: DragonSkillSlot | null;
  ready: boolean;
  isHost: boolean;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  facingAngle: number;
  animState: RemoteAnimState;
  isAttacking: boolean;
  activeSkillSlot: number | null;
  kills: number;
  damageDealt: number;
}

export interface MultiplayerRoomSummary {
  roomId: string;
  name: string;
  mode: MultiplayerMode;
  mapId: MapId;
  hostClientId: string;
  hostName: string;
  status: 'waiting' | 'in_match' | 'finished';
  maxPlayers: number;
  members: RoomMemberInfo[];
  createdAt: number;
  winnerName?: string | null;
  campaignStageId?: string | null;
  campaignDifficulty?: CampaignDifficulty | null;
}

export interface WorldBossContributor {
  playerId: string;
  playerName: string;
  heroId: HeroId;
  damage: number;
}

export interface WorldBossLiveState {
  bossInstanceId: string;
  bossId: 'malgrath' | 'drakor' | 'vorax';
  name: string;
  title: string;
  regionName: string;
  mapId: MapId;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  active: boolean;
  respawnAt: number | null;
  totalParticipants: number;
  contributors: WorldBossContributor[];
  lastDefeatedBy: string | null;
}

export interface ChatMessage {
  id: string;
  channel: 'global' | 'room';
  roomId: string | null;
  senderClientId: string;
  senderName: string;
  heroId: HeroId;
  guildTag: string;
  text: string;
  timestamp: number;
}

export interface RemotePlayer3DState {
  clientId: string;
  playerId: string;
  playerName: string;
  heroId: HeroId;
  x: number;
  y: number;
  facingAngle: number;
  hp: number;
  maxHp: number;
  level: number;
  animState: RemoteAnimState;
  isAttacking: boolean;
  activeSkillSlot: number | null;
  dragonId: DragonId | null;
  dragonLevel: number;
  dragonStage: DragonEvolutionStage | null;
  activeDragonSkillSlot: DragonSkillSlot | null;
  mountPhase?: string | null;
  mountAltitude?: number;
  isEnemyInPvP: boolean;
  lastSeenMs: number;
}

export interface RemoteDragonSkillEvent {
  clientId: string;
  playerId: string;
  playerName: string;
  dragonId: DragonId;
  dragonLevel: number;
  dragonStage: DragonEvolutionStage;
  skillSlot: DragonSkillSlot;
  x: number;
  y: number;
  timestamp: number;
}

export interface ActiveMultiplayerMatch {
  roomId: string;
  roomName: string;
  mode: MultiplayerMode;
  mapId: MapId;
  isHost: boolean;
  campaignStageId?: string | null;
  campaignDifficulty?: CampaignDifficulty | null;
}

export interface PvPDamageEvent {
  attackerClientId: string;
  attackerName: string;
  targetClientId: string;
  damage: number;
  isCrit: boolean;
  skillName: string;
  targetRemainingHp: number;
  knockout: boolean;
}

export interface LeaderboardEntryDoc {
  uid: string;
  playerName: string;
  titleName: string;
  heroId: HeroId;
  accountLevel: number;
  powerScore: number;
  bossesDefeated: number;
  totalKills: number;
  dragonCount: number;
  guildTag: string;
  isPublic: boolean;
  bestSurvivalSec?: number;
  bestSurvivalKills?: number;
}

export interface GuildDoc {
  guildId: string;
  name: string;
  tag: string;
  description: string;
  leaderUid: string;
  leaderName: string;
  memberCount: number;
  totalPower: number;
  isPublic: boolean;
}

export interface GuildMemberDoc {
  uid: string;
  guildId: string;
  playerName: string;
  heroId: HeroId;
  role: 'leader' | 'member';
  accountLevel: number;
  powerScore: number;
}

export interface WorldBossHistoryDoc {
  entryId: string;
  bossName: string;
  regionName: string;
  reporterUid: string;
  topContributorName: string;
  totalDamage: number;
  participantCount: number;
  isPublic: boolean;
  defeatedAtMs: number;
}
