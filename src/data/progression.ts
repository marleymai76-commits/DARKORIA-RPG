import type {
  AchievementDefinition,
  DailyMission,
  EquipmentStatsBonus,
  HeroId,
  PlayerProfile,
  SkillNodeDefinition,
  SkillTreeBranch,
  TitleDefinition,
} from '../types/game.ts';
import { DRAGON_EGGS } from './dragons.ts';
import { CAMPAIGN_CHAPTERS, CAMPAIGN_STAGE_ORDER } from './campaign.ts';

export const SKILL_BRANCH_LABELS: Record<
  SkillTreeBranch,
  { label: string; color: string; border: string }
> = {
  ofensiva: {
    label: 'Ofensiva',
    color: 'text-red-300',
    border: 'border-red-500/35',
  },
  sobrevivencia: {
    label: 'Sobrevivência',
    color: 'text-emerald-300',
    border: 'border-emerald-500/35',
  },
  maestria: {
    label: 'Maestria',
    color: 'text-amber-300',
    border: 'border-amber-500/35',
  },
};

export const HERO_SKILL_TREES: Record<HeroId, SkillNodeDefinition[]> = {
  kael: [
    {
      id: 'kael_blade_edge',
      heroId: 'kael',
      branch: 'ofensiva',
      name: 'Fio da Vigília',
      description: 'Afia as runas da espada, ampliando o dano físico base em cada golpe.',
      maxRank: 3,
      bonusesPerRank: { damagePct: 0.06 },
      accentColor: '#EF4444',
    },
    {
      id: 'kael_crimson_cleave',
      heroId: 'kael',
      branch: 'ofensiva',
      name: 'Corte Implacável',
      description: 'Acelera o ritmo dos combos com a lâmina rúnica pesada.',
      maxRank: 3,
      bonusesPerRank: { attackSpeedPct: 0.05, critChancePct: 0.02 },
      accentColor: '#F59E0B',
    },
    {
      id: 'kael_blacksteel_plate',
      heroId: 'kael',
      branch: 'sobrevivencia',
      name: 'Aço Negro Reforçado',
      description: 'Fortalece a armadura medieval, elevando a resistência contra hordas.',
      maxRank: 3,
      bonusesPerRank: { armorPct: 0.03, maxHpPct: 0.05 },
      accentColor: '#10B981',
    },
    {
      id: 'kael_warden_vitality',
      heroId: 'kael',
      branch: 'sobrevivencia',
      name: 'Vigor do Guardião',
      description: 'Amplia a reserva de vida máxima para suportar chefes de alto nível.',
      maxRank: 3,
      bonusesPerRank: { maxHpPct: 0.08 },
      accentColor: '#34D399',
    },
    {
      id: 'kael_battle_march',
      heroId: 'kael',
      branch: 'maestria',
      name: 'Marcha de Guerra',
      description: 'Aumenta a mobilidade em combate para perseguir inimigos e esquivar.',
      maxRank: 3,
      bonusesPerRank: { moveSpeedPct: 0.04, damagePct: 0.03 },
      accentColor: '#FBBF24',
    },
    {
      id: 'kael_runic_precision',
      heroId: 'kael',
      branch: 'maestria',
      name: 'Estrela Rúnica',
      description: 'Canaliza a estrela peitoral para elevar a taxa de acertos críticos.',
      maxRank: 3,
      bonusesPerRank: { critChancePct: 0.04, damagePct: 0.03 },
      accentColor: '#FDE047',
    },
  ],

  lunara: [
    {
      id: 'lunara_star_arrows',
      heroId: 'lunara',
      branch: 'ofensiva',
      name: 'Flechas Astrais',
      description: 'Infunde cada disparo com energia estelar para amplificar o dano.',
      maxRank: 3,
      bonusesPerRank: { damagePct: 0.06 },
      accentColor: '#38BDF8',
    },
    {
      id: 'lunara_rapid_draw',
      heroId: 'lunara',
      branch: 'ofensiva',
      name: 'Corda Veloz',
      description: 'Reduz o tempo de tensão do arco, aumentando a cadência de flechas.',
      maxRank: 3,
      bonusesPerRank: { attackSpeedPct: 0.07 },
      accentColor: '#60A5FA',
    },
    {
      id: 'lunara_twilight_cloak',
      heroId: 'lunara',
      branch: 'sobrevivencia',
      name: 'Manto do Crepúsculo',
      description: 'Aumenta a proteção arcana e a vitalidade da caçadora.',
      maxRank: 3,
      bonusesPerRank: { maxHpPct: 0.07, armorPct: 0.02 },
      accentColor: '#10B981',
    },
    {
      id: 'lunara_windstep',
      heroId: 'lunara',
      branch: 'sobrevivencia',
      name: 'Passos do Vento',
      description: 'Velocidade aprimorada para manter distância segura de monstros.',
      maxRank: 3,
      bonusesPerRank: { moveSpeedPct: 0.06 },
      accentColor: '#34D399',
    },
    {
      id: 'lunara_hawkeye',
      heroId: 'lunara',
      branch: 'maestria',
      name: 'Olhar do Falcão',
      description: 'Eleva drasticamente a precisão crítica contra alvos distantes.',
      maxRank: 3,
      bonusesPerRank: { critChancePct: 0.05 },
      accentColor: '#A855F7',
    },
    {
      id: 'lunara_eclipse_volley',
      heroId: 'lunara',
      branch: 'maestria',
      name: 'Saraivada do Eclipse',
      description: 'Combina cadência e poder arcano em rajadas devastadoras.',
      maxRank: 3,
      bonusesPerRank: { damagePct: 0.04, attackSpeedPct: 0.04 },
      accentColor: '#C084FC',
    },
  ],

  morvan: [
    {
      id: 'morvan_abyssal_power',
      heroId: 'morvan',
      branch: 'ofensiva',
      name: 'Poder do Abismo',
      description: 'Amplifica a energia sombria canalizada pelo cajado e pelos orbes.',
      maxRank: 3,
      bonusesPerRank: { damagePct: 0.07 },
      accentColor: '#A855F7',
    },
    {
      id: 'morvan_void_resonance',
      heroId: 'morvan',
      branch: 'ofensiva',
      name: 'Ressonância Violeta',
      description: 'Acelera a conjuração de orbes perseguidores em área.',
      maxRank: 3,
      bonusesPerRank: { attackSpeedPct: 0.06, critChancePct: 0.02 },
      accentColor: '#C084FC',
    },
    {
      id: 'morvan_shadow_ward',
      heroId: 'morvan',
      branch: 'sobrevivencia',
      name: 'Égide das Sombras',
      description: 'Reveste o manto arcano com barreiras que aumentam vida e armadura.',
      maxRank: 3,
      bonusesPerRank: { maxHpPct: 0.07, armorPct: 0.025 },
      accentColor: '#10B981',
    },
    {
      id: 'morvan_spectral_glide',
      heroId: 'morvan',
      branch: 'sobrevivencia',
      name: 'Deslize Espectral',
      description: 'Permite reposicionamento veloz enquanto conjura feitiços.',
      maxRank: 3,
      bonusesPerRank: { moveSpeedPct: 0.055 },
      accentColor: '#34D399',
    },
    {
      id: 'morvan_oracle_sight',
      heroId: 'morvan',
      branch: 'maestria',
      name: 'Visão do Oráculo',
      description: 'Expõe fraquezas arcanas para explosões críticas letais.',
      maxRank: 3,
      bonusesPerRank: { critChancePct: 0.045, damagePct: 0.03 },
      accentColor: '#E879F9',
    },
    {
      id: 'morvan_crystal_heart',
      heroId: 'morvan',
      branch: 'maestria',
      name: 'Coração de Cristal',
      description: 'Equilíbrio supremo entre poder mágico e resistência arcana.',
      maxRank: 3,
      bonusesPerRank: { damagePct: 0.04, maxHpPct: 0.05 },
      accentColor: '#F59E0B',
    },
  ],

  ryker: [
    {
      id: 'ryker_crimson_edge',
      heroId: 'ryker',
      branch: 'ofensiva',
      name: 'Lâminas Carmesins',
      description: 'Potencializa o dano perfurante das adagas gêmeas.',
      maxRank: 3,
      bonusesPerRank: { damagePct: 0.06 },
      accentColor: '#EF4444',
    },
    {
      id: 'ryker_phantom_flurry',
      heroId: 'ryker',
      branch: 'ofensiva',
      name: 'Frenesi Fantasma',
      description: 'Velocidade extrema de corte para acumular combos relâmpago.',
      maxRank: 3,
      bonusesPerRank: { attackSpeedPct: 0.075 },
      accentColor: '#F43F5E',
    },
    {
      id: 'ryker_shadow_agility',
      heroId: 'ryker',
      branch: 'sobrevivencia',
      name: 'Agilidade Sombria',
      description: 'Passos furtivos ultrarrápidos para atravessar arenas lotadas.',
      maxRank: 3,
      bonusesPerRank: { moveSpeedPct: 0.06 },
      accentColor: '#10B981',
    },
    {
      id: 'ryker_hardened_vest',
      heroId: 'ryker',
      branch: 'sobrevivencia',
      name: 'Placas Furtivas',
      description: 'Aumenta a sobrevivência em confrontos diretos contra chefes.',
      maxRank: 3,
      bonusesPerRank: { maxHpPct: 0.07, armorPct: 0.025 },
      accentColor: '#34D399',
    },
    {
      id: 'ryker_silent_crit',
      heroId: 'ryker',
      branch: 'maestria',
      name: 'Golpe Letal',
      description: 'Aumenta significativamente a chance de acertos críticos fatais.',
      maxRank: 3,
      bonusesPerRank: { critChancePct: 0.055 },
      accentColor: '#FB7185',
    },
    {
      id: 'ryker_executioner_rhythm',
      heroId: 'ryker',
      branch: 'maestria',
      name: 'Ritmo do Executor',
      description: 'Sinergia assassina de dano crítico e velocidade de ataque.',
      maxRank: 3,
      bonusesPerRank: { damagePct: 0.04, attackSpeedPct: 0.04, critChancePct: 0.02 },
      accentColor: '#F59E0B',
    },
  ],

  theron: [
    {
      id: 'theron_sanctified_hammer',
      heroId: 'theron',
      branch: 'ofensiva',
      name: 'Martelo Santificado',
      description: 'Amplia o impacto sagrado de cada martelada sísmica.',
      maxRank: 3,
      bonusesPerRank: { damagePct: 0.065 },
      accentColor: '#F59E0B',
    },
    {
      id: 'theron_zealous_swing',
      heroId: 'theron',
      branch: 'ofensiva',
      name: 'Zelo da Aurora',
      description: 'Acelera os golpes pesados do Martelo do Juízo.',
      maxRank: 3,
      bonusesPerRank: { attackSpeedPct: 0.06, critChancePct: 0.025 },
      accentColor: '#FBBF24',
    },
    {
      id: 'theron_cathedral_bastion',
      heroId: 'theron',
      branch: 'sobrevivencia',
      name: 'Bastião da Catedral',
      description: 'Eleva a armadura pesada a níveis quase impenetráveis.',
      maxRank: 3,
      bonusesPerRank: { armorPct: 0.04, maxHpPct: 0.06 },
      accentColor: '#10B981',
    },
    {
      id: 'theron_immortal_vow',
      heroId: 'theron',
      branch: 'sobrevivencia',
      name: 'Voto Imortal',
      description: 'Concede enorme reserva de vida máxima para resistir a qualquer chefe.',
      maxRank: 3,
      bonusesPerRank: { maxHpPct: 0.095 },
      accentColor: '#34D399',
    },
    {
      id: 'theron_crusader_stride',
      heroId: 'theron',
      branch: 'maestria',
      name: 'Passo do Cruzado',
      description: 'Compensa o peso da armadura com maior velocidade de avanço.',
      maxRank: 3,
      bonusesPerRank: { moveSpeedPct: 0.05, armorPct: 0.015 },
      accentColor: '#FDE047',
    },
    {
      id: 'theron_radiant_judgment',
      heroId: 'theron',
      branch: 'maestria',
      name: 'Juízo Radiante',
      description: 'Canaliza luz dourada para críticos sagrados e maior poder ofensivo.',
      maxRank: 3,
      bonusesPerRank: { critChancePct: 0.04, damagePct: 0.04 },
      accentColor: '#FEF08A',
    },
  ],
};

