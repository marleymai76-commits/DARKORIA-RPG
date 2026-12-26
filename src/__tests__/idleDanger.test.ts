import { describe, expect, it } from 'vitest';
import { resolveIdleDanger } from '../data/villains';

/**
 * Perigo de ficar parado (2026-12-26): "se eu não mecher mesmo assim o
 * dragão e o personagem não morre". Quem joga nunca sofre pressão; parado
 * e cercado, o enxame derruba em tempo razoável.
 */
describe('Perigo de ficar parado no enxame', () => {
  it('jogador ativo ou sem inimigo perto: nenhuma pressão', () => {
    for (const input of [
      { idleSec: 0, nearbyEnemies: 8 },
      { idleSec: 2.4, nearbyEnemies: 8 },
      { idleSec: 60, nearbyEnemies: 0 },
    ]) {
      const d = resolveIdleDanger(input);
      expect(d.pressure).toBe(0);
      expect(d.damageTakenMult).toBe(1);
      expect(d.iFramesSec).toBe(0.48);
      expect(d.autoCombatPaused).toBe(false);
      expect(d.regenPaused).toBe(false);
    }
  });

  it('parado e cercado: dano sobe, iFrames caem, regeneração e auto-combate param', () => {
    const early = resolveIdleDanger({ idleSec: 3, nearbyEnemies: 6 });
    expect(early.damageTakenMult).toBeGreaterThan(1);
    expect(early.iFramesSec).toBeLessThan(0.48);
    expect(early.regenPaused).toBe(true);

    const late = resolveIdleDanger({ idleSec: 12, nearbyEnemies: 6 });
    expect(late.pressure).toBe(1);
    expect(late.damageTakenMult).toBeGreaterThanOrEqual(2);
    expect(late.iFramesSec).toBeLessThanOrEqual(0.24);
    expect(late.autoCombatPaused).toBe(true);
  });

  it('pressão cresce com o tempo parado e com o tamanho do enxame', () => {
    const one = resolveIdleDanger({ idleSec: 5, nearbyEnemies: 1 });
    const swarm = resolveIdleDanger({ idleSec: 5, nearbyEnemies: 8 });
    const longer = resolveIdleDanger({ idleSec: 9, nearbyEnemies: 1 });
    expect(swarm.pressure).toBeGreaterThan(one.pressure);
    expect(longer.pressure).toBeGreaterThan(one.pressure);
  });

  it('simulação: parado no enxame morre em tempo razoável, ativo não', () => {
    // Golpe típico de comum cercado ~4% do HP máximo, gated pelos iFrames.
    const simulate = (idle: boolean) => {
      let hp = 100;
      let t = 0;
      while (hp > 0 && t < 120) {
        const d = resolveIdleDanger({
          idleSec: idle ? t : 0,
          nearbyEnemies: 6,
        });
        hp -= 4 * d.damageTakenMult;
        t += d.iFramesSec;
      }
      return t;
    };
    const idleDeathSec = simulate(true);
    expect(idleDeathSec).toBeGreaterThan(4); // tempo de reagir ao aviso
    expect(idleDeathSec).toBeLessThan(25); // mas morre parado
    expect(simulate(false)).toBeGreaterThan(idleDeathSec * 1.5);
  });
});
