import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Express } from 'express';
import {
  ControllerSnapshotQueue,
  isIncomingAuthoritative,
  mergeEntriesById,
  mergeIdentityBinding,
  mergeUnlockGrantLists,
  planSnapshotApply,
} from '../server/snapshotMerge';
import { createAdminController } from '../server/adminRoutes';
import { registerMonetizationRoutes } from '../server/monetizationRoutes';
import { registerPlayBillingRoutes } from '../server/playBillingRoutes';
import { registerPremiumEconomyRoutes } from '../server/premiumEconomyRoutes';
import { registerReferralRoutes } from '../server/referralRoutes';
import { registerSeasonalEventsRoutes } from '../server/seasonalEventsRoutes';
import { PlayerMarketStore } from '../server/playerMarket';
import {
  createInitialSeasonalEventsState,
  SEASONAL_EVENTS_CATALOG,
} from '../data/seasonalEventsCatalog';
import { createDefaultPremiumPlayerState } from '../data/premiumEconomy';

function fakeApp(): Express {
  return {
    get: () => undefined,
    post: () => undefined,
    patch: () => undefined,
    put: () => undefined,
    delete: () => undefined,
    use: () => undefined,
  } as unknown as Express;
}

const OLD = 1_000;
const NEW = 2_000;

describe('A1 — mescla de snapshot por savedAt (unidades)', () => {
  it('snapshot mais novo é autoritativo; velho só preenche/une', () => {
    expect(planSnapshotApply(0, OLD)).toBe('authoritative');
    expect(planSnapshotApply(OLD, NEW)).toBe('authoritative');
    expect(planSnapshotApply(NEW, OLD)).toBe('older');
    expect(isIncomingAuthoritative(NEW, OLD, true)).toBe(true);
    expect(isIncomingAuthoritative(OLD, NEW, true)).toBe(false);
    // Legado sem savedAt nunca apaga estado vivo; em estado vazio, adota.
    expect(isIncomingAuthoritative(0, 0, true)).toBe(false);
    expect(isIncomingAuthoritative(0, 0, false)).toBe(true);
  });

  it('fila de controladores guarda os dois lados e aplica velho -> novo', () => {
    const queue = new ControllerSnapshotQueue();
    queue.add('premium', { from: 'postgres-novo' }, NEW);
    queue.add('premium', { from: 'json-local-velho' }, OLD);
    const entries = queue.drain('premium');
    expect(entries.map((e) => e.savedAt)).toEqual([OLD, NEW]);
    expect(queue.has('premium')).toBe(false);
  });

  it('união por id mantém os mais novos dentro do teto', () => {
    const local = [
      { id: 'a', timestamp: 1 },
      { id: 'b', timestamp: 2 },
    ];
    const incoming = [
      { id: 'c', timestamp: 3 },
      { id: 'd', timestamp: 4 },
    ];
    const merged = mergeEntriesById(local, incoming, {
      cap: 3,
      keyOf: (e) => e.id,
      timeOf: (e) => e.timestamp,
    });
    expect(merged.map((e) => e.id)).toEqual(['d', 'c', 'b']);
  });

  it('vínculo Google nunca rebaixa para convidado por snapshot velho', () => {
    expect(mergeIdentityBinding('fb:uid1', 'guest', true)).toBe('fb:uid1');
    expect(mergeIdentityBinding('guest', 'fb:uid1', false)).toBe('fb:uid1');
    expect(mergeIdentityBinding('fb:uid1', 'fb:uid2', false)).toBe('fb:uid1');
    expect(mergeIdentityBinding('fb:uid1', 'fb:uid2', true)).toBe('fb:uid2');
  });

  it('concessão do admin: união por id e claimedAt propaga', () => {
    const merged = mergeUnlockGrantLists(
      [{ id: 'g1', playerId: 'p1' }],
      [
        { id: 'g1', playerId: 'p1', claimedAt: '2026-12-29T00:00:00Z' },
        { id: 'g2', playerId: 'p2' },
      ]
    ) as Array<Record<string, unknown>>;
    expect(merged).toHaveLength(2);
    expect(merged.find((g) => g.id === 'g1')?.claimedAt).toBeTruthy();
  });
});

