import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Backpack,
  Bell,
  CalendarDays,
  ChevronRight,
  Cloud,
  Coins,
  Compass,
  Crown,
  Flame,
  FlaskConical,
  Gem,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Lock,
  LogIn,
  Map as MapIcon,
  Music,
  Rotate3d,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sword,
  Swords,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getClaimableBattlePassCount,
  normalizeBattlePassState,
} from '../data/battlePass';
import { DRAGON_EGG_MAP, DRAGON_EGGS, getDragonEvolutionStage } from '../data/dragons';
import type { ActiveSeasonalEventPayload } from '../data/globalEventLocations';
import { HERO_MAP } from '../data/heroes';
import { LOBBY_I18N_PT_PT, type LobbyI18nKey } from '../data/lobbyI18n';
import { MAP_LOOKUP } from '../data/maps';
import {
  getClaimableAchievementsCount,
  getEquippedTitle,
} from '../data/progression';
import { evaluateSeason2Unlock, SEASON2_LOCK_MESSAGE } from '../data/season2Progression';
import { resolveHeroVisualLoadout } from '../data/heroVisualLoadout';
import { audioEngine } from '../services/audio';
import { CloudSyncStatus, getCloudSyncStatus, subscribeCloudSyncStatus } from '../services/firebase';
import { getCombinedHeroCombatStats } from '../services/storage';
import {
  DragonId,
  GameSettings,
  HeroId,
  PlayerProfile,
  PremiumCategoryId,
  ScreenId,
} from '../types/game';
import type { DiamondMarketSectionTab } from './DiamondMarketModal';
import { GlobalActiveEventsIndicator } from './GlobalActiveEventsIndicator';
import { HeroAvatar } from './HeroAvatar';
import { HomeLobbyArt } from './HomeLobbyArt';
import { HomeSceneBackdrop } from './HomeSceneBackdrop';
import {
  applySpinDragDelta,
  createLobbySpinState,
  isCleanTap,
  isDoubleTap,
  isHorizontalSpinDrag,
  nextLobbySpinPhase,
  shouldReturnToArt,
  SPIN_CROSSFADE_MS,
  SPIN_IDLE_RETURN_MS,
  type LobbySpinPhase,
  type LobbySpinState,
  type TapSample,
} from './lobbySpinGesture';

// O fundo padrão do lobby é a arte pintada do herói selecionado
// (HomeLobbyArt). O salão 3D (Three.js) é o pedaço mais pesado do menu e
// só entra (chunk lazy) em dois casos: fallback se a arte falhar ao
// carregar, ou quando o jogador arrasta o personagem para girar — aí a
// cena 3D assume com crossfade e volta para a arte ao ficar ociosa.
const HomeHallStage3D = lazy(() =>
  import('./HomeHallStage3D').then((m) => ({ default: m.HomeHallStage3D }))
);

interface MainMenuProps {
  profile: PlayerProfile;
  firebaseUser: User | null;
  activeSeasonalEvents?: ActiveSeasonalEventPayload[];
  seasonalServerNowMs?: number;
  onNavigate: (screen: ScreenId) => void;
  onStartHunt: () => void;
  onStartOpenWorld?: (continent?: 'darkoria_classic' | 'despertar_dos_ceus') => void;
  onStartFinalChallenge?: () => void;
  onOpenSettings: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onOpenLogin: () => void;
  onOpenGoogleDrive?: () => void;
  onOpenDiamondMarket?: (section?: DiamondMarketSectionTab, category?: PremiumCategoryId) => void;
  onOpenWeapons?: () => void;
  onOpenEvents?: () => void;
  onSelectSeasonalEvent?: (event: ActiveSeasonalEventPayload) => void;
  onOpenEventChronicles?: () => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

interface NotificationEntry {
  id: string;
  title: string;
  detail: string;
  target: ScreenId | 'events';
}

export function MainMenu({
  profile,
  firebaseUser,
  activeSeasonalEvents = [],
  seasonalServerNowMs = Date.now(),
  onNavigate,
  onStartHunt,
  onStartOpenWorld,
  onStartFinalChallenge,
  onOpenSettings,
  onUpdateSettings,
  onOpenLogin,
  onOpenGoogleDrive,
  onOpenDiamondMarket,
  onOpenWeapons,
  onOpenEvents,
  onSelectSeasonalEvent,
  onOpenEventChronicles,
  isAdmin = false,
  onOpenAdmin,
}: MainMenuProps) {
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [summaryDrawerOpen, setSummaryDrawerOpen] = useState(false);
  // Herói cuja arte pintada falhou ao carregar: só ele cai para a cena 3D;
  // trocar de herói tenta a arte do novo herói normalmente.
  const [lobbyArtFailedHeroId, setLobbyArtFailedHeroId] = useState<HeroId | null>(null);

  // --- Girar o personagem (híbrido arte pintada ↔ cena 3D) ---
  // Padrão: arte frontal leve. Arrastar horizontalmente sobre o herói
  // monta a cena 3D (lazy) já girando conforme o dedo/mouse; soltar e
  // ficar ocioso, toque duplo ou o botão "Voltar à arte" fazem crossfade
  // de volta e desmontam o WebGL. Ver lobbySpinGesture.ts.
  const [spinPhase, setSpinPhase] = useState<LobbySpinPhase>('art');
  const [hasSpunHero, setHasSpunHero] = useState(false);
  const spinPhaseRef = useRef<LobbySpinPhase>('art');
  spinPhaseRef.current = spinPhase;
  const spinStateRef = useRef<LobbySpinState>(createLobbySpinState());
  const spinGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    startedAt: number;
    movedPx: number;
    active: boolean;
  } | null>(null);
  const lastTapRef = useRef<TapSample | null>(null);
  const lastSpinInteractRef = useRef(0);
  const spinIdleTimerRef = useRef<number | null>(null);
  const spinReturnTimerRef = useRef<number | null>(null);

  const clearSpinTimer = (timerRef: { current: number | null }) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const startReturnToArt = () => {
    if (spinPhaseRef.current === 'art') return;
    clearSpinTimer(spinIdleTimerRef);
    setSpinPhase((phase) => nextLobbySpinPhase(phase, 'idle-timeout'));
    clearSpinTimer(spinReturnTimerRef);
    spinReturnTimerRef.current = window.setTimeout(() => {
      spinReturnTimerRef.current = null;
      setSpinPhase((phase) => nextLobbySpinPhase(phase, 'return-finished'));
      // Próximo giro começa frontal, como a arte.
      spinStateRef.current = createLobbySpinState();
    }, SPIN_CROSSFADE_MS + 60);
  };

  const scheduleSpinIdleReturn = () => {
    clearSpinTimer(spinIdleTimerRef);
    const elapsed = Date.now() - lastSpinInteractRef.current;
    const delay = Math.max(300, SPIN_IDLE_RETURN_MS - elapsed);
    spinIdleTimerRef.current = window.setTimeout(() => {
      spinIdleTimerRef.current = null;
      if (
        shouldReturnToArt({
          phase: spinPhaseRef.current,
          isDragging: spinStateRef.current.isDragging,
          lastInteractionAtMs: lastSpinInteractRef.current,
          nowMs: Date.now(),
        })
      ) {
        startReturnToArt();
      } else if (spinPhaseRef.current === 'spinning') {
        scheduleSpinIdleReturn();
      }
    }, delay);
  };

  const noteSpinInteract = () => {
    lastSpinInteractRef.current = Date.now();
    if (spinPhaseRef.current === 'spinning') scheduleSpinIdleReturn();
  };

  const enterSpinMode = (initialDragPx: number) => {
    clearSpinTimer(spinReturnTimerRef);
    if (spinPhaseRef.current === 'art') {
      spinStateRef.current = createLobbySpinState();
      if (initialDragPx !== 0) {
        applySpinDragDelta(spinStateRef.current, initialDragPx);
      }
    }
    spinStateRef.current.isDragging = true;
    setHasSpunHero(true);
    setSpinPhase((phase) => nextLobbySpinPhase(phase, 'horizontal-drag'));
    lastSpinInteractRef.current = Date.now();
    scheduleSpinIdleReturn();
  };

