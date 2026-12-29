// Bônus de quem convida, validado no servidor.
//
// Fluxo:
// 1. Jogador logado (e-mail verificado) registra o próprio código em
//    POST /api/referral/register. O código precisa ser exatamente
//    referralCodeFor(uid) — o mesmo que o painel "Convide e ganhe" mostra
//    para quem está logado — então ninguém registra código de outra pessoa.
//    Junto vai o playerId da carteira que deve receber o bônus.
// 2. Convidado novo, já com conta criada e e-mail verificado, chama
//    POST /api/referral/claim com o código de quem convidou. O servidor
//    exige: conta recente (auth_time dentro da janela), uid nunca premiou
//    ninguém antes (1 convite por uid, para sempre), convidador diferente
//    do convidado (anti-auto-convite, por uid e por playerId) e teto
//    diário de convites premiados por convidador.
// 3. O bônus é creditado na carteira do servidor do convidador; o
//    convidado continua recebendo as boas-vindas locais de sempre.
//
// Sem servidor (front estático / Render dormindo), o cliente ignora a
// falha e o jogo segue normalmente — só o bônus do convidador não paga.
// Estado persistido em JSON no diretório de dados (mesmo padrão do admin);
// no plano grátis do Render o disco é efêmero, então um redeploy pode
// zerar registros — limitação conhecida até ligar o Postgres.

import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import {
  INVITER_CRYSTALS,
  INVITER_DAILY_CAP,
  INVITER_COINS,
  referralCodeFor,
} from '../services/referral.ts';
import {
  isIncomingAuthoritative,
  resolveIncomingSavedAt,
  stateFileSavedAt,
  type SnapshotRestoreMeta,
} from './snapshotMerge.ts';

export { INVITER_COINS, INVITER_CRYSTALS, INVITER_DAILY_CAP };

/** Conta do convidado precisa ter sido criada/autenticada há no máximo isto. */
export const REFERRAL_NEW_ACCOUNT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const CODE_RE = /^DRK-[A-Z0-9]{6}$/;
const PLAYER_ID_RE = /^[a-zA-Z0-9_-]{4,48}$/;
const UID_RE = /^[a-zA-Z0-9_:\-]{4,128}$/;

export interface ReferralCodeRecord {
  uid: string;
  /** playerId da carteira do convidador no servidor. */
  playerId: string;
  registeredAt: number;
}

export interface ReferralClaimRecord {
  code: string;
  inviterUid: string;
  inviterPlayerId: string;
  claimedAt: number;
  coins: number;
  crystals: number;
}

export interface ReferralState {
  /** Idade do estado p/ mescla de snapshot (A1); legado usa mtime. */
  savedAt?: number;
  codes: Record<string, ReferralCodeRecord>;
  /** Chave: uid do convidado. Um convite premiado por uid, para sempre. */
  claims: Record<string, ReferralClaimRecord>;
}

export const EMPTY_REFERRAL_SERVER_STATE: ReferralState = {
  codes: {},
  claims: {},
};

export type ReferralClaimDecision =
  | { ok: true; inviter: ReferralCodeRecord; coins: number; crystals: number }
  | { ok: false; status: number; error: string; message: string };

