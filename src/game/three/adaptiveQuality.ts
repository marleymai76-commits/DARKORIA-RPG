import { GraphicsSettingMode, resolvePerformancePreset } from './webglCapability';

export type PerformancePreset = 'high' | 'balanced' | 'mobile_eco';
export type PerformanceSetting = GraphicsSettingMode;
export type AdaptiveTier = 0 | 1 | 2 | 3;

export interface AdaptiveScalerConfig {
  quality: PerformanceSetting;
  targetFps: 30 | 60;
  userBloomEnabled: boolean;
  userShadowsEnabled: boolean;
  isSoftwareGl: boolean;
  isMobileDevice: boolean;
}

export interface AdaptiveQualityState {
  tier: AdaptiveTier;
  resolvedQuality: PerformancePreset;
  scaleMultiplier: number;
  vfxDensityMultiplier: number;
  allowBloom: boolean;
  allowDynamicShadows: boolean;
  shadowUpdateInterval: number;
  avgFrameMs: number;
  changed: boolean;
}

// Heavy-load step-down multipliers: em aparelho fraco a resolução é o maior
// custo, então cada tier corta mais (0.8 / 0.68 / 0.58).
const TIER_RESOLUTION_MULT: Record<AdaptiveTier, number> = {
  0: 1.0,
  1: 0.8,
  2: 0.68,
  3: 0.58,
};

const TIER_VFX_DENSITY: Record<AdaptiveTier, number> = {
  0: 1.0,
  1: 0.7,
  2: 0.5,
  3: 0.35,
};

export function computeResponsiveDpr(params: {
  devicePixelRatio: number;
  userResolutionScale: number;
  adaptiveScaleMultiplier: number;
  isMobileDevice: boolean;
  quality: PerformanceSetting;
  isSoftwareGl: boolean;
}): number {
  if (params.isSoftwareGl) return 1;
  const resolved = resolvePerformancePreset(params.quality);
  const maxDpr =
    resolved === 'mobile_eco'
      ? 0.8
      : resolved === 'balanced'
        ? params.isMobileDevice
          ? 1.1
          : 1.25
        : params.isMobileDevice
          ? 1.35
          : 2.0;
  // O teto do preset entra ANTES do multiplicador adaptativo: antes o DPR
  // bruto do aparelho (2.75 no Galaxy A25) multiplicava primeiro e o teto
  // cortava depois, então descer de tier não baixava a resolução de verdade
  // em nenhum celular de DPR alto — o jogo travava "mesmo na resolução baixa".
  const cappedDpr = Math.min(params.devicePixelRatio || 1, maxDpr);
  // Escala do jogador acima de 100% (125%/150%) sobe o teto junto: sem isso
  // o teto do preset cortava a escolha e 150% seria só um botão sem efeito.
  // Teto absoluto de 2.5 protege a GPU; o multiplicador adaptativo continua
  // reduzindo sozinho se o FPS cair (celular fraco não fica preso no pesado).
  const userScale = Math.max(0.5, Math.min(1.5, params.userResolutionScale || 1));
  const effectiveMaxDpr = Math.min(2.5, maxDpr * Math.max(1, userScale));
  const baseDpr = cappedDpr * userScale;
  const scaled = baseDpr * Math.max(0.5, Math.min(1.0, params.adaptiveScaleMultiplier));
  // Quantize to 0.05 steps to avoid micro-thrashing render target reallocations
  const quantized = Math.round(scaled * 20) / 20;
  return Math.min(effectiveMaxDpr, Math.max(0.5, quantized));
}

/**
 * Hysteresis-protected runtime FPS controller for Android & mobile GPUs.
 * Monitors rolling frame time and steps down resolution scale, VFX density, and bloom
 * smoothly whenever average FPS stays below 45 FPS for ~1.4 seconds.
 */
export class AdaptiveMobileScaler {
  private readonly cfg: AdaptiveScalerConfig;
  private resolvedQuality: PerformancePreset;
  private tier: AdaptiveTier = 0;
  private emaFrameMs: number;
  private overBudgetSec = 0;
  private underBudgetSec = 0;
  private cooldownSec = 0;

  // Step down when average FPS < 45 FPS (>= 22.22 ms/frame) sustained for 1.4s.
  // Antes eram 3s por tier: num aparelho fraco o jogador passava ~6s lento até
  // o bloom desligar. Lentidão severa (>= 34ms) reage ainda mais rápido.
  private readonly downgradeThresholdMs: number;
  private readonly upgradeThresholdMs: number;
  private readonly downgradeHoldSec = 1.4;
  private readonly severeDowngradeHoldSec = 0.7;
  private readonly upgradeHoldSec = 4.5;
  private readonly transitionCooldownSec = 0.8;

