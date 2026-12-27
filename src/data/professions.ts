/**
 * Profissões + Mercado entre jogadores (estratégia Dofus adaptada).
 * Ferreiro, Alquimista e Caçador: coletar material, fabricar e vender.
 * Estado guardado no perfil (aditivo); não toca economia do servidor,
 * contas nem progresso existente. Venda no mercado é por ouro do jogo.
 */

export type ProfessionId = 'ferreiro' | 'alquimista' | 'cacador';

export interface ProfessionState {
  xp: Record<ProfessionId, number>;
  materials: Record<string, number>;
  crafted: Record<string, number>;
  soldCount: number;
  goldEarned: number;
  lastGatherAt: number;
}

export interface ProfessionDef {
  id: ProfessionId;
  name: string;
  emoji: string;
  description: string;
  gatherLabel: string;
  materialId: string;
  materialName: string;
}

export const PROFESSIONS: ProfessionDef[] = [
  {
    id: 'ferreiro', name: 'Ferreiro', emoji: '⚒️',
    description: 'Minera e forja armas e armaduras para vender.',
    gatherLabel: 'Minerar', materialId: 'minerio_sombrio', materialName: 'Minério Sombrio',
  },
  {
    id: 'alquimista', name: 'Alquimista', emoji: '⚗️',
    description: 'Colhe ervas e prepara poções e elixires.',
    gatherLabel: 'Colher ervas', materialId: 'erva_lunar', materialName: 'Erva Lunar',
  },
  {
    id: 'cacador', name: 'Caçador', emoji: '🏹',
    description: 'Caça couro e essências para o mercado e para o dragão.',
    gatherLabel: 'Caçar', materialId: 'couro_dragao', materialName: 'Couro de Dragão',
  },
];

export interface RecipeDef {
  id: string;
  profession: ProfessionId;
  name: string;
  emoji: string;
  materialId: string;
  materialQty: number;
  minLevel: number;
  xpGain: number;
  sellPriceCoins: number;
}

export const RECIPES: RecipeDef[] = [
  { id: 'lamina_forjada', profession: 'ferreiro', name: 'Lâmina Forjada', emoji: '🗡️', materialId: 'minerio_sombrio', materialQty: 3, minLevel: 1, xpGain: 20, sellPriceCoins: 90 },
  { id: 'armadura_forjada', profession: 'ferreiro', name: 'Armadura Forjada', emoji: '🛡️', materialId: 'minerio_sombrio', materialQty: 6, minLevel: 3, xpGain: 45, sellPriceCoins: 220 },
  { id: 'pocao_vida', profession: 'alquimista', name: 'Poção de Vida', emoji: '🧪', materialId: 'erva_lunar', materialQty: 2, minLevel: 1, xpGain: 15, sellPriceCoins: 55 },
  { id: 'elixir_dragao', profession: 'alquimista', name: 'Elixir do Dragão', emoji: '🔮', materialId: 'erva_lunar', materialQty: 5, minLevel: 3, xpGain: 40, sellPriceCoins: 180 },
  { id: 'manto_cacador', profession: 'cacador', name: 'Manto do Caçador', emoji: '🧥', materialId: 'couro_dragao', materialQty: 3, minLevel: 1, xpGain: 20, sellPriceCoins: 95 },
  { id: 'sela_dragao', profession: 'cacador', name: 'Sela de Dragão', emoji: '🐉', materialId: 'couro_dragao', materialQty: 7, minLevel: 4, xpGain: 60, sellPriceCoins: 320 },
];

export function createDefaultProfessionState(): ProfessionState {
  return {
    xp: { ferreiro: 0, alquimista: 0, cacador: 0 },
    materials: {},
    crafted: {},
    soldCount: 0,
    goldEarned: 0,
    lastGatherAt: 0,
  };
}

export function normalizeProfessionState(raw: unknown): ProfessionState {
  const base = createDefaultProfessionState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<ProfessionState>;
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  const bag = (v: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (v && typeof v === 'object') {
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        const n = num(val);
        if (n > 0) out[k] = n;
      }
    }
    return out;
  };
  return {
    xp: {
      ferreiro: num(r.xp?.ferreiro),
      alquimista: num(r.xp?.alquimista),
      cacador: num(r.xp?.cacador),
    },
    materials: bag(r.materials),
    crafted: bag(r.crafted),
    soldCount: num(r.soldCount),
    goldEarned: num(r.goldEarned),
    lastGatherAt: num(r.lastGatherAt),
  };
}

export function professionLevel(xp: number): number {
  return Math.min(20, 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 50)));
}

export function xpForNextLevel(level: number): number {
  return level >= 20 ? Infinity : 50 * level * level;
}

