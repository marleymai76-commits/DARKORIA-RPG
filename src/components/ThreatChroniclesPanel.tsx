import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Crown,
  History,
  MapPin,
  ScrollText,
  Shield,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  BestiaryRegionId,
  EXPANDED_CREATURE_MAP,
  MAP_BESTIARY_ECOLOGY,
  MapBestiaryEcology,
  REGIONAL_BOSSES,
  REGIONAL_BOSS_EVENTS,
} from '../data/bestiaryExpansion';
import {
  BOSS_STATE_COLORS,
  BOSS_STATE_LABELS,
  MAX_CONCURRENT_ACTIVE_BOSS_EVENTS,
  REGION_AWAKENING_ENVIRONMENT,
  buildRegionalAlertPayload,
  countActiveBossEvents,
  getNextRecommendedState,
  transitionBossState,
} from '../data/bossAwakeningSystem';
import {
  ThreatChroniclesState,
  ThreatOutcome,
  filterThreatHistory,
  loadThreatChroniclesState,
  paginateThreatHistory,
  recordBossOutcome,
  recordHuntParticipationStart,
  saveThreatChroniclesState,
} from '../data/threatChroniclesStore';
import { WORLD_BIOME_META } from '../data/worldMap';
import { audioEngine } from '../services/audio';

interface ThreatChroniclesPanelProps {
  playerId: string;
}

type ChroniclesTab = 'active' | 'history' | 'bosses' | 'my_hunts' | 'map';

const REGION_LABEL: Record<BestiaryRegionId, string> = {
  volcanic: 'Vulcânica (Ignar)',
  glacial: 'Glacial (Glacius)',
  ancestral_forest: 'Floresta Ancestral (Sylvara)',
  shadow: 'Sombria (Noxar)',
  celestial: 'Celestial (Aetherion)',
};

