import { useState } from 'react';
import { Play, Shield, Swords } from 'lucide-react';
import { SPLASH_BG_URL } from '../data/heroes';
import { audioEngine } from '../services/audio';

interface SplashScreenProps {
  onEnter: () => void;
}

export function SplashScreen({ onEnter }: SplashScreenProps) {
  const [bgFailed, setBgFailed] = useState(false);

  return (
    <div className="relative min-h-dvh w-full flex flex-col items-center justify-center overflow-hidden bg-[#08060D] px-5 py-10">
      {/* Generated Dark Fantasy Backdrop */}
      {!bgFailed && (
        <img
          src={SPLASH_BG_URL}
          alt="Ruínas sombrias de Darkoria"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
      )}

      {/* Measured contrast scrim */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(109,40,217,0.22), rgba(9,8,14,0.86) 72%, #07060B 100%)',
        }}
      />

      <div className="relative z-10 w-full max-w-xl text-center flex flex-col items-center">
        <div className="w-16 h-16 rounded-2xl bg-[#161124]/90 border border-amber-400/50 flex items-center justify-center shadow-[0_0_32px_rgba(245,158,11,0.3)] mb-6">
          <Swords className="w-8 h-8 text-amber-400" />
        </div>

        <h1 className="font-display text-5xl sm:text-7xl font-extrabold tracking-[0.14em] text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-400 to-amber-600 drop-shadow-[0_6px_20px_rgba(0,0,0,0.9)]">
          DARKORIA
        </h1>

        <p className="mt-3 text-sm sm:text-base text-slate-200/90 max-w-md leading-relaxed">
          Cace hordas de criaturas sombrias, evolua poderes em tempo real e enfrente chefes ancestrais nas terras amaldiçoadas.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-amber-200/80">
          <span>5 Heróis Únicos</span>
          <span aria-hidden="true">·</span>
          <span>10 Tipos de Monstros</span>
          <span aria-hidden="true">·</span>
          <span>3 Chefes Originais</span>
          <span aria-hidden="true">·</span>
          <span>Ação Top-Down</span>
        </div>

        <button
          type="button"
          onClick={() => {
            audioEngine.playUiClick();
            onEnter();
          }}
          className="mt-9 min-h-[54px] px-10 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-[#0B0812] font-display font-bold text-base sm:text-lg tracking-wider shadow-[0_0_28px_rgba(245,158,11,0.4)] transition-transform duration-150 active:scale-95 flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>ENTRAR EM DARKORIA</span>
        </button>

        <div className="mt-8 flex items-center gap-2 text-xs text-slate-400">
          <Shield className="w-3.5 h-3.5 text-purple-400" />
          <span>Modo Darkoria Hunt jogável · Progresso salvo localmente</span>
        </div>
      </div>
    </div>
  );
}
