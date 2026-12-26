import type { MonsterTypeId, NarrativeCampaignState, Season2PlayerState } from '../types/game.ts';
import { CAMPAIGN_CHAPTERS, CAMPAIGN_STAGE_ORDER } from './campaign.ts';

export const SEASON1_FINAL_STAGE_ID = 'cap7_s4';
export const SEASON1_TOTAL_REQUIRED_STAGES = CAMPAIGN_STAGE_ORDER.length; // 28
export const SEASON1_BASE_UNIQUE_MONSTERS_COUNT = 10;

export const SEASON2_LOCK_MESSAGE =
  'Conclua a Primeira Temporada para desbloquear a Segunda Temporada';
export const SEASON2_UNLOCK_NOTIFICATION_TITLE = 'Segunda Temporada Desbloqueada!';
export const SEASON2_UNLOCK_NOTIFICATION_BODY =
  'Você concluiu oficialmente a Primeira Temporada e derrotou Azrak. O continente "O Despertar dos Céus" (16 territórios, 30 monstros inéditos e 84 fases secundárias) agora está aberto — seus personagens, equipamentos, dragões, inventário e toda a Temporada 1 permanecem preservados.';

export interface Season2UnlockEvaluation {
  unlocked: boolean;
  season1Completed: boolean;
  completedStageCount: number;
  totalRequiredStages: number;
  progressPct: number;
  azrakDefeated: boolean;
  missingStageIds: string[];
  missingChapterLabels: string[];
  missingObjectives: string[];
  permanentlyUnlockedAt: number | null;
  message: string;
  /** Acesso temporário de teste do administrador; não conclui a Temporada 1. */
  adminTestAccess?: boolean;
}

/**
 * Avaliação oficial e única de desbloqueio da Segunda Temporada.
 * NÃO considera nível do personagem, horas jogadas, data ou estado visual da UI.
 * Exige conclusão real e persistida de todas as 28 fases obrigatórias da
 * Primeira Temporada e derrota de Azrak (cap7_s4).
 */
export function evaluateSeason2Unlock(
  narrative?: NarrativeCampaignState | null,
  season2State?: Pick<Season2PlayerState, 'season1CompletedAt' | 'season2Unlocked'> | null
): Season2UnlockEvaluation {
  const completedStages = narrative?.completedStages ?? {};
  const missingStageIds: string[] = [];

  for (const stageId of CAMPAIGN_STAGE_ORDER) {
    if (!completedStages[stageId]) {
      missingStageIds.push(stageId);
    }
  }

  const completedStageCount = CAMPAIGN_STAGE_ORDER.length - missingStageIds.length;
  const totalRequiredStages = CAMPAIGN_STAGE_ORDER.length;
  const azrakDefeated =
    Boolean(narrative?.azrakDefeated) || Boolean(completedStages[SEASON1_FINAL_STAGE_ID]);

  const missingChapterLabels: string[] = [];
  for (const chapter of CAMPAIGN_CHAPTERS) {
    const remaining = chapter.stages.filter((s) => !completedStages[s.id]).length;
    if (remaining > 0) {
      missingChapterLabels.push(`${chapter.title} (${chapter.stages.length - remaining}/${chapter.stages.length})`);
    }
  }

  const missingObjectives: string[] = [];
  if (missingStageIds.length > 0) {
    missingObjectives.push(
      `Concluir ${missingStageIds.length} fase(s) restante(s) da campanha principal (${completedStageCount}/${totalRequiredStages}).`
    );
  }
  for (const label of missingChapterLabels) {
    missingObjectives.push(`Capítulo pendente: ${label}`);
  }
  if (!azrakDefeated) {
    missingObjectives.push('Derrotar Azrak na batalha final da Primeira Temporada (cap7_s4).');
  }

  const allStagesCleared = missingStageIds.length === 0;
  const officialCompletion = allStagesCleared && azrakDefeated;
  const candidateTimestamp =
    typeof narrative?.season1CompletedAt === 'number' && narrative.season1CompletedAt > 0
      ? narrative.season1CompletedAt
      : typeof season2State?.season1CompletedAt === 'number' && season2State.season1CompletedAt > 0
        ? season2State.season1CompletedAt
        : null;

  // Só mantém desbloqueio por timestamp permanente se Azrak e todas as fases foram registrados.
  const unlocked = officialCompletion;
  const progressPct =
    totalRequiredStages > 0
      ? Math.min(100, Math.round((completedStageCount / totalRequiredStages) * 100))
      : 0;

  return {
    unlocked,
    season1Completed: officialCompletion,
    completedStageCount,
    totalRequiredStages,
    progressPct,
    azrakDefeated,
    missingStageIds,
    missingChapterLabels,
    missingObjectives,
    permanentlyUnlockedAt: officialCompletion ? candidateTimestamp : null,
    message: unlocked ? 'Segunda Temporada desbloqueada na sua conta.' : SEASON2_LOCK_MESSAGE,
  };
}

