import type {
  BossId,
  CampaignRegionId,
  CompanionDragonState,
  DragonElement,
  DragonEvolutionStage,
  DragonId,
  DragonSkillDefinition,
  DragonTrainingAttribute,
  DragonTrainingStats,
  EggProgressState,
  EquipmentStatsBonus,
  HeroId,
  IncubationMission,
  JournalEntry,
} from '../types/game.ts';

export interface RegionClueLore {
  index: number;
  title: string;
  excerpt: string;
  hint: string;
}

export interface DragonAbilityMilestone {
  unlockLevel: number;
  name: string;
  description: string;
}

export interface DragonEggDefinition {
  id: DragonId;
  eggName: string;
  dragonName: string;
  title: string;
  element: DragonElement;
  elementLabel: string;
  regionId: CampaignRegionId;
  regionName: string;
  secretDungeonName: string;
  guardianName: string;
  exclusiveBossId: BossId;
  imageUrl: string;
  dragonImageUrl: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  eggDescription: string;
  dragonLore: string;
  signatureAbilityName: string;
  signatureAbilitySummary: string;
  incubationRequired: number;
  incubationRequirementHint: string;
  baseStats: {
    attackDamage: number;
    attackCooldown: number; // seconds
    skillCooldown: number; // seconds
    flightSpeed: number;
    elementalPower: number;
  };
  milestones: DragonAbilityMilestone[];
  clues: [RegionClueLore, RegionClueLore, RegionClueLore];
  worldMapCoords: {
    xPct: number; // 0..100
    yPct: number; // 0..100
  };
}

export const CAMPAIGN_LORE = {
  title: 'A Lenda dos Cinco Dragões Perdidos',
  subtitle: 'O Selo de Azrak está se rompendo',
  antagonist: 'AZRAK, O DEVORADOR DE ALMAS',
  prologue:
    'Há milhares de anos, cinco dragões ancestrais guardavam o equilíbrio de DARKORIA, regendo Fogo, Gelo, Sombras, Natureza e Luz. Quando Azrak, o Devorador de Almas, marchou para consumir o mundo, os cinco dragões sacrificaram sua essência para aprisioná-lo em uma dimensão proibida — espalhando seus cinco ovos por regiões remotas. Hoje, fendas arcanas rasgam o selo. Cabe a você desvendar as pistas antigas, derrotar os guardiões das masmorras secretas e despertar os cinco dragões antes que Azrak retorne.',
};

export const SANCTUARY_DRAGON_BANNER_URL =
  '/assets/images/sanctuary_fire_dragon_banner_1795603069160.webp';

