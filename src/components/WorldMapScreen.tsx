import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Crown,
  Flame,
  Lock,
  Play,
  Shield,
  Sparkles,
} from 'lucide-react';
import { DRAGON_EGG_MAP, DRAGON_EGGS } from '../data/dragons';
import { BOSS_MAP } from '../data/enemies';
import {
  type ActiveSeasonalEventPayload,
  buildLocationsForSeasonalEvent,
  formatEventRemainingTime,
} from '../data/globalEventLocations';
import { MAP_LOOKUP } from '../data/maps';
import { audioEngine } from '../services/audio';
import { useGlobalSeasonalEvents } from '../services/globalEventsSync';
import { CampaignRegionId, DragonId, PlayerProfile, ScreenId, WorldBiomeId } from '../types/game';
import { SeasonalEventIcon } from './SeasonalEventIcon';

const DRAGON_REGION_BIOMES: Record<DragonId, WorldBiomeId[]> = {
  ignar: ['ignar_volcanic'],
  glacius: ['glacius_peaks'],
  sylvara: ['cursed_forest', 'ancient_ruins'],
  noxar: ['noxar_swamp'],
  aetherion: ['aetherion_sanctuary', 'bastilha_hub'],
};

interface WorldMapScreenProps {
  profile: PlayerProfile;
  onStartRegionExpedition: (regionId: CampaignRegionId) => void;
  onSelectSeasonalEvent?: (event: ActiveSeasonalEventPayload) => void;
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
}

