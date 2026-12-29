import type {
  DragonId,
  EnemyCategory,
  ItemRarity,
  MatchLootDrop,
  PlayerProfile,
} from '../types/game.ts';

export type DragonRarity = 'raro' | 'epico' | 'lendario' | 'mitico';

export interface DragonRarityMeta {
  label: string;
  color: string;
  borderColor: string;
  bgColor: string;
  dropWeight: number;
}

export const DRAGON_RARITY_META: Record<DragonRarity, DragonRarityMeta> = {
  raro: {
    label: 'Raro',
    color: '#60A5FA',
    borderColor: 'rgba(96, 165, 250, 0.55)',
    bgColor: 'rgba(30, 58, 138, 0.35)',
    dropWeight: 1.0,
  },
  epico: {
    label: 'Épico',
    color: '#C084FC',
    borderColor: 'rgba(192, 132, 252, 0.55)',
    bgColor: 'rgba(88, 28, 135, 0.35)',
    dropWeight: 0.65,
  },
  lendario: {
    label: 'Lendário',
    color: '#FBBF24',
    borderColor: 'rgba(251, 191, 36, 0.6)',
    bgColor: 'rgba(120, 53, 15, 0.38)',
    dropWeight: 0.38,
  },
  mitico: {
    label: 'Mítico',
    color: '#FB7185',
    borderColor: 'rgba(251, 113, 133, 0.65)',
    bgColor: 'rgba(136, 19, 55, 0.38)',
    dropWeight: 0.2,
  },
};

export const DRAGON_ACCELERATOR_ITEM_ID = 'drg_accel_hourglass';

/**
 * Tempo de chocar por raça/raridade (decisão do dono): raro demora bem mais.
 * O relógio anda offline e perder um dia não pune — cuidar do ovo uma vez
 * por dia só acelera (-12h e +energia), nunca atrasa.
 */
export const EGG_HATCH_TIME_DAYS: Record<DragonId, number> = {
  ignar: 1, // Raro — a primeira raça, ~1 dia
  glacius: 3, // Épico
  sylvara: 3, // Épico
  noxar: 7, // Lendário
  aetherion: 14, // Mítico
};
export const DAILY_EGG_CARE_REDUCTION_HOURS = 12;
export const HOURGLASS_REDUCTION_HOURS = 12;
const DAY_SEC = 24 * 60 * 60;

export interface DragonRitualMaterialDef {
  itemId: string;
  name: string;
  shortName: string;
  rarity: ItemRarity;
  dragonId?: DragonId;
  kind: 'fragment' | 'core' | 'accelerator';
  sources: string[];
}

