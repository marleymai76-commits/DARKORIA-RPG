import { describe, expect, it } from 'vitest';
import {
  ascendEquipmentRarity,
  EQUIPMENT_CATALOG,
  getDismantleDuplicateLv1Candidates,
  getEquipmentDismantleValue,
  instantiateEquipment,
} from '../data/equipment';
import {
  applyMatchResultToProfile,
  createDefaultProfile,
  getCombinedHeroCombatStats,
  grantAccountXp,
  grantDragonXp,
  normalizeEconomyState,
  normalizeProfile,
} from '../services/storage';
import { PlayerProfile } from '../types/game';

describe('Persistência, Normalização de Save e Economia/Equipamentos', () => {
  it('mantém retrocompatibilidade e corrige saves v1, parciais ou corrompidos', () => {
    const emptyNorm = normalizeProfile(null);
    expect(emptyNorm.schemaVersion).toBe(3);
    expect(emptyNorm.selectedHeroId).toBe('kael');

    const starter = createDefaultProfile();
    const weaponId = starter.inventory.find((i) => i.slot === 'weapon')!.instanceId;

    const legacyV1: Partial<PlayerProfile> = {
      schemaVersion: 1,
      playerName: '   ',
      selectedHeroId: 'heroi_inexistente' as PlayerProfile['selectedHeroId'],
      selectedMapId: 'mapa_inexistente' as PlayerProfile['selectedMapId'],
      unlockedHeroes: ['lunara'],
      coins: undefined,
      crystals: -50,
      inventory: starter.inventory,
      equipped: {
        weapon: weaponId,
        armor: weaponId, // duplicata proposital em outro slot
        helm: 'item_fantasma',
        boots: null,
        amulet: null,
        relic: null,
      },
      settings: {
        ...starter.settings,
        matchDurationSec: 180,
      },
    };

    const normalized = normalizeProfile(legacyV1);
    expect(normalized.schemaVersion).toBe(3);
    expect(normalized.unlockedHeroes).toContain('kael');
    expect(normalized.selectedHeroId).toBe('kael');
    expect(normalized.selectedMapId).toBe('cursed_forest');
    expect(Number.isFinite(normalized.coins)).toBe(true);
    expect(normalized.coins).toBe(starter.coins);
    expect(normalized.crystals).toBe(0);
    // Deduplicação de slot equipado e remoção de item inexistente
    expect(normalized.equipped.weapon).toBe(weaponId);
    expect(normalized.equipped.armor).toBeNull();
    expect(normalized.equipped.helm).toBeNull();
    // Migração v1->v3 de duração padrão 180 -> 600
    expect(normalized.settings.matchDurationSec).toBe(600);
  });

  it('normaliza economia com limites seguros de inventário, buffs e estoque diário', () => {
    const economy = normalizeEconomyState({
      bag: { pot_health: 5000, mat_dark_ore: -3 },
      activePotionBuffs: { strength: 99, speed: -1 },
      stockResetDate: '1999-01-01',
      stockPurchasesToday: { chest_hunter: 99 },
      dailyRewardStreak: 42,
      maxEquipmentSlots: 999,
    });

    expect(economy.bag.pot_health).toBe(999);
    expect(economy.bag.mat_dark_ore).toBeUndefined();
    expect(economy.activePotionBuffs.strength).toBe(20);
    expect(economy.activePotionBuffs.speed).toBeUndefined();
    expect(economy.stockPurchasesToday).toEqual({});
    expect(economy.dailyRewardStreak).toBe(7);
    expect(economy.maxEquipmentSlots).toBe(240);
  });

  it('agrega atributos de herói, equipamentos, buffs de poção e respeita tetos de segurança', () => {
    const profile = createDefaultProfile();
    profile.heroLevels.kael = 8;
    profile.campaign.fiveDragonsMasteryClaimed = true;
    profile.economy = normalizeEconomyState({
      ...profile.economy,
      activePotionBuffs: { strength: 10, resistance: 2, speed: 1 },
    });

    const stats = getCombinedHeroCombatStats(profile, 'kael');
    const baseStats = getCombinedHeroCombatStats(createDefaultProfile(), 'kael');

    expect(stats.damage).toBeGreaterThan(baseStats.damage);
    expect(stats.maxHp).toBeGreaterThan(baseStats.maxHp);
    expect(stats.armor).toBeLessThanOrEqual(0.65);
    expect(stats.critChance).toBeLessThanOrEqual(0.85);
  });

  it('protege itens equipados, encantados e evoluídos na detecção de duplicatas para desmonte', () => {
    const tpl = EQUIPMENT_CATALOG.find((e) => e.templateId === 'wpn_iron_blade')!;
    const eqItem = instantiateEquipment(tpl, 1);
    const dupA = instantiateEquipment(tpl, 1);
    const dupB = instantiateEquipment(tpl, 1);
    const upgraded = instantiateEquipment(tpl, 2);

    const summary = getDismantleDuplicateLv1Candidates(
      [eqItem, dupA, dupB, upgraded],
      { weapon: eqItem.instanceId }
    );

    expect(summary.duplicateIds.has(eqItem.instanceId)).toBe(false);
    expect(summary.duplicateIds.has(upgraded.instanceId)).toBe(false);
    expect(summary.duplicateIds.has(dupA.instanceId)).toBe(true);
    expect(summary.duplicateIds.has(dupB.instanceId)).toBe(true);
    expect(summary.totalGold).toBe(
      getEquipmentDismantleValue(dupA) + getEquipmentDismantleValue(dupB)
    );

    const ascended = ascendEquipmentRarity(upgraded);
    expect(ascended.rarity).toBe('incomum');
    expect(ascended.bonuses.damagePct).toBeGreaterThan(upgraded.bonuses.damagePct ?? 0);
  });

  it('aplica resultados de partida e progressão de XP de conta/dragão corretamente', () => {
    const profile = createDefaultProfile();
    const initialCoins = profile.coins;
    const initialCrystals = profile.crystals;

    const updated = applyMatchResultToProfile(profile, {
      victory: true,
      victoryType: 'boss_slain',
      heroId: 'kael',
      mapId: 'cursed_forest',
      bossId: 'drakor',
      kills: 45,
      damageDealt: 12500,
      durationPlayedSec: 210,
      totalDurationSec: 600,
      levelReached: 6,
      bossDefeated: true,
      specialCasts: 7,
      rewards: {
        coins: 250,
        crystals: 18,
        accountXp: 400,
        heroXp: 300,
        elementalEssence: 12,
        dragonXp: 0,
        incubationGain: 0,
        ancestralFragments: 2,
      },
    });

    expect(updated.coins).toBe(initialCoins + 250);
    expect(updated.crystals).toBe(initialCrystals + 18);
    expect(updated.accountLevel).toBeGreaterThan(1);
    expect(updated.stats.matchesWon).toBe(1);
    expect(updated.stats.bossesDefeated).toBe(1);
    expect(updated.matchHistory.length).toBe(1);

    const accRes = grantAccountXp(profile, 2000);
    expect(accRes.leveledUp).toBe(true);
    expect(accRes.accountLevel).toBeGreaterThan(2);

    const dragonRes = grantDragonXp(
      {
        ...profile.campaign.dragons.ignar,
        unlocked: true,
        level: 1,
        xp: 0,
      },
      999999
    );
    expect(dragonRes.leveledUp).toBe(true);
    expect(dragonRes.dragon.xp).toBe(0);
  });
});
