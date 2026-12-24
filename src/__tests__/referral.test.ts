import { describe, expect, it } from 'vitest';
import {
  EMPTY_REFERRAL_STATE,
  SHARE_DAILY_COINS,
  WELCOME_COINS,
  WELCOME_CRYSTALS,
  claimWelcome,
  inviteLinkFor,
  parseRefCode,
  referralCodeFor,
  registerInvite,
  registerShare,
} from '../services/referral';

describe('convites e compartilhamento', () => {
  it('gera código estável sem expor o id do jogador', () => {
    const code = referralCodeFor('uid-secreto-123');
    expect(code).toMatch(/^DRK-[A-Z0-9]{6}$/);
    expect(code).toBe(referralCodeFor('uid-secreto-123'));
    expect(code).not.toContain('uid-secreto-123');
    expect(inviteLinkFor('uid-secreto-123')).toBe(
      `https://darkoria-rpg.vercel.app/?ref=${code}`,
    );
  });

  it('detecta ?ref= válido e ignora lixo', () => {
    expect(parseRefCode('?ref=DRK-ABC234')).toBe('DRK-ABC234');
    expect(parseRefCode('?ref=drk-abc234')).toBe('DRK-ABC234');
    expect(parseRefCode('?ref=qualquer-coisa')).toBeNull();
    expect(parseRefCode('')).toBeNull();
  });

  it('ignora o próprio código e mantém o primeiro convite', () => {
    const own = referralCodeFor('jogador-1');
    expect(registerInvite(EMPTY_REFERRAL_STATE, own, 'jogador-1').invitedByCode).toBeNull();
    const invited = registerInvite(EMPTY_REFERRAL_STATE, 'DRK-ABC234', 'jogador-1');
    expect(invited.invitedByCode).toBe('DRK-ABC234');
    expect(registerInvite(invited, 'DRK-XYZ789', 'jogador-1').invitedByCode).toBe('DRK-ABC234');
  });

  it('paga boas-vindas uma única vez ao convidado', () => {
    const invited = registerInvite(EMPTY_REFERRAL_STATE, 'DRK-ABC234', 'jogador-1');
    const first = claimWelcome(invited);
    expect(first.coins).toBe(WELCOME_COINS);
    expect(first.crystals).toBe(WELCOME_CRYSTALS);
    const second = claimWelcome(first.state);
    expect(second.coins).toBe(0);
    expect(second.crystals).toBe(0);
    expect(claimWelcome(EMPTY_REFERRAL_STATE).coins).toBe(0);
  });

  it('recompensa de compartilhar é no máximo 1x por dia', () => {
    const day1 = new Date(2026, 11, 24, 18, 0);
    const first = registerShare(EMPTY_REFERRAL_STATE, day1);
    expect(first.coins).toBe(SHARE_DAILY_COINS);
    const againSameDay = registerShare(first.state, new Date(2026, 11, 24, 23, 59));
    expect(againSameDay.coins).toBe(0);
    expect(againSameDay.state.totalShares).toBe(2);
    const nextDay = registerShare(againSameDay.state, new Date(2026, 11, 25, 0, 1));
    expect(nextDay.coins).toBe(SHARE_DAILY_COINS);
  });
});
