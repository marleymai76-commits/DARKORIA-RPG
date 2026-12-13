import type { ItemRarity } from '../types/game';
import {
  BATTLE_PASS_MAX_LEVEL,
  BATTLE_PASS_PREMIUM_COST_CRYSTALS,
  BATTLE_PASS_PREMIUM_XP_BONUS,
  BATTLE_PASS_SEASON_ID,
  BATTLE_PASS_SEASON_TITLE,
} from './battlePass';

export type StoreProductCategory = 'chest' | 'bundle' | 'season_pass';
export type StoreCurrency = 'BRL' | 'COINS' | 'CRYSTALS';

export interface ChestDropEntry {
  rarity: ItemRarity;
  label: string;
  chancePct: number;
}

export interface BundleRewardEntry {
  kind: 'coins' | 'crystals' | 'chest' | 'title' | 'frame' | 'battle_pass_premium';
  label: string;
  amount?: number;
  chestTier?: 'hunter' | 'arcane';
}

export interface StoreProductBase {
  id: string;
  category: StoreProductCategory;
  name: string;
  subtitle: string;
  rarity: ItemRarity;
  currency: StoreCurrency;
  priceAmount: number;
  priceLabel: string;
  oneTimeOnly?: boolean;
  badge?: string;
}

export interface ChestStoreProduct extends StoreProductBase {
  category: 'chest';
  chestTier: 'hunter' | 'arcane';
  dropTable: ChestDropEntry[];
  guaranteedMinimumRarity: ItemRarity;
}

export interface BundleStoreProduct extends StoreProductBase {
  category: 'bundle';
  rewards: BundleRewardEntry[];
  firstPurchaseBonusCrystals?: number;
}

export interface SeasonPassStoreProduct extends StoreProductBase {
  category: 'season_pass';
  seasonId: string;
  seasonTitle: string;
  maxLevel: number;
  xpBonusPct: number;
  rewards: BundleRewardEntry[];
}

export type StoreProduct = ChestStoreProduct | BundleStoreProduct | SeasonPassStoreProduct;

