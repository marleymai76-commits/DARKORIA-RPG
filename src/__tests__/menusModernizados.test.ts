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

/**
 * Foto do dono (2026-12-28): menu Multiplayer/Ranking ainda antigo,
 * escuro, abas cortadas na direita e lixeira no ranking.
 */
describe('menu Multiplayer/Ranking modernizado', () => {
  const mp = readComponent('MultiplayerScreen.tsx');

  it('abas todas visíveis sem cortar (grade de 5, sem rolagem lateral)', () => {
    expect(mp).toContain('grid grid-cols-5');
    expect(mp).not.toContain('overflow-x-auto');
    for (const short of ["short: 'Salas'", "short: 'Chefe'", "short: 'Guildas'", "short: 'Ranking'", "short: 'Chat'"]) {
      expect(mp).toContain(short);
    }
  });

  it('lixeira só com moderação ligada do admin, nunca para jogador comum', () => {
    expect(mp).toContain('isAdmin && showModeration');
    expect(mp).toContain('useState(false)');
  });

  it('arte pintada por aba e ranking com pódio', () => {
    expect(mp).toContain('lobby_theron.webp');
    expect(mp).toContain('🥇');
  });
});

/** Conceito do Claude "Santuário do Eclipse" para o lobby (2026-12-28). */
describe('lobby Santuário do Eclipse', () => {
  it('halo do eclipse, no máximo 3 alertas e Jogar quente', () => {
    const mm = readComponent('MainMenu.tsx');
    expect(mm).toContain('darkoria-eclipse-halo');
    expect(mm).toContain('list.slice(0, 3)');
    const css = readFileSync(path.resolve('src/index.css'), 'utf8');
    expect(css).toContain('.darkoria-eclipse-halo');
    expect(css).toContain('#f07300');
  });
});

/** Ideia do Claude para o mapa da campanha (2026-12-28). */
describe('mapa da campanha — mundo que reacende', () => {
  it('bioma por capítulo, rota curva dourada, névoa e medalhões', () => {
    const cs = readComponent('CampaignScreen.tsx');
    expect(cs).toContain('biome-');
    expect(cs).toContain('#F5C542');
    expect(cs).toContain('grid grid-cols-7');
    expect(cs).not.toContain('overflow-x-auto');
  });
});
