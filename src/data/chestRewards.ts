import type { ItemRarity, PlayerProfile } from '../types/game.ts';
import { DRAGON_SKINS, HERO_SKINS, grantCosmetics } from './skins.ts';

/**
 * Prêmios de baú por raridade (regra do dono, 2026-12-28):
 * ao abrir QUALQUER baú, o jogador recebe ouro e diamantes
 * (cristais) garantidos e uma chance de skin — tudo de acordo
 * com a raridade do baú. Quanto mais raro o baú, maior o ouro,
 * mais cristais e maior a chance de skin.
 *
 * Equilíbrio (não quebra a economia, não dá poder):
 *  - os valores ficam abaixo do custo dos baús da Loja
 *    (Caçador 220 ouro / Arcano 30 cristais no servidor);
 *  - skin é só visual, nunca poder;
 *  - o sorteio só entrega skin que o jogador ainda não tem,
 *    de um conjunto que já é ganhável jogando (contratos do
 *    Objetivo do dia e trilha grátis do Passe). Skin premium
 *    da Loja de Cristais, trilha premium e exclusiva de
 *    temporada NUNCA saem de baú;
 *  - se o jogador já tem todas as skins do conjunto, o acerto
 *    vira cristais extras (ninguém recebe prêmio vazio).
 */

export interface ChestRarityRewardDef {
  coinsMin: number;
  coinsMax: number;
  crystalsMin: number;
  crystalsMax: number;
  /** Chance de skin em % (0–100). */
  skinChancePct: number;
  /** Cristais extras quando já tem todas as skins do conjunto. */
  duplicateCrystals: number;
}

export const CHEST_RARITY_REWARDS: Record<ItemRarity, ChestRarityRewardDef> = {
  comum: { coinsMin: 15, coinsMax: 35, crystalsMin: 1, crystalsMax: 1, skinChancePct: 1, duplicateCrystals: 3 },
  incomum: { coinsMin: 30, coinsMax: 60, crystalsMin: 1, crystalsMax: 2, skinChancePct: 2, duplicateCrystals: 5 },
  raro: { coinsMin: 50, coinsMax: 100, crystalsMin: 2, crystalsMax: 3, skinChancePct: 4, duplicateCrystals: 8 },
  epico: { coinsMin: 90, coinsMax: 180, crystalsMin: 3, crystalsMax: 6, skinChancePct: 7, duplicateCrystals: 12 },
  lendario: { coinsMin: 160, coinsMax: 320, crystalsMin: 5, crystalsMax: 10, skinChancePct: 12, duplicateCrystals: 20 },
  mitico: { coinsMin: 300, coinsMax: 600, crystalsMin: 10, crystalsMax: 20, skinChancePct: 25, duplicateCrystals: 35 },
  ancestral: { coinsMin: 500, coinsMax: 1000, crystalsMin: 18, crystalsMax: 35, skinChancePct: 40, duplicateCrystals: 50 },
};

export interface ChestBonusReward {
  rarity: ItemRarity;
  coins: number;
  crystals: number;
  skinChancePct: number;
  heroSkinId?: string;
  dragonSkinId?: string;
  skinName?: string;
  /** >0 quando acertou a skin mas já tinha todas: vira cristais. */
  duplicateCrystals: number;
}

/** Raridade de cada baú conhecido do jogo. */
export function chestRarityForTier(tier: 'hunter' | 'arcane'): ItemRarity {
  return tier === 'arcane' ? 'lendario' : 'raro';
}

/** Baú Dracônico de Endgame (Passe): raridade épica, como no catálogo. */
export const ENDGAME_CHEST_RARITY: ItemRarity = 'epico';

/** Cofre Sombrio (chave de masmorra): raridade rara. */
export const DARK_COFFER_RARITY: ItemRarity = 'raro';

/** Baú do Dragão: a raridade sobe com as horas acumuladas (teto 12h). */
export function dragonChestRarity(hoursAccumulated: number): ItemRarity {
  const hours = Math.max(0, Math.min(12, hoursAccumulated));
  if (hours >= 12) return 'lendario';
  if (hours >= 6) return 'epico';
  if (hours >= 2) return 'raro';
  return 'incomum';
}

