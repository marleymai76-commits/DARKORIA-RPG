import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Gem,
  Gift,
  History,
  Lock,
  Package,
  ShieldCheck,
  Sparkles,
  Tag,
  Wand2,
  X,
} from 'lucide-react';
import { RARITY_META } from '../data/equipment';
import {
  ASTRAL_WORKSHOP_RECIPES,
  BASE_EQUIPMENT_SLOTS,
  createDefaultPremiumPlayerState,
  DEFAULT_DIAMOND_PACKS,
  DEFAULT_FREE_DIAMOND_CONFIG,
  DEFAULT_PREMIUM_CAMPAIGN,
  DEFAULT_PREMIUM_PRODUCTS,
  FREE_DIAMOND_MILESTONES,
  getFreeMilestoneProgress,
  getMaxEquipmentSlotsFromTier,
  getRelicSetProgress,
  PREMIUM_CATEGORY_TABS,
  RELIC_SETS,
  resolveEffectiveProductPrice,
} from '../data/premiumEconomy';
import { audioEngine } from '../services/audio';
import { formatDiamondsPtBr } from '../services/currencySync';
import {
  type DiamondPackOrderSummary,
  type FreeDiamondSummary,
  premiumEconomyApi,
  type PremiumProviderStatus,
} from '../services/premiumEconomyApi';
import type {
  AstralWorkshopRecipe,
  DiamondLedgerEntry,
  DiamondPackConfig,
  PlayerProfile,
  PremiumCampaignConfig,
  PremiumCategoryId,
  PremiumPlayerState,
  PremiumProductDefinition,
  PremiumTimedOffer,
} from '../types/game';
import { ShopItemArtwork } from './ShopItemArtwork';

export type DiamondMarketSectionTab =
  | 'vitrine'
  | 'oficina'
  | 'reliquias'
  | 'pacotes'
  | 'gratuitos'
  | 'historico';

interface DiamondMarketModalProps {
  open: boolean;
  profile: PlayerProfile;
  initialSection?: DiamondMarketSectionTab;
  initialCategory?: PremiumCategoryId;
  onSyncBalancesAndState: (payload: {
    crystals?: number;
    coins?: number;
    premiumEconomy?: PremiumPlayerState;
    maxEquipmentSlots?: number;
  }) => void;
  onClose: () => void;
  /** Embutido como aba Cristais dentro da Loja (sem overlay nem botão fechar). */
  embedded?: boolean;
}

function mapProductToArtworkCategory(product: PremiumProductDefinition) {
  switch (product.category) {
    case 'personagens':
      return 'hero_skin' as const;
    case 'armas_armaduras':
      return product.utilityType === 'weapon_skin' ? ('weapons' as const) : ('armor' as const);
    case 'montarias':
      return 'mount' as const;
    case 'efeitos':
      return 'vfx' as const;
    case 'conveniencia':
      return 'convenience' as const;
    case 'temporadas':
      return 'event_treasure' as const;
    default:
      return 'special' as const;
  }
}

