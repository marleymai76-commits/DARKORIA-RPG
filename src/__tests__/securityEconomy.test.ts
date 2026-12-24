import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isAdminEmail, parseAdminEmails } from '../server/adminAuth';
import {
  evaluateReferralClaim,
  registerReferralRoutes,
  type ReferralState,
} from '../server/referralRoutes';
import { filterChatText, isChatSpam } from '../services/chatFilter';
import { referralCodeFor } from '../services/referral';

describe('admin só por DARKORIA_ADMIN_EMAILS', () => {
  it('sem variável ninguém é admin (fail closed)', () => {
    expect(isAdminEmail('admin@darkoria.example', {})).toBe(false);
    expect(isAdminEmail('admin@darkoria.example', { DARKORIA_ADMIN_EMAILS: '' })).toBe(false);
    expect(isAdminEmail(null, { DARKORIA_ADMIN_EMAILS: 'a@b.example' })).toBe(false);
  });

  it('aceita lista com espaços/maiúsculas e ignora lixo', () => {
    const env = { DARKORIA_ADMIN_EMAILS: ' Admin@Darkoria.example , lixo, outra@darkoria.example ' };
    expect(parseAdminEmails(env.DARKORIA_ADMIN_EMAILS)).toEqual([
      'admin@darkoria.example',
      'outra@darkoria.example',
    ]);
    expect(isAdminEmail('admin@darkoria.example', env)).toBe(true);
    expect(isAdminEmail('jogador@darkoria.example', env)).toBe(false);
  });

  it('nenhum módulo mantém e-mail de admin hardcoded', () => {
    const files = [
      'src/server/adminRoutes.ts',
      'src/server/playBillingRoutes.ts',
      'src/server/premiumEconomyRoutes.ts',
      'src/server/seasonalEventsRoutes.ts',
      'src/services/firebase.ts',
      'firestore.rules',
    ];
    for (const file of files) {
      const src = fs.readFileSync(path.resolve(file), 'utf8');
      expect(src, file).not.toMatch(/PRIMARY_(BILLING_|PREMIUM_)?ADMIN_EMAIL\s*=/);
      expect(src, file).not.toMatch(/export const ADMIN_EMAIL\s*=/);
      expect(src, file).not.toContain('@gmail.com');
    }
  });
});

describe('filtro de chat pt-BR', () => {
  it('mascara palavrão com variação e preserva palavra inocente', () => {
    expect(filterChatText('que merda foi essa').text).toBe('que *** foi essa');
    expect(filterChatText('Puuuta que pariu').hadProfanity).toBe(true);
    expect(filterChatText('filho da puta').text).toBe('*** *** ***');
    expect(filterChatText('meu computador venceu a disputa').text).toBe(
      'meu computador venceu a disputa'
    );
    expect(filterChatText('boa partida, caçador!').filtered).toBe(false);
  });

  it('remove links e reduz spam visual', () => {
    const withLink = filterChatText('entra em https://premio-falso.example/ganhar agora');
    expect(withLink.hadLink).toBe(true);
    expect(withLink.text).toContain('[link removido]');
    expect(withLink.text).not.toContain('premio-falso');
    expect(filterChatText('visita www.exemplo.com').hadLink).toBe(true);
    expect(filterChatText('aaaaaaaaaa bora').text).toBe('aaa bora');
    expect(filterChatText('BORA JOGAR AGORA PESSOAL').text).toBe('bora jogar agora pessoal');
  });

  it('detecta repetição da mesma mensagem na janela', () => {
    const prev = { text: 'bora raid!', atMs: 1_000 };
    expect(isChatSpam(prev, 'BORA RAID!', 5_000)).toBe(true);
    expect(isChatSpam(prev, 'outra coisa', 5_000)).toBe(false);
    expect(isChatSpam(prev, 'bora raid!', 60_000)).toBe(false);
    expect(isChatSpam(null, 'bora raid!', 5_000)).toBe(false);
  });
});

function referralStateWithInviter(): { state: ReferralState; code: string } {
  const code = referralCodeFor('uid_convidante');
  return {
    code,
    state: {
      codes: {
        [code]: { uid: 'uid_convidante', playerId: 'player_convidante', registeredAt: 1 },
      },
      claims: {},
    },
  };
}

