import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Gem,
  Gift,
  Lock,
  Palette,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
} from 'lucide-react';
import { RewardArt } from './RewardArt';
import {
  BATTLE_PASS_BONUS_XP_PER_LEVEL,
  BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS,
  BATTLE_PASS_DRAGON_MILESTONES,
  BATTLE_PASS_HERO_MILESTONES,
  BATTLE_PASS_MAX_LEVEL,
  BATTLE_PASS_PREMIUM_COST_CRYSTALS,
  BATTLE_PASS_PREMIUM_XP_BONUS,
  BATTLE_PASS_SEASON_TITLE,
  BATTLE_PASS_TIERS,
  BattlePassReward,
  EndgameDragonChestReward,
  getBattlePassCurrentXpRequirement,
  getClaimableBattlePassCount,
  getPendingBonusChestsCount,
  getSeasonCountdownText,
  normalizeBattlePassState,
} from '../data/battlePass';
import { RARITY_META } from '../data/equipment';
import { audioEngine } from '../services/audio';
import { PlayerProfile, PremiumCategoryId } from '../types/game';
import type { DiamondMarketSectionTab } from './DiamondMarketModal';
import { PaintedMenuBanner } from './PaintedMenuBanner';
import { HERO_MAP } from '../data/heroes';

interface BattlePassScreenProps {
  profile: PlayerProfile;
  onActivatePremium: () => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onBuyLevel: () => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onClaimReward: (
    level: number,
    track: 'free' | 'premium'
  ) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onClaimBonusChest?: () =>
    | Promise<{ ok: boolean; message: string; reward?: EndgameDragonChestReward }>
    | { ok: boolean; message: string; reward?: EndgameDragonChestReward };
  onClaimAll: () => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onOpenDiamondMarket?: (section?: DiamondMarketSectionTab, category?: PremiumCategoryId) => void;
  onGoToDragons: () => void;
  onOpenSkins?: () => void;
  onBack: () => void;
}

const DRAGON_PORTRAIT: Record<string, string> = {
  ignar: '/assets/images/dragon_ignar_portrait_1795603070292.webp',
  glacius: '/assets/images/dragon_glacius_portrait_1795603071075.webp',
  noxar: '/assets/images/dragon_noxar_portrait_1795603071299.webp',
  sylvara: '/assets/images/dragon_sylvara_portrait_1795603070911.webp',
  aetherion: '/assets/images/dragon_aetherion_portrait_1795603071622.webp',
};

