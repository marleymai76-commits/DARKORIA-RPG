import { useEffect, useState } from 'react';
import { ArrowRight, Crown, Flame, Sparkles, Swords, X } from 'lucide-react';
import {
  DRAGON_EGG_MAP,
  DRAGON_EVOLUTION_STAGES,
  getDragonEffectiveStats,
} from '../data/dragons';
import { audioEngine } from '../services/audio';
import { DragonEvolutionStage, DragonId } from '../types/game';
import { DragonStage3D } from './DragonStage3D';

export interface DragonEvolutionEvent {
  dragonId: DragonId;
  fromStage: DragonEvolutionStage;
  toStage: DragonEvolutionStage;
  oldLevel: number;
  newLevel: number;
}

interface DragonEvolutionModalProps {
  event: DragonEvolutionEvent;
  onClose: () => void;
}

export function DragonEvolutionModal({ event, onClose }: DragonEvolutionModalProps) {
  const [roarNonce, setRoarNonce] = useState(1);
  const def = DRAGON_EGG_MAP[event.dragonId];
  const fromInfo =
    DRAGON_EVOLUTION_STAGES.find((s) => s.stage === event.fromStage) ??
    DRAGON_EVOLUTION_STAGES[0];
  const toInfo =
    DRAGON_EVOLUTION_STAGES.find((s) => s.stage === event.toStage) ??
    DRAGON_EVOLUTION_STAGES[1];

  const oldStats = getDragonEffectiveStats(event.dragonId, event.oldLevel);
  const newStats = getDragonEffectiveStats(event.dragonId, event.newLevel);

  useEffect(() => {
    audioEngine.pushTemporaryTrack('dragon_evolution', 0.35);
    audioEngine.playDragonEvolution();
    const roarTimer = window.setTimeout(() => {
      audioEngine.playDragonElementalRoar(event.dragonId);
    }, 320);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(roarTimer);
      window.removeEventListener('keydown', onKeyDown);
      audioEngine.popTemporaryTrack(0.55);
    };
  }, [event.dragonId, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dragon-evolution-title"
    >
      <div
        className="relative w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-2xl border bg-[#110C1E] shadow-[0_0_60px_rgba(245,158,11,0.28)]"
        style={{
          borderColor: `${toInfo.badgeColor}99`,
          background: `radial-gradient(circle at 50% 0%, ${def.primaryColor}2b 0%, rgba(17,12,30,0.98) 52%)`,
        }}
      >
        <button
          type="button"
          onClick={() => {
            audioEngine.playUiClick();
            onClose();
          }}
          aria-label="Fechar janela de evolução"
          className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-xl bg-black/60 border border-white/15 text-slate-300 hover:text-white hover:border-amber-400/60 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Header */}
          <div className="text-center space-y-1.5 pt-1">
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[11px] font-display font-bold tracking-[0.16em] uppercase"
              style={{
                borderColor: `${toInfo.badgeColor}88`,
                backgroundColor: `${toInfo.badgeColor}1f`,
                color: toInfo.badgeColor,
              }}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Evolução Dracônica Alcançada</span>
            </div>
            <h2
              id="dragon-evolution-title"
              className="font-display text-2xl sm:text-3xl font-extrabold text-amber-100"
            >
              {def.dragonName} Ascendeu!
            </h2>
            <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-display font-bold">
              <span style={{ color: fromInfo.badgeColor }}>{fromInfo.label.toUpperCase()}</span>
              <ArrowRight className="w-4 h-4 text-amber-400" />
              <span style={{ color: toInfo.badgeColor }}>
                {toInfo.label.toUpperCase()} (NV. {event.newLevel})
              </span>
            </div>
          </div>

          {/* Live 3D Evolved Dragon Stage */}
          <div
            className="relative h-60 sm:h-64 w-full rounded-2xl border overflow-hidden bg-[#07050E]"
            style={{ borderColor: `${toInfo.badgeColor}55` }}
          >
            <DragonStage3D
              dragonId={event.dragonId}
              mode="showcase"
              evolutionStage={event.toStage}
              roarNonce={roarNonce}
            />
            <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px]">
              <span
                className="px-2.5 py-1 rounded-md bg-black/75 border font-display font-bold"
                style={{
                  borderColor: `${toInfo.badgeColor}66`,
                  color: toInfo.badgeColor,
                }}
              >
                Aura: {toInfo.auraLabel}
              </span>
              <span className="px-2 py-1 rounded-md bg-black/75 border border-white/10 text-amber-200 font-mono-num font-bold">
                Poder ×{toInfo.powerMultiplier.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Visual Transformation Summary */}
          <div className="rounded-xl bg-[#0B0815] border border-purple-500/25 p-3.5 text-center">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Transformação Física &amp; Elemental
            </div>
            <p className="text-xs sm:text-sm text-slate-200 mt-1 leading-relaxed">
              {toInfo.visualSummary}
            </p>
          </div>

          {/* Stat Progression Comparison */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#161026] border border-rose-500/25 p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5 text-rose-400" />
                <span>Ataque Dracônico</span>
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono-num font-bold">
                <span className="text-xs text-slate-400 line-through">{oldStats.attackDamage}</span>
                <ArrowRight className="w-3 h-3 text-emerald-400" />
                <span className="text-lg text-emerald-300">{newStats.attackDamage}</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#161026] border border-amber-500/25 p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Poder Elemental</span>
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono-num font-bold">
                <span className="text-xs text-slate-400 line-through">
                  {oldStats.elementalPower}
                </span>
                <ArrowRight className="w-3 h-3 text-emerald-400" />
                <span className="text-lg text-amber-200">{newStats.elementalPower}</span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                audioEngine.playDragonElementalRoar(event.dragonId);
                setRoarNonce((n) => n + 1);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#1A142B] hover:bg-[#261D3E] border border-amber-400/45 text-amber-200 font-display font-bold text-xs tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Flame className="w-4 h-4 text-amber-400" />
              <span>RUGIDO ELEMENTAL</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onClose();
              }}
              className="flex-1 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs tracking-wider cursor-pointer"
            >
              CONTINUAR NO SANTUÁRIO
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
