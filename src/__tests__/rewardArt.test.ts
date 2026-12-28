import { describe, expect, it } from 'vitest';
import { REWARD_ART } from '../data/rewardArt';

describe('pacote 1 de arte pintada (recompensas/moedas)', () => {
  it('tem as 9 artes como data URI webp', () => {
    const kinds = [
      'ouro',
      'cristal',
      'bau',
      'espada',
      'armadura',
      'pocao',
      'ovo',
      'ampulheta',
      'pergaminho',
    ];
    for (const kind of kinds) {
      expect(REWARD_ART[kind], kind).toMatch(/^data:image\/webp;base64,/);
    }
    expect(Object.keys(REWARD_ART)).toHaveLength(9);
  });
});
