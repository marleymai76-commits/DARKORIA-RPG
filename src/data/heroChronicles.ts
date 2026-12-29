import type { HeroId, MapId } from '../types/game';

/**
 * CRÔNICAS DE DARKORIA — As Memórias dos Heróis (fundação do sistema).
 *
 * Regra do administrador (2026-12-29): as histórias de Kael, Morvan e
 * Lunara ainda serão escritas e APROVADAS por ele. Nada aqui é cânone:
 * todo capítulo nasce `aguardando_aprovacao`, sem texto de narração, e
 * não pode ser descoberto, ouvido nem completado pelo jogador.
 * Quando o administrador aprovar um capítulo, basta preencher
 * `narrationText` (texto aprovado) e mudar `status` para `aprovado`
 * num pacote revisado — o diário, o save e o player já funcionam.
 *
 * Save: o progresso mora DENTRO de `explorationJournal` (chave que já
 * existe no perfil), porque o perfil está no limite de chaves do
 * Firestore. Nenhuma chave nova, nenhuma recompensa, nenhuma economia.
 */

export type HeroChronicleStatus = 'aguardando_aprovacao' | 'aprovado' | 'desativado';

export interface HeroChronicleChapter {
  id: string;
  heroId: Extract<HeroId, 'kael' | 'morvan' | 'lunara'>;
  /** 1..5, na estrutura do Prompt Mestre das Crônicas. */
  order: number;
  /** Título do arco (estrutura do dono), não título de história aprovada. */
  arcTitle: string;
  /** Região real do jogo onde fica o ponto Memória Antiga. */
  mapId: MapId;
  regionName: string;
  status: HeroChronicleStatus;
  /** Só existe depois da aprovação do administrador. */
  narrationText: string | null;
  /** Capítulo anterior exigido (null no capítulo I). */
  requiresChapterId: string | null;
}

export interface HeroChroniclesState {
  discoveredChapterIds: string[];
  completedChapterIds: string[];
}

const ARC_TITLES = [
  'Capítulo I — As Origens',
  'Capítulo II — As Primeiras Cicatrizes',
  'Capítulo III — Os Segredos Esquecidos',
  'Capítulo IV — O Chamado das Antigas Terras',
  'Capítulo V — O Destino do Herói',
] as const;

/**
 * Pontos Memória Antiga por herói, só em regiões que já existem no jogo
 * (src/data/maps.ts), espalhados pelo mundo — nunca todos num lugar só.
 */
const MEMORY_POINTS: Record<
  HeroChronicleChapter['heroId'],
  Array<{ mapId: MapId; regionName: string }>
> = {
  kael: [
    { mapId: 'eldoria_ruins', regionName: 'Ruínas de Eldoria' },
    { mapId: 'lost_volcano', regionName: 'Vulcão Perdido' },
    { mapId: 'shadow_forest', regionName: 'Floresta Sombria' },
    { mapId: 'ancestral_forest', regionName: 'Floresta Ancestral' },
    { mapId: 'deep_dungeon', regionName: 'Masmorra Profunda' },
  ],
  morvan: [
    { mapId: 'ancestral_forest', regionName: 'Floresta Ancestral' },
    { mapId: 'eldoria_ruins', regionName: 'Ruínas de Eldoria' },
    { mapId: 'cursed_forest', regionName: 'Floresta Amaldiçoada' },
    { mapId: 'abyssal_cavern', regionName: 'Caverna Abissal' },
    { mapId: 'shadow_forest', regionName: 'Floresta Sombria' },
  ],
  lunara: [
    { mapId: 'celestial_temple', regionName: 'Templo Celestial' },
    { mapId: 'frozen_valley', regionName: 'Vale Congelado' },
    { mapId: 'cursed_forest', regionName: 'Floresta Amaldiçoada' },
    { mapId: 'abyssal_cavern', regionName: 'Caverna Abissal' },
    { mapId: 'celestial_temple', regionName: 'Templo Celestial' },
  ],
};

