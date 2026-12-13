import type {
  BagItemKind,
  EnchantmentElement,
  ItemRarity,
  MarketCategory,
  MarketCurrency,
} from '../types/game.ts';

/**
 * Pure TypeScript Market, Bag Items, Blacksmith Recipes & Daily Rewards Catalog.
 * Zero DOM or image imports so BOTH Express server.ts (authoritative pricing/crafting)
 * and React client share the exact same source of truth.
 */

export interface MarketNpcInfo {
  id: 'valdrik' | 'torin';
  name: string;
  title: string;
  greeting: string;
  accentColor: string;
}

export const MERCHANT_NPC: MarketNpcInfo = {
  id: 'valdrik',
  name: 'Valdrik',
  title: 'Mercador do Crepúsculo',
  greeting:
    'Aço temperado, elixires arcanos e relíquias das terras sombrias. Tudo tem seu preço em Darkoria — escolha com sabedoria.',
  accentColor: '#F59E0B',
};

export const BLACKSMITH_NPC: MarketNpcInfo = {
  id: 'torin',
  name: 'Torin',
  title: 'Mestre Ferreiro Ancestral',
  greeting:
    'Traga-me minérios das profundezas, essências de dragões e núcleos de chefes. Na minha bigorna, aço comum vira lenda.',
  accentColor: '#FB7185',
};

export interface MarketItemDefinition {
  id: string;
  name: string;
  category: MarketCategory;
  subLabel: string;
  rarity: ItemRarity;
  description: string;
  effectSummary: string;
  price: number;
  currency: MarketCurrency;
  sellPriceCoins: number;
  dailyStock: number; // max units purchasable per day
  kind: 'equipment' | BagItemKind;
  equipmentTemplateId?: string; // when kind === 'equipment'
  cannotSell?: boolean; // true for quest-unique items
  potionBuff?: 'strength' | 'speed' | 'resistance' | 'mana' | 'heal';
  dragonXpGain?: number;
  incubationEnergyGain?: number;
  essenceGrant?: number;
  fragmentGrant?: number;
  unlocksRecipeId?: string;
}

export const MARKET_CATEGORY_META: ReadonlyArray<{
  id: MarketCategory;
  label: string;
  subtitle: string;
}> = [
  { id: 'weapons', label: 'Armas', subtitle: 'Espadas, Arcos, Cajados, Adagas e Duas Mãos' },
  { id: 'armor', label: 'Armaduras', subtitle: 'Capacetes, Peitorais, Calças, Botas, Luvas e Escudos' },
  { id: 'potions', label: 'Poções', subtitle: 'Vida, Mana, Força, Velocidade, Resistência e Elixires' },
  { id: 'materials', label: 'Materiais', subtitle: 'Minérios, Cristais, Fragmentos, Couro e Chefes' },
  { id: 'dragons', label: 'Dragões', subtitle: 'Alimentos, Essências Elementais e Evolução Dracônica' },
  { id: 'special', label: 'Itens Especiais', subtitle: 'Chaves, Pergaminhos, Encantamento, Baús e Eventos' },
];

