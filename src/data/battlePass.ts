import { grantCosmetics, skinCollectionOf } from './skins.ts';
import {
  ENDGAME_CHEST_RARITY,
  rollChestBonus,
} from './chestRewards.ts';
import type {
  BattlePassState,
  DragonId,
  EquipmentItem,
  HeroId,
  ItemRarity,
  PlayerProfile,
} from '../types/game.ts';

export const BATTLE_PASS_SEASON_ID = 'season_1_dragons' as const;
export const BATTLE_PASS_SEASON_TITLE = 'Temporada 1: A Lenda dos Cinco Dragões';
export const BATTLE_PASS_MAX_LEVEL = 30;
export const BATTLE_PASS_BONUS_XP_PER_LEVEL = 550;
export const BATTLE_PASS_PREMIUM_COST_CRYSTALS = 450;
export const BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS = 65;
export const BATTLE_PASS_PREMIUM_XP_BONUS = 0.25;
export const BATTLE_PASS_SOVEREIGN_TITLE_ID = 'soberano_cinco_dragoes';

export interface EndgameDragonChestReward {
  coins: number;
  /** Diamantes (cristais) do prêmio de raridade do baú. */
  crystals: number;
  elementalEssence: number;
  enchantStones: number;
  ancestralFragments: number;
  bonusLevelIndex: number;
  /** Skin sorteada pelo prêmio de raridade (só visual), se acertar. */
  heroSkinId?: string;
  dragonSkinId?: string;
  skinName?: string;
}

export type BattlePassRewardKind =
  | 'coins'
  | 'crystals'
  | 'essence'
  | 'fragments'
  | 'bag_item'
  | 'chest'
  | 'equipment'
  | 'dragon_unlock'
  | 'hero_unlock'
  | 'hero_skin'
  | 'dragon_skin'
  | 'emote'
  | 'title';

export interface BattlePassReward {
  kind: BattlePassRewardKind;
  label: string;
  subtitle?: string;
  rarity: ItemRarity;
  amount?: number;
  bagItemId?: string;
  chestTier?: 'hunter' | 'arcane';
  equipmentTemplateId?: string;
  dragonId?: DragonId;
  dragonNumber?: 2 | 3 | 4 | 5;
  heroId?: HeroId;
  unlockHeroId?: HeroId;
  duplicateCrystals?: number;
  unlockTitleId?: string;
  unlockTitleName?: string;
  /** Skins de herói concedidas (só visual, nunca poder). */
  heroSkinIds?: string[];
  /** Skins de dragão concedidas (só visual, nunca poder). */
  dragonSkinIds?: string[];
  emoteId?: string;
}

export interface BattlePassTier {
  level: number;
  isMilestone?: boolean;
  free: BattlePassReward;
  premium: BattlePassReward;
}

export function getBattlePassXpForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.min(BATTLE_PASS_MAX_LEVEL, Math.floor(level)));
  return 140 + (safeLevel - 1) * 28;
}

export function getBattlePassCurrentXpRequirement(state: BattlePassState): number {
  return state.level >= BATTLE_PASS_MAX_LEVEL
    ? BATTLE_PASS_BONUS_XP_PER_LEVEL
    : getBattlePassXpForLevel(state.level);
}

export function createDefaultBattlePassState(): BattlePassState {
  return {
    seasonId: BATTLE_PASS_SEASON_ID,
    level: 1,
    xp: 0,
    isPremium: false,
    claimedFreeLevels: [],
    claimedPremiumLevels: [],
    bonusLevel: 0,
    claimedBonusLevels: 0,
  };
}

export function normalizeBattlePassState(
  raw: Partial<BattlePassState> | undefined
): BattlePassState {
  const fallback = createDefaultBattlePassState();
  if (!raw || typeof raw !== 'object') return fallback;

  const rawLevelNum = Math.floor(Number(raw.level) || 1);
  const level = Math.max(
    1,
    Math.min(BATTLE_PASS_MAX_LEVEL, rawLevelNum)
  );
  const overflowBonus =
    rawLevelNum > BATTLE_PASS_MAX_LEVEL ? rawLevelNum - BATTLE_PASS_MAX_LEVEL : 0;
  const bonusLevel =
    level >= BATTLE_PASS_MAX_LEVEL
      ? Math.max(0, Math.floor(Number(raw.bonusLevel) || 0), overflowBonus)
      : 0;
  const claimedBonusLevels =
    level >= BATTLE_PASS_MAX_LEVEL
      ? Math.max(0, Math.min(bonusLevel, Math.floor(Number(raw.claimedBonusLevels) || 0)))
      : 0;

  const xpRequired =
    level >= BATTLE_PASS_MAX_LEVEL
      ? BATTLE_PASS_BONUS_XP_PER_LEVEL
      : getBattlePassXpForLevel(level);
  const xp = Math.max(0, Math.min(xpRequired - 1, Math.floor(Number(raw.xp) || 0)));

  const sanitizeClaimed = (arr: unknown): number[] => {
    if (!Array.isArray(arr)) return [];
    return Array.from(
      new Set(
        arr
          .map((v) => Math.floor(Number(v)))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= BATTLE_PASS_MAX_LEVEL)
      )
    ).sort((a, b) => a - b);
  };

  return {
    seasonId: BATTLE_PASS_SEASON_ID,
    level,
    xp,
    isPremium: Boolean(raw.isPremium),
    claimedFreeLevels: sanitizeClaimed(raw.claimedFreeLevels),
    claimedPremiumLevels: sanitizeClaimed(raw.claimedPremiumLevels),
    bonusLevel,
    claimedBonusLevels,
  };
}

