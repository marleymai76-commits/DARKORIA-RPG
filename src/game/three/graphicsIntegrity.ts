import * as THREE from 'three';

export type RenderPipelineMode = 'composer' | 'direct' | 'rebuilding' | 'failed';

export type GraphicsFailureCode =
  | 'WEBGL_UNSUPPORTED'
  | 'CONTEXT_LOST'
  | 'CONTEXT_RESTORE_FAILED'
  | 'SHADER_OR_FBO_ERROR'
  | 'NAN_CAMERA_OR_SCENE'
  | 'ZERO_VIEWPORT'
  | 'BLACK_FRAME_DETECTED'
  | 'RAF_STALLED'
  | 'RENDER_EXCEPTION'
  | 'ASSET_LOAD_ERROR';

export interface GraphicsDiagnosticEvent {
  ts: number;
  code: GraphicsFailureCode;
  message: string;
  recovered: boolean;
}

export interface GraphicsDiagnosticsSnapshot {
  healthy: boolean;
  mode: RenderPipelineMode;
  contextLost: boolean;
  recoveryAttempts: number;
  consecutiveErrors: number;
  lastErrorCode: GraphicsFailureCode | null;
  lastErrorMessage: string | null;
  lastRecoveryAction: string | null;
  failedAssets: string[];
  history: GraphicsDiagnosticEvent[];
}

export function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Exponential smoothing immune to NaN/Infinity poisoning:
 * if either current, target, dt, or resulting output is non-finite, snaps safely to target/fallback.
 */
export function safeDamp(
  current: number,
  target: number,
  lambda: number,
  dt: number,
  fallback = 0
): number {
  const safeTarget = Number.isFinite(target) ? target : fallback;
  if (!Number.isFinite(dt) || dt <= 0) {
    return Number.isFinite(current) ? current : safeTarget;
  }
  const safeCurrent = Number.isFinite(current) ? current : safeTarget;
  const safeLambda = Number.isFinite(lambda) ? Math.max(0, lambda) : 10;
  const clampedDt = Math.min(0.1, dt);
  const next = THREE.MathUtils.damp(safeCurrent, safeTarget, safeLambda, clampedDt);
  return Number.isFinite(next) ? next : safeTarget;
}

export function isMatrix4Finite(mat: THREE.Matrix4): boolean {
  const e = mat.elements;
  for (let i = 0; i < 16; i++) {
    if (!Number.isFinite(e[i])) {
      return false;
    }
  }
  return true;
}

export function isVector3Finite(v: THREE.Vector3): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

/**
 * Sanitizes an Object3D transform against NaN/Infinity or zero/negative scale
 * so a single malformed entity coordinate never poisons HalfFloat HDR Bloom.
 */
export function sanitizeObject3DTransforms(
  obj: THREE.Object3D,
  fallbackX = 0,
  fallbackY = 0,
  fallbackZ = 0
): boolean {
  let fixed = false;
  if (!Number.isFinite(obj.position.x)) {
    obj.position.x = fallbackX;
    fixed = true;
  }
  if (!Number.isFinite(obj.position.y)) {
    obj.position.y = fallbackY;
    fixed = true;
  }
  if (!Number.isFinite(obj.position.z)) {
    obj.position.z = fallbackZ;
    fixed = true;
  }
  if (!Number.isFinite(obj.scale.x) || obj.scale.x <= 0) {
    obj.scale.x = 1;
    fixed = true;
  }
  if (!Number.isFinite(obj.scale.y) || obj.scale.y <= 0) {
    obj.scale.y = 1;
    fixed = true;
  }
  if (!Number.isFinite(obj.scale.z) || obj.scale.z <= 0) {
    obj.scale.z = 1;
    fixed = true;
  }
  if (
    !Number.isFinite(obj.quaternion.x) ||
    !Number.isFinite(obj.quaternion.y) ||
    !Number.isFinite(obj.quaternion.z) ||
    !Number.isFinite(obj.quaternion.w)
  ) {
    obj.quaternion.identity();
    fixed = true;
  }
  return fixed;
}

export function checkActiveFramebufferComplete(
  gl: WebGLRenderingContext | WebGL2RenderingContext
): { complete: boolean; status: number } {
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  return {
    complete: status === gl.FRAMEBUFFER_COMPLETE,
    status,
  };
}

const _probePixel = new Uint8Array(4);

/**
 * Lightweight 5-point sparse pixel probe on the active framebuffer to detect
 * completely black silent WebGL frames (e.g. broken HDR bloom mip / shader NaN).
 * Returns false only when all 5 sparse points across the viewport read pure #000000.
 */
