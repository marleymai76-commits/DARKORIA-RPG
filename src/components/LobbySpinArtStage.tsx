import { memo, useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Palette, Rotate3d, Sparkles } from 'lucide-react';
import type { GameSettings, HeroId } from '../types/game';
import { HomeLobbyArt } from './HomeLobbyArt';
import {
  applyAngleDragDelta,
  isCleanTap,
  isDoubleTap,
  isHorizontalSpinDrag,
  isNearFrontal,
  signedFrontalDistance,
  shouldReturnToFrontal,
  SPIN_IDLE_RETURN_MS,
  SPIN_PX_PER_ANGLE,
  SPIN_RETURN_BUTTON_THRESHOLD,
  SPIN_SNAP_TO_FRONTAL,
  stepAngleInertia,
  stepReturnToFrontal,
  type TapSample,
} from './lobbySpinGesture';

/**
 * Palco do lobby: arte pintada + gesto de girar, isolado do MainMenu.
 *
 * Performance (relato de travamento no Android, 2026-12-24): o estado do
 * ângulo vive AQUI, não no MainMenu — cada pointermove re-renderiza só
 * este componente pequeno, e não o menu inteiro (HUD, botões, listas).
 * Além disso os deslocamentos do dedo são coalescidos num único
 * requestAnimationFrame por quadro, e o timer de retorno ocioso só é
 * reagendado ao soltar (não a cada movimento).
 */