export function grantBattlePassXp(
  rawState: Partial<BattlePassState> | undefined,
  baseXp: number
): {
  state: BattlePassState;
  effectiveXp: number;
  levelsGained: number;
  bonusLevelsGained: number;
} {
  const current = normalizeBattlePassState(rawState);
  const safeBase = Math.max(0, Math.round(baseXp));
  if (safeBase <= 0) {
    return { state: current, effectiveXp: 0, levelsGained: 0, bonusLevelsGained: 0 };
  }

  const effectiveXp = current.isPremium
    ? Math.round(safeBase * (1 + BATTLE_PASS_PREMIUM_XP_BONUS))
    : safeBase;

  let level = current.level;
  let xp = current.xp + effectiveXp;
  let levelsGained = 0;
  let bonusLevel = current.bonusLevel ?? 0;
  let bonusLevelsGained = 0;

  while (level < BATTLE_PASS_MAX_LEVEL && xp >= getBattlePassXpForLevel(level)) {
    xp -= getBattlePassXpForLevel(level);
    level += 1;
    levelsGained += 1;
  }

  if (level >= BATTLE_PASS_MAX_LEVEL) {
    level = BATTLE_PASS_MAX_LEVEL;
    while (xp >= BATTLE_PASS_BONUS_XP_PER_LEVEL) {
      xp -= BATTLE_PASS_BONUS_XP_PER_LEVEL;
      bonusLevel += 1;
      bonusLevelsGained += 1;
    }
  }

  return {
    state: {
      ...current,
      level,
      xp,
      bonusLevel,
      claimedBonusLevels: current.claimedBonusLevels ?? 0,
    },
    effectiveXp,
    levelsGained,
    bonusLevelsGained,
  };
}

export function getPendingBonusChestsCount(
  rawState: Partial<BattlePassState> | undefined
): number {
  const bp = normalizeBattlePassState(rawState);
  if (bp.level < BATTLE_PASS_MAX_LEVEL) return 0;
  return Math.max(0, (bp.bonusLevel ?? 0) - (bp.claimedBonusLevels ?? 0));
}

export function rollEndgameDragonChestReward(
  bonusLevelIndex: number,
  owned: {
    heroSkinIds?: string[];
    dragonSkinIds?: string[];
    ownedHeroSkinIds?: string[];
    ownedDragonSkinIds?: string[];
  } = {}
): EndgameDragonChestReward {
  // Prêmio de raridade (regra do dono): ouro + cristais garantidos
  // e chance de skin, de acordo com a raridade épica do baú.
  const bonus = rollChestBonus(ENDGAME_CHEST_RARITY, owned);
  const coins = 650 + Math.floor(Math.random() * 451) + bonus.coins; // 650..1100 + raridade
  const elementalEssence = 55 + Math.floor(Math.random() * 41); // 55..95 Essências
  const enchantStones = 2 + Math.floor(Math.random() * 3); // 2..4 Pedras de Encantamento
  const ancestralFragments =
    Math.random() < 0.5 ? 2 + Math.floor(Math.random() * 4) : 0; // 50% chance de 2..5 Fragmentos
  return {
    coins,
    crystals: bonus.crystals + bonus.duplicateCrystals,
    elementalEssence,
    enchantStones,
    ancestralFragments,
    bonusLevelIndex: Math.max(1, Math.floor(bonusLevelIndex)),
    heroSkinId: bonus.heroSkinId,
    dragonSkinId: bonus.dragonSkinId,
    skinName: bonus.skinName,
  };
}

export function createBonusLevelBattlePassReward(levelOrBonusIndex: number): BattlePassReward {
  const safeNum = Math.max(1, Math.floor(Number(levelOrBonusIndex) || 1));
  const bonusIndex =
    safeNum > BATTLE_PASS_MAX_LEVEL ? safeNum - BATTLE_PASS_MAX_LEVEL : safeNum;
  return {
    kind: 'chest',
    label: `Baú Dracônico de Endgame #${bonusIndex}`,
    subtitle:
      'Recompensa de Nível Bónus: Ouro, Cristais, Essências, Pedras, chance de Fragmentos e de Skin (raridade épica)',
    rarity: 'epico',
    chestTier: 'arcane',
  };
}

