import {
  BestiaryRegionId,
  EXPANDED_CREATURE_MAP,
  REGIONAL_BOSSES,
  REGIONAL_BOSS_EVENTS,
} from './bestiaryExpansion.ts';
import { getWorldTileByCoords } from './worldMap.ts';

export type BossAwakeningState =
  | 'dormant'
  | 'awakening_signs'
  | 'regional_threat'
  | 'boss_awakened'
  | 'hunt_active'
  | 'boss_defeated'
  | 'respawn_cooldown';

export const BOSS_STATE_LABELS: Record<BossAwakeningState, string> = {
  dormant: 'Adormecido',
  awakening_signs: 'Sinais de Despertar',
  regional_threat: 'Ameaça Regional',
  boss_awakened: 'Chefe Desperto',
  hunt_active: 'Caçada em Andamento',
  boss_defeated: 'Chefe Derrotado',
  respawn_cooldown: 'Período de Reaparecimento',
};

export const BOSS_STATE_COLORS: Record<BossAwakeningState, string> = {
  dormant: '#64748B',
  awakening_signs: '#F59E0B',
  regional_threat: '#F97316',
  boss_awakened: '#EF4444',
  hunt_active: '#E11D48',
  boss_defeated: '#22C55E',
  respawn_cooldown: '#38BDF8',
};

export const ALLOWED_BOSS_TRANSITIONS: Record<BossAwakeningState, BossAwakeningState[]> = {
  dormant: ['awakening_signs'],
  awakening_signs: ['regional_threat', 'dormant'],
  regional_threat: ['boss_awakened', 'dormant'],
  boss_awakened: ['hunt_active', 'respawn_cooldown'],
  hunt_active: ['boss_defeated', 'boss_awakened'],
  boss_defeated: ['respawn_cooldown'],
  respawn_cooldown: ['dormant'],
};

export const MAX_CONCURRENT_ACTIVE_BOSS_EVENTS = 2;
export const HUNT_STALE_RECOVERY_MS = 30 * 60 * 1000; // 30 min disconnect/crash safety window

export interface RegionAwakeningEnvironment {
  region: BestiaryRegionId;
  lightingTint: string;
  weatherEffect: string;
  ambientSoundKey: string;
  cameraTremor: boolean;
  threatSignal: string;
  defenseMissionTitle: string;
  tempAggroMult: number;
  tempEliteBonusCount: number;
  tempInvaderWaveCount: number;
}

export const REGION_AWAKENING_ENVIRONMENT: Record<BestiaryRegionId, RegionAwakeningEnvironment> = {
  volcanic: {
    region: 'volcanic',
    lightingTint: '#7C2D12',
    weatherEffect: 'Erupções e cinzas incandescentes',
    ambientSoundKey: 'sfx_volcanic_rumble',
    cameraTremor: true,
    threatSignal: 'Fissuras de lava e rios incandescentes',
    defenseMissionTitle: 'Conter os Monstros de Magma',
    tempAggroMult: 1.35,
    tempEliteBonusCount: 2,
    tempInvaderWaveCount: 2,
  },
  glacial: {
    region: 'glacial',
    lightingTint: '#0C4A6E',
    weatherEffect: 'Nevasca extrema e congelamento ambiental',
    ambientSoundKey: 'sfx_blizzard_howl',
    cameraTremor: false,
    threatSignal: 'Cristais de geada e pilares boreais',
    defenseMissionTitle: 'Defender o Bastião Glacial',
    tempAggroMult: 1.28,
    tempEliteBonusCount: 2,
    tempInvaderWaveCount: 2,
  },
  ancestral_forest: {
    region: 'ancestral_forest',
    lightingTint: '#064E3B',
    weatherEffect: 'Esporos corrompidos e névoa esmeralda',
    ambientSoundKey: 'sfx_forest_roots',
    cameraTremor: true,
    threatSignal: 'Raízes erguidas e plantas hostis',
    defenseMissionTitle: 'Purificar os Guardiões da Mata',
    tempAggroMult: 1.3,
    tempEliteBonusCount: 2,
    tempInvaderWaveCount: 2,
  },
  shadow: {
    region: 'shadow',
    lightingTint: '#2E1065',
    weatherEffect: 'Fendas dimensionais e bruma do vazio',
    ambientSoundKey: 'sfx_abyss_whisper',
    cameraTremor: true,
    threatSignal: 'Rupturas violetas e espectros invasores',
    defenseMissionTitle: 'Selar as Fendas Sombrias',
    tempAggroMult: 1.38,
    tempEliteBonusCount: 2,
    tempInvaderWaveCount: 3,
  },
  celestial: {
    region: 'celestial',
    lightingTint: '#78350F',
    weatherEffect: 'Tempestades astrais e raios solares instáveis',
    ambientSoundKey: 'sfx_astral_chime',
    cameraTremor: false,
    threatSignal: 'Anéis estelares e sentinelas despertando',
    defenseMissionTitle: 'Estabilizar os Pilares Astrais',
    tempAggroMult: 1.32,
    tempEliteBonusCount: 2,
    tempInvaderWaveCount: 2,
  },
};