export const MARKET_CATALOG: MarketItemDefinition[] = [
  // ==================== 1. ARMAS ====================
  {
    id: 'mkt_wpn_iron_blade',
    name: 'Lâmina de Ferro Sombrio',
    category: 'weapons',
    subLabel: 'Espada',
    rarity: 'comum',
    description: 'Espada confiável das sentinelas da fronteira de Darkoria.',
    effectSummary: '+8% Dano Base',
    price: 160,
    currency: 'coins',
    sellPriceCoins: 45,
    dailyStock: 5,
    kind: 'equipment',
    equipmentTemplateId: 'wpn_iron_blade',
  },
  {
    id: 'mkt_wpn_dusk_longsword',
    name: 'Espada Longa do Crepúsculo',
    category: 'weapons',
    subLabel: 'Espada',
    rarity: 'incomum',
    description: 'Forjada com ferro negro temperado em cinzas vulcânicas.',
    effectSummary: '+11% Dano · +5% Vel. Ataque',
    price: 290,
    currency: 'coins',
    sellPriceCoins: 85,
    dailyStock: 4,
    kind: 'equipment',
    equipmentTemplateId: 'wpn_dusk_longsword',
  },
  {
    id: 'mkt_wpn_nightfang_daggers',
    name: 'Adagas Gêmeas do Véu',
    category: 'weapons',
    subLabel: 'Adagas',
    rarity: 'incomum',
    description: 'Par de adagas ágeis para golpes rápidos e fatais.',
    effectSummary: '+9% Dano · +13% Vel. Ataque · +5% Crítico',
    price: 340,
    currency: 'coins',
    sellPriceCoins: 95,
    dailyStock: 4,
    kind: 'equipment',
    equipmentTemplateId: 'wpn_nightfang_daggers',
  },
  {
    id: 'mkt_wpn_mist_bow',
    name: 'Arco Élfico das Névoas',
    category: 'weapons',
    subLabel: 'Arco',
    rarity: 'raro',
    description: 'Arco longo entalhado em madeira ancestral com corda de prata.',
    effectSummary: '+15% Dano · +11% Vel. Ataque · +5% Crítico',
    price: 540,
    currency: 'coins',
    sellPriceCoins: 150,
    dailyStock: 3,
    kind: 'equipment',
    equipmentTemplateId: 'wpn_mist_bow',
  },
  {
    id: 'mkt_wpn_executioner_greatsword',
    name: 'Montante do Carrasco Abissal',
    category: 'weapons',
    subLabel: 'Duas Mãos',
    rarity: 'raro',
    description: 'Espada colossal de duas mãos que esmaga inimigos blindados.',
    effectSummary: '+20% Dano · +8% Vida Máxima',
    price: 620,
    currency: 'coins',
    sellPriceCoins: 165,
    dailyStock: 3,
    kind: 'equipment',
    equipmentTemplateId: 'wpn_executioner_greatsword',
  },
  {
    id: 'mkt_wpn_astral_staff',
    name: 'Cajado Arcano de Morvan',
    category: 'weapons',
    subLabel: 'Cajado Mágico',
    rarity: 'epico',
    description: 'Cajado coroado por safira violeta que potencializa feitiços.',
    effectSummary: '+24% Dano · +9% Crítico · +4% Movimento',
    price: 1180,
    currency: 'coins',
    sellPriceCoins: 310,
    dailyStock: 2,
    kind: 'equipment',
    equipmentTemplateId: 'wpn_astral_staff',
  },
  {
    id: 'mkt_wpn_drakor_wrath',
    name: 'Ira de Drakor',
    category: 'weapons',
    subLabel: 'Espada Lendária',
    rarity: 'lendario',
    description: 'Espada lendária imbuída nas chamas do Dragão das Trevas.',
    effectSummary: '+32% Dano · +12% Vel. Ataque · +10% Crítico',
    price: 95,
    currency: 'crystals',
    sellPriceCoins: 560,
    dailyStock: 1,
    kind: 'equipment',
    equipmentTemplateId: 'wpn_drakor_wrath',
  },

  // ==================== 2. ARMADURAS ====================
  {
    id: 'mkt_arm_sentinel_helm',
    name: 'Capacete do Sentinela Sombrio',
    category: 'armor',
    subLabel: 'Capacete',
    rarity: 'incomum',
    description: 'Elmo de aço sombrio reforçado contra emboscadas.',
    effectSummary: '+14% Vida · +5% Armadura',
    price: 270,
    currency: 'coins',
    sellPriceCoins: 80,
    dailyStock: 4,
    kind: 'equipment',
    equipmentTemplateId: 'arm_sentinel_helm',
  },
  {
    id: 'mkt_arm_ironclad_greaves',
    name: 'Calças de Malha de Ferro',
    category: 'armor',
    subLabel: 'Calças',
    rarity: 'incomum',
    description: 'Proteção articulada para marchas longas pelas masmorras.',
    effectSummary: '+12% Vida · +5% Movimento · +4% Armadura',
    price: 280,
    currency: 'coins',
    sellPriceCoins: 82,
    dailyStock: 4,
    kind: 'equipment',
    equipmentTemplateId: 'arm_ironclad_greaves',
  },
  {
    id: 'mkt_arm_obsidian_plate',
    name: 'Couraça de Obsidiana',
    category: 'armor',
    subLabel: 'Peitoral',
    rarity: 'raro',
    description: 'Peitoral negro forjado com fragmentos vulcânicos de alta densidade.',
    effectSummary: '+18% Vida · +6% Armadura',
    price: 520,
    currency: 'coins',
    sellPriceCoins: 145,
    dailyStock: 3,
    kind: 'equipment',
    equipmentTemplateId: 'arm_obsidian_plate',
  },
  {
    id: 'mkt_arm_windwalker_boots',
    name: 'Botas do Passo Espectral',
    category: 'armor',
    subLabel: 'Botas',
    rarity: 'raro',
    description: 'Permitem esquivas rápidas diante dos golpes de chefes lendários.',
    effectSummary: '+14% Movimento · +10% Vida · +5% Vel. Ataque',
    price: 560,
    currency: 'coins',
    sellPriceCoins: 155,
    dailyStock: 3,
    kind: 'equipment',
    equipmentTemplateId: 'arm_windwalker_boots',
  },
  {
    id: 'mkt_arm_bloodforge_gloves',
    name: 'Luvas da Forja Carmesim',
    category: 'armor',
    subLabel: 'Luvas',
    rarity: 'epico',
    description: 'Manoplas gravadas com selos de combate que amplificam golpes.',
    effectSummary: '+14% Dano · +12% Vel. Ataque · +6% Armadura',
    price: 1120,
    currency: 'coins',
    sellPriceCoins: 290,
    dailyStock: 2,
    kind: 'equipment',
    equipmentTemplateId: 'arm_bloodforge_gloves',
  },
  {
    id: 'mkt_arm_bulwark_shield',
    name: 'Escudo Baluarte de Darkoria',
    category: 'armor',
    subLabel: 'Escudo',
    rarity: 'epico',
    description: 'Escudo de torre encantado que absorve impactos brutais.',
    effectSummary: '+28% Vida · +14% Armadura',
    price: 1240,
    currency: 'coins',
    sellPriceCoins: 320,
    dailyStock: 2,
    kind: 'equipment',
    equipmentTemplateId: 'arm_bulwark_shield',
  },
  {
    id: 'mkt_arm_eldoria_aegis',
    name: 'Armadura Real de Eldoria',
    category: 'armor',
    subLabel: 'Peitoral Lendário',
    rarity: 'lendario',
    description: 'Armadura dourada dos antigos protetores da cidadela.',
    effectSummary: '+36% Vida · +12% Armadura',
    price: 90,
    currency: 'crystals',
    sellPriceCoins: 540,
    dailyStock: 1,
    kind: 'equipment',
    equipmentTemplateId: 'arm_eldoria_aegis',
  },
  {
    id: 'mkt_hlm_iron_vigil_helm',
    name: 'Elmo da Vigília de Ferro',
    category: 'armor',
    subLabel: 'Elmo / Capacete',
    rarity: 'comum',
    description: 'Capacete de aço temperado para proteger contra ataques críticos.',
    effectSummary: '+8% Vida · +4% Armadura',
    price: 150,
    currency: 'coins',
    sellPriceCoins: 45,
    dailyStock: 5,
    kind: 'equipment',
    equipmentTemplateId: 'hlm_iron_vigil_helm',
  },
  {
    id: 'mkt_hlm_obsidian_crown',
    name: 'Elmo Rúnico de Obsidiana',
    category: 'armor',
    subLabel: 'Elmo / Capacete',
    rarity: 'raro',
    description: 'Placas gravadas com sigilos protetores contra magia sombria e fogo.',
    effectSummary: '+14% Vida · +8% Armadura · +5% Poder Elemental',
    price: 510,
    currency: 'coins',
    sellPriceCoins: 140,
    dailyStock: 3,
    kind: 'equipment',
    equipmentTemplateId: 'hlm_obsidian_crown',
  },
  {
    id: 'mkt_bts_scout_striders',
    name: 'Botas do Batedor Veloz',
    category: 'armor',
    subLabel: 'Botas / Esquiva',
    rarity: 'comum',
    description: 'Couro leve costurado para deslocamento ágil entre hordas.',
    effectSummary: '+8% Movimento · -6% CD Esquiva',
    price: 145,
    currency: 'coins',
    sellPriceCoins: 45,
    dailyStock: 5,
    kind: 'equipment',
    equipmentTemplateId: 'bts_scout_striders',
  },
  {
    id: 'mkt_bts_gale_greaves',
    name: 'Grevas da Ventania Arcana',
    category: 'armor',
    subLabel: 'Botas / Grevas',
    rarity: 'raro',
    description: 'Impulsiona cada esquiva e acelera a cadência de ataques.',
    effectSummary: '+13% Movimento · +8% Vel. Ataque · -12% CD Esquiva',
    price: 540,
    currency: 'coins',
    sellPriceCoins: 145,
    dailyStock: 3,
    kind: 'equipment',
    equipmentTemplateId: 'bts_gale_greaves',
  },
  {
    id: 'mkt_aml_ember_pendant',
    name: 'Pingente de Brasa Antiga',
    category: 'armor',
    subLabel: 'Amuleto / Colar',
    rarity: 'comum',
    description: 'Talismã aquecido por cinzas que acelera a recuperação e o poder elemental.',
    effectSummary: '+8% Poder Elemental · +1.2/s Regen. Vida',
    price: 165,
    currency: 'coins',
    sellPriceCoins: 50,
    dailyStock: 5,
    kind: 'equipment',
    equipmentTemplateId: 'aml_ember_pendant',
  },
  {
    id: 'mkt_aml_frostheart_necklace',
    name: 'Colar Coração Glacial',
    category: 'armor',
    subLabel: 'Amuleto / Colar',
    rarity: 'raro',
    description: 'Cristal congelado que reduz a recarga de habilidades e amplia dano elemental.',
    effectSummary: '+14% Poder Elemental · -8% Recarga · +2.0/s Regen. Vida',
    price: 590,
    currency: 'coins',
    sellPriceCoins: 155,
    dailyStock: 3,
    kind: 'equipment',
    equipmentTemplateId: 'aml_frostheart_necklace',
  },
  {
    id: 'mkt_aml_chronos_medallion',
    name: 'Medalhão do Fluxo Arcano',
    category: 'armor',
    subLabel: 'Amuleto Épico',
    rarity: 'epico',
    description: 'Acelera intensamente a recarga de skills e regenera ferimentos continuamente.',
    effectSummary: '+20% Poder Elemental · -13% Recarga · +3.2/s Regen · +8% Dano',
    price: 1280,
    currency: 'coins',
    sellPriceCoins: 310,
    dailyStock: 2,
    kind: 'equipment',
    equipmentTemplateId: 'aml_chronos_medallion',
  },

  // ==================== 3. POÇÕES ====================
  {
    id: 'pot_health',
    name: 'Poção de Vida',
    category: 'potions',
    subLabel: 'Restauração',
    rarity: 'comum',
    description: 'Frasco alquímico que reforça a vitalidade máxima inicial do caçador.',
    effectSummary: '+15% Vida Máxima na próxima batalha',
    price: 65,
    currency: 'coins',
    sellPriceCoins: 22,
    dailyStock: 20,
    kind: 'potion',
    potionBuff: 'heal',
  },
  {
    id: 'pot_mana',
    name: 'Poção de Mana Arcana',
    category: 'potions',
    subLabel: 'Energia',
    rarity: 'comum',
    description: 'Condensa éter puro para reduzir o tempo de recarga das habilidades.',
    effectSummary: '-15% Recarga das Habilidades na próxima batalha',
    price: 75,
    currency: 'coins',
    sellPriceCoins: 26,
    dailyStock: 20,
    kind: 'potion',
    potionBuff: 'mana',
  },
  {
    id: 'pot_strength',
    name: 'Poção de Força Titânica',
    category: 'potions',
    subLabel: 'Ataque',
    rarity: 'incomum',
    description: 'Destilado de sangue de orc e cinzas rubras que eleva o poder ofensivo acumulável.',
    effectSummary: '+12% Dano por carga na próxima batalha (máx. 5)',
    price: 110,
    currency: 'coins',
    sellPriceCoins: 38,
    dailyStock: 12,
    kind: 'potion',
    potionBuff: 'strength',
  },
  {
    id: 'pot_speed',
    name: 'Poção de Velocidade',
    category: 'potions',
    subLabel: 'Agilidade',
    rarity: 'incomum',
    description: 'Elixir leve que acelera ataques e movimento em áreas perigosas.',
    effectSummary: '+10% Vel. Ataque e Movimento na próxima batalha',
    price: 105,
    currency: 'coins',
    sellPriceCoins: 35,
    dailyStock: 12,
    kind: 'potion',
    potionBuff: 'speed',
  },
  {
    id: 'pot_resistance',
    name: 'Poção de Resistência',
    category: 'potions',
    subLabel: 'Defesa',
    rarity: 'raro',
    description: 'Endurece a pele como pedra vulcânica e amplia vida e defesa contra chefes.',
    effectSummary: '+15% Vida e Defesa na próxima batalha',
    price: 145,
    currency: 'coins',
    sellPriceCoins: 50,
    dailyStock: 10,
    kind: 'potion',
    potionBuff: 'resistance',
  },
  {
    id: 'pot_rare_crimson_elixir',
    name: 'Elixir Carmesim Raro',
    category: 'potions',
    subLabel: 'Poção Rara',
    rarity: 'epico',
    description: 'Fórmula secreta dos alquimistas de Eldoria. Amplia força e resistência.',
    effectSummary: '+12% Dano/carga e +15% Vida/Defesa na próxima batalha',
    price: 260,
    currency: 'coins',
    sellPriceCoins: 90,
    dailyStock: 5,
    kind: 'potion',
    potionBuff: 'strength',
  },
  {
    id: 'pot_legendary_phoenix',
    name: 'Néctar Lendário da Fênix',
    category: 'potions',
    subLabel: 'Poção Lendária',
    rarity: 'lendario',
    description: 'Lágrima solar destilada. Ativa todos os 4 bônus alquímicos simultaneamente.',
    effectSummary: 'Força + Velocidade + Resistência + Mana por 2 partidas',
    price: 22,
    currency: 'crystals',
    sellPriceCoins: 240,
    dailyStock: 3,
    kind: 'potion',
    potionBuff: 'strength',
  },

  // ==================== 4. MATERIAIS ====================
  {
    id: 'mat_dark_ore',
    name: 'Minério de Ferro Negro',
    category: 'materials',
    subLabel: 'Minério',
    rarity: 'comum',
    description: 'Extraído das cavernas abissais. Base essencial da forja do Ferreiro Torin.',
    effectSummary: 'Usado para fabricar armas e combinar em Ligas Rúnicas',
    price: 55,
    currency: 'coins',
    sellPriceCoins: 20,
    dailyStock: 25,
    kind: 'material',
  },
  {
    id: 'mat_monster_leather',
    name: 'Couro de Monstro Abissal',
    category: 'materials',
    subLabel: 'Couro de Monstro',
    rarity: 'comum',
    description: 'Pele resistente obtida de bestas e lobos sombrios.',
    effectSummary: 'Usado para fabricar armaduras, botas e luvas',
    price: 60,
    currency: 'coins',
    sellPriceCoins: 22,
    dailyStock: 25,
    kind: 'material',
  },
  {
    id: 'mat_magic_crystal',
    name: 'Cristal Mágico Bruto',
    category: 'materials',
    subLabel: 'Cristal Mágico',
    rarity: 'incomum',
    description: 'Gema vibrando com mana pura utilizada em cajados e encantamentos.',
    effectSummary: 'Usado em receitas raras, épicas e encantamentos',
    price: 130,
    currency: 'coins',
    sellPriceCoins: 48,
    dailyStock: 15,
    kind: 'material',
  },
  {
    id: 'mat_elemental_essence_pack',
    name: 'Frasco de Essência Elemental',
    category: 'materials',
    subLabel: 'Essência Elemental',
    rarity: 'raro',
    description: 'Adiciona +25 Essências Elementais diretamente ao seu estoque global.',
    effectSummary: '+25 Essências Elementais imediatas',
    price: 185,
    currency: 'coins',
    sellPriceCoins: 65,
    dailyStock: 10,
    kind: 'material',
    essenceGrant: 25,
  },
  {
    id: 'mat_ancestral_fragment_pack',
    name: 'Fragmento Ancestral Purificado',
    category: 'materials',
    subLabel: 'Fragmento Ancestral',
    rarity: 'epico',
    description: 'Adiciona +3 Fragmentos Ancestrais para armas lendárias e dragões.',
    effectSummary: '+3 Fragmentos Ancestrais imediatos',
    price: 360,
    currency: 'coins',
    sellPriceCoins: 120,
    dailyStock: 6,
    kind: 'material',
    fragmentGrant: 3,
  },
  {
    id: 'mat_boss_core',
    name: 'Núcleo de Chefe Sombrio',
    category: 'materials',
    subLabel: 'Material de Chefe',
    rarity: 'lendario',
    description: 'Coração cristalizado de grandes chefes. Exigido em forjas lendárias e míticas.',
    effectSummary: 'Material raro de fabricação de armas Míticas e Ancestrais',
    price: 35,
    currency: 'crystals',
    sellPriceCoins: 260,
    dailyStock: 3,
    kind: 'material',
  },
  {
    id: 'mat_arcane_herb',
    name: 'Erva Arcana',
    category: 'materials',
    subLabel: 'Coleta · Erva',
    rarity: 'incomum',
    description: 'Planta bioluminescente colhida na Floresta Amaldiçoada e no Pântano de Noxar.',
    effectSummary: 'Material de coleta usado na oficina de Torin e alquimia',
    price: 75,
    currency: 'coins',
    sellPriceCoins: 28,
    dailyStock: 20,
    kind: 'material',
  },
  {
    id: 'mat_ancient_scale',
    name: 'Escama Antiga',
    category: 'materials',
    subLabel: 'Coleta · Escama',
    rarity: 'raro',
    description: 'Escama dracônica fossilizada encontrada nas Ruínas Antigas e no Santuário de Aetherion.',
    effectSummary: 'Material nobre para forjar o Peitoral de Escamas Ancestrais',
    price: 150,
    currency: 'coins',
    sellPriceCoins: 55,
    dailyStock: 10,
    kind: 'material',
  },

  // ==================== 5. DRAGÕES ====================
  {
    id: 'drg_roast_meat',
    name: 'Banquete Braseado de Dragão',
    category: 'dragons',
    subLabel: 'Alimento Dracônico',
    rarity: 'incomum',
    description: 'Alimento energético que fortalece seu dragão companheiro ativo.',
    effectSummary: '+220 XP para o dragão ativo (usar no Inventário)',
    price: 140,
    currency: 'coins',
    sellPriceCoins: 45,
    dailyStock: 10,
    kind: 'dragon_item',
    dragonXpGain: 220,
  },
  {
    id: 'drg_essence_fire',
    name: 'Essência de Fogo (Ignar)',
    category: 'dragons',
    subLabel: 'Essência de Fogo',
    rarity: 'raro',
    description: 'Chama concentrada do Vulcão Perdido para incubação e forja ígnea.',
    effectSummary: 'Recurso elemental para Ignar e encantamentos de Fogo',
    price: 175,
    currency: 'coins',
    sellPriceCoins: 60,
    dailyStock: 8,
    kind: 'dragon_item',
    essenceGrant: 15,
  },
  {
    id: 'drg_essence_ice',
    name: 'Essência de Gelo (Glacius)',
    category: 'dragons',
    subLabel: 'Essência de Gelo',
    rarity: 'raro',
    description: 'Geada cristalina do Vale Congelado para incubação e forja glacial.',
    effectSummary: 'Recurso elemental para Glacius e encantamentos de Gelo',
    price: 175,
    currency: 'coins',
    sellPriceCoins: 60,
    dailyStock: 8,
    kind: 'dragon_item',
    essenceGrant: 15,
  },
  {
    id: 'drg_essence_shadow',
    name: 'Essência das Sombras (Noxar)',
    category: 'dragons',
    subLabel: 'Essência das Sombras',
    rarity: 'raro',
    description: 'Névoa pura da Floresta Sombria para despertar o poder oculto de Noxar.',
    effectSummary: 'Recurso elemental para Noxar e encantamentos das Sombras',
    price: 175,
    currency: 'coins',
    sellPriceCoins: 60,
    dailyStock: 8,
    kind: 'dragon_item',
    essenceGrant: 15,
  },
  {
    id: 'drg_essence_nature',
    name: 'Essência da Natureza (Sylvara)',
    category: 'dragons',
    subLabel: 'Essência da Natureza',
    rarity: 'raro',
    description: 'Seiva luminosa da Floresta Ancestral carregada de energia vital.',
    effectSummary: 'Recurso elemental para Sylvara e encantamentos da Natureza',
    price: 175,
    currency: 'coins',
    sellPriceCoins: 60,
    dailyStock: 8,
    kind: 'dragon_item',
    essenceGrant: 15,
  },
  {
    id: 'drg_essence_light',
    name: 'Essência da Luz (Aetherion)',
    category: 'dragons',
    subLabel: 'Essência da Luz',
    rarity: 'epico',
    description: 'Centelha dourada do Templo Celestial para rituais de Aetherion.',
    effectSummary: 'Recurso elemental para Aetherion e encantamentos Celestiais',
    price: 210,
    currency: 'coins',
    sellPriceCoins: 75,
    dailyStock: 8,
    kind: 'dragon_item',
    essenceGrant: 20,
  },
  {
    id: 'drg_incubation_catalyst',
    name: 'Catalisador de Incubação',
    category: 'dragons',
    subLabel: 'Incubação & Evolução',
    rarity: 'epico',
    description: 'Acelera o despertar do ovo em incubação e concede experiência dracônica.',
    effectSummary: '+20 Energia ao ovo em incubação ou +450 XP ao dragão ativo',
    price: 290,
    currency: 'coins',
    sellPriceCoins: 95,
    dailyStock: 5,
    kind: 'dragon_item',
    incubationEnergyGain: 20,
    dragonXpGain: 450,
  },

  // ==================== 6. ITENS ESPECIAIS ====================
  {
    id: 'spc_dungeon_key',
    name: 'Chave de Masmorra Sombria',
    category: 'special',
    subLabel: 'Chave de Masmorra',
    rarity: 'raro',
    description: 'Abre selos antigos na Mochila (Cofre Sombrio) ou potencializa baús e portais na partida.',
    effectSummary: 'Usar na Mochila (Cofre Sombrio) ou levar à batalha (+35% saque em baús)',
    price: 240,
    currency: 'coins',
    sellPriceCoins: 80,
    dailyStock: 6,
    kind: 'special',
  },
  {
    id: 'spc_enchant_stone',
    name: 'Pedra de Encantamento Rúnico',
    category: 'special',
    subLabel: 'Encantamento',
    rarity: 'epico',
    description: 'Imbui armas e armaduras com poder elemental permanente na Forja de Torin.',
    effectSummary: 'Catalisador obrigatório para encantar equipamentos',
    price: 220,
    currency: 'coins',
    sellPriceCoins: 75,
    dailyStock: 10,
    kind: 'special',
  },
  {
    id: 'spc_runic_alloy',
    name: 'Liga de Forja Rúnica',
    category: 'special',
    subLabel: 'Fabricação',
    rarity: 'epico',
    description: 'Metal refinado para forjar equipamentos Épicos, Lendários e Míticos.',
    effectSummary: 'Material avançado de fabricação no Ferreiro',
    price: 280,
    currency: 'coins',
    sellPriceCoins: 95,
    dailyStock: 8,
    kind: 'special',
  },
  {
    id: 'spc_recipe_scroll_mythic',
    name: 'Pergaminho: Forja da Alvorada Mítica',
    category: 'special',
    subLabel: 'Pergaminho de Receita',
    rarity: 'lendario',
    description: 'Desbloqueia permanentemente a receita da espada mítica Alvorada de Solaris no Ferreiro.',
    effectSummary: 'Desbloqueia receita secreta ao adquirir ou usar',
    price: 42,
    currency: 'crystals',
    sellPriceCoins: 180,
    dailyStock: 1,
    kind: 'recipe',
    unlocksRecipeId: 'craft_solaris_dawnblade',
  },
  {
    id: 'spc_recipe_scroll_ancestral',
    name: 'Pergaminho: Relíquia Ruína de Azrak',
    category: 'special',
    subLabel: 'Pergaminho Ancestral',
    rarity: 'ancestral',
    description: 'Segredo proibido dos antigos ferreiros. Libera a forja da arma Ancestral Ruína de Azrak.',
    effectSummary: 'Desbloqueia receita Ancestral no Ferreiro',
    price: 75,
    currency: 'crystals',
    sellPriceCoins: 300,
    dailyStock: 1,
    kind: 'recipe',
    unlocksRecipeId: 'craft_azrak_bane',
  },
  {
    id: 'spc_eclipse_emblem',
    name: 'Selo Raro do Eclipse Carmesim',
    category: 'special',
    subLabel: 'Item Raro de Evento',
    rarity: 'mitico',
    description: 'Relíquia sazonal de evento sombrio que amplifica recompensas e serve em forjas supremas.',
    effectSummary: 'Item raro de evento · Troca especial na Forja Ancestral',
    price: 55,
    currency: 'crystals',
    sellPriceCoins: 280,
    dailyStock: 2,
    kind: 'special',
  },
];