/**
 * Libera a entrada para teste somente quando o chamador já verificou que a
 * conta é administradora (servidor DARKORIA_ADMIN_EMAILS ou admins/{uid}).
 * Não altera o progresso oficial: season1Completed continua falso e nenhum
 * timestamp permanente é criado para quem ainda não concluiu a Temporada 1.
 */
export function withSeason2AdminTestAccess(
  access: Season2UnlockEvaluation,
  isAdminVerified: boolean
): Season2UnlockEvaluation {
  if (access.unlocked || !isAdminVerified) return access;
  return {
    ...access,
    unlocked: true,
    adminTestAccess: true,
    permanentlyUnlockedAt: null,
    message: 'Acesso de teste liberado para administrador.',
  };
}

export function isSeason1OfficiallyCompleted(
  narrative?: NarrativeCampaignState | null,
  season2State?: Pick<Season2PlayerState, 'season1CompletedAt' | 'season2Unlocked'> | null
): boolean {
  return evaluateSeason2Unlock(narrative, season2State).unlocked;
}

// =========================================================================
// ESTRUTURA PARALELA DA SEGUNDA TEMPORADA — O DESPERTAR DOS CÉUS
// História paralela no mesmo universo (sem substituir ou contradizer a T1).
// Contagem exigida:
//   - 3x monstros únicos da T1: 3 x 10 = 30 monstros inéditos
//   - 3x fases secundárias da T1: 3 x 28 = 84 fases secundárias
//   - Sem ovos ou dragões como recompensa de drop/loja
// =========================================================================

export interface Season2MonsterDef {
  id: string;
  name: string;
  territoryNumber: number; // 1..16
  territoryId: string;
  role: 'skirmisher' | 'brute' | 'caster' | 'assassin' | 'flying' | 'guardian';
  threatTier: 'comum' | 'veterano' | 'elite' | 'lendario';
  element: 'fogo' | 'gelo' | 'sombra' | 'natureza' | 'astral' | 'terra' | 'tempestade';
  levelRange: [number, number];
  summary: string;
  lootTags: string[];
  containsEggOrDragon: false;
}

export interface Season2SideStageDef {
  id: string;
  index: number; // 1..84
  territoryNumber: number; // 1..16
  territoryId: string;
  act: 'Ato I · Fronteiras' | 'Ato II · Coração Ancestral' | 'Ato III · Ruptura Celeste';
  title: string;
  objective: string;
  parallelLore: string;
  questGiver: string;
  recommendedLevel: number;
  dungeonName?: string;
  rewardSummary: {
    coins: number;
    xp: number;
    elementalEssence: number;
    materialTag: string;
  };
  containsEggOrDragon: false;
}

export interface Season2CharacterDef {
  id: string;
  name: string;
  title: string;
  faction: 'aliado' | 'neutro' | 'antagonista';
  territoryNumber: number;
  bio: string;
}