export const DRAGON_EGGS: DragonEggDefinition[] = [
  {
    id: 'ignar',
    eggName: 'Ovo de Fogo — Ignar',
    dragonName: 'IGNAR',
    title: 'Soberano das Chamas Primordiais',
    element: 'fogo',
    elementLabel: 'Fogo',
    regionId: 'lost_volcano',
    regionName: 'Vulcão Perdido',
    secretDungeonName: 'Câmara da Forja Profunda',
    guardianName: 'Guardião Magmático',
    exclusiveBossId: 'pyrox',
    imageUrl: '/assets/images/egg_ignar_1795287865111.webp',
    dragonImageUrl: '/assets/images/dragon_ignar_portrait_1795603070292.webp',
    primaryColor: '#EF4444',
    secondaryColor: '#F97316',
    glowColor: '#FB923C',
    eggDescription:
      'Casca de obsidiana vulcânica percorrida por fissuras incandescentes em vermelho e laranja. Irradia calor contínuo capaz de derreter ferro sombrio.',
    dragonLore:
      'Forjado no núcleo das montanhas de cinza, Ignar incinera hordas inteiras com seu sopro flamejante e ondas de impacto em área.',
    signatureAbilityName: 'Sopro de Fogo Ancestral',
    signatureAbilitySummary:
      'Lança rajadas ígneas e explosões de chamas em área que queimam múltiplos monstros.',
    incubationRequired: 100,
    incubationRequirementHint:
      'Absorva calor de batalha derrotando monstros e chefes ou canalize Essência Elemental.',
    baseStats: {
      attackDamage: 26,
      attackCooldown: 1.35,
      skillCooldown: 6.5,
      flightSpeed: 295,
      elementalPower: 18,
    },
    milestones: [
      {
        unlockLevel: 1,
        name: 'Sopro de Fogo',
        description: 'Dispara uma explosão vulcânica em área causando dano flamejante massivo.',
      },
      {
        unlockLevel: 3,
        name: 'Brasa Persistente',
        description: '+25% de raio de explosão e queimadura adicional sobre inimigos atingidos.',
      },
      {
        unlockLevel: 5,
        name: 'Cataclismo de Ignar',
        description: 'Invoca ondas duplas de fogo em área com chance crítica ampliada.',
      },
    ],
    clues: [
      {
        index: 0,
        title: 'Estela de Basalto I',
        excerpt: '“Onde a lava endurece em espiral, o primeiro selo de Ignar repousa sob as cinzas.”',
        hint: 'Continue explorando as fendas vulcânicas em busca da segunda inscrição.',
      },
      {
        index: 1,
        title: 'Runa da Cratera II',
        excerpt: '“O Guardião Magmático desperta apenas quando as três chamas antigas se alinham.”',
        hint: 'Encontre a última estela rúnica para revelar a Câmara da Forja Profunda.',
      },
      {
        index: 2,
        title: 'Selo da Forja III',
        excerpt: '“A Câmara da Forja Profunda se abriu! Derrote o Guardião Magmático e reclame o Ovo de Ignar.”',
        hint: 'Siga o farol escarlate no mapa até o santuário secreto.',
      },
    ],
    worldMapCoords: { xPct: 20, yPct: 72 },
  },
  {
    id: 'glacius',
    eggName: 'Ovo de Gelo — Glacius',
    dragonName: 'GLACIUS',
    title: 'Sentinela do Inverno Eterno',
    element: 'gelo',
    elementLabel: 'Gelo',
    regionId: 'frozen_valley',
    regionName: 'Vale Congelado',
    secretDungeonName: 'Cripta do Gelo Eterno',
    guardianName: 'Guardião da Geada',
    exclusiveBossId: 'kryon',
    imageUrl: '/assets/images/egg_glacius_1795287864112.webp',
    dragonImageUrl: '/assets/images/dragon_glacius_portrait_1795603071075.webp',
    primaryColor: '#38BDF8',
    secondaryColor: '#E0F2FE',
    glowColor: '#7DD3FC',
    eggDescription:
      'Escamas cristalinas em azul glacial e branco neve cobertas por runas de geada viva. Congela o ar ao seu redor em névoa prateada.',
    dragonLore:
      'Senhor dos picos silenciosos, Glacius aprisiona seus alvos em tempestades de gelo que congelam e reduzem drasticamente a velocidade dos inimigos.',
    signatureAbilityName: 'Tempestade Glacial',
    signatureAbilitySummary:
      'Congela inimigos próximos em área, reduzindo sua velocidade de movimento em até 55%.',
    incubationRequired: 120,
    incubationRequirementHint:
      'Acumule energia de caçadas gélidas e derrote chefes para condensar o núcleo cristalino.',
    baseStats: {
      attackDamage: 22,
      attackCooldown: 1.25,
      skillCooldown: 6.2,
      flightSpeed: 305,
      elementalPower: 20,
    },
    milestones: [
      {
        unlockLevel: 1,
        name: 'Nova Glacial',
        description: 'Onda de gelo que congela inimigos e reduz velocidade por 2,8s.',
      },
      {
        unlockLevel: 3,
        name: 'Estilhaço Criogênico',
        description: 'Lanças de gelo perfuram um alvo adicional e ampliam lentidão.',
      },
      {
        unlockLevel: 5,
        name: 'Zero Absoluto',
        description: 'Inimigos congelados recebem +20% de dano de todos os ataques.',
      },
    ],
    clues: [
      {
        index: 0,
        title: 'Monólito da Geada I',
        excerpt: '“Sob o vento uivante do Vale Congelado, o gelo guarda a memória do segundo dragão.”',
        hint: 'Procure mais dois monólitos gélidos espalhados pelo vale.',
      },
      {
        index: 1,
        title: 'Prisma Congelado II',
        excerpt: '“Kryon ergueu muralhas de gelo para ocultar a Cripta onde o ovo azul respira.”',
        hint: 'Apenas mais uma pista para revelar a entrada da Cripta do Gelo Eterno.',
      },
      {
        index: 2,
        title: 'Chave da Geada III',
        excerpt: '“A Cripta do Gelo Eterno foi revelada! Vença o Guardião da Geada para liberar Glacius.”',
        hint: 'Avance ao marcador azul brilhante e quebre o selo do altar.',
      },
    ],
    worldMapCoords: { xPct: 24, yPct: 24 },
  },
  {
    id: 'noxar',
    eggName: 'Ovo das Sombras — Noxar',
    dragonName: 'NOXAR',
    title: 'Espectro do Véu Noturno',
    element: 'sombras',
    elementLabel: 'Sombras',
    regionId: 'shadow_forest',
    regionName: 'Floresta Sombria',
    secretDungeonName: 'Abismo das Raízes Negras',
    guardianName: 'Guardião do Véu',
    exclusiveBossId: 'umbrax',
    imageUrl: '/assets/images/egg_noxar_1795287855743.webp',
    dragonImageUrl: '/assets/images/dragon_noxar_portrait_1795603071299.webp',
    primaryColor: '#9333EA',
    secondaryColor: '#1E1B4B',
    glowColor: '#C084FC',
    eggDescription:
      'Casca de ônix negro absoluto cortada por veios arcanos roxos pulsantes. Absorve a luz ao redor e murmura ecos do plano etéreo.',
    dragonLore:
      'Mestre da furtividade e do vazio, Noxar envolve seu aliado em invisibilidade sombria enquanto desfere golpes precisos das trevas.',
    signatureAbilityName: 'Véu de Invisibilidade',
    signatureAbilitySummary:
      'Envolve o herói em camuflagem sombria (evasão + bônus crítico) e dispara lâminas das trevas.',
    incubationRequired: 140,
    incubationRequirementHint:
      'Alimente o ovo com sombras de monstros abatidos em combate ou Essência Elemental.',
    baseStats: {
      attackDamage: 29,
      attackCooldown: 1.12,
      skillCooldown: 7.5,
      flightSpeed: 335,
      elementalPower: 22,
    },
    milestones: [
      {
        unlockLevel: 1,
        name: 'Véu Sombrio',
        description: 'Concede 2,5s de invisibilidade tática e +25% de chance crítica ao herói.',
      },
      {
        unlockLevel: 3,
        name: 'Lâmina do Eclipse',
        description: 'Ataques sombrios de Noxar têm 35% de chance de acerto crítico.',
      },
      {
        unlockLevel: 5,
        name: 'Domínio da Penumbra',
        description: 'Duração da invisibilidade aumentada para 3,8s com descarga sombria final.',
      },
    ],
    clues: [
      {
        index: 0,
        title: 'Totem da Penumbra I',
        excerpt: '“Entre troncos retorcidos onde a lua nunca toca o chão, Noxar ocultou sua linhagem.”',
        hint: 'Encontre os outros totens sombrios perdidos na floresta.',
      },
      {
        index: 1,
        title: 'Sussurro de Ônix II',
        excerpt: '“Umbrax, servo de Azrak, vigia as sombras para impedir que o ovo negro seja tocado.”',
        hint: 'Mais um totem revelará a entrada do Abismo das Raízes Negras.',
      },
      {
        index: 2,
        title: 'Selo do Eclipse III',
        excerpt: '“O Abismo das Raízes Negras se abriu! Derrote o Guardião do Véu e recupere Noxar.”',
        hint: 'Siga o sinal violeta até o santuário secreto.',
      },
    ],
    worldMapCoords: { xPct: 50, yPct: 48 },
  },
  {
    id: 'sylvara',
    eggName: 'Ovo da Natureza — Sylvara',
    dragonName: 'SYLVARA',
    title: 'Guardiã da Seiva Ancestral',
    element: 'natureza',
    elementLabel: 'Natureza',
    regionId: 'ancestral_forest',
    regionName: 'Floresta Ancestral',
    secretDungeonName: 'Santuário da Árvore-Mãe',
    guardianName: 'Guardião Espinheiro',
    exclusiveBossId: 'thornax',
    imageUrl: '/assets/images/egg_sylvara_1795287858396.webp',
    dragonImageUrl: '/assets/images/dragon_sylvara_portrait_1795603070911.webp',
    primaryColor: '#10B981',
    secondaryColor: '#34D399',
    glowColor: '#4ADE80',
    eggDescription:
      'Escamas em verde esmeralda e jade entrelaçadas por raízes bioluminescentes vivas. Pulsa com o ritmo vital das matas primitivas.',
    dragonLore:
      'Espírito vivo da criação, Sylvara restaura a vitalidade do herói em combate enquanto envenena inimigos com esporos tóxicos esmeralda.',
    signatureAbilityName: 'Pulso de Seiva e Veneno',
    signatureAbilitySummary:
      'Cura o jogador periodicamente e aplica veneno contínuo nos inimigos atingidos.',
    incubationRequired: 150,
    incubationRequirementHint:
      'Nutra a semente dracônica com vitórias em caçadas e Essência Elemental.',
    baseStats: {
      attackDamage: 21,
      attackCooldown: 1.28,
      skillCooldown: 7.0,
      flightSpeed: 310,
      elementalPower: 24,
    },
    milestones: [
      {
        unlockLevel: 1,
        name: 'Bênção da Seiva',
        description: 'Restaura 10% da vida máxima do herói e envenena inimigos próximos.',
      },
      {
        unlockLevel: 3,
        name: 'Esporos Corrosivos',
        description: 'Dano de veneno aumentado em +45% ao longo de 4 segundos.',
      },
      {
        unlockLevel: 5,
        name: 'Renascimento Ancestral',
        description: 'Cura ampliada para 16% da vida máxima e purifica lentidão.',
      },
    ],
    clues: [
      {
        index: 0,
        title: 'Raiz Rúnica I',
        excerpt: '“A seiva esmeralda corre apenas para aqueles que ouvem o chamado da Floresta Ancestral.”',
        hint: 'Explore a clareira para localizar as próximas raízes rúnicas.',
      },
      {
        index: 1,
        title: 'Círculo de Musgo II',
        excerpt: '“Thornax ergueu espinhos colossais em volta do Santuário da Árvore-Mãe.”',
        hint: 'Falta apenas uma pista para desbloquear o santuário verdejante.',
      },
      {
        index: 2,
        title: 'Semente do Selo III',
        excerpt: '“O Santuário da Árvore-Mãe despertou! Vença o Guardião Espinheiro e resgate Sylvara.”',
        hint: 'Dirija-se ao altar esmeralda revelado no minimapa.',
      },
    ],
    worldMapCoords: { xPct: 76, yPct: 68 },
  },
  {
    id: 'aetherion',
    eggName: 'Ovo da Luz — Aetherion',
    dragonName: 'AETHERION',
    title: 'Arcanjo Dracônico do Alvorecer',
    element: 'luz',
    elementLabel: 'Luz',
    regionId: 'celestial_temple',
    regionName: 'Templo Celestial',
    secretDungeonName: 'Câmara do Sol Selado',
    guardianName: 'Guardião Áureo',
    exclusiveBossId: 'solaris',
    imageUrl: '/assets/images/egg_aetherion_1795287857566.webp',
    dragonImageUrl: '/assets/images/dragon_aetherion_portrait_1795603071622.webp',
    primaryColor: '#F59E0B',
    secondaryColor: '#FEF3C7',
    glowColor: '#FDE68A',
    eggDescription:
      'Relíquia de marfim luminoso e filigrana em ouro forjado, envolta por uma auréola solar constante. É a chave suprema contra Azrak.',
    dragonLore:
      'O mais antigo dos cinco guardiões, Aetherion desce dos céus com raios sagrados purificadores e ergue escudos de luz dourada sobre seu portador.',
    signatureAbilityName: 'Julgamento e Égide Solar',
    signatureAbilitySummary:
      'Sopro de luz dourada pela boca, chuva de lanças solares, raios sagrados de dano massivo e barreira protetora dourada. O dragão premium, o mais forte de DARKORIA.',
    incubationRequired: 180,
    incubationRequirementHint:
      'Complete batalhas heroicas e canalize Essência Elemental para despertar a Luz Primordial.',
    // Premium/mítico: bem mais forte que os outros quatro dragões.
    baseStats: {
      attackDamage: 46,
      attackCooldown: 1.05,
      skillCooldown: 6.4,
      flightSpeed: 365,
      elementalPower: 40,
    },
    milestones: [
      {
        unlockLevel: 1,
        name: 'Égide Celestial',
        description: 'Concede escudo sagrado por 3s ao herói e fulmina inimigos com luz.',
      },
      {
        unlockLevel: 3,
        name: 'Lança do Alvorecer',
        description: 'Raios sagrados causam +35% de dano contra chefes e guardiões.',
      },
      {
        unlockLevel: 5,
        name: 'Esplendor de Aetherion',
        description: 'O escudo solar explode ao expirar, empurrando e punindo todos ao redor.',
      },
    ],
    clues: [
      {
        index: 0,
        title: 'Inscrição Solar I',
        excerpt: '“No alto do Templo Celestial, a luz dos cinco juramentos ainda resiste a Azrak.”',
        hint: 'Encontre os próximos altares solares para decifrar a câmara oculta.',
      },
      {
        index: 1,
        title: 'Espelho do Alvorecer II',
        excerpt: '“Solaris, corrompido pelo Devorador de Almas, guarda a porta da Câmara do Sol Selado.”',
        hint: 'A última inscrição iluminará o caminho para o ovo dourado.',
      },
      {
        index: 2,
        title: 'Chama da Alvorada III',
        excerpt: '“A Câmara do Sol Selado está aberta! Derrote o Guardião Áureo e erga o Ovo de Aetherion.”',
        hint: 'Siga o feixe dourado até o santuário celestial.',
      },
    ],
    worldMapCoords: { xPct: 78, yPct: 24 },
  },
];