interface ChestSkinCandidate {
  kind: 'hero' | 'dragon';
  id: string;
  name: string;
}

/** Skins que podem sair de baú: só as ganháveis jogando de graça. */
export function chestSkinPool(): ChestSkinCandidate[] {
  const earnable = (unlock: { kind: string; track?: string }, seasonExclusive?: boolean) =>
    !seasonExclusive &&
    (unlock.kind === 'contracts' ||
      (unlock.kind === 'battle_pass' && unlock.track === 'free'));
  return [
    ...HERO_SKINS.filter((s) => earnable(s.unlock, s.seasonExclusive)).map(
      (s): ChestSkinCandidate => ({ kind: 'hero', id: s.id, name: s.name })
    ),
    ...DRAGON_SKINS.filter((s) => earnable(s.unlock, s.seasonExclusive)).map(
      (s): ChestSkinCandidate => ({ kind: 'dragon', id: s.id, name: s.name })
    ),
  ];
}

function rollRange(min: number, max: number, rng: () => number): number {
  if (max <= min) return min;
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Sorteia o prêmio de raridade de um baú. Ouro e cristais sempre
 * vêm; a skin vem na chance da raridade e só se ainda não tiver.
 */
export function rollChestBonus(
  rarity: ItemRarity,
  owned: {
    heroSkinIds?: string[];
    dragonSkinIds?: string[];
    ownedHeroSkinIds?: string[];
    ownedDragonSkinIds?: string[];
  } = {},
  rng: () => number = Math.random
): ChestBonusReward {
  const def = CHEST_RARITY_REWARDS[rarity] ?? CHEST_RARITY_REWARDS.comum;
  const bonus: ChestBonusReward = {
    rarity,
    coins: rollRange(def.coinsMin, def.coinsMax, rng),
    crystals: rollRange(def.crystalsMin, def.crystalsMax, rng),
    skinChancePct: def.skinChancePct,
    duplicateCrystals: 0,
  };
  if (rng() * 100 < def.skinChancePct) {
    const ownedHero = new Set([
      ...(owned.heroSkinIds ?? []),
      ...(owned.ownedHeroSkinIds ?? []),
    ]);
    const ownedDragon = new Set([
      ...(owned.dragonSkinIds ?? []),
      ...(owned.ownedDragonSkinIds ?? []),
    ]);
    const missing = chestSkinPool().filter((c) =>
      c.kind === 'hero' ? !ownedHero.has(c.id) : !ownedDragon.has(c.id)
    );
    if (missing.length === 0) {
      bonus.duplicateCrystals = def.duplicateCrystals;
    } else {
      const picked = missing[Math.floor(rng() * missing.length)];
      if (picked.kind === 'hero') bonus.heroSkinId = picked.id;
      else bonus.dragonSkinId = picked.id;
      bonus.skinName = picked.name;
    }
  }
  return bonus;
}

/** Aplica o prêmio ao perfil local (fallback sem servidor). */
export function applyChestBonusToProfile(
  profile: PlayerProfile,
  bonus: ChestBonusReward
): PlayerProfile {
  const withCurrency: PlayerProfile = {
    ...profile,
    coins: profile.coins + bonus.coins,
    crystals: profile.crystals + bonus.crystals + bonus.duplicateCrystals,
  };
  if (!bonus.heroSkinId && !bonus.dragonSkinId) return withCurrency;
  return grantCosmetics(withCurrency, {
    heroSkinIds: bonus.heroSkinId ? [bonus.heroSkinId] : undefined,
    dragonSkinIds: bonus.dragonSkinId ? [bonus.dragonSkinId] : undefined,
  });
}

/** Texto curto do prêmio para a mensagem de abertura do baú. */
export function describeChestBonus(bonus: ChestBonusReward): string {
  const parts = [`+${bonus.coins} Ouro`, `+${bonus.crystals} Cristais`];
  if (bonus.skinName) parts.push(`SKIN: ${bonus.skinName} (só visual)`);
  if (bonus.duplicateCrystals > 0) {
    parts.push(`+${bonus.duplicateCrystals} Cristais (já tem todas as skins do baú)`);
  }
  return parts.join(' · ');
}
