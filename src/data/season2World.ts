import type {
  MapId,
  MonsterTypeId,
  Season2PlayerState,
  WorldBiomeId,
  WorldEdgeDirection,
  WorldLandingZoneDef,
  WorldMapTile,
  WorldMonsterGroup,
  WorldNpcDefinition,
  WorldResourceNode,
  WorldTerritorialBossDef,
} from '../types/game.ts';
import {
  getSeason2CharactersForTerritory,
  getSeason2MonstersForTerritory,
  resolveSeason2MonsterVariant,
} from './season2Progression.ts';

export const SEASON2_CONTINENT_ID = 'despertar_dos_ceus' as const;
export const SEASON2_CONTINENT_NAME = 'O Despertar dos Céus';
export const SEASON2_GRID_SIZE = 4;
export const SEASON2_TERRITORY_SIZE_PX = 5280; // 165m x 165m in 1/32 3D scale (5.76x area of a 2200px T1 tile)
export const SEASON2_CLASSIC_SIZE_PX = 2200; // 68.75m x 68.75m original T1 territory
export const SEASON2_CHUNK_GRID = 4; // 4x4 internal chunks per territory (1320px = 41.25m each)
export const SEASON2_CENTRAL_NUMBERS: ReadonlyArray<number> = [6, 7, 10, 11];
export const SEASON2_PROTOTYPE_PLAYABLE_NUMBERS: ReadonlyArray<number> = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
];

export interface Season2SecretPoiDef {
  id: string;
  territoryId: string;
  title: string;
  kind: 'dungeon_gate' | 'archaeology' | 'dragon_shrine' | 'aerial_sanctum';
  xPct: number;
  yPct: number;
  requiresFlight?: boolean;
  description: string;
  accentColor: string;
}

export interface Season2TerritoryBlueprint {
  number: number; // 1..16
  col: number; // 0..3 (West -> East)
  row: number; // 0..3 (North -> South)
  name: string;
  subBiomeTag: string;
  biome: WorldBiomeId;
  mapId: MapId;
  levelRange: [number, number];
  isSafeZone: boolean;
  hasZaap: boolean;
  isCentralRegion: boolean;
  prototypePlayable: boolean;
  accentColor: string;
  description: string;
  npcs?: WorldNpcDefinition[];
  monsterTypes?: MonsterTypeId[];
  resourceNodes?: WorldResourceNode[];
  landingZones?: WorldLandingZoneDef[];
  territorialBoss?: WorldTerritorialBossDef;
  secrets?: Season2SecretPoiDef[];
  riverAxis?: 'north_south' | 'east_west' | 'diagonal' | 'none';
  hasMainRoads?: boolean;
}

export function formatSeason2TileId(territoryNumber: number): string {
  return `s2_${String(territoryNumber).padStart(2, '0')}`;
}

export function isSeason2TileId(id?: string | null): boolean {
  return typeof id === 'string' && /^s2_\d{2}$/.test(id);
}

const CAPITAL_ANCESTRAL_NPCS: WorldNpcDefinition[] = [
  {
    id: 's2_npc_torin_royal',
    name: 'Mestre Ferreiro Baldur',
    title: 'Forja Real da Capital',
    role: 'forja',
    xPct: 0.34,
    yPct: 0.38,
    accentColor: '#F97316',
    greeting: 'As forjas de Aurelia trabalham aço dracônico desde a Primeira Era. Deseja aprimorar seu arsenal?',
    actionLabel: 'Abrir Forja',
  },
  {
    id: 's2_npc_seraphina',
    name: 'Mercadora Seraphina',
    title: 'Mercado Central',
    role: 'mercador',
    xPct: 0.66,
    yPct: 0.38,
    accentColor: '#FBBF24',
    greeting: 'Rotas comerciais dos 16 territórios convergem nesta praça. Suprimentos e relíquias aguardam.',
    actionLabel: 'Abrir Mercado',
  },
  {
    id: 's2_npc_lyanna',
    name: 'Arquivista Lyanna',
    title: 'Centro de Missões & História',
    role: 'missoes',
    xPct: 0.35,
    yPct: 0.64,
    accentColor: '#34D399',
    greeting: 'Os registros da civilização celestial despertaram em Sylvanor e no Coração do Poder. Aceite um contrato.',
    actionLabel: 'Ver Missões',
  },
  {
    id: 's2_npc_zaap_capital',
    name: 'Obelisco Zaap Real',
    title: 'Rede Intercontinental',
    role: 'zaap',
    xPct: 0.5,
    yPct: 0.5,
    accentColor: '#38BDF8',
    greeting: 'Viaje entre os territórios de O Despertar dos Céus ou retorne à Bastilha de Darkoria.',
    actionLabel: 'Viajar (Zaap)',
  },
  {
    id: 's2_npc_innkeeper',
    name: 'Estalajadeiro Gareth',
    title: 'Hospedaria Real & Social',
    role: 'guia',
    xPct: 0.64,
    yPct: 0.64,
    accentColor: '#EAB308',
    greeting: 'Caçadores e cavaleiros de dragões descansam aqui antes de marchar ao leste para as Fortalezas do Reino.',
    actionLabel: 'Ouvir Rumores',
  },
];

const FORTALEZAS_NPCS: WorldNpcDefinition[] = [
  {
    id: 's2_npc_captain_vaelor',
    name: 'Comandante Vaelor',
    title: 'Guarnição das Fortalezas',
    role: 'missoes',
    xPct: 0.24,
    yPct: 0.46,
    accentColor: '#F59E0B',
    greeting: 'As estradas comerciais estão sob cerco. Contenha o Marechal Ferro-Negro além do rio fortificado!',
    actionLabel: 'Ver Contratos',
  },
];

const FLORESTA_S2_NPCS: WorldNpcDefinition[] = [
  {
    id: 's2_npc_druid_kaelen',
    name: 'Sábia Sylphira',
    title: 'Guardiã das Raízes Antigas',
    role: 'guia',
    xPct: 0.44,
    yPct: 0.22,
    accentColor: '#10B981',
    greeting: 'As árvores colossais lembram o juramento dos Cinco Dragões. Procure os dois santuários escondidos sob a copa.',
    actionLabel: 'Explorar Segredos',
  },
];

const CORACAO_NPCS: WorldNpcDefinition[] = [
  {
    id: 's2_npc_high_chronist',
    name: 'Grã-Cronista Aurélia',
    title: 'Conselho do Sol Partido',
    role: 'guia',
    xPct: 0.26,
    yPct: 0.28,
    accentColor: '#FDE047',
    greeting: 'Somente um dragão adulto alcança o Terraço Celeste superior. O Arconte corrompido vigia o altar central.',
    actionLabel: 'Crônicas Ancestrais',
  },
];

