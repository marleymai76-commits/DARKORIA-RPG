import type {
  MapId,
  MonsterTypeId,
  WorldBiomeId,
  WorldCoords,
  WorldEdgeDirection,
  WorldMapTile,
  WorldMonsterGroup,
  WorldNpcDefinition,
  WorldResourceNode,
} from '../types/game.ts';
import { getSeason2TileById } from './season2World.ts';

export const WORLD_GRID_MIN = -3;
export const WORLD_GRID_MAX = 3;
export const WORLD_GRID_SIZE = 7;

export function getWorldCoordsKey(coords: WorldCoords): string {
  return `${coords.x},${coords.y}`;
}

export function isCoordInWorldBounds(x: number, y: number): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= WORLD_GRID_MIN &&
    x <= WORLD_GRID_MAX &&
    y >= WORLD_GRID_MIN &&
    y <= WORLD_GRID_MAX
  );
}

export function clampWorldCoords(coords?: Partial<WorldCoords> | null): WorldCoords {
  const rx = Math.round(Number(coords?.x) || 0);
  const ry = Math.round(Number(coords?.y) || 0);
  return {
    x: Math.max(WORLD_GRID_MIN, Math.min(WORLD_GRID_MAX, rx)),
    y: Math.max(WORLD_GRID_MIN, Math.min(WORLD_GRID_MAX, ry)),
  };
}

export function getNeighborCoords(
  coords: WorldCoords,
  direction: WorldEdgeDirection
): WorldCoords | null {
  let nx = coords.x;
  let ny = coords.y;
  if (direction === 'north') ny += 1;
  else if (direction === 'south') ny -= 1;
  else if (direction === 'east') nx += 1;
  else if (direction === 'west') nx -= 1;
  return isCoordInWorldBounds(nx, ny) ? { x: nx, y: ny } : null;
}

export function getOppositeDirection(direction: WorldEdgeDirection): WorldEdgeDirection {
  if (direction === 'north') return 'south';
  if (direction === 'south') return 'north';
  if (direction === 'east') return 'west';
  return 'east';
}

/**
 * Computes the spawn position inside the next arena when exiting through `exitDirection`.
 * Example: exiting East of [0,0] enters West of [1,0].
 */
export function getOppositeEntryPosition(
  exitDirection: WorldEdgeDirection,
  worldSize: number,
  edgeMargin = 165
): { x: number; y: number; facingAngle: number } {
  const mid = worldSize * 0.5;
  if (exitDirection === 'east') {
    return { x: edgeMargin, y: mid, facingAngle: 0 };
  }
  if (exitDirection === 'west') {
    return { x: worldSize - edgeMargin, y: mid, facingAngle: Math.PI };
  }
  if (exitDirection === 'north') {
    // Screen/engine Y decreases toward North (top edge of 2D plane / -Z in 3D)
    return { x: mid, y: worldSize - edgeMargin, facingAngle: -Math.PI * 0.5 };
  }
  return { x: mid, y: edgeMargin, facingAngle: Math.PI * 0.5 };
}

export const WORLD_BIOME_META: Record<
  WorldBiomeId,
  {
    label: string;
    shortLabel: string;
    color: string;
    bgClass: string;
    mapId: MapId;
  }
> = {
  bastilha_hub: {
    label: 'Bastilha de Darkoria',
    shortLabel: 'Hub Seguro',
    color: '#F59E0B',
    bgClass: 'bg-amber-950/60',
    mapId: 'eldoria_ruins',
  },
  cursed_forest: {
    label: 'Floresta Amaldiçoada',
    shortLabel: 'Floresta',
    color: '#A855F7',
    bgClass: 'bg-purple-950/60',
    mapId: 'cursed_forest',
  },
  noxar_swamp: {
    label: 'Pântano de Noxar',
    shortLabel: 'Pântano',
    color: '#10B981',
    bgClass: 'bg-emerald-950/60',
    mapId: 'shadow_forest',
  },
  ancient_ruins: {
    label: 'Ruínas Antigas',
    shortLabel: 'Ruínas',
    color: '#D97706',
    bgClass: 'bg-stone-900/80',
    mapId: 'eldoria_ruins',
  },
  aetherion_sanctuary: {
    label: 'Santuário de Aetherion',
    shortLabel: 'Santuário',
    color: '#FDE047',
    bgClass: 'bg-yellow-950/55',
    mapId: 'celestial_temple',
  },
  ignar_volcanic: {
    label: 'Terras Vulcânicas de Ignar',
    shortLabel: 'Vulcão',
    color: '#F97316',
    bgClass: 'bg-orange-950/65',
    mapId: 'lost_volcano',
  },
  glacius_peaks: {
    label: 'Picos de Glacius',
    shortLabel: 'Geleira',
    color: '#38BDF8',
    bgClass: 'bg-sky-950/65',
    mapId: 'frozen_valley',
  },
};