export function WorldMapScreen({
  profile,
  onStartRegionExpedition,
  onSelectSeasonalEvent,
  onNavigate,
  onBack,
}: WorldMapScreenProps) {
  const [selectedDragonId, setSelectedDragonId] = useState<DragonId>('ignar');
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});
  const { activeEvents, serverNowMs } = useGlobalSeasonalEvents(profile.playerId);

  const eventsByDragonRegion = useMemo(() => {
    const map = new Map<DragonId, ActiveSeasonalEventPayload[]>();
    for (const def of DRAGON_EGGS) {
      const targetBiomes = new Set(DRAGON_REGION_BIOMES[def.id]);
      const matching = activeEvents.filter((ev) =>
        buildLocationsForSeasonalEvent(ev).some((loc) => targetBiomes.has(loc.biome))
      );
      map.set(def.id, matching);
    }
    return map;
  }, [activeEvents]);

  const selectedDef = DRAGON_EGG_MAP[selectedDragonId];
  const selectedEgg = profile.campaign.eggs[selectedDragonId];
  const selectedMap = MAP_LOOKUP[selectedDef.regionId];
  const selectedBoss = BOSS_MAP[selectedDef.exclusiveBossId];
  const selectedRegionEvents = eventsByDragonRegion.get(selectedDragonId) ?? [];

  const foundCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status !== 'not_found'
  ).length;

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      <header className="border-b border-amber-500/25 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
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
                Mapa do Mundo — Darkoria
              </h1>
              <p className="text-xs text-slate-400 truncate">
                Selecione uma das 5 regiões ancestrais para rastrear pistas e recuperar os ovos
              </p>
            </div>
          </div>

          <div className="text-xs font-mono-num font-bold text-amber-300 shrink-0">
            {foundCount}/5 Selos
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Dark Fantasy Cartographic Map */}
        <section className="lg:col-span-7 rounded-2xl border border-amber-500/30 bg-[#110D1B] p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-display font-bold text-amber-200 tracking-wide">
              CARTAS DO CONTINENTE SELADO
            </span>
            <span className="text-slate-400">Toque em um selo regional</span>
          </div>

          <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] rounded-xl border border-amber-500/25 overflow-hidden bg-[#0B0914]">
            {/* Stylized Dark Fantasy Continent Backdrop & Arcane Ley-Lines */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="mapVoidGlow" cx="50%" cy="48%" r="55%">
                  <stop offset="0%" stopColor="#3B1D5A" stopOpacity="0.45" />
                  <stop offset="60%" stopColor="#171127" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#08060F" stopOpacity="1" />
                </radialGradient>
                <radialGradient id="volcanoTint" cx="20%" cy="72%" r="25%">
                  <stop offset="0%" stopColor="#EF4444" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="iceTint" cx="24%" cy="24%" r="25%">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="forestTint" cx="76%" cy="68%" r="26%">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="lightTint" cx="78%" cy="24%" r="25%">
                  <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                </radialGradient>
              </defs>

              <rect x="0" y="0" width="100" height="100" fill="url(#mapVoidGlow)" />
              <rect x="0" y="0" width="100" height="100" fill="url(#volcanoTint)" />
              <rect x="0" y="0" width="100" height="100" fill="url(#iceTint)" />
              <rect x="0" y="0" width="100" height="100" fill="url(#forestTint)" />
              <rect x="0" y="0" width="100" height="100" fill="url(#lightTint)" />

              {/* Ancient landmass contour */}
              <path
                d="M12,32 Q22,12 48,16 Q76,10 89,26 Q93,50 86,74 Q66,89 44,84 Q18,90 11,68 Z"
                fill="#151024"
                fillOpacity="0.72"
                stroke="#D97706"
                strokeOpacity="0.28"
                strokeWidth="0.6"
              />

              {/* Subtle compass grid */}
              <circle
                cx="50"
                cy="48"
                r="34"
                fill="none"
                stroke="#A855F7"
                strokeOpacity="0.16"
                strokeDasharray="2 2"
                strokeWidth="0.4"
              />
              <circle
                cx="50"
                cy="48"
                r="16"
                fill="none"
                stroke="#F59E0B"
                strokeOpacity="0.22"
                strokeWidth="0.4"
              />

              {/* Ley-lines linking all 5 ancestral shrines to the central seal */}
              <line x1="20" y1="72" x2="50" y2="48" stroke="#EF4444" strokeOpacity="0.45" strokeWidth="0.65" strokeDasharray="2 1.5" />
              <line x1="24" y1="24" x2="50" y2="48" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="0.65" strokeDasharray="2 1.5" />
              <line x1="76" y1="68" x2="50" y2="48" stroke="#10B981" strokeOpacity="0.45" strokeWidth="0.65" strokeDasharray="2 1.5" />
              <line x1="78" y1="24" x2="50" y2="48" stroke="#F59E0B" strokeOpacity="0.45" strokeWidth="0.65" strokeDasharray="2 1.5" />
              <line x1="20" y1="72" x2="24" y2="24" stroke="#94A3B8" strokeOpacity="0.2" strokeWidth="0.4" />
              <line x1="78" y1="24" x2="76" y2="68" stroke="#94A3B8" strokeOpacity="0.2" strokeWidth="0.4" />
            </svg>

            {/* Interactive Regional Seal Nodes */}
            {DRAGON_EGGS.map((def) => {
              const egg = profile.campaign.eggs[def.id];
              const isSelected = def.id === selectedDragonId;
              const isRecovered = egg.status !== 'not_found';
              const regionEvents = eventsByDragonRegion.get(def.id) ?? [];

              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setSelectedDragonId(def.id);
                  }}
                  style={{
                    left: `${def.worldMapCoords.xPct}%`,
                    top: `${def.worldMapCoords.yPct}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center cursor-pointer focus:outline-none"
                >
                  <div
                    className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 flex items-center justify-center transition-transform duration-150 ${
                      isSelected ? 'scale-110' : 'hover:scale-105'
                    }`}
                    style={{
                      backgroundColor: '#110C1D',
                      borderColor: isSelected ? '#FDE68A' : def.primaryColor,
                      boxShadow: isSelected
                        ? `0 0 24px ${def.primaryColor}AA`
                        : `0 0 12px ${def.primaryColor}55`,
                    }}
                  >
                    {isRecovered ? (
                      <CheckCircle2
                        className="w-6 h-6"
                        style={{ color: def.glowColor }}
                      />
                    ) : (
                      <Flame className="w-6 h-6" style={{ color: def.primaryColor }} />
                    )}
                    <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-md bg-[#0A0812] border border-amber-500/40 font-mono-num text-[10px] font-bold text-amber-200">
                      {isRecovered ? '3/3' : `${egg.cluesFound.length}/3`}
                    </span>
                    {regionEvents.length > 0 && (
                      <span
                        className="absolute -bottom-2 -left-2 inline-flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-[#120B1F] border border-amber-400/75 shadow"
                        title={regionEvents.map((e) => e.name).join(' · ')}
                      >
                        <SeasonalEventIcon eventId={regionEvents[0].id} size={12} />
                        {regionEvents.length > 1 && (
                          <span className="text-[9px] font-mono-num font-bold text-amber-200 leading-none">
                            +{regionEvents.length - 1}
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  <span
                    className={`mt-1.5 px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-display font-bold whitespace-nowrap border ${
                      isSelected
                        ? 'bg-amber-500 text-[#0B0812] border-amber-200'
                        : 'bg-[#0B0914]/92 text-slate-100 border-purple-500/35'
                    }`}
                  >
                    {def.regionName}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Region Selector Strip */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
            {DRAGON_EGGS.map((def) => {
              const egg = profile.campaign.eggs[def.id];
              const active = def.id === selectedDragonId;
              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setSelectedDragonId(def.id);
                  }}
                  className={`rounded-xl px-2.5 py-2 border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#201836] border-amber-400/75'
                      : 'bg-[#141022] border-purple-500/20 hover:border-purple-400/45'
                  }`}
                >
                  <div
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: def.glowColor }}
                  >
                    {def.elementLabel}
                  </div>
                  <div className="text-xs font-semibold text-slate-100 truncate mt-0.5">
                    {def.dragonName}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {egg.status === 'hatched'
                      ? 'Chocado'
                      : egg.status === 'found'
                        ? 'Encontrado'
                        : 'Oculto'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Selected Region Dossier & Expedition Launch */}
        <section className="lg:col-span-5 rounded-2xl border border-amber-500/35 bg-[#120F1D] p-5 space-y-4">
          <div className="flex items-start gap-4">
            <div
              className="w-24 h-24 rounded-xl overflow-hidden border-2 shrink-0 bg-[#0A0812] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06),0_8px_18px_rgba(0,0,0,0.6)] relative flex items-center justify-center"
              style={{ borderColor: selectedDef.primaryColor }}
            >
              {!imgFailed[selectedDef.id] ? (
                <img
                  src={selectedDef.imageUrl}
                  alt={selectedDef.eggName}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImgFailed((prev) => ({ ...prev, [selectedDef.id]: true }))
                  }
                  className={`w-full h-full object-cover object-center ${
                    selectedEgg.status === 'not_found' ? 'opacity-65 saturate-50' : ''
                  }`}
                />
              ) : (
                <Sparkles className="w-8 h-8" style={{ color: selectedDef.primaryColor }} />
              )}
              {selectedEgg.status === 'not_found' && (
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                  <Lock className="w-5 h-5 text-amber-200" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: selectedDef.glowColor }}
              >
                Elemento: {selectedDef.elementLabel} · {selectedMap.difficulty}
              </div>
              <h2 className="font-display text-2xl font-bold text-amber-100 mt-0.5">
                {selectedDef.regionName}
              </h2>
              <div className="text-xs text-slate-300 mt-1">{selectedDef.eggName}</div>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">{selectedMap.description}</p>

          {selectedRegionEvents.length > 0 && (
            <div className="rounded-xl bg-[#161028] border border-amber-400/45 p-3 space-y-2">
              <div className="text-[11px] font-display font-bold uppercase tracking-wider text-amber-300">
                Eventos Mundiais Ativos nesta Região ({selectedRegionEvents.length})
              </div>
              <div className="space-y-1.5">
                {selectedRegionEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectSeasonalEvent?.(ev)}
                    className="w-full min-h-[42px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0D0A16] hover:bg-[#1E1633] border border-amber-500/35 text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <SeasonalEventIcon eventId={ev.id} size={18} className="shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-amber-100 truncate">{ev.name}</div>
                        <div className="text-[10px] text-emerald-300 font-mono-num">
                          {formatEventRemainingTime(ev.runtime.endsAtMs, serverNowMs)}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-amber-300 shrink-0">Detalhes →</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Expedition Progress Checklist */}
          <div className="rounded-xl bg-[#0D0A16] border border-purple-500/25 p-3.5 space-y-2.5 text-xs">
            <div className="font-display font-bold text-amber-200 tracking-wide">
              PROGRESSO DA EXPEDIÇÃO
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-amber-400" />
                Pistas Rúnicas Coletadas
              </span>
              <span className="font-mono-num font-bold text-amber-200">
                {selectedEgg.status !== 'not_found' ? 3 : selectedEgg.cluesFound.length} / 3
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-purple-400" />
                Masmorra Secreta
              </span>
              <span className="font-semibold text-slate-100 truncate max-w-[180px]">
                {selectedDef.secretDungeonName}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-rose-400" />
                Chefe Exclusivo
              </span>
              <span className="font-semibold text-rose-300">
                {selectedBoss.name} ({selectedBoss.title})
              </span>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <span className="text-slate-300">Status do Ovo</span>
              <span
                className={`font-bold ${
                  selectedEgg.status === 'hatched'
                    ? 'text-emerald-300'
                    : selectedEgg.status === 'found'
                      ? 'text-amber-300'
                      : 'text-slate-400'
                }`}
              >
                {selectedEgg.status === 'hatched'
                  ? 'Chocado (Dragão Ativo)'
                  : selectedEgg.status === 'found'
                    ? 'Encontrado (Pronto p/ Incubar)'
                    : 'Não Encontrado'}
              </span>
            </div>
          </div>

          {/* Clue Lore Preview */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Pistas da Região
            </div>
            {selectedDef.clues.map((clue) => {
              const discovered =
                selectedEgg.status !== 'not_found' ||
                selectedEgg.cluesFound.includes(clue.index);
              return (
                <div
                  key={clue.index}
                  className={`rounded-lg px-3 py-2 border text-xs ${
                    discovered
                      ? 'bg-[#19132B] border-amber-500/30 text-slate-200'
                      : 'bg-[#0E0B18] border-white/5 text-slate-500'
                  }`}
                >
                  <div className="font-semibold text-amber-200/90">
                    {discovered ? clue.title : `Pista ${clue.index + 1} — Ainda não decifrada`}
                  </div>
                  <div className="mt-0.5 leading-relaxed">
                    {discovered
                      ? clue.excerpt
                      : 'Explore a região durante a expedição para localizar esta estela rúnica.'}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onStartRegionExpedition(selectedDef.regionId);
              }}
              className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-red-700 via-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm tracking-wider shadow-[0_0_24px_rgba(245,158,11,0.3)] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>INICIAR EXPEDIÇÃO EM {selectedDef.regionName.toUpperCase()}</span>
            </button>

            {selectedEgg.status !== 'not_found' && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onNavigate(selectedEgg.status === 'hatched' ? 'dragons' : 'treasures');
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#1A152B] hover:bg-[#241D3B] border border-purple-500/35 text-amber-200 text-xs font-semibold cursor-pointer"
              >
                {selectedEgg.status === 'hatched'
                  ? `Ver ${selectedDef.dragonName} em Meus Dragões →`
                  : `Incubar ${selectedDef.eggName} em Tesouros Ancestrais →`}
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
