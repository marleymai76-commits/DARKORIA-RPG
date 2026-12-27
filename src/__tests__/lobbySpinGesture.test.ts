import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  angleBlendWeights,
  angleKeyAt,
  applyAngleDragDelta,
  isCleanTap,
  isDoubleTap,
  isHorizontalSpinDrag,
  isNearFrontal,
  LOBBY_ANGLE_COUNT,
  LOBBY_ART_ANGLE_KEYS,
  normalizeAnglePosition,
  shouldReturnToFrontal,
  signedFrontalDistance,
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

  it('anel de 12 ângulos: arrasto gira 360° sem fim nos dois sentidos', () => {
    expect(LOBBY_ANGLE_COUNT).toBe(12);
    expect(LOBBY_ART_ANGLE_KEYS).toEqual([
      'frontal', 'r1', 'd1', 'd2', 'r4', 'r5',
      'b', 'l5', 'l4', 'e2', 'e1', 'l1',
    ]);
    expect(applyAngleDragDelta(0, SPIN_PX_PER_ANGLE)).toBe(1); // r1 30°
    expect(applyAngleDragDelta(0, SPIN_PX_PER_ANGLE * 3)).toBe(3); // perfil
    expect(applyAngleDragDelta(0, -SPIN_PX_PER_ANGLE)).toBe(-1); // l1 330°
    // Sem limite: voltas inteiras acumulam e normalizam para a frontal.
    expect(applyAngleDragDelta(11.5, SPIN_PX_PER_ANGLE)).toBe(12.5);
    expect(normalizeAnglePosition(12)).toBe(0);
    expect(normalizeAnglePosition(-1)).toBe(11);
    expect(normalizeAnglePosition(25.5)).toBe(1.5);
    expect(isNearFrontal(12)).toBe(true);
    expect(isNearFrontal(-24.02)).toBe(true);
    expect(isNearFrontal(6)).toBe(false); // costas
    expect(signedFrontalDistance(11)).toBe(-1);
    expect(signedFrontalDistance(7)).toBe(-5);
    expect(signedFrontalDistance(6)).toBe(6);
  });

  it('posição contínua mistura os ângulos vizinhos (crossfade soma 1)', () => {
    expect(angleBlendWeights(0)).toEqual({ frontal: 1 });
    // Fora da janela estreita do meio do passo: um ângulo só, nítido,
    // sem dupla exposição (giro embaçado, relato 2026-12-26).
    expect(angleBlendWeights(0.25)).toEqual({ frontal: 1 });
    expect(angleBlendWeights(0.75)).toEqual({ r1: 1 });
    expect(angleBlendWeights(2.5)).toEqual({ d1: 0.5, d2: 0.5 });
    expect(angleBlendWeights(6)).toEqual({ b: 1 }); // costas
    // Emenda do anel: entre 330° e a frontal, e voltas inteiras.
    expect(angleBlendWeights(11.5)).toEqual({ l1: 0.5, frontal: 0.5 });
    expect(angleBlendWeights(-0.5)).toEqual({ l1: 0.5, frontal: 0.5 });
    expect(angleBlendWeights(12)).toEqual({ frontal: 1 });
    for (const pos of [-7.3, -0.3, 0.4, 3.2, 5.9, 11.8, 20.4]) {
      const total = Object.values(angleBlendWeights(pos)).reduce(
        (sum, w) => sum + (w ?? 0),
        0
      );
      expect(total).toBeCloseTo(1);
    }
    expect(angleKeyAt(-3)).toBe('e2');
    expect(angleKeyAt(-0.6)).toBe('l1');
    expect(angleKeyAt(0)).toBe('frontal');
    expect(angleKeyAt(0.6)).toBe('r1');
    expect(angleKeyAt(3)).toBe('d2');
    expect(angleKeyAt(6)).toBe('b');
    expect(angleKeyAt(12)).toBe('frontal');
  });

  it('inércia avança e decai sem borda; retorno crava na frontal pelo caminho curto', () => {
    const step = stepAngleInertia(0, 2, 0.1);
    expect(step.position).toBeGreaterThan(0);
    expect(step.velocityPerSec).toBeLessThan(2);
    expect(step.moving).toBe(true);

    // Sem borda: cruza a emenda do anel e segue girando.
    const wrap = stepAngleInertia(11.9, 4, 0.1);
    expect(wrap.position).toBeGreaterThan(12);
    expect(wrap.moving).toBe(true);

    const slow = stepAngleInertia(0.5, 0.01, 0.016);
    expect(slow.moving).toBe(false);

    const back = stepReturnToFrontal(1.5, 0.1);
    expect(back.position).toBeLessThan(1.5);
    expect(back.done).toBe(false);
    // Das costas para o lado esquerdo (7 = -5), volta pelo caminho curto.
    const backLeft = stepReturnToFrontal(7, 0.1);
    expect(backLeft.position).toBeGreaterThan(-5);
    expect(backLeft.position).toBeLessThan(0);
    // Volta inteira acumulada também crava na frontal.
    expect(stepReturnToFrontal(12.01, 0.016).done).toBe(true);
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
    // Já frontal (inclusive após volta completa): nada a voltar.
    expect(
      shouldReturnToFrontal({
        anglePosition: 12,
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
