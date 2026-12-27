import { useEffect, useState } from 'react';
import { Shield, Sparkles, Sword, Target, Zap } from 'lucide-react';
import { HERO_MAP } from '../data/heroes';
import { HeroId } from '../types/game';

interface HeroAvatarProps {
  heroId: HeroId;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Tingimento da skin equipada sobre a arte (CSS filter, sem deformar). */
  skinFilter?: string;
}

export function HeroAvatar({ heroId, className = '', size = 'md', skinFilter }: HeroAvatarProps) {
  const hero = HERO_MAP[heroId];
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [hero.portraitUrl]);

  const sizeClass =
    size === 'sm'
      ? 'w-11 h-11'
      : size === 'md'
        ? 'w-16 h-16'
        : size === 'lg'
          ? 'w-28 h-28'
          : 'w-full h-full';

  const Icon =
    heroId === 'kael'
      ? Sword
      : heroId === 'lunara'
        ? Target
        : heroId === 'morvan'
          ? Sparkles
          : heroId === 'ryker'
            ? Zap
            : Shield;

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-amber-500/35 bg-[#141120] shadow-[inset_0_1px_0_rgba(251,191,36,0.22),0_4px_14px_rgba(0,0,0,0.48)] shrink-0 ${sizeClass} ${className}`}
    >
      {!imgError ? (
        <>
          <img
            key={hero.portraitUrl}
            src={hero.portraitUrl}
            alt={`${hero.name} — ${hero.role}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover ${size === 'lg' || size === 'xl' ? 'object-center' : 'object-top'}`}
            style={skinFilter ? { filter: skinFilter } : undefined}
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090711]/45 via-transparent to-amber-200/[0.06]"
            aria-hidden="true"
          />
        </>
      ) : (
        <div
          className="w-full h-full flex flex-col items-center justify-center p-2 text-center"
          style={{
            background: `radial-gradient(circle at 30% 25%, ${hero.accentColor}44, #0E0C17 75%)`,
          }}
        >
          <Icon className="w-7 h-7 text-amber-300" />
          <span className="font-display text-xs font-bold tracking-wider text-amber-100 mt-1">
            {hero.name}
          </span>
        </div>
      )}
    </div>
  );
}
