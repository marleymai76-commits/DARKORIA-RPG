/**
 * Cliente das profissões autoritativas + mercado entre jogadores.
 * Toda ação (coletar, fabricar, vender, anunciar, comprar) é validada
 * no servidor; sem servidor não aplicamos nada localmente, para não
 * duplicar item/ouro nem dessincronizar o estoque.
 */

import { apiUrl } from '../config/apiConfig';
import type {
  ProfessionId,
  ProfessionState,
} from '../data/professions';
import {
  ensureServerSession,
  getAuthHeaders,
  invalidateServerSession,
  isRetryableSessionAuthError,
} from './clientAuth';
import type { ServerWalletBalances } from './economyApi';

export interface PublicListing {
  id: string;
  sellerName: string;
  isMine: boolean;
  itemId: string;
  kind: 'material' | 'crafted';
  itemName: string;
  quantity: number;
  unitPriceCoins: number;
  totalPriceCoins: number;
  createdAt: number;
  expiresAt: number;
}

export interface SaleNotice {
  id: string;
  listingId: string;
  itemId: string;
  itemName: string;
  quantity: number;
  totalPriceCoins: number;
  buyerName: string;
  soldAt: number;
}

export interface ProfessionServerResult {
  ok: boolean;
  offline?: boolean;
  error?: string;
  message?: string;
  httpStatus?: number;
  seeded?: boolean;
  gained?: number;
  materialName?: string;
  gold?: number;
  duplicate?: boolean;
  listing?: PublicListing;
  professions?: ProfessionState;
  saleNotices?: SaleNotice[];
  dailyLimits?: {
    gathers: number;
    crafts: number;
    directSellGold: number;
    listingsCreated: number;
    activeListings: number;
  };
  serverDate?: string;
  serverBalances?: ServerWalletBalances;
}

export interface ListingsResult {
  ok: boolean;
  offline?: boolean;
  error?: string;
  message?: string;
  listings: PublicListing[];
  myListings: PublicListing[];
}

function makeIdempotencyKey(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function requestJson(
  playerId: string,
  path: string,
  init: { method: 'GET' | 'POST'; body?: Record<string, unknown> },
  retryOnUnauthorized = true
): Promise<{ status: number; data: Record<string, unknown> }> {
  const authHeaders = await getAuthHeaders(playerId);
  const res = await fetch(apiUrl(path), {
    method: init.method,
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (retryOnUnauthorized && (res.status === 401 || res.status === 403)) {
    const peek = (await res.clone().json().catch(() => ({}))) as { error?: unknown };
    if (isRetryableSessionAuthError(res.status, peek.error)) {
      invalidateServerSession(playerId);
      await ensureServerSession(playerId, true);
      return requestJson(playerId, path, init, false);
    }
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

const OFFLINE_MESSAGE =
  'Servidor acordando ou sem conexão. Nada foi aplicado — espera um pouco e tenta de novo.';

async function postProfession(
  playerId: string,
  path: string,
  body: Record<string, unknown>
): Promise<ProfessionServerResult> {
  try {
    const { status, data } = await requestJson(playerId, path, {
      method: 'POST',
      body: { playerId, ...body },
    });
    if (status >= 500 || (status === 404 && typeof data.error !== 'string')) {
      return { ok: false, offline: true, httpStatus: status, message: OFFLINE_MESSAGE };
    }
    return { ...(data as unknown as ProfessionServerResult), httpStatus: status };
  } catch {
    return { ok: false, offline: true, message: OFFLINE_MESSAGE };
  }
}

export const playerMarketApi = {
  /** Estado do servidor; na 1ª vez migra o estado do perfil (seed). */
  state(playerId: string, playerName: string, seed: ProfessionState) {
    return postProfession(playerId, '/api/professions/state', { playerName, seed });
  },

  gather(playerId: string, profession: ProfessionId) {
    return postProfession(playerId, '/api/professions/gather', {
      profession,
      idempotencyKey: makeIdempotencyKey('gather'),
    });
  },

  craft(playerId: string, recipeId: string) {
    return postProfession(playerId, '/api/professions/craft', {
      recipeId,
      idempotencyKey: makeIdempotencyKey('profcraft'),
    });
  },

  sellDirect(playerId: string, recipeId: string) {
    return postProfession(playerId, '/api/professions/sell-direct', {
      recipeId,
      idempotencyKey: makeIdempotencyKey('profsell'),
    });
  },

  useCrafted(playerId: string, recipeId: string) {
    return postProfession(playerId, '/api/professions/use', {
      recipeId,
      idempotencyKey: makeIdempotencyKey('profuse'),
    });
  },

  ackSaleNotices(playerId: string, noticeIds: string[]) {
    return postProfession(playerId, '/api/professions/sale-notices/ack', { noticeIds });
  },

  async listings(playerId: string, itemId?: string): Promise<ListingsResult> {
    try {
      const query = new URLSearchParams({ playerId });
      if (itemId) query.set('itemId', itemId);
      const { status, data } = await requestJson(
        playerId,
        `/api/player-market/listings?${query.toString()}`,
        { method: 'GET' }
      );
      if (status >= 500 || !data.ok) {
        return {
          ok: false,
          offline: status >= 500,
          error: typeof data.error === 'string' ? data.error : undefined,
          message:
            typeof data.message === 'string' ? data.message : OFFLINE_MESSAGE,
          listings: [],
          myListings: [],
        };
      }
      return {
        ok: true,
        listings: Array.isArray(data.listings) ? (data.listings as PublicListing[]) : [],
        myListings: Array.isArray(data.myListings)
          ? (data.myListings as PublicListing[])
          : [],
      };
    } catch {
      return { ok: false, offline: true, message: OFFLINE_MESSAGE, listings: [], myListings: [] };
    }
  },

  createListing(
    playerId: string,
    itemId: string,
    quantity: number,
    unitPriceCoins: number
  ) {
    return postProfession(playerId, '/api/player-market/listings', {
      itemId,
      quantity,
      unitPriceCoins,
      idempotencyKey: makeIdempotencyKey('listing'),
    });
  },

  buyListing(playerId: string, listingId: string) {
    return postProfession(playerId, '/api/player-market/buy', {
      listingId,
      idempotencyKey: makeIdempotencyKey('pmbuy'),
    });
  },

  cancelListing(playerId: string, listingId: string) {
    return postProfession(playerId, '/api/player-market/cancel', {
      listingId,
      idempotencyKey: makeIdempotencyKey('pmcancel'),
    });
  },
};
