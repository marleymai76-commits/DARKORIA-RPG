import { describe, expect, it } from 'vitest';
import {
  RESUME_SESSION_KEY,
  RESUME_SESSION_MAX_AGE_MS,
  clearResumeSession,
  loadResumeSession,
  parseResumeSession,
  saveResumeSession,
  type ResumeSessionSnapshot,
} from '../game/sessionResume';
import { shouldBlockPullToRefresh } from '../game/pullToRefreshGuard';

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

function snapshot(overrides?: Partial<ResumeSessionSnapshot>): ResumeSessionSnapshot {
  return {
    version: 1,
    savedAt: 1_000_000,
    playerId: 'jogador-1',
    heroId: 'lunara',
    dragonId: 'aetherion',
    mode: 'open_world',
    mapId: 'cursed_forest',
    continent: 'darkoria_classic',
    territoryNumber: null,
    coords: { x: 1, y: -1 },
    spawn: { x: 1234, y: 567, facingAngle: 1.2 },
    mount: { mounted: true, mode: 'air', altitude: 80 },
    session: {
      xp: 90,
      level: 7,
      evolutionStacks: {},
      kills: 42,
      coinsCollectedInMatch: 300,
      damageDealt: 5000,
      critHits: 3,
      specialCasts: 2,
      elitesDefeated: 1,
      miniBossesDefeated: 0,
      lootDrops: [],
      hpRatio: 0.55,
      ultimateCharge: 70,
    },
    campaign: null,
    ...overrides,
  };
}

describe('voltar de onde estava ao recarregar', () => {
  it('salva e restaura lugar, personagem, dragão, vida e progresso', () => {
    const storage = fakeStorage();
    saveResumeSession(snapshot(), storage);
    const loaded = loadResumeSession('jogador-1', storage, 1_000_000 + 60_000);
    expect(loaded?.spawn).toEqual({ x: 1234, y: 567, facingAngle: 1.2 });
    expect(loaded?.heroId).toBe('lunara');
    expect(loaded?.dragonId).toBe('aetherion');
    expect(loaded?.session.hpRatio).toBe(0.55);
    expect(loaded?.session.kills).toBe(42);
    expect(loaded?.mount?.mode).toBe('air');
  });

  it('sessão velha, de outra conta ou quebrada não restaura', () => {
    const storage = fakeStorage();
    saveResumeSession(snapshot(), storage);
    expect(
      loadResumeSession('jogador-1', storage, 1_000_000 + RESUME_SESSION_MAX_AGE_MS + 1)
    ).toBeNull();
    saveResumeSession(snapshot(), storage);
    expect(loadResumeSession('outra-conta', storage, 1_000_000)).toBeNull();
    storage.setItem(RESUME_SESSION_KEY, '{quebrado');
    expect(loadResumeSession('jogador-1', storage, 1_000_000)).toBeNull();
    expect(parseResumeSession(null)).toBeNull();
  });

  it('limpar remove a sessão guardada', () => {
    const storage = fakeStorage();
    saveResumeSession(snapshot(), storage);
    clearResumeSession(storage);
    expect(loadResumeSession('jogador-1', storage, 1_000_000)).toBeNull();
  });
});

describe('gesto de atualizar a página', () => {
  it('arrastar para baixo no jogo é bloqueado; para cima, não', () => {
    // Sem DOM de menu rolável: alvo nulo = superfície do jogo.
    expect(shouldBlockPullToRefresh(100, 180, null)).toBe(true);
    expect(shouldBlockPullToRefresh(180, 100, null)).toBe(false);
    expect(shouldBlockPullToRefresh(100, 100, null)).toBe(false);
  });
});
