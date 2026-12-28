import { useEffect, useMemo, useState } from 'react';
import {
  Anvil,
  ArrowLeft,
  ArrowUpCircle,
  Backpack,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Gem,
  History,
  Lock,
  Package,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Shield,
  ShoppingBag,
  Sparkles,
  Tag,
  Wand2,
  X,
} from 'lucide-react';
import { getBalancedHero } from '../data/balancedHeroes';
import {
  CHEST_RARITY_REWARDS,
  describeChestBonus,
  type ChestBonusReward,
} from '../data/chestRewards';
import {
  EQUIPMENT_TEMPLATE_MAP,
  formatRecommendedHeroesLabel,
  getEquipmentEffectiveBonuses,
  getEquipmentSellValue,
  getEquipmentUpgradeCost,
  MAX_EQUIPMENT_LEVEL,
  RARITY_META,
  SUBTYPE_LABELS,
} from '../data/equipment';
import { HERO_RARITY_META, HEROES } from '../data/heroes';
import {
  BLACKSMITH_NPC,
  BLACKSMITH_RECIPES,
  DAILY_REWARD_SCHEDULE,
  ENCHANTMENT_OPTIONS,
  MARKET_CATALOG,
  MARKET_CATALOG_MAP,
  MARKET_CATEGORY_META,
  MATERIAL_COMBINATIONS,
  MERCHANT_NPC,
  MarketItemDefinition,
} from '../data/market';
import { audioEngine } from '../services/audio';
import { getEquippedInstanceIds, normalizeEconomyState } from '../services/storage';
import {
  BuybackEntry,
  EnchantmentElement,
  EquipmentItem,
  HeroId,
  MarketCategory,
  PlayerProfile,
  PremiumCategoryId,
  PremiumPlayerState,
} from '../types/game';
import { HeroAvatar } from './HeroAvatar';
import { ShopItemArtwork } from './ShopItemArtwork';
import { PlayBillingStorePanel } from './PlayBillingStorePanel';
import { DiamondMarketModal, type DiamondMarketSectionTab } from './DiamondMarketModal';
import {
  formatCooldownLabel,
  getFreeChestAdRemainingMs,
  isFirstPurchaseEligible,
  loadMonetizationState,
  purchaseStorePackage,
  STORE_PACKAGES,
  watchRewardedAd,
  type LocalMonetizationState,
  type MonetizationSkuId,
} from '../services/monetization';
import { getProductsByCategory } from '../data/storeCatalog';
import { normalizeBattlePassState } from '../data/battlePass';
import { fetchUserOrders, loadLocalOrdersCache, type StoreOrderRecord } from '../services/orders';
import { auth } from '../services/firebase';
import { PaintedMenuBanner } from './PaintedMenuBanner';

export interface MarketActionFeedback {
  ok: boolean;
  message: string;
  serverVerified?: boolean;
  grantedEquipment?: EquipmentItem;
}

interface ShopScreenProps {
  profile: PlayerProfile;
  onBuyMarketItem: (marketItemId: string, quantity: number) => Promise<MarketActionFeedback>;
  onSellEquipment: (instanceId: string) => Promise<MarketActionFeedback>;
  onSellBagItem: (bagItemId: string, quantity: number) => Promise<MarketActionFeedback>;
  onBuybackItem: (buybackId: string) => Promise<MarketActionFeedback>;
  onCraftRecipe: (recipeId: string) => Promise<MarketActionFeedback>;
  onCombineMaterials: (combinationId: string) => Promise<MarketActionFeedback>;
  onUpgradeItem: (instanceId: string) => Promise<MarketActionFeedback> | void;
  onEnchantEquipment: (
    instanceId: string,
    element: EnchantmentElement
  ) => Promise<MarketActionFeedback>;
  onClaimDailyReward: () => Promise<MarketActionFeedback>;
  onBuyChest: (
    tier: 'hunter' | 'arcane'
  ) =>
    | Promise<{ item: EquipmentItem; bonus?: ChestBonusReward } | null>
    | { item: EquipmentItem; bonus?: ChestBonusReward }
    | null;
  onExchangeCrystalsForCoins: (crystalsCost: number, coinsGain: number) => Promise<boolean> | boolean;
  onUseBagItem?: (bagItemId: string) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onUnlockHero?: (heroId: HeroId, currency: 'coins' | 'crystals') => Promise<void> | void;
  onSelectHero?: (heroId: HeroId) => void;
  onOpenBattlePass?: () => void;
  onGrantMonetizationRewards?: (payload: {
    coins: number;
    crystals: number;
    guaranteedArcaneChests?: number;
    freeHunterChest?: boolean;
  }) => Promise<EquipmentItem | null> | EquipmentItem | null | void;
  onOpenDiamondMarket?: (section?: DiamondMarketSectionTab, category?: PremiumCategoryId) => void;
  /** Loja unificada: aba inicial ('loja' = ouro/forja/baús/heróis, 'cristais' = premium). */
  initialArea?: 'loja' | 'cristais';
  crystalSection?: DiamondMarketSectionTab;
  crystalCategory?: PremiumCategoryId;
  onSyncPremiumEconomy?: (payload: {
    crystals?: number;
    coins?: number;
    premiumEconomy?: PremiumPlayerState;
    maxEquipmentSlots?: number;
  }) => void;
  onGoToPlayerMarket?: () => void;
  onGoToInventory: () => void;
  onBack: () => void;
}

type MarketTab = 'buy' | 'packs' | 'heroes' | 'sell' | 'buyback' | 'forge' | 'history';
type ForgeSubTab = 'craft' | 'upgrade' | 'enchant' | 'combine';

function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatEquipBonuses(item: EquipmentItem): string {
  const b = getEquipmentEffectiveBonuses(item);
  const parts: string[] = [];
  if (b.damagePct) parts.push(`+${Math.round(b.damagePct * 100)}% Dano`);
  if (b.maxHpPct) parts.push(`+${Math.round(b.maxHpPct * 100)}% Vida`);
  if (b.attackSpeedPct) parts.push(`+${Math.round(b.attackSpeedPct * 100)}% Vel.Atq`);
  if (b.moveSpeedPct) parts.push(`+${Math.round(b.moveSpeedPct * 100)}% Mov`);
  if (b.critChancePct) parts.push(`+${Math.round(b.critChancePct * 100)}% Crít`);
  if (b.armorPct) parts.push(`+${Math.round(b.armorPct * 100)}% Arm`);
  if (b.elementalDamagePct) parts.push(`+${Math.round(b.elementalDamagePct * 100)}% Elem`);
  if (b.cooldownReductionPct) parts.push(`-${Math.round(b.cooldownReductionPct * 100)}% Recarga`);
  if (b.hpRegenPerSec) parts.push(`+${b.hpRegenPerSec.toFixed(1)}/s Regen`);
  if (b.dodgeCooldownPct) parts.push(`-${Math.round(b.dodgeCooldownPct * 100)}% Esq`);
  return parts.join(' · ');
}

