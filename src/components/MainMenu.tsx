import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  Backpack,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Cloud,
  Coins,
  Compass,
  Crown,
  Egg,
  FileText,
  Flag,
  Flame,
  Gem,
  Globe,
  HardDrive,
  LayoutGrid,
  LifeBuoy,
  Lock,
  LogIn,
  Map as MapIcon,
  Music,
  Hammer,
  Palette,
  ScrollText,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sword,
  Swords,
  Trophy,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { RewardArt } from './RewardArt';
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
import {
  evaluateSeason2Unlock,
  SEASON2_LOCK_MESSAGE,
  withSeason2AdminTestAccess,
} from '../data/season2Progression';
import { buildDailyObjective } from '../data/strategyPhaseOne';
import { resolveHeroVisualLoadout } from '../data/heroVisualLoadout';
import { DRAGON_SKIN_MAP, EMOTE_MAP, getEquippedDragonSkin, getEquippedHeroSkin, skinCollectionOf } from '../data/skins';
import { audioEngine } from '../services/audio';
import type { CloudSyncStatus } from '../services/firebaseLazy';
import { subscribeCloudSyncStatus } from '../services/firebaseLazy';
import { getAccountXpForLevel, getCombinedHeroCombatStats } from '../services/storage';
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
import { InvitePanel } from './InvitePanel';
import { LobbySpinArtStage } from './LobbySpinArtStage';
import { LobbySkinShowcase } from './LobbySkinShowcase';
import { LOBBY_ART_URLS } from './HomeLobbyArt';
import { LobbyNextStepCard } from './LobbyNextStepCard';
import type { ExplorationDestination } from '../data/explorationJournal';


