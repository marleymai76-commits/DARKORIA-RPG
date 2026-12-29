import { describe, expect, it } from 'vitest';
import {
  decideGuestSession,
  hashGuestSecret,
  isValidGuestSecret,
  normalizeGuestCredentialRecord,
} from '../server/guestCredential';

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
