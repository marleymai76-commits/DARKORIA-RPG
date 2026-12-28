import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BATTLE_PASS_MAX_LEVEL,
  claimPendingBattlePassLocally,
  createDefaultBattlePassState,
  getBattlePassRewardForLevel,
  getClaimableBattlePassCount,
  normalizeBattlePassState,
} from '../data/battlePass';
import { rollChestEquipment } from '../data/equipment';
import { createDefaultProfile } from '../services/storage';

describe('Passe de Batalha — Níveis Bónus (>30), Resgate em Lote & Anti-Duplicação', () => {
  it('gera recompensa padrão válida para qualquer nível bónus acima de 30 sem retornar undefined', () => {
    for (const bonusLvl of [31, 32, 36, 55, 120]) {
      const freeReward = getBattlePassRewardForLevel(bonusLvl, 'free');
      const premReward = getBattlePassRewardForLevel(bonusLvl, 'premium');
      expect(freeReward).toBeDefined();
      expect(premReward).toBeDefined();
      expect(freeReward.kind).toBe('chest');
      expect(freeReward.label).toContain(`#${bonusLvl - BATTLE_PASS_MAX_LEVEL}`);
    }

    const normalizedOverflow = normalizeBattlePassState({
      ...createDefaultBattlePassState(),
      level: 36,
    });
    expect(normalizedOverflow.level).toBe(BATTLE_PASS_MAX_LEVEL);
    expect(normalizedOverflow.bonusLevel).toBe(6);
    expect(getClaimableBattlePassCount(normalizedOverflow)).toBe(36);
  });

  it('resgata 6 níveis gratuitos + níveis bónus no fallback local sem duplicar recompensas ao clicar novamente', () => {
    const base = createDefaultProfile();
    const profileAtLv6 = {
      ...base,
      battlePass: {
        ...createDefaultBattlePassState(),
        level: 6,
        isPremium: false,
        claimedFreeLevels: [],
        claimedPremiumLevels: [],
      },
    };

    const firstClaim = claimPendingBattlePassLocally(profileAtLv6, {
      rollChest: rollChestEquipment,
      maxEquipmentSlots: 120,
    });

    expect(firstClaim.claimedCount).toBe(6);
    expect(firstClaim.nextProfile.battlePass?.claimedFreeLevels).toEqual([1, 2, 3, 4, 5, 6]);
    // 250 + 320 dos níveis de ouro + prêmio de raridade do baú raro
    // do nível 5 (50–100 de ouro garantido, regra do dono).
    expect(firstClaim.nextProfile.coins).toBeGreaterThanOrEqual(base.coins + 250 + 320 + 50);
    expect(firstClaim.nextProfile.coins).toBeLessThanOrEqual(base.coins + 250 + 320 + 100);
    expect(firstClaim.nextProfile.campaign.elementalEssence).toBe(
      base.campaign.elementalEssence + 35 + 45
    );
    expect(firstClaim.rolledItems.length).toBe(1);
    expect(firstClaim.nextProfile.inventory.length).toBe(base.inventory.length + 1);
    expect(getClaimableBattlePassCount(firstClaim.nextProfile.battlePass)).toBe(0);

    // Segundo resgate não duplica moedas, baús nem níveis
    const secondClaim = claimPendingBattlePassLocally(firstClaim.nextProfile, {
      rollChest: rollChestEquipment,
      maxEquipmentSlots: 120,
    });
    expect(secondClaim.claimedCount).toBe(0);
    expect(secondClaim.nextProfile.coins).toBe(firstClaim.nextProfile.coins);
    expect(secondClaim.nextProfile.inventory.length).toBe(firstClaim.nextProfile.inventory.length);
  });

  it('resgata 6 Níveis Bónus após o Nível 30 acumulando Ouro, Essências e Pedras sem duplicação', () => {
    const base = createDefaultProfile();
    const all30 = Array.from({ length: 30 }, (_, idx) => idx + 1);
    const profileAtBonus6 = {
      ...base,
      battlePass: {
        ...createDefaultBattlePassState(),
        level: 30,
        bonusLevel: 6,
        claimedBonusLevels: 0,
        isPremium: true,
        claimedFreeLevels: all30,
        claimedPremiumLevels: all30,
      },
    };

    expect(getClaimableBattlePassCount(profileAtBonus6.battlePass)).toBe(6);
    const claimBonus = claimPendingBattlePassLocally(profileAtBonus6, {
      rollChest: rollChestEquipment,
      maxEquipmentSlots: 120,
    });

    expect(claimBonus.claimedCount).toBe(6);
    expect(claimBonus.bonusChests).toHaveLength(6);
    expect(claimBonus.nextProfile.battlePass?.claimedBonusLevels).toBe(6);
    expect(claimBonus.nextProfile.coins).toBeGreaterThan(base.coins);
    expect(claimBonus.nextProfile.campaign.elementalEssence).toBeGreaterThan(
      base.campaign.elementalEssence
    );
    expect(claimBonus.nextProfile.economy?.bag?.['spc_enchant_stone'] ?? 0).toBeGreaterThanOrEqual(
      12
    );
    expect(getClaimableBattlePassCount(claimBonus.nextProfile.battlePass)).toBe(0);

    const repeatBonus = claimPendingBattlePassLocally(claimBonus.nextProfile);
    expect(repeatBonus.claimedCount).toBe(0);
    expect(repeatBonus.bonusChests).toHaveLength(0);
  });

  it('esconde barra de Evento Mundial no Passe de Batalha, corrige ícone de erro e evita corte do título', () => {
    const bpSrc = fs.readFileSync(path.resolve('src/components/BattlePassScreen.tsx'), 'utf8');
    expect(bpSrc).toContain('AlertTriangle');
    expect(bpSrc).toContain('feedback.ok ? (');
    expect(bpSrc).not.toMatch(/<h1[^>]*truncate[^>]*>/);

    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    expect(appSrc).toContain("screen !== 'battle_pass'");
    expect(appSrc).toContain('endpoint_unavailable');
  });

  it('classifica HTTP 404 não-JSON em /api/progression/claim como endpoint_unavailable/local_offline para fallback limpo', async () => {
    const { economyApiService } = await import('../services/economyApi');
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/session')) {
        return new Response(
          JSON.stringify({
            ok: true,
            playerId: 'hunter_nedilvn8',
            authMode: 'guest',
            sessionToken: 'tok_test',
            wsToken: 'tok_test',
            exp: Date.now() + 3600_000,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/progression/claim')) {
        return new Response('<html>404 Not Found</html>', {
          status: 404,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const res = await economyApiService.claimProgression({
        playerId: 'hunter_nedilvn8',
        action: 'bp_claim_all',
        payload: { clientBpLevel: 30, clientBpBonusLevel: 6 },
      });
      expect(res.ok).toBe(false);
      expect(res.offline).toBe(true);
      expect(res.persistenceStatus).toBe('local_offline');
      expect(res.httpStatus).toBe(404);
      expect(res.error).toBe('endpoint_unavailable');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('preserva erro estruturado JSON 404 do servidor (ex.: daily_mission_not_found) como server_synced', async () => {
    const { economyApiService } = await import('../services/economyApi');
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/session')) {
        return new Response(
          JSON.stringify({
            ok: true,
            playerId: 'hunter_domain404',
            authMode: 'guest',
            sessionToken: 'tok_test',
            wsToken: 'tok_test',
            exp: Date.now() + 3600_000,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/progression/claim')) {
        return new Response(
          JSON.stringify({ ok: false, error: 'daily_mission_not_found' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const res = await economyApiService.claimProgression({
        playerId: 'hunter_domain404',
        action: 'mission_daily',
        payload: { missionId: 'missing' },
      });
      expect(res.ok).toBe(false);
      expect(res.offline).toBe(false);
      expect(res.persistenceStatus).toBe('server_synced');
      expect(res.httpStatus).toBe(404);
      expect(res.error).toBe('daily_mission_not_found');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