export const SEASON2_NEW_CHARACTERS: Season2CharacterDef[] = [
  {
    id: 's2_char_valen',
    name: 'Lorde Valen de Aurel',
    title: 'Regente da Capital Ancestral',
    faction: 'aliado',
    territoryNumber: 6,
    bio: 'Lidera a reconstrução das rotas comerciais do novo continente em paralelo à vigília das Terras Seladas.',
  },
  {
    id: 's2_char_seraphina',
    name: 'Arquimaga Seraphina',
    title: 'Guardiã dos Observatórios Celestes',
    faction: 'aliado',
    territoryNumber: 4,
    bio: 'Estuda os ecos astrais que despertaram nos céus após a queda de Azrak na Primeira Temporada.',
  },
  {
    id: 's2_char_korgath',
    name: 'Marechal Korgath',
    title: 'Comandante das Fortalezas do Reino',
    faction: 'aliado',
    territoryNumber: 7,
    bio: 'Protege os postos avançados contra as hordas das fronteiras sem interferir na guarda da Bastilha.',
  },
  {
    id: 's2_char_lyra',
    name: 'Anciã Lyra',
    title: 'Voz da Floresta Ancestral',
    faction: 'neutro',
    territoryNumber: 10,
    bio: 'Preserva santuários anteriores ao primeiro selo e orienta caçadores sobre a memória dos dragões.',
  },
  {
    id: 's2_char_malakor',
    name: 'Vaelor, Arauto do Eclipse',
    title: 'Comandante da Fenda Celeste',
    faction: 'antagonista',
    territoryNumber: 16,
    bio: 'Ameaça paralela que tenta usurpar o Coração do Poder aproveitando o despertar dos céus.',
  },
  {
    id: 's2_char_nyssa',
    name: 'Capitã Nyssa',
    title: 'Navegadora dos Arquipélagos',
    faction: 'aliado',
    territoryNumber: 12,
    bio: 'Conecta as ilhas exteriores e costas tempestuosas às rotas de suprimento da região central.',
  },
];

// Tema e nível de cada monstro alinhados ao território real do mundo
// (season2World): gelo nas Cristas, fogo no Magma, pântano na Neblina etc.,
// sempre dentro da faixa de nível do território. A Capital (6, zona segura)
// não tem monstros.
const S2_MONSTER_SPECS: Array<
  [string, string, number, Season2MonsterDef['role'], Season2MonsterDef['threatTier'], Season2MonsterDef['element'], [number, number], string, string[]]