export const DRAGON_EGG_MAP: Record<DragonId, DragonEggDefinition> = DRAGON_EGGS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DragonId, DragonEggDefinition>
);

export const REGION_TO_DRAGON_DEF: Record<CampaignRegionId, DragonEggDefinition> =
  DRAGON_EGGS.reduce(
    (acc, item) => {
      acc[item.regionId] = item;
      return acc;
    },
    {} as Record<CampaignRegionId, DragonEggDefinition>
  );

export const MAX_DRAGON_LEVEL = 50;

export interface DragonEvolutionInfo {
  stage: DragonEvolutionStage;
  tierIndex: 1 | 2 | 3 | 4 | 5;
  label: string;
  minLevel: number;
  maxLevel: number;
  nextLevel: number | null;
  scaleMultiplier: number;
  wingspanMultiplier: number;
  powerMultiplier: number;
  synergyMultiplier: number;
  badgeColor: string;
  auraLabel: string;
  visualSummary: string;
}

export const DRAGON_EVOLUTION_STAGES: DragonEvolutionInfo[] = [
  {
    stage: 'filhote',
    tierIndex: 1,
    label: 'Filhote',
    minLevel: 1,
    maxLevel: 10,
    nextLevel: 11,
    scaleMultiplier: 0.78,
    wingspanMultiplier: 0.88,
    powerMultiplier: 1.0,
    synergyMultiplier: 1.0,
    badgeColor: '#94A3B8',
    auraLabel: 'Centelha Elemental',
    visualSummary: 'Corpo compacto, asas ágeis e brilho elemental recém-desperto.',
  },
  {
    stage: 'jovem',
    tierIndex: 2,
    label: 'Jovem',
    minLevel: 11,
    maxLevel: 20,
    nextLevel: 21,
    scaleMultiplier: 0.94,
    wingspanMultiplier: 1.0,
    powerMultiplier: 1.24,
    synergyMultiplier: 1.3,
    badgeColor: '#38BDF8',
    auraLabel: 'Vigor Elemental',
    visualSummary: 'Chifres alongados, esporões malares e crista dorsal luminosa.',
  },
  {
    stage: 'adulto',
    tierIndex: 3,
    label: 'Adulto',
    minLevel: 21,
    maxLevel: 30,
    nextLevel: 31,
    scaleMultiplier: 1.08,
    wingspanMultiplier: 1.12,
    powerMultiplier: 1.5,
    synergyMultiplier: 1.62,
    badgeColor: '#C084FC',
    auraLabel: 'Aura Soberana',
    visualSummary: 'Asas amplas, escamas blindadas, cauda com lâmina dupla e aura viva.',
  },
  {
    stage: 'ancestral',
    tierIndex: 4,
    label: 'Ancestral',
    minLevel: 31,
    maxLevel: 40,
    nextLevel: 41,
    scaleMultiplier: 1.2,
    wingspanMultiplier: 1.2,
    powerMultiplier: 1.82,
    synergyMultiplier: 1.95,
    badgeColor: '#F59E0B',
    auraLabel: 'Halo Rúnico Orbital',
    visualSummary: 'Coroa luminosa, anel rúnico com 6 cristais orbitais e asas incandescentes.',
  },
  {
    stage: 'lendario',
    tierIndex: 5,
    label: 'Lendário',
    minLevel: 41,
    maxLevel: 50,
    nextLevel: null,
    scaleMultiplier: 1.32,
    wingspanMultiplier: 1.28,
    powerMultiplier: 2.2,
    synergyMultiplier: 2.35,
    badgeColor: '#FDE047',
    auraLabel: 'Convergência Celestial',
    visualSummary: 'Coroa imperial tripla, duplo halo contrarrotativo, 8 cristais e poder máximo.',
  },
];

