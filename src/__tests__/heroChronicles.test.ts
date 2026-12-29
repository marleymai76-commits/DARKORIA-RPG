import { describe, expect, it } from 'vitest';
import {
  canDiscoverChapter,
  chaptersForHero,
  completeChapter,
  createDefaultHeroChroniclesState,
  discoverChapter,
  HERO_CHRONICLE_CHAPTERS,
  mergeHeroChroniclesState,
  nextMemoryQuoteForMap,
  normalizeHeroChroniclesState,
  unreadChapterCount,
} from '../data/heroChronicles';
import { MAPS } from '../data/maps';
import { splitNarrationChunks } from '../services/freeVoice';
import { normalizeExplorationJournalState } from '../data/explorationJournal';

describe('Crônicas dos Heróis — textos aprovados em cima do existente', () => {
  it('tem 5 capítulos para Kael, Morvan e Lunara, em regiões reais', () => {
    const mapIds = new Set(MAPS.map((m) => m.id));
    for (const heroId of ['kael', 'morvan', 'lunara'] as const) {
      const chapters = chaptersForHero(heroId);
      expect(chapters).toHaveLength(5);
      expect(chapters.map((c) => c.order)).toEqual([1, 2, 3, 4, 5]);
      for (const chapter of chapters) {
        expect(mapIds.has(chapter.mapId)).toBe(true);
      }
    }
    expect(HERO_CHRONICLE_CHAPTERS).toHaveLength(15);
  });

  it('15 capítulos aprovados com texto, título e fala marcante', () => {
    for (const chapter of HERO_CHRONICLE_CHAPTERS) {
      expect(chapter.status).toBe('aprovado');
      expect(chapter.title.length).toBeGreaterThan(0);
      expect(chapter.quote.length).toBeGreaterThan(0);
      expect(chapter.narrationText?.length ?? 0).toBeGreaterThan(200);
    }
    // Ligações do jogo preservadas: Kael/Ignar, Lunara/Glacius, Morvan/Noxar.
    expect(chaptersForHero('kael')[0].narrationText).toContain('Ignar');
    expect(chaptersForHero('lunara')[0].narrationText).toContain('Glacius');
    expect(chaptersForHero('morvan')[0].narrationText).toContain('Noxar');
  });

  it('capítulo I descobre; II só depois de ler o I', () => {
    const [first, second] = chaptersForHero('kael');
    let state = createDefaultHeroChroniclesState();
    expect(canDiscoverChapter(first, state)).toBe(true);
    expect(canDiscoverChapter(second, state)).toBe(false);
    state = discoverChapter(state, first);
    expect(state.discoveredChapterIds).toEqual([first.id]);
    expect(canDiscoverChapter(second, state)).toBe(false);
    state = completeChapter(state, first);
    expect(canDiscoverChapter(second, state)).toBe(true);
  });

  it('fala no mapa: uma por região, nunca repete, fila por ordem', () => {
    let state = createDefaultHeroChroniclesState();
    // Floresta Amaldiçoada tem Lunara III e Morvan III: ambos travados no início.
    expect(nextMemoryQuoteForMap(state, 'cursed_forest')).toBeNull();
    const kaelFirst = nextMemoryQuoteForMap(state, 'eldoria_ruins');
    expect(kaelFirst?.id).toBe('kael_cronica_1');
    state = discoverChapter(state, kaelFirst!);
    // Já descoberto não repete; Morvan II segue travado sem ler o I.
    expect(nextMemoryQuoteForMap(state, 'eldoria_ruins')).toBeNull();
    expect(unreadChapterCount(state)).toBe(1);
    state = completeChapter(state, kaelFirst!);
    expect(unreadChapterCount(state)).toBe(0);
  });

  it('capítulo aprovado exige texto e capítulo anterior concluído', () => {
    const [first, second] = chaptersForHero('lunara');
    const approvedFirst = {
      ...first,
      status: 'aprovado' as const,
      narrationText: 'Texto aprovado pelo administrador.',
    };
    const approvedSecond = {
      ...second,
      status: 'aprovado' as const,
      narrationText: 'Texto aprovado pelo administrador.',
    };
    let state = createDefaultHeroChroniclesState();
    expect(canDiscoverChapter(approvedSecond, state)).toBe(false);
    state = discoverChapter(state, approvedFirst);
    state = completeChapter(state, approvedFirst);
    expect(canDiscoverChapter(approvedSecond, state)).toBe(true);
    expect(
      canDiscoverChapter({ ...approvedFirst, narrationText: '  ' }, state)
    ).toBe(false);
  });

  it('save mora dentro do explorationJournal, sem chave nova', () => {
    const journal = normalizeExplorationJournalState({
      knownNpcIds: ['torin'],
      claimedMilestones: [],
      heroChronicles: {
        discoveredChapterIds: ['kael_cronica_1', 'invalido'],
        completedChapterIds: ['kael_cronica_1'],
      },
    });
    expect(journal.heroChronicles?.discoveredChapterIds).toEqual(['kael_cronica_1']);
    expect(journal.heroChronicles?.completedChapterIds).toEqual(['kael_cronica_1']);
    expect(normalizeHeroChroniclesState(null)).toEqual(
      createDefaultHeroChroniclesState()
    );
  });

  it('narração longa é fatiada sem perder texto (limite de 900 do TTS)', () => {
    const longText = Array.from(
      { length: 40 },
      (_, i) => `Frase número ${i} da memória antiga do herói.`
    ).join(' ');
    const chunks = splitNarrationChunks(longText);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(850);
    expect(chunks.join(' ')).toBe(longText);
    expect(splitNarrationChunks('   ')).toEqual([]);
  });

  it('união aparelho x nuvem: conquista nunca volta para trás', () => {
    const merged = mergeHeroChroniclesState(
      { discoveredChapterIds: ['kael_cronica_1'], completedChapterIds: [] },
      {
        discoveredChapterIds: ['morvan_cronica_1'],
        completedChapterIds: ['kael_cronica_1'],
      }
    );
    expect(merged.discoveredChapterIds.sort()).toEqual([
      'kael_cronica_1',
      'morvan_cronica_1',
    ]);
    expect(merged.completedChapterIds).toEqual(['kael_cronica_1']);
  });
});
