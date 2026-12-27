import { describe, expect, it } from 'vitest';
import {
  PROFESSION_DAILY_LIMITS,
  createDefaultProfessionState,
  professionDateKey,
} from '../data/professions';
import { PlayerMarketStore } from '../server/playerMarket.ts';

// Meio-dia em Brasília (UTC-3): longe da virada do dia nos testes.
const NOW = Date.parse('2026-12-27T15:00:00.000Z');
const NEXT_DAY = NOW + 24 * 60 * 60 * 1000;

function seededStore() {
  const store = new PlayerMarketStore();
  const sellerSeed = {
    ...createDefaultProfessionState(),
    materials: { minerio_sombrio: 30, erva_lunar: 10 },
    crafted: { lamina_forjada: 3, pocao_vida: 2 },
  };
  store.seedOrGet('vendedor1', 'Vendedor', sellerSeed, NOW);
  store.seedOrGet('comprador1', 'Comprador', createDefaultProfessionState(), NOW);
  return store;
}

describe('mercado entre jogadores (servidor)', () => {
  it('anuncia em custódia, outro compra, ouro e item trocam de dono', () => {
    const store = seededStore();
    const created = store.createListing({
      playerId: 'vendedor1',
      itemId: 'lamina_forjada',
      quantity: 2,
      unitPriceCoins: 150,
      idempotencyKey: 'listing-key-1',
      nowMs: NOW,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    // Custódia: saiu do estoque do vendedor.
    expect(created.record.state.crafted.lamina_forjada).toBe(1);

    const buyerWallet = { coins: 1000 };
    const sellerWallet = { coins: 500 };
    const bought = store.buyListing({
      buyerId: 'comprador1',
      listingId: created.listing.id,
      buyerWallet,
      sellerWalletFor: () => sellerWallet,
      nowMs: NOW + 1000,
    });
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(buyerWallet.coins).toBe(700);
    expect(sellerWallet.coins).toBe(800);
    expect(bought.buyerRecord.state.crafted.lamina_forjada).toBe(2);
    expect(bought.listing.status).toBe('sold');
    // Aviso para o vendedor ver ao entrar (mesmo offline na venda).
    const seller = store.getOrCreate('vendedor1', NOW);
    expect(seller.saleNotices).toHaveLength(1);
    expect(seller.saleNotices[0].totalPriceCoins).toBe(300);
    // Anúncio vendido sai da lista.
    expect(store.activeListings(NOW)).toHaveLength(0);
  });

  it('não compra o próprio anúncio, nem sem ouro, nem anúncio vendido', () => {
    const store = seededStore();
    const created = store.createListing({
      playerId: 'vendedor1',
      itemId: 'pocao_vida',
      quantity: 1,
      unitPriceCoins: 80,
      idempotencyKey: 'listing-key-2',
      nowMs: NOW,
    });
    if (!created.ok) throw new Error('setup');
    const own = store.buyListing({
      buyerId: 'vendedor1',
      listingId: created.listing.id,
      buyerWallet: { coins: 9999 },
      sellerWalletFor: () => ({ coins: 0 }),
      nowMs: NOW,
    });
    expect(own.ok).toBe(false);
    if (!own.ok) expect(own.error).toBe('own_listing');

    const poorWallet = { coins: 10 };
    const poor = store.buyListing({
      buyerId: 'comprador1',
      listingId: created.listing.id,
      buyerWallet: poorWallet,
      sellerWalletFor: () => ({ coins: 0 }),
      nowMs: NOW,
    });
    expect(poor.ok).toBe(false);
    expect(poorWallet.coins).toBe(10);

    const sellerWallet = { coins: 0 };
    const ok = store.buyListing({
      buyerId: 'comprador1',
      listingId: created.listing.id,
      buyerWallet: { coins: 500 },
      sellerWalletFor: () => sellerWallet,
      nowMs: NOW,
    });
    expect(ok.ok).toBe(true);
    store.seedOrGet('terceiro1', 'Terceiro', createDefaultProfessionState(), NOW);
    const late = store.buyListing({
      buyerId: 'terceiro1',
      listingId: created.listing.id,
      buyerWallet: { coins: 500 },
      sellerWalletFor: () => sellerWallet,
      nowMs: NOW,
    });
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.error).toBe('listing_unavailable');
  });

  it('idempotência: repetir criar/comprar/cancelar não duplica item nem ouro', () => {
    const store = seededStore();
    const first = store.createListing({
      playerId: 'vendedor1',
      itemId: 'minerio_sombrio',
      quantity: 10,
      unitPriceCoins: 25,
      idempotencyKey: 'mesma-chave',
      nowMs: NOW,
    });
    const again = store.createListing({
      playerId: 'vendedor1',
      itemId: 'minerio_sombrio',
      quantity: 10,
      unitPriceCoins: 25,
      idempotencyKey: 'mesma-chave',
      nowMs: NOW,
    });
    if (!first.ok || !again.ok) throw new Error('setup');
    expect(again.duplicate).toBe(true);
    expect(again.listing.id).toBe(first.listing.id);
    expect(again.record.state.materials.minerio_sombrio).toBe(20);

    const buyerWallet = { coins: 1000 };
    const sellerWallet = { coins: 0 };
    const buy = () =>
      store.buyListing({
        buyerId: 'comprador1',
        listingId: first.listing.id,
        buyerWallet,
        sellerWalletFor: () => sellerWallet,
        nowMs: NOW,
      });
    expect(buy().ok).toBe(true);
    const rebuy = buy();
    expect(rebuy.ok).toBe(true);
    if (rebuy.ok) expect(rebuy.duplicate).toBe(true);
    expect(buyerWallet.coins).toBe(750);
    expect(sellerWallet.coins).toBe(250);
    expect(store.getOrCreate('comprador1', NOW).state.materials.minerio_sombrio).toBe(10);

    const created2 = store.createListing({
      playerId: 'vendedor1',
      itemId: 'erva_lunar',
      quantity: 4,
      unitPriceCoins: 30,
      idempotencyKey: 'outra-chave',
      nowMs: NOW,
    });
    if (!created2.ok) throw new Error('setup');
    const cancel = () =>
      store.cancelListing({ playerId: 'vendedor1', listingId: created2.listing.id, nowMs: NOW });
    expect(cancel().ok).toBe(true);
    const recancel = cancel();
    expect(recancel.ok).toBe(true);
    if (recancel.ok) expect(recancel.duplicate).toBe(true);
    // Devolveu uma vez só.
    expect(store.getOrCreate('vendedor1', NOW).state.materials.erva_lunar).toBe(10);
  });

  it('valida preço, quantidade, estoque e limite de anúncios ativos', () => {
    const store = seededStore();
    const base = { playerId: 'vendedor1', nowMs: NOW };
    expect(
      store.createListing({ ...base, itemId: 'lamina_forjada', quantity: 1, unitPriceCoins: 1, idempotencyKey: 'k-preco-baixo' }).ok
    ).toBe(false);
    expect(
      store.createListing({ ...base, itemId: 'lamina_forjada', quantity: 1, unitPriceCoins: 999999, idempotencyKey: 'k-preco-alto' }).ok
    ).toBe(false);
    expect(
      store.createListing({ ...base, itemId: 'lamina_forjada', quantity: 99, unitPriceCoins: 100, idempotencyKey: 'k-qtd' }).ok
    ).toBe(false);
    expect(
      store.createListing({ ...base, itemId: 'sela_dragao', quantity: 1, unitPriceCoins: 300, idempotencyKey: 'k-sem-estoque' }).ok
    ).toBe(false);
    expect(
      store.createListing({ ...base, itemId: 'item_inventado', quantity: 1, unitPriceCoins: 100, idempotencyKey: 'k-inventado' }).ok
    ).toBe(false);
    // Nada saiu do estoque nas tentativas inválidas.
    expect(store.getOrCreate('vendedor1', NOW).state.crafted.lamina_forjada).toBe(3);

    for (let i = 0; i < PROFESSION_DAILY_LIMITS.activeListings; i += 1) {
      const res = store.createListing({
        ...base,
        itemId: 'minerio_sombrio',
        quantity: 1,
        unitPriceCoins: 20,
        idempotencyKey: `k-ativo-${i}`,
      });
      expect(res.ok).toBe(true);
    }
    const extra = store.createListing({
      ...base,
      itemId: 'minerio_sombrio',
      quantity: 1,
      unitPriceCoins: 20,
      idempotencyKey: 'k-ativo-extra',
    });
    expect(extra.ok).toBe(false);
    if (!extra.ok) expect(extra.error).toBe('too_many_listings');
  });

  it('anúncio expirado devolve o item ao vendedor', () => {
    const store = seededStore();
    const created = store.createListing({
      playerId: 'vendedor1',
      itemId: 'pocao_vida',
      quantity: 2,
      unitPriceCoins: 60,
      idempotencyKey: 'k-expira',
      nowMs: NOW,
    });
    if (!created.ok) throw new Error('setup');
    expect(store.getOrCreate('vendedor1', NOW).state.crafted.pocao_vida).toBe(0);
    const afterTtl = NOW + 8 * 24 * 60 * 60 * 1000;
    expect(store.activeListings(afterTtl)).toHaveLength(0);
    expect(store.getOrCreate('vendedor1', afterTtl).state.crafted.pocao_vida).toBe(2);
  });

  it('semente da migração tem tetos e só vale na primeira vez', () => {
    const store = new PlayerMarketStore();
    const cheatSeed = {
      xp: { ferreiro: 999999, alquimista: 0, cacador: 0 },
      materials: { minerio_sombrio: 999999, item_inventado: 50 },
      crafted: { sela_dragao: 9999 },
      soldCount: 999999,
      goldEarned: 999999999,
    };
    const first = store.seedOrGet('jogador1', 'Jogador', cheatSeed, NOW);
    expect(first.seeded).toBe(true);
    expect(first.record.state.materials.minerio_sombrio).toBe(300);
    expect(first.record.state.materials.item_inventado).toBeUndefined();
    expect(first.record.state.crafted.sela_dragao).toBe(30);
    expect(first.record.state.xp.ferreiro).toBe(20000);
    const second = store.seedOrGet('jogador1', 'Jogador', cheatSeed, NOW);
    expect(second.seeded).toBe(false);
    expect(second.record.state.materials.minerio_sombrio).toBe(300);
  });

  it('snapshot serializa e recarrega anúncios e estoque', () => {
    const store = seededStore();
    const created = store.createListing({
      playerId: 'vendedor1',
      itemId: 'lamina_forjada',
      quantity: 1,
      unitPriceCoins: 120,
      idempotencyKey: 'k-snapshot',
      nowMs: NOW,
    });
    if (!created.ok) throw new Error('setup');
    const restored = new PlayerMarketStore();
    restored.loadSnapshot(JSON.parse(JSON.stringify(store.serialize())));
    expect(restored.activeListings(NOW)).toHaveLength(1);
    expect(restored.getOrCreate('vendedor1', NOW).state.crafted.lamina_forjada).toBe(2);
  });
});

describe('limites diários das profissões (servidor)', () => {
  it('coletar, fabricar e vender direto param no teto e voltam no dia seguinte', () => {
    const store = new PlayerMarketStore();
    store.seedOrGet('farm1', 'Farm', createDefaultProfessionState(), NOW);

    for (let i = 0; i < PROFESSION_DAILY_LIMITS.gathers; i += 1) {
      expect(store.gather('farm1', 'ferreiro', NOW, () => 0).ok).toBe(true);
    }
    const blockedGather = store.gather('farm1', 'ferreiro', NOW, () => 0);
    expect(blockedGather.ok).toBe(false);
    expect(store.gather('farm1', 'ferreiro', NEXT_DAY, () => 0).ok).toBe(true);

    const crafter = new PlayerMarketStore();
    crafter.seedOrGet(
      'farm2',
      'Farm2',
      { ...createDefaultProfessionState(), materials: { erva_lunar: 300 } },
      NOW
    );
    for (let i = 0; i < PROFESSION_DAILY_LIMITS.crafts; i += 1) {
      expect(crafter.craft('farm2', 'pocao_vida', NOW).ok).toBe(true);
    }
    expect(crafter.craft('farm2', 'pocao_vida', NOW).ok).toBe(false);
    expect(crafter.craft('farm2', 'pocao_vida', NEXT_DAY).ok).toBe(true);

    const seller = new PlayerMarketStore();
    seller.seedOrGet(
      'farm3',
      'Farm3',
      {
        ...createDefaultProfessionState(),
        xp: { ferreiro: 500, alquimista: 0, cacador: 500 },
        crafted: { sela_dragao: 30 },
      },
      NOW
    );
    const wallet = { coins: 0 };
    let sold = 0;
    for (;;) {
      const res = seller.sellDirect('farm3', 'sela_dragao', wallet, NOW);
      if (!res.ok) break;
      sold += 1;
    }
    // 9 x 320 = 2880 <= 3000; a 10ª passaria do teto.
    expect(sold).toBe(9);
    expect(wallet.coins).toBe(2880);
    expect(seller.sellDirect('farm3', 'sela_dragao', wallet, NEXT_DAY).ok).toBe(true);
    expect(wallet.coins).toBe(3200);
  });

  it('data do limite é a de Brasília', () => {
    // 2026-12-28T02:00Z ainda é 27/12 às 23h em Brasília.
    expect(professionDateKey(Date.parse('2026-12-28T02:00:00.000Z'))).toBe('2026-12-27');
    expect(professionDateKey(Date.parse('2026-12-28T03:00:00.000Z'))).toBe('2026-12-28');
  });
});
