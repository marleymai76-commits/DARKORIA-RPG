/**
 * Mercado entre jogadores + profissões autoritativas no servidor.
 *
 * Por que aqui: anunciar/comprar mexe em item e ouro de DUAS contas.
 * Se o estoque ficasse só no perfil do cliente, daria para anunciar
 * item que não existe e duplicar ouro. Então:
 * - O estoque de profissões (materiais/fabricados/XP/limites do dia)
 *   vive neste ledger do servidor, persistido no snapshot autoritativo
 *   (Postgres). O perfil do jogador guarda só um espelho.
 * - Ao anunciar, o item sai do estoque do vendedor e fica em custódia
 *   no anúncio. Cancelar/expirar devolve; vender entrega ao comprador.
 * - Na compra, o ouro sai da carteira do servidor do comprador e entra
 *   na do vendedor na mesma operação síncrona (sem await no meio), mesmo
 *   com o vendedor offline — ele vê o ouro e o aviso ao entrar.
 * - Idempotência: repetir a criação com a mesma chave devolve o anúncio
 *   já criado (sem tirar item de novo); repetir a compra do anúncio que
 *   você já comprou devolve sucesso sem cobrar de novo; idem cancelar.
 * - Limites diários (coletar/fabricar/vender direto/anunciar) valem aqui,
 *   no servidor, com reset à meia-noite de Brasília.
 *
 * Migração: na primeira abertura da tela, o cliente manda o estado que
 * tinha no perfil como semente (seed), com tetos sãos; depois disso o
 * servidor é a fonte da verdade e a semente é ignorada — mesmo padrão
 * da carteira de economia (hydrate seed-only).
 */

import {
  MARKET_ITEM_MAP,
  MARKET_LISTING_TTL_MS,
  PROFESSION_DAILY_LIMITS,
  RECIPES,
  addProfessionItem,
  consumeCrafted,
  craftRecipe,
  createDefaultProfessionState,
  emptyProfessionDaily,
  ensureProfessionDaily,
  gatherMaterial,
  normalizeProfessionState,
  professionDateKey,
  professionItemCount,
  sellCrafted,
  type ProfessionId,
  type ProfessionState,
} from '../data/professions.ts';

export interface MarketWallet {
  coins: number;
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

export interface ProfessionRecord {
  playerId: string;
  sellerName: string;
  state: ProfessionState;
  seededAt: number;
  saleNotices: SaleNotice[];
}

export type ListingStatus = 'active' | 'sold' | 'cancelled' | 'expired';

export interface PlayerMarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  itemId: string;
  kind: 'material' | 'crafted';
  itemName: string;
  quantity: number;
  unitPriceCoins: number;
  totalPriceCoins: number;
  status: ListingStatus;
  createdAt: number;
  expiresAt: number;
  idempotencyKey: string;
  buyerId?: string;
  buyerName?: string;
  soldAt?: number;
}

export type MarketResult<T> =
  | ({ ok: true } & T)
  | { ok: false; status: number; error: string; message: string };

function fail<T>(status: number, error: string, message: string): MarketResult<T> {
  return { ok: false, status, error, message };
}

export function sanitizeSellerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Jogador';
  const clean = raw.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 24);
  return clean || 'Jogador';
}

const SEED_CAPS = {
  xpPerProfession: 20_000,
  materialPerItem: 300,
  craftedPerItem: 30,
  soldCount: 100_000,
  goldEarned: 10_000_000,
} as const;