export function getBattlePassRewardForLevel(
  level: number,
  track: 'free' | 'premium'
): BattlePassReward {
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  if (safeLevel > BATTLE_PASS_MAX_LEVEL) {
    return createBonusLevelBattlePassReward(safeLevel);
  }
  const tier = BATTLE_PASS_TIERS.find((t) => t.level === safeLevel);
  if (!tier) {
    return createBonusLevelBattlePassReward(safeLevel);
  }
  return track === 'premium' ? tier.premium : tier.free;
}

export interface LocalBattlePassClaimResult {
  nextProfile: PlayerProfile;
  claimedCount: number;
  rolledItems: EquipmentItem[];
  bonusChests: EndgameDragonChestReward[];
  coinsDelta: number;
  crystalsDelta: number;
}

export function claimPendingBattlePassLocally(
  profile: PlayerProfile,
  deps?: {
    rollChest?: (tier: 'hunter' | 'arcane') => EquipmentItem;
    instantiateTemplate?: (templateId: string) => EquipmentItem | null;
    maxEquipmentSlots?: number;
  }
): LocalBattlePassClaimResult {
  const currBp = normalizeBattlePassState(profile.battlePass);
  const nextFree = new Set(currBp.claimedFreeLevels);
  const nextPrem = new Set(currBp.claimedPremiumLevels);

  let coins = profile.coins;
  let crystals = profile.crystals;
  let essences = profile.campaign.elementalEssence;
  let fragments = profile.campaign.ancestralFragments ?? 0;
  let unlockedHeroes = [...profile.unlockedHeroes];
  let equippedTitleId = profile.equippedTitleId;
  let cosmeticProfile = profile;

  const rawBag =
    profile.economy && typeof profile.economy === 'object' && profile.economy.bag
      ? profile.economy.bag
      : {};
  const bag: Record<string, number> = { ...rawBag };
  const rolledItems: EquipmentItem[] = [];
  const maxSlots = Math.max(20, Math.min(240, Math.floor(deps?.maxEquipmentSlots ?? 120)));
  let usedSlots = profile.inventory.length;
  let claimedCount = 0;

  const applyReward = (reward: BattlePassReward) => {
    if (reward.kind === 'coins') {
      coins += Math.max(0, reward.amount ?? 0);
    } else if (reward.kind === 'crystals') {
      crystals += Math.max(0, reward.amount ?? 0);
    } else if (reward.kind === 'essence') {
      essences += Math.max(0, reward.amount ?? 0);
    } else if (reward.kind === 'fragments') {
      fragments += Math.max(0, reward.amount ?? 0);
    } else if (reward.kind === 'bag_item' && reward.bagItemId) {
      const qty = Math.max(1, reward.amount ?? 1);
      bag[reward.bagItemId] = Math.min(999, (bag[reward.bagItemId] ?? 0) + qty);
    } else if (reward.kind === 'chest') {
      if (deps?.rollChest && usedSlots < maxSlots) {
        rolledItems.push(deps.rollChest(reward.chestTier ?? 'hunter'));
        usedSlots += 1;
      } else {
        coins += 250;
      }
      // Prêmio de raridade do baú: ouro + cristais + chance de skin.
      const bonus = rollChestBonus(reward.rarity, skinCollectionOf(cosmeticProfile));
      coins += bonus.coins;
      crystals += bonus.crystals + bonus.duplicateCrystals;
      if (bonus.heroSkinId || bonus.dragonSkinId) {
        cosmeticProfile = grantCosmetics(cosmeticProfile, {
          heroSkinIds: bonus.heroSkinId ? [bonus.heroSkinId] : undefined,
          dragonSkinIds: bonus.dragonSkinId ? [bonus.dragonSkinId] : undefined,
        });
      }
    } else if (reward.kind === 'equipment' && reward.equipmentTemplateId) {
      const item =
        usedSlots < maxSlots && deps?.instantiateTemplate
          ? deps.instantiateTemplate(reward.equipmentTemplateId)
          : null;
      if (item) {
        rolledItems.push(item);
        usedSlots += 1;
      } else {
        coins += 450;
      }
    } else if (reward.kind === 'hero_unlock' && reward.heroId) {
      if (!unlockedHeroes.includes(reward.heroId)) {
        unlockedHeroes = [...unlockedHeroes, reward.heroId];
      } else if ((reward.duplicateCrystals ?? 0) > 0) {
        crystals += reward.duplicateCrystals ?? 0;
      }
      if (reward.unlockTitleId === BATTLE_PASS_SOVEREIGN_TITLE_ID) {
        equippedTitleId = BATTLE_PASS_SOVEREIGN_TITLE_ID;
      }
    }
    // Cosméticos do passe (skin/emote/título): só visual, resgate único
    // porque o nível só é marcado como resgatado uma vez.
    if (
      reward.heroSkinIds?.length ||
      reward.dragonSkinIds?.length ||
      reward.emoteId ||
      (reward.kind === 'title' && reward.unlockTitleId)
    ) {
      cosmeticProfile = grantCosmetics(cosmeticProfile, {
        heroSkinIds: reward.heroSkinIds,
        dragonSkinIds: reward.dragonSkinIds,
        emoteId: reward.emoteId,
        titleId: reward.kind === 'title' ? reward.unlockTitleId : undefined,
      });
      if (reward.kind === 'title' && reward.unlockTitleId) {
        equippedTitleId = reward.unlockTitleId;
      }
    }
    if (reward.kind === 'dragon_unlock' && reward.unlockHeroId) {
      if (!unlockedHeroes.includes(reward.unlockHeroId)) {
        unlockedHeroes = [...unlockedHeroes, reward.unlockHeroId];
      } else if ((reward.duplicateCrystals ?? 0) > 0) {
        crystals += reward.duplicateCrystals ?? 0;
      }
    }
  };

  for (let lvl = 1; lvl <= currBp.level; lvl++) {
    if (!nextFree.has(lvl)) {
      applyReward(getBattlePassRewardForLevel(lvl, 'free'));
      nextFree.add(lvl);
      claimedCount += 1;
    }
    if (currBp.isPremium && !nextPrem.has(lvl)) {
      applyReward(getBattlePassRewardForLevel(lvl, 'premium'));
      nextPrem.add(lvl);
      claimedCount += 1;
    }
  }

  const pendingBonus = getPendingBonusChestsCount(currBp);
  const bonusChests: EndgameDragonChestReward[] = [];
  let nextBonusIdx = currBp.claimedBonusLevels ?? 0;
  for (let i = 0; i < pendingBonus; i++) {
    nextBonusIdx += 1;
    // Validate bonus level (> 30) descriptor safely without ever accessing undefined
    getBattlePassRewardForLevel(BATTLE_PASS_MAX_LEVEL + nextBonusIdx, 'free');
    const chest = rollEndgameDragonChestReward(
      nextBonusIdx,
      skinCollectionOf(cosmeticProfile)
    );
    coins += chest.coins;
    crystals += chest.crystals;
    if (chest.heroSkinId || chest.dragonSkinId) {
      cosmeticProfile = grantCosmetics(cosmeticProfile, {
        heroSkinIds: chest.heroSkinId ? [chest.heroSkinId] : undefined,
        dragonSkinIds: chest.dragonSkinId ? [chest.dragonSkinId] : undefined,
      });
    }
    essences += chest.elementalEssence;
    fragments += chest.ancestralFragments;
    bag['spc_enchant_stone'] = Math.min(
      999,
      (bag['spc_enchant_stone'] ?? 0) + chest.enchantStones
    );
    bonusChests.push(chest);
    claimedCount += 1;
  }

  if (claimedCount === 0) {
    return {
      nextProfile: profile,
      claimedCount: 0,
      rolledItems: [],
      bonusChests: [],
      coinsDelta: 0,
      crystalsDelta: 0,
    };
  }

  const coinsDelta = Math.max(0, coins - profile.coins);
  const crystalsDelta = Math.max(0, crystals - profile.crystals);

  const nextProfile: PlayerProfile = {
    ...profile,
    skins: cosmeticProfile.skins,
    coins,
    crystals,
    unlockedHeroes,
    equippedTitleId,
    inventory: rolledItems.length > 0 ? [...rolledItems, ...profile.inventory] : profile.inventory,
    campaign: {
      ...profile.campaign,
      elementalEssence: essences,
      ancestralFragments: fragments,
    },
    economy: profile.economy
      ? {
          ...profile.economy,
          bag,
        }
      : undefined,
    battlePass: {
      ...currBp,
      claimedFreeLevels: Array.from(nextFree).sort((a, b) => a - b),
      claimedPremiumLevels: Array.from(nextPrem).sort((a, b) => a - b),
      claimedBonusLevels: nextBonusIdx,
    },
  };

  return {
    nextProfile,
    claimedCount,
    rolledItems,
    bonusChests,
    coinsDelta,
    crystalsDelta,
  };
}

