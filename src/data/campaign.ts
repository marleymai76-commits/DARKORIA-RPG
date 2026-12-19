import type {
  CampaignChapterDefinition,
  CampaignChapterId,
  CampaignDifficulty,
  CampaignStageDefinition,
  NarrativeCampaignState,
  StageCompletionRecord,
} from '../types/game.ts';

export const CAMPAIGN_DIFFICULTIES: Array<{
  id: CampaignDifficulty;
  label: string;
  shortLabel: string;
  description: string;
  enemyHpMult: number;
  enemyDamageMult: number;
  rewardMult: number;
  accentColor: string;
  requiresNightmareUnlock?: boolean;
}> = [
  {
    id: 'normal',
    label: 'Normal',
    shortLabel: 'Normal',
    description: 'Experiência narrativa equilibrada para explorar todos os capítulos.',
    enemyHpMult: 1.0,
    enemyDamageMult: 1.0,
    rewardMult: 1.0,
    accentColor: '#34D399',
  },
  {
    id: 'dificil',
    label: 'Difícil',
    shortLabel: 'Difícil',
    description: 'Inimigos mais agressivos (+45% vida/dano) e +35% em recompensas.',
    enemyHpMult: 1.45,
    enemyDamageMult: 1.35,
    rewardMult: 1.35,
    accentColor: '#38BDF8',
  },
  {
    id: 'lendaria',
    label: 'Lendária',
    shortLabel: 'Lendária',
    description: 'Desafio heroico (+100% vida, +75% dano) e +80% em recompensas e materiais.',
    enemyHpMult: 2.0,
    enemyDamageMult: 1.75,
    rewardMult: 1.8,
    accentColor: '#C084FC',
  },
  {
    id: 'pesadelo',
    label: 'Pesadelo',
    shortLabel: 'Pesadelo',
    description:
      'Modo extremo liberado ao completar 100% da jornada (+185% vida, chefes reforçados) com saques Míticos/Ancestrais e bônus no Ranking.',
    enemyHpMult: 2.85,
    enemyDamageMult: 2.3,
    rewardMult: 2.5,
    accentColor: '#F43F5E',
    requiresNightmareUnlock: true,
  },
];

export const CAMPAIGN_DIFFICULTY_MAP: Record<
  CampaignDifficulty,
  (typeof CAMPAIGN_DIFFICULTIES)[number]
> = CAMPAIGN_DIFFICULTIES.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<CampaignDifficulty, (typeof CAMPAIGN_DIFFICULTIES)[number]>
);