export const SEASON2_BLUEPRINTS: Season2TerritoryBlueprint[] = [
  // LINHA 1 (01..04) — Fronteira Norte Completa (Etapa 5 Ativa)
  {
    number: 1,
    col: 0,
    row: 0,
    name: 'Cristas de Kryonis',
    subBiomeTag: 'Geleira Milenar',
    biome: 'glacius_peaks',
    mapId: 'frozen_valley',
    levelRange: [25, 30],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#38BDF8',
    description:
      'Geleira extrema no extremo noroeste do continente. Pontes de gelo sobre fendas abissais, vigias boreais e cavernas de cristal.',
    riverAxis: 'north_south',
    hasMainRoads: false,
    npcs: [
      {
        id: 's2_npc_astrid',
        name: 'Vigia Boreal Astrid',
        title: 'Patrulha das Geleiras',
        role: 'guia',
        xPct: 0.28,
        yPct: 0.46,
        accentColor: '#38BDF8',
        greeting: 'O Colosso Boreal Kryon patrulha a margem leste do rio congelado. Cuidado ao cruzar as pontes de gelo.',
        actionLabel: 'Inspecionar Geleira',
      },
    ],
    monsterTypes: ['skeleton', 'shadow_wolf', 'gargoyle', 'elemental'],
    resourceNodes: [
      { id: 'res_01_ice', name: 'Cristal Boreal', kind: 'cristal', xPct: 0.24, yPct: 0.24 },
      { id: 'res_01_iron', name: 'Ferro Ártico', kind: 'minerio', xPct: 0.76, yPct: 0.26 },
      { id: 'res_01_pine', name: 'Pinho Glacial', kind: 'madeira', xPct: 0.26, yPct: 0.78 },
    ],
    landingZones: [
      { id: 'lz_01_glacier', label: 'Patamar Glacial Oeste', xPct: 0.28, yPct: 0.54, radiusPct: 0.08 },
      { id: 'lz_01_spire', label: 'Pináculo Boreal (Aéreo)', xPct: 0.78, yPct: 0.24, radiusPct: 0.07, elevated: true, elevationMeters: 3.1 },
    ],
    territorialBoss: {
      id: 's2_boss_kryonis_wyrm',
      name: 'Colosso Boreal Kryon',
      title: 'Senhor das Geleiras Eternas',
      xPct: 0.74,
      yPct: 0.62,
      patrolRadius: 540,
      aggroRadius: 540,
      color: '#0284C7',
      accentColor: '#7DD3FC',
      hpMultiplier: 1.65,
      speedMultiplier: 1.15,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_01_ice_cavern',
        territoryId: 's2_01',
        title: 'Caverna de Cristal Boreal',
        kind: 'archaeology',
        xPct: 0.82,
        yPct: 0.2,
        description: 'Gruta cintilante preservando runas congeladas de Glacius.',
        accentColor: '#38BDF8',
      },
    ],
  },
  {
    number: 2,
    col: 1,
    row: 0,
    name: 'Abismo do Magma Vivo',
    subBiomeTag: 'Região Vulcânica',
    biome: 'ignar_volcanic',
    mapId: 'lost_volcano',
    levelRange: [26, 32],
    isSafeZone: false,
    hasZaap: false,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#F97316',
    description:
      'Caldeira vulcânica ativa ao norte da Capital Ancestral, rasgada por rios de lava e correntes térmicas ascendentes.',
    riverAxis: 'diagonal',
    hasMainRoads: true,
    npcs: [
      {
        id: 's2_npc_vulkan',
        name: 'Ferreiro Ígneo Vulkan',
        title: 'Mestre da Obsidiana',
        role: 'forja',
        xPct: 0.24,
        yPct: 0.66,
        accentColor: '#F97316',
        greeting: 'O magma desta caldeira tempera o aço mais resistente do continente norte.',
        actionLabel: 'Abrir Forja Termal',
      },
    ],
    monsterTypes: ['goblin', 'orc', 'demon', 'elemental'],
    resourceNodes: [
      { id: 'res_02_obsidian', name: 'Obsidiana Viva', kind: 'minerio', xPct: 0.24, yPct: 0.28 },
      { id: 'res_02_ember', name: 'Cristal de Brasa', kind: 'cristal', xPct: 0.78, yPct: 0.74 },
      { id: 'res_02_ashroot', name: 'Raiz Térmica', kind: 'erva', xPct: 0.72, yPct: 0.22 },
    ],
    landingZones: [
      { id: 'lz_02_caldera', label: 'Borda Oeste da Caldeira', xPct: 0.26, yPct: 0.5, radiusPct: 0.08 },
      { id: 'lz_02_thermal', label: 'Chaminé Térmica de Ignar', xPct: 0.76, yPct: 0.26, radiusPct: 0.07, elevated: true, elevationMeters: 2.6 },
    ],
    territorialBoss: {
      id: 's2_boss_ignaroth',
      name: 'Titã da Caldeira Ignaroth',
      title: 'Senhor do Magma Vivo',
      xPct: 0.68,
      yPct: 0.54,
      patrolRadius: 560,
      aggroRadius: 560,
      color: '#C2410C',
      accentColor: '#FB923C',
      hpMultiplier: 1.75,
      speedMultiplier: 1.16,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_02_ignar_rift',
        territoryId: 's2_02',
        title: 'Santuário Termal das Cinzas',
        kind: 'dragon_shrine',
        xPct: 0.76,
        yPct: 0.26,
        requiresFlight: true,
        description: 'Altar erguido acima das correntes quentes da cratera, acessível em voo dracônico.',
        accentColor: '#FB923C',
      },
    ],
  },
  {
    number: 3,
    col: 2,
    row: 0,
    name: 'Cordilheira Titânica',
    subBiomeTag: 'Montanhas Colossais',
    biome: 'ancient_ruins',
    mapId: 'eldoria_ruins',
    levelRange: [28, 34],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#94A3B8',
    description:
      'Picos verticais colossais conectados por platôs suspensos, desfiladeiros antigos e ninhos rochosos nas alturas.',
    riverAxis: 'none',
    hasMainRoads: false,
    npcs: [
      {
        id: 's2_npc_thorgar',
        name: 'Escalador Thorgar',
        title: 'Desbravador das Cumeadas',
        role: 'missoes',
        xPct: 0.34,
        yPct: 0.54,
        accentColor: '#CBD5E1',
        greeting: 'Nossas rotas pelas montanhas só estão completas para quem consegue planar entre os platôs.',
        actionLabel: 'Aceitar Contrato',
      },
    ],
    monsterTypes: ['orc', 'gargoyle', 'skeleton', 'elemental'],
    resourceNodes: [
      { id: 'res_03_granite', name: 'Granito Rúnico', kind: 'minerio', xPct: 0.22, yPct: 0.24 },
      { id: 'res_03_alpine', name: 'Cedro Alpino', kind: 'madeira', xPct: 0.78, yPct: 0.76 },
      { id: 'res_03_quartz', name: 'Quartzo dos Picos', kind: 'cristal', xPct: 0.76, yPct: 0.24 },
    ],
    landingZones: [
      { id: 'lz_03_plateau', label: 'Platô dos Titãs', xPct: 0.28, yPct: 0.72, radiusPct: 0.08, elevated: true, elevationMeters: 2.2 },
      { id: 'lz_03_nest', label: 'Ninho da Cumeada Alta', xPct: 0.76, yPct: 0.24, radiusPct: 0.08, elevated: true, elevationMeters: 3.8 },
    ],
    territorialBoss: {
      id: 's2_boss_goliath',
      name: 'Guardião Lítico Goliath',
      title: 'Colosso da Cordilheira',
      xPct: 0.66,
      yPct: 0.48,
      patrolRadius: 540,
      aggroRadius: 550,
      color: '#475569',
      accentColor: '#E2E8F0',
      hpMultiplier: 1.82,
      speedMultiplier: 1.12,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_03_sky_bridge',
        territoryId: 's2_03',
        title: 'Passarela Suspensa dos Titãs',
        kind: 'aerial_sanctum',
        xPct: 0.76,
        yPct: 0.24,
        requiresFlight: true,
        description: 'Mirante esculpido no topo do pico nordeste acessível apenas por voo.',
        accentColor: '#CBD5E1',
      },
    ],
  },
  {
    number: 4,
    col: 3,
    row: 0,
    name: 'Observatório Celeste',
    subBiomeTag: 'Exploração Celestial',
    biome: 'aetherion_sanctuary',
    mapId: 'celestial_temple',
    levelRange: [34, 40],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#FDE047',
    description:
      'Santuário estelar suspenso acima das nuvens, marcado por astrolábios dourados, arcadas celestes e plataformas aéreas.',
    riverAxis: 'none',
    hasMainRoads: false,
    npcs: [
      {
        id: 's2_npc_lyra_celeste',
        name: 'Astrônoma Lyra Celeste',
        title: 'Ordem do Firmamento',
        role: 'guia',
        xPct: 0.5,
        yPct: 0.72,
        accentColor: '#FDE047',
        greeting: 'As estrelas alinham o despertar completo de Aetherion sobre este observatório.',
        actionLabel: 'Ler Mapas Estelares',
      },
    ],
    monsterTypes: ['gargoyle', 'elemental', 'demon', 'shadow_creature'],
    resourceNodes: [
      { id: 'res_04_star', name: 'Estilhaço Estelar', kind: 'cristal', xPct: 0.22, yPct: 0.26 },
      { id: 'res_04_oricalcum', name: 'Oricalco Celeste', kind: 'minerio', xPct: 0.78, yPct: 0.74 },
      { id: 'res_04_lotus', name: 'Lótus Etéreo', kind: 'erva', xPct: 0.26, yPct: 0.76 },
    ],
    landingZones: [
      { id: 'lz_04_astro_ring', label: 'Anel do Astrolábio', xPct: 0.5, yPct: 0.74, radiusPct: 0.08 },
      { id: 'lz_04_zenith', label: 'Zênite Estelar (Voo)', xPct: 0.5, yPct: 0.24, radiusPct: 0.08, elevated: true, elevationMeters: 4.2 },
    ],
    territorialBoss: {
      id: 's2_boss_aethon_warden',
      name: 'Sentinela Estelar Aethon',
      title: 'Guardião do Zênite',
      xPct: 0.52,
      yPct: 0.44,
      patrolRadius: 580,
      aggroRadius: 580,
      color: '#D97706',
      accentColor: '#FDE047',
      hpMultiplier: 2.05,
      speedMultiplier: 1.22,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_04_star_vault',
        territoryId: 's2_04',
        title: 'Cúpula dos Astros Selados',
        kind: 'aerial_sanctum',
        xPct: 0.5,
        yPct: 0.24,
        requiresFlight: true,
        description: 'Plataforma suspensa guardando os registros estelares da Segunda Temporada.',
        accentColor: '#FDE047',
      },
    ],
  },

  // LINHA 2 (05..08) — 05, 06, 07 e 08 Ativos
  {
    number: 5,
    col: 0,
    row: 1,
    name: 'Pântano da Neblina Eterna',
    subBiomeTag: 'Pântano Sombrio',
    biome: 'noxar_swamp',
    mapId: 'shadow_forest',
    levelRange: [22, 28],
    isSafeZone: false,
    hasZaap: false,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#A855F7',
    description:
      'Pântano profundo a oeste da Capital Ancestral, com passarelas sobre águas turvas, ruínas submersas e névoas espessas.',
    riverAxis: 'east_west',
    hasMainRoads: true,
    npcs: [
      {
        id: 's2_npc_morwen',
        name: 'Alquimista Morwen',
        title: 'Boticária da Névoa',
        role: 'mercador',
        xPct: 0.72,
        yPct: 0.28,
        accentColor: '#C084FC',
        greeting: 'As brumas preservam reagentes raros, mas a Hidra espreita os canais alagados.',
        actionLabel: 'Trocar Suprimentos',
      },
    ],
    monsterTypes: ['zombie', 'giant_spider', 'shadow_wolf', 'shadow_creature'],
    resourceNodes: [
      { id: 'res_05_sludge', name: 'Erva da Névoa', kind: 'erva', xPct: 0.24, yPct: 0.26 },
      { id: 'res_05_bark', name: 'Madeira Turva', kind: 'madeira', xPct: 0.76, yPct: 0.76 },
      { id: 'res_05_onyx', name: 'Quartzo Sombrio', kind: 'cristal', xPct: 0.22, yPct: 0.74 },
    ],
    landingZones: [
      { id: 'lz_05_pier', label: 'Cais Oeste da Neblina', xPct: 0.26, yPct: 0.5, radiusPct: 0.08 },
      { id: 'lz_05_mound', label: 'Ilhota da Capela Submersa', xPct: 0.74, yPct: 0.74, radiusPct: 0.08, elevated: true, elevationMeters: 1.6 },
    ],
    territorialBoss: {
      id: 's2_boss_neblina_hydra',
      name: 'Hidra da Neblina Eterna',
      title: 'Soberana do Pântano Oeste',
      xPct: 0.34,
      yPct: 0.68,
      patrolRadius: 540,
      aggroRadius: 540,
      color: '#6B21A8',
      accentColor: '#C084FC',
      hpMultiplier: 1.62,
      speedMultiplier: 1.15,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_05_sunken_chapel',
        territoryId: 's2_05',
        title: 'Capela Submersa de Noxar',
        kind: 'dungeon_gate',
        xPct: 0.2,
        yPct: 0.8,
        description: 'Nave antiga meio afundada no brejo mantendo relíquias sombrias.',
        accentColor: '#A855F7',
      },
    ],
  },
  {
    number: 6,
    col: 1,
    row: 1,
    name: 'Capital Ancestral — Aurelia',
    subBiomeTag: 'Grande Capital Medieval',
    biome: 'bastilha_hub',
    mapId: 'eldoria_ruins',
    levelRange: [1, 1],
    isSafeZone: true,
    hasZaap: true,
    isCentralRegion: true,
    prototypePlayable: true,
    accentColor: '#F59E0B',
    description:
      'Metrópole central da Segunda Temporada. Castelo real, Grande Praça, Mercado Central, hospedarias sociais, centro de missões e Terraço de Pouso Dracônico.',
    npcs: CAPITAL_ANCESTRAL_NPCS,
    riverAxis: 'none',
    hasMainRoads: true,
    landingZones: [
      { id: 'lz_06_terrace', label: 'Terraço Sul dos Dragões', xPct: 0.5, yPct: 0.78, radiusPct: 0.08, elevated: false },
      { id: 'lz_06_plaza', label: 'Grande Praça Real', xPct: 0.5, yPct: 0.48, radiusPct: 0.09, elevated: false },
      { id: 'lz_06_market', label: 'Pátio do Mercado Leste', xPct: 0.74, yPct: 0.5, radiusPct: 0.07, elevated: false },
    ],
    secrets: [
      {
        id: 'sec_06_royal_monument',
        territoryId: 's2_06',
        title: 'Estela da Primeira Aliança',
        kind: 'archaeology',
        xPct: 0.5,
        yPct: 0.24,
        description: 'Monumento medieval no pátio do castelo revelando o mapa da antiga civilização.',
        accentColor: '#FBBF24',
      },
    ],
  },
  {
    number: 7,
    col: 2,
    row: 1,
    name: 'Fortalezas do Reino',
    subBiomeTag: 'Bastiões & Estradas Reais',
    biome: 'ancient_ruins',
    mapId: 'eldoria_ruins',
    levelRange: [20, 26],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: true,
    prototypePlayable: true,
    accentColor: '#D97706',
    description:
      'Território estratégico a leste da Capital com duas grandes fortalezas, estradas comerciais, rio com pontes guarnecidas e o Marechal Ferro-Negro em patrulha.',
    npcs: FORTALEZAS_NPCS,
    monsterTypes: ['orc', 'skeleton', 'gargoyle', 'demon'],
    riverAxis: 'north_south',
    hasMainRoads: true,
    resourceNodes: [
      { id: 'res_07_iron', name: 'Minério da Muralha', kind: 'minerio', xPct: 0.22, yPct: 0.24 },
      { id: 'res_07_timber', name: 'Carvalho Fortificado', kind: 'madeira', xPct: 0.78, yPct: 0.26 },
      { id: 'res_07_crystal', name: 'Quartzo Bélico', kind: 'cristal', xPct: 0.76, yPct: 0.76 },
    ],
    landingZones: [
      { id: 'lz_07_west_fort', label: 'Pátio da Fortaleza Oeste', xPct: 0.26, yPct: 0.5, radiusPct: 0.08 },
      { id: 'lz_07_east_bastion', label: 'Bastião da Fronteira Leste', xPct: 0.76, yPct: 0.48, radiusPct: 0.08, elevated: true, elevationMeters: 2.2 },
      { id: 'lz_07_north_camp', label: 'Acampamento da Vanguarda', xPct: 0.52, yPct: 0.22, radiusPct: 0.07 },
    ],
    territorialBoss: {
      id: 's2_boss_ferro_negro',
      name: 'Marechal Ferro-Negro Kaelen',
      title: 'Senhor das Guarnições Rebeldes',
      xPct: 0.74,
      yPct: 0.54,
      patrolRadius: 520,
      aggroRadius: 540,
      color: '#B45309',
      accentColor: '#F97316',
      hpMultiplier: 1.55,
      speedMultiplier: 1.18,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_07_supply_vault',
        territoryId: 's2_07',
        title: 'Cofre da Caravana Perdida',
        kind: 'archaeology',
        xPct: 0.82,
        yPct: 0.18,
        description: 'Relíquia mercante protegida no topo da colina leste.',
        accentColor: '#F59E0B',
      },
    ],
  },
  {
    number: 8,
    col: 3,
    row: 1,
    name: 'Penhasco dos Mares Antigos',
    subBiomeTag: 'Região Costeira',
    biome: 'glacius_peaks',
    mapId: 'abyssal_cavern',
    levelRange: [30, 36],
    isSafeZone: false,
    hasZaap: false,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#0EA5E9',
    description:
      'Falésias costeiras atlânticas com docas destruídas, farol ancestral sobre os rochedos e águas revoltas.',
    riverAxis: 'north_south',
    hasMainRoads: true,
    npcs: [
      {
        id: 's2_npc_corinne',
        name: 'Capitã Corinne',
        title: 'Marinha Mercante Antiga',
        role: 'mercador',
        xPct: 0.24,
        yPct: 0.44,
        accentColor: '#38BDF8',
        greeting: 'Os navios afundaram perto do farol, mas as rotas costeiras ainda guardam tesouros marinhos.',
        actionLabel: 'Comércio Portuário',
      },
    ],
    monsterTypes: ['skeleton', 'gargoyle', 'elemental', 'demon'],
    resourceNodes: [
      { id: 'res_08_coral', name: 'Coral Abissal', kind: 'cristal', xPct: 0.74, yPct: 0.74 },
      { id: 'res_08_iron', name: 'Ferro Naval', kind: 'minerio', xPct: 0.26, yPct: 0.24 },
      { id: 'res_08_drift', name: 'Madeira de Deriva', kind: 'madeira', xPct: 0.26, yPct: 0.76 },
    ],
    landingZones: [
      { id: 'lz_08_docks', label: 'Docas da Maré Antiga', xPct: 0.34, yPct: 0.5, radiusPct: 0.08 },
      { id: 'lz_08_lighthouse', label: 'Terraço do Farol (Aéreo)', xPct: 0.8, yPct: 0.24, radiusPct: 0.08, elevated: true, elevationMeters: 3.0 },
    ],
    territorialBoss: {
      id: 's2_boss_kraken_captain',
      name: 'Corsário Abissal Vane',
      title: 'Senhor das Falésias',
      xPct: 0.72,
      yPct: 0.56,
      patrolRadius: 560,
      aggroRadius: 560,
      color: '#0369A1',
      accentColor: '#38BDF8',
      hpMultiplier: 1.85,
      speedMultiplier: 1.18,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_08_lighthouse_crest',
        territoryId: 's2_08',
        title: 'Topo do Farol Ancestral',
        kind: 'aerial_sanctum',
        xPct: 0.8,
        yPct: 0.24,
        requiresFlight: true,
        description: 'Lanterna cristalina erguida no rochedo costeiro acessível em voo.',
        accentColor: '#38BDF8',
      },
    ],
  },

  // LINHA 3 (09..12) — 09, 10, 11 e 12 Ativos
  {
    number: 9,
    col: 0,
    row: 2,
    name: 'Dunas de Solaris-Khan',
    subBiomeTag: 'Deserto Antigo',
    biome: 'ignar_volcanic',
    mapId: 'eldoria_ruins',
    levelRange: [28, 34],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#EAB308',
    description:
      'Deserto milenar com obeliscos semienterrados, dunas douradas, tempestades solares e relíquias antigas.',
    riverAxis: 'none',
    hasMainRoads: false,
    npcs: [
      {
        id: 's2_npc_zahir',
        name: 'Nômade Zahir do Sol',
        title: 'Mercador das Caravanas',
        role: 'mercador',
        xPct: 0.34,
        yPct: 0.52,
        accentColor: '#FACC15',
        greeting: 'Debaixo destas dunas jaz um império que cultuava o sol antes da cisão dos dragões.',
        actionLabel: 'Negociar Relíquias',
      },
    ],
    monsterTypes: ['goblin', 'skeleton', 'elemental', 'demon'],
    resourceNodes: [
      { id: 'res_09_gold', name: 'Ouro das Dunas', kind: 'minerio', xPct: 0.22, yPct: 0.26 },
      { id: 'res_09_glass', name: 'Vidro Solar', kind: 'cristal', xPct: 0.78, yPct: 0.26 },
      { id: 'res_09_cactus', name: 'Cacto Dourado', kind: 'erva', xPct: 0.74, yPct: 0.76 },
    ],
    landingZones: [
      { id: 'lz_09_oasis', label: 'Pátio dos Obeliscos', xPct: 0.48, yPct: 0.68, radiusPct: 0.08 },
      { id: 'lz_09_sun_pillar', label: 'Obelisco Solar Norte', xPct: 0.76, yPct: 0.24, radiusPct: 0.08, elevated: true, elevationMeters: 2.5 },
    ],
    territorialBoss: {
      id: 's2_boss_solaris_colossus',
      name: 'Colosso de Solaris-Khan',
      title: 'Sentinela das Areias',
      xPct: 0.66,
      yPct: 0.46,
      patrolRadius: 580,
      aggroRadius: 560,
      color: '#CA8A04',
      accentColor: '#FDE047',
      hpMultiplier: 1.84,
      speedMultiplier: 1.15,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_09_buried_temple',
        territoryId: 's2_09',
        title: 'Templo Soterrado de Solaris',
        kind: 'archaeology',
        xPct: 0.22,
        yPct: 0.78,
        description: 'Câmara antiga preservando hieróglifos solares intactos.',
        accentColor: '#FACC15',
      },
    ],
  },
  {
    number: 10,
    col: 1,
    row: 2,
    name: 'Floresta Ancestral de Sylvanor',
    subBiomeTag: 'Selva Primordial & Ruínas',
    biome: 'cursed_forest',
    mapId: 'ancestral_forest',
    levelRange: [24, 32],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: true,
    prototypePlayable: true,
    accentColor: '#10B981',
    description:
      'Floresta densa e colossal ao sul da Capital. Abriga árvores milenares, santuários dos 5 dragões, duas masmorras escondidas e criaturas primordiais.',
    npcs: FLORESTA_S2_NPCS,
    monsterTypes: ['shadow_wolf', 'giant_spider', 'elemental', 'shadow_creature'],
    riverAxis: 'diagonal',
    hasMainRoads: true,
    resourceNodes: [
      { id: 'res_10_sap', name: 'Seiva Primordial', kind: 'erva', xPct: 0.24, yPct: 0.34 },
      { id: 'res_10_oak', name: 'Madeira Milenar', kind: 'madeira', xPct: 0.72, yPct: 0.26 },
      { id: 'res_10_emerald', name: 'Âmbar Dracônico', kind: 'cristal', xPct: 0.32, yPct: 0.78 },
    ],
    landingZones: [
      { id: 'lz_10_glade', label: 'Clareira dos Dragões', xPct: 0.5, yPct: 0.52, radiusPct: 0.09 },
      { id: 'lz_10_shrine', label: 'Santuário da Árvore-Mãe', xPct: 0.22, yPct: 0.76, radiusPct: 0.08, elevated: true, elevationMeters: 1.8 },
      { id: 'lz_10_canopy', label: 'Copa das Raízes Altas', xPct: 0.78, yPct: 0.24, radiusPct: 0.07, elevated: true, elevationMeters: 3.4 },
    ],
    territorialBoss: {
      id: 's2_boss_thornweaver',
      name: 'Tecelão Ancestral Thornweaver',
      title: 'Guardião da Seiva Oculta',
      xPct: 0.28,
      yPct: 0.72,
      patrolRadius: 560,
      aggroRadius: 560,
      color: '#059669',
      accentColor: '#34D399',
      hpMultiplier: 1.75,
      speedMultiplier: 1.15,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_10_dungeon_roots',
        territoryId: 's2_10',
        title: 'Masmorra Escondida: Cripta das Raízes',
        kind: 'dungeon_gate',
        xPct: 0.18,
        yPct: 0.82,
        description: 'Entrada oculta sob raízes gigantes ligando o passado dos 5 dragões.',
        accentColor: '#10B981',
      },
      {
        id: 'sec_10_dragon_altar',
        territoryId: 's2_10',
        title: 'Altar da Primeira Ninhada',
        kind: 'dragon_shrine',
        xPct: 0.78,
        yPct: 0.24,
        requiresFlight: true,
        description: 'Santuário elevado na copa antiga alcançável via voo de dragão adulto.',
        accentColor: '#4ADE80',
      },
    ],
  },
  {
    number: 11,
    col: 2,
    row: 2,
    name: 'Coração do Poder',
    subBiomeTag: 'Fortaleza Suprema & Templos',
    biome: 'aetherion_sanctuary',
    mapId: 'celestial_temple',
    levelRange: [32, 42],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: true,
    prototypePlayable: true,
    accentColor: '#FDE047',
    description:
      'Centro político-militar elevado em três terraços de mármore e bronze. Templos ancestrais, plataformas aéreas para dragões e o Arconte Solarius Corrompido.',
    npcs: CORACAO_NPCS,
    monsterTypes: ['gargoyle', 'elemental', 'demon', 'shadow_creature'],
    riverAxis: 'none',
    hasMainRoads: true,
    resourceNodes: [
      { id: 'res_11_auric', name: 'Estilhaço Áureo', kind: 'cristal', xPct: 0.28, yPct: 0.76 },
      { id: 'res_11_runic_ore', name: 'Bronze Celestial', kind: 'minerio', xPct: 0.76, yPct: 0.24 },
      { id: 'res_11_lotus', name: 'Lótus Solar', kind: 'erva', xPct: 0.74, yPct: 0.74 },
    ],
    landingZones: [
      { id: 'lz_11_court', label: 'Pátio do Conselho Bélico', xPct: 0.5, yPct: 0.74, radiusPct: 0.09 },
      { id: 'lz_11_temple_east', label: 'Terraço do Templo Solar', xPct: 0.78, yPct: 0.5, radiusPct: 0.08, elevated: true, elevationMeters: 2.8 },
      { id: 'lz_11_sky_dais', label: 'Pináculo Celeste (Voo)', xPct: 0.5, yPct: 0.24, radiusPct: 0.08, elevated: true, elevationMeters: 4.5 },
    ],
    territorialBoss: {
      id: 's2_boss_arconte_solarius',
      name: 'Arconte Solarius Corrompido',
      title: 'Regente Caído do Coração do Poder',
      xPct: 0.5,
      yPct: 0.44,
      patrolRadius: 620,
      aggroRadius: 620,
      color: '#F59E0B',
      accentColor: '#A855F7',
      hpMultiplier: 2.1,
      speedMultiplier: 1.24,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_11_sky_seal',
        territoryId: 's2_11',
        title: 'Câmara do Sol Selado',
        kind: 'aerial_sanctum',
        xPct: 0.5,
        yPct: 0.24,
        requiresFlight: true,
        description: 'Plataforma celestial acima da fortaleza revelando o segredo central da T2.',
        accentColor: '#FDE047',
      },
      {
        id: 'sec_11_war_archive',
        territoryId: 's2_11',
        title: 'Arquivo da Civilização Antiga',
        kind: 'archaeology',
        xPct: 0.22,
        yPct: 0.76,
        description: 'Tabuletas históricas sobre a origem do Despertar dos Céus.',
        accentColor: '#C084FC',
      },
    ],
  },
  {
    number: 12,
    col: 3,
    row: 2,
    name: 'Arquipélago Brumoso',
    subBiomeTag: 'Ilhas e Arquipélagos',
    biome: 'glacius_peaks',
    mapId: 'abyssal_cavern',
    levelRange: [32, 38],
    isSafeZone: false,
    hasZaap: false,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#2DD4BF',
    description:
      'Conjunto de ilhas oceânicas conectadas por pontes partidas, canais marinhos e rotas aéreas sobre o mar.',
    riverAxis: 'diagonal',
    hasMainRoads: false,
    npcs: [
      {
        id: 's2_npc_kaelen_brumas',
        name: 'Navegador Kaelen',
        title: 'Cartógrafo do Arquipélago',
        role: 'guia',
        xPct: 0.28,
        yPct: 0.34,
        accentColor: '#2DD4BF',
        greeting: 'As ilhas mais afastadas dependem do voo dracônico para atravessar as correntezas sem risco.',
        actionLabel: 'Rotas Marítimas',
      },
    ],
    monsterTypes: ['giant_spider', 'gargoyle', 'elemental', 'shadow_creature'],
    resourceNodes: [
      { id: 'res_12_pearl', name: 'Pérola das Brumas', kind: 'cristal', xPct: 0.78, yPct: 0.24 },
      { id: 'res_12_salt', name: 'Minério Marinho', kind: 'minerio', xPct: 0.24, yPct: 0.76 },
      { id: 'res_12_kelp', name: 'Alga Luminosa', kind: 'erva', xPct: 0.74, yPct: 0.74 },
    ],
    landingZones: [
      { id: 'lz_12_isle_west', label: 'Ilha Ocidental das Pontes', xPct: 0.26, yPct: 0.48, radiusPct: 0.08 },
      { id: 'lz_12_isle_east', label: 'Atol Leste das Marés', xPct: 0.76, yPct: 0.52, radiusPct: 0.08, elevated: true, elevationMeters: 2.2 },
      { id: 'lz_12_arch_spire', label: 'Pináculo do Atol Celeste', xPct: 0.78, yPct: 0.22, radiusPct: 0.07, elevated: true, elevationMeters: 3.6 },
    ],
    territorialBoss: {
      id: 's2_boss_tempest_leviathan',
      name: 'Soberano das Brumas Oceânicas',
      title: 'Guardião do Arquipélago',
      xPct: 0.68,
      yPct: 0.56,
      patrolRadius: 580,
      aggroRadius: 570,
      color: '#0F766E',
      accentColor: '#5EEAD4',
      hpMultiplier: 1.95,
      speedMultiplier: 1.2,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_12_sky_atoll',
        territoryId: 's2_12',
        title: 'Santuário do Atol Celeste',
        kind: 'dragon_shrine',
        xPct: 0.78,
        yPct: 0.22,
        requiresFlight: true,
        description: 'Ilhota elevada acima das brumas oceânicas com relíquias náuticas ancestrais.',
        accentColor: '#2DD4BF',
      },
    ],
  },

  // LINHA 4 (13..16) — Fronteira Sul & End-Game Completos (Etapa 5 Ativa)
  {
    number: 13,
    col: 0,
    row: 3,
    name: 'Ruínas de Valenkor',
    subBiomeTag: 'Civilização Perdida',
    biome: 'ancient_ruins',
    mapId: 'eldoria_ruins',
    levelRange: [30, 36],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#D97706',
    description:
      'Metrópole submersa em areia e pedra antiga da civilização anterior à Primeira Temporada, repleta de colunatas e zigurates.',
    riverAxis: 'none',
    hasMainRoads: true,
    npcs: [
      {
        id: 's2_npc_darius_valenkor',
        name: 'Arqueólogo Darius',
        title: 'Expedição Valenkor',
        role: 'missoes',
        xPct: 0.34,
        yPct: 0.38,
        accentColor: '#F59E0B',
        greeting: 'Valenkor ergueu monumentos aos dragões antes mesmo da fundação da Capital Ancestral.',
        actionLabel: 'Examinar Escavação',
      },
    ],
    monsterTypes: ['skeleton', 'gargoyle', 'elemental', 'demon'],
    resourceNodes: [
      { id: 'res_13_stone', name: 'Pedra de Valenkor', kind: 'minerio', xPct: 0.24, yPct: 0.74 },
      { id: 'res_13_relic', name: 'Cristal Esquecido', kind: 'cristal', xPct: 0.76, yPct: 0.26 },
      { id: 'res_13_moss', name: 'Erva das Fissuras', kind: 'erva', xPct: 0.74, yPct: 0.76 },
    ],
    landingZones: [
      { id: 'lz_13_forum', label: 'Fórum Soterrado', xPct: 0.5, yPct: 0.52, radiusPct: 0.08 },
      { id: 'lz_13_ziggurat', label: 'Topo do Zigurate Oeste', xPct: 0.24, yPct: 0.24, radiusPct: 0.08, elevated: true, elevationMeters: 2.8 },
    ],
    territorialBoss: {
      id: 's2_boss_valenkor_warden',
      name: 'Autômato Real de Valenkor',
      title: 'Guardião da Civilização Perdida',
      xPct: 0.66,
      yPct: 0.56,
      patrolRadius: 560,
      aggroRadius: 560,
      color: '#B45309',
      accentColor: '#FBBF24',
      hpMultiplier: 1.9,
      speedMultiplier: 1.16,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_13_vault_archive',
        territoryId: 's2_13',
        title: 'Câmara da Civilização Perdida',
        kind: 'archaeology',
        xPct: 0.24,
        yPct: 0.24,
        description: 'Tabuletas da linhagem original dos cinco dragões preservadas no zigurate.',
        accentColor: '#F59E0B',
      },
    ],
  },
  {
    number: 14,
    col: 1,
    row: 3,
    name: 'Mata Inexplorada de Veridia',
    subBiomeTag: 'Floresta Desconhecida',
    biome: 'cursed_forest',
    mapId: 'ancestral_forest',
    levelRange: [32, 38],
    isSafeZone: false,
    hasZaap: false,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#22C55E',
    description:
      'Selva virgem bioluminescente ao sul de Sylvanor, cortada por rio cristalino e flores luminosas colossais.',
    riverAxis: 'north_south',
    hasMainRoads: false,
    npcs: [
      {
        id: 's2_npc_elara_veridia',
        name: 'Rastreadora Elara',
        title: 'Batedora de Veridia',
        role: 'guia',
        xPct: 0.26,
        yPct: 0.42,
        accentColor: '#4ADE80',
        greeting: 'Nenhuma caravana havia retornado desta mata até a abertura das trilhas ao sul de Sylvanor.',
        actionLabel: 'Segredos da Selva',
      },
    ],
    monsterTypes: ['giant_spider', 'shadow_wolf', 'elemental', 'shadow_creature'],
    resourceNodes: [
      { id: 'res_14_wood', name: 'Tronco Bioluminescente', kind: 'madeira', xPct: 0.78, yPct: 0.28 },
      { id: 'res_14_pollen', name: 'Pólen Ancestral', kind: 'erva', xPct: 0.26, yPct: 0.78 },
      { id: 'res_14_emerald', name: 'Âmbar de Veridia', kind: 'cristal', xPct: 0.74, yPct: 0.74 },
    ],
    landingZones: [
      { id: 'lz_14_clearing', label: 'Clareira Bioluminescente', xPct: 0.34, yPct: 0.56, radiusPct: 0.08 },
      { id: 'lz_14_canopy', label: 'Copa Virgem de Veridia', xPct: 0.78, yPct: 0.26, radiusPct: 0.08, elevated: true, elevationMeters: 3.4 },
    ],
    territorialBoss: {
      id: 's2_boss_veridia_behemoth',
      name: 'Beemote Primordial de Veridia',
      title: 'Apex da Selva Desconhecida',
      xPct: 0.72,
      yPct: 0.62,
      patrolRadius: 580,
      aggroRadius: 580,
      color: '#15803D',
      accentColor: '#4ADE80',
      hpMultiplier: 1.98,
      speedMultiplier: 1.18,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_14_virgin_heart',
        territoryId: 's2_14',
        title: 'Coração da Selva Virgem',
        kind: 'dungeon_gate',
        xPct: 0.8,
        yPct: 0.78,
        description: 'Gruta botânica oculta sob raízes luminosas intocadas.',
        accentColor: '#22C55E',
      },
    ],
  },
  {
    number: 15,
    col: 2,
    row: 3,
    name: 'Fenda do Eclipse Arcano',
    subBiomeTag: 'Corrompida por Magia',
    biome: 'noxar_swamp',
    mapId: 'shadow_forest',
    levelRange: [35, 42],
    isSafeZone: false,
    hasZaap: false,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#C084FC',
    description:
      'Cicatriz mágica instável com monólitos flutuantes onde a gravidade e a energia arcana distorcem o solo e o céu.',
    riverAxis: 'diagonal',
    hasMainRoads: false,
    npcs: [
      {
        id: 's2_npc_malakor',
        name: 'Arcanista Malakor',
        title: 'Vigília do Eclipse',
        role: 'missoes',
        xPct: 0.24,
        yPct: 0.3,
        accentColor: '#D8B4FE',
        greeting: 'O núcleo gravitacional só é estável a partir do ar. Use seu dragão para sondar os monólitos.',
        actionLabel: 'Estudar Fenda',
      },
    ],
    monsterTypes: ['demon', 'gargoyle', 'elemental', 'shadow_creature'],
    resourceNodes: [
      { id: 'res_15_eclipse', name: 'Estilhaço do Eclipse', kind: 'cristal', xPct: 0.78, yPct: 0.26 },
      { id: 'res_15_warped', name: 'Metal Distorcido', kind: 'minerio', xPct: 0.24, yPct: 0.76 },
      { id: 'res_15_twilight', name: 'Lótus Crepuscular', kind: 'erva', xPct: 0.76, yPct: 0.78 },
    ],
    landingZones: [
      { id: 'lz_15_rim', label: 'Borda Sul da Fenda', xPct: 0.5, yPct: 0.78, radiusPct: 0.08 },
      { id: 'lz_15_monolith', label: 'Monólito Flutuante Central', xPct: 0.5, yPct: 0.24, radiusPct: 0.08, elevated: true, elevationMeters: 4.0 },
    ],
    territorialBoss: {
      id: 's2_boss_eclipse_sovereign',
      name: 'Soberano do Eclipse Arcano',
      title: 'Arauto da Corrupção Mágica',
      xPct: 0.56,
      yPct: 0.48,
      patrolRadius: 620,
      aggroRadius: 620,
      color: '#7E22CE',
      accentColor: '#E879F9',
      hpMultiplier: 2.18,
      speedMultiplier: 1.24,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_15_gravity_core',
        territoryId: 's2_15',
        title: 'Núcleo da Fenda Gravitacional',
        kind: 'aerial_sanctum',
        xPct: 0.5,
        yPct: 0.24,
        requiresFlight: true,
        description: 'Plataforma suspensa no centro da distorção arcana, acessível por voo dracônico.',
        accentColor: '#E879F9',
      },
    ],
  },
  {
    number: 16,
    col: 3,
    row: 3,
    name: 'Santuário dos Anciões Alados',
    subBiomeTag: 'Território de Criaturas Lendárias',
    biome: 'aetherion_sanctuary',
    mapId: 'celestial_temple',
    levelRange: [38, 45],
    isSafeZone: false,
    hasZaap: true,
    isCentralRegion: false,
    prototypePlayable: true,
    accentColor: '#F43F5E',
    description:
      'Extremo sudeste do continente onde criaturas lendárias, dragões anciões e o Avatar Supremo guardam o ápice de O Despertar dos Céus.',
    riverAxis: 'none',
    hasMainRoads: true,
    npcs: [
      {
        id: 's2_npc_herald_elders',
        name: 'Arauto dos Cinco Anciões',
        title: 'Guardião do Trono Alado',
        role: 'guia',
        xPct: 0.26,
        yPct: 0.5,
        accentColor: '#FB7185',
        greeting: 'Poucos cavaleiros alcançam o extremo sudeste. Prove a maestria do seu dragão diante do Avatar Supremo.',
        actionLabel: 'Ouvir Juramento',
      },
    ],
    monsterTypes: ['gargoyle', 'demon', 'elemental', 'shadow_creature'],
    resourceNodes: [
      { id: 'res_16_scale', name: 'Escama Cristalizada', kind: 'cristal', xPct: 0.24, yPct: 0.24 },
      { id: 'res_16_bronze', name: 'Bronze Divino', kind: 'minerio', xPct: 0.78, yPct: 0.76 },
      { id: 'res_16_nectar', name: 'Néctar Celestial', kind: 'erva', xPct: 0.24, yPct: 0.76 },
    ],
    landingZones: [
      { id: 'lz_16_sanctum_gate', label: 'Portal dos Anciões', xPct: 0.3, yPct: 0.72, radiusPct: 0.08 },
      { id: 'lz_16_dragon_throne', label: 'Trono Alado Supremo (Voo)', xPct: 0.5, yPct: 0.24, radiusPct: 0.09, elevated: true, elevationMeters: 4.6 },
    ],
    territorialBoss: {
      id: 's2_boss_elders_avatar',
      name: 'Avatar Supremo dos Anciões Alados',
      title: 'Soberano Lendário de O Despertar dos Céus',
      xPct: 0.54,
      yPct: 0.44,
      patrolRadius: 660,
      aggroRadius: 640,
      color: '#BE123C',
      accentColor: '#FB7185',
      hpMultiplier: 2.4,
      speedMultiplier: 1.26,
      canChase: true,
    },
    secrets: [
      {
        id: 'sec_16_ancient_oath',
        territoryId: 's2_16',
        title: 'Santuário do Primeiro Voo',
        kind: 'dragon_shrine',
        xPct: 0.5,
        yPct: 0.24,
        requiresFlight: true,
        description: 'Trono celestial no ápice do continente onde os cinco dragões selaram a Segunda Era.',
        accentColor: '#F43F5E',
      },
    ],
  },
];

