import { apiUrl } from '../config/apiConfig';
import { auth } from './firebase';
import { processProductOrder } from './orders';
import type { ItemRarity } from '../types/game';

async function getOptionalIdToken(): Promise<string | null> {
  try {
    return (await auth.currentUser?.getIdToken()) ?? null;
  } catch {
    return null;
  }
}

export type MonetizationSkuId =
  | 'starter_hunter_pack'
  | 'crystals_handful'
  | 'crystals_pouch'
  | 'crystals_chest'
  | 'crystals_ancestral'
  | 'season_pass_premium';

export interface StorePackageDefinition {
  sku: MonetizationSkuId;
  kind: 'starter_pack' | 'crystals' | 'battle_pass';
  name: string;
  subtitle: string;
  priceLabel: string;
  priceBrl: number;
  crystals: number;
  firstPurchaseBonusCrystals?: number;
  coins?: number;
  guaranteedArcaneChests?: number;
  cosmeticTitle?: string;
  cosmeticFrame?: string;
  badge?: 'Oferta Única' | 'Mais Popular' | 'Melhor Valor';
  rarity: ItemRarity;
  oneTimeOnly?: boolean;
  highlights: string[];
}

export const STORE_PACKAGES: StorePackageDefinition[] = [
  {
    sku: 'starter_hunter_pack',
    kind: 'starter_pack',
    name: 'Pacote do Caçador Iniciante',
    subtitle: 'Boas-vindas para novos caçadores sem quebrar o equilíbrio competitivo.',
    priceLabel: 'R$ 9,90',
    priceBrl: 9.9,
    crystals: 180,
    coins: 1200,
    guaranteedArcaneChests: 1,
    cosmeticTitle: 'Caçador da Alvorada',
    cosmeticFrame: 'Moldura Rúnica Dourada',
    badge: 'Oferta Única',
    rarity: 'lendario',
    oneTimeOnly: true,
    highlights: [
      '180 Cristais',
      '1.200 Ouro',
      '1 Baú Arcano Garantido',
      'Título: Caçador da Alvorada',
    ],
  },
  {
    sku: 'crystals_handful',
    kind: 'crystals',
    name: 'Punhado de Cristais',
    subtitle: 'Ideal para abrir baús rápidos ou acelerar a forja.',
    priceLabel: 'R$ 6,90',
    priceBrl: 6.9,
    crystals: 120,
    firstPurchaseBonusCrystals: 120,
    rarity: 'incomum',
    highlights: ['120 Cristais', '+120 na 1ª compra'],
  },
  {
    sku: 'crystals_pouch',
    kind: 'crystals',
    name: 'Bolsa de Cristais',
    subtitle: 'A escolha preferida dos aventureiros da Bastilha.',
    priceLabel: 'R$ 17,90',
    priceBrl: 17.9,
    crystals: 350,
    firstPurchaseBonusCrystals: 350,
    badge: 'Mais Popular',
    rarity: 'raro',
    highlights: ['350 Cristais', '+350 na 1ª compra'],
  },
  {
    sku: 'crystals_chest',
    kind: 'crystals',
    name: 'Arca de Cristais',
    subtitle: 'Perfeita para o Passe Dracônico e relíquias raras.',
    priceLabel: 'R$ 36,90',
    priceBrl: 36.9,
    crystals: 800,
    firstPurchaseBonusCrystals: 800,
    rarity: 'epico',
    highlights: ['800 Cristais', '+800 na 1ª compra'],
  },
  {
    sku: 'crystals_ancestral',
    kind: 'crystals',
    name: 'Tesouro Ancestral',
    subtitle: 'O maior custo-benefício para colecionadores de dragões.',
    priceLabel: 'R$ 74,90',
    priceBrl: 74.9,
    crystals: 1800,
    firstPurchaseBonusCrystals: 1800,
    badge: 'Melhor Valor',
    rarity: 'ancestral',
    highlights: ['1.800 Cristais', '+1.800 na 1ª compra'],
  },
];

