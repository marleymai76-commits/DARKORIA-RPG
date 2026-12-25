import type { HeroDefinition, HeroId, HeroRarity } from '../types/game.ts';

export const SPLASH_BG_URL =
  '/assets/images/darkoria_splash_bg_1795260101733.webp';

export const OFFICIAL_HOME_BG_URL =
  '/assets/images/darkoria_official_home_bg_1795430454058.webp';

export const HERO_RARITY_META: Record<
  HeroRarity,
  {
    label: string;
    shortLabel: string;
    powerMultiplier: number;
    badgeClass: string;
    textClass: string;
    borderClass: string;
  }
> = {
  comum: {
    label: 'Comum',
    shortLabel: 'INICIAL',
    powerMultiplier: 1.0,
    badgeClass: 'bg-slate-700/60 border-slate-400/50 text-slate-200',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-500/40',
  },
  raro: {
    label: 'Raro',
    shortLabel: 'RARO',
    powerMultiplier: 1.12,
    badgeClass: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-400/50',
  },
  raro_superior: {
    label: 'Raro Superior',
    shortLabel: 'RARO SUPERIOR',
    powerMultiplier: 1.12,
    badgeClass: 'bg-indigo-500/25 border-indigo-400/65 text-indigo-200',
    textClass: 'text-indigo-300',
    borderClass: 'border-indigo-400/60',
  },
  epico: {
    label: 'Épico',
    shortLabel: 'ÉPICO SUPREMO',
    powerMultiplier: 1.25,
    badgeClass:
      'bg-gradient-to-r from-amber-500/35 via-purple-600/35 to-amber-500/35 border-amber-300/80 text-amber-100',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/75',
  },
};

