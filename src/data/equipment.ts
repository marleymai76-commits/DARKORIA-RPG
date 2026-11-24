import {
  DailyMission,
  EnchantmentElement,
  EquipmentItem,
  EquipmentSlot,
  EquipmentStatsBonus,
  EquipmentSubType,
  HeroId,
  ItemRarity,
} from '../types/game';

export const ENCHANTMENT_COLORS: Record<EnchantmentElement, string> = {
  fogo: '#FB923C',
  gelo: '#38BDF8',
  sombras: '#C084FC',
  natureza: '#34D399',
  luz: '#FDE047',
  arcano: '#22D3EE',
  vampirico: '#FB7185',
};

export interface EquipmentTemplate {
  templateId: string;
  name: string;
  slot: EquipmentSlot;
  subType: EquipmentSubType;
  rarity: ItemRarity;
  description: string;
  bonuses: EquipmentStatsBonus;
  isQuestUnique?: boolean;
}

export interface RarityMetadata {
  id: ItemRarity;
  label: string;
  order: number;
  color: string;
  textClass: string;
  borderClass: string;
  frameClass: string;
  glowClass: string;
  upgradeMult: number;
  baseSellValue: number;
}

export const RARITY_META: Record<ItemRarity, RarityMetadata> = {
  comum: {
    id: 'comum',
    label: 'Comum',
    order: 1,
    color: '#94A3B8',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-500/35',
    frameClass: 'darkoria-rarity-comum',
    glowClass: 'hover:shadow-[0_0_16px_rgba(148,163,184,0.16)]',
    upgradeMult: 1.0,
    baseSellValue: 45,
  },
  incomum: {
    id: 'incomum',
    label: 'Incomum',
    order: 2,
    color: '#34D399',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/45',
    frameClass: 'darkoria-rarity-incomum',
    glowClass: 'shadow-[0_0_12px_rgba(52,211,153,0.14)] hover:shadow-[0_0_20px_rgba(52,211,153,0.28)]',
    upgradeMult: 1.25,
    baseSellValue: 80,
  },
  raro: {
    id: 'raro',
    label: 'Raro',
    order: 3,
    color: '#38BDF8',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-500/50',
    frameClass: 'darkoria-rarity-raro',
    glowClass: 'shadow-[0_0_14px_rgba(56,189,248,0.16)] hover:shadow-[0_0_22px_rgba(56,189,248,0.3)]',
    upgradeMult: 1.55,
    baseSellValue: 135,
  },
  epico: {
    id: 'epico',
    label: 'Épico',
    order: 4,
    color: '#C084FC',
    textClass: 'text-purple-300',
    borderClass: 'border-purple-500/55',
    frameClass: 'darkoria-rarity-epico',
    glowClass: 'shadow-[0_0_16px_rgba(168,85,247,0.2)] hover:shadow-[0_0_26px_rgba(192,132,252,0.36)]',
    upgradeMult: 2.2,
    baseSellValue: 260,
  },
  lendario: {
    id: 'lendario',
    label: 'Lendário',
    order: 5,
    color: '#FBBF24',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/70',
    frameClass: 'darkoria-rarity-lendario',
    glowClass: 'shadow-[0_0_20px_rgba(251,191,36,0.25)] hover:shadow-[0_0_30px_rgba(251,191,36,0.42)]',
    upgradeMult: 3.0,
    baseSellValue: 520,
  },
  mitico: {
    id: 'mitico',
    label: 'Mítico',
    order: 6,
    color: '#FB7185',
    textClass: 'text-rose-300',
    borderClass: 'border-rose-400/75',
    frameClass: 'darkoria-rarity-mitico',
    glowClass: 'shadow-[0_0_22px_rgba(244,63,94,0.28)] hover:shadow-[0_0_34px_rgba(251,113,133,0.48)]',
    upgradeMult: 4.1,
    baseSellValue: 960,
  },
  ancestral: {
    id: 'ancestral',
    label: 'Ancestral',
    order: 7,
    color: '#5EEAD4',
    textClass: 'text-teal-200',
    borderClass: 'border-teal-300/80',
    frameClass: 'darkoria-rarity-ancestral',
    glowClass: 'shadow-[0_0_26px_rgba(45,212,191,0.34)] hover:shadow-[0_0_38px_rgba(94,234,212,0.55)]',
    upgradeMult: 5.4,
    baseSellValue: 1650,
  },
};