export const MARKET_CATALOG_MAP: Record<string, MarketItemDefinition> = MARKET_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, MarketItemDefinition>
);

// ==================== BLACKSMITH RECIPES, COMBINATIONS & ENCHANTS ====================

export interface BlacksmithCraftRecipe {
  id: string;
  name: string;
  outputTemplateId: string;
  rarity: ItemRarity;
  category: 'weapon' | 'armor';
  goldCost: number;
  essenceCost: number;
  fragmentCost: number;
  materials: Array<{ itemId: string; qty: number }>;
  requiresUnlock?: boolean;
  description: string;
}

export const BLACKSMITH_RECIPES: BlacksmithCraftRecipe[] = [
  {
    id: 'craft_dusk_longsword',
    name: 'Forjar Espada Longa do Crepúsculo',
    outputTemplateId: 'wpn_dusk_longsword',
    rarity: 'incomum',
    category: 'weapon',
    goldCost: 160,
    essenceCost: 0,
    fragmentCost: 0,
    materials: [{ itemId: 'mat_dark_ore', qty: 3 }],
    description: 'Lâmina ágil forjada com minério de ferro negro.',
  },
  {
    id: 'craft_sentinel_helm',
    name: 'Forjar Capacete do Sentinela',
    outputTemplateId: 'arm_sentinel_helm',
    rarity: 'incomum',
    category: 'armor',
    goldCost: 150,
    essenceCost: 0,
    fragmentCost: 0,
    materials: [
      { itemId: 'mat_dark_ore', qty: 2 },
      { itemId: 'mat_monster_leather', qty: 2 },
    ],
    description: 'Elmo resistente que protege o caçador contra críticos.',
  },
  {
    id: 'craft_mist_bow',
    name: 'Forjar Arco Élfico das Névoas',
    outputTemplateId: 'wpn_mist_bow',
    rarity: 'raro',
    category: 'weapon',
    goldCost: 340,
    essenceCost: 15,
    fragmentCost: 0,
    materials: [
      { itemId: 'mat_monster_leather', qty: 3 },
      { itemId: 'mat_magic_crystal', qty: 2 },
    ],
    description: 'Arco raro com alta cadência e precisão mortal.',
  },
  {
    id: 'craft_bulwark_shield',
    name: 'Forjar Escudo Baluarte de Darkoria',
    outputTemplateId: 'arm_bulwark_shield',
    rarity: 'epico',
    category: 'armor',
    goldCost: 680,
    essenceCost: 30,
    fragmentCost: 2,
    materials: [
      { itemId: 'mat_dark_ore', qty: 4 },
      { itemId: 'spc_runic_alloy', qty: 2 },
    ],
    description: 'Escudo épico de torre forjado com Liga Rúnica.',
  },
  {
    id: 'craft_drakor_wrath',
    name: 'Forjar Ira de Drakor',
    outputTemplateId: 'wpn_drakor_wrath',
    rarity: 'lendario',
    category: 'weapon',
    goldCost: 1150,
    essenceCost: 60,
    fragmentCost: 5,
    materials: [
      { itemId: 'spc_runic_alloy', qty: 3 },
      { itemId: 'mat_boss_core', qty: 1 },
    ],
    description: 'Espada Lendária forjada com Núcleo de Chefe e Fragmentos Ancestrais.',
  },
  {
    id: 'craft_dragonscale_cuirass',
    name: 'Forjar Peitoral de Escamas Ancestrais',
    outputTemplateId: 'arm_dragonscale_cuirass',
    rarity: 'mitico',
    category: 'armor',
    goldCost: 1850,
    essenceCost: 90,
    fragmentCost: 10,
    materials: [
      { itemId: 'spc_runic_alloy', qty: 4 },
      { itemId: 'mat_boss_core', qty: 2 },
      { itemId: 'mat_magic_crystal', qty: 3 },
    ],
    description: 'Armadura Mítica de proteção extrema contra chefes lendários.',
  },
  {
    id: 'craft_solaris_dawnblade',
    name: 'Forjar Alvorada de Solaris',
    outputTemplateId: 'wpn_solaris_dawnblade',
    rarity: 'mitico',
    category: 'weapon',
    goldCost: 2100,
    essenceCost: 110,
    fragmentCost: 12,
    materials: [
      { itemId: 'spc_runic_alloy', qty: 4 },
      { itemId: 'mat_boss_core', qty: 2 },
    ],
    requiresUnlock: true,
    description: 'Receita especial desbloqueada pelo Pergaminho da Alvorada Mítica.',
  },
  {
    id: 'craft_azrak_bane',
    name: 'Forjar Ruína de Azrak',
    outputTemplateId: 'wpn_azrak_bane',
    rarity: 'ancestral',
    category: 'weapon',
    goldCost: 3400,
    essenceCost: 180,
    fragmentCost: 22,
    materials: [
      { itemId: 'spc_runic_alloy', qty: 6 },
      { itemId: 'mat_boss_core', qty: 3 },
      { itemId: 'spc_eclipse_emblem', qty: 1 },
    ],
    requiresUnlock: true,
    description: 'Arma Ancestral suprema. Requer Pergaminho Ancestral e Selo do Eclipse.',
  },
  {
    id: 'craft_torin_scale_cuirass',
    name: 'Peitoral de Escamas Ancestrais (Coleta)',
    outputTemplateId: 'arm_dragonscale_cuirass',
    rarity: 'lendario',
    category: 'armor',
    goldCost: 650,
    essenceCost: 0,
    fragmentCost: 0,
    materials: [
      { itemId: 'mat_dark_ore', qty: 4 },
      { itemId: 'mat_ancient_scale', qty: 3 },
      { itemId: 'mat_arcane_herb', qty: 2 },
    ],
    description: 'Forjado pelo Ferreiro Torin com materiais coletados no mundo aberto.',
  },
];

