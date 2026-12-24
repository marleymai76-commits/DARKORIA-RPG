import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applySpinDragDelta,
  clampSpinYaw,
  createLobbySpinState,
  isCleanTap,
  isDoubleTap,
  isHorizontalSpinDrag,
  MAX_SPIN_YAW_RAD,
  nextLobbySpinPhase,
  shouldReturnToArt,
  SPIN_CROSSFADE_MS,
  SPIN_DRAG_THRESHOLD_PX,
  SPIN_IDLE_RETURN_MS,
  SPIN_YAW_PER_PX,
} from '../components/lobbySpinGesture';

describe('DARKORIA — girar o personagem no lobby (arte ↔ 3D)', () => {
  it('só reconhece arrasto horizontal de verdade (não toque nem scroll vertical)', () => {
    expect(isHorizontalSpinDrag(SPIN_DRAG_THRESHOLD_PX - 1, 0)).toBe(false);
    expect(isHorizontalSpinDrag(SPIN_DRAG_THRESHOLD_PX, 0)).toBe(true);
    expect(isHorizontalSpinDrag(-40, 5)).toBe(true);
    // Dominância vertical: não gira.
    expect(isHorizontalSpinDrag(20, 30)).toBe(false);
    expect(isHorizontalSpinDrag(24, 20)).toBe(false); // 24 não > 20*1.2
    expect(isHorizontalSpinDrag(25, 20)).toBe(true);
  });

  it('arrasto gira no eixo Y proporcional aos px, com limite dos dois lados', () => {
    const state = createLobbySpinState();
    applySpinDragDelta(state, 100);
    expect(state.targetYaw).toBeCloseTo(100 * SPIN_YAW_PER_PX);
    expect(state.angularVelocity).toBeGreaterThan(0);

    applySpinDragDelta(state, -10000);
    expect(state.targetYaw).toBe(-MAX_SPIN_YAW_RAD);
    applySpinDragDelta(state, 10000);
    expect(state.targetYaw).toBe(MAX_SPIN_YAW_RAD);
    // Velocidade da inércia também é limitada.
    expect(Math.abs(state.angularVelocity)).toBeLessThanOrEqual(6);
    expect(clampSpinYaw(99)).toBe(MAX_SPIN_YAW_RAD);
    expect(clampSpinYaw(-99)).toBe(-MAX_SPIN_YAW_RAD);
  });

  it('toque duplo exige janela curta e proximidade; toque limpo não é arrasto', () => {
    const first = { atMs: 1000, x: 200, y: 400 };
    expect(isDoubleTap(null, first)).toBe(false);
    expect(isDoubleTap(first, { atMs: 1200, x: 210, y: 405 })).toBe(true);
    expect(isDoubleTap(first, { atMs: 2000, x: 200, y: 400 })).toBe(false);
    expect(isDoubleTap(first, { atMs: 1200, x: 400, y: 400 })).toBe(false);

    expect(isCleanTap(4, 120)).toBe(true);
    expect(isCleanTap(60, 120)).toBe(false); // arrastou
    expect(isCleanTap(4, 900)).toBe(false); // segurou o dedo
  });

  it('volta para a arte só após o tempo ocioso e sem dedo na tela', () => {
    const base = { phase: 'spinning' as const, lastInteractionAtMs: 10_000 };
    expect(
      shouldReturnToArt({ ...base, isDragging: false, nowMs: 10_000 + SPIN_IDLE_RETURN_MS - 1 })
    ).toBe(false);
    expect(
      shouldReturnToArt({ ...base, isDragging: false, nowMs: 10_000 + SPIN_IDLE_RETURN_MS })
    ).toBe(true);
    // Segurando o personagem: nunca volta sozinho.
    expect(
      shouldReturnToArt({ ...base, isDragging: true, nowMs: 999_999 })
    ).toBe(false);
    // Fora do modo girando, nada a voltar.
    expect(
      shouldReturnToArt({ phase: 'art', isDragging: false, lastInteractionAtMs: 0, nowMs: 999_999 })
    ).toBe(false);
  });

  it('máquina de fases: arte → girando → retornando → arte', () => {
    expect(nextLobbySpinPhase('art', 'horizontal-drag')).toBe('spinning');
    expect(nextLobbySpinPhase('spinning', 'idle-timeout')).toBe('returning');
    expect(nextLobbySpinPhase('returning', 'return-finished')).toBe('art');
    // Toque duplo alterna; no meio do retorno, arrastar retoma o giro.
    expect(nextLobbySpinPhase('art', 'double-tap')).toBe('spinning');
    expect(nextLobbySpinPhase('spinning', 'double-tap')).toBe('returning');
    expect(nextLobbySpinPhase('returning', 'horizontal-drag')).toBe('spinning');
    // Trocar de herói sempre volta para a arte frontal do novo herói.
    expect(nextLobbySpinPhase('spinning', 'hero-changed')).toBe('art');
    expect(nextLobbySpinPhase('returning', 'hero-changed')).toBe('art');
    // Eventos fora de hora não quebram a fase atual.
    expect(nextLobbySpinPhase('art', 'idle-timeout')).toBe('art');
    expect(nextLobbySpinPhase('spinning', 'return-finished')).toBe('spinning');
  });

  it('MainMenu: arte é o padrão, 3D só monta ao girar (lazy) e há volta à arte', () => {
    const src = fs.readFileSync(
      path.resolve('src/components/MainMenu.tsx'),
      'utf8'
    );
    // Cena 3D continua em chunk lazy (fora do bundle inicial).
    expect(src).toContain("import('./HomeHallStage3D')");
    expect(src).not.toMatch(/import\s*\{[^}]*HomeHallStage3D[^}]*\}\s*from/);
    // A cena só é renderizada no fallback de arte ou nas fases de giro.
    expect(src).toContain("spinPhase !== 'art'");
    // Gesto restrito à área central do personagem (não cobre os botões).
    expect(src).toContain('data-lobby-spin-zone');
    // Botão discreto de volta + dica de descoberta do gesto.
    expect(src).toContain('Voltar à arte');
    expect(src).toContain('Arraste para girar');
    // Crossfade casado com a constante da lógica.
    expect(src).toContain('SPIN_CROSSFADE_MS');
    expect(SPIN_CROSSFADE_MS).toBeGreaterThan(0);
  });

  it('HomeHallStage3D aceita rotação externa sem perder o arrasto próprio', () => {
    const src = fs.readFileSync(
      path.resolve('src/components/HomeHallStage3D.tsx'),
      'utf8'
    );
    expect(src).toContain('externalSpinRef');
    expect(src).toContain('onSpinInteract');
    // Turntable + inércia existentes continuam sendo quem gira o modelo.
    expect(src).toContain('actorTurntable.rotation.y');
    expect(src).toContain('angularVelocity');
  });
});
