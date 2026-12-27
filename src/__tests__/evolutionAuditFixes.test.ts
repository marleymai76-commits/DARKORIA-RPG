import { describe, expect, it } from 'vitest';
import { getAccountXpForLevel } from '../services/storage';
import {
  DRAGON_RITUAL_MATERIALS,
  DRAGON_UNLOCK_REQUIREMENTS,
} from '../data/dragonRituals';
import { rollVillainLoot } from '../data/villains';

describe('auditoria de evolução — bloqueadores corrigidos', () => {
  it('curva da conta permite chegar ao nível 25 (Aetherion) jogando', () => {
    let total = 0;
    for (let level = 1; level < 25; level += 1) total += getAccountXpForLevel(level);
    // Antes (1.32): ~440 mil XP. Agora deve caber em dezenas de partidas boas.
    expect(total).toBeLessThan(80_000);
    expect(getAccountXpForLevel(1)).toBe(180);
  });

  it('ouro dos rituais não duplica o muro do nível', () => {
    const total = Object.values(DRAGON_UNLOCK_REQUIREMENTS).reduce(
      (sum, req) => sum + req.goldCost,
      0
    );
    expect(total).toBeLessThanOrEqual(71_000);
    expect(DRAGON_UNLOCK_REQUIREMENTS.aetherion.goldCost).toBe(40_000);
  });

  it('fontes anunciadas dos materiais são as reais (sem baú/passe)', () => {
    for (const material of Object.values(DRAGON_RITUAL_MATERIALS)) {
      for (const source of material.sources) {
        expect(source).not.toMatch(/Baú|Passe/);
      }
    }
    for (const req of Object.values(DRAGON_UNLOCK_REQUIREMENTS)) {
      expect(req.dropSourceSummary).not.toMatch(/Baú|Passe/);
    }
  });

  it('drop de elite: nome anunciado é o item recebido', () => {
    for (let i = 0; i < 200; i += 1) {
      const drops = rollVillainLoot({ category: 'elite', sourceName: 'Elite' });
      const material = drops.find(
        (d) => d.itemId === 'mat_magic_crystal' || d.itemId === 'spc_enchant_stone'
      );
      expect(material).toBeDefined();
      if (material?.itemId === 'mat_magic_crystal') {
        expect(material.name).toContain('Cristal');
      } else {
        expect(material?.name).toContain('Pedra');
      }
    }
  });
});