// Corrige qualquer bioma inválido em runtime caso alguma referência legada use chave fora de WorldBiomeId
function safeBiome(biome: WorldBiomeId): WorldBiomeId {
  const valid: WorldBiomeId[] = [
    'bastilha_hub',
    'cursed_forest',
    'noxar_swamp',
    'ancient_ruins',
    'aetherion_sanctuary',
    'ignar_volcanic',
    'glacius_peaks',
  ];
  return valid.includes(biome) ? biome : 'ancient_ruins';
}

function buildSeason2Neighbors(col: number, row: number): WorldMapTile['neighbors'] {
  const byCoord = (c: number, r: number): string | undefined => {
    const found = SEASON2_BLUEPRINTS.find((b) => b.col === c && b.row === r);
    return found ? formatSeason2TileId(found.number) : undefined;
  };
  return {
    north: byCoord(col, row - 1),
    south: byCoord(col, row + 1),
    east: byCoord(col + 1, row),
    west: byCoord(col - 1, row),
  };
}

function buildSeason2MonsterGroups(bp: Season2TerritoryBlueprint): WorldMonsterGroup[] {
  if (bp.isSafeZone) return [];
  // Monstros inéditos da Temporada 2 primeiro: cada território mostra os
  // seus monstros próprios (nome, cor do elemento e força por ameaça).
  const season2Monsters = getSeason2MonstersForTerritory(bp.number);
  if (season2Monsters.length > 0) {
    return season2Monsters.map((monster, idx) => {
      const variant = resolveSeason2MonsterVariant(monster.id)!;
      return {
        id: `grp_${formatSeason2TileId(bp.number)}_s2_${idx}`,
        monsterType: variant.baseType,
        season2MonsterId: monster.id,
        count: variant.groupCount,
        level: Math.round((monster.levelRange[0] + monster.levelRange[1]) / 2),
        isElite: variant.isElite,
      };
    });
  }
  if (!bp.monsterTypes || bp.monsterTypes.length === 0) return [];
  const [minLv, maxLv] = bp.levelRange;
  const midLv = Math.round((minLv + maxLv) * 0.5);
  return bp.monsterTypes.map((mType, idx) => ({
    id: `grp_${formatSeason2TileId(bp.number)}_${idx}`,
    monsterType: mType,
    count: idx === 0 ? 8 : 6,
    level: idx === bp.monsterTypes!.length - 1 ? maxLv : idx === 0 ? minLv : midLv,
    isElite: idx >= bp.monsterTypes!.length - 2,
  }));
}

