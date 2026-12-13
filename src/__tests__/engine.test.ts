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
    ...overrides,
  };
}

function makeInput(overrides?: Partial<NetworkInputCommand>): NetworkInputCommand {
  return {
    tick: 1,
    playerId: 'test_player',
    moveX: 0,
    moveY: 0,
    castSpecial: false,
    ...overrides,
  };
}

describe('DarkoriaEngine — Física, Combate, Colisões e Progressão', () => {
  it('isola a Arena PvP contra monstros, chefes e eventos PvE', () => {
    const kaelStats = HERO_MAP.kael.baseStats;
    const pvpEngine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...kaelStats },
      settings: createTestSettings({ matchDurationSec: 120 }),
      isPvpArena: true,
    });

    for (let i = 0; i < 240; i++) {
      pvpEngine.step(0.05, makeInput());
    }

    expect(pvpEngine.enemies.length).toBe(0);
    expect(pvpEngine.bossSpawned).toBe(false);
    expect(pvpEngine.worldNpc).toBeNull();
    expect(pvpEngine.worldPortal).toBeNull();
  });

  it('impede tunneling do herói ao usar dash em direção a um obstáculo sólido', () => {
    const kaelStats = HERO_MAP.kael.baseStats;
    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...kaelStats },
      settings: createTestSettings({ matchDurationSec: 180 }),
      isPvpArena: true,
    });

    engine.obstacles = [{ x: engine.player.x + 70, y: engine.player.y, radius: 34, variant: 0 }];
    engine.step(0.016, makeInput({ moveX: 1, moveY: 0, dodge: true }));

    for (let i = 0; i < 30; i++) {
      engine.step(0.016, makeInput({ moveX: 1, moveY: 0 }));
    }

    const obs = engine.obstacles[0];
    const dist = Math.hypot(engine.player.x - obs.x, engine.player.y - obs.y);
    expect(dist).toBeGreaterThanOrEqual(engine.player.radius + obs.radius - 1.5);
    expect(engine.player.x).toBeLessThan(obs.x);
  });

  it('bloqueia flechas rápidas da Lunara com colisão varrida (swept) em obstáculos', () => {
    const lunaraStats = HERO_MAP.lunara.baseStats;
    const engine = new DarkoriaEngine({
      heroId: 'lunara',
      mapId: 'cursed_forest',
      effectiveStats: { ...lunaraStats },
      settings: createTestSettings(),
      isPvpArena: true,
    });

    engine.enemies.length = 0;
    engine.player.facingAngle = 0;
    engine.obstacles = [{ x: engine.player.x + 56, y: engine.player.y, radius: 28, variant: 0 }];

    engine.step(0.03, makeInput({ castSkillIndex: 1 }));

    const playerArrows = engine.projectiles.filter((p) => p.fromPlayer);
    expect(playerArrows.length).toBe(0);
  });

  it('processa overflow multi-nível de XP em modo manual e autoLevelUp sem travar escolhas', () => {
    const kaelStats = HERO_MAP.kael.baseStats;

    // 1. Modo Manual: pickup com XP suficiente para múltiplos níveis enfileira escolhas sequenciais
    const manualEngine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...kaelStats },
      settings: createTestSettings({ autoLevelUp: false }),
      isPvpArena: true,
    });

    manualEngine.pickups.push({
      id: 9901,
      kind: 'xp_epic',
      x: manualEngine.player.x,
      y: manualEngine.player.y,
      value: 9999,
      bobPhase: 0,
      magnetized: true,
    });
    manualEngine.step(0.016, makeInput());
    expect(manualEngine.player.level).toBe(2);
    expect(manualEngine.pendingLevelUpChoices).not.toBeNull();

    const firstChoice = manualEngine.pendingLevelUpChoices![0];
    manualEngine.selectEvolution(firstChoice.id);
    expect(manualEngine.player.level).toBe(3);
    expect(manualEngine.pendingLevelUpChoices).not.toBeNull();

    // 2. Modo Automático: deve aplicar múltiplos níveis em um único step
    const autoEngine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...kaelStats },
      settings: createTestSettings({ autoLevelUp: true }),
      isPvpArena: true,
    });
    autoEngine.pickups.push({
      id: 9902,
      kind: 'xp_epic',
      x: autoEngine.player.x,
      y: autoEngine.player.y,
      value: 9999,
      bobPhase: 0,
      magnetized: true,
    });
    autoEngine.step(0.016, makeInput());
    expect(autoEngine.player.level).toBeGreaterThanOrEqual(4);
    expect(autoEngine.pendingLevelUpChoices).toBeNull();
  });

  it('respeita o arco exato de telégrafo cônico ao acertar ou poupar o jogador', () => {
    const kaelStats = HERO_MAP.kael.baseStats;
    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...kaelStats },
      settings: createTestSettings(),
      isPvpArena: true,
    });

    const startHp = engine.player.hp;
    // Cone apontado para Leste (angle=0), com jogador posicionado a Oeste do centro — NÃO pode acertar
    engine.telegraphs.push({
      id: 901,
      kind: 'cone',
      x: engine.player.x + 120,
      y: engine.player.y,
      radius: 260,
      angle: 0,
      coneArc: 1.05,
      elapsed: 0.99,
      duration: 1.0,
      damage: 45,
      color: '#ef4444',
      bossId: 'drakor',
      detonated: false,
    });

    engine.step(0.02, makeInput());
    expect(engine.player.hp).toBe(startHp);

    // Agora cone apontado para Oeste (angle=Math.PI) mirando diretamente no jogador — DEVE acertar
    engine.telegraphs.push({
      id: 902,
      kind: 'cone',
      x: engine.player.x + 120,
      y: engine.player.y,
      radius: 260,
      angle: Math.PI,
      coneArc: 1.05,
      elapsed: 0.99,
      duration: 1.0,
      damage: 45,
      color: '#ef4444',
      bossId: 'drakor',
      detonated: false,
    });

    engine.step(0.02, makeInput());
    expect(engine.player.hp).toBeLessThan(startHp);
  });
});
