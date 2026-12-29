import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/components/MatchResultScreen.tsx', 'utf8');

describe('tela de resultado com arte pintada', () => {
  it('usa a cena pintada oficial de cada herói, sem ícone de caveira', () => {
    for (const hero of ['kael', 'lunara', 'morvan', 'ryker', 'theron']) {
      expect(src).toContain(`/assets/images/lobby_${hero}.webp`);
    }
    expect(src).not.toContain('<Skull');
    expect(src).not.toContain('HeroAvatar');
  });

  it('botões fixos no rodapé e recompensa zerada escondida', () => {
    expect(src).toContain('sticky bottom-0');
    expect(src).toContain('min-h-[52px]');
    expect(src).toContain("result.rewards.coins > 0 ? 'flex' : 'hidden'");
  });
});