export function getDragonEvolutionStage(level: number): DragonEvolutionInfo {
  if (level >= 41) return DRAGON_EVOLUTION_STAGES[4];
  if (level >= 31) return DRAGON_EVOLUTION_STAGES[3];
  if (level >= 21) return DRAGON_EVOLUTION_STAGES[2];
  if (level >= 11) return DRAGON_EVOLUTION_STAGES[1];
  return DRAGON_EVOLUTION_STAGES[0];
}

export interface DragonHeroSynergy {
  name: string;
  description: string;
  isSupremeAffinity: boolean;
  preferredHeroes: HeroId[];
  bonuses: EquipmentStatsBonus;
}

const DRAGON_SYNERGY_CONFIG: Record<
  DragonId,
  {
    baseName: string;
    supremeName: string;
    preferredHeroes: HeroId[];
    baseBonuses: EquipmentStatsBonus;
    supremeExtraBonuses: EquipmentStatsBonus;
  }
> = {
  ignar: {
    baseName: 'Vínculo das Brasas',
    supremeName: 'Lâmina da Chama Primordial',
    preferredHeroes: ['kael'],
    baseBonuses: { damagePct: 0.06, critChancePct: 0.025 },
    supremeExtraBonuses: { damagePct: 0.05, critChancePct: 0.03 },
  },
  glacius: {
    baseName: 'Vínculo da Geada',
    supremeName: 'Flecha do Inverno Eterno',
    preferredHeroes: ['lunara'],
    baseBonuses: { attackSpeedPct: 0.06, moveSpeedPct: 0.04 },
    supremeExtraBonuses: { attackSpeedPct: 0.05, critChancePct: 0.035 },
  },
  noxar: {
    baseName: 'Vínculo da Penumbra',
    supremeName: 'Pacto do Eclipse Sombrio',
    preferredHeroes: ['ryker', 'morvan'],
    baseBonuses: { critChancePct: 0.045, damagePct: 0.04 },
    supremeExtraBonuses: { critChancePct: 0.04, attackSpeedPct: 0.04 },
  },
  sylvara: {
    baseName: 'Vínculo da Seiva',
    supremeName: 'Coração da Floresta Arcana',
    preferredHeroes: ['lunara', 'morvan'],
    baseBonuses: { maxHpPct: 0.08, moveSpeedPct: 0.04 },
    supremeExtraBonuses: { maxHpPct: 0.06, damagePct: 0.04 },
  },
  aetherion: {
    baseName: 'Vínculo da Aurora',
    supremeName: 'Juramento do Alvorecer Celestial',
    preferredHeroes: ['theron', 'kael'],
    baseBonuses: { armorPct: 0.045, maxHpPct: 0.07, damagePct: 0.04 },
    supremeExtraBonuses: { armorPct: 0.035, damagePct: 0.05 },
  },
};

