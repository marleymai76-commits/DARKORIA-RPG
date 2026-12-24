// Compartilhamento e convites do DARKORIA.
//
// Desenho honesto, sem servidor novo:
// - Cada jogador tem um código de convite derivado do playerId/uid (hash
//   simples, sem expor e-mail nem o uid inteiro).
// - O link https://darkoria-rpg.vercel.app/?ref=<codigo> é detectado na
//   abertura e guardado localmente; convidado novo recebe bônus de
//   boas-vindas uma única vez neste aparelho/conta local.
// - Quem compartilha de verdade (Web Share concluído ou link copiado)
//   ganha recompensa modesta 1x/dia (anti-farm por data local).
//
// Bônus de quem convida: validado no servidor (src/server/referralRoutes.ts)
// com uid novo e único, anti-auto-convite e teto diário; o cliente avisa o
// servidor via services/referralApi.ts e degrada sem ele (front estático ou
// servidor dormindo = só as boas-vindas locais, como antes).

export const REFERRAL_STORAGE_KEY = 'darkoria_referral_v1';
export const SHARE_DAILY_COINS = 200;
export const WELCOME_COINS = 500;
export const WELCOME_CRYSTALS = 10;
/** Bônus de quem convida, creditado pelo servidor após validar o convite. */
export const INVITER_COINS = 1000;
export const INVITER_CRYSTALS = 20;
/** Teto de convites premiados por convidador por dia (servidor). */
export const INVITER_DAILY_CAP = 5;
export const GAME_URL = 'https://darkoria-rpg.vercel.app/';

export interface ReferralState {
  /** Código de quem convidou este jogador (detectado via ?ref=). */
  invitedByCode: string | null;
  /** Bônus de boas-vindas já resgatado neste aparelho. */
  welcomeClaimed: boolean;
  /** Última data (YYYY-MM-DD local) da recompensa diária de compartilhar. */
  lastShareRewardDate: string | null;
  /** Total de compartilhamentos concluídos. */
  totalShares: number;
}

export const EMPTY_REFERRAL_STATE: ReferralState = {
  invitedByCode: null,
  welcomeClaimed: false,
  lastShareRewardDate: null,
  totalShares: 0,
};

/** Código curto e estável a partir do id do jogador (sem expor o id). */
export function referralCodeFor(playerId: string): string {
  let hash = 5381;
  const seed = `darkoria:${playerId || 'convidado'}`;
  for (let i = 0; i < seed.length; i += 1) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) >>> 0;
  }
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  let value = hash;
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[value % alphabet.length];
    value = Math.floor(value / alphabet.length) + (i + 7) * 131;
  }
  return `DRK-${code}`;
}

export function inviteLinkFor(playerId: string): string {
  return `${GAME_URL}?ref=${encodeURIComponent(referralCodeFor(playerId))}`;
}

export function shareTextFor(playerId: string): string {
  return (
    'Vem jogar DARKORIA comigo! 🐉 RPG de fantasia com dragões, elfos e ' +
    `heróis lendários. Entra pelo meu convite e ganha bônus de boas-vindas: ${inviteLinkFor(playerId)}`
  );
}

export function parseRefCode(search: string): string | null {
  try {
    const ref = new URLSearchParams(search).get('ref');
    if (!ref) return null;
    const clean = ref.trim().toUpperCase();
    return /^DRK-[A-Z0-9]{6}$/.test(clean) ? clean : null;
  } catch {
    return null;
  }
}

export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadReferralState(
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): ReferralState {
  if (!storage) return { ...EMPTY_REFERRAL_STATE };
  try {
    const raw = storage.getItem(REFERRAL_STORAGE_KEY);
    if (!raw) return { ...EMPTY_REFERRAL_STATE };
    const parsed = JSON.parse(raw) as Partial<ReferralState>;
    return {
      invitedByCode: typeof parsed.invitedByCode === 'string' ? parsed.invitedByCode : null,
      welcomeClaimed: parsed.welcomeClaimed === true,
      lastShareRewardDate:
        typeof parsed.lastShareRewardDate === 'string' ? parsed.lastShareRewardDate : null,
      totalShares: Number.isFinite(parsed.totalShares) ? Number(parsed.totalShares) : 0,
    };
  } catch {
    return { ...EMPTY_REFERRAL_STATE };
  }
}

export function saveReferralState(
  state: ReferralState,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  try {
    storage?.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // armazenamento indisponível: recompensas locais apenas não persistem
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Registra um ?ref= detectado. Ignora o próprio código e não sobrescreve
 * um convite já registrado (primeiro convite vale).
 */
export function registerInvite(
  state: ReferralState,
  refCode: string | null,
  ownPlayerId: string,
): ReferralState {
  if (!refCode || state.invitedByCode) return state;
  if (refCode === referralCodeFor(ownPlayerId)) return state;
  return { ...state, invitedByCode: refCode };
}

export function canClaimWelcome(state: ReferralState): boolean {
  return Boolean(state.invitedByCode) && !state.welcomeClaimed;
}

export function claimWelcome(state: ReferralState): {
  state: ReferralState;
  coins: number;
  crystals: number;
} {
  if (!canClaimWelcome(state)) return { state, coins: 0, crystals: 0 };
  return {
    state: { ...state, welcomeClaimed: true },
    coins: WELCOME_COINS,
    crystals: WELCOME_CRYSTALS,
  };
}

export function canClaimShareReward(state: ReferralState, now = new Date()): boolean {
  return state.lastShareRewardDate !== todayKey(now);
}

/** Compartilhamento concluído: conta o share e paga no máximo 1x/dia. */
export function registerShare(
  state: ReferralState,
  now = new Date(),
): { state: ReferralState; coins: number } {
  const rewarded = canClaimShareReward(state, now);
  return {
    state: {
      ...state,
      totalShares: state.totalShares + 1,
      lastShareRewardDate: rewarded ? todayKey(now) : state.lastShareRewardDate,
    },
    coins: rewarded ? SHARE_DAILY_COINS : 0,
  };
}