> = [
  ['s2_m01', 'Salamandra de Basalto', 2, 'skirmisher', 'comum', 'fogo', [26, 29], 'Réptil blindado que emerge de fissuras vulcânicas.', ['Escama Ígnea', 'Cinza Densa']],
  ['s2_m02', 'Colosso de Escória', 2, 'brute', 'elite', 'fogo', [29, 32], 'Gigante de rocha fundida que protege crateras antigas.', ['Núcleo Magmático', 'Minério Negro']],
  ['s2_m03', 'Aríete Glacial dos Picos', 3, 'brute', 'veterano', 'gelo', [28, 31], 'Fera de carapaça cristalina que investe nas encostas.', ['Chifre de Geada', 'Couro Ártico']],
  ['s2_m04', 'Águia da Tempestade Alta', 3, 'flying', 'veterano', 'tempestade', [30, 34], 'Ave de rapina colossal dos desfiladeiros verticais.', ['Pena Elétrica', 'Garra do Pico']],
  ['s2_m05', 'Escorpião Duna-Óssea', 9, 'assassin', 'comum', 'terra', [28, 31], 'Predador subterrâneo das ruínas soterradas do deserto.', ['Ferrão de Sílex', 'Quitina Seca']],
  ['s2_m06', 'Guardião de Arenito', 9, 'guardian', 'elite', 'terra', [31, 34], 'Estátua viva que vigia obeliscos esquecidos.', ['Fragmento Solar', 'Areia Rúnica']],
  ['s2_m07', 'Espectro do Mangue Negro', 5, 'caster', 'veterano', 'sombra', [24, 28], 'Assombração que drena energia entre raízes podres.', ['Essência Turva', 'Véu do Pântano']],
  ['s2_m08', 'Sanguessuga Abissal', 5, 'skirmisher', 'comum', 'sombra', [22, 25], 'Criatura anfíbia agressiva dos charcos sombrios.', ['Icor Ácido', 'Glândula Negra']],
  ['s2_m09', 'Lobo das Geleiras Eternas', 1, 'assassin', 'veterano', 'gelo', [25, 28], 'Caçador silencioso de matilhas brancas no norte.', ['Presa Invernal', 'Pele Prateada']],
  ['s2_m10', 'Sentinela de Gelo Negro', 1, 'guardian', 'elite', 'gelo', [28, 30], 'Constructo ancestral forjado em permafrost rúnico.', ['Cristal Boreal', 'Runa Fria']],
  ['s2_m11', 'Gárgula dos Arcos Reais', 13, 'flying', 'veterano', 'terra', [30, 33], 'Estátua corrompida que ronda os telhados da periferia.', ['Pedra Talhada', 'Pó de Bronze']],
  ['s2_m12', 'Bandoleiro de Cinza', 14, 'skirmisher', 'comum', 'fogo', [32, 35], 'Mercenário oportunista que ataca caravanas comerciais.', ['Selo Roubado', 'Aço Bruto']],
  ['s2_m13', 'Alabardeiro Renegado', 7, 'brute', 'veterano', 'terra', [20, 23], 'Soldado desertor das guarnições fortificadas.', ['Placa de Ferro', 'Insígnia Quebrada']],
  ['s2_m14', 'Batedor de Cerco', 7, 'assassin', 'elite', 'fogo', [23, 26], 'Especialista em emboscadas ao longo das muralhas.', ['Flecha Incendiária', 'Couro Reforçado']],
  ['s2_m15', 'Xamã da Névoa Fúngica', 10, 'caster', 'veterano', 'natureza', [24, 28], 'Conjurador que manipula esporos luminosos letais.', ['Esporo Vivo', 'Seiva Bruta']],
  ['s2_m16', 'Mantis das Copas Altas', 14, 'assassin', 'elite', 'natureza', [35, 38], 'Inseto predador camuflado nas selvas desconhecidas.', ['Lâmina Quitina', 'Âmbar Verde']],
  ['s2_m17', 'Afogado da Maré Cinza', 8, 'skirmisher', 'comum', 'gelo', [30, 33], 'Marujo perdido que retorna com a névoa costeira.', ['Âncora Oxidada', 'Sal Arcano']],
  ['s2_m18', 'Leviatã Costeiro Menor', 8, 'brute', 'elite', 'tempestade', [33, 36], 'Serpente marinha blindada que emerge nas falésias.', ['Placa Marítima', 'Pérola Tempestade']],
  ['s2_m19', 'Ente de Casca Dourada', 10, 'guardian', 'elite', 'natureza', [28, 32], 'Guardião monumental dos santuários da Floresta Ancestral.', ['Madeira Sagrada', 'Runa Verde']],
  ['s2_m20', 'Espectro Dracônico da Mata', 4, 'flying', 'lendario', 'astral', [36, 40], 'Eco espiritual de antigos guardiões sem vínculo com ovos.', ['Eco Astral', 'Pó de Escama Antiga']],
  ['s2_m21', 'Cavaleiro do Selo Partido', 11, 'guardian', 'elite', 'sombra', [36, 40], 'Guarda de elite que patrulha os pátios do Coração do Poder.', ['Aço Consagrado', 'Fragmento de Selo']],
  ['s2_m22', 'Inquisidor do Eclipse', 11, 'caster', 'lendario', 'sombra', [38, 42], 'Mago de combate devotado à ruptura dos templos.', ['Tomo Sombrio', 'Cristal Eclipse']],
  ['s2_m23', 'Autômato de Obsidiana', 4, 'brute', 'elite', 'astral', [34, 38], 'Máquina bélica de uma civilização perdida.', ['Engrenagem Rúnica', 'Núcleo Frio']],
  ['s2_m24', 'Oráculo Corrompido', 13, 'caster', 'veterano', 'sombra', [33, 36], 'Sacerdote espectral que ecoa profecias distorcidas.', ['Máscara Antiga', 'Fio de Éter']],
  ['s2_m25', 'Corsário dos Recifes', 12, 'skirmisher', 'comum', 'tempestade', [32, 35], 'Invasor das ilhas e arquipélagos do sul.', ['Dobroes Gastos', 'Seda Marinha']],
  ['s2_m26', 'Grifo dos Penhascos', 12, 'flying', 'elite', 'tempestade', [35, 38], 'Predador alado que domina as correntes oceânicas.', ['Garra Celeste', 'Pluma Real']],
  ['s2_m27', 'Horror de Cristal Roxo', 15, 'caster', 'elite', 'sombra', [35, 38], 'Aberração nascida da magia descontrolada.', ['Lasca Corrompida', 'Icor Etéreo']],
  ['s2_m28', 'Quimera de Éter Distorcido', 15, 'brute', 'lendario', 'astral', [38, 42], 'Fera lendária composta por energia elemental instável.', ['Tendão Arcano', 'Coração Instável']],
  ['s2_m29', 'Serafim de Pedra Caído', 16, 'flying', 'lendario', 'astral', [40, 44], 'Guardião alado que desce dos anéis celestes.', ['Asa Petrificada', 'Luz Estelar']],
  ['s2_m30', 'Arauto da Aurora Quebrada', 16, 'caster', 'lendario', 'tempestade', [41, 45], 'Campeão do eclipse que prepara a ascensão de Vaelor.', ['Coroa Astral', 'Centelha Celeste']],
];

