import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BESTIARY_ART } from '../data/bestiaryArt';
import { EXPANDED_BESTIARY_CREATURES } from '../data/bestiaryExpansion';
import { MONSTERS } from '../data/enemies';

describe('retrato pintado do Bestiário', () => {
  it('cada monstro e chefe tem retrato próprio', () => {
    for (const c of EXPANDED_BESTIARY_CREATURES) {
      expect(BESTIARY_ART[c.id], c.name).toMatch(/^data:image\/webp;base64,/);
    }
    for (const m of MONSTERS) {
      expect(BESTIARY_ART[m.id], m.name).toMatch(/^data:image\/webp;base64,/);
    }
    expect(new Set(Object.values(BESTIARY_ART)).size).toBe(40);
  });
  it('o painel mostra o retrato, não só ícone', () => {
    const panel = readFileSync(new URL('../components/BestiaryPanel.tsx', import.meta.url), 'utf8');
    expect(panel).toContain('BESTIARY_ART[creature.id]');
    expect(panel).toContain('BESTIARY_ART[m.id]');
    expect(panel).toContain('BESTIARY_ART[boss.id]');
  });
});
