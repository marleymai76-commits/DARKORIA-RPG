import { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Award,
  Check,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Egg,
  Film,
  Flame,
  Gem,
  Heart,
  Lock,
  Play,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Wind,
  Zap,
} from 'lucide-react';
import {
  DRAGON_BOND_QUOTES,
  DRAGON_EGG_MAP,
  DRAGON_EGGS,
  DRAGON_EVOLUTION_STAGES,
  DRAGON_SKILLS_MAP,
  DRAGON_TRAINING_ATTRIBUTES,
  getDragonEffectiveStats,
  getDragonEvolutionStage,
  getDragonHeroSynergy,
  getDragonTrainingCost,
  getDragonXpForLevel,
  MAX_DRAGON_LEVEL,
  MAX_DRAGON_TRAINING_RANK,
  normalizeDragonTraining,
  SANCTUARY_DRAGON_BANNER_URL,
} from '../data/dragons';
import { getEquippedDragonSkin } from '../data/skins';
import {
  DRAGON_MOUNT_PROFILES,
  getDragonMountTierPerks,
  isDragonMountUnlocked,
} from '../data/dragonMount';
import { DRAGON_RARITY_META, DRAGON_UNLOCK_REQUIREMENTS } from '../data/dragonRituals';
import {
  countAwakenedDragonsExcluding,
  HIDDEN_WORLD_EGG_LIST,
  TRACKING_SCROLL_GOLD_PRICE,
  TRACKING_SCROLL_ITEM_ID,
} from '../data/worldEggs';
import { getDragonSynergyDefinition } from '../data/balancedHeroes';
import { HERO_MAP } from '../data/heroes';
import {
  ACHIEVEMENTS,
  DRAGON_LEGENDARY_ACHIEVEMENT_IDS,
  formatBonusSummary,
  getAchievementProgress,
  TITLE_MAP,
} from '../data/progression';
import { audioEngine } from '../services/audio';
import {
  CampaignRegionId,
  DragonEvolutionStage,
  DragonId,
  DragonTrainingAttribute,
  PlayerProfile,
  ScreenId,
} from '../types/game';
import { DragonBirthCinematic } from './DragonBirthCinematic';
import { DragonEvolutionEvent, DragonEvolutionModal } from './DragonEvolutionModal';
import { DragonStage3D } from './DragonStage3D';
import { EggIncubationSanctuary } from './EggIncubationSanctuary';
import { PaintedMenuBanner } from './PaintedMenuBanner';
import { JOURNEY_TRAINING_ART } from '../data/journeyTrainingArt';
import { REWARD_ART } from '../data/rewardArt';

type DragonsHubTab = 'dragons' | 'eggs' | 'clues' | 'achievements';

export interface TrainDragonResult {
  oldLevel: number;
  newLevel: number;
  fromStage: DragonEvolutionStage;
  toStage: DragonEvolutionStage;
  evolved: boolean;
  error?: string;
}

interface MyDragonsScreenProps {
  profile: PlayerProfile;
  onSelectActiveDragon: (dragonId: DragonId | null) => void;
  onTrainDragon: (dragonId: DragonId) => Promise<TrainDragonResult | null> | TrainDragonResult | null;
  onTrainDragonAttribute: (
    dragonId: DragonId,
    attribute: DragonTrainingAttribute
  ) => Promise<TrainDragonResult | null> | TrainDragonResult | null;
  onStartIncubation: (eggId: DragonId) => Promise<boolean | void> | void;
  onInfuseIncubation: (
    eggId: DragonId,
    mode: 'fragments' | 'essence' | 'coins'
  ) => Promise<boolean | void> | void;
  onClaimIncubationMission: (eggId: DragonId, missionId: string) => Promise<boolean | void> | void;
  onHatchEgg: (eggId: DragonId) => Promise<boolean | void> | void;
  onStartDragonRitual?: (eggId: DragonId) => Promise<boolean | void> | void;
  onAccelerateIncubation?: (
    eggId: DragonId,
    method: 'hourglass' | 'crystals'
  ) => Promise<boolean | void> | void;
  onCompleteBindingDuel?: (eggId: DragonId) => Promise<boolean | void> | void;
  onCareEggDaily?: (eggId: DragonId) => Promise<boolean | void> | void;
  onBuyTrackingScroll?: () => void;
  onUseTrackingScroll?: () => void;
  onClaimAchievement: (achievementId: string) => void;
  onClaimFiveDragonsMastery: () => void;
  onExploreRegion: (regionId: CampaignRegionId) => void;
  onNavigate: (screen: ScreenId) => void;
  onStartHunt: () => void;
  onBack: () => void;
}

function getSanctuaryAtmosphere(unlockedCount: number, foundCount: number) {
  if (unlockedCount >= 5) {
    return {
      tierName: 'Santuário Lendário — Convergência dos Cinco',
      description: 'Os cinco dragões ancestrais despertaram e iluminam o altar supremo de Darkoria.',
      accent: '#FACC15',
    };
  }
  if (unlockedCount >= 3) {
    return {
      tierName: 'Santuário Desperto — Chama Ancestral',
      description: 'Múltiplas linhagens elementais ecoam pelas colunas de obsidiana do santuário.',
      accent: '#C084FC',
    };
  }
  if (unlockedCount >= 1 || foundCount >= 1) {
    return {
      tierName: 'Santuário em Ascensão',
      description: 'A energia dos ovos e dragões recuperados começa a despertar as runas adormecidas.',
      accent: '#F59E0B',
    };
  }
  return {
    tierName: 'Santuário Silencioso',
    description: 'Explore as cinco regiões da Campanha para recuperar os ovos lendários e despertar o santuário.',
    accent: '#94A3B8',
  };
}