export const SUBTYPE_LABELS: Record<EquipmentSubType, string> = {
  sword: 'Espada',
  legendary_sword: 'Espada Lendária',
  bow: 'Arco',
  staff: 'Cajado Mágico',
  dagger: 'Adagas',
  two_handed: 'Arma de Duas Mãos',
  helmet: 'Capacete',
  chestplate: 'Peitoral',
  greaves: 'Calças',
  boots: 'Botas',
  gloves: 'Luvas',
  shield: 'Escudo',
  relic: 'Relíquia',
};

export const EQUIPMENT_CATALOG: EquipmentTemplate[] = [
  // --- Original 12 templates preserved 100% for backwards compatibility ---
  {
    templateId: 'wpn_iron_blade',
    name: 'Lâmina de Ferro Sombrio',
    slot: 'weapon',
    subType: 'sword',
    rarity: 'comum',
    description: 'Forjada nas fronteiras de Darkoria. Garante poder de ataque constante.',
    bonuses: { damagePct: 0.08 },
  },
  {
    templateId: 'wpn_arcane_fang',
    name: 'Presa Arcana',
    slot: 'weapon',
    subType: 'dagger',
    rarity: 'raro',
    description: 'Imbuída em energia azul, acelera golpes e eleva o dano base.',
    bonuses: { damagePct: 0.14, attackSpeedPct: 0.08 },
  },
  {
    templateId: 'wpn_crimson_reaper',
    name: 'Ceifadora Carmesim',
    slot: 'weapon',
    subType: 'two_handed',
    rarity: 'epico',
    description: 'Arma maldita de duas mãos que amplia criticidade e força destrutiva.',
    bonuses: { damagePct: 0.22, critChancePct: 0.08 },
  },
  {
    templateId: 'wpn_drakor_wrath',
    name: 'Ira de Drakor',
    slot: 'weapon',
    subType: 'legendary_sword',
    rarity: 'lendario',
    description: 'Espada lendária forjada com escamas do Dragão das Trevas.',
    bonuses: { damagePct: 0.32, attackSpeedPct: 0.12, critChancePct: 0.1 },
  },

  {
    templateId: 'arm_hunter_vest',
    name: 'Gibão do Caçador',
    slot: 'armor',
    subType: 'chestplate',
    rarity: 'comum',
    description: 'Couro reforçado para sobreviver às primeiras caçadas.',
    bonuses: { maxHpPct: 0.1 },
  },
  {
    templateId: 'arm_obsidian_plate',
    name: 'Couraça de Obsidiana',
    slot: 'armor',
    subType: 'chestplate',
    rarity: 'raro',
    description: 'Placas negras que absorvem impactos pesados de monstros.',
    bonuses: { maxHpPct: 0.18, armorPct: 0.06 },
  },
  {
    templateId: 'arm_shadow_mantle',
    name: 'Manto do Crepúsculo',
    slot: 'armor',
    subType: 'chestplate',
    rarity: 'epico',
    description: 'Tecido encantado que combina resistência e agilidade.',
    bonuses: { maxHpPct: 0.24, moveSpeedPct: 0.09, armorPct: 0.08 },
  },
  {
    templateId: 'arm_eldoria_aegis',
    name: 'Armadura Real de Eldoria',
    slot: 'armor',
    subType: 'chestplate',
    rarity: 'lendario',
    description: 'Proteção dourada dos antigos guardiões da cidadela.',
    bonuses: { maxHpPct: 0.36, armorPct: 0.12 },
  },

  {
    templateId: 'rel_moon_ring',
    name: 'Anel da Lua Pálida',
    slot: 'relic',
    subType: 'relic',
    rarity: 'comum',
    description: 'Talismã simples que aumenta a velocidade de movimento.',
    bonuses: { moveSpeedPct: 0.06, critChancePct: 0.03 },
  },
  {
    templateId: 'rel_violet_sigil',
    name: 'Selo Violeta',
    slot: 'relic',
    subType: 'relic',
    rarity: 'raro',
    description: 'Cristal pulsante que eleva velocidade de ataque e precisão.',
    bonuses: { attackSpeedPct: 0.1, critChancePct: 0.06 },
  },
  {
    templateId: 'rel_malgrath_eye',
    name: 'Olho de Malgrath',
    slot: 'relic',
    subType: 'relic',
    rarity: 'epico',
    description: 'Amuleto arcano que amplifica dano e agilidade em combate.',
    bonuses: { damagePct: 0.15, moveSpeedPct: 0.08, critChancePct: 0.07 },
  },
  {
    templateId: 'rel_heart_darkoria',
    name: 'Coração de Darkoria',
    slot: 'relic',
    subType: 'relic',
    rarity: 'lendario',
    description: 'Artefato supremo que fortalece todos os atributos do caçador.',
    bonuses: { damagePct: 0.18, maxHpPct: 0.18, attackSpeedPct: 0.12, moveSpeedPct: 0.08 },
  },

  // --- Expanded Darkoria Market & Blacksmith Weapons ---
  {
    templateId: 'wpn_dusk_longsword',
    name: 'Espada Longa do Crepúsculo',
    slot: 'weapon',
    subType: 'sword',
    rarity: 'incomum',
    description: 'Aço temperado com cinzas vulcânicas. Equilíbrio perfeito entre corte e cadência.',
    bonuses: { damagePct: 0.11, attackSpeedPct: 0.05 },
  },
  {
    templateId: 'wpn_mist_bow',
    name: 'Arco Élfico das Névoas',
    slot: 'weapon',
    subType: 'bow',
    rarity: 'raro',
    description: 'Madeira ancestral tensionada com fios de prata para disparos velozes e precisos.',
    bonuses: { damagePct: 0.15, attackSpeedPct: 0.11, critChancePct: 0.05 },
  },
  {
    templateId: 'wpn_astral_staff',
    name: 'Cajado Arcano de Morvan',
    slot: 'weapon',
    subType: 'staff',
    rarity: 'epico',
    description: 'Canaliza energia violeta condensada, ampliando severamente o poder mágico.',
    bonuses: { damagePct: 0.24, critChancePct: 0.09, moveSpeedPct: 0.04 },
  },
  {
    templateId: 'wpn_nightfang_daggers',
    name: 'Adagas Gêmeas do Véu',
    slot: 'weapon',
    subType: 'dagger',
    rarity: 'incomum',
    description: 'Lâminas leves banhadas em veneno sombrio para ataques fulminantes.',
    bonuses: { damagePct: 0.09, attackSpeedPct: 0.13, critChancePct: 0.05 },
  },
  {
    templateId: 'wpn_executioner_greatsword',
    name: 'Montante do Carrasco Abissal',
    slot: 'weapon',
    subType: 'two_handed',
    rarity: 'raro',
    description: 'Lâmina pesada de duas mãos capaz de fender armaduras demoníacas.',
    bonuses: { damagePct: 0.2, maxHpPct: 0.08 },
  },
  {
    templateId: 'wpn_solaris_dawnblade',
    name: 'Alvorada de Solaris',
    slot: 'weapon',
    subType: 'legendary_sword',
    rarity: 'mitico',
    description: 'Espada mítica forjada com luz celestial pura e fragmentos dos cinco dragões.',
    bonuses: { damagePct: 0.42, attackSpeedPct: 0.15, critChancePct: 0.14 },
  },
  {
    templateId: 'wpn_azrak_bane',
    name: 'Ruína de Azrak (Ancestral)',
    slot: 'weapon',
    subType: 'legendary_sword',
    rarity: 'ancestral',
    description: 'Relíquia ancestral temida pelo próprio Devorador de Almas. Poder inigualável.',
    bonuses: { damagePct: 0.54, attackSpeedPct: 0.18, critChancePct: 0.18, maxHpPct: 0.12 },
  },

  // --- Expanded Darkoria Market & Blacksmith Armor (Helmets, Chest, Greaves, Boots, Gloves, Shields) ---
  {
    templateId: 'arm_sentinel_helm',
    name: 'Capacete do Sentinela Sombrio',
    slot: 'armor',
    subType: 'helmet',
    rarity: 'incomum',
    description: 'Elmo fechado com visor rúnico que protege contra golpes críticos de chefes.',
    bonuses: { maxHpPct: 0.14, armorPct: 0.05 },
  },
  {
    templateId: 'arm_ironclad_greaves',
    name: 'Calças de Malha de Ferro',
    slot: 'armor',
    subType: 'greaves',
    rarity: 'incomum',
    description: 'Grevas articuladas que fortalecem a postura sem sacrificar mobilidade.',
    bonuses: { maxHpPct: 0.12, moveSpeedPct: 0.05, armorPct: 0.04 },
  },
  {
    templateId: 'arm_windwalker_boots',
    name: 'Botas do Passo Espectral',
    slot: 'armor',
    subType: 'boots',
    rarity: 'raro',
    description: 'Couro abissal encantado que concede agilidade superior para esquivar chefes.',
    bonuses: { moveSpeedPct: 0.14, maxHpPct: 0.1, attackSpeedPct: 0.05 },
  },
  {
    templateId: 'arm_bloodforge_gloves',
    name: 'Luvas da Forja Carmesim',
    slot: 'armor',
    subType: 'gloves',
    rarity: 'epico',
    description: 'Manoplas gravadas com runas de impacto que elevam velocidade e força.',
    bonuses: { damagePct: 0.14, attackSpeedPct: 0.12, armorPct: 0.06 },
  },
  {
    templateId: 'arm_bulwark_shield',
    name: 'Escudo Baluarte de Darkoria',
    slot: 'armor',
    subType: 'shield',
    rarity: 'epico',
    description: 'Escudo maciço de aço rúnico abençoado para resistir às piores investidas.',
    bonuses: { maxHpPct: 0.28, armorPct: 0.14 },
  },
  {
    templateId: 'arm_dragonscale_cuirass',
    name: 'Peitoral de Escamas Ancestrais',
    slot: 'armor',
    subType: 'chestplate',
    rarity: 'mitico',
    description: 'Forjado pelo Ferreiro Torin usando escamas elementais e núcleos de chefes.',
    bonuses: { maxHpPct: 0.45, armorPct: 0.18, moveSpeedPct: 0.08 },
  },
  {
    templateId: 'arm_eternal_sovereign',
    name: 'Égide do Soberano Ancestral',
    slot: 'armor',
    subType: 'shield',
    rarity: 'ancestral',
    description: 'Armadura suprema da era dos Cinco Dragões. Concede resiliência quase divina.',
    bonuses: { maxHpPct: 0.56, armorPct: 0.22, damagePct: 0.14, moveSpeedPct: 0.08 },
  },
];

