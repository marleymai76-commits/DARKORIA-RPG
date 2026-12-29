import { apiUrl } from '../config/apiConfig';
import { loadFirebase } from './firebaseLazy';

export interface ServerAuthSession {
  playerId: string;
  authMode: 'firebase' | 'guest';
  sessionToken: string;
  wsToken: string;
  exp: number;
  authUid: string | null;
}

export const GUEST_CREDENTIAL_MISMATCH_EVENT = 'darkoria:guest-credential-mismatch';

export const GUEST_CREDENTIAL_MISMATCH_MESSAGE =
  'A credencial de convidado deste aparelho não confere com a registrada para esta conta. ' +
  'Seu progresso não foi apagado. Para recuperar o acesso: vincule sua conta Google neste aparelho ' +
  '(se este aparelho ainda tiver a credencial original) ou peça ao administrador para resetar a ' +
  'credencial de convidado informando o seu ID de jogador. Depois do reset, entre de novo como ' +
  'convidado neste aparelho para registrar uma credencial nova.';

export interface GuestCredentialMismatch {
  playerId: string;
  message: string;
  recovery: string[];
  at: number;
}

const guestCredentialMismatches = new Map<string, GuestCredentialMismatch>();

/** Último mismatch de credencial de convidado (null se a sessão abriu). */
export function getGuestCredentialMismatch(
  playerId: string
): GuestCredentialMismatch | null {
  return guestCredentialMismatches.get(playerId.trim()) ?? null;
}

/**
 * Interpreta a recusa do servidor sem silêncio (C2): mismatch de
 * credencial vira estado + evento para a tela mostrar a recuperação,
 * em vez de a sessão só voltar null e o jogador ficar travado.
 */
export function parseGuestCredentialMismatch(
  status: number,
  body: unknown,
  playerId: string,
  now: number = Date.now()
): GuestCredentialMismatch | null {
  if (status !== 403 || !body || typeof body !== 'object') return null;
  const data = body as { error?: unknown; message?: unknown; recovery?: unknown };
  if (data.error !== 'guest_credential_mismatch') return null;
  return {
    playerId,
    message:
      typeof data.message === 'string' && data.message.trim()
        ? data.message
        : GUEST_CREDENTIAL_MISMATCH_MESSAGE,
    recovery: Array.isArray(data.recovery)
      ? data.recovery.filter((r): r is string => typeof r === 'string')
      : ['google_link', 'admin_reset'],
    at: now,
  };
}

const guestCredentialMismatchNotified = new Set<string>();

function recordGuestCredentialMismatch(mismatch: GuestCredentialMismatch): void {
  guestCredentialMismatches.set(mismatch.playerId, mismatch);
  // Avisa uma vez por jogador até a sessão abrir: as APIs tentam de novo
  // a cada chamada e a tela de recuperação não pode reabrir em loop.
  if (guestCredentialMismatchNotified.has(mismatch.playerId)) return;
  guestCredentialMismatchNotified.add(mismatch.playerId);
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent(GUEST_CREDENTIAL_MISMATCH_EVENT, { detail: mismatch })
      );
    }
  } catch {
    // Sem janela (teste/SSR): o estado acima continua consultável.
  }
}

const sessionCache = new Map<string, ServerAuthSession>();
const inFlightRequests = new Map<string, Promise<ServerAuthSession | null>>();

const EXPIRY_SAFETY_WINDOW_MS = 60_000;

/**
 * Credencial secreta do convidado (C2): gerada uma vez neste aparelho,
 * guardada no navegador e apresentada ao servidor para emitir a sessão.
 * Sem ela, saber o playerId não permite entrar na conta de outro.
 * Nunca é enviada quando há login Google (a conta é do Firebase).
 */
const GUEST_SECRET_STORAGE_PREFIX = 'darkoria_guest_secret_';

export function getOrCreateGuestSecret(playerId: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const key = `${GUEST_SECRET_STORAGE_PREFIX}${playerId}`;
    const existing = window.localStorage.getItem(key);
    if (existing && /^[A-Za-z0-9_-]{32,128}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const secret = window
      .btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    window.localStorage.setItem(key, secret);
    return secret;
  } catch {
    return null;
  }
}

function isSessionFresh(session: ServerAuthSession, currentUid: string | null): boolean {
  if (session.authUid !== currentUid) {
    return false;
  }
  return session.exp - Date.now() > EXPIRY_SAFETY_WINDOW_MS;
}