export interface BossEventRuntime {
  bossId: string;
  region: BestiaryRegionId;
  coordsKey: string;
  state: BossAwakeningState;
  stateEnteredAtMs: number;
  cooldownEndsAtMs: number | null;
  huntInstanceId: string | null;
  participants: string[];
  claimedRewardPlayerIds: string[];
  firstKillClaimedByPlayerIds: string[];
  totalDefeats: number;
  bossHpPct: number;
}

export type BossAwakeningRegistry = Record<string, BossEventRuntime>;

export interface RegionalAlertPayload {
  kind: 'ALERTA REGIONAL';
  headline: string;
  bossId: string;
  bossName: string;
  region: BestiaryRegionId;
  coordsKey: string;
  mapName: string;
  recommendedLevel: number;
  timeRemainingSec: number | null;
  autoTeleport: false;
  state: BossAwakeningState;
}

export interface TemporaryInvasionModifiers {
  bossId: string;
  region: BestiaryRegionId;
  coordsKey: string;
  aggroMult: number;
  eliteBonusCount: number;
  invaderWaveCount: number;
  defenseMissionTitle: string;
  temporaryOnly: true;
}

const ACTIVE_EVENT_STATES = new Set<BossAwakeningState>([
  'awakening_signs',
  'regional_threat',
  'boss_awakened',
  'hunt_active',
]);

export function createInitialBossAwakeningRegistry(nowMs = Date.now()): BossAwakeningRegistry {
  const reg: BossAwakeningRegistry = {};
  for (const boss of REGIONAL_BOSSES) {
    const ev = REGIONAL_BOSS_EVENTS[boss.id];
    reg[boss.id] = {
      bossId: boss.id,
      region: boss.region,
      coordsKey: ev?.canonicalCoordsKey ?? '0,0',
      state: 'dormant',
      stateEnteredAtMs: nowMs,
      cooldownEndsAtMs: null,
      huntInstanceId: null,
      participants: [],
      claimedRewardPlayerIds: [],
      firstKillClaimedByPlayerIds: [],
      totalDefeats: 0,
      bossHpPct: 100,
    };
  }
  return reg;
}

export function countActiveBossEvents(registry: BossAwakeningRegistry): number {
  return Object.values(registry).filter((r) => ACTIVE_EVENT_STATES.has(r.state)).length;
}

export function getNextRecommendedState(current: BossAwakeningState): BossAwakeningState {
  const allowed = ALLOWED_BOSS_TRANSITIONS[current];
  return allowed[0] ?? 'dormant';
}

export function transitionBossState(
  registry: BossAwakeningRegistry,
  bossId: string,
  nextState: BossAwakeningState,
  nowMs = Date.now(),
  participantId?: string
): { ok: boolean; registry: BossAwakeningRegistry; reason?: string } {
  const curr = registry[bossId];
  if (!curr) {
    return { ok: false, registry, reason: `Chefe desconhecido: ${bossId}` };
  }
  const allowed = ALLOWED_BOSS_TRANSITIONS[curr.state];
  if (!allowed.includes(nextState)) {
    return {
      ok: false,
      registry,
      reason: `Transição inválida: ${curr.state} → ${nextState}`,
    };
  }

  // Enforce Android-safe concurrent active event cap when awakening from dormant
  if (!ACTIVE_EVENT_STATES.has(curr.state) && ACTIVE_EVENT_STATES.has(nextState)) {
    if (countActiveBossEvents(registry) >= MAX_CONCURRENT_ACTIVE_BOSS_EVENTS) {
      return {
        ok: false,
        registry,
        reason: `Limite máximo de ${MAX_CONCURRENT_ACTIVE_BOSS_EVENTS} eventos simultâneos atingido`,
      };
    }
  }

  const evMeta = REGIONAL_BOSS_EVENTS[bossId];
  const updated: BossEventRuntime = { ...curr, state: nextState, stateEnteredAtMs: nowMs };

  if (nextState === 'awakening_signs') {
    updated.cooldownEndsAtMs = null;
    updated.bossHpPct = 100;
    updated.claimedRewardPlayerIds = [];
    updated.participants = [];
    updated.huntInstanceId = `${bossId}_${nowMs}`;
  } else if (nextState === 'hunt_active') {
    updated.participants = participantId
      ? Array.from(new Set([...curr.participants, participantId]))
      : [...curr.participants];
  } else if (nextState === 'boss_defeated') {
    updated.bossHpPct = 0;
    updated.totalDefeats += 1;
  } else if (nextState === 'respawn_cooldown') {
    const cdMs = (evMeta?.respawnCooldownSec ?? 900) * 1000;
    updated.cooldownEndsAtMs = nowMs + cdMs;
    updated.participants = [];
    updated.huntInstanceId = null;
  } else if (nextState === 'dormant') {
    updated.cooldownEndsAtMs = null;
    updated.bossHpPct = 100;
    updated.participants = [];
    updated.claimedRewardPlayerIds = [];
    updated.huntInstanceId = null;
  }

  return {
    ok: true,
    registry: { ...registry, [bossId]: updated },
  };
}

