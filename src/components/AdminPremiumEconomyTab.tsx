import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Coins,
  Gem,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Tag,
  Trash2,
} from 'lucide-react';
import { PREMIUM_CATEGORY_TABS } from '../data/premiumEconomy';
import {
  type AdminPremiumOverviewResponse,
  premiumEconomyApi,
} from '../services/premiumEconomyApi';
import type {
  DiamondPackConfig,
  ItemRarity,
  PremiumProductDefinition,
  PremiumUtilityType,
} from '../types/game';

interface AdminPremiumEconomyTabProps {
  onShowToast: (kind: 'ok' | 'err', text: string) => void;
}

type SubTab = 'metrics' | 'products' | 'offers' | 'packs' | 'audit';

export const AdminPremiumEconomyTab: React.FC<AdminPremiumEconomyTabProps> = ({ onShowToast }) => {
  const [subTab, setSubTab] = useState<SubTab>('metrics');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [overview, setOverview] = useState<AdminPremiumOverviewResponse | null>(null);

  // Create Product Form
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] =
    useState<Exclude<PremiumProductDefinition['category'], never>>('temporadas');
  const [newUtility, setNewUtility] = useState<PremiumUtilityType>('event_treasure');
  const [newRarity, setNewRarity] = useState<ItemRarity>('epico');
  const [newPrice, setNewPrice] = useState('120');
  const [newFeatured, setNewFeatured] = useState(true);

  // Create Offer Form
  const [offerProductId, setOfferProductId] = useState('');
  const [offerLabel, setOfferLabel] = useState('Oferta Relâmpago');
  const [offerPromoPrice, setOfferPromoPrice] = useState('80');
  const [offerHours, setOfferHours] = useState('24');

  // Config Form
  const [dailyCap, setDailyCap] = useState('120');
  const [weeklyCap, setWeeklyCap] = useState('450');
  const [eventBonusMult, setEventBonusMult] = useState('1');
  const [freeEnabled, setFreeEnabled] = useState(true);
  const [campaignTitle, setCampaignTitle] = useState('');
  const [campaignSubtitle, setCampaignSubtitle] = useState('');
  const [campaignColor, setCampaignColor] = useState('#D4AF37');
  const [campaignActive, setCampaignActive] = useState(true);

  // Price Editor Modal (replaces window.prompt for iframe & Android WebView safety)
  const [editingPriceProduct, setEditingPriceProduct] = useState<PremiumProductDefinition | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await premiumEconomyApi.adminOverview();
      if (data) {
        setOverview(data);
        setDailyCap(String(data.freeConfig.dailyCap));
        setWeeklyCap(String(data.freeConfig.weeklyCap));
        setEventBonusMult(String(data.freeConfig.eventBonusMultiplier));
        setFreeEnabled(data.freeConfig.enabled);
        setCampaignTitle(data.campaign.title);
        setCampaignSubtitle(data.campaign.subtitle);
        setCampaignColor(data.campaign.accentColor);
        setCampaignActive(data.campaign.active);
        if (!offerProductId && data.products[0]) {
          setOfferProductId(data.products[0].id);
        }
      } else {
        onShowToast('err', 'Falha ao carregar painel de Economia Premium.');
      }
    } finally {
      setLoading(false);
    }
  }, [offerProductId, onShowToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await premiumEconomyApi.adminCreateProduct({
        name: newName,
        subtitle: newSubtitle,
        description: newDescription,
        category: newCategory,
        utilityType: newUtility,
        rarity: newRarity,
        priceDiamonds: Number(newPrice) || 0,
        featured: newFeatured,
        active: true,
        consumable: newUtility === 'cooldown_accel' || newUtility === 'astral_material',
      });
      if (!res.ok) {
        onShowToast(
          'err',
          String(res.data.message ?? res.data.error ?? 'Falha ao criar produto premium.')
        );
        return;
      }
      setNewName('');
      setNewSubtitle('');
      setNewDescription('');
      onShowToast('ok', 'Produto criado no Mercado dos Diamantes!');
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProduct = async (
    p: PremiumProductDefinition,
    field: 'active' | 'featured'
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await premiumEconomyApi.adminUpdateProduct(p.id, {
        [field]: !p[field],
      });
      if (res.ok) {
        onShowToast('ok', `Produto "${p.name}" atualizado.`);
        await loadData();
      } else {
        onShowToast('err', String(res.data.message ?? 'Erro ao atualizar produto.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateProductPrice = (p: PremiumProductDefinition) => {
    setEditingPriceProduct(p);
    setEditingPriceValue(String(p.priceDiamonds));
  };

  const handleConfirmProductPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPriceProduct || busy) return;
    const priceDiamonds = Math.round(Number(editingPriceValue) || 0);
    if (priceDiamonds <= 0) {
      onShowToast('err', 'Preço inválido. Informe um valor maior que zero.');
      return;
    }
    const target = editingPriceProduct;
    setBusy(true);
    try {
      const res = await premiumEconomyApi.adminUpdateProduct(target.id, { priceDiamonds });
      if (res.ok) {
        onShowToast('ok', `Preço de "${target.name}" alterado para ${priceDiamonds} diamantes.`);
        setEditingPriceProduct(null);
        await loadData();
      } else {
        onShowToast('err', String(res.data.message ?? 'Erro ao atualizar preço.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (p: PremiumProductDefinition) => {
    setBusy(true);
    try {
      const res = await premiumEconomyApi.adminDeleteProduct(p.id);
      if (res.ok) {
        onShowToast('ok', `Produto "${p.name}" removido.`);
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !offerProductId) return;
    setBusy(true);
    try {
      const now = Date.now();
      const durationMs = Math.max(1, Number(offerHours) || 24) * 3_600_000;
      const res = await premiumEconomyApi.adminCreateOffer({
        productId: offerProductId,
        label: offerLabel,
        promoPriceDiamonds: Math.round(Number(offerPromoPrice) || 0),
        startAt: now,
        endAt: now + durationMs,
      });
      if (!res.ok) {
        onShowToast('err', String(res.data.message ?? res.data.error ?? 'Erro ao criar oferta.'));
        return;
      }
      onShowToast('ok', 'Oferta por tempo real ativada!');
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOffer = async (offerId: string) => {
    setBusy(true);
    try {
      const res = await premiumEconomyApi.adminDeleteOffer(offerId);
      if (res.ok) {
        onShowToast('ok', 'Oferta encerrada.');
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSavePack = async (pack: DiamondPackConfig, promoPct: number, active: boolean) => {
    setBusy(true);
    try {
      const res = await premiumEconomyApi.adminUpdatePack(pack.id, {
        promoMultiplierPct: promoPct,
        active,
      });
      if (res.ok) {
        onShowToast('ok', `Pacote "${pack.name}" atualizado.`);
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEconomyConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await premiumEconomyApi.adminUpdateConfig({
        freeConfig: {
          dailyCap: Math.max(0, Math.round(Number(dailyCap) || 0)),
          weeklyCap: Math.max(0, Math.round(Number(weeklyCap) || 0)),
          eventBonusMultiplier: Math.max(1, Number(eventBonusMult) || 1),
          enabled: freeEnabled,
        },
        campaign: {
          title: campaignTitle,
          subtitle: campaignSubtitle,
          accentColor: campaignColor,
          active: campaignActive,
        },
      });
      if (res.ok) {
        onShowToast('ok', 'Tetos anti-inflação e campanha comercial salvos!');
        await loadData();
      } else {
        onShowToast('err', 'Falha ao salvar configuração.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-300">
        <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
        Carregando Administração da Economia Premium...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-black text-amber-200 uppercase">
            Administração da Economia Premium
          </h2>
          <p className="text-xs text-slate-400">
            Controle completo do Mercado dos Diamantes, pacotes, tetos gratuitos e auditoria anti-P2W.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Atualizar
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'metrics', label: 'Métricas & Saldos', icon: BarChart3 },
            { id: 'products', label: 'Produtos (CRUD)', icon: Package },
            { id: 'offers', label: 'Ofertas & Campanha', icon: Tag },
            { id: 'packs', label: 'Pacotes & Tetos Grátis', icon: Coins },
            { id: 'audit', label: 'Histórico & Auditoria', icon: ScrollText },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              subTab === id
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-[#120E1E] border-white/10 text-slate-300'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* 1. METRICS */}
      {subTab === 'metrics' && overview && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: 'Receita Confirmada (BRL)',
                value: `R$ ${overview.metrics.confirmedRevenueBrl.toFixed(2).replace('.', ',')}`,
                color: 'text-emerald-300',
              },
              {
                label: 'Diamantes Gastos na Loja',
                value: overview.metrics.totalDiamondsSpent.toLocaleString('pt-BR'),
                color: 'text-sky-300',
              },
              {
                label: 'Diamantes Grátis Emitidos',
                value: overview.metrics.totalFreeDiamondsGranted.toLocaleString('pt-BR'),
                color: 'text-amber-300',
              },
              {
                label: 'Circulação Total',
                value: overview.metrics.totalCirculatingDiamonds.toLocaleString('pt-BR'),
                color: 'text-purple-300',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-white/10 bg-[#120E1E] p-3.5 space-y-1"
              >
                <div className="text-[11px] text-slate-400">{card.label}</div>
                <div className={`font-display text-lg font-black ${card.color}`}>
                  {card.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#120E1E] p-4 space-y-2">
              <h3 className="text-xs font-black uppercase text-amber-200">
                Produtos Mais Vendidos
              </h3>
              {overview.topProducts.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma venda registrada ainda.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {overview.topProducts.map((tp) => (
                    <div
                      key={tp.itemId}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-black/30"
                    >
                      <span className="font-bold text-slate-200">{tp.itemName}</span>
                      <span className="text-sky-300 font-black">
                        {tp.count}x ({tp.revenueDiamonds.toLocaleString('pt-BR')} ◆)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#120E1E] p-4 space-y-2">
              <h3 className="text-xs font-black uppercase text-sky-200">
                Saldos dos Jogadores (Servidor)
              </h3>
              {overview.playerBalances.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma carteira ativa registrada ainda.</p>
              ) : (
                <div className="space-y-1.5 text-xs max-h-56 overflow-y-auto">
                  {overview.playerBalances.slice(0, 15).map((pb) => (
                    <div
                      key={pb.playerId}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-black/30"
                    >
                      <span className="font-mono text-slate-300">{pb.playerId}</span>
                      <span className="text-sky-300 font-black flex items-center gap-1">
                        <Gem className="w-3.5 h-3.5" />
                        {pb.crystals.toLocaleString('pt-BR')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. PRODUCTS CRUD */}
      {subTab === 'products' && overview && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateProduct}
            className="rounded-xl border border-amber-500/30 bg-[#120E1E] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase text-amber-200 flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Criar Novo Produto Premium (Bloqueio Anti-P2W Ativo)
              </h3>
              <span className="text-[11px] text-rose-300 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" /> Proibido: ovos, 5 dragões, bônus de combate
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nome do item cosmético"
                required
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              />
              <input
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder="Subtítulo curto"
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              />
              <input
                type="number"
                min={1}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="Preço em diamantes"
                required
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              />
              <select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as PremiumProductDefinition['category'])
                }
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              >
                {PREMIUM_CATEGORY_TABS.filter((c) => c.id !== 'destaques').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={newUtility}
                onChange={(e) => setNewUtility(e.target.value as PremiumUtilityType)}
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              >
                <option value="event_treasure">Tesouro de Evento</option>
                <option value="hero_skin">Skin de Herói</option>
                <option value="weapon_skin">Visual de Arma</option>
                <option value="armor_skin">Visual de Armadura</option>
                <option value="mount_appearance">Montaria Estética</option>
                <option value="skill_vfx">Efeito Visual (VFX)</option>
                <option value="title">Título Cosmético</option>
              </select>
              <select
                value={newRarity}
                onChange={(e) => setNewRarity(e.target.value as ItemRarity)}
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              >
                <option value="raro">Raro</option>
                <option value="epico">Épico</option>
                <option value="lendario">Lendário</option>
                <option value="ancestral">Ancestral</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Descrição detalhada (puramente cosmético / conveniência)"
                className="flex-1 min-w-[220px] rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-xs text-slate-100"
              />
              <label className="flex items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={newFeatured}
                  onChange={(e) => setNewFeatured(e.target.checked)}
                />
                Destaque
              </label>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-black cursor-pointer"
              >
                Criar Produto
              </button>
            </div>
          </form>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {overview.products.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-white/10 bg-[#120E1E] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-extrabold text-amber-100">
                    {p.name}{' '}
                    <span className="text-sky-300 font-black">
                      ({p.priceDiamonds.toLocaleString('pt-BR')} ◆)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {p.category} · {p.utilityType}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUpdateProductPrice(p)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 cursor-pointer"
                  >
                    Preço
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleProduct(p, 'featured')}
                    className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                      p.featured
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        : 'bg-white/5 border-white/15 text-slate-400'
                    }`}
                  >
                    {p.featured ? 'Destaque ★' : 'Normal'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleProduct(p, 'active')}
                    className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                      p.active
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    }`}
                  >
                    {p.active ? 'Ativo' : 'Oculto'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteProduct(p)}
                    className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-300 cursor-pointer"
                    aria-label={`Remover ${p.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. OFFERS & CAMPAIGN */}
      {subTab === 'offers' && overview && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateOffer}
            className="rounded-xl border border-rose-400/35 bg-[#120E1E] p-4 space-y-3 text-xs"
          >
            <h3 className="font-black uppercase text-rose-200">
              Criar Oferta Real por Tempo Limitado (Horário do Servidor)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <select
                value={offerProductId}
                onChange={(e) => setOfferProductId(e.target.value)}
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              >
                {overview.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.priceDiamonds} ◆)
                  </option>
                ))}
              </select>
              <input
                value={offerLabel}
                onChange={(e) => setOfferLabel(e.target.value)}
                placeholder="Etiqueta da oferta"
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              />
              <input
                type="number"
                min={1}
                value={offerPromoPrice}
                onChange={(e) => setOfferPromoPrice(e.target.value)}
                placeholder="Preço promo"
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              />
              <input
                type="number"
                min={1}
                value={offerHours}
                onChange={(e) => setOfferHours(e.target.value)}
                placeholder="Duração (horas)"
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-black cursor-pointer"
            >
              Ativar Oferta Real
            </button>
          </form>

          {overview.timedOffers.length > 0 && (
            <div className="space-y-2 text-xs">
              {overview.timedOffers.map((o) => {
                const prod = overview.products.find((p) => p.id === o.productId);
                return (
                  <div
                    key={o.id}
                    className="rounded-xl border border-white/10 bg-[#120E1E] px-4 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-rose-200">
                        {o.label} — {prod?.name ?? o.productId} ({o.promoPriceDiamonds} ◆)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Termina em {new Date(o.endAt).toLocaleString('pt-BR')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteOffer(o.id)}
                      className="px-3 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold cursor-pointer"
                    >
                      Encerrar
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={handleSaveEconomyConfig}
            className="rounded-xl border border-amber-400/35 bg-[#120E1E] p-4 space-y-3 text-xs"
          >
            <h3 className="font-black uppercase text-amber-200">Banner da Campanha Comercial</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                value={campaignTitle}
                onChange={(e) => setCampaignTitle(e.target.value)}
                placeholder="Título da campanha"
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              />
              <input
                value={campaignSubtitle}
                onChange={(e) => setCampaignSubtitle(e.target.value)}
                placeholder="Subtítulo"
                className="rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
              />
              <div className="flex items-center gap-2">
                <input
                  value={campaignColor}
                  onChange={(e) => setCampaignColor(e.target.value)}
                  className="w-28 rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
                />
                <label className="flex items-center gap-1.5 text-slate-200">
                  <input
                    type="checkbox"
                    checked={campaignActive}
                    onChange={(e) => setCampaignActive(e.target.checked)}
                  />
                  Ativa
                </label>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-amber-500 text-[#0B0812] font-black cursor-pointer"
            >
              Salvar Campanha
            </button>
          </form>
        </div>
      )}

      {/* 4. PACKS & CAPS */}
      {subTab === 'packs' && overview && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveEconomyConfig}
            className="rounded-xl border border-emerald-400/35 bg-[#120E1E] p-4 space-y-3 text-xs"
          >
            <h3 className="font-black uppercase text-emerald-200">
              Controle Anti-Inflação de Diamantes Gratuitos
            </h3>
            <p className="text-slate-400">
              Limites aplicados aos novos resgates. Reduzir os tetos nunca remove diamantes já conquistados pelos jogadores.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-400">Teto Diário</span>
                <input
                  type="number"
                  min={0}
                  value={dailyCap}
                  onChange={(e) => setDailyCap(e.target.value)}
                  className="w-full rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Teto Semanal</span>
                <input
                  type="number"
                  min={0}
                  value={weeklyCap}
                  onChange={(e) => setWeeklyCap(e.target.value)}
                  className="w-full rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Multiplicador Evento</span>
                <input
                  type="number"
                  step="0.25"
                  min={1}
                  max={3}
                  value={eventBonusMult}
                  onChange={(e) => setEventBonusMult(e.target.value)}
                  className="w-full rounded-lg bg-[#09070F] border border-white/15 px-3 py-2 text-slate-100"
                />
              </label>
              <label className="flex items-center gap-2 pt-5">
                <input
                  type="checkbox"
                  checked={freeEnabled}
                  onChange={(e) => setFreeEnabled(e.target.checked)}
                />
                <span className="font-bold text-slate-200">Resgates Grátis Ativos</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-emerald-500 text-[#05140E] font-black cursor-pointer"
            >
              Salvar Tetos Anti-Inflação
            </button>
          </form>

          <div className="space-y-2 text-xs">
            <h3 className="font-black uppercase text-sky-200">Pacotes de Diamantes Configuráveis</h3>
            {overview.packs.map((pack) => (
              <div
                key={pack.id}
                className="rounded-xl border border-white/10 bg-[#120E1E] px-4 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="font-extrabold text-amber-100">
                    {pack.name} — {pack.baseDiamonds} + {pack.bonusDiamonds} bônus ({pack.priceLabel})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Bônus Promo: +{pack.promoMultiplierPct}% · SKU: {pack.sku}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleSavePack(
                        pack,
                        pack.promoMultiplierPct > 0 ? 0 : 25,
                        pack.active
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/45 text-sky-200 font-bold cursor-pointer"
                  >
                    {pack.promoMultiplierPct > 0 ? 'Remover +25% Bônus' : 'Aplicar +25% Bônus'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSavePack(pack, pack.promoMultiplierPct, !pack.active)}
                    className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      pack.active
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    }`}
                  >
                    {pack.active ? 'Ativo' : 'Pausado'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. AUDIT & LEDGER */}
      {subTab === 'audit' && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="rounded-xl border border-white/10 bg-[#120E1E] p-4 space-y-2">
            <h3 className="font-black uppercase text-sky-200">Histórico Global de Diamantes</h3>
            <div className="space-y-1.5 max-h-80 overflow-y-auto">
              {overview.recentLedger.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg bg-black/30 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-200">
                      {entry.playerId} — {entry.itemName ?? entry.origin}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {entry.type} · {entry.status} · {new Date(entry.timestamp).toLocaleString('pt-BR')}
                    </div>
                  </div>
                  <div className="font-black text-sky-300">
                    {entry.type === 'spend' ? '-' : '+'}
                    {entry.amount}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#120E1E] p-4 space-y-2">
            <h3 className="font-black uppercase text-amber-200">Logs Administrativos</h3>
            <div className="space-y-1.5 max-h-80 overflow-y-auto">
              {overview.auditLogs.map((log) => (
                <div key={log.id} className="rounded-lg bg-black/30 px-3 py-2 space-y-0.5">
                  <div className="font-bold text-amber-200 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    {log.action} ({log.target})
                  </div>
                  <div className="text-[11px] text-slate-300">{log.details}</div>
                  <div className="text-[10px] text-slate-500">
                    {log.adminEmail} · {new Date(log.timestamp).toLocaleString('pt-BR')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {editingPriceProduct && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editar preço em diamantes"
          onClick={() => !busy && setEditingPriceProduct(null)}
        >
          <form
            onSubmit={handleConfirmProductPrice}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-amber-400/35 bg-[#120E1E] p-5 shadow-2xl space-y-4"
          >
            <div>
              <h3 className="text-sm font-black uppercase tracking-wide text-amber-200">
                Alterar Preço em Diamantes
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                Produto: <strong className="text-white">{editingPriceProduct.name}</strong>
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Novo preço (diamantes)
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                autoFocus
                value={editingPriceValue}
                onChange={(e) => setEditingPriceValue(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-black/40 px-3 py-2 text-sm font-bold text-white outline-none focus:border-amber-400/70"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingPriceProduct(null)}
                className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-amber-500/90 hover:bg-amber-400 text-xs font-black text-[#120E1E] cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Salvando...' : 'Salvar Preço'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