describe('referral validado no servidor (decisão pura)', () => {
  const nowMs = Date.UTC(2026, 11, 24, 18, 0, 0);

  it('aceita convidado novo e rejeita auto-convite, repetido e código desconhecido', () => {
    const { state, code } = referralStateWithInviter();
    const ok = evaluateReferralClaim(state, {
      code,
      inviteeUid: 'uid_novo',
      inviteePlayerId: 'player_novo',
      authTimeSec: nowMs / 1000 - 3600,
      nowMs,
    });
    expect(ok.ok).toBe(true);

    const self = evaluateReferralClaim(state, {
      code,
      inviteeUid: 'uid_convidante',
      nowMs,
    });
    expect(self).toMatchObject({ ok: false, error: 'self_invite' });

    state.claims['uid_novo'] = {
      code,
      inviterUid: 'uid_convidante',
      inviterPlayerId: 'player_convidante',
      claimedAt: nowMs,
      coins: 1000,
      crystals: 20,
    };
    const again = evaluateReferralClaim(state, { code, inviteeUid: 'uid_novo', nowMs });
    expect(again).toMatchObject({ ok: false, error: 'already_claimed' });

    const unknown = evaluateReferralClaim(state, {
      code: 'DRK-ZZZ999',
      inviteeUid: 'uid_outro',
      nowMs,
    });
    expect(unknown).toMatchObject({ ok: false, error: 'code_not_registered' });
  });

  it('rejeita conta antiga e respeita o teto diário do convidador', () => {
    const { state, code } = referralStateWithInviter();
    const old = evaluateReferralClaim(state, {
      code,
      inviteeUid: 'uid_velho',
      authTimeSec: nowMs / 1000 - 40 * 24 * 3600,
      nowMs,
    });
    expect(old).toMatchObject({ ok: false, error: 'account_not_new' });

    for (let i = 0; i < 5; i += 1) {
      state.claims[`uid_convidado_${i}`] = {
        code,
        inviterUid: 'uid_convidante',
        inviterPlayerId: 'player_convidante',
        claimedAt: nowMs - i * 1000,
        coins: 1000,
        crystals: 20,
      };
    }
    const capped = evaluateReferralClaim(state, {
      code,
      inviteeUid: 'uid_sexto',
      authTimeSec: nowMs / 1000,
      nowMs,
    });
    expect(capped).toMatchObject({ ok: false, error: 'daily_cap_reached' });
  });
});

describe('referral validado no servidor (rotas HTTP)', () => {
  const servers: http.Server[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map((srv) => new Promise<void>((r) => srv.close(() => r())))
    );
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('registra código do dono, credita convidador uma vez e barra replay/auto-convite', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkoria-referral-'));
    tempDirs.push(tmpDir);
    const credited: Array<{ playerId: string; coins: number; crystals: number }> = [];
    const nowMs = Date.now();

    const app = express();
    app.use(express.json());
    registerReferralRoutes(app, {
      stateFilePath: path.join(tmpDir, 'referral-state.json'),
      verifyFirebaseIdToken: async (token) => {
        if (token === 'tok-convidante') {
          return { uid: 'uid_convidante', emailVerified: true, authTimeSec: nowMs / 1000 };
        }
        if (token === 'tok-novo') {
          return { uid: 'uid_novo', emailVerified: true, authTimeSec: nowMs / 1000 };
        }
        if (token === 'tok-sem-verificar') {
          return { uid: 'uid_sem_verificar', emailVerified: false, authTimeSec: nowMs / 1000 };
        }
        return null;
      },
      creditInviter: (params) => {
        credited.push(params);
        return { coins: params.coins, crystals: params.crystals };
      },
    });
    const server = http.createServer(app);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('bind falhou');
    const base = `http://127.0.0.1:${addr.port}`;
    const post = (pathName: string, token: string, body: unknown) =>
      fetch(`${base}${pathName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });

    // Sem e-mail verificado não registra nem resgata.
    expect((await post('/api/referral/register', 'tok-sem-verificar', { playerId: 'player_x' })).status).toBe(403);

    const reg = await post('/api/referral/register', 'tok-convidante', {
      playerId: 'player_convidante',
    });
    expect(reg.status).toBe(200);
    const regJson = (await reg.json()) as { code: string };
    expect(regJson.code).toBe(referralCodeFor('uid_convidante'));

    // Auto-convite barrado.
    const self = await post('/api/referral/claim', 'tok-convidante', {
      code: regJson.code,
      playerId: 'player_convidante',
    });
    expect(self.status).toBe(403);
    expect(credited).toHaveLength(0);

    // Convidado novo premia quem convidou.
    const claim = await post('/api/referral/claim', 'tok-novo', {
      code: regJson.code,
      playerId: 'player_novo',
    });
    expect(claim.status).toBe(200);
    expect(credited).toEqual([
      { playerId: 'player_convidante', coins: 1000, crystals: 20 },
    ]);

    // Replay do mesmo uid não paga de novo.
    const replay = await post('/api/referral/claim', 'tok-novo', {
      code: regJson.code,
      playerId: 'player_novo',
    });
    expect(replay.status).toBe(409);
    expect(credited).toHaveLength(1);
  });
});

describe('firestore.rules — interior do perfil e ranking', () => {
  it('valida moedas/cristais/inventário e saltos, sem e-mail hardcoded', () => {
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('function isValidProfileData(p)');
    expect(rules).toContain("optBoundedNumber(p, 'coins', 100000000)");
    expect(rules).toContain("optBoundedNumber(p, 'crystals', 1000000)");
    expect(rules).toContain("optBoundedList(p, 'inventory', 240)");
    expect(rules).toContain('profileCurrencyJumpOk(incoming().profileData, existing().profileData)');
    expect(rules).toContain('incoming().bossesDefeated >= existing().bossesDefeated');
    expect(rules).toContain('incoming().totalKills <= existing().totalKills + 100000');
    expect(rules).not.toContain('@gmail.com');
  });
});