export function getClaimableBattlePassCount(
  rawState: Partial<BattlePassState> | undefined
): number {
  const bp = normalizeBattlePassState(rawState);
  const freeClaimed = new Set(bp.claimedFreeLevels);
  const premClaimed = new Set(bp.claimedPremiumLevels);

  let count = 0;
  for (let lvl = 1; lvl <= bp.level; lvl++) {
    if (!freeClaimed.has(lvl)) count += 1;
    if (bp.isPremium && !premClaimed.has(lvl)) count += 1;
  }
  count += getPendingBonusChestsCount(bp);
  return count;
}

/**
 * Computes a clean seasonal countdown string anchored to a 45-day cycle
 * so the timer stays live and never displays expired/negative values.
 */
export function getSeasonCountdownText(nowMs = Date.now()): string {
  const cycleMs = 45 * 24 * 60 * 60 * 1000;
  const epochAnchor = Date.UTC(2026, 9, 15, 0, 0, 0);
  const elapsed = ((nowMs - epochAnchor) % cycleMs + cycleMs) % cycleMs;
  const remaining = Math.max(60_000, cycleMs - elapsed);

  const days = Math.floor(remaining / (24 * 60 * 60 * 1000));
  const hours = Math.floor((remaining % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  return `${days}d ${String(hours).padStart(2, '0')}h restantes`;
}

export const BATTLE_PASS_DRAGON_MILESTONES: Array<{
  dragonId: DragonId;
  dragonNumber: 2 | 3 | 4 | 5;
  dragonName: string;
  elementLabel: string;
  accentColor: string;
  premiumLevel: number;
  freeLevel: number | null;
}> = [
  {
    dragonId: 'glacius',
    dragonNumber: 2,
    dragonName: 'GLACIUS',
    elementLabel: 'Gelo',
    accentColor: '#38BDF8',
    premiumLevel: 1,
    freeLevel: 15,
  },
  {
    dragonId: 'noxar',
    dragonNumber: 3,
    dragonName: 'NOXAR',
    elementLabel: 'Sombras',
    accentColor: '#A855F7',
    premiumLevel: 10,
    freeLevel: 30,
  },
  {
    dragonId: 'sylvara',
    dragonNumber: 4,
    dragonName: 'SYLVARA',
    elementLabel: 'Natureza',
    accentColor: '#34D399',
    premiumLevel: 20,
    freeLevel: null,
  },
  {
    dragonId: 'aetherion',
    dragonNumber: 5,
    dragonName: 'AETHERION',
    elementLabel: 'Luz Lendária',
    accentColor: '#FDE047',
    premiumLevel: 30,
    freeLevel: null,
  },
];

export const BATTLE_PASS_HERO_MILESTONES: Array<{
  heroId: HeroId;
  heroName: string;
  rarityLabel: string;
  accentColor: string;
  track: 'free' | 'premium';
  level: number;
}> = [
  {
    heroId: 'kael',
    heroName: 'KAEL',
    rarityLabel: 'Comum · Inicial',
    accentColor: '#94A3B8',
    track: 'free',
    level: 1,
  },
  {
    heroId: 'lunara',
    heroName: 'LUNARA',
    rarityLabel: 'Raro',
    accentColor: '#38BDF8',
    track: 'free',
    level: 10,
  },
  {
    heroId: 'morvan',
    heroName: 'MORVAN',
    rarityLabel: 'Raro',
    accentColor: '#A855F7',
    track: 'premium',
    level: 15,
  },
  {
    heroId: 'ryker',
    heroName: 'RYKER',
    rarityLabel: 'Raro Superior',
    accentColor: '#EF4444',
    track: 'premium',
    level: 22,
  },
  {
    heroId: 'theron',
    heroName: 'THERON',
    rarityLabel: 'Épico Supremo',
    accentColor: '#FBBF24',
    track: 'premium',
    level: 30,
  },
];

export const BATTLE_PASS_TIERS: BattlePassTier[] = [
  {
    level: 1,
    isMilestone: true,
    free: {
      kind: 'coins',
      label: 'Herói Inicial KAEL + 250 Ouro',
      subtitle: 'Kael já desbloqueado no Nv. 1 · Reserva inicial da temporada',
      rarity: 'comum',
      amount: 250,
      heroId: 'kael',
    },
    premium: {
      kind: 'bag_item',
      label: '2× Pergaminho de Rastreio',
      subtitle: 'Revela pistas dos ninhos escondidos nos 49 mapas (7×7) (ovos são exclusivos da exploração)',
      rarity: 'raro',
      bagItemId: 'drg_tracking_scroll',
      amount: 2,
    },
  },
  {
    level: 2,
    free: {
      kind: 'essence',
      label: '35 Essência Elemental',
      subtitle: 'Energia para incubação dracônica',
      rarity: 'incomum',
      amount: 35,
    },
    premium: {
      kind: 'crystals',
      label: '35 Cristais Arcanos',
      subtitle: 'Tesouro do Passe Dracônico',
      rarity: 'raro',
      amount: 35,
    },
  },
  {
    level: 3,
    free: {
      kind: 'bag_item',
      label: '2× Pedra de Encantamento',
      subtitle: 'Forja Elemental do Mestre Torin',
      rarity: 'raro',
      bagItemId: 'spc_enchant_stone',
      amount: 2,
    },
    premium: {
      kind: 'coins',
      label: '550 Ouro',
      subtitle: 'Cofre da Ordem',
      rarity: 'incomum',
      amount: 550,
    },
  },
  {
    level: 4,
    free: {
      kind: 'coins',
      label: '320 Ouro',
      subtitle: 'Moedas de Darkoria',
      rarity: 'comum',
      amount: 320,
    },
    premium: {
      kind: 'equipment',
      label: 'Arco Élfico das Névoas',
      subtitle: 'Arma Rara (+15% Dano · +11% Vel.Atq)',
      rarity: 'raro',
      equipmentTemplateId: 'wpn_mist_bow',
    },
  },
  {
    level: 5,
    free: {
      kind: 'chest',
      label: 'Baú de Caçador',
      subtitle: 'Equipamento + ouro, cristais e chance de skin (raridade rara)',
      rarity: 'raro',
      chestTier: 'hunter',
    },
    premium: {
      kind: 'dragon_skin',
      label: 'Skin de Dragão: Ignar — Magma Vivo',
      subtitle: 'Só visual (escamas de magma). Combina com Kael — Magma Vivo dos contratos. Equipe em Skins.',
      rarity: 'epico',
      dragonSkinIds: ['dskin_ignar_magma'],
    },
  },
  {
    level: 6,
    free: {
      kind: 'essence',
      label: '45 Essência Elemental',
      subtitle: 'Fluxo mágico para ovos e dragões',
      rarity: 'incomum',
      amount: 45,
    },
    premium: {
      kind: 'bag_item',
      label: '3× Pedra de Encantamento',
      subtitle: 'Imbua armas com elementos',
      rarity: 'raro',
      bagItemId: 'spc_enchant_stone',
      amount: 3,
    },
  },
  {
    level: 7,
    free: {
      kind: 'coins',
      label: '400 Ouro',
      subtitle: 'Suprimentos de expedição',
      rarity: 'comum',
      amount: 400,
    },
    premium: {
      kind: 'crystals',
      label: '45 Cristais Arcanos',
      subtitle: 'Reserva arcana sazonal',
      rarity: 'raro',
      amount: 45,
    },
  },
  {
    level: 8,
    free: {
      kind: 'bag_item',
      label: '2× Pedra de Encantamento',
      subtitle: 'Runas de forja',
      rarity: 'raro',
      bagItemId: 'spc_enchant_stone',
      amount: 2,
    },
    premium: {
      kind: 'hero_skin',
      label: 'Skin: Kael — Sentinela do Eclipse',
      subtitle: 'Só visual (aço escurecido e brilho dourado), sem poder. Equipe em Skins.',
      rarity: 'epico',
      heroSkinIds: ['skin_kael_eclipse'],
    },
  },
  {
    level: 9,
    free: {
      kind: 'essence',
      label: '60 Essência Elemental',
      subtitle: 'Acelera a incubação no Santuário',
      rarity: 'incomum',
      amount: 60,
    },
    premium: {
      kind: 'chest',
      label: 'Baú Arcano',
      subtitle: 'Alta chance Épico/Lendário + ouro, cristais e chance de skin',
      rarity: 'epico',
      chestTier: 'arcane',
    },
  },
  {
    level: 10,
    isMilestone: true,
    free: {
      kind: 'hero_unlock',
      label: 'Herói Raro: LUNARA',
      subtitle: 'Atiradora de Precisão (Grátis · +250 Cristais se já possuir)',
      rarity: 'raro',
      heroId: 'lunara',
      duplicateCrystals: 250,
    },
    premium: {
      kind: 'bag_item',
      label: '2× Ampulheta Astral',
      subtitle: 'Acelera em 12h a incubação de um ovo já encontrado no mundo',
      rarity: 'epico',
      bagItemId: 'drg_accel_hourglass',
      amount: 2,
    },
  },
  {
    level: 11,
    free: {
      kind: 'coins',
      label: '480 Ouro',
      subtitle: 'Ouro das fronteiras',
      rarity: 'comum',
      amount: 480,
    },
    premium: {
      kind: 'dragon_skin',
      label: 'Skin de Dragão: Glacius — Gelo Eterno',
      subtitle: 'Só visual (escamas de gelo). Combina com Lunara — Gelo Eterno dos contratos. Equipe em Skins.',
      rarity: 'epico',
      dragonSkinIds: ['dskin_glacius_gelo'],
    },
  },
  {
    level: 12,
    free: {
      kind: 'hero_skin',
      label: 'Skin Grátis: Lunara — Caçadora Lunar',
      subtitle: 'Só visual (traje prateado e brilho safira), sem poder. Equipe em Skins.',
      rarity: 'epico',
      heroSkinIds: ['skin_lunara_nocturne'],
    },
    premium: {
      kind: 'crystals',
      label: '50 Cristais Arcanos',
      subtitle: 'Retorno de cristais do Passe',
      rarity: 'raro',
      amount: 50,
    },
  },
  {
    level: 13,
    free: {
      kind: 'bag_item',
      label: '3× Pedra de Encantamento',
      subtitle: 'Aprimoramento elemental',
      rarity: 'raro',
      bagItemId: 'spc_enchant_stone',
      amount: 3,
    },
    premium: {
      kind: 'equipment',
      label: 'Cajado Arcano de Morvan',
      subtitle: 'Arma Épica (+24% Dano · +9% Crít)',
      rarity: 'epico',
      equipmentTemplateId: 'wpn_astral_staff',
    },
  },
  {
    level: 14,
    free: {
      kind: 'essence',
      label: '75 Essência Elemental',
      subtitle: 'Chama de incubação',
      rarity: 'incomum',
      amount: 75,
    },
    premium: {
      kind: 'emote',
      label: 'Emote: Rugido do Dragão 🐲',
      subtitle: 'Emote cosmético do passe. Equipe em Skins e ele aparece no lobby.',
      rarity: 'epico',
      emoteId: 'emote_rugido_dragao',
    },
  },
  {
    level: 15,
    isMilestone: true,
    free: {
      kind: 'bag_item',
      label: '1× Ampulheta Astral (cuidado do ovo -12h)',
      subtitle: 'Grátis: acelera em 12h a incubação de um ovo já encontrado, como o cuidado diário.',
      rarity: 'epico',
      bagItemId: 'drg_accel_hourglass',
      amount: 1,
    },
    premium: {
      kind: 'hero_unlock',
      label: 'Herói Raro: MORVAN',
      subtitle: 'Controlador AoE (+350 Cristais se já possuir)',
      rarity: 'raro',
      heroId: 'morvan',
      duplicateCrystals: 350,
    },
  },
  {
    level: 16,
    free: {
      kind: 'coins',
      label: '550 Ouro',
      subtitle: 'Moedas de Darkoria',
      rarity: 'incomum',
      amount: 550,
    },
    premium: {
      kind: 'hero_skin',
      label: 'Skin: Morvan — Tecelão do Vazio',
      subtitle: 'Só visual (runas violetas brilhantes), sem poder. Equipe em Skins.',
      rarity: 'lendario',
      heroSkinIds: ['skin_morvan_astral'],
    },
  },
  {
    level: 17,
    free: {
      kind: 'bag_item',
      label: '3× Pedra de Encantamento',
      subtitle: 'Forja do Mestre Torin',
      rarity: 'raro',
      bagItemId: 'spc_enchant_stone',
      amount: 3,
    },
    premium: {
      kind: 'crystals',
      label: '55 Cristais Arcanos',
      subtitle: 'Cristais puros',
      rarity: 'raro',
      amount: 55,
    },
  },
  {
    level: 18,
    free: {
      kind: 'hero_skin',
      label: 'Skin Grátis: Ryker — Lâmina Rubi',
      subtitle: 'Só visual (capuz sombrio com fios escarlates), sem poder. Equipe em Skins.',
      rarity: 'raro',
      heroSkinIds: ['skin_ryker_crimson'],
    },
    premium: {
      kind: 'equipment',
      label: 'Manto do Crepúsculo',
      subtitle: 'Armadura Épica (+24% Vida · +9% Mov)',
      rarity: 'epico',
      equipmentTemplateId: 'arm_shadow_mantle',
    },
  },
  {
    level: 19,
    free: {
      kind: 'essence',
      label: '90 Essência Elemental',
      subtitle: 'Alimento de energia para dragões',
      rarity: 'raro',
      amount: 90,
    },
    premium: {
      kind: 'bag_item',
      label: '4× Pedra de Encantamento',
      subtitle: 'Runas de poder máximo',
      rarity: 'epico',
      bagItemId: 'spc_enchant_stone',
      amount: 4,
    },
  },
  {
    level: 20,
    isMilestone: true,
    free: {
      kind: 'fragments',
      label: '4 Fragmentos Ancestrais',
      subtitle: 'Fragmentos de relíquia',
      rarity: 'epico',
      amount: 4,
    },
    premium: {
      kind: 'bag_item',
      label: '3× Ampulheta Astral',
      subtitle: 'Acelerador de incubação — requer ovo já encontrado na exploração',
      rarity: 'lendario',
      bagItemId: 'drg_accel_hourglass',
      amount: 3,
    },
  },
  {
    level: 21,
    free: {
      kind: 'coins',
      label: '700 Ouro',
      subtitle: 'Espólio da campanha',
      rarity: 'incomum',
      amount: 700,
    },
    premium: {
      kind: 'dragon_skin',
      label: 'Skin de Dragão: Noxar — Vazio Astral',
      subtitle: 'Só visual (escamas do vazio com brilho violeta). Equipe em Skins.',
      rarity: 'lendario',
      dragonSkinIds: ['dskin_noxar_vazio'],
    },
  },
  {
    level: 22,
    isMilestone: true,
    free: {
      kind: 'bag_item',
      label: '3× Pedra de Encantamento',
      subtitle: 'Catalisador de encantamento',
      rarity: 'raro',
      bagItemId: 'spc_enchant_stone',
      amount: 3,
    },
    premium: {
      kind: 'hero_unlock',
      label: 'Herói Raro Superior: RYKER',
      subtitle: 'Assassino de Velocidade (+450 Cristais se já possuir)',
      rarity: 'epico',
      heroId: 'ryker',
      duplicateCrystals: 450,
    },
  },
  {
    level: 23,
    free: {
      kind: 'essence',
      label: '110 Essência Elemental',
      subtitle: 'Reserva para estágios avançados',
      rarity: 'raro',
      amount: 110,
    },
    premium: {
      kind: 'equipment',
      label: 'Olho de Malgrath',
      subtitle: 'Relíquia Épica (+15% Dano · +7% Crít)',
      rarity: 'epico',
      equipmentTemplateId: 'rel_malgrath_eye',
    },
  },
  {
    level: 24,
    free: {
      kind: 'crystals',
      label: '45 Cristais Arcanos',
      subtitle: 'Cristais da trilha grátis — junte para desbloquear o Passe Dracônico jogando.',
      rarity: 'raro',
      amount: 45,
    },
    premium: {
      kind: 'hero_skin',
      label: 'Skin: Theron — Bastião Áureo',
      subtitle: 'Só visual (placa sagrada dourada), sem poder. Equipe em Skins.',
      rarity: 'lendario',
      heroSkinIds: ['skin_theron_solaris'],
    },
  },
  {
    level: 25,
    free: {
      kind: 'dragon_skin',
      label: 'Skin Grátis de Dragão: Sylvara — Aurora Verde',
      subtitle: 'Só visual (escamas com aurora verde). Equipe em Skins.',
      rarity: 'epico',
      dragonSkinIds: ['dskin_sylvara_aurora'],
    },
    premium: {
      kind: 'fragments',
      label: '8 Fragmentos Ancestrais',
      subtitle: 'Poder dos guardiões antigos',
      rarity: 'epico',
      amount: 8,
    },
  },
  {
    level: 26,
    free: {
      kind: 'bag_item',
      label: '4× Pedra de Encantamento',
      subtitle: 'Encantamentos de alto nível',
      rarity: 'epico',
      bagItemId: 'spc_enchant_stone',
      amount: 4,
    },
    premium: {
      kind: 'title',
      label: 'Título: Guardião da Temporada',
      subtitle: 'Título cosmético do passe, exibido no perfil e no lobby.',
      rarity: 'epico',
      unlockTitleId: 'guardiao_da_temporada',
      unlockTitleName: 'Guardião da Temporada',
    },
  },
  {
    level: 27,
    free: {
      kind: 'essence',
      label: '140 Essência Elemental',
      subtitle: 'Chama ancestral condensada',
      rarity: 'raro',
      amount: 140,
    },
    premium: {
      kind: 'crystals',
      label: '85 Cristais Arcanos',
      subtitle: 'Bônus de final de temporada',
      rarity: 'epico',
      amount: 85,
    },
  },
  {
    level: 28,
    free: {
      kind: 'fragments',
      label: '5 Fragmentos Ancestrais',
      subtitle: 'Estilhaços da Lenda',
      rarity: 'epico',
      amount: 5,
    },
    premium: {
      kind: 'equipment',
      label: 'Ira de Drakor',
      subtitle: 'Espada Lendária (+32% Dano · +10% Crít)',
      rarity: 'lendario',
      equipmentTemplateId: 'wpn_drakor_wrath',
    },
  },
  {
    level: 29,
    free: {
      kind: 'coins',
      label: '1.200 Ouro',
      subtitle: 'Recompensa de véspera',
      rarity: 'epico',
      amount: 1200,
    },
    premium: {
      kind: 'fragments',
      label: '12 Fragmentos Ancestrais',
      subtitle: 'Energia suprema de evolução',
      rarity: 'lendario',
      amount: 12,
    },
  },
  {
    level: 30,
    isMilestone: true,
    free: {
      kind: 'bag_item',
      label: '2× Pergaminho de Rastreio',
      subtitle: 'Rastreie pistas dos ninhos escondidos nos 49 mapas (7×7) (Grátis)',
      rarity: 'epico',
      bagItemId: 'drg_tracking_scroll',
      amount: 2,
    },
    premium: {
      kind: 'hero_unlock',
      label: 'THERON + Conjunto Soberano da Temporada 1',
      subtitle:
        'Fim do Passe: Theron Épico (+600 Cristais se já possuir), Título Soberano e as skins raras Soberano dos 5 heróis + Aetherion — só visual, e não voltam na próxima temporada.',
      rarity: 'ancestral',
      heroId: 'theron',
      unlockHeroId: 'theron',
      duplicateCrystals: 600,
      unlockTitleId: BATTLE_PASS_SOVEREIGN_TITLE_ID,
      unlockTitleName: 'Soberano dos Cinco Dragões',
      heroSkinIds: [
        'skin_kael_soberano_t1',
        'skin_lunara_soberano_t1',
        'skin_morvan_soberano_t1',
        'skin_ryker_soberano_t1',
        'skin_theron_soberano_t1',
      ],
      dragonSkinIds: ['dskin_aetherion_soberano_t1'],
    },
  },
];
