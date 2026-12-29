import { describe, expect, it } from 'vitest';
import type { Express } from 'express';
import { registerReferralRoutes } from '../server/referralRoutes';
import { registerMonetizationRoutes } from '../server/monetizationRoutes';

function fakeApp(): Express {
  return {
    get: () => undefined,
    post: () => undefined,
  } as unknown as Express;
}

describe('A1 — estados fora do Postgres entram no snapshot', () => {
  it('referral: restaura códigos/resgates do snapshot sem apagar locais', () => {
    const controller = registerReferralRoutes(fakeApp(), {
      verifyFirebaseIdToken: async () => null,
      creditInviter: () => null,
      stateFilePath: '/tmp/darkoria-test-referral-inexistente.json',
    });
    controller.restoreSnapshotState({
      codes: {
        DRGAAAA1: { uid: 'uid1', playerId: 'p1', registeredAt: 1 },
      },
      claims: {
        uid2: { code: 'DRGAAAA1', inviterUid: 'uid1', inviterPlayerId: 'p1', claimedAt: 2, coins: 1000, crystals: 20 },
      },
    });
    const snap = controller.getSnapshotState();
    expect(snap.codes.DRGAAAA1?.uid).toBe('uid1');
    expect(snap.claims.uid2?.inviterUid).toBe('uid1');
    // Restaurar de novo (snapshot antigo) não apaga nada.
    controller.restoreSnapshotState({ codes: {}, claims: {} });
    expect(controller.getSnapshotState().codes.DRGAAAA1).toBeDefined();
    controller.restoreSnapshotState(null);
    expect(controller.getSnapshotState().claims.uid2).toBeDefined();
  });

  it('monetização: anti-replay e bônus usados sobrevivem via snapshot', () => {
    const controller = registerMonetizationRoutes(fakeApp(), {
      persistLedgerPath: null,
    });
    const hash = 'a'.repeat(64);
    controller.restoreSnapshotState({
      version: 1,
      processedTokenHashes: [hash, 'invalido'],
      usedFirstPurchaseSkus: { 'uid:u1': ['starter_hunter_pack', 'sku_falso'] },
      adCooldowns: {
        'uid:u1': { lastFreeChestAdAt: 123, lastDailyDoubleDate: '2026-12-29' },
      },
    });
    const snap = controller.getSnapshotState() as {
      processedTokenHashes: string[];
      usedFirstPurchaseSkus: Record<string, string[]>;
      adCooldowns: Record<string, unknown>;
    };
    expect(snap.processedTokenHashes).toContain(hash);
    expect(snap.processedTokenHashes).not.toContain('invalido');
    expect(snap.usedFirstPurchaseSkus['uid:u1']).toEqual(['starter_hunter_pack']);
    expect(snap.adCooldowns['uid:u1']).toBeDefined();
  });
});