export function createEmptySkillTrees(): Record<HeroId, Record<string, number>> {
  return {
    kael: {},
    lunara: {},
    morvan: {},
    ryker: {},
    theron: {},
  };
}

export function getHeroTotalSkillPoints(heroLevel: number): number {
  return Math.max(1, Math.min(18, Math.floor(heroLevel)));
}

export function getHeroSpentSkillPoints(
  profile: PlayerProfile,
  heroId: HeroId
): number {
  const tree = profile.skillTrees?.[heroId] ?? {};
  const nodes = HERO_SKILL_TREES[heroId];
  let spent = 0;
  for (const node of nodes) {
    const rank = Math.max(0, Math.min(node.maxRank, Math.floor(tree[node.id] ?? 0)));
    spent += rank;
  }
  return spent;
}

export function getHeroAvailableSkillPoints(
  profile: PlayerProfile,
  heroId: HeroId
): number {
  const level = profile.heroLevels[heroId] ?? 1;
  return Math.max(0, getHeroTotalSkillPoints(level) - getHeroSpentSkillPoints(profile, heroId));
}

export function getHeroSkillTreeBonuses(
  profile: PlayerProfile,
  heroId: HeroId
): EquipmentStatsBonus {
  const tree = profile.skillTrees?.[heroId] ?? {};
  const nodes = HERO_SKILL_TREES[heroId];
  const acc: EquipmentStatsBonus = {
    damagePct: 0,
    maxHpPct: 0,
    moveSpeedPct: 0,
    attackSpeedPct: 0,
    critChancePct: 0,
    armorPct: 0,
  };

  for (const node of nodes) {
    const rank = Math.max(0, Math.min(node.maxRank, Math.floor(tree[node.id] ?? 0)));
    if (rank <= 0) continue;
    if (node.bonusesPerRank.damagePct) acc.damagePct! += node.bonusesPerRank.damagePct * rank;
    if (node.bonusesPerRank.maxHpPct) acc.maxHpPct! += node.bonusesPerRank.maxHpPct * rank;
    if (node.bonusesPerRank.moveSpeedPct)
      acc.moveSpeedPct! += node.bonusesPerRank.moveSpeedPct * rank;
    if (node.bonusesPerRank.attackSpeedPct)
      acc.attackSpeedPct! += node.bonusesPerRank.attackSpeedPct * rank;
    if (node.bonusesPerRank.critChancePct)
      acc.critChancePct! += node.bonusesPerRank.critChancePct * rank;
    if (node.bonusesPerRank.armorPct) acc.armorPct! += node.bonusesPerRank.armorPct * rank;
  }

  return acc;
}

