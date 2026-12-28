import React, { memo, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Compass,
  Crown,
  EyeOff,
  Feather,
  Flame,
  Lock,
  Menu,
  MessageSquare,
  PackageOpen,
  Play,
  RotateCcw,
  ScrollText,
  Shield,
  Skull,
  Sliders,
  Sparkles,
  Sword,
  Swords,
  Target,
  Timer,
  Users,
  Wind,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DragonMountHudState } from '../data/dragonMount';
import { CAMPAIGN_DIFFICULTY_MAP } from '../data/campaign';
import { RARITY_META } from '../data/equipment';
import { ELITE_MODIFIER_META } from '../data/villains';
import {
  EconomyState,
  HeroId,
  HudSnapshot,
} from '../types/game';
import { ActiveMultiplayerMatch, WorldBossLiveState } from '../types/multiplayer';
import type { WorldBossDefeatedNotice } from '../services/multiplayer';
import { HeroAvatar } from './HeroAvatar';

export function formatClock(sec: number): string {
  const total = Math.max(0, Math.ceil(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface TopCombatHeaderProps {
  heroId: HeroId;
  heroName: string;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  kills: number;
  timeRemainingSec: number;
  shieldActiveSec: number;
  isSurvival?: boolean;
  survivalWave?: number;
  isOpenWorld?: boolean;
  openWorldLevelRange?: string;
  openWorldIsSafeZone?: boolean;
  openWorldPlayersInMap?: number;
  fps: number;
  showFpsCounter: boolean;
  hpPct: number;
  xpPct: number;
  delayedHpPct: number;
  isLowHp: boolean;
  isFinalSeconds: boolean;
  isLandscape: boolean;
  isTouch: boolean;
  isCompactLandscape: boolean;
  isMobilePortrait: boolean;
  mapModalOpen: boolean;
  hasMultiplayerMatch: boolean;
  mpChatOpen: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleMap: () => void;
  onRotateToLandscape: () => void;
  onToggleChat: () => void;
  onTogglePause: () => void;
  rtStatus?: {
    connected: boolean;
    reconnecting: boolean;
    pingMs: number | null;
  } | null;
  hasCosmeticAura?: boolean;
  hideRightControls?: boolean;
}

export const TopCombatHeader = memo(function TopCombatHeader({
  heroId,
  heroName,
  hp,
  maxHp,
  xp,
  xpToNext,
  level,
  kills,
  timeRemainingSec,
  shieldActiveSec,
  isSurvival,
  survivalWave,
  isOpenWorld,
  openWorldLevelRange,
  openWorldIsSafeZone,
  openWorldPlayersInMap,
  fps,
  showFpsCounter,
  hpPct,
  xpPct,
  delayedHpPct,
  isLowHp,
  isFinalSeconds,
  isLandscape,
  isTouch,
  isCompactLandscape,
  isMobilePortrait,
  mapModalOpen,
  hasMultiplayerMatch,
  mpChatOpen,
  onZoomIn,
  onZoomOut,
  onToggleMap,
  onRotateToLandscape,
  onToggleChat,
  onTogglePause,
  rtStatus,
  hasCosmeticAura = false,
  hideRightControls = false,
}: TopCombatHeaderProps) {
  const latencyLabel = rtStatus
    ? rtStatus.connected
      ? rtStatus.pingMs !== null
        ? `${rtStatus.pingMs} ms`
        : 'Online'
      : rtStatus.reconnecting
        ? 'Reconectando...'
        : 'Offline'
    : null;

  return (
    <div
      className="w-full max-w-6xl mx-auto box-border flex items-center justify-between gap-1 sm:gap-3"
    >
      {/* Left: Compact Ornate Hero Medallion + HP & XP Bars */}
      <div
        className={`darkoria-panel relative min-w-0 flex-1 box-border rounded-xl sm:rounded-2xl border transition-colors duration-200 ${
          isLandscape
            ? 'max-w-[208px] sm:max-w-[250px] p-1 sm:p-1.5'
            : 'max-w-[136px] min-[390px]:max-w-[148px] sm:max-w-[236px] p-1 sm:p-1.5'
        } ${
          isLowHp
            ? 'border-red-500/65 shadow-[0_0_18px_rgba(220,38,38,0.24)]'
            : shieldActiveSec > 0
              ? 'border-amber-400/75 shadow-[0_0_18px_rgba(245,158,11,0.24)]'
              : 'border-amber-500/30'
        }`}
      >
        <div
          className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/55 to-transparent"
          aria-hidden="true"
        />

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {/* Hero Portrait with Forged Level Crest */}
          <div className="relative shrink-0">
            <HeroAvatar
              heroId={heroId}
              size="sm"
              className={`rounded-xl border-2 shadow-inner ${
                shieldActiveSec > 0
                  ? 'border-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.4)]'
                  : hasCosmeticAura
                    ? 'border-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.55)]'
                    : 'border-amber-500/55'
              }`}
            />
            <div
              className="absolute -bottom-0.5 -right-1 min-w-[18px] sm:min-w-[20px] h-[17px] sm:h-[19px] px-1 rounded-md bg-gradient-to-b from-amber-400 to-amber-700 border border-amber-200/80 shadow-md flex items-center justify-center"
              title={`Nível ${level}`}
            >
              <span className="font-mono-num text-[9px] sm:text-[10px] font-extrabold text-[#120A1A] leading-none">
                {level}
              </span>
            </div>
          </div>

          {/* Hero Name + HP + XP Bars */}
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-1 mb-0.5 sm:mb-1 leading-tight">
              <span className="hidden min-[360px]:block font-display text-[9.5px] sm:text-[11.5px] font-bold text-amber-100 tracking-wide truncate leading-tight">
                {heroName}
              </span>
              <span
                className={`font-mono-num text-[9px] sm:text-[10px] font-semibold shrink-0 leading-tight ${
                  isLowHp ? 'text-red-300' : 'text-slate-200'
                }`}
              >
                {hp}/{maxHp}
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
              <span className="hidden sm:inline font-mono-num text-[8.5px] sm:text-[9px] text-sky-200/90 shrink-0">
                {xp}/{xpToNext}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Center: Timer & Kill Counter (+ Survival Wave / Shield) */}
      <div
        className={`darkoria-panel relative shrink-0 box-border flex items-center gap-1 sm:gap-3 rounded-xl sm:rounded-2xl border px-1.5 sm:px-3.5 py-1 sm:py-2 ${
          isFinalSeconds
            ? 'border-red-500/60 shadow-[0_0_16px_rgba(239,68,68,0.24)]'
            : 'border-amber-500/30'
        }`}
      >
        <div
          className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent"
          aria-hidden="true"
        />
        {isOpenWorld ? (
          <>
            <div className="flex items-center gap-1 sm:gap-1.5">
              {openWorldIsSafeZone ? (
                <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 shrink-0" />
              ) : (
                <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
              )}
              <span
                className={`font-mono-num text-[9.5px] sm:text-[11px] font-bold tracking-tight leading-none whitespace-nowrap ${
                  openWorldIsSafeZone ? 'text-emerald-200' : 'text-amber-100'
                }`}
              >
                {openWorldIsSafeZone
                  ? 'Segura'
                  : openWorldLevelRange
                    ? `Nv. ${openWorldLevelRange}`
                    : 'Zona'}
              </span>
            </div>

            <span className="w-px h-3.5 sm:h-4 bg-purple-400/25 shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-1 sm:gap-1.5" title="Jogadores neste quadrante">
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
              <span className="font-mono-num text-[10px] sm:text-[12px] font-bold text-sky-100 leading-none whitespace-nowrap">
                {Math.max(1, openWorldPlayersInMap ?? 1)}
              </span>
            </div>
          </>
        ) : (
          <>
            {isSurvival && (
              <>
                <span className="font-display text-[8.5px] sm:text-[11px] font-extrabold tracking-wider text-orange-300 whitespace-nowrap">
                  O{survivalWave ?? 1}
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
                className={`font-mono-num text-[10px] sm:text-[12px] font-bold tracking-tight leading-none whitespace-nowrap ${
                  isFinalSeconds ? 'text-red-200' : 'text-amber-100'
                }`}
              >
                {formatClock(timeRemainingSec)}
              </span>
            </div>

            <span className="w-px h-3.5 sm:h-4 bg-purple-400/25 shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-1 sm:gap-1.5">
              <Skull className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400 shrink-0" />
              <span className="font-mono-num text-[10px] sm:text-[12px] font-bold text-slate-100 leading-none whitespace-nowrap">
                {kills}
              </span>
            </div>
          </>
        )}

        {shieldActiveSec > 0 && (
          <>
            <span className="w-px h-3.5 sm:h-4 bg-purple-400/25 shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-0.5 text-amber-300">
              <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="font-mono-num text-[9.5px] sm:text-[10px] font-bold leading-none whitespace-nowrap">
                {shieldActiveSec.toFixed(0)}s
              </span>
            </div>
          </>
        )}
      </div>

      {/* Right: Optional FPS + Desktop Zoom + Discrete Latency Dot + Single Compact Menu/Pause Button */}
      {!hideRightControls && (
        <div className="pointer-events-auto shrink-0 flex items-center gap-1.5">
          {showFpsCounter && (
            <div
              className={`hidden sm:block darkoria-panel px-2 py-1 rounded-lg border font-mono-num text-[10px] font-bold leading-none whitespace-nowrap ${
                fps >= 48
                  ? 'border-emerald-400/50 text-emerald-300'
                  : fps >= 26
                    ? 'border-amber-400/50 text-amber-300'
                    : 'border-rose-400/50 text-rose-300'
              }`}
              aria-label={`Taxa de quadros: ${Math.round(fps)} FPS`}
            >
              {Math.round(fps)} FPS
            </div>
          )}
          <button
            type="button"
            onClick={onZoomIn}
            className="hidden md:flex darkoria-panel w-9 h-9 items-center justify-center rounded-xl border border-amber-500/25 text-amber-200/85 hover:border-amber-400/70 hover:text-amber-100 active:scale-95 transition-all cursor-pointer"
            aria-label="Aproximar câmera 3D"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onZoomOut}
            className="hidden md:flex darkoria-panel w-9 h-9 items-center justify-center rounded-xl border border-amber-500/25 text-amber-200/85 hover:border-amber-400/70 hover:text-amber-100 active:scale-95 transition-all cursor-pointer"
            aria-label="Afastar câmera 3D"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          {rtStatus && latencyLabel && (
            <span
              className="flex items-center justify-center w-3 h-3 rounded-full"
              title={`Latência: ${latencyLabel}`}
              aria-label={`Latência: ${latencyLabel}`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  rtStatus.connected
                    ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.75)]'
                    : rtStatus.reconnecting
                      ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.75)]'
                      : 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.75)]'
                }`}
              />
            </span>
          )}
          <button
            type="button"
            onClick={onTogglePause}
            className={`darkoria-panel flex items-center justify-center rounded-xl border border-amber-500/35 text-amber-100 hover:border-amber-400/75 hover:text-amber-200 active:scale-95 transition-all cursor-pointer ${
              isCompactLandscape || (isTouch && !isLandscape)
                ? 'w-8 h-8'
                : 'w-9 h-9 sm:w-10 sm:h-10'
            }`}
            aria-label="Menu e pausa da partida"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
});

export interface BossAndRaidBannerProps {
  activeMultiplayerMatch: ActiveMultiplayerMatch | null;
  worldBoss: WorldBossLiveState | null;
  remotePlayerCount: number;
  wbVictoryBanner: WorldBossDefeatedNotice | null;
  bossWarningSec: number;
  bossActive: HudSnapshot['bossActive'];
  bossHpPct: number;
  delayedBossHpPct: number;
  miniBossActive: HudSnapshot['miniBossActive'];
  isLandscape: boolean;
}

export const BossAndRaidBanner = memo(function BossAndRaidBanner({
  activeMultiplayerMatch,
  worldBoss,
  remotePlayerCount,
  wbVictoryBanner,
  bossWarningSec,
  bossActive,
  bossHpPct,
  delayedBossHpPct,
  miniBossActive,
  isLandscape,
}: BossAndRaidBannerProps) {
  const hasBanner = Boolean(
    activeMultiplayerMatch || bossWarningSec > 0 || bossActive || miniBossActive
  );
  if (!hasBanner) return null;

  return (
    <div
      className={`w-full flex flex-col gap-1 ${
        isLandscape ? 'max-w-[300px] lg:max-w-[380px] items-center' : 'max-w-[235px] sm:max-w-md items-start'
      }`}
    >
      {activeMultiplayerMatch && (
        <div className={`w-full flex flex-col gap-1 ${isLandscape ? 'items-center' : 'items-start'}`}>
          {activeMultiplayerMatch.mode === 'world_boss' && worldBoss && (
            <div className="relative w-full rounded-xl border border-fuchsia-400/70 bg-gradient-to-b from-[#230922]/94 to-[#110615]/94 px-2.5 py-1 shadow-[0_8px_20px_rgba(0,0,0,0.65)]">
              <div className="flex items-center justify-between gap-2 text-[11px] mb-0.5">
                <div className="flex items-center gap-1 min-w-0">
                  <Crown className="w-3 h-3 text-amber-300 shrink-0" />
                  <span className="font-display font-bold text-fuchsia-100 truncate">
                    {worldBoss.name}
                  </span>
                </div>
                <span className="font-mono-num text-[10px] font-bold text-amber-200 shrink-0">
                  {worldBoss.hp.toLocaleString('pt-BR')} /{' '}
                  {worldBoss.maxHp.toLocaleString('pt-BR')}
                </span>
              </div>
              <div className="relative h-1.5 w-full rounded bg-[#08040A] border border-fuchsia-400/30 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-fuchsia-700 via-rose-500 to-amber-400 transition-[width] duration-150"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, (worldBoss.hp / Math.max(1, worldBoss.maxHp)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {activeMultiplayerMatch.mode !== 'world_boss' && (
            <div className="w-fit rounded-lg border border-sky-400/50 bg-[#0E1326]/90 px-2 py-0.5 text-[9px] font-semibold text-sky-200 flex items-center gap-1">
              <Swords className="w-3 h-3 text-sky-300 shrink-0" />
              <span className="truncate max-w-[160px]">
                {activeMultiplayerMatch.mode === 'pvp_arena'
                  ? `PVP · ${activeMultiplayerMatch.roomName}`
                  : `CO-OP · ${activeMultiplayerMatch.roomName}`}
              </span>
              <span className="text-amber-300 font-mono-num">
                · {remotePlayerCount + 1}
              </span>
            </div>
          )}

          {wbVictoryBanner && (
            <div className="w-full max-w-[260px] rounded-lg border border-amber-400/75 bg-[#231608]/95 px-2.5 py-1 text-[10px] text-amber-100">
              Chefe Mundial derrotado: <strong>{wbVictoryBanner.bossName}</strong>
            </div>
          )}
        </div>
      )}

      {bossWarningSec > 0 && !bossActive && (
        <div className="w-fit max-w-[240px] rounded-lg border border-red-500/70 bg-[#230910]/92 px-2.5 py-0.5 shadow-md">
          <div className="flex items-center gap-1 text-red-100 font-display text-[10px] font-bold tracking-wider">
            <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
            <span>CHEFE EM {Math.ceil(bossWarningSec)}S</span>
          </div>
        </div>
      )}

      {bossActive && (
        <div className={`w-full flex flex-col gap-0.5 ${isLandscape ? 'items-center' : 'items-start'}`}>
          <div
            className={`relative w-full rounded-xl border bg-gradient-to-b from-[#200B18]/94 to-[#10060D]/94 px-2.5 py-1 overflow-hidden transition-colors duration-300 ${
              bossActive.phase === 3
                ? 'border-fuchsia-400/80 shadow-[0_6px_18px_rgba(192,38,211,0.28)]'
                : bossActive.phase === 2
                  ? 'border-amber-400/75 shadow-[0_6px_18px_rgba(245,158,11,0.24)]'
                  : 'border-red-500/60 shadow-[0_6px_18px_rgba(220,38,38,0.22)]'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 mb-0.5">
              <div className="flex items-center gap-1 min-w-0 flex-1">
                <Crown
                  className={`w-3 h-3 shrink-0 ${
                    bossActive.phase === 3
                      ? 'text-fuchsia-300'
                      : bossActive.phase === 2
                        ? 'text-amber-300'
                        : 'text-amber-400'
                  }`}
                />
                <span className="font-display text-[9.5px] sm:text-[11px] font-bold text-red-100 truncate">
                  {bossActive.name}
                </span>
                <span
                  className={`font-display text-[8px] font-bold uppercase px-1 py-0 rounded border whitespace-nowrap ${
                    bossActive.phase === 3
                      ? 'bg-fuchsia-950/90 border-fuchsia-400/70 text-fuchsia-200'
                      : bossActive.phase === 2
                        ? 'bg-amber-950/90 border-amber-400/70 text-amber-200'
                        : 'bg-red-950/85 border-red-400/50 text-red-200'
                  }`}
                >
                  F{bossActive.phase === 1 ? 'I' : bossActive.phase === 2 ? 'II' : 'III'}
                </span>
                {bossActive.modifiers &&
                  bossActive.modifiers.slice(0, 2).map((mod) => {
                    const meta = ELITE_MODIFIER_META[mod];
                    return (
                      <span
                        key={mod}
                        className="hidden lg:inline text-[8px] font-bold uppercase px-1 py-0 rounded border whitespace-nowrap"
                        style={{
                          borderColor: `${meta.color}88`,
                          color: meta.color,
                          backgroundColor: 'rgba(12, 8, 22, 0.85)',
                        }}
                        title={meta.description}
                      >
                        {meta.shortTag}
                      </span>
                    );
                  })}
              </div>
              <span className="font-mono-num text-[10px] text-amber-200 font-semibold shrink-0 whitespace-nowrap">
                {bossActive.hp}/{bossActive.maxHp}
              </span>
            </div>

            {bossActive.shieldHp !== undefined &&
              bossActive.shieldMaxHp !== undefined &&
              bossActive.shieldHp > 0 &&
              bossActive.shieldMaxHp > 0 && (
                <div className="mb-0.5 flex items-center gap-1.5">
                  <span className="font-display text-[8px] font-bold uppercase text-amber-300 whitespace-nowrap">
                    ESCUDO {bossActive.shieldHp}
                  </span>
                  <div className="relative h-1 flex-1 rounded bg-[#140E05] border border-amber-400/45 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-amber-100 transition-[width] duration-150"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (bossActive.shieldHp / bossActive.shieldMaxHp) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

            <div className="relative h-2 w-full rounded bg-[#08040A] border border-red-400/25 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-amber-300/75 transition-[width] duration-300 ease-out"
                style={{ width: `${delayedBossHpPct}%` }}
              />
              <div
                className={`relative h-full transition-[width] duration-100 overflow-hidden ${
                  bossActive.phase === 3
                    ? 'bg-gradient-to-r from-fuchsia-900 via-rose-600 to-amber-400'
                    : bossActive.phase === 2
                      ? 'bg-gradient-to-r from-red-900 via-orange-600 to-amber-400'
                      : 'bg-gradient-to-r from-red-900 via-red-600 to-amber-500'
                }`}
                style={{ width: `${bossHpPct}%` }}
              />
            </div>
          </div>

          {bossActive.phaseBannerTimerSec > 0 && bossActive.phase > 1 && (
            <div
              className={`w-fit rounded-md border px-2 py-0.5 text-[9px] font-display font-bold uppercase ${
                bossActive.phase === 3
                  ? 'border-fuchsia-400/80 bg-[#23071E]/95 text-fuchsia-100'
                  : 'border-amber-400/80 bg-[#261108]/95 text-amber-100'
              }`}
            >
              FASE {bossActive.phase} · {bossActive.phaseName}
            </div>
          )}
        </div>
      )}

      {miniBossActive && (
        <div className="w-full rounded-lg border border-orange-500/60 bg-[#1B0E07]/92 px-2 py-1 shadow-md">
          <div className="flex items-center justify-between gap-1.5 mb-0.5">
            <div className="flex items-center gap-1 min-w-0">
              <Skull className="w-3 h-3 text-orange-400 shrink-0" />
              <span className="font-display text-[10px] font-bold text-orange-100 truncate">
                {miniBossActive.name}
              </span>
            </div>
            <span className="font-mono-num text-[10px] font-semibold text-orange-200 whitespace-nowrap">
              {miniBossActive.hp}/{miniBossActive.maxHp}
            </span>
          </div>
          <div className="relative h-1.5 w-full rounded bg-[#0A0504] border border-orange-400/30 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-800 via-orange-500 to-amber-300 transition-[width] duration-100"
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, (miniBossActive.hp / Math.max(1, miniBossActive.maxHp)) * 100)
                )}%`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
});

export interface TopNoticeToastBannerProps {
  latestLootBanner?: HudSnapshot['latestLootBanner'];
  campaignNotice?: string | null;
  campaignNoticeTimerSec?: number;
  expeditionNotice?: string | null;
  expeditionNoticeTimerSec?: number;
  worldNotice: string | null;
  worldNoticeTimerSec: number;
  autoLevelNotice: HudSnapshot['autoLevelNotice'];
  worldEvent: HudSnapshot['openWorld']['worldEvent'];
}

export const TopNoticeToastBanner = memo(function TopNoticeToastBanner({
  latestLootBanner,
  campaignNotice,
  campaignNoticeTimerSec = 0,
  expeditionNotice,
  expeditionNoticeTimerSec = 0,
  worldNotice,
  worldNoticeTimerSec,
  autoLevelNotice,
  worldEvent,
}: TopNoticeToastBannerProps) {
  const [dismissedIds, setDismissedIds] = useState<Record<string, true>>({});
  const [isClosing, setIsClosing] = useState(false);

  const activeNoticeId = latestLootBanner
    ? `loot:${latestLootBanner.rarity}:${latestLootBanner.name}`
    : campaignNotice && campaignNoticeTimerSec > 0
      ? `campaign:${campaignNotice}`
      : expeditionNotice && expeditionNoticeTimerSec > 0
        ? `expedition:${expeditionNotice}`
        : worldNotice && worldNoticeTimerSec > 0
          ? `world:${worldNotice}`
          : autoLevelNotice && autoLevelNotice.timerSec > 0
            ? `autolevel:${autoLevelNotice.level}:${autoLevelNotice.summary}`
            : worldEvent
              ? `worldevent:${worldEvent.title}`
              : null;

  const visibleId = activeNoticeId && !dismissedIds[activeNoticeId] ? activeNoticeId : null;

  const handleClose = (id: string) => {
    setIsClosing(true);
    window.setTimeout(() => {
      setDismissedIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
      setIsClosing(false);
    }, 250);
  };

  useEffect(() => {
    if (!visibleId) return;
    setIsClosing(false);
    const timer = window.setTimeout(() => {
      handleClose(visibleId);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [visibleId]);

  if (!visibleId) return null;

  return (
    <div
      className={`pointer-events-none flex flex-col items-center gap-1 max-w-[calc(100vw-24px)] sm:max-w-[420px] w-full px-1 transition-all [transition-duration:250ms] ${
        isClosing ? 'opacity-0 -translate-y-1' : 'opacity-100 translate-y-0'
      }`}
    >
      <div className="relative pointer-events-auto max-w-full pr-7">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleClose(visibleId);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Fechar aviso"
          className="pointer-events-auto absolute -top-1.5 -right-1.5 z-50 min-w-[28px] min-h-[28px] w-7 h-7 flex items-center justify-center rounded-full bg-black/85 border border-white/25 text-gray-200 hover:bg-white/25 hover:text-white active:scale-90 text-xs font-bold shadow-md cursor-pointer"
        >
          ×
        </button>

        {latestLootBanner ? (
          <div
            className="rounded-lg border px-2.5 py-1.5 flex flex-wrap items-center justify-center gap-1.5 shadow-[0_4px_14px_rgba(0,0,0,0.65)] max-w-full"
            style={{
              borderColor: `${RARITY_META[latestLootBanner.rarity].color}99`,
              backgroundColor: 'rgba(12, 8, 22, 0.92)',
            }}
          >
            <Sparkles
              className="w-3 h-3 shrink-0"
              style={{ color: RARITY_META[latestLootBanner.rarity].color }}
            />
            <span
              className="font-display text-[9px] font-bold uppercase tracking-wider shrink-0"
              style={{ color: RARITY_META[latestLootBanner.rarity].color }}
            >
              {RARITY_META[latestLootBanner.rarity].label}
            </span>
            <span className="text-[9.5px] sm:text-[10.5px] font-semibold text-amber-50 text-center leading-snug break-words">
              {latestLootBanner.name}
            </span>
          </div>
        ) : campaignNotice && campaignNoticeTimerSec > 0 ? (
          <div className="rounded-lg border border-amber-400/50 bg-[#150E24]/92 px-2.5 py-1.5 text-[9.5px] sm:text-[10.5px] font-semibold text-amber-100 text-center leading-snug whitespace-normal break-words shadow-md max-w-full">
            {campaignNotice}
          </div>
        ) : expeditionNotice && expeditionNoticeTimerSec > 0 ? (
          <div className="rounded-lg border border-amber-400/50 bg-[#150E24]/92 px-2.5 py-1.5 text-[9.5px] sm:text-[10.5px] font-semibold text-amber-100 text-center leading-snug whitespace-normal break-words shadow-md max-w-full">
            {expeditionNotice}
          </div>
        ) : worldNotice && worldNoticeTimerSec > 0 ? (
          <div className="rounded-lg border border-purple-400/50 bg-[#120B20]/94 px-2.5 py-1.5 text-[9.5px] sm:text-[10.5px] font-semibold text-amber-100 text-center leading-snug whitespace-normal break-words shadow-md max-w-full">
            {worldNotice}
          </div>
        ) : autoLevelNotice && autoLevelNotice.timerSec > 0 ? (
          <div
            className="rounded-lg border bg-[#120B20]/92 px-2.5 py-1.5 flex items-center justify-center gap-1 text-[9.5px] sm:text-[10.5px] font-semibold text-amber-100 text-center leading-snug whitespace-normal break-words shadow-md max-w-full"
            style={{ borderColor: `${autoLevelNotice.accentColor}88` }}
          >
            <Sparkles
              className="w-2.5 h-2.5 shrink-0"
              style={{ color: autoLevelNotice.accentColor }}
            />
            <span>
              Nv.{autoLevelNotice.level}: {autoLevelNotice.summary}
            </span>
          </div>
        ) : worldEvent ? (
          <div
            className="rounded-lg border bg-[#170F24]/92 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wider text-center leading-snug shadow-md max-w-full"
            style={{
              borderColor: `${worldEvent.accentColor}88`,
              color: worldEvent.accentColor,
            }}
          >
            {worldEvent.title} · {Math.ceil(worldEvent.remainingSec)}s
          </div>
        ) : null}
      </div>
    </div>
  );
});

export interface StageObjectiveAndBuffsPanelProps {
  campaignStage: HudSnapshot['campaignStage'];
  expedition: HudSnapshot['expedition'];
  isSurvival?: boolean;
  survivalWave?: number;
  chestsOpened: number;
  chestsTotal: number;
  npc: HudSnapshot['openWorld']['npc'];
  portal: HudSnapshot['openWorld']['portal'];
  activePotionBuffs: EconomyState['activePotionBuffs'];
  companion: HudSnapshot['companion'];
  playerDebuffs: HudSnapshot['playerDebuffs'];
  rotateToast: string | null;
  onTriggerDragonCommand: () => void;
  onTriggerDragonSkill: (slot: 1 | 2 | 3) => void;
}

export const StageObjectiveAndBuffsPanel = memo(function StageObjectiveAndBuffsPanel({
  campaignStage,
  expedition,
  isSurvival,
  survivalWave,
  chestsOpened,
  chestsTotal,
  npc,
  portal,
  activePotionBuffs,
  companion,
  playerDebuffs,
  rotateToast,
  onTriggerDragonCommand,
  onTriggerDragonSkill,
}: StageObjectiveAndBuffsPanelProps) {
  const [showTutorial, setShowTutorial] = useState(
    () =>
      typeof window !== 'undefined' &&
      !window.localStorage.getItem('darkoria-tutorial-controles-v1')
  );
  return (
    <>
      {showTutorial && (
        <div className="darkoria-panel max-w-[260px] rounded-lg border border-amber-400/50 bg-black/70 px-2 py-1.5 text-[10px] leading-snug text-amber-50">
          <strong>Como jogar:</strong> arraste à esquerda para mover · ATQ/MIRA ataca ·
          esquiva desvia · toque duplo no ATQ usa a Suprema · segure a habilidade 2·3
          para trocar.
          <button
            type="button"
            className="ml-2 underline font-bold cursor-pointer"
            onClick={() => {
              window.localStorage.setItem('darkoria-tutorial-controles-v1', '1');
              setShowTutorial(false);
            }}
          >
            Entendi
          </button>
        </div>
      )}
      {/* Compact Objective / Stage Line + Micro Badges */}
      {campaignStage ? (
        <div className="darkoria-panel rounded-lg border border-amber-400/35 bg-black/35 px-1.5 py-0.5 max-w-[205px] sm:max-w-[300px] flex flex-col gap-0.5">
          <div className="flex items-center gap-1 min-w-0">
            <Crown className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="font-display text-[9px] font-bold text-amber-100 truncate leading-tight">
              {campaignStage.objectiveCompleted
                ? `${campaignStage.stageName} ✓`
                : `${campaignStage.objectiveLabel} (${campaignStage.objectiveProgress}/${campaignStage.objectiveTarget})`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] leading-none">
            <span
              className="px-1 py-0.5 rounded bg-black/55 border font-bold uppercase"
              style={{
                borderColor: `${CAMPAIGN_DIFFICULTY_MAP[campaignStage.difficulty].accentColor}66`,
                color: CAMPAIGN_DIFFICULTY_MAP[campaignStage.difficulty].accentColor,
              }}
            >
              {CAMPAIGN_DIFFICULTY_MAP[campaignStage.difficulty].shortLabel}
            </span>
            {chestsTotal > 0 && (
              <span className="px-1 py-0.5 rounded bg-black/45 border border-amber-500/25 text-amber-200 font-semibold">
                Baús {chestsOpened}/{chestsTotal}
              </span>
            )}
            <span
              className={`px-1 py-0.5 rounded border font-semibold ${
                campaignStage.sideQuestCompleted
                  ? 'bg-emerald-950/75 border-emerald-400/50 text-emerald-200'
                  : 'bg-black/45 border-white/15 text-slate-300'
              }`}
            >
              Sec.{' '}
              {campaignStage.sideQuestCompleted
                ? '✓'
                : `${campaignStage.sideQuestProgress}/${campaignStage.sideQuestTarget}`}
            </span>
            {campaignStage.protectNpcMaxHp !== undefined &&
              campaignStage.protectNpcHp !== undefined && (
                <span className="px-1 py-0.5 rounded bg-emerald-950/75 border border-emerald-400/45 font-mono-num font-bold text-emerald-200">
                  Aliado {Math.max(0, Math.ceil(campaignStage.protectNpcHp))}
                </span>
              )}
          </div>
        </div>
      ) : expedition ? (
        <div className="darkoria-panel rounded-lg border border-amber-500/25 bg-black/35 px-1.5 py-0.5 max-w-[205px] sm:max-w-[300px] flex items-center gap-1.5">
          <Compass className="w-3 h-3 text-amber-400 shrink-0" />
          <span className="font-display text-[9px] font-bold text-amber-100 truncate">
            {expedition.eggCollectedThisMatch
              ? `${expedition.eggName} Recuperado!`
              : expedition.eggManifested
                ? 'Toque no Ovo no Altar!'
                : expedition.guardianSpawned
                  ? 'Derrote o Guardião!'
                  : expedition.dungeonUnlocked
                    ? 'Altar Revelado'
                    : chestsTotal > 0
                      ? `Pistas ${expedition.cluesFound}/${expedition.cluesTotal} · Baús ${chestsOpened}/${chestsTotal}`
                      : `Pistas ${expedition.cluesFound}/${expedition.cluesTotal}`}
          </span>
        </div>
      ) : isSurvival || chestsTotal > 0 ? (
        <div className="darkoria-panel rounded-lg border border-amber-500/25 bg-black/35 px-1.5 py-0.5 max-w-[190px] sm:max-w-[300px] flex items-center gap-1.5 text-[9px] text-amber-100">
          {isSurvival ? (
            <>
              <Flame className="w-3 h-3 text-orange-400 shrink-0" />
              <span className="font-display font-bold text-orange-200 truncate">
                {chestsTotal > 0
                  ? `Onda ${survivalWave ?? 1} · Baús ${chestsOpened}/${chestsTotal}`
                  : `Onda ${survivalWave ?? 1}`}
              </span>
            </>
          ) : (
            <>
              <PackageOpen className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="font-semibold truncate">
                Objetivo: sobreviva e derrote o chefe · Baús {chestsOpened}/{chestsTotal}
              </span>
            </>
          )}
        </div>
      ) : null}

      {/* Compact Single-Line Strip for Active Potion Buffs, NPC Quest & Portal */}
      {((activePotionBuffs.heal ?? 0) > 0 ||
        (activePotionBuffs.strength ?? 0) > 0 ||
        (activePotionBuffs.speed ?? 0) > 0 ||
        (activePotionBuffs.resistance ?? 0) > 0 ||
        (activePotionBuffs.mana ?? 0) > 0 ||
        (npc && npc.quest.status !== 'available') ||
        (portal?.engaged && !portal.cleared)) && (
        <div className="max-w-[230px] sm:max-w-sm flex flex-wrap items-center gap-1">
          {(activePotionBuffs.heal ?? 0) > 0 && (
            <span className="darkoria-panel rounded border border-rose-400/35 px-1.5 py-0.5 text-[9px] font-semibold text-rose-200 whitespace-nowrap leading-none">
              +15%HP
            </span>
          )}
          {(activePotionBuffs.strength ?? 0) > 0 && (
            <span className="darkoria-panel rounded border border-rose-500/35 px-1.5 py-0.5 text-[9px] font-semibold text-rose-300 whitespace-nowrap leading-none">
              +{12 * Math.min(5, activePotionBuffs.strength!)}%ATQ
            </span>
          )}
          {(activePotionBuffs.speed ?? 0) > 0 && (
            <span className="darkoria-panel rounded border border-amber-400/35 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200 whitespace-nowrap leading-none">
              +10%VEL
            </span>
          )}
          {(activePotionBuffs.resistance ?? 0) > 0 && (
            <span className="darkoria-panel rounded border border-emerald-400/35 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-200 whitespace-nowrap leading-none">
              +15%DEF
            </span>
          )}
          {(activePotionBuffs.mana ?? 0) > 0 && (
            <span className="darkoria-panel rounded border border-sky-400/35 px-1.5 py-0.5 text-[9px] font-semibold text-sky-200 whitespace-nowrap leading-none">
              -15%CD
            </span>
          )}
          {npc && npc.quest.status === 'active' && (
            <span className="darkoria-panel inline-flex items-center gap-1 rounded border border-emerald-400/45 px-1.5 py-0.5 text-[9px] text-emerald-100 whitespace-nowrap leading-none">
              <ScrollText className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
              <span className="truncate max-w-[125px]">
                {npc.quest.progress}/{npc.quest.target}
              </span>
            </span>
          )}
          {npc && npc.quest.status === 'completed' && (
            <span className="darkoria-panel inline-flex items-center gap-1 rounded border border-emerald-500/35 px-1.5 py-0.5 text-[9px] text-emerald-200 whitespace-nowrap leading-none">
              <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
              Missão ✓
            </span>
          )}
          {portal?.engaged && !portal.cleared && (
            <span className="darkoria-panel inline-flex items-center gap-1 rounded border border-purple-400/55 px-1.5 py-0.5 text-[9px] text-purple-100 whitespace-nowrap leading-none">
              <Sparkles className="w-2.5 h-2.5 text-purple-300 shrink-0" />
              Fenda {portal.remainingEnemies}
            </span>
          )}
        </div>
      )}

      {/* Compact Companion Dragon Command & Buff Strip */}
      {companion && (() => {
        const hasActiveTimedDragonBuff = Boolean(
          companion.stealthActiveSec > 0 || (companion.frenzySec ?? 0) > 0
        );
        const companionShowsZero = !companion.commandReady && Math.round(companion.skillCooldown) <= 0;
        return (
          <div className="pointer-events-auto max-w-[205px] sm:max-w-sm flex flex-col items-start gap-0.5">
            <button
              type="button"
              onClick={() => {
                if (companion.commandReady) {
                  onTriggerDragonCommand();
                }
              }}
              className={`darkoria-panel rounded-md border bg-black/35 px-1.5 py-0.5 text-[9px] sm:text-[9px] flex items-center gap-1 leading-tight transition-all ${
                hasActiveTimedDragonBuff
                  ? 'opacity-100 cursor-pointer shadow-[0_0_10px_rgba(251,191,36,0.3)]'
                  : companion.commandReady
                    ? 'cursor-pointer opacity-75 hover:opacity-100 shadow-[0_0_8px_rgba(251,191,36,0.2)]'
                    : companionShowsZero
                      ? 'cursor-default opacity-50'
                      : 'cursor-default opacity-65'
              }`}
              style={{
                borderColor: companion.commandReady && hasActiveTimedDragonBuff
                  ? '#FBBF24'
                  : companion.commandReady
                    ? 'rgba(251, 191, 36, 0.55)'
                    : `${companion.accentColor}55`,
              }}
              title={`${companion.synergyName} — Clique ou pressione V quando pronto para Comando Dracônico (+35%)`}
            >
              <Flame
                className="w-2.5 h-2.5 shrink-0"
                style={{ color: companion.accentColor }}
              />
              <span className="font-display font-bold text-slate-100 whitespace-nowrap">
                {companion.name}
              </span>
              <span
                className={`font-mono-num font-bold whitespace-nowrap ${
                  companion.commandReady ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {companion.commandReady
                  ? '[V]'
                  : `${companion.skillCooldown.toFixed(0)}s`}
              </span>
              {companion.stealthActiveSec > 0 && (
                <span className="flex items-center gap-0.5 text-purple-300 font-semibold whitespace-nowrap">
                  <EyeOff className="w-2.5 h-2.5" />
                  {companion.stealthActiveSec.toFixed(0)}s
                </span>
              )}
              {(companion.frenzySec ?? 0) > 0 && (
                <span className="rounded border border-amber-300/75 bg-purple-950/90 px-1 py-0.5 text-[8px] font-display font-extrabold tracking-wider text-amber-200 whitespace-nowrap leading-none">
                  FRENESI 2X · {(companion.frenzySec ?? 0).toFixed(1)}s
                </span>
              )}
            </button>

            {companion.skills && companion.skills.length > 0 && (
              <div className="flex items-center gap-1 flex-nowrap max-w-full overflow-x-auto no-scrollbar">
                {companion.skills.map((sk) => {
                  const skAtZeroStandby = !sk.ready && sk.unlocked && Math.round(sk.cooldown) <= 0;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      disabled={!sk.ready}
                      onClick={() => {
                        if (sk.ready) {
                          onTriggerDragonSkill(sk.slot);
                        }
                      }}
                      aria-label={`${sk.name}${sk.unlocked ? (sk.ready ? ' pronto' : ` em ${sk.cooldown.toFixed(0)} segundos`) : ` desbloqueia no nível ${sk.unlockLevel}`}`}
                      title={
                        sk.unlocked
                          ? `${sk.name} — Toque para ativar (+35% Vínculo)`
                          : `${sk.name} — Desbloqueia no Nível ${sk.unlockLevel}`
                      }
                      className={`shrink-0 min-w-[30px] min-h-[24px] justify-center px-1 py-0.5 rounded-md border text-[8.5px] sm:text-[9px] font-display font-bold flex items-center gap-1 leading-none transition-all ${
                        sk.ready
                          ? `${hasActiveTimedDragonBuff ? 'opacity-95' : 'opacity-70 hover:opacity-100'} bg-[#19122B]/85 text-amber-100/90 cursor-pointer`
                          : sk.unlocked
                            ? `${skAtZeroStandby ? 'opacity-45' : 'opacity-60'} bg-black/55 text-slate-300 border-white/12 cursor-default`
                            : 'bg-black/55 text-slate-400 border-white/10 opacity-50 cursor-not-allowed'
                      }`}
                      style={{
                        borderColor: sk.ready ? `${sk.accentColor}99` : undefined,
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
                      <span className="hidden sm:inline whitespace-nowrap">{sk.shortLabel}</span>
                      {!sk.unlocked ? (
                        <span className="font-mono-num text-[7.5px] text-slate-400">
                          Nv.{sk.unlockLevel}
                        </span>
                      ) : !sk.ready ? (
                        <span className="font-mono-num text-[7.5px] text-slate-300">
                          {sk.cooldown.toFixed(0)}s
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Compact Elemental Debuffs on Hero */}
      {playerDebuffs &&
        (playerDebuffs.slowSec > 0 ||
          playerDebuffs.poisonSec > 0 ||
          playerDebuffs.burnSec > 0) && (
          <div className="flex flex-wrap items-center gap-1 max-w-[230px]">
            {playerDebuffs.slowSec > 0 && (
              <span className="rounded border border-sky-400/60 bg-sky-950/90 px-1.5 py-0.5 text-[9px] font-bold text-sky-200 leading-none">
                ❄ {playerDebuffs.slowSec.toFixed(0)}s
              </span>
            )}
            {playerDebuffs.poisonSec > 0 && (
              <span className="rounded border border-lime-400/60 bg-lime-950/90 px-1.5 py-0.5 text-[9px] font-bold text-lime-200 leading-none">
                ☠ {playerDebuffs.poisonSec.toFixed(0)}s
              </span>
            )}
            {playerDebuffs.burnSec > 0 && (
              <span className="rounded border border-orange-400/60 bg-orange-950/90 px-1.5 py-0.5 text-[9px] font-bold text-orange-200 leading-none">
                🔥 {playerDebuffs.burnSec.toFixed(0)}s
              </span>
            )}
          </div>
        )}

      {/* Non-blocking Rotate Hint Toast */}
      {rotateToast && (
        <div className="rounded-md border border-amber-400/55 bg-[#140D24]/95 px-2 py-0.5 text-[10px] font-medium text-amber-100 max-w-[230px]">
          {rotateToast}
        </div>
      )}
    </>
  );
});

export interface ActionControlsClusterProps {
  heroId: HeroId;
  heroAccentColor: string;
  isCompactLandscape: boolean;
  isMobilePortrait?: boolean;
  skills: HudSnapshot['skills'];
  dodge: HudSnapshot['dodge'];
  basicStep: number;
  controlMode?: 'two_hand' | 'one_hand';
  hudButtonScale?: number;
  hudOpacity?: number;
  swapped?: boolean;
  offsetX?: number;
  offsetY?: number;
  sensitivity?: number;
  supportsDefense?: boolean;
  onTriggerSkill: (slot: 1 | 2 | 3 | 4) => void;
  onTriggerDodge: () => void;
  onBasicAttackStart: () => void;
  onBasicAttackEnd: () => void;
  onAimVectorChange?: (x: number, y: number) => void;
  onTriggerDefendStart?: () => void;
  onTriggerDefendEnd?: () => void;
}

export const ActionControlsCluster = memo(function ActionControlsCluster({
  heroId,
  heroAccentColor,
  isCompactLandscape,
  isMobilePortrait = false,
  skills,
  dodge,
  basicStep,
  controlMode = 'two_hand',
  hudButtonScale = 1,
  hudOpacity = 0.92,
  swapped = false,
  offsetX = 0,
  offsetY = 0,
  sensitivity = 1,
  supportsDefense = false,
  onTriggerSkill,
  onTriggerDodge,
  onBasicAttackStart,
  onBasicAttackEnd,
  onAimVectorChange,
  onTriggerDefendStart,
  onTriggerDefendEnd,
}: ActionControlsClusterProps) {
  const skill1 = skills[0];
  const skill2 = skills[1];
  const skill3 = skills[2];
  const ultimateSkill = skills[3];

  const aimPointerIdRef = useRef<number | null>(null);
  const aimOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [aimKnob, setAimKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [defending, setDefending] = useState(false);
  // Layout de 4 botões: habilidade secundária alterna entre slots 2 e 3
  // (toque dispara a exibida; toque longo troca). Suprema vai no ATQ.
  const [altSlot, setAltSlot] = useState<2 | 3>(2);
  const altLongPressRef = useRef<number | null>(null);
  const altToggledRef = useRef(false);
  const lastAttackTapRef = useRef(0);
  const dodgeLongPressRef = useRef<number | null>(null);
  const dodgeDefendedRef = useRef(false);

  const clampedScale =
    (isCompactLandscape ? 0.8 : isMobilePortrait ? 0.82 : 1) *
    Math.max(0.75, Math.min(1.25, hudButtonScale));
  const clampedOpacity = Math.max(0.45, Math.min(1, hudOpacity));
  const clampedSens = Math.max(0.6, Math.min(1.6, sensitivity));
  const isTwoHand = controlMode === 'two_hand';
  const showDefend = isTwoHand && supportsDefense && Boolean(onTriggerDefendStart);

  const ultimateChargePct = Math.max(0, Math.min(100, Math.round(ultimateSkill?.chargePct ?? 0)));
  const ultimateReady =
    Boolean(ultimateSkill) && ultimateChargePct >= 100 && ultimateSkill.cooldown <= 0.05;
  const dodgeMaxCharges = Math.max(1, dodge.maxCharges ?? 2);
  const dodgeCharges =
    typeof dodge.charges === 'number'
      ? Math.max(0, Math.min(dodgeMaxCharges, dodge.charges))
      : dodge.cooldown <= 0.05
        ? dodgeMaxCharges
        : 0;
  const dodgeChargeCd = Math.max(0, dodge.chargeCooldown ?? dodge.cooldown);
  const dodgeReady = dodgeCharges > 0;
  const dodgePct =
    dodgeCharges >= dodgeMaxCharges || dodgeChargeCd <= 0.05
      ? 100
      : Math.max(
          0,
          Math.min(100, (1 - dodgeChargeCd / Math.max(0.1, dodge.maxCooldown)) * 100)
        );

  const BasicAttackIcon =
    heroId === 'kael'
      ? Sword
      : heroId === 'lunara'
        ? Target
        : heroId === 'morvan'
          ? Sparkles
          : heroId === 'ryker'
            ? Zap
            : Shield;

  const getSkillIcon = (slot: 1 | 2 | 3) => {
    if (slot === 1) return Swords;
    if (slot === 2) return heroId === 'kael' || heroId === 'theron' ? Shield : Sparkles;
    return Flame;
  };

  const sideProp = swapped ? 'left' : 'right';
  const sideBase = 14;
  const sideOffset = swapped ? sideBase + offsetX : sideBase - offsetX;
  const bottomBase = 22;
  const clampedOffsetY = Math.max(-40, Math.min(40, offsetY));
  const bottomOffset = bottomBase - clampedOffsetY;

  return (
    <div
      className={`pointer-events-none fixed z-[85] box-border select-none overflow-visible transition-opacity duration-150 ${
        swapped ? 'origin-bottom-left' : 'origin-bottom-right'
      }`}
      style={{
        position: 'fixed',
        [sideProp]: `max(14px, calc(${sideOffset}px + env(safe-area-inset-${sideProp}, 0px)))`,
        bottom: `max(22px, calc(${Math.max(18, bottomOffset)}px + env(safe-area-inset-bottom, 0px)))`,
        width: '176px',
        height: '176px',
        opacity: Math.max(0.78, clampedOpacity),
        transform: `scale(${clampedScale})`,
      }}
    >
      {/* Habilidades em arco limpo (layout de 4 botões) */}
      {/* Active Skills 1, 2, 3 + Ultimate Crown in Concentric Radial Arc around Primary Attack */}
      {([
        {
          skill: skill1,
          slot: 1 as const,
          right: 92,
          bottom: 62,
          keyHint: '1',
        },
        {
          skill: altSlot === 2 ? skill2 : skill3,
          slot: altSlot,
          right: 34,
          bottom: 104,
          keyHint: altSlot === 2 ? '2' : '3',
        },
      ]).map(({ skill, slot, right, bottom, keyHint }) => {
        if (!skill) return null;
        const isReady = skill.cooldown <= 0.05;
        const pct = isReady
          ? 100
          : Math.max(0, Math.min(100, (1 - skill.cooldown / Math.max(0.1, skill.maxCooldown)) * 100));
        const IconComp = getSkillIcon(slot);
        const sizeClass = 'w-[48px] h-[48px]';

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
                  if (slot === altSlot) {
                    altToggledRef.current = false;
                    altLongPressRef.current = window.setTimeout(() => {
                      altToggledRef.current = true;
                      setAltSlot((prev) => (prev === 2 ? 3 : 2));
                    }, 350);
                  }
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  if (altLongPressRef.current) window.clearTimeout(altLongPressRef.current);
                  if (slot === altSlot && altToggledRef.current) return;
                  if (isReady) onTriggerSkill(slot);
                }}
                onPointerCancel={() => {
                  if (altLongPressRef.current) window.clearTimeout(altLongPressRef.current);
                }}
                aria-disabled={!isReady}
                className={`relative ${sizeClass} rounded-full flex items-center justify-center transition-transform active:scale-92 cursor-pointer overflow-hidden ${
                  isReady
                    ? 'text-white'
                    : 'text-slate-300'
                }`}
                style={
                  isReady
                    ? {
                        border: '1.5px solid rgba(212, 175, 55, 0.75)',
                        background: `radial-gradient(circle at 30% 25%, ${skill.color}bb 0%, rgba(10, 8, 16, 0.68) 74%, rgba(10, 8, 16, 0.8) 100%)`,
                        boxShadow: `0 4px 12px rgba(0, 0, 0, 0.85), 0 0 10px ${skill.color}44`,
                      }
                    : {
                        border: '1.5px solid rgba(212, 175, 55, 0.45)',
                        background: 'rgba(10, 8, 16, 0.62)',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.7)',
                      }
                }
                aria-label={slot === altSlot ? `Habilidade ${slot}: ${skill.name} (toque longo alterna entre 2 e 3)` : `Habilidade ${slot}: ${skill.name}`}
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
                    stroke={isReady ? '#FDE68A' : skill.color}
                    strokeWidth="5"
                    strokeDasharray={`${2 * Math.PI * 44}`}
                    strokeDashoffset={`${2 * Math.PI * 44 * (1 - pct / 100)}`}
                    strokeLinecap="round"
                  />
                </svg>
                {!isReady && (
                  <span
                    className="pointer-events-none absolute inset-0 rounded-full"
                    style={{
                      background: `conic-gradient(rgba(7, 5, 14, 0.78) ${(100 - pct) * 3.6}deg, transparent ${(100 - pct) * 3.6}deg)`,
                    }}
                    aria-hidden="true"
                  />
                )}
                {isReady ? (
                  <IconComp className="relative z-10 w-4 h-4 text-amber-50 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" />
                ) : (
                  <span className="relative z-10 font-mono-num text-[11px] font-extrabold text-amber-100 leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                    {skill.cooldown.toFixed(1)}s
                  </span>
                )}
              </button>
              <span className="hidden md:flex pointer-events-none absolute -top-1 -left-1 z-20 w-4 h-4 rounded bg-[#0A0812] border border-purple-400/50 items-center justify-center font-mono-num text-[9px] font-bold text-slate-200">
                {keyHint}
              </span>
              {slot === altSlot && (
                <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-20 px-1 rounded bg-[#0A0812]/95 border border-purple-400/55 font-mono-num text-[8px] font-bold text-purple-200" aria-hidden="true">
                  {altSlot === 2 ? '2·3' : '3·2'}
                </span>
              )}
            </div>
          </div>
        );
      })}

      {/* Tactical Dodge / Esquiva Button — Cleanly Left of Basic Attack */}
      <div
        className="pointer-events-auto absolute"
        style={{ right: '86px', bottom: '6px' }}
      >
        <div className="relative">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              dodgeDefendedRef.current = false;
              if (showDefend) {
                dodgeLongPressRef.current = window.setTimeout(() => {
                  dodgeDefendedRef.current = true;
                  setDefending(true);
                  onTriggerDefendStart?.();
                }, 300);
              }
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              if (dodgeLongPressRef.current) window.clearTimeout(dodgeLongPressRef.current);
              if (dodgeDefendedRef.current) {
                setDefending(false);
                onTriggerDefendEnd?.();
              } else if (dodgeReady) {
                onTriggerDodge();
              }
            }}
            onPointerCancel={() => {
              if (dodgeLongPressRef.current) window.clearTimeout(dodgeLongPressRef.current);
              if (dodgeDefendedRef.current) {
                setDefending(false);
                onTriggerDefendEnd?.();
              }
            }}
            aria-disabled={!dodgeReady && !showDefend}
            className={`relative w-[48px] h-[48px] rounded-full flex items-center justify-center border-2 transition-transform active:scale-92 cursor-pointer overflow-hidden ${
              dodge.active || defending
                ? 'border-cyan-200 bg-cyan-500/80 text-white shadow-[0_0_14px_rgba(56,189,248,0.85)]'
                : dodgeReady
                  ? 'border-sky-300/85 text-sky-50'
                  : 'border-slate-600/45 bg-[#0E111E]/90 text-slate-400 shadow-[inset_0_3px_9px_rgba(0,0,0,0.85)]'
            }`}
            style={
              dodgeReady && !dodge.active
                ? {
                    background: 'radial-gradient(circle at 30% 25%, #0284C7 0%, #1E293B 72%, #0B1120 100%)',
                    boxShadow: '0 0 10px rgba(56, 189, 248, 0.4), inset 0 1px 3px rgba(255,255,255,0.2)',
                  }
                : undefined
            }
            aria-label={showDefend ? "Esquiva tática (segurar para defender)" : "Esquiva tática"}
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
                stroke={dodgeReady ? '#7DD3FC' : '#38BDF8'}
                strokeWidth="5"
                strokeDasharray={`${2 * Math.PI * 44}`}
                strokeDashoffset={`${2 * Math.PI * 44 * (1 - dodgePct / 100)}`}
                strokeLinecap="round"
              />
            </svg>
            {!dodgeReady && (
              <span
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background: `conic-gradient(rgba(7, 5, 14, 0.78) ${(100 - dodgePct) * 3.6}deg, transparent ${(100 - dodgePct) * 3.6}deg)`,
                }}
                aria-hidden="true"
              />
            )}
            {dodgeReady ? (
              <Wind className="relative z-10 w-4 h-4 text-sky-100" />
            ) : (
              <span className="relative z-10 font-mono-num text-[11px] font-extrabold text-sky-100 leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {dodgeChargeCd.toFixed(1)}s
              </span>
            )}
          </button>
          <div
            className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 px-1 py-0.5 rounded bg-[#0A0812]/95 border border-sky-400/55 flex items-center gap-1"
            aria-label={`Cargas de esquiva: ${dodgeCharges} de ${dodgeMaxCharges}`}
          >
            {Array.from({ length: dodgeMaxCharges }).map((_, idx) => (
              <span
                key={idx}
                className={`w-2 h-1.5 rounded-xs border ${
                  idx < dodgeCharges
                    ? 'bg-cyan-300 border-cyan-100 shadow-[0_0_4px_rgba(103,232,249,0.8)]'
                    : 'bg-slate-800 border-slate-500/50'
                }`}
              />
            ))}
            {dodgeCharges < dodgeMaxCharges && dodgeReady && dodgeChargeCd > 0.05 && (
              <span className="font-mono-num text-[8px] font-bold text-sky-200 leading-none">
                {dodgeChargeCd.toFixed(1)}
              </span>
            )}
          </div>
          <span className="hidden md:flex pointer-events-none absolute -top-1 -left-1 z-20 px-1 h-4 rounded bg-[#0A0812] border border-sky-400/50 items-center justify-center font-mono-num text-[8px] font-bold text-sky-200">
            SHF
          </span>
        </div>
      </div>

      {/* Basic Attack Button — Primary Bottom-Right Thumb Anchor (drag in Two-Hand mode to aim 360°) */}
      <div
        className="pointer-events-auto absolute"
        style={{ right: '0px', bottom: '0px' }}
      >
        {isTwoHand && aimKnob.active && (
          <div
            className="pointer-events-none absolute -inset-4 rounded-full border border-amber-300/55 bg-amber-500/10"
            aria-hidden="true"
          />
        )}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            // Suprema no próprio ATQ: toque duplo quando 100% dispara o slot 4.
            const now = performance.now();
            if (ultimateReady && now - lastAttackTapRef.current < 350) {
              lastAttackTapRef.current = 0;
              onTriggerSkill(4);
              return;
            }
            lastAttackTapRef.current = now;
            if (isTwoHand && onAimVectorChange) {
              e.currentTarget.setPointerCapture(e.pointerId);
              aimPointerIdRef.current = e.pointerId;
              const rect = e.currentTarget.getBoundingClientRect();
              aimOriginRef.current = {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              };
              setAimKnob({ x: 0, y: 0, active: true });
            }
            onBasicAttackStart();
          }}
          onPointerMove={(e) => {
            if (!isTwoHand || !onAimVectorChange || aimPointerIdRef.current !== e.pointerId) return;
            const dx = e.clientX - aimOriginRef.current.x;
            const dy = e.clientY - aimOriginRef.current.y;
            const dist = Math.hypot(dx, dy);
            const maxR = 36;
            const clamped = Math.min(maxR, dist);
            const angle = Math.atan2(dy, dx);
            const kx = dist > 2 ? Math.cos(angle) * clamped : 0;
            const ky = dist > 2 ? Math.sin(angle) * clamped : 0;
            setAimKnob({ x: kx, y: ky, active: true });
            if (dist > 8) {
              const mag = Math.min(1, (clamped / maxR) * clampedSens);
              onAimVectorChange(Math.cos(angle) * mag, Math.sin(angle) * mag);
            } else {
              onAimVectorChange(0, 0);
            }
          }}
          onPointerUp={(e) => {
            if (aimPointerIdRef.current === e.pointerId) {
              aimPointerIdRef.current = null;
              setAimKnob({ x: 0, y: 0, active: false });
              onAimVectorChange?.(0, 0);
            }
            onBasicAttackEnd();
          }}
          onPointerCancel={(e) => {
            if (aimPointerIdRef.current === e.pointerId) {
              aimPointerIdRef.current = null;
              setAimKnob({ x: 0, y: 0, active: false });
              onAimVectorChange?.(0, 0);
            }
            onBasicAttackEnd();
          }}
          onLostPointerCapture={() => {
            if (aimPointerIdRef.current !== null) {
              aimPointerIdRef.current = null;
              setAimKnob({ x: 0, y: 0, active: false });
              onAimVectorChange?.(0, 0);
            }
            onBasicAttackEnd();
          }}
          className={`touch-none relative w-[68px] h-[68px] rounded-full flex flex-col items-center justify-center border-2 transition-transform active:scale-92 cursor-pointer overflow-hidden ${
            basicStep === 3
              ? 'border-amber-200 text-white'
              : 'border-amber-400/80 text-amber-50'
          }`}
          style={{
            background:
              basicStep === 3
                ? `radial-gradient(circle at 30% 24%, #FBBF24 0%, ${heroAccentColor} 58%, #220B2B 100%)`
                : `radial-gradient(circle at 30% 24%, ${heroAccentColor} 0%, #581C87 68%, #150A24 100%)`,
            boxShadow:
              basicStep === 3
                ? `0 0 20px rgba(251, 191, 36, 0.72), inset 0 2px 6px rgba(255,255,255,0.28)`
                : `0 0 14px ${heroAccentColor}77, inset 0 2px 5px rgba(255,255,255,0.2)`,
            transform: aimKnob.active
              ? `translate(${aimKnob.x * 0.28}px, ${aimKnob.y * 0.28}px)`
              : undefined,
          }}
          aria-label={
            ultimateReady
              ? 'Ataque básico (toque duplo para a Suprema)'
              : isTwoHand
              ? 'Ataque básico (segure ou arraste para mirar em 360°)'
              : 'Ataque básico (segurar para combo de 3 golpes)'
          }
        >
          <BasicAttackIcon className="w-6 h-6 text-amber-50 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]" />
          <span className="font-display text-[8px] font-extrabold tracking-wider text-amber-50 leading-none mt-0.5">
            {basicStep === 3 ? 'FINAL!' : isTwoHand ? 'ATQ/MIRA' : 'ATAQUE'}
          </span>
          {ultimateSkill && (
            <span className={`absolute -top-1.5 -left-1.5 z-20 flex items-center gap-0.5 px-1 py-0.5 rounded-full border font-mono-num text-[8px] font-extrabold ${ultimateReady ? 'bg-amber-400 text-[#1A0E2E] border-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.9)]' : 'bg-[#0A0812]/90 text-amber-200 border-amber-500/50'}`} aria-hidden="true">
              <Crown className="w-2.5 h-2.5" />
              {ultimateReady ? '2×' : `${ultimateChargePct}%`}
            </span>
          )}
          <div className="flex items-center gap-1 mt-1" aria-hidden="true">
            {[1, 2, 3].map((step) => (
              <span
                key={step}
                className={`w-1.5 h-1.5 rounded-full transition-colors ${
                  step <= basicStep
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
  );
});

export interface MountControlsClusterProps {
  dragonMount: DragonMountHudState | null;
  isCompactLandscape: boolean;
  isMobilePortrait?: boolean;
  isPortrait?: boolean;
  hudButtonScale?: number;
  hudOpacity?: number;
  swapped?: boolean;
  offsetX?: number;
  offsetY?: number;
  onToggleMount: () => void;
  onTakeoff: () => void;
  onLand: () => void;
  onAscendStart: () => void;
  onAscendEnd: () => void;
  onDescendStart: () => void;
  onDescendEnd: () => void;
  onBoostStart: () => void;
  onBoostEnd: () => void;
  onMountJump: () => void;
  onTriggerMountSkill: () => void;
  onTriggerMountAttack: () => void;
  onTriggerMountAttackEnd: () => void;
}

export const MountControlsCluster = memo(function MountControlsCluster({
  dragonMount,
  isCompactLandscape,
  isMobilePortrait = false,
  isPortrait = false,
  hudButtonScale = 1,
  hudOpacity = 0.92,
  swapped = false,
  offsetX = 0,
  offsetY = 0,
  onToggleMount,
  onTakeoff,
  onLand,
  onAscendStart,
  onAscendEnd,
  onDescendStart,
  onDescendEnd,
  onBoostStart,
  onBoostEnd,
  onMountJump,
  onTriggerMountSkill,
  onTriggerMountAttack,
  onTriggerMountAttackEnd,
}: MountControlsClusterProps) {
  // Toque no MONTAR nunca se perde: pointerdown dispara na hora e o
  // clique é reserva (deduplicado) se o pointerdown não chegar.
  const lastMountToggleAtRef = useRef(0);
  const fireToggleMount = () => {
    const now = Date.now();
    if (now - lastMountToggleAtRef.current < 450) return;
    lastMountToggleAtRef.current = now;
    onToggleMount();
  };
  if (!dragonMount) return null;

  const isLockedStage = !dragonMount.unlocked;
  const isBlockedArea = dragonMount.unlocked && !dragonMount.canMountHere && !dragonMount.mounted;
  const mountDisabled = isLockedStage || isBlockedArea;
  const portraitMode = isMobilePortrait || isPortrait;
  const lockedAboveJoystick = portraitMode && isLockedStage;
  const unlockedPortraitAboveArc = portraitMode && !isLockedStage;

  const scale =
    (isCompactLandscape ? 0.82 : isMobilePortrait ? 0.88 : 1) *
    Math.max(0.75, Math.min(1.25, hudButtonScale));
  const opacity = Math.max(0.55, Math.min(1, hudOpacity));
  const sideProp = lockedAboveJoystick
    ? swapped
      ? 'right'
      : 'left'
    : swapped
      ? 'left'
      : 'right';
  // Longe do arco de botões do herói (176px, até 1,25x de escala): o
  // botão MONTAR nunca fica atrás dele, em pé nem deitado.
  const sideBase = lockedAboveJoystick ? 18 : unlockedPortraitAboveArc ? 14 : 252;
  const clampedOffsetX = Math.max(-40, Math.min(40, offsetX));
  const sideOffset = sideProp === 'left' ? sideBase + clampedOffsetX : sideBase - clampedOffsetX;
  const bottomBase = isCompactLandscape ? 22 : 24;
  const clampedOffsetY = Math.max(-40, Math.min(40, offsetY));
  const bottomOffset = bottomBase - clampedOffsetY;
  const portraitLockedBottomOffset = 148 - clampedOffsetY;
  const portraitUnlockedBottomBase = isMobilePortrait ? 256 : 280;
  const portraitUnlockedBottomOffset = portraitUnlockedBottomBase - clampedOffsetY;

  const mountTitle = isLockedStage
    ? `${dragonMount.dragonName}: ${dragonMount.unlockRequirementLabel}`
    : isBlockedArea
      ? dragonMount.lockReason ?? 'Montaria bloqueada nesta área'
      : dragonMount.mounted
        ? `Desmontar de ${dragonMount.dragonName} [C]`
        : `Montar em ${dragonMount.dragonName} [C]`;

  const altMeters = Math.round(dragonMount.altitude * 0.65);

  return (
    <div
      data-testid="mount-controls-cluster"
      className={`pointer-events-none fixed z-[95] box-border select-none flex flex-col gap-1.5 ${
        sideProp === 'left' ? 'items-start origin-bottom-left' : 'items-end origin-bottom-right'
      }`}
      style={{
        [sideProp]: `max(${portraitMode ? 14 : 12}px, calc(${sideOffset}px + env(safe-area-inset-${sideProp}, 0px)))`,
        bottom: lockedAboveJoystick
          ? `max(148px, calc(${Math.max(140, portraitLockedBottomOffset)}px + env(safe-area-inset-bottom, 0px)))`
          : unlockedPortraitAboveArc
            ? `max(${portraitUnlockedBottomBase}px, calc(${Math.max(198, portraitUnlockedBottomOffset)}px + env(safe-area-inset-bottom, 0px)))`
            : `max(20px, calc(${Math.max(16, bottomOffset)}px + env(safe-area-inset-bottom, 0px)))`,
        opacity: Math.max(0.84, opacity),
        transform: `scale(${scale})`,
      }}
    >
      {/* Compact Telemetry Strip when Mounted */}
      {dragonMount.mounted && (
        <div className="pointer-events-none rounded-xl border border-amber-400/45 bg-[#0E0919]/90 px-2.5 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.75)] flex flex-col gap-1 min-w-[144px]">
          <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
            <span className="font-display font-bold text-amber-200 truncate">
              {dragonMount.dragonName}
            </span>
            <span className="font-mono-num font-bold text-sky-200">
              {dragonMount.inFlight
                ? `${altMeters}m${dragonMount.glideActive ? ' · Planando' : ''}`
                : 'Terra'}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-black/75 overflow-hidden border border-white/10">
            <div
              className="h-full transition-[width] duration-100"
              style={{
                width: `${Math.max(4, Math.min(100, Math.round(dragonMount.staminaPct)))}%`,
                background: dragonMount.boostActive
                  ? 'linear-gradient(90deg, #F59E0B, #FEF08A)'
                  : `linear-gradient(90deg, ${dragonMount.accentColor}, #38BDF8)`,
              }}
            />
          </div>
        </div>
      )}

      {/* Action Buttons Row */}
      <div className="pointer-events-auto flex items-end gap-1.5">
        {/* Hold-to-Ascend & Hold-to-Descend (when airborne) or Ground Jump */}
        {dragonMount.mounted && dragonMount.inFlight && (
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                onAscendStart();
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                onAscendEnd();
              }}
              onPointerCancel={onAscendEnd}
              onLostPointerCapture={onAscendEnd}
              className="touch-none min-w-[46px] min-h-[40px] px-2 rounded-xl border border-sky-300/70 bg-[#101C33]/92 text-sky-100 flex flex-col items-center justify-center shadow-lg active:scale-92 cursor-pointer"
              aria-label="Segurar para ganhar altitude [Espaço]"
              title="Subir [Espaço]"
            >
              <ArrowUp className="w-4 h-4" />
              <span className="text-[8px] font-bold tracking-wider leading-none">SUBIR</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                onDescendStart();
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                onDescendEnd();
              }}
              onPointerCancel={onDescendEnd}
              onLostPointerCapture={onDescendEnd}
              className="touch-none min-w-[46px] min-h-[40px] px-2 rounded-xl border border-indigo-300/60 bg-[#131128]/92 text-indigo-100 flex flex-col items-center justify-center shadow-lg active:scale-92 cursor-pointer"
              aria-label="Segurar para descer altitude [Z]"
              title="Descer [Z]"
            >
              <ArrowDown className="w-4 h-4" />
              <span className="text-[8px] font-bold tracking-wider leading-none">DESCER</span>
            </button>
          </div>
        )}

        {/* Mounted Special Skill + Turbo Boost + Takeoff/Land Stack */}
        {dragonMount.mounted && (
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5">
              {/* Ataque básico do dragão (sopro) — chão e voo */}
              <button
                type="button"
                disabled={!dragonMount.canUseCombatHere}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTriggerMountAttack();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  onTriggerMountAttackEnd();
                }}
                onPointerCancel={onTriggerMountAttackEnd}
                onLostPointerCapture={onTriggerMountAttackEnd}
                className={`touch-none relative w-[58px] h-[58px] rounded-full border-2 flex flex-col items-center justify-center overflow-hidden transition-transform active:scale-92 cursor-pointer disabled:cursor-not-allowed ${
                  dragonMount.canUseCombatHere
                    ? 'border-orange-200 text-white shadow-[0_0_16px_rgba(249,115,22,0.55)]'
                    : 'border-slate-600/50 bg-[#110D1D]/85 text-slate-400 opacity-55'
                }`}
                style={
                  dragonMount.canUseCombatHere
                    ? { background: `radial-gradient(circle at 30% 25%, ${dragonMount.accentColor}ee 0%, #2A0E04 82%)` }
                    : undefined
                }
                aria-label="Ataque do dragão montado"
                title="Ataque do dragão"
              >
                <Flame className="w-5 h-5" />
                <span className="text-[8px] font-extrabold leading-none mt-0.5">ATQ</span>
              </button>

              {/* Mount Special Skill */}
              <button
                type="button"
                disabled={!dragonMount.canUseCombatHere || !dragonMount.mountSkillReady}
                onPointerDown={(e) => {
                  e.preventDefault();
                  onTriggerMountSkill();
                }}
                className={`touch-none relative w-[46px] h-[46px] rounded-full border-2 flex flex-col items-center justify-center overflow-hidden transition-transform active:scale-92 cursor-pointer disabled:cursor-not-allowed ${
                  !dragonMount.canUseCombatHere
                    ? 'border-slate-600/50 bg-[#110D1D]/85 text-slate-400 opacity-55'
                    : dragonMount.mountSkillReady
                      ? 'border-amber-300 text-white shadow-[0_0_14px_rgba(245,158,11,0.45)]'
                      : 'border-amber-500/35 bg-[#120E1F]/88 text-amber-200'
                }`}
                style={
                  dragonMount.canUseCombatHere && dragonMount.mountSkillReady
                    ? {
                        background: `radial-gradient(circle at 30% 25%, ${dragonMount.accentColor}dd 0%, #19102B 82%)`,
                      }
                    : undefined
                }
                aria-label={`Habilidade de montaria: ${dragonMount.mountSkillName} [X]`}
                title={`${dragonMount.mountSkillName} [X]`}
              >
                {dragonMount.mountSkillReady ? (
                  <>
                    <Flame className="w-4 h-4" />
                    <span className="text-[7.5px] font-extrabold leading-none mt-0.5 truncate max-w-[40px]">
                      {dragonMount.mountSkillShortLabel}
                    </span>
                  </>
                ) : (
                  <span className="font-mono-num text-[11px] font-extrabold">
                    {dragonMount.mountSkillCooldown.toFixed(1)}s
                  </span>
                )}
              </button>

              {/* Flight Boost / Ground Sprint */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onBoostStart();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  onBoostEnd();
                }}
                onPointerCancel={onBoostEnd}
                onLostPointerCapture={onBoostEnd}
                className={`touch-none w-[44px] h-[44px] rounded-full border-2 flex flex-col items-center justify-center transition-transform active:scale-92 cursor-pointer ${
                  dragonMount.boostActive
                    ? 'border-yellow-200 bg-amber-500 text-[#0B0812] shadow-[0_0_14px_rgba(251,191,36,0.75)]'
                    : 'border-amber-400/65 bg-[#140F22]/90 text-amber-100'
                }`}
                aria-label="Acelerar montaria [Shift]"
                title="Acelerar [Shift]"
              >
                <Zap className="w-4 h-4" />
                <span className="text-[7px] font-extrabold leading-none">TURBO</span>
              </button>
            </div>

            {/* Takeoff / Land + Ground Leap */}
            <div className="flex items-center gap-1.5">
              {!dragonMount.inFlight ? (
                <>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onMountJump();
                    }}
                    className="touch-none min-w-[44px] h-[40px] px-2 rounded-xl border border-amber-400/55 bg-[#141024]/92 text-amber-100 flex flex-col items-center justify-center active:scale-92 cursor-pointer"
                    aria-label="Salto dracônico [B]"
                    title="Salto [B]"
                  >
                    <Feather className="w-3.5 h-3.5" />
                    <span className="text-[7.5px] font-bold leading-none mt-0.5">SALTO</span>
                  </button>
                  <button
                    type="button"
                    disabled={!dragonMount.canFlyHere}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onTakeoff();
                    }}
                    className={`touch-none min-w-[54px] h-[40px] px-2.5 rounded-xl border font-display font-bold text-[9px] flex items-center justify-center gap-1 active:scale-92 cursor-pointer disabled:cursor-not-allowed ${
                      dragonMount.canFlyHere
                        ? 'border-sky-300/80 bg-gradient-to-b from-sky-600/85 to-indigo-900/90 text-white shadow-[0_0_12px_rgba(56,189,248,0.4)]'
                        : 'border-slate-600/50 bg-[#100D1B]/85 text-slate-400 opacity-60'
                    }`}
                    aria-label={dragonMount.canFlyHere ? 'Decolar em voo [Espaço]' : 'Voo bloqueado nesta zona'}
                    title={dragonMount.canFlyHere ? 'Decolar [Espaço]' : dragonMount.lockReason ?? 'Voo indisponível'}
                  >
                    <Wind className="w-3.5 h-3.5 shrink-0" />
                    <span>VOAR</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onLand();
                  }}
                  className={`touch-none min-w-[66px] h-[40px] px-3 rounded-xl border font-display font-bold text-[9px] flex items-center justify-center gap-1 active:scale-92 cursor-pointer ${
                    dragonMount.hasSafeLandingBelow
                      ? 'border-emerald-300/80 bg-gradient-to-b from-emerald-600/85 to-teal-900/90 text-white shadow-[0_0_12px_rgba(16,185,129,0.4)]'
                      : 'border-amber-300/70 bg-amber-900/80 text-amber-100'
                  }`}
                  aria-label="Pousar dragão em segurança [H]"
                  title="Pousar [H]"
                >
                  <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                  <span>POUSAR</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Primary MONTAR / DESMONTAR Medallion */}
        <button
          type="button"
          data-testid="mount-button"
          disabled={mountDisabled}
          onPointerDown={(e) => {
            e.preventDefault();
            fireToggleMount();
          }}
          onClick={(e) => {
            e.preventDefault();
            fireToggleMount();
          }}
          className={`touch-none pointer-events-auto relative rounded-full border-2 flex flex-col items-center justify-center transition-transform active:scale-92 cursor-pointer disabled:cursor-not-allowed ${
            isLockedStage ? 'w-[44px] h-[44px]' : 'w-[62px] h-[62px]'
          } ${
            mountDisabled
              ? 'border-slate-600/45 bg-[#0F0C1A]/60 text-slate-400 opacity-65'
              : dragonMount.mounted
                ? 'border-amber-200 bg-gradient-to-b from-amber-500 to-orange-700 text-[#0B0812] shadow-[0_0_16px_rgba(245,158,11,0.65)]'
                : 'border-[#d4af37]/85 bg-[#150F24]/92 text-amber-100 shadow-[0_4px_14px_rgba(0,0,0,0.85)]'
          }`}
          aria-label={mountTitle}
          title={mountTitle}
        >
          {isLockedStage ? (
            <>
              <Lock className="w-4 h-4 text-slate-400" />
              <span className="font-mono-num text-[8px] font-extrabold text-amber-300/85 leading-none mt-0.5">
                NV.21
              </span>
            </>
          ) : isBlockedArea ? (
            <>
              <Shield className="w-4 h-4 text-rose-300/80" />
              <span className="text-[7px] font-extrabold text-rose-200 leading-none mt-0.5">
                SELADO
              </span>
            </>
          ) : (
            <>
              <Wind className="w-5 h-5" />
              <span className="font-display text-[8px] font-extrabold tracking-wide leading-none mt-0.5">
                {dragonMount.mounted ? 'APEIA' : 'MONTAR'}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
});

export interface PauseOverlayModalProps {
  mapName: string;
  level: number;
  kills: number;
  hasMultiplayerMatch: boolean;
  hasOpenSettings: boolean;
  hasExitToMultiplayer: boolean;
  onResume: () => void;
  onOpenSettings?: () => void;
  onRestartMatch: () => void;
  onReturnToMultiplayer?: () => void;
  onExitToMenu: () => void;
}

export const PauseOverlayModal = memo(function PauseOverlayModal({
  mapName,
  level,
  kills,
  hasMultiplayerMatch,
  hasOpenSettings,
  hasExitToMultiplayer,
  onResume,
  onOpenSettings,
  onRestartMatch,
  onReturnToMultiplayer,
  onExitToMenu,
}: PauseOverlayModalProps) {
  return (
    <div className="fixed inset-0 z-[100] bg-black/82 flex items-center justify-center p-4">
      <div className="animate-darkoria-modal-in darkoria-modal-card darkoria-panel relative w-full max-w-sm border border-amber-500/35 rounded-2xl p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.8)]">
        <div
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/65 to-transparent"
          aria-hidden="true"
        />
        <Shield className="w-10 h-10 text-amber-400 mx-auto mb-2 drop-shadow-[0_0_12px_rgba(245,158,11,0.4)]" />
        <h2 className="font-display text-2xl font-bold text-amber-100">Partida Pausada</h2>
        <p className="text-sm text-slate-300 mt-1">
          {mapName} · Nível {level} · {kills} abates
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-[#0B0912] font-bold shadow-[0_0_18px_rgba(245,158,11,0.3)] transition-all cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            <span>Continuar Caçada</span>
          </button>
          {hasOpenSettings && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#221B36] hover:bg-[#2E2448] border border-amber-400/35 text-amber-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sliders className="w-4 h-4 text-amber-300" />
              <span>Configurações (Áudio & FPS)</span>
            </button>
          )}
          {!hasMultiplayerMatch && (
            <button
              type="button"
              onClick={onRestartMatch}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#221B36] hover:bg-[#2E2448] border border-purple-500/35 text-slate-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reiniciar Partida</span>
            </button>
          )}
          {hasMultiplayerMatch && hasExitToMultiplayer && onReturnToMultiplayer && (
            <button
              type="button"
              onClick={onReturnToMultiplayer}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-sky-950/75 hover:bg-sky-900/80 border border-sky-400/45 text-sky-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Swords className="w-4 h-4" />
              <span>Voltar ao Hub Multiplayer</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExitToMenu}
            className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-red-950/65 hover:bg-red-900/75 border border-red-500/40 text-red-100 font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span>Sair para o Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
});
