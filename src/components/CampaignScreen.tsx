import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Crown,
  Flame,
  Gift,
  Lock,
  Map as MapIcon,
  Play,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import {
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_CHAPTER_MAP,
  CAMPAIGN_DIFFICULTIES,
  getCampaignCompletionPercent,
  getNextCampaignStage,
  isChapterCompleted,
  isChapterUnlocked,
  isStageUnlocked,
  normalizeNarrativeCampaignState,
} from '../data/campaign';
import { CAMPAIGN_LORE, DRAGON_EGG_MAP, DRAGON_EGGS } from '../data/dragons';
import { BOSS_MAP } from '../data/enemies';
import { MAP_LOOKUP } from '../data/maps';
import {
  AZRAK_RUPTURE_ACTS,
  CHAPTER_NARRATIVES,
  HERO_ORIGIN_ARCS,
  REGIONAL_SIDE_QUESTS,
  claimHeroOriginStage,
  claimRegionalQuest,
  claimRuptureActStage,
} from '../data/storyExpansion';
import {
  evaluateSeason2Unlock,
  withSeason2AdminTestAccess,
  SEASON2_SIDE_STAGES,
} from '../data/season2Progression';
import { audioEngine } from '../services/audio';
import { playerRepository } from '../services/storage';
import {
  CampaignChapterId,
  CampaignDifficulty,
  CampaignRegionId,
  DragonId,
  HeroId,
  PlayerProfile,
  ScreenId,
} from '../types/game';
import { PaintedMenuBanner } from './PaintedMenuBanner';

interface CampaignScreenProps {
  profile: PlayerProfile;
  onStartRegionExpedition: (regionId: CampaignRegionId) => void;
  onStartCampaignStage?: (stageId: string, difficulty: CampaignDifficulty) => void;
  onStartCampaignCoop?: (stageId: string, difficulty: CampaignDifficulty) => void;
  onStartSeason2SideStage?: (stageId: string) => void;
  isAdmin?: boolean;
  onClaimChapterReward?: (chapterId: CampaignChapterId) => void;
  onClaimFiveDragonsMastery: () => void;
  onUpdateProfile?: (next: PlayerProfile) => void;
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
}

type CampaignTab =
  | 'season2'
  | 'narrative'
  | 'rupture_arc'
  | 'expeditions'
  | 'side_quests'
  | 'hero_origins'
  | 'chronicles';

function formatStageClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function CampaignScreen({
  profile,
  onStartRegionExpedition,
  onStartCampaignStage,
  onStartCampaignCoop,
  onStartSeason2SideStage,
  isAdmin,
  onClaimChapterReward,
  onClaimFiveDragonsMastery,
  onUpdateProfile,
  onNavigate,
  onBack,
}: CampaignScreenProps) {
  const [tab, setTab] = useState<CampaignTab>('narrative');
  const [questRegionFilter, setQuestRegionFilter] = useState<'all' | DragonId>('all');
  const [selectedOriginHero, setSelectedOriginHero] = useState<HeroId>(profile.selectedHeroId);
  const [storyFeedback, setStoryFeedback] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const regionalClaimed = profile.campaign.regionalQuestsClaimed ?? [];
  const activeOriginArc =
    HERO_ORIGIN_ARCS.find((a) => a.heroId === selectedOriginHero) ?? HERO_ORIGIN_ARCS[0];
  const originClaimedCount = profile.campaign.heroOriginStagesClaimed?.[activeOriginArc.heroId] ?? 0;

  const narrative = normalizeNarrativeCampaignState(profile.campaign.narrative);
  const [selectedChapterId, setSelectedChapterId] = useState<CampaignChapterId>(
    narrative.selectedChapterId
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<CampaignDifficulty>(
    narrative.selectedDifficulty
  );

  useEffect(() => {
    setSelectedChapterId(narrative.selectedChapterId);
  }, [narrative.selectedChapterId]);

  useEffect(() => {
    setSelectedDifficulty(narrative.selectedDifficulty);
  }, [narrative.selectedDifficulty]);

  const foundCount = DRAGON_EGGS.filter(
    (def) => profile.campaign.eggs[def.id].status !== 'not_found'
  ).length;
  const hatchedCount = DRAGON_EGGS.filter(
    (def) => profile.campaign.eggs[def.id].status === 'hatched'
  ).length;
  const allFiveDragonsAwakened = hatchedCount >= DRAGON_EGGS.length;
  const isNightmareUnlocked = narrative.nightmareUnlocked || allFiveDragonsAwakened;
  const sealStrengthPct = Math.max(12, Math.min(100, 12 + foundCount * 12 + hatchedCount * 5.6));

  const narrativeProgress = getCampaignCompletionPercent(narrative);
  const nextStage = getNextCampaignStage(narrative);
  const season2Access = withSeason2AdminTestAccess(
    evaluateSeason2Unlock(narrative, profile.season2),
    Boolean(isAdmin)
  );
  const completedSideStages = new Set(profile.season2?.completedSideStages ?? []);
  const nextSideStage =
    SEASON2_SIDE_STAGES.find((stage) => !completedSideStages.has(stage.id)) ??
    SEASON2_SIDE_STAGES[SEASON2_SIDE_STAGES.length - 1];
  const activeChapter = CAMPAIGN_CHAPTER_MAP[selectedChapterId] ?? CAMPAIGN_CHAPTERS[0];
  const activeChapterBoss = BOSS_MAP[activeChapter.bossId];
  const activeChapterEgg = activeChapter.dragonEggId
    ? DRAGON_EGG_MAP[activeChapter.dragonEggId]
    : null;
  const activeChapterUnlocked = isChapterUnlocked(narrative, activeChapter.id);
  const activeChapterCompleted = isChapterCompleted(narrative, activeChapter.id);
  const activeChapterRewardClaimed = narrative.claimedChapterRewards.includes(activeChapter.id);

  const activeDiffMeta =
    CAMPAIGN_DIFFICULTIES.find((d) => d.id === selectedDifficulty) ?? CAMPAIGN_DIFFICULTIES[0];

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-amber-500/25 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/60 cursor-pointer shrink-0"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-bold text-amber-200 truncate">
                {CAMPAIGN_LORE.title}
              </h1>
              <p className="text-xs text-slate-400 truncate">
                {narrativeProgress.completedCount}/{narrativeProgress.totalCount} Fases da História ·{' '}
                {foundCount}/5 Ovos · {hatchedCount}/5 Dragões Despertos
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onNavigate('world_map');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1A152B] hover:bg-[#231D3A] border border-amber-500/30 text-amber-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="w-4 h-4" />
              <span>Mapa do Mundo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onNavigate('journal');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1A152B] hover:bg-[#231D3A] border border-sky-500/35 text-sky-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-sky-300" />
              <span>Códice / Diário</span>
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onNavigate('treasures');
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1A152B] hover:bg-[#231D3A] border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Tesouros Ancestrais</span>
            </button>
          </div>
        </div>

        {/* Continuar a jornada: direto para onde o jogador parou */}
        {onStartCampaignStage && (
          <div className="max-w-6xl mx-auto mt-3">
            <button
              type="button"
              onClick={() => {
                audioEngine.playEpicStart();
                onStartCampaignStage(nextStage.id, selectedDifficulty);
              }}
              className="w-full min-h-[52px] px-5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm sm:text-base tracking-wider flex items-center justify-center gap-2.5 cursor-pointer shadow-[0_0_26px_rgba(245,158,11,0.35)]"
            >
              <Play className="w-5 h-5 fill-current shrink-0" />
              <span className="truncate">
                {narrative.azrakDefeated
                  ? 'CONTINUAR A JORNADA · CONFRONTO FINAL'
                  : `CONTINUAR A JORNADA · ${nextStage.name.toUpperCase()}`}
              </span>
            </button>
          </div>
        )}

        {/* Mode Switch Tabs */}
        <div className="max-w-6xl mx-auto mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('narrative');
            }}
            className={`min-h-[38px] px-4 rounded-xl border text-xs font-display font-bold tracking-wide flex items-center gap-2 cursor-pointer transition-all ${
              tab === 'narrative'
                ? 'bg-gradient-to-r from-amber-500 to-amber-400 border-amber-300 text-[#0B0812] shadow-[0_0_18px_rgba(245,158,11,0.3)]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:border-amber-400/50'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Campanha Narrativa (7 Capítulos)</span>
            <span className="font-mono-num text-[11px] opacity-85">
              {narrativeProgress.percent}%
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('expeditions');
            }}
            className={`min-h-[38px] px-4 rounded-xl border text-xs font-display font-bold tracking-wide flex items-center gap-2 cursor-pointer transition-all ${
              tab === 'expeditions'
                ? 'bg-gradient-to-r from-purple-500 to-fuchsia-500 border-purple-300 text-white shadow-[0_0_18px_rgba(168,85,247,0.3)]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:border-purple-400/50'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Expedições Livres</span>
            <span className="font-mono-num text-[11px] opacity-85">{foundCount}/5</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('side_quests');
            }}
            className={`min-h-[38px] px-4 rounded-xl border text-xs font-display font-bold tracking-wide flex items-center gap-2 cursor-pointer transition-all ${
              tab === 'side_quests'
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 border-emerald-300 text-[#07120E] shadow-[0_0_18px_rgba(16,185,129,0.28)]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:border-emerald-400/50'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Secundárias &amp; Contratos</span>
            <span className="font-mono-num text-[11px] opacity-85">
              {regionalClaimed.length}/{REGIONAL_SIDE_QUESTS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('hero_origins');
            }}
            className={`min-h-[38px] px-4 rounded-xl border text-xs font-display font-bold tracking-wide flex items-center gap-2 cursor-pointer transition-all ${
              tab === 'hero_origins'
                ? 'bg-gradient-to-r from-sky-500 to-indigo-500 border-sky-300 text-white shadow-[0_0_18px_rgba(56,189,248,0.28)]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:border-sky-400/50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Origem dos Heróis</span>
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('rupture_arc');
            }}
            className={`min-h-[38px] px-4 rounded-xl border text-xs font-display font-bold tracking-wide flex items-center gap-2 cursor-pointer transition-all ${
              tab === 'rupture_arc'
                ? 'bg-gradient-to-r from-rose-600 to-amber-500 border-amber-300 text-white shadow-[0_0_18px_rgba(244,63,94,0.3)]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:border-rose-400/50'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Arco da Ruptura (5 Atos)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('season2');
            }}
            className={`min-h-[38px] px-4 rounded-xl border text-xs font-display font-bold tracking-wide flex items-center gap-2 cursor-pointer transition-all ${
              tab === 'season2'
                ? 'bg-gradient-to-r from-cyan-500 to-sky-400 border-cyan-200 text-[#06121A] shadow-[0_0_18px_rgba(34,211,238,0.3)]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:border-cyan-400/50'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Temporada 2 · 84 Fases</span>
            <span className="font-mono-num text-[11px] opacity-85">
              {completedSideStages.size}/84
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('chronicles');
            }}
            className={`min-h-[38px] px-4 rounded-xl border text-xs font-display font-bold tracking-wide flex items-center gap-2 cursor-pointer transition-all ${
              tab === 'chronicles'
                ? 'bg-gradient-to-r from-amber-600 to-yellow-500 border-amber-200 text-[#0B0812] shadow-[0_0_18px_rgba(251,191,36,0.28)]'
                : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:border-amber-400/50'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Crônicas</span>
          </button>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 space-y-6">
        <PaintedMenuBanner image="/assets/images/lobby_theron.webp" title="Campanha de Darkoria" subtitle="Ache o ovo. Crie seu dragão. Voe montado nele." accentColor="#FACC15" />
        {tab === 'season2' ? (
          <section className="rounded-2xl border border-cyan-500/30 bg-[#0D1420] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-cyan-100">
                  Temporada 2 · O Despertar dos Céus
                </h2>
                <p className="text-xs text-slate-300">
                  84 fases secundárias nos 15 territórios de combate ·{' '}
                  {completedSideStages.size}/84 concluídas
                </p>
              </div>
              {season2Access.unlocked && onStartSeason2SideStage && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playEpicStart();
                    onStartSeason2SideStage(nextSideStage.id);
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-300 hover:brightness-110 text-[#06121A] font-display font-extrabold text-xs tracking-wider flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    CONTINUAR TEMPORADA 2 · FASE {nextSideStage.index}
                  </span>
                </button>
              )}
            </div>

            {!season2Access.unlocked && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 px-4 py-3 text-xs text-amber-200 flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Conclua a Primeira Temporada e derrote Azrak para liberar as 84 fases da
                  Temporada 2. ({season2Access.completedStageCount}/
                  {season2Access.totalRequiredStages} fases da Temporada 1)
                </span>
              </div>
            )}

            {(['Ato I · Fronteiras', 'Ato II · Coração Ancestral', 'Ato III · Ruptura Celeste'] as const).map(
              (act) => (
                <div key={act} className="space-y-2.5">
                  <h3 className="font-display text-sm font-bold text-cyan-200">{act}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {SEASON2_SIDE_STAGES.filter((stage) => stage.act === act).map((stage) => {
                      const done = completedSideStages.has(stage.id);
                      return (
                        <article
                          key={stage.id}
                          className="rounded-xl border border-cyan-500/20 bg-[#101A2A] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                              Fase {stage.index} · Nv. recomendado {stage.recommendedLevel}
                              {done ? ' · Concluída' : ''}
                            </div>
                            <div className="font-display text-sm font-bold text-slate-50 truncate">
                              {stage.title}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {stage.objective}
                            </div>
                            <div className="text-[11px] text-amber-200 font-mono-num">
                              +{stage.rewardSummary.coins} Ouro · +{stage.rewardSummary.xp} XP · +
                              {stage.rewardSummary.elementalEssence} Essência
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!season2Access.unlocked || !onStartSeason2SideStage}
                            onClick={() => {
                              if (!season2Access.unlocked || !onStartSeason2SideStage) return;
                              audioEngine.playEpicStart();
                              onStartSeason2SideStage(stage.id);
                            }}
                            className={`shrink-0 min-h-[42px] px-4 rounded-xl font-display font-bold text-xs tracking-wider flex items-center gap-1.5 ${
                              season2Access.unlocked && onStartSeason2SideStage
                                ? 'bg-gradient-to-r from-cyan-400 to-sky-300 hover:brightness-110 text-[#06121A] cursor-pointer'
                                : 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {season2Access.unlocked ? (
                              <>
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>{done ? 'REJOGAR' : 'JOGAR'}</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>BLOQUEADA</span>
                              </>
                            )}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>
        ) : tab === 'narrative' ? (
          <>
            {/* Azrak Story Banner & Continue Campaign CTA */}
            <section className="relative rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#191128] via-[#120D1E] to-[#1D0C17] p-5 overflow-hidden">
              <div
                className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent"
                aria-hidden="true"
              />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                <div className="lg:col-span-8 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider text-rose-300 uppercase">
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>Saga Oficial de Darkoria · Kael vs. AZRAK, o Devorador de Almas</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-100">
                    Os Cinco Ovos Ancestrais &amp; A Cidadela Sombria
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Os cinco dragões — Ignar, Glacius, Noxar, Sylvara e Aetherion — esconderam seus
                    ovos por todo o continente antes do ataque de AZRAK. Avance pelos 7 capítulos,
                    desperte os guardiões e enfrente AZRAK no trono da Cidadela Sombria.
                  </p>

                  <div className="pt-1 flex flex-wrap items-center gap-2.5">
                    {onStartCampaignStage && (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playEpicStart();
                          onStartCampaignStage(nextStage.id, selectedDifficulty);
                        }}
                        className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs tracking-wider flex items-center gap-2 cursor-pointer shadow-[0_0_22px_rgba(245,158,11,0.3)] whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>
                          {narrative.azrakDefeated
                            ? 'CONTINUAR A JORNADA · CONFRONTO FINAL'
                            : `CONTINUAR A JORNADA · ${nextStage.name.toUpperCase()}`}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onNavigate('dragons');
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-[#1D1631] hover:bg-[#281F42] border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Flame className="w-4 h-4 text-orange-400" />
                      <span>Meus Dragões ({hatchedCount}/5)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onNavigate('journal');
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-[#1D1631] hover:bg-[#281F42] border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-4 h-4 text-sky-400" />
                      <span>Diário</span>
                    </button>
                  </div>
                </div>

                {/* Narrative Completion Status */}
                <div className="lg:col-span-4 rounded-xl bg-[#0D0916]/90 border border-amber-500/25 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-semibold uppercase tracking-wider">
                      Progresso da História
                    </span>
                    <span className="font-mono-num font-bold text-amber-300">
                      {narrativeProgress.completedCount}/{narrativeProgress.totalCount} Fases
                    </span>
                  </div>

                  <div className="h-3 w-full rounded-md bg-black/75 border border-amber-500/20 overflow-hidden">
                    <div
                      className="darkoria-shimmer-bar h-full bg-gradient-to-r from-amber-500 via-orange-400 to-emerald-400 transition-[width] duration-300"
                      style={{ width: `${Math.max(4, narrativeProgress.percent)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Modo Pesadelo</span>
                    <span
                      className={`font-bold ${
                        isNightmareUnlocked ? 'text-rose-300' : 'text-slate-400'
                      }`}
                    >
                      {isNightmareUnlocked ? 'DESBLOQUEADO' : '100% da Jornada'}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Fragmentos Ancestrais</span>
                    <span className="font-mono-num font-bold text-amber-200">
                      {(profile.campaign.ancestralFragments ?? 0).toLocaleString('pt-BR')}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Interactive SVG World Map of Darkoria (7 Chapters) */}
            <section className="rounded-2xl border border-amber-400/35 bg-gradient-to-b from-[#241D3E] to-[#1B1530] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-amber-100 flex items-center gap-2">
                    <MapIcon className="w-4 h-4 text-amber-400" />
                    <span>Mapa da Campanha de Darkoria</span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    O mundo corrompido reacende a cada capítulo que você conclui. Toque num medalhão para ver fases, missões e recompensas.
                  </p>
                </div>
                <span className="text-[11px] text-amber-200/85 font-semibold">
                  Capítulo Atual: {activeChapter.number}/7
                </span>
              </div>

              <div className="relative rounded-xl border border-amber-400/40 overflow-hidden">
                <img src="/assets/images/darkoria_official_home_bg_1795430454058.webp" alt="" aria-hidden="true" draggable={false} loading="lazy" className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover opacity-45 brightness-110 saturate-[1.1]" />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#171126]/55 via-transparent to-[#171126]/70" aria-hidden="true" />
                <svg
                  viewBox="0 0 1000 420"
                  className="relative w-full h-64 sm:h-80 block select-none"
                  role="img"
                  aria-label="Mapa interativo dos 7 capítulos de Darkoria"
                >
                  <defs>
                    <radialGradient id="darkoriaMapGlow" cx="50%" cy="48%" r="60%">
                      <stop offset="0%" stopColor="rgba(168,85,247,0.16)" />
                      <stop offset="65%" stopColor="rgba(245,158,11,0.06)" />
                      <stop offset="100%" stopColor="rgba(5,4,10,0)" />
                    </radialGradient>
                  </defs>

                  <rect x="0" y="0" width="1000" height="420" fill="url(#darkoriaMapGlow)" />

                  {/* Decorative grid contours */}
                  <g stroke="rgba(148,163,184,0.08)" strokeWidth="1" fill="none">
                    <ellipse cx="500" cy="210" rx="430" ry="165" strokeDasharray="8 6" />
                    <ellipse cx="500" cy="210" rx="280" ry="110" strokeDasharray="4 6" />
                    <line x1="60" y1="210" x2="940" y2="210" />
                    <line x1="500" y1="30" x2="500" y2="390" />
                  </g>

                  {/* Biomas pintados: cada capítulo tinge sua região; concluído
                      reacende forte, bloqueado fica sob névoa cinzenta. */}
                  {CAMPAIGN_CHAPTERS.map((ch) => {
                    const cx = ch.worldMapCoords.xPct * 10;
                    const cy = ch.worldMapCoords.yPct * 4.2;
                    const unlocked = isChapterUnlocked(narrative, ch.id);
                    const completed = isChapterCompleted(narrative, ch.id);
                    return (
                      <g key={`biome-${ch.id}`} pointerEvents="none">
                        <ellipse cx={cx} cy={cy} rx="150" ry="92" fill={ch.accentColor} opacity={completed ? 0.30 : unlocked ? 0.18 : 0.05} />
                        <ellipse cx={cx} cy={cy} rx="86" ry="54" fill={ch.accentColor} opacity={completed ? 0.22 : unlocked ? 0.12 : 0.03} />
                        {!unlocked && (
                          <>
                            <ellipse cx={cx} cy={cy - 6} rx="118" ry="58" fill="rgba(148,163,184,0.20)" />
                            <ellipse cx={cx - 34} cy={cy + 16} rx="88" ry="40" fill="rgba(100,116,139,0.22)" />
                            <ellipse cx={cx + 40} cy={cy + 22} rx="76" ry="34" fill="rgba(148,163,184,0.16)" />
                          </>
                        )}
                      </g>
                    );
                  })}

                  {/* Route connections between chapters 1..7 */}
                  {CAMPAIGN_CHAPTERS.slice(0, -1).map((ch, idx) => {
                    const nextCh = CAMPAIGN_CHAPTERS[idx + 1];
                    const x1 = ch.worldMapCoords.xPct * 10;
                    const y1 = ch.worldMapCoords.yPct * 4.2;
                    const x2 = nextCh.worldMapCoords.xPct * 10;
                    const y2 = nextCh.worldMapCoords.yPct * 4.2;
                    const unlocked = isChapterUnlocked(narrative, nextCh.id);
                    const completed = isChapterCompleted(narrative, ch.id);
                    const mx = (x1 + x2) / 2;
                    const my = (y1 + y2) / 2 - 34;
                    return (
                      <g key={`route-${ch.id}-${nextCh.id}`} pointerEvents="none">
                        {completed && (
                          <path d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`} fill="none" stroke="rgba(245,197,66,0.35)" strokeWidth="9" strokeLinecap="round" />
                        )}
                        <path
                          d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                          fill="none"
                          stroke={completed ? '#F5C542' : unlocked ? '#F59E0B' : 'rgba(148,163,184,0.35)'}
                          strokeWidth={completed ? 4.5 : unlocked ? 3.5 : 2}
                          strokeLinecap="round"
                          strokeDasharray={unlocked || completed ? undefined : '7 7'}
                        />
                      </g>
                    );
                  })}

                  {/* 7 Chapter Nodes */}
                  {CAMPAIGN_CHAPTERS.map((ch) => {
                    const cx = ch.worldMapCoords.xPct * 10;
                    const cy = ch.worldMapCoords.yPct * 4.2;
                    const unlocked = isChapterUnlocked(narrative, ch.id);
                    const completed = isChapterCompleted(narrative, ch.id);
                    const isSelected = selectedChapterId === ch.id;
                    const clearedCount = ch.stages.filter((s) =>
                      Boolean(narrative.completedStages[s.id])
                    ).length;

                    return (
                      <g
                        key={ch.id}
                        onClick={() => {
                          audioEngine.playUiClick();
                          setSelectedChapterId(ch.id);
                        }}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r="34"
                            fill="none"
                            stroke="#FDE68A"
                            strokeWidth="2.5"
                            strokeDasharray="6 4"
                          />
                        )}
                        <circle cx={cx} cy={cy} r="27" fill="rgba(5,4,10,0.55)" />
                        <circle
                          cx={cx}
                          cy={cy}
                          r="24"
                          fill={completed ? '#3A2A05' : unlocked ? '#241D3E' : '#1E2433'}
                          stroke={isSelected ? '#FDE047' : completed ? '#F5C542' : unlocked ? ch.accentColor : '#64748B'}
                          strokeWidth={isSelected ? 4 : 3}
                        />
                        <circle cx={cx} cy={cy} r="18.5" fill="none" stroke={completed ? 'rgba(245,197,66,0.75)' : unlocked ? `${ch.accentColor}88` : 'rgba(148,163,184,0.4)'} strokeWidth="1.6" strokeDasharray="3 3" />
                        <text
                          x={cx}
                          y={cy + 5}
                          textAnchor="middle"
                          fill={unlocked ? '#FEF3C7' : '#94A3B8'}
                          fontSize="15"
                          fontWeight="800"
                        >
                          {ch.number === 7 ? 'AZ' : ch.number}
                        </text>

                        {/* Chapter label pill */}
                        <rect
                          x={cx - 64}
                          y={cy + 28}
                          width="128"
                          height="34"
                          rx="7"
                          fill="rgba(9,7,16,0.9)"
                          stroke={isSelected ? '#F59E0B' : 'rgba(255,255,255,0.14)'}
                          strokeWidth="1"
                        />
                        <text
                          x={cx}
                          y={cy + 43}
                          textAnchor="middle"
                          fill={unlocked ? '#F8FAFC' : '#94A3B8'}
                          fontSize="10.5"
                          fontWeight="700"
                        >
                          {ch.regionLabel.length > 20
                            ? `${ch.regionLabel.slice(0, 19)}…`
                            : ch.regionLabel}
                        </text>
                        <text
                          x={cx}
                          y={cy + 56}
                          textAnchor="middle"
                          fill={
                            completed
                              ? '#34D399'
                              : ch.dragonEggId
                                ? '#FBBF24'
                                : ch.number === 7
                                  ? '#FB7185'
                                  : '#CBD5E1'
                          }
                          fontSize="9.5"
                          fontWeight="600"
                        >
                          {completed
                            ? `Concluído (${clearedCount}/4)`
                            : unlocked
                              ? `${clearedCount}/4 Fases${ch.dragonEggId ? ' · Ovo' : ''}`
                              : 'Bloqueado'}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Quick Horizontal Chapter Selector Pills */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="group" aria-label="Capítulos da campanha">
                {CAMPAIGN_CHAPTERS.map((ch) => {
                  const unlocked = isChapterUnlocked(narrative, ch.id);
                  const completed = isChapterCompleted(narrative, ch.id);
                  const selected = ch.id === selectedChapterId;
                  return (
                    <button
                      key={`pill-${ch.id}`}
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        setSelectedChapterId(ch.id);
                      }}
                      className={`min-h-[44px] px-1 py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer transition-all ${
                        selected
                          ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                          : unlocked
                            ? 'bg-[#171226] border-purple-500/30 text-slate-300 hover:border-amber-400/50'
                            : 'bg-[#0F0C19] border-white/10 text-slate-500'
                      }`}
                    >
                      {completed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : !unlocked ? (
                        <Lock className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: ch.accentColor }}
                        />
                      )}
                      <span className="sm:hidden">{ch.number}</span><span className="hidden sm:inline">Cap. {ch.number}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Difficulty Selector */}
            <section className="rounded-2xl border border-purple-500/25 bg-[#110D1D] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-amber-100">
                  Dificuldade da Missão
                </h2>
                <span className="text-xs text-slate-300">{activeDiffMeta.description}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {CAMPAIGN_DIFFICULTIES.map((diff) => {
                  const locked = Boolean(diff.requiresNightmareUnlock && !isNightmareUnlocked);
                  const selected = selectedDifficulty === diff.id;
                  return (
                    <button
                      key={diff.id}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        audioEngine.playUiClick();
                        setSelectedDifficulty(diff.id);
                      }}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        locked
                          ? 'bg-[#0C0A14] border-white/10 opacity-55 cursor-not-allowed'
                          : selected
                            ? 'bg-[#1D1531] shadow-[0_0_16px_rgba(245,158,11,0.2)] cursor-pointer'
                            : 'bg-[#140F22] border-white/10 hover:border-amber-400/45 cursor-pointer'
                      }`}
                      style={
                        selected && !locked
                          ? { borderColor: diff.accentColor }
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="font-display text-xs sm:text-sm font-bold"
                          style={{ color: locked ? '#94A3B8' : diff.accentColor }}
                        >
                          {diff.label}
                        </span>
                        {locked ? (
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ) : (
                          <span
                            className="font-mono-num text-[10px] font-extrabold px-2 py-0.5 rounded-full border shrink-0"
                            style={{ color: diff.accentColor, borderColor: `${diff.accentColor}99`, backgroundColor: `${diff.accentColor}22` }}
                          >
                            ×{diff.rewardMult.toFixed(2)} Loot
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        {locked
                          ? 'Complete 100% da jornada (5/5 Dragões ou AZRAK)'
                          : diff.id === 'pesadelo'
                            ? 'Chefes Reforçados · Saque Mítico/Ancestral · +Ranking'
                            : `Inimigos ×${diff.enemyHpMult.toFixed(2)} HP`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Selected Chapter Details & Milestone */}
            <section
              className="rounded-2xl border bg-[#120E1F] p-5 space-y-4"
              style={{ borderColor: `${activeChapter.accentColor}66` }}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">
                    <span style={{ color: activeChapter.accentColor }}>
                      {activeChapter.regionLabel}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-rose-300 flex items-center gap-1">
                      <Skull className="w-3.5 h-3.5" />
                      Chefe: {activeChapterBoss.name}
                    </span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-100">
                    {activeChapter.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {activeChapter.loreSummary}
                  </p>
                  {CHAPTER_NARRATIVES[activeChapter.id] && (
                    <div className="mt-2 rounded-xl border border-amber-500/25 bg-[#0D0A18]/90 p-3 space-y-1.5 text-xs">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        {CHAPTER_NARRATIVES[activeChapter.id].introSpeaker}
                      </div>
                      <p className="italic text-slate-200 leading-relaxed">
                        “{CHAPTER_NARRATIVES[activeChapter.id].introText}”
                      </p>
                      <div className="text-[11px] text-rose-300/90 pt-1 border-t border-white/10">
                        <strong>Antes do chefe:</strong> {CHAPTER_NARRATIVES[activeChapter.id].preBossLine}
                      </div>
                      {activeChapterCompleted && (
                        <div className="text-[11px] text-emerald-300 pt-1 border-t border-white/10">
                          <strong>{CHAPTER_NARRATIVES[activeChapter.id].aftermathTitle}:</strong>{' '}
                          {CHAPTER_NARRATIVES[activeChapter.id].aftermathText}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Chapter Dragon Egg / Milestone Box */}
                <div className="lg:w-80 shrink-0 rounded-xl border border-white/10 bg-[#0B0814] p-3.5 space-y-2.5">
                  {activeChapterEgg ? (
                    <div className="flex items-center gap-3">
                      <img
                        src={activeChapterEgg.imageUrl}
                        alt={activeChapterEgg.eggName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover object-center border shadow-[0_4px_12px_rgba(0,0,0,0.6)] shrink-0"
                        style={{ borderColor: activeChapterEgg.glowColor }}
                      />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Recompensa da Fase 4
                        </div>
                        <div className="font-display text-sm font-bold text-slate-100 truncate">
                          {activeChapterEgg.eggName}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          Desperta {activeChapterEgg.dragonName}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <Crown className="w-6 h-6 text-amber-400 shrink-0" />
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Marco do Capítulo {activeChapter.number}
                        </div>
                        <div className="text-xs font-semibold text-slate-200">
                          {activeChapter.milestoneReward.label}
                        </div>
                      </div>
                    </div>
                  )}

                  {activeChapterRewardClaimed ? (
                    <div className="w-full py-2 px-3 rounded-lg bg-emerald-950/60 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Marco do Capítulo Resgatado</span>
                    </div>
                  ) : activeChapterCompleted && onClaimChapterReward ? (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playChestOpen();
                        onClaimChapterReward(activeChapter.id);
                      }}
                      className="w-full min-h-[38px] px-3 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Gift className="w-4 h-4" />
                      <span>RESGATAR MARCO (+{activeChapter.milestoneReward.coins} Ouro)</span>
                    </button>
                  ) : (
                    <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-white/10">
                      <span>Conclua as 4 fases para resgatar</span>
                      <span className="font-mono-num font-bold text-amber-300">
                        +{activeChapter.milestoneReward.crystals} Cristais
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {!activeChapterUnlocked && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Conclua o capítulo anterior para desbloquear as fases de{' '}
                    <strong>{activeChapter.title}</strong>.
                  </span>
                </div>
              )}

              {/* 4 Stage Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeChapter.stages.map((stage) => {
                  const unlocked = isStageUnlocked(narrative, stage.id, allFiveDragonsAwakened);
                  const record = narrative.completedStages[stage.id];
                  const isFirstClear = !record;
                  const stageRewards = isFirstClear
                    ? stage.firstClearRewards
                    : stage.replayRewards;
                  const stageBoss = stage.bossId ? BOSS_MAP[stage.bossId] : null;
                  const mapDef = MAP_LOOKUP[stage.mapId];

                  return (
                    <article
                      key={stage.id}
                      className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors ${
                        unlocked
                          ? 'bg-[#161126] border-purple-500/30 hover:border-amber-400/55'
                          : 'bg-[#0E0B18] border-white/10 opacity-75'
                      }`}
                    >
                      <div className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
                              <span className="text-amber-300">
                                Fase {activeChapter.number}.{stage.stageNumber}
                              </span>
                              <span className="text-slate-500">·</span>
                              <span className="text-slate-400 truncate">
                                {stage.scenarioLabel || mapDef?.name}
                              </span>
                            </div>
                            <h3 className="font-display text-base sm:text-lg font-bold text-slate-50 mt-0.5">
                              {stage.name}
                            </h3>
                            <div className="text-xs text-purple-200/85 font-medium">
                              {stage.subtitle}
                            </div>
                          </div>

                          {record ? (
                            <span className="shrink-0 px-2 py-0.5 rounded-lg bg-emerald-950/75 border border-emerald-400/45 text-[10px] font-bold text-emerald-200 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Concluída
                            </span>
                          ) : unlocked ? (
                            <span className="shrink-0 px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold text-amber-200">
                              Disponível
                            </span>
                          ) : (
                            <span className="shrink-0 px-2 py-0.5 rounded-lg bg-black/50 border border-white/15 text-[10px] font-bold text-slate-400 flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              Bloqueada
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                          {stage.description}
                        </p>

                        {/* Objectives & Boss Summary */}
                        <div className="rounded-xl bg-[#0D0A18] border border-white/10 p-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Objetivo:</span>
                            <span className="font-semibold text-amber-200 text-right">
                              {stage.objectiveLabel} ({stage.objectiveTarget})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Secundária (+18%):</span>
                            <span className="font-semibold text-emerald-300 text-right">
                              {stage.sideQuestTitle}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Área Secreta:</span>
                            <span className="text-purple-200 text-right">{stage.secretAreaName}</span>
                          </div>
                          {stageBoss && (
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                              <span className="text-rose-300 font-semibold flex items-center gap-1">
                                <Crown className="w-3.5 h-3.5 text-amber-400" />
                                Chefe da Fase:
                              </span>
                              <span className="font-bold text-rose-200">{stageBoss.name}</span>
                            </div>
                          )}
                        </div>

                        {/* Rewards & Best Time */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-200 font-mono-num font-bold">
                              +{Math.round(stageRewards.coins * activeDiffMeta.rewardMult)} Ouro
                            </span>
                            <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200 font-mono-num font-bold">
                              +{Math.round(stageRewards.crystals * activeDiffMeta.rewardMult)} Cristais
                            </span>
                            {isFirstClear && stage.firstClearRewards.dragonEggId && (
                              <span className="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-400/45 text-orange-200 font-bold">
                                Ovo Dracônico!
                              </span>
                            )}
                          </div>

                          {record && (
                            <span className="text-slate-400 flex items-center gap-1 font-mono-num">
                              <Clock className="w-3 h-3 text-sky-400" />
                              {formatStageClock(record.bestTimeSec)} · {record.clearCount}×
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Stage Action Buttons */}
                      <div className="px-4 py-3 bg-[#0E0B18] border-t border-white/10 flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={!unlocked || !onStartCampaignStage}
                          onClick={() => {
                            if (!unlocked || !onStartCampaignStage) return;
                            audioEngine.playEpicStart();
                            onStartCampaignStage(stage.id, selectedDifficulty);
                          }}
                          className={`flex-1 min-h-[42px] rounded-xl font-display font-bold text-xs tracking-wider flex items-center justify-center gap-2 transition-all ${
                            unlocked && onStartCampaignStage
                              ? 'bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] cursor-pointer'
                              : 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {unlocked ? (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>{record ? 'REJOGAR FASE' : 'JOGAR FASE'}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              <span>BLOQUEADA</span>
                            </>
                          )}
                        </button>

                        {stage.coopCompatible && (
                          <button
                            type="button"
                            disabled={!unlocked || !onStartCampaignCoop}
                            onClick={() => {
                              if (!unlocked || !onStartCampaignCoop) return;
                              audioEngine.playUiClick();
                              onStartCampaignCoop(stage.id, selectedDifficulty);
                            }}
                            title="Abrir sala Co-op (até 4 jogadores) para esta fase"
                            className={`min-h-[42px] px-3.5 rounded-xl border font-display font-bold text-xs flex items-center gap-1.5 transition-all whitespace-nowrap ${
                              unlocked && onStartCampaignCoop
                                ? 'bg-[#1A1632] hover:bg-[#241E45] border-sky-400/45 text-sky-200 cursor-pointer'
                                : 'bg-[#12101C] border-white/10 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>CO-OP (4P)</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <>
            {/* Azrak Threat & Lore Banner (Existing 5 Dragons Free Expeditions) */}
            <section className="relative rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#191128] via-[#120D1E] to-[#1D0C17] p-5 sm:p-6 overflow-hidden">
              <div
                className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent"
                aria-hidden="true"
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                <div className="lg:col-span-8">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-rose-300 uppercase">
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{CAMPAIGN_LORE.antagonist}</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-100 mt-1.5">
                    {CAMPAIGN_LORE.subtitle}
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed mt-2">
                    {CAMPAIGN_LORE.prologue}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onNavigate('world_map');
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-xs tracking-wider flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Compass className="w-4 h-4" />
                      <span>ABRIR MAPA DO MUNDO</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onNavigate('dragons');
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[#1D1631] hover:bg-[#281F42] border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Flame className="w-4 h-4 text-orange-400" />
                      <span>Meus Dragões ({hatchedCount}/5)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onNavigate('journal');
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[#1D1631] hover:bg-[#281F42] border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-4 h-4 text-sky-400" />
                      <span>Diário de Aventuras</span>
                    </button>
                  </div>
                </div>

                {/* Seal Integrity Status */}
                <div className="lg:col-span-4 rounded-xl bg-[#0D0916]/90 border border-amber-500/25 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-semibold uppercase tracking-wider">
                      Selo Dimensional
                    </span>
                    <span className="font-mono-num font-bold text-amber-300">
                      {foundCount}/5 Ovos
                    </span>
                  </div>

                  <div className="h-3 w-full rounded-md bg-black/75 border border-amber-500/20 overflow-hidden">
                    <div
                      className="darkoria-shimmer-bar h-full bg-gradient-to-r from-rose-600 via-amber-500 to-emerald-400 transition-[width] duration-300"
                      style={{ width: `${sealStrengthPct}%` }}
                    />
                  </div>

                  <div className="text-xs text-slate-300 leading-relaxed">
                    {hatchedCount === 5
                      ? 'Os cinco dragões ancestrais despertaram! O selo dimensional de Azrak foi restaurado.'
                      : foundCount === 5
                        ? 'Todos os 5 ovos foram recuperados! Choque-os na Câmara de Incubação para despertar os guardiões.'
                        : 'Explore cada região, decifre 3 pistas ocultas, abra a masmorra secreta e derrote o guardião do ovo.'}
                  </div>

                  <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Essência Elemental</span>
                    <span className="font-mono-num font-bold text-purple-300">
                      {profile.campaign.elementalEssence.toLocaleString('pt-BR')}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Marco de Conclusão da Fase 1: Mestre dos Cinco Dragões */}
            <section className="rounded-2xl border border-amber-400/45 bg-gradient-to-r from-[#1D132B] via-[#26162E] to-[#2C1A12] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Marco da Fase 1 · Mestre dos Cinco Dragões ({hatchedCount}/5)</span>
                </div>
                <h3 className="font-display text-base sm:text-lg font-bold text-amber-100">
                  Título “Senhor dos Cinco Dragões” + 10% Atributos + Tesouro 100%
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Desperte os 5 dragões lendários para reivindicar +1.500 Ouro, +100 Cristais, +120 Essências, +15 Fragmentos Ancestrais, o título exclusivo, +10% em todos os atributos e acesso imediato ao Modo Pesadelo.
                </p>
              </div>
              <div className="shrink-0">
                {profile.campaign.fiveDragonsMasteryClaimed ? (
                  <div className="px-4 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-400/45 text-emerald-200 text-xs font-bold flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>Ativo: Senhor dos Cinco Dragões · +10% Atributos</span>
                  </div>
                ) : hatchedCount === 5 ? (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playChestOpen();
                      onClaimFiveDragonsMastery();
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs tracking-wider cursor-pointer whitespace-nowrap"
                  >
                    RESGATAR TÍTULO &amp; +10% ATRIBUTOS
                  </button>
                ) : (
                  <div className="px-4 py-2.5 rounded-xl bg-black/35 border border-amber-500/20 text-amber-200/75 text-xs font-semibold flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                    <span>Desperte {5 - hatchedCount} dragão(ões)</span>
                  </div>
                )}
              </div>
            </section>

            {/* How Exploration Works */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
                <div className="font-display font-bold text-amber-300">1. Desvende as 3 Pistas</div>
                <p className="text-slate-300 mt-1 leading-relaxed">
                  Os ovos nunca aparecem de imediato. Siga a bússola arcana para coletar 3 estelas rúnicas espalhadas pela região.
                </p>
              </div>
              <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
                <div className="font-display font-bold text-amber-300">2. Masmorra Secreta &amp; Guardião</div>
                <p className="text-slate-300 mt-1 leading-relaxed">
                  Com as 3 pistas, o santuário oculto é revelado. Entre no altar e vença o Guardião para manifestar o ovo elemental.
                </p>
              </div>
              <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
                <div className="font-display font-bold text-amber-300">3. Incube e Desperte o Dragão</div>
                <p className="text-slate-300 mt-1 leading-relaxed">
                  Aqueça o ovo em Tesouros Ancestrais com batalhas reais e Essência Elemental para lutar ao lado do seu dragão 3D.
                </p>
              </div>
            </section>

            {/* 5 Campaign Chapters / Regions */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-lg font-bold text-amber-100">
                  Os Cinco Capítulos Elementais
                </h2>
                <span className="text-xs text-slate-400">
                  Ordem livre de exploração
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {DRAGON_EGGS.map((def, idx) => {
                  const egg = profile.campaign.eggs[def.id];
                  const mapDef = MAP_LOOKUP[def.regionId];
                  const bossDef = BOSS_MAP[def.exclusiveBossId];
                  const statusLabel =
                    egg.status === 'hatched'
                      ? 'Chocado · Dragão Desperto'
                      : egg.status === 'found'
                        ? 'Ovo Encontrado'
                        : 'Não Encontrado';

                  return (
                    <article
                      key={def.id}
                      className="rounded-2xl bg-[#120F1D] border border-purple-500/25 hover:border-amber-400/50 transition-colors overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div
                          className="h-1 w-full"
                          style={{
                            background: `linear-gradient(90deg, ${def.primaryColor}, ${def.secondaryColor})`,
                          }}
                        />
                        <div className="p-4 flex gap-3.5 items-start">
                          <div
                            className="w-20 h-20 rounded-xl overflow-hidden border shrink-0 bg-[#0A0812] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06),0_6px_16px_rgba(0,0,0,0.55)] flex items-center justify-center relative"
                            style={{ borderColor: `${def.primaryColor}88` }}
                          >
                            {!failedImages[def.id] ? (
                              <img
                                src={def.imageUrl}
                                alt={def.eggName}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [def.id]: true }))
                                }
                                className={`w-full h-full object-cover object-center ${
                                  egg.status === 'not_found' ? 'opacity-60 saturate-50' : ''
                                }`}
                              />
                            ) : (
                              <Sparkles className="w-8 h-8" style={{ color: def.primaryColor }} />
                            )}
                            {egg.status === 'not_found' && (
                              <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                <Lock className="w-5 h-5 text-amber-200/90" />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Capítulo {idx + 1} · {def.elementLabel}
                            </div>
                            <h3 className="font-display text-base font-bold text-slate-50 truncate mt-0.5">
                              {def.regionName}
                            </h3>
                            <div
                              className="text-xs font-semibold mt-0.5"
                              style={{ color: def.glowColor }}
                            >
                              {def.eggName}
                            </div>
                            <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                              {egg.status !== 'not_found' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : (
                                <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              )}
                              <span
                                className={
                                  egg.status === 'hatched'
                                    ? 'text-emerald-300 font-semibold'
                                    : egg.status === 'found'
                                      ? 'text-amber-300 font-semibold'
                                      : 'text-slate-300'
                                }
                              >
                                {statusLabel}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="px-4 pb-3 space-y-2 text-xs">
                          <p className="text-slate-300 leading-relaxed line-clamp-2">
                            {mapDef.description}
                          </p>

                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                            <div>
                              <span className="text-slate-400 block text-[11px]">Pistas</span>
                              <span className="font-mono-num font-bold text-amber-200">
                                {egg.status !== 'not_found' ? 3 : egg.cluesFound.length}/3
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[11px]">Chefe Exclusivo</span>
                              <span className="font-semibold text-rose-300 flex items-center gap-1 truncate">
                                <Swords className="w-3 h-3 shrink-0" />
                                {bossDef.name}
                              </span>
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-400">
                            Masmorra Secreta:{' '}
                            <strong className="text-slate-200">{def.secretDungeonName}</strong>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 pt-2 border-t border-white/10 bg-[#0E0B18]">
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playUiClick();
                            onStartRegionExpedition(def.regionId);
                          }}
                          className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>
                            {egg.status === 'not_found' ? 'EXPLORAR REGIÃO' : 'REVISITAR REGIÃO'}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {tab === 'side_quests' && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-[#120F1D] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-emerald-200">
                  Missões Secundárias &amp; Contratos Regionais
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  3 contratos exclusivos em cada região elemental (15 no total) com coordenadas da grade 7×7 e recompensas reais.
                </p>
              </div>
              <div className="font-mono-num text-sm font-bold text-amber-300 shrink-0">
                {regionalClaimed.length} / {REGIONAL_SIDE_QUESTS.length} concluídas
              </div>
            </div>

            {storyFeedback && (
              <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-100">
                {storyFeedback}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'ignar', 'glacius', 'sylvara', 'noxar', 'aetherion'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setQuestRegionFilter(r);
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold uppercase tracking-wide cursor-pointer ${
                    questRegionFilter === r
                      ? 'bg-emerald-500 border-emerald-300 text-[#07120E]'
                      : 'bg-[#151024] border-purple-500/30 text-slate-300 hover:border-emerald-400/50'
                  }`}
                >
                  {r === 'all' ? 'Todas (15)' : r}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {REGIONAL_SIDE_QUESTS.filter((q) =>
                questRegionFilter === 'all' ? true : q.dragonId === questRegionFilter
              ).map((quest) => {
                const isClaimed = regionalClaimed.includes(quest.id);
                return (
                  <article
                    key={quest.id}
                    className="rounded-2xl border bg-[#120F1D] p-4 flex flex-col justify-between gap-3"
                    style={{ borderColor: isClaimed ? 'rgba(16,185,129,0.5)' : `${quest.accentColor}55` }}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                        <span style={{ color: quest.accentColor }}>{quest.regionLabel}</span>
                        <span className="font-mono-num text-slate-400">
                          ({quest.targetCoords.x}, {quest.targetCoords.y})
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-amber-100">
                        {quest.title}
                      </h3>
                      <p className="text-[11px] italic text-slate-300 leading-relaxed">
                        {quest.dialogueIntro}
                      </p>
                      <div className="rounded-lg bg-[#0B0814] border border-white/10 px-2.5 py-2 text-[11px] text-slate-200">
                        <strong className="text-amber-300">Objetivo:</strong> {quest.objectiveLabel}
                      </div>
                      <div className="text-[11px] text-emerald-300/95 font-medium">
                        Recompensa: {quest.rewards.coins} Ouro · {quest.rewards.crystals} Diamantes ·{' '}
                        {quest.rewards.xp} XP
                        {quest.rewards.itemLabel ? ` · ${quest.rewards.itemLabel}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          onNavigate('world_map');
                        }}
                        className="flex-1 min-h-[36px] rounded-xl bg-[#1A152B] hover:bg-[#231D3A] border border-purple-500/35 text-xs font-semibold text-slate-100 cursor-pointer"
                      >
                        Mapa 7×7
                      </button>
                      <button
                        type="button"
                        disabled={isClaimed}
                        onClick={() => {
                          const res = claimRegionalQuest(profile, quest.id);
                          if (!res.claimed) return;
                          audioEngine.playUiClick();
                          playerRepository.saveProfile(res.profile);
                          onUpdateProfile?.(res.profile);
                          setStoryFeedback(
                            `Contrato concluído: ${quest.title}! (+${quest.rewards.coins} Ouro, +${quest.rewards.crystals} Diamantes)`
                          );
                        }}
                        className={`flex-1 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer ${
                          isClaimed
                            ? 'bg-emerald-950/60 border border-emerald-400/40 text-emerald-300 cursor-default'
                            : 'bg-gradient-to-r from-amber-500 to-orange-400 text-[#0B0812] hover:brightness-110'
                        }`}
                      >
                        {isClaimed ? 'Resgatada ✓' : 'Resgatar'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'hero_origins' && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-sky-500/30 bg-[#120F1D] p-4 sm:p-5">
              <h2 className="font-display text-lg sm:text-xl font-bold text-sky-200">
                Missões de Origem dos 5 Heróis
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Descubra o vínculo de Kael, Lunara, Morvan, Ryker e Theron com os dragões ancestrais em arcos pessoais de 3 etapas.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {HERO_ORIGIN_ARCS.map((arc) => {
                  const done = profile.campaign.heroOriginStagesClaimed?.[arc.heroId] ?? 0;
                  return (
                    <button
                      key={arc.heroId}
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        setSelectedOriginHero(arc.heroId);
                        setStoryFeedback(null);
                      }}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-display font-bold flex items-center gap-2 cursor-pointer ${
                        selectedOriginHero === arc.heroId
                          ? 'bg-[#1D1633] text-white'
                          : 'bg-[#0C0916] border-purple-500/25 text-slate-300 hover:text-white'
                      }`}
                      style={
                        selectedOriginHero === arc.heroId
                          ? { borderColor: arc.accentColor }
                          : undefined
                      }
                    >
                      <span>{arc.heroName}</span>
                      <span className="font-mono-num text-[10px] opacity-80">{done}/3</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {storyFeedback && (
              <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-100">
                {storyFeedback}
              </div>
            )}

            <div
              className="rounded-2xl border bg-[#120F1D] p-4 sm:p-5 space-y-4"
              style={{ borderColor: `${activeOriginArc.accentColor}66` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: activeOriginArc.accentColor }}
                  >
                    {activeOriginArc.heroName} · Dragão ligado: {activeOriginArc.linkedDragonId.toUpperCase()}
                  </div>
                  <h3 className="font-display text-xl font-bold text-amber-100">
                    {activeOriginArc.arcTitle}
                  </h3>
                </div>
                <span className="rounded-lg border border-amber-400/40 bg-amber-950/40 px-3 py-1 text-xs font-semibold text-amber-200">
                  Maestria: {activeOriginArc.masteryTitle}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {activeOriginArc.stages.map((stage) => {
                  const completed = stage.stageIndex < originClaimedCount;
                  const unlocked = stage.stageIndex === originClaimedCount;
                  return (
                    <article
                      key={stage.stageIndex}
                      className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                        completed
                          ? 'bg-emerald-950/20 border-emerald-400/45'
                          : unlocked
                            ? 'bg-[#171229] border-amber-400/55'
                            : 'bg-[#0C0915] border-white/10 opacity-75'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Etapa {stage.stageIndex + 1} / 3
                        </div>
                        <h4 className="font-display text-base font-bold text-amber-100">
                          {stage.title}
                        </h4>
                        <p className="text-xs italic text-slate-300 leading-relaxed">
                          {stage.dialogue}
                        </p>
                        <div className="text-[11px] text-sky-200 pt-1">
                          {stage.objectiveLabel}
                        </div>
                        <div className="text-[11px] text-emerald-300 font-medium">
                          +{stage.coins} Ouro · +{stage.crystals} Diamantes · +{stage.xp} XP
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          const res = claimHeroOriginStage(
                            profile,
                            activeOriginArc.heroId,
                            stage.stageIndex
                          );
                          if (!res.claimed) return;
                          audioEngine.playUiClick();
                          playerRepository.saveProfile(res.profile);
                          onUpdateProfile?.(res.profile);
                          setStoryFeedback(
                            res.masteryUnlocked
                              ? `Arco completo! Maestria desbloqueada: ${activeOriginArc.masteryTitle}!`
                              : `Etapa concluída: ${stage.title}!`
                          );
                        }}
                        className={`w-full min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                          completed
                            ? 'bg-emerald-950/70 border border-emerald-400/40 text-emerald-300 cursor-default'
                            : unlocked
                              ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white hover:brightness-110'
                              : 'bg-black/40 border border-white/10 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {completed
                          ? 'Concluída ✓'
                          : unlocked
                            ? 'Concluir Etapa'
                            : 'Bloqueada'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {tab === 'rupture_arc' && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-rose-500/35 bg-gradient-to-br from-[#1C0D1B] via-[#120D1E] to-[#191128] p-4 sm:p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                Arco Narrativo Completo · 5 Atos · 15 Etapas
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-100 mt-0.5">
                O Arco da Ruptura de Azrak
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                Atravesse as 5 regiões elementais de Darkoria (Ignar, Glacius, Sylvara, Noxar e Aetherion) até o trono partido de Azrak.
              </p>
            </div>

            {storyFeedback && (
              <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-100">
                {storyFeedback}
              </div>
            )}

            <div className="space-y-4">
              {AZRAK_RUPTURE_ACTS.map((act) => {
                const claimedCount = profile.campaign.ruptureArcStagesClaimed?.[act.id] ?? 0;
                const actDone = claimedCount >= 3;
                return (
                  <article
                    key={act.id}
                    className="rounded-2xl border bg-[#120F1D] p-4 sm:p-5 space-y-3.5"
                    style={{ borderColor: actDone ? 'rgba(16,185,129,0.55)' : `${act.accentColor}66` }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div
                          className="text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: act.accentColor }}
                        >
                          {act.actNumber} · {act.regionLabel}
                        </div>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-amber-100">
                          {act.title}
                        </h3>
                      </div>
                      <span
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                          actDone
                            ? 'bg-emerald-950/60 border-emerald-400/45 text-emerald-300'
                            : 'bg-black/40 border-white/15 text-amber-200'
                        }`}
                      >
                        {actDone ? 'Ato Concluído ✓' : `${claimedCount}/3 Etapas`}
                      </span>
                    </div>

                    {/* Narrative Prologue & Boss Dialogues */}
                    <div className="rounded-xl border border-white/10 bg-[#0B0814] p-3 space-y-1.5 text-xs">
                      <p className="text-slate-200 leading-relaxed">{act.prologue}</p>
                      <div className="text-rose-300/95 italic pt-1 border-t border-white/10">
                        <strong className="not-italic">Antes de {act.bossName}:</strong> {act.preBossDialogue}
                      </div>
                      {actDone && (
                        <div className="text-emerald-300 italic pt-1 border-t border-white/10">
                          <strong className="not-italic">Desfecho:</strong> {act.postBossDialogue}
                        </div>
                      )}
                      <div className="text-[11px] text-amber-300 pt-1">
                        <strong>Recompensa do Ato:</strong> {act.eggRewardLabel}
                      </div>
                    </div>

                    {/* 3 Act Stages */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {act.stages.map((stage) => {
                        const completed = stage.stageIndex < claimedCount;
                        const unlocked = stage.stageIndex === claimedCount;
                        return (
                          <div
                            key={stage.stageIndex}
                            className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 ${
                              completed
                                ? 'bg-emerald-950/20 border-emerald-400/40'
                                : unlocked
                                  ? 'bg-[#171229] border-amber-400/55'
                                  : 'bg-[#0C0915] border-white/10 opacity-75'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="font-display text-sm font-bold text-amber-100">
                                {stage.title}
                              </div>
                              <p className="text-[11px] text-slate-300 leading-snug">
                                {stage.objectiveLabel}
                              </p>
                              <div className="text-[11px] text-emerald-300 font-medium pt-0.5">
                                +{stage.coins} Ouro · +{stage.crystals} Diam. · +{stage.xp} XP · +
                                {stage.storyFragments} Frag.
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={!unlocked}
                              onClick={() => {
                                const res = claimRuptureActStage(
                                  profile,
                                  act.id,
                                  stage.stageIndex
                                );
                                if (!res.claimed) return;
                                audioEngine.playUiClick();
                                playerRepository.saveProfile(res.profile);
                                onUpdateProfile?.(res.profile);
                                setStoryFeedback(
                                  res.actCompleted
                                    ? `${act.actNumber} concluído! Fragmento de história adicionado às Crônicas.`
                                    : `Etapa concluída: ${stage.title}!`
                                );
                              }}
                              className={`w-full min-h-[36px] rounded-xl text-xs font-bold cursor-pointer ${
                                completed
                                  ? 'bg-emerald-950/70 border border-emerald-400/40 text-emerald-300 cursor-default'
                                  : unlocked
                                    ? 'bg-gradient-to-r from-amber-500 to-orange-400 text-[#0B0812] hover:brightness-110'
                                    : 'bg-black/40 border border-white/10 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              {completed
                                ? 'Concluída ✓'
                                : unlocked
                                  ? stage.isBoss
                                    ? 'Concluir Chefe'
                                    : 'Concluir Etapa'
                                  : 'Bloqueada'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'chronicles' && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-amber-500/30 bg-[#120F1D] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-amber-200">
                  Crônicas de Darkoria
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Releia os atos da Ruptura de Azrak e capítulos da campanha já desbloqueados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onNavigate('journal');
                }}
                className="min-h-[38px] px-4 rounded-xl bg-[#1A152B] hover:bg-[#231D3A] border border-sky-500/35 text-xs font-bold text-sky-200 cursor-pointer"
              >
                Abrir Códice Completo
              </button>
            </div>

            <div className="space-y-3">
              {AZRAK_RUPTURE_ACTS.map((act) => {
                const count = profile.campaign.ruptureArcStagesClaimed?.[act.id] ?? 0;
                const unlocked = count > 0;
                return (
                  <article
                    key={act.id}
                    className={`rounded-2xl border p-4 space-y-1.5 ${
                      unlocked ? 'bg-[#120F1D]' : 'bg-[#0C0915] border-white/10 opacity-70'
                    }`}
                    style={unlocked ? { borderColor: `${act.accentColor}66` } : undefined}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                      <span style={{ color: unlocked ? act.accentColor : '#94A3B8' }}>
                        {act.actNumber} · {act.regionLabel}
                      </span>
                      <span className="text-slate-400">
                        {count >= 3 ? 'Completo ✓' : unlocked ? `${count}/3 lido` : 'Bloqueado'}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-amber-100">
                      {unlocked ? act.title : 'Capítulo ainda não desbloqueado'}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {unlocked
                        ? `${act.prologue} ${count >= 3 ? act.postBossDialogue : ''}`
                        : `Avance pelo ${act.actNumber} na aba Arco da Ruptura para revelar esta crônica.`}
                    </p>
                  </article>
                );
              })}

              {CAMPAIGN_CHAPTERS.map((ch) => {
                const dlg = CHAPTER_NARRATIVES[ch.id];
                const completed = isChapterCompleted(narrative, ch.id);
                return (
                  <article
                    key={ch.id}
                    className="rounded-2xl border border-purple-500/25 bg-[#120F1D] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                      <span style={{ color: ch.accentColor }}>{ch.regionLabel}</span>
                      <span className={completed ? 'text-emerald-300' : 'text-slate-400'}>
                        {completed ? 'Concluído ✓' : 'Capítulo'}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-amber-100">{ch.title}</h3>
                    {dlg && (
                      <p className="text-xs sm:text-sm italic text-slate-300 leading-relaxed">
                        “{dlg.introText}” — <span className="not-italic text-amber-300">{dlg.introSpeaker}</span>
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