export type RewardedAdPlacement = 'daily_double' | 'free_chest_12h';

export interface LocalMonetizationState {
  starterPackPurchased: boolean;
  firstPurchaseUsedSkus: string[];
  lastFreeChestAdAt: number;
  lastDailyDoubleDate: string;
  unlockedTitles: string[];
  transactions: Array<{
    txId: string;
    sku: MonetizationSkuId;
    crystalsGranted: number;
    coinsGranted: number;
    createdAt: number;
    source: 'google_play' | 'simulation';
  }>;
}

const STORAGE_KEY = 'darkoria_monetization_state_v1';
export const FREE_CHEST_AD_COOLDOWN_MS = 12 * 60 * 60 * 1000;

declare global {
  interface Window {
    DarkoriaPlayBilling?: {
      purchaseSku: (sku: string) => Promise<{
        ok: boolean;
        purchaseToken?: string;
        orderId?: string;
        error?: string;
      }>;
    };
    DarkoriaRewardedAds?: {
      showRewardedAd: (placement: RewardedAdPlacement) => Promise<{
        ok: boolean;
        rewardToken?: string;
        error?: string;
      }>;
    };
  }
}

function getDefaultState(): LocalMonetizationState {
  return {
    starterPackPurchased: false,
    firstPurchaseUsedSkus: [],
    lastFreeChestAdAt: 0,
    lastDailyDoubleDate: '',
    unlockedTitles: [],
    transactions: [],
  };
}

export function loadMonetizationState(): LocalMonetizationState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<LocalMonetizationState>;
    return {
      starterPackPurchased: Boolean(parsed.starterPackPurchased),
      firstPurchaseUsedSkus: Array.isArray(parsed.firstPurchaseUsedSkus)
        ? parsed.firstPurchaseUsedSkus.filter((s): s is string => typeof s === 'string')
        : [],
      lastFreeChestAdAt: typeof parsed.lastFreeChestAdAt === 'number' ? parsed.lastFreeChestAdAt : 0,
      lastDailyDoubleDate:
        typeof parsed.lastDailyDoubleDate === 'string' ? parsed.lastDailyDoubleDate : '',
      unlockedTitles: Array.isArray(parsed.unlockedTitles)
        ? parsed.unlockedTitles.filter((s): s is string => typeof s === 'string')
        : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions.slice(0, 30) : [],
    };
  } catch {
    return getDefaultState();
  }
}

