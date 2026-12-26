import type { OpenWorldSessionTransferState } from './engine';
import type { DragonMountMode } from '../data/dragonMount';
import type { CampaignDifficulty, DragonId, HeroId, MapId, WorldContinentId } from '../types/game';

/**
 * Sessão guardada para o jogador voltar de onde estava se a página
 * recarregar (ex.: gesto de atualizar no celular). Sem isto, recarregar
 * caía na tela de login e a partida se perdia.
 */
export const RESUME_SESSION_KEY = 'darkoria_resume_session_v1';
/** Depois disso a sessão guardada é considerada velha e não restaura. */
export const RESUME_SESSION_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export interface ResumeSessionSnapshot {
  version: 1;
  savedAt: number;
  playerId: string;
  heroId: HeroId;
  dragonId: DragonId | null;
  mode: 'open_world' | 'campaign' | 'hunt';
  mapId: MapId;
  continent: WorldContinentId;
  territoryNumber: number | null;
  coords: { x: number; y: number } | null;
  spawn: { x: number; y: number; facingAngle: number };
  mount: { mounted: boolean; mode: DragonMountMode; altitude: number } | null;
  session: OpenWorldSessionTransferState;
  campaign: {
    stageId: string;
    difficulty: CampaignDifficulty;
    isFirstClear: boolean;
  } | null;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function saveResumeSession(
  snapshot: ResumeSessionSnapshot,
  storage: StorageLike | null = defaultStorage()
): void {
  try {
    storage?.setItem(RESUME_SESSION_KEY, JSON.stringify(snapshot));
  } catch {
    // Armazenamento cheio/bloqueado não pode quebrar o jogo.
  }
}

export function clearResumeSession(
  storage: StorageLike | null = defaultStorage()
): void {
  try {
    storage?.removeItem(RESUME_SESSION_KEY);
  } catch {
    // idem
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function parseResumeSession(
  raw: string | null,
  now: number = Date.now()
): ResumeSessionSnapshot | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const s = data as Partial<ResumeSessionSnapshot>;
  if (s.version !== 1) return null;
  if (!isFiniteNumber(s.savedAt) || now - s.savedAt > RESUME_SESSION_MAX_AGE_MS) return null;
  if (typeof s.playerId !== 'string' || !s.playerId) return null;
  if (typeof s.heroId !== 'string' || typeof s.mapId !== 'string') return null;
  if (s.mode !== 'open_world' && s.mode !== 'campaign' && s.mode !== 'hunt') return null;
  if (!s.spawn || !isFiniteNumber(s.spawn.x) || !isFiniteNumber(s.spawn.y)) return null;
  if (!s.session || typeof s.session !== 'object') return null;
  if (s.mode === 'campaign' && (!s.campaign || typeof s.campaign.stageId !== 'string')) {
    return null;
  }
  return {
    version: 1,
    savedAt: s.savedAt,
    playerId: s.playerId,
    heroId: s.heroId,
    dragonId: typeof s.dragonId === 'string' ? s.dragonId : null,
    mode: s.mode,
    mapId: s.mapId,
    continent: s.continent === 'despertar_dos_ceus' ? 'despertar_dos_ceus' : 'darkoria_classic',
    territoryNumber: isFiniteNumber(s.territoryNumber) ? s.territoryNumber : null,
    coords:
      s.coords && isFiniteNumber(s.coords.x) && isFiniteNumber(s.coords.y)
        ? { x: s.coords.x, y: s.coords.y }
        : null,
    spawn: {
      x: s.spawn.x,
      y: s.spawn.y,
      facingAngle: isFiniteNumber(s.spawn.facingAngle) ? s.spawn.facingAngle : 0,
    },
    mount:
      s.mount && typeof s.mount === 'object' && s.mount.mounted
        ? {
            mounted: true,
            mode: s.mount.mode === 'air' ? 'air' : 'ground',
            altitude: isFiniteNumber(s.mount.altitude) ? s.mount.altitude : 0,
          }
        : null,
    session: s.session,
    campaign:
      s.campaign && typeof s.campaign.stageId === 'string'
        ? {
            stageId: s.campaign.stageId,
            difficulty: s.campaign.difficulty ?? 'normal',
            isFirstClear: Boolean(s.campaign.isFirstClear),
          }
        : null,
  };
}

export function loadResumeSession(
  playerId: string,
  storage: StorageLike | null = defaultStorage(),
  now: number = Date.now()
): ResumeSessionSnapshot | null {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(RESUME_SESSION_KEY) ?? null;
  } catch {
    return null;
  }
  const snapshot = parseResumeSession(raw, now);
  if (!snapshot) {
    if (raw) clearResumeSession(storage);
    return null;
  }
  // Sessão de outra conta neste aparelho não restaura.
  if (snapshot.playerId !== playerId) return null;
  return snapshot;
}
