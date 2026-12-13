import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Compass,
  Film,
  Flame,
  Gem,
  HardDrive,
  HeartPulse,
  Lock,
  ScrollText,
  Server,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { DRAGON_EGG_MAP, DRAGON_EGGS } from '../data/dragons';
import { audioEngine } from '../services/audio';
import { dragonPersistenceService } from '../services/dragonPersistence';
import {
  CampaignRegionId,
  DragonId,
  DragonPersistenceStatus,
  PlayerProfile,
  ScreenId,
} from '../types/game';
import { DragonBirthCinematic } from './DragonBirthCinematic';
import { EggDiscoveryCinematic } from './EggDiscoveryCinematic';
import { EggPedestalCanvas } from './EggPedestalCanvas';

export interface EggIncubationSanctuaryProps {
  profile: PlayerProfile;
  onStartIncubation: (eggId: DragonId) => Promise<boolean | void> | void;
  onInfuseIncubation: (
    eggId: DragonId,
    mode: 'fragments' | 'essence' | 'coins'
  ) => Promise<boolean | void> | void;
  onClaimIncubationMission: (eggId: DragonId, missionId: string) => Promise<boolean | void> | void;
  onHatchEgg: (eggId: DragonId) => Promise<boolean | void> | void;
  onEquipDragon?: (dragonId: DragonId) => void;
  onExploreRegion: (regionId: CampaignRegionId) => void;
  onNavigate: (screen: ScreenId) => void;
  initialEggId?: DragonId;
}

function getCrackStageInfo(progressPct: number, status: 'not_found' | 'found' | 'hatched') {
  if (status === 'not_found') {
    return { label: 'Relíquia Adormecida', hint: 'Explore a região para revelar este ovo.' };
  }
  if (status === 'hatched') {
    return { label: 'Dragão Desperto', hint: 'A casca se rompeu e o dragão ancestral nasceu.' };
  }
  if (progressPct >= 100) {
    return { label: 'Pronto para Nascer!', hint: 'Energia elemental máxima atingida — inicie o nascimento!' };
  }
  if (progressPct >= 72) {
    return { label: 'Casca Trincada', hint: 'Fissuras luminosas percorrem o ovo e o filhote se agita.' };
  }
  if (progressPct >= 45) {
    return { label: 'Batimentos Fortes', hint: 'Movimentos internos e batimentos rítmicos ecoam na câmara.' };
  }
  if (progressPct >= 22) {
    return { label: 'Fissuras Iniciais', hint: 'As primeiras rachaduras brilham com energia elemental.' };
  }
  return { label: 'Casca Intacta', hint: 'Canalize fragmentos, essência ou complete missões de incubação.' };
}

