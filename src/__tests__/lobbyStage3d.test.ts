import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readComponent(name: string): string {
  return readFileSync(path.resolve('src/components', name), 'utf8');
}

/**
 * Pedido do dono (2026-12-28): no lobby principal tem que mostrar a skin
 * aplicada, em palco 3D — herói e dragão em 3D com a skin, sem perder a
 * arte pintada aprovada nem o giro 360.
 */
describe('palco 3D do lobby com a skin aplicada', () => {
  it('o lobby pintado continua e ganha placa da skin + botão Palco 3D', () => {
    const stage = readComponent('LobbySpinArtStage.tsx');
    expect(stage).toContain('<HomeLobbyArt');
    expect(stage).toContain('data-lobby-skin-plaque');
    expect(stage).toContain('data-lobby-stage3d-open');
    expect(stage).toContain('Palco 3D');
  });

  it('o palco abre lazy por cima do lobby e fecha de volta para a arte', () => {
    const menu = readComponent('MainMenu.tsx');
    expect(menu).toContain("lazy(() =>\n  import('./LobbyHeroStage3D')");
    expect(menu).toContain('data-lobby-stage3d');
    expect(menu).toContain('Voltar à arte');
    expect(menu).toContain('heroSkinTint=');
    expect(menu).toContain('dragonSkinTint=');
    // Skin do dragão: equipada ou a em par com a do herói.
    expect(menu).toContain('getEquippedDragonSkin');
    expect(menu).toContain('pairedSkinId');
  });

  it('o palco 3D tinge herói e dragão com a skin, inclusive no GLB', () => {
    const palco = readComponent('LobbyHeroStage3D.tsx');
    expect(palco).toContain('applySkinTintToModel(heroRig.root, heroSkinTint)');
    expect(palco).toContain(
      'applySkinTintToModel(dragonRig.root, dragonSkinTint)'
    );
    expect(palco).toContain('createCompanionDragonRig(');
  });
});

describe('recompensas das Missões com arte pintada', () => {
  it('cada prêmio da missão mostra sua arte e Resgatar usa o baú pintado', () => {
    const src = readComponent('MissionsScreen.tsx');
    expect(src).toContain('data-mission-rewards');
    expect(src).toContain('<RewardArt kind="ouro" className="w-7 h-7" />');
    expect(src).toContain('<RewardArt kind="cristal" className="w-7 h-7" />');
    expect(src).toContain('<RewardArt kind="pergaminho" className="w-7 h-7" />');
    expect(src).not.toContain('<Gift');
  });
});