export const SEASON2_WORLD_TILES: WorldMapTile[] = SEASON2_BLUEPRINTS.map((bp) => {
  const id = formatSeason2TileId(bp.number);
  const safeB = safeBiome(bp.biome);
  const characterNpcs: WorldNpcDefinition[] = getSeason2CharactersForTerritory(bp.number).map(
    (character, idx) => ({
      id: character.id,
      name: character.name,
      title: character.title,
      role: character.faction === 'antagonista' ? ('guia' as const) : ('missoes' as const),
      xPct: 0.42 + idx * 0.12,
      yPct: 0.4,
      accentColor: bp.accentColor,
      greeting: character.bio,
      actionLabel: character.faction === 'antagonista' ? 'Enfrentar' : 'Conversar',
    })
  );
  const zaapNpcs: WorldNpcDefinition[] = bp.hasZaap
    ? [
        {
          id: `zaap_${id}`,
          name: `Portal Zaap — ${bp.name}`,
          title: 'Rede de Teletransporte S2',
          role: 'zaap',
          xPct: 0.5,
          yPct: 0.5,
          accentColor: '#38BDF8',
          greeting: `Portal Zaap de ${bp.name} pronto para viagem rápida.`,
          actionLabel: 'Viajar (Zaap)',
        },
      ]
    : [];
  const npcs: WorldNpcDefinition[] = [
    ...(bp.npcs ?? []),
    ...characterNpcs,
    ...((bp.npcs ?? []).some((n) => n.role === 'zaap') ? [] : zaapNpcs),
  ];
  return {
    id,
    coords: { x: bp.col, y: SEASON2_GRID_SIZE - 1 - bp.row },
    name: bp.name,
    biome: safeB,
    biomeLabel: bp.subBiomeTag,
    mapId: bp.mapId,
    levelRange: bp.levelRange,
    isSafeZone: bp.isSafeZone,
    neighbors: buildSeason2Neighbors(bp.col, bp.row),
    hasZaap: bp.hasZaap,
    accentColor: bp.accentColor,
    description: bp.description,
    npcs,
    resourceNodes: bp.resourceNodes ?? [],
    monsterGroups: buildSeason2MonsterGroups(bp),
    continentId: SEASON2_CONTINENT_ID,
    territoryNumber: bp.number,
    worldSizePx: SEASON2_TERRITORY_SIZE_PX,
    isCentralRegion: bp.isCentralRegion,
    prototypePlayable: bp.prototypePlayable,
    subBiomeTag: bp.subBiomeTag,
    landingZones: bp.landingZones,
    territorialBoss: bp.territorialBoss,
  };
});