const BASTILHA_NPCS: WorldNpcDefinition[] = [
  {
    id: 'npc_torin',
    name: 'Ferreiro Torin',
    title: 'Mestre da Forja',
    role: 'forja',
    xPct: 0.34,
    yPct: 0.42,
    accentColor: '#F97316',
    greeting: 'O aço de Darkoria nunca descansa. Deseja forjar ou aprimorar suas armas?',
    actionLabel: 'Abrir Forja',
  },
  {
    id: 'npc_eldrin',
    name: 'Mercador Eldrin',
    title: 'Comerciante Real',
    role: 'mercador',
    xPct: 0.66,
    yPct: 0.42,
    accentColor: '#FBBF24',
    greeting: 'Poções, minérios raros e relíquias das cinco regiões. O que procura, caçador?',
    actionLabel: 'Abrir Mercado',
  },
  {
    id: 'npc_quest_board',
    name: 'Quadro de Missões',
    title: 'Contratos da Vigília',
    role: 'missoes',
    xPct: 0.36,
    yPct: 0.62,
    accentColor: '#34D399',
    greeting: 'Caçadores são requisitados ao Norte, Leste, Sul e Oeste da Bastilha.',
    actionLabel: 'Ver Missões',
  },
  {
    id: 'npc_zaap_hub',
    name: 'Portal Zaap',
    title: 'Rede de Teletransporte',
    role: 'zaap',
    xPct: 0.64,
    yPct: 0.62,
    accentColor: '#38BDF8',
    greeting: 'Canalize a energia ancestral para viajar instantaneamente entre Zaaps descobertos.',
    actionLabel: 'Viajar (Zaap)',
  },
];

function makeTileId(x: number, y: number): string {
  const xPart = x < 0 ? `m${Math.abs(x)}` : `${x}`;
  const yPart = y < 0 ? `m${Math.abs(y)}` : `${y}`;
  return `world_${xPart}_${yPart}`;
}

interface RawTileBlueprint {
  x: number;
  y: number;
  name: string;
  biome: WorldBiomeId;
  levelRange: [number, number];
  isSafeZone?: boolean;
  hasZaap?: boolean;
  description: string;
  monsterTypes?: MonsterTypeId[];
  resourceKind?: WorldResourceNode['kind'];
  resourceName?: string;
}

