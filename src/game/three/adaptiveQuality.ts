export type PerformancePreset = 'high' | 'balanced' | 'mobile_eco';
export type AdaptiveTier = 0 | 1 | 2 | 3;

export interface AdaptiveScalerConfig {
  quality: PerformancePreset;
  targetFps: 30 | 60;
  userBloomEnabled: boolean;
  userShadowsEnabled: boolean;
  isSoftwareGl: boolean;
  isMobileDevice: boolean;
}

export interface AdaptiveQualityState {
  tier: AdaptiveTier;
  scaleMultiplier: number;
  allowBloom: boolean;
  allowDynamicShadows: boolean;
  shadowUpdateInterval: number;
  avgFrameMs: number;
  changed: boolean;
}

const TIER_RESOLUTION_MULT: Record<AdaptiveTier, number> = {
  0: 1.0,
  1: 0.84,
  2: 0.74,
  3: 0.65,
};

export function computeResponsiveDpr(params: {
  devicePixelRatio: number;
  userResolutionScale: number;
  adaptiveScaleMultiplier: number;
  isMobileDevice: boolean;
  quality: PerformancePreset;
  isSoftwareGl: boolean;
}): number {
  if (params.isSoftwareGl) return 1;
  const maxDpr = params.isMobileDevice || params.quality === 'mobile_eco' ? 1.5 : 2.0;
  const baseDpr = Math.max(0.65, (params.devicePixelRatio || 1) * (params.userResolutionScale || 1));
  const scaled = baseDpr * Math.max(0.55, Math.min(1.0, params.adaptiveScaleMultiplier));
  // Quantize to 0.05 steps to avoid micro-thrashing render target reallocations
  const quantized = Math.round(scaled * 20) / 20;
  return Math.min(maxDpr, Math.max(0.65, quantized));
}

/**
 * Hysteresis-protected frame-time controller for Android & mobile GPUs.
 * Steps down resolution scale, bloom cost, and dynamic shadows smoothly when
 * sustained frame times exceed the frame budget, and recovers slowly once headroom returns.
 */
export class AdaptiveMobileScaler {
  private readonly cfg: AdaptiveScalerConfig;
  private tier: AdaptiveTier = 0;
  private emaFrameMs: number;
  private overBudgetSec = 0;
  private underBudgetSec = 0;
  private cooldownSec = 0;

  private readonly downgradeThresholdMs: number;
  private readonly upgradeThresholdMs: number;
  private readonly downgradeHoldSec = 1.4;
  private readonly upgradeHoldSec = 4.5;
  private readonly transitionCooldownSec = 2.0;

  constructor(config: AdaptiveScalerConfig) {
    this.cfg = { ...config };
    const budgetMs = 1000 / Math.max(30, config.targetFps);
    this.emaFrameMs = budgetMs;
    this.downgradeThresholdMs = config.targetFps === 30 ? 42.0 : 24.5;
    this.upgradeThresholdMs = config.targetFps === 30 ? 26.0 : 14.8;
  }

  public getState(changed = false): AdaptiveQualityState {
    const canBloom = this.cfg.userBloomEnabled && !this.cfg.isSoftwareGl;
    const canShadows =
      this.cfg.userShadowsEnabled && this.cfg.quality !== 'mobile_eco' && !this.cfg.isSoftwareGl;

    const allowBloom = canBloom && this.tier < 2;
    const allowDynamicShadows = canShadows && this.tier < 3;
    const shadowUpdateInterval = this.tier === 0 ? 1 : this.tier === 1 ? 2 : 3;

    return {
      tier: this.tier,
      scaleMultiplier: this.cfg.isSoftwareGl ? 1.0 : TIER_RESOLUTION_MULT[this.tier],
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
    const alpha = 0.08;
    this.emaFrameMs = this.emaFrameMs * (1 - alpha) + frameMs * alpha;

    if (this.cooldownSec > 0) {
      this.cooldownSec = Math.max(0, this.cooldownSec - clampedDt);
      return this.getState(false);
    }

    if (this.emaFrameMs >= this.downgradeThresholdMs) {
      this.overBudgetSec += clampedDt;
      this.underBudgetSec = 0;

      if (this.overBudgetSec >= this.downgradeHoldSec && this.tier < 3) {
        this.tier = (this.tier + 1) as AdaptiveTier;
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
