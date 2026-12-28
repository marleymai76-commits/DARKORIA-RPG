import type {
  DailyObjectiveState,
  MatchResult,
  PlayerProfile,
  WorldMapTile,
} from '../types/game.ts';
import { grantBattlePassXp } from './battlePass.ts';
import { DRAGON_EGGS, getDragonEvolutionStage } from './dragons.ts';
import { grantContractPoints, grantCosmetics } from './skins.ts';
import { normalizeProfessionState } from './professions.ts';
import {
  DRAGON_ACCELERATOR_ITEM_ID,
  EGG_HATCH_TIME_DAYS,
  evaluateDragonUnlock,
  formatIncubationTimer,
} from './dragonRituals.ts';

/**
 * Fase 1 da estratégia do DARKORIA — a ideia do dono no centro:
 *
 *   Temporada 1: achar um ovo de dragão, chocar, cuidar e ajudar a crescer.
 *   Temporada 2: com o dragão adulto, voar com ele e destruir os inimigos.
 *
 * Esta camada NÃO apaga nada do jogo: ela só torna a jornada visível
 * (lobby + Diário) e cria o objetivo do dia — 3 contratos curtos das
 * cidades, barra diária de prêmios e baú do dragão que acumula offline.
 * Quem perde um dia não é punido: os contratos simplesmente renovam.
 */

// ---------------------------------------------------------------------------
// Jornada do dragão (objetivo principal)
// ---------------------------------------------------------------------------

export type DragonJourneyStepId =
  | 'find_egg'
  | 'hatch'
  | 'grow'
  | 'fly'
  | 'destroy';

export interface DragonJourneyStep {
  id: DragonJourneyStepId;
  title: string;
  detail: string;
  status: 'done' | 'current' | 'locked';
}

export interface DragonJourney {
  steps: DragonJourneyStep[];
  currentStep: DragonJourneyStep;
  /** Frase curta para o lobby: onde o jogador está e o próximo passo. */
  headline: string;
  /** 0..100 da jornada ovo → voo na Temporada 2. */
  pct: number;
  dragonName: string | null;
}