function seedState(raw: unknown, dateKey: string): ProfessionState {
  const normalized = normalizeProfessionState(raw);
  const materials: Record<string, number> = {};
  const crafted: Record<string, number> = {};
  for (const def of Object.values(MARKET_ITEM_MAP)) {
    if (def.kind === 'material') {
      const qty = Math.min(SEED_CAPS.materialPerItem, normalized.materials[def.id] ?? 0);
      if (qty > 0) materials[def.id] = qty;
    } else {
      const qty = Math.min(SEED_CAPS.craftedPerItem, normalized.crafted[def.id] ?? 0);
      if (qty > 0) crafted[def.id] = qty;
    }
  }
  return {
    xp: {
      ferreiro: Math.min(SEED_CAPS.xpPerProfession, normalized.xp.ferreiro),
      alquimista: Math.min(SEED_CAPS.xpPerProfession, normalized.xp.alquimista),
      cacador: Math.min(SEED_CAPS.xpPerProfession, normalized.xp.cacador),
    },
    materials,
    crafted,
    soldCount: Math.min(SEED_CAPS.soldCount, normalized.soldCount),
    goldEarned: Math.min(SEED_CAPS.goldEarned, normalized.goldEarned),
    lastGatherAt: normalized.lastGatherAt,
    // O dia começa zerado na migração: os tetos valem daqui para frente.
    daily: emptyProfessionDaily(dateKey),
  };
}

