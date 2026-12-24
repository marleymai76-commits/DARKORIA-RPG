// Cliente do bônus de convite validado no servidor (quem convida).
//
// Degrada sem servidor: qualquer falha de rede/timeout/servidor dormindo
// retorna false e o jogo segue — o bônus de boas-vindas do convidado
// continua local (services/referral.ts) e nada trava a abertura do jogo.

import type { User } from 'firebase/auth';
import { apiUrl, isBackendConfigured } from '../config/apiConfig';

const TIMEOUT_MS = 6000;

async function postReferral(
  user: User,
  path: string,
  body: Record<string, unknown>
): Promise<boolean> {
  if (!user.emailVerified) return false;
  // Sem backend configurado (front estático), nem tenta: evita erro no
  // console e mantém o comportamento honesto de "bônus em breve".
  if (
    !isBackendConfigured() &&
    typeof window !== 'undefined' &&
    !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
  ) {
    return false;
  }
  try {
    const idToken = await user.getIdToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(apiUrl(path), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      return res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

/**
 * Registra o código do próprio jogador no servidor para que amigos que
 * entrarem pelo link gerem o bônus. playerId é a carteira que recebe.
 */
export async function registerReferralCodeOnServer(
  user: User,
  playerId: string
): Promise<boolean> {
  return postReferral(user, '/api/referral/register', { playerId });
}

/**
 * Avisa o servidor que esta conta nova entrou pelo código de alguém.
 * O servidor valida uid novo/único, anti-auto-convite e teto diário e
 * credita quem convidou. Retorna true só se o servidor aceitou.
 */
export async function claimReferralOnServer(
  user: User,
  code: string,
  playerId: string
): Promise<boolean> {
  return postReferral(user, '/api/referral/claim', { code, playerId });
}
