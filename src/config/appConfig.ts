export const OFFICIAL_APP_URL = 'https://darkoria-rpg.netlify.app';
export const OFFICIAL_APP_HOST = 'darkoria-rpg.netlify.app';

/**
 * Retorna a URL oficial de produção para links de compartilhamento, convites,
 * SEO canônico e redirecionamentos de autenticação.
 * Em ambiente local (localhost) mantém a origem atual para facilitar testes.
 */
export function getCanonicalAppUrl(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return window.location.origin;
    }
    if (host === OFFICIAL_APP_HOST) {
      return OFFICIAL_APP_URL;
    }
  }
  return OFFICIAL_APP_URL;
}

/**
 * Detecta se o app está rodando instalado em modo standalone (PWA / tela inicial Android ou iOS).
 */
export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return matchStandalone || iosStandalone;
}

/**
 * Detecta navegador mobile (Android / iOS) onde pop-ups OAuth podem ser bloqueados.
 */
export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/**
 * Gera link oficial de convite/compartilhamento para DARKORIA.
 */
export function buildOfficialShareUrl(path = '/', params?: Record<string, string>): string {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${OFFICIAL_APP_URL}${safePath}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v) url.searchParams.set(k, v);
    }
  }
  return url.toString();
}