export const BLACKSMITH_RECIPE_MAP: Record<string, BlacksmithCraftRecipe> =
  BLACKSMITH_RECIPES.reduce(
    (acc, r) => {
      acc[r.id] = r;
      return acc;
    },
    {} as Record<string, BlacksmithCraftRecipe>
  );

export interface MaterialCombinationRecipe {
  id: string;
  name: string;
  description: string;
  goldCost: number;
  inputs: Array<{ itemId: string; qty: number }>;
  outputBagItemId?: string;
  outputQty: number;
  outputFragmentGrant?: number;
  outputEssenceGrant?: number;
}

export const MATERIAL_COMBINATIONS: MaterialCombinationRecipe[] = [
  {
    id: 'comb_runic_alloy',
    name: 'Fundir Liga de Forja Rúnica',
    description: 'Combina 3 Minérios de Ferro Negro e 1 Cristal Mágico em 1 Liga Rúnica.',
    goldCost: 85,
    inputs: [
      { itemId: 'mat_dark_ore', qty: 3 },
      { itemId: 'mat_magic_crystal', qty: 1 },
    ],
    outputBagItemId: 'spc_runic_alloy',
    outputQty: 1,
  },
  {
    id: 'comb_enchant_stone',
    name: 'Sintetizar Pedra de Encantamento',
    description: 'Condensa 2 Cristais Mágicos Brutos em 1 Pedra de Encantamento Rúnico.',
    goldCost: 100,
    inputs: [{ itemId: 'mat_magic_crystal', qty: 2 }],
    outputBagItemId: 'spc_enchant_stone',
    outputQty: 1,
  },
  {
    id: 'comb_ancestral_fragment',
    name: 'Purificar Fragmento Ancestral',
    description: 'Funde 2 Ligas de Forja Rúnica e 2 Couros Abissais em +2 Fragmentos Ancestrais.',
    goldCost: 160,
    inputs: [
      { itemId: 'spc_runic_alloy', qty: 2 },
      { itemId: 'mat_monster_leather', qty: 2 },
    ],
    outputQty: 2,
    outputFragmentGrant: 2,
  },
];