  // Trocar de herói volta para a arte frontal do novo herói.
  useEffect(() => {
    clearSpinTimer(spinIdleTimerRef);
    clearSpinTimer(spinReturnTimerRef);
    spinStateRef.current = createLobbySpinState();
    spinGestureRef.current = null;
    lastTapRef.current = null;
    setSpinPhase((phase) => nextLobbySpinPhase(phase, 'hero-changed'));
  }, [profile.selectedHeroId]);

  useEffect(
    () => () => {
      clearSpinTimer(spinIdleTimerRef);
      clearSpinTimer(spinReturnTimerRef);
    },
    []
  );

  const handleSpinPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (spinGestureRef.current) return; // um dedo por vez
    spinGestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      startedAt: Date.now(),
      movedPx: 0,
      active: spinPhaseRef.current === 'spinning',
    };
    if (spinPhaseRef.current === 'spinning') {
      spinStateRef.current.isDragging = true;
      spinStateRef.current.angularVelocity = 0;
      noteSpinInteract();
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSpinPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = spinGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    const dxTotal = e.clientX - gesture.startX;
    const dyTotal = e.clientY - gesture.startY;
    const dxStep = e.clientX - gesture.lastX;
    gesture.movedPx += Math.abs(dxStep);
    gesture.lastX = e.clientX;

    if (!gesture.active) {
      if (!isHorizontalSpinDrag(dxTotal, dyTotal)) return;
      gesture.active = true;
      enterSpinMode(dxTotal);
      return;
    }
    if (dxStep !== 0) {
      applySpinDragDelta(spinStateRef.current, dxStep);
      noteSpinInteract();
    }
  };

  const handleSpinPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = spinGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    spinGestureRef.current = null;
    spinStateRef.current.isDragging = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (isCleanTap(gesture.movedPx, Date.now() - gesture.startedAt)) {
      const tap: TapSample = { atMs: Date.now(), x: e.clientX, y: e.clientY };
      if (isDoubleTap(lastTapRef.current, tap)) {
        lastTapRef.current = null;
        if (spinPhaseRef.current === 'art') {
          enterSpinMode(0);
          spinStateRef.current.isDragging = false;
        } else {
          startReturnToArt();
        }
        return;
      }
      lastTapRef.current = tap;
    }
    if (spinPhaseRef.current === 'spinning') noteSpinInteract();
  };
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(() => getCloudSyncStatus());

  const audioPanelRef = useRef<HTMLDivElement | null>(null);
  const notifPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeCloudSyncStatus(setCloudStatus);
  }, []);

  useEffect(() => {
    if (!audioPanelOpen && !notificationsOpen) return;
    const handlePointerDown = (ev: PointerEvent) => {
      if (
        audioPanelOpen &&
        audioPanelRef.current &&
        !audioPanelRef.current.contains(ev.target as Node)
      ) {
        setAudioPanelOpen(false);
      }
      if (
        notificationsOpen &&
        notifPanelRef.current &&
        !notifPanelRef.current.contains(ev.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [audioPanelOpen, notificationsOpen]);

  const hero = HERO_MAP[profile.selectedHeroId];
  const map = MAP_LOOKUP[profile.selectedMapId];
  const equippedTitle = getEquippedTitle(profile);

  const combatSummary = useMemo(
    () => getCombinedHeroCombatStats(profile, profile.selectedHeroId),
    [profile]
  );
  const equippedLoadout = useMemo(
    () => resolveHeroVisualLoadout(profile.equipped, profile.inventory),
    [profile.equipped, profile.inventory]
  );

  const xpNeeded = Math.max(100, profile.accountLevel * 220);
  const xpPct = Math.min(100, Math.round((profile.accountXp / xpNeeded) * 100));

  const claimableMissionsCount =
    profile.missions.filter((m) => !m.claimed && m.progress >= m.target).length +
    (profile.weeklyMissions ?? []).filter((m) => !m.claimed && m.progress >= m.target).length;
  const claimableAchievementsCount = getClaimableAchievementsCount(profile);

  const bp = normalizeBattlePassState(profile.battlePass);
  const bpClaimable = getClaimableBattlePassCount(bp);

  const eggsFoundCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status !== 'not_found'
  ).length;
  const dragonsHatchedCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.dragons[d.id].unlocked
  ).length;
  const isLegendComplete = dragonsHatchedCount >= DRAGON_EGGS.length;
  const campaignPct = Math.round(((eggsFoundCount + dragonsHatchedCount) / 10) * 100);

  const activeDragonId: DragonId | null = useMemo(() => {
    if (
      profile.campaign.activeDragonId &&
      profile.campaign.dragons[profile.campaign.activeDragonId]?.unlocked
    ) {
      return profile.campaign.activeDragonId;
    }
    const firstUnlocked = DRAGON_EGGS.find((d) => profile.campaign.dragons[d.id].unlocked);
    return firstUnlocked ? firstUnlocked.id : null;
  }, [profile.campaign]);

  const activeDragonDef = activeDragonId ? DRAGON_EGG_MAP[activeDragonId] : null;
  const activeDragonProgress = activeDragonId ? profile.campaign.dragons[activeDragonId] : null;
  const activeDragonStage = activeDragonProgress
    ? getDragonEvolutionStage(activeDragonProgress.level)
    : null;

  const previewEggId: DragonId | null = useMemo(() => {
    if (activeDragonId) return null;
    const incubating = DRAGON_EGGS.find((d) => profile.campaign.eggs[d.id].isIncubating);
    if (incubating) return incubating.id;
    const found = DRAGON_EGGS.find((d) => profile.campaign.eggs[d.id].status !== 'not_found');
    return found ? found.id : 'ignar';
  }, [activeDragonId, profile.campaign.eggs]);

  const readyEggsCount = DRAGON_EGGS.filter((d) => {
    const e = profile.campaign.eggs[d.id];
    return (
      e.isIncubating &&
      e.incubationProgress >= e.incubationRequired &&
      !profile.campaign.dragons[d.id].unlocked
    );
  }).length;

  const notifications = useMemo<NotificationEntry[]>(() => {
    const list: NotificationEntry[] = [];
    if (claimableMissionsCount > 0) {
      list.push({
        id: 'missions_ready',
        title: `${claimableMissionsCount} Missão(ões) Concluída(s)`,
        detail: 'Resgate ouro, XP e cristais pendentes.',
        target: 'missions',
      });
    }
    if (bpClaimable > 0) {
      list.push({
        id: 'bp_ready',
        title: `${bpClaimable} Recompensa(s) no Passe DARK`,
        detail: `Temporada 1 · Nível ${bp.level}`,
        target: 'battle_pass',
      });
    }
    if (claimableAchievementsCount > 0) {
      list.push({
        id: 'ach_ready',
        title: `${claimableAchievementsCount} Conquista(s) Pronta(s)`,
        detail: 'Abra seu Perfil para resgatar.',
        target: 'profile',
      });
    }
    if (readyEggsCount > 0) {
      list.push({
        id: 'egg_ready',
        title: `${readyEggsCount} Ovo(s) Pronto(s) para Chocar`,
        detail: 'Visite o Laboratório / Santuário dos Dragões.',
        target: 'treasures',
      });
    }
    for (const ev of activeSeasonalEvents.slice(0, 2)) {
      list.push({
        id: `ev_${ev.id}`,
        title: ev.name,
        detail: ev.regions[0] ? `${ev.regions[0]} · Ativo agora` : 'Evento Global ativo',
        target: 'events',
      });
    }
    return list;
  }, [
    claimableMissionsCount,
    bpClaimable,
    bp.level,
    claimableAchievementsCount,
    readyEggsCount,
    activeSeasonalEvents,
  ]);

  const isAudioMuted = !profile.settings.bgmEnabled && !profile.settings.sfxEnabled;
  const qualityLabel =
    profile.settings.performanceMode === 'auto'
      ? 'Auto'
      : profile.settings.performanceMode === 'mobile_eco'
        ? 'Baixo'
        : profile.settings.performanceMode === 'balanced'
          ? 'Médio'
          : 'Alto';

  // Dedicated single-purpose UI handlers (no dynamic screen hijacking)
  const handleOpenProfileScreen = () => {
    audioEngine.playUiClick();
    onNavigate('profile');
  };

  const handleOpenCrystalMarket = () => {
    audioEngine.playUiClick();
    if (onOpenDiamondMarket) {
      onOpenDiamondMarket('vitrine', 'destaques');
    } else {
      onNavigate('shop');
    }
  };

  const handleOpenAccountLoginModal = () => {
    audioEngine.playUiClick();
    onOpenLogin();
  };

  const handleOpenAdminPanelModal = () => {
    audioEngine.playUiClick();
    onOpenAdmin?.();
  };

  const handleOpenBattlePassFromHeader = () => {
    audioEngine.playUiClick();
    onNavigate('battle_pass');
  };

  const handleToggleNotificationsPanel = () => {
    audioEngine.playUiClick();
    setAudioPanelOpen(false);
    setNotificationsOpen((v) => !v);
  };

  const handleToggleAudioPanel = () => {
    audioEngine.playUiClick();
    setNotificationsOpen(false);
    setAudioPanelOpen((v) => !v);
  };

  const handleOpenSettingsModal = () => {
    audioEngine.playUiClick();
    onOpenSettings();
  };

  const handleOpenShopScreen = () => {
    audioEngine.playUiClick();
    onNavigate('shop');
  };

  const handleOpenPremiumMarket = () => {
    audioEngine.playUiClick();
    if (onOpenDiamondMarket) {
      onOpenDiamondMarket('vitrine', 'destaques');
    } else {
      onNavigate('shop');
    }
  };

  const handleOpenBattlePassScreen = () => {
    audioEngine.playUiClick();
    onNavigate('battle_pass');
  };

  const handleOpenMissionsScreen = () => {
    audioEngine.playUiClick();
    onNavigate('missions');
  };

  const handleOpenEventsChronicles = () => {
    audioEngine.playUiClick();
    if (onOpenEvents) {
      onOpenEvents();
    } else {
      onNavigate('journal');
    }
  };

  const handleToggleHeroSummaryDrawer = () => {
    audioEngine.playUiClick();
    setSummaryDrawerOpen((v) => !v);
  };

  const handleOpenMultiplayerScreen = () => {
    audioEngine.playUiClick();
    onNavigate('multiplayer');
  };

  const handleOpenSeason2OpenWorld = () => {
    audioEngine.playUiClick();
    if (onStartOpenWorld) {
      onStartOpenWorld('despertar_dos_ceus');
    } else {
      onNavigate('world_map');
    }
  };

  const handleOpenDragonsSanctuary = () => {
    audioEngine.playUiClick();
    onNavigate('dragons');
  };

  const handleEnterOpenWorld = () => {
    audioEngine.playEpicStart();
    if (onStartOpenWorld) {
      onStartOpenWorld();
    } else {
      onNavigate('world_map');
    }
  };

  const handleOpenMapModeSelector = () => {
    audioEngine.playUiClick();
    onNavigate('maps');
  };

  const handleStartPlay = () => {
    audioEngine.playEpicStart();
    onStartHunt();
  };

  const handleContinueCampaign = () => {
    audioEngine.playEpicStart();
    if (isLegendComplete && onStartFinalChallenge) {
      onStartFinalChallenge();
      return;
    }
    if (onStartOpenWorld) {
      onStartOpenWorld();
      return;
    }
    onNavigate('campaign');
  };

  const handleOpenInventoryAll = () => {
    audioEngine.playUiClick();
    onNavigate('inventory');
  };

  const handleOpenEquipmentWeapons = () => {
    audioEngine.playUiClick();
    if (onOpenWeapons) {
      onOpenWeapons();
    } else {
      onNavigate('inventory');
    }
  };

  const handleOpenHeroBuilds = () => {
    audioEngine.playUiClick();
    onNavigate('characters');
  };

  const handleOpenTreasuresSanctuary = () => {
    audioEngine.playUiClick();
    onNavigate('treasures');
  };

  const handleOpenJournalCodex = () => {
    audioEngine.playUiClick();
    onNavigate('journal');
  };

  const handleOpenWorldMapScreen = () => {
    audioEngine.playUiClick();
    onNavigate('world_map');
  };

  const handleNotificationTarget = (target: ScreenId | 'events') => {
    audioEngine.playUiClick();
    if (target === 'events') {
      handleOpenEventsChronicles();
      return;
    }
    onNavigate(target);
  };

  const cycleQualityPreset = () => {
    audioEngine.playUiClick();
    const curr = profile.settings.performanceMode;
    if (curr === 'auto') {
      onUpdateSettings({
        performanceMode: 'mobile_eco',
        targetFps: 30,
        resolutionScale: 0.75,
        shadowsEnabled: false,
        bloomEnabled: false,
      });
    } else if (curr === 'mobile_eco') {
      onUpdateSettings({
        performanceMode: 'balanced',
        targetFps: 60,
        resolutionScale: 1.0,
        shadowsEnabled: false,
        bloomEnabled: true,
      });
    } else if (curr === 'balanced') {
      onUpdateSettings({
        performanceMode: 'high',
        targetFps: 60,
        resolutionScale: 1.0,
        shadowsEnabled: true,
        bloomEnabled: true,
      });
    } else {
      onUpdateSettings({
        performanceMode: 'auto',
        targetFps: 60,
        resolutionScale: 1.0,
        shadowsEnabled: false,
        bloomEnabled: true,
      });
    }
  };

  const leftNavItems: Array<{
    id: string;
    i18nKey: LobbyI18nKey;
    label: string;
    ariaLabel: string;
    tooltip: string;
    icon: typeof ShoppingBag;
    accent: string;
    rimClass: string;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      id: 'shop',
      i18nKey: 'lobby.left.shop',
      label: LOBBY_I18N_PT_PT['lobby.left.shop'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.shop'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.left.shop'].tooltip,
      icon: ShoppingBag,
      accent: 'text-amber-300',
      rimClass: 'darkoria-ref-rim-gold',
      onClick: handleOpenShopScreen,
    },
    {
      id: 'premium',
      i18nKey: 'lobby.left.premium',
      label: LOBBY_I18N_PT_PT['lobby.left.premium'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.premium'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.left.premium'].tooltip,
      icon: Gem,
      accent: 'text-sky-300',
      rimClass: 'darkoria-ref-rim-cyan',
      onClick: handleOpenPremiumMarket,
    },
    {
      id: 'battle_pass',
      i18nKey: 'lobby.left.battlePass',
      label: LOBBY_I18N_PT_PT['lobby.left.battlePass'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.battlePass'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.left.battlePass'].tooltip,
      icon: Crown,
      accent: 'text-purple-300',
      rimClass: 'darkoria-ref-rim-violet',
      badge: bpClaimable,
      onClick: handleOpenBattlePassScreen,
    },
    {
      id: 'missions',
      i18nKey: 'lobby.left.missions',
      label: LOBBY_I18N_PT_PT['lobby.left.missions'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.missions'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.left.missions'].tooltip,
      icon: ScrollText,
      accent: 'text-emerald-300',
      rimClass: 'darkoria-ref-rim-emerald',
      badge: claimableMissionsCount,
      onClick: handleOpenMissionsScreen,
    },
    {
      id: 'events',
      i18nKey: 'lobby.left.events',
      label: LOBBY_I18N_PT_PT['lobby.left.events'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.events'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.left.events'].tooltip,
      icon: CalendarDays,
      accent: 'text-rose-300',
      rimClass: 'darkoria-ref-rim-rose',
      badge: activeSeasonalEvents.length,
      onClick: handleOpenEventsChronicles,
    },
  ];

  const primaryBottomItems: Array<{
    id: string;
    i18nKey: LobbyI18nKey;
    label: string;
    ariaLabel: string;
    tooltip: string;
    icon: typeof Backpack;
    accent: string;
    onClick: () => void;
  }> = [
    {
      id: 'inventory',
      i18nKey: 'lobby.dock.inventory',
      label: LOBBY_I18N_PT_PT['lobby.dock.inventory'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.inventory'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.dock.inventory'].tooltip,
      icon: Backpack,
      accent: 'text-sky-300',
      onClick: handleOpenInventoryAll,
    },
    {
      id: 'equipment',
      i18nKey: 'lobby.dock.equipment',
      label: LOBBY_I18N_PT_PT['lobby.dock.equipment'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.equipment'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.dock.equipment'].tooltip,
      icon: Sword,
      accent: 'text-rose-300',
      onClick: handleOpenEquipmentWeapons,
    },
    {
      id: 'builds',
      i18nKey: 'lobby.dock.builds',
      label: LOBBY_I18N_PT_PT['lobby.dock.builds'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.builds'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.dock.builds'].tooltip,
      icon: Shield,
      accent: 'text-amber-300',
      onClick: handleOpenHeroBuilds,
    },
  ];

  const extraBottomItems: Array<{
    id: string;
    i18nKey: LobbyI18nKey;
    label: string;
    ariaLabel: string;
    tooltip: string;
    icon: typeof Backpack;
    accent: string;
    onClick: () => void;
  }> = [
    {
      id: 'treasures',
      i18nKey: 'lobby.dock.treasures',
      label: LOBBY_I18N_PT_PT['lobby.dock.treasures'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.treasures'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.dock.treasures'].tooltip,
      icon: FlaskConical,
      accent: 'text-emerald-300',
      onClick: handleOpenTreasuresSanctuary,
    },
    {
      id: 'codice',
      i18nKey: 'lobby.dock.journal',
      label: LOBBY_I18N_PT_PT['lobby.dock.journal'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.journal'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.dock.journal'].tooltip,
      icon: ScrollText,
      accent: 'text-amber-200',
      onClick: handleOpenJournalCodex,
    },
    {
      id: 'map',
      i18nKey: 'lobby.dock.worldMap',
      label: LOBBY_I18N_PT_PT['lobby.dock.worldMap'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.worldMap'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.dock.worldMap'].tooltip,
      icon: Globe,
      accent: 'text-indigo-300',
      onClick: handleOpenWorldMapScreen,
    },
  ];

  const combatPower = Math.round(combatSummary.damage + combatSummary.maxHp * 0.2);

  return (
    <div className="relative h-dvh w-full max-w-[100vw] overflow-hidden box-border text-slate-100">
      {/* Fundo do lobby: arte pintada do herói selecionado (corpo inteiro
          sobre o círculo de invocação, dragão atrás). Se a arte falhar ao
          carregar (arquivo ainda não publicado), cai para o salão 3D. */}
      {lobbyArtFailedHeroId === profile.selectedHeroId ? (
        <Suspense fallback={<HomeSceneBackdrop />}>
          <HomeHallStage3D
            heroId={profile.selectedHeroId}
            activeDragonId={activeDragonId}
            activeDragonLevel={activeDragonProgress?.level ?? 1}
            previewEggId={previewEggId}
            equippedLoadout={equippedLoadout}
            settings={profile.settings}
            externalSpinRef={spinStateRef}
            onSpinInteract={noteSpinInteract}
          />
        </Suspense>
      ) : (
        <>
          {/* Arte pintada: padrão leve; some em crossfade ao girar. */}
          <div
            className="pointer-events-none transition-opacity ease-out"
            style={{
              opacity: spinPhase === 'spinning' ? 0 : 1,
              transitionDuration: `${SPIN_CROSSFADE_MS}ms`,
            }}
            aria-hidden={spinPhase === 'spinning'}
          >
            <HomeLobbyArt
              heroId={profile.selectedHeroId}
              performanceMode={profile.settings.performanceMode}
              onArtError={setLobbyArtFailedHeroId}
            />
          </div>

          {/* Cena 3D: só monta ao girar (lazy) e desmonta após o retorno
              à arte, liberando o WebGL. Preset gráfico via settings. */}
          {spinPhase !== 'art' && (
            <div
              className="transition-opacity ease-out"
              style={{
                opacity: spinPhase === 'spinning' ? 1 : 0,
                transitionDuration: `${SPIN_CROSSFADE_MS}ms`,
                pointerEvents: spinPhase === 'spinning' ? 'auto' : 'none',
              }}
              aria-hidden={spinPhase !== 'spinning'}
            >
              <Suspense fallback={<HomeSceneBackdrop />}>
                <HomeHallStage3D
                  heroId={profile.selectedHeroId}
                  activeDragonId={activeDragonId}
                  activeDragonLevel={activeDragonProgress?.level ?? 1}
                  previewEggId={previewEggId}
                  equippedLoadout={equippedLoadout}
                  settings={profile.settings}
                  externalSpinRef={spinStateRef}
                  onSpinInteract={noteSpinInteract}
                />
              </Suspense>
            </div>
          )}

          {/* Zona do gesto: só a área central do personagem, abaixo do HUD
              (botões laterais/inferiores continuam clicáveis). pan-y deixa
              o arrasto horizontal para nós sem travar gestos verticais. */}
          <div
            data-lobby-spin-zone=""
            role="button"
            aria-label={`Arraste para girar ${hero.name} e ver o modelo 3D`}
            onPointerDown={handleSpinPointerDown}
            onPointerMove={handleSpinPointerMove}
            onPointerUp={handleSpinPointerEnd}
            onPointerCancel={handleSpinPointerEnd}
            className="absolute left-1/2 top-[15%] bottom-[24%] z-[5] w-[min(62vw,560px)] -translate-x-1/2 cursor-grab touch-pan-y select-none active:cursor-grabbing"
          />

          {spinPhase === 'art' && !hasSpunHero && (
            <button
              type="button"
              onClick={() => {
                enterSpinMode(0);
                spinStateRef.current.isDragging = false;
              }}
              className="darkoria-btn-press absolute bottom-[17.5%] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-amber-100/90 backdrop-blur-sm cursor-pointer whitespace-nowrap"
              aria-label="Girar o personagem em 3D"
            >
              <Rotate3d className="h-3.5 w-3.5 text-amber-300" />
              Arraste para girar
            </button>
          )}
          {spinPhase === 'spinning' && (
            <button
              type="button"
              onClick={startReturnToArt}
              className="darkoria-btn-press absolute bottom-[17.5%] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-amber-100/90 backdrop-blur-sm cursor-pointer whitespace-nowrap"
              aria-label="Voltar à arte pintada do lobby"
            >
              <ImageIcon className="h-3.5 w-3.5 text-amber-300" />
              Voltar à arte
            </button>
          )}
        </>
      )}

      <div className="hud-root">
      {/* TOP REGION: Reference-Matched Circular Avatar + Beveled Currencies + Utility Square Buttons */}
      <header
        className="relative z-30 pointer-events-auto w-full min-w-0 bg-gradient-to-b from-[#07080F]/90 via-[#090B14]/45 to-transparent"
      >
        <div className="max-w-[1440px] mx-auto px-2 sm:px-5 pb-1 flex items-center justify-between gap-1 sm:gap-2 min-w-0">
          {/* Top-Left: Circular Gold-Rimmed Medallion + Level Badge + Beveled Currencies */}
          <div className="flex items-center gap-1 sm:gap-2.5 min-w-0 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={handleOpenProfileScreen}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.profile'].key}
              className="darkoria-btn-press group relative shrink-0 cursor-pointer rounded-full p-[2px] bg-gradient-to-b from-[#f9df8a] via-[#c88d2c] to-[#5e370a] shadow-[0_6px_18px_rgba(0,0,0,0.8)]"
              aria-label={`${LOBBY_I18N_PT_PT['lobby.top.profile'].ariaLabel} (${profile.playerName}, nível ${profile.accountLevel})`}
              title={`${profile.playerName} · Nível ${profile.accountLevel}`}
            >
              <HeroAvatar
                heroId={profile.selectedHeroId}
                size="sm"
                className="w-9 h-9 sm:w-12 sm:h-12 rounded-full border border-[#0b0d14]"
              />
              <span className="absolute -bottom-0.5 -right-0.5 min-w-[17px] sm:min-w-[20px] h-[15px] sm:h-[18px] px-1 rounded bg-[#141722] border border-[#e3b353] font-mono-num text-[9px] sm:text-[10px] font-bold text-amber-100 flex items-center justify-center leading-none shadow-md">
                {profile.accountLevel}
              </span>
            </button>

            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                {/* Ouro */}
                <div
                  data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.coins'].key}
                  className="darkoria-ref-plaque flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-sm min-w-0"
                  title={LOBBY_I18N_PT_PT['lobby.top.coins'].tooltip}
                >
                  <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                  <span className="font-mono-num font-bold text-amber-50 truncate">
                    {profile.coins.toLocaleString('pt-BR')}
                  </span>
                </div>

                {/* Cristais (Preserva sincronização data-hud-diamonds) */}
                <button
                  type="button"
                  onClick={handleOpenCrystalMarket}
                  data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.crystals'].key}
                  className="darkoria-ref-plaque darkoria-ref-rim-cyan darkoria-btn-press flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-sm cursor-pointer min-w-0"
                  title={LOBBY_I18N_PT_PT['lobby.top.crystals'].tooltip}
                  aria-label={LOBBY_I18N_PT_PT['lobby.top.crystals'].ariaLabel}
                >
                  <Gem className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
                  <span data-hud-diamonds="" className="font-mono-num font-bold text-sky-100 truncate">
                    {profile.crystals.toLocaleString('pt-BR')}
                  </span>
                </button>
              </div>

              {/* Compact XP Progress Strip matching video top-left HUD */}
              <div className="hidden sm:flex items-center gap-2 pl-0.5">
                <span className="text-[10px] font-display font-bold tracking-wider text-amber-200/90 uppercase truncate max-w-[110px]">
                  {hero.name}
                </span>
                <div
                  className="w-28 h-1.5 rounded-full bg-black/75 border border-amber-400/35 overflow-hidden"
                  title={`XP da conta: ${xpPct}%`}
                >
                  <div
                    className="h-full bg-gradient-to-r from-red-600 via-amber-400 to-yellow-200"
                    style={{ width: `${Math.max(4, xpPct)}%` }}
                  />
                </div>
                <span className="font-mono-num text-[9px] font-bold text-slate-300">{xpPct}%</span>
              </div>
            </div>
          </div>

          {/* Top-Right: Square Beveled Icon Buttons (Crown=Passe VIP, Bell=Notificações, Speaker=Áudio, Gear=Definições) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={cycleQualityPreset}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.quality'].key}
              className="hidden lg:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1 rounded-md darkoria-ref-bevel-btn text-[11px] font-semibold text-amber-200 cursor-pointer whitespace-nowrap"
              title={LOBBY_I18N_PT_PT['lobby.top.quality'].tooltip}
              aria-label={`${LOBBY_I18N_PT_PT['lobby.top.quality'].ariaLabel}: ${qualityLabel}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{qualityLabel}</span>
            </button>

            {!firebaseUser ? (
              <button
                type="button"
                onClick={handleOpenAccountLoginModal}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.accountLink'].key}
                className="darkoria-ref-bevel-btn darkoria-ref-rim-gold min-w-[32px] h-[32px] sm:min-w-[40px] sm:h-[40px] px-1.5 sm:px-2.5 rounded-md text-amber-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                title={LOBBY_I18N_PT_PT['lobby.top.accountLink'].tooltip}
                aria-label={LOBBY_I18N_PT_PT['lobby.top.accountLink'].ariaLabel}
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden md:inline">{LOBBY_I18N_PT_PT['lobby.top.accountLink'].label}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenProfileScreen}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.accountCloud'].key}
                className={`hidden xl:flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-md darkoria-ref-bevel-btn text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                  firebaseUser.emailVerified && cloudStatus === 'synced'
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }`}
                title={LOBBY_I18N_PT_PT['lobby.top.accountCloud'].tooltip}
                aria-label={LOBBY_I18N_PT_PT['lobby.top.accountCloud'].ariaLabel}
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {cloudStatus === 'synced'
                    ? LOBBY_I18N_PT_PT['lobby.top.accountCloud'].label
                    : LOBBY_I18N_PT_PT['lobby.top.accountCloud'].shortLabel}
                </span>
              </button>
            )}

            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={handleOpenAdminPanelModal}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.admin'].key}
                className="darkoria-ref-bevel-btn darkoria-ref-rim-rose w-[32px] h-[32px] sm:w-[42px] sm:h-[42px] rounded-md text-rose-200 flex items-center justify-center cursor-pointer shrink-0"
                title={LOBBY_I18N_PT_PT['lobby.top.admin'].tooltip}
                aria-label={LOBBY_I18N_PT_PT['lobby.top.admin'].ariaLabel}
              >
                <ShieldCheck className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </button>
            )}

            {/* Coroa -> Destino fixo e único: Passe de Batalha (nunca troca para Admin) */}
            <button
              type="button"
              onClick={handleOpenBattlePassFromHeader}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.vipPass'].key}
              className="darkoria-ref-bevel-btn darkoria-ref-rim-gold w-[32px] h-[32px] sm:w-[42px] sm:h-[42px] rounded-md bg-gradient-to-b from-[#4a3714] to-[#261c0a] text-amber-200 flex items-center justify-center cursor-pointer shrink-0"
              title={LOBBY_I18N_PT_PT['lobby.top.vipPass'].tooltip}
              aria-label={LOBBY_I18N_PT_PT['lobby.top.vipPass'].ariaLabel}
            >
              <Crown className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-amber-300 fill-amber-300/20" />
            </button>

            {/* Sino -> Painel de Notificações */}
            <div className="relative z-20 shrink-0" ref={notifPanelRef}>
              <button
                type="button"
                onClick={handleToggleNotificationsPanel}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.notifications'].key}
                className={`darkoria-ref-bevel-btn relative w-[32px] h-[32px] sm:w-[42px] sm:h-[42px] rounded-md flex items-center justify-center cursor-pointer ${
                  notificationsOpen
                    ? 'darkoria-ref-rim-gold text-amber-100'
                    : 'text-amber-100'
                }`}
                title={LOBBY_I18N_PT_PT['lobby.top.notifications'].tooltip}
                aria-label={LOBBY_I18N_PT_PT['lobby.top.notifications'].ariaLabel}
                aria-expanded={notificationsOpen}
              >
                <Bell className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                {notifications.length > 0 && (
                  <span className="hud-badge font-mono-num">
                    {notifications.length > 99 ? '99+' : notifications.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="animate-darkoria-modal-in absolute right-0 mt-2 w-72 rounded-xl bg-[#0F111D]/98 border border-amber-400/45 p-3 shadow-2xl z-50 space-y-2">
                  <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                    <span className="font-display text-xs font-bold tracking-wider text-amber-200">
                      NOTIFICAÇÕES
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Fechar notificações"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">
                      Nenhuma pendência no momento. Bom combate, caçador!
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            handleNotificationTarget(n.target);
                          }}
                          className="w-full text-left p-2 rounded-lg bg-[#171A2B] hover:bg-[#232840] border border-amber-500/20 hover:border-amber-400/50 transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-amber-100">{n.title}</div>
                          <div className="text-[11px] text-slate-300 mt-0.5">{n.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Som -> Painel Rápido de Áudio */}
            <div className="relative z-10 shrink-0" ref={audioPanelRef}>
              <button
                type="button"
                onClick={handleToggleAudioPanel}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.audio'].key}
                className={`darkoria-ref-bevel-btn w-[32px] h-[32px] sm:w-[42px] sm:h-[42px] rounded-md flex items-center justify-center cursor-pointer ${
                  audioPanelOpen
                    ? 'darkoria-ref-rim-gold text-amber-100'
                    : 'text-amber-100'
                }`}
                title={LOBBY_I18N_PT_PT['lobby.top.audio'].tooltip}
                aria-label={LOBBY_I18N_PT_PT['lobby.top.audio'].ariaLabel}
                aria-expanded={audioPanelOpen}
              >
                {isAudioMuted ? (
                  <VolumeX className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-amber-200" />
                )}
              </button>

              {audioPanelOpen && (
                <div className="animate-darkoria-modal-in absolute right-0 mt-2 w-64 rounded-xl bg-[#0F111D]/98 border border-amber-400/45 p-3.5 shadow-2xl space-y-3 z-50">
                  <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                    <span className="font-display text-xs font-bold tracking-wider text-amber-200">
                      ÁUDIO
                    </span>
                    <button
                      type="button"
                      onClick={() => setAudioPanelOpen(false)}
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Fechar painel de áudio"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-slate-200">
                        <Music className="w-3.5 h-3.5 text-amber-300" />
                        Música
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.unlockAudio();
                          const next = !profile.settings.bgmEnabled;
                          onUpdateSettings({ bgmEnabled: next });
                          if (next) audioEngine.setBgmTrack('menu');
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                          profile.settings.bgmEnabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {profile.settings.bgmEnabled ? 'Ligada' : 'Muda'}
                      </button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={profile.settings.bgmVolume}
                      disabled={!profile.settings.bgmEnabled}
                      onChange={(e) => onUpdateSettings({ bgmVolume: Number(e.target.value) })}
                      className="w-full accent-amber-400 cursor-pointer"
                      aria-label="Volume da música"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-slate-200">
                        <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                        Efeitos
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ sfxEnabled: !profile.settings.sfxEnabled })
                        }
                        className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                          profile.settings.sfxEnabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {profile.settings.sfxEnabled ? 'Ligado' : 'Mudo'}
                      </button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={profile.settings.sfxVolume}
                      disabled={!profile.settings.sfxEnabled}
                      onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                      className="w-full accent-amber-400 cursor-pointer"
                      aria-label="Volume dos efeitos"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Definições */}
            <button
              type="button"
              onClick={handleOpenSettingsModal}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.settings'].key}
              className="darkoria-ref-bevel-btn w-[32px] h-[32px] sm:w-[42px] sm:h-[42px] rounded-md text-amber-100 flex items-center justify-center cursor-pointer shrink-0"
              title={LOBBY_I18N_PT_PT['lobby.top.settings'].tooltip}
              aria-label={LOBBY_I18N_PT_PT['lobby.top.settings'].ariaLabel}
            >
              <Settings className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      {/* MIDDLE STAGE: Centered Fiery Gold DARKORIA Logo + Slim Side Beveled Icon Rails */}
      <div
        className="relative z-20 min-h-0 min-w-0 w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 py-1 flex items-stretch justify-between gap-1 pointer-events-none"
      >
        {/* LEFT VERTICAL RAIL: Compact Dark Glassmorphism Icon Buttons */}
        <aside
          aria-label="Menu lateral esquerdo"
          className="hud-side-rail justify-center self-center shrink-0 pt-2 sm:pt-4"
        >
          {leftNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                data-i18n-key={item.i18nKey}
                className={`hud-btn darkoria-ref-glass-btn ${item.rimClass} group hover:z-30 focus-visible:z-30 md:w-[144px] md:px-3 flex items-center justify-center md:justify-start gap-2.5 cursor-pointer`}
                title={item.tooltip}
                aria-label={item.ariaLabel}
              >
                <Icon className={`w-5 h-5 shrink-0 ${item.accent}`} />
                <span className="hidden md:inline font-display text-[11px] font-bold tracking-wide text-slate-100 group-hover:text-amber-100 whitespace-nowrap truncate">
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="hud-badge font-mono-num md:static md:ml-auto">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </aside>

        {/* CENTER BREATHING SPACE — Centered Ornate DARKORIA Title Over Live 3D Stage */}
        <div className="flex-1 min-w-0 overflow-hidden flex flex-col items-center justify-start pointer-events-none pt-1 sm:pt-2 px-1">
          <h1 className="font-display darkoria-ref-logo text-center text-[23px] min-[390px]:text-[27px] sm:text-4xl lg:text-5xl font-extrabold tracking-[0.11em] sm:tracking-[0.16em] leading-none select-none max-w-full truncate">
            DARKORIA
          </h1>
        </div>

        {/* RIGHT VERTICAL RAIL: Compact Dark Glassmorphism Quick Actions */}
        <aside
          aria-label="Atalhos laterais direitos"
          className="hud-side-rail justify-start items-end shrink-0 pt-1"
        >
          <button
            type="button"
            onClick={handleToggleHeroSummaryDrawer}
            data-i18n-key={LOBBY_I18N_PT_PT['lobby.right.heroSummary'].key}
            className={`hud-btn darkoria-ref-glass-btn darkoria-ref-rim-gold lg:w-[134px] lg:px-3 flex items-center justify-center lg:justify-start gap-2 cursor-pointer ${
              summaryDrawerOpen ? 'brightness-125' : ''
            }`}
            title={LOBBY_I18N_PT_PT['lobby.right.heroSummary'].tooltip}
            aria-label={LOBBY_I18N_PT_PT['lobby.right.heroSummary'].ariaLabel}
            aria-expanded={summaryDrawerOpen}
          >
            <UserIcon className="w-5 h-5 shrink-0 text-amber-200" />
            <span className="hidden lg:inline font-display text-[11px] font-bold tracking-wider text-amber-100 whitespace-nowrap truncate">
              {combatPower} POD
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenMultiplayerScreen}
            data-i18n-key={LOBBY_I18N_PT_PT['lobby.right.multiplayer'].key}
            className="hud-btn darkoria-ref-glass-btn darkoria-ref-rim-violet lg:w-[134px] lg:px-3 flex items-center justify-center lg:justify-start gap-2 cursor-pointer"
            title={LOBBY_I18N_PT_PT['lobby.right.multiplayer'].tooltip}
            aria-label={LOBBY_I18N_PT_PT['lobby.right.multiplayer'].ariaLabel}
          >
            <Users className="w-5 h-5 shrink-0 text-purple-300" />
            <span className="hidden lg:inline font-display text-[11px] font-bold tracking-wider text-purple-100 whitespace-nowrap">
              {LOBBY_I18N_PT_PT['lobby.right.multiplayer'].label}
            </span>
          </button>

          {(() => {
            const s2Access = evaluateSeason2Unlock(profile.campaign.narrative, profile.season2);
            return (
              <button
                type="button"
                onClick={handleOpenSeason2OpenWorld}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.right.season2'].key}
                className={`hud-btn darkoria-ref-glass-btn lg:w-[134px] lg:px-3 flex items-center justify-center lg:justify-start gap-2 cursor-pointer ${
                  s2Access.unlocked ? 'darkoria-ref-rim-gold text-amber-200' : 'text-amber-100/90'
                }`}
                title={
                  s2Access.unlocked
                    ? LOBBY_I18N_PT_PT['lobby.right.season2'].tooltip
                    : `${SEASON2_LOCK_MESSAGE} (${s2Access.completedStageCount}/${s2Access.totalRequiredStages})`
                }
                aria-label={LOBBY_I18N_PT_PT['lobby.right.season2'].ariaLabel}
              >
                <span className="relative shrink-0">
                  <Compass className="w-5 h-5 text-amber-300" />
                  {!s2Access.unlocked && (
                    <Lock
                      className="w-2.5 h-2.5 text-amber-200 absolute -bottom-1 -right-1 bg-[#090B14] rounded-full p-[1px]"
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span className="hidden lg:inline font-display text-[11px] font-bold tracking-wider whitespace-nowrap">
                  {s2Access.unlocked
                    ? `T2 · ${String(profile.season2?.currentTerritoryNumber ?? 6).padStart(2, '0')}`
                    : `T2 · ${s2Access.completedStageCount}/${s2Access.totalRequiredStages}`}
                </span>
              </button>
            );
          })()}

          <button
            type="button"
            onClick={handleOpenDragonsSanctuary}
            data-i18n-key={LOBBY_I18N_PT_PT['lobby.right.dragons'].key}
            className="hud-btn darkoria-ref-glass-btn darkoria-ref-rim-orange lg:w-[134px] lg:px-3 flex items-center justify-center lg:justify-start gap-2 cursor-pointer"
            title={LOBBY_I18N_PT_PT['lobby.right.dragons'].tooltip}
            aria-label={LOBBY_I18N_PT_PT['lobby.right.dragons'].ariaLabel}
          >
            <Flame className="w-5 h-5 shrink-0 text-orange-400" />
            <span className="hidden lg:inline font-mono-num text-[11px] font-bold text-orange-100 whitespace-nowrap">
              {dragonsHatchedCount}/5
            </span>
          </button>
        </aside>
      </div>

      {/* COLLAPSIBLE HERO SUMMARY DRAWER (Opens cleanly without blocking the 3D scene by default) */}
      {summaryDrawerOpen && (
        <div
          className="animate-darkoria-modal-in fixed right-3 top-[66px] z-50 w-[268px] max-w-[calc(100vw-24px)] rounded-xl bg-[#0D101B]/96 border border-amber-400/55 p-3.5 shadow-2xl space-y-2.5"
          role="dialog"
          aria-label="Resumo do Herói e Campanha"
        >
          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-amber-200 truncate">
                {hero.name} · Nv.{profile.heroLevels[hero.id] ?? 1}
              </div>
              <div className="text-[10px] truncate" style={{ color: equippedTitle.color }}>
                {hero.role} · {equippedTitle.name}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSummaryDrawerOpen(false)}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Fechar resumo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono-num text-slate-200">
            <div className="rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-center">
              <div className="text-[9px] text-slate-400">HP</div>
              <div className="font-bold">{Math.round(combatSummary.maxHp)}</div>
            </div>
            <div className="rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-center">
              <div className="text-[9px] text-slate-400">ATQ</div>
              <div className="font-bold">{Math.round(combatSummary.damage)}</div>
            </div>
            <div className="rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-center">
              <div className="text-[9px] text-slate-400">DEF</div>
              <div className="font-bold">{Math.round(combatSummary.armor * 100)}%</div>
            </div>
          </div>

          {equippedLoadout?.weapon && (
            <div className="text-[11px] text-rose-200/95 truncate">
              Arma: <span className="font-semibold">{equippedLoadout.weapon.name}</span>
            </div>
          )}

          {activeDragonDef && activeDragonProgress && (
            <div className="flex items-center gap-2 rounded-lg bg-[#1A1216] border border-orange-500/35 p-2">
              <img
                src={activeDragonDef.dragonImageUrl}
                alt={activeDragonDef.dragonName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-md object-cover border border-amber-400/50 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-amber-100 truncate">
                  {activeDragonDef.dragonName}
                </div>
                <div className="text-[10px] text-slate-300 truncate">
                  {activeDragonStage?.label ?? 'Companheiro'} · Nv.{activeDragonProgress.level}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSummaryDrawerOpen(false);
              handleContinueCampaign();
            }}
            className="darkoria-btn-press w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#5C1A1B] to-[#9A3412] border border-amber-400/60 text-xs font-display font-bold text-amber-100 flex items-center justify-between cursor-pointer"
          >
            <span>{isLegendComplete ? 'Desafio Final: Azrak' : 'Continuar Campanha'}</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setSummaryDrawerOpen(false);
              onNavigate('campaign');
            }}
            className="darkoria-btn-press w-full min-h-[34px] px-3 py-1 rounded-lg bg-[#1A1426] border border-amber-400/35 text-[11px] font-semibold text-amber-200 flex items-center justify-between cursor-pointer"
          >
            <span>Fases da Campanha</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </button>

          <div className="flex items-center justify-between text-[10px] text-slate-300 px-0.5">
            <span>Campanha</span>
            <span className="font-mono-num font-bold text-amber-200">{campaignPct}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-black/75 border border-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-red-600 via-amber-400 to-yellow-200"
              style={{ width: `${Math.max(3, xpPct)}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-0.5">
            {extraBottomItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSummaryDrawerOpen(false);
                    item.onClick();
                  }}
                  className="darkoria-ref-bevel-btn min-h-[38px] px-2 py-1 rounded-md flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <Icon className={`w-3.5 h-3.5 ${item.accent}`} />
                  <span className="font-display text-[9px] font-bold tracking-wide text-slate-200">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {onOpenGoogleDrive && (
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setSummaryDrawerOpen(false);
                onOpenGoogleDrive();
              }}
              className="darkoria-btn-press w-full min-h-[34px] px-2 py-1 rounded-lg bg-[#131928] border border-sky-400/35 text-[11px] font-semibold text-sky-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5 text-sky-300" />
              <span>Backup Google Drive</span>
            </button>
          )}
        </div>
      )}

      {/* BOTTOM REGION: Clear Mode Banners + INVENTÁRIO/EQUIP./BUILDS + Gold JOGAR CTA */}
      <footer className="relative z-30 w-full min-w-0 pointer-events-none bg-gradient-to-t from-[#06070C]/92 via-[#080A12]/65 to-transparent">
        <div className="hud-bottom-dock max-w-[1440px] mx-auto w-full sm:px-5 pt-1">
          {/* Active World Event Banner docked cleanly above the mode bar (zero CTA overlap) */}
          {activeSeasonalEvents.length > 0 && (
            <div className="flex justify-center md:justify-start min-w-0 w-full">
              <div className="w-full sm:w-auto max-w-full min-w-0">
                <GlobalActiveEventsIndicator
                  activeEvents={activeSeasonalEvents}
                  serverNowMs={seasonalServerNowMs}
                  variant="lobby"
                  popoverDirection="up"
                  onSelectEvent={(ev) => {
                    if (onSelectSeasonalEvent) {
                      onSelectSeasonalEvent(ev);
                    } else {
                      handleOpenEventsChronicles();
                    }
                  }}
                  onOpenChronicles={() => {
                    if (onOpenEventChronicles) {
                      onOpenEventChronicles();
                    } else {
                      handleOpenEventsChronicles();
                    }
                  }}
                />
              </div>
            </div>
          )}

          {/* Responsive Footer: Mode banners + Bottom Dock (INVENTÁRIO / EQUIP. / BUILDS) + Primary CTA (JOGAR) */}
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-2 w-full min-w-0">
            {/* Mode Banners: 2-column row on Mobile Portrait; Stacked right-side cards directly over JOGAR on md+ */}
            <div className="grid grid-cols-2 md:hidden gap-2 w-full min-w-0">
              <button
                type="button"
                onClick={handleEnterOpenWorld}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].key}
                title={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].tooltip}
                aria-label={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].ariaLabel}
                className="darkoria-btn-press darkoria-ref-banner-blue w-full min-w-0 min-h-[44px] px-2 py-1 rounded-md flex items-center justify-between gap-1 cursor-pointer overflow-hidden"
              >
                <span className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                  <MapIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span className="min-w-0 flex flex-col items-start text-left leading-none">
                    <span className="text-[7.5px] font-bold tracking-[0.06em] uppercase text-sky-200/85 truncate max-w-full">
                      {LOBBY_I18N_PT_PT['lobby.modes.openWorld'].kicker}
                    </span>
                    <span className="font-display text-[9.5px] sm:text-[11px] font-extrabold tracking-[0.02em] leading-[1.15] text-sky-50 truncate max-w-full mt-0.5">
                      {LOBBY_I18N_PT_PT['lobby.modes.openWorld'].label}
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-sky-200/90 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleOpenMapModeSelector}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].key}
                title={`${LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].tooltip} (${map.name})`}
                aria-label={`${LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].ariaLabel}: ${map.name}`}
                className="darkoria-btn-press darkoria-ref-banner-forest w-full min-w-0 min-h-[44px] px-2 py-1 rounded-md flex items-center justify-between gap-1 cursor-pointer overflow-hidden"
              >
                <span className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                  <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="min-w-0 flex flex-col items-start text-left leading-none">
                    <span className="text-[7.5px] font-bold tracking-[0.06em] uppercase text-amber-200/85 truncate max-w-full">
                      {LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].kicker}
                    </span>
                    <span className="font-display text-[9.5px] sm:text-[11px] font-extrabold tracking-[0.015em] leading-[1.15] text-amber-50 uppercase truncate max-w-full mt-0.5">
                      {map.name}
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-amber-200/85 shrink-0" />
              </button>
            </div>

            {/* Bottom Navigation Dock: INVENTÁRIO / EQUIP. / BUILDS (+ TESOUROS / CÓDICE / MAPA on tablet/desktop) */}
            <div className="grid grid-cols-[minmax(74px,1.22fr)_minmax(56px,0.9fr)_minmax(56px,0.9fr)_minmax(94px,1.15fr)] sm:grid-cols-[repeat(5,minmax(0,1fr))_minmax(136px,1.25fr)] md:flex md:items-stretch md:justify-between gap-1.5 sm:gap-2 w-full md:w-auto md:flex-1 min-w-0">
              <nav
                aria-label="Menu inferior de inventário e preparação"
                className="contents md:flex md:items-stretch md:gap-2 md:flex-1 md:min-w-0"
              >
                {primaryBottomItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      data-i18n-key={item.i18nKey}
                      title={item.tooltip}
                      aria-label={item.ariaLabel}
                      className="darkoria-ref-bevel-btn w-full min-w-0 md:w-auto md:flex-none min-h-[48px] sm:min-h-[54px] md:min-w-[98px] lg:min-w-[106px] px-1 sm:px-3 py-1.5 rounded-md flex flex-col items-center justify-center gap-1 cursor-pointer overflow-hidden"
                    >
                      <Icon className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 ${item.accent}`} />
                      <span className="font-display text-[clamp(8px,2.35vw,10px)] font-bold tracking-[0.015em] sm:tracking-[0.04em] text-amber-50 whitespace-nowrap leading-none">
                        {item.label}
                      </span>
                    </button>
                  );
                })}

                {extraBottomItems.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      data-i18n-key={item.i18nKey}
                      title={item.tooltip}
                      aria-label={item.ariaLabel}
                      className={`${
                        idx < 2 ? 'hidden sm:flex' : 'hidden lg:flex'
                      } darkoria-ref-bevel-btn w-full min-w-0 md:w-auto min-h-[48px] sm:min-h-[54px] md:min-w-[92px] px-1.5 sm:px-3 py-1.5 rounded-md flex-col items-center justify-center gap-1 cursor-pointer overflow-hidden`}
                    >
                      <Icon className={`w-[18px] h-[18px] shrink-0 ${item.accent}`} />
                      <span className="font-display text-[9.5px] sm:text-[10px] font-bold tracking-[0.03em] text-slate-100 whitespace-nowrap leading-none">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </nav>

              {/* Mobile Portrait Primary CTA: JOGAR */}
              <button
                type="button"
                onClick={handleStartPlay}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.cta.play'].key}
                title={LOBBY_I18N_PT_PT['lobby.cta.play'].tooltip}
                aria-label={`${LOBBY_I18N_PT_PT['lobby.cta.play'].ariaLabel}: ${map.name}`}
                className="md:hidden darkoria-ref-cta-gold relative overflow-hidden w-full min-w-0 min-h-[48px] sm:min-h-[54px] px-2 sm:px-5 py-2 rounded-md text-[#1c1003] font-display font-extrabold text-[clamp(12px,3.5vw,17px)] tracking-[0.06em] sm:tracking-[0.12em] flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
              >
                <span
                  className="pointer-events-none animate-darkoria-sheen absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  aria-hidden="true"
                />
                <Swords className="relative z-10 w-4 h-4 sm:w-5 sm:h-5 shrink-0 stroke-[2.4]" />
                <span className="relative z-10">{LOBBY_I18N_PT_PT['lobby.cta.play'].label}</span>
              </button>
            </div>

            {/* Widescreen Right-Side Stack (md+): MUNDO ABERTO + Map Selector stacked directly above dominant JOGAR CTA */}
            <div className="hidden md:flex flex-col gap-1.5 w-[248px] lg:w-[272px] shrink-0">
              <button
                type="button"
                onClick={handleEnterOpenWorld}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].key}
                title={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].tooltip}
                aria-label={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].ariaLabel}
                className="darkoria-btn-press darkoria-ref-banner-blue min-h-[40px] px-3 py-1 rounded-md flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <MapIcon className="w-4 h-4 text-sky-300 shrink-0" />
                  <span className="min-w-0 flex flex-col items-start text-left leading-none">
                    <span className="text-[8px] font-bold tracking-[0.08em] uppercase text-sky-200/85">
                      {LOBBY_I18N_PT_PT['lobby.modes.openWorld'].kicker}
                    </span>
                    <span className="font-display text-xs font-extrabold tracking-[0.06em] text-sky-50 truncate mt-0.5">
                      {LOBBY_I18N_PT_PT['lobby.modes.openWorld'].label}
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-sky-200/90 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleOpenMapModeSelector}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].key}
                title={`${LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].tooltip} (${map.name})`}
                aria-label={`${LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].ariaLabel}: ${map.name}`}
                className="darkoria-btn-press darkoria-ref-banner-forest min-h-[40px] px-3 py-1 rounded-md flex items-center justify-between gap-1.5 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Swords className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="min-w-0 flex flex-col items-start text-left leading-none">
                    <span className="text-[8px] font-bold tracking-[0.08em] uppercase text-amber-200/85">
                      {LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].kicker}
                    </span>
                    <span className="font-display text-[11px] font-extrabold tracking-[0.02em] leading-tight text-amber-50 uppercase truncate mt-0.5">
                      {map.name}
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-amber-200/80 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleStartPlay}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.cta.play'].key}
                title={LOBBY_I18N_PT_PT['lobby.cta.play'].tooltip}
                aria-label={`${LOBBY_I18N_PT_PT['lobby.cta.play'].ariaLabel}: ${map.name}`}
                className="darkoria-ref-cta-gold relative overflow-hidden min-h-[54px] w-full px-6 py-2 rounded-md text-[#1c1003] font-display font-extrabold text-xl tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span
                  className="pointer-events-none animate-darkoria-sheen absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  aria-hidden="true"
                />
                <Swords className="relative z-10 w-5 h-5 shrink-0 stroke-[2.4]" />
                <span className="relative z-10">{LOBBY_I18N_PT_PT['lobby.cta.play'].label}</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}
