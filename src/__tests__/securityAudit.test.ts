import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { registerMonetizationRoutes } from '../server/monetizationRoutes';
import { BATTLE_PASS_TIERS } from '../data/battlePass';
import { STORE_PRODUCTS } from '../data/storeCatalog';
import { isLocalTestEnvironment } from '../services/paymentGateway';

async function startTestServer() {
  const app = express();
  app.use(express.json());
  registerMonetizationRoutes(app);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('DARKORIA — Auditoria de Segurança, Economia e Integridade', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('bloqueia autoaprovação simulada, falta de auth e google_play sem verificação em produção', async () => {
    process.env.NODE_ENV = 'production';
    const srv = await startTestServer();
    try {
      // 1. Tentativa de compra simulada em produção -> 403
      const simRes = await fetch(`${srv.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake-token-for-test-123456' },
        body: JSON.stringify({
          sku: 'crystals_ancestral',
          purchaseToken: 'tok_sim_attack_001',
          source: 'simulation',
        }),
      });
      expect(simRes.status).toBe(403);
      const simJson = await simRes.json();
      expect(simJson.ok).toBe(false);
      expect(simJson.error).toBe('simulation_disabled_in_production');

      // 2. Tentativa google_play sem verificação real de recibo -> 503 (fail closed)
      const gpRes = await fetch(`${srv.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake-token-for-test-123456' },
        body: JSON.stringify({
          sku: 'crystals_chest',
          purchaseToken: 'tok_gp_unverified_001',
          source: 'google_play',
        }),
      });
      expect(gpRes.status).toBe(503);
      const gpJson = await gpRes.json();
      expect(gpJson.ok).toBe(false);

      // 3. Vídeo simulado em produção -> 403
      const adSimRes = await fetch(`${srv.baseUrl}/api/monetization/claim-rewarded-ad`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          placement: 'daily_double',
          rewardToken: 'ad_sim_daily_double_12345',
        }),
      });
      expect(adSimRes.status).toBe(403);
    } finally {
      await srv.close();
    }
  });

  it('impede replay de purchaseToken, recompra de pacote único e repetição de bônus de 1ª compra em dev', async () => {
    process.env.NODE_ENV = 'test';
    process.env.ALLOW_PAYMENT_SIMULATION = 'true';
    const srv = await startTestServer();
    const authHeader = { Authorization: 'Bearer dev-user-token-alpha-9876543210' };

    try {
      // 1ª compra legítima em dev: recebe bônus 2x determinado pelo servidor
      const first = await fetch(`${srv.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          sku: 'crystals_handful',
          purchaseToken: 'tok_dev_unique_0001',
          source: 'simulation',
          firstPurchaseEligible: false, // cliente tenta mentir; servidor decide
        }),
      });
      expect(first.status).toBe(200);
      const firstJson = await first.json();
      expect(firstJson.ok).toBe(true);
      expect(firstJson.bonusApplied).toBe(true);
      expect(firstJson.crystalsGranted).toBe(240);

      // Replay do mesmo purchaseToken -> 409
      const replay = await fetch(`${srv.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          sku: 'crystals_handful',
          purchaseToken: 'tok_dev_unique_0001',
          source: 'simulation',
        }),
      });
      expect(replay.status).toBe(409);

      // 2ª compra com novo token tentando forjar firstPurchaseEligible: true -> bônus negado pelo servidor
      const second = await fetch(`${srv.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          sku: 'crystals_handful',
          purchaseToken: 'tok_dev_unique_0002',
          source: 'simulation',
          firstPurchaseEligible: true,
        }),
      });
      expect(second.status).toBe(200);
      const secondJson = await second.json();
      expect(secondJson.bonusApplied).toBe(false);
      expect(secondJson.crystalsGranted).toBe(120);

      // Pacote único repetido -> 409
      const starter1 = await fetch(`${srv.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          sku: 'starter_hunter_pack',
          purchaseToken: 'tok_dev_starter_0001',
          source: 'simulation',
        }),
      });
      expect(starter1.status).toBe(200);
      const starter2 = await fetch(`${srv.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          sku: 'starter_hunter_pack',
          purchaseToken: 'tok_dev_starter_0002',
          source: 'simulation',
        }),
      });
      expect(starter2.status).toBe(409);
    } finally {
      await srv.close();
    }
  });

  it('impede resgate repetido de recompensa de vídeo mesmo trocando todayKey e x-forwarded-for', async () => {
    process.env.NODE_ENV = 'test';
    const srv = await startTestServer();
    const authHeader = { Authorization: 'Bearer dev-ad-user-token-0123456789abcdef' };

    try {
      const first = await fetch(`${srv.baseUrl}/api/monetization/claim-rewarded-ad`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '1.1.1.1', ...authHeader },
        body: JSON.stringify({
          placement: 'daily_double',
          rewardToken: 'real_ad_tok_001',
          todayKey: '2026-01-01',
        }),
      });
      expect(first.status).toBe(200);

      // Tenta burlar trocando IP spoofado e todayKey
      const second = await fetch(`${srv.baseUrl}/api/monetization/claim-rewarded-ad`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '9.9.9.9', ...authHeader },
        body: JSON.stringify({
          placement: 'daily_double',
          rewardToken: 'real_ad_tok_002',
          todayKey: '2099-12-31',
        }),
      });
      expect(second.status).toBe(429);
    } finally {
      await srv.close();
    }
  });

  it('garante que firestore.rules bloqueia autoaprovação de pedidos, acesso cruzado e saltos de nível', () => {
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

    // Orders: criação bloqueia BRL + simulation para não-admin
    expect(rules).toContain("!(incoming().currency == 'BRL' && incoming().provider == 'simulation')");
    // Orders: update exige isAdmin() para pending->paid e paid->delivered (cliente não aprova)
    expect(rules).not.toContain("existing().currency != 'BRL' || existing().provider == 'simulation'");
    expect(rules).toContain("existing().status != 'delivered'");
    expect(rules).toContain('existing().rewardsGranted == false');
    expect(rules).toContain('&& isAdmin()');

    // Users: isolamento estrito por UID e proteção contra saltos de nível/poder
    expect(rules).toContain('request.auth.uid == userId');
    expect(rules).toContain('incoming().accountLevel >= existing().accountLevel');
    expect(rules).toContain('incoming().accountLevel <= existing().accountLevel + 10');
    expect(rules).toContain('incoming().powerScore <= existing().powerScore + 500000');

    // Leaderboard: proteção contra saltos irreais de dragões/nível
    expect(rules).toContain('incoming().dragonCount <= existing().dragonCount + 1');
  });

  it('garante que nenhum dragão ou ovo de dragão pode ser obtido na loja ou no Passe de Temporada', () => {
    for (const tier of BATTLE_PASS_TIERS) {
      expect(tier.free.kind).not.toBe('dragon_unlock');
      expect(tier.premium.kind).not.toBe('dragon_unlock');
    }
    for (const product of STORE_PRODUCTS) {
      expect(product.id).not.toMatch(/egg|dragon|ignar|glacius|sylvara|noxar|aetherion/i);
      expect(product.category).not.toBe('dragon' as unknown);
    }
  });

  it('garante que paymentGateway não trata .run.app como localhost e server.ts limita saltos do Passe', () => {
    const gatewaySrc = fs.readFileSync(path.resolve('src/services/paymentGateway.ts'), 'utf8');
    expect(gatewaySrc).not.toContain("host.endsWith('.run.app')");
    expect(gatewaySrc).not.toContain('TEST-${provider.toUpperCase()}');
    expect(typeof isLocalTestEnvironment).toBe('function');

    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    expect(serverSrc).toContain('Math.min(clientLvl, prog.battlePass.level + maxJump)');
    expect(serverSrc).not.toContain('economyIdempotencyCache.clear()');
    expect(serverSrc).toContain('registerMonetizationRoutes(app, { verifyFirebaseIdToken })');
    expect(serverSrc).toContain('idempotencyKeys: Array.from(economyIdempotencyCache).slice(-20000)');
    expect(serverSrc).toContain('if (Array.isArray(raw.idempotencyKeys))');
  });

  it('vincula cooldowns e bônus ao UID verificado e persiste ledger SHA-256 entre reinicializações', async () => {
    const tmpDir = fs.mkdtempSync(path.join(process.cwd(), '.tmp_sec_test_'));
    const ledgerFile = path.join(tmpDir, 'ledger.json');

    const startWithOptions = async () => {
      const app = express();
      app.use(express.json());
      registerMonetizationRoutes(app, {
        persistLedgerPath: ledgerFile,
        verifyFirebaseIdToken: async (tok) => {
          if (tok === 'valid-token-user-a-0001') return { uid: 'firebase_uid_alpha', emailVerified: true };
          if (tok === 'valid-token-user-a-0002') return { uid: 'firebase_uid_alpha', emailVerified: true };
          return null;
        },
      });
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Bind failed');
      return {
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((resolve) => server.close(() => resolve())),
      };
    };

    try {
      // Instância 1: compra pacote único com token 1 do UID alpha
      process.env.NODE_ENV = 'test';
      const srv1 = await startWithOptions();
      const rawSecretToken = 'tok_secret_persist_restart_999';
      const r1 = await fetch(`${srv1.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer valid-token-user-a-0001' },
        body: JSON.stringify({
          sku: 'starter_hunter_pack',
          purchaseToken: rawSecretToken,
          source: 'simulation',
        }),
      });
      expect(r1.status).toBe(200);
      const j1 = await r1.json();
      expect(j1.verifiedUid).toBe('firebase_uid_alpha');
      await srv1.close();

      // Verifica no disco que o token bruto NÃO está salvo em texto puro
      const persistedRaw = fs.readFileSync(ledgerFile, 'utf8');
      expect(persistedRaw).not.toContain(rawSecretToken);
      expect(persistedRaw).toContain('uid:firebase_uid_alpha');

      // Instância 2 (simula restart do servidor): replay do token e recompra do pacote único com outro token do MESMO UID devem falhar
      const srv2 = await startWithOptions();
      const replayAfterRestart = await fetch(`${srv2.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer valid-token-user-a-0002' },
        body: JSON.stringify({
          sku: 'crystals_handful',
          purchaseToken: rawSecretToken,
          source: 'simulation',
        }),
      });
      expect(replayAfterRestart.status).toBe(409);

      const secondStarterSameUid = await fetch(`${srv2.baseUrl}/api/monetization/verify-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer valid-token-user-a-0002' },
        body: JSON.stringify({
          sku: 'starter_hunter_pack',
          purchaseToken: 'tok_new_attempt_same_uid_888',
          source: 'simulation',
        }),
      });
      expect(secondStarterSameUid.status).toBe(409);

      // Em produção, token inválido deve retornar 401
      process.env.NODE_ENV = 'production';
      const invalidProd = await fetch(`${srv2.baseUrl}/api/monetization/claim-rewarded-ad`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer forged-invalid-token-12345' },
        body: JSON.stringify({
          placement: 'daily_double',
          rewardToken: 'native_real_ad_tok_123',
        }),
      });
      expect(invalidProd.status).toBe(401);
      await srv2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
