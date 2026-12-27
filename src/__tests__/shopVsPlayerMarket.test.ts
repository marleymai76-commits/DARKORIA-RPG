import { describe, expect, it } from 'vitest';
import { LOBBY_I18N_PT_PT } from '../data/lobbyI18n';
import { MARKET_CATALOG } from '../data/market';
import { MARKET_ITEMS } from '../data/professions';

/**
 * Loja x Mercado entre jogadores: papéis claros, sem bagunça.
 * - Loja = itens do jogo, preço fixo (ouro/cristais).
 * - Mercado = só entre jogadores, preço do jogador, só ouro.
 * A palavra "Mercado" não pode nomear a loja nem a loja de cristais.
 */
describe('loja x mercado entre jogadores', () => {
  it('botões do lobby nomeiam cada comércio sem confundir', () => {
    expect(LOBBY_I18N_PT_PT['lobby.left.shop'].label).toBe('Loja');
    expect(LOBBY_I18N_PT_PT['lobby.left.shop'].tooltip).not.toMatch(/mercado/i);
    expect(LOBBY_I18N_PT_PT['lobby.left.premium'].tooltip).not.toMatch(/mercado/i);
    expect(LOBBY_I18N_PT_PT['lobby.left.premium'].ariaLabel).toMatch(/Loja de Cristais/);
    expect(LOBBY_I18N_PT_PT['lobby.left.professions'].tooltip).toMatch(
      /Mercado entre jogadores/
    );
  });

  it('catálogos não se misturam: item anunciado não está na loja e vice-versa', () => {
    const shopIds = new Set(MARKET_CATALOG.map((item) => item.id));
    for (const item of MARKET_ITEMS) {
      expect(shopIds.has(item.id)).toBe(false);
    }
  });

  it('mercado entre jogadores é só ouro; cristais ficam na loja', () => {
    for (const item of MARKET_ITEMS) {
      expect(item.referencePriceCoins).toBeGreaterThan(0);
      expect(item.minUnitPriceCoins).toBeGreaterThan(0);
      expect(item.maxUnitPriceCoins).toBeGreaterThan(item.minUnitPriceCoins);
    }
  });
});
