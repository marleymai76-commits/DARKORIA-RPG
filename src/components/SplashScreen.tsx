import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  Loader2,
  LogOut,
  MailWarning,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { HERO_MAP } from '../data/heroes';
import { getEquippedTitle } from '../data/progression';
import { audioEngine } from '../services/audio';
import { resendVerificationEmail } from '../services/firebaseLazy';
import { useIsAdminVerified } from '../hooks/useIsAdminVerified';
import { PlayerProfile } from '../types/game';
import { HeroAvatar } from './HeroAvatar';
import { HomeSceneBackdrop } from './HomeSceneBackdrop';
import { LoginAuthPanel } from './LoginModal';

interface SplashScreenProps {
  profile: PlayerProfile;
  firebaseUser: User | null;
  authReady: boolean;
  onEnter: () => void;
  onAuthenticated: (user: User, heroName?: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  authError?: string | null;
}

export function SplashScreen({
  profile,
  firebaseUser,
  authReady,
  onEnter,
  onAuthenticated,
  onSignOut,
  onRefreshVerification,
  authError = null,
}: SplashScreenProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const isAdmin = useIsAdminVerified(firebaseUser);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  const hero = HERO_MAP[profile.selectedHeroId];
  const equippedTitle = getEquippedTitle(profile);
  const displayName =
    profile.playerName && profile.playerName !== 'Caçador'
      ? profile.playerName
      : firebaseUser?.displayName || profile.playerName || 'Caçador';

  const handleSwitchAccount = async () => {
    audioEngine.playUiClick();
    setSwitchingAccount(true);
    try {
      await onSignOut();
    } finally {
      setSwitchingAccount(false);
    }
  };

  const handleResendVerification = async () => {
    if (!firebaseUser) return;
    audioEngine.playUiClick();
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      await resendVerificationEmail(firebaseUser);
      setVerifyFeedback('E-mail de confirmação reenviado! Verifique sua caixa de entrada.');
    } catch {
      setVerifyFeedback('Aguarde alguns instantes antes de solicitar outro e-mail.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    audioEngine.playUiClick();
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      const verified = await onRefreshVerification();
      setVerifyFeedback(
        verified
          ? 'E-mail confirmado! Cloud Save e Ranking Global ativados.'
          : 'Ainda não confirmado. Clique no link enviado para seu e-mail.'
      );
    } finally {
      setVerifyBusy(false);
    }
  };

  return (
    <div className="relative min-h-dvh w-full flex flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-[#06040B] px-4 py-8 sm:py-10">
      {/* Dark Fantasy Backdrop: Castle, 5 Gliding Dragon Silhouettes, Mist & Floating Embers */}
      <HomeSceneBackdrop />

      <div className="relative z-10 w-full max-w-md flex flex-col items-center my-auto">
        {/* Metallic Embossed DARKORIA Logo with Glint */}
        <header className="text-center mb-6 select-none">
          <div className="flex items-center justify-center gap-3 mb-1.5">
            <span className="w-10 sm:w-14 h-px bg-gradient-to-r from-transparent via-amber-400/80 to-amber-200" />
            <Sparkles className="w-3.5 h-3.5 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
            <span className="w-10 sm:w-14 h-px bg-gradient-to-l from-transparent via-amber-400/80 to-amber-200" />
          </div>

          <div className="relative inline-block overflow-hidden px-2">
            <h1 className="font-display darkoria-metallic-title text-5xl sm:text-6xl font-extrabold tracking-[0.16em] leading-none">
              DARKORIA
            </h1>
            <div
              className="animate-darkoria-logo-glint pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-amber-100/55 to-transparent mix-blend-screen"
              aria-hidden="true"
            />
          </div>

          <p className="mt-2 font-display text-[11px] sm:text-xs font-semibold tracking-[0.26em] text-amber-100/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
            A LENDA DOS CINCO DRAGÕES
          </p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-black/55 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
            Temporadas 1 e 2 liberadas · grátis no celular
          </p>
        </header>

        {/* Central Portal Card */}
        {!authReady ? (
          <div className="darkoria-panel w-full rounded-2xl border border-amber-400/45 p-8 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
            <p className="text-xs sm:text-sm text-slate-300">
              Conectando ao santuário de Darkoria...
            </p>
          </div>
        ) : firebaseUser ? (
          <div className="animate-darkoria-panel-in darkoria-panel w-full rounded-2xl border border-amber-400/55 p-6 text-center space-y-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <div className="flex flex-col items-center">
              <div className="relative">
                {firebaseUser.photoURL && !photoFailed ? (
                  <img
                    src={firebaseUser.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoFailed(true)}
                    className="w-20 h-20 rounded-2xl object-cover object-top border-2 border-amber-400/75 shadow-[0_8px_24px_rgba(0,0,0,0.65),0_0_24px_rgba(245,158,11,0.28)]"
                  />
                ) : (
                  <HeroAvatar
                    heroId={profile.selectedHeroId}
                    size="lg"
                    className="w-20 h-20 rounded-2xl border-2 border-amber-400/75"
                  />
                )}
                <span className="absolute -bottom-1.5 -right-1.5 px-2 py-0.5 rounded-md bg-[#120B22] border border-amber-400/70 font-mono-num text-[11px] font-bold text-amber-200">
                  Nv.{profile.accountLevel}
                </span>
              </div>

              <h2 className="mt-3 font-display text-xl sm:text-2xl font-bold text-amber-100">
                {displayName}
              </h2>
              <div className="mt-0.5 text-xs font-medium" style={{ color: equippedTitle.color }}>
                {equippedTitle.name} · {hero.name}
              </div>
              {firebaseUser.email && (
                <div className="mt-1 text-xs text-slate-400">{firebaseUser.email}</div>
              )}

              {firebaseUser.emailVerified ? (
                <div className="mt-2.5 flex flex-col items-center gap-1">
                  <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-semibold">
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Conta sincronizada na nuvem</span>
                  </div>
                  {isAdmin && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-amber-300 font-bold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Administrador de Darkoria</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-3 w-full rounded-xl bg-amber-950/50 border border-amber-400/40 p-3 text-left space-y-2">
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <MailWarning className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Confirme o link enviado ao seu e-mail para ativar o Cloud Save e o Ranking Global.
                    </span>
                  </div>
                  {verifyFeedback && (
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{verifyFeedback}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => void handleCheckVerified()}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Já verifiquei</span>
                    </button>
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => void handleResendVerification()}
                      className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/15 text-slate-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Reenviar e-mail
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Golden Primary CTA */}
            <button
              type="button"
              onClick={() => {
                audioEngine.playEpicStart();
                onEnter();
              }}
              className="darkoria-cta-play animate-darkoria-gold-pulse relative overflow-hidden w-full min-h-[54px] px-8 py-3.5 rounded-xl border-2 border-amber-200/80 bg-gradient-to-r from-[#991B1B] via-[#D97706] to-[#F59E0B] text-[#0A0710] font-display font-extrabold text-base sm:text-lg tracking-[0.14em] flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
            >
              <div
                className="pointer-events-none animate-darkoria-sheen absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                aria-hidden="true"
              />
              <Play className="relative z-10 w-5 h-5 fill-current shrink-0" />
              <span className="relative z-10">ENTRAR EM DARKORIA</span>
            </button>

            <div className="pt-1 border-t border-white/10 flex items-center justify-center">
              <button
                type="button"
                disabled={switchingAccount}
                onClick={() => void handleSwitchAccount()}
                className="text-xs text-slate-400 hover:text-amber-200 transition-colors inline-flex items-center gap-1.5 py-1 px-2 cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{switchingAccount ? 'Saindo...' : 'Trocar Conta'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="animate-darkoria-panel-in w-full">
            <LoginAuthPanel
              mode="splash"
              onAuthenticated={onAuthenticated}
              onContinueAsGuest={onEnter}
              initialError={authError}
            />
          </div>
        )}
      </div>
    </div>
  );
}