export function getDragonHeroSynergy(
  dragonId: DragonId,
  dragonLevel: number,
  heroId: HeroId
): DragonHeroSynergy {
  const cfg = DRAGON_SYNERGY_CONFIG[dragonId];
  const evo = getDragonEvolutionStage(dragonLevel);
  const mult = evo.synergyMultiplier;
  const isSupremeAffinity = cfg.preferredHeroes.includes(heroId);

  const scaleBonus = (
    a?: number,
    b?: number
  ): number | undefined => {
    const base = (a ?? 0) + (isSupremeAffinity ? (b ?? 0) : 0);
    if (base <= 0) return undefined;
    return +(base * mult).toFixed(4);
  };

  const bonuses: EquipmentStatsBonus = {
    damagePct: scaleBonus(cfg.baseBonuses.damagePct, cfg.supremeExtraBonuses.damagePct),
    maxHpPct: scaleBonus(cfg.baseBonuses.maxHpPct, cfg.supremeExtraBonuses.maxHpPct),
    attackSpeedPct: scaleBonus(
      cfg.baseBonuses.attackSpeedPct,
      cfg.supremeExtraBonuses.attackSpeedPct
    ),
    moveSpeedPct: scaleBonus(cfg.baseBonuses.moveSpeedPct, cfg.supremeExtraBonuses.moveSpeedPct),
    critChancePct: scaleBonus(
      cfg.baseBonuses.critChancePct,
      cfg.supremeExtraBonuses.critChancePct
    ),
    armorPct: scaleBonus(cfg.baseBonuses.armorPct, cfg.supremeExtraBonuses.armorPct),
  };

  return {
    name: isSupremeAffinity ? cfg.supremeName : cfg.baseName,
    description: isSupremeAffinity
      ? `Afinidade Suprema ativa (${evo.label} ×${mult.toFixed(2)}): ressonância elemental amplificada com este herói.`
      : `Sinergia Elemental (${evo.label} ×${mult.toFixed(2)}): fortalece seu herói em combate.`,
    isSupremeAffinity,
    preferredHeroes: cfg.preferredHeroes,
    bonuses,
  };
}