export const HEROES: HeroDefinition[] = [
  {
    id: 'kael',
    name: 'KAEL',
    title: 'Lâmina da Vigília',
    role: 'Duelista Equilibrado',
    rarity: 'comum',
    rarityPowerMultiplier: 1.0,
    description:
      'Cavaleiro equilibrado e resistente (+22% de dano contra Chefes e Guardiões) que desfere cortes amplos com sua espada rúnica.',
    portraitUrl: '/assets/images/figure_kael_1795610292561.webp',
    accentColor: '#DC2626',
    secondaryColor: '#F59E0B',
    archetype: 'melee_cleave',
    baseStats: {
      maxHp: 165,
      damage: 26,
      attackSpeed: 1.35,
      moveSpeed: 218,
      range: 138,
      critChance: 0.14,
      armor: 0.14,
    },
    growthPerLevel: {
      maxHp: 18,
      damage: 3.2,
    },
    specialSkill: {
      name: 'Fúria da Lâmina',
      description:
        'Executa um turbilhão cortante de 360° que empurra inimigos próximos e ativa armadura rúnica (-40% dano por 3,5s).',
      cooldown: 9,
    },
    skills: [
      {
        slot: 1,
        id: 'kael_runic_cleave',
        name: 'Corte Rúnico',
        shortLabel: 'Corte',
        description: 'Avança com um corte amplo e dispara uma onda rúnica dourada perfurante.',
        cooldown: 4.5,
        color: '#F59E0B',
      },
      {
        slot: 2,
        id: 'kael_steel_bastion',
        name: 'Bastilha de Aço',
        shortLabel: 'Escudo',
        description: 'Ativa armadura rúnica (-40% dano por 4s) e repele inimigos próximos.',
        cooldown: 7.5,
        color: '#EF4444',
      },
      {
        slot: 3,
        id: 'kael_blade_fury',
        name: 'Fúria da Lâmina',
        shortLabel: 'Fúria',
        description: 'Turbilhão cortante de 360° com alto dano crítico e recuo em massa.',
        cooldown: 9,
        color: '#DC2626',
      },
      {
        slot: 'ultimate',
        id: 'kael_warden_judgment',
        name: 'Julgamento do Vigia',
        shortLabel: 'Suprema',
        description: 'Golpe sísmico colossal com ondas rúnicas duplas, dano massivo e cura de 18% HP.',
        cooldown: 16,
        color: '#FBBF24',
      },
    ],
    unlockCostCoins: 0,
    unlockCostCrystals: 0,
    allowCoinUnlock: true,
    unlockMethodLabel: 'Inicial · Grátis (Passe Grátis Nv. 1)',
    starterUnlocked: true,
  },
  {
    id: 'lunara',
    name: 'LUNARA',
    title: 'Caçadora do Crepúsculo',
    role: 'Atiradora de Precisão',
    rarity: 'raro',
    rarityPowerMultiplier: 1.12,
    description:
      'Atiradora de precisão com arco arcano. Ganha até +14% de chance crítica quanto maior a distância do alvo.',
    portraitUrl: '/assets/images/figure_lunara_1795610292999.webp',
    accentColor: '#38BDF8',
    secondaryColor: '#9333EA',
    archetype: 'ranged_arrow',
    baseStats: {
      maxHp: 120,
      damage: 22,
      attackSpeed: 1.85,
      moveSpeed: 238,
      range: 310,
      critChance: 0.2,
      armor: 0.05,
    },
    growthPerLevel: {
      maxHp: 12,
      damage: 2.9,
    },
    specialSkill: {
      name: 'Chuva Arcana',
      description:
        'Dispara um leque de 9 flechas arcanas perfurantes que atravessam múltiplos monstros em linha.',
      cooldown: 8.5,
    },
    skills: [
      {
        slot: 1,
        id: 'lunara_piercing_volley',
        name: 'Disparo Perfurante',
        shortLabel: 'Disparo',
        description: 'Dispara 3 flechas arcanas velozes que atravessam fileiras de inimigos.',
        cooldown: 4,
        color: '#38BDF8',
      },
      {
        slot: 2,
        id: 'lunara_twilight_leap',
        name: 'Salto do Crepúsculo',
        shortLabel: 'Salto',
        description: 'Recuo acrobático invulnerável disparando 5 flechas em leque à frente.',
        cooldown: 6.5,
        color: '#818CF8',
      },
      {
        slot: 3,
        id: 'lunara_arcane_rain',
        name: 'Chuva Arcana',
        shortLabel: 'Chuva',
        description: 'Leque devastador de 9 flechas arcanas críticas de alta penetração.',
        cooldown: 8.5,
        color: '#A855F7',
      },
      {
        slot: 'ultimate',
        id: 'lunara_starfall_storm',
        name: 'Tempestade Estelar',
        shortLabel: 'Suprema',
        description: 'Conjura uma saraivada astral de meteoros e flechas celestes com lentidão em área.',
        cooldown: 16,
        color: '#38BDF8',
      },
    ],
    unlockCostCoins: 4500,
    unlockCostCrystals: 350,
    allowCoinUnlock: true,
    unlockMethodLabel: '4.500 Moedas, 350 Cristais ou Passe Grátis Nv. 10',
    starterUnlocked: false,
  },
  {
    id: 'morvan',
    name: 'MORVAN',
    title: 'Oráculo das Sombras',
    role: 'Controlador de Área AoE',
    rarity: 'raro',
    rarityPowerMultiplier: 1.12,
    description:
      'Controlador de área AoE: seus orbes reduzem a resistência elemental dos inimigos atingidos em 10% por 4s.',
    portraitUrl: '/assets/images/figure_morvan_1795610293308.webp',
    accentColor: '#9333EA',
    secondaryColor: '#C084FC',
    archetype: 'magic_orb',
    baseStats: {
      maxHp: 115,
      damage: 29,
      attackSpeed: 1.25,
      moveSpeed: 212,
      range: 285,
      critChance: 0.16,
      armor: 0.06,
    },
    growthPerLevel: {
      maxHp: 11,
      damage: 3.8,
    },
    specialSkill: {
      name: 'Nova do Abismo',
      description:
        'Detona um vórtice sombrio ao redor que atrai monstros próximos e causa dano arcano massivo em área.',
      cooldown: 10,
    },
    skills: [
      {
        slot: 1,
        id: 'morvan_shadow_orbs',
        name: 'Orbe das Sombras',
        shortLabel: 'Orbes',
        description: 'Conjura 3 orbes perseguidores explosivos que caçam inimigos próximos.',
        cooldown: 4,
        color: '#C084FC',
      },
      {
        slot: 2,
        id: 'morvan_arcane_blast',
        name: 'Explosão Arcana',
        shortLabel: 'Explosão',
        description: 'Libera uma onda circular violeta que empurra e reduz a velocidade dos inimigos.',
        cooldown: 7,
        color: '#A855F7',
      },
      {
        slot: 3,
        id: 'morvan_shadow_storm',
        name: 'Tempestade Sombria',
        shortLabel: 'Tormenta',
        description: 'Invoca 6 orbes perseguidores em espiral com explosões em área.',
        cooldown: 9.5,
        color: '#9333EA',
      },
      {
        slot: 'ultimate',
        id: 'morvan_oracle_apocalypse',
        name: 'Apocalipse do Oráculo',
        shortLabel: 'Suprema',
        description: 'Vórtice abissal que atrai hordas e detona uma cascata de energia sombria crítica.',
        cooldown: 17,
        color: '#E879F9',
      },
    ],
    unlockCostCoins: 7500,
    unlockCostCrystals: 550,
    allowCoinUnlock: true,
    unlockMethodLabel: '7.500 Moedas, 550 Cristais ou Passe Premium Nv. 15',
    starterUnlocked: false,
  },
  {
    id: 'ryker',
    name: 'RYKER',
    title: 'Lâmina Silenciosa',
    role: 'Assassino de Velocidade',
    rarity: 'raro_superior',
    rarityPowerMultiplier: 1.12,
    description:
      'Assassino de velocidade: cada acerto crítico reduz a recarga do Dash em 0,5s e acumula +5% de dano no próximo golpe (até 4x).',
    portraitUrl: '/assets/images/figure_ryker_1795610294119.webp',
    accentColor: '#EF4444',
    secondaryColor: '#F43F5E',
    archetype: 'fast_daggers',
    baseStats: {
      maxHp: 125,
      damage: 19,
      attackSpeed: 2.35,
      moveSpeed: 262,
      range: 195,
      critChance: 0.34,
      armor: 0.06,
    },
    growthPerLevel: {
      maxHp: 13,
      damage: 2.7,
    },
    specialSkill: {
      name: 'Passo Sombrio',
      description:
        'Avança em alta velocidade invulnerável e libera 6 adagas sombrias em círculo com acerto crítico garantido.',
      cooldown: 7.5,
    },
    skills: [
      {
        slot: 1,
        id: 'ryker_crimson_slash',
        name: 'Corte Carmesim',
        shortLabel: 'Corte X',
        description: 'Avança rapidamente e desfere um corte duplo em X com alto índice crítico.',
        cooldown: 4,
        color: '#EF4444',
      },
      {
        slot: 2,
        id: 'ryker_shadow_step',
        name: 'Passo das Sombras',
        shortLabel: 'Sombra',
        description: 'Entra em furtividade sombria (2,5s) e potencializa golpes críticos.',
        cooldown: 7,
        color: '#9333EA',
      },
      {
        slot: 3,
        id: 'ryker_blade_dance',
        name: 'Dança das Lâminas',
        shortLabel: 'Dança',
        description: 'Dispara 10 adagas carmesins perfurantes em 360° ao redor de Ryker.',
        cooldown: 8.5,
        color: '#F43F5E',
      },
      {
        slot: 'ultimate',
        id: 'ryker_silent_execution',
        name: 'Execução Silenciosa',
        shortLabel: 'Suprema',
        description: 'Avança invulnerável entre sombras liberando uma tempestade letal de lâminas críticas.',
        cooldown: 15,
        color: '#FB7185',
      },
    ],
    unlockCostCoins: 12000,
    unlockCostCrystals: 850,
    allowCoinUnlock: true,
    unlockMethodLabel: '12.000 Moedas, 850 Cristais ou Passe Premium Nv. 22',
    starterUnlocked: false,
  },
  {
    id: 'theron',
    name: 'THERON',
    title: 'Bastião Dourado',
    role: 'Colosso Épico Supremo',
    rarity: 'epico',
    rarityPowerMultiplier: 1.25,
    description:
      'Herói ÉPICO Supremo com +15% atributos base, aura rúnica permanente e duas passivas exclusivas: Esmagamento Rúnico (3º golpe atordoa e causa 175% vs escudos) e Convocação Suprema (Frenesi Elemental 2x no dragão).',
    portraitUrl: '/assets/images/figure_theron_1795610296015.webp',
    accentColor: '#F59E0B',
    secondaryColor: '#A855F7',
    archetype: 'holy_hammer',
    baseStats: {
      maxHp: 245,
      damage: 33,
      attackSpeed: 1.29,
      moveSpeed: 225,
      range: 168,
      critChance: 0.18,
      armor: 0.28,
    },
    growthPerLevel: {
      maxHp: 28,
      damage: 3.7,
    },
    specialSkill: {
      name: 'Égide Sagrada',
      description:
        'Recupera 30% da vida máxima, ativa escudo dourado invulnerável por 2,5s e libera uma explosão sagrada.',
      cooldown: 11,
    },
    skills: [
      {
        slot: 1,
        id: 'theron_consecrated_strike',
        name: 'Golpe Consagrado',
        shortLabel: 'Golpe',
        description: 'Martelada frontal com onda sísmica dourada que aplica lentidão nos inimigos.',
        cooldown: 4.5,
        color: '#F59E0B',
      },
      {
        slot: 2,
        id: 'theron_vow_of_light',
        name: 'Voto de Luz',
        shortLabel: 'Cura',
        description: 'Recupera 22% HP e libera um pulso sagrado que repele monstros próximos.',
        cooldown: 8,
        color: '#4ADE80',
      },
      {
        slot: 3,
        id: 'theron_judgment_hammers',
        name: 'Martelo do Juízo',
        shortLabel: 'Martelos',
        description: 'Arremessa 4 martelos de luz perfurantes que explodem ao atingir inimigos.',
        cooldown: 9,
        color: '#FBBF24',
      },
      {
        slot: 'ultimate',
        id: 'theron_sacred_aegis',
        name: 'Égide Sagrada',
        shortLabel: 'Suprema',
        description:
          'Invulnerabilidade total (3s), cura de 35% HP, explosão divina e ativa Frenesi Elemental (2x) no dragão por 6s.',
        cooldown: 17,
        color: '#FEF08A',
      },
    ],
    unlockCostCoins: 0,
    unlockCostCrystals: 1500,
    allowCoinUnlock: false,
    unlockMethodLabel: 'Exclusivo: 1.500 Cristais ou Passe Premium Nv. 30',
    starterUnlocked: false,
  },
];

