import { describe, expect, it } from 'vitest';
import { DRAGON_STAGE_TARGET_HEIGHT } from '../game/three/glbDragonLoader';

/**
 * Tamanho do dragão na gameplay (2026-12-26, dono: "o dragão adulto
 * precisa ser grande" / "na visão jogando estão do mesmo tamanho").
 * Herói ~1,85 de altura: adulto visivelmente maior, sem tampar a tela.
 */
describe('Dragão adulto grande na gameplay', () => {
  const HERO_HEIGHT = 1.85;

  it('filhote pequeno, jovem médio, adulto bem maior que o herói', () => {
    expect(DRAGON_STAGE_TARGET_HEIGHT.filhote).toBeLessThan(HERO_HEIGHT * 0.7);
    expect(DRAGON_STAGE_TARGET_HEIGHT.jovem).toBeLessThan(HERO_HEIGHT);
    expect(DRAGON_STAGE_TARGET_HEIGHT.adulto).toBeGreaterThan(HERO_HEIGHT * 1.35);
  });

  it('ancestral e lendário ainda maiores, sem exagerar', () => {
    expect(DRAGON_STAGE_TARGET_HEIGHT.ancestral).toBeGreaterThan(
      DRAGON_STAGE_TARGET_HEIGHT.adulto
    );
    expect(DRAGON_STAGE_TARGET_HEIGHT.lendario).toBeGreaterThan(
      DRAGON_STAGE_TARGET_HEIGHT.ancestral
    );
    expect(DRAGON_STAGE_TARGET_HEIGHT.lendario).toBeLessThan(HERO_HEIGHT * 2.1);
  });
});
