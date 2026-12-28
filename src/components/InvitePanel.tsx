import { useState } from 'react';
import { Coins, Copy, Gem, Share2, X } from 'lucide-react';
import {
  INVITER_COINS,
  INVITER_CRYSTALS,
  INVITER_DAILY_CAP,
  SHARE_DAILY_COINS,
  WELCOME_COINS,
  WELCOME_CRYSTALS,
  canClaimShareReward,
  inviteLinkFor,
  loadReferralState,
  referralCodeFor,
  registerShare,
  saveReferralState,
  shareTextFor,
} from '../services/referral';
import { PaintedMenuBanner } from './PaintedMenuBanner';

interface InvitePanelProps {
  playerId: string;
  onClose: () => void;
  /** Credita recompensa no perfil (ouro/cristais). */
  onGrantReward: (coins: number, crystals: number) => void;
}

export function InvitePanel({ playerId, onClose, onGrantReward }: InvitePanelProps) {
  const [state, setState] = useState(() => loadReferralState());
  const [feedback, setFeedback] = useState<string | null>(null);
  const code = referralCodeFor(playerId);
  const link = inviteLinkFor(playerId);
  const dailyAvailable = canClaimShareReward(state);

  const finishShare = (via: 'share' | 'copy') => {
    const result = registerShare(state);
    setState(result.state);
    saveReferralState(result.state);
    if (result.coins > 0) {
      onGrantReward(result.coins, 0);
      setFeedback(
        via === 'share'
          ? `Compartilhado! Você ganhou ${result.coins} de ouro hoje. 🐉`
          : `Link copiado! Você ganhou ${result.coins} de ouro hoje. 🐉`,
      );
    } else {
      setFeedback('Compartilhado! A recompensa de hoje já foi resgatada — volte amanhã.');
    }
  };

  const handleShare = async () => {
    const text = shareTextFor(playerId);
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({ title: 'DARKORIA', text, url: link });
        finishShare('share');
        return;
      } catch (err) {
        // usuário cancelou o compartilhamento: sem recompensa
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    await handleCopy();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      finishShare('copy');
    } catch {
      setFeedback(`Copie seu link: ${link}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Convide e ganhe">
      <div className="darkoria-modal-card w-full max-w-[26rem] rounded-xl border border-amber-500/40 bg-[#14101f] p-5 text-amber-50 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="font-display text-lg font-extrabold tracking-wide">Convide e ganhe</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-md p-1 text-amber-200/80 hover:text-amber-100">
            <X size={20} />
          </button>
        </div>

        <PaintedMenuBanner image="/assets/images/lobby_kael.webp" title="Convide e ganhe" subtitle="Traga amigos para Darkoria e ganhem juntos" accentColor="#F59E0B" className="mb-3" />
        <p className="text-sm text-amber-100/85">
          Compartilhe o DARKORIA com amigos. Quem entra pelo seu link ganha bônus de
          boas-vindas, e você ganha ouro todo dia que compartilhar.
        </p>

        <div className="mt-4 rounded-lg bg-black/40 p-3 text-center">
          <div className="text-[11px] uppercase tracking-widest text-amber-200/70">Seu código</div>
          <div className="font-display text-xl font-extrabold tracking-widest">{code}</div>
          <div className="mt-1 break-all text-xs text-amber-100/70">{link}</div>
        </div>

        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <Coins size={16} className="text-amber-300" />
            Compartilhar hoje: <strong>{SHARE_DAILY_COINS} de ouro</strong>
            {dailyAvailable ? ' (disponível)' : ' (já resgatado hoje)'}
          </li>
          <li className="flex items-center gap-2">
            <Gem size={16} className="text-cyan-300" />
            Amigo novo pelo seu link ganha {WELCOME_COINS} de ouro + {WELCOME_CRYSTALS} cristais
          </li>
          <li className="text-amber-100/70">
            Compartilhamentos feitos: {state.totalShares}. Quando um amigo novo cria
            conta verificada pelo seu link, você ganha {INVITER_COINS} de ouro +{' '}
            {INVITER_CRYSTALS} cristais (validado no servidor, até {INVITER_DAILY_CAP}{' '}
            convites premiados por dia). Entre logado para ativar seu código.
          </li>
        </ul>

        {feedback && (
          <p className="mt-3 rounded-lg bg-emerald-500/15 p-2 text-center text-sm text-emerald-200" role="status">
            {feedback}
          </p>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md bg-gradient-to-b from-amber-300 to-amber-500 px-4 font-display font-extrabold text-[#1c1003]"
          >
            <Share2 size={18} /> Compartilhar o jogo
          </button>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copiar link de convite"
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-amber-500/50 px-3 text-amber-100"
          >
            <Copy size={18} /> Copiar
          </button>
        </div>
      </div>
    </div>
  );
}
