import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDefaultPlayBillingCatalog,
  isForbiddenDragonOrEggProduct,
  OFFICIAL_PLAY_PRODUCT_IDS,
} from '../data/playBillingCatalog';
import {
  type GooglePlayApiProductState,
  type GooglePlayVerifierAdapter,
  registerPlayBillingRoutes,
} from '../server/playBillingRoutes';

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

async function startTestServer(opts: {
  persistLedgerPath?: string | null;
  verifierResponse?: (productId: string, token: string) => Promise<GooglePlayApiProductState>;
  configured?: boolean;
}) {
  const app = express();
  app.use(express.json());

  const consumedTokens: string[] = [];
  const acknowledgedTokens: string[] = [];

  const verifier: GooglePlayVerifierAdapter = {
    isConfigured: () => opts.configured ?? true,
    getPackageName: () => 'com.darkoria.rpg',
    async verifyProductPurchase({ productId, purchaseToken }) {
      if (opts.verifierResponse) {
        return opts.verifierResponse(productId, purchaseToken);
      }
      return { purchaseState: 0, orderId: `GPA.${purchaseToken.slice(-6)}` };
    },
    async consumeProductPurchase({ purchaseToken }) {
      consumedTokens.push(purchaseToken);
      return true;
    },
    async acknowledgeProductPurchase({ purchaseToken }) {
      acknowledgedTokens.push(purchaseToken);
      return true;
    },
  };

  registerPlayBillingRoutes(app, {
    persistLedgerPath: opts.persistLedgerPath ?? null,
    verifier,
    packageName: 'com.darkoria.rpg',
    rtdnToken: 'rtdn_test_secret_123456',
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
          email: 'jogador@example.com',
          emailVerified: true,
        };
      }
      return null;
    },
  });

  const server = app.listen(0);
  servers.push(server);
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    consumedTokens,
    acknowledgedTokens,
  };
}