export interface EnchantmentOption {
  element: EnchantmentElement;
  label: string;
  description: string;
  accentColor: string;
  baseGoldCost: number;
  stoneCost: number;
  essenceCost: number;
  bonusPerTierPct: number; // e.g., 0.04 = +4% per tier up to tier 5
}

export const ENCHANTMENT_OPTIONS: EnchantmentOption[] = [
  {
    element: 'fogo',
    label: 'Chamas de Ignar',
    description: 'Imbui o equipamento com fogo primordial (+Dano).',
    accentColor: '#FB923C',
    baseGoldCost: 180,
    stoneCost: 1,
    essenceCost: 15,
    bonusPerTierPct: 0.04,
  },
  {
    element: 'gelo',
    label: 'Geada de Glacius',
    description: 'Blindagem glacial (+Armadura e +Vida Máxima).',
    accentColor: '#38BDF8',
    baseGoldCost: 180,
    stoneCost: 1,
    essenceCost: 15,
    bonusPerTierPct: 0.04,
  },
  {
    element: 'sombras',
    label: 'Véu de Noxar',
    description: 'Letalidade sombria (+Crítico e +Movimento).',
    accentColor: '#C084FC',
    baseGoldCost: 200,
    stoneCost: 1,
    essenceCost: 18,
    bonusPerTierPct: 0.04,
  },
  {
    element: 'natureza',
    label: 'Vigor de Sylvara',
    description: 'Bênção ancestral da floresta (++Vida Máxima).',
    accentColor: '#34D399',
    baseGoldCost: 180,
    stoneCost: 1,
    essenceCost: 15,
    bonusPerTierPct: 0.045,
  },
  {
    element: 'luz',
    label: 'Luz de Aetherion',
    description: 'Equilíbrio celestial (+Dano e +Armadura).',
    accentColor: '#FDE047',
    baseGoldCost: 220,
    stoneCost: 1,
    essenceCost: 20,
    bonusPerTierPct: 0.045,
  },
  {
    element: 'arcano',
    label: 'Foco Arcano',
    description: 'Acelera golpes e conjurações (+Vel. Ataque).',
    accentColor: '#818CF8',
    baseGoldCost: 190,
    stoneCost: 1,
    essenceCost: 16,
    bonusPerTierPct: 0.045,
  },
  {
    element: 'vampirico',
    label: 'Selo Vampírico',
    description: 'Drena vigor dos inimigos (+Dano e +Vida).',
    accentColor: '#FB7185',
    baseGoldCost: 230,
    stoneCost: 1,
    essenceCost: 22,
    bonusPerTierPct: 0.045,
  },
];

