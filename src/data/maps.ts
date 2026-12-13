import { GameModeDefinition, MapDefinition, MapId } from '../types/game';

export const MAPS: MapDefinition[] = [
  {
    id: 'cursed_forest',
    name: 'Floresta Amaldiçoada',
    subtitle: 'Bosque das Raízes Sombrias',
    description:
      'Clareira envolta em névoa púrpura, árvores retorcidas e fungos luminescentes onde goblins, lobos e Drakor espreitam.',
    bossId: 'drakor',
    difficulty: 'Normal',
    rewardMultiplier: 1.0,
    groundBase: '#12151C',
    groundAccent: '#1B232B',
    gridColor: 'rgba(139, 92, 246, 0.08)',
    obstaclePrimary: '#241B2F',
    obstacleSecondary: '#5B21B6',
    ambientGlow: 'rgba(147, 51, 234, 0.16)',
    obstacleStyle: 'forest',
  },
  {
    id: 'eldoria_ruins',
    name: 'Ruínas de Eldoria',
    subtitle: 'Santuário Caído',
    description:
      'Pátio de pedras partidas e pilares rúnicos antigos dominados pelas legiões de Malgrath, o Senhor dos Mortos.',
    bossId: 'malgrath',
    difficulty: 'Difícil',
    rewardMultiplier: 1.25,
    groundBase: '#15121D',
    groundAccent: '#231D30',
    gridColor: 'rgba(217, 119, 6, 0.09)',
    obstaclePrimary: '#362F47',
    obstacleSecondary: '#D97706',
    ambientGlow: 'rgba(217, 119, 6, 0.14)',
    obstacleStyle: 'ruins',
  },
  {
    id: 'abyssal_cavern',
    name: 'Caverna Abissal',
    subtitle: 'Fendas de Obsidiana',
    description:
      'Gruta subterrânea iluminada por cristais arcanos azuis e fissuras ardentes, covil de Vorax, a Criatura Ancestral.',
    bossId: 'vorax',
    difficulty: 'Muito Difícil',
    rewardMultiplier: 1.5,
    groundBase: '#0E1320',
    groundAccent: '#182238',
    gridColor: 'rgba(56, 189, 248, 0.09)',
    obstaclePrimary: '#1E293B',
    obstacleSecondary: '#38BDF8',
    ambientGlow: 'rgba(37, 99, 235, 0.18)',
    obstacleStyle: 'cavern',
  },
  {
    id: 'deep_dungeon',
    name: 'Masmorra Profunda',
    subtitle: 'Calabouço Carmesim',
    description:
      'Salões fechados iluminados por braseiros sombrios onde demônios, gárgulas e o dragão Drakor testam os mais fortes.',
    bossId: 'drakor',
    difficulty: 'Pesadelo',
    rewardMultiplier: 1.8,
    groundBase: '#160E14',
    groundAccent: '#26151E',
    gridColor: 'rgba(220, 38, 38, 0.1)',
    obstaclePrimary: '#2E1822',
    obstacleSecondary: '#DC2626',
    ambientGlow: 'rgba(185, 28, 28, 0.18)',
    obstacleStyle: 'dungeon',
  },
  {
    id: 'lost_volcano',
    name: 'Vulcão Perdido',
    subtitle: 'Região do Ovo de Fogo · Ignar',
    description:
      'Caldeira de basalto rasgada por rios de magma. Descubra as 3 pistas vulcânicas para revelar a Câmara da Forja Profunda.',
    bossId: 'pyrox',
    difficulty: 'Normal',
    rewardMultiplier: 1.25,
    groundBase: '#1C0E0C',
    groundAccent: '#2D1610',
    gridColor: 'rgba(249, 115, 22, 0.11)',
    obstaclePrimary: '#341712',
    obstacleSecondary: '#F97316',
    ambientGlow: 'rgba(239, 68, 68, 0.2)',
    obstacleStyle: 'cavern',
    isCampaignRegion: true,
    eggId: 'ignar',
  },
  {
    id: 'frozen_valley',
    name: 'Vale Congelado',
    subtitle: 'Região do Ovo de Gelo · Glacius',
    description:
      'Desfiladeiro ártico sob névoa glacial e pilares de gelo vivo. Decifre os 3 monólitos para abrir a Cripta do Gelo Eterno.',
    bossId: 'kryon',
    difficulty: 'Difícil',
    rewardMultiplier: 1.4,
    groundBase: '#0C1724',
    groundAccent: '#162A3E',
    gridColor: 'rgba(56, 189, 248, 0.12)',
    obstaclePrimary: '#1D354D',
    obstacleSecondary: '#7DD3FC',
    ambientGlow: 'rgba(56, 189, 248, 0.18)',
    obstacleStyle: 'cavern',
    isCampaignRegion: true,
    eggId: 'glacius',
  },
  {
    id: 'shadow_forest',
    name: 'Floresta Sombria',
    subtitle: 'Região do Ovo das Sombras · Noxar',
    description:
      'Bosque de árvores de ônix envolvido pelo véu de Azrak. Localize os 3 totens sombrios para revelar o Abismo das Raízes Negras.',
    bossId: 'umbrax',
    difficulty: 'Difícil',
    rewardMultiplier: 1.55,
    groundBase: '#100B1C',
    groundAccent: '#1B1130',
    gridColor: 'rgba(147, 51, 234, 0.11)',
    obstaclePrimary: '#24143D',
    obstacleSecondary: '#9333EA',
    ambientGlow: 'rgba(147, 51, 234, 0.2)',
    obstacleStyle: 'forest',
    isCampaignRegion: true,
    eggId: 'noxar',
  },
  {
    id: 'ancestral_forest',
    name: 'Floresta Ancestral',
    subtitle: 'Região do Ovo da Natureza · Sylvara',
    description:
      'Mata primordial de musgo esmeralda e raízes bioluminescentes. Siga as 3 pistas vivas até o Santuário da Árvore-Mãe.',
    bossId: 'thornax',
    difficulty: 'Muito Difícil',
    rewardMultiplier: 1.65,
    groundBase: '#0C1A15',
    groundAccent: '#152B22',
    gridColor: 'rgba(16, 185, 129, 0.11)',
    obstaclePrimary: '#163428',
    obstacleSecondary: '#10B981',
    ambientGlow: 'rgba(16, 185, 129, 0.18)',
    obstacleStyle: 'forest',
    isCampaignRegion: true,
    eggId: 'sylvara',
  },
  {
    id: 'celestial_temple',
    name: 'Templo Celestial',
    subtitle: 'Região do Ovo da Luz · Aetherion',
    description:
      'Santuário elevado de mármore e ouro antigo sob colunas sagradas. Revele os 3 selos solares da Câmara do Sol Selado.',
    bossId: 'solaris',
    difficulty: 'Pesadelo',
    rewardMultiplier: 1.9,
    groundBase: '#1C160E',
    groundAccent: '#2C2215',
    gridColor: 'rgba(245, 158, 11, 0.12)',
    obstaclePrimary: '#3D301D',
    obstacleSecondary: '#F59E0B',
    ambientGlow: 'rgba(245, 158, 11, 0.2)',
    obstacleStyle: 'ruins',
    isCampaignRegion: true,
    eggId: 'aetherion',
  },
];