export function MyDragonsScreen({
  profile,
  onSelectActiveDragon,
  onTrainDragon,
  onTrainDragonAttribute,
  onStartIncubation,
  onInfuseIncubation,
  onClaimIncubationMission,
  onHatchEgg,
  onStartDragonRitual,
  onAccelerateIncubation,
  onCompleteBindingDuel,
  onCareEggDaily,
  onBuyTrackingScroll,
  onUseTrackingScroll,
  onClaimAchievement,
  onClaimFiveDragonsMastery,
  onExploreRegion,
  onNavigate,
  onStartHunt,
  onBack,
}: MyDragonsScreenProps) {
  const firstUnlocked =
    profile.campaign.activeDragonId ??
    DRAGON_EGGS.find((d) => profile.campaign.dragons[d.id].unlocked)?.id ??
    'ignar';

  const [activeTab, setActiveTab] = useState<DragonsHubTab>('dragons');
  const [selectedId, setSelectedId] = useState<DragonId>(firstUnlocked);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewStageOverride, setPreviewStageOverride] = useState<DragonEvolutionStage | null>(
    null
  );
  const [showEggPreview, setShowEggPreview] = useState(false);
  const [roarNonce, setRoarNonce] = useState(0);
  const [bondNonce, setBondNonce] = useState(0);
  const [bondMessage, setBondMessage] = useState<string | null>(null);
  const [replayBirthDragonId, setReplayBirthDragonId] = useState<DragonId | null>(null);
  const [evolutionCelebration, setEvolutionCelebration] =
    useState<DragonEvolutionEvent | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [trainFeedback, setTrainFeedback] = useState<string | null>(null);

  const def = DRAGON_EGG_MAP[selectedId];
  const dragon = profile.campaign.dragons[selectedId];
  const egg = profile.campaign.eggs[selectedId];
  const training = normalizeDragonTraining(dragon.training);
  const dragonSkills = DRAGON_SKILLS_MAP[selectedId];
  const currentEvo = getDragonEvolutionStage(dragon.level);
  const displayStage: DragonEvolutionStage = previewStageOverride ?? currentEvo.stage;
  const displayStageInfo =
    DRAGON_EVOLUTION_STAGES.find((s) => s.stage === displayStage) ?? currentEvo;
  const stats = getDragonEffectiveStats(selectedId, dragon.level, training);
  const xpNeeded = getDragonXpForLevel(dragon.level);
  const isActive = profile.campaign.activeDragonId === selectedId;
  const unlockedCount = DRAGON_EGGS.filter((d) => profile.campaign.dragons[d.id].unlocked).length;
  const foundEggsCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status !== 'not_found'
  ).length;
  const sanctuaryAtmos = getSanctuaryAtmosphere(unlockedCount, foundEggsCount);

  const dragonAchievements = ACHIEVEMENTS.filter((a) =>
    DRAGON_LEGENDARY_ACHIEVEMENT_IDS.includes(a.id)
  );
  const claimableDragonAchCount = dragonAchievements.filter(
    (a) =>
      !profile.claimedAchievements.includes(a.id) &&
      getAchievementProgress(profile, a) >= a.target
  ).length;

  const readyEggActionsCount = DRAGON_EGGS.filter((d) => {
    const e = profile.campaign.eggs[d.id];
    const dr = profile.campaign.dragons[d.id];
    if (e.status !== 'found' || dr?.unlocked) return false;
    const readyToHatch = e.incubationProgress >= e.incubationRequired;
    const readyMission = (e.incubationMissions ?? []).some(
      (m) => !m.claimed && m.progress >= m.target
    );
    return readyToHatch || readyMission;
  }).length;

  const activeHero = HERO_MAP[profile.selectedHeroId];
  const synergy = getDragonHeroSynergy(selectedId, dragon.level, profile.selectedHeroId);
  const dragonSynergyDef = getDragonSynergyDefinition(selectedId);
  const synergySummary = formatBonusSummary(synergy.bonuses);
  const preferredHeroNames = synergy.preferredHeroes
    .map((hid) => HERO_MAP[hid].name)
    .join(' & ');

  const handleSelectDragonCard = (id: DragonId) => {
    audioEngine.playUiClick();
    setSelectedId(id);
    setPreviewStageOverride(null);
    setShowEggPreview(false);
    setBondMessage(null);
    setTrainFeedback(null);
  };

  const handleTriggerRoar = () => {
    audioEngine.playDragonSkill();
    setRoarNonce((n) => n + 1);
  };

  const handleBondInteract = () => {
    audioEngine.playIncubatePulse();
    setBondNonce((n) => n + 1);
    const quotes = DRAGON_BOND_QUOTES[selectedId];
    const nextQuote = quotes[(bondNonce + 1) % quotes.length];
    setBondMessage(nextQuote);
  };

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      <header className="border-b border-amber-500/25 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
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
                  O Legado dos Cinco Dragões
                </h1>
                <p className="text-xs text-slate-400 truncate">
                  {foundEggsCount}/5 Ovos · {unlockedCount}/5 Dragões Despertos · {sanctuaryAtmos.tierName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs sm:text-sm font-mono-num font-bold shrink-0">
              <span
                className="flex items-center gap-1.5 text-amber-200"
                title="Fragmentos Ancestrais para incubação"
              >
                <Gem className="w-4 h-4 text-amber-400" />
                <span>{(profile.campaign.ancestralFragments ?? 0).toLocaleString('pt-BR')}</span>
              </span>
              <span
                className="flex items-center gap-1.5 text-purple-200"
                title="Essência Elemental"
              >
                <Zap className="w-4 h-4 text-purple-400" />
                <span>{profile.campaign.elementalEssence.toLocaleString('pt-BR')}</span>
              </span>
            </div>
          </div>

          {/* 4-Tab Medieval Sanctuary Navigation */}
          <nav
            aria-label="Navegação do Santuário dos Dragões"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setActiveTab('dragons');
              }}
              className={`min-h-[42px] px-3 rounded-xl border text-[11px] sm:text-xs font-display font-bold tracking-wide uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                activeTab === 'dragons'
                  ? 'bg-gradient-to-r from-[#2D184A] via-[#3A1E44] to-[#4A2B14] border-amber-300/90 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(253,230,138,0.3)]'
                  : 'bg-gradient-to-b from-[#171124] to-[#0E0A17] border-amber-500/25 text-slate-300 hover:border-amber-400/55 hover:text-amber-100'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Meus Dragões ({unlockedCount}/5)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setActiveTab('eggs');
              }}
              className={`relative min-h-[42px] px-3 rounded-xl border text-[11px] sm:text-xs font-display font-bold tracking-wide uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                activeTab === 'eggs'
                  ? 'bg-gradient-to-r from-[#2D184A] via-[#3A1E44] to-[#4A2B14] border-amber-300/90 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(253,230,138,0.3)]'
                  : 'bg-gradient-to-b from-[#171124] to-[#0E0A17] border-amber-500/25 text-slate-300 hover:border-amber-400/55 hover:text-amber-100'
              }`}
            >
              <Egg className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Ovos &amp; Incubação ({foundEggsCount}/5)</span>
              {readyEggActionsCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setActiveTab('clues');
              }}
              className={`min-h-[42px] px-3 rounded-xl border text-[11px] sm:text-xs font-display font-bold tracking-wide uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                activeTab === 'clues'
                  ? 'bg-gradient-to-r from-[#2D184A] via-[#3A1E44] to-[#4A2B14] border-amber-300/90 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(253,230,138,0.3)]'
                  : 'bg-gradient-to-b from-[#171124] to-[#0E0A17] border-amber-500/25 text-slate-300 hover:border-amber-400/55 hover:text-amber-100'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">Pistas dos Ovos</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setActiveTab('achievements');
              }}
              className={`relative min-h-[42px] px-3 rounded-xl border text-[11px] sm:text-xs font-display font-bold tracking-wide uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                activeTab === 'achievements'
                  ? 'bg-gradient-to-r from-[#2D184A] via-[#3A1E44] to-[#4A2B14] border-amber-300/90 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(253,230,138,0.3)]'
                  : 'bg-gradient-to-b from-[#171124] to-[#0E0A17] border-amber-500/25 text-slate-300 hover:border-amber-400/55 hover:text-amber-100'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Conquistas ({dragonAchievements.filter((a) => profile.claimedAchievements.includes(a.id)).length}/{dragonAchievements.length})</span>
              {claimableDragonAchCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* TAB 1: Santuário & Dragões */}
      {activeTab === 'dragons' && (
        <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        <PaintedMenuBanner image="/assets/images/dragon_ignar_portrait_1795603070292.webp" title="Meus Dragões" subtitle="Os cinco ancestrais que voam ao seu lado" accentColor="#F97316" />
          {/* Marco de Conclusão da Fase 1: Mestre dos Cinco Dragões */}
          <div className="rounded-2xl border border-amber-400/45 bg-gradient-to-r from-[#1D132B] via-[#26162E] to-[#2C1A12] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-display text-xs sm:text-sm font-bold text-amber-200 flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Mestre dos Cinco Dragões ({unlockedCount}/5) · Bônus Permanente da Fase 1</span>
              </div>
              <p className="text-xs text-slate-300">
                Desperte todos os 5 dragões para liberar o título exclusivo <strong>“Senhor dos Cinco Dragões”</strong> e +10% em todos os atributos.
              </p>
            </div>
            <div className="shrink-0">
              {profile.campaign.fiveDragonsMasteryClaimed ? (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-950/60 border border-emerald-400/45 text-emerald-200 text-xs font-bold flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>Ativo: Senhor dos Cinco Dragões (+10%)</span>
                </div>
              ) : unlockedCount >= 5 ? (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => {
                    if (actionBusy) return;
                    setActionBusy(true);
                    audioEngine.playChestOpen();
                    onClaimFiveDragonsMastery();
                    window.setTimeout(() => setActionBusy(false), 450);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-110 disabled:opacity-50 text-[#0B0812] font-display font-extrabold text-xs tracking-wider cursor-pointer whitespace-nowrap"
                >
                  RESGATAR TÍTULO &amp; +10% ATRIBUTOS
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/35 border border-amber-500/20 text-xs font-semibold text-amber-200/75">
                  <Lock className="w-3.5 h-3.5 text-amber-400/80" />
                  <span>Faltam {5 - unlockedCount} dragão(ões)</span>
                </span>
              )}
            </div>
          </div>

          {/* Banner Superior: Santuário Lendário — Convergência dos Cinco */}
          <div
            className="relative overflow-hidden rounded-2xl border px-4 sm:px-5 py-4 sm:py-5 bg-[#0E0A18]"
            style={{
              borderColor: unlockedCount >= 5 ? 'rgba(250, 204, 21, 0.55)' : `${sanctuaryAtmos.accent}55`,
              boxShadow:
                unlockedCount >= 5
                  ? '0 0 28px rgba(250, 204, 21, 0.14), inset 0 1px 0 rgba(253, 224, 71, 0.18)'
                  : `0 0 22px ${sanctuaryAtmos.accent}18`,
            }}
          >
            {/* Ilustração do Dragão de Fogo integrada ao canto superior direito */}
            {!failedImages['sanctuary_banner'] ? (
              <div className="pointer-events-none absolute inset-y-0 right-0 w-[56%] sm:w-[48%] md:w-[44%]">
                <img
                  src={SANCTUARY_DRAGON_BANNER_URL}
                  alt="Dragão Ancestral em Chamas"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, sanctuary_banner: true }))
                  }
                  className="w-full h-full object-cover object-center opacity-75 sm:opacity-95"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#0E0A18] via-[#0E0A18]/85 sm:via-[#0E0A18]/65 to-transparent"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#0E0A18]/80 via-transparent to-[#0E0A18]/25"
                  aria-hidden="true"
                />
              </div>
            ) : (
              <div
                className="pointer-events-none absolute inset-y-0 right-0 w-[44%] opacity-40"
                style={{
                  background:
                    'radial-gradient(circle at 75% 45%, rgba(239,68,68,0.45), rgba(245,158,11,0.18) 45%, transparent 75%)',
                }}
                aria-hidden="true"
              />
            )}

            <div className="relative z-10 max-w-[80%] sm:max-w-[66%] space-y-2.5">
              <div className="space-y-1">
                <div
                  className="font-display text-xs sm:text-sm md:text-base font-extrabold tracking-wide uppercase flex items-center gap-2"
                  style={{ color: sanctuaryAtmos.accent }}
                >
                  <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
                  <span>{sanctuaryAtmos.tierName.toUpperCase()}</span>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-200/90 leading-relaxed max-w-xl">
                  {sanctuaryAtmos.description}
                </p>
              </div>

              {/* Linha com os cinco emblemas circulares de afinidade (I, G, N, S, A) */}
              <div className="flex items-center gap-2 pt-0.5">
                {DRAGON_EGGS.map((d) => {
                  const isHatched = profile.campaign.dragons[d.id].unlocked;
                  const isFound = profile.campaign.eggs[d.id].status === 'found';
                  return (
                    <span
                      key={d.id}
                      title={`${d.dragonName}: ${isHatched ? 'Desperto' : isFound ? 'No Ovo' : 'Não encontrado'}`}
                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center font-display text-xs font-extrabold transition-transform"
                      style={{
                        borderColor: isHatched
                          ? d.primaryColor
                          : isFound
                            ? `${d.primaryColor}85`
                            : 'rgba(148,163,184,0.28)',
                        backgroundColor: isHatched
                          ? `${d.primaryColor}38`
                          : isFound
                            ? `${d.primaryColor}1A`
                            : 'rgba(15,12,24,0.8)',
                        color: isHatched ? '#FEF3C7' : isFound ? d.glowColor : '#64748B',
                        boxShadow: isHatched ? `0 0 12px ${d.primaryColor}40` : undefined,
                      }}
                    >
                      {d.dragonName[0]}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: 5 Legendary Dragons Roster */}
            <section className="lg:col-span-5 space-y-3">
              {DRAGON_EGGS.map((item) => {
                const state = profile.campaign.dragons[item.id];
                const eggState = profile.campaign.eggs[item.id];
                const evo = getDragonEvolutionStage(state.level);
                const selected = item.id === selectedId;
                const equipped = profile.campaign.activeDragonId === item.id;
                const itemSyn = getDragonHeroSynergy(item.id, state.level, profile.selectedHeroId);
                const cardBorderColor = selected
                  ? item.glowColor
                  : state.unlocked
                    ? `${item.primaryColor}B8`
                    : 'rgba(148,163,184,0.28)';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectDragonCard(item.id)}
                    style={{
                      borderColor: cardBorderColor,
                      boxShadow: selected
                        ? `0 0 22px ${item.primaryColor}45`
                        : equipped
                          ? `0 0 16px ${item.primaryColor}2E`
                          : `0 4px 14px rgba(0,0,0,0.35)`,
                    }}
                    className={`w-full text-left rounded-2xl border p-3 sm:p-3.5 flex items-center gap-3.5 transition-all duration-200 cursor-pointer hover:brightness-110 ${
                      selected ? 'bg-[#1A142C]' : 'bg-[#110D1D]'
                    }`}
                  >
                    <div
                      className="w-16 h-16 sm:w-[68px] sm:h-[68px] rounded-xl overflow-hidden border-2 shrink-0 bg-[#090710] shadow-[0_6px_14px_rgba(0,0,0,0.6)] relative flex items-center justify-center"
                      style={{
                        borderColor: state.unlocked
                          ? `${item.primaryColor}D0`
                          : 'rgba(148,163,184,0.3)',
                      }}
                    >
                      {!failedImages[item.id] ? (
                        <img
                          src={item.dragonImageUrl}
                          alt={`Dragão ${item.dragonName}`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                          }
                          className={`w-full h-full object-cover object-center ${
                            state.unlocked ? '' : 'opacity-35 grayscale'
                          }`}
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center"
                          style={{
                            background: `radial-gradient(circle, ${item.primaryColor}35, #090710 80%)`,
                          }}
                        >
                          <Flame className="w-7 h-7" style={{ color: item.primaryColor }} />
                        </div>
                      )}
                      {!state.unlocked && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                          <Lock className="w-4 h-4 text-slate-300" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-display font-bold text-sm sm:text-base text-slate-50 tracking-wide truncate">
                            {item.dragonName}
                          </span>
                          {(() => {
                            const rMeta = DRAGON_RARITY_META[DRAGON_UNLOCK_REQUIREMENTS[item.id].rarity];
                            return (
                              <span
                                className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider shrink-0 border"
                                style={{
                                  color: rMeta.color,
                                  borderColor: rMeta.borderColor,
                                  backgroundColor: rMeta.bgColor,
                                }}
                              >
                                {rMeta.label}
                              </span>
                            );
                          })()}
                        </div>
                        {equipped ? (
                          <span className="text-[11px] sm:text-xs font-bold shrink-0 whitespace-nowrap">
                            <span className="text-amber-300">ATIVO</span>
                            <span className="text-emerald-300"> • {evo.label}</span>
                          </span>
                        ) : state.unlocked ? (
                          <span
                            className="font-mono-num text-[11px] sm:text-xs font-bold shrink-0 whitespace-nowrap"
                            style={{ color: evo.badgeColor }}
                          >
                            Nv.{state.level} • {evo.label}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 shrink-0 whitespace-nowrap">
                            {eggState.status === 'found' ? 'No Ovo' : 'Bloqueado'}
                          </span>
                        )}
                      </div>
                      <div
                        className="text-xs font-medium truncate"
                        style={{ color: item.glowColor }}
                      >
                        {item.elementLabel} • {item.signatureAbilityName}
                      </div>
                      <div className="text-[11px] text-slate-300/80 truncate flex items-center gap-1.5">
                        <span>{item.regionName}</span>
                        {itemSyn.isSupremeAffinity && (
                          <>
                            <span aria-hidden="true">•</span>
                            <span className="text-amber-300 font-semibold">
                              Afinidade c/ {activeHero.name}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>

            {/* Right: Interactive 3D Dragon Sanctuary Sheet */}
            <section className="relative lg:col-span-7 rounded-2xl border border-amber-400/45 bg-gradient-to-b from-[#161026] via-[#110C1D] to-[#0C0816] shadow-[0_18px_44px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(253,230,138,0.18)] p-4 sm:p-6 space-y-5 overflow-hidden">
              <div
                className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/75 to-transparent"
                aria-hidden="true"
              />
              {/* Interactive 3D Stage */}
              <div
                className="relative rounded-2xl border bg-[#080610] overflow-hidden shadow-[inset_0_0_28px_rgba(0,0,0,0.85)]"
                style={{ borderColor: `${def.primaryColor}55` }}
              >
                <div className="h-64 sm:h-72 w-full">
                  {!evolutionCelebration && !replayBirthDragonId ? (
                    <DragonStage3D
                      dragonId={def.id}
                      mode="showcase"
                      evolutionStage={displayStage}
                      lockedEggPreview={!dragon.unlocked && showEggPreview}
                      roarNonce={roarNonce}
                      bondNonce={bondNonce}
                      performanceMode={profile.settings.performanceMode}
                      skinTint={(() => {
                        const skin = getEquippedDragonSkin(profile, def.id);
                        return skin
                          ? { primaryColor: skin.primaryColor, accentColor: skin.accentColor }
                          : null;
                      })()}
                    />
                  ) : (
                    <div className="w-full h-full bg-[#080610]" aria-hidden="true" />
                  )}
                </div>

                {/* Minimal Top-Left Stage Badge */}
                <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
                  <span
                    className="px-2.5 py-1 rounded-lg bg-[#0A0812]/90 border text-[11px] font-display font-bold tracking-wider"
                    style={{
                      borderColor: `${def.primaryColor}88`,
                      color: def.glowColor,
                    }}
                  >
                    {!dragon.unlocked && showEggPreview
                      ? 'OVO ANCESTRAL 3D'
                      : `ESTÁGIO ${DRAGON_EVOLUTION_STAGES.find((s) => s.stage === displayStage)?.label.toUpperCase() ?? 'FILHOTE'}`}
                  </span>
                  {!dragon.unlocked && !showEggPreview && (
                    <span className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold text-amber-200">
                      Pré-visualização 3D (Bloqueado)
                    </span>
                  )}
                  {dragon.unlocked && previewStageOverride && previewStageOverride !== currentEvo.stage && (
                    <span className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold text-amber-200">
                      Pré-visualização
                    </span>
                  )}
                </div>

                <div className="pointer-events-none absolute top-3 right-3 text-[10px] text-slate-300/80 bg-[#0A0812]/80 px-2 py-1 rounded-md border border-white/10">
                  Arraste 360°
                </div>

                {/* Compact Interactive Action Bar at Bottom of 3D Stage */}
                <div className="border-t border-amber-400/20 bg-[#0B0814]/95 px-2.5 sm:px-3 py-2.5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {(!(!dragon.unlocked && showEggPreview)) && (
                      <>
                        <button
                          type="button"
                          onClick={handleTriggerRoar}
                          className="min-h-[34px] px-3.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
                          style={{
                            borderColor: `${def.glowColor}CC`,
                            background: `linear-gradient(135deg, ${def.primaryColor}48 0%, ${def.secondaryColor}30 100%)`,
                            color: '#FFFBEB',
                            boxShadow: `0 0 16px ${def.glowColor}44, inset 0 1px 0 rgba(255,255,255,0.22)`,
                          }}
                        >
                          <Flame className="w-3.5 h-3.5 shrink-0" style={{ color: def.glowColor }} />
                          <span>Sopro Elemental</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleBondInteract}
                          className="min-h-[34px] px-3 rounded-lg bg-[#1A142B] hover:bg-[#251C3D] border border-rose-400/45 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Heart className="w-3.5 h-3.5 text-rose-400" />
                          <span>Interagir</span>
                        </button>
                      </>
                    )}
                    {dragon.unlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          setReplayBirthDragonId(def.id);
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-[#1A142B] hover:bg-[#251C3D] border border-purple-400/45 text-purple-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Film className="w-3.5 h-3.5 text-purple-300" />
                        <span>Nascimento</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          setShowEggPreview((prev) => !prev);
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-[#1A142B] hover:bg-[#251C3D] border border-purple-400/45 text-purple-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        {showEggPreview ? (
                          <>
                            <Flame className="w-3.5 h-3.5 text-amber-300" />
                            <span>Ver Dragão 3D</span>
                          </>
                        ) : (
                          <>
                            <Egg className="w-3.5 h-3.5 text-amber-300" />
                            <span>Ver Ovo 3D</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Stage Visual Preview Selector (All 5 Evolution Stages in a Single Horizontal Row) */}
                  {!(!dragon.unlocked && showEggPreview) && (
                    <div className="grid grid-cols-5 gap-1 w-full">
                      {DRAGON_EVOLUTION_STAGES.map((st) => {
                        const activeBtn = displayStage === st.stage;
                        const reached = dragon.unlocked && dragon.level >= st.minLevel;
                        return (
                          <button
                            key={st.stage}
                            type="button"
                            onClick={() => {
                              audioEngine.playUiClick();
                              setPreviewStageOverride(st.stage === currentEvo.stage ? null : st.stage);
                            }}
                            title={`Estágio ${st.label} (Nv.${st.minLevel}–${st.maxLevel}) · ${st.auraLabel}`}
                            className={`w-full px-1 py-1.5 rounded-md text-[10px] sm:text-[11px] font-bold border cursor-pointer transition-all text-center whitespace-nowrap truncate ${
                              activeBtn
                                ? 'bg-amber-500/22 border-amber-300 text-amber-100 shadow-[0_0_10px_rgba(245,158,11,0.28)]'
                                : reached
                                  ? 'bg-[#141022] border-purple-500/30 text-slate-300 hover:border-amber-400/40'
                                  : 'bg-[#0F0C19] border-white/10 text-slate-400 hover:border-white/25'
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {((dragon.unlocked && previewStageOverride && previewStageOverride !== currentEvo.stage) ||
                  (!dragon.unlocked && !showEggPreview)) && (
                  <div className="border-t border-amber-400/20 bg-amber-500/10 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-amber-100">
                      <strong style={{ color: displayStageInfo.badgeColor }}>
                        {displayStageInfo.label} (Nv.{displayStageInfo.minLevel}–{displayStageInfo.maxLevel}):
                      </strong>{' '}
                      {displayStageInfo.visualSummary}
                    </span>
                    <span className="font-mono-num font-bold text-amber-300 shrink-0">
                      Aura: {displayStageInfo.auraLabel} · ×{displayStageInfo.powerMultiplier.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              {/* Dynamic Dragon Bond Reaction Toast */}
              {bondMessage && (
                <div className="rounded-xl bg-[#1A132B] border border-rose-400/40 px-4 py-2.5 text-xs text-rose-100 flex items-center gap-2.5">
                  <Heart className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="leading-relaxed">{bondMessage}</span>
                </div>
              )}

              {/* Dragon Title & Lore */}
              <div>
                <div
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: def.glowColor }}
                >
                  Dragão Elemental de {def.elementLabel} · {def.regionName}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-100 mt-0.5">
                  {def.dragonName}
                </h2>
                <p className="text-xs text-amber-300/90 font-medium">{def.title}</p>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mt-2">
                  {def.dragonLore}
                </p>
              </div>

              {/* Hero-Dragon Elemental Synergy Panel */}
              <div
                className={`rounded-xl p-4 border space-y-2 ${
                  synergy.isSupremeAffinity
                    ? 'bg-[#1B1530] border-amber-400/55'
                    : 'bg-[#0E0B18] border-purple-500/25'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-display font-bold text-amber-200">
                    <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      Sinergia com {activeHero.name}: {synergy.name}
                    </span>
                  </div>
                  {synergy.isSupremeAffinity ? (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 text-[10px] font-bold text-amber-200">
                      AFINIDADE SUPREMA
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Afinidade Suprema: {preferredHeroNames}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300">{synergy.description}</p>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {synergySummary.map((line) => (
                    <span
                      key={line}
                      className="px-2.5 py-1 rounded-lg bg-black/50 border border-emerald-500/30 text-[11px] font-mono-num font-bold text-emerald-300"
                    >
                      {line}
                    </span>
                  ))}
                </div>
                <div className="mt-2 pt-2.5 border-t border-white/10 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display font-bold text-sky-300">
                      Reação Elemental: {dragonSynergyDef.reaction.name}
                    </span>
                    <span className="text-[11px] text-amber-300 font-semibold">
                      +{Math.round(dragonSynergyDef.multipliers.bossDamageBonusPct * 100)}% vs Chefes · {dragonSynergyDef.passiveAura.name}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    <span className="text-slate-400">Gatilho:</span> {dragonSynergyDef.reaction.triggerCondition}. {dragonSynergyDef.reaction.effectDescription}
                  </p>
                </div>
              </div>

              {dragon.unlocked ? (
                <>
                  {/* Level & 5-Stage Evolution Progress (Levels 1-50) */}
                  <div className="rounded-xl bg-[#0D0A16] border border-purple-500/25 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-display font-bold text-amber-200">
                        NÍVEL {dragon.level} / {MAX_DRAGON_LEVEL} · ESTÁGIO{' '}
                        <span style={{ color: currentEvo.badgeColor }}>
                          {currentEvo.label.toUpperCase()}
                        </span>
                      </span>
                      <span className="font-mono-num text-sky-300 font-semibold">
                        {dragon.level >= MAX_DRAGON_LEVEL
                          ? 'NÍVEL LENDÁRIO MÁXIMO'
                          : `${dragon.xp} / ${xpNeeded} XP · faltam ${Math.max(0, xpNeeded - dragon.xp)} XP`}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-md bg-black/75 overflow-hidden">
                      <div
                        className="darkoria-shimmer-bar h-full bg-gradient-to-r from-purple-500 via-sky-400 to-amber-300 transition-[width] duration-300"
                        style={{
                          width: `${
                            dragon.level >= MAX_DRAGON_LEVEL
                              ? 100
                              : Math.min(100, (dragon.xp / Math.max(1, xpNeeded)) * 100)
                          }%`,
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                      {DRAGON_EVOLUTION_STAGES.map((st) => {
                        const reached = dragon.level >= st.minLevel;
                        const isCurrent = currentEvo.stage === st.stage;
                        const isPreviewing = displayStage === st.stage;
                        return (
                          <button
                            key={st.stage}
                            type="button"
                            onClick={() => {
                              audioEngine.playUiClick();
                              setPreviewStageOverride(st.stage === currentEvo.stage ? null : st.stage);
                            }}
                            className={`text-left rounded-lg p-2 border text-[11px] transition-colors cursor-pointer ${
                              isPreviewing
                                ? 'bg-[#201836] border-amber-400 text-slate-100'
                                : reached
                                  ? 'bg-[#171228] border-amber-400/40 text-slate-100 hover:border-amber-400/70'
                                  : 'bg-[#0A0812] border-white/10 text-slate-500 hover:border-purple-400/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-display font-bold">
                              <span
                                className="truncate"
                                style={{ color: reached || isPreviewing ? st.badgeColor : undefined }}
                              >
                                {st.label}
                              </span>
                              {isCurrent && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                              )}
                            </div>
                            <div className="font-mono-num text-[10px] text-slate-400 mt-0.5">
                              Nv.{st.minLevel}–{st.maxLevel} · ×{st.powerMultiplier.toFixed(2)}
                            </div>
                            <div className="text-[10px] leading-snug mt-0.5 opacity-85 line-clamp-2">
                              {st.auraLabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {currentEvo.nextLevel
                          ? `Próxima evolução no Nível ${currentEvo.nextLevel} · Toque em qualquer estágio acima para pré-visualizar em 3D`
                          : 'Estágio Lendário atingido — Aura Convergência Celestial ativa em combate!'}
                      </span>
                      <span className="font-mono-num text-slate-300 shrink-0">
                        {dragon.totalKillsAssisted} assistências
                      </span>
                    </div>
                  </div>

                  {/* Combat Attributes */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div className="rounded-xl bg-[#181326] border border-purple-500/20 p-3">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Swords className="w-3.5 h-3.5 text-rose-400" />
                        Ataque
                      </div>
                      <div className="font-mono-num text-lg font-bold text-rose-200 mt-0.5">
                        {stats.attackDamage}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#181326] border border-purple-500/20 p-3">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Shield className="w-3.5 h-3.5 text-sky-400" />
                        Resistência
                      </div>
                      <div className="font-mono-num text-lg font-bold text-sky-200 mt-0.5">
                        {stats.resistanceBonus}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#181326] border border-purple-500/20 p-3">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Wind className="w-3.5 h-3.5 text-emerald-400" />
                        Velocidade
                      </div>
                      <div className="font-mono-num text-lg font-bold text-emerald-200 mt-0.5">
                        {stats.flightSpeed}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#181326] border border-purple-500/20 p-3">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        Elemental
                      </div>
                      <div className="font-mono-num text-lg font-bold text-amber-200 mt-0.5">
                        {stats.elementalPower}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#181326] border border-purple-500/20 p-3 col-span-2 sm:col-span-1">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 text-purple-400" />
                        Recarga
                      </div>
                      <div className="font-mono-num text-lg font-bold text-purple-200 mt-0.5">
                        {stats.skillCooldown}s
                      </div>
                    </div>
                  </div>

                  {/* 4-Attribute Dragon Training Academy */}
                  <div className="rounded-xl bg-[#0D0A16] border border-amber-500/30 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-sm font-bold text-amber-200">
                          Treinamento de Atributos ({def.dragonName})
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Aprimore Ataque, Resistência, Velocidade e Poder Elemental. Cada treino também concede XP dracônico.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono-num font-bold">
                        <span className="text-amber-300 flex items-center gap-1">
                          <img src={REWARD_ART.ouro} alt="" className="w-4 h-4 rounded object-cover" />
                          {profile.coins.toLocaleString('pt-BR')}
                        </span>
                        <span className="text-purple-300 flex items-center gap-1">
                          <img src={REWARD_ART.essencia ?? REWARD_ART.cristal} alt="" className="w-4 h-4 rounded object-cover" />
                          {profile.campaign.elementalEssence.toLocaleString('pt-BR')}
                        </span>
                      </div>
                    </div>

                    {trainFeedback && (
                      <div className="rounded-lg px-3 py-2 bg-rose-950/55 border border-rose-500/40 text-xs text-rose-200">
                        {trainFeedback}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {DRAGON_TRAINING_ATTRIBUTES.map((attr) => {
                        const rank = training[attr.id];
                        const maxed = rank >= MAX_DRAGON_TRAINING_RANK;
                        const cost = getDragonTrainingCost(rank);
                        const canAfford =
                          !maxed &&
                          profile.campaign.elementalEssence >= cost.essenceCost &&
                          profile.coins >= cost.coinsCost;
                        const pct = Math.round((rank / MAX_DRAGON_TRAINING_RANK) * 100);

                        return (
                          <div
                            key={attr.id}
                            className="overflow-hidden rounded-xl bg-[#1B1430] border p-3 space-y-2"
                            style={{ borderColor: `${attr.accentColor}66`, boxShadow: `0 10px 28px rgba(0,0,0,0.5), 0 0 18px ${attr.accentColor}22` }}
                          >
                            <div className="relative -mx-3 -mt-3 mb-1 h-28 overflow-hidden">
                              <img src={JOURNEY_TRAINING_ART[attr.id]} alt={attr.label} draggable={false} loading="lazy" className="h-full w-full object-cover object-[50%_42%] select-none brightness-110 saturate-[1.1]" />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#1B1430] via-transparent to-transparent" />
                              <span className="absolute bottom-1.5 right-2 rounded-md bg-black/70 px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-amber-100">Nv.{rank}/{MAX_DRAGON_TRAINING_RANK}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="font-display text-xs font-bold"
                                style={{ color: attr.accentColor }}
                              >
                                {attr.label}
                              </span>
                              <span className="font-mono-num text-[11px] font-bold text-slate-200">
                                Nv.{rank}/{MAX_DRAGON_TRAINING_RANK}
                              </span>
                            </div>

                            <div className="h-1.5 w-full rounded-full bg-black/70 overflow-hidden">
                              <div
                                className="h-full transition-[width] duration-300"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: attr.accentColor,
                                }}
                              />
                            </div>

                            <p className="text-[11px] text-slate-300 leading-snug">
                              {attr.bonusPerRankLabel}
                            </p>

                            <button
                              type="button"
                              disabled={!canAfford || actionBusy}
                              onClick={async () => {
                                if (actionBusy) return;
                                setActionBusy(true);
                                setTrainFeedback(null);
                                try {
                                  const res = await onTrainDragonAttribute(def.id, attr.id);
                                  setPreviewStageOverride(null);
                                  if (!res || res.error) {
                                    setTrainFeedback(
                                      res?.error ??
                                        'Sem conexão com o servidor para registrar o treinamento.'
                                    );
                                  } else if (res.evolved) {
                                    setEvolutionCelebration({
                                      dragonId: def.id,
                                      fromStage: res.fromStage,
                                      toStage: res.toStage,
                                      oldLevel: res.oldLevel,
                                      newLevel: res.newLevel,
                                    });
                                  } else {
                                    audioEngine.playIncubatePulse();
                                  }
                                } finally {
                                  window.setTimeout(() => setActionBusy(false), 250);
                                }
                              }}
                              className="w-full min-h-[36px] px-3 rounded-lg bg-[#1F1738] hover:bg-[#2B204D] disabled:opacity-40 border border-purple-500/35 text-[11px] font-semibold text-slate-100 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <span className="font-display font-bold text-amber-200">
                                {maxed ? 'ATRIBUTO MÁXIMO' : `+ Treinar (+${cost.xpGain} XP)`}
                              </span>
                              {!maxed && (
                                <span className="font-mono-num text-[10px] text-slate-200 flex items-center gap-2">
                                  <span className="flex items-center gap-1"><img src={REWARD_ART.essencia ?? REWARD_ART.cristal} alt="" className="w-4 h-4 rounded object-cover" />{cost.essenceCost} Ess.</span>
                                  <span className="flex items-center gap-1"><img src={REWARD_ART.ouro} alt="" className="w-4 h-4 rounded object-cover" />{cost.coinsCost}</span>
                                </span>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Montaria & Voo Dracônico (Desbloqueio Natural por Evolução) */}
                  {(() => {
                    const mountProfile = DRAGON_MOUNT_PROFILES[def.id];
                    const mountUnlocked = isDragonMountUnlocked(dragon.level);
                    const mountPerks = getDragonMountTierPerks(dragon.level);
                    return (
                      <div
                        className={`rounded-xl border p-4 space-y-2.5 ${
                          mountUnlocked
                            ? 'bg-gradient-to-br from-[#1A132B] to-[#0E0A19] border-amber-400/45'
                            : 'bg-[#0D0A16] border-purple-500/25'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Wind className="w-4 h-4 text-amber-300" />
                            <span className="font-display text-sm font-bold text-amber-200">
                              Montaria &amp; Voo Dracônico
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              mountUnlocked
                                ? 'bg-emerald-950/75 border-emerald-400/50 text-emerald-200'
                                : 'bg-[#161124] border-white/15 text-slate-300'
                            }`}
                          >
                            {mountUnlocked
                              ? `${mountPerks.stageLabel} · Montaria Desbloqueada`
                              : `Desbloqueia no Nv. 21 (Fase Adulto)`}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {mountProfile.specialFeatureLabel}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10px]">
                          <div
                            className={`rounded-lg border px-2.5 py-2 ${
                              dragon.level >= 21
                                ? 'bg-emerald-950/35 border-emerald-400/45 text-emerald-100'
                                : 'bg-[#120E1D] border-white/10 text-slate-400'
                            }`}
                          >
                            <div className="font-bold">Nv. 21 · Adulto</div>
                            <div>Montaria terrestre, voo e pouso em mundo aberto</div>
                          </div>
                          <div
                            className={`rounded-lg border px-2.5 py-2 ${
                              dragon.level >= 31
                                ? 'bg-sky-950/35 border-sky-400/45 text-sky-100'
                                : 'bg-[#120E1D] border-white/10 text-slate-400'
                            }`}
                          >
                            <div className="font-bold">Nv. 31 · Ancestral</div>
                            <div>+14% veloc., +30% vigor aéreo e habilidade reforçada</div>
                          </div>
                          <div
                            className={`rounded-lg border px-2.5 py-2 ${
                              dragon.level >= 41
                                ? 'bg-amber-950/35 border-amber-400/55 text-amber-100'
                                : 'bg-[#120E1D] border-white/10 text-slate-400'
                            }`}
                          >
                            <div className="font-bold">Nv. 41 · Lendário</div>
                            <div>Trilha celestial, altitude máxima (+25%) e dano +35%</div>
                          </div>
                        </div>

                        <div className="rounded-lg bg-[#140F22] border border-amber-500/25 px-3 py-2 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-amber-200">
                              Habilidade Montada: {mountProfile.specialSkill.name}
                            </span>
                            <span className="font-mono-num text-sky-300">
                              {mountProfile.specialSkill.cooldownSec}s · [X]
                            </span>
                          </div>
                          <p className="text-slate-300 mt-0.5 leading-snug">
                            {mountProfile.specialSkill.description}
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* 3 Exclusive Combat Skills */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-400 uppercase tracking-wider">
                        3 Habilidades Exclusivas em Batalha
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Autônomo ou Comando [V] (+35%)
                      </span>
                    </div>
                    <div className="space-y-2">
                      {dragonSkills.map((sk) => {
                        const unlockedSkill = dragon.level >= sk.unlockLevel;
                        const effectiveCd = Math.max(
                          2.4,
                          +(sk.cooldown * stats.cooldownMultiplier).toFixed(1)
                        );
                        const slotLabel =
                          sk.slot === 3
                            ? 'SUPREMA'
                            : sk.slot === 2
                              ? 'TÁTICA'
                              : 'ASSINATURA';
                        return (
                          <div
                            key={sk.id}
                            className={`rounded-xl px-3.5 py-2.5 border text-xs ${
                              unlockedSkill
                                ? 'bg-[#19142B] border-amber-500/35 text-slate-100'
                                : 'bg-[#0E0B18] border-white/10 text-slate-400'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] font-display font-bold border"
                                  style={{
                                    borderColor: `${sk.accentColor}80`,
                                    color: unlockedSkill ? sk.accentColor : '#64748B',
                                    backgroundColor: `${sk.accentColor}1a`,
                                  }}
                                >
                                  {slotLabel}
                                </span>
                                <span className="font-display font-bold text-amber-200">
                                  {sk.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 font-mono-num text-[11px]">
                                <span className="text-sky-300">{effectiveCd}s</span>
                                <span
                                  className={`font-bold ${
                                    unlockedSkill ? 'text-emerald-300' : 'text-slate-500'
                                  }`}
                                >
                                  {unlockedSkill ? 'ATIVA' : sk.unlockStageLabel}
                                </span>
                              </div>
                            </div>
                            <p className="mt-1 leading-relaxed">{sk.description}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                    {isActive ? (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          onSelectActiveDragon(null);
                        }}
                        className="flex-1 min-h-[46px] rounded-xl bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/45 text-emerald-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>COMPANHEIRO ATIVO (CLIQUE P/ REMOVER)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          onSelectActiveDragon(def.id);
                        }}
                        className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Flame className="w-4 h-4" />
                        <span>EQUIPAR COMO COMPANHEIRO</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={
                        actionBusy ||
                        profile.campaign.elementalEssence < 20 ||
                        dragon.level >= MAX_DRAGON_LEVEL
                      }
                      onClick={async () => {
                        if (actionBusy) return;
                        setActionBusy(true);
                        setTrainFeedback(null);
                        try {
                          const result = await onTrainDragon(def.id);
                          setPreviewStageOverride(null);
                          if (!result || result.error) {
                            setTrainFeedback(
                              result?.error ??
                                'Sem conexão com o servidor para evoluir seu dragão.'
                            );
                          } else if (result.evolved) {
                            setEvolutionCelebration({
                              dragonId: def.id,
                              fromStage: result.fromStage,
                              toStage: result.toStage,
                              oldLevel: result.oldLevel,
                              newLevel: result.newLevel,
                            });
                          } else {
                            audioEngine.playIncubatePulse();
                          }
                        } finally {
                          window.setTimeout(() => setActionBusy(false), 250);
                        }
                      }}
                      className="min-h-[46px] px-4 rounded-xl bg-[#1D1533] hover:bg-[#291E48] disabled:opacity-40 border border-purple-500/40 text-purple-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <ArrowUpCircle className="w-4 h-4 text-purple-400" />
                      <span>
                        {dragon.level >= MAX_DRAGON_LEVEL
                          ? `Nível Máximo (${MAX_DRAGON_LEVEL})`
                          : 'Treinar (20 Essência)'}
                      </span>
                    </button>
                  </div>

                  {isActive && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onStartHunt();
                      }}
                      className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-red-700 via-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>ENTRAR EM BATALHA COM {def.dragonName}</span>
                    </button>
                  )}
                </>
              ) : (
                <div className="rounded-xl bg-[#0D0A16] border border-purple-500/25 p-5 space-y-3">
                  <div className="text-sm font-display font-bold text-amber-200">
                    {egg.status === 'found'
                      ? `Ovo de ${def.dragonName} aguardando incubação`
                      : `${def.dragonName} ainda está adormecido em ${def.regionName}`}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {egg.status === 'found'
                      ? 'Você já recuperou este ovo! Abra a aba Ovos & Incubação acima para canalizar energia, cumprir missões de incubação e despertar seu dragão.'
                      : `Explore ${def.regionName}, encontre as 3 pistas, abra a ${def.secretDungeonName} e derrote o ${def.guardianName} para recuperar o ovo.`}
                  </p>

                  <div className="pt-1 flex flex-wrap gap-2.5">
                    {egg.status === 'found' ? (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          setActiveTab('eggs');
                        }}
                        className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-[#0B0812] font-display font-bold text-xs tracking-wider cursor-pointer"
                      >
                        ABRIR PEDESTAL DE INCUBAÇÃO →
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick();
                          onExploreRegion(def.regionId);
                        }}
                        className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-[#0B0812] font-display font-bold text-xs tracking-wider flex items-center gap-2 cursor-pointer"
                      >
                        <Compass className="w-4 h-4" />
                        <span>EXPLORAR {def.regionName.toUpperCase()}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      {/* TAB 2: Coleção & Incubação de Ovos */}
      {activeTab === 'eggs' && (
        <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          <EggIncubationSanctuary
            profile={profile}
            initialEggId={selectedId}
            onStartIncubation={onStartIncubation}
            onInfuseIncubation={onInfuseIncubation}
            onClaimIncubationMission={onClaimIncubationMission}
            onHatchEgg={onHatchEgg}
            onStartDragonRitual={onStartDragonRitual}
            onAccelerateIncubation={onAccelerateIncubation}
            onCompleteBindingDuel={onCompleteBindingDuel}
            onCareEggDaily={onCareEggDaily}
            onEquipDragon={(id) => onSelectActiveDragon(id)}
            onExploreRegion={onExploreRegion}
            onNavigate={onNavigate}
          />
        </main>
      )}

      {/* TAB: Pistas dos Ovos no Mundo Aberto (49 Mapas — Grade 7×7) */}
      {activeTab === 'clues' && (
        <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          {(() => {
            const scrollsOwned = Math.max(0, profile.economy?.bag?.[TRACKING_SCROLL_ITEM_ID] ?? 0);
            return (
              <div className="relative rounded-2xl border border-amber-400/45 bg-gradient-to-b from-[#1A122B] via-[#120C1F] to-[#0C0815] shadow-[0_16px_38px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(253,230,138,0.18)] p-4 sm:p-5 overflow-hidden">
                <div
                  className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/75 to-transparent"
                  aria-hidden="true"
                />
                <span className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-amber-300/60 rounded-tl" aria-hidden="true" />
                <span className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-amber-300/60 rounded-tr" aria-hidden="true" />
                <span className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-amber-400/45 rounded-bl" aria-hidden="true" />
                <span className="pointer-events-none absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-amber-400/45 rounded-br" aria-hidden="true" />

                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-sky-400/20 to-[#11182B] border border-sky-400/55 shadow-[0_0_18px_rgba(56,189,248,0.22)] flex items-center justify-center shrink-0">
                      <Compass className="w-5 h-5 text-sky-300" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="font-display text-base sm:text-lg font-extrabold tracking-wide uppercase text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-200 to-amber-500">
                        Diário de Pistas — 49 Mapas do Mundo Aberto (7×7)
                      </h2>
                      <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed max-w-2xl">
                        Os ninhos emitem aura e partículas a menos de 25m e não aparecem no minimapa por padrão. Use um{' '}
                        <strong className="text-sky-200">Pergaminho de Rastreio</strong> para revelar temporariamente a direção aproximada quando estiver no mapa correto.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0A0812] border border-sky-400/40 text-xs font-mono-num font-bold text-sky-200 inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>Pergaminhos: {scrollsOwned}</span>
                    </span>
                    {onBuyTrackingScroll && (
                      <button
                        type="button"
                        disabled={profile.coins < TRACKING_SCROLL_GOLD_PRICE}
                        onClick={() => {
                          audioEngine.playUiClick();
                          onBuyTrackingScroll();
                        }}
                        className="min-h-[38px] px-3.5 rounded-lg bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:brightness-110 disabled:opacity-40 border border-amber-200/80 text-[#140B1F] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-[0_0_16px_rgba(245,158,11,0.28)] cursor-pointer disabled:cursor-not-allowed transition-all"
                      >
                        <Coins className="w-3.5 h-3.5 shrink-0" />
                        <span>Comprar ({TRACKING_SCROLL_GOLD_PRICE})</span>
                      </button>
                    )}
                    {onUseTrackingScroll && (
                      <button
                        type="button"
                        disabled={scrollsOwned < 1}
                        onClick={() => {
                          audioEngine.playIncubatePulse();
                          onUseTrackingScroll();
                        }}
                        className="min-h-[38px] px-3.5 rounded-lg bg-gradient-to-b from-sky-500 to-sky-700 hover:brightness-110 disabled:opacity-40 border border-sky-300/60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_0_14px_rgba(56,189,248,0.25)] cursor-pointer disabled:cursor-not-allowed transition-all"
                      >
                        <Compass className="w-3.5 h-3.5 shrink-0" />
                        <span>Ativar Bússola</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {HIDDEN_WORLD_EGG_LIST.map((clue) => {
              const eggState = profile.campaign.eggs[clue.dragonId];
              const dragonState = profile.campaign.dragons[clue.dragonId];
              const isHatched = eggState.status === 'hatched' || Boolean(dragonState?.unlocked);
              const isFound = eggState.status === 'found' && !isHatched;
              const awakenedOthers = countAwakenedDragonsExcluding(profile, clue.dragonId);
              const lockedByDragons =
                !isHatched && !isFound && awakenedOthers < clue.requiredAwakenedOthers;

              return (
                <div
                  key={clue.dragonId}
                  className="relative rounded-2xl border p-4 sm:p-5 bg-gradient-to-b from-[#171124] via-[#100C1C] to-[#0B0813] space-y-3 overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.08)]"
                  style={{
                    borderColor: `${clue.primaryColor}70`,
                    boxShadow: `0 12px 28px rgba(0,0,0,0.58), inset 0 0 28px ${clue.primaryColor}12`,
                  }}
                >
                  {/* Subtle elemental fissure glow in background */}
                  <div
                    className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full opacity-20"
                    style={{
                      background: `radial-gradient(circle, ${clue.glowColor} 0%, ${clue.primaryColor}33 45%, transparent 72%)`,
                    }}
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute inset-x-6 top-0 h-px opacity-75"
                    style={{
                      background: `linear-gradient(90deg, transparent 0%, ${clue.glowColor} 50%, transparent 100%)`,
                    }}
                    aria-hidden="true"
                  />
                  <span
                    className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 border-t border-l rounded-tl opacity-65"
                    style={{ borderColor: clue.glowColor }}
                    aria-hidden="true"
                  />
                  <span
                    className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 border-t border-r rounded-tr opacity-65"
                    style={{ borderColor: clue.glowColor }}
                    aria-hidden="true"
                  />

                  <div className="relative flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                        style={{
                          borderColor: `${clue.primaryColor}80`,
                          backgroundColor: `${clue.primaryColor}20`,
                        }}
                      >
                        <Egg className="w-4 h-4" style={{ color: clue.glowColor }} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border shrink-0 leading-none"
                            style={{
                              color: clue.rarityColor,
                              borderColor: `${clue.rarityColor}80`,
                              backgroundColor: `${clue.primaryColor}24`,
                            }}
                          >
                            {clue.rarityLabel}
                          </span>
                          <h3 className="font-display text-sm sm:text-[15px] font-bold text-amber-100 truncate">
                            {clue.name}
                          </h3>
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold" style={{ color: clue.glowColor }}>
                          {clue.mapRangeLabel} · {clue.mechanicLabel}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 border ${
                        isHatched
                          ? 'bg-emerald-950/75 text-emerald-300 border-emerald-500/45'
                          : isFound
                            ? 'bg-amber-950/75 text-amber-300 border-amber-500/45'
                            : 'bg-[#0C0915] text-slate-300 border-white/15'
                      }`}
                    >
                      {isHatched ? 'Desperto' : isFound ? 'No Santuário' : 'Escondido'}
                    </span>
                  </div>

                  {/* High-contrast clue reading box */}
                  <div className="relative rounded-xl bg-[#090612]/90 border border-white/10 p-3 space-y-2">
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {clue.narrativeClue}
                    </p>

                    {!isHatched && !isFound && (
                      <div className="pt-2 border-t border-white/10 text-[11px] text-slate-300 flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5 shrink-0" style={{ color: clue.glowColor }} />
                        <span>
                          Emboscada do ninho: <strong className="text-amber-100">{clue.guardianName}</strong>
                        </span>
                      </div>
                    )}
                  </div>

                  {lockedByDragons && (
                    <div className="relative rounded-lg bg-rose-950/45 border border-rose-500/40 px-2.5 py-1.5 text-[11px] text-rose-200 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Acesso selado: desperte {clue.requiredAwakenedOthers} outros dragões ({awakenedOthers}/{clue.requiredAwakenedOthers}).
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* TAB 3: Conquistas Dracônicas */}
      {activeTab === 'achievements' && (
        <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          <div className="rounded-2xl border border-amber-500/30 bg-[#120E1E] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-amber-200 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <span>Conquistas do Legado dos Cinco Dragões</span>
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Desbloqueie emblemas, títulos exclusivos e recompensas ao descobrir, chocar e evoluir os cinco dragões ancestrais.
              </p>
            </div>
            <div className="text-xs font-mono-num font-bold text-amber-200 bg-[#0A0812] border border-amber-500/30 px-3 py-1.5 rounded-lg shrink-0">
              {dragonAchievements.filter((a) => profile.claimedAchievements.includes(a.id)).length} /{' '}
              {dragonAchievements.length} Concluídas
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {dragonAchievements.map((ach) => {
              const current = getAchievementProgress(profile, ach);
              const pct = Math.min(100, Math.round((current / Math.max(1, ach.target)) * 100));
              const claimed = profile.claimedAchievements.includes(ach.id);
              const ready = !claimed && current >= ach.target;
              const unlockedTitle = ach.unlockTitleId ? TITLE_MAP[ach.unlockTitleId] : null;

              return (
                <div
                  key={ach.id}
                  className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                    claimed
                      ? 'bg-emerald-950/20 border-emerald-500/35'
                      : ready
                        ? 'bg-[#1D1533] border-amber-400/65 shadow-[0_0_24px_rgba(245,158,11,0.2)]'
                        : 'bg-[#120F1D] border-purple-500/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-display text-base font-bold text-amber-100 flex items-center gap-2">
                        <Award
                          className={`w-4 h-4 shrink-0 ${
                            claimed
                              ? 'text-emerald-400'
                              : ready
                                ? 'text-amber-300'
                                : 'text-purple-400'
                          }`}
                        />
                        <span className="truncate">{ach.title}</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        {ach.description}
                      </p>
                    </div>

                    {claimed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Resgatada
                      </span>
                    ) : ready ? (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => {
                          if (actionBusy) return;
                          setActionBusy(true);
                          audioEngine.playDragonHatch();
                          onClaimAchievement(ach.id);
                          window.setTimeout(() => setActionBusy(false), 450);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-[#0B0812] font-display font-extrabold text-xs tracking-wider cursor-pointer hover:brightness-110 disabled:opacity-50 shrink-0"
                      >
                        RESGATAR
                      </button>
                    ) : (
                      <span className="font-mono-num text-xs font-bold text-slate-400 shrink-0">
                        {Math.min(current, ach.target)}/{ach.target}
                      </span>
                    )}
                  </div>

                  <div className="h-2 w-full rounded-full bg-black/75 overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-300"
                      style={{
                        width: `${pct}%`,
                        background: claimed
                          ? '#10B981'
                          : 'linear-gradient(90deg, #F59E0B, #FACC15)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-3 font-mono-num font-bold">
                      <span className="text-amber-300 flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5" />+{ach.rewardCoins}
                      </span>
                      <span className="text-purple-300 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />+{ach.rewardCrystals} Cristais
                      </span>
                    </div>
                    {unlockedTitle && (
                      <span
                        className="font-semibold"
                        style={{ color: unlockedTitle.color }}
                      >
                        Título: {unlockedTitle.name}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* 10-Stage Dragon Birth Cinematic Replay */}
      {replayBirthDragonId && (
        <DragonBirthCinematic
          dragonId={replayBirthDragonId}
          isReplay={true}
          onEquipDragon={(id) => onSelectActiveDragon(id)}
          onClose={() => setReplayBirthDragonId(null)}
        />
      )}

      {/* 5-Stage Dragon Evolution Celebration Modal */}
      {evolutionCelebration && (
        <DragonEvolutionModal
          event={evolutionCelebration}
          onClose={() => setEvolutionCelebration(null)}
        />
      )}
    </div>
  );
}
