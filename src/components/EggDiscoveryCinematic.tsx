import { useEffect, useState } from 'react';
import { Compass, HeartPulse, ShieldCheck, Sparkles, Swords } from 'lucide-react';
import { DRAGON_EGG_MAP } from '../data/dragons';
import { audioEngine } from '../services/audio';
import { DragonId } from '../types/game';
import { EggPedestalCanvas } from './EggPedestalCanvas';

interface EggDiscoveryCinematicProps {
  eggId: DragonId;
  serverVerified: boolean;
  isReplay?: boolean;
  ctaLabel?: string;
  onContinue: () => void;
}

export function EggDiscoveryCinematic({
  eggId,
  serverVerified,
  isReplay = false,
  ctaLabel = 'CONTINUAR CAÇADA',
  onContinue,
}: EggDiscoveryCinematicProps) {
  const def = DRAGON_EGG_MAP[eggId];
  const [phase, setPhase] = useState<'seal' | 'reveal'>('seal');
  const [pulseNonce, setPulseNonce] = useState(0);

  useEffect(() => {
    audioEngine.playEggDiscovered();
    const t = window.setTimeout(() => {
      setPhase('reveal');
      setPulseNonce((n) => n + 1);
      audioEngine.playEggHeartbeat(eggId, 20);
    }, 850);
    return () => window.clearTimeout(t);
  }, [eggId]);

  const handleHearHeartbeat = () => {
    audioEngine.playEggHeartbeat(eggId, 35);
    setPulseNonce((n) => n + 1);
  };

  return (
    <div className="fixed inset-0 z-[105] bg-black/94 flex items-center justify-center p-4 overflow-y-auto">
      <div
        className="animate-darkoria-modal-in darkoria-modal-card relative w-full max-w-lg rounded-2xl border-2 bg-[#0B0814] overflow-hidden shadow-2xl"
        style={{
          borderColor: def.primaryColor,
          boxShadow: `0 0 70px ${def.primaryColor}55`,
        }}
      >
        {/* Top Ambient Elemental Banner */}
        <div
          className="relative h-60 sm:h-64 w-full border-b border-white/10 overflow-hidden"
          style={{
            background: `radial-gradient(circle at 50% 45%, ${def.primaryColor}38 0%, #07050C 74%)`,
          }}
        >
          <EggPedestalCanvas
            dragonId={eggId}
            progressPct={phase === 'seal' ? 10 : 28}
            isIncubating={true}
            pulseNonce={pulseNonce}
            className="w-full h-full"
            onInteract={handleHearHeartbeat}
          />

          {/* Phase 1 Runic Seal Flash */}
          {phase === 'seal' && (
            <div className="pointer-events-none absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-2">
              <Sparkles
                className="w-10 h-10 animate-spin"
                style={{ color: def.glowColor, animationDuration: '2.6s' }}
              />
              <span className="font-display text-xs font-bold tracking-[0.26em] text-amber-200 uppercase">
                SELO ANCESTRAL ROMPIDO...
              </span>
            </div>
          )}

          <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#090710]/85 border border-amber-400/35 text-[10px] font-display font-bold tracking-[0.18em] text-amber-200 uppercase">
            {isReplay ? 'MEMÓRIA DE DESCOBERTA' : 'OVO LENDÁRIO DESCOBERTO'}
          </div>

          <button
            type="button"
            onClick={handleHearHeartbeat}
            className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-lg bg-[#120D20]/90 hover:bg-[#1E1634] border border-white/15 text-[11px] font-semibold text-amber-100 flex items-center gap-1.5 cursor-pointer"
          >
            <HeartPulse className="w-3.5 h-3.5 text-rose-400" />
            <span>Ouvir Batimentos</span>
          </button>
        </div>

        {/* Narrative & Provenance Details */}
        <div className="p-5 sm:p-6 text-center space-y-4">
          <div>
            <div
              className="text-[11px] font-bold uppercase tracking-[0.2em]"
              style={{ color: def.glowColor }}
            >
              Elemento {def.elementLabel} · Linhagem de {def.dragonName}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-amber-100 mt-1">
              {def.eggName}
            </h2>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {def.eggDescription}
          </p>

          <div className="grid grid-cols-2 gap-2.5 text-left">
            <div className="rounded-xl bg-[#130F21] border border-purple-500/25 px-3 py-2.5">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Compass className="w-3 h-3 text-amber-400" />
                Região de Origem
              </div>
              <div className="text-xs font-bold text-slate-100 mt-0.5 truncate">
                {def.regionName}
              </div>
            </div>
            <div className="rounded-xl bg-[#130F21] border border-purple-500/25 px-3 py-2.5">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Swords className="w-3 h-3 text-rose-400" />
                Guardião Derrotado
              </div>
              <div className="text-xs font-bold text-slate-100 mt-0.5 truncate">
                {def.guardianName}
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {serverVerified
                ? 'Validado via API Colyseus — vinculado à sua conta'
                : 'Registrado no Santuário Local (pronto para sincronização Colyseus)'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onContinue();
            }}
            className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-400 hover:brightness-110 active:scale-[0.98] transition-transform text-[#0B0812] font-display font-extrabold text-sm tracking-wider cursor-pointer shadow-[0_0_24px_rgba(245,158,11,0.35)]"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
