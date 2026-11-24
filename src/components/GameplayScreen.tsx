import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Crown,
  EyeOff,
  Flame,
  Map as MapIcon,
  MessageSquare,
  PackageOpen,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ScrollText,
  Shield,
  Skull,
  Sliders,
  Sparkles,
  Sword,
  Swords,
  Target,
  Timer,
  Wind,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DRAGON_EGG_MAP, DRAGON_SKILLS_MAP } from '../data/dragons';
import { RARITY_META } from '../data/equipment';
import { HERO_MAP } from '../data/heroes';
import { MAP_LOOKUP } from '../data/maps';
import { ELITE_MODIFIER_META, ENEMY_CATEGORY_META } from '../data/villains';
import { DarkoriaEngine } from '../game/engine';
import { renderDarkoriaFrame, renderFallbackMinimap } from '../game/renderer';
import { DarkoriaScene3D } from '../game/three/DarkoriaScene3D';
import { audioEngine, getBgmTrackForMap } from '../services/audio';
import { auth, recordWorldBossVictory } from '../services/firebase';
import {
  multiplayerService,
  PvPMatchEndedNotice,
  RealtimeSnapshot,
  WorldBossDefeatedNotice,
} from '../services/multiplayer';
import {
  getActivePotionCooldownMultiplier,
  getCombinedHeroCombatStats,
  getEquippedWeaponEnchantment,
  normalizeEconomyState,
} from '../services/storage';
import {
  CampaignRegionId,
  DragonId,
  GameSettings,
  HudSnapshot,
  MatchResult,
  PlayerProfile,
} from '../types/game';
import { ActiveMultiplayerMatch } from '../types/multiplayer';
import { EggDiscoveryCinematic } from './EggDiscoveryCinematic';
import { HeroAvatar } from './HeroAvatar';
import { VirtualJoystick } from './VirtualJoystick';

interface GameplayScreenProps {
  profile: PlayerProfile;
  matchKey: number;
  activeMultiplayerMatch?: ActiveMultiplayerMatch | null;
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
  onRestartMatch: () => void;
}