export function saveMonetizationState(state: LocalMonetizationState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function isFirstPurchaseEligible(
  state: LocalMonetizationState,
  sku: MonetizationSkuId
): boolean {
  return !state.firstPurchaseUsedSkus.includes(sku);
}

export function getFreeChestAdRemainingMs(state: LocalMonetizationState, now = Date.now()): number {
  const elapsed = now - state.lastFreeChestAdAt;
  return Math.max(0, FREE_CHEST_AD_COOLDOWN_MS - elapsed);
}

export function formatCooldownLabel(ms: number): string {
  if (ms <= 0) return 'Disponível';
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${Math.max(1, m)}m`;
}

export interface PurchaseResult {
  ok: boolean;
  message: string;
  crystalsGranted: number;
  coinsGranted: number;
  guaranteedArcaneChests: number;
  bonusApplied: boolean;
  cosmeticTitle?: string;
  serverVerified: boolean;
  nextState: LocalMonetizationState;
}

/**
 * Initiates a package purchase via Google Play Billing when running inside the
 * Android shell, or falls back to a clearly marked simulation mode in the browser.
 */
export async function purchaseStorePackage(
  sku: MonetizationSkuId
): Promise<PurchaseResult> {
  const current = loadMonetizationState();
  const pkg = STORE_PACKAGES.find((p) => p.sku === sku);
  if (!pkg) {
    return {
      ok: false,
      message: 'Pacote não encontrado na loja.',
      crystalsGranted: 0,
      coinsGranted: 0,
      guaranteedArcaneChests: 0,
      bonusApplied: false,
      serverVerified: false,
      nextState: current,
    };
  }

  if (pkg.oneTimeOnly && current.starterPackPurchased) {
    return {
      ok: false,
      message: 'O Pacote do Caçador Iniciante já foi adquirido nesta conta.',
      crystalsGranted: 0,
      coinsGranted: 0,
      guaranteedArcaneChests: 0,
      bonusApplied: false,
      serverVerified: false,
      nextState: current,
    };
  }

  const orderRes = await processProductOrder(sku);
  if (!orderRes.ok) {
    return {
      ok: false,
      message: orderRes.message,
      crystalsGranted: 0,
      coinsGranted: 0,
      guaranteedArcaneChests: 0,
      bonusApplied: false,
      serverVerified: false,
      nextState: current,
    };
  }
  if (!orderRes.delivered) {
    return {
      ok: true,
      message: orderRes.message,
      crystalsGranted: 0,
      coinsGranted: 0,
      guaranteedArcaneChests: 0,
      bonusApplied: false,
      serverVerified: false,
      nextState: current,
    };
  }

  let purchaseToken = orderRes.order?.externalRef ?? `ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  let orderId = orderRes.order?.orderId ?? `SIM-${Date.now()}`;
  let source: 'google_play' | 'simulation' =
    orderRes.order?.provider === 'google_play' ? 'google_play' : 'simulation';

  const bonusEligible = Boolean(
    pkg.firstPurchaseBonusCrystals && isFirstPurchaseEligible(current, sku)
  );
  const bonusCrystals = bonusEligible ? pkg.firstPurchaseBonusCrystals ?? 0 : 0;
  let crystalsGranted = pkg.crystals + bonusCrystals;
  let coinsGranted = pkg.coins ?? 0;
  let guaranteedArcaneChests = pkg.guaranteedArcaneChests ?? 0;
  let serverVerified = false;

  // Validate receipt on backend (ready for Google Play Developer API check)
  try {
    const token = await getOptionalIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(apiUrl('/api/monetization/verify-purchase'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sku,
        purchaseToken,
        orderId,
        source,
        firstPurchaseEligible: bonusEligible,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok) {
        serverVerified = true;
        crystalsGranted = Number(data.crystalsGranted ?? crystalsGranted);
        coinsGranted = Number(data.coinsGranted ?? coinsGranted);
        guaranteedArcaneChests = Number(
          data.guaranteedArcaneChests ?? guaranteedArcaneChests
        );
      } else {
        return {
          ok: false,
          message: data?.message ?? 'Recibo recusado pelo servidor.',
          crystalsGranted: 0,
          coinsGranted: 0,
          guaranteedArcaneChests: 0,
          bonusApplied: false,
          serverVerified: false,
          nextState: current,
        };
      }
    } else {
      const errData = await res.json().catch(() => ({}));
      return {
        ok: false,
        message: errData?.message ?? 'Compra não autorizada pelo servidor.',
        crystalsGranted: 0,
        coinsGranted: 0,
        guaranteedArcaneChests: 0,
        bonusApplied: false,
        serverVerified: false,
        nextState: current,
      };
    }
  } catch {
    const isLocalDev =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (source === 'google_play' || !isLocalDev) {
      return {
        ok: false,
        message: 'Não foi possível validar o pagamento no servidor. Tente novamente.',
        crystalsGranted: 0,
        coinsGranted: 0,
        guaranteedArcaneChests: 0,
        bonusApplied: false,
        serverVerified: false,
        nextState: current,
      };
    }
  }

  const nextState: LocalMonetizationState = {
    ...current,
    starterPackPurchased: current.starterPackPurchased || Boolean(pkg.oneTimeOnly),
    firstPurchaseUsedSkus: current.firstPurchaseUsedSkus.includes(sku)
      ? current.firstPurchaseUsedSkus
      : [...current.firstPurchaseUsedSkus, sku],
    unlockedTitles:
      pkg.cosmeticTitle && !current.unlockedTitles.includes(pkg.cosmeticTitle)
        ? [...current.unlockedTitles, pkg.cosmeticTitle]
        : current.unlockedTitles,
    transactions: [
      {
        txId: orderId,
        sku,
        crystalsGranted,
        coinsGranted,
        createdAt: Date.now(),
        source,
      },
      ...current.transactions,
    ].slice(0, 30),
  };
  saveMonetizationState(nextState);

  return {
    ok: true,
    message:
      source === 'google_play'
        ? `${pkg.name} confirmado pela Google Play!`
        : `[Simulação] ${pkg.name} adquirido! +${crystalsGranted} Cristais${coinsGranted > 0 ? ` e +${coinsGranted.toLocaleString('pt-BR')} Ouro` : ''}.`,
    crystalsGranted,
    coinsGranted,
    guaranteedArcaneChests,
    bonusApplied: bonusEligible,
    cosmeticTitle: pkg.cosmeticTitle,
    serverVerified,
    nextState,
  };
}

export interface RewardedAdResult {
  ok: boolean;
  message: string;
  rewardToken?: string;
  serverVerified: boolean;
  nextState: LocalMonetizationState;
}

/**
 * Shows an optional rewarded video ad via native Android SDK or simulates
 * a short non-intrusive ad break in browser preview.
 */
export async function watchRewardedAd(
  placement: RewardedAdPlacement,
  todayKey: string
): Promise<RewardedAdResult> {
  const current = loadMonetizationState();
  if (placement === 'free_chest_12h' && getFreeChestAdRemainingMs(current) > 0) {
    return {
      ok: false,
      message: `Próximo giro grátis disponível em ${formatCooldownLabel(getFreeChestAdRemainingMs(current))}.`,
      serverVerified: false,
      nextState: current,
    };
  }
  if (placement === 'daily_double' && current.lastDailyDoubleDate === todayKey) {
    return {
      ok: false,
      message: 'Você já dobrou sua Recompensa Diária hoje.',
      serverVerified: false,
      nextState: current,
    };
  }

  let rewardToken = `ad_sim_${placement}_${Date.now()}`;
  if (window.DarkoriaRewardedAds?.showRewardedAd) {
    const adRes = await window.DarkoriaRewardedAds.showRewardedAd(placement);
    if (!adRes.ok || !adRes.rewardToken) {
      return {
        ok: false,
        message: adRes.error ?? 'Vídeo não concluído. Nenhuma recompensa concedida.',
        serverVerified: false,
        nextState: current,
      };
    }
    rewardToken = adRes.rewardToken;
  } else {
    // Brief simulation delay so the player sees a realistic test ad state
    await new Promise((resolve) => window.setTimeout(resolve, 1400));
  }

  let serverVerified = false;
  try {
    const token = await getOptionalIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(apiUrl('/api/monetization/claim-rewarded-ad'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ placement, rewardToken, todayKey }),
    });
    if (res.ok) {
      const data = await res.json();
      serverVerified = Boolean(data?.ok);
    } else {
      const errData = await res.json().catch(() => ({}));
      return {
        ok: false,
        message: errData?.message ?? 'Recompensa de vídeo recusada pelo servidor.',
        serverVerified: false,
        nextState: current,
      };
    }
  } catch {
    const isLocalDev =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (!isLocalDev) {
      return {
        ok: false,
        message: 'Não foi possível validar o vídeo no servidor.',
        serverVerified: false,
        nextState: current,
      };
    }
  }

  const nextState: LocalMonetizationState = {
    ...current,
    lastFreeChestAdAt: placement === 'free_chest_12h' ? Date.now() : current.lastFreeChestAdAt,
    lastDailyDoubleDate: placement === 'daily_double' ? todayKey : current.lastDailyDoubleDate,
  };
  saveMonetizationState(nextState);

  return {
    ok: true,
    message:
      placement === 'daily_double'
        ? 'Vídeo concluído! Recompensa Diária dobrada.'
        : 'Vídeo concluído! Giro grátis no Baú do Caçador liberado.',
    rewardToken,
    serverVerified,
    nextState,
  };
}
