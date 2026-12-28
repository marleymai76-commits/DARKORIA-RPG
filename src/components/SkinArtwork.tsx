import { useState } from 'react';
import type { SkinArt } from '../data/skinArt';

interface SkinArtworkProps {
  art: SkinArt;
  /** Nome completo da skin, para acessibilidade. */
  name: string;
  className?: string;
  /** Mostra selo com tema da skin no canto inferior. */
  showTheme?: boolean;
  /** Escurece um pouco (skin ainda não ganha). */
  dimmed?: boolean;
  /** Sem moldura/quadro: pintura integrada à cena (Santuário). */
  frameless?: boolean;
}

const RARITY_FRAME: Record<string, string> = {
  comum: '#a1a1aa',
  incomum: '#34d399',
  raro: '#38bdf8',
  epico: '#c084fc',
  lendario: '#f59e0b',
  mitico: '#fb7185',
  ancestral: '#facc15',
};

/**
 * Apresentação profissional da skin: arte pintada oficial do
 * herói/dragão vestindo as cores da skin, aura do tema, moldura da
 * raridade e selo do tema. Rosto e corpo são os da pintura aprovada;
 * a skin muda só cor, brilho e detalhe — nunca poder.
 */
export function SkinArtwork({
  art,
  name,
  className = '',
  showTheme = true,
  dimmed = false,
  frameless = false,
}: SkinArtworkProps) {
  const [error, setError] = useState(false);
  const frame = RARITY_FRAME[art.rarity] ?? art.accentColor;
  const isHero = art.kind === 'hero';

  return (
    <div
      className={`relative overflow-hidden ${frameless ? '' : 'rounded-xl border bg-[#0B0812]'} ${className}`}
      style={frameless ? {
        WebkitMaskImage: 'linear-gradient(to right, transparent, black 12%, black 88%, transparent), linear-gradient(to bottom, black 82%, transparent)',
        WebkitMaskComposite: 'source-in',
        maskImage: 'linear-gradient(to right, transparent, black 12%, black 88%, transparent), linear-gradient(to bottom, black 82%, transparent)',
        maskComposite: 'intersect',
      } : {
        borderColor: `${frame}88`,
        boxShadow: `inset 0 0 0 1px rgba(0,0,0,0.65), 0 0 18px ${art.accentColor}40`,
      }}
    >
      {!error ? (
        <img
          src={art.image}
          alt={name}
          draggable={false}
          loading="lazy"
          onError={() => setError(true)}
          className="absolute inset-0 w-full h-full object-cover brightness-[1.12] saturate-[1.08] select-none"
          style={{
            objectPosition: isHero ? '50% 38%' : '50% 42%',
            filter: dimmed ? `${art.filter} grayscale(0.35)` : art.filter,
            transform: isHero ? 'scale(1.35)' : 'scale(1.12)',
            transformOrigin: isHero ? '50% 38%' : '50% 42%',
          }}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 32%, ${art.accentColor}59, transparent 60%), linear-gradient(150deg, ${art.primaryColor}, #0B0812 80%)`,
          }}
          aria-hidden="true"
        />
      )}
      {/* Aura do tema da skin sobre a pintura */}
      <span
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 30%, ${art.accentColor}40, transparent 62%), linear-gradient(to top, ${art.primaryColor}b8 0%, transparent 48%)`,
          mixBlendMode: 'screen',
        }}
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/80 to-transparent"
        aria-hidden="true"
      />
      {showTheme && (
        <span
          className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-widest border bg-black/70 backdrop-blur-sm"
          style={{ color: art.accentColor, borderColor: `${art.accentColor}66` }}
        >
          {art.ownerName} · {art.theme}
        </span>
      )}
    </div>
  );
}