const RAW_BLUEPRINTS: RawTileBlueprint[] = [
  // [0, 0] HUB CENTRAL
  {
    x: 0,
    y: 0,
    name: 'Cidade de Bastilha de Darkoria',
    biome: 'bastilha_hub',
    levelRange: [1, 1],
    isSafeZone: true,
    hasZaap: true,
    description:
      'Fortaleza segura dos caçadores. Abriga o Ferreiro Torin, o Mercador Eldrin, o Quadro de Missões e o Portal Zaap central.',
  },

  // REGIÃO NORTE ([0, 1] e [0, 2]) — Floresta Amaldiçoada (Nível 1-5)
  {
    x: 0,
    y: 1,
    name: 'Trilha da Floresta Amaldiçoada',
    biome: 'cursed_forest',
    levelRange: [1, 3],
    description: 'Estrada sombria ao norte da Bastilha cercada por raízes retorcidas e batedores goblins.',
    monsterTypes: ['goblin', 'shadow_wolf'],
    resourceKind: 'madeira',
    resourceName: 'Madeira Sombria',
  },
  {
    x: 0,
    y: 2,
    name: 'Clareira das Raízes Negras',
    biome: 'cursed_forest',
    levelRange: [3, 5],
    hasZaap: true,
    description: 'Coração da Floresta Amaldiçoada. Abriga o Portal Zaap do Norte e matilhas ferozes.',
    monsterTypes: ['goblin', 'shadow_wolf', 'skeleton'],
    resourceKind: 'erva',
    resourceName: 'Erva da Névoa',
  },

  // REGIÃO LESTE ([1, 0] e [2, 0]) — Pântano de Noxar (Nível 6-10)
  {
    x: 1,
    y: 0,
    name: 'Margens do Pântano de Noxar',
    biome: 'noxar_swamp',
    levelRange: [6, 8],
    description: 'Águas turvas e neblina venenosa onde espectros e lacaios das sombras rondam.',
    monsterTypes: ['skeleton', 'zombie', 'shadow_wolf'],
    resourceKind: 'erva',
    resourceName: 'Lótus de Noxar',
  },
  {
    x: 2,
    y: 0,
    name: 'Brejo Profundo de Noxar',
    biome: 'noxar_swamp',
    levelRange: [8, 10],
    hasZaap: true,
    description: 'Domínio enevoado de Noxar com Portal Zaap ancestral e criaturas venenosas.',
    monsterTypes: ['shadow_creature', 'zombie', 'demon'],
    resourceKind: 'cristal',
    resourceName: 'Cristal do Eclipse',
  },

  // REGIÃO SUL ([0, -1] e [0, -2]) — Ruínas Antigas e Santuário de Aetherion (Nível 11-15)
  {
    x: 0,
    y: -1,
    name: 'Pátio das Ruínas Antigas',
    biome: 'ancient_ruins',
    levelRange: [11, 13],
    description: 'Arcadas quebradas e estátuas antigas guardadas por esqueletos e sentinelas de pedra.',
    monsterTypes: ['skeleton', 'gargoyle', 'shadow_creature'],
    resourceKind: 'minerio',
    resourceName: 'Minério Antigo',
  },
  {
    x: 0,
    y: -2,
    name: 'Santuário de Aetherion',
    biome: 'aetherion_sanctuary',
    levelRange: [13, 15],
    hasZaap: true,
    description: 'Templo dourado em ruínas abençoado pelo eco de Aetherion. Possui Portal Zaap sagrado.',
    monsterTypes: ['gargoyle', 'shadow_creature', 'demon'],
    resourceKind: 'cristal',
    resourceName: 'Cristal Solar',
  },

  // REGIÃO OESTE ([-1, 0] e [-2, 0]) — Terras Vulcânicas de Ignar e Picos de Glacius (Nível 16-25)
  {
    x: -1,
    y: 0,
    name: 'Terras Vulcânicas de Ignar',
    biome: 'ignar_volcanic',
    levelRange: [16, 20],
    description: 'Fendas de lava e basalto ardente onde forjados de fogo guardam o caminho do oeste.',
    monsterTypes: ['demon', 'orc', 'gargoyle'],
    resourceKind: 'minerio',
    resourceName: 'Obsidiana Ígnea',
  },
  {
    x: -2,
    y: 0,
    name: 'Picos de Glacius',
    biome: 'glacius_peaks',
    levelRange: [21, 25],
    hasZaap: true,
    description: 'Cume congelado extremo e lar do Portal Zaap do Oeste. Apenas veteranos sobrevivem ao frio.',
    monsterTypes: ['demon', 'gargoyle', 'shadow_creature', 'orc'],
    resourceKind: 'cristal',
    resourceName: 'Cristal Glacial',
  },

  // QUADRANTES INTERMEDIÁRIOS NORDESTE (Floresta -> Pântano)
  {
    x: 1,
    y: 1,
    name: 'Orla Úmida de Eldoria',
    biome: 'cursed_forest',
    levelRange: [4, 7],
    description: 'Transição encharcada entre a Floresta Amaldiçoada e o Pântano de Noxar.',
    monsterTypes: ['goblin', 'shadow_wolf', 'zombie'],
    resourceKind: 'madeira',
    resourceName: 'Raiz Úmida',
  },
  {
    x: 2,
    y: 1,
    name: 'Bosque de Juncos Sombrios',
    biome: 'noxar_swamp',
    levelRange: [7, 10],
    description: 'Juncos altos e luzes fátuas guiam caçadores pelos atalhos do nordeste.',
    monsterTypes: ['shadow_wolf', 'zombie', 'shadow_creature'],
    resourceKind: 'erva',
    resourceName: 'Musgo Sombrio',
  },
  {
    x: 1,
    y: 2,
    name: 'Encruzilhada dos Espectros',
    biome: 'cursed_forest',
    levelRange: [5, 8],
    description: 'Sendas cruzadas onde mortos-vivos vagam sob árvores antigas.',
    monsterTypes: ['skeleton', 'shadow_wolf', 'shadow_creature'],
    resourceKind: 'madeira',
    resourceName: 'Galho Rúnico',
  },
  {
    x: 2,
    y: 2,
    name: 'Cripta da Neblina Verde',
    biome: 'noxar_swamp',
    levelRange: [9, 12],
    description: 'Extremo nordeste tomado pela névoa espessa de Noxar e guardiões corruptos.',
    monsterTypes: ['shadow_creature', 'zombie', 'gargoyle'],
    resourceKind: 'cristal',
    resourceName: 'Esmeralda Turva',
  },

  // QUADRANTES INTERMEDIÁRIOS SUDESTE (Pântano -> Ruínas/Santuário)
  {
    x: 1,
    y: -1,
    name: 'Ponte Quebrada do Leste',
    biome: 'ancient_ruins',
    levelRange: [9, 12],
    description: 'Ruínas alagadas conectando os canais de Noxar aos pátios do sul.',
    monsterTypes: ['skeleton', 'zombie', 'gargoyle'],
    resourceKind: 'minerio',
    resourceName: 'Ferro Oxidado',
  },
  {
    x: 2,
    y: -1,
    name: 'Catacumbas Afundadas',
    biome: 'noxar_swamp',
    levelRange: [10, 13],
    description: 'Arcos submersos onde cultistas erguem rituais em nome das sombras.',
    monsterTypes: ['shadow_creature', 'skeleton', 'demon'],
    resourceKind: 'cristal',
    resourceName: 'Quartzo Negro',
  },
  {
    x: 1,
    y: -2,
    name: 'Alameda dos Pilares Dourados',
    biome: 'aetherion_sanctuary',
    levelRange: [12, 15],
    description: 'Estrada cerimonial de mármore levando ao Santuário de Aetherion.',
    monsterTypes: ['gargoyle', 'shadow_creature', 'skeleton'],
    resourceKind: 'minerio',
    resourceName: 'Ouro Velado',
  },
  {
    x: 2,
    y: -2,
    name: 'Observatório Caído do Sol',
    biome: 'aetherion_sanctuary',
    levelRange: [14, 17],
    description: 'Antigo mirante celestial onde o brilho solar disputa espaço com o vazio.',
    monsterTypes: ['gargoyle', 'demon', 'shadow_creature'],
    resourceKind: 'cristal',
    resourceName: 'Fragmento Astral',
  },

  // QUADRANTES INTERMEDIÁRIOS SUDOESTE (Ruínas/Santuário -> Vulcão/Glacius)
  {
    x: -1,
    y: -1,
    name: 'Ravina de Cinzas Antigas',
    biome: 'ancient_ruins',
    levelRange: [14, 17],
    description: 'Fenda rochosa entre as ruínas do sul e os rios de magma de Ignar.',
    monsterTypes: ['orc', 'skeleton', 'gargoyle'],
    resourceKind: 'minerio',
    resourceName: 'Basalto Esculpido',
  },
  {
    x: -2,
    y: -1,
    name: 'Forja Fria de Obsidiana',
    biome: 'ignar_volcanic',
    levelRange: [18, 21],
    description: 'Encosta onde vapor vulcânico encontra os ventos cortantes do oeste.',
    monsterTypes: ['demon', 'orc', 'gargoyle'],
    resourceKind: 'minerio',
    resourceName: 'Ferro Vulcânico',
  },
  {
    x: -1,
    y: -2,
    name: 'Escadaria de Âmbar Quebrado',
    biome: 'aetherion_sanctuary',
    levelRange: [15, 18],
    description: 'Degraus monumentais que descem do templo em direção às planícies de fogo.',
    monsterTypes: ['gargoyle', 'orc', 'shadow_creature'],
    resourceKind: 'cristal',
    resourceName: 'Âmbar Sagrado',
  },
  {
    x: -2,
    y: -2,
    name: 'Cratera do Gelo Ardente',
    biome: 'ignar_volcanic',
    levelRange: [20, 24],
    description: 'Anomalia elemental no extremo sudoeste onde fogo e geada se chocam.',
    monsterTypes: ['demon', 'shadow_creature', 'gargoyle'],
    resourceKind: 'cristal',
    resourceName: 'Núcleo de Brasa',
  },

  // QUADRANTES INTERMEDIÁRIOS NOROESTE (Floresta -> Vulcão/Glacius)
  {
    x: -1,
    y: 1,
    name: 'Bosque Queimado da Fronteira',
    biome: 'cursed_forest',
    levelRange: [12, 16],
    description: 'Árvores carbonizadas marcam a fronteira entre a floresta e o domínio de Ignar.',
    monsterTypes: ['orc', 'shadow_wolf', 'goblin'],
    resourceKind: 'madeira',
    resourceName: 'Lenha de Cinza',
  },
  {
    x: -2,
    y: 1,
    name: 'Desfiladeiro do Vento Branco',
    biome: 'glacius_peaks',
    levelRange: [19, 23],
    description: 'Passagem escarpada varrida por tempestades de neve rumo aos Picos de Glacius.',
    monsterTypes: ['shadow_wolf', 'gargoyle', 'demon'],
    resourceKind: 'minerio',
    resourceName: 'Prata Ártica',
  },
  {
    x: -1,
    y: 2,
    name: 'Sendas de Geada e Névoa',
    biome: 'glacius_peaks',
    levelRange: [16, 20],
    description: 'Caminho boreal onde a neblina da floresta se cristaliza em gelo fino.',
    monsterTypes: ['shadow_wolf', 'skeleton', 'shadow_creature'],
    resourceKind: 'erva',
    resourceName: 'Flor Boreal',
  },
  {
    x: -2,
    y: 2,
    name: 'Cidadela do Zero Absoluto',
    biome: 'glacius_peaks',
    levelRange: [22, 25],
    description: 'Extremo noroeste congelado de Darkoria, lar das feras mais temidas da grade.',
    monsterTypes: ['demon', 'shadow_creature', 'gargoyle', 'orc'],
    resourceKind: 'cristal',
    resourceName: 'Safira Eterna',
  },

  // =========================================================================
  // ANEL EXTERNO 7x7 (24 novos setores em x = ±3 ou y = ±3) — 49 setores no total
  // =========================================================================

  // TEMPLO CELESTIAL (AETHERION) — (0, -3) e (0, 3) com Zaaps desbloqueáveis
  {
    x: 0,
    y: -3,
    name: 'Pátio dos Pilares Solares',
    biome: 'aetherion_sanctuary',
    levelRange: [26, 30],
    hasZaap: true,
    description: 'Templo Celestial ao sul. Pilares solares guardam o primeiro juramento de Aetherion.',
    monsterTypes: ['gargoyle', 'shadow_creature', 'demon'],
    resourceKind: 'cristal',
    resourceName: 'Cristal Solar',
  },
  {
    x: 0,
    y: 3,
    name: 'Trono do Arauto de Solaris',
    biome: 'aetherion_sanctuary',
    levelRange: [30, 35],
    hasZaap: true,
    description: 'Ápice sagrado ao norte onde os cristais corrompidos por Azrak protegem o Arauto de Solaris.',
    monsterTypes: ['demon', 'gargoyle', 'shadow_creature', 'orc'],
    resourceKind: 'cristal',
    resourceName: 'Essência Estelar',
  },

  // VULCÃO PERDIDO (IGNAR) — (2..3, -3..-1)
  {
    x: 2,
    y: -3,
    name: 'Fenda das Cinzas Eternas',
    biome: 'ignar_volcanic',
    levelRange: [24, 28],
    description: 'Fissuras de magma cortam o solo vulcânico. Ficar parado sobre a lava causa dano contínuo.',
    monsterTypes: ['demon', 'orc', 'gargoyle'],
    resourceKind: 'minerio',
    resourceName: 'Minério de Magma',
  },
  {
    x: 3,
    y: -3,
    name: 'Forja Ancestral de Ignar',
    biome: 'ignar_volcanic',
    levelRange: [28, 34],
    description: 'Coração incandescente do Vulcão Perdido onde repousa a bigorna ancestral de Torin.',
    monsterTypes: ['demon', 'gargoyle', 'orc'],
    resourceKind: 'minerio',
    resourceName: 'Ferro Vulcânico Puro',
  },
  {
    x: 3,
    y: -2,
    name: 'Câmara dos Núcleos Magmáticos',
    biome: 'ignar_volcanic',
    levelRange: [26, 30],
    hasZaap: true,
    description: 'Elites vulcânicos guardam os núcleos magmáticos ao lado do Portal Zaap do Vulcão.',
    monsterTypes: ['demon', 'orc', 'shadow_creature'],
    resourceKind: 'minerio',
    resourceName: 'Núcleo Incandescente',
  },
  {
    x: 3,
    y: -1,
    name: 'Encosta da Escória Ardente',
    biome: 'ignar_volcanic',
    levelRange: [22, 26],
    description: 'Rios de lava solidificada cercam as trincheiras dos guardas demoníacos.',
    monsterTypes: ['orc', 'demon', 'skeleton'],
    resourceKind: 'minerio',
    resourceName: 'Obsidiana Quente',
  },

  // VALE CONGELADO (GLACIUS) — (-3..-2, -3..-1)
  {
    x: -2,
    y: -3,
    name: 'Ravina do Sopro Ártico',
    biome: 'glacius_peaks',
    levelRange: [24, 28],
    description: 'Ventos cortantes aplicam nevasca (-15% velocidade) aos aventureiros sem proteção.',
    monsterTypes: ['shadow_wolf', 'gargoyle', 'demon'],
    resourceKind: 'cristal',
    resourceName: 'Gelo Eterno',
  },
  {
    x: -3,
    y: -3,
    name: 'Santuário dos Espelhos de Gelo',
    biome: 'glacius_peaks',
    levelRange: [28, 34],
    description: 'Três espelhos glaciais alinham a luz boreal para revelar a pista final de Glacius.',
    monsterTypes: ['gargoyle', 'demon', 'shadow_creature'],
    resourceKind: 'cristal',
    resourceName: 'Cristal Boreal',
  },
  {
    x: -3,
    y: -2,
    name: 'Bastião do Saqueador Glacial',
    biome: 'glacius_peaks',
    levelRange: [26, 30],
    hasZaap: true,
    description: 'Fortaleza gélida com Portal Zaap do Vale Congelado dominada pelo Saqueador Glacial.',
    monsterTypes: ['orc', 'gargoyle', 'shadow_wolf'],
    resourceKind: 'cristal',
    resourceName: 'Safira Glacial',
  },
  {
    x: -3,
    y: -1,
    name: 'Trilha da Geada Cortante',
    biome: 'glacius_peaks',
    levelRange: [22, 26],
    description: 'Pinheiros petrificados em gelo ecoam o lamento da sentinela perdida.',
    monsterTypes: ['shadow_wolf', 'skeleton', 'gargoyle'],
    resourceKind: 'madeira',
    resourceName: 'Lenha Congelada',
  },

  // FLORESTA SOMBRIA (NOXAR) — (-3..-2, 1..3)
  {
    x: -3,
    y: 1,
    name: 'Matagal das Sombras Rastejantes',
    biome: 'noxar_swamp',
    levelRange: [22, 26],
    description: 'Espectros emboscadores permanecem translúcidos até se aproximarem do herói.',
    monsterTypes: ['shadow_creature', 'shadow_wolf', 'skeleton'],
    resourceKind: 'erva',
    resourceName: 'Raiz Sombria',
  },
  {
    x: -3,
    y: 2,
    name: 'Bosque dos Espectros',
    biome: 'noxar_swamp',
    levelRange: [26, 30],
    hasZaap: true,
    description: 'Neblina densa da Floresta Sombria com Portal Zaap oculto entre as lanternas rúnicas.',
    monsterTypes: ['shadow_creature', 'giant_spider', 'skeleton'],
    resourceKind: 'erva',
    resourceName: 'Flor do Eclipse',
  },
  {
    x: -3,
    y: 3,
    name: 'Obelisco do Véu Rompido',
    biome: 'noxar_swamp',
    levelRange: [28, 34],
    description: 'Marco corrompido no extremo noroeste onde os sussurros de Noxar se concentram.',
    monsterTypes: ['shadow_creature', 'demon', 'skeleton'],
    resourceKind: 'cristal',
    resourceName: 'Fragmento Abissal',
  },
  {
    x: -2,
    y: 3,
    name: 'Vereda da Penumbra',
    biome: 'noxar_swamp',
    levelRange: [24, 28],
    description: 'Estrada de troncos ocos cercada por olhos brilhantes na névoa violeta.',
    monsterTypes: ['shadow_creature', 'goblin', 'shadow_wolf'],
    resourceKind: 'madeira',
    resourceName: 'Madeira do Véu',
  },

  // FLORESTA ANCESTRAL (SYLVARA) — (1..3, 1..3)
  {
    x: 1,
    y: 3,
    name: 'Alameda da Seiva Dourada',
    biome: 'ancient_ruins',
    levelRange: [22, 26],
    description: 'Esporos rúnicos florescem entre as raízes gigantes e regeneram monstros próximos.',
    monsterTypes: ['goblin', 'giant_spider', 'orc'],
    resourceKind: 'erva',
    resourceName: 'Erva Ancestral',
  },
  {
    x: 2,
    y: 3,
    name: 'Grove dos Guardiões de Casca',
    biome: 'ancient_ruins',
    levelRange: [26, 30],
    description: 'Ruinária viva tomada por musgo esmeralda e profanadores de seiva.',
    monsterTypes: ['orc', 'giant_spider', 'gargoyle'],
    resourceKind: 'madeira',
    resourceName: 'Cerne Esmeralda',
  },
  {
    x: 3,
    y: 3,
    name: 'Nascente Esmeralda de Sylvara',
    biome: 'ancient_ruins',
    levelRange: [28, 34],
    hasZaap: true,
    description: 'Fonte sagrada da Floresta Ancestral com Portal Zaap e a essência final de Sylvara.',
    monsterTypes: ['gargoyle', 'giant_spider', 'orc', 'demon'],
    resourceKind: 'erva',
    resourceName: 'Lótus de Sylvara',
  },
  {
    x: 3,
    y: 2,
    name: 'Terraço das Raízes Sussurrantes',
    biome: 'ancient_ruins',
    levelRange: [24, 28],
    description: 'Degraus de pedra antiga recobertos por esporos curativos.',
    monsterTypes: ['giant_spider', 'goblin', 'shadow_wolf'],
    resourceKind: 'erva',
    resourceName: 'Seiva Viva',
  },
  {
    x: 3,
    y: 1,
    name: 'Fronteira do Musgo Luminoso',
    biome: 'ancient_ruins',
    levelRange: [20, 24],
    description: 'Transição entre os campos orientais e o coração selvagem da Floresta Ancestral.',
    monsterTypes: ['goblin', 'orc', 'giant_spider'],
    resourceKind: 'madeira',
    resourceName: 'Tronco Rúnico',
  },

  // SETORES DE CONEXÃO DO ANEL EXTERNO (x=±3, y=0 e x=±1, y=±3)
  {
    x: -1,
    y: -3,
    name: 'Escarpa do Gelo Meridional',
    biome: 'glacius_peaks',
    levelRange: [22, 26],
    description: 'Corredor frio que liga o Vale Congelado ao Pátio dos Pilares Solares.',
    monsterTypes: ['shadow_wolf', 'gargoyle', 'skeleton'],
    resourceKind: 'cristal',
    resourceName: 'Quartzo Gélido',
  },
  {
    x: 1,
    y: -3,
    name: 'Desfiladeiro das Brasas',
    biome: 'ignar_volcanic',
    levelRange: [22, 26],
    description: 'Passagem vulcânica entre o Vulcão Perdido e os degraus do Templo Celestial.',
    monsterTypes: ['orc', 'demon', 'goblin'],
    resourceKind: 'minerio',
    resourceName: 'Basalto Rubro',
  },
  {
    x: -1,
    y: 3,
    name: 'Mirante da Aurora Sombria',
    biome: 'noxar_swamp',
    levelRange: [24, 28],
    description: 'Ponto de encontro entre a penumbra de Noxar e a luz dourada de Aetherion.',
    monsterTypes: ['shadow_creature', 'gargoyle', 'shadow_wolf'],
    resourceKind: 'erva',
    resourceName: 'Musgo Lunar',
  },
  {
    x: -3,
    y: 0,
    name: 'Passagem do Crepúsculo Frio',
    biome: 'glacius_peaks',
    levelRange: [20, 24],
    description: 'Vale estreito onde a nevasca encontra as primeiras sombras de Noxar.',
    monsterTypes: ['shadow_wolf', 'shadow_creature', 'skeleton'],
    resourceKind: 'cristal',
    resourceName: 'Opala Sombria',
  },
  {
    x: 3,
    y: 0,
    name: 'Fenda de Cinza e Folhagem',
    biome: 'ignar_volcanic',
    levelRange: [20, 24],
    description: 'Fronteira leste onde o solo aquecido do vulcão encontra a Floresta Ancestral.',
    monsterTypes: ['orc', 'demon', 'giant_spider'],
    resourceKind: 'minerio',
    resourceName: 'Enxofre Dourado',
  },
];

