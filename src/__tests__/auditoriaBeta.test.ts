import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Auditoria técnica geral da beta (2026-12-29, equipe de especialistas).
 * Trava as correções do pacote: microfone liberado só para a própria
 * origem (o ditado por voz nascia bloqueado pelo header), eco resolvido
 * fora da batalha, cache do service worker com teto e robots/sitemap
 * reais (antes 404 / HTML do SPA).
 */
describe('auditoria beta — headers, eco e cache', () => {
  const vercel = JSON.parse(
    fs.readFileSync(path.resolve('vercel.json'), 'utf8')
  ) as {
    headers: Array<{
      source: string;
      headers: Array<{ key: string; value: string }>;
    }>;
    rewrites: Array<{ source: string; destination: string }>;
  };

  it('microfone liberado só para a própria origem; câmera e GPS desligados', () => {
    const all = vercel.headers.flatMap((h) => h.headers);
    const policy = all.find((h) => h.key === 'Permissions-Policy');
    expect(policy?.value).toContain('microphone=(self)');
    expect(policy?.value).toContain('camera=()');
    expect(policy?.value).toContain('geolocation=()');
  });

  it('immutable só para arquivo com hash; imagem pública sem immutable', () => {
    const immutable = vercel.headers.filter((h) =>
      h.headers.some((hh) => hh.value.includes('immutable'))
    );
    expect(immutable.length).toBeGreaterThan(0);
    for (const rule of immutable) {
      expect(rule.source).not.toBe('/assets/(.*)');
      expect(rule.source).not.toContain('images');
    }
    const images = vercel.headers.find((h) =>
      h.source.includes('/assets/images/')
    );
    expect(images).toBeTruthy();
    expect(
      images?.headers.some((hh) => hh.value.includes('immutable'))
    ).toBe(false);
  });

  it('robots.txt e sitemap.xml existem e ficam fora do rewrite SPA', () => {
    expect(fs.existsSync(path.resolve('public/robots.txt'))).toBe(true);
    expect(fs.existsSync(path.resolve('public/sitemap.xml'))).toBe(true);
    const spa = vercel.rewrites.find((r) => r.destination === '/index.html');
    expect(spa?.source).toContain('robots');
    expect(spa?.source).toContain('sitemap');
  });

  it('lobby, abertura e palco usam eco resolvido (auto em celular fraco)', () => {
    for (const file of [
      'src/components/HomeLobbyArt.tsx',
      'src/components/IntroCinematic.tsx',
      'src/components/DragonStage3D.tsx',
    ]) {
      const src = fs.readFileSync(path.resolve(file), 'utf8');
      expect(src, file).toContain('isEcoPerformanceMode');
    }
    const lobby = fs.readFileSync(
      path.resolve('src/components/HomeLobbyArt.tsx'),
      'utf8'
    );
    expect(lobby).not.toContain(
      "if (performanceMode === 'mobile_eco' && !preloadAngles)"
    );
  });

  it('service worker v3 com teto de entradas e JS/CSS network-first', () => {
    const sw = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    expect(sw).toContain("darkoria-v3");
    expect(sw).toContain('MAX_CACHE_ENTRIES');
    expect(sw).toContain('trimCache');
    // nunca intercepta login nem API
    expect(sw).toContain("/__/auth/");
    expect(sw).toContain("/api/");
  });
});

describe('auditoria beta — seguranca e dados do jogador', () => {
  const server = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  const store = fs.readFileSync(
    path.resolve('src/server/db/authoritativeStateStore.ts'),
    'utf8'
  );

  it('C1: erro de leitura do banco nunca grava por cima (fail-closed)', () => {
    expect(store).toContain('loadAuthoritativeStateResult');
    expect(store).toContain("kind: 'error'");
    expect(store).toContain('status.loadError');
    // gravações bloqueadas enquanto houver erro de leitura
    expect(store).toContain('status.migrated || status.loadError');
    // boot só semeia banco comprovadamente vazio
    expect(server).toContain("pgLoad.kind === 'empty'");
    expect(server).toContain('!persistence.loadError');
  });

  it('C3: travas de farm — venda 1 a 1, tetos diarios e seed de convidado', () => {
    expect(server).toContain("kind === 'equipment' ? 1 : 99");
    expect(server).toContain('daily_sell_cap');
    expect(server).toContain('match_reward_too_fast');
    expect(server).toContain('dailyMatchCoinsLeft');
    expect(server).toContain('seedCaps');
    expect(server).toContain(':sell:');
    expect(server).toContain(':match:');
  });

  it('loja na web nao promete compra sem ponte da Play Store', () => {
    const panel = fs.readFileSync(
      path.resolve('src/components/PlayBillingStorePanel.tsx'),
      'utf8'
    );
    expect(panel).toContain('!loading && !bridgeAvailable');
    expect(panel).toContain('Em breve — na fase beta nada é vendido');
  });

  it('perfil na nuvem cabe no limite de 40 chaves da regra do Firestore', () => {
    const firebase = fs.readFileSync(
      path.resolve('src/services/firebase.ts'),
      'utf8'
    );
    const start = firebase.indexOf('const cleanProfileMap = stripUndefinedDeep({');
    expect(start).toBeGreaterThan(-1);
    const block = firebase.slice(start, firebase.indexOf('});', start));
    const keys = block
      .split('\n')
      .map((line) => line.match(/^\s{6}([A-Za-z][A-Za-z0-9]*):/)?.[1])
      .filter(Boolean);
    expect(keys.length).toBeGreaterThan(30);
    expect(keys.length).toBeLessThanOrEqual(40);
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('p.keys().size() <= 40');
  });
});
