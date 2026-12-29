import { describe, expect, it } from 'vitest';
import {
  canBindFirebaseToGuest,
  decideGuestSession,
  hashGuestSecret,
  isValidGuestSecret,
  mergeGuestCredentials,
  normalizeGuestCredentialRecord,
} from '../server/guestCredential';
import { parseGuestCredentialMismatch } from '../services/clientAuth';

const SECRET_A = 'a'.repeat(43);
const SECRET_B = 'b'.repeat(43);

describe('credencial secreta do convidado (C2)', () => {
  it('convidado antigo sem credencial registra o segredo do aparelho (claim)', () => {
    const decision = decideGuestSession(undefined, SECRET_A, 1000);
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.claim?.secretHash).toBe(hashGuestSecret(SECRET_A));
      expect(decision.claim?.claimedAt).toBe(1000);
      // O segredo em si nunca é guardado.
      expect(decision.claim?.secretHash).not.toContain(SECRET_A);
    }
  });

  it('depois do claim, só o segredo certo emite sessão', () => {
    const existing = { secretHash: hashGuestSecret(SECRET_A), claimedAt: 1000 };
    expect(decideGuestSession(existing, SECRET_A, 2000)).toEqual({
      ok: true,
      claim: null,
    });
    const wrong = decideGuestSession(existing, SECRET_B, 2000);
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) {
      expect(wrong.status).toBe(403);
      expect(wrong.error).toBe('guest_credential_mismatch');
    }
  });

  it('saber só o playerId não emite sessão: sem segredo, recusa', () => {
    for (const missing of [undefined, null, '', 'curto', 42]) {
      const decision = decideGuestSession(undefined, missing, 1000);
      expect(decision.ok).toBe(false);
      if (!decision.ok) expect(decision.error).toBe('guest_secret_required');
    }
    const existing = { secretHash: hashGuestSecret(SECRET_A), claimedAt: 1000 };
    expect(decideGuestSession(existing, undefined, 2000).ok).toBe(false);
  });

  it('valida formato do segredo e do registro do snapshot', () => {
    expect(isValidGuestSecret(SECRET_A)).toBe(true);
    expect(isValidGuestSecret('com espaço e acento ção')).toBe(false);
    expect(
      normalizeGuestCredentialRecord({
        secretHash: hashGuestSecret(SECRET_A),
        claimedAt: 123,
      })
    ).toEqual({ secretHash: hashGuestSecret(SECRET_A), claimedAt: 123 });
    expect(normalizeGuestCredentialRecord({ secretHash: 'xyz' })).toBeNull();
    expect(normalizeGuestCredentialRecord(null)).toBeNull();
    expect(normalizeGuestCredentialRecord('texto')).toBeNull();
  });
});


describe('C2 — recuperação sem furar conta alheia', () => {
  it('reset do admin propaga: snapshot novo sem a credencial apaga a velha', () => {
    const existing = new Map([
      ['hunter_1', { secretHash: hashGuestSecret(SECRET_A), claimedAt: 1000 }],
    ]);
    // Postgres novo depois do reset: conjunto vazio manda.
    const merged = mergeGuestCredentials(existing, {}, true, () => true);
    expect(merged.has('hunter_1')).toBe(false);
    // Depois do reset, o dono registra credencial nova (claim livre).
    expect(decideGuestSession(merged.get('hunter_1'), SECRET_B, 3000).ok).toBe(true);
  });

  it('snapshot velho não troca nem apaga credencial conhecida', () => {
    const existing = new Map([
      ['hunter_1', { secretHash: hashGuestSecret(SECRET_A), claimedAt: 2000 }],
    ]);
    const merged = mergeGuestCredentials(
      existing,
      {
        hunter_1: { secretHash: hashGuestSecret(SECRET_B), claimedAt: 1000 },
        hunter_2: { secretHash: hashGuestSecret(SECRET_B), claimedAt: 1000 },
      },
      false,
      () => true
    );
    expect(merged.get('hunter_1')?.secretHash).toBe(hashGuestSecret(SECRET_A));
    expect(merged.get('hunter_2')?.secretHash).toBe(hashGuestSecret(SECRET_B));
  });

  it('vincular Google a convidado com credencial exige o segredo certo', () => {
    const existing = { secretHash: hashGuestSecret(SECRET_A), claimedAt: 1000 };
    expect(canBindFirebaseToGuest(existing, SECRET_A)).toBe(true);
    expect(canBindFirebaseToGuest(existing, SECRET_B)).toBe(false);
    expect(canBindFirebaseToGuest(existing, undefined)).toBe(false);
    // Sem credencial registrada (novo ou pós-reset), vínculo é livre.
    expect(canBindFirebaseToGuest(undefined, undefined)).toBe(true);
  });

  it('cliente transforma o 403 em recuperação visível, não em silêncio', () => {
    const mismatch = parseGuestCredentialMismatch(
      403,
      {
        ok: false,
        error: 'guest_credential_mismatch',
        message: 'mensagem do servidor',
        recovery: ['google_link', 'admin_reset'],
      },
      'hunter_1',
      123
    );
    expect(mismatch?.playerId).toBe('hunter_1');
    expect(mismatch?.message).toBe('mensagem do servidor');
    expect(mismatch?.recovery).toContain('admin_reset');
    expect(
      parseGuestCredentialMismatch(403, { error: 'outro_erro' }, 'hunter_1')
    ).toBeNull();
    expect(parseGuestCredentialMismatch(500, null, 'hunter_1')).toBeNull();
  });
});