export function buildDragonJourney(
  profile: PlayerProfile,
  nowMs: number = Date.now()
): DragonJourney {
  const eggs = DRAGON_EGGS.map((def) => ({
    def,
    egg: profile.campaign.eggs[def.id],
    dragon: profile.campaign.dragons[def.id],
  }));
  const hatched = eggs.filter((e) => e.dragon?.unlocked);
  const found = eggs.filter((e) => e.egg && e.egg.status !== 'not_found');
  const season2Unlocked = Boolean(
    profile.season2?.season2Unlocked ||
      profile.campaign.narrative?.season2Unlocked
  );
  const territorialBosses = profile.season2?.defeatedTerritorialBosses?.length ?? 0;

  // Dragão em foco: o mais crescido; senão o ovo mais perto de chocar;
  // senão o ovo com mais pistas.
  const focusDragon = [...hatched].sort(
    (a, b) => (b.dragon.level ?? 1) - (a.dragon.level ?? 1)
  )[0];
  const focusEgg = [...found]
    .filter((e) => !e.dragon?.unlocked)
    .sort(
      (a, b) =>
        b.egg.incubationProgress / Math.max(1, b.egg.incubationRequired) -
        a.egg.incubationProgress / Math.max(1, a.egg.incubationRequired)
    )[0];
  const focusClue = [...eggs].sort(
    (a, b) => (b.egg?.cluesFound?.length ?? 0) - (a.egg?.cluesFound?.length ?? 0)
  )[0];

  const dragonLevel = focusDragon?.dragon.level ?? 0;
  const isAdult = dragonLevel >= 21; // Adulto (Nv. 21) libera a montaria/voo.
  const stage = focusDragon ? getDragonEvolutionStage(dragonLevel) : null;

  const findDone = found.length > 0;
  const hatchDone = hatched.length > 0;
  const growDone = isAdult;
  const flyDone = isAdult && season2Unlocked;
  const destroyDone = territorialBosses >= 16;

  const clueCount = focusClue?.egg?.cluesFound?.length ?? 0;
  const incubationPct = focusEgg
    ? Math.min(
        100,
        Math.floor(
          (focusEgg.egg.incubationProgress /
            Math.max(1, focusEgg.egg.incubationRequired)) *
            100
        )
      )
    : 0;

  const rawSteps: Array<Omit<DragonJourneyStep, 'status'> & { done: boolean }> = [
    {
      id: 'find_egg',
      title: 'Temporada 1 · Achar um ovo de dragão',
      detail: findDone
        ? `${found.length} de 5 ovos encontrados.`
        : clueCount > 0
          ? `${clueCount} de 3 pistas do ovo de ${focusClue.def.dragonName} (${focusClue.def.regionName}). Siga as pistas e derrote o guardião.`
          : 'Explore o mundo aberto e a campanha: siga as pistas dos cinco ovos ancestrais e derrote o guardião do primeiro.',
      done: findDone,
    },
    {
      id: 'hatch',
      title: 'Chocar o ovo',
      detail: hatchDone
        ? `${hatched.length} de 5 dragões já nasceram.`
        : focusEgg
          ? (() => {
              const ev = evaluateDragonUnlock(focusEgg.def.id, profile, nowMs);
              const days = EGG_HATCH_TIME_DAYS[focusEgg.def.id];
              const remaining =
                ev.ritualStarted && !ev.incubationComplete
                  ? ` Faltam ${formatIncubationTimer(ev.remainingIncubationSec)}.`
                  : ` Tempo para chocar: ${days} ${days === 1 ? 'dia' : 'dias'}.`;
              const care = ev.canCareToday
                ? ' Cuide do ovo hoje em Dragões para acelerar -12h.'
                : ' Cuidado de hoje feito.';
              return `Ovo de ${focusEgg.def.dragonName} em ${incubationPct}% de incubação.${remaining}${care} Perder um dia não pune.`;
            })()
          : 'Depois de achar o ovo, cuide dele em Dragões até chocar. Ignar 1 dia, Glacius e Sylvara 3, Noxar 7, Aetherion 14.',
      done: hatchDone,
    },
    {
      id: 'grow',
      title: 'Ajudar o dragão a crescer',
      detail: growDone
        ? `${focusDragon.def.dragonName} é Adulto (Nv. ${dragonLevel}) e já pode ser montado.`
        : focusDragon
          ? `${focusDragon.def.dragonName} está ${stage?.label} (Nv. ${dragonLevel}). Faltam ${Math.max(0, 21 - dragonLevel)} nível(is) para Adulto (Nv. 21): leve-o para a batalha e treine em Dragões.`
          : 'Filhote → Jovem (Nv. 11) → Adulto (Nv. 21), lutando ao seu lado.',
      done: growDone,
    },
    {
      id: 'fly',
      title: 'Temporada 2 · Voar com seu dragão',
      detail: flyDone
        ? 'Os céus de O Despertar dos Céus são seus: monte, voe e cace de cima.'
        : isAdult
          ? 'Seu dragão adulto já voa no mundo aberto. Termine a Primeira Temporada para levar o voo ao continente da Temporada 2.'
          : 'Com o dragão Adulto (Nv. 21), a montaria e o voo liberam — e a Temporada 2 é o céu dele.',
      done: flyDone,
    },
    {
      id: 'destroy',
      title: 'Destruir os inimigos montado',
      detail: destroyDone
        ? 'Todos os 16 chefes territoriais caíram diante do seu dragão. 🏆'
        : flyDone
          ? `${territorialBosses} de 16 chefes territoriais derrotados. Voe pelos territórios e destrua os inimigos de cima.`
          : 'Na Temporada 2, você e seu dragão adulto destroem chefes e hordas pelo céu.',
      done: destroyDone,
    },
  ];

  const currentIndex = rawSteps.findIndex((s) => !s.done);
  const steps: DragonJourneyStep[] = rawSteps.map((s, i) => ({
    id: s.id,
    title: s.title,
    detail: s.detail,
    status: s.done ? 'done' : i === currentIndex ? 'current' : 'locked',
  }));
  const currentStep =
    steps[currentIndex === -1 ? steps.length - 1 : currentIndex];

  // % da jornada com progresso parcial dentro da etapa atual.
  let partial = 0;
  if (!findDone) partial = clueCount / 3;
  else if (!hatchDone) partial = incubationPct / 100;
  else if (!growDone) partial = Math.min(1, dragonLevel / 21);
  else if (!flyDone) partial = 0.5;
  else if (!destroyDone) partial = territorialBosses / 16;
  const doneCount = rawSteps.filter((s) => s.done).length;
  const pct =
    currentIndex === -1
      ? 100
      : Math.min(99, Math.floor(((doneCount + partial) / rawSteps.length) * 100));

  const dragonName =
    focusDragon?.def.dragonName ?? focusEgg?.def.dragonName ?? null;
  const headline =
    currentIndex === -1
      ? 'Jornada completa: você voa e destrói inimigos com seu dragão 🏆'
      : `Jornada do dragão: ${currentStep.title.replace(/^Temporada [12] · /, '')}${
          dragonName ? ` (${dragonName})` : ''
        }`;

  return { steps, currentStep, headline, pct, dragonName };
}