function buildNeighbors(x: number, y: number): WorldMapTile['neighbors'] {
  const north = getNeighborCoords({ x, y }, 'north');
  const south = getNeighborCoords({ x, y }, 'south');
  const east = getNeighborCoords({ x, y }, 'east');
  const west = getNeighborCoords({ x, y }, 'west');
  return {
    north: north ? makeTileId(north.x, north.y) : undefined,
    south: south ? makeTileId(south.x, south.y) : undefined,
    east: east ? makeTileId(east.x, east.y) : undefined,
    west: west ? makeTileId(west.x, west.y) : undefined,
  };
}

function buildResourceNodes(bp: RawTileBlueprint): WorldResourceNode[] {
  if (bp.isSafeZone || !bp.resourceKind || !bp.resourceName) return [];
  const seed = Math.abs(bp.x * 17 + bp.y * 31);
  return [
    {
      id: `res_${makeTileId(bp.x, bp.y)}_1`,
      name: bp.resourceName,
      kind: bp.resourceKind,
      xPct: 0.22 + ((seed % 5) * 0.025),
      yPct: 0.26 + (((seed + 2) % 5) * 0.025),
    },
    {
      id: `res_${makeTileId(bp.x, bp.y)}_2`,
      name: bp.resourceName,
      kind: bp.resourceKind,
      xPct: 0.72 - (((seed + 1) % 4) * 0.025),
      yPct: 0.72 - (((seed + 3) % 4) * 0.025),
    },
  ];
}