// Lobby C · Trono de Guerra (2026-12-29): herói protagonista, arco de 6
// sobre o JOGAR e o resto na folha Mais. O fundo é a arte pintada do
// herói selecionado (LobbySpinArtStage/HomeLobbyArt, isolado para o giro
// não re-renderizar o menu inteiro a cada movimento do dedo).
// Girar o personagem arrastando desliza entre ângulos da mesma arte
// (três-quartos/perfil dos dois lados). A arte pintada continua sendo o
// lobby; o botão "Ver skin" abre o destaque pintado da skin aplicada
// (o Palco 3D foi reprovado pelo dono em 2026-12-28: modelo blocado em
// primeiro plano não entra no lobby).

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
  /** Credita recompensa de convite/compartilhamento (ouro/cristais). */
  onGrantReward?: (coins: number, crystals: number) => void;
  /** Abre direto na aba Ranking Global (botão Ranking do lobby). */
  onOpenRanking?: () => void;
  /** Guia Visível: portal direto do cartão do próximo passo. */
  onOpenExplorationPortal?: (destination: ExplorationDestination) => void;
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
  onGrantReward,
  onOpenRanking,
  onOpenExplorationPortal,
}: MainMenuProps) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [summaryDrawerOpen, setSummaryDrawerOpen] = useState(false);
  const [skinShowcaseOpen, setSkinShowcaseOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [todayOpen, setTodayOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('local');

  const audioPanelRef = useRef<HTMLDivElement | null>(null);
  const notifPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let unsub: (() => void) | null = null;
    let cancelled = false;
    void subscribeCloudSyncStatus(setCloudStatus).then((fn) => {
      if (cancelled) fn();
      else unsub = fn;
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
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
  const equippedSkin = getEquippedHeroSkin(profile, profile.selectedHeroId);
  const equippedEmote = (() => {
    const id = skinCollectionOf(profile).equippedEmoteId;
    return id ? EMOTE_MAP[id] : undefined;
  })();

  const combatSummary = useMemo(
    () => getCombinedHeroCombatStats(profile, profile.selectedHeroId),
    [profile]
  );
  const equippedLoadout = useMemo(
    () => resolveHeroVisualLoadout(profile.equipped, profile.inventory),
    [profile.equipped, profile.inventory]
  );

  const xpNeeded = getAccountXpForLevel(profile.accountLevel);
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
  // Skin do dragão no palco 3D: a equipada; se não houver, a em par com a
  // skin do herói quando o dragão ativo é o par dela.
  const equippedDragonSkin = activeDragonId
    ? getEquippedDragonSkin(profile, activeDragonId)
    : null;
  const pairedDragonSkin =
    !equippedDragonSkin && equippedSkin?.pairedSkinId && activeDragonId
      ? (DRAGON_SKIN_MAP[equippedSkin.pairedSkinId] ?? null)
      : null;
  const showcaseDragonSkin =
    equippedDragonSkin ??
    (pairedDragonSkin && pairedDragonSkin.dragonId === activeDragonId
      ? pairedDragonSkin
      : null);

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
    // Santuário do Eclipse: no máximo 3 alertas, o resto espera.
    return list.slice(0, 3);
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

  const handleOpenBattlePassScreen = () => {
    audioEngine.playUiClick();
    onNavigate('battle_pass');
  };

  const handleOpenSkinsScreen = () => {
    audioEngine.playUiClick();
    onNavigate('skins');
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

  const handleOpenRanking = () => {
    audioEngine.playUiClick();
    if (onOpenRanking) {
      onOpenRanking();
    } else {
      onNavigate('multiplayer');
    }
  };

  const handleOpenCampaignScreen = () => {
    audioEngine.playUiClick();
    onNavigate('campaign');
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
        // Gama alta (ex.: S25 Ultra): escala máxima já no preset,
        // sem apagar a escolha de 150% do dono ao trocar de preset.
        resolutionScale: 1.5,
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

  // ---- Lobby C · Trono de Guerra (escolha do dono, 2026-12-29) ----
  // Tela principal só com topo enxuto, título, pílula do dia, arco de 6
  // e JOGAR. Todo o resto vive na folha "Mais" (máx. 2 toques), reusando
  // os mesmos handlers — nenhuma função perdida, nada de save/economia.
  const objective = buildDailyObjective(profile);
  const claimableToday =
    objective.claimableMilestones.length + (objective.chest.full ? 1 : 0);
  const pendingContract = objective.contracts.find((c) => !c.done);
  const objectiveLabel =
    pendingContract?.title ??
    (objective.points >= 100 ? 'Objetivo completo' : 'Contratos do dia');
  const prizeText =
    claimableToday === 1
      ? 'PRÊMIO PRONTO'
      : claimableToday > 1
        ? `${claimableToday} prêmio(s) para resgatar`
        : null;
  const moreBadge =
    activeSeasonalEvents.length + readyEggsCount + claimableAchievementsCount;
  const s2Access = withSeason2AdminTestAccess(
    evaluateSeason2Unlock(profile.campaign.narrative, profile.season2),
    isAdmin
  );

  const arcItems: Array<{
    id: string;
    label: string;
    subLabel?: string;
    ariaLabel: string;
    icon: typeof Crown;
    accent: string;
    badge?: number;
    locked?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'battle_pass',
      label: 'Passe',
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.battlePass'].ariaLabel,
      icon: Crown,
      accent: 'text-purple-300',
      badge: bpClaimable,
      onClick: handleOpenBattlePassScreen,
    },
    {
      id: 'skins',
      label: 'Skins',
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.skins'].ariaLabel,
      icon: Palette,
      accent: 'text-fuchsia-300',
      onClick: handleOpenSkinsScreen,
    },
    {
      id: 'missions',
      label: 'Missões',
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.missions'].ariaLabel,
      icon: ScrollText,
      accent: 'text-emerald-300',
      badge: claimableMissionsCount,
      onClick: handleOpenMissionsScreen,
    },
    {
      id: 'journal',
      label: 'Diário',
      ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.journal'].ariaLabel,
      icon: BookOpen,
      accent: 'text-amber-200',
      onClick: handleOpenJournalCodex,
    },
    {
      id: 'season2',
      label: 'Temp. 2',
      subLabel: s2Access.unlocked
        ? `Terr. ${String(profile.season2?.currentTerritoryNumber ?? 6).padStart(2, '0')}`
        : `${s2Access.completedStageCount}/${s2Access.totalRequiredStages}`,
      ariaLabel: s2Access.unlocked
        ? LOBBY_I18N_PT_PT['lobby.right.season2'].ariaLabel
        : `${LOBBY_I18N_PT_PT['lobby.right.season2'].ariaLabel}. ${SEASON2_LOCK_MESSAGE} (${s2Access.completedStageCount}/${s2Access.totalRequiredStages})`,
      icon: Compass,
      accent: 'text-amber-300',
      locked: !s2Access.unlocked,
      onClick: handleOpenSeason2OpenWorld,
    },
    {
      id: 'more',
      label: 'Mais',
      ariaLabel:
        moreBadge > 0
          ? `Abrir menu Mais, ${moreBadge} aviso(s): eventos, ovos prontos e conquistas`
          : 'Abrir menu Mais com todas as outras áreas do jogo',
      icon: LayoutGrid,
      accent: 'text-amber-200',
      badge: moreBadge,
      onClick: () => {
        audioEngine.playUiClick();
        setMoreOpen(true);
      },
    },
  ];

  const combatPower = Math.round(combatSummary.damage + combatSummary.maxHp * 0.2);

  interface MoreItem {
    id: string;
    label: string;
    subLabel?: string;
    ariaLabel: string;
    icon: typeof ShoppingBag;
    accent: string;
    badge?: number;
    href?: string;
    keepOpen?: boolean;
    dataAttr?: string;
    onClick?: () => void;
  }
  const moreSections: Array<{ title: string; items: MoreItem[] }> = [
    {
      title: 'Jogar e mundo',
      items: [
        {
          id: 'shop',
          label: 'Loja',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.left.shop'].ariaLabel,
          icon: ShoppingBag,
          accent: 'text-amber-300',
          onClick: handleOpenShopScreen,
        },
        {
          id: 'campaign',
          label: 'Campanha',
          subLabel: `${campaignPct}%`,
          ariaLabel: LOBBY_I18N_PT_PT['lobby.left.campaign'].ariaLabel,
          icon: Flag,
          accent: 'text-red-300',
          onClick: handleOpenCampaignScreen,
        },
        {
          id: 'multiplayer',
          label: 'Online',
          subLabel: 'Multiplayer',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.right.multiplayer'].ariaLabel,
          icon: Users,
          accent: 'text-purple-300',
          onClick: handleOpenMultiplayerScreen,
        },
        {
          id: 'ranking',
          label: 'Ranking',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.right.ranking'].ariaLabel,
          icon: Trophy,
          accent: 'text-amber-300',
          onClick: handleOpenRanking,
        },
        {
          id: 'world_map',
          label: 'Mapa Mundial',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.worldMap'].ariaLabel,
          icon: Globe,
          accent: 'text-indigo-300',
          onClick: handleOpenWorldMapScreen,
        },
        {
          id: 'events',
          label: 'Ameaças',
          subLabel: 'Eventos',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.left.events'].ariaLabel,
          icon: CalendarDays,
          accent: 'text-rose-300',
          badge: activeSeasonalEvents.length,
          onClick: handleOpenEventsChronicles,
        },
        {
          id: 'invite',
          label: 'Convide e ganhe',
          ariaLabel: 'Convide amigos e ganhe recompensas',
          icon: Share2,
          accent: 'text-amber-300',
          onClick: () => setInviteOpen(true),
        },
      ],
    },
    {
      title: 'Herói e dragão',
      items: [
        {
          id: 'inventory',
          label: 'Inventário',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.inventory'].ariaLabel,
          icon: Backpack,
          accent: 'text-sky-300',
          onClick: handleOpenInventoryAll,
        },
        {
          id: 'equipment',
          label: 'Equip.',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.equipment'].ariaLabel,
          icon: Sword,
          accent: 'text-rose-300',
          onClick: handleOpenEquipmentWeapons,
        },
        {
          id: 'builds',
          label: 'Heróis',
          subLabel: 'Builds',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.builds'].ariaLabel,
          icon: Shield,
          accent: 'text-amber-300',
          onClick: handleOpenHeroBuilds,
        },
        {
          id: 'dragons',
          label: 'Dragões',
          subLabel: `${dragonsHatchedCount}/5`,
          ariaLabel: `${LOBBY_I18N_PT_PT['lobby.right.dragons'].ariaLabel} (${dragonsHatchedCount} de 5)`,
          icon: Flame,
          accent: 'text-orange-400',
          onClick: handleOpenDragonsSanctuary,
        },
        {
          id: 'treasures',
          label: 'Tesouros',
          subLabel: readyEggsCount > 0 ? 'Ovo pronto' : undefined,
          ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.treasures'].ariaLabel,
          icon: Egg,
          accent: 'text-emerald-300',
          badge: readyEggsCount,
          onClick: handleOpenTreasuresSanctuary,
        },
        {
          id: 'professions',
          label: 'Profissões',
          ariaLabel: LOBBY_I18N_PT_PT['lobby.left.professions'].ariaLabel,
          icon: Hammer,
          accent: 'text-amber-300',
          onClick: () => {
            audioEngine.playUiClick();
            onNavigate('professions');
          },
        },
        {
          id: 'skin_showcase',
          label: 'Ver skin',
          subLabel: equippedSkin?.name ?? 'Arte pintada',
          ariaLabel: 'Ver a skin aplicada em destaque na arte pintada',
          icon: Sparkles,
          accent: 'text-amber-300',
          dataAttr: 'data-lobby-skin-showcase-open',
          onClick: () => setSkinShowcaseOpen(true),
        },
        {
          id: 'hero_summary',
          label: 'Herói',
          subLabel: `Poder ${combatPower}`,
          ariaLabel: LOBBY_I18N_PT_PT['lobby.right.heroSummary'].ariaLabel,
          icon: UserIcon,
          accent: 'text-amber-200',
          onClick: () => setSummaryDrawerOpen(true),
        },
        {
          id: 'profile',
          label: 'Perfil',
          subLabel: 'Conquistas',
          ariaLabel:
            claimableAchievementsCount > 0
              ? `Abrir Perfil, ${claimableAchievementsCount} conquista(s) para resgatar`
              : LOBBY_I18N_PT_PT['lobby.top.profile'].ariaLabel,
          icon: Award,
          accent: 'text-amber-200',
          badge: claimableAchievementsCount,
          onClick: handleOpenProfileScreen,
        },
      ],
    },
    {
      title: 'Conta e jogo',
      items: [
        {
          id: 'account',
          label: firebaseUser ? 'Conta' : 'Conta',
          subLabel: firebaseUser
            ? cloudStatus === 'synced'
              ? 'Nuvem ativa'
              : 'Local'
            : 'Entrar',
          ariaLabel: firebaseUser
            ? LOBBY_I18N_PT_PT['lobby.top.accountCloud'].ariaLabel
            : LOBBY_I18N_PT_PT['lobby.top.accountLink'].ariaLabel,
          icon: firebaseUser ? Cloud : LogIn,
          accent: 'text-sky-300',
          onClick: firebaseUser ? handleOpenProfileScreen : handleOpenAccountLoginModal,
        },
        {
          id: 'quality',
          label: 'Gráficos',
          subLabel: qualityLabel,
          ariaLabel: `${LOBBY_I18N_PT_PT['lobby.top.quality'].ariaLabel}: ${qualityLabel}. Toque para trocar`,
          icon: SlidersHorizontal,
          accent: 'text-amber-300',
          keepOpen: true,
          onClick: cycleQualityPreset,
        },
        ...(onOpenGoogleDrive
          ? [
              {
                id: 'backup_drive',
                label: 'Backup',
                subLabel: 'Google Drive',
                ariaLabel: 'Abrir Backup Google Drive',
                icon: HardDrive,
                accent: 'text-sky-300',
                onClick: () => {
                  audioEngine.playUiClick();
                  onOpenGoogleDrive();
                },
              } satisfies MoreItem,
            ]
          : []),
        ...(isAdmin && onOpenAdmin
          ? [
              {
                id: 'admin',
                label: 'Admin',
                ariaLabel: LOBBY_I18N_PT_PT['lobby.top.admin'].ariaLabel,
                icon: ShieldCheck,
                accent: 'text-rose-300',
                onClick: handleOpenAdminPanelModal,
              } satisfies MoreItem,
            ]
          : []),
        {
          id: 'terms',
          label: 'Termos',
          ariaLabel: 'Abrir Termos de uso no site do DARKORIA',
          icon: FileText,
          accent: 'text-slate-300',
          href: 'https://site-darkoria.vercel.app/termos',
        },
        {
          id: 'privacy',
          label: 'Privacidade',
          ariaLabel: 'Abrir Política de Privacidade no site do DARKORIA',
          icon: Shield,
          accent: 'text-slate-300',
          href: 'https://site-darkoria.vercel.app/privacidade',
        },
        {
          id: 'support',
          label: 'Suporte',
          ariaLabel: 'Abrir Suporte no site do DARKORIA',
          icon: LifeBuoy,
          accent: 'text-slate-300',
          href: 'https://site-darkoria.vercel.app/suporte',
        },
      ],
    },
  ];


  // Atalhos da gaveta do herói (tesouros/diário/mapa), como antes.
  const extraBottomItems = [
    {
      id: 'treasures',
      label: LOBBY_I18N_PT_PT['lobby.dock.treasures'].label,
      icon: Egg,
      accent: 'text-emerald-300',
      onClick: handleOpenTreasuresSanctuary,
    },
    {
      id: 'diario',
      label: LOBBY_I18N_PT_PT['lobby.dock.journal'].label,
      icon: BookOpen,
      accent: 'text-amber-200',
      onClick: handleOpenJournalCodex,
    },
    {
      id: 'map',
      label: LOBBY_I18N_PT_PT['lobby.dock.worldMap'].label,
      icon: Globe,
      accent: 'text-indigo-300',
      onClick: handleOpenWorldMapScreen,
    },
  ];

  const runMoreItem = (item: MoreItem) => {
    if (!item.keepOpen) setMoreOpen(false);
    item.onClick?.();
  };

  return (
    <div className="relative h-dvh w-full max-w-[100vw] overflow-hidden box-border text-slate-100">
      {/* Fundo do lobby: arte pintada do herói selecionado. Girar desliza
          entre ângulos da mesma arte — sem cena 3D no lobby. */}
      <LobbySpinArtStage
        heroId={profile.selectedHeroId}
        heroName={hero.name}
        performanceMode={profile.settings.performanceMode}
        skinFilter={equippedSkin?.artFilter}
        skinAccentColor={equippedSkin?.accentColor}
        skinName={equippedSkin?.name}
      />

      <div className="darkoria-eclipse-halo" aria-hidden="true" />
      <div className="darkoria-eclipse-vignette" aria-hidden="true" />

      <div className="hud-root throne-root">
        {/* TOPO ENXUTO: perfil/nível, ouro (Loja), cristais e utilidades
            com micro-rótulo e alvo >= 44px. Sem coroa duplicada: o Passe
            vive no arco. */}
        <header className="throne-header">
          <div className="throne-topbar">
            <div className="throne-wallet">
            <button
              type="button"
              onClick={handleOpenProfileScreen}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.profile'].key}
              className="throne-profile darkoria-btn-press"
              aria-label={`${LOBBY_I18N_PT_PT['lobby.top.profile'].ariaLabel} (${profile.playerName}, nível ${profile.accountLevel})`}
              title={`${profile.playerName} · Nível ${profile.accountLevel} · XP ${xpPct}%`}
            >
              <HeroAvatar
                heroId={profile.selectedHeroId}
                skinFilter={equippedSkin?.artFilter}
                size="sm"
                className="h-[38px] w-[38px] rounded-full border border-[#0b0d14]"
              />
              <span className="throne-level font-mono-num">{profile.accountLevel}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenShopScreen}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.coins'].key}
              className="throne-currency darkoria-btn-press"
              title={LOBBY_I18N_PT_PT['lobby.top.coins'].tooltip}
              aria-label={`${LOBBY_I18N_PT_PT['lobby.top.coins'].ariaLabel} (${profile.coins.toLocaleString('pt-BR')} de ouro)`}
            >
              <RewardArt kind="ouro" className="h-[22px] w-[22px] shrink-0" />
              <span className="font-mono-num truncate font-bold text-amber-50">
                {profile.coins.toLocaleString('pt-BR')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenCrystalMarket}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.crystals'].key}
              className="throne-currency throne-currency-crystal darkoria-btn-press"
              title={LOBBY_I18N_PT_PT['lobby.top.crystals'].tooltip}
              aria-label={`${LOBBY_I18N_PT_PT['lobby.top.crystals'].ariaLabel} (${profile.crystals.toLocaleString('pt-BR')} cristais)`}
            >
              <RewardArt kind="cristal" className="h-[22px] w-[22px] shrink-0" />
              <span
                data-hud-diamonds=""
                className="font-mono-num truncate font-bold text-sky-100"
              >
                {profile.crystals.toLocaleString('pt-BR')}
              </span>
            </button>

            </div>
            <div className="throne-utils">
              <div className="relative shrink-0" ref={notifPanelRef}>
                <button
                  type="button"
                  onClick={handleToggleNotificationsPanel}
                  data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.notifications'].key}
                  className="throne-util darkoria-btn-press"
                  title={LOBBY_I18N_PT_PT['lobby.top.notifications'].tooltip}
                  aria-label={
                    notifications.length > 0
                      ? `Avisos, ${notifications.length} pendência(s)`
                      : 'Avisos, nenhuma pendência'
                  }
                  aria-expanded={notificationsOpen}
                >
                  <Bell className="h-[18px] w-[18px] shrink-0 text-amber-100" />
                  <span>Avisos</span>
                  {notifications.length > 0 && (
                    <span className="hud-badge font-mono-num">
                      {notifications.length > 99 ? '99+' : notifications.length}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="throne-panel animate-darkoria-modal-in">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="font-display text-xs font-bold tracking-wider text-amber-200">
                        AVISOS
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotificationsOpen(false)}
                        className="throne-panel-close"
                        aria-label="Fechar avisos"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="py-2 text-xs text-slate-400">
                        Nenhuma pendência no momento. Bom combate, caçador!
                      </p>
                    ) : (
                      <div className="max-h-60 space-y-1.5 overflow-y-auto">
                        {notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotificationsOpen(false);
                              handleNotificationTarget(n.target);
                            }}
                            className="w-full cursor-pointer rounded-lg border border-amber-500/20 bg-[#171A2B] p-2 text-left transition-colors hover:border-amber-400/50 hover:bg-[#232840]"
                          >
                            <div className="text-xs font-semibold text-amber-100">{n.title}</div>
                            <div className="mt-0.5 text-[11px] text-slate-300">{n.detail}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="relative shrink-0" ref={audioPanelRef}>
                <button
                  type="button"
                  onClick={handleToggleAudioPanel}
                  data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.audio'].key}
                  className="throne-util darkoria-btn-press"
                  title={LOBBY_I18N_PT_PT['lobby.top.audio'].tooltip}
                  aria-label={isAudioMuted ? 'Som, tudo mudo' : 'Som, música e efeitos'}
                  aria-expanded={audioPanelOpen}
                >
                  {isAudioMuted ? (
                    <VolumeX className="h-[18px] w-[18px] shrink-0 text-slate-400" />
                  ) : (
                    <Volume2 className="h-[18px] w-[18px] shrink-0 text-amber-200" />
                  )}
                  <span>Som</span>
                </button>

                {audioPanelOpen && (
                  <div className="throne-panel animate-darkoria-modal-in space-y-3">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="font-display text-xs font-bold tracking-wider text-amber-200">
                        SOM
                      </span>
                      <button
                        type="button"
                        onClick={() => setAudioPanelOpen(false)}
                        className="throne-panel-close"
                        aria-label="Fechar painel de som"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-200">
                          <Music className="h-3.5 w-3.5 text-amber-300" />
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
                          className={`min-h-[44px] cursor-pointer rounded px-3 text-[11px] font-bold ${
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
                        className="w-full cursor-pointer accent-amber-400"
                        aria-label="Volume da música"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-200">
                          <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                          Efeitos
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ sfxEnabled: !profile.settings.sfxEnabled })
                          }
                          className={`min-h-[44px] cursor-pointer rounded px-3 text-[11px] font-bold ${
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
                        className="w-full cursor-pointer accent-amber-400"
                        aria-label="Volume dos efeitos"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleOpenSettingsModal}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.settings'].key}
                className="throne-util darkoria-btn-press"
                title={LOBBY_I18N_PT_PT['lobby.top.settings'].tooltip}
                aria-label={LOBBY_I18N_PT_PT['lobby.top.settings'].ariaLabel}
              >
                <Settings className="h-[18px] w-[18px] shrink-0 text-amber-100" />
                <span>Opções</span>
              </button>
            </div>
          </div>

          {/* Título dourado sem placa + pílula do objetivo do dia. */}
          <div className="throne-title-row">
            <h1 className="throne-title font-display darkoria-ref-logo">DARKORIA</h1>
              {!firebaseUser && (
                <button
                  type="button"
                  onClick={handleOpenAccountLoginModal}
                  data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.accountLink'].key}
                  className="throne-util throne-util-wide throne-top-extra darkoria-btn-press"
                  title={LOBBY_I18N_PT_PT['lobby.top.accountLink'].tooltip}
                  aria-label={LOBBY_I18N_PT_PT['lobby.top.accountLink'].ariaLabel}
                >
                  <LogIn className="h-[18px] w-[18px] shrink-0 text-amber-200" />
                  <span>Conta</span>
                </button>
              )}

              {isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={handleOpenAdminPanelModal}
                  data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.admin'].key}
                  className="throne-util throne-top-extra darkoria-btn-press"
                  title={LOBBY_I18N_PT_PT['lobby.top.admin'].tooltip}
                  aria-label={LOBBY_I18N_PT_PT['lobby.top.admin'].ariaLabel}
                >
                  <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-rose-200" />
                  <span>Admin</span>
                </button>
              )}

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setTodayOpen(true);
              }}
              className="throne-pill darkoria-btn-press"
              aria-label={`Objetivo do dia: ${objectiveLabel}, ${objective.points} de 100 pontos${prizeText ? `. ${prizeText}` : ''}. Toque para ver o próximo passo`}
            >
              <ScrollText className="h-4 w-4 shrink-0 text-orange-300" />
              <span className="min-w-0 truncate">
                HOJE · {objectiveLabel} · {objective.points}/100
              </span>
              {prizeText && <span className="throne-pill-prize">{prizeText}</span>}
            </button>
          </div>
        </header>

        {/* Meio livre: herói/dragão protagonistas e giro por arrasto. */}
        <div className="throne-middle" aria-hidden="true" />

        {/* TRONO: arco de 6 sobre o JOGAR; Mundo Aberto/mapa logo abaixo
            no retrato e cartão à esquerda na paisagem. */}
        <footer className="throne-footer">
          <nav className="throne-arc" aria-label="Áreas principais do lobby">
            <div className="throne-arc-group throne-arc-left">
              {arcItems.slice(0, 3).map((item, idx) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className={`throne-arc-btn throne-arc-pos-${idx} darkoria-btn-press`}
                    aria-label={item.ariaLabel}
                  >
                    <span className="relative shrink-0">
                      <Icon className={`h-[22px] w-[22px] ${item.accent}`} />
                      {item.locked && (
                        <Lock
                          className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-[#090B14] p-[1px] text-amber-200"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="throne-arc-label">{item.label}</span>
                    {item.subLabel && (
                      <span className="throne-arc-sub font-mono-num">{item.subLabel}</span>
                    )}
                    {item.badge && item.badge > 0 ? (
                      <span className="hud-badge font-mono-num">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="throne-arc-group throne-arc-right">
              {arcItems.slice(3).map((item, idx) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className={`throne-arc-btn throne-arc-pos-${idx + 3} darkoria-btn-press`}
                    aria-label={item.ariaLabel}
                    aria-haspopup={item.id === 'more' ? 'dialog' : undefined}
                  >
                    <span className="relative shrink-0">
                      <Icon className={`h-[22px] w-[22px] ${item.accent}`} />
                      {item.locked && (
                        <Lock
                          className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-[#090B14] p-[1px] text-amber-200"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="throne-arc-label">{item.label}</span>
                    {item.subLabel && (
                      <span className="throne-arc-sub font-mono-num">{item.subLabel}</span>
                    )}
                    {item.badge && item.badge > 0 ? (
                      <span className="hud-badge font-mono-num">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </nav>

          <button
            type="button"
            onClick={handleStartPlay}
            data-i18n-key={LOBBY_I18N_PT_PT['lobby.cta.play'].key}
            title={LOBBY_I18N_PT_PT['lobby.cta.play'].tooltip}
            aria-label={`${LOBBY_I18N_PT_PT['lobby.cta.play'].ariaLabel}: ${map.name}`}
            className="throne-play darkoria-ref-cta-gold"
          >
            <span
              className="animate-darkoria-sheen pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/40 to-transparent"
              aria-hidden="true"
            />
            <Swords className="relative z-10 h-6 w-6 shrink-0 stroke-[2.4]" />
            <span className="relative z-10">{LOBBY_I18N_PT_PT['lobby.cta.play'].label}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setModeOpen(true);
            }}
            className="throne-world darkoria-btn-press"
            aria-label={`Mundo Aberto e mapa atual: ${map.name}. Toque para entrar no Mundo Aberto ou trocar de mapa`}
            aria-haspopup="dialog"
          >
            <MapIcon className="h-[18px] w-[18px] shrink-0 text-sky-300" />
            <span className="min-w-0 flex-1 truncate text-left">
              <span className="font-display font-extrabold tracking-wide text-sky-50">
                Mundo Aberto
              </span>
              <span className="text-slate-300"> · {map.name}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-sky-200/90" />
          </button>
        </footer>
      </div>

      {/* Gaveta existente do resumo do herói (abre pela folha Mais). */}
      {summaryDrawerOpen && (
        <div
          className="animate-darkoria-modal-in fixed right-3 top-[66px] z-[70] w-[268px] max-w-[calc(100vw-24px)] space-y-2.5 rounded-xl border border-amber-400/55 bg-[#0D101B]/95 p-3.5 shadow-2xl"
          role="dialog"
          aria-label="Resumo do Herói e Campanha"
        >
          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
            <div className="min-w-0">
              <div className="font-display truncate text-sm font-bold text-amber-200">
                {hero.name} · Nv.{profile.heroLevels[hero.id] ?? 1}
              </div>
              <div className="truncate text-[10px]" style={{ color: equippedTitle.color }}>
                {hero.role} · {equippedTitle.name}
                {equippedEmote ? ` ${equippedEmote.symbol}` : ''}
              </div>
              {equippedSkin && (
                <div className="truncate text-[10px]" style={{ color: equippedSkin.accentColor }}>
                  Skin: {equippedSkin.name}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSummaryDrawerOpen(false)}
              className="throne-panel-close"
              aria-label="Fechar resumo"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="font-mono-num grid grid-cols-3 gap-1.5 text-[11px] text-slate-200">
            <div className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-center">
              <div className="text-[9px] text-slate-400">HP</div>
              <div className="font-bold">{Math.round(combatSummary.maxHp)}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-center">
              <div className="text-[9px] text-slate-400">ATQ</div>
              <div className="font-bold">{Math.round(combatSummary.damage)}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-center">
              <div className="text-[9px] text-slate-400">DEF</div>
              <div className="font-bold">{Math.round(combatSummary.armor * 100)}%</div>
            </div>
          </div>

          {equippedLoadout?.weapon && (
            <div className="truncate text-[11px] text-rose-200/95">
              Arma: <span className="font-semibold">{equippedLoadout.weapon.name}</span>
            </div>
          )}

          {activeDragonDef && activeDragonProgress && (
            <div className="flex items-center gap-2 rounded-lg border border-orange-500/35 bg-[#1A1216] p-2">
              <img
                src={activeDragonDef.dragonImageUrl}
                alt={activeDragonDef.dragonName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-md border border-amber-400/50 object-cover"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-amber-100">
                  {activeDragonDef.dragonName}
                </div>
                <div className="truncate text-[10px] text-slate-300">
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
            className="darkoria-btn-press font-display flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-lg border border-amber-400/60 bg-gradient-to-r from-[#5C1A1B] to-[#9A3412] px-3 py-1.5 text-xs font-bold text-amber-100"
          >
            <span>{isLegendComplete ? 'Desafio Final: Azrak' : 'Continuar Campanha'}</span>
            <ChevronRight className="h-4 w-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setSummaryDrawerOpen(false);
              onNavigate('campaign');
            }}
            className="darkoria-btn-press flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-lg border border-amber-400/35 bg-[#1A1426] px-3 py-1 text-[11px] font-semibold text-amber-200"
          >
            <span>Fases da Campanha</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </button>

          <div className="flex items-center justify-between px-0.5 text-[10px] text-slate-300">
            <span>Campanha</span>
            <span className="font-mono-num font-bold text-amber-200">{campaignPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full border border-white/10 bg-black/75">
            <div
              className="h-full bg-gradient-to-r from-red-600 via-amber-400 to-yellow-200"
              style={{ width: `${Math.max(3, campaignPct)}%` }}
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
                  className="darkoria-ref-bevel-btn flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1"
                >
                  <Icon className={`h-3.5 w-3.5 ${item.accent}`} />
                  <span className="font-display text-[10px] font-bold tracking-wide text-slate-200">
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
              className="darkoria-btn-press flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-400/35 bg-[#131928] px-2 py-1 text-[11px] font-semibold text-sky-200"
            >
              <HardDrive className="h-3.5 w-3.5 text-sky-300" />
              <span>Backup Google Drive</span>
            </button>
          )}
        </div>
      )}

      {/* Folha do dia: próximo passo com portal direto e baú intactos. */}
      {todayOpen && (
        <div className="throne-sheet-backdrop" role="dialog" aria-modal="true" aria-label="Objetivo do dia e próximo passo">
          <button
            type="button"
            className="throne-sheet-scrim"
            aria-label="Fechar objetivo do dia"
            onClick={() => setTodayOpen(false)}
          />
          <div className="throne-sheet animate-darkoria-modal-in">
            <div className="throne-sheet-head">
              <div className="min-w-0">
                <h2 className="font-display truncate text-base font-extrabold text-amber-100">
                  Hoje · {objective.points}/100
                </h2>
                <p className="truncate text-[11px] text-slate-300">
                  {objectiveLabel}
                  {prizeText ? ` · ${prizeText}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTodayOpen(false)}
                className="throne-panel-close"
                aria-label="Fechar objetivo do dia"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <LobbyNextStepCard
              profile={profile}
              onNavigate={(screen) => {
                setTodayOpen(false);
                onNavigate(screen);
              }}
              onOpenExplorationPortal={
                onOpenExplorationPortal
                  ? (destination) => {
                      setTodayOpen(false);
                      onOpenExplorationPortal(destination);
                    }
                  : undefined
              }
            />
            <button
              type="button"
              onClick={() => {
                setTodayOpen(false);
                handleOpenMissionsScreen();
              }}
              className="darkoria-btn-press font-display flex min-h-[48px] w-full cursor-pointer items-center justify-between rounded-xl border border-amber-400/45 bg-[#171A2B] px-3 text-sm font-bold text-amber-100"
            >
              <span>Contratos e Baú do Dragão em Missões</span>
              <ChevronRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      )}

      {/* Folha de modo: Mundo Aberto ou trocar o mapa da caçada. */}
      {modeOpen && (
        <div className="throne-sheet-backdrop" role="dialog" aria-modal="true" aria-label="Mundo Aberto e mapa">
          <button
            type="button"
            className="throne-sheet-scrim"
            aria-label="Fechar Mundo Aberto e mapa"
            onClick={() => setModeOpen(false)}
          />
          <div className="throne-sheet animate-darkoria-modal-in">
            <div className="throne-sheet-head">
              <div className="min-w-0">
                <h2 className="font-display truncate text-base font-extrabold text-amber-100">
                  Mundo Aberto · {map.name}
                </h2>
                <p className="truncate text-[11px] text-slate-300">
                  Mapa atual da caçada: {map.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModeOpen(false)}
                className="throne-panel-close"
                aria-label="Fechar Mundo Aberto e mapa"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleEnterOpenWorld}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].key}
              title={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].tooltip}
              aria-label={LOBBY_I18N_PT_PT['lobby.modes.openWorld'].ariaLabel}
              className="darkoria-btn-press darkoria-ref-banner-blue flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3"
            >
              <span className="flex min-w-0 items-center gap-2">
                <MapIcon className="h-5 w-5 shrink-0 text-sky-300" />
                <span className="font-display truncate text-sm font-extrabold tracking-wide text-sky-50">
                  Entrar no Mundo Aberto
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-sky-200" />
            </button>
            <button
              type="button"
              onClick={handleOpenMapModeSelector}
              data-i18n-key={LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].key}
              title={`${LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].tooltip} (${map.name})`}
              aria-label={`${LOBBY_I18N_PT_PT['lobby.modes.mapSelector'].ariaLabel}: ${map.name}`}
              className="darkoria-btn-press darkoria-ref-banner-forest flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Swords className="h-5 w-5 shrink-0 text-amber-300" />
                <span className="font-display truncate text-sm font-extrabold tracking-wide text-amber-50">
                  Trocar mapa · {map.name}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-amber-200" />
            </button>
          </div>
        </div>
      )}

      {/* Folha Mais: todo o resto do jogo, grade de 3 colunas rolável. */}
      {moreOpen && (
        <div className="throne-sheet-backdrop" role="dialog" aria-modal="true" aria-label="Menu Mais">
          <button
            type="button"
            className="throne-sheet-scrim"
            aria-label="Fechar menu Mais"
            onClick={() => setMoreOpen(false)}
          />
          <div className="throne-sheet throne-sheet-more animate-darkoria-modal-in">
            <div className="throne-sheet-head">
              <div className="min-w-0">
                <h2 className="font-display truncate text-base font-extrabold text-amber-100">
                  Mais
                </h2>
                <p className="truncate text-[11px] text-slate-300">
                  {hero.name} · Nv.{profile.accountLevel} · Poder {combatPower}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="throne-panel-close"
                aria-label="Fechar menu Mais"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="throne-more-scroll">
              {activeSeasonalEvents.length > 0 && (
                <div className="min-w-0">
                  <GlobalActiveEventsIndicator
                    activeEvents={activeSeasonalEvents}
                    serverNowMs={seasonalServerNowMs}
                    variant="lobby"
                    popoverDirection="down"
                    onSelectEvent={(ev) => {
                      setMoreOpen(false);
                      if (onSelectSeasonalEvent) {
                        onSelectSeasonalEvent(ev);
                      } else {
                        handleOpenEventsChronicles();
                      }
                    }}
                    onOpenChronicles={() => {
                      setMoreOpen(false);
                      if (onOpenEventChronicles) {
                        onOpenEventChronicles();
                      } else {
                        handleOpenEventsChronicles();
                      }
                    }}
                  />
                </div>
              )}

              {moreSections.map((section) => (
                <section key={section.title} aria-label={section.title}>
                  <h3 className="throne-more-title">{section.title}</h3>
                  <div className="throne-more-grid">
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const inner = (
                        <>
                          <Icon className={`h-[22px] w-[22px] shrink-0 ${item.accent}`} />
                          <span className="throne-more-label">{item.label}</span>
                          {item.subLabel && (
                            <span className="throne-more-sub">{item.subLabel}</span>
                          )}
                          {item.badge && item.badge > 0 ? (
                            <span className="hud-badge font-mono-num">
                              {item.badge > 99 ? '99+' : item.badge}
                            </span>
                          ) : null}
                        </>
                      );
                      const extraProps = item.dataAttr
                        ? { [item.dataAttr]: '' }
                        : {};
                      return item.href ? (
                        <a
                          key={item.id}
                          href={item.href}
                          target="_blank"
                          rel="noreferrer"
                          className="throne-more-cell darkoria-btn-press"
                          aria-label={item.ariaLabel}
                          {...extraProps}
                        >
                          {inner}
                        </a>
                      ) : (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => runMoreItem(item)}
                          className="throne-more-cell darkoria-btn-press"
                          aria-label={item.ariaLabel}
                          {...extraProps}
                        >
                          {inner}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
      )}

      {skinShowcaseOpen && (
        <LobbySkinShowcase
          heroName={hero.name}
          heroArtImage={LOBBY_ART_URLS[profile.selectedHeroId]}
          heroSkin={equippedSkin}
          dragonName={activeDragonDef?.dragonName ?? null}
          dragonSkin={showcaseDragonSkin}
          onClose={() => setSkinShowcaseOpen(false)}
          onOpenSkins={() => {
            setSkinShowcaseOpen(false);
            onNavigate('skins');
          }}
        />
      )}

      {inviteOpen && (
        <InvitePanel
          playerId={firebaseUser?.uid ?? profile.playerId}
          onClose={() => setInviteOpen(false)}
          onGrantReward={(coins, crystals) => onGrantReward?.(coins, crystals)}
        />
      )}
    </div>
  );
}