export const CAMPAIGN_CHAPTERS: CampaignChapterDefinition[] = [
  {
    id: 'cap_1',
    number: 1,
    title: 'Capítulo 1 – O Despertar',
    subtitle: 'O Chamado de Kael',
    regionLabel: 'Fronteiras de Eldoria',
    loreSummary:
      'Quando o céu de Eldoria sangrou violeta, Aldric confiou a Kael a lâmina da antiga vigília. Goblins e criaturas corrompidas avançam sobre as vilas enquanto os sinais dos Cinco Dragões reaparecem.',
    mapId: 'cursed_forest',
    bossId: 'goblin_king',
    accentColor: '#84CC16',
    worldMapCoords: { xPct: 14, yPct: 72 },
    milestoneReward: {
      coins: 550,
      crystals: 35,
      elementalEssence: 40,
      ancestralFragments: 4,
      label: 'Cofre do Despertar (550 Ouro · 35 Cristais · 40 Essência)',
    },
    stages: [
      {
        id: 'cap1_s1',
        chapterId: 'cap_1',
        stageNumber: 1,
        name: 'A Vila Esquecida',
        subtitle: 'Chamas na Fronteira',
        description:
          'Saqueadores corrompidos cercaram os sobreviventes da Vila Esquecida. Resgate os aldeões presos antes que a névoa de Azrak tome o vilarejo.',
        mapId: 'cursed_forest',
        scenarioLabel: 'Vila Esquecida de Eldoria',
        enemyPool: ['goblin', 'shadow_wolf', 'skeleton'],
        objectiveType: 'rescue_npcs',
        objectiveLabel: 'Resgatar Aldeões Prisioneiros',
        objectiveTarget: 3,
        sideQuestTitle: 'Abrir 2 Baús da Vigília',
        sideQuestKind: 'chests',
        sideQuestTarget: 2,
        secretAreaName: 'Porão da Antiga Taverna',
        secretChestsCount: 3,
        miniBossName: 'Batedor Garranegra',
        miniBossMonsterType: 'shadow_wolf',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Ancião Aldric',
            role: 'Guardião da Vila',
            accentColor: '#FBBF24',
            side: 'ally',
            text: 'Kael! Azrak rompeu os selos antigos. Os aldeões ficaram presos nas jaulas ao norte da praça!',
          },
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Segure a barricada, Aldric. Vou libertar cada sobrevivente e descobrir o que despertou essas criaturas.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Batedora Lyra',
            role: 'Aliada da Fronteira',
            accentColor: '#34D399',
            side: 'ally',
            text: 'Cuidado! Um líder de matilha sombria está rondando o último cativeiro!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Ancião Aldric',
            role: 'Guardião da Vila',
            accentColor: '#FBBF24',
            side: 'ally',
            text: 'Todos estão a salvo. Mas encontrei este mapa queimado... aponta para a Floresta dos Perdidos e para os Ovos dos Cinco Dragões.',
          },
        ],
        firstClearRewards: {
          coins: 260,
          crystals: 15,
          accountXp: 160,
          heroXp: 140,
          elementalEssence: 18,
          ancestralFragments: 2,
          materials: [
            { itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 3 },
            { itemId: 'mat_monster_leather', name: 'Couro de Monstro', qty: 2 },
          ],
        },
        replayRewards: {
          coins: 130,
          crystals: 5,
          accountXp: 90,
          heroXp: 80,
          elementalEssence: 10,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 1 }],
        },
      },
      {
        id: 'cap1_s2',
        chapterId: 'cap_1',
        stageNumber: 2,
        name: 'Floresta dos Perdidos',
        subtitle: 'Ecos Entre as Árvores',
        description:
          'Recupere 3 relíquias perdidas da Ordem Dracônica espalhadas pela mata fechada e proteja a trilha contra emboscadas.',
        mapId: 'cursed_forest',
        scenarioLabel: 'Trilha da Floresta dos Perdidos',
        enemyPool: ['goblin', 'shadow_wolf', 'giant_spider', 'zombie'],
        objectiveType: 'find_artifacts',
        objectiveLabel: 'Recuperar Relíquias Dracônicas',
        objectiveTarget: 3,
        sideQuestTitle: 'Abater 28 Monstros da Mata',
        sideQuestKind: 'kills',
        sideQuestTarget: 28,
        secretAreaName: 'Clareira dos Marcos Rúnicos',
        secretChestsCount: 3,
        miniBossName: 'Aranha Tecelã de Cinzas',
        miniBossMonsterType: 'giant_spider',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Batedora Lyra',
            role: 'Rastreadora de Eldoria',
            accentColor: '#34D399',
            side: 'ally',
            text: 'Os dragões esconderam cinco ovos antes da queda. Estas relíquias apontam para onde Azrak enviou seus servos.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'As runas brilham quando nos aproximamos. Há passagens secretas sob estas árvores antigas.',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Batedora Lyra',
            role: 'Rastreadora de Eldoria',
            accentColor: '#34D399',
            side: 'ally',
            text: 'As três relíquias convergem para a entrada da Caverna dos Goblins. O Rei Goblin roubou uma chave dracônica!',
          },
        ],
        firstClearRewards: {
          coins: 300,
          crystals: 18,
          accountXp: 190,
          heroXp: 165,
          elementalEssence: 22,
          ancestralFragments: 2,
          materials: [
            { itemId: 'mat_monster_leather', name: 'Couro de Monstro', qty: 3 },
            { itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 150,
          crystals: 6,
          accountXp: 105,
          heroXp: 90,
          elementalEssence: 12,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_monster_leather', name: 'Couro de Monstro', qty: 2 }],
        },
      },
      {
        id: 'cap1_s3',
        chapterId: 'cap_1',
        stageNumber: 3,
        name: 'Caverna dos Goblins',
        subtitle: 'Túneis da Sombra',
        description:
          'Destrua os portais profanos erguidos nas galerias subterrâneas antes que reforços ilimitados invadam a superfície.',
        mapId: 'abyssal_cavern',
        scenarioLabel: 'Galerias da Caverna dos Goblins',
        enemyPool: ['goblin', 'skeleton', 'orc', 'giant_spider'],
        objectiveType: 'destroy_portals',
        objectiveLabel: 'Destruir Portais Subterrâneos',
        objectiveTarget: 3,
        sideQuestTitle: 'Descobrir o Arsenal Oculto',
        sideQuestKind: 'secret_area',
        sideQuestTarget: 1,
        secretAreaName: 'Arsenal Oculto dos Saqueadores',
        secretChestsCount: 4,
        miniBossName: 'Brutamontes Quebra-Ferro',
        miniBossMonsterType: 'orc',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Esses portais não são obra de goblins comuns. A marca roxa de Azrak pulsa dentro da pedra!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Voz de Azrak (Eco)',
            role: 'O Devorador de Almas',
            accentColor: '#F43F5E',
            side: 'villain',
            text: 'Pequeno mortal... quebre quantos portais quiser. Meus generais já marcham sobre os santuários dos dragões.',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Portais selados. Só falta o salão do trono onde o Guardião Corrompido e o Rei Goblin aguardam.',
          },
        ],
        firstClearRewards: {
          coins: 350,
          crystals: 20,
          accountXp: 220,
          heroXp: 190,
          elementalEssence: 26,
          ancestralFragments: 3,
          materials: [
            { itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 4 },
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 175,
          crystals: 7,
          accountXp: 115,
          heroXp: 100,
          elementalEssence: 14,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 2 }],
        },
      },
      {
        id: 'cap1_s4',
        chapterId: 'cap_1',
        stageNumber: 4,
        name: 'O Guardião Corrompido',
        subtitle: 'Salão do Rei Goblin',
        description:
          'Enfrente a vanguarda corrompida na câmara central e derrote o Rei Goblin em seu trono de ossos para abrir a rota do Vulcão Perdido.',
        mapId: 'deep_dungeon',
        scenarioLabel: 'Trono Subterrâneo do Rei Goblin',
        enemyPool: ['goblin', 'orc', 'gargoyle', 'skeleton'],
        objectiveType: 'defeat_boss',
        objectiveLabel: 'Derrotar o Chefe: Rei Goblin',
        objectiveTarget: 1,
        sideQuestTitle: 'Abrir 3 Baús do Tesouro Real',
        sideQuestKind: 'chests',
        sideQuestTarget: 3,
        secretAreaName: 'Câmara do Selo do Fogo',
        secretChestsCount: 4,
        miniBossName: 'Guardião de Pedra Corrompido',
        miniBossMonsterType: 'gargoyle',
        bossId: 'goblin_king',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Rei Goblin',
            role: 'Chefe do Capítulo 1',
            accentColor: '#A3E635',
            side: 'villain',
            text: 'HAHAHA! O Mestre das Sombras me prometeu todo o ouro de Eldoria se eu entregar sua cabeça, humano!',
          },
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Azrak só usa servos descartáveis. Entregue a chave vulcânica agora!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Rei Goblin',
            role: 'Chefe do Capítulo 1',
            accentColor: '#A3E635',
            side: 'villain',
            text: 'GUARDAS! ESMAGUEM O INTRUSO! NINGUÉM TIRA MINHA COROA!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Ancião Aldric',
            role: 'Guardião da Vila',
            accentColor: '#FBBF24',
            side: 'ally',
            text: 'Você libertou a região e recuperou o Medalhão de Brasas! A primeira chama aponta para o Vulcão Perdido, onde o Ovo de Ignar está escondido.',
          },
        ],
        firstClearRewards: {
          coins: 520,
          crystals: 32,
          accountXp: 320,
          heroXp: 280,
          elementalEssence: 40,
          ancestralFragments: 4,
          materials: [
            { itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 1 },
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 1 },
          ],
          unlockTitleId: 'libertador_vila',
        },
        replayRewards: {
          coins: 250,
          crystals: 10,
          accountXp: 165,
          heroXp: 145,
          elementalEssence: 18,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 3 }],
        },
      },
    ],
  },
  {
    id: 'cap_2',
    number: 2,
    title: 'Capítulo 2 – O Vulcão Perdido',
    subtitle: 'Despertar do Ovo de Ignar',
    regionLabel: 'Cordilheira Vulcânica',
    loreSummary:
      'Nas terras ardentes do Vulcão Perdido, demônios escavam o magma em busca do Ovo de Ignar. Kael precisa atravessar as forjas infernais e derrotar o Guardião Infernal.',
    mapId: 'lost_volcano',
    bossId: 'infernal_guardian',
    dragonEggId: 'ignar',
    accentColor: '#F97316',
    worldMapCoords: { xPct: 30, yPct: 50 },
    milestoneReward: {
      coins: 720,
      crystals: 45,
      elementalEssence: 65,
      ancestralFragments: 5,
      label: 'Forja de Ignar (720 Ouro · 45 Cristais · 65 Essência)',
    },
    stages: [
      {
        id: 'cap2_s1',
        chapterId: 'cap_2',
        stageNumber: 1,
        name: 'Planícies de Cinzas',
        subtitle: 'Horizonte em Brasas',
        description:
          'Resista às ondas de demônios e orcs cinzentos enquanto busca rota segura para as Minas de Lava.',
        mapId: 'lost_volcano',
        scenarioLabel: 'Planícies de Cinzas',
        enemyPool: ['orc', 'demon', 'goblin', 'gargoyle'],
        objectiveType: 'survive_waves',
        objectiveLabel: 'Sobreviver às Ondas Vulcânicas',
        objectiveTarget: 3,
        sideQuestTitle: 'Abater 40 Inimigos Ígneos',
        sideQuestKind: 'kills',
        sideQuestTarget: 40,
        secretAreaName: 'Cratera do Ferreiro Caído',
        secretChestsCount: 3,
        miniBossName: 'Arauto das Cinzas',
        miniBossMonsterType: 'demon',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'O ar queima os pulmões... A legião infernal já cercou as encostas do vulcão.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Espírito de Ignar (Eco)',
            role: 'Dragão Ancestral do Fogo',
            accentColor: '#F97316',
            side: 'dragon',
            text: 'Portador da Vigília... meu ovo ainda pulsa sob o covil. Não deixe os servos de Azrak quebrarem o selo!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'O primeiro cerco caiu. A entrada das Minas de Lava está à frente.',
          },
        ],
        firstClearRewards: {
          coins: 380,
          crystals: 20,
          accountXp: 240,
          heroXp: 210,
          elementalEssence: 30,
          ancestralFragments: 2,
          materials: [
            { itemId: 'drg_essence_fire', name: 'Essência de Fogo (Ignar)', qty: 1 },
            { itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 3 },
          ],
        },
        replayRewards: {
          coins: 190,
          crystals: 7,
          accountXp: 125,
          heroXp: 110,
          elementalEssence: 15,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 2 }],
        },
      },
      {
        id: 'cap2_s2',
        chapterId: 'cap_2',
        stageNumber: 2,
        name: 'Minas de Lava',
        subtitle: 'Veios de Obsidiana',
        description:
          'Localize os 3 fragmentos de obsidiana rúnica para desativar as barreiras térmicas da Fortaleza dos Demônios.',
        mapId: 'lost_volcano',
        scenarioLabel: 'Minas Profundas de Lava',
        enemyPool: ['demon', 'elemental', 'orc', 'gargoyle'],
        objectiveType: 'find_artifacts',
        objectiveLabel: 'Coletar Núcleos de Obsidiana',
        objectiveTarget: 3,
        sideQuestTitle: 'Explorar o Filão Secreto',
        sideQuestKind: 'secret_area',
        sideQuestTarget: 1,
        secretAreaName: 'Filão de Fogo Primordial',
        secretChestsCount: 4,
        miniBossName: 'Elemental da Forja Ardente',
        miniBossMonsterType: 'elemental',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Ferreiro Torin (Projeção)',
            role: 'Mestre Forjador',
            accentColor: '#FB923C',
            side: 'ally',
            text: 'Essas minas guardam o metal mais puro de Darkoria. Recupere os núcleos de obsidiana para abrir os portões da fortaleza!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Cada núcleo encontrado enfraquece a barreira infernal.',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Ferreiro Torin (Projeção)',
            role: 'Mestre Forjador',
            accentColor: '#FB923C',
            side: 'ally',
            text: 'Excelente! E não esqueça de usar esses minérios na forja antes de encarar o Guardião Infernal.',
          },
        ],
        firstClearRewards: {
          coins: 420,
          crystals: 22,
          accountXp: 270,
          heroXp: 235,
          elementalEssence: 34,
          ancestralFragments: 3,
          materials: [
            { itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 2 },
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 210,
          crystals: 8,
          accountXp: 135,
          heroXp: 120,
          elementalEssence: 16,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 1 }],
        },
      },
      {
        id: 'cap2_s3',
        chapterId: 'cap_2',
        stageNumber: 3,
        name: 'Fortaleza dos Demônios',
        subtitle: 'Bastilha de Fogo Negro',
        description:
          'Infiltre-se na fortaleza demoníaca e destrua os 4 portais de invocação antes da batalha final no Covil Flamejante.',
        mapId: 'deep_dungeon',
        scenarioLabel: 'Fortaleza dos Demônios',
        enemyPool: ['demon', 'gargoyle', 'orc', 'shadow_creature'],
        objectiveType: 'destroy_portals',
        objectiveLabel: 'Destruir Portais Demoníacos',
        objectiveTarget: 4,
        sideQuestTitle: 'Abrir 3 Baús de Obsidiana',
        sideQuestKind: 'chests',
        sideQuestTarget: 3,
        secretAreaName: 'Camara dos Pactos Antigos',
        secretChestsCount: 4,
        miniBossName: 'General Malakor',
        miniBossMonsterType: 'demon',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Quatro portais alimentam a guarda do Covil Flamejante. Hora de derrubar cada um deles!',
          },
        ],
        midDialogues: [
          {
            speaker: 'General Malakor',
            role: 'Comandante de Azrak',
            accentColor: '#EF4444',
            side: 'villain',
            text: 'Tolo! Mesmo que destrua estes portais, o Guardião Infernal incinerará seus ossos!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Os portões do Covil Flamejante estão abertos. O Ovo de Ignar está logo além.',
          },
        ],
        firstClearRewards: {
          coins: 470,
          crystals: 24,
          accountXp: 300,
          heroXp: 260,
          elementalEssence: 38,
          ancestralFragments: 3,
          materials: [
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 1 },
            { itemId: 'drg_essence_fire', name: 'Essência de Fogo (Ignar)', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 230,
          crystals: 8,
          accountXp: 150,
          heroXp: 130,
          elementalEssence: 18,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_monster_leather', name: 'Couro de Monstro', qty: 2 }],
        },
      },
      {
        id: 'cap2_s4',
        chapterId: 'cap_2',
        stageNumber: 4,
        name: 'Covil Flamejante',
        subtitle: 'Santuário de Ignar',
        description:
          'Derrote o Guardião Infernal em combate de 3 fases para resgatar o lendário Ovo de Ignar, Dragão do Fogo.',
        mapId: 'lost_volcano',
        scenarioLabel: 'Covil Flamejante de Ignar',
        enemyPool: ['demon', 'elemental', 'gargoyle', 'orc'],
        objectiveType: 'defeat_boss',
        objectiveLabel: 'Derrotar o Guardião Infernal',
        objectiveTarget: 1,
        sideQuestTitle: 'Abater 45 Lacaios Infernais',
        sideQuestKind: 'kills',
        sideQuestTarget: 45,
        secretAreaName: 'Altar Oculto de Ignar',
        secretChestsCount: 4,
        miniBossName: 'Sentinela de Magma',
        miniBossMonsterType: 'elemental',
        bossId: 'infernal_guardian',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Guardião Infernal',
            role: 'Chefe do Capítulo 2',
            accentColor: '#FB923C',
            side: 'villain',
            text: 'NENHUM MORTAL TOCARÁ NO OVO DO FOGO! AZRAK REIVINDICOU ESTA CHAMA!',
          },
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Ignar confiou esta centelha ao mundo livre. Saia do caminho!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Guardião Infernal',
            role: 'Chefe do Capítulo 2',
            accentColor: '#FB923C',
            side: 'villain',
            text: 'QUEIMEM NA FORJA ETERNA! LIBERAR NÚCLEO INCANDESCENTE!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Espírito de Ignar',
            role: 'Dragão Ancestral do Fogo',
            accentColor: '#F97316',
            side: 'dragon',
            text: 'Você provou sua coragem, Kael. Receba o Ovo de Ignar e leve nossa chama para o Vale Congelado ao norte!',
          },
        ],
        firstClearRewards: {
          coins: 680,
          crystals: 42,
          accountXp: 420,
          heroXp: 360,
          elementalEssence: 60,
          ancestralFragments: 5,
          materials: [
            { itemId: 'drg_essence_fire', name: 'Essência de Fogo (Ignar)', qty: 2 },
            { itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 1 },
          ],
          dragonEggId: 'ignar',
        },
        replayRewards: {
          coins: 310,
          crystals: 12,
          accountXp: 210,
          heroXp: 180,
          elementalEssence: 26,
          ancestralFragments: 2,
          materials: [{ itemId: 'drg_essence_fire', name: 'Essência de Fogo (Ignar)', qty: 1 }],
        },
      },
    ],
  },
  {
    id: 'cap_3',
    number: 3,
    title: 'Capítulo 3 – O Vale Congelado',
    subtitle: 'Despertar do Ovo de Glacius',
    regionLabel: 'Picos de Gelo Eterno',
    loreSummary:
      'Nas montanhas gélidas ao norte, o Rei dos Gigantes selou a entrada da Fortaleza de Gelo sob ordens de Azrak. Resgate batedores presos na neve e liberte o Ovo de Glacius.',
    mapId: 'frozen_valley',
    bossId: 'giant_king',
    dragonEggId: 'glacius',
    accentColor: '#38BDF8',
    worldMapCoords: { xPct: 24, yPct: 24 },
    milestoneReward: {
      coins: 860,
      crystals: 52,
      elementalEssence: 80,
      ancestralFragments: 6,
      label: 'Relicário Glacial (860 Ouro · 52 Cristais · 80 Essência)',
    },
    stages: [
      {
        id: 'cap3_s1',
        chapterId: 'cap_3',
        stageNumber: 1,
        name: 'Montanhas Geladas',
        subtitle: 'Tempestade no Desfiladeiro',
        description:
          'Proteja o Batedor da Vigília congelado na passagem alpina enquanto repele lobos árticos e gigantes menores.',
        mapId: 'frozen_valley',
        scenarioLabel: 'Desfiladeiro das Montanhas Geladas',
        enemyPool: ['shadow_wolf', 'skeleton', 'orc', 'elemental'],
        objectiveType: 'protect_npc',
        objectiveLabel: 'Proteger o Acampamento de Lyra',
        objectiveTarget: 1,
        sideQuestTitle: 'Abater 42 Bestas da Neve',
        sideQuestKind: 'kills',
        sideQuestTarget: 42,
        secretAreaName: 'Gruta da Fogueira Ancestral',
        secretChestsCount: 3,
        miniBossName: 'Lobo Alfa da Nevasca',
        miniBossMonsterType: 'shadow_wolf',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Batedora Lyra',
            role: 'Rastreadora de Eldoria',
            accentColor: '#34D399',
            side: 'ally',
            text: 'Kael! A nevasca isolou nossa fogueira mágica! Se ela apagar, não sobreviveremos à travessia!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Mantenham a formação ao redor da chama rúnica! Nenhuma criatura passará!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Batedora Lyra',
            role: 'Rastreadora de Eldoria',
            accentColor: '#34D399',
            side: 'ally',
            text: 'Resistimos! A trilha para a Floresta Congelada está limpa.',
          },
        ],
        firstClearRewards: {
          coins: 460,
          crystals: 24,
          accountXp: 310,
          heroXp: 270,
          elementalEssence: 40,
          ancestralFragments: 3,
          materials: [
            { itemId: 'drg_essence_ice', name: 'Essência de Gelo (Glacius)', qty: 1 },
            { itemId: 'mat_monster_leather', name: 'Couro de Monstro', qty: 3 },
          ],
        },
        replayRewards: {
          coins: 220,
          crystals: 8,
          accountXp: 155,
          heroXp: 135,
          elementalEssence: 18,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_monster_leather', name: 'Couro de Monstro', qty: 2 }],
        },
      },
      {
        id: 'cap3_s2',
        chapterId: 'cap_3',
        stageNumber: 2,
        name: 'Floresta Congelada',
        subtitle: 'Pinheiros de Cristal',
        description:
          'Resgate os exploradores petrificados pelo gelo sombrio entre os pinheiros congelados.',
        mapId: 'frozen_valley',
        scenarioLabel: 'Bosque de Cristal Eterno',
        enemyPool: ['skeleton', 'elemental', 'gargoyle', 'shadow_wolf'],
        objectiveType: 'rescue_npcs',
        objectiveLabel: 'Libertar Exploradores Presos',
        objectiveTarget: 3,
        sideQuestTitle: 'Abrir 3 Baús Glaciais',
        sideQuestKind: 'chests',
        sideQuestTarget: 3,
        secretAreaName: 'Templo Soterrado do Gelo',
        secretChestsCount: 4,
        miniBossName: 'Espectro da Geada',
        miniBossMonsterType: 'elemental',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Espírito de Glacius (Eco)',
            role: 'Dragão Ancestral do Gelo',
            accentColor: '#7DD3FC',
            side: 'dragon',
            text: 'Os guerreiros da vigília foram aprisionados no cristal. Quebre as jaulas e encontre o caminho da caverna.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'O gelo aqui tem a mesma aura corrompida de Azrak.',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Explorador Resgatado',
            role: 'Ordem da Vigília',
            accentColor: '#7DD3FC',
            side: 'ally',
            text: 'Obrigado, Kael! Os gigantes estão reunidos na Caverna dos Gigantes logo adiante.',
          },
        ],
        firstClearRewards: {
          coins: 500,
          crystals: 26,
          accountXp: 340,
          heroXp: 295,
          elementalEssence: 44,
          ancestralFragments: 3,
          materials: [
            { itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 2 },
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 240,
          crystals: 9,
          accountXp: 170,
          heroXp: 145,
          elementalEssence: 20,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 1 }],
        },
      },
      {
        id: 'cap3_s3',
        chapterId: 'cap_3',
        stageNumber: 3,
        name: 'Caverna dos Gigantes',
        subtitle: 'Câmara dos Jotuns',
        description:
          'Desvende os selos rúnicos secretos na Caverna dos Gigantes para revelar a passagem oculta rumo à Fortaleza de Gelo.',
        mapId: 'abyssal_cavern',
        scenarioLabel: 'Caverna dos Gigantes',
        enemyPool: ['orc', 'gargoyle', 'elemental', 'skeleton'],
        objectiveType: 'explore_secret',
        objectiveLabel: 'Ativar Selos da Passagem Secreta',
        objectiveTarget: 3,
        sideQuestTitle: 'Descobrir o Santuário dos Jotuns',
        sideQuestKind: 'secret_area',
        sideQuestTarget: 1,
        secretAreaName: 'Salão Secreto dos Jotuns',
        secretChestsCount: 4,
        miniBossName: 'Colosso Batedor de Gelo',
        miniBossMonsterType: 'orc',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Estes corredores foram esculpidos por gigantes milenares. Precisamos decifrar os três selos da parede norte.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Rei dos Gigantes (Eco)',
            role: 'Chefe do Capítulo 3',
            accentColor: '#7DD3FC',
            side: 'villain',
            text: 'Pequenos insetos invadindo minha caverna... Venham até a Fortaleza de Gelo e sintam o peso do meu martelo!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'O portão oculto cedeu! Vamos enfrentar o Rei dos Gigantes.',
          },
        ],
        firstClearRewards: {
          coins: 550,
          crystals: 28,
          accountXp: 370,
          heroXp: 320,
          elementalEssence: 48,
          ancestralFragments: 4,
          materials: [
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 1 },
            { itemId: 'drg_essence_ice', name: 'Essência de Gelo (Glacius)', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 265,
          crystals: 10,
          accountXp: 185,
          heroXp: 160,
          elementalEssence: 22,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 2 }],
        },
      },
      {
        id: 'cap3_s4',
        chapterId: 'cap_3',
        stageNumber: 4,
        name: 'Fortaleza de Gelo',
        subtitle: 'Trono do Rei dos Gigantes',
        description:
          'Confronte o imponente Rei dos Gigantes na cidadela congelada e recupere o Ovo de Glacius.',
        mapId: 'frozen_valley',
        scenarioLabel: 'Cidadela da Fortaleza de Gelo',
        enemyPool: ['orc', 'elemental', 'gargoyle', 'shadow_wolf'],
        objectiveType: 'defeat_boss',
        objectiveLabel: 'Derrotar o Rei dos Gigantes',
        objectiveTarget: 1,
        sideQuestTitle: 'Abrir 3 Baús da Cidadela',
        sideQuestKind: 'chests',
        sideQuestTarget: 3,
        secretAreaName: 'Cripta Congelada de Glacius',
        secretChestsCount: 4,
        miniBossName: 'Guarda Real Jotun',
        miniBossMonsterType: 'gargoyle',
        bossId: 'giant_king',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Rei dos Gigantes',
            role: 'Chefe do Capítulo 3',
            accentColor: '#7DD3FC',
            side: 'villain',
            text: 'POR ORDEM DE AZRAK, O INVERNO ETERNO SEPULTARÁ TODOS OS SEUS DRAGÕES!',
          },
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Seu reino de gelo termina agora, gigante!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Rei dos Gigantes',
            role: 'Chefe do Capítulo 3',
            accentColor: '#7DD3FC',
            side: 'villain',
            text: 'QUE A NEVASCA DESPEDAÇE SUA ARMADURA!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Espírito de Glacius',
            role: 'Dragão Ancestral do Gelo',
            accentColor: '#7DD3FC',
            side: 'dragon',
            text: 'A fortaleza está livre. O Ovo de Glacius é seu! Mas temo pelas sombras que crescem na Floresta Sombria — Noxar corre perigo.',
          },
        ],
        firstClearRewards: {
          coins: 780,
          crystals: 48,
          accountXp: 480,
          heroXp: 410,
          elementalEssence: 70,
          ancestralFragments: 5,
          materials: [
            { itemId: 'drg_essence_ice', name: 'Essência de Gelo (Glacius)', qty: 2 },
            { itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 1 },
          ],
          dragonEggId: 'glacius',
        },
        replayRewards: {
          coins: 350,
          crystals: 14,
          accountXp: 240,
          heroXp: 200,
          elementalEssence: 30,
          ancestralFragments: 2,
          materials: [{ itemId: 'drg_essence_ice', name: 'Essência de Gelo (Glacius)', qty: 1 }],
        },
      },
    ],
  },
  {
    id: 'cap_4',
    number: 4,
    title: 'Capítulo 4 – A Floresta Sombria',
    subtitle: 'Despertar do Ovo de Noxar',
    regionLabel: 'Domínios do Crepúsculo',
    loreSummary:
      'Uma névoa devoradora encobriu o Bosque Amaldiçoado e transformou antigos vilarejos em terras fantasmas. Kael enfrenta o Senhor das Almas para salvar o Ovo de Noxar.',
    mapId: 'shadow_forest',
    bossId: 'soul_lord',
    dragonEggId: 'noxar',
    accentColor: '#A855F7',
    worldMapCoords: { xPct: 50, yPct: 30 },
    milestoneReward: {
      coins: 1020,
      crystals: 60,
      elementalEssence: 95,
      ancestralFragments: 7,
      label: 'Relicário das Sombras (1020 Ouro · 60 Cristais · 95 Essência)',
    },
    stages: [
      {
        id: 'cap4_s1',
        chapterId: 'cap_4',
        stageNumber: 1,
        name: 'Bosque Amaldiçoado',
        subtitle: 'Sussurros na Névoa',
        description:
          'Atravesse o bosque envolto em maldição destruindo os altares de névoa sombria.',
        mapId: 'shadow_forest',
        scenarioLabel: 'Bosque Amaldiçoado',
        enemyPool: ['shadow_creature', 'shadow_wolf', 'giant_spider', 'zombie'],
        objectiveType: 'destroy_portals',
        objectiveLabel: 'Purificar Altares da Maldição',
        objectiveTarget: 3,
        sideQuestTitle: 'Abater 46 Criaturas Sombrias',
        sideQuestKind: 'kills',
        sideQuestTarget: 46,
        secretAreaName: 'Sepultura do Caçador Perdido',
        secretChestsCount: 3,
        miniBossName: 'Predador do Véu',
        miniBossMonsterType: 'shadow_creature',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Morvan (Visão Arcana)',
            role: 'Mago das Sombras',
            accentColor: '#C084FC',
            side: 'ally',
            text: 'Sinto a assinatura de magia proibida neste bosque. O Senhor das Almas está sugando espíritos para alimentar Azrak.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Cada altar purificado dissipa a névoa venenosa.',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Morvan (Visão Arcana)',
            role: 'Mago das Sombras',
            accentColor: '#C084FC',
            side: 'ally',
            text: 'Adiante está a Aldeia Fantasma. Cuidado — nem todas as sombras ali são ilusões.',
          },
        ],
        firstClearRewards: {
          coins: 560,
          crystals: 28,
          accountXp: 380,
          heroXp: 330,
          elementalEssence: 50,
          ancestralFragments: 3,
          materials: [
            { itemId: 'drg_essence_shadow', name: 'Essência das Sombras (Noxar)', qty: 1 },
            { itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 2 },
          ],
        },
        replayRewards: {
          coins: 270,
          crystals: 10,
          accountXp: 185,
          heroXp: 160,
          elementalEssence: 22,
          ancestralFragments: 1,
          materials: [{ itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 1 }],
        },
      },
      {
        id: 'cap4_s2',
        chapterId: 'cap_4',
        stageNumber: 2,
        name: 'Aldeia Fantasma',
        subtitle: 'Memórias Abandonadas',
        description:
          'Recupere 3 lanternas espirituais nas ruínas da Aldeia Fantasma para revelar o selo das Catacumbas Antigas.',
        mapId: 'eldoria_ruins',
        scenarioLabel: 'Ruínas da Aldeia Fantasma',
        enemyPool: ['zombie', 'skeleton', 'shadow_creature', 'gargoyle'],
        objectiveType: 'find_artifacts',
        objectiveLabel: 'Recuperar Lanternas Espirituais',
        objectiveTarget: 3,
        sideQuestTitle: 'Abrir 3 Baús Assombrados',
        sideQuestKind: 'chests',
        sideQuestTarget: 3,
        secretAreaName: 'Capela do Sinos Silenciosos',
        secretChestsCount: 4,
        miniBossName: 'Espectro da Capela',
        miniBossMonsterType: 'shadow_creature',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Ninguém restou aqui... apenas ecos presos entre as pedras.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Voz de Azrak (Eco)',
            role: 'O Devorador de Almas',
            accentColor: '#F43F5E',
            side: 'villain',
            text: 'Veja o destino de quem desafia a escuridão, Kael. Todas as almas pertencem ao meu abismo!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'As lanternas abriram a descida para as Catacumbas Antigas.',
          },
        ],
        firstClearRewards: {
          coins: 600,
          crystals: 30,
          accountXp: 410,
          heroXp: 355,
          elementalEssence: 54,
          ancestralFragments: 4,
          materials: [
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 1 },
            { itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 4 },
          ],
        },
        replayRewards: {
          coins: 290,
          crystals: 10,
          accountXp: 200,
          heroXp: 170,
          elementalEssence: 24,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 2 }],
        },
      },
      {
        id: 'cap4_s3',
        chapterId: 'cap_4',
        stageNumber: 3,
        name: 'Catacumbas Antigas',
        subtitle: 'Cripta dos Reis Caídos',
        description:
          'Resista às ondas de mortos-vivos nas catacumbas e abra o caminho secreto para o Santuário das Sombras.',
        mapId: 'deep_dungeon',
        scenarioLabel: 'Catacumbas Antigas',
        enemyPool: ['skeleton', 'zombie', 'shadow_creature', 'demon'],
        objectiveType: 'survive_waves',
        objectiveLabel: 'Purificar Ondas das Catacumbas',
        objectiveTarget: 4,
        sideQuestTitle: 'Descobrir o Ossário Proibido',
        sideQuestKind: 'secret_area',
        sideQuestTarget: 1,
        secretAreaName: 'Ossário Real Esquecido',
        secretChestsCount: 4,
        miniBossName: 'Guardião Necrótico',
        miniBossMonsterType: 'skeleton',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Espírito de Noxar (Eco)',
            role: 'Dragão Ancestral das Sombras',
            accentColor: '#C084FC',
            side: 'dragon',
            text: 'Nem toda sombra é maligna, guerreiro. O Senhor das Almas usurpou minha cripta — liberte meu ovo no santuário!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Ondas intermináveis de esqueletos! Segurem o corredor!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Espírito de Noxar (Eco)',
            role: 'Dragão Ancestral das Sombras',
            accentColor: '#C084FC',
            side: 'dragon',
            text: 'O santuário está logo atrás do último selo. Prepare-se para a colheita do Senhor das Almas.',
          },
        ],
        firstClearRewards: {
          coins: 650,
          crystals: 32,
          accountXp: 440,
          heroXp: 380,
          elementalEssence: 58,
          ancestralFragments: 4,
          materials: [
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 1 },
            { itemId: 'drg_essence_shadow', name: 'Essência das Sombras (Noxar)', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 315,
          crystals: 11,
          accountXp: 215,
          heroXp: 185,
          elementalEssence: 26,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 1 }],
        },
      },
      {
        id: 'cap4_s4',
        chapterId: 'cap_4',
        stageNumber: 4,
        name: 'Santuário das Sombras',
        subtitle: 'Trono do Senhor das Almas',
        description:
          'Enfrente o Senhor das Almas em seu altar espectral e liberte o Ovo de Noxar.',
        mapId: 'shadow_forest',
        scenarioLabel: 'Santuário das Sombras',
        enemyPool: ['shadow_creature', 'skeleton', 'demon', 'gargoyle'],
        objectiveType: 'defeat_boss',
        objectiveLabel: 'Derrotar o Senhor das Almas',
        objectiveTarget: 1,
        sideQuestTitle: 'Abater 50 Servos Espectrais',
        sideQuestKind: 'kills',
        sideQuestTarget: 50,
        secretAreaName: 'Altar Oculto do Eclipse',
        secretChestsCount: 4,
        miniBossName: 'Sumo Acólito das Sombras',
        miniBossMonsterType: 'shadow_creature',
        bossId: 'soul_lord',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Senhor das Almas',
            role: 'Chefe do Capítulo 4',
            accentColor: '#C084FC',
            side: 'villain',
            text: 'Sua alma brilha com determinação, Kael. Será um banquete digno do Mestre Azrak!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Senhor das Almas',
            role: 'Chefe do Capítulo 4',
            accentColor: '#C084FC',
            side: 'villain',
            text: 'ERGUAM-SE, CONDENADOS! CONTEMPLEM O ECLIPSE DA MORTE!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Espírito de Noxar',
            role: 'Dragão Ancestral das Sombras',
            accentColor: '#C084FC',
            side: 'dragon',
            text: 'Você domou o crepúsculo e recuperou o Ovo de Noxar. Três dragões respondem ao seu chamado... siga para a Floresta Ancestral de Sylvara!',
          },
        ],
        firstClearRewards: {
          coins: 900,
          crystals: 54,
          accountXp: 550,
          heroXp: 470,
          elementalEssence: 82,
          ancestralFragments: 6,
          materials: [
            { itemId: 'drg_essence_shadow', name: 'Essência das Sombras (Noxar)', qty: 2 },
            { itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 1 },
          ],
          dragonEggId: 'noxar',
        },
        replayRewards: {
          coins: 400,
          crystals: 15,
          accountXp: 270,
          heroXp: 230,
          elementalEssence: 34,
          ancestralFragments: 2,
          materials: [
            { itemId: 'drg_essence_shadow', name: 'Essência das Sombras (Noxar)', qty: 1 },
          ],
        },
      },
    ],
  },
  {
    id: 'cap_5',
    number: 5,
    title: 'Capítulo 5 – A Floresta Ancestral',
    subtitle: 'Despertar do Ovo de Sylvara',
    regionLabel: 'Santuário Vivo de Gaia',
    loreSummary:
      'As raízes milenares que sustentam o mundo foram envenenadas pelo miasma de Azrak. Kael deve purificar o Jardim Proibido e vencer o Colosso Ancestral para salvar o Ovo de Sylvara.',
    mapId: 'ancestral_forest',
    bossId: 'ancient_colossus',
    dragonEggId: 'sylvara',
    accentColor: '#10B981',
    worldMapCoords: { xPct: 68, yPct: 62 },
    milestoneReward: {
      coins: 1180,
      crystals: 68,
      elementalEssence: 110,
      ancestralFragments: 8,
      label: 'Essência da Árvore-Mãe (1180 Ouro · 68 Cristais · 110 Essência)',
    },
    stages: [
      {
        id: 'cap5_s1',
        chapterId: 'cap_5',
        stageNumber: 1,
        name: 'Jardim Proibido',
        subtitle: 'Esporos Corrompidos',
        description:
          'Desvende a passagem secreta do Jardim Proibido coletando os brotos sagrados intocados pela corrupção.',
        mapId: 'ancestral_forest',
        scenarioLabel: 'Jardim Proibido de Sylvara',
        enemyPool: ['giant_spider', 'goblin', 'orc', 'elemental'],
        objectiveType: 'explore_secret',
        objectiveLabel: 'Ativar Brotos da Árvore-Mãe',
        objectiveTarget: 3,
        sideQuestTitle: 'Abrir 3 Baús Botânicos',
        sideQuestKind: 'chests',
        sideQuestTarget: 3,
        secretAreaName: 'Estufa Oculta dos Druidas',
        secretChestsCount: 4,
        miniBossName: 'Aranha Esmeralda Mutante',
        miniBossMonsterType: 'giant_spider',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Druida Eldrin',
            role: 'Guardião da Mata',
            accentColor: '#34D399',
            side: 'ally',
            text: 'A seiva da floresta está apodrecendo! Ative os três brotos puros para abrirmos passagem até as Ruínas Vivas.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'A própria floresta reage ao poder dos dragões que já recuperamos.',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Druida Eldrin',
            role: 'Guardião da Mata',
            accentColor: '#34D399',
            side: 'ally',
            text: 'Maravilha! Siga pela ponte de raízes rumo às Ruínas Vivas.',
          },
        ],
        firstClearRewards: {
          coins: 680,
          crystals: 32,
          accountXp: 460,
          heroXp: 395,
          elementalEssence: 62,
          ancestralFragments: 4,
          materials: [
            { itemId: 'drg_essence_nature', name: 'Essência da Natureza (Sylvara)', qty: 1 },
            { itemId: 'mat_monster_leather', name: 'Couro de Monstro', qty: 4 },
          ],
        },
        replayRewards: {
          coins: 330,
          crystals: 11,
          accountXp: 225,
          heroXp: 195,
          elementalEssence: 28,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_monster_leather', name: 'Couro de Monstro', qty: 2 }],
        },
      },
      {
        id: 'cap5_s2',
        chapterId: 'cap_5',
        stageNumber: 2,
        name: 'Ruínas Vivas',
        subtitle: 'Cipós e Templos Esquecidos',
        description:
          'Resgate os druidas aprisionados entre pilares ancestrais cobertos por cipós vivos.',
        mapId: 'eldoria_ruins',
        scenarioLabel: 'Ruínas Vivas',
        enemyPool: ['orc', 'giant_spider', 'elemental', 'shadow_wolf'],
        objectiveType: 'rescue_npcs',
        objectiveLabel: 'Resgatar Druidas Prisioneiros',
        objectiveTarget: 3,
        sideQuestTitle: 'Abater 52 Feras Corrompidas',
        sideQuestKind: 'kills',
        sideQuestTarget: 52,
        secretAreaName: 'Jardim Suspenso dos Sábios',
        secretChestsCount: 4,
        miniBossName: 'Bruto Silvestre',
        miniBossMonsterType: 'orc',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Druida Eldrin',
            role: 'Guardião da Mata',
            accentColor: '#34D399',
            side: 'ally',
            text: 'Nossos irmãos ficaram presos quando o Colosso Ancestral despertou furioso!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Os últimos druidas estão perto das raízes principais. Aguentem firme!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Druida Eldrin',
            role: 'Guardião da Mata',
            accentColor: '#34D399',
            side: 'ally',
            text: 'Com o círculo druídico unido, podemos descer até as Raízes do Mundo.',
          },
        ],
        firstClearRewards: {
          coins: 720,
          crystals: 34,
          accountXp: 490,
          heroXp: 425,
          elementalEssence: 66,
          ancestralFragments: 4,
          materials: [
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 1 },
            { itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 2 },
          ],
        },
        replayRewards: {
          coins: 350,
          crystals: 12,
          accountXp: 240,
          heroXp: 210,
          elementalEssence: 30,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 1 }],
        },
      },
      {
        id: 'cap5_s3',
        chapterId: 'cap_5',
        stageNumber: 3,
        name: 'Raízes do Mundo',
        subtitle: 'Coração Subterrâneo',
        description:
          'Proteja a Árvore-Mãe nas Raízes do Mundo enquanto ondas de monstros tentam corromper sua seiva.',
        mapId: 'ancestral_forest',
        scenarioLabel: 'Raízes do Mundo',
        enemyPool: ['elemental', 'orc', 'shadow_creature', 'giant_spider'],
        objectiveType: 'protect_npc',
        objectiveLabel: 'Defender a Nascente da Árvore-Mãe',
        objectiveTarget: 1,
        sideQuestTitle: 'Descobrir a Gruta da Seiva Pura',
        sideQuestKind: 'secret_area',
        sideQuestTarget: 1,
        secretAreaName: 'Gruta da Seiva Pura',
        secretChestsCount: 4,
        miniBossName: 'Espírito Venenoso da Raiz',
        miniBossMonsterType: 'elemental',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Espírito de Sylvara (Eco)',
            role: 'Dragão Ancestral da Natureza',
            accentColor: '#34D399',
            side: 'dragon',
            text: 'Se a nascente das raízes morrer, toda a floresta perecerá. Proteja o coração vivo até o ritual terminar!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Não deixem essas abominações tocarem a nascente!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Espírito de Sylvara (Eco)',
            role: 'Dragão Ancestral da Natureza',
            accentColor: '#34D399',
            side: 'dragon',
            text: 'A seiva voltou a fluir! Resta apenas purificar o Colosso Ancestral no Coração da Floresta.',
          },
        ],
        firstClearRewards: {
          coins: 770,
          crystals: 36,
          accountXp: 530,
          heroXp: 460,
          elementalEssence: 72,
          ancestralFragments: 5,
          materials: [
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 1 },
            { itemId: 'drg_essence_nature', name: 'Essência da Natureza (Sylvara)', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 375,
          crystals: 12,
          accountXp: 260,
          heroXp: 225,
          elementalEssence: 32,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 3 }],
        },
      },
      {
        id: 'cap5_s4',
        chapterId: 'cap_5',
        stageNumber: 4,
        name: 'Coração da Floresta',
        subtitle: 'Duelo Contra o Colosso Ancestral',
        description:
          'Enfrente o colossal titã de pedra e raízes corrompidas no Coração da Floresta para despertar o Ovo de Sylvara.',
        mapId: 'ancestral_forest',
        scenarioLabel: 'Coração da Floresta',
        enemyPool: ['orc', 'giant_spider', 'elemental', 'shadow_creature'],
        objectiveType: 'defeat_boss',
        objectiveLabel: 'Derrotar o Colosso Ancestral',
        objectiveTarget: 1,
        sideQuestTitle: 'Abrir 3 Baús Ancestrais',
        sideQuestKind: 'chests',
        sideQuestTarget: 3,
        secretAreaName: 'Berço Esmeralda de Sylvara',
        secretChestsCount: 4,
        miniBossName: 'Sentinela de Musgo Negro',
        miniBossMonsterType: 'orc',
        bossId: 'ancient_colossus',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Colosso Ancestral',
            role: 'Chefe do Capítulo 5',
            accentColor: '#34D399',
            side: 'villain',
            text: 'INTRUSOS... A TERRA NÃO PERTENCE MAIS À LUZ. AZRAK ENVENENOU MINHAS RAÍZES!',
          },
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Então vou libertar você dessa corrupção com a própria lâmina!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Colosso Ancestral',
            role: 'Chefe do Capítulo 5',
            accentColor: '#34D399',
            side: 'villain',
            text: 'SINTAM A FÚRIA PRIMORDIAL DA FLORESTA!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Espírito de Sylvara',
            role: 'Dragão Ancestral da Natureza',
            accentColor: '#34D399',
            side: 'dragon',
            text: 'A mata respira em paz e o Ovo de Sylvara agora é seu. Olhe para o alto, Kael: as nuvens se abrem para o Templo Celestial de Aetherion.',
          },
        ],
        firstClearRewards: {
          coins: 1050,
          crystals: 62,
          accountXp: 640,
          heroXp: 540,
          elementalEssence: 96,
          ancestralFragments: 7,
          materials: [
            { itemId: 'drg_essence_nature', name: 'Essência da Natureza (Sylvara)', qty: 2 },
            { itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 1 },
          ],
          dragonEggId: 'sylvara',
        },
        replayRewards: {
          coins: 460,
          crystals: 16,
          accountXp: 310,
          heroXp: 265,
          elementalEssence: 40,
          ancestralFragments: 3,
          materials: [
            { itemId: 'drg_essence_nature', name: 'Essência da Natureza (Sylvara)', qty: 1 },
          ],
        },
      },
    ],
  },
  {
    id: 'cap_6',
    number: 6,
    title: 'Capítulo 6 – O Templo Celestial',
    subtitle: 'Despertar do Ovo de Aetherion',
    regionLabel: 'Pináculos Dourados',
    loreSummary:
      'Acima das tempestades flutuam as ruínas douradas do Templo Celestial. Um Anjo Caído corrompido por Azrak vigia o último dos cinco ovos ancestrais: o Ovo de Aetherion.',
    mapId: 'celestial_temple',
    bossId: 'fallen_angel',
    dragonEggId: 'aetherion',
    accentColor: '#FBBF24',
    worldMapCoords: { xPct: 78, yPct: 30 },
    milestoneReward: {
      coins: 1450,
      crystals: 82,
      elementalEssence: 135,
      ancestralFragments: 9,
      label: 'Relicário Solar (1450 Ouro · 82 Cristais · 135 Essência)',
    },
    stages: [
      {
        id: 'cap6_s1',
        chapterId: 'cap_6',
        stageNumber: 1,
        name: 'Caminho das Nuvens',
        subtitle: 'Escadaria dos Ventos',
        description:
          'Suba pelas pontes celestiais enfrentando gárgulas aladas e elementais enquanto destrói as fendas que bloqueiam as nuvens.',
        mapId: 'celestial_temple',
        scenarioLabel: 'Caminho das Nuvens',
        enemyPool: ['gargoyle', 'elemental', 'demon', 'shadow_creature'],
        objectiveType: 'destroy_portals',
        objectiveLabel: 'Selar Fendas Celestiais',
        objectiveTarget: 4,
        sideQuestTitle: 'Abater 58 Guardiões Corrompidos',
        sideQuestKind: 'kills',
        sideQuestTarget: 58,
        secretAreaName: 'Mirante da Aurora Perdida',
        secretChestsCount: 4,
        miniBossName: 'Arconte dos Ventos Negros',
        miniBossMonsterType: 'gargoyle',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Theron (Voz da Ordem)',
            role: 'Paladino da Luz',
            accentColor: '#FDE047',
            side: 'ally',
            text: 'Kael, nunca antes um mortal subiu tão alto! Destrua as fendas que Azrak abriu nos céus.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Quase lá... as ilhas flutuantes brilham logo acima da tempestade!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Theron (Voz da Ordem)',
            role: 'Paladino da Luz',
            accentColor: '#FDE047',
            side: 'ally',
            text: 'As pontes etéreas voltaram a se unir. Avance pelas Ilhas Flutuantes!',
          },
        ],
        firstClearRewards: {
          coins: 820,
          crystals: 38,
          accountXp: 560,
          heroXp: 480,
          elementalEssence: 75,
          ancestralFragments: 5,
          materials: [
            { itemId: 'drg_essence_light', name: 'Essência da Luz (Aetherion)', qty: 1 },
            { itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 3 },
          ],
        },
        replayRewards: {
          coins: 390,
          crystals: 13,
          accountXp: 270,
          heroXp: 235,
          elementalEssence: 34,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 1 }],
        },
      },
      {
        id: 'cap6_s2',
        chapterId: 'cap_6',
        stageNumber: 2,
        name: 'Ilhas Flutuantes',
        subtitle: 'Arquipélago Etéreo',
        description:
          'Recupere os 3 fragmentos da Coroa Solar dispersos entre as ilhas flutuantes.',
        mapId: 'celestial_temple',
        scenarioLabel: 'Ilhas Flutuantes',
        enemyPool: ['elemental', 'gargoyle', 'skeleton', 'shadow_creature'],
        objectiveType: 'find_artifacts',
        objectiveLabel: 'Reunir Fragmentos Solares',
        objectiveTarget: 3,
        sideQuestTitle: 'Abrir 3 Baús Dourados',
        sideQuestKind: 'chests',
        sideQuestTarget: 3,
        secretAreaName: 'Ilha Secreta dos Querubins',
        secretChestsCount: 4,
        miniBossName: 'Sentinela de Luz Partida',
        miniBossMonsterType: 'elemental',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Espírito de Aetherion (Eco)',
            role: 'Dragão Ancestral da Luz',
            accentColor: '#FDE047',
            side: 'dragon',
            text: 'Os antigos pilares foram despedaçados. Reúna os fragmentos solares para entrar no Templo dos Antigos.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'A energia da luz aquece minha lâmina mesmo diante do abismo.',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Espírito de Aetherion (Eco)',
            role: 'Dragão Ancestral da Luz',
            accentColor: '#FDE047',
            side: 'dragon',
            text: 'Os portões do Templo dos Antigos reconhecem sua honra.',
          },
        ],
        firstClearRewards: {
          coins: 880,
          crystals: 42,
          accountXp: 600,
          heroXp: 515,
          elementalEssence: 82,
          ancestralFragments: 5,
          materials: [
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 2 },
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 420,
          crystals: 14,
          accountXp: 290,
          heroXp: 250,
          elementalEssence: 36,
          ancestralFragments: 2,
          materials: [{ itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 1 }],
        },
      },
      {
        id: 'cap6_s3',
        chapterId: 'cap_6',
        stageNumber: 3,
        name: 'Templo dos Antigos',
        subtitle: 'Nave dos Profetas',
        description:
          'Resista às legiões celestiais corrompidas enquanto destranca a câmara oculta do Trono Celestial.',
        mapId: 'celestial_temple',
        scenarioLabel: 'Nave do Templo dos Antigos',
        enemyPool: ['gargoyle', 'demon', 'elemental', 'shadow_creature'],
        objectiveType: 'survive_waves',
        objectiveLabel: 'Superar Provações do Templo',
        objectiveTarget: 4,
        sideQuestTitle: 'Explorar o Relicário Oculto',
        sideQuestKind: 'secret_area',
        sideQuestTarget: 1,
        secretAreaName: 'Relicário Secreto dos Antigos',
        secretChestsCount: 4,
        miniBossName: 'Campeão Caído da Aurora',
        miniBossMonsterType: 'demon',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Anjo Caído (Eco)',
            role: 'Chefe do Capítulo 6',
            accentColor: '#FDE047',
            side: 'villain',
            text: 'Os deuses abandonaram Darkoria. Apenas Azrak compreende o poder eterno!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Você traiu o próprio juramento! Vamos purificar este templo!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'As portas douradas do Trono Celestial abriram. O quinto ovo está logo ali!',
          },
        ],
        firstClearRewards: {
          coins: 940,
          crystals: 44,
          accountXp: 640,
          heroXp: 550,
          elementalEssence: 88,
          ancestralFragments: 6,
          materials: [
            { itemId: 'drg_essence_light', name: 'Essência da Luz (Aetherion)', qty: 1 },
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 450,
          crystals: 15,
          accountXp: 310,
          heroXp: 265,
          elementalEssence: 38,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 3 }],
        },
      },
      {
        id: 'cap6_s4',
        chapterId: 'cap_6',
        stageNumber: 4,
        name: 'Trono Celestial',
        subtitle: 'Julgamento do Anjo Caído',
        description:
          'Derrote o Anjo Caído no Trono Celestial para conquistar o quinto e último Ovo Ancestral: o Ovo de Aetherion.',
        mapId: 'celestial_temple',
        scenarioLabel: 'Trono Celestial de Aetherion',
        enemyPool: ['gargoyle', 'elemental', 'demon', 'shadow_creature'],
        objectiveType: 'defeat_boss',
        objectiveLabel: 'Derrotar o Anjo Caído',
        objectiveTarget: 1,
        sideQuestTitle: 'Abater 60 Sentinelas Caídas',
        sideQuestKind: 'kills',
        sideQuestTarget: 60,
        secretAreaName: 'Santuário Secreto da Alvorada',
        secretChestsCount: 4,
        miniBossName: 'Serafim de Ferro Negro',
        miniBossMonsterType: 'gargoyle',
        bossId: 'fallen_angel',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Anjo Caído',
            role: 'Chefe do Capítulo 6',
            accentColor: '#FDE047',
            side: 'villain',
            text: 'QUATRO OVOS NÃO BASTARÃO! NESTE TRONO, MINHAS ASAS PARTIDAS SELGARÃO SEU DESTINO!',
          },
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Os Cinco Dragões lutarão juntos outra vez. Enfrente a luz verdadeira!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Anjo Caído',
            role: 'Chefe do Capítulo 6',
            accentColor: '#FDE047',
            side: 'villain',
            text: 'TESTEMUNHEM O CREPÚSCULO DIVINO! JULGAMENTO CARMESIM!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Espírito de Aetherion',
            role: 'Dragão Ancestral da Luz',
            accentColor: '#FDE047',
            side: 'dragon',
            text: 'Todos os cinco ovos foram reunidos! Mas a fenda no horizonte se rasgou... AZRAK retornou ao mundo mortal. Prepare-se para a guerra final!',
          },
        ],
        firstClearRewards: {
          coins: 1280,
          crystals: 75,
          accountXp: 760,
          heroXp: 650,
          elementalEssence: 120,
          ancestralFragments: 8,
          materials: [
            { itemId: 'drg_essence_light', name: 'Essência da Luz (Aetherion)', qty: 2 },
            { itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 2 },
          ],
          dragonEggId: 'aetherion',
        },
        replayRewards: {
          coins: 540,
          crystals: 18,
          accountXp: 360,
          heroXp: 310,
          elementalEssence: 48,
          ancestralFragments: 3,
          materials: [
            { itemId: 'drg_essence_light', name: 'Essência da Luz (Aetherion)', qty: 1 },
          ],
        },
      },
    ],
  },
  {
    id: 'cap_7',
    number: 7,
    title: 'Capítulo 7 – O Retorno de AZRAK',
    subtitle: 'Batalha Final pelo Mundo',
    regionLabel: 'Abismo das Almas',
    loreSummary:
      'Com os cinco ovos resgatados, AZRAK ergueu sua cidadela negra sobre o Reino em Ruínas para um último confronto. Kael e os aliados marcham até o Abismo das Almas para pôr fim ao Devorador de Almas.',
    mapId: 'eldoria_ruins',
    bossId: 'azrak',
    accentColor: '#F43F5E',
    worldMapCoords: { xPct: 90, yPct: 58 },
    milestoneReward: {
      coins: 2200,
      crystals: 150,
      elementalEssence: 200,
      ancestralFragments: 15,
      label: 'Glória de Darkoria (2200 Ouro · 150 Cristais · 200 Essência)',
    },
    stages: [
      {
        id: 'cap7_s1',
        chapterId: 'cap_7',
        stageNumber: 1,
        name: 'Reino em Ruínas',
        subtitle: 'Retomada da Capital',
        description:
          'Resgate os capitães da resistência espalhados pela capital destruída de Eldoria.',
        mapId: 'eldoria_ruins',
        scenarioLabel: 'Capital de Eldoria em Ruínas',
        enemyPool: ['demon', 'shadow_creature', 'orc', 'gargoyle'],
        objectiveType: 'rescue_npcs',
        objectiveLabel: 'Resgatar Capitães da Resistência',
        objectiveTarget: 3,
        sideQuestTitle: 'Abrir 4 Baús da Capital',
        sideQuestKind: 'chests',
        sideQuestTarget: 4,
        secretAreaName: 'Cofre Real Subterrâneo',
        secretChestsCount: 4,
        miniBossName: 'Executor de Eldoria',
        miniBossMonsterType: 'demon',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Ancião Aldric',
            role: 'Guardião da Vila',
            accentColor: '#FBBF24',
            side: 'ally',
            text: 'Kael, você voltou com o poder dos cinco dragões! Nossos capitães ainda resistem nas ruínas da cidadela!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Resistam! Hoje retomamos Darkoria das garras de Azrak!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Capitão Varen',
            role: 'Resistência de Eldoria',
            accentColor: '#38BDF8',
            side: 'ally',
            text: 'A vanguarda foi reunida! Mas o Exército das Trevas avança pela planície aberta.',
          },
        ],
        firstClearRewards: {
          coins: 1020,
          crystals: 48,
          accountXp: 680,
          heroXp: 580,
          elementalEssence: 95,
          ancestralFragments: 6,
          materials: [
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 2 },
            { itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 5 },
          ],
        },
        replayRewards: {
          coins: 480,
          crystals: 16,
          accountXp: 330,
          heroXp: 280,
          elementalEssence: 42,
          ancestralFragments: 2,
          materials: [{ itemId: 'mat_dark_ore', name: 'Minério Sombrio', qty: 3 }],
        },
      },
      {
        id: 'cap7_s2',
        chapterId: 'cap_7',
        stageNumber: 2,
        name: 'Exército das Trevas',
        subtitle: 'Maré do Abismo',
        description:
          'Destrua os 4 grandes portais de invasão abissal antes que a horda infinita esmague a linha de frente.',
        mapId: 'shadow_forest',
        scenarioLabel: 'Campo do Exército das Trevas',
        enemyPool: ['demon', 'shadow_creature', 'elemental', 'orc'],
        objectiveType: 'destroy_portals',
        objectiveLabel: 'Destruir Portais do Exército Negro',
        objectiveTarget: 4,
        sideQuestTitle: 'Abater 68 Soldados Abissais',
        sideQuestKind: 'kills',
        sideQuestTarget: 68,
        secretAreaName: 'Arsenal Sombrio da Legião',
        secretChestsCount: 4,
        miniBossName: 'Marechal Abissal Vex',
        miniBossMonsterType: 'shadow_creature',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'AZRAK (Projeção)',
            role: 'O Devorador de Almas',
            accentColor: '#F43F5E',
            side: 'villain',
            text: 'Admiro sua persistência, Kael. Mas um exército infinito espera por você às portas da minha fortaleza.',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Os dragões estão conosco! Derrubem cada portal de invocação!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Batedora Lyra',
            role: 'Rastreadora de Eldoria',
            accentColor: '#34D399',
            side: 'ally',
            text: 'A linha abissal ruiu! A Fortaleza de AZRAK está logo à frente.',
          },
        ],
        firstClearRewards: {
          coins: 1120,
          crystals: 52,
          accountXp: 740,
          heroXp: 630,
          elementalEssence: 105,
          ancestralFragments: 7,
          materials: [
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 2 },
            { itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 3 },
          ],
        },
        replayRewards: {
          coins: 520,
          crystals: 18,
          accountXp: 360,
          heroXp: 305,
          elementalEssence: 46,
          ancestralFragments: 3,
          materials: [{ itemId: 'mat_magic_crystal', name: 'Cristal Mágico Bruto', qty: 2 }],
        },
      },
      {
        id: 'cap7_s3',
        chapterId: 'cap_7',
        stageNumber: 3,
        name: 'Fortaleza de AZRAK',
        subtitle: 'Bastilha do Devorador',
        description:
          'Atravesse os bastiões da Fortaleza de AZRAK, proteja o Selo de Convergência Dracônica e abra a fenda do Abismo das Almas.',
        mapId: 'deep_dungeon',
        scenarioLabel: 'Fortaleza de AZRAK',
        enemyPool: ['demon', 'shadow_creature', 'gargoyle', 'elemental'],
        objectiveType: 'protect_npc',
        objectiveLabel: 'Proteger o Selo Dracônico de Convergência',
        objectiveTarget: 1,
        sideQuestTitle: 'Descobrir a Sala do Trono Falso',
        sideQuestKind: 'secret_area',
        sideQuestTarget: 1,
        secretAreaName: 'Câmara Oculta da Forja Negra',
        secretChestsCount: 4,
        miniBossName: 'Guarda Pessoal de Azrak',
        miniBossMonsterType: 'demon',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'Morvan',
            role: 'Mago das Sombras',
            accentColor: '#C084FC',
            side: 'ally',
            text: 'O Selo de Convergência canaliza os cinco elementos para romper o escudo de Azrak. Defenda-o até o carregamento final!',
          },
        ],
        midDialogues: [
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Falta pouco! Segurem todas as hordas longe do altar!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Morvan',
            role: 'Mago das Sombras',
            accentColor: '#C084FC',
            side: 'ally',
            text: 'O selo está carregado! O portal direto ao Abismo das Almas se abriu. Vá e acabe com AZRAK!',
          },
        ],
        firstClearRewards: {
          coins: 1240,
          crystals: 60,
          accountXp: 820,
          heroXp: 700,
          elementalEssence: 115,
          ancestralFragments: 8,
          materials: [
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 2 },
            { itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 1 },
          ],
        },
        replayRewards: {
          coins: 560,
          crystals: 20,
          accountXp: 390,
          heroXp: 335,
          elementalEssence: 50,
          ancestralFragments: 3,
          materials: [{ itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 1 }],
        },
      },
      {
        id: 'cap7_s4',
        chapterId: 'cap_7',
        stageNumber: 4,
        name: 'Abismo das Almas',
        subtitle: 'Confronto Supremo: AZRAK',
        description:
          'O duelo final pelo destino de DARKORIA. Derrote AZRAK, o Devorador de Almas, em suas três formas e desbloqueie a Dificuldade Pesadelo.',
        mapId: 'abyssal_cavern',
        scenarioLabel: 'Abismo das Almas (Coração de Azrak)',
        enemyPool: ['demon', 'shadow_creature', 'elemental', 'gargoyle'],
        objectiveType: 'defeat_boss',
        objectiveLabel: 'Derrotar o Chefe Final: AZRAK',
        objectiveTarget: 1,
        sideQuestTitle: 'Abater 75 Devorados do Abismo',
        sideQuestKind: 'kills',
        sideQuestTarget: 75,
        secretAreaName: 'Santuário Secreto dos Cinco Dragões',
        secretChestsCount: 5,
        miniBossName: 'Arauto Supremo de Azrak',
        miniBossMonsterType: 'shadow_creature',
        bossId: 'azrak',
        durationSec: 600,
        coopCompatible: true,
        maxCoopPlayers: 4,
        introDialogues: [
          {
            speaker: 'AZRAK',
            role: 'O Devorador de Almas',
            accentColor: '#F43F5E',
            side: 'villain',
            text: 'ENTÃO O CAMPEÃO DOS CINCO DRAGÕES CHEGOU! TODO O PODER DE IGNAR, GLACIUS, NOXAR, SYLVARA E AETHERION SERÁ MEU!',
          },
          {
            speaker: 'Kael',
            role: 'Guerreiro da Vigília',
            accentColor: '#38BDF8',
            side: 'hero',
            text: 'Os dragões não pertencem a ninguém, Azrak. Hoje sua tirania desaparece para sempre no abismo!',
          },
        ],
        midDialogues: [
          {
            speaker: 'AZRAK',
            role: 'O Devorador de Almas',
            accentColor: '#F43F5E',
            side: 'villain',
            text: 'IMPOSSÍVEL! CONTEMPLEM O COLAPSO DAS ALMAS! NÃO CAIRÃO SOZINHOS!',
          },
        ],
        victoryDialogues: [
          {
            speaker: 'Os Cinco Dragões Ancestrais',
            role: 'Guardiões de Darkoria',
            accentColor: '#FDE047',
            side: 'dragon',
            text: 'AZRAK foi derrotado e o equilíbrio de DARKORIA foi restaurado! A Dificuldade PESADELO agora aguarda os maiores heróis do reino.',
          },
        ],
        firstClearRewards: {
          coins: 2000,
          crystals: 120,
          accountXp: 1200,
          heroXp: 1000,
          elementalEssence: 180,
          ancestralFragments: 12,
          materials: [
            { itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 3 },
            { itemId: 'spc_runic_alloy', name: 'Liga de Forja Rúnica', qty: 2 },
            { itemId: 'spc_enchant_stone', name: 'Pedra de Encantamento Rúnico', qty: 2 },
          ],
          unlockTitleId: 'matador_azrak',
        },
        replayRewards: {
          coins: 750,
          crystals: 30,
          accountXp: 520,
          heroXp: 440,
          elementalEssence: 68,
          ancestralFragments: 4,
          materials: [{ itemId: 'mat_boss_core', name: 'Núcleo de Chefe Sombrio', qty: 1 }],
        },
      },
    ],
  },
];

