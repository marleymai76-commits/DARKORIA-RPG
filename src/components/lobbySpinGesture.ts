/**
 * Gesto "girar o personagem" do lobby — rotação 360° com arte pintada.
 *
 * O modelo 3D destoa da arte oficial, então o giro NÃO entra em cena 3D:
 * cada herói tem a mesma cena pintada em 12 ângulos (passos de 30°) e o
 * arrasto horizontal desliza pelo anel com crossfade + parallax leve,
 * sem fim nos dois sentidos (pedido do usuário em 2026-12-25).
 *
 * Posição contínua do giro (`anglePosition`): 1 unidade = 30°. A posição
 * NÃO é limitada — arrastar segue dando voltas (12 = frontal de novo,
 * -1 = 330°). O anel, na ordem do giro para a direita:
 *   0 frontal · 1 (r1) 30° · 2 (d1) 60° · 3 (d2) perfil direita ·
 *   4 (r4) 120° · 5 (r5) 150° · 6 (b) costas · 7 (l5) 210° ·
 *   8 (l4) 240° · 9 (e2) perfil esquerda · 10 (e1) 300° · 11 (l1) 330°
 * Valores fracionários misturam os dois ângulos vizinhos, inclusive na
 * emenda do anel (11,5 = metade l1, metade frontal). Ao soltar há
 * inércia curta; ocioso por alguns segundos (ou toque duplo / botão), a
 * posição anima de volta para a frontal pelo caminho mais curto. Se um
 * ângulo não existir/falhar, a camada dele simplesmente não entra e a
 * frontal continua visível por baixo — nunca tela vazia.
 *
 * Este módulo é só a lógica pura (sem React) para ser testável isolado;
 * quem orquestra é o LobbySpinArtStage e quem desenha é o HomeLobbyArt.
 */

export type LobbyArtAngleKey =
  | 'frontal'
  | 'r1'
  | 'd1'
  | 'd2'
  | 'r4'
  | 'r5'
  | 'b'
  | 'l5'
  | 'l4'
  | 'e2'
  | 'e1'
  | 'l1';

/** Ângulos na ordem do anel, a partir da frontal girando para a direita. */
export const LOBBY_ART_ANGLE_KEYS: LobbyArtAngleKey[] = [
  'frontal',
  'r1',
  'd1',
  'd2',
  'r4',
  'r5',
  'b',
  'l5',
  'l4',
  'e2',
  'e1',
  'l1',
];

/** Quantidade de ângulos do anel (12 × 30° = 360°). */
export const LOBBY_ANGLE_COUNT = LOBBY_ART_ANGLE_KEYS.length;

/** Deslocamento horizontal mínimo (px) para o arrasto virar "girar". */
export const SPIN_DRAG_THRESHOLD_PX = 14;
/** Px de arrasto para avançar um ângulo (30°); volta completa ≈ 840px. */
export const SPIN_PX_PER_ANGLE = 70;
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

/** Posição trazida para dentro do anel: sempre em [0, 12). */
export function normalizeAnglePosition(position: number): number {
  const wrapped = position % LOBBY_ANGLE_COUNT;
  return wrapped < 0 ? wrapped + LOBBY_ANGLE_COUNT : wrapped;
}

/**
 * Distância com sinal até a frontal pelo caminho mais curto, em ângulos:
 * 0 na frontal, +1 a 30° para um lado, -1 a 30° para o outro, ±6 nas
 * costas. É o que decide dica, botão, snap e retorno — a posição bruta
 * pode ser 12, 25 ou -13 e continua contando como frontal.
 */
export function signedFrontalDistance(position: number): number {
  const normalized = normalizeAnglePosition(position);
  return normalized > LOBBY_ANGLE_COUNT / 2
    ? normalized - LOBBY_ANGLE_COUNT
    : normalized;
}

/** A posição está (quase) na frontal, em qualquer volta do anel? */
export function isNearFrontal(
  position: number,
  epsilon: number = SPIN_FRONTAL_EPSILON
): boolean {
  return Math.abs(signedFrontalDistance(position)) <= epsilon;
}