export const DRAGON_RITUAL_MATERIALS: Record<string, DragonRitualMaterialDef> = {
  // Ignar (Raro)
  drg_frag_ignar: {
    itemId: 'drg_frag_ignar',
    name: 'Fragmento de Escama Ígnea',
    shortName: 'Escama Ígnea',
    rarity: 'raro',
    dragonId: 'ignar',
    kind: 'fragment',
    sources: ['Elites do Vulcão', 'Chefe Ígneo', 'Mini-chefes e chefes'],
  },
  // Glacius (Épico)
  drg_frag_glacius: {
    itemId: 'drg_frag_glacius',
    name: 'Fragmento Glacial',
    shortName: 'Frag. Glacial',
    rarity: 'epico',
    dragonId: 'glacius',
    kind: 'fragment',
    sources: ['Elites Glaciais', 'Chefe da Geada', 'Mini-chefes e chefes'],
  },
  drg_core_glacius: {
    itemId: 'drg_core_glacius',
    name: 'Núcleo de Geada',
    shortName: 'Núcleo de Geada',
    rarity: 'epico',
    dragonId: 'glacius',
    kind: 'core',
    sources: ['Chefe Glacial', 'Mini-chefes e chefes'],
  },
  // Sylvara (Épico)
  drg_frag_sylvara: {
    itemId: 'drg_frag_sylvara',
    name: 'Semente Ancestral',
    shortName: 'Semente Ancestral',
    rarity: 'epico',
    dragonId: 'sylvara',
    kind: 'fragment',
    sources: ['Elites da Floresta', 'Chefe Silvestre', 'Mini-chefes e chefes'],
  },
  drg_core_sylvara: {
    itemId: 'drg_core_sylvara',
    name: 'Essência da Floresta',
    shortName: 'Ess. da Floresta',
    rarity: 'epico',
    dragonId: 'sylvara',
    kind: 'core',
    sources: ['Chefe da Floresta', 'Mini-chefes e chefes'],
  },
  // Noxar (Lendário)
  drg_frag_noxar: {
    itemId: 'drg_frag_noxar',
    name: 'Fragmento Abissal',
    shortName: 'Frag. Abissal',
    rarity: 'lendario',
    dragonId: 'noxar',
    kind: 'fragment',
    sources: ['Fenda Sombria', 'Elites Abissais', 'Mini-chefes e chefes'],
  },
  drg_core_noxar: {
    itemId: 'drg_core_noxar',
    name: 'Coração das Trevas',
    shortName: 'Coração das Trevas',
    rarity: 'lendario',
    dragonId: 'noxar',
    kind: 'core',
    sources: ['Chefe da Fenda', 'Mini-chefes e chefes'],
  },
  // Aetherion (Mítico)
  drg_frag_aetherion: {
    itemId: 'drg_frag_aetherion',
    name: 'Fragmento Estelar',
    shortName: 'Frag. Estelar',
    rarity: 'mitico',
    dragonId: 'aetherion',
    kind: 'fragment',
    sources: ['Chefes Supremos', 'Eventos de Fenda', 'Mini-chefes e chefes'],
  },
  drg_core_aetherion: {
    itemId: 'drg_core_aetherion',
    name: 'Relíquia do Éter',
    shortName: 'Relíquia do Éter',
    rarity: 'mitico',
    dragonId: 'aetherion',
    kind: 'core',
    sources: ['Guardião Etéreo', 'Mini-chefes e chefes'],
  },
  // Acelerador de Incubação (Item Raro)
  [DRAGON_ACCELERATOR_ITEM_ID]: {
    itemId: DRAGON_ACCELERATOR_ITEM_ID,
    name: 'Ampulheta Astral',
    shortName: 'Ampulheta Astral',
    rarity: 'lendario',
    kind: 'accelerator',
    sources: ['Mini-chefes e chefes', 'Mini-chefes e chefes'],
  },
};

export interface DragonMaterialRequirement {
  itemId: string;
  qty: number;
}

export interface DragonUnlockRequirement {
  dragonId: DragonId;
  rarity: DragonRarity;
  minLevel: number;
  minAwakenedOthers: number;
  prerequisiteTitle: string;
  locationClue: string;
  goldCost: number;
  materials: DragonMaterialRequirement[];
  incubationDurationSec: number; // dias por raça/raridade (ver EGG_HATCH_TIME_DAYS)
  incubationLabel: string;
  bindingDuelRequired: boolean;
  bindingDuelName?: string;
  bindingDuelPower?: number;
  dropSourceSummary: string;
}