export function formatBonusSummary(bonuses: EquipmentStatsBonus, multiplier = 1): string[] {
  const out: string[] = [];
  if (bonuses.damagePct) out.push(`+${Math.round(bonuses.damagePct * multiplier * 100)}% Dano`);
  if (bonuses.maxHpPct) out.push(`+${Math.round(bonuses.maxHpPct * multiplier * 100)}% Vida`);
  if (bonuses.attackSpeedPct)
    out.push(`+${Math.round(bonuses.attackSpeedPct * multiplier * 100)}% Vel. Ataque`);
  if (bonuses.moveSpeedPct)
    out.push(`+${Math.round(bonuses.moveSpeedPct * multiplier * 100)}% Movimento`);
  if (bonuses.critChancePct)
    out.push(`+${Math.round(bonuses.critChancePct * multiplier * 100)}% Crítico`);
  if (bonuses.armorPct) out.push(`+${Math.round(bonuses.armorPct * multiplier * 100)}% Armadura`);
  return out;
}

// --- PLAYER TITLES & ACHIEVEMENTS ---

export const PLAYER_TITLES: TitleDefinition[] = [
  {
    id: 'cacador_darkoria',
    name: 'Caçador de Darkoria',
    description: 'Título inicial concedido a todos os aventureiros que adentram o reino.',
    color: '#CBD5E1',
  },
  {
    id: 'ceifador_sombrio',
    name: 'Ceifador Sombrio',
    description: 'Conquistado ao abater 150 monstros em Darkoria.',
    color: '#F87171',
    sourceAchievementId: 'ach_kills_150',
  },
  {
    id: 'flagelo_das_hordas',
    name: 'Flagelo das Hordas',
    description: 'Conquistado ao abater 600 monstros acumulados.',
    color: '#EF4444',
    sourceAchievementId: 'ach_kills_600',
  },
  {
    id: 'matador_de_chefes',
    name: 'Matador de Chefes',
    description: 'Conquistado ao derrotar 3 Chefes de Arena.',
    color: '#C084FC',
    sourceAchievementId: 'ach_bosses_3',
  },
  {
    id: 'campeao_de_eldoria',
    name: 'Campeão de Eldoria',
    description: 'Conquistado ao vencer 5 partidas de Darkoria Hunt.',
    color: '#FBBF24',
    sourceAchievementId: 'ach_wins_5',
  },
  {
    id: 'comandante_da_ordem',
    name: 'Comandante da Ordem',
    description: 'Conquistado ao desbloquear todos os 5 Heróis Lendários.',
    color: '#38BDF8',
    sourceAchievementId: 'ach_heroes_5',
  },
  {
    id: 'mestre_da_forja',
    name: 'Mestre da Forja',
    description: 'Conquistado ao ascender a raridade de um equipamento na Forja.',
    color: '#FB923C',
    sourceAchievementId: 'ach_forge_1',
  },
  {
    id: 'senhor_dos_ovos',
    name: 'Buscador Ancestral',
    description: 'Conquistado ao recuperar 2 Ovos de Dragão Lendários.',
    color: '#34D399',
    sourceAchievementId: 'ach_eggs_2',
  },
  {
    id: 'cavaleiro_dos_dragoes',
    name: 'Cavaleiro dos Dragões',
    description: 'Conquistado ao chocar seu primeiro Dragão Companheiro.',
    color: '#FDE047',
    sourceAchievementId: 'ach_dragon_1',
  },
  {
    id: 'lenda_de_darkoria',
    name: 'Lenda de Darkoria',
    description: 'Conquistado ao evoluir qualquer herói para o Nível 5.',
    color: '#F59E0B',
    sourceAchievementId: 'ach_hero_lvl_5',
  },
  {
    id: 'portador_do_ovo',
    name: 'Portador Ancestral',
    description: 'Conquistado ao descobrir seu primeiro Ovo de Dragão.',
    color: '#FB923C',
    sourceAchievementId: 'ach_dragon_first_egg',
  },
  {
    id: 'colecionador_ancestral',
    name: 'Colecionador Ancestral',
    description: 'Conquistado ao reunir todos os 5 Ovos Lendários.',
    color: '#38BDF8',
    sourceAchievementId: 'ach_dragon_all_eggs',
  },
  {
    id: 'mestre_cinco_dragoes',
    name: 'Mestre dos Cinco Dragões',
    description: 'Conquistado ao despertar todos os 5 Dragões Ancestrais.',
    color: '#FBBF24',
    sourceAchievementId: 'ach_dragon_all_five',
  },
  {
    id: 'despertar_lendario',
    name: 'Soberano Dracônico',
    description: 'Conquistado ao alcançar o Estágio Lendário com um Dragão.',
    color: '#FDE047',
    sourceAchievementId: 'ach_dragon_legendary',
  },
  {
    id: 'soberano_cinco_dragoes',
    name: 'Soberano dos Cinco Dragões',
    description:
      'Título exclusivo do Nível 30 do Passe Dracônico (Temporada 1: A Lenda dos Cinco Dragões).',
    color: '#FDE047',
  },
  {
    id: 'guardiao_primeiro_sopro',
    name: 'Guardião do Primeiro Sopro',
    description:
      'Título do Dia 7 do calendário de login "O Despertar do Ovo". Só visual, sem poder.',
    color: '#FB923C',
  },
  {
    id: 'guardiao_da_temporada',
    name: 'Guardião da Temporada',
    description:
      'Título cosmético do Nível 26 do Passe Dracônico (trilha premium). Só visual, sem poder.',
    color: '#FBBF24',
  },
  {
    id: 'senhor_cinco_dragoes',
    name: 'Senhor dos Cinco Dragões',
    description:
      'Marco de Conclusão da Fase 1 ("Mestre dos Cinco Dragões"): +10% permanente em todos os atributos.',
    color: '#FDE047',
  },
  {
    id: 'libertador_vila',
    name: 'Libertador de Eldoria',
    description: 'Conquistado ao concluir o Capítulo 1 e derrotar o Rei Goblin.',
    color: '#A3E635',
    sourceAchievementId: 'ach_camp_ch1',
  },
  {
    id: 'matador_azrak',
    name: 'Carrasco de Azrak',
    description: 'Conquistado ao concluir todos os 7 Capítulos da Campanha e derrotar AZRAK.',
    color: '#F43F5E',
    sourceAchievementId: 'ach_camp_ch7',
  },
  {
    id: 'senhor_pesadelo',
    name: 'Soberano do Pesadelo',
    description: 'Conquistado ao concluir uma fase da Campanha na Dificuldade Pesadelo.',
    color: '#E879F9',
    sourceAchievementId: 'ach_camp_nightmare',
  },
  {
    id: 'cronista_astral',
    name: 'Cronista Astral',
    description: 'Título cosmético exclusivo do Loja de Cristais.',
    color: '#FDE047',
  },
  {
    id: 'guardiao_do_eclipse',
    name: 'Guardião do Eclipse',
    description: 'Conquistado ao reunir 2 relíquias do conjunto Coroa do Eclipse.',
    color: '#F59E0B',
  },
  {
    id: 'soberano_do_eclipse',
    name: 'Soberano do Eclipse',
    description: 'Conquistado ao completar todas as relíquias do conjunto Coroa do Eclipse.',
    color: '#FACC15',
  },
  {
    id: 'memoria_da_bastilha',
    name: 'Memória da Bastilha',
    description: 'Conquistado ao reunir 2 relíquias do conjunto Memória da Bastilha.',
    color: '#38BDF8',
  },
  {
    id: 'herdeiro_da_bastilha',
    name: 'Herdeiro da Bastilha',
    description: 'Conquistado ao completar todas as relíquias do conjunto Memória da Bastilha.',
    color: '#60A5FA',
  },
  {
    id: 'chama_da_vigilia',
    name: 'Chama da Vigília',
    description: 'Título comemorativo obtido no Tesouro dos Eventos (Invasão das Chamas).',
    color: '#F97316',
  },
  {
    id: 'sentinela_glacial',
    name: 'Sentinela Glacial',
    description: 'Título comemorativo obtido no Tesouro dos Eventos (Inverno das Ruínas).',
    color: '#38BDF8',
  },
  {
    id: 'arauto_do_vazio',
    name: 'Arauto do Vazio',
    description: 'Título comemorativo obtido no Tesouro dos Eventos (Ruptura Abissal).',
    color: '#C084FC',
  },
  {
    id: 'guardiao_da_cinza',
    name: 'Guardião da Cinza',
    description:
      'Conquistado na Ilha dos Cinco Ninhos Vazios, ao fechar a rachadura do fogo e depositar a Essência do Ignar no Santuário.',
    color: '#FB923C',
    sourceAchievementId: 'ilha_ignar_depositou',
  },
];