let listingSeq = 0;
function newListingId(nowMs: number): string {
  listingSeq = (listingSeq + 1) % 1_000_000;
  return `lst_${nowMs.toString(36)}_${listingSeq.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export class PlayerMarketStore {
  readonly professions = new Map<string, ProfessionRecord>();
  readonly listings = new Map<string, PlayerMarketListing>();

  /** Primeira vez: cria a partir da semente do perfil (com tetos). Depois: ignora a semente. */
  seedOrGet(
    playerId: string,
    sellerName: unknown,
    seedRaw: unknown,
    nowMs: number = Date.now()
  ): { record: ProfessionRecord; seeded: boolean } {
    const existing = this.professions.get(playerId);
    if (existing) {
      existing.sellerName = sanitizeSellerName(sellerName ?? existing.sellerName);
      this.touchDaily(existing, nowMs);
      return { record: existing, seeded: false };
    }
    const record: ProfessionRecord = {
      playerId,
      sellerName: sanitizeSellerName(sellerName),
      state: seedState(seedRaw, professionDateKey(nowMs)),
      seededAt: nowMs,
      saleNotices: [],
    };
    this.professions.set(playerId, record);
    return { record, seeded: true };
  }

  /**
   * Concede materiais de profissão (ex.: calendário de login de 7 dias).
   * Só concede se o registro já existe no servidor; se ainda não existe,
   * retorna null e o espelho do perfil vira a semente na 1ª abertura.
   */
  grantMaterials(
    playerId: string,
    materials: Record<string, number>,
    nowMs: number = Date.now()
  ): ProfessionState | null {
    const record = this.professions.get(playerId);
    if (!record) return null;
    this.touchDaily(record, nowMs);
    const next = { ...record.state.materials };
    for (const [id, qty] of Object.entries(materials)) {
      const amount = Math.max(0, Math.floor(qty) || 0);
      if (amount > 0) next[id] = (next[id] ?? 0) + amount;
    }
    record.state = { ...record.state, materials: next };
    return record.state;
  }

  getOrCreate(playerId: string, nowMs: number = Date.now()): ProfessionRecord {
    let record = this.professions.get(playerId);
    if (!record) {
      record = {
        playerId,
        sellerName: 'Jogador',
        state: ensureProfessionDaily(
          createDefaultProfessionState(),
          professionDateKey(nowMs)
        ),
        seededAt: nowMs,
        saleNotices: [],
      };
      this.professions.set(playerId, record);
    }
    this.touchDaily(record, nowMs);
    return record;
  }

  private touchDaily(record: ProfessionRecord, nowMs: number): void {
    record.state = ensureProfessionDaily(record.state, professionDateKey(nowMs));
  }

  gather(
    playerId: string,
    profession: ProfessionId,
    nowMs: number = Date.now(),
    roll: () => number = Math.random
  ): MarketResult<{ record: ProfessionRecord; gained: number; materialName: string }> {
    const record = this.getOrCreate(playerId, nowMs);
    const res = gatherMaterial(record.state, profession, roll, professionDateKey(nowMs));
    record.state = res.state;
    if (!res.ok) return fail(400, 'daily_limit_gather', res.reason ?? 'Limite de hoje atingido.');
    return { ok: true, record, gained: res.gained, materialName: res.materialName };
  }

  craft(
    playerId: string,
    recipeId: string,
    nowMs: number = Date.now()
  ): MarketResult<{ record: ProfessionRecord }> {
    const record = this.getOrCreate(playerId, nowMs);
    const res = craftRecipe(record.state, recipeId, professionDateKey(nowMs));
    record.state = res.state;
    if (!res.ok) return fail(400, 'craft_failed', res.reason ?? 'Não deu para fabricar.');
    return { ok: true, record };
  }

  /** Venda direta (NPC): credita a carteira do servidor, com teto diário. */
  sellDirect(
    playerId: string,
    recipeId: string,
    wallet: MarketWallet,
    nowMs: number = Date.now()
  ): MarketResult<{ record: ProfessionRecord; gold: number }> {
    const record = this.getOrCreate(playerId, nowMs);
    const res = sellCrafted(record.state, recipeId, professionDateKey(nowMs));
    record.state = res.state;
    if (!res.ok) return fail(400, 'sell_failed', res.reason ?? 'Não deu para vender.');
    wallet.coins += res.gold;
    return { ok: true, record, gold: res.gold };
  }

  /** Usar item fabricado (equipar/consumir): consome do estoque do servidor. */
  useCrafted(
    playerId: string,
    recipeId: string,
    nowMs: number = Date.now()
  ): MarketResult<{ record: ProfessionRecord }> {
    const record = this.getOrCreate(playerId, nowMs);
    if (!RECIPES.some((r) => r.id === recipeId)) {
      return fail(404, 'item_not_found', 'Item não encontrado.');
    }
    const res = consumeCrafted(record.state, recipeId);
    record.state = res.state;
    if (!res.ok) return fail(400, 'use_failed', res.reason ?? 'Você não tem esse item.');
    return { ok: true, record };
  }

  /** Expira anúncios vencidos devolvendo o item ao vendedor. */
  expireListings(nowMs: number = Date.now()): number {
    let expired = 0;
    for (const listing of this.listings.values()) {
      if (listing.status === 'active' && listing.expiresAt <= nowMs) {
        listing.status = 'expired';
        const seller = this.getOrCreate(listing.sellerId, nowMs);
        seller.state = addProfessionItem(seller.state, listing.itemId, listing.quantity);
        expired += 1;
      }
    }
    if (expired > 0) this.pruneListings(nowMs);
    return expired;
  }

  private pruneListings(nowMs: number): void {
    const cutoff = nowMs - 30 * 24 * 60 * 60 * 1000;
    const terminal = [...this.listings.values()]
      .filter((l) => l.status !== 'active')
      .sort((a, b) => b.createdAt - a.createdAt);
    terminal.forEach((listing, idx) => {
      if (listing.createdAt < cutoff || idx >= 2000) {
        this.listings.delete(listing.id);
      }
    });
  }

  activeListings(nowMs: number = Date.now()): PlayerMarketListing[] {
    this.expireListings(nowMs);
    return [...this.listings.values()]
      .filter((l) => l.status === 'active')
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  myActiveListings(playerId: string, nowMs: number = Date.now()): PlayerMarketListing[] {
    return this.activeListings(nowMs).filter((l) => l.sellerId === playerId);
  }

  createListing(params: {
    playerId: string;
    itemId: string;
    quantity: unknown;
    unitPriceCoins: unknown;
    idempotencyKey: string;
    nowMs?: number;
  }): MarketResult<{ record: ProfessionRecord; listing: PlayerMarketListing; duplicate: boolean }> {
    const nowMs = params.nowMs ?? Date.now();
    const record = this.getOrCreate(params.playerId, nowMs);

    // Idempotência: mesma chave do mesmo vendedor = mesmo anúncio.
    for (const listing of this.listings.values()) {
      if (
        listing.sellerId === params.playerId &&
        listing.idempotencyKey === params.idempotencyKey
      ) {
        return { ok: true, record, listing, duplicate: true };
      }
    }

    const def = MARKET_ITEM_MAP[params.itemId];
    if (!def) return fail(404, 'item_not_found', 'Esse item não pode ser anunciado.');

    const quantity = Math.floor(Number(params.quantity));
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > def.maxQuantityPerListing) {
      return fail(
        400,
        'invalid_quantity',
        `Quantidade inválida: anuncie de 1 a ${def.maxQuantityPerListing} por anúncio.`
      );
    }
    const unitPrice = Math.floor(Number(params.unitPriceCoins));
    if (
      !Number.isInteger(unitPrice) ||
      unitPrice < def.minUnitPriceCoins ||
      unitPrice > def.maxUnitPriceCoins
    ) {
      return fail(
        400,
        'invalid_price',
        `Preço por unidade fora do limite: de ${def.minUnitPriceCoins} a ${def.maxUnitPriceCoins} de ouro para ${def.name}.`
      );
    }

    this.expireListings(nowMs);
    const mineActive = [...this.listings.values()].filter(
      (l) => l.sellerId === params.playerId && l.status === 'active'
    ).length;
    if (mineActive >= PROFESSION_DAILY_LIMITS.activeListings) {
      return fail(
        400,
        'too_many_listings',
        `Você já tem ${PROFESSION_DAILY_LIMITS.activeListings} anúncios ativos. Cancele um ou espere vender.`
      );
    }
    if (record.state.daily.listingsCreated >= PROFESSION_DAILY_LIMITS.listingsCreated) {
      return fail(
        400,
        'daily_limit_listings',
        `Limite de hoje atingido: ${PROFESSION_DAILY_LIMITS.listingsCreated} anúncios criados por dia. Volta amanhã.`
      );
    }
    if (professionItemCount(record.state, def.id) < quantity) {
      return fail(400, 'insufficient_item', `Você não tem ${quantity}x ${def.name} para anunciar.`);
    }

    // Custódia: o item sai do estoque e fica preso no anúncio.
    record.state = addProfessionItem(record.state, def.id, -quantity);
    record.state = {
      ...record.state,
      daily: {
        ...record.state.daily,
        listingsCreated: record.state.daily.listingsCreated + 1,
      },
    };
    const listing: PlayerMarketListing = {
      id: newListingId(nowMs),
      sellerId: params.playerId,
      sellerName: record.sellerName,
      itemId: def.id,
      kind: def.kind,
      itemName: def.name,
      quantity,
      unitPriceCoins: unitPrice,
      totalPriceCoins: unitPrice * quantity,
      status: 'active',
      createdAt: nowMs,
      expiresAt: nowMs + MARKET_LISTING_TTL_MS,
      idempotencyKey: params.idempotencyKey,
    };
    this.listings.set(listing.id, listing);
    return { ok: true, record, listing, duplicate: false };
  }

  buyListing(params: {
    buyerId: string;
    listingId: string;
    buyerWallet: MarketWallet;
    sellerWalletFor: (sellerId: string) => MarketWallet;
    nowMs?: number;
  }): MarketResult<{
    buyerRecord: ProfessionRecord;
    listing: PlayerMarketListing;
    duplicate: boolean;
  }> {
    const nowMs = params.nowMs ?? Date.now();
    const buyerRecord = this.getOrCreate(params.buyerId, nowMs);
    const listing = this.listings.get(params.listingId);
    if (!listing) return fail(404, 'listing_not_found', 'Esse anúncio não existe mais.');

    // Idempotência: já comprou este anúncio = sucesso sem cobrar de novo.
    if (listing.status === 'sold' && listing.buyerId === params.buyerId) {
      return { ok: true, buyerRecord, listing, duplicate: true };
    }
    if (listing.status !== 'active') {
      return fail(409, 'listing_unavailable', 'Esse anúncio já saiu (vendido, cancelado ou expirado). Atualize a lista.');
    }
    if (listing.expiresAt <= nowMs) {
      this.expireListings(nowMs);
      return fail(409, 'listing_expired', 'Esse anúncio expirou e o item voltou para o vendedor. Atualize a lista.');
    }
    if (listing.sellerId === params.buyerId) {
      return fail(403, 'own_listing', 'Você não pode comprar o seu próprio anúncio.');
    }
    if (params.buyerWallet.coins < listing.totalPriceCoins) {
      return fail(
        400,
        'insufficient_funds',
        `Ouro insuficiente: precisa de ${listing.totalPriceCoins} e você tem ${params.buyerWallet.coins}.`
      );
    }

    // Operação única e síncrona: ouro e item trocam de dono juntos.
    const sellerWallet = params.sellerWalletFor(listing.sellerId);
    params.buyerWallet.coins -= listing.totalPriceCoins;
    sellerWallet.coins += listing.totalPriceCoins;
    buyerRecord.state = addProfessionItem(buyerRecord.state, listing.itemId, listing.quantity);
    listing.status = 'sold';
    listing.buyerId = params.buyerId;
    listing.buyerName = buyerRecord.sellerName;
    listing.soldAt = nowMs;

    const sellerRecord = this.getOrCreate(listing.sellerId, nowMs);
    sellerRecord.state = {
      ...sellerRecord.state,
      soldCount: sellerRecord.state.soldCount + 1,
      goldEarned: sellerRecord.state.goldEarned + listing.totalPriceCoins,
    };
    sellerRecord.saleNotices = [
      {
        id: `sale_${listing.id}`,
        listingId: listing.id,
        itemId: listing.itemId,
        itemName: listing.itemName,
        quantity: listing.quantity,
        totalPriceCoins: listing.totalPriceCoins,
        buyerName: buyerRecord.sellerName,
        soldAt: nowMs,
      },
      ...sellerRecord.saleNotices,
    ].slice(0, 20);

    return { ok: true, buyerRecord, listing, duplicate: false };
  }

  cancelListing(params: {
    playerId: string;
    listingId: string;
    nowMs?: number;
  }): MarketResult<{ record: ProfessionRecord; listing: PlayerMarketListing; duplicate: boolean }> {
    const nowMs = params.nowMs ?? Date.now();
    const record = this.getOrCreate(params.playerId, nowMs);
    const listing = this.listings.get(params.listingId);
    if (!listing) return fail(404, 'listing_not_found', 'Esse anúncio não existe mais.');
    if (listing.sellerId !== params.playerId) {
      return fail(403, 'not_your_listing', 'Esse anúncio não é seu.');
    }
    if (listing.status === 'cancelled' || listing.status === 'expired') {
      // Item já voltou na primeira vez; repetir não devolve em dobro.
      return { ok: true, record, listing, duplicate: true };
    }
    if (listing.status === 'sold') {
      return fail(409, 'listing_sold', 'Esse anúncio já foi vendido.');
    }
    listing.status = 'cancelled';
    record.state = addProfessionItem(record.state, listing.itemId, listing.quantity);
    return { ok: true, record, listing, duplicate: false };
  }

  ackSaleNotices(playerId: string, noticeIds: string[]): ProfessionRecord {
    const record = this.getOrCreate(playerId);
    const ids = new Set(noticeIds);
    record.saleNotices = record.saleNotices.filter((n) => !ids.has(n.id));
    return record;
  }

  serialize() {
    return {
      professions: Object.fromEntries(
        [...this.professions.entries()].map(([playerId, r]) => [
          playerId,
          {
            playerId: r.playerId,
            sellerName: r.sellerName,
            state: r.state,
            seededAt: r.seededAt,
            saleNotices: r.saleNotices.slice(0, 20),
          },
        ])
      ),
      listings: [...this.listings.values()],
    };
  }

  private parseSnapshot(raw: unknown): {
    professions: Map<string, ProfessionRecord>;
    listings: Map<string, PlayerMarketListing>;
  } {
    const professions = new Map<string, ProfessionRecord>();
    const listings = new Map<string, PlayerMarketListing>();
    if (!raw || typeof raw !== 'object') return { professions, listings };
    const data = raw as { professions?: unknown; listings?: unknown };
    if (data.professions && typeof data.professions === 'object') {
      for (const [playerId, value] of Object.entries(
        data.professions as Record<string, Record<string, unknown>>
      )) {
        if (!value || typeof value !== 'object') continue;
        professions.set(playerId, {
          playerId,
          sellerName: sanitizeSellerName(value.sellerName),
          state: normalizeProfessionState(value.state),
          seededAt: Math.max(0, Math.floor(Number(value.seededAt) || 0)),
          saleNotices: Array.isArray(value.saleNotices)
            ? (value.saleNotices.filter(
                (n): n is SaleNotice =>
                  Boolean(n) &&
                  typeof (n as SaleNotice).id === 'string' &&
                  typeof (n as SaleNotice).itemName === 'string'
              ) as SaleNotice[]).slice(0, 20)
            : [],
        });
      }
    }
    if (Array.isArray(data.listings)) {
      for (const value of data.listings as PlayerMarketListing[]) {
        if (
          value &&
          typeof value.id === 'string' &&
          typeof value.sellerId === 'string' &&
          MARKET_ITEM_MAP[value.itemId] &&
          ['active', 'sold', 'cancelled', 'expired'].includes(value.status)
        ) {
          listings.set(value.id, {
            ...value,
            quantity: Math.max(1, Math.floor(Number(value.quantity) || 1)),
            unitPriceCoins: Math.max(1, Math.floor(Number(value.unitPriceCoins) || 1)),
            totalPriceCoins: Math.max(1, Math.floor(Number(value.totalPriceCoins) || 1)),
          });
        }
      }
    }
    return { professions, listings };
  }

  loadSnapshot(raw: unknown): void {
    const parsed = this.parseSnapshot(raw);
    this.professions.clear();
    this.listings.clear();
    for (const [playerId, record] of parsed.professions) {
      this.professions.set(playerId, record);
    }
    for (const [id, listing] of parsed.listings) {
      this.listings.set(id, listing);
    }
  }

  /**
   * Mescla de boot (A1): snapshot velho não apaga profissão/anúncio do
   * novo, e anúncio em estado final (vendido/cancelado/expirado) nunca
   * volta a ficar ativo por causa do outro lado.
   */
  mergeSnapshot(raw: unknown, incomingAuthoritative: boolean): void {
    const parsed = this.parseSnapshot(raw);
    for (const [playerId, incoming] of parsed.professions) {
      const existing = this.professions.get(playerId);
      if (!existing) {
        this.professions.set(playerId, incoming);
        continue;
      }
      const noticesById = new Map<string, SaleNotice>();
      for (const notice of [...existing.saleNotices, ...incoming.saleNotices]) {
        if (!noticesById.has(notice.id)) noticesById.set(notice.id, notice);
      }
      const base = incomingAuthoritative ? incoming : existing;
      this.professions.set(playerId, {
        ...base,
        seededAt:
          existing.seededAt > 0 && incoming.seededAt > 0
            ? Math.min(existing.seededAt, incoming.seededAt)
            : Math.max(existing.seededAt, incoming.seededAt),
        saleNotices: Array.from(noticesById.values())
          .sort((a, b) => (b.soldAt ?? 0) - (a.soldAt ?? 0))
          .slice(0, 20),
      });
    }
    for (const [id, incoming] of parsed.listings) {
      const existing = this.listings.get(id);
      if (!existing) {
        this.listings.set(id, incoming);
        continue;
      }
      const existingTerminal = existing.status !== 'active';
      const incomingTerminal = incoming.status !== 'active';
      if (existingTerminal && !incomingTerminal) continue;
      if (incomingTerminal && !existingTerminal) {
        this.listings.set(id, incoming);
        continue;
      }
      if (incomingAuthoritative) this.listings.set(id, incoming);
    }
  }
}

/** Visão pública do anúncio (sem expor o playerId do vendedor). */
export function publicListing(listing: PlayerMarketListing, viewerId: string) {
  return {
    id: listing.id,
    sellerName: listing.sellerName,
    isMine: listing.sellerId === viewerId,
    itemId: listing.itemId,
    kind: listing.kind,
    itemName: listing.itemName,
    quantity: listing.quantity,
    unitPriceCoins: listing.unitPriceCoins,
    totalPriceCoins: listing.totalPriceCoins,
    createdAt: listing.createdAt,
    expiresAt: listing.expiresAt,
  };
}
