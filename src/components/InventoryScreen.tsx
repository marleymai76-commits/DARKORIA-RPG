import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  ArrowUpDown,
  Backpack,
  Check,
  Coins,
  Crown,
  Flame,
  Gem,
  Layers,
  Shield,
  Sparkles,
  Sword,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import { DRAGON_EGGS } from '../data/dragons';
import {
  computeEquipmentStatDelta,
  EQUIPMENT_SLOT_META,
  EQUIPMENT_SLOT_ORDER,
  formatEquipmentBonuses,
  formatRecommendedHeroesLabel,
  getDismantleDuplicateLv1Candidates,
  getEquipmentAscendCost,
  getEquipmentDismantleValue,
  getEquipmentUpgradeCost,
  isItemCompatibleWithSlot,
  MAX_EQUIPMENT_LEVEL,
  RARITY_META,
  resolveDefaultTargetSlot,
  SUBTYPE_LABELS,
} from '../data/equipment';
import { HERO_MAP } from '../data/heroes';
import { MARKET_CATALOG_MAP } from '../data/market';
import { audioEngine } from '../services/audio';
import {
  getCombinedHeroCombatStats,
  getEquippedInstanceIds,
  getHeroLoadoutPassives,
  normalizeEconomyState,
} from '../services/storage';
import { EquipmentItem, EquipmentSlot, PlayerProfile, PremiumCategoryId } from '../types/game';
import { DEFAULT_PREMIUM_PRODUCTS } from '../data/premiumEconomy';
import type { MarketActionFeedback } from './ShopScreen';
import { EmptySlotSilhouette, ShopItemArtwork } from './ShopItemArtwork';
import type { DiamondMarketSectionTab } from './DiamondMarketModal';
import { PaintedMenuBanner } from './PaintedMenuBanner';

interface InventoryScreenProps {
  profile: PlayerProfile;
  initialSlotFilter?: EquipmentSlot | null;
  onConsumeInitialSlotFilter?: () => void;
  onEquipItem: (item: EquipmentItem, targetSlot?: EquipmentSlot) => void;
  onUnequipSlot: (slot: EquipmentSlot) => void;
  onUpgradeItem: (instanceId: string) => Promise<MarketActionFeedback | void> | void;
  onAscendItem: (instanceId: string) => Promise<void> | void;
  onDismantleItem: (instanceId: string) => Promise<void> | void;
  onDismantleDuplicates: () => Promise<{ count: number; goldEarned: number }> | { count: number; goldEarned: number };
  onUseBagItem: (bagItemId: string) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onOpenDiamondMarket?: (section?: DiamondMarketSectionTab, category?: PremiumCategoryId) => void;
  onAutoOrganizeInventory?: () => { ok: boolean; message: string } | void;
  onGoToShop: () => void;
  onGoToTreasures: () => void;
  onBack: () => void;
}

function getSlotIcon(slot: EquipmentSlot) {
  switch (slot) {
    case 'weapon':
      return Sword;
    case 'armor':
      return Shield;
    case 'helm':
      return Crown;
    case 'boots':
      return Wind;
    case 'amulet':
      return Gem;
    case 'relic':
    default:
      return Sparkles;
  }
}

function isEquipmentSlotFilter(
  tab: 'all' | EquipmentSlot | 'duplicates' | 'bag'
): tab is EquipmentSlot {
  return (EQUIPMENT_SLOT_ORDER as readonly string[]).includes(tab);
}

