import { CheckCircle2, Crown, Lock, Shield, Sparkles, X } from 'lucide-react';
import {
  SEASON2_CONTENT_SUMMARY,
  SEASON2_LOCK_MESSAGE,
  type Season2UnlockEvaluation,
} from '../data/season2Progression';
import { audioEngine } from '../services/audio';

interface Season2LockModalProps {
  open: boolean;
  access: Season2UnlockEvaluation;
  onClose: () => void;
  onContinueSeason1: () => void;
}

export function Season2LockModal({
  open,
  access,
  onClose,
  onContinueSeason1,
}: Season2LockModalProps) {
  if (!open) return null;

  const remainingChapters = access.missingChapterLabels;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/82 p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Segunda Temporada bloqueada"
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl border border-amber-500/45 bg-[#0E0B18] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-amber-500/25 bg-[#151024]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl border border-amber-400/50 bg-amber-500/15 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-widest text-sky-300 flex items-center gap-1">
                <Crown className="w-3.5 h-3.5" />
                <span>Segunda Temporada · O Despertar dos Céus</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-amber-100 leading-snug mt-0.5">
                {SEASON2_LOCK_MESSAGE}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onClose();
            }}
            className="min-w-[36px] min-h-[36px] rounded-lg border border-zinc-700 bg-zinc-900/90 hover:bg-zinc-800 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Main Campaign Progress */}
          <div className="rounded-xl border border-amber-500/30 bg-[#141022] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-bold text-amber-200 uppercase tracking-wide">
                Progresso da Campanha Principal (T1)
              </span>
              <span className="font-mono-num font-bold text-amber-100">
                {access.completedStageCount} / {access.totalRequiredStages} ({access.progressPct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-black/60 border border-amber-500/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-600 via-amber-400 to-sky-400 transition-all duration-300"
                style={{ width: `${access.progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] pt-1">
              <span className="text-slate-300 flex items-center gap-1.5">
                {access.azrakDefeated ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                )}
                Batalha final contra Azrak (cap7_s4)
              </span>
              <span
                className={`font-bold ${
                  access.azrakDefeated ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {access.azrakDefeated ? 'Derrotado' : 'Pendente'}
              </span>
            </div>
          </div>

          {/* Missing Objectives */}
          <div className="rounded-xl border border-purple-500/25 bg-[#0B0914] p-4 space-y-2">
            <div className="text-xs font-display font-bold text-slate-200 uppercase tracking-wide">
              Objetivos Obrigatórios Pendentes
            </div>
            {remainingChapters.length === 0 && access.azrakDefeated ? (
              <p className="text-xs text-emerald-300">
                Todos os objetivos foram cumpridos! Valide sua conexão para confirmar o desbloqueio.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs text-slate-300">
                {remainingChapters.map((label) => (
                  <li key={label} className="flex items-start gap-2">
                    <span className="mt-1 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                    <span>{label}</span>
                  </li>
                ))}
                {!access.azrakDefeated && (
                  <li className="flex items-start gap-2 text-rose-200">
                    <span className="mt-1 w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                    <span>Derrotar Azrak no capítulo final (cap7_s4)</span>
                  </li>
                )}
              </ul>
            )}
          </div>

          {/* Parallel Season 2 Preview */}
          <div className="rounded-xl border border-sky-500/25 bg-[#0F1524] p-4 space-y-2">
            <div className="text-xs font-display font-bold text-sky-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-300" />
              <span>Conteúdo paralelo que será liberado na Temporada 2</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-200">
              <div className="rounded-lg bg-black/30 border border-sky-500/20 px-2.5 py-2">
                <div className="font-mono-num font-bold text-sky-200">
                  {SEASON2_CONTENT_SUMMARY.territoriesCount} territórios
                </div>
                <div className="text-[10px] text-slate-400">Novo continente 4×4</div>
              </div>
              <div className="rounded-lg bg-black/30 border border-sky-500/20 px-2.5 py-2">
                <div className="font-mono-num font-bold text-sky-200">
                  {SEASON2_CONTENT_SUMMARY.uniqueMonstersCount} monstros inéditos
                </div>
                <div className="text-[10px] text-slate-400">3× mais que a base da T1</div>
              </div>
              <div className="rounded-lg bg-black/30 border border-sky-500/20 px-2.5 py-2">
                <div className="font-mono-num font-bold text-sky-200">
                  {SEASON2_CONTENT_SUMMARY.sideStagesCount} fases secundárias
                </div>
                <div className="text-[10px] text-slate-400">3× mais missões paralelas</div>
              </div>
              <div className="rounded-lg bg-black/30 border border-sky-500/20 px-2.5 py-2">
                <div className="font-mono-num font-bold text-sky-200">
                  {SEASON2_CONTENT_SUMMARY.territorialBossesCount} novos chefes
                </div>
                <div className="text-[10px] text-slate-400">
                  {SEASON2_CONTENT_SUMMARY.newCharactersCount} novos personagens
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-100/90 flex items-start gap-2">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              A Temporada 2 não depende de nível, data ou tempo de jogo. Ao concluir a Primeira
              Temporada, seus heróis, equipamentos, dragões, inventário e toda a T1 permanecem
              preservados.
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onContinueSeason1();
              }}
              className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm tracking-wide cursor-pointer"
            >
              Continuar Primeira Temporada
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onClose();
              }}
              className="min-h-[46px] px-4 rounded-xl bg-[#181326] hover:bg-[#231B36] border border-purple-500/30 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
