import { PaintedMenuBanner } from './PaintedMenuBanner';
import { BESTIARY_ART } from '../data/bestiaryArt';
import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Crown,
  EyeOff,
  Flame,
  MapPin,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  Trees,
} from 'lucide-react';
import {
  ANDROID_MONSTER_PERF_BUDGET,
  BESTIARY_BEHAVIOR_LABELS,
  BESTIARY_TIER_META,
  BestiaryRarityTier,
  BestiaryRegionId,
  EXPANDED_BESTIARY_CREATURES,
  MAP_BESTIARY_ECOLOGY,
  MapBestiaryEcology,
  REGIONAL_BOSSES,
  REGIONAL_BOSS_EVENTS,
  computeScaledCreatureStats,
  getCreatureMaps,
  getCreatureWeaknesses,
} from '../data/bestiaryExpansion';
import { MONSTERS } from '../data/enemies';
import {
  BOSS_STATE_COLORS,
  BOSS_STATE_LABELS,
  BossAwakeningRegistry,
  MAX_CONCURRENT_ACTIVE_BOSS_EVENTS,
  REGION_AWAKENING_ENVIRONMENT,
  buildRegionalAlertPayload,
  countActiveBossEvents,
  createInitialBossAwakeningRegistry,
  getNextRecommendedState,
  transitionBossState,
} from '../data/bossAwakeningSystem';
import { WORLD_BIOME_META } from '../data/worldMap';
import { audioEngine } from '../services/audio';

interface BestiaryPanelProps {
  playerLevel: number;
  discoveredMaps?: string[];
}

type RegionFilter = 'all' | 'classic' | BestiaryRegionId;
type TierFilter = 'all' | BestiaryRarityTier;

const REGION_META: Record<
  BestiaryRegionId,
  { label: string; color: string; icon: typeof Flame }
> = {
  volcanic: { label: 'Vulcânica', color: '#F97316', icon: Flame },
  glacial: { label: 'Glacial', color: '#38BDF8', icon: Snowflake },
  ancestral_forest: { label: 'Floresta Ancestral', color: '#4ADE80', icon: Trees },
  shadow: { label: 'Sombria', color: '#C084FC', icon: Skull },
  celestial: { label: 'Celestial', color: '#FDE047', icon: Sun },
};

const TIER_ORDER: BestiaryRarityTier[] = [
  'comum',
  'incomum',
  'raro',
  'elite',
  'lendario',
  'chefe',
];

