import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getLobbyArtAngleUrl,
  getLobbyArtMobileUrl,
  getLobbyArtRetryUrl,
  getLobbyArtUrl,
  getLobbyReservePortraitUrl,
  LOBBY_FRONTAL_MAX_RETRIES,
  LOBBY_RESERVE_BG_URL,
  getNextLobbyArtHeroId,
  LOBBY_ART_URLS,
  resolveLobbyEmberCount,
  shouldUseLobbyMobileArt,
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
    // 'auto' resolve pelo aparelho: celular fraco (eco) = 0 brasas;
    // aparelho forte mantém brasas visíveis no lobby (auditoria beta 2026-12-29).
    expect([0, 10, 14, 18]).toContain(resolveLobbyEmberCount('auto'));
  });

  it('12 ângulos do giro 360° seguem lobby_<heroi>_<sufixo>.webp', () => {
    for (const hero of HEROES) {
      expect(getLobbyArtAngleUrl(hero.id, 'frontal')).toBe(
        `/assets/images/lobby_${hero.id}.webp`
      );
      for (const angle of ['r1','d1','d2','r4','r5','b','l5','l4','e2','e1','l1'] as const) {
        expect(getLobbyArtAngleUrl(hero.id, angle)).toBe(
          `/assets/images/lobby_${hero.id}_${angle}.webp`
        );
      }
    }
  });

  it('MainMenu usa a arte com giro por ângulos, sem cena 3D no lobby', () => {
    const mainMenuSrc = fs.readFileSync(
      path.resolve('src/components/MainMenu.tsx'),
      'utf8'
    );
    // Palco isolado: o giro não re-renderiza o MainMenu inteiro.
    expect(mainMenuSrc).toContain('<LobbySpinArtStage');
    expect(mainMenuSrc).toContain('heroId={profile.selectedHeroId}');
    expect(mainMenuSrc).not.toContain('anglePosition');
    const stageSrc = fs.readFileSync(
      path.resolve('src/components/LobbySpinArtStage.tsx'),
      'utf8'
    );
    expect(stageSrc).toContain('<HomeLobbyArt');
    expect(stageSrc).toContain('anglePosition={anglePosition}');
    expect(stageSrc).toContain('preloadAngles={preloadAngles}');
    // Ângulos pré-decodificados em idle, fora do caminho do gesto.
    const artSrc = fs.readFileSync(
      path.resolve('src/components/HomeLobbyArt.tsx'),
      'utf8'
    );
    expect(artSrc).toContain('requestIdleCallback');
    expect(artSrc).toContain('img.decode()');
    // Sem entrada da cena 3D no lobby; o 3D continua em gameplay.
    expect(mainMenuSrc).not.toContain('HomeHallStage3D');
  });

  it('regressão lobby vazio: frontal não depende do onLoad (cache do SW)', () => {
    const artSrc = fs.readFileSync(
      path.resolve('src/components/HomeLobbyArt.tsx'),
      'utf8'
    );
    // Arte servida do cache pode carregar antes do handler: conferir
    // complete/naturalWidth no ref e nunca esconder a frontal atrás disso.
    expect(artSrc).toContain('img.complete && img.naturalWidth > 0');
    expect(artSrc).not.toContain('opacity={currentLoaded ? 1 : 0}');
  });

  it('regressão lobby vazio 2026-12-25: variante _m desligada (404 imutável)', () => {
    expect(getLobbyArtMobileUrl('/assets/images/lobby_lunara.webp')).toBe(
      '/assets/images/lobby_lunara_m.webp'
    );
    expect(getLobbyArtMobileUrl('/assets/images/lobby_lunara_e1.webp')).toBe(
      '/assets/images/lobby_lunara_e1_m.webp'
    );
    // Os `_m` nunca foram gerados e o 404 vem com cache imutável de
    // 1 ano: pedir `_m` deixava o lobby roxo vazio no celular. Até a
    // variante existir com sufixo novo, ninguém pede `_m`.
    expect(shouldUseLobbyMobileArt(390, 'auto')).toBe(false);
    expect(shouldUseLobbyMobileArt(390, 'mobile_eco')).toBe(false);
    expect(shouldUseLobbyMobileArt(390, 'high')).toBe(false);
    expect(shouldUseLobbyMobileArt(1280, 'auto')).toBe(false);
    const artSrc = fs.readFileSync(
      path.resolve('src/components/HomeLobbyArt.tsx'),
      'utf8'
    );
    // Erro já concluído antes do onError (404 do cache) também cai
    // para a arte cheia, e o fallback não é resetado em loop.
    expect(artSrc).toContain('img.naturalWidth === 0');
    expect(artSrc).toContain('failedMobileUrl');
    expect(artSrc).not.toContain('setFellBack(false)');
    // Pré-carga não compete com a seleção; botão só fora da frontal.
    expect(artSrc).toContain('1600');
    const stageSrc = fs.readFileSync(
      path.resolve('src/components/LobbySpinArtStage.tsx'),
      'utf8'
    );
    expect(stageSrc).toContain('SPIN_RETURN_BUTTON_THRESHOLD');
    expect(stageSrc).toContain('setPreloadAngles(false)');
  });
  it('regressão lobby vazio 2026-12-25 (3ª vez): reserva visível + retry furando cache', () => {
    // Artes no ar, mas frontal não pintava no aparelho (cache
    // envenenado/decodificação travada) e ninguém escutava o erro:
    // lobby roxo vazio para sempre. Agora a reserva fica visível por
    // baixo da frontal e erro/demora tenta de novo com ?r=N.
    expect(getLobbyArtRetryUrl('/assets/images/lobby_lunara.webp', 0)).toBe(
      '/assets/images/lobby_lunara.webp'
    );
    expect(getLobbyArtRetryUrl('/assets/images/lobby_lunara.webp', 1)).toBe(
      '/assets/images/lobby_lunara.webp?r=1'
    );
    expect(LOBBY_FRONTAL_MAX_RETRIES).toBeGreaterThanOrEqual(2);
    expect(LOBBY_RESERVE_BG_URL).toContain('darkoria_official_home_bg');
    for (const hero of HEROES) {
      expect(getLobbyReservePortraitUrl(hero.id)).toBe(hero.portraitUrl);
    }
    expect(getLobbyReservePortraitUrl('heroi_inexistente' as HeroId)).toBe(
      HEROES[0].portraitUrl
    );
    const artSrc = fs.readFileSync(
      path.resolve('src/components/HomeLobbyArt.tsx'),
      'utf8'
    );
    // Reserva renderizada enquanto a frontal não carregou; watchdog e
    // retry ligados na frontal (não só onArtError sem ouvinte).
    expect(artSrc).toContain('data-lobby-reserve');
    expect(artSrc).toContain('{!currentLoaded && <LobbyReserveArt');
    expect(artSrc).toContain('LOBBY_FRONTAL_WATCHDOG_MS');
    expect(artSrc).toContain('onError={retryOrFailFrontal}');
    expect(artSrc).toContain('getLobbyArtRetryUrl(getLobbyArtUrl(heroId)');
    // Service worker: cache novo (apaga o envenenado) e imagem só com
    // Content-Type de imagem.
    const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    expect(swSrc).toContain("darkoria-v3"); // v3: teto de cache (auditoria beta)
    expect(swSrc).toContain('looksLikeImage');
  });
});
