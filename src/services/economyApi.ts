import type {
  DragonId,
  EnchantmentElement,
  EnemyCategory,
  ItemRarity,
  MarketCurrency,
} from '../types/game';

export type EconomySyncStatus = 'server_synced' | 'local_offline';

export interface EconomyApiResult {
  ok: boolean;
  persistenceStatus: EconomySyncStatus;
  signature?: string;
  txId?: string;
  error?: string;
  serverBalances?: {
    coins: number;
    crystals: number;
    essences: number;
    fragments: number;
  };
}

function makeIdempotencyKey(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function postEconomy<T extends EconomyApiResult>(
  path: string,
  body: Record<string, unknown>
): Promise<T> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        persistenceStatus: 'server_synced',
        error: typeof data.error === 'string' ? data.error : `http_${res.status}`,
      } as T;
    }
    return {
      ...data,
      ok: true,
      persistenceStatus: 'server_synced',
    } as T;
  } catch {
    return {
      ok: true,
      persistenceStatus: 'local_offline',
      error: 'offline_fallback',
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
  }): Promise<EconomyApiResult & { goldCost?: number }> {
    return postEconomy('/api/economy/upgrade', {
      ...payload,
      idempotencyKey: makeIdempotencyKey('upg'),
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
};