export const HERO_CHRONICLE_HEROES: Array<{
  heroId: HeroChronicleChapter['heroId'];
  heroName: string;
}> = [
  { heroId: 'kael', heroName: 'Kael' },
  { heroId: 'morvan', heroName: 'Morvan' },
  { heroId: 'lunara', heroName: 'Lunara' },
];

export const HERO_CHRONICLE_CHAPTERS: HeroChronicleChapter[] =
  HERO_CHRONICLE_HEROES.flatMap(({ heroId }) =>
    MEMORY_POINTS[heroId].map((point, index) => ({
      id: `${heroId}_cronica_${index + 1}`,
      heroId,
      order: index + 1,
      arcTitle: ARC_TITLES[index],
      mapId: point.mapId,
      regionName: point.regionName,
      status: 'aguardando_aprovacao' as const,
      narrationText: null,
      requiresChapterId: index === 0 ? null : `${heroId}_cronica_${index}`,
    }))
  );

export function chaptersForHero(
  heroId: HeroChronicleChapter['heroId']
): HeroChronicleChapter[] {
  return HERO_CHRONICLE_CHAPTERS.filter((c) => c.heroId === heroId);
}

export function createDefaultHeroChroniclesState(): HeroChroniclesState {
  return { discoveredChapterIds: [], completedChapterIds: [] };
}

const KNOWN_CHAPTER_IDS = new Set(HERO_CHRONICLE_CHAPTERS.map((c) => c.id));

export function normalizeHeroChroniclesState(raw: unknown): HeroChroniclesState {
  const base = createDefaultHeroChroniclesState();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<HeroChroniclesState>;
  const clean = (value: unknown): string[] =>
    Array.isArray(value)
      ? Array.from(
          new Set(
            value.filter(
              (v): v is string => typeof v === 'string' && KNOWN_CHAPTER_IDS.has(v)
            )
          )
        )
      : [];
  return {
    discoveredChapterIds: clean(data.discoveredChapterIds),
    completedChapterIds: clean(data.completedChapterIds),
  };
}

/** União: conquista nunca volta para trás entre aparelho e nuvem. */
export function mergeHeroChroniclesState(
  a: unknown,
  b: unknown
): HeroChroniclesState {
  const left = normalizeHeroChroniclesState(a);
  const right = normalizeHeroChroniclesState(b);
  return {
    discoveredChapterIds: Array.from(
      new Set([...left.discoveredChapterIds, ...right.discoveredChapterIds])
    ),
    completedChapterIds: Array.from(
      new Set([...left.completedChapterIds, ...right.completedChapterIds])
    ),
  };
}

/**
 * Um capítulo só pode ser descoberto se estiver aprovado pelo
 * administrador, tiver texto de narração aprovado e o capítulo anterior
 * já tiver sido completado. Sem aprovação, nada abre — nem por região.
 */
export function canDiscoverChapter(
  chapter: HeroChronicleChapter,
  state: HeroChroniclesState
): boolean {
  if (chapter.status !== 'aprovado') return false;
  if (!chapter.narrationText || chapter.narrationText.trim().length === 0) {
    return false;
  }
  if (
    chapter.requiresChapterId &&
    !state.completedChapterIds.includes(chapter.requiresChapterId)
  ) {
    return false;
  }
  return true;
}

export function discoverChapter(
  state: HeroChroniclesState,
  chapter: HeroChronicleChapter
): HeroChroniclesState {
  if (!canDiscoverChapter(chapter, state)) return state;
  if (state.discoveredChapterIds.includes(chapter.id)) return state;
  return {
    ...state,
    discoveredChapterIds: [...state.discoveredChapterIds, chapter.id],
  };
}

export function completeChapter(
  state: HeroChroniclesState,
  chapter: HeroChronicleChapter
): HeroChroniclesState {
  if (!state.discoveredChapterIds.includes(chapter.id)) return state;
  if (state.completedChapterIds.includes(chapter.id)) return state;
  return {
    ...state,
    completedChapterIds: [...state.completedChapterIds, chapter.id],
  };
}