export const LobbySpinArtStage = memo(function LobbySpinArtStage({
  heroId,
  heroName,
  performanceMode,
  skinFilter,
  skinAccentColor,
  skinName,
  onOpenSkinShowcase,
}: {
  heroId: HeroId;
  heroName: string;
  performanceMode: GameSettings['performanceMode'];
  skinFilter?: string;
  skinAccentColor?: string;
  skinName?: string;
  /** Abre o destaque pintado da skin aplicada, sem sair do lobby. */
  onOpenSkinShowcase?: () => void;
}) {
  const [anglePosition, setAnglePosition] = useState(0);
  const [hasSpunHero, setHasSpunHero] = useState(false);
  const [preloadAngles, setPreloadAngles] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const anglePositionRef = useRef(0);
  const angleVelocityRef = useRef(0);
  const spinDraggingRef = useRef(false);
  const spinAnimRef = useRef<number | null>(null);
  const spinGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastAtMs: number;
    startedAt: number;
    movedPx: number;
    active: boolean;
  } | null>(null);
  const lastTapRef = useRef<TapSample | null>(null);
  const lastSpinInteractRef = useRef(0);
  const spinIdleTimerRef = useRef<number | null>(null);
  // Deslocamento acumulado aguardando o próximo quadro (coalescing).
  const pendingDxRef = useRef(0);
  const pendingVelocityRef = useRef(0);
  const dragFrameRef = useRef<number | null>(null);

  const setAngle = (position: number) => {
    anglePositionRef.current = position;
    setAnglePosition(position);
  };

  const stopSpinAnim = () => {
    if (spinAnimRef.current !== null) {
      cancelAnimationFrame(spinAnimRef.current);
      spinAnimRef.current = null;
    }
  };

  const clearSpinIdleTimer = () => {
    if (spinIdleTimerRef.current !== null) {
      window.clearTimeout(spinIdleTimerRef.current);
      spinIdleTimerRef.current = null;
    }
  };

  const flushPendingDrag = () => {
    dragFrameRef.current = null;
    const dx = pendingDxRef.current;
    pendingDxRef.current = 0;
    if (dx !== 0) {
      setAngle(applyAngleDragDelta(anglePositionRef.current, dx));
      angleVelocityRef.current = pendingVelocityRef.current;
    }
  };

  const queueDragDelta = (dxPx: number, velocityPerSec: number) => {
    pendingDxRef.current += dxPx;
    pendingVelocityRef.current = velocityPerSec;
    if (dragFrameRef.current === null) {
      dragFrameRef.current = requestAnimationFrame(flushPendingDrag);
    }
  };

  const cancelPendingDrag = () => {
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = null;
    }
    pendingDxRef.current = 0;
  };

  const returnToFrontal = () => {
    clearSpinIdleTimer();
    stopSpinAnim();
    cancelPendingDrag();
    angleVelocityRef.current = 0;
    let lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const step = stepReturnToFrontal(anglePositionRef.current, dt);
      setAngle(step.position);
      spinAnimRef.current = step.done ? null : requestAnimationFrame(tick);
    };
    spinAnimRef.current = requestAnimationFrame(tick);
  };

  const scheduleSpinIdleReturn = () => {
    clearSpinIdleTimer();
    const elapsed = Date.now() - lastSpinInteractRef.current;
    const delay = Math.max(300, SPIN_IDLE_RETURN_MS - elapsed);
    spinIdleTimerRef.current = window.setTimeout(() => {
      spinIdleTimerRef.current = null;
      if (
        shouldReturnToFrontal({
          anglePosition: anglePositionRef.current,
          isDragging: spinDraggingRef.current,
          lastInteractionAtMs: lastSpinInteractRef.current,
          nowMs: Date.now(),
        })
      ) {
        returnToFrontal();
      } else if (!isNearFrontal(anglePositionRef.current)) {
        scheduleSpinIdleReturn();
      }
    }, delay);
  };

  const noteSpinInteract = () => {
    lastSpinInteractRef.current = Date.now();
    scheduleSpinIdleReturn();
  };

  const startAngleInertia = () => {
    stopSpinAnim();
    let lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const step = stepAngleInertia(
        anglePositionRef.current,
        angleVelocityRef.current,
        dt
      );
      angleVelocityRef.current = step.velocityPerSec;
      setAngle(step.position);
      if (step.moving && !spinDraggingRef.current) {
        spinAnimRef.current = requestAnimationFrame(tick);
      } else {
        spinAnimRef.current = null;
        if (isNearFrontal(anglePositionRef.current, SPIN_SNAP_TO_FRONTAL)) {
          returnToFrontal();
        } else {
          noteSpinInteract();
        }
      }
    };
    spinAnimRef.current = requestAnimationFrame(tick);
  };

  const beginAngleDrag = (initialDragPx: number) => {
    stopSpinAnim();
    clearSpinIdleTimer();
    setHasSpunHero(true);
    setPreloadAngles(true);
    spinDraggingRef.current = true;
    setIsDragging(true);
    angleVelocityRef.current = 0;
    if (initialDragPx !== 0) {
      queueDragDelta(initialDragPx, 0);
    }
    lastSpinInteractRef.current = Date.now();
  };

  // Trocar de herói volta para a arte frontal do novo herói.
  useEffect(() => {
    stopSpinAnim();
    clearSpinIdleTimer();
    cancelPendingDrag();
    spinGestureRef.current = null;
    spinDraggingRef.current = false;
    setIsDragging(false);
    // Não herdar a pré-carga acelerada do herói anterior: ela competia
    // com a frontal do novo herói e travava a seleção.
    setPreloadAngles(false);
    angleVelocityRef.current = 0;
    lastTapRef.current = null;
    setAngle(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroId]);

  useEffect(
    () => () => {
      stopSpinAnim();
      clearSpinIdleTimer();
      cancelPendingDrag();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const handleSpinPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (spinGestureRef.current) return;
    stopSpinAnim();
    spinGestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastAtMs: Date.now(),
      startedAt: Date.now(),
      movedPx: 0,
      active: !isNearFrontal(anglePositionRef.current),
    };
    if (spinGestureRef.current.active) {
      spinDraggingRef.current = true;
      setIsDragging(true);
      angleVelocityRef.current = 0;
      setPreloadAngles(true);
      clearSpinIdleTimer();
      lastSpinInteractRef.current = Date.now();
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSpinPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = spinGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    const dxTotal = e.clientX - gesture.startX;
    const dyTotal = e.clientY - gesture.startY;
    const dxStep = e.clientX - gesture.lastX;
    const now = Date.now();
    const dtSec = Math.max(1, now - gesture.lastAtMs) / 1000;
    gesture.movedPx += Math.abs(dxStep);
    gesture.lastX = e.clientX;
    gesture.lastAtMs = now;

    if (!gesture.active) {
      if (!isHorizontalSpinDrag(dxTotal, dyTotal)) return;
      gesture.active = true;
      beginAngleDrag(dxTotal);
      return;
    }
    if (dxStep !== 0) {
      // Coalescido por quadro: vários pointermove viram um render só.
      queueDragDelta(
        dxStep,
        Math.min(4, Math.max(-4, dxStep / SPIN_PX_PER_ANGLE / dtSec))
      );
      lastSpinInteractRef.current = now;
    }
  };

  const handleSpinPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = spinGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    spinGestureRef.current = null;
    const wasDragging = spinDraggingRef.current;
    spinDraggingRef.current = false;
    setIsDragging(false);
    // Aplica o deslocamento pendente antes de decidir inércia/toque.
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current);
      flushPendingDrag();
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (isCleanTap(gesture.movedPx, Date.now() - gesture.startedAt)) {
      const tap: TapSample = { atMs: Date.now(), x: e.clientX, y: e.clientY };
      if (isDoubleTap(lastTapRef.current, tap)) {
        lastTapRef.current = null;
        if (!isNearFrontal(anglePositionRef.current)) {
          returnToFrontal();
        }
        return;
      }
      lastTapRef.current = tap;
    }
    if (wasDragging && gesture.active) {
      if (Math.abs(angleVelocityRef.current) > 0.05) {
        startAngleInertia();
      } else {
        noteSpinInteract();
      }
    }
  };

  return (
    <>
      <HomeLobbyArt
        heroId={heroId}
        performanceMode={performanceMode}
        anglePosition={anglePosition}
        preloadAngles={preloadAngles}
        spinning={isDragging}
        skinFilter={skinFilter}
        skinAccentColor={skinAccentColor}
        skinName={skinName}
      />

      <div
        data-lobby-spin-zone=""
        role="button"
        aria-label={`Arraste para girar ${heroName} na arte do lobby`}
        onPointerDown={handleSpinPointerDown}
        onPointerMove={handleSpinPointerMove}
        onPointerUp={handleSpinPointerEnd}
        onPointerCancel={handleSpinPointerEnd}
        className="lobby-hero-stage absolute left-1/2 top-[15%] bottom-[24%] z-[5] w-[min(62vw,560px)] -translate-x-1/2 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      />

      {isNearFrontal(anglePosition) && !hasSpunHero && (
        <button
          type="button"
          onClick={() => {
            setHasSpunHero(true);
            setPreloadAngles(true);
            stopSpinAnim();
            angleVelocityRef.current = 2.4;
            startAngleInertia();
          }}
          className="darkoria-btn-press absolute bottom-[17.5%] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-amber-100/90 backdrop-blur-sm cursor-pointer whitespace-nowrap"
          aria-label="Girar o personagem na arte do lobby"
        >
          <Rotate3d className="h-3.5 w-3.5 text-amber-300" />
          Arraste para girar
        </button>
      )}
      {Math.abs(signedFrontalDistance(anglePosition)) > SPIN_RETURN_BUTTON_THRESHOLD && (
        <button
          type="button"
          onClick={returnToFrontal}
          className="darkoria-btn-press absolute bottom-[17.5%] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-amber-100/90 backdrop-blur-sm cursor-pointer whitespace-nowrap"
          aria-label="Voltar à arte frontal do lobby"
        >
          <ImageIcon className="h-3.5 w-3.5 text-amber-300" />
          Voltar à arte
        </button>
      )}

      {/* Skin aplicada visível no lobby principal (pedido do dono):
          placa com o nome da skin equipada, na cor dela. */}
      {skinName && (
        <div
          data-lobby-skin-plaque=""
          className="pointer-events-none absolute bottom-[17.5%] left-3 z-30 flex max-w-[46vw] items-center gap-1.5 rounded-full border bg-black/55 px-3 py-1.5 text-[11px] font-bold backdrop-blur-sm"
          style={{
            color: skinAccentColor ?? '#fde68a',
            borderColor: `${skinAccentColor ?? '#f59e0b'}66`,
          }}
        >
          <Palette className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{skinName}</span>
        </div>
      )}

      {/* Destaque da skin aplicada em arte pintada. O Palco 3D foi
          reprovado pelo dono (2026-12-28): nada de modelo blocado em
          primeiro plano no lobby. */}
      {onOpenSkinShowcase && (
        <button
          type="button"
          onClick={onOpenSkinShowcase}
          data-lobby-skin-showcase-open=""
          className="darkoria-btn-press absolute bottom-[17.5%] right-3 z-30 flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-black/55 px-3 py-1.5 text-[11px] font-bold text-amber-100 backdrop-blur-sm cursor-pointer whitespace-nowrap"
          aria-label="Ver a skin aplicada em destaque na arte pintada"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          Ver skin
        </button>
      )}
    </>
  );
});
