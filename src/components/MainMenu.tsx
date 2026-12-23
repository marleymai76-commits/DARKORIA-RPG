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
import { GlobalActiveEventsIndicator } from './GlobalActiveEventsIndicator';
import { HeroAvatar } from './HeroAvatar';
import { HomeHallStage3D } from './HomeHallStage3D';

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
    rimClass: string;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      id: 'shop',
      label: 'Loja',
      icon: ShoppingBag,
      accent: 'text-amber-300',
      rimClass: 'darkoria-ref-rim-gold',
      onClick: () => handleMenuAction('shop'),
    },
    {
      id: 'premium',
      label: 'Menu Premium',
      icon: Gem,
      accent: 'text-sky-300',
      rimClass: 'darkoria-ref-rim-cyan',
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
      rimClass: 'darkoria-ref-rim-violet',
      badge: bpClaimable,
      onClick: () => handleMenuAction('battle_pass'),
    },
    {
      id: 'missions',
      label: 'Missões',
      icon: ScrollText,
      accent: 'text-emerald-300',
      rimClass: 'darkoria-ref-rim-emerald',
      badge: claimableMissionsCount,
      onClick: () => handleMenuAction('missions'),
    },
    {
      id: 'events',
      label: 'Eventos',
      icon: CalendarDays,
      accent: 'text-rose-300',
      rimClass: 'darkoria-ref-rim-rose',
      badge: activeSeasonalEvents.length,
      onClick: handleOpenEventsAction,
    },
  ];

  const primaryBottomItems: Array<{
    id: string;
    label: string;
    icon: typeof Backpack;
    accent: string;
    onClick: () => void;
  }> = [
    {
      id: 'vault',
      label: 'COFRE',
      icon: Backpack,
      accent: 'text-sky-300',
      onClick: () => handleMenuAction('inventory'),
    },
    {
      id: 'weapons',
      label: 'ARMAS',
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
      label: 'PREDEFINIÇÃO',
      icon: Shield,
      accent: 'text-amber-300',
      onClick: () => handleMenuAction('characters'),
    },
  ];

  const extraBottomItems: Array<{
    id: string;
    label: string;
    icon: typeof Backpack;
    accent: string;
    onClick: () => void;
  }> = [
    {
      id: 'lab',
      label: 'LAB',
      icon: FlaskConical,
      accent: 'text-emerald-300',
      onClick: () => handleMenuAction('treasures'),
    },
    ...(onOpenGoogleDrive
      ? [
          {
            id: 'download',
            label: 'BACKUP',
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
            label: 'CÓDICE',
            icon: BookOpen,
            accent: 'text-amber-200',
            onClick: () => handleMenuAction('journal'),
          },
        ]),
    {
      id: 'map',
      label: 'MAPA',
      icon: Globe,
      accent: 'text-indigo-300',
      onClick: () => handleMenuAction('world_map'),
    },
  ];

  const combatPower = Math.round(combatSummary.damage + combatSummary.maxHp * 0.2);

  return (
    <div className="relative h-dvh w-full overflow-hidden text-slate-100 flex flex-col justify-between">
      {/* FULL-VIEWPORT 3D GOTHIC HALL (Hero Center + Colossal Dragon Rearing Behind + Rune Pillars & Gargoyles) */}
      <HomeHallStage3D
        heroId={profile.selectedHeroId}
        activeDragonId={activeDragonId}
        activeDragonLevel={activeDragonProgress?.level ?? 1}
        previewEggId={previewEggId}
        equippedLoadout={equippedLoadout}
        settings={profile.settings}
      />

      {/* TOP REGION: Reference-Matched Circular Avatar + Beveled Currencies + Utility Square Buttons */}
      <header
        className="relative z-30 w-full bg-gradient-to-b from-[#07080F]/92 via-[#090B14]/56 to-transparent"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
      >
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-2 pb-1 flex items-center justify-between gap-2">
          {/* Top-Left: Circular Gold-Rimmed Medallion + Level Badge + Beveled Currencies */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => handleMenuAction('profile')}
              className="darkoria-btn-press group relative shrink-0 cursor-pointer rounded-full p-[2px] bg-gradient-to-b from-[#f9df8a] via-[#c88d2c] to-[#5e370a] shadow-[0_6px_18px_rgba(0,0,0,0.8)]"
              aria-label={`Perfil de ${profile.playerName}, nível ${profile.accountLevel}`}
              title={`${profile.playerName} · Nível ${profile.accountLevel}`}
            >
              <HeroAvatar
                heroId={profile.selectedHeroId}
                size="sm"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-[#0b0d14]"
              />
              <span className="absolute -bottom-0.5 -right-0.5 min-w-[20px] h-[18px] px-1 rounded bg-[#141722] border border-[#e3b353] font-mono-num text-[10px] font-bold text-amber-100 flex items-center justify-center leading-none shadow-md">
                {profile.accountLevel}
              </span>
            </button>

            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                {/* Ouro */}
                <div
                  className="darkoria-ref-plaque flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm shrink-0"
                  title="Ouro"
                >
                  <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="font-mono-num font-bold text-amber-50">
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
                  className="darkoria-ref-plaque darkoria-ref-rim-cyan darkoria-btn-press flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm cursor-pointer shrink-0"
                  title="Cristais · Mercado dos Diamantes"
                >
                  <Gem className="w-4 h-4 text-sky-400 shrink-0" />
                  <span data-hud-diamonds="" className="font-mono-num font-bold text-sky-100">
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

          {/* Top-Right: Reference Square Beveled Icon Buttons (Crown, Bell, Speaker, Settings) */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={cycleQualityPreset}
              className="hidden lg:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1 rounded-md darkoria-ref-bevel-btn text-[11px] font-semibold text-amber-200 cursor-pointer whitespace-nowrap"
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
                className="darkoria-ref-bevel-btn darkoria-ref-rim-gold min-h-[40px] px-2.5 rounded-md text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="Vincular conta Google ou E-mail"
                aria-label="Vincular conta"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">Conta</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleMenuAction('profile')}
                className={`hidden xl:flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-md darkoria-ref-bevel-btn text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                  firebaseUser.emailVerified && cloudStatus === 'synced'
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }`}
                title="Status da conta na nuvem"
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span>{cloudStatus === 'synced' ? 'Nuvem' : 'Local'}</span>
              </button>
            )}

            {/* Crown Button (Admin when authorized, otherwise Passe DARK / VIP) */}
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                if (isAdmin && onOpenAdmin) {
                  onOpenAdmin();
                } else {
                  handleMenuAction('battle_pass');
                }
              }}
              className="darkoria-ref-bevel-btn darkoria-ref-rim-gold min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] rounded-md bg-gradient-to-b from-[#4a3714] to-[#261c0a] text-amber-200 flex items-center justify-center cursor-pointer"
              title={isAdmin && onOpenAdmin ? 'Painel Administrativo' : 'Passe DARK'}
              aria-label={isAdmin && onOpenAdmin ? 'Abrir Painel Administrativo' : 'Passe DARK'}
            >
              <Crown className="w-[18px] h-[18px] text-amber-300 fill-amber-300/20" />
            </button>

            {/* Notificações */}
            <div className="relative z-20 mr-0.5 shrink-0" ref={notifPanelRef}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setAudioPanelOpen(false);
                  setNotificationsOpen((v) => !v);
                }}
                className={`darkoria-ref-bevel-btn relative min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] rounded-md flex items-center justify-center cursor-pointer ${
                  notificationsOpen
                    ? 'darkoria-ref-rim-gold text-amber-100'
                    : 'text-amber-100'
                }`}
                aria-label="Notificações"
                aria-expanded={notificationsOpen}
              >
                <Bell className="w-[18px] h-[18px]" />
                {notifications.length > 0 && (
                  <span className="darkoria-hud-badge font-mono-num absolute -top-1 -right-1 z-20 pointer-events-none">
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
            <div className="relative z-10 shrink-0" ref={audioPanelRef}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setNotificationsOpen(false);
                  setAudioPanelOpen((v) => !v);
                }}
                className={`darkoria-ref-bevel-btn min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] rounded-md flex items-center justify-center cursor-pointer ${
                  audioPanelOpen
                    ? 'darkoria-ref-rim-gold text-amber-100'
                    : 'text-amber-100'
                }`}
                aria-label="Áudio"
                aria-expanded={audioPanelOpen}
              >
                {isAudioMuted ? (
                  <VolumeX className="w-[18px] h-[18px] text-slate-400" />
                ) : (
                  <Volume2 className="w-[18px] h-[18px] text-amber-200" />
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

            {/* Configurações */}
            <button
              type="button"
              onClick={() => handleMenuAction('settings')}
              className="darkoria-ref-bevel-btn min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] rounded-md text-amber-100 flex items-center justify-center cursor-pointer"
              title="Configurações e Qualidade Gráfica"
              aria-label="Configurações"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      {/* MIDDLE STAGE: Centered Fiery Gold DARKORIA Logo + Slim Side Beveled Icon Rails */}
      <div
        className="relative z-20 flex-1 w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 py-1 flex items-stretch justify-between pointer-events-none"
        style={{
          paddingLeft: 'max(10px, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(10px, env(safe-area-inset-right, 0px))',
        }}
      >
        {/* LEFT VERTICAL RAIL: Compact Dark Glassmorphism Icon Buttons */}
        <aside
          aria-label="Menu lateral esquerdo"
          className="pointer-events-auto flex flex-col justify-center gap-2.5 sm:gap-3 shrink-0 pt-4 sm:pt-6"
        >
          {leftNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`darkoria-ref-glass-btn ${item.rimClass} group relative z-10 hover:z-30 focus-visible:z-30 min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] md:w-[144px] px-2 md:px-3 py-1.5 rounded-md flex items-center justify-center md:justify-start gap-2.5 cursor-pointer`}
                title={item.label}
                aria-label={item.label}
              >
                <Icon className={`w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0 ${item.accent}`} />
                <span className="hidden md:inline font-display text-[11px] font-bold tracking-wide text-slate-100 group-hover:text-amber-100 whitespace-nowrap truncate">
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="darkoria-hud-badge font-mono-num absolute -top-1 -right-1 z-20 pointer-events-none md:static md:ml-auto">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </aside>

        {/* CENTER BREATHING SPACE — Centered Ornate DARKORIA Title Over Live 3D Stage */}
        <div className="flex-1 flex flex-col items-center justify-start pointer-events-none pt-1 sm:pt-2 px-1">
          <h1 className="font-display darkoria-ref-logo text-center text-[30px] sm:text-4xl lg:text-5xl font-extrabold tracking-[0.16em] leading-none select-none">
            DARKORIA
          </h1>
        </div>

        {/* RIGHT VERTICAL RAIL: Compact Dark Glassmorphism Quick Actions */}
        <aside
          aria-label="Atalhos laterais direitos"
          className="pointer-events-auto flex flex-col justify-start items-end gap-2 shrink-0 pt-2"
        >
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setSummaryDrawerOpen((v) => !v);
            }}
            className={`darkoria-ref-glass-btn darkoria-ref-rim-gold min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] lg:w-[134px] px-2 lg:px-3 py-1.5 rounded-md flex items-center justify-center lg:justify-start gap-2 cursor-pointer ${
              summaryDrawerOpen ? 'brightness-125' : ''
            }`}
            title="Resumo do Herói, Dragão e Campanha"
            aria-label="Resumo do Herói"
            aria-expanded={summaryDrawerOpen}
          >
            <UserIcon className="w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0 text-amber-200" />
            <span className="hidden lg:inline font-display text-[11px] font-bold tracking-wider text-amber-100 whitespace-nowrap truncate">
              {combatPower} POD
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleMenuAction('multiplayer')}
            className="darkoria-ref-glass-btn darkoria-ref-rim-violet min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] lg:w-[134px] px-2 lg:px-3 py-1.5 rounded-md flex items-center justify-center lg:justify-start gap-2 cursor-pointer"
            title="Multiplayer e Guildas"
            aria-label="Multiplayer e Guildas"
          >
            <Users className="w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0 text-purple-300" />
            <span className="hidden lg:inline font-display text-[11px] font-bold tracking-wider text-purple-100 whitespace-nowrap">
              Grupo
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
                className={`darkoria-ref-glass-btn min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] lg:w-[134px] px-2 lg:px-3 py-1.5 rounded-md flex items-center justify-center lg:justify-start gap-2 cursor-pointer ${
                  s2Access.unlocked ? 'darkoria-ref-rim-gold text-amber-200' : 'text-amber-100/90'
                }`}
                title={
                  s2Access.unlocked
                    ? 'Temporada 2: O Despertar dos Céus'
                    : `${SEASON2_LOCK_MESSAGE} (${s2Access.completedStageCount}/${s2Access.totalRequiredStages})`
                }
                aria-label="Temporada 2"
              >
                {s2Access.unlocked ? (
                  <Compass className="w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0 text-amber-300" />
                ) : (
                  <Lock className="w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0 text-amber-200" />
                )}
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
            onClick={() => handleMenuAction('dragons')}
            className="darkoria-ref-glass-btn darkoria-ref-rim-orange min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] lg:w-[134px] px-2 lg:px-3 py-1.5 rounded-md flex items-center justify-center lg:justify-start gap-2 cursor-pointer"
            title="Santuário dos Dragões"
            aria-label="Santuário dos Dragões"
          >
            <Flame className="w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0 text-orange-400" />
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

      {/* BOTTOM REGION: Exact Reference Dual Mode Banners + COFRE/ARMAS/PREDEFINIÇÃO + Gold BATALHA CTA */}
      <footer
        className="relative z-30 w-full bg-gradient-to-t from-[#06070C]/96 via-[#080A12]/80 to-transparent"
        style={{
          paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
      >
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-1.5 flex flex-col gap-2">
          {/* Active World Event Banner docked cleanly above the mode bar (zero CTA overlap) */}
          {activeSeasonalEvents.length > 0 && (
            <div className="flex justify-center md:justify-start">
              <div className="w-full sm:w-auto max-w-full">
                <GlobalActiveEventsIndicator
                  activeEvents={activeSeasonalEvents}
                  serverNowMs={seasonalServerNowMs}
                  variant="lobby"
                  popoverDirection="up"
                  onSelectEvent={(ev) => {
                    if (onSelectSeasonalEvent) {
                      onSelectSeasonalEvent(ev);
                    } else {
                      handleOpenEventsAction();
                    }
                  }}
                  onOpenChronicles={() => {
                    if (onOpenEventChronicles) {
                      onOpenEventChronicles();
                    } else {
                      handleOpenEventsAction();
                    }
                  }}
                />
              </div>
            </div>
          )}

          {/* Responsive Video-Matched Footer: Mobile stacks dual mode banners above dock+BATALHA; Desktop/Landscape docks 5 icons left & mode stack right above BATALHA */}
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-2 w-full">
            {/* Mode Banners: 2-column row on Mobile Portrait; Stacked right-side cards directly over BATALHA on md+ */}
            <div className="grid grid-cols-2 md:hidden gap-2 w-full">
              <button
                type="button"
                onClick={() => handleMenuAction('campaign')}
                className="darkoria-btn-press darkoria-ref-banner-blue min-h-[44px] px-2 py-1 rounded-md flex items-center justify-between gap-1.5 cursor-pointer"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <MapIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span className="font-display text-[9.5px] sm:text-[11px] font-extrabold tracking-[0.02em] leading-[1.12] text-sky-50 text-left line-clamp-2">
                    {isLegendComplete ? 'DESAFIO FINAL' : 'MUNDO ABERTO'}
                  </span>
                </span>
                <BookOpen className="hidden xs:block w-3.5 h-3.5 text-purple-200/90 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleMenuAction('maps')}
                className="darkoria-btn-press darkoria-ref-banner-forest min-h-[44px] px-2 py-1 rounded-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="font-display text-[9.5px] sm:text-[11px] font-extrabold tracking-[0.015em] leading-[1.12] text-amber-50 uppercase text-left line-clamp-2">
                    {map.name}
                  </span>
                </span>
              </button>
            </div>

            {/* Bottom Navigation Dock: COFRE / ARMAS / PREDEFINIÇÃO (+ LAB / BACKUP / MAPA on tablet/desktop) */}
            <div className="flex items-stretch justify-between gap-1.5 sm:gap-2 w-full md:w-auto md:flex-1 min-w-0">
              <nav
                aria-label="Menu inferior de equipamentos e oficina"
                className="flex items-stretch gap-1.5 sm:gap-2 flex-1 min-w-0"
              >
                {primaryBottomItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      className="darkoria-ref-bevel-btn flex-1 md:flex-none min-h-[50px] sm:min-h-[54px] md:min-w-[98px] lg:min-w-[106px] px-1.5 sm:px-3 py-1.5 rounded-md flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <Icon className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 ${item.accent}`} />
                      <span className="font-display text-[9px] sm:text-[10px] font-bold tracking-[0.05em] text-amber-50 whitespace-nowrap truncate max-w-full">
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
                      className={`${
                        idx < 2 ? 'hidden sm:flex' : 'hidden lg:flex'
                      } darkoria-ref-bevel-btn min-h-[50px] sm:min-h-[54px] min-w-[78px] md:min-w-[88px] px-2.5 sm:px-3 py-1.5 rounded-md flex-col items-center justify-center gap-1 cursor-pointer`}
                    >
                      <Icon className={`w-[18px] h-[18px] shrink-0 ${item.accent}`} />
                      <span className="font-display text-[10px] font-bold tracking-[0.05em] text-slate-100 whitespace-nowrap">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </nav>

              {/* Mobile Portrait BATALHA CTA */}
              <button
                type="button"
                onClick={handleStartPlay}
                className="md:hidden darkoria-ref-cta-gold relative overflow-hidden min-h-[50px] sm:min-h-[54px] min-w-[126px] sm:min-w-[180px] px-4 sm:px-6 py-2 rounded-md text-[#1c1003] font-display font-extrabold text-sm sm:text-lg tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span
                  className="pointer-events-none animate-darkoria-sheen absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  aria-hidden="true"
                />
                <Swords className="relative z-10 w-4 h-4 sm:w-5 sm:h-5 shrink-0 stroke-[2.4]" />
                <span className="relative z-10">BATALHA</span>
              </button>
            </div>

            {/* Widescreen Right-Side Stack (md+): MUNDO ABERTO + Map Selector stacked directly above dominant BATALHA CTA (Video Layout) */}
            <div className="hidden md:flex flex-col gap-1.5 w-[248px] lg:w-[272px] shrink-0">
              <button
                type="button"
                onClick={() => handleMenuAction('campaign')}
                className="darkoria-btn-press darkoria-ref-banner-blue min-h-[38px] px-3.5 rounded-md flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <MapIcon className="w-4 h-4 text-sky-300 shrink-0" />
                  <span className="font-display text-xs font-extrabold tracking-[0.08em] text-sky-50 truncate">
                    {isLegendComplete ? 'DESAFIO FINAL' : 'MUNDO ABERTO'}
                  </span>
                </span>
                <BookOpen className="w-4 h-4 text-purple-200/90 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleMenuAction('maps')}
                className="darkoria-btn-press darkoria-ref-banner-forest min-h-[38px] px-2.5 py-1 rounded-md flex items-center justify-between gap-1.5 cursor-pointer"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Swords className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="font-display text-[10.5px] lg:text-[11px] font-extrabold tracking-[0.02em] leading-tight text-amber-50 uppercase text-left line-clamp-2">
                    {map.name}
                  </span>
                </span>
                <span className="text-[10px] font-semibold tracking-wider text-amber-200/80 whitespace-nowrap shrink-0">
                  {campaignPct}%
                </span>
              </button>

              <button
                type="button"
                onClick={handleStartPlay}
                className="darkoria-ref-cta-gold relative overflow-hidden min-h-[54px] w-full px-6 py-2 rounded-md text-[#1c1003] font-display font-extrabold text-xl tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span
                  className="pointer-events-none animate-darkoria-sheen absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  aria-hidden="true"
                />
                <Swords className="relative z-10 w-5 h-5 shrink-0 stroke-[2.4]" />
                <span className="relative z-10">BATALHA</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
