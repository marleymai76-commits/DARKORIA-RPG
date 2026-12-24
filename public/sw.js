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
const CACHE = 'darkoria-v1';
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
      cache.put(request, response.clone()).catch(() => {});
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

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone()).catch(() => {});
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
