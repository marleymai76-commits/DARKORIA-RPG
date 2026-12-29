import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  Gem,
  History,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  XCircle,
} from 'lucide-react';
import type {
  PlayBillingProductConfig,
  PlayProductGroup,
  PlayStoreLocalizedProduct,
} from '../data/playBillingCatalog';
import {
  connectPlayBilling,
  fetchOfficialPlayCatalog,
  fetchOfficialPlayHistory,
  isPlayBillingBridgeAvailable,
  purchaseOfficialPlayProduct,
  restoreOfficialPlayPurchases,
  type PlayBillingTransactionItem,
} from '../services/googlePlayBilling';

interface PlayBillingStorePanelProps {
  onDeliverVerifiedReward?: (reward: {
    crystalsGranted: number;
    goldGranted: number;
    cosmeticId: string | null;
    cosmeticLabel: string | null;
    seasonPassId: string | null;
  }) => Promise<void> | void;
}

const GROUP_META: Record<
  PlayProductGroup,
  { label: string; icon: typeof Gem; accent: string }
> = {
  crystals: { label: 'Cristais (Consumíveis)', icon: Gem, accent: 'text-sky-300' },
  gold: { label: 'Ouro (Consumíveis)', icon: Coins, accent: 'text-amber-300' },
  cosmetics: { label: 'Cosméticos Permanentes', icon: Sparkles, accent: 'text-purple-300' },
  season_pass: { label: 'Passe de Temporada', icon: Ticket, accent: 'text-emerald-300' },
};

const STATUS_BADGE: Record<string, string> = {
  PURCHASED: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  PENDING: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  CANCELED: 'bg-slate-500/20 text-slate-300 border-slate-400/35',
  REFUNDED: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  REVOKED: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
};