export function EggIncubationSanctuary({
  profile,
  onStartIncubation,
  onInfuseIncubation,
  onClaimIncubationMission,
  onHatchEgg,
  onEquipDragon,
  onExploreRegion,
  onNavigate,
  initialEggId = 'ignar',
}: EggIncubationSanctuaryProps) {
  const [selectedId, setSelectedId] = useState<DragonId>(initialEggId);
  const [pulseNonce, setPulseNonce] = useState(0);
  const [heartbeatHint, setHeartbeatHint] = useState<string | null>(null);
  const [replayDiscoveryId, setReplayDiscoveryId] = useState<DragonId | null>(null);
  const [hatchingDragonId, setHatchingDragonId] = useState<DragonId | null>(null);
  const [isBirthReplay, setIsBirthReplay] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [persistenceState, setPersistenceState] = useState<{
    status: DragonPersistenceStatus;
    storageEngine: string;
  }>(() => dragonPersistenceService.getLastStatus());

  useEffect(() => {
    let active = true;
    void dragonPersistenceService.fetchServerState(profile.playerId).then((res) => {
      if (!active) return;
      setPersistenceState({
        status: res.status,
        storageEngine: res.storageEngine,
      });
    });
    return () => {
      active = false;
    };
  }, [profile.playerId]);

  const selectedDef = DRAGON_EGG_MAP[selectedId];
  const selectedEgg = profile.campaign.eggs[selectedId];
  const selectedDragon = profile.campaign.dragons[selectedId];
  const isSelectedHatched =
    selectedEgg.status === 'hatched' || Boolean(selectedDragon?.unlocked);
  const effectiveSelectedStatus = isSelectedHatched ? 'hatched' : selectedEgg.status;
  const progressPct = isSelectedHatched
    ? 100
    : Math.min(
        100,
        Math.round((selectedEgg.incubationProgress / Math.max(1, selectedEgg.incubationRequired)) * 100)
      );
  const crackStage = getCrackStageInfo(progressPct, effectiveSelectedStatus);
  const canHatch =
    effectiveSelectedStatus === 'found' &&
    selectedEgg.incubationProgress >= selectedEgg.incubationRequired;

  const foundCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status !== 'not_found'
  ).length;
  const hatchedCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status === 'hatched'
  ).length;
  const ancestralFragments = profile.campaign.ancestralFragments ?? 0;

  const handlePedestalHeartbeat = () => {
    if (selectedEgg.status === 'not_found') {
      audioEngine.playUiClick();
      setHeartbeatHint('Pedestal vazio — encontre este ovo para ouvir seus batimentos.');
      return;
    }
    audioEngine.playEggHeartbeat(selectedId, progressPct);
    setPulseNonce((n) => n + 1);
    if (selectedEgg.status === 'hatched') {
      setHeartbeatHint(`A aura de ${selectedDef.dragonName} ainda ressoa neste pedestal.`);
    } else if (progressPct >= 72) {
      setHeartbeatHint('Batimentos acelerados! Algo poderoso empurra a casca por dentro...');
    } else if (progressPct >= 45) {
      setHeartbeatHint('Tum-tum... você sente um movimento cálido e energia pulsando no interior.');
    } else {
      setHeartbeatHint('Um batimento suave e ancestral desperta no núcleo do ovo.');
    }
  };

  const handleInfuseWithFeedback = async (mode: 'fragments' | 'essence' | 'coins') => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const ok = await onInfuseIncubation(selectedId, mode);
      setPersistenceState(dragonPersistenceService.getLastStatus());
      if (ok === false) {
        setHeartbeatHint('Sem conexão com o servidor para canalizar energia no pedestal.');
        return;
      }

      const prevPct = progressPct;
      const gain = mode === 'fragments' ? 30 : mode === 'essence' ? 25 : 20;
      const nextPct = Math.min(
        100,
        Math.round(
          ((selectedEgg.incubationProgress + gain) / Math.max(1, selectedEgg.incubationRequired)) *
            100
        )
      );
      const crossedCrackStage =
        (prevPct < 22 && nextPct >= 22) ||
        (prevPct < 45 && nextPct >= 45) ||
        (prevPct < 72 && nextPct >= 72) ||
        (prevPct < 100 && nextPct >= 100);

      if (crossedCrackStage) {
        audioEngine.playEggCrackStage();
      } else {
        audioEngine.playIncubatePulse();
      }
      setPulseNonce((n) => n + 1);
    } finally {
      setBusyAction(false);
    }
  };

  const handleClaimMissionWithFeedback = async (missionId: string, energyReward: number) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const ok = await onClaimIncubationMission(selectedId, missionId);
      setPersistenceState(dragonPersistenceService.getLastStatus());
      if (ok === false) {
        setHeartbeatHint('Não foi possível validar a missão de incubação no servidor.');
        return;
      }

      const prevPct = progressPct;
      const nextPct = Math.min(
        100,
        Math.round(
          ((selectedEgg.incubationProgress + energyReward) /
            Math.max(1, selectedEgg.incubationRequired)) *
            100
        )
      );
      if (
        (prevPct < 22 && nextPct >= 22) ||
        (prevPct < 45 && nextPct >= 45) ||
        (prevPct < 72 && nextPct >= 72) ||
        (prevPct < 100 && nextPct >= 100)
      ) {
        audioEngine.playEggCrackStage();
      } else {
        audioEngine.playIncubatePulse();
      }
      setPulseNonce((n) => n + 1);
    } finally {
      setBusyAction(false);
    }
  };

  const handleBeginHatchRitual = async (eggId: DragonId) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const ok = await onHatchEgg(eggId);
      setPersistenceState(dragonPersistenceService.getLastStatus());
      if (ok === false) {
        setHeartbeatHint('Conecte-se ao servidor para concluir o ritual de nascimento do dragão.');
        return;
      }
      setIsBirthReplay(false);
      setHatchingDragonId(eggId);
    } finally {
      setBusyAction(false);
    }
  };

  const missions = selectedEgg.incubationMissions ?? [];

  return (
    <div className="space-y-5">
      {/* Sanctuary Overview & Transparent Persistence Bar */}
      <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-[#140F24] via-[#17112A] to-[#110D1D] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="font-display text-sm sm:text-base font-bold text-amber-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Santuário dos Cinco Pedestais Ancestrais</span>
          </div>
          <p className="text-xs text-slate-300">
            {foundCount}/5 Ovos descobertos · {hatchedCount}/5 Dragões nascidos · Incubação 100% via gameplay (sem paywall).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0C0915] border border-amber-400/35 font-mono-num font-bold text-amber-200"
            title="Fragmentos Ancestrais coletados em partidas e chefes"
          >
            <Gem className="w-3.5 h-3.5 text-amber-400" />
            {ancestralFragments} Fragmentos
          </span>
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0C0915] border border-purple-400/35 font-mono-num font-bold text-purple-200"
            title="Essência Elemental coletada em batalhas"
          >
            <Zap className="w-3.5 h-3.5 text-purple-400" />
            {profile.campaign.elementalEssence.toLocaleString('pt-BR')} Essência
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
              persistenceState.status === 'server_synced'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : 'bg-slate-900/80 border-slate-500/35 text-slate-300'
            }`}
            title={
              persistenceState.status === 'server_synced'
                ? 'Conectado à API do servidor (arquitetura Colyseus + PostgreSQL)'
                : 'Progresso salvo apenas localmente neste dispositivo (offline)'
            }
          >
            {persistenceState.status === 'server_synced' ? (
              <>
                <Server className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>API Colyseus (Sincronizado)</span>
              </>
            ) : (
              <>
                <HardDrive className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Armazenamento Local (Offline)</span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Evolving 5-Pedestal Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {DRAGON_EGGS.map((def) => {
          const egg = profile.campaign.eggs[def.id];
          const dragon = profile.campaign.dragons[def.id];
          const isEggHatched = egg.status === 'hatched' || Boolean(dragon?.unlocked);
          const effectiveStatus = isEggHatched ? 'hatched' : egg.status;
          const isSelected = def.id === selectedId;
          const pct = isEggHatched
            ? 100
            : Math.min(
                100,
                Math.round((egg.incubationProgress / Math.max(1, egg.incubationRequired)) * 100)
              );
          const readyMissionCount =
            !isEggHatched && effectiveStatus === 'found'
              ? (egg.incubationMissions ?? []).filter(
                  (m) => !m.claimed && m.progress >= m.target
                ).length
              : 0;

          return (
            <button
              key={def.id}
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setSelectedId(def.id);
                setHeartbeatHint(null);
              }}
              style={{
                borderColor: isSelected
                  ? def.glowColor
                  : effectiveStatus !== 'not_found'
                    ? `${def.primaryColor}70`
                    : 'rgba(148,163,184,0.2)',
                boxShadow: isSelected ? `0 0 22px ${def.primaryColor}45` : undefined,
              }}
              className={`relative text-left rounded-xl border p-3 transition-all cursor-pointer ${
                isSelected ? 'bg-[#1A142D]' : 'bg-[#110D1C] hover:bg-[#171226]'
              }`}
            >
              {readyMissionCount > 0 && effectiveStatus === 'found' && (
                <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />
              )}
              <div className="flex items-center justify-between gap-1 text-[10px]">
                <span className="font-bold uppercase tracking-wider" style={{ color: def.glowColor }}>
                  {def.elementLabel}
                </span>
                {effectiveStatus === 'hatched' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : effectiveStatus === 'found' ? (
                  <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
              </div>

              <div className="font-display text-sm font-bold text-slate-50 mt-1 truncate">
                {def.dragonName}
              </div>

              <div className="text-[11px] mt-0.5 truncate">
                {effectiveStatus === 'hatched' ? (
                  <span className="text-emerald-300 font-semibold">Nascido</span>
                ) : effectiveStatus === 'found' ? (
                  <span className="text-amber-300 font-semibold">
                    {egg.isIncubating ? `Incubando ${pct}%` : `No Pedestal (${pct}%)`}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    Pistas {egg.cluesFound.length}/3
                  </span>
                )}
              </div>

              {effectiveStatus === 'found' && (
                <div className="mt-2 h-1.5 w-full rounded-full bg-black/70 overflow-hidden">
                  <div
                    className="darkoria-shimmer-bar h-full transition-[width] duration-300"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${def.primaryColor}, ${def.glowColor})`,
                    }}
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Split: Pedestal Stage (Left) + Incubation Controls & Missions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive Elemental Pedestal Canvas + Lore */}
        <section className="lg:col-span-6 rounded-2xl border border-amber-500/30 bg-[#110D1C] overflow-hidden">
          <div className="relative h-64 sm:h-72 w-full border-b border-white/10">
            {!replayDiscoveryId && !hatchingDragonId ? (
              <EggPedestalCanvas
                dragonId={selectedId}
                progressPct={progressPct}
                isIncubating={effectiveSelectedStatus === 'found' && selectedEgg.isIncubating}
                locked={effectiveSelectedStatus === 'not_found'}
                hatched={effectiveSelectedStatus === 'hatched'}
                pulseNonce={pulseNonce}
                className="w-full h-full"
                onInteract={handlePedestalHeartbeat}
              />
            ) : (
              <div className="w-full h-full bg-[#080610]" aria-hidden="true" />
            )}

            <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
              <span
                className="px-2.5 py-1 rounded-lg bg-[#090710]/90 border text-[10px] font-display font-bold tracking-wider uppercase"
                style={{
                  borderColor: `${selectedDef.primaryColor}80`,
                  color: selectedDef.glowColor,
                }}
              >
                {crackStage.label}
              </span>
              {selectedEgg.isIncubating && effectiveSelectedStatus === 'found' && (
                <span className="px-2 py-1 rounded-lg bg-emerald-950/85 border border-emerald-400/45 text-[10px] font-bold text-emerald-200">
                  PEDESTAL ATIVO
                </span>
              )}
            </div>

            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handlePedestalHeartbeat}
                className="px-3 py-1.5 rounded-lg bg-[#0D0A17]/90 hover:bg-[#1B1430] border border-white/15 text-[11px] font-semibold text-amber-100 flex items-center gap-1.5 cursor-pointer"
              >
                <HeartPulse className="w-3.5 h-3.5 text-rose-400" />
                <span>Ouvir Batimentos</span>
              </button>

              {selectedEgg.status !== 'not_found' && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setReplayDiscoveryId(selectedId);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0D0A17]/90 hover:bg-[#1B1430] border border-amber-400/35 text-[11px] font-semibold text-amber-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Rever Descoberta</span>
                </button>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-3">
            {heartbeatHint && (
              <div className="rounded-xl bg-[#1A132B] border border-rose-400/35 px-3.5 py-2 text-xs text-rose-100 flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{heartbeatHint}</span>
              </div>
            )}

            <div>
              <div
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: selectedDef.glowColor }}
              >
                {selectedDef.elementLabel} · Origem: {selectedDef.regionName}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-100 mt-0.5">
                {selectedDef.eggName}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed mt-1.5">
                {selectedDef.eggDescription}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
              <div className="rounded-xl bg-[#0B0813] border border-purple-500/20 px-3 py-2">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Swords className="w-3 h-3 text-rose-400" />
                  Guardião da Relíquia
                </div>
                <div className="font-semibold text-slate-100 mt-0.5 truncate">
                  {selectedDef.guardianName}
                </div>
              </div>
              <div className="rounded-xl bg-[#0B0813] border border-purple-500/20 px-3 py-2">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <ScrollText className="w-3 h-3 text-amber-400" />
                  Santuário Secreto
                </div>
                <div className="font-semibold text-slate-100 mt-0.5 truncate">
                  {selectedDef.secretDungeonName}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Incubation Energy, Gameplay Catalysts & Incubation Missions */}
        <section className="lg:col-span-6 rounded-2xl border border-amber-500/30 bg-[#110D1C] p-4 sm:p-5 space-y-4">
          {effectiveSelectedStatus === 'not_found' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0B0813] border border-purple-500/25 p-4 space-y-2.5">
                <div className="font-display text-sm font-bold text-amber-200">
                  Requisitos de Descoberta ({selectedEgg.cluesFound.length}/3 Pistas)
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Explore <strong className="text-amber-200">{selectedDef.regionName}</strong>, descubra as{' '}
                  <strong>3 pistas ancestrais</strong>, abra a{' '}
                  <strong className="text-purple-200">{selectedDef.secretDungeonName}</strong> e derrote o{' '}
                  <strong className="text-rose-300">{selectedDef.guardianName}</strong> para recuperar este ovo lendário.
                </p>

                <div className="space-y-1.5 pt-1">
                  {selectedDef.clues.map((clue, idx) => {
                    const discovered = selectedEgg.cluesFound.includes(idx);
                    return (
                      <div
                        key={clue.title}
                        className={`rounded-lg px-3 py-2 border text-xs flex items-center justify-between gap-2 ${
                          discovered
                            ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-100'
                            : 'bg-[#120E1D] border-white/10 text-slate-400'
                        }`}
                      >
                        <span className="truncate">
                          Pista {idx + 1}: {discovered ? clue.title : 'Ainda não descoberta'}
                        </span>
                        {discovered ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onExploreRegion(selectedDef.regionId);
                }}
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>EXPLORAR {selectedDef.regionName.toUpperCase()}</span>
              </button>
            </div>
          )}

          {effectiveSelectedStatus === 'found' && (
            <div className="space-y-4">
              {/* Elemental Energy Progress Bar */}
              <div className="rounded-xl bg-[#0B0813] border border-amber-500/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-display font-bold text-amber-200 tracking-wide">
                    ENERGIA ELEMENTAL DO OVO
                  </span>
                  <span className="font-mono-num font-bold text-amber-100">
                    {selectedEgg.incubationProgress} / {selectedEgg.incubationRequired} ({progressPct}%)
                  </span>
                </div>

                <div className="h-3.5 w-full rounded-md bg-black/80 border border-amber-500/25 overflow-hidden">
                  <div
                    className="darkoria-shimmer-bar h-full transition-[width] duration-300"
                    style={{
                      width: `${progressPct}%`,
                      background: `linear-gradient(90deg, ${selectedDef.primaryColor}, ${selectedDef.glowColor})`,
                    }}
                  />
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {crackStage.hint}
                </p>

                {canHatch ? (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleBeginHatchRitual(selectedDef.id)}
                    className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 hover:brightness-110 disabled:opacity-45 text-[#0B0812] font-display font-extrabold text-sm tracking-wider shadow-[0_0_26px_rgba(251,191,36,0.45)] flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Sparkles className="w-5 h-5" />
                    <span>CHOCAR OVO E DESPERTAR {selectedDef.dragonName}</span>
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    {!selectedEgg.isIncubating ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          if (busyAction) return;
                          setBusyAction(true);
                          try {
                            const ok = await onStartIncubation(selectedDef.id);
                            setPersistenceState(dragonPersistenceService.getLastStatus());
                            if (ok === false) {
                              setHeartbeatHint(
                                'Não foi possível ativar o pedestal no servidor agora.'
                              );
                              return;
                            }
                            audioEngine.playIncubatePulse();
                            setPulseNonce((n) => n + 1);
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 disabled:opacity-45 text-[#0B0812] font-display font-bold text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Flame className="w-4 h-4" />
                        <span>ATIVAR PEDESTAL DE INCUBAÇÃO</span>
                      </button>
                    ) : (
                      <div className="text-center text-xs font-semibold text-emerald-300 py-1.5 rounded-lg bg-emerald-950/50 border border-emerald-500/30">
                        Pedestal Ativo — Partidas avançam automaticamente este ovo
                      </div>
                    )}

                    {/* Free Gameplay Catalysts (No Paywall) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={busyAction || ancestralFragments < 1}
                        onClick={() => void handleInfuseWithFeedback('fragments')}
                        className="min-h-[44px] px-2.5 rounded-xl bg-[#221736] hover:bg-[#2F204A] disabled:opacity-40 border border-amber-400/45 text-[11px] font-semibold text-amber-100 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Gem className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>1 Fragmento (+30)</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction || profile.campaign.elementalEssence < 15}
                        onClick={() => void handleInfuseWithFeedback('essence')}
                        className="min-h-[44px] px-2.5 rounded-xl bg-[#1D1533] hover:bg-[#291E48] disabled:opacity-40 border border-purple-500/40 text-[11px] font-semibold text-purple-100 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Zap className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span>15 Essência (+25)</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction || profile.coins < 120}
                        onClick={() => void handleInfuseWithFeedback('coins')}
                        className="min-h-[44px] px-2.5 rounded-xl bg-[#1F1926] hover:bg-[#2C2436] disabled:opacity-40 border border-amber-500/30 text-[11px] font-semibold text-amber-100 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>120 Ouro (+20)</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Incubation Missions (Real Gameplay Objectives) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-slate-200 tracking-wider uppercase">
                    Missões de Incubação ({selectedDef.dragonName})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Avançam jogando partidas
                  </span>
                </div>

                <div className="space-y-2">
                  {missions.map((m) => {
                    const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                    const completed = m.progress >= m.target;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl p-3 border text-xs space-y-2 ${
                          m.claimed
                            ? 'bg-emerald-950/25 border-emerald-500/30 opacity-80'
                            : completed
                              ? 'bg-[#1D1633] border-amber-400/50'
                              : 'bg-[#0C0915] border-purple-500/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display font-bold text-slate-100 truncate">
                              {m.title}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {m.description}
                            </div>
                          </div>
                          {m.claimed ? (
                            <span className="text-[11px] font-bold text-emerald-300 shrink-0 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Resgatado
                            </span>
                          ) : completed ? (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handleClaimMissionWithFeedback(m.id, m.energyReward)}
                              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 disabled:opacity-45 text-[#0B0812] font-display font-extrabold text-[11px] shrink-0 cursor-pointer disabled:cursor-not-allowed hover:brightness-110"
                            >
                              +{m.energyReward} Energia
                            </button>
                          ) : (
                            <span className="font-mono-num text-[11px] font-bold text-amber-300 shrink-0">
                              +{m.energyReward} E.
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-black/70 overflow-hidden">
                            <div
                              className="h-full transition-[width] duration-300"
                              style={{
                                width: `${pct}%`,
                                background: m.claimed
                                  ? '#10B981'
                                  : `linear-gradient(90deg, ${selectedDef.primaryColor}, ${selectedDef.glowColor})`,
                              }}
                            />
                          </div>
                          <span className="font-mono-num text-[10px] text-slate-300 shrink-0">
                            {m.progress}/{m.target}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {effectiveSelectedStatus === 'hatched' && (
            <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/35 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{selectedDef.dragonName} JÁ DESPERTOU!</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedDef.dragonLore} Equipar este dragão na aba Santuário &amp; Dragões faz com que ele voe e combata ao seu lado na arena.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onNavigate('dragons');
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07120D] font-display font-bold text-xs tracking-wider cursor-pointer px-3"
                >
                  VER EM MEUS DRAGÕES →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setIsBirthReplay(true);
                    setHatchingDragonId(selectedDef.id);
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#181229] hover:bg-[#231B3B] border border-amber-400/45 text-amber-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Rever Nascimento (10 Etapas)</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Discovery Cinematic Replay Modal */}
      {replayDiscoveryId && (
        <EggDiscoveryCinematic
          eggId={replayDiscoveryId}
          serverVerified={Boolean(profile.campaign.eggs[replayDiscoveryId]?.serverVerified)}
          isReplay={true}
          ctaLabel="VOLTAR AO SANTUÁRIO"
          onContinue={() => setReplayDiscoveryId(null)}
        />
      )}

      {/* 10-Stage Elemental Birth Cinematic Modal */}
      {hatchingDragonId && (
        <DragonBirthCinematic
          dragonId={hatchingDragonId}
          isReplay={isBirthReplay}
          onEquipDragon={onEquipDragon}
          onGoToDragons={() => {
            setHatchingDragonId(null);
            onNavigate('dragons');
          }}
          onClose={() => setHatchingDragonId(null)}
        />
      )}
    </div>
  );
}