export const HERO_MAP: Record<HeroId, HeroDefinition> = HEROES.reduce(
  (acc, hero) => {
    acc[hero.id] = hero;
    return acc;
  },
  {} as Record<HeroId, HeroDefinition>
);

export const HERO_MAX_LEVEL = 60;

/**
 * Custo em ouro para acelerar +1 nível do herói na tela de Heróis.
 * Curva suave: o caminho principal de evolução é o XP das partidas
 * (grantHeroXp); o ouro é só um atalho opcional e precisa continuar
 * alcançável até o nível máximo.
 */
export function getHeroUpgradeCost(currentLevel: number): number {
  const lv = Math.max(1, Math.min(HERO_MAX_LEVEL, Math.floor(currentLevel) || 1));
  return Math.round(120 * Math.pow(1.16, lv - 1) + lv * 25);
}

/** XP necessário para sair do nível atual para o próximo. */
export function getHeroXpForLevel(level: number): number {
  const lv = Math.max(1, Math.min(HERO_MAX_LEVEL, Math.floor(level) || 1));
  const x = lv - 1;
  return Math.round(220 + x * 90 + x * x * 6);
}

/**
 * Concede XP ao herói e converte em níveis de verdade.
 * Antes o XP só acumulava em heroXp e nunca virava nível — o herói
 * ficava preso no nível 1 se o jogador não comprasse evolução com ouro.
 */
