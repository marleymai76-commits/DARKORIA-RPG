import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Lobby C (2026-12-29): os chips Jornada/Objetivo/Exploração saem da
// tela principal. O objetivo do dia vira pílula no topo (HOJE · x/100,
// prêmio em texto) que abre a folha do próximo passo; Jornada e
// Exploração seguem no Diário (arco) e nas Missões.
describe('DARKORIA — objetivo do dia em pílula, sem chips sobre o herói', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '../components/MainMenu.tsx'),
    'utf8'
  );

  it('não empilha jornada/objetivo/exploração sob o título, sobre o personagem', () => {
    expect(src).not.toContain('buildDragonJourney');
    expect(src).not.toContain('buildExplorationJournal');
    expect(src).not.toContain('lobby-progress-strip');
    expect(src).toContain('throne-pill');
  });

  it('pílula mostra HOJE, objetivo, x/100 e prêmio em texto, e abre a folha do dia', () => {
    expect(src).toContain('HOJE · {objectiveLabel} · {objective.points}/100');
    expect(src).toContain("'PRÊMIO PRONTO'");
    expect(src).toContain('prêmio(s) para resgatar');
    expect(src).toContain('setTodayOpen(true)');
    expect(src).toContain('<LobbyNextStepCard');
    // Diário no arco guarda Jornada/Exploração.
    expect(src).toContain("label: 'Diário'");
  });
});