export function ShopScreen({
  profile,
  onBuyMarketItem,
  onSellEquipment,
  onSellBagItem,
  onBuybackItem,
  onCraftRecipe,
  onCombineMaterials,
  onUpgradeItem,
  onEnchantEquipment,
  onClaimDailyReward,
  onBuyChest,
  onExchangeCrystalsForCoins,
  onUseBagItem,
  onUnlockHero,
  onSelectHero,
  onOpenBattlePass,
  onGrantMonetizationRewards,
  initialArea = 'loja',
  crystalSection = 'vitrine',
  crystalCategory = 'destaques',
  onSyncPremiumEconomy,
  onGoToPlayerMarket,
  onGoToInventory,
  onBack,
}: ShopScreenProps) {
  const economy = useMemo(() => normalizeEconomyState(profile.economy), [profile.economy]);
  const [activeTab, setActiveTab] = useState<MarketTab>('buy');
  // Loja unificada em 2 comércios: Loja (abas Loja/Cristais) e Mercado entre jogadores.
  const [area, setArea] = useState<'loja' | 'cristais'>(initialArea);
  const [crystalSectionState, setCrystalSectionState] =
    useState<DiamondMarketSectionTab>(crystalSection);
  const [crystalCategoryState, setCrystalCategoryState] =
    useState<PremiumCategoryId>(crystalCategory);
  useEffect(() => {
    setArea(initialArea);
    setCrystalSectionState(crystalSection);
    setCrystalCategoryState(crystalCategory);
  }, [initialArea, crystalSection, crystalCategory]);
  const openCrystals = (
    section: DiamondMarketSectionTab = 'vitrine',
    category: PremiumCategoryId = 'destaques'
  ) => {
    setCrystalSectionState(section);
    setCrystalCategoryState(category);
    setArea('cristais');
  };
  const [monetization, setMonetization] = useState<LocalMonetizationState>(() => loadMonetizationState());
  const [recentOrders, setRecentOrders] = useState<StoreOrderRecord[]>(() => loadLocalOrdersCache());
  const bpState = useMemo(() => normalizeBattlePassState(profile.battlePass), [profile.battlePass]);
  const chestCatalog = useMemo(() => getProductsByCategory('chest'), []);
  const [watchingAd, setWatchingAd] = useState<boolean>(false);
  const [activeCategory, setActiveCategory] = useState<MarketCategory>('weapons');
  const [forgeTab, setForgeTab] = useState<ForgeSubTab>('craft');

  // Confirmation modals & selection state
  const [buyModalItem, setBuyModalItem] = useState<MarketItemDefinition | null>(null);
  const [buyQty, setBuyQty] = useState<number>(1);
  const [sellEquipTarget, setSellEquipTarget] = useState<EquipmentItem | null>(null);
  const [sellBagTarget, setSellBagTarget] = useState<{
    itemId: string;
    owned: number;
    def: MarketItemDefinition;
  } | null>(null);
  const [sellBagQty, setSellBagQty] = useState<number>(1);
  const [dailyModalOpen, setDailyModalOpen] = useState<boolean>(false);

  // Forge enchantment selections
  const [selectedEnchantItemId, setSelectedEnchantItemId] = useState<string>(
    profile.inventory[0]?.instanceId ?? ''
  );
  const [selectedElement, setSelectedElement] = useState<EnchantmentElement>('fogo');
  const [forgeFlash, setForgeFlash] = useState<boolean>(false);

  // Feedback, Chest pull & anti-double-click lock
  const [busy, setBusy] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
    serverVerified?: boolean;
    usableBagItemId?: string;
  } | null>(null);
  const [lastPulledChestItem, setLastPulledChestItem] = useState<EquipmentItem | null>(null);

  const today = getTodayKey();
  const canClaimDaily = economy.lastDailyRewardDate !== today;
  const equippedIds = useMemo(
    () => new Set(getEquippedInstanceIds(profile.equipped)),
    [profile.equipped]
  );

  const categoryItems = useMemo(
    () => MARKET_CATALOG.filter((item) => item.category === activeCategory),
    [activeCategory]
  );

  const sellableBagEntries = useMemo(() => {
    return Object.entries(economy.bag)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, owned]) => ({
        itemId,
        owned,
        def: MARKET_CATALOG_MAP[itemId],
      }))
      .filter((e): e is { itemId: string; owned: number; def: MarketItemDefinition } =>
        Boolean(e.def)
      );
  }, [economy.bag]);

  const activeNpc = activeTab === 'forge' ? BLACKSMITH_NPC : MERCHANT_NPC;

  const triggerForgeSpark = () => {
    setForgeFlash(true);
    window.setTimeout(() => setForgeFlash(false), 620);
  };

  const showNotice = (
    res: MarketActionFeedback & { usableBagItemId?: string }
  ) => {
    setFeedback({
      ok: res.ok,
      message: res.message,
      serverVerified: res.serverVerified,
      usableBagItemId: res.usableBagItemId,
    });
  };

  const getRemainingStock = (item: MarketItemDefinition): number => {
    const bought = economy.stockPurchasesToday[item.id] ?? 0;
    return Math.max(0, item.dailyStock - bought);
  };

  const openBuyModal = (item: MarketItemDefinition) => {
    audioEngine.playUiClick();
    setBuyModalItem(item);
    setBuyQty(1);
  };

  const isDirectlyUsableMarketItem = (item: MarketItemDefinition): boolean =>
    item.kind === 'potion' ||
    item.kind === 'dragon_item' ||
    item.id === 'spc_dungeon_key' ||
    Boolean(item.dragonXpGain) ||
    Boolean(item.incubationEnergyGain);

  const handleConfirmBuy = async () => {
    if (!buyModalItem || busy) return;
    const boughtDef = buyModalItem;
    setBusy(true);
    try {
      const res = await onBuyMarketItem(boughtDef.id, buyQty);
      if (res.ok) {
        audioEngine.playChestOpen();
        setBuyModalItem(null);
        showNotice({
          ...res,
          usableBagItemId: isDirectlyUsableMarketItem(boughtDef) ? boughtDef.id : undefined,
        });
      } else {
        audioEngine.playUiClick();
        showNotice(res);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSellEquip = async () => {
    if (!sellEquipTarget || busy) return;
    setBusy(true);
    try {
      const res = await onSellEquipment(sellEquipTarget.instanceId);
      if (res.ok) {
        audioEngine.playCoinPickup();
        setSellEquipTarget(null);
      }
      showNotice(res);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSellBag = async () => {
    if (!sellBagTarget || busy) return;
    setBusy(true);
    try {
      const res = await onSellBagItem(sellBagTarget.itemId, sellBagQty);
      if (res.ok) {
        audioEngine.playCoinPickup();
        setSellBagTarget(null);
      }
      showNotice(res);
    } finally {
      setBusy(false);
    }
  };

  const handleBuybackClick = async (entry: BuybackEntry) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await onBuybackItem(entry.id);
      if (res.ok) audioEngine.playChestOpen();
      showNotice(res);
    } finally {
      setBusy(false);
    }
  };

  const handleCraftClick = async (recipeId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await onCraftRecipe(recipeId);
      if (res.ok) {
        audioEngine.playChestOpen();
        triggerForgeSpark();
      }
      showNotice(res);
    } finally {
      setBusy(false);
    }
  };

  const handleCombineClick = async (combId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await onCombineMaterials(combId);
      if (res.ok) {
        audioEngine.playChestOpen();
        triggerForgeSpark();
      }
      showNotice(res);
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeClick = async (instanceId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await onUpgradeItem(instanceId);
      audioEngine.playChestOpen();
      triggerForgeSpark();
      if (res) {
        showNotice(res);
      } else {
        showNotice({ ok: true, message: 'Equipamento aprimorado na bigorna de Torin!' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEnchantClick = async () => {
    if (busy || !selectedEnchantItemId) return;
    setBusy(true);
    try {
      const res = await onEnchantEquipment(selectedEnchantItemId, selectedElement);
      if (res.ok) {
        audioEngine.playChestOpen();
        triggerForgeSpark();
      }
      showNotice(res);
    } finally {
      setBusy(false);
    }
  };

  const handleDailyClaim = async () => {
    if (busy || !canClaimDaily) return;
    setBusy(true);
    try {
      const res = await onClaimDailyReward();
      if (res.ok) audioEngine.playChestOpen();
      showNotice(res);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenChest = async (tier: 'hunter' | 'arcane') => {
    if (busy) return;
    if (profile.inventory.length >= economy.maxEquipmentSlots) {
      showNotice({
        ok: false,
        message: 'Inventário de equipamentos cheio! Venda itens antes de abrir baús.',
      });
      return;
    }
    setBusy(true);
    try {
      const pulled = await onBuyChest(tier);
      if (!pulled) {
        showNotice({ ok: false, message: 'Não foi possível abrir este baú.' });
        return;
      }
      audioEngine.playChestOpen();
      setLastPulledChestItem(pulled.item);
      showNotice({
        ok: true,
        message:
          `Baú aberto! Você recebeu ${pulled.item.name} (${RARITY_META[pulled.item.rarity].label}).` +
          (pulled.bonus ? ` Prêmio do baú: ${describeChestBonus(pulled.bonus)}.` : ''),
      });
    } finally {
      setBusy(false);
    }
  };

  const enchantTargetItem =
    profile.inventory.find((i) => i.instanceId === selectedEnchantItemId) ??
    profile.inventory[0] ??
    null;

  return (
    <div className="min-h-dvh w-full bg-[#1B1729] text-slate-100 flex flex-col relative overflow-x-hidden">
      {/* Forge spark flash overlay */}
      {forgeFlash && (
        <div className="pointer-events-none fixed inset-0 z-50 animate-darkoria-forge-flash" />
      )}

      {/* Atmospheric Dark-Fantasy Market Header */}
      <header className="relative border-b border-amber-500/25 bg-gradient-to-b from-[#171026] via-[#100C1C] to-[#0B0814] px-4 sm:px-6 py-4 overflow-hidden">
        {/* Ambient torches & floating arcane crystals */}
        <div className="pointer-events-none absolute -top-12 left-12 w-56 h-56 rounded-full bg-amber-500/12 blur-3xl animate-pulse" />
        <div className="pointer-events-none absolute -top-14 right-16 w-64 h-64 rounded-full bg-purple-600/15 blur-3xl animate-pulse" />

        <div className="relative max-w-6xl mx-auto flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onBack();
                }}
                className="min-w-[42px] min-h-[42px] rounded-xl bg-[#352E54] border border-amber-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400 cursor-pointer"
                aria-label="Voltar ao menu"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-amber-100 tracking-wide">
                  Loja
                </h1>
                <p className="text-xs text-slate-400">
                  Ouro, forja, baús, heróis e cristais — tudo numa loja só, em abas
                </p>
              </div>
            </div>

            {/* 4 Currencies + Daily Reward + Inventory Shortcut */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2E2749] border border-amber-500/30 font-mono-num font-bold text-amber-200">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>{profile.coins.toLocaleString('pt-BR')}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  openCrystals('pacotes');
                }}
                title="Abrir aba Cristais da Loja"
                className="min-h-[36px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2E2749] border border-sky-500/40 hover:border-sky-400 font-mono-num font-bold text-sky-200 cursor-pointer transition-colors"
              >
                <Gem className="w-3.5 h-3.5 text-sky-400" />
                <span data-hud-diamonds="">{profile.crystals.toLocaleString('pt-BR')}</span>
              </button>
              <div
                title="Essências Elementais"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2E2749] border border-purple-500/30 font-mono-num font-bold text-purple-200"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                <span>{profile.campaign.elementalEssence.toLocaleString('pt-BR')}</span>
              </div>
              <div
                title="Fragmentos Ancestrais"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2E2749] border border-teal-400/30 font-mono-num font-bold text-teal-200"
              >
                <Flame className="w-3.5 h-3.5 text-teal-300" />
                <span>{(profile.campaign.ancestralFragments ?? 0).toLocaleString('pt-BR')}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setDailyModalOpen(true);
                }}
                className={`min-h-[36px] px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  canClaimDaily
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 border-amber-300 text-[#0B0812] shadow-[0_0_18px_rgba(245,158,11,0.4)]'
                    : 'bg-[#322B50] border-purple-500/30 text-slate-300 hover:border-amber-400/50'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{canClaimDaily ? 'Bônus Diário!' : `Dia ${economy.dailyRewardStreak}/7`}</span>
              </button>

              {onOpenBattlePass && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onOpenBattlePass();
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-gradient-to-r from-[#2D1A4B] to-[#5B213A] border border-amber-400/50 hover:brightness-115 text-amber-100 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                  <span>Passe Dracônico</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onGoToInventory();
                }}
                className="min-h-[36px] px-3 rounded-lg bg-[#322B50] border border-amber-500/30 hover:border-amber-400 text-amber-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Backpack className="w-3.5 h-3.5" />
                <span className="font-mono-num">
                  {profile.inventory.length}/{economy.maxEquipmentSlots}
                </span>
              </button>
            </div>
          </div>

          {/* Loja unificada: abas Loja / Cristais (antes eram 2 lojas separadas) */}
          <div className="flex items-center gap-2" role="tablist" aria-label="Áreas da Loja">
            <button
              type="button"
              role="tab"
              aria-selected={area === 'loja'}
              onClick={() => {
                audioEngine.playUiClick();
                setArea('loja');
              }}
              className={`flex-1 min-h-[44px] px-4 rounded-xl border text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                area === 'loja'
                  ? 'bg-amber-500 text-[#0B0812] border-amber-300 shadow-[0_0_18px_rgba(245,158,11,0.35)]'
                  : 'bg-[#352E54] text-slate-300 hover:text-white border-purple-500/25'
              }`}
            >
              <ShoppingBag className="w-4 h-4" /> Loja
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={area === 'cristais'}
              onClick={() => {
                audioEngine.playUiClick();
                openCrystals();
              }}
              className={`flex-1 min-h-[44px] px-4 rounded-xl border text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                area === 'cristais'
                  ? 'bg-sky-500 text-[#06101B] border-sky-300 shadow-[0_0_18px_rgba(56,189,248,0.35)]'
                  : 'bg-[#352E54] text-slate-300 hover:text-white border-sky-500/30'
              }`}
            >
              <Gem className="w-4 h-4" /> Cristais
            </button>
          </div>

          {/* Loja x Mercado entre jogadores: papéis claros, sem bagunça */}
          <div className="rounded-xl bg-[#262038]/90 border border-fuchsia-500/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-[11px] sm:text-xs text-slate-300 min-w-0">
              <strong className="text-amber-200">Loja</strong> = itens do jogo, preço fixo em
              ouro/cristais. Quer comprar ou vender de outro jogador, com o preço que ele
              escolheu? Isso é o <strong className="text-fuchsia-200">Mercado entre jogadores</strong>,
              em Profissões.
            </p>
            {onGoToPlayerMarket && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onGoToPlayerMarket();
                }}
                className="min-h-[38px] px-3.5 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/60 hover:bg-fuchsia-500/30 text-fuchsia-100 text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                🏪 Mercado entre jogadores →
              </button>
            )}
          </div>

          {/* NPC Banner (Valdrik Merchant or Torin Blacksmith) */}
          {area === 'loja' && (
          <div className="rounded-xl bg-[#28213E]/90 border border-amber-500/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: `${activeNpc.accentColor}20`,
                  borderColor: `${activeNpc.accentColor}66`,
                }}
              >
                {activeTab === 'forge' ? (
                  <Anvil className="w-5 h-5 text-rose-300" />
                ) : (
                  <ShoppingBag className="w-5 h-5 text-amber-300" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display text-sm font-bold text-amber-100">
                    {activeNpc.name}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white/5 border border-white/10 text-amber-300">
                    {activeNpc.title}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  “{activeNpc.greeting}”
                </p>
              </div>
            </div>

            {/* Top Market Mode Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'buy', label: 'Comprar', icon: ShoppingBag },
                  { id: 'packs', label: 'Pacotes & Cristais', icon: Gem },
                  { id: 'heroes', label: 'Heróis (5)', icon: Shield },
                  { id: 'sell', label: 'Vender', icon: Tag },
                  { id: 'buyback', label: `Recompra (${economy.buybackBuffer.length})`, icon: RotateCcw },
                  { id: 'forge', label: 'Ferreiro', icon: Anvil },
                  { id: 'history', label: 'Histórico', icon: History },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setActiveTab(tab.id);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-[#0B0812] shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                        : 'bg-[#352E54] text-slate-300 hover:text-white border border-purple-500/25'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          )}
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        <PaintedMenuBanner image="/assets/images/lobby_morvan.webp" title="Loja de Darkoria" subtitle="Equipamentos, cristais e tesouros dos reinos" accentColor="#F59E0B" />
        {area === 'cristais' ? (
          <DiamondMarketModal
            open
            embedded
            profile={profile}
            initialSection={crystalSectionState}
            initialCategory={crystalCategoryState}
            onSyncBalancesAndState={(payload) => onSyncPremiumEconomy?.(payload)}
            onClose={() => setArea('loja')}
          />
        ) : (
          <>
        {/* Global Feedback Toast */}
        {feedback && (
          <div
            className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 text-xs sm:text-sm ${
              feedback.ok
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-100'
                : 'bg-red-950/60 border-red-500/40 text-red-100'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.message}</span>
              {feedback.serverVerified !== undefined && (
                <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-black/30 border border-white/10 text-slate-300">
                  {feedback.serverVerified ? 'Validado no servidor' : 'Salvo localmente'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {feedback.ok && feedback.usableBagItemId && onUseBagItem && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (busy) return;
                    setBusy(true);
                    try {
                      const res = await onUseBagItem(feedback.usableBagItemId!);
                      if (res.ok) audioEngine.playChestOpen();
                      else audioEngine.playUiClick();
                      showNotice(res);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  Usar Agora
                </button>
              )}
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
                aria-label="Fechar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 0: HERÓIS DE DARKORIA (RARIDADES & DESBLOQUEIO)            */}
        {/* ============================================================== */}
        {activeTab === 'packs' && (() => {
          const starterPkg = STORE_PACKAGES.find((p) => p.sku === 'starter_hunter_pack')!;
          const crystalPkgs = STORE_PACKAGES.filter((p) => p.kind === 'crystals');
          const freeChestRemainingMs = getFreeChestAdRemainingMs(monetization);
          const canWatchFreeChest = freeChestRemainingMs <= 0;

          const handleBuyStoreSku = async (sku: MonetizationSkuId) => {
            if (busy) return;
            if (sku !== 'starter_hunter_pack') {
              openCrystals('pacotes');
              return;
            }
            setBusy(true);
            try {
              const res = await purchaseStorePackage(sku);
              setMonetization(res.nextState);
              if (res.ok && res.serverVerified && onGrantMonetizationRewards) {
                const rolled = await onGrantMonetizationRewards({
                  coins: res.coinsGranted,
                  crystals: res.crystalsGranted,
                  guaranteedArcaneChests: res.guaranteedArcaneChests,
                });
                if (rolled) setLastPulledChestItem(rolled);
                audioEngine.playChestOpen();
                showNotice({ ok: true, message: res.message, serverVerified: true });
              } else {
                audioEngine.playUiClick();
                showNotice({
                  ok: false,
                  message: res.ok
                    ? 'Checkout real de pacotes indisponível nesta prévia web sem validação de recibo.'
                    : res.message,
                  serverVerified: false,
                });
              }
              void fetchUserOrders(auth.currentUser?.uid ?? 'local_guest', 8).then(setRecentOrders);
            } finally {
              setBusy(false);
            }
          };

          const handleWatchFreeChestAd = async () => {
            if (watchingAd || !canWatchFreeChest) return;
            setWatchingAd(true);
            try {
              const adRes = await watchRewardedAd('free_chest_12h', today);
              setMonetization(adRes.nextState);
              if (adRes.ok && onGrantMonetizationRewards) {
                const rolled = await onGrantMonetizationRewards({
                  coins: 0,
                  crystals: 0,
                  freeHunterChest: true,
                });
                if (rolled) setLastPulledChestItem(rolled);
              }
              if (adRes.ok) audioEngine.playChestOpen();
              showNotice({ ok: adRes.ok, message: adRes.message, serverVerified: adRes.serverVerified });
            } finally {
              setWatchingAd(false);
            }
          };

          return (
            <div className="space-y-6">
              {/* Official Google Play Billing Storefront (8 Official SKUs) */}
              <PlayBillingStorePanel
                onDeliverVerifiedReward={async (reward) => {
                  if (
                    onGrantMonetizationRewards &&
                    (reward.crystalsGranted > 0 || reward.goldGranted > 0)
                  ) {
                    await onGrantMonetizationRewards({
                      coins: reward.goldGranted,
                      crystals: reward.crystalsGranted,
                    });
                  }
                }}
              />

              {/* Header notice */}
              <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-r from-[#131026] via-[#17122D] to-[#0F172A] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-sky-200 font-semibold">
                  <Gem className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>
                    Economia 100% Honesta: pacotes pagos só creditam diamantes após confirmação real de recibo no servidor.
                  </span>
                </div>
                {(
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      openCrystals('pacotes');
                    }}
                    className="text-[11px] font-bold px-3 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 cursor-pointer"
                  >
                    Ver Pacotes na aba Cristais →
                  </button>
                )}
              </div>

              {/* Starter Hunter Pack */}
              <section className="rounded-2xl p-[1.5px] bg-gradient-to-r from-amber-400 via-orange-500 to-purple-500 shadow-[0_0_28px_rgba(245,158,11,0.22)]">
                <div className="rounded-[15px] bg-gradient-to-br from-[#1E142D] via-[#140E22] to-[#0F0B1B] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4">
                  <ShopItemArtwork
                    id="pkg_starter_hunter"
                    name={starterPkg.name}
                    category="starter_pack"
                    rarity={starterPkg.rarity}
                    size="md"
                    className="sm:w-44 shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                    <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/60 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                        Oferta Única de Boas-Vindas
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/20 border border-purple-400/40 text-[10px] font-bold text-purple-200">
                        Cosmético Exclusivo
                      </span>
                    </div>
                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-amber-100">
                      {starterPkg.name}
                    </h2>
                    <p className="text-xs text-slate-300">{starterPkg.subtitle}</p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
                      {starterPkg.highlights.map((h) => (
                        <span
                          key={h}
                          className="px-2 py-1 rounded-lg bg-black/45 border border-white/10 text-[11px] font-semibold text-amber-200"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="w-full sm:w-auto shrink-0 flex flex-col items-stretch sm:items-end gap-2">
                    <button
                      type="button"
                      disabled={busy || monetization.starterPackPurchased}
                      onClick={() => handleBuyStoreSku(starterPkg.sku)}
                      className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-45 text-[#0B0812] font-display text-sm font-black tracking-wide cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      {monetization.starterPackPurchased ? 'Adquirido ✓' : 'Em breve'}
                    </button>
                  </div>
                </div>
              </section>

              {/* Scalable Crystal Packs */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base sm:text-lg font-bold text-sky-200 flex items-center gap-2">
                    <Gem className="w-4 h-4 text-sky-400" />
                    <span>Pacotes de Cristais</span>
                  </h2>
                  <span className="text-[11px] font-semibold text-emerald-300">
                    +100% Cristais extras na 1ª compra de cada pacote
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {crystalPkgs.map((pkg) => {
                    const eligibleBonus = isFirstPurchaseEligible(monetization, pkg.sku);
                    const rarity = RARITY_META[pkg.rarity];
                    return (
                      <div
                        key={pkg.sku}
                        className={`rounded-2xl p-[1.5px] ${rarity.frameClass} ${rarity.glowClass} relative`}
                      >
                        {pkg.badge && (
                          <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 px-2.5 py-0.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 text-[#0B0812] text-[10px] font-black uppercase tracking-wider whitespace-nowrap shadow-md">
                            {pkg.badge}
                          </span>
                        )}
                        <div className="h-full rounded-[14px] bg-gradient-to-b from-[#17122B] to-[#0E0B1A] p-3 flex flex-col justify-between gap-2.5">
                          <div className="space-y-2">
                            <ShopItemArtwork
                              id={`pkg_${pkg.sku}`}
                              name={pkg.name}
                              category="crystal_pack"
                              rarity={pkg.rarity}
                              size="md"
                            />
                            <div className="text-center">
                              <div className="font-display text-xs sm:text-sm font-bold text-slate-50 leading-snug">
                                {pkg.name}
                              </div>
                              <div className="font-mono-num text-base sm:text-lg font-black text-sky-300 mt-0.5">
                                {pkg.crystals.toLocaleString('pt-BR')} Cristais
                              </div>
                              {eligibleBonus && pkg.firstPurchaseBonusCrystals && (
                                <div className="mt-1 inline-block px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-extrabold text-emerald-300">
                                  +{pkg.firstPurchaseBonusCrystals.toLocaleString('pt-BR')} Bônus 1ª Compra
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleBuyStoreSku(pkg.sku)}
                            className="w-full min-h-[42px] rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#08121E] font-display text-xs sm:text-sm font-black cursor-pointer disabled:cursor-not-allowed"
                          >
                            {'Em breve'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Season Pass & Rewarded Video Chest */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="rounded-2xl border border-amber-400/45 bg-gradient-to-br from-[#231438] to-[#120C21] p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ShopItemArtwork
                      id="season_pass_banner_art"
                      name="Passe de Temporada de Darkoria"
                      category="season_pass"
                      rarity="lendario"
                      size="sm"
                      className="!w-20 !h-20 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-extrabold tracking-wider text-amber-300">
                        Temporada Ativa
                      </span>
                      <h3 className="font-display text-base font-bold text-amber-100">
                        Passe de Temporada de Darkoria
                      </h3>
                      <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                        Trilha Gratuita generosa com ouro, materiais e baús + Trilha Premium com cosméticos e dragão lendário.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="px-2 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 font-semibold">
                      Nível {bpState.level}/30 · {bpState.claimedFreeLevels.length} grátis resgatados
                    </span>
                    <span
                      className={`px-2 py-1 rounded-md border font-semibold ${
                        bpState.isPremium
                          ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                          : 'bg-purple-500/15 border-purple-400/35 text-purple-200'
                      }`}
                    >
                      {bpState.isPremium
                        ? `Premium Ativo · ${bpState.claimedPremiumLevels.length} resgatados`
                        : 'Trilha Premium Bloqueada'}
                    </span>
                  </div>
                  {onOpenBattlePass && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onOpenBattlePass();
                      }}
                      className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-amber-500 to-purple-500 hover:brightness-110 text-[#0B0812] text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Crown className="w-4 h-4" />
                      <span>Abrir Passe de Temporada</span>
                    </button>
                  )}
                </section>

                <section className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-[#0F2220] to-[#0E1320] p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ShopItemArtwork
                      id="rewarded_chest_12h_art"
                      name="Giro Grátis no Baú do Caçador"
                      category="chest_hunter"
                      rarity="incomum"
                      size="sm"
                      className="!w-20 !h-20 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-extrabold tracking-wider text-emerald-300">
                        Vídeo Opcional · Sem Anúncios Forçados
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-50">
                        1 Giro Grátis no Baú do Caçador
                      </h3>
                      <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                        Assista um vídeo curto opcional a cada 12h para receber 1 equipamento aleatório direto no inventário.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={watchingAd || !canWatchFreeChest}
                    onClick={handleWatchFreeChestAd}
                    className="w-full min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#061812] text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <PlayCircle className="w-4 h-4" />
                    <span>
                      {watchingAd
                        ? 'Exibindo vídeo de recompensa...'
                        : canWatchFreeChest
                          ? 'Assistir Vídeo & Abrir Baú Grátis'
                          : `Próximo giro em ${formatCooldownLabel(freeChestRemainingMs)}`}
                    </span>
                  </button>
                </section>
              </div>

              {/* Catálogo de Baús: Tabela transparente de drops e raridades */}
              <section className="space-y-3">
                <h2 className="font-display text-base font-bold text-amber-200 flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-400" />
                  <span>Probabilidades dos Baús</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {chestCatalog.map((chest) => {
                    const rm = RARITY_META[chest.rarity];
                    return (
                      <div
                        key={chest.id}
                        className={`rounded-2xl border bg-[#262038]/92 p-4 space-y-2.5 ${rm.borderClass}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className={`font-display text-sm font-bold ${rm.textClass}`}>
                              {chest.name}
                            </h3>
                            <p className="text-[11px] text-slate-400">{chest.priceLabel.startsWith('R$') ? 'Em breve' : chest.priceLabel}</p>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-200">
                            Mín. {RARITY_META[chest.guaranteedMinimumRarity].label}
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-100/90">
                          Ao abrir: +{CHEST_RARITY_REWARDS[chest.rarity].coinsMin}–
                          {CHEST_RARITY_REWARDS[chest.rarity].coinsMax} Ouro, +
                          {CHEST_RARITY_REWARDS[chest.rarity].crystalsMin}–
                          {CHEST_RARITY_REWARDS[chest.rarity].crystalsMax} Cristais e{' '}
                          {CHEST_RARITY_REWARDS[chest.rarity].skinChancePct}% de chance de
                          Skin (só visual), pela raridade do baú.
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {chest.dropTable.map((drop) => (
                            <span
                              key={drop.rarity}
                              className={`px-2 py-0.5 rounded-md bg-black/40 border border-white/10 text-[11px] font-semibold ${RARITY_META[drop.rarity].textClass}`}
                            >
                              {drop.label}: {drop.chancePct}%
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Histórico de Pedidos (coleção Firestore: orders) */}
              {recentOrders.length > 0 && (
                <section className="rounded-2xl border border-purple-500/30 bg-[#100C1C]/90 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-purple-200 flex items-center gap-2">
                      <History className="w-4 h-4 text-purple-400" />
                      <span>Pedidos Recentes</span>
                    </h3>
                    <span className="text-[10px] text-slate-400">Anti-duplicidade ativo</span>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {recentOrders.slice(0, 6).map((ord) => {
                      const statusStyle =
                        ord.status === 'delivered'
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                          : ord.status === 'paid'
                            ? 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                            : 'bg-amber-500/15 border-amber-400/40 text-amber-200';
                      const statusLabel =
                        ord.status === 'delivered'
                          ? 'Entregue'
                          : ord.status === 'paid'
                            ? 'Pago'
                            : 'Pendente';
                      return (
                        <div
                          key={ord.orderId}
                          className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-100 truncate">{ord.productId}</p>
                            <p className="font-mono text-[10px] text-slate-400 truncate">{ord.orderId}</p>
                          </div>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${statusStyle}`}>
                            {statusLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          );
        })()}

        {activeTab === 'heroes' && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#2A2342] border border-amber-500/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                Recrute os <strong className="text-amber-300">5 Heróis de Darkoria</strong> com
                Moedas, Cristais ou desbloqueando os marcos no Passe de Batalha.
              </span>
              {onOpenBattlePass && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onOpenBattlePass();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold cursor-pointer"
                >
                  Ver Marcos no Passe →
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {HEROES.map((hero) => {
                const unlocked = profile.unlockedHeroes.includes(hero.id);
                const isSelected = profile.selectedHeroId === hero.id;
                const rarityMeta = HERO_RARITY_META[hero.rarity];
                const balanced = getBalancedHero(hero.id);
                const isEpic = hero.rarity === 'epico';

                return (
                  <div
                    key={hero.id}
                    className={`rounded-2xl p-[1.5px] ${
                      isEpic
                        ? 'p-[2px] darkoria-hero-epic-frame'
                        : `border ${rarityMeta.borderClass}`
                    }`}
                  >
                    <div
                      className={`h-full rounded-[14px] p-4 flex flex-col justify-between gap-3 ${
                        isEpic
                          ? 'bg-gradient-to-b from-[#1E1333] via-[#140E24] to-[#1A101E]'
                          : 'bg-gradient-to-b from-[#171128] via-[#120D20] to-[#0D0A18]'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start gap-3.5">
                          <div className="relative shrink-0">
                            <HeroAvatar
                              heroId={hero.id}
                              size="md"
                              className={!unlocked ? 'opacity-70 grayscale-[35%]' : ''}
                            />
                            {!unlocked && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-xl">
                                <Lock className="w-4 h-4 text-amber-300" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded border ${rarityMeta.badgeClass}`}
                              >
                                {rarityMeta.label}
                              </span>
                              <span className="text-[11px] font-semibold text-amber-200">
                                {hero.role}
                              </span>
                            </div>
                            <h3 className="font-display text-lg font-extrabold text-white mt-1">
                              {hero.name}{' '}
                              <span className="text-xs font-normal text-slate-400">
                                · {hero.title}
                              </span>
                            </h3>
                            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                              {hero.description}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg bg-black/30 border border-white/10 px-3 py-2 text-[11px] space-y-1">
                          <div className="font-bold text-amber-200">
                            Passiva: {balanced.synergyPassive.name}
                          </div>
                          <div className="text-slate-300 leading-relaxed">
                            {balanced.synergyPassive.description}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-400">
                          <strong className="text-slate-200">Obtenção:</strong>{' '}
                          {hero.unlockMethodLabel}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                        {unlocked ? (
                          isSelected ? (
                            <span className="w-full min-h-[38px] rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Herói Selecionado para Batalha</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playUiClick();
                                onSelectHero?.(hero.id);
                                showNotice({
                                  ok: true,
                                  message: `${hero.name} selecionado para suas caçadas!`,
                                });
                              }}
                              className="w-full min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-extrabold cursor-pointer"
                            >
                              Selecionar {hero.name}
                            </button>
                          )
                        ) : (
                          <>
                            {hero.allowCoinUnlock ? (
                              <button
                                type="button"
                                disabled={
                                  busy || !onUnlockHero || profile.coins < hero.unlockCostCoins
                                }
                                onClick={async () => {
                                  if (busy || !onUnlockHero) return;
                                  setBusy(true);
                                  try {
                                    audioEngine.playChestOpen();
                                    await onUnlockHero(hero.id, 'coins');
                                    showNotice({
                                      ok: true,
                                      message: `${hero.name} recrutado com sucesso!`,
                                    });
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="flex-1 min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Coins className="w-3.5 h-3.5" />
                                <span>{hero.unlockCostCoins.toLocaleString('pt-BR')} Moedas</span>
                              </button>
                            ) : (
                              <span className="text-[11px] font-semibold text-amber-200">
                                Não vendível por Moedas (Passe Nv. 30 ou Cristais)
                              </span>
                            )}

                            <button
                              type="button"
                              disabled={
                                busy || !onUnlockHero || profile.crystals < hero.unlockCostCrystals
                              }
                              onClick={async () => {
                                if (busy || !onUnlockHero) return;
                                setBusy(true);
                                try {
                                  audioEngine.playChestOpen();
                                  await onUnlockHero(hero.id, 'crystals');
                                  showNotice({
                                    ok: true,
                                    message: `${hero.name} recrutado com Cristais!`,
                                  });
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="flex-1 min-h-[38px] px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Gem className="w-3.5 h-3.5" />
                              <span>{hero.unlockCostCrystals.toLocaleString('pt-BR')} Cristais</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 1: COMPRAR (6 CATEGORIAS + BAÚS + CÂMBIO)                  */}
        {/* ============================================================== */}
        {activeTab === 'buy' && (
          <div className="space-y-5">
            {/* Destaques da Semana — Separação Clara: Farm/Ouro vs Premium/Cristais */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-extrabold text-amber-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Destaques da Semana · Pacotes &amp; Essenciais</span>
                </h2>
                <span className="text-[11px] text-slate-400">
                  Progressão 100% justa · Farm com Ouro &amp; ofertas opcionais em Cristais
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Destaque Farm / Gratuito */}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setActiveCategory('potions');
                  }}
                  className="text-left rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-[#0e201b] via-[#120d20] to-[#0c0a14] p-3 flex items-center gap-3 hover:border-emerald-400/75 transition cursor-pointer"
                >
                  <ShopItemArtwork
                    id="feat_farm_pack"
                    name="Essenciais de Farm"
                    category="potions"
                    subLabel="Poção"
                    rarity="raro"
                    size="sm"
                    className="shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-400/50 text-emerald-300">
                      Conquistável Jogando · Ouro
                    </span>
                    <div className="font-display text-sm font-bold text-slate-50 mt-1">
                      Poções, Armas &amp; Forja
                    </div>
                    <div className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      Tudo para evoluir jogando no mundo aberto sem gastar nada.
                    </div>
                  </div>
                </button>

                {/* Destaque Premium / Cristais */}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setActiveCategory('dragons');
                  }}
                  className="text-left rounded-2xl border border-amber-400/50 bg-gradient-to-br from-[#2a1808] via-[#191026] to-[#0d0914] p-3 flex items-center gap-3 hover:border-amber-300 transition cursor-pointer shadow-[0_0_20px_rgba(245,158,11,0.12)]"
                >
                  <ShopItemArtwork
                    id="feat_premium_pack"
                    name="Essências & Dragões"
                    category="dragons"
                    subLabel="Essência"
                    rarity="lendario"
                    size="sm"
                    className="shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-sky-950/90 border border-sky-400/50 text-sky-300">
                      Especial · Cristais
                    </span>
                    <div className="font-display text-sm font-bold text-amber-100 mt-1">
                      Dragões, Relíquias &amp; Baús
                    </div>
                    <div className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      Conveniência, aceleração dracônica e baús de alta raridade.
                    </div>
                  </div>
                </button>
              </div>
            </section>

            {/* 6 Market Categories Bar — Touch-friendly horizontal scroll on mobile */}
            <div className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 lg:grid-cols-6 gap-2 pb-1">
              {MARKET_CATEGORY_META.map((cat) => {
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setActiveCategory(cat.id);
                    }}
                    className={`shrink-0 min-w-[132px] sm:min-w-0 min-h-[48px] rounded-xl px-3 py-2 border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-b from-amber-500/22 to-[#1A132C] border-amber-400/75 shadow-[0_0_16px_rgba(245,158,11,0.22)]'
                        : 'bg-[#262038] border-purple-500/20 hover:border-purple-400/45'
                    }`}
                  >
                    <div
                      className={`font-display text-xs sm:text-sm font-bold ${
                        isActive ? 'text-amber-200' : 'text-slate-200'
                      }`}
                    >
                      {cat.label}
                    </div>
                    <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                      {cat.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Magical Shelf Items Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categoryItems.map((item) => {
                const rarity = RARITY_META[item.rarity];
                const stockLeft = getRemainingStock(item);
                const alreadyUnlockedRecipe =
                  Boolean(item.unlocksRecipeId) &&
                  economy.unlockedRecipes.includes(item.unlocksRecipeId!);
                const canAffordOne =
                  item.currency === 'coins'
                    ? profile.coins >= item.price
                    : profile.crystals >= item.price;
                const statChips = item.effectSummary
                  .split('·')
                  .map((s) => s.trim())
                  .filter(Boolean);

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-[1.5px] transition-all duration-150 ${rarity.frameClass} ${rarity.glowClass}`}
                  >
                    <div className="h-full rounded-[14px] bg-gradient-to-b from-[#171128] via-[#120D20] to-[#0D0A18] p-3.5 flex flex-col justify-between gap-3">
                      <div className="space-y-2.5">
                        {/* Rich Custom Artwork Banner */}
                        <div className="relative">
                          <ShopItemArtwork
                            id={item.id}
                            name={item.name}
                            category={item.category}
                            subLabel={item.subLabel}
                            rarity={item.rarity}
                            size="md"
                          />
                          <span
                            className={`absolute top-2 left-2 text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/75 border border-white/15 ${rarity.textClass}`}
                          >
                            {rarity.label}
                          </span>
                          <span
                            className={`absolute top-2 right-2 text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                              item.currency === 'coins'
                                ? 'bg-emerald-950/85 border-emerald-400/45 text-emerald-300'
                                : 'bg-sky-950/85 border-sky-400/45 text-sky-300'
                            }`}
                          >
                            {item.currency === 'coins' ? 'Farm · Ouro' : 'Premium'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                          <span className="font-semibold uppercase tracking-wider">
                            {item.subLabel}
                          </span>
                          <span className="font-mono-num">
                            Estoque: {stockLeft}/{item.dailyStock}
                          </span>
                        </div>

                        <div>
                          <h3 className="font-display text-base font-bold text-slate-50 leading-snug">
                            {item.name}
                          </h3>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        {/* Highlighted Stat Chips */}
                        <div className="flex flex-wrap gap-1.5">
                          {statChips.map((chip, idx) => (
                            <span
                              key={`${item.id}_stat_${idx}`}
                              className="px-2 py-0.5 rounded-md bg-emerald-950/55 border border-emerald-500/30 text-[11px] font-bold text-emerald-300"
                            >
                              {chip}
                            </span>
                          ))}
                        </div>

                        {item.equipmentTemplateId &&
                          EQUIPMENT_TEMPLATE_MAP[item.equipmentTemplateId] && (
                            <div className="text-[11px] font-semibold text-amber-200/90">
                              {formatRecommendedHeroesLabel(
                                EQUIPMENT_TEMPLATE_MAP[item.equipmentTemplateId]
                              )}
                            </div>
                          )}
                      </div>

                      <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5 font-mono-num text-sm font-bold">
                          {item.currency === 'coins' ? (
                            <>
                              <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                              <span className="text-amber-200">
                                {item.price.toLocaleString('pt-BR')}
                              </span>
                            </>
                          ) : (
                            <>
                              <Gem className="w-4 h-4 text-sky-400 shrink-0" />
                              <span className="text-sky-200">
                                {item.price.toLocaleString('pt-BR')}
                              </span>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={busy || stockLeft <= 0 || alreadyUnlockedRecipe}
                          onClick={() => openBuyModal(item)}
                          className={`min-h-[42px] px-4 rounded-xl text-xs font-extrabold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            canAffordOne && stockLeft > 0 && !alreadyUnlockedRecipe
                              ? 'bg-amber-500 hover:bg-amber-400 text-[#0B0812] shadow-[0_4px_12px_rgba(245,158,11,0.28)]'
                              : 'bg-[#3A3259] border border-purple-500/30 text-slate-300'
                          }`}
                        >
                          {alreadyUnlockedRecipe
                            ? 'Obtida'
                            : stockLeft <= 0
                              ? 'Esgotado'
                              : 'Comprar'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Baús de Darkoria & Câmbio Real (inside Special or bottom shelf) */}
            <section className="pt-2 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-amber-200 flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-400" />
                  <span>Baús de Saque &amp; Câmbio da Loja</span>
                </h2>
                <span className="text-xs text-slate-400">
                  Baús adicionam equipamentos aleatórios diretamente ao Inventário
                </span>
              </div>

              {lastPulledChestItem && (
                <div
                  className={`rounded-2xl p-[1.5px] ${RARITY_META[lastPulledChestItem.rarity].frameClass} ${RARITY_META[lastPulledChestItem.rarity].glowClass}`}
                >
                  <div className="rounded-[14px] bg-gradient-to-r from-[#1D1433] via-[#161025] to-[#262038] p-4 flex flex-wrap items-center gap-4">
                    <ShopItemArtwork
                      id={`pulled_${lastPulledChestItem.instanceId}`}
                      name={lastPulledChestItem.name}
                      category={lastPulledChestItem.slot === 'weapon' ? 'weapons' : 'armor'}
                      rarity={lastPulledChestItem.rarity}
                      size="sm"
                      className="!w-20 !h-20 shrink-0"
                    />
                    <div className="flex-1 min-w-[160px]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] uppercase font-extrabold tracking-widest text-amber-300">
                          Novo Item Conquistado!
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-black/45 border border-white/10 ${RARITY_META[lastPulledChestItem.rarity].textClass}`}
                        >
                          {RARITY_META[lastPulledChestItem.rarity].label}
                        </span>
                      </div>
                      <div className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                        {lastPulledChestItem.name}
                      </div>
                      <div className="text-xs text-emerald-300 mt-0.5 font-semibold">
                        {formatEquipBonuses(lastPulledChestItem)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onGoToInventory();
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      Equipar no Inventário →
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl bg-[#262038] border border-amber-500/35 p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <ShopItemArtwork
                      id="chest_hunter_art"
                      name="Baú do Caçador"
                      category="chest_hunter"
                      rarity="raro"
                      size="md"
                    />
                    <div>
                      <span className="text-[10px] uppercase font-extrabold text-emerald-300">
                        Farm · Baú do Caçador
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-50 mt-0.5">
                        Equipamento Comum a Lendário
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Chance de armas e armaduras Incomuns, Raras, Épicas ou Lendárias.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || profile.coins < 220}
                    onClick={() => handleOpenChest('hunter')}
                    className="w-full min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Abrir por 220 Ouro</span>
                  </button>
                </div>

                <div className="rounded-2xl bg-[#140E26] border border-purple-500/45 p-4 flex flex-col justify-between gap-3 shadow-[0_0_20px_rgba(168,85,247,0.14)]">
                  <div className="space-y-2.5">
                    <ShopItemArtwork
                      id="chest_arcane_art"
                      name="Baú Arcano Supremo"
                      category="chest_arcane"
                      rarity="mitico"
                      size="md"
                    />
                    <div>
                      <span className="text-[10px] uppercase font-extrabold text-purple-300">
                        Premium · Baú Arcano Supremo
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-50 mt-0.5">
                        Raro, Épico, Lendário ou Mítico
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Garantia mínima Rara com chance real de equipamentos Lendários e Míticos.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || profile.crystals < 30}
                    onClick={() => handleOpenChest('arcane')}
                    className="w-full min-h-[42px] rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-45 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Gem className="w-4 h-4" />
                    <span>Abrir por 30 Cristais</span>
                  </button>
                </div>

                <div className="rounded-2xl bg-[#262038] border border-sky-500/35 p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <ShopItemArtwork
                      id="exchange_valdrik_art"
                      name="Casa de Câmbio de Valdrik"
                      category="exchange"
                      rarity="lendario"
                      size="md"
                    />
                    <div>
                      <span className="text-[10px] uppercase font-extrabold text-sky-300">
                        Casa de Câmbio de Valdrik
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-50 mt-0.5">
                        Converter Cristais em Ouro
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Troque cristais sobressalentes por ouro imediato para a Forja.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || profile.crystals < 10}
                      onClick={async () => {
                        if (busy) return;
                        setBusy(true);
                        try {
                          const ok = await onExchangeCrystalsForCoins(10, 260);
                          if (ok) {
                            audioEngine.playCoinPickup();
                            showNotice({ ok: true, message: 'Câmbio concluído: +260 Ouro!' });
                          } else {
                            audioEngine.playUiClick();
                            showNotice({ ok: false, message: 'Não foi possível concluir o câmbio.' });
                          }
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#372F57] hover:bg-[#251D42] disabled:opacity-45 border border-sky-500/35 text-sky-200 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      10 Cr → 260 Ouro
                    </button>
                    <button
                      type="button"
                      disabled={busy || profile.crystals < 25}
                      onClick={async () => {
                        if (busy) return;
                        setBusy(true);
                        try {
                          const ok = await onExchangeCrystalsForCoins(25, 700);
                          if (ok) {
                            audioEngine.playCoinPickup();
                            showNotice({ ok: true, message: 'Câmbio concluído: +700 Ouro!' });
                          } else {
                            audioEngine.playUiClick();
                            showNotice({ ok: false, message: 'Não foi possível concluir o câmbio.' });
                          }
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#372F57] hover:bg-[#251D42] disabled:opacity-45 border border-sky-500/35 text-sky-200 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      25 Cr → 700 Ouro
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: VENDER (EQUIPAMENTOS + MOCHILA COM PROTEÇÕES)           */}
        {/* ============================================================== */}
        {activeTab === 'sell' && (
          <div className="space-y-6">
            <div className="rounded-xl bg-[#2A2342] border border-amber-500/25 px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-amber-300">Proteção de Comércio:</strong> Itens equipados
                precisam ser desequipados primeiro. Itens únicos de missão, Ovos Ancestrais e
                Dragões nunca podem ser vendidos.
              </span>
              <span className="text-slate-400">
                Vendeu por engano? Use a aba <strong className="text-amber-200">Recompra</strong>.
              </span>
            </div>

            {/* Equipments to Sell */}
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-amber-200">
                Equipamentos no Inventário ({profile.inventory.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {profile.inventory.map((item) => {
                  const rarity = RARITY_META[item.rarity];
                  const isEq = equippedIds.has(item.instanceId);
                  const sellPrice = getEquipmentSellValue(item);
                  const blocked = isEq || Boolean(item.isQuestUnique);

                  return (
                    <div
                      key={item.instanceId}
                      className={`rounded-xl p-[1.5px] ${rarity.frameClass}`}
                    >
                      <div className="h-full rounded-[11px] bg-[#28213E] p-3.5 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className={`font-bold ${rarity.textClass}`}>
                              {rarity.label} · {item.subType ? SUBTYPE_LABELS[item.subType] : item.slot}
                            </span>
                            <span className="font-mono-num text-amber-300">Nv.{item.level}</span>
                          </div>
                          <div className="font-display text-sm font-bold text-white mt-1">
                            {item.name}
                          </div>
                          {item.enchantment && (
                            <div className="text-[11px] text-purple-300 mt-0.5">
                              ✦ {item.enchantment.label} +{item.enchantment.tier}
                            </div>
                          )}
                          <div className="text-[11px] text-emerald-300 mt-1">
                            {formatEquipBonuses(item)}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1 font-mono-num text-xs font-bold text-amber-300">
                            <Coins className="w-3.5 h-3.5" />+{sellPrice} Ouro
                          </span>

                          {blocked ? (
                            <span className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-slate-400 flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              {isEq ? 'Equipado (Desequipe)' : 'Item de Missão'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                audioEngine.playUiClick();
                                setSellEquipTarget(item);
                              }}
                              className="min-h-[34px] px-3.5 rounded-lg bg-red-950/70 hover:bg-red-900/80 border border-red-500/40 text-red-100 text-xs font-bold cursor-pointer"
                            >
                              Vender
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Bag Stackable Items to Sell */}
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-amber-200">
                Mochila (Poções, Materiais, Dragões e Especiais)
              </h2>
              {sellableBagEntries.length === 0 ? (
                <div className="rounded-xl bg-[#262038] border border-purple-500/20 p-6 text-center text-xs text-slate-400">
                  Nenhum item empilhável na mochila no momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {sellableBagEntries.map((entry) => {
                    const rarity = RARITY_META[entry.def.rarity];
                    const blocked = Boolean(entry.def.cannotSell);
                    return (
                      <div
                        key={entry.itemId}
                        className={`rounded-xl p-[1.5px] ${rarity.frameClass}`}
                      >
                        <div className="h-full rounded-[11px] bg-[#28213E] p-3.5 flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className={`font-bold ${rarity.textClass}`}>
                                {rarity.label} · {entry.def.subLabel}
                              </span>
                              <span className="font-mono-num text-amber-200 font-bold">
                                Qtd: x{entry.owned}
                              </span>
                            </div>
                            <div className="font-display text-sm font-bold text-white mt-1">
                              {entry.def.name}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1">
                              {entry.def.effectSummary}
                            </p>
                          </div>

                          <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1 font-mono-num text-xs font-bold text-amber-300">
                              <Coins className="w-3.5 h-3.5" />
                              {entry.def.sellPriceCoins} Ouro / un.
                            </span>

                            {blocked ? (
                              <span className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-slate-400 flex items-center gap-1">
                                <Lock className="w-3 h-3" /> Protegido
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  audioEngine.playUiClick();
                                  setSellBagTarget(entry);
                                  setSellBagQty(1);
                                }}
                                className="min-h-[34px] px-3.5 rounded-lg bg-red-950/70 hover:bg-red-900/80 border border-red-500/40 text-red-100 text-xs font-bold cursor-pointer"
                              >
                                Vender
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: RECOMPRA (BUYBACK)                                      */}
        {/* ============================================================== */}
        {activeTab === 'buyback' && (
          <section className="space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-amber-200">
                Recompra de Itens Vendidos Recentemente
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Valdrik guarda seus últimos 12 itens vendidos pelo mesmo valor em ouro recebido.
              </p>
            </div>

            {economy.buybackBuffer.length === 0 ? (
              <div className="rounded-2xl bg-[#262038] border border-purple-500/20 p-8 text-center text-sm text-slate-400">
                Nenhum item disponível para recompra no momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {economy.buybackBuffer.map((entry) => {
                  const rarity = RARITY_META[entry.rarity];
                  const canAfford = profile.coins >= entry.buybackPriceCoins;
                  return (
                    <div
                      key={entry.id}
                      className={`rounded-xl p-[1.5px] ${rarity.frameClass}`}
                    >
                      <div className="h-full rounded-[11px] bg-[#28213E] p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className={`font-bold ${rarity.textClass}`}>
                              {rarity.label} · {entry.kind === 'equipment' ? 'Equipamento' : 'Mochila'}
                            </span>
                            <span className="font-mono-num text-slate-400">x{entry.quantity}</span>
                          </div>
                          <div className="font-display text-sm font-bold text-white mt-1">
                            {entry.itemName}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            Vendido em {new Date(entry.soldAt).toLocaleTimeString('pt-BR')}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy || !canAfford}
                          onClick={() => handleBuybackClick(entry)}
                          className="w-full min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Recomprar por {entry.buybackPriceCoins} Ouro</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ============================================================== */}
        {/* TAB 4: FERREIRO & FORJA (TORIN)                                */}
        {/* ============================================================== */}
        {activeTab === 'forge' && (
          <div className="space-y-5">
            {/* Sub-tabs inside Blacksmith */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'craft', label: 'Fabricar Equipamentos', icon: Anvil },
                  { id: 'upgrade', label: 'Aprimorar Nível', icon: ArrowUpCircle },
                  { id: 'enchant', label: 'Encantar (Elemental)', icon: Wand2 },
                  { id: 'combine', label: 'Combinar Materiais', icon: RefreshCw },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = forgeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setForgeTab(t.id);
                    }}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-rose-600 to-amber-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.3)]'
                        : 'bg-[#151024] border border-purple-500/25 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* FORGE 1: CRAFT RECIPES */}
            {forgeTab === 'craft' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {BLACKSMITH_RECIPES.map((recipe) => {
                  const rarity = RARITY_META[recipe.rarity];
                  const tpl = EQUIPMENT_TEMPLATE_MAP[recipe.outputTemplateId];
                  const isLocked =
                    Boolean(recipe.requiresUnlock) &&
                    !economy.unlockedRecipes.includes(recipe.id);
                  const hasGold = profile.coins >= recipe.goldCost;
                  const hasEssence = profile.campaign.elementalEssence >= recipe.essenceCost;
                  const hasFrags =
                    (profile.campaign.ancestralFragments ?? 0) >= recipe.fragmentCost;
                  const hasMats = recipe.materials.every(
                    (m) => (economy.bag[m.itemId] ?? 0) >= m.qty
                  );
                  const hasSpace = profile.inventory.length < economy.maxEquipmentSlots;
                  const canCraft = !isLocked && hasGold && hasEssence && hasFrags && hasMats && hasSpace;

                  return (
                    <div
                      key={recipe.id}
                      className={`rounded-2xl p-[1.5px] ${rarity.frameClass} ${rarity.glowClass}`}
                    >
                      <div className="h-full rounded-[14px] bg-gradient-to-b from-[#1A1228] to-[#100C1C] p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-start gap-3">
                            <ShopItemArtwork
                              id={`forge_${recipe.id}`}
                              name={tpl ? tpl.name : recipe.name}
                              category={recipe.category === 'weapon' ? 'weapons' : 'armor'}
                              rarity={recipe.rarity}
                              size="sm"
                              className="shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={`font-bold uppercase ${rarity.textClass}`}>
                                  {rarity.label} · {recipe.category === 'weapon' ? 'Arma' : 'Armadura'}
                                </span>
                                {isLocked && (
                                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-bold flex items-center gap-1 shrink-0">
                                    <Lock className="w-3 h-3" /> Pergaminho
                                  </span>
                                )}
                              </div>

                              <h3 className="font-display text-base font-bold text-white mt-0.5 truncate">
                                {tpl ? tpl.name : recipe.name}
                              </h3>
                              {tpl && (
                                <div className="text-[11px] font-semibold text-amber-200/90 mt-0.5">
                                  {formatRecommendedHeroesLabel(tpl)}
                                </div>
                              )}
                              <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{recipe.description}</p>
                            </div>
                          </div>

                          {/* Requirements List */}
                          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                            <span
                              className={`px-2 py-1 rounded-md border font-mono-num ${
                                hasGold
                                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                                  : 'bg-red-950/50 border-red-500/30 text-red-300'
                              }`}
                            >
                              {recipe.goldCost} Ouro
                            </span>
                            {recipe.essenceCost > 0 && (
                              <span
                                className={`px-2 py-1 rounded-md border font-mono-num ${
                                  hasEssence
                                    ? 'bg-purple-500/10 border-purple-500/30 text-purple-200'
                                    : 'bg-red-950/50 border-red-500/30 text-red-300'
                                }`}
                              >
                                {recipe.essenceCost} Essências
                              </span>
                            )}
                            {recipe.fragmentCost > 0 && (
                              <span
                                className={`px-2 py-1 rounded-md border font-mono-num ${
                                  hasFrags
                                    ? 'bg-teal-500/10 border-teal-500/30 text-teal-200'
                                    : 'bg-red-950/50 border-red-500/30 text-red-300'
                                }`}
                              >
                                {recipe.fragmentCost} Frag. Ancestrais
                              </span>
                            )}
                            {recipe.materials.map((m) => {
                              const owned = economy.bag[m.itemId] ?? 0;
                              const ok = owned >= m.qty;
                              const matDef = MARKET_CATALOG_MAP[m.itemId];
                              const matName = matDef?.name ?? m.itemId;
                              return (
                                <span
                                  key={m.itemId}
                                  className={`inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-md border font-mono-num ${
                                    ok
                                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                      : 'bg-red-950/50 border-red-500/30 text-red-300'
                                  }`}
                                >
                                  <ShopItemArtwork
                                    id={`forge_mat_${recipe.id}_${m.itemId}`}
                                    name={matName}
                                    category={matDef?.category ?? 'materials'}
                                    subLabel={matDef?.subLabel}
                                    rarity={matDef?.rarity ?? 'comum'}
                                    size="xs"
                                    className="!w-5 !h-5 !rounded"
                                  />
                                  <span>
                                    {matName}: {owned}/{m.qty}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy || !canCraft}
                          onClick={() => handleCraftClick(recipe.id)}
                          className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 disabled:opacity-40 text-[#0B0812] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Anvil className="w-4 h-4" />
                          <span>
                            {isLocked
                              ? 'Adquira o Pergaminho em Itens Especiais'
                              : !hasSpace
                                ? 'Inventário Cheio'
                                : 'Forjar na Bigorna de Torin'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* FORGE 2: UPGRADE EQUIPMENT LEVEL */}
            {forgeTab === 'upgrade' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {profile.inventory.map((item) => {
                  const rarity = RARITY_META[item.rarity];
                  const isMaxLevel = item.level >= MAX_EQUIPMENT_LEVEL;
                  const cost = getEquipmentUpgradeCost(item);
                  const canAfford = profile.coins >= cost;
                  return (
                    <div
                      key={item.instanceId}
                      className={`rounded-xl p-[1.5px] ${rarity.frameClass}`}
                    >
                      <div className="h-full rounded-[11px] bg-[#28213E] p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className={`font-bold ${rarity.textClass}`}>{rarity.label}</span>
                            <span className="font-mono-num font-bold text-amber-300">
                              {isMaxLevel
                                ? `Nv.${item.level} (Máx)`
                                : `Nv.${item.level} → Nv.${item.level + 1}`}
                            </span>
                          </div>
                          <h3 className="font-display text-sm font-bold text-white mt-1">
                            {item.name}
                          </h3>
                          <div className="text-xs text-emerald-300 mt-1">
                            {formatEquipBonuses(item)}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            {isMaxLevel
                              ? `Equipamento no nível máximo de aprimoramento (${MAX_EQUIPMENT_LEVEL}).`
                              : 'Cada aprimoramento amplia +18% dos atributos base.'}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy || isMaxLevel || !canAfford}
                          onClick={() => handleUpgradeClick(item.instanceId)}
                          className="w-full min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#0B0812] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUpCircle className="w-4 h-4" />
                          <span>
                            {isMaxLevel
                              ? `Nível Máximo (${MAX_EQUIPMENT_LEVEL})`
                              : `Aprimorar (${cost.toLocaleString('pt-BR')} Ouro)`}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* FORGE 3: ENCHANT EQUIPMENT */}
            {forgeTab === 'enchant' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Equipment Picker */}
                <div className="lg:col-span-5 bg-[#262038] border border-purple-500/25 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-amber-200">
                      1. Escolha o Equipamento
                    </h3>
                    <span className="text-[11px] font-mono-num text-purple-300">
                      Pedras Rúnicas: {economy.bag['spc_enchant_stone'] ?? 0}
                    </span>
                  </div>
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {profile.inventory.map((item) => {
                      const rarity = RARITY_META[item.rarity];
                      const selected = enchantTargetItem?.instanceId === item.instanceId;
                      return (
                        <button
                          key={item.instanceId}
                          type="button"
                          onClick={() => {
                            audioEngine.playUiClick();
                            setSelectedEnchantItemId(item.instanceId);
                          }}
                          className={`w-full text-left rounded-xl p-3 border transition-all cursor-pointer ${
                            selected
                              ? 'bg-purple-500/15 border-amber-400/75'
                              : 'bg-[#30294D] border-white/10 hover:border-purple-400/40'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className={`font-bold ${rarity.textClass}`}>{item.name}</span>
                            <span className="font-mono-num text-amber-300">Nv.{item.level}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {item.enchantment
                              ? `Encantamento atual: ${item.enchantment.label} +${item.enchantment.tier}/5`
                              : 'Sem encantamento elemental'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Element Picker & Apply */}
                <div className="lg:col-span-7 bg-[#262038] border border-purple-500/25 rounded-2xl p-4 space-y-4">
                  <h3 className="font-display text-sm font-bold text-amber-200">
                    2. Escolha o Encantamento Elemental
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ENCHANTMENT_OPTIONS.map((opt) => {
                      const active = selectedElement === opt.element;
                      return (
                        <button
                          key={opt.element}
                          type="button"
                          onClick={() => {
                            audioEngine.playUiClick();
                            setSelectedElement(opt.element);
                          }}
                          className={`text-left rounded-xl p-3 border transition-all cursor-pointer ${
                            active
                              ? 'bg-white/10 border-amber-400'
                              : 'bg-[#30294D] border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className="font-display text-xs font-bold"
                              style={{ color: opt.accentColor }}
                            >
                              ✦ {opt.label}
                            </span>
                            <span className="text-[10px] font-mono-num text-slate-400">
                              +{Math.round(opt.bonusPerTierPct * 100)}%/grau
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-1">{opt.description}</p>
                        </button>
                      );
                    })}
                  </div>

                  {enchantTargetItem && (() => {
                    const opt = ENCHANTMENT_OPTIONS.find((o) => o.element === selectedElement)!;
                    const sameElement = enchantTargetItem.enchantment?.element === selectedElement;
                    const currTier = sameElement ? enchantTargetItem.enchantment!.tier : 0;
                    const nextTier = Math.min(5, currTier + 1);
                    const goldCost = Math.round(opt.baseGoldCost * (1 + currTier * 0.45));
                    const essenceCost = Math.round(opt.essenceCost * (1 + currTier * 0.35));
                    const stonesOwned = economy.bag['spc_enchant_stone'] ?? 0;
                    const maxed = currTier >= 5;
                    const canEnchant =
                      !maxed &&
                      profile.coins >= goldCost &&
                      profile.campaign.elementalEssence >= essenceCost &&
                      stonesOwned >= opt.stoneCost;

                    return (
                      <div className="rounded-xl bg-[#18122B] border border-amber-500/30 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-amber-100">
                            {enchantTargetItem.name} →{' '}
                            <span style={{ color: opt.accentColor }}>
                              {opt.label} +{nextTier}
                            </span>
                          </span>
                          <span className="font-mono-num text-slate-300">
                            {goldCost} Ouro · {essenceCost} Essências · {opt.stoneCost} Pedra Rúnica
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busy || !canEnchant}
                          onClick={handleEnchantClick}
                          className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-purple-600 to-amber-500 hover:brightness-110 disabled:opacity-40 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Wand2 className="w-4 h-4" />
                          <span>
                            {maxed
                              ? 'Grau Máximo (+5) Atingido'
                              : 'Imbuir Encantamento na Forja'}
                          </span>
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* FORGE 4: COMBINE MATERIALS */}
            {forgeTab === 'combine' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {MATERIAL_COMBINATIONS.map((comb) => {
                  const hasGold = profile.coins >= comb.goldCost;
                  const hasInputs = comb.inputs.every(
                    (inp) => (economy.bag[inp.itemId] ?? 0) >= inp.qty
                  );
                  const canCombine = hasGold && hasInputs;
                  return (
                    <div
                      key={comb.id}
                      className="rounded-2xl bg-[#28213E] border border-purple-500/35 p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <span className="text-[11px] font-bold uppercase text-purple-300">
                          Refino &amp; Fusão
                        </span>
                        <h3 className="font-display text-base font-bold text-white mt-1">
                          {comb.name}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">{comb.description}</p>

                        <div className="mt-3 space-y-1.5 text-xs">
                          {comb.inputs.map((inp) => {
                            const owned = economy.bag[inp.itemId] ?? 0;
                            const ok = owned >= inp.qty;
                            const label = MARKET_CATALOG_MAP[inp.itemId]?.name ?? inp.itemId;
                            return (
                              <div
                                key={inp.itemId}
                                className={`flex items-center justify-between font-mono-num ${
                                  ok ? 'text-emerald-300' : 'text-red-300'
                                }`}
                              >
                                <span>{label}</span>
                                <span>
                                  {owned}/{inp.qty}
                                </span>
                              </div>
                            );
                          })}
                          <div
                            className={`flex items-center justify-between font-mono-num ${
                              hasGold ? 'text-amber-300' : 'text-red-300'
                            }`}
                          >
                            <span>Taxa da Forja</span>
                            <span>{comb.goldCost} Ouro</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy || !canCombine}
                        onClick={() => handleCombineClick(comb.id)}
                        className="w-full min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#0B0812] text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed"
                      >
                        Combinar Materiais
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 5: HISTÓRICO DE TRANSAÇÕES                                 */}
        {/* ============================================================== */}
        {activeTab === 'history' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-amber-200">
                Livro de Registros da Loja ({economy.marketHistory.length})
              </h2>
              <span className="text-xs text-slate-400">
                Compras, vendas, recompras, forjas e recompensas diárias
              </span>
            </div>

            {economy.marketHistory.length === 0 ? (
              <div className="rounded-2xl bg-[#262038] border border-purple-500/20 p-8 text-center text-sm text-slate-400">
                Nenhuma transação registrada ainda.
              </div>
            ) : (
              <div className="space-y-2">
                {economy.marketHistory.map((tx) => {
                  const rarity = RARITY_META[tx.rarity] ?? RARITY_META.comum;
                  const kindLabel: Record<string, string> = {
                    buy: 'Compra',
                    sell: 'Venda',
                    buyback: 'Recompra',
                    craft: 'Forja',
                    upgrade: 'Aprimoramento',
                    enchant: 'Encantamento',
                    combine: 'Fusão',
                    daily: 'Bônus Diário',
                  };
                  const isGain = tx.kind === 'sell' || tx.kind === 'daily';
                  return (
                    <div
                      key={tx.id}
                      className="rounded-xl bg-[#28213E] border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-bold text-amber-200">
                          {kindLabel[tx.kind] ?? tx.kind}
                        </span>
                        <span className={`font-semibold ${rarity.textClass}`}>
                          {tx.itemName}
                          {tx.quantity > 1 ? ` ×${tx.quantity}` : ''}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(tx.timestamp).toLocaleString('pt-BR')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 font-mono-num font-bold">
                        <span className={isGain ? 'text-emerald-300' : 'text-amber-300'}>
                          {isGain ? '+' : '-'}
                          {tx.totalAmount.toLocaleString('pt-BR')}{' '}
                          {tx.currency === 'coins' ? 'Ouro' : 'Cristais'}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/30 text-slate-400">
                          {tx.serverVerified ? 'Servidor' : 'Local'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
          </>
        )}
      </main>

      {/* ============================================================== */}
      {/* MODAL 1: CONFIRMAÇÃO DE COMPRA COM QUANTIDADE                  */}
      {/* ============================================================== */}
      {buyModalItem && (() => {
        const rarity = RARITY_META[buyModalItem.rarity];
        const stockLeft = getRemainingStock(buyModalItem);
        const spaceLeft =
          buyModalItem.kind === 'equipment'
            ? Math.max(0, economy.maxEquipmentSlots - profile.inventory.length)
            : 50;
        const maxQty = Math.max(1, Math.min(stockLeft, spaceLeft, 20));
        const safeQty = Math.max(1, Math.min(maxQty, buyQty));
        const total = buyModalItem.price * safeQty;
        const playerBalance =
          buyModalItem.currency === 'coins' ? profile.coins : profile.crystals;
        const enoughFunds = playerBalance >= total;
        const enoughSpace =
          buyModalItem.kind !== 'equipment' ||
          profile.inventory.length + safeQty <= economy.maxEquipmentSlots;

        return (
          <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4">
            <div
              className={`w-full max-w-md rounded-2xl p-[1.5px] ${rarity.frameClass} ${rarity.glowClass}`}
            >
              <div className="rounded-[14px] bg-[#28213E] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className={`text-[11px] font-bold uppercase ${rarity.textClass}`}>
                      {rarity.label} · {buyModalItem.subLabel}
                    </span>
                    <h3 className="font-display text-lg font-bold text-white mt-0.5">
                      {buyModalItem.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBuyModalItem(null)}
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Fechar"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Enlarged Item Artwork */}
                <ShopItemArtwork
                  id={`modal_${buyModalItem.id}`}
                  name={buyModalItem.name}
                  category={buyModalItem.category}
                  subLabel={buyModalItem.subLabel}
                  rarity={buyModalItem.rarity}
                  size="lg"
                />

                <p className="text-xs text-slate-300 leading-relaxed">{buyModalItem.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {buyModalItem.effectSummary
                    .split('·')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((chip, idx) => (
                      <span
                        key={`modal_chip_${idx}`}
                        className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/35 text-xs font-bold text-emerald-300"
                      >
                        {chip}
                      </span>
                    ))}
                </div>

                {/* Quantity Selector */}
                <div className="flex items-center justify-between rounded-xl bg-[#352E54] border border-purple-500/25 px-3.5 py-2.5">
                  <span className="text-xs font-semibold text-slate-300">
                    Quantidade (Disp.: {stockLeft})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBuyQty(Math.max(1, safeQty - 1))}
                      className="w-9 h-9 rounded-lg bg-[#241C3D] hover:bg-[#312652] text-white font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <span className="w-8 text-center font-mono-num font-bold text-amber-200">
                      {safeQty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBuyQty(Math.min(maxQty, safeQty + 1))}
                      className="w-9 h-9 rounded-lg bg-[#241C3D] hover:bg-[#312652] text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Price & Before/After Balance Summary */}
                <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Valor Total</span>
                    <span className="font-mono-num font-bold text-base text-amber-200">
                      {total.toLocaleString('pt-BR')}{' '}
                      {buyModalItem.currency === 'coins' ? 'Ouro' : 'Cristais'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Saldo Antes</span>
                    <span className="font-mono-num font-semibold text-slate-200">
                      {playerBalance.toLocaleString('pt-BR')}{' '}
                      {buyModalItem.currency === 'coins' ? 'Ouro' : 'Cristais'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-1.5">
                    <span className="text-slate-300 font-semibold">Saldo Depois</span>
                    <span
                      className={`font-mono-num font-extrabold ${
                        enoughFunds ? 'text-emerald-300' : 'text-red-400'
                      }`}
                    >
                      {(playerBalance - total).toLocaleString('pt-BR')}{' '}
                      {buyModalItem.currency === 'coins' ? 'Ouro' : 'Cristais'}
                    </span>
                  </div>
                  {!enoughFunds && (
                    <p className="text-red-300 font-semibold pt-1">
                      Saldo insuficiente para completar esta compra.
                    </p>
                  )}
                  {!enoughSpace && (
                    <p className="text-red-300 font-semibold pt-1">
                      Sem espaço no inventário de equipamentos ({profile.inventory.length}/
                      {economy.maxEquipmentSlots}).
                    </p>
                  )}
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setBuyModalItem(null)}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#3D355E] hover:bg-[#2A2047] text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={busy || !enoughFunds || !enoughSpace || stockLeft <= 0}
                    onClick={handleConfirmBuy}
                    className="flex-1 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#0B0812] text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed"
                  >
                    {busy ? 'Confirmando...' : 'Confirmar Compra'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* MODAL 2: CONFIRMAÇÃO DE VENDA (EQUIPAMENTO)                    */}
      {/* ============================================================== */}
      {sellEquipTarget && (
        <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#28213E] border border-red-500/40 p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">Confirmar Venda</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Deseja vender{' '}
              <strong className={RARITY_META[sellEquipTarget.rarity].textClass}>
                {sellEquipTarget.name} (Nv.{sellEquipTarget.level})
              </strong>{' '}
              para Valdrik por{' '}
              <strong className="text-amber-300">
                +{getEquipmentSellValue(sellEquipTarget)} Ouro
              </strong>
              ? Ele ficará disponível temporariamente na aba Recompra.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setSellEquipTarget(null)}
                className="flex-1 min-h-[40px] rounded-xl bg-[#3D355E] text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmSellEquip}
                className="flex-1 min-h-[40px] rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-45 text-white text-xs font-extrabold cursor-pointer"
              >
                {busy ? 'Vendendo...' : 'Confirmar Venda'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: CONFIRMAÇÃO DE VENDA (MOCHILA COM QUANTIDADE)         */}
      {/* ============================================================== */}
      {sellBagTarget && (
        <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#28213E] border border-red-500/40 p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              Vender {sellBagTarget.def.name}
            </h3>
            <div className="flex items-center justify-between rounded-xl bg-[#352E54] border border-purple-500/25 px-3.5 py-2.5">
              <span className="text-xs text-slate-300">
                Quantidade (Possui: x{sellBagTarget.owned})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSellBagQty(Math.max(1, sellBagQty - 1))}
                  className="w-8 h-8 rounded-lg bg-[#241C3D] text-white font-bold cursor-pointer"
                >
                  −
                </button>
                <span className="w-8 text-center font-mono-num font-bold text-amber-200">
                  {sellBagQty}
                </span>
                <button
                  type="button"
                  onClick={() => setSellBagQty(Math.min(sellBagTarget.owned, sellBagQty + 1))}
                  className="w-8 h-8 rounded-lg bg-[#241C3D] text-white font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Você receberá</span>
              <span className="font-mono-num text-base font-bold text-amber-300">
                +{(sellBagTarget.def.sellPriceCoins * sellBagQty).toLocaleString('pt-BR')} Ouro
              </span>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setSellBagTarget(null)}
                className="flex-1 min-h-[40px] rounded-xl bg-[#3D355E] text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmSellBag}
                className="flex-1 min-h-[40px] rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-45 text-white text-xs font-extrabold cursor-pointer"
              >
                {busy ? 'Vendendo...' : 'Confirmar Venda'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: RECOMPENSAS DIÁRIAS (7 DIAS)                          */}
      {/* ============================================================== */}
      {dailyModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/84 flex items-center justify-center p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDailyModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-lg rounded-2xl bg-gradient-to-b from-[#1C112E] via-[#120B1F] to-[#0B0714] border-2 border-amber-400/65 shadow-[0_24px_60px_rgba(0,0,0,0.88),0_0_32px_rgba(245,158,11,0.16),inset_0_1px_0_rgba(253,230,138,0.28)] max-h-[90vh] flex flex-col overflow-hidden animate-darkoria-panel-in">
            {/* Ornate gold hairline accents */}
            <div
              className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/90 to-transparent"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-500/60 to-transparent"
              aria-hidden="true"
            />

            {/* Corner gold flourishes */}
            <span className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-amber-300/70 rounded-tl" aria-hidden="true" />
            <span className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-amber-300/70 rounded-tr" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-amber-400/50 rounded-bl" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-amber-400/50 rounded-br" aria-hidden="true" />

            {/* Close button top-right */}
            <button
              type="button"
              onClick={() => setDailyModalOpen(false)}
              className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full border border-amber-400/40 bg-[#1A102A]/90 text-amber-100/80 hover:text-white hover:border-amber-300 hover:bg-amber-500/20 flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Centered Crest Emblem & Header */}
            <div className="relative px-5 pt-5 pb-3 text-center border-b border-amber-500/25 bg-gradient-to-b from-amber-500/10 via-purple-900/15 to-transparent shrink-0">
              <div className="mx-auto mb-2.5 w-11 h-11 rounded-full bg-gradient-to-b from-amber-300/25 to-purple-950 border-2 border-amber-300/80 shadow-[0_0_20px_rgba(245,158,11,0.35),inset_0_1px_6px_rgba(253,230,138,0.35)] flex items-center justify-center">
                <Crown className="w-5 h-5 text-amber-200 drop-shadow-[0_2px_6px_rgba(245,158,11,0.65)]" />
              </div>
              <h3 className="font-display text-base sm:text-lg font-extrabold tracking-wide uppercase text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-200 to-amber-500 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] px-6">
                RECOMPENSAS DIÁRIAS DA LOJA
              </h3>
              <p className="mt-1 text-[11px] sm:text-xs text-slate-300/90 max-w-sm mx-auto leading-snug">
                Retorne todos os dias para acumular Ouro, Cristais, Essências e Núcleos de Chefe
              </p>
            </div>

            {/* Scrollable 2-column Day Cards */}
            <div className="px-4 sm:px-5 py-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-3">
                {DAILY_REWARD_SCHEDULE.map((tier) => {
                  const nextDay = (economy.dailyRewardStreak % DAILY_REWARD_SCHEDULE.length) + 1;
                  const isToday = canClaimDaily && tier.day === nextDay;
                  const isPast = tier.day <= economy.dailyRewardStreak && (!canClaimDaily || tier.day < nextDay);
                  const isFinalDay = tier.day === DAILY_REWARD_SCHEDULE.length;
                  const bonusName = tier.bonusBagItemId
                    ? MARKET_CATALOG_MAP[tier.bonusBagItemId]?.name
                    : null;

                  return (
                    <div
                      key={tier.day}
                      className={`relative rounded-xl p-3 border transition-all ${
                        isFinalDay ? 'col-span-2' : ''
                      } ${
                        isToday
                          ? 'bg-gradient-to-b from-amber-500/22 via-[#241634] to-[#160D24] border-2 border-amber-300 shadow-[0_0_22px_rgba(245,158,11,0.38),inset_0_1px_0_rgba(254,240,138,0.4)]'
                          : isPast
                            ? 'bg-gradient-to-b from-emerald-950/45 to-[#10161D]/85 border-emerald-500/45'
                            : isFinalDay
                              ? 'bg-gradient-to-r from-[#211234] via-[#1B102B] to-[#211234] border-amber-500/45'
                              : 'bg-gradient-to-b from-[#1A112A] to-[#110B1C] border-amber-500/20'
                      }`}
                    >
                      {/* Card Header */}
                      <div className="flex items-center justify-between gap-1.5 mb-2 pb-1.5 border-b border-white/10">
                        <span
                          className={`font-display text-xs sm:text-[13px] font-bold tracking-wide ${
                            isToday
                              ? 'text-amber-200'
                              : isPast
                                ? 'text-emerald-200'
                                : 'text-amber-100/90'
                          }`}
                        >
                          Dia {tier.day}
                        </span>
                        {isToday && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#120A1E] text-[9px] font-extrabold uppercase tracking-wider leading-none shadow-sm">
                            Hoje
                          </span>
                        )}
                        {isPast && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[9px] font-bold uppercase tracking-wider leading-none">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            <span>Resgatado</span>
                          </span>
                        )}
                      </div>

                      {/* Reward Lines with Icons */}
                      <div
                        className={`text-[11px] sm:text-xs ${
                          isFinalDay
                            ? 'grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1.5'
                            : 'space-y-1.5'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          <span className="font-mono-num text-amber-200 font-semibold">
                            +{tier.coins} Ouro
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Gem className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                          <span className="font-mono-num text-sky-200 font-semibold">
                            +{tier.crystals} Cristais
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                          <span className="font-mono-num text-purple-200 font-semibold">
                            +{tier.essences} Essências
                          </span>
                        </div>
                        {tier.fragments > 0 && (
                          <div className="flex items-center gap-1.5">
                            <Flame className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                            <span className="font-mono-num text-teal-200 font-semibold">
                              +{tier.fragments} Frag.
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Bonus Special Item */}
                      {bonusName && (
                        <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center gap-1.5 text-[10px] sm:text-[11px] text-emerald-300">
                          <Package className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate font-medium">
                            +{tier.bonusBagQty}× {bonusName}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="px-4 sm:px-5 pt-3 pb-4 border-t border-amber-500/25 bg-[#0E0819]/95 space-y-2.5 shrink-0">
              <button
                type="button"
                disabled={busy || !canClaimDaily}
                onClick={handleDailyClaim}
                className={`w-full min-h-[46px] rounded-xl font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed ${
                  canClaimDaily
                    ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:brightness-110 active:scale-[0.99] text-[#140B1F] border border-amber-200/80 shadow-[0_0_24px_rgba(245,158,11,0.42),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'bg-[#3A3259] border border-emerald-500/35 text-emerald-200/85 opacity-80'
                }`}
              >
                {canClaimDaily ? (
                  <>
                    <Crown className="w-4 h-4 shrink-0" />
                    <span>{busy ? 'Coletando...' : 'COLETAR RECOMPENSA'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="normal-case tracking-normal font-sans text-xs sm:text-sm font-bold">
                      Recompensa de hoje já resgatada — volte amanhã!
                    </span>
                  </>
                )}
              </button>

              {monetization.lastDailyDoubleDate !== today && (
                <button
                  type="button"
                  disabled={watchingAd}
                  onClick={async () => {
                    if (watchingAd) return;
                    setWatchingAd(true);
                    try {
                      const adRes = await watchRewardedAd('daily_double', today);
                      setMonetization(adRes.nextState);
                      if (adRes.ok && onGrantMonetizationRewards) {
                        const todayIdx = economy.dailyRewardStreak % DAILY_REWARD_SCHEDULE.length;
                        const tier = DAILY_REWARD_SCHEDULE[todayIdx];
                        await onGrantMonetizationRewards({
                          coins: tier.coins,
                          crystals: tier.crystals,
                        });
                      }
                      showNotice({ ok: adRes.ok, message: adRes.message, serverVerified: adRes.serverVerified });
                      if (adRes.ok) audioEngine.playChestOpen();
                    } finally {
                      setWatchingAd(false);
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-sky-400/45 bg-sky-950/45 hover:bg-sky-900/55 disabled:opacity-50 text-sky-100 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <PlayCircle className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>
                    {watchingAd
                      ? 'Exibindo vídeo de recompensa...'
                      : 'Assistir vídeo para dobrar a Recompensa Diária (Opcional)'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
