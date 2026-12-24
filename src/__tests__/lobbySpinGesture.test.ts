import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  angleBlendWeights,
  angleKeyAt,
  applyAngleDragDelta,
  clampAnglePosition,
  isCleanTap,
  isDoubleTap,
  isHorizontalSpinDrag,
  MAX_ANGLE_POSITION,
  MIN_ANGLE_POSITION,
  shouldReturnToFrontal,
  SPIN_DRAG_THRESHOLD_PX,
  SPIN_IDLE_RETURN_MS,
  SPIN_PX_PER_ANGLE,
  stepAngleInertia,
  stepReturnToFrontal,
} from '../components/lobbySpinGesture';

describe('DARKORIA — girar o personagem no lobby com arte em ângulos', () => {
  it('só reconhece arrasto horizontal de verdade (não toque nem scroll vertical)', () => {
    expect(isHorizontalSpinDrag(SPIN_DRAG_THRESHOLD_PX - 1, 0)).toBe(false);
    expect(isHorizontalSpinDrag(SPIN_DRAG_THRESHOLD_PX, 0)).toBe(true);
    expect(isHorizontalSpinDrag(-40, 5)).toBe(true);
    expect(isHorizontalSpinDrag(20, 30)).toBe(false);
    expect(isHorizontalSpinDrag(25, 20)).toBe(true);
  });

  it('arrasto desliza entre ângulos: frontal → três-quartos → perfil, com limite', () => {
    expect(applyAngleDragDelta(0, SPIN_PX_PER_ANGLE)).toBe(1); // d1
    expect(applyAngleDragDelta(0, SPIN_PX_PER_ANGLE * 2)).toBe(2); // d2
    expect(applyAngleDragDelta(0, -SPIN_PX_PER_ANGLE)).toBe(-1); // e1
    expect(applyAngleDragDelta(1.5, 10000)).toBe(MAX_ANGLE_POSITION);
    expect(applyAngleDragDelta(-1.5, -10000)).toBe(MIN_ANGLE_POSITION);
    expect(clampAnglePosition(99)).toBe(MAX_ANGLE_POSITION);
    expect(clampAnglePosition(-99)).toBe(MIN_ANGLE_POSITION);
  });

  it('posição contínua mistura os ângulos vizinhos (crossfade soma 1)', () => {
    expect(angleBlendWeights(0)).toEqual({ frontal: 1 });
    expect(angleBlendWeights(0.25)).toEqual({ frontal: 0.75, d1: 0.25 });
    expect(angleBlendWeights(-1.5)).toEqual({ e2: 0.5, e1: 0.5 });
    expect(angleBlendWeights(2)).toEqual({ d2: 1 });
    expect(angleBlendWeights(-99)).toEqual({ e2: 1 });
    for (const pos of [-1.7, -0.3, 0.4, 1.2, 1.9]) {
      const total = Object.values(angleBlendWeights(pos)).reduce(
        (sum, w) => sum + (w ?? 0),
        0
      );
      expect(total).toBeCloseTo(1);
    }
    expect(angleKeyAt(-2)).toBe('e2');
    expect(angleKeyAt(-0.6)).toBe('e1');
    expect(angleKeyAt(0)).toBe('frontal');
    expect(angleKeyAt(0.6)).toBe('d1');
    expect(angleKeyAt(2)).toBe('d2');
  });

  it('inércia avança, decai e para na borda; retorno crava na frontal', () => {
    const step = stepAngleInertia(0, 2, 0.1);
    expect(step.position).toBeGreaterThan(0);
    expect(step.velocityPerSec).toBeLessThan(2);
    expect(step.moving).toBe(true);

    const edge = stepAngleInertia(1.99, 4, 0.1);
    expect(edge.position).toBe(MAX_ANGLE_POSITION);
    expect(edge.velocityPerSec).toBe(0);
    expect(edge.moving).toBe(false);

    const slow = stepAngleInertia(0.5, 0.01, 0.016);
    expect(slow.moving).toBe(false);

    const back = stepReturnToFrontal(1.5, 0.1);
    expect(back.position).toBeLessThan(1.5);
    expect(back.done).toBe(false);
    expect(stepReturnToFrontal(0.05, 0.5)).toEqual({ position: 0, done: true });
    expect(stepReturnToFrontal(-0.01, 0.016).done).toBe(true);
  });

  it('toque duplo exige janela curta e proximidade; toque limpo não é arrasto', () => {
    const first = { atMs: 1000, x: 200, y: 400 };
    expect(isDoubleTap(null, first)).toBe(false);
    expect(isDoubleTap(first, { atMs: 1200, x: 210, y: 405 })).toBe(true);
    expect(isDoubleTap(first, { atMs: 2000, x: 200, y: 400 })).toBe(false);
    expect(isDoubleTap(first, { atMs: 1200, x: 400, y: 400 })).toBe(false);

    expect(isCleanTap(4, 120)).toBe(true);
    expect(isCleanTap(60, 120)).toBe(false);
    expect(isCleanTap(4, 900)).toBe(false);
  });

  it('volta à frontal só fora dela, após o tempo ocioso e sem dedo na tela', () => {
    const base = { anglePosition: 1.2, lastInteractionAtMs: 10_000 };
    expect(
      shouldReturnToFrontal({
        ...base,
        isDragging: false,
        nowMs: 10_000 + SPIN_IDLE_RETURN_MS - 1,
      })
    ).toBe(false);
    expect(
      shouldReturnToFrontal({
        ...base,
        isDragging: false,
        nowMs: 10_000 + SPIN_IDLE_RETURN_MS,
      })
    ).toBe(true);
    expect(
      shouldReturnToFrontal({ ...base, isDragging: true, nowMs: 999_999 })
    ).toBe(false);
    // Já frontal: nada a voltar.
    expect(
      shouldReturnToFrontal({
        anglePosition: 0,
        isDragging: false,
        lastInteractionAtMs: 0,
        nowMs: 999_999,
      })
    ).toBe(false);
  });

  it('MainMenu: giro é com arte, sem cena 3D no lobby', () => {
    const src = fs.readFileSync(
      path.resolve('src/components/MainMenu.tsx'),
      'utf8'
    );
    // A cena 3D não entra mais no lobby (3D continua em gameplay).
    expect(src).not.toContain('HomeHallStage3D');
    expect(src).not.toContain('spinPhase');
    // Palco isolado (LobbySpinArtStage): giro não re-renderiza o menu.
    expect(src).toContain('<LobbySpinArtStage');
    expect(src).not.toContain('anglePosition');
    const stage = fs.readFileSync(
      path.resolve('src/components/LobbySpinArtStage.tsx'),
      'utf8'
    );
    expect(stage).toContain('anglePosition={anglePosition}');
    expect(stage).toContain('preloadAngles={preloadAngles}');
    expect(stage).toContain('setPreloadAngles(true)');
    // Gesto restrito à área central; dica e botão de volta à frontal.
    expect(stage).toContain('data-lobby-spin-zone');
    expect(stage).toContain('Arraste para girar');
    expect(stage).toContain('Voltar à arte');
    expect(stage).toContain('returnToFrontal');
  });
});
