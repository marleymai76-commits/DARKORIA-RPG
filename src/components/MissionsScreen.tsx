import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Calendar, CheckCircle2, Compass, Flame, ScrollText, Square, Volume2 } from 'lucide-react';
import {
  readAloud,
  readAloudSupported,
  stopReadingAloud,
} from '../services/freeVoice';
import { RewardArt } from './RewardArt';
import { audioEngine } from '../services/audio';
import { PlayerProfile } from '../types/game';
import {
  DAILY_OBJECTIVE_MILESTONES,
  buildDailyObjective,
  buildLoginCalendar,
  dailyObjectiveMilestoneReward,
  type DailyObjectiveMilestone,
} from '../data/strategyPhaseOne';
import {
  buildDailyExplorationGuide,
  type ExplorationDestination,
} from '../data/explorationJournal';
import {
  CHEST_RARITY_REWARDS,
  dragonChestRarity,
} from '../data/chestRewards';

interface MissionsScreenProps {
  profile: PlayerProfile;
  onClaimMission: (missionId: string) => Promise<boolean> | boolean;
  onClaimWeeklyMission: (missionId: string) => Promise<boolean> | boolean;
  onClaimDailyObjectiveMilestone?: (
    milestone: DailyObjectiveMilestone
  ) => Promise<boolean> | boolean;
  onClaimDragonChest?: () => Promise<boolean> | boolean;
  onClaimLoginCalendarDay?: () => Promise<boolean> | boolean;
  onOpenFreeDiamonds?: () => void;
  onOpenExplorationPortal?: (destination: ExplorationDestination) => void;
  onOpenJournal?: () => void;
  onBack: () => void;
}