function formatRemainingTime(ms: number): string {
  if (ms <= 0) return 'Expirada';
  const sec = Math.floor(ms / 1000);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d}d ${String(h).padStart(2, '0')}h`;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const ORIGIN_LABELS: Record<string, string> = {
  loja_premium: 'Loja de Cristais',
  oficina_astral: 'Oficina Astral',
  conveniencia: 'Conveniência',
  reliquia: 'Coleção de Relíquias',
  tesouro_evento: 'Tesouro dos Eventos',
  pacote_diamantes: 'Pacote de Diamantes',
  google_play: 'Google Play Billing',
  missao_diaria: 'Missão Diária',
  missao_semanal: 'Missão Semanal',
  conquista: 'Conquista',
  evento_mensal: 'Evento Mundial',
  desafio_chefe: 'Desafio de Chefe',
  marco_progresso: 'Marco de Progresso',
  combate: 'Recompensa de Partida',
  campanha: 'Campanha Narrativa',
  recompensa_diaria: 'Presença Diária',
  admin: 'Administração',
};

export const DiamondMarketModal: React.FC<DiamondMarketModalProps> = ({
  open,
  profile,
  initialSection = 'vitrine',
  initialCategory = 'destaques',
  onSyncBalancesAndState,
  onClose,
  embedded = false,
}) => {
  const [section, setSection] = useState<DiamondMarketSectionTab>(initialSection);
  const [category, setCategory] = useState<PremiumCategoryId>(initialCategory);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Authoritative market snapshot
  const [products, setProducts] = useState<PremiumProductDefinition[]>(DEFAULT_PREMIUM_PRODUCTS);
  const [activeOffers, setActiveOffers] = useState<PremiumTimedOffer[]>([]);
  const [packs, setPacks] = useState<DiamondPackConfig[]>(DEFAULT_DIAMOND_PACKS);
  const [campaign, setCampaign] = useState<PremiumCampaignConfig>(DEFAULT_PREMIUM_CAMPAIGN);
  const [providerStatus, setProviderStatus] = useState<PremiumProviderStatus>({
    googlePlayConfigured: false,
    externalPspConfigured: false,
    realCheckoutAvailable: false,
  });
  const [freeSummary, setFreeSummary] = useState<FreeDiamondSummary>({
    ...DEFAULT_FREE_DIAMOND_CONFIG,
    dailyUsed: profile.premiumEconomy?.freeEarnedToday ?? 0,
    weeklyUsed: profile.premiumEconomy?.freeEarnedWeek ?? 0,
    dailyRemaining: Math.max(
      0,
      DEFAULT_FREE_DIAMOND_CONFIG.dailyCap - (profile.premiumEconomy?.freeEarnedToday ?? 0)
    ),
    weeklyRemaining: Math.max(
      0,
      DEFAULT_FREE_DIAMOND_CONFIG.weeklyCap - (profile.premiumEconomy?.freeEarnedWeek ?? 0)
    ),
  });
  const [ledger, setLedger] = useState<DiamondLedgerEntry[]>([]);
  const [packOrders, setPackOrders] = useState<DiamondPackOrderSummary[]>([]);

  // Modals & toast
  const [confirmTarget, setConfirmTarget] = useState<{
    kind: 'product' | 'astral_recipe';
    id: string;
    name: string;
    subtitle: string;
    priceDiamonds: number;
    originalPriceDiamonds: number;
    rarity: PlayerProfile['inventory'][number]['rarity'];
    artCategory: ReturnType<typeof mapProductToArtworkCategory>;
  } | null>(null);
  const [shortfallInfo, setShortfallInfo] = useState<{
    itemName: string;
    required: number;
    missing: number;
  } | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [selectedTransmogEquipId, setSelectedTransmogEquipId] = useState<string>(
    profile.equipped.weapon ?? profile.inventory[0]?.instanceId ?? ''
  );

  const premiumState = useMemo(
    () => profile.premiumEconomy ?? createDefaultPremiumPlayerState(),
    [profile.premiumEconomy]
  );

  useEffect(() => {
    if (!open) return;
    setSection(initialSection);
    setCategory(initialCategory);
  }, [open, initialSection, initialCategory]);

  const loadSnapshot = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const snap = await premiumEconomyApi.fetchState(profile.playerId);
      if (snap?.ok) {
        setProducts(snap.products);
        setActiveOffers(snap.activeOffers);
        setPacks(snap.packs);
        setCampaign(snap.campaign);
        setProviderStatus(snap.providerStatus);
        setFreeSummary(snap.freeSummary);
        setLedger(snap.ledger);
        setPackOrders(snap.packOrders);
        setNowMs(snap.serverNowMs);
        onSyncBalancesAndState({
          crystals: snap.serverBalances.crystals,
          coins: snap.serverBalances.coins,
          premiumEconomy: snap.playerState,
          maxEquipmentSlots: getMaxEquipmentSlotsFromTier(snap.playerState.storageExpansionTier),
        });
      }
    } finally {
      setLoading(false);
    }
  }, [open, profile.playerId, onSyncBalancesAndState]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    if (!open || activeOffers.length === 0) return;
    const timer = window.setInterval(() => setNowMs((prev) => prev + 1000), 1000);
    return () => window.clearInterval(timer);
  }, [open, activeOffers.length]);

  const showFeedback = (ok: boolean, text: string) => {
    setToast({ ok, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5200);
  };

  const visibleProducts = useMemo(() => {
    if (category === 'destaques') {
      const offerIds = new Set(activeOffers.map((o) => o.productId));
      return products.filter((p) => p.featured || offerIds.has(p.id));
    }
    return products.filter((p) => p.category === category);
  }, [products, category, activeOffers]);

  if (!open) return null;

  const isOwnedProduct = (p: PremiumProductDefinition) => {
    if (p.utilityType === 'storage_expansion') {
      return premiumState.storageExpansionTier >= (p.maxPurchases ?? 4);
    }
    if (p.utilityType === 'loadout_preset_slot') {
      return premiumState.unlockedLoadoutPresets >= 5;
    }
    if (p.utilityType === 'auto_organize') {
      return premiumState.autoOrganizeUnlocked;
    }
    if (p.consumable) return false;
    return premiumState.ownedProductIds.includes(p.id);
  };

  const handleRequestPurchase = (product: PremiumProductDefinition) => {
    const resolved = resolveEffectiveProductPrice(product, activeOffers, nowMs);
    if (profile.crystals < resolved.priceDiamonds) {
      audioEngine.playUiClick();
      setShortfallInfo({
        itemName: product.name,
        required: resolved.priceDiamonds,
        missing: resolved.priceDiamonds - profile.crystals,
      });
      return;
    }
    setConfirmTarget({
      kind: 'product',
      id: product.id,
      name: product.name,
      subtitle: product.subtitle,
      priceDiamonds: resolved.priceDiamonds,
      originalPriceDiamonds: resolved.originalPriceDiamonds,
      rarity: product.rarity,
      artCategory: mapProductToArtworkCategory(product),
    });
  };

  const handleRequestAstralPurchase = (recipe: AstralWorkshopRecipe) => {
    if (profile.crystals < recipe.costDiamonds) {
      audioEngine.playUiClick();
      setShortfallInfo({
        itemName: recipe.name,
        required: recipe.costDiamonds,
        missing: recipe.costDiamonds - profile.crystals,
      });
      return;
    }
    setConfirmTarget({
      kind: 'astral_recipe',
      id: recipe.id,
      name: recipe.name,
      subtitle: recipe.description,
      priceDiamonds: recipe.costDiamonds,
      originalPriceDiamonds: recipe.costDiamonds,
      rarity: recipe.rarity,
      artCategory: 'vfx',
    });
  };

  const executeConfirmedPurchase = async () => {
    if (!confirmTarget || busy) return;
    setBusy(true);
    try {
      const res = await premiumEconomyApi.purchase({
        playerId: profile.playerId,
        kind: confirmTarget.kind,
        targetId: confirmTarget.id,
      });
      if (!res.ok) {
        if (res.error === 'insufficient_diamonds' && typeof res.missingDiamonds === 'number') {
          setConfirmTarget(null);
          setShortfallInfo({
            itemName: confirmTarget.name,
            required: res.requiredDiamonds ?? confirmTarget.priceDiamonds,
            missing: res.missingDiamonds,
          });
          return;
        }
        audioEngine.playUiClick();
        showFeedback(false, res.message ?? 'Não foi possível concluir a aquisição.');
        setConfirmTarget(null);
        return;
      }

      audioEngine.playChestOpen();
      if (res.ledgerEntry) {
        setLedger((prev) => [res.ledgerEntry!, ...prev].slice(0, 80));
      }
      onSyncBalancesAndState({
        crystals: res.serverBalances?.crystals,
        coins: res.serverBalances?.coins,
        premiumEconomy: res.playerState,
        maxEquipmentSlots: res.maxEquipmentSlots,
      });
      showFeedback(true, res.message ?? 'Aquisição confirmada!');
      setConfirmTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const handleEquipQuickCosmetic = async (product: PremiumProductDefinition) => {
    if (busy) return;
    setBusy(true);
    try {
      let slot: Parameters<typeof premiumEconomyApi.equipCosmetic>[0]['slot'] | null = null;
      if (product.utilityType === 'hero_skin') slot = 'hero_skin';
      else if (product.utilityType === 'weapon_skin') slot = 'weapon_skin';
      else if (product.utilityType === 'armor_skin') slot = 'armor_skin';
      else if (product.utilityType === 'mount_appearance') slot = 'mount';
      else if (product.utilityType === 'mount_saddle') slot = 'mount_saddle';
      else if (product.utilityType === 'mount_armor') slot = 'mount_armor';
      else if (product.utilityType === 'mount_flight_vfx') slot = 'mount_flight_vfx';
      else if (product.utilityType === 'mount_landing_vfx') slot = 'mount_landing_vfx';
      else if (product.utilityType === 'mount_rider_style') slot = 'mount_rider_style';
      else if (product.utilityType === 'skill_vfx') slot = 'skill_vfx';
      else if (product.utilityType === 'entrance_effect') slot = 'entrance_effect';
      else if (product.utilityType === 'emote') slot = 'emote';
      if (!slot) return;

      const res = await premiumEconomyApi.equipCosmetic({
        playerId: profile.playerId,
        slot,
        productId: product.id,
        heroId: product.heroId,
      });
      if (res.ok && res.playerState) {
        audioEngine.playUiClick();
        onSyncBalancesAndState({ premiumEconomy: res.playerState });
        showFeedback(true, `${product.name} equipado!`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClaimRelicMilestone = async (setId: string, requiredCount: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await premiumEconomyApi.claimRelicMilestone({
        playerId: profile.playerId,
        setId,
        requiredCount,
      });
      if (res.ok && res.playerState) {
        audioEngine.playChestOpen();
        onSyncBalancesAndState({ premiumEconomy: res.playerState });
        showFeedback(true, res.message ?? 'Marco de relíquia resgatado!');
      } else {
        showFeedback(false, 'Requisitos do marco ainda não atendidos.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClaimFreeMilestone = async (milestoneId: string, progress: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await premiumEconomyApi.claimFreeMilestone({
        playerId: profile.playerId,
        milestoneId,
        progress,
      });
      if (!res.ok) {
        audioEngine.playUiClick();
        showFeedback(false, res.message ?? 'Não foi possível resgatar diamantes gratuitos.');
        return;
      }
      audioEngine.playChestOpen();
      if (res.freeSummary) setFreeSummary(res.freeSummary);
      onSyncBalancesAndState({
        crystals: res.serverBalances?.crystals,
        premiumEconomy: res.playerState,
      });
      showFeedback(true, res.message ?? 'Diamantes gratuitos creditados!');
      void loadSnapshot();
    } finally {
      setBusy(false);
    }
  };

  const handleCheckoutPack = async (pack: DiamondPackConfig) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await premiumEconomyApi.checkoutDiamondPack({
        playerId: profile.playerId,
        packId: pack.id,
        provider: providerStatus.googlePlayConfigured ? 'google_play' : 'external_psp',
      });
      if (!res.ok) {
        audioEngine.playUiClick();
        showFeedback(
          false,
          res.message ??
            'Checkout real indisponível neste ambiente. Nenhum diamante foi creditado.'
        );
        return;
      }
      audioEngine.playUiClick();
      if (res.order) {
        setPackOrders((prev) => [res.order!, ...prev]);
      }
      showFeedback(
        true,
        res.message ?? 'Pedido registrado como pendente. Aguardando confirmação do pagamento.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleApplyTransmog = async (styleId: string | null) => {
    if (busy || !selectedTransmogEquipId) return;
    setBusy(true);
    try {
      const res = await premiumEconomyApi.applyTransmog({
        playerId: profile.playerId,
        instanceId: selectedTransmogEquipId,
        styleId,
      });
      if (res.ok && res.playerState) {
        audioEngine.playUiClick();
        onSyncBalancesAndState({ premiumEconomy: res.playerState });
        showFeedback(
          true,
          styleId ? 'Estilo visual aplicado ao equipamento!' : 'Estilo visual removido.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={
        embedded
          ? 'relative w-full'
          : 'fixed inset-0 z-[140] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4'
      }
      role={embedded ? undefined : 'dialog'}
      aria-modal={embedded ? undefined : true}
      aria-label="Cristais"
    >
      <div
        className={`relative w-full max-w-6xl ${embedded ? '' : 'max-h-[94vh]'} rounded-2xl border border-amber-500/40 bg-[#09070F] text-slate-100 shadow-[0_0_50px_rgba(212,175,55,0.22)] flex flex-col overflow-hidden`}
      >
        {/* TOP HEADER */}
        <header className="px-4 sm:px-6 py-3.5 border-b border-amber-500/20 bg-gradient-to-r from-[#161026] via-[#0F0B19] to-[#1A1309] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-400/25 via-cyan-500/15 to-amber-500/25 border border-sky-400/50 flex items-center justify-center shadow-[0_0_20px_rgba(56,189,248,0.35)] shrink-0">
              <Gem className="w-6 h-6 text-sky-300 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-lg sm:text-xl font-black tracking-wide text-amber-200 uppercase">
                  Cristais
                </h1>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Zero Pay-to-Win
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate">
                Personalização, Oficina Astral, Relíquias e Conveniência — poder de combate e dragões são conquistados jogando.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-[#13192B] border border-sky-400/45 flex items-center gap-2 shadow-[0_0_18px_rgba(56,189,248,0.2)]">
              <Gem className="w-4 h-4 text-sky-300 animate-pulse" />
              <span
                data-hud-diamonds=""
                className="font-display text-base font-black text-sky-200 tabular-nums"
              >
                {formatDiamondsPtBr(profile.crystals)}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 hidden sm:inline">
                Diamantes
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSection('pacotes')}
              className="min-h-[44px] px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-extrabold text-amber-200 cursor-pointer transition-colors"
            >
              + Pacotes
            </button>
            {!embedded && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Cristais"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            )}
          </div>
        </header>

        {/* ACTIVE CAMPAIGN BANNER */}
        {campaign.active && (
          <div
            className="px-4 sm:px-6 py-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              background: `linear-gradient(90deg, ${campaign.accentColor}22 0%, rgba(16,12,28,0.92) 65%)`,
            }}
          >
            <div className="flex items-center gap-2 font-semibold text-amber-100">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="font-bold">{campaign.title}:</span>
              <span className="text-slate-300">{campaign.subtitle}</span>
            </div>
            {activeOffers.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/45 text-[11px] font-bold text-rose-200 flex items-center gap-1">
                <Tag className="w-3 h-3" /> {activeOffers.length} oferta(s) ativa(s)
              </span>
            )}
          </div>
        )}

        {/* NAVIGATION TABS */}
        <nav className="px-4 sm:px-6 py-2.5 border-b border-white/10 bg-[#0D0A16] flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'vitrine', label: 'Vitrine', icon: Sparkles },
              { id: 'oficina', label: 'Oficina Astral', icon: Wand2 },
              { id: 'reliquias', label: 'Relíquias', icon: Crown },
              { id: 'pacotes', label: 'Pacotes de Diamantes', icon: Package },
              { id: 'gratuitos', label: 'Diamantes Gratuitos', icon: Gift },
              { id: 'historico', label: 'Histórico', icon: History },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setSection(id);
                }}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.22)]'
                    : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* TOAST */}
        {toast && (
          <div
            className={`mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              toast.ok
                ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-200'
                : 'bg-rose-950/70 border-rose-400/50 text-rose-200'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {loading && (
            <div className="text-center py-6 text-xs text-slate-400">
              Sincronizando Cristais com o servidor...
            </div>
          )}

          {/* ===================== VITRINE ===================== */}
          {section === 'vitrine' && (
            <>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {PREMIUM_CATEGORY_TABS.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        setCategory(cat.id);
                      }}
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-[#141022] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-white/10 bg-[#120E1F]/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>
                  {PREMIUM_CATEGORY_TABS.find((c) => c.id === category)?.description}
                </span>
                <span className="text-[11px] font-bold text-amber-300">
                  Capacidade de Inventário: {profile.inventory.length}/
                  {getMaxEquipmentSlotsFromTier(premiumState.storageExpansionTier)} espaços
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleProducts.map((product) => {
                  const owned = isOwnedProduct(product);
                  const { priceDiamonds, originalPriceDiamonds, activeOffer } =
                    resolveEffectiveProductPrice(product, activeOffers, nowMs);
                  const canAfford = profile.crystals >= priceDiamonds;
                  const rarityMeta = RARITY_META[product.rarity] ?? RARITY_META.epico;
                  const canEquipDirectly =
                    owned &&
                    !product.consumable &&
                    (product.utilityType === 'hero_skin' ||
                      product.utilityType === 'weapon_skin' ||
                      product.utilityType === 'armor_skin' ||
                      product.utilityType === 'mount_appearance' ||
                      product.utilityType === 'mount_saddle' ||
                      product.utilityType === 'mount_armor' ||
                      product.utilityType === 'mount_flight_vfx' ||
                      product.utilityType === 'mount_landing_vfx' ||
                      product.utilityType === 'mount_rider_style' ||
                      product.utilityType === 'skill_vfx' ||
                      product.utilityType === 'entrance_effect' ||
                      product.utilityType === 'emote');

                  const isCurrentlyEquipped =
                    (product.utilityType === 'hero_skin' &&
                      product.heroId &&
                      premiumState.equippedCosmetics.heroSkins[product.heroId] === product.id) ||
                    premiumState.equippedCosmetics.weaponSkinId === product.id ||
                    premiumState.equippedCosmetics.armorSkinId === product.id ||
                    premiumState.equippedCosmetics.mountId === product.id ||
                    premiumState.equippedCosmetics.mountSaddleId === product.id ||
                    premiumState.equippedCosmetics.mountArmorId === product.id ||
                    premiumState.equippedCosmetics.mountFlightVfxId === product.id ||
                    premiumState.equippedCosmetics.mountLandingVfxId === product.id ||
                    premiumState.equippedCosmetics.mountRiderStyleId === product.id ||
                    premiumState.equippedCosmetics.skillVfxId === product.id ||
                    premiumState.equippedCosmetics.entranceEffectId === product.id ||
                    premiumState.equippedCosmetics.emoteId === product.id;

                  return (
                    <article
                      key={product.id}
                      className="rounded-2xl border border-white/15 bg-gradient-to-b from-[#161126] to-[#0D0A16] p-4 flex flex-col gap-3 shadow-lg hover:border-amber-400/45 transition-all"
                    >
                      <div className="relative">
                        <ShopItemArtwork
                          id={product.id}
                          name={product.name}
                          category={mapProductToArtworkCategory(product)}
                          rarity={product.rarity}
                          size="lg"
                        />
                        <span
                          className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border bg-black/75"
                          style={{
                            color: rarityMeta.color,
                            borderColor: `${rarityMeta.color}66`,
                          }}
                        >
                          {rarityMeta.label}
                        </span>
                        {activeOffer && (
                          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-rose-600/90 text-white text-[10px] font-black flex items-center gap-1 shadow">
                            <Clock className="w-3 h-3" />
                            {formatRemainingTime(activeOffer.endAt - nowMs)}
                          </span>
                        )}
                        {product.eventTag && !activeOffer && (
                          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-bold">
                            {product.eventTag}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 space-y-1">
                        <h3 className="font-display text-sm font-black text-amber-100 leading-snug">
                          {product.name}
                        </h3>
                        <p className="text-xs text-sky-300/90 font-semibold">{product.subtitle}</p>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          {product.description}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Gem className="w-4 h-4 text-sky-300" />
                          <span className="font-display text-base font-black text-sky-200 tabular-nums">
                            {priceDiamonds.toLocaleString('pt-BR')}
                          </span>
                          {activeOffer && (
                            <span className="text-xs line-through text-slate-500 tabular-nums">
                              {originalPriceDiamonds}
                            </span>
                          )}
                        </div>

                        {owned ? (
                          canEquipDirectly ? (
                            <button
                              type="button"
                              disabled={busy || isCurrentlyEquipped}
                              onClick={() => void handleEquipQuickCosmetic(product)}
                              className={`min-h-[44px] px-4 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                                isCurrentlyEquipped
                                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 cursor-default'
                                  : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/50 text-sky-100'
                              }`}
                            >
                              {isCurrentlyEquipped ? 'Equipado ✓' : 'Equipar'}
                            </button>
                          ) : (
                            <span className="min-h-[44px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-4 h-4" /> Adquirido
                            </span>
                          )
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRequestPurchase(product)}
                            className={`min-h-[44px] px-4 rounded-xl text-xs font-black cursor-pointer transition-all ${
                              canAfford
                                ? 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-[#0B0812] shadow-[0_0_16px_rgba(245,158,11,0.3)]'
                                : 'bg-slate-800/90 hover:bg-slate-700 border border-sky-400/35 text-sky-200'
                            }`}
                          >
                            {canAfford ? 'Adquirir' : 'Ver Saldo'}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}

          {/* ===================== OFICINA ASTRAL ===================== */}
          {section === 'oficina' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-purple-400/35 bg-[#151028] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-black text-purple-200">
                    Oficina Astral — Criação & Personalização Visual
                  </h2>
                  <p className="text-xs text-slate-300">
                    Desbloqueie acabamentos estéticos sem impacto em dano/vida e aplique diretamente em qualquer equipamento do seu inventário.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="px-3 py-1.5 rounded-lg bg-purple-500/20 border border-purple-400/40 text-purple-200">
                    Pó Estelar Cosmético: {premiumState.cosmeticDust}
                  </span>
                  <span className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200">
                    Ampulhetas: {premiumState.astralCooldownAccelCharges}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {ASTRAL_WORKSHOP_RECIPES.map((recipe) => {
                  const unlocked =
                    recipe.kind === 'transmog_style' &&
                    premiumState.unlockedTransmogStyles.includes(recipe.id);
                  return (
                    <div
                      key={recipe.id}
                      className="rounded-2xl border border-white/15 bg-[#120E1F] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border"
                            style={{
                              color: recipe.styleColor ?? '#C084FC',
                              borderColor: `${recipe.styleColor ?? '#C084FC'}55`,
                              backgroundColor: `${recipe.styleColor ?? '#C084FC'}18`,
                            }}
                          >
                            {recipe.kind === 'transmog_style'
                              ? 'Estilo Visual'
                              : recipe.kind === 'cosmetic_bundle'
                                ? 'Material Cosmético'
                                : 'Conveniência'}
                          </span>
                          <span className="flex items-center gap-1 text-xs font-black text-sky-200">
                            <Gem className="w-3.5 h-3.5 text-sky-300" />
                            {recipe.costDiamonds}
                          </span>
                        </div>
                        <h3 className="font-display text-sm font-black text-white">{recipe.name}</h3>
                        <p className="text-xs text-slate-400">{recipe.description}</p>
                      </div>

                      {unlocked ? (
                        <span className="min-h-[44px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" /> Estilo Liberado
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRequestAstralPurchase(recipe)}
                          className="min-h-[44px] w-full rounded-xl bg-purple-600/80 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          Forjar por {recipe.costDiamonds} Diamantes
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* APPLY TRANSMOG TO OWNED EQUIPMENT */}
              <div className="rounded-2xl border border-amber-400/30 bg-[#120E1E] p-4 space-y-3">
                <h3 className="font-display text-sm font-black text-amber-200">
                  Aplicar Estilo Visual em Equipamento do Inventário
                </h3>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={selectedTransmogEquipId}
                    onChange={(e) => setSelectedTransmogEquipId(e.target.value)}
                    className="min-h-[44px] flex-1 min-w-[220px] rounded-xl bg-[#09070F] border border-white/20 px-3 text-xs text-slate-100"
                  >
                    {profile.inventory.map((eq) => (
                      <option key={eq.instanceId} value={eq.instanceId}>
                        {eq.name} (Nv.{eq.level})
                        {premiumState.equipmentVisualStyles[eq.instanceId]
                          ? ` — [${premiumState.equipmentVisualStyles[eq.instanceId].styleName}]`
                          : ''}
                      </option>
                    ))}
                  </select>
                  {ASTRAL_WORKSHOP_RECIPES.filter((r) => r.kind === 'transmog_style').map((r) => {
                    const has = premiumState.unlockedTransmogStyles.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={!has || busy || !selectedTransmogEquipId}
                        onClick={() => void handleApplyTransmog(r.id)}
                        className="min-h-[44px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-40"
                        style={{
                          borderColor: `${r.styleColor ?? '#D4AF37'}88`,
                          color: r.styleColor ?? '#D4AF37',
                          backgroundColor: `${r.styleColor ?? '#D4AF37'}18`,
                        }}
                      >
                        Aplicar {r.styleTag}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={busy || !selectedTransmogEquipId}
                    onClick={() => void handleApplyTransmog(null)}
                    className="min-h-[44px] px-3 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    Restaurar Visual Original
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ===================== COLEÇÃO DE RELÍQUIAS ===================== */}
          {section === 'reliquias' && (
            <div className="space-y-4">
              {RELIC_SETS.map((setDef) => {
                const prog = getRelicSetProgress(setDef, premiumState.ownedRelicIds);
                return (
                  <div
                    key={setDef.id}
                    className="rounded-2xl border border-white/15 bg-[#120E1F] p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-black text-amber-200">
                          {setDef.name}
                        </h3>
                        <p className="text-xs text-slate-400">{setDef.subtitle}</p>
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs font-extrabold text-amber-200">
                        {prog.ownedCount} / {prog.totalCount} Peças
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {setDef.pieceIds.map((pid) => {
                        const item = products.find((p) => p.id === pid);
                        if (!item) return null;
                        const owned = premiumState.ownedRelicIds.includes(pid);
                        return (
                          <div
                            key={pid}
                            className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
                              owned
                                ? 'bg-emerald-950/25 border-emerald-400/40'
                                : 'bg-[#0B0814] border-white/10'
                            }`}
                          >
                            <div>
                              <div className="text-xs font-extrabold text-amber-100">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {item.subtitle}
                              </div>
                            </div>
                            {owned ? (
                              <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Na coleção
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRequestPurchase(item)}
                                className="min-h-[44px] w-full rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-extrabold text-amber-200 cursor-pointer flex items-center justify-center gap-1.5"
                              >
                                <Gem className="w-3.5 h-3.5 text-sky-300" />
                                {item.priceDiamonds}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2 border-t border-white/10">
                      {setDef.milestones.map((m) => {
                        const key = `${setDef.id}:${m.requiredCount}`;
                        const claimed = premiumState.claimedRelicMilestones.includes(key);
                        const ready = prog.ownedCount >= m.requiredCount && !claimed;
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={!ready || busy}
                            onClick={() => void handleClaimRelicMilestone(setDef.id, m.requiredCount)}
                            className={`min-h-[44px] px-4 rounded-xl border text-xs font-extrabold cursor-pointer ${
                              claimed
                                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 cursor-default'
                                : ready
                                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-[#0B0812] border-amber-300 shadow'
                                  : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {claimed ? `${m.label} ✓` : ready ? `Resgatar: ${m.label}` : m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ===================== PACOTES DE DIAMANTES ===================== */}
          {section === 'pacotes' && (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  providerStatus.realCheckoutAvailable
                    ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                    : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {providerStatus.realCheckoutAvailable ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    {providerStatus.realCheckoutAvailable
                      ? 'Checkout real habilitado. Os diamantes só são creditados após confirmação oficial do pagamento.'
                      : 'Modo transparente: Google Play Billing / Gateway de pagamento real ainda não ativo neste ambiente Web. Nenhuma compra real é cobrada nem simulada.'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {packs.map((pack) => {
                  const promoMult =
                    pack.promoMultiplierPct > 0 ? 1 + pack.promoMultiplierPct / 100 : 1;
                  const totalDiamonds = Math.round(
                    (pack.baseDiamonds + pack.bonusDiamonds) * promoMult
                  );
                  return (
                    <div
                      key={pack.id}
                      className="rounded-2xl border border-amber-500/30 bg-gradient-to-b from-[#17122A] to-[#0D0A16] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-sky-200">
                            {pack.tier}
                          </span>
                          {pack.badge && (
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200">
                              {pack.badge}
                            </span>
                          )}
                        </div>
                        <ShopItemArtwork
                          id={pack.id}
                          name={pack.name}
                          category="crystal_pack"
                          rarity={pack.rarity}
                          size="md"
                        />
                        <h3 className="font-display text-base font-black text-amber-100">
                          {pack.name}
                        </h3>
                        <p className="text-xs text-slate-400">{pack.subtitle}</p>
                        <div className="rounded-xl bg-[#09070F] border border-sky-500/25 px-3 py-2 flex items-center justify-between">
                          <span className="text-xs text-slate-300">Recebe após confirmação:</span>
                          <span className="font-display text-sm font-black text-sky-200 flex items-center gap-1">
                            <Gem className="w-4 h-4 text-sky-300" />
                            {totalDiamonds.toLocaleString('pt-BR')}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCheckoutPack(pack)}
                        className="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 text-[#051018] text-xs font-black cursor-pointer flex items-center justify-center gap-2"
                      >
                        <span>Em breve</span>
                        <span>•</span>
                        <span>
                          {providerStatus.realCheckoutAvailable
                            ? 'Ir para Pagamento'
                            : 'Checkout Indisponível na Web'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {packOrders.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#120E1F] p-4 space-y-2">
                  <h4 className="font-display text-xs font-black uppercase tracking-wider text-slate-300">
                    Pedidos de Pacotes Registrados
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {packOrders.slice(0, 6).map((o) => (
                      <div
                        key={o.orderId}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-black/30 border border-white/5"
                      >
                        <span className="font-bold text-slate-200">
                          {o.orderId} ({o.diamondsToGrant.toLocaleString('pt-BR')} diamantes)
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/10 font-bold uppercase text-[10px]">
                          {o.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================== DIAMANTES GRATUITOS ===================== */}
          {section === 'gratuitos' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <h2 className="font-display text-base font-black text-emerald-200">
                    Fonte Equilibrada de Diamantes Gratuitos
                  </h2>
                  <p className="text-slate-300">
                    Conquiste diamantes jogando missões, chefes, eventos e campanha — com teto anti-inflação configurado pelo servidor.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 font-bold">
                  <span className="px-3 py-1.5 rounded-lg bg-black/40 border border-emerald-400/30 text-emerald-200">
                    Hoje: {freeSummary.dailyUsed} / {freeSummary.dailyCap}
                  </span>
                  <span className="px-3 py-1.5 rounded-lg bg-black/40 border border-sky-400/30 text-sky-200">
                    Semana: {freeSummary.weeklyUsed} / {freeSummary.weeklyCap}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {FREE_DIAMOND_MILESTONES.map((m) => {
                  const prog = getFreeMilestoneProgress(profile, m);
                  const claimed = premiumState.claimedFreeMilestoneIds.includes(m.id);
                  const reached = prog >= m.target;
                  const pct = Math.min(100, Math.round((prog / Math.max(1, m.target)) * 100));
                  const effectiveReward = Math.round(
                    m.rewardDiamonds * (freeSummary.eventBonusMultiplier || 1)
                  );
                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-white/15 bg-[#120E1F] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-amber-100">{m.title}</span>
                          <span className="px-2.5 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-xs font-black text-sky-200 flex items-center gap-1">
                            <Gem className="w-3.5 h-3.5 text-sky-300" />+{effectiveReward}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">{m.description}</p>
                        <div className="pt-1">
                          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                            <span>Progresso</span>
                            <span className="tabular-nums">
                              {Math.min(prog, m.target)} / {m.target}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-black/60 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={claimed || !reached || busy}
                        onClick={() => void handleClaimFreeMilestone(m.id, prog)}
                        className={`min-h-[44px] w-full rounded-xl text-xs font-extrabold cursor-pointer ${
                          claimed
                            ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 cursor-default'
                            : reached
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-[#05140E]'
                              : 'bg-white/5 border border-white/10 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {claimed
                          ? 'Recompensa Resgatada ✓'
                          : reached
                            ? `Resgatar +${effectiveReward} Diamantes`
                            : 'Continue Jogando'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== HISTÓRICO ===================== */}
          {section === 'historico' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-[#120E1F] px-4 py-3 text-xs text-slate-300 flex items-center justify-between">
                <span>Registro imutável de entradas, saídas e compras confirmadas pelo servidor.</span>
                <span className="font-bold text-sky-300">{ledger.length} movimentações</span>
              </div>
              {ledger.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-400">
                  Nenhuma movimentação registrada ainda nesta sessão.
                </div>
              ) : (
                <div className="space-y-2">
                  {ledger.map((entry) => {
                    const isOut = entry.type === 'spend';
                    return (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-white/10 bg-[#120E1F] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-extrabold text-slate-100">
                            {entry.itemName ?? ORIGIN_LABELS[entry.origin] ?? entry.origin}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {ORIGIN_LABELS[entry.origin] ?? entry.origin} •{' '}
                            {new Date(entry.timestamp).toLocaleString('pt-BR')} • Status:{' '}
                            <span className="uppercase font-bold">{entry.status}</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div
                            className={`font-display text-sm font-black tabular-nums ${
                              entry.status === 'pending'
                                ? 'text-amber-300'
                                : isOut
                                  ? 'text-rose-300'
                                  : 'text-emerald-300'
                            }`}
                          >
                            {isOut ? '-' : '+'}
                            {entry.amount.toLocaleString('pt-BR')} ◆
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            Saldo: {entry.balanceBefore.toLocaleString('pt-BR')} →{' '}
                            {entry.balanceAfter.toLocaleString('pt-BR')}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* CONFIRMATION MODAL */}
        {confirmTarget && (
          <div className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-[#130E22] p-5 space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <ShopItemArtwork
                  id={confirmTarget.id}
                  name={confirmTarget.name}
                  category={confirmTarget.artCategory}
                  rarity={confirmTarget.rarity}
                  size="sm"
                />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Confirmar Aquisição
                  </div>
                  <h3 className="font-display text-base font-black text-white">
                    {confirmTarget.name}
                  </h3>
                  <p className="text-xs text-slate-400">{confirmTarget.subtitle}</p>
                </div>
              </div>

              <div className="rounded-xl bg-[#09070F] border border-white/10 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Preço:</span>
                  <span className="font-black text-sky-200">
                    {confirmTarget.priceDiamonds.toLocaleString('pt-BR')} Diamantes
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Seu saldo atual:</span>
                  <span className="font-bold text-slate-200">
                    {profile.crystals.toLocaleString('pt-BR')} Diamantes
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-white/10">
                  <span className="text-slate-400">Saldo após a compra:</span>
                  <span className="font-black text-emerald-300">
                    {(profile.crystals - confirmTarget.priceDiamonds).toLocaleString('pt-BR')}{' '}
                    Diamantes
                  </span>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmTarget(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void executeConfirmedPurchase()}
                  className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-[#0B0812] text-xs font-black cursor-pointer"
                >
                  {busy ? 'Processando...' : 'Confirmar Compra'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* INSUFFICIENT BALANCE SHORTFALL MODAL */}
        {shortfallInfo && (
          <div className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-sky-400/45 bg-[#110D1F] p-5 space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/50 flex items-center justify-center">
                  <Flame className="w-5 h-5 text-sky-300" />
                </div>
                <div>
                  <h3 className="font-display text-base font-black text-white">
                    Diamantes Insuficientes
                  </h3>
                  <p className="text-xs text-slate-300">
                    Para adquirir <strong className="text-amber-200">{shortfallInfo.itemName}</strong>, faltam{' '}
                    <strong className="text-sky-300">
                      {shortfallInfo.missing.toLocaleString('pt-BR')} diamantes
                    </strong>
                    .
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShortfallInfo(null);
                    setSection('gratuitos');
                  }}
                  className="min-h-[44px] flex-1 rounded-xl border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-extrabold text-emerald-200 cursor-pointer"
                >
                  Ganhar Grátis Jogando
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShortfallInfo(null);
                    setSection('pacotes');
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#041018] text-xs font-black cursor-pointer"
                >
                  Ver Pacotes de Diamantes
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShortfallInfo(null)}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-white/5 text-xs font-bold text-slate-400 cursor-pointer"
              >
                Voltar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
