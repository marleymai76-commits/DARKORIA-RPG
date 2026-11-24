import { ArrowLeft, Check, Clock, Lock, Play, Skull } from 'lucide-react';
import { BOSS_MAP } from '../data/enemies';
import { GAME_MODES, MAPS, MATCH_DURATION_OPTIONS } from '../data/maps';
import { audioEngine } from '../services/audio';
import { MapId, PlayerProfile } from '../types/game';

interface MapSelectScreenProps {
  profile: PlayerProfile;
  onSelectMap: (mapId: MapId) => void;
  onSelectDuration: (seconds: 120 | 180 | 300) => void;
  onStartHunt: () => void;
  onBack: () => void;
}

export function MapSelectScreen({
  profile,
  onSelectMap,
  onSelectDuration,
  onStartHunt,
  onBack,
}: MapSelectScreenProps) {
  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      <header className="border-b border-purple-500/20 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/50 cursor-pointer"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-amber-100">
                Modos e Mapas de Caçada
              </h1>
              <p className="text-xs text-slate-400">
                Escolha a arena sombria e a duração da partida
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onStartHunt();
            }}
            className="min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-display font-bold text-sm tracking-wider flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>INICIAR CAÇADA</span>
          </button>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        {/* Game Modes */}
        <section>
          <h2 className="font-display text-lg font-bold text-amber-200 mb-3">
            Modos de Jogo
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {GAME_MODES.map((mode) => (
              <div
                key={mode.id}
                className={`rounded-xl p-4 border flex flex-col justify-between ${
                  mode.available
                    ? 'bg-[#19132B] border-amber-400/65'
                    : 'bg-[#100D19] border-white/10 opacity-70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-slate-50">
                      {mode.name}
                    </span>
                    {mode.available ? (
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                    {mode.description}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-white/10 text-[11px]">
                  {mode.available ? (
                    <span className="text-emerald-400 font-semibold">
                      Disponível agora
                    </span>
                  ) : (
                    <span className="text-slate-400">{mode.plannedNote}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Match Duration Selector */}
        <section>
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-amber-200">
              Duração da Partida
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-3 max-w-xl">
            {MATCH_DURATION_OPTIONS.map((opt) => {
              const selected = profile.settings.matchDurationSec === opt.seconds;
              return (
                <button
                  key={opt.seconds}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onSelectDuration(opt.seconds);
                  }}
                  className={`min-h-[58px] rounded-xl p-3 border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1D1631] border-amber-400 text-amber-100'
                      : 'bg-[#131020] border-purple-500/25 text-slate-300 hover:border-purple-400/50'
                  }`}
                >
                  <div className="font-mono-num font-bold text-sm">{opt.label}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{opt.subtitle}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4 Dark Medieval Maps */}
        <section>
          <h2 className="font-display text-lg font-bold text-amber-200 mb-3">
            Arenas de Darkoria
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MAPS.map((map) => {
              const selected = profile.selectedMapId === map.id;
              const boss = BOSS_MAP[map.bossId];

              return (
                <button
                  key={map.id}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onSelectMap(map.id);
                  }}
                  className={`text-left rounded-2xl p-5 border transition-colors cursor-pointer flex flex-col justify-between ${
                    selected
                      ? 'bg-[#1B152E] border-amber-400/80'
                      : 'bg-[#131020] border-purple-500/20 hover:border-purple-400/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        {map.subtitle} · {map.difficulty}
                      </span>
                      <span className="font-mono-num text-amber-300 font-semibold">
                        ×{map.rewardMultiplier.toFixed(2)} Recompensas
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      <h3 className="font-display text-xl font-bold text-slate-50">
                        {map.name}
                      </h3>
                      {selected && (
                        <span className="text-xs font-semibold text-emerald-400 whitespace-nowrap">
                          Selecionado
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                      {map.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-red-300 font-semibold">
                      <Skull className="w-4 h-4 shrink-0" />
                      Chefe: {boss.name} ({boss.title})
                    </span>
                    <span
                      className="w-4 h-4 rounded-full border border-white/25"
                      style={{ backgroundColor: map.obstacleSecondary }}
                      aria-hidden="true"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
