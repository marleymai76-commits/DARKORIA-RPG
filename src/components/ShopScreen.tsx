import { useMemo, useState } from 'react';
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
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Tag,
  Wand2,
  X,
} from 'lucide-react';
import {
  EQUIPMENT_TEMPLATE_MAP,
  formatRecommendedHeroesLabel,
  getEquipmentEffectiveBonuses,
  getEquipmentSellValue,
  getEquipmentUpgradeCost,
  RARITY_META,
  SUBTYPE_LABELS,
} from '../data/equipment';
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
import { normalizeEconomyState } from '../services/storage';
import {
  BuybackEntry,
  EnchantmentElement,
  EquipmentItem,
  MarketCategory,
  PlayerProfile,
} from '../types/game';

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
  onBuyChest: (tier: 'hunter' | 'arcane') => EquipmentItem | null;
  onExchangeCrystalsForCoins: (crystalsCost: number, coinsGain: number) => boolean;
  onUseBagItem?: (bagItemId: string) => { ok: boolean; message: string };
  onOpenBattlePass?: () => void;
  onGoToInventory: () => void;
  onBack: () => void;
}

type MarketTab = 'buy' | 'sell' | 'buyback' | 'forge' | 'history';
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
  onOpenBattlePass,
  onGoToInventory,
  onBack,
}: ShopScreenProps) {
  const economy = useMemo(() => normalizeEconomyState(profile.economy), [profile.economy]);
  const [activeTab, setActiveTab] = useState<MarketTab>('buy');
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
    () =>
      new Set(
        [profile.equipped.weapon, profile.equipped.armor, profile.equipped.relic].filter(Boolean)
      ),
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

  const handleOpenChest = (tier: 'hunter' | 'arcane') => {
    if (busy) return;
    if (profile.inventory.length >= economy.maxEquipmentSlots) {
      showNotice({
        ok: false,
        message: 'Inventário de equipamentos cheio! Venda itens antes de abrir baús.',
      });
      return;
    }
    const pulled = onBuyChest(tier);
    if (!pulled) {
      showNotice({ ok: false, message: 'Recursos insuficientes para abrir este baú.' });
      return;
    }
    audioEngine.playChestOpen();
    setLastPulledChestItem(pulled);
    showNotice({
      ok: true,
      message: `Baú aberto! Você recebeu ${pulled.name} (${RARITY_META[pulled.rarity].label}).`,
    });
  };

  const enchantTargetItem =
    profile.inventory.find((i) => i.instanceId === selectedEnchantItemId) ??
    profile.inventory[0] ??
    null;

  return (
    <div className="min-h-dvh w-full bg-[#09070F] text-slate-100 flex flex-col relative overflow-x-hidden">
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
                className="min-w-[42px] min-h-[42px] rounded-xl bg-[#1A142B] border border-amber-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400 cursor-pointer"
                aria-label="Voltar ao menu"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-amber-100 tracking-wide">
                  Mercado de Darkoria &amp; Forja Ancestral
                </h1>
                <p className="text-xs text-slate-400">
                  Comércio medieval sombrio, poções, essências dracônicas e forja do Mestre Torin
                </p>
              </div>
            </div>

            {/* 4 Currencies + Daily Reward + Inventory Shortcut */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161124] border border-amber-500/30 font-mono-num font-bold text-amber-200">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>{profile.coins.toLocaleString('pt-BR')}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161124] border border-sky-500/30 font-mono-num font-bold text-sky-200">
                <Gem className="w-3.5 h-3.5 text-sky-400" />
                <span>{profile.crystals.toLocaleString('pt-BR')}</span>
              </div>
              <div
                title="Essências Elementais"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161124] border border-purple-500/30 font-mono-num font-bold text-purple-200"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                <span>{profile.campaign.elementalEssence.toLocaleString('pt-BR')}</span>
              </div>
              <div
                title="Fragmentos Ancestrais"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161124] border border-teal-400/30 font-mono-num font-bold text-teal-200"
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
                    : 'bg-[#181228] border-purple-500/30 text-slate-300 hover:border-amber-400/50'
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
                className="min-h-[36px] px-3 rounded-lg bg-[#181228] border border-amber-500/30 hover:border-amber-400 text-amber-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Backpack className="w-3.5 h-3.5" />
                <span className="font-mono-num">
                  {profile.inventory.length}/{economy.maxEquipmentSlots}
                </span>
              </button>
            </div>
          </div>

          {/* NPC Banner (Valdrik Merchant or Torin Blacksmith) */}
          <div className="rounded-xl bg-[#130E22]/90 border border-amber-500/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                        : 'bg-[#1A142B] text-slate-300 hover:text-white border border-purple-500/25'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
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
                  onClick={() => {
                    const res = onUseBagItem(feedback.usableBagItemId!);
                    if (res.ok) audioEngine.playChestOpen();
                    else audioEngine.playUiClick();
                    showNotice(res);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-extrabold cursor-pointer whitespace-nowrap"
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
        {/* TAB 1: COMPRAR (6 CATEGORIAS + BAÚS + CÂMBIO)                  */}
        {/* ============================================================== */}
        {activeTab === 'buy' && (
          <div className="space-y-5">
            {/* 6 Market Categories Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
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
                    className={`rounded-xl px-3 py-2.5 border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-b from-amber-500/20 to-[#1A132C] border-amber-400/70 shadow-[0_0_16px_rgba(245,158,11,0.2)]'
                        : 'bg-[#120E1F] border-purple-500/20 hover:border-purple-400/45'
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

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-[1.5px] transition-all duration-150 ${rarity.frameClass} ${rarity.glowClass}`}
                  >
                    <div className="h-full rounded-[14px] bg-gradient-to-b from-[#171128] via-[#120D20] to-[#0D0A18] p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-bold uppercase tracking-wider ${rarity.textClass}`}>
                            {rarity.label} · {item.subLabel}
                          </span>
                          <span className="font-mono-num text-slate-400">
                            Estoque: {stockLeft}/{item.dailyStock}
                          </span>
                        </div>

                        <h3 className="font-display text-base font-bold text-slate-50 mt-1.5">
                          {item.name}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {item.description}
                        </p>

                        <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs font-semibold text-emerald-300">
                          {item.effectSummary}
                        </div>
                        {item.equipmentTemplateId &&
                          EQUIPMENT_TEMPLATE_MAP[item.equipmentTemplateId] && (
                            <div className="mt-1.5 text-[11px] font-semibold text-amber-200/90">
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
                              <Coins className="w-4 h-4 text-amber-400" />
                              <span className="text-amber-200">
                                {item.price.toLocaleString('pt-BR')}
                              </span>
                            </>
                          ) : (
                            <>
                              <Gem className="w-4 h-4 text-sky-400" />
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
                          className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            canAffordOne && stockLeft > 0 && !alreadyUnlockedRecipe
                              ? 'bg-amber-500 hover:bg-amber-400 text-[#0B0812]'
                              : 'bg-[#1D1730] border border-purple-500/30 text-slate-300'
                          }`}
                        >
                          {alreadyUnlockedRecipe
                            ? 'Receita Obtida'
                            : stockLeft <= 0
                              ? 'Esgotado Hoje'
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
                  <span>Baús de Saque &amp; Câmbio do Mercado</span>
                </h2>
                <span className="text-xs text-slate-400">
                  Baús adicionam equipamentos aleatórios diretamente ao Inventário
                </span>
              </div>

              {lastPulledChestItem && (
                <div
                  className={`rounded-2xl p-[1.5px] ${RARITY_META[lastPulledChestItem.rarity].frameClass}`}
                >
                  <div className="rounded-[14px] bg-[#161025] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] uppercase font-bold tracking-wider text-amber-300">
                        Último Item Obtido em Baú
                      </span>
                      <div className="font-display text-base font-bold text-white">
                        {lastPulledChestItem.name}{' '}
                        <span className={`text-xs ${RARITY_META[lastPulledChestItem.rarity].textClass}`}>
                          ({RARITY_META[lastPulledChestItem.rarity].label})
                        </span>
                      </div>
                      <div className="text-xs text-emerald-300 mt-0.5">
                        {formatEquipBonuses(lastPulledChestItem)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onGoToInventory();
                      }}
                      className="min-h-[38px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-bold cursor-pointer"
                    >
                      Equipar no Inventário →
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl bg-[#120E20] border border-amber-500/30 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <span className="text-[11px] uppercase font-bold text-amber-300">
                      Baú do Caçador
                    </span>
                    <h3 className="font-display text-base font-bold text-slate-50 mt-0.5">
                      Equipamento Comum a Lendário
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Chance de armas e armaduras Incomuns, Raras, Épicas ou Lendárias.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || profile.coins < 220}
                    onClick={() => handleOpenChest('hunter')}
                    className="w-full min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Abrir por 220 Ouro</span>
                  </button>
                </div>

                <div className="rounded-2xl bg-[#140E26] border border-purple-500/40 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <span className="text-[11px] uppercase font-bold text-purple-300">
                      Baú Arcano Supremo
                    </span>
                    <h3 className="font-display text-base font-bold text-slate-50 mt-0.5">
                      Raro, Épico, Lendário ou Mítico
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Garantia mínima Rara com chance real de equipamentos Lendários e Míticos.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || profile.crystals < 30}
                    onClick={() => handleOpenChest('arcane')}
                    className="w-full min-h-[40px] rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-45 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Gem className="w-4 h-4" />
                    <span>Abrir por 30 Cristais</span>
                  </button>
                </div>

                <div className="rounded-2xl bg-[#120E20] border border-sky-500/30 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <span className="text-[11px] uppercase font-bold text-sky-300">
                      Casa de Câmbio de Valdrik
                    </span>
                    <h3 className="font-display text-base font-bold text-slate-50 mt-0.5">
                      Converter Cristais em Ouro
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Troque cristais sobressalentes por ouro imediato para a Forja.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || profile.crystals < 10}
                      onClick={() => {
                        const ok = onExchangeCrystalsForCoins(10, 260);
                        if (ok) {
                          audioEngine.playCoinPickup();
                          showNotice({ ok: true, message: 'Câmbio concluído: +260 Ouro!' });
                        }
                      }}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#1B1530] hover:bg-[#251D42] disabled:opacity-45 border border-sky-500/35 text-sky-200 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      10 Cr → 260 Ouro
                    </button>
                    <button
                      type="button"
                      disabled={busy || profile.crystals < 25}
                      onClick={() => {
                        const ok = onExchangeCrystalsForCoins(25, 700);
                        if (ok) {
                          audioEngine.playCoinPickup();
                          showNotice({ ok: true, message: 'Câmbio concluído: +700 Ouro!' });
                        }
                      }}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#1B1530] hover:bg-[#251D42] disabled:opacity-45 border border-sky-500/35 text-sky-200 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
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
            <div className="rounded-xl bg-[#141024] border border-amber-500/25 px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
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
                      <div className="h-full rounded-[11px] bg-[#130E22] p-3.5 flex flex-col justify-between gap-3">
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
                <div className="rounded-xl bg-[#120E1F] border border-purple-500/20 p-6 text-center text-xs text-slate-400">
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
                        <div className="h-full rounded-[11px] bg-[#130E22] p-3.5 flex flex-col justify-between gap-3">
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
              <div className="rounded-2xl bg-[#120E1F] border border-purple-500/20 p-8 text-center text-sm text-slate-400">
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
                      <div className="h-full rounded-[11px] bg-[#130E22] p-4 flex flex-col justify-between gap-3">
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
                          <div className="flex items-center justify-between text-xs">
                            <span className={`font-bold uppercase ${rarity.textClass}`}>
                              {rarity.label} · {recipe.category === 'weapon' ? 'Arma' : 'Armadura'}
                            </span>
                            {isLocked && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-bold flex items-center gap-1">
                                <Lock className="w-3 h-3" /> Requer Pergaminho
                              </span>
                            )}
                          </div>

                          <h3 className="font-display text-base font-bold text-white mt-1">
                            {tpl ? tpl.name : recipe.name}
                          </h3>
                          {tpl && (
                            <div className="text-[11px] font-semibold text-amber-200/90 mt-0.5">
                              {formatRecommendedHeroesLabel(tpl)}
                            </div>
                          )}
                          <p className="text-xs text-slate-400 mt-0.5">{recipe.description}</p>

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
                              const matName = MARKET_CATALOG_MAP[m.itemId]?.name ?? m.itemId;
                              return (
                                <span
                                  key={m.itemId}
                                  className={`px-2 py-1 rounded-md border font-mono-num ${
                                    ok
                                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                      : 'bg-red-950/50 border-red-500/30 text-red-300'
                                  }`}
                                >
                                  {matName}: {owned}/{m.qty}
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
                  const cost = getEquipmentUpgradeCost(item);
                  const canAfford = profile.coins >= cost;
                  return (
                    <div
                      key={item.instanceId}
                      className={`rounded-xl p-[1.5px] ${rarity.frameClass}`}
                    >
                      <div className="h-full rounded-[11px] bg-[#130E22] p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className={`font-bold ${rarity.textClass}`}>{rarity.label}</span>
                            <span className="font-mono-num font-bold text-amber-300">
                              Nv.{item.level} → Nv.{item.level + 1}
                            </span>
                          </div>
                          <h3 className="font-display text-sm font-bold text-white mt-1">
                            {item.name}
                          </h3>
                          <div className="text-xs text-emerald-300 mt-1">
                            {formatEquipBonuses(item)}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            Cada aprimoramento amplia +18% dos atributos base.
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy || !canAfford}
                          onClick={() => handleUpgradeClick(item.instanceId)}
                          className="w-full min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#0B0812] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUpCircle className="w-4 h-4" />
                          <span>Aprimorar ({cost.toLocaleString('pt-BR')} Ouro)</span>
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
                <div className="lg:col-span-5 bg-[#120E20] border border-purple-500/25 rounded-2xl p-4 space-y-2.5">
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
                              : 'bg-[#171229] border-white/10 hover:border-purple-400/40'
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
                <div className="lg:col-span-7 bg-[#120E20] border border-purple-500/25 rounded-2xl p-4 space-y-4">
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
                              : 'bg-[#171229] border-white/10 hover:border-white/25'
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
                      className="rounded-2xl bg-[#130E22] border border-purple-500/35 p-4 flex flex-col justify-between gap-3"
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
                Livro de Registros do Mercado ({economy.marketHistory.length})
              </h2>
              <span className="text-xs text-slate-400">
                Compras, vendas, recompras, forjas e recompensas diárias
              </span>
            </div>

            {economy.marketHistory.length === 0 ? (
              <div className="rounded-2xl bg-[#120E1F] border border-purple-500/20 p-8 text-center text-sm text-slate-400">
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
                      className="rounded-xl bg-[#130E22] border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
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
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div
              className={`w-full max-w-md rounded-2xl p-[1.5px] ${rarity.frameClass} ${rarity.glowClass}`}
            >
              <div className="rounded-[14px] bg-[#130E22] p-5 space-y-4">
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
                    className="text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Fechar"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{buyModalItem.description}</p>
                <div className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-xs font-semibold text-emerald-300">
                  {buyModalItem.effectSummary}
                </div>

                {/* Quantity Selector */}
                <div className="flex items-center justify-between rounded-xl bg-[#1A142D] border border-purple-500/25 px-3.5 py-2.5">
                  <span className="text-xs font-semibold text-slate-300">
                    Quantidade (Disp.: {stockLeft})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBuyQty(Math.max(1, safeQty - 1))}
                      className="w-8 h-8 rounded-lg bg-[#241C3D] hover:bg-[#312652] text-white font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <span className="w-8 text-center font-mono-num font-bold text-amber-200">
                      {safeQty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBuyQty(Math.min(maxQty, safeQty + 1))}
                      className="w-8 h-8 rounded-lg bg-[#241C3D] hover:bg-[#312652] text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Price & Validation Summary */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Valor Total</span>
                    <span className="font-mono-num font-bold text-base text-amber-200">
                      {total.toLocaleString('pt-BR')}{' '}
                      {buyModalItem.currency === 'coins' ? 'Ouro' : 'Cristais'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Seu Saldo Atual</span>
                    <span
                      className={`font-mono-num font-bold ${
                        enoughFunds ? 'text-emerald-300' : 'text-red-400'
                      }`}
                    >
                      {playerBalance.toLocaleString('pt-BR')}{' '}
                      {buyModalItem.currency === 'coins' ? 'Ouro' : 'Cristais'}
                    </span>
                  </div>
                  {!enoughFunds && (
                    <p className="text-red-300 font-semibold">
                      Saldo insuficiente para completar esta compra.
                    </p>
                  )}
                  {!enoughSpace && (
                    <p className="text-red-300 font-semibold">
                      Sem espaço no inventário de equipamentos ({profile.inventory.length}/
                      {economy.maxEquipmentSlots}).
                    </p>
                  )}
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setBuyModalItem(null)}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#1E1733] hover:bg-[#2A2047] text-slate-200 text-xs font-bold cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#130E22] border border-red-500/40 p-5 space-y-4">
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
                className="flex-1 min-h-[40px] rounded-xl bg-[#1E1733] text-slate-200 text-xs font-bold cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#130E22] border border-red-500/40 p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              Vender {sellBagTarget.def.name}
            </h3>
            <div className="flex items-center justify-between rounded-xl bg-[#1A142D] border border-purple-500/25 px-3.5 py-2.5">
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
                className="flex-1 min-h-[40px] rounded-xl bg-[#1E1733] text-slate-200 text-xs font-bold cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[#130E22] border border-amber-400/50 p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-amber-100">
                  Recompensas Diárias do Mercado
                </h3>
                <p className="text-xs text-slate-400">
                  Retorne todos os dias para acumular Ouro, Cristais, Essências e Núcleos de Chefe
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDailyModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {DAILY_REWARD_SCHEDULE.map((tier) => {
                const nextDay = (economy.dailyRewardStreak % DAILY_REWARD_SCHEDULE.length) + 1;
                const isToday = canClaimDaily && tier.day === nextDay;
                const isPast = tier.day <= economy.dailyRewardStreak && (!canClaimDaily || tier.day < nextDay);
                const bonusName = tier.bonusBagItemId
                  ? MARKET_CATALOG_MAP[tier.bonusBagItemId]?.name
                  : null;
                return (
                  <div
                    key={tier.day}
                    className={`rounded-xl p-3 border text-xs space-y-1 ${
                      isToday
                        ? 'bg-amber-500/15 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                        : isPast
                          ? 'bg-emerald-950/30 border-emerald-500/35 opacity-80'
                          : 'bg-[#181229] border-white/10'
                    }`}
                  >
                    <div className="font-display font-bold text-amber-200">Dia {tier.day}</div>
                    <div className="font-mono-num text-amber-300">+{tier.coins} Ouro</div>
                    <div className="font-mono-num text-sky-300">+{tier.crystals} Cristais</div>
                    <div className="font-mono-num text-purple-300">+{tier.essences} Essências</div>
                    {tier.fragments > 0 && (
                      <div className="font-mono-num text-teal-300">+{tier.fragments} Frag.</div>
                    )}
                    {bonusName && (
                      <div className="text-[10px] text-emerald-300 pt-1">
                        +{tier.bonusBagQty}× {bonusName}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={busy || !canClaimDaily}
              onClick={handleDailyClaim}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-45 text-[#0B0812] text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed"
            >
              {canClaimDaily
                ? busy
                  ? 'Resgatando...'
                  : 'Resgatar Recompensa de Hoje'
                : 'Recompensa de hoje já resgatada — volte amanhã!'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
