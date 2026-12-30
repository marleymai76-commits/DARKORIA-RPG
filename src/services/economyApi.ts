import type { EndgameDragonChestReward } from '../data/battlePass';
import type { ChestBonusReward } from '../data/chestRewards';
import type {
  BattlePassState,
  DragonId,
  EnchantmentElement,
  EnemyCategory,
  EquipmentItem,
  HeroId,
  ItemRarity,
  MarketCurrency,
  SkinCollectionState,
} from '../types/game';
import { apiUrl } from '../config/apiConfig';
import {
  ensureServerSession,
  getAuthHeaders,
  invalidateServerSession,
  isRetryableSessionAuthError,
} from './clientAuth';

export type EconomySyncStatus = 'server_synced' | 'local_offline';

export interface ServerWalletBalances {
  coins: number;
  crystals: number;
  essences: number;
  fragments: number;
}

export interface EconomyApiResult {
  ok: boolean;
  offline?: boolean;
  persistenceStatus: EconomySyncStatus;
  signature?: string;
  txId?: string;
  error?: string;
  errorDetail?: string;
  httpStatus?: number;
  hydratedSeed?: boolean;
  serverBalances?: ServerWalletBalances;
  bag?: Record<string, number>;
  unlockedRecipes?: string[];
}

export type ProgressionClaimAction =
  | 'hero_unlock'
  | 'hero_upgrade'
  | 'mission_daily'
  | 'mission_weekly'
  | 'achievement'
  | 'five_dragons_mastery'
  | 'bp_activate_premium'
  | 'bp_buy_level'
  | 'bp_claim_reward'
  | 'bp_claim_bonus_chest'
  | 'bp_claim_all'
  | 'daily_objective_milestone'
  | 'dragon_chest'
  | 'login_calendar_day';

function makeIdempotencyKey(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function postEconomy<T extends EconomyApiResult>(
  path: string,
  body: Record<string, unknown>,
  attempt = 0
): Promise<T> {
  const playerId = typeof body.playerId === 'string' ? body.playerId : '';
  const executeFetch = async (retryOnUnauthorized: boolean): Promise<Response> => {
    const authHeaders = playerId ? await getAuthHeaders(playerId) : {};
    const res = await fetch(apiUrl(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(body),
    });
    if (retryOnUnauthorized && playerId) {
      if (res.status === 401) {
        invalidateServerSession(playerId);
        await ensureServerSession(playerId, true);
        return executeFetch(false);
      }
      if (res.status === 403) {
        const peek = (await res.clone().json().catch(() => ({}))) as { error?: unknown };
        if (isRetryableSessionAuthError(403, peek.error)) {
          invalidateServerSession(playerId);
          await ensureServerSession(playerId, true);
          return executeFetch(false);
        }
      }
    }
    return res;
  };

  try {
    const res = await executeFetch(true);
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const detail = typeof data.message === 'string' ? data.message : undefined;
    const hasStructuredServerError = typeof data.error === 'string' && data.error.length > 0;
    const isUnavailableEndpointResponse =
      res.status >= 500 ||
      (!data.ok &&
        !hasStructuredServerError &&
        (res.status === 404 || res.status === 405 || res.ok));
    if (isUnavailableEndpointResponse) {
      // Servidor acordando (Render dorme): espera e tenta 1x de novo com
      // o MESMO corpo/chave de idempotência — resgate não duplica.
      if (attempt === 0 && res.status >= 500) {
        await new Promise((r) => setTimeout(r, 4000));
        return postEconomy<T>(path, body, 1);
      }
      return {
        ok: false,
        offline: true,
        persistenceStatus: 'local_offline',
        httpStatus: res.status,
        error: hasStructuredServerError
          ? (data.error as string)
          : res.status >= 500
            ? `http_${res.status}`
            : 'endpoint_unavailable',
        errorDetail:
          detail ??
          (res.status >= 500
            ? `HTTP ${res.status}`
            : `Endpoint da API indisponível (HTTP ${res.status})`),
      } as T;
    }
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        offline: false,
        persistenceStatus: 'server_synced',
        httpStatus: res.status,
        error: hasStructuredServerError ? (data.error as string) : `http_${res.status}`,
        errorDetail: detail ?? `HTTP ${res.status}`,
        serverBalances: data.serverBalances as ServerWalletBalances | undefined,
        bag: data.bag as Record<string, number> | undefined,
        unlockedRecipes: Array.isArray(data.unlockedRecipes)
          ? (data.unlockedRecipes as string[])
          : undefined,
      } as T;
    }
    return {
      ...data,
      ok: true,
      offline: false,
      httpStatus: res.status,
      persistenceStatus: 'server_synced',
    } as T;
  } catch (err) {
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 4000));
      return postEconomy<T>(path, body, 1);
    }
    const errorDetail = err instanceof Error ? err.message : String(err ?? 'network_error');
    console.error('[EconomyAPI] Network/fetch error:', { path, playerId, error: err });
    return {
      ok: false,
      offline: true,
      persistenceStatus: 'local_offline',
      error: 'offline_fallback',
      errorDetail,
    } as T;
  }
}

