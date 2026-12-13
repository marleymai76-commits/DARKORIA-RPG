import { describe, expect, it } from 'vitest';
import { HEROES, HERO_MAP } from '../data/heroes';
import { MAPS } from '../data/maps';
import { DarkoriaEngine } from '../game/engine';
import { createDefaultProfile } from '../services/storage';
import { GameSettings, HeroId, MapId, NetworkInputCommand } from '../types/game';

function createStressSettings(overrides?: Partial<GameSettings>): GameSettings {
  const base = createDefaultProfile().settings;
  return {
    ...base,
    sfxEnabled: false,
    bgmEnabled: false,
    autoLevelUp: true,
    matchDurationSec: 600,
    ...overrides,
  };
}

function assertEngineFinite(engine: DarkoriaEngine, context: string): void {
  expect(Number.isFinite(engine.elapsedSec), `${context}: elapsedSec`).toBe(true);
  expect(Number.isFinite(engine.cameraX), `${context}: cameraX`).toBe(true);
  expect(Number.isFinite(engine.cameraY), `${context}: cameraY`).toBe(true);
  expect(Number.isFinite(engine.player.x), `${context}: player.x`).toBe(true);
  expect(Number.isFinite(engine.player.y), `${context}: player.y`).toBe(true);
  expect(Number.isFinite(engine.player.vx), `${context}: player.vx`).toBe(true);
  expect(Number.isFinite(engine.player.vy), `${context}: player.vy`).toBe(true);
  expect(Number.isFinite(engine.player.facingAngle), `${context}: player.facingAngle`).toBe(true);
  expect(Number.isFinite(engine.player.hp), `${context}: player.hp`).toBe(true);

  if (engine.companion) {
    expect(Number.isFinite(engine.companion.x), `${context}: companion.x`).toBe(true);
    expect(Number.isFinite(engine.companion.y), `${context}: companion.y`).toBe(true);
    expect(Number.isFinite(engine.companion.facingAngle), `${context}: companion.angle`).toBe(true);
  }

  for (let i = 0; i < engine.enemies.length; i++) {
    const e = engine.enemies[i];
    expect(Number.isFinite(e.x), `${context}: enemy[${i}].x`).toBe(true);
    expect(Number.isFinite(e.y), `${context}: enemy[${i}].y`).toBe(true);
    expect(Number.isFinite(e.hp), `${context}: enemy[${i}].hp`).toBe(true);
    expect(Number.isFinite(e.facingAngle), `${context}: enemy[${i}].angle`).toBe(true);
  }

  for (let i = 0; i < engine.projectiles.length; i++) {
    const p = engine.projectiles[i];
    expect(Number.isFinite(p.x), `${context}: projectile[${i}].x`).toBe(true);
    expect(Number.isFinite(p.y), `${context}: projectile[${i}].y`).toBe(true);
  }
}

describe('DarkoriaEngine — Estresse Prolongado de Combate, Habilidades e Troca de Mapas', () => {
  it('sustenta combate contínuo por mais de 4 minutos (240s) com dezenas de inimigos, todas as habilidades, dragão, pausa/retomada e injeção de NaN sem corromper estado', () => {
    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: {
        ...HERO_MAP.kael.baseStats,
        maxHp: 50000,
        damage: 280,
      },
      settings: createStressSettings({ matchDurationSec: 600 }),
      activeDragon: {
        dragonId: 'ignar',
        level: 10,
      },
    });

    const totalTicks = 240 * 20; // 240s @ dt=0.05 (4800 steps)
    let tickNum = 0;
    let maxConcurrentEnemies = 0;

    for (let i = 0; i < totalTicks; i++) {
      tickNum += 1;
      // Alterna pausa e retomada periodicamente (simulando abertura de menu/mapa)
      if (i === 900 || i === 2400) {
        engine.setPaused(true);
      } else if (i === 940 || i === 2440) {
        engine.setPaused(false);
      }

      // Simula um quadro corrompido (dt = NaN, moveX/moveY = Infinity) e valida saneamento imediato
      const isMalformedFrame = i === 1500;
      const angle = i * 0.07;
      const skillIdx =
        i % 40 === 5
          ? 1
          : i % 40 === 15
            ? 2
            : i % 40 === 25
              ? 3
              : i % 40 === 35
                ? 4
                : null;
      const dragonSkillIdx = i % 90 === 10 ? 1 : i % 90 === 40 ? 2 : i % 90 === 70 ? 3 : null;

      const cmd: NetworkInputCommand = {
        tick: tickNum,
        playerId: 'stress_tester',
        moveX: isMalformedFrame ? Number.NaN : Math.cos(angle),
        moveY: isMalformedFrame ? Number.POSITIVE_INFINITY : Math.sin(angle),
        basicAttack: true,
        castSpecial: i % 120 === 0,
        dodge: i % 85 === 0,
        castSkillIndex: skillIdx,
        commandDragon: i % 60 === 0,
        commandDragonSkill: dragonSkillIdx,
      };

      engine.step(isMalformedFrame ? Number.NaN : 0.05, cmd);
      maxConcurrentEnemies = Math.max(maxConcurrentEnemies, engine.enemies.length);

      if (i % 400 === 0 || isMalformedFrame) {
        assertEngineFinite(engine, `tick=${i}`);
      }
    }

    assertEngineFinite(engine, 'final_240s');
    expect(engine.elapsedSec).toBeGreaterThan(180);
    expect(maxConcurrentEnemies).toBeGreaterThan(4);
    expect(engine.kills).toBeGreaterThan(0);

    const snap = engine.getHudSnapshot();
    expect(Number.isFinite(snap.hp)).toBe(true);
    expect(Number.isFinite(snap.timeRemainingSec)).toBe(true);
  });

  it('executa todas as habilidades dos 5 heróis e alterna múltiplos biomas sem falhas de estado', () => {
    const heroIds: HeroId[] = HEROES.map((h) => h.id);
    const mapIds: MapId[] = MAPS.slice(0, 4).map((m) => m.id);

    for (let idx = 0; idx < heroIds.length; idx++) {
      const heroId = heroIds[idx];
      const mapId = mapIds[idx % mapIds.length];
      const engine = new DarkoriaEngine({
        heroId,
        mapId,
        effectiveStats: { ...HERO_MAP[heroId].baseStats, maxHp: 8000 },
        settings: createStressSettings({ matchDurationSec: 300 }),
        activeDragon: { dragonId: 'ignar', level: 5 },
      });

      for (let step = 0; step < 300; step++) {
        const slot =
          step === 20 ? 1 : step === 50 ? 2 : step === 80 ? 3 : step === 110 ? 4 : null;
        engine.step(0.05, {
          tick: step + 1,
          playerId: `hero_${heroId}`,
          moveX: Math.sin(step * 0.1),
          moveY: Math.cos(step * 0.1),
          basicAttack: step % 3 === 0,
          castSpecial: step === 140,
          dodge: step === 170,
          castSkillIndex: slot,
          commandDragonSkill: step === 200 ? 2 : null,
        });
      }

      assertEngineFinite(engine, `hero=${heroId},map=${mapId}`);
      expect(engine.isFinished).toBe(false);
    }
  });
});
