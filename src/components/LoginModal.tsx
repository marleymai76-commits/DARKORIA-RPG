import { FormEvent, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Shield,
  User as UserIcon,
  UserCheck,
  X,
} from 'lucide-react';
import { audioEngine } from '../services/audio';
import {
  getFirebaseAuthErrorMessage,
  registerWithEmail,
  resetPasswordWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../services/firebaseLazy';

export interface LoginAuthPanelProps {
  mode?: 'splash' | 'link';
  onAuthenticated: (user: User, heroName?: string) => Promise<void> | void;
  onContinueAsGuest?: () => void;
  onClose?: () => void;
  initialError?: string | null;
}

type AuthTab = 'login' | 'register';

function GoogleLogoSvg() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.07H12Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.74-2.46l-3.3-2.56c-.91.61-2.08.98-3.44.98-2.64 0-4.88-1.78-5.68-4.18l-3.41 2.63C4.58 19.72 8.02 22 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.32 13.78A5.99 5.99 0 0 1 6 12c0-.62.11-1.22.32-1.78L2.91 7.59A9.97 9.97 0 0 0 2 12c0 1.61.39 3.13 1.07 4.41l3.25-2.63Z"
      />
      <path
        fill="#4285F4"
        d="M12 6.04c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.74 2 12 2 8.02 2 4.58 4.28 2.91 7.59l3.41 2.63C7.12 7.82 9.36 6.04 12 6.04Z"
      />
    </svg>
  );
}

