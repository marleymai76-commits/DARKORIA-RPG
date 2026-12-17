import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Backpack,
  BookOpen,
  ChevronRight,
  Cloud,
  Coins,
  Compass,
  Crown,
  Flame,
  Gem,
  Globe,
  HardDrive,
  LogIn,
  Map as MapIcon,
  Music,
  Play,
  ScrollText,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  BATTLE_PASS_MAX_LEVEL,
  getBattlePassCurrentXpRequirement,
  getClaimableBattlePassCount,
  normalizeBattlePassState,
} from '../data/battlePass';
import { DRAGON_EGG_MAP, DRAGON_EGGS } from '../data/dragons';
import { HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import { getClaimableAchievementsCount, getEquippedTitle } from '../data/progression';
import { audioEngine } from '../services/audio';
import {
  type CloudSyncStatus,
  getCloudSyncStatus,
  subscribeCloudSyncStatus,
} from '../services/firebase';
import { getAccountXpForLevel, normalizeEconomyState } from '../services/storage';
import { GameSettings, PlayerProfile, PremiumCategoryId, ScreenId } from '../types/game';
import { HeroAvatar } from './HeroAvatar';
import { HomeSceneBackdrop } from './HomeSceneBackdrop';
import type { DiamondMarketSectionTab } from './DiamondMarketModal';

interface MainMenuProps {
  profile: PlayerProfile;
  firebaseUser: User | null;
  onNavigate: (screen: ScreenId) => void;
  onStartHunt: () => void;
  onStartOpenWorld?: () => void;
  onStartFinalChallenge?: () => void;
  onOpenSettings: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onOpenLogin: () => void;
  onOpenGoogleDrive?: () => void;
  onOpenDiamondMarket?: (section?: DiamondMarketSectionTab, category?: PremiumCategoryId) => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

interface MenuDestination {
  id: ScreenId | 'settings';
  label: string;
  icon: typeof Crown;
  accentClass: string;
  hoverBorder: string;
  badgeCount?: number;
}

function readDismissedBannerState(storageKey: string, currentProgressKey: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { dismissed?: boolean; progressKey?: string };
    if (!parsed?.dismissed) return false;
    return parsed.progressKey === currentProgressKey;
  } catch {
    return false;
  }
}

export function MainMenu({
  profile,
  firebaseUser,
  onNavigate,
  onStartHunt,
  onStartOpenWorld,
  onStartFinalChallenge,
  onOpenSettings,
  onUpdateSettings,
  onOpenLogin,
  onOpenGoogleDrive,
  onOpenDiamondMarket,
  isAdmin = false,
  onOpenAdmin,
}: MainMenuProps) {
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(() => getCloudSyncStatus());

  useEffect(() => {
    return subscribeCloudSyncStatus(setCloudStatus);
  }, []);
  const audioPanelRef = useRef<HTMLDivElement | null>(null);
  const closeBannerTimerRef = useRef<number | null>(null);

  const hero = HERO_MAP[profile.selectedHeroId];
  const map = MAP_LOOKUP[profile.selectedMapId];
  const xpNeeded = getAccountXpForLevel(profile.accountLevel);
  const xpPct = Math.min(100, Math.round((profile.accountXp / Math.max(1, xpNeeded)) * 100));
  const equippedTitle = getEquippedTitle(profile);

  const claimableMissionsCount =
    profile.missions.filter((m) => !m.claimed && m.progress >= m.target).length +
    (profile.weeklyMissions ?? []).filter((m) => !m.claimed && m.progress >= m.target).length;
  const claimableAchievementsCount = getClaimableAchievementsCount(profile);

  const eggsFoundCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status !== 'not_found'
  ).length;
  const dragonsHatchedCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.dragons[d.id].unlocked
  ).length;
  const isLegendComplete = dragonsHatchedCount >= DRAGON_EGGS.length;
  const legendProgressKey = `${eggsFoundCount}:${dragonsHatchedCount}:${isLegendComplete ? 1 : 0}`;
  const bannerStorageKey = `darkoria_home_campaign_banner_${profile.playerId}`;
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() =>
    readDismissedBannerState(bannerStorageKey, legendProgressKey)
  );
  const [bannerClosing, setBannerClosing] = useState(false);

  const campaignPct = Math.round(((eggsFoundCount + dragonsHatchedCount) / 10) * 100);
  const activeDragonDef = profile.campaign.activeDragonId
    ? DRAGON_EGG_MAP[profile.campaign.activeDragonId]
    : null;
  const economy = normalizeEconomyState(profile.economy);
  const activePotionBuffs = economy.activePotionBuffs;
  const bp = normalizeBattlePassState(profile.battlePass);
  const bpXpReq = getBattlePassCurrentXpRequirement(bp);
  const bpXpPct = Math.min(100, Math.round((bp.xp / Math.max(1, bpXpReq)) * 100));
  const bpBonusLevel = bp.bonusLevel ?? 0;
  const bpClaimable = getClaimableBattlePassCount(bp);

  const isAudioMuted = !profile.settings.bgmEnabled && !profile.settings.sfxEnabled;

  useEffect(() => {
    setBannerClosing(false);
    setBannerDismissed(readDismissedBannerState(bannerStorageKey, legendProgressKey));
  }, [bannerStorageKey, legendProgressKey]);

  useEffect(() => {
    return () => {
      if (closeBannerTimerRef.current !== null) {
        window.clearTimeout(closeBannerTimerRef.current);
      }
    };
  }, []);

  // Close audio popover when clicking outside
  useEffect(() => {
    if (!audioPanelOpen) return;
    const handlePointerDown = (ev: PointerEvent) => {
      if (
        audioPanelRef.current &&
        !audioPanelRef.current.contains(ev.target as Node)
      ) {
        setAudioPanelOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [audioPanelOpen]);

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

  const handleDismissCampaignBanner = () => {
    if (bannerClosing || bannerDismissed) return;
    audioEngine.playUiClick();
    setBannerClosing(true);
    try {
      window.sessionStorage.setItem(
        bannerStorageKey,
        JSON.stringify({ dismissed: true, progressKey: legendProgressKey })
      );
    } catch {
      // Non-fatal in restricted storage environments
    }
    if (closeBannerTimerRef.current !== null) {
      window.clearTimeout(closeBannerTimerRef.current);
    }
    closeBannerTimerRef.current = window.setTimeout(() => {
      setBannerDismissed(true);
      setBannerClosing(false);
      closeBannerTimerRef.current = null;
    }, 220);
  };

  const handleRestoreCampaignBanner = () => {
    audioEngine.playUiClick();
    if (closeBannerTimerRef.current !== null) {
      window.clearTimeout(closeBannerTimerRef.current);
      closeBannerTimerRef.current = null;
    }
    try {
      window.sessionStorage.removeItem(bannerStorageKey);
    } catch {
      // Non-fatal in restricted storage environments
    }
    setBannerClosing(false);
    setBannerDismissed(false);
  };

  const secondaryMenuItems: MenuDestination[] = [
    {
      id: 'campaign',
      label: 'CAMPANHA',
      icon: Crown,
      accentClass: 'text-amber-300',
      hoverBorder: 'hover:border-amber-400/75',
    },
    {
      id: 'characters',
      label: 'PERSONAGENS',
      icon: Users,
      accentClass: 'text-rose-300',
      hoverBorder: 'hover:border-rose-400/75',
    },
    {
      id: 'dragons',
      label: 'MEUS DRAGÕES',
      icon: Flame,
      accentClass: 'text-orange-300',
      hoverBorder: 'hover:border-orange-400/75',
    },
    {
      id: 'inventory',
      label: 'INVENTÁRIO',
      icon: Backpack,
      accentClass: 'text-sky-300',
      hoverBorder: 'hover:border-sky-400/75',
    },
    {
      id: 'shop',
      label: 'LOJA',
      icon: ShoppingBag,
      accentClass: 'text-purple-300',
      hoverBorder: 'hover:border-purple-400/75',
    },
    {
      id: 'missions',
      label: 'MISSÕES',
      icon: ScrollText,
      accentClass: 'text-emerald-300',
      hoverBorder: 'hover:border-emerald-400/75',
      badgeCount: claimableMissionsCount,
    },
    {
      id: 'journal',
      label: 'CÓDICE',
      icon: BookOpen,
      accentClass: 'text-sky-300',
      hoverBorder: 'hover:border-sky-400/75',
    },
    {
      id: 'settings',
      label: 'CONFIGURAÇÕES',
      icon: Settings,
      accentClass: 'text-slate-200',
      hoverBorder: 'hover:border-amber-300/70',
    },
  ];

  return (
    <div className="relative min-h-dvh w-full text-slate-100 flex flex-col justify-between overflow-x-hidden">
      {/* Full-Viewport Animated Castle & Five Dragons Backdrop */}
      <HomeSceneBackdrop />

      {/* TOP PLAYER HUD BAR */}
      <header
        className="relative z-30 w-full border-b border-amber-500/20 bg-[#090612]/94"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-2 sm:gap-4">
          {/* Player Identity: Avatar, Name, Level & XP Bar */}
          <button
            type="button"
            onClick={() => handleMenuAction('profile')}
            className="darkoria-btn-press group flex items-center gap-2.5 sm:gap-3 text-left min-h-[44px] min-w-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 rounded-xl pr-2"
            aria-label={`Perfil de ${profile.playerName}, nível ${profile.accountLevel}`}
          >
            <div className="relative shrink-0">
              <HeroAvatar
                heroId={profile.selectedHeroId}
                size="sm"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-amber-400/65 shadow-[0_0_16px_rgba(245,158,11,0.28)] group-hover:border-amber-300 transition-colors"
              />
              <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-[#120B22] border border-amber-400/75 font-mono-num text-[10px] font-bold text-amber-200 leading-none">
                {profile.accountLevel}
              </span>
              {claimableAchievementsCount > 0 && (
                <span
                  className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-[#0B0812] font-mono-num text-[10px] font-extrabold flex items-center justify-center"
                  title={`${claimableAchievementsCount} conquista(s) pronta(s)`}
                >
                  {claimableAchievementsCount}
                </span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-xs sm:text-sm text-amber-50 group-hover:text-amber-200 transition-colors truncate max-w-[110px] sm:max-w-[190px]">
                  {profile.playerName}
                </span>
                <span className="hidden sm:inline text-[11px] font-medium truncate max-w-[140px]" style={{ color: equippedTitle.color }}>
                  · {equippedTitle.name}
                </span>
              </div>

              <div className="mt-1 flex items-center gap-2">
                <div className="w-24 sm:w-36 h-1.5 rounded-full bg-black/75 border border-white/10 overflow-hidden">
                  <div
                    className="darkoria-shimmer-bar h-full bg-gradient-to-r from-purple-500 via-amber-400 to-yellow-200 transition-[width] duration-300"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                <span className="font-mono-num text-[10px] text-slate-300/90 whitespace-nowrap">
                  Nv.{profile.accountLevel} · {xpPct}%
                </span>
              </div>

              {(activePotionBuffs.strength ||
                activePotionBuffs.speed ||
                activePotionBuffs.resistance ||
                activePotionBuffs.mana ||
                activePotionBuffs.heal) && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                  {(activePotionBuffs.strength ?? 0) > 0 && (
                    <span
                      className="inline-flex items-center gap-0.5 text-rose-300 font-semibold"
                      title="Poção de Força (+12% Dano por carga)"
                    >
                      <Swords className="w-3 h-3" />+{12 * Math.min(5, activePotionBuffs.strength!)}%
                    </span>
                  )}
                  {(activePotionBuffs.speed ?? 0) > 0 && (
                    <span
                      className="inline-flex items-center gap-0.5 text-amber-300 font-semibold"
                      title="Poção de Velocidade (+10% Vel. Ataque/Mov.)"
                    >
                      <Zap className="w-3 h-3" />+10%
                    </span>
                  )}
                  {(activePotionBuffs.resistance ?? 0) > 0 && (
                    <span
                      className="inline-flex items-center gap-0.5 text-emerald-300 font-semibold"
                      title="Poção de Resistência (+15% Vida/Defesa)"
                    >
                      <Shield className="w-3 h-3" />+15%
                    </span>
                  )}
                  {(activePotionBuffs.mana ?? 0) > 0 && (
                    <span
                      className="inline-flex items-center gap-0.5 text-sky-300 font-semibold"
                      title="Poção de Mana (-15% Recarga)"
                    >
                      <Sparkles className="w-3 h-3" />-15%
                    </span>
                  )}
                  {(activePotionBuffs.heal ?? 0) > 0 && (
                    <span
                      className="inline-flex items-center gap-0.5 text-rose-200 font-semibold"
                      title="Poção de Vida (+15% Vida Máx.)"
                    >
                      <Flame className="w-3 h-3" />+15% HP
                    </span>
                  )}
                </div>
              )}
            </div>
          </button>

          {/* Right: Link Account CTA (Guest), Coins, Crystals & Quick Audio Controls */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {!firebaseUser ? (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenLogin();
                }}
                className="darkoria-btn-press min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/60 text-amber-200 text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title="Vincular conta Google ou E-mail para salvar progresso na nuvem"
              >
                <LogIn className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden sm:inline">Vincular Conta / Login</span>
                <span className="sm:hidden">Login</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleMenuAction('profile')}
                className={`hidden md:flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  firebaseUser.emailVerified && cloudStatus === 'synced'
                    ? 'text-emerald-300 hover:text-emerald-200'
                    : 'text-amber-300 hover:text-amber-200'
                }`}
                title={
                  firebaseUser.emailVerified
                    ? cloudStatus === 'synced'
                      ? `Nuvem Sincronizada: ${firebaseUser.email ?? firebaseUser.displayName ?? 'Conta Nuvem'}`
                      : 'Operando em Modo Local (sincroniza automaticamente a cada 3 min ou ao concluir eventos)'
                    : 'Confirme seu e-mail no Perfil para ativar o Cloud Save'
                }
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {!firebaseUser.emailVerified
                    ? 'Verificar E-mail'
                    : cloudStatus === 'synced'
                      ? 'Nuvem Sincronizada'
                      : 'Modo Local'}
                </span>
              </button>
            )}

            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onOpenAdmin();
                }}
                className="darkoria-btn-press min-h-[34px] px-2 py-1 rounded-lg bg-gradient-to-b from-amber-500/25 to-purple-900/40 hover:brightness-125 border border-amber-400/70 text-amber-200 flex items-center gap-1 cursor-pointer shrink-0 shadow-[0_0_12px_rgba(245,158,11,0.28)]"
                title="Super Admin Command Center"
                aria-label="Abrir Painel Administrativo"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden sm:inline text-[10px] font-bold uppercase tracking-wider">
                  Admin
                </span>
              </button>
            )}

            <div
              className="flex items-center gap-1.5 text-xs sm:text-sm"
              title="Moedas de Ouro"
            >
              <Coins className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-mono-num font-bold text-amber-100">
                {profile.coins.toLocaleString('pt-BR')}
              </span>
            </div>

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
              className="darkoria-btn-press min-h-[34px] px-2.5 py-1 rounded-xl bg-[#140F26]/90 hover:bg-[#1E1638] border border-sky-400/40 hover:border-sky-300/75 flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer transition-colors"
              title="Abrir Mercado dos Diamantes"
              aria-label="Abrir Mercado dos Diamantes"
            >
              <Gem className="w-4 h-4 text-sky-400 shrink-0" />
              <span
                data-hud-diamonds=""
                className="font-mono-num font-bold text-sky-100"
              >
                {profile.crystals.toLocaleString('pt-BR')}
              </span>
            </button>

            {/* Quick Audio Drawer Trigger */}
            <div className="relative" ref={audioPanelRef}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setAudioPanelOpen((v) => !v);
                }}
                className={`darkoria-btn-press min-w-[42px] min-h-[42px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                  audioPanelOpen
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-[#130E22]/85 border-amber-500/30 text-amber-200/90 hover:border-amber-400/75'
                }`}
                aria-label="Controle de música e áudio"
                aria-expanded={audioPanelOpen}
              >
                {isAudioMuted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-300" />
                )}
              </button>

              {audioPanelOpen && (
                <div className="animate-darkoria-modal-in absolute right-0 mt-2 w-72 rounded-2xl bg-[#110C1F]/98 border border-amber-400/40 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.85)] space-y-3.5 z-50">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-display text-xs font-bold tracking-wider text-amber-200">
                      ÁUDIO DE DARKORIA
                    </span>
                    <button
                      type="button"
                      onClick={() => setAudioPanelOpen(false)}
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Fechar painel de áudio"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Music Toggle & Slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-slate-200 font-medium">
                        <Music className="w-3.5 h-3.5 text-purple-400" />
                        Música Épica
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.unlockAudio();
                          const next = !profile.settings.bgmEnabled;
                          onUpdateSettings({ bgmEnabled: next });
                          if (next) audioEngine.setBgmTrack('menu');
                        }}
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                          profile.settings.bgmEnabled
                            ? 'bg-emerald-600/90 text-white'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {profile.settings.bgmEnabled ? 'Ligada' : 'Muda'}
                      </button>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={profile.settings.bgmVolume}
                        disabled={!profile.settings.bgmEnabled}
                        onChange={(e) =>
                          onUpdateSettings({ bgmVolume: Number(e.target.value) })
                        }
                        className="w-full accent-purple-400 cursor-pointer disabled:opacity-40"
                        aria-label="Volume da música"
                      />
                      <span className="font-mono-num text-[11px] text-slate-300 w-8 text-right">
                        {Math.round(profile.settings.bgmVolume * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* SFX Toggle & Slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-slate-200 font-medium">
                        <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                        Efeitos & Dragões
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !profile.settings.sfxEnabled;
                          onUpdateSettings({ sfxEnabled: next });
                        }}
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                          profile.settings.sfxEnabled
                            ? 'bg-emerald-600/90 text-white'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {profile.settings.sfxEnabled ? 'Ligado' : 'Mudo'}
                      </button>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={profile.settings.sfxVolume}
                        disabled={!profile.settings.sfxEnabled}
                        onChange={(e) =>
                          onUpdateSettings({ sfxVolume: Number(e.target.value) })
                        }
                        className="w-full accent-amber-400 cursor-pointer disabled:opacity-40"
                        aria-label="Volume dos efeitos sonoros"
                      />
                      <span className="font-mono-num text-[11px] text-slate-300 w-8 text-right">
                        {Math.round(profile.settings.sfxVolume * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* Dragon Roar Preview Button */}
                  <button
                    type="button"
                    onClick={() => audioEngine.playAmbientDragonEcho()}
                    className="w-full min-h-[36px] rounded-xl bg-[#1C1433] hover:bg-[#271C45] border border-amber-500/35 text-xs font-semibold text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Flame className="w-3.5 h-3.5 text-orange-400" />
                    <span>Ouvir Chamado dos Dragões</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* CENTER-TOP EPIC METALLIC LOGO (Leaves Castle & 5 Dragons Visible Below) */}
      <section className="relative z-10 w-full max-w-5xl mx-auto px-4 pt-3 sm:pt-5 pb-2 text-center pointer-events-none select-none">
        <div className="animate-darkoria-menu-enter inline-flex flex-col items-center">
          {/* Arcane Filigree Crown Line */}
          <div className="flex items-center justify-center gap-3 mb-1">
            <span className="w-10 sm:w-16 h-px bg-gradient-to-r from-transparent via-amber-400/80 to-amber-200" />
            <Sparkles className="w-3.5 h-3.5 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
            <span className="w-10 sm:w-16 h-px bg-gradient-to-l from-transparent via-amber-400/80 to-amber-200" />
          </div>

          {/* Metallic Gold Embossed DARKORIA Title with Periodic Glint */}
          <div className="relative inline-block overflow-hidden px-2">
            <h1 className="font-display darkoria-metallic-title text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-[0.18em] leading-none">
              DARKORIA
            </h1>
            <div
              className="animate-darkoria-logo-glint pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-amber-100/55 to-transparent mix-blend-screen"
              aria-hidden="true"
            />
          </div>

          {/* Subtitle with Wide Medieval Tracking */}
          <div className="mt-1.5 sm:mt-2 flex items-center justify-center gap-2.5">
            <span className="hidden sm:block w-8 h-px bg-gradient-to-r from-transparent to-amber-400/60" />
            <p className="font-display text-[11px] sm:text-xs md:text-sm font-semibold tracking-[0.28em] text-amber-100/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              A LENDA DOS CINCO DRAGÕES
            </p>
            <span className="hidden sm:block w-8 h-px bg-gradient-to-l from-transparent to-amber-400/60" />
          </div>
        </div>
      </section>

      {/* BREATHING VIEWPORT STAGE — Keeps the Castle, Portal & 5 Dragons Clean & Dramatic */}
      <div className="relative z-10 flex-1 min-h-[72px] sm:min-h-[120px] lg:min-h-[170px]" aria-hidden="true" />

      {/* BOTTOM COMMERCIAL COMMAND LAYER: CAMPAIGN HIGHLIGHT + OFFICIAL 8-BUTTON MENU */}
      <main
        className="relative z-20 w-full max-w-7xl mx-auto px-3 sm:px-6 pb-4 sm:pb-6 space-y-3"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-end">
          {/* LEFT: CAMPAIGN HIGHLIGHT PANEL */}
          {!bannerDismissed && (
            <section
              aria-label="Destaque da Campanha"
              className={`animate-darkoria-menu-enter lg:col-span-5 rounded-2xl p-[1.5px] bg-gradient-to-br from-amber-400/60 via-purple-500/35 to-rose-600/45 shadow-[0_18px_42px_rgba(0,0,0,0.75)] transition-all duration-200 ease-out origin-top ${
                bannerClosing
                  ? 'opacity-0 scale-[0.97] -translate-y-2 pointer-events-none'
                  : 'opacity-100 scale-100 translate-y-0'
              }`}
              style={{ animationDelay: '70ms' }}
            >
              <div className="rounded-[15px] bg-[#0D0919]/95 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 pt-0.5">
                    <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                    <h2 className="font-display text-xs sm:text-[15px] font-bold tracking-wider text-amber-200 truncate">
                      A LENDA DOS CINCO DRAGÕES
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isLegendComplete ? (
                      <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-500/30 to-yellow-400/25 border border-amber-300/75 text-[10px] font-display font-extrabold tracking-wider text-amber-200 whitespace-nowrap shadow-[0_0_14px_rgba(251,191,36,0.3)]">
                        100% CONCLUÍDO
                      </span>
                    ) : (
                      <span className="font-mono-num text-[11px] font-semibold text-amber-300/90 whitespace-nowrap">
                        {eggsFoundCount}/5 Ovos
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleDismissCampaignBanner}
                      className="darkoria-btn-press w-6 h-6 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 hover:border-amber-400/50 text-slate-400 hover:text-amber-100 flex items-center justify-center cursor-pointer transition-colors"
                      aria-label="Fechar banner A Lenda dos Cinco Dragões"
                      title="Ocultar cartão"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-200/90 leading-snug">
                  {isLegendComplete
                    ? 'Os cinco dragões ancestrais estão despertos! Enfrente Azrak no Desafio Final ou domine o Modo Pesadelo.'
                    : 'Cinco ovos ancestrais foram perdidos pelo mundo. Encontre-os, desperte seus dragões e impeça o retorno de Azrak, o Devorador de Almas.'}
                </p>

                {/* Saved Campaign Progress Meter */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-300/90">
                    <span>
                      Progresso da Jornada · {dragonsHatchedCount}/5 dragões despertos
                    </span>
                    <span className="font-mono-num font-bold text-amber-200">{campaignPct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-black/75 border border-white/10 overflow-hidden">
                    <div
                      className="darkoria-shimmer-bar h-full bg-gradient-to-r from-rose-600 via-amber-400 to-emerald-400 transition-[width] duration-300"
                      style={{ width: `${Math.max(6, campaignPct)}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleContinueCampaign}
                  className={`darkoria-btn-press relative overflow-hidden w-full max-w-[245px] mx-auto py-2 px-4 rounded-xl hover:brightness-115 border font-display font-semibold text-xs tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
                    isLegendComplete
                      ? 'bg-gradient-to-r from-[#7F1D1D] via-[#B45309] to-[#D97706] border-amber-300/85 text-amber-50 shadow-[0_0_24px_rgba(245,158,11,0.36)]'
                      : 'bg-gradient-to-r from-[#2D1A4B] via-[#4A1D42] to-[#78350F] border-amber-400/65 text-amber-100 shadow-[0_0_22px_rgba(245,158,11,0.22)]'
                  }`}
                >
                  <span>
                    {isLegendComplete ? 'DESAFIO FINAL: AZRAK' : 'CONTINUAR A JORNADA'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                </button>
              </div>
            </section>
          )}

          {/* RIGHT: DOMINANT JOGAR CTA + 7 OFFICIAL MENU BUTTONS */}
          <section
            aria-label="Menu principal de Darkoria"
            className={`animate-darkoria-menu-enter space-y-3 transition-all duration-200 ${
              bannerDismissed ? 'lg:col-span-8 lg:col-start-3' : 'lg:col-span-7'
            }`}
            style={{ animationDelay: '130ms' }}
          >
            {/* Primary Dominant Button: JOGAR */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleStartPlay}
                className="darkoria-cta-play animate-darkoria-gold-pulse relative overflow-hidden w-auto min-w-[168px] max-w-[196px] mx-auto py-1.5 px-5 rounded-xl border-[1.5px] border-amber-200/85 bg-gradient-to-r from-[#991B1B] via-[#D97706] to-[#F59E0B] text-[#0A0710] font-display font-bold text-sm tracking-[0.16em] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <div
                  className="pointer-events-none animate-darkoria-sheen absolute inset-y-0 w-20 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  aria-hidden="true"
                />
                <Play className="relative z-10 w-3.5 h-3.5 fill-current shrink-0" />
                <span className="relative z-10">JOGAR</span>
              </button>
            </div>

            {/* Active Hero / Arena Quiet Context Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] sm:text-xs text-slate-200/85">
              <span className="truncate">
                Herói: <strong className="text-amber-200">{hero.name}</strong> · Arena:{' '}
                <strong className="text-slate-100">{map.name}</strong>
                {activeDragonDef ? (
                  <>
                    {' '}
                    · Dragão:{' '}
                    <strong style={{ color: activeDragonDef.glowColor }}>
                      {activeDragonDef.dragonName}
                    </strong>
                  </>
                ) : null}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                {onStartOpenWorld && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onStartOpenWorld();
                    }}
                    className="text-sky-300 hover:text-sky-200 font-semibold underline underline-offset-4 cursor-pointer whitespace-nowrap"
                  >
                    Mundo Aberto [{profile.currentCoords?.x ?? 0},{profile.currentCoords?.y ?? 0}]
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleMenuAction('maps')}
                  className="text-amber-300 hover:text-amber-200 font-semibold underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  Alterar Arena ({profile.selectedGameMode === 'survival' ? 'Survival' : profile.selectedGameMode === 'open_world' ? 'Mundo' : 'Hunt'})
                </button>
              </div>
            </div>

            {/* Highlighted Seasonal Battle Pass Bar */}
            <button
              type="button"
              onClick={() => handleMenuAction('battle_pass')}
              className="darkoria-btn-press w-full rounded-xl px-3.5 py-2.5 bg-gradient-to-r from-[#1E1334]/92 via-[#2B173E]/92 to-[#3A1E14]/90 hover:brightness-115 border border-amber-400/45 flex items-center justify-between gap-3 cursor-pointer shadow-[0_6px_20px_rgba(0,0,0,0.45)]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="text-left min-w-0">
                  <div className="font-display text-xs font-bold tracking-wide text-amber-100 leading-snug whitespace-normal break-words">
                    PASSE DE BATALHA • TEMPORADA 1
                  </div>
                  <div className="text-[10px] text-slate-300 leading-snug">
                    {bp.isPremium ? 'Passe Dracônico Ativo · ' : 'Libere os Dragões 2 a 5 · '}
                    <span className="font-mono-num text-amber-200">
                      {bp.level >= BATTLE_PASS_MAX_LEVEL
                        ? `Nível ${BATTLE_PASS_MAX_LEVEL} + Nível Bónus ${bpBonusLevel}`
                        : `Nível ${bp.level}/${BATTLE_PASS_MAX_LEVEL}`}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="hidden sm:block w-24 h-1.5 rounded-full bg-black/60 border border-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-yellow-300"
                    style={{ width: `${Math.max(8, bpXpPct)}%` }}
                  />
                </div>
                {bpClaimable > 0 ? (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-[#07120E] font-mono-num text-[10px] font-extrabold">
                    {bpClaimable} Resgate(s)
                  </span>
                ) : (
                  <ChevronRight className="w-4 h-4 text-amber-300" />
                )}
              </div>
            </button>

            {/* Official Menu Buttons Grid (7 Destinations — Total 8 with JOGAR) */}
            <nav
              aria-label="Navegação principal"
              className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2"
            >
              {secondaryMenuItems.map((item) => {
                const Icon = item.icon;
                const isWideOnSmall = item.id === 'settings';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMenuAction(item.id)}
                    className={`darkoria-btn-press group relative overflow-hidden min-h-[48px] px-3 py-2.5 rounded-xl bg-[#100B1D]/94 hover:bg-[#1B1330]/96 border border-amber-500/25 ${item.hoverBorder} flex items-center justify-center gap-2 cursor-pointer transition-all shadow-[0_6px_18px_rgba(0,0,0,0.48)] ${
                      isWideOnSmall ? 'col-span-2 sm:col-span-2 lg:col-span-2' : ''
                    }`}
                  >
                    <span
                      className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"
                      aria-hidden="true"
                    />
                    <Icon className={`w-4 h-4 shrink-0 ${item.accentClass}`} />
                    <span className="font-display text-[11px] sm:text-xs font-bold tracking-[0.08em] text-slate-100 group-hover:text-amber-100 whitespace-nowrap truncate">
                      {item.label}
                    </span>
                    {item.badgeCount && item.badgeCount > 0 ? (
                      <span className="font-mono-num text-[10px] font-extrabold text-amber-300 ml-0.5">
                        ({item.badgeCount})
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Quiet Unboxed Quick Links for Full Feature Continuity (World Map, Treasures, Multiplayer) */}
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1.5 pt-0.5 text-[11px] sm:text-xs text-slate-300/85">
              {bannerDismissed && (
                <>
                  <button
                    type="button"
                    onClick={handleRestoreCampaignBanner}
                    className="inline-flex items-center gap-1 hover:text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
                    title="Reexibir banner A Lenda dos Cinco Dragões"
                  >
                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                    <span>Lenda dos Dragões</span>
                  </button>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={() => handleMenuAction('world_map')}
                className="inline-flex items-center gap-1 hover:text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MapIcon className="w-3.5 h-3.5 text-sky-400" />
                <span>Mapa do Mundo</span>
              </button>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <button
                type="button"
                onClick={() => handleMenuAction('treasures')}
                className="inline-flex items-center gap-1 hover:text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Tesouros Ancestrais</span>
              </button>
              {onOpenDiamondMarket && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onOpenDiamondMarket('vitrine', 'destaques');
                    }}
                    className="inline-flex items-center gap-1 text-sky-200 hover:text-sky-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Gem className="w-3.5 h-3.5 text-sky-400" />
                    <span>Mercado dos Diamantes</span>
                  </button>
                </>
              )}
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <button
                type="button"
                onClick={() => handleMenuAction('maps')}
                className="inline-flex items-center gap-1 hover:text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 text-emerald-400" />
                <span>Modos de Arena</span>
              </button>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <button
                type="button"
                onClick={() => handleMenuAction('multiplayer')}
                className="inline-flex items-center gap-1 hover:text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                <span>Multiplayer</span>
              </button>
              {onOpenGoogleDrive && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onOpenGoogleDrive();
                    }}
                    className="inline-flex items-center gap-1 hover:text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <HardDrive className="w-3.5 h-3.5 text-sky-300" />
                    <span>Google Drive</span>
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