export function verifyFramebufferNotPureBlack(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  drawingWidth: number,
  drawingHeight: number
): boolean {
  if (
    drawingWidth < 4 ||
    drawingHeight < 4 ||
    typeof gl.readPixels !== 'function'
  ) {
    return true;
  }
  try {
    const samplePts: Array<[number, number]> = [
      [Math.floor(drawingWidth * 0.5), Math.floor(drawingHeight * 0.5)],
      [Math.floor(drawingWidth * 0.25), Math.floor(drawingHeight * 0.25)],
      [Math.floor(drawingWidth * 0.75), Math.floor(drawingHeight * 0.25)],
      [Math.floor(drawingWidth * 0.25), Math.floor(drawingHeight * 0.75)],
      [Math.floor(drawingWidth * 0.75), Math.floor(drawingHeight * 0.75)],
    ];
    for (let i = 0; i < samplePts.length; i++) {
      _probePixel.fill(0);
      gl.readPixels(
        samplePts[i][0],
        samplePts[i][1],
        1,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        _probePixel
      );
      if (_probePixel[0] > 0 || _probePixel[1] > 0 || _probePixel[2] > 0) {
        return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

export type GraphicsRecoveryDirective =
  | 'fallback_direct'
  | 'rebuild_scene'
  | 'unrecoverable';

/** Intervalo da sonda de quadro preto: rápido o bastante para a tela se
 * recuperar sozinha em menos de meio segundo, sem ler pixels todo quadro. */
export const BLACK_FRAME_PROBE_INTERVAL_SEC = 0.35;
/** Espera mínima entre reconstruções completas por quadro preto, para uma
 * pedra tampando a câmera não virar um ciclo de reconstrução sem fim. */
export const BLACK_FRAME_REBUILD_COOLDOWN_MS = 4000;

export type BlackFrameRecoveryAction =
  | 'downgrade_direct'
  | 'emergency_reset'
  | 'rebuild_scene'
  | 'wait';

/**
 * Escalada de recuperação quando a sonda lê só pixels pretos:
 * 1) sai do composer HDR (bloom envenenado por NaN apaga a tela inteira);
 * 2) reset de emergência (fundo/névoa/luzes/câmera e VFX oculto por instantes);
 * 3) reconstrução completa da cena, com cooldown entre tentativas.
 */
export function decideBlackFrameRecovery(input: {
  usingComposer: boolean;
  emergencyResetAttempted: boolean;
  msSinceLastRebuild: number;
}): BlackFrameRecoveryAction {
  if (input.usingComposer) return 'downgrade_direct';
  if (!input.emergencyResetAttempted) return 'emergency_reset';
  if (input.msSinceLastRebuild >= BLACK_FRAME_REBUILD_COOLDOWN_MS) {
    return 'rebuild_scene';
  }
  return 'wait';
}

export type GraphicsDiagnosticsListener = (snapshot: GraphicsDiagnosticsSnapshot) => void;

export class GraphicsIntegrityMonitor {
  private healthy = true;
  private mode: RenderPipelineMode = 'direct';
  private contextLost = false;
  private recoveryAttempts = 0;
  private consecutiveErrors = 0;
  private lastErrorCode: GraphicsFailureCode | null = null;
  private lastErrorMessage: string | null = null;
  private lastRecoveryAction: string | null = null;
  private readonly failedAssets = new Set<string>();
  private readonly history: GraphicsDiagnosticEvent[] = [];
  private readonly listeners = new Set<GraphicsDiagnosticsListener>();
  private readonly maxRecoveryAttempts: number;

  constructor(maxRecoveryAttempts = 3) {
    this.maxRecoveryAttempts = Math.max(1, maxRecoveryAttempts);
  }

  public getMode(): RenderPipelineMode {
    return this.mode;
  }

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public subscribe(listener: GraphicsDiagnosticsListener): () => void {
    this.listeners.add(listener);
    try {
      listener(this.getSnapshot());
    } catch {
      // Isolate subscriber errors
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    if (this.listeners.size === 0) return;
    const snap = this.getSnapshot();
    this.listeners.forEach((listener) => {
      try {
        listener(snap);
      } catch {
        // Isolate subscriber errors
      }
    });
  }

  private pushEvent(code: GraphicsFailureCode, message: string, recovered: boolean): void {
    this.history.push({
      ts: Date.now(),
      code,
      message,
      recovered,
    });
    if (this.history.length > 25) {
      this.history.splice(0, this.history.length - 25);
    }
  }

  public setMode(mode: RenderPipelineMode, action?: string): void {
    this.mode = mode;
    if (mode !== 'failed') {
      this.healthy = !this.contextLost;
    }
    if (action) {
      this.lastRecoveryAction = action;
    }
    this.emit();
  }

  public markContextLost(reason = 'Contexto WebGL perdido pelo sistema gráfico.'): void {
    this.contextLost = true;
    this.healthy = false;
    this.lastErrorCode = 'CONTEXT_LOST';
    this.lastErrorMessage = reason;
    this.lastRecoveryAction = 'Aguardando restauração do contexto WebGL';
    this.pushEvent('CONTEXT_LOST', reason, false);
    this.emit();
  }

  public markContextRestored(action = 'Contexto WebGL restaurado e cena reconstruída'): void {
    this.contextLost = false;
    this.consecutiveErrors = 0;
    this.healthy = true;
    this.lastRecoveryAction = action;
    this.pushEvent('CONTEXT_LOST', action, true);
    this.emit();
  }

  public reportRecoveredAnomaly(
    code: GraphicsFailureCode,
    message: string,
    action: string
  ): void {
    this.lastErrorCode = code;
    this.lastErrorMessage = message;
    this.lastRecoveryAction = action;
    this.consecutiveErrors = 0;
    this.healthy = !this.contextLost && this.mode !== 'failed';
    this.pushEvent(code, message, true);
    this.emit();
  }

  public reportAssetWarning(assetKey: string, reason: string): void {
    if (this.failedAssets.size < 32) {
      this.failedAssets.add(assetKey);
    }
    this.lastErrorCode = 'ASSET_LOAD_ERROR';
    this.lastErrorMessage = `${assetKey}: ${reason}`;
    this.pushEvent('ASSET_LOAD_ERROR', `${assetKey}: ${reason}`, true);
    this.emit();
  }

  public clearAssetWarning(assetKey: string): void {
    if (this.failedAssets.delete(assetKey)) {
      this.emit();
    }
  }

  public reportRenderFailure(
    code: GraphicsFailureCode,
    message: string
  ): GraphicsRecoveryDirective {
    this.consecutiveErrors += 1;
    this.lastErrorCode = code;
    this.lastErrorMessage = message;
    this.pushEvent(code, message, false);

    let directive: GraphicsRecoveryDirective;
    if (code === 'WEBGL_UNSUPPORTED') {
      directive = 'unrecoverable';
      this.mode = 'failed';
      this.healthy = false;
      this.lastRecoveryAction = 'WebGL indisponível neste dispositivo';
    } else if (this.mode === 'composer' && this.consecutiveErrors === 1) {
      directive = 'fallback_direct';
      this.mode = 'direct';
      this.lastRecoveryAction = 'Renderização direta ativada sem pós-processamento HDR';
    } else if (this.recoveryAttempts < this.maxRecoveryAttempts) {
      directive = 'rebuild_scene';
      this.mode = 'rebuilding';
      this.healthy = false;
      this.lastRecoveryAction = 'Reconstruindo cena e recursos gráficos 3D';
    } else {
      directive = 'unrecoverable';
      this.mode = 'failed';
      this.healthy = false;
      this.lastRecoveryAction = 'Falha persistente após tentativas de recuperação';
    }

    this.emit();
    return directive;
  }

  public recordRecoveryAttempt(): void {
    this.recoveryAttempts += 1;
    this.mode = 'rebuilding';
    this.emit();
  }

  public recordRecoverySuccess(mode: RenderPipelineMode, action: string): void {
    this.consecutiveErrors = 0;
    this.contextLost = false;
    this.mode = mode;
    this.healthy = mode !== 'failed';
    this.lastRecoveryAction = action;
    this.emit();
  }

  public resetConsecutiveErrors(): void {
    if (this.consecutiveErrors > 0) {
      this.consecutiveErrors = 0;
      this.healthy = !this.contextLost && this.mode !== 'failed';
      this.emit();
    }
  }

  public markUnrecoverable(code: GraphicsFailureCode, message: string): void {
    this.mode = 'failed';
    this.healthy = false;
    this.lastErrorCode = code;
    this.lastErrorMessage = message;
    this.lastRecoveryAction = 'Intervenção do jogador necessária';
    this.pushEvent(code, message, false);
    this.emit();
  }

  public resetAllForManualRetry(): void {
    this.recoveryAttempts = 0;
    this.consecutiveErrors = 0;
    this.contextLost = false;
    this.healthy = true;
    this.mode = 'rebuilding';
    this.lastRecoveryAction = 'Reinicialização manual solicitada';
    this.emit();
  }

  public getSnapshot(): GraphicsDiagnosticsSnapshot {
    return {
      healthy: this.healthy,
      mode: this.mode,
      contextLost: this.contextLost,
      recoveryAttempts: this.recoveryAttempts,
      consecutiveErrors: this.consecutiveErrors,
      lastErrorCode: this.lastErrorCode,
      lastErrorMessage: this.lastErrorMessage,
      lastRecoveryAction: this.lastRecoveryAction,
      failedAssets: Array.from(this.failedAssets),
      history: this.history.slice(),
    };
  }
}