export const SEASON2_UNIQUE_MONSTERS: Season2MonsterDef[] = S2_MONSTER_SPECS.map(
  ([id, name, territoryNumber, role, threatTier, element, levelRange, summary, lootTags]) => ({
    id,
    name,
    territoryNumber,
    territoryId: `s2_${String(territoryNumber).padStart(2, '0')}`,
    role,
    threatTier,
    element,
    levelRange,
    summary,
    lootTags,
    containsEggOrDragon: false,
  })
);

const SIDE_STAGE_TEMPLATES = [
  'Batedores da Fronteira',
  'Selo em Fissura',
  'Rota de Suprimentos',
  'Eco da Antiga Ordem',
  'Purificação do Altar',
  'Emboscada na Penumbra',
];

// Nomes e faixas de nível iguais aos territórios reais do mundo
// (season2World), para a fase secundária apontar para o lugar certo.
export const SEASON2_TERRITORY_INFO: Record<
  number,
  { name: string; levelRange: [number, number] }
> = {
  1: { name: 'Cristas de Kryonis', levelRange: [25, 30] },
  2: { name: 'Abismo do Magma Vivo', levelRange: [26, 32] },
  3: { name: 'Cordilheira Titânica', levelRange: [28, 34] },
  4: { name: 'Observatório Celeste', levelRange: [34, 40] },
  5: { name: 'Pântano da Neblina Eterna', levelRange: [22, 28] },
  6: { name: 'Capital Ancestral — Aurelia', levelRange: [1, 1] },
  7: { name: 'Fortalezas do Reino', levelRange: [20, 26] },
  8: { name: 'Penhasco dos Mares Antigos', levelRange: [30, 36] },
  9: { name: 'Dunas de Solaris-Khan', levelRange: [28, 34] },
  10: { name: 'Floresta Ancestral de Sylvanor', levelRange: [24, 32] },
  11: { name: 'Coração do Poder', levelRange: [32, 42] },
  12: { name: 'Arquipélago Brumoso', levelRange: [32, 38] },
  13: { name: 'Ruínas de Valenkor', levelRange: [30, 36] },
  14: { name: 'Mata Inexplorada de Veridia', levelRange: [32, 38] },
  15: { name: 'Fenda do Eclipse Arcano', levelRange: [35, 42] },
  16: { name: 'Santuário dos Anciões Alados', levelRange: [38, 45] },
};

