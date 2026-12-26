import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BLACK_FRAME_PROBE_INTERVAL_SEC,
  decideBlackFrameRecovery,
  GraphicsIntegrityMonitor,
  isMatrix4Finite,
  isVector3Finite,
  safeDamp,
  safeFinite,
} from '../game/three/graphicsIntegrity';

describe('GraphicsIntegrityMonitor & Proteções Matemáticas WebGL', () => {
  it('isola valores NaN e Infinity em safeFinite e safeDamp sem travar interpolação', () => {
    expect(safeFinite(Number.NaN, 42)).toBe(42);
    expect(safeFinite(Number.POSITIVE_INFINITY, -7)).toBe(-7);
    expect(safeFinite(12.5, 0)).toBe(12.5);

    expect(safeDamp(Number.NaN, 15, 8, 0.016, 0)).toBe(15);
    const dampedFallback = safeDamp(5, Number.NaN, 8, 0.016, 9);
    expect(Number.isFinite(dampedFallback)).toBe(true);
    expect(dampedFallback).toBeGreaterThan(5);
    expect(dampedFallback).toBeLessThan(9);
    expect(safeDamp(Number.NaN, Number.NaN, 8, 0.016, 9)).toBe(9);
    expect(safeDamp(5, 20, 8, Number.NaN, 0)).toBe(5);
    expect(safeDamp(5, 20, 8, -0.5, 0)).toBe(5);

    const smooth = safeDamp(0, 10, 10, 0.016, 0);
    expect(Number.isFinite(smooth)).toBe(true);
    expect(smooth).toBeGreaterThan(0);
    expect(smooth).toBeLessThan(10);
  });

  it('valida matrizes e vetores 3D contra coordenadas degeneradas', () => {
    const validVec = new THREE.Vector3(1, 20.5, -3);
    const badVec = new THREE.Vector3(1, Number.NaN, 3);
    expect(isVector3Finite(validVec)).toBe(true);
    expect(isVector3Finite(badVec)).toBe(false);

    const validMat = new THREE.Matrix4().identity();
    const badMat = new THREE.Matrix4().identity();
    badMat.elements[12] = Number.POSITIVE_INFINITY;
    expect(isMatrix4Finite(validMat)).toBe(true);
    expect(isMatrix4Finite(badMat)).toBe(false);
  });

  it('executa escalonamento progressivo de recuperação: composer -> direct -> rebuild (3x) -> failed -> reset manual', () => {
    const monitor = new GraphicsIntegrityMonitor(3);
    monitor.setMode('composer', 'Pipeline inicial');

    // 1º erro em modo composer rebaixa imediatamente para modo direto (sem FBO)
    const dir1 = monitor.reportRenderFailure('SHADER_OR_FBO_ERROR', 'FBO incompleto');
    expect(dir1).toBe('fallback_direct');
    expect(monitor.getMode()).toBe('direct');

    // Erros subsequentes em modo direto pedem reconstrução até atingir o limite de 3 tentativas
    for (let attempt = 1; attempt <= 3; attempt++) {
      const dir = monitor.reportRenderFailure('RENDER_EXCEPTION', `Falha ${attempt}`);
      expect(dir).toBe('rebuild_scene');
      expect(monitor.getMode()).toBe('rebuilding');
      monitor.recordRecoveryAttempt();
    }

    // Após esgotar as tentativas automáticas, expõe estado failed amigável em vez de ocultar tela preta
    const dirFinal = monitor.reportRenderFailure('RENDER_EXCEPTION', 'Falha persistente');
    expect(dirFinal).toBe('unrecoverable');
    const failedSnap = monitor.getSnapshot();
    expect(failedSnap.mode).toBe('failed');
    expect(failedSnap.healthy).toBe(false);
    expect(failedSnap.lastErrorCode).toBe('RENDER_EXCEPTION');
    expect(failedSnap.history.length).toBeGreaterThanOrEqual(5);

    // Recuperação manual solicitada pelo jogador limpa contadores e reinicia ciclo
    monitor.resetAllForManualRetry();
    expect(monitor.getMode()).toBe('rebuilding');
    monitor.recordRecoverySuccess('direct', 'Recuperado manualmente');
    expect(monitor.getSnapshot().healthy).toBe(true);
    expect(monitor.getSnapshot().consecutiveErrors).toBe(0);
  });

  it('rastreia perda/restauração de contexto WebGL e falhas individuais de assets GLB', () => {
    const monitor = new GraphicsIntegrityMonitor(3);
    monitor.markContextLost('GPU redefinida pelo Android');
    expect(monitor.isContextLost()).toBe(true);
    expect(monitor.getSnapshot().healthy).toBe(false);
    expect(monitor.getSnapshot().lastErrorCode).toBe('CONTEXT_LOST');

    monitor.reportAssetWarning('enemy_boss_drakor', 'Timeout ao baixar modelo');
    expect(monitor.getSnapshot().failedAssets).toContain('enemy_boss_drakor');

    monitor.clearAssetWarning('enemy_boss_drakor');
    expect(monitor.getSnapshot().failedAssets).not.toContain('enemy_boss_drakor');

    monitor.markContextRestored();
    expect(monitor.isContextLost()).toBe(false);
    expect(monitor.getSnapshot().healthy).toBe(true);
  });

  it('escalada anti-tela-preta: composer -> reset de emergência -> reconstrução com cooldown', () => {
    // Sonda frequente: recuperação começa em menos de meio segundo.
    expect(BLACK_FRAME_PROBE_INTERVAL_SEC).toBeLessThanOrEqual(0.5);
    expect(
      decideBlackFrameRecovery({
        usingComposer: true,
        emergencyResetAttempted: false,
        msSinceLastRebuild: 0,
      })
    ).toBe('downgrade_direct');
    expect(
      decideBlackFrameRecovery({
        usingComposer: false,
        emergencyResetAttempted: false,
        msSinceLastRebuild: 0,
      })
    ).toBe('emergency_reset');
    // Ainda preto após o reset e dentro do cooldown: espera, sem reconstruir em ciclo.
    expect(
      decideBlackFrameRecovery({
        usingComposer: false,
        emergencyResetAttempted: true,
        msSinceLastRebuild: 1000,
      })
    ).toBe('wait');
    expect(
      decideBlackFrameRecovery({
        usingComposer: false,
        emergencyResetAttempted: true,
        msSinceLastRebuild: 60_000,
      })
    ).toBe('rebuild_scene');
  });

  it('garante proteção GLSL contra NaN de Fresnel/Normalização no shader de água (anti-veneno de Bloom HDR)', () => {
    const materialsSrc = readFileSync(
      resolve(process.cwd(), 'src/game/three/materials.ts'),
      'utf8'
    );
    expect(materialsSrc).toContain('float viewLen = length(viewDelta);');
    expect(materialsSrc).toContain('viewLen > 0.0001');
    expect(materialsSrc).toContain('pow(max(0.0001, 1.0 - clamp(abs(viewDirW.y), 0.0, 0.9999)), 2.6)');
  });
});
