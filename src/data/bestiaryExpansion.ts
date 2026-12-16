import type { MonsterTypeId, WorldBiomeId } from '../types/game.ts';
import { WORLD_MAP_TILES, getWorldCoordsKey } from './worldMap.ts';

export type BestiaryRegionId =
  | 'volcanic'
  | 'glacial'
  | 'ancestral_forest'
  | 'shadow'
  | 'celestial';

export type BestiaryRarityTier =
  | 'comum'
  | 'incomum'
  | 'raro'
  | 'elite'
  | 'lendario'
  | 'chefe';

export type BestiaryBehaviorId =
  | 'stalk_surround'
  | 'ranged'
  | 'flying_swoop'
  | 'leap_pounce'
  | 'ambush_stealth'
  | 'summoner'
  | 'protect_allies'
  | 'territory_guard'
  | 'flee_call_reinforcements'
  | 'multi_phase_transform';

export interface BestiaryTierMeta {
  id: BestiaryRarityTier;
  label: string;
  color: string;
  hpMult: number;
  damageMult: number;
  defensePct: number;
  speedMult: number;
  xpMult: number;
  goldMult: number;
  materialDropChance: number;
  equipmentDropChance: number;
}

export const BESTIARY_TIER_META: Record<BestiaryRarityTier, BestiaryTierMeta> = {
  comum: {
    id: 'comum',
    label: 'Comum',
    color: '#94A3B8',
    hpMult: 1.0,
    damageMult: 1.0,
    defensePct: 0.04,
    speedMult: 1.0,
    xpMult: 1.0,
    goldMult: 1.0,
    materialDropChance: 0.3,
    equipmentDropChance: 0.04,
  },
  incomum: {
    id: 'incomum',
    label: 'Incomum',
    color: '#22C55E',
    hpMult: 1.28,
    damageMult: 1.16,
    defensePct: 0.08,
    speedMult: 1.04,
    xpMult: 1.35,
    goldMult: 1.3,
    materialDropChance: 0.48,
    equipmentDropChance: 0.09,
  },
  raro: {
    id: 'raro',
    label: 'Raro',
    color: '#38BDF8',
    hpMult: 1.62,
    damageMult: 1.32,
    defensePct: 0.12,
    speedMult: 1.08,
    xpMult: 1.85,
    goldMult: 1.75,
    materialDropChance: 0.65,
    equipmentDropChance: 0.18,
  },
  elite: {
    id: 'elite',
    label: 'Elite',
    color: '#A855F7',
    hpMult: 2.05,
    damageMult: 1.5,
    defensePct: 0.16,
    speedMult: 1.06,
    xpMult: 2.5,
    goldMult: 2.35,
    materialDropChance: 0.8,
    equipmentDropChance: 0.28,
  },
  lendario: {
    id: 'lendario',
    label: 'Lendário',
    color: '#F59E0B',
    hpMult: 2.65,
    damageMult: 1.72,
    defensePct: 0.2,
    speedMult: 1.1,
    xpMult: 3.6,
    goldMult: 3.2,
    materialDropChance: 0.92,
    equipmentDropChance: 0.42,
  },
  chefe: {
    id: 'chefe',
    label: 'Chefe',
    color: '#EF4444',
    hpMult: 4.1,
    damageMult: 2.05,
    defensePct: 0.24,
    speedMult: 1.05,
    xpMult: 6.0,
    goldMult: 5.5,
    materialDropChance: 1.0,
    equipmentDropChance: 0.85,
  },
};

export const BESTIARY_BEHAVIOR_LABELS: Record<BestiaryBehaviorId, string> = {
  stalk_surround: 'Persegue e cerca o alvo em bando',
  ranged: 'Mantém distância e ataca com projéteis elementais',
  flying_swoop: 'Sobrevoa a arena e mergulha em rasante',
  leap_pounce: 'Salta rapidamente sobre a posição do jogador',
  ambush_stealth: 'Oculta-se e desfere emboscada surpresa',
  summoner: 'Invoca aliados menores durante o combate',
  protect_allies: 'Protege criaturas aliadas com aura/escudo',
  territory_guard: 'Defende território com golpes pesados de área',
  flee_call_reinforcements: 'Recua ferido e chama reforços próximos',
  multi_phase_transform: 'Muda de fase e padrão de ataque ao perder vida',
};

export interface BestiaryRewardTable {
  goldRange: [number, number];
  xpBase: number;
  crystalChance: number;
  materials: string[];
  fragments: string[];
  equipmentTierMin: 'comum' | 'incomum' | 'raro' | 'epico' | 'lendario';
  containsEggOrDragon: false;
}

export interface BossPhaseSpec {
  phase: 1 | 2 | 3;
  hpThresholdPct: number;
  name: string;
  attackPattern: string;
  specialAbility: string;
}

export interface ExpandedCreatureDef {
  id: string;
  name: string;
  region: BestiaryRegionId;
  tier: BestiaryRarityTier;
  behavior: BestiaryBehaviorId;
  /** Reuses existing procedural 3D skeleton/rig with custom anatomy scale & PBR palette */
  baseArchetype: MonsterTypeId;
  silhouette: 'biped' | 'quadruped' | 'arachnid' | 'winged' | 'colossus' | 'serpent';
  scaleMult: number;
  baseHp: number;
  baseDamage: number;
  baseSpeed: number;
  defensePct: number;
  primaryColor: string;
  secondaryColor: string;
  emissiveColor: string;
  roughness: number;
  metalness: number;
  flyingHeight?: number;
  description: string;
  rewards: BestiaryRewardTable;
  isRegionalBoss?: boolean;
  bossIntroTitle?: string;
  bossIntroQuote?: string;
  bossPhases?: BossPhaseSpec[];
}

export interface ScaledCreatureStats {
  hp: number;
  damage: number;
  defensePct: number;
  speed: number;
  xp: number;
  goldAvg: number;
}

/**
 * Balanced scaling by region tier, map level, and player level (never unfair HP sponges).
 */
export function computeScaledCreatureStats(
  creature: ExpandedCreatureDef,
  regionLevel: number,
  playerLevel: number
): ScaledCreatureStats {
  const tierMeta = BESTIARY_TIER_META[creature.tier];
  const effectiveLevel = Math.max(1, Math.round(regionLevel * 0.65 + playerLevel * 0.35));
  const levelScale = 1 + (effectiveLevel - 1) * 0.085;
  const hp = Math.round(creature.baseHp * tierMeta.hpMult * levelScale);
  const damage = Math.round(creature.baseDamage * tierMeta.damageMult * (1 + (effectiveLevel - 1) * 0.06));
  const defensePct = Math.min(0.45, +(creature.defensePct + tierMeta.defensePct).toFixed(3));
  const speed = Math.round(creature.baseSpeed * tierMeta.speedMult);
  const xp = Math.round(creature.rewards.xpBase * tierMeta.xpMult * (1 + (effectiveLevel - 1) * 0.05));
  const goldAvg = Math.round(
    ((creature.rewards.goldRange[0] + creature.rewards.goldRange[1]) * 0.5) * tierMeta.goldMult
  );
  return { hp, damage, defensePct, speed, xp, goldAvg };
}