describe('Google Play Billing oficial — catálogo, backend e segurança', () => {
  it('cadastra exatamente os 8 IDs oficiais sem preços inventados e bloqueia ovos/dragões pagos', () => {
    const catalog = createDefaultPlayBillingCatalog();
    expect(catalog.map((p) => p.productId)).toEqual([...OFFICIAL_PLAY_PRODUCT_IDS]);
    expect(catalog.length).toBe(8);
    expect(isForbiddenDragonOrEggProduct('darkoria_egg_ignar')).toBe(true);
    expect(isForbiddenDragonOrEggProduct('darkoria_cosmetic_dragon')).toBe(false);
    expect(isForbiddenDragonOrEggProduct('darkoria_cosmetic_dragon', 'Ovo de Ignar')).toBe(true);
  });

  it('permite admin configurar quantidades, aprova compra consumível, consome token e bloqueia duplicata', async () => {
    const srv = await startTestServer({});

    // Bloqueia não-admin
    const denyCfg = await fetch(`${srv.baseUrl}/api/admin/play-billing/products/darkoria_crystals_small`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({ crystalsAmount: 150 }),
    });
    expect(denyCfg.status).toBe(403);

    // Admin configura quantidade
    const cfgRes = await fetch(`${srv.baseUrl}/api/admin/play-billing/products/darkoria_crystals_small`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin_token_000000000000000',
      },
      body: JSON.stringify({ crystalsAmount: 150, goldAmount: 0, active: true }),
    });
    expect(cfgRes.status).toBe(200);

    // Compra aprovada
    const buyRes = await fetch(`${srv.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({
        productId: 'darkoria_crystals_small',
        purchaseToken: 'tok_gp_crystals_0001',
        packageName: 'com.darkoria.rpg',
      }),
    });
    expect(buyRes.status).toBe(200);
    const buyJson = await buyRes.json();
    expect(buyJson.delivered).toBe(true);
    expect(buyJson.consumed).toBe(true);
    expect(buyJson.reward.crystalsGranted).toBe(150);
    expect(srv.consumedTokens).toContain('tok_gp_crystals_0001');

    // Replay / duplicata -> 409
    const dupRes = await fetch(`${srv.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({
        productId: 'darkoria_crystals_small',
        purchaseToken: 'tok_gp_crystals_0001',
        packageName: 'com.darkoria.rpg',
      }),
    });
    expect(dupRes.status).toBe(409);
  });

  it('trata compras pendentes, canceladas, falha de conexão e falha fechada sem credenciais', async () => {
    const srvPending = await startTestServer({
      verifierResponse: async (_pid, tok) => {
        if (tok === 'tok_pending_00001') return { purchaseState: 2, orderId: 'GPA.PEND1' };
        if (tok === 'tok_cancel_000001') return { purchaseState: 1, orderId: 'GPA.CANC1' };
        throw new Error('network_timeout');
      },
    });

    const pRes = await fetch(`${srvPending.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({ productId: 'darkoria_gold_small', purchaseToken: 'tok_pending_00001' }),
    });
    expect(pRes.status).toBe(202);
    const pJson = await pRes.json();
    expect(pJson.status).toBe('PENDING');
    expect(pJson.delivered).toBe(false);

    const cRes = await fetch(`${srvPending.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({ productId: 'darkoria_gold_small', purchaseToken: 'tok_cancel_000001' }),
    });
    expect(cRes.status).toBe(402);

    const eRes = await fetch(`${srvPending.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({ productId: 'darkoria_gold_small', purchaseToken: 'tok_net_err_00001' }),
    });
    expect(eRes.status).toBe(502);

    const uncfg = await startTestServer({ configured: false });
    const uRes = await fetch(`${uncfg.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({ productId: 'darkoria_gold_small', purchaseToken: 'tok_uncfg_000001' }),
    });
    expect(uRes.status).toBe(503);
  });

  it('entrega cosmético não consumível e passe, recupera compras, processa RTDN de reembolso e persiste após reinício', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkoria-pb-'));
    tempDirs.push(tmpDir);
    const ledgerFile = path.join(tmpDir, 'pb.json');

    const srv1 = await startTestServer({ persistLedgerPath: ledgerFile });

    // Cosmético permanente
    const cosRes = await fetch(`${srv1.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({ productId: 'darkoria_cosmetic_hero', purchaseToken: 'tok_cos_hero_0001' }),
    });
    expect(cosRes.status).toBe(200);
    expect(srv1.acknowledgedTokens).toContain('tok_cos_hero_0001');

    // Bloqueia recompra do mesmo não consumível
    const rebuy = await fetch(`${srv1.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({ productId: 'darkoria_cosmetic_hero', purchaseToken: 'tok_cos_hero_0002' }),
    });
    expect(rebuy.status).toBe(409);

    // Passe de temporada
    const passRes = await fetch(`${srv1.baseUrl}/api/play-billing/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer player_token_00000000000000',
      },
      body: JSON.stringify({ productId: 'darkoria_season_pass', purchaseToken: 'tok_pass_s1_0001' }),
    });
    expect(passRes.status).toBe(200);

    // Reembolso via RTDN
    const rtdnRes = await fetch(`${srv1.baseUrl}/api/play-billing/rtdn`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rtdn-token': 'rtdn_test_secret_123456',
      },
      body: JSON.stringify({
        purchaseToken: 'tok_pass_s1_0001',
        notificationType: 'REFUNDED',
      }),
    });
    expect(rtdnRes.status).toBe(200);
    const rtdnJson = await rtdnRes.json();
    expect(rtdnJson.status).toBe('REFUNDED');

    // Reinício simulado: novo servidor lendo o mesmo arquivo persistido
    const srv2 = await startTestServer({ persistLedgerPath: ledgerFile });
    const restoreRes = await fetch(`${srv2.baseUrl}/api/play-billing/restore`, {
      method: 'POST',
      headers: { Authorization: 'Bearer player_token_00000000000000' },
    });
    expect(restoreRes.status).toBe(200);
    const restoreJson = await restoreRes.json();
    expect(restoreJson.owned.length).toBe(1);
    expect(restoreJson.owned[0].productId).toBe('darkoria_cosmetic_hero');
  });

  it('comportamento honesto atual: catalogo sem preco inventado, recompensa zerada ate o admin configurar e loja em breve', () => {
    const catalog = createDefaultPlayBillingCatalog();
    // Nenhum preco em R$ no catalogo Play: preco real so vem da Google Play.
    for (const product of catalog) {
      expect(product).not.toHaveProperty('priceBrl');
      expect(product).not.toHaveProperty('priceLabel');
      expect(product.title).not.toContain('R$');
      expect(product.description).not.toContain('R$');
    }
    // Recompensas comecam zeradas: nada e prometido antes da configuracao.
    const consumables = catalog.filter((p) => p.kind === 'consumable');
    expect(consumables.every((p) => p.crystalsAmount === 0 && p.goldAmount === 0)).toBe(true);

    // Loja comunica em breve e nao exibe preco em R$ como se cobrasse hoje.
    const shopSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ShopScreen.tsx'), 'utf8');
    expect(shopSrc).toContain("'Em breve'");
    expect(shopSrc).toContain("chest.priceLabel.startsWith('R$') ? 'Em breve' : chest.priceLabel");
    const diamondSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/DiamondMarketModal.tsx'),
      'utf8'
    );
    expect(diamondSrc).toContain('Nenhuma compra real é cobrada nem simulada');
    expect(diamondSrc).toContain('Checkout Indisponível na Web');
  });
});