/** Chave do ângulo inteiro mais próximo de uma posição contínua. */
export function angleKeyAt(position: number): LobbyArtAngleKey {
  const idx =
    ((Math.round(position) % LOBBY_ANGLE_COUNT) + LOBBY_ANGLE_COUNT) %
    LOBBY_ANGLE_COUNT;
  return LOBBY_ART_ANGLE_KEYS[idx];
}

/**
 * Janela estreita do crossfade entre ângulos vizinhos (fração do passo
 * de 30°). Relato do dono 2026-12-26: "o giro quando gira fica
 * embaçado" — o crossfade linear antigo misturava DUAS artes pintadas
 * diferentes durante quase todo o arrasto, e essa dupla exposição é
 * lida como borrão/fantasma. Agora cada ângulo fica 100% nítido e
 * sozinho na tela; a mistura só acontece numa janela curta em volta do
 * meio do caminho (0,42–0,58 do passo), como uma troca rápida.
 */
export const SPIN_CROSSFADE_WINDOW = 0.16;

/**
 * Pesos de crossfade dos ângulos vizinhos para uma posição contínua.
 * Ex.: 0 → {frontal: 1}; 0,25 → {frontal: 1} (nítido, sem mistura);
 * 0,5 → {frontal: 0,5, r1: 0,5}; 0,75 → {r1: 1};
 * 11,5 → {l1: 0,5, frontal: 0,5} (emenda do anel). A soma é sempre 1.
 */
export function angleBlendWeights(
  position: number
): Partial<Record<LobbyArtAngleKey, number>> {
  const normalized = normalizeAnglePosition(position);
  const lower = Math.floor(normalized);
  const frac = normalized - lower;
  if (frac === 0) return { [LOBBY_ART_ANGLE_KEYS[lower]]: 1 };
  const upper = (lower + 1) % LOBBY_ANGLE_COUNT;
  // Mistura só na janela estreita em volta do meio do passo; fora dela
  // um ângulo só, opaco e nítido (ver SPIN_CROSSFADE_WINDOW).
  const half = SPIN_CROSSFADE_WINDOW / 2;
  const t = Math.min(1, Math.max(0, (frac - (0.5 - half)) / SPIN_CROSSFADE_WINDOW));
  const upperWeight = Math.round(t * t * (3 - 2 * t) * 1e6) / 1e6;
  if (upperWeight <= 0) return { [LOBBY_ART_ANGLE_KEYS[lower]]: 1 };
  if (upperWeight >= 1) return { [LOBBY_ART_ANGLE_KEYS[upper]]: 1 };
  return {
    [LOBBY_ART_ANGLE_KEYS[lower]]: 1 - upperWeight,
    [LOBBY_ART_ANGLE_KEYS[upper]]: upperWeight,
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
  return position + dxPx / SPIN_PX_PER_ANGLE;
}

/**
 * Um passo da inércia ao soltar: a posição avança pela velocidade
 * (ângulos/s) e a velocidade decai. Sem bordas: o anel gira sem fim.
 * Retorna a nova posição/velocidade e se ainda vale animar.
 */
export function stepAngleInertia(
  position: number,
  velocityPerSec: number,
  dtSec: number
): { position: number; velocityPerSec: number; moving: boolean } {
  const decayed = velocityPerSec * Math.exp(-3.2 * dtSec);
  return {
    position: position + decayed * dtSec,
    velocityPerSec: decayed,
    moving: Math.abs(decayed) > 0.02,
  };
}

/**
 * Um passo do retorno animado à frontal (suavização exponencial), pelo
 * caminho mais curto do anel: das costas (6) ele volta girando para o
 * lado mais perto, sem desfazer voltas inteiras. `done` quando já está
 * perto o bastante para cravar na frontal (posição normalizada em 0).
 */
export function stepReturnToFrontal(
  position: number,
  dtSec: number
): { position: number; done: boolean } {
  const distance = signedFrontalDistance(position);
  const nextDistance = distance * Math.exp(-4.5 * dtSec);
  if (Math.abs(nextDistance) <= SPIN_FRONTAL_EPSILON) {
    return { position: 0, done: true };
  }
  return { position: nextDistance, done: false };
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
  if (isNearFrontal(args.anglePosition)) return false;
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