/** Coletar: 2-4 materiais, +8 XP. Sem espera longa: objetivo do dia. */
export function gatherMaterial(
  state: ProfessionState,
  profession: ProfessionId,
  roll: () => number = Math.random
): { state: ProfessionState; gained: number; materialName: string } {
  const def = PROFESSIONS.find((p) => p.id === profession) ?? PROFESSIONS[0];
  const gained = 2 + Math.floor(roll() * 3);
  return {
    gained,
    materialName: def.materialName,
    state: {
      ...state,
      xp: { ...state.xp, [profession]: state.xp[profession] + 8 },
      materials: { ...state.materials, [def.materialId]: (state.materials[def.materialId] ?? 0) + gained },
      lastGatherAt: Date.now(),
    },
  };
}

export function craftRecipe(
  state: ProfessionState,
  recipeId: string
): { state: ProfessionState; ok: boolean; reason?: string } {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { state, ok: false, reason: 'Receita não encontrada.' };
  const level = professionLevel(state.xp[recipe.profession]);
  if (level < recipe.minLevel) {
    return { state, ok: false, reason: `Precisa de ${recipe.profession} nível ${recipe.minLevel} (você está no ${level}).` };
  }
  const have = state.materials[recipe.materialId] ?? 0;
  if (have < recipe.materialQty) {
    return { state, ok: false, reason: `Faltam materiais: ${have}/${recipe.materialQty}.` };
  }
  return {
    ok: true,
    state: {
      ...state,
      xp: { ...state.xp, [recipe.profession]: state.xp[recipe.profession] + recipe.xpGain },
      materials: { ...state.materials, [recipe.materialId]: have - recipe.materialQty },
      crafted: { ...state.crafted, [recipe.id]: (state.crafted[recipe.id] ?? 0) + 1 },
    },
  };
}

/**
 * Uso real do item fabricado (antes só vendia por pouco ouro):
 * - Lâmina/Armadura/Manto/Sela viram equipamento de verdade na mochila,
 *   para equipar no herói (bônus cresce com o nível da profissão).
 * - Poção/Elixir são consumidos e dão XP da conta.
 */
export const CRAFTED_EQUIPMENT: Record<
  string,
  { slot: 'weapon' | 'armor' | 'relic'; rarity: 'raro' | 'epico'; bonuses: Record<string, number>; description: string }
> = {
  lamina_forjada: {
    slot: 'weapon', rarity: 'raro',
    bonuses: { damagePct: 4, critChancePct: 2 },
    description: 'Forjada pelo Ferreiro. Equipe para bater mais forte.',
  },
  armadura_forjada: {
    slot: 'armor', rarity: 'epico',
    bonuses: { maxHpPct: 6, armorPct: 4 },
    description: 'Forjada pelo Ferreiro. Equipe para aguentar mais dano.',
  },
  manto_cacador: {
    slot: 'armor', rarity: 'raro',
    bonuses: { moveSpeedPct: 4, dodgeCooldownPct: 4 },
    description: 'Feito pelo Caçador. Equipe para andar e esquivar melhor.',
  },
  sela_dragao: {
    slot: 'relic', rarity: 'epico',
    bonuses: { moveSpeedPct: 6, elementalDamagePct: 4 },
    description: 'Feita pelo Caçador para montar no dragão. Equipe como relíquia.',
  },
};

export const CRAFTED_CONSUMABLE_XP: Record<string, number> = {
  pocao_vida: 40,
  elixir_dragao: 120,
};

/** Consome 1 item fabricado da mochila de profissões. */
export function consumeCrafted(
  state: ProfessionState,
  recipeId: string
): { state: ProfessionState; ok: boolean; reason?: string } {
  const have = state.crafted[recipeId] ?? 0;
  if (have <= 0) return { state, ok: false, reason: 'Você não tem esse item fabricado.' };
  return {
    ok: true,
    state: { ...state, crafted: { ...state.crafted, [recipeId]: have - 1 } },
  };
}

/** Vender item fabricado no mercado por ouro do jogo. */
export function sellCrafted(
  state: ProfessionState,
  recipeId: string
): { state: ProfessionState; ok: boolean; gold: number; reason?: string } {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { state, ok: false, gold: 0, reason: 'Item não encontrado.' };
  const have = state.crafted[recipe.id] ?? 0;
  if (have <= 0) return { state, ok: false, gold: 0, reason: 'Você não tem esse item fabricado.' };
  return {
    ok: true,
    gold: recipe.sellPriceCoins,
    state: {
      ...state,
      crafted: { ...state.crafted, [recipe.id]: have - 1 },
      soldCount: state.soldCount + 1,
      goldEarned: state.goldEarned + recipe.sellPriceCoins,
    },
  };
}
