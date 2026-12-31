/**
 * Profissões + Mercado entre jogadores (estratégia Dofus adaptada).
 * Ferreiro, Alquimista e Caçador: coletar material, fabricar, vender
 * direto ou anunciar para outros jogadores comprarem por ouro do jogo.
 *
 * O estado autoritativo vive no servidor (src/server/playerMarket.ts),
 * persistido no snapshot do Postgres; o perfil guarda só um espelho na
 * chave `professions` que já existia (nenhuma chave nova no Firestore).
 * Os limites diários abaixo valem no servidor e são mostrados ao jogador:
 * teto claro contra farm infinito de ouro, sem punir o jogo normal.
 */

export type ProfessionId = 'ferreiro' | 'alquimista' | 'cacador';

/** Contadores do dia (data no fuso de Brasília, definida pelo servidor). */
export interface ProfessionDailyState {
  date: string;
  gathers: number;
  crafts: number;
  /** Ouro ganho na venda direta (NPC) hoje. */
  directSellGold: number;
  listingsCreated: number;
}

export interface ProfessionState {
  xp: Record<ProfessionId, number>;
  materials: Record<string, number>;
  crafted: Record<string, number>;
  soldCount: number;
  goldEarned: number;
  lastGatherAt: number;
  daily: ProfessionDailyState;
}

/**
 * Tetos diários das profissões. Um jogador normal coleta/fabricar bem
 * abaixo disso numa sessão; o teto só corta o farm infinito de ouro.
 * Reseta à meia-noite (horário de Brasília).
 */
export const PROFESSION_DAILY_LIMITS = {
  /** Coletas por dia (cada uma rende 2–4 materiais). */
  gathers: 30,
  /** Itens fabricados por dia. */
  crafts: 20,
  /** Ouro por dia na venda direta (NPC). No mercado entre jogadores o
   *  ouro só muda de dono, então a venda anunciada não tem esse teto. */
  directSellGold: 3000,
  /** Anúncios criados por dia no mercado entre jogadores. */
  listingsCreated: 20,
  /** Anúncios ativos ao mesmo tempo por jogador. */
  activeListings: 10,
} as const;

/** Anúncio expira em 7 dias e o item volta para o vendedor. */
export const MARKET_LISTING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function emptyProfessionDaily(date = ''): ProfessionDailyState {
  return { date, gathers: 0, crafts: 0, directSellGold: 0, listingsCreated: 0 };
}

/** Garante os contadores do dia; virou o dia, zera. */
export function ensureProfessionDaily(
  state: ProfessionState,
  dateKey: string
): ProfessionState {
  if (state.daily?.date === dateKey) return state;
  return { ...state, daily: emptyProfessionDaily(dateKey) };
}

/** Data (AAAA-MM-DD) no fuso de Brasília, para o reset diário. */
export function professionDateKey(nowMs: number = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(nowMs));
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

/** Essência de dragão: ovo só na 1ª vez; repetir a região gera a essência
 * daquele dragão, com a raridade dele, para forjar a armadura do elemento/
 * herói ligado a ele (essência do Aetherion não faz armadura do Kael). */
