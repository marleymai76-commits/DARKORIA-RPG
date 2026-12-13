import type {
  CampaignRegionId,
  DragonEvolutionStage,
  DragonId,
  DragonSkillSlot,
  DragonTrainingAttribute,
  EggStatus,
} from '../types/game.ts';

/**
 * Colyseus-ready multiplayer protocol & authoritative dragon/egg contract.
 * Pure TypeScript (no DOM or asset imports) so it can be shared between
 * the Express/WebSocket/Colyseus server and the React/Three.js client.
 */

export const COLYSEUS_ROOM_NAME = 'darkoria_world_room';
export const COLYSEUS_PROTOCOL_VERSION = '2.5.0';

export const CAMPAIGN_REGION_TO_EGG: Record<CampaignRegionId, DragonId> = {
  lost_volcano: 'ignar',
  frozen_valley: 'glacius',
  shadow_forest: 'noxar',
  ancestral_forest: 'sylvara',
  celestial_temple: 'aetherion',
};

export const VALID_DRAGON_IDS: readonly DragonId[] = [
  'ignar',
  'glacius',
  'noxar',
  'sylvara',
  'aetherion',
] as const;

export const VALID_CAMPAIGN_REGIONS: readonly CampaignRegionId[] = [
  'lost_volcano',
  'frozen_valley',
  'shadow_forest',
  'ancestral_forest',
  'celestial_temple',
] as const;

export const VALID_TRAINING_ATTRIBUTES: readonly DragonTrainingAttribute[] = [
  'attack',
  'resistance',
  'speed',
  'elemental',
] as const;

export const CLUES_REQUIRED_FOR_SANCTUM = 3;
export const DRAGON_MAX_LEVEL = 50;
export const DRAGON_MAX_TRAINING_RANK = 20;

export const DRAGON_SKILL_UNLOCK_LEVELS: Record<DragonSkillSlot, number> = {
  1: 1,
  2: 11,
  3: 21,
};

/**
 * Minimum server-enforced interval (ms) between casts of each dragon skill slot
 * (slightly below nominal combat cooldown to tolerate network jitter while blocking spam).
 */
export const DRAGON_SKILL_MIN_COOLDOWN_MS: Record<DragonSkillSlot, number> = {
  1: 2800,
  2: 5200,
  3: 8500,
};

export function resolveDragonEvolutionStage(level: number): DragonEvolutionStage {
  const safeLevel = Math.max(1, Math.min(DRAGON_MAX_LEVEL, Math.floor(level || 1)));
  if (safeLevel >= 41) return 'lendario';
  if (safeLevel >= 31) return 'ancestral';
  if (safeLevel >= 21) return 'adulto';
  if (safeLevel >= 11) return 'jovem';
  return 'filhote';
}

/**
 * Mirrors a Colyseus @Schema PlayerState where egg & dragon ownership is strictly
 * bound per account (`playerId`) and never auto-granted to teammates.
 */
export interface ColyseusPlayerAccountSchema {
  sessionId: string;
  playerId: string;
  playerName: string;
  heroId: string;
  activeDragonId: DragonId | null;
  activeDragonLevel: number;
  activeDragonStage: DragonEvolutionStage | null;
  x: number;
  y: number;
  ownedEggs: Record<DragonId, EggStatus>;
  ownedDragons: Partial<
    Record<
      DragonId,
      {
        level: number;
        evolutionStage: DragonEvolutionStage;
      }
    >
  >;
}

/**
 * Mirrors a Colyseus @Schema WorldRoomState.
 */
export interface ColyseusWorldRoomState {
  roomId: string;
  regionId: CampaignRegionId;
  tick: number;
  players: Record<string, ColyseusPlayerAccountSchema>;
}

/**
 * Colyseus message opcodes for Room.onMessage(...) & WebSocket bindings.
 */
export type ColyseusClientMessageType =
  | 'input:move'
  | 'expedition:clue_found'
  | 'expedition:guardian_defeated'
  | 'expedition:claim_egg'
  | 'dragon:equip'
  | 'dragon:evolve'
  | 'dragon:train'
  | 'dragon:skill_cast';

export type ColyseusServerMessageType =
  | 'session:ready'
  | 'expedition:clue_confirmed'
  | 'expedition:egg_verified'
  | 'expedition:egg_rejected'
  | 'world:other_player_sealed_relic'
  | 'dragon:state_synced'
  | 'dragon:skill_broadcast'
  | 'dragon:skill_rejected';

export interface StartExpeditionSessionRequest {
  playerId: string;
  regionId: CampaignRegionId;
}

export interface StartExpeditionSessionResponse {
  ok: boolean;
  sessionId: string;
  authToken: string;
  playerId: string;
  regionId: CampaignRegionId;
  eggId: DragonId;
  alreadyOwned: boolean;
  serverTime: number;
  colyseusEndpoint: string | null;
}

export interface RecordClueRequest {
  sessionId: string;
  playerId: string;
  regionId: CampaignRegionId;
  clueIndex: number;
}

export interface RecordClueResponse {
  ok: boolean;
  cluesCount: number;
  dungeonUnlocked: boolean;
  error?: string;
}

export interface RecordGuardianDefeatRequest {
  sessionId: string;
  playerId: string;
  regionId: CampaignRegionId;
  bossDefeated: boolean;
}

export interface RecordGuardianDefeatResponse {
  ok: boolean;
  guardianDefeated: boolean;
  error?: string;
}

export interface ValidateEggDiscoveryRequest {
  sessionId: string;
  playerId: string;
  regionId: CampaignRegionId;
  eggId: DragonId;
}

export interface ValidateEggDiscoveryResponse {
  ok: boolean;
  verified: boolean;
  alreadyOwned?: boolean;
  ownerPlayerId: string;
  eggId: DragonId;
  regionId: CampaignRegionId;
  discoveredAt?: number;
  signature?: string;
  rejectionReason?: string;
}

export interface AccountEggsSnapshotResponse {
  ok: boolean;
  playerId: string;
  eggs: Array<{
    eggId: DragonId;
    regionId: CampaignRegionId;
    discoveredAt: number;
    signature: string;
  }>;
}

export interface ValidateDragonSkillRequest {
  playerId: string;
  dragonId: DragonId;
  skillSlot: DragonSkillSlot;
  level: number;
}

export interface ValidateDragonSkillResponse {
  ok: boolean;
  allowed: boolean;
  playerId: string;
  dragonId: DragonId;
  skillSlot: DragonSkillSlot;
  authoritativeLevel: number;
  evolutionStage: DragonEvolutionStage;
  retryAfterMs?: number;
  rejectionReason?: string;
  signature?: string;
}
