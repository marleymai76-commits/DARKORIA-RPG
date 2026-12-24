import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_DIAMOND_PACKS,
  DEFAULT_PREMIUM_PRODUCTS,
  isAllowedPremiumProduct,
} from '../data/premiumEconomy';
import {
  registerPremiumEconomyRoutes,
  type WalletLike,
} from '../server/premiumEconomyRoutes';
import { createDefaultProfile, normalizeProfile } from '../services/storage';

// Admin de teste só pela env (sem e-mail hardcoded no código).
process.env.DARKORIA_ADMIN_EMAILS = 'admin-teste@darkoria.example';

const servers: http.Server[] = [];
const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (srv) =>
        new Promise<void>((resolve) => {
          srv.close(() => resolve());
        })
    )
  );
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

async function startPremiumServer(opts?: {
  initialCrystals?: number;
  persistFilePath?: string | null;
  pspWebhookSecret?: string;
  googlePlayConfigured?: boolean;
}) {
  const app = express();
  app.use(express.json());

  const wallets = new Map<string, WalletLike>();
  const usedIdempotency = new Set<string>();

  const getOrCreateWallet = (playerId: string): WalletLike => {
    let w = wallets.get(playerId);
    if (!w) {
      w = {
        playerId,
        coins: 5000,
        crystals: opts?.initialCrystals ?? 500,
        essences: 40,
        fragments: 10,
      };
      wallets.set(playerId, w);
    }
    return w;
  };

  const controller = registerPremiumEconomyRoutes(app, {
    getOrCreateWallet,
    serializeWalletBalances: (w) => ({
      coins: w.coins,
      crystals: w.crystals,
      essences: w.essences,
      fragments: w.fragments,
    }),
    getAllWallets: () => wallets.values(),
    requireAccountSession: (_req, _res, _playerId) => true,
    isValidPlayerId: (v): v is string => typeof v === 'string' && v.trim().length >= 3,
    claimIdempotencyKey: (k) => {
      if (typeof k !== 'string' || k.trim().length < 4) {
        return { ok: false, error: 'missing_idempotency_key' };
      }
      if (usedIdempotency.has(k)) {
        return { ok: false, error: 'duplicate_transaction' };
      }
      usedIdempotency.add(k);
      return { ok: true, key: k };
    },
    verifyFirebaseIdToken: async (token) => {
      if (token === 'admin_token_000000000000000') {
        return {
          uid: 'uid_admin_1',
          email: 'admin-teste@darkoria.example',
          emailVerified: true,
        };
      }
      if (token === 'player_token_00000000000000') {
        return {
          uid: 'uid_player_1',
          email: 'cacador@darkoria.com',
          emailVerified: true,
        };
      }
      return null;
    },
    pspWebhookSecret: opts?.pspWebhookSecret ?? '',
    isGooglePlayConfigured: () => opts?.googlePlayConfigured ?? false,
    persistFilePath: opts?.persistFilePath ?? null,
  });

  const server = app.listen(0);
  servers.push(server);
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    wallets,
    getOrCreateWallet,
    controller,
  };
}

