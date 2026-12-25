import { describe, expect, it } from 'vitest';
import { AdaptiveMobileScaler, computeResponsiveDpr } from '../game/three/adaptiveQuality';
import { isWeakMobileGpu } from '../game/three/webglCapability';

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

    expect(tiersObserved.has(2)).toBe(true);
    expect(lastState.tier).toBe(3);
    expect(lastState.scaleMultiplier).toBe(0.58);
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

    // ~20 segundos a 80 FPS (12ms) recupera gradualmente para tier 0
    // (agora a lentidão severa desce até o tier 3, então são 3 degraus de volta)
    for (let i = 0; i < 1700; i++) {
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

  it('limita DPR mobile por preset e reduz proporcionalmente sob tier adaptativo', () => {
    const baseMobile = computeResponsiveDpr({
      devicePixelRatio: 3,
      userResolutionScale: 1.0,
      adaptiveScaleMultiplier: 1.0,
      isMobileDevice: true,
      quality: 'high',
      isSoftwareGl: false,
    });
    expect(baseMobile).toBe(1.35);

    const throttledMobile = computeResponsiveDpr({
      devicePixelRatio: 2,
      userResolutionScale: 1.0,
      adaptiveScaleMultiplier: 0.58,
      isMobileDevice: true,
      quality: 'balanced',
      isSoftwareGl: false,
    });
    // 2 * 0.58 = 1.16, mas o teto do 'balanced' no celular é 1.1
    expect(throttledMobile).toBe(1.1);

    const ecoMobile = computeResponsiveDpr({
      devicePixelRatio: 2.75,
      userResolutionScale: 1.0,
      adaptiveScaleMultiplier: 1.0,
      isMobileDevice: true,
      quality: 'mobile_eco',
      isSoftwareGl: false,
    });
    expect(ecoMobile).toBe(0.9);

    const floorDpr = computeResponsiveDpr({
      devicePixelRatio: 1,
      userResolutionScale: 0.75,
      adaptiveScaleMultiplier: 0.58,
      isMobileDevice: true,
      quality: 'mobile_eco',
      isSoftwareGl: false,
    });
    expect(floorDpr).toBe(0.55);
  });

  it('reconhece GPU de entrada do Galaxy A25 (Mali-G68) como fraca', () => {
    expect(isWeakMobileGpu('Mali-G68')).toBe(true);
    expect(isWeakMobileGpu('ANGLE (ARM, Mali-G68, OpenGL ES 3.2)')).toBe(true);
    expect(isWeakMobileGpu('Adreno (TM) 619')).toBe(true);
    expect(isWeakMobileGpu('Adreno (TM) 730')).toBe(false);
    expect(isWeakMobileGpu('Mali-G710')).toBe(false);
    expect(isWeakMobileGpu('')).toBe(false);
  });

  it('reage rápido à lentidão severa: bloom fora e tier 2 em ~1s no celular', () => {
    const scaler = new AdaptiveMobileScaler({
      quality: 'balanced',
      targetFps: 60,
      userBloomEnabled: true,
      userShadowsEnabled: false,
      isSoftwareGl: false,
      isMobileDevice: true,
    });

    // ~1 segundo a 25 FPS (40ms/frame)
    let state = scaler.getState();
    for (let i = 0; i < 25; i++) {
      state = scaler.recordFrame(0.04, false);
    }
    expect(state.tier).toBeGreaterThanOrEqual(2);
    expect(state.allowBloom).toBe(false);
    expect(state.scaleMultiplier).toBeLessThanOrEqual(0.68);
  });
});