export function BattlePassScreen({
  profile,
  onActivatePremium,
  onBuyLevel,
  onClaimReward,
  onClaimBonusChest,
  onClaimAll,
  onOpenDiamondMarket,
  onGoToDragons,
  onOpenSkins,
  onBack,
}: BattlePassScreenProps) {
  const bp = useMemo(() => normalizeBattlePassState(profile.battlePass), [profile.battlePass]);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [latestChestReward, setLatestChestReward] = useState<EndgameDragonChestReward | null>(null);
  const [busy, setBusy] = useState(false);

  const isBonusMode = bp.level >= BATTLE_PASS_MAX_LEVEL;
  const bonusLevel = bp.bonusLevel ?? 0;
  const claimedBonusLevels = bp.claimedBonusLevels ?? 0;
  const pendingBonusChests = getPendingBonusChestsCount(bp);
  const xpReq = getBattlePassCurrentXpRequirement(bp);
  const xpPct = Math.min(100, Math.round((bp.xp / Math.max(1, xpReq)) * 100));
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
    const isHero = reward.kind === 'hero_unlock' || Boolean(reward.unlockHeroId);
    const isSkin =
      reward.kind === 'hero_skin' ||
      reward.kind === 'dragon_skin' ||
      Boolean(reward.heroSkinIds?.length || reward.dragonSkinIds?.length);

    return (
      <div
        className={`rounded-xl p-3.5 border flex flex-col justify-between gap-2.5 transition-all ${
          isClaimed
            ? 'bg-emerald-950/25 border-emerald-500/30 opacity-85'
            : canClaim
              ? 'bg-gradient-to-br from-amber-500/18 via-[#1A132B] to-[#262038] border-amber-400/70 shadow-[0_0_16px_rgba(245,158,11,0.18)]'
              : !unlockedByTrack
                ? 'bg-[#0F0B19]/90 border-purple-500/20'
                : 'bg-[#262038] border-purple-500/25'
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
              {isSkin
                ? 'Skin · só visual'
                : reward.kind === 'emote'
                  ? 'Emote'
                  : reward.kind === 'title'
                    ? 'Título'
                    : isDragon && reward.unlockHeroId
                      ? 'Dragão + Herói Épico'
                      : isDragon
                        ? 'Dragão Lendário'
                        : isHero
                          ? 'Desbloqueio de Herói'
                          : rarity.label}
            </span>
          </div>

          <div className="flex items-start gap-2">
            {isSkin ? (
              <Palette className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />
            ) : isDragon ? (
              <Flame className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            ) : isHero ? (
              <Shield className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            ) : (
              <RewardArt
                kind={
                  reward.kind === 'coins'
                    ? 'ouro'
                    : reward.kind === 'crystals'
                      ? 'cristal'
                      : reward.kind === 'chest'
                        ? 'bau'
                        : reward.kind === 'equipment'
                          ? 'espada'
                          : reward.kind === 'essence'
                            ? 'pocao'
                            : reward.kind === 'bag_item'
                              ? 'ampulheta'
                              : 'pergaminho'
                }
                className="w-10 h-10"
              />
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
              disabled={busy}
              onClick={async () => {
                if (busy) return;
                setBusy(true);
                try {
                  audioEngine.playChestOpen();
                  handleFeedback(await onClaimReward(level, track));
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full min-h-[34px] rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 disabled:opacity-45 text-[#0B0812] text-xs font-extrabold tracking-wide cursor-pointer disabled:cursor-not-allowed"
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
    <div className="min-h-dvh w-full bg-[#1B1729] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-amber-500/30 bg-gradient-to-b from-[#1A1128] to-[#201B31] px-4 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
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
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] uppercase tracking-widest text-amber-300 font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Passe de Batalha Sazonal</span>
                </span>
                <span className="text-slate-500 hidden sm:inline">·</span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <Clock className="w-3 h-3 shrink-0" />
                  {seasonCountdown}
                </span>
              </div>
              <h1 className="font-display text-base sm:text-xl md:text-2xl font-extrabold text-amber-100 leading-tight break-words">
                {BATTLE_PASS_SEASON_TITLE}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onOpenDiamondMarket?.('pacotes');
              }}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E2749] border border-sky-500/35 hover:border-sky-400 font-mono-num font-bold text-sky-200 cursor-pointer"
              title="Abrir Loja de Cristais"
            >
              <RewardArt kind="cristal" className="w-6 h-6" />
              <span data-hud-diamonds="">{profile.crystals.toLocaleString('pt-BR')}</span>
              <span>Cristais</span>
            </button>

            {onOpenDiamondMarket && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenDiamondMarket('vitrine', 'temporadas');
                }}
                className="min-h-[38px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                <span>Cosméticos Sazonais</span>
              </button>
            )}

            {onOpenSkins && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenSkins();
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/40 text-fuchsia-100 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Palette className="w-4 h-4 text-fuchsia-300" />
                <span>Skins</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onGoToDragons();
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#352E54] hover:bg-[#241C3D] border border-purple-500/35 text-purple-100 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Flame className="w-4 h-4 text-orange-400" />
              <span>Meus Dragões</span>
            </button>

            {claimableCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (busy) return;
                  setBusy(true);
                  try {
                    audioEngine.playChestOpen();
                    handleFeedback(await onClaimAll());
                  } finally {
                    setBusy(false);
                  }
                }}
                className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:brightness-110 disabled:opacity-45 text-[#07120E] font-display font-extrabold tracking-wide flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <Sparkles className="w-4 h-4" />
                <span>Resgatar Tudo ({claimableCount})</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <PaintedMenuBanner image="/assets/images/lobby_kael.webp" title="Passe Dracônico" subtitle="Cada nível mostra o prêmio exato — sem caixa de sorte, skin só visual" accentColor="#F59E0B" />
        {feedback && (
          <div
            role={feedback.ok ? 'status' : 'alert'}
            className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 text-xs sm:text-sm ${
              feedback.ok
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-100'
                : 'bg-red-950/60 border-red-500/40 text-red-100'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-300" />
              )}
              <span className="break-words">{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-bold text-slate-300 hover:text-white cursor-pointer shrink-0"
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
                  <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
                    <span className="font-display text-2xl sm:text-3xl font-black text-amber-200 font-mono-num">
                      Nível {bp.level}
                    </span>
                    <span className="text-xs text-slate-400 font-mono-num">
                      / {BATTLE_PASS_MAX_LEVEL}
                    </span>
                    {isBonusMode && (
                      <span className="px-2.5 py-0.5 rounded-md bg-gradient-to-r from-amber-500/25 to-orange-500/25 border border-amber-400/60 text-amber-200 text-xs font-display font-extrabold">
                        + Nível Bónus {bonusLevel}
                      </span>
                    )}
                    {bp.isPremium && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-bold">
                        +{Math.round(BATTLE_PASS_PREMIUM_XP_BONUS * 100)}% XP Dracônico
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right font-mono-num text-xs text-slate-300">
                  {isBonusMode
                    ? `${bp.xp} / ${BATTLE_PASS_BONUS_XP_PER_LEVEL} XP (Próximo Baú Dracônico)`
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
                {isBonusMode
                  ? 'Níveis Bónus Infinitos ativos! Cada barra de XP completa após o Nível 30 gera 1 Baú Dracônico de Endgame (Ouro, Essências Elementais, Pedras de Encantamento e chance de Fragmentos Ancestrais).'
                  : 'Sem trabalho extra: os contratos do Objetivo do dia (Missões) dão XP do Passe — cada ponto novo vale 2 XP, e 100 pontos liberam 1 skin de cada herói. Partidas e missões também dão XP.'}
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
                  disabled={busy || profile.crystals < BATTLE_PASS_PREMIUM_COST_CRYSTALS}
                  onClick={async () => {
                    if (busy) return;
                    setBusy(true);
                    try {
                      audioEngine.playChestOpen();
                      handleFeedback(await onActivatePremium());
                    } finally {
                      setBusy(false);
                    }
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
                  busy ||
                  bp.level >= BATTLE_PASS_MAX_LEVEL ||
                  profile.crystals < BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS
                }
                onClick={async () => {
                  if (busy) return;
                  setBusy(true);
                  try {
                    audioEngine.playUiClick();
                    handleFeedback(await onBuyLevel());
                  } finally {
                    setBusy(false);
                  }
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

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Sem dinheiro real: o Passe Dracônico é desbloqueado com{' '}
                {BATTLE_PASS_PREMIUM_COST_CRYSTALS} cristais ganhos jogando
                (a trilha grátis ajuda a juntar). Compra com dinheiro real
                ainda não existe — loja <strong>Em breve</strong>. Nada aqui
                é caixa de sorte: cada nível mostra exatamente o prêmio, e
                skin é só visual, nunca poder. No nível 30 premium vem o
                conjunto raro Soberano da Temporada 1, que não volta na
                próxima temporada.
              </p>
            </div>
          </div>
        </section>

        {/* Infinite Endgame Bonus Levels & Dragon Chest Section */}
        <section
          className={`rounded-2xl border p-5 space-y-4 ${
            isBonusMode
              ? 'border-amber-400/55 bg-gradient-to-r from-[#1F122B] via-[#271525] to-[#2B1910] shadow-[0_0_26px_rgba(245,158,11,0.16)]'
              : 'border-purple-500/25 bg-[#262038]'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {isBonusMode
                    ? `Nível 30 + Nível Bónus ${bonusLevel} · Endgame Infinito`
                    : 'Níveis Bónus Infinitos (Desbloqueia no Nível 30/30)'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <RewardArt kind="bau" className="animate-darkoria-alive-dragon w-16 h-16 sm:w-20 sm:h-20" alt="Baú Dracônico" />
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-amber-100">
                  Baú Dracônico de Endgame
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/40 border border-amber-500/30 px-2 py-1 text-[11px] font-bold text-amber-200"><RewardArt kind="ouro" className="w-6 h-6" /> Ouro 650–1.100</span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/40 border border-purple-500/30 px-2 py-1 text-[11px] font-bold text-purple-200"><RewardArt kind="pergaminho" className="w-6 h-6" /> Essências 55–95</span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/40 border border-sky-500/30 px-2 py-1 text-[11px] font-bold text-sky-200"><RewardArt kind="cristal" className="w-6 h-6" /> Pedras 2–4</span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/40 border border-emerald-500/30 px-2 py-1 text-[11px] font-bold text-emerald-200"><RewardArt kind="ovo" className="w-6 h-6" /> Fragmentos 2–5</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                Cada {BATTLE_PASS_BONUS_XP_PER_LEVEL} XP ganhos após o Nível 30 concedem 1 Baú
                Dracônico repetível contendo{' '}
                <strong className="text-amber-200">Ouro (650–1.100)</strong>,{' '}
                <strong className="text-purple-200">Essências Elementais (55–95)</strong>,{' '}
                <strong className="text-sky-200">Pedras de Encantamento (2–4)</strong> e{' '}
                <strong className="text-emerald-200">50% de chance de Fragmentos Ancestrais (2–5)</strong>,{' '}
                <strong className="text-sky-200">Cristais (3–6)</strong> e{' '}
                <strong className="text-fuchsia-200">7% de chance de Skin (só visual)</strong> pela raridade épica do baú.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <div className="rounded-xl bg-black/40 border border-amber-500/25 px-3.5 py-2 text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Baús Prontos / Abertos
                </div>
                <div className="font-mono-num text-base font-extrabold text-amber-200">
                  {pendingBonusChests} pronto(s){' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({claimedBonusLevels} abertos)
                  </span>
                </div>
              </div>

              {onClaimBonusChest && (
                <button
                  type="button"
                  disabled={busy || !isBonusMode || pendingBonusChests <= 0}
                  onClick={async () => {
                    if (busy) return;
                    setBusy(true);
                    try {
                      audioEngine.playChestOpen();
                      const res = await onClaimBonusChest();
                      handleFeedback(res);
                      if (res.ok && res.reward) {
                        setLatestChestReward(res.reward);
                      }
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-400 hover:brightness-110 disabled:opacity-45 text-[#0B0812] font-display font-extrabold text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <RewardArt kind="bau" className="w-7 h-7" />
                  <span>
                    {pendingBonusChests > 0
                      ? `Abrir Baú Dracônico (${pendingBonusChests})`
                      : isBonusMode
                        ? 'Encha a Barra de XP'
                        : 'Alcance o Nível 30'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {latestChestReward && (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-emerald-200">
                Baú Dracônico #{latestChestReward.bonusLevelIndex} Aberto:
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono-num font-bold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-200"><RewardArt kind="ouro" className="w-5 h-5" />
                  +{latestChestReward.coins} Ouro
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-500/20 text-purple-200"><RewardArt kind="pergaminho" className="w-5 h-5" />
                  +{latestChestReward.elementalEssence} Essências
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 text-sky-200"><RewardArt kind="cristal" className="w-5 h-5" />
                  +{latestChestReward.enchantStones} Pedra(s) Rúnica(s)
                </span>
                {latestChestReward.ancestralFragments > 0 && (
                  <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-200">
                    +{latestChestReward.ancestralFragments} Fragmentos Ancestrais
                  </span>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 5 Hero Unlock Milestones Summary */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-amber-200 flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-400" />
              <span>Marcos de Heróis — Desbloqueio dos 5 Heróis</span>
            </h2>
            <span className="text-xs text-slate-400">
              Theron (Épico) desbloqueia exclusivamente no Nv. 30 Premium ou por 1.500 Cristais
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {BATTLE_PASS_HERO_MILESTONES.map((hm) => {
              const owned = profile.unlockedHeroes.includes(hm.heroId);
              const isEpic = hm.heroId === 'theron';
              return (
                <div
                  key={hm.heroId}
                  className={isEpic ? 'rounded-xl p-[1.5px] darkoria-hero-epic-frame' : ''}
                >
                  <div
                    className={`h-full rounded-[11px] p-3 space-y-1.5 ${
                      isEpic
                        ? 'bg-[#19102B]'
                        : 'bg-[#262038] border'
                    }`}
                    style={!isEpic ? { borderColor: `${hm.accentColor}4D` } : undefined}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span
                        className="font-bold uppercase tracking-wider truncate"
                        style={{ color: hm.accentColor }}
                      >
                        {hm.rarityLabel}
                      </span>
                      <span
                        className={`font-bold shrink-0 ${
                          owned ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {owned ? 'Liberado' : 'Bloqueado'}
                      </span>
                    </div>
                    <img
                      src={HERO_MAP[hm.heroId].portraitUrl}
                      alt={hm.heroName}
                      draggable={false}
                      loading="lazy"
                      className="h-28 w-full rounded-lg object-cover object-[50%_22%] brightness-[1.1] saturate-[1.08] select-none"
                    />
                    <div className="font-display text-sm font-extrabold text-white">
                      {hm.heroName}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {hm.track === 'free' ? (
                        <span>
                          Trilha Gratuita: <strong className="text-sky-300">Nv. {hm.level}</strong>
                        </span>
                      ) : (
                        <span>
                          Passe Premium: <strong className="text-amber-300">Nv. {hm.level}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4 Dragon Unlock Milestones Summary */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-amber-200 flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-400" />
              <span>Caçada Dracônica — Exclusivos da Exploração</span>
            </h2>
            <span className="text-xs text-slate-400">
              Os 5 Ovos de Dragão só podem ser obtidos nos ninhos escondidos dos 49 mapas (7×7). O Passe concede apenas Pergaminhos de Rastreio e Aceleradores!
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
                  className="rounded-xl bg-[#262038] border p-3.5 space-y-2"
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
                  <img
                    src={DRAGON_PORTRAIT[m.dragonId]}
                    alt={m.dragonName}
                    draggable={false}
                    loading="lazy"
                    className="h-28 w-full rounded-lg object-cover object-[50%_35%] brightness-[1.1] saturate-[1.08] select-none"
                  />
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
                        ? 'bg-[#262038] border-purple-500/35'
                        : 'bg-[#201B31] border-white/10'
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
