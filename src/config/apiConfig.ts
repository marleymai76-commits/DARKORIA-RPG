/**
 * Centralized API & WebSocket endpoint resolution for split hosting:
 * - Frontend static SPA (Vercel Hobby / Netlify)
 * - Standalone Node.js + Express + WebSocket backend
 *
 * When VITE_API_BASE_URL / VITE_WS_URL are not set (e.g. local dev or same-origin server),
 * requests seamlessly use relative /api/* paths and same-origin /ws/multiplayer.
 */

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function readEnv(key: string): string {
  const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const raw = viteEnv?.[key];
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getApiBaseUrl(): string {
  const configured = readEnv('VITE_API_BASE_URL');
  if (!configured) return '';
  return stripTrailingSlash(configured);
}

/**
 * Resolves an API path (e.g. "/api/economy/buy") against VITE_API_BASE_URL when configured.
 */
export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

/**
 * Resolves the multiplayer WebSocket URL:
 * 1. Explicit VITE_WS_URL
 * 2. Optional server-advertised endpoint (e.g. COLYSEUS_PUBLIC_URL)
 * 3. Derived from VITE_API_BASE_URL (https -> wss, http -> ws)
 * 4. Same-origin fallback (${protocol}//${host}/ws/multiplayer)
 */
export function getWebSocketUrl(endpointOverride?: string | null): string {
  const explicitWs = readEnv('VITE_WS_URL');
  if (explicitWs) {
    return explicitWs.endsWith('/ws/multiplayer') || /^wss?:\/\/.+\/.+/.test(explicitWs)
      ? explicitWs
      : `${stripTrailingSlash(explicitWs)}/ws/multiplayer`;
  }

  const override = typeof endpointOverride === 'string' ? endpointOverride.trim() : '';
  if (override && (override.startsWith('ws://') || override.startsWith('wss://'))) {
    return override;
  }

  const apiBase = getApiBaseUrl();
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    const wsBase = apiBase.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsBase}/ws/multiplayer`;
  }

  if (typeof window !== 'undefined') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host || window.location.hostname;
    return `${protocol}//${host}/ws/multiplayer`;
  }

  return 'ws://127.0.0.1:3000/ws/multiplayer';
}
