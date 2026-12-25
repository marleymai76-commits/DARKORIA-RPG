import { describe, expect, it } from 'vitest';
import { LOBBY_I18N_PT_PT, type LobbyI18nKey } from '../data/lobbyI18n';

describe('DARKORIA Lobby UI i18n & button bindings (PT-PT)', () => {
  it('defines unique keys, non-empty labels, aria-labels, and tooltips for every control', () => {
    const entries = Object.values(LOBBY_I18N_PT_PT);
    const keySet = new Set(entries.map((entry) => entry.key));
    expect(keySet.size).toBe(entries.length);

    for (const entry of entries) {
      expect(entry.label.trim().length).toBeGreaterThan(0);
      expect(entry.ariaLabel.trim().length).toBeGreaterThan(0);
      expect(entry.tooltip.trim().length).toBeGreaterThan(0);
    }
  });

  it('uses concise, non-truncating PT-PT labels in the mobile bottom dock & CTA', () => {
    const bottomKeys: LobbyI18nKey[] = [
      'lobby.dock.inventory',
      'lobby.dock.equipment',
      'lobby.dock.builds',
      'lobby.cta.play',
    ];

    expect(bottomKeys.map((k) => LOBBY_I18N_PT_PT[k].label)).toEqual([
      'INVENTÁRIO',
      'EQUIP.',
      'HERÓIS',
      'JOGAR',
    ]);

    for (const key of bottomKeys) {
      expect(LOBBY_I18N_PT_PT[key].label.length).toBeLessThanOrEqual(10);
      expect(LOBBY_I18N_PT_PT[key].label).not.toContain('PREDEFINI');
      expect(LOBBY_I18N_PT_PT[key].label).not.toContain('BATALHA');
      expect(LOBBY_I18N_PT_PT[key].label).not.toContain('COFRE');
    }
  });

  it('separates top-bar icon actions (Admin, Coroa/Passe, Sino, Som, Definições) into distinct keys', () => {
    const topIconKeys: LobbyI18nKey[] = [
      'lobby.top.admin',
      'lobby.top.vipPass',
      'lobby.top.notifications',
      'lobby.top.audio',
      'lobby.top.settings',
    ];

    const labels = new Set(topIconKeys.map((k) => LOBBY_I18N_PT_PT[k].label));
    expect(labels.size).toBe(topIconKeys.length);
  });

  it('clarifies Open World, Map Selector, World Event banner, and Chronicles scroll actions', () => {
    expect(LOBBY_I18N_PT_PT['lobby.modes.openWorld'].kicker).toBe('EXPLORAÇÃO 3D');
    expect(LOBBY_I18N_PT_PT['lobby.modes.openWorld'].label).toBe('MUNDO ABERTO');
    expect(LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].kicker).toBe('MODO · MAPA');
    // Ranking e Campanha acháveis direto do lobby, com nome visível
    expect(LOBBY_I18N_PT_PT['lobby.right.ranking'].label).toBe('Ranking');
    expect(LOBBY_I18N_PT_PT['lobby.left.campaign'].label).toBe('Campanha');
    expect(LOBBY_I18N_PT_PT['lobby.right.multiplayer'].label).toBe('Online');
    expect(LOBBY_I18N_PT_PT['lobby.right.multiplayer'].ariaLabel).toContain('Guildas');
    expect(LOBBY_I18N_PT_PT['lobby.top.settings'].label).toBe('Configurações');
    expect(LOBBY_I18N_PT_PT['lobby.event.chronicles'].label).toBe('Crônicas');
  });
});
