import { useEffect, useRef, useState } from 'react';
import {
  FastForward,
  Flame,
  RotateCcw,
  Sparkles,
  Swords,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  BIRTH_TOTAL_DURATION_SEC,
  DRAGON_BIRTH_SCRIPTS,
  getBirthStepAtTime,
} from '../data/dragonBirthScripts';
import { DRAGON_EGG_MAP, getDragonEffectiveStats } from '../data/dragons';
import { audioEngine } from '../services/audio';
import { DragonId } from '../types/game';

interface DragonBirthCinematicProps {
  dragonId: DragonId;
  isReplay?: boolean;
  onEquipDragon?: (dragonId: DragonId) => void;
  onGoToDragons?: () => void;
  onClose: () => void;
}

interface ShellShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  alpha: number;
}

interface BirthParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  kind: 'ember' | 'crystal' | 'shadow' | 'petal' | 'ray';
  angle: number;
}

interface ShockRing {
  radius: number;
  maxRadius: number;
  alpha: number;
  lineWidth: number;
}

function drawEggContour(ctx: CanvasRenderingContext2D, rx: number, ry: number) {
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.bezierCurveTo(rx * 0.85, -ry * 0.92, rx * 1.12, -ry * 0.05, rx * 0.96, ry * 0.46);
  ctx.bezierCurveTo(rx * 0.84, ry * 0.88, rx * 0.42, ry, 0, ry);
  ctx.bezierCurveTo(-rx * 0.42, ry, -rx * 0.84, ry * 0.88, -rx * 0.96, ry * 0.46);
  ctx.bezierCurveTo(-rx * 1.12, -ry * 0.05, -rx * 0.85, -ry * 0.92, 0, -ry);
  ctx.closePath();
}

