import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Crown,
  Flame,
  ScrollText,
  Shield,
  Sparkles,
} from 'lucide-react';
import { DRAGON_EGG_MAP, DRAGON_EGGS } from '../data/dragons';
import { audioEngine } from '../services/audio';
import { JournalEntry, PlayerProfile } from '../types/game';

interface AdventureJournalScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
}

type CategoryFilter = 'all' | JournalEntry['category'];

const CATEGORY_META: Record<
  JournalEntry['category'],
  { label: string; colorClass: string }
> = {
  historia: { label: 'Lenda', colorClass: 'text-amber-300' },
  pista: { label: 'Pista', colorClass: 'text-sky-300' },
  masmorra: { label: 'Masmorra', colorClass: 'text-purple-300' },
  guardiao: { label: 'Guardião', colorClass: 'text-rose-300' },
  ovo: { label: 'Ovo Ancestral', colorClass: 'text-amber-200' },
  dragao: { label: 'Dragão', colorClass: 'text-emerald-300' },
};

function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdventureJournalScreen({
  profile,
  onBack,
}: AdventureJournalScreenProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');

  const entries = profile.campaign.journal.filter((entry) =>
    filter === 'all' ? true : entry.category === filter
  );

  const totalCluesFound = DRAGON_EGGS.reduce(
    (sum, def) =>
      sum +
      (profile.campaign.eggs[def.id].status !== 'not_found'
        ? 3
        : profile.campaign.eggs[def.id].cluesFound.length),
    0
  );
  const eggsFound = DRAGON_EGGS.filter(
    (def) => profile.campaign.eggs[def.id].status !== 'not_found'
  ).length;
  const dragonsHatched = DRAGON_EGGS.filter(
    (def) => profile.campaign.dragons[def.id].unlocked
  ).length;

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      <header className="border-b border-amber-500/25 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/60 cursor-pointer shrink-0"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-amber-200 truncate">
                Diário de Aventuras
              </h1>
              <p className="text-xs text-slate-400 truncate">
                Registro automático de pistas, masmorras secretas, ovos recuperados e dragões despertos
              </p>
            </div>
          </div>
          <BookOpen className="w-5 h-5 text-amber-400 shrink-0" />
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Progress Summary Row */}
        <section className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
            <div className="text-[11px] text-slate-400">Pistas Decifradas</div>
            <div className="font-mono-num text-xl font-bold text-sky-300 mt-0.5">
              {totalCluesFound} / 15
            </div>
          </div>
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
            <div className="text-[11px] text-slate-400">Ovos Recuperados</div>
            <div className="font-mono-num text-xl font-bold text-amber-300 mt-0.5">
              {eggsFound} / 5
            </div>
          </div>
          <div className="rounded-xl bg-[#120F1D] border border-purple-500/25 p-3.5">
            <div className="text-[11px] text-slate-400">Dragões Despertos</div>
            <div className="font-mono-num text-xl font-bold text-emerald-300 mt-0.5">
              {dragonsHatched} / 5
            </div>
          </div>
        </section>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#120F1D] border border-purple-500/25 rounded-xl">
          {(
            ['all', 'historia', 'pista', 'masmorra', 'guardiao', 'ovo', 'dragao'] as CategoryFilter[]
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setFilter(cat);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filter === cat
                  ? 'bg-amber-500 text-[#0B0812]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {cat === 'all' ? 'Todos' : CATEGORY_META[cat].label}
            </button>
          ))}
        </div>

        {/* Chronicle Entries */}
        <section className="space-y-3">
          {entries.length === 0 ? (
            <div className="rounded-2xl bg-[#120F1D] border border-purple-500/20 p-8 text-center text-sm text-slate-400">
              Nenhum registro nesta categoria ainda. Explore as regiões no Mapa do Mundo para registrar novas descobertas.
            </div>
          ) : (
            entries.map((entry) => {
              const meta = CATEGORY_META[entry.category];
              const eggDef = entry.eggId ? DRAGON_EGG_MAP[entry.eggId] : null;
              const EntryIcon =
                entry.category === 'pista'
                  ? Compass
                  : entry.category === 'masmorra'
                    ? Shield
                    : entry.category === 'guardiao'
                      ? Crown
                      : entry.category === 'ovo'
                        ? Sparkles
                        : entry.category === 'dragao'
                          ? Flame
                          : ScrollText;

              return (
                <article
                  key={entry.id}
                  className="rounded-2xl bg-[#120F1D] border border-purple-500/25 p-4 flex items-start gap-3.5"
                >
                  <div
                    className="w-10 h-10 rounded-xl bg-[#1A152B] border border-amber-500/30 flex items-center justify-center shrink-0"
                    style={
                      eggDef
                        ? { borderColor: `${eggDef.primaryColor}88`, color: eggDef.glowColor }
                        : undefined
                    }
                  >
                    <EntryIcon className="w-5 h-5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className={`font-bold uppercase tracking-wider ${meta.colorClass}`}>
                        {meta.label}
                        {eggDef ? ` · ${eggDef.regionName}` : ''}
                      </span>
                      <span className="font-mono-num text-slate-500">
                        {formatDate(entry.timestamp)}
                      </span>
                    </div>
                    <h2 className="font-display text-base font-bold text-amber-100 mt-1">
                      {entry.title}
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed mt-1">
                      {entry.text}
                    </p>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}
