import { HeroDefinition, HeroId } from '../types/game';

export const SPLASH_BG_URL =
  '/src/assets/images/darkoria_splash_bg_1795260101733.jpg';

export const OFFICIAL_HOME_BG_URL =
  '/src/assets/images/darkoria_official_home_bg_1795430454058.jpg';

export const HEROES: HeroDefinition[] = [
  {
    id: 'kael',
    name: 'KAEL',
    title: 'Lâmina da Vigília',
    role: 'Guerreiro',
    description:
      'Cavaleiro equilibrado e resistente que desfere cortes amplos com sua espada rúnica, ideal para segurar hordas de perto.',
    portraitUrl: '/src/assets/images/hero_kael_1795260114237.jpg',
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
    starterUnlocked: true,
  },
  {
    id: 'lunara',
    name: 'LUNARA',
    title: 'Caçadora do Crepúsculo',
    role: 'Arqueira',
    description:
      'Atiradora ágil equipada com arco arcano de longo alcance. Abate monstros à distância com flechas rápidas e precisas.',
    portraitUrl: '/src/assets/images/hero_lunara_1795260101801.jpg',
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
    unlockCostCoins: 0,
    unlockCostCrystals: 0,
    starterUnlocked: true,
  },
  {
    id: 'morvan',
    name: 'MORVAN',
    title: 'Oráculo das Sombras',
    role: 'Mago',
    description:
      'Feiticeiro sombrio que conjura orbes perseguidores com dano em área, destruindo agrupamentos densos de criaturas.',
    portraitUrl: '/src/assets/images/hero_morvan_1795260101890.jpg',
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
    unlockCostCoins: 450,
    unlockCostCrystals: 20,
    starterUnlocked: false,
  },
  {
    id: 'ryker',
    name: 'RYKER',
    title: 'Lâmina Silenciosa',
    role: 'Assassino',
    description:
      'Extremamente veloz e letal com adagas gêmeas carmesins. Altíssima taxa de ataque e golpes críticos devastadores.',
    portraitUrl: '/src/assets/images/hero_ryker_1795260101892.jpg',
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
    unlockCostCoins: 650,
    unlockCostCrystals: 30,
    starterUnlocked: false,
  },
  {
    id: 'theron',
    name: 'THERON',
    title: 'Bastião Dourado',
    role: 'Paladino',
    description:
      'Guardião blindado de altíssima resistência que golpeia com martelo sagrado em ondas de choque e regenera vida.',
    portraitUrl: '/src/assets/images/hero_theron_1795260100489.jpg',
    accentColor: '#F59E0B',
    secondaryColor: '#FDE68A',
    archetype: 'holy_hammer',
    baseStats: {
      maxHp: 210,
      damage: 28,
      attackSpeed: 1.12,
      moveSpeed: 204,
      range: 152,
      critChance: 0.12,
      armor: 0.24,
    },
    growthPerLevel: {
      maxHp: 24,
      damage: 3.1,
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
        description: 'Invulnerabilidade total (3s), cura de 35% HP e explosão divina em grande área.',
        cooldown: 17,
        color: '#FEF08A',
      },
    ],
    unlockCostCoins: 850,
    unlockCostCrystals: 40,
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

export function getHeroUpgradeCost(currentLevel: number): number {
  return Math.round(120 * Math.pow(1.42, Math.max(0, currentLevel - 1)));
}

export function getHeroEffectiveStats(
  heroId: HeroId,
  heroLevel: number
): HeroDefinition['baseStats'] {
  const hero = HERO_MAP[heroId];
  const bonusLevels = Math.max(0, heroLevel - 1);
  return {
    ...hero.baseStats,
    maxHp: Math.round(hero.baseStats.maxHp + bonusLevels * hero.growthPerLevel.maxHp),
    damage: Math.round(hero.baseStats.damage + bonusLevels * hero.growthPerLevel.damage),
  };
}