export function LoginAuthPanel({
  mode = 'splash',
  onAuthenticated,
  onContinueAsGuest,
  onClose,
  initialError = null,
}: LoginAuthPanelProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [heroName, setHeroName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyAction, setBusyAction] = useState<'google' | 'email' | 'reset' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isBusy = busyAction !== null;

  // Erro do retorno do Google pode chegar depois da montagem: mostrar sempre.
  useEffect(() => {
    if (initialError) setErrorMsg(initialError);
  }, [initialError]);

  const withTimeout = async <T,>(promise: Promise<T>): Promise<T> => {
    let timer: number | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(
        () => reject(new Error('O login demorou demais. Tente de novo ou jogue como convidado.')),
        20000
      );
    });
    try {
      return await Promise.race([promise, timeout]);
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  };

  const extractFirebaseErrorCode = (err: unknown): string | null => {
    if (typeof err === 'object' && err !== null && 'code' in err) {
      const code = String((err as { code?: unknown }).code ?? '').trim();
      return code || null;
    }
    return null;
  };

  const handleGoogleLogin = async () => {
    audioEngine.playUiClick();
    setErrorMsg(null);
    setErrorCode(null);
    setInfoMsg(null);
    setBusyAction('google');
    try {
      const user = await withTimeout(signInWithGoogle());
      if (!user) {
        setInfoMsg('Redirecionando para o login seguro do Google...');
        return;
      }
      await onAuthenticated(user);
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
      setErrorCode(extractFirebaseErrorCode(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmailSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    audioEngine.playUiClick();
    setErrorMsg(null);
    setErrorCode(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    const cleanHero = heroName.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Digite um e-mail válido para continuar.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('A senha deve conter no mínimo 6 caracteres.');
      return;
    }
    if (tab === 'register' && cleanHero.length < 2) {
      setErrorMsg('Escolha um Nome do Herói com pelo menos 2 caracteres.');
      return;
    }

    setBusyAction('email');
    try {
      const user =
        tab === 'login'
          ? await withTimeout(signInWithEmail(cleanEmail, password))
          : await withTimeout(registerWithEmail(cleanEmail, password, cleanHero));
      await onAuthenticated(user, tab === 'register' ? cleanHero : undefined);
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
      setErrorCode(extractFirebaseErrorCode(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handlePasswordReset = async () => {
    audioEngine.playUiClick();
    setErrorMsg(null);
    setErrorCode(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Informe seu e-mail no campo acima para receber o link de recuperação.');
      return;
    }

    setBusyAction('reset');
    try {
      await resetPasswordWithEmail(cleanEmail);
      setInfoMsg(`Link de recuperação enviado para ${cleanEmail}. Verifique sua caixa de entrada ou spam.`);
    } catch (err) {
      setErrorMsg(getFirebaseAuthErrorMessage(err));
      setErrorCode(extractFirebaseErrorCode(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="relative w-full overflow-hidden rounded-[1.75rem] border border-amber-300/45 bg-gradient-to-b from-[#17102a]/95 via-[#0d0919]/96 to-[#070510]/98 p-5 sm:p-7 text-left shadow-[0_30px_80px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(251,191,36,0.25),0_0_0_1px_rgba(0,0,0,0.6)] backdrop-blur-sm">
      {onClose && (
        <button
          type="button"
          onClick={() => {
            audioEngine.playUiClick();
            onClose();
          }}
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-lg bg-[#161026] border border-white/15 flex items-center justify-center text-slate-300 hover:text-white hover:border-amber-400/60 cursor-pointer"
          aria-label="Fechar janela de login"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/90 to-transparent" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-amber-200 bg-[#17102a] shadow-[0_0_12px_rgba(251,191,36,0.8)]" />
      <div className="text-center mb-5">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.34em] text-amber-300/80">
          {mode === 'link' ? 'Proteja sua lenda' : 'Ache o ovo · Crie seu dragão · Voe montado nele'}
        </p>
        <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-[0.14em] text-amber-100 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          {mode === 'link' ? 'VINCULAR CONTA DE CAÇADOR' : 'PORTAL DE ENTRADA'}
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-[13px] text-slate-300/95 leading-relaxed">
          {mode === 'link'
            ? 'Conecte sua conta para proteger seus dragões, equipamentos e Passe de Batalha na nuvem.'
            : 'Entre com sua conta para sincronizar seu progresso na nuvem ou comece agora.'}
        </p>
      </div>

      {/* Primary Google CTA */}
      <button
        type="button"
        disabled={isBusy}
        onClick={() => void handleGoogleLogin()}
        className="darkoria-btn-press w-full min-h-[56px] px-5 rounded-2xl bg-gradient-to-b from-white to-amber-50 hover:from-amber-50 hover:to-white text-[#17102a] font-extrabold text-[15px] flex items-center justify-center gap-3 border border-amber-200/90 shadow-[0_10px_30px_rgba(0,0,0,0.55),0_0_24px_rgba(245,158,11,0.28)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {busyAction === 'google' ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <span className="w-7 h-7 rounded-full bg-white ring-1 ring-black/10 flex items-center justify-center shadow-sm">
            <GoogleLogoSvg />
          </span>
        )}
        <span>{busyAction === 'google' ? 'Conectando com Google...' : 'Continuar com Google'}</span>
      </button>


      {/* Erro/aviso do login sempre visível (inclusive Google) */}
      {errorMsg && (
        <div
          role="alert"
          className="mb-3 rounded-xl bg-red-950/70 border border-red-400/45 px-3 py-2.5 flex items-start gap-2 text-xs text-red-200"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-1">
            <span className="block">{errorMsg}</span>
          </div>
        </div>
      )}

      {infoMsg && (
        <div
          role="status"
          className="mb-3 rounded-xl bg-emerald-950/70 border border-emerald-400/45 px-3 py-2.5 flex items-start gap-2 text-xs text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>{infoMsg}</span>
        </div>
      )}

      {/* E-mail/senha ainda não ativado no provedor: seção oculta até o lançamento. */}
      {false && (<>
      {/* Subtle Divider */}
      <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
        <span className="flex-1 h-px bg-amber-400/20" />
        <span>ou acesse com E-mail e Senha</span>
        <span className="flex-1 h-px bg-amber-400/20" />
      </div>

      {/* Auth Tabs: Entrar / Criar Conta */}
      <div
        role="tablist"
        aria-label="Modo de autenticação por e-mail"
        className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090612]/85 border border-purple-500/25 mb-3.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'login'}
          onClick={() => {
            audioEngine.playUiClick();
            setTab('login');
            setErrorMsg(null);
            setErrorCode(null);
            setInfoMsg(null);
          }}
          className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            tab === 'login'
              ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Entrar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'register'}
          onClick={() => {
            audioEngine.playUiClick();
            setTab('register');
            setErrorMsg(null);
            setErrorCode(null);
            setInfoMsg(null);
          }}
          className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            tab === 'register'
              ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Criar Conta
        </button>
      </div>

      {/* Email/Password Form */}
      <form onSubmit={(ev) => void handleEmailSubmit(ev)} className="space-y-3">
        {tab === 'register' && (
          <div>
            <label
              htmlFor="darkoria-auth-heroname"
              className="block text-[11px] font-semibold text-amber-200/90 mb-1"
            >
              Nome do Herói
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="darkoria-auth-heroname"
                type="text"
                value={heroName}
                maxLength={24}
                disabled={isBusy}
                onChange={(e) => setHeroName(e.target.value)}
                placeholder="Ex: Kael Sombrio"
                autoComplete="nickname"
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#090612]/90 border border-purple-400/30 focus:border-amber-400 focus:outline-none text-sm text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="darkoria-auth-email"
            className="block text-[11px] font-semibold text-amber-200/90 mb-1"
          >
            E-mail
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="darkoria-auth-email"
              type="email"
              value={email}
              disabled={isBusy}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cacador@darkoria.com"
              autoComplete="email"
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#090612]/90 border border-purple-400/30 focus:border-amber-400 focus:outline-none text-sm text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="darkoria-auth-password"
              className="block text-[11px] font-semibold text-amber-200/90"
            >
              Senha
            </label>
            {tab === 'login' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handlePasswordReset()}
                className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2 flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-3 h-3" />
                <span>{busyAction === 'reset' ? 'Enviando...' : 'Recuperar Senha'}</span>
              </button>
            )}
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="darkoria-auth-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              disabled={isBusy}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              className="w-full min-h-[42px] pl-9 pr-10 rounded-xl bg-[#090612]/90 border border-purple-400/30 focus:border-amber-400 focus:outline-none text-sm text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-amber-200 cursor-pointer"
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isBusy}
          className="darkoria-btn-press w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#2D1A4B] via-[#3F1F62] to-[#5B21B6] hover:brightness-115 border border-amber-400/50 text-amber-100 font-display font-bold text-xs sm:text-sm tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {busyAction === 'email' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <UserCheck className="w-4 h-4 text-amber-300" />
          )}
          <span>
            {busyAction === 'email'
              ? tab === 'login'
                ? 'Autenticando...'
                : 'Criando Conta...'
              : tab === 'login'
                ? 'ENTRAR COM E-MAIL'
                : 'CRIAR CONTA EM DARKORIA'}
          </span>
        </button>
      </form>

      </>)}
      <p className="mt-3 text-center text-[11px] text-slate-500">E-mail e senha em breve</p>

      {/* Secondary Guest Option (only on SplashScreen) */}
      {onContinueAsGuest && (
        <div className="mt-4 pt-3.5 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onContinueAsGuest();
            }}
            className="darkoria-btn-press w-full min-h-[50px] px-4 rounded-2xl bg-amber-400/[0.07] hover:bg-amber-400/[0.13] border border-amber-300/35 hover:border-amber-300/70 text-amber-100 text-sm font-bold tracking-wide cursor-pointer disabled:opacity-50"
          >
            Jogar como Convidado
          </button>
          <p className="flex items-start gap-1.5 text-[11px] text-slate-400 leading-snug">
            <Shield className="w-3.5 h-3.5 text-amber-400/80 shrink-0 mt-0.5" />
            <span>
              Modo Convidado usa apenas o save local. Vincular uma conta protege seu progresso na nuvem e libera o Ranking Global.
            </span>
          </p>
        </div>
      )}
      <p className="mt-4 text-center text-[11px] text-slate-500">
        Ao jogar, você concorda com os{' '}
        <a className="underline" href="https://site-darkoria.vercel.app/termos" target="_blank" rel="noreferrer">Termos</a>{' '}
        e a{' '}
        <a className="underline" href="https://site-darkoria.vercel.app/privacidade" target="_blank" rel="noreferrer">Privacidade</a>
        {' '}· Suporte no site oficial.
      </p>
    </div>
  );
}

interface LoginModalProps {
  open: boolean;
  onAuthenticated: (user: User, heroName?: string) => Promise<void> | void;
  onClose: () => void;
}

export function LoginModal({ open, onAuthenticated, onClose }: LoginModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/88 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Vincular conta ou fazer login em Darkoria"
    >
      <div className="animate-darkoria-modal-in darkoria-modal-card w-full max-w-md my-auto">
        <LoginAuthPanel mode="link" onAuthenticated={onAuthenticated} onClose={onClose} />
      </div>
    </div>
  );
}
