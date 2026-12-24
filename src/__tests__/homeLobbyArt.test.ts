import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getLobbyArtUrl,
  getNextLobbyArtHeroId,
  LOBBY_ART_URLS,
  resolveLobbyEmberCount,
} from '../components/HomeLobbyArt';
import { HEROES } from '../data/heroes';
import type { HeroId } from '../types/game';

describe('DARKORIA — arte pintada do lobby por herói', () => {
  it('mapeia os 5 heróis para os arquivos lobby_<heroi>.webp em public/assets/images', () => {
    expect(LOBBY_ART_URLS).toEqual({
      kael: '/assets/images/lobby_kael.webp',
      lunara: '/assets/images/lobby_lunara.webp',
      morvan: '/assets/images/lobby_morvan.webp',
      ryker: '/assets/images/lobby_ryker.webp',
      theron: '/assets/images/lobby_theron.webp',
    });
    // Todo herói do elenco tem arte (e nenhuma arte órfã).
    expect(Object.keys(LOBBY_ART_URLS).sort()).toEqual(
      HEROES.map((h) => h.id).sort()
    );
  });

  it('referencia a arte por URL pública (string), sem import de binário', () => {
    for (const url of Object.values(LOBBY_ART_URLS)) {
      expect(url.startsWith('/assets/images/')).toBe(true);
      expect(url.endsWith('.webp')).toBe(true);
    }
    const src = fs.readFileSync(
      path.resolve('src/components/HomeLobbyArt.tsx'),
      'utf8'
    );
    expect(src).not.toMatch(/from\s+['"][^'"]*\.webp['"]/);
    expect(src).not.toMatch(/import\s*\(\s*['"][^'"]*\.webp['"]\s*\)/);
  });

  it('getLobbyArtUrl devolve a arte do herói e cai para o padrão em id desconhecido', () => {
    expect(getLobbyArtUrl('lunara')).toBe('/assets/images/lobby_lunara.webp');
    expect(getLobbyArtUrl('heroi_inexistente' as HeroId)).toBe(
      '/assets/images/lobby_kael.webp'
    );
  });

  it('getNextLobbyArtHeroId avança na ordem do elenco e dá a volta', () => {
    const order = HEROES.map((h) => h.id);
    for (let i = 0; i < order.length; i++) {
      expect(getNextLobbyArtHeroId(order[i])).toBe(order[(i + 1) % order.length]);
    }
    expect(getNextLobbyArtHeroId('heroi_inexistente' as HeroId)).toBe('kael');
  });

  it('brasas respeitam o preset gráfico (mobile_eco desliga)', () => {
    expect(resolveLobbyEmberCount('mobile_eco')).toBe(0);
    expect(resolveLobbyEmberCount('balanced')).toBeGreaterThan(0);
    expect(resolveLobbyEmberCount('balanced')).toBeLessThan(
      resolveLobbyEmberCount('high')
    );
    expect(resolveLobbyEmberCount('auto')).toBeGreaterThan(0);
  });

  it('MainMenu usa a arte como padrão e mantém a cena 3D lazy só como fallback', () => {
    const mainMenuSrc = fs.readFileSync(
      path.resolve('src/components/MainMenu.tsx'),
      'utf8'
    );
    expect(mainMenuSrc).toContain('<HomeLobbyArt');
    expect(mainMenuSrc).toContain('heroId={profile.selectedHeroId}');
    expect(mainMenuSrc).toContain('onArtError={setLobbyArtFailedHeroId}');
    expect(mainMenuSrc).toContain(
      'lobbyArtFailedHeroId === profile.selectedHeroId'
    );
    // Fallback 3D continua em chunk lazy (Three.js fora do bundle inicial).
    expect(mainMenuSrc).toContain("import('./HomeHallStage3D')");
    expect(mainMenuSrc).not.toMatch(
      /import\s*\{[^}]*HomeHallStage3D[^}]*\}\s*from/
    );
  });
});