export const EQUIPMENT_TEMPLATE_MAP: Record<string, EquipmentTemplate> =
  EQUIPMENT_CATALOG.reduce(
    (acc, item) => {
      acc[item.templateId] = item;
      return acc;
    },
    {} as Record<string, EquipmentTemplate>
  );

export function instantiateEquipment(
  template: EquipmentTemplate,
  level = 1
): EquipmentItem {
  return {
    instanceId: `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    templateId: template.templateId,
    name: template.name,
    slot: template.slot,
    subType: template.subType,
    rarity: template.rarity,
    level,
    description: template.description,
    bonuses: { ...template.bonuses },
    isQuestUnique: template.isQuestUnique,
  };
}

export function getEquipmentEffectiveBonuses(item: EquipmentItem): EquipmentStatsBonus {
  const scale = 1 + (item.level - 1) * 0.18;
  const result: EquipmentStatsBonus = {};
  if (item.bonuses.damagePct) result.damagePct = +(item.bonuses.damagePct * scale).toFixed(3);
  if (item.bonuses.maxHpPct) result.maxHpPct = +(item.bonuses.maxHpPct * scale).toFixed(3);
  if (item.bonuses.moveSpeedPct)
    result.moveSpeedPct = +(item.bonuses.moveSpeedPct * scale).toFixed(3);
  if (item.bonuses.attackSpeedPct)
    result.attackSpeedPct = +(item.bonuses.attackSpeedPct * scale).toFixed(3);
  if (item.bonuses.critChancePct)
    result.critChancePct = +(item.bonuses.critChancePct * scale).toFixed(3);
  if (item.bonuses.armorPct) result.armorPct = +(item.bonuses.armorPct * scale).toFixed(3);

  // Apply blacksmith elemental enchantment bonuses directly to combat stats
  if (item.enchantment && item.enchantment.bonusPct > 0) {
    const ePct = item.enchantment.bonusPct;
    const el: EnchantmentElement = item.enchantment.element;
    if (el === 'fogo') {
      result.damagePct = +((result.damagePct ?? 0) + ePct).toFixed(3);
    } else if (el === 'gelo') {
      result.armorPct = +((result.armorPct ?? 0) + ePct * 0.65).toFixed(3);
      result.maxHpPct = +((result.maxHpPct ?? 0) + ePct * 0.6).toFixed(3);
    } else if (el === 'sombras') {
      result.critChancePct = +((result.critChancePct ?? 0) + ePct * 0.7).toFixed(3);
      result.moveSpeedPct = +((result.moveSpeedPct ?? 0) + ePct * 0.45).toFixed(3);
    } else if (el === 'natureza') {
      result.maxHpPct = +((result.maxHpPct ?? 0) + ePct * 1.15).toFixed(3);
    } else if (el === 'luz') {
      result.damagePct = +((result.damagePct ?? 0) + ePct * 0.65).toFixed(3);
      result.armorPct = +((result.armorPct ?? 0) + ePct * 0.5).toFixed(3);
    } else if (el === 'arcano') {
      result.attackSpeedPct = +((result.attackSpeedPct ?? 0) + ePct * 0.85).toFixed(3);
    } else if (el === 'vampirico') {
      result.damagePct = +((result.damagePct ?? 0) + ePct * 0.55).toFixed(3);
      result.maxHpPct = +((result.maxHpPct ?? 0) + ePct * 0.65).toFixed(3);
    }
  }

  return result;
}

export function getEquipmentUpgradeCost(item: EquipmentItem): number {
  const meta = RARITY_META[item.rarity] ?? RARITY_META.comum;
  return Math.round(90 * meta.upgradeMult * Math.pow(1.42, item.level - 1));
}

export function getEquipmentDismantleValue(item: EquipmentItem): number {
  const meta = RARITY_META[item.rarity] ?? RARITY_META.comum;
  const enchantBonus = item.enchantment ? item.enchantment.tier * 65 : 0;
  return Math.round(meta.baseSellValue * (1 + (item.level - 1) * 0.35) + enchantBonus);
}

export const getEquipmentSellValue = getEquipmentDismantleValue;

export const ASCENSION_REQUIRED_LEVEL = 3;

export const RARITY_ASCENSION_NEXT: Record<ItemRarity, ItemRarity | null> = {
  comum: 'incomum',
  incomum: 'raro',
  raro: 'epico',
  epico: 'lendario',
  lendario: 'mitico',
  mitico: 'ancestral',
  ancestral: null,
};

export interface EquipmentAscendCost {
  nextRarity: ItemRarity;
  coins: number;
  crystals: number;
  fragments: number;
  requiredLevel: number;
}

export function getEquipmentAscendCost(item: EquipmentItem): EquipmentAscendCost | null {
  const nextRarity = RARITY_ASCENSION_NEXT[item.rarity];
  if (!nextRarity) return null;

  const table: Record<Exclude<ItemRarity, 'ancestral'>, Omit<EquipmentAscendCost, 'nextRarity'>> = {
    comum: { coins: 180, crystals: 6, fragments: 0, requiredLevel: 2 },
    incomum: { coins: 300, crystals: 12, fragments: 1, requiredLevel: 3 },
    raro: { coins: 500, crystals: 24, fragments: 2, requiredLevel: 3 },
    epico: { coins: 850, crystals: 45, fragments: 4, requiredLevel: 4 },
    lendario: { coins: 1450, crystals: 80, fragments: 8, requiredLevel: 5 },
    mitico: { coins: 2400, crystals: 135, fragments: 15, requiredLevel: 6 },
  };
  const cfg = table[item.rarity as Exclude<ItemRarity, 'ancestral'>];
  return {
    nextRarity,
    ...cfg,
  };
}

export function ascendEquipmentRarity(item: EquipmentItem): EquipmentItem {
  const nextRarity = RARITY_ASCENSION_NEXT[item.rarity];
  if (!nextRarity) return item;

  const mult = 1.24;
  const nextBonuses: EquipmentStatsBonus = {};
  if (item.bonuses.damagePct)
    nextBonuses.damagePct = +(item.bonuses.damagePct * mult).toFixed(3);
  if (item.bonuses.maxHpPct)
    nextBonuses.maxHpPct = +(item.bonuses.maxHpPct * mult).toFixed(3);
  if (item.bonuses.moveSpeedPct)
    nextBonuses.moveSpeedPct = +(item.bonuses.moveSpeedPct * mult).toFixed(3);
  if (item.bonuses.attackSpeedPct)
    nextBonuses.attackSpeedPct = +(item.bonuses.attackSpeedPct * mult).toFixed(3);
  if (item.bonuses.critChancePct)
    nextBonuses.critChancePct = +(item.bonuses.critChancePct * mult).toFixed(3);
  if (item.bonuses.armorPct)
    nextBonuses.armorPct = +(item.bonuses.armorPct * mult).toFixed(3);

  if (nextRarity === 'epico' || nextRarity === 'lendario' || nextRarity === 'mitico') {
    if (item.slot === 'weapon' && !nextBonuses.critChancePct) {
      nextBonuses.critChancePct = 0.05;
    } else if (item.slot === 'armor' && !nextBonuses.armorPct) {
      nextBonuses.armorPct = 0.05;
    } else if (item.slot === 'relic' && !nextBonuses.damagePct) {
      nextBonuses.damagePct = 0.08;
    }
  }

  return {
    ...item,
    rarity: nextRarity,
    bonuses: nextBonuses,
  };
}

export function rollChestEquipment(tier: 'hunter' | 'arcane'): EquipmentItem {
  const roll = Math.random();
  let rarity: ItemRarity = 'comum';
  if (tier === 'hunter') {
    if (roll > 0.96) rarity = 'lendario';
    else if (roll > 0.84) rarity = 'epico';
    else if (roll > 0.58) rarity = 'raro';
    else if (roll > 0.28) rarity = 'incomum';
    else rarity = 'comum';
  } else {
    if (roll > 0.96) rarity = 'mitico';
    else if (roll > 0.78) rarity = 'lendario';
    else if (roll > 0.34) rarity = 'epico';
    else rarity = 'raro';
  }
  const pool = EQUIPMENT_CATALOG.filter((item) => item.rarity === rarity);
  const chosen = pool[Math.floor(Math.random() * pool.length)] ?? EQUIPMENT_CATALOG[0];
  return instantiateEquipment(chosen, 1);
}

export function createStarterInventory(): EquipmentItem[] {
  const starterWeapon = EQUIPMENT_CATALOG.find((e) => e.templateId === 'wpn_iron_blade')!;
  const starterArmor = EQUIPMENT_CATALOG.find((e) => e.templateId === 'arm_hunter_vest')!;
  return [instantiateEquipment(starterWeapon, 1), instantiateEquipment(starterArmor, 1)];
}

export function createDailyMissions(): DailyMission[] {
  return [
    {
      id: 'm_kills_30',
      title: 'Caçada Inicial',
      description: 'Derrote 30 monstros em partidas de Darkoria Hunt.',
      type: 'kills',
      target: 30,
      progress: 0,
      rewardCoins: 180,
      rewardCrystals: 8,
      rewardAccountXp: 120,
      claimed: false,
    },
    {
      id: 'm_level_4',
      title: 'Despertar do Poder',
      description: 'Alcance o nível 4 ou superior durante uma partida.',
      type: 'reach_level',
      target: 4,
      progress: 0,
      rewardCoins: 150,
      rewardCrystals: 10,
      rewardAccountXp: 110,
      claimed: false,
    },
    {
      id: 'm_special_5',
      title: 'Mestre das Habilidades',
      description: 'Use sua Habilidade Especial 5 vezes em combate.',
      type: 'special_casts',
      target: 5,
      progress: 0,
      rewardCoins: 160,
      rewardCrystals: 8,
      rewardAccountXp: 100,
      claimed: false,
    },
    {
      id: 'm_win_1',
      title: 'Sobrevivente de Darkoria',
      description: 'Vença 1 partida de Darkoria Hunt.',
      type: 'matches_won',
      target: 1,
      progress: 0,
      rewardCoins: 240,
      rewardCrystals: 15,
      rewardAccountXp: 180,
      claimed: false,
    },
    {
      id: 'm_boss_1',
      title: 'Matador de Chefes',
      description: 'Derrote Drakor, Malgrath ou Vorax em combate.',
      type: 'bosses',
      target: 1,
      progress: 0,
      rewardCoins: 350,
      rewardCrystals: 25,
      rewardAccountXp: 260,
      claimed: false,
    },
  ];
}

const HERO_DISPLAY_NAMES: Record<HeroId, string> = {
  kael: 'Kael',
  lunara: 'Lunara',
  morvan: 'Morvan',
  ryker: 'Ryker',
  theron: 'Theron',
};

export function getRecommendedHeroesForEquipment(item: {
  slot: EquipmentSlot;
  subType?: EquipmentSubType;
  templateId?: string;
}): HeroId[] {
  if (item.slot === 'relic') {
    return ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
  }
  switch (item.subType) {
    case 'sword':
    case 'legendary_sword':
      return ['kael', 'morvan'];
    case 'two_handed':
    case 'shield':
    case 'helmet':
    case 'chestplate':
      return ['kael', 'theron'];
    case 'bow':
      return ['lunara'];
    case 'staff':
      return ['morvan'];
    case 'dagger':
    case 'boots':
    case 'gloves':
      return ['ryker', 'lunara'];
    case 'greaves':
      return ['kael', 'ryker', 'theron'];
    default:
      return ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
  }
}

export function formatRecommendedHeroesLabel(item: {
  slot: EquipmentSlot;
  subType?: EquipmentSubType;
  templateId?: string;
}): string {
  const heroes = getRecommendedHeroesForEquipment(item);
  if (heroes.length >= 5) {
    return 'Ideal para: Todos os Heróis';
  }
  const names = heroes.map((id) => HERO_DISPLAY_NAMES[id]);
  if (names.length === 1) {
    return `Ideal para: ${names[0]}`;
  }
  if (names.length === 2) {
    return `Ideal para: ${names[0]} & ${names[1]}`;
  }
  return `Ideal para: ${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}
