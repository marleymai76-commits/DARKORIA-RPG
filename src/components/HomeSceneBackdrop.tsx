import { useEffect, useRef, useState } from 'react';
import { OFFICIAL_HOME_BG_URL } from '../data/heroes';

interface FlyingDragonSpec {
  id: string;
  name: string;
  color: string;
  glow: string;
  top: string;
  width: number;
  direction: 'lr' | 'rl';
  duration: string;
  delay: string;
}

const FIVE_SKY_DRAGONS: FlyingDragonSpec[] = [
  {
    id: 'ignar',
    name: 'Ignar',
    color: '#F97316',
    glow: 'rgba(239, 68, 68, 0.72)',
    top: '18%',
    width: 66,
    direction: 'lr',
    duration: '34s',
    delay: '-6s',
  },
  {
    id: 'glacius',
    name: 'Glacius',
    color: '#7DD3FC',
    glow: 'rgba(56, 189, 248, 0.72)',
    top: '13%',
    width: 52,
    direction: 'lr',
    duration: '42s',
    delay: '-22s',
  },
  {
    id: 'aetherion',
    name: 'Aetherion',
    color: '#FDE68A',
    glow: 'rgba(251, 191, 36, 0.8)',
    top: '10%',
    width: 60,
    direction: 'rl',
    duration: '38s',
    delay: '-14s',
  },
  {
    id: 'noxar',
    name: 'Noxar',
    color: '#C084FC',
    glow: 'rgba(168, 85, 247, 0.75)',
    top: '21%',
    width: 56,
    direction: 'rl',
    duration: '36s',
    delay: '-27s',
  },
  {
    id: 'sylvara',
    name: 'Sylvara',
    color: '#34D399',
    glow: 'rgba(16, 185, 129, 0.72)',
    top: '28%',
    width: 54,
    direction: 'rl',
    duration: '44s',
    delay: '-4s',
  },
];

const MAGIC_PARTICLES = [
  { left: '6%', bottom: '12%', size: 4, delay: '0s', duration: '7.4s', color: '#F59E0B' },
  { left: '12%', bottom: '24%', size: 3, delay: '1.6s', duration: '8.2s', color: '#C084FC' },
  { left: '19%', bottom: '8%', size: 5, delay: '0.8s', duration: '6.9s', color: '#EF4444' },
  { left: '26%', bottom: '18%', size: 3, delay: '2.9s', duration: '9.1s', color: '#FDE68A' },
  { left: '33%', bottom: '10%', size: 4, delay: '1.2s', duration: '7.8s', color: '#A855F7' },
  { left: '41%', bottom: '22%', size: 3, delay: '3.6s', duration: '8.5s', color: '#F59E0B' },
  { left: '49%', bottom: '14%', size: 4, delay: '0.4s', duration: '7.2s', color: '#FBBF24' },
  { left: '56%', bottom: '26%', size: 3, delay: '2.2s', duration: '8.9s', color: '#7DD3FC' },
  { left: '63%', bottom: '9%', size: 5, delay: '1.5s', duration: '7.1s', color: '#F59E0B' },
  { left: '69%', bottom: '32%', size: 4, delay: '0.9s', duration: '6.6s', color: '#D946EF' },
  { left: '75%', bottom: '16%', size: 3, delay: '3.2s', duration: '8.4s', color: '#EF4444' },
  { left: '82%', bottom: '20%', size: 4, delay: '1.9s', duration: '7.6s', color: '#34D399' },
  { left: '88%', bottom: '11%', size: 5, delay: '0.6s', duration: '7.0s', color: '#FBBF24' },
  { left: '94%', bottom: '28%', size: 3, delay: '2.7s', duration: '8.7s', color: '#C084FC' },
  { left: '15%', bottom: '36%', size: 2.5, delay: '4.1s', duration: '9.4s', color: '#FDE68A' },
  { left: '71%', bottom: '42%', size: 3, delay: '2.4s', duration: '7.5s', color: '#F59E0B' },
];

