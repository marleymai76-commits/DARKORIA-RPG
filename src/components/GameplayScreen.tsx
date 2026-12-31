import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isEcoPerformanceMode } from '../game/three/webglCapability';
import {
  AlertTriangle,
  Crown,
  Map as MapIcon,
  Menu,
  MessageSquare,
  RefreshCw,
  ScrollText,
  Settings,
  Smartphone,
  Sparkles,
  Swords,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CAMPAIGN_STAGE_MAP } from '../data/campaign';
import { buildDailyExplorationGuide, recordKnownNpc } from '../data/explorationJournal';
import {
  discoverChapter,
  nextMemoryQuoteForMap,
  normalizeHeroChroniclesState,
  HERO_CHRONICLE_HEROES,
  type HeroChronicleChapter,
} from '../data/heroChronicles';
import { buildGuideArrow } from '../data/nextStepGuide';
import { DRAGON_EGG_MAP, DRAGON_SKILLS_MAP } from '../data/dragons';
import { HERO_MAP } from '../data/heroes';
import { DRAGON_SKIN_MAP, getEquippedHeroSkin, skinCollectionOf } from '../data/skins';
import { MAP_LOOKUP } from '../data/maps';
import { canTraverseSeason2Edge } from '../data/season2World';
import {
  PORTAL_COOLDOWN_HOURS,
  formatPortalCountdown,
  portalReigniteAt,
  getLocalDateKey,
} from '../data/strategyPhaseOne';
import { getDefaultWorldCoords, getWorldCoordsKey, getWorldTileByCoords, getWorldTileById } from '../data/worldMap';
import {
  DynamicSectorEventDef,
  getActiveTrackedObjective,
  getSectorBiomeHazard,
  rollDynamicSectorEvent,
} from '../data/worldQuestsAndEvents';
import { DarkoriaEngine, OpenWorldSessionTransferState } from '../game/engine';
import { saveResumeSession } from '../game/sessionResume';
import { renderFallbackMinimap } from '../game/renderer';
import { glbAssetManager } from '../game/three/glbAssetManager';
import {
  GraphicsDiagnosticsSnapshot,
  GraphicsIntegrityMonitor,
} from '../game/three/graphicsIntegrity';
import { resolveHeroVisualLoadout } from '../game/three/realisticAnatomy3d';
import { audioEngine, getBgmTrackForMap } from '../services/audio';
import { auth, recordWorldBossVictory } from '../services/firebase';
import {
  multiplayerService,
  PvPMatchEndedNotice,
  RealtimeSnapshot,
  WorldBossDefeatedNotice,
} from '../services/multiplayer';
import {
  applyAltarBlessing,
  completeSideQuestStage,
  getActivePotionCooldownMultiplier,
  getCombinedHeroCombatStats,
  getEquippedWeaponEnchantment,
  getHeroEquippedPowerPct,
  getHeroLoadoutPassives,
  normalizeEconomyState,
  playerRepository,
} from '../services/storage';
import { DarkoriaScene3D } from '../game/three/DarkoriaScene3D';
import type { DragonMountCosmeticAppearance } from '../game/three/models3d';
import type { DragonMountMode } from '../data/dragonMount';
import {
  CampaignDifficulty,
  CampaignRegionId,
  DragonId,
  GameSettings,
  HudSnapshot,
  MatchResult,
  PlayerProfile,
  WorldCoords,
  WorldEdgeDirection,
  WorldMapTile,
  WorldNpcRole,
} from '../types/game';
import { ActiveMultiplayerMatch } from '../types/multiplayer';
import { EggDiscoveryCinematic } from './EggDiscoveryCinematic';
import {
  ActionControlsCluster,
  BossAndRaidBanner,
  MountControlsCluster,
  PauseOverlayModal,
  StageObjectiveAndBuffsPanel,
  TopCombatHeader,
  TopNoticeToastBanner,
} from './GameplayHudPanels';
import {
  type ActiveSeasonalEventPayload,
  computeActiveSeasonalEventModifiers,
  getRegionalEventGuidance,
} from '../data/globalEventLocations';
import { useGlobalSeasonalEvents } from '../services/globalEventsSync';
import { GlobalActiveEventsIndicator } from './GlobalActiveEventsIndicator';
import { OpenWorldTrackerHUD } from './OpenWorldTrackerHUD';
import { VirtualJoystick } from './VirtualJoystick';
import { WorldMapModal } from './WorldMapModal';
import { BlacksmithTorinModal } from './BlacksmithTorinModal';
import { FloatingWorldChat } from './FloatingWorldChat';
import { getLoreFragmentForCoords, unlockLoreFragment } from '../data/storyExpansion';
import { trackFunnelOnce } from '../services/telemetry';

interface GameplayScreenProps {
  profile: PlayerProfile;
  matchKey: number;
  activeMultiplayerMatch?: ActiveMultiplayerMatch | null;
  activeGuildTag?: string;
  isAdmin?: boolean;
  campaignStageConfig?: {
    stageId: string;
    difficulty: CampaignDifficulty;
    isFirstClear: boolean;
  } | null;
  onMatchFinished: (result: MatchResult) => void;
  onEggDiscoveredImmediate: (payload: {
    eggId: DragonId;
    regionId: CampaignRegionId;
    cluesFoundIndices: number[];
    serverVerified: boolean;
    verificationSignature?: string;
  }) => void;
  onExitToMenu: () => void;
  onExitToMultiplayer?: () => void;
  onOpenSettings?: () => void;
  onUpdateSettings?: (patch: Partial<GameSettings>) => void;
  onUpdateProfile?: (nextProfile: PlayerProfile) => void;
  onRestartMatch: () => void;
  openWorldTile?: WorldMapTile | null;
  openWorldInitialSpawn?: { x: number; y: number; facingAngle?: number } | null;
  initialMountState?: { mounted: boolean; mode: DragonMountMode; altitude: number } | null;
  initialSessionState?: OpenWorldSessionTransferState | null;
  onWorldTileTransition?: (
    nextCoords: WorldCoords,
    exitDirection: WorldEdgeDirection,
    mountTransfer?: { mounted: boolean; mode: DragonMountMode; altitude: number } | null,
    targetTile?: WorldMapTile,
    sessionTransfer?: OpenWorldSessionTransferState | null
  ) => void;
  onWorldZaapTeleport?: (
    tile: WorldMapTile,
    mountTransfer?: { mounted: boolean; mode: DragonMountMode; altitude: number } | null,
    sessionTransfer?: OpenWorldSessionTransferState | null
  ) => void;
  onSeason2BossDefeated?: (bossId: string, bossName: string) => void;
  onSeason2SecretDiscovered?: (secretId: string, title: string) => void;
  onOpenWorldNpcAction?: (role: WorldNpcRole) => void;
  onOpenWorldResourceGathered?: (payload: { itemId: string; name: string; qty: number }) => void;
  onOpenWorldGroupDefeated?: (payload: {
    groupName: string;
    totalLevel: number;
    coins: number;
    xp: number;
    materials: Array<{ itemId: string; name: string; qty: number }>;
  }) => void;
  onOpenWorldDefeat?: () => void;
  onCraftTorinRecipe?: (recipeId: string) => { ok: boolean; message: string };
  isTransitionOverlayActive?: boolean;
  focusedEventCoords?: string | null;
  onConsumeFocusedEventCoords?: () => void;
  onOpenSeasonalEventDetails?: (event: ActiveSeasonalEventPayload) => void;
  onOpenThreatChronicles?: () => void;
  onOpenHeroChronicles?: () => void;
}