  constructor(config: AdaptiveScalerConfig) {
    this.cfg = { ...config };
    this.resolvedQuality = resolvePerformancePreset(config.quality);
    // Celular fraco já nasce um degrau abaixo (resolução menor de cara);
    // se houver folga real, a histerese sobe de volta sozinha.
    if (this.resolvedQuality === 'mobile_eco' && config.isMobileDevice) {
      this.tier = 1;
    }
    const budgetMs = 1000 / Math.max(30, config.targetFps);
    this.emaFrameMs = budgetMs;
    this.downgradeThresholdMs = config.targetFps === 30 ? 38.0 : 1000 / 45;
    this.upgradeThresholdMs = config.targetFps === 30 ? 25.0 : 15.2;
  }

  /** Troca de preset nas configurações no meio da batalha. */
  public updateQuality(quality: PerformanceSetting): void {
    this.resolvedQuality = resolvePerformancePreset(quality);
    this.tier = 0;
    this.overBudgetSec = 0;
    this.underBudgetSec = 0;
    this.cooldownSec = 0;
  }

  public getState(changed = false): AdaptiveQualityState {
    const canBloom =
      this.cfg.userBloomEnabled &&
      this.resolvedQuality !== 'mobile_eco' &&
      !this.cfg.isSoftwareGl;
    // Real-time shadow maps are disabled on Low ('mobile_eco') and Medium ('balanced'); blob contact shadows replace them
    const canShadows =
      this.cfg.userShadowsEnabled &&
      this.resolvedQuality === 'high' &&
      !this.cfg.isSoftwareGl;

    // No celular o bloom é o primeiro a sair (tier 1); no desktop ele aguenta até o tier 2.
    const allowBloom = canBloom && this.tier < (this.cfg.isMobileDevice ? 1 : 2);
    const allowDynamicShadows = canShadows && this.tier < 2;
    const shadowUpdateInterval = this.tier === 0 ? 1 : this.tier === 1 ? 2 : 3;
    const baseVfxDensity =
      this.resolvedQuality === 'mobile_eco' ? 0.3 : this.resolvedQuality === 'balanced' ? 0.7 : 1.0;

    return {
      tier: this.tier,
      resolvedQuality: this.resolvedQuality,
      scaleMultiplier: this.cfg.isSoftwareGl ? 1.0 : TIER_RESOLUTION_MULT[this.tier],
      vfxDensityMultiplier: this.cfg.isSoftwareGl
        ? 0.65
        : +(baseVfxDensity * TIER_VFX_DENSITY[this.tier]).toFixed(2),
      allowBloom,
      allowDynamicShadows,
      shadowUpdateInterval,
      avgFrameMs: +this.emaFrameMs.toFixed(2),
      changed,
    };
  }

  public recordFrame(rawDtSec: number, isFrozenOrPaused = false): AdaptiveQualityState {
    if (this.cfg.isSoftwareGl || isFrozenOrPaused || rawDtSec <= 0 || rawDtSec > 0.25) {
      return this.getState(false);
    }

    const clampedDt = Math.min(0.1, Math.max(0.004, rawDtSec));
    const frameMs = clampedDt * 1000;
    const alpha = 0.1;
    this.emaFrameMs = this.emaFrameMs * (1 - alpha) + frameMs * alpha;

    if (this.cooldownSec > 0) {
      this.cooldownSec = Math.max(0, this.cooldownSec - clampedDt);
      return this.getState(false);
    }

    if (this.emaFrameMs >= this.downgradeThresholdMs) {
      this.overBudgetSec += clampedDt;
      this.underBudgetSec = 0;

      const severe = this.emaFrameMs >= 34;
      const holdSec = severe ? this.severeDowngradeHoldSec : this.downgradeHoldSec;
      if (this.overBudgetSec >= holdSec && this.tier < 3) {
        // Lentidão severa pula direto para o tier 2 (sem bloom e resolução bem
        // menor) em vez de descer um degrau de cada vez sofrendo no caminho.
        this.tier = (severe && this.tier < 2 ? 2 : this.tier + 1) as AdaptiveTier;
        this.overBudgetSec = 0;
        this.underBudgetSec = 0;
        this.cooldownSec = this.transitionCooldownSec;
        return this.getState(true);
      }
    } else if (this.emaFrameMs <= this.upgradeThresholdMs) {
      this.underBudgetSec += clampedDt;
      this.overBudgetSec = Math.max(0, this.overBudgetSec - clampedDt * 0.5);

      if (this.underBudgetSec >= this.upgradeHoldSec && this.tier > 0) {
        this.tier = (this.tier - 1) as AdaptiveTier;
        this.underBudgetSec = 0;
        this.overBudgetSec = 0;
        this.cooldownSec = this.transitionCooldownSec;
        return this.getState(true);
      }
    } else {
      // Comfort zone: decay both accumulators slowly to avoid accidental triggers
      this.overBudgetSec = Math.max(0, this.overBudgetSec - clampedDt * 0.5);
      this.underBudgetSec = Math.max(0, this.underBudgetSec - clampedDt * 0.35);
    }

    return this.getState(false);
  }
}
