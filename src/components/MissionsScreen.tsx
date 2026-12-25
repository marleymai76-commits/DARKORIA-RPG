import { useState } from 'react';
import { ArrowLeft, Calendar, CheckCircle2, Coins, Flame, Gem, Gift } from 'lucide-react';
import { audioEngine } from '../services/audio';
import { PlayerProfile } from '../types/game';

interface MissionsScreenProps {
  profile: PlayerProfile;
  onClaimMission: (missionId: string) => Promise<boolean> | boolean;
  onClaimWeeklyMission: (missionId: string) => Promise<boolean> | boolean;
  onOpenFreeDiamonds?: () => void;
  onBack: () => void;
}

export function MissionsScreen({
  profile,
  onClaimMission,
  onClaimWeeklyMission,
  onOpenFreeDiamonds,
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

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      <header className="border-b border-purple-500/20 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/50 cursor-pointer"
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
              <Coins className="w-4 h-4 text-amber-400" />
              {profile.coins.toLocaleString('pt-BR')}
            </span>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onOpenFreeDiamonds?.();
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#161124] border border-sky-500/35 hover:border-sky-400 flex items-center gap-1.5 font-mono-num font-bold text-sky-200 cursor-pointer"
              title="Ver Metas e Diamantes Gratuitos"
            >
              <Gem className="w-4 h-4 text-sky-400" />
              <span data-hud-diamonds="">{profile.crystals.toLocaleString('pt-BR')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-4">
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
                : 'bg-[#120F1D] border-purple-500/25 text-slate-300 hover:border-purple-400/50'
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
                : 'bg-[#120F1D] border-purple-500/25 text-slate-300 hover:border-purple-400/50'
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
              <Gem className="w-3.5 h-3.5 text-sky-300" />
              <span>Metas de Diamantes Gratuitos</span>
            </button>
          )}
        </div>

        <section className="rounded-2xl border border-purple-500/30 bg-[#120F1D] p-4 text-sm text-slate-300 space-y-1.5">
          <h2 className="font-display text-base font-bold text-amber-100">
            Como evoluir em Darkoria
          </h2>
          <p>
            <strong className="text-slate-100">Herói:</strong> jogue partidas — o XP vira nível
            automaticamente (Novato → Veterano → Mestre → Lendário). Cada nível dá vida, dano,
            crítico, armadura e 1 ponto de talento. Na tela Heróis dá para acelerar com ouro.
          </p>
          <p>
            <strong className="text-slate-100">Dragão:</strong> leve-o para a batalha para ganhar
            XP e evoluir Filhote → Jovem → Adulto → Ancestral → Lendário. Treine atributos em
            Meus Dragões com Essência Elemental.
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
                    : 'bg-[#120F1D] border-purple-500/20'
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

                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="text-amber-300 font-mono-num">
                      +{mission.rewardCoins} moedas
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-sky-300 font-mono-num">
                      +{mission.rewardCrystals} cristais
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-purple-300 font-mono-num">
                      +{mission.rewardAccountXp} XP
                    </span>
                    {(mission.rewardEssence ?? 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-300 font-mono-num">
                          +{mission.rewardEssence} Essência
                        </span>
                      </>
                    )}
                    {(mission.rewardFragments ?? 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-teal-300 font-mono-num">
                          +{mission.rewardFragments} Frag. Ancestral
                        </span>
                      </>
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
                      <Gift className="w-4 h-4" />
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