export const EXPANDED_BESTIARY_CREATURES: ExpandedCreatureDef[] = [
  // ================= REGIÃO VULCÂNICA (IGNAR) =================
  {
    id: 'lava_spider',
    name: 'Aranha de Lava',
    region: 'volcanic',
    tier: 'comum',
    behavior: 'leap_pounce',
    baseArchetype: 'giant_spider',
    silhouette: 'arachnid',
    scaleMult: 1.05,
    baseHp: 68,
    baseDamage: 14,
    baseSpeed: 132,
    defensePct: 0.04,
    primaryColor: '#3B120C',
    secondaryColor: '#EA580C',
    emissiveColor: '#FF5500',
    roughness: 0.68,
    metalness: 0.22,
    description: 'Aracnídeo de quitina basáltica com abdômen incandescente que salta sobre a presa.',
    rewards: {
      goldRange: [12, 24],
      xpBase: 32,
      crystalChance: 0,
      materials: ['Quitina Basáltica', 'Pó de Enxofre'],
      fragments: ['Fragmento Ígneo'],
      equipmentTierMin: 'comum',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'incandescent_lizard',
    name: 'Lagarto Incandescente',
    region: 'volcanic',
    tier: 'incomum',
    behavior: 'stalk_surround',
    baseArchetype: 'shadow_wolf',
    silhouette: 'quadruped',
    scaleMult: 1.15,
    baseHp: 82,
    baseDamage: 16,
    baseSpeed: 148,
    defensePct: 0.06,
    primaryColor: '#7C2D12',
    secondaryColor: '#F59E0B',
    emissiveColor: '#FB923C',
    roughness: 0.52,
    metalness: 0.3,
    description: 'Réptil ágil de escamas aquecidas que caça em matilha cercando o herói.',
    rewards: {
      goldRange: [18, 34],
      xpBase: 44,
      crystalChance: 0.02,
      materials: ['Escama Calcinada', 'Brasa Densa'],
      fragments: ['Fragmento Ígneo'],
      equipmentTierMin: 'incomum',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'magma_demon',
    name: 'Demônio de Magma',
    region: 'volcanic',
    tier: 'elite',
    behavior: 'summoner',
    baseArchetype: 'demon',
    silhouette: 'biped',
    scaleMult: 1.32,
    baseHp: 145,
    baseDamage: 24,
    baseSpeed: 112,
    defensePct: 0.1,
    primaryColor: '#450A0A',
    secondaryColor: '#DC2626',
    emissiveColor: '#F97316',
    roughness: 0.45,
    metalness: 0.38,
    description: 'Conjurador vulcânico com veias de lava que invoca aranhas de magma menores.',
    rewards: {
      goldRange: [38, 64],
      xpBase: 86,
      crystalChance: 0.06,
      materials: ['Núcleo de Magma', 'Chifre de Obsidiana'],
      fragments: ['Fragmento Ígneo', 'Estilhaço Vulcânico'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'volcanic_colossus',
    name: 'Colosso Vulcânico',
    region: 'volcanic',
    tier: 'lendario',
    behavior: 'territory_guard',
    baseArchetype: 'orc',
    silhouette: 'colossus',
    scaleMult: 1.72,
    baseHp: 210,
    baseDamage: 30,
    baseSpeed: 84,
    defensePct: 0.16,
    primaryColor: '#292524',
    secondaryColor: '#B91C1C',
    emissiveColor: '#FF6B00',
    roughness: 0.78,
    metalness: 0.42,
    description: 'Guardião gigante de obsidiana que protege as crateras com ondas sísmicas.',
    rewards: {
      goldRange: [70, 115],
      xpBase: 140,
      crystalChance: 0.1,
      materials: ['Placa de Basalto', 'Essência Vulcânica'],
      fragments: ['Fragmento Ígneo', 'Runa do Fogo'],
      equipmentTierMin: 'epico',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'corrupted_ash_dragon',
    name: 'Dragão Corrompido das Cinzas',
    region: 'volcanic',
    tier: 'chefe',
    behavior: 'flying_swoop',
    baseArchetype: 'gargoyle',
    silhouette: 'winged',
    scaleMult: 2.35,
    baseHp: 320,
    baseDamage: 36,
    baseSpeed: 124,
    defensePct: 0.18,
    primaryColor: '#1C1917',
    secondaryColor: '#991B1B',
    emissiveColor: '#FF4500',
    roughness: 0.42,
    metalness: 0.48,
    flyingHeight: 2.2,
    description: 'Draconiano corrompido pelas cinzas de Azrak. Não concede ovo nem dragão companheiro.',
    isRegionalBoss: true,
    bossIntroTitle: 'Senhor das Cinzas Corrompidas',
    bossIntroQuote: 'As chamas que restaram aqui só servem à ruína!',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Voo das Brasas',
        attackPattern: 'Rasantes diagonais e rajadas de fogo',
        specialAbility: 'Chuva de Cinzas',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Fúria de Obsidiana',
        attackPattern: 'Fissuras de magma + invocação de Lagartos Incandescentes',
        specialAbility: 'Erupção da Caldeira',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Coração em Colapso',
        attackPattern: 'Combo de mergulho flamejante e anel de choque duplo',
        specialAbility: 'Supernova de Cinzas',
      },
    ],
    rewards: {
      goldRange: [180, 290],
      xpBase: 320,
      crystalChance: 0.35,
      materials: ['Cinza Ancestral', 'Núcleo de Obsidiana', 'Coração de Basalto'],
      fragments: ['Fragmento do Guardião Ígneo'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },

  // ================= REGIÃO GLACIAL (GLACIUS) =================
  {
    id: 'glacial_wolf',
    name: 'Lobo Glacial',
    region: 'glacial',
    tier: 'comum',
    behavior: 'stalk_surround',
    baseArchetype: 'shadow_wolf',
    silhouette: 'quadruped',
    scaleMult: 1.08,
    baseHp: 64,
    baseDamage: 14,
    baseSpeed: 158,
    defensePct: 0.04,
    primaryColor: '#1E3A5F',
    secondaryColor: '#BAE6FD',
    emissiveColor: '#38BDF8',
    roughness: 0.62,
    metalness: 0.14,
    description: 'Predador de pelagem espessa que cerca intrusos sob a nevasca.',
    rewards: {
      goldRange: [12, 26],
      xpBase: 34,
      crystalChance: 0,
      materials: ['Pele Ártica', 'Presa de Gelo'],
      fragments: ['Fragmento Glacial'],
      equipmentTierMin: 'comum',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'crystal_spider',
    name: 'Aranha de Cristal',
    region: 'glacial',
    tier: 'incomum',
    behavior: 'ranged',
    baseArchetype: 'giant_spider',
    silhouette: 'arachnid',
    scaleMult: 1.12,
    baseHp: 76,
    baseDamage: 17,
    baseSpeed: 120,
    defensePct: 0.07,
    primaryColor: '#0C4A6E',
    secondaryColor: '#7DD3FC',
    emissiveColor: '#0EA5E9',
    roughness: 0.25,
    metalness: 0.55,
    description: 'Carapaça translúcida de gelo puro que dispara lascas cortantes à distância.',
    rewards: {
      goldRange: [20, 36],
      xpBase: 48,
      crystalChance: 0.03,
      materials: ['Cristal de Geada', 'Seda Gélida'],
      fragments: ['Fragmento Glacial'],
      equipmentTierMin: 'incomum',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'blizzard_specter',
    name: 'Espectro da Nevasca',
    region: 'glacial',
    tier: 'raro',
    behavior: 'ambush_stealth',
    baseArchetype: 'shadow_creature',
    silhouette: 'biped',
    scaleMult: 1.24,
    baseHp: 110,
    baseDamage: 22,
    baseSpeed: 142,
    defensePct: 0.08,
    primaryColor: '#082F49',
    secondaryColor: '#E0F2FE',
    emissiveColor: '#38BDF8',
    roughness: 0.28,
    metalness: 0.25,
    description: 'Dissolve-se na névoa gelada e surge às costas do jogador com um golpe gélido.',
    rewards: {
      goldRange: [30, 52],
      xpBase: 72,
      crystalChance: 0.05,
      materials: ['Essência de Nevasca', 'Vórtice Frio'],
      fragments: ['Fragmento Glacial', 'Runa Ártica'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'frozen_giant',
    name: 'Gigante Congelado',
    region: 'glacial',
    tier: 'elite',
    behavior: 'territory_guard',
    baseArchetype: 'orc',
    silhouette: 'colossus',
    scaleMult: 1.65,
    baseHp: 175,
    baseDamage: 27,
    baseSpeed: 88,
    defensePct: 0.14,
    primaryColor: '#1E293B',
    secondaryColor: '#67E8F9',
    emissiveColor: '#06B6D4',
    roughness: 0.56,
    metalness: 0.32,
    description: 'Colosso de gelo compacto que guarda os desfiladeiros árticos.',
    rewards: {
      goldRange: [42, 74],
      xpBase: 98,
      crystalChance: 0.07,
      materials: ['Bloco de Gelo Eterno', 'Manopla Quebrada'],
      fragments: ['Fragmento Glacial'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'ice_titan',
    name: 'Titã do Gelo',
    region: 'glacial',
    tier: 'chefe',
    behavior: 'multi_phase_transform',
    baseArchetype: 'elemental',
    silhouette: 'colossus',
    scaleMult: 2.3,
    baseHp: 310,
    baseDamage: 34,
    baseSpeed: 98,
    defensePct: 0.2,
    primaryColor: '#0F172A',
    secondaryColor: '#7DD3FC',
    emissiveColor: '#38BDF8',
    roughness: 0.24,
    metalness: 0.6,
    description: 'Monólito glacial ancestral capaz de congelar o solo e alterar sua forma.',
    isRegionalBoss: true,
    bossIntroTitle: 'Monarca do Zero Absoluto',
    bossIntroQuote: 'O tempo congela diante da minha coroa de cristal.',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Muralha Ártica',
        attackPattern: 'Impactos frontais e estilhaços radiais',
        specialAbility: 'Onda de Geada',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Armadura de Diamante',
        attackPattern: 'Escudo de cristal + invocação de Espectros da Nevasca',
        specialAbility: 'Prisão Glacial',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Inverno Eterno',
        attackPattern: 'Tempestade contínua de lanças de gelo',
        specialAbility: 'Zero Absoluto',
      },
    ],
    rewards: {
      goldRange: [190, 310],
      xpBase: 340,
      crystalChance: 0.35,
      materials: ['Coração Glacial', 'Safira Bruta', 'Essência do Norte'],
      fragments: ['Fragmento do Guardião Glacial'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },

  // ================= FLORESTA ANCESTRAL (SYLVARA) =================
  {
    id: 'root_guardian',
    name: 'Guardião de Raízes',
    region: 'ancestral_forest',
    tier: 'incomum',
    behavior: 'protect_allies',
    baseArchetype: 'zombie',
    silhouette: 'biped',
    scaleMult: 1.25,
    baseHp: 96,
    baseDamage: 15,
    baseSpeed: 90,
    defensePct: 0.1,
    primaryColor: '#14532D',
    secondaryColor: '#65A30D',
    emissiveColor: '#4ADE80',
    roughness: 0.86,
    metalness: 0.08,
    description: 'Entidade lenhosa que cria vínculos de proteção com outras criaturas da mata.',
    rewards: {
      goldRange: [18, 34],
      xpBase: 48,
      crystalChance: 0.02,
      materials: ['Casca Ancestral', 'Seiva Viva'],
      fragments: ['Fragmento Silvestre'],
      equipmentTierMin: 'incomum',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'thorn_predator',
    name: 'Predador Espinhoso',
    region: 'ancestral_forest',
    tier: 'raro',
    behavior: 'leap_pounce',
    baseArchetype: 'shadow_wolf',
    silhouette: 'quadruped',
    scaleMult: 1.22,
    baseHp: 102,
    baseDamage: 22,
    baseSpeed: 160,
    defensePct: 0.06,
    primaryColor: '#052E16',
    secondaryColor: '#84CC16',
    emissiveColor: '#22C55E',
    roughness: 0.72,
    metalness: 0.14,
    description: 'Fera vegetal veloz coberta de espinhos venenosos que salta entre arbustos.',
    rewards: {
      goldRange: [28, 48],
      xpBase: 68,
      crystalChance: 0.04,
      materials: ['Espinho Venenoso', 'Tendão de Cipó'],
      fragments: ['Fragmento Silvestre'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'ancestral_spider',
    name: 'Aranha Ancestral',
    region: 'ancestral_forest',
    tier: 'raro',
    behavior: 'summoner',
    baseArchetype: 'giant_spider',
    silhouette: 'arachnid',
    scaleMult: 1.4,
    baseHp: 124,
    baseDamage: 21,
    baseSpeed: 118,
    defensePct: 0.09,
    primaryColor: '#1A2E05',
    secondaryColor: '#A3E635',
    emissiveColor: '#10B981',
    roughness: 0.58,
    metalness: 0.24,
    description: 'Matriarca da floresta antiga que convoca ninhadas para cercar invasores.',
    rewards: {
      goldRange: [32, 56],
      xpBase: 76,
      crystalChance: 0.05,
      materials: ['Glândula de Veneno', 'Seda Esmeralda'],
      fragments: ['Fragmento Silvestre', 'Runa da Vida'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'green_darkness_entity',
    name: 'Entidade das Trevas Verdes',
    region: 'ancestral_forest',
    tier: 'elite',
    behavior: 'ambush_stealth',
    baseArchetype: 'shadow_creature',
    silhouette: 'biped',
    scaleMult: 1.38,
    baseHp: 148,
    baseDamage: 26,
    baseSpeed: 136,
    defensePct: 0.1,
    primaryColor: '#064E3B',
    secondaryColor: '#34D399',
    emissiveColor: '#10B981',
    roughness: 0.48,
    metalness: 0.26,
    description: 'Espírito corrompido pela seiva sombria que emerge repentinamente do solo.',
    rewards: {
      goldRange: [44, 72],
      xpBase: 94,
      crystalChance: 0.06,
      materials: ['Esporo Abissal', 'Folha de Jade Sombrio'],
      fragments: ['Fragmento Silvestre'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'forest_colossus',
    name: 'Colosso da Floresta',
    region: 'ancestral_forest',
    tier: 'chefe',
    behavior: 'multi_phase_transform',
    baseArchetype: 'orc',
    silhouette: 'colossus',
    scaleMult: 2.32,
    baseHp: 318,
    baseDamage: 35,
    baseSpeed: 94,
    defensePct: 0.19,
    primaryColor: '#14532D',
    secondaryColor: '#D97706',
    emissiveColor: '#4ADE80',
    roughness: 0.82,
    metalness: 0.16,
    description: 'Árvore-guerreira titânica que alterna entre defesa regenerativa e fúria de raízes.',
    isRegionalBoss: true,
    bossIntroTitle: 'Soberano das Raízes Antigas',
    bossIntroQuote: 'Cada passo seu desperta séculos de espinhos.',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Casca Férrea',
        attackPattern: 'Golpes de galho largo e raízes perfurantes',
        specialAbility: 'Abraço da Mata',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Flor Corrompida',
        attackPattern: 'Nuvem tóxica + invocação de Guardiões de Raízes',
        specialAbility: 'Bloom Venenoso',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Ira da Seiva',
        attackPattern: 'Terremotos consecutivos e chicotes espinhosos',
        specialAbility: 'Julgamento Ancestral',
      },
    ],
    rewards: {
      goldRange: [185, 300],
      xpBase: 335,
      crystalChance: 0.35,
      materials: ['Âmbar Milenar', 'Coração de Carvalho', 'Essência Verde'],
      fragments: ['Fragmento do Guardião Silvestre'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },

  // ================= REGIÃO SOMBRIA (NOXAR) =================
  {
    id: 'abyssal_specter',
    name: 'Espectro Abissal',
    region: 'shadow',
    tier: 'incomum',
    behavior: 'flying_swoop',
    baseArchetype: 'gargoyle',
    silhouette: 'winged',
    scaleMult: 1.18,
    baseHp: 84,
    baseDamage: 18,
    baseSpeed: 138,
    defensePct: 0.06,
    primaryColor: '#1E1B4B',
    secondaryColor: '#9333EA',
    emissiveColor: '#C084FC',
    roughness: 0.32,
    metalness: 0.28,
    flyingHeight: 1.6,
    description: 'Aparição planadora das fendas que ataca em mergulhos silenciosos.',
    rewards: {
      goldRange: [20, 38],
      xpBase: 52,
      crystalChance: 0.03,
      materials: ['Véu Sombrio', 'Pó de Obsidiana'],
      fragments: ['Fragmento Abissal'],
      equipmentTierMin: 'incomum',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'shadow_assassin',
    name: 'Assassino das Sombras',
    region: 'shadow',
    tier: 'raro',
    behavior: 'ambush_stealth',
    baseArchetype: 'skeleton',
    silhouette: 'biped',
    scaleMult: 1.12,
    baseHp: 98,
    baseDamage: 25,
    baseSpeed: 162,
    defensePct: 0.06,
    primaryColor: '#0F0A1C',
    secondaryColor: '#6D28D9',
    emissiveColor: '#A855F7',
    roughness: 0.44,
    metalness: 0.46,
    description: 'Lâmina fantasma que desaparece no véu noturno antes de atacar pelos flancos.',
    rewards: {
      goldRange: [30, 54],
      xpBase: 74,
      crystalChance: 0.05,
      materials: ['Lâmina Quebrada', 'Manto do Vazio'],
      fragments: ['Fragmento Abissal'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'soul_devourer',
    name: 'Devorador de Almas',
    region: 'shadow',
    tier: 'elite',
    behavior: 'flee_call_reinforcements',
    baseArchetype: 'demon',
    silhouette: 'biped',
    scaleMult: 1.35,
    baseHp: 142,
    baseDamage: 25,
    baseSpeed: 126,
    defensePct: 0.09,
    primaryColor: '#2E1065',
    secondaryColor: '#EC4899',
    emissiveColor: '#E879F9',
    roughness: 0.36,
    metalness: 0.38,
    description: 'Recua ao sofrer dano crítico e emite um lamento que atrai reforços sombrios.',
    rewards: {
      goldRange: [44, 76],
      xpBase: 98,
      crystalChance: 0.07,
      materials: ['Frasco de Almas', 'Selo Profano'],
      fragments: ['Fragmento Abissal', 'Runa Sombria'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'corrupted_knight',
    name: 'Cavaleiro Corrompido',
    region: 'shadow',
    tier: 'elite',
    behavior: 'protect_allies',
    baseArchetype: 'skeleton',
    silhouette: 'biped',
    scaleMult: 1.38,
    baseHp: 170,
    baseDamage: 26,
    baseSpeed: 102,
    defensePct: 0.16,
    primaryColor: '#18181B',
    secondaryColor: '#7E22CE',
    emissiveColor: '#A855F7',
    roughness: 0.38,
    metalness: 0.72,
    description: 'Guerreiro de armadura negra que bloqueia investidas e protege aliados próximos.',
    rewards: {
      goldRange: [48, 82],
      xpBase: 104,
      crystalChance: 0.07,
      materials: ['Aço Corrompido', 'Brasão Negro'],
      fragments: ['Fragmento Abissal'],
      equipmentTierMin: 'epico',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'abyss_horror',
    name: 'Horror do Abismo',
    region: 'shadow',
    tier: 'chefe',
    behavior: 'multi_phase_transform',
    baseArchetype: 'shadow_creature',
    silhouette: 'colossus',
    scaleMult: 2.4,
    baseHp: 340,
    baseDamage: 38,
    baseSpeed: 112,
    defensePct: 0.18,
    primaryColor: '#090412',
    secondaryColor: '#A855F7',
    emissiveColor: '#D946EF',
    roughness: 0.28,
    metalness: 0.5,
    description: 'Manifestação viva do vazio que distorce a luz e exige esquiva precisa.',
    isRegionalBoss: true,
    bossIntroTitle: 'Arconte da Fenda Negra',
    bossIntroQuote: 'Nenhuma lanterna sobrevive ao olhar do abismo.',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Véu de Ônix',
        attackPattern: 'Teletransportes curtos e cortes de sombra',
        specialAbility: 'Fenda Espectral',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Marcha dos Sem-Alma',
        attackPattern: 'Invocação de Assassinos das Sombras e ondas escuras',
        specialAbility: 'Colheita Sombria',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Eclipse Absoluto',
        attackPattern: 'Pulso abissal de três tempos em área',
        specialAbility: 'Singularidade do Vazio',
      },
    ],
    rewards: {
      goldRange: [210, 340],
      xpBase: 365,
      crystalChance: 0.38,
      materials: ['Núcleo do Vazio', 'Cristal de Ônix', 'Relíquia Abissal'],
      fragments: ['Fragmento do Guardião Abissal'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },

  // ================= REGIÃO CELESTIAL (AETHERION) =================
  {
    id: 'aether_sentinel',
    name: 'Sentinela do Éter',
    region: 'celestial',
    tier: 'incomum',
    behavior: 'territory_guard',
    baseArchetype: 'skeleton',
    silhouette: 'biped',
    scaleMult: 1.25,
    baseHp: 96,
    baseDamage: 19,
    baseSpeed: 108,
    defensePct: 0.12,
    primaryColor: '#334155',
    secondaryColor: '#FDE047',
    emissiveColor: '#38BDF8',
    roughness: 0.28,
    metalness: 0.78,
    description: 'Autômato sagrado forjado em ouro astral para vigiar pontes celestiais.',
    rewards: {
      goldRange: [26, 44],
      xpBase: 58,
      crystalChance: 0.04,
      materials: ['Liga Astral', 'Pena Luminosa'],
      fragments: ['Fragmento Celestial'],
      equipmentTierMin: 'incomum',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'stellar_griffin',
    name: 'Grifo Estelar',
    region: 'celestial',
    tier: 'raro',
    behavior: 'flying_swoop',
    baseArchetype: 'gargoyle',
    silhouette: 'winged',
    scaleMult: 1.38,
    baseHp: 118,
    baseDamage: 24,
    baseSpeed: 152,
    defensePct: 0.08,
    primaryColor: '#1E293B',
    secondaryColor: '#FBBF24',
    emissiveColor: '#FEF08A',
    roughness: 0.36,
    metalness: 0.44,
    flyingHeight: 1.85,
    description: 'Criatura alada majestosa que sobrevoa o templo e mergulha com garras solares.',
    rewards: {
      goldRange: [38, 66],
      xpBase: 82,
      crystalChance: 0.06,
      materials: ['Pena Estelar', 'Garra Solar'],
      fragments: ['Fragmento Celestial'],
      equipmentTierMin: 'raro',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'celestial_guardian',
    name: 'Guardião Celestial',
    region: 'celestial',
    tier: 'elite',
    behavior: 'protect_allies',
    baseArchetype: 'orc',
    silhouette: 'biped',
    scaleMult: 1.48,
    baseHp: 168,
    baseDamage: 27,
    baseSpeed: 108,
    defensePct: 0.16,
    primaryColor: '#1E293B',
    secondaryColor: '#EAB308',
    emissiveColor: '#60A5FA',
    roughness: 0.25,
    metalness: 0.82,
    description: 'Paladino etéreo que conjura escudos dourados em torno dos aliados.',
    rewards: {
      goldRange: [52, 90],
      xpBase: 112,
      crystalChance: 0.08,
      materials: ['Placa Dourada', 'Runa de Aether'],
      fragments: ['Fragmento Celestial'],
      equipmentTierMin: 'epico',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'astral_serpent',
    name: 'Serpente Astral',
    region: 'celestial',
    tier: 'lendario',
    behavior: 'ranged',
    baseArchetype: 'elemental',
    silhouette: 'serpent',
    scaleMult: 1.56,
    baseHp: 196,
    baseDamage: 32,
    baseSpeed: 132,
    defensePct: 0.14,
    primaryColor: '#0F172A',
    secondaryColor: '#38BDF8',
    emissiveColor: '#FDE047',
    roughness: 0.22,
    metalness: 0.65,
    flyingHeight: 1.35,
    description: 'Entidade serpentina de constelações vivas que dispara feixes precisos.',
    rewards: {
      goldRange: [78, 128],
      xpBase: 158,
      crystalChance: 0.12,
      materials: ['Escama Astral', 'Pó de Estrela'],
      fragments: ['Fragmento Celestial', 'Estilhaço do Éter'],
      equipmentTierMin: 'epico',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'light_colossus',
    name: 'Colosso de Luz',
    region: 'celestial',
    tier: 'chefe',
    behavior: 'multi_phase_transform',
    baseArchetype: 'elemental',
    silhouette: 'colossus',
    scaleMult: 2.42,
    baseHp: 356,
    baseDamage: 40,
    baseSpeed: 104,
    defensePct: 0.22,
    primaryColor: '#E2E8F0',
    secondaryColor: '#F59E0B',
    emissiveColor: '#FEF08A',
    roughness: 0.18,
    metalness: 0.85,
    description: 'Titã luminoso que testa o domínio absoluto de esquiva e posicionamento.',
    isRegionalBoss: true,
    bossIntroTitle: 'Bastião da Alvorada Eterna',
    bossIntroQuote: 'Somente quem domina a luz pode cruzar o Trono Partido.',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Julgamento Solar',
        attackPattern: 'Feixes lineares e anéis concêntricos',
        specialAbility: 'Lanternas do Éter',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Escudo das Constelações',
        attackPattern: 'Invocação de Sentinelas do Éter + rajadas orbitais',
        specialAbility: 'Vórtice Estelar',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Ascensão Radiante',
        attackPattern: 'Explosões sequenciais em cruz e sobrecarga luminosa',
        specialAbility: 'Nova Celestial',
      },
    ],
    rewards: {
      goldRange: [230, 380],
      xpBase: 400,
      crystalChance: 0.4,
      materials: ['Essência de Luz', 'Fragmento Solar', 'Núcleo do Éter'],
      fragments: ['Fragmento do Guardião Celestial'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },

  // ================= 5 NOVOS CHEFES REGIONAIS (2 POR REGIÃO = 10 TOTAL) =================
  {
    id: 'furnace_titan',
    name: 'Titã da Fornalha',
    region: 'volcanic',
    tier: 'chefe',
    behavior: 'territory_guard',
    baseArchetype: 'orc',
    silhouette: 'colossus',
    scaleMult: 2.38,
    baseHp: 335,
    baseDamage: 37,
    baseSpeed: 90,
    defensePct: 0.21,
    primaryColor: '#3F1D0E',
    secondaryColor: '#F59E0B',
    emissiveColor: '#FF6B00',
    roughness: 0.54,
    metalness: 0.62,
    description: 'Colosso de bronze e magma forjado na câmara dos núcleos. Ataca com ondas sísmicas de brasa e correntes incandescentes.',
    isRegionalBoss: true,
    bossIntroTitle: 'Guardião da Fornalha Ancestral',
    bossIntroQuote: 'O aço que não suporta o meu fogo vira cinza!',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Foles de Brasa',
        attackPattern: 'Impactos de marreta sísmica em cone frontal telegrafado',
        specialAbility: 'Onda de Escória',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Caldeira Aberta',
        attackPattern: 'Gêiseres de lava em anel + invocação de Aranhas de Lava',
        specialAbility: 'Sobrecarga Térmica',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Fusão Absoluta',
        attackPattern: 'Sequência dupla de terremotos e chuva de escória ardente',
        specialAbility: 'Coração da Fornalha',
      },
    ],
    rewards: {
      goldRange: [200, 320],
      xpBase: 350,
      crystalChance: 0.36,
      materials: ['Bronze Magmático', 'Núcleo Térmico', 'Lingote de Ignis'],
      fragments: ['Fragmento da Fornalha'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'eternal_winter_king',
    name: 'Rei do Inverno Eterno',
    region: 'glacial',
    tier: 'chefe',
    behavior: 'multi_phase_transform',
    baseArchetype: 'skeleton',
    silhouette: 'biped',
    scaleMult: 2.26,
    baseHp: 325,
    baseDamage: 36,
    baseSpeed: 108,
    defensePct: 0.19,
    primaryColor: '#0F172A',
    secondaryColor: '#38BDF8',
    emissiveColor: '#BAE6FD',
    roughness: 0.22,
    metalness: 0.74,
    description: 'Soberano esquelético coroado em safira glacial que ergue muralhas de gelo e nevascas cortantes no Bastião.',
    isRegionalBoss: true,
    bossIntroTitle: 'Soberano da Coroa de Geada',
    bossIntroQuote: 'Ajoelhem-se diante do silêncio perpétuo do norte.',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Lança do Norte',
        attackPattern: 'Estocadas longas telegrafadas e rajadas em leque',
        specialAbility: 'Lâmina Glacial',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Trono da Nevasca',
        attackPattern: 'Vento cortante reduzindo mobilidade + invocação de Lobos Glaciais',
        specialAbility: 'Decreto do Gelo',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Crepúsculo Ártico',
        attackPattern: 'Espadas de cristal cadentes e pulso congelante radial',
        specialAbility: 'Inverno Soberano',
      },
    ],
    rewards: {
      goldRange: [205, 330],
      xpBase: 355,
      crystalChance: 0.36,
      materials: ['Coroa de Geada', 'Safira Real', 'Essência Invernal'],
      fragments: ['Fragmento do Inverno Eterno'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'ancestral_devourer',
    name: 'Devorador Ancestral',
    region: 'ancestral_forest',
    tier: 'chefe',
    behavior: 'summoner',
    baseArchetype: 'giant_spider',
    silhouette: 'arachnid',
    scaleMult: 2.34,
    baseHp: 330,
    baseDamage: 37,
    baseSpeed: 118,
    defensePct: 0.17,
    primaryColor: '#142608',
    secondaryColor: '#84CC16',
    emissiveColor: '#4ADE80',
    roughness: 0.56,
    metalness: 0.24,
    description: 'Aberração aracnídea milenar que se alimenta da seiva corrompida e convoca enxames venenosos.',
    isRegionalBoss: true,
    bossIntroTitle: 'Matriarca da Fome Silvestre',
    bossIntroQuote: 'Suas armaduras são apenas casca para a minha ninhada.',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Teia Ácida',
        attackPattern: 'Zonas de lentidão venenosa e saltos direcionados',
        specialAbility: 'Bote Peçonhento',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Ninho em Fúria',
        attackPattern: 'Invocação de Aranhas Ancestrais e jatos ácidos em cruz',
        specialAbility: 'Chamado da Ninhada',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Fome Desperta',
        attackPattern: 'Sequência rápida de investidas e explosão de esporos',
        specialAbility: 'Banquete de Raízes',
      },
    ],
    rewards: {
      goldRange: [200, 325],
      xpBase: 350,
      crystalChance: 0.36,
      materials: ['Presa Ancestral', 'Glândula Esmeralda', 'Seda Primordial'],
      fragments: ['Fragmento do Devorador'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'king_of_the_condemned',
    name: 'Rei dos Condenados',
    region: 'shadow',
    tier: 'chefe',
    behavior: 'protect_allies',
    baseArchetype: 'skeleton',
    silhouette: 'biped',
    scaleMult: 2.32,
    baseHp: 348,
    baseDamage: 39,
    baseSpeed: 106,
    defensePct: 0.22,
    primaryColor: '#18181B',
    secondaryColor: '#9333EA',
    emissiveColor: '#E879F9',
    roughness: 0.34,
    metalness: 0.78,
    description: 'Monarca de armadura negra que comanda espectros no Bosque dos Espectros e protege seus lacaios com runas sombrias.',
    isRegionalBoss: true,
    bossIntroTitle: 'Regente das Almas Correntes',
    bossIntroQuote: 'Cada caçador tombado engrossa a minha guarda real.',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Égide Profana',
        attackPattern: 'Cortes de espada larga e aura protetora sobre aliados',
        specialAbility: 'Juramento Negro',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Corte Espectral',
        attackPattern: 'Invocação de Cavaleiros Corrompidos e ondas de medo',
        specialAbility: 'Falange dos Condenados',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Sentença Final',
        attackPattern: 'Círculos necróticos sequenciais e investida sombria',
        specialAbility: 'Julgamento do Véu',
      },
    ],
    rewards: {
      goldRange: [220, 355],
      xpBase: 375,
      crystalChance: 0.38,
      materials: ['Brasão dos Condenados', 'Aço Espectral', 'Selo Sombrio'],
      fragments: ['Fragmento dos Condenados'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },
  {
    id: 'aether_colossus',
    name: 'Colosso do Éter',
    region: 'celestial',
    tier: 'chefe',
    behavior: 'ranged',
    baseArchetype: 'gargoyle',
    silhouette: 'winged',
    scaleMult: 2.38,
    baseHp: 345,
    baseDamage: 41,
    baseSpeed: 120,
    defensePct: 0.2,
    primaryColor: '#1E293B',
    secondaryColor: '#38BDF8',
    emissiveColor: '#FDE047',
    roughness: 0.2,
    metalness: 0.84,
    flyingHeight: 2.1,
    description: 'Sentinela alada do Observatório Caído do Sol que dispara feixes orbitais de energia etérea.',
    isRegionalBoss: true,
    bossIntroTitle: 'Arquiteto das Órbitas Astrais',
    bossIntroQuote: 'As estrelas já traçaram a sua queda.',
    bossPhases: [
      {
        phase: 1,
        hpThresholdPct: 100,
        name: 'Órbita Serena',
        attackPattern: 'Disparos lineares alternados e anéis de luz',
        specialAbility: 'Feixe Astral',
      },
      {
        phase: 2,
        hpThresholdPct: 60,
        name: 'Prisma Quebrado',
        attackPattern: 'Invocação de Sentinelas do Éter + raios diagonais cruzados',
        specialAbility: 'Refração Estelar',
      },
      {
        phase: 3,
        hpThresholdPct: 25,
        name: 'Colapso Etéreo',
        attackPattern: 'Rajada orbital contínua exigindo esquiva constante',
        specialAbility: 'Pulso do Éter',
      },
    ],
    rewards: {
      goldRange: [235, 385],
      xpBase: 405,
      crystalChance: 0.4,
      materials: ['Núcleo Astral', 'Asa de Éter', 'Pó Solar'],
      fragments: ['Fragmento do Éter'],
      equipmentTierMin: 'lendario',
      containsEggOrDragon: false,
    },
  },
];

export const EXPANDED_CREATURE_MAP: Record<string, ExpandedCreatureDef> = Object.fromEntries(
  EXPANDED_BESTIARY_CREATURES.map((c) => [c.id, c])
);

export const REGIONAL_BOSSES: ExpandedCreatureDef[] = EXPANDED_BESTIARY_CREATURES.filter(
  (c) => c.isRegionalBoss
);

export interface RegionalBossEventMeta {
  bossId: string;
  origin: 'original' | 'expansion';
  canonicalCoordsKey: string;
  recommendedLevel: number;
  spawnCondition: string;
  alertTitle: string;
  invasionTag: string;
  respawnCooldownSec: number;
  firstKillBonusGold: number;
  firstKillCosmeticTitle: string;
  resistances: string[];
  weaknesses: string[];
  multiplayerSyncSafe: true;
}

export const REGIONAL_BOSS_EVENTS: Record<string, RegionalBossEventMeta> = {
  corrupted_ash_dragon: {
    bossId: 'corrupted_ash_dragon',
    origin: 'original',
    canonicalCoordsKey: '3,-3',
    recommendedLevel: 28,
    spawnCondition: 'Presença na Forja Ancestral após ativar os 2 pontos de magma',
    alertTitle: 'Erupção em Ignar!',
    invasionTag: 'Invasão Vulcânica',
    respawnCooldownSec: 900,
    firstKillBonusGold: 450,
    firstKillCosmeticTitle: 'Matador das Cinzas',
    resistances: ['Fogo', 'Queimadura'],
    weaknesses: ['Gelo', 'Água'],
    multiplayerSyncSafe: true,
  },
  furnace_titan: {
    bossId: 'furnace_titan',
    origin: 'expansion',
    canonicalCoordsKey: '3,-2',
    recommendedLevel: 26,
    spawnCondition: 'Invasão periódica na Câmara dos Núcleos Magmáticos ou ativação do selo',
    alertTitle: 'A Fornalha Desperta!',
    invasionTag: 'Evento de Forja',
    respawnCooldownSec: 840,
    firstKillBonusGold: 420,
    firstKillCosmeticTitle: 'Domador do Bronze',
    resistances: ['Fogo', 'Físico Leve'],
    weaknesses: ['Gelo', 'Dano Perfurante'],
    multiplayerSyncSafe: true,
  },
  ice_titan: {
    bossId: 'ice_titan',
    origin: 'original',
    canonicalCoordsKey: '-3,-3',
    recommendedLevel: 28,
    spawnCondition: 'Alinhar a luz boreal no Santuário dos Espelhos de Gelo',
    alertTitle: 'Nevasca Extrema em Glacius!',
    invasionTag: 'Invasão Glacial',
    respawnCooldownSec: 900,
    firstKillBonusGold: 450,
    firstKillCosmeticTitle: 'Quebra-Geleiras',
    resistances: ['Gelo', 'Lentidão'],
    weaknesses: ['Fogo', 'Impacto Pesado'],
    multiplayerSyncSafe: true,
  },
  eternal_winter_king: {
    bossId: 'eternal_winter_king',
    origin: 'expansion',
    canonicalCoordsKey: '-3,-2',
    recommendedLevel: 26,
    spawnCondition: 'Invasão do norte no Bastião do Saqueador Glacial',
    alertTitle: 'O Inverno Eterno Avança!',
    invasionTag: 'Cerco Ártico',
    respawnCooldownSec: 840,
    firstKillBonusGold: 430,
    firstKillCosmeticTitle: 'Flagelo Boreal',
    resistances: ['Gelo', 'Corte'],
    weaknesses: ['Fogo', 'Sagrado'],
    multiplayerSyncSafe: true,
  },
  forest_colossus: {
    bossId: 'forest_colossus',
    origin: 'original',
    canonicalCoordsKey: '3,3',
    recommendedLevel: 28,
    spawnCondition: 'Perturbar as raízes sagradas na Nascente Esmeralda',
    alertTitle: 'As Raízes Rugem!',
    invasionTag: 'Invasão Silvestre',
    respawnCooldownSec: 900,
    firstKillBonusGold: 450,
    firstKillCosmeticTitle: 'Guardião da Seiva',
    resistances: ['Veneno', 'Terra'],
    weaknesses: ['Fogo', 'Corte'],
    multiplayerSyncSafe: true,
  },
  ancestral_devourer: {
    bossId: 'ancestral_devourer',
    origin: 'expansion',
    canonicalCoordsKey: '2,3',
    recommendedLevel: 26,
    spawnCondition: 'Invasão de esporos no Grove dos Guardiões de Casca',
    alertTitle: 'Enxame Ancestral Detectado!',
    invasionTag: 'Praga da Mata',
    respawnCooldownSec: 840,
    firstKillBonusGold: 420,
    firstKillCosmeticTitle: 'Exterminador da Ninhada',
    resistances: ['Veneno', 'Lentidão'],
    weaknesses: ['Fogo', 'Área'],
    multiplayerSyncSafe: true,
  },
  abyss_horror: {
    bossId: 'abyss_horror',
    origin: 'original',
    canonicalCoordsKey: '-3,3',
    recommendedLevel: 28,
    spawnCondition: 'Ruptura ativa no Obelisco do Véu Rompido',
    alertTitle: 'Fenda Abissal em Noxar!',
    invasionTag: 'Invasão do Vazio',
    respawnCooldownSec: 900,
    firstKillBonusGold: 480,
    firstKillCosmeticTitle: 'Caminhante do Eclipse',
    resistances: ['Sombra', 'Vazio'],
    weaknesses: ['Luz', 'Sagrado'],
    multiplayerSyncSafe: true,
  },
  king_of_the_condemned: {
    bossId: 'king_of_the_condemned',
    origin: 'expansion',
    canonicalCoordsKey: '-3,2',
    recommendedLevel: 26,
    spawnCondition: 'Acender as lanternas rúnicas no Bosque dos Espectros',
    alertTitle: 'A Corte Negra Desperta!',
    invasionTag: 'Marcha Espectral',
    respawnCooldownSec: 840,
    firstKillBonusGold: 460,
    firstKillCosmeticTitle: 'Libertador de Almas',
    resistances: ['Sombra', 'Necrótico'],
    weaknesses: ['Luz', 'Fogo'],
    multiplayerSyncSafe: true,
  },
  light_colossus: {
    bossId: 'light_colossus',
    origin: 'original',
    canonicalCoordsKey: '0,-3',
    recommendedLevel: 28,
    spawnCondition: 'Sobrecarga solar no Pátio dos Pilares Solares',
    alertTitle: 'Julgamento no Templo!',
    invasionTag: 'Invasão Celestial',
    respawnCooldownSec: 900,
    firstKillBonusGold: 500,
    firstKillCosmeticTitle: 'Vencedor da Alvorada',
    resistances: ['Luz', 'Arcano'],
    weaknesses: ['Sombra', 'Vazio'],
    multiplayerSyncSafe: true,
  },
  aether_colossus: {
    bossId: 'aether_colossus',
    origin: 'expansion',
    canonicalCoordsKey: '2,-2',
    recommendedLevel: 24,
    spawnCondition: 'Convergência astral no Observatório Caído do Sol',
    alertTitle: 'Tempestade Etérea!',
    invasionTag: 'Fenda Estelar',
    respawnCooldownSec: 840,
    firstKillBonusGold: 480,
    firstKillCosmeticTitle: 'Quebra-Órbitas',
    resistances: ['Luz', 'Elétrico'],
    weaknesses: ['Sombra', 'Perfurante'],
    multiplayerSyncSafe: true,
  },
};

export interface MapBestiaryEcology {
  mapNumber: number;
  tileId: string;
  name: string;
  coordsKey: string;
  coords: { x: number; y: number };
  biome: WorldBiomeId;
  biomeLabel: string;
  levelRange: [number, number];
  isSafeZone: boolean;
  hasZaap: boolean;
  commonIds: string[];
  specialThreatId: string | null;
  rareEncounterId: string | null;
  bossOrEventId: string | null;
  eventLabel: string;
  neighborCount: number;
}

const BIOME_TO_BESTIARY_REGION: Record<WorldBiomeId, BestiaryRegionId> = {
  bastilha_hub: 'celestial',
  ignar_volcanic: 'volcanic',
  glacius_peaks: 'glacial',
  cursed_forest: 'ancestral_forest',
  ancient_ruins: 'ancestral_forest',
  noxar_swamp: 'shadow',
  aetherion_sanctuary: 'celestial',
};

const REGION_ROSTERS: Record<
  BestiaryRegionId,
  {
    commons: string[];
    specials: string[];
    rares: string[];
    bosses: string[];
    events: string[];
  }
> = {
  volcanic: {
    commons: ['lava_spider', 'incandescent_lizard'],
    specials: ['magma_demon', 'volcanic_colossus'],
    rares: ['incandescent_lizard', 'magma_demon', 'volcanic_colossus'],
    bosses: ['pyrox', 'infernal_guardian', 'corrupted_ash_dragon'],
    events: ['Fissura de Magma', 'Forja Antiga', 'Erupção Menor', 'Altar de Obsidiana'],
  },
  glacial: {
    commons: ['glacial_wolf', 'crystal_spider'],
    specials: ['blizzard_specter', 'frozen_giant'],
    rares: ['crystal_spider', 'blizzard_specter', 'frozen_giant'],
    bosses: ['kryon', 'giant_king', 'ice_titan'],
    events: ['Nevasca Intensa', 'Espelho Glacial', 'Fenda Boreal', 'Obelisco Gélido'],
  },
  ancestral_forest: {
    commons: ['root_guardian', 'thorn_predator'],
    specials: ['ancestral_spider', 'green_darkness_entity'],
    rares: ['thorn_predator', 'ancestral_spider', 'green_darkness_entity'],
    bosses: ['thornax', 'ancient_colossus', 'forest_colossus'],
    events: ['Altar de Seiva', 'Enxame de Esporos', 'Raízes Sussurrantes', 'Totem Silvestre'],
  },
  shadow: {
    commons: ['abyssal_specter', 'shadow_assassin'],
    specials: ['soul_devourer', 'corrupted_knight'],
    rares: ['shadow_assassin', 'soul_devourer', 'corrupted_knight'],
    bosses: ['umbrax', 'soul_lord', 'abyss_horror'],
    events: ['Fenda Sombria', 'Névoa Espectral', 'Altar Profano', 'Emboscada do Vazio'],
  },
  celestial: {
    commons: ['aether_sentinel', 'stellar_griffin'],
    specials: ['celestial_guardian', 'astral_serpent'],
    rares: ['stellar_griffin', 'celestial_guardian', 'astral_serpent'],
    bosses: ['solaris', 'fallen_angel', 'light_colossus', 'azrak'],
    events: ['Pilar Solar', 'Convergência Astral', 'Relíquia Dourada', 'Selo de Aether'],
  },
};

export const REGION_WEAKNESSES: Record<BestiaryRegionId, string[]> = {
  volcanic: ['Gelo', 'Água', 'Dano Perfurante'],
  glacial: ['Fogo', 'Impacto Pesado'],
  ancestral_forest: ['Fogo', 'Corte'],
  shadow: ['Luz', 'Dano Sagrado'],
  celestial: ['Sombra', 'Vazio'],
};

export function getCreatureWeaknesses(creature: ExpandedCreatureDef): string[] {
  return REGION_WEAKNESSES[creature.region];
}

// Deterministic ordering across the full 7x7 grid: row-major from top-left (-3, 3) to bottom-right (3, -3)
const SORTED_49_TILES = [...WORLD_MAP_TILES].sort((a, b) => {
  if (b.coords.y !== a.coords.y) return b.coords.y - a.coords.y;
  return a.coords.x - b.coords.x;
});

/**
 * Complete official 49-map (7x7) ecology distribution synced 1:1 with WORLD_MAP_TILES.
 * Guarantees unique tile IDs, balanced regional placement, and no consecutive identical combat groups.
 */
export const MAP_BESTIARY_ECOLOGY: MapBestiaryEcology[] = (() => {
  let prevSig = '';
  return SORTED_49_TILES.map((tile, idx) => {
    const coordsKey = getWorldCoordsKey(tile.coords);
    const neighborCount = Object.values(tile.neighbors).filter(Boolean).length;

    if (tile.isSafeZone) {
      prevSig = 'SAFE_HUB';
      return {
        mapNumber: idx + 1,
        tileId: tile.id,
        name: tile.name,
        coordsKey,
        coords: tile.coords,
        biome: tile.biome,
        biomeLabel: tile.biomeLabel,
        levelRange: tile.levelRange,
        isSafeZone: true,
        hasZaap: tile.hasZaap,
        commonIds: [],
        specialThreatId: null,
        rareEncounterId: null,
        bossOrEventId: null,
        eventLabel: 'Hub Seguro: Ferreiro Torin, Mercador Eldrin, Missões & Zaap Central',
        neighborCount,
      };
    }

    const region = BIOME_TO_BESTIARY_REGION[tile.biome];
    const roster = REGION_ROSTERS[region];
    const hash = Math.abs(tile.coords.x * 7 + tile.coords.y * 13 + idx);

    const firstCommon = roster.commons[hash % roster.commons.length];
    const secondCommon = roster.commons[(hash + 1) % roster.commons.length];
    let commonIds: string[] = [firstCommon, secondCommon];
    let specialThreatId = roster.specials[(hash + tile.coords.x + 10) % roster.specials.length];

    // Prevent consecutive identical combat groups
    let sig = `${commonIds.join(',')}|${specialThreatId}`;
    if (sig === prevSig) {
      commonIds = [secondCommon, firstCommon];
      specialThreatId = roster.specials[(hash + 1) % roster.specials.length];
      sig = `${commonIds.join(',')}|${specialThreatId}`;
    }
    prevSig = sig;

    const rareEncounterId = roster.rares[(hash + idx) % roster.rares.length];
    const CANONICAL_SECTOR_BOSSES: Record<string, string> = {
      '3,-3': 'corrupted_ash_dragon',
      '3,-2': 'furnace_titan',
      '-3,-3': 'ice_titan',
      '-3,-2': 'eternal_winter_king',
      '3,3': 'forest_colossus',
      '2,3': 'ancestral_devourer',
      '-3,3': 'abyss_horror',
      '-3,2': 'king_of_the_condemned',
      '0,-3': 'light_colossus',
      '2,-2': 'aether_colossus',
      '0,3': 'azrak',
    };
    const bossOrEventId =
      CANONICAL_SECTOR_BOSSES[coordsKey] ??
      (tile.hasZaap ? roster.bosses[hash % Math.min(2, roster.bosses.length)] : null);

    const eventLabel = tile.hasZaap
      ? `Portal Zaap & ${roster.events[hash % roster.events.length]}`
      : roster.events[hash % roster.events.length];

    return {
      mapNumber: idx + 1,
      tileId: tile.id,
      name: tile.name,
      coordsKey,
      coords: tile.coords,
      biome: tile.biome,
      biomeLabel: tile.biomeLabel,
      levelRange: tile.levelRange,
      isSafeZone: false,
      hasZaap: tile.hasZaap,
      commonIds,
      specialThreatId,
      rareEncounterId,
      bossOrEventId,
      eventLabel,
      neighborCount,
    };
  });
})();

const CREATURE_MAPS_CACHE: Record<string, MapBestiaryEcology[]> = {};
for (const entry of MAP_BESTIARY_ECOLOGY) {
  const ids = new Set<string>();
  for (const id of entry.commonIds) ids.add(id);
  if (entry.specialThreatId) ids.add(entry.specialThreatId);
  if (entry.rareEncounterId) ids.add(entry.rareEncounterId);
  if (entry.bossOrEventId && EXPANDED_CREATURE_MAP[entry.bossOrEventId]) {
    ids.add(entry.bossOrEventId);
  }
  for (const id of ids) {
    if (!CREATURE_MAPS_CACHE[id]) CREATURE_MAPS_CACHE[id] = [];
    CREATURE_MAPS_CACHE[id].push(entry);
  }
}

export function getCreatureMaps(creatureId: string): MapBestiaryEcology[] {
  return CREATURE_MAPS_CACHE[creatureId] ?? [];
}

export const ANDROID_MONSTER_PERF_BUDGET = {
  maxConcurrentMonsters: 36,
  maxConcurrentElites: 8,
  lodMidDistanceMeters: 22,
  lodLowDistanceMeters: 38,
  smartDespawnDistancePx: 920,
  poolReuseEnabled: true,
} as const;

export function assertNoEggOrDragonDrop(creature: ExpandedCreatureDef): boolean {
  if (creature.rewards.containsEggOrDragon) return false;
  const hay = [...creature.rewards.materials, ...creature.rewards.fragments]
    .join(' ')
    .toLowerCase();
  return !/\b(ovo|egg|ignar|glacius|noxar|sylvara|aetherion)\b/.test(hay);
}
