import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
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
  Flag,
  Flame,
  Gem,
  Globe,
  HardDrive,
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
import { buildExplorationJournal } from '../data/explorationJournal';
import { buildDailyObjective, buildDragonJourney } from '../data/strategyPhaseOne';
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


// O fundo do lobby é a arte pintada do herói selecionado
// (LobbySpinArtStage/HomeLobbyArt, isolado para o giro não re-renderizar
// o menu inteiro a cada movimento do dedo).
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
      id: 'skins',
      i18nKey: 'lobby.left.skins',
      label: LOBBY_I18N_PT_PT['lobby.left.skins'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.skins'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.left.skins'].tooltip,
      icon: Palette,
      accent: 'text-fuchsia-300',
      rimClass: 'darkoria-ref-rim-violet',
      onClick: handleOpenSkinsScreen,
    },
    {
      id: 'professions',
      i18nKey: 'lobby.left.professions',
      label: LOBBY_I18N_PT_PT['lobby.left.professions'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.professions'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.left.professions'].tooltip,
      icon: Hammer,
      accent: 'text-amber-300',
      rimClass: 'darkoria-ref-rim-violet',
      onClick: () => { audioEngine.playUiClick(); onNavigate('professions'); },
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
    {
      id: 'campaign',
      i18nKey: 'lobby.left.campaign',
      label: LOBBY_I18N_PT_PT['lobby.left.campaign'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.left.campaign'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.left.campaign'].tooltip,
      icon: Flag,
      accent: 'text-red-300',
      rimClass: 'darkoria-ref-rim-rose',
      onClick: handleOpenCampaignScreen,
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
      icon: Egg,
      accent: 'text-emerald-300',
      onClick: handleOpenTreasuresSanctuary,
    },
    {
      id: 'diario',
      i18nKey: 'lobby.dock.journal',
      label: LOBBY_I18N_PT_PT['lobby.dock.journal'].label,
      ariaLabel: LOBBY_I18N_PT_PT['lobby.dock.journal'].ariaLabel,
      tooltip: LOBBY_I18N_PT_PT['lobby.dock.journal'].tooltip,
      icon: BookOpen,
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
          sobre o círculo de invocação, dragão atrás à esquerda). Girar
          desliza entre ângulos da mesma arte — sem cena 3D no lobby. */}
      <LobbySpinArtStage
        heroId={profile.selectedHeroId}
        heroName={hero.name}
        performanceMode={profile.settings.performanceMode}
        skinFilter={equippedSkin?.artFilter}
        skinAccentColor={equippedSkin?.accentColor}
        skinName={equippedSkin?.name}
      />

      {/* Santuário do Eclipse (conceito do Claude): halo do eclipse atrás
          do herói, vinheta em camadas e brasas da arte — o herói pintado
          segue sendo o maior elemento da tela, sem tocar no giro 360. */}
      <div className="darkoria-eclipse-halo" aria-hidden="true" />
      <div className="darkoria-eclipse-vignette" aria-hidden="true" />

      <div className="hud-root">
      {/* TOP REGION: Reference-Matched Circular Avatar + Beveled Currencies + Utility Square Buttons */}
      <header
        className="relative z-30 pointer-events-auto w-full min-w-0 bg-gradient-to-b from-[#07080F]/68 via-[#090B14]/24 to-transparent"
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
                skinFilter={equippedSkin?.artFilter}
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
                <button
                  type="button"
                  onClick={handleOpenShopScreen}
                  data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.coins'].key}
                  className="darkoria-ref-plaque darkoria-btn-press flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-sm min-w-0 cursor-pointer"
                  title={LOBBY_I18N_PT_PT['lobby.top.coins'].tooltip}
                  aria-label={LOBBY_I18N_PT_PT['lobby.top.coins'].ariaLabel}
                >
                  <RewardArt kind="ouro" className="w-5 h-5 sm:w-6 sm:h-6" />
                  <span className="font-mono-num font-bold text-amber-50 truncate">
                    {profile.coins.toLocaleString('pt-BR')}
                  </span>
                </button>

                {/* Cristais (Preserva sincronização data-hud-diamonds) */}
                <button
                  type="button"
                  onClick={handleOpenCrystalMarket}
                  data-i18n-key={LOBBY_I18N_PT_PT['lobby.top.crystals'].key}
                  className="darkoria-ref-plaque darkoria-ref-rim-cyan darkoria-btn-press flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-sm cursor-pointer min-w-0"
                  title={LOBBY_I18N_PT_PT['lobby.top.crystals'].tooltip}
                  aria-label={LOBBY_I18N_PT_PT['lobby.top.crystals'].ariaLabel}
                >
                  <RewardArt kind="cristal" className="w-5 h-5 sm:w-6 sm:h-6" />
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
                <span className="font-mono-num text-[9px] font-bold text-slate-300 whitespace-nowrap">Nv. {profile.accountLevel} · XP {xpPct}%</span>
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
                className={`hud-btn darkoria-ref-glass-btn ${item.rimClass} group hover:z-30 focus-visible:z-30 md:w-[144px] md:px-3 flex flex-col md:flex-row items-center justify-center md:justify-start gap-0.5 md:gap-2.5 cursor-pointer`}
                title={item.tooltip}
                aria-label={item.ariaLabel}
              >
                <Icon className={`w-5 h-5 shrink-0 ${item.accent}`} />
                <span className="font-display text-[8.5px] md:text-[11px] font-bold tracking-normal text-slate-100 group-hover:text-amber-100 whitespace-nowrap truncate max-w-full px-0.5 text-center">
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
          <div className="lobby-title-plaque flex flex-col items-center rounded-2xl px-3 py-1.5">
          <h1 className="font-display darkoria-ref-logo text-center text-[24px] min-[390px]:text-[28px] sm:text-3xl lg:text-4xl font-extrabold tracking-[0.11em] sm:tracking-[0.16em] leading-none select-none max-w-full truncate">
            DARKORIA
          </h1>
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            aria-label="Convide amigos e ganhe recompensas"
            title="Convide e ganhe"
            className="darkoria-ref-glass-btn darkoria-ref-rim-gold pointer-events-auto mt-1 flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[11px] font-bold text-amber-100 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0 text-amber-300" />
            Convide e ganhe
          </button>
          </div>
          {/* Jornada/objetivo/exploração NÃO ficam aqui: empilhados sob o
              título, cobriam a testa/rosto do herói (foto do dono em
              2026-12-26). Vivem na faixa compacta do rodapé, acima dos
              botões de jogar — rosto e dragão livres. */}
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
            className={`hud-btn darkoria-ref-glass-btn darkoria-ref-rim-gold lg:w-[134px] lg:px-3 flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-0.5 lg:gap-2 cursor-pointer ${
              summaryDrawerOpen ? 'brightness-125' : ''
            }`}
            title={LOBBY_I18N_PT_PT['lobby.right.heroSummary'].tooltip}
            aria-label={LOBBY_I18N_PT_PT['lobby.right.heroSummary'].ariaLabel}
            aria-expanded={summaryDrawerOpen}
          >
            <UserIcon className="w-5 h-5 shrink-0 text-amber-200" />
            <span className="font-display text-[8.5px] lg:text-[11px] font-bold tracking-normal max-w-full px-0.5 text-center truncate text-amber-100 whitespace-nowrap truncate">
              Herói · {combatPower}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenMultiplayerScreen}
            data-i18n-key={LOBBY_I18N_PT_PT['lobby.right.multiplayer'].key}
            className="hud-btn darkoria-ref-glass-btn darkoria-ref-rim-violet lg:w-[134px] lg:px-3 flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-0.5 lg:gap-2 cursor-pointer"
            title={LOBBY_I18N_PT_PT['lobby.right.multiplayer'].tooltip}
            aria-label={LOBBY_I18N_PT_PT['lobby.right.multiplayer'].ariaLabel}
          >
            <Users className="w-5 h-5 shrink-0 text-purple-300" />
            <span className="font-display text-[8.5px] lg:text-[11px] font-bold tracking-normal max-w-full px-0.5 text-center truncate text-purple-100 whitespace-nowrap">
              {LOBBY_I18N_PT_PT['lobby.right.multiplayer'].label}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenRanking}
            data-i18n-key={LOBBY_I18N_PT_PT['lobby.right.ranking'].key}
            className="hud-btn darkoria-ref-glass-btn darkoria-ref-rim-gold lg:w-[134px] lg:px-3 flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-0.5 lg:gap-2 cursor-pointer"
            title={LOBBY_I18N_PT_PT['lobby.right.ranking'].tooltip}
            aria-label={LOBBY_I18N_PT_PT['lobby.right.ranking'].ariaLabel}
          >
            <Trophy className="w-5 h-5 shrink-0 text-amber-300" />
            <span className="font-display text-[8.5px] lg:text-[11px] font-bold tracking-normal max-w-full px-0.5 text-center truncate text-amber-100 whitespace-nowrap">
              {LOBBY_I18N_PT_PT['lobby.right.ranking'].label}
            </span>
          </button>

          {(() => {
            const s2Access = withSeason2AdminTestAccess(
              evaluateSeason2Unlock(profile.campaign.narrative, profile.season2),
              isAdmin
            );
            return (
              <button
                type="button"
                onClick={handleOpenSeason2OpenWorld}
                data-i18n-key={LOBBY_I18N_PT_PT['lobby.right.season2'].key}
                className={`hud-btn darkoria-ref-glass-btn lg:w-[134px] lg:px-3 flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-0.5 lg:gap-2 cursor-pointer ${
                  s2Access.unlocked ? 'darkoria-ref-rim-gold text-amber-200' : 'text-amber-100/90'
                }`}
                title={
                  s2Access.adminTestAccess
                    ? 'Acesso de teste liberado para administrador'
                    : s2Access.unlocked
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
                <span className="font-display text-[8.5px] lg:text-[11px] font-bold tracking-normal max-w-full px-0.5 text-center truncate whitespace-nowrap">
                  {s2Access.unlocked
                    ? `Temp. 2 · ${String(profile.season2?.currentTerritoryNumber ?? 6).padStart(2, '0')}`
                    : `Temp. 2 · ${s2Access.completedStageCount}/${s2Access.totalRequiredStages}`}
                </span>
              </button>
            );
          })()}

          <button
            type="button"
            onClick={handleOpenDragonsSanctuary}
            data-i18n-key={LOBBY_I18N_PT_PT['lobby.right.dragons'].key}
            className="hud-btn darkoria-ref-glass-btn darkoria-ref-rim-orange lg:w-[134px] lg:px-3 flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-0.5 lg:gap-2 cursor-pointer"
            title={LOBBY_I18N_PT_PT['lobby.right.dragons'].tooltip}
            aria-label={LOBBY_I18N_PT_PT['lobby.right.dragons'].ariaLabel}
          >
            <Flame className="w-5 h-5 shrink-0 text-orange-400" />
            <span className="font-display text-[8.5px] lg:text-[11px] font-bold tracking-normal text-orange-100 whitespace-nowrap max-w-full px-0.5 text-center truncate">
              Dragões {dragonsHatchedCount}/5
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
                {equippedEmote ? ` ${equippedEmote.symbol}` : ''}
              </div>
              {equippedSkin && (
                <div className="text-[10px] truncate" style={{ color: equippedSkin.accentColor }}>
                  Skin: {equippedSkin.name}
                </div>
              )}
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

      {!firebaseUser && (profile.stats?.matchesPlayed ?? 0) > 0 && (
        <div className="relative z-30 mx-auto w-full max-w-md px-3 pb-2 pointer-events-auto">
          <button type="button" onClick={onOpenLogin}
            className="w-full min-h-[40px] rounded-xl bg-[#140F22]/95 border border-amber-400/50 text-amber-100 text-xs font-bold cursor-pointer">
            Vincule sua conta para não perder seu progresso
          </button>
        </div>
      )}

      {/* BOTTOM REGION: Clear Mode Banners + INVENTÁRIO/EQUIP./BUILDS + Gold JOGAR CTA */}
      <footer className="relative z-30 w-full min-w-0 pointer-events-none bg-gradient-to-t from-[#06070C]/74 via-[#080A12]/38 to-transparent">
        <div className="hud-bottom-dock max-w-[1440px] mx-auto w-full sm:px-5 pt-1">
          {/* Guia Visível: próximo passo sempre na tela, sem abrir menu.
              Fica acima da faixa de progresso e do JOGAR, nos dois sentidos. */}
          <div className="lobby-footer-top flex w-full flex-col items-center gap-2">
          {/* Faixa da skin no fluxo do rodapé (foto do dono 2026-12-29):
              placa e Ver skin lado a lado, nunca sobre o cartão do baú
              nem sobre o botão ABRIR. */}
          <div className="mx-auto flex w-full max-w-xl items-center gap-2 px-2 sm:px-0">
            {equippedSkin ? (
              <div
                data-lobby-skin-plaque=""
                className="lobby-skin-plaque pointer-events-none flex min-h-[40px] min-w-0 flex-1 items-center gap-1.5 rounded-full border bg-black/65 px-3 py-1.5 text-[11px] font-bold"
                style={{
                  color: equippedSkin.accentColor ?? '#fde68a',
                  borderColor: `${equippedSkin.accentColor ?? '#f59e0b'}66`,
                }}
              >
                <Palette className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{equippedSkin.name}</span>
              </div>
            ) : (
              <div className="min-w-0 flex-1" aria-hidden="true" />
            )}
            <button
              type="button"
              onClick={() => setSkinShowcaseOpen(true)}
              data-lobby-skin-showcase-open=""
              className="lobby-skin-open darkoria-btn-press pointer-events-auto flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-amber-400/45 bg-black/65 px-3 py-1.5 text-[11px] font-bold text-amber-100 cursor-pointer whitespace-nowrap"
              aria-label="Ver a skin aplicada em destaque na arte pintada"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Ver skin
            </button>
          </div>
          <div className="mx-auto w-full max-w-xl px-2 sm:px-0 pb-0">
            <LobbyNextStepCard
              profile={profile}
              onNavigate={(screen) => onNavigate(screen)}
              onOpenExplorationPortal={onOpenExplorationPortal}
            />
          </div>
          </div>
          {/* Faixa de progresso (jornada do dragão, objetivo do dia e
              exploração): uma linha só, acima dos botões de jogar, para
              nunca cobrir o rosto do herói nem o dragão no centro. */}
          {(() => {
            const journey = buildDragonJourney(profile);
            const objective = buildDailyObjective(profile);
            const exploration = buildExplorationJournal(profile);
            const claimable =
              objective.claimableMilestones.length +
              (objective.chest.full ? 1 : 0);
            const chipClass =
              'darkoria-ref-glass-btn pointer-events-auto flex min-h-[44px] [@media(max-height:500px)]:min-h-[36px] min-w-0 items-center justify-center gap-1 rounded-full px-1.5 text-[10.5px] sm:text-[11px] font-bold cursor-pointer';
            return (
              <nav
                aria-label="Progresso: jornada do dragão, objetivo do dia e exploração"
                className="lobby-progress-strip grid w-full min-w-0 grid-cols-3 gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => onNavigate('journal')}
                  aria-label={`${journey.headline}. ${journey.currentStep.detail} Abrir a Jornada do dragão no Diário`}
                  title="Jornada do dragão — toque para ver as etapas no Diário"
                  className={`${chipClass} text-amber-100`}
                >
                  <Flame className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span className="truncate inline-flex items-center gap-1"><RewardArt kind="ovo" className="w-4 h-4" />{journey.pct}% Jornada</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('missions')}
                  aria-label={`Objetivo do dia: ${objective.points} de 100 pontos nos contratos das cidades${claimable > 0 ? `, ${claimable} prêmio(s) para resgatar` : ''}. Abrir Missões`}
                  title="Objetivo do dia — contratos das cidades e Baú do Dragão"
                  className={`${chipClass} text-orange-100`}
                >
                  <ScrollText className="w-3.5 h-3.5 shrink-0 text-orange-300" />
                  <span className="truncate">
                    Objetivo {objective.points}/100
                    {claimable > 0 ? ` · ${claimable} prêmio(s)` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('journal')}
                  aria-label={
                    exploration.objective
                      ? `Exploração: ${exploration.overallPct}% explorado. Objetivo atual: ${exploration.objective.title}. Abrir Diário de Exploração`
                      : `Exploração: ${exploration.overallPct}% explorado. Abrir Diário de Exploração`
                  }
                  title="Diário de Exploração — % por mapa e objetivo atual"
                  className={`${chipClass} text-emerald-100`}
                >
                  <Compass className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                  <span className="truncate">{exploration.overallPct}% explorado</span>
                </button>
              </nav>
            );
          })()}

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
                className="md:hidden darkoria-ref-cta-gold relative overflow-hidden w-full min-w-0 min-h-[56px] sm:min-h-[60px] px-2 sm:px-5 py-2 rounded-md text-[#1c1003] font-display font-extrabold text-[clamp(12px,3.5vw,17px)] tracking-[0.06em] sm:tracking-[0.12em] flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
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
            <div className="lobby-mode-stack hidden md:flex flex-col gap-1.5 w-[248px] lg:w-[272px] shrink-0">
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

      <nav aria-label="Links legais" className="absolute bottom-1 left-2 z-30 flex gap-2 text-[10px] text-slate-400">
        <a className="underline" href="https://site-darkoria.vercel.app/termos" target="_blank" rel="noreferrer">Termos</a>
        <a className="underline" href="https://site-darkoria.vercel.app/privacidade" target="_blank" rel="noreferrer">Privacidade</a>
        <a className="underline" href="https://site-darkoria.vercel.app/suporte" target="_blank" rel="noreferrer">Suporte</a>
      </nav>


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