function formatClock(sec: number): string {
  const total = Math.max(0, Math.ceil(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function GameplayScreen({
  profile,
  matchKey,
  activeMultiplayerMatch = null,
  onMatchFinished,
  onEggDiscoveredImmediate,
  onExitToMenu,
  onExitToMultiplayer,
  onOpenSettings,
  onUpdateSettings,
  onRestartMatch,
}: GameplayScreenProps) {
  const webglMountRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scene3DRef = useRef<DarkoriaScene3D | null>(null);
  const engineRef = useRef<DarkoriaEngine | null>(null);
  const joystickVecRef = useRef({ x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const specialQueuedRef = useRef(false);
  const basicAttackHeldRef = useRef(false);
  const dodgeQueuedRef = useRef(false);
  const skillQueuedRef = useRef<1 | 2 | 3 | 4 | null>(null);
  const dragonCommandQueuedRef = useRef(false);
  const dragonSkillQueuedRef = useRef<1 | 2 | 3 | null>(null);
  const finishedOnceRef = useRef(false);
  const settingsRef = useRef(profile.settings);

  const hero = HERO_MAP[profile.selectedHeroId];
  const map = MAP_LOOKUP[profile.selectedMapId];

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    hp: 100,
    maxHp: 100,
    xp: 0,
    xpToNext: 165,
    level: 1,
    kills: 0,
    timeRemainingSec: profile.settings.matchDurationSec,
    totalDurationSec: profile.settings.matchDurationSec,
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
      maxCooldown: 2.4,
      active: false,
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
    companion: null,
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

  // Live Multiplayer HUD State (World Boss Raid, PvP Result, Quick Party Chat)
  const [rtSnap, setRtSnap] = useState<RealtimeSnapshot>(() => multiplayerService.getSnapshot());
  const [mpChatOpen, setMpChatOpen] = useState(false);
  const [mpChatInput, setMpChatInput] = useState('');
  const [pvpResult, setPvpResult] = useState<PvPMatchEndedNotice | null>(null);
  const [wbVictoryBanner, setWbVictoryBanner] = useState<WorldBossDefeatedNotice | null>(null);
  const [isMobilePortrait, setIsMobilePortrait] = useState(false);
  const [rotateToast, setRotateToast] = useState<string | null>(null);
  const rotateToastTimerRef = useRef<number | null>(null);
  const prevEngineDamageRef = useRef(0);
  const lastPvpStrikeSentRef = useRef(0);

  // Mobile landscape preference during active combat (safe fallback on all browsers)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    const checkOrientation = () => {
      const portrait = isTouch && window.innerWidth < 768 && window.innerHeight > window.innerWidth;
      setIsMobilePortrait(portrait);
    };
    checkOrientation();

    const orientApi = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void>; unlock?: () => void })
      | undefined;
    if (isTouch && orientApi?.lock) {
      try {
        void orientApi.lock('landscape').catch(() => {
          // Browsers outside fullscreen/PWA reject orientation lock silently
        });
      } catch {
        // Ignore synchronous orientation lock rejections
      }
    }

    window.addEventListener('resize', checkOrientation, { passive: true });
    window.addEventListener('orientationchange', checkOrientation, { passive: true });
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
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

  const handleRotateToLandscape = async () => {
    audioEngine.playUiClick();
    const orientApi = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
      | undefined;
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => undefined);
      }
      if (orientApi?.lock) {
        await orientApi.lock('landscape');
        setRotateToast(null);
        return;
      }
    } catch {
      // Browser blocked programmatic rotation (e.g. iOS Safari)
    }
    setRotateToast('Gire o aparelho para o modo horizontal.');
    if (rotateToastTimerRef.current) {
      window.clearTimeout(rotateToastTimerRef.current);
    }
    rotateToastTimerRef.current = window.setTimeout(() => {
      setRotateToast(null);
    }, 3000);
  };

  useEffect(() => {
    npcModalOpenRef.current = npcModalOpen;
  }, [npcModalOpen]);

  useEffect(() => {
    mapModalOpenRef.current = mapModalOpen;
  }, [mapModalOpen]);

  // Apply Settings changes live mid-match (audio, targetFps, damage numbers, screen shake, FPS counter)
  useEffect(() => {
    settingsRef.current = profile.settings;
    if (engineRef.current) {
      engineRef.current.settings = profile.settings;
    }
  }, [profile.settings]);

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
    joystickVecRef.current = { x: 0, y: 0 };
    keysRef.current.clear();
    specialQueuedRef.current = false;
    basicAttackHeldRef.current = false;
    dodgeQueuedRef.current = false;
    skillQueuedRef.current = null;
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

    const isCampaignRegion = Boolean(map.isCampaignRegion && map.eggId);
    const campaignRegionId = isCampaignRegion ? (map.id as CampaignRegionId) : null;
    const isSurvivalMode =
      profile.selectedGameMode === 'survival' && !isCampaignRegion && !activeMultiplayerMatch;
    const eco = normalizeEconomyState(profile.economy);
    const eggAlreadyOwned =
      isCampaignRegion && map.eggId
        ? profile.campaign.eggs[map.eggId].status !== 'not_found'
        : false;

    if (campaignRegionId) {
      void multiplayerService.startExpeditionSession(profile.playerId, campaignRegionId);
    }

    const engine = new DarkoriaEngine({
      heroId: profile.selectedHeroId,
      mapId: profile.selectedMapId,
      effectiveStats,
      settings: profile.settings,
      activeDragon,
      eggAlreadyOwned,
      isSurvivalMode,
      weaponEnchantment: getEquippedWeaponEnchantment(profile),
      skillCooldownMultiplier: getActivePotionCooldownMultiplier(profile),
      dungeonKeysCount: eco.bag['spc_dungeon_key'] ?? 0,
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
          onEggDiscoveredImmediate({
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
    setHud(engine.getHudSnapshot());
    setDelayedHpPct(100);
    setDelayedBossHpPct(100);

    // Initialize Three.js 3D isometric scene inside isolated container (with safe 2D fallback if WebGL is unavailable)
    let scene3D: DarkoriaScene3D | null = null;
    if (webglMountRef.current) {
      try {
        scene3D = new DarkoriaScene3D(webglMountRef.current, engine);
        scene3DRef.current = scene3D;
      } catch {
        scene3D = null;
        scene3DRef.current = null;
      }
    }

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
        dodgeQueuedRef.current = true;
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
      } else if (k === ' ') {
        e.preventDefault();
        specialQueuedRef.current = true;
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
      }
    };

    const handleWindowBlur = () => {
      keysRef.current.clear();
      basicAttackHeldRef.current = false;
    };

    const handleWheel = (e: WheelEvent) => {
      if (!scene3DRef.current) return;
      scene3DRef.current.adjustZoom(e.deltaY > 0 ? 0.06 : -0.06);
    };

    const handleResize = () => {
      const mount = webglMountRef.current;
      if (mount && scene3DRef.current) {
        scene3DRef.current.resize(
          mount.clientWidth || window.innerWidth,
          mount.clientHeight || window.innerHeight
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let cancelSoftPace: (() => void) | null = null;
    let unmounted = false;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const tick = () => {
      if (unmounted) return;
      const now = performance.now();
      const liveSettings = settingsRef.current;
      const minFrameMs = (liveSettings.targetFps ?? 60) <= 30 ? 1000 / 31.5 : 0;
      const elapsedMs = now - lastTime;
      if (minFrameMs > 0 && elapsedMs < minFrameMs) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, elapsedMs / 1000));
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

      engine.step(dt, {
        tick: engine.tick + 1,
        playerId: profile.playerId,
        moveX,
        moveY,
        castSpecial,
        basicAttack: basicAttackHeldRef.current,
        dodge,
        castSkillIndex,
        commandDragon,
        commandDragonSkill,
      });

      // Live WebSocket Multiplayer Sync (3D Remote Avatars + World Boss Damage + PvP Strikes)
      if (activeMultiplayerMatch) {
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

        // Stream player damage delta to Authoritative Global World Boss
        if (activeMultiplayerMatch.mode === 'world_boss') {
          const totalDmg = Math.round(engine.damageDealt);
          const deltaDmg = totalDmg - prevEngineDamageRef.current;
          if (deltaDmg > 0) {
            prevEngineDamageRef.current = totalDmg;
            multiplayerService.sendWorldBossHit(deltaDmg, false);
          }
        }

        // Authoritative PvP Arena strike detection against live remote opponent
        if (
          activeMultiplayerMatch.mode === 'pvp_arena' &&
          (engine.player.swingAnimTimer > 0.05 || castSkillIndex !== null || castSpecial)
        ) {
          const nowMs = performance.now();
          if (nowMs - lastPvpStrikeSentRef.current >= 240) {
            const remotes = multiplayerService.getRemotePlayers();
            const strikeRange = Math.max(150, engine.player.range + 40);
            for (const rival of remotes) {
              if (!rival.isEnemyInPvP || rival.hp <= 0) continue;
              const dist = Math.hypot(rival.x - engine.player.x, rival.y - engine.player.y);
              if (dist <= strikeRange) {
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
      }

      const overlayCanvas = overlayCanvasRef.current;
      const cssW = overlayCanvas?.clientWidth || window.innerWidth;
      const cssH = overlayCanvas?.clientHeight || window.innerHeight;

      if (scene3D) {
        if (activeMultiplayerMatch) {
          scene3D.syncRemotePlayers(
            multiplayerService.getRemotePlayers(),
            dt,
            engine.elapsedSec
          );
        }
        scene3D.resize(cssW, cssH);
        scene3D.syncAndRender(engine, dt);
      }

      if (overlayCanvas) {
        const resScale = settingsRef.current.resolutionScale ?? 1.0;
        const dpr = Math.min(
          settingsRef.current.performanceMode === 'mobile_eco' ? 1.0 : 2,
          Math.max(0.75, (window.devicePixelRatio || 1) * resScale)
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
          if (scene3D) {
            scene3D.renderOverlay2D(ctx, engine, cssW, cssH, false);
          } else {
            // Graceful fallback if WebGL is disabled in browser
            renderDarkoriaFrame(ctx, engine, cssW, cssH, false);
          }
          ctx.restore();
        }
      }

      const minimapCanvas = minimapCanvasRef.current;
      if (minimapCanvas) {
        const mCssSize = minimapCanvas.clientWidth || 96;
        const mDpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        const mTarget = Math.round(mCssSize * mDpr);
        if (minimapCanvas.width !== mTarget || minimapCanvas.height !== mTarget) {
          minimapCanvas.width = mTarget;
          minimapCanvas.height = mTarget;
        }
        const mCtx = minimapCanvas.getContext('2d');
        if (mCtx) {
          mCtx.save();
          mCtx.scale(mDpr, mDpr);
          if (scene3D) {
            scene3D.renderMinimapStandalone(mCtx, engine, mCssSize);
          } else {
            renderFallbackMinimap(mCtx, engine, mCssSize);
          }
          mCtx.restore();
        }
      }

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.08 || engine.pendingLevelUpChoices) {
        hudSyncAccum = 0;
        setHud(engine.getHudSnapshot());
      }

      if (!engine.isFinished) {
        if (scene3D && scene3D.isSoftwareGl) {
          cancelSoftPace = scene3D.afterSoftwareDraw(tick);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      if (cancelSoftPace) cancelSoftPace();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleResize);
      if (scene3D) {
        scene3D.dispose();
        scene3DRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchKey]);

  const handleTogglePause = () => {
    const eng = engineRef.current;
    if (!eng || eng.pendingLevelUpChoices || eng.pendingEggDiscovery || eng.isFinished) return;
    audioEngine.playUiClick();
    if (npcModalOpen) {
      setNpcModalOpen(false);
      eng.setPaused(false);
      setHud(eng.getHudSnapshot());
      return;
    }
    if (mapModalOpen) {
      setMapModalOpen(false);
      eng.setPaused(false);
      setHud(eng.getHudSnapshot());
      return;
    }
    eng.setPaused(!eng.isPaused);
    setHud(eng.getHudSnapshot());
  };

  const handleOpenNpcDialogue = () => {
    const eng = engineRef.current;
    if (!eng || eng.isFinished || eng.pendingLevelUpChoices || eng.pendingEggDiscovery) return;
    audioEngine.playUiClick();
    eng.setPaused(true);
    setNpcModalOpen(true);
    setHud(eng.getHudSnapshot());
  };

  const handleCloseNpcDialogue = () => {
    const eng = engineRef.current;
    audioEngine.playUiClick();
    setNpcModalOpen(false);
    if (eng && !eng.isFinished) {
      eng.setPaused(false);
      setHud(eng.getHudSnapshot());
    }
  };

  const handleAcceptNpcQuest = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.acceptNpcQuest();
    setNpcModalOpen(false);
    eng.setPaused(false);
    setHud(eng.getHudSnapshot());
  };

  const handleActivatePortal = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.activateDungeonPortal();
    setHud(eng.getHudSnapshot());
  };

  const handleToggleTacticalMap = () => {
    const eng = engineRef.current;
    if (!eng || eng.isFinished || eng.pendingLevelUpChoices || eng.pendingEggDiscovery || npcModalOpen) return;
    audioEngine.playUiClick();
    const nextOpen = !mapModalOpen;
    setMapModalOpen(nextOpen);
    eng.setPaused(nextOpen);
    setHud(eng.getHudSnapshot());
  };

  const handlePickEvolution = (id: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.selectEvolution(id);
    setHud(eng.getHudSnapshot());
  };

  const handleDismissEggDiscovery = () => {
    const eng = engineRef.current;
    if (!eng) return;
    audioEngine.playUiClick();
    eng.dismissEggDiscovery();
    setHud(eng.getHudSnapshot());
  };

  const handleTriggerDodge = () => {
    dodgeQueuedRef.current = true;
  };

  const handleTriggerSkill = (slot: 1 | 2 | 3 | 4) => {
    skillQueuedRef.current = slot;
  };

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

  const skill1 = hud.skills[0];
  const skill2 = hud.skills[1];
  const skill3 = hud.skills[2];
  const ultimateSkill = hud.skills[3];

  const ultimateChargePct = Math.max(0, Math.min(100, Math.round(ultimateSkill?.chargePct ?? 0)));
  const ultimateReady =
    Boolean(ultimateSkill) && ultimateChargePct >= 100 && ultimateSkill.cooldown <= 0.05;
  const dodgeReady = hud.dodge.cooldown <= 0.05;
  const dodgePct = dodgeReady
    ? 100
    : Math.max(0, Math.min(100, (1 - hud.dodge.cooldown / Math.max(0.1, hud.dodge.maxCooldown)) * 100));

  const isFinalSeconds = !hud.isSurvival && hud.timeRemainingSec <= 15;
  const isLowHp = hpPct <= 25;
  const activePotionBuffs = normalizeEconomyState(profile.economy).activePotionBuffs;

  const BasicAttackIcon =
    hero.id === 'kael'
      ? Sword
      : hero.id === 'lunara'
        ? Target
        : hero.id === 'morvan'
          ? Sparkles
          : hero.id === 'ryker'
            ? Zap
            : Shield;

  const getSkillIcon = (slot: 1 | 2 | 3) => {
    if (slot === 1) return Swords;
    if (slot === 2) return hero.id === 'kael' || hero.id === 'theron' ? Shield : Sparkles;
    return Flame;
  };

  return (
    <div className="fixed inset-0 w-full h-dvh box-border overflow-hidden bg-[#07060B] game-surface">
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

      {/* 1. Unified Top Combat HUD — Respects env(safe-area-inset-top), Two Clean Non-Overlapping Rows + Top-Right Minimap & Combo */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-40 box-border flex flex-col gap-1.5"
        style={{
          paddingTop: 'max(8px, calc(8px + env(safe-area-inset-top, 0px)))',
          paddingLeft: 'max(10px, calc(10px + env(safe-area-inset-left, 0px)))',
          paddingRight: 'max(10px, calc(10px + env(safe-area-inset-right, 0px)))',
        }}
      >
        {/* Row 1 (Left -> Right): Hero Portrait & Bars | Timer & Kills | Compact Map, Rotate & Pause Buttons */}
        <div className="w-full max-w-6xl mx-auto box-border flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Left: Ornate Hero Medallion + HP & XP Bars */}
          <div
            className={`darkoria-panel relative min-w-0 flex-1 max-w-[188px] sm:max-w-[270px] box-border rounded-xl sm:rounded-2xl border p-1.5 sm:p-2 transition-colors duration-200 ${
              isLowHp
                ? 'border-red-500/65 shadow-[0_0_18px_rgba(220,38,38,0.24)]'
                : hud.shieldActiveSec > 0
                  ? 'border-amber-400/75 shadow-[0_0_18px_rgba(245,158,11,0.24)]'
                  : 'border-amber-500/30'
            }`}
          >
            <div
              className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/55 to-transparent"
              aria-hidden="true"
            />

            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              {/* Hero Portrait with Forged Level Crest */}
              <div className="relative shrink-0">
                <HeroAvatar
                  heroId={hero.id}
                  size="sm"
                  className={`rounded-xl border-2 shadow-inner ${
                    hud.shieldActiveSec > 0
                      ? 'border-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.4)]'
                      : 'border-amber-500/55'
                  }`}
                />
                <div
                  className="absolute -bottom-1 -right-1 min-w-[18px] sm:min-w-[20px] h-[17px] sm:h-[19px] px-1 rounded-md bg-gradient-to-b from-amber-400 to-amber-700 border border-amber-200/80 shadow-md flex items-center justify-center"
                  title={`Nível ${hud.level}`}
                >
                  <span className="font-mono-num text-[9px] sm:text-[10px] font-extrabold text-[#120A1A] leading-none">
                    {hud.level}
                  </span>
                </div>
              </div>

              {/* Hero Name + HP + XP Bars */}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-1 mb-0.5 sm:mb-1 leading-tight">
                  <span className="font-display text-[11px] sm:text-[13px] font-bold text-amber-100 tracking-wide truncate leading-tight">
                    {hero.name}
                  </span>
                  <span
                    className={`font-mono-num text-[10px] sm:text-[11px] font-semibold shrink-0 leading-tight ${
                      isLowHp ? 'text-red-300' : 'text-slate-200'
                    }`}
                  >
                    {hud.hp}/{hud.maxHp}
                  </span>
                </div>

                {/* HP Bar */}
                <div className="relative h-2 sm:h-2.5 w-full rounded-md bg-[#090711] border border-white/10 overflow-hidden shadow-[inset_0_2px_5px_rgba(0,0,0,0.85)] mb-1">
                  <div
                    className="absolute inset-y-0 left-0 bg-amber-300/70 transition-[width] duration-300 ease-out"
                    style={{ width: `${delayedHpPct}%` }}
                  />
                  <div
                    className={`relative h-full transition-[width] duration-100 ${
                      hpPct > 50
                        ? 'bg-gradient-to-r from-emerald-700 via-emerald-500 to-teal-400'
                        : hpPct > 25
                          ? 'bg-gradient-to-r from-amber-700 via-amber-500 to-yellow-400'
                          : 'bg-gradient-to-r from-red-900 via-red-600 to-rose-500'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  >
                    <div className="absolute inset-x-0 top-0 h-[35%] bg-white/20" />
                  </div>
                  <div
                    className="pointer-events-none absolute inset-0 flex justify-evenly"
                    aria-hidden="true"
                  >
                    <span className="w-px h-full bg-black/35" />
                    <span className="w-px h-full bg-black/35" />
                    <span className="w-px h-full bg-black/35" />
                  </div>
                </div>

                {/* Crystalline XP Bar */}
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-[8px] sm:text-[9px] font-bold tracking-wider text-sky-300/90 uppercase shrink-0">
                    XP
                  </span>
                  <div className="relative flex-1 min-w-[24px] h-1.5 sm:h-2 rounded-sm bg-[#090711] border border-sky-400/20 overflow-hidden shadow-[inset_0_1px_3px_rgba(0,0,0,0.85)]">
                    <div
                      className="relative h-full bg-gradient-to-r from-blue-600 via-sky-400 to-purple-400 transition-[width] duration-150 overflow-hidden"
                      style={{ width: `${xpPct}%` }}
                    >
                      <div className="absolute inset-x-0 top-0 h-[40%] bg-white/25" />
                      {xpPct > 6 && (
                        <div className="animate-darkoria-sheen absolute inset-y-0 w-8 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                      )}
                    </div>
                  </div>
                  <span className="hidden sm:inline font-mono-num text-[9px] sm:text-[10px] text-sky-200/90 shrink-0">
                    {hud.xp}/{hud.xpToNext}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Center: Timer & Kill Counter (+ Survival Wave / Shield) */}
          <div
            className={`darkoria-panel relative shrink-0 box-border flex items-center gap-1.5 sm:gap-3 rounded-xl sm:rounded-2xl border px-2 sm:px-3.5 py-1.5 sm:py-2 ${
              isFinalSeconds
                ? 'border-red-500/60 shadow-[0_0_16px_rgba(239,68,68,0.24)]'
                : 'border-amber-500/30'
            }`}
          >
            <div
              className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent"
              aria-hidden="true"
            />
            {hud.isSurvival && (
              <>
                <span className="font-display text-[9px] sm:text-xs font-extrabold tracking-wider text-orange-300 whitespace-nowrap">
                  O{hud.survivalWave ?? 1}
                </span>
                <span className="w-px h-3.5 sm:h-4 bg-purple-400/25 shrink-0" aria-hidden="true" />
              </>
            )}
            <div className="flex items-center gap-1 sm:gap-1.5">
              <Timer
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  isFinalSeconds ? 'text-red-400' : 'text-amber-400'
                }`}
              />
              <span
                className={`font-mono-num text-[11px] sm:text-sm font-bold tracking-tight leading-none whitespace-nowrap ${
                  isFinalSeconds ? 'text-red-200' : 'text-amber-100'
                }`}
              >
                {formatClock(hud.timeRemainingSec)}
              </span>
            </div>

            <span className="w-px h-3.5 sm:h-4 bg-purple-400/25 shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-1 sm:gap-1.5">
              <Skull className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400 shrink-0" />
              <span className="font-mono-num text-[11px] sm:text-sm font-bold text-slate-100 leading-none whitespace-nowrap">
                {hud.kills}
              </span>
            </div>

            {hud.shieldActiveSec > 0 && (
              <>
                <span className="w-px h-3.5 sm:h-4 bg-purple-400/25 shrink-0" aria-hidden="true" />
                <div className="flex items-center gap-0.5 text-amber-300">
                  <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="font-mono-num text-[10px] sm:text-xs font-bold leading-none whitespace-nowrap">
                    {hud.shieldActiveSec.toFixed(0)}s
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Right: Optional FPS + Desktop Zoom + Map + Compact Girar Tela + Chat + Pause */}
          <div className="pointer-events-auto shrink-0 flex items-center gap-1 sm:gap-1.5">
            {profile.settings.showFpsCounter && (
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
              onClick={() => scene3DRef.current?.adjustZoom(-0.1)}
              className="hidden md:flex darkoria-panel w-10 h-10 items-center justify-center rounded-xl border border-amber-500/25 text-amber-200/85 hover:border-amber-400/70 hover:text-amber-100 active:scale-95 transition-all cursor-pointer"
              aria-label="Aproximar câmera 3D"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scene3DRef.current?.adjustZoom(0.1)}
              className="hidden md:flex darkoria-panel w-10 h-10 items-center justify-center rounded-xl border border-amber-500/25 text-amber-200/85 hover:border-amber-400/70 hover:text-amber-100 active:scale-95 transition-all cursor-pointer"
              aria-label="Afastar câmera 3D"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleTacticalMap}
              className={`darkoria-panel w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl border transition-all active:scale-95 cursor-pointer ${
                mapModalOpen
                  ? 'border-amber-300 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                  : 'border-amber-500/30 text-amber-100 hover:border-amber-400/75 hover:text-amber-200'
              }`}
              aria-label="Abrir Mapa Tático da Região"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            {isMobilePortrait && (
              <button
                type="button"
                onClick={handleRotateToLandscape}
                className="darkoria-panel w-9 h-9 flex items-center justify-center rounded-xl border border-amber-400/45 text-amber-200 hover:border-amber-300 active:scale-95 transition-all cursor-pointer"
                title="Girar Tela para Modo Horizontal"
                aria-label="Girar Tela para Modo Horizontal"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            )}
            {activeMultiplayerMatch && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setMpChatOpen((v) => !v);
                }}
                className={`darkoria-panel w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl border transition-all active:scale-95 cursor-pointer ${
                  mpChatOpen
                    ? 'border-sky-300 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.35)]'
                    : 'border-sky-500/35 text-sky-200 hover:border-sky-300'
                }`}
                aria-label="Abrir Chat da Sala Multiplayer"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleTogglePause}
              className="darkoria-panel w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl border border-amber-500/30 text-amber-100 hover:border-amber-400/75 hover:text-amber-200 active:scale-95 transition-all cursor-pointer"
              aria-label="Pausar partida"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Below Row 1: Left/Center Row 2 + Banners | Top-Right Minimap + Compact Combo */}
        <div className="w-full max-w-6xl mx-auto flex items-start justify-between gap-2">
          {/* Left/Center Main Column (never collides with top-right Minimap or Combo) */}
          <div className="min-w-0 flex-1 flex flex-col items-start gap-1.5">
            {/* Row 2: Active Potion Buff Badges + Objective Bar + Baús + Secondary Quest / Portal */}
            <div className="w-full flex flex-wrap items-center gap-1.5">
              {(activePotionBuffs.heal ?? 0) > 0 && (
                <span className="darkoria-panel inline-flex items-center gap-1 rounded-lg border border-rose-400/35 px-2 py-0.5 text-[10px] font-semibold text-rose-200 whitespace-nowrap">
                  <Flame className="w-3 h-3 text-rose-300 shrink-0" />
                  +15% HP
                </span>
              )}
              {(activePotionBuffs.strength ?? 0) > 0 && (
                <span className="darkoria-panel inline-flex items-center gap-1 rounded-lg border border-rose-500/35 px-2 py-0.5 text-[10px] font-semibold text-rose-300 whitespace-nowrap">
                  <Swords className="w-3 h-3 shrink-0" />+{12 * Math.min(5, activePotionBuffs.strength!)}% ATQ
                </span>
              )}
              {(activePotionBuffs.speed ?? 0) > 0 && (
                <span className="darkoria-panel inline-flex items-center gap-1 rounded-lg border border-amber-400/35 px-2 py-0.5 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
                  <Zap className="w-3 h-3 text-amber-300 shrink-0" />
                  +10% VEL
                </span>
              )}
              {(activePotionBuffs.resistance ?? 0) > 0 && (
                <span className="darkoria-panel inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 whitespace-nowrap">
                  <Shield className="w-3 h-3 text-emerald-300 shrink-0" />
                  +15% DEF
                </span>
              )}
              {(activePotionBuffs.mana ?? 0) > 0 && (
                <span className="darkoria-panel inline-flex items-center gap-1 rounded-lg border border-sky-400/35 px-2 py-0.5 text-[10px] font-semibold text-sky-200 whitespace-nowrap">
                  <Sparkles className="w-3 h-3 text-sky-300 shrink-0" />
                  -15% CD
                </span>
              )}

              {hud.expedition && (
                <div className="darkoria-panel rounded-lg border border-amber-500/35 px-2.5 py-0.5 flex items-center gap-1.5 max-w-full">
                  <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="font-display text-[10px] sm:text-[11px] font-bold text-amber-100 tracking-wide leading-snug">
                    {hud.expedition.eggCollectedThisMatch
                      ? `${hud.expedition.eggName} Recuperado!`
                      : hud.expedition.eggManifested
                        ? 'Toque no Ovo Ancestral no Altar!'
                        : hud.expedition.guardianSpawned
                          ? 'Derrote o Guardião do Ovo!'
                          : hud.expedition.dungeonUnlocked
                            ? 'Altar Revelado — Entre na Masmorra'
                            : `PISTAS ${hud.expedition.cluesFound}/${hud.expedition.cluesTotal} • BÚSSOLA ARCANA`}
                  </span>
                </div>
              )}

              {!hud.expedition && hud.isSurvival && (
                <div className="darkoria-panel rounded-lg border border-orange-500/40 px-2.5 py-0.5 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span className="font-display text-[10px] sm:text-[11px] font-bold text-orange-200 whitespace-nowrap">
                    SOBREVIVÊNCIA • ONDA {hud.survivalWave ?? 1}
                  </span>
                </div>
              )}

              <div className="darkoria-panel rounded-lg border border-amber-500/30 px-2 py-0.5 flex items-center gap-1 text-[10px] sm:text-[11px] text-amber-100 whitespace-nowrap">
                <PackageOpen className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="font-semibold">
                  Baús {hud.openWorld.chestsOpened}/{hud.openWorld.chestsTotal}
                </span>
              </div>

              {hud.openWorld.npc && hud.openWorld.npc.quest.status === 'active' && (
                <div className="darkoria-panel rounded-lg border border-emerald-400/45 px-2 py-0.5 flex items-center gap-1 text-[10px] sm:text-[11px] text-emerald-100">
                  <ScrollText className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="font-semibold truncate max-w-[165px] sm:max-w-[230px]">
                    {hud.openWorld.npc.quest.title}: {hud.openWorld.npc.quest.progress}/
                    {hud.openWorld.npc.quest.target}
                  </span>
                </div>
              )}

              {hud.openWorld.npc && hud.openWorld.npc.quest.status === 'completed' && (
                <div className="darkoria-panel rounded-lg border border-emerald-500/35 px-2 py-0.5 flex items-center gap-1 text-[10px] sm:text-[11px] text-emerald-200 whitespace-nowrap">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="font-semibold">Missão Concluída</span>
                </div>
              )}

              {hud.openWorld.portal?.engaged && !hud.openWorld.portal.cleared && (
                <div className="darkoria-panel rounded-lg border border-purple-400/55 px-2 py-0.5 flex items-center gap-1 text-[10px] sm:text-[11px] text-purple-100 whitespace-nowrap">
                  <Sparkles className="w-3 h-3 text-purple-300 shrink-0" />
                  <span className="font-semibold">
                    Fenda: {hud.openWorld.portal.remainingEnemies} guardiões
                  </span>
                </div>
              )}
            </div>

            {/* Non-blocking Rotate Hint Toast (when browser blocks programmatic landscape lock) */}
            {rotateToast && (
              <div className="rounded-lg border border-amber-400/55 bg-[#140D24]/95 px-2.5 py-1 text-[11px] font-medium text-amber-100 shadow-lg">
                {rotateToast}
              </div>
            )}

            {/* Discrete Auto-LevelUp Notification Toast (when Auto: ON picks without pausing combat) */}
            {hud.autoLevelNotice && hud.autoLevelNotice.timerSec > 0 && (
              <div
                className="darkoria-panel rounded-lg border px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-semibold text-amber-100 shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
                style={{
                  borderColor: `${hud.autoLevelNotice.accentColor}99`,
                }}
              >
                <Sparkles
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: hud.autoLevelNotice.accentColor }}
                />
                <span className="whitespace-nowrap">
                  Nível {hud.autoLevelNotice.level}: {hud.autoLevelNotice.summary}
                </span>
              </div>
            )}

            {/* Companion Dragon Status & Skills (Left-Aligned so Right Combat Buttons stay completely clear) */}
            {hud.companion && (
              <div className="pointer-events-auto flex flex-col items-start gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (hud.companion?.commandReady) {
                      dragonCommandQueuedRef.current = true;
                    }
                  }}
                  className={`darkoria-panel rounded-lg border px-2.5 py-1 text-[10px] sm:text-[11px] flex items-center gap-1.5 transition-all ${
                    hud.companion.commandReady
                      ? 'cursor-pointer shadow-[0_0_14px_rgba(251,191,36,0.32)] hover:brightness-110'
                      : 'cursor-default opacity-90'
                  }`}
                  style={{
                    borderColor: hud.companion.commandReady
                      ? '#FBBF24'
                      : `${hud.companion.accentColor}77`,
                  }}
                  title={`${hud.companion.synergyName} — Clique ou pressione V quando pronto para Comando Dracônico (+35%)`}
                >
                  <Flame
                    className="w-3 h-3 shrink-0"
                    style={{ color: hud.companion.accentColor }}
                  />
                  <span className="font-display font-bold text-slate-100 whitespace-nowrap">
                    {hud.companion.name} Nv.{hud.companion.level}
                  </span>
                  <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-black/55 border border-white/15 text-[9px] font-semibold text-amber-200 whitespace-nowrap">
                    {hud.companion.evolutionLabel}
                  </span>
                  <span
                    className={`font-mono-num text-[10px] font-bold whitespace-nowrap ${
                      hud.companion.commandReady ? 'text-amber-300' : 'text-slate-300'
                    }`}
                  >
                    {hud.companion.commandReady
                      ? 'COMANDAR [V]'
                      : `${hud.companion.skillCooldown.toFixed(1)}s`}
                  </span>
                  {hud.companion.stealthActiveSec > 0 && (
                    <span className="flex items-center gap-0.5 text-purple-300 font-semibold whitespace-nowrap">
                      <EyeOff className="w-3 h-3" />
                      {hud.companion.stealthActiveSec.toFixed(1)}s
                    </span>
                  )}
                </button>

                {hud.companion.skills && hud.companion.skills.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {hud.companion.skills.map((sk) => (
                      <button
                        key={sk.id}
                        type="button"
                        disabled={!sk.ready}
                        onClick={() => {
                          if (sk.ready) {
                            dragonSkillQueuedRef.current = sk.slot;
                          }
                        }}
                        title={
                          sk.unlocked
                            ? `${sk.name} — Toque para ativar (+35% Vínculo)`
                            : `${sk.name} — Desbloqueia no Nível ${sk.unlockLevel}`
                        }
                        className={`px-2 py-0.5 rounded-lg border text-[9px] sm:text-[10px] font-display font-bold flex items-center gap-1 transition-all ${
                          sk.ready
                            ? 'bg-[#19122B]/95 text-amber-100 cursor-pointer hover:brightness-110 shadow-[0_0_10px_rgba(251,191,36,0.28)]'
                            : sk.unlocked
                              ? 'bg-black/70 text-slate-400 border-white/15 cursor-default'
                              : 'bg-black/55 text-slate-500 border-white/10 opacity-70 cursor-not-allowed'
                        }`}
                        style={{
                          borderColor: sk.ready ? sk.accentColor : undefined,
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: sk.ready
                              ? sk.accentColor
                              : sk.unlocked
                                ? '#64748B'
                                : '#334155',
                          }}
                        />
                        <span className="whitespace-nowrap">{sk.shortLabel}</span>
                        {!sk.unlocked ? (
                          <span className="font-mono-num text-[9px] text-slate-500">
                            Nv.{sk.unlockLevel}
                          </span>
                        ) : !sk.ready ? (
                          <span className="font-mono-num text-[9px] text-slate-300">
                            {sk.cooldown.toFixed(1)}s
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Live Multiplayer Mode Banner (World Boss Raid Bar / Co-op / PvP Arena Status) */}
            {activeMultiplayerMatch && (
              <div className="w-full max-w-xl flex flex-col gap-1.5">
                {activeMultiplayerMatch.mode === 'world_boss' && rtSnap.worldBoss && (
                  <div className="relative w-full rounded-2xl border border-fuchsia-400/70 bg-gradient-to-b from-[#230922]/96 to-[#110615]/96 px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-[0_10px_28px_rgba(0,0,0,0.7)]">
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
                        <span className="font-display font-bold text-fuchsia-100 truncate">
                          CHEFE MUNDIAL: {rtSnap.worldBoss.name} — {rtSnap.worldBoss.title}
                        </span>
                      </div>
                      <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-amber-200 shrink-0">
                        {rtSnap.worldBoss.hp.toLocaleString('pt-BR')} /{' '}
                        {rtSnap.worldBoss.maxHp.toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <div className="relative h-2 w-full rounded-md bg-[#08040A] border border-fuchsia-400/30 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-fuchsia-700 via-rose-500 to-amber-400 transition-[width] duration-150"
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(
                              100,
                              (rtSnap.worldBoss.hp / Math.max(1, rtSnap.worldBoss.maxHp)) * 100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300">
                      <span>
                        Fase {rtSnap.worldBoss.phase} · {rtSnap.worldBoss.totalParticipants} caçador(es)
                      </span>
                      {rtSnap.worldBoss.contributors[0] && (
                        <span className="text-amber-300 font-semibold truncate">
                          Top: {rtSnap.worldBoss.contributors[0].playerName} (
                          {rtSnap.worldBoss.contributors[0].damage.toLocaleString('pt-BR')})
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {activeMultiplayerMatch.mode !== 'world_boss' && (
                  <div className="w-fit rounded-xl border border-sky-400/50 bg-[#0E1326]/92 px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold text-sky-200 flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>
                      {activeMultiplayerMatch.mode === 'pvp_arena'
                        ? `ARENA PVP · ${activeMultiplayerMatch.roomName}`
                        : `MASMORRA CO-OP · ${activeMultiplayerMatch.roomName}`}
                    </span>
                    <span className="text-amber-300 font-mono-num">
                      · {multiplayerService.getRemotePlayers().length + 1} online
                    </span>
                  </div>
                )}

                {wbVictoryBanner && (
                  <div className="w-full rounded-xl border border-amber-400/80 bg-[#231608]/96 px-3 py-1.5 text-left shadow-lg">
                    <div className="font-display text-xs font-bold text-amber-200">
                      CHEFE MUNDIAL DERROTADO! {wbVictoryBanner.bossName}
                    </div>
                    <div className="text-[11px] text-slate-200 mt-0.5">
                      Maior contribuidor: <strong>{wbVictoryBanner.topContributorName}</strong> ·{' '}
                      {wbVictoryBanner.participantCount} caçadores!
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Boss Warning Banner */}
            {hud.bossWarningSec > 0 && !hud.bossActive && (
              <div className="relative w-full max-w-md rounded-xl border border-red-500/70 bg-gradient-to-b from-[#2A0B14]/95 to-[#14070D]/95 px-3 py-1.5 shadow-[0_0_24px_rgba(220,38,38,0.32)] overflow-hidden">
                <div className="flex items-center gap-1.5 text-red-100 font-display text-[11px] sm:text-xs font-bold tracking-wider">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>CHEFE SE APROXIMANDO EM {Math.ceil(hud.bossWarningSec)}S</span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-red-200/80 mt-0.5">
                  Prepare-se para enfrentar o guardião de {map.name}
                </p>
              </div>
            )}

            {/* Active Boss Health Bar (3-Phase Combat) */}
            {hud.bossActive && (
              <div className="w-full max-w-xl flex flex-col gap-1">
                <div
                  className={`relative w-full rounded-xl sm:rounded-2xl border bg-gradient-to-b from-[#200B18]/96 to-[#10060D]/96 px-3 py-1.5 sm:px-3.5 sm:py-2 overflow-hidden transition-colors duration-300 ${
                    hud.bossActive.phase === 3
                      ? 'border-fuchsia-400/80 shadow-[0_10px_28px_rgba(0,0,0,0.7),0_0_28px_rgba(192,38,211,0.34)]'
                      : hud.bossActive.phase === 2
                        ? 'border-amber-400/75 shadow-[0_10px_28px_rgba(0,0,0,0.68),0_0_26px_rgba(245,158,11,0.28)]'
                        : 'border-red-500/60 shadow-[0_10px_28px_rgba(0,0,0,0.65),0_0_24px_rgba(220,38,38,0.24)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 mb-1">
                    <div className="flex flex-wrap items-center gap-1 min-w-0 flex-1">
                      <Crown
                        className={`w-3.5 h-3.5 shrink-0 ${
                          hud.bossActive.phase === 3
                            ? 'text-fuchsia-300'
                            : hud.bossActive.phase === 2
                              ? 'text-amber-300'
                              : 'text-amber-400'
                        }`}
                      />
                      <span className="font-display text-[11px] sm:text-xs font-bold text-red-100 tracking-wide">
                        {hud.bossActive.name} — {hud.bossActive.title}
                      </span>
                      {hud.bossActive.category && (
                        <span
                          className="font-display text-[9px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded border whitespace-nowrap"
                          style={{
                            borderColor: `${ENEMY_CATEGORY_META[hud.bossActive.category].color}88`,
                            color: ENEMY_CATEGORY_META[hud.bossActive.category].color,
                            backgroundColor: 'rgba(10, 6, 16, 0.78)',
                          }}
                        >
                          {hud.bossActive.isEggGuardian
                            ? 'GUARDIÃO DO OVO'
                            : ENEMY_CATEGORY_META[hud.bossActive.category].label}
                        </span>
                      )}
                      <span
                        className={`font-display text-[9px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded border whitespace-nowrap ${
                          hud.bossActive.phase === 3
                            ? 'bg-fuchsia-950/90 border-fuchsia-400/70 text-fuchsia-200'
                            : hud.bossActive.phase === 2
                              ? 'bg-amber-950/90 border-amber-400/70 text-amber-200'
                              : 'bg-red-950/85 border-red-400/50 text-red-200'
                        }`}
                      >
                        FASE {hud.bossActive.phase === 1 ? 'I' : hud.bossActive.phase === 2 ? 'II' : 'III'}
                      </span>
                      {hud.bossActive.modifiers &&
                        hud.bossActive.modifiers.map((mod) => {
                          const meta = ELITE_MODIFIER_META[mod];
                          return (
                            <span
                              key={mod}
                              className="text-[9px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded border whitespace-nowrap"
                              style={{
                                borderColor: `${meta.color}88`,
                                color: meta.color,
                                backgroundColor: 'rgba(12, 8, 22, 0.85)',
                              }}
                              title={meta.description}
                            >
                              {meta.shortTag} · {meta.label}
                            </span>
                          );
                        })}
                    </div>
                    <span className="font-mono-num text-[11px] text-amber-200 font-semibold shrink-0 whitespace-nowrap">
                      {hud.bossActive.hp} / {hud.bossActive.maxHp}
                    </span>
                  </div>

                  {hud.bossActive.mechanicNote && (
                    <p className="text-[10px] text-amber-200/85 mb-1 leading-tight">
                      {hud.bossActive.mechanicNote}
                    </p>
                  )}

                  {hud.bossActive.shieldHp !== undefined &&
                    hud.bossActive.shieldMaxHp !== undefined &&
                    hud.bossActive.shieldHp > 0 &&
                    hud.bossActive.shieldMaxHp > 0 && (
                      <div className="mb-1 flex items-center gap-2">
                        <span className="font-display text-[9px] font-bold tracking-wider uppercase text-amber-300 whitespace-nowrap">
                          ESCUDO MÁGICO {hud.bossActive.shieldHp}
                        </span>
                        <div className="relative h-1.5 flex-1 rounded bg-[#140E05] border border-amber-400/45 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-100 transition-[width] duration-150"
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(
                                  100,
                                  (hud.bossActive.shieldHp / hud.bossActive.shieldMaxHp) * 100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                  <div className="relative h-2.5 sm:h-3 w-full rounded-md bg-[#08040A] border border-red-400/25 overflow-hidden shadow-[inset_0_2px_6px_rgba(0,0,0,0.9)]">
                    <div
                      className="absolute inset-y-0 left-0 bg-amber-300/75 transition-[width] duration-300 ease-out"
                      style={{ width: `${delayedBossHpPct}%` }}
                    />
                    <div
                      className={`relative h-full transition-[width] duration-100 overflow-hidden ${
                        hud.bossActive.phase === 3
                          ? 'bg-gradient-to-r from-fuchsia-900 via-rose-600 to-amber-400'
                          : hud.bossActive.phase === 2
                            ? 'bg-gradient-to-r from-red-900 via-orange-600 to-amber-400'
                            : 'bg-gradient-to-r from-red-900 via-red-600 to-amber-500'
                      }`}
                      style={{ width: `${bossHpPct}%` }}
                    >
                      <div className="absolute inset-x-0 top-0 h-[38%] bg-white/25" />
                      <div className="animate-darkoria-sheen absolute inset-y-0 w-12 bg-gradient-to-r from-transparent via-amber-200/40 to-transparent" />
                    </div>
                    <span
                      className="pointer-events-none absolute inset-y-0 w-[2px] bg-amber-100/65 shadow-[0_0_4px_rgba(0,0,0,0.95)]"
                      style={{ left: '30%' }}
                      aria-hidden="true"
                    />
                    <span
                      className="pointer-events-none absolute inset-y-0 w-[2px] bg-amber-100/65 shadow-[0_0_4px_rgba(0,0,0,0.95)]"
                      style={{ left: '65%' }}
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {hud.bossActive.phaseBannerTimerSec > 0 && hud.bossActive.phase > 1 && (
                  <div
                    className={`w-fit rounded-xl border px-3 py-1 shadow-lg ${
                      hud.bossActive.phase === 3
                        ? 'border-fuchsia-400/80 bg-[#23071E]/95 text-fuchsia-100'
                        : 'border-amber-400/80 bg-[#261108]/95 text-amber-100'
                    }`}
                  >
                    <span className="font-display text-[10px] sm:text-xs font-bold tracking-widest uppercase">
                      FASE {hud.bossActive.phase} — {hud.bossActive.phaseName}!
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Active Regional Mini-Boss Health Bar */}
            {hud.miniBossActive && (
              <div className="w-full max-w-md rounded-xl border border-orange-500/60 bg-gradient-to-b from-[#231209]/94 to-[#120906]/94 px-3 py-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.6),0_0_18px_rgba(249,115,22,0.22)]">
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <Skull className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                    <span className="font-display text-[11px] sm:text-xs font-bold text-orange-100 tracking-wide">
                      {hud.miniBossActive.name}
                    </span>
                    <span className="font-display text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border border-orange-400/55 bg-orange-950/80 text-orange-200">
                      MINI-CHEFE
                    </span>
                    {hud.miniBossActive.modifiers.map((mod) => {
                      const meta = ELITE_MODIFIER_META[mod];
                      return (
                        <span
                          key={mod}
                          className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border"
                          style={{
                            borderColor: `${meta.color}88`,
                            color: meta.color,
                            backgroundColor: 'rgba(12, 8, 20, 0.85)',
                          }}
                        >
                          {meta.shortTag} · {meta.label}
                        </span>
                      );
                    })}
                  </div>
                  <span className="font-mono-num text-[11px] font-semibold text-orange-200 whitespace-nowrap">
                    {hud.miniBossActive.hp} / {hud.miniBossActive.maxHp}
                  </span>
                </div>
                <div className="relative h-2 w-full rounded bg-[#0A0504] border border-orange-400/30 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-orange-800 via-orange-500 to-amber-300 transition-[width] duration-100"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (hud.miniBossActive.hp / Math.max(1, hud.miniBossActive.maxHp)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Active Elemental Debuffs on Hero & High-Rarity Loot Drop Toast */}
            {((hud.playerDebuffs &&
              (hud.playerDebuffs.slowSec > 0 ||
                hud.playerDebuffs.poisonSec > 0 ||
                hud.playerDebuffs.burnSec > 0)) ||
              hud.latestLootBanner) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {hud.playerDebuffs && hud.playerDebuffs.slowSec > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/70 bg-sky-950/90 px-2 py-0.5 text-[10px] font-bold text-sky-200 shadow-md">
                    ❄ Congelado {hud.playerDebuffs.slowSec.toFixed(1)}s
                  </span>
                )}
                {hud.playerDebuffs && hud.playerDebuffs.poisonSec > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-lime-400/70 bg-lime-950/90 px-2 py-0.5 text-[10px] font-bold text-lime-200 shadow-md">
                    ☠ Veneno {hud.playerDebuffs.poisonSec.toFixed(1)}s
                  </span>
                )}
                {hud.playerDebuffs && hud.playerDebuffs.burnSec > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-orange-400/70 bg-orange-950/90 px-2 py-0.5 text-[10px] font-bold text-orange-200 shadow-md">
                    🔥 Queimadura {hud.playerDebuffs.burnSec.toFixed(1)}s
                  </span>
                )}
                {hud.latestLootBanner && (
                  <div
                    className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
                    style={{
                      borderColor: `${RARITY_META[hud.latestLootBanner.rarity].color}B0`,
                      backgroundColor: 'rgba(13, 9, 24, 0.94)',
                      boxShadow: `0 0 16px ${RARITY_META[hud.latestLootBanner.rarity].color}44`,
                    }}
                  >
                    <Sparkles
                      className="w-3 h-3 shrink-0"
                      style={{ color: RARITY_META[hud.latestLootBanner.rarity].color }}
                    />
                    <span
                      className="font-display text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: RARITY_META[hud.latestLootBanner.rarity].color }}
                    >
                      {RARITY_META[hud.latestLootBanner.rarity].label}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-50">
                      {hud.latestLootBanner.name}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Dynamic Open-World Event Banner (Rare Creature / Invasion) */}
            {hud.openWorld.worldEvent && (
              <div
                className="w-full max-w-md rounded-xl border px-3 py-1 shadow-lg"
                style={{
                  borderColor: `${hud.openWorld.worldEvent.accentColor}99`,
                  background:
                    hud.openWorld.worldEvent.kind === 'invasion'
                      ? 'linear-gradient(180deg, rgba(36, 12, 54, 0.95), rgba(16, 8, 28, 0.95))'
                      : 'linear-gradient(180deg, rgba(44, 24, 8, 0.95), rgba(18, 10, 6, 0.95))',
                }}
              >
                <div className="flex items-center gap-1.5">
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: hud.openWorld.worldEvent.accentColor }}
                  />
                  <span
                    className="font-display text-[10px] sm:text-xs font-bold tracking-wider uppercase"
                    style={{ color: hud.openWorld.worldEvent.accentColor }}
                  >
                    {hud.openWorld.worldEvent.title} · {Math.ceil(hud.openWorld.worldEvent.remainingSec)}s
                  </span>
                </div>
                <div className="text-[10px] text-slate-200/90 mt-0.5 leading-snug">
                  {hud.openWorld.worldEvent.subtitle}
                </div>
              </div>
            )}

            {/* Clue / Sanctum Discovery or Open-World Narrative Toast */}
            {hud.expedition?.latestNotice && hud.expedition.noticeTimerSec > 0 ? (
              <div className="w-full max-w-md rounded-xl border border-amber-400/55 bg-[#160F26]/95 px-3 py-1.5 shadow-[0_0_20px_rgba(245,158,11,0.24)]">
                <div className="font-display text-[11px] sm:text-xs font-bold text-amber-200 tracking-wide">
                  {hud.expedition.latestNotice}
                </div>
                {hud.expedition.latestClueText && (
                  <div className="text-[10px] sm:text-[11px] text-slate-300 mt-0.5 leading-snug">
                    {hud.expedition.latestClueText}
                  </div>
                )}
              </div>
            ) : hud.openWorld.worldNotice && hud.openWorld.worldNoticeTimerSec > 0 ? (
              <div className="w-full max-w-md rounded-xl border border-purple-400/50 bg-[#140D24]/95 px-3 py-1 shadow-[0_0_18px_rgba(168,85,247,0.22)]">
                <div className="font-display text-[10px] sm:text-xs font-bold text-amber-100 tracking-wide">
                  {hud.openWorld.worldNotice}
                </div>
              </div>
            ) : null}
          </div>

          {/* Top-Right Column Directly Below Map/Pause Buttons: Compact Minimap + Slim Combo Banner */}
          <div className="shrink-0 flex flex-col items-end gap-1.5">
            <button
              type="button"
              onClick={handleToggleTacticalMap}
              className={`pointer-events-auto relative rounded-xl overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.72)] cursor-pointer transition-transform active:scale-95 ${
                isMobilePortrait ? 'w-24 h-24' : 'w-28 h-28'
              }`}
              title="Toque para abrir o Mapa Tático"
              aria-label="Minimapa Tático — Toque para expandir"
            >
              <canvas ref={minimapCanvasRef} className="block w-full h-full" />
            </button>

            {/* Slimmer Combo Counter Pinned Directly Beneath the Minimap */}
            {hud.combo.count >= 2 && (
              <div className="pointer-events-none origin-top-right scale-75 sm:scale-90">
                <div className="darkoria-panel rounded-lg border border-amber-400/45 px-2.5 py-1 text-right shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
                  <div className="flex items-baseline justify-end gap-1">
                    <span
                      className={`font-display text-lg sm:text-xl font-black leading-none tracking-tight ${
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
                    <span className="font-display text-[9px] font-bold tracking-wider text-amber-200/90 uppercase whitespace-nowrap">
                      {hud.combo.tierLabel}
                    </span>
                  </div>
                  <div className="mt-1 h-1 w-24 sm:w-28 rounded-full bg-[#090611] border border-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 via-orange-400 to-yellow-200 transition-[width] duration-75"
                      style={{ width: `${Math.max(4, Math.min(100, hud.combo.timerPct))}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Contextual Open-World Interaction Prompt (Above Left Joystick on Mobile, Centered on Desktop — Never Covers Right Combat Buttons) */}
      {!npcModalOpen && !mapModalOpen && (hud.openWorld.npc?.nearby || hud.openWorld.portal?.nearby) && (
        <div
          className="fixed left-3 sm:left-1/2 sm:-translate-x-1/2 z-40 bottom-[154px] sm:bottom-6"
          style={{
            paddingLeft: 'env(safe-area-inset-left, 0px)',
          }}
        >
          {hud.openWorld.npc?.nearby ? (
            <button
              type="button"
              onClick={handleOpenNpcDialogue}
              className="flex items-center gap-2 rounded-2xl border-2 border-emerald-300/85 bg-[#0F1F1B]/95 px-3.5 py-2 text-emerald-50 shadow-[0_8px_24px_rgba(0,0,0,0.7),0_0_18px_rgba(16,185,129,0.4)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap">
                Falar com {hud.openWorld.npc.name}
              </span>
              <span className="hidden md:inline-flex px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-400/50 font-mono-num text-[10px] font-bold text-emerald-200">
                G
              </span>
            </button>
          ) : hud.openWorld.portal?.nearby ? (
            <button
              type="button"
              onClick={handleActivatePortal}
              className="flex items-center gap-2 rounded-2xl border-2 border-purple-300/85 bg-[#1B0E2E]/95 px-3.5 py-2 text-purple-50 shadow-[0_8px_24px_rgba(0,0,0,0.7),0_0_18px_rgba(168,85,247,0.45)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />
              <span className="font-display text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap">
                Ativar {hud.openWorld.portal.name}
              </span>
              <span className="hidden md:inline-flex px-1.5 py-0.5 rounded bg-purple-950 border border-purple-400/50 font-mono-num text-[10px] font-bold text-purple-200">
                G
              </span>
            </button>
          ) : null}
        </div>
      )}

      {/* Subtle Active Evolutions Strip (bottom-center on larger screens) */}
      {hud.activeEvolutions.length > 0 && !hud.openWorld.npc?.nearby && !hud.openWorld.portal?.nearby && (
        <div className="pointer-events-none hidden md:flex items-center gap-3 absolute bottom-4 left-1/2 -translate-x-1/2 z-20 darkoria-panel border border-amber-500/25 rounded-xl px-3.5 py-1.5 text-xs text-slate-300">
          {hud.activeEvolutions.slice(0, 5).map((evo) => (
            <span key={evo.id} className="whitespace-nowrap">
              <strong style={{ color: evo.accentColor }}>{evo.name}</strong> ×{evo.stacks}
            </span>
          ))}
        </div>
      )}

      {/* Left Thumb Virtual Joystick */}
      <VirtualJoystick
        mode={profile.settings.joystickMode}
        onVectorChange={(x, y) => {
          joystickVecRef.current = { x, y };
        }}
      />

      {/* 3. Right-Thumb Mobile ARPG Action Cluster — Clean Spacing, Safe Margins & Zero Overlapping Alerts */}
      <div
        className="pointer-events-none fixed z-40 box-border select-none origin-bottom-right [@media(max-height:430px)]:scale-[0.86]"
        style={{
          position: 'fixed',
          right: 'max(12px, calc(12px + env(safe-area-inset-right, 0px)))',
          bottom: 'max(16px, calc(16px + env(safe-area-inset-bottom, 0px)))',
          width: '184px',
          height: '232px',
        }}
      >
        {/* Ultimate (Suprema) Ornate Medallion — Top-Right Anchor */}
        {ultimateSkill && (
          <div
            className="pointer-events-auto absolute"
            style={{ right: '6px', bottom: '164px' }}
          >
            <div className="relative flex items-center justify-center">
              {ultimateReady && (
                <>
                  <div
                    className="pointer-events-none animate-darkoria-halo absolute -inset-2.5 rounded-full"
                    style={{
                      background: `radial-gradient(circle, ${ultimateSkill.color}66 0%, rgba(245, 158, 11, 0.25) 52%, transparent 76%)`,
                    }}
                    aria-hidden="true"
                  />
                  <svg
                    className="pointer-events-none animate-darkoria-spin absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)]"
                    viewBox="0 0 120 120"
                    aria-hidden="true"
                  >
                    <circle
                      cx="60"
                      cy="60"
                      r="55"
                      fill="none"
                      stroke="#FDE68A"
                      strokeOpacity="0.72"
                      strokeWidth="2"
                      strokeDasharray="12 8 3 8"
                    />
                  </svg>
                </>
              )}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleTriggerSkill(4);
                }}
                disabled={!ultimateReady}
                className={`relative z-10 w-[58px] h-[58px] rounded-full flex flex-col items-center justify-center border-2 transition-transform active:scale-92 cursor-pointer overflow-hidden ${
                  ultimateReady
                    ? 'border-amber-200 text-white'
                    : 'border-amber-500/35 bg-[#120D1F]/94 text-slate-300 shadow-[inset_0_4px_10px_rgba(0,0,0,0.85)]'
                }`}
                style={
                  ultimateReady
                    ? {
                        background: `radial-gradient(circle at 30% 25%, #FDE68A 0%, ${ultimateSkill.color} 52%, #4C1D95 100%)`,
                        boxShadow: `0 0 18px ${ultimateSkill.color}99, inset 0 2px 6px rgba(255,255,255,0.3)`,
                      }
                    : undefined
                }
                aria-label={`Suprema: ${ultimateSkill.name}`}
              >
                <svg
                  className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                  viewBox="0 0 100 100"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke={ultimateReady ? '#FEF08A' : ultimateSkill.color}
                    strokeWidth="5"
                    strokeDasharray={`${2 * Math.PI * 44}`}
                    strokeDashoffset={`${2 * Math.PI * 44 * (1 - ultimateChargePct / 100)}`}
                    strokeLinecap="round"
                  />
                </svg>
                {ultimateReady ? (
                  <div className="relative z-10 flex flex-col items-center">
                    <Crown className="w-5 h-5 text-amber-50 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
                    <span className="font-display text-[8px] font-black tracking-wider text-amber-50 leading-none mt-0.5">
                      SUPREMA
                    </span>
                  </div>
                ) : (
                  <div className="relative z-10 flex flex-col items-center">
                    <Crown className="w-3.5 h-3.5 text-amber-300/55 mb-0.5" />
                    <span className="font-mono-num text-[11px] font-bold text-amber-200 leading-none">
                      {ultimateSkill.cooldown > 0.1
                        ? `${ultimateSkill.cooldown.toFixed(0)}s`
                        : `${ultimateChargePct}%`}
                    </span>
                  </div>
                )}
              </button>
              <span className="hidden md:flex pointer-events-none absolute -top-1 -left-1 z-20 w-4 h-4 rounded bg-[#0A0812] border border-amber-400/55 items-center justify-center font-mono-num text-[9px] font-bold text-amber-200">
                4
              </span>
            </div>
          </div>
        )}

        {/* Active Skills 1, 2, 3 in Crescent Arc */}
        {([
          { skill: skill1, slot: 1 as const, right: 126, bottom: 64, keyHint: '1' },
          { skill: skill2, slot: 2 as const, right: 76, bottom: 112, keyHint: '2' },
          { skill: skill3, slot: 3 as const, right: 4, bottom: 92, keyHint: '3' },
        ]).map(({ skill, slot, right, bottom, keyHint }) => {
          if (!skill) return null;
          const isReady = skill.cooldown <= 0.05;
          const pct = isReady
            ? 100
            : Math.max(0, Math.min(100, (1 - skill.cooldown / Math.max(0.1, skill.maxCooldown)) * 100));
          const IconComp = getSkillIcon(slot);
          const sizeClass = slot === 3 ? 'w-[52px] h-[52px]' : 'w-[50px] h-[50px]';

          return (
            <div
              key={skill.id}
              className="pointer-events-auto absolute"
              style={{ right: `${right}px`, bottom: `${bottom}px` }}
            >
              <div className="relative">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleTriggerSkill(slot);
                  }}
                  disabled={!isReady}
                  className={`relative ${sizeClass} rounded-full flex flex-col items-center justify-center border-2 transition-transform active:scale-92 cursor-pointer overflow-hidden ${
                    isReady
                      ? 'text-white'
                      : 'border-slate-600/45 bg-[#100C1C]/94 text-slate-400 shadow-[inset_0_3px_9px_rgba(0,0,0,0.85)]'
                  }`}
                  style={
                    isReady
                      ? {
                          borderColor: `${skill.color}dd`,
                          background: `radial-gradient(circle at 30% 25%, ${skill.color}cc 0%, #24123D 72%, #110A1E 100%)`,
                          boxShadow: `0 0 12px ${skill.color}66, inset 0 1px 4px rgba(255,255,255,0.22)`,
                        }
                      : undefined
                  }
                  aria-label={`Habilidade ${slot}: ${skill.name}`}
                >
                  <svg
                    className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                    viewBox="0 0 100 100"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="44"
                      fill="none"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="44"
                      fill="none"
                      stroke={isReady ? '#FDE68A' : skill.color}
                      strokeWidth="5"
                      strokeDasharray={`${2 * Math.PI * 44}`}
                      strokeDashoffset={`${2 * Math.PI * 44 * (1 - pct / 100)}`}
                      strokeLinecap="round"
                    />
                  </svg>
                  {isReady ? (
                    <div className="relative z-10 flex flex-col items-center px-1">
                      <IconComp className="w-4 h-4 text-amber-50 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" />
                      <span className="font-display text-[8px] font-bold tracking-wide text-amber-50 leading-none mt-0.5 whitespace-nowrap">
                        {skill.shortLabel}
                      </span>
                    </div>
                  ) : (
                    <span className="relative z-10 font-mono-num text-xs font-bold text-purple-200 leading-none">
                      {skill.cooldown.toFixed(1)}s
                    </span>
                  )}
                </button>
                <span className="hidden md:flex pointer-events-none absolute -top-1 -left-1 z-20 w-4 h-4 rounded bg-[#0A0812] border border-purple-400/50 items-center justify-center font-mono-num text-[9px] font-bold text-slate-200">
                  {keyHint}
                </span>
              </div>
            </div>
          );
        })}

        {/* Tactical Dodge / Esquiva Button — Left of Basic Attack */}
        <div
          className="pointer-events-auto absolute"
          style={{ right: '88px', bottom: '2px' }}
        >
          <div className="relative">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleTriggerDodge();
              }}
              disabled={!dodgeReady}
              className={`relative w-[50px] h-[50px] rounded-full flex flex-col items-center justify-center border-2 transition-transform active:scale-92 cursor-pointer overflow-hidden ${
                hud.dodge.active
                  ? 'border-cyan-200 bg-cyan-500/80 text-white shadow-[0_0_16px_rgba(56,189,248,0.85)]'
                  : dodgeReady
                    ? 'border-sky-300/85 text-sky-50'
                    : 'border-slate-600/45 bg-[#0E111E]/94 text-slate-400 shadow-[inset_0_3px_9px_rgba(0,0,0,0.85)]'
              }`}
              style={
                dodgeReady && !hud.dodge.active
                  ? {
                      background: 'radial-gradient(circle at 30% 25%, #0284C7 0%, #1E293B 72%, #0B1120 100%)',
                      boxShadow: '0 0 12px rgba(56, 189, 248, 0.45), inset 0 1px 4px rgba(255,255,255,0.2)',
                    }
                  : undefined
              }
              aria-label="Esquiva tática"
            >
              <svg
                className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                viewBox="0 0 100 100"
              >
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke={dodgeReady ? '#7DD3FC' : '#38BDF8'}
                  strokeWidth="5"
                  strokeDasharray={`${2 * Math.PI * 44}`}
                  strokeDashoffset={`${2 * Math.PI * 44 * (1 - dodgePct / 100)}`}
                  strokeLinecap="round"
                />
              </svg>
              {dodgeReady ? (
                <div className="relative z-10 flex flex-col items-center">
                  <Wind className="w-4 h-4 text-sky-100" />
                  <span className="font-display text-[8px] font-bold tracking-wide text-sky-100 leading-none mt-0.5">
                    ESQUIVA
                  </span>
                </div>
              ) : (
                <span className="relative z-10 font-mono-num text-xs font-bold text-sky-200 leading-none">
                  {hud.dodge.cooldown.toFixed(1)}s
                </span>
              )}
            </button>
            <span className="hidden md:flex pointer-events-none absolute -top-1 -left-1 z-20 px-1 h-4 rounded bg-[#0A0812] border border-sky-400/50 items-center justify-center font-mono-num text-[8px] font-bold text-sky-200">
              SHF
            </span>
          </div>
        </div>

        {/* Basic Attack Button — Primary Bottom-Right Thumb Anchor with 3-Hit Combo Indicator */}
        <div
          className="pointer-events-auto absolute"
          style={{ right: '0px', bottom: '0px' }}
        >
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              basicAttackHeldRef.current = true;
            }}
            onPointerUp={() => {
              basicAttackHeldRef.current = false;
            }}
            onPointerLeave={() => {
              basicAttackHeldRef.current = false;
            }}
            onPointerCancel={() => {
              basicAttackHeldRef.current = false;
            }}
            className={`relative w-[72px] h-[72px] rounded-full flex flex-col items-center justify-center border-2 transition-transform active:scale-92 cursor-pointer overflow-hidden ${
              hud.combo.basicStep === 3
                ? 'border-amber-200 text-white'
                : 'border-amber-400/80 text-amber-50'
            }`}
            style={{
              background:
                hud.combo.basicStep === 3
                  ? `radial-gradient(circle at 30% 24%, #FBBF24 0%, ${hero.accentColor} 58%, #220B2B 100%)`
                  : `radial-gradient(circle at 30% 24%, ${hero.accentColor} 0%, #581C87 68%, #150A24 100%)`,
              boxShadow:
                hud.combo.basicStep === 3
                  ? `0 0 20px rgba(251, 191, 36, 0.72), inset 0 2px 6px rgba(255,255,255,0.28)`
                  : `0 0 14px ${hero.accentColor}77, inset 0 2px 5px rgba(255,255,255,0.2)`,
            }}
            aria-label="Ataque básico (segurar para combo de 3 golpes)"
          >
            <BasicAttackIcon className="w-6 h-6 text-amber-50 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]" />
            <span className="font-display text-[9px] font-extrabold tracking-wider text-amber-50 leading-none mt-0.5">
              {hud.combo.basicStep === 3 ? 'FINAL!' : 'ATAQUE'}
            </span>
            <div className="flex items-center gap-1 mt-1" aria-hidden="true">
              {[1, 2, 3].map((step) => (
                <span
                  key={step}
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    step <= hud.combo.basicStep
                      ? step === 3
                        ? 'bg-amber-200 shadow-[0_0_5px_#FDE68A]'
                        : 'bg-amber-300'
                      : 'bg-white/25'
                  }`}
                />
              ))}
            </div>
          </button>
        </div>
      </div>

      {/* Desktop controls hint */}
      <div className="pointer-events-none hidden md:block absolute left-5 bottom-4 z-10 text-[11px] text-slate-300/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
        WASD · J Ataque · Shift Esquiva · 1/2/3 Habilidades · 4/Espaço Suprema · G Interagir · M Mapa
      </div>

      {/* Compact Level-Up 3-Card Evolution Modal (Fits in single mobile view without clipping or scroll) */}
      {hud.pendingLevelUpChoices && (
        <div
          className="fixed inset-0 z-[60] bg-black/82 flex items-center justify-center p-2 sm:p-4"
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

            <div className="relative grid grid-cols-1 landscape:grid-cols-3 sm:grid-cols-3 gap-2 sm:gap-2.5 overflow-y-auto pr-0.5">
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

      {/* Regional 3D NPC Dialogue & Side-Quest Modal */}
      {npcModalOpen && hud.openWorld.npc && (
        <div className="fixed inset-0 z-[65] bg-black/84 flex items-center justify-center p-4 overflow-y-auto">
          <div className="darkoria-panel relative w-full max-w-md border border-emerald-400/50 rounded-2xl p-5 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.85),0_0_32px_rgba(16,185,129,0.2)]">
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
                <h2 className="font-display text-2xl font-bold text-amber-100 mt-0.5">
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

            <p className="mt-3 text-sm font-medium text-emerald-100/95 italic leading-relaxed">
              “{hud.openWorld.npc.greeting}”
            </p>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">
              {hud.openWorld.npc.loreText}
            </p>

            {/* Side-Quest Card */}
            <div className="mt-4 rounded-xl border border-amber-400/35 bg-[#120D1F] p-3.5">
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

            <div className="mt-5 flex items-center gap-2.5">
              {hud.openWorld.npc.quest.status === 'available' ? (
                <button
                  type="button"
                  onClick={handleAcceptNpcQuest}
                  className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-[#071510] font-display font-extrabold text-sm tracking-wide cursor-pointer"
                >
                  ACEITAR MISSÃO
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCloseNpcDialogue}
                  className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm tracking-wide cursor-pointer"
                >
                  CONTINUAR CAÇADA
                </button>
              )}
              {hud.openWorld.npc.quest.status === 'available' && (
                <button
                  type="button"
                  onClick={handleCloseNpcDialogue}
                  className="px-4 min-h-[46px] rounded-xl bg-[#221B36] hover:bg-[#2E2448] border border-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Depois
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Tactical Region Map Modal (Mapa da Região) */}
      {mapModalOpen && engineRef.current && (() => {
        const eng = engineRef.current;
        const ws = eng.worldSize;
        const toPct = (v: number) => (v / ws) * 260;

        return (
          <div className="fixed inset-0 z-[65] bg-black/84 flex items-center justify-center p-4 overflow-y-auto">
            <div className="darkoria-panel relative w-full max-w-lg border border-amber-500/45 rounded-2xl p-5 shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-300">
                    <MapIcon className="w-3.5 h-3.5" />
                    <span>Mapa Tático em Tempo Real</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-amber-100">{map.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={handleToggleTacticalMap}
                  className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
                  aria-label="Fechar mapa tático"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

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

              <button
                type="button"
                onClick={handleToggleTacticalMap}
                className="mt-4 w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-sm tracking-wide cursor-pointer"
              >
                VOLTAR À EXPLORAÇÃO
              </button>
            </div>
          </div>
        );
      })()}

      {/* Pause Overlay */}
      {hud.isPaused && !hud.pendingLevelUpChoices && !hud.pendingEggDiscovery && !npcModalOpen && !mapModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/82 flex items-center justify-center p-4">
          <div className="animate-darkoria-modal-in darkoria-panel relative w-full max-w-sm border border-amber-500/35 rounded-2xl p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.8)]">
            <div
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/65 to-transparent"
              aria-hidden="true"
            />
            <Shield className="w-10 h-10 text-amber-400 mx-auto mb-2 drop-shadow-[0_0_12px_rgba(245,158,11,0.4)]" />
            <h2 className="font-display text-2xl font-bold text-amber-100">Partida Pausada</h2>
            <p className="text-sm text-slate-300 mt-1">
              {map.name} · Nível {hud.level} · {hud.kills} abates
            </p>

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-[#0B0912] font-bold shadow-[0_0_18px_rgba(245,158,11,0.3)] transition-all cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                <span>Continuar Caçada</span>
              </button>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onOpenSettings();
                  }}
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#221B36] hover:bg-[#2E2448] border border-amber-400/35 text-amber-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sliders className="w-4 h-4 text-amber-300" />
                  <span>Configurações (Áudio & FPS)</span>
                </button>
              )}
              {!activeMultiplayerMatch && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onRestartMatch();
                  }}
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#221B36] hover:bg-[#2E2448] border border-purple-500/35 text-slate-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reiniciar Partida</span>
                </button>
              )}
              {activeMultiplayerMatch && onExitToMultiplayer && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    multiplayerService.returnToRoomLobby();
                    onExitToMultiplayer();
                  }}
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-sky-950/75 hover:bg-sky-900/80 border border-sky-400/45 text-sky-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Swords className="w-4 h-4" />
                  <span>Voltar ao Hub Multiplayer</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  if (activeMultiplayerMatch) {
                    multiplayerService.leaveRoom();
                  }
                  onExitToMenu();
                }}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-red-950/65 hover:bg-red-900/75 border border-red-500/40 text-red-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4" />
                <span>Sair para o Menu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick In-Match Multiplayer Room Chat Drawer (Left-Aligned so Right Combat Buttons stay unobstructed) */}
      {activeMultiplayerMatch && mpChatOpen && (
        <div className="fixed left-3 bottom-[154px] sm:bottom-20 z-[58] w-72 sm:w-80 rounded-2xl border border-sky-400/45 bg-[#0C0B18]/96 shadow-2xl overflow-hidden flex flex-col max-h-64 sm:max-h-72">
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
        <div className="fixed inset-0 z-[65] bg-black/84 flex items-center justify-center p-4">
          <div className="animate-darkoria-modal-in darkoria-panel w-full max-w-sm rounded-2xl border border-amber-400/55 p-6 text-center space-y-4 shadow-2xl">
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
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-[#0B0812] font-display font-extrabold text-sm tracking-wide cursor-pointer"
            >
              VOLTAR AO HUB MULTIPLAYER
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
