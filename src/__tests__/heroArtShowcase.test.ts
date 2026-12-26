import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readComponent(name: string): string {
  return readFileSync(path.resolve('src/components', name), 'utf8');
}

describe('vitrine do herói em arte pintada', () => {
  it('Perfil e Heróis não mostram o modelo 3D procedural', () => {
    for (const file of ['ProfileScreen.tsx', 'CharacterSelectScreen.tsx']) {
      const src = readComponent(file);
      expect(src).not.toContain('LobbyHeroStage3D');
      expect(src).toContain('<HeroArtShowcase');
    }
  });

  it('a vitrine usa as artes de ângulo do lobby com giro e vistas', () => {
    const src = readComponent('HeroArtShowcase.tsx');
    expect(src).toContain('getLobbyArtAngleUrl');
    expect(src).toContain('Girar 360°');
    expect(src).toContain("'Frente'");
    expect(src).toContain("'Costas'");
    expect(src).toContain('data-hero-art-showcase');
  });
});