export const CAMPAIGN_CHAPTER_MAP: Record<CampaignChapterId, CampaignChapterDefinition> =
  CAMPAIGN_CHAPTERS.reduce(
    (acc, ch) => {
      acc[ch.id] = ch;
      return acc;
    },
    {} as Record<CampaignChapterId, CampaignChapterDefinition>
  );

export const ALL_CAMPAIGN_STAGES: CampaignStageDefinition[] = CAMPAIGN_CHAPTERS.flatMap(
  (ch) => ch.stages
);

export const CAMPAIGN_STAGE_MAP: Record<string, CampaignStageDefinition> =
  ALL_CAMPAIGN_STAGES.reduce(
    (acc, st) => {
      acc[st.id] = st;
      return acc;
    },
    {} as Record<string, CampaignStageDefinition>
  );

export const CAMPAIGN_STAGE_ORDER: string[] = ALL_CAMPAIGN_STAGES.map((s) => s.id);

export function createDefaultNarrativeCampaignState(): NarrativeCampaignState {
  return {
    selectedChapterId: 'cap_1',
    selectedStageId: 'cap1_s1',
    selectedDifficulty: 'normal',
    completedStages: {},
    claimedChapterRewards: [],
    nightmareUnlocked: false,
    azrakDefeated: false,
    season1CompletedAt: null,
    season2Unlocked: false,
    lastSyncedAt: null,
  };
}

