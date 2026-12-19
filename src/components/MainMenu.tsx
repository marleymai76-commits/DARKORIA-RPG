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
  Download,
  Flame,
  FlaskConical,
  Gem,
  Globe,
  HardDrive,
  Lock,
  LogIn,
  Map as MapIcon,
  Music,
  ScrollText,
  Settings,
  Shield,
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
import { MAP_LOOKUP } from '../data/maps';
import {
  getClaimableAchievementsCount,
  getEquippedTitle,
} from '../data/progression';
import { evaluateSeason2Unlock, SEASON2_LOCK_MESSAGE } from '../data/season2Progression';
import { resolveHeroVisualLoadout } from '../game/three/realisticAnatomy3d';
import { audioEngine, getBgmTrackForScreen } from '../services/audio';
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
  const [summaryDrawerOpen, setSummaryDrawerOpen] = useState(false);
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
      id: 'preset',
      label: 'Predefinição',
      icon: Shield,
      accent: 'text-amber-300',
      onClick: () => handleMenuAction('characters'),
    },
    {
      id: 'lab',
      label: 'Lab',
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
    {
      id: 'map',
      label: 'Mapa',
      icon: Globe,
      accent: 'text-indigo-300',
      onClick: () => handleMenuAction('world_map'),
    },
  ];

  const combatPower = Math.round(combatSummary.damage + combatSummary.maxHp * 0.2);

  return (
    <div className="relative h-dvh w-full overflow-hidden text-slate-100 flex flex-col justify-between">
      {/* FULL-VIEWPORT 3D GOTHIC HALL (Hero Center + Dragon/Egg Left + Shadow Wolf & Arsenal Right) */}
      <HomeHallStage3D
        heroId={profile.selectedHeroId}
        activeDragonId={activeDragonId}
        activeDragonLevel={activeDragonProgress?.level ?? 1}
        previewEggId={previewEggId}
        equippedLoadout={equippedLoadout}
        settings={profile.settings}
      />

      {/* TOP REGION: Left = Perfil / Nível / Ouro / Cristais | Right = DARKORIA Logo + Ícones */}
      <header
        className="relative z-30 w-full bg-gradient-to-b from-[#090A12]/90 via-[#0B0D18]/58 to-transparent"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
      >
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-1.5 sm:pt-2 pb-1 flex items-center justify-between gap-2 sm:gap-3">
          {/* Top-Left: Profile Medallion + Currencies */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => handleMenuAction('profile')}
              className="darkoria-btn-press group flex items-center gap-2 text-left min-h-[40px] min-w-0 cursor-pointer rounded-xl bg-[#0D101B]/85 border border-amber-500/35 hover:border-amber-400/75 pr-2.5 pl-1 py-1"
              aria-label={`Perfil de ${profile.playerName}, nível ${profile.accountLevel}`}
            >
              <div className="relative shrink-0">
                <HeroAvatar
                  heroId={profile.selectedHeroId}
                  size="sm"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-amber-400/75"
                />
                <span className="absolute -bottom-1 -right-1 px-1 py-0.5 rounded bg-[#140B14] border border-amber-400/80 font-mono-num text-[9px] font-bold text-amber-200 leading-none">
                  {profile.accountLevel}
                </span>
              </div>
              <div className="min-w-0 hidden xs:block sm:block">
                <div className="font-semibold text-[11px] sm:text-xs text-amber-50 truncate max-w-[78px] sm:max-w-[120px] leading-tight">
                  {profile.playerName}
                </div>
                <div className="mt-0.5 flex items-center gap-1">
                  <div className="w-14 sm:w-20 h-1 rounded-full bg-black/80 border border-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-red-600 via-amber-400 to-yellow-200"
                      style={{ width: `${Math.max(4, xpPct)}%` }}
                    />
                  </div>
                </div>
              </div>
            </button>

            {/* Ouro */}
            <div
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0D101B]/88 border border-amber-500/35 text-[11px] sm:text-xs shrink-0"
              title="Ouro"
            >
              <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-mono-num font-bold text-amber-100">
                {profile.coins.toLocaleString('pt-BR')}
              </span>
            </div>

            {/* Cristais (Preserva sincronização data-hud-diamonds) */}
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
              className="darkoria-btn-press flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0F1424]/90 hover:bg-[#19223B] border border-sky-400/50 text-[11px] sm:text-xs cursor-pointer shrink-0 transition-colors"
              title="Cristais · Mercado dos Diamantes"
            >
              <Gem className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span data-hud-diamonds="" className="font-mono-num font-bold text-sky-100">
                {profile.crystals.toLocaleString('pt-BR')}
              </span>
            </button>
          </div>

          {/* Top-Right: Utility Icon Controls + Iconic Metallic DARKORIA Logo */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={cycleQualityPreset}
              className="hidden lg:inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#0D101B]/88 hover:bg-[#192033] border border-slate-500/35 text-[11px] font-semibold text-amber-200 cursor-pointer whitespace-nowrap"
              title="Alternar qualidade gráfica Android (Baixa / Média / Alta)"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{qualityLabel}</span>
            </button>

            {!firebaseUser ? (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenLogin();
                }}
                className="darkoria-btn-press min-h-[36px] px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="Vincular conta Google ou E-mail"
                aria-label="Vincular conta"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Conta</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleMenuAction('profile')}
                className={`hidden xl:flex items-center gap-1 min-h-[34px] px-2 py-1 rounded-lg border border-white/10 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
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

            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenAdmin();
                }}
                className="darkoria-btn-press min-w-[36px] min-h-[36px] rounded-lg bg-amber-500/20 border border-amber-400/65 text-amber-200 flex items-center justify-center cursor-pointer"
                title="Painel Administrativo"
                aria-label="Abrir Painel Administrativo"
              >
                <Crown className="w-4 h-4 text-amber-300" />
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
                className={`darkoria-btn-press relative min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                  notificationsOpen
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-[#0D101B]/88 border-amber-500/30 text-amber-200 hover:border-amber-400/70'
                }`}
                aria-label="Notificações"
                aria-expanded={notificationsOpen}
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white font-mono-num text-[9px] font-extrabold flex items-center justify-center">
                    {notifications.length}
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
                            if (n.target === 'events') {
                              handleOpenEventsAction();
                            } else {
                              handleMenuAction(n.target);
                            }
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

            {/* Áudio Rápido */}
            <div className="relative" ref={audioPanelRef}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setNotificationsOpen(false);
                  setAudioPanelOpen((v) => !v);
                }}
                className={`darkoria-btn-press min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                  audioPanelOpen
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-[#0D101B]/88 border-amber-500/30 text-amber-200 hover:border-amber-400/70'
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
                          if (next) audioEngine.setBgmTrack(getBgmTrackForScreen('menu'));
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

            {/* Configurações */}
            <button
              type="button"
              onClick={() => handleMenuAction('settings')}
              className="darkoria-btn-press min-w-[36px] min-h-[36px] rounded-lg bg-[#0D101B]/88 hover:bg-[#1B2236] border border-amber-500/30 hover:border-amber-400/75 text-amber-200 flex items-center justify-center cursor-pointer transition-colors"
              title="Configurações e Qualidade Gráfica"
              aria-label="Configurações"
            >
              <Settings className="w-4 h-4" />
            </button>

            <span className="hidden sm:inline-block h-6 w-px bg-amber-500/25 mx-0.5" aria-hidden="true" />

            {/* Reference-style top-right metallic DARKORIA wordmark */}
            <span className="hidden sm:inline-block font-display darkoria-metallic-title text-lg lg:text-2xl font-extrabold tracking-[0.18em] whitespace-nowrap select-none">
              DARKORIA
            </span>
          </div>
        </div>
      </header>

      {/* MIDDLE STAGE: Open 60%+ Center for Hero 3D + Left Dragon + Right Wolf & Arsenal Wall */}
      <div
        className="relative z-20 flex-1 w-full max-w-[1440px] mx-auto px-2 sm:px-5 py-1.5 flex items-stretch justify-between pointer-events-none"
        style={{
          paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
        }}
      >
        {/* LEFT VERTICAL RAIL: Loja, Menu Premium, Passe DARK, Missões, Eventos */}
        <aside
          aria-label="Menu lateral esquerdo"
          className="pointer-events-auto flex flex-col justify-center gap-1.5 sm:gap-2 shrink-0"
        >
          {leftNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="darkoria-btn-press group relative min-h-[42px] sm:min-h-[44px] w-[44px] sm:w-[138px] px-2 sm:px-3 py-1.5 rounded-lg bg-[#0B0E18]/88 hover:bg-[#171E30]/95 border border-amber-500/25 hover:border-amber-400/75 flex items-center justify-center sm:justify-start gap-2.5 cursor-pointer transition-colors shadow-[0_6px_18px_rgba(0,0,0,0.68)]"
                title={item.label}
                aria-label={item.label}
              >
                <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
                <span className="hidden sm:inline font-display text-[11px] font-bold tracking-wide text-slate-100 group-hover:text-amber-100 whitespace-nowrap truncate">
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="sm:ml-auto absolute -top-1 -right-1 sm:static min-w-[17px] h-[17px] px-1 rounded-full bg-amber-400 text-[#0B0710] font-mono-num text-[9px] font-extrabold flex items-center justify-center">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </aside>

        {/* CENTER BREATHING SPACE — Interactive 3D Stage (drag to rotate 360°, tap to react) */}
        <div className="flex-1 flex flex-col items-center justify-start pointer-events-none">
          <span className="sm:hidden mt-0.5 font-display darkoria-metallic-title text-lg font-extrabold tracking-[0.22em] select-none opacity-95">
            DARKORIA
          </span>
        </div>

        {/* RIGHT COLUMN: Slim Shortcut Rail + Lower Stacked Mode Cards (Arsenal & Wolf stay visible!) */}
        <aside
          aria-label="Atalhos e modos de jogo"
          className="pointer-events-auto flex flex-col justify-between items-end gap-2 shrink-0 py-1"
        >
          {/* Upper-Right Compact Utility Icons */}
          <div className="flex flex-col items-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setSummaryDrawerOpen((v) => !v);
              }}
              className={`darkoria-btn-press min-h-[40px] px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 cursor-pointer shadow-lg transition-colors ${
                summaryDrawerOpen
                  ? 'bg-amber-500/25 border-amber-300 text-amber-100'
                  : 'bg-[#0B0E18]/88 hover:bg-[#171E30] border-amber-500/35 text-amber-200'
              }`}
              title="Resumo do Herói, Dragão e Campanha"
              aria-expanded={summaryDrawerOpen}
            >
              <UserIcon className="w-4 h-4 shrink-0 text-amber-300" />
              <span className="hidden sm:inline font-display text-[10px] font-bold tracking-wider">
                {combatPower} POD
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleMenuAction('multiplayer')}
              className="darkoria-btn-press min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#0B0E18]/88 hover:bg-[#171E30] border border-purple-400/35 text-purple-200 flex items-center gap-1.5 cursor-pointer shadow-lg"
              title="Multiplayer e Guildas"
            >
              <Users className="w-4 h-4 shrink-0 text-purple-300" />
              <span className="hidden sm:inline font-display text-[10px] font-bold tracking-wider">
                Multi
              </span>
            </button>

            {onStartOpenWorld && (() => {
              const s2Access = evaluateSeason2Unlock(profile.campaign.narrative, profile.season2);
              return (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onStartOpenWorld('despertar_dos_ceus');
                  }}
                  className={`darkoria-btn-press min-h-[40px] px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 cursor-pointer shadow-lg ${
                    s2Access.unlocked
                      ? 'bg-[#161018]/90 hover:bg-[#241724] border-amber-400/45 text-amber-200'
                      : 'bg-[#14101C]/90 hover:bg-[#1E162B] border-zinc-600/70 text-zinc-300'
                  }`}
                  title={
                    s2Access.unlocked
                      ? 'Temporada 2: O Despertar dos Céus'
                      : `${SEASON2_LOCK_MESSAGE} (${s2Access.completedStageCount}/${s2Access.totalRequiredStages})`
                  }
                >
                  {s2Access.unlocked ? (
                    <Compass className="w-4 h-4 shrink-0 text-amber-400" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300/80" />
                  )}
                  <span className="hidden sm:inline font-display text-[10px] font-bold tracking-wider">
                    {s2Access.unlocked
                      ? `T2 · ${String(profile.season2?.currentTerritoryNumber ?? 6).padStart(2, '0')}`
                      : `T2 · ${s2Access.completedStageCount}/${s2Access.totalRequiredStages}`}
                  </span>
                </button>
              );
            })()}

            <button
              type="button"
              onClick={() => handleMenuAction('dragons')}
              className="darkoria-btn-press min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#170F12]/90 hover:bg-[#28181D] border border-orange-500/40 text-orange-200 flex items-center gap-1.5 cursor-pointer shadow-lg"
              title="Santuário dos Dragões"
            >
              <Flame className="w-4 h-4 shrink-0 text-orange-400" />
              <span className="hidden sm:inline font-mono-num text-[10px] font-bold">
                {dragonsHatchedCount}/5
              </span>
            </button>
          </div>

          {/* Lower-Right Reference-Style Mode Cards stacked cleanly above BATALHA */}
          <div className="hidden sm:flex flex-col gap-1.5 w-[188px] lg:w-[214px]">
            <button
              type="button"
              onClick={() => handleMenuAction('campaign')}
              className="darkoria-btn-press w-full text-left px-3 py-2 rounded-lg bg-gradient-to-r from-[#13294B]/95 to-[#1E3A6D]/92 hover:brightness-110 border border-sky-400/60 shadow-[0_8px_20px_rgba(0,0,0,0.65)] cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-[11px] font-extrabold tracking-wide text-sky-100 truncate">
                  {isLegendComplete ? 'DESAFIO FINAL' : 'MUNDO ABERTO'}
                </span>
                <MapIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              </div>
              <div className="text-[10px] text-sky-200/85 truncate mt-0.5">
                {isLegendComplete ? 'Azrak · Campanha 100%' : `Campanha · ${campaignPct}%`}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleMenuAction('maps')}
              className="darkoria-btn-press w-full text-left px-3 py-2 rounded-lg bg-gradient-to-r from-[#231118]/95 to-[#3D151E]/92 hover:brightness-110 border border-amber-400/55 shadow-[0_8px_20px_rgba(0,0,0,0.65)] cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-[11px] font-extrabold tracking-wide text-amber-100 truncate">
                  MAPAS E ARENAS
                </span>
                <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              </div>
              <div className="text-[10px] text-amber-200/85 truncate mt-0.5">
                {map.name}
              </div>
            </button>
          </div>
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

      {/* BOTTOM REGION: Cofre, Armas, Predefinição, Lab, Download, Mapa + DOMINANT BATALHA CTA */}
      <footer
        className="relative z-30 w-full bg-gradient-to-t from-[#080910]/95 via-[#090B14]/82 to-transparent border-t border-amber-500/20"
        style={{
          paddingBottom: 'max(8px, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
      >
        <div className="max-w-[1440px] mx-auto px-2 sm:px-5 pt-1.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-1.5 sm:gap-3">
          {/* Portrait Compact Mode Switcher Row (only visible on vertical narrow phones) */}
          <div className="flex sm:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleMenuAction('campaign')}
              className="darkoria-btn-press flex-1 min-h-[38px] px-2.5 rounded-lg bg-[#14294A]/92 border border-sky-400/55 text-[10px] font-display font-bold text-sky-100 flex items-center justify-center gap-1.5 truncate cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="truncate">
                {isLegendComplete ? 'DESAFIO FINAL' : 'MUNDO ABERTO'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleMenuAction('maps')}
              className="darkoria-btn-press flex-1 min-h-[38px] px-2.5 rounded-lg bg-[#2B1319]/92 border border-amber-400/50 text-[10px] font-display font-bold text-amber-100 flex items-center justify-center gap-1.5 truncate cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">{map.name}</span>
            </button>
          </div>

          {/* Bottom Dock + Primary BATALHA CTA */}
          <div className="flex items-center justify-between gap-2 w-full">
            <nav
              aria-label="Menu inferior de equipamentos e oficina"
              className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 flex-1 min-w-0"
            >
              {bottomDockItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className="darkoria-btn-press group min-h-[46px] min-w-[56px] sm:min-w-[82px] px-2 sm:px-3 py-1 rounded-lg bg-[#0B0E18]/92 hover:bg-[#171E30] border border-amber-500/25 hover:border-amber-400/75 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer transition-colors shrink-0"
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
                    <span className="font-display text-[9px] sm:text-[10px] font-bold tracking-wide text-slate-200 group-hover:text-amber-100 whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* DOMINANT GOLDEN & CRIMSON BATALHA CTA */}
            <button
              type="button"
              onClick={handleStartPlay}
              className="darkoria-cta-play animate-darkoria-gold-pulse relative overflow-hidden min-h-[48px] sm:min-h-[52px] min-w-[122px] sm:min-w-[214px] px-4 sm:px-7 py-2 rounded-xl border-2 border-amber-200/95 bg-gradient-to-r from-[#8C1D18] via-[#D97706] to-[#F59E0B] text-[#0A060C] font-display font-extrabold text-sm sm:text-lg tracking-[0.14em] sm:tracking-[0.18em] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_10px_30px_rgba(217,119,6,0.48)]"
            >
              <span
                className="pointer-events-none animate-darkoria-sheen absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                aria-hidden="true"
              />
              <Swords className="relative z-10 w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="relative z-10">BATALHA</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
