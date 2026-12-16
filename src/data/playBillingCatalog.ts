export const OFFICIAL_PLAY_PRODUCT_IDS = [
  'darkoria_crystals_small',
  'darkoria_crystals_medium',
  'darkoria_crystals_large',
  'darkoria_gold_small',
  'darkoria_gold_medium',
  'darkoria_cosmetic_hero',
  'darkoria_cosmetic_dragon',
  'darkoria_season_pass',
] as const;

export type PlayProductId = (typeof OFFICIAL_PLAY_PRODUCT_IDS)[number];

export type PlayProductKind = 'consumable' | 'non_consumable' | 'season_pass';

export type PlayProductGroup = 'crystals' | 'gold' | 'cosmetics' | 'season_pass';

export interface PlayBillingProductConfig {
  productId: PlayProductId;
  kind: PlayProductKind;
  group: PlayProductGroup;
  title: string;
  description: string;
  /** Admin-configurable reward amounts (0 until configured by admin in production). */
  crystalsAmount: number;
  goldAmount: number;
  cosmeticId?: string;
  cosmeticLabel?: string;
  /** Must match active season for season_pass products. */
  seasonId?: string;
  active: boolean;
  /** Timestamp (ms) of last admin update. */
  updatedAt: number;
}

export interface PlayStoreLocalizedProduct {
  productId: PlayProductId;
  /** Exact localized price string returned by Google Play Billing (never invented). */
  formattedPrice: string | null;
  priceAmountMicros: number | null;
  priceCurrencyCode: string | null;
  playTitle: string | null;
  playDescription: string | null;
  available: boolean;
}

export const FORBIDDEN_PAID_KEYWORDS = [
  'egg',
  'ovo',
  'dragon_ancestral',
  'ignar',
  'glacius',
  'noxar',
  'sylvara',
  'aetherion',
];

export function isForbiddenDragonOrEggProduct(productId: string, label = ''): boolean {
  const hay = `${productId} ${label}`.toLowerCase();
  // darkoria_cosmetic_dragon is explicitly allowed because it is a cosmetic skin only
  if (productId === 'darkoria_cosmetic_dragon') {
    return /egg|ovo|ignar|glacius|noxar|sylvara|aetherion/.test(hay);
  }
  return FORBIDDEN_PAID_KEYWORDS.some((kw) => hay.includes(kw));
}

export function isOfficialPlayProductId(id: string): id is PlayProductId {
  return (OFFICIAL_PLAY_PRODUCT_IDS as readonly string[]).includes(id);
}

/**
 * Default catalog structure for the 8 official Google Play products.
 * Prices are NEVER hardcoded here (always retrieved from Google Play Billing).
 * Production reward quantities default to 0 until configured by the admin panel.
 */
export function createDefaultPlayBillingCatalog(now = Date.now()): PlayBillingProductConfig[] {
  return [
    {
      productId: 'darkoria_crystals_small',
      kind: 'consumable',
      group: 'crystals',
      title: 'Cristais de Darkoria (Pequeno)',
      description: 'Pacote consumível de cristais. Quantidade definida na configuração administrativa.',
      crystalsAmount: 0,
      goldAmount: 0,
      active: true,
      updatedAt: now,
    },
    {
      productId: 'darkoria_crystals_medium',
      kind: 'consumable',
      group: 'crystals',
      title: 'Cristais de Darkoria (Médio)',
      description: 'Pacote consumível de cristais. Quantidade definida na configuração administrativa.',
      crystalsAmount: 0,
      goldAmount: 0,
      active: true,
      updatedAt: now,
    },
    {
      productId: 'darkoria_crystals_large',
      kind: 'consumable',
      group: 'crystals',
      title: 'Cristais de Darkoria (Grande)',
      description: 'Pacote consumível de cristais. Quantidade definida na configuração administrativa.',
      crystalsAmount: 0,
      goldAmount: 0,
      active: true,
      updatedAt: now,
    },
    {
      productId: 'darkoria_gold_small',
      kind: 'consumable',
      group: 'gold',
      title: 'Ouro da Bastilha (Pequeno)',
      description: 'Pacote consumível de ouro. Quantidade definida na configuração administrativa.',
      crystalsAmount: 0,
      goldAmount: 0,
      active: true,
      updatedAt: now,
    },
    {
      productId: 'darkoria_gold_medium',
      kind: 'consumable',
      group: 'gold',
      title: 'Ouro da Bastilha (Médio)',
      description: 'Pacote consumível de ouro. Quantidade definida na configuração administrativa.',
      crystalsAmount: 0,
      goldAmount: 0,
      active: true,
      updatedAt: now,
    },
    {
      productId: 'darkoria_cosmetic_hero',
      kind: 'non_consumable',
      group: 'cosmetics',
      title: 'Cosmético de Herói',
      description: 'Visual permanente exclusivo para heróis (não consumível, sem bônus de poder).',
      crystalsAmount: 0,
      goldAmount: 0,
      cosmeticId: 'cosmetic_hero_obsidian',
      cosmeticLabel: 'Visual Obsidiana Dourada',
      active: true,
      updatedAt: now,
    },
    {
      productId: 'darkoria_cosmetic_dragon',
      kind: 'non_consumable',
      group: 'cosmetics',
      title: 'Cosmético de Dragão',
      description: 'Visual permanente exclusivo para dragões já despertados (não vende ovos nem dragões).',
      crystalsAmount: 0,
      goldAmount: 0,
      cosmeticId: 'cosmetic_dragon_royal_ember',
      cosmeticLabel: 'Armadura Real (Cosmético)',
      active: true,
      updatedAt: now,
    },
    {
      productId: 'darkoria_season_pass',
      kind: 'season_pass',
      group: 'season_pass',
      title: 'Passe de Temporada Darkoria',
      description: 'Acesso à trilha premium respeitando o período e as regras da temporada ativa.',
      crystalsAmount: 0,
      goldAmount: 0,
      seasonId: 'season_01_ascensao_draconica',
      active: true,
      updatedAt: now,
    },
  ];
}
