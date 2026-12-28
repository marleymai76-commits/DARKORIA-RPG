import { describe, expect, it } from 'vitest';
import { SKIN_ART, skinArtFor } from '../data/skinArt';
import { HERO_SKINS } from '../data/skins';
import { DEFAULT_PREMIUM_PRODUCTS } from '../data/premiumEconomy';

describe('arte pintada das skins na Loja', () => {
  it('toda skin de herói tem arte pintada do herói', () => {
    for (const skin of HERO_SKINS) {
      const art = skinArtFor(skin.id);
      expect(art, skin.id).not.toBeNull();
      expect(art?.image).toBe(`/assets/images/lobby_${skin.heroId}.webp`);
      expect(art?.filter).toBe(skin.artFilter);
      expect(art?.primaryColor).toBe(skin.primaryColor);
      expect(art?.accentColor).toBe(skin.accentColor);
    }
    expect(Object.keys(SKIN_ART)).toHaveLength(HERO_SKINS.length);
  });

  it('toda skin vendida na Loja de Cristais tem arte (nada de ícone genérico)', () => {
    const shopSkins = DEFAULT_PREMIUM_PRODUCTS.filter(
      (p) => p.utilityType === 'hero_skin'
    );
    expect(shopSkins.length).toBeGreaterThan(0);
    for (const product of shopSkins) {
      expect(skinArtFor(product.id), product.id).not.toBeNull();
    }
    // As duas da foto do dono:
    expect(skinArtFor('skin_kael_eclipse')?.heroName).toBe('Kael');
    expect(skinArtFor('skin_morvan_astral')?.heroName).toBe('Morvan');
  });
});