export function InventoryScreen({
  profile,
  initialSlotFilter,
  onConsumeInitialSlotFilter,
  onEquipItem,
  onUnequipSlot,
  onUpgradeItem,
  onAscendItem,
  onDismantleItem,
  onDismantleDuplicates,
  onUseBagItem,
  onOpenDiamondMarket,
  onAutoOrganizeInventory,
  onGoToShop,
  onGoToTreasures,
  onBack,
}: InventoryScreenProps) {
  const [filterSlot, setFilterSlot] = useState<
    'all' | EquipmentSlot | 'duplicates' | 'bag'
  >(() => initialSlotFilter ?? 'all');
  const [bagNotice, setBagNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmBulkDismantle, setConfirmBulkDismantle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inspectItemId, setInspectItemId] = useState<string | null>(null);

  useEffect(() => {
    if (initialSlotFilter) {
      setFilterSlot(initialSlotFilter);
      onConsumeInitialSlotFilter?.();
    }
  }, [initialSlotFilter, onConsumeInitialSlotFilter]);

  const economy = normalizeEconomyState(profile.economy);
  const hero = HERO_MAP[profile.selectedHeroId];
  const stats = getCombinedHeroCombatStats(profile, profile.selectedHeroId);
  const passives = getHeroLoadoutPassives(profile);
  const eggsFoundCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status !== 'not_found'
  ).length;

  const equippedIds = new Set(getEquippedInstanceIds(profile.equipped));

  const maxSlots = economy.maxEquipmentSlots;
  const usedSlots = profile.inventory.length;
  const isFull = usedSlots >= maxSlots;
  const nearCapacity = usedSlots >= Math.max(1, maxSlots - 8);

  const duplicateSummary = getDismantleDuplicateLv1Candidates(
    profile.inventory,
    profile.equipped
  );
  const duplicateCount = duplicateSummary.duplicates.length;

  const activeSlotFilter = isEquipmentSlotFilter(filterSlot) ? filterSlot : null;

  const filteredItems =
    filterSlot === 'bag'
      ? []
      : filterSlot === 'duplicates'
        ? duplicateSummary.duplicates
        : activeSlotFilter
          ? profile.inventory.filter((item) => isItemCompatibleWithSlot(item, activeSlotFilter))
          : profile.inventory;

  const bagItems = Object.entries(economy.bag)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ id, qty, def: MARKET_CATALOG_MAP[id] }))
    .filter((entry) => Boolean(entry.def));

  const activeBuffEntries = Object.entries(economy.activePotionBuffs).filter(
    ([, charges]) => (charges ?? 0) > 0
  );

  const handleBulkDismantle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await onDismantleDuplicates();
      setConfirmBulkDismantle(false);
      if (res.count > 0) {
        audioEngine.playCoinPickup();
        const nextUsed = Math.max(0, usedSlots - res.count);
        setBagNotice({
          ok: true,
          message: `${res.count} duplicata(s) Nv.1 desmontada(s) por +${res.goldEarned.toLocaleString('pt-BR')} Ouro! Espaço atual: ${nextUsed}/${maxSlots}.`,
        });
        if (filterSlot === 'duplicates') {
          setFilterSlot('all');
        }
      } else {
        audioEngine.playUiClick();
        setBagNotice({
          ok: false,
          message: 'Nenhuma duplicata Nv.1 elegível para desmonte encontrada.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#1B1729] text-slate-100 flex flex-col">
      <header className="border-b border-purple-500/20 bg-[#201B31] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#322B50] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/50 cursor-pointer"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-amber-100">
                Inventário &amp; Loadout de Batalha
              </h1>
              <p className="text-xs text-slate-400">
                6 slots equipáveis aplicados diretamente a {hero.name} durante as partidas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-sm shrink-0">
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-amber-200">
              <Coins className="w-4 h-4 text-amber-400" />
              {profile.coins.toLocaleString('pt-BR')}
            </span>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onOpenDiamondMarket?.('pacotes');
              }}
              title="Abrir Loja de Cristais"
              className="flex items-center gap-1.5 font-mono-num font-bold text-sky-200 px-2.5 py-1 rounded-lg bg-[#2A2342] border border-sky-500/35 hover:border-sky-400 cursor-pointer"
            >
              <Gem className="w-4 h-4 text-sky-400" />
              <span data-hud-diamonds="">{profile.crystals.toLocaleString('pt-BR')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <PaintedMenuBanner image="/assets/images/lobby_ryker.webp" title="Mochila do Caçador" subtitle="Equipamentos e tesouros da sua jornada" accentColor="#34D399" className="lg:col-span-12" />
        {/* Left: 6-Slot Equipped Loadout & Effective Stats */}
        <section className="lg:col-span-4 space-y-5">
          <div className="bg-[#262038] border border-purple-500/25 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div>
                <h2 className="font-display text-base font-bold text-amber-200">
                  Loadout Ativo ({hero.name})
                </h2>
                <p className="text-[11px] text-slate-400">
                  Toque em um slot para filtrar e comparar
                </p>
              </div>
              <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-200">
                {equippedIds.size}/6
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {EQUIPMENT_SLOT_ORDER.map((slot) => {
                const eqId = profile.equipped[slot];
                const item = eqId
                  ? profile.inventory.find((i) => i.instanceId === eqId) ?? null
                  : null;
                const SlotIcon = getSlotIcon(slot);
                const eqStyle = item ? RARITY_META[item.rarity] : null;
                const slotMeta = EQUIPMENT_SLOT_META[slot];
                const isSelectedSlot = filterSlot === slot;
                const bonusLines = item ? formatEquipmentBonuses(item) : [];

                return (
                  <div
                    key={slot}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      audioEngine.playUiClick();
                      setFilterSlot((prev) => (prev === slot ? 'all' : slot));
                      setBagNotice(null);
                      setConfirmBulkDismantle(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        audioEngine.playUiClick();
                        setFilterSlot((prev) => (prev === slot ? 'all' : slot));
                      }
                    }}
                    className={`rounded-xl p-[1.5px] transition-all cursor-pointer select-none ${
                      eqStyle ? `${eqStyle.frameClass} ${eqStyle.glowClass}` : 'bg-purple-500/20'
                    } ${isSelectedSlot ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.35)]' : ''}`}
                  >
                    <div className="h-full rounded-[11px] bg-[#322B50] p-2.5 flex flex-col justify-between gap-1.5 min-h-[104px]">
                      <div className="flex items-center justify-between gap-1 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1 font-semibold truncate">
                          <SlotIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="truncate">{slotMeta.shortLabel}</span>
                        </span>
                        {item && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              audioEngine.playUiClick();
                              onUnequipSlot(slot);
                            }}
                            className="text-[10px] text-red-300 hover:text-red-200 font-semibold cursor-pointer shrink-0"
                          >
                            Remover
                          </button>
                        )}
                      </div>

                      {item && eqStyle ? (
                        <div className="space-y-2">
                          <div className="relative">
                            <ShopItemArtwork
                              id={`eq_${slot}_${item.instanceId}`}
                              name={item.name}
                              rarity={item.rarity}
                              equipmentItem={item}
                              subLabel={item.subType ? SUBTYPE_LABELS[item.subType] : EQUIPMENT_SLOT_META[item.slot].shortLabel}
                              size="md"
                              className="!h-20 w-full"
                            />
                            <span
                              className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 border border-white/15 text-[9px] font-extrabold uppercase tracking-wider ${eqStyle.textClass}`}
                            >
                              {eqStyle.label}
                            </span>
                            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 border border-amber-400/40 font-mono-num text-[10px] font-extrabold text-amber-300">
                              +Nv.{item.level}
                            </span>
                          </div>
                          <div>
                            <div className="font-semibold text-[11px] text-slate-100 leading-tight line-clamp-1">
                              {item.name}
                            </div>
                            {item.enchantment && (
                              <div className="text-[10px] text-purple-300 truncate mt-0.5">
                                ✦ {item.enchantment.label} +{item.enchantment.tier}
                              </div>
                            )}
                            <div className="text-[10px] text-emerald-300 line-clamp-1 leading-snug mt-0.5">
                              {bonusLines.slice(0, 2).join(' · ')}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <EmptySlotSilhouette slot={slot} className="h-20 w-full" />
                          <div className="text-[10px] text-slate-500 italic leading-snug line-clamp-1">
                            {slotMeta.emptyHint}
                          </div>
                          <div className="text-[10px] text-amber-300/75">
                            {isSelectedSlot ? 'Filtrando compatíveis' : 'Toque para equipar'}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-[#262038] border border-purple-500/25 rounded-2xl p-5">
            <h3 className="font-display text-sm font-bold text-amber-200 mb-3">
              Atributos Combinados
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400">Vida Máxima</span>
                <div className="font-mono-num text-base font-bold text-emerald-300">
                  {stats.maxHp}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Dano</span>
                <div className="font-mono-num text-base font-bold text-red-300">
                  {stats.damage}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Vel. Ataque</span>
                <div className="font-mono-num text-base font-bold text-amber-300">
                  {stats.attackSpeed}/s
                </div>
              </div>
              <div>
                <span className="text-slate-400">Crítico</span>
                <div className="font-mono-num text-base font-bold text-purple-300">
                  {Math.round(stats.critChance * 100)}%
                </div>
              </div>
              <div>
                <span className="text-slate-400">Movimento</span>
                <div className="font-mono-num text-base font-bold text-sky-300">
                  {stats.moveSpeed}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Armadura</span>
                <div className="font-mono-num text-base font-bold text-slate-100">
                  {Math.round(stats.armor * 100)}%
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg bg-[#30294D] px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-slate-400">Poder Elem.</span>
                <span className="font-mono-num font-bold text-purple-300">
                  +{Math.round(passives.elementalDamagePct * 100)}%
                </span>
              </div>
              <div className="rounded-lg bg-[#30294D] px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-slate-400">Recarga</span>
                <span className="font-mono-num font-bold text-sky-300">
                  -{Math.round(passives.cooldownReductionPct * 100)}%
                </span>
              </div>
              <div className="rounded-lg bg-[#30294D] px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-slate-400">Regen. Vida</span>
                <span className="font-mono-num font-bold text-emerald-300">
                  +{passives.hpRegenPerSec.toFixed(1)}/s
                </span>
              </div>
              <div className="rounded-lg bg-[#30294D] px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-slate-400">CD Esquiva</span>
                <span className="font-mono-num font-bold text-amber-300">
                  -{Math.round(passives.dodgeCooldownPct * 100)}%
                </span>
              </div>
            </div>

            {activeBuffEntries.length > 0 && (
              <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Poções Ativas para a Próxima Batalha
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeBuffEntries.map(([key, charges]) => {
                    const labels: Record<string, string> = {
                      heal: '+15% Vida Máx.',
                      strength: `+${12 * Math.min(5, charges)}% Dano`,
                      speed: '+10% Vel. Atq/Mov',
                      resistance: '+15% Vida/Defesa',
                      mana: '-15% Recarga',
                    };
                    return (
                      <span
                        key={key}
                        className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200"
                      >
                        {labels[key] ?? key} ({charges}x)
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Backpack Items List */}
        <section className="lg:col-span-8 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#2A2342] border border-purple-500/25 rounded-xl">
              {(
                ['all', ...EQUIPMENT_SLOT_ORDER, 'duplicates', 'bag'] as const
              ).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setFilterSlot(tab);
                    setBagNotice(null);
                    setConfirmBulkDismantle(false);
                  }}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    filterSlot === tab
                      ? 'bg-amber-500 text-[#0B0812]'
                      : tab === 'duplicates' && duplicateCount > 0
                        ? 'text-amber-300 hover:text-amber-100'
                        : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab === 'bag' && <Backpack className="w-3.5 h-3.5" />}
                  {tab === 'duplicates' && <Layers className="w-3.5 h-3.5" />}
                  <span>
                    {tab === 'all'
                      ? 'Todos'
                      : tab === 'duplicates'
                        ? `Duplicatas Nv.1 (${duplicateCount})`
                        : tab === 'bag'
                          ? `Mochila (${bagItems.length})`
                          : EQUIPMENT_SLOT_META[tab].shortLabel}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`px-2.5 py-1.5 rounded-lg border font-mono-num text-xs font-bold ${
                  isFull
                    ? 'bg-red-950/60 border-red-400/60 text-red-200'
                    : nearCapacity
                      ? 'bg-amber-950/60 border-amber-400/60 text-amber-200'
                      : 'bg-[#2A2342] border-purple-500/25 text-slate-300'
                }`}
                title="Capacidade de equipamentos no inventário"
              >
                Slots: {usedSlots}/{maxSlots}
              </span>

              {onOpenDiamondMarket && maxSlots < 180 && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onOpenDiamondMarket('vitrine', 'conveniencia');
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-sky-200 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Expandir limite do cofre com diamantes"
                >
                  <Gem className="w-3.5 h-3.5 text-sky-300" />
                  <span>+15 Slots</span>
                </button>
              )}

              {filterSlot !== 'bag' && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    if (profile.premiumEconomy?.autoOrganizeUnlocked && onAutoOrganizeInventory) {
                      const res = onAutoOrganizeInventory();
                      if (res) setBagNotice(res);
                    } else if (onOpenDiamondMarket) {
                      onOpenDiamondMarket('vitrine', 'conveniencia');
                    }
                  }}
                  className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    profile.premiumEconomy?.autoOrganizeUnlocked
                      ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/45 text-emerald-200'
                      : 'bg-[#18132B] hover:bg-[#241C3D] border-purple-500/35 text-purple-200'
                  }`}
                  title={
                    profile.premiumEconomy?.autoOrganizeUnlocked
                      ? 'Ordenar inventário por equipado, raridade e nível'
                      : 'Desbloquear Organizador Rúnico em Conveniência'
                  }
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>
                    {profile.premiumEconomy?.autoOrganizeUnlocked
                      ? 'Organizar'
                      : 'Auto-Organizar'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onGoToTreasures();
                }}
                className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-purple-500/20 hover:brightness-125 border border-amber-400/50 text-amber-200 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Tesouros Ancestrais ({eggsFoundCount}/5 Ovos)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onGoToShop();
                }}
                className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                Loja &amp; Ferreiro →
              </button>
            </div>
          </div>

          {activeSlotFilter && (
            <div className="rounded-xl px-4 py-2.5 bg-[#151126] border border-amber-400/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-amber-200 font-semibold">
                  Slot: {EQUIPMENT_SLOT_META[activeSlotFilter].label}
                </span>
                <span className="text-slate-400 ml-2">
                  ({EQUIPMENT_SLOT_META[activeSlotFilter].roleDesc}) · Comparação em{' '}
                  <span className="text-emerald-300 font-semibold">verde</span>/
                  <span className="text-rose-300 font-semibold">vermelho</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setFilterSlot('all');
                }}
                className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
              >
                Mostrar todos
              </button>
            </div>
          )}

          {nearCapacity && (
            <div
              className={`rounded-xl px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                isFull
                  ? 'bg-red-950/55 border-red-400/55 text-red-100'
                  : 'bg-amber-950/55 border-amber-400/55 text-amber-100'
              }`}
            >
              <div className="flex items-start sm:items-center gap-2.5">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                    isFull ? 'text-red-300' : 'text-amber-300'
                  }`}
                />
                <span>
                  {isFull
                    ? `Inventário lotado (${usedSlots}/${maxSlots} slots)! Novos equipamentos de drops serão convertidos em ouro até que você libere espaço.`
                    : `Aviso de capacidade (${usedSlots}/${maxSlots} slots): restam apenas ${maxSlots - usedSlots} espaços livres no inventário.`}
                </span>
              </div>
              {duplicateCount > 0 && filterSlot !== 'duplicates' && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setFilterSlot('duplicates');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-bold text-xs shrink-0 cursor-pointer"
                >
                  Ver {duplicateCount} Duplicata(s) Nv.1
                </button>
              )}
            </div>
          )}

          {filterSlot !== 'bag' && duplicateCount > 0 && (
            <div className="rounded-xl px-4 py-2.5 bg-[#151025] border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-amber-200 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    {duplicateCount} cópia(s) duplicada(s) de Nível 1 pronta(s) para descarte rápido
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Itens equipados, Nv.&gt;1, encantados, únicos e pelo menos 1 cópia de cada modelo ficam protegidos.
                </p>
              </div>

              {!confirmBulkDismantle ? (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setConfirmBulkDismantle(true);
                  }}
                  className="min-h-[36px] px-3.5 rounded-lg bg-red-950/70 hover:bg-red-900/75 border border-red-400/45 text-red-100 font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    Desmontar Duplicatas Nv.1 (+{duplicateSummary.totalGold.toLocaleString('pt-BR')} Ouro)
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleBulkDismantle}
                    className="min-h-[36px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] font-extrabold text-xs cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    Confirmar ({duplicateCount}x · +{duplicateSummary.totalGold.toLocaleString('pt-BR')} Ouro)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setConfirmBulkDismantle(false);
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#3F3760] border border-white/15 text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          )}

          {bagNotice && (
            <div
              className={`rounded-xl px-4 py-2.5 border text-xs font-semibold ${
                bagNotice.ok
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/60 border-red-500/40 text-red-200'
              }`}
            >
              {bagNotice.message}
            </div>
          )}

          {filterSlot === 'bag' ? (
            bagItems.length === 0 ? (
              <div className="bg-[#262038] border border-purple-500/20 rounded-2xl p-8 text-center">
                <p className="text-sm text-slate-300">
                  Sua mochila de poções, materiais e itens dracônicos está vazia.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onGoToShop();
                  }}
                  className="mt-4 min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-bold text-sm cursor-pointer"
                >
                  Visitar o Loja de Darkoria
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {bagItems.map(({ id, qty, def }) => {
                  const style = RARITY_META[def.rarity];
                  const isUsable =
                    def.kind === 'potion' ||
                    def.kind === 'recipe' ||
                    id === 'spc_dungeon_key' ||
                    Boolean(def.dragonXpGain) ||
                    Boolean(def.incubationEnergyGain) ||
                    Boolean(def.essenceGrant) ||
                    Boolean(def.fragmentGrant);
                  return (
                    <div
                      key={id}
                      className={`rounded-xl p-[1.5px] ${style.frameClass} ${style.glowClass}`}
                    >
                      <div className="h-full rounded-[11px] bg-gradient-to-b from-[#171228] to-[#110D1D] p-4 flex flex-col justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <ShopItemArtwork
                            id={`bag_${id}`}
                            name={def.name}
                            category={def.category}
                            subLabel={def.subLabel}
                            rarity={def.rarity}
                            size="sm"
                            className="shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between text-xs text-slate-400">
                              <span className="truncate">
                                <strong className={style.textClass}>{style.label}</strong> ·{' '}
                                {def.subLabel}
                              </span>
                              <span className="font-mono-num text-amber-200 font-bold shrink-0">
                                x{qty}
                              </span>
                            </div>
                            <h3 className="font-display text-sm sm:text-base font-bold text-slate-50 mt-0.5 truncate">
                              {def.name}
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{def.description}</p>
                            <div className="mt-1.5 text-[11px] font-semibold text-emerald-300">
                              {def.effectSummary}
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-white/10 flex items-center gap-2">
                          {isUsable ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                if (busy) return;
                                setBusy(true);
                                try {
                                  const res = await onUseBagItem(id);
                                  if (res.ok) audioEngine.playChestOpen();
                                  else audioEngine.playUiClick();
                                  setBagNotice(res);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="flex-1 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed"
                            >
                              {def.kind === 'potion'
                                ? 'Beber Poção (Próxima Batalha)'
                                : def.kind === 'recipe'
                                  ? 'Aprender Receita'
                                  : id === 'spc_dungeon_key'
                                    ? 'Abrir Cofre Sombrio'
                                    : 'Usar Item'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playUiClick();
                                onGoToShop();
                              }}
                              className="flex-1 min-h-[38px] rounded-lg bg-[#3D355E] hover:bg-[#292145] border border-purple-500/35 text-slate-200 text-xs font-semibold cursor-pointer"
                            >
                              Usar na Forja do Ferreiro →
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredItems.length === 0 ? (
            <div className="bg-[#262038] border border-purple-500/20 rounded-2xl p-8 text-center">
              <p className="text-sm text-slate-300">
                Nenhum equipamento compatível encontrado nesta categoria.
              </p>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onGoToShop();
                }}
                className="mt-4 min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-bold text-sm cursor-pointer"
              >
                Ir para a Loja
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredItems.map((item) => {
                const style = RARITY_META[item.rarity];
                const isEq = equippedIds.has(item.instanceId);
                const targetSlotForAction =
                  activeSlotFilter ?? resolveDefaultTargetSlot(item, profile.equipped);
                const isEquippedInActiveSlot = activeSlotFilter
                  ? profile.equipped[activeSlotFilter] === item.instanceId
                  : isEq;
                const currentInTargetId = profile.equipped[targetSlotForAction];
                const currentInTarget = currentInTargetId
                  ? profile.inventory.find((i) => i.instanceId === currentInTargetId) ?? null
                  : null;
                const deltas =
                  currentInTargetId === item.instanceId
                    ? []
                    : computeEquipmentStatDelta(item, currentInTarget);

                const isDuplicateLv1 = duplicateSummary.duplicateIds.has(item.instanceId);
                const isMaxLevel = item.level >= MAX_EQUIPMENT_LEVEL;
                const upgradeCost = getEquipmentUpgradeCost(item);
                const dismantleVal = getEquipmentDismantleValue(item);
                const ascendCost = getEquipmentAscendCost(item);
                const nextRarityStyle = ascendCost
                  ? RARITY_META[ascendCost.nextRarity]
                  : null;
                const meetsAscendLevel = ascendCost
                  ? item.level >= ascendCost.requiredLevel
                  : false;
                const canAffordAscend = ascendCost
                  ? profile.coins >= ascendCost.coins &&
                    profile.crystals >= ascendCost.crystals &&
                    (profile.campaign.ancestralFragments ?? 0) >= ascendCost.fragments
                  : false;

                return (
                  <div
                    key={item.instanceId}
                    className={`rounded-xl p-[1.5px] transition-all duration-150 ${style.frameClass} ${style.glowClass}`}
                  >
                    <div className="h-full rounded-[11px] bg-gradient-to-b from-[#171228] to-[#110D1D] p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            audioEngine.playUiClick();
                            setInspectItemId(item.instanceId);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              audioEngine.playUiClick();
                              setInspectItemId(item.instanceId);
                            }
                          }}
                          className="flex items-start gap-3 cursor-pointer group"
                        >
                          <div className="relative shrink-0">
                            <ShopItemArtwork
                              id={`inv_${item.instanceId}`}
                              name={item.name}
                              rarity={item.rarity}
                              equipmentItem={item}
                              subLabel={item.subType ? SUBTYPE_LABELS[item.subType] : EQUIPMENT_SLOT_META[item.slot].shortLabel}
                              size="sm"
                              className="group-hover:brightness-110 transition-all"
                            />
                            {isEq && (
                              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded bg-emerald-600 border border-emerald-300/60 text-[8px] font-black uppercase text-white shadow">
                                Equipado
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                              <span className="truncate">
                                <strong className={style.textClass}>{style.label}</strong> ·{' '}
                                {item.subType
                                  ? SUBTYPE_LABELS[item.subType]
                                  : EQUIPMENT_SLOT_META[item.slot].shortLabel}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {isDuplicateLv1 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-[10px] font-bold text-amber-200">
                                    Duplicata Nv.1
                                  </span>
                                )}
                                <span className="font-mono-num text-amber-300 font-semibold">
                                  Nv.{item.level}
                                </span>
                              </div>
                            </div>

                            <h3 className="font-display text-sm sm:text-base font-bold text-slate-50 mt-0.5 truncate group-hover:text-amber-200 transition-colors">
                              {item.name}
                            </h3>
                            {item.enchantment && (
                              <div className="text-[11px] font-semibold text-purple-300 mt-0.5">
                                ✦ {item.enchantment.label} +{item.enchantment.tier}
                              </div>
                            )}
                            {(() => {
                              const visualStyle =
                                profile.premiumEconomy?.equipmentVisualStyles?.[item.instanceId];
                              if (!visualStyle) return null;
                              const styleName =
                                DEFAULT_PREMIUM_PRODUCTS.find((p) => p.id === visualStyle.styleId)
                                  ?.name ?? 'Estilo Astral';
                              return (
                                <div className="text-[11px] font-semibold text-sky-300 mt-0.5 flex items-center gap-1">
                                  <Sparkles className="w-3 h-3 shrink-0" />
                                  <span>Transmog: {styleName}</span>
                                </div>
                              );
                            })()}
                            <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{item.description}</p>
                          </div>
                        </div>

                        <div className="mt-2.5 text-xs font-semibold text-emerald-300">
                          {formatEquipmentBonuses(item).join(' · ')}
                        </div>

                        {deltas.length > 0 && currentInTargetId !== item.instanceId && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {deltas.map((d) => (
                              <span
                                key={d.key}
                                className={`px-1.5 py-0.5 rounded border font-mono-num text-[10px] font-bold ${
                                  d.direction === 'up'
                                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                                    : 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                                }`}
                              >
                                {d.text}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="mt-1.5 text-[11px] font-semibold text-amber-200/90">
                          {formatRecommendedHeroesLabel(item)}
                        </div>
                      </div>

                      <div className="space-y-2 pt-3 border-t border-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                          {isEquippedInActiveSlot ? (
                            <span className="flex-1 min-h-[38px] rounded-lg bg-emerald-950/60 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5">
                              <Check className="w-3.5 h-3.5" />
                              Equipado
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playUiClick();
                                onEquipItem(item, activeSlotFilter ?? undefined);
                              }}
                              className="flex-1 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-bold cursor-pointer whitespace-nowrap px-2"
                            >
                              {activeSlotFilter
                                ? `Equipar (${EQUIPMENT_SLOT_META[activeSlotFilter].shortLabel})`
                                : isEq
                                  ? 'Mover de Slot'
                                  : 'Equipar'}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busy || isMaxLevel || profile.coins < upgradeCost}
                            onClick={async () => {
                              if (busy || isMaxLevel) return;
                              setBusy(true);
                              try {
                                audioEngine.playUiClick();
                                const res = await onUpgradeItem(item.instanceId);
                                if (res && !res.ok) {
                                  setBagNotice({ ok: false, message: res.message });
                                }
                              } finally {
                                setBusy(false);
                              }
                            }}
                            title={
                              isMaxLevel
                                ? `Nível máximo atingido (${MAX_EQUIPMENT_LEVEL})`
                                : 'Aprimorar nível do equipamento'
                            }
                            className="min-h-[38px] px-3 rounded-lg bg-[#3D355E] hover:bg-[#292145] disabled:opacity-40 border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5 text-amber-400" />
                            <span>
                              {isMaxLevel ? `Nv. Máx (${MAX_EQUIPMENT_LEVEL})` : `Nv.+1 (${upgradeCost})`}
                            </span>
                          </button>

                          {!isEq && !item.isQuestUnique && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                if (busy) return;
                                setBusy(true);
                                try {
                                  audioEngine.playCoinPickup();
                                  await onDismantleItem(item.instanceId);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              title={`Vender / Desmontar por +${dismantleVal} ouro`}
                              className="min-h-[38px] px-2.5 rounded-lg bg-red-950/50 hover:bg-red-900/60 disabled:opacity-40 border border-red-500/30 text-red-200 text-xs flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="font-mono-num">+{dismantleVal}</span>
                            </button>
                          )}
                        </div>

                        {/* Forja de Ascensão de Raridade (7 Níveis) */}
                        {ascendCost && nextRarityStyle && (
                          <button
                            type="button"
                            disabled={busy || !meetsAscendLevel || !canAffordAscend}
                            onClick={async () => {
                              if (busy) return;
                              setBusy(true);
                              try {
                                audioEngine.playChestOpen();
                                await onAscendItem(item.instanceId);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className={`w-full min-h-[36px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                              meetsAscendLevel && canAffordAscend
                                ? 'bg-gradient-to-r from-amber-500/20 via-purple-500/20 to-sky-500/20 hover:brightness-125 border-amber-400/60 text-amber-100 cursor-pointer'
                                : 'bg-[#171226] border-white/10 text-slate-400 cursor-not-allowed opacity-75'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>
                                Ascender →{' '}
                                <strong className={nextRarityStyle.textClass}>
                                  {nextRarityStyle.label}
                                </strong>
                              </span>
                            </span>
                            {!meetsAscendLevel ? (
                              <span className="font-mono-num text-[11px] text-amber-300/80">
                                Requer Nv.{ascendCost.requiredLevel}
                              </span>
                            ) : (
                              <span className="font-mono-num text-[11px] flex items-center gap-1.5">
                                <span className="text-amber-300">{ascendCost.coins}o</span>
                                <span className="text-sky-300">{ascendCost.crystals}c</span>
                                {ascendCost.fragments > 0 && (
                                  <span className="text-teal-300">{ascendCost.fragments}f</span>
                                )}
                              </span>
                            )}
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
      </main>

      {/* Item Inspection Modal with Enlarged Artwork */}
      {(() => {
        const inspectItem = inspectItemId
          ? profile.inventory.find((i) => i.instanceId === inspectItemId) ?? null
          : null;
        if (!inspectItem) return null;
        const style = RARITY_META[inspectItem.rarity];
        const isEq = equippedIds.has(inspectItem.instanceId);
        const upgradeCost = getEquipmentUpgradeCost(inspectItem);
        const isMaxLevel = inspectItem.level >= MAX_EQUIPMENT_LEVEL;
        const targetSlot = resolveDefaultTargetSlot(inspectItem, profile.equipped);
        const currentInTargetId = profile.equipped[targetSlot];
        const currentInTarget = currentInTargetId
          ? profile.inventory.find((i) => i.instanceId === currentInTargetId) ?? null
          : null;
        const deltas =
          currentInTargetId === inspectItem.instanceId
            ? []
            : computeEquipmentStatDelta(inspectItem, currentInTarget);

        return (
          <div
            className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-4"
            onClick={() => setInspectItemId(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`Detalhes de ${inspectItem.name}`}
          >
            <div
              className={`w-full max-w-md rounded-2xl p-[1.5px] ${style.frameClass} ${style.glowClass}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-[15px] bg-[#2A2342] p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`text-[11px] font-extrabold uppercase tracking-wider ${style.textClass}`}>
                      {style.label} · {inspectItem.subType ? SUBTYPE_LABELS[inspectItem.subType] : EQUIPMENT_SLOT_META[inspectItem.slot].shortLabel}
                    </span>
                    <h3 className="font-display text-lg font-bold text-slate-50 leading-snug">
                      {inspectItem.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectItemId(null)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                    aria-label="Fechar detalhes"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative">
                  <ShopItemArtwork
                    id={`inspect_${inspectItem.instanceId}`}
                    name={inspectItem.name}
                    rarity={inspectItem.rarity}
                    equipmentItem={inspectItem}
                    size="lg"
                  />
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 border border-amber-400/45 font-mono-num text-xs font-extrabold text-amber-300">
                    +Nv.{inspectItem.level}
                  </span>
                  {isEq && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-emerald-600/90 border border-emerald-300/60 text-[10px] font-black uppercase text-white">
                      Equipado
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{inspectItem.description}</p>

                <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-2">
                  <div className="text-[11px] uppercase font-bold tracking-wider text-slate-400">
                    Atributos do Item
                  </div>
                  <div className="text-xs font-semibold text-emerald-300">
                    {formatEquipmentBonuses(inspectItem).join(' · ')}
                  </div>
                  {deltas.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {deltas.map((d) => (
                        <span
                          key={d.key}
                          className={`px-1.5 py-0.5 rounded border font-mono-num text-[10px] font-bold ${
                            d.direction === 'up'
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                              : 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                          }`}
                        >
                          {d.text}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="text-[11px] font-semibold text-amber-200/90 pt-1">
                    {formatRecommendedHeroesLabel(inspectItem)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isEq ? (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onUnequipSlot(targetSlot);
                        setInspectItemId(null);
                      }}
                      className="flex-1 min-h-[42px] rounded-xl bg-red-950/70 hover:bg-red-900/75 border border-red-400/45 text-red-100 text-xs font-bold cursor-pointer"
                    >
                      Remover do Slot
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onEquipItem(inspectItem, activeSlotFilter ?? undefined);
                        setInspectItemId(null);
                      }}
                      className="flex-1 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-extrabold cursor-pointer"
                    >
                      Equipar Agora
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy || isMaxLevel || profile.coins < upgradeCost}
                    onClick={async () => {
                      if (busy || isMaxLevel) return;
                      setBusy(true);
                      try {
                        audioEngine.playUiClick();
                        await onUpgradeItem(inspectItem.instanceId);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#3D355E] hover:bg-[#292145] disabled:opacity-45 border border-purple-500/35 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowUpCircle className="w-4 h-4 text-amber-400" />
                    <span>{isMaxLevel ? 'Nível Máx.' : `Aprimorar (${upgradeCost})`}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
