/**
 * Gesto "girar o personagem" do lobby (híbrido arte pintada ↔ cena 3D).
 *
 * A arte pintada é estática, então o lobby tem três fases:
 *  - `art`:       padrão leve — arte pintada frontal + brasas (sem WebGL);
 *  - `spinning`:  arrasto horizontal sobre o herói monta a cena 3D (lazy) e
 *                 gira o modelo no eixo Y conforme o dedo/mouse, com inércia;
 *  - `returning`: crossfade de volta para a arte; ao fim, a cena 3D desmonta
 *                 e libera o contexto WebGL.
 *
 * Este módulo é só a lógica pura do gesto/transição (sem React/Three) para
 * ser testável isolado; quem orquestra é o MainMenu, e quem gira de fato é
 * o HomeHallStage3D (turntable + inércia já existentes na main).
 */

export type LobbySpinPhase = 'art' | 'spinning' | 'returning';

/** Estado de rotação compartilhado entre o gesto (MainMenu) e a cena 3D. */
export interface LobbySpinState {
  /** Ângulo-alvo do turntable (rad), limitado a ±MAX_SPIN_YAW_RAD. */
  targetYaw: number;
  /** Velocidade angular (rad/s) para a inércia ao soltar. */
  angularVelocity: number;
  /** true enquanto o dedo/mouse está arrastando. */
  isDragging: boolean;
}

export function createLobbySpinState(): LobbySpinState {
  return { targetYaw: 0, angularVelocity: 0, isDragging: false };
}

/** Deslocamento horizontal mínimo (px) para o arrasto virar "girar". */
export const SPIN_DRAG_THRESHOLD_PX = 16;
/** Sensibilidade do giro — mesma do arrasto interno do HomeHallStage3D. */
export const SPIN_YAW_PER_PX = 0.012;
/** Limite do giro (não dá a volta completa: costas ~153° de cada lado). */
export const MAX_SPIN_YAW_RAD = Math.PI * 0.85;
/** Sem tocar por este tempo no modo 3D, volta sozinho para a arte. */
export const SPIN_IDLE_RETURN_MS = 4000;
/** Duração do crossfade arte ↔ 3D (deve casar com a transição CSS). */
export const SPIN_CROSSFADE_MS = 600;
/** Janela/distância para reconhecer toque duplo (alternar arte ↔ 3D). */
export const SPIN_DOUBLE_TAP_MS = 350;
export const SPIN_DOUBLE_TAP_MAX_DIST_PX = 48;
/** Toque "limpo": pouco movimento e curta duração (não é arrasto). */
export const SPIN_TAP_MAX_MOVE_PX = 10;
export const SPIN_TAP_MAX_DURATION_MS = 300;

export function clampSpinYaw(yaw: number): number {
  return Math.min(MAX_SPIN_YAW_RAD, Math.max(-MAX_SPIN_YAW_RAD, yaw));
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

/** Aplica um delta de arrasto (px) ao estado de rotação, com limite. */
export function applySpinDragDelta(state: LobbySpinState, dxPx: number): void {
  const deltaRad = dxPx * SPIN_YAW_PER_PX;
  state.targetYaw = clampSpinYaw(state.targetYaw + deltaRad);
  // Velocidade instantânea p/ inércia ao soltar (mesma escala da cena 3D).
  state.angularVelocity = Math.min(6, Math.max(-6, deltaRad * 26));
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
 * Deve voltar para a arte agora? Só no modo girando, sem dedo na tela e
 * após o tempo ocioso desde a última interação.
 */
export function shouldReturnToArt(args: {
  phase: LobbySpinPhase;
  isDragging: boolean;
  lastInteractionAtMs: number;
  nowMs: number;
}): boolean {
  if (args.phase !== 'spinning' || args.isDragging) return false;
  return args.nowMs - args.lastInteractionAtMs >= SPIN_IDLE_RETURN_MS;
}

/**
 * Próxima fase da máquina de estados do lobby.
 * Eventos: arrasto horizontal detectado, toque duplo, ocioso, fim do
 * crossfade de retorno e troca de herói (sempre volta para a arte do novo
 * herói, frontal).
 */
export type LobbySpinEvent =
  | 'horizontal-drag'
  | 'double-tap'
  | 'idle-timeout'
  | 'return-finished'
  | 'hero-changed';

export function nextLobbySpinPhase(
  phase: LobbySpinPhase,
  event: LobbySpinEvent
): LobbySpinPhase {
  switch (event) {
    case 'hero-changed':
      return 'art';
    case 'horizontal-drag':
      // Durante o crossfade de retorno, um novo arrasto retoma o giro.
      return 'spinning';
    case 'double-tap':
      return phase === 'art' ? 'spinning' : 'returning';
    case 'idle-timeout':
      return phase === 'spinning' ? 'returning' : phase;
    case 'return-finished':
      return phase === 'returning' ? 'art' : phase;
    default:
      return phase;
  }
}
