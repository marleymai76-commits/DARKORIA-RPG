import { describe, expect, it } from 'vitest';
import {
  CHEST_RARITY_REWARDS,
  applyChestBonusToProfile,
  chestRarityForTier,
  chestSkinPool,
  describeChestBonus,
  dragonChestRarity,
  rollChestBonus,
} from '../data/chestRewards';
import { DRAGON_SKINS, HERO_SKINS } from '../data/skins';
import type { ItemRarity, PlayerProfile } from '../types/game';

const RARITIES: ItemRarity[] = [
  'comum',
  'incomum',
  'raro',
  'epico',
  'lendario',
  'mitico',
  'ancestral',
];

describe('prêmios de baú por raridade (regra do dono)', () => {
  it('raridade maior paga mais ouro, mais cristais e mais chance de skin', () => {
    for (let i = 1; i < RARITIES.length; i++) {
      const prev = CHEST_RARITY_REWARDS[RARITIES[i - 1]];
      const curr = CHEST_RARITY_REWARDS[RARITIES[i]];
      expect(curr.coinsMin).toBeGreaterThan(prev.coinsMin);
      expect(curr.crystalsMax).toBeGreaterThanOrEqual(prev.crystalsMax);
      expect(curr.skinChancePct).toBeGreaterThan(prev.skinChancePct);
    }
  });

  it('todo baú dá ouro e cristais garantidos, dentro da faixa da raridade', () => {
    for (const rarity of RARITIES) {
      const def = CHEST_RARITY_REWARDS[rarity];
      for (const roll of [0, 0.5, 0.999]) {
        const bonus = rollChestBonus(rarity, {}, () => roll);
        expect(bonus.coins).toBeGreaterThanOrEqual(def.coinsMin);
        expect(bonus.coins).toBeLessThanOrEqual(def.coinsMax);
        expect(bonus.crystals).toBeGreaterThanOrEqual(1);
        expect(bonus.crystals).toBeLessThanOrEqual(def.crystalsMax);
      }
    }
  });

  it('não quebra a economia: prêmio abaixo do custo dos baús da Loja', () => {
    // Servidor: Baú do Caçador custa 220 ouro, Baú Arcano 30 cristais.
    expect(CHEST_RARITY_REWARDS[chestRarityForTier('hunter')].coinsMax).toBeLessThan(220);
    expect(CHEST_RARITY_REWARDS[chestRarityForTier('arcane')].crystalsMax).toBeLessThan(30);
  });

  it('skin só sai do conjunto ganhável jogando (nunca premium/exclusiva)', () => {
    const pool = chestSkinPool();
    expect(pool.length).toBeGreaterThan(0);
    const all = [...HERO_SKINS, ...DRAGON_SKINS];
    for (const candidate of pool) {
      const def = all.find((s) => s.id === candidate.id);
      expect(def).toBeTruthy();
      expect(def?.seasonExclusive).not.toBe(true);
      expect(def?.unlock.kind).not.toBe('premium_product');
      if (def?.unlock.kind === 'battle_pass') {
        expect(def.unlock.track).toBe('free');
      }
    }
  });

  it('acerto de skin entrega skin que o jogador ainda não tem', () => {
    // rng 0 = sempre acerta a chance e pega a primeira do conjunto.
    const bonus = rollChestBonus('ancestral', {}, () => 0);
    expect(bonus.skinName).toBeTruthy();
    expect(bonus.heroSkinId ?? bonus.dragonSkinId).toBeTruthy();
    expect(describeChestBonus(bonus)).toContain('SKIN');
  });

  it('quem já tem todas as skins do baú recebe cristais extras', () => {
    const pool = chestSkinPool();
    const bonus = rollChestBonus(
      'ancestral',
      {
        heroSkinIds: pool.filter((c) => c.kind === 'hero').map((c) => c.id),
        dragonSkinIds: pool.filter((c) => c.kind === 'dragon').map((c) => c.id),
      },
      () => 0
    );
    expect(bonus.skinName).toBeUndefined();
    expect(bonus.duplicateCrystals).toBe(
      CHEST_RARITY_REWARDS.ancestral.duplicateCrystals
    );
  });

  it('raridade do Baú do Dragão sobe com as horas acumuladas', () => {
    expect(dragonChestRarity(1)).toBe('incomum');
    expect(dragonChestRarity(2)).toBe('raro');
    expect(dragonChestRarity(6)).toBe('epico');
    expect(dragonChestRarity(12)).toBe('lendario');
  });

  it('aplicar ao perfil soma ouro/cristais e concede a skin (só visual)', () => {
    const profile = {
      coins: 100,
      crystals: 10,
      skins: undefined,
      battlePass: undefined,
      premiumEconomy: undefined,
    } as unknown as PlayerProfile;
    const bonus = rollChestBonus('ancestral', {}, () => 0);
    const next = applyChestBonusToProfile(profile, bonus);
    expect(next.coins).toBe(100 + bonus.coins);
    expect(next.crystals).toBe(10 + bonus.crystals + bonus.duplicateCrystals);
    const owned = [
      ...(next.skins?.ownedHeroSkinIds ?? []),
      ...(next.skins?.ownedDragonSkinIds ?? []),
    ];
    expect(owned).toContain(bonus.heroSkinId ?? bonus.dragonSkinId);
  });
});