export function BestiaryPanel({ playerLevel, discoveredMaps = ['0,0'] }: BestiaryPanelProps) {
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [showEcology, setShowEcology] = useState(false);
  const [showAwakening, setShowAwakening] = useState(false);
  const [awakeningRegistry, setAwakeningRegistry] = useState<BossAwakeningRegistry>(() =>
    createInitialBossAwakeningRegistry()
  );
  const [awakeningNotice, setAwakeningNotice] = useState<string | null>(null);
  const [selectedMap, setSelectedMap] = useState<MapBestiaryEcology | null>(
    () => MAP_BESTIARY_ECOLOGY.find((m) => m.coordsKey === '0,0') ?? MAP_BESTIARY_ECOLOGY[0] ?? null
  );

  const activeAlert = useMemo(() => {
    for (const rt of Object.values(awakeningRegistry)) {
      const payload = buildRegionalAlertPayload(rt);
      if (payload) return payload;
    }
    return null;
  }, [awakeningRegistry]);

  const activeEventCount = useMemo(
    () => countActiveBossEvents(awakeningRegistry),
    [awakeningRegistry]
  );

  const handleAdvanceBossState = (bossId: string) => {
    const curr = awakeningRegistry[bossId];
    if (!curr) return;
    const nextState = getNextRecommendedState(curr.state);
    const res = transitionBossState(awakeningRegistry, bossId, nextState, Date.now(), 'local_hunter');
    if (res.ok) {
      setAwakeningRegistry(res.registry);
      setAwakeningNotice(null);
    } else if (res.reason) {
      setAwakeningNotice(res.reason);
    }
  };

  const handleFocusMapCoords = (coordsKey: string) => {
    const found = MAP_BESTIARY_ECOLOGY.find((m) => m.coordsKey === coordsKey);
    if (found) {
      setSelectedMap(found);
      setShowEcology(true);
    }
  };

  const safeLevel = Math.max(1, Math.min(60, Math.round(playerLevel || 1)));
  const discoveredSet = useMemo(() => new Set(discoveredMaps), [discoveredMaps]);

  const discoveredCreatureCount = useMemo(() => {
    return EXPANDED_BESTIARY_CREATURES.filter((c) =>
      getCreatureMaps(c.id).some((m) => discoveredSet.has(m.coordsKey))
    ).length;
  }, [discoveredSet]);

  const filteredExpanded = useMemo(() => {
    if (regionFilter === 'classic') return [];
    return EXPANDED_BESTIARY_CREATURES.filter((c) => {
      if (regionFilter !== 'all' && c.region !== regionFilter) return false;
      if (tierFilter !== 'all' && c.tier !== tierFilter) return false;
      return true;
    });
  }, [regionFilter, tierFilter]);

  const showClassics =
    (regionFilter === 'all' || regionFilter === 'classic') &&
    (tierFilter === 'all' || tierFilter === 'comum');

  const totalCataloged = MONSTERS.length + EXPANDED_BESTIARY_CREATURES.length;

  return (
    <div className="space-y-4">
      <PaintedMenuBanner image="/assets/images/dragon_noxar_portrait_1795603071299.webp" title="Bestiário de Darkoria" subtitle="Criaturas, chefes regionais e os perigos de cada reino" accentColor="#C084FC" />
      {/* Compact Header Summary */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#120F1D] border border-amber-500/25 p-3">
          <div className="text-[11px] text-slate-400">Criaturas no Bestiário</div>
          <div className="font-mono-num text-lg sm:text-xl font-bold text-amber-300 mt-0.5">
            {totalCataloged}
          </div>
          <div className="text-[10px] text-slate-400">
            {discoveredCreatureCount}/{EXPANDED_BESTIARY_CREATURES.length} novas encontradas
          </div>
        </div>
        <div className="rounded-xl bg-[#120F1D] border border-rose-500/25 p-3">
          <div className="text-[11px] text-slate-400">Chefes Regionais</div>
          <div className="font-mono-num text-lg sm:text-xl font-bold text-rose-300 mt-0.5">
            {REGIONAL_BOSSES.length}
          </div>
          <div className="text-[10px] text-slate-400">5 originais + 5 novos · 2/região</div>
        </div>
        <div className="rounded-xl bg-[#120F1D] border border-sky-500/25 p-3">
          <div className="text-[11px] text-slate-400">Grade Oficial do Mundo</div>
          <div className="font-mono-num text-lg sm:text-xl font-bold text-sky-300 mt-0.5">
            {MAP_BESTIARY_ECOLOGY.length}
          </div>
          <div className="text-[10px] text-slate-400">
            7×7 ({discoveredSet.size}/49 explorados)
          </div>
        </div>
        <div className="rounded-xl bg-[#120F1D] border border-emerald-500/25 p-3">
          <div className="text-[11px] text-slate-400">Limite Android</div>
          <div className="font-mono-num text-lg sm:text-xl font-bold text-emerald-300 mt-0.5">
            {ANDROID_MONSTER_PERF_BUDGET.maxConcurrentMonsters}
          </div>
          <div className="text-[10px] text-slate-400">
            máx. simultâneos ({ANDROID_MONSTER_PERF_BUDGET.maxConcurrentElites} elites)
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Todas Regiões' },
                { id: 'volcanic', label: 'Vulcânica' },
                { id: 'glacial', label: 'Glacial' },
                { id: 'ancestral_forest', label: 'Floresta Ancestral' },
                { id: 'shadow', label: 'Sombria' },
                { id: 'celestial', label: 'Celestial' },
                { id: 'classic', label: `Clássicos (${MONSTERS.length})` },
              ] as { id: RegionFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setRegionFilter(opt.id);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
                  regionFilter === opt.id
                    ? 'bg-amber-500 border-amber-300 text-[#0B0812]'
                    : 'bg-[#19132B] border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setShowAwakening((prev) => !prev);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border inline-flex items-center gap-1.5 ${
                showAwakening
                  ? 'bg-rose-500 border-rose-300 text-white'
                  : 'bg-[#19132B] border-rose-500/35 text-rose-300 hover:text-white'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              {showAwakening
                ? 'Ocultar Despertares'
                : `Despertares (${activeEventCount}/${MAX_CONCURRENT_ACTIVE_BOSS_EVENTS})`}
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setShowEcology((prev) => !prev);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border inline-flex items-center gap-1.5 ${
                showEcology
                  ? 'bg-sky-500 border-sky-300 text-[#06101B]'
                  : 'bg-[#19132B] border-sky-500/35 text-sky-300 hover:text-white'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              {showEcology ? 'Ocultar Grade 7×7 (49)' : 'Grade 7×7 (49 Mapas)'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTierFilter('all');
            }}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer border ${
              tierFilter === 'all'
                ? 'bg-purple-500 border-purple-300 text-white'
                : 'bg-black/30 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            Todas Raridades
          </button>
          {TIER_ORDER.map((t) => {
            const meta = BESTIARY_TIER_META[t];
            const active = tierFilter === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setTierFilter(t);
                }}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer border transition-colors"
                style={{
                  borderColor: active ? meta.color : `${meta.color}44`,
                  backgroundColor: active ? `${meta.color}28` : 'rgba(0,0,0,0.28)',
                  color: active ? '#FFFFFF' : meta.color,
                }}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Regional Alert Banner (Never auto-teleports) */}
      {activeAlert && (
        <section className="rounded-xl bg-[#240B16] border border-rose-500/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <div className="font-display font-bold text-rose-300">
              {activeAlert.kind} · {activeAlert.headline}
            </div>
            <div className="text-slate-200">
              <strong>{activeAlert.bossName}</strong> — {activeAlert.mapName} ({activeAlert.coordsKey}) · Nv. recomendado {activeAlert.recommendedLevel}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              handleFocusMapCoords(activeAlert.coordsKey);
            }}
            className="px-3 py-1.5 rounded-lg bg-amber-500 border border-amber-300 text-[#0B0812] text-xs font-bold cursor-pointer"
          >
            Ver no Mapa 7×7
          </button>
        </section>
      )}

      {/* Dynamic Awakening State Machine Panel (10 Regional Bosses) */}
      {showAwakening && (
        <section className="rounded-2xl bg-[#120F1D] border border-rose-500/30 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-rose-200">
                Despertar Dinâmico dos 10 Chefes Regionais
              </h2>
              <p className="text-[11px] text-slate-400">
                Máx. {MAX_CONCURRENT_ACTIVE_BOSS_EVENTS} eventos simultâneos (otimizado para Android). Invasões usam modificadores temporários sem alterar monstros base.
              </p>
            </div>
            <span className="text-[11px] font-mono-num text-amber-300">
              Ativos: {activeEventCount} / {MAX_CONCURRENT_ACTIVE_BOSS_EVENTS}
            </span>
          </div>

          {awakeningNotice && (
            <div className="text-xs text-amber-200 bg-amber-950/50 border border-amber-500/40 rounded-lg px-3 py-2">
              {awakeningNotice}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {REGIONAL_BOSSES.map((boss) => {
              const rt = awakeningRegistry[boss.id];
              const env = REGION_AWAKENING_ENVIRONMENT[boss.region];
              const stateColor = BOSS_STATE_COLORS[rt.state];
              const nextState = getNextRecommendedState(rt.state);
              return (
                <div
                  key={boss.id}
                  className="rounded-xl bg-[#0B0814] border border-white/10 p-3 flex flex-col gap-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <img src={BESTIARY_ART[boss.id]} alt={boss.name} draggable={false} loading="lazy" className="h-14 w-14 shrink-0 rounded-xl border border-amber-400/40 object-cover brightness-110" />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-amber-100 truncate">
                        {boss.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Setor ({rt.coordsKey}) · {env.weatherEffect}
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
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        handleFocusMapCoords(rt.coordsKey);
                      }}
                      className="text-[10px] text-sky-300 hover:underline cursor-pointer"
                    >
                      Localizar ({rt.coordsKey})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        handleAdvanceBossState(boss.id);
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#1D1530] border border-purple-500/40 text-[10px] font-semibold text-purple-200 hover:text-white cursor-pointer"
                    >
                      Avançar → {BOSS_STATE_LABELS[nextState]}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Interactive 7×7 World Grid (49 Real Maps) */}
      {showEcology && (
        <section className="rounded-2xl bg-[#120F1D] border border-sky-500/30 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-sky-200">
                Grade Oficial 7×7 — 49 Mapas de Darkoria
              </h2>
              <p className="text-[11px] text-slate-400">
                Toque em qualquer setor da grade para ver bioma, nível, monstros, eventos e conexões
              </p>
            </div>
            <span className="text-[11px] font-mono-num text-emerald-300">
              {discoveredSet.size} / 49 setores descobertos
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 max-w-2xl mx-auto">
            {MAP_BESTIARY_ECOLOGY.map((entry) => {
              const biomeMeta = WORLD_BIOME_META[entry.biome];
              const isSelected = selectedMap?.tileId === entry.tileId;
              const isVisited = discoveredSet.has(entry.coordsKey);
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
                    isSelected ? 'ring-2 ring-amber-300 scale-[1.04]' : 'hover:border-white/50'
                  } ${isVisited ? 'opacity-100' : 'opacity-65'}`}
                  style={{
                    borderColor: isSelected ? '#FDE047' : `${biomeMeta.color}66`,
                    backgroundColor: `${biomeMeta.color}26`,
                  }}
                >
                  <span className="font-bold text-slate-100 leading-none">
                    {entry.coordsKey}
                  </span>
                  <span className="text-[9px] text-slate-300 mt-0.5 leading-none">
                    {entry.isSafeZone
                      ? 'HUB'
                      : entry.bossOrEventId
                        ? '♛'
                        : entry.hasZaap
                          ? '✦'
                          : `N${entry.levelRange[0]}`}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedMap && (
            <div className="rounded-xl bg-[#0B0814] border border-amber-500/30 p-3.5 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="font-display text-sm font-bold text-amber-100">
                    #{selectedMap.mapNumber} · {selectedMap.name}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] text-slate-300">
                  ({selectedMap.coordsKey}) · ID: {selectedMap.tileId} · Nv.
                  {selectedMap.levelRange[0]}–{selectedMap.levelRange[1]}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="text-slate-300">
                  <span className="text-slate-400">Bioma:</span>{' '}
                  <strong style={{ color: WORLD_BIOME_META[selectedMap.biome].color }}>
                    {selectedMap.biomeLabel}
                  </strong>
                </div>
                <div className="text-slate-300">
                  <span className="text-slate-400">Conexões vizinhas:</span>{' '}
                  <strong>{selectedMap.neighborCount}</strong>
                  {selectedMap.hasZaap ? ' · Portal Zaap' : ''}
                </div>
                <div className="text-slate-300 sm:col-span-2">
                  <span className="text-slate-400">Evento / Ponto de Interesse:</span>{' '}
                  {selectedMap.eventLabel}
                </div>
                {!selectedMap.isSafeZone && (
                  <>
                    <div className="text-slate-300">
                      <span className="text-slate-400">Comuns:</span>{' '}
                      {selectedMap.commonIds.join(', ')}
                    </div>
                    <div className="text-purple-300">
                      <span className="text-slate-400">Especial / Raro:</span>{' '}
                      {selectedMap.specialThreatId} / {selectedMap.rareEncounterId}
                    </div>
                    {selectedMap.bossOrEventId && (
                      <div className="text-rose-300 sm:col-span-2">
                        <span className="text-slate-400">Chefe do Setor:</span>{' '}
                        {selectedMap.bossOrEventId}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Expanded Creatures & Regional Bosses */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filteredExpanded.map((creature) => {
          const rMeta = REGION_META[creature.region];
          const tMeta = BESTIARY_TIER_META[creature.tier];
          const RegionIcon = rMeta.icon;
          const scaled = computeScaledCreatureStats(
            creature,
            creature.tier === 'chefe' ? Math.max(12, safeLevel) : Math.max(6, safeLevel),
            safeLevel
          );
          const maps = getCreatureMaps(creature.id);
          const weaknesses = getCreatureWeaknesses(creature);
          const encountered = maps.some((m) => discoveredSet.has(m.coordsKey));

          return (
            <article
              key={creature.id}
              className="rounded-2xl bg-[#120F1D] border p-4 space-y-3"
              style={{
                borderColor: creature.isRegionalBoss
                  ? `${tMeta.color}88`
                  : `${rMeta.color}40`,
              }}
            >
              <div className="relative -mx-4 -mt-4 h-44 overflow-hidden rounded-t-2xl">
                <img src={BESTIARY_ART[creature.id]} alt={creature.name} draggable={false} loading="lazy" className={`h-full w-full object-cover object-[50%_30%] select-none ${encountered ? 'brightness-110 saturate-[1.08]' : 'grayscale-[45%] brightness-[0.8]'}`} />
                <div className="absolute inset-0 bg-gradient-to-t from-[#120F1D] via-transparent to-transparent" />
                {creature.isRegionalBoss && <span className="absolute top-2 left-2 rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-extrabold text-[#0B0812]">Chefe regional</span>}
              </div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-amber-100 truncate">
                      {creature.name}
                    </h3>
                    <div className="text-[11px] flex flex-wrap items-center gap-1.5">
                      <span style={{ color: rMeta.color }}>{rMeta.label}</span>
                      <span className="text-slate-500">·</span>
                      <span className="font-semibold" style={{ color: tMeta.color }}>
                        {tMeta.label}
                      </span>
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                    encountered ? 'text-emerald-300' : 'text-slate-400'
                  }`}
                >
                  {encountered ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" /> Descoberto
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3" /> Não visto
                    </>
                  )}
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {creature.description}
              </p>

              {/* Behavior */}
              <div className="text-[11px] rounded-lg bg-[#0B0814] border border-white/10 px-2.5 py-1.5 text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{BESTIARY_BEHAVIOR_LABELS[creature.behavior]}</span>
              </div>

              {/* Balanced Combat Stats */}
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-lg bg-black/30 border border-white/10 py-1.5 px-1">
                  <div className="text-[9px] uppercase text-slate-400">HP</div>
                  <div className="font-mono-num text-xs font-bold text-emerald-300">
                    {scaled.hp}
                  </div>
                </div>
                <div className="rounded-lg bg-black/30 border border-white/10 py-1.5 px-1">
                  <div className="text-[9px] uppercase text-slate-400">Dano</div>
                  <div className="font-mono-num text-xs font-bold text-rose-300">
                    {scaled.damage}
                  </div>
                </div>
                <div className="rounded-lg bg-black/30 border border-white/10 py-1.5 px-1">
                  <div className="text-[9px] uppercase text-slate-400">Defesa</div>
                  <div className="font-mono-num text-xs font-bold text-sky-300">
                    {Math.round(scaled.defensePct * 100)}%
                  </div>
                </div>
                <div className="rounded-lg bg-black/30 border border-white/10 py-1.5 px-1">
                  <div className="text-[9px] uppercase text-slate-400">Vel.</div>
                  <div className="font-mono-num text-xs font-bold text-amber-300">
                    {scaled.speed}
                  </div>
                </div>
              </div>

              {/* Maps & Weaknesses */}
              <div className="space-y-1 text-[11px] bg-black/25 border border-white/10 rounded-lg p-2.5">
                <div className="text-slate-300">
                  <strong className="text-sky-300">
                    Mapas ({maps.length}/49):
                  </strong>{' '}
                  {maps.length > 0
                    ? maps
                        .slice(0, 4)
                        .map((m) => `(${m.coordsKey}) ${m.name}`)
                        .join(' · ') + (maps.length > 4 ? ` +${maps.length - 4}` : '')
                    : 'Região exclusiva'}
                </div>
                <div className="text-slate-300">
                  <strong className="text-amber-300">Fraquezas:</strong>{' '}
                  {encountered ? weaknesses.join(', ') : 'Descubra no 1º encontro'}
                </div>
              </div>

              {/* Boss Phases & Regional Event */}
              {creature.isRegionalBoss && creature.bossPhases && (() => {
                const ev = REGIONAL_BOSS_EVENTS[creature.id];
                return (
                  <div className="rounded-xl bg-[#1A0D16] border border-rose-500/35 p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-rose-300">
                        {creature.bossIntroTitle}
                      </span>
                      {ev && (
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                            ev.origin === 'expansion'
                              ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                              : 'border-slate-500/40 bg-black/30 text-slate-300'
                          }`}
                        >
                          {ev.origin === 'expansion' ? 'Novo Chefe' : 'Original'} · Nv.{ev.recommendedLevel}
                        </span>
                      )}
                    </div>
                    {creature.bossIntroQuote && (
                      <p className="text-[11px] italic text-slate-300">
                        “{creature.bossIntroQuote}”
                      </p>
                    )}
                    {ev && (
                      <div className="text-[10px] text-slate-300 space-y-0.5 pt-1 border-t border-white/10">
                        <div>
                          <strong className="text-sky-300">{ev.invasionTag}:</strong>{' '}
                          {ev.spawnCondition}
                        </div>
                        <div>
                          <strong className="text-purple-300">Resistências:</strong>{' '}
                          {ev.resistances.join(', ')} ·{' '}
                          <strong className="text-amber-300">Fraquezas:</strong>{' '}
                          {ev.weaknesses.join(', ')}
                        </div>
                        <div>
                          <strong className="text-emerald-300">1ª Vitória:</strong>{' '}
                          +{ev.firstKillBonusGold} Ouro · Título “{ev.firstKillCosmeticTitle}” · Reaparição:{' '}
                          {Math.round(ev.respawnCooldownSec / 60)} min
                        </div>
                      </div>
                    )}
                    <div className="space-y-1 pt-1 border-t border-white/10">
                      {creature.bossPhases.map((p) => (
                        <div key={p.phase} className="text-[10px] text-slate-300">
                          <strong className="text-amber-300">
                            Fase {p.phase} ({p.hpThresholdPct}% HP): {p.name}
                          </strong>{' '}
                          — {p.specialAbility}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Rewards (strictly no eggs/dragons) */}
              <div className="pt-2 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-amber-300">Recompensa:</strong>{' '}
                    {scaled.goldAvg} Ouro · {scaled.xp} XP
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
                    <Shield className="w-3 h-3" /> Sem ovos/dragões
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">
                  Materiais: {creature.rewards.materials.join(', ')}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Classic Base Monsters (preserved intact) */}
      {showClassics && (
        <section className="space-y-2.5 pt-2">
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-300">
            Criaturas Clássicas Preservadas ({MONSTERS.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {MONSTERS.map((m) => (
              <div
                key={m.id}
                className="overflow-hidden rounded-xl bg-[#120F1D] border border-white/10 p-2.5 space-y-1"
              >
                <img src={BESTIARY_ART[m.id]} alt={m.name} draggable={false} loading="lazy" className="mb-1.5 h-24 w-full rounded-lg object-cover object-[50%_30%] brightness-110" />
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: m.accentColor }}
                  />
                  <span className="font-display text-xs font-bold text-slate-100 truncate">
                    {m.name}
                  </span>
                </div>
                <div className="text-[10px] font-mono-num text-slate-400">
                  HP {m.hp} · Dano {m.damage}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
