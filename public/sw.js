/* DARKORIA service worker — instalável sem prender versão velha.
 *
 * Estratégia:
 * - Navegação (HTML) e JS/CSS: network-first. Online, sempre a versão
 *   nova; o cache só entra se a rede falhar. Isso evita o problema de
 *   cache velho que já escondeu atualizações do jogador.
 * - Imagens, modelos .glb e fontes: stale-while-revalidate (rápido e
 *   atualiza em segundo plano).
 * - NUNCA intercepta: /__/auth/* (login Google/Firebase), /api/*,
 *   requisições não-GET nem outros domínios (exceto fontes do Google).
 */
// v2 (2026-12-25): lobby roxo vazio pela 3ª vez — resposta quebrada
// presa no cache fazia a arte nunca pintar. Trocar o nome apaga o
// cache antigo na ativação, e imagem só entra/sai do cache se o
// Content-Type for de imagem mesmo.
// v3 (2026-12-29, auditoria beta): teto de entradas — chunks antigos de
// cada deploy acumulavam para sempre e estouravam a quota do aparelho.
const CACHE = 'darkoria-v3';
const MAX_CACHE_ENTRIES = 180;

async function trimCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_CACHE_ENTRIES) return;
    const shell = new Set(APP_SHELL.map((p) => new URL(p, self.location.origin).href));
    let excess = keys.length - MAX_CACHE_ENTRIES;
    for (const req of keys) {
      if (excess <= 0) break;
      if (shell.has(req.url)) continue;
      await cache.delete(req);
      excess -= 1;
    }
  } catch (_) {}
}
const APP_SHELL = ['/', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      );
      await trimCache(await caches.open(CACHE));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isNeverCache(url) {
  return (
    url.pathname.startsWith('/__/auth/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/sw.js'
  );
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone()).then(() => trimCache(cache)).catch(() => {});
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const shell = await cache.match('/', { ignoreSearch: true });
      if (shell) return shell;
    }
    throw err;
  }
}

function isImageRequest(url) {
  return /\.(?:png|jpe?g|webp|gif|svg|ico)$/i.test(url.pathname);
}

function looksLikeImage(response) {
  if (!response) return false;
  if (response.type === 'opaque') return true;
  const type = response.headers.get('content-type') || '';
  return type.startsWith('image/');
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const url = new URL(request.url);
  const image = isImageRequest(url);
  let cached = await cache.match(request);
  // Cache envenenado (ex.: HTML/erro guardado como se fosse a arte):
  // descarta e busca na rede, em vez de servir quebrado para sempre.
  if (cached && image && !looksLikeImage(cached)) {
    await cache.delete(request).catch(() => {});
    cached = undefined;
  }
  const network = fetch(request)
    .then((response) => {
      if (
        response &&
        (response.ok || response.type === 'opaque') &&
        (!image || looksLikeImage(response))
      ) {
        cache.put(request, response.clone()).then(() => trimCache(cache)).catch(() => {});
      }
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const isGoogleFont =
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com';

  if (!sameOrigin && !isGoogleFont) return;
  if (sameOrigin && isNeverCache(url)) return;

  if (isGoogleFont) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // JS/CSS (com hash no nome): rede primeiro, como o comentário promete;
  // só imagem/modelo/fonte usa stale-while-revalidate.
  if (/\.(?:js|css)$/i.test(url.pathname)) {
    event.respondWith(networkFirst(request));
    return;
  }

  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/models/') ||
    /\.(?:png|jpe?g|webp|gif|svg|ico|glb|woff2?)$/i.test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // HTML, JS, CSS e o resto do app shell: rede primeiro, sempre.
  event.respondWith(networkFirst(request));
});