export interface DragonEssenceDef {
  dragonId: 'ignar'|'glacius'|'noxar'|'sylvara'|'aetherion';
  materialId: string; name: string; rarityLabel: string;
  heroId: string; heroName: string; elementLabel: string;
  armorRecipeId: string; armorName: string; armorQty: number;
  referencePriceCoins: number;
}
export const DRAGON_ESSENCES: DragonEssenceDef[] = [
  { dragonId:'ignar', materialId:'essencia_ignar', name:'Essência de Ignar', rarityLabel:'Rara', heroId:'kael', heroName:'Kael', elementLabel:'Fogo', armorRecipeId:'armadura_ignar', armorName:'Armadura de Ignar', armorQty:3, referencePriceCoins:60 },
  { dragonId:'glacius', materialId:'essencia_glacius', name:'Essência de Glacius', rarityLabel:'Rara', heroId:'lunara', heroName:'Lunara', elementLabel:'Gelo', armorRecipeId:'armadura_glacius', armorName:'Armadura de Glacius', armorQty:3, referencePriceCoins:80 },
  { dragonId:'noxar', materialId:'essencia_noxar', name:'Essência de Noxar', rarityLabel:'Épica', heroId:'morvan', heroName:'Morvan', elementLabel:'Sombras', armorRecipeId:'armadura_noxar', armorName:'Armadura de Noxar', armorQty:4, referencePriceCoins:120 },
  { dragonId:'sylvara', materialId:'essencia_sylvara', name:'Essência de Sylvara', rarityLabel:'Épica', heroId:'theron', heroName:'Theron', elementLabel:'Natureza', armorRecipeId:'armadura_sylvara', armorName:'Armadura de Sylvara', armorQty:4, referencePriceCoins:120 },
  { dragonId:'aetherion', materialId:'essencia_aetherion', name:'Essência de Aetherion', rarityLabel:'Lendária', heroId:'ryker', heroName:'Ryker', elementLabel:'Luz', armorRecipeId:'armadura_aetherion', armorName:'Armadura de Aetherion', armorQty:5, referencePriceCoins:250 },
];
export const DRAGON_ESSENCE_MAP: Record<string, DragonEssenceDef> = Object.fromEntries(DRAGON_ESSENCES.map(e=>[e.dragonId,e]));
export function grantDragonEssence(state: ProfessionState, dragonId: string, qty=1): ProfessionState {
  const def = DRAGON_ESSENCE_MAP[dragonId]; if(!def||qty<=0) return state;
  return { ...state, materials:{...state.materials,[def.materialId]:(state.materials[def.materialId]??0)+qty} };
}

export const RECIPES: RecipeDef[] = [
  { id: 'lamina_forjada', profession: 'ferreiro', name: 'Lâmina Forjada', emoji: '🗡️', materialId: 'minerio_sombrio', materialQty: 3, minLevel: 1, xpGain: 20, sellPriceCoins: 90 },
  { id: 'armadura_forjada', profession: 'ferreiro', name: 'Armadura Forjada', emoji: '🛡️', materialId: 'minerio_sombrio', materialQty: 6, minLevel: 3, xpGain: 45, sellPriceCoins: 220 },
  { id: 'pocao_vida', profession: 'alquimista', name: 'Poção de Vida', emoji: '🧪', materialId: 'erva_lunar', materialQty: 2, minLevel: 1, xpGain: 15, sellPriceCoins: 55 },
  { id: 'elixir_dragao', profession: 'alquimista', name: 'Elixir do Dragão', emoji: '🔮', materialId: 'erva_lunar', materialQty: 5, minLevel: 3, xpGain: 40, sellPriceCoins: 180 },
  { id: 'manto_cacador', profession: 'cacador', name: 'Manto do Caçador', emoji: '🧥', materialId: 'couro_dragao', materialQty: 3, minLevel: 1, xpGain: 20, sellPriceCoins: 95 },
  { id: 'sela_dragao', profession: 'cacador', name: 'Sela de Dragão', emoji: '🐉', materialId: 'couro_dragao', materialQty: 7, minLevel: 4, xpGain: 60, sellPriceCoins: 320 },
  ...DRAGON_ESSENCES.map((e,i)=>({ id:e.armorRecipeId, profession:'ferreiro' as ProfessionId, name:e.armorName, emoji:'🛡️', materialId:e.materialId, materialQty:e.armorQty, minLevel:3+i, xpGain:60+i*15, sellPriceCoins:e.referencePriceCoins*e.armorQty })),
];

/**
 * Catálogo do mercado entre jogadores: tudo que pode ser anunciado
 * (materiais e itens fabricados), com preço de referência para sugerir
 * valor e limitar preço absurdo (mínimo/máximo por unidade).
 */
export interface MarketItemDef {
  id: string;
  kind: 'material' | 'crafted';
  name: string;
  emoji: string;
  /** Preço de referência (venda direta do fabricado; material ~20). */
  referencePriceCoins: number;
  minUnitPriceCoins: number;
  maxUnitPriceCoins: number;
  maxQuantityPerListing: number;
}

function marketItem(
  id: string,
  kind: 'material' | 'crafted',
  name: string,
  emoji: string,
  referencePriceCoins: number
): MarketItemDef {
  return {
    id,
    kind,
    name,
    emoji,
    referencePriceCoins,
    minUnitPriceCoins: Math.max(5, Math.floor(referencePriceCoins * 0.3)),
    maxUnitPriceCoins: referencePriceCoins * 10,
    maxQuantityPerListing: kind === 'material' ? 50 : 20,
  };
}

