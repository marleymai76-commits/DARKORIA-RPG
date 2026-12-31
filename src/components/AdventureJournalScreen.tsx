import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Crown,
  Flame,
  Lock,
  ScrollText,
  Shield,
  Sparkles,
} from 'lucide-react';
import { CAMPAIGN_CHAPTERS, isChapterCompleted } from '../data/campaign';
import {
  buildDailyExplorationGuide,
  buildExplorationJournal,
  claimExplorationMilestone,
  EXPLORATION_MILESTONES,
  milestoneReward,
  type ExplorationDestination,
} from '../data/explorationJournal';
import { DRAGON_EGG_MAP, DRAGON_EGGS } from '../data/dragons';
import { buildDragonJourney, getLocalDateKey } from '../data/strategyPhaseOne';
import type { ActiveSeasonalEventPayload } from '../data/globalEventLocations';
import { CHAPTER_NARRATIVES, CODEX_LORE_FRAGMENTS } from '../data/storyExpansion';
import { audioEngine } from '../services/audio';
import { JournalEntry, PlayerProfile } from '../types/game';
import { BestiaryPanel } from './BestiaryPanel';
import { HeroChroniclesPanel } from './HeroChroniclesPanel';
import { ThreatChroniclesPanel } from './ThreatChroniclesPanel';
import { EXPANDED_BESTIARY_CREATURES } from '../data/bestiaryExpansion';
import { MONSTERS } from '../data/enemies';
import { PaintedMenuBanner } from './PaintedMenuBanner';
import { regionArtFor } from '../data/regionArt';
import { REWARD_ART } from '../data/rewardArt';
import { JOURNEY_TRAINING_ART } from '../data/journeyTrainingArt';
import {
  getIlhaIgnarProgress,
  ILHA_NINHOS_ADMIN_ONLY,
  ILHA_NINHOS_ENABLED,
} from '../data/ilhaNinhos';

export type JournalTab =
  | 'exploration'
  | 'hero_chronicles'
  | 'chronicles'
  | 'chapters'
  | 'fragments'
  | 'bestiary'
  | 'threats';

interface AdventureJournalScreenProps {
  profile: PlayerProfile;
  isAdmin?: boolean;
  onOpenIlhaNinhos?: () => void;
  initialTab?: JournalTab;
  initialThreatCoords?: string | null;
  onSelectSeasonalEvent?: (event: ActiveSeasonalEventPayload) => void;
  onUpdateProfile?: (nextProfile: PlayerProfile) => void;
  onOpenExplorationPortal?: (destination: ExplorationDestination) => void;
  onBack: () => void;
}

type CategoryFilter = 'all' | JournalEntry['category'];

const CATEGORY_META: Record<
  JournalEntry['category'],
  { label: string; colorClass: string }
> = {
  historia: { label: 'Lenda', colorClass: 'text-amber-300' },
  pista: { label: 'Pista', colorClass: 'text-sky-300' },
  masmorra: { label: 'Masmorra', colorClass: 'text-purple-300' },
  guardiao: { label: 'Guardião', colorClass: 'text-rose-300' },
  ovo: { label: 'Ovo Ancestral', colorClass: 'text-amber-200' },
  dragao: { label: 'Dragão', colorClass: 'text-emerald-300' },
};