function drawProceduralHatchling(
  ctx: CanvasRenderingContext2D,
  palette: {
    primary: string;
    glow: string;
    accent: string;
    eyeColor: string;
    shellDark: string;
  },
  scale: number,
  wingFlap: number,
  roarAmount: number,
  silhouetteBlend: number, // 1 = pure silhouette, 0 = full lit dragon
  timeSec: number
) {
  ctx.save();
  ctx.scale(scale, scale);

  const wingAngle = 0.25 + Math.sin(wingFlap) * 0.42 + roarAmount * 0.22;

  // Tail curving gracefully behind
  ctx.save();
  ctx.strokeStyle = silhouetteBlend > 0.5 ? '#07050D' : palette.primary;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.bezierCurveTo(
    -26,
    56 + Math.sin(timeSec * 4) * 6,
    30,
    72 + Math.cos(timeSec * 3.5) * 6,
    12,
    94
  );
  ctx.stroke();

  // Tail elemental tip
  ctx.fillStyle = palette.glow;
  ctx.beginPath();
  ctx.moveTo(12, 94);
  ctx.lineTo(22, 84);
  ctx.lineTo(18, 104);
  ctx.lineTo(6, 98);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Left & Right articulated wings
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.rotate(-wingAngle);

    // Wing membrane
    const wingGrad = ctx.createLinearGradient(10, -8, 108, -58);
    if (silhouetteBlend > 0.65) {
      wingGrad.addColorStop(0, '#0B0814');
      wingGrad.addColorStop(1, palette.primary);
    } else {
      wingGrad.addColorStop(0, palette.shellDark);
      wingGrad.addColorStop(0.5, palette.primary);
      wingGrad.addColorStop(1, palette.glow);
    }
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(12, -2);
    ctx.quadraticCurveTo(54, -56, 108, -42);
    ctx.quadraticCurveTo(86, -8, 92, 16);
    ctx.quadraticCurveTo(58, 4, 48, 22);
    ctx.quadraticCurveTo(28, 10, 12, 18);
    ctx.closePath();
    ctx.fill();

    // Wing bone & luminous edge
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(12, -2);
    ctx.quadraticCurveTo(54, -56, 108, -42);
    ctx.stroke();

    // Wing ribs
    ctx.strokeStyle = `${palette.glow}88`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(46, -34);
    ctx.lineTo(84, 8);
    ctx.moveTo(30, -20);
    ctx.lineTo(48, 18);
    ctx.stroke();

    ctx.restore();
  }

  // Torso
  const bodyGrad = ctx.createRadialGradient(-6, -6, 4, 0, 8, 36);
  if (silhouetteBlend > 0.65) {
    bodyGrad.addColorStop(0, '#161124');
    bodyGrad.addColorStop(1, '#07050D');
  } else {
    bodyGrad.addColorStop(0, palette.glow);
    bodyGrad.addColorStop(0.45, palette.primary);
    bodyGrad.addColorStop(1, palette.shellDark);
  }
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 10, 22, 29, 0, 0, Math.PI * 2);
  ctx.fill();

  // Luminous chest scales
  if (silhouetteBlend < 0.75) {
    ctx.fillStyle = `${palette.accent}cc`;
    ctx.beginPath();
    ctx.ellipse(0, 13, 10, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Neck & Head (lifts up on roar)
  ctx.save();
  ctx.translate(0, -24 - roarAmount * 7);

  // Horns
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 9, -12);
    ctx.quadraticCurveTo(side * 22, -26, side * 17, -38);
    ctx.stroke();
  }

  // Head crest
  ctx.fillStyle = silhouetteBlend > 0.65 ? '#0B0814' : palette.primary;
  ctx.beginPath();
  ctx.ellipse(0, -4, 17, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Snout / Roaring Maw
  ctx.fillStyle = silhouetteBlend > 0.65 ? '#07050D' : palette.shellDark;
  ctx.beginPath();
  ctx.ellipse(0, 5 + roarAmount * 3, 11, 7 + roarAmount * 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (roarAmount > 0.08) {
    ctx.save();
    ctx.fillStyle = palette.glow;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(0, 6 + roarAmount * 3, 11 * roarAmount, 8 * roarAmount, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.ellipse(0, 6 + roarAmount * 3, 7 * roarAmount, 5 * roarAmount, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Glowing Elemental Eyes (layered halo without shadowBlur)
  ctx.save();
  for (const side of [-1, 1] as const) {
    ctx.fillStyle = palette.glow;
    ctx.globalAlpha = 0.38;
    ctx.beginPath();
    ctx.ellipse(side * 7.5, -5, 6.2, 3.8, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.eyeColor;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.ellipse(side * 7.5, -5, 3.6, 2.2, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore(); // end head
  ctx.restore(); // end dragon scale
}

export function DragonBirthCinematic({
  dragonId,
  isReplay = false,
  onEquipDragon,
  onGoToDragons,
  onClose,
}: DragonBirthCinematicProps) {
  const def = DRAGON_EGG_MAP[dragonId];
  const script = DRAGON_BIRTH_SCRIPTS[dragonId];
  const babyStats = getDragonEffectiveStats(dragonId, 1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedRef = useRef(0);
  const lastAudioStepRef = useRef(0);
  const shatterSpawnedRef = useRef(false);
  const roarRingSpawnedRef = useRef(false);

  const [replayNonce, setReplayNonce] = useState(0);
  const [currentStepNum, setCurrentStepNum] = useState(1);
  const [isConsecrated, setIsConsecrated] = useState(false);
  const [equippedFeedback, setEquippedFeedback] = useState(false);

  const activeStep =
    script.steps.find((s) => s.step === currentStepNum) ?? script.steps[0];

  const handleRestart = () => {
    audioEngine.playUiClick();
    elapsedRef.current = 0;
    lastAudioStepRef.current = 0;
    shatterSpawnedRef.current = false;
    roarRingSpawnedRef.current = false;
    setCurrentStepNum(1);
    setIsConsecrated(false);
    setEquippedFeedback(false);
    setReplayNonce((n) => n + 1);
  };

  const handleSkipToReveal = () => {
    audioEngine.playBirthBondChime();
    elapsedRef.current = BIRTH_TOTAL_DURATION_SEC;
    lastAudioStepRef.current = 10;
    shatterSpawnedRef.current = true;
    roarRingSpawnedRef.current = true;
    setCurrentStepNum(10);
    setIsConsecrated(true);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isMobileViewport =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 920);
    const maxDpr = isMobileViewport ? 1.5 : 2;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, Math.round(rect.width));
      height = Math.max(320, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const particleKindByDragon: Record<DragonId, BirthParticle['kind']> = {
      ignar: 'ember',
      glacius: 'crystal',
      noxar: 'shadow',
      sylvara: 'petal',
      aetherion: 'ray',
    };
    const pKind = particleKindByDragon[dragonId];

    const particles: BirthParticle[] = [];
    const shards: ShellShard[] = [];
    const rings: ShockRing[] = [];
    const flightTrail: Array<{ x: number; y: number; alpha: number }> = [];

    const spawnAmbient = (cx: number, cy: number, burst = false) => {
      const angle = Math.random() * Math.PI * 2;
      const speed = burst ? 95 + Math.random() * 240 : 18 + Math.random() * 44;
      particles.push({
        x: burst ? cx + (Math.random() - 0.5) * 24 : cx + (Math.random() - 0.5) * width * 0.72,
        y: burst ? cy + (Math.random() - 0.5) * 24 : height * 0.84 + Math.random() * 60,
        vx: burst ? Math.cos(angle) * speed : (Math.random() - 0.5) * 28,
        vy: burst ? Math.sin(angle) * speed - 40 : -(24 + Math.random() * 54),
        size: burst ? 2.6 + Math.random() * 4.2 : 1.6 + Math.random() * 3.0,
        life: 0,
        maxLife: burst ? 1.1 + Math.random() * 1.1 : 1.8 + Math.random() * 2.2,
        kind: pKind,
        angle: Math.random() * Math.PI * 2,
      });
    };

    for (let i = 0; i < 42; i++) {
      spawnAmbient(width * 0.5, height * 0.48, false);
    }

    let rafId = 0;
    let lastTs = performance.now();
    let localStepReported = 1;

    const frame = (ts: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        lastTs = ts;
        rafId = window.requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      elapsedRef.current = Math.min(BIRTH_TOTAL_DURATION_SEC + 30, elapsedRef.current + dt);
      const t = elapsedRef.current;
      const stepObj = getBirthStepAtTime(script, t);

      if (stepObj.step !== localStepReported) {
        localStepReported = stepObj.step;
        setCurrentStepNum(stepObj.step);
        if (stepObj.step >= 10) {
          setIsConsecrated(true);
        }
      }

      // Synchronized Web Audio cues once per milestone step
      if (stepObj.step > lastAudioStepRef.current) {
        const s = stepObj.step;
        lastAudioStepRef.current = s;
        if (s === 2) {
          audioEngine.playEggHeartbeat(dragonId, 65);
        } else if (s === 3) {
          audioEngine.playEggCrackStage();
        } else if (s === 4) {
          audioEngine.playBirthRumble(dragonId);
        } else if (s === 5) {
          audioEngine.playBirthShellShatter(dragonId);
        } else if (s === 7) {
          audioEngine.playDragonElementalRoar(dragonId);
        } else if (s === 9) {
          audioEngine.playBirthBondChime();
        }
      }

      const cx = width * 0.5;
      const cy = height * (isConsecrated ? 0.34 : 0.48);
      const pedestalY = height * (isConsecrated ? 0.54 : 0.72);
      const pal = script.palette;

      // Spawn shell shards on Step 5 rupture
      if (t >= 5.3 && !shatterSpawnedRef.current) {
        shatterSpawnedRef.current = true;
        rings.push({ radius: 18, maxRadius: Math.max(width, height) * 0.65, alpha: 1, lineWidth: 5 });
        for (let i = 0; i < 28; i++) {
          const ang = (i / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
          const spd = 110 + Math.random() * 230;
          shards.push({
            x: cx + Math.cos(ang) * 16,
            y: cy + Math.sin(ang) * 20,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 70,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 9,
            size: 7 + Math.random() * 11,
            alpha: 1,
          });
        }
        for (let i = 0; i < 44; i++) {
          spawnAmbient(cx, cy, true);
        }
      }

      // Spawn roar shockwave on Step 7
      if (t >= 8.15 && !roarRingSpawnedRef.current) {
        roarRingSpawnedRef.current = true;
        rings.push({ radius: 22, maxRadius: Math.max(width, height) * 0.75, alpha: 0.95, lineWidth: 6 });
        rings.push({ radius: 8, maxRadius: Math.max(width, height) * 0.52, alpha: 0.75, lineWidth: 3 });
        for (let i = 0; i < 36; i++) {
          spawnAmbient(cx, cy - 20, true);
        }
      }

      // Camera shake during steps 4, 5, 7 (disabled if reduced motion)
      let shakeX = 0;
      let shakeY = 0;
      if (!reducedMotion) {
        let mag = 0;
        if (t >= 4.2 && t < 5.3) mag = (t - 4.2) * 3.5;
        else if (t >= 5.3 && t < 6.4) mag = (1 - (t - 5.3) / 1.1) * 13;
        else if (t >= 8.1 && t < 9.1) mag = (1 - (t - 8.1) / 1.0) * 8;
        if (mag > 0.1) {
          shakeX = (Math.random() - 0.5) * mag;
          shakeY = (Math.random() - 0.5) * mag;
        }
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // 1. Atmospheric Dark-Fantasy Backdrop
      const bgGrad = ctx.createRadialGradient(
        cx,
        cy,
        24,
        cx,
        cy,
        Math.max(width, height) * 0.78
      );
      bgGrad.addColorStop(0, pal.bgCore);
      bgGrad.addColorStop(0.55, '#0C0816');
      bgGrad.addColorStop(1, '#040308');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-20, -20, width + 40, height + 40);

      // Celestial / Elemental light columns for Aetherion or Step 5+
      if (dragonId === 'aetherion' || t >= 4.5) {
        const pillarAlpha = dragonId === 'aetherion' ? 0.18 : Math.min(0.14, Math.max(0, (t - 4.5) * 0.08));
        const pillar = ctx.createLinearGradient(cx, 0, cx, pedestalY + 40);
        pillar.addColorStop(0, `${pal.glow}${Math.round(pillarAlpha * 255).toString(16).padStart(2, '0')}`);
        pillar.addColorStop(0.7, `${pal.primary}${Math.round(pillarAlpha * 0.5 * 255).toString(16).padStart(2, '0')}`);
        pillar.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pillar;
        ctx.beginPath();
        ctx.moveTo(cx - 85, 0);
        ctx.lineTo(cx + 85, 0);
        ctx.lineTo(cx + 150, pedestalY + 20);
        ctx.lineTo(cx - 150, pedestalY + 20);
        ctx.closePath();
        ctx.fill();
      }

      // 2. Rotating Runic Sanctuary Altar Circle
      ctx.save();
      ctx.translate(cx, pedestalY);
      ctx.scale(1, 0.34);
      const altarR = Math.min(width * 0.32, 165);
      ctx.rotate(reducedMotion ? 0 : t * (t >= 3.9 && t < 6.7 ? 1.45 : 0.35));
      ctx.strokeStyle = `${pal.glow}90`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, altarR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `${pal.primary}66`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, altarR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (altarR * 0.72), Math.sin(ang) * (altarR * 0.72));
        ctx.lineTo(Math.cos(ang) * altarR, Math.sin(ang) * altarR);
        ctx.stroke();
      }
      ctx.restore();

      // Pedestal stone base
      const pedW = Math.min(width * 0.38, 180);
      ctx.fillStyle = '#171126';
      ctx.beginPath();
      ctx.ellipse(cx, pedestalY + 8, pedW * 0.55, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `${pal.primary}77`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 3. Step 4 Elemental Vortex Convergence Streams
      if (t >= 3.6 && t < 6.2) {
        const vIntensity = Math.min(1, (t - 3.6) / 1.4);
        ctx.save();
        for (let s = 0; s < 6; s++) {
          const baseAng = t * 2.8 + (s / 6) * Math.PI * 2;
          const rOuter = 170 * (1.1 - vIntensity * 0.45);
          ctx.strokeStyle = s % 2 === 0 ? pal.glow : pal.primary;
          ctx.globalAlpha = 0.55 * vIntensity;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          for (let step = 0; step <= 18; step++) {
            const k = step / 18;
            const r = rOuter * (1 - k * 0.85);
            const a = baseAng + k * 2.4;
            const px = cx + Math.cos(a) * r;
            const py = cy + Math.sin(a) * r * 0.65;
            if (step === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Egg Phase (Steps 1–4.99 before rupture at 5.3s)
      if (t < 5.3) {
        const rx = Math.min(width, height) * 0.105;
        const ry = rx * 1.34;
        const pulseSpeed = t < 2.5 ? 2.8 : t < 3.9 ? 5.2 : 9.5;
        const beat = Math.max(0, Math.sin(t * pulseSpeed));
        const wobble =
          reducedMotion || t < 1.2
            ? 0
            : Math.sin(t * (t < 3.9 ? 12 : 24)) * (t < 2.5 ? 0.03 : t < 3.9 ? 0.065 : 0.12);
        const scaleEgg = 1 + beat * (t < 3.9 ? 0.045 : 0.09);

        ctx.save();
        ctx.translate(cx, cy - Math.sin(t * 2.2) * 5);
        ctx.rotate(wobble);
        ctx.scale(scaleEgg, scaleEgg);

        // Radiating halo behind egg
        const glowR = ry * (1.45 + Math.min(1, t / 5.3) * 0.9);
        const halo = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, glowR);
        halo.addColorStop(0, `${pal.glow}aa`);
        halo.addColorStop(0.5, `${pal.primary}33`);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Shell fill
        drawEggContour(ctx, rx, ry);
        const eggGrad = ctx.createRadialGradient(-rx * 0.3, -ry * 0.35, 6, 0, 0, ry * 1.3);
        eggGrad.addColorStop(0, pal.glow);
        eggGrad.addColorStop(0.45, pal.primary);
        eggGrad.addColorStop(0.88, pal.shellDark);
        eggGrad.addColorStop(1, '#07050D');
        ctx.fillStyle = eggGrad;
        ctx.fill();

        // Spreading fissures (Steps 3–4)
        if (t >= 2.2) {
          const crackProgress = Math.min(1, (t - 2.2) / 2.8);
          ctx.save();
          drawEggContour(ctx, rx, ry);
          ctx.clip();
          ctx.strokeStyle = pal.accent;
          ctx.shadowColor = pal.glow;
          ctx.shadowBlur = 16;
          ctx.lineWidth = 2.6 + crackProgress * 2.2;
          ctx.lineCap = 'round';
          const paths: Array<Array<[number, number]>> = [
            [[-0.08, -0.55], [0.09, -0.2], [-0.06, 0.1], [0.12, 0.42]],
            [[0.09, -0.2], [0.42, -0.32], [0.68, -0.1]],
            [[-0.06, 0.1], [-0.44, 0.22], [-0.66, 0.04]],
            [[0.12, 0.42], [-0.14, 0.72], [0.2, 0.9]],
          ];
          const visibleLines = Math.ceil(crackProgress * paths.length);
          for (let p = 0; p < visibleLines; p++) {
            ctx.beginPath();
            paths[p].forEach(([px, py], i) => {
              if (i === 0) ctx.moveTo(px * rx, py * ry);
              else ctx.lineTo(px * rx, py * ry);
            });
            ctx.stroke();
          }
          ctx.restore();
        }

        drawEggContour(ctx, rx, ry);
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Newborn Dragon Phase (Steps 6–10, t >= 5.55)
      if (t >= 5.55) {
        let dragonX = cx;
        let dragonY = cy - 8;
        let dragonScale = Math.min(width, height) / 480;
        dragonScale = Math.max(0.72, Math.min(1.3, dragonScale));
        let silhouetteBlend = 0;
        let roarAmt = 0;

        if (t < 6.7) {
          // Rising out of flash
          const p = (t - 5.55) / 1.15;
          dragonScale *= 0.55 + p * 0.45;
          dragonY = cy + 28 * (1 - p);
          silhouetteBlend = 0.92;
        } else if (t < 8.1) {
          // Step 6: Silhouette reveal -> luminous transition
          const p = (t - 6.7) / 1.4;
          silhouetteBlend = Math.max(0, 0.85 * (1 - p));
          dragonY = cy - 8 - Math.sin(p * Math.PI) * 14;
        } else if (t < 9.6) {
          // Step 7: First Elemental Roar
          const p = (t - 8.1) / 1.5;
          roarAmt = Math.sin(Math.min(1, p * 1.15) * Math.PI);
          dragonScale *= 1 + roarAmt * 0.14;
          dragonY = cy - 16 - roarAmt * 12;
        } else if (t < 11.1) {
          // Step 8: Circular / Figure-8 Soaring Flight with elemental trail
          const p = (t - 9.6) / 1.5;
          const angle = p * Math.PI * 2;
          dragonX = cx + Math.sin(angle) * Math.min(width * 0.28, 165);
          dragonY = cy - 26 + Math.sin(angle * 2) * 34;
          flightTrail.push({ x: dragonX, y: dragonY + 14, alpha: 0.92 });
        } else {
          // Step 9–10: Bond Hover Pose facing the player
          const settle = Math.min(1, (t - 11.1) / 1.0);
          dragonX = cx;
          dragonY = (isConsecrated ? height * 0.3 : cy - 10) + Math.sin(t * 2.8) * 7 * settle;
          dragonScale *= 1.04;
        }

        // Draw soaring elemental flight ribbon
        for (let i = flightTrail.length - 1; i >= 0; i--) {
          const pt = flightTrail[i];
          pt.alpha -= dt * 0.9;
          if (pt.alpha <= 0) {
            flightTrail.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.fillStyle = pal.glow;
          ctx.globalAlpha = pt.alpha * 0.65;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4 + pt.alpha * 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Dragon elemental aura
        const auraR = 128 * dragonScale * (1 + roarAmt * 0.45);
        const aura = ctx.createRadialGradient(dragonX, dragonY, 10, dragonX, dragonY, auraR);
        aura.addColorStop(0, `${pal.glow}77`);
        aura.addColorStop(0.5, `${pal.primary}28`);
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(dragonX, dragonY, auraR, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(dragonX, dragonY);
        drawProceduralHatchling(
          ctx,
          pal,
          dragonScale,
          t * (t >= 9.6 && t < 11.1 ? 11 : 5.4),
          roarAmt,
          silhouetteBlend,
          t
        );
        ctx.restore();
      }

      // 6. Flying Shell Shards (Step 5–6)
      for (let i = shards.length - 1; i >= 0; i--) {
        const sh = shards[i];
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.vy += 190 * dt;
        sh.rot += sh.vrot * dt;
        sh.alpha -= dt * 0.65;
        if (sh.alpha <= 0) {
          shards.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.globalAlpha = sh.alpha;
        ctx.fillStyle = pal.shellDark;
        ctx.strokeStyle = pal.glow;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -sh.size);
        ctx.lineTo(sh.size * 0.85, sh.size * 0.5);
        ctx.lineTo(-sh.size * 0.7, sh.size * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 7. Expanding Elemental Shockwave Rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.radius += dt * 420;
        r.alpha = Math.max(0, 1 - r.radius / r.maxRadius);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r.radius, 0, Math.PI * 2);
        ctx.strokeStyle = pal.glow;
        ctx.globalAlpha = r.alpha * 0.35;
        ctx.lineWidth = r.lineWidth * r.alpha + 6;
        ctx.stroke();
        ctx.strokeStyle = pal.accent;
        ctx.globalAlpha = r.alpha;
        ctx.lineWidth = r.lineWidth * r.alpha + 1;
        ctx.stroke();
        ctx.restore();
        if (r.radius >= r.maxRadius) rings.splice(i, 1);
      }

      // 8. Elemental Particles (embers / ice crystals / shadows / petals / rays)
      while (particles.length < 48) {
        spawnAmbient(cx, cy, false);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (!reducedMotion) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += dt * 2.2;
        }
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const ratio = p.life / p.maxLife;
        const alpha = ratio < 0.2 ? ratio / 0.2 : 1 - (ratio - 0.2) / 0.8;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = Math.max(0, alpha * 0.88);
        ctx.fillStyle = i % 3 === 0 ? pal.accent : pal.glow;
        if (p.kind === 'crystal') {
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 1.4);
          ctx.lineTo(p.size, 0);
          ctx.lineTo(0, p.size * 1.4);
          ctx.lineTo(-p.size, 0);
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'ray') {
          ctx.fillRect(-p.size * 0.35, -p.size * 2.2, p.size * 0.7, p.size * 4.4);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 9. Rupture Blinding Elemental Flash (Step 5 peak)
      if (t >= 5.25 && t <= 6.2) {
        const flashNorm = t < 5.45 ? (t - 5.25) / 0.2 : 1 - (t - 5.45) / 0.75;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(0.9, flashNorm * 0.88));
        ctx.fillStyle = pal.accent;
        ctx.fillRect(-20, -20, width + 40, height + 40);
        ctx.restore();
      }

      ctx.restore(); // end shake

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [dragonId, script, replayNonce, isConsecrated]);

  return (
    <div className="fixed inset-0 z-[80] bg-[#040308] text-slate-100 flex flex-col overflow-hidden">
      {/* Live Full-Viewport 60 FPS Canvas Stage */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

      {/* Top Cinematic Header & 10-Step Progress Strip */}
      <header className="relative z-10 px-4 sm:px-6 pt-4 pb-2 flex flex-col gap-2.5 bg-gradient-to-b from-black/85 via-black/45 to-transparent">
        <div className="max-w-4xl w-full mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div
              className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.22em] truncate"
              style={{ color: script.palette.glow }}
            >
              {script.elementalBanner} {isReplay ? '· MEMÓRIA' : ''}
            </div>
            <div className="font-display text-sm sm:text-base font-bold text-amber-100 truncate">
              Etapa {currentStepNum}/10 — {activeStep.chapterTitle}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isConsecrated ? (
              <button
                type="button"
                onClick={handleSkipToReveal}
                className="min-h-[36px] px-3 rounded-lg bg-[#140F22]/85 hover:bg-[#1F1736] border border-amber-400/40 text-amber-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>Pular</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRestart}
                className="min-h-[36px] px-3 rounded-lg bg-[#140F22]/85 hover:bg-[#1F1736] border border-purple-400/40 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Repetir</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onClose();
              }}
              aria-label="Fechar sequência de nascimento"
              className="min-w-[36px] min-h-[36px] rounded-lg bg-[#140F22]/85 hover:bg-[#1F1736] border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 10-Stage Timeline Segments */}
        <div
          className="max-w-4xl w-full mx-auto grid grid-cols-10 gap-1"
          aria-label={`Progresso do nascimento: etapa ${currentStepNum} de 10`}
        >
          {script.steps.map((st) => {
            const passed = currentStepNum > st.step;
            const current = currentStepNum === st.step;
            return (
              <div
                key={st.step}
                className="h-1.5 rounded-full overflow-hidden bg-white/15"
              >
                <div
                  className={`h-full transition-all duration-300 ${
                    current ? 'animate-pulse' : ''
                  }`}
                  style={{
                    width: passed || current ? '100%' : '0%',
                    backgroundColor: passed
                      ? script.palette.primary
                      : script.palette.accent,
                  }}
                />
              </div>
            );
          })}
        </div>
      </header>

      {/* Center Roar Callout Flash on Step 7 */}
      {currentStepNum === 7 && (
        <div className="pointer-events-none relative z-10 flex-1 flex items-center justify-center px-4">
          <div
            className="animate-darkoria-modal-in font-display text-2xl sm:text-4xl font-black tracking-[0.26em] uppercase text-center drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]"
            style={{ color: script.palette.accent }}
          >
            {script.roarSubtitle}!
          </div>
        </div>
      )}

      {/* Spacer when not on Step 7 */}
      {currentStepNum !== 7 && <div className="flex-1" />}

      {/* Bottom: Narrative Caption (Steps 1–9) OR Final Consecration Card (Step 10) */}
      <footer className="relative z-10 px-4 sm:px-6 pb-5 pt-3 bg-gradient-to-t from-black/95 via-black/75 to-transparent">
        {!isConsecrated ? (
          <div className="max-w-2xl mx-auto text-center space-y-1.5 pb-2">
            <p className="text-sm sm:text-base font-medium text-amber-50 leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
              {activeStep.caption}
            </p>
            <p className="text-[11px] text-slate-400 italic">{script.awakeningQuote}</p>
          </div>
        ) : (
          <div
            className="animate-darkoria-modal-in max-w-2xl mx-auto rounded-2xl border-2 bg-[#0D0917]/96 p-4 sm:p-5 space-y-4 shadow-2xl"
            style={{
              borderColor: script.palette.primary,
              boxShadow: `0 0 55px ${script.palette.primary}45`,
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em]"
                  style={{ color: script.palette.glow }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>FILHOTE LENDÁRIO DESPERTO · NÍVEL 1</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-amber-100 mt-0.5">
                  {def.dragonName}{' '}
                  <span className="text-sm sm:text-base font-semibold text-amber-300/90">
                    — {def.title}
                  </span>
                </h2>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono-num">
                <span className="px-2.5 py-1 rounded-lg bg-[#171128] border border-white/10 text-rose-200 flex items-center gap-1">
                  <Swords className="w-3.5 h-3.5 text-rose-400" />
                  {babyStats.attackDamage} ATQ
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#171128] border border-white/10 text-amber-200 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  {babyStats.elementalPower} ELEM
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#171128] border border-white/10 text-emerald-200 flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-emerald-400" />
                  {babyStats.flightSpeed} VOO
                </span>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              <strong className="text-amber-200">{def.signatureAbilityName}:</strong>{' '}
              {def.signatureAbilitySummary}
            </p>

            <div className="flex flex-col sm:flex-row gap-2.5">
              {onEquipDragon && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playDragonElementalRoar(dragonId);
                    onEquipDragon(dragonId);
                    setEquippedFeedback(true);
                  }}
                  className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-extrabold text-xs tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Flame className="w-4 h-4" />
                  <span>
                    {equippedFeedback
                      ? `${def.dragonName} EQUIPADO COMO COMPANHEIRO!`
                      : `EQUIPAR ${def.dragonName} AGORA`}
                  </span>
                </button>
              )}

              {onGoToDragons && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onGoToDragons();
                  }}
                  className="min-h-[46px] px-4 rounded-xl bg-[#1A132D] hover:bg-[#261C40] border border-amber-400/45 text-amber-100 font-display font-bold text-xs tracking-wider cursor-pointer"
                >
                  MEUS DRAGÕES
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onClose();
                }}
                className="min-h-[46px] px-4 rounded-xl bg-[#141022] hover:bg-[#1E1833] border border-purple-500/35 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Continuar
              </button>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
