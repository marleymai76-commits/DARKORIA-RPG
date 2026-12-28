import { readFileSync } from 'node:fs';
import path from 'node:path';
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
    expect(LOBBY_I18N_PT_PT['lobby.left.shop'].tooltip).toMatch(/cristais em abas/i);
    expect(LOBBY_I18N_PT_PT['lobby.left.professions'].tooltip).toMatch(
      /Mercado entre jogadores/
    );
  });

  it('só 2 comércios: Loja (abas Loja/Cristais) e Mercado entre jogadores', () => {
    const mainMenu = readFileSync(
      path.resolve(process.cwd(), 'src/components/MainMenu.tsx'),
      'utf8'
    );
    // Um botão de loja só no lobby: sem botão VIP/premium separado.
    expect(mainMenu).not.toContain("id: 'premium'");
    const shop = readFileSync(
      path.resolve(process.cwd(), 'src/components/ShopScreen.tsx'),
      'utf8'
    );
    expect(shop).toContain("aria-label=\"Áreas da Loja\"");
    expect(shop).toContain('embedded');
    expect(shop).toContain('Mercado entre jogadores');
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
