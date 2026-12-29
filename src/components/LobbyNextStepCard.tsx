import { useMemo } from 'react';
import { Compass, Gift, Navigation2 } from 'lucide-react';
import type { PlayerProfile } from '../types/game';
import { buildNextStepGuide } from '../data/nextStepGuide';
import type { ExplorationDestination } from '../data/explorationJournal';
import { RewardArt } from './RewardArt';
import { audioEngine } from '../services/audio';

interface LobbyNextStepCardProps {
  profile: PlayerProfile;
  onNavigate: (screen: 'missions' | 'journal' | 'campaign') => void;
  onOpenExplorationPortal?: (destination: ExplorationDestination) => void;
}

/**
 * Cartão "próximo passo" fixo no lobby (Guia Visível): objetivo, recompensa
 * e botão de ação vistos sem abrir menu — o padrão dos concorrentes
 * (tracker no HUD) adaptado ao DARKORIA. Um toque no IR AGORA abre o
 * portal direto do dia (validado no App). Prêmio pronto vira selo que abre
 * Missões/Diário: o lobby nunca credita moeda (revisão de segurança).
 */
export function LobbyNextStepCard({
  profile,
  onNavigate,
  onOpenExplorationPortal,
}: LobbyNextStepCardProps) {
  const guide = useMemo(() => buildNextStepGuide(profile), [profile]);

  const runAction = () => {
    audioEngine.playUiClick();
    const action = guide.action;
    if (action.kind === 'portal') {
      if (onOpenExplorationPortal) {
        onOpenExplorationPortal(action.destination);
      } else {
        onNavigate('missions');
      }
      return;
    }
    if (action.kind === 'missions' || action.kind === 'journal' || action.kind === 'campaign') {
      onNavigate(action.kind);
    }
  };

  return (
    <section
      aria-label={`Próximo passo: ${guide.title}. ${guide.detail}`}
      className="lobby-next-step pointer-events-auto relative w-full min-w-0 overflow-hidden rounded-2xl border border-amber-300/45 bg-[#171126]/95 shadow-[0_10px_32px_rgba(0,0,0,0.55)]"
    >
      <div className="flex items-center gap-2 p-2 sm:p-2.5">
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-amber-400/35 to-amber-700/25 border border-amber-300/40">
          {guide.hasRewardWaiting ? (
            <Gift className="w-5 h-5 text-amber-200" />
          ) : (
            <Compass className="w-5 h-5 text-amber-200" />
          )}
          {guide.hasRewardWaiting && (
            <span
              aria-hidden="true"
              className="lobby-next-step-dot absolute -top-1 -right-1 h-3 w-3 rounded-full bg-red-500 border-2 border-[#171126]"
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[9px] font-extrabold uppercase tracking-[0.14em] text-amber-300">
            {guide.kicker}
          </p>
          <h2 className="truncate font-display text-[13px] sm:text-[15px] font-extrabold leading-tight text-amber-50">
            {guide.title}
          </h2>
          <p className="mt-0.5 hidden text-[11px] leading-snug text-slate-200 min-[640px]:line-clamp-1">
            {guide.detail}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <div
              className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-black/55 border border-white/10"
              role="progressbar"
              aria-valuenow={Math.round(guide.progressPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={guide.progressLabel}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, guide.progressPct))}%` }}
              />
            </div>
            <span className="shrink-0 text-[10px] font-bold text-amber-100">
              {guide.progressLabel}
            </span>
            {guide.reward && (guide.reward.coins > 0 || guide.reward.crystals > 0) && (
              <span className="flex shrink-0 items-center gap-1 text-[10.5px] font-extrabold text-amber-100">
                {guide.reward.coins > 0 && (
                  <>
                    <RewardArt kind="ouro" className="w-4 h-4" />
                    {guide.reward.coins}
                  </>
                )}
                {guide.reward.crystals > 0 && (
                  <>
                    <RewardArt kind="cristal" className="w-4 h-4" />
                    {guide.reward.crystals}
                  </>
                )}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={runAction}
          aria-label={`${guide.ctaLabel}: ${guide.title}`}
          className="lobby-next-step-cta darkoria-btn-press flex min-h-[48px] w-[76px] sm:w-[86px] shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 px-1 font-display text-[12px] font-extrabold text-[#1c1003] shadow-lg"
        >
          <Navigation2 className="w-4.5 h-4.5" />
          {guide.ctaLabel}
        </button>
      </div>
    </section>
  );
}