export type OrderStatus = 'pending' | 'paid' | 'delivered';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['paid'],
  paid: ['delivered'],
  delivered: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export const STORE_PRODUCTS: StoreProduct[] = [
  // --- CHESTS (Baús com tabela explícita de drops/raridades) ---
  {
    id: 'chest_hunter',
    category: 'chest',
    chestTier: 'hunter',
    name: 'Baú do Caçador',
    subtitle: 'Equipamentos de caça, poções e chance de Pergaminho de Rastreio (sem ovos de dragão).',
    rarity: 'raro',
    currency: 'COINS',
    priceAmount: 250,
    priceLabel: '250 Ouro',
    guaranteedMinimumRarity: 'incomum',
    dropTable: [
      { rarity: 'comum', label: 'Comum', chancePct: 45 },
      { rarity: 'incomum', label: 'Incomum', chancePct: 32 },
      { rarity: 'raro', label: 'Raro (+ Frag. Ígneo)', chancePct: 17 },
      { rarity: 'epico', label: 'Épico (+ Frag. Glacial/Silvestre)', chancePct: 5 },
      { rarity: 'lendario', label: 'Lendário', chancePct: 1 },
    ],
  },
  {
    id: 'chest_arcane',
    category: 'chest',
    chestTier: 'arcane',
    name: 'Baú Arcano',
    subtitle: 'Equipamentos encantados, recursos raros e Ampulheta Astral para ovos já encontrados no mundo.',
    rarity: 'lendario',
    currency: 'CRYSTALS',
    priceAmount: 100,
    priceLabel: '100 Cristais',
    guaranteedMinimumRarity: 'raro',
    badge: 'Alta Raridade',
    dropTable: [
      { rarity: 'raro', label: 'Raro (+ Escamas)', chancePct: 42 },
      { rarity: 'epico', label: 'Épico (+ Núcleo/Essência)', chancePct: 35 },
      { rarity: 'lendario', label: 'Lendário (+ Coração/Ampulheta)', chancePct: 17 },
      { rarity: 'mitico', label: 'Mítico (+ Relíquia do Éter)', chancePct: 5 },
      { rarity: 'ancestral', label: 'Ancestral', chancePct: 1 },
    ],
  },
  // --- BUNDLES (Pacotes fechados com lista exata de recompensas) ---
  {
    id: 'starter_hunter_pack',
    category: 'bundle',
    name: 'Pacote do Caçador Iniciante',
    subtitle: 'Oferta única de boas-vindas com recursos iniciais e cosmético exclusivo.',
    rarity: 'lendario',
    currency: 'BRL',
    priceAmount: 9.9,
    priceLabel: 'R$ 9,90',
    oneTimeOnly: true,
    badge: 'Oferta Única',
    rewards: [
      { kind: 'crystals', label: '180 Cristais', amount: 180 },
      { kind: 'coins', label: '1.200 Ouro', amount: 1200 },
      { kind: 'chest', label: '1 Baú Arcano Garantido', amount: 1, chestTier: 'arcane' },
      { kind: 'title', label: 'Título: Caçador da Alvorada' },
      { kind: 'frame', label: 'Moldura Rúnica Dourada' },
    ],
  },
  {
    id: 'crystals_handful',
    category: 'bundle',
    name: 'Punhado de Cristais',
    subtitle: 'Ideal para abrir baús rápidos ou acelerar a forja.',
    rarity: 'incomum',
    currency: 'BRL',
    priceAmount: 6.9,
    priceLabel: 'R$ 6,90',
    firstPurchaseBonusCrystals: 120,
    rewards: [{ kind: 'crystals', label: '120 Cristais (+120 na 1ª compra)', amount: 120 }],
  },
  {
    id: 'crystals_pouch',
    category: 'bundle',
    name: 'Bolsa de Cristais',
    subtitle: 'A escolha preferida dos aventureiros da Bastilha.',
    rarity: 'raro',
    currency: 'BRL',
    priceAmount: 17.9,
    priceLabel: 'R$ 17,90',
    badge: 'Mais Popular',
    firstPurchaseBonusCrystals: 350,
    rewards: [{ kind: 'crystals', label: '350 Cristais (+350 na 1ª compra)', amount: 350 }],
  },
  {
    id: 'crystals_chest',
    category: 'bundle',
    name: 'Arca de Cristais',
    subtitle: 'Perfeita para o Passe Dracônico e relíquias raras.',
    rarity: 'epico',
    currency: 'BRL',
    priceAmount: 36.9,
    priceLabel: 'R$ 36,90',
    firstPurchaseBonusCrystals: 800,
    rewards: [{ kind: 'crystals', label: '800 Cristais (+800 na 1ª compra)', amount: 800 }],
  },
  {
    id: 'crystals_ancestral',
    category: 'bundle',
    name: 'Tesouro Ancestral',
    subtitle: 'O maior custo-benefício em Cristais para acelerar sua jornada (ovos só na exploração).',
    rarity: 'ancestral',
    currency: 'BRL',
    priceAmount: 74.9,
    priceLabel: 'R$ 74,90',
    badge: 'Melhor Valor',
    firstPurchaseBonusCrystals: 1800,
    rewards: [{ kind: 'crystals', label: '1.800 Cristais (+1.800 na 1ª compra)', amount: 1800 }],
  },
  // --- SEASON PASS (Passe de Temporada) ---
  {
    id: 'season_pass_premium',
    category: 'season_pass',
    seasonId: BATTLE_PASS_SEASON_ID,
    seasonTitle: BATTLE_PASS_SEASON_TITLE,
    maxLevel: BATTLE_PASS_MAX_LEVEL,
    xpBonusPct: Math.round(BATTLE_PASS_PREMIUM_XP_BONUS * 100),
    name: 'Passe Dracônico Premium',
    subtitle: `Desbloqueie todas as recompensas premium dos ${BATTLE_PASS_MAX_LEVEL} patamares da temporada ativa.`,
    rarity: 'mitico',
    currency: 'CRYSTALS',
    priceAmount: BATTLE_PASS_PREMIUM_COST_CRYSTALS,
    priceLabel: `${BATTLE_PASS_PREMIUM_COST_CRYSTALS} Cristais`,
    oneTimeOnly: true,
    badge: 'Temporada Ativa',
    rewards: [
      { kind: 'battle_pass_premium', label: 'Trilha Premium Completa (Níveis 1–30)' },
      { kind: 'title', label: 'Título Soberano dos Cinco Dragões' },
      { kind: 'chest', label: 'Baús Arcanos e Relíquias nos Marcos', amount: 1, chestTier: 'arcane' },
    ],
  },
];

export const STORE_PRODUCT_MAP: Record<string, StoreProduct> = Object.fromEntries(
  STORE_PRODUCTS.map((p) => [p.id, p])
);

export function getProductsByCategory<C extends StoreProductCategory>(
  category: C
): Array<Extract<StoreProduct, { category: C }>> {
  return STORE_PRODUCTS.filter(
    (p): p is Extract<StoreProduct, { category: C }> => p.category === category
  );
}
