import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readComponent(name: string): string {
  return readFileSync(path.resolve('src/components', name), 'utf8');
}

/**
 * Pedido do dono (2026-12-28): no lobby principal tem que mostrar a skin
 * aplicada. O Palco 3D foi reprovado no olho dele no mesmo dia ("está
 * horrível": modelo blocado em primeiro plano, dragão cortado). Correção:
 * destaque em arte pintada oficial vestindo a skin, sem modelo 3D no
 * lobby, mantendo a arte pintada aprovada e o giro 360.
 */
describe('destaque pintado da skin aplicada no lobby', () => {
  it('o lobby pintado continua e Ver skin vive na folha Mais (Lobby C, sem placa)', () => {
    const stage = readComponent('LobbySpinArtStage.tsx');
    const menu = readComponent('MainMenu.tsx');
    expect(stage).toContain('<HomeLobbyArt');
    // Lobby C: placa da skin sai da tela principal; Ver skin fica na
    // folha Mais, em até 2 toques, sem cobrir herói nem baú.
    expect(menu).not.toContain('data-lobby-skin-plaque');
    expect(menu).toContain('data-lobby-skin-showcase-open');
    expect(menu).toContain('Ver skin');
    expect(stage).not.toContain('data-lobby-stage3d-open');
  });

  it('o lobby não abre mais modelo 3D em primeiro plano', () => {
    const menu = readComponent('MainMenu.tsx');
    expect(menu).not.toContain('LobbyHeroStage3D');
    expect(menu).not.toContain('data-lobby-stage3d');
    expect(menu).toContain('<LobbySkinShowcase');
    // Skin do dragão: equipada ou a em par com a do herói.
    expect(menu).toContain('getEquippedDragonSkin');
    expect(menu).toContain('pairedSkinId');
  });

  it('o destaque mostra a pintura oficial com a skin, herói e dragão em par', () => {
    const showcase = readComponent('LobbySkinShowcase.tsx');
    expect(showcase).toContain('data-lobby-skin-showcase');
    expect(showcase).toContain('skinArtFor(heroSkin.id)');
    expect(showcase).toContain('skinArtFor(dragonSkin.id)');
    expect(showcase).toContain('<SkinArtwork');
    expect(showcase).toContain('Voltar à arte');
    expect(showcase).not.toContain('LobbyHeroStage3D');
    // Santuário 2.5D do Claude: fundo desfocado, halo/aura na cor da
    // skin, brasas atrás, respiração sutil, raridade = intensidade.
    expect(showcase).toContain('Santuário da Skin');
    expect(showcase).toContain('blur-2xl');
    expect(showcase).toContain('animate-darkoria-halo');
    expect(showcase).toContain('animate-darkoria-breathe');
    expect(showcase).toContain('animate-darkoria-ember');
    expect(showcase).toContain('RARITY_INTENSITY');
    // Movimentos suaves nos dois: herói respirando, capa/cabelo,
    // brilho da arma e dragão respirando, sem deformar a pintura.
    expect(showcase).toContain('animate-darkoria-alive-hero');
    expect(showcase).toContain('animate-darkoria-alive-dragon');
    expect(showcase).toContain('animate-darkoria-cape-drift');
    expect(showcase).toContain('animate-darkoria-weapon-glint');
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