const OUTCOME_LABEL: Record<ThreatOutcome, { label: string; className: string }> = {
  vitoria: { label: 'Vitória', className: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/50' },
  derrota: { label: 'Derrota', className: 'text-rose-300 border-rose-500/40 bg-rose-950/50' },
  encerramento: { label: 'Encerrado', className: 'text-slate-300 border-slate-500/40 bg-black/40' },
  expiracao: { label: 'Expirado', className: 'text-amber-300 border-amber-500/40 bg-amber-950/40' },
};

function formatTimestamp(ms: number): string {
  try {
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ThreatChroniclesPanel({ playerId }: ThreatChroniclesPanelProps) {
  const [subTab, setSubTab] = useState<ChroniclesTab>('active');
  const [state, setState] = useState<ThreatChroniclesState>(() =>
    loadThreatChroniclesState()
  );
  const [notice, setNotice] = useState<string | null>(null);

  // History filters & pagination
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | ThreatOutcome>('all');
  const [regionFilter, setRegionFilter] = useState<'all' | BestiaryRegionId>('all');
  const [bossFilter, setBossFilter] = useState<string>('all');
  const [historyPage, setHistoryPage] = useState(1);

  // Map selection
  const [selectedMap, setSelectedMap] = useState<MapBestiaryEcology | null>(
    () => MAP_BESTIARY_ECOLOGY.find((m) => m.coordsKey === '0,0') ?? MAP_BESTIARY_ECOLOGY[0] ?? null
  );

  // Persist real state changes
  useEffect(() => {
    saveThreatChroniclesState(state);
  }, [state]);

  const activeBossEvents = useMemo(() => {
    return Object.values(state.registry).filter(
      (rt) =>
        rt.state === 'awakening_signs' ||
        rt.state === 'regional_threat' ||
        rt.state === 'boss_awakened' ||
        rt.state === 'hunt_active'
    );
  }, [state.registry]);

  const activeByCoords = useMemo(() => {
    const map = new Map<string, (typeof activeBossEvents)[number]>();
    for (const rt of activeBossEvents) {
      map.set(rt.coordsKey, rt);
    }
    return map;
  }, [activeBossEvents]);

  const filteredHistory = useMemo(
    () =>
      filterThreatHistory(state.history, {
        outcome: outcomeFilter,
        region: regionFilter,
        bossId: bossFilter,
      }),
    [state.history, outcomeFilter, regionFilter, bossFilter]
  );

  const pagedHistory = useMemo(
    () => paginateThreatHistory(filteredHistory, historyPage, 8),
    [filteredHistory, historyPage]
  );

  const activeCount = countActiveBossEvents(state.registry);

  const handleOpenMapAt = (coordsKey: string) => {
    const tile = MAP_BESTIARY_ECOLOGY.find((m) => m.coordsKey === coordsKey);
    if (tile) {
      setSelectedMap(tile);
      setSubTab('map');
    }
  };

  const handleAdvanceBoss = (bossId: string) => {
    const curr = state.registry[bossId];
    if (!curr) return;
    const nextState = getNextRecommendedState(curr.state);
    const nowMs = Date.now();
    const res = transitionBossState(state.registry, bossId, nextState, nowMs, playerId);
    if (!res.ok) {
      setNotice(res.reason ?? 'Transição não permitida.');
      return;
    }
    let nextChronicles: ThreatChroniclesState = { ...state, registry: res.registry };
    if (nextState === 'hunt_active') {
      nextChronicles = recordHuntParticipationStart(nextChronicles, bossId, nowMs);
    } else if (nextState === 'boss_defeated') {
      const evMeta = REGIONAL_BOSS_EVENTS[bossId];
      nextChronicles = recordBossOutcome(nextChronicles, bossId, 'vitoria', nowMs, {
        playerParticipated: true,
        rewardGold: evMeta?.firstKillBonusGold ?? 0,
        rewardXp: 350,
        firstKillCosmetic: evMeta?.firstKillCosmeticTitle,
      });
    }
    setNotice(null);
    setState(nextChronicles);
  };

  const handleJoinHunt = (bossId: string) => {
    const curr = state.registry[bossId];
    if (!curr) return;
    const nowMs = Date.now();
    if (curr.state === 'boss_awakened') {
      const res = transitionBossState(state.registry, bossId, 'hunt_active', nowMs, playerId);
      if (res.ok) {
        const next = recordHuntParticipationStart({ ...state, registry: res.registry }, bossId, nowMs);
        setState(next);
        setNotice(`Participação registrada na caçada de ${EXPANDED_CREATURE_MAP[bossId]?.name ?? bossId}.`);
      }
      return;
    }
    if (curr.state === 'hunt_active') {
      setNotice('Você já está acompanhando esta caçada em andamento.');
      return;
    }
    handleOpenMapAt(curr.coordsKey);
  };

  return (
    <div className="space-y-4">
      {/* Dark-fantasy parchment & aged-gold header */}
      <section className="rounded-2xl bg-gradient-to-b from-[#1C1426] via-[#130E1C] to-[#0B0812] border border-amber-500/45 p-4 sm:p-5 shadow-[0_12px_32px_rgba(0,0,0,0.65)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shrink-0">
              <ScrollText className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide text-amber-200 truncate">
                Crônicas das Ameaças
              </h2>
              <p className="text-xs text-slate-300">
                Central oficial dos 10 chefes regionais e eventos dinâmicos nos 49 mapas (7×7)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono-num">
            <span className="px-2.5 py-1 rounded-lg bg-black/40 border border-rose-500/35 text-rose-300">
              Ativos: {activeCount}/{MAX_CONCURRENT_ACTIVE_BOSS_EVENTS}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-black/40 border border-amber-500/35 text-amber-200">
              Registros: {state.history.length}
            </span>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-amber-500/20">
          {(
            [
              { id: 'active', label: `Eventos Ativos (${activeBossEvents.length})`, icon: AlertTriangle },
              { id: 'history', label: `Histórico (${state.history.length})`, icon: History },
              { id: 'bosses', label: 'Os 10 Chefes', icon: Crown },
              { id: 'my_hunts', label: 'Minhas Caçadas', icon: Trophy },
              { id: 'map', label: 'Mapa 7×7 (49)', icon: Compass },
            ] as { id: ChroniclesTab; label: string; icon: typeof Crown }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setSubTab(tab.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-amber-500 border-amber-300 text-[#0B0812]'
                    : 'bg-[#171124] border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="text-xs text-amber-200 bg-amber-950/50 border border-amber-500/40 rounded-lg px-3 py-2">
            {notice}
          </div>
        )}
      </section>

      {/* ABA 1: EVENTOS ATIVOS */}
      {subTab === 'active' && (
        <section className="space-y-3">
          {activeBossEvents.length === 0 ? (
            <div className="rounded-2xl bg-[#120F1D] border border-purple-500/25 p-8 text-center space-y-2">
              <Shield className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="font-display text-base font-bold text-slate-200">
                Nenhuma ameaça ativa no momento
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Os 10 chefes regionais estão adormecidos ou em período de reaparição. Você pode acompanhar ou avançar um despertar na aba <strong>Os 10 Chefes</strong>.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeBossEvents.map((rt) => {
                const boss = EXPANDED_CREATURE_MAP[rt.bossId];
                const ev = REGIONAL_BOSS_EVENTS[rt.bossId];
                const alert = buildRegionalAlertPayload(rt);
                const env = REGION_AWAKENING_ENVIRONMENT[rt.region];
                const stateColor = BOSS_STATE_COLORS[rt.state];
                return (
                  <article
                    key={rt.bossId}
                    className="rounded-2xl bg-[#160E1E] border p-4 space-y-3"
                    style={{ borderColor: `${stateColor}77` }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                          {ev?.invasionTag ?? 'Ameaça Regional'} · {alert?.headline}
                        </div>
                        <h3 className="font-display text-base font-bold text-amber-100 mt-0.5">
                          {boss?.name ?? rt.bossId}
                        </h3>
                        <div className="text-[11px] text-slate-300">
                          {REGION_LABEL[rt.region]} · {alert?.mapName} ({rt.coordsKey}) · Nv. {ev?.recommendedLevel ?? 26}
                        </div>
                      </div>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded border shrink-0"
                        style={{
                          borderColor: `${stateColor}88`,
                          color: stateColor,
                          backgroundColor: `${stateColor}1A`,
                        }}
                      >
                        {BOSS_STATE_LABELS[rt.state]}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {boss?.description} — <strong>Clima:</strong> {env.weatherEffect}.
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          handleOpenMapAt(rt.coordsKey);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#19132B] border border-sky-500/40 text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Ver Localização
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          handleJoinHunt(rt.bossId);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 border border-amber-300 text-[#0B0812] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        {rt.state === 'boss_awakened' ? 'Participar da Caçada' : 'Acompanhar Evento'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ABA 2: HISTÓRICO DE AMEAÇAS (Zero fake records) */}
      {subTab === 'history' && (
        <section className="space-y-3">
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3 flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'vitoria', label: 'Vitórias' },
                { id: 'derrota', label: 'Derrotas' },
                { id: 'expiracao', label: 'Expirados' },
              ] as { id: 'all' | ThreatOutcome; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setOutcomeFilter(opt.id);
                  setHistoryPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                  outcomeFilter === opt.id
                    ? 'bg-amber-500 border-amber-300 text-[#0B0812]'
                    : 'bg-black/30 border-white/10 text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <select
              value={regionFilter}
              onChange={(e) => {
                setRegionFilter(e.target.value as 'all' | BestiaryRegionId);
                setHistoryPage(1);
              }}
              className="px-2.5 py-1 rounded-md bg-[#0B0814] border border-white/15 text-xs text-slate-200"
              aria-label="Filtrar por região"
            >
              <option value="all">Todas regiões</option>
              {(Object.keys(REGION_LABEL) as BestiaryRegionId[]).map((r) => (
                <option key={r} value={r}>
                  {REGION_LABEL[r]}
                </option>
              ))}
            </select>

            <select
              value={bossFilter}
              onChange={(e) => {
                setBossFilter(e.target.value);
                setHistoryPage(1);
              }}
              className="px-2.5 py-1 rounded-md bg-[#0B0814] border border-white/15 text-xs text-slate-200"
              aria-label="Filtrar por chefe"
            >
              <option value="all">Todos chefes</option>
              {REGIONAL_BOSSES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {pagedHistory.pageItems.length === 0 ? (
            <div className="rounded-2xl bg-[#120F1D] border border-purple-500/20 p-8 text-center text-xs text-slate-400">
              Nenhum evento concluído registrado ainda. Os registros reais aparecerão automaticamente após o encerramento de caçadas regionais.
            </div>
          ) : (
            <div className="space-y-2.5">
              {pagedHistory.pageItems.map((entry) => {
                const badge = OUTCOME_LABEL[entry.outcome];
                return (
                  <article
                    key={entry.eventInstanceId}
                    className="rounded-xl bg-[#120F1D] border border-white/10 p-3.5 space-y-1.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-display font-bold text-amber-100">
                        {entry.eventName} — {entry.bossName}
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {REGION_LABEL[entry.region]} · {entry.mapName} ({entry.coordsKey}) ·{' '}
                      {formatTimestamp(entry.timestampMs)} · Duração: {entry.durationSec}s
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Participação: {entry.playerParticipated ? 'Sim' : 'Não'} · Recompensas:{' '}
                      {entry.rewardGold} Ouro, {entry.rewardXp} XP
                      {entry.firstKillCosmetic ? ` · Título "${entry.firstKillCosmetic}"` : ''}
                    </div>
                  </article>
                );
              })}

              {pagedHistory.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={pagedHistory.currentPage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded-md bg-[#19132B] border border-white/15 text-xs disabled:opacity-40 cursor-pointer"
                  >
                    Anterior
                  </button>
                  <span className="text-xs font-mono-num text-slate-300">
                    Página {pagedHistory.currentPage} / {pagedHistory.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pagedHistory.currentPage >= pagedHistory.totalPages}
                    onClick={() => setHistoryPage((p) => p + 1)}
                    className="px-3 py-1 rounded-md bg-[#19132B] border border-white/15 text-xs disabled:opacity-40 cursor-pointer"
                  >
                    Próxima
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ABA 3: OS 10 CHEFES REGIONAIS */}
      {subTab === 'bosses' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {REGIONAL_BOSSES.map((boss) => {
            const rt = state.registry[boss.id];
            const ev = REGIONAL_BOSS_EVENTS[boss.id];
            const rec = state.playerStats.perBoss[boss.id];
            const stateColor = BOSS_STATE_COLORS[rt.state];
            const nextState = getNextRecommendedState(rt.state);
            return (
              <article
                key={boss.id}
                className="rounded-xl bg-[#120F1D] border border-white/10 p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-amber-100">
                      {boss.name}
                    </h3>
                    <div className="text-[11px] text-slate-400">
                      {REGION_LABEL[boss.region]} · Setor ({rt.coordsKey}) · Nv.{ev?.recommendedLevel ?? 26} ·{' '}
                      {ev?.origin === 'expansion' ? 'Novo Chefe' : 'Original'}
                    </div>
                  </div>
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded border shrink-0"
                    style={{
                      borderColor: `${stateColor}88`,
                      color: stateColor,
                      backgroundColor: `${stateColor}18`,
                    }}
                  >
                    {BOSS_STATE_LABELS[rt.state]}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  Vitórias: <strong>{rec?.victories ?? 0}</strong> · Derrotas:{' '}
                  <strong>{rec?.defeats ?? 0}</strong>
                  {rec?.lastOccurrenceMs ? ` · Última: ${formatTimestamp(rec.lastOccurrenceMs)}` : ''}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => handleOpenMapAt(rt.coordsKey)}
                    className="text-[11px] text-sky-300 hover:underline cursor-pointer"
                  >
                    Ver no mapa ({rt.coordsKey})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      handleAdvanceBoss(boss.id);
                    }}
                    className="px-2.5 py-1 rounded-md bg-[#1D1530] border border-purple-500/40 text-[10px] font-semibold text-purple-200 hover:text-white cursor-pointer"
                  >
                    Avançar → {BOSS_STATE_LABELS[nextState]}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* ABA 4: MINHAS CAÇADAS */}
      {subTab === 'my_hunts' && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Caçadas Iniciadas', value: state.playerStats.huntsStarted, color: 'text-sky-300' },
            { label: 'Chefes Derrotados', value: state.playerStats.bossesDefeated, color: 'text-emerald-300' },
            { label: 'Vitórias / Derrotas', value: `${state.playerStats.victories} / ${state.playerStats.defeats}`, color: 'text-amber-300' },
            { label: 'Participações', value: state.playerStats.participations, color: 'text-purple-300' },
            { label: 'Ouro em Caçadas', value: state.playerStats.totalGoldEarned, color: 'text-amber-200' },
            { label: 'XP em Caçadas', value: state.playerStats.totalXpEarned, color: 'text-emerald-200' },
            {
              label: 'Melhor Duração',
              value:
                state.playerStats.bestDurationSec !== null
                  ? `${state.playerStats.bestDurationSec}s`
                  : '—',
              color: 'text-sky-200',
            },
            { label: 'Chefes Únicos Vencidos', value: `${Object.values(state.playerStats.perBoss).filter((p) => p.victories > 0).length} / 10`, color: 'text-rose-300' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5"
            >
              <div className="text-[11px] text-slate-400">{stat.label}</div>
              <div className={`font-mono-num text-lg font-bold mt-0.5 ${stat.color}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* ABA 5: MAPA DAS AMEAÇAS (Grade Oficial 7x7 — 49 Mapas) */}
      {subTab === 'map' && (
        <section className="rounded-2xl bg-[#120F1D] border border-sky-500/30 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-sky-200">
                Mapa das Ameaças — Grade Oficial 7×7 (49 Mapas)
              </h3>
              <p className="text-[11px] text-slate-400">
                Apenas eventos realmente ativos exibem marcador pulsante (históricos nunca aparecem como ativos).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 max-w-2xl mx-auto">
            {MAP_BESTIARY_ECOLOGY.map((entry) => {
              const biomeMeta = WORLD_BIOME_META[entry.biome];
              const activeRt = activeByCoords.get(entry.coordsKey);
              const isSelected = selectedMap?.tileId === entry.tileId;
              return (
                <button
                  key={entry.tileId}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setSelectedMap(entry);
                  }}
                  title={`${entry.name} (${entry.coordsKey})`}
                  className={`aspect-square rounded-lg border text-[10px] font-mono-num flex flex-col items-center justify-center p-0.5 cursor-pointer transition-all ${
                    isSelected ? 'ring-2 ring-amber-300' : ''
                  } ${activeRt ? 'ring-1 ring-rose-400' : ''}`}
                  style={{
                    borderColor: activeRt ? '#F43F5E' : `${biomeMeta.color}66`,
                    backgroundColor: activeRt ? 'rgba(225,29,72,0.28)' : `${biomeMeta.color}22`,
                  }}
                >
                  <span className="font-bold text-slate-100 leading-none">{entry.coordsKey}</span>
                  <span className="text-[9px] text-slate-200 mt-0.5 leading-none">
                    {activeRt ? '!' : entry.isSafeZone ? 'HUB' : entry.bossOrEventId ? '♛' : `N${entry.levelRange[0]}`}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedMap && (() => {
            const activeRt = activeByCoords.get(selectedMap.coordsKey);
            return (
              <div className="rounded-xl bg-[#0B0814] border border-amber-500/30 p-3.5 text-xs space-y-1.5">
                <div className="font-display text-sm font-bold text-amber-100">
                  {selectedMap.name} ({selectedMap.coordsKey}) — {selectedMap.biomeLabel}
                </div>
                <div className="text-[11px] text-slate-300">
                  Nível {selectedMap.levelRange[0]}–{selectedMap.levelRange[1]} · {selectedMap.eventLabel}
                </div>
                {activeRt ? (
                  <div className="text-[11px] text-rose-300 font-semibold">
                    Ameaça ativa: {EXPANDED_CREATURE_MAP[activeRt.bossId]?.name} ({BOSS_STATE_LABELS[activeRt.state]})
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400">
                    Nenhum evento ativo neste setor no momento.
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}
    </div>
  );
}