export function normalizeNarrativeCampaignState(
  raw: Partial<NarrativeCampaignState> | undefined | null
): NarrativeCampaignState {
  const fallback = createDefaultNarrativeCampaignState();
  if (!raw || typeof raw !== 'object') return fallback;

  const completedStages: Record<string, StageCompletionRecord> = {};
  if (raw.completedStages && typeof raw.completedStages === 'object') {
    for (const stageId of CAMPAIGN_STAGE_ORDER) {
      const rec = raw.completedStages[stageId];
      if (!rec || typeof rec !== 'object') continue;
      const diffs = Array.isArray(rec.completedDifficulties)
        ? Array.from(
            new Set(
              rec.completedDifficulties.filter(
                (d): d is CampaignDifficulty => d in CAMPAIGN_DIFFICULTY_MAP
              )
            )
          )
        : (['normal'] as CampaignDifficulty[]);
      if (diffs.length === 0) diffs.push('normal');
      completedStages[stageId] = {
        stageId,
        completedDifficulties: diffs,
        firstClearedAt: Math.max(0, Number(rec.firstClearedAt) || Date.now()),
        lastClearedAt: Math.max(0, Number(rec.lastClearedAt) || Date.now()),
        clearCount: Math.max(1, Math.floor(Number(rec.clearCount) || 1)),
        bestTimeSec: Math.max(1, Math.round(Number(rec.bestTimeSec) || 60)),
        sideQuestCompleted: Boolean(rec.sideQuestCompleted),
      };
    }
  }

  const azrakDefeated = Boolean(raw.azrakDefeated) || Boolean(completedStages['cap7_s4']);
  const nightmareUnlocked = Boolean(raw.nightmareUnlocked) || azrakDefeated;
  const allStagesCompleted = CAMPAIGN_STAGE_ORDER.every((id) => Boolean(completedStages[id]));
  const season2Unlocked = allStagesCompleted && azrakDefeated;
  const season1CompletedAt = season2Unlocked
    ? typeof raw.season1CompletedAt === 'number' && raw.season1CompletedAt > 0
      ? raw.season1CompletedAt
      : completedStages['cap7_s4']?.firstClearedAt ?? null
    : null;

  const claimedChapterRewards: CampaignChapterId[] = Array.isArray(raw.claimedChapterRewards)
    ? Array.from(
        new Set(
          raw.claimedChapterRewards.filter(
            (id): id is CampaignChapterId => id in CAMPAIGN_CHAPTER_MAP
          )
        )
      )
    : [];

  const selectedChapterId: CampaignChapterId =
    raw.selectedChapterId && raw.selectedChapterId in CAMPAIGN_CHAPTER_MAP
      ? raw.selectedChapterId
      : fallback.selectedChapterId;

  const selectedStageId =
    typeof raw.selectedStageId === 'string' && raw.selectedStageId in CAMPAIGN_STAGE_MAP
      ? raw.selectedStageId
      : CAMPAIGN_CHAPTER_MAP[selectedChapterId].stages[0].id;

  let selectedDifficulty: CampaignDifficulty =
    raw.selectedDifficulty && raw.selectedDifficulty in CAMPAIGN_DIFFICULTY_MAP
      ? raw.selectedDifficulty
      : 'normal';
  if (selectedDifficulty === 'pesadelo' && !nightmareUnlocked) {
    selectedDifficulty = 'lendaria';
  }

  return {
    selectedChapterId,
    selectedStageId,
    selectedDifficulty,
    completedStages,
    claimedChapterRewards,
    nightmareUnlocked,
    azrakDefeated,
    season1CompletedAt,
    season2Unlocked,
    lastSyncedAt: typeof raw.lastSyncedAt === 'number' ? raw.lastSyncedAt : null,
  };
}