describe('DARKORIA — Economia Premium & Utilidade dos Diamantes', () => {
  it('bloqueia estritamente itens pay-to-win, ovos e os 5 dragões lendários no catálogo e na rota admin', async () => {
    expect(isAllowedPremiumProduct({ name: 'Skin Espada Eclipse', utilityType: 'weapon_skin' }).ok).toBe(true);
    expect(isAllowedPremiumProduct({ name: 'Ovo de Ignar', utilityType: 'hero_skin' }).ok).toBe(false);
    expect(isAllowedPremiumProduct({ name: 'Dragão Umbra', utilityType: 'mount_appearance' }).ok).toBe(false);
    expect(isAllowedPremiumProduct({ name: 'Pular Chefe Final', utilityType: 'skip_boss' }).ok).toBe(false);
    expect(isAllowedPremiumProduct({ name: '+20% Dano', stats: { damagePct: 0.2 } }).ok).toBe(false);
    expect(DEFAULT_DIAMOND_PACKS.length).toBe(5);
    expect(DEFAULT_PREMIUM_PRODUCTS.every((p) => isAllowedPremiumProduct(p).ok)).toBe(true);

    const srv = await startPremiumServer();
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer admin_token_000000000000000',
    };

    const badEggRes = await fetch(`${srv.baseUrl}/api/admin/premium-economy/products`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: 'Ovo Dourado de Ignar',
        category: 'destaques',
        utilityType: 'hero_skin',
        rarity: 'lendario',
        priceDiamonds: 300,
      }),
    });
    expect(badEggRes.status).toBe(400);

    const badSkipRes = await fetch(`${srv.baseUrl}/api/admin/premium-economy/products`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        name: 'Pular Fase Instantâneo',
        category: 'conveniencia',
        utilityType: 'pular_fase',
        rarity: 'epico',
        priceDiamonds: 150,
      }),
    });
    expect(badSkipRes.status).toBe(400);
  });

  it('debita carteira única em compras válidas, expande inventário, bloqueia duplicatas, saldo insuficiente e idempotência repetida', async () => {
    const srv = await startPremiumServer({ initialCrystals: 320 });
    const playerId = 'player_alpha_1';

    // Compra 1: Expansão de Cofre (+15 slots) — 90 diamantes
    const buyExpand = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        kind: 'product',
        targetId: 'conv_storage_plus_15',
        quantity: 1,
        idempotencyKey: 'idem_expand_1',
      }),
    });
    expect(buyExpand.status).toBe(200);
    const expandJson = (await buyExpand.json()) as Record<string, any>;
    expect(expandJson.ok).toBe(true);
    expect(expandJson.serverBalances.crystals).toBe(230);
    expect(expandJson.maxEquipmentSlots).toBe(135);
    expect(expandJson.ledgerEntry.balanceBefore).toBe(320);
    expect(expandJson.ledgerEntry.balanceAfter).toBe(230);
    expect(expandJson.ledgerEntry.type).toBe('spend');

    // Bloqueia idempotência repetida
    const dupIdem = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        kind: 'product',
        targetId: 'conv_storage_plus_15',
        quantity: 1,
        idempotencyKey: 'idem_expand_1',
      }),
    });
    expect(dupIdem.status).toBe(409);

    // Bloqueia quantidade negativa ou inválida
    const badQty = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        kind: 'product',
        targetId: 'skin_kael_eclipse',
        quantity: -2,
        idempotencyKey: 'idem_neg_qty',
      }),
    });
    expect(badQty.status).toBe(400);
    expect(srv.getOrCreateWallet(playerId).crystals).toBe(230);

    // Saldo insuficiente (230 vs 240 de skin_morvan_astral) retorna missingDiamonds exato e mantém saldo intacto
    const insufficient = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        kind: 'product',
        targetId: 'skin_morvan_astral', // 240 diamantes
        quantity: 1,
        idempotencyKey: 'idem_insufficient_1',
      }),
    });
    expect(insufficient.status).toBe(400);
    const insJson = (await insufficient.json()) as Record<string, any>;
    expect(insJson.error).toBe('insufficient_diamonds');
    expect(insJson.missingDiamonds).toBe(10);
    expect(srv.getOrCreateWallet(playerId).crystals).toBe(230);

    // Compra única não pode ser comprada duas vezes (vfx_cometa_dourado = 130 diamantes)
    const buyVfx = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        kind: 'product',
        targetId: 'vfx_cometa_dourado',
        quantity: 1,
        idempotencyKey: 'idem_vfx_1',
      }),
    });
    expect(buyVfx.status).toBe(200);
    expect(srv.getOrCreateWallet(playerId).crystals).toBe(100);

    // Reabastece e tenta comprar o mesmo item não-consumível novamente -> 409 already_owned
    srv.getOrCreateWallet(playerId).crystals = 500;
    const dupOwned = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        kind: 'product',
        targetId: 'vfx_cometa_dourado',
        quantity: 1,
        idempotencyKey: 'idem_vfx_dup',
      }),
    });
    expect(dupOwned.status).toBe(409);

    // Compra receita da Oficina Astral (transmog 55 diamantes) e aplica em equipamento sem alterar atributos
    const buyAstral = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        kind: 'astral_recipe',
        targetId: 'astral_transmog_gold',
        quantity: 1,
        idempotencyKey: 'idem_astral_transmog_1',
      }),
    });
    expect(buyAstral.status).toBe(200);
    expect(srv.getOrCreateWallet(playerId).crystals).toBe(445);

    const applyTransmog = await fetch(`${srv.baseUrl}/api/premium-economy/equip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        action: 'apply_transmog',
        instanceId: 'eq_espada_01',
        styleId: 'astral_transmog_gold',
      }),
    });
    expect(applyTransmog.status).toBe(200);
    const tmJson = (await applyTransmog.json()) as Record<string, any>;
    expect(tmJson.playerState.equipmentVisualStyles.eq_espada_01.styleId).toBe('astral_transmog_gold');
  });

  it('aplica ofertas temporárias apenas enquanto válidas e volta ao preço integral quando expiradas', async () => {
    const srv = await startPremiumServer({ initialCrystals: 1000 });
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer admin_token_000000000000000',
    };
    const now = Date.now();

    // Cria oferta ativa para mount_corcel_obsidiana (110 diamantes em vez de 220)
    const activeOfferRes = await fetch(`${srv.baseUrl}/api/admin/premium-economy/offers`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        label: 'Promoção Sombria',
        productId: 'mount_corcel_obsidiana',
        promoPriceDiamonds: 110,
        startAt: now - 60_000,
        endAt: now + 300_000,
      }),
    });
    expect(activeOfferRes.status).toBe(201);

    const buyActive = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'player_offer_1',
        kind: 'product',
        targetId: 'mount_corcel_obsidiana',
        idempotencyKey: 'idem_offer_active',
      }),
    });
    expect(buyActive.status).toBe(200);
    expect(srv.getOrCreateWallet('player_offer_1').crystals).toBe(890); // 1000 - 110

    // Cria oferta já expirada no servidor para skin_kael_eclipse (180 -> 90) -> deve cobrar 180!
    const expiredOfferRes = await fetch(`${srv.baseUrl}/api/admin/premium-economy/offers`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        label: 'Oferta Expirada',
        productId: 'skin_kael_eclipse',
        promoPriceDiamonds: 90,
        startAt: now - 120_000,
        endAt: now - 10_000,
      }),
    });
    expect(expiredOfferRes.status).toBe(201);

    const buyExpired = await fetch(`${srv.baseUrl}/api/premium-economy/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'player_offer_2',
        kind: 'product',
        targetId: 'skin_kael_eclipse',
        idempotencyKey: 'idem_offer_expired',
      }),
    });
    expect(buyExpired.status).toBe(200);
    expect(srv.getOrCreateWallet('player_offer_2').crystals).toBe(820); // 1000 - 180
  });

  it('nunca credita diamantes sem recibo confirmado, bloqueia confirmação falsa no cliente e trata pending/declined/duplicata/estorno', async () => {
    // 1. Sem provedor configurado -> checkout falha fechado (503) com 0 diamantes
    const noProvSrv = await startPremiumServer({ initialCrystals: 0 });
    const unavailRes = await fetch(`${noProvSrv.baseUrl}/api/premium-economy/packs/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'player_pay_1',
        packId: 'pack_inicial',
        provider: 'external_psp',
      }),
    });
    expect(unavailRes.status).toBe(503);
    expect(noProvSrv.getOrCreateWallet('player_pay_1').crystals).toBe(0);

    // 2. Com PSP webhook secret configurado -> checkout cria pending sem creditar diamantes
    const srv = await startPremiumServer({
      initialCrystals: 50,
      pspWebhookSecret: 'psp_secret_xyz_999',
    });

    const checkoutRes = await fetch(`${srv.baseUrl}/api/premium-economy/packs/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'player_pay_2',
        packId: 'pack_inicial', // 120 + 15 = 135 diamantes
        provider: 'external_psp',
      }),
    });
    expect(checkoutRes.status).toBe(202);
    const orderData = (await checkoutRes.json()) as Record<string, any>;
    expect(orderData.diamondsGranted).toBe(0);
    expect(srv.getOrCreateWallet('player_pay_2').crystals).toBe(50);

    const orderId = orderData.order.orderId;

    // Cliente tentando confirmar sem segredo de webhook -> bloqueado 403
    const fakeVerify = await fetch(`${srv.baseUrl}/api/premium-economy/packs/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, receiptRef: 'fake_client_receipt_1' }),
    });
    expect(fakeVerify.status).toBe(403);
    expect(srv.getOrCreateWallet('player_pay_2').crystals).toBe(50);

    // Status pending no webhook -> 0 diamantes
    const pendingRes = await fetch(`${srv.baseUrl}/api/premium-economy/packs/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-psp-webhook-secret': 'psp_secret_xyz_999',
      },
      body: JSON.stringify({ orderId, receiptRef: 'psp_ref_pending_1', status: 'pending' }),
    });
    expect(pendingRes.status).toBe(202);
    expect(srv.getOrCreateWallet('player_pay_2').crystals).toBe(50);

    // Status confirmed no webhook -> credita 135 diamantes exatamente uma vez
    const confirmedRes = await fetch(`${srv.baseUrl}/api/premium-economy/packs/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-psp-webhook-secret': 'psp_secret_xyz_999',
      },
      body: JSON.stringify({ orderId, receiptRef: 'psp_ref_paid_001', status: 'confirmed' }),
    });
    expect(confirmedRes.status).toBe(200);
    const confJson = (await confirmedRes.json()) as Record<string, any>;
    expect(confJson.diamondsGranted).toBe(135);
    expect(srv.getOrCreateWallet('player_pay_2').crystals).toBe(185);

    // Recibo duplicado -> 409
    const dupReceipt = await fetch(`${srv.baseUrl}/api/premium-economy/packs/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-psp-webhook-secret': 'psp_secret_xyz_999',
      },
      body: JSON.stringify({ orderId, receiptRef: 'psp_ref_paid_001', status: 'confirmed' }),
    });
    expect(dupReceipt.status).toBe(409);
    expect(srv.getOrCreateWallet('player_pay_2').crystals).toBe(185);

    // Checkout 2 -> pagamento recusado (declined) -> 402 e 0 diamantes creditados
    const declinedCheckout = await fetch(`${srv.baseUrl}/api/premium-economy/packs/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'player_pay_2',
        packId: 'pack_inicial',
        provider: 'external_psp',
      }),
    });
    expect(declinedCheckout.status).toBe(202);
    const declinedOrderId = ((await declinedCheckout.json()) as Record<string, any>).order.orderId;

    const declinedVerify = await fetch(`${srv.baseUrl}/api/premium-economy/packs/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-psp-webhook-secret': 'psp_secret_xyz_999',
      },
      body: JSON.stringify({
        orderId: declinedOrderId,
        receiptRef: 'psp_ref_declined_001',
        status: 'declined',
        reason: 'Cartão recusado pelo emissor',
      }),
    });
    expect(declinedVerify.status).toBe(402);
    expect(srv.getOrCreateWallet('player_pay_2').crystals).toBe(185);

    // Checkout 3 -> estorno (refunded) -> 200 com status refunded e 0 diamantes creditados
    const refundCheckout = await fetch(`${srv.baseUrl}/api/premium-economy/packs/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'player_pay_2',
        packId: 'pack_inicial',
        provider: 'external_psp',
      }),
    });
    const refundOrderId = ((await refundCheckout.json()) as Record<string, any>).order.orderId;
    const refundVerify = await fetch(`${srv.baseUrl}/api/premium-economy/packs/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-psp-webhook-secret': 'psp_secret_xyz_999',
      },
      body: JSON.stringify({
        orderId: refundOrderId,
        receiptRef: 'psp_ref_refunded_001',
        status: 'refunded',
      }),
    });
    expect(refundVerify.status).toBe(200);
    const refJson = (await refundVerify.json()) as Record<string, any>;
    expect(refJson.status).toBe('refunded');
    expect(refJson.diamondsGranted).toBe(0);
    expect(srv.getOrCreateWallet('player_pay_2').crystals).toBe(185);
  });

  it('aplica tetos anti-inflação de diamantes gratuitos e preserva saldos já ganhos ao reduzir o teto', async () => {
    const srv = await startPremiumServer({ initialCrystals: 100 });
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer admin_token_000000000000000',
    };
    const playerId = 'player_free_1';

    // Admin define teto diário = 60
    const capRes = await fetch(`${srv.baseUrl}/api/admin/premium-economy/config`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        freeConfig: { dailyCap: 60, weeklyCap: 200, eventBonusMultiplier: 1, enabled: true },
      }),
    });
    expect(capRes.status).toBe(200);

    // Reivindica Crônica da Campanha (50 diamantes) -> OK (total hoje = 50)
    const claim1 = await fetch(`${srv.baseUrl}/api/premium-economy/claim-free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        milestoneId: 'free_campaign_chronicle_8',
        progress: 8,
      }),
    });
    expect(claim1.status).toBe(200);
    expect(srv.getOrCreateWallet(playerId).crystals).toBe(150);

    // Reivindica Caçada Semanal (25 diamantes) -> teto diário restante é 10 -> concede só 10 (total = 160)
    const claim2 = await fetch(`${srv.baseUrl}/api/premium-economy/claim-free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        milestoneId: 'free_weekly_hunter',
        progress: 250,
      }),
    });
    expect(claim2.status).toBe(200);
    const c2Json = (await claim2.json()) as Record<string, any>;
    expect(c2Json.grantedDiamonds).toBe(10);
    expect(srv.getOrCreateWallet(playerId).crystals).toBe(160);

    // Próxima tentativa ultrapassa teto diário -> 429
    const claimBlocked = await fetch(`${srv.baseUrl}/api/premium-economy/claim-free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId,
        milestoneId: 'free_boss_challenger',
        progress: 5,
      }),
    });
    expect(claimBlocked.status).toBe(429);

    // Admin reduz teto diário para 20 -> os 160 diamantes já ganhos NÃO são removidos!
    await fetch(`${srv.baseUrl}/api/admin/premium-economy/config`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        freeConfig: { dailyCap: 20, weeklyCap: 200, eventBonusMultiplier: 1, enabled: true },
      }),
    });
    expect(srv.getOrCreateWallet(playerId).crystals).toBe(160);
  });

  it('rejeita acessos não-admin, registra logs de auditoria e persiste catálogo/estado entre reinicializações', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkoria-premium-'));
    tempDirs.push(tmpDir);
    const persistFile = path.join(tmpDir, 'premium.json');

    const srv1 = await startPremiumServer({ initialCrystals: 400, persistFilePath: persistFile });

    // Jogador comum não pode acessar rotas admin
    const denyRes = await fetch(`${srv1.baseUrl}/api/admin/premium-economy/overview`, {
      headers: { Authorization: 'Bearer player_token_00000000000000' },
    });
    expect(denyRes.status).toBe(403);

    // Admin cria produto cosmético e consulta overview/auditoria
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer admin_token_000000000000000',
    };

    const createProd = await fetch(`${srv1.baseUrl}/api/admin/premium-economy/products`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        id: 'cosmetic_custom_cape',
        name: 'Manto Astral da Vigília',
        subtitle: 'Cosmético de evento criado pelo Admin',
        description: 'Capa com brilho estelar para comemorar o evento.',
        category: 'temporadas',
        utilityType: 'armor_skin',
        rarity: 'epico',
        priceDiamonds: 210,
      }),
    });
    expect(createProd.status).toBe(201);

    const overview1 = await fetch(`${srv1.baseUrl}/api/admin/premium-economy/overview`, {
      headers: adminHeaders,
    });
    expect(overview1.status).toBe(200);
    const ovJson = (await overview1.json()) as Record<string, any>;
    expect(ovJson.auditLogs.length).toBeGreaterThan(0);

    // Reinicia servidor apontando para o mesmo arquivo persistido
    const srv2 = await startPremiumServer({ initialCrystals: 400, persistFilePath: persistFile });
    const stateRes = await fetch(`${srv2.baseUrl}/api/premium-economy/state/player_persist_check`);
    expect(stateRes.status).toBe(200);
    const stateJson = (await stateRes.json()) as Record<string, any>;
    expect(
      stateJson.products.some((p: { id: string }) => p.id === 'cosmetic_custom_cape')
    ).toBe(true);
  });

  it('preserva integralmente saves antigos sem campo premiumEconomy durante normalização', () => {
    const legacy = createDefaultProfile();
    delete (legacy as unknown as Record<string, unknown>).premiumEconomy;
    legacy.coins = 9876;
    legacy.crystals = 432;
    legacy.playerName = 'VeteranoDeDarkoria';

    const normalized = normalizeProfile(legacy);
    expect(normalized.coins).toBe(9876);
    expect(normalized.crystals).toBe(432);
    expect(normalized.playerName).toBe('VeteranoDeDarkoria');
    expect(normalized.premiumEconomy).toBeDefined();
    expect(normalized.premiumEconomy?.unlockedLoadoutPresets).toBe(2);
    expect(normalized.economy?.maxEquipmentSlots).toBeGreaterThanOrEqual(120);
  });

  it('comportamento honesto atual: sem monetizacao real configurada, checkout de pacote falha fechado e simulacao e bloqueada em producao', async () => {
    // Sem PSP e sem Google Play configurados: nenhum diamante e creditado.
    const srv = await startPremiumServer({ initialCrystals: 0 });
    for (const provider of ['external_psp', 'google_play']) {
      const res = await fetch(`${srv.baseUrl}/api/premium-economy/packs/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: 'player_honesto_1', packId: 'pack_inicial', provider }),
      });
      expect(res.status).toBe(503);
    }
    expect(srv.getOrCreateWallet('player_honesto_1').crystals).toBe(0);

    // Simulacao de pagamento nunca aprova em producao (trava no servidor).
    const monetizationSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/server/monetizationRoutes.ts'),
      'utf8'
    );
    expect(monetizationSrc).toContain("process.env.NODE_ENV !== 'production'");
    expect(monetizationSrc).toContain('simulation_disabled_in_production');

    // Gateway padrao do cliente recusa BRL para jogador comum (sem cobranca falsa).
    const gatewaySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/paymentGateway.ts'),
      'utf8'
    );
    expect(gatewaySrc).toContain('Gateway de pagamento real ainda não configurado');
  });
});
