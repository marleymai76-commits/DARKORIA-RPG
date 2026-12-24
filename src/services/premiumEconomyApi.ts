import type {
  AstralWorkshopRecipe,
  DiamondLedgerEntry,
  DiamondPackConfig,
  FreeDiamondCapConfig,
  HeroId,
  PremiumCampaignConfig,
  PremiumLoadoutPreset,
  PremiumPlayerState,
  PremiumProductDefinition,
  PremiumTimedOffer,
  RelicSetDefinition,
} from '../types/game';
import { apiUrl } from '../config/apiConfig';
import {
  ensureServerSession,
  getAuthHeaders,
  invalidateServerSession,
  isRetryableSessionAuthError,
} from './clientAuth';
import type { ServerWalletBalances } from './economyApi';
import { loadFirebase } from './firebaseLazy';

export interface PremiumProviderStatus {
  googlePlayConfigured: boolean;
  externalPspConfigured: boolean;
  realCheckoutAvailable: boolean;
}

export interface FreeDiamondSummary {
  dailyCap: number;
  weeklyCap: number;
  dailyUsed: number;
  weeklyUsed: number;
  dailyRemaining: number;
  weeklyRemaining: number;
  eventBonusMultiplier: number;
  enabled: boolean;
}

export interface DiamondPackOrderSummary {
  orderId: string;
  playerId: string;
  packId: string;
  sku: string;
  diamondsToGrant: number;
  priceBrl: number;
  provider: 'google_play' | 'external_psp';
  status: 'pending' | 'confirmed' | 'declined' | 'refunded';
  receiptRef?: string;
  reason?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PremiumEconomySnapshotResponse {
  ok: boolean;
  serverNowMs: number;
  serverBalances: ServerWalletBalances;
  products: PremiumProductDefinition[];
  activeOffers: PremiumTimedOffer[];
  astralRecipes: AstralWorkshopRecipe[];
  relicSets: RelicSetDefinition[];
  packs: DiamondPackConfig[];
  providerStatus: PremiumProviderStatus;
  campaign: PremiumCampaignConfig;
  freeSummary: FreeDiamondSummary;
  playerState: PremiumPlayerState;
  ledger: DiamondLedgerEntry[];
  packOrders: DiamondPackOrderSummary[];
}

export interface PremiumPurchaseResponse {
  ok: boolean;
  error?: string;
  message?: string;
  requiredDiamonds?: number;
  currentDiamonds?: number;
  missingDiamonds?: number;
  serverBalances?: ServerWalletBalances;
  playerState?: PremiumPlayerState;
  ledgerEntry?: DiamondLedgerEntry;
  maxEquipmentSlots?: number;
}

export interface AdminPremiumOverviewResponse {
  ok: boolean;
  serverNowMs: number;
  metrics: {
    confirmedRevenueBrl: number;
    totalPacksSold: number;
    totalDiamondsSpent: number;
    totalFreeDiamondsGranted: number;
    activeProductsCount: number;
    activeOffersCount: number;
    totalCirculatingDiamonds: number;
    trackedPlayersCount: number;
  };
  topProducts: Array<{
    itemId: string;
    itemName: string;
    count: number;
    revenueDiamonds: number;
  }>;
  playerBalances: Array<{ playerId: string; crystals: number; coins: number }>;
  products: PremiumProductDefinition[];
  timedOffers: PremiumTimedOffer[];
  packs: DiamondPackConfig[];
  campaign: PremiumCampaignConfig;
  freeConfig: FreeDiamondCapConfig;
  packOrders: DiamondPackOrderSummary[];
  recentLedger: DiamondLedgerEntry[];
  auditLogs: Array<{
    id: string;
    timestamp: number;
    adminEmail: string;
    adminUid: string;
    action: string;
    target: string;
    details: string;
  }>;
}

async function fetchWithPlayerAuth(
  url: string,
  playerId: string,
  init?: RequestInit
): Promise<{ status: number; data: Record<string, unknown> }> {
  const exec = async (retry: boolean): Promise<Response> => {
    const authHeaders = await getAuthHeaders(playerId);
    const res = await fetch(apiUrl(url), {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...(init?.headers ?? {}),
      },
    });
    if (retry) {
      if (res.status === 401) {
        invalidateServerSession(playerId);
        await ensureServerSession(playerId, true);
        return exec(false);
      }
      if (res.status === 403) {
        const peek = (await res.clone().json().catch(() => ({}))) as { error?: unknown };
        if (isRetryableSessionAuthError(403, peek.error)) {
          invalidateServerSession(playerId);
          await ensureServerSession(playerId, true);
          return exec(false);
        }
      }
    }
    return res;
  };
  const res = await exec(true);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

async function fetchWithAdminAuth(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const { auth } = await loadFirebase();
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    return { ok: false, status: 401, data: { error: 'admin_auth_required' } };
  }
  const res = await fetch(apiUrl(url), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

export const premiumEconomyApi = {
  async fetchState(playerId: string): Promise<PremiumEconomySnapshotResponse | null> {
    try {
      const { data } = await fetchWithPlayerAuth(
        `/api/premium-economy/state/${encodeURIComponent(playerId)}`,
        playerId,
        { method: 'GET' }
      );
      if (!data.ok) return null;
      return data as unknown as PremiumEconomySnapshotResponse;
    } catch {
      return null;
    }
  },

  async hydrateState(
    playerId: string,
    clientState: PremiumPlayerState | undefined
  ): Promise<{
    ok: boolean;
    serverBalances?: ServerWalletBalances;
    playerState?: PremiumPlayerState;
    maxEquipmentSlots?: number;
  }> {
    try {
      const { data } = await fetchWithPlayerAuth('/api/premium-economy/hydrate', playerId, {
        method: 'POST',
        body: JSON.stringify({ playerId, clientState }),
      });
      return data as {
        ok: boolean;
        serverBalances?: ServerWalletBalances;
        playerState?: PremiumPlayerState;
        maxEquipmentSlots?: number;
      };
    } catch {
      return { ok: false };
    }
  },

  async purchase(params: {
    playerId: string;
    kind: 'product' | 'astral_recipe';
    targetId: string;
  }): Promise<PremiumPurchaseResponse> {
    const idempotencyKey = `prem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const { data } = await fetchWithPlayerAuth('/api/premium-economy/purchase', params.playerId, {
      method: 'POST',
      body: JSON.stringify({ ...params, quantity: 1, idempotencyKey }),
    });
    return data as unknown as PremiumPurchaseResponse;
  },

  async equipCosmetic(params: {
    playerId: string;
    slot:
      | 'hero_skin'
      | 'weapon_skin'
      | 'armor_skin'
      | 'mount'
      | 'mount_saddle'
      | 'mount_armor'
      | 'mount_flight_vfx'
      | 'mount_landing_vfx'
      | 'mount_rider_style'
      | 'skill_vfx'
      | 'entrance_effect'
      | 'emote'
      | 'collection_aura';
    productId: string | null;
    heroId?: HeroId;
  }): Promise<{ ok: boolean; playerState?: PremiumPlayerState; error?: string }> {
    const { data } = await fetchWithPlayerAuth('/api/premium-economy/equip', params.playerId, {
      method: 'POST',
      body: JSON.stringify({ action: 'equip_cosmetic', ...params }),
    });
    return data as { ok: boolean; playerState?: PremiumPlayerState; error?: string };
  },

  async applyTransmog(params: {
    playerId: string;
    instanceId: string;
    styleId: string | null;
  }): Promise<{ ok: boolean; playerState?: PremiumPlayerState; error?: string }> {
    const { data } = await fetchWithPlayerAuth('/api/premium-economy/equip', params.playerId, {
      method: 'POST',
      body: JSON.stringify({
        action: 'apply_transmog',
        playerId: params.playerId,
        instanceId: params.instanceId,
        styleId: params.styleId ?? '',
      }),
    });
    return data as { ok: boolean; playerState?: PremiumPlayerState; error?: string };
  },

  async savePreset(params: {
    playerId: string;
    preset: PremiumLoadoutPreset;
  }): Promise<{ ok: boolean; playerState?: PremiumPlayerState; error?: string; message?: string }> {
    const { data } = await fetchWithPlayerAuth('/api/premium-economy/equip', params.playerId, {
      method: 'POST',
      body: JSON.stringify({ action: 'save_preset', ...params }),
    });
    return data as {
      ok: boolean;
      playerState?: PremiumPlayerState;
      error?: string;
      message?: string;
    };
  },

  async claimRelicMilestone(params: {
    playerId: string;
    setId: string;
    requiredCount: number;
  }): Promise<{ ok: boolean; playerState?: PremiumPlayerState; message?: string }> {
    const { data } = await fetchWithPlayerAuth(
      '/api/premium-economy/claim-relic-milestone',
      params.playerId,
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
    return data as { ok: boolean; playerState?: PremiumPlayerState; message?: string };
  },

  async claimFreeMilestone(params: {
    playerId: string;
    milestoneId: string;
    progress: number;
  }): Promise<{
    ok: boolean;
    grantedDiamonds?: number;
    serverBalances?: ServerWalletBalances;
    playerState?: PremiumPlayerState;
    freeSummary?: FreeDiamondSummary;
    message?: string;
    error?: string;
  }> {
    const { data } = await fetchWithPlayerAuth('/api/premium-economy/claim-free', params.playerId, {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return data as {
      ok: boolean;
      grantedDiamonds?: number;
      serverBalances?: ServerWalletBalances;
      playerState?: PremiumPlayerState;
      freeSummary?: FreeDiamondSummary;
      message?: string;
      error?: string;
    };
  },

  async checkoutDiamondPack(params: {
    playerId: string;
    packId: string;
    provider: 'google_play' | 'external_psp';
  }): Promise<{
    ok: boolean;
    status?: string;
    diamondsGranted: number;
    order?: DiamondPackOrderSummary;
    message?: string;
    error?: string;
  }> {
    const { data } = await fetchWithPlayerAuth(
      '/api/premium-economy/packs/checkout',
      params.playerId,
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
    return data as {
      ok: boolean;
      status?: string;
      diamondsGranted: number;
      order?: DiamondPackOrderSummary;
      message?: string;
      error?: string;
    };
  },

  // --- Admin ---
  async adminOverview(): Promise<AdminPremiumOverviewResponse | null> {
    const res = await fetchWithAdminAuth('/api/admin/premium-economy/overview', { method: 'GET' });
    if (!res.ok || !res.data.ok) return null;
    return res.data as unknown as AdminPremiumOverviewResponse;
  },

  async adminCreateProduct(payload: Partial<PremiumProductDefinition>) {
    return fetchWithAdminAuth('/api/admin/premium-economy/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async adminUpdateProduct(productId: string, payload: Partial<PremiumProductDefinition>) {
    return fetchWithAdminAuth(
      `/api/admin/premium-economy/products/${encodeURIComponent(productId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },

  async adminDeleteProduct(productId: string) {
    return fetchWithAdminAuth(
      `/api/admin/premium-economy/products/${encodeURIComponent(productId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async adminCreateOffer(payload: {
    productId: string;
    label: string;
    promoPriceDiamonds: number;
    startAt: number;
    endAt: number;
  }) {
    return fetchWithAdminAuth('/api/admin/premium-economy/offers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async adminDeleteOffer(offerId: string) {
    return fetchWithAdminAuth(`/api/admin/premium-economy/offers/${encodeURIComponent(offerId)}`, {
      method: 'DELETE',
    });
  },

  async adminUpdatePack(packId: string, payload: Partial<DiamondPackConfig>) {
    return fetchWithAdminAuth(`/api/admin/premium-economy/packs/${encodeURIComponent(packId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async adminUpdateConfig(payload: {
    freeConfig?: Partial<FreeDiamondCapConfig>;
    campaign?: Partial<PremiumCampaignConfig>;
  }) {
    return fetchWithAdminAuth('/api/admin/premium-economy/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