export const SEASON2_TILE_BY_ID: Record<string, WorldMapTile> = SEASON2_WORLD_TILES.reduce(
  (acc, tile) => {
    acc[tile.id] = tile;
    return acc;
  },
  {} as Record<string, WorldMapTile>
);

export const SEASON2_BLUEPRINT_BY_ID: Record<string, Season2TerritoryBlueprint> =
  SEASON2_BLUEPRINTS.reduce(
    (acc, bp) => {
      acc[formatSeason2TileId(bp.number)] = bp;
      return acc;
    },
    {} as Record<string, Season2TerritoryBlueprint>
  );

export function getSeason2TileById(id?: string | null): WorldMapTile | null {
  if (!id) return null;
  return SEASON2_TILE_BY_ID[id] ?? null;
}

export function getSeason2TileByNumber(num: number): WorldMapTile | null {
  return getSeason2TileById(formatSeason2TileId(num));
}

export function getSeason2BlueprintById(id?: string | null): Season2TerritoryBlueprint | null {
  if (!id) return null;
  return SEASON2_BLUEPRINT_BY_ID[id] ?? null;
}

export function canTraverseSeason2Edge(
  fromTile: WorldMapTile,
  direction: WorldEdgeDirection
): { allowed: boolean; targetTile: WorldMapTile | null; reason?: string } {
  const targetId = fromTile.neighbors[direction];
  if (!targetId) {
    return { allowed: false, targetTile: null, reason: 'Limite geográfico do continente.' };
  }
  const targetTile = getSeason2TileById(targetId);
  if (!targetTile) {
    return { allowed: false, targetTile: null, reason: 'Território não mapeado.' };
  }
  if (targetTile.prototypePlayable === false) {
    return {
      allowed: false,
      targetTile,
      reason: `Território ${String(targetTile.territoryNumber ?? '').padStart(2, '0')} (${targetTile.name}) selado até a Etapa 5 da Expansão.`,
    };
  }
  return { allowed: true, targetTile };
}