export function isStageUnlocked(
  narrative: NarrativeCampaignState | undefined,
  stageId: string,
  allowFinalChallenge = false
): boolean {
  const idx = CAMPAIGN_STAGE_ORDER.indexOf(stageId);
  if (idx < 0) return false;
  if (idx === 0) return true;
  if (allowFinalChallenge && stageId === 'cap7_s4') return true;
  const prevStageId = CAMPAIGN_STAGE_ORDER[idx - 1];
  return Boolean(narrative?.completedStages?.[prevStageId]);
}

export function isChapterUnlocked(
  narrative: NarrativeCampaignState | undefined,
  chapterId: CampaignChapterId
): boolean {
  const chapter = CAMPAIGN_CHAPTER_MAP[chapterId];
  if (!chapter) return false;
  return isStageUnlocked(narrative, chapter.stages[0].id);
}

export function isChapterCompleted(
  narrative: NarrativeCampaignState | undefined,
  chapterId: CampaignChapterId
): boolean {
  const chapter = CAMPAIGN_CHAPTER_MAP[chapterId];
  if (!chapter) return false;
  return chapter.stages.every((s) => Boolean(narrative?.completedStages?.[s.id]));
}

export function getNextCampaignStage(
  narrative: NarrativeCampaignState | undefined
): CampaignStageDefinition {
  for (const stageId of CAMPAIGN_STAGE_ORDER) {
    if (!narrative?.completedStages?.[stageId]) {
      return CAMPAIGN_STAGE_MAP[stageId];
    }
  }
  return CAMPAIGN_STAGE_MAP['cap7_s4'];
}

export function getCampaignCompletionPercent(
  narrative: NarrativeCampaignState | undefined
): { completedCount: number; totalCount: number; percent: number } {
  const totalCount = CAMPAIGN_STAGE_ORDER.length;
  const completedCount = CAMPAIGN_STAGE_ORDER.filter((id) =>
    Boolean(narrative?.completedStages?.[id])
  ).length;
  const percent = Math.round((completedCount / totalCount) * 100);
  return { completedCount, totalCount, percent };
}