export const DRAGON_UNLOCK_REQUIREMENTS: Record<DragonId, DragonUnlockRequirement> = {
  ignar: {
    dragonId: 'ignar',
    rarity: 'raro',
    minLevel: 5,
    minAwakenedOthers: 0,
    prerequisiteTitle: 'Derrotar o Guardião da área ígnea',
    locationClue:
      'Explore o Vulcão Perdido, derrote o Guardião Magmático e libere o ninho na Câmara da Forja Profunda.',
    goldCost: 2000,
    materials: [{ itemId: 'drg_frag_ignar', qty: 10 }],
    incubationDurationSec: EGG_HATCH_TIME_DAYS.ignar * DAY_SEC,
    incubationLabel: 'Choca em 1 dia (Raro)',
    bindingDuelRequired: false,
    dropSourceSummary: 'Elites vulcânicos, Chefe Ígneo',
  },
  glacius: {
    dragonId: 'glacius',
    rarity: 'epico',
    minLevel: 12,
    minAwakenedOthers: 0,
    prerequisiteTitle: 'Encontrar o altar oculto na zona glacial',
    locationClue:
      'Adentre o Vale Congelado e revele o altar oculto na Cripta do Gelo Eterno para despertar o ovo cristalino.',
    goldCost: 6000,
    materials: [
      { itemId: 'drg_frag_glacius', qty: 18 },
      { itemId: 'drg_core_glacius', qty: 1 },
    ],
    incubationDurationSec: EGG_HATCH_TIME_DAYS.glacius * DAY_SEC,
    incubationLabel: 'Choca em 3 dias (Épico)',
    bindingDuelRequired: false,
    dropSourceSummary: 'Elites glaciais, Chefe da Geada',
  },
  sylvara: {
    dragonId: 'sylvara',
    rarity: 'epico',
    minLevel: 15,
    minAwakenedOthers: 0,
    prerequisiteTitle: 'Ativar 3 totens antigos na floresta',
    locationClue:
      'Ative os 3 totens antigos no bioma da Floresta Ancestral para revelar o Santuário da Árvore-Mãe.',
    goldCost: 8000,
    materials: [
      { itemId: 'drg_frag_sylvara', qty: 20 },
      { itemId: 'drg_core_sylvara', qty: 1 },
    ],
    incubationDurationSec: EGG_HATCH_TIME_DAYS.sylvara * DAY_SEC,
    incubationLabel: 'Choca em 3 dias (Épico)',
    bindingDuelRequired: false,
    dropSourceSummary: 'Elites da floresta, Chefe Silvestre',
  },
  noxar: {
    dragonId: 'noxar',
    rarity: 'lendario',
    minLevel: 20,
    minAwakenedOthers: 0,
    prerequisiteTitle: 'Localizar ou invocar a Fenda Sombria',
    locationClue:
      'Encontre ou invoque a Fenda Sombria (spawn raro/evento) na Floresta Sombria e prepare-se para o duelo contra a projeção de Noxar.',
    goldCost: 15000,
    materials: [
      { itemId: 'drg_frag_noxar', qty: 30 },
      { itemId: 'drg_core_noxar', qty: 2 },
    ],
    incubationDurationSec: EGG_HATCH_TIME_DAYS.noxar * DAY_SEC,
    incubationLabel: 'Choca em 7 dias (Lendário)',
    bindingDuelRequired: true,
    bindingDuelName: 'Projeção de Noxar',
    bindingDuelPower: 2,
    dropSourceSummary: 'Eventos de Fenda Sombria, Chefes',
  },
  aetherion: {
    dragonId: 'aetherion',
    rarity: 'mitico',
    minLevel: 25,
    minAwakenedOthers: 3,
    prerequisiteTitle: 'Ter 3 outros dragões despertados',
    locationClue:
      'Após despertar pelo menos 3 dragões, ascenda ao Templo Celestial, reúna as Relíquias do Éter e derrote o Guardião Etéreo.',
    goldCost: 40000,
    materials: [
      { itemId: 'drg_frag_aetherion', qty: 45 },
      { itemId: 'drg_core_aetherion', qty: 3 },
    ],
    incubationDurationSec: EGG_HATCH_TIME_DAYS.aetherion * DAY_SEC,
    incubationLabel: 'Choca em 14 dias (Mítico)',
    bindingDuelRequired: true,
    bindingDuelName: 'Guardião Etéreo',
    bindingDuelPower: 3,
    dropSourceSummary: 'Chefes Supremos, Fendas',
  },
};

export interface DragonMaterialProgress {
  itemId: string;
  name: string;
  shortName: string;
  rarity: ItemRarity;
  owned: number;
  required: number;
  met: boolean;
  pct: number;
  sources: string[];
}

export interface DragonUnlockEvaluation {
  requirement: DragonUnlockRequirement;
  rarityMeta: DragonRarityMeta;
  alreadyUnlocked: boolean;
  currentLevel: number;
  levelMet: boolean;
  awakenedOthers: number;
  awakenedMet: boolean;
  goldOwned: number;
  goldMet: boolean;
  materials: DragonMaterialProgress[];
  allMaterialsMet: boolean;
  canStartRitual: boolean;
  ritualStarted: boolean;
  incubationEndsAt: number | null;
  remainingIncubationSec: number;
  incubationComplete: boolean;
  bindingDuelRequired: boolean;
  bindingDuelWon: boolean;
  readyToAwaken: boolean;
  hourglassesOwned: number;
  accelerateCrystalCost: number;
  hatchTimeDays: number;
  canCareToday: boolean;
  careReductionHours: number;
}

export function getAccelerateCostCrystals(remainingSec: number): number {
  if (remainingSec <= 0) return 0;
  // ~1 Cristal por minuto restante, mínimo 10 e máximo 120
  return Math.max(10, Math.min(120, Math.ceil(remainingSec / 60)));
}

