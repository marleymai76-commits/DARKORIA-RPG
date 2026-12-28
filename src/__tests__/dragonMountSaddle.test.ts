import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  isDragonSaddleVisible,
  resolveMountedRiderSeatY,
} from '../data/dragonMount';

/**
 * Regressão (dono, 2026-12-28): "Esta sempre com sela e nao esta
 * montando no dragao". Montaria é o coração da Temporada 2:
 * sela só montado, herói sobre o dorso, botão MONTAR sem toque perdido.
 */
describe('Montaria T2 — sela só montado e herói sobre o dragão', () => {
  it('sela escondida desmontado e visível em toda fase montada', () => {
    expect(isDragonSaddleVisible('dismounted')).toBe(false);
    expect(isDragonSaddleVisible(null)).toBe(false);
    expect(isDragonSaddleVisible(undefined)).toBe(false);
    for (const phase of [
      'mounting',
      'mounted_ground',
      'taking_off',
      'flying',
      'gliding',
      'landing',
      'dismounting',
    ] as const) {
      expect(isDragonSaddleVisible(phase)).toBe(true);
    }
  });

  it('assento nunca fica no chão dentro do dragão, mesmo com âncora baixa', () => {
    const seat = resolveMountedRiderSeatY({
      saddleWorldY: 0.4,
      terrainY: 0,
      altitudeWorldY: 0,
      tier: 3,
    });
    expect(seat).toBeGreaterThanOrEqual(1.0);
    const flying = resolveMountedRiderSeatY({
      saddleWorldY: Number.NaN,
      terrainY: 0.2,
      altitudeWorldY: 3,
      tier: 5,
    });
    expect(flying).toBeGreaterThanOrEqual(0.2 + 3 + 1.3);
    const anchored = resolveMountedRiderSeatY({
      saddleWorldY: 2.6,
      terrainY: 0,
      altitudeWorldY: 0,
      tier: 3,
    });
    expect(anchored).toBeCloseTo(2.6 - 0.86);
  });

  it('GLB e procedural ligam a sela pela fase, sem cosmético forçando', () => {
    const glb = readFileSync('src/game/three/glbDragonLoader.ts', 'utf8');
    expect(glb).toContain('saddleMeshes');
    expect(glb).toContain('isDragonSaddleVisible(phase)');
    expect(glb).toContain('dragonSaddleAnchor');
    const procedural = readFileSync('src/game/three/dragonsAAA.ts', 'utf8');
    expect(procedural).toContain('isDragonSaddleVisible(mountPhase)');
    expect(procedural).not.toContain('isMountedState || hasActiveMountAppearance');
  });

  it('botão MONTAR tem pointerdown + clique reserva deduplicado', () => {
    const hud = readFileSync('src/components/GameplayHudPanels.tsx', 'utf8');
    expect(hud).toContain('fireToggleMount');
    expect(hud).toContain('data-testid="mount-button"');
  });
});
