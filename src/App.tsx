import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { JournalTab } from './components/AdventureJournalScreen';
import { buildDailyExplorationGuide, type ExplorationDestination } from './data/explorationJournal';
import type { DiamondMarketSectionTab } from './components/DiamondMarketModal';
import { GlobalActiveEventsIndicator } from './components/GlobalActiveEventsIndicator';
import { GlobalWorldEventAlert } from './components/GlobalWorldEventAlert';
import { LoginModal } from './components/LoginModal';
import type { TrainDragonResult } from './components/MyDragonsScreen';
import type { MarketActionFeedback } from './components/ShopScreen';
import { SplashScreen } from './components/SplashScreen';
import { trackFunnelOnce } from './services/telemetry';
import { hasSeenIntro, markIntroSeen, shouldAutoShowIntro } from './data/introCinematic';
import { ScreenLoadingFallback } from './components/ScreenLoadingFallback';
import {
  getDefaultDiscoveredMaps,
  getDefaultUnlockedZaaps,
  getDefaultWorldCoords,
  getOppositeEntryPosition,
  getWorldCoordsKey,
  getWorldTileByCoords,
} from './data/worldMap';
import { Crown, Sparkles, X } from 'lucide-react';
import {
  evaluateSeason2Unlock,
  withSeason2AdminTestAccess,
  SEASON2_SIDE_STAGES,
  SEASON2_UNLOCK_NOTIFICATION_BODY,
  SEASON2_UNLOCK_NOTIFICATION_TITLE,
  type Season2UnlockEvaluation,
} from './data/season2Progression';
import {
  createDefaultSeason2PlayerState,
  getSeason2TileByNumber,
  isSeason2TileId,
} from './data/season2World';
import {
  BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS,
  BATTLE_PASS_MAX_LEVEL,
  BATTLE_PASS_PREMIUM_COST_CRYSTALS,
  BATTLE_PASS_SOVEREIGN_TITLE_ID,
  BATTLE_PASS_TIERS,
  claimPendingBattlePassLocally,
  EndgameDragonChestReward,
  getBattlePassRewardForLevel,
  getPendingBonusChestsCount,
  normalizeBattlePassState,
  rollEndgameDragonChestReward,
} from './data/battlePass';
import {
  equipHeroSkin,
  grantCosmetics,
  mergeSkinCollections,
  skinCollectionOf,
} from './data/skins';
import {
  applyChestBonusToProfile,
  chestRarityForTier,
  describeChestBonus,
  rollChestBonus,
  type ChestBonusReward,
} from './data/chestRewards';
import {
  CAMPAIGN_CHAPTER_MAP,
  CAMPAIGN_STAGE_MAP,
  CAMPAIGN_STAGE_ORDER,
  isStageUnlocked,
  normalizeNarrativeCampaignState,
} from './data/campaign';
import {
  DRAGON_EGG_MAP,
  getDragonEvolutionStage,
  getDragonTrainingCost,
  MAX_DRAGON_LEVEL,
  MAX_DRAGON_TRAINING_RANK,
  normalizeDragonTraining,
} from './data/dragons';
import {
  DAILY_EGG_CARE_REDUCTION_HOURS,
  DRAGON_ACCELERATOR_ITEM_ID,
  DRAGON_UNLOCK_REQUIREMENTS,
  HOURGLASS_REDUCTION_HOURS,
  evaluateDragonUnlock,
  localDateKey,
} from './data/dragonRituals';
import {
  TRACKING_SCROLL_DURATION_SEC,
  TRACKING_SCROLL_GOLD_PRICE,
  TRACKING_SCROLL_ITEM_ID,
} from './data/worldEggs';
import {
  AUTO_TIP_INTERVAL_MS,
  canShowNoticeKind,
  GAME_EVENT_TEMPLATES,
  GAME_TIPS_CATALOG,
  type GameNoticeItem,
  type NoticeKind,
} from './data/tipsAndEvents';
import { TipsAndEventsToast } from './components/TipsAndEventsToast';
import {
  MapTransitionOverlay,
  type MapTransitionState,
} from './components/MapTransitionOverlay';
import {
  ascendEquipmentRarity,
  EQUIPMENT_SLOT_ORDER,
  EQUIPMENT_TEMPLATE_MAP,
  getDismantleDuplicateLv1Candidates,
  getEquipmentAscendCost,
  getEquipmentDismantleValue,
  getEquipmentSellValue,
  getEquipmentUpgradeCost,
  instantiateEquipment,
  isItemCompatibleWithSlot,
  MAX_EQUIPMENT_LEVEL,
  RARITY_META,
  resolveDefaultTargetSlot,
  rollChestEquipment,
} from './data/equipment';
import { getMaxEquipmentSlotsFromTier } from './data/premiumEconomy';
import { getHeroUpgradeCost, HERO_MAP, HERO_MAX_LEVEL } from './data/heroes';
import {
  BLACKSMITH_RECIPE_MAP,
  DAILY_REWARD_SCHEDULE,
  ENCHANTMENT_MAP,
  MARKET_CATALOG_MAP,
  MATERIAL_COMBINATIONS,
} from './data/market';
import {
  ACHIEVEMENTS,
  getAchievementProgress,
  getHeroAvailableSkillPoints,
  getUnlockedTitleIds,
  HERO_SKILL_TREES,
} from './data/progression';
import { BOSS_CATEGORY_BY_ID } from './data/villains';
import {
  applyPortalCooldown,
  applyLoginCalendarClaim,
  buildDailyObjective,
  buildLoginCalendar,
  getLocalDateKey,
  markDailyMilestoneClaimed,
  markDragonChestClaimed,
  type DailyObjectiveMilestone,
} from './data/strategyPhaseOne';
import { VALID_DRAGON_IDS } from './multiplayer/colyseusProtocol';
import {
  type ActiveSeasonalEventPayload,
  type EventMapLocation,
} from './data/globalEventLocations';
import { audioEngine } from './services/audio';
import { campaignApiService } from './services/campaignApi';
import {
  GUEST_CREDENTIAL_MISMATCH_EVENT,
  invalidateServerSession,
  type GuestCredentialMismatch,
} from './services/clientAuth';
import { syncDiamondsUI } from './services/currencySync';
import { dragonPersistenceService } from './services/dragonPersistence';
import { EconomyApiResult, economyApiService } from './services/economyApi';
import { premiumEconomyApi } from './services/premiumEconomyApi';
import { useGlobalSeasonalEvents } from './services/globalEventsSync';
import { multiplayerService } from './services/multiplayer';
import {
  claimWelcome,
  loadReferralState,
  parseRefCode,
  registerInvite,
  saveReferralState,
} from './services/referral';
import {
  claimReferralOnServer,
  registerReferralCodeOnServer,
} from './services/referralApi';
import {
  checkIsAdminVerified,
  currentAuthUser,
  fetchPublicGuilds,
  loadCloudProfile,
  getFirebaseAuthErrorMessage,
  resolveGoogleRedirectResult,
  signOutUser,
  subscribeAuthState,
  subscribeUserCloudProfile,
  syncCloudProfile,
} from './services/firebaseLazy';
import type { AdminAnnouncement } from './services/multiplayer';
import {
  appendJournalEntryUnique,
  applyMatchResultToProfile,
  getEquippedInstanceIds,
  grantAccountXp,
  grantDragonXp,
  grantProfileBattlePassXp,
  normalizeEconomyState,
  normalizeProfile,
  playerRepository,
  recordEggDiscoveryInProfile,
} from './services/storage';
import type { DragonMountMode } from './data/dragonMount';
import type { OpenWorldSessionTransferState } from './game/engine';
import { clearResumeSession, loadResumeSession } from './game/sessionResume';
import {
  applyUnlockGrants,
  claimUnlockGrants,
  ensureAllHeroesUnlocked,
  fetchUnlockGrants,
} from './services/adminUnlock';
import { mergeProfileAchievements } from './services/profileMerge';
import {
  BuybackEntry,
  CampaignChapterId,
  CampaignDifficulty,
  CampaignRegionId,
  DragonId,
  DragonTrainingAttribute,
  EnchantmentElement,
  EquipmentItem,
  EquipmentSlot,
  GameSettings,
  HeroId,
  MapId,
  MarketTransaction,
  MatchResult,
  PlayableArenaMode,
  PlayerProfile,
  PremiumCategoryId,
  PremiumLoadoutPreset,
  PremiumPlayerState,
  ScreenId,
  WorldCoords,
  WorldEdgeDirection,
  WorldMapTile,
  WorldNpcRole,
} from './types/game';
import { ActiveMultiplayerMatch } from './types/multiplayer';

