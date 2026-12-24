import React, { useRef, useState } from 'react';

interface VirtualJoystickProps {
  mode: 'dynamic' | 'fixed';
  onVectorChange: (x: number, y: number) => void;
  side?: 'left' | 'right';
  sensitivity?: number;
  opacity?: number;
  scale?: number;
}

const MAX_RADIUS = 42;
const RING_SIZE = 100;
/** Folga mínima entre a borda do anel e a borda da tela/zona. */
const EDGE_MARGIN = 12;

/**
 * Mantém o centro do joystick dentro da área segura: o anel inteiro
 * (raio × escala + margem) nunca fica cortado na borda da tela,
 * mesmo no modo dinâmico com o toque encostado na lateral.
 */
export function clampJoystickOrigin(
  origin: { x: number; y: number },
  zone: { width: number; height: number },
  scale: number
): { x: number; y: number } {
  const half = (RING_SIZE / 2) * scale + EDGE_MARGIN;
  const clampAxis = (value: number, size: number) =>
    size <= half * 2 ? size / 2 : Math.max(half, Math.min(size - half, value));
  return {
    x: clampAxis(origin.x, zone.width),
    y: clampAxis(origin.y, zone.height),
  };
}

export function VirtualJoystick({
  mode,
  onVectorChange,
  side = 'left',
  sensitivity = 1,
  opacity = 0.92,
  scale = 1,
}: VirtualJoystickProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef({ x: 96, y: 0 });
  const [active, setActive] = useState(false);
  const [pegged, setPegged] = useState(false);
  const [origin, setOrigin] = useState({ x: 96, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const clampedSensitivity = Math.max(0.6, Math.min(1.6, sensitivity));
  const clampedOpacity = Math.max(0.45, Math.min(1, opacity));
  const clampedScale = Math.max(0.75, Math.min(1.25, scale));

  const updateFromClient = (clientX: number, clientY: number, base: { x: number; y: number }) => {
    const dx = clientX - base.x;
    const dy = clientY - base.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0.5 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0.5 ? Math.sin(angle) * clamped : 0;

    setKnob({ x: kx, y: ky });
    setPegged(dist >= MAX_RADIUS - 1);
    const mag = dist > 4 ? Math.min(1, (clamped / MAX_RADIUS) * clampedSensitivity) : 0;
    const normX = mag > 0 ? Math.cos(angle) * mag : 0;
    const normY = mag > 0 ? Math.sin(angle) * mag : 0;
    onVectorChange(normX, normY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    const rect = zoneRef.current?.getBoundingClientRect();
    if (!rect) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    const fixedBaseX = side === 'right' ? rect.right - 80 : rect.left + 80;
    const fixedBaseY = rect.bottom - 72;
    const base =
      mode === 'fixed'
        ? { x: fixedBaseX, y: fixedBaseY }
        : { x: e.clientX, y: e.clientY };

    const localOrigin = clampJoystickOrigin(
      { x: base.x - rect.left, y: base.y - rect.top },
      { width: rect.width, height: rect.height },
      clampedScale
    );
    originRef.current = localOrigin;
    setOrigin(localOrigin);
    setActive(true);
    updateFromClient(e.clientX, e.clientY, {
      x: rect.left + localOrigin.x,
      y: rect.top + localOrigin.y,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const rect = zoneRef.current?.getBoundingClientRect();
    if (!rect) return;
    const base = { x: rect.left + originRef.current.x, y: rect.top + originRef.current.y };
    updateFromClient(e.clientX, e.clientY, base);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setActive(false);
    setPegged(false);
    setKnob({ x: 0, y: 0 });
    onVectorChange(0, 0);
  };

  const baseIdleOpacity = active ? 1 : Math.max(0.68, clampedOpacity - 0.14);

  return (
    <div
      ref={zoneRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onLostPointerCapture={handlePointerUpOrCancel}
      className={`game-surface touch-none select-none overflow-visible fixed bottom-0 w-1/2 h-[54%] z-40 ${
        side === 'right' ? 'right-0' : 'left-0'
      }`}
      style={{
        paddingBottom: 'calc(36px + env(safe-area-inset-bottom, 0px))',
      }}
      aria-label="Controle direcional virtual"
    >
      {/* Visual joystick ring — high-contrast dark fill + crisp gold border, never clipped */}
      <div
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-150"
        style={{
          width: RING_SIZE,
          height: RING_SIZE,
          left: active
            ? origin.x
            : side === 'right'
              ? 'calc(100% - (80px + env(safe-area-inset-right, 0px)))'
              : 'calc(80px + env(safe-area-inset-left, 0px))',
          top: active ? origin.y : 'calc(100% - (72px + env(safe-area-inset-bottom, 0px)))',
          opacity: baseIdleOpacity,
          transform: `translate(-50%, -50%) scale(${clampedScale})`,
          background: active
            ? 'rgba(10, 8, 16, 0.78)'
            : 'rgba(10, 8, 16, 0.58)',
          boxShadow: active
            ? pegged
              ? '0 4px 14px rgba(0, 0, 0, 0.9), 0 0 22px rgba(251, 191, 36, 0.45), inset 0 2px 10px rgba(0, 0, 0, 0.75)'
              : '0 4px 14px rgba(0, 0, 0, 0.88), 0 0 16px rgba(212, 175, 55, 0.3), inset 0 2px 10px rgba(0, 0, 0, 0.72)'
            : '0 4px 12px rgba(0, 0, 0, 0.85), inset 0 2px 8px rgba(0, 0, 0, 0.65)',
          border: active
            ? pegged
              ? '2px solid rgba(253, 224, 71, 0.95)'
              : '2px solid rgba(212, 175, 55, 0.88)'
            : '1.5px solid rgba(212, 175, 55, 0.65)',
        }}
      >
        {/* Ornate compass ticks & inner groove */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke={active ? 'rgba(251, 191, 36, 0.28)' : 'rgba(192, 132, 252, 0.2)'}
            strokeWidth="1"
            strokeDasharray="4 6"
          />
          {/* Cardinal gold chevrons */}
          <path
            d="M50 5 L53 11 L47 11 Z M50 95 L53 89 L47 89 Z M5 50 L11 53 L11 47 Z M95 50 L89 53 L89 47 Z"
            fill={active ? 'rgba(253, 224, 71, 0.85)' : 'rgba(217, 119, 6, 0.45)'}
          />
        </svg>

        {/* Faceted arcane medallion thumb knob */}
        <div
          className="absolute left-1/2 top-1/2 rounded-full flex items-center justify-center"
          style={{
            width: 44,
            height: 44,
            border: active
              ? '2px solid rgba(253, 224, 71, 0.95)'
              : '2px solid rgba(245, 158, 11, 0.75)',
            background: active
              ? 'radial-gradient(circle at 34% 28%, #FEF08A 0%, #F59E0B 34%, #9333EA 74%, #1A0E2E 100%)'
              : 'radial-gradient(circle at 34% 28%, #FDE68A 0%, #D97706 38%, #6B21A8 76%, #140B24 100%)',
            boxShadow: active
              ? '0 0 16px rgba(245, 158, 11, 0.55), inset 0 2px 4px rgba(255, 255, 255, 0.45)'
              : '0 4px 12px rgba(0, 0, 0, 0.65), inset 0 2px 3px rgba(255, 255, 255, 0.3)',
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          }}
        >
          <div
            className="w-4 h-4 rounded-full border border-amber-200/70"
            style={{
              background:
                'radial-gradient(circle at 35% 35%, rgba(255,255,255,0.85), rgba(245,158,11,0.25) 70%, transparent 100%)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
