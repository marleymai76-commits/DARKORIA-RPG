import { describe, expect, it } from 'vitest';
import { AdaptiveMobileScaler, computeResponsiveDpr } from '../game/three/adaptiveQuality';

describe('AdaptiveMobileScaler & Android DPR scaling', () => {
  it('mantém tier 0 nominal sob 60 FPS estáveis e ignora picos isolados curtos', () => {
    const scaler = new AdaptiveMobileScaler({
      quality: 'high',
      targetFps: 60,
      userBloomEnabled: true,
      userShadowsEnabled: true,
      isSoftwareGl: false,
      isMobileDevice: true,
    });

    for (let i = 0; i < 60; i++) {
      const s = scaler.recordFrame(1 / 60, false);
      expect(s.tier).toBe(0);
    }

    // 2 frames ruins isolados (GC hitch ou spawn) NÃO podem derrubar tier
    scaler.recordFrame(0.045, false);
    const afterSpike = scaler.recordFrame(0.045, false);
    expect(afterSpike.tier).toBe(0);
    expect(afterSpike.allowBloom).toBe(true);
    expect(afterSpike.allowDynamicShadows).toBe(true);
  });

  it('rebaixa progressivamente DPR, bloom e sombras sob queda sustentada em Android', () => {
    const scaler = new AdaptiveMobileScaler({
      quality: 'high',
      targetFps: 60,
      userBloomEnabled: true,
      userShadowsEnabled: true,
      isSoftwareGl: false,
      isMobileDevice: true,
    });

    // Simula ~12 segundos a ~28 FPS (35ms/frame) -> deve atingir tier 1 -> 2 -> 3 com cooldown
    let lastState = scaler.getState();
    const tiersObserved = new Set<number>([lastState.tier]);
    for (let i = 0; i < 360; i++) {
      lastState = scaler.recordFrame(0.035, false);
      tiersObserved.add(lastState.tier);
    }

    expect(tiersObserved.has(1)).toBe(true);
    expect(tiersObserved.has(2)).toBe(true);
    expect(lastState.tier).toBe(3);
    expect(lastState.scaleMultiplier).toBe(0.65);
    expect(lastState.allowBloom).toBe(false);
    expect(lastState.allowDynamicShadows).toBe(false);
    expect(lastState.shadowUpdateInterval).toBeGreaterThan(1);
  });

  it('recupera qualidade lentamente apenas quando há folga real de CPU/GPU', () => {
    const scaler = new AdaptiveMobileScaler({
      quality: 'balanced',
      targetFps: 60,
      userBloomEnabled: true,
      userShadowsEnabled: true,
      isSoftwareGl: false,
      isMobileDevice: true,
    });

    for (let i = 0; i < 150; i++) {
      scaler.recordFrame(0.036, false);
    }
    const throttledTier = scaler.getState().tier;
    expect(throttledTier).toBeGreaterThanOrEqual(1);

    // 1 segundo bom (12ms) não deve subir imediatamente devido à histerese (4.5s + cooldown)
    for (let i = 0; i < 60; i++) {
      scaler.recordFrame(0.012, false);
    }
    expect(scaler.getState().tier).toBe(throttledTier);

    // ~15 segundos a 80 FPS (12ms) recupera gradualmente para tier 0
    for (let i = 0; i < 1200; i++) {
      scaler.recordFrame(0.012, false);
    }
    expect(scaler.getState().tier).toBe(0);
    expect(scaler.getState().scaleMultiplier).toBe(1.0);
    expect(scaler.getState().allowBloom).toBe(true);
  });

  it('ignora frames congelados (modais/pausa) e respeita trava de WebGL por software', () => {
    const scaler = new AdaptiveMobileScaler({
      quality: 'high',
      targetFps: 60,
      userBloomEnabled: true,
      userShadowsEnabled: true,
      isSoftwareGl: false,
      isMobileDevice: true,
    });

    for (let i = 0; i < 200; i++) {
      const s = scaler.recordFrame(0.045, true);
      expect(s.tier).toBe(0);
    }

    const soft = new AdaptiveMobileScaler({
      quality: 'high',
      targetFps: 60,
      userBloomEnabled: true,
      userShadowsEnabled: true,
      isSoftwareGl: true,
      isMobileDevice: true,
    });
    for (let i = 0; i < 200; i++) {
      const s = soft.recordFrame(0.08, false);
      expect(s.tier).toBe(0);
      expect(s.scaleMultiplier).toBe(1.0);
      expect(s.allowBloom).toBe(false);
      expect(s.allowDynamicShadows).toBe(false);
    }
  });

  it('limita DPR mobile em 1.5x e reduz proporcionalmente sob tier adaptativo', () => {
    const baseMobile = computeResponsiveDpr({
      devicePixelRatio: 3,
      userResolutionScale: 1.0,
      adaptiveScaleMultiplier: 1.0,
      isMobileDevice: true,
      quality: 'high',
      isSoftwareGl: false,
    });
    expect(baseMobile).toBe(1.5);

    const throttledMobile = computeResponsiveDpr({
      devicePixelRatio: 2,
      userResolutionScale: 1.0,
      adaptiveScaleMultiplier: 0.65,
      isMobileDevice: true,
      quality: 'balanced',
      isSoftwareGl: false,
    });
    // 2 * 0.65 = 1.3, mas o teto do preset 'balanced' é 1.25 (maxRecommendedDpr)
    expect(throttledMobile).toBe(1.25);

    const floorDpr = computeResponsiveDpr({
      devicePixelRatio: 1,
      userResolutionScale: 0.75,
      adaptiveScaleMultiplier: 0.65,
      isMobileDevice: true,
      quality: 'mobile_eco',
      isSoftwareGl: false,
    });
    expect(floorDpr).toBe(0.65);
  });
});