export function recordHuntRewardClaim(
  registry: BossAwakeningRegistry,
  bossId: string,
  playerId: string
): { granted: boolean; isFirstKill: boolean; registry: BossAwakeningRegistry } {
  const curr = registry[bossId];
  if (!curr || curr.state !== 'boss_defeated') {
    return { granted: false, isFirstKill: false, registry };
  }
  if (curr.claimedRewardPlayerIds.includes(playerId)) {
    return { granted: false, isFirstKill: false, registry };
  }
  const isFirstKill = !curr.firstKillClaimedByPlayerIds.includes(playerId);
  const updated: BossEventRuntime = {
    ...curr,
    claimedRewardPlayerIds: [...curr.claimedRewardPlayerIds, playerId],
    firstKillClaimedByPlayerIds: isFirstKill
      ? [...curr.firstKillClaimedByPlayerIds, playerId]
      : curr.firstKillClaimedByPlayerIds,
  };
  return {
    granted: true,
    isFirstKill,
    registry: { ...registry, [bossId]: updated },
  };
}

export function getTemporaryInvasionModifiers(
  registry: BossAwakeningRegistry,
  coordsKey: string
): TemporaryInvasionModifiers | null {
  for (const rt of Object.values(registry)) {
    if (
      rt.coordsKey === coordsKey &&
      (rt.state === 'awakening_signs' || rt.state === 'regional_threat')
    ) {
      const env = REGION_AWAKENING_ENVIRONMENT[rt.region];
      return {
        bossId: rt.bossId,
        region: rt.region,
        coordsKey: rt.coordsKey,
        aggroMult: env.tempAggroMult,
        eliteBonusCount: env.tempEliteBonusCount,
        invaderWaveCount: env.tempInvaderWaveCount,
        defenseMissionTitle: env.defenseMissionTitle,
        temporaryOnly: true,
      };
    }
  }
  return null;
}

export function tickBossAwakeningRegistry(
  registry: BossAwakeningRegistry,
  nowMs: number
): BossAwakeningRegistry {
  let next = registry;
  for (const rt of Object.values(registry)) {
    if (
      rt.state === 'respawn_cooldown' &&
      rt.cooldownEndsAtMs !== null &&
      nowMs >= rt.cooldownEndsAtMs
    ) {
      const res = transitionBossState(next, rt.bossId, 'dormant', nowMs);
      if (res.ok) next = res.registry;
    }
  }
  return next;
}

export function recoverInterruptedEvents(
  registry: BossAwakeningRegistry,
  nowMs: number
): BossAwakeningRegistry {
  let next = registry;
  for (const rt of Object.values(registry)) {
    if (
      rt.state === 'hunt_active' &&
      nowMs - rt.stateEnteredAtMs >= HUNT_STALE_RECOVERY_MS
    ) {
      const res = transitionBossState(next, rt.bossId, 'boss_awakened', nowMs);
      if (res.ok) next = res.registry;
    }
  }
  return next;
}

export function buildRegionalAlertPayload(
  rt: BossEventRuntime,
  nowMs = Date.now()
): RegionalAlertPayload | null {
  const headlineMap: Partial<Record<BossAwakeningState, string>> = {
    awakening_signs: 'UMA PRESENÇA ANTIGA FOI DETECTADA',
    regional_threat: 'O CHEFE REGIONAL ESTÁ DESPERTANDO',
    boss_awakened: 'O CHEFE REGIONAL ESTÁ DESPERTANDO',
    hunt_active: 'A CAÇADA LENDÁRIA COMEÇOU',
    boss_defeated: 'O CHEFE FOI DERROTADO',
  };
  const headline = headlineMap[rt.state];
  if (!headline) return null;

  const bossDef = EXPANDED_CREATURE_MAP[rt.bossId];
  const evMeta = REGIONAL_BOSS_EVENTS[rt.bossId];
  const [xStr, yStr] = rt.coordsKey.split(',');
  const tile = getWorldTileByCoords(Number(xStr), Number(yStr));
  const timeRemainingSec =
    rt.state === 'respawn_cooldown' && rt.cooldownEndsAtMs
      ? Math.max(0, Math.round((rt.cooldownEndsAtMs - nowMs) / 1000))
      : null;

  return {
    kind: 'ALERTA REGIONAL',
    headline,
    bossId: rt.bossId,
    bossName: bossDef?.name ?? rt.bossId,
    region: rt.region,
    coordsKey: rt.coordsKey,
    mapName: tile?.name ?? rt.coordsKey,
    recommendedLevel: evMeta?.recommendedLevel ?? 26,
    timeRemainingSec,
    autoTeleport: false,
    state: rt.state,
  };
}
