import { describe, expect, it } from 'vitest';
import { resolveBossFightStats } from '../data/villains';

/**
 * Balanceamento da luta de chefe (2026-12-25): "quando chega os chefes
 * acaba rapido". Duração estimada = HP / DPS sustentado estimado.
 * Novato não pode bater numa parede; veterano não pode derreter o chefe.
 */
describe('Duração da luta de chefe', () => {
  it('novato (poder 100) luta ~40-65s contra o chefe do mapa inicial', () => {
    const r = resolveBossFightStats({
      scaledHp: 2214,
      scaledDamage: 39,
      heroEffectivePower: 100,
      playerMaxHp: 165,
      kind: 'boss',
    });
    const duration = r.hp / r.estimatedDps;
    expect(duration).toBeGreaterThanOrEqual(40);
    expect(duration).toBeLessThanOrEqual(65);
  });

  it('jogador típico (poder ~600) luta ~55-95s', () => {
    const r = resolveBossFightStats({
      scaledHp: 9367,
      scaledDamage: 120,
      heroEffectivePower: 617,
      playerMaxHp: 450,
      kind: 'boss',
    });
    const duration = r.hp / r.estimatedDps;
    expect(duration).toBeGreaterThanOrEqual(55);
    expect(duration).toBeLessThanOrEqual(95);
  });

  it('veterano fortíssimo (poder >10000) não derrete o chefe em replay', () => {
    const r = resolveBossFightStats({
      scaledHp: 7969,
      scaledDamage: 200,
      heroEffectivePower: 10705,
      playerMaxHp: 1400,
      kind: 'boss',
    });
    const duration = r.hp / r.estimatedDps;
    expect(duration).toBeGreaterThanOrEqual(55);
    expect(duration).toBeLessThanOrEqual(120);
  });

  it('mini-chefe é luta mais curta que chefe, mas não instantânea', () => {
    const r = resolveBossFightStats({
      scaledHp: 1800,
      scaledDamage: 45,
      heroEffectivePower: 300,
      playerMaxHp: 300,
      kind: 'mini_boss',
    });
    const duration = r.hp / r.estimatedDps;
    expect(duration).toBeGreaterThanOrEqual(25);
    expect(duration).toBeLessThanOrEqual(60);
  });

  it('golpe mais forte do chefe (1.45x) nunca passa de ~35% do HP do jogador', () => {
    for (const [scaledDamage, playerMaxHp] of [
      [39, 165],
      [237, 867],
      [400, 1400],
    ] as const) {
      const r = resolveBossFightStats({
        scaledHp: 5000,
        scaledDamage,
        heroEffectivePower: 1000,
        playerMaxHp,
        kind: 'boss',
      });
      expect(r.damage * 1.45).toBeLessThanOrEqual(playerMaxHp * 0.36);
      expect(r.damage).toBeGreaterThan(0);
    }
  });

  it('HP nunca fica abaixo da fórmula antiga nem explode sem teto', () => {
    const weak = resolveBossFightStats({
      scaledHp: 50000,
      scaledDamage: 30,
      heroEffectivePower: 100,
      playerMaxHp: 165,
      kind: 'boss',
    });
    expect(weak.hp).toBeGreaterThanOrEqual(50000);
    const strong = resolveBossFightStats({
      scaledHp: 1000,
      scaledDamage: 30,
      heroEffectivePower: 20000,
      playerMaxHp: 2000,
      kind: 'boss',
    });
    expect(strong.hp).toBeLessThanOrEqual(9000);
  });
});