/**
 * Deterministic terrain elevation (in 3D meters) for Season 2 prototype territories.
 * Bridges, main roads and landing zones flatten smoothly so combat and dragon landings remain crisp.
 */
export function sampleSeason2TerrainHeightMeters(
  tileId: string,
  engineX: number,
  engineY: number,
  worldSizePx = SEASON2_TERRITORY_SIZE_PX
): number {
  const nx = Math.max(0, Math.min(1, engineX / worldSizePx));
  const ny = Math.max(0, Math.min(1, engineY / worldSizePx));
  const dx = nx - 0.5;
  const dy = ny - 0.5;
  const radial = Math.hypot(dx, dy);

  if (tileId === 's2_06') {
    // Capital Ancestral: Grand plaza flat core (0m), slight royal castle terrace in North-West (+1.1m)
    const castleTerrace = nx < 0.42 && ny < 0.38 ? Math.max(0, 1 - Math.hypot(nx - 0.28, ny - 0.22) * 3.8) * 1.15 : 0;
    return +castleTerrace.toFixed(3);
  }
  if (tileId === 's2_07') {
    // Fortalezas do Reino: central river valley dips slightly near x=0.52 (except bridge corridors), eastern bastion plateau
    const riverDist = Math.abs(nx - 0.52 + Math.sin(ny * 7.2) * 0.035);
    const onBridge = Math.abs(ny - 0.5) < 0.075 || Math.abs(ny - 0.24) < 0.055;
    const riverDip = !onBridge && riverDist < 0.045 ? -(1 - riverDist / 0.045) * 0.45 : 0;
    const eastPlateau = nx > 0.65 ? Math.min(1.8, (nx - 0.65) * 5.4) : 0;
    return +(eastPlateau + riverDip).toFixed(3);
  }
  if (tileId === 's2_10') {
    // Floresta Ancestral: organic rolling hills + high canopy shrine mound at NE and SW
    const hills = Math.sin(nx * Math.PI * 3.2) * Math.cos(ny * Math.PI * 2.8) * 0.55;
    const neCanopy = Math.max(0, 1 - Math.hypot(nx - 0.78, ny - 0.24) * 5.2) * 2.2;
    const flatClear = Math.max(0, 1 - radial * 3.4);
    return +((hills * (1 - flatClear)) + neCanopy).toFixed(3);
  }
  if (tileId === 's2_11') {
    // Coração do Poder: 3 concentric stepped fortress terraces ascending toward center-north pinnacle
    const step1 = radial < 0.38 ? 0.85 : 0;
    const step2 = radial < 0.23 ? 0.95 : 0;
    const pinnacle = Math.max(0, 1 - Math.hypot(nx - 0.5, ny - 0.24) * 5.5) * 2.4;
    return +(step1 + step2 + pinnacle).toFixed(3);
  }
  if (tileId === 's2_01') {
    // Cristas de Kryonis: glacial rift along x=0.52 with ice bridges at y=0.35 / 0.65 + NE boreal spire
    const gorge = Math.abs(nx - 0.52);
    const onIceBridge = Math.abs(ny - 0.35) < 0.06 || Math.abs(ny - 0.65) < 0.06;
    const dip = !onIceBridge && gorge < 0.045 ? -0.4 : 0;
    const ridge = Math.max(0, 1 - Math.hypot(nx - 0.78, ny - 0.24) * 4.5) * 2.1;
    return +(dip + ridge).toFixed(3);
  }
  if (tileId === 's2_02') {
    // Abismo do Magma Vivo: diagonal lava seam (x+y ~ 1) + elevated obsidian rim at NE
    const calderaRim = radial > 0.26 && radial < 0.44 ? 1.1 : 0;
    const thermalMount = Math.max(0, 1 - Math.hypot(nx - 0.76, ny - 0.26) * 5.0) * 1.8;
    return +(calderaRim + thermalMount).toFixed(3);
  }
  if (tileId === 's2_03') {
    // Cordilheira Titânica: twin alpine plateaus SW (2.0m) & NE (2.9m)
    const sw = Math.max(0, 1 - Math.hypot(nx - 0.28, ny - 0.72) * 4.2) * 2.0;
    const ne = Math.max(0, 1 - Math.hypot(nx - 0.76, ny - 0.24) * 4.4) * 2.9;
    return +(sw + ne).toFixed(3);
  }
  if (tileId === 's2_04') {
    // Observatório Celeste: astronomical dais + elevated zenith ring north
    const ring = radial < 0.34 ? 0.7 : 0;
    const zenith = Math.max(0, 1 - Math.hypot(nx - 0.5, ny - 0.24) * 4.8) * 2.5;
    return +(ring + zenith).toFixed(3);
  }
  if (tileId === 's2_05') {
    // Pântano da Neblina Eterna: sunken marsh east-west channel (-0.28m) + raised chapel islet SE
    const channelDist = Math.abs(ny - 0.5);
    const boardwalk = Math.abs(nx - 0.5) < 0.08;
    const marsh = !boardwalk && channelDist < 0.055 ? -0.28 : 0;
    const islet = Math.max(0, 1 - Math.hypot(nx - 0.74, ny - 0.74) * 4.5) * 1.4;
    return +(marsh + islet).toFixed(3);
  }
  if (tileId === 's2_08') {
    // Penhasco dos Mares Antigos: stepped sea cliff east toward lighthouse (2.4m)
    const cliff = nx > 0.6 ? Math.min(2.2, (nx - 0.6) * 6.0) : 0;
    return +cliff.toFixed(3);
  }
  if (tileId === 's2_09') {
    // Dunas de Solaris-Khan: sweeping desert dune waves + solar obelisk rise
    const dunes = Math.sin((nx * 2.8 + ny * 1.6) * Math.PI) * 0.65;
    const pillarRise = Math.max(0, 1 - Math.hypot(nx - 0.76, ny - 0.24) * 4.8) * 1.7;
    return +(dunes * (radial > 0.18 ? 1 : 0.2) + pillarRise).toFixed(3);
  }
  if (tileId === 's2_12') {
    // Arquipélago Brumoso: western isle, eastern atoll (+1.6m) & tidal strait dip (-0.3m)
    const strait = Math.abs(nx - 0.5);
    const bridge = Math.abs(ny - 0.5) < 0.07;
    const sea = !bridge && strait < 0.065 ? -0.32 : 0;
    const eastAtoll = Math.max(0, 1 - Math.hypot(nx - 0.76, ny - 0.52) * 3.8) * 1.7;
    return +(sea + eastAtoll).toFixed(3);
  }
  if (tileId === 's2_13') {
    // Ruínas de Valenkor: sunken central forum + NW ziggurat terraces
    const ziggurat = Math.max(0, 1 - Math.hypot(nx - 0.24, ny - 0.24) * 4.2) * 2.2;
    return +ziggurat.toFixed(3);
  }
  if (tileId === 's2_14') {
    // Mata Inexplorada de Veridia: rolling virgin jungle & high bioluminescent canopy NE
    const hills = Math.cos(nx * Math.PI * 2.5) * Math.sin(ny * Math.PI * 2.5) * 0.5;
    const canopy = Math.max(0, 1 - Math.hypot(nx - 0.78, ny - 0.26) * 4.8) * 2.3;
    return +((hills * (radial > 0.2 ? 1 : 0.15)) + canopy).toFixed(3);
  }
  if (tileId === 's2_15') {
    // Fenda do Eclipse Arcano: warped rift terraces + suspended north monolith (+2.8m)
    const innerStep = radial < 0.3 ? 0.9 : 0;
    const monolith = Math.max(0, 1 - Math.hypot(nx - 0.5, ny - 0.24) * 4.6) * 2.6;
    return +(innerStep + monolith).toFixed(3);
  }
  if (tileId === 's2_16') {
    // Santuário dos Anciões Alados: grand twin steps leading to Dragon Elders' Throne north (+3.2m)
    const courtStep = radial < 0.4 ? 0.95 : 0;
    const throne = Math.max(0, 1 - Math.hypot(nx - 0.5, ny - 0.24) * 4.4) * 2.9;
    return +(courtStep + throne).toFixed(3);
  }
  return 0;
}