export function PlayBillingStorePanel({ onDeliverVerifiedReward }: PlayBillingStorePanelProps) {
  const [products, setProducts] = useState<PlayBillingProductConfig[]>([]);
  const [prices, setPrices] = useState<Record<string, PlayStoreLocalizedProduct>>({});
  const [serverConfigured, setServerConfigured] = useState(false);
  const [bridgeAvailable, setBridgeAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [confirmProduct, setConfirmProduct] = useState<PlayBillingProductConfig | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'pending' | 'err';
    message: string;
  } | null>(null);
  const [history, setHistory] = useState<PlayBillingTransactionItem[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const available = isPlayBillingBridgeAvailable();
      setBridgeAvailable(available);
      if (available) {
        await connectPlayBilling();
      }
      const [catalogRes, hist] = await Promise.all([
        fetchOfficialPlayCatalog(),
        fetchOfficialPlayHistory(),
      ]);
      setProducts(catalogRes.products);
      setPrices(catalogRes.localizedPrices);
      setServerConfigured(catalogRes.serverConfigured);
      setHistory(hist);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleConfirmPurchase = async () => {
    if (!confirmProduct) return;
    const product = confirmProduct;
    setConfirmProduct(null);
    setBusyProductId(product.productId);
    setFeedback(null);

    try {
      const res = await purchaseOfficialPlayProduct(product.productId);
      if (res.status === 'PENDING') {
        setFeedback({ tone: 'pending', message: res.message });
      } else if (res.ok && res.delivered) {
        if (res.reward && onDeliverVerifiedReward) {
          await onDeliverVerifiedReward(res.reward);
        }
        setFeedback({ tone: 'ok', message: res.message });
      } else {
        setFeedback({ tone: 'err', message: res.message });
      }
      setHistory(await fetchOfficialPlayHistory());
    } finally {
      setBusyProductId(null);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    setFeedback(null);
    try {
      const res = await restoreOfficialPlayPurchases();
      setFeedback({ tone: res.ok ? 'ok' : 'err', message: res.message });
      setHistory(await fetchOfficialPlayHistory());
    } finally {
      setRestoring(false);
    }
  };

  const groups: PlayProductGroup[] = ['crystals', 'gold', 'cosmetics', 'season_pass'];

  // Beta na web: sem ponte nativa da Play Store nao ha compra real.
  // Mostrar catalogo com botao Comprar prometia o que nao existe
  // (auditoria beta 2026-12-29) — selo honesto igual aos pacotes.
  if (!loading && !bridgeAvailable) {
    return (
      <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#161024] via-[#100b1a] to-[#0a0812] p-4 text-center">
        <p className="text-sm font-bold text-amber-200">Loja de cristais e ouro</p>
        <p className="mt-1 text-xs text-slate-300">
          Em breve — na fase beta nada é vendido com dinheiro real. Jogue,
          complete missões e ganhe ouro e cristais dentro do jogo.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Official Google Play Header */}
      <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#161024] via-[#100b1a] to-[#0a0812] p-4 shadow-[0_10px_28px_rgba(0,0,0,0.55)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl border border-amber-400/45 bg-amber-500/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-amber-100">
                Loja Oficial Google Play Billing
              </h3>
              <p className="text-xs text-slate-300/90 mt-0.5">
                Pagamentos digitais processados exclusivamente pela Google Play Store. Ovos e dragões ancestrais não são vendidos por dinheiro real.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestore}
              disabled={restoring}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-100 transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${restoring ? 'animate-spin' : ''}`} />
              <span>{restoring ? 'Recuperando...' : 'Recuperar Compras'}</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          <span
            className={`rounded-md border px-2 py-0.5 font-semibold ${
              bridgeAvailable
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            {bridgeAvailable
              ? 'Ponte Android conectada'
              : 'Aguardando aplicativo Android (Play Store)'}
          </span>
          <span
            className={`rounded-md border px-2 py-0.5 font-semibold ${
              serverConfigured
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-400/35 bg-slate-500/15 text-slate-200'
            }`}
          >
            {serverConfigured
              ? 'Validação Google Play API ativa'
              : 'Servidor aguardando credenciais Google Play'}
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-2.5 ${
            feedback.tone === 'ok'
              ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-100'
              : feedback.tone === 'pending'
                ? 'border-amber-400/55 bg-amber-950/60 text-amber-100'
                : 'border-rose-400/50 bg-rose-950/60 text-rose-100'
          }`}
        >
          {feedback.tone === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
          ) : feedback.tone === 'pending' ? (
            <Clock className="w-4 h-4 shrink-0 text-amber-300" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0 text-rose-300" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Product Groups */}
      {loading ? (
        <div className="rounded-2xl border border-amber-500/20 bg-[#0d0916]/80 p-8 text-center text-sm text-slate-300">
          Consultando catálogo oficial Google Play...
        </div>
      ) : (
        groups.map((groupKey) => {
          const groupProducts = products.filter((p) => p.group === groupKey);
          if (groupProducts.length === 0) return null;
          const meta = GROUP_META[groupKey];
          const Icon = meta.icon;

          return (
            <section key={groupKey} className="space-y-3">
              <div className="flex items-center gap-2">
                <Icon className={`w-4 h-4 ${meta.accent}`} />
                <h4 className="font-display text-sm sm:text-base font-bold text-amber-100 tracking-wide">
                  {meta.label}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {groupProducts.map((product) => {
                  const localized = prices[product.productId];
                  const officialPrice = localized?.formattedPrice ?? null;
                  const isBusy = busyProductId === product.productId;

                  return (
                    <div
                      key={product.productId}
                      className="rounded-2xl border border-amber-400/30 bg-gradient-to-b from-[#171126] to-[#0c0914] p-4 flex flex-col justify-between gap-4 shadow-[0_8px_22px_rgba(0,0,0,0.5)]"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300/80">
                            {product.productId}
                          </span>
                          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-black/45 border border-white/15 text-slate-300">
                            {product.kind === 'consumable'
                              ? 'Consumível'
                              : product.kind === 'non_consumable'
                                ? 'Permanente'
                                : 'Temporada'}
                          </span>
                        </div>
                        <h5 className="font-display text-base font-bold text-slate-50">
                          {localized?.playTitle || product.title}
                        </h5>
                        <p className="text-xs text-slate-300/85 leading-relaxed">
                          {localized?.playDescription || product.description}
                        </p>

                        <div className="pt-1 flex flex-wrap gap-1.5 text-[11px]">
                          {product.crystalsAmount > 0 && (
                            <span className="rounded-md bg-sky-500/15 border border-sky-400/35 px-2 py-0.5 font-semibold text-sky-200">
                              +{product.crystalsAmount.toLocaleString('pt-BR')} Cristais
                            </span>
                          )}
                          {product.goldAmount > 0 && (
                            <span className="rounded-md bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 font-semibold text-amber-200">
                              +{product.goldAmount.toLocaleString('pt-BR')} Ouro
                            </span>
                          )}
                          {product.cosmeticLabel && (
                            <span className="rounded-md bg-purple-500/15 border border-purple-400/35 px-2 py-0.5 font-semibold text-purple-200">
                              {product.cosmeticLabel}
                            </span>
                          )}
                          {product.seasonId && (
                            <span className="rounded-md bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 font-semibold text-emerald-200">
                              {product.seasonId}
                            </span>
                          )}
                          {product.crystalsAmount === 0 &&
                            product.goldAmount === 0 &&
                            !product.cosmeticLabel &&
                            !product.seasonId && (
                              <span className="rounded-md bg-black/40 border border-white/15 px-2 py-0.5 text-slate-400">
                                Quantidade definida no painel admin
                              </span>
                            )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                        <div className="text-sm font-bold text-amber-200">
                          {officialPrice ?? (
                            <span className="text-[11px] font-medium text-slate-400">
                              Preço pela Google Play
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmProduct(product)}
                          className="rounded-xl border border-amber-300/70 bg-gradient-to-b from-amber-500/90 to-amber-700/90 hover:brightness-110 px-4 py-2 text-xs font-bold text-[#150f04] shadow-[0_4px_14px_rgba(245,158,11,0.3)] active:scale-95 transition cursor-pointer disabled:opacity-60"
                        >
                          {isBusy ? 'Processando...' : 'Comprar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      {/* Transaction History */}
      <section className="rounded-2xl border border-amber-400/25 bg-[#0c0914]/90 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-amber-300" />
          <h4 className="font-display text-sm font-bold text-amber-100">
            Histórico de Transações Google Play
          </h4>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400">
            Nenhuma transação oficial registrada nesta conta ainda.
          </p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {history.map((tx) => (
              <div
                key={tx.txId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100 truncate">{tx.productId}</div>
                  <div className="text-[11px] text-slate-400 font-mono truncate">
                    {tx.orderId} · {new Date(tx.createdAt).toLocaleString('pt-BR')}
                  </div>
                </div>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                    STATUS_BADGE[tx.status] ?? 'bg-slate-500/20 text-slate-200 border-white/15'
                  }`}
                >
                  {tx.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Confirmation Modal */}
      {confirmProduct && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-amber-400/50 bg-[#120d20] p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
            <h4 className="font-display text-lg font-bold text-amber-100">
              Confirmar Compra
            </h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              Você será direcionado ao checkout oficial da <strong>Google Play Store</strong> para adquirir{' '}
              <strong className="text-amber-200">{confirmProduct.title}</strong> ({confirmProduct.productId}).
            </p>
            <div className="rounded-xl border border-amber-400/25 bg-black/40 px-3 py-2 text-xs text-amber-100 flex justify-between">
              <span>Valor oficial Google Play</span>
              <span className="font-bold">
                {prices[confirmProduct.productId]?.formattedPrice ?? 'Exibido pela Play Store'}
              </span>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmProduct(null)}
                className="rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmPurchase}
                className="rounded-xl border border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 px-4 py-2 text-xs font-bold text-[#140e04] cursor-pointer"
              >
                Continuar na Play Store
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
