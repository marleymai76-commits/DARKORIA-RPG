import { DRAGON_SKINS, HERO_SKINS } from './skins';

/**
 * Arte pintada das skins — renovação profissional pedida pelo dono em
 * 2026-12-28 (fotos da Loja e da tela de Skins): nenhuma skin aparece
 * mais como ícone genérico de pessoa nem retângulo colorido com nome.
 *
 * Cada skin mostra a arte pintada oficial do herói/dragão (a mesma do
 * lobby e dos retratos, aprovada pelo dono) vestindo as cores da skin:
 * filtro de tingimento + aura nas cores primária/destaque + moldura
 * da raridade. Regra do dono respeitada: rosto e corpo não mudam;
 * skin é só visual, nunca poder. Usar a pintura oficial garante isso
 * — uma pintura nova por skin correria o risco de mudar o rosto.
 */
export interface SkinArt {
  /** Arte pintada oficial do herói/dragão, já no ar. */
  image: string;
  /** Tingimento da skin sobre a pintura (sem deformar). */
  filter: string;
  primaryColor: string;
  accentColor: string;
  /** Nome do herói/dragão dono da skin. */
  ownerName: string;
  theme: string;
  rarity: string;
  kind: 'hero' | 'dragon';
}

const HERO_LOBBY_ART: Record<string, string> = {
  kael: '/assets/images/lobby_kael.webp',
  lunara: '/assets/images/lobby_lunara.webp',
  morvan: '/assets/images/lobby_morvan.webp',
  ryker: '/assets/images/lobby_ryker.webp',
  theron: '/assets/images/lobby_theron.webp',
};

const DRAGON_PORTRAIT_ART: Record<string, string> = {
  ignar: '/assets/images/dragon_ignar_portrait_1795603070292.webp',
  glacius: '/assets/images/dragon_glacius_portrait_1795603071075.webp',
  noxar: '/assets/images/dragon_noxar_portrait_1795603071299.webp',
  sylvara: '/assets/images/dragon_sylvara_portrait_1795603070911.webp',
  aetherion: '/assets/images/dragon_aetherion_portrait_1795603071622.webp',
};

/** Tingimento por tema para dragões (eles não têm artFilter próprio). */
const DRAGON_THEME_FILTER: Record<string, string> = {
  Magma: 'sepia(0.5) saturate(1.7) hue-rotate(-20deg) brightness(1.06)',
  Gelo: 'saturate(1.25) hue-rotate(24deg) brightness(1.14)',
  'Vazio Astral': 'saturate(1.5) hue-rotate(-26deg) brightness(1.05)',
  Aurora: 'saturate(1.45) hue-rotate(48deg) brightness(1.08)',
  Soberano: 'sepia(0.4) saturate(1.45) hue-rotate(-10deg) brightness(1.12)',
  Cinzas: 'sepia(0.55) saturate(1.35) hue-rotate(-16deg) brightness(0.98) contrast(1.08)',
  'Eclipse da Viúva': 'saturate(1.2) hue-rotate(14deg) brightness(0.94) contrast(1.1)',
  'Sino dos Sem Nome': 'sepia(0.35) saturate(1.3) hue-rotate(38deg) brightness(0.98)',
  'Maré Morta': 'saturate(1.35) hue-rotate(30deg) brightness(1.0) contrast(1.06)',
  'Santo Estilhaçado': 'sepia(0.45) saturate(1.4) hue-rotate(-8deg) brightness(1.05) contrast(1.08)',
};

export const SKIN_ART: Record<string, SkinArt> = Object.fromEntries([
  ...HERO_SKINS.map((skin) => [
    skin.id,
    {
      image: HERO_LOBBY_ART[skin.heroId],
      filter: skin.artFilter,
      primaryColor: skin.primaryColor,
      accentColor: skin.accentColor,
      ownerName: skin.heroName,
      theme: skin.theme,
      rarity: skin.rarity,
      kind: 'hero' as const,
    },
  ]),
  ...DRAGON_SKINS.map((skin) => [
    skin.id,
    {
      image: DRAGON_PORTRAIT_ART[skin.dragonId],
      filter: DRAGON_THEME_FILTER[skin.theme] ?? 'saturate(1.3)',
      primaryColor: skin.primaryColor,
      accentColor: skin.accentColor,
      ownerName: skin.dragonName,
      theme: skin.theme,
      rarity: skin.rarity,
      kind: 'dragon' as const,
    },
  ]),
]);

export function skinArtFor(skinId: string): SkinArt | null {
  return SKIN_ART[skinId] ?? null;
}
