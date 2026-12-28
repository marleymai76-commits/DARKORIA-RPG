import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { JOURNEY_TRAINING_ART } from '../data/journeyTrainingArt';

describe('arte pintada da Jornada e do Treinamento', () => {
  it('tem arte própria para as 5 etapas e os 4 atributos', () => {
    for (const key of [
      'find_egg',
      'hatch',
      'grow',
      'fly',
      'destroy',
      'attack',
      'resistance',
      'speed',
      'elemental',
    ]) {
      expect(JOURNEY_TRAINING_ART[key]).toMatch(/^data:image\/webp;base64,/);
    }
    // Nenhuma arte repetida entre etapa/atributo
    expect(new Set(Object.values(JOURNEY_TRAINING_ART)).size).toBe(9);
  });

  it('as duas telas usam a arte no lugar de só texto', () => {
    const journal = readFileSync(
      new URL('../components/AdventureJournalScreen.tsx', import.meta.url),
      'utf8'
    );
    const dragons = readFileSync(
      new URL('../components/MyDragonsScreen.tsx', import.meta.url),
      'utf8'
    );
    expect(journal).toContain('JOURNEY_TRAINING_ART[step.id]');
    expect(dragons).toContain('JOURNEY_TRAINING_ART[attr.id]');
  });
});
