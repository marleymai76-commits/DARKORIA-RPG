import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { RefreshCw, Save, ShieldAlert, Undo2 } from 'lucide-react';
import { apiUrl } from '../config/apiConfig';
import type { PlayBillingProductConfig } from '../data/playBillingCatalog';

interface AdminPlayBillingTabProps {
  firebaseUser: User | null;
}

interface BillingMetrics {
  total: number;
  approved: number;
  pending: number;
  refunded: number;
  duplicatesBlocked: number;
  failures: number;
  uniqueBuyers: number;
}

interface AdminTx {
  txId: string;
  orderId: string;
  uid: string;
  email: string;
  productId: string;
  kind: string;
  status: string;
  delivered: boolean;
  consumed: boolean;
  acknowledged: boolean;
  createdAt: number;
  revocationReason?: string;
}

interface BuyerSummary {
  uid: string;
  email: string;
  purchasesCount: number;
  refundsCount: number;
  totalCrystals: number;
  totalGold: number;
  lastPurchaseAt: number;
}

interface AuditEntry {
  id: string;
  timestamp: number;
  event: string;
  uid: string;
  productId?: string;
  orderId?: string;
  details: string;
}

export function AdminPlayBillingTab({ firebaseUser }: AdminPlayBillingTabProps) {
  const [subTab, setSubTab] = useState<'txs' | 'buyers' | 'products' | 'audit'>('txs');
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [metrics, setMetrics] = useState<BillingMetrics | null>(null);
  const [transactions, setTransactions] = useState<AdminTx[]>([]);
  const [buyers, setBuyers] = useState<BuyerSummary[]>([]);
  const [products, setProducts] = useState<PlayBillingProductConfig[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = await firebaseUser?.getIdToken().catch(() => null);
    return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
  }, [firebaseUser]);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setMessage(null);
    try {
      const headers = await authHeaders();
      const [ov, tx, by, pr, au] = await Promise.all([
        fetch(apiUrl('/api/admin/play-billing/overview'), { headers }).then((r) => r.json()),
        fetch(apiUrl('/api/admin/play-billing/transactions'), { headers }).then((r) => r.json()),
        fetch(apiUrl('/api/admin/play-billing/buyers'), { headers }).then((r) => r.json()),
        fetch(apiUrl('/api/admin/play-billing/products'), { headers }).then((r) => r.json()),
        fetch(apiUrl('/api/admin/play-billing/audit'), { headers }).then((r) => r.json()),
      ]);
      if (ov?.ok) {
        setConfigured(Boolean(ov.configured));
        setMetrics(ov.metrics);
      }
      if (tx?.ok) setTransactions(tx.transactions ?? []);
      if (by?.ok) setBuyers(by.buyers ?? []);
      if (pr?.ok) setProducts(pr.products ?? []);
      if (au?.ok) setAuditLogs(au.auditLogs ?? []);
    } catch {
      setMessage('Erro ao carregar dados do Google Play Billing.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, authHeaders]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveProduct = async (product: PlayBillingProductConfig) => {
    setSavingId(product.productId);
    setMessage(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(apiUrl(`/api/admin/play-billing/products/${encodeURIComponent(product.productId)}`), {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          title: product.title,
          description: product.description,
          crystalsAmount: product.crystalsAmount,
          goldAmount: product.goldAmount,
          active: product.active,
          seasonId: product.seasonId,
        }),
      });
      const data = await res.json();
      setMessage(data?.ok ? `Produto ${product.productId} atualizado.` : (data?.message ?? 'Erro ao salvar.'));
      await loadData();
    } finally {
      setSavingId(null);
    }
  };

  const handleRefund = async (orderId: string) => {
    const headers = await authHeaders();
    const res = await fetch(apiUrl('/api/admin/play-billing/refund'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ orderId, reason: 'Reembolso administrativo via painel' }),
    });
    const data = await res.json();
    setMessage(data?.ok ? `Reembolso registrado para ${orderId}.` : (data?.message ?? 'Falha ao reembolsar.'));
    await loadData();
  };

  const updateProductField = <K extends keyof PlayBillingProductConfig>(
    productId: string,
    key: K,
    value: PlayBillingProductConfig[K]
  ) => {
    setProducts((prev) =>
      prev.map((p) => (p.productId === productId ? { ...p, [key]: value } : p))
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-amber-200">
            Google Play Billing — Auditoria & Configuração
          </h3>
          <p className="text-xs text-zinc-400">
            Status API: {configured ? 'Configurada' : 'Aguardando GOOGLE_PLAY_PACKAGE_NAME e GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {message && (
        <div className="rounded-lg border border-amber-400/40 bg-amber-950/50 px-3 py-2 text-xs text-amber-100">
          {message}
        </div>
      )}

      {metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
          {[
            ['Total', metrics.total],
            ['Aprovadas', metrics.approved],
            ['Pendentes', metrics.pending],
            ['Reembolsos', metrics.refunded],
            ['Compradores', metrics.uniqueBuyers],
            ['Duplicadas Bloq.', metrics.duplicatesBlocked],
            ['Falhas', metrics.failures],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-lg border border-white/10 bg-black/40 p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">{label}</div>
              <div className="text-base font-bold text-amber-100 mt-0.5">{val}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-2">
        {(
          [
            ['txs', 'Compras & Entregas'],
            ['buyers', 'Compradores'],
            ['products', 'Config. Produtos (8 SKUs)'],
            ['audit', 'Auditoria & Falhas'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === id
                ? 'bg-amber-500/25 border border-amber-400/60 text-amber-100'
                : 'bg-white/5 border border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'txs' && (
        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {transactions.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4 text-center">Nenhuma transação registrada.</p>
          ) : (
            transactions.map((tx) => (
              <div
                key={tx.txId}
                className="rounded-lg border border-white/10 bg-black/35 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-100">
                    {tx.productId} · <span className="text-amber-300">{tx.status}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono">
                    {tx.orderId} · {tx.email || tx.uid} · Entregue: {tx.delivered ? 'Sim' : 'Não'}
                  </div>
                </div>
                {tx.status === 'PURCHASED' && (
                  <button
                    type="button"
                    onClick={() => void handleRefund(tx.orderId)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>Registrar Reembolso</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'buyers' && (
        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {buyers.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4 text-center">Nenhum comprador registrado.</p>
          ) : (
            buyers.map((b) => (
              <div
                key={b.uid}
                className="rounded-lg border border-white/10 bg-black/35 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-zinc-100">{b.email || b.uid}</div>
                  <div className="text-[11px] text-zinc-400 font-mono">{b.uid}</div>
                </div>
                <div className="text-right text-[11px] text-zinc-300">
                  <div>{b.purchasesCount} compras · {b.refundsCount} reembolsos</div>
                  <div className="text-amber-300">
                    {b.totalCrystals} cristais · {b.totalGold} ouro
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'products' && (
        <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
          {products.map((p) => (
            <div key={p.productId} className="rounded-lg border border-amber-400/25 bg-black/35 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-amber-200">{p.productId}</span>
                <span className="text-[10px] uppercase text-zinc-400">{p.kind}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-400">Cristais</span>
                  <input
                    type="number"
                    min={0}
                    value={p.crystalsAmount}
                    onChange={(e) => updateProductField(p.productId, 'crystalsAmount', Number(e.target.value) || 0)}
                    className="rounded bg-black/60 border border-white/15 px-2 py-1 text-zinc-100"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-400">Ouro</span>
                  <input
                    type="number"
                    min={0}
                    value={p.goldAmount}
                    onChange={(e) => updateProductField(p.productId, 'goldAmount', Number(e.target.value) || 0)}
                    className="rounded bg-black/60 border border-white/15 px-2 py-1 text-zinc-100"
                  />
                </label>
                <label className="flex items-center gap-2 pt-4">
                  <input
                    type="checkbox"
                    checked={p.active}
                    onChange={(e) => updateProductField(p.productId, 'active', e.target.checked)}
                  />
                  <span className="text-zinc-200">Ativo na loja</span>
                </label>
                <div className="flex items-end justify-end">
                  <button
                    type="button"
                    disabled={savingId === p.productId}
                    onClick={() => void handleSaveProduct(p)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1.5 font-semibold text-amber-100 hover:bg-amber-500/30 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingId === p.productId ? 'Salvando...' : 'Salvar'}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'audit' && (
        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4 text-center">Nenhum evento de auditoria.</p>
          ) : (
            auditLogs.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-white/10 bg-black/35 p-2.5 text-xs flex items-start gap-2"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-300 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-amber-200">
                    {entry.event}{' '}
                    <span className="text-zinc-400 font-normal">
                      · {new Date(entry.timestamp).toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <div className="text-zinc-300">{entry.details}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