const QUEST_GIVERS = [
  'Lorde Valen de Aurel',
  'Arquimaga Seraphina',
  'Marechal Korgath',
  'Anciã Lyra',
  'Capitã Nyssa',
];

// Fases secundárias só nos 15 territórios de combate (a Capital é segura).
const S2_STAGE_TERRITORIES = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

export const SEASON2_SIDE_STAGES: Season2SideStageDef[] = Array.from({ length: 84 }, (_, idx) => {
  const num = idx + 1;
  const territoryNumber = S2_STAGE_TERRITORIES[idx % S2_STAGE_TERRITORIES.length];
  const territoryId = `s2_${String(territoryNumber).padStart(2, '0')}`;
  const territoryInfo = SEASON2_TERRITORY_INFO[territoryNumber];
  const territoryName = territoryInfo?.name ?? `Território ${territoryNumber}`;
  const template = SIDE_STAGE_TEMPLATES[Math.floor(idx / 15) % SIDE_STAGE_TEMPLATES.length];
  const act: Season2SideStageDef['act'] =
    num <= 28
      ? 'Ato I · Fronteiras'
      : num <= 56
        ? 'Ato II · Coração Ancestral'
        : 'Ato III · Ruptura Celeste';
  const tier = Math.floor(idx / 15) + 1;
  const hasDungeon = num % 7 === 0;

  return {
    id: `s2_side_${String(num).padStart(2, '0')}`,
    index: num,
    territoryNumber,
    territoryId,
    act,
    title: `${template} — ${territoryName} (${tier})`,
    objective: `Derrotar ameaças locais e proteger o posto avançado em ${territoryName}.`,
    parallelLore: `Relato paralelo #${num}: forças do Eclipse pressionam ${territoryName} enquanto as Terras Seladas se recuperam da queda de Azrak.`,
    questGiver: QUEST_GIVERS[idx % QUEST_GIVERS.length],
    recommendedLevel: territoryInfo
      ? Math.round((territoryInfo.levelRange[0] + territoryInfo.levelRange[1]) / 2)
      : 25,
    dungeonName: hasDungeon ? `Cripta de ${territoryName}` : undefined,
    rewardSummary: {
      coins: 280 + num * 12,
      xp: 420 + num * 18,
      elementalEssence: 18 + Math.floor(num * 0.8),
      materialTag: SEASON2_UNIQUE_MONSTERS[idx % SEASON2_UNIQUE_MONSTERS.length].lootTags[0],
    },
    containsEggOrDragon: false,
  };
});

export const SEASON2_CONTENT_SUMMARY = {
  uniqueMonstersCount: SEASON2_UNIQUE_MONSTERS.length, // 30 (3x T1 base 10)
  season1BaseMonstersCount: SEASON1_BASE_UNIQUE_MONSTERS_COUNT, // 10
  sideStagesCount: SEASON2_SIDE_STAGES.length, // 84 (3x T1 stages 28)
  season1StagesCount: SEASON1_TOTAL_REQUIRED_STAGES, // 28
  territoriesCount: 16,
  territorialBossesCount: 15,
  newCharactersCount: SEASON2_NEW_CHARACTERS.length,
  dungeonsCount: SEASON2_SIDE_STAGES.filter((s) => Boolean(s.dungeonName)).length,
} as const;

