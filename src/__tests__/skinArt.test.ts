import { describe, expect, it } from 'vitest';
import { SKIN_ART, skinArtFor } from '../data/skinArt';
import { DRAGON_SKINS, HERO_SKINS } from '../data/skins';
import { DEFAULT_PREMIUM_PRODUCTS } from '../data/premiumEconomy';

describe('arte pintada das skins (renovação profissional)', () => {
  it('toda skin de herói tem arte pintada do herói', () => {
    for (const skin of HERO_SKINS) {
      const art = skinArtFor(skin.id);
      expect(art, skin.id).not.toBeNull();
      expect(art?.kind).toBe('hero');
      expect(art?.image).toBe(`/assets/images/lobby_${skin.heroId}.webp`);
      expect(art?.filter).toBe(skin.artFilter);
      expect(art?.primaryColor).toBe(skin.primaryColor);
      expect(art?.accentColor).toBe(skin.accentColor);
      expect(art?.ownerName).toBe(skin.heroName);
    }
  });

  it('toda skin de dragão tem arte pintada do dragão', () => {
    for (const skin of DRAGON_SKINS) {
      const art = skinArtFor(skin.id);
      expect(art, skin.id).not.toBeNull();
      expect(art?.kind).toBe('dragon');
      expect(art?.image).toContain(`dragon_${skin.dragonId}_portrait_`);
      expect(art?.primaryColor).toBe(skin.primaryColor);
      expect(art?.accentColor).toBe(skin.accentColor);
      expect(art?.ownerName).toBe(skin.dragonName);
    }
    // As três da foto do dono:
    expect(skinArtFor('dskin_ignar_magma')?.ownerName).toBe('Ignar');
    expect(skinArtFor('dskin_glacius_gelo')?.ownerName).toBe('Glacius');
    expect(skinArtFor('dskin_noxar_vazio')?.ownerName).toBe('Noxar');
    expect(Object.keys(SKIN_ART)).toHaveLength(
      HERO_SKINS.length + DRAGON_SKINS.length
    );
  });

  it('toda skin vendida na Loja de Cristais tem arte (nada de ícone genérico)', () => {
    const shopSkins = DEFAULT_PREMIUM_PRODUCTS.filter(
      (p) => p.utilityType === 'hero_skin'
    );
    expect(shopSkins.length).toBeGreaterThan(0);
    for (const product of shopSkins) {
      expect(skinArtFor(product.id), product.id).not.toBeNull();
    }
    expect(skinArtFor('skin_kael_eclipse')?.ownerName).toBe('Kael');
    expect(skinArtFor('skin_morvan_astral')?.ownerName).toBe('Morvan');
  });
});