export const MAP_LOOKUP: Record<MapId, MapDefinition> = MAPS.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<MapId, MapDefinition>
);

export const GAME_MODES: GameModeDefinition[] = [
  {
    id: 'darkoria_hunt',
    name: 'DARKORIA HUNT',
    description:
      'Caçada e sobrevivência clássica: elimine hordas de monstros, colete cristais de XP, evolua seu herói e derrote o Chefe da arena.',
    available: true,
  },
  {
    id: 'campaign_expedition',
    name: 'CINCO DRAGÕES',
    description:
      'Explore as 5 regiões lendárias, descubra pistas antigas, destranque masmorras secretas, vença guardiões e resgate os Ovos de Dragão.',
    available: true,
  },
  {
    id: 'survival',
    name: 'SURVIVAL',
    description:
      'Sem limite de tempo: ondas de monstros e mini-chefes escalam progressivamente a cada 60 segundos até o herói cair. Registre seu recorde no Perfil e no Ranking Global.',
    available: true,
  },
  {
    id: 'multiplayer',
    name: 'MULTIPLAYER',
    description:
      'Masmorras Cooperativas, Chefe Mundial Global, Arena PvP 1v1, Guildas, Chat e Ranking em tempo real com sincronização em nuvem.',
    available: true,
    plannedNote: 'Disponível no Hub Multiplayer',
  },
  {
    id: 'boss_hunt',
    name: 'BOSS HUNT',
    description:
      'Confronto direto contra múltiplos chefes em sequência com padrões de ataque intensificados e recompensas lendárias.',
    available: false,
    plannedNote: 'Em Breve • Próxima Temporada',
  },
  {
    id: 'dungeon',
    name: 'DUNGEON',
    description:
      'Exploração de salas conectadas com armadilhas, baús secretos e desafios progressivos de masmorra.',
    available: false,
    plannedNote: 'Em Breve • Próxima Temporada',
  },
];

export const MATCH_DURATION_OPTIONS: Array<{
  seconds: 120 | 180 | 300 | 600;
  label: string;
  subtitle: string;
}> = [
  { seconds: 600, label: '10 Minutos', subtitle: 'Padrão (Épico)' },
  { seconds: 300, label: '5 Minutos', subtitle: 'Caçada Longa' },
  { seconds: 180, label: '3 Minutos', subtitle: 'Caçada Média' },
  { seconds: 120, label: '2 Minutos', subtitle: 'Caçada Rápida' },
];
