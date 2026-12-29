import type { HeroId, MapId } from '../types/game';

/**
 * CRÔNICAS DE DARKORIA — As Memórias dos Heróis (fundação do sistema).
 *
 * Textos APROVADOS pelo administrador em 2026-12-29, escritos em cima
 * dos arcos de origem, fragmentos e campanha que já existiam no jogo
 * (nada de história paralela, nada duplicado). A história inteira fica
 * na aba Memórias dos Heróis do Diário; no mapa, só uma fala marcante
 * aparece uma única vez ao entrar na região do capítulo.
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
  /** Título do arco (estrutura do dono). */
  arcTitle: string;
  /** Título próprio do capítulo aprovado. */
  title: string;
  /** Fala marcante mostrada uma vez ao entrar na região. */
  quote: string;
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

/** Textos aprovados pelo administrador em 2026-12-29, em cima dos arcos/fragmentos que já existiam. */
const APPROVED_CHAPTERS: Record<string, { title: string; quote: string; narrationText: string }> = {
  kael_cronica_1: {
    title: 'Juramento da Cinza',
    quote: 'Queimava a covardia.',
    narrationText:
      'Quando a muralha caiu, eu ainda não era lenda. Era só um guarda com uma espada comum e medo nas mãos. Então Ignar passou sobre nós, e uma brasa dele ficou presa no cabo da minha lâmina. Não queimava a pele. Queimava a covardia. Naquela noite eu fiz o juramento da cinza: não descansar até devolver a luz que Azrak roubou de DARKORIA. Aldric me confiou a lâmina da antiga vigília porque viu o que eu ainda não sabia — a vigília não escolhe o mais forte. Escolhe quem fica de pé quando a muralha cai.',
  },
  kael_cronica_2: {
    title: 'Ecos da Antiga Guarda',
    quote: 'Azrak devora primeiro quem ninguém lembra.',
    narrationText:
      'Os meus companheiros partiram para proteger os ovos, e nenhum voltou para contar como foi. Fiquei eu, a brasa e os nomes. Cada runa que recolho nas cinzas traz um nome que não pode ser esquecido — porque Azrak devora primeiro quem ninguém lembra. No Vulcão Perdido, Torin selou a passagem com magma para proteger o segredo do dragão, e eu aprendi a segunda lição da vigília: guardar um ovo é guardar um futuro que ainda não sabe se defender. Minha cicatriz não é a queimadura. É a lista de nomes.',
  },
  kael_cronica_3: {
    title: 'Juramento de Obsidiana',
    quote: 'Nem que o céu caia em cinzas.',
    narrationText:
      'No topo do vulcão deixei uma lâmina rachada, com a minha assinatura gravada: nem que o céu caia em cinzas. Não era vaidade. Era recado para quem viesse depois — se eu caísse, outro pegaria a vigília. O segredo que ninguém conta é que a brasa no cabo da espada apaga um pouco a cada fenda que Azrak abre. Eu sinto. E é por isso que marcho para a Floresta Sombria sem esperar ordem: onde a sombra cresce, a minha chama tem que chegar primeiro.',
  },
  kael_cronica_4: {
    title: 'Coração de Dragão',
    quote: 'A espada não pesa mais.',
    narrationText:
      'Eu achei que guardava Ignar. Era o contrário. O ovo de fogo, escondido onde nem o aço mais frio sobrevive, guardava a prova de que a nossa vigília valeu a pena. Quando o espírito de Ignar me chamou de Portador da Vigília, entendi: dragão nenhum pertence a herói nenhum. Nós só respondemos ao chamado, um depois do outro, região depois de região, ovo depois de ovo. A espada não pesa mais. Não porque ficou leve — porque agora eu sei para quem eu a carrego.',
  },
  kael_cronica_5: {
    title: 'Herdeiro da Chama',
    quote: 'Herdeiro da Chama não é título de glória. É turno de guarda.',
    narrationText:
      'Azrak já caiu uma vez diante dos cinco, e mesmo assim as fendas continuam ecoando nos 49 setores. Então o meu destino não é uma vitória final. É vigília sem fim: fechar fenda, guardar ovo, lembrar nome, devolver luz. Dizem que cinco dragões unidos podem refazer o selo — mas nunca antes cinco heróis lutaram sob a mesma bandeira. Se esse dia chegar, eu estarei na frente, com a brasa acesa. Herdeiro da Chama não é título de glória. É turno de guarda.',
  },
  morvan_cronica_1: {
    title: 'Páginas Rasgadas',
    quote: 'A sombra protege o que a luz cega.',
    narrationText:
      'Todos temiam o poder de Noxar. Eu li as runas dele. O grimório chegou às minhas mãos com páginas rasgadas, e cada página que faltava era um aviso: alguém, antes de mim, teve medo do que leu. Eu compreendi o que eles não compreenderam — a sombra protege o que a luz cega. Oráculo das Sombras não é título que eu escolhi. É o nome que me deram quando perceberam que eu enxergava melhor no escuro do que eles na claridade.',
  },
  morvan_cronica_2: {
    title: 'A Fronteira do Abismo',
    quote: 'Eu fico no meio.',
    narrationText:
      'Azrak distorceu a magia antiga para devorar almas. Minha missão é selar as fendas que ele deixou abertas. Na Floresta Sombria, o Senhor das Almas sugava espíritos para alimentar o Devorador, e eu vi de perto o que acontece com quem morre sem ninguém guardar a fronteira. Minha cicatriz é conhecer os dois lados: o dos vivos, que temem a sombra, e o dos mortos, que temem ser esquecidos. Eu fico no meio. É um lugar frio, mas alguém tem que ficar.',
  },
  morvan_cronica_3: {
    title: 'Nota de Morvan',
    quote: 'Até na noite mais densa existe caminho de volta.',
    narrationText:
      'Deixei uma nota na Floresta Sombria para quem viesse depois: não temas o nome do dragão sombrio. Ele é o único que ainda lembra a verdadeira voz de Azrak antes da queda. Porque Azrak nem sempre foi o Devorador: um dia ele jurou defender a Cidadela, e a inveja dos cinco ovos transformou a lealdade dele em maldição. Noxar acendeu chamas violetas para lembrar os vivos de que até na noite mais densa existe caminho de volta. Eu sigo essas lanternas. E deixo notas.',
  },
  morvan_cronica_4: {
    title: 'Guardião do Véu',
    quote: 'Nem toda sombra é inimiga.',
    narrationText:
      'Nem toda sombra é inimiga. Noxar vigia a fronteira entre os mundos para que os mortos não respondam ao chamado da Cidadela. Quando o véu cedeu em respeito, entendi o meu lugar: não sou dono da sombra, sou guardião da passagem. Entre a chama e a treva existe o equilíbrio — e agora eu o carrego no pulso, como quem carrega uma chave que não pode perder. Cada fenda que selo é uma porta que Azrak não atravessa. Cada alma que guardo é uma que ele não devora.',
  },
  morvan_cronica_5: {
    title: 'Equilíbrio Eterno',
    quote: 'Continuar escrevendo as páginas que rasgaram.',
    narrationText:
      'Na batalha final, fui eu quem explicou o Selo de Convergência Dracônica: cinco elementos canalizados para romper o escudo de Azrak. Funcionou. E mesmo assim, as fendas ecoam. Então o meu destino não é fechar o livro. É continuar escrevendo as páginas que rasgaram, selando o que abrir, guardando o véu noite após noite. Se um dia os cinco heróis lutarem sob a mesma bandeira e o selo for refeito, quero estar lá — não como herói da luz, mas como a sombra que protegeu o caminho até ela.',
  },
  lunara_cronica_1: {
    title: 'Rastro na Neve',
    quote: 'Aprendi a ouvir o gelo antes de ver o inimigo.',
    narrationText:
      'Aprendi a ouvir o gelo antes de ver o inimigo. Na noite em que o céu congelou, foi Glacius quem salvou a minha vila — não com rugido, mas com silêncio: uma tempestade que congelou o caminho dos que vinham nos apagar. Eu era só uma elfa do crepúsculo com um arco maior que eu. Naquela noite entendi que mirar não é enxergar o alvo. É escutar o mundo até o alvo se revelar. Desde então, cada rastro na neve me conta quem passou, quem fugiu e quem ainda está por vir.',
  },
  lunara_cronica_2: {
    title: 'O Arco Silencioso',
    quote: 'Cada flecha carrega o silêncio da montanha.',
    narrationText:
      'Cada flecha que disparo carrega o silêncio da montanha. Azrak não ouve o golpe até cair — e é assim que tem que ser, porque o Vale Congelado já sofreu barulho demais. Glacius congelou as lágrimas da guerra antiga para o rancor não envenenar os rios do sul. Eu faço o mesmo com a minha raiva: congelo, miro, solto só quando protege alguém. Minha cicatriz é essa: aprendi a atirar sem ódio, num mundo que tenta me ensinar o contrário todos os dias.',
  },
  lunara_cronica_3: {
    title: 'Os Três Espelhos Boreais',
    quote: 'O gelo lembra. Eu também.',
    narrationText:
      'Antes de caçar para a vigília, eu guiava viajantes. Alinhava os três espelhos boreais para a luz atravessar a nevasca e mostrar o caminho de volta — um farol silencioso de esperança. O segredo é que os espelhos não mostravam só a estrada. Mostravam também quem olhava: o medo, a pressa, a vontade de desistir. Vi muita gente se encontrar no gelo. E vi marcas negras onde Azrak tentou quebrar o selo boreal pela força — e falhou. O gelo lembra. Eu também.',
  },
  lunara_cronica_4: {
    title: 'Luz sob a Aurora',
    quote: 'Chamar também é uma forma de mirar.',
    narrationText:
      'Sob a nevasca, Glacius aguarda alguém digno de carregar o seu silêncio. Eu não sei se sou digna. Sei que quando o Rei dos Gigantes selou a Fortaleza de Gelo por ordem de Azrak, foi o meu povo que ficou preso na neve — e foi a aurora que me mostrou por onde entrar. Quando o eclipse passar, meu povo saberá que Glacius nunca nos abandonou. Até lá, eu anuncio o amanhecer para quem ainda está no escuro. É por isso que apresento DARKORIA: chamar também é uma forma de mirar.',
  },
  lunara_cronica_5: {
    title: 'Sentinela Boreal',
    quote: 'Ninguém se perde na neve enquanto houver uma Sentinela Boreal de pé.',
    narrationText:
      'Sentinela não é quem nunca dorme. É quem sabe a hora de acordar os outros. Meu destino é esse: vigiar o norte, alinhar os espelhos, ouvir o gelo e avisar antes da tempestade. Se Azrak voltar por inteiro, ele vai encontrar uma elfa no alto da montanha, arco silencioso, flecha pronta e a aurora atrás de mim. E se eu cair, que a luz dos espelhos continue guiando quem vem depois. Ninguém se perde na neve enquanto houver uma Sentinela Boreal de pé.',
  },
};

