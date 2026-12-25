// Abertura cinematográfica do DARKORIA — história no início, estilo Mythic Heroes.
// Sequência animada dentro do jogo (sem arquivo de vídeo): reaproveita as artes
// oficiais já publicadas, com movimento de câmera, parallax, brasas e legendas.
// Leve no celular: nenhuma arte nova para baixar além das que o jogo já usa.

export const INTRO_SEEN_STORAGE_KEY = 'darkoria_intro_seen_v1';

export type IntroSceneKind = 'image' | 'dragons' | 'heroes' | 'finale';
export type IntroCameraMove = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';

export interface IntroScene {
  id: string;
  kind: IntroSceneKind;
  /** Arte principal da cena (cenas de montagem usam `images`). */
  image?: string;
  /** Artes da montagem (dragões / heróis), na ordem em que aparecem. */
  images?: string[];
  /** Legenda narrada em pt-BR. */
  caption: string;
  /** Duração da cena em milissegundos. */
  durationMs: number;
  camera: IntroCameraMove;
  /** Trilha procedural durante a cena. */
  track: 'menu' | 'boss';
  /** Tom da cena: ameaça ganha vinheta vermelha. */
  tone?: 'normal' | 'threat';
}

const IMG = '/assets/images';

export const INTRO_SCENES: IntroScene[] = [
  {
    id: 'mundo',
    kind: 'image',
    image: `${IMG}/darkoria_splash_bg_1795260101733.webp`,
    caption: 'Darkoria. Um mundo de reinos-cidades, elfos e dragões antigos.',
    durationMs: 5500,
    camera: 'zoom-in',
    track: 'menu',
  },
  {
    id: 'reinos',
    kind: 'image',
    image: `${IMG}/darkoria_official_home_bg_1795430454058.webp`,
    caption: 'Durante séculos, os reinos viveram sob a guarda dos dragões.',
    durationMs: 5500,
    camera: 'pan-right',
    track: 'menu',
  },
  {
    id: 'dragoes',
    kind: 'dragons',
    images: [
      `${IMG}/dragon_ignar_portrait_1795603070292.webp`,
      `${IMG}/dragon_glacius_portrait_1795603071075.webp`,
      `${IMG}/dragon_noxar_portrait_1795603071299.webp`,
      `${IMG}/dragon_sylvara_portrait_1795603070911.webp`,
      `${IMG}/dragon_aetherion_portrait_1795603071622.webp`,
    ],
    caption: 'Ignar, Glacius, Noxar, Sylvara e Aetherion: fogo, gelo, sombra, natureza e luz.',
    durationMs: 6000,
    camera: 'zoom-out',
    track: 'menu',
  },
  {
    id: 'ameaca',
    kind: 'image',
    image: `${IMG}/sanctuary_fire_dragon_banner_1795603069160.webp`,
    caption: 'Então o céu escureceu. Azrak, o Devorador, despertou para devorar o mundo.',
    durationMs: 6000,
    camera: 'zoom-in',
    track: 'boss',
    tone: 'threat',
  },
  {
    id: 'kael',
    kind: 'image',
    image: `${IMG}/lobby_kael.webp`,
    caption: 'Cinco heróis atenderam ao chamado. Kael, a lâmina sombria, foi o primeiro.',
    durationMs: 5500,
    camera: 'pan-left',
    track: 'menu',
  },
  {
    id: 'herois',
    kind: 'heroes',
    images: [
      `${IMG}/figure_kael_1795610292561.webp`,
      `${IMG}/figure_lunara_1795610292999.webp`,
      `${IMG}/figure_morvan_1795610293308.webp`,
      `${IMG}/figure_ryker_1795610294119.webp`,
      `${IMG}/figure_theron_1795610296015.webp`,
    ],
    caption: 'Ao lado de Lunara, a elfa do crepúsculo, eles marcham entre os reinos.',
    durationMs: 6000,
    camera: 'zoom-out',
    track: 'menu',
  },
  {
    id: 'final',
    kind: 'finale',
    image: `${IMG}/lobby_lunara.webp`,
    caption: 'Escolha seu herói, desperte seu dragão e escreva a sua lenda.',
    durationMs: 5500,
    camera: 'zoom-in',
    track: 'menu',
  },
];

export const INTRO_TOTAL_DURATION_MS = INTRO_SCENES.reduce(
  (sum, scene) => sum + scene.durationMs,
  0
);

/** Todas as artes que a abertura usa (para pré-carga preguiçosa). */
export function introImageUrls(): string[] {
  const urls: string[] = [];
  for (const scene of INTRO_SCENES) {
    if (scene.image) urls.push(scene.image);
    if (scene.images) urls.push(...scene.images);
  }
  return [...new Set(urls)];
}

export interface IntroProfileSnapshot {
  accountLevel: number;
  matchesPlayed: number;
}

/**
 * A abertura aparece sozinha só na primeira entrada de um jogador novo:
 * perfil fresco (nível 1, nenhuma partida) e abertura ainda não vista.
 * Quem já joga nunca é obrigado a ver de novo — revê pelas Configurações.
 */
export function shouldAutoShowIntro(
  profile: IntroProfileSnapshot,
  alreadySeen: boolean
): boolean {
  if (alreadySeen) return false;
  return profile.accountLevel <= 1 && profile.matchesPlayed === 0;
}

export function hasSeenIntro(): boolean {
  try {
    return window.localStorage.getItem(INTRO_SEEN_STORAGE_KEY) === '1';
  } catch {
    return true; // sem acesso ao storage, nunca prender o jogador
  }
}

export function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_SEEN_STORAGE_KEY, '1');
  } catch {
    // armazenamento indisponível: a abertura simplesmente não insiste
  }
}