export const ENCHANTMENT_MAP: Record<EnchantmentElement, EnchantmentOption> =
  ENCHANTMENT_OPTIONS.reduce(
    (acc, opt) => {
      acc[opt.element] = opt;
      return acc;
    },
    {} as Record<EnchantmentElement, EnchantmentOption>
  );

export interface DailyRewardTier {
  day: number;
  label: string;
  coins: number;
  crystals: number;
  essences: number;
  fragments: number;
  bonusBagItemId?: string;
  bonusBagQty?: number;
}

export const DAILY_REWARD_SCHEDULE: DailyRewardTier[] = [
  { day: 1, label: 'Dia 1 · Bolsa do Viajante', coins: 220, crystals: 8, essences: 15, fragments: 0, bonusBagItemId: 'pot_health', bonusBagQty: 2 },
  { day: 2, label: 'Dia 2 · Suprimento da Forja', coins: 280, crystals: 10, essences: 20, fragments: 1, bonusBagItemId: 'mat_dark_ore', bonusBagQty: 4 },
  { day: 3, label: 'Dia 3 · Elixir de Combate', coins: 350, crystals: 12, essences: 25, fragments: 1, bonusBagItemId: 'pot_strength', bonusBagQty: 2 },
  { day: 4, label: 'Dia 4 · Cristais de Eldoria', coins: 420, crystals: 18, essences: 30, fragments: 2, bonusBagItemId: 'mat_magic_crystal', bonusBagQty: 2 },
  { day: 5, label: 'Dia 5 · Pedra Rúnica', coins: 500, crystals: 22, essences: 35, fragments: 2, bonusBagItemId: 'spc_enchant_stone', bonusBagQty: 1 },
  { day: 6, label: 'Dia 6 · Alimento dos Dragões', coins: 620, crystals: 28, essences: 45, fragments: 3, bonusBagItemId: 'drg_roast_meat', bonusBagQty: 2 },
  { day: 7, label: 'Dia 7 · Tesouro Ancestral', coins: 900, crystals: 45, essences: 75, fragments: 5, bonusBagItemId: 'mat_boss_core', bonusBagQty: 1 },
];

export const QUEST_UNIQUE_BAG_ITEMS: ReadonlySet<string> = new Set([
  'quest_seal_azrak',
  'quest_dragon_codex',
]);
