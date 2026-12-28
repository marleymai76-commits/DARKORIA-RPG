import { ArrowLeft, Check, Clock, Flame, Lock, Play, Skull } from 'lucide-react';
import { BOSS_MAP } from '../data/enemies';
import { GAME_MODES, MAPS, MATCH_DURATION_OPTIONS } from '../data/maps';
import { audioEngine } from '../services/audio';
import { MapId, PlayableArenaMode, PlayerProfile, ScreenId } from '../types/game';
import { PaintedMenuBanner } from './PaintedMenuBanner';

interface MapSelectScreenProps {
  profile: PlayerProfile;
  onSelectMap: (mapId: MapId) => void;
  onSelectGameMode: (mode: PlayableArenaMode) => void;
  onSelectDuration: (seconds: 120 | 180 | 300 | 600) => void;
  onNavigate: (screen: ScreenId) => void;
  onStartHunt: () => void;
  onBack: () => void;
}

export function MapSelectScreen({
  profile,
  onSelectMap,
  onSelectGameMode,
  onSelectDuration,
  onNavigate,
  onStartHunt,
  onBack,
}: MapSelectScreenProps) {
  const activeMode: PlayableArenaMode = profile.selectedGameMode ?? 'darkoria_hunt';
  const isSurvival = activeMode === 'survival';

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
                Escolha o modo de arena, o mapa sombrio e a duração da partida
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
            <span>{isSurvival ? 'INICIAR SURVIVAL' : 'INICIAR CAÇADA'}</span>
          </button>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        <PaintedMenuBanner image="/assets/images/darkoria_official_home_bg_1795430454058.webp" title="Escolha o campo de caça" subtitle="Reinos, perigos e tesouros esperando por você" accentColor="#38BDF8" />
        {/* Game Modes */}
        <section>
          <h2 className="font-display text-lg font-bold text-amber-200 mb-3">
            Modos de Jogo
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {GAME_MODES.map((mode) => {
              const isSelectedArena =
                (mode.id === 'darkoria_hunt' && activeMode === 'darkoria_hunt') ||
                (mode.id === 'survival' && activeMode === 'survival');

              const handleModeClick = () => {
                if (!mode.available) return;
                audioEngine.playUiClick();
                if (mode.id === 'darkoria_hunt' || mode.id === 'survival') {
                  onSelectGameMode(mode.id);
                } else if (mode.id === 'campaign_expedition') {
                  onNavigate('campaign');
                } else if (mode.id === 'multiplayer') {
                  onNavigate('multiplayer');
                }
              };

              if (!mode.available) {
                return (
                  <div
                    key={mode.id}
                    className="rounded-xl p-4 border border-amber-500/20 bg-[#100D18]/92 flex flex-col justify-between opacity-85"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm text-slate-200">
                          {mode.name}
                        </span>
                        <Lock className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                      </div>
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                        {mode.description}
                      </p>
                    </div>
                    <div className="mt-3 pt-2 border-t border-amber-500/15 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-300/85">
                        Em Breve • Próxima Temporada
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={handleModeClick}
                  className={`text-left rounded-xl p-4 border flex flex-col justify-between transition-all cursor-pointer ${
                    isSelectedArena
                      ? 'bg-gradient-to-b from-amber-500/20 to-[#19132B] border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.2)]'
                      : 'bg-[#141022] border-purple-500/30 hover:border-amber-400/60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-slate-50">
                        {mode.name}
                      </span>
                      {isSelectedArena ? (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : mode.id === 'survival' ? (
                        <Flame className="w-4 h-4 text-orange-400 shrink-0" />
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                      {mode.description}
                    </p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-white/10 text-[11px] flex items-center justify-between">
                    <span className="text-emerald-400 font-semibold">
                      {isSelectedArena ? 'Modo Ativo' : 'Disponível agora'}
                    </span>
                    {(mode.id === 'campaign_expedition' || mode.id === 'multiplayer') && (
                      <span className="text-amber-300 font-semibold">Abrir →</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Match Duration Selector */}
        <section>
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-amber-200">
              {isSurvival ? 'Modo Sobrevivência Infinita' : 'Duração da Partida'}
            </h2>
          </div>
          {isSurvival ? (
            <div className="rounded-xl border border-orange-400/40 bg-gradient-to-r from-orange-950/35 to-[#151024] p-4 max-w-2xl space-y-1.5">
              <div className="font-display text-sm font-bold text-amber-200 flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-400" />
                <span>Sem Limite de Tempo · Ondas Progressivas a Cada 60s</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                No modo Survival a partida continua até o herói cair. A cada 60 segundos uma nova onda eleva a força dos monstros e invoca mini-chefes e chefes, registrando seu recorde no Perfil e Ranking Global.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl">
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
          )}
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