export function getSeason2AreaMetrics() {
  const classicSidePx = SEASON2_CLASSIC_SIZE_PX;
  const classicAreaPx = classicSidePx * classicSidePx;
  const classicTotal49AreaPx = classicAreaPx * 49;
  const classicSideM = classicSidePx / 32;
  const classicAreaM2 = classicSideM * classicSideM;
  const classicTotal49AreaM2 = classicAreaM2 * 49;

  const s2SidePx = SEASON2_TERRITORY_SIZE_PX;
  const s2AreaPx = s2SidePx * s2SidePx;
  const s2Total16AreaPx = s2AreaPx * 16;
  const s2SideM = s2SidePx / 32;
  const s2AreaM2 = s2SideM * s2SideM;
  const s2Total16AreaM2 = s2AreaM2 * 16;

  return {
    classicSidePx,
    classicSideM,
    classicAreaPx,
    classicAreaM2,
    classicTotal49AreaPx,
    classicTotal49AreaM2,
    s2SidePx,
    s2SideM,
    s2AreaPx,
    s2AreaM2,
    s2Total16AreaPx,
    s2Total16AreaM2,
    perTerritoryRatio: +(s2AreaPx / classicAreaPx).toFixed(2),
    totalContinentRatio: +(s2Total16AreaPx / classicTotal49AreaPx).toFixed(2),
  };
}

export function createDefaultSeason2PlayerState(): Season2PlayerState {
  return {
    activeContinent: 'darkoria_classic',
    currentTerritoryNumber: 6,
    discoveredTerritories: ['s2_06'],
    unlockedZaaps: ['s2_06'],
    defeatedTerritorialBosses: [],
    discoveredSecrets: [],
    unlockedDungeons: [],
  };
}
