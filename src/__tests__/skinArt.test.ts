import { describe, expect, it } from 'vitest';
import { SKIN_ART, skinArtFor } from '../data/skinArt';
import { DRAGON_SKINS, HERO_SKINS, normalizeSkinCollection } from '../data/skins';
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

  it('coleção Juramentos Quebrados: 5 pares herói+dragão, mesma cor', () => {
    const heroes = HERO_SKINS.filter((s) => s.collection === 'Juramentos Quebrados');
    const dragons = DRAGON_SKINS.filter((s) => s.collection === 'Juramentos Quebrados');
    expect(heroes).toHaveLength(5);
    expect(dragons).toHaveLength(5);
    for (const hero of heroes) {
      const pair = dragons.find((d) => d.id === hero.pairedSkinId);
      expect(pair, hero.id).toBeTruthy();
      expect(pair?.pairedSkinId).toBe(hero.id);
      expect(pair?.primaryColor).toBe(hero.primaryColor);
      expect(pair?.accentColor).toBe(hero.accentColor);
      expect(skinArtFor(hero.id)).not.toBeNull();
      expect(skinArtFor(pair!.id)).not.toBeNull();
      // Compra direta na loja, sem caixa de sorte:
      const product = DEFAULT_PREMIUM_PRODUCTS.find((p) => p.id === hero.id);
      expect(product, hero.id).toBeTruthy();
      expect(product?.utilityType).toBe('hero_skin');
    }
    expect(heroes.map((h) => h.name)).toContain('Kael — Regente das Cinzas');
    expect(heroes.map((h) => h.name)).toContain('Lunara — Viúva do Eclipse');
    expect(heroes.map((h) => h.name)).toContain('Morvan — Sineiro dos Sem Nome');
    expect(heroes.map((h) => h.name)).toContain('Ryker — Corsário da Maré Morta');
    expect(heroes.map((h) => h.name)).toContain('Theron — Santo Estilhaçado');
  });

  it('comprar a skin do herói libera a do dragão em par', () => {
    const collection = normalizeSkinCollection(undefined, {
      premiumOwnedProductIds: ['skin_kael_cinzas'],
    });
    expect(collection.ownedHeroSkinIds).toContain('skin_kael_cinzas');
    expect(collection.ownedDragonSkinIds).toContain('dskin_ignar_cinzas');
  });
});
