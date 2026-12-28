import { HERO_SKINS } from './skins';

/**
 * Arte pintada das skins na Loja (correção pedida pelo dono em
 * 2026-12-28, foto da loja): skin não aparece mais como ícone
 * genérico de pessoa. Cada cartão mostra a arte pintada oficial do
 * herói (a mesma do lobby, aprovada pelo dono) vestindo as cores da
 * skin — filtro + aura nas cores primária/destaque da skin.
 *
 * Regra do dono respeitada: rosto e corpo não mudam; a skin muda só
 * cor, brilho e detalhe. Usar a pintura oficial garante isso — uma
 * pintura nova por skin correria o risco de mudar o rosto do herói.
 */
export interface SkinArt {
  /** Arte pintada oficial do herói (lobby), já no ar. */
  image: string;
  /** Tingimento da skin sobre a pintura (sem deformar). */
  filter: string;
  primaryColor: string;
  accentColor: string;
  heroName: string;
  theme: string;
}

const HERO_LOBBY_ART: Record<string, string> = {
  kael: '/assets/images/lobby_kael.webp',
  lunara: '/assets/images/lobby_lunara.webp',
  morvan: '/assets/images/lobby_morvan.webp',
  ryker: '/assets/images/lobby_ryker.webp',
  theron: '/assets/images/lobby_theron.webp',
};

export const SKIN_ART: Record<string, SkinArt> = Object.fromEntries(
  HERO_SKINS.map((skin) => [
    skin.id,
    {
      image: HERO_LOBBY_ART[skin.heroId],
      filter: skin.artFilter,
      primaryColor: skin.primaryColor,
      accentColor: skin.accentColor,
      heroName: skin.heroName,
      theme: skin.theme,
    },
  ])
);

export function skinArtFor(productId: string): SkinArt | null {
  return SKIN_ART[productId] ?? null;
}
