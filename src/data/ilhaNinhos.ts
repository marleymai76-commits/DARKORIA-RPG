import type { PlayerProfile } from '../types/game.ts';
import {
  createDefaultProfessionState,
  ensureProfessionDaily,
  normalizeProfessionState,
  professionDateKey,
  PROFESSION_DAILY_LIMITS,
} from './professions.ts';
import { normalizeSkinCollection } from './skins.ts';

/**
 * Ilha dos Cinco Ninhos Vazios — piloto local (região do Ignar).
 *
 * Cânone: os 5 ovos foram escondidos nas 5 regiões ligadas à capital,
 * NÃO na ilha. A ilha é onde os ancestrais forjaram o primeiro selo
 * contra Azrak; os ninhos estão vazios porque os ovos foram levados.
 * Azrak recuou no fim da T2 (não foi destruído) e o selo rachou.
 *
 * Save sem chave nova no Firestore: todo o progresso da ilha vive em
 * `claimedAchievements` (união no merge — conquista nunca volta para
 * trás), a skin em `skins.ownedDragonSkinIds` (união) e o material em
 * `professions.materials` (máximo no merge). Nenhum campo novo no perfil.
 *
 * Flag: desligar esconde a entrada e bloqueia a tela, sem apagar
 * progresso nenhum. Piloto é só para admin testar.
 */
export const ILHA_NINHOS_ENABLED = true;
/** Piloto local: só admin entra. Liberar para todos é decisão futura. */
export const ILHA_NINHOS_ADMIN_ONLY = true;

export const ILHA_IGNAR_SKIN_ID = 'dskin_ignar_cinza_viva';
export const ILHA_IGNAR_TITLE_ID = 'guardiao_da_cinza';
export const ILHA_IGNAR_MATERIAL_ID = 'cinza_vulcanica';
export const ILHA_IGNAR_MATERIAL_NAME = 'Cinza Vulcânica';

const F = {
  abertura: 'ilha_ignar_abertura',
  explorou: 'ilha_ignar_explorou',
  memoria: 'ilha_ignar_memoria',
  essencia: 'ilha_ignar_essencia',
  depositou: 'ilha_ignar_depositou',
  recompensa: 'ilha_ignar_recompensa',
} as const;

export const ILHA_IGNAR_KILLS_TARGET = 6;
export const ILHA_IGNAR_COLLECT_TARGET = 5;
export const ILHA_IGNAR_REWARD_MATERIAL_QTY = 3;

const killFlag = (n: number) => `ilha_ignar_abate_${n}`;
const collectFlag = (n: number) => `ilha_ignar_coleta_${n}`;

export type IlhaIgnarObjectiveId =
  | 'explorar'
  | 'lutar'
  | 'coletar'
  | 'memoria'
  | 'depositar'
  | 'concluido';

export interface IlhaIgnarProgress {
  objective: IlhaIgnarObjectiveId;
  objectiveText: string;
  kills: number;
  collected: number;
  hasEssence: boolean;
  completed: boolean;
  rewardClaimed: boolean;
}

function flagSet(profile: Pick<PlayerProfile, 'claimedAchievements'>): Set<string> {
  return new Set(profile.claimedAchievements ?? []);
}

function countFlags(flags: Set<string>, make: (n: number) => string, target: number): number {
  let n = 0;
  for (let i = 1; i <= target; i += 1) if (flags.has(make(i))) n += 1;
  return n;
}

export function getIlhaIgnarProgress(
  profile: Pick<PlayerProfile, 'claimedAchievements'>
): IlhaIgnarProgress {
  const flags = flagSet(profile);
  const kills = countFlags(flags, killFlag, ILHA_IGNAR_KILLS_TARGET);
  const collected = countFlags(flags, collectFlag, ILHA_IGNAR_COLLECT_TARGET);
  const completed = flags.has(F.depositou);
  let objective: IlhaIgnarObjectiveId;
  let objectiveText: string;
  if (completed) {
    objective = 'concluido';
    objectiveText = 'Rachadura do fogo fechada. A ilha respira.';
  } else if (!flags.has(F.explorou)) {
    objective = 'explorar';
    objectiveText = 'Explore o ponto marcado no mapa (?)';
  } else if (kills < ILHA_IGNAR_KILLS_TARGET) {
    objective = 'lutar';
    objectiveText = `Derrote os inimigos da encosta (${kills}/${ILHA_IGNAR_KILLS_TARGET})`;
  } else if (collected < ILHA_IGNAR_COLLECT_TARGET) {
    objective = 'coletar';
    objectiveText = `Colete cinza vulcânica (${collected}/${ILHA_IGNAR_COLLECT_TARGET})`;
  } else if (!flags.has(F.memoria)) {
    objective = 'memoria';
    objectiveText = 'Vá ao Ninho Vazio do Ignar';
  } else {
    objective = 'depositar';
    objectiveText = 'Deposite a Essência do Ignar no Santuário';
  }
  return {
    objective,
    objectiveText,
    kills,
    collected,
    hasEssence: flags.has(F.essencia) && !completed,
    completed,
    rewardClaimed: flags.has(F.recompensa),
  };
}