// Code-splitting por tela: só splash + menu entram no chunk inicial.
// As demais telas e os modais pesados baixam sob demanda, na primeira
// navegação/abertura (ver <Suspense> no render).
const AdventureJournalScreen = lazy(() =>
  import('./components/AdventureJournalScreen').then((m) => ({
    default: m.AdventureJournalScreen,
  }))
);
const AncientTreasuresScreen = lazy(() =>
  import('./components/AncientTreasuresScreen').then((m) => ({
    default: m.AncientTreasuresScreen,
  }))
);
const BattlePassScreen = lazy(() =>
  import('./components/BattlePassScreen').then((m) => ({ default: m.BattlePassScreen }))
);
const SkinsScreen = lazy(() =>
  import('./components/SkinsScreen').then((m) => ({ default: m.SkinsScreen }))
);
const ProfessionsScreen = lazy(() =>
  import('./components/ProfessionsScreen').then((m) => ({ default: m.ProfessionsScreen }))
);
const CampaignScreen = lazy(() =>
  import('./components/CampaignScreen').then((m) => ({ default: m.CampaignScreen }))
);
const CharacterSelectScreen = lazy(() =>
  import('./components/CharacterSelectScreen').then((m) => ({
    default: m.CharacterSelectScreen,
  }))
);
const GameplayScreen = lazy(() =>
  import('./components/GameplayScreen').then((m) => ({ default: m.GameplayScreen }))
);
const GoogleDriveBackupModal = lazy(() =>
  import('./components/GoogleDriveBackupModal').then((m) => ({
    default: m.GoogleDriveBackupModal,
  }))
);
const InventoryScreen = lazy(() =>
  import('./components/InventoryScreen').then((m) => ({ default: m.InventoryScreen }))
);
const MapSelectScreen = lazy(() =>
  import('./components/MapSelectScreen').then((m) => ({ default: m.MapSelectScreen }))
);
const MatchResultScreen = lazy(() =>
  import('./components/MatchResultScreen').then((m) => ({
    default: m.MatchResultScreen,
  }))
);
const MissionsScreen = lazy(() =>
  import('./components/MissionsScreen').then((m) => ({ default: m.MissionsScreen }))
);
const MultiplayerScreen = lazy(() =>
  import('./components/MultiplayerScreen').then((m) => ({
    default: m.MultiplayerScreen,
  }))
);
const MyDragonsScreen = lazy(() =>
  import('./components/MyDragonsScreen').then((m) => ({ default: m.MyDragonsScreen }))
);
const ProfileScreen = lazy(() =>
  import('./components/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const IntroCinematic = lazy(() =>
  import('./components/IntroCinematic').then((m) => ({ default: m.IntroCinematic }))
);
const ShopScreen = lazy(() =>
  import('./components/ShopScreen').then((m) => ({ default: m.ShopScreen }))
);
const WorldMapScreen = lazy(() =>
  import('./components/WorldMapScreen').then((m) => ({ default: m.WorldMapScreen }))
);
const MainMenu = lazy(() =>
  import('./components/MainMenu').then((m) => ({ default: m.MainMenu }))
);
const SeasonalEventDetailsModal = lazy(() =>
  import('./components/SeasonalEventDetailsModal').then((m) => ({
    default: m.SeasonalEventDetailsModal,
  }))
);
const Season2LockModal = lazy(() =>
  import('./components/Season2LockModal').then((m) => ({
    default: m.Season2LockModal,
  }))
);
const AdminCommandCenter = lazy(() =>
  import('./components/AdminCommandCenter').then((m) => ({
    default: m.AdminCommandCenter,
  }))
);

export default function App() {
  // Se a página recarregou no meio da partida, volta de onde estava:
  // mesmo mapa/lugar, personagem, dragão, vida e progresso — sem login.
  const [boot] = useState(() => {
    const loaded = playerRepository.loadProfile();
    const resume = loadResumeSession(loaded.playerId);
    if (!resume) return { profile: loaded, resume: null };
    const s2 = loaded.season2 ?? createDefaultSeason2PlayerState();
    return {
      resume,
      profile: {
        ...loaded,
        selectedHeroId: resume.heroId,
        selectedMapId: resume.mapId,
        currentCoords: resume.coords ?? loaded.currentCoords,
        campaign: {
          ...loaded.campaign,
          activeDragonId: resume.dragonId ?? loaded.campaign.activeDragonId,
        },
        season2: {
          ...s2,
          activeContinent: resume.continent,
          currentTerritoryNumber:
            resume.territoryNumber ?? s2.currentTerritoryNumber,
        },
      } as PlayerProfile,
    };
  });
  const [profile, setProfile] = useState<PlayerProfile>(boot.profile);

  const handleGrantReward = (coins: number, crystals: number) => {
    if (coins <= 0 && crystals <= 0) return;
    setProfile((prev) => ({
      ...prev,
      coins: prev.coins + Math.max(0, coins),
      crystals: prev.crystals + Math.max(0, crystals),
    }));
  };

  // Convite (?ref=): registra quem convidou e paga boas-vindas uma vez.
  useEffect(() => {
    const ref = parseRefCode(window.location.search);
    if (!ref) return;
    const registered = registerInvite(loadReferralState(), ref, profile.playerId);
    const welcome = claimWelcome(registered);
    saveReferralState(welcome.state);
    if (welcome.coins > 0 || welcome.crystals > 0) {
      handleGrantReward(welcome.coins, welcome.crystals);
    }
    // só na abertura do jogo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [screen, setScreen] = useState<ScreenId>(boot.resume ? 'gameplay' : 'splash');
  const [inventoryInitialSlot, setInventoryInitialSlot] = useState<EquipmentSlot | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const [activeNotice, setActiveNotice] = useState<GameNoticeItem | null>(null);
  const tipIndexRef = useRef(0);
  const [googleDriveOpen, setGoogleDriveOpen] = useState(false);
  const [matchKey, setMatchKey] = useState(1);
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminAnnouncement, setAdminAnnouncement] = useState<AdminAnnouncement | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [, setAuthReloadTick] = useState(0);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [guestCredentialMismatch, setGuestCredentialMismatch] =
    useState<GuestCredentialMismatch | null>(null);
  const [activeGuildId, setActiveGuildId] = useState<string>('');
  const [activeGuildTag, setActiveGuildTag] = useState<string>('');
  const [activeMultiplayerMatch, setActiveMultiplayerMatch] =
    useState<ActiveMultiplayerMatch | null>(null);
  const [openWorldActive, setOpenWorldActive] = useState(
    boot.resume?.mode === 'open_world'
  );
  const [openWorldInitialSpawn, setOpenWorldInitialSpawn] = useState<{
    x: number;
    y: number;
    facingAngle?: number;
  } | null>(boot.resume ? { ...boot.resume.spawn } : null);
  const [openWorldMountTransfer, setOpenWorldMountTransfer] = useState<{
    mounted: boolean;
    mode: DragonMountMode;
    altitude: number;
  } | null>(boot.resume?.mount ?? null);
  const [openWorldSessionTransfer, setOpenWorldSessionTransfer] =
    useState<OpenWorldSessionTransferState | null>(boot.resume?.session ?? null);
  const [mapTransition, setMapTransition] = useState<MapTransitionState | null>(null);
  const mapTransitionSeqRef = useRef(0);
  const [activeCampaignStageConfig, setActiveCampaignStageConfig] = useState<{
    stageId: string;
    difficulty: CampaignDifficulty;
    isFirstClear: boolean;
  } | null>(boot.resume?.campaign ?? null);
  const [activeSeason2SideStageId, setActiveSeason2SideStageId] = useState<string | null>(null);
  const [pendingCampaignCoop, setPendingCampaignCoop] = useState<{
    stageId: string;
    difficulty: CampaignDifficulty;
  } | null>(null);
  const [selectedSeasonalEvent, setSelectedSeasonalEvent] =
    useState<ActiveSeasonalEventPayload | null>(null);
  const [journalInitialTab, setJournalInitialTab] = useState<JournalTab | undefined>(undefined);
  const [multiplayerInitialTab, setMultiplayerInitialTab] = useState<'rooms' | 'world_boss' | 'guilds' | 'ranking' | 'chat'>('rooms');
  const [journalThreatCoords, setJournalThreatCoords] = useState<string | null>(null);
  const [journalReturnScreen, setJournalReturnScreen] = useState<'menu' | 'missions'>('menu');
  const [gameplayFocusedMapCoords, setGameplayFocusedMapCoords] = useState<string | null>(null);
  const [shopArea, setShopArea] = useState<'loja' | 'cristais'>('loja');
  const [diamondMarketSection, setDiamondMarketSection] =
    useState<DiamondMarketSectionTab>('vitrine');
  const [diamondMarketCategory, setDiamondMarketCategory] =
    useState<PremiumCategoryId>('destaques');
  const [season2LockModalOpen, setSeason2LockModalOpen] = useState(false);
  const [season2LockAccessOverride, setSeason2LockAccessOverride] =
    useState<Season2UnlockEvaluation | null>(null);
  const [season2UnlockBannerOpen, setSeason2UnlockBannerOpen] = useState(false);

  const {
    activeEvents: activeSeasonalEvents,
    serverNowMs: seasonalServerNowMs,
    pendingWorldAlert: pendingSeasonalWorldAlert,
    dismissWorldAlert: dismissSeasonalWorldAlert,
  } = useGlobalSeasonalEvents(profile.playerId);

  const latestProfileRef = useRef<PlayerProfile>(profile);
  const isAdminVerifiedRef = useRef(false);
  const firebaseUserRef = useRef<User | null>(firebaseUser);
  const activeGuildIdRef = useRef<string>(activeGuildId);
  const activeGuildTagRef = useRef<string>(activeGuildTag);
  const hasPendingCloudSyncRef = useRef<boolean>(false);
  const suppressNextCloudSyncProfileRef = useRef<PlayerProfile | null>(null);
  const lastRemoteWalletRef = useRef<{ crystals: number; coins: number } | null>(null);
  const lastFirestoreCrystalsSyncAtRef = useRef<number>(0);
  const lastServerEconomyMutationAtRef = useRef<number>(0);
  const lastOptimisticBpClaimAtRef = useRef<number>(0);
  const explicitLoginInProgressRef = useRef<boolean>(false);
  const inFlightClaimsRef = useRef<Set<string>>(new Set());
  const notifiedIncubationRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    latestProfileRef.current = profile;
    playerRepository.saveProfile(profile);
    syncDiamondsUI(profile.crystals);
    audioEngine.configure(
      profile.settings.sfxEnabled,
      profile.settings.sfxVolume,
      profile.settings.bgmEnabled,
      profile.settings.bgmVolume
    );
  }, [profile]);

  useEffect(() => {
    syncDiamondsUI(latestProfileRef.current.crystals);
  }, [screen]);

  // Concessões do admin (desbloquear herói/dragão) aplicadas ao entrar.
  useEffect(() => {
    if (!authReady || !firebaseUser?.emailVerified) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const grants = await fetchUnlockGrants(token, latestProfileRef.current.playerId);
        if (!cancelled && grants.length > 0) {
          setProfile((prev) => applyUnlockGrants(prev, grants));
          // Só confirma depois de aplicar: se algo sobrescrever o perfil,
          // a concessão continua pendente e reaplica na próxima entrada.
          await claimUnlockGrants(token, latestProfileRef.current.playerId, grants);
        }
      } catch {
        // Sem concessão ou servidor dormindo: tenta na próxima entrada.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, adminModalOpen]);

  useEffect(() => {
    if (firebaseUser?.uid) trackFunnelOnce('login');
  }, [firebaseUser?.uid]);

  // C2: credencial de convidado que não confere mostra tela de
  // recuperação (nunca trava em silêncio). O progresso local continua.
  useEffect(() => {
    const onMismatch = (event: Event) => {
      const detail = (event as CustomEvent<GuestCredentialMismatch>).detail;
      if (detail?.playerId) setGuestCredentialMismatch(detail);
    };
    window.addEventListener(GUEST_CREDENTIAL_MISMATCH_EVENT, onMismatch);
    return () =>
      window.removeEventListener(GUEST_CREDENTIAL_MISMATCH_EVENT, onMismatch);
  }, []);

  useEffect(() => {
    firebaseUserRef.current = firebaseUser;
    activeGuildIdRef.current = activeGuildId;
    activeGuildTagRef.current = activeGuildTag;
  }, [firebaseUser, activeGuildId, activeGuildTag]);

  // Suppress active tips/events if disabled or outside gameplay/map views
  const isNoticeViewportAllowed =
    (screen === 'gameplay' || screen === 'world_map') &&
    !settingsOpen &&
    !googleDriveOpen &&
    !loginModalOpen &&
    !adminModalOpen;

  useEffect(() => {
    if (!activeNotice) return;
    if (
      !isNoticeViewportAllowed ||
      !canShowNoticeKind(activeNotice.kind, profile.settings)
    ) {
      setActiveNotice(null);
    }
  }, [activeNotice, isNoticeViewportAllowed, profile.settings]);

  // Periodic discreet gameplay tips (respects user preferences & pacing interval)
  useEffect(() => {
    if (!isNoticeViewportAllowed) return;
    if (!canShowNoticeKind('tip', profile.settings)) return;
    if (GAME_TIPS_CATALOG.length === 0) return;

    const intervalId = window.setInterval(() => {
      if (!canShowNoticeKind('tip', latestProfileRef.current.settings)) return;
      setActiveNotice((current) => {
        if (current) return current;
        const idx = tipIndexRef.current % GAME_TIPS_CATALOG.length;
        tipIndexRef.current = (idx + 1) % GAME_TIPS_CATALOG.length;
        return GAME_TIPS_CATALOG[idx];
      });
    }, AUTO_TIP_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [
    isNoticeViewportAllowed,
    profile.settings.tipsAndEventsEnabled,
    profile.settings.showTips,
  ]);

  // Discreet event alert when an egg finishes incubating
  useEffect(() => {
    if (!isNoticeViewportAllowed) return;
    if (!canShowNoticeKind('event', profile.settings)) return;

    const checkIncubations = () => {
      if (!canShowNoticeKind('event', latestProfileRef.current.settings)) return;
      const now = Date.now();
      for (const dragonId of VALID_DRAGON_IDS) {
        if (notifiedIncubationRef.current.has(dragonId)) continue;
        const ev = evaluateDragonUnlock(dragonId, latestProfileRef.current, now);
        if (ev.ritualStarted && ev.incubationComplete && !ev.alreadyUnlocked) {
          notifiedIncubationRef.current.add(dragonId);
          setActiveNotice((current) => current ?? GAME_EVENT_TEMPLATES.incubation_ready);
          break;
        }
      }
    };

    checkIncubations();
    const intervalId = window.setInterval(checkIncubations, 15_000);
    return () => window.clearInterval(intervalId);
  }, [
    isNoticeViewportAllowed,
    profile.settings.tipsAndEventsEnabled,
    profile.settings.showEvents,
  ]);

  // Continuous cloud auto-save with 4-second debounce whenever profile changes
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    if (suppressNextCloudSyncProfileRef.current === profile) {
      suppressNextCloudSyncProfileRef.current = null;
      return;
    }

    hasPendingCloudSyncRef.current = true;
    const timerId = window.setTimeout(() => {
      hasPendingCloudSyncRef.current = false;
      void syncCloudProfile(firebaseUser, profile, {
        guildId: activeGuildId,
        guildTag: activeGuildTag,
      }).catch(() => {
        // Non-fatal background cloud sync
      });
    }, 4000);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [profile, firebaseUser, activeGuildId, activeGuildTag]);

  // Real-time Firestore listener on users/{uid} for instant diamond/coin & account updates
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || !firebaseUser.emailVerified) {
      lastRemoteWalletRef.current = null;
      return;
    }

    const uid = firebaseUser.uid;
    let firstSnapshot = true;

    let unsubscribe: (() => void) | null = null;
    let cancelled = false;
    void subscribeUserCloudProfile(
      uid,
      (cloud) => {
        if (cloud.guildId !== activeGuildIdRef.current) {
          setActiveGuildId(cloud.guildId);
          if (!cloud.guildId) {
            setActiveGuildTag('');
          }
        }

        const curr = latestProfileRef.current;
        const nextDiamonds = cloud.diamonds;
        const nextCoins = cloud.coins;
        const prevRemote = lastRemoteWalletRef.current;

        const remoteWalletChangedSinceLastSnapshot =
          prevRemote !== null &&
          ((nextDiamonds !== null && nextDiamonds !== prevRemote.crystals) ||
            (nextCoins !== null && nextCoins !== prevRemote.coins));

        if (nextDiamonds !== null || nextCoins !== null) {
          lastRemoteWalletRef.current = {
            crystals: nextDiamonds ?? prevRemote?.crystals ?? curr.crystals,
            coins: nextCoins ?? prevRemote?.coins ?? curr.coins,
          };
        }

        if (nextDiamonds !== null) {
          syncDiamondsUI(nextDiamonds);
        }

        const allowInitialAdopt = firstSnapshot && !hasPendingCloudSyncRef.current;
        const allowLiveAdopt = !firstSnapshot && (!hasPendingCloudSyncRef.current || remoteWalletChangedSinceLastSnapshot);

        const shouldUpdateCrystals =
          nextDiamonds !== null &&
          nextDiamonds !== curr.crystals &&
          (allowInitialAdopt || allowLiveAdopt);

        const shouldUpdateCoins =
          nextCoins !== null &&
          nextCoins !== curr.coins &&
          (allowInitialAdopt || allowLiveAdopt);

        const shouldUpdateLevel =
          cloud.accountLevel !== null &&
          cloud.accountLevel > curr.accountLevel &&
          (allowInitialAdopt || (!firstSnapshot && !hasPendingCloudSyncRef.current));

        firstSnapshot = false;

        if (!shouldUpdateCrystals && !shouldUpdateCoins && !shouldUpdateLevel) {
          return;
        }

        if (shouldUpdateCrystals && nextDiamonds !== null) {
          lastFirestoreCrystalsSyncAtRef.current = Date.now();
        }

        setProfile((prev) => {
          const updated: PlayerProfile = {
            ...prev,
            ...(shouldUpdateCrystals && nextDiamonds !== null ? { crystals: nextDiamonds } : {}),
            ...(shouldUpdateCoins && nextCoins !== null ? { coins: nextCoins } : {}),
            ...(shouldUpdateLevel && cloud.accountLevel !== null
              ? { accountLevel: cloud.accountLevel }
              : {}),
          };
          suppressNextCloudSyncProfileRef.current = updated;
          return updated;
        });
      },
      (error) => {
        console.warn('Firestore user profile real-time sync warning:', error);
      }
    ).then((unsub) => {
      if (cancelled) unsub();
      else unsubscribe = unsub;
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.emailVerified]);

  // Zero-data-loss lifecycle auto-save flush on tab backgrounding, page hide, or unload
  useEffect(() => {
    const flushAutoSave = () => {
      const currentProfile = latestProfileRef.current;
      playerRepository.saveProfile(currentProfile);

      const user = firebaseUserRef.current;
      if (hasPendingCloudSyncRef.current && user && user.emailVerified) {
        hasPendingCloudSyncRef.current = false;
        void syncCloudProfile(user, currentProfile, {
          guildId: activeGuildIdRef.current,
          guildTag: activeGuildTagRef.current,
          force: true,
        }).catch(() => {
          // Non-fatal background cloud sync flush
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushAutoSave();
      }
    };

    window.addEventListener('pagehide', flushAutoSave);
    window.addEventListener('beforeunload', flushAutoSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Periodic 30-second local heartbeat auto-save for long active sessions
    const heartbeatId = window.setInterval(() => {
      playerRepository.saveProfile(latestProfileRef.current);
    }, 30000);

    return () => {
      window.removeEventListener('pagehide', flushAutoSave);
      window.removeEventListener('beforeunload', flushAutoSave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(heartbeatId);
    };
  }, []);

  // Android / browser hardware back button ('popstate') support for sub-screens
  useEffect(() => {
    if (screen !== 'menu' && screen !== 'splash') {
      try {
        window.history.pushState({ screen }, '');
      } catch {
        // Third-party sandboxed iframes (e.g. itch.io) may restrict pushState
      }
    }
  }, [screen]);

  useEffect(() => {
    const handlePopState = () => {
      setScreen((curr) => (curr !== 'menu' && curr !== 'splash' ? 'menu' : curr));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const applyServerEconomySnapshot = (
    res: Pick<EconomyApiResult, 'persistenceStatus' | 'serverBalances' | 'bag' | 'unlockedRecipes'>,
    options?: { fromPassiveHydrate?: boolean }
  ) => {
    if (res.persistenceStatus !== 'server_synced') return;
    if (!res.serverBalances && !res.bag && !res.unlockedRecipes) return;
    if (!options?.fromPassiveHydrate && res.serverBalances) {
      lastServerEconomyMutationAtRef.current = Date.now();
    }
    const preserveNewerFirestoreWallet =
      Boolean(options?.fromPassiveHydrate) &&
      lastFirestoreCrystalsSyncAtRef.current > lastServerEconomyMutationAtRef.current &&
      lastRemoteWalletRef.current !== null;
    const preserveOptimisticBpWallet =
      Boolean(options?.fromPassiveHydrate) &&
      lastOptimisticBpClaimAtRef.current > lastServerEconomyMutationAtRef.current;

    if (preserveOptimisticBpWallet) {
      return;
    }

    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      const balances = res.serverBalances;
      const nextCoins = preserveNewerFirestoreWallet
        ? prev.coins
        : balances
          ? Math.max(0, balances.coins)
          : prev.coins;
      const nextCrystals = preserveNewerFirestoreWallet
        ? prev.crystals
        : balances
          ? Math.max(0, balances.crystals)
          : prev.crystals;
      return {
        ...prev,
        coins: nextCoins,
        crystals: nextCrystals,
        campaign: balances
          ? {
              ...prev.campaign,
              elementalEssence: Math.max(0, balances.essences),
              ancestralFragments: Math.max(0, balances.fragments),
            }
          : prev.campaign,
        economy:
          res.bag || res.unlockedRecipes
            ? {
                ...prevEco,
                bag: res.bag ? { ...res.bag } : prevEco.bag,
                unlockedRecipes: res.unlockedRecipes
                  ? [...res.unlockedRecipes]
                  : prevEco.unlockedRecipes,
              }
            : prevEco,
      };
    });
  };

  const syncServerEconomyWallet = async (targetProfile: PlayerProfile) => {
    const eco = normalizeEconomyState(targetProfile.economy);
    const res = await economyApiService.hydrateWallet({
      playerId: targetProfile.playerId,
      coins: targetProfile.coins,
      crystals: targetProfile.crystals,
      essences: targetProfile.campaign.elementalEssence,
      fragments: targetProfile.campaign.ancestralFragments ?? 0,
      bag: eco.bag,
      unlockedRecipes: eco.unlockedRecipes,
      equipmentCount: targetProfile.inventory.length,
    });
    if (res.persistenceStatus === 'server_synced' && res.ok && !res.hydratedSeed) {
      applyServerEconomySnapshot(res, { fromPassiveHydrate: true });
    }
    return res;
  };

  const openDiamondMarket = (
    section: DiamondMarketSectionTab = 'vitrine',
    category: PremiumCategoryId = 'destaques'
  ) => {
    setDiamondMarketSection(section);
    setDiamondMarketCategory(category);
    setShopArea('cristais');
    setScreen('shop');
  };

  const handleSyncPremiumEconomy = (payload: {
    crystals?: number;
    coins?: number;
    premiumEconomy?: PremiumPlayerState;
    maxEquipmentSlots?: number;
  }) => {
    if (typeof payload.crystals === 'number') {
      lastServerEconomyMutationAtRef.current = Date.now();
      syncDiamondsUI(payload.crystals);
    }
    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      const tierSlots = payload.premiumEconomy
        ? getMaxEquipmentSlotsFromTier(payload.premiumEconomy.storageExpansionTier)
        : prevEco.maxEquipmentSlots;
      const nextMaxSlots = Math.max(
        prevEco.maxEquipmentSlots,
        tierSlots,
        payload.maxEquipmentSlots ?? 0
      );
      return {
        ...prev,
        crystals: typeof payload.crystals === 'number' ? Math.max(0, payload.crystals) : prev.crystals,
        coins: typeof payload.coins === 'number' ? Math.max(0, payload.coins) : prev.coins,
        economy: {
          ...prevEco,
          maxEquipmentSlots: nextMaxSlots,
        },
        ...(payload.premiumEconomy ? { premiumEconomy: payload.premiumEconomy } : {}),
      };
    });
  };

  const handleEquipCosmetic = async (
    slot:
      | 'hero_skin'
      | 'weapon_skin'
      | 'armor_skin'
      | 'mount'
      | 'mount_saddle'
      | 'mount_armor'
      | 'mount_flight_vfx'
      | 'mount_landing_vfx'
      | 'mount_rider_style'
      | 'skill_vfx'
      | 'entrance_effect'
      | 'emote'
      | 'collection_aura',
    cosmeticId: string | null,
    heroId?: HeroId
  ) => {
    const res = await premiumEconomyApi.equipCosmetic({
      playerId: profile.playerId,
      slot,
      productId: cosmeticId,
      heroId,
    });
    if (res.ok && res.playerState) {
      handleSyncPremiumEconomy({ premiumEconomy: res.playerState });
      // Mantém a coleção de skins em sincronia com o equipar antigo.
      if (slot === 'hero_skin' && heroId) {
        setProfile((prev) =>
          equipHeroSkin(
            cosmeticId
              ? grantCosmetics(prev, { heroSkinIds: [cosmeticId] })
              : prev,
            heroId,
            cosmeticId
          )
        );
      }
    }
  };

  const handleSaveLoadoutPreset = async (slotIndex: number, name: string) => {
    const eqCos = profile.premiumEconomy?.equippedCosmetics;
    const preset: PremiumLoadoutPreset = {
      id: `preset_${slotIndex + 1}`,
      name,
      equipped: { ...profile.equipped },
      heroSkinId: eqCos?.heroSkins?.[profile.selectedHeroId] ?? null,
      weaponSkinId: eqCos?.weaponSkinId ?? null,
      armorSkinId: eqCos?.armorSkinId ?? null,
      mountId: eqCos?.mountId ?? null,
      updatedAt: Date.now(),
    };
    const res = await premiumEconomyApi.savePreset({
      playerId: profile.playerId,
      preset,
    });
    if (res.ok && res.playerState) {
      handleSyncPremiumEconomy({ premiumEconomy: res.playerState });
    }
  };

  const handleApplyLoadoutPreset = (preset: PremiumLoadoutPreset) => {
    const inventoryIds = new Set(profile.inventory.map((i) => i.instanceId));
    setProfile((prev) => {
      const filteredEquipped = { ...prev.equipped };
      EQUIPMENT_SLOT_ORDER.forEach((slot) => {
        const candidateId = preset.equipped[slot];
        filteredEquipped[slot] = candidateId && inventoryIds.has(candidateId) ? candidateId : null;
      });
      return {
        ...prev,
        equipped: filteredEquipped,
      };
    });
  };

  const handleAutoOrganizeInventory = (): { ok: boolean; message: string } => {
    if (!profile.premiumEconomy?.autoOrganizeUnlocked) {
      openDiamondMarket('vitrine', 'conveniencia');
      return { ok: false, message: 'Desbloqueie o Organizador Rúnico na aba Conveniência.' };
    }
    const equippedSet = new Set(getEquippedInstanceIds(profile.equipped));
    setProfile((prev) => {
      const sorted = [...prev.inventory].sort((a, b) => {
        const aEq = equippedSet.has(a.instanceId) ? 1 : 0;
        const bEq = equippedSet.has(b.instanceId) ? 1 : 0;
        if (aEq !== bEq) return bEq - aEq;
        const rDiff = RARITY_META[b.rarity].order - RARITY_META[a.rarity].order;
        if (rDiff !== 0) return rDiff;
        if (b.level !== a.level) return b.level - a.level;
        return a.name.localeCompare(b.name, 'pt-BR');
      });
      return { ...prev, inventory: sorted };
    });
    return {
      ok: true,
      message: 'Inventário organizado automaticamente por equipado, raridade e nível.',
    };
  };

  // Hydrate server-side authoritative economy ledger on boot / auth change and when opening economy screens
  useEffect(() => {
    if (!authReady) return;
    void syncServerEconomyWallet(latestProfileRef.current);
    void premiumEconomyApi
      .hydrateState(
        latestProfileRef.current.playerId,
        latestProfileRef.current.premiumEconomy
      )
      .then((res) => {
        if (res.ok && res.playerState) {
          handleSyncPremiumEconomy({
            crystals: res.serverBalances?.crystals,
            coins: res.serverBalances?.coins,
            premiumEconomy: res.playerState,
            maxEquipmentSlots: getMaxEquipmentSlotsFromTier(
              res.playerState.storageExpansionTier
            ),
          });
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, profile.playerId, firebaseUser?.uid]);

  useEffect(() => {
    if (
      screen !== 'shop' &&
      screen !== 'inventory' &&
      screen !== 'characters' &&
      screen !== 'battle_pass' &&
      screen !== 'missions'
    ) {
      return;
    }
    void syncServerEconomyWallet(latestProfileRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, profile.playerId]);

  // Hydrate & reconcile authoritative Express Narrative Campaign progress on startup (Zero Firebase)
  useEffect(() => {
    const localNarrative = normalizeNarrativeCampaignState(profile.campaign.narrative);
    const fiveDragonsAwakened = VALID_DRAGON_IDS.every(
      (id) => profile.campaign.dragons[id]?.unlocked
    );
    void campaignApiService
      .hydrateServerProgress(profile.playerId, localNarrative, fiveDragonsAwakened)
      .then((serverNarrative) => {
        if (!serverNarrative) return;
        setProfile((prev) => {
          const prevN = normalizeNarrativeCampaignState(prev.campaign.narrative);
          const mergedStages = {
            ...serverNarrative.completedStages,
            ...prevN.completedStages,
          };
          const mergedClaims = Array.from(
            new Set([...serverNarrative.claimedChapterRewards, ...prevN.claimedChapterRewards])
          );
          const azrakDefeated =
            prevN.azrakDefeated ||
            serverNarrative.azrakDefeated ||
            Boolean(mergedStages['cap7_s4']);
          const allFive = VALID_DRAGON_IDS.every((id) => prev.campaign.dragons[id]?.unlocked);
          const mergedNarrative = normalizeNarrativeCampaignState({
            ...prevN,
            completedStages: mergedStages,
            claimedChapterRewards: mergedClaims,
            azrakDefeated,
            nightmareUnlocked:
              prevN.nightmareUnlocked ||
              serverNarrative.nightmareUnlocked ||
              azrakDefeated ||
              allFive,
            season1CompletedAt:
              prevN.season1CompletedAt ?? serverNarrative.season1CompletedAt ?? null,
            lastSyncedAt: Date.now(),
          });
          const s2Eval = evaluateSeason2Unlock(mergedNarrative, prev.season2);
          const prevS2 = prev.season2 ?? createDefaultSeason2PlayerState();
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              narrative: mergedNarrative,
            },
            season2: {
              ...prevS2,
              season1CompletedAt: s2Eval.permanentlyUnlockedAt,
              season2Unlocked: s2Eval.unlocked,
              activeContinent:
                s2Eval.unlocked || isAdminVerifiedRef.current
                  ? prevS2.activeContinent
                  : 'darkoria_classic',
            },
          };
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.playerId]);

  useEffect(() => {
    const unlock = () => {
      audioEngine.unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (screen !== 'gameplay' && screen !== 'splash') {
      audioEngine.setBgmTrack('menu');
    }
  }, [screen]);

  // Abertura cinematográfica: só na primeira entrada do jogador novo, já no
  // lobby (nunca atrasa o login). Quem já joga revê pelas Configurações.
  useEffect(() => {
    if (screen !== 'menu' || introOpen) return;
    if (
      shouldAutoShowIntro(
        { accountLevel: profile.accountLevel, matchesPlayed: profile.stats.matchesPlayed },
        hasSeenIntro()
      )
    ) {
      setIntroOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  useEffect(() => {
    const authFallbackTimer = window.setTimeout(() => {
      setAuthReady(true);
    }, 1800);
    void resolveGoogleRedirectResult().catch((err) => {
      // Mostrar o motivo na tela de login em vez de voltar em silêncio (loop).
      setAuthError(getFirebaseAuthErrorMessage(err));
    });
    let unsub: (() => void) | null = null;
    let cancelled = false;
    void subscribeAuthState((user) => {
      window.clearTimeout(authFallbackTimer);
      invalidateServerSession(latestProfileRef.current.playerId);
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setActiveGuildId('');
        setActiveGuildTag('');
        return;
      }
      if (!user.emailVerified || explicitLoginInProgressRef.current) {
        return;
      }
      void (async () => {
        try {
          const cloud = await loadCloudProfile(user.uid);
          if (cloud?.guildId) {
            setActiveGuildId(cloud.guildId);
            const guilds = await fetchPublicGuilds(40);
            const found = guilds.find((g) => g.guildId === cloud.guildId);
            setActiveGuildTag(found?.tag ?? '');
          }
          // Auto-restore from Cloud Save if local profile is fresh (level 1, 0 matches) and cloud has saved progress
          if (cloud?.profileData) {
            const localCurr = latestProfileRef.current;
            const localIsFresh =
              localCurr.accountLevel <= 1 &&
              localCurr.stats.matchesPlayed === 0 &&
              localCurr.coins === 300;
            const cloudLevel = Number(cloud.profileData.accountLevel ?? 1);
            const cloudMatches = Number(cloud.profileData.stats?.matchesPlayed ?? 0);
            if (localIsFresh && (cloudLevel > 1 || cloudMatches > 0)) {
              handleApplyCloudProfile(cloud.profileData);
            }
          }
        } catch {
          // Non-fatal; user can still play locally
        }
      })();
    }).then((fn) => {
      if (cancelled) fn();
      else unsub = fn;
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  // Mobile Android / Play Store Lifecycle: pause BGM when minimized, auto-reconnect WebSocket on resume
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        audioEngine.stopBgm();
      } else {
        multiplayerService.forceReconnectIfNeeded();
        if (latestProfileRef.current.settings.bgmEnabled) {
          audioEngine.setBgmTrack('menu');
        }
      }
    };
    const handleOnline = () => {
      multiplayerService.forceReconnectIfNeeded();
    };
    const handleOffline = () => {
      // Connection state updates automatically via WebSocket snapshot
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const pingTimer = window.setInterval(() => {
      if (!document.hidden) {
        multiplayerService.sendPing();
      }
    }, 10000);
    const unsubAdminAnn = multiplayerService.subscribe((snap) => {
      setAdminAnnouncement(snap.adminAnnouncement ?? null);
    });
    return () => {
      unsubAdminAnn();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(pingTimer);
    };
  }, []);

  // Global real-time WebSocket connection across all screens so every player receives instant admin event updates
  useEffect(() => {
    if (screen === 'splash') return;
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
  }, [
    screen,
    profile.playerId,
    profile.playerName,
    profile.selectedHeroId,
    profile.accountLevel,
    profile.campaign.activeDragonId,
    activeGuildTag,
  ]);

  // Keep event details modal synced with live server state (closes cleanly if deactivated or expired)
  useEffect(() => {
    if (!selectedSeasonalEvent) return;
    const next = activeSeasonalEvents.find((ev) => ev.id === selectedSeasonalEvent.id) ?? null;
    setSelectedSeasonalEvent(next);
  }, [activeSeasonalEvents, selectedSeasonalEvent]);

  const startNewHunt = () => {
    if (activeMultiplayerMatch) {
      multiplayerService.leaveRoom();
    }
    setActiveMultiplayerMatch(null);
    setActiveCampaignStageConfig(null);
    setActiveSeason2SideStageId(null);
    setOpenWorldActive(false);
    setOpenWorldInitialSpawn(null);
    setOpenWorldMountTransfer(null);
    setOpenWorldSessionTransfer(null);
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleStartOpenWorld = (
    targetContinent?: import('./types/game').WorldContinentId,
    targetTerritoryNumber?: number,
    portalCoords?: { x: number; y: number }
  ) => {
    // Destino de portal inválido = no-op: não toca perfil nem tela, nunca
    // marca descoberto o lugar errado por fallback silencioso.
    if (
      portalCoords &&
      (!Number.isInteger(portalCoords.x) ||
        !Number.isInteger(portalCoords.y) ||
        !getWorldTileByCoords(portalCoords.x, portalCoords.y))
    ) {
      return;
    }
    if (
      targetTerritoryNumber !== undefined &&
      (!Number.isInteger(targetTerritoryNumber) ||
        !getSeason2TileByNumber(targetTerritoryNumber) ||
        getSeason2TileByNumber(targetTerritoryNumber)?.prototypePlayable === false)
    ) {
      return;
    }
    if (activeMultiplayerMatch) {
      multiplayerService.leaveRoom();
    }
    const desiredContinent =
      targetContinent ?? profile.season2?.activeContinent ?? 'darkoria_classic';
    setActiveMultiplayerMatch(null);
    setActiveCampaignStageConfig(null);
    setOpenWorldActive(true);
    setOpenWorldInitialSpawn(null);
    setOpenWorldMountTransfer(null);
    setOpenWorldSessionTransfer(null);

    if (desiredContinent === 'despertar_dos_ceus') {
      const officialS2Access = evaluateSeason2Unlock(profile.campaign.narrative, profile.season2);
      const localS2Access = withSeason2AdminTestAccess(officialS2Access, isAdminVerified);
      if (!localS2Access.unlocked) {
        setOpenWorldActive(false);
        setSeason2LockAccessOverride(localS2Access);
        setSeason2LockModalOpen(true);
        return;
      }
      const s2Num = targetTerritoryNumber ?? profile.season2?.currentTerritoryNumber ?? 6;
      const targetS2Tile = getSeason2TileByNumber(s2Num) ?? getSeason2TileByNumber(6)!;
      const hadDiscoveredS2 = Boolean(
        profile.season2?.discoveredTerritories?.includes(targetS2Tile.id)
      );
      const hadZaapS2 = Boolean(
        profile.season2?.unlockedZaaps?.includes(targetS2Tile.id)
      );
      setProfile((prev) => {
        const s2 = prev.season2 ?? createDefaultSeason2PlayerState();
        const discovered = new Set(s2.discoveredTerritories);
        discovered.add(targetS2Tile.id);
        const zaaps = new Set(s2.unlockedZaaps);
        if (targetS2Tile.hasZaap) zaaps.add(targetS2Tile.id);
        return {
          ...prev,
          selectedGameMode: 'open_world',
          season2: {
            ...s2,
            activeContinent: 'despertar_dos_ceus',
            currentTerritoryNumber: targetS2Tile.territoryNumber ?? 6,
            discoveredTerritories: Array.from(discovered),
            unlockedZaaps: Array.from(zaaps),
            // Teste de admin não marca a Temporada 1 como concluída.
            season2Unlocked: officialS2Access.unlocked,
            season1CompletedAt: officialS2Access.permanentlyUnlockedAt ?? null,
          },
        };
      });
      void campaignApiService
        .requestEnterSeason2(profile.playerId, s2Num, profile.campaign.narrative, isAdminVerified)
        .then((accessRes) => {
          if (!accessRes.allowed) {
            setOpenWorldActive(false);
            setScreen('menu');
            setProfile((prev) => {
              const s2prev = prev.season2 ?? createDefaultSeason2PlayerState();
              return {
                ...prev,
                season2: {
                  ...s2prev,
                  activeContinent: 'darkoria_classic',
                  season2Unlocked: false,
                  // Desfaz só o que esta entrada adicionou; o que já era
                  // conquista do jogador nunca volta para trás.
                  discoveredTerritories: hadDiscoveredS2
                    ? s2prev.discoveredTerritories
                    : (s2prev.discoveredTerritories ?? []).filter(
                        (id) => id !== targetS2Tile.id
                      ),
                  unlockedZaaps: hadZaapS2
                    ? s2prev.unlockedZaaps
                    : (s2prev.unlockedZaaps ?? []).filter(
                        (id) => id !== targetS2Tile.id
                      ),
                },
              };
            });
            setSeason2LockAccessOverride(accessRes.access);
            setSeason2LockModalOpen(true);
          }
        });
    } else {
      const targetCoords = portalCoords ?? profile.currentCoords ?? getDefaultWorldCoords();
      const targetTile =
        getWorldTileByCoords(targetCoords.x, targetCoords.y) ??
        getWorldTileByCoords(0, 0);
      const targetKey = targetTile ? getWorldCoordsKey(targetTile.coords) : '0,0';
      setProfile((prev) => {
        const discovered = new Set(prev.discoveredMaps ?? getDefaultDiscoveredMaps());
        discovered.add(targetKey);
        const zaaps = new Set(prev.unlockedZaaps ?? getDefaultUnlockedZaaps());
        if (targetTile?.hasZaap) zaaps.add(targetKey);
        const s2 = prev.season2 ?? createDefaultSeason2PlayerState();
        return {
          ...prev,
          selectedGameMode: 'open_world',
          currentCoords: targetTile?.coords ?? { x: 0, y: 0 },
          discoveredMaps: Array.from(discovered),
          unlockedZaaps: Array.from(zaaps),
          season2: {
            ...s2,
            activeContinent: 'darkoria_classic',
          },
        };
      });
    }
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  // Portal direto do Diário/Objetivo do dia: leva ao lugar não explorado.
  // Temporada 2 continua barrada pela trava existente dentro de
  // handleStartOpenWorld; nada de progresso é apagado no caminho.
  const handleExplorationPortal = (destination: ExplorationDestination) => {
    if (destination.continent === 'season2') {
      if (!Number.isInteger(destination.territoryNumber)) return;
      handleStartOpenWorld('despertar_dos_ceus', destination.territoryNumber);
      return;
    }
    if (!destination.coords) return;
    handleStartOpenWorld('darkoria_classic', undefined, destination.coords);
  };

  // Portal do Guia Visível (lobby): recalcula o destino do dia do perfil
  // mais recente e só viaja se for exatamente ele e ainda não visitado.
  // Anti-farm não depende só do botão: destino trocado/concluído é recusado.
  const handleDailyGuidePortal = (destination: ExplorationDestination) => {
    const guide = buildDailyExplorationGuide(
      latestProfileRef.current,
      getLocalDateKey()
    );
    if (!guide || guide.completedToday) return;
    const today = guide.destination;
    const samePlace =
      today.continent === destination.continent &&
      today.placeName === destination.placeName &&
      today.coords?.x === destination.coords?.x &&
      today.coords?.y === destination.coords?.y &&
      today.territoryNumber === destination.territoryNumber;
    if (!samePlace) return;
    handleExplorationPortal(today);
  };

  const triggerMapTransitionOverlay = (tile: WorldMapTile) => {
    const idx = tipIndexRef.current % Math.max(1, GAME_TIPS_CATALOG.length);
    tipIndexRef.current = (idx + 1) % Math.max(1, GAME_TIPS_CATALOG.length);
    const tip = GAME_TIPS_CATALOG[idx] ?? {
      id: 'tip_default',
      kind: 'tip' as const,
      title: 'Exploração de Darkoria',
      message:
        'Aproxime-se dos portais rúnicos nas extremidades do setor para atravessar com segurança para novas regiões.',
    };
    mapTransitionSeqRef.current += 1;
    setMapTransition({
      id: mapTransitionSeqRef.current,
      tile,
      tip,
    });
  };

  const handleWorldTileTransition = (
    nextCoords: WorldCoords,
    exitDirection: WorldEdgeDirection,
    mountTransfer?: { mounted: boolean; mode: DragonMountMode; altitude: number } | null,
    explicitTargetTile?: WorldMapTile,
    sessionTransfer?: OpenWorldSessionTransferState | null
  ) => {
    const nextTile = explicitTargetTile ?? getWorldTileByCoords(nextCoords.x, nextCoords.y);
    if (!nextTile || nextTile.prototypePlayable === false) return;
    if (isSeason2TileId(nextTile.id)) {
      const s2Access = withSeason2AdminTestAccess(
        evaluateSeason2Unlock(
          latestProfileRef.current.campaign.narrative,
          latestProfileRef.current.season2
        ),
        isAdminVerifiedRef.current
      );
      if (!s2Access.unlocked) {
        setSeason2LockAccessOverride(s2Access);
        setSeason2LockModalOpen(true);
        return;
      }
    }
    const ws = nextTile.worldSizePx ?? 2200;
    const entry = getOppositeEntryPosition(exitDirection, ws, 320);
    triggerMapTransitionOverlay(nextTile);
    setOpenWorldInitialSpawn(entry);
    setOpenWorldMountTransfer(mountTransfer ?? null);
    setOpenWorldSessionTransfer(sessionTransfer ?? null);
    setOpenWorldActive(true);
    // Portal usado apaga por 3h para este jogador (sem prender sem saída).
    const fromProfile = latestProfileRef.current;
    const fromTile =
      fromProfile.season2?.activeContinent === 'despertar_dos_ceus'
        ? getSeason2TileByNumber(fromProfile.season2.currentTerritoryNumber ?? 6)
        : getWorldTileByCoords(
            (fromProfile.currentCoords ?? getDefaultWorldCoords()).x,
            (fromProfile.currentCoords ?? getDefaultWorldCoords()).y
          );
    const portalCooldowns = fromTile
      ? applyPortalCooldown(fromProfile, fromTile, nextTile).profile.portalCooldowns
      : fromProfile.portalCooldowns;
    setProfile((prev) => {
      if (isSeason2TileId(nextTile.id)) {
        const s2 = prev.season2 ?? createDefaultSeason2PlayerState();
        const discovered = new Set(s2.discoveredTerritories);
        discovered.add(nextTile.id);
        const zaaps = new Set(s2.unlockedZaaps);
        if (nextTile.hasZaap) zaaps.add(nextTile.id);
        return {
          ...prev,
          portalCooldowns,
          selectedGameMode: 'open_world',
          season2: {
            ...s2,
            activeContinent: 'despertar_dos_ceus',
            currentTerritoryNumber: nextTile.territoryNumber ?? s2.currentTerritoryNumber,
            discoveredTerritories: Array.from(discovered),
            unlockedZaaps: Array.from(zaaps),
          },
        };
      }
      const nextKey = getWorldCoordsKey(nextTile.coords);
      const discovered = new Set(prev.discoveredMaps ?? getDefaultDiscoveredMaps());
      discovered.add(nextKey);
      const zaaps = new Set(prev.unlockedZaaps ?? getDefaultUnlockedZaaps());
      if (nextTile.hasZaap) zaaps.add(nextKey);
      const s2 = prev.season2 ?? createDefaultSeason2PlayerState();
      return {
        ...prev,
        portalCooldowns,
        selectedGameMode: 'open_world',
        currentCoords: nextTile.coords,
        discoveredMaps: Array.from(discovered),
        unlockedZaaps: Array.from(zaaps),
        season2: {
          ...s2,
          activeContinent: 'darkoria_classic',
        },
      };
    });
    setMatchKey((k) => k + 1);
  };

  const handleWorldZaapTeleport = (
    tile: WorldMapTile,
    mountTransfer?: { mounted: boolean; mode: DragonMountMode; altitude: number } | null,
    sessionTransfer?: OpenWorldSessionTransferState | null
  ) => {
    if (tile.prototypePlayable === false) return;
    if (isSeason2TileId(tile.id)) {
      const s2Access = withSeason2AdminTestAccess(
        evaluateSeason2Unlock(
          latestProfileRef.current.campaign.narrative,
          latestProfileRef.current.season2
        ),
        isAdminVerifiedRef.current
      );
      if (!s2Access.unlocked) {
        setSeason2LockAccessOverride(s2Access);
        setSeason2LockModalOpen(true);
        return;
      }
    }
    const ws = tile.worldSizePx ?? 2200;
    triggerMapTransitionOverlay(tile);
    setOpenWorldInitialSpawn({ x: ws * 0.5, y: ws * 0.5, facingAngle: 0 });
    setOpenWorldMountTransfer(
      mountTransfer?.mounted
        ? { mounted: true, mode: 'ground', altitude: 0 }
        : null
    );
    setOpenWorldSessionTransfer(sessionTransfer ?? null);
    setOpenWorldActive(true);
    setProfile((prev) => {
      if (isSeason2TileId(tile.id)) {
        const s2 = prev.season2 ?? createDefaultSeason2PlayerState();
        const discovered = new Set(s2.discoveredTerritories);
        discovered.add(tile.id);
        const zaaps = new Set(s2.unlockedZaaps);
        if (tile.hasZaap) zaaps.add(tile.id);
        return {
          ...prev,
          selectedGameMode: 'open_world',
          season2: {
            ...s2,
            activeContinent: 'despertar_dos_ceus',
            currentTerritoryNumber: tile.territoryNumber ?? s2.currentTerritoryNumber,
            discoveredTerritories: Array.from(discovered),
            unlockedZaaps: Array.from(zaaps),
          },
        };
      }
      const key = getWorldCoordsKey(tile.coords);
      const discovered = new Set(prev.discoveredMaps ?? getDefaultDiscoveredMaps());
      discovered.add(key);
      const zaaps = new Set(prev.unlockedZaaps ?? getDefaultUnlockedZaaps());
      if (tile.hasZaap) zaaps.add(key);
      const s2 = prev.season2 ?? createDefaultSeason2PlayerState();
      return {
        ...prev,
        selectedGameMode: 'open_world',
        currentCoords: tile.coords,
        discoveredMaps: Array.from(discovered),
        unlockedZaaps: Array.from(zaaps),
        season2: {
          ...s2,
          activeContinent: 'darkoria_classic',
        },
      };
    });
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleOpenWorldResourceGathered = (payload: {
    itemId: string;
    name: string;
    qty: number;
  }) => {
    setProfile((prev) => {
      const eco = normalizeEconomyState(prev.economy);
      const nextBag = { ...eco.bag };
      nextBag[payload.itemId] = Math.min(999, (nextBag[payload.itemId] ?? 0) + payload.qty);
      return {
        ...prev,
        economy: { ...eco, bag: nextBag },
      };
    });
  };

  const handleOpenWorldGroupDefeated = (payload: {
    groupName: string;
    totalLevel: number;
    coins: number;
    xp: number;
    materials: Array<{ itemId: string; name: string; qty: number }>;
  }) => {
    setProfile((prev) => {
      const eco = normalizeEconomyState(prev.economy);
      const nextBag = { ...eco.bag };
      for (const m of payload.materials) {
        nextBag[m.itemId] = Math.min(999, (nextBag[m.itemId] ?? 0) + m.qty);
      }
      return {
        ...prev,
        coins: prev.coins + payload.coins,
        accountXp: prev.accountXp + payload.xp,
        economy: { ...eco, bag: nextBag },
      };
    });
  };

  const handleOpenWorldDefeat = () => {
    setOpenWorldInitialSpawn({ x: 900, y: 900, facingAngle: 0 });
    setOpenWorldMountTransfer(null);
    setOpenWorldSessionTransfer(null);
    setOpenWorldActive(true);
    setProfile((prev) => ({
      ...prev,
      selectedGameMode: 'open_world',
      currentCoords: { x: 0, y: 0 },
    }));
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleOpenWorldNpcAction = (role: WorldNpcRole) => {
    clearResumeSession();
    if (role === 'mercador') {
      setOpenWorldActive(false);
      setScreen('shop');
    } else if (role === 'missoes') {
      setOpenWorldActive(false);
      setScreen('missions');
    }
  };

  const handleCraftTorinSync = (recipeId: string): { ok: boolean; message: string } => {
    const recipe = BLACKSMITH_RECIPE_MAP[recipeId];
    if (!recipe) {
      return { ok: false, message: 'Receita não encontrada.' };
    }
    const template = EQUIPMENT_TEMPLATE_MAP[recipe.outputTemplateId];
    if (!template) {
      return { ok: false, message: 'Molde de equipamento não encontrado.' };
    }
    const eco = normalizeEconomyState(profile.economy);
    if (profile.coins < recipe.goldCost) {
      return { ok: false, message: 'Moedas insuficientes para forjar.' };
    }
    if ((profile.campaign.elementalEssence ?? 0) < recipe.essenceCost) {
      return { ok: false, message: 'Essência Elemental insuficiente.' };
    }
    if ((profile.campaign.ancestralFragments ?? 0) < recipe.fragmentCost) {
      return { ok: false, message: 'Fragmentos Ancestrais insuficientes.' };
    }
    for (const m of recipe.materials) {
      if ((eco.bag[m.itemId] ?? 0) < m.qty) {
        return { ok: false, message: `Material insuficiente: ${MARKET_CATALOG_MAP[m.itemId]?.name ?? m.itemId}.` };
      }
    }
    const newItem = instantiateEquipment(template, 1);
    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      const nextBag = { ...prevEco.bag };
      for (const m of recipe.materials) {
        nextBag[m.itemId] = Math.max(0, (nextBag[m.itemId] ?? 0) - m.qty);
        if (nextBag[m.itemId] === 0) delete nextBag[m.itemId];
      }
      return {
        ...prev,
        coins: Math.max(0, prev.coins - recipe.goldCost),
        campaign: {
          ...prev.campaign,
          elementalEssence: Math.max(0, (prev.campaign.elementalEssence ?? 0) - recipe.essenceCost),
          ancestralFragments: Math.max(0, (prev.campaign.ancestralFragments ?? 0) - recipe.fragmentCost),
        },
        economy: { ...prevEco, bag: nextBag },
        inventory: [newItem, ...prev.inventory],
      };
    });
    return { ok: true, message: `Forjado com sucesso: ${newItem.name}!` };
  };

  const handleStartRegionExpedition = (regionId: CampaignRegionId) => {
    if (activeMultiplayerMatch) {
      multiplayerService.leaveRoom();
    }
    setActiveMultiplayerMatch(null);
    setActiveCampaignStageConfig(null);
    setActiveSeason2SideStageId(null);
    setOpenWorldActive(false);
    setOpenWorldInitialSpawn(null);
    setOpenWorldMountTransfer(null);
    setOpenWorldSessionTransfer(null);
    setProfile((prev) => ({ ...prev, selectedMapId: regionId }));
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleStartCampaignStage = (stageId: string, difficulty: CampaignDifficulty) => {
    const stageDef = CAMPAIGN_STAGE_MAP[stageId];
    if (!stageDef) return;
    const narrative = normalizeNarrativeCampaignState(profile.campaign.narrative);
    const fiveDragonsAwakened = VALID_DRAGON_IDS.every(
      (id) => profile.campaign.dragons[id]?.unlocked
    );
    if (!isStageUnlocked(narrative, stageId, fiveDragonsAwakened)) return;
    const nightmareAvailable = narrative.nightmareUnlocked || fiveDragonsAwakened;
    const safeDiff: CampaignDifficulty =
      difficulty === 'pesadelo' && !nightmareAvailable ? 'lendaria' : difficulty;
    const isFirstClear = !narrative.completedStages[stageId];

    if (activeMultiplayerMatch) {
      multiplayerService.leaveRoom();
    }
    setActiveMultiplayerMatch(null);
    setOpenWorldActive(false);
    setOpenWorldInitialSpawn(null);
    setOpenWorldMountTransfer(null);
    setOpenWorldSessionTransfer(null);
    setActiveCampaignStageConfig({
      stageId,
      difficulty: safeDiff,
      isFirstClear,
    });
    setProfile((prev) => {
      const nextProfile: PlayerProfile = {
        ...prev,
        selectedMapId: stageDef.mapId,
        campaign: {
          ...prev.campaign,
          narrative: {
            ...normalizeNarrativeCampaignState(prev.campaign.narrative),
            selectedChapterId: stageDef.chapterId,
            selectedStageId: stageDef.id,
            selectedDifficulty: safeDiff,
            nightmareUnlocked: nightmareAvailable,
          },
        },
      };
      playerRepository.saveProfile(nextProfile);
      return nextProfile;
    });
    void campaignApiService.startStageSession(
      profile.playerId,
      stageId,
      safeDiff,
      narrative,
      fiveDragonsAwakened
    );
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleContinueCampaignStage = (
    nextStageId: string,
    difficulty: CampaignDifficulty
  ) => {
    const completedSummary = lastResult?.campaignSummary;
    const completedStageId =
      lastResult?.victory && completedSummary?.objectiveCompleted
        ? completedSummary.stageId
        : null;

    if (completedStageId) {
      playerRepository.saveProfile(latestProfileRef.current);
      if (firebaseUser && firebaseUser.emailVerified) {
        void syncCloudProfile(firebaseUser, latestProfileRef.current, {
          guildId: activeGuildId,
          guildTag: activeGuildTag,
          force: true,
        }).catch(() => {
          // Non-fatal background sync
        });
      }
    }

    handleStartCampaignStage(nextStageId, difficulty);
  };

  const handleStartFinalChallenge = () => {
    const narrative = normalizeNarrativeCampaignState(profile.campaign.narrative);
    const fiveDragonsAwakened = VALID_DRAGON_IDS.every(
      (id) => profile.campaign.dragons[id]?.unlocked
    );
    if (!fiveDragonsAwakened && !isStageUnlocked(narrative, 'cap7_s4')) {
      setScreen('campaign');
      return;
    }
    const targetDifficulty: CampaignDifficulty =
      narrative.azrakDefeated || narrative.selectedDifficulty === 'pesadelo'
        ? 'pesadelo'
        : narrative.selectedDifficulty === 'lendaria' || narrative.selectedDifficulty === 'dificil'
          ? narrative.selectedDifficulty
          : 'normal';
    handleStartCampaignStage('cap7_s4', targetDifficulty);
  };

  const handleStartCampaignCoop = (stageId: string, difficulty: CampaignDifficulty) => {
    const narrative = normalizeNarrativeCampaignState(profile.campaign.narrative);
    const fiveDragonsAwakened = VALID_DRAGON_IDS.every(
      (id) => profile.campaign.dragons[id]?.unlocked
    );
    if (!isStageUnlocked(narrative, stageId, fiveDragonsAwakened)) return;
    const nightmareAvailable = narrative.nightmareUnlocked || fiveDragonsAwakened;
    const safeDiff: CampaignDifficulty =
      difficulty === 'pesadelo' && !nightmareAvailable ? 'lendaria' : difficulty;
    setPendingCampaignCoop({ stageId, difficulty: safeDiff });
    setScreen('multiplayer');
  };


  const handleStartSeason2SideStage = (stageId: string) => {
    const def = SEASON2_SIDE_STAGES.find((stage) => stage.id === stageId);
    if (!def) return;
    const access = withSeason2AdminTestAccess(
      evaluateSeason2Unlock(profile.campaign.narrative, profile.season2),
      isAdminVerifiedRef.current
    );
    if (!access.unlocked) {
      setSeason2LockAccessOverride(access);
      setSeason2LockModalOpen(true);
      return;
    }
    const tile = getSeason2TileByNumber(def.territoryNumber);
    if (!tile) return;
    if (activeMultiplayerMatch) {
      multiplayerService.leaveRoom();
    }
    setActiveMultiplayerMatch(null);
    setActiveCampaignStageConfig(null);
    setActiveSeason2SideStageId(null);
    setOpenWorldActive(false);
    setOpenWorldInitialSpawn(null);
    setOpenWorldMountTransfer(null);
    setOpenWorldSessionTransfer(null);
    setActiveSeason2SideStageId(def.id);
    setProfile((prev) => ({ ...prev, selectedMapId: tile.mapId }));
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleClaimChapterReward = async (chapterId: CampaignChapterId) => {
    const ch = CAMPAIGN_CHAPTER_MAP[chapterId];
    if (!ch) return;
    const narrative = normalizeNarrativeCampaignState(profile.campaign.narrative);
    if (narrative.claimedChapterRewards.includes(chapterId)) return;
    if (!ch.stages.every((s) => Boolean(narrative.completedStages[s.id]))) return;

    const claimKey = `chapter_reward:${chapterId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const res = await campaignApiService.claimChapterMilestone(
        profile.playerId,
        chapterId,
        narrative
      );
      if (!res.ok) return;
      const balances = res.serverVerified ? res.serverBalances : undefined;
      setProfile((prev) => {
        const prevN = normalizeNarrativeCampaignState(prev.campaign.narrative);
        if (prevN.claimedChapterRewards.includes(chapterId)) return prev;
        if (!ch.stages.every((s) => Boolean(prevN.completedStages[s.id]))) return prev;
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + res.coins,
          crystals: balances ? Math.max(0, balances.crystals) : prev.crystals + res.crystals,
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : prev.campaign.elementalEssence + res.elementalEssence,
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : (prev.campaign.ancestralFragments ?? 0) + res.ancestralFragments,
            narrative: {
              ...prevN,
              claimedChapterRewards: [...prevN.claimedChapterRewards, chapterId],
              lastSyncedAt: Date.now(),
            },
          },
        };
      });
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleLaunchMultiplayerMatch = (match: ActiveMultiplayerMatch) => {
    setActiveMultiplayerMatch(match);
    if (match.campaignStageId && CAMPAIGN_STAGE_MAP[match.campaignStageId]) {
      const stageId = match.campaignStageId;
      const narrative = normalizeNarrativeCampaignState(profile.campaign.narrative);
      setActiveCampaignStageConfig({
        stageId,
        difficulty: match.campaignDifficulty ?? 'normal',
        isFirstClear: !narrative.completedStages[stageId],
      });
      void campaignApiService.startStageSession(
        profile.playerId,
        stageId,
        match.campaignDifficulty ?? 'normal',
        narrative
      );
    } else {
      setActiveCampaignStageConfig(null);
    }
    setProfile((prev) => ({ ...prev, selectedMapId: match.mapId }));
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleApplyCloudProfile = (cloudData: Partial<PlayerProfile>) => {
    // Conquista nunca volta: mescla monotônica aparelho x nuvem
    // (heróis, dragões, ovos, nível, campanha, exploração, skins,
    // passe e profissões só avançam).
    setProfile((prev) => normalizeProfile(mergeProfileAchievements(prev, cloudData)));
  };

  const handleMatchFinished = (rawResult: MatchResult) => {
    // Partida acabou: não restaurar esta sessão ao recarregar.
    clearResumeSession();
    if (activeMultiplayerMatch) {
      multiplayerService.returnToRoomLobby();
    }

    let result = rawResult;
    const isCampaignStageCompletion = Boolean(
      result.victory && result.campaignSummary?.objectiveCompleted
    );
    if (isCampaignStageCompletion && result.campaignSummary) {
      const idx = CAMPAIGN_STAGE_ORDER.indexOf(result.campaignSummary.stageId);
      const nextStageId =
        idx >= 0 && idx + 1 < CAMPAIGN_STAGE_ORDER.length
          ? CAMPAIGN_STAGE_ORDER[idx + 1]
          : null;
      result = {
        ...result,
        campaignSummary: {
          ...result.campaignSummary,
          unlockedNextStageId: result.campaignSummary.unlockedNextStageId ?? nextStageId,
        },
      };
    }

    // Fase secundária da Temporada 2: vitória conclui a fase e paga a
    // recompensa dela (inteira na primeira vez, 25% ao rejogar).
    const sideStageDef = activeSeason2SideStageId
      ? SEASON2_SIDE_STAGES.find((stage) => stage.id === activeSeason2SideStageId)
      : undefined;
    if (activeSeason2SideStageId) setActiveSeason2SideStageId(null);
    const sideStageFirstClear = Boolean(
      sideStageDef &&
        !(latestProfileRef.current.season2?.completedSideStages ?? []).includes(sideStageDef.id)
    );
    if (sideStageDef && result.victory) {
      const mult = sideStageFirstClear ? 1 : 0.25;
      result = {
        ...result,
        rewards: {
          ...result.rewards,
          coins: result.rewards.coins + Math.round(sideStageDef.rewardSummary.coins * mult),
          accountXp:
            result.rewards.accountXp + Math.round(sideStageDef.rewardSummary.xp * mult),
          heroXp: result.rewards.heroXp + Math.round(sideStageDef.rewardSummary.xp * mult),
          elementalEssence:
            result.rewards.elementalEssence +
            Math.round(sideStageDef.rewardSummary.elementalEssence * mult),
        },
      };
    }
    const markSideStageCompleted = (prof: PlayerProfile): PlayerProfile => {
      if (!sideStageDef || !result.victory) return prof;
      const s2 = prof.season2 ?? createDefaultSeason2PlayerState();
      const completed = new Set(s2.completedSideStages ?? []);
      completed.add(sideStageDef.id);
      return { ...prof, season2: { ...s2, completedSideStages: [...completed] } };
    };

    const baseProfileSnapshot = latestProfileRef.current;
    const playerIdSnapshot = baseProfileSnapshot.playerId;
    const prevNarrativeSnapshot = normalizeNarrativeCampaignState(
      baseProfileSnapshot.campaign.narrative
    );
    const maxEqSlots = normalizeEconomyState(baseProfileSnapshot.economy).maxEquipmentSlots;
    const freeEqSlots = Math.max(0, maxEqSlots - baseProfileSnapshot.inventory.length);
    let eqDropsSeen = 0;
    let overflowEquipmentCoins = 0;
    const serverDropsPayload: Array<{
      kind: 'equipment' | 'bag' | 'fragment' | 'essence';
      itemId: string;
      quantity: number;
    }> = [];
    for (const drop of result.lootDrops ?? []) {
      if (drop.kind === 'equipment') {
        eqDropsSeen += 1;
        if (eqDropsSeen > freeEqSlots) {
          overflowEquipmentCoins += 85;
        }
      } else {
        serverDropsPayload.push({
          kind: drop.kind,
          itemId: drop.itemId,
          quantity: drop.quantity,
        });
      }
    }
    const incubatingEggIds = VALID_DRAGON_IDS.filter(
      (id) =>
        baseProfileSnapshot.campaign.eggs[id]?.status === 'found' &&
        baseProfileSnapshot.campaign.eggs[id]?.isIncubating &&
        !baseProfileSnapshot.campaign.dragons[id]?.unlocked
    );
    const activeDragonId = baseProfileSnapshot.campaign.activeDragonId;

    const updatedProfileSnapshot = markSideStageCompleted(
      applyMatchResultToProfile(baseProfileSnapshot, result)
    );
    const prevS2Unlock = evaluateSeason2Unlock(prevNarrativeSnapshot, baseProfileSnapshot.season2);
    const nextS2Unlock = evaluateSeason2Unlock(
      updatedProfileSnapshot.campaign.narrative,
      updatedProfileSnapshot.season2
    );
    setLastResult(result);
    setProfile((prev) => markSideStageCompleted(applyMatchResultToProfile(prev, result)));
    setScreen('result');
    if (!prevS2Unlock.unlocked && nextS2Unlock.unlocked) {
      setSeason2UnlockBannerOpen(true);
    }

    if (firebaseUser && firebaseUser.emailVerified) {
      hasPendingCloudSyncRef.current = false;
      void syncCloudProfile(firebaseUser, updatedProfileSnapshot, {
        guildId: activeGuildId,
        guildTag: activeGuildTag,
        force: true,
      }).catch(() => {
        // Non-fatal background sync
      });
    }

    void (async () => {
      if (isCampaignStageCompletion && result.campaignSummary) {
        try {
          const cs = result.campaignSummary;
          const stageRes = await campaignApiService.completeStageSession({
            playerId: playerIdSnapshot,
            stageId: cs.stageId,
            difficulty: cs.difficulty,
            durationSec: Math.round(result.durationPlayedSec),
            objectiveCompleted: cs.objectiveCompleted,
            sideQuestCompleted: cs.sideQuestCompleted,
            localNarrative: prevNarrativeSnapshot,
          });
          if (stageRes.ok) {
            setLastResult((curr) =>
              curr === result && curr.campaignSummary
                ? {
                    ...curr,
                    campaignSummary: {
                      ...curr.campaignSummary,
                      serverVerified: stageRes.verified,
                      completionSignature: stageRes.completionSignature,
                      unlockedNextStageId:
                        stageRes.unlockedNextStageId ?? curr.campaignSummary.unlockedNextStageId,
                    },
                  }
                : curr
            );
            if (stageRes.verified && stageRes.serverBalances) {
              applyServerEconomySnapshot({
                persistenceStatus: 'server_synced',
                serverBalances: stageRes.serverBalances,
                bag: stageRes.bag,
                unlockedRecipes: stageRes.unlockedRecipes,
              });
            }
            if (stageRes.unlockedSeason2) {
              setSeason2UnlockBannerOpen(true);
            }
          }
        } catch {
          // Non-fatal offline fallback
        }
      }

      // Authoritative server-side Boss / Mini-Boss / Egg Guardian loot validation
      const guardianDefeated = Boolean(result.expeditionSummary?.guardianDefeated);
      const hasHighTierKill =
        result.bossDefeated || guardianDefeated || (result.miniBossesDefeated ?? 0) > 0;

      if (hasHighTierKill) {
        try {
          const enemyCategory = result.bossDefeated
            ? BOSS_CATEGORY_BY_ID[result.bossId] ?? 'chefe_masmorra'
            : guardianDefeated
              ? 'chefe_lendario'
              : 'mini_chefe';
          const bossId = guardianDefeated
            ? `guardian_${result.expeditionSummary?.eggId ?? result.mapId}`
            : result.bossDefeated
              ? result.bossId
              : `miniboss_${result.mapId}`;

          const bossRes = await economyApiService.validateBossLoot({
            playerId: playerIdSnapshot,
            bossId,
            enemyCategory,
            matchDurationSec: Math.round(result.durationPlayedSec),
            lootDropsCount: result.lootDrops?.length ?? 0,
            eggId: result.expeditionSummary?.eggId,
          });
          if (bossRes.ok && bossRes.verified && bossRes.persistenceStatus === 'server_synced') {
            setLastResult((curr) =>
              curr === result
                ? {
                    ...curr,
                    bossLootVerified: true,
                    bossLootSignature: bossRes.signature,
                  }
                : curr
            );
          }
        } catch {
          // Non-fatal offline fallback
        }
      }

      // Settle authoritative match rewards, bag drops, incubation & companion XP on server ledger
      try {
        const matchRes = await economyApiService.recordMatchResult({
          playerId: playerIdSnapshot,
          victory: result.victory,
          bossDefeated: result.bossDefeated,
          kills: result.kills,
          durationPlayedSec: Math.round(result.durationPlayedSec),
          rewards: {
            coins: result.rewards.coins,
            crystals: result.rewards.crystals,
            elementalEssence: result.rewards.elementalEssence,
            ancestralFragments: result.rewards.ancestralFragments,
            incubationGain: result.rewards.incubationGain,
            dragonXp: result.rewards.dragonXp,
          },
          lootDrops: serverDropsPayload,
          overflowEquipmentCoins,
          activeDragonId,
          incubatingEggIds,
          isCampaignStageCompletion,
        });
        if (matchRes.ok && matchRes.persistenceStatus === 'server_synced') {
          applyServerEconomySnapshot(matchRes);
        }
      } catch {
        // Non-fatal offline fallback
      }
    })();
  };

  const handleEggDiscoveredImmediate = (payload: {
    eggId: DragonId;
    regionId: CampaignRegionId;
    cluesFoundIndices: number[];
    serverVerified: boolean;
    verificationSignature?: string;
  }) => {
    setProfile((prev) => recordEggDiscoveryInProfile(prev, payload));
  };

  const handleStartIncubation = async (eggId: DragonId): Promise<boolean> => {
    const curr = latestProfileRef.current;
    const currentEgg = curr.campaign.eggs[eggId];
    if (!currentEgg || currentEgg.status !== 'found') return false;

    const claimKey = `incubate_start:${eggId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const res = await dragonPersistenceService.startIncubation(
        curr.playerId,
        eggId,
        currentEgg.incubationProgress
      );
      if (!res.synced || res.status !== 'server_synced') {
        return false;
      }

      setProfile((prev) => {
        const target = prev.campaign.eggs[eggId];
        if (!target || target.status !== 'found') return prev;
        const nextEggs = { ...prev.campaign.eggs };
        for (const id of VALID_DRAGON_IDS) {
          nextEggs[id] = {
            ...nextEggs[id],
            isIncubating: id === eggId,
          };
        }
        nextEggs[eggId] = {
          ...nextEggs[eggId],
          incubationProgress:
            typeof res.incubationProgress === 'number'
              ? Math.max(target.incubationProgress, res.incubationProgress)
              : target.incubationProgress,
          persistenceStatus: res.status,
          verificationSignature: res.signature ?? target.verificationSignature,
        };
        return {
          ...prev,
          campaign: {
            ...prev.campaign,
            eggs: nextEggs,
          },
        };
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleInfuseIncubation = async (
    eggId: DragonId,
    mode: 'fragments' | 'essence' | 'coins'
  ): Promise<boolean> => {
    const curr = latestProfileRef.current;
    const currentEgg = curr.campaign.eggs[eggId];
    if (!currentEgg || currentEgg.status !== 'found') return false;
    if (currentEgg.incubationProgress >= currentEgg.incubationRequired) return false;
    if (mode === 'fragments' && (curr.campaign.ancestralFragments ?? 0) < 1) return false;
    if (mode === 'essence' && curr.campaign.elementalEssence < 15) return false;
    if (mode === 'coins' && curr.coins < 120) return false;

    const claimKey = `incubate_infuse:${eggId}:${mode}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const delta = mode === 'fragments' ? 30 : mode === 'essence' ? 25 : 20;
      const res = await dragonPersistenceService.advanceIncubation({
        playerId: curr.playerId,
        eggId,
        source: mode,
        delta,
        currentProgress: currentEgg.incubationProgress,
      });
      if (!res.synced || res.status !== 'server_synced') {
        if (res.serverBalances) {
          applyServerEconomySnapshot({
            persistenceStatus: res.status,
            serverBalances: res.serverBalances,
          });
        }
        return false;
      }

      const balances = res.serverBalances;
      setProfile((prev) => {
        const target = prev.campaign.eggs[eggId];
        if (!target || target.status !== 'found') return prev;
        const nextProgress =
          typeof res.incubationProgress === 'number'
            ? Math.min(target.incubationRequired, res.incubationProgress)
            : Math.min(target.incubationRequired, target.incubationProgress + delta);

        return {
          ...prev,
          coins: balances
            ? Math.max(0, balances.coins)
            : mode === 'coins'
              ? Math.max(0, prev.coins - 120)
              : prev.coins,
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : mode === 'essence'
                ? Math.max(0, prev.campaign.elementalEssence - 15)
                : prev.campaign.elementalEssence,
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : mode === 'fragments'
                ? Math.max(0, (prev.campaign.ancestralFragments ?? 0) - 1)
                : prev.campaign.ancestralFragments,
            eggs: {
              ...prev.campaign.eggs,
              [eggId]: {
                ...target,
                isIncubating: true,
                incubationProgress: nextProgress,
                persistenceStatus: res.status,
                verificationSignature: res.signature ?? target.verificationSignature,
              },
            },
          },
        };
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimIncubationMission = async (
    eggId: DragonId,
    missionId: string
  ): Promise<boolean> => {
    const curr = latestProfileRef.current;
    const currentEgg = curr.campaign.eggs[eggId];
    if (!currentEgg || currentEgg.status !== 'found') return false;
    const mission = (currentEgg.incubationMissions ?? []).find((m) => m.id === missionId);
    if (!mission || mission.claimed || mission.progress < mission.target) return false;

    const claimKey = `incubate_mission:${eggId}:${missionId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const res = await dragonPersistenceService.advanceIncubation({
        playerId: curr.playerId,
        eggId,
        source: 'mission',
        delta: mission.energyReward,
        currentProgress: currentEgg.incubationProgress,
        missionId,
      });
      if (!res.synced || res.status !== 'server_synced') {
        return false;
      }

      setProfile((prev) => {
        const target = prev.campaign.eggs[eggId];
        if (!target || target.status !== 'found') return prev;
        const list = target.incubationMissions ?? [];
        const found = list.find((m) => m.id === missionId);
        if (!found || found.claimed || found.progress < found.target) return prev;

        const nextProgress =
          typeof res.incubationProgress === 'number'
            ? Math.min(target.incubationRequired, res.incubationProgress)
            : Math.min(target.incubationRequired, target.incubationProgress + found.energyReward);

        return {
          ...prev,
          campaign: {
            ...prev.campaign,
            eggs: {
              ...prev.campaign.eggs,
              [eggId]: {
                ...target,
                isIncubating: true,
                incubationProgress: nextProgress,
                persistenceStatus: res.status,
                verificationSignature: res.signature ?? target.verificationSignature,
                incubationMissions: list.map((m) =>
                  m.id === missionId ? { ...m, claimed: true } : m
                ),
              },
            },
          },
        };
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleStartDragonRitual = async (eggId: DragonId): Promise<boolean> => {
    const curr = latestProfileRef.current;
    const evaluation = evaluateDragonUnlock(eggId, curr, Date.now());
    if (evaluation.alreadyUnlocked || evaluation.ritualStarted || !evaluation.canStartRitual) {
      return false;
    }

    const req = DRAGON_UNLOCK_REQUIREMENTS[eggId];
    const now = Date.now();
    const incubationEndsAt =
      req.incubationDurationSec > 0 ? now + req.incubationDurationSec * 1000 : now;

    setProfile((prev) => {
      const check = evaluateDragonUnlock(eggId, prev, now);
      if (check.alreadyUnlocked || check.ritualStarted || !check.canStartRitual) {
        return prev;
      }
      const nextBag = { ...(prev.economy?.bag ?? {}) };
      for (const m of req.materials) {
        const nextQty = Math.max(0, (nextBag[m.itemId] ?? 0) - m.qty);
        if (nextQty > 0) nextBag[m.itemId] = nextQty;
        else delete nextBag[m.itemId];
      }
      const target = prev.campaign.eggs[eggId];
      const def = DRAGON_EGG_MAP[eggId];
      const nextJournal = appendJournalEntryUnique(prev.campaign.journal, {
        id: `dragon_ritual_${eggId}`,
        timestamp: now,
        category: 'ovo',
        title: `Ritual Iniciado: ${def.dragonName}`,
        text: `Os materiais sagrados foram ofertados para ${def.dragonName}. ${
          req.incubationDurationSec > 0
            ? `A incubação começou (${req.incubationLabel}).`
            : 'O ovo está pronto para eclodir!'
        }`,
        regionId: def.regionId,
        eggId,
      });

      return {
        ...prev,
        coins: Math.max(0, prev.coins - req.goldCost),
        economy: {
          ...normalizeEconomyState(prev.economy),
          bag: nextBag,
        },
        campaign: {
          ...prev.campaign,
          journal: nextJournal,
          eggs: {
            ...prev.campaign.eggs,
            [eggId]: {
              ...target,
              status: 'found',
              foundAt: target.foundAt ?? now,
              isIncubating: req.incubationDurationSec > 0,
              ritualPaid: true,
              ritualStartedAt: now,
              incubationEndsAt,
              incubationProgress:
                req.incubationDurationSec <= 0 ? target.incubationRequired : target.incubationProgress,
            },
          },
        },
      };
    });
    return true;
  };

  const handleAccelerateIncubation = async (
    eggId: DragonId,
    method: 'hourglass' | 'crystals'
  ): Promise<boolean> => {
    const curr = latestProfileRef.current;
    const evaluation = evaluateDragonUnlock(eggId, curr, Date.now());
    if (!evaluation.ritualStarted || evaluation.incubationComplete || !evaluation.incubationEndsAt) {
      return false;
    }

    if (method === 'hourglass' && evaluation.hourglassesOwned < 1) return false;
    if (method === 'crystals' && (curr.crystals ?? 0) < evaluation.accelerateCrystalCost) return false;

    const now = Date.now();
    setProfile((prev) => {
      const check = evaluateDragonUnlock(eggId, prev, now);
      if (!check.ritualStarted || check.incubationComplete || !check.incubationEndsAt) {
        return prev;
      }
      const target = prev.campaign.eggs[eggId];
      const nextBag = { ...(prev.economy?.bag ?? {}) };
      let nextCrystals = prev.crystals ?? 0;
      let nextEndsAt = check.incubationEndsAt;

      if (method === 'hourglass') {
        if ((nextBag[DRAGON_ACCELERATOR_ITEM_ID] ?? 0) < 1) return prev;
        const left = nextBag[DRAGON_ACCELERATOR_ITEM_ID] - 1;
        if (left > 0) nextBag[DRAGON_ACCELERATOR_ITEM_ID] = left;
        else delete nextBag[DRAGON_ACCELERATOR_ITEM_ID];
        // Ampulheta Astral reduz 12h ou conclui se restar menos
        nextEndsAt = Math.max(
          now,
          check.incubationEndsAt - HOURGLASS_REDUCTION_HOURS * 60 * 60 * 1000
        );
      } else {
        const cost = check.accelerateCrystalCost;
        if (nextCrystals < cost) return prev;
        nextCrystals -= cost;
        nextEndsAt = now;
      }

      const done = nextEndsAt <= now;
      return {
        ...prev,
        crystals: nextCrystals,
        economy: {
          ...normalizeEconomyState(prev.economy),
          bag: nextBag,
        },
        campaign: {
          ...prev.campaign,
          eggs: {
            ...prev.campaign.eggs,
            [eggId]: {
              ...target,
              incubationEndsAt: nextEndsAt,
              isIncubating: !done,
              incubationProgress: done ? target.incubationRequired : target.incubationProgress,
            },
          },
        },
      };
    });
    return true;
  };

  /** Cuidado diário do ovo: -12h no relógio e +energia. Perder um dia não pune. */
  const handleCareEggDaily = async (eggId: DragonId): Promise<boolean> => {
    const now = Date.now();
    const today = localDateKey(now);
    let cared = false;
    setProfile((prev) => {
      const target = prev.campaign.eggs[eggId];
      if (!target || target.status !== 'found' || target.lastCareDate === today) return prev;
      cared = true;
      const reductionMs = DAILY_EGG_CARE_REDUCTION_HOURS * 60 * 60 * 1000;
      const nextEndsAt =
        target.ritualPaid && typeof target.incubationEndsAt === 'number'
          ? Math.max(now, target.incubationEndsAt - reductionMs)
          : target.incubationEndsAt;
      const done = typeof nextEndsAt === 'number' && nextEndsAt <= now && Boolean(target.ritualPaid);
      return {
        ...prev,
        campaign: {
          ...prev.campaign,
          eggs: {
            ...prev.campaign.eggs,
            [eggId]: {
              ...target,
              lastCareDate: today,
              incubationEndsAt: nextEndsAt,
              isIncubating: done ? false : target.isIncubating,
              incubationProgress: done
                ? target.incubationRequired
                : Math.min(target.incubationRequired, target.incubationProgress + 10),
            },
          },
        },
      };
    });
    return cared;
  };

  const handleCompleteBindingDuel = async (eggId: DragonId): Promise<boolean> => {
    const curr = latestProfileRef.current;
    const evaluation = evaluateDragonUnlock(eggId, curr, Date.now());
    if (!evaluation.ritualStarted || !evaluation.incubationComplete || !evaluation.bindingDuelRequired) {
      return false;
    }

    setProfile((prev) => {
      const target = prev.campaign.eggs[eggId];
      if (!target || target.bindingDuelWon) return prev;
      return {
        ...prev,
        campaign: {
          ...prev.campaign,
          eggs: {
            ...prev.campaign.eggs,
            [eggId]: {
              ...target,
              bindingDuelWon: true,
              incubationProgress: target.incubationRequired,
            },
          },
        },
      };
    });
    return true;
  };

  const handleBuyTrackingScroll = () => {
    setProfile((prev) => {
      if (prev.coins < TRACKING_SCROLL_GOLD_PRICE) return prev;
      const eco = normalizeEconomyState(prev.economy);
      const nextBag = {
        ...eco.bag,
        [TRACKING_SCROLL_ITEM_ID]: (eco.bag[TRACKING_SCROLL_ITEM_ID] ?? 0) + 1,
      };
      return {
        ...prev,
        coins: prev.coins - TRACKING_SCROLL_GOLD_PRICE,
        economy: { ...eco, bag: nextBag },
      };
    });
  };

  const handleUseTrackingScroll = () => {
    setProfile((prev) => {
      const eco = normalizeEconomyState(prev.economy);
      const owned = eco.bag[TRACKING_SCROLL_ITEM_ID] ?? 0;
      if (owned < 1) return prev;
      const nextBag = { ...eco.bag };
      if (owned - 1 > 0) nextBag[TRACKING_SCROLL_ITEM_ID] = owned - 1;
      else delete nextBag[TRACKING_SCROLL_ITEM_ID];
      try {
        window.localStorage.setItem(
          'darkoria_tracking_scroll_until',
          String(Date.now() + TRACKING_SCROLL_DURATION_SEC * 1000)
        );
      } catch {
        // ignore storage errors
      }
      return {
        ...prev,
        economy: { ...eco, bag: nextBag },
      };
    });
  };

  const handleHatchEgg = async (eggId: DragonId): Promise<boolean> => {
    const curr = latestProfileRef.current;
    const currentEgg = curr.campaign.eggs[eggId];
    if (!currentEgg || currentEgg.status !== 'found') return false;
    const evaluation = evaluateDragonUnlock(eggId, curr, Date.now());
    const legacyReady =
      Boolean(currentEgg.hatchTimeWaived) &&
      currentEgg.incubationProgress >= currentEgg.incubationRequired;
    if (!evaluation.readyToAwaken && !legacyReady) return false;

    const claimKey = `hatch_egg:${eggId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const res = await dragonPersistenceService.hatchEgg(curr.playerId, eggId);
      const canFinishLocally = evaluation.ritualStarted && evaluation.readyToAwaken;
      if ((!res.synced || res.status !== 'server_synced') && !canFinishLocally) {
        return false;
      }

      setProfile((prev) => {
        const target = prev.campaign.eggs[eggId];
        if (!target || target.status !== 'found') return prev;
        const evalCheck = evaluateDragonUnlock(eggId, prev, Date.now());
        if (target.incubationProgress < target.incubationRequired && !evalCheck.readyToAwaken) {
          return prev;
        }

        const def = DRAGON_EGG_MAP[eggId];
        const now = res.hatchedAt ?? Date.now();
        const nextJournal = appendJournalEntryUnique(prev.campaign.journal, {
          id: `dragon_hatched_${eggId}`,
          timestamp: now,
          category: 'dragao',
          title: `Dragão Desperto: ${def.dragonName}`,
          text: `${def.dragonName} (${def.title}) nasceu do seu ovo ancestral e agora pode voar e lutar ao seu lado com ${def.signatureAbilityName}.`,
          regionId: def.regionId,
          eggId,
        });

        const nextDragons = {
          ...prev.campaign.dragons,
          [eggId]: {
            ...prev.campaign.dragons[eggId],
            unlocked: true,
            hatchedAt: now,
          },
        };
        const allFiveAwakened = VALID_DRAGON_IDS.every((id) => nextDragons[id]?.unlocked);
        const prevNarrative = normalizeNarrativeCampaignState(prev.campaign.narrative);

        return {
          ...prev,
          campaign: {
            ...prev.campaign,
            activeDragonId: prev.campaign.activeDragonId ?? eggId,
            eggs: {
              ...prev.campaign.eggs,
              [eggId]: {
                ...target,
                status: 'hatched',
                hatchedAt: now,
                isIncubating: false,
                incubationProgress: target.incubationRequired,
                persistenceStatus: res.status,
                verificationSignature: res.signature ?? target.verificationSignature,
                incubationMissions: (target.incubationMissions ?? []).map((m) => ({
                  ...m,
                  progress: m.target,
                  claimed: true,
                })),
              },
            },
            dragons: nextDragons,
            journal: nextJournal,
            narrative: allFiveAwakened
              ? { ...prevNarrative, nightmareUnlocked: true }
              : prevNarrative,
          },
        };
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleSelectActiveDragon = (dragonId: DragonId | null) => {
    setProfile((prev) => {
      if (dragonId && !prev.campaign.dragons[dragonId]?.unlocked) return prev;
      return {
        ...prev,
        campaign: {
          ...prev.campaign,
          activeDragonId: dragonId,
        },
      };
    });
  };

  const handleTrainDragon = async (dragonId: DragonId): Promise<TrainDragonResult | null> => {
    const curr = latestProfileRef.current;
    const currentDragon = curr.campaign.dragons[dragonId];
    if (!currentDragon || !currentDragon.unlocked || currentDragon.level >= MAX_DRAGON_LEVEL) {
      return null;
    }
    if (curr.campaign.elementalEssence < 20) {
      return null;
    }

    const claimKey = `train_dragon:${dragonId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return null;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const res = await dragonPersistenceService.syncDragonEvolution(
        curr.playerId,
        dragonId,
        currentDragon.level,
        currentDragon.xp,
        { consumeEssence: true }
      );
      if (!res.synced || res.status !== 'server_synced') {
        if (res.serverBalances) {
          applyServerEconomySnapshot({
            persistenceStatus: res.status,
            serverBalances: res.serverBalances,
          });
        }
        return {
          oldLevel: currentDragon.level,
          newLevel: currentDragon.level,
          fromStage: getDragonEvolutionStage(currentDragon.level).stage,
          toStage: getDragonEvolutionStage(currentDragon.level).stage,
          evolved: false,
          error:
            res.error === 'insufficient_resources'
              ? 'Essência Elemental insuficiente validada no servidor.'
              : res.error === 'dragon_max_level_reached'
                ? `Dragão já atingiu o nível máximo (${MAX_DRAGON_LEVEL}).`
                : 'Servidor acordando ou sem conexão: tente evoluir de novo em instantes.',
        };
      }

      const oldLevel = res.oldLevel ?? currentDragon.level;
      const xpGainFallback = 95 + Math.floor(currentDragon.level * 22);
      const fallbackResult = grantDragonXp(currentDragon, xpGainFallback).dragon;
      const finalLevel = res.level ?? fallbackResult.level;
      const finalXp = typeof res.xp === 'number' ? res.xp : fallbackResult.xp;
      const fromEvo = getDragonEvolutionStage(oldLevel);
      const toEvo = getDragonEvolutionStage(finalLevel);
      const evolved = fromEvo.stage !== toEvo.stage;
      const balances = res.serverBalances;

      setProfile((prev) => {
        const dragon = prev.campaign.dragons[dragonId];
        if (!dragon || !dragon.unlocked) return prev;
        const updated = {
          ...dragon,
          level: finalLevel,
          xp: finalXp,
        };

        let nextJournal = prev.campaign.journal;
        if (evolved) {
          const def = DRAGON_EGG_MAP[dragonId];
          nextJournal = appendJournalEntryUnique(prev.campaign.journal, {
            id: `dragon_evolved_${dragonId}_${toEvo.stage}`,
            timestamp: Date.now(),
            category: 'dragao',
            title: `Evolução: ${def.dragonName} (${toEvo.label})`,
            text: `${def.dragonName} alcançou o nível ${updated.level} e evoluiu para o estágio ${toEvo.label} (${toEvo.auraLabel}), ampliando sua envergadura, aura elemental e poder em combate.`,
            regionId: def.regionId,
            eggId: dragonId,
          });
        }

        return {
          ...prev,
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : Math.max(0, prev.campaign.elementalEssence - 20),
            dragons: {
              ...prev.campaign.dragons,
              [dragonId]: updated,
            },
            journal: nextJournal,
          },
        };
      });

      return {
        oldLevel,
        newLevel: finalLevel,
        fromStage: fromEvo.stage,
        toStage: toEvo.stage,
        evolved,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleTrainDragonAttribute = async (
    dragonId: DragonId,
    attribute: DragonTrainingAttribute
  ): Promise<TrainDragonResult | null> => {
    const curr = latestProfileRef.current;
    const currentDragon = curr.campaign.dragons[dragonId];
    if (!currentDragon || !currentDragon.unlocked) return null;
    const currentTraining = normalizeDragonTraining(currentDragon.training);
    const currentRank = currentTraining[attribute];
    if (currentRank >= MAX_DRAGON_TRAINING_RANK) return null;

    const cost = getDragonTrainingCost(currentRank);
    if (
      curr.campaign.elementalEssence < cost.essenceCost ||
      curr.coins < cost.coinsCost
    ) {
      return null;
    }

    const claimKey = `train_attr:${dragonId}:${attribute}`;
    if (inFlightClaimsRef.current.has(claimKey)) return null;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const nextRankAttempt = Math.min(MAX_DRAGON_TRAINING_RANK, currentRank + 1);
      const res = await dragonPersistenceService.syncDragonTraining({
        playerId: curr.playerId,
        dragonId,
        attribute,
        rank: nextRankAttempt,
        level: currentDragon.level,
        xp: currentDragon.xp,
        consumeResources: true,
      });

      if (!res.synced || res.status !== 'server_synced') {
        if (res.serverBalances) {
          applyServerEconomySnapshot({
            persistenceStatus: res.status,
            serverBalances: res.serverBalances,
          });
        }
        return {
          oldLevel: currentDragon.level,
          newLevel: currentDragon.level,
          fromStage: getDragonEvolutionStage(currentDragon.level).stage,
          toStage: getDragonEvolutionStage(currentDragon.level).stage,
          evolved: false,
          error:
            res.error === 'insufficient_resources'
              ? 'Ouro ou Essência insuficientes validados no servidor.'
              : res.error === 'max_training_rank_reached'
                ? 'Este atributo já atingiu o nível máximo.'
                : 'Servidor acordando ou sem conexão: tente treinar de novo em instantes.',
        };
      }

      const oldLevel = res.oldLevel ?? currentDragon.level;
      const fallbackDragon = grantDragonXp(currentDragon, cost.xpGain).dragon;
      const finalLevel = res.level ?? fallbackDragon.level;
      const finalXp = typeof res.xp === 'number' ? res.xp : fallbackDragon.xp;
      const finalTraining = res.training ?? {
        ...currentTraining,
        [attribute]: res.rank ?? nextRankAttempt,
      };
      const fromEvo = getDragonEvolutionStage(oldLevel);
      const toEvo = getDragonEvolutionStage(finalLevel);
      const evolved = fromEvo.stage !== toEvo.stage;
      const balances = res.serverBalances;

      setProfile((prev) => {
        const dragon = prev.campaign.dragons[dragonId];
        if (!dragon || !dragon.unlocked) return prev;
        const updatedDragon = {
          ...dragon,
          level: finalLevel,
          xp: finalXp,
          training: finalTraining,
        };

        let nextJournal = prev.campaign.journal;
        if (evolved) {
          const def = DRAGON_EGG_MAP[dragonId];
          nextJournal = appendJournalEntryUnique(prev.campaign.journal, {
            id: `dragon_evolved_${dragonId}_${toEvo.stage}`,
            timestamp: Date.now(),
            category: 'dragao',
            title: `Evolução: ${def.dragonName} (${toEvo.label})`,
            text: `${def.dragonName} alcançou o nível ${updatedDragon.level} através do treinamento e evoluiu para o estágio ${toEvo.label} (${toEvo.auraLabel}).`,
            regionId: def.regionId,
            eggId: dragonId,
          });
        }

        return {
          ...prev,
          coins: balances
            ? Math.max(0, balances.coins)
            : Math.max(0, prev.coins - cost.coinsCost),
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : Math.max(0, prev.campaign.elementalEssence - cost.essenceCost),
            dragons: {
              ...prev.campaign.dragons,
              [dragonId]: updatedDragon,
            },
            journal: nextJournal,
          },
        };
      });

      return {
        oldLevel,
        newLevel: finalLevel,
        fromStage: fromEvo.stage,
        toStage: toEvo.stage,
        evolved,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleSelectHero = (heroId: HeroId) => {
    setProfile((prev) => {
      if (!prev.unlockedHeroes.includes(heroId)) return prev;
      return { ...prev, selectedHeroId: heroId };
    });
  };

  const handleUnlockHero = async (heroId: HeroId, currency: 'coins' | 'crystals') => {
    if (profile.unlockedHeroes.includes(heroId)) return;
    const hero = HERO_MAP[heroId];
    if (currency === 'coins' && !hero.allowCoinUnlock) return;
    if (currency === 'coins' && profile.coins < hero.unlockCostCoins) return;
    if (currency === 'crystals' && profile.crystals < hero.unlockCostCrystals) return;

    const claimKey = `hero_unlock:${heroId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'hero_unlock',
        payload: { heroId, currency },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return;
      }

      setProfile((prev) => {
        if (prev.unlockedHeroes.includes(heroId)) return prev;
        const balances = apiRes.serverBalances;
        const nextUnlocked = Array.from(
          new Set([
            ...prev.unlockedHeroes,
            ...(apiRes.unlockedHeroes ?? []),
            heroId,
          ])
        );
        return {
          ...prev,
          coins: balances
            ? Math.max(0, balances.coins)
            : currency === 'coins'
              ? Math.max(0, prev.coins - hero.unlockCostCoins)
              : prev.coins,
          crystals: balances
            ? Math.max(0, balances.crystals)
            : currency === 'crystals'
              ? Math.max(0, prev.crystals - hero.unlockCostCrystals)
              : prev.crystals,
          unlockedHeroes: nextUnlocked,
          selectedHeroId: heroId,
        };
      });
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleUpgradeHero = async (heroId: HeroId) => {
    if (!profile.unlockedHeroes.includes(heroId)) return;
    const currLevel = profile.heroLevels[heroId] ?? 1;
    if (currLevel >= HERO_MAX_LEVEL) return;
    const cost = getHeroUpgradeCost(currLevel);
    if (profile.coins < cost) return;

    const claimKey = `hero_upgrade:${heroId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'hero_upgrade',
        payload: {
          heroId,
          currentLevel: currLevel,
          clientUnlockedHeroes: profile.unlockedHeroes,
        },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return;
      }

      setProfile((prev) => {
        if (!prev.unlockedHeroes.includes(heroId)) return prev;
        const prevLevel = prev.heroLevels[heroId] ?? 1;
        if (prevLevel >= HERO_MAX_LEVEL) return prev;
        const c = getHeroUpgradeCost(prevLevel);
        const balances = apiRes.serverBalances;
        const nextLevel = Math.min(HERO_MAX_LEVEL, apiRes.newLevel ?? prevLevel + 1);
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : Math.max(0, prev.coins - c),
          heroLevels: {
            ...prev.heroLevels,
            [heroId]: nextLevel,
          },
        };
      });
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleAllocateSkillNode = (heroId: HeroId, nodeId: string) => {
    setProfile((prev) => {
      if (!prev.unlockedHeroes.includes(heroId)) return prev;
      const node = HERO_SKILL_TREES[heroId].find((n) => n.id === nodeId);
      if (!node) return prev;
      const currentTree = prev.skillTrees?.[heroId] ?? {};
      const currRank = currentTree[nodeId] ?? 0;
      if (currRank >= node.maxRank) return prev;
      if (getHeroAvailableSkillPoints(prev, heroId) <= 0) return prev;
      return {
        ...prev,
        skillTrees: {
          ...prev.skillTrees,
          [heroId]: {
            ...currentTree,
            [nodeId]: currRank + 1,
          },
        },
      };
    });
  };

  const handleResetSkillTree = (heroId: HeroId) => {
    setProfile((prev) => {
      if (!prev.unlockedHeroes.includes(heroId)) return prev;
      return {
        ...prev,
        skillTrees: {
          ...prev.skillTrees,
          [heroId]: {},
        },
      };
    });
  };

  const handleSelectMap = (mapId: MapId) => {
    setProfile((prev) => ({ ...prev, selectedMapId: mapId }));
  };

  const handleSelectGameMode = (mode: PlayableArenaMode) => {
    setProfile((prev) => ({ ...prev, selectedGameMode: mode }));
  };

  const handleClaimFiveDragonsMastery = async () => {
    if (profile.campaign.fiveDragonsMasteryClaimed) return;
    const allFiveUnlocked = VALID_DRAGON_IDS.every(
      (id) => profile.campaign.eggs[id]?.status === 'hatched'
    );
    if (!allFiveUnlocked) return;

    const claimKey = 'five_dragons_mastery';
    if (inFlightClaimsRef.current.has(claimKey)) return;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'five_dragons_mastery',
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        if (apiRes.persistenceStatus === 'server_synced' && apiRes.error === 'mastery_already_claimed') {
          applyServerEconomySnapshot(apiRes);
          setProfile((prev) => ({
            ...prev,
            campaign: {
              ...prev.campaign,
              fiveDragonsMasteryClaimed: true,
              narrative: {
                ...normalizeNarrativeCampaignState(prev.campaign.narrative),
                nightmareUnlocked: true,
              },
            },
          }));
        } else {
          applyServerEconomySnapshot(apiRes);
        }
        return;
      }

      setProfile((prev) => {
        if (prev.campaign.fiveDragonsMasteryClaimed) return prev;
        const balances = apiRes.serverBalances;
        const prevNarrative = normalizeNarrativeCampaignState(prev.campaign.narrative);
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + 1500,
          crystals: balances ? Math.max(0, balances.crystals) : prev.crystals + 100,
          equippedTitleId: 'senhor_cinco_dragoes',
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : prev.campaign.elementalEssence + 120,
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : (prev.campaign.ancestralFragments ?? 0) + 15,
            fiveDragonsMasteryClaimed: true,
            narrative: {
              ...prevNarrative,
              nightmareUnlocked: true,
            },
          },
        };
      });
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    setProfile((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleEquipItem = (item: EquipmentItem, explicitSlot?: EquipmentSlot) => {
    setProfile((prev) => {
      const targetSlot =
        explicitSlot && isItemCompatibleWithSlot(item, explicitSlot)
          ? explicitSlot
          : resolveDefaultTargetSlot(item, prev.equipped);
      const nextEquipped = { ...prev.equipped };
      for (const s of EQUIPMENT_SLOT_ORDER) {
        if (nextEquipped[s] === item.instanceId) {
          nextEquipped[s] = null;
        }
      }
      nextEquipped[targetSlot] = item.instanceId;
      return {
        ...prev,
        equipped: nextEquipped,
      };
    });
  };

  const handleUnequipSlot = (slot: EquipmentSlot) => {
    setProfile((prev) => ({
      ...prev,
      equipped: {
        ...prev.equipped,
        [slot]: null,
      },
    }));
  };

  const appendMarketTx = (
    prevEco: ReturnType<typeof normalizeEconomyState>,
    tx: MarketTransaction
  ) => [tx, ...prevEco.marketHistory].slice(0, 40);

  const handleUpgradeItem = async (instanceId: string): Promise<MarketActionFeedback> => {
    const target = profile.inventory.find((i) => i.instanceId === instanceId);
    if (!target) return { ok: false, message: 'Equipamento não encontrado.' };
    if (target.level >= MAX_EQUIPMENT_LEVEL) {
      return {
        ok: false,
        message: `Equipamento já atingiu o Nível Máximo (${MAX_EQUIPMENT_LEVEL}).`,
      };
    }
    const cost = getEquipmentUpgradeCost(target);
    if (profile.coins < cost) return { ok: false, message: 'Ouro insuficiente para aprimorar.' };

    const claimKey = `equip_upgrade:${instanceId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Aprimoramento já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.upgradeEquipment({
        playerId: profile.playerId,
        instanceId: target.instanceId,
        itemName: target.name,
        rarity: target.rarity,
        currentLevel: target.level,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: aprimorar equipamentos ainda não está disponível nesta versão.'
            : apiRes.error === 'max_level_reached'
              ? `Equipamento já atingiu o Nível Máximo (${MAX_EQUIPMENT_LEVEL}).`
              : apiRes.error === 'insufficient_funds'
                ? 'Ouro insuficiente validado pelo servidor.'
                : 'Não foi possível validar o aprimoramento no servidor.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }
      const serverVerified = true;
      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const current = prev.inventory.find((i) => i.instanceId === instanceId);
        if (!current || current.level >= MAX_EQUIPMENT_LEVEL) return prev;
        const c = getEquipmentUpgradeCost(current);
        if (!balances && prev.coins < c) return prev;
        const eco = normalizeEconomyState(prev.economy);
        const nextLevel = Math.min(MAX_EQUIPMENT_LEVEL, current.level + 1);
        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'upgrade',
          itemId: current.instanceId,
          itemName: `${current.name} (Nv.${nextLevel})`,
          rarity: current.rarity,
          quantity: 1,
          currency: 'coins',
          totalAmount: apiRes.goldCost ?? c,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : Math.max(0, prev.coins - c),
          inventory: prev.inventory.map((item) =>
            item.instanceId === instanceId
              ? { ...item, level: nextLevel }
              : item
          ),
          economy: {
            ...eco,
            marketHistory: appendMarketTx(eco, tx),
          },
        };
      });

      return {
        ok: true,
        message: `${target.name} aprimorado para o Nível ${Math.min(MAX_EQUIPMENT_LEVEL, target.level + 1)}!`,
        serverVerified,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleAscendItem = async (instanceId: string) => {
    const target = profile.inventory.find((i) => i.instanceId === instanceId);
    if (!target) return;
    const cost = getEquipmentAscendCost(target);
    if (!cost || target.level < cost.requiredLevel) return;
    const frags = profile.campaign.ancestralFragments ?? 0;
    if (profile.coins < cost.coins || profile.crystals < cost.crystals || frags < cost.fragments) {
      return;
    }

    const claimKey = `equip_ascend:${instanceId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.ascendEquipment({
        playerId: profile.playerId,
        instanceId: target.instanceId,
        itemName: target.name,
        rarity: target.rarity,
        currentLevel: target.level,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return;
      }

      const serverVerified = true;
      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const current = prev.inventory.find((i) => i.instanceId === instanceId);
        if (!current) return prev;
        const c = getEquipmentAscendCost(current);
        if (!c || current.level < c.requiredLevel) return prev;
        const currFrags = prev.campaign.ancestralFragments ?? 0;
        if (!balances && (prev.coins < c.coins || prev.crystals < c.crystals || currFrags < c.fragments)) {
          return prev;
        }
        const ascended = ascendEquipmentRarity(current);
        const eco = normalizeEconomyState(prev.economy);
        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_asc_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'upgrade',
          itemId: current.instanceId,
          itemName: `${ascended.name} (Ascensão ${ascended.rarity})`,
          rarity: ascended.rarity,
          quantity: 1,
          currency: 'coins',
          totalAmount: c.coins,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : Math.max(0, prev.coins - c.coins),
          crystals: balances ? Math.max(0, balances.crystals) : Math.max(0, prev.crystals - c.crystals),
          forgedAscensionsCount: (prev.forgedAscensionsCount ?? 0) + 1,
          campaign: {
            ...prev.campaign,
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : Math.max(0, currFrags - c.fragments),
          },
          inventory: prev.inventory.map((item) =>
            item.instanceId === instanceId ? ascended : item
          ),
          economy: {
            ...eco,
            marketHistory: appendMarketTx(eco, tx),
          },
        };
      });
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleDismantleItem = async (instanceId: string) => {
    const isEquipped = getEquippedInstanceIds(profile.equipped).includes(instanceId);
    if (isEquipped) return;
    const target = profile.inventory.find((i) => i.instanceId === instanceId);
    if (!target || target.isQuestUnique) return;

    const claimKey = `equip_dismantle:${instanceId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.dismantleEquipment({
        playerId: profile.playerId,
        mode: 'single',
        items: [
          {
            instanceId: target.instanceId,
            itemName: target.name,
            rarity: target.rarity,
            level: target.level,
            enchantTier: target.enchantment?.tier ?? 0,
            isEquipped: false,
            isQuestUnique: Boolean(target.isQuestUnique),
          },
        ],
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return;
      }

      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const stillEquipped = getEquippedInstanceIds(prev.equipped).includes(instanceId);
        if (stillEquipped) return prev;
        const current = prev.inventory.find((i) => i.instanceId === instanceId);
        if (!current || current.isQuestUnique) return prev;
        const refund = apiRes.totalGoldEarned ?? getEquipmentDismantleValue(current);

        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + refund,
          inventory: prev.inventory.filter((i) => i.instanceId !== instanceId),
        };
      });
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleDismantleDuplicateLv1Items = async (): Promise<{
    count: number;
    goldEarned: number;
  }> => {
    const preview = getDismantleDuplicateLv1Candidates(profile.inventory, profile.equipped);
    if (preview.duplicates.length === 0) {
      return { count: 0, goldEarned: 0 };
    }

    const claimKey = 'equip_dismantle_bulk_lv1';
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { count: 0, goldEarned: 0 };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.dismantleEquipment({
        playerId: profile.playerId,
        mode: 'bulk_lv1',
        items: preview.duplicates.map((item) => ({
          instanceId: item.instanceId,
          itemName: item.name,
          rarity: item.rarity,
          level: item.level,
          enchantTier: item.enchantment?.tier ?? 0,
          isEquipped: false,
          isQuestUnique: Boolean(item.isQuestUnique),
        })),
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return { count: 0, goldEarned: 0 };
      }

      const serverVerified = true;
      const balances = apiRes.serverBalances;
      const confirmedIds = new Set(preview.duplicates.map((d) => d.instanceId));
      const goldEarned = apiRes.totalGoldEarned ?? preview.totalGold;

      setProfile((prev) => {
        const eco = normalizeEconomyState(prev.economy);
        const eqSet = new Set(getEquippedInstanceIds(prev.equipped));
        const removedItems = prev.inventory.filter(
          (item) => confirmedIds.has(item.instanceId) && !eqSet.has(item.instanceId) && !item.isQuestUnique
        );
        if (removedItems.length === 0 && !balances) return prev;
        const removedIdSet = new Set(removedItems.map((item) => item.instanceId));
        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_dism_dup_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'sell',
          itemId: 'bulk_duplicates_lv1',
          itemName: `Desmonte em Lote (${removedItems.length}× Duplicatas Nv.1)`,
          rarity: removedItems[0]?.rarity ?? 'comum',
          quantity: removedItems.length,
          currency: 'coins',
          totalAmount: goldEarned,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + goldEarned,
          inventory: prev.inventory.filter((item) => !removedIdSet.has(item.instanceId)),
          economy: {
            ...eco,
            marketHistory: appendMarketTx(eco, tx),
          },
        };
      });

      return {
        count: preview.duplicates.length,
        goldEarned,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleBuyMarketItem = async (
    marketItemId: string,
    quantity: number
  ): Promise<MarketActionFeedback> => {
    const item = MARKET_CATALOG_MAP[marketItemId];
    if (!item) return { ok: false, message: 'Item não encontrado no catálogo.' };
    const eco = normalizeEconomyState(profile.economy);
    if (item.unlocksRecipeId && eco.unlockedRecipes.includes(item.unlocksRecipeId)) {
      return { ok: false, message: 'Esta receita já está desbloqueada no Ferreiro Torin.' };
    }
    const qty = item.unlocksRecipeId ? 1 : Math.max(1, Math.floor(quantity));
    const boughtToday = eco.stockPurchasesToday[marketItemId] ?? 0;
    if (boughtToday + qty > item.dailyStock) {
      return { ok: false, message: 'Estoque diário insuficiente para este item.' };
    }
    if (item.kind === 'equipment' && profile.inventory.length + qty > eco.maxEquipmentSlots) {
      return { ok: false, message: 'Espaço insuficiente no inventário de equipamentos.' };
    }
    const totalCost = item.price * qty;
    if (item.currency === 'coins' && profile.coins < totalCost) {
      return { ok: false, message: 'Ouro insuficiente para concluir a compra.' };
    }
    if (item.currency === 'crystals' && profile.crystals < totalCost) {
      return { ok: false, message: 'Cristais insuficientes para concluir a compra.' };
    }

    const claimKey = `market_buy:${marketItemId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Compra já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.buyItem({
        playerId: profile.playerId,
        marketItemId,
        quantity: qty,
        currentEquipmentCount: profile.inventory.length,
        maxEquipmentSlots: eco.maxEquipmentSlots,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: comprar na Loja ainda não está disponível nesta versão.'
            : apiRes.error === 'insufficient_funds'
              ? 'Saldo insuficiente validado pelo servidor.'
              : apiRes.error === 'duplicate_transaction'
                ? 'Transação duplicada bloqueada.'
                : 'Não foi possível concluir a compra no servidor.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }

      const serverVerified = true;
      const balances = apiRes.serverBalances;
      let createdEquipment: EquipmentItem | undefined;

      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        if (!balances && item.currency === 'coins' && prev.coins < totalCost) return prev;
        if (!balances && item.currency === 'crystals' && prev.crystals < totalCost) return prev;

        const nextInventory = [...prev.inventory];
        const nextBag = { ...prevEco.bag };
        const nextUnlocked = [...prevEco.unlockedRecipes];
        let nextEssence = prev.campaign.elementalEssence;
        let nextFragments = prev.campaign.ancestralFragments ?? 0;

        if (item.kind === 'equipment' && item.equipmentTemplateId) {
          const tpl = EQUIPMENT_TEMPLATE_MAP[item.equipmentTemplateId];
          if (tpl) {
            for (let i = 0; i < qty; i++) {
              const inst = instantiateEquipment(tpl, 1);
              if (!createdEquipment) createdEquipment = inst;
              nextInventory.unshift(inst);
            }
          }
        } else if (item.essenceGrant) {
          nextEssence += item.essenceGrant * qty;
        } else if (item.fragmentGrant) {
          nextFragments += item.fragmentGrant * qty;
        } else if (item.unlocksRecipeId) {
          if (!nextUnlocked.includes(item.unlocksRecipeId)) {
            nextUnlocked.push(item.unlocksRecipeId);
          }
        } else {
          nextBag[item.id] = Math.min(999, (nextBag[item.id] ?? 0) + qty);
        }

        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'buy',
          itemId: item.id,
          itemName: item.name,
          rarity: item.rarity,
          quantity: qty,
          currency: item.currency,
          totalAmount: totalCost,
          serverVerified,
        };

        return {
          ...prev,
          coins: balances
            ? Math.max(0, balances.coins)
            : item.currency === 'coins'
              ? Math.max(0, prev.coins - totalCost)
              : prev.coins,
          crystals: balances
            ? Math.max(0, balances.crystals)
            : item.currency === 'crystals'
              ? Math.max(0, prev.crystals - totalCost)
              : prev.crystals,
          inventory: nextInventory,
          campaign: {
            ...prev.campaign,
            elementalEssence: balances ? Math.max(0, balances.essences) : nextEssence,
            ancestralFragments: balances ? Math.max(0, balances.fragments) : nextFragments,
          },
          economy: {
            ...prevEco,
            bag: nextBag,
            unlockedRecipes: nextUnlocked,
            stockPurchasesToday: {
              ...prevEco.stockPurchasesToday,
              [marketItemId]: (prevEco.stockPurchasesToday[marketItemId] ?? 0) + qty,
            },
            marketHistory: appendMarketTx(prevEco, tx),
          },
        };
      });

      return {
        ok: true,
        message: item.unlocksRecipeId
          ? `Receita desbloqueada no Ferreiro Torin: ${item.name}!`
          : `Compra concluída: ${qty}× ${item.name}!`,
        serverVerified,
        grantedEquipment: createdEquipment,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleSellEquipment = async (instanceId: string): Promise<MarketActionFeedback> => {
    const isEquipped = getEquippedInstanceIds(profile.equipped).includes(instanceId);
    if (isEquipped) {
      return { ok: false, message: 'Desequipe este item antes de vendê-lo.' };
    }
    const target = profile.inventory.find((i) => i.instanceId === instanceId);
    if (!target) return { ok: false, message: 'Equipamento não encontrado.' };
    if (target.isQuestUnique) {
      return { ok: false, message: 'Itens únicos de missão não podem ser vendidos.' };
    }

    const claimKey = `market_sell_eq:${instanceId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Venda já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const sellCoins = getEquipmentSellValue(target);
      const apiRes = await economyApiService.sellItem({
        playerId: profile.playerId,
        kind: 'equipment',
        itemId: target.instanceId,
        itemName: target.name,
        rarity: target.rarity,
        level: target.level,
        enchantTier: target.enchantment?.tier ?? 0,
        quantity: 1,
        isEquipped: false,
        isQuestUnique: Boolean(target.isQuestUnique),
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: vender itens ainda não está disponível nesta versão.'
            : 'Venda bloqueada pelo servidor.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }

      const serverVerified = true;
      const balances = apiRes.serverBalances;
      const buybackId = apiRes.buybackId ?? `bb_${Date.now()}`;

      setProfile((prev) => {
        const stillEq = getEquippedInstanceIds(prev.equipped).includes(instanceId);
        if (stillEq) return prev;
        const found = prev.inventory.find((i) => i.instanceId === instanceId);
        if (!found || found.isQuestUnique) return prev;

        const prevEco = normalizeEconomyState(prev.economy);
        const credited = apiRes.totalEarnedCoins ?? sellCoins;
        const entry: BuybackEntry = {
          id: buybackId,
          soldAt: Date.now(),
          kind: 'equipment',
          itemName: found.name,
          rarity: found.rarity,
          quantity: 1,
          buybackPriceCoins: credited,
          equipmentSnapshot: found,
        };
        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'sell',
          itemId: found.instanceId,
          itemName: found.name,
          rarity: found.rarity,
          quantity: 1,
          currency: 'coins',
          totalAmount: credited,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + credited,
          inventory: prev.inventory.filter((i) => i.instanceId !== instanceId),
          economy: {
            ...prevEco,
            buybackBuffer: [entry, ...prevEco.buybackBuffer].slice(0, 12),
            marketHistory: appendMarketTx(prevEco, tx),
          },
        };
      });

      return {
        ok: true,
        message: `Vendido: ${target.name} por +${(apiRes.totalEarnedCoins ?? sellCoins).toLocaleString('pt-BR')} Ouro!`,
        serverVerified,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleSellBagItem = async (
    bagItemId: string,
    quantity: number
  ): Promise<MarketActionFeedback> => {
    const def = MARKET_CATALOG_MAP[bagItemId];
    if (!def || def.cannotSell) {
      return { ok: false, message: 'Este item não pode ser vendido.' };
    }
    const eco = normalizeEconomyState(profile.economy);
    const owned = eco.bag[bagItemId] ?? 0;
    const qty = Math.max(1, Math.min(owned, Math.floor(quantity)));
    if (owned < qty) {
      return { ok: false, message: 'Quantidade insuficiente na mochila.' };
    }

    const claimKey = `market_sell_bag:${bagItemId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Venda já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const totalEarned = def.sellPriceCoins * qty;
      const apiRes = await economyApiService.sellItem({
        playerId: profile.playerId,
        kind: 'bag',
        itemId: bagItemId,
        itemName: def.name,
        rarity: def.rarity,
        quantity: qty,
        isQuestUnique: Boolean(def.cannotSell),
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: vender itens ainda não está disponível nesta versão.'
            : 'Venda bloqueada pelo servidor.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }

      const serverVerified = true;
      const balances = apiRes.serverBalances;
      const buybackId = apiRes.buybackId ?? `bb_${Date.now()}`;

      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        const curr = prevEco.bag[bagItemId] ?? 0;
        if (curr < qty) return prev;
        const nextBag = { ...prevEco.bag };
        const rem = curr - qty;
        if (rem > 0) nextBag[bagItemId] = rem;
        else delete nextBag[bagItemId];
        const credited = apiRes.totalEarnedCoins ?? totalEarned;

        const entry: BuybackEntry = {
          id: buybackId,
          soldAt: Date.now(),
          kind: 'bag',
          itemName: def.name,
          rarity: def.rarity,
          quantity: qty,
          buybackPriceCoins: credited,
          bagItemId,
        };
        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'sell',
          itemId: bagItemId,
          itemName: def.name,
          rarity: def.rarity,
          quantity: qty,
          currency: 'coins',
          totalAmount: credited,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + credited,
          economy: {
            ...prevEco,
            bag: nextBag,
            buybackBuffer: [entry, ...prevEco.buybackBuffer].slice(0, 12),
            marketHistory: appendMarketTx(prevEco, tx),
          },
        };
      });

      return {
        ok: true,
        message: `Vendido: ${qty}× ${def.name} por +${(apiRes.totalEarnedCoins ?? totalEarned).toLocaleString('pt-BR')} Ouro!`,
        serverVerified,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleBuybackItem = async (buybackId: string): Promise<MarketActionFeedback> => {
    const eco = normalizeEconomyState(profile.economy);
    const entry = eco.buybackBuffer.find((b) => b.id === buybackId);
    if (!entry) return { ok: false, message: 'Item de recompra não encontrado.' };
    if (profile.coins < entry.buybackPriceCoins) {
      return { ok: false, message: 'Ouro insuficiente para recomprar este item.' };
    }
    if (entry.kind === 'equipment' && profile.inventory.length >= eco.maxEquipmentSlots) {
      return { ok: false, message: 'Inventário cheio para recomprar este equipamento.' };
    }

    const claimKey = `market_buyback:${buybackId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Recompra já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.buybackItem({
        playerId: profile.playerId,
        buybackId: entry.id,
        buybackPriceCoins: entry.buybackPriceCoins,
        itemName: entry.itemName,
        rarity: entry.rarity,
        quantity: entry.quantity,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: recomprar itens ainda não está disponível nesta versão.'
            : apiRes.error === 'insufficient_funds'
              ? 'Ouro insuficiente validado pelo servidor.'
              : 'Não foi possível concluir a recompra no servidor.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }

      const serverVerified = true;
      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        const found = prevEco.buybackBuffer.find((b) => b.id === buybackId);
        if (!found || (!balances && prev.coins < found.buybackPriceCoins)) return prev;

        const nextInventory = [...prev.inventory];
        const nextBag = { ...prevEco.bag };
        if (found.kind === 'equipment' && found.equipmentSnapshot) {
          nextInventory.unshift(found.equipmentSnapshot);
        } else if (found.kind === 'bag' && found.bagItemId) {
          nextBag[found.bagItemId] = Math.min(
            999,
            (nextBag[found.bagItemId] ?? 0) + found.quantity
          );
        }

        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'buyback',
          itemId: found.id,
          itemName: found.itemName,
          rarity: found.rarity,
          quantity: found.quantity,
          currency: 'coins',
          totalAmount: found.buybackPriceCoins,
          serverVerified,
        };

        return {
          ...prev,
          coins: balances
            ? Math.max(0, balances.coins)
            : Math.max(0, prev.coins - found.buybackPriceCoins),
          inventory: nextInventory,
          economy: {
            ...prevEco,
            bag: nextBag,
            buybackBuffer: prevEco.buybackBuffer.filter((b) => b.id !== buybackId),
            marketHistory: appendMarketTx(prevEco, tx),
          },
        };
      });

      return {
        ok: true,
        message: `Recompra concluída: ${entry.itemName} devolvido ao seu inventário!`,
        serverVerified,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleCraftRecipe = async (recipeId: string): Promise<MarketActionFeedback> => {
    const recipe = BLACKSMITH_RECIPE_MAP[recipeId];
    if (!recipe) return { ok: false, message: 'Receita não encontrada.' };
    const tpl = EQUIPMENT_TEMPLATE_MAP[recipe.outputTemplateId];
    if (!tpl) return { ok: false, message: 'Equipamento da receita não encontrado.' };

    const eco = normalizeEconomyState(profile.economy);
    if (recipe.requiresUnlock && !eco.unlockedRecipes.includes(recipeId)) {
      return { ok: false, message: 'Receita bloqueada. Obtenha o Pergaminho em Itens Especiais.' };
    }
    if (profile.inventory.length >= eco.maxEquipmentSlots) {
      return { ok: false, message: 'Inventário de equipamentos cheio.' };
    }
    if (
      profile.coins < recipe.goldCost ||
      profile.campaign.elementalEssence < recipe.essenceCost ||
      (profile.campaign.ancestralFragments ?? 0) < recipe.fragmentCost ||
      !recipe.materials.every((m) => (eco.bag[m.itemId] ?? 0) >= m.qty)
    ) {
      return { ok: false, message: 'Recursos ou materiais insuficientes para esta forja.' };
    }

    const claimKey = `forge_craft:${recipeId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Forja já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.craftRecipe({
        playerId: profile.playerId,
        recipeId,
        unlockedRecipes: eco.unlockedRecipes,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: forjar equipamentos ainda não está disponível nesta versão.'
            : apiRes.error === 'recipe_locked'
              ? 'Receita bloqueada no servidor.'
              : 'Não foi possível validar a forja no servidor.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }
      const serverVerified = true;
      const balances = apiRes.serverBalances;
      const crafted = instantiateEquipment(tpl, 1);

      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        if (
          !balances &&
          (prev.coins < recipe.goldCost ||
            prev.campaign.elementalEssence < recipe.essenceCost ||
            (prev.campaign.ancestralFragments ?? 0) < recipe.fragmentCost ||
            !recipe.materials.every((m) => (prevEco.bag[m.itemId] ?? 0) >= m.qty))
        ) {
          return prev;
        }
        const nextBag = { ...prevEco.bag };
        for (const m of recipe.materials) {
          const rem = (nextBag[m.itemId] ?? 0) - m.qty;
          if (rem > 0) nextBag[m.itemId] = rem;
          else delete nextBag[m.itemId];
        }
        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'craft',
          itemId: recipe.id,
          itemName: crafted.name,
          rarity: crafted.rarity,
          quantity: 1,
          currency: 'coins',
          totalAmount: recipe.goldCost,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : Math.max(0, prev.coins - recipe.goldCost),
          inventory: [crafted, ...prev.inventory],
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : Math.max(0, prev.campaign.elementalEssence - recipe.essenceCost),
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : Math.max(0, (prev.campaign.ancestralFragments ?? 0) - recipe.fragmentCost),
          },
          economy: {
            ...prevEco,
            bag: nextBag,
            marketHistory: appendMarketTx(prevEco, tx),
          },
        };
      });

      return {
        ok: true,
        message: `Forja concluída! ${crafted.name} adicionado ao seu inventário.`,
        serverVerified,
        grantedEquipment: crafted,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleCombineMaterials = async (combinationId: string): Promise<MarketActionFeedback> => {
    const comb = MATERIAL_COMBINATIONS.find((c) => c.id === combinationId);
    if (!comb) return { ok: false, message: 'Combinação não encontrada.' };
    const eco = normalizeEconomyState(profile.economy);
    if (
      profile.coins < comb.goldCost ||
      !comb.inputs.every((i) => (eco.bag[i.itemId] ?? 0) >= i.qty)
    ) {
      return { ok: false, message: 'Materiais ou ouro insuficientes para combinar.' };
    }

    const claimKey = `forge_combine:${combinationId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Combinação já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.combineMaterials({
        playerId: profile.playerId,
        combinationId,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: combinar materiais ainda não está disponível nesta versão.'
            : 'Não foi possível validar a combinação na Forja de Torin.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }
      const serverVerified = true;
      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        if (
          !balances &&
          (prev.coins < comb.goldCost ||
            !comb.inputs.every((i) => (prevEco.bag[i.itemId] ?? 0) >= i.qty))
        ) {
          return prev;
        }
        const nextBag = { ...prevEco.bag };
        for (const inp of comb.inputs) {
          const rem = (nextBag[inp.itemId] ?? 0) - inp.qty;
          if (rem > 0) nextBag[inp.itemId] = rem;
          else delete nextBag[inp.itemId];
        }
        if (comb.outputBagItemId) {
          nextBag[comb.outputBagItemId] = Math.min(
            999,
            (nextBag[comb.outputBagItemId] ?? 0) + comb.outputQty
          );
        }
        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'combine',
          itemId: comb.id,
          itemName: comb.name,
          rarity: 'epico',
          quantity: comb.outputQty,
          currency: 'coins',
          totalAmount: comb.goldCost,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : Math.max(0, prev.coins - comb.goldCost),
          campaign: {
            ...prev.campaign,
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : (prev.campaign.ancestralFragments ?? 0) + (comb.outputFragmentGrant ?? 0),
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : prev.campaign.elementalEssence + (comb.outputEssenceGrant ?? 0),
          },
          economy: {
            ...prevEco,
            bag: nextBag,
            marketHistory: appendMarketTx(prevEco, tx),
          },
        };
      });

      return {
        ok: true,
        message: `${comb.name} concluída com sucesso na Forja de Torin!`,
        serverVerified,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleEnchantEquipment = async (
    instanceId: string,
    element: EnchantmentElement
  ): Promise<MarketActionFeedback> => {
    const target = profile.inventory.find((i) => i.instanceId === instanceId);
    if (!target) return { ok: false, message: 'Equipamento não encontrado.' };
    const opt = ENCHANTMENT_MAP[element];
    const sameEl = target.enchantment?.element === element;
    const currTier = sameEl ? target.enchantment!.tier : 0;
    if (currTier >= 5) {
      return { ok: false, message: 'Este equipamento já atingiu o grau máximo (+5).' };
    }
    const nextTier = currTier + 1;
    const goldCost = Math.round(opt.baseGoldCost * (1 + currTier * 0.45));
    const essenceCost = Math.round(opt.essenceCost * (1 + currTier * 0.35));
    const eco = normalizeEconomyState(profile.economy);
    if (
      profile.coins < goldCost ||
      profile.campaign.elementalEssence < essenceCost ||
      (eco.bag['spc_enchant_stone'] ?? 0) < opt.stoneCost
    ) {
      return {
        ok: false,
        message: 'Recursos insuficientes (Ouro, Essência ou Pedra de Encantamento).',
      };
    }

    const claimKey = `forge_enchant:${instanceId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Encantamento já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.enchantEquipment({
        playerId: profile.playerId,
        instanceId: target.instanceId,
        itemName: target.name,
        rarity: target.rarity,
        element,
        currentTier: currTier,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: encantar equipamentos ainda não está disponível nesta versão.'
            : 'Não foi possível validar o encantamento no servidor.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }
      const serverVerified = true;
      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        const stones = prevEco.bag['spc_enchant_stone'] ?? 0;
        if (
          !balances &&
          (prev.coins < goldCost ||
            prev.campaign.elementalEssence < essenceCost ||
            stones < opt.stoneCost)
        ) {
          return prev;
        }
        const nextBag = { ...prevEco.bag };
        const rem = stones - opt.stoneCost;
        if (rem > 0) nextBag['spc_enchant_stone'] = rem;
        else delete nextBag['spc_enchant_stone'];

        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'enchant',
          itemId: target.instanceId,
          itemName: `${target.name} · ${opt.label} +${nextTier}`,
          rarity: target.rarity,
          quantity: 1,
          currency: 'coins',
          totalAmount: apiRes.goldCost ?? goldCost,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : Math.max(0, prev.coins - goldCost),
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : Math.max(0, prev.campaign.elementalEssence - essenceCost),
          },
          inventory: prev.inventory.map((item) =>
            item.instanceId === instanceId
              ? {
                  ...item,
                  enchantment: {
                    element,
                    tier: nextTier,
                    label: opt.label,
                    bonusPct: +(opt.bonusPerTierPct * nextTier).toFixed(3),
                  },
                }
              : item
          ),
          economy: {
            ...prevEco,
            bag: nextBag,
            marketHistory: appendMarketTx(prevEco, tx),
          },
        };
      });

      return {
        ok: true,
        message: `${target.name} encantado com ${opt.label} +${nextTier}!`,
        serverVerified,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimDailyReward = async (): Promise<MarketActionFeedback> => {
    const eco = normalizeEconomyState(profile.economy);
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (eco.lastDailyRewardDate === today) {
      return { ok: false, message: 'A recompensa diária de hoje já foi resgatada.' };
    }

    const claimKey = 'daily_reward_claim';
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Resgate diário já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimDailyReward({ playerId: profile.playerId });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: resgatar a recompensa diária ainda não está disponível nesta versão.'
            : 'Recompensa diária já resgatada hoje no servidor.',
          serverVerified: apiRes.persistenceStatus === 'server_synced',
        };
      }

      const serverVerified = true;
      const balances = apiRes.serverBalances;
      const nextDay = apiRes.day ?? (eco.dailyRewardStreak % DAILY_REWARD_SCHEDULE.length) + 1;
      const reward = DAILY_REWARD_SCHEDULE[nextDay - 1] ?? DAILY_REWARD_SCHEDULE[0];

      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        if (prevEco.lastDailyRewardDate === today) return prev;
        const nextBag = { ...prevEco.bag };
        if (reward.bonusBagItemId && reward.bonusBagQty) {
          nextBag[reward.bonusBagItemId] = Math.min(
            999,
            (nextBag[reward.bonusBagItemId] ?? 0) + reward.bonusBagQty
          );
        }
        const tx: MarketTransaction = {
          id: apiRes.txId ?? `tx_${Date.now()}`,
          timestamp: Date.now(),
          kind: 'daily',
          itemId: `daily_day_${nextDay}`,
          itemName: reward.label,
          rarity: nextDay === 7 ? 'lendario' : 'raro',
          quantity: 1,
          currency: 'coins',
          totalAmount: reward.coins,
          serverVerified,
        };
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + reward.coins,
          crystals: balances ? Math.max(0, balances.crystals) : prev.crystals + reward.crystals,
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : prev.campaign.elementalEssence + reward.essences,
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : (prev.campaign.ancestralFragments ?? 0) + reward.fragments,
          },
          economy: {
            ...prevEco,
            bag: nextBag,
            lastDailyRewardDate: today,
            dailyRewardStreak: nextDay,
            marketHistory: appendMarketTx(prevEco, tx),
          },
        };
      });

      return {
        ok: true,
        message: `${reward.label} resgatada! +${reward.coins} Ouro, +${reward.crystals} Cristais e +${reward.essences} Essências.`,
        serverVerified,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleUseBagItem = async (
    bagItemId: string
  ): Promise<{ ok: boolean; message: string }> => {
    const def = MARKET_CATALOG_MAP[bagItemId];
    if (!def) return { ok: false, message: 'Item não encontrado.' };
    const eco = normalizeEconomyState(profile.economy);
    const owned = eco.bag[bagItemId] ?? 0;
    if (owned <= 0) return { ok: false, message: 'Você não possui este item na mochila.' };

    if (def.kind === 'recipe' && def.unlocksRecipeId) {
      if (eco.unlockedRecipes.includes(def.unlocksRecipeId)) {
        return { ok: false, message: 'Esta receita já está desbloqueada no Ferreiro.' };
      }
    }

    const incubatingEggId = VALID_DRAGON_IDS.find(
      (id) => profile.campaign.eggs[id].status === 'found' && profile.campaign.eggs[id].isIncubating
    );
    const activeDragonId = profile.campaign.activeDragonId;

    if (def.incubationEnergyGain || def.dragonXpGain) {
      const canInfuse = Boolean(def.incubationEnergyGain && incubatingEggId);
      const canFeedDragon = Boolean(
        def.dragonXpGain && activeDragonId && profile.campaign.dragons[activeDragonId]?.unlocked
      );
      if (!canInfuse && !canFeedDragon) {
        return {
          ok: false,
          message: 'Ative um Dragão Companheiro ou inicie uma Incubação antes de usar este item.',
        };
      }
    }

    const isConsumableInBag =
      (def.kind === 'recipe' && Boolean(def.unlocksRecipeId)) ||
      def.kind === 'potion' ||
      Boolean(def.incubationEnergyGain || def.dragonXpGain) ||
      Boolean(def.essenceGrant || def.fragmentGrant) ||
      bagItemId === 'spc_dungeon_key';

    if (!isConsumableInBag) {
      return { ok: false, message: 'Use este material diretamente na Forja do Ferreiro Torin.' };
    }

    const claimKey = `use_bag:${bagItemId}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Uso do item já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.useBagItem({
        playerId: profile.playerId,
        bagItemId,
        currentEquipmentCount: profile.inventory.length,
        maxEquipmentSlots: eco.maxEquipmentSlots,
        activeEggId: incubatingEggId ?? null,
        activeDragonId: activeDragonId ?? null,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: usar itens da mochila ainda não está disponível nesta versão.'
            : apiRes.error === 'recipe_already_unlocked'
              ? 'Esta receita já está desbloqueada no Ferreiro.'
              : apiRes.error === 'no_active_egg_or_dragon'
                ? 'Ative um Dragão Companheiro ou inicie uma Incubação antes de usar este item.'
                : 'Não foi possível usar este item no servidor.',
        };
      }

      const balances = apiRes.serverBalances;
      const serverBag = apiRes.bag;
      const serverUnlocked = apiRes.unlockedRecipes;

      const decrementBag = (prevBag: Record<string, number>) => {
        if (serverBag) return { ...serverBag };
        const nextBag = { ...prevBag };
        const rem = (nextBag[bagItemId] ?? 0) - 1;
        if (rem > 0) nextBag[bagItemId] = rem;
        else delete nextBag[bagItemId];
        return nextBag;
      };

      if (def.kind === 'recipe' && def.unlocksRecipeId) {
        setProfile((prev) => {
          const prevEco = normalizeEconomyState(prev.economy);
          return {
            ...prev,
            economy: {
              ...prevEco,
              bag: decrementBag(prevEco.bag),
              unlockedRecipes: serverUnlocked
                ? [...serverUnlocked]
                : Array.from(new Set([...prevEco.unlockedRecipes, def.unlocksRecipeId!])),
            },
          };
        });
        return { ok: true, message: `Receita aprendida: ${def.name}! Visite o Ferreiro Torin.` };
      }

      if (def.kind === 'potion') {
        setProfile((prev) => {
          const prevEco = normalizeEconomyState(prev.economy);
          const nextBuffs = { ...prevEco.activePotionBuffs };
          if (bagItemId === 'pot_legendary_phoenix') {
            nextBuffs.strength = (nextBuffs.strength ?? 0) + 2;
            nextBuffs.speed = (nextBuffs.speed ?? 0) + 2;
            nextBuffs.resistance = (nextBuffs.resistance ?? 0) + 2;
            nextBuffs.mana = (nextBuffs.mana ?? 0) + 2;
          } else if (bagItemId === 'pot_rare_crimson_elixir') {
            nextBuffs.strength = (nextBuffs.strength ?? 0) + 1;
            nextBuffs.resistance = (nextBuffs.resistance ?? 0) + 1;
          } else if (def.potionBuff) {
            nextBuffs[def.potionBuff] = (nextBuffs[def.potionBuff] ?? 0) + 1;
          }
          return {
            ...prev,
            economy: {
              ...prevEco,
              bag: decrementBag(prevEco.bag),
              activePotionBuffs: nextBuffs,
            },
          };
        });
        return {
          ok: true,
          message: `${def.name} ativada! Bônus aplicado aos atributos do herói para a próxima batalha.`,
        };
      }

      if (def.incubationEnergyGain && incubatingEggId) {
        setProfile((prev) => {
          const prevEco = normalizeEconomyState(prev.economy);
          const egg = prev.campaign.eggs[incubatingEggId];
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              eggs: {
                ...prev.campaign.eggs,
                [incubatingEggId]: {
                  ...egg,
                  incubationProgress: Math.min(
                    egg.incubationRequired,
                    egg.incubationProgress + def.incubationEnergyGain!
                  ),
                },
              },
            },
            economy: { ...prevEco, bag: decrementBag(prevEco.bag) },
          };
        });
        return {
          ok: true,
          message: `+${def.incubationEnergyGain} Energia Elemental infundida no ovo em incubação!`,
        };
      }

      if (def.dragonXpGain && activeDragonId && profile.campaign.dragons[activeDragonId]?.unlocked) {
        setProfile((prev) => {
          const prevEco = normalizeEconomyState(prev.economy);
          const prevDragon = prev.campaign.dragons[activeDragonId];
          const { dragon } = grantDragonXp(prevDragon, def.dragonXpGain!);
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              dragons: {
                ...prev.campaign.dragons,
                [activeDragonId]: dragon,
              },
            },
            economy: { ...prevEco, bag: decrementBag(prevEco.bag) },
          };
        });
        return {
          ok: true,
          message: `${DRAGON_EGG_MAP[activeDragonId].dragonName} recebeu +${def.dragonXpGain} XP!`,
        };
      }

      if (def.essenceGrant || def.fragmentGrant) {
        setProfile((prev) => {
          const prevEco = normalizeEconomyState(prev.economy);
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              elementalEssence: balances
                ? Math.max(0, balances.essences)
                : prev.campaign.elementalEssence + (def.essenceGrant ?? 0),
              ancestralFragments: balances
                ? Math.max(0, balances.fragments)
                : (prev.campaign.ancestralFragments ?? 0) + (def.fragmentGrant ?? 0),
            },
            economy: { ...prevEco, bag: decrementBag(prevEco.bag) },
          };
        });
        return { ok: true, message: `${def.name} absorvido ao seu estoque global!` };
      }

      if (bagItemId === 'spc_dungeon_key') {
        const bonusItem = apiRes.rolledItem ?? null;
        setProfile((prev) => {
          const prevEco = normalizeEconomyState(prev.economy);
          const withSkins = apiRes.skins
            ? { ...prev, skins: mergeSkinCollections(prev.skins, apiRes.skins) }
            : prev;
          return {
            ...withSkins,
            coins: balances ? Math.max(0, balances.coins) : prev.coins + 160,
            inventory: bonusItem ? [bonusItem, ...prev.inventory] : prev.inventory,
            campaign: {
              ...prev.campaign,
              elementalEssence: balances
                ? Math.max(0, balances.essences)
                : prev.campaign.elementalEssence + 20,
              ancestralFragments: balances
                ? Math.max(0, balances.fragments)
                : (prev.campaign.ancestralFragments ?? 0) + (bonusItem ? 0 : 2),
            },
            economy: { ...prevEco, bag: decrementBag(prevEco.bag) },
          };
        });
        const bonusText = apiRes.chestBonus
          ? ` Prêmio do baú: ${describeChestBonus(apiRes.chestBonus)}.`
          : '';
        return {
          ok: true,
          message:
            (bonusItem
              ? `Cofre Sombrio aberto! +160 Ouro, +20 Essências e ${bonusItem.name}!`
              : 'Cofre Sombrio aberto! +160 Ouro, +20 Essências e +2 Fragmentos Ancestrais!') +
            bonusText,
        };
      }

      return { ok: false, message: 'Use este material diretamente na Forja do Ferreiro Torin.' };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleBuyChest = async (
    tier: 'hunter' | 'arcane'
  ): Promise<{ item: EquipmentItem; bonus?: ChestBonusReward } | null> => {
    const eco = normalizeEconomyState(profile.economy);
    if (profile.inventory.length >= eco.maxEquipmentSlots) return null;
    if (tier === 'hunter' && profile.coins < 220) return null;
    if (tier === 'arcane' && profile.crystals < 30) return null;

    const claimKey = `open_chest:${tier}`;
    if (inFlightClaimsRef.current.has(claimKey)) return null;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.openChest({
        playerId: profile.playerId,
        tier,
        currentEquipmentCount: profile.inventory.length,
        maxEquipmentSlots: eco.maxEquipmentSlots,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced' || !apiRes.rolledItem) {
        applyServerEconomySnapshot(apiRes);
        return null;
      }

      const balances = apiRes.serverBalances;
      const newItem = apiRes.rolledItem;

      setProfile((prev) => {
        if (!balances && tier === 'hunter' && prev.coins < 220) return prev;
        if (!balances && tier === 'arcane' && prev.crystals < 30) return prev;
        const withSkins = apiRes.skins
          ? { ...prev, skins: mergeSkinCollections(prev.skins, apiRes.skins) }
          : prev;
        return {
          ...withSkins,
          coins: balances
            ? Math.max(0, balances.coins)
            : tier === 'hunter'
              ? prev.coins - 220
              : prev.coins,
          crystals: balances
            ? Math.max(0, balances.crystals)
            : tier === 'arcane'
              ? prev.crystals - 30
              : prev.crystals,
          inventory: [newItem, ...prev.inventory],
        };
      });
      return { item: newItem, bonus: apiRes.chestBonus };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleExchangeCrystalsForCoins = async (
    crystalsCost: number,
    coinsGain: number
  ): Promise<boolean> => {
    if (crystalsCost !== 10 && crystalsCost !== 25) return false;
    if (profile.crystals < crystalsCost) return false;

    const claimKey = `exchange_crystals:${crystalsCost}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.exchangeCrystals({
        playerId: profile.playerId,
        crystalsCost,
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return false;
      }

      const balances = apiRes.serverBalances;
      const gain = apiRes.coinsGained ?? coinsGain;

      setProfile((prev) => {
        if (!balances && prev.crystals < crystalsCost) return prev;
        return {
          ...prev,
          crystals: balances ? Math.max(0, balances.crystals) : prev.crystals - crystalsCost,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + gain,
        };
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimMission = async (missionId: string): Promise<boolean> => {
    const mission = profile.missions.find((entry) => entry.id === missionId);
    if (!mission || mission.claimed || mission.progress < mission.target) return false;
    const claimKey = `mission_daily:${missionId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'mission_daily',
        payload: { missionId },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return false;
      }
      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const m = prev.missions.find((entry) => entry.id === missionId);
        if (!m || m.claimed || m.progress < m.target) return prev;
        const xpRes = grantAccountXp(prev, m.rewardAccountXp);
        const updated = {
          ...prev,
          accountLevel: xpRes.accountLevel,
          accountXp: xpRes.accountXp,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + m.rewardCoins,
          crystals: balances ? Math.max(0, balances.crystals) : prev.crystals + m.rewardCrystals,
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : prev.campaign.elementalEssence + (m.rewardEssence ?? 0),
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : (prev.campaign.ancestralFragments ?? 0) + (m.rewardFragments ?? 0),
          },
          missions: prev.missions.map((entry) =>
            entry.id === missionId ? { ...entry, claimed: true } : entry
          ),
        };
        return grantProfileBattlePassXp(updated, 65);
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimWeeklyMission = async (missionId: string): Promise<boolean> => {
    const weeklyList = profile.weeklyMissions ?? [];
    const mission = weeklyList.find((entry) => entry.id === missionId);
    if (!mission || mission.claimed || mission.progress < mission.target) return false;
    const claimKey = `mission_weekly:${missionId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'mission_weekly',
        payload: { missionId },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return false;
      }
      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const list = prev.weeklyMissions ?? [];
        const m = list.find((entry) => entry.id === missionId);
        if (!m || m.claimed || m.progress < m.target) return prev;
        const xpRes = grantAccountXp(prev, m.rewardAccountXp);
        const updated = {
          ...prev,
          accountLevel: xpRes.accountLevel,
          accountXp: xpRes.accountXp,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + m.rewardCoins,
          crystals: balances ? Math.max(0, balances.crystals) : prev.crystals + m.rewardCrystals,
          campaign: {
            ...prev.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : prev.campaign.elementalEssence + (m.rewardEssence ?? 0),
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : (prev.campaign.ancestralFragments ?? 0) + (m.rewardFragments ?? 0),
          },
          weeklyMissions: list.map((entry) =>
            entry.id === missionId ? { ...entry, claimed: true } : entry
          ),
        };
        return grantProfileBattlePassXp(updated, 140);
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimDailyObjectiveMilestone = async (
    milestone: DailyObjectiveMilestone
  ): Promise<boolean> => {
    const objective = buildDailyObjective(profile);
    if (!objective.claimableMilestones.includes(milestone)) return false;
    const claimKey = `daily_objective:${objective.date}:${milestone}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'daily_objective_milestone',
        payload: { milestone, date: objective.date, points: objective.points },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return false;
      }
      applyServerEconomySnapshot(apiRes);
      setProfile((prev) => markDailyMilestoneClaimed(prev, milestone));
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimDragonChest = async (): Promise<boolean> => {
    const objective = buildDailyObjective(profile);
    if (objective.chest.hoursAccumulated < 1) return false;
    const claimKey = 'dragon_chest';
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'dragon_chest',
        payload: { accountLevel: profile.accountLevel },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return false;
      }
      applyServerEconomySnapshot(apiRes);
      setProfile((prev) => {
        const marked = markDragonChestClaimed(prev);
        return apiRes.skins
          ? { ...marked, skins: mergeSkinCollections(marked.skins, apiRes.skins) }
          : marked;
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimLoginCalendarDay = async (): Promise<boolean> => {
    const calendar = buildLoginCalendar(profile);
    if (!calendar.canClaimToday || calendar.nextDay === null) return false;
    const day = calendar.nextDay;
    const claimKey = `login_calendar:${day}`;
    if (inFlightClaimsRef.current.has(claimKey)) return false;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'login_calendar_day',
        payload: { day, date: getLocalDateKey() },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return false;
      }
      applyServerEconomySnapshot(apiRes);
      setProfile((prev) => {
        const claimed = applyLoginCalendarClaim(prev, day, Date.now(), {
          materials: Boolean(apiRes.serverGrantedMaterials),
          hourglasses: Boolean(apiRes.serverGrantedHourglasses),
        });
        return apiRes.professions
          ? { ...claimed, professions: apiRes.professions }
          : claimed;
      });
      return true;
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleActivateBattlePassPremium = async (): Promise<{ ok: boolean; message: string }> => {
    const bp = normalizeBattlePassState(profile.battlePass);
    if (bp.isPremium) {
      return { ok: false, message: 'O Passe Dracônico já está ativo nesta temporada.' };
    }
    if (profile.crystals < BATTLE_PASS_PREMIUM_COST_CRYSTALS) {
      return {
        ok: false,
        message: `Você precisa de ${BATTLE_PASS_PREMIUM_COST_CRYSTALS} Cristais para ativar o Passe Dracônico.`,
      };
    }

    const claimKey = 'bp_activate_premium';
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Ativação do Passe já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'bp_activate_premium',
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: ativar o Passe Dracônico ainda não está disponível nesta versão.'
            : apiRes.error === 'battle_pass_already_premium'
              ? 'O Passe Dracônico já está ativo nesta temporada.'
              : 'Saldo de Cristais insuficiente no servidor para ativar o Passe.',
        };
      }
      const balances = apiRes.serverBalances;

      setProfile((prev) => {
        const currBp = normalizeBattlePassState(prev.battlePass);
        if (currBp.isPremium || (!balances && prev.crystals < BATTLE_PASS_PREMIUM_COST_CRYSTALS)) {
          return prev;
        }
        return {
          ...prev,
          crystals: balances
            ? Math.max(0, balances.crystals)
            : prev.crystals - BATTLE_PASS_PREMIUM_COST_CRYSTALS,
          battlePass: {
            ...currBp,
            isPremium: true,
          },
        };
      });
      return {
        ok: true,
        message: 'Passe Dracônico desbloqueado! +25% XP ativo e trilha Premium liberada.',
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleBuyBattlePassLevel = async (): Promise<{ ok: boolean; message: string }> => {
    const bp = normalizeBattlePassState(profile.battlePass);
    if (bp.level >= BATTLE_PASS_MAX_LEVEL) {
      return { ok: false, message: 'Você já atingiu o nível máximo do Passe de Batalha!' };
    }
    if (profile.crystals < BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS) {
      return {
        ok: false,
        message: `Você precisa de ${BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS} Cristais para avançar +1 nível.`,
      };
    }

    const claimKey = 'bp_buy_level';
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Compra de nível já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'bp_buy_level',
        payload: {
          clientBpLevel: bp.level,
          clientBpBonusLevel: bp.bonusLevel ?? 0,
        },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        applyServerEconomySnapshot(apiRes);
        return {
          ok: false,
          message: apiRes.offline
            ? 'Recurso online em breve: avançar o Passe ainda não está disponível nesta versão.'
            : 'Não foi possível avançar o nível do Passe no servidor.',
        };
      }
      const balances = apiRes.serverBalances;
      const nextLvlFromServer = apiRes.battlePass?.level;

      setProfile((prev) => {
        const currBp = normalizeBattlePassState(prev.battlePass);
        if (
          currBp.level >= BATTLE_PASS_MAX_LEVEL ||
          (!balances && prev.crystals < BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS)
        ) {
          return prev;
        }
        const nextLevel = Math.min(BATTLE_PASS_MAX_LEVEL, nextLvlFromServer ?? currBp.level + 1);
        return {
          ...prev,
          crystals: balances
            ? Math.max(0, balances.crystals)
            : prev.crystals - BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS,
          battlePass: {
            ...currBp,
            level: nextLevel,
            xp: nextLevel >= BATTLE_PASS_MAX_LEVEL ? 0 : currBp.xp,
          },
        };
      });
      return {
        ok: true,
        message: `Passe de Batalha avançado para o Nível ${Math.min(BATTLE_PASS_MAX_LEVEL, nextLvlFromServer ?? bp.level + 1)}!`,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const extractTechnicalErrorInfo = (
    err: unknown
  ): { code: string; message: string } => {
    if (err && typeof err === 'object') {
      const rec = err as { code?: unknown; message?: unknown; name?: unknown };
      const code =
        typeof rec.code === 'string' && rec.code
          ? rec.code
          : typeof rec.name === 'string' && rec.name
            ? rec.name
            : 'unknown_error';
      const message =
        typeof rec.message === 'string' && rec.message
          ? rec.message
          : String(err);
      return { code, message };
    }
    return {
      code: 'unknown_error',
      message: typeof err === 'string' ? err : String(err ?? 'Erro desconhecido'),
    };
  };

  const describeBattlePassErrorDetail = (
    apiRes?: Pick<EconomyApiResult, 'error' | 'errorDetail' | 'httpStatus' | 'offline'> | null,
    err?: unknown
  ): string => {
    if (err) {
      const { code, message } = extractTechnicalErrorInfo(err);
      if (
        code.includes('permission') ||
        message.includes('Missing or insufficient permissions')
      ) {
        return 'permissão Firebase';
      }
      if (code.includes('unavailable') || message.toLowerCase().includes('network')) {
        return 'falha de ligação';
      }
      return code !== 'unknown_error' ? code : 'erro inesperado';
    }
    if (!apiRes) return 'falha de ligação';
    if (
      apiRes.error === 'endpoint_unavailable' ||
      apiRes.error === 'http_404' ||
      apiRes.httpStatus === 404
    ) {
      return 'servidor de progressão indisponível';
    }
    if (apiRes.offline) return 'falha de ligação ao servidor';
    switch (apiRes.error) {
      case 'firebase_auth_required':
      case 'forbidden_account_access':
      case 'account_ownership_mismatch':
      case 'invalid_session':
      case 'session_expired':
        return 'sessão ou permissão Firebase';
      case 'invalid_bp_level':
        return 'recompensa ou nível inválido';
      case 'no_pending_rewards':
      case 'no_pending_bonus_chest':
        return 'progresso ainda não sincronizado no servidor';
      case 'bp_level_not_reached':
        return 'nível ainda não sincronizado no servidor';
      case 'bp_premium_required':
        return 'Passe Dracônico não validado no servidor';
      case 'bp_reward_already_claimed':
        return 'recompensa já resgatada';
      case 'duplicate_transaction':
        return 'requisição duplicada';
      default:
        return apiRes.httpStatus
          ? `${apiRes.error ?? 'erro'} (HTTP ${apiRes.httpStatus})`
          : (apiRes.error ?? 'falha de ligação');
    }
  };

  const markPendingBattlePassSync = (playerId: string, reason: string) => {
    try {
      window.localStorage.setItem(
        'darkoria_pending_bp_sync_v1',
        JSON.stringify({
          playerId,
          reason,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // Non-fatal in restricted storage/iframe previews
    }
  };

  const trySyncBattlePassCloud = async (
    nextProfile: PlayerProfile,
    fallbackReason?: string
  ): Promise<{ synced: boolean; errorCode?: string; errorMessage?: string }> => {
    const activeUser = currentAuthUser();
    if (!activeUser || !activeUser.uid || !activeUser.emailVerified) {
      markPendingBattlePassSync(
        nextProfile.playerId,
        fallbackReason ?? 'unauthenticated_or_unverified'
      );
      return {
        synced: false,
        errorCode: 'auth_required',
        errorMessage: 'Utilizador não autenticado no Firebase Auth para gravação na nuvem.',
      };
    }

    try {
      await syncCloudProfile(activeUser, nextProfile, {
        guildId: activeGuildIdRef.current,
        guildTag: activeGuildTagRef.current,
        force: true,
      });
      try {
        window.localStorage.removeItem('darkoria_pending_bp_sync_v1');
      } catch {
        // Ignore storage errors
      }
      return { synced: true };
    } catch (cloudErr) {
      const { code, message } = extractTechnicalErrorInfo(cloudErr);
      console.error('[BattlePass] Falha ao gravar no Firestore:', {
        code,
        message,
        uid: activeUser.uid,
        playerId: nextProfile.playerId,
        error: cloudErr,
      });
      markPendingBattlePassSync(nextProfile.playerId, `${code}: ${message}`);
      return { synced: false, errorCode: code, errorMessage: message };
    }
  };

  const handleClaimBattlePassReward = async (
    level: number,
    track: 'free' | 'premium'
  ): Promise<{ ok: boolean; message: string }> => {
    const safeLevel = Math.floor(Number(level) || 0);
    if (safeLevel < 1) {
      console.error('[BattlePass] Nível inválido ao resgatar recompensa individual:', {
        code: 'invalid_bp_level',
        message: `Nível inválido: ${level}`,
        level,
        track,
      });
      return { ok: false, message: 'Nível de Passe inválido (recompensa inválida).' };
    }
    if (safeLevel > BATTLE_PASS_MAX_LEVEL) {
      return handleClaimBonusBattlePassChest();
    }

    const reward = getBattlePassRewardForLevel(safeLevel, track);
    const bp = normalizeBattlePassState(profile.battlePass);
    if (bp.level < safeLevel) return { ok: false, message: 'Nível ainda não alcançado.' };
    if (track === 'premium' && !bp.isPremium) {
      return { ok: false, message: 'Desbloqueie o Passe Dracônico para resgatar esta trilha.' };
    }
    const claimedArr = track === 'free' ? bp.claimedFreeLevels : bp.claimedPremiumLevels;
    if (claimedArr.includes(safeLevel)) {
      return { ok: false, message: 'Recompensa já resgatada.' };
    }

    const claimKey = `bp_claim:${safeLevel}:${track}`;
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Resgate já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const eco = normalizeEconomyState(profile.economy);
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'bp_claim_reward',
        payload: {
          level: safeLevel,
          track,
          clientBpLevel: bp.level,
          clientBpBonusLevel: bp.bonusLevel ?? 0,
          currentEquipmentCount: profile.inventory.length,
          maxEquipmentSlots: eco.maxEquipmentSlots,
        },
      });

      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        const detail = describeBattlePassErrorDetail(apiRes);
        const isRecoverableEndpointFallback =
          Boolean(apiRes.offline) ||
          apiRes.error === 'endpoint_unavailable' ||
          apiRes.error === 'http_404' ||
          apiRes.httpStatus === 404;
        const logPayload = {
          code: apiRes.error ?? 'unknown_error',
          message: apiRes.errorDetail ?? detail,
          httpStatus: apiRes.httpStatus ?? null,
          offline: Boolean(apiRes.offline),
          level: safeLevel,
          track,
          playerId: profile.playerId,
          uid: currentAuthUser()?.uid ?? null,
        };
        if (isRecoverableEndpointFallback) {
          console.warn('[BattlePass] Endpoint indisponível ao resgatar recompensa individual; usando fallback:', logPayload);
        } else {
          console.error('[BattlePass] Erro ao resgatar recompensa individual:', logPayload);
        }

        if (apiRes.error === 'bp_reward_already_claimed') {
          applyServerEconomySnapshot(apiRes);
          return { ok: false, message: 'Recompensa já resgatada.' };
        }
        if (apiRes.error === 'bp_premium_required' && !bp.isPremium) {
          return {
            ok: false,
            message: 'Desbloqueie o Passe Dracônico para resgatar esta trilha.',
          };
        }

        // Safe optimistic local fallback for preview/offline/server-desync
        const computeFallbackSingle = (base: PlayerProfile): {
          applied: PlayerProfile | null;
          alreadyClaimed: boolean;
        } => {
          const currBp = normalizeBattlePassState(base.battlePass);
          if (currBp.level < safeLevel) return { applied: null, alreadyClaimed: false };
          if (track === 'premium' && !currBp.isPremium) {
            return { applied: null, alreadyClaimed: false };
          }
          const arr = track === 'free' ? currBp.claimedFreeLevels : currBp.claimedPremiumLevels;
          if (arr.includes(safeLevel)) return { applied: null, alreadyClaimed: true };

          const currEco = normalizeEconomyState(base.economy);
          let nextCoins = base.coins;
          let nextCrystals = base.crystals;
          let nextEssence = base.campaign.elementalEssence;
          let nextFragments = base.campaign.ancestralFragments ?? 0;
          let nextUnlockedHeroes = [...base.unlockedHeroes];
          let nextTitle = base.equippedTitleId;
          const nextBag = { ...currEco.bag };
          let nextInventory = base.inventory;
          let fallbackChestHeroSkinId: string | undefined;
          let fallbackChestDragonSkinId: string | undefined;

          if (reward.kind === 'coins') nextCoins += reward.amount ?? 0;
          else if (reward.kind === 'crystals') nextCrystals += reward.amount ?? 0;
          else if (reward.kind === 'essence') nextEssence += reward.amount ?? 0;
          else if (reward.kind === 'fragments') nextFragments += reward.amount ?? 0;
          else if (reward.kind === 'bag_item' && reward.bagItemId) {
            nextBag[reward.bagItemId] = Math.min(
              999,
              (nextBag[reward.bagItemId] ?? 0) + Math.max(1, reward.amount ?? 1)
            );
          } else if (reward.kind === 'chest') {
            if (nextInventory.length < currEco.maxEquipmentSlots) {
              nextInventory = [
                rollChestEquipment(reward.chestTier ?? 'hunter'),
                ...nextInventory,
              ];
            } else {
              nextCoins += 250;
            }
            const bonus = rollChestBonus(reward.rarity, skinCollectionOf(base));
            nextCoins += bonus.coins;
            nextCrystals += bonus.crystals + bonus.duplicateCrystals;
            if (bonus.heroSkinId) fallbackChestHeroSkinId = bonus.heroSkinId;
            if (bonus.dragonSkinId) fallbackChestDragonSkinId = bonus.dragonSkinId;
          } else if (reward.kind === 'equipment' && reward.equipmentTemplateId) {
            const tpl = EQUIPMENT_TEMPLATE_MAP[reward.equipmentTemplateId];
            if (tpl && nextInventory.length < currEco.maxEquipmentSlots) {
              nextInventory = [instantiateEquipment(tpl, 1), ...nextInventory];
            } else {
              nextCoins += 450;
            }
          } else if (reward.kind === 'hero_unlock' && reward.heroId) {
            if (!nextUnlockedHeroes.includes(reward.heroId)) {
              nextUnlockedHeroes = [...nextUnlockedHeroes, reward.heroId];
            } else if ((reward.duplicateCrystals ?? 0) > 0) {
              nextCrystals += reward.duplicateCrystals ?? 0;
            }
            if (reward.unlockTitleId === BATTLE_PASS_SOVEREIGN_TITLE_ID) {
              nextTitle = BATTLE_PASS_SOVEREIGN_TITLE_ID;
            }
          }

          if (reward.kind === 'title' && reward.unlockTitleId) {
            nextTitle = reward.unlockTitleId;
          }
          return {
            alreadyClaimed: false,
            applied: grantCosmetics(
              {
                ...base,
              coins: nextCoins,
              crystals: nextCrystals,
              unlockedHeroes: nextUnlockedHeroes,
              equippedTitleId: nextTitle,
              inventory: nextInventory,
              campaign: {
                ...base.campaign,
                elementalEssence: nextEssence,
                ancestralFragments: nextFragments,
              },
              economy: { ...currEco, bag: nextBag },
              battlePass: {
                ...currBp,
                claimedFreeLevels:
                  track === 'free'
                    ? [...currBp.claimedFreeLevels, safeLevel].sort((a, b) => a - b)
                    : currBp.claimedFreeLevels,
                  claimedPremiumLevels:
                    track === 'premium'
                      ? [...currBp.claimedPremiumLevels, safeLevel].sort((a, b) => a - b)
                      : currBp.claimedPremiumLevels,
                },
              },
              {
                heroSkinIds: [
                  ...(reward.heroSkinIds ?? []),
                  ...(fallbackChestHeroSkinId ? [fallbackChestHeroSkinId] : []),
                ],
                dragonSkinIds: [
                  ...(reward.dragonSkinIds ?? []),
                  ...(fallbackChestDragonSkinId ? [fallbackChestDragonSkinId] : []),
                ],
                emoteId: reward.emoteId,
                titleId:
                  reward.kind === 'title' ? reward.unlockTitleId : undefined,
              }
            ),
          };
        };

        const syncSnap = computeFallbackSingle(latestProfileRef.current);
        if (syncSnap.alreadyClaimed) {
          return { ok: false, message: 'Recompensa já resgatada.' };
        }
        if (syncSnap.applied) {
          const appliedNow = syncSnap.applied;
          setProfile((prev) => {
            if (prev === latestProfileRef.current) return appliedNow;
            return computeFallbackSingle(prev).applied ?? prev;
          });
          lastOptimisticBpClaimAtRef.current = Date.now();
          playerRepository.saveProfile(appliedNow);
          markPendingBattlePassSync(profile.playerId, detail);
          const cloudSync = await trySyncBattlePassCloud(appliedNow, detail);
          return {
            ok: true,
            message: cloudSync.synced
              ? `Recompensa resgatada e sincronizada na nuvem: ${reward.label}!`
              : `Recompensa resgatada (modo local — ${detail}): ${reward.label}!`,
          };
        }
        return {
          ok: false,
          message: `Não foi possível resgatar a recompensa (${detail}).`,
        };
      }

      let syncedProfile: PlayerProfile | null = null;
      setProfile((prev) => {
        const currBp = normalizeBattlePassState(prev.battlePass);
        if (currBp.level < safeLevel) return prev;
        if (track === 'premium' && !currBp.isPremium) return prev;
        const arr = track === 'free' ? currBp.claimedFreeLevels : currBp.claimedPremiumLevels;
        if (arr.includes(safeLevel)) return prev;

        let nextProfile = prev;
        if (reward.kind === 'hero_unlock' && reward.heroId) {
          if (!nextProfile.unlockedHeroes.includes(reward.heroId)) {
            nextProfile = {
              ...nextProfile,
              unlockedHeroes: [...nextProfile.unlockedHeroes, reward.heroId],
            };
          }
          if (reward.unlockTitleId === BATTLE_PASS_SOVEREIGN_TITLE_ID) {
            nextProfile = { ...nextProfile, equippedTitleId: BATTLE_PASS_SOVEREIGN_TITLE_ID };
          }
        }
        if (reward.kind === 'bag_item' && reward.bagItemId && !apiRes.bag) {
          const ecoTmp = normalizeEconomyState(nextProfile.economy);
          const qty = Math.max(1, reward.amount ?? 1);
          nextProfile = {
            ...nextProfile,
            economy: {
              ...ecoTmp,
              bag: {
                ...ecoTmp.bag,
                [reward.bagItemId]: (ecoTmp.bag[reward.bagItemId] ?? 0) + qty,
              },
            },
          };
        }
        if (apiRes.unlockedHeroes && apiRes.unlockedHeroes.length > 0) {
          nextProfile = {
            ...nextProfile,
            unlockedHeroes: Array.from(
              new Set([...nextProfile.unlockedHeroes, ...apiRes.unlockedHeroes])
            ),
          };
        }
        if (apiRes.unlockedTitleId) {
          nextProfile = { ...nextProfile, equippedTitleId: apiRes.unlockedTitleId };
        }
        nextProfile = grantCosmetics(nextProfile, {
          heroSkinIds: reward.heroSkinIds,
          dragonSkinIds: reward.dragonSkinIds,
          emoteId: reward.emoteId,
          titleId: reward.kind === 'title' ? reward.unlockTitleId : undefined,
        });
        if (apiRes.skins) {
          nextProfile = {
            ...nextProfile,
            skins: mergeSkinCollections(nextProfile.skins, apiRes.skins),
          };
        }
        if (apiRes.rolledItems && apiRes.rolledItems.length > 0) {
          nextProfile = {
            ...nextProfile,
            inventory: [...apiRes.rolledItems, ...nextProfile.inventory],
          };
        }
        const prevEco = normalizeEconomyState(nextProfile.economy);
        const balances = apiRes.serverBalances;
        nextProfile = {
          ...nextProfile,
          coins: balances ? Math.max(0, balances.coins) : nextProfile.coins,
          crystals: balances ? Math.max(0, balances.crystals) : nextProfile.crystals,
          campaign: balances
            ? {
                ...nextProfile.campaign,
                elementalEssence: Math.max(0, balances.essences),
                ancestralFragments: Math.max(0, balances.fragments),
              }
            : nextProfile.campaign,
          economy: apiRes.bag
            ? { ...prevEco, bag: { ...apiRes.bag } }
            : prevEco,
          battlePass: {
            ...currBp,
            claimedFreeLevels:
              track === 'free'
                ? [...currBp.claimedFreeLevels, safeLevel].sort((a, b) => a - b)
                : currBp.claimedFreeLevels,
            claimedPremiumLevels:
              track === 'premium'
                ? [...currBp.claimedPremiumLevels, safeLevel].sort((a, b) => a - b)
                : currBp.claimedPremiumLevels,
          },
        };
        syncedProfile = nextProfile;
        return nextProfile;
      });

      if (syncedProfile) {
        lastServerEconomyMutationAtRef.current = Date.now();
        void trySyncBattlePassCloud(syncedProfile);
      }

      return {
        ok: true,
        message:
          reward.kind === 'hero_unlock'
            ? `${reward.label} desbloqueado! Confira na tela de Heróis de Darkoria.`
            : reward.kind === 'dragon_unlock'
              ? reward.unlockHeroId
                ? `${reward.label} resgatados! Visite Heróis e Meus Dragões.`
                : `${reward.label} resgatado! Visite Meus Dragões para incubar o ovo.`
              : `Recompensa resgatada: ${reward.label}!`,
      };
    } catch (err) {
      const detail = describeBattlePassErrorDetail(null, err);
      const tech = extractTechnicalErrorInfo(err);
      console.error('[BattlePass] Exceção ao resgatar recompensa individual:', {
        code: tech.code,
        message: tech.message,
        level: safeLevel,
        track,
        error: err,
      });
      return {
        ok: false,
        message: `Não foi possível resgatar a recompensa (${detail}).`,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimBonusBattlePassChest = async (): Promise<{
    ok: boolean;
    message: string;
    reward?: EndgameDragonChestReward;
  }> => {
    const bp = normalizeBattlePassState(profile.battlePass);
    const pending = getPendingBonusChestsCount(bp);
    if (pending <= 0) {
      return {
        ok: false,
        message: 'Nenhum Baú Dracônico de Endgame pendente. Complete partidas para encher a barra!',
      };
    }

    const claimKey = 'bp_claim_bonus_chest';
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Abertura de baú já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);
    try {
      const nextChestIndex = (bp.claimedBonusLevels ?? 0) + 1;
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'bp_claim_bonus_chest',
        payload: {
          clientBpLevel: bp.level,
          clientBpBonusLevel: bp.bonusLevel ?? 0,
        },
      });

      const usedFallback = !apiRes.ok || apiRes.persistenceStatus !== 'server_synced';
      let fallbackDetail = '';
      if (usedFallback) {
        fallbackDetail = describeBattlePassErrorDetail(apiRes);
        const isRecoverableEndpointFallback =
          Boolean(apiRes.offline) ||
          apiRes.error === 'endpoint_unavailable' ||
          apiRes.error === 'http_404' ||
          apiRes.httpStatus === 404;
        const logPayload = {
          code: apiRes.error ?? 'unknown_error',
          message: apiRes.errorDetail ?? fallbackDetail,
          httpStatus: apiRes.httpStatus ?? null,
          offline: Boolean(apiRes.offline),
          nextChestIndex,
          bpLevel: bp.level,
          bpBonusLevel: bp.bonusLevel ?? 0,
          playerId: profile.playerId,
          uid: currentAuthUser()?.uid ?? null,
        };
        if (isRecoverableEndpointFallback) {
          console.warn('[BattlePass] Endpoint indisponível ao abrir Baú Dracônico Bónus; usando fallback:', logPayload);
        } else {
          console.error('[BattlePass] Erro ao abrir Baú Dracônico Bónus no servidor:', logPayload);
        }
      }

      const reward =
        !usedFallback && apiRes.chest
          ? apiRes.chest
          : rollEndgameDragonChestReward(
              nextChestIndex,
              skinCollectionOf(latestProfileRef.current)
            );

      const computeBonusChestProfile = (base: PlayerProfile): PlayerProfile | null => {
        const currBp = normalizeBattlePassState(base.battlePass);
        if (getPendingBonusChestsCount(currBp) <= 0) return null;
        const prevEco = normalizeEconomyState(base.economy);
        const balances = !usedFallback ? apiRes.serverBalances : undefined;
        const nextBag =
          !usedFallback && apiRes.bag
            ? { ...apiRes.bag }
            : {
                ...prevEco.bag,
                spc_enchant_stone: Math.min(
                  999,
                  (prevEco.bag['spc_enchant_stone'] ?? 0) + reward.enchantStones
                ),
              };
        const withSkins = !usedFallback && apiRes.skins
          ? { ...base, skins: mergeSkinCollections(base.skins, apiRes.skins) }
          : grantCosmetics(base, {
              heroSkinIds: reward.heroSkinId ? [reward.heroSkinId] : undefined,
              dragonSkinIds: reward.dragonSkinId ? [reward.dragonSkinId] : undefined,
            });
        return {
          ...withSkins,
          coins: balances ? Math.max(0, balances.coins) : base.coins + reward.coins,
          crystals: balances
            ? Math.max(0, balances.crystals)
            : base.crystals + (reward.crystals ?? 0),
          campaign: {
            ...base.campaign,
            elementalEssence: balances
              ? Math.max(0, balances.essences)
              : base.campaign.elementalEssence + reward.elementalEssence,
            ancestralFragments: balances
              ? Math.max(0, balances.fragments)
              : (base.campaign.ancestralFragments ?? 0) + reward.ancestralFragments,
          },
          economy: { ...prevEco, bag: nextBag },
          battlePass: {
            ...currBp,
            claimedBonusLevels:
              !usedFallback && apiRes.battlePass?.claimedBonusLevels !== undefined
                ? apiRes.battlePass.claimedBonusLevels
                : (currBp.claimedBonusLevels ?? 0) + 1,
          },
        };
      };

      const nextBonusProfile = computeBonusChestProfile(latestProfileRef.current);
      if (!nextBonusProfile) {
        return {
          ok: false,
          message: 'Nenhum Baú Dracônico pendente disponível.',
        };
      }

      setProfile((prev) => {
        if (prev === latestProfileRef.current) return nextBonusProfile;
        return computeBonusChestProfile(prev) ?? prev;
      });

      let syncedFallbackToCloud = false;
      if (usedFallback) {
        lastOptimisticBpClaimAtRef.current = Date.now();
        playerRepository.saveProfile(nextBonusProfile);
        markPendingBattlePassSync(profile.playerId, fallbackDetail);
        const cloudSync = await trySyncBattlePassCloud(nextBonusProfile, fallbackDetail);
        syncedFallbackToCloud = cloudSync.synced;
      } else {
        lastServerEconomyMutationAtRef.current = Date.now();
        void trySyncBattlePassCloud(nextBonusProfile);
      }

      const parts = [
        `+${reward.coins} Ouro`,
        `+${reward.crystals ?? 0} Cristais`,
        `+${reward.elementalEssence} Essências`,
        `+${reward.enchantStones} Pedra(s) de Encantamento`,
      ];
      if (reward.skinName) {
        parts.push(`SKIN: ${reward.skinName} (só visual)`);
      }
      if (reward.ancestralFragments > 0) {
        parts.push(`+${reward.ancestralFragments} Fragmento(s) Ancestrais`);
      }
      return {
        ok: true,
        reward,
        message: usedFallback
          ? syncedFallbackToCloud
            ? `Baú Dracônico #${reward.bonusLevelIndex} aberto e sincronizado na nuvem: ${parts.join(' · ')}!`
            : `Baú Dracônico #${reward.bonusLevelIndex} aberto (modo local — ${fallbackDetail}): ${parts.join(' · ')}!`
          : `Baú Dracônico #${reward.bonusLevelIndex} aberto: ${parts.join(' · ')}!`,
      };
    } catch (err) {
      const detail = describeBattlePassErrorDetail(null, err);
      const tech = extractTechnicalErrorInfo(err);
      console.error('[BattlePass] Exceção ao abrir Baú Dracônico Bónus:', {
        code: tech.code,
        message: tech.message,
        error: err,
      });
      return {
        ok: false,
        message: `Não foi possível abrir o Baú Dracônico (${detail}).`,
      };
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimAllBattlePassRewards = async (): Promise<{ ok: boolean; message: string }> => {
    const bp = normalizeBattlePassState(profile.battlePass);
    const freeSet = new Set(bp.claimedFreeLevels);
    const premSet = new Set(bp.claimedPremiumLevels);
    let pendingTierCount = 0;

    for (const tier of BATTLE_PASS_TIERS) {
      if (tier.level > bp.level) break;
      if (!freeSet.has(tier.level)) pendingTierCount += 1;
      if (bp.isPremium && !premSet.has(tier.level)) pendingTierCount += 1;
    }

    const pendingBonus = getPendingBonusChestsCount(bp);
    const totalPending = pendingTierCount + pendingBonus;
    if (totalPending === 0) {
      return { ok: false, message: 'Nenhuma recompensa pendente para resgatar.' };
    }

    const claimKey = 'bp_claim_all';
    if (inFlightClaimsRef.current.has(claimKey)) {
      return { ok: false, message: 'Resgate em lote já em andamento.' };
    }
    inFlightClaimsRef.current.add(claimKey);

    const buildLocalFallbackResult = async (
      reasonDetail: string
    ): Promise<{ ok: boolean; message: string }> => {
      const deps = {
        rollChest: rollChestEquipment,
        instantiateTemplate: (templateId: string) => {
          const tpl = EQUIPMENT_TEMPLATE_MAP[templateId];
          return tpl ? instantiateEquipment(tpl, 1) : null;
        },
        maxEquipmentSlots: normalizeEconomyState(latestProfileRef.current.economy).maxEquipmentSlots,
      };
      const localRes = claimPendingBattlePassLocally(latestProfileRef.current, deps);

      if (localRes.claimedCount === 0) {
        console.error('[BattlePass] Falha no fallback local ao resgatar recompensas (bp_claim_all):', {
          reasonDetail,
          playerId: profile.playerId,
          bpLevel: bp.level,
          bpBonusLevel: bp.bonusLevel ?? 0,
        });
        return {
          ok: false,
          message: `Não foi possível resgatar as recompensas (${reasonDetail}).`,
        };
      }

      setProfile((prev) => {
        if (prev === latestProfileRef.current) {
          return localRes.nextProfile;
        }
        const reapplied = claimPendingBattlePassLocally(prev, {
          ...deps,
          maxEquipmentSlots: normalizeEconomyState(prev.economy).maxEquipmentSlots,
        });
        return reapplied.claimedCount > 0 ? reapplied.nextProfile : prev;
      });

      lastOptimisticBpClaimAtRef.current = Date.now();
      playerRepository.saveProfile(localRes.nextProfile);
      markPendingBattlePassSync(profile.playerId, reasonDetail);
      const cloudSync = await trySyncBattlePassCloud(localRes.nextProfile, reasonDetail);

      const extras: string[] = [];
      if (localRes.coinsDelta > 0) extras.push(`+${localRes.coinsDelta} Ouro`);
      if (localRes.crystalsDelta > 0) extras.push(`+${localRes.crystalsDelta} Cristais`);
      if (localRes.bonusChests.length > 0) {
        extras.push(`${localRes.bonusChests.length} Baú(s) Dracônico(s)`);
      }
      if (localRes.rolledItems.length > 0) {
        extras.push(`${localRes.rolledItems.length} equipamento(s)`);
      }
      const summarySuffix = extras.length > 0 ? ` (${extras.join(' · ')})` : '';
      return {
        ok: true,
        message: cloudSync.synced
          ? `${localRes.claimedCount} recompensa(s) resgatada(s) e sincronizada(s) na nuvem${summarySuffix}!`
          : `${localRes.claimedCount} recompensa(s) resgatada(s) em modo local${summarySuffix} — ${reasonDetail}; sincronização pendente.`,
      };
    };

    try {
      const eco = normalizeEconomyState(profile.economy);
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'bp_claim_all',
        payload: {
          clientBpLevel: bp.level,
          clientBpBonusLevel: bp.bonusLevel ?? 0,
          currentEquipmentCount: profile.inventory.length,
          maxEquipmentSlots: eco.maxEquipmentSlots,
        },
      });

      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        const detail = describeBattlePassErrorDetail(apiRes);
        const isRecoverableEndpointFallback =
          Boolean(apiRes.offline) ||
          apiRes.error === 'endpoint_unavailable' ||
          apiRes.error === 'http_404' ||
          apiRes.httpStatus === 404;
        const logPayload = {
          code: apiRes.error ?? 'unknown_error',
          message: apiRes.errorDetail ?? detail,
          httpStatus: apiRes.httpStatus ?? null,
          offline: Boolean(apiRes.offline),
          persistenceStatus: apiRes.persistenceStatus,
          playerId: profile.playerId,
          uid: currentAuthUser()?.uid ?? null,
          bpLevel: bp.level,
          bpBonusLevel: bp.bonusLevel ?? 0,
          totalPending,
        };
        if (isRecoverableEndpointFallback) {
          console.warn(
            '[BattlePass] Endpoint do servidor indisponível (bp_claim_all); aplicando fallback nuvem/local:',
            logPayload
          );
        } else {
          console.error('[BattlePass] Erro ao resgatar recompensas no servidor (bp_claim_all):', logPayload);
        }
        return await buildLocalFallbackResult(detail);
      }

      const preRolledChests: EndgameDragonChestReward[] = apiRes.bonusChests ?? [];
      const serverFreeSet = new Set(apiRes.battlePass?.claimedFreeLevels ?? []);
      const serverPremSet = new Set(apiRes.battlePass?.claimedPremiumLevels ?? []);
      const hasGranularServerBp = Boolean(apiRes.battlePass);

      const computeServerSyncedProfile = (base: PlayerProfile): {
        nextProfile: PlayerProfile;
        deltaChests: EndgameDragonChestReward[];
        grantedCount: number;
      } => {
        let curr = base;
        const currBp = normalizeBattlePassState(curr.battlePass);
        const nextFree = new Set(currBp.claimedFreeLevels);
        const nextPrem = new Set(currBp.claimedPremiumLevels);

        for (let lvl = 1; lvl <= currBp.level && lvl <= BATTLE_PASS_MAX_LEVEL; lvl++) {
          const freeReward = getBattlePassRewardForLevel(lvl, 'free');
          const serverConfirmedFree = !hasGranularServerBp || serverFreeSet.has(lvl);
          if (!nextFree.has(lvl) && serverConfirmedFree) {
            if (freeReward.kind === 'hero_unlock' && freeReward.heroId) {
              if (!curr.unlockedHeroes.includes(freeReward.heroId)) {
                curr = { ...curr, unlockedHeroes: [...curr.unlockedHeroes, freeReward.heroId] };
              }
            }
            if (freeReward.kind === 'bag_item' && freeReward.bagItemId && !apiRes.bag) {
              const ecoTmp = normalizeEconomyState(curr.economy);
              const qty = Math.max(1, freeReward.amount ?? 1);
              curr = {
                ...curr,
                economy: {
                  ...ecoTmp,
                  bag: {
                    ...ecoTmp.bag,
                    [freeReward.bagItemId]: (ecoTmp.bag[freeReward.bagItemId] ?? 0) + qty,
                  },
                },
              };
            }
            nextFree.add(lvl);
          }

          const premReward = getBattlePassRewardForLevel(lvl, 'premium');
          const serverConfirmedPrem = !hasGranularServerBp || serverPremSet.has(lvl);
          if (currBp.isPremium && !nextPrem.has(lvl) && serverConfirmedPrem) {
            if (premReward.kind === 'hero_unlock' && premReward.heroId) {
              if (!curr.unlockedHeroes.includes(premReward.heroId)) {
                curr = { ...curr, unlockedHeroes: [...curr.unlockedHeroes, premReward.heroId] };
              }
              if (premReward.unlockTitleId === BATTLE_PASS_SOVEREIGN_TITLE_ID) {
                curr = { ...curr, equippedTitleId: BATTLE_PASS_SOVEREIGN_TITLE_ID };
              }
            }
            if (premReward.kind === 'bag_item' && premReward.bagItemId && !apiRes.bag) {
              const ecoTmp = normalizeEconomyState(curr.economy);
              const qty = Math.max(1, premReward.amount ?? 1);
              curr = {
                ...curr,
                economy: {
                  ...ecoTmp,
                  bag: {
                    ...ecoTmp.bag,
                    [premReward.bagItemId]: (ecoTmp.bag[premReward.bagItemId] ?? 0) + qty,
                  },
                },
              };
            }
            nextPrem.add(lvl);
          }
        }

        if (apiRes.unlockedHeroes && apiRes.unlockedHeroes.length > 0) {
          curr = {
            ...curr,
            unlockedHeroes: Array.from(new Set([...curr.unlockedHeroes, ...apiRes.unlockedHeroes])),
          };
        }
        if (apiRes.unlockedTitleId) {
          curr = { ...curr, equippedTitleId: apiRes.unlockedTitleId };
        }
        // Cosméticos de todos os níveis confirmados (idempotente).
        for (const tier of BATTLE_PASS_TIERS) {
          if (nextFree.has(tier.level)) {
            curr = grantCosmetics(curr, {
              heroSkinIds: tier.free.heroSkinIds,
              dragonSkinIds: tier.free.dragonSkinIds,
              emoteId: tier.free.emoteId,
              titleId:
                tier.free.kind === 'title' ? tier.free.unlockTitleId : undefined,
            });
          }
          if (nextPrem.has(tier.level)) {
            curr = grantCosmetics(curr, {
              heroSkinIds: tier.premium.heroSkinIds,
              dragonSkinIds: tier.premium.dragonSkinIds,
              emoteId: tier.premium.emoteId,
              titleId:
                tier.premium.kind === 'title'
                  ? tier.premium.unlockTitleId
                  : undefined,
            });
          }
        }
        if (apiRes.skins) {
          curr = { ...curr, skins: mergeSkinCollections(curr.skins, apiRes.skins) };
        }
        if (apiRes.rolledItems && apiRes.rolledItems.length > 0) {
          curr = {
            ...curr,
            inventory: [...apiRes.rolledItems, ...curr.inventory],
          };
        }
        const currEco = normalizeEconomyState(curr.economy);
        const balances = apiRes.serverBalances;
        curr = {
          ...curr,
          coins: balances ? Math.max(0, balances.coins) : curr.coins,
          crystals: balances ? Math.max(0, balances.crystals) : curr.crystals,
          campaign: balances
            ? {
                ...curr.campaign,
                elementalEssence: Math.max(0, balances.essences),
                ancestralFragments: Math.max(0, balances.fragments),
              }
            : curr.campaign,
          economy: apiRes.bag ? { ...currEco, bag: { ...apiRes.bag } } : currEco,
          battlePass: {
            ...currBp,
            claimedFreeLevels: Array.from(nextFree).sort((a, b) => a - b),
            claimedPremiumLevels: Array.from(nextPrem).sort((a, b) => a - b),
            claimedBonusLevels:
              apiRes.battlePass?.claimedBonusLevels ??
              (currBp.claimedBonusLevels ?? 0) + preRolledChests.length,
          },
        };

        // Reconcile any client-earned levels/bonus chests not yet tracked by server maxJump
        const remainingLocal = claimPendingBattlePassLocally(curr, {
          rollChest: rollChestEquipment,
          instantiateTemplate: (templateId) => {
            const tpl = EQUIPMENT_TEMPLATE_MAP[templateId];
            return tpl ? instantiateEquipment(tpl, 1) : null;
          },
          maxEquipmentSlots: normalizeEconomyState(curr.economy).maxEquipmentSlots,
        });
        if (remainingLocal.claimedCount > 0) {
          return {
            nextProfile: remainingLocal.nextProfile,
            deltaChests: remainingLocal.bonusChests,
            grantedCount: (apiRes.claimedCount ?? 0) + remainingLocal.claimedCount,
          };
        }
        return {
          nextProfile: curr,
          deltaChests: [],
          grantedCount: apiRes.claimedCount ?? totalPending,
        };
      };

      const syncedResult = computeServerSyncedProfile(latestProfileRef.current);
      setProfile((prev) => {
        if (prev === latestProfileRef.current) return syncedResult.nextProfile;
        return computeServerSyncedProfile(prev).nextProfile;
      });

      const finalProfile = syncedResult.nextProfile;
      const deltaBonusChests = syncedResult.deltaChests;
      const totalGranted = syncedResult.grantedCount;

      lastServerEconomyMutationAtRef.current = Date.now();
      playerRepository.saveProfile(finalProfile);
      void trySyncBattlePassCloud(finalProfile);

      const allChests = [...preRolledChests, ...deltaBonusChests];
      if (allChests.length > 0) {
        const totalCoins = allChests.reduce((acc, c) => acc + c.coins, 0);
        const totalEss = allChests.reduce((acc, c) => acc + c.elementalEssence, 0);
        const totalStones = allChests.reduce((acc, c) => acc + c.enchantStones, 0);
        const totalFrags = allChests.reduce((acc, c) => acc + c.ancestralFragments, 0);
        const totalCrystals = allChests.reduce((acc, c) => acc + (c.crystals ?? 0), 0);
        const chestSkins = allChests
          .map((c) => c.skinName)
          .filter((name): name is string => Boolean(name));
        return {
          ok: true,
          message: `${totalGranted} recompensa(s) resgatada(s) (incl. ${allChests.length} Baú(s) Dracônico(s): +${totalCoins} Ouro, +${totalCrystals} Cristais, +${totalEss} Essências, +${totalStones} Pedras${totalFrags > 0 ? `, +${totalFrags} Frag.` : ''}${chestSkins.length > 0 ? `, SKIN: ${chestSkins.join(', ')}` : ''})!`,
        };
      }

      return {
        ok: true,
        message: `${totalGranted} recompensa(s) do Passe de Batalha resgatada(s)!`,
      };
    } catch (err) {
      const detail = describeBattlePassErrorDetail(null, err);
      const tech = extractTechnicalErrorInfo(err);
      console.error('[BattlePass] Exceção ao resgatar todas as recompensas (bp_claim_all):', {
        code: tech.code,
        message: tech.message,
        playerId: profile.playerId,
        uid: currentAuthUser()?.uid ?? null,
        bpLevel: bp.level,
        bpBonusLevel: bp.bonusLevel ?? 0,
        error: err,
      });
      return await buildLocalFallbackResult(detail);
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleClaimAchievement = async (achievementId: string) => {
    const ach = ACHIEVEMENTS.find((entry) => entry.id === achievementId);
    if (!ach || profile.claimedAchievements.includes(achievementId)) return;
    if (getAchievementProgress(profile, ach) < ach.target) return;

    const claimKey = `achievement:${achievementId}`;
    if (inFlightClaimsRef.current.has(claimKey)) return;
    inFlightClaimsRef.current.add(claimKey);
    try {
      const apiRes = await economyApiService.claimProgression({
        playerId: profile.playerId,
        action: 'achievement',
        payload: { achievementId },
      });
      if (!apiRes.ok || apiRes.persistenceStatus !== 'server_synced') {
        if (apiRes.persistenceStatus === 'server_synced' && apiRes.error === 'achievement_already_claimed') {
          applyServerEconomySnapshot(apiRes);
          setProfile((prev) =>
            prev.claimedAchievements.includes(achievementId)
              ? prev
              : { ...prev, claimedAchievements: [...prev.claimedAchievements, achievementId] }
          );
        } else {
          applyServerEconomySnapshot(apiRes);
        }
        return;
      }

      const balances = apiRes.serverBalances;
      setProfile((prev) => {
        const entry = ACHIEVEMENTS.find((a) => a.id === achievementId);
        if (!entry || prev.claimedAchievements.includes(achievementId)) return prev;
        if (getAchievementProgress(prev, entry) < entry.target) return prev;
        return {
          ...prev,
          coins: balances ? Math.max(0, balances.coins) : prev.coins + entry.rewardCoins,
          crystals: balances ? Math.max(0, balances.crystals) : prev.crystals + entry.rewardCrystals,
          claimedAchievements: [...prev.claimedAchievements, achievementId],
        };
      });
    } finally {
      inFlightClaimsRef.current.delete(claimKey);
    }
  };

  const handleEquipTitle = (titleId: string) => {
    setProfile((prev) => {
      const unlocked = getUnlockedTitleIds(prev);
      if (!unlocked.includes(titleId)) return prev;
      return {
        ...prev,
        equippedTitleId: titleId,
      };
    });
  };

  const handleCompleteAuth = async (
    user: User,
    heroName?: string,
    enterLobby = true
  ): Promise<void> => {
    explicitLoginInProgressRef.current = true;
    try {
      setFirebaseUser(user);
      const preferredName =
        heroName && heroName.trim().length >= 2
          ? heroName.trim().slice(0, 24)
          : latestProfileRef.current.playerName === 'Caçador' && user.displayName
            ? user.displayName.trim().slice(0, 24)
            : null;

      if (user.emailVerified) {
        let resolvedGuildId = activeGuildIdRef.current;
        let resolvedGuildTag = activeGuildTagRef.current;

        let cloud: Awaited<ReturnType<typeof loadCloudProfile>> = null;
        try {
          cloud = await loadCloudProfile(user.uid);
        } catch {
          // Offline / unavailable Firestore fallback: keep local profile active until connection recovers
        }
        if (cloud?.guildId) {
          resolvedGuildId = cloud.guildId;
          setActiveGuildId(cloud.guildId);
          try {
            const guilds = await fetchPublicGuilds(40);
            const found = guilds.find((g) => g.guildId === cloud.guildId);
            resolvedGuildTag = found?.tag ?? '';
            setActiveGuildTag(resolvedGuildTag);
          } catch {
            // Non-fatal guild tag lookup
          }
        }

        if (cloud?.profileData) {
          const local = latestProfileRef.current;
          const localHasProgress =
            local.stats.matchesPlayed > 0 || local.accountLevel > 1;
          const cloudMatches = Number(cloud.profileData.stats?.matchesPlayed ?? 0);
          const useCloud =
            !localHasProgress ||
            cloudMatches >= local.stats.matchesPlayed ||
            window.confirm(
              'Encontramos um progresso na nuvem diferente do deste aparelho. Usar o da nuvem? Cancelar mantém o progresso local.'
            );
          if (useCloud) handleApplyCloudProfile(cloud.profileData);
        } else {
          const base = latestProfileRef.current;
          const nextProfile =
            preferredName && preferredName !== base.playerName
              ? { ...base, playerName: preferredName }
              : base;
          if (nextProfile !== base) {
            setProfile(nextProfile);
          }
          try {
            await syncCloudProfile(user, nextProfile, {
              guildId: resolvedGuildId,
              guildTag: resolvedGuildTag,
              force: true,
            });
          } catch {
            // Non-fatal cloud upload fallback; 4s auto-save will retry
          }
        }
      } else if (preferredName) {
        setProfile((prev) => ({ ...prev, playerName: preferredName }));
      }

      invalidateServerSession(latestProfileRef.current.playerId);
      setLoginModalOpen(false);
      if (enterLobby) {
        setScreen('menu');
      }
    } finally {
      explicitLoginInProgressRef.current = false;
    }
  };

  const handleSignOutAccount = async (): Promise<void> => {
    invalidateServerSession();
    await signOutUser();
    setFirebaseUser(null);
    setActiveGuildId('');
    setActiveGuildTag('');
  };

  const handleRefreshEmailVerification = async (): Promise<boolean> => {
    const current = currentAuthUser();
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    setAuthReloadTick((t) => t + 1);
    setFirebaseUser(current);
    if (current.emailVerified) {
      await handleCompleteAuth(current, undefined, false);
      return true;
    }
    return false;
  };

  const handleResetSave = () => {
    const fresh = playerRepository.resetProfile();
    setProfile(fresh);
    setScreen('menu');
  };

  // Convites validados no servidor: registra o próprio código e, se esta
  // conta entrou pelo link de alguém, avisa o servidor para premiar quem
  // convidou (uid novo/único, teto diário e anti-auto-convite lá).
  // Sem servidor, as chamadas retornam false e nada trava.
  useEffect(() => {
    if (!firebaseUser?.emailVerified) return;
    void registerReferralCodeOnServer(firebaseUser, profile.playerId);
    const invitedBy = loadReferralState().invitedByCode;
    if (invitedBy) {
      void claimReferralOnServer(firebaseUser, invitedBy, profile.playerId);
    }
    // profile.playerId é estável por conta local
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const ok = await checkIsAdminVerified(firebaseUser);
      if (!active) return;
      isAdminVerifiedRef.current = ok;
      setIsAdminVerified(ok);
      if (!ok) setAdminModalOpen(false);
      // Conta admin (verificada no servidor): os 5 heróis sempre liberados.
      // Restaura quem já tinha todos e perdeu no salvamento, e a união
      // local x nuvem impede apagar de novo.
      if (ok) setProfile((prev) => ensureAllHeroesUnlocked(prev));
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  return (
    <>
      {guestCredentialMismatch && (
        <div
          className="fixed inset-0 z-[110] bg-black/85 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Credencial de convidado não confere"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-400/60 bg-[#140f22] p-5 text-left shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <h2 className="font-display text-base font-bold tracking-wide text-amber-200">
              Credencial de convidado não confere
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-200">
              {guestCredentialMismatch.message}
            </p>
            <p className="mt-3 text-[11px] text-slate-400">
              Seu ID de jogador (informe ao administrador para o reset):
            </p>
            <p className="mt-1 select-all break-all rounded-lg bg-black/60 px-3 py-2 font-mono text-xs text-amber-100">
              {guestCredentialMismatch.playerId}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setGuestCredentialMismatch(null);
                  setLoginModalOpen(true);
                }}
                className="min-h-[42px] rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 px-4 text-sm font-bold text-[#0B0812] cursor-pointer"
              >
                Vincular conta Google
              </button>
              <button
                type="button"
                onClick={() => setGuestCredentialMismatch(null)}
                className="min-h-[42px] rounded-xl border border-white/15 bg-[#1d1631] px-4 text-sm font-semibold text-slate-200 cursor-pointer"
              >
                Entendi, vou pedir o reset ao administrador
              </button>
            </div>
          </div>
        </div>
      )}
      {adminAnnouncement && (
        <div
          className="fixed top-2 left-1/2 -translate-x-1/2 z-[100] max-w-[calc(100vw-24px)] sm:max-w-[540px] w-full px-3.5 py-2 rounded-xl border-2 border-amber-400/90 bg-gradient-to-r from-[#1a1004]/95 via-[#2e1c07]/95 to-[#1a1004]/95 text-amber-100 shadow-[0_8px_28px_rgba(245,158,11,0.35)] flex items-center justify-between gap-2"
          role="alert"
        >
          <div className="min-w-0 text-xs font-semibold leading-snug break-words">
            <span className="text-amber-300 font-extrabold uppercase tracking-wider mr-1.5">
              Aviso Global:
            </span>
            {adminAnnouncement.text}
          </div>
          <button
            type="button"
            onClick={() => multiplayerService.dismissAdminAnnouncement()}
            className="shrink-0 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold text-amber-200 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}
      {screen === 'splash' && (
        <SplashScreen
          profile={profile}
          firebaseUser={firebaseUser}
          authReady={authReady}
          onEnter={() => setScreen('menu')}
          onAuthenticated={(user, heroName) => handleCompleteAuth(user, heroName, true)}
          onSignOut={handleSignOutAccount}
          onRefreshVerification={handleRefreshEmailVerification}
          authError={authError}
        />
      )}

      {screen === 'menu' && (
        <Suspense fallback={<ScreenLoadingFallback />}>
        <MainMenu
          profile={profile}
          firebaseUser={firebaseUser}
          activeSeasonalEvents={activeSeasonalEvents}
          seasonalServerNowMs={seasonalServerNowMs}
          onNavigate={(nextScreen) => {
            if (nextScreen === 'multiplayer') setMultiplayerInitialTab('rooms');
            if (nextScreen === 'shop') setShopArea('loja');
            setScreen(nextScreen);
          }}
          onStartHunt={startNewHunt}
          onOpenExplorationPortal={handleDailyGuidePortal}
          onStartOpenWorld={handleStartOpenWorld}
          onStartFinalChallenge={handleStartFinalChallenge}
          onOpenSettings={() => setSettingsOpen(true)}
          onUpdateSettings={handleUpdateSettings}
          onOpenLogin={() => setLoginModalOpen(true)}
          onOpenGoogleDrive={() => setGoogleDriveOpen(true)}
          onOpenDiamondMarket={openDiamondMarket}
          onOpenWeapons={() => {
            setInventoryInitialSlot('weapon');
            setScreen('inventory');
          }}
          onOpenEvents={() => {
            setJournalInitialTab('threats');
            setScreen('journal');
          }}
          onSelectSeasonalEvent={setSelectedSeasonalEvent}
          onOpenEventChronicles={() => {
            setSelectedSeasonalEvent(null);
            setJournalInitialTab('threats');
            setJournalThreatCoords(null);
            setScreen('journal');
          }}
          isAdmin={isAdminVerified}
          onOpenAdmin={() => {
            if (isAdminVerified) setAdminModalOpen(true);
          }}
          onGrantReward={handleGrantReward}
          onOpenRanking={() => {
            setMultiplayerInitialTab('ranking');
            setScreen('multiplayer');
          }}
        />
        </Suspense>
      )}

      <Suspense fallback={<ScreenLoadingFallback />}>
      {screen === 'campaign' && (
        <CampaignScreen
          profile={profile}
          onStartRegionExpedition={handleStartRegionExpedition}
          onStartCampaignStage={handleStartCampaignStage}
          onStartCampaignCoop={handleStartCampaignCoop}
          onStartSeason2SideStage={handleStartSeason2SideStage}
          isAdmin={isAdminVerified}
          onClaimChapterReward={handleClaimChapterReward}
          onClaimFiveDragonsMastery={handleClaimFiveDragonsMastery}
          onUpdateProfile={setProfile}
          onNavigate={setScreen}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'world_map' && (
        <WorldMapScreen
          profile={profile}
          isAdmin={isAdminVerified}
          onStartRegionExpedition={handleStartRegionExpedition}
          onEnterSeason2Territory={(territoryNumber) =>
            handleStartOpenWorld('despertar_dos_ceus', territoryNumber)
          }
          onSelectSeasonalEvent={setSelectedSeasonalEvent}
          onNavigate={setScreen}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'treasures' && (
        <AncientTreasuresScreen
          profile={profile}
          onStartIncubation={handleStartIncubation}
          onInfuseIncubation={handleInfuseIncubation}
          onClaimIncubationMission={handleClaimIncubationMission}
          onHatchEgg={handleHatchEgg}
          onStartDragonRitual={handleStartDragonRitual}
          onAccelerateIncubation={handleAccelerateIncubation}
          onCareEggDaily={handleCareEggDaily}
          onCompleteBindingDuel={handleCompleteBindingDuel}
          onEquipDragon={(id) => handleSelectActiveDragon(id)}
          onExploreRegion={handleStartRegionExpedition}
          onNavigate={setScreen}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'dragons' && (
        <MyDragonsScreen
          profile={profile}
          onSelectActiveDragon={handleSelectActiveDragon}
          onTrainDragon={handleTrainDragon}
          onTrainDragonAttribute={handleTrainDragonAttribute}
          onStartIncubation={handleStartIncubation}
          onInfuseIncubation={handleInfuseIncubation}
          onClaimIncubationMission={handleClaimIncubationMission}
          onHatchEgg={handleHatchEgg}
          onStartDragonRitual={handleStartDragonRitual}
          onAccelerateIncubation={handleAccelerateIncubation}
          onCareEggDaily={handleCareEggDaily}
          onCompleteBindingDuel={handleCompleteBindingDuel}
          onBuyTrackingScroll={handleBuyTrackingScroll}
          onUseTrackingScroll={handleUseTrackingScroll}
          onClaimAchievement={handleClaimAchievement}
          onClaimFiveDragonsMastery={handleClaimFiveDragonsMastery}
          onExploreRegion={handleStartRegionExpedition}
          onNavigate={setScreen}
          onStartHunt={startNewHunt}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'battle_pass' && (
        <BattlePassScreen
          profile={profile}
          onActivatePremium={handleActivateBattlePassPremium}
          onBuyLevel={handleBuyBattlePassLevel}
          onClaimReward={handleClaimBattlePassReward}
          onClaimBonusChest={handleClaimBonusBattlePassChest}
          onClaimAll={handleClaimAllBattlePassRewards}
          onOpenDiamondMarket={openDiamondMarket}
          onGoToDragons={() => setScreen('dragons')}
          onOpenSkins={() => setScreen('skins')}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'skins' && (
        <SkinsScreen
          profile={profile}
          onUpdateProfile={(next) => {
            setProfile(next);
            playerRepository.saveProfile(next);
          }}
          onOpenBattlePass={() => setScreen('battle_pass')}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'professions' && (
        <ProfessionsScreen
          profile={profile}
          onUpdateProfile={(next) => {
            setProfile(next);
            playerRepository.saveProfile(next);
          }}
          onBack={() => setScreen('menu')}
          onGoToShop={() => setScreen('shop')}
        />
      )}

      {screen === 'journal' && (
        <AdventureJournalScreen
          profile={profile}
          initialTab={journalInitialTab}
          initialThreatCoords={journalThreatCoords}
          onSelectSeasonalEvent={setSelectedSeasonalEvent}
          onUpdateProfile={setProfile}
          onOpenExplorationPortal={handleExplorationPortal}
          onBack={() => {
            setJournalInitialTab(undefined);
            setJournalThreatCoords(null);
            setScreen(journalReturnScreen);
            setJournalReturnScreen('menu');
          }}
        />
      )}

      {screen === 'characters' && (
        <CharacterSelectScreen
          profile={profile}
          onSelectHero={handleSelectHero}
          onUnlockHero={handleUnlockHero}
          onUpgradeHero={handleUpgradeHero}
          onAllocateSkillNode={handleAllocateSkillNode}
          onResetSkillTree={handleResetSkillTree}
          onEquipItem={handleEquipItem}
          onUnequipSlot={handleUnequipSlot}
          onUpgradeItem={handleUpgradeItem}
          onOpenInventoryForSlot={(slot) => {
            setInventoryInitialSlot(slot);
            setScreen('inventory');
          }}
          onOpenDiamondMarket={openDiamondMarket}
          onEquipCosmetic={handleEquipCosmetic}
          onBack={() => setScreen('menu')}
          onPlayNow={startNewHunt}
        />
      )}

      {screen === 'maps' && (
        <MapSelectScreen
          profile={profile}
          onSelectMap={handleSelectMap}
          onSelectGameMode={handleSelectGameMode}
          onSelectDuration={(seconds) =>
            handleUpdateSettings({ matchDurationSec: seconds })
          }
          onNavigate={setScreen}
          onStartHunt={startNewHunt}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'multiplayer' && (
        <MultiplayerScreen
          profile={profile}
          firebaseUser={firebaseUser}
          activeGuildId={activeGuildId}
          activeGuildTag={activeGuildTag}
          pendingCampaignCoop={pendingCampaignCoop}
          onClearPendingCampaignCoop={() => setPendingCampaignCoop(null)}
          onGuildChanged={(gid, gtag) => {
            setActiveGuildId(gid);
            setActiveGuildTag(gtag);
          }}
          onApplyCloudProfile={handleApplyCloudProfile}
          onLaunchMultiplayerMatch={handleLaunchMultiplayerMatch}
          initialTab={multiplayerInitialTab}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'gameplay' && (
        <GameplayScreen
          key={matchKey}
          profile={profile}
          matchKey={matchKey}
          activeMultiplayerMatch={activeMultiplayerMatch}
          activeGuildTag={activeGuildTag}
          isAdmin={isAdminVerified}
          campaignStageConfig={activeCampaignStageConfig}
          openWorldTile={
            openWorldActive
              ? profile.season2?.activeContinent === 'despertar_dos_ceus'
                ? (getSeason2TileByNumber(profile.season2.currentTerritoryNumber ?? 6) ??
                    getSeason2TileByNumber(6) ??
                    null)
                : (getWorldTileByCoords(
                    (profile.currentCoords ?? getDefaultWorldCoords()).x,
                    (profile.currentCoords ?? getDefaultWorldCoords()).y
                  ) ?? null)
              : null
          }
          openWorldInitialSpawn={openWorldInitialSpawn}
          initialMountState={openWorldMountTransfer}
          initialSessionState={openWorldSessionTransfer}
          onWorldTileTransition={handleWorldTileTransition}
          onWorldZaapTeleport={handleWorldZaapTeleport}
          onSeason2BossDefeated={(bossId) => {
            setProfile((prev) => {
              const s2 = prev.season2 ?? createDefaultSeason2PlayerState();
              if (s2.defeatedTerritorialBosses.includes(bossId)) return prev;
              return {
                ...prev,
                season2: {
                  ...s2,
                  defeatedTerritorialBosses: [...s2.defeatedTerritorialBosses, bossId],
                },
              };
            });
          }}
          onSeason2SecretDiscovered={(secretId) => {
            setProfile((prev) => {
              const s2 = prev.season2 ?? createDefaultSeason2PlayerState();
              if (s2.discoveredSecrets.includes(secretId)) return prev;
              const unlockedDungeons =
                secretId === 'sec_10_root_crypt' &&
                !s2.unlockedDungeons.includes('crypt_of_ancient_roots')
                  ? [...s2.unlockedDungeons, 'crypt_of_ancient_roots']
                  : s2.unlockedDungeons;
              return {
                ...prev,
                season2: {
                  ...s2,
                  discoveredSecrets: [...s2.discoveredSecrets, secretId],
                  unlockedDungeons,
                },
              };
            });
          }}
          isTransitionOverlayActive={Boolean(mapTransition)}
          onOpenWorldNpcAction={handleOpenWorldNpcAction}
          onOpenWorldResourceGathered={handleOpenWorldResourceGathered}
          onOpenWorldGroupDefeated={handleOpenWorldGroupDefeated}
          onOpenWorldDefeat={handleOpenWorldDefeat}
          onCraftTorinRecipe={handleCraftTorinSync}
          onMatchFinished={handleMatchFinished}
          onEggDiscoveredImmediate={handleEggDiscoveredImmediate}
          focusedEventCoords={gameplayFocusedMapCoords}
          onConsumeFocusedEventCoords={() => setGameplayFocusedMapCoords(null)}
          onOpenSeasonalEventDetails={setSelectedSeasonalEvent}
          onOpenThreatChronicles={() => {
            if (activeMultiplayerMatch) {
              multiplayerService.leaveRoom();
            }
            setActiveMultiplayerMatch(null);
            setActiveCampaignStageConfig(null);
            setOpenWorldActive(false);
            setOpenWorldInitialSpawn(null);
            setOpenWorldMountTransfer(null);
            setOpenWorldSessionTransfer(null);
            setJournalInitialTab('threats');
            setJournalThreatCoords(null);
            setScreen('journal');
          }}
          onExitToMenu={() => {
            clearResumeSession();
            if (activeMultiplayerMatch) {
              multiplayerService.leaveRoom();
            }
            setActiveMultiplayerMatch(null);
            setActiveCampaignStageConfig(null);
            setOpenWorldActive(false);
            setOpenWorldInitialSpawn(null);
            setOpenWorldMountTransfer(null);
            setOpenWorldSessionTransfer(null);
            setGameplayFocusedMapCoords(null);
            setScreen('menu');
          }}
          onExitToMultiplayer={() => {
            clearResumeSession();
            setActiveMultiplayerMatch(null);
            setActiveCampaignStageConfig(null);
            setScreen('multiplayer');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onUpdateSettings={handleUpdateSettings}
          onRestartMatch={() => {
            if (activeCampaignStageConfig) {
              const fiveDragonsAwakened = VALID_DRAGON_IDS.every(
                (id) => profile.campaign.dragons[id]?.unlocked
              );
              void campaignApiService.startStageSession(
                profile.playerId,
                activeCampaignStageConfig.stageId,
                activeCampaignStageConfig.difficulty,
                normalizeNarrativeCampaignState(profile.campaign.narrative),
                fiveDragonsAwakened
              );
            }
            setLastResult(null);
            setMatchKey((k) => k + 1);
            setScreen('gameplay');
          }}
        />
      )}

      {screen === 'result' && lastResult && (
        <MatchResultScreen
          result={lastResult}
          onPlayAgain={() => {
            if (activeCampaignStageConfig) {
              handleStartCampaignStage(
                activeCampaignStageConfig.stageId,
                activeCampaignStageConfig.difficulty
              );
            } else {
              startNewHunt();
            }
          }}
          onNextCampaignStage={handleContinueCampaignStage}
          onGoToTreasures={() => {
            if (activeMultiplayerMatch) {
              multiplayerService.leaveRoom();
              setActiveMultiplayerMatch(null);
            }
            setActiveCampaignStageConfig(null);
            setScreen('treasures');
          }}
          onBackToMenu={() => {
            setActiveCampaignStageConfig(null);
            if (activeMultiplayerMatch) {
              setActiveMultiplayerMatch(null);
              setScreen('multiplayer');
            } else {
              setScreen('menu');
            }
          }}
        />
      )}

      {screen === 'inventory' && (
        <InventoryScreen
          profile={profile}
          initialSlotFilter={inventoryInitialSlot}
          onConsumeInitialSlotFilter={() => setInventoryInitialSlot(null)}
          onEquipItem={handleEquipItem}
          onUnequipSlot={handleUnequipSlot}
          onUpgradeItem={handleUpgradeItem}
          onAscendItem={handleAscendItem}
          onDismantleItem={handleDismantleItem}
          onDismantleDuplicates={handleDismantleDuplicateLv1Items}
          onUseBagItem={handleUseBagItem}
          onOpenDiamondMarket={openDiamondMarket}
          onAutoOrganizeInventory={handleAutoOrganizeInventory}
          onGoToShop={() => setScreen('shop')}
          onGoToTreasures={() => setScreen('treasures')}
          onBack={() => {
            setInventoryInitialSlot(null);
            setScreen('menu');
          }}
        />
      )}

      {screen === 'shop' && (
        <ShopScreen
          profile={profile}
          onBuyMarketItem={handleBuyMarketItem}
          onSellEquipment={handleSellEquipment}
          onSellBagItem={handleSellBagItem}
          onBuybackItem={handleBuybackItem}
          onCraftRecipe={handleCraftRecipe}
          onCombineMaterials={handleCombineMaterials}
          onUpgradeItem={handleUpgradeItem}
          onEnchantEquipment={handleEnchantEquipment}
          onClaimDailyReward={handleClaimDailyReward}
          onBuyChest={handleBuyChest}
          onExchangeCrystalsForCoins={handleExchangeCrystalsForCoins}
          onUseBagItem={handleUseBagItem}
          onUnlockHero={handleUnlockHero}
          onSelectHero={handleSelectHero}
          onOpenBattlePass={() => setScreen('battle_pass')}
          onOpenDiamondMarket={openDiamondMarket}
          initialArea={shopArea}
          crystalSection={diamondMarketSection}
          crystalCategory={diamondMarketCategory}
          onSyncPremiumEconomy={handleSyncPremiumEconomy}
          onGoToPlayerMarket={() => setScreen('professions')}
          onGrantMonetizationRewards={async ({
            coins,
            crystals,
            guaranteedArcaneChests,
            freeHunterChest,
          }) => {
            let rolledItem: EquipmentItem | null = null;
            if ((guaranteedArcaneChests && guaranteedArcaneChests > 0) || freeHunterChest) {
              const allTemplates = Object.values(EQUIPMENT_TEMPLATE_MAP);
              const pool = guaranteedArcaneChests
                ? allTemplates.filter(
                    (t) =>
                      t.rarity === 'raro' ||
                      t.rarity === 'epico' ||
                      t.rarity === 'lendario' ||
                      t.rarity === 'mitico'
                  )
                : allTemplates.filter(
                    (t) =>
                      t.rarity === 'incomum' ||
                      t.rarity === 'raro' ||
                      t.rarity === 'epico' ||
                      t.rarity === 'lendario'
                  );
              const pick =
                pool[Math.floor(Math.random() * pool.length)] ?? allTemplates[0];
              if (pick) {
                rolledItem = instantiateEquipment(pick, 1);
              }
            }
            if (rolledItem) {
              // Baú garantido/grátis também paga o prêmio de raridade:
              // ouro + cristais + chance de skin (só visual).
              const chestCount = guaranteedArcaneChests
                ? Math.max(1, Math.floor(guaranteedArcaneChests))
                : 1;
              const rarity = chestRarityForTier(
                guaranteedArcaneChests ? 'arcane' : 'hunter'
              );
              setProfile((prev) => {
                let next: PlayerProfile = {
                  ...prev,
                  inventory: [rolledItem!, ...prev.inventory],
                };
                for (let i = 0; i < chestCount; i++) {
                  next = applyChestBonusToProfile(
                    next,
                    rollChestBonus(rarity, skinCollectionOf(next))
                  );
                }
                return next;
              });
            }
            if (coins > 0 || crystals > 0) {
              await syncServerEconomyWallet(latestProfileRef.current);
            }
            return rolledItem;
          }}
          onGoToInventory={() => setScreen('inventory')}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'missions' && (
        <MissionsScreen
          profile={profile}
          onClaimMission={handleClaimMission}
          onClaimWeeklyMission={handleClaimWeeklyMission}
          onClaimDailyObjectiveMilestone={handleClaimDailyObjectiveMilestone}
          onClaimDragonChest={handleClaimDragonChest}
          onClaimLoginCalendarDay={handleClaimLoginCalendarDay}
          onOpenFreeDiamonds={() => openDiamondMarket('gratuitos')}
          onOpenExplorationPortal={handleExplorationPortal}
          onOpenJournal={() => {
            setJournalInitialTab('exploration');
            setJournalReturnScreen('missions');
            setScreen('journal');
          }}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'profile' && (
        <ProfileScreen
          profile={profile}
          firebaseUser={firebaseUser}
          onUpdateName={(name) =>
            setProfile((prev) => ({ ...prev, playerName: name }))
          }
          onClaimAchievement={handleClaimAchievement}
          onEquipTitle={handleEquipTitle}
          onEquipItem={handleEquipItem}
          onUnequipSlot={handleUnequipSlot}
          onOpenLogin={() => setLoginModalOpen(true)}
          onOpenGoogleDrive={() => setGoogleDriveOpen(true)}
          onOpenDiamondMarket={openDiamondMarket}
          onEquipCosmetic={handleEquipCosmetic}
          onSaveLoadoutPreset={handleSaveLoadoutPreset}
          onApplyLoadoutPreset={handleApplyLoadoutPreset}
          onSignOut={handleSignOutAccount}
          onRefreshVerification={handleRefreshEmailVerification}
          onBack={() => setScreen('menu')}
        />
      )}

      </Suspense>

      <LoginModal
        open={loginModalOpen}
        onAuthenticated={(user, heroName) => handleCompleteAuth(user, heroName, false)}
        onClose={() => setLoginModalOpen(false)}
      />

      {googleDriveOpen && (
        <Suspense fallback={<ScreenLoadingFallback overlay />}>
          <GoogleDriveBackupModal
            open={googleDriveOpen}
            profile={profile}
            onRestoreBackup={handleApplyCloudProfile}
            onClose={() => setGoogleDriveOpen(false)}
          />
        </Suspense>
      )}

      <TipsAndEventsToast
        notice={activeNotice}
        onDismiss={() => setActiveNotice(null)}
        onMuteKind={(kind: NoticeKind) => {
          setActiveNotice(null);
          handleUpdateSettings(
            kind === 'tip' ? { showTips: false } : { showEvents: false }
          );
        }}
      />

      <MapTransitionOverlay
        transition={mapTransition}
        minDisplayMs={7000}
        tapGuardMs={450}
        onComplete={() => setMapTransition(null)}
      />

      {introOpen && (
        <Suspense fallback={null}>
          <IntroCinematic
            performanceMode={profile.settings.performanceMode}
            onClose={() => {
              markIntroSeen();
              setIntroOpen(false);
            }}
          />
        </Suspense>
      )}

      {settingsOpen && (
        <Suspense fallback={<ScreenLoadingFallback overlay />}>
          <SettingsModal
            settings={profile.settings}
            onUpdateSettings={handleUpdateSettings}
            onResetSave={handleResetSave}
            onReplayIntro={() => {
              setSettingsOpen(false);
              setIntroOpen(true);
            }}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}

      {isAdminVerified && adminModalOpen && (
        <Suspense fallback={<ScreenLoadingFallback overlay />}>
          <AdminCommandCenter
            firebaseUser={firebaseUser}
            onClose={() => setAdminModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Discreet Permanent Global Active Event Indicator on Non-Gameplay Secondary Screens (Menu renders it docked cleanly above footer modes) */}
      {(() => {
        const hasBlockingModalOpen =
          settingsOpen ||
          googleDriveOpen ||
          adminModalOpen ||
          loginModalOpen ||
          season2LockModalOpen ||
          season2UnlockBannerOpen ||
          Boolean(selectedSeasonalEvent) ||
          Boolean(mapTransition);
        const canShowWorldEventOverlay =
          screen !== 'splash' && screen !== 'result' && !hasBlockingModalOpen;

        return (
          <>
            {canShowWorldEventOverlay &&
              screen !== 'gameplay' &&
              screen !== 'menu' &&
              screen !== 'battle_pass' &&
              activeSeasonalEvents.length > 0 && (
                <div
                  className="pointer-events-none fixed z-30"
                  style={{
                    left: 'max(12px, calc(12px + env(safe-area-inset-left, 0px)))',
                    bottom: 'max(12px, calc(12px + env(safe-area-inset-bottom, 0px)))',
                  }}
                >
                  <GlobalActiveEventsIndicator
                    activeEvents={activeSeasonalEvents}
                    serverNowMs={seasonalServerNowMs}
                    variant="lobby"
                    popoverDirection="up"
                    onSelectEvent={setSelectedSeasonalEvent}
                    onOpenChronicles={() => {
                      setSelectedSeasonalEvent(null);
                      setJournalInitialTab('threats');
                      setJournalThreatCoords(null);
                      setScreen('journal');
                    }}
                  />
                </div>
              )}

            {/* One-Time-Per-Occurrence World Alert Banner ("EVENTO MUNDIAL INICIADO!") */}
            <GlobalWorldEventAlert
              event={canShowWorldEventOverlay ? pendingSeasonalWorldAlert : null}
              onViewEvent={(ev) => setSelectedSeasonalEvent(ev)}
              onDismiss={dismissSeasonalWorldAlert}
            />
          </>
        );
      })()}

      {/* Global Seasonal Event Details Modal */}
      {selectedSeasonalEvent && (
      <Suspense fallback={null}>
      <SeasonalEventDetailsModal
        event={selectedSeasonalEvent}
        serverNowMs={seasonalServerNowMs}
        onClose={() => setSelectedSeasonalEvent(null)}
        onOpenEventTreasures={() => {
          setSelectedSeasonalEvent(null);
          openDiamondMarket('vitrine', 'temporadas');
        }}
        onLocateOnMap={(_ev, primaryLocation: EventMapLocation | null) => {
          const coordsKey = primaryLocation?.coordsKey ?? '0,0';
          setSelectedSeasonalEvent(null);
          if (screen === 'gameplay') {
            setGameplayFocusedMapCoords(coordsKey);
            return;
          }
          setJournalInitialTab('threats');
          setJournalThreatCoords(coordsKey);
          setScreen('journal');
        }}
        onParticipate={(_ev, primaryLocation: EventMapLocation | null) => {
          setSelectedSeasonalEvent(null);
          const targetKey = primaryLocation?.coordsKey;
          const unlockedZaaps = new Set(profile.unlockedZaaps ?? getDefaultUnlockedZaaps());
          const targetTile = primaryLocation
            ? getWorldTileByCoords(primaryLocation.coords.x, primaryLocation.coords.y)
            : null;
          if (targetTile && targetKey && targetTile.hasZaap && unlockedZaaps.has(targetKey)) {
            handleWorldZaapTeleport(targetTile);
          } else {
            handleStartOpenWorld();
          }
        }}
        onOpenChronicles={() => {
          setSelectedSeasonalEvent(null);
          if (screen === 'gameplay') {
            if (activeMultiplayerMatch) {
              multiplayerService.leaveRoom();
            }
            setActiveMultiplayerMatch(null);
            setActiveCampaignStageConfig(null);
            setOpenWorldActive(false);
            setOpenWorldInitialSpawn(null);
          }
          setJournalInitialTab('threats');
          setJournalThreatCoords(null);
          setScreen('journal');
        }}
      />
      </Suspense>
      )}

      {/* Season 2 Sequential Progression Lock Modal */}
      {season2LockModalOpen && (
      <Suspense fallback={null}>
      <Season2LockModal
        open={season2LockModalOpen}
        access={
          season2LockAccessOverride ??
          evaluateSeason2Unlock(profile.campaign.narrative, profile.season2)
        }
        onClose={() => {
          setSeason2LockModalOpen(false);
          setSeason2LockAccessOverride(null);
        }}
        onContinueSeason1={() => {
          setSeason2LockModalOpen(false);
          setSeason2LockAccessOverride(null);
          setScreen('campaign');
        }}
      />
      </Suspense>
      )}

      {/* Special Notification when Season 2 is Officially Unlocked */}
      {season2UnlockBannerOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/82 p-3 sm:p-4"
          onClick={() => setSeason2UnlockBannerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Segunda Temporada desbloqueada"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-sky-400/70 bg-gradient-to-b from-[#11192E] to-[#0A0B14] text-slate-100 shadow-[0_0_48px_rgba(56,189,248,0.35)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl border border-sky-400/60 bg-sky-500/20 flex items-center justify-center shrink-0">
                  <Crown className="w-6 h-6 text-amber-300" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-sky-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Conquista Permanente</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-amber-100">
                    {SEASON2_UNLOCK_NOTIFICATION_TITLE}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSeason2UnlockBannerOpen(false)}
                className="min-w-[34px] min-h-[34px] rounded-lg border border-zinc-700 bg-zinc-900/80 hover:bg-zinc-800 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
                aria-label="Fechar notificação"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">
              {SEASON2_UNLOCK_NOTIFICATION_BODY}
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSeason2UnlockBannerOpen(false);
                  handleStartOpenWorld('despertar_dos_ceus');
                }}
                className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-sky-600 via-sky-500 to-amber-400 hover:brightness-110 text-[#090B12] font-display font-extrabold text-sm tracking-wide cursor-pointer"
              >
                Explorar Temporada 2
              </button>
              <button
                type="button"
                onClick={() => setSeason2UnlockBannerOpen(false)}
                className="min-h-[46px] px-4 rounded-xl bg-[#181326] hover:bg-[#231B36] border border-purple-500/30 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Continuar na T1
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