// ---------------------------------------------------------------------------
// Objetivo do dia — 3 contratos das cidades + barra de prêmios
// ---------------------------------------------------------------------------

export type CityContractKind =
  | 'kills'
  | 'elites'
  | 'bosses'
  | 'chests'
  | 'matches_won'
  | 'campaign_stages'
  | 'special_casts'
  | 'professions';

export interface CityContract {
  id: string;
  city: string;
  title: string;
  description: string;
  kind: CityContractKind;
  target: number;
  /** Pontos na barra diária (40 + 30 + 30 = 100). */
  points: number;
  progress: number;
  done: boolean;
}

interface CityContractDef {
  id: string;
  city: string;
  title: string;
  description: string;
  kind: CityContractKind;
  target: number;
}

export const CITY_CONTRACT_POOL: CityContractDef[] = [
  {
    id: 'contrato_bastilha_caravana',
    city: 'Bastilha de Darkoria',
    title: 'Defenda a caravana de Bastilha',
    description: 'Derrote 25 monstros para a estrada da capital ficar segura.',
    kind: 'kills',
    target: 25,
  },
  {
    id: 'contrato_margens_elites',
    city: 'Margens do Pântano',
    title: 'Elites nas Margens',
    description: 'Derrote 2 elites de brilho azul que rondam as Margens.',
    kind: 'elites',
    target: 2,
  },
  {
    id: 'contrato_capital_chefe',
    city: 'Capital Ancestral',
    title: 'Ameaça à Capital',
    description: 'Derrote 1 chefe para a Capital respirar tranquila.',
    kind: 'bosses',
    target: 1,
  },
  {
    id: 'contrato_ruinas_baus',
    city: 'Ruínas Antigas',
    title: 'Tesouros das Ruínas',
    description: 'Abra 2 baús escondidos para os escribas das Ruínas.',
    kind: 'chests',
    target: 2,
  },
  {
    id: 'contrato_floresta_cacada',
    city: 'Floresta Amaldiçoada',
    title: 'Caçada da Floresta',
    description: 'Vença 1 partida e volte com a notícia para a Floresta.',
    kind: 'matches_won',
    target: 1,
  },
  {
    id: 'contrato_santuario_campanha',
    city: 'Santuário de Aetherion',
    title: 'Marcha do Santuário',
    description: 'Conclua 1 fase da Campanha a pedido do Santuário.',
    kind: 'campaign_stages',
    target: 1,
  },
  {
    id: 'contrato_picos_habilidades',
    city: 'Picos de Glacius',
    title: 'Treino nos Picos',
    description: 'Use sua Habilidade Especial 4 vezes no frio dos Picos.',
    kind: 'special_casts',
    target: 4,
  },
  {
    id: 'contrato_vulcao_horda',
    city: 'Vulcão de Ignar',
    title: 'Horda do Vulcão',
    description: 'Derrote 40 monstros nas encostas do Vulcão.',
    kind: 'kills',
    target: 40,
  },
  {
    id: 'contrato_capital_elites',
    city: 'Capital Ancestral',
    title: 'Guarda da Capital',
    description: 'Derrote 3 elites para a guarda da Capital.',
    kind: 'elites',
    target: 3,
  },
  {
    id: 'contrato_mercado_oficina',
    city: 'Mercado de Bastilha',
    title: 'Encomenda da Oficina',
    description: 'Trabalhe nas Profissões: coletar, fabricar, usar ou vender conta. Faça 6 ações.',
    kind: 'professions',
    target: 6,
  },
  {
    id: 'contrato_mercado_feira',
    city: 'Feira dos Caçadores',
    title: 'Feira dos Caçadores',
    description: 'A feira precisa de mercadoria: faça 8 ações nas Profissões (coletar, fabricar, usar ou vender).',
    kind: 'professions',
    target: 8,
  },
];

export const DAILY_OBJECTIVE_MILESTONES = [40, 70, 100] as const;
export type DailyObjectiveMilestone =
  (typeof DAILY_OBJECTIVE_MILESTONES)[number];

export function dailyObjectiveMilestoneReward(
  milestone: DailyObjectiveMilestone
): { coins: number; crystals: number; essence: number; fragments: number } {
  switch (milestone) {
    case 40:
      return { coins: 200, crystals: 4, essence: 15, fragments: 0 };
    case 70:
      return { coins: 350, crystals: 8, essence: 25, fragments: 1 };
    case 100:
      return { coins: 600, crystals: 15, essence: 45, fragments: 2 };
  }
}