// =========================================================================
// MONSTROS DA T2 LIGADOS À JOGABILIDADE (2026-12-26)
// Cada monstro inédito aparece de verdade nos grupos do seu território no
// mundo aberto: nome, cor do elemento e força próprios. O corpo 3D usa o
// arquétipo base do papel (bruto, conjurador, assassino...) até existirem
// modelos próprios — sem pesar no celular fraco.
// =========================================================================


const SEASON2_ROLE_ARCHETYPE: Record<Season2MonsterDef['role'], MonsterTypeId> = {
  skirmisher: 'skeleton',
  brute: 'orc',
  caster: 'elemental',
  assassin: 'shadow_wolf',
  flying: 'gargoyle',
  guardian: 'zombie',
};

const SEASON2_ELEMENT_COLORS: Record<
  Season2MonsterDef['element'],
  { primaryColor: string; accentColor: string }
> = {
  fogo: { primaryColor: '#7C2D12', accentColor: '#F97316' },
  gelo: { primaryColor: '#164E63', accentColor: '#7DD3FC' },
  sombra: { primaryColor: '#2E1065', accentColor: '#C084FC' },
  natureza: { primaryColor: '#14532D', accentColor: '#4ADE80' },
  astral: { primaryColor: '#713F12', accentColor: '#FDE68A' },
  terra: { primaryColor: '#44403C', accentColor: '#D6A35C' },
  tempestade: { primaryColor: '#1E3A8A', accentColor: '#93C5FD' },
};

const SEASON2_THREAT_STATS: Record<
  Season2MonsterDef['threatTier'],
  { hpMult: number; damageMult: number; xpMult: number; radiusMult: number; groupCount: number }
> = {
  comum: { hpMult: 2.2, damageMult: 1.35, xpMult: 2.4, radiusMult: 1.05, groupCount: 6 },
  veterano: { hpMult: 3.4, damageMult: 1.6, xpMult: 3.8, radiusMult: 1.15, groupCount: 5 },
  elite: { hpMult: 5.5, damageMult: 1.9, xpMult: 6.5, radiusMult: 1.3, groupCount: 3 },
  lendario: { hpMult: 9, damageMult: 2.2, xpMult: 12, radiusMult: 1.5, groupCount: 2 },
};

export interface Season2MonsterVariant {
  def: Season2MonsterDef;
  baseType: MonsterTypeId;
  primaryColor: string;
  accentColor: string;
  hpMult: number;
  damageMult: number;
  xpMult: number;
  radiusMult: number;
  groupCount: number;
  isElite: boolean;
}

export function resolveSeason2MonsterVariant(
  season2MonsterId?: string | null
): Season2MonsterVariant | null {
  if (!season2MonsterId) return null;
  const def = SEASON2_UNIQUE_MONSTERS.find((m) => m.id === season2MonsterId);
  if (!def) return null;
  const threat = SEASON2_THREAT_STATS[def.threatTier];
  const colors = SEASON2_ELEMENT_COLORS[def.element];
  return {
    def,
    baseType: SEASON2_ROLE_ARCHETYPE[def.role],
    primaryColor: colors.primaryColor,
    accentColor: colors.accentColor,
    hpMult: threat.hpMult,
    damageMult: threat.damageMult,
    xpMult: threat.xpMult,
    radiusMult: threat.radiusMult,
    groupCount: threat.groupCount,
    isElite: def.threatTier === 'elite' || def.threatTier === 'lendario',
  };
}

export function getSeason2MonstersForTerritory(territoryNumber: number): Season2MonsterDef[] {
  return SEASON2_UNIQUE_MONSTERS.filter((m) => m.territoryNumber === territoryNumber);
}

export function getSeason2CharactersForTerritory(territoryNumber: number): Season2CharacterDef[] {
  return SEASON2_NEW_CHARACTERS.filter((c) => c.territoryNumber === territoryNumber);
}