export const DRAGON_BOND_QUOTES: Record<DragonId, string[]> = {
  ignar: [
    'Ignar ruge com brasas douradas, aquecendo sua lâmina para a próxima caçada!',
    'Fagulhas vulcânicas dançam ao redor de suas asas em sinal de lealdade.',
    'O calor primordial de Ignar pulsa em sintonia com o seu coração de guerreiro.',
  ],
  glacius: [
    'Glacius inclina a crista cristalina e envolve o ar em uma brisa prateada serena.',
    'Flocos rúnicos orbitam o dragão enquanto seus olhos azuis brilham em reconhecimento.',
    'A sentinela do inverno eterno jura congelar qualquer horda que ameaçar você.',
  ],
  noxar: [
    'Noxar desaparece por um instante na névoa violeta e reaparece pousando sobre sua sombra.',
    'As escamas de ônix vibram com energia do eclipse ao seu toque.',
    'Os olhos arcanos de Noxar cravam-se no horizonte, prontos para emboscar seus inimigos.',
  ],
  sylvara: [
    'Sylvara abre as asas esmeralda e espalha pólen bioluminescente restaurador ao redor.',
    'Raízes luminosas brilham suavemente enquanto a guardiã responde ao seu chamado.',
    'A seiva ancestral flui em harmonia, renovando suas forças antes da batalha.',
  ],
  aetherion: [
    'Aetherion ergue sua auréola solar e banha o santuário com luz dourada purificadora!',
    'O arcanjo dracônico bate as asas majestosas, selando o juramento contra Azrak.',
    'Raios de alvorecer refletem nas escamas de marfim e ouro em profunda reverência.',
  ],
};

export const MAX_DRAGON_TRAINING_RANK = 20;

export const DEFAULT_DRAGON_TRAINING: DragonTrainingStats = {
  attack: 0,
  resistance: 0,
  speed: 0,
  elemental: 0,
};

export interface DragonTrainingAttributeMeta {
  id: DragonTrainingAttribute;
  label: string;
  shortLabel: string;
  description: string;
  bonusPerRankLabel: string;
  accentColor: string;
}

export const DRAGON_TRAINING_ATTRIBUTES: DragonTrainingAttributeMeta[] = [
  {
    id: 'attack',
    label: 'Ataque Dracônico',
    shortLabel: 'Ataque',
    description: 'Amplia o dano dos ataques básicos, rajadas e acertos críticos do dragão.',
    bonusPerRankLabel: '+7% Dano / +0,8% Crítico por nível',
    accentColor: '#F43F5E',
  },
  {
    id: 'resistance',
    label: 'Resistência Ancestral',
    shortLabel: 'Resistência',
    description: 'Fortalece escamas protetoras, elevando Vida e Armadura do herói + curas/escudos.',
    bonusPerRankLabel: '+0,6% HP & +0,35% Armadura ao herói · +4% Proteção',
    accentColor: '#38BDF8',
  },
  {
    id: 'speed',
    label: 'Velocidade de Voo',
    shortLabel: 'Velocidade',
    description: 'Acelera o voo orbital, cadência de disparos e reduz a recarga das 3 habilidades.',
    bonusPerRankLabel: '+4% Voo · -2% Recarga das habilidades por nível',
    accentColor: '#34D399',
  },
  {
    id: 'elemental',
    label: 'Poder Elemental',
    shortLabel: 'Elemental',
    description: 'Potencializa o poder mágico, raio de explosão e duração de queimadura, gelo e veneno.',
    bonusPerRankLabel: '+8% Poder Elemental · +2,5% Alcance & Duração',
    accentColor: '#F59E0B',
  },
];

export function normalizeDragonTraining(
  raw?: Partial<DragonTrainingStats> | null
): DragonTrainingStats {
  const clamp = (v: unknown) =>
    Math.max(0, Math.min(MAX_DRAGON_TRAINING_RANK, Math.floor(Number(v) || 0)));
  return {
    attack: clamp(raw?.attack),
    resistance: clamp(raw?.resistance),
    speed: clamp(raw?.speed),
    elemental: clamp(raw?.elemental),
  };
}

export function getDragonTrainingCost(currentRank: number): {
  essenceCost: number;
  coinsCost: number;
  xpGain: number;
} {
  const rank = Math.max(0, Math.min(MAX_DRAGON_TRAINING_RANK, Math.floor(currentRank)));
  return {
    essenceCost: 12 + rank * 5,
    coinsCost: 75 + rank * 45,
    xpGain: 75 + rank * 18,
  };
}

export const DRAGON_SKILLS_MAP: Record<
  DragonId,
  [DragonSkillDefinition, DragonSkillDefinition, DragonSkillDefinition]
