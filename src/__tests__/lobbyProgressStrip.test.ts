import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Regressão (foto do dono, 2026-12-26): Jornada do dragão, Objetivo do
// dia e % explorado ficavam empilhados sob o título, na testa/rosto do
// herói. Eles vivem numa faixa compacta de uma linha no rodapé, acima
// dos botões de jogar — rosto e dragão livres, em pé e deitado.
describe('DARKORIA — faixa de progresso do lobby fora do rosto do herói', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '../components/MainMenu.tsx'),
    'utf8'
  );

  it('não empilha jornada/objetivo/exploração sob o título, sobre o personagem', () => {
    const titleAt = src.indexOf('DARKORIA\n          </h1>');
    const rightRailAt = src.indexOf('RIGHT VERTICAL RAIL');
    expect(titleAt).toBeGreaterThan(-1);
    expect(rightRailAt).toBeGreaterThan(titleAt);
    const center = src.slice(titleAt, rightRailAt);
    expect(center).not.toContain('buildDragonJourney');
    expect(center).not.toContain('buildDailyObjective');
    expect(center).not.toContain('buildExplorationJournal');
    // Só o Convide e ganhe continua sob o título, numa linha só.
    expect(center).toContain('Convide e ganhe');
  });

  it('mostra os três atalhos numa faixa única de 3 colunas no rodapé', () => {
    const footerAt = src.indexOf('BOTTOM REGION');
    expect(footerAt).toBeGreaterThan(-1);
    const footer = src.slice(footerAt);
    expect(footer).toContain(
      'aria-label="Progresso: jornada do dragão, objetivo do dia e exploração"'
    );
    expect(footer).toContain('grid-cols-3');
    expect(footer).toContain('Jornada</span>');
    expect(footer).toContain('Objetivo {objective.points}/100');
    expect(footer).toContain('% explorado</span>');
    // A faixa vem antes dos banners de modo/botões de jogar.
    expect(footer.indexOf('grid-cols-3')).toBeLessThan(
      footer.indexOf('Active World Event Banner')
    );
  });
});