export function grantHeroXp(
  currentLevel: number,
  currentXp: number,
  xpAmount: number
): { level: number; xp: number; leveledUp: boolean; levelsGained: number } {
  let level = Math.max(1, Math.min(HERO_MAX_LEVEL, Math.floor(currentLevel) || 1));
  let xp = Math.max(0, Math.floor(currentXp) || 0) + Math.max(0, Math.round(xpAmount) || 0);
  let levelsGained = 0;
  while (level < HERO_MAX_LEVEL && xp >= getHeroXpForLevel(level)) {
    xp -= getHeroXpForLevel(level);
    level += 1;
    levelsGained += 1;
  }
  if (level >= HERO_MAX_LEVEL) xp = 0;
  return { level, xp, leveledUp: levelsGained > 0, levelsGained };
}

export interface HeroEvolutionTier {
  label: string;
  minLevel: number;
  nextLevel: number | null;
  color: string;
  summary: string;
}

/** Patamares visíveis de evolução do herói (nome, cor e leitura de poder). */
export const HERO_EVOLUTION_TIERS: HeroEvolutionTier[] = [
  {
    label: 'Novato',
    minLevel: 1,
    nextLevel: 10,
    color: '#94A3B8',
    summary: 'Começando a jornada: vida e dano crescem a cada nível.',
  },
  {
    label: 'Veterano',
    minLevel: 10,
    nextLevel: 25,
    color: '#38BDF8',
    summary: 'Crítico e armadura começam a acompanhar o nível.',
  },
  {
    label: 'Mestre',
    minLevel: 25,
    nextLevel: 40,
    color: '#C084FC',
    summary: 'Presença de mestre: atributos bem acima da base.',
  },
  {
    label: 'Lendário',
    minLevel: 40,
    nextLevel: null,
    color: '#F59E0B',
    summary: 'Lenda viva de Darkoria, a caminho do nível máximo.',
  },
];