> = {
  ignar: [
    {
      slot: 1,
      id: 'ignar_fire_breath',
      name: 'Sopro Vulcânico',
      shortLabel: 'Sopro',
      unlockLevel: 1,
      unlockStageLabel: 'Filhote (Nv.1)',
      cooldown: 6.2,
      description: 'Lança explosão flamejante em área no alvo mais próximo, incinerando hordas.',
      accentColor: '#EF4444',
    },
    {
      slot: 2,
      id: 'ignar_magma_ring',
      name: 'Anel de Magma',
      shortLabel: 'Magma',
      unlockLevel: 11,
      unlockStageLabel: 'Jovem (Nv.11)',
      cooldown: 10.5,
      description: 'Onda de lava ao redor do herói que repele inimigos e causa queimadura contínua.',
      accentColor: '#F97316',
    },
    {
      slot: 3,
      id: 'ignar_cataclysm',
      name: 'Cataclismo de Ignar',
      shortLabel: 'Meteoros',
      unlockLevel: 21,
      unlockStageLabel: 'Adulto (Nv.21)',
      cooldown: 16.0,
      description: 'Invoca 3 meteoros vulcânicos de impacto crítico massivo sobre os inimigos.',
      accentColor: '#FACC15',
    },
  ],
  glacius: [
    {
      slot: 1,
      id: 'glacius_zero',
      name: 'Zero Glacial',
      shortLabel: 'Zero',
      unlockLevel: 1,
      unlockStageLabel: 'Filhote (Nv.1)',
      cooldown: 6.4,
      description: 'Pulso criogênico ao redor do herói que congela e reduz a velocidade dos monstros.',
      accentColor: '#38BDF8',
    },
    {
      slot: 2,
      id: 'glacius_frost_lances',
      name: 'Lanças de Geada',
      shortLabel: 'Lanças',
      unlockLevel: 11,
      unlockStageLabel: 'Jovem (Nv.11)',
      cooldown: 9.8,
      description: 'Dispara 5 estacas perfurantes de gelo teleguiadas que congelam alvos atingidos.',
      accentColor: '#7DD3FC',
    },
    {
      slot: 3,
      id: 'glacius_eternal_blizzard',
      name: 'Inverno Eterno',
      shortLabel: 'Nevasca',
      unlockLevel: 21,
      unlockStageLabel: 'Adulto (Nv.21)',
      cooldown: 16.5,
      description: 'Tempestade glacial de amplo alcance que paralisa hordas e envolve o herói em barreira.',
      accentColor: '#E0F2FE',
    },
  ],
  noxar: [
    {
      slot: 1,
      id: 'noxar_shadow_veil',
      name: 'Véu Sombrio',
      shortLabel: 'Véu',
      unlockLevel: 1,
      unlockStageLabel: 'Filhote (Nv.1)',
      cooldown: 7.2,
      description: 'Ativa camuflagem sombria no herói e lança adagas espectrais críticas.',
      accentColor: '#9333EA',
    },
    {
      slot: 2,
      id: 'noxar_eclipse_blades',
      name: 'Lâminas do Eclipse',
      shortLabel: 'Eclipse',
      unlockLevel: 11,
      unlockStageLabel: 'Jovem (Nv.11)',
      cooldown: 10.2,
      description: 'Leque de 6 lâminas sombrias perfurantes que drenam essência vital para o herói.',
      accentColor: '#C084FC',
    },
    {
      slot: 3,
      id: 'noxar_abyssal_rift',
      name: 'Abismo de Noxar',
      shortLabel: 'Abismo',
      unlockLevel: 21,
      unlockStageLabel: 'Adulto (Nv.21)',
      cooldown: 16.5,
      description: 'Fenda sombria que puxa monstros para o centro e detona com críticos devastadores.',
      accentColor: '#E879F9',
    },
  ],
  sylvara: [
    {
      slot: 1,
      id: 'sylvara_ancient_sap',
      name: 'Seiva Ancestral',
      shortLabel: 'Seiva',
      unlockLevel: 1,
      unlockStageLabel: 'Filhote (Nv.1)',
      cooldown: 7.5,
      description: 'Restaura vida do herói e libera nuvem de esporos venenosos em área.',
      accentColor: '#10B981',
    },
    {
      slot: 2,
      id: 'sylvara_entangling_roots',
      name: 'Raízes Aprisionadoras',
      shortLabel: 'Raízes',
      unlockLevel: 11,
      unlockStageLabel: 'Jovem (Nv.11)',
      cooldown: 10.8,
      description: 'Raízes arcanas prendem e envenenam inimigos próximos, reduzindo seu avanço.',
      accentColor: '#34D399',
    },
    {
      slot: 3,
      id: 'sylvara_forest_awakening',
      name: 'Despertar da Floresta',
      shortLabel: 'Floresta',
      unlockLevel: 21,
      unlockStageLabel: 'Adulto (Nv.21)',
      cooldown: 17.0,
      description: 'Cura profunda ao herói + enxame de 8 espinhos venenosos perfurantes em todas as direções.',
      accentColor: '#86EFAC',
    },
  ],
  aetherion: [
    {
      slot: 1,
      id: 'aetherion_aegis',
      name: 'Égide da Aurora',
      shortLabel: 'Égide',
      unlockLevel: 1,
      unlockStageLabel: 'Filhote (Nv.1)',
      cooldown: 7.8,
      description: 'Envolve o herói em escudo invulnerável dourado e atinge inimigos com luz sagrada.',
      accentColor: '#F59E0B',
    },
    {
      slot: 2,
      id: 'aetherion_solar_pillars',
      name: 'Raios Solares',
      shortLabel: 'Solares',
      unlockLevel: 11,
      unlockStageLabel: 'Jovem (Nv.11)',
      cooldown: 10.5,
      description: 'Invoca 5 pilares de luz celestial que caem sobre os inimigos mais próximos.',
      accentColor: '#FDE047',
    },
    {
      slot: 3,
      id: 'aetherion_celestial_judgment',
      name: 'Julgamento Celestial',
      shortLabel: 'Julgamento',
      unlockLevel: 21,
      unlockStageLabel: 'Adulto (Nv.21)',
      cooldown: 17.5,
      description: 'Supernova sagrada que cura o herói, renova o escudo dourado e dizima hordas em área.',
      accentColor: '#FEF08A',
    },
  ],
};

export function getDragonXpForLevel(level: number): number {
  const lv = Math.max(1, Math.min(MAX_DRAGON_LEVEL, Math.floor(level)));
  // Curva reorganizada: Adulto (21) em ~21 partidas boas, Ancestral (31)
  // em ~61 e Lendário (41) em ~135 (treino acelera) — sem grind impossível.
  return Math.round(70 + (lv - 1) * 20 + Math.pow(lv - 1, 2) * 3.5);
}