function withFlags(profile: PlayerProfile, add: string[]): PlayerProfile {
  const flags = flagSet(profile);
  let changed = false;
  for (const f of add) {
    if (!flags.has(f)) {
      flags.add(f);
      changed = true;
    }
  }
  if (!changed) return profile;
  return { ...profile, claimedAchievements: [...flags] };
}

export function markIlhaIgnarOpeningSeen(profile: PlayerProfile): PlayerProfile {
  return withFlags(profile, [F.abertura]);
}

export function hasSeenIlhaIgnarOpening(
  profile: Pick<PlayerProfile, 'claimedAchievements'>
): boolean {
  return flagSet(profile).has(F.abertura);
}

export function completeIlhaIgnarExplore(profile: PlayerProfile): PlayerProfile {
  return withFlags(profile, [F.explorou]);
}

/** Registra 1 abate (até o alvo). Repetir além do alvo não muda nada. */
export function registerIlhaIgnarKill(profile: PlayerProfile): PlayerProfile {
  const { kills } = getIlhaIgnarProgress(profile);
  if (kills >= ILHA_IGNAR_KILLS_TARGET) return profile;
  return withFlags(profile, [killFlag(kills + 1)]);
}

/**
 * Coleta 1 cinza vulcânica: conta nos 30 gathers/dia das profissões
 * (sem limite paralelo, sem ouro novo) e soma o material negociável.
 * Se o teto do dia estourou, não coleta e devolve o motivo.
 */
export function collectIlhaIgnarAsh(
  profile: PlayerProfile,
  dateKey: string = professionDateKey()
): { profile: PlayerProfile; ok: boolean; reason?: string } {
  const progress = getIlhaIgnarProgress(profile);
  if (progress.collected >= ILHA_IGNAR_COLLECT_TARGET) {
    return { profile, ok: false, reason: 'Cinza suficiente por agora.' };
  }
  const professions = ensureProfessionDaily(
    profile.professions
      ? normalizeProfessionState(profile.professions)
      : createDefaultProfessionState(),
    dateKey
  );
  if (professions.daily.gathers >= PROFESSION_DAILY_LIMITS.gathers) {
    return {
      profile,
      ok: false,
      reason: `Limite de hoje atingido: ${PROFESSION_DAILY_LIMITS.gathers} coletas por dia. Volta amanhã — seu progresso na ilha fica salvo.`,
    };
  }
  const nextProfessions = {
    ...professions,
    materials: {
      ...professions.materials,
      [ILHA_IGNAR_MATERIAL_ID]:
        (professions.materials[ILHA_IGNAR_MATERIAL_ID] ?? 0) + 1,
    },
    lastGatherAt: Date.now(),
    daily: { ...professions.daily, gathers: professions.daily.gathers + 1 },
  };
  const withMaterial = { ...profile, professions: nextProfessions };
  return {
    profile: withFlags(withMaterial, [collectFlag(progress.collected + 1)]),
    ok: true,
  };
}

/** Memória do ninho: entrega a Essência (item de missão, só flag). */
export function completeIlhaIgnarMemory(profile: PlayerProfile): PlayerProfile {
  return withFlags(profile, [F.memoria, F.essencia]);
}

/**
 * Deposita a Essência e entrega a recompensa UMA única vez
 * (idempotente: repetir clique/reconectar = já recebido, sem duplicar
 * skin/material). Título sai da flag via PLAYER_TITLES
 * (sourceAchievementId), skin é só visual, material não é moeda nova.
 */