export const MARKET_ITEMS: MarketItemDef[] = [
  ...PROFESSIONS.map((p) => marketItem(p.materialId, 'material', p.materialName, p.emoji, 20)),
  // Ilha dos Cinco Ninhos Vazios: material regional negociável entre
  // jogadores (ouro só circula, nunca é criado). Coleta conta nos
  // 30 gathers/dia existentes.
  marketItem('cinza_vulcanica', 'material', 'Cinza Vulcânica', '🌋', 35),
  ...DRAGON_ESSENCES.map(e=>marketItem(e.materialId,'material',e.name,'✨',e.referencePriceCoins)),
  ...RECIPES.map((r) => marketItem(r.id, 'crafted', r.name, r.emoji, r.sellPriceCoins)),
];

export const MARKET_ITEM_MAP: Record<string, MarketItemDef> = Object.fromEntries(
  MARKET_ITEMS.map((item) => [item.id, item])
);

/** Quantidade que o jogador tem de um item do catálogo. */
export function professionItemCount(state: ProfessionState, itemId: string): number {
  const def = MARKET_ITEM_MAP[itemId];
  if (!def) return 0;
  return def.kind === 'material'
    ? (state.materials[itemId] ?? 0)
    : (state.crafted[itemId] ?? 0);
}

/** Soma (delta pode ser negativo) num item do catálogo, sem passar de 0. */
export function addProfessionItem(
  state: ProfessionState,
  itemId: string,
  delta: number
): ProfessionState {
  const def = MARKET_ITEM_MAP[itemId];
  if (!def) return state;
  const bag = def.kind === 'material' ? 'materials' : 'crafted';
  const next = Math.max(0, (state[bag][itemId] ?? 0) + delta);
  return { ...state, [bag]: { ...state[bag], [itemId]: next } };
}

export function createDefaultProfessionState(): ProfessionState {
  return {
    xp: { ferreiro: 0, alquimista: 0, cacador: 0 },
    materials: {},
    crafted: {},
    soldCount: 0,
    goldEarned: 0,
    lastGatherAt: 0,
    daily: emptyProfessionDaily(),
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
  const dailyRaw =
    r.daily && typeof r.daily === 'object'
      ? (r.daily as Partial<ProfessionDailyState>)
      : {};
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
    daily: {
      date: typeof dailyRaw.date === 'string' ? dailyRaw.date.slice(0, 10) : '',
      gathers: num(dailyRaw.gathers),
      crafts: num(dailyRaw.crafts),
      directSellGold: num(dailyRaw.directSellGold),
      listingsCreated: num(dailyRaw.listingsCreated),
    },
  };
}

export function professionLevel(xp: number): number {
  return Math.min(20, 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 50)));
}

export function xpForNextLevel(level: number): number {
  return level >= 20 ? Infinity : 50 * level * level;
}

/** Coletar: 2-4 materiais, +8 XP, até o teto diário de coletas. */
export function gatherMaterial(
  state: ProfessionState,
  profession: ProfessionId,
  roll: () => number = Math.random,
  dateKey: string = professionDateKey()
): { state: ProfessionState; ok: boolean; gained: number; materialName: string; reason?: string } {
  const def = PROFESSIONS.find((p) => p.id === profession) ?? PROFESSIONS[0];
  const today = ensureProfessionDaily(state, dateKey);
  if (today.daily.gathers >= PROFESSION_DAILY_LIMITS.gathers) {
    return {
      state: today,
      ok: false,
      gained: 0,
      materialName: def.materialName,
      reason: `Limite de hoje atingido: ${PROFESSION_DAILY_LIMITS.gathers} coletas por dia. Volta amanhã (reseta à meia-noite) — ou compre material no mercado entre jogadores.`,
    };
  }
  const gained = 2 + Math.floor(roll() * 3);
  return {
    ok: true,
    gained,
    materialName: def.materialName,
    state: {
      ...today,
      xp: { ...today.xp, [profession]: today.xp[profession] + 8 },
      materials: { ...today.materials, [def.materialId]: (today.materials[def.materialId] ?? 0) + gained },
      lastGatherAt: Date.now(),
      daily: { ...today.daily, gathers: today.daily.gathers + 1 },
    },
  };
}