export const TITLE_MAP: Record<string, TitleDefinition> = PLAYER_TITLES.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<string, TitleDefinition>
);

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'ach_kills_150',
    title: 'Primeiro Banho de Sombras',
    description: 'Abata 150 monstros no total em expedições ou caçadas.',
    category: 'combate',
    metric: 'totalKills',
    target: 150,
    rewardCoins: 250,
    rewardCrystals: 15,
    unlockTitleId: 'ceifador_sombrio',
  },
  {
    id: 'ach_kills_600',
    title: 'Exterminador do Abismo',
    description: 'Abata 600 monstros acumulados em Darkoria.',
    category: 'combate',
    metric: 'totalKills',
    target: 600,
    rewardCoins: 550,
    rewardCrystals: 35,
    unlockTitleId: 'flagelo_das_hordas',
  },
  {
    id: 'ach_bosses_3',
    title: 'Queda dos Titãs',
    description: 'Derrote 3 Chefes de Arena em combate.',
    category: 'combate',
    metric: 'bossesDefeated',
    target: 3,
    rewardCoins: 420,
    rewardCrystals: 30,
    unlockTitleId: 'matador_de_chefes',
  },
  {
    id: 'ach_wins_5',
    title: 'Veterano Invicto',
    description: 'Conquiste 5 vitórias em Darkoria Hunt ou Expedições.',
    category: 'combate',
    metric: 'matchesWon',
    target: 5,
    rewardCoins: 400,
    rewardCrystals: 25,
    unlockTitleId: 'campeao_de_eldoria',
  },
  {
    id: 'ach_hero_lvl_5',
    title: 'Ascensão Heroica',
    description: 'Evolua qualquer Herói de Darkoria até o Nível 5.',
    category: 'colecao',
    metric: 'maxHeroLevel',
    target: 5,
    rewardCoins: 380,
    rewardCrystals: 25,
    unlockTitleId: 'lenda_de_darkoria',
  },
  {
    id: 'ach_heroes_5',
    title: 'A Irmandade Completa',
    description: 'Desbloqueie todos os 5 Heróis jogáveis (Kael, Lunara, Morvan, Ryker e Theron).',
    category: 'colecao',
    metric: 'unlockedHeroes',
    target: 5,
    rewardCoins: 650,
    rewardCrystals: 50,
    unlockTitleId: 'comandante_da_ordem',
  },
  {
    id: 'ach_forge_1',
    title: 'Fogo da Ascensão',
    description: 'Use a Forja de Ascensão no Inventário para elevar a raridade de 1 equipamento.',
    category: 'forja',
    metric: 'forgedAscensions',
    target: 1,
    rewardCoins: 300,
    rewardCrystals: 20,
    unlockTitleId: 'mestre_da_forja',
  },
  {
    id: 'ach_eggs_2',
    title: 'Relíquias de Azrak',
    description: 'Encontre 2 Ovos de Dragão Lendários nas Regiões da Campanha.',
    category: 'campanha',
    metric: 'eggsFound',
    target: 2,
    rewardCoins: 450,
    rewardCrystals: 35,
    unlockTitleId: 'senhor_dos_ovos',
  },
  {
    id: 'ach_dragon_1',
    title: 'Primeiro Dragão Nascido',
    description: 'Incube e testemunhe o nascimento do seu primeiro Dragão Lendário.',
    category: 'campanha',
    metric: 'dragonsHatched',
    target: 1,
    rewardCoins: 500,
    rewardCrystals: 40,
    unlockTitleId: 'cavaleiro_dos_dragoes',
  },
  {
    id: 'ach_dragon_first_egg',
    title: 'Primeiro Ovo Encontrado',
    description: 'Encontre e recupere o seu primeiro Ovo Ancestral em uma região de Darkoria.',
    category: 'campanha',
    metric: 'eggsFound',
    target: 1,
    rewardCoins: 320,
    rewardCrystals: 20,
    unlockTitleId: 'portador_do_ovo',
  },
  {
    id: 'ach_dragon_all_eggs',
    title: 'Colecionador Ancestral',
    description: 'Reúna os cinco Ovos Lendários (Ignar, Glacius, Noxar, Sylvara e Aetherion).',
    category: 'campanha',
    metric: 'eggsFound',
    target: 5,
    rewardCoins: 900,
    rewardCrystals: 65,
    unlockTitleId: 'colecionador_ancestral',
  },
  {
    id: 'ach_dragon_all_five',
    title: 'Mestre dos Cinco Dragões',
    description: 'Choque e desperte todos os cinco Dragões Ancestrais no Santuário.',
    category: 'campanha',
    metric: 'dragonsHatched',
    target: 5,
    rewardCoins: 1500,
    rewardCrystals: 120,
    unlockTitleId: 'mestre_cinco_dragoes',
  },
  {
    id: 'ach_dragon_adult',
    title: 'Primeiro Dragão Adulto',
    description: 'Evolua qualquer Dragão Companheiro até o Estágio Adulto (Nível 21).',
    category: 'campanha',
    metric: 'maxDragonLevel',
    target: 21,
    rewardCoins: 650,
    rewardCrystals: 45,
  },
  {
    id: 'ach_dragon_ancestral',
    title: 'Primeiro Dragão Ancestral',
    description: 'Evolua qualquer Dragão Companheiro até o Estágio Ancestral (Nível 31).',
    category: 'campanha',
    metric: 'maxDragonLevel',
    target: 31,
    rewardCoins: 1100,
    rewardCrystals: 80,
  },
  {
    id: 'ach_dragon_legendary',
    title: 'Despertar Lendário',
    description: 'Alcance o ápice da evolução no Estágio Lendário (Nível 41) com um Dragão.',
    category: 'campanha',
    metric: 'maxDragonLevel',
    target: 41,
    rewardCoins: 2000,
    rewardCrystals: 150,
    unlockTitleId: 'despertar_lendario',
  },
  {
    id: 'ach_camp_ch1',
    title: 'O Despertar da Vigília',
    description: 'Conclua todas as 4 fases do Capítulo 1 e derrote o Rei Goblin.',
    category: 'campanha',
    metric: 'campaignChaptersCleared',
    target: 1,
    rewardCoins: 500,
    rewardCrystals: 35,
    unlockTitleId: 'libertador_vila',
  },
  {
    id: 'ach_camp_ch4',
    title: 'Metade da Jornada',
    description: 'Conclua 16 fases da Campanha Narrativa de DARKORIA.',
    category: 'campanha',
    metric: 'campaignStagesCleared',
    target: 16,
    rewardCoins: 950,
    rewardCrystals: 65,
  },
  {
    id: 'ach_camp_ch7',
    title: 'Queda de AZRAK',
    description: 'Complete os 7 Capítulos da Campanha e derrote AZRAK no Abismo das Almas.',
    category: 'campanha',
    metric: 'campaignChaptersCleared',
    target: 7,
    rewardCoins: 2500,
    rewardCrystals: 180,
    unlockTitleId: 'matador_azrak',
  },
  {
    id: 'ach_camp_nightmare',
    title: 'Conquistador do Pesadelo',
    description: 'Vença uma fase da Campanha Narrativa na Dificuldade Pesadelo.',
    category: 'campanha',
    metric: 'nightmareCleared',
    target: 1,
    rewardCoins: 1600,
    rewardCrystals: 120,
    unlockTitleId: 'senhor_pesadelo',
  },
];