export function depositIlhaIgnarEssence(
  profile: PlayerProfile
): { profile: PlayerProfile; granted: boolean } {
  const flags = flagSet(profile);
  if (flags.has(F.recompensa)) {
    return { profile: withFlags(profile, [F.depositou]), granted: false };
  }
  const skins = normalizeSkinCollection(profile.skins);
  const ownedDragonSkinIds = skins.ownedDragonSkinIds.includes(ILHA_IGNAR_SKIN_ID)
    ? skins.ownedDragonSkinIds
    : [...skins.ownedDragonSkinIds, ILHA_IGNAR_SKIN_ID];
  const professions = profile.professions
    ? normalizeProfessionState(profile.professions)
    : createDefaultProfessionState();
  const next: PlayerProfile = {
    ...profile,
    skins: { ...skins, ownedDragonSkinIds },
    professions: {
      ...professions,
      materials: {
        ...professions.materials,
        [ILHA_IGNAR_MATERIAL_ID]:
          (professions.materials[ILHA_IGNAR_MATERIAL_ID] ?? 0) +
          ILHA_IGNAR_REWARD_MATERIAL_QTY,
      },
    },
  };
  return {
    profile: withFlags(next, [F.depositou, F.recompensa]),
    granted: true,
  };
}

export interface IlhaEnemyDef {
  id: string;
  name: string;
  /** Multiplicadores sobre a base do nível do jogador. */
  hpMult: number;
  damageMult: number;
  description: string;
}

/** Inimigos do piloto: nome/cor sobre comportamentos que já existem. */
export const ILHA_IGNAR_ENEMIES: IlhaEnemyDef[] = [
  {
    id: 'salamandra_cinza',
    name: 'Salamandra de Cinza',
    hpMult: 0.7,
    damageMult: 0.8,
    description: 'Rápida, cospe brasa da encosta.',
  },
  {
    id: 'morcego_brasa',
    name: 'Morcego de Brasa',
    hpMult: 0.6,
    damageMult: 1,
    description: 'Voa em volta do ninho e mergulha.',
  },
  {
    id: 'golem_lava',
    name: 'Golem de Lava',
    hpMult: 1.8,
    damageMult: 1.2,
    description: 'Lento e pesado. Aguenta muita pancada.',
  },
];

/** Sequência dos 6 abates do Objetivo 2. */
export const ILHA_IGNAR_ENEMY_SEQUENCE: string[] = [
  'salamandra_cinza',
  'salamandra_cinza',
  'morcego_brasa',
  'salamandra_cinza',
  'morcego_brasa',
  'golem_lava',
];

/**
 * Inimigo no nível do jogador: iniciante e veterano lutam de verdade,
 * sem parede de nível. Base cresce com o nível da conta.
 */
export function ilhaEnemyStats(
  enemy: IlhaEnemyDef,
  accountLevel: number
): { level: number; maxHp: number; damage: number } {
  const level = Math.max(1, Math.floor(accountLevel) || 1);
  const baseHp = 60 + level * 22;
  const baseDamage = 6 + level * 1.6;
  return {
    level,
    maxHp: Math.round(baseHp * enemy.hpMult),
    damage: Math.round(baseDamage * enemy.damageMult),
  };
}

/** Dano do herói na luta do piloto, também pelo nível (sem poder novo). */
export function ilhaHeroStats(accountLevel: number): {
  maxHp: number;
  damage: number;
  skillDamage: number;
} {
  const level = Math.max(1, Math.floor(accountLevel) || 1);
  const damage = Math.round(14 + level * 3.2);
  return {
    maxHp: Math.round(160 + level * 26),
    damage,
    skillDamage: Math.round(damage * 2.1),
  };
}

export const ILHA_IGNAR_OPENING_LINES: Array<{ speaker: string; text: string }> = [
  { speaker: 'Narrador', text: 'Azrak recuou. Mas o selo rachou.' },
  { speaker: 'Herói', text: 'Cinco ninhos. Todos vazios.' },
  {
    speaker: 'Ignar',
    text: 'Ele reconhece este lugar. Aqui, o primeiro selo foi forjado.',
  },
  {
    speaker: 'Narrador',
    text: 'A essência do fogo vaza. Contenha antes que ela tome a ilha.',
  },
];

export const ILHA_IGNAR_MEMORY_LINES: string[] = [
  'O ninho está vazio há 10 mil anos.',
  'O ovo não nasceu aqui. Foi levado para ser escondido e protegido.',
  'Ignar encosta a cabeça na pedra quente. Fica quieto.',
  'Ele não lembra. Ele sente. Alguém deu a vida para que ele pudesse nascer.',
  'A essência que vaza não é poder para pegar. É uma dívida para guardar.',
];