export function formatIncubationTimer(remainingSec: number): string {
  const safe = Math.max(0, Math.ceil(remainingSec));
  const days = Math.floor(safe / 86400);
  const h = Math.floor((safe % 86400) / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (days > 0) {
    return `${days}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  }
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function localDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function evaluateDragonUnlock(
  dragonId: DragonId,
  profile: PlayerProfile,
  nowMs: number = Date.now()
): DragonUnlockEvaluation {
  const req = DRAGON_UNLOCK_REQUIREMENTS[dragonId];
  const rarityMeta = DRAGON_RARITY_META[req.rarity];
  const egg = profile.campaign.eggs[dragonId];
  const dragon = profile.campaign.dragons[dragonId];
  const bag = profile.economy?.bag ?? {};

  const alreadyUnlocked = egg.status === 'hatched' || Boolean(dragon?.unlocked);
  const currentLevel = Math.max(1, profile.accountLevel ?? 1);
  const levelMet = currentLevel >= req.minLevel;

  const awakenedOthers = (Object.keys(DRAGON_UNLOCK_REQUIREMENTS) as DragonId[]).filter(
    (id) =>
      id !== dragonId &&
      (profile.campaign.dragons[id]?.unlocked || profile.campaign.eggs[id]?.status === 'hatched')
  ).length;
  const awakenedMet = awakenedOthers >= req.minAwakenedOthers;

  const goldOwned = Math.max(0, profile.coins ?? 0);
  const goldMet = goldOwned >= req.goldCost;

  const materials: DragonMaterialProgress[] = req.materials.map((m) => {
    const def = DRAGON_RITUAL_MATERIALS[m.itemId];
    const owned = Math.max(0, Math.floor(bag[m.itemId] ?? 0));
    return {
      itemId: m.itemId,
      name: def?.name ?? m.itemId,
      shortName: def?.shortName ?? m.itemId,
      rarity: def?.rarity ?? req.rarity,
      owned,
      required: m.qty,
      met: owned >= m.qty,
      pct: Math.min(100, Math.round((owned / Math.max(1, m.qty)) * 100)),
      sources: def?.sources ?? [],
    };
  });

  const allMaterialsMet = materials.every((m) => m.met);

  const ritualStarted = Boolean(egg.ritualPaid);
  const incubationEndsAt =
    typeof egg.incubationEndsAt === 'number' && egg.incubationEndsAt > 0
      ? egg.incubationEndsAt
      : null;

  const remainingIncubationSec =
    ritualStarted && incubationEndsAt !== null
      ? Math.max(0, Math.ceil((incubationEndsAt - nowMs) / 1000))
      : 0;

  const incubationComplete =
    alreadyUnlocked ||
    (ritualStarted && (req.incubationDurationSec <= 0 || remainingIncubationSec <= 0));

  const bindingDuelWon = Boolean(egg.bindingDuelWon);
  // Coração da Temporada 1: achar o ovo primeiro. Ritual sem ovo
  // encontrado era atalho que pulava a jornada (auditoria de evolução).
  const eggFound = egg.status === 'found';
  const canStartRitual =
    eggFound &&
    !alreadyUnlocked &&
    !ritualStarted &&
    levelMet &&
    awakenedMet &&
    goldMet &&
    allMaterialsMet;

  const readyToAwaken =
    !alreadyUnlocked &&
    ((ritualStarted && incubationComplete && (!req.bindingDuelRequired || bindingDuelWon)) ||
      // Ovo que já estava pronto antes da regra de dias não perde o nascimento.
      (egg.status === 'found' &&
        Boolean(egg.hatchTimeWaived) &&
        egg.incubationProgress >= egg.incubationRequired));

  const hourglassesOwned = Math.max(0, Math.floor(bag[DRAGON_ACCELERATOR_ITEM_ID] ?? 0));
  const accelerateCrystalCost = getAccelerateCostCrystals(remainingIncubationSec);

  return {
    requirement: req,
    rarityMeta,
    alreadyUnlocked,
    currentLevel,
    levelMet,
    awakenedOthers,
    awakenedMet,
    goldOwned,
    goldMet,
    materials,
    allMaterialsMet,
    canStartRitual,
    ritualStarted,
    incubationEndsAt,
    remainingIncubationSec,
    incubationComplete,
    bindingDuelRequired: req.bindingDuelRequired,
    bindingDuelWon,
    readyToAwaken,
    hourglassesOwned,
    accelerateCrystalCost,
    hatchTimeDays: EGG_HATCH_TIME_DAYS[dragonId],
    canCareToday:
      !alreadyUnlocked &&
      egg.status === 'found' &&
      egg.lastCareDate !== localDateKey(nowMs),
    careReductionHours: DAILY_EGG_CARE_REDUCTION_HOURS,
  };
}

/**
 * Distribui fragmentos e essências específicas dos 5 dragões proporcionalmente
 * à raridade em elites, chefes de bioma, eventos de fenda e guardiões.
 */
export function rollDragonRitualDrops(params: {
  category: EnemyCategory;
  sourceName: string;
  eggId?: DragonId;
  luckBoost?: number;
  isNightmare?: boolean;
}): MatchLootDrop[] {
  const { category, sourceName, eggId, luckBoost = 0, isNightmare = false } = params;
  if (category === 'comum') return [];

  const drops: MatchLootDrop[] = [];
  const makeId = () => `drg_drop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // Probabilidade base por categoria de inimigo
  const baseFragChance =
    category === 'elite'
      ? 0.42
      : category === 'mini_chefe'
        ? 0.72
        : category === 'chefe_masmorra'
          ? 0.9
          : 0.97;

  const coreChance =
    category === 'elite'
      ? 0.04
      : category === 'mini_chefe'
        ? 0.2
        : category === 'chefe_masmorra'
          ? 0.5
          : 0.7;

  // Escolhe dragão alvo: se estiver em região de um dragão, favorece ele; senão sorteio ponderado pela raridade
  let targetDragonId: DragonId = eggId ?? 'ignar';
  if (!eggId) {
    const r = Math.random();
    if (r < 0.36) targetDragonId = 'ignar';
    else if (r < 0.62) targetDragonId = 'glacius';
    else if (r < 0.83) targetDragonId = 'sylvara';
    else if (r < 0.95) targetDragonId = 'noxar';
    else targetDragonId = 'aetherion';
  }

  const req = DRAGON_UNLOCK_REQUIREMENTS[targetDragonId];
  const rarityWeight = DRAGON_RARITY_META[req.rarity].dropWeight;
  const effectiveFragChance = Math.min(
    0.98,
    (baseFragChance * (0.45 + 0.55 * rarityWeight)) + luckBoost * 0.2 + (isNightmare ? 0.12 : 0)
  );

  const fragReq = req.materials.find(
    (m) => DRAGON_RITUAL_MATERIALS[m.itemId]?.kind === 'fragment'
  );
  if (fragReq && Math.random() < effectiveFragChance) {
    const def = DRAGON_RITUAL_MATERIALS[fragReq.itemId];
    const baseQty =
      category === 'elite'
        ? 1
        : category === 'mini_chefe'
          ? 2
          : category === 'chefe_masmorra'
            ? 3
            : 4;
    const qty = Math.max(1, isNightmare ? baseQty + 1 : baseQty);
    drops.push({
      id: makeId(),
      kind: 'bag',
      itemId: def.itemId,
      name: def.name,
      rarity: def.rarity,
      quantity: qty,
      sourceName,
      sourceCategory: category,
    });
  }

  const coreReq = req.materials.find((m) => DRAGON_RITUAL_MATERIALS[m.itemId]?.kind === 'core');
  const effectiveCoreChance = Math.min(
    0.85,
    coreChance * rarityWeight + luckBoost * 0.1 + (isNightmare ? 0.15 : 0)
  );
  if (coreReq && Math.random() < effectiveCoreChance) {
    const def = DRAGON_RITUAL_MATERIALS[coreReq.itemId];
    drops.push({
      id: makeId(),
      kind: 'bag',
      itemId: def.itemId,
      name: def.name,
      rarity: def.rarity,
      quantity: 1,
      sourceName,
      sourceCategory: category,
    });
  }

  // Chance rara de Ampulheta Astral em chefes
  if ((category === 'chefe_masmorra' || category === 'chefe_lendario') && Math.random() < 0.14) {
    const acc = DRAGON_RITUAL_MATERIALS[DRAGON_ACCELERATOR_ITEM_ID];
    drops.push({
      id: makeId(),
      kind: 'bag',
      itemId: acc.itemId,
      name: acc.name,
      rarity: acc.rarity,
      quantity: 1,
      sourceName,
      sourceCategory: category,
    });
  }

  return drops;
}