export function craftRecipe(
  state: ProfessionState,
  recipeId: string,
  dateKey: string = professionDateKey()
): { state: ProfessionState; ok: boolean; reason?: string } {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { state, ok: false, reason: 'Receita não encontrada.' };
  const today = ensureProfessionDaily(state, dateKey);
  if (today.daily.crafts >= PROFESSION_DAILY_LIMITS.crafts) {
    return {
      state: today,
      ok: false,
      reason: `Limite de hoje atingido: ${PROFESSION_DAILY_LIMITS.crafts} itens fabricados por dia. Volta amanhã (reseta à meia-noite).`,
    };
  }
  const level = professionLevel(today.xp[recipe.profession]);
  if (level < recipe.minLevel) {
    return { state: today, ok: false, reason: `Precisa de ${recipe.profession} nível ${recipe.minLevel} (você está no ${level}).` };
  }
  const have = today.materials[recipe.materialId] ?? 0;
  if (have < recipe.materialQty) {
    return { state: today, ok: false, reason: `Faltam materiais: ${have}/${recipe.materialQty}.` };
  }
  return {
    ok: true,
    state: {
      ...today,
      xp: { ...today.xp, [recipe.profession]: today.xp[recipe.profession] + recipe.xpGain },
      materials: { ...today.materials, [recipe.materialId]: have - recipe.materialQty },
      crafted: { ...today.crafted, [recipe.id]: (today.crafted[recipe.id] ?? 0) + 1 },
      daily: { ...today.daily, crafts: today.daily.crafts + 1 },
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
  armadura_ignar:{slot:'armor',rarity:'raro',bonuses:{maxHpPct:5,armorPct:3,elementalDamagePct:3},description:'Forjada com Essência de Ignar (Fogo), para Kael.'},
  armadura_glacius:{slot:'armor',rarity:'raro',bonuses:{maxHpPct:6,armorPct:4,elementalDamagePct:3},description:'Forjada com Essência de Glacius (Gelo), para Lunara.'},
  armadura_noxar:{slot:'armor',rarity:'epico',bonuses:{maxHpPct:7,armorPct:5,elementalDamagePct:4},description:'Forjada com Essência de Noxar (Sombras), para Morvan.'},
  armadura_sylvara:{slot:'armor',rarity:'epico',bonuses:{maxHpPct:7,armorPct:5,elementalDamagePct:4},description:'Forjada com Essência de Sylvara (Natureza), para Theron.'},
  armadura_aetherion:{slot:'armor',rarity:'epico',bonuses:{maxHpPct:9,armorPct:6,elementalDamagePct:6},description:'Forjada com Essência de Aetherion (Luz), para Ryker.'},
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

/**
 * Venda direta (NPC) de item fabricado, com teto diário de ouro: é a
 * fonte que cria ouro do nada, então é ela que precisa de limite.
 * Anunciar para outro jogador não tem esse teto (ouro só muda de dono).
 */
export function sellCrafted(
  state: ProfessionState,
  recipeId: string,
  dateKey: string = professionDateKey()
): { state: ProfessionState; ok: boolean; gold: number; reason?: string } {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { state, ok: false, gold: 0, reason: 'Item não encontrado.' };
  const today = ensureProfessionDaily(state, dateKey);
  const have = today.crafted[recipe.id] ?? 0;
  if (have <= 0) return { state: today, ok: false, gold: 0, reason: 'Você não tem esse item fabricado.' };
  if (today.daily.directSellGold + recipe.sellPriceCoins > PROFESSION_DAILY_LIMITS.directSellGold) {
    return {
      state: today,
      ok: false,
      gold: 0,
      reason: `Limite de hoje atingido: ${PROFESSION_DAILY_LIMITS.directSellGold} de ouro por dia na venda direta (já vendeu ${today.daily.directSellGold}). Anuncie para outros jogadores ou volte amanhã.`,
    };
  }
  return {
    ok: true,
    gold: recipe.sellPriceCoins,
    state: {
      ...today,
      crafted: { ...today.crafted, [recipe.id]: have - 1 },
      soldCount: today.soldCount + 1,
      goldEarned: today.goldEarned + recipe.sellPriceCoins,
      daily: {
        ...today.daily,
        directSellGold: today.daily.directSellGold + recipe.sellPriceCoins,
      },
    },
  };
}