export function HomeSceneBackdrop() {
  const [imgFailed, setImgFailed] = useState(false);
  const bgLayerRef = useRef<HTMLDivElement | null>(null);
  const mistLayerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let targetX = 0;
    let targetY = 0;
    let currX = 0;
    let currY = 0;
    let rafId = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      targetX = Math.max(-1, Math.min(1, nx));
      targetY = Math.max(-1, Math.min(1, ny));
    };

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma === null && e.beta === null) return;
      // Gentle clamping for natural Android/iOS handheld motion
      const gx = Math.max(-25, Math.min(25, e.gamma ?? 0)) / 25;
      const gy = Math.max(-25, Math.min(25, (e.beta ?? 45) - 45)) / 25;
      targetX = gx;
      targetY = gy;
    };

    const tick = () => {
      currX += (targetX - currX) * 0.06;
      currY += (targetY - currY) * 0.06;

      if (bgLayerRef.current) {
        const px = (-currX * 14).toFixed(2);
        const py = (-currY * 9).toFixed(2);
        bgLayerRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) scale(1.07)`;
      }
      if (mistLayerRef.current) {
        const mx = (currX * 10).toFixed(2);
        const my = (currY * 6).toFixed(2);
        mistLayerRef.current.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('deviceorientation', handleOrientation);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden bg-[#06040B] pointer-events-none select-none"
      aria-hidden="true"
    >
      {/* Parallax World Artwork Layer */}
      <div
        ref={bgLayerRef}
        className="absolute inset-0 will-change-transform"
        style={{ transform: 'translate3d(0px, 0px, 0px) scale(1.07)' }}
      >
        {!imgFailed ? (
          <img
            src={OFFICIAL_HOME_BG_URL}
            alt="Castelo ancestral de Darkoria com os cinco dragões elementais"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(ellipse 80% 55% at 50% 34%, rgba(124, 58, 237, 0.42) 0%, rgba(127, 29, 29, 0.28) 38%, rgba(13, 9, 24, 0.96) 76%, #05040A 100%)',
            }}
          />
        )}

        {/* Ambient Portal Luminescence Pulse (Right-Center Distant Portal) */}
        <div
          className="animate-darkoria-portal absolute top-[24%] right-[22%] w-[26vw] h-[26vw] min-w-[180px] min-h-[180px] max-w-[380px] max-h-[380px] rounded-full mix-blend-screen"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 191, 36, 0.35) 0%, rgba(168, 85, 247, 0.32) 42%, rgba(220, 38, 38, 0.14) 68%, transparent 80%)',
          }}
        />
      </div>

      {/* Five Ancestral Dragons Gliding Slowly Across the Sky */}
      <div className="absolute inset-0 overflow-hidden">
        {FIVE_SKY_DRAGONS.map((dragon) => (
          <div
            key={dragon.id}
            className={`absolute left-0 ${
              dragon.direction === 'lr'
                ? 'animate-darkoria-dragon-lr'
                : 'animate-darkoria-dragon-rl'
            }`}
            style={{
              top: dragon.top,
              width: `${dragon.width}px`,
              animationDuration: dragon.duration,
              animationDelay: dragon.delay,
              filter: `drop-shadow(0 0 10px ${dragon.glow})`,
            }}
          >
            <svg
              viewBox="0 0 120 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-auto opacity-80"
            >
              {/* Gliding Winged Silhouette */}
              <g className="animate-darkoria-wing">
                <path
                  d="M64 31 C54 14, 34 6, 12 10 C22 18, 28 24, 36 28 C25 27, 17 29, 10 34 C24 35, 39 36, 54 37 Z"
                  fill={dragon.color}
                  fillOpacity="0.88"
                />
                <path
                  d="M68 29 C77 12, 95 4, 113 12 C102 18, 95 23, 86 27 C95 27, 104 29, 111 33 C98 34, 83 34, 70 35 Z"
                  fill={dragon.color}
                  fillOpacity="0.72"
                />
              </g>
              {/* Streamlined Body, Horned Head & Tail */}
              <path
                d="M14 48 C30 43, 44 37, 58 33 C68 30, 82 28, 96 29 C101 29, 106 27, 110 30 C105 33, 100 34, 94 34 C83 36, 70 38, 56 41 C41 44, 27 49, 10 53 Z"
                fill={dragon.color}
              />
            </svg>
          </div>
        ))}
      </div>

      {/* Moving Arcane Purple & Crimson Mist Layers */}
      <div ref={mistLayerRef} className="absolute inset-0 will-change-transform">
        <div
          className="animate-darkoria-mist-a absolute -inset-x-[12%] bottom-[-8%] h-[44%]"
          style={{
            background:
              'radial-gradient(ellipse 65% 80% at 32% 88%, rgba(126, 34, 206, 0.42) 0%, rgba(88, 28, 135, 0.16) 52%, transparent 78%)',
          }}
        />
        <div
          className="animate-darkoria-mist-b absolute -inset-x-[12%] bottom-[-10%] h-[42%]"
          style={{
            background:
              'radial-gradient(ellipse 60% 75% at 72% 85%, rgba(153, 27, 27, 0.34) 0%, rgba(107, 33, 168, 0.22) 50%, transparent 78%)',
          }}
        />
      </div>

      {/* Floating Magic Particles & Embers */}
      <div className="absolute inset-0 overflow-hidden">
        {MAGIC_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="animate-darkoria-ember absolute rounded-full"
            style={{
              left: p.left,
              bottom: p.bottom,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              boxShadow: `0 0 ${p.size * 3.5}px ${p.color}`,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>

      {/* Measured Atmospheric Scrims for Crisp HUD & Menu Legibility (Leaves Castle Center Clear!) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6, 4, 12, 0.78) 0%, rgba(10, 7, 20, 0.22) 28%, rgba(10, 7, 20, 0.16) 54%, rgba(6, 4, 12, 0.84) 88%, rgba(5, 3, 10, 0.96) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 68% at 50% 44%, transparent 32%, rgba(5, 3, 10, 0.56) 100%)',
        }}
      />
    </div>
  );
}
