import { BattlePassState, DragonId, ItemRarity } from '../types/game';

export const BATTLE_PASS_SEASON_ID = 'season_1_dragons' as const;
export const BATTLE_PASS_SEASON_TITLE = 'Temporada 1: A Lenda dos Cinco Dragões';
export const BATTLE_PASS_MAX_LEVEL = 30;
export const BATTLE_PASS_PREMIUM_COST_CRYSTALS = 450;
export const BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS = 65;
export const BATTLE_PASS_PREMIUM_XP_BONUS = 0.25;
export const BATTLE_PASS_SOVEREIGN_TITLE_ID = 'soberano_cinco_dragoes';

export type BattlePassRewardKind =
  | 'coins'
  | 'crystals'
  | 'essence'
  | 'fragments'
  | 'bag_item'
  | 'chest'
  | 'equipment'
  | 'dragon_unlock';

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
  unlockTitleId?: string;
  unlockTitleName?: string;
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

export function createDefaultBattlePassState(): BattlePassState {
  return {
    seasonId: BATTLE_PASS_SEASON_ID,
    level: 1,
    xp: 0,
    isPremium: false,
    claimedFreeLevels: [],
    claimedPremiumLevels: [],
  };
}

export function normalizeBattlePassState(
  raw: Partial<BattlePassState> | undefined
): BattlePassState {
  const fallback = createDefaultBattlePassState();
  if (!raw || typeof raw !== 'object') return fallback;

  const level = Math.max(
    1,
    Math.min(BATTLE_PASS_MAX_LEVEL, Math.floor(Number(raw.level) || 1))
  );
  const xpRequired = getBattlePassXpForLevel(level);
  const xp =
    level >= BATTLE_PASS_MAX_LEVEL
      ? 0
      : Math.max(0, Math.min(xpRequired - 1, Math.floor(Number(raw.xp) || 0)));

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
  };
}