function hashDateKey(dateKey: string): number {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/** Os 3 contratos do dia: determinísticos pela data, iguais para todos. */
export function cityContractsForDate(
  dateKey: string
): Array<CityContractDef & { points: number }> {
  const start = hashDateKey(dateKey) % CITY_CONTRACT_POOL.length;
  const picked: CityContractDef[] = [];
  const usedKinds = new Set<string>();
  for (let step = 0; picked.length < 3 && step < CITY_CONTRACT_POOL.length; step += 1) {
    const def = CITY_CONTRACT_POOL[(start + step * 3) % CITY_CONTRACT_POOL.length];
    if (picked.some((p) => p.id === def.id)) continue;
    if (usedKinds.has(def.kind) && step < CITY_CONTRACT_POOL.length - 3) continue;
    usedKinds.add(def.kind);
    picked.push(def);
  }
  const points = [40, 30, 30];
  return picked.map((def, i) => ({ ...def, points: points[i] }));
}

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Baú de boas-vindas: quem entra já encontra algo acumulado. */
export const DRAGON_CHEST_WELCOME_MS = 2 * 60 * 60 * 1000;
export const DRAGON_CHEST_CAP_MS = 12 * 60 * 60 * 1000;

export function createDefaultDailyObjectiveState(
  nowMs: number = Date.now(),
  dateKey: string = getLocalDateKey(new Date(nowMs))
): DailyObjectiveState {
  return {
    date: dateKey,
    contractProgress: {},
    claimedMilestones: [],
    dragonChestSince: nowMs - DRAGON_CHEST_WELCOME_MS,
    loginCalendar: { claimedDays: 0, lastClaimDate: null },
  };
}

export function normalizeDailyObjectiveState(
  raw: unknown,
  nowMs: number = Date.now(),
  dateKey: string = getLocalDateKey(new Date(nowMs))
): DailyObjectiveState {
  const base = createDefaultDailyObjectiveState(nowMs, dateKey);
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<DailyObjectiveState>;
  const chestSince =
    typeof data.dragonChestSince === 'number' &&
    Number.isFinite(data.dragonChestSince) &&
    data.dragonChestSince > 0 &&
    data.dragonChestSince <= nowMs
      ? data.dragonChestSince
      : base.dragonChestSince;
  const loginCalendar = normalizeLoginCalendarState(data.loginCalendar);
  // Dia novo: contratos renovam sem punir; o baú continua acumulando e
  // o calendário de 7 dias NUNCA volta para trás (conquista preservada).
  if (data.date !== dateKey) {
    return { ...base, dragonChestSince: chestSince, loginCalendar };
  }
  const contractProgress: Record<string, number> = {};
  if (data.contractProgress && typeof data.contractProgress === 'object') {
    for (const def of cityContractsForDate(dateKey)) {
      const value = Number(
        (data.contractProgress as Record<string, unknown>)[def.id]
      );
      if (Number.isFinite(value) && value > 0) {
        contractProgress[def.id] = Math.min(def.target, Math.floor(value));
      }
    }
  }
  const claimedMilestones = Array.isArray(data.claimedMilestones)
    ? DAILY_OBJECTIVE_MILESTONES.filter((m) =>
        (data.claimedMilestones as unknown[]).includes(m)
      )
    : [];
  return {
    date: dateKey,
    contractProgress,
    claimedMilestones: [...claimedMilestones],
    dragonChestSince: chestSince,
    loginCalendar,
  };
}

// ---------------------------------------------------------------------------
// Calendário de login de 7 dias — "O Despertar do Ovo" (com o Claude)
// ---------------------------------------------------------------------------
//
// Recompensa FIXA e visível desde o dia 1: sem sorte, sem caixa, sem
// vantagem comprável (nada aqui se compra; tudo se ganha jogando).
// Conta dias JOGADOS, não consecutivos: faltar um dia não zera, não
// perde prêmio e não pune — o próximo dia do calendário espera.
// Adaptado ao jogo real: materiais das profissões (Ferreiro, Alquimista,
// Caçador), Ampulheta Astral do cuidado do ovo (-12h), XP do Passe pelo
// Objetivo do dia e, no dia 7, o título Guardião do Primeiro Sopro.

export const LOGIN_CALENDAR_TITLE_ID = 'guardiao_primeiro_sopro';

export interface LoginCalendarReward {
  day: number;
  title: string;
  story: string;
  coins: number;
  crystals: number;
  essence: number;
  fragments: number;
  /** Materiais de profissão por id (minerio_sombrio, erva_lunar, couro_dragao). */
  materials: Record<string, number>;
  /** Ampulhetas Astrais (cuidado do ovo -12h cada). */
  hourglasses: number;
  battlePassXp: number;
  titleId?: string;
  /** Texto curto do prêmio, mostrado desde o dia 1. */
  label: string;
}

export const LOGIN_CALENDAR_REWARDS: LoginCalendarReward[] = [
  {
    day: 1, title: 'O ovo encontrado',
    story: 'Nas ruínas, algo quente pulsa sob a pedra. O primeiro dia é o achado.',
    coins: 300, crystals: 0, essence: 0, fragments: 0,
    materials: { minerio_sombrio: 6 }, hourglasses: 0, battlePassXp: 0,
    label: '300 ouro + 6 Minério Sombrio (Ferreiro)',
  },
  {
    day: 2, title: 'A primeira brasa',
    story: 'A casca esquenta. Ervas lunares acalmam o que dorme lá dentro.',
    coins: 0, crystals: 0, essence: 25, fragments: 0,
    materials: { erva_lunar: 6 }, hourglasses: 0, battlePassXp: 0,
    label: '6 Erva Lunar (Alquimista) + 25 essência',
  },
  {
    day: 3, title: 'A escama',
    story: 'Uma escama cai da casca: o dragão já sonha com o céu.',
    coins: 400, crystals: 0, essence: 0, fragments: 0,
    materials: { couro_dragao: 6 }, hourglasses: 0, battlePassXp: 0,
    label: '400 ouro + 6 Couro de Dragão (Caçador)',
  },
  {
    day: 4, title: 'O cuidado',
    story: 'Quem cuida do ovo todos os dias ouve o coração bater mais forte.',
    coins: 0, crystals: 10, essence: 0, fragments: 0,
    materials: {}, hourglasses: 1, battlePassXp: 0,
    label: '1 Ampulheta Astral (ovo -12h) + 10 cristais',
  },
  {
    day: 5, title: 'A oficina',
    story: 'Ferreiro, Alquimista e Caçador preparam a chegada do filhote.',
    coins: 500, crystals: 0, essence: 0, fragments: 0,
    materials: { minerio_sombrio: 8, erva_lunar: 8, couro_dragao: 8 },
    hourglasses: 0, battlePassXp: 0,
    label: '500 ouro + 8 de cada material de profissão',
  },
  {
    day: 6, title: 'Os contratos',
    story: 'As cidades reconhecem o guardião: o Objetivo do dia rende mais.',
    coins: 0, crystals: 15, essence: 40, fragments: 1,
    materials: {}, hourglasses: 0, battlePassXp: 100,
    label: '15 cristais + 40 essência + 1 fragmento + 100 XP do Passe',
  },
  {
    day: 7, title: 'O Primeiro Sopro',
    story: 'A casca racha. O primeiro sopro é seu, Guardião.',
    coins: 1000, crystals: 25, essence: 0, fragments: 0,
    materials: {}, hourglasses: 2, battlePassXp: 0,
    titleId: LOGIN_CALENDAR_TITLE_ID,
    label: 'Título Guardião do Primeiro Sopro + 1.000 ouro + 25 cristais + 2 Ampulhetas',
  },
];

export function loginCalendarRewardForDay(day: number): LoginCalendarReward | null {
  return LOGIN_CALENDAR_REWARDS.find((r) => r.day === day) ?? null;
}

export function normalizeLoginCalendarState(raw: unknown): {
  claimedDays: number;
  lastClaimDate: string | null;
} {
  if (!raw || typeof raw !== 'object') return { claimedDays: 0, lastClaimDate: null };
  const data = raw as { claimedDays?: unknown; lastClaimDate?: unknown };
  const claimedDays = Math.max(
    0,
    Math.min(7, Math.floor(Number(data.claimedDays) || 0))
  );
  const lastClaimDate =
    typeof data.lastClaimDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(data.lastClaimDate)
      ? data.lastClaimDate
      : null;
  return { claimedDays, lastClaimDate };
}

export interface LoginCalendarStatus {
  claimedDays: number;
  /** Próximo dia a resgatar (1..7) ou null se completou. */
  nextDay: number | null;
  /** Pode resgatar hoje? Um resgate por dia jogado, sem exigir sequência. */
  canClaimToday: boolean;
  completed: boolean;
  rewards: LoginCalendarReward[];
}

export function buildLoginCalendar(
  profile: PlayerProfile,
  nowMs: number = Date.now()
): LoginCalendarStatus {
  const dateKey = getLocalDateKey(new Date(nowMs));
  const state = normalizeLoginCalendarState(profile.dailyObjective?.loginCalendar);
  const completed = state.claimedDays >= 7;
  return {
    claimedDays: state.claimedDays,
    nextDay: completed ? null : state.claimedDays + 1,
    canClaimToday: !completed && state.lastClaimDate !== dateKey,
    completed,
    rewards: LOGIN_CALENDAR_REWARDS,
  };
}

/**
 * Aplica no perfil a parte NÃO-monetária do prêmio (materiais de
 * profissão no espelho, Ampulheta na mochila, XP do Passe e título) e
 * marca o dia como resgatado. Ouro/cristais/essência/fragmentos vêm do
 * servidor (carteira autoritativa), como nos marcos do Objetivo do dia.
 * Se o servidor já concedeu materiais/Ampulheta, o chamador passa
 * serverGranted para não duplicar.
 */
export function applyLoginCalendarClaim(
  profile: PlayerProfile,
  day: number,
  nowMs: number = Date.now(),
  serverGranted: { materials?: boolean; hourglasses?: boolean } = {}
): PlayerProfile {
  const reward = loginCalendarRewardForDay(day);
  const status = buildLoginCalendar(profile, nowMs);
  if (!reward || status.nextDay !== day || !status.canClaimToday) return profile;
  const dateKey = getLocalDateKey(new Date(nowMs));
  const daily = normalizeDailyObjectiveState(profile.dailyObjective, nowMs, dateKey);

  let next: PlayerProfile = {
    ...profile,
    dailyObjective: {
      ...daily,
      loginCalendar: { claimedDays: day, lastClaimDate: dateKey },
    },
  };

  if (!serverGranted.materials && Object.keys(reward.materials).length > 0) {
    const professions = normalizeProfessionState(next.professions);
    const materials = { ...professions.materials };
    for (const [id, qty] of Object.entries(reward.materials)) {
      materials[id] = (materials[id] ?? 0) + qty;
    }
    next = { ...next, professions: { ...professions, materials } };
  }

  if (!serverGranted.hourglasses && reward.hourglasses > 0 && next.economy) {
    const bag = { ...next.economy.bag };
    bag[DRAGON_ACCELERATOR_ITEM_ID] =
      (bag[DRAGON_ACCELERATOR_ITEM_ID] ?? 0) + reward.hourglasses;
    next = { ...next, economy: { ...next.economy, bag } };
  }

  if (reward.battlePassXp > 0) {
    const bp = grantBattlePassXp(next.battlePass, reward.battlePassXp);
    next = { ...next, battlePass: bp.state };
  }

  if (reward.titleId) {
    next = grantCosmetics(next, { titleId: reward.titleId });
    next = { ...next, equippedTitleId: reward.titleId };
  }
  return next;
}

export interface DailyObjective {
  date: string;
  contracts: CityContract[];
  /** 0..100 pontos da barra diária. */
  points: number;
  claimableMilestones: DailyObjectiveMilestone[];
  claimedMilestones: DailyObjectiveMilestone[];
  chest: DragonChestStatus;
}

export function buildDailyObjective(
  profile: PlayerProfile,
  nowMs: number = Date.now()
): DailyObjective {
  const dateKey = getLocalDateKey(new Date(nowMs));
  const state = normalizeDailyObjectiveState(profile.dailyObjective, nowMs, dateKey);
  const contracts = cityContractsForDate(dateKey).map((def) => {
    const progress = Math.min(def.target, state.contractProgress[def.id] ?? 0);
    return { ...def, progress, done: progress >= def.target };
  });
  const points = contracts.reduce(
    (sum, c) => sum + (c.done ? c.points : 0),
    0
  );
  const claimed = DAILY_OBJECTIVE_MILESTONES.filter((m) =>
    state.claimedMilestones.includes(m)
  );
  return {
    date: dateKey,
    contracts,
    points,
    claimableMilestones: DAILY_OBJECTIVE_MILESTONES.filter(
      (m) => points >= m && !state.claimedMilestones.includes(m)
    ),
    claimedMilestones: [...claimed],
    chest: dragonChestStatus(state, profile.accountLevel, nowMs),
  };
}

function contractDelta(kind: CityContractKind, result: MatchResult): number {
  switch (kind) {
    case 'kills':
      return Math.max(0, result.kills);
    case 'elites':
      return Math.max(0, result.elitesDefeated ?? 0);
    case 'bosses':
      return result.bossDefeated ? 1 : 0;
    case 'chests':
      return Math.max(0, result.campaignSummary?.chestsOpened ?? 0);
    case 'matches_won':
      return result.victory ? 1 : 0;
    case 'campaign_stages':
      return result.victory && result.campaignSummary?.objectiveCompleted
        ? 1
        : 0;
    case 'special_casts':
      return Math.max(0, result.specialCasts);
    case 'professions':
      // Avança fora de partida, em advanceProfessionObjective.
      return 0;
  }
}

/** XP do Passe de Batalha por ponto novo do Objetivo do dia (100 pts = 200 XP). */
export const BATTLE_PASS_XP_PER_DAILY_POINT = 2;

/** Avança os contratos do dia com o resultado de uma partida. */
export function advanceDailyObjective(
  profile: PlayerProfile,
  result: MatchResult,
  nowMs: number = Date.now()
): PlayerProfile {
  return advanceContracts(profile, (kind) => contractDelta(kind, result), nowMs);
}

/**
 * Profissões entram no Objetivo do dia de verdade: cada ação de coletar,
 * fabricar, usar ou vender avança o contrato de oficina/feira do dia
 * (quando ele está entre os 3 contratos), com os mesmos pontos, XP do
 * Passe e acúmulo para skins dos contratos de combate.
 */
export function advanceProfessionObjective(
  profile: PlayerProfile,
  actions: number = 1,
  nowMs: number = Date.now()
): PlayerProfile {
  const delta = Math.max(0, Math.floor(actions));
  if (delta <= 0) return profile;
  return advanceContracts(
    profile,
    (kind) => (kind === 'professions' ? delta : 0),
    nowMs
  );
}

function advanceContracts(
  profile: PlayerProfile,
  deltaForKind: (kind: CityContractKind) => number,
  nowMs: number
): PlayerProfile {
  const dateKey = getLocalDateKey(new Date(nowMs));
  const state = normalizeDailyObjectiveState(profile.dailyObjective, nowMs, dateKey);
  const pointsBefore = buildDailyObjective(profile, nowMs).points;
  const contractProgress = { ...state.contractProgress };
  let changed =
    profile.dailyObjective?.date !== dateKey ||
    profile.dailyObjective?.dragonChestSince !== state.dragonChestSince;
  for (const def of cityContractsForDate(dateKey)) {
    const delta = deltaForKind(def.kind);
    if (delta <= 0) continue;
    const next = Math.min(
      def.target,
      (contractProgress[def.id] ?? 0) + delta
    );
    if (next !== (contractProgress[def.id] ?? 0)) {
      contractProgress[def.id] = next;
      changed = true;
    }
  }
  if (!changed) return profile;
  const next: PlayerProfile = {
    ...profile,
    dailyObjective: { ...state, contractProgress },
  };
  // Sem trabalho extra: ponto novo do Objetivo do dia vira XP do Passe
  // de Batalha e acumula para as skins de contrato (100 pts = 1 skin
  // por herói). Quem perde um dia não perde nada disso.
  const pointsAfter = buildDailyObjective(next, nowMs).points;
  const deltaPoints = Math.max(0, pointsAfter - pointsBefore);
  if (deltaPoints <= 0) return next;
  const withSkins = grantContractPoints(next, deltaPoints).profile;
  const bp = grantBattlePassXp(
    withSkins.battlePass,
    deltaPoints * BATTLE_PASS_XP_PER_DAILY_POINT
  );
  return { ...withSkins, battlePass: bp.state };
}

export function markDailyMilestoneClaimed(
  profile: PlayerProfile,
  milestone: DailyObjectiveMilestone,
  nowMs: number = Date.now()
): PlayerProfile {
  const dateKey = getLocalDateKey(new Date(nowMs));
  const state = normalizeDailyObjectiveState(profile.dailyObjective, nowMs, dateKey);
  if (state.claimedMilestones.includes(milestone)) return profile;
  return {
    ...profile,
    dailyObjective: {
      ...state,
      claimedMilestones: [...state.claimedMilestones, milestone],
    },
  };
}

// ---------------------------------------------------------------------------
// Baú do dragão (acumula offline, teto de 12h)
// ---------------------------------------------------------------------------

export interface DragonChestReward {
  coins: number;
  crystals: number;
  essence: number;
  fragments: number;
}

export interface DragonChestStatus {
  /** Horas acumuladas (com teto de 12). */
  hoursAccumulated: number;
  full: boolean;
  reward: DragonChestReward;
}

export function dragonChestReward(
  hoursAccumulated: number,
  accountLevel: number
): DragonChestReward {
  const hours = Math.max(0, Math.min(12, hoursAccumulated));
  const level = Math.max(1, Math.min(60, Math.floor(accountLevel) || 1));
  return {
    coins: Math.round(hours * (18 + level * 2)),
    crystals: hours >= 12 ? 6 : hours >= 6 ? 3 : hours >= 2 ? 1 : 0,
    essence: Math.round(hours * 4),
    fragments: hours >= 12 ? 2 : hours >= 6 ? 1 : 0,
  };
}

export function dragonChestStatus(
  state: DailyObjectiveState,
  accountLevel: number,
  nowMs: number = Date.now()
): DragonChestStatus {
  const elapsedMs = Math.max(0, nowMs - state.dragonChestSince);
  const cappedMs = Math.min(DRAGON_CHEST_CAP_MS, elapsedMs);
  const hoursAccumulated = cappedMs / (60 * 60 * 1000);
  return {
    hoursAccumulated,
    full: elapsedMs >= DRAGON_CHEST_CAP_MS,
    reward: dragonChestReward(hoursAccumulated, accountLevel),
  };
}

export function markDragonChestClaimed(
  profile: PlayerProfile,
  nowMs: number = Date.now()
): PlayerProfile {
  const dateKey = getLocalDateKey(new Date(nowMs));
  const state = normalizeDailyObjectiveState(profile.dailyObjective, nowMs, dateKey);
  return {
    ...profile,
    dailyObjective: { ...state, dragonChestSince: nowMs },
  };
}

// ---------------------------------------------------------------------------
// Portal de travessia que apaga e volta depois (decisão do dono)
// ---------------------------------------------------------------------------

/** Depois de atravessar, o portal apaga para aquele jogador por 3 horas. */
export const PORTAL_COOLDOWN_HOURS = 3;
export const PORTAL_COOLDOWN_MS = PORTAL_COOLDOWN_HOURS * 60 * 60 * 1000;

/** O mesmo portal visto dos dois lados tem a mesma chave. */
export function portalEdgeKey(tileIdA: string, tileIdB: string): string {
  return [tileIdA, tileIdB].sort().join('|');
}

/** Quando o portal reacende (ms), ou null se está aceso. */
export function portalReigniteAt(
  profile: PlayerProfile,
  fromTileId: string,
  toTileId: string,
  nowMs: number = Date.now()
): number | null {
  const until = profile.portalCooldowns?.[portalEdgeKey(fromTileId, toTileId)];
  return typeof until === 'number' && until > nowMs ? until : null;
}

export function formatPortalCountdown(untilMs: number, nowMs: number = Date.now()): string {
  const remainingSec = Math.max(0, Math.ceil((untilMs - nowMs) / 1000));
  const h = Math.floor(remainingSec / 3600);
  const m = Math.floor((remainingSec % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m} min`;
}

export function normalizePortalCooldowns(
  raw: unknown,
  nowMs: number = Date.now()
): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value > nowMs &&
      value <= nowMs + PORTAL_COOLDOWN_MS + 60 * 60 * 1000 &&
      key.length <= 80
    ) {
      out[key] = value;
    }
    if (Object.keys(out).length >= 64) break;
  }
  return out;
}

/**
 * Apaga o portal atravessado por 3h — a menos que isso prendesse o jogador:
 * se o destino ficasse sem nenhum portal aceso e sem Zaap de saída, o portal
 * continua aceso (sempre existe caminho de volta).
 */
export function applyPortalCooldown(
  profile: PlayerProfile,
  fromTile: WorldMapTile,
  toTile: WorldMapTile,
  nowMs: number = Date.now()
): { profile: PlayerProfile; apagado: boolean; reacendeEm: number | null } {
  const key = portalEdgeKey(fromTile.id, toTile.id);
  const cooldowns = normalizePortalCooldowns(profile.portalCooldowns, nowMs);
  const neighborIds = Object.values(toTile.neighbors).filter(
    (id): id is string => Boolean(id)
  );
  const litExitsAfter = neighborIds.filter((neighborId) => {
    const edge = portalEdgeKey(toTile.id, neighborId);
    if (edge === key) return false;
    const until = cooldowns[edge];
    return !(typeof until === 'number' && until > nowMs);
  });
  const zaapEscape =
    toTile.hasZaap ||
    (profile.unlockedZaaps ?? []).includes(toTile.id) ||
    (profile.season2?.unlockedZaaps ?? []).includes(toTile.id);
  if (litExitsAfter.length === 0 && !zaapEscape) {
    return { profile: { ...profile, portalCooldowns: cooldowns }, apagado: false, reacendeEm: null };
  }
  const reacendeEm = nowMs + PORTAL_COOLDOWN_MS;
  return {
    profile: {
      ...profile,
      portalCooldowns: { ...cooldowns, [key]: reacendeEm },
    },
    apagado: true,
    reacendeEm,
  };
}