export function getHeroEvolutionTier(level: number): HeroEvolutionTier {
  const lv = Math.max(1, Math.floor(level) || 1);
  let tier = HERO_EVOLUTION_TIERS[0];
  for (const entry of HERO_EVOLUTION_TIERS) {
    if (lv >= entry.minLevel) tier = entry;
  }
  return tier;
}

export function getHeroEffectiveStats(
  heroId: HeroId,
  heroLevel: number
): HeroDefinition['baseStats'] {
  const hero = HERO_MAP[heroId];
  const bonusLevels = Math.max(0, Math.min(HERO_MAX_LEVEL, heroLevel) - 1);
  return {
    ...hero.baseStats,
    maxHp: Math.round(hero.baseStats.maxHp + bonusLevels * hero.growthPerLevel.maxHp),
    damage: Math.round(hero.baseStats.damage + bonusLevels * hero.growthPerLevel.damage),
    // Crítico e armadura também acompanham a evolução (tetos seguros).
    critChance: +Math.min(0.45, hero.baseStats.critChance + bonusLevels * 0.002).toFixed(3),
    armor: +Math.min(0.5, hero.baseStats.armor + bonusLevels * 0.0025).toFixed(3),
    moveSpeed: Math.round(hero.baseStats.moveSpeed + Math.min(24, bonusLevels * 0.5)),
  };
}