export function invalidateServerSession(playerId?: string): void {
  if (playerId) {
    sessionCache.delete(playerId);
    inFlightRequests.delete(playerId);
    return;
  }
  sessionCache.clear();
  inFlightRequests.clear();
}

const AUTH_READY_TIMEOUT_MS = 1500;

async function waitForAuthReady(): Promise<void> {
  const { auth } = await loadFirebase();
  const readyFn = (auth as { authStateReady?: () => Promise<void> }).authStateReady;
  if (typeof readyFn !== 'function') {
    return;
  }
  await Promise.race([
    readyFn.call(auth).catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, AUTH_READY_TIMEOUT_MS)),
  ]);
}

export function isRetryableSessionAuthError(status: number, errorCode?: unknown): boolean {
  if (status === 401) return true;
  if (status !== 403) return false;
  return (
    errorCode === 'firebase_auth_required' ||
    errorCode === 'forbidden_account_access' ||
    errorCode === 'account_ownership_mismatch'
  );
}

export async function ensureServerSession(
  playerId: string,
  forceRefresh = false
): Promise<ServerAuthSession | null> {
  const normalizedId = typeof playerId === 'string' ? playerId.trim() : '';
  if (!normalizedId) {
    return null;
  }

  await waitForAuthReady();

  const { auth } = await loadFirebase();
  const currentUser = auth.currentUser;
  const currentUid = currentUser?.uid ?? null;

  if (!forceRefresh) {
    const cached = sessionCache.get(normalizedId);
    if (cached && isSessionFresh(cached, currentUid)) {
      return cached;
    }
  } else {
    sessionCache.delete(normalizedId);
  }

  const existingInFlight = inFlightRequests.get(normalizedId);
  if (existingInFlight && !forceRefresh) {
    return existingInFlight;
  }

  const requestPromise = (async (): Promise<ServerAuthSession | null> => {
    try {
      let firebaseIdToken: string | undefined;
      if (currentUser) {
        try {
          firebaseIdToken = await currentUser.getIdToken(forceRefresh);
        } catch {
          firebaseIdToken = undefined;
        }
      }

      const res = await fetch(apiUrl('/api/auth/session'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: normalizedId,
          ...(firebaseIdToken ? { firebaseIdToken } : {}),
          // A credencial vai junto também no vínculo Google: vincular a
          // um convidado que já tem credencial exige provar que este
          // aparelho é o dono dela.
          guestSecret: getOrCreateGuestSecret(normalizedId) ?? undefined,
        }),
      });

      if (!res.ok) {
        sessionCache.delete(normalizedId);
        const errorBody = await res.json().catch(() => null);
        const mismatch = parseGuestCredentialMismatch(
          res.status,
          errorBody,
          normalizedId
        );
        if (mismatch) recordGuestCredentialMismatch(mismatch);
        return null;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        playerId?: string;
        authMode?: 'firebase' | 'guest';
        sessionToken?: string;
        wsToken?: string;
        exp?: number;
      };

      if (!data?.ok || typeof data.sessionToken !== 'string' || !data.sessionToken) {
        sessionCache.delete(normalizedId);
        return null;
      }

      const session: ServerAuthSession = {
        playerId: data.playerId ?? normalizedId,
        authMode: data.authMode === 'firebase' ? 'firebase' : 'guest',
        sessionToken: data.sessionToken,
        wsToken:
          typeof data.wsToken === 'string' && data.wsToken
            ? data.wsToken
            : data.sessionToken,
        exp:
          typeof data.exp === 'number' && Number.isFinite(data.exp)
            ? data.exp
            : Date.now() + 1000 * 60 * 60 * 6,
        authUid: currentUid,
      };

      guestCredentialMismatches.delete(normalizedId);
      guestCredentialMismatchNotified.delete(normalizedId);
      sessionCache.set(normalizedId, session);
      return session;
    } catch {
      return null;
    } finally {
      inFlightRequests.delete(normalizedId);
    }
  })();

  inFlightRequests.set(normalizedId, requestPromise);
  return requestPromise;
}

export async function getFirebaseIdToken(): Promise<string | null> {
  try {
    await waitForAuthReady();
    const { auth } = await loadFirebase();
    if (!auth.currentUser) return null;
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

export async function getAuthHeaders(playerId: string): Promise<Record<string, string>> {
  const session = await ensureServerSession(playerId);
  if (!session?.sessionToken) {
    return {};
  }
  return {
    'x-darkoria-session': session.sessionToken,
    Authorization: `Bearer ${session.sessionToken}`,
  };
}
