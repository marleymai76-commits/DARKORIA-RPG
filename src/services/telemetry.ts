/**
 * Telemetria leve e privada do DARKORIA (analytics + crash reporting mínimos).
 *
 * Princípios (LGPD / privacidade por padrão):
 * - Destino: VITE_TELEMETRY_ENDPOINT se definido; senão o próprio
 *   servidor do jogo (/api/telemetry), que só guarda contagem agregada
 *   por dia/evento. Sem backend configurado, fica desligada.
 * - Sem dados pessoais: nenhum nome, e-mail, uid, playerId, IP (pelo cliente),
 *   cookie ou identificador persistente. Sem ID de sessão gravado.
 * - Eventos de uma lista fechada e propriedades de uma lista fechada,
 *   truncadas e filtradas (valores com cara de e-mail/token são descartados).
 * - Opt-out do jogador em Configurações (localStorage) e respeito ao
 *   Do Not Track do navegador.
 * - Fire-and-forget: nunca quebra o jogo, nunca bloqueia a UI, teto de
 *   eventos por sessão para não virar spam em loop de erro.
 */

export type TelemetryEventName =
  | 'app_open'
  | 'login'
  | 'first_battle'
  | 'error'
  | 'unhandled_rejection';

const ALLOWED_EVENTS: ReadonlySet<string> = new Set([
  'app_open',
  'login',
  'first_battle',
  'error',
  'unhandled_rejection',
]);

/** Únicas chaves de propriedade aceitas. Qualquer outra é descartada. */
const ALLOWED_PROP_KEYS: ReadonlySet<string> = new Set([
  'screen',
  'source',
  'error_name',
  'error_message',
  'app_version',
  'platform',
]);

export const TELEMETRY_OPT_OUT_KEY = 'darkoria_telemetry_opt_out';
const MAX_EVENTS_PER_SESSION = 20;
const MAX_PROP_LENGTH = 160;

export interface TelemetryStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface TelemetryDeps {
  endpoint?: string;
  storage?: TelemetryStorageLike | null;
  doNotTrack?: string | null;
  send?: (endpoint: string, payload: string) => void;
}

function readConfiguredEndpoint(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const explicit = String(env?.VITE_TELEMETRY_ENDPOINT ?? '').trim();
    if (explicit) return explicit;
    // Funil no próprio servidor: só contagem agregada, sem identidade.
    const apiBase = String(env?.VITE_API_BASE_URL ?? env?.VITE_API_URL ?? '')
      .trim()
      .replace(/\/+$/, '');
    return apiBase ? `${apiBase}/api/telemetry` : '';
  } catch {
    return '';
  }
}

function defaultStorage(): TelemetryStorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function defaultDoNotTrack(): string | null {
  try {
    if (typeof navigator === 'undefined') return null;
    return navigator.doNotTrack ?? null;
  } catch {
    return null;
  }
}

/** Endpoint válido: https sempre; http apenas para localhost (dev). */
export function isValidTelemetryEndpoint(raw: string): boolean {
  if (!raw) return false;
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:') return true;
    if (url.protocol === 'http:') {
      return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    }
    return false;
  } catch {
    return false;
  }
}

export function isTelemetryOptedOut(storage?: TelemetryStorageLike | null): boolean {
  const store = storage === undefined ? defaultStorage() : storage;
  try {
    return store?.getItem(TELEMETRY_OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTelemetryOptOut(
  optedOut: boolean,
  storage?: TelemetryStorageLike | null
): void {
  const store = storage === undefined ? defaultStorage() : storage;
  try {
    if (optedOut) {
      store?.setItem(TELEMETRY_OPT_OUT_KEY, '1');
    } else {
      store?.removeItem(TELEMETRY_OPT_OUT_KEY);
    }
  } catch {
    // Armazenamento indisponível (modo privado etc.): nunca quebrar a UI.
  }
}

/** Remove e-mails, URLs com query e sequências longas com cara de token/id. */
export function scrubTelemetryText(raw: string): string {
  return raw
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/https?:\/\/[^\s'")]+/g, '[url]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[id]')
    .slice(0, MAX_PROP_LENGTH);
}

export function sanitizeTelemetryProps(
  props: Record<string, unknown> | undefined
): Record<string, string> {
  const clean: Record<string, string> = {};
  if (!props) return clean;
  for (const [key, value] of Object.entries(props)) {
    if (!ALLOWED_PROP_KEYS.has(key)) continue;
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      continue;
    }
    const text = scrubTelemetryText(String(value).trim());
    if (!text) continue;
    // Valor que era só um e-mail/token vira marcador; não vale enviar.
    if (text === '[email]' || text === '[id]' || text === '[url]') continue;
    clean[key] = text;
  }
  return clean;
}

function defaultSend(endpoint: string, payload: string): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon(endpoint, blob)) return;
    }
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => undefined);
  } catch {
    // Telemetria nunca pode quebrar o jogo.
  }
}