export function grantBattlePassXp(
  rawState: Partial<BattlePassState> | undefined,
  baseXp: number
): { state: BattlePassState; effectiveXp: number; levelsGained: number } {
  const current = normalizeBattlePassState(rawState);
  const safeBase = Math.max(0, Math.round(baseXp));
  if (safeBase <= 0 || current.level >= BATTLE_PASS_MAX_LEVEL) {
    return { state: current, effectiveXp: 0, levelsGained: 0 };
  }

  const effectiveXp = current.isPremium
    ? Math.round(safeBase * (1 + BATTLE_PASS_PREMIUM_XP_BONUS))
    : safeBase;

  let level = current.level;
  let xp = current.xp + effectiveXp;
  let levelsGained = 0;

  while (level < BATTLE_PASS_MAX_LEVEL && xp >= getBattlePassXpForLevel(level)) {
    xp -= getBattlePassXpForLevel(level);
    level += 1;
    levelsGained += 1;
  }

  if (level >= BATTLE_PASS_MAX_LEVEL) {
    level = BATTLE_PASS_MAX_LEVEL;
    xp = 0;
  }

  return {
    state: {
      ...current,
      level,
      xp,
    },
    effectiveXp,
    levelsGained,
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

export const BATTLE_PASS_TIERS: BattlePassTier[] = [
  {
    level: 1,
    isMilestone: true,
    free: {
      kind: 'coins',
      label: '250 Ouro',
      subtitle: 'Reserva inicial da temporada',
      rarity: 'comum',
      amount: 250,
    },
    premium: {
      kind: 'dragon_unlock',
      label: '2º Dragão: GLACIUS',
      subtitle: 'Selo Glacial + Ovo encontrado pronto para incubar',
      rarity: 'lendario',
      dragonId: 'glacius',
      dragonNumber: 2,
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
      subtitle: 'Equipamento garantido ao resgatar',
      rarity: 'raro',
      chestTier: 'hunter',
    },
    premium: {
      kind: 'fragments',
      label: '4 Fragmentos Ancestrais',
      subtitle: 'Evolução e ascensão lendária',
      rarity: 'epico',
      amount: 4,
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
      kind: 'equipment',
      label: 'Couraça de Obsidiana',
      subtitle: 'Armadura Rara (+18% Vida · +6% Arm)',
      rarity: 'raro',
      equipmentTemplateId: 'arm_obsidian_plate',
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
      subtitle: 'Alta chance Épico/Lendário',
      rarity: 'epico',
      chestTier: 'arcane',
    },
  },
  {
    level: 10,
    isMilestone: true,
    free: {
      kind: 'chest',
      label: 'Baú de Caçador',
      subtitle: 'Equipamento de caça',
      rarity: 'raro',
      chestTier: 'hunter',
    },
    premium: {
      kind: 'dragon_unlock',
      label: '3º Dragão: NOXAR',
      subtitle: 'Selo das Sombras + Ovo encontrado',
      rarity: 'lendario',
      dragonId: 'noxar',
      dragonNumber: 3,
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
      kind: 'essence',
      label: '95 Essência Elemental',
      subtitle: 'Energia elemental concentrada',
      rarity: 'raro',
      amount: 95,
    },
  },
  {
    level: 12,
    free: {
      kind: 'fragments',
      label: '2 Fragmentos Ancestrais',
      subtitle: 'Relíquias dos cinco dragões',
      rarity: 'raro',
      amount: 2,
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
      kind: 'coins',
      label: '900 Ouro',
      subtitle: 'Tesouro de guerra',
      rarity: 'raro',
      amount: 900,
    },
  },
  {
    level: 15,
    isMilestone: true,
    free: {
      kind: 'dragon_unlock',
      label: '2º Dragão: GLACIUS',
      subtitle: 'Selo Glacial + Ovo encontrado (Grátis)',
      rarity: 'lendario',
      dragonId: 'glacius',
      dragonNumber: 2,
    },
    premium: {
      kind: 'chest',
      label: 'Baú Arcano',
      subtitle: 'Recompensa de meio de temporada',
      rarity: 'epico',
      chestTier: 'arcane',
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
      kind: 'fragments',
      label: '6 Fragmentos Ancestrais',
      subtitle: 'Material raro de evolução',
      rarity: 'epico',
      amount: 6,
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
      kind: 'chest',
      label: 'Baú de Caçador',
      subtitle: 'Equipamento aleatório',
      rarity: 'raro',
      chestTier: 'hunter',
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
      kind: 'dragon_unlock',
      label: '4º Dragão: SYLVARA',
      subtitle: 'Selo da Natureza + Ovo encontrado',
      rarity: 'lendario',
      dragonId: 'sylvara',
      dragonNumber: 4,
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
      kind: 'essence',
      label: '130 Essência Elemental',
      subtitle: 'Núcleo elemental puro',
      rarity: 'epico',
      amount: 130,
    },
  },
  {
    level: 22,
    free: {
      kind: 'bag_item',
      label: '3× Pedra de Encantamento',
      subtitle: 'Catalisador de encantamento',
      rarity: 'raro',
      bagItemId: 'spc_enchant_stone',
      amount: 3,
    },
    premium: {
      kind: 'crystals',
      label: '65 Cristais Arcanos',
      subtitle: 'Cristais da cidadela',
      rarity: 'epico',
      amount: 65,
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
      kind: 'coins',
      label: '850 Ouro',
      subtitle: 'Cofre do caçador',
      rarity: 'raro',
      amount: 850,
    },
    premium: {
      kind: 'chest',
      label: 'Baú Arcano',
      subtitle: 'Relíquia arcana avançada',
      rarity: 'epico',
      chestTier: 'arcane',
    },
  },
  {
    level: 25,
    free: {
      kind: 'chest',
      label: 'Baú de Caçador',
      subtitle: 'Equipamento de elite',
      rarity: 'raro',
      chestTier: 'hunter',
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
      kind: 'coins',
      label: '1.400 Ouro',
      subtitle: 'Tesouro da forja real',
      rarity: 'epico',
      amount: 1400,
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
      kind: 'dragon_unlock',
      label: '3º Dragão: NOXAR',
      subtitle: 'Selo das Sombras + Ovo encontrado (Grátis)',
      rarity: 'lendario',
      dragonId: 'noxar',
      dragonNumber: 3,
    },
    premium: {
      kind: 'dragon_unlock',
      label: '5º Dragão: AETHERION',
      subtitle: 'Selo de Luz + Ovo + Título "Soberano dos Cinco Dragões"',
      rarity: 'ancestral',
      dragonId: 'aetherion',
      dragonNumber: 5,
      unlockTitleId: BATTLE_PASS_SOVEREIGN_TITLE_ID,
      unlockTitleName: 'Soberano dos Cinco Dragões',
    },
  },
];