export const HERO_CHRONICLE_CHAPTERS: HeroChronicleChapter[] =
  HERO_CHRONICLE_HEROES.flatMap(({ heroId }) =>
    MEMORY_POINTS[heroId].map((point, index) => {
      const id = `${heroId}_cronica_${index + 1}`;
      const approved = APPROVED_CHAPTERS[id];
      return {
        id,
        heroId,
        order: index + 1,
        arcTitle: ARC_TITLES[index],
        title: approved.title,
        quote: approved.quote,
        mapId: point.mapId,
        regionName: point.regionName,
        status: 'aprovado' as const,
        narrationText: approved.narrationText,
        requiresChapterId: index === 0 ? null : `${heroId}_cronica_${index}`,
      };
    })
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

/**
 * Próxima fala marcante para a região: no máximo UMA por entrada de
 * mapa, nunca repete capítulo já descoberto e respeita a ordem dos
 * capítulos de cada herói. Vários capítulos na mesma região entram em
 * fila — o próximo só aparece numa visita seguinte, depois de lido.
 */
export function nextMemoryQuoteForMap(
  state: HeroChroniclesState,
  mapId: MapId
): HeroChronicleChapter | null {
  const candidates = HERO_CHRONICLE_CHAPTERS.filter(
    (chapter) =>
      chapter.mapId === mapId &&
      !state.discoveredChapterIds.includes(chapter.id) &&
      canDiscoverChapter(chapter, state)
  ).sort((a, b) => a.order - b.order);
  return candidates[0] ?? null;
}

/** Capítulos descobertos e ainda não lidos (selo "Novo"). */
export function unreadChapterCount(state: HeroChroniclesState): number {
  return state.discoveredChapterIds.filter(
    (id) => !state.completedChapterIds.includes(id)
  ).length;
}