function buildMonsterGroups(bp: RawTileBlueprint): WorldMonsterGroup[] {
  if (bp.isSafeZone || !bp.monsterTypes || bp.monsterTypes.length === 0) return [];
  const [minLv, maxLv] = bp.levelRange;
  const midLv = Math.round((minLv + maxLv) * 0.5);
  return bp.monsterTypes.map((mType, idx) => ({
    id: `grp_${makeTileId(bp.x, bp.y)}_${idx}`,
    monsterType: mType,
    count: idx === 0 ? 8 : 6,
    level: idx === bp.monsterTypes!.length - 1 ? maxLv : idx === 0 ? minLv : midLv,
    isElite: idx === bp.monsterTypes!.length - 1 && maxLv >= 6,
  }));
}

export const WORLD_MAP_TILES: WorldMapTile[] = RAW_BLUEPRINTS.map((bp) => {
  const biomeMeta = WORLD_BIOME_META[bp.biome];
  const id = makeTileId(bp.x, bp.y);
  const npcs: WorldNpcDefinition[] = bp.isSafeZone
    ? BASTILHA_NPCS
    : bp.hasZaap
      ? [
          {
            id: `zaap_${id}`,
            name: 'Portal Zaap',
            title: 'Rede de Teletransporte',
            role: 'zaap',
            xPct: 0.5,
            yPct: 0.5,
            accentColor: '#38BDF8',
            greeting: `Portal Zaap de ${bp.name} desbloqueado!`,
            actionLabel: 'Viajar (Zaap)',
          },
        ]
      : [];

  return {
    id,
    coords: { x: bp.x, y: bp.y },
    name: bp.name,
    biome: bp.biome,
    biomeLabel: biomeMeta.label,
    mapId: biomeMeta.mapId,
    levelRange: bp.levelRange,
    isSafeZone: Boolean(bp.isSafeZone),
    neighbors: buildNeighbors(bp.x, bp.y),
    hasZaap: Boolean(bp.hasZaap),
    accentColor: biomeMeta.color,
    description: bp.description,
    npcs,
    resourceNodes: buildResourceNodes(bp),
    monsterGroups: buildMonsterGroups(bp),
  };
});

