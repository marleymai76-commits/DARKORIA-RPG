import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readComponent(name: string): string {
  return readFileSync(path.resolve('src/components', name), 'utf8');
}

/**
 * Ordem do dono (2026-12-28): na auditoria era para olhar TODOS os
 * menus e, onde ainda estiver antigo (só texto e ícone), trocar e
 * modernizar. Foto dele: Passe/Baú Dracônico antigo.
 */
describe('varredura de todos os menus — modernização pintada', () => {
  it('menus antigos ganham banner pintado oficial', () => {
    for (const name of [
      'BattlePassScreen.tsx',
      'AdventureJournalScreen.tsx',
      'MapSelectScreen.tsx',
      'CampaignScreen.tsx',
      'MultiplayerScreen.tsx',
      'ThreatChroniclesPanel.tsx',
      'BestiaryPanel.tsx',
      'AncientTreasuresScreen.tsx',
      'ShopScreen.tsx',
      'MyDragonsScreen.tsx',
      'WorldMapScreen.tsx',
      'InventoryScreen.tsx',
      'ProfessionsScreen.tsx',
      'SettingsModal.tsx',
      'InvitePanel.tsx',
    ]) {
      expect(readComponent(name), name).toContain('<PaintedMenuBanner');
    }
  });

  it('Baú Dracônico mostra baú pintado grande e prêmios com arte', () => {
    const bp = readComponent('BattlePassScreen.tsx');
    expect(bp).toContain('alt="Baú Dracônico"');
    expect(bp).toContain('<RewardArt kind="ouro"');
    expect(bp).toContain('<RewardArt kind="ovo"');
    // Marcos com retrato pintado de herói e dragão, sem ícone genérico.
    expect(bp).toContain('HERO_MAP[hm.heroId].portraitUrl');
    expect(bp).toContain('DRAGON_PORTRAIT[m.dragonId]');
  });

  it('Santuário dos Dragões troca ícone de moeda por arte pintada', () => {
    const treasures = readComponent('AncientTreasuresScreen.tsx');
    expect(treasures).toContain('<RewardArt kind="ouro"');
    expect(treasures).not.toContain('<Coins');
    expect(treasures).not.toContain('<Gem');
  });
});
