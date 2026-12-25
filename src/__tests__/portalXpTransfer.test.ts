import { describe, expect, it } from 'vitest';
import { HERO_MAP } from '../data/heroes';
import { DarkoriaEngine } from '../game/engine';
import { createDefaultProfile } from '../services/storage';
import { GameSettings, NetworkInputCommand } from '../types/game';

function createTestSettings(overrides?: Partial<GameSettings>): GameSettings {
  const base = createDefaultProfile().settings;
  return {
    ...base,
    sfxEnabled: false,
    bgmEnabled: false,
    autoLevelUp: true,
    ...overrides,
  };
}

function makeInput(): NetworkInputCommand {
  return {
    tick: 1,
    playerId: 'test_player',
    moveX: 0,
    moveY: 0,
    castSpecial: false,
  };
}

function makeOpenWorldEngine(
  initialSessionState?: ReturnType<DarkoriaEngine['getSessionTransferState']>
): DarkoriaEngine {
  return new DarkoriaEngine({
    heroId: 'lunara',
    mapId: 'cursed_forest',
    effectiveStats: { ...HERO_MAP.lunara.baseStats },
    settings: createTestSettings(),
    isOpenWorld: true,
    initialSessionState,
  });
}

describe('XP da sessão ao atravessar portal (mundo aberto)', () => {
  it('XP, nível, evoluções e contadores atravessam o portal sem zerar nem duplicar', () => {
    const before = makeOpenWorldEngine();

    // Ganha XP suficiente para subir de nível e sobrar XP na barra.
    before.pickups.push({
      id: 9901,
      kind: 'xp_epic',
      x: before.player.x,
      y: before.player.y,
      value: 400,
      bobPhase: 0,
      magnetized: true,
    });
    before.step(0.016, makeInput());
    expect(before.player.level).toBeGreaterThan(1);
    expect(before.player.xp).toBeGreaterThan(0);

    before.kills = 37;
    before.coinsCollectedInMatch = 512;
    before.elitesDefeated = 3;
    before.player.hp = Math.round(before.player.maxHp * 0.5);

    const levelBefore = before.player.level;
    const xpBefore = before.player.xp;
    const xpToNextBefore = before.player.xpToNext;
    const damageBefore = before.player.damage;
    const stacksBefore = { ...before.evolutionStacks };

    // Portal: a tela remonta e um motor novo nasce com o estado transferido.
    const after = makeOpenWorldEngine(before.getSessionTransferState());

    expect(after.player.level).toBe(levelBefore);
    expect(after.player.xp).toBe(xpBefore);
    expect(after.player.xpToNext).toBe(xpToNextBefore);
    expect(after.evolutionStacks).toEqual(stacksBefore);
    expect(after.player.damage).toBe(damageBefore);
    expect(after.kills).toBe(37);
    expect(after.coinsCollectedInMatch).toBe(512);
    expect(after.elitesDefeated).toBe(3);
    expect(after.player.hp).toBeLessThan(after.player.maxHp);
    expect(after.player.hp).toBeGreaterThan(0);

    // Segundo portal seguido: continua igual, sem duplicar recompensa.
    const afterSecond = makeOpenWorldEngine(after.getSessionTransferState());
    expect(afterSecond.player.level).toBe(levelBefore);
    expect(afterSecond.player.xp).toBe(xpBefore);
    expect(afterSecond.kills).toBe(37);
    expect(afterSecond.coinsCollectedInMatch).toBe(512);
  });

  it('sessão nova (sem transferência) começa do zero', () => {
    const fresh = makeOpenWorldEngine();
    expect(fresh.player.level).toBe(1);
    expect(fresh.player.xp).toBe(0);
    expect(fresh.kills).toBe(0);
  });
});