export function grantDragonXp(
  dragon: CompanionDragonState,
  xpAmount: number
): { dragon: CompanionDragonState; leveledUp: boolean } {
  if (!dragon.unlocked || xpAmount <= 0) {
    return { dragon, leveledUp: false };
  }
  let level = dragon.level;
  let xp = dragon.xp + Math.round(xpAmount);
  let leveledUp = false;

  while (level < MAX_DRAGON_LEVEL && xp >= getDragonXpForLevel(level)) {
    xp -= getDragonXpForLevel(level);
    level += 1;
    leveledUp = true;
  }
  if (level >= MAX_DRAGON_LEVEL) {
    xp = 0;
  }

  return {
    dragon: {
      ...dragon,
      level,
      xp,
    },
    leveledUp,
  };
}

export function getDragonEffectiveStats(
  dragonId: DragonId,
  level: number,
  training?: Partial<DragonTrainingStats> | null
): {
  attackDamage: number;
  attackCooldown: number;
  skillCooldown: number;
  elementalPower: number;
  flightSpeed: number;
  resistanceBonus: number;
  critChanceBonus: number;
  cooldownMultiplier: number;
  elementalAreaMultiplier: number;
  protectionMultiplier: number;
} {
  const def = DRAGON_EGG_MAP[dragonId];
  const safeLevel = Math.max(1, Math.min(MAX_DRAGON_LEVEL, Math.floor(level)));
  const lvOffset = safeLevel - 1;
  const evo = getDragonEvolutionStage(safeLevel);
  const tr = normalizeDragonTraining(training);

  const attackMult = 1 + tr.attack * 0.07;
  const speedCdMult = Math.max(0.58, 1 - tr.speed * 0.02);
  const elementalMult = 1 + tr.elemental * 0.08;

  return {
    attackDamage: Math.round(
      def.baseStats.attackDamage * (1 + lvOffset * 0.12) * evo.powerMultiplier * attackMult
    ),
    attackCooldown: Math.max(
      0.38,
      +(def.baseStats.attackCooldown * Math.pow(0.978, lvOffset) * speedCdMult).toFixed(2)
    ),
    skillCooldown: Math.max(
      2.4,
      +(def.baseStats.skillCooldown * Math.pow(0.978, lvOffset) * speedCdMult).toFixed(2)
    ),
    elementalPower: Math.round(
      def.baseStats.elementalPower * (1 + lvOffset * 0.14) * evo.powerMultiplier * elementalMult
    ),
    flightSpeed: Math.round((def.baseStats.flightSpeed + lvOffset * 5) * (1 + tr.speed * 0.04)),
    resistanceBonus: Math.round((12 + lvOffset * 3 + tr.resistance * 8) * evo.powerMultiplier),
    critChanceBonus: +(tr.attack * 0.008).toFixed(3),
    cooldownMultiplier: +(Math.pow(0.985, lvOffset) * speedCdMult).toFixed(3),
    elementalAreaMultiplier: +(1 + tr.elemental * 0.025).toFixed(3),
    protectionMultiplier: +(1 + tr.resistance * 0.04).toFixed(3),
  };
}

export function createDefaultIncubationMissions(eggId: DragonId): IncubationMission[] {
  const def = DRAGON_EGG_MAP[eggId];
  const baseEnergy = Math.max(25, Math.round(def.incubationRequired * 0.28));
  return [
    {
      id: `${eggId}_inc_kills`,
      title: `Chama de Batalha (${def.dragonName})`,
      description: `Abata 45 monstros em qualquer região para alimentar o pedestal de ${def.elementLabel}.`,
      kind: 'kills',
      progress: 0,
      target: 45,
      energyReward: baseEnergy,
      claimed: false,
    },
    {
      id: `${eggId}_inc_matches`,
      title: `Expedição Elemental (${def.regionName})`,
      description: `Conclua 2 caçadas ou expedições para canalizar energia ancestral até o ovo.`,
      kind: 'matches',
      progress: 0,
      target: 2,
      energyReward: baseEnergy,
      claimed: false,
    },
    {
      id: `${eggId}_inc_boss`,
      title: `Essência de Guardião`,
      description: `Derrote 1 chefe ou guardião para acelerar as rachaduras do ovo de ${def.dragonName}.`,
      kind: 'bosses',
      progress: 0,
      target: 1,
      energyReward: Math.round(baseEnergy * 1.25),
      claimed: false,
    },
  ];
}

export function createDefaultEggState(
  eggId: DragonId,
  ownerPlayerId: string
): EggProgressState {
  const def = DRAGON_EGG_MAP[eggId];
  return {
    eggId,
    status: 'not_found',
    cluesFound: [],
    dungeonUnlocked: false,
    guardianDefeated: false,
    foundAt: null,
    hatchedAt: null,
    incubationProgress: 0,
    incubationRequired: def.incubationRequired,
    isIncubating: false,
    incubationMissions: createDefaultIncubationMissions(eggId),
    ownerPlayerId,
    serverVerified: false,
    persistenceStatus: 'local_offline',
  };
}

export function createDefaultDragonState(dragonId: DragonId): CompanionDragonState {
  return {
    dragonId,
    unlocked: false,
    level: 1,
    xp: 0,
    totalKillsAssisted: 0,
    hatchedAt: null,
    training: { ...DEFAULT_DRAGON_TRAINING },
  };
}

export function createInitialJournalEntries(): JournalEntry[] {
  return [
    {
      id: 'lore_prologue_azrak',
      timestamp: Date.now(),
      category: 'historia',
      title: 'A Lenda dos Cinco Dragões Perdidos',
      text: CAMPAIGN_LORE.prologue,
    },
  ];
}
