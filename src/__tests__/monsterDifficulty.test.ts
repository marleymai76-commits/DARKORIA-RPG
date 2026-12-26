import { describe, expect, it } from 'vitest';
import { resolveMonsterDifficulty } from '../data/villains';

/**
 * Dificuldade dos monstros (2026-12-26): "aumentar mais o grau de
 * dificuldade dos monstros" -> "bem mais fortes". Multiplicador extra só
 * para comum/elite, escalando com o poder; chefe segue PR #37.
 * Perfis: iniciante poder 100, típico ~617, veterano ~2500, forte ~10705.
 * Referência: goblin 34 HP / 8 dano; jogador iniciante 165 HP.
 */
describe('Dificuldade dos monstros comuns e elites', () => {
  const profiles = [
    { name: 'iniciante', power: 100 },
    { name: 'típico', power: 617 },
    { name: 'veterano', power: 2500 },
    { name: 'conta forte', power: 10705 },
  ];

  it('comum fica bem mais forte em todos os perfis, mais ainda para conta forte', () => {
    const mults = profiles.map(
      (p) => resolveMonsterDifficulty({ heroEffectivePower: p.power, category: 'comum' }).hpMult
    );
    expect(mults[0]).toBeGreaterThanOrEqual(1.8);
    expect(mults[3]).toBeGreaterThanOrEqual(2.9);
    for (let i = 1; i < mults.length; i++) expect(mults[i]).toBeGreaterThan(mults[i - 1]);
  });

  it('iniciante nível 1 continua conseguindo jogar', () => {
    const d = resolveMonsterDifficulty({ heroEffectivePower: 100, category: 'comum' });
    const goblinHp = Math.round(34 * d.hpMult);
    const goblinDmg = Math.round(8 * d.damageMult);
    expect(goblinHp).toBeLessThanOrEqual(80); // morre em ~2-3 golpes
    expect(goblinDmg).toBeLessThanOrEqual(165 * 0.1); // ~10+ golpes para derrubar o novato
  });

  it('elite é um degrau acima do comum em vida, dano e recompensa', () => {
    for (const p of profiles) {
      const comum = resolveMonsterDifficulty({ heroEffectivePower: p.power, category: 'comum' });
      const elite = resolveMonsterDifficulty({ heroEffectivePower: p.power, category: 'elite' });
      expect(elite.hpMult).toBeGreaterThan(comum.hpMult * 1.2);
      expect(elite.damageMult).toBeGreaterThan(comum.damageMult);
      expect(elite.xpMult).toBeGreaterThan(comum.xpMult);
      expect(elite.damageCapRatio).toBeLessThanOrEqual(0.18);
    }
  });

  it('dano tem teto por golpe e recompensa acompanha a dificuldade', () => {
    for (const p of profiles) {
      const d = resolveMonsterDifficulty({ heroEffectivePower: p.power, category: 'comum' });
      expect(d.damageCapRatio).toBeLessThanOrEqual(0.12);
      expect(d.xpMult).toBeGreaterThanOrEqual(1.5);
      expect(d.coinMult).toBeGreaterThanOrEqual(1.5);
      expect(d.speedMult).toBeGreaterThan(1);
      expect(d.speedMult).toBeLessThanOrEqual(1.15);
    }
  });
});