export const DRAGON_LEGENDARY_ACHIEVEMENT_IDS: readonly string[] = [
  'ach_dragon_first_egg',
  'ach_dragon_1',
  'ach_dragon_all_eggs',
  'ach_dragon_all_five',
  'ach_dragon_adult',
  'ach_dragon_ancestral',
  'ach_dragon_legendary',
] as const;

export function getAchievementProgress(
  profile: PlayerProfile,
  ach: AchievementDefinition
): number {
  switch (ach.metric) {
    case 'totalKills':
      return profile.stats.totalKills;
    case 'bossesDefeated':
      return profile.stats.bossesDefeated;
    case 'matchesWon':
      return profile.stats.matchesWon;
    case 'matchesPlayed':
      return profile.stats.matchesPlayed;
    case 'unlockedHeroes':
      return profile.unlockedHeroes.length;
    case 'eggsFound':
      return DRAGON_EGGS.filter((d) => profile.campaign.eggs[d.id].status !== 'not_found').length;
    case 'dragonsHatched':
      return DRAGON_EGGS.filter((d) => profile.campaign.dragons[d.id].unlocked).length;
    case 'maxDragonLevel':
      return DRAGON_EGGS.reduce((maxLvl, d) => {
        const st = profile.campaign.dragons[d.id];
        return st?.unlocked ? Math.max(maxLvl, st.level) : maxLvl;
      }, 0);
    case 'maxHeroLevel':
      return Math.max(
        1,
        profile.heroLevels.kael ?? 1,
        profile.heroLevels.lunara ?? 1,
        profile.heroLevels.morvan ?? 1,
        profile.heroLevels.ryker ?? 1,
        profile.heroLevels.theron ?? 1
      );
    case 'forgedAscensions':
      return profile.forgedAscensionsCount ?? 0;
    case 'accountLevel':
      return profile.accountLevel;
    case 'campaignStagesCleared': {
      const completed = profile.campaign?.narrative?.completedStages ?? {};
      return CAMPAIGN_STAGE_ORDER.filter((id) => Boolean(completed[id])).length;
    }
    case 'campaignChaptersCleared': {
      const completed = profile.campaign?.narrative?.completedStages ?? {};
      return CAMPAIGN_CHAPTERS.filter((ch) =>
        ch.stages.every((st) => Boolean(completed[st.id]))
      ).length;
    }
    case 'nightmareCleared': {
      const completed = profile.campaign?.narrative?.completedStages ?? {};
      return Object.values(completed).filter(
        (rec) => Array.isArray(rec.completedDifficulties) && rec.completedDifficulties.includes('pesadelo')
      ).length;
    }
    default:
      return 0;
  }
}

