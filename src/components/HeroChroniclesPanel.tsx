import { useEffect, useState } from 'react';
import { BookOpen, Lock, MapPin, Pause, Play, Square } from 'lucide-react';
import {
  chaptersForHero,
  HERO_CHRONICLE_HEROES,
  normalizeHeroChroniclesState,
  type HeroChronicleChapter,
} from '../data/heroChronicles';
import { readAloud, readAloudSupported, stopReadingAloud } from '../services/freeVoice';
import type { PlayerProfile } from '../types/game';

/**
 * Diário das Crônicas — As Memórias dos Heróis.
 *
 * Enquanto o administrador não aprovar as histórias, cada capítulo
 * aparece honestamente como "Aguardando aprovação" — sem texto
 * inventado, sem narração falsa e sem recompensa. Quando um capítulo
 * for aprovado (status + texto no catálogo), o botão Ouvir lê o texto
 * aprovado com a voz do aparelho, com legenda na tela, pausar e parar.
 * Nada é carregado no início: a voz só começa com o toque do jogador.
 */
export function HeroChroniclesPanel({ profile }: { profile: PlayerProfile }) {
  const state = normalizeHeroChroniclesState(
    profile.explorationJournal?.heroChronicles
  );
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        stopReadingAloud();
        setPlayingId(null);
        setPaused(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopReadingAloud();
    };
  }, []);

  const play = (chapter: HeroChronicleChapter) => {
    if (!chapter.narrationText) return;
    const started = readAloud(chapter.narrationText, () => {
      setPlayingId(null);
      setPaused(false);
    });
    if (started) {
      setPlayingId(chapter.id);
      setPaused(false);
    }
  };

  const togglePause = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (paused) {
      window.speechSynthesis.resume();
      setPaused(false);
    } else {
      window.speechSynthesis.pause();
      setPaused(true);
    }
  };

  const stop = () => {
    stopReadingAloud();
    setPlayingId(null);
    setPaused(false);
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-[#120F1D] border border-amber-500/35 p-4 space-y-2">
        <h2 className="font-display text-lg font-bold text-amber-200 flex items-center gap-2">
          <BookOpen className="w-5 h-5" /> Crônicas de Darkoria — As Memórias dos Heróis
        </h2>
        <p className="text-sm text-slate-300">
          Cada herói guarda uma história em cinco capítulos, escondida nos pontos
          Memória Antiga pelo mundo. As histórias estão sendo escritas e só entram
          no jogo depois da aprovação do administrador — nada aqui é inventado.
        </p>
      </div>

      {HERO_CHRONICLE_HEROES.map(({ heroId, heroName }) => (
        <div
          key={heroId}
          className="rounded-2xl bg-[#120F1D] border border-purple-500/30 p-4 space-y-3"
        >
          <h3 className="font-display text-base font-bold text-amber-100">
            Crônicas de {heroName}
          </h3>
          <div className="space-y-2">
            {chaptersForHero(heroId).map((chapter) => {
              const discovered = state.discoveredChapterIds.includes(chapter.id);
              const completed = state.completedChapterIds.includes(chapter.id);
              const approved =
                chapter.status === 'aprovado' && Boolean(chapter.narrationText);
              const isPlaying = playingId === chapter.id;
              return (
                <div
                  key={chapter.id}
                  className="rounded-xl bg-[#151024] border border-purple-500/25 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-sm font-bold text-slate-100">
                        {chapter.arcTitle}
                      </p>
                      <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                        <MapPin className="w-3.5 h-3.5" /> Memória Antiga ·{' '}
                        {chapter.regionName}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] font-bold px-2 py-1 rounded-full border border-amber-500/40 text-amber-200 flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      {completed
                        ? 'Concluído'
                        : discovered
                          ? 'Descoberto'
                          : approved
                            ? 'Bloqueado'
                            : 'Aguardando aprovação'}
                    </span>
                  </div>

                  {approved && discovered ? (
                    <>
                      <p className="text-sm text-slate-200 leading-relaxed">
                        {chapter.narrationText}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {!isPlaying ? (
                          <button
                            type="button"
                            onClick={() => play(chapter)}
                            disabled={!readAloudSupported()}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-[#0B0812] text-xs font-display font-bold disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                          >
                            <Play className="w-4 h-4" /> Ouvir narração
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={togglePause}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-[#0B0812] text-xs font-display font-bold cursor-pointer flex items-center gap-1.5"
                            >
                              {paused ? (
                                <>
                                  <Play className="w-4 h-4" /> Continuar
                                </>
                              ) : (
                                <>
                                  <Pause className="w-4 h-4" /> Pausar
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={stop}
                              className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-500/50 text-amber-200 text-xs font-display font-bold cursor-pointer flex items-center gap-1.5"
                            >
                              <Square className="w-4 h-4" /> Pular / Parar
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400">
                      {approved
                        ? 'Encontre a Memória Antiga nesta região para revelar este capítulo.'
                        : 'História em preparação. Este capítulo só abre depois que o administrador aprovar o texto.'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