function dayKey(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function countInviterClaimsToday(
  state: ReferralState,
  inviterUid: string,
  nowMs: number
): number {
  const today = dayKey(nowMs);
  let count = 0;
  for (const claim of Object.values(state.claims)) {
    if (claim.inviterUid === inviterUid && dayKey(claim.claimedAt) === today) {
      count += 1;
    }
  }
  return count;
}

/**
 * Decisão pura do resgate (testável sem HTTP). Não muta o estado:
 * quem chama registra o claim e credita somente se ok.
 */
export function evaluateReferralClaim(
  state: ReferralState,
  params: {
    code: string;
    inviteeUid: string;
    inviteePlayerId?: string;
    /** auth_time do token Firebase (segundos) ou null se desconhecido. */
    authTimeSec?: number | null;
    nowMs: number;
  }
): ReferralClaimDecision {
  const code = params.code.trim().toUpperCase();
  if (!CODE_RE.test(code)) {
    return {
      ok: false,
      status: 400,
      error: 'invalid_code',
      message: 'Código de convite inválido.',
    };
  }
  const inviter = state.codes[code];
  if (!inviter) {
    return {
      ok: false,
      status: 404,
      error: 'code_not_registered',
      message:
        'Código ainda não registrado no servidor. Quem convidou precisa entrar no jogo logado uma vez para ativar o bônus.',
    };
  }
  if (inviter.uid === params.inviteeUid) {
    return {
      ok: false,
      status: 403,
      error: 'self_invite',
      message: 'Você não pode usar o próprio código de convite.',
    };
  }
  if (
    params.inviteePlayerId &&
    params.inviteePlayerId === inviter.playerId
  ) {
    return {
      ok: false,
      status: 403,
      error: 'self_invite',
      message: 'Você não pode usar o próprio código de convite.',
    };
  }
  if (state.claims[params.inviteeUid]) {
    return {
      ok: false,
      status: 409,
      error: 'already_claimed',
      message: 'Esta conta já premiou um convite antes.',
    };
  }
  if (
    typeof params.authTimeSec === 'number' &&
    Number.isFinite(params.authTimeSec) &&
    params.nowMs - params.authTimeSec * 1000 > REFERRAL_NEW_ACCOUNT_WINDOW_MS
  ) {
    return {
      ok: false,
      status: 403,
      error: 'account_not_new',
      message:
        'O bônus de convite vale para contas novas (até 30 dias do primeiro acesso).',
    };
  }
  if (
    countInviterClaimsToday(state, inviter.uid, params.nowMs) >=
    INVITER_DAILY_CAP
  ) {
    return {
      ok: false,
      status: 429,
      error: 'daily_cap_reached',
      message:
        'Quem convidou já atingiu o limite de convites premiados de hoje. Tente amanhã.',
    };
  }
  return { ok: true, inviter, coins: INVITER_COINS, crystals: INVITER_CRYSTALS };
}

export interface ReferralRouteDeps {
  verifyFirebaseIdToken: (
    idToken: string
  ) => Promise<{
    uid: string;
    email?: string;
    emailVerified?: boolean;
    authTimeSec?: number;
  } | null>;
  /** Credita o bônus na carteira do convidador; null se playerId inválido. */
  creditInviter: (params: {
    playerId: string;
    coins: number;
    crystals: number;
  }) => { coins: number; crystals: number } | null;
  /** Arquivo JSON de estado (testes usam temporário). */
  stateFilePath?: string;
  now?: () => number;
}

function defaultStateFilePath(): string {
  const dataDir = process.env.DARKORIA_DATA_DIR?.trim()
    ? path.resolve(process.env.DARKORIA_DATA_DIR)
    : path.resolve(process.cwd(), '.data');
  return path.join(dataDir, 'referral-state.json');
}

export interface ReferralController {
  /** Estado para o snapshot autoritativo (Postgres). */
  getSnapshotState: () => ReferralState;
  /** Mescla o estado do snapshot sem apagar códigos/resgates locais. */
  restoreSnapshotState: (raw: unknown, meta?: SnapshotRestoreMeta) => void;
}

export function registerReferralRoutes(
  app: Express,
  deps: ReferralRouteDeps
): ReferralController {
  const stateFilePath = deps.stateFilePath ?? defaultStateFilePath();
  const now = deps.now ?? (() => Date.now());
  let state: ReferralState = { codes: {}, claims: {} };

  try {
    if (fs.existsSync(stateFilePath)) {
      const raw = JSON.parse(
        fs.readFileSync(stateFilePath, 'utf8')
      ) as Partial<ReferralState>;
      if (raw && typeof raw === 'object') {
        state = {
          savedAt: stateFileSavedAt(stateFilePath, raw.savedAt) || undefined,
          codes:
            raw.codes && typeof raw.codes === 'object' ? raw.codes : {},
          claims:
            raw.claims && typeof raw.claims === 'object' ? raw.claims : {},
        };
      }
    }
  } catch {
    state = { codes: {}, claims: {} };
  }

  function persist(preserveSavedAt = false): void {
    if (!preserveSavedAt) state.savedAt = now();
    try {
      fs.mkdirSync(path.dirname(stateFilePath), { recursive: true });
      const tmp = `${stateFilePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
      });
      fs.renameSync(tmp, stateFilePath);
    } catch (err) {
      console.error('[referral] Falha ao persistir estado:', err);
    }
  }

  async function requireVerifiedUser(
    req: Request,
    res: Response
  ): Promise<{ uid: string; authTimeSec?: number } | null> {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token) {
      res.status(401).json({
        ok: false,
        error: 'missing_token',
        message: 'Entre com sua conta para usar convites.',
      });
      return null;
    }
    const decoded = await deps.verifyFirebaseIdToken(token);
    if (!decoded || !UID_RE.test(decoded.uid) || !decoded.emailVerified) {
      res.status(403).json({
        ok: false,
        error: 'verified_account_required',
        message: 'Convites exigem conta com e-mail verificado.',
      });
      return null;
    }
    return { uid: decoded.uid, authTimeSec: decoded.authTimeSec };
  }

  app.post('/api/referral/register', async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;
    const playerId =
      typeof req.body?.playerId === 'string' ? req.body.playerId.trim() : '';
    if (!PLAYER_ID_RE.test(playerId)) {
      res.status(400).json({ ok: false, error: 'invalid_player_id' });
      return;
    }
    // O código é derivado do uid: só o dono da conta registra o seu.
    const code = referralCodeFor(user.uid);
    const existing = state.codes[code];
    if (existing && existing.uid !== user.uid) {
      res.status(409).json({ ok: false, error: 'code_taken' });
      return;
    }
    state.codes[code] = {
      uid: user.uid,
      playerId,
      registeredAt: existing?.registeredAt ?? now(),
    };
    persist();
    res.json({ ok: true, code, registered: true });
  });

  app.post('/api/referral/claim', async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;
    const code =
      typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const inviteePlayerId =
      typeof req.body?.playerId === 'string' &&
      PLAYER_ID_RE.test(req.body.playerId.trim())
        ? req.body.playerId.trim()
        : undefined;
    const nowMs = now();
    const decision = evaluateReferralClaim(state, {
      code,
      inviteeUid: user.uid,
      inviteePlayerId,
      authTimeSec: user.authTimeSec ?? null,
      nowMs,
    });
    if (!decision.ok) {
      res
        .status(decision.status)
        .json({ ok: false, error: decision.error, message: decision.message });
      return;
    }
    // Registra antes de creditar: se algo falhar depois, o uid não
    // consegue premiar de novo (anti-farm vence a conveniência).
    state.claims[user.uid] = {
      code: code.toUpperCase(),
      inviterUid: decision.inviter.uid,
      inviterPlayerId: decision.inviter.playerId,
      claimedAt: nowMs,
      coins: decision.coins,
      crystals: decision.crystals,
    };
    persist();
    const balances = deps.creditInviter({
      playerId: decision.inviter.playerId,
      coins: decision.coins,
      crystals: decision.crystals,
    });
    res.json({
      ok: true,
      inviterReward: { coins: decision.coins, crystals: decision.crystals },
      credited: balances !== null,
    });
  });

  app.get('/api/referral/status', async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;
    const code = referralCodeFor(user.uid);
    const totalInvited = Object.values(state.claims).filter(
      (c) => c.inviterUid === user.uid
    ).length;
    res.json({
      ok: true,
      code,
      registered: Boolean(state.codes[code]),
      invitedToday: countInviterClaimsToday(state, user.uid, now()),
      dailyCap: INVITER_DAILY_CAP,
      totalInvited,
      inviterReward: { coins: INVITER_COINS, crystals: INVITER_CRYSTALS },
    });
  });

  return {
    getSnapshotState: () => state,
    restoreSnapshotState: (raw, meta) => {
      if (!raw || typeof raw !== 'object') return;
      const incoming = raw as Partial<ReferralState>;
      const incomingSavedAt = resolveIncomingSavedAt(raw, meta);
      const localHasData =
        Object.keys(state.codes).length > 0 || Object.keys(state.claims).length > 0;
      const authoritative = isIncomingAuthoritative(
        incomingSavedAt,
        state.savedAt ?? 0,
        localHasData
      );
      if (incoming.codes && typeof incoming.codes === 'object') {
        for (const [code, rec] of Object.entries(incoming.codes)) {
          if (!rec || typeof rec !== 'object') continue;
          const existing = state.codes[code];
          // Código é conquista (união); playerId atualizado só vem do
          // lado mais novo, snapshot velho não aponta o bônus p/ trás.
          if (!existing || authoritative) state.codes[code] = rec;
        }
      }
      if (incoming.claims && typeof incoming.claims === 'object') {
        for (const [uid, rec] of Object.entries(incoming.claims)) {
          if (!rec || typeof rec !== 'object') continue;
          const existing = state.claims[uid];
          // Claim é imutável: em conflito fica o primeiro (mais antigo).
          if (
            !existing ||
            (typeof rec.claimedAt === 'number' &&
              typeof existing.claimedAt === 'number' &&
              rec.claimedAt < existing.claimedAt)
          ) {
            state.claims[uid] = rec;
          }
        }
      }
      state.savedAt = Math.max(state.savedAt ?? 0, incomingSavedAt) || undefined;
      persist(true);
    },
  };
}
