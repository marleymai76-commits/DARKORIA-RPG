import type {
  DailyMission,
  EnchantmentElement,
  EquipmentItem,
  EquipmentSlot,
  EquipmentStatsBonus,
  EquipmentSubType,
  HeroId,
  ItemRarity,
} from '../types/game.ts';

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

export const EQUIPMENT_SLOT_ORDER: readonly EquipmentSlot[] = [
  'weapon',
  'armor',
  'helm',
  'boots',
  'amulet',
  'relic',
] as const;

export interface EquipmentSlotMeta {
  slot: EquipmentSlot;
  label: string;
  shortLabel: string;
  roleDesc: string;
  emptyHint: string;
}

export const EQUIPMENT_SLOT_META: Record<EquipmentSlot, EquipmentSlotMeta> = {
  weapon: {
    slot: 'weapon',
    label: 'Arma Principal',
    shortLabel: 'Arma',
    roleDesc: 'Ataque / Dano Crítico',
    emptyHint: 'Nenhuma arma equipada',
  },
  armor: {
    slot: 'armor',
    label: 'Armadura / Peitoral',
    shortLabel: 'Armadura',
    roleDesc: 'Defesa / Vida Máxima',
    emptyHint: 'Nenhuma armadura equipada',
  },
  helm: {
    slot: 'helm',
    label: 'Elmo / Capacete',
    shortLabel: 'Elmo',
    roleDesc: 'Resistência / Redução de Dano',
    emptyHint: 'Nenhum elmo equipado',
  },
  boots: {
    slot: 'boots',
    label: 'Botas / Grevas',
    shortLabel: 'Botas',
    roleDesc: 'Vel. Ataque / Esquiva / Mobilidade',
    emptyHint: 'Nenhuma bota equipada',
  },
  amulet: {
    slot: 'amulet',
    label: 'Amuleto / Colar',
    shortLabel: 'Amuleto',
    roleDesc: 'Poder Elemental / Regen / Recarga',
    emptyHint: 'Nenhum amuleto equipado',
  },
  relic: {
    slot: 'relic',
    label: 'Relíquia / Anel',
    shortLabel: 'Relíquia',
    roleDesc: 'Bônus Especial / Passiva',
    emptyHint: 'Nenhuma relíquia equipada',
  },
};

