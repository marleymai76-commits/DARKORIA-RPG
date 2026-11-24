import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Gem,
  Gift,
  Lock,
  ShieldCheck,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS,
  BATTLE_PASS_DRAGON_MILESTONES,
  BATTLE_PASS_MAX_LEVEL,
  BATTLE_PASS_PREMIUM_COST_CRYSTALS,
  BATTLE_PASS_PREMIUM_XP_BONUS,
  BATTLE_PASS_SEASON_TITLE,
  BATTLE_PASS_TIERS,
  BattlePassReward,
  getBattlePassXpForLevel,
  getClaimableBattlePassCount,
  getSeasonCountdownText,
  normalizeBattlePassState,
} from '../data/battlePass';
import { RARITY_META } from '../data/equipment';
import { audioEngine } from '../services/audio';
import { PlayerProfile } from '../types/game';

interface BattlePassScreenProps {
  profile: PlayerProfile;
  onActivatePremium: () => { ok: boolean; message: string };
  onBuyLevel: () => { ok: boolean; message: string };
  onClaimReward: (level: number, track: 'free' | 'premium') => { ok: boolean; message: string };
  onClaimAll: () => { ok: boolean; message: string };
  onGoToDragons: () => void;
  onBack: () => void;
}

export function BattlePassScreen({
  profile,
  onActivatePremium,
  onBuyLevel,
  onClaimReward,
  onClaimAll,
  onGoToDragons,
  onBack,
}: BattlePassScreenProps) {
  const bp = useMemo(() => normalizeBattlePassState(profile.battlePass), [profile.battlePass]);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const xpReq = getBattlePassXpForLevel(bp.level);
  const xpPct = bp.level >= BATTLE_PASS_MAX_LEVEL ? 100 : Math.min(100, Math.round((bp.xp / xpReq) * 100));
  const claimableCount = getClaimableBattlePassCount(bp);
  const seasonCountdown = getSeasonCountdownText();

  const freeSet = useMemo(() => new Set(bp.claimedFreeLevels), [bp.claimedFreeLevels]);
  const premSet = useMemo(() => new Set(bp.claimedPremiumLevels), [bp.claimedPremiumLevels]);

  const handleFeedback = (res: { ok: boolean; message: string }) => {
    setFeedback(res);
  };

  const renderRewardCell = (
    level: number,
    track: 'free' | 'premium',
    reward: BattlePassReward,
    isMilestone?: boolean
  ) => {
    const unlockedByLevel = bp.level >= level;
    const unlockedByTrack = track === 'free' || bp.isPremium;
    const isClaimed = track === 'free' ? freeSet.has(level) : premSet.has(level);
    const canClaim = unlockedByLevel && unlockedByTrack && !isClaimed;
    const rarity = RARITY_META[reward.rarity];
    const isDragon = reward.kind === 'dragon_unlock';

    return (
      <div
        className={`rounded-xl p-3.5 border flex flex-col justify-between gap-2.5 transition-all ${
          isClaimed
            ? 'bg-emerald-950/25 border-emerald-500/30 opacity-85'
            : canClaim
              ? 'bg-gradient-to-br from-amber-500/18 via-[#1A132B] to-[#120D1F] border-amber-400/70 shadow-[0_0_16px_rgba(245,158,11,0.18)]'
              : !unlockedByTrack
                ? 'bg-[#0F0B19]/90 border-purple-500/20'
                : 'bg-[#120D1F] border-purple-500/25'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span
              className={`font-bold uppercase tracking-wider ${
                track === 'premium' ? 'text-amber-300' : 'text-sky-300'
              }`}
            >
              {track === 'premium' ? 'Passe Dracônico' : 'Trilha Gratuita'}
            </span>
            <span className={`font-bold uppercase ${rarity.textClass}`}>
              {isDragon ? 'Dragão Lendário' : rarity.label}
            </span>
          </div>

          <div className="flex items-start gap-2">
            {isDragon ? (
              <Flame className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            ) : reward.kind === 'equipment' || reward.kind === 'chest' ? (
              <Swords className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
            ) : (
              <Gift className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div
                className={`font-display text-sm font-bold leading-snug ${
                  isMilestone ? 'text-amber-100' : 'text-slate-100'
                }`}
              >
                {reward.label}
              </div>
              {reward.subtitle && (
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {reward.subtitle}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pt-1 flex items-center justify-between gap-2">
          {isClaimed ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Resgatado</span>
            </span>
          ) : canClaim ? (
            <button
              type="button"
              onClick={() => {
                audioEngine.playChestOpen();
                handleFeedback(onClaimReward(level, track));
              }}
              className="w-full min-h-[34px] rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] text-xs font-extrabold tracking-wide cursor-pointer"
            >
              Resgatar
            </button>
          ) : !unlockedByTrack ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300/75">
              <Lock className="w-3.5 h-3.5" />
              <span>Requer Passe Dracônico</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Lock className="w-3.5 h-3.5" />
              <span>Alcance o Nível {level}</span>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-dvh w-full bg-[#09070F] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-amber-500/30 bg-gradient-to-b from-[#1A1128] to-[#0D0A16] px-4 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#19132B] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/60 cursor-pointer shrink-0"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-amber-300 font-bold">
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                <span>Passe de Batalha Sazonal</span>
                <span className="text-slate-500">·</span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <Clock className="w-3 h-3" />
                  {seasonCountdown}
                </span>
              </div>
              <h1 className="font-display text-lg sm:text-2xl font-extrabold text-amber-100 truncate">
                {BATTLE_PASS_SEASON_TITLE}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161124] border border-sky-500/30 font-mono-num font-bold text-sky-200">
              <Gem className="w-3.5 h-3.5 text-sky-400" />
              <span>{profile.crystals.toLocaleString('pt-BR')} Cristais</span>
            </div>

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onGoToDragons();
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#1A142D] hover:bg-[#241C3D] border border-purple-500/35 text-purple-100 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Flame className="w-4 h-4 text-orange-400" />
              <span>Meus Dragões</span>
            </button>

            {claimableCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playChestOpen();
                  handleFeedback(onClaimAll());
                }}
                className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:brightness-110 text-[#07120E] font-display font-extrabold tracking-wide flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Resgatar Tudo ({claimableCount})</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {feedback && (
          <div
            className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 text-xs sm:text-sm ${
              feedback.ok
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-100'
                : 'bg-red-950/60 border-red-500/40 text-red-100'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Top Progress & Premium Upgrade Banner */}
        <section className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#19112A] via-[#120D1E] to-[#1A0E1B] p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                    Progresso da Temporada
                  </span>
                  <div className="flex items-baseline gap-2.5 mt-0.5">
                    <span className="font-display text-2xl sm:text-3xl font-black text-amber-200 font-mono-num">
                      Nível {bp.level}
                    </span>
                    <span className="text-xs text-slate-400 font-mono-num">
                      / {BATTLE_PASS_MAX_LEVEL}
                    </span>
                    {bp.isPremium && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-bold">
                        +{Math.round(BATTLE_PASS_PREMIUM_XP_BONUS * 100)}% XP Dracônico
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right font-mono-num text-xs text-slate-300">
                  {bp.level >= BATTLE_PASS_MAX_LEVEL
                    ? 'Nível Máximo Alcançado'
                    : `${bp.xp} / ${xpReq} XP`}
                </div>
              </div>

              <div className="h-3 rounded-full bg-black/50 border border-amber-500/25 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-400 transition-all duration-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Ganhe XP do Passe automaticamente ao concluir partidas de Darkoria Hunt, Modo Sobrevivência, Expedições e ao resgatar Missões Diárias (+65 XP) e Semanais (+140 XP).
              </p>
            </div>

            <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-2.5">
              {bp.isPremium ? (
                <div className="rounded-xl bg-emerald-950/45 border border-emerald-500/40 p-3.5 flex items-center gap-3">
                  <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
                  <div>
                    <div className="font-display text-sm font-bold text-emerald-200">
                      Passe Dracônico Ativo
                    </div>
                    <div className="text-[11px] text-emerald-300/80">
                      Trilha Premium +25% XP e marcos dos Dragões 2, 3, 4 e 5 liberados.
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={profile.crystals < BATTLE_PASS_PREMIUM_COST_CRYSTALS}
                  onClick={() => {
                    audioEngine.playChestOpen();
                    handleFeedback(onActivatePremium());
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-400 hover:brightness-110 disabled:opacity-45 text-[#0B0812] font-display font-black text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Crown className="w-4 h-4 shrink-0" />
                  <span>
                    DESBLOQUEAR PASSE DRACÔNICO ({BATTLE_PASS_PREMIUM_COST_CRYSTALS} Cristais)
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={
                  bp.level >= BATTLE_PASS_MAX_LEVEL ||
                  profile.crystals < BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS
                }
                onClick={() => {
                  audioEngine.playUiClick();
                  handleFeedback(onBuyLevel());
                }}
                className="w-full min-h-[42px] px-4 rounded-xl bg-[#19132C] hover:bg-[#231B3D] disabled:opacity-45 border border-sky-400/35 text-sky-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowUpCircle className="w-4 h-4 text-sky-400" />
                <span>
                  {bp.level >= BATTLE_PASS_MAX_LEVEL
                    ? 'Nível Máximo Concluído'
                    : `Avançar +1 Nível (${BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS} Cristais)`}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* 4 Dragon Unlock Milestones Summary */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-amber-200 flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-400" />
              <span>Marcos Dracônicos — Desbloqueio dos Dragões 2 a 5</span>
            </h2>
            <span className="text-xs text-slate-400">
              Ao resgatar um Dragão no Passe, o Selo e o Ovo ficam prontos para incubar!
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {BATTLE_PASS_DRAGON_MILESTONES.map((m) => {
              const egg = profile.campaign.eggs[m.dragonId];
              const isHatched = egg?.status === 'hatched';
              const isFound = egg?.status === 'found';
              const premUnlocked = bp.claimedPremiumLevels.includes(m.premiumLevel);
              const freeUnlocked =
                m.freeLevel !== null && bp.claimedFreeLevels.includes(m.freeLevel);
              const obtained = isHatched || isFound || premUnlocked || freeUnlocked;

              return (
                <div
                  key={m.dragonId}
                  className="rounded-xl bg-[#120E20] border p-3.5 space-y-2"
                  style={{ borderColor: `${m.accentColor}4D` }}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase tracking-wider" style={{ color: m.accentColor }}>
                      {m.dragonNumber}º Dragão · {m.elementLabel}
                    </span>
                    {isHatched ? (
                      <span className="text-emerald-300 font-bold">Desperto</span>
                    ) : obtained ? (
                      <span className="text-amber-300 font-bold">Ovo Liberado</span>
                    ) : (
                      <span className="text-slate-400">Bloqueado</span>
                    )}
                  </div>
                  <div className="font-display text-base font-extrabold text-white">
                    {m.dragonName}
                  </div>
                  <div className="text-[11px] text-slate-300 space-y-0.5">
                    <div>
                      Passe Dracônico: <strong className="text-amber-300">Nível {m.premiumLevel}</strong>
                    </div>
                    <div>
                      Trilha Gratuita:{' '}
                      {m.freeLevel !== null ? (
                        <strong className="text-sky-300">Nível {m.freeLevel}</strong>
                      ) : (
                        <span className="text-slate-500">Exclusivo Premium ou Campanha</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 30 Tiers Dual Track */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-100">
              Trilha Completa (Níveis 1 a {BATTLE_PASS_MAX_LEVEL})
            </h2>
            <span className="text-xs text-slate-400">
              Nível atual: <strong className="text-amber-300 font-mono-num">{bp.level}</strong>
            </span>
          </div>

          <div className="space-y-2.5">
            {BATTLE_PASS_TIERS.map((tier) => {
              const reached = bp.level >= tier.level;
              return (
                <div
                  key={tier.level}
                  className={`rounded-2xl border p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch ${
                    tier.isMilestone
                      ? 'bg-gradient-to-r from-[#1A122B] via-[#150F24] to-[#1A122B] border-amber-500/45'
                      : reached
                        ? 'bg-[#120E20] border-purple-500/35'
                        : 'bg-[#0D0A16] border-white/10'
                  }`}
                >
                  {/* Level Badge */}
                  <div className="md:col-span-2 flex md:flex-col items-center justify-between md:justify-center gap-1 rounded-xl bg-black/35 border border-white/10 px-3 py-2.5 text-center">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      {tier.isMilestone ? 'Marco' : 'Nível'}
                    </span>
                    <span
                      className={`font-display text-xl sm:text-2xl font-black font-mono-num ${
                        reached ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      {tier.level}
                    </span>
                  </div>

                  {/* Free Reward */}
                  <div className="md:col-span-5">
                    {renderRewardCell(tier.level, 'free', tier.free, tier.isMilestone)}
                  </div>

                  {/* Premium Reward */}
                  <div className="md:col-span-5">
                    {renderRewardCell(tier.level, 'premium', tier.premium, tier.isMilestone)}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
