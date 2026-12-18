import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Backpack,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Coins,
  Compass,
  Crown,
  Download,
  Flame,
  FlaskConical,
  Gem,
  Globe,
  HardDrive,
  LogIn,
  Map as MapIcon,
  Music,
  Palette,
  ScrollText,
  Settings,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sword,
  Swords,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BATTLE_PASS_MAX_LEVEL,
  getClaimableBattlePassCount,
  normalizeBattlePassState,
} from '../data/battlePass';
import { DRAGON_EGG_MAP, DRAGON_EGGS, getDragonEvolutionStage } from '../data/dragons';
import type { ActiveSeasonalEventPayload } from '../data/globalEventLocations';
import { HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import {
  getClaimableAchievementsCount,
  getEquippedTitle,
} from '../data/progression';
import { resolveHeroVisualLoadout } from '../game/three/realisticAnatomy3d';
import { audioEngine } from '../services/audio';
import { CloudSyncStatus, getCloudSyncStatus, subscribeCloudSyncStatus } from '../services/firebase';
import { getCombinedHeroCombatStats } from '../services/storage';
import {
  DragonId,
  GameSettings,
  PlayerProfile,
  PremiumCategoryId,
  ScreenId,
} from '../types/game';
import type { DiamondMarketSectionTab } from './DiamondMarketModal';
import { HeroAvatar } from './HeroAvatar';
import { HomeHallStage3D } from './HomeHallStage3D';

interface MainMenuProps {
  profile: PlayerProfile;
  firebaseUser: User | null;
  activeSeasonalEvents?: ActiveSeasonalEventPayload[];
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
  isAdmin = false,
  onOpenAdmin,
}: MainMenuProps) {
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(() => getCloudSyncStatus());

  const audioPanelRef = useRef<HTMLDivElement | null>(null);
  const notifPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeCloudSyncStatus(setCloudStatus);
  }, []);

  // Close popovers when clicking outside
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

  // If no dragon hatched yet, pick highest-progress discovered/incubating egg for the 3D altar
  const previewEggId: DragonId | null = useMemo(() => {
    if (activeDragonId) return null;
    const incubating = DRAGON_EGGS.find((d) => profile.campaign.eggs[d.id].isIncubating);
    if (incubating) return incubating.id;
    const found = DRAGON_EGGS.find((d) => profile.campaign.eggs[d.id].status !== 'not_found');
    return found ? found.id : 'ignar';
  }, [activeDragonId, profile.campaign.eggs]);

  const readyEggsCount = DRAGON_EGGS.filter((d) => {
    const e = profile.campaign.eggs[d.id];
    return e.isIncubating && e.incubationProgress >= e.incubationRequired && !profile.campaign.dragons[d.id].unlocked;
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
        detail: 'Abra seu Perfil ou Santuário para resgatar.',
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
    profile.settings.performanceMode === 'mobile_eco'
      ? 'Baixa'
      : profile.settings.performanceMode === 'balanced'
        ? 'Média'
        : 'Alta';

  const handleMenuAction = (target: ScreenId | 'settings') => {
    audioEngine.playUiClick();
    if (target === 'settings') {
      onOpenSettings();
      return;
    }
    if (target === 'campaign' && onStartOpenWorld) {
      onStartOpenWorld();
      return;
    }
    onNavigate(target);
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

  const handleOpenEventsAction = () => {
    audioEngine.playUiClick();
    if (onOpenEvents) {
      onOpenEvents();
    } else {
      onNavigate('world_map');
    }
  };

  const leftNavItems: Array<{
    id: string;
    label: string;
    icon: typeof ShoppingBag;
    accent: string;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      id: 'shop',
      label: 'Loja',
      icon: ShoppingBag,
      accent: 'text-amber-300',
      onClick: () => handleMenuAction('shop'),
    },
    {
      id: 'premium',
      label: 'Menu Premium',
      icon: Gem,
      accent: 'text-sky-300',
      onClick: () => {
        audioEngine.playUiClick();
        if (onOpenDiamondMarket) {
          onOpenDiamondMarket('vitrine', 'destaques');
        } else {
          handleMenuAction('shop');
        }
      },
    },
    {
      id: 'battle_pass',
      label: 'Passe DARK',
      icon: Crown,
      accent: 'text-purple-300',
      badge: bpClaimable,
      onClick: () => handleMenuAction('battle_pass'),
    },
    {
      id: 'missions',
      label: 'Missões',
      icon: ScrollText,
      accent: 'text-emerald-300',
      badge: claimableMissionsCount,
      onClick: () => handleMenuAction('missions'),
    },
    {
      id: 'events',
      label: 'Eventos',
      icon: CalendarDays,
      accent: 'text-rose-300',
      badge: activeSeasonalEvents.length,
      onClick: handleOpenEventsAction,
    },
  ];

  const bottomDockItems: Array<{
    id: string;
    label: string;
    icon: typeof Backpack;
    accent: string;
    onClick: () => void;
  }> = [
    {
      id: 'vault',
      label: 'Cofre',
      icon: Backpack,
      accent: 'text-sky-300',
      onClick: () => handleMenuAction('inventory'),
    },
    {
      id: 'weapons',
      label: 'Armas',
      icon: Sword,
      accent: 'text-rose-300',
      onClick: () => {
        audioEngine.playUiClick();
        if (onOpenWeapons) {
          onOpenWeapons();
        } else {
          handleMenuAction('inventory');
        }
      },
    },
    {
      id: 'equipment',
      label: 'Equipamentos',
      icon: Shield,
      accent: 'text-amber-300',
      onClick: () => handleMenuAction('characters'),
    },
    {
      id: 'custom',
      label: 'Personalização',
      icon: Palette,
      accent: 'text-purple-300',
      onClick: () => {
        audioEngine.playUiClick();
        if (onOpenDiamondMarket) {
          onOpenDiamondMarket('vitrine', 'personagens');
        } else {
          handleMenuAction('characters');
        }
      },
    },
    {
      id: 'lab',
      label: 'Laboratório',
      icon: FlaskConical,
      accent: 'text-emerald-300',
      onClick: () => handleMenuAction('treasures'),
    },
    ...(onOpenGoogleDrive
      ? [
          {
            id: 'download',
            label: 'Download',
            icon: Download,
            accent: 'text-sky-200',
            onClick: () => {
              audioEngine.playUiClick();
              onOpenGoogleDrive();
            },
          },
        ]
      : [
          {
            id: 'codice',
            label: 'Códice',
            icon: BookOpen,
            accent: 'text-amber-200',
            onClick: () => handleMenuAction('journal'),
          },
        ]),
  ];

  const cycleQualityPreset = () => {
    audioEngine.playUiClick();
    const curr = profile.settings.performanceMode;
    if (curr === 'mobile_eco') {
      onUpdateSettings({
        performanceMode: 'balanced',
        targetFps: 60,
        resolutionScale: 1.0,
        shadowsEnabled: true,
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
        performanceMode: 'mobile_eco',
        targetFps: 30,
        resolutionScale: 0.75,
        shadowsEnabled: false,
        bloomEnabled: false,
      });
    }
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden text-slate-100 flex flex-col justify-between">
      {/* FULL-VIEWPORT 3D GOTHIC FORTRESS HALL + LIVE HERO & COMPANION DRAGON */}
      <HomeHallStage3D
        heroId={profile.selectedHeroId}
        activeDragonId={activeDragonId}
        activeDragonLevel={activeDragonProgress?.level ?? 1}
        previewEggId={previewEggId}
        equippedLoadout={equippedLoadout}
        settings={profile.settings}
      />

      {/* TOP REGION: Logo DARKORIA, Nível, Ouro, Cristais, Notificações, Configurações, Perfil */}
      <header
        className="relative z-30 w-full border-b border-amber-500/25 bg-[#0B0710]/90"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand + Player Profile Trigger */}
          <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
            <span className="font-display darkoria-metallic-title text-base sm:text-xl font-extrabold tracking-[0.16em] whitespace-nowrap shrink-0 select-none">
              DARKORIA
            </span>

            <span className="hidden sm:inline-block h-5 w-px bg-amber-500/25 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={() => handleMenuAction('profile')}
              className="darkoria-btn-press group flex items-center gap-2 text-left min-h-[40px] min-w-0 cursor-pointer rounded-lg pr-1.5"
              aria-label={`Perfil de ${profile.playerName}, nível ${profile.accountLevel}`}
            >
              <div className="relative shrink-0">
                <HeroAvatar
                  heroId={profile.selectedHeroId}
                  size="sm"
                  className="w-9 h-9 rounded-lg border border-amber-400/70 group-hover:border-amber-300"
                />
                <span className="absolute -bottom-1 -right-1 px-1 py-0.5 rounded bg-[#140B14] border border-amber-400/80 font-mono-num text-[9px] font-bold text-amber-200 leading-none">
                  {profile.accountLevel}
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-xs text-amber-50 group-hover:text-amber-200 truncate max-w-[84px] sm:max-w-[140px]">
                    {profile.playerName}
                  </span>
                  <UserIcon className="hidden sm:inline w-3 h-3 text-amber-300/80 shrink-0" />
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <div className="w-16 sm:w-24 h-1 rounded-full bg-black/80 border border-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-red-600 via-amber-400 to-yellow-200"
                      style={{ width: `${Math.max(4, xpPct)}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[9px] text-slate-300 whitespace-nowrap">
                    Nv.{profile.accountLevel}
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* Right HUD Controls: Ouro, Cristais, Login/Cloud, Notificações, Áudio, Configurações */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Ouro */}
            <div
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#150E16]/90 border border-amber-500/30 text-xs"
              title="Ouro"
            >
              <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-mono-num font-bold text-amber-100">
                {profile.coins.toLocaleString('pt-BR')}
              </span>
            </div>

            {/* Cristais */}
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                if (onOpenDiamondMarket) {
                  onOpenDiamondMarket('vitrine', 'destaques');
                } else {
                  handleMenuAction('shop');
                }
              }}
              className="darkoria-btn-press flex items-center gap-1 px-2 py-1 rounded-lg bg-[#111524]/90 hover:bg-[#192038] border border-sky-400/45 text-xs cursor-pointer transition-colors"
              title="Cristais · Abrir Mercado dos Diamantes"
            >
              <Gem className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span
                data-hud-diamonds=""
                className="font-mono-num font-bold text-sky-100"
              >
                {profile.crystals.toLocaleString('pt-BR')}
              </span>
            </button>

            {/* Quick Quality Indicator / Toggle */}
            <button
              type="button"
              onClick={cycleQualityPreset}
              className="hidden md:inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-[#140D16] hover:bg-[#1E1320] border border-amber-500/30 text-[11px] font-semibold text-amber-200 cursor-pointer whitespace-nowrap"
              title="Alternar qualidade gráfica Android (Baixa / Média / Alta)"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Qualidade: {qualityLabel}</span>
            </button>

            {/* Cloud / Login */}
            {!firebaseUser ? (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenLogin();
                }}
                className="darkoria-btn-press min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="Vincular conta Google ou E-mail"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Conta</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleMenuAction('profile')}
                className={`hidden lg:flex items-center gap-1 min-h-[36px] px-2 py-1 rounded-lg border border-white/10 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  firebaseUser.emailVerified && cloudStatus === 'synced'
                    ? 'text-emerald-300 bg-emerald-950/35'
                    : 'text-amber-300 bg-amber-950/35'
                }`}
                title="Status da conta na nuvem"
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span>{cloudStatus === 'synced' ? 'Nuvem' : 'Local'}</span>
              </button>
            )}

            {/* Admin */}
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenAdmin();
                }}
                className="darkoria-btn-press min-h-[36px] px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/65 text-amber-200 flex items-center gap-1 cursor-pointer shrink-0"
                title="Painel Administrativo"
                aria-label="Abrir Painel Administrativo"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300" />
              </button>
            )}

            {/* Notificações */}
            <div className="relative" ref={notifPanelRef}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setAudioPanelOpen(false);
                  setNotificationsOpen((v) => !v);
                }}
                className={`darkoria-btn-press relative min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                  notificationsOpen
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-[#140D16] border-amber-500/30 text-amber-200 hover:border-amber-400/70'
                }`}
                aria-label="Notificações"
                aria-expanded={notificationsOpen}
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white font-mono-num text-[10px] font-extrabold flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="animate-darkoria-modal-in absolute right-0 mt-2 w-72 rounded-xl bg-[#110B15]/98 border border-amber-400/45 p-3 shadow-2xl z-50 space-y-2">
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
                            if (n.target === 'events') {
                              handleOpenEventsAction();
                            } else {
                              handleMenuAction(n.target);
                            }
                          }}
                          className="w-full text-left p-2 rounded-lg bg-[#1A111F] hover:bg-[#26182D] border border-amber-500/20 hover:border-amber-400/50 transition-colors cursor-pointer"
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

            {/* Áudio Rápido */}
            <div className="relative" ref={audioPanelRef}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setNotificationsOpen(false);
                  setAudioPanelOpen((v) => !v);
                }}
                className={`darkoria-btn-press min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                  audioPanelOpen
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-[#140D16] border-amber-500/30 text-amber-200 hover:border-amber-400/70'
                }`}
                aria-label="Áudio"
                aria-expanded={audioPanelOpen}
              >
                {isAudioMuted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-300" />
                )}
              </button>

              {audioPanelOpen && (
                <div className="animate-darkoria-modal-in absolute right-0 mt-2 w-68 rounded-xl bg-[#110B15]/98 border border-amber-400/45 p-3.5 shadow-2xl space-y-3 z-50">
                  <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                    <span className="font-display text-xs font-bold tracking-wider text-amber-200">
                      ÁUDIO DE DARKORIA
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
                          profile.settings.bgmEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'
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
                          profile.settings.sfxEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'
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

            {/* Configurações */}
            <button
              type="button"
              onClick={() => handleMenuAction('settings')}
              className="darkoria-btn-press min-w-[40px] min-h-[40px] rounded-lg bg-[#140D16] hover:bg-[#221626] border border-amber-500/30 hover:border-amber-400/75 text-amber-200 flex items-center justify-center cursor-pointer transition-colors"
              title="Configurações e Qualidade Gráfica"
              aria-label="Configurações"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* MIDDLE STAGE LAYER: Left Nav Rail + Unobstructed Center 3D Hero & Companion + Right Tactical Panel */}
      <div className="relative z-20 flex-1 w-full max-w-[1440px] mx-auto px-2 sm:px-5 py-2 sm:py-3 flex items-center justify-between pointer-events-none">
        {/* LEFT LATERAL MENU: Loja, Menu Premium, Passe DARK, Missões, Eventos */}
        <aside
          aria-label="Menu lateral esquerdo"
          className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 shrink-0"
        >
          {leftNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="darkoria-btn-press group relative min-h-[44px] w-[48px] sm:w-[142px] px-2 sm:px-3 py-2 rounded-xl bg-[#0D0812]/90 hover:bg-[#1B1122]/95 border border-amber-500/30 hover:border-amber-400/75 flex items-center justify-center sm:justify-start gap-2.5 cursor-pointer transition-colors shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
                title={item.label}
                aria-label={item.label}
              >
                <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
                <span className="hidden sm:inline font-display text-[11px] font-bold tracking-wide text-slate-100 group-hover:text-amber-100 whitespace-nowrap truncate">
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="sm:ml-auto absolute -top-1 -right-1 sm:static min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#0B0710] font-mono-num text-[10px] font-extrabold flex items-center justify-center">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </aside>

        {/* CENTER 3D VIEWPORT BREATHING ZONE — Allows direct touch drag/tap on Hero & Companion */}
        <div className="flex-1 h-full pointer-events-none" aria-hidden="true" />

        {/* MOBILE RIGHT DRAWER TOGGLE (Only on small portrait screens to keep hero/dragon unobstructed) */}
        <button
          type="button"
          onClick={() => {
            audioEngine.playUiClick();
            setMobileRightOpen((v) => !v);
          }}
          className="pointer-events-auto md:hidden self-start mt-1 min-h-[44px] px-2.5 py-2 rounded-xl bg-[#0D0812]/92 border border-amber-400/45 text-amber-200 flex items-center gap-1 text-[11px] font-display font-bold shadow-xl cursor-pointer"
          aria-expanded={mobileRightOpen}
          aria-label="Painel do Herói e Atalhos"
        >
          {mobileRightOpen ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          <span>Resumo</span>
        </button>

        {/* RIGHT PANEL: Informações do personagem, Companheiros, Dragões, Missões importantes, Atalhos */}
        <aside
          aria-label="Painel tático direito"
          className={`pointer-events-auto ${
            mobileRightOpen
              ? 'flex fixed right-2 top-[72px] bottom-[92px] z-40 overflow-y-auto'
              : 'hidden md:flex'
          } flex-col gap-2 w-[238px] lg:w-[270px] shrink-0`}
        >
          {/* 1. Informações do Personagem */}
          <button
            type="button"
            onClick={() => handleMenuAction('characters')}
            className="darkoria-btn-press w-full text-left rounded-xl bg-[#0D0812]/92 hover:bg-[#191020]/96 border border-amber-500/35 hover:border-amber-400/75 p-2.5 sm:p-3 transition-colors cursor-pointer shadow-[0_8px_22px_rgba(0,0,0,0.68)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display text-xs sm:text-sm font-bold text-amber-200 truncate">
                  {hero.name} · Nv.{profile.heroLevels[hero.id] ?? 1}
                </div>
                <div className="text-[10px] truncate" style={{ color: equippedTitle.color }}>
                  {hero.role} · {equippedTitle.name}
                </div>
              </div>
              <span className="font-mono-num text-[11px] font-bold text-amber-300 shrink-0">
                {Math.round(combatSummary.damage + combatSummary.maxHp * 0.2)} POD
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5 text-[10px] font-mono-num text-slate-300 border-t border-white/10 pt-1.5">
              <span>HP {Math.round(combatSummary.maxHp)}</span>
              <span>ATQ {Math.round(combatSummary.damage)}</span>
              <span>DEF {Math.round(combatSummary.armor * 100)}%</span>
            </div>
            {equippedLoadout?.weapon && (
              <div className="mt-1.5 text-[10px] text-rose-200/90 truncate">
                Arma: {equippedLoadout.weapon.name}
              </div>
            )}
          </button>

          {/* 2. Companheiros & Dragões */}
          <button
            type="button"
            onClick={() => handleMenuAction('dragons')}
            className="darkoria-btn-press w-full text-left rounded-xl bg-[#0D0812]/92 hover:bg-[#191020]/96 border border-orange-500/35 hover:border-orange-400/75 p-2.5 sm:p-3 transition-colors cursor-pointer shadow-[0_8px_22px_rgba(0,0,0,0.68)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold text-orange-200">
                <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>Companheiro & Dragões</span>
              </span>
              <span className="font-mono-num text-[10px] text-amber-300">
                {dragonsHatchedCount}/5
              </span>
            </div>
            {activeDragonDef && activeDragonProgress ? (
              <div className="mt-1.5 flex items-center gap-2">
                <img
                  src={activeDragonDef.dragonImageUrl}
                  alt={activeDragonDef.dragonName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover border border-amber-400/50 shrink-0"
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
            ) : (
              <div className="mt-1.5 text-[11px] text-slate-300 leading-snug">
                {eggsFoundCount > 0
                  ? `${eggsFoundCount} ovo(s) encontrado(s) · Toque para evoluir ou chocar.`
                  : 'Desperte os 5 Dragões para lutar e voar ao seu lado.'}
              </div>
            )}
          </button>

          {/* 3. Missões Importantes / Campanha */}
          <div className="rounded-xl bg-[#0D0812]/92 border border-amber-500/30 p-2.5 sm:p-3 space-y-2 shadow-[0_8px_22px_rgba(0,0,0,0.68)]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold text-amber-200">
                <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Campanha & Missão</span>
              </span>
              <span className="font-mono-num text-[10px] font-bold text-amber-300">
                {campaignPct}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-black/75 border border-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-rose-600 via-amber-400 to-emerald-400"
                style={{ width: `${Math.max(6, campaignPct)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={handleContinueCampaign}
              className="darkoria-btn-press w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#581C1C] to-[#9A3412] hover:brightness-115 border border-amber-400/55 text-[11px] font-display font-bold text-amber-100 flex items-center justify-between cursor-pointer"
            >
              <span className="truncate">
                {isLegendComplete ? 'Desafio Final: Azrak' : 'Continuar Campanha'}
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>

          {/* 4. Atalhos de Funcionalidades */}
          <div className="rounded-xl bg-[#0D0812]/92 border border-white/15 p-2 grid grid-cols-2 gap-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.68)]">
            {onStartOpenWorld && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onStartOpenWorld('darkoria_classic');
                  }}
                  className="darkoria-btn-press min-h-[36px] px-2 py-1 rounded-lg bg-[#16101D] hover:bg-[#241830] border border-sky-400/35 text-[10px] font-semibold text-sky-200 flex items-center gap-1 cursor-pointer truncate"
                  title="Explorar Mundo Aberto Clássico"
                >
                  <MapIcon className="w-3 h-3 shrink-0 text-sky-400" />
                  <span className="truncate">Mundo Aberto</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onStartOpenWorld('despertar_dos_ceus');
                  }}
                  className="darkoria-btn-press min-h-[36px] px-2 py-1 rounded-lg bg-[#1B1214] hover:bg-[#2B1B1E] border border-amber-400/40 text-[10px] font-semibold text-amber-200 flex items-center gap-1 cursor-pointer truncate"
                  title="Temporada 2: Despertar dos Céus"
                >
                  <Compass className="w-3 h-3 shrink-0 text-amber-400" />
                  <span className="truncate">T2 · Céus ({String(profile.season2?.currentTerritoryNumber ?? 6).padStart(2, '0')})</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => handleMenuAction('maps')}
              className="darkoria-btn-press min-h-[36px] px-2 py-1 rounded-lg bg-[#16101D] hover:bg-[#241830] border border-emerald-400/30 text-[10px] font-semibold text-emerald-200 flex items-center gap-1 cursor-pointer truncate"
            >
              <Swords className="w-3 h-3 shrink-0 text-emerald-400" />
              <span className="truncate">{map.name}</span>
            </button>
            <button
              type="button"
              onClick={() => handleMenuAction('multiplayer')}
              className="darkoria-btn-press min-h-[36px] px-2 py-1 rounded-lg bg-[#16101D] hover:bg-[#241830] border border-purple-400/30 text-[10px] font-semibold text-purple-200 flex items-center gap-1 cursor-pointer truncate"
            >
              <Users className="w-3 h-3 shrink-0 text-purple-300" />
              <span className="truncate">Multiplayer</span>
            </button>
            {onOpenGoogleDrive && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenGoogleDrive();
                }}
                className="darkoria-btn-press col-span-2 min-h-[34px] px-2 py-1 rounded-lg bg-[#12121D] hover:bg-[#1C1C2E] border border-sky-400/25 text-[10px] font-semibold text-sky-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <HardDrive className="w-3 h-3 text-sky-300 shrink-0" />
                <span>Backup Google Drive</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* BOTTOM REGION: Cofre, Armas, Equipamentos, Personalização, Laboratório, Download + BOTÃO PRINCIPAL BATALHA */}
      <footer
        className="relative z-30 w-full bg-gradient-to-t from-[#080408]/95 via-[#0B060B]/88 to-transparent border-t border-amber-500/20"
        style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-4">
          {/* Bottom Feature Dock */}
          <nav
            aria-label="Menu inferior de equipamentos e oficina"
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 sm:pb-0"
          >
            {bottomDockItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="darkoria-btn-press group min-h-[46px] min-w-[68px] sm:min-w-[88px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#120B16]/95 hover:bg-[#1F1325] border border-amber-500/25 hover:border-amber-400/75 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0"
                >
                  <Icon className={`w-4 h-4 ${item.accent}`} />
                  <span className="font-display text-[10px] font-bold tracking-wide text-slate-200 group-hover:text-amber-100 whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleMenuAction('world_map')}
              className="darkoria-btn-press group min-h-[46px] min-w-[68px] sm:min-w-[82px] px-2.5 py-1.5 rounded-xl bg-[#120B16]/95 hover:bg-[#1F1325] border border-sky-500/25 hover:border-sky-400/70 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0"
            >
              <Globe className="w-4 h-4 text-sky-300" />
              <span className="font-display text-[10px] font-bold tracking-wide text-slate-200 group-hover:text-sky-100 whitespace-nowrap">
                Mapa
              </span>
            </button>
          </nav>

          {/* DOMINANT MEDIEVAL GOLDEN CTA: BATALHA */}
          <button
            type="button"
            onClick={handleStartPlay}
            className="darkoria-cta-play animate-darkoria-gold-pulse relative overflow-hidden min-h-[52px] sm:min-w-[215px] px-7 py-2.5 rounded-xl border-2 border-amber-200/90 bg-gradient-to-r from-[#7F1D1D] via-[#D97706] to-[#F59E0B] text-[#0A060C] font-display font-extrabold text-base sm:text-lg tracking-[0.18em] flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_10px_30px_rgba(217,119,6,0.45)]"
          >
            <span
              className="pointer-events-none animate-darkoria-sheen absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/45 to-transparent"
              aria-hidden="true"
            />
            <Swords className="relative z-10 w-5 h-5 shrink-0" />
            <span className="relative z-10">BATALHA</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
