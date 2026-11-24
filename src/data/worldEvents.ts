import { MapId, MonsterTypeId } from '../types/game';

export interface RegionalWorldConfig {
  npcName: string;
  npcTitle: string;
  npcAccentColor: string;
  greeting: string;
  loreText: string;
  questId: string;
  questTitle: string;
  questDescription: string;
  questKind: 'kills' | 'chests' | 'rare_elite';
  questTarget: number;
  questRewardCoins: number;
  questRewardXp: number;
  portalName: string;
  portalAccentColor: string;
  rareEliteName: string;
  rareEliteMonsterType: MonsterTypeId;
  invasionTitle: string;
}

export const REGIONAL_WORLD_CONFIG: Record<MapId, RegionalWorldConfig> = {
  cursed_forest: {
    npcName: 'Elara',
    npcTitle: 'Guardiã das Raízes',
    npcAccentColor: '#34D399',
    greeting: 'A névoa púrpura despertou as feras antigas do bosque, viajante.',
    loreText:
      'Outrora estas clareiras abrigavam o pacto entre caçadores e dragões. Encontre os baús perdidos da vigília ou purifique as hordas antes que Drakor desça dos céus.',
    questId: 'quest_cursed_forest_purge',
    questTitle: 'Purgar o Bosque Sombrio',
    questDescription: 'Elimine 16 monstros da Floresta Amaldiçoada para enfraquecer a névoa.',
    questKind: 'kills',
    questTarget: 16,
    questRewardCoins: 120,
    questRewardXp: 165,
    portalName: 'Fenda da Raiz Profunda',
    portalAccentColor: '#A855F7',
    rareEliteName: 'Lobo Alfa do Crepúsculo',
    rareEliteMonsterType: 'shadow_wolf',
    invasionTitle: 'Invasão da Névoa Sombria',
  },
  eldoria_ruins: {
    npcName: 'Aldric',
    npcTitle: 'Cronista de Eldoria',
    npcAccentColor: '#FBBF24',
    greeting: 'As pedras do antigo reino ainda guardam relíquias sob os escombros.',
    loreText:
      'Quando o selo de Eldoria ruiu, nossos cofres de guerra foram espalhados pelos pátios. Recupere os baús antes que os servos de Malgrath os profanem.',
    questId: 'quest_eldoria_chests',
    questTitle: 'Relíquias do Reino Caído',
    questDescription: 'Encontre e abra 2 Baús Escondidos espalhados pelas Ruínas de Eldoria.',
    questKind: 'chests',
    questTarget: 2,
    questRewardCoins: 145,
    questRewardXp: 185,
    portalName: 'Cripta do Trono Partido',
    portalAccentColor: '#F59E0B',
    rareEliteName: 'Sentinela Dourado de Eldoria',
    rareEliteMonsterType: 'gargoyle',
    invasionTitle: 'Legião de Ossos Desperta',
  },
  abyssal_cavern: {
    npcName: 'Orin',
    npcTitle: 'Ferreiro Abissal',
    npcAccentColor: '#38BDF8',
    greeting: 'Os cristais subterrâneos vibram... uma criatura ancestral ronda estas galerias.',
    loreText:
      'Forjei lâminas neste abismo por décadas, mas os túneis de obsidiana nunca estiveram tão agitados. Abata as criaturas que emergem das fendas.',
    questId: 'quest_abyssal_hunt',
    questTitle: 'Expurgo das Fendas',
    questDescription: 'Elimine 18 monstros das galerias da Caverna Abissal.',
    questKind: 'kills',
    questTarget: 18,
    questRewardCoins: 160,
    questRewardXp: 210,
    portalName: 'Abismo de Cristal',
    portalAccentColor: '#38BDF8',
    rareEliteName: 'Elemental Primordial do Vazio',
    rareEliteMonsterType: 'elemental',
    invasionTitle: 'Ruptura Cristalina',
  },
  deep_dungeon: {
    npcName: 'Vaelen',
    npcTitle: 'Sentinela do Calabouço',
    npcAccentColor: '#F87171',
    greeting: 'Poucos sobrevivem às câmaras inferiores. Mantenha sua guarda erguida.',
    loreText:
      'Os braseiros carmesins alimentam demônios sedentos por sangue. Recupere os baús lacrados pelos antigos guardas para reforçar sua expedição.',
    questId: 'quest_dungeon_chests',
    questTitle: 'Tesouros do Calabouço',
    questDescription: 'Encontre e abra 2 Baús Escondidos na Masmorra Profunda.',
    questKind: 'chests',
    questTarget: 2,
    questRewardCoins: 185,
    questRewardXp: 230,
    portalName: 'Salão do Juramento Carmesim',
    portalAccentColor: '#EF4444',
    rareEliteName: 'Arauto Infernal da Forja',
    rareEliteMonsterType: 'demon',
    invasionTitle: 'Maré Carmesim',
  },
  lost_volcano: {
    npcName: 'Korga',
    npcTitle: 'Mestre da Forja Vulcânica',
    npcAccentColor: '#FB923C',
    greeting: 'O coração do vulcão arde em resposta ao Ovo de Ignar!',
    loreText:
      'As crias de magma invadem as trilhas de basalto. Derrote os guardiões menores e procure os baús de obsidiana escondidos nas bordas da cratera.',
    questId: 'quest_volcano_purge',
    questTitle: 'Domar as Cinzas',
    questDescription: 'Abata 16 criaturas vulcânicas para conter a erupção.',
    questKind: 'kills',
    questTarget: 16,
    questRewardCoins: 145,
    questRewardXp: 190,
    portalName: 'Fenda da Lava Viva',
    portalAccentColor: '#F97316',
    rareEliteName: 'Colosso de Magma Raro',
    rareEliteMonsterType: 'demon',
    invasionTitle: 'Erupção de Cinzas',
  },
  frozen_valley: {
    npcName: 'Freya',
    npcTitle: 'Vigia do Gelo Eterno',
    npcAccentColor: '#7DD3FC',
    greeting: 'O vento glacial carrega o eco adormecido de Glacius.',
    loreText:
      'A tempestade enterrou suprimentos de expedições passadas. Abra os baús congelados no vale para fortalecer sua jornada até a Cripta.',
    questId: 'quest_frozen_chests',
    questTitle: 'Suprimentos do Desfiladeiro',
    questDescription: 'Encontre e abra 2 Baús Escondidos no Vale Congelado.',
    questKind: 'chests',
    questTarget: 2,
    questRewardCoins: 155,
    questRewardXp: 205,
    portalName: 'Fenda do Espelho Glacial',
    portalAccentColor: '#38BDF8',
    rareEliteName: 'Sentinela de Geada Ancestral',
    rareEliteMonsterType: 'elemental',
    invasionTitle: 'Nevasca Espectral',
  },
  shadow_forest: {
    npcName: 'Nyx',
    npcTitle: 'Batedora do Véu',
    npcAccentColor: '#C084FC',
    greeting: 'As sombras de Azrak observam cada passo sob estas copas negras.',
    loreText:
      'Não deixe que o véu domine a clareira. Limpe as patrulhas sombrias enquanto busca os totens que levam ao Ovo de Noxar.',
    questId: 'quest_shadow_purge',
    questTitle: 'Romper o Véu',
    questDescription: 'Elimine 18 criaturas da Floresta Sombria.',
    questKind: 'kills',
    questTarget: 18,
    questRewardCoins: 165,
    questRewardXp: 215,
    portalName: 'Portal do Crepúsculo Negro',
    portalAccentColor: '#9333EA',
    rareEliteName: 'Espectro de Ônix Raro',
    rareEliteMonsterType: 'shadow_creature',
    invasionTitle: 'Enxame do Véu',
  },
  ancestral_forest: {
    npcName: 'Sylvan',
    npcTitle: 'Druida da Árvore-Mãe',
    npcAccentColor: '#10B981',
    greeting: 'As raízes vivas clamam por auxílio contra a corrupção.',
    loreText:
      'Os antigos guardiões deixaram relicários escondidos sob as raízes bioluminescentes. Recolha-os e purifique a mata primordial.',
    questId: 'quest_ancestral_chests',
    questTitle: 'Relicários da Mata Viva',
    questDescription: 'Encontre e abra 2 Baús Escondidos na Floresta Ancestral.',
    questKind: 'chests',
    questTarget: 2,
    questRewardCoins: 175,
    questRewardXp: 225,
    portalName: 'Círculo das Raízes Antigas',
    portalAccentColor: '#10B981',
    rareEliteName: 'Espreitador Esmeralda Raro',
    rareEliteMonsterType: 'orc',
    invasionTitle: 'Fúria dos Esporos',
  },
  celestial_temple: {
    npcName: 'Seraphina',
    npcTitle: 'Oráculo da Alvorada',
    npcAccentColor: '#FDE047',
    greeting: 'A luz do Templo vacila sob o selo partido. Sua lâmina é nossa esperança.',
    loreText:
      'Os salões dourados foram invadidos por sentinelas corrompidas. Purifique 20 inimigos para reacender as chamas sagradas antes da Câmara do Sol.',
    questId: 'quest_celestial_purge',
    questTitle: 'Chama da Alvorada',
    questDescription: 'Elimine 20 sentinelas corrompidas no Templo Celestial.',
    questKind: 'kills',
    questTarget: 20,
    questRewardCoins: 200,
    questRewardXp: 260,
    portalName: 'Portal do Sol Selado',
    portalAccentColor: '#F59E0B',
    rareEliteName: 'Guardião Seráfico Dourado',
    rareEliteMonsterType: 'gargoyle',
    invasionTitle: 'Eclipse no Templo',
  },
};