describe('A1 — boot local velho x Postgres novo (controladores reais)', () => {
  it('admin: unban do Postgres novo propaga; ban não ressuscita do velho', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkoria-admin-'));
    try {
      const controller = createAdminController({
        projectRoot: dir,
        firebaseProjectId: 'teste',
        firestoreDatabaseId: '(default)',
        verifyFirebaseIdToken: async () => null,
        getRealtimeAdminSnapshot: () =>
          ({ onlineCount: 0 }) as never,
        broadcastAnnouncement: () => ({
          id: 'x',
          text: '',
          sentTo: 0,
          timestamp: 0,
        }),
        kickClient: () => 0,
        deleteChatMessage: () => false,
      });
      const queue = new ControllerSnapshotQueue();
      // JSON local velho: jogador banido. Postgres novo: admin desbaniu.
      queue.add(
        'admin',
        {
          bannedPlayers: [
            { playerId: 'p1', reason: 'spam', bannedBy: 'a@b.c', bannedAt: 'x' },
          ],
          mutedPlayers: [],
          auditLogs: [
            {
              id: 'log_velho',
              timestamp: '2026-12-28T00:00:00Z',
              adminEmail: 'a@b.c',
              adminUid: 'u1',
              action: 'PLAYER_BAN',
              target: 'p1',
              details: '',
            },
          ],
        },
        OLD
      );
      queue.add(
        'admin',
        {
          bannedPlayers: [],
          mutedPlayers: [],
          auditLogs: [
            {
              id: 'log_novo',
              timestamp: '2026-12-29T00:00:00Z',
              adminEmail: 'a@b.c',
              adminUid: 'u1',
              action: 'PLAYER_UNBAN',
              target: 'p1',
              details: '',
            },
          ],
        },
        NEW
      );
      for (const entry of queue.drain('admin')) {
        controller.restoreSnapshotState(entry.state, { savedAt: entry.savedAt });
      }
      expect(controller.isPlayerBanned('p1')).toBeNull();
      const snap = controller.getSnapshotState() as {
        auditLogs: Array<{ id: string }>;
      };
      // Auditoria: união, mais novo primeiro (não descartado no teto).
      expect(snap.auditLogs.map((a) => a.id)).toEqual(['log_novo', 'log_velho']);

      // Reaplicar o velho depois não ressuscita o banimento.
      controller.restoreSnapshotState(
        {
          bannedPlayers: [
            { playerId: 'p1', reason: 'spam', bannedBy: 'a@b.c', bannedAt: 'x' },
          ],
          mutedPlayers: [],
          auditLogs: [],
        },
        { savedAt: OLD }
      );
      expect(controller.isPlayerBanned('p1')).toBeNull();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('premium: skin/contador/config do novo vencem, conquista une', () => {
    const controller = registerPremiumEconomyRoutes(fakeApp(), {
      getOrCreateWallet: (playerId) => ({
        playerId,
        coins: 0,
        crystals: 0,
        essences: 0,
        fragments: 0,
      }),
      serializeWalletBalances: (w) => ({
        coins: w.coins,
        crystals: w.crystals,
        essences: w.essences,
        fragments: w.fragments,
      }),
      requireAccountSession: () => true,
      isValidPlayerId: (v): v is string => typeof v === 'string',
      claimIdempotencyKey: (key) =>
        typeof key === 'string' ? { ok: true, key } : { ok: false, error: 'x' },
      verifyFirebaseIdToken: async () => null,
      persistFilePath: null,
    });
    const oldState = {
      version: 1,
      playerStates: {
        p1: {
          ...createDefaultPremiumPlayerState(),
          ownedProductIds: ['produto_velho'],
          freeEarnedToday: 50,
          freeEarnedTodayDate: '2026-12-29',
        },
      },
      freeConfig: { dailyCap: 10, weeklyCap: 20, eventBonusMultiplier: 1, enabled: true },
      campaign: {
        id: 'c1',
        title: 'Velha',
        subtitle: '',
        accentColor: '#fff',
        active: true,
        startAt: null,
        endAt: null,
      },
      usedReceiptRefs: ['ref-velha'],
      diamondLedger: [{ id: 'dl_velho', timestamp: 100 }],
      packOrders: [],
      auditLogs: [],
    };
    const newState = {
      version: 1,
      playerStates: {
        p1: {
          ...createDefaultPremiumPlayerState(),
          ownedProductIds: ['produto_novo'],
          freeEarnedToday: 80,
          freeEarnedTodayDate: '2026-12-29',
        },
      },
      freeConfig: { dailyCap: 999, weeklyCap: 999, eventBonusMultiplier: 1, enabled: true },
      campaign: { ...oldState.campaign, title: 'Nova', active: false },
      usedReceiptRefs: ['ref-nova'],
      diamondLedger: [{ id: 'dl_novo', timestamp: 200 }],
      packOrders: [],
      auditLogs: [],
    };
    const queue = new ControllerSnapshotQueue();
    queue.add('premium', oldState, OLD);
    queue.add('premium', newState, NEW);
    for (const entry of queue.drain('premium')) {
      controller.restoreSnapshotState(entry.state, { savedAt: entry.savedAt });
    }
    const snap = controller.getSnapshotState() as {
      playerStates: Record<string, { ownedProductIds: string[]; freeEarnedToday: number }>;
      freeConfig: { dailyCap: number };
      campaign: { active: boolean };
      usedReceiptRefs: string[];
      diamondLedger: Array<{ id: string }>;
    };
    expect(snap.playerStates.p1.ownedProductIds.sort()).toEqual([
      'produto_novo',
      'produto_velho',
    ]);
    expect(snap.playerStates.p1.freeEarnedToday).toBe(80);
    expect(snap.freeConfig.dailyCap).toBe(999);
    expect(snap.campaign.active).toBe(false);
    expect(snap.usedReceiptRefs.sort()).toEqual(['ref-nova', 'ref-velha']);
    expect(snap.diamondLedger.map((e) => e.id)).toEqual(['dl_novo', 'dl_velho']);

    // Snapshot velho reaplicado não regride nada.
    controller.restoreSnapshotState(oldState, { savedAt: OLD });
    const after = controller.getSnapshotState() as typeof snap;
    expect(after.freeConfig.dailyCap).toBe(999);
    expect(after.campaign.active).toBe(false);
    expect(after.playerStates.p1.freeEarnedToday).toBe(80);
  });

  it('monetização: cooldown do novo vence e nunca volta', () => {
    const controller = registerMonetizationRoutes(fakeApp(), {
      persistLedgerPath: null,
    });
    const oldState = {
      version: 1,
      processedTokenHashes: ['a'.repeat(64)],
      usedFirstPurchaseSkus: {},
      adCooldowns: {
        'uid:u1': { lastFreeChestAdAt: 100, lastDailyDoubleDate: '2026-12-28' },
      },
    };
    const newState = {
      version: 1,
      processedTokenHashes: ['b'.repeat(64)],
      usedFirstPurchaseSkus: { 'uid:u1': ['starter_hunter_pack'] },
      adCooldowns: {
        'uid:u1': { lastFreeChestAdAt: 5000, lastDailyDoubleDate: '2026-12-29' },
      },
    };
    controller.restoreSnapshotState(oldState, { savedAt: OLD });
    controller.restoreSnapshotState(newState, { savedAt: NEW });
    controller.restoreSnapshotState(oldState, { savedAt: OLD });
    const snap = controller.getSnapshotState() as {
      processedTokenHashes: string[];
      adCooldowns: Record<string, { lastFreeChestAdAt: number; lastDailyDoubleDate: string }>;
    };
    expect(snap.adCooldowns['uid:u1'].lastFreeChestAdAt).toBe(5000);
    expect(snap.adCooldowns['uid:u1'].lastDailyDoubleDate).toBe('2026-12-29');
    expect(snap.processedTokenHashes.sort()).toEqual(['a'.repeat(64), 'b'.repeat(64)]);
  });

  it('play billing: reembolso do novo vence; velho não desfaz', () => {
    const controller = registerPlayBillingRoutes(fakeApp(), {
      verifyFirebaseIdToken: async () => null,
      persistLedgerPath: null,
    });
    const base = controller.getSnapshotState() as {
      products: Array<Record<string, unknown>>;
    };
    const product = {
      ...base.products[0],
      productId: String(base.products[0].productId),
      active: true,
      updatedAt: OLD,
    };
    const tx = {
      txId: 'tx1',
      orderId: 'ord1',
      tokenHash: 'h',
      uid: 'u1',
      email: '',
      packageName: 'pkg',
      productId: product.productId,
      kind: 'crystals',
      status: 'PURCHASED',
      delivered: false,
      consumed: false,
      acknowledged: false,
      reward: {
        crystalsGranted: 10,
        goldGranted: 0,
        cosmeticId: null,
        cosmeticLabel: null,
        seasonPassId: null,
      },
      createdAt: OLD,
      updatedAt: OLD,
    };
    controller.restoreSnapshotState(
      { version: 1, products: [product], transactions: [tx], auditLogs: [] },
      { savedAt: OLD }
    );
    controller.restoreSnapshotState(
      {
        version: 1,
        products: [{ ...product, active: false, updatedAt: NEW }],
        transactions: [
          { ...tx, status: 'REFUNDED', delivered: true, updatedAt: NEW, refundedAt: NEW },
        ],
        auditLogs: [],
      },
      { savedAt: NEW }
    );
    controller.restoreSnapshotState(
      { version: 1, products: [product], transactions: [tx], auditLogs: [] },
      { savedAt: OLD }
    );
    const snap = controller.getSnapshotState() as {
      products: Array<{ productId: string; active: boolean }>;
      transactions: Array<{ status: string; delivered: boolean }>;
    };
    expect(snap.transactions[0].status).toBe('REFUNDED');
    expect(snap.transactions[0].delivered).toBe(true);
    expect(
      snap.products.find((p) => p.productId === product.productId)?.active
    ).toBe(false);
  });

  it('referral: código do novo vence, claim une e não some', () => {
    const controller = registerReferralRoutes(fakeApp(), {
      verifyFirebaseIdToken: async () => null,
      creditInviter: () => null,
      stateFilePath: '/tmp/darkoria-test-referral-merge-inexistente.json',
    });
    controller.restoreSnapshotState(
      {
        codes: { 'DRK-AAAAAA': { uid: 'u1', playerId: 'p_velho', registeredAt: 1 } },
        claims: {},
      },
      { savedAt: OLD }
    );
    controller.restoreSnapshotState(
      {
        codes: { 'DRK-AAAAAA': { uid: 'u1', playerId: 'p_novo', registeredAt: 1 } },
        claims: {
          u2: {
            code: 'DRK-AAAAAA',
            inviterUid: 'u1',
            inviterPlayerId: 'p_novo',
            claimedAt: 2,
            coins: 1000,
            crystals: 20,
          },
        },
      },
      { savedAt: NEW }
    );
    controller.restoreSnapshotState(
      {
        codes: { 'DRK-AAAAAA': { uid: 'u1', playerId: 'p_velho', registeredAt: 1 } },
        claims: {},
      },
      { savedAt: OLD }
    );
    const snap = controller.getSnapshotState();
    expect(snap.codes['DRK-AAAAAA']?.playerId).toBe('p_novo');
    expect(snap.claims.u2?.inviterPlayerId).toBe('p_novo');
  });

  it('sazonal: evento desativado no novo não ressuscita do velho', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkoria-seasonal-'));
    const eventId = SEASONAL_EVENTS_CATALOG[0].id;
    try {
      const controller = registerSeasonalEventsRoutes(fakeApp(), {
        verifyFirebaseIdToken: async () => null,
        storeFilePath: path.join(dir, 'seasonal.json'),
      });
      const t0 = Date.now();
      const activeOld = createInitialSeasonalEventsState(t0);
      activeOld.events[eventId] = {
        ...activeOld.events[eventId],
        status: 'active',
        startedAtMs: t0,
        endsAtMs: t0 + 7 * 24 * 60 * 60 * 1000,
      };
      // Host reiniciou sem arquivo: estado inicial vazio adota o snapshot.
      controller.restoreSnapshotState(activeOld, { savedAt: t0 });
      let snap = controller.getSnapshotState() as typeof activeOld;
      expect(snap.events[eventId].status).toBe('active');

      const inactiveNew = createInitialSeasonalEventsState(t0 + NEW);
      controller.restoreSnapshotState(inactiveNew, { savedAt: t0 + NEW });
      snap = controller.getSnapshotState() as typeof activeOld;
      expect(snap.events[eventId].status).toBe('inactive');

      // Snapshot velho com evento ativo não ressuscita o desativado.
      controller.restoreSnapshotState(activeOld, { savedAt: t0 });
      snap = controller.getSnapshotState() as typeof activeOld;
      expect(snap.events[eventId].status).toBe('inactive');
      controller.dispose();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('mercado: anúncio vendido não volta a ativo; profissão não some', () => {
    const store = new PlayerMarketStore();
    const listing = {
      id: 'lst1',
      sellerId: 'p1',
      sellerName: 'P1',
      itemId: 'lamina_forjada',
      kind: 'crafted',
      itemName: 'Lâmina Forjada',
      quantity: 1,
      unitPriceCoins: 90,
      totalPriceCoins: 90,
      status: 'active',
      createdAt: OLD,
      expiresAt: OLD + 100000,
      idempotencyKey: 'k1',
    };
    store.loadSnapshot({
      professions: {
        p1: { sellerName: 'P1', state: {}, seededAt: OLD, saleNotices: [] },
      },
      listings: [listing],
    });
    store.mergeSnapshot(
      { professions: {}, listings: [{ ...listing, status: 'sold', soldAt: NEW }] },
      true
    );
    expect(store.listings.get('lst1')?.status).toBe('sold');
    expect(store.professions.has('p1')).toBe(true);
    store.mergeSnapshot({ professions: {}, listings: [listing] }, false);
    expect(store.listings.get('lst1')?.status).toBe('sold');
  });
});

describe('A1/C2 — fiação no servidor e no cliente', () => {
  const server = fs.readFileSync('server.ts', 'utf8');

  it('boot enfileira local e Postgres com savedAt, sem descartar o novo', () => {
    expect(server).toContain('pendingControllerSnapshots.add(key, value, incomingSavedAt)');
    expect(server).toContain('pendingControllerSnapshots.drain(key)');
    expect(server).toContain('planSnapshotApply(appliedSnapshotSavedAt, incomingSavedAt)');
    expect(server).not.toContain('else if (!pendingControllerSnapshots.has(key))');
  });

  it('reset de credencial é só admin autenticado e auditado', () => {
    expect(server).toContain("app.post('/api/admin/guest-credential/reset'");
    expect(server).toContain('adminController.getAdminIdentity(req)');
    expect(server).toContain("'GUEST_CREDENTIAL_RESET'");
    expect(server).toContain('canBindFirebaseToGuest(');
    expect(server).toContain('guest_credential_mismatch');
  });

  it('telemetria tem rate-limit próprio e persistência agrupada', () => {
    expect(server).toContain('telemetryRateLimiter');
    expect(server).toContain("app.post('/api/telemetry', telemetryRateLimiter");
    expect(server).toContain('scheduleTelemetryPersist()');
    expect(server).toContain("req.path !== '/telemetry'");
  });

  it('cliente mostra recuperação e admin tem o reset no painel', () => {
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain('Credencial de convidado não confere');
    expect(app).toContain('Vincular conta Google');
    expect(app).toContain('pedir o reset ao administrador');
    const panel = fs.readFileSync('src/components/AdminCommandCenter.tsx', 'utf8');
    expect(panel).toContain('/api/admin/guest-credential/reset');
    expect(panel).toContain('Resetar credencial de convidado');
  });
});
