import { useEffect, useRef } from 'react';
import { DRAGON_EGG_MAP } from '../data/dragons';
import { DragonId } from '../types/game';

interface EggPedestalCanvasProps {
  dragonId: DragonId;
  progressPct: number; // 0..100
  isIncubating: boolean;
  locked?: boolean;
  hatched?: boolean;
  interactive?: boolean;
  pulseNonce?: number;
  className?: string;
  onInteract?: () => void;
}

interface ElementalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  phase: number;
}

interface RippleWave {
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface CrackSegment {
  points: Array<[number, number]>; // normalized -1..1 in egg local coords
  minPct: number;
}

const EGG_CRACKS: CrackSegment[] = [
  {
    minPct: 22,
    points: [
      [-0.08, -0.32],
      [0.05, -0.14],
      [-0.04, 0.04],
      [0.07, 0.16],
    ],
  },
  {
    minPct: 45,
    points: [
      [0.05, -0.14],
      [0.24, -0.22],
      [0.36, -0.08],
    ],
  },
  {
    minPct: 45,
    points: [
      [-0.04, 0.04],
      [-0.25, 0.12],
      [-0.38, 0.02],
    ],
  },
  {
    minPct: 72,
    points: [
      [0.07, 0.16],
      [-0.06, 0.36],
      [0.14, 0.48],
    ],
  },
  {
    minPct: 72,
    points: [
      [-0.08, -0.32],
      [-0.22, -0.46],
      [-0.05, -0.58],
    ],
  },
  {
    minPct: 90,
    points: [
      [0.24, -0.22],
      [0.42, 0.12],
      [0.28, 0.34],
    ],
  },
];

function drawEggPath(ctx: CanvasRenderingContext2D, rx: number, ry: number) {
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.bezierCurveTo(rx * 0.85, -ry * 0.92, rx * 1.12, -ry * 0.05, rx * 0.96, ry * 0.46);
  ctx.bezierCurveTo(rx * 0.84, ry * 0.88, rx * 0.42, ry, 0, ry);
  ctx.bezierCurveTo(-rx * 0.42, ry, -rx * 0.84, ry * 0.88, -rx * 0.96, ry * 0.46);
  ctx.bezierCurveTo(-rx * 1.12, -ry * 0.05, -rx * 0.85, -ry * 0.92, 0, -ry);
  ctx.closePath();
}

export function EggPedestalCanvas({
  dragonId,
  progressPct,
  isIncubating,
  locked = false,
  hatched = false,
  interactive = true,
  pulseNonce = 0,
  className = 'w-full h-56',
  onInteract,
}: EggPedestalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ripplesRef = useRef<RippleWave[]>([]);
  const heartbeatBoostRef = useRef(0);

  useEffect(() => {
    if (pulseNonce > 0) {
      ripplesRef.current.push({ radius: 18, maxRadius: 120, alpha: 0.95 });
      heartbeatBoostRef.current = 1;
    }
  }, [pulseNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const def = DRAGON_EGG_MAP[dragonId];
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isMobileViewport =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 920);
    const maxDpr = isMobileViewport ? 1.5 : 2;
    let width = 320;
    let height = 224;
    let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(180, Math.round(rect.width));
      height = Math.max(160, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const particles: ElementalParticle[] = [];
    const spawnParticle = (initial = false) => {
      const cx = width * 0.5;
      const cy = height * 0.48;
      const spreadX = Math.min(width * 0.34, 92);
      const maxLife = 1.4 + Math.random() * 1.9;
      particles.push({
        x: cx + (Math.random() - 0.5) * spreadX * 1.6,
        y: initial ? cy + (Math.random() - 0.5) * height * 0.6 : cy + 36 + Math.random() * 28,
        vx: (Math.random() - 0.5) * 14,
        vy: -(16 + Math.random() * 26) * (0.7 + progressPct / 160),
        size: 1.5 + Math.random() * 2.8,
        alpha: 0.4 + Math.random() * 0.55,
        life: initial ? Math.random() * maxLife : 0,
        maxLife,
        phase: Math.random() * Math.PI * 2,
      });
    };

    const targetCount = locked ? 10 : Math.round(16 + (progressPct / 100) * 26);
    for (let i = 0; i < targetCount; i++) {
      spawnParticle(true);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const renderFrame = (ts: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        lastTs = ts;
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const t = ts * 0.001;

      if (heartbeatBoostRef.current > 0) {
        heartbeatBoostRef.current = Math.max(0, heartbeatBoostRef.current - dt * 1.9);
      }

      const cx = width * 0.5;
      const pedestalY = height * 0.77;
      const eggCenterY = height * 0.44;
      const eggRx = Math.min(width, height) * 0.19;
      const eggRy = eggRx * 1.32;

      // Clear background with deep obsidian vignette
      ctx.clearRect(0, 0, width, height);
      const bgGrad = ctx.createRadialGradient(
        cx,
        eggCenterY,
        12,
        cx,
        height * 0.52,
        Math.max(width, height) * 0.72
      );
      const glowStrength = locked ? 0.14 : hatched ? 0.42 : 0.22 + (progressPct / 100) * 0.34;
      bgGrad.addColorStop(0, `${def.primaryColor}${Math.round(glowStrength * 255).toString(16).padStart(2, '0')}`);
      bgGrad.addColorStop(0.52, '#120D1F');
      bgGrad.addColorStop(1, '#07050C');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Runic floor circle beneath pedestal
      ctx.save();
      ctx.translate(cx, pedestalY + 8);
      ctx.scale(1, 0.34);
      const ringRadius = Math.min(width * 0.34, 96);
      ctx.rotate(reducedMotion ? 0 : t * (isIncubating ? 0.55 : 0.2));
      ctx.strokeStyle = locked ? 'rgba(148,163,184,0.22)' : `${def.glowColor}88`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Runic ticks around outer circle
      const tickCount = 12;
      for (let i = 0; i < tickCount; i++) {
        const ang = (i / tickCount) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (ringRadius - 9), Math.sin(ang) * (ringRadius - 9));
        ctx.lineTo(Math.cos(ang) * (ringRadius + 4), Math.sin(ang) * (ringRadius + 4));
        ctx.stroke();
      }
      ctx.restore();

      // Pedestal stone tiers
      const pedW = Math.min(width * 0.46, 138);
      const pedGrad = ctx.createLinearGradient(cx - pedW * 0.5, pedestalY - 14, cx + pedW * 0.5, pedestalY + 26);
      pedGrad.addColorStop(0, '#1B162A');
      pedGrad.addColorStop(0.5, '#2A213F');
      pedGrad.addColorStop(1, '#120E1E');

      // Base slab
      ctx.fillStyle = pedGrad;
      ctx.beginPath();
      ctx.ellipse(cx, pedestalY + 12, pedW * 0.56, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = locked ? 'rgba(148,163,184,0.2)' : `${def.primaryColor}66`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Upper altar cradle
      ctx.fillStyle = '#181326';
      ctx.beginPath();
      ctx.ellipse(cx, pedestalY - 2, pedW * 0.4, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = locked ? 'rgba(148,163,184,0.25)' : `${def.glowColor}99`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Elemental beacon beam when incubating or ready
      if (!locked && (isIncubating || progressPct >= 100 || hatched)) {
        const beamAlpha = 0.08 + (progressPct / 100) * 0.16 + heartbeatBoostRef.current * 0.18;
        const beamGrad = ctx.createLinearGradient(cx, pedestalY - 4, cx, eggCenterY - eggRy * 1.4);
        beamGrad.addColorStop(0, `${def.glowColor}${Math.round(beamAlpha * 255).toString(16).padStart(2, '0')}`);
        beamGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(cx - pedW * 0.34, pedestalY - 2);
        ctx.lineTo(cx + pedW * 0.34, pedestalY - 2);
        ctx.lineTo(cx + pedW * 0.52, eggCenterY - eggRy * 1.35);
        ctx.lineTo(cx - pedW * 0.52, eggCenterY - eggRy * 1.35);
        ctx.closePath();
        ctx.fill();
      }

      // Compute heartbeat & levitation wobble
      const beatCycle = (t * (1.1 + progressPct * 0.008)) % 1;
      const doubleBeat =
        beatCycle < 0.12
          ? Math.sin((beatCycle / 0.12) * Math.PI)
          : beatCycle > 0.2 && beatCycle < 0.32
            ? Math.sin(((beatCycle - 0.2) / 0.12) * Math.PI) * 0.72
            : 0;
      const activeBeat = locked || hatched ? 0 : (isIncubating ? doubleBeat : doubleBeat * 0.35);
      const totalPulse = Math.min(1.4, activeBeat + heartbeatBoostRef.current);

      const floatY = reducedMotion
        ? 0
        : Math.sin(t * 2.1) * (locked ? 2 : 5.5) - totalPulse * 3.5;
      const wobbleRad =
        reducedMotion || locked || hatched
          ? 0
          : Math.sin(t * (4 + progressPct * 0.06)) *
            (progressPct >= 50 ? 0.045 : 0.018) *
            (isIncubating ? 1.35 : 0.5) +
            heartbeatBoostRef.current * Math.sin(t * 28) * 0.07;

      const scalePulse = 1 + totalPulse * 0.042;

      // Ground contact shadow under egg
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, pedestalY - 3, eggRx * 0.72, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Draw Egg (or Awakened Halo Emblem if already hatched)
      ctx.save();
      ctx.translate(cx, eggCenterY + floatY);
      ctx.rotate(wobbleRad);
      ctx.scale(scalePulse, scalePulse);

      // Outer elemental halo
      const haloR = eggRy * (1.28 + totalPulse * 0.2);
      const haloGrad = ctx.createRadialGradient(0, 0, eggRx * 0.25, 0, 0, haloR);
      haloGrad.addColorStop(
        0,
        locked ? 'rgba(148,163,184,0.18)' : `${def.glowColor}${hatched ? '88' : '66'}`
      );
      haloGrad.addColorStop(0.6, locked ? 'rgba(30,27,48,0.08)' : `${def.primaryColor}22`);
      haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Egg shell base fill
      drawEggPath(ctx, eggRx, eggRy);
      const shellGrad = ctx.createRadialGradient(
        -eggRx * 0.32,
        -eggRy * 0.35,
        eggRx * 0.12,
        0,
        eggRy * 0.1,
        eggRy * 1.25
      );
      if (locked) {
        shellGrad.addColorStop(0, '#475569');
        shellGrad.addColorStop(0.55, '#1E2436');
        shellGrad.addColorStop(1, '#0B0D16');
      } else if (hatched) {
        shellGrad.addColorStop(0, '#FEF3C7');
        shellGrad.addColorStop(0.42, def.glowColor);
        shellGrad.addColorStop(1, def.primaryColor);
      } else {
        shellGrad.addColorStop(0, def.glowColor);
        shellGrad.addColorStop(0.42, def.primaryColor);
        shellGrad.addColorStop(0.84, def.secondaryColor);
        shellGrad.addColorStop(1, '#09070F');
      }
      ctx.fillStyle = shellGrad;
      ctx.fill();

      // Clip inside egg for unique dragon texture patterns & glowing cracks
      ctx.save();
      drawEggPath(ctx, eggRx, eggRy);
      ctx.clip();

      // Procedural elemental shell motif per dragon
      ctx.globalAlpha = locked ? 0.18 : 0.42;
      if (dragonId === 'ignar') {
        // Volcanic obsidian scales + ember bands
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2;
        for (let row = -3; row <= 3; row++) {
          ctx.beginPath();
          ctx.arc(0, row * eggRy * 0.28, eggRx * 0.9, 0.25, Math.PI - 0.25);
          ctx.stroke();
        }
      } else if (dragonId === 'glacius') {
        // Crystalline ice facets
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 1.6;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(i * eggRx * 0.45, -eggRy);
          ctx.lineTo((i + 0.6) * eggRx * 0.32, 0);
          ctx.lineTo((i - 0.3) * eggRx * 0.48, eggRy);
          ctx.stroke();
        }
      } else if (dragonId === 'noxar') {
        // Void crescent runic arcs
        ctx.strokeStyle = '#F0ABFC';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(
            Math.sin(i * 1.7) * eggRx * 0.35,
            (i - 1.5) * eggRy * 0.36,
            eggRx * 0.55,
            0,
            Math.PI * 1.4
          );
          ctx.stroke();
        }
      } else if (dragonId === 'sylvara') {
        // Organic luminous emerald vines
        ctx.strokeStyle = '#BBF7D0';
        ctx.lineWidth = 2.1;
        for (let v = -1; v <= 1; v++) {
          ctx.beginPath();
          ctx.moveTo(v * eggRx * 0.38, eggRy);
          ctx.bezierCurveTo(
            (v + 0.8) * eggRx * 0.4,
            eggRy * 0.2,
            (v - 0.8) * eggRx * 0.4,
            -eggRy * 0.3,
            v * eggRx * 0.22,
            -eggRy
          );
          ctx.stroke();
        }
      } else {
        // Aetherion celestial solar rings
        ctx.strokeStyle = '#FFFBEB';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, -eggRy * 0.08, eggRx * 0.58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -eggRy * 0.85);
        ctx.lineTo(0, eggRy * 0.85);
        ctx.moveTo(-eggRx * 0.75, -eggRy * 0.08);
        ctx.lineTo(eggRx * 0.75, -eggRy * 0.08);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Specular dark-fantasy sheen
      const specGrad = ctx.createLinearGradient(-eggRx, -eggRy, eggRx * 0.3, eggRy * 0.2);
      specGrad.addColorStop(0, 'rgba(255,255,255,0.34)');
      specGrad.addColorStop(0.45, 'rgba(255,255,255,0.06)');
      specGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = specGrad;
      ctx.beginPath();
      ctx.ellipse(-eggRx * 0.28, -eggRy * 0.28, eggRx * 0.34, eggRy * 0.52, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Dynamic progressive glowing cracks based on incubation %
      if (!locked && !hatched && progressPct >= 22) {
        const crackGlow = 0.65 + totalPulse * 0.35;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (const crack of EGG_CRACKS) {
          if (progressPct < crack.minPct) continue;

          ctx.save();
          ctx.beginPath();
          crack.points.forEach(([px, py], idx) => {
            const x = px * eggRx;
            const y = py * eggRy;
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });

          // Wide soft elemental bleed (zero shadowBlur overhead)
          ctx.strokeStyle = def.glowColor;
          ctx.lineWidth = 7.5;
          ctx.globalAlpha = Math.min(0.32, crackGlow * 0.28);
          ctx.stroke();

          // Crisp outer elemental fissure
          ctx.lineWidth = 3.4;
          ctx.globalAlpha = Math.min(1, crackGlow);
          ctx.stroke();

          // White-hot fissure core
          ctx.strokeStyle = '#FFFBEB';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore(); // end clip

      // Rim highlight around egg contour
      drawEggPath(ctx, eggRx, eggRy);
      ctx.strokeStyle = locked ? 'rgba(148,163,184,0.35)' : `${def.glowColor}cc`;
      ctx.lineWidth = locked ? 1.3 : 2;
      ctx.stroke();

      ctx.restore(); // end egg transform

      // Interactive shockwave ripples
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rip = ripplesRef.current[i];
        rip.radius += dt * 165;
        rip.alpha = Math.max(0, 1 - rip.radius / rip.maxRadius);
        ctx.save();
        ctx.strokeStyle = def.glowColor;
        ctx.globalAlpha = rip.alpha * 0.85;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, eggCenterY, rip.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        if (rip.radius >= rip.maxRadius) {
          ripplesRef.current.splice(i, 1);
        }
      }

      // Rising elemental particles
      const desiredParticles = locked ? 10 : Math.round(16 + (progressPct / 100) * 28);
      while (particles.length < desiredParticles) {
        spawnParticle(false);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (!reducedMotion) {
          p.life += dt;
          p.x += (p.vx + Math.sin(t * 2.2 + p.phase) * 9) * dt;
          p.y += p.vy * dt;
        }
        const lifeRatio = p.life / p.maxLife;
        if (lifeRatio >= 1) {
          particles.splice(i, 1);
          spawnParticle(false);
          continue;
        }
        const fade = lifeRatio < 0.2 ? lifeRatio / 0.2 : 1 - (lifeRatio - 0.2) / 0.8;
        ctx.save();
        ctx.globalAlpha = Math.max(0, fade * p.alpha * (locked ? 0.35 : 0.92));
        ctx.fillStyle = locked ? '#94A3B8' : i % 3 === 0 ? '#FFFBEB' : def.glowColor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [dragonId, progressPct, isIncubating, locked, hatched]);

  const handleClick = () => {
    if (!interactive) return;
    ripplesRef.current.push({ radius: 14, maxRadius: 118, alpha: 0.92 });
    heartbeatBoostRef.current = 1;
    onInteract?.();
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={(e) => {
        if (interactive && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={`Pedestal do ${DRAGON_EGG_MAP[dragonId].eggName}`}
      className={`block select-none ${interactive ? 'cursor-pointer' : ''} ${className}`}
    />
  );
}
