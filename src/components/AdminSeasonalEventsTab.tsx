import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Edit3,
  Eye,
  History,
  Power,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_EVENT_DURATION_DAYS,
  SEASONAL_EVENTS_CATALOG,
  type SeasonalEventDef,
  type SeasonalEventsServerState,
} from '../data/seasonalEventsCatalog';

interface AdminSeasonalEventsTabProps {
  firebaseUser: User | null;
}

type ManagerSubTab = 'events' | 'schedule' | 'history';

function formatCountdown(endsAtMs: number | null, serverNowMs: number): string {
  if (!endsAtMs) return '—';
  const diffSec = Math.max(0, Math.floor((endsAtMs - serverNowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  return `${days}d ${hours}h restantes`;
}

function formatDate(ms: number | null): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdminSeasonalEventsTab({ firebaseUser }: AdminSeasonalEventsTabProps) {
  const [subTab, setSubTab] = useState<ManagerSubTab>('events');
  const [serverNowMs, setServerNowMs] = useState<number>(() => Date.now());
  const [state, setState] = useState<SeasonalEventsServerState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Deactivate confirmation modal
  const [confirmDeactivate, setConfirmDeactivate] = useState<SeasonalEventDef | null>(null);
  const [deactivateReason, setDeactivateReason] = useState('');

  // Edit config modal
  const [editing, setEditing] = useState<{ def: SeasonalEventDef; desc: string; days: number } | null>(null);

  // Preview modal
  const [previewing, setPreviewing] = useState<SeasonalEventDef | null>(null);

  // Scheduling state
  const [scheduleEventId, setScheduleEventId] = useState(SEASONAL_EVENTS_CATALOG[0].id);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleDays, setScheduleDays] = useState(DEFAULT_EVENT_DURATION_DAYS);

  const authHeaders = useCallback(async (): Promise<HeadersInit> => {
    const token = firebaseUser ? await firebaseUser.getIdToken() : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [firebaseUser]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/admin/seasonal-events', { headers });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data?.error || 'Não foi possível carregar os eventos sazonais.');
        setLoading(false);
        return;
      }
      setServerNowMs(data.serverNowMs ?? Date.now());
      setState(data.state);
    } catch {
      setFeedback('Erro de conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const callAction = async (
    eventId: string,
    path: string,
    method: 'POST' | 'PATCH',
    body?: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusyId(eventId);
    setFeedback(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data?.error || 'Falha ao executar ação administrativa.');
        return;
      }
      setServerNowMs(data.serverNowMs ?? Date.now());
      setState(data.state);
      if (successMsg) setFeedback(successMsg);
    } catch {
      setFeedback('Erro de rede ao salvar no servidor.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !state) {
    return (
      <div className="p-6 text-center text-sm text-slate-300">
        Carregando Gerenciador de Eventos Sazonais...
      </div>
    );
  }

  const activeCount = state
    ? Object.values(state.events).filter((e) => e.status === 'active').length
    : 0;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#140F20] border border-amber-500/35 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-amber-200 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-300" />
            Gerenciador de Eventos Sazonais (12 Eventos Mensais)
          </h2>
          <p className="text-xs text-slate-400">
            Duração padrão: 30 dias (controlado pelo servidor) · Ativos agora: <strong className="text-emerald-300">{activeCount}/12</strong> · Sem ovos/dragões nos drops
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'events', label: 'Eventos (12)', icon: Power },
              { id: 'schedule', label: 'Programação Mensal', icon: Calendar },
              { id: 'history', label: `Histórico & Auditoria (${state?.history.length ?? 0})`, icon: History },
            ] as { id: ManagerSubTab; label: string; icon: typeof Power }[]
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                  subTab === t.id
                    ? 'bg-amber-500 border-amber-300 text-[#0B0812]'
                    : 'bg-[#1A132B] border-white/10 text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => void fetchAll()}
            className="p-1.5 rounded-lg bg-[#1A132B] border border-white/15 text-slate-300 hover:text-white cursor-pointer"
            title="Atualizar do servidor"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-amber-950/50 border border-amber-500/40 px-4 py-2.5 text-xs text-amber-200">
          {feedback}
        </div>
      )}

      {/* SUBTAB: 12 EVENTS */}
      {subTab === 'events' && state && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {SEASONAL_EVENTS_CATALOG.map((def) => {
            const rt = state.events[def.id];
            const isActive = rt?.status === 'active';
            const isScheduled = rt?.status === 'scheduled';
            const isBusy = busyId === def.id;

            return (
              <article
                key={def.id}
                className="rounded-2xl bg-[#120F1D] border p-4 space-y-3"
                style={{ borderColor: isActive ? `${def.accentColor}99` : 'rgba(255,255,255,0.1)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-amber-100 truncate">
                      {def.name}
                    </h3>
                    <div className="text-[11px] text-slate-400">
                      ID: {def.id} · Regiões: {def.regions.join(', ')}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border shrink-0 ${
                      isActive
                        ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-300'
                        : isScheduled
                          ? 'bg-sky-950/60 border-sky-400/50 text-sky-300'
                          : 'bg-black/40 border-white/15 text-slate-400'
                    }`}
                  >
                    {isActive ? 'Ativo' : isScheduled ? 'Programado' : 'Desligado'}
                  </span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {rt?.customDescription || def.description}
                </p>

                <div className="text-[11px] bg-black/30 border border-white/10 rounded-lg p-2.5 space-y-1 text-slate-300">
                  <div>
                    <strong className="text-amber-300">Mapas 7×7:</strong>{' '}
                    {def.compatibleCoords.join(', ')}
                  </div>
                  <div>
                    <strong className="text-sky-300">Atividades:</strong>{' '}
                    {def.activities.join(' · ')}
                  </div>
                  {isActive && (
                    <div className="text-emerald-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {formatCountdown(rt.endsAtMs, serverNowMs)} (encerra {formatDate(rt.endsAtMs)})
                    </div>
                  )}
                  {isScheduled && (
                    <div className="text-sky-300">
                      Agendado para iniciar em: {formatDate(rt.scheduledStartAtMs)} ({rt.durationDays}d)
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                  {!isActive ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void callAction(
                          def.id,
                          `/api/admin/seasonal-events/${def.id}/activate`,
                          'POST',
                          { durationDays: rt?.durationDays ?? DEFAULT_EVENT_DURATION_DAYS },
                          `${def.name} ativado por ${rt?.durationDays ?? 30} dias!`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Ativar (30d)
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setConfirmDeactivate(def);
                          setDeactivateReason('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Desativar
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void callAction(
                            def.id,
                            `/api/admin/seasonal-events/${def.id}/renew`,
                            'POST',
                            { extraDays: 30 },
                            `${def.name} renovado por +30 dias!`
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Renovar +30d
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        def,
                        desc: rt?.customDescription || def.description,
                        days: rt?.durationDays ?? DEFAULT_EVENT_DURATION_DAYS,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#1C162B] border border-white/15 text-xs text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewing(def)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1C162B] border border-white/15 text-xs text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> Pré-visualizar
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* SUBTAB: PROGRAMAÇÃO MENSAL */}
      {subTab === 'schedule' && state && (
        <div className="rounded-2xl bg-[#120F1D] border border-sky-500/30 p-4 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold text-sky-200">
              Programação Mensal Opcional
            </h3>
            <p className="text-xs text-slate-400">
              Nenhum evento é ativado automaticamente na virada do mês sem sua programação explícita.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <select
              value={scheduleEventId}
              onChange={(e) => setScheduleEventId(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#0B0814] border border-white/15 text-slate-100"
            >
              {SEASONAL_EVENTS_CATALOG.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              type="datetime-local"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#0B0814] border border-white/15 text-slate-100"
            />
            <input
              type="number"
              min={1}
              max={90}
              value={scheduleDays}
              onChange={(e) => setScheduleDays(Number(e.target.value) || 30)}
              className="px-3 py-2 rounded-lg bg-[#0B0814] border border-white/15 text-slate-100"
              placeholder="Dias (padrão 30)"
            />
            <button
              type="button"
              onClick={() => {
                const startAtMs = scheduleDate ? new Date(scheduleDate).getTime() : 0;
                if (!startAtMs || startAtMs <= Date.now()) {
                  setFeedback('Escolha uma data e hora no futuro.');
                  return;
                }
                void callAction(
                  scheduleEventId,
                  `/api/admin/seasonal-events/${scheduleEventId}/schedule`,
                  'POST',
                  { startAtMs, durationDays: scheduleDays },
                  'Evento programado com sucesso!'
                );
              }}
              className="px-3 py-2 rounded-lg bg-amber-500 border border-amber-300 text-[#0B0812] font-bold cursor-pointer"
            >
              Programar Evento
            </button>
          </div>
        </div>
      )}

      {/* SUBTAB: HISTÓRICO & AUDITORIA */}
      {subTab === 'history' && state && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-2xl bg-[#120F1D] border border-white/10 p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-amber-200">
              Ocorrências Encerradas ({state.history.length})
            </h3>
            {state.history.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma ocorrência encerrada ainda.</p>
            ) : (
              state.history.map((h) => (
                <div
                  key={h.occurrenceId}
                  className="rounded-lg bg-[#0B0814] border border-white/10 p-2.5 text-xs space-y-0.5"
                >
                  <div className="font-bold text-amber-100">{h.eventName}</div>
                  <div className="text-[11px] text-slate-400">
                    {formatDate(h.startedAtMs)} → {formatDate(h.closedAtMs)} · {h.closureReason}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Ativado por: {h.activatedBy} · Encerrado por: {h.closedBy}
                    {h.manualReason ? ` · Motivo: ${h.manualReason}` : ''}
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="rounded-2xl bg-[#120F1D] border border-white/10 p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-sky-200">
              Logs de Auditoria ({state.auditLogs.length})
            </h3>
            {state.auditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma ação registrada ainda.</p>
            ) : (
              state.auditLogs.slice(0, 40).map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg bg-[#0B0814] border border-white/10 p-2.5 text-xs space-y-0.5"
                >
                  <div className="font-semibold text-slate-100">
                    [{log.action}] {log.eventName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {log.adminEmail} · {formatDate(log.timestampMs)}
                  </div>
                  <div className="text-[10px] text-slate-300">{log.details}</div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* CONFIRM DEACTIVATE MODAL */}
      {confirmDeactivate && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#160E20] border border-rose-500/50 p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-rose-300 font-display text-base font-bold">
              <ShieldAlert className="w-5 h-5" />
              Confirmar Desativação
            </div>
            <p className="text-slate-200 leading-relaxed">
              Deseja desligar <strong>{confirmDeactivate.name}</strong> agora? Novas entradas serão interrompidas imediatamente, mas recompensas já conquistadas pelos jogadores e o histórico serão preservados.
            </p>
            <input
              type="text"
              value={deactivateReason}
              onChange={(e) => setDeactivateReason(e.target.value)}
              placeholder="Motivo (opcional, registrado na auditoria)"
              className="w-full px-3 py-2 rounded-lg bg-[#0B0814] border border-white/15 text-slate-100"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeactivate(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmDeactivate;
                  setConfirmDeactivate(null);
                  void callAction(
                    target.id,
                    `/api/admin/seasonal-events/${target.id}/deactivate`,
                    'POST',
                    { reason: deactivateReason },
                    `${target.name} desativado com segurança.`
                  );
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
              >
                Confirmar Desativação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT CONFIG MODAL */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#160E20] border border-amber-500/45 p-5 space-y-3 text-xs">
            <h3 className="font-display text-base font-bold text-amber-200">
              Editar: {editing.def.name}
            </h3>
            <textarea
              rows={3}
              value={editing.desc}
              onChange={(e) => setEditing({ ...editing, desc: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0814] border border-white/15 text-slate-100"
            />
            <label className="block text-slate-300">
              Duração padrão (dias):
              <input
                type="number"
                min={1}
                max={90}
                value={editing.days}
                onChange={(e) => setEditing({ ...editing, days: Number(e.target.value) || 30 })}
                className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0B0814] border border-white/15 text-slate-100"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = editing;
                  setEditing(null);
                  void callAction(
                    target.def.id,
                    `/api/admin/seasonal-events/${target.def.id}/config`,
                    'PATCH',
                    { customDescription: target.desc, durationDays: target.days },
                    'Configuração atualizada!'
                  );
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-[#0B0812] font-bold cursor-pointer"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW MODAL */}
      {previewing && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#160E20] border p-5 space-y-3 text-xs" style={{ borderColor: previewing.accentColor }}>
            <h3 className="font-display text-lg font-bold" style={{ color: previewing.accentColor }}>
              {previewing.name}
            </h3>
            <p className="text-slate-200 leading-relaxed">{previewing.description}</p>
            <div className="text-slate-300">
              <strong>Atividades:</strong> {previewing.activities.join(', ')}
            </div>
            <div className="text-slate-300">
              <strong>Recompensas:</strong> {previewing.rewardsSummary.join(', ')} (Sem ovos/dragões)
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setPreviewing(null)}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-[#0B0812] font-bold cursor-pointer"
              >
                Fechar Prévia
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