export const WORLD_MAP_BY_COORDS: Record<string, WorldMapTile> = WORLD_MAP_TILES.reduce(
  (acc, tile) => {
    acc[getWorldCoordsKey(tile.coords)] = tile;
    return acc;
  },
  {} as Record<string, WorldMapTile>
);

export const WORLD_MAP_BY_ID: Record<string, WorldMapTile> = WORLD_MAP_TILES.reduce(
  (acc, tile) => {
    acc[tile.id] = tile;
    return acc;
  },
  {} as Record<string, WorldMapTile>
);

export function getWorldTileByCoords(x: number, y: number): WorldMapTile | null {
  const key = `${Math.round(x)},${Math.round(y)}`;
  return WORLD_MAP_BY_COORDS[key] ?? null;
}

export function getWorldTileById(id: string): WorldMapTile | null {
  return WORLD_MAP_BY_ID[id] ?? getSeason2TileById(id) ?? null;
}

export function getDefaultWorldCoords(): WorldCoords {
  return { x: 0, y: 0 };
}

export function getDefaultUnlockedZaaps(): string[] {
  return ['0,0'];
}

export function getDefaultDiscoveredMaps(): string[] {
  return ['0,0'];
}

export const WORLD_ZAAP_TILES: WorldMapTile[] = WORLD_MAP_TILES.filter((t) => t.hasZaap);

export function getResourceMaterialForNode(kind: WorldResourceNode['kind']): {
  itemId: string;
  name: string;
  color: string;
  shortLabel: string;
} {
  if (kind === 'minerio') {
    return { itemId: 'mat_dark_ore', name: 'Minério Sombrio', color: '#F59E0B', shortLabel: 'Minério' };
  }
  if (kind === 'cristal') {
    return { itemId: 'mat_ancient_scale', name: 'Escama Antiga', color: '#38BDF8', shortLabel: 'Escama' };
  }
  return { itemId: 'mat_arcane_herb', name: 'Erva Arcana', color: '#34D399', shortLabel: 'Erva' };
}
