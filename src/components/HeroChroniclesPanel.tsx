import { useEffect, useState } from 'react';
import { BookOpen, Check, ChevronDown, Lock, MapPin, Pause, Play, Square } from 'lucide-react';
import {
  chaptersForHero,
  completeChapter,
  HERO_CHRONICLE_HEROES,
  normalizeHeroChroniclesState,
  type HeroChronicleChapter,
} from '../data/heroChronicles';
import { readAloud, readAloudSupported, stopReadingAloud } from '../services/freeVoice';
import { playerRepository } from '../services/storage';
import type { PlayerProfile } from '../types/game';

/**
 * Diário das Crônicas — As Memórias dos Heróis.
 *
 * A história inteira fica nesta aba (textos aprovados pelo
 * administrador em 2026-12-29, em cima dos arcos que já existiam).
 * No mapa, só uma fala marcante aparece uma vez ao entrar na região;
 * aqui o jogador lê o capítulo todo ou ouve a narração com a voz do
 * aparelho. Abrir um capítulo descoberto marca como lido e destrava
 * o próximo — sem recompensa, sem economia, sem chave nova no save.
 */
export function HeroChroniclesPanel({
  profile,
  onUpdateProfile,
}: {
  profile: PlayerProfile;
  onUpdateProfile?: (nextProfile: PlayerProfile) => void;
}) {
  const state = normalizeHeroChroniclesState(
    profile.explorationJournal?.heroChronicles
  );
  const [heroId, setHeroId] =
    useState<HeroChronicleChapter['heroId']>('kael');
  const [openId, setOpenId] = useState<string | null>(null);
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

  const markRead = (chapter: HeroChronicleChapter) => {
    if (!profile.explorationJournal) return;
    const nextState = completeChapter(state, chapter);
    if (nextState === state) return;
    const nextProfile: PlayerProfile = {
      ...profile,
      explorationJournal: {
        ...profile.explorationJournal,
        heroChronicles: nextState,
      },
    };
    playerRepository.saveProfile(nextProfile);
    onUpdateProfile?.(nextProfile);
  };

  const toggleChapter = (chapter: HeroChronicleChapter, discovered: boolean) => {
    if (!discovered) return;
    if (openId === chapter.id) {
      setOpenId(null);
      return;
    }
    setOpenId(chapter.id);
    markRead(chapter);
  };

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

  const chapters = chaptersForHero(heroId);
  const readCount = chapters.filter((c) =>
    state.completedChapterIds.includes(c.id)
  ).length;

  return (
    <section className="space-y-4 max-w-2xl mx-auto w-full">
      <div className="rounded-2xl bg-[#120F1D] border border-amber-500/35 p-4 space-y-2">
        <h2 className="font-display text-lg font-bold text-amber-200 flex items-center gap-2">
          <BookOpen className="w-5 h-5" /> Crônicas de Darkoria — As Memórias dos Heróis
        </h2>
        <p className="text-sm text-slate-300">
          A história de cada herói em cinco capítulos, contada a partir do que
          você já viveu no jogo. Ao entrar numa região, uma fala marcante pode
          aparecer no mapa — o capítulo inteiro fica guardado aqui para ler ou
          ouvir quando quiser.
        </p>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="Herói das Crônicas">
        {HERO_CHRONICLE_HEROES.map(({ heroId: id, heroName }) => {
          const heroChapters = chaptersForHero(id);
          const heroRead = heroChapters.filter((c) =>
            state.completedChapterIds.includes(c.id)
          ).length;
          const hasNew = heroChapters.some(
            (c) =>
              state.discoveredChapterIds.includes(c.id) &&
              !state.completedChapterIds.includes(c.id)
          );
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={heroId === id}
              onClick={() => {
                setHeroId(id);
                setOpenId(null);
                stop();
              }}
              className={`relative flex-1 min-h-[44px] px-3 py-2 rounded-xl border text-sm font-display font-bold cursor-pointer ${
                heroId === id
                  ? 'bg-amber-500 border-amber-300 text-[#0B0812]'
                  : 'bg-[#151024] border-purple-500/30 text-slate-200'
              }`}
            >
              {heroName} · {heroRead}/5
              {hasNew && (
                <span className="absolute -top-1.5 -right-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white">
                  Novo
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-400">
        Progresso de {HERO_CHRONICLE_HEROES.find((h) => h.heroId === heroId)?.heroName}:{' '}
        {readCount} de 5 capítulos lidos
      </p>

      <div className="space-y-2">
        {chapters.map((chapter) => {
          const discovered = state.discoveredChapterIds.includes(chapter.id);
          const completed = state.completedChapterIds.includes(chapter.id);
          const isOpen = openId === chapter.id && discovered;
          const isPlaying = playingId === chapter.id;
          return (
            <div
              key={chapter.id}
              className="rounded-xl bg-[#151024] border border-purple-500/25 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => toggleChapter(chapter, discovered)}
                aria-expanded={isOpen}
                className="w-full min-h-[44px] p-3 flex items-start justify-between gap-3 text-left cursor-pointer"
              >
                <span>
                  <span className="block font-display text-sm font-bold text-slate-100">
                    {chapter.arcTitle}: {chapter.title}
                  </span>
                  <span className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5" /> Memória Antiga ·{' '}
                    {chapter.regionName}
                  </span>
                </span>
                <span className="shrink-0 flex items-center gap-1.5">
                  <span className="text-[11px] font-bold px-2 py-1 rounded-full border border-amber-500/40 text-amber-200 flex items-center gap-1">
                    {completed ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Lock className="w-3 h-3" />
                    )}
                    {completed ? 'Lido' : discovered ? 'Novo' : 'Bloqueado'}
                  </span>
                  {discovered && (
                    <ChevronDown
                      className={`w-4 h-4 text-slate-300 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  )}
                </span>
              </button>

              {isOpen ? (
                <div className="px-3 pb-3 space-y-3">
                  <p className="text-base text-slate-200 leading-relaxed">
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
                </div>
              ) : (
                !discovered && (
                  <p className="px-3 pb-3 text-xs text-slate-400">
                    Entre em {chapter.regionName} para ouvir a fala deste
                    capítulo e revelar a memória aqui.
                  </p>
                )
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