export function GameplayScreen({
  profile,
  matchKey,
  activeMultiplayerMatch = null,
  activeGuildTag = '',
  isAdmin = false,
  campaignStageConfig = null,
  onMatchFinished,
  onEggDiscoveredImmediate,
  onExitToMenu,
  onExitToMultiplayer,
  onOpenSettings,
  onUpdateSettings,
  onUpdateProfile,
  onRestartMatch,
  openWorldTile = null,
  openWorldInitialSpawn = null,
  initialMountState = null,
  initialSessionState = null,
  onWorldTileTransition,
  onWorldZaapTeleport,
  onOpenWorldNpcAction,
  onOpenWorldResourceGathered,
  onOpenWorldGroupDefeated,
  onOpenWorldDefeat,
  onSeason2BossDefeated,
  onSeason2SecretDiscovered,
  onCraftTorinRecipe,
  isTransitionOverlayActive = false,
  focusedEventCoords = null,
  onConsumeFocusedEventCoords,
  onOpenSeasonalEventDetails,
  onOpenThreatChronicles,
  onOpenHeroChronicles,
}: GameplayScreenProps) {
  const [torinModalOpen, setTorinModalOpen] = useState(false);
  const [memoryQuote, setMemoryQuote] = useState<HeroChronicleChapter | null>(null);
  const memoryQuoteShownRef = useRef<string | null>(null);

  // Crônicas: ao entrar numa região, no máximo UMA fala marcante, uma
  // única vez por capítulo. Marca descoberto (save dentro do Diário de
  // Exploração, sem chave nova) e some sozinha — nunca trava o jogo.
  useEffect(() => {
    if (!profile.explorationJournal) return;
    const state = normalizeHeroChroniclesState(
      profile.explorationJournal.heroChronicles
    );
    const chapter = nextMemoryQuoteForMap(state, profile.selectedMapId);
    if (!chapter || memoryQuoteShownRef.current === chapter.id) return;
    memoryQuoteShownRef.current = chapter.id;
    const nextProfile: PlayerProfile = {
      ...profile,
      explorationJournal: {
        ...profile.explorationJournal,
        heroChronicles: discoverChapter(state, chapter),
      },
    };
    playerRepository.saveProfile(nextProfile);
    onUpdateProfile?.(nextProfile);
    setMemoryQuote(chapter);
    const timer = window.setTimeout(() => setMemoryQuote(null), 9000);
    return () => window.clearTimeout(timer);
    // Só na entrada do mapa/partida; perfil muda ao salvar a descoberta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.selectedMapId, matchKey]);
  const [rtSnapshot, setRtSnapshot] = useState<RealtimeSnapshot>(() =>
    multiplayerService.getSnapshot()
  );
  const { activeEvents: activeSeasonalEvents, serverNowMs: seasonalServerNowMs } =
    useGlobalSeasonalEvents(profile.playerId);
  // Guia Visível: destino do dia calculado 1x por perfil/dia (celular fraco).
  const dailyGuide = useMemo(
    () => buildDailyExplorationGuide(profile, getLocalDateKey()),
    [profile]
  );
  const dailyGuideDestination = dailyGuide?.destination ?? null;
  const regionalEventGuidance = useMemo(() => {
    if (!openWorldTile) return [];
    return getRegionalEventGuidance(
      activeSeasonalEvents,
      openWorldTile.coords,
      openWorldTile.biome
    );
  }, [activeSeasonalEvents, openWorldTile]);
  const seasonalEventModifiers = useMemo(
    () =>
      computeActiveSeasonalEventModifiers(
        activeSeasonalEvents,
        openWorldTile?.coords ?? null,
        openWorldTile?.biome ?? null
      ),
    [activeSeasonalEvents, openWorldTile]
  );
  useEffect(() => {
    engineRef.current?.setActiveSeasonalEventModifiers(seasonalEventModifiers);
  }, [seasonalEventModifiers]);
  const syncDragonId = profile.campaign.activeDragonId;
  const syncDragonState = syncDragonId ? profile.campaign.dragons[syncDragonId] : null;
  const syncDragonUnlocked = Boolean(syncDragonState?.unlocked);
  const syncDragonLevel = syncDragonState?.level ?? 1;
  const syncDragonTraining = syncDragonState?.training;
  useEffect(() => {
    if (!syncDragonId || !syncDragonUnlocked || !engineRef.current) return;
    engineRef.current.syncActiveDragon({
      dragonId: syncDragonId,
      level: syncDragonLevel,
      training: syncDragonTraining,
    });
    setHud(engineRef.current.getHudSnapshot());
  }, [syncDragonId, syncDragonUnlocked, syncDragonLevel, syncDragonTraining]);
  useEffect(() => {
    trackFunnelOnce('first_battle');
  }, []);

  // Pergaminho de Rastreio: bússola viva enquanto o efeito dura.
  // Antes o pergaminho era consumido e nada lia o efeito (item morto).
  const [trackingCompass, setTrackingCompass] = useState<{
    eggName: string;
    direction: string;
    distMeters: number;
    secondsLeft: number;
  } | null>(null);
  useEffect(() => {
    const tick = () => {
      let until = 0;
      try {
        until = Number(window.localStorage.getItem('darkoria_tracking_scroll_until') || 0);
      } catch {
        until = 0;
      }
      const secondsLeft = Math.ceil((until - Date.now()) / 1000);
      if (secondsLeft <= 0) {
        setTrackingCompass((prev) => (prev ? null : prev));
        return;
      }
      const dir = engineRef.current?.getTrackingScrollDirection() ?? null;
      setTrackingCompass(
        dir
          ? { ...dir, secondsLeft }
          : {
              eggName: 'Ninho oculto',
              direction: 'outro mapa — siga as pistas',
              distMeters: 0,
              secondsLeft,
            }
      );
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const unsub = multiplayerService.subscribe(setRtSnapshot);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!openWorldTile) return;
    const activeDragonId = profile.campaign.activeDragonId;
    const activeDragonLevel = activeDragonId
      ? profile.campaign.dragons[activeDragonId]?.level ?? 1
      : 1;
    multiplayerService.connectRealtime({
      playerId: profile.playerId,
      playerName: profile.playerName,
      heroId: profile.selectedHeroId,
      heroLevel: profile.heroLevels[profile.selectedHeroId] ?? 1,
      accountLevel: profile.accountLevel,
      powerScore: 500 + profile.accountLevel * 50,
      titleName: 'Caçador de Darkoria',
      dragonId: activeDragonId,
      dragonLevel: activeDragonLevel,
      guildTag: activeGuildTag,
    });
    multiplayerService.joinMapRoom(openWorldTile.coords.x, openWorldTile.coords.y, 900, 900);
    return () => {
      multiplayerService.leaveMapRoom();
    };
  }, [
    openWorldTile?.id,
    profile.playerId,
    profile.playerName,
    profile.selectedHeroId,
    profile.accountLevel,
    profile.campaign.activeDragonId,
    activeGuildTag,
  ]);

  const worldTransitionTriggeredRef = useRef(false);
  const [nearbyPortalGate, setNearbyPortalGate] = useState<{
    dir: WorldEdgeDirection;
    tile: WorldMapTile;
    reacendeEm: number | null;
  } | null>(null);
  const nearbyPortalGateRef = useRef<{
    dir: WorldEdgeDirection;
    tile: WorldMapTile;
    reacendeEm: number | null;
  } | null>(null);
  nearbyPortalGateRef.current = nearbyPortalGate;
  const isTransitionOverlayActiveRef = useRef(isTransitionOverlayActive);
  isTransitionOverlayActiveRef.current = isTransitionOverlayActive;
  const onWorldTileTransitionRef = useRef(onWorldTileTransition);
  onWorldTileTransitionRef.current = onWorldTileTransition;
  const onOpenWorldResourceGatheredRef = useRef(onOpenWorldResourceGathered);
  onOpenWorldResourceGatheredRef.current = onOpenWorldResourceGathered;
  const onOpenWorldGroupDefeatedRef = useRef(onOpenWorldGroupDefeated);
  onOpenWorldGroupDefeatedRef.current = onOpenWorldGroupDefeated;
  const onOpenWorldDefeatRef = useRef(onOpenWorldDefeat);
  onOpenWorldDefeatRef.current = onOpenWorldDefeat;
  const onSeason2BossDefeatedRef = useRef(onSeason2BossDefeated);
  onSeason2BossDefeatedRef.current = onSeason2BossDefeated;
  const onSeason2SecretDiscoveredRef = useRef(onSeason2SecretDiscovered);
  onSeason2SecretDiscoveredRef.current = onSeason2SecretDiscovered;
  const sealedBorderNoticeIdRef = useRef<string | null>(null);
  const webglMountRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scene3DRef = useRef<DarkoriaScene3D | null>(null);
  const engineRef = useRef<DarkoriaEngine | null>(null);
  const joystickVecRef = useRef({ x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const specialQueuedRef = useRef(false);
  const basicAttackHeldRef = useRef(false);
  const aimVecRef = useRef({ x: 0, y: 0 });
  const defendHeldRef = useRef(false);
  const dodgeQueuedRef = useRef(false);
  const skillQueuedRef = useRef<1 | 2 | 3 | 4 | null>(null);
  const dragonCommandQueuedRef = useRef(false);
  const dragonSkillQueuedRef = useRef<1 | 2 | 3 | null>(null);
  const toggleMountQueuedRef = useRef(false);
  const mountTakeoffQueuedRef = useRef(false);
  const mountLandQueuedRef = useRef(false);
  const mountAscendHeldRef = useRef(false);
  const mountDescendHeldRef = useRef(false);
  const mountBoostHeldRef = useRef(false);
  const mountJumpQueuedRef = useRef(false);
  const mountSkillQueuedRef = useRef(false);
  const mountAttackHeldRef = useRef(false);
  const finishedOnceRef = useRef(false);
  const settingsRef = useRef(profile.settings);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  // Guarda a sessão para voltar de onde estava se a página recarregar
  // (gesto de atualizar, aba recarregada pelo celular etc.), sem login.
  useEffect(() => {
    if (activeMultiplayerMatch) return;
    const persist = () => {
      const engine = engineRef.current;
      if (!engine || finishedOnceRef.current) return;
      const current = profileRef.current;
      saveResumeSession({
        version: 1,
        savedAt: Date.now(),
        playerId: current.playerId,
        heroId: current.selectedHeroId,
        dragonId: current.campaign.activeDragonId ?? null,
        mode: openWorldTile ? 'open_world' : campaignStageConfig ? 'campaign' : 'hunt',
        mapId: current.selectedMapId,
        continent: current.season2?.activeContinent ?? 'darkoria_classic',
        territoryNumber: current.season2?.currentTerritoryNumber ?? null,
        coords: openWorldTile ? { ...openWorldTile.coords } : current.currentCoords ?? null,
        spawn: {
          x: engine.player.x,
          y: engine.player.y,
          facingAngle: engine.player.facingAngle,
        },
        mount: engine.getActiveMountTransferState(),
        session: engine.getSessionTransferState(),
        campaign: campaignStageConfig ? { ...campaignStageConfig } : null,
      });
    };
    persist();
    const timer = window.setInterval(persist, 2000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persist();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', persist);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', persist);
    };
  }, [activeMultiplayerMatch, campaignStageConfig, openWorldTile]);

  const hero = HERO_MAP[profile.selectedHeroId];
  const map = MAP_LOOKUP[profile.selectedMapId];

  const initialStageId =
    campaignStageConfig?.stageId ?? activeMultiplayerMatch?.campaignStageId ?? null;
  const initialTotalDurationSec = initialStageId
    ? CAMPAIGN_STAGE_MAP[initialStageId]?.durationSec ?? 600
    : profile.settings.matchDurationSec || 600;

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    hp: 100,
    maxHp: 100,
    xp: 0,
    xpToNext: 165,
    level: 1,
    kills: 0,
    timeRemainingSec: initialTotalDurationSec,
    totalDurationSec: initialTotalDurationSec,
    specialCooldown: 0,
    specialMaxCooldown: hero.specialSkill.cooldown,
    skills: hero.skills.map((s) => ({
      slot: s.slot,
      id: s.id,
      name: s.name,
      shortLabel: s.shortLabel,
      cooldown: 0,
      maxCooldown: s.cooldown,
      color: s.color,
      chargePct: s.slot === 'ultimate' ? 45 : undefined,
    })),
    dodge: {
      cooldown: 0,
      maxCooldown: 3.5,
      active: false,
      charges: 2,
      maxCharges: 2,
      chargeCooldown: 0,
    },
    combo: {
      count: 0,
      multiplier: 1,
      timerPct: 0,
      tierLabel: 'COMBO',
      basicStep: 1,
    },
    shieldActiveSec: 0,
    bossWarningSec: 0,
    bossActive: null,
    bossDefeated: false,
    coinsCollectedInMatch: 0,
    activeEvolutions: [],
    isPaused: false,
    pendingLevelUpChoices: null,
    autoLevelNotice: null,
    fps: 60,
    expedition: null,
    campaignStage: null,
    companion: null,
    dragonMount: null,
    openWorld: {
      chestsOpened: 0,
      chestsTotal: 4,
      npc: null,
      portal: null,
      worldEvent: null,
      worldNotice: null,
      worldNoticeTimerSec: 0,
      rareElitesAlive: 0,
    },
    pendingEggDiscovery: null,
  }));

  // Visual-only trailing damage bars & Open-World modals (NPC Dialogue & Tactical Region Map)
  const [delayedHpPct, setDelayedHpPct] = useState(100);
  const [delayedBossHpPct, setDelayedBossHpPct] = useState(100);
  const [npcModalOpen, setNpcModalOpen] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const npcModalOpenRef = useRef(false);
  const mapModalOpenRef = useRef(false);

  useEffect(() => {
    if (!focusedEventCoords) return;
    setMapModalOpen(true);
    if (engineRef.current && !engineRef.current.isFinished) {
      engineRef.current.setPaused(true);
      setHud(engineRef.current.getHudSnapshot());
    }
  }, [focusedEventCoords]);
  const [graphicsSnap, setGraphicsSnap] = useState<GraphicsDiagnosticsSnapshot | null>(null);
  const manualRecoverSceneRef = useRef<(() => void) | null>(null);
  const [sectorEvent, setSectorEvent] = useState<DynamicSectorEventDef | null>(null);
  const [sectorEventTimer, setSectorEventTimer] = useState(0);
  const [explorationToast, setExplorationToast] = useState<string | null>(null);

  useEffect(() => {
    if (!openWorldTile) {
      setSectorEvent(null);
      setSectorEventTimer(0);
      return;
    }
    const rolled = rollDynamicSectorEvent(openWorldTile);
    setSectorEvent(rolled);
    setSectorEventTimer(rolled ? rolled.durationSec : 0);

    const loreHit = getLoreFragmentForCoords(openWorldTile.coords);
    if (loreHit) {
      const res = unlockLoreFragment(profile, loreHit.id);
      if (res.unlocked) {
        playerRepository.saveProfile(res.profile);
        onUpdateProfile?.(res.profile);
        setExplorationToast(`Códice descoberto: ${loreHit.title}`);
      }
    }
  }, [openWorldTile?.id]);

  useEffect(() => {
    if (!sectorEvent || sectorEventTimer <= 0) return;
    const id = window.setInterval(() => {
      setSectorEventTimer((prev) => {
        if (prev <= 1) {
          setSectorEvent(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sectorEvent, sectorEventTimer > 0]);

  useEffect(() => {
    if (!explorationToast) return;
    const id = window.setTimeout(() => setExplorationToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [explorationToast]);

  // Live Multiplayer HUD State (World Boss Raid, PvP Result, Quick Party Chat)
  const [rtSnap, setRtSnap] = useState<RealtimeSnapshot>(() => multiplayerService.getSnapshot());
  const [mpChatOpen, setMpChatOpen] = useState(false);
  const [mpChatInput, setMpChatInput] = useState('');
  const [pvpResult, setPvpResult] = useState<PvPMatchEndedNotice | null>(null);
  const [wbVictoryBanner, setWbVictoryBanner] = useState<WorldBossDefeatedNotice | null>(null);
  const [viewportLayout, setViewportLayout] = useState<{
    isLandscape: boolean;
    isTouch: boolean;
    isCompactLandscape: boolean;
    isMobilePortrait: boolean;
  }>(() => {
    if (typeof window === 'undefined') {
      return {
        isLandscape: false,
        isTouch: false,
        isCompactLandscape: false,
        isMobilePortrait: false,
      };
    }
    const landscape =
      window.matchMedia?.('(orientation: landscape)').matches ??
      window.innerWidth > window.innerHeight;
    const coarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    const mobileWidth =
      window.matchMedia?.('(max-width: 1024px)').matches ?? window.innerWidth <= 1024;
    const touch =
      coarsePointer ||
      (('ontouchstart' in window || navigator.maxTouchPoints > 0) && mobileWidth);
    const compactHeight =
      window.matchMedia?.('(max-height: 540px)').matches ?? window.innerHeight <= 540;
    return {
      isLandscape: landscape,
      isTouch: touch,
      isCompactLandscape: landscape && touch && compactHeight,
      isMobilePortrait: touch && !landscape,
    };
  });
  const { isLandscape, isTouch, isCompactLandscape, isMobilePortrait } = viewportLayout;
  const viewportLayoutRef = useRef(viewportLayout);
  const activeMultiplayerMatchRef = useRef(activeMultiplayerMatch);
  const [rotateToast, setRotateToast] = useState<string | null>(null);
  const rotateToastTimerRef = useRef<number | null>(null);
  const prevEngineDamageRef = useRef(0);
  const lastPvpStrikeSentRef = useRef(0);

  useEffect(() => {
    activeMultiplayerMatchRef.current = activeMultiplayerMatch;
  }, [activeMultiplayerMatch]);

  // Efficient orientation & viewport tracking via window.matchMedia('(orientation: landscape)')
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const orientationMql = window.matchMedia('(orientation: landscape)');
    const heightMql = window.matchMedia('(max-height: 540px)');
    const pointerMql = window.matchMedia('(pointer: coarse)');
    const widthMql = window.matchMedia('(max-width: 1024px)');

    let rafId = 0;
    let settleTimerId = 0;

    const computeLayout = () => {
      const landscape = orientationMql.matches;
      const touch =
        pointerMql.matches ||
        (('ontouchstart' in window || navigator.maxTouchPoints > 0) && widthMql.matches);
      const compactHeight = heightMql.matches;
      const next = {
        isLandscape: landscape,
        isTouch: touch,
        isCompactLandscape: landscape && touch && compactHeight,
        isMobilePortrait: touch && !landscape,
      };
      viewportLayoutRef.current = next;
      setViewportLayout((prev) => {
        if (
          prev.isLandscape === next.isLandscape &&
          prev.isTouch === next.isTouch &&
          prev.isCompactLandscape === next.isCompactLandscape &&
          prev.isMobilePortrait === next.isMobilePortrait
        ) {
          return prev;
        }
        return next;
      });
    };

    const syncCanvasMetrics = () => {
      const mount = webglMountRef.current;
      if (mount && scene3DRef.current) {
        scene3DRef.current.resize(
          mount.clientWidth || window.innerWidth,
          mount.clientHeight || window.innerHeight,
          true
        );
      }
    };

    const scheduleOrientationSync = (resetTouchInputs: boolean) => {
      if (resetTouchInputs) {
        basicAttackHeldRef.current = false;
        aimVecRef.current = { x: 0, y: 0 };
        defendHeldRef.current = false;
        joystickVecRef.current = { x: 0, y: 0 };
      }
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (settleTimerId) {
        window.clearTimeout(settleTimerId);
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        computeLayout();
        syncCanvasMetrics();
      });
      // Mobile browsers may settle dvh / safe-area insets one tick after orientation change
      settleTimerId = window.setTimeout(() => {
        settleTimerId = 0;
        computeLayout();
        syncCanvasMetrics();
      }, 90);
    };

    const handleOrientationFlip = () => scheduleOrientationSync(true);
    const handleMetricFlip = () => scheduleOrientationSync(false);

    computeLayout();

    const orientApi = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void>; unlock?: () => void })
      | undefined;

    const bindMql = (mql: MediaQueryList, cb: () => void) => {
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', cb);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(cb);
      }
    };
    const unbindMql = (mql: MediaQueryList, cb: () => void) => {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', cb);
      } else if (typeof mql.removeListener === 'function') {
        mql.removeListener(cb);
      }
    };

    bindMql(orientationMql, handleOrientationFlip);
    bindMql(heightMql, handleMetricFlip);
    bindMql(pointerMql, handleMetricFlip);
    bindMql(widthMql, handleMetricFlip);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (settleTimerId) window.clearTimeout(settleTimerId);
      unbindMql(orientationMql, handleOrientationFlip);
      unbindMql(heightMql, handleMetricFlip);
      unbindMql(pointerMql, handleMetricFlip);
      unbindMql(widthMql, handleMetricFlip);
      if (rotateToastTimerRef.current) {
        window.clearTimeout(rotateToastTimerRef.current);
      }
      try {
        orientApi?.unlock?.();
      } catch {
        // Ignore unlock errors
      }
    };
  }, []);

  const handleRotateToLandscape = useCallback(async () => {
    audioEngine.playUiClick();
    const targetOrientation = viewportLayoutRef.current.isLandscape ? 'portrait' : 'landscape';
    const orientApi = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void>; unlock?: () => void })
      | undefined;
    try {
      if (orientApi?.lock) {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen().catch(() => undefined);
        }
        await orientApi.lock(targetOrientation);
        setRotateToast(null);
        return;
      }
    } catch {
      // Browser blocked programmatic rotation (e.g. iOS Safari or non-fullscreen webview)
      try {
        orientApi?.unlock?.();
      } catch {
        // Ignore unlock errors
      }
    }
    setRotateToast(
      targetOrientation === 'landscape'
        ? 'Vire o celular deitado e confira se a rotação automática está ligada.'
        : 'Vire o celular em pé e confira se a rotação automática está ligada.'
    );
    if (rotateToastTimerRef.current) {
      window.clearTimeout(rotateToastTimerRef.current);
    }
    rotateToastTimerRef.current = window.setTimeout(() => {
      setRotateToast(null);
    }, 3000);
  }, []);

  useEffect(() => {
    npcModalOpenRef.current = npcModalOpen;
  }, [npcModalOpen]);

  useEffect(() => {
    mapModalOpenRef.current = mapModalOpen;
  }, [mapModalOpen]);

  const mountCosmetics = useMemo<DragonMountCosmeticAppearance>(() => {
    const eqCos = profile.premiumEconomy?.equippedCosmetics;
    return {
      saddleId: eqCos?.mountSaddleId ?? null,
      armorId: eqCos?.mountArmorId ?? null,
      flightVfxId: eqCos?.mountFlightVfxId ?? null,
      landingVfxId: eqCos?.mountLandingVfxId ?? null,
      riderStyleId: eqCos?.mountRiderStyleId ?? null,
    };
  }, [
    profile.premiumEconomy?.equippedCosmetics?.mountSaddleId,
    profile.premiumEconomy?.equippedCosmetics?.mountArmorId,
    profile.premiumEconomy?.equippedCosmetics?.mountFlightVfxId,
    profile.premiumEconomy?.equippedCosmetics?.mountLandingVfxId,
    profile.premiumEconomy?.equippedCosmetics?.mountRiderStyleId,
  ]);
  const mountCosmeticsRef = useRef<DragonMountCosmeticAppearance>(mountCosmetics);
  mountCosmeticsRef.current = mountCosmetics;

  // Apply Settings & Mount Cosmetics changes live mid-match
  useEffect(() => {
    settingsRef.current = profile.settings;
    if (engineRef.current) {
      engineRef.current.settings = profile.settings;
    }
    scene3DRef.current?.applyLiveSettings(profile.settings);
  }, [profile.settings]);

  useEffect(() => {
    scene3DRef.current?.setMountCosmetics(mountCosmetics);
  }, [mountCosmetics]);

  // Keep engine paused while the black map-transition tip screen is visible
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (isTransitionOverlayActive) {
      eng.setPaused(true);
    } else if (!npcModalOpenRef.current && !mapModalOpenRef.current) {
      eng.setPaused(false);
    }
  }, [isTransitionOverlayActive]);

  // Dynamic Gameplay BGM (Biome theme -> Boss Battle -> Boss Enraged Phase III)
  const bossPhase = hud.bossActive?.phase ?? 0;
  const worldBossPhase =
    activeMultiplayerMatch?.mode === 'world_boss' ? (rtSnap.worldBoss?.phase ?? 1) : 0;
  const hasBossActive = Boolean(hud.bossActive) || activeMultiplayerMatch?.mode === 'world_boss';

  useEffect(() => {
    if (bossPhase === 3 || worldBossPhase === 3) {
      audioEngine.setBgmTrack('boss_enraged');
    } else if (hasBossActive) {
      audioEngine.setBgmTrack('boss');
    } else {
      audioEngine.setBgmTrack(getBgmTrackForMap(profile.selectedMapId));
    }
  }, [profile.selectedMapId, hasBossActive, bossPhase, worldBossPhase]);

  useEffect(() => {
    return () => {
      audioEngine.setBgmTrack('menu');
    };
  }, []);

  useEffect(() => {
    if (!activeMultiplayerMatch) return;
    setPvpResult(null);
    setWbVictoryBanner(null);

    const unsubSnap = multiplayerService.subscribe((snap) => setRtSnap(snap));

    const unsubPvpDmg = multiplayerService.onPvPDamage((ev) => {
      const eng = engineRef.current;
      const myClientId = multiplayerService.getSnapshot().clientId;
      if (!eng) return;

      if (ev.targetClientId === myClientId) {
        eng.player.hp = Math.max(0, Math.min(eng.player.maxHp, ev.targetRemainingHp));
        eng.player.hitFlashTimer = 0.22;
        eng.floatingTexts.push({
          x: eng.player.x,
          y: eng.player.y - 24,
          vy: -38,
          text: `-${ev.damage}${ev.isCrit ? '!' : ''}`,
          color: '#FB7185',
          life: 0.9,
          maxLife: 0.9,
          scale: ev.isCrit ? 1.3 : 1.05,
        });
        audioEngine.playHit(ev.isCrit);
      } else if (ev.attackerClientId === myClientId) {
        const target = multiplayerService
          .getRemotePlayers()
          .find((rp) => rp.clientId === ev.targetClientId);
        if (target) {
          eng.floatingTexts.push({
            x: target.x,
            y: target.y - 24,
            vy: -38,
            text: `${ev.damage}${ev.isCrit ? ' CRIT!' : ''}`,
            color: ev.isCrit ? '#FDE047' : '#FCA5A5',
            life: 0.85,
            maxLife: 0.85,
            scale: ev.isCrit ? 1.35 : 1.05,
          });
        }
      }
    });

    const unsubPvpEnd = multiplayerService.onPvPMatchEnded((notice) => {
      setPvpResult(notice);
      if (engineRef.current) {
        engineRef.current.setPaused(true);
      }
      audioEngine.playUiClick();
    });

    const unsubWbDefeated = multiplayerService.onWorldBossDefeated((summary) => {
      setWbVictoryBanner(summary);
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void recordWorldBossVictory(auth.currentUser, summary).catch(() => {
          // Non-fatal if another participant logged first
        });
      }
      window.setTimeout(() => {
        setWbVictoryBanner((curr) =>
          curr?.bossInstanceId === summary.bossInstanceId ? null : curr
        );
      }, 9000);
    });

    const unsubRemoteDragon = multiplayerService.onRemoteDragonSkill((ev) => {
      const eng = engineRef.current;
      if (!eng) return;
      const dDef = DRAGON_EGG_MAP[ev.dragonId];
      const skill =
        DRAGON_SKILLS_MAP[ev.dragonId].find((s) => s.slot === ev.skillSlot) ??
        DRAGON_SKILLS_MAP[ev.dragonId][0];
      eng.rings.push({
        x: ev.x,
        y: ev.y,
        startRadius: 18,
        endRadius: ev.skillSlot === 3 ? 210 : ev.skillSlot === 2 ? 155 : 115,
        color: dDef.glowColor,
        life: 0.52,
        maxLife: 0.52,
        lineWidth: ev.skillSlot === 3 ? 7 : 4.5,
      });
      eng.floatingTexts.push({
        x: ev.x,
        y: ev.y - 26,
        vy: -34,
        text: `${dDef.dragonName}: ${skill.name}`,
        color: dDef.glowColor,
        life: 1.05,
        maxLife: 1.05,
        scale: ev.skillSlot === 3 ? 1.25 : 1.05,
      });
    });

    return () => {
      unsubSnap();
      unsubPvpDmg();
      unsubPvpEnd();
      unsubWbDefeated();
      unsubRemoteDragon();
    };
  }, [activeMultiplayerMatch]);

  useEffect(() => {
    finishedOnceRef.current = false;
    prevEngineDamageRef.current = 0;
    lastPvpStrikeSentRef.current = 0;
    joystickVecRef.current = { x: 0, y: 0 };
    keysRef.current.clear();
    specialQueuedRef.current = false;
    basicAttackHeldRef.current = false;
    dodgeQueuedRef.current = false;
    skillQueuedRef.current = null;
    toggleMountQueuedRef.current = false;
    mountTakeoffQueuedRef.current = false;
    mountLandQueuedRef.current = false;
    mountAscendHeldRef.current = false;
    mountDescendHeldRef.current = false;
    mountBoostHeldRef.current = false;
    mountJumpQueuedRef.current = false;
    mountSkillQueuedRef.current = false;
    mountAttackHeldRef.current = false;
    setNpcModalOpen(false);
    setMapModalOpen(false);

    const effectiveStats = getCombinedHeroCombatStats(profile, profile.selectedHeroId);
    const activeDragonId = profile.campaign.activeDragonId;
    const activeDragonState = activeDragonId ? profile.campaign.dragons[activeDragonId] : null;
    const activeDragon =
      activeDragonId && activeDragonState?.unlocked
        ? {
            dragonId: activeDragonId,
            level: activeDragonState.level,
            training: activeDragonState.training,
          }
        : null;

    const effectiveCampaignStage =
      campaignStageConfig ??
      (activeMultiplayerMatch?.campaignStageId
        ? {
            stageId: activeMultiplayerMatch.campaignStageId,
            difficulty: activeMultiplayerMatch.campaignDifficulty ?? 'normal',
            isFirstClear:
              !profile.campaign.narrative?.completedStages?.[
                activeMultiplayerMatch.campaignStageId
              ],
          }
        : null);

    const isCampaignRegion =
      !effectiveCampaignStage && Boolean(map.isCampaignRegion && map.eggId);
    const campaignRegionId = isCampaignRegion ? (map.id as CampaignRegionId) : null;
    const isSurvivalMode =
      profile.selectedGameMode === 'survival' &&
      !effectiveCampaignStage &&
      !isCampaignRegion &&
      !activeMultiplayerMatch;
    const eco = normalizeEconomyState(profile.economy);
    const eggAlreadyOwned =
      isCampaignRegion && map.eggId
        ? profile.campaign.eggs[map.eggId].status !== 'not_found'
        : false;

    if (campaignRegionId && !effectiveCampaignStage) {
      void multiplayerService.startExpeditionSession(profile.playerId, campaignRegionId);
    }

    const engine = new DarkoriaEngine({
      heroId: profile.selectedHeroId,
      heroLevel: profile.heroLevels[profile.selectedHeroId] ?? 1,
      equippedPowerPct: getHeroEquippedPowerPct(profile),
      mapId: profile.selectedMapId,
      effectiveStats,
      settings: profile.settings,
      activeDragon,
      eggAlreadyOwned,
      isSurvivalMode,
      isPvpArena: activeMultiplayerMatchRef.current?.mode === 'pvp_arena',
      isSafeZone: Boolean(openWorldTile?.isSafeZone),
      isOpenWorld: Boolean(openWorldTile),
      worldSize: openWorldTile?.worldSizePx,
      openWorldTile: openWorldTile ?? null,
      initialSpawn: openWorldInitialSpawn ?? undefined,
      initialMountState: initialMountState ?? undefined,
      initialSessionState: initialSessionState ?? undefined,
      onOpenWorldResourceGathered: (payload) => {
        onOpenWorldResourceGatheredRef.current?.(payload);
      },
      onOpenWorldGroupDefeated: (payload) => {
        onOpenWorldGroupDefeatedRef.current?.(payload);
      },
      onOpenWorldDefeat: () => {
        onOpenWorldDefeatRef.current?.();
      },
      onSeason2BossDefeated: (bossId, bossName) => {
        onSeason2BossDefeatedRef.current?.(bossId, bossName);
      },
      onSeason2SecretDiscovered: (secretId, title) => {
        onSeason2SecretDiscoveredRef.current?.(secretId, title);
      },
      weaponEnchantment: getEquippedWeaponEnchantment(profile),
      skillCooldownMultiplier: getActivePotionCooldownMultiplier(profile),
      loadoutPassives: getHeroLoadoutPassives(profile),
      dungeonKeysCount: eco.bag['spc_dungeon_key'] ?? 0,
      campaignStage: effectiveCampaignStage ?? undefined,
      onClueCollected: (regionId, clueIndex) => {
        void multiplayerService.recordClueFound(profile.playerId, regionId, clueIndex);
      },
      onGuardianDefeated: (regionId) => {
        void multiplayerService.recordGuardianDefeated(profile.playerId, regionId, false);
      },
      onEggCollected: (regionId, eggId, cluesFound) => {
        void (async () => {
          const verification = await multiplayerService.validateEggDiscovery(
            profile.playerId,
            regionId,
            eggId
          );
          const verified = Boolean(verification.ok && verification.verified);
          engineRef.current?.markEggServerVerified(
            verified,
            verification.signature
          );
          if (engineRef.current) {
            setHud(engineRef.current.getHudSnapshot());
          }
          if (!eggAlreadyOwned) onEggDiscoveredImmediate({
            eggId,
            regionId,
            cluesFoundIndices: cluesFound,
            serverVerified: verified,
            verificationSignature: verification.signature,
          });
        })();
      },
      onFinish: (result) => {
        if (finishedOnceRef.current) return;
        finishedOnceRef.current = true;
        onMatchFinished(result);
      },
    });

    engineRef.current = engine;
    engine.setActiveSeasonalEventModifiers(
      computeActiveSeasonalEventModifiers(
        activeSeasonalEvents,
        openWorldTile?.coords ?? null,
        openWorldTile?.biome ?? null
      )
    );
    if (isTransitionOverlayActiveRef.current) {
      engine.setPaused(true);
    }
    setHud(engine.getHudSnapshot());
    setDelayedHpPct(100);
    setDelayedBossHpPct(100);

    // Sistema de integridade gráfica e inicialização resiliente da cena Three.js 3D
    let unmounted = false;
    let rafId = 0;
    let rebuildRafId = 0;
    let cancelSoftPace: (() => void) | null = null;
    let rebuildQueued = false;
    let lastTime = performance.now();
    let lastTickCompletedAt = performance.now();
    let hudSyncAccum = 0;
    let minimapFrame = 0;
    let lastCssW = 0;
    let lastCssH = 0;

    const monitor = new GraphicsIntegrityMonitor(3);
    const unsubMonitor = monitor.subscribe((snap) => {
      if (!unmounted) {
        setGraphicsSnap(snap);
      }
    });
    const visualLoadout = resolveHeroVisualLoadout(profile.equipped, profile.inventory);

    const scheduleSceneRebuild = (reason: string) => {
      if (unmounted || rebuildQueued) return;
      rebuildQueued = true;
      const isContextRestore = reason === 'webglcontextrestored' || reason === 'visibility_resume_restored';
      if (!isContextRestore) {
        monitor.recordRecoveryAttempt();
      }
      monitor.setMode('rebuilding', `Reconstruindo cena 3D (${reason})`);
      rebuildRafId = window.requestAnimationFrame(() => {
        rebuildRafId = 0;
        rebuildQueued = false;
        if (unmounted) return;
        const ok = mountScene3D(true);
        if (ok && scene3DRef.current) {
          void scene3DRef.current.retryFailedAssets();
          lastTime = performance.now();
          scheduleNextFrame();
        }
      });
    };

    const mountScene3D = (forceDirect = false): boolean => {
      if (unmounted) return false;
      const mount = webglMountRef.current;
      if (!mount) return false;
      if (scene3DRef.current) {
        try {
          scene3DRef.current.dispose();
        } catch {
          // Isola falhas de limpeza para não impedir reconstrução
        }
        scene3DRef.current = null;
      }
      try {
        const nextScene = new DarkoriaScene3D(mount, engine, visualLoadout, {
          monitor,
          disableComposer: forceDirect,
          worldTile: openWorldTile ?? null,
          mountCosmetics: mountCosmeticsRef.current,
          heroSkinTint: (() => {
            const skin = getEquippedHeroSkin(profile, hero.id);
            return skin
              ? { primaryColor: skin.primaryColor, accentColor: skin.accentColor }
              : null;
          })(),
          dragonSkinTints: (() => {
            const equipped = skinCollectionOf(profile).equippedDragonSkins;
            const tints: Record<string, { primaryColor: string; accentColor: string }> = {};
            for (const [dragonId, skinId] of Object.entries(equipped)) {
              const def = skinId ? DRAGON_SKIN_MAP[skinId] : undefined;
              if (def) {
                tints[dragonId] = {
                  primaryColor: def.primaryColor,
                  accentColor: def.accentColor,
                };
              }
            }
            return tints;
          })(),
          onRequestSceneRebuild: (reason) => {
            scheduleSceneRebuild(reason);
          },
        });
        scene3DRef.current = nextScene;
        lastCssW = 0;
        lastCssH = 0;
        const w = mount.clientWidth || overlayCanvasRef.current?.clientWidth || window.innerWidth;
        const h = mount.clientHeight || overlayCanvasRef.current?.clientHeight || window.innerHeight;
        if (w > 1 && h > 1) {
          nextScene.resize(w, h, true);
        }
        monitor.recordRecoverySuccess(
          monitor.getMode(),
          forceDirect ? 'Cena 3D iniciada em modo WebGL direto' : 'Cena 3D inicializada'
        );
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        scene3DRef.current = null;
        if (!forceDirect && !/creating WebGL context/i.test(msg)) {
          monitor.reportRecoveredAnomaly(
            'SHADER_OR_FBO_ERROR',
            `Falha ao montar pós-processamento HDR: ${msg}`,
            'Tentando inicialização segura sem pós-processamento'
          );
          return mountScene3D(true);
        }
        monitor.markUnrecoverable('WEBGL_UNSUPPORTED', `WebGL 3D indisponível: ${msg}`);
        if (!activeMultiplayerMatchRef.current && !engine.isFinished) {
          engine.setPaused(true);
          setHud(engine.getHudSnapshot());
        }
        return false;
      }
    };

    mountScene3D(false);

    manualRecoverSceneRef.current = () => {
      if (unmounted) return;
      audioEngine.playUiClick();
      glbAssetManager.invalidateGpuResourcesForContextLoss();
      monitor.resetAllForManualRetry();
      rebuildQueued = false;
      if (rebuildRafId) {
        window.cancelAnimationFrame(rebuildRafId);
        rebuildRafId = 0;
      }
      const ok = mountScene3D(false);
      if (ok && scene3DRef.current) {
        void scene3DRef.current.retryFailedAssets();
        if (!activeMultiplayerMatchRef.current && !npcModalOpenRef.current && !mapModalOpenRef.current) {
          engine.setPaused(false);
          setHud(engine.getHudSnapshot());
        }
      }
      lastTime = performance.now();
      scheduleNextFrame();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingInField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTypingInField) {
        if (e.key === 'Escape') {
          target.blur();
          setMpChatOpen(false);
        }
        return;
      }

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
      } else if (k === 'j') {
        basicAttackHeldRef.current = true;
      } else if (k === 'shift' || k === 'k') {
        e.preventDefault();
        if (k === 'shift' && engine.isPlayerMounted()) {
          mountBoostHeldRef.current = true;
        } else {
          dodgeQueuedRef.current = true;
        }
      } else if (k === '1' || k === 'q') {
        e.preventDefault();
        skillQueuedRef.current = 1;
      } else if (k === '2' || k === 'e') {
        e.preventDefault();
        skillQueuedRef.current = 2;
      } else if (k === '3' || k === 'f') {
        e.preventDefault();
        skillQueuedRef.current = 3;
      } else if (k === '4' || k === 'r') {
        e.preventDefault();
        skillQueuedRef.current = 4;
      } else if (k === 'c') {
        e.preventDefault();
        toggleMountQueuedRef.current = true;
      } else if (k === 'x') {
        e.preventDefault();
        mountSkillQueuedRef.current = true;
      } else if (k === 'h') {
        e.preventDefault();
        mountLandQueuedRef.current = true;
      } else if (k === 'b') {
        e.preventDefault();
        mountJumpQueuedRef.current = true;
      } else if (k === 'z') {
        e.preventDefault();
        mountDescendHeldRef.current = true;
      } else if (k === 'enter') {
        if (
          engine.getHudSnapshot().campaignStage?.activeDialogue &&
          !engine.pendingLevelUpChoices &&
          !engine.pendingEggDiscovery &&
          !engine.isFinished &&
          !npcModalOpenRef.current &&
          !mapModalOpenRef.current
        ) {
          e.preventDefault();
          engine.advanceCampaignDialogue();
          setHud(engine.getHudSnapshot());
        }
      } else if (k === ' ') {
        e.preventDefault();
        if (
          engine.getHudSnapshot().campaignStage?.activeDialogue &&
          !engine.pendingLevelUpChoices &&
          !engine.pendingEggDiscovery &&
          !engine.isFinished &&
          !npcModalOpenRef.current &&
          !mapModalOpenRef.current
        ) {
          engine.advanceCampaignDialogue();
          setHud(engine.getHudSnapshot());
        } else if (engine.isPlayerMounted()) {
          mountAscendHeldRef.current = true;
          if (!engine.isPlayerAirborneMounted()) {
            mountTakeoffQueuedRef.current = true;
          }
        } else {
          specialQueuedRef.current = true;
        }
      } else if (k === 'v') {
        e.preventDefault();
        dragonCommandQueuedRef.current = true;
      } else if (k === 'g') {
        if (!engine.pendingLevelUpChoices && !engine.pendingEggDiscovery && !engine.isFinished) {
          const snap = engine.getHudSnapshot();
          if (snap.openWorld.npc?.nearby && !npcModalOpenRef.current && !mapModalOpenRef.current) {
            e.preventDefault();
            audioEngine.playUiClick();
            engine.setPaused(true);
            setNpcModalOpen(true);
            setHud(engine.getHudSnapshot());
          } else if (snap.openWorld.portal?.nearby && !npcModalOpenRef.current && !mapModalOpenRef.current) {
            e.preventDefault();
            engine.activateDungeonPortal();
            setHud(engine.getHudSnapshot());
          } else if (
            nearbyPortalGateRef.current &&
            !nearbyPortalGateRef.current.reacendeEm &&
            !worldTransitionTriggeredRef.current &&
            !isTransitionOverlayActiveRef.current &&
            !npcModalOpenRef.current &&
            !mapModalOpenRef.current
          ) {
            e.preventDefault();
            const gate = nearbyPortalGateRef.current;
            worldTransitionTriggeredRef.current = true;
            setNearbyPortalGate(null);
            onWorldTileTransitionRef.current?.(
              gate.tile.coords,
              gate.dir,
              engine.getActiveMountTransferState(),
              gate.tile,
              engine.getSessionTransferState()
            );
          }
        }
      } else if (k === 'm') {
        if (!engine.pendingLevelUpChoices && !engine.pendingEggDiscovery && !engine.isFinished && !npcModalOpenRef.current) {
          e.preventDefault();
          audioEngine.playUiClick();
          const nextOpen = !mapModalOpenRef.current;
          setMapModalOpen(nextOpen);
          engine.setPaused(nextOpen);
          setHud(engine.getHudSnapshot());
        }
      } else if (k === 'escape' || k === 'p') {
        if (npcModalOpenRef.current) {
          setNpcModalOpen(false);
          engine.setPaused(false);
          setHud(engine.getHudSnapshot());
        } else if (mapModalOpenRef.current) {
          setMapModalOpen(false);
          engine.setPaused(false);
          setHud(engine.getHudSnapshot());
        } else if (!engine.pendingLevelUpChoices && !engine.isFinished) {
          engine.setPaused(!engine.isPaused);
          setHud(engine.getHudSnapshot());
        }
      } else if (k === '=' || k === '+') {
        scene3DRef.current?.adjustZoom(-0.08);
      } else if (k === '-' || k === '_') {
        scene3DRef.current?.adjustZoom(0.08);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      if (k === 'j') {
        basicAttackHeldRef.current = false;
      } else if (k === ' ') {
        mountAscendHeldRef.current = false;
      } else if (k === 'z') {
        mountDescendHeldRef.current = false;
      } else if (k === 'shift') {
        mountBoostHeldRef.current = false;
      }
    };

    const handleWindowBlur = () => {
      keysRef.current.clear();
      basicAttackHeldRef.current = false;
      mountAscendHeldRef.current = false;
      mountDescendHeldRef.current = false;
      mountBoostHeldRef.current = false;
      joystickVecRef.current = { x: 0, y: 0 };
    };

    const handleWheel = (e: WheelEvent) => {
      if (!scene3DRef.current) return;
      scene3DRef.current.adjustZoom(e.deltaY > 0 ? 0.06 : -0.06);
    };

    const handleResize = () => {
      const mount = webglMountRef.current;
      if (mount && scene3DRef.current) {
        const w = mount.clientWidth || window.innerWidth;
        const h = mount.clientHeight || window.innerHeight;
        if (w > 1 && h > 1) {
          scene3DRef.current.resize(w, h, true);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        keysRef.current.clear();
        basicAttackHeldRef.current = false;
        mountAscendHeldRef.current = false;
        mountDescendHeldRef.current = false;
        mountBoostHeldRef.current = false;
        aimVecRef.current = { x: 0, y: 0 };
        defendHeldRef.current = false;
        joystickVecRef.current = { x: 0, y: 0 };
        if (
          !activeMultiplayerMatchRef.current &&
          !engine.isFinished &&
          !engine.isPaused &&
          !engine.pendingLevelUpChoices &&
          !engine.pendingEggDiscovery
        ) {
          engine.setPaused(true);
          setHud(engine.getHudSnapshot());
        }
        return;
      }

      lastTime = performance.now();
      handleResize();
      const activeScene = scene3DRef.current;
      const gl = activeScene?.renderer.getContext();
      if (gl && !gl.isContextLost?.() && monitor.isContextLost()) {
        scheduleSceneRebuild('visibility_resume_restored');
      }
      scheduleNextFrame();
    };

    const handlePageShow = () => {
      lastTime = performance.now();
      handleResize();
      scheduleNextFrame();
    };

    let mountResizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && webglMountRef.current) {
      mountResizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || !scene3DRef.current) return;
        const { width, height } = entry.contentRect;
        if (width > 1 && height > 1) {
          scene3DRef.current.resize(width, height);
        }
      });
      mountResizeObserver.observe(webglMountRef.current);
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('resize', handleResize);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    function scheduleNextFrame() {
      if (unmounted || engine.isFinished) return;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (cancelSoftPace) {
        cancelSoftPace();
        cancelSoftPace = null;
      }
      const activeScene = scene3DRef.current;
      if (activeScene && activeScene.isSoftwareGl) {
        cancelSoftPace = activeScene.afterSoftwareDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    }

    const tick = () => {
      rafId = 0;
      cancelSoftPace = null;
      if (unmounted) return;
      try {
        const now = performance.now();
        const liveSettings = settingsRef.current;
        const minFrameMs = (liveSettings.targetFps ?? 60) <= 30 ? 1000 / 31.5 : 0;
        const elapsedMs = now - lastTime;
        if (minFrameMs > 0 && elapsedMs < minFrameMs) {
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, Number.isFinite(elapsedMs) ? elapsedMs / 1000 : 0.016));
        lastTime = now;

        // Combine virtual joystick + keyboard controls seamlessly
        let kx = 0;
        let ky = 0;
        const keys = keysRef.current;
        if (keys.has('a') || keys.has('arrowleft')) kx -= 1;
        if (keys.has('d') || keys.has('arrowright')) kx += 1;
        if (keys.has('w') || keys.has('arrowup')) ky -= 1;
        if (keys.has('s') || keys.has('arrowdown')) ky += 1;

        const jv = joystickVecRef.current;
        const moveX = Math.abs(jv.x) > 0.02 || Math.abs(jv.y) > 0.02 ? jv.x : kx;
        const moveY = Math.abs(jv.x) > 0.02 || Math.abs(jv.y) > 0.02 ? jv.y : ky;

        const castSpecial = specialQueuedRef.current;
        specialQueuedRef.current = false;

        const dodge = dodgeQueuedRef.current;
        dodgeQueuedRef.current = false;

        const castSkillIndex = skillQueuedRef.current;
        skillQueuedRef.current = null;

        const commandDragon = dragonCommandQueuedRef.current;
        dragonCommandQueuedRef.current = false;

        const commandDragonSkill = dragonSkillQueuedRef.current;
        dragonSkillQueuedRef.current = null;

        const toggleMount = toggleMountQueuedRef.current;
        toggleMountQueuedRef.current = false;

        const mountTakeoff = mountTakeoffQueuedRef.current;
        mountTakeoffQueuedRef.current = false;

        const mountLand = mountLandQueuedRef.current;
        mountLandQueuedRef.current = false;

        const mountJump = mountJumpQueuedRef.current;
        mountJumpQueuedRef.current = false;

        const mountSkill = mountSkillQueuedRef.current;
        mountSkillQueuedRef.current = false;

        const mountAttack = mountAttackHeldRef.current;

        const altitudeDelta =
          (mountAscendHeldRef.current ? 1 : 0) - (mountDescendHeldRef.current ? 1 : 0);

        try {
          engine.step(dt, {
            tick: engine.tick + 1,
            playerId: profile.playerId,
            moveX,
            moveY,
            aimX: aimVecRef.current.x,
            aimY: aimVecRef.current.y,
            castSpecial,
            basicAttack: basicAttackHeldRef.current,
            defend: defendHeldRef.current,
            dodge,
            castSkillIndex,
            commandDragon,
            commandDragonSkill,
            toggleMount,
            mountTakeoff,
            mountLand,
            altitudeDelta,
            mountBoost: mountBoostHeldRef.current,
            mountJump,
            mountSkill,
            mountAttack,
          });
        } catch (stepErr) {
          const msg = stepErr instanceof Error ? stepErr.message : String(stepErr);
          monitor.reportRecoveredAnomaly(
            'RENDER_EXCEPTION',
            `Exceção isolada na simulação de combate: ${msg}`,
            'Loop de renderização 3D mantido ativo'
          );
        }

        // Portal-only Open World transitions:
        // Automatic border/edge crossing is completely disabled. Players must step onto
        // one of the visible 3D rune portals (after a 2.2s entry cooldown) and confirm.
        if (
          openWorldTile &&
          !worldTransitionTriggeredRef.current &&
          !isTransitionOverlayActiveRef.current &&
          !engine.isPaused &&
          !engine.isFinished &&
          engine.elapsedSec >= 2.2
        ) {
          const ws = engine.worldSize;
          const mid = ws * 0.5;
          const portalRadius = 148;
          const portalDefs: Array<{ dir: WorldEdgeDirection; x: number; y: number }> = [
            { dir: 'north', x: mid, y: 102 },
            { dir: 'south', x: mid, y: ws - 102 },
            { dir: 'east', x: ws - 102, y: mid },
            { dir: 'west', x: 102, y: mid },
          ];
          let found: { dir: WorldEdgeDirection; tile: WorldMapTile; reacendeEm: number | null } | null = null;
          let nearLockedTargetId: string | null = null;
          for (const p of portalDefs) {
            const targetId = openWorldTile.neighbors[p.dir];
            if (!targetId) continue;
            const dist = Math.hypot(engine.player.x - p.x, engine.player.y - p.y);
            if (dist <= portalRadius) {
              if (openWorldTile.continentId === 'despertar_dos_ceus') {
                const check = canTraverseSeason2Edge(openWorldTile, p.dir);
                if (!check.allowed) {
                  nearLockedTargetId = check.targetTile?.id ?? targetId;
                  if (sealedBorderNoticeIdRef.current !== nearLockedTargetId) {
                    sealedBorderNoticeIdRef.current = nearLockedTargetId;
                    setExplorationToast(
                      check.reason ?? 'Limite geográfico do continente.'
                    );
                  }
                  break;
                }
                if (check.targetTile) {
                  found = {
                    dir: p.dir,
                    tile: check.targetTile,
                    reacendeEm: portalReigniteAt(
                      profileRef.current,
                      openWorldTile.id,
                      check.targetTile.id
                    ),
                  };
                  break;
                }
              } else {
                const targetTile = getWorldTileById(targetId);
                if (targetTile) {
                  found = {
                    dir: p.dir,
                    tile: targetTile,
                    reacendeEm: portalReigniteAt(
                      profileRef.current,
                      openWorldTile.id,
                      targetTile.id
                    ),
                  };
                  break;
                }
              }
            }
          }
          if (!nearLockedTargetId) {
            sealedBorderNoticeIdRef.current = null;
          }
          const prev = nearbyPortalGateRef.current;
          if (
            found?.dir !== prev?.dir ||
            found?.tile.id !== prev?.tile.id ||
            found?.reacendeEm !== prev?.reacendeEm
          ) {
            setNearbyPortalGate(found);
          }
        } else if (nearbyPortalGateRef.current !== null) {
          setNearbyPortalGate(null);
        }

        // Live WebSocket Multiplayer Sync (3D Remote Avatars + World Boss Damage + PvP Strikes)
        const liveMatch = activeMultiplayerMatchRef.current;
        if (liveMatch) {
          try {
            const speedMag = Math.hypot(engine.player.vx, engine.player.vy);
            const animState =
              engine.player.invulnerableTimer > 0.05
                ? 'dodge'
                : castSkillIndex
                  ? 'skill'
                  : engine.player.swingAnimTimer > 0.02
                    ? 'attack'
                    : speedMag > 16
                      ? 'run'
                      : 'idle';

            multiplayerService.sendPlayerCombatState({
              x: engine.player.x,
              y: engine.player.y,
              facingAngle: engine.player.facingAngle,
              hp: Math.round(engine.player.hp),
              maxHp: Math.round(engine.player.maxHp),
              level: engine.player.level,
              animState,
              isAttacking: engine.player.swingAnimTimer > 0.02,
              activeSkillSlot: castSkillIndex ?? null,
              activeDragonSkillSlot: commandDragonSkill ?? null,
              mountPhase: engine.companion?.mountPhase ?? null,
              mountAltitude: engine.companion?.mountAltitude ?? 0,
              kills: engine.kills,
            });

            if (commandDragonSkill && engine.companion) {
              multiplayerService.sendDragonSkillCast(
                engine.companion.dragonId,
                commandDragonSkill,
                engine.companion.x,
                engine.companion.y
              );
            }

            if (liveMatch.mode === 'world_boss') {
              const totalDmg = Math.round(engine.damageDealt);
              const deltaDmg = totalDmg - prevEngineDamageRef.current;
              if (deltaDmg > 0) {
                prevEngineDamageRef.current = totalDmg;
                multiplayerService.sendWorldBossHit(deltaDmg, false);
              }
            }

            if (
              liveMatch.mode === 'pvp_arena' &&
              engine.player.hp > 0 &&
              (engine.player.swingAnimTimer > 0.05 || castSkillIndex !== null || castSpecial)
            ) {
              const nowMs = performance.now();
              if (nowMs - lastPvpStrikeSentRef.current >= 240) {
                const remotes = multiplayerService.getRemotePlayers();
                const strikeRange = Math.max(150, engine.player.range + 40);
                const isAoeSkill = castSkillIndex === 3 || castSkillIndex === 4 || castSpecial;
                for (const rival of remotes) {
                  if (!rival.isEnemyInPvP || rival.hp <= 0) continue;
                  const dx = rival.x - engine.player.x;
                  const dy = rival.y - engine.player.y;
                  const dist = Math.hypot(dx, dy);
                  if (dist > strikeRange) continue;

                  const angleToRival = Math.atan2(dy, dx);
                  let angleDiff = angleToRival - engine.player.facingAngle;
                  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

                  if (isAoeSkill || dist < 58 || Math.abs(angleDiff) <= 1.25) {
                    lastPvpStrikeSentRef.current = nowMs;
                    const isCrit = Math.random() < engine.player.critChance;
                    const mult = castSkillIndex === 4 ? 1.9 : castSkillIndex ? 1.4 : 1.0;
                    const rawDmg = Math.round(
                      engine.player.damage * mult * (isCrit ? engine.player.critMultiplier : 1)
                    );
                    multiplayerService.sendPvPHit(
                      rival.clientId,
                      rawDmg,
                      isCrit,
                      castSkillIndex ? `Habilidade ${castSkillIndex}` : 'Ataque'
                    );
                    break;
                  }
                }
              }
            }
          } catch {
            // Isola falhas de rede/sincronização multiplayer para nunca interromper o render 3D
          }
        }

        const mountEl = webglMountRef.current;
        const overlayCanvas = overlayCanvasRef.current;
        const cssW = mountEl?.clientWidth || overlayCanvas?.clientWidth || window.innerWidth;
        const cssH = mountEl?.clientHeight || overlayCanvas?.clientHeight || window.innerHeight;
        const activeScene = scene3DRef.current;

        if (activeScene) {
          try {
            if (openWorldTile && !liveMatch) {
              const spd = Math.hypot(engine.player.vx, engine.player.vy);
              const anim = engine.player.swingAnimTimer > 0.05 ? 'attack' : spd > 22 ? 'run' : 'idle';
              multiplayerService.sendMapMove(
                engine.player.x,
                engine.player.y,
                engine.player.facingAngle,
                anim,
                engine.companion?.mountPhase ?? null,
                engine.companion?.mountAltitude ?? 0
              );
            }
            if (liveMatch || openWorldTile) {
              activeScene.syncRemotePlayers(
                multiplayerService.getRemotePlayers(),
                dt,
                engine.elapsedSec
              );
            }
            if ((cssW !== lastCssW || cssH !== lastCssH) && cssW > 1 && cssH > 1) {
              lastCssW = cssW;
              lastCssH = cssH;
              activeScene.resize(cssW, cssH);
            }
            activeScene.syncAndRender(engine, dt);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            const directive = monitor.reportRenderFailure('RENDER_EXCEPTION', msg);
            if (directive === 'rebuild_scene') {
              scheduleSceneRebuild('tick_render_exception');
            } else if (directive === 'unrecoverable' && !activeMultiplayerMatchRef.current && !engine.isFinished) {
              engine.setPaused(true);
            }
          }
        }

        const isMobileViewport = viewportLayoutRef.current.isTouch || cssW <= 920;
        // Overlay 2D em tela cheia a cada frame: DPR alto aqui pesa tanto
        // quanto o 3D em aparelho fraco (números de dano não precisam de 1.5x).
        const ecoHud = isEcoPerformanceMode(settingsRef.current.performanceMode);
        const maxHudDpr = ecoHud
            ? 0.7
            : isMobileViewport
              ? 1.0
              : 2;

        if (overlayCanvas && cssW > 0 && cssH > 0) {
          try {
            const resScale = settingsRef.current.resolutionScale ?? 1.0;
            const adaptiveMult = activeScene ? activeScene.getAdaptiveQualityState().scaleMultiplier : 1.0;
            const dpr = Math.min(
              maxHudDpr,
              Math.max(0.6, (window.devicePixelRatio || 1) * resScale * adaptiveMult)
            );
            const targetW = Math.round(cssW * dpr);
            const targetH = Math.round(cssH * dpr);
            if (overlayCanvas.width !== targetW || overlayCanvas.height !== targetH) {
              overlayCanvas.width = targetW;
              overlayCanvas.height = targetH;
            }
            const ctx = overlayCanvas.getContext('2d');
            if (ctx) {
              ctx.save();
              ctx.scale(dpr, dpr);
              if (activeScene && !monitor.isContextLost() && monitor.getMode() !== 'failed') {
                try {
                  activeScene.renderOverlay2D(ctx, engine, cssW, cssH, false);
                } catch {
                  ctx.clearRect(0, 0, cssW, cssH);
                }
              } else {
                // Não mascara falhas de WebGL com desenho 2D falso; o painel de recuperação orienta o jogador
                ctx.clearRect(0, 0, cssW, cssH);
              }
              ctx.restore();
            }
          } catch {
            // Protege o loop caso overlay 2D falhe momentaneamente
          }
        }

        const minimapCanvas = minimapCanvasRef.current;
        minimapFrame += 1;
        // Minimapa não precisa redesenhar a 60 FPS; a cada 3 frames no celular.
        if (minimapCanvas && (!isMobileViewport || minimapFrame % (ecoHud ? 5 : 3) === 0)) {
          try {
            const mCssSize = minimapCanvas.clientWidth || 72;
            const mDpr = Math.min(isMobileViewport ? 1 : 2, Math.max(1, window.devicePixelRatio || 1));
            const mTarget = Math.round(mCssSize * mDpr);
            if (minimapCanvas.width !== mTarget || minimapCanvas.height !== mTarget) {
              minimapCanvas.width = mTarget;
              minimapCanvas.height = mTarget;
            }
            const mCtx = minimapCanvas.getContext('2d');
            if (mCtx) {
              mCtx.save();
              mCtx.scale(mDpr, mDpr);
              if (activeScene) {
                try {
                  activeScene.renderMinimapStandalone(mCtx, engine, mCssSize);
                } catch {
                  renderFallbackMinimap(mCtx, engine, mCssSize);
                }
              } else {
                renderFallbackMinimap(mCtx, engine, mCssSize);
              }
              mCtx.restore();
            }
          } catch {
            // Protege o loop caso minimapa falhe momentaneamente
          }
        }

        hudSyncAccum += dt;
        if (hudSyncAccum >= (ecoHud ? 0.14 : 0.08) || engine.pendingLevelUpChoices || monitor.getMode() === 'failed') {
          hudSyncAccum = 0;
          try {
            setHud(engine.getHudSnapshot());
          } catch {
            // Mantém render 3D vivo mesmo se snapshot de HUD falhar
          }
        }
      } finally {
        lastTickCompletedAt = performance.now();
        scheduleNextFrame();
      }
    };

    // Watchdog contínuo contra travamento de requestAnimationFrame, colapso 0x0, perda prolongada de contexto ou canvas desconectado
    let contextLostAt: number | null = null;
    const watchdogIntervalId = window.setInterval(() => {
      if (unmounted || engine.isFinished) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const mount = webglMountRef.current;
      const activeScene = scene3DRef.current;
      if (!activeScene && mount && monitor.getMode() !== 'failed' && !rebuildQueued) {
        const mw = mount.clientWidth || window.innerWidth;
        const mh = mount.clientHeight || window.innerHeight;
        if (mw > 1 && mh > 1) {
          mountScene3D(false);
        }
      } else if (activeScene) {
        const stats = activeScene.getRenderStats();
        if (stats.contextLost) {
          if (contextLostAt === null) {
            contextLostAt = performance.now();
          } else if (
            performance.now() - contextLostAt > 800 &&
            monitor.getMode() !== 'failed' &&
            !rebuildQueued
          ) {
            contextLostAt = null;
            glbAssetManager.invalidateGpuResourcesForContextLoss();
            scheduleSceneRebuild('context_lost_timeout');
          }
          return;
        }
        contextLostAt = null;

        if (!stats.disposed) {
          const mw = mount?.clientWidth || window.innerWidth;
          const mh = mount?.clientHeight || window.innerHeight;
          if ((stats.width <= 1 || stats.height <= 1) && mw > 1 && mh > 1) {
            activeScene.resize(mw, mh, true);
          }
          if (!stats.domConnected && !rebuildQueued) {
            scheduleSceneRebuild('watchdog_canvas_detached');
          }
        }
      }

      if (
        !monitor.isContextLost() &&
        monitor.getMode() !== 'failed' &&
        performance.now() - lastTickCompletedAt > 1800
      ) {
        monitor.reportRecoveredAnomaly(
          'RAF_STALLED',
          'Ciclo requestAnimationFrame interrompido durante o combate.',
          'Loop de renderização 3D reiniciado automaticamente'
        );
        lastTime = performance.now();
        lastTickCompletedAt = lastTime;
        scheduleNextFrame();
      }
    }, 500);

    scheduleNextFrame();

    return () => {
      unmounted = true;
      manualRecoverSceneRef.current = null;
      window.clearInterval(watchdogIntervalId);
      unsubMonitor();
      cancelAnimationFrame(rafId);
      if (rebuildRafId) {
        window.cancelAnimationFrame(rebuildRafId);
      }
      if (cancelSoftPace) cancelSoftPace();
      mountResizeObserver?.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (scene3DRef.current) {
        try {
          scene3DRef.current.dispose();
        } catch {
          // Ignora falha ao desmontar renderer
        }
        scene3DRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchKey]);

  const handleTogglePause = useCallback(() => {
    const eng = engineRef.current;
    if (!eng || eng.pendingLevelUpChoices || eng.pendingEggDiscovery || eng.isFinished) return;
    audioEngine.playUiClick();
    if (npcModalOpenRef.current) {
      setNpcModalOpen(false);
      eng.setPaused(false);
      setHud(eng.getHudSnapshot());
      return;
    }
    if (mapModalOpenRef.current) {
      setMapModalOpen(false);
      eng.setPaused(false);
      setHud(eng.getHudSnapshot());
      return;
    }
    eng.setPaused(!eng.isPaused);
    setHud(eng.getHudSnapshot());
  }, []);

  const handleOpenNpcDialogue = useCallback(() => {
    const eng = engineRef.current;
    if (!eng || eng.isFinished || eng.pendingLevelUpChoices || eng.pendingEggDiscovery) return;
    audioEngine.playUiClick();
    eng.setPaused(true);
    setNpcModalOpen(true);
    setHud(eng.getHudSnapshot());
  }, []);

  const handleCloseNpcDialogue = useCallback(() => {
    const eng = engineRef.current;
    audioEngine.playUiClick();
    setNpcModalOpen(false);
    if (eng && !eng.isFinished) {
      eng.setPaused(false);
      setHud(eng.getHudSnapshot());
    }
  }, []);

  const handleAcceptNpcQuest = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.acceptNpcQuest();
    setNpcModalOpen(false);
    eng.setPaused(false);
    setHud(eng.getHudSnapshot());
  }, []);

  const handleActivatePortal = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.activateDungeonPortal();
    setHud(eng.getHudSnapshot());
  }, []);

  const handleToggleTacticalMap = useCallback(() => {
    const eng = engineRef.current;
    if (!eng || eng.isFinished || eng.pendingLevelUpChoices || eng.pendingEggDiscovery || npcModalOpenRef.current) return;
    audioEngine.playUiClick();
    const nextOpen = !mapModalOpenRef.current;
    if (!nextOpen) {
      onConsumeFocusedEventCoords?.();
    }
    setMapModalOpen(nextOpen);
    eng.setPaused(nextOpen);
    setHud(eng.getHudSnapshot());
  }, [onConsumeFocusedEventCoords]);

  const handlePickEvolution = useCallback((id: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.selectEvolution(id);
    setHud(eng.getHudSnapshot());
  }, []);

  const handleDismissEggDiscovery = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    audioEngine.playUiClick();
    eng.dismissEggDiscovery();
    setHud(eng.getHudSnapshot());
  }, []);

  const handleAdvanceCampaignDialogue = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.advanceCampaignDialogue();
    setHud(eng.getHudSnapshot());
  }, []);

  const handleSkipCampaignDialogues = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.skipCampaignDialogues();
    setHud(eng.getHudSnapshot());
  }, []);

  const handleTriggerDodge = useCallback(() => {
    dodgeQueuedRef.current = true;
  }, []);

  const handleTriggerSkill = useCallback((slot: 1 | 2 | 3 | 4) => {
    skillQueuedRef.current = slot;
  }, []);

  const handleZoomIn = useCallback(() => {
    scene3DRef.current?.adjustZoom(-0.1);
  }, []);

  const handleZoomOut = useCallback(() => {
    scene3DRef.current?.adjustZoom(0.1);
  }, []);

  const handleToggleChat = useCallback(() => {
    audioEngine.playUiClick();
    setMpChatOpen((v) => !v);
  }, []);

  const handleTriggerDragonCommand = useCallback(() => {
    dragonCommandQueuedRef.current = true;
  }, []);

  const handleTriggerDragonSkill = useCallback((slot: 1 | 2 | 3) => {
    dragonSkillQueuedRef.current = slot;
  }, []);

  const handleToggleMount = useCallback(() => {
    toggleMountQueuedRef.current = true;
  }, []);

  const handleMountTakeoff = useCallback(() => {
    mountTakeoffQueuedRef.current = true;
  }, []);

  const handleMountLand = useCallback(() => {
    mountLandQueuedRef.current = true;
  }, []);

  const handleMountAscendStart = useCallback(() => {
    mountAscendHeldRef.current = true;
  }, []);

  const handleMountAscendEnd = useCallback(() => {
    mountAscendHeldRef.current = false;
  }, []);

  const handleMountDescendStart = useCallback(() => {
    mountDescendHeldRef.current = true;
  }, []);

  const handleMountDescendEnd = useCallback(() => {
    mountDescendHeldRef.current = false;
  }, []);

  const handleMountBoostStart = useCallback(() => {
    mountBoostHeldRef.current = true;
  }, []);

  const handleMountBoostEnd = useCallback(() => {
    mountBoostHeldRef.current = false;
  }, []);

  const handleMountJump = useCallback(() => {
    mountJumpQueuedRef.current = true;
  }, []);

  const handleTriggerMountSkill = useCallback(() => {
    mountSkillQueuedRef.current = true;
  }, []);

  const handleTriggerMountAttack = useCallback(() => {
    mountAttackHeldRef.current = true;
  }, []);

  const handleTriggerMountAttackEnd = useCallback(() => {
    mountAttackHeldRef.current = false;
  }, []);

  const handleBasicAttackStart = useCallback(() => {
    basicAttackHeldRef.current = true;
  }, []);

  const handleBasicAttackEnd = useCallback(() => {
    basicAttackHeldRef.current = false;
  }, []);

  const handleAimVectorChange = useCallback((x: number, y: number) => {
    aimVecRef.current = { x, y };
  }, []);

  const handleDefendStart = useCallback(() => {
    defendHeldRef.current = true;
  }, []);

  const handleDefendEnd = useCallback(() => {
    defendHeldRef.current = false;
  }, []);

  const handleJoystickVectorChange = useCallback((x: number, y: number) => {
    joystickVecRef.current = { x, y };
  }, []);

  const handleOpenSettingsClick = useCallback(() => {
    if (!onOpenSettings) return;
    audioEngine.playUiClick();
    onOpenSettings();
  }, [onOpenSettings]);

  const handleRestartMatchClick = useCallback(() => {
    audioEngine.playUiClick();
    onRestartMatch();
  }, [onRestartMatch]);

  const handleReturnToMultiplayerClick = useCallback(() => {
    if (!onExitToMultiplayer) return;
    audioEngine.playUiClick();
    multiplayerService.returnToRoomLobby();
    onExitToMultiplayer();
  }, [onExitToMultiplayer]);

  const handleExitToMenuClick = useCallback(() => {
    if (
      !window.confirm(
        'Sair agora? O progresso desta partida será perdido.'
      )
    ) {
      return;
    }
    audioEngine.playUiClick();
    if (activeMultiplayerMatch) {
      multiplayerService.leaveRoom();
    }
    onExitToMenu();
  }, [activeMultiplayerMatch, onExitToMenu]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const bossHpPct = hud.bossActive
    ? Math.max(0, Math.min(100, (hud.bossActive.hp / Math.max(1, hud.bossActive.maxHp)) * 100))
    : 100;

  useEffect(() => {
    if (hpPct >= delayedHpPct) {
      setDelayedHpPct(hpPct);
      return;
    }
    const timer = window.setTimeout(() => setDelayedHpPct(hpPct), 220);
    return () => window.clearTimeout(timer);
  }, [hpPct, delayedHpPct]);

  useEffect(() => {
    if (!hud.bossActive) {
      setDelayedBossHpPct(100);
      return;
    }
    if (bossHpPct >= delayedBossHpPct) {
      setDelayedBossHpPct(bossHpPct);
      return;
    }
    const timer = window.setTimeout(() => setDelayedBossHpPct(bossHpPct), 200);
    return () => window.clearTimeout(timer);
  }, [bossHpPct, delayedBossHpPct, hud.bossActive]);

  const isFinalSeconds = !hud.isSurvival && hud.timeRemainingSec <= 15;
  const isLowHp = hpPct <= 25;
  const activePotionBuffs = useMemo(
    () => normalizeEconomyState(profile.economy).activePotionBuffs,
    [profile.economy]
  );
  const remotePlayerCount =
    activeMultiplayerMatch && activeMultiplayerMatch.mode !== 'world_boss'
      ? multiplayerService.getRemotePlayers().length
      : 0;

  const topRightLatencyLabel = openWorldTile
    ? rtSnapshot.connected
      ? rtSnapshot.pingMs !== null
        ? `${rtSnapshot.pingMs} ms`
        : 'Online'
      : rtSnapshot.reconnecting
        ? 'Reconectando...'
        : 'Offline'
    : null;

  return (
    <div
      id="game-hud"
      className="fixed inset-0 w-full max-w-[100vw] h-dvh box-border overflow-hidden overflow-x-hidden bg-[#07060B] game-surface"
    >
      {/* Dedicated Three.js 3D Isometric WebGL Viewport (UnrealBloomPass applies exclusively here) */}
      <div ref={webglMountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle Cinematic Dark Edge Vignette (adds depth without obstructing combat or HUD) */}
      <div
        className="pointer-events-none absolute inset-0 z-[5]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(5, 3, 12, 0) 58%, rgba(5, 3, 12, 0.22) 82%, rgba(4, 2, 10, 0.48) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Lightweight 2D Projection Overlay (Damage Numbers, Enemy HP Bars, Minimap — unaffected by 3D Bloom) */}
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 block w-full h-full z-10"
      />

      {/* 1. Left & Center Top Combat HUD — Reserves Safe Gutter for Unified Top-Right Column */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-40 box-border flex flex-col ${
          isCompactLandscape ? 'gap-1.5' : 'gap-1.5'
        }`}
        style={{
          paddingTop: isCompactLandscape
            ? 'max(6px, env(safe-area-inset-top, 0px))'
            : 'max(8px, env(safe-area-inset-top, 0px))',
          paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
        }}
      >
        {/* Row 1 (Left -> Center): Hero Portrait & Bars | Timer & Kills / Zone */}
        <div
          className={`w-full max-w-6xl mx-auto box-border ${
            onOpenSettings
              ? isTouch
                ? 'pr-[148px] md:pr-[196px]'
                : 'pr-[94px] md:pr-[196px]'
              : isTouch
                ? 'pr-[102px] md:pr-[168px]'
                : 'pr-[56px] md:pr-[168px]'
          }`}
        >
          <TopCombatHeader
            heroId={hero.id}
            heroName={hero.name}
            hp={hud.hp}
            maxHp={hud.maxHp}
            xp={hud.xp}
            xpToNext={hud.xpToNext}
            level={hud.level}
            kills={hud.kills}
            timeRemainingSec={hud.timeRemainingSec}
            shieldActiveSec={hud.shieldActiveSec}
            isSurvival={hud.isSurvival}
            survivalWave={hud.survivalWave}
            isOpenWorld={Boolean(openWorldTile)}
            openWorldLevelRange={
              openWorldTile ? `${openWorldTile.levelRange[0]}-${openWorldTile.levelRange[1]}` : undefined
            }
            openWorldIsSafeZone={Boolean(openWorldTile?.isSafeZone)}
            openWorldPlayersInMap={openWorldTile ? remotePlayerCount + 1 : undefined}
            fps={hud.fps}
            showFpsCounter={Boolean(profile.settings.showFpsCounter)}
            hpPct={hpPct}
            xpPct={xpPct}
            delayedHpPct={delayedHpPct}
            isLowHp={isLowHp}
            isFinalSeconds={isFinalSeconds}
            isLandscape={isLandscape}
            isTouch={isTouch}
            isCompactLandscape={isCompactLandscape}
            isMobilePortrait={isMobilePortrait}
            mapModalOpen={mapModalOpen}
            hasMultiplayerMatch={Boolean(activeMultiplayerMatch)}
            mpChatOpen={mpChatOpen}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onToggleMap={handleToggleTacticalMap}
            onRotateToLandscape={handleRotateToLandscape}
            onToggleChat={handleToggleChat}
            onTogglePause={handleTogglePause}
            hideRightControls
            hasCosmeticAura={Boolean(
              profile.premiumEconomy?.equippedCosmetics?.collectionAuraId ||
                profile.premiumEconomy?.equippedCosmetics?.heroSkins?.[hero.id] ||
                profile.premiumEconomy?.equippedCosmetics?.entranceEffectId
            )}
            rtStatus={
              openWorldTile
                ? {
                    connected: rtSnapshot.connected,
                    reconnecting: rtSnapshot.reconnecting,
                    pingMs: rtSnapshot.pingMs,
                  }
                : null
            }
          />
        </div>

        {/* Below Row 1: Left Stack + Landscape Center (Guttered Away from Top-Right Stack) */}
        <div
          className={`w-full max-w-6xl mx-auto flex items-start justify-between gap-2 box-border ${
            isCompactLandscape ? 'pr-[168px]' : 'pr-[76px] sm:pr-[112px]'
          }`}
        >
          {/* Single Left Vertical HUD Stack (Objective, Dragon, Pistas, Biome Hazard, Events, Combate Rúnico) */}
          <div
            className={`pointer-events-none min-w-0 flex flex-col items-start gap-[4px] max-w-full ${
              isLandscape ? 'shrink-0 w-[192px] sm:w-[238px]' : 'flex-1'
            }`}
          >
            <StageObjectiveAndBuffsPanel
              campaignStage={hud.campaignStage}
              expedition={hud.expedition}
              isSurvival={hud.isSurvival}
              survivalWave={hud.survivalWave}
              chestsOpened={hud.openWorld.chestsOpened}
              chestsTotal={hud.openWorld.chestsTotal}
              npc={hud.openWorld.npc}
              portal={hud.openWorld.portal}
              activePotionBuffs={activePotionBuffs}
              companion={hud.companion}
              playerDebuffs={hud.playerDebuffs}
              rotateToast={rotateToast}
              onTriggerDragonCommand={handleTriggerDragonCommand}
              onTriggerDragonSkill={handleTriggerDragonSkill}
            />

            {/* Open World 7x7: Stacked Pistas, Biome Hazard (e.g. Fissuras de Magma), Dynamic Event (e.g. Fenda Arcana) & Blessing */}
            {openWorldTile && (
              <OpenWorldTrackerHUD
                dailyGuideArrow={(() => {
                  const arrow = buildGuideArrow(openWorldTile.coords, dailyGuideDestination);
                  // Concluído hoje e fora do destino: chip some, sem poluir.
                  if (dailyGuide?.completedToday && arrow && !arrow.arrived) return null;
                  return arrow;
                })()}
                trackingCompass={trackingCompass}
                trackedObjective={getActiveTrackedObjective(profile, openWorldTile.coords)}
                biomeHazard={getSectorBiomeHazard(openWorldTile)}
                activeEvent={sectorEvent}
                eventTimerSec={sectorEventTimer}
                activeBlessing={profile.worldExploration?.activeBlessing}
                blizzardImmune={Boolean(profile.worldExploration?.permanentExplorationBuffs?.blizzardImmunity)}
                isInCombat={Boolean(
                  engineRef.current?.openWorldPhase === 'battle' ||
                    hud.bossActive ||
                    hud.miniBossActive
                )}
                onOpenWorldMap={() => setMapModalOpen(true)}
                onOpenQuestAction={() => {
                  const obj = getActiveTrackedObjective(profile, openWorldTile.coords);
                  if (!obj || !obj.inCurrentSector) return;
                  const res = completeSideQuestStage(profile, obj.questId, obj.stageIndex);
                  playerRepository.saveProfile(res.profile);
                  onUpdateProfile?.(res.profile);
                  setExplorationToast(
                    res.dungeonUnlocked
                      ? `Masmorra desbloqueada! ${res.rewardLabel}`
                      : `Pista ${(res.clueUnlocked ?? 0) + 1} descoberta! ${res.rewardLabel}`
                  );
                }}
                onInteractEvent={() => {
                  if (!sectorEvent) return;
                  if (sectorEvent.type === 'altar_juramentos') {
                    const updated = applyAltarBlessing(profile, 'crit');
                    playerRepository.saveProfile(updated);
                    onUpdateProfile?.(updated);
                    setExplorationToast('Altar dos Juramentos: +15% Crítico por 15 min!');
                    setSectorEvent(null);
                  } else if (sectorEvent.type === 'fenda_arcana') {
                    const echoRes = unlockLoreFragment(profile, 'lore_runic_echo');
                    if (echoRes.unlocked) {
                      playerRepository.saveProfile(echoRes.profile);
                      onUpdateProfile?.(echoRes.profile);
                      setExplorationToast('Fenda selada! Fragmento do Códice descoberto: Eco das Hordas Rúnicas');
                    } else {
                      setExplorationToast('Fenda Arcana ativada! Próxima pista marcada na bússola.');
                    }
                    setSectorEvent(null);
                  } else if (sectorEvent.type === 'mercador_errante') {
                    setNpcModalOpen(true);
                  } else {
                    setExplorationToast('Baú Selado: derrote o Guardião em até 35s!');
                    setSectorEvent(null);
                  }
                }}
              />
            )}

            {/* Open World Phase 2: Combate Rúnico Banner stacked cleanly in the same column */}
            {openWorldTile &&
              engineRef.current?.openWorldPhase === 'battle' &&
              engineRef.current.activeBattleRing && (
                <div className="pointer-events-none rounded-lg bg-[#160b26]/92 border border-purple-400/60 px-2.5 py-1 shadow-lg w-fit max-w-full">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-purple-300 truncate">
                    Combate Rúnico · {engineRef.current.activeBattleRing.groupName}
                  </div>
                  <div className="text-[10.5px] font-mono font-bold text-amber-200 leading-tight">
                    Nv. {engineRef.current.activeBattleRing.totalLevel} ·{' '}
                    {engineRef.current.activeBattleRing.remainingEnemies} restante(s)
                  </div>
                </div>
              )}

            {/* Boss / World Boss / Mini-Boss stacked in Left Column only during Portrait */}
            {!isLandscape && (
              <BossAndRaidBanner
                activeMultiplayerMatch={activeMultiplayerMatch}
                worldBoss={rtSnap.worldBoss}
                remotePlayerCount={remotePlayerCount}
                wbVictoryBanner={wbVictoryBanner}
                bossWarningSec={hud.bossWarningSec}
                bossActive={hud.bossActive}
                bossHpPct={bossHpPct}
                delayedBossHpPct={delayedBossHpPct}
                miniBossActive={hud.miniBossActive}
                isLandscape={isLandscape}
              />
            )}
          </div>

          {/* Center Slot (Landscape only): Boss Bars + Auto-Dismiss Notifications side-by-side between Left HUD & Minimap */}
          {isLandscape && (
            <div className="min-w-0 flex-1 flex flex-col items-center gap-1 px-1">
              <BossAndRaidBanner
                activeMultiplayerMatch={activeMultiplayerMatch}
                worldBoss={rtSnap.worldBoss}
                remotePlayerCount={remotePlayerCount}
                wbVictoryBanner={wbVictoryBanner}
                bossWarningSec={hud.bossWarningSec}
                bossActive={hud.bossActive}
                bossHpPct={bossHpPct}
                delayedBossHpPct={delayedBossHpPct}
                miniBossActive={hud.miniBossActive}
                isLandscape={isLandscape}
              />
              <TopNoticeToastBanner
                latestLootBanner={hud.latestLootBanner}
                campaignNotice={hud.campaignStage?.stageNotice}
                campaignNoticeTimerSec={hud.campaignStage?.stageNoticeTimerSec}
                expeditionNotice={hud.expedition?.latestNotice}
                expeditionNoticeTimerSec={hud.expedition?.noticeTimerSec}
                worldNotice={hud.openWorld.worldNotice}
                worldNoticeTimerSec={hud.openWorld.worldNoticeTimerSec}
                autoLevelNotice={hud.autoLevelNotice}
                worldEvent={hud.openWorld.worldEvent}
              />
            </div>
          )}
        </div>

        {/* Row 3 (Portrait only): Auto-Dismiss Notification Below Row 2 Cards (Zero Overlap with Right Stack) */}
        {!isLandscape && (
          <div className="w-full flex justify-center pr-[86px] sm:pr-0 pointer-events-none box-border">
            <TopNoticeToastBanner
              latestLootBanner={hud.latestLootBanner}
              campaignNotice={hud.campaignStage?.stageNotice}
              campaignNoticeTimerSec={hud.campaignStage?.stageNoticeTimerSec}
              expeditionNotice={hud.expedition?.latestNotice}
              expeditionNoticeTimerSec={hud.expedition?.noticeTimerSec}
              worldNotice={hud.openWorld.worldNotice}
              worldNoticeTimerSec={hud.openWorld.worldNoticeTimerSec}
              autoLevelNotice={hud.autoLevelNotice}
              worldEvent={hud.openWorld.worldEvent}
            />
          </div>
        )}
      </div>

      {memoryQuote && (
        <div className="pointer-events-auto fixed left-1/2 -translate-x-1/2 top-[max(96px,calc(88px+env(safe-area-inset-top,0px)))] z-[85] w-[min(92vw,430px)] rounded-2xl border border-amber-400/60 bg-[#120F1D]/95 px-4 py-3 shadow-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">
            Memória Antiga · {memoryQuote.regionName}
          </p>
          <p className="mt-1 text-sm text-slate-100 leading-snug">
            {HERO_CHRONICLE_HEROES.find((h) => h.heroId === memoryQuote.heroId)?.heroName}:{' '}
            <span className="italic">“{memoryQuote.quote}”</span>
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setMemoryQuote(null);
                onOpenHeroChronicles?.();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-[#0B0812] text-xs font-display font-bold cursor-pointer"
            >
              Ler no Diário
            </button>
            <button
              type="button"
              onClick={() => setMemoryQuote(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-500/50 text-amber-200 text-xs font-display font-bold cursor-pointer"
            >
              Depois
            </button>
          </div>
        </div>
      )}

      {/* Unified Top-Right Column (Utility Buttons + Minimap + Combo + Compact Event Card) */}
      <div
        className={`pointer-events-none fixed z-[80] flex flex-col items-end ${
          isMobilePortrait ? 'gap-1' : 'gap-2'
        }`}
        style={{
          top: isCompactLandscape
            ? 'max(6px, env(safe-area-inset-top, 0px))'
            : 'max(8px, env(safe-area-inset-top, 0px))',
          right: 'max(8px, env(safe-area-inset-right, 0px))',
        }}
      >
        {/* Menu / Settings / Optional FPS / Desktop Zoom / Latency Dot */}
        <div className="pointer-events-auto flex items-center justify-end gap-1.5">
          {Boolean(profile.settings.showFpsCounter) && (
            <div
              className={`hidden sm:block darkoria-panel px-2 py-1 rounded-lg border font-mono-num text-[11px] font-bold leading-none whitespace-nowrap ${
                hud.fps >= 48
                  ? 'border-emerald-400/50 text-emerald-300'
                  : hud.fps >= 26
                    ? 'border-amber-400/50 text-amber-300'
                    : 'border-rose-400/50 text-rose-300'
              }`}
              aria-label={`Taxa de quadros: ${Math.round(hud.fps)} FPS`}
            >
              {Math.round(hud.fps)} FPS
            </div>
          )}
          <button
            type="button"
            onClick={handleZoomIn}
            className="hidden md:flex darkoria-panel w-9 h-9 items-center justify-center rounded-xl border border-amber-500/25 text-amber-200/85 hover:border-amber-400/70 hover:text-amber-100 active:scale-95 transition-all cursor-pointer"
            aria-label="Aproximar câmera 3D"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="hidden md:flex darkoria-panel w-9 h-9 items-center justify-center rounded-xl border border-amber-500/25 text-amber-200/85 hover:border-amber-400/70 hover:text-amber-100 active:scale-95 transition-all cursor-pointer"
            aria-label="Afastar câmera 3D"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          {openWorldTile && topRightLatencyLabel && (
            <span
              className="flex items-center justify-center w-3 h-3 rounded-full"
              title={`Latência: ${topRightLatencyLabel}`}
              aria-label={`Latência: ${topRightLatencyLabel}`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  rtSnapshot.connected
                    ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.75)]'
                    : rtSnapshot.reconnecting
                      ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.75)]'
                      : 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.75)]'
                }`}
              />
            </span>
          )}
          {isTouch && (
            <button
              type="button"
              onClick={handleRotateToLandscape}
              className={`darkoria-panel flex items-center justify-center rounded-xl border border-amber-500/30 text-amber-200 hover:border-amber-400/75 active:scale-95 transition-all cursor-pointer ${
                isCompactLandscape || isMobilePortrait
                  ? 'w-11 h-11'
                  : 'w-9 h-9 sm:w-10 sm:h-10'
              }`}
              title={isLandscape ? 'Tela deitada — toque para jogar em pé' : 'Tela em pé — toque para jogar deitado'}
              aria-label={isLandscape ? 'Tela deitada, toque para jogar em pé' : 'Tela em pé, toque para jogar deitado'}
            >
              <Smartphone
                className={`w-4 h-4 transition-transform duration-200 ${
                  isLandscape ? 'rotate-90' : 'rotate-0'
                }`}
              />
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={handleOpenSettingsClick}
              className={`darkoria-panel flex items-center justify-center rounded-xl border border-amber-500/30 text-amber-200 hover:border-amber-400/75 hover:text-amber-100 active:scale-95 transition-all cursor-pointer ${
                isCompactLandscape || isMobilePortrait
                  ? 'w-11 h-11'
                  : 'w-9 h-9 sm:w-10 sm:h-10'
              }`}
              title="Configurações"
              aria-label="Configurações de áudio e controles"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleTogglePause}
            className={`darkoria-panel flex items-center justify-center rounded-xl border border-amber-500/35 text-amber-100 hover:border-amber-400/75 hover:text-amber-200 active:scale-95 transition-all cursor-pointer ${
              isCompactLandscape || (isTouch && !isLandscape)
                ? 'w-11 h-11'
                : 'w-9 h-9 sm:w-10 sm:h-10'
            }`}
            aria-label="Menu e pausa da partida"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>

        {/* Minimap + Sector Name (+ Compact Landscape Event Orb Side-by-Side) */}
        <div className="pointer-events-auto flex items-start justify-end gap-2">
          {isCompactLandscape && activeSeasonalEvents.length > 0 && (
            <GlobalActiveEventsIndicator
              activeEvents={activeSeasonalEvents}
              serverNowMs={seasonalServerNowMs}
              variant="gameplay"
              popoverAlign="right"
              compact
              currentCoords={
                openWorldTile?.coords ?? profile.currentCoords ?? getDefaultWorldCoords()
              }
              currentBiome={openWorldTile?.biome ?? null}
              onSelectEvent={(ev) => {
                if (onOpenSeasonalEventDetails) {
                  onOpenSeasonalEventDetails(ev);
                } else {
                  setMapModalOpen(true);
                }
              }}
              onOpenChronicles={() => {
                if (onOpenThreatChronicles) {
                  onOpenThreatChronicles();
                } else {
                  setMapModalOpen(true);
                }
              }}
            />
          )}

          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={handleToggleTacticalMap}
              className={`relative rounded-lg border border-amber-500/30 overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.55)] cursor-pointer transition-transform active:scale-95 opacity-85 sm:opacity-100 ${
                isCompactLandscape
                  ? 'w-[54px] h-[54px]'
                  : isLandscape
                    ? 'w-[62px] h-[62px] md:w-[74px] md:h-[74px]'
                    : 'w-[56px] h-[56px] sm:w-[74px] sm:h-[74px]'
              }`}
              title="Toque para abrir o Mapa Mundial"
              aria-label="Minimapa — Toque para expandir o Mapa Mundial"
            >
              <canvas ref={minimapCanvasRef} className="block w-full h-full" />
            </button>

            {openWorldTile && (
              <span className="pointer-events-none hidden min-[390px]:block text-[9px] sm:text-[10px] font-medium text-amber-100/75 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] truncate max-w-[74px] sm:max-w-[82px] text-right leading-none">
                {openWorldTile.name}
              </span>
            )}
          </div>
        </div>

        {/* Discrete Slim Combo Badge Directly Beneath Minimap */}
        {hud.combo.count >= 2 && (
          <div className="pointer-events-none">
            <div className="rounded-md bg-[#0B0714]/55 border border-amber-400/25 px-1.5 py-0.5 text-right shadow-sm">
              <div className="flex items-baseline justify-end gap-1 leading-none">
                <span
                  className={`font-display text-[10px] sm:text-[12px] font-black tracking-tight ${
                    hud.combo.count >= 50
                      ? 'text-fuchsia-300'
                      : hud.combo.count >= 30
                        ? 'text-rose-300'
                        : hud.combo.count >= 15
                          ? 'text-amber-300'
                          : 'text-amber-100'
                  }`}
                >
                  {hud.combo.count}X
                </span>
                <span className="font-display text-[7.5px] font-bold tracking-wide text-amber-200/85 uppercase whitespace-nowrap">
                  {hud.combo.tierLabel}
                </span>
              </div>
              <div className="mt-0.5 h-0.5 w-11 sm:w-[70px] rounded-full bg-[#090611] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-yellow-200 transition-[width] duration-75"
                  style={{ width: `${Math.max(4, Math.min(100, hud.combo.timerPct))}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Compact Event Card Aligned in Unified Right Stack (Portrait, Desktop & Wide Landscape) */}
        {!isCompactLandscape && activeSeasonalEvents.length > 0 && (
          <div className="pointer-events-auto">
            <GlobalActiveEventsIndicator
              activeEvents={activeSeasonalEvents}
              serverNowMs={seasonalServerNowMs}
              variant="gameplay"
              popoverAlign="right"
              sleekPortrait={isMobilePortrait}
              currentCoords={
                openWorldTile?.coords ?? profile.currentCoords ?? getDefaultWorldCoords()
              }
              currentBiome={openWorldTile?.biome ?? null}
              onSelectEvent={(ev) => {
                if (onOpenSeasonalEventDetails) {
                  onOpenSeasonalEventDetails(ev);
                } else {
                  setMapModalOpen(true);
                }
              }}
              onOpenChronicles={() => {
                if (onOpenThreatChronicles) {
                  onOpenThreatChronicles();
                } else {
                  setMapModalOpen(true);
                }
              }}
            />
          </div>
        )}
      </div>

      {/* Contextual Open-World Interaction Prompt — Clear Above Joystick & Combat Cluster */}
      {!npcModalOpen && !mapModalOpen && (hud.openWorld.npc?.nearby || hud.openWorld.portal?.nearby) && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[75] max-w-[calc(100vw-32px)] ${
            isLandscape || !isTouch
              ? isCompactLandscape
                ? 'bottom-2.5'
                : 'bottom-6'
              : 'bottom-[max(195px,calc(195px+env(safe-area-inset-bottom,0px)))]'
          }`}
        >
          {hud.openWorld.npc?.nearby ? (
            <button
              type="button"
              onClick={handleOpenNpcDialogue}
              className={`max-w-full overflow-hidden flex items-center gap-2 rounded-2xl border-2 border-emerald-300/85 bg-[#0F1F1B]/95 text-emerald-50 shadow-[0_8px_24px_rgba(0,0,0,0.7),0_0_18px_rgba(16,185,129,0.4)] hover:brightness-110 active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                isCompactLandscape ? 'px-3 py-1.5' : 'px-3.5 py-2'
              }`}
            >
              <MessageSquare className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap truncate">
                Falar com {hud.openWorld.npc.name}
              </span>
              {!isTouch && (
                <span className="inline-flex shrink-0 px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-400/50 font-mono-num text-[10px] font-bold text-emerald-200">
                  G
                </span>
              )}
            </button>
          ) : hud.openWorld.portal?.nearby ? (
            <button
              type="button"
              onClick={handleActivatePortal}
              className={`max-w-full overflow-hidden flex items-center gap-2 rounded-2xl border-2 border-purple-300/85 bg-[#1B0E2E]/95 text-purple-50 shadow-[0_8px_24px_rgba(0,0,0,0.7),0_0_18px_rgba(168,85,247,0.45)] hover:brightness-110 active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                isCompactLandscape ? 'px-3 py-1.5' : 'px-3.5 py-2'
              }`}
            >
              <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap truncate">
                Ativar {hud.openWorld.portal.name}
              </span>
              {!isTouch && (
                <span className="inline-flex shrink-0 px-1.5 py-0.5 rounded bg-purple-950 border border-purple-400/50 font-mono-num text-[10px] font-bold text-purple-200">
                  G
                </span>
              )}
            </button>
          ) : null}
        </div>
      )}

      {/* Subtle Active Evolutions Strip (Desktop non-touch only so wide phones in landscape stay unobstructed) */}
      {!isTouch &&
        hud.activeEvolutions.length > 0 &&
        !hud.openWorld.npc?.nearby &&
        !hud.openWorld.portal?.nearby && (
          <div className="pointer-events-none hidden md:flex items-center gap-3 absolute bottom-4 left-1/2 -translate-x-1/2 z-20 darkoria-panel border border-amber-500/25 rounded-xl px-3.5 py-1.5 text-xs text-slate-300">
            {hud.activeEvolutions.slice(0, 5).map((evo) => (
              <span key={evo.id} className="whitespace-nowrap">
                <strong style={{ color: evo.accentColor }}>{evo.name}</strong> ×{evo.stacks}
              </span>
            ))}
          </div>
        )}

      {/* Left Thumb Virtual Joystick (or right when sides are swapped) */}
      <VirtualJoystick
        mode={profile.settings.joystickMode}
        side={profile.settings.swapControlSides ? 'right' : 'left'}
        sensitivity={profile.settings.controlSensitivity ?? 1}
        opacity={profile.settings.hudOpacity ?? 0.92}
        scale={profile.settings.hudButtonScale ?? 1}
        onVectorChange={handleJoystickVectorChange}
      />

      {/* 3. Botões do personagem — somem montado no dragão (dono: muitos
          botões na tela); ficam só os do dragão. Ao apear, voltam. */}
      {!hud.dragonMount?.mounted && (
      <ActionControlsCluster
        heroId={hero.id}
        heroAccentColor={hero.accentColor}
        isCompactLandscape={isCompactLandscape}
        isMobilePortrait={isMobilePortrait}
        skills={hud.skills}
        dodge={hud.dodge}
        basicStep={hud.combo.basicStep}
        controlMode={profile.settings.controlMode ?? 'two_hand'}
        hudButtonScale={profile.settings.hudButtonScale ?? 1}
        hudOpacity={profile.settings.hudOpacity ?? 0.92}
        swapped={Boolean(profile.settings.swapControlSides)}
        offsetX={profile.settings.actionClusterOffsetX ?? 0}
        offsetY={profile.settings.actionClusterOffsetY ?? 0}
        sensitivity={profile.settings.controlSensitivity ?? 1}
        supportsDefense={hero.id === 'kael' || hero.id === 'theron'}
        onTriggerSkill={handleTriggerSkill}
        onTriggerDodge={handleTriggerDodge}
        onBasicAttackStart={handleBasicAttackStart}
        onBasicAttackEnd={handleBasicAttackEnd}
        onAimVectorChange={handleAimVectorChange}
        onTriggerDefendStart={handleDefendStart}
        onTriggerDefendEnd={handleDefendEnd}
      />
      )}

      {/* Dragon Mount & Aerial Controls Cluster */}
      {/* Botão MONTAR sempre presente com dragão adulto, no mundo aberto
          e na batalha: nada de sumir atrás de modal ou de outro botão. */}
      {hud.dragonMount && (
          <MountControlsCluster
            dragonMount={hud.dragonMount}
            isCompactLandscape={isCompactLandscape}
            isMobilePortrait={isMobilePortrait}
            isPortrait={!isLandscape}
            hudButtonScale={profile.settings.hudButtonScale ?? 1}
            hudOpacity={profile.settings.hudOpacity ?? 0.92}
            swapped={Boolean(profile.settings.swapControlSides)}
            offsetX={profile.settings.mountClusterOffsetX ?? 0}
            offsetY={profile.settings.mountClusterOffsetY ?? 0}
            onToggleMount={handleToggleMount}
            onTakeoff={handleMountTakeoff}
            onLand={handleMountLand}
            onAscendStart={handleMountAscendStart}
            onAscendEnd={handleMountAscendEnd}
            onDescendStart={handleMountDescendStart}
            onDescendEnd={handleMountDescendEnd}
            onBoostStart={handleMountBoostStart}
            onBoostEnd={handleMountBoostEnd}
            onMountJump={handleMountJump}
            onTriggerMountSkill={handleTriggerMountSkill}
            onTriggerMountAttack={handleTriggerMountAttack}
            onTriggerMountAttackEnd={handleTriggerMountAttackEnd}
          />
        )}

      {/* Open World Phase 3: Chat flutuante acima do joystick.
          z-[90] é essencial: a zona de toque do joystick cobre metade da
          tela com z-40 e capturava o toque do botão (z-30), que parecia
          morto. Fica acima do anel e do selo de montaria, do mesmo lado
          do joystick quando os lados estão invertidos. */}
      {openWorldTile && (
        <div
          className={`pointer-events-none fixed z-[90] flex flex-col ${
            profile.settings.swapControlSides ? 'items-end' : 'items-start'
          }`}
          style={{
            // Em pé: logo acima do anel do joystick (topo a ~122px).
            // Deitado: ao lado do anel, encostado embaixo, aproveitando a
            // largura sem disputar o centro nem o arco de ação.
            ...(profile.settings.swapControlSides
              ? {
                  right:
                    isTouch && isLandscape
                      ? 'max(144px, calc(144px + env(safe-area-inset-right, 0px)))'
                      : 'max(12px, calc(12px + env(safe-area-inset-right, 0px)))',
                }
              : {
                  left:
                    isTouch && isLandscape
                      ? 'max(144px, calc(144px + env(safe-area-inset-left, 0px)))'
                      : 'max(12px, calc(12px + env(safe-area-inset-left, 0px)))',
                }),
            bottom: isTouch
              ? isLandscape
                ? 'max(18px, calc(18px + env(safe-area-inset-bottom, 0px)))'
                : 'max(140px, calc(140px + env(safe-area-inset-bottom, 0px)))'
              : 'max(16px, calc(16px + env(safe-area-inset-bottom, 0px)))',
          }}
        >
          <FloatingWorldChat
            currentCoordsLabel={`[${openWorldTile.coords.x},${openWorldTile.coords.y}]`}
            localChat={rtSnapshot.localChat}
            globalChat={rtSnapshot.worldGlobalChat}
            guildChat={rtSnapshot.guildChat}
            onSend={(channel, text) => multiplayerService.sendWorldChat(channel, text)}
          />
        </div>
      )}

      {/* Open World Clue / Permanent Buff Notification Toast */}
      {explorationToast && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-20 sm:bottom-24 z-50 px-4 py-2 rounded-xl border border-amber-400/70 bg-[#120d22]/95 text-amber-100 text-xs sm:text-sm font-semibold shadow-2xl max-w-[90vw] text-center"
        >
          {explorationToast}
        </div>
      )}

      {/* Explicit Portal Travel Confirmation Button (Portal-Only Map Transitions) */}
      {nearbyPortalGate && !isTransitionOverlayActive && !npcModalOpen && !mapModalOpen && (
        <div
          className="pointer-events-auto fixed left-1/2 -translate-x-1/2 z-40 max-w-[94vw]"
          style={{ bottom: 'calc(116px + env(safe-area-inset-bottom, 0px))' }}
        >
          {nearbyPortalGate.reacendeEm ? (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-2xl border-2 border-slate-500/70 bg-[#0d0d16]/95 px-4 py-2.5 text-slate-200 shadow-[0_10px_28px_rgba(0,0,0,0.85)]"
            >
              <span className="text-base leading-none" aria-hidden="true">🌑</span>
              <span className="flex flex-col items-start leading-tight">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Portal apagado · reacende em{' '}
                  {formatPortalCountdown(nearbyPortalGate.reacendeEm)}
                </span>
                <span className="font-display text-xs sm:text-sm font-bold text-slate-100">
                  Volte pelo Zaap ou por outro portal
                </span>
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (worldTransitionTriggeredRef.current) return;
                worldTransitionTriggeredRef.current = true;
                const gate = nearbyPortalGate;
                setNearbyPortalGate(null);
                audioEngine.playUiClick();
                onWorldTileTransitionRef.current?.(
                  gate.tile.coords,
                  gate.dir,
                  engineRef.current?.getActiveMountTransferState() ?? null,
                  gate.tile,
                  engineRef.current?.getSessionTransferState() ?? null
                );
              }}
              className="flex items-center gap-2.5 rounded-2xl border-2 border-amber-400/85 bg-[#120d22]/95 px-4 py-2.5 text-amber-100 shadow-[0_10px_28px_rgba(0,0,0,0.85),0_0_20px_rgba(245,158,11,0.35)] active:scale-95 transition-transform cursor-pointer"
            >
              <span className="text-base leading-none text-amber-300" aria-hidden="true">
                {nearbyPortalGate.dir === 'north'
                  ? '↑'
                  : nearbyPortalGate.dir === 'south'
                    ? '↓'
                    : nearbyPortalGate.dir === 'east'
                      ? '→'
                      : '←'}
              </span>
              <span className="flex flex-col items-start leading-tight">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300/90">
                  {nearbyPortalGate.tile.continentId === 'despertar_dos_ceus'
                    ? `Atravessar Portal T2 · Território ${String(nearbyPortalGate.tile.territoryNumber ?? '').padStart(2, '0')}`
                    : `Atravessar Portal [${nearbyPortalGate.tile.coords.x}, ${nearbyPortalGate.tile.coords.y}]`}
                </span>
                <span className="font-display text-xs sm:text-sm font-bold text-slate-50">
                  {nearbyPortalGate.tile.name}
                </span>
                <span className="text-[10px] font-semibold text-amber-200/90">
                  ⚠ Depois de atravessar, este portal apaga por {PORTAL_COOLDOWN_HOURS}h.
                  Volte pelo Zaap ou outro portal.
                </span>
              </span>
            </button>
          )}
        </div>
      )}

      {/* Open World Phase 2: Contextual Proximity Button */}
      {openWorldTile && engineRef.current && (() => {
        const eng = engineRef.current;
        const nearest = eng.getNearestOpenWorldInteractable();

        return (
          <>
            {nearest && eng.openWorldPhase === 'exploration' && !hud.isPaused && (
              <div
                className={`pointer-events-auto fixed left-1/2 -translate-x-1/2 z-[75] max-w-[calc(100vw-32px)] ${
                  isTouch && !isLandscape
                    ? 'bottom-[max(195px,calc(195px+env(safe-area-inset-bottom,0px)))]'
                    : isCompactLandscape
                      ? 'bottom-2.5'
                      : 'bottom-[122px]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (nearest.kind === 'resource') {
                      eng.gatherResourceNode(nearest.node.id);
                      setHud(eng.getHudSnapshot());
                    } else if (nearest.kind === 'group') {
                      eng.engageMonsterGroup(nearest.group.id);
                      setHud(eng.getHudSnapshot());
                    } else if (nearest.kind === 'npc') {
                      const knownProfile = recordKnownNpc(profile, nearest.npc.id);
                      if (knownProfile !== profile) {
                        playerRepository.saveProfile(knownProfile);
                        onUpdateProfile?.(knownProfile);
                      }
                      const role = nearest.npc.role;
                      if (role === 'forja') {
                        eng.setPaused(true);
                        setTorinModalOpen(true);
                      } else if (role === 'zaap') {
                        handleToggleTacticalMap();
                      } else {
                        onOpenWorldNpcAction?.(role);
                      }
                    }
                  }}
                  className="max-w-full overflow-hidden min-h-[44px] px-4 py-2 rounded-xl border border-amber-400/75 bg-[#121420]/95 text-amber-100 text-xs font-bold shadow-xl flex items-center gap-2 cursor-pointer active:scale-95 transition whitespace-nowrap"
                >
                  {nearest.kind === 'resource' ? (
                    <>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: nearest.node.color }}
                      />
                      <span className="truncate">Coletar {nearest.node.materialName}</span>
                    </>
                  ) : nearest.kind === 'group' ? (
                    <>
                      <Swords className="w-4 h-4 text-rose-400 shrink-0" />
                      <span className="truncate">
                        Atacar {nearest.group.name} · Nv.{nearest.group.totalLevel}
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                      <span className="truncate">
                        {nearest.npc.name} · {nearest.npc.actionLabel}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        );
      })()}

      {/* Blacksmith Torin Workshop Modal */}
      {torinModalOpen && (
        <BlacksmithTorinModal
          open={torinModalOpen}
          profile={profile}
          onClose={() => {
            setTorinModalOpen(false);
            if (engineRef.current && !engineRef.current.isFinished) {
              engineRef.current.setPaused(false);
              setHud(engineRef.current.getHudSnapshot());
            }
          }}
          onCraftRecipe={(recipeId) =>
            onCraftTorinRecipe?.(recipeId) ?? {
              ok: false,
              message: 'Forja indisponível neste modo.',
            }
          }
        />
      )}

      {/* Desktop controls hint (hidden on touch devices even in wide landscape) */}
      {!isTouch && (
        <div className="pointer-events-none hidden md:block absolute left-5 bottom-4 z-10 text-[11px] text-slate-300/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          WASD · J Ataque · Shift Esquiva/Turbo · C Montar · Espaço/Z Subir/Descer · H Pousar · X Hab. Montaria · G Interagir · M Mapa
        </div>
      )}

      {/* Compact Level-Up 3-Card Evolution Modal (Fits in single mobile view without clipping or scroll) */}
      {hud.pendingLevelUpChoices && (
        <div
          className="fixed inset-0 z-[100] bg-black/82 flex items-center justify-center p-2 sm:p-4"
          style={{
            paddingTop: 'max(8px, calc(8px + env(safe-area-inset-top, 0px)))',
            paddingBottom: 'max(8px, calc(8px + env(safe-area-inset-bottom, 0px)))',
          }}
        >
          <div className="animate-darkoria-modal-in darkoria-panel relative w-full max-w-2xl max-h-[82vh] border border-amber-400/55 rounded-2xl p-3 sm:p-4 shadow-[0_24px_65px_rgba(0,0,0,0.88),0_0_48px_rgba(245,158,11,0.22)] flex flex-col overflow-hidden">
            <div
              className="pointer-events-none absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/90 to-transparent"
              aria-hidden="true"
            />

            <div className="relative flex items-center justify-between gap-2 mb-2.5 shrink-0">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-amber-300 text-[10px] sm:text-xs font-bold tracking-widest uppercase">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>NÍVEL {hud.level} ALCANÇADO</span>
                </div>
                <h2 className="font-display text-base sm:text-xl font-bold text-amber-100 leading-tight truncate">
                  Escolha sua Evolução
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  const nextAuto = !Boolean(profile.settings.autoLevelUp);
                  onUpdateSettings?.({ autoLevelUp: nextAuto });
                  if (engineRef.current) {
                    engineRef.current.settings = {
                      ...engineRef.current.settings,
                      autoLevelUp: nextAuto,
                    };
                    if (nextAuto) {
                      engineRef.current.autoSelectPendingEvolution();
                      setHud(engineRef.current.getHudSnapshot());
                    }
                  }
                }}
                className={`shrink-0 px-2.5 py-1 rounded-lg border text-[11px] font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                  profile.settings.autoLevelUp
                    ? 'bg-emerald-950/85 border-emerald-400/75 text-emerald-200'
                    : 'bg-[#120D1F]/90 border-amber-400/40 text-amber-200 hover:border-amber-300'
                }`}
                title="Quando ON, escolhe automaticamente a melhor melhoria de raridade/sinergia sem pausar a luta"
              >
                Auto: {profile.settings.autoLevelUp ? 'ON' : 'OFF'}
              </button>
            </div>

            <div
              className={`relative grid gap-2 sm:gap-2.5 overflow-y-auto pr-0.5 ${
                isLandscape ? 'grid-cols-3' : 'grid-cols-1 sm:grid-cols-3'
              }`}
            >
              {hud.pendingLevelUpChoices.map((evo, index) => {
                const rarityLabel =
                  evo.rarity === 'epico'
                    ? 'Épico'
                    : evo.rarity === 'raro'
                      ? 'Raro'
                      : 'Comum';
                const frameClass =
                  evo.rarity === 'epico'
                    ? 'darkoria-rarity-epico shadow-[0_0_18px_rgba(168,85,247,0.24)] hover:shadow-[0_0_24px_rgba(192,132,252,0.44)]'
                    : evo.rarity === 'raro'
                      ? 'darkoria-rarity-raro shadow-[0_0_16px_rgba(56,189,248,0.2)] hover:shadow-[0_0_24px_rgba(56,189,248,0.38)]'
                      : 'darkoria-rarity-lendario shadow-[0_0_14px_rgba(245,158,11,0.16)] hover:shadow-[0_0_22px_rgba(251,191,36,0.34)]';

                return (
                  <div
                    key={evo.id}
                    style={{ animationDelay: `${index * 45}ms` }}
                    className={`animate-darkoria-rise rounded-xl p-[1.5px] transition-all duration-150 active:scale-[0.98] ${frameClass}`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePickEvolution(evo.id)}
                      className="group relative w-full h-full text-left bg-gradient-to-b from-[#1E1733] via-[#151026] to-[#0F0B1C] rounded-[11px] p-2.5 flex flex-col justify-between cursor-pointer overflow-hidden"
                    >
                      <div
                        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-90"
                        style={{
                          background: `linear-gradient(90deg, transparent, ${evo.accentColor}, transparent)`,
                        }}
                        aria-hidden="true"
                      />
                      <div className="relative">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span
                            style={{ color: evo.accentColor }}
                            className="font-display font-bold tracking-wider uppercase"
                          >
                            {rarityLabel}
                          </span>
                          <Swords className="w-3.5 h-3.5 text-amber-300/85 shrink-0" />
                        </div>
                        <h3 className="font-display text-sm font-bold text-slate-50 group-hover:text-amber-200 transition-colors leading-tight mt-1">
                          {evo.name}
                        </h3>
                        <p className="text-xs text-slate-300 mt-1 leading-snug line-clamp-2">
                          {evo.description}
                        </p>
                      </div>

                      <div className="relative mt-2 pt-1.5 border-t border-white/10 text-[11px] font-semibold text-amber-300 flex items-center justify-between">
                        <span>Aplicar</span>
                        <span className="transition-transform group-hover:translate-x-0.5">→</span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Special Egg Discovery Cinematic Overlay */}
      {hud.pendingEggDiscovery && (
        <EggDiscoveryCinematic
          eggId={hud.pendingEggDiscovery.eggId}
          serverVerified={hud.pendingEggDiscovery.serverVerified}
          ctaLabel="CONTINUAR CAÇADA"
          onContinue={handleDismissEggDiscovery}
        />
      )}

      {/* Cinematic Narrative Campaign RPG Dialogue Overlay */}
      {hud.campaignStage?.activeDialogue &&
        !hud.pendingLevelUpChoices &&
        !hud.pendingEggDiscovery &&
        !npcModalOpen &&
        !mapModalOpen &&
        !hud.isPaused && (
          <div
            className={`pointer-events-none fixed inset-x-0 z-[95] flex justify-center px-3 ${
              isCompactLandscape ? 'bottom-2' : 'bottom-3 sm:bottom-5'
            }`}
          >
            <div
              className={`pointer-events-auto animate-darkoria-modal-in w-full max-w-xl rounded-2xl border bg-[#0E0A1B]/95 shadow-[0_18px_50px_rgba(0,0,0,0.88)] ${
                isCompactLandscape ? 'p-2.5 sm:p-3' : 'p-3.5 sm:p-4'
              }`}
              style={{
                borderColor: `${hud.campaignStage.activeDialogue.accentColor}AA`,
                boxShadow: `0 18px 50px rgba(0,0,0,0.88), 0 0 24px ${hud.campaignStage.activeDialogue.accentColor}26`,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 font-display font-extrabold text-sm"
                    style={{
                      borderColor: `${hud.campaignStage.activeDialogue.accentColor}BB`,
                      backgroundColor: `${hud.campaignStage.activeDialogue.accentColor}22`,
                      color: hud.campaignStage.activeDialogue.accentColor,
                    }}
                  >
                    {hud.campaignStage.activeDialogue.speaker.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="font-display text-sm sm:text-base font-bold truncate"
                        style={{ color: hud.campaignStage.activeDialogue.accentColor }}
                      >
                        {hud.campaignStage.activeDialogue.speaker}
                      </span>
                      {hud.campaignStage.activeDialogue.side && (
                        <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[9px] font-bold uppercase tracking-wider text-slate-300">
                          {hud.campaignStage.activeDialogue.side === 'hero'
                            ? 'Herói'
                            : hud.campaignStage.activeDialogue.side === 'villain'
                              ? 'Inimigo'
                              : hud.campaignStage.activeDialogue.side === 'dragon'
                                ? 'Dragão'
                                : 'Aliado'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {hud.campaignStage.activeDialogue.role}
                    </div>
                  </div>
                </div>

                <span className="font-mono-num text-[10px] font-bold text-slate-400 shrink-0">
                  {hud.campaignStage.dialogueQueueCount} restante(s)
                </span>
              </div>

              <p className="mt-2.5 text-xs sm:text-sm text-slate-100 leading-relaxed">
                “{hud.campaignStage.activeDialogue.text}”
              </p>

              <div className="mt-3 flex items-center justify-end gap-2">
                {hud.campaignStage.dialogueQueueCount > 1 && (
                  <button
                    type="button"
                    onClick={handleSkipCampaignDialogues}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-slate-300 cursor-pointer"
                  >
                    Pular
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAdvanceCampaignDialogue}
                  className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-xs tracking-wide cursor-pointer flex items-center gap-1.5"
                >
                  <span>
                    {hud.campaignStage.dialogueQueueCount > 1 ? 'Próximo' : 'Continuar'}
                  </span>
                  <span>▶</span>
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Regional 3D NPC Dialogue & Side-Quest Modal */}
      {npcModalOpen && hud.openWorld.npc && (
        <div className="fixed inset-0 z-[100] bg-black/84 flex items-center justify-center p-4 overflow-y-auto">
          <div className="darkoria-panel darkoria-modal-card relative w-full max-w-[min(26rem,94vw)] border border-emerald-400/50 rounded-2xl p-4 sm:p-5 shadow-[0_20px_60px_rgba(0,0,0,0.85),0_0_32px_rgba(16,185,129,0.2)]">
            <div
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300/75 to-transparent"
              aria-hidden="true"
            />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{hud.openWorld.npc.title}</span>
                </div>
                <h2 className="font-display text-xl font-bold text-amber-100 mt-0.5">
                  {hud.openWorld.npc.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseNpcDialogue}
                className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
                aria-label="Fechar diálogo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-2.5 text-[13px] font-medium text-emerald-100/95 italic leading-relaxed">
              “{hud.openWorld.npc.greeting}”
            </p>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">
              {hud.openWorld.npc.loreText}
            </p>

            {/* Side-Quest Card */}
            <div className="mt-3 rounded-xl border border-amber-400/35 bg-[#120D1F] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-amber-300 text-xs font-bold uppercase tracking-wider">
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>Missão da Região</span>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                    hud.openWorld.npc.quest.status === 'completed'
                      ? 'bg-emerald-950/90 border-emerald-400/50 text-emerald-200'
                      : hud.openWorld.npc.quest.status === 'active'
                        ? 'bg-amber-950/90 border-amber-400/50 text-amber-200'
                        : 'bg-purple-950/90 border-purple-400/50 text-purple-200'
                  }`}
                >
                  {hud.openWorld.npc.quest.status === 'completed'
                    ? 'Concluída'
                    : hud.openWorld.npc.quest.status === 'active'
                      ? `${hud.openWorld.npc.quest.progress}/${hud.openWorld.npc.quest.target}`
                      : 'Disponível'}
                </span>
              </div>

              <h3 className="font-display text-base font-bold text-slate-100 mt-1.5">
                {hud.openWorld.npc.quest.title}
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {hud.openWorld.npc.quest.description}
              </p>

              <div className="mt-2.5 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                <span className="text-amber-300">+{hud.openWorld.npc.quest.rewardCoins} Ouro</span>
                <span className="text-sky-300">+{hud.openWorld.npc.quest.rewardXp} XP</span>
                <span className="text-emerald-300">+30% HP & Suprema</span>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2.5">
              {hud.openWorld.npc.quest.status === 'available' ? (
                <button
                  type="button"
                  onClick={handleAcceptNpcQuest}
                  className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-[#071510] font-display font-extrabold text-sm tracking-wide cursor-pointer"
                >
                  ACEITAR MISSÃO
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCloseNpcDialogue}
                  className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm tracking-wide cursor-pointer"
                >
                  CONTINUAR CAÇADA
                </button>
              )}
              {hud.openWorld.npc.quest.status === 'available' && (
                <button
                  type="button"
                  onClick={handleCloseNpcDialogue}
                  className="px-4 min-h-[44px] rounded-xl bg-[#221B36] hover:bg-[#2E2448] border border-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Depois
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive 5x5 World Map + Tactical Radar Modal */}
      {mapModalOpen && engineRef.current && (() => {
        const eng = engineRef.current;
        const ws = eng.worldSize;
        const toPct = (v: number) => (v / ws) * 260;
        const modalCoords = openWorldTile?.coords ?? profile.currentCoords ?? getDefaultWorldCoords();
        const modalDiscovered = profile.discoveredMaps ?? [getWorldCoordsKey(modalCoords)];
        const modalZaaps = profile.unlockedZaaps ?? ['0,0'];

        return (
          <WorldMapModal
            open={mapModalOpen}
            onClose={handleToggleTacticalMap}
            currentCoords={modalCoords}
            discoveredMaps={modalDiscovered}
            unlockedZaaps={modalZaaps}
            isOpenWorld={Boolean(openWorldTile)}
            initialSelectedKey={focusedEventCoords}
            activeSeasonalEvents={activeSeasonalEvents}
            serverNowMs={seasonalServerNowMs}
            onSelectSeasonalEvent={onOpenSeasonalEventDetails}
            onOpenChronicles={onOpenThreatChronicles}
            season2State={profile.season2}
            narrativeCampaign={profile.campaign.narrative}
            currentTileId={openWorldTile?.id ?? null}
            dailyGuideCoordsKey={
              dailyGuideDestination?.continent === 'classic' && dailyGuideDestination.coords
                ? getWorldCoordsKey(dailyGuideDestination.coords)
                : null
            }
            dailyGuidePlaceName={dailyGuideDestination?.placeName ?? null}
            isAdmin={isAdmin}
            onTeleportZaap={(tile) => {
              const target =
                getWorldTileById(tile.id) ??
                getWorldTileByCoords(tile.coords.x, tile.coords.y) ??
                tile;
              onWorldZaapTeleport?.(
                target,
                engineRef.current?.getActiveMountTransferState() ?? null,
                engineRef.current?.getSessionTransferState() ?? null
              );
            }}
            radarContent={
              <div className="w-full max-w-lg">
                <div className="grid grid-cols-1 sm:grid-cols-[260px_1fr] gap-4 items-start">
                  {/* Live SVG Region Radar */}
                  <div className="mx-auto rounded-xl border border-amber-500/40 bg-[#0A0813] p-1.5">
                  <svg viewBox="0 0 260 260" className="w-[244px] h-[244px] block">
                    <rect x="0" y="0" width="260" height="260" rx="8" fill="#0B0915" />
                    <line x1="130" y1="6" x2="130" y2="254" stroke="rgba(168,85,247,0.18)" strokeWidth="1" />
                    <line x1="6" y1="130" x2="254" y2="130" stroke="rgba(168,85,247,0.18)" strokeWidth="1" />

                    {/* Obstacles */}
                    {eng.obstacles.map((o, idx) => (
                      <circle
                        key={`obs-${idx}`}
                        cx={toPct(o.x)}
                        cy={toPct(o.y)}
                        r={Math.max(2.6, toPct(o.radius))}
                        fill="rgba(148,163,184,0.22)"
                      />
                    ))}

                    {/* Unopened Treasure Chests */}
                    {eng.chests.map((c) =>
                      c.opened ? null : (
                        <rect
                          key={`chest-${c.id}`}
                          x={toPct(c.x) - 4}
                          y={toPct(c.y) - 4}
                          width="8"
                          height="8"
                          rx="1.5"
                          fill={c.rarity === 'epico' ? '#C084FC' : c.rarity === 'raro' ? '#38BDF8' : '#FBBF24'}
                          stroke="#0B0812"
                          strokeWidth="1"
                        />
                      )
                    )}

                    {/* Regional 3D NPC */}
                    {eng.worldNpc && (
                      <polygon
                        points={`${toPct(eng.worldNpc.x)},${toPct(eng.worldNpc.y) - 6} ${toPct(eng.worldNpc.x) + 6},${toPct(eng.worldNpc.y)} ${toPct(eng.worldNpc.x)},${toPct(eng.worldNpc.y) + 6} ${toPct(eng.worldNpc.x) - 6},${toPct(eng.worldNpc.y)}`}
                        fill="#34D399"
                        stroke="#052E16"
                        strokeWidth="1.2"
                      />
                    )}

                    {/* Active Arcane Dungeon Portal */}
                    {eng.worldPortal && eng.worldPortal.active && !eng.worldPortal.cleared && (
                      <g>
                        <circle
                          cx={toPct(eng.worldPortal.x)}
                          cy={toPct(eng.worldPortal.y)}
                          r="7.5"
                          fill="none"
                          stroke="#C084FC"
                          strokeWidth="2"
                        />
                        <circle
                          cx={toPct(eng.worldPortal.x)}
                          cy={toPct(eng.worldPortal.y)}
                          r="3"
                          fill="#E9D5FF"
                        />
                      </g>
                    )}

                    {/* Campaign Clues & Secret Sanctum */}
                    {eng.clues.map((cl) =>
                      cl.collected ? null : (
                        <circle
                          key={`clue-${cl.index}`}
                          cx={toPct(cl.x)}
                          cy={toPct(cl.y)}
                          r="4.2"
                          fill="#38BDF8"
                        />
                      )
                    )}
                    {eng.secretSanctum?.unlocked && (
                      <circle
                        cx={toPct(eng.secretSanctum.x)}
                        cy={toPct(eng.secretSanctum.y)}
                        r="7"
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2"
                      />
                    )}

                    {/* Enemies, Rare Elites & Boss */}
                    {eng.enemies.map((e) =>
                      e.kind === 'boss' ? (
                        <circle
                          key={`e-${e.id}`}
                          cx={toPct(e.x)}
                          cy={toPct(e.y)}
                          r="6.5"
                          fill="#EF4444"
                          stroke="#FEE2E2"
                          strokeWidth="1.5"
                        />
                      ) : e.isRareElite ? (
                        <circle
                          key={`e-${e.id}`}
                          cx={toPct(e.x)}
                          cy={toPct(e.y)}
                          r="5"
                          fill="#FDE047"
                          stroke="#713F12"
                          strokeWidth="1.2"
                        />
                      ) : (
                        <circle
                          key={`e-${e.id}`}
                          cx={toPct(e.x)}
                          cy={toPct(e.y)}
                          r="2"
                          fill="rgba(248,113,113,0.72)"
                        />
                      )
                    )}

                    {/* Non-spoiling perimeter directional pip for active regional seasonal events */}
                    {regionalEventGuidance.map((rg) => {
                      if (rg.inCurrentSector || rg.bearingDeg === null) return null;
                      const rad = ((rg.bearingDeg - 90) * Math.PI) / 180;
                      const cx = 130 + Math.cos(rad) * 116;
                      const cy = 130 + Math.sin(rad) * 116;
                      return (
                        <circle
                          key={`rg-${rg.event.id}`}
                          cx={cx}
                          cy={cy}
                          r="5"
                          fill={rg.event.accentColor}
                          stroke="#0B0812"
                          strokeWidth="1.5"
                        />
                      );
                    })}

                    {/* Hero Position */}
                    <circle
                      cx={toPct(eng.player.x)}
                      cy={toPct(eng.player.y)}
                      r="5.5"
                      fill="#FDE047"
                      stroke="#0B0812"
                      strokeWidth="1.8"
                    />
                  </svg>
                </div>

                {/* Exploration Progress & Legend */}
                <div className="flex flex-col gap-3 text-xs">
                  <div className="rounded-xl bg-[#130E22] border border-white/10 p-3 space-y-1.5">
                    <div className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Progresso da Região
                    </div>
                    <div className="flex items-center justify-between text-slate-200">
                      <span>Baús Escondidos</span>
                      <span className="font-mono-num font-bold text-amber-300">
                        {hud.openWorld.chestsOpened}/{hud.openWorld.chestsTotal}
                      </span>
                    </div>
                    {hud.openWorld.npc && (
                      <div className="flex items-center justify-between text-slate-200">
                        <span>NPC ({hud.openWorld.npc.name})</span>
                        <span className="font-semibold text-emerald-300">
                          {hud.openWorld.npc.quest.status === 'completed'
                            ? 'Concluída'
                            : hud.openWorld.npc.quest.status === 'active'
                              ? `${hud.openWorld.npc.quest.progress}/${hud.openWorld.npc.quest.target}`
                              : 'Missão !'}
                        </span>
                      </div>
                    )}
                    {hud.openWorld.portal && (
                      <div className="flex items-center justify-between text-slate-200">
                        <span>Portal Arcano</span>
                        <span className="font-semibold text-purple-300">
                          {hud.openWorld.portal.cleared
                            ? 'Conquistado'
                            : hud.openWorld.portal.engaged
                              ? `Ativo (${hud.openWorld.portal.remainingEnemies})`
                              : hud.openWorld.portal.active
                                ? 'Aberto'
                                : 'Em breve'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#130E22] border border-white/10 p-3 space-y-1.5 text-[11px] text-slate-300">
                    <div className="font-display text-[11px] font-bold uppercase tracking-wider text-slate-200">
                      Legenda
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-yellow-300 inline-block" />
                      <span>Herói / Criatura Rara</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" />
                      <span>Baús Escondidos (Comum/Raro/Épico)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rotate-45 bg-emerald-400 inline-block" />
                      <span>NPC Regional (Diálogo & Missão)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full border-2 border-purple-400 inline-block" />
                      <span>Portal de Masmorra</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                      <span>Chefe da Região</span>
                    </div>
                  </div>
                </div>
              </div>

              </div>
            }
          />
        );
      })()}

      {/* Pause Overlay */}
      {hud.isPaused && !hud.pendingLevelUpChoices && !hud.pendingEggDiscovery && !npcModalOpen && !mapModalOpen && (
        <PauseOverlayModal
          mapName={map.name}
          level={hud.level}
          kills={hud.kills}
          hasMultiplayerMatch={Boolean(activeMultiplayerMatch)}
          hasOpenSettings={Boolean(onOpenSettings)}
          hasExitToMultiplayer={Boolean(onExitToMultiplayer)}
          onResume={handleTogglePause}
          onOpenSettings={handleOpenSettingsClick}
          onRestartMatch={handleRestartMatchClick}
          onReturnToMultiplayer={handleReturnToMultiplayerClick}
          onExitToMenu={handleExitToMenuClick}
        />
      )}

      {/* Quick In-Match Multiplayer Room Chat Drawer — Dynamically Repositioned so Touch Controls Stay Clear */}
      {activeMultiplayerMatch && mpChatOpen && (
        <div
          className={`fixed z-[95] rounded-2xl border border-sky-400/45 bg-[#0C0B18]/96 shadow-2xl overflow-hidden flex flex-col ${
            isLandscape && isTouch
              ? 'left-1/2 -translate-x-1/2 w-[min(320px,calc(100vw-220px))] max-h-[54dvh]'
              : isTouch
                ? 'left-3 bottom-[164px] w-[min(288px,calc(100vw-24px))] max-h-56'
                : 'left-4 bottom-20 w-80 max-h-72'
          }`}
          style={
            isLandscape && isTouch
              ? { top: 'max(52px, calc(48px + env(safe-area-inset-top, 0px)))' }
              : undefined
          }
        >
          <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between bg-[#141126]">
            <span className="font-display text-xs font-bold text-sky-200 tracking-wide">
              CHAT DA SALA ({activeMultiplayerMatch.roomName})
            </span>
            <button
              type="button"
              onClick={() => setMpChatOpen(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Fechar chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 text-xs">
            {rtSnap.roomChat.length === 0 ? (
              <p className="text-slate-400 text-[11px]">
                Envie uma mensagem para coordenar ataques com o grupo.
              </p>
            ) : (
              rtSnap.roomChat.map((m) => (
                <div key={m.id} className="leading-snug">
                  <span className="font-bold text-amber-300">{m.senderName}: </span>
                  <span className="text-slate-200 break-words">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mpChatInput.trim()) return;
              multiplayerService.sendChatMessage('room', mpChatInput);
              setMpChatInput('');
            }}
            className="p-2 border-t border-white/10 flex gap-1.5"
          >
            <input
              type="text"
              value={mpChatInput}
              onChange={(e) => setMpChatInput(e.target.value)}
              maxLength={180}
              placeholder="Mensagem ao grupo..."
              className="flex-1 min-w-0 rounded-lg bg-[#080712] border border-white/15 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#070812] text-xs font-bold cursor-pointer"
            >
              Enviar
            </button>
          </form>
        </div>
      )}

      {/* PvP Arena Match Result Modal */}
      {activeMultiplayerMatch?.mode === 'pvp_arena' && pvpResult && (
        <div className="fixed inset-0 z-[100] bg-black/84 flex items-center justify-center p-4">
          <div className="animate-darkoria-modal-in darkoria-modal-card darkoria-panel w-full max-w-sm rounded-2xl border border-amber-400/55 p-6 text-center space-y-4 shadow-2xl">
            <Crown className="w-12 h-12 mx-auto text-amber-400" />
            <h2 className="font-display text-2xl font-bold text-amber-100">
              {pvpResult.winnerClientId === rtSnap.clientId
                ? 'VITÓRIA NA ARENA PVP!'
                : 'DERROTA NA ARENA PVP'}
            </h2>
            <p className="text-sm text-slate-300">
              Vencedor: <strong className="text-amber-300">{pvpResult.winnerName}</strong>
            </p>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setPvpResult(null);
                multiplayerService.returnToRoomLobby();
                if (onExitToMultiplayer) {
                  onExitToMultiplayer();
                } else {
                  onExitToMenu();
                }
              }}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-[#0B0812] font-display font-extrabold text-sm tracking-wide cursor-pointer"
            >
              VOLTAR AO HUB MULTIPLAYER
            </button>
          </div>
        </div>
      )}

      {/* Alerta não bloqueante durante restauração automática de contexto WebGL / cena 3D */}
      {graphicsSnap &&
        (graphicsSnap.contextLost || graphicsSnap.mode === 'rebuilding') &&
        graphicsSnap.mode !== 'failed' && (
          <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-[95] flex items-center gap-2 rounded-xl border border-amber-400/60 bg-[#120D1F]/95 px-3.5 py-2 text-xs font-semibold text-amber-100 shadow-[0_12px_32px_rgba(0,0,0,0.8)]">
            <RefreshCw className="w-3.5 h-3.5 text-amber-300 animate-spin shrink-0" />
            <span>
              {graphicsSnap.contextLost
                ? 'Contexto gráfico perdido — restaurando cenário 3D...'
                : 'Restaurando contexto gráfico 3D...'}
            </span>
          </div>
        )}

      {/* Aviso amigável de falha irrecuperável do WebGL 3D com opções reais de recuperação */}
      {graphicsSnap?.mode === 'failed' && (
        <div
          className="fixed inset-0 z-[105] bg-black/88 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="graphics-recovery-title"
        >
          <div className="animate-darkoria-modal-in darkoria-modal-card darkoria-panel w-full max-w-md rounded-2xl border border-rose-400/55 p-5 sm:p-6 shadow-[0_24px_65px_rgba(0,0,0,0.92)] space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-300" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-widest text-rose-300">
                  Proteção de Integridade Gráfica
                </span>
                <h2
                  id="graphics-recovery-title"
                  className="font-display text-lg sm:text-xl font-bold text-amber-100 leading-tight"
                >
                  Não foi possível renderizar o cenário 3D
                </h2>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              O sistema gráfico do dispositivo interrompeu a renderização 3D durante a partida. Seu
              progresso atual da batalha foi pausado e preservado.
            </p>

            {(graphicsSnap.lastErrorCode || graphicsSnap.lastErrorMessage) && (
              <div className="rounded-xl bg-[#090611] border border-white/10 p-3 text-[11px] text-slate-300 space-y-1">
                {graphicsSnap.lastErrorCode && (
                  <div className="font-mono-num font-bold text-amber-300">
                    Código: {graphicsSnap.lastErrorCode}
                  </div>
                )}
                {graphicsSnap.lastErrorMessage && (
                  <div className="break-words text-slate-300">{graphicsSnap.lastErrorMessage}</div>
                )}
                {graphicsSnap.failedAssets.length > 0 && (
                  <div className="text-rose-300">
                    Recursos pendentes: {graphicsSnap.failedAssets.join(', ')}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => manualRecoverSceneRef.current?.()}
                className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>TENTAR RECUPERAR CENA 3D</span>
              </button>
              <button
                type="button"
                onClick={handleExitToMenuClick}
                className="px-4 min-h-[44px] rounded-xl bg-[#221B36] hover:bg-[#2E2448] border border-white/15 text-slate-100 font-semibold text-xs sm:text-sm cursor-pointer"
              >
                Voltar ao Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