let eventsSentThisSession = 0;
let crashListenersInstalled = false;

/** Apenas para testes: zera o contador da sessão. */
export function resetTelemetrySessionForTests(): void {
  eventsSentThisSession = 0;
}

export function isTelemetryEnabled(deps: TelemetryDeps = {}): boolean {
  const endpoint = deps.endpoint ?? readConfiguredEndpoint();
  if (!isValidTelemetryEndpoint(endpoint)) return false;
  const dnt = deps.doNotTrack === undefined ? defaultDoNotTrack() : deps.doNotTrack;
  if (dnt === '1') return false;
  if (isTelemetryOptedOut(deps.storage)) return false;
  return true;
}

/**
 * Envia um evento mínimo. Retorna true só se algo foi de fato despachado.
 * Sem endpoint configurado, com opt-out ou DNT: retorna false e não envia nada.
 */
export function trackTelemetryEvent(
  event: TelemetryEventName,
  props?: Record<string, unknown>,
  deps: TelemetryDeps = {}
): boolean {
  try {
    if (!ALLOWED_EVENTS.has(event)) return false;
    if (eventsSentThisSession >= MAX_EVENTS_PER_SESSION) return false;
    if (!isTelemetryEnabled(deps)) return false;
    const endpoint = deps.endpoint ?? readConfiguredEndpoint();
    const payload = JSON.stringify({
      event,
      ts: new Date().toISOString(),
      props: sanitizeTelemetryProps(props),
    });
    (deps.send ?? defaultSend)(endpoint, payload);
    eventsSentThisSession += 1;
    return true;
  } catch {
    return false;
  }
}

export function trackTelemetryError(
  error: unknown,
  source: string,
  deps: TelemetryDeps = {}
): boolean {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const message = error instanceof Error ? error.message : String(error ?? '');
  return trackTelemetryEvent(
    'error',
    { source, error_name: name, error_message: message },
    deps
  );
}

/**
 * Liga a telemetria (se configurada): registra app_open e captura erros
 * globais / promises rejeitadas. Sem configuração, não faz nada.
 */
export function initTelemetry(deps: TelemetryDeps = {}): boolean {
  try {
    if (!isTelemetryEnabled(deps)) return false;
    trackTelemetryEvent('app_open', { source: 'web' }, deps);
    if (typeof window !== 'undefined' && !crashListenersInstalled) {
      crashListenersInstalled = true;
      window.addEventListener('error', (ev) => {
        trackTelemetryError(ev.error ?? ev.message, 'window_error');
      });
      window.addEventListener('unhandledrejection', (ev) => {
        const reason: unknown = ev.reason;
        const name = reason instanceof Error ? reason.name : 'UnhandledRejection';
        const message = reason instanceof Error ? reason.message : String(reason ?? '');
        trackTelemetryEvent('unhandled_rejection', {
          source: 'promise',
          error_name: name,
          error_message: message,
        });
      });
    }
    return true;
  } catch {
    return false;
  }
}

/** Evento de funil uma vez por sessão do navegador (login, 1ª batalha). */
export function trackFunnelOnce(event: 'login' | 'first_battle'): boolean {
  try {
    const key = `darkoria_funnel_${event}`;
    if (typeof window !== 'undefined' && window.sessionStorage.getItem(key) === '1') {
      return false;
    }
    const sent = trackTelemetryEvent(event, { source: 'web' });
    if (sent && typeof window !== 'undefined') {
      window.sessionStorage.setItem(key, '1');
    }
    return sent;
  } catch {
    return false;
  }
}