export const SUBTYPE_LABELS: Record<EquipmentSubType, string> = {
  sword: 'Espada',
  legendary_sword: 'Espada Lendária',
  bow: 'Arco',
  staff: 'Cajado Mágico',
  dagger: 'Adagas',
  two_handed: 'Arma de Duas Mãos',
  helmet: 'Capacete / Elmo',
  chestplate: 'Peitoral',
  greaves: 'Grevas / Calças',
  boots: 'Botas',
  gloves: 'Luvas',
  shield: 'Escudo',
  amulet: 'Amuleto / Colar',
  ring: 'Anel',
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
  {
    templateId: 'rel_celestial_dragon_heart',
    name: 'Coração Celestial dos Dragões',
    slot: 'relic',
    subType: 'relic',
    rarity: 'mitico',
    description: 'Relíquia mítica forjada com a centelha unida dos cinco dragões ancestrais.',
    bonuses: { damagePct: 0.28, maxHpPct: 0.25, attackSpeedPct: 0.15, critChancePct: 0.1 },
  },
  {
    templateId: 'rel_azrak_eternal_crown',
    name: 'Coroa Eterna de Azrak',
    slot: 'relic',
    subType: 'relic',
    rarity: 'ancestral',
    description: 'Troféu ancestral do Modo Pesadelo. Amplifica drasticamente poder ofensivo e defesa.',
    bonuses: {
      damagePct: 0.36,
      maxHpPct: 0.32,
      attackSpeedPct: 0.18,
      critChancePct: 0.14,
      armorPct: 0.1,
      elementalDamagePct: 0.16,
    },
  },

  // --- Dedicated Helms (Slot 3: Elmo / Capacete — Resistência & Redução de Dano) ---
  {
    templateId: 'hlm_iron_vigil_helm',
    name: 'Elmo da Vigília de Ferro',
    slot: 'helm',
    subType: 'helmet',
    rarity: 'comum',
    description: 'Capacete de aço temperado que reduz o impacto dos primeiros confrontos.',
    bonuses: { maxHpPct: 0.08, armorPct: 0.04 },
  },
  {
    templateId: 'hlm_obsidian_crown',
    name: 'Elmo Rúnico de Obsidiana',
    slot: 'helm',
    subType: 'helmet',
    rarity: 'raro',
    description: 'Placas gravadas com sigilos protetores contra magia sombria e fogo.',
    bonuses: { maxHpPct: 0.14, armorPct: 0.08, elementalDamagePct: 0.05 },
  },
  {
    templateId: 'hlm_drakeguard_visor',
    name: 'Visor do Guardião Dracônico',
    slot: 'helm',
    subType: 'helmet',
    rarity: 'epico',
    description: 'Forjado com chifres de serpe para resistir a investidas letais de chefes.',
    bonuses: { maxHpPct: 0.2, armorPct: 0.11, elementalDamagePct: 0.08 },
  },
  {
    templateId: 'hlm_celestial_circlet',
    name: 'Diadema da Convergência',
    slot: 'helm',
    subType: 'helmet',
    rarity: 'lendario',
    description: 'Elmo sagrado que equilibra armadura, regeneração e resistência elemental.',
    bonuses: { maxHpPct: 0.26, armorPct: 0.14, hpRegenPerSec: 2, elementalDamagePct: 0.1 },
  },

  // --- Dedicated Boots (Slot 4: Botas / Grevas — Vel. Ataque / Esquiva / Mobilidade) ---
  {
    templateId: 'bts_scout_striders',
    name: 'Botas do Batedor Veloz',
    slot: 'boots',
    subType: 'boots',
    rarity: 'comum',
    description: 'Couro leve costurado para deslocamento ágil entre hordas.',
    bonuses: { moveSpeedPct: 0.08, dodgeCooldownPct: 0.06 },
  },
  {
    templateId: 'bts_gale_greaves',
    name: 'Grevas da Ventania Arcana',
    slot: 'boots',
    subType: 'boots',
    rarity: 'raro',
    description: 'Impulsiona cada esquiva e acelera a cadência de ataques em combate.',
    bonuses: { moveSpeedPct: 0.13, attackSpeedPct: 0.08, dodgeCooldownPct: 0.12 },
  },
  {
    templateId: 'bts_phantom_treads',
    name: 'Botas do Passo Fantasma',
    slot: 'boots',
    subType: 'boots',
    rarity: 'epico',
    description: 'Passos silenciosos imbuídos de sombras para recarregar esquivas rapidamente.',
    bonuses: { moveSpeedPct: 0.16, attackSpeedPct: 0.12, critChancePct: 0.05, dodgeCooldownPct: 0.18 },
  },
  {
    templateId: 'bts_tempest_sabatons',
    name: 'Sabatons da Tempestade',
    slot: 'boots',
    subType: 'greaves',
    rarity: 'lendario',
    description: 'Armadura leve de velocidade divina forjada para caçadores de elite.',
    bonuses: {
      moveSpeedPct: 0.2,
      attackSpeedPct: 0.15,
      dodgeCooldownPct: 0.24,
      armorPct: 0.06,
    },
  },

  // --- Dedicated Amulets (Slot 5: Amuleto / Colar — Poder Elemental / Regen / Recarga) ---
  {
    templateId: 'aml_ember_pendant',
    name: 'Pingente de Brasa Antiga',
    slot: 'amulet',
    subType: 'amulet',
    rarity: 'comum',
    description: 'Talismã aquecido por cinzas que acelera a recuperação e o vigor.',
    bonuses: { elementalDamagePct: 0.08, hpRegenPerSec: 1.2 },
  },
  {
    templateId: 'aml_frostheart_necklace',
    name: 'Colar Coração Glacial',
    slot: 'amulet',
    subType: 'amulet',
    rarity: 'raro',
    description: 'Cristal congelado que reduz o tempo de recarga das habilidades e fortalece elementos.',
    bonuses: { elementalDamagePct: 0.14, cooldownReductionPct: 0.08, hpRegenPerSec: 2 },
  },
  {
    templateId: 'aml_chronos_medallion',
    name: 'Medalhão do Fluxo Arcano',
    slot: 'amulet',
    subType: 'amulet',
    rarity: 'epico',
    description: 'Acelera intensamente a recarga de skills e regenera ferimentos continuamente.',
    bonuses: {
      elementalDamagePct: 0.2,
      cooldownReductionPct: 0.13,
      hpRegenPerSec: 3.2,
      damagePct: 0.08,
    },
  },
  {
    templateId: 'aml_five_dragons_talisman',
    name: 'Colar dos Cinco Dragões',
    slot: 'amulet',
    subType: 'amulet',
    rarity: 'lendario',
    description: 'Amuleto supremo canalizando Fogo, Gelo, Sombras, Natureza e Luz.',
    bonuses: {
      elementalDamagePct: 0.28,
      cooldownReductionPct: 0.18,
      hpRegenPerSec: 4.5,
      damagePct: 0.12,
      maxHpPct: 0.12,
    },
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

export function getCompatibleSlotsForItem(item: {
  slot: EquipmentSlot;
  subType?: EquipmentSubType;
  templateId?: string;
}): EquipmentSlot[] {
  if (item.slot === 'weapon') return ['weapon'];
  if (item.slot === 'helm' || item.subType === 'helmet') return ['helm', 'armor'];
  if (item.slot === 'boots' || item.subType === 'boots' || item.subType === 'greaves') {
    return ['boots', 'armor'];
  }
  if (item.slot === 'amulet' || item.subType === 'amulet' || item.templateId === 'rel_malgrath_eye') {
    return ['amulet', 'relic'];
  }
  if (item.slot === 'relic' || item.subType === 'relic' || item.subType === 'ring') {
    return ['relic', 'amulet'];
  }
  if (item.slot === 'armor') {
    if (item.subType === 'gloves') return ['armor', 'boots'];
    if (item.subType === 'shield') return ['armor', 'helm'];
    return ['armor'];
  }
  return [item.slot];
}

export function isItemCompatibleWithSlot(
  item: { slot: EquipmentSlot; subType?: EquipmentSubType; templateId?: string },
  targetSlot: EquipmentSlot
): boolean {
  return getCompatibleSlotsForItem(item).includes(targetSlot);
}

export function resolveDefaultTargetSlot(
  item: { slot: EquipmentSlot; subType?: EquipmentSubType; templateId?: string },
  equipped?: Partial<Record<EquipmentSlot, string | null>>
): EquipmentSlot {
  const compatible = getCompatibleSlotsForItem(item);
  if (equipped) {
    const emptyCompatible = compatible.find((slot) => !equipped[slot]);
    if (emptyCompatible) return emptyCompatible;
  }
  return compatible[0] ?? item.slot;
}

export const MAX_EQUIPMENT_LEVEL = 30;

export function instantiateEquipment(
  template: EquipmentTemplate,
  level = 1
): EquipmentItem {
  const safeLevel = Math.max(
    1,
    Math.min(MAX_EQUIPMENT_LEVEL, Math.floor(Number(level) || 1))
  );
  return {
    instanceId: `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    templateId: template.templateId,
    name: template.name,
    slot: template.slot,
    subType: template.subType,
    rarity: template.rarity,
    level: safeLevel,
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
  if (item.bonuses.elementalDamagePct)
    result.elementalDamagePct = +(item.bonuses.elementalDamagePct * scale).toFixed(3);
  if (item.bonuses.cooldownReductionPct)
    result.cooldownReductionPct = +(item.bonuses.cooldownReductionPct * scale).toFixed(3);
  if (item.bonuses.hpRegenPerSec)
    result.hpRegenPerSec = +(item.bonuses.hpRegenPerSec * scale).toFixed(2);
  if (item.bonuses.dodgeCooldownPct)
    result.dodgeCooldownPct = +(item.bonuses.dodgeCooldownPct * scale).toFixed(3);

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

export function formatEquipmentBonuses(item: EquipmentItem): string[] {
  const b = getEquipmentEffectiveBonuses(item);
  const lines: string[] = [];
  if (b.damagePct) lines.push(`+${Math.round(b.damagePct * 100)}% Dano`);
  if (b.maxHpPct) lines.push(`+${Math.round(b.maxHpPct * 100)}% Vida`);
  if (b.attackSpeedPct) lines.push(`+${Math.round(b.attackSpeedPct * 100)}% Vel. Ataque`);
  if (b.moveSpeedPct) lines.push(`+${Math.round(b.moveSpeedPct * 100)}% Movimento`);
  if (b.critChancePct) lines.push(`+${Math.round(b.critChancePct * 100)}% Crítico`);
  if (b.armorPct) lines.push(`+${Math.round(b.armorPct * 100)}% Armadura`);
  if (b.elementalDamagePct)
    lines.push(`+${Math.round(b.elementalDamagePct * 100)}% Poder Elemental`);
  if (b.cooldownReductionPct)
    lines.push(`-${Math.round(b.cooldownReductionPct * 100)}% Recarga`);
  if (b.hpRegenPerSec) lines.push(`+${b.hpRegenPerSec.toFixed(1)}/s Regen. Vida`);
  if (b.dodgeCooldownPct)
    lines.push(`-${Math.round(b.dodgeCooldownPct * 100)}% CD Esquiva`);
  return lines;
}

export interface EquipmentStatDeltaEntry {
  key: keyof EquipmentStatsBonus;
  label: string;
  diff: number;
  text: string;
  direction: 'up' | 'down';
}

const STAT_DELTA_DEFS: Array<{
  key: keyof EquipmentStatsBonus;
  label: string;
  format: (v: number) => string;
}> = [
  { key: 'damagePct', label: 'Dano', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'maxHpPct', label: 'Vida', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'armorPct', label: 'Armadura', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'attackSpeedPct', label: 'Vel. Atq', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'moveSpeedPct', label: 'Mov.', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'critChancePct', label: 'Crítico', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'elementalDamagePct', label: 'Elem.', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'cooldownReductionPct', label: 'Recarga', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'hpRegenPerSec', label: 'Regen', format: (v) => `${v.toFixed(1)}/s` },
  { key: 'dodgeCooldownPct', label: 'Esquiva', format: (v) => `${Math.round(v * 100)}%` },
];

export function computeEquipmentStatDelta(
  candidate: EquipmentItem,
  currentEquipped: EquipmentItem | null
): EquipmentStatDeltaEntry[] {
  const candB = getEquipmentEffectiveBonuses(candidate);
  const curB = currentEquipped ? getEquipmentEffectiveBonuses(currentEquipped) : {};
  const entries: EquipmentStatDeltaEntry[] = [];

  for (const def of STAT_DELTA_DEFS) {
    const a = candB[def.key] ?? 0;
    const b = curB[def.key] ?? 0;
    const diff = +(a - b).toFixed(3);
    if (Math.abs(diff) < 0.004) continue;
    const absText = def.format(Math.abs(diff));
    const sign = diff > 0 ? '+' : '-';
    entries.push({
      key: def.key,
      label: def.label,
      diff,
      text: `${def.label} ${sign}${absText}`,
      direction: diff > 0 ? 'up' : 'down',
    });
  }
  return entries;
}

export function getEquipmentUpgradeCost(item: EquipmentItem): number {
  const meta = RARITY_META[item.rarity] ?? RARITY_META.comum;
  const safeLevel = Math.max(
    1,
    Math.min(MAX_EQUIPMENT_LEVEL, Math.floor(Number(item.level) || 1))
  );
  return Math.round(90 * meta.upgradeMult * Math.pow(1.42, safeLevel - 1));
}

export function getEquipmentDismantleValue(item: EquipmentItem): number {
  const meta = RARITY_META[item.rarity] ?? RARITY_META.comum;
  const enchantBonus = item.enchantment ? item.enchantment.tier * 65 : 0;
  return Math.round(meta.baseSellValue * (1 + (item.level - 1) * 0.35) + enchantBonus);
}

export const getEquipmentSellValue = getEquipmentDismantleValue;

export interface DuplicateLv1DismantleSummary {
  duplicates: EquipmentItem[];
  duplicateIds: Set<string>;
  totalGold: number;
}

/**
 * Identifies excess Lv.1 duplicate equipment items safe to dismantle/sell in bulk.
 * Strictly protects:
 * - Equipped items (all 6 slots: weapon, armor, helm, boots, amulet, relic)
 * - Quest-unique items (isQuestUnique)
 * - Enchanted items (item.enchantment)
 * - Upgraded items (item.level > 1)
 * - At least 1 primary copy per template + rarity group
 */
export function getDismantleDuplicateLv1Candidates(
  inventory: EquipmentItem[],
  equipped: Partial<Record<EquipmentSlot, string | null>>
): DuplicateLv1DismantleSummary {
  const equippedIds = new Set(
    EQUIPMENT_SLOT_ORDER.map((slot) => equipped[slot]).filter(
      (id): id is string => typeof id === 'string' && id.length > 0
    )
  );

  const groups = new Map<
    string,
    { protectedCount: number; lv1Candidates: EquipmentItem[] }
  >();

  for (const item of inventory) {
    const groupKey = `${item.templateId || item.name}::${item.slot}::${item.rarity}`;
    let group = groups.get(groupKey);
    if (!group) {
      group = { protectedCount: 0, lv1Candidates: [] };
      groups.set(groupKey, group);
    }

    const isProtected =
      equippedIds.has(item.instanceId) ||
      Boolean(item.isQuestUnique) ||
      Boolean(item.enchantment) ||
      item.level > 1;

    if (isProtected) {
      group.protectedCount += 1;
    } else {
      group.lv1Candidates.push(item);
    }
  }

  const duplicates: EquipmentItem[] = [];
  const duplicateIds = new Set<string>();
  let totalGold = 0;

  for (const group of groups.values()) {
    const startIdx = group.protectedCount > 0 ? 0 : 1;
    for (let i = startIdx; i < group.lv1Candidates.length; i++) {
      const candidate = group.lv1Candidates[i];
      duplicates.push(candidate);
      duplicateIds.add(candidate.instanceId);
      totalGold += getEquipmentDismantleValue(candidate);
    }
  }

  return { duplicates, duplicateIds, totalGold };
}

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
  if (item.bonuses.elementalDamagePct)
    nextBonuses.elementalDamagePct = +(item.bonuses.elementalDamagePct * mult).toFixed(3);
  if (item.bonuses.cooldownReductionPct)
    nextBonuses.cooldownReductionPct = +(item.bonuses.cooldownReductionPct * mult).toFixed(3);
  if (item.bonuses.hpRegenPerSec)
    nextBonuses.hpRegenPerSec = +(item.bonuses.hpRegenPerSec * mult).toFixed(2);
  if (item.bonuses.dodgeCooldownPct)
    nextBonuses.dodgeCooldownPct = +(item.bonuses.dodgeCooldownPct * mult).toFixed(3);

  if (nextRarity === 'epico' || nextRarity === 'lendario' || nextRarity === 'mitico') {
    if (item.slot === 'weapon' && !nextBonuses.critChancePct) {
      nextBonuses.critChancePct = 0.05;
    } else if ((item.slot === 'armor' || item.slot === 'helm') && !nextBonuses.armorPct) {
      nextBonuses.armorPct = 0.05;
    } else if (item.slot === 'boots' && !nextBonuses.dodgeCooldownPct) {
      nextBonuses.dodgeCooldownPct = 0.08;
    } else if (item.slot === 'amulet' && !nextBonuses.elementalDamagePct) {
      nextBonuses.elementalDamagePct = 0.08;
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
      rewardEssence: 45,
      rewardFragments: 1,
      claimed: false,
    },
    {
      id: 'm_elites_3',
      title: 'Caçador de Elites',
      description:
        'Derrote 3 monstros Elite (os de brilho azul). Elites sempre derrubam material de evolução.',
      type: 'elites',
      target: 3,
      progress: 0,
      rewardCoins: 220,
      rewardCrystals: 12,
      rewardAccountXp: 170,
      rewardEssence: 40,
      claimed: false,
    },
    {
      id: 'm_chests_2',
      title: 'Tesouro Escondido',
      description: 'Abra 2 baús escondidos durante fases da Campanha.',
      type: 'chests',
      target: 2,
      progress: 0,
      rewardCoins: 200,
      rewardCrystals: 10,
      rewardAccountXp: 150,
      rewardEssence: 25,
      claimed: false,
    },
    {
      id: 'm_camp_stage',
      title: 'Marcha da Campanha',
      description: 'Conclua 1 fase da Campanha Narrativa de DARKORIA.',
      type: 'campaign_stages',
      target: 1,
      progress: 0,
      rewardCoins: 280,
      rewardCrystals: 18,
      rewardAccountXp: 220,
      rewardEssence: 35,
      claimed: false,
    },
    {
      id: 'm_camp_side',
      title: 'Explorador de Segredos',
      description: 'Complete 1 missão secundária durante uma fase de Campanha.',
      type: 'campaign_side_quests',
      target: 1,
      progress: 0,
      rewardCoins: 240,
      rewardCrystals: 15,
      rewardAccountXp: 190,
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
  if (item.slot === 'relic' || item.slot === 'amulet') {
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
    case 'amulet':
      return ['morvan', 'lunara'];
    case 'dagger':
    case 'boots':
    case 'gloves':
      return ['ryker', 'lunara'];
    case 'greaves':
      return ['kael', 'ryker', 'theron'];
    case 'ring':
      return ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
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