function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdventureJournalScreen({
  profile,
  isAdmin,
  onOpenIlhaNinhos,
  initialTab,
  initialThreatCoords,
  onSelectSeasonalEvent,
  onUpdateProfile,
  onOpenExplorationPortal,
  onBack,
}: AdventureJournalScreenProps) {
  const [tab, setTab] = useState<JournalTab>(initialTab ?? 'exploration');
  const exploration = useMemo(() => buildExplorationJournal(profile), [profile]);
  const journey = useMemo(() => buildDragonJourney(profile), [profile]);
  const dailyGuide = useMemo(
    () => buildDailyExplorationGuide(profile, getLocalDateKey()),
    [profile]
  );
  const [portalOpening, setPortalOpening] = useState<string | null>(null);
  const openPortal = (destination: ExplorationDestination) => {
    if (portalOpening) return;
    setPortalOpening(destination.placeName);
    audioEngine.playUiClick();
    onOpenExplorationPortal?.(destination);
  };
  const [filter, setFilter] = useState<CategoryFilter>('all');

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);

  const discoveredIds = profile.campaign.discoveredLoreIds ?? [];
  const entries = profile.campaign.journal.filter((entry) =>
    filter === 'all' ? true : entry.category === filter
  );

  const totalCluesFound = DRAGON_EGGS.reduce(
    (sum, def) =>
      sum +
      (profile.campaign.eggs[def.id].status !== 'not_found'
        ? 3
        : profile.campaign.eggs[def.id].cluesFound.length),
    0
  );
  const eggsFound = DRAGON_EGGS.filter(
    (def) => profile.campaign.eggs[def.id].status !== 'not_found'
  ).length;
  const dragonsHatched = DRAGON_EGGS.filter(
    (def) => profile.campaign.dragons[def.id].unlocked
  ).length;

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      <header className="border-b border-amber-500/25 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/60 cursor-pointer shrink-0"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-amber-200 truncate">
                Códice &amp; Diário de Darkoria
              </h1>
              <p className="text-xs text-slate-400 truncate">
                Capítulos da história, registros de aventura e fragmentos descobertos nos 49 setores
              </p>
            </div>
          </div>
          <BookOpen className="w-5 h-5 text-amber-400 shrink-0" />
        </div>

        {/* Codex Tabs */}
        <div className="max-w-5xl mx-auto mt-3 flex flex-nowrap overflow-x-auto items-center gap-2 pb-1 [&>button]:shrink-0">
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('exploration');
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
              tab === 'exploration'
                ? 'bg-emerald-500 border-emerald-300 text-[#04150D]'
                : 'bg-[#151024] border-emerald-500/40 text-emerald-200 hover:text-white'
            }`}
          >
            Exploração {exploration.overallPct}%
            {exploration.claimableCount > 0 ? ` · ${exploration.claimableCount} prêmio(s)` : ''}
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('chronicles');
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
              tab === 'chronicles'
                ? 'bg-amber-500 border-amber-300 text-[#0B0812]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:text-white'
            }`}
          >
            Registro de Aventura
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('chapters');
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
              tab === 'chapters'
                ? 'bg-purple-500 border-purple-300 text-white'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:text-white'
            }`}
          >
            Capítulos (7)
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('fragments');
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
              tab === 'fragments'
                ? 'bg-sky-500 border-sky-300 text-[#071019]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:text-white'
            }`}
          >
            Fragmentos de Lore ({discoveredIds.length}/{CODEX_LORE_FRAGMENTS.length})
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('bestiary');
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
              tab === 'bestiary'
                ? 'bg-rose-500 border-rose-300 text-white'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:text-white'
            }`}
          >
            Bestiário ({MONSTERS.length + EXPANDED_BESTIARY_CREATURES.length})
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('threats');
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
              tab === 'threats'
                ? 'bg-amber-500 border-amber-300 text-[#0B0812]'
                : 'bg-[#151024] border-amber-500/35 text-amber-200 hover:text-white'
            }`}
          >
            Ameaças &amp; Caçadas
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('hero_chronicles');
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-display font-bold cursor-pointer ${
              tab === 'hero_chronicles'
                ? 'bg-amber-500 border-amber-300 text-[#0B0812]'
                : 'bg-[#151024] border-amber-500/35 text-amber-200 hover:text-white'
            }`}
          >
            Memórias dos Heróis
            {(profile.explorationJournal?.heroChronicles?.discoveredChapterIds ?? []).some(
              (id) =>
                !(profile.explorationJournal?.heroChronicles?.completedChapterIds ?? []).includes(id)
            ) && (
              <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white">
                Novo
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {tab === 'exploration' && (
          <section className="space-y-4">
            {ILHA_NINHOS_ENABLED && onOpenIlhaNinhos && (
              <div className="w-full rounded-2xl border border-orange-400/60 bg-gradient-to-r from-[#2A0E04] to-[#151024] p-4">
                <div className="flex items-center gap-3">
                  <Flame className="w-8 h-8 shrink-0 text-orange-400" />
                  <div className="min-w-0">
                    <div className="font-display text-base sm:text-lg font-bold text-[#ffd98a]">
                      Ilha dos Cinco Ninhos Vazios
                    </div>
                    <div className="text-xs sm:text-sm text-slate-300">
                      {ILHA_NINHOS_ADMIN_ONLY && !isAdmin
                        ? 'Em construção. O piloto da região do Ignar abre em breve.'
                        : getIlhaIgnarProgress(profile).completed
                          ? 'Rachadura do fogo fechada. Você pode voltar e explorar a região de novo, sem perder nem duplicar a recompensa.'
                          : `Região do Ignar · ${getIlhaIgnarProgress(profile).objectiveText}`}
                    </div>
                  </div>
                </div>
                {(!ILHA_NINHOS_ADMIN_ONLY || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onOpenIlhaNinhos();
                    }}
                    className="mt-3 min-h-[48px] w-full rounded-xl bg-amber-500 px-5 font-display text-sm sm:text-base font-bold text-[#173a4d] cursor-pointer"
                  >
                    Explorar região do Ignar
                  </button>
                )}
              </div>
            )}
            <div className="rounded-2xl bg-[#120F1D] border border-emerald-500/35 p-4 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-emerald-200">
                  Exploração de Darkoria
                </h2>
                <span className="font-mono-num text-2xl font-bold text-emerald-300">
                  {exploration.overallPct}%
                </span>
              </div>
              <div className="h-3 rounded-full bg-black/50 border border-white/10 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${exploration.overallPct}%` }}
                />
              </div>
              <p className="text-xs text-slate-300">
                {exploration.totalDone} de {exploration.totalItems} descobertas únicas.
                Nada aqui se repete: cada lugar, segredo, chefe e morador conta uma vez só.
              </p>
              {exploration.objective ? (
                <div className="rounded-xl bg-[#0B0814] border border-amber-400/40 p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Objetivo atual · {exploration.objective.mapName} ({exploration.objective.mapPct}%)
                  </div>
                  <div className="font-display font-bold text-amber-100 mt-0.5">
                    {exploration.objective.title}
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">{exploration.objective.detail}</p>
                  {dailyGuide && !dailyGuide.completedToday && (
                    <button
                      type="button"
                      disabled={portalOpening !== null}
                      onClick={() => openPortal(dailyGuide.destination)}
                      className="mt-2.5 min-h-[44px] w-full sm:w-auto px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04150D] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Compass className="w-5 h-5" />
                      {portalOpening
                        ? 'Abrindo portal…'
                        : `Portal direto de hoje → ${dailyGuide.destination.placeName}`}
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-emerald-300 font-bold">
                  Você explorou tudo. Darkoria inteiro conhece o seu nome.
                </p>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
            {exploration.maps.map((map) => (
              <article
                key={map.id}
                className={`rounded-2xl bg-[#120F1D] border p-4 space-y-2.5 ${map.locked ? 'opacity-60' : ''}`}
                style={{ borderColor: `${map.accentColor}55` }}
              >
                <div className="relative -mx-4 -mt-4 mb-1 h-28 overflow-hidden rounded-t-2xl">
                  <img src={regionArtFor(map.name)} alt={map.name} draggable={false} loading="lazy" className={`h-full w-full object-cover select-none ${map.locked ? 'grayscale brightness-50' : 'brightness-110'}`} />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#120F1D] via-transparent to-transparent" />
                  {map.locked && <span className="absolute top-2 right-2 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-bold text-slate-200">Bloqueado</span>}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-amber-100 truncate">
                      {map.name}
                    </h3>
                    <p className="text-[11px] text-slate-400">{map.subtitle}</p>
                  </div>
                  <span
                    className="font-mono-num text-xl font-bold shrink-0"
                    style={{ color: map.accentColor }}
                  >
                    {map.pct}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-black/50 border border-white/10 overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${map.pct}%`, backgroundColor: map.accentColor }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EXPLORATION_MILESTONES.map((milestone) => {
                    const claimed = map.claimedMilestones.includes(milestone);
                    const claimable = map.claimableMilestones.includes(milestone);
                    const reward = milestoneReward(milestone);
                    return (
                      <button
                        key={milestone}
                        type="button"
                        disabled={!claimable}
                        onClick={() => {
                          const res = claimExplorationMilestone(profile, map.id, milestone);
                          if (res) {
                            audioEngine.playUiClick();
                            onUpdateProfile?.(res.profile);
                          }
                        }}
                        className={`min-h-[44px] px-2.5 rounded-lg border text-[11px] font-bold ${
                          claimable
                            ? 'bg-amber-500 border-amber-300 text-[#0B0812] cursor-pointer animate-pulse'
                            : claimed
                              ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-300'
                              : 'bg-black/40 border-white/15 text-slate-400'
                        }`}
                      >
                        <span className="flex items-center gap-1">
                          {milestone}%{claimed ? ' ✓' : claimable ? ' · Resgatar' : ''}
                          <img src={REWARD_ART.ouro} alt="" className="w-4 h-4 rounded object-cover" />{reward.coins}
                          {reward.crystals > 0 && (<><img src={REWARD_ART.cristal} alt="" className="w-4 h-4 rounded object-cover" />{reward.crystals}</>)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {map.locked ? (
                  <p className="text-xs text-slate-400">
                    Termine a Primeira Temporada para liberar este território.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {map.items.map((item) => (
                      <li key={item.id} className="flex items-start gap-2 text-xs">
                        <span className={item.done ? 'text-emerald-300' : 'text-slate-500'}>
                          {item.done ? '✓' : '○'}
                        </span>
                        <span className={item.done ? 'text-slate-400 line-through' : 'text-slate-200'}>
                          {item.label}
                          {!item.done && item.hint ? (
                            <span className="text-slate-500"> — {item.hint}</span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
            </div>
          </section>
        )}

        <PaintedMenuBanner image="/assets/images/lobby_lunara.webp" title="Diário de Exploração" subtitle="Sua jornada pelos reinos, região por região" accentColor="#A78BFA" />
        {/* Progress Summary Row */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3">
            <div className="text-[11px] text-slate-400">Pistas Decifradas</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-sky-300 mt-0.5">
              {totalCluesFound} / 15
            </div>
          </div>
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3">
            <div className="text-[11px] text-slate-400">Ovos Recuperados</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-amber-300 mt-0.5">
              {eggsFound} / 5
            </div>
          </div>
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3">
            <div className="text-[11px] text-slate-400">Dragões Despertos</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-emerald-300 mt-0.5">
              {dragonsHatched} / 5
            </div>
          </div>
          <div className="rounded-xl bg-[#120F1D] border border-sky-500/25 p-3">
            <div className="text-[11px] text-slate-400">Fragmentos de Lore</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-purple-300 mt-0.5">
              {discoveredIds.length} / {CODEX_LORE_FRAGMENTS.length}
            </div>
          </div>
        </section>


        {/* Jornada do dragão — Temporada 1: ovo → crescer; Temporada 2: voar e destruir */}
        <section className="rounded-2xl bg-[#120F1D] border border-amber-400/45 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-amber-100">
              Jornada do seu dragão
            </h2>
            <span className="font-mono-num text-2xl font-bold text-amber-300">
              {journey.pct}%
            </span>
          </div>
          <div className="h-3 rounded-full bg-black/50 border border-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all"
              style={{ width: `${journey.pct}%` }}
            />
          </div>
          <ol className="space-y-2">
            {journey.steps.map((step, index) => (
              <li
                key={step.id}
                className={`rounded-xl border p-3 ${
                  step.status === 'current'
                    ? 'border-amber-400/70 bg-amber-950/30'
                    : step.status === 'done'
                      ? 'border-emerald-400/35 bg-emerald-950/20'
                      : 'border-white/10 bg-black/25 opacity-75'
                }`}
              >
                <div className="relative -mx-3 -mt-3 mb-2.5 h-32 overflow-hidden rounded-t-xl">
                  <img src={JOURNEY_TRAINING_ART[step.id]} alt={step.title} draggable={false} loading="lazy" className={`h-full w-full object-cover object-[50%_38%] select-none ${step.status === 'locked' ? 'grayscale-[55%] brightness-[0.65]' : 'brightness-110 saturate-[1.08]'}`} />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  {step.status === 'done' && <span className="absolute top-2 right-2 rounded-md bg-emerald-500 px-2 py-0.5 text-[11px] font-extrabold text-[#04150D]">Concluída ✓</span>}
                  {step.status === 'current' && <span className="absolute top-2 right-2 rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-extrabold text-[#0B0812] animate-pulse">Você está aqui</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                      step.status === 'done'
                        ? 'bg-emerald-500 text-[#04150D]'
                        : step.status === 'current'
                          ? 'bg-amber-400 text-[#0B0812]'
                          : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    {step.status === 'done' ? '✓' : index + 1}
                  </span>
                  <span className="font-display text-sm font-bold text-slate-50">
                    {step.title}
                    {step.status === 'current' ? ' · você está aqui' : ''}
                  </span>
                </div>
                <p className="mt-1 pl-8 text-xs leading-relaxed text-slate-200">
                  {step.detail}
                </p>
              </li>
            ))}
          </ol>
          <p className="text-[11px] text-slate-400">
            Tempo para chocar por raça: Ignar (Raro) 1 dia · Glacius e Sylvara
            (Épico) 3 dias · Noxar (Lendário) 7 dias · Aetherion (Mítico) 14 dias.
            Cuidar do ovo todo dia acelera -12h; perder um dia não pune.
          </p>
        </section>

        {tab === 'chronicles' && (
          <>
            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#120F1D] border border-purple-500/25 rounded-xl">
              {(
                ['all', 'historia', 'pista', 'masmorra', 'guardiao', 'ovo', 'dragao'] as CategoryFilter[]
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setFilter(cat);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    filter === cat
                      ? 'bg-amber-500 text-[#0B0812]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {cat === 'all' ? 'Todos' : CATEGORY_META[cat].label}
                </button>
              ))}
            </div>

            {/* Chronicle Entries */}
            <section className="space-y-3">
              {entries.length === 0 ? (
                <div className="rounded-2xl bg-[#120F1D] border border-purple-500/20 p-8 text-center text-sm text-slate-400">
                  Nenhum registro nesta categoria ainda. Explore as regiões no Mapa 7×7 para registrar novas descobertas.
                </div>
              ) : (
                entries.map((entry) => {
                  const meta = CATEGORY_META[entry.category];
                  const eggDef = entry.eggId ? DRAGON_EGG_MAP[entry.eggId] : null;
                  const EntryIcon =
                    entry.category === 'pista'
                      ? Compass
                      : entry.category === 'masmorra'
                        ? Shield
                        : entry.category === 'guardiao'
                          ? Crown
                          : entry.category === 'ovo'
                            ? Sparkles
                            : entry.category === 'dragao'
                              ? Flame
                              : ScrollText;

                  return (
                    <article
                      key={entry.id}
                      className="rounded-2xl bg-[#120F1D] border border-purple-500/25 p-4 flex items-start gap-3.5"
                    >
                      <div
                        className="w-10 h-10 rounded-xl bg-[#1A152B] border border-amber-500/30 flex items-center justify-center shrink-0"
                        style={
                          eggDef
                            ? { borderColor: `${eggDef.primaryColor}88`, color: eggDef.glowColor }
                            : undefined
                        }
                      >
                        <EntryIcon className="w-5 h-5" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className={`font-bold uppercase tracking-wider ${meta.colorClass}`}>
                            {meta.label}
                            {eggDef ? ` · ${eggDef.regionName}` : ''}
                          </span>
                          <span className="font-mono-num text-slate-500">
                            {formatDate(entry.timestamp)}
                          </span>
                        </div>
                        <h2 className="font-display text-base font-bold text-amber-100 mt-1">
                          {entry.title}
                        </h2>
                        <p className="text-sm text-slate-300 leading-relaxed mt-1">
                          {entry.text}
                        </p>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </>
        )}

        {tab === 'chapters' && (
          <section className="space-y-3">
            {CAMPAIGN_CHAPTERS.map((chapter) => {
              const narrative = profile.campaign.narrative;
              const completed = narrative ? isChapterCompleted(narrative, chapter.id) : false;
              const dlg = CHAPTER_NARRATIVES[chapter.id];
              return (
                <article
                  key={chapter.id}
                  className="rounded-2xl bg-[#120F1D] border p-4 space-y-2"
                  style={{ borderColor: `${chapter.accentColor}55` }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: chapter.accentColor }}
                    >
                      {chapter.regionLabel}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${
                        completed
                          ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-300'
                          : 'bg-black/40 border-white/15 text-slate-300'
                      }`}
                    >
                      {completed ? 'Concluído ✓' : 'Em andamento'}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-amber-100">
                    {chapter.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {chapter.loreSummary}
                  </p>
                  {dlg && (
                    <div className="rounded-xl bg-[#0B0814] border border-white/10 p-3 space-y-1.5 text-xs">
                      <div className="font-bold text-amber-300">{dlg.introSpeaker}</div>
                      <p className="italic text-slate-200">“{dlg.introText}”</p>
                      <div className="text-rose-300/90 pt-1 border-t border-white/10">
                        <strong>Chefe:</strong> {dlg.preBossLine}
                      </div>
                      {completed && (
                        <div className="text-emerald-300 pt-1 border-t border-white/10">
                          <strong>{dlg.aftermathTitle}:</strong> {dlg.aftermathText}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}

        {tab === 'fragments' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {CODEX_LORE_FRAGMENTS.map((frag) => {
              const found = discoveredIds.includes(frag.id);
              return (
                <article
                  key={frag.id}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    found
                      ? 'bg-[#120F1D]'
                      : 'bg-[#0C0915] border-white/10 opacity-75'
                  }`}
                  style={found ? { borderColor: `${frag.accentColor}66` } : undefined}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                    <span style={{ color: found ? frag.accentColor : '#94A3B8' }}>
                      {frag.regionLabel}
                      {frag.coords ? ` · (${frag.coords.x}, ${frag.coords.y})` : ''}
                    </span>
                    {!found && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                  </div>
                  <h2 className="font-display text-base font-bold text-amber-100">
                    {found ? frag.title : 'Fragmento Desconhecido'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {found ? frag.text : frag.hint}
                  </p>
                </article>
              );
            })}
          </section>
        )}

        {tab === 'bestiary' && (
          <BestiaryPanel
            playerLevel={profile.heroLevels?.[profile.selectedHeroId] ?? profile.accountLevel ?? 1}
            discoveredMaps={profile.discoveredMaps ?? ['0,0']}
          />
        )}

        {tab === 'hero_chronicles' && (
          <HeroChroniclesPanel profile={profile} onUpdateProfile={onUpdateProfile} />
        )}

        {tab === 'threats' && (
          <ThreatChroniclesPanel
            playerId={profile.playerId}
            initialTab={initialThreatCoords ? 'map' : undefined}
            initialFocusCoords={initialThreatCoords}
            onSelectSeasonalEvent={onSelectSeasonalEvent}
          />
        )}
      </main>
    </div>
  );
}
