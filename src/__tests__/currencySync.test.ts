import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createAdminController } from '../server/adminRoutes.ts';

const TEST_ADMIN_EMAIL = 'admin-teste@darkoria.example';
process.env.DARKORIA_ADMIN_EMAILS = TEST_ADMIN_EMAIL;
import {
  extractRemoteCoinBalance,
  extractRemoteDiamondBalance,
  formatDiamondsPtBr,
  normalizeDiamondBalance,
  syncDiamondsUI,
} from '../services/currencySync.ts';

function startEphemeralServer(app: express.Express): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => resClose());
            // fetch (undici) mantém sockets keep-alive abertos; sem isto,
            // server.close() pode esperar as conexões ociosas expirarem.
            server.closeAllConnections();
          }),
      });
    });
  });
}

describe('Reactive Diamond & Currency Sync', () => {
  const originalDocument = (globalThis as { document?: unknown }).document;

  afterEach(() => {
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = originalDocument;
    }
  });

  it('normalizes finite, negative, NaN and empty diamond inputs safely', () => {
    expect(normalizeDiamondBalance(1250)).toBe(1250);
    expect(normalizeDiamondBalance('480')).toBe(480);
    expect(normalizeDiamondBalance(99.6)).toBe(100);
    expect(normalizeDiamondBalance(-50)).toBe(0);
    expect(normalizeDiamondBalance(Number.NaN)).toBe(0);
    expect(normalizeDiamondBalance(Infinity)).toBe(0);
    expect(normalizeDiamondBalance('')).toBe(0);
    expect(normalizeDiamondBalance(null)).toBe(0);
    expect(normalizeDiamondBalance(undefined)).toBe(0);
    expect(formatDiamondsPtBr(2500)).toBe((2500).toLocaleString('pt-BR'));
  });

  it('syncDiamondsUI updates all [data-hud-diamonds] DOM nodes reactively', () => {
    const nodes = [{ textContent: '25' }, { textContent: '25' }, { textContent: '1.250' }];
    (globalThis as { document?: unknown }).document = {
      querySelectorAll: (selector: string) => (selector === '[data-hud-diamonds]' ? nodes : []),
    };

    const applied = syncDiamondsUI(1250);
    expect(applied).toBe(1250);
    const expectedText = (1250).toLocaleString('pt-BR');
    expect(nodes.every((n) => n.textContent === expectedText)).toBe(true);

    const fallbackApplied = syncDiamondsUI('not-a-number');
    expect(fallbackApplied).toBe(0);
    expect(nodes.every((n) => n.textContent === '0')).toBe(true);
  });

  it('extractRemoteDiamondBalance and extractRemoteCoinBalance support nested and legacy fields', () => {
    expect(
      extractRemoteDiamondBalance({
        profileData: { crystals: 900, coins: 4200 },
      })
    ).toBe(900);

    expect(
      extractRemoteDiamondBalance({
        profileData: { economy: { crystals: 350, coins: 1500 } },
      })
    ).toBe(350);

    expect(
      extractRemoteDiamondBalance({
        diamonds: 777,
      })
    ).toBe(777);

    expect(
      extractRemoteDiamondBalance({
        gems: 42,
      })
    ).toBe(42);

    expect(
      extractRemoteCoinBalance({
        profileData: { coins: 8800 },
      })
    ).toBe(8800);

    expect(
      extractRemoteCoinBalance({
        profileData: { economy: { coins: 610 } },
      })
    ).toBe(610);

    expect(extractRemoteDiamondBalance({ playerName: 'Kael' })).toBeNull();
    expect(extractRemoteCoinBalance(null)).toBeNull();
  });

  it('protects /api/admin/economy/sync-wallet with admin auth and updates server wallet ledger', async () => {
    const ledger = new Map<string, { coins: number; crystals: number }>();
    ledger.set('hunter_test123', { coins: 300, crystals: 25 });

    const app = express();
    app.use(express.json());
    // projectRoot temporário: o controller grava .darkoria_admin_state.json
    // nele, e o teste não deve sujar a raiz do repositório.
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'darkoria-currency-sync-'));
    const ctrl = createAdminController({
      projectRoot,
      firebaseProjectId: 'test-proj',
      firestoreDatabaseId: '(default)',
      verifyFirebaseIdToken: async (token) => {
        if (token === 'admin_token') {
          return { uid: 'uid_admin', email: TEST_ADMIN_EMAIL, emailVerified: true };
        }
        if (token === 'player_token') {
          return { uid: 'uid_player', email: 'player@example.com', emailVerified: true };
        }
        return null;
      },
      getRealtimeAdminSnapshot: () => ({
        onlineCount: 0,
        roomCount: 0,
        worldBossHp: 0,
        players: [],
        rooms: [],
        quadrants: {},
        globalChat: [],
        worldChat: [],
      }),
      broadcastAnnouncement: (text) => ({ id: 'a1', text, sentTo: 0, timestamp: Date.now() }),
      kickClient: () => 0,
      deleteChatMessage: () => false,
      setPlayerWalletBalances: ({ playerId, coins, crystals }) => {
        const curr = ledger.get(playerId) ?? { coins: 300, crystals: 25 };
        const next = {
          coins: coins ?? curr.coins,
          crystals: crystals ?? curr.crystals,
        };
        ledger.set(playerId, next);
        return next;
      },
    });
    ctrl.mountRoutes(app);

    const srv = await startEphemeralServer(app);
    try {
      const unauth = await fetch(`${srv.baseUrl}/api/admin/economy/sync-wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: 'hunter_test123', coins: 999, crystals: 500 }),
      });
      expect(unauth.status).toBe(401);

      const nonAdmin = await fetch(`${srv.baseUrl}/api/admin/economy/sync-wallet`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer player_token',
        },
        body: JSON.stringify({ playerId: 'hunter_test123', coins: 999, crystals: 500 }),
      });
      expect(nonAdmin.status).toBe(403);

      const okRes = await fetch(`${srv.baseUrl}/api/admin/economy/sync-wallet`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin_token',
        },
        body: JSON.stringify({ playerId: 'hunter_test123', coins: 4500, crystals: 1250 }),
      });
      expect(okRes.status).toBe(200);
      const body = (await okRes.json()) as {
        ok: boolean;
        serverBalances: { coins: number; crystals: number };
      };
      expect(body.ok).toBe(true);
      expect(body.serverBalances).toEqual({ coins: 4500, crystals: 1250 });
      expect(ledger.get('hunter_test123')).toEqual({ coins: 4500, crystals: 1250 });
    } finally {
      await srv.close();
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
    // Timeout maior só neste teste: ele sobe um servidor HTTP local e faz
    // 3 fetch reais; sob a carga da suíte completa (29 arquivos em
    // paralelo, vários testes 3D pesados) o padrão de 5s do Vitest
    // estourava por contenção de CPU, embora isolado ele passe em ~0,5s.
  }, 30_000);
});
