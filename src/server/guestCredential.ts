import crypto from 'node:crypto';

/**
 * Credencial secreta do convidado (C2 da auditoria da beta).
 *
 * Antes, saber o playerId de um convidado bastava para pedir uma sessão
 * nova em nome dele (o playerId aparece no multiplayer). Agora o aparelho
 * gera um segredo aleatório, guarda no navegador e o servidor guarda só
 * o hash: sessão de convidado só sai para quem apresenta o segredo.
 *
 * Migração: convidado antigo ainda não tem credencial registrada; na
 * primeira entrada com o cliente novo, o segredo gerado no aparelho dele
 * é registrado (claim) e passa a ser exigido. Nenhuma conquista é
 * apagada nem reiniciada nesse processo.
 */

export interface GuestCredentialRecord {
  /** sha256 hex do segredo; o segredo em si nunca é guardado. */
  secretHash: string;
  claimedAt: number;
}

const GUEST_SECRET_REGEX = /^[A-Za-z0-9_-]{32,128}$/;

export function isValidGuestSecret(value: unknown): value is string {
  return typeof value === 'string' && GUEST_SECRET_REGEX.test(value);
}

export function hashGuestSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret, 'utf8').digest('hex');
}

export type GuestSessionDecision =
  | { ok: true; claim: GuestCredentialRecord | null }
  | { ok: false; status: 400 | 403; error: string };

/**
 * Decide se uma sessão de convidado pode ser emitida.
 * - Sem credencial registrada + segredo válido: registra (claim) e emite.
 * - Com credencial registrada: só emite com o segredo certo.
 * - Sem segredo: nunca emite (cliente antigo precisa atualizar).
 */
export function decideGuestSession(
  existing: GuestCredentialRecord | undefined,
  providedSecret: unknown,
  now: number
): GuestSessionDecision {
  if (!isValidGuestSecret(providedSecret)) {
    return { ok: false, status: 400, error: 'guest_secret_required' };
  }
  const providedHash = hashGuestSecret(providedSecret);
  if (!existing) {
    return { ok: true, claim: { secretHash: providedHash, claimedAt: now } };
  }
  const a = Buffer.from(providedHash, 'utf8');
  const b = Buffer.from(existing.secretHash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 403, error: 'guest_credential_mismatch' };
  }
  return { ok: true, claim: null };
}

/** Valida um registro vindo do snapshot persistido (Postgres/JSON). */
export function normalizeGuestCredentialRecord(
  raw: unknown
): GuestCredentialRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as { secretHash?: unknown; claimedAt?: unknown };
  if (typeof rec.secretHash !== 'string' || !/^[a-f0-9]{64}$/.test(rec.secretHash)) {
    return null;
  }
  return {
    secretHash: rec.secretHash,
    claimedAt:
      typeof rec.claimedAt === 'number' && Number.isFinite(rec.claimedAt)
        ? rec.claimedAt
        : 0,
  };
}