export const economyApiService = {
  async hydrateWallet(payload: {
    playerId: string;
    coins: number;
    crystals: number;
    essences: number;
    fragments: number;
    bag: Record<string, number>;
    unlockedRecipes: string[];
    equipmentCount: number;
  }): Promise<EconomyApiResult> {
    return postEconomy<EconomyApiResult>('/api/economy/hydrate', payload);
  },

  async buyItem(payload: {
    playerId: string;
    marketItemId: string;
    quantity: number;
    currentEquipmentCount: number;
    maxEquipmentSlots: number;
  }): Promise<
    EconomyApiResult & {
      totalCost?: number;
      currency?: MarketCurrency;
    }
  > {
    return postEconomy('/api/economy/buy', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('buy'),
    });
  },

  async sellItem(payload: {
    playerId: string;
    kind: 'equipment' | 'bag';
    itemId: string;
    itemName: string;
    rarity: ItemRarity;
    level?: number;
    enchantTier?: number;
    quantity: number;
    isEquipped?: boolean;
    isQuestUnique?: boolean;
    isDragonOrEgg?: boolean;
  }): Promise<
    EconomyApiResult & {
      totalEarnedCoins?: number;
      buybackId?: string;
    }
  > {
    return postEconomy('/api/economy/sell', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('sell'),
    });
  },

  async buybackItem(payload: {
    playerId: string;
    buybackId: string;
    buybackPriceCoins: number;
    itemName: string;
    rarity: ItemRarity;
    quantity: number;
  }): Promise<EconomyApiResult> {
    return postEconomy('/api/economy/buyback', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('buyback'),
    });
  },

  async craftRecipe(payload: {
    playerId: string;
    recipeId: string;
    unlockedRecipes: string[];
  }): Promise<EconomyApiResult> {
    return postEconomy('/api/economy/craft', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('craft'),
    });
  },

  async combineMaterials(payload: {
    playerId: string;
    combinationId: string;
  }): Promise<EconomyApiResult> {
    return postEconomy('/api/economy/combine', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('combine'),
    });
  },

  async upgradeEquipment(payload: {
    playerId: string;
    instanceId: string;
    itemName: string;
    rarity: ItemRarity;
    currentLevel: number;
  }): Promise<EconomyApiResult & { goldCost?: number; maxLevel?: number }> {
    return postEconomy('/api/economy/upgrade', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('upg'),
    });
  },

  async ascendEquipment(payload: {
    playerId: string;
    instanceId: string;
    itemName: string;
    rarity: ItemRarity;
    currentLevel: number;
  }): Promise<
    EconomyApiResult & {
      nextRarity?: ItemRarity;
      costs?: { coins: number; crystals: number; fragments: number };
    }
  > {
    return postEconomy('/api/economy/ascend', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('asc'),
    });
  },

  async dismantleEquipment(payload: {
    playerId: string;
    mode: 'single' | 'bulk_lv1';
    items: Array<{
      instanceId: string;
      itemName?: string;
      rarity: ItemRarity;
      level: number;
      enchantTier?: number;
      isEquipped?: boolean;
      isQuestUnique?: boolean;
    }>;
  }): Promise<EconomyApiResult & { count?: number; totalGoldEarned?: number }> {
    return postEconomy('/api/economy/dismantle', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('dism'),
    });
  },

  async openChest(payload: {
    playerId: string;
    tier: 'hunter' | 'arcane';
    currentEquipmentCount: number;
    maxEquipmentSlots: number;
  }): Promise<
    EconomyApiResult & {
      rolledItem?: EquipmentItem;
      chestBonus?: ChestBonusReward;
      skins?: SkinCollectionState;
    }
  > {
    return postEconomy('/api/economy/open-chest', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('chest'),
    });
  },

  async exchangeCrystals(payload: {
    playerId: string;
    crystalsCost: 10 | 25;
  }): Promise<
    EconomyApiResult & {
      crystalsSpent?: number;
      coinsGained?: number;
    }
  > {
    return postEconomy('/api/economy/exchange', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('exch'),
    });
  },

  async useBagItem(payload: {
    playerId: string;
    bagItemId: string;
    currentEquipmentCount: number;
    maxEquipmentSlots: number;
    activeEggId?: DragonId | null;
    activeDragonId?: DragonId | null;
  }): Promise<
    EconomyApiResult & {
      bagItemId?: string;
      rolledItem?: EquipmentItem | null;
      bonusFragments?: number;
      chestBonus?: ChestBonusReward | null;
      skins?: SkinCollectionState;
    }
  > {
    return postEconomy('/api/economy/bag-use', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('bag'),
    });
  },

  async enchantEquipment(payload: {
    playerId: string;
    instanceId: string;
    itemName: string;
    rarity: ItemRarity;
    element: EnchantmentElement;
    currentTier: number;
  }): Promise<EconomyApiResult & { nextTier?: number; goldCost?: number }> {
    return postEconomy('/api/economy/enchant', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('ench'),
    });
  },

  async claimDailyReward(payload: {
    playerId: string;
  }): Promise<
    EconomyApiResult & {
      day?: number;
      coins?: number;
      crystals?: number;
      essences?: number;
      fragments?: number;
      bonusBagItemId?: string;
      bonusBagQty?: number;
    }
  > {
    return postEconomy('/api/economy/daily-reward', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('daily'),
    });
  },

  async claimProgression(payload: {
    playerId: string;
    action: ProgressionClaimAction;
    payload?: Record<string, unknown>;
  }): Promise<
    EconomyApiResult & {
      heroId?: HeroId;
      unlockedHeroes?: HeroId[];
      alreadyUnlocked?: boolean;
      newLevel?: number;
      goldCost?: number;
      missionId?: string;
      achievementId?: string;
      battlePass?: BattlePassState;
      skins?: SkinCollectionState;
      rolledItems?: EquipmentItem[];
      unlockedTitleId?: string;
      chest?: EndgameDragonChestReward;
      bonusChests?: EndgameDragonChestReward[];
      claimedCount?: number;
      milestone?: number;
      chestReward?: { coins: number; crystals: number; essence: number; fragments: number };
      chestBonus?: ChestBonusReward;
      chestHours?: number;
      loginCalendarDay?: number;
      serverGrantedMaterials?: boolean;
      serverGrantedHourglasses?: boolean;
      professions?: import('../data/professions').ProfessionState;
    }
  > {
    return postEconomy('/api/progression/claim', {
      ...payload,
      idempotencyKey: makeIdempotencyKey(`prog_${payload.action}`),
    });
  },

  async validateBossLoot(payload: {
    playerId: string;
    bossId: string;
    enemyCategory: EnemyCategory;
    matchDurationSec: number;
    lootDropsCount: number;
    eggId?: DragonId;
  }): Promise<
    EconomyApiResult & {
      verified?: boolean;
      validatedLootCount?: number;
      bossId?: string;
      enemyCategory?: EnemyCategory;
    }
  > {
    return postEconomy('/api/combat/validate-boss-loot', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('bossloot'),
    });
  },

  async recordMatchResult(payload: {
    playerId: string;
    victory: boolean;
    bossDefeated: boolean;
    kills: number;
    durationPlayedSec: number;
    rewards: {
      coins: number;
      crystals: number;
      elementalEssence: number;
      ancestralFragments?: number;
      incubationGain?: number;
      dragonXp?: number;
    };
    lootDrops?: Array<{
      kind: 'equipment' | 'bag' | 'fragment' | 'essence';
      itemId: string;
      quantity: number;
    }>;
    overflowEquipmentCoins?: number;
    activeDragonId?: DragonId | null;
    incubatingEggIds?: DragonId[];
    isCampaignStageCompletion?: boolean;
  }): Promise<EconomyApiResult> {
    return postEconomy('/api/combat/record-match', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('match'),
    });
  },
};
