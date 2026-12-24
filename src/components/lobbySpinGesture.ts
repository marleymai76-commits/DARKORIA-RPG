/**
 * Gesto "girar o personagem" do lobby — rotação com arte pintada.
 *
 * O modelo 3D destoa da arte oficial, então o giro NÃO entra mais em cena
 * 3D: cada herói tem a mesma cena pintada em vários ângulos e o arrasto
 * horizontal desliza entre eles com crossfade + parallax leve.
 *
 * Posição contínua do giro (`anglePosition`):
 *   -2 perfil esquerda · -1 três-quartos esquerda · 0 frontal ·
 *    1 três-quartos direita · 2 perfil direita
 * Valores fracionários misturam os dois ângulos vizinhos (ex.: 0,5 =
 * metade frontal, metade três-quartos direita). Ao soltar há inércia
 * curta; ocioso por alguns segundos (ou toque duplo / botão), a posição
 * anima de volta para 0 (frontal). Se um ângulo não existir/falhar, a
 * camada dele simplesmente não entra e a frontal continua visível.
 *
 * Este módulo é só a lógica pura (sem React) para ser testável isolado;
 * quem orquestra é o MainMenu e quem desenha é o HomeLobbyArt.
 */

export type LobbyArtAngleKey = 'e2' | 'e1' | 'frontal' | 'd1' | 'd2';

/** Ângulos na ordem do giro, da esquerda para a direita. */
export const LOBBY_ART_ANGLE_KEYS: LobbyArtAngleKey[] = [
  'e2',
  'e1',
  'frontal',
  'd1',
  'd2',
];

export const MIN_ANGLE_POSITION = -2;
export const MAX_ANGLE_POSITION = 2;

/** Deslocamento horizontal mínimo (px) para o arrasto virar "girar". */
export const SPIN_DRAG_THRESHOLD_PX = 14;
/** Px de arrasto para avançar um ângulo inteiro (frontal → três-quartos). */
export const SPIN_PX_PER_ANGLE = 110;
/** Sem tocar por este tempo fora da frontal, volta sozinho para ela. */
export const SPIN_IDLE_RETURN_MS = 4000;
/** Janela/distância para reconhecer toque duplo (voltar à frontal). */
export const SPIN_DOUBLE_TAP_MS = 350;
export const SPIN_DOUBLE_TAP_MAX_DIST_PX = 48;
/** Toque "limpo": pouco movimento e curta duração (não é arrasto). */
export const SPIN_TAP_MAX_MOVE_PX = 10;
export const SPIN_TAP_MAX_DURATION_MS = 300;
/** Abaixo disto a posição conta como frontal (dica/botão somem). */
export const SPIN_FRONTAL_EPSILON = 0.04;
/**
 * Botão "Voltar à arte" só aparece visivelmente fora da frontal: com
 * epsilon pequeno ele surgia já na arte frontal (relato 2026-12-24).
 */
export const SPIN_RETURN_BUTTON_THRESHOLD = 0.35;
/** Inércia terminando perto da frontal encaixa nela em vez de parar torto. */
export const SPIN_SNAP_TO_FRONTAL = 0.12;

export function clampAnglePosition(position: number): number {
  return Math.min(MAX_ANGLE_POSITION, Math.max(MIN_ANGLE_POSITION, position));
}

/** Chave do ângulo inteiro mais próximo de uma posição contínua. */
export function angleKeyAt(position: number): LobbyArtAngleKey {
  const idx = Math.round(clampAnglePosition(position)) - MIN_ANGLE_POSITION;
  return LOBBY_ART_ANGLE_KEYS[idx];
}

/**
 * Pesos de crossfade dos ângulos vizinhos para uma posição contínua.
 * Ex.: 0 → {frontal: 1}; 0,25 → {frontal: 0,75, d1: 0,25};
 * -1,5 → {e2: 0,5, e1: 0,5}. A soma é sempre 1.
 */