export function MissionsScreen({
  profile,
  onClaimMission,
  onClaimWeeklyMission,
  onClaimDailyObjectiveMilestone,
  onClaimDragonChest,
  onClaimLoginCalendarDay,
  onOpenFreeDiamonds,
  onOpenExplorationPortal,
  onOpenJournal,
  onBack,
}: MissionsScreenProps) {
  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');
  const [busyMissionId, setBusyMissionId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  const weeklyList = profile.weeklyMissions ?? [];
  const dailyClaimable = profile.missions.filter(
    (m) => !m.claimed && m.progress >= m.target
  ).length;
  const weeklyClaimable = weeklyList.filter(
    (m) => !m.claimed && m.progress >= m.target
  ).length;

  const activeMissions = tab === 'daily' ? profile.missions : weeklyList;
  const objective = buildDailyObjective(profile);
  const explorationGuide = useMemo(
    () => buildDailyExplorationGuide(profile, objective.date),
    [profile, objective.date]
  );
  const calendar = buildLoginCalendar(profile);
  const [busyObjective, setBusyObjective] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const canReadAloud = readAloudSupported();

  useEffect(() => () => stopReadingAloud(), []);

  const toggleReadObjective = () => {
    if (reading) {
      stopReadingAloud();
      setReading(false);
      return;
    }
    const contracts = objective.contracts
      .map(
        (c) =>
          `${c.city}: ${c.title}. ${c.description} Progresso ${c.progress} de ${c.target}${c.done ? ', concluído' : ''}.`
      )
      .join(' ');
    const started = readAloud(
      `Objetivo do dia. Você tem ${objective.points} de 100 pontos. ${contracts}${
        explorationGuide
          ? ` Exploração do dia: ${explorationGuide.title}. ${explorationGuide.detail}`
          : ''
      }`,
      () => setReading(false)
    );
    setReading(started);
  };

  return (
    <div className="min-h-dvh w-full bg-[#1B1729] text-slate-100 flex flex-col">
      <header className="border-b border-purple-500/20 bg-[#201B31] px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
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
                Quadro de Missões
              </h1>
              <p className="text-xs text-slate-400">
                Conclua objetivos diários e semanais nas caçadas para ganhar moedas, cristais e XP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-sm shrink-0">
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-amber-200">
              <RewardArt kind="ouro" className="w-6 h-6" />
              {profile.coins.toLocaleString('pt-BR')}
            </span>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onOpenFreeDiamonds?.();
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#2E2749] border border-sky-500/35 hover:border-sky-400 flex items-center gap-1.5 font-mono-num font-bold text-sky-200 cursor-pointer"
              title="Ver Metas e Diamantes Gratuitos"
            >
              <RewardArt kind="cristal" className="w-6 h-6" />
              <span data-hud-diamonds="">{profile.crystals.toLocaleString('pt-BR')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-4">
        {/* Calendário de login de 7 dias — O Despertar do Ovo */}
        <section className="rounded-2xl border border-orange-400/50 bg-gradient-to-b from-[#211227] to-[#262038] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-orange-100 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-orange-400" />
              Calendário de 7 dias · O Despertar do Ovo
            </h2>
            <span className="font-mono-num text-sm font-bold text-orange-200">
              {calendar.claimedDays}/7 dias
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Prêmio fixo, visível desde o dia 1: sem sorte e sem nada para
            comprar. Conta dias jogados, não seguidos — faltar um dia não
            zera, não perde prêmio e não pune. No dia 7, o título{' '}
            <strong className="text-orange-200">Guardião do Primeiro Sopro</strong>.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {calendar.rewards.map((reward) => {
              const claimed = reward.day <= calendar.claimedDays;
              const isNext = reward.day === calendar.nextDay;
              return (
                <article
                  key={reward.day}
                  className={`rounded-xl border p-3 space-y-1.5 ${
                    claimed
                      ? 'border-emerald-400/50 bg-emerald-950/30'
                      : isNext
                        ? 'border-orange-300 bg-orange-950/40'
                        : 'border-white/12 bg-black/30'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-orange-300">
                    Dia {reward.day}{claimed ? ' ✓' : isNext ? ' · hoje' : ''}
                  </div>
                  <RewardArt
                    kind={(['ovo', 'pocao', 'armadura', 'ampulheta', 'espada', 'pergaminho', 'bau'] as const)[reward.day - 1] ?? 'bau'}
                    className="w-14 h-14 mx-auto"
                  />
                  <h3 className="font-display text-sm font-bold text-slate-50">
                    {reward.title}
                  </h3>
                  <p className="text-[11px] text-slate-400">{reward.story}</p>
                  <p className="text-[11px] font-bold text-amber-200">{reward.label}</p>
                </article>
              );
            })}
          </div>
          {calendar.completed ? (
            <p className="text-sm font-bold text-emerald-300">
              ✓ Calendário completo: você é o Guardião do Primeiro Sopro.
            </p>
          ) : (
            <button
              type="button"
              disabled={!calendar.canClaimToday || busyObjective !== null}
              onClick={async () => {
                if (!calendar.canClaimToday || busyObjective !== null) return;
                setBusyObjective('login_calendar');
                setClaimError(null);
                try {
                  audioEngine.playChestOpen();
                  const ok = await onClaimLoginCalendarDay?.();
                  if (!ok) {
                    setClaimError(
                      'Não foi possível resgatar o dia do calendário agora: o servidor pode estar acordando. Espere alguns segundos e tente de novo — seu dia continua guardado, sem punição.'
                    );
                  }
                } finally {
                  setBusyObjective(null);
                }
              }}
              className="min-h-[44px] px-5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-45 text-[#160B02] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <RewardArt kind="bau" className="w-6 h-6" />
              {busyObjective === 'login_calendar'
                ? 'Resgatando...'
                : calendar.canClaimToday
                  ? `Resgatar Dia ${calendar.nextDay}`
                  : `Dia ${calendar.nextDay} libera amanhã — sem pressa, não perde nada`}
            </button>
          )}
          {claimError && (
            <p className="text-xs font-bold text-red-300">{claimError}</p>
          )}
        </section>

        {/* Objetivo do dia — Fase 1 da estratégia */}
        <section className="rounded-2xl border border-amber-400/50 bg-gradient-to-b from-[#1B142E] to-[#262038] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-amber-100 flex items-center gap-2">
              <ScrollText className="w-5 h-5 text-amber-400" />
              Objetivo do dia · Contratos das cidades
            </h2>
            <span className="flex items-center gap-2">
              {canReadAloud && (
                <button
                  type="button"
                  onClick={toggleReadObjective}
                  aria-pressed={reading}
                  className="min-h-[44px] px-3 rounded-xl border border-amber-400/50 bg-black/40 text-amber-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {reading ? (
                    <Square className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                  {reading ? 'Parar' : 'Ouvir'}
                </button>
              )}
              <span className="font-mono-num text-sm font-bold text-amber-200">
                {objective.points}/100 pontos
              </span>
            </span>
          </div>
          {explorationGuide && (
            <div
              className="rounded-xl border bg-black/30 p-3.5 space-y-2.5"
              style={{ borderColor: `${explorationGuide.accentColor}88` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-emerald-100 flex items-center gap-2">
                  <Compass className="w-5 h-5 text-emerald-300" />
                  Exploração do dia · {explorationGuide.mapName}
                </h3>
                <span className="font-mono-num text-xs font-bold text-emerald-200">
                  Diário {explorationGuide.mapPct}%
                </span>
              </div>
              <div className="font-display font-bold text-slate-50">
                {explorationGuide.title}
              </div>
              <p className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="rounded-md bg-emerald-500 px-2 py-0.5 text-[#04150D]">
                  {explorationGuide.completedToday
                    ? 'Destino de hoje concluído · amanhã tem lugar novo'
                    : 'Lugar novo · nunca visitado'}
                </span>
                {explorationGuide.levelWarning && !explorationGuide.completedToday && (
                  <span className="rounded-md bg-red-500 px-2 py-0.5 text-white">
                    Região forte: nível recomendado {explorationGuide.recommendedLevel}+
                  </span>
                )}
                <span className="text-slate-300">{explorationGuide.levelLabel}</span>
              </p>
              <p className="text-xs text-slate-300">{explorationGuide.detail}</p>
              {explorationGuide.nextMilestone && explorationGuide.nextReward && (
                <p className="flex flex-wrap items-center gap-2 text-xs font-bold text-amber-100">
                  <span>
                    {explorationGuide.rewardClaimable
                      ? `Marco de ${explorationGuide.nextMilestone}% do Diário pronto para resgatar:`
                      : `Faltam ${explorationGuide.discoveriesToNextMilestone} descobertas para ${explorationGuide.nextMilestone}% do Diário →`}
                  </span>
                  <span className="flex items-center gap-1">
                    <RewardArt kind="ouro" className="w-5 h-5" /> {explorationGuide.nextReward.coins} ouro
                  </span>
                  {explorationGuide.nextReward.crystals > 0 && (
                    <span className="flex items-center gap-1">
                      <RewardArt kind="cristal" className="w-5 h-5" /> {explorationGuide.nextReward.crystals} cristais
                    </span>
                  )}
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={explorationGuide.completedToday}
                  onClick={() => {
                    if (explorationGuide.completedToday) return;
                    audioEngine.playUiClick();
                    onOpenExplorationPortal?.(explorationGuide.destination);
                  }}
                  className="min-h-[44px] w-full sm:w-auto px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04150D] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Compass className="w-5 h-5" />
                  Portal direto → {explorationGuide.destination.placeName}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onOpenJournal?.();
                  }}
                  className="min-h-[44px] w-full sm:w-auto px-4 rounded-xl border border-emerald-400/50 bg-black/40 text-emerald-100 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-5 h-5" />
                  Abrir Diário de Exploração
                </button>
              </div>
            </div>
          )}
          <p className="text-xs text-slate-300">
            Três contratos curtos por dia. Perder um dia não pune: amanhã chegam
            contratos novos e o Baú do Dragão continua acumulando. Cada ponto
            novo também vira XP do Passe de Batalha, e somar 100 pontos de
            contratos libera 1 skin de cada herói (veja em Skins, no lobby).
          </p>
          <div className="relative h-3.5 rounded-full bg-black/60 border border-white/10 overflow-visible">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all"
              style={{ width: `${objective.points}%` }}
            />
            {DAILY_OBJECTIVE_MILESTONES.map((m) => (
              <span
                key={m}
                className="absolute -top-1 w-2.5 h-5 rounded bg-amber-200 border border-amber-600"
                style={{ left: `calc(${m}% - 5px)` }}
                title={`${m} pontos`}
              />
            ))}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {objective.contracts.map((contract) => (
              <article
                key={contract.id}
                className={`rounded-xl border p-3 space-y-1.5 ${
                  contract.done
                    ? 'border-emerald-400/50 bg-emerald-950/30'
                    : 'border-white/12 bg-black/30'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {contract.city} · {contract.points} pts
                </div>
                <h3 className="font-display text-sm font-bold text-slate-50">
                  {contract.done ? '✓ ' : ''}{contract.title}
                </h3>
                <p className="text-xs text-slate-300">{contract.description}</p>
                <div className="h-2 rounded-full bg-black/60 overflow-hidden">
                  <div
                    className={`h-full ${contract.done ? 'bg-emerald-400' : 'bg-amber-400'}`}
                    style={{
                      width: `${Math.min(100, (contract.progress / Math.max(1, contract.target)) * 100)}%`,
                    }}
                  />
                </div>
                <div className="font-mono-num text-[11px] text-slate-300">
                  {contract.progress}/{contract.target}
                  {contract.done ? ' · Concluído' : ''}
                </div>
              </article>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {DAILY_OBJECTIVE_MILESTONES.map((milestone) => {
              const reward = dailyObjectiveMilestoneReward(milestone);
              const claimed = objective.claimedMilestones.includes(milestone);
              const claimable = objective.claimableMilestones.includes(milestone);
              return (
                <button
                  key={milestone}
                  type="button"
                  disabled={!claimable || busyObjective !== null}
                  onClick={async () => {
                    if (!claimable || busyObjective !== null) return;
                    setBusyObjective(`milestone_${milestone}`);
                    setClaimError(null);
                    try {
                      audioEngine.playChestOpen();
                      const ok = await onClaimDailyObjectiveMilestone?.(milestone);
                      if (!ok) {
                        setClaimError(
                          'Não foi possível resgatar o prêmio do dia agora: o servidor pode estar acordando. Espere alguns segundos e tente de novo — seus pontos continuam aqui.'
                        );
                      }
                    } finally {
                      setBusyObjective(null);
                    }
                  }}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    claimable
                      ? 'bg-amber-500 border-amber-300 text-[#0B0812] cursor-pointer animate-pulse'
                      : claimed
                        ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-300'
                        : 'bg-black/40 border-white/15 text-slate-400'
                  } disabled:cursor-not-allowed`}
                >
                  <RewardArt kind="bau" className="w-6 h-6" />
                  <span>
                    {milestone} pts{claimed ? ' ✓' : claimable ? ' · Resgatar' : ''}
                  </span>
                  <span className="flex items-center gap-1">
                    <RewardArt kind="ouro" className="w-5 h-5" /> {reward.coins}
                  </span>
                  <span className="flex items-center gap-1">
                    <RewardArt kind="cristal" className="w-5 h-5" /> {reward.crystals}
                  </span>
                  <span className="flex items-center gap-1">
                    <RewardArt kind="pocao" className="w-5 h-5" /> {reward.essence} essência
                  </span>
                  {reward.fragments > 0 && (
                    <span className="flex items-center gap-1">
                      <RewardArt kind="ovo" className="w-5 h-5" /> {reward.fragments} frag.
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="rounded-xl border border-orange-400/40 bg-orange-950/25 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
            <RewardArt kind="bau" className="w-16 h-16" />
            <div className="flex-1 min-w-0">
              <h3 className="font-display text-sm font-bold text-orange-100">
                Baú do Dragão {objective.chest.full ? '· CHEIO (12h)' : ''}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Acumulou {objective.chest.hoursAccumulated.toFixed(1).replace('.', ',')}h
                (teto de 12h, anda offline).
              </p>
              <p className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-200">
                <span className="flex items-center gap-1">
                  <RewardArt kind="ouro" className="w-6 h-6" />
                  {objective.chest.reward.coins} ouro
                </span>
                {objective.chest.reward.crystals > 0 && (
                  <span className="flex items-center gap-1">
                    <RewardArt kind="cristal" className="w-6 h-6" />
                    {objective.chest.reward.crystals} cristais
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <RewardArt kind="pocao" className="w-6 h-6" />
                  {objective.chest.reward.essence} essência
                </span>
                {objective.chest.reward.fragments > 0 && (
                  <span className="flex items-center gap-1">
                    <RewardArt kind="ovo" className="w-6 h-6" />
                    {objective.chest.reward.fragments} frag. ancestral
                  </span>
                )}
              </p>
              <p className="text-[11px] text-amber-100/90">
                Prêmio do baú pela raridade: +
                {CHEST_RARITY_REWARDS[dragonChestRarity(objective.chest.hoursAccumulated)].coinsMin}–
                {CHEST_RARITY_REWARDS[dragonChestRarity(objective.chest.hoursAccumulated)].coinsMax}{' '}
                Ouro, +
                {CHEST_RARITY_REWARDS[dragonChestRarity(objective.chest.hoursAccumulated)].crystalsMin}–
                {CHEST_RARITY_REWARDS[dragonChestRarity(objective.chest.hoursAccumulated)].crystalsMax}{' '}
                Cristais e{' '}
                {CHEST_RARITY_REWARDS[dragonChestRarity(objective.chest.hoursAccumulated)].skinChancePct}
                % de chance de Skin (só visual). Quanto mais horas, mais raro o baú.
              </p>
            </div>
            <button
              type="button"
              disabled={objective.chest.hoursAccumulated < 1 || busyObjective !== null}
              onClick={async () => {
                if (busyObjective !== null) return;
                setBusyObjective('dragon_chest');
                setClaimError(null);
                try {
                  audioEngine.playChestOpen();
                  const ok = await onClaimDragonChest?.();
                  if (!ok) {
                    setClaimError(
                      'Não foi possível abrir o Baú do Dragão agora: o servidor pode estar acordando. Espere alguns segundos e tente de novo — o baú continua acumulando.'
                    );
                  }
                } finally {
                  setBusyObjective(null);
                }
              }}
              className="min-h-[44px] px-5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-45 text-[#160B02] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <RewardArt kind="bau" className="w-6 h-6" />
              {busyObjective === 'dragon_chest'
                ? 'Abrindo...'
                : objective.chest.hoursAccumulated < 1
                  ? 'Acumulando… volte em 1h'
                  : 'Abrir Baú do Dragão'}
            </button>
          </div>
        </section>

        {/* Daily / Weekly Tabs */}
        <div className="grid grid-cols-2 gap-2.5 max-w-md">
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('daily');
            }}
            className={`min-h-[44px] px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              tab === 'daily'
                ? 'bg-amber-500/18 border-amber-400 text-amber-100'
                : 'bg-[#262038] border-purple-500/25 text-slate-300 hover:border-purple-400/50'
            }`}
          >
            <Flame className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Diárias</span>
            {dailyClaimable > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-[#0B0812] text-[11px] font-mono-num font-extrabold leading-none">
                {dailyClaimable}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setTab('weekly');
            }}
            className={`min-h-[44px] px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              tab === 'weekly'
                ? 'bg-purple-500/22 border-purple-400 text-purple-100'
                : 'bg-[#262038] border-purple-500/25 text-slate-300 hover:border-purple-400/50'
            }`}
          >
            <Calendar className="w-4 h-4 text-purple-300 shrink-0" />
            <span>Semanais</span>
            {weeklyClaimable > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-[#0B0812] text-[11px] font-mono-num font-extrabold leading-none">
                {weeklyClaimable}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-400">
            {tab === 'daily'
              ? 'Renovam todos os dias à meia-noite. Ótimas para ouro e evolução rápida.'
              : 'Desafios de alto valor que renovam a cada semana ISO com grandes pacotes de cristais e XP.'}
          </p>
          {onOpenFreeDiamonds && (
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onOpenFreeDiamonds();
              }}
              className="min-h-[36px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RewardArt kind="cristal" className="w-5 h-5" />
              <span>Metas de Diamantes Gratuitos</span>
            </button>
          )}
        </div>

        <section className="rounded-2xl border border-purple-500/30 bg-[#262038] p-4 text-sm text-slate-300 space-y-1.5">
          <h2 className="font-display text-base font-bold text-amber-100">
            Como evoluir em Darkoria
          </h2>
          <p>
            <strong className="text-slate-100">Herói:</strong> jogue partidas — o XP vira nível
            automaticamente (Novato Nv.1 → Veterano Nv.10 → Mestre Nv.25 → Lendário Nv.40, até o
            Nv.60). Cada nível dá vida, dano, crítico e armadura; ponto de talento só até o Nv.18.
            Na tela Heróis dá para acelerar com ouro. Missões diárias dão XP da conta, não do herói.
          </p>
          <p>
            <strong className="text-slate-100">Dragão:</strong> só o dragão companheiro ativo ganha
            XP na batalha e evolui Filhote (Nv.1) → Jovem (Nv.11) → Adulto (Nv.21, libera montaria)
            → Ancestral (Nv.31) → Lendário (Nv.41). Treine em Meus Dragões com Essência Elemental.
            Ovo choca pelo ritual em dias na tela Dragões — encher a Energia Elemental sozinha não choca.
          </p>
          <p>
            <strong className="text-slate-100">Onde caem os itens de evolução:</strong> elites
            (brilho azul) sempre derrubam material; mini-chefes e chefes derrubam Pedra Rúnica,
            Núcleo de Chefe, Fragmentos Ancestrais e fragmentos/núcleos de ritual dos dragões.
            Baús da Campanha dão ouro, XP e cura.
          </p>
        </section>

        {claimError && (
          <p className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
            {claimError}
          </p>
        )}

        <div className="space-y-3.5">
          {activeMissions.map((mission) => {
            const pct = Math.min(100, (mission.progress / Math.max(1, mission.target)) * 100);
            const ready = !mission.claimed && mission.progress >= mission.target;

            return (
              <div
                key={mission.id}
                className={`rounded-2xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  ready
                    ? 'bg-[#1A152C] border-amber-400/70'
                    : 'bg-[#262038] border-purple-500/20'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-slate-50">
                      {mission.title}
                    </h2>
                    <span className="font-mono-num text-xs font-semibold text-slate-300">
                      {mission.progress}/{mission.target}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 mt-1">{mission.description}</p>

                  <div className="mt-3 h-2 w-full rounded-full bg-black/65 overflow-hidden">
                    <div
                      className={`darkoria-shimmer-bar h-full transition-all duration-300 ${
                        mission.claimed
                          ? 'bg-emerald-500'
                          : ready
                            ? 'bg-amber-400'
                            : tab === 'weekly'
                              ? 'bg-sky-400'
                              : 'bg-purple-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Recompensa com arte pintada de cada prêmio (foto do
                      dono, 2026-12-28: antes era só texto colorido). */}
                  <div
                    data-mission-rewards=""
                    className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-bold"
                  >
                    <span className="flex items-center gap-1.5 text-amber-200 font-mono-num">
                      <RewardArt kind="ouro" className="w-7 h-7" />
                      +{mission.rewardCoins} moedas
                    </span>
                    <span className="flex items-center gap-1.5 text-sky-200 font-mono-num">
                      <RewardArt kind="cristal" className="w-7 h-7" />
                      +{mission.rewardCrystals} cristais
                    </span>
                    <span className="flex items-center gap-1.5 text-purple-200 font-mono-num">
                      <RewardArt kind="pergaminho" className="w-7 h-7" />
                      +{mission.rewardAccountXp} XP
                    </span>
                    {(mission.rewardEssence ?? 0) > 0 && (
                      <span className="flex items-center gap-1.5 text-emerald-200 font-mono-num">
                        <RewardArt kind="pocao" className="w-7 h-7" />
                        +{mission.rewardEssence} Essência
                      </span>
                    )}
                    {(mission.rewardFragments ?? 0) > 0 && (
                      <span className="flex items-center gap-1.5 text-teal-200 font-mono-num">
                        <RewardArt kind="ovo" className="w-7 h-7" />
                        +{mission.rewardFragments} Frag. Ancestral
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {mission.claimed ? (
                    <div className="min-h-[44px] px-4 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Resgatado</span>
                    </div>
                  ) : ready ? (
                    <button
                      type="button"
                      disabled={busyMissionId !== null}
                      onClick={async () => {
                        if (busyMissionId !== null) return;
                        setBusyMissionId(mission.id);
                        setClaimError(null);
                        try {
                          audioEngine.playChestOpen();
                          const ok =
                            tab === 'daily'
                              ? await onClaimMission(mission.id)
                              : await onClaimWeeklyMission(mission.id);
                          if (!ok) {
                            setClaimError(
                              'Não foi possível resgatar agora: o servidor não respondeu (ele pode estar acordando). Espere alguns segundos e toque em Resgatar de novo — sua missão continua concluída.'
                            );
                          }
                        } finally {
                          setBusyMissionId(null);
                        }
                      }}
                      className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <RewardArt kind="bau" className="w-6 h-6" />
                      <span>{busyMissionId === mission.id ? 'Resgatando...' : 'Resgatar'}</span>
                    </button>
                  ) : (
                    <div className="min-h-[44px] px-4 rounded-xl bg-[#1A1529] border border-white/10 text-slate-400 text-xs font-medium flex items-center justify-center whitespace-nowrap">
                      Em andamento
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