export function getUnlockedTitleIds(profile: PlayerProfile): string[] {
  const claimedSet = new Set(profile.claimedAchievements ?? []);
  const ids: string[] = ['cacador_darkoria'];
  for (const t of PLAYER_TITLES) {
    if (t.sourceAchievementId && claimedSet.has(t.sourceAchievementId)) {
      ids.push(t.id);
    }
  }
  if (
    profile.battlePass?.isPremium &&
    Array.isArray(profile.battlePass.claimedPremiumLevels) &&
    profile.battlePass.claimedPremiumLevels.includes(30)
  ) {
    ids.push('soberano_cinco_dragoes');
  }
  if (
    Array.isArray(profile.battlePass?.claimedPremiumLevels) &&
    profile.battlePass.claimedPremiumLevels.includes(26)
  ) {
    ids.push('guardiao_da_temporada');
  }
  if (Array.isArray(profile.skins?.ownedTitleIds)) {
    for (const tid of profile.skins.ownedTitleIds) {
      if (typeof tid === 'string' && tid in TITLE_MAP) ids.push(tid);
    }
  }
  if (profile.campaign?.fiveDragonsMasteryClaimed) {
    ids.push('senhor_cinco_dragoes');
  }
  if (profile.campaign?.narrative?.completedStages?.['cap1_s4']) {
    ids.push('libertador_vila');
  }
  if (profile.campaign?.narrative?.azrakDefeated) {
    ids.push('matador_azrak');
  }
  if (Array.isArray(profile.premiumEconomy?.unlockedTitleIds)) {
    for (const tid of profile.premiumEconomy.unlockedTitleIds) {
      if (typeof tid === 'string' && tid in TITLE_MAP) {
        ids.push(tid);
      }
    }
  }
  return Array.from(new Set(ids));
}