export function angleBlendWeights(
  position: number
): Partial<Record<LobbyArtAngleKey, number>> {
  const clamped = clampAnglePosition(position);
  const lower = Math.floor(clamped);
  const upper = Math.ceil(clamped);
  if (lower === upper) return { [angleKeyAt(clamped)]: 1 };
  const frac = clamped - lower;
  return {
    [angleKeyAt(lower)]: 1 - frac,
    [angleKeyAt(upper)]: frac,
  };
}

/**
 * O arrasto já é um "girar"? Exige deslocamento horizontal mínimo e
 * dominância horizontal, para não disparar em toques/scrolls verticais.
 */
export function isHorizontalSpinDrag(dx: number, dy: number): boolean {
  return (
    Math.abs(dx) >= SPIN_DRAG_THRESHOLD_PX &&
    Math.abs(dx) > Math.abs(dy) * 1.2
  );
}

/** Nova posição após arrastar `dxPx` (positivo = girar para a direita). */
export function applyAngleDragDelta(position: number, dxPx: number): number {
  return clampAnglePosition(position + dxPx / SPIN_PX_PER_ANGLE);
}

/**
 * Um passo da inércia ao soltar: a posição avança pela velocidade
 * (ângulos/s) e a velocidade decai; nas bordas a velocidade zera.
 * Retorna a nova posição/velocidade e se ainda vale animar.
 */
export function stepAngleInertia(
  position: number,
  velocityPerSec: number,
  dtSec: number
): { position: number; velocityPerSec: number; moving: boolean } {
  const decayed = velocityPerSec * Math.exp(-3.2 * dtSec);
  const next = clampAnglePosition(position + decayed * dtSec);
  const hitEdge = next !== position + decayed * dtSec;
  const velocity = hitEdge ? 0 : decayed;
  return {
    position: next,
    velocityPerSec: velocity,
    moving: Math.abs(velocity) > 0.02,
  };
}

/**
 * Um passo do retorno animado à frontal (suavização exponencial).
 * `done` quando já está perto o bastante para cravar em 0.
 */
export function stepReturnToFrontal(
  position: number,
  dtSec: number
): { position: number; done: boolean } {
  const next = position * Math.exp(-4.5 * dtSec);
  if (Math.abs(next) <= SPIN_FRONTAL_EPSILON) {
    return { position: 0, done: true };
  }
  return { position: next, done: false };
}

export interface TapSample {
  atMs: number;
  x: number;
  y: number;
}

/** O toque atual fecha um toque duplo com o anterior? */
export function isDoubleTap(prev: TapSample | null, next: TapSample): boolean {
  if (!prev) return false;
  const dt = next.atMs - prev.atMs;
  if (dt < 0 || dt > SPIN_DOUBLE_TAP_MS) return false;
  const dist = Math.hypot(next.x - prev.x, next.y - prev.y);
  return dist <= SPIN_DOUBLE_TAP_MAX_DIST_PX;
}

/** Um pointerup conta como toque (e não fim de arrasto)? */
export function isCleanTap(movedPx: number, durationMs: number): boolean {
  return movedPx <= SPIN_TAP_MAX_MOVE_PX && durationMs <= SPIN_TAP_MAX_DURATION_MS;
}

/**
 * Deve voltar para a frontal agora? Só fora da frontal, sem dedo na tela
 * e após o tempo ocioso desde a última interação.
 */
export function shouldReturnToFrontal(args: {
  anglePosition: number;
  isDragging: boolean;
  lastInteractionAtMs: number;
  nowMs: number;
}): boolean {
  if (args.isDragging) return false;
  if (Math.abs(args.anglePosition) <= SPIN_FRONTAL_EPSILON) return false;
  return args.nowMs - args.lastInteractionAtMs >= SPIN_IDLE_RETURN_MS;
}

/**
 * Compatibilidade: o HomeHallStage3D (fora do lobby; 3D segue em
 * gameplay/outras telas) ainda tipa a rotação externa com este estado.
 * O lobby não usa mais cena 3D para girar.
 */
export interface LobbySpinState {
  targetYaw: number;
  angularVelocity: number;
  isDragging: boolean;
}

export function createLobbySpinState(): LobbySpinState {
  return { targetYaw: 0, angularVelocity: 0, isDragging: false };
}