export function getEquippedTitle(profile: PlayerProfile): TitleDefinition {
  const unlocked = getUnlockedTitleIds(profile);
  const id =
    profile.equippedTitleId && unlocked.includes(profile.equippedTitleId)
      ? profile.equippedTitleId
      : 'cacador_darkoria';
  return TITLE_MAP[id] ?? PLAYER_TITLES[0];
}

export function getClaimableAchievementsCount(profile: PlayerProfile): number {
  const claimedSet = new Set(profile.claimedAchievements ?? []);
  return ACHIEVEMENTS.filter(
    (ach) => !claimedSet.has(ach.id) && getAchievementProgress(profile, ach) >= ach.target
  ).length;
}

// --- WEEKLY MISSIONS ---

export function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function createWeeklyMissions(): DailyMission[] {
  return [
    {
      id: 'w_kills_220',
      title: 'Purificação Semanal',
      description: 'Elimine 220 monstros em qualquer mapa ou expedição durante a semana.',
      type: 'kills',
      target: 220,
      progress: 0,
      rewardCoins: 650,
      rewardCrystals: 30,
      rewardAccountXp: 420,
      claimed: false,
    },
    {
      id: 'w_wins_4',
      title: 'Domínio das Arenas',
      description: 'Vença 4 partidas de Darkoria Hunt ou Expedição Ancestral.',
      type: 'matches_won',
      target: 4,
      progress: 0,
      rewardCoins: 720,
      rewardCrystals: 38,
      rewardAccountXp: 480,
      claimed: false,
    },
    {
      id: 'w_bosses_3',
      title: 'Caçador de Colossos',
      description: 'Derrote 3 Chefes de Arena ao longo da semana.',
      type: 'bosses',
      target: 3,
      progress: 0,
      rewardCoins: 880,
      rewardCrystals: 50,
      rewardAccountXp: 600,
      rewardEssence: 120,
      rewardFragments: 3,
      claimed: false,
    },
    {
      id: 'w_elites_12',
      title: 'Terror dos Elites',
      description:
        'Derrote 12 monstros Elite na semana. É deles que caem Pedra Rúnica, Cristal Mágico e fragmentos de dragão.',
      type: 'elites',
      target: 12,
      progress: 0,
      rewardCoins: 700,
      rewardCrystals: 40,
      rewardAccountXp: 520,
      rewardEssence: 110,
      rewardFragments: 2,
      claimed: false,
    },
    {
      id: 'w_special_25',
      title: 'Fluxo Arcano Supremo',
      description: 'Ative habilidades especiais 25 vezes em combate.',
      type: 'special_casts',
      target: 25,
      progress: 0,
      rewardCoins: 540,
      rewardCrystals: 28,
      rewardAccountXp: 360,
      claimed: false,
    },
  ];
}
