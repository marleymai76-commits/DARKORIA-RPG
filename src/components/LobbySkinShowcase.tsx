import { Palette, X } from 'lucide-react';
import { skinArtFor, type SkinArt } from '../data/skinArt';
import type { DragonSkinDef, HeroSkinDef } from '../data/skins';
import { SkinArtwork } from './SkinArtwork';

const RARITY_LABEL: Record<string, string> = {
  comum: 'Comum',
  incomum: 'Incomum',
  raro: 'Raro',
  epico: 'Épico',
  lendario: 'Lendário',
  mitico: 'Mítico',
  ancestral: 'Ancestral',
};

/** Raridade controla a intensidade do santuário (halo, aura, partículas). */
const RARITY_INTENSITY: Record<string, number> = {
  comum: 0.35,
  incomum: 0.45,
  raro: 0.58,
  epico: 0.72,
  lendario: 0.86,
  mitico: 0.94,
  ancestral: 1,
};

/** Brasas determinísticas atrás do altar (sem aleatório a cada render). */
const EMBERS = [
  { left: '12%', bottom: '18%', size: 5, delay: '0s', duration: '7.5s' },
  { left: '22%', bottom: '10%', size: 4, delay: '1.4s', duration: '8.6s' },
  { left: '34%', bottom: '22%', size: 6, delay: '2.6s', duration: '7s' },
  { left: '47%', bottom: '8%', size: 4, delay: '0.8s', duration: '9.2s' },
  { left: '58%', bottom: '20%', size: 5, delay: '3.4s', duration: '7.8s' },
  { left: '69%', bottom: '12%', size: 4, delay: '1.9s', duration: '8.4s' },
  { left: '80%', bottom: '24%', size: 6, delay: '4.2s', duration: '7.2s' },
  { left: '88%', bottom: '14%', size: 4, delay: '2.2s', duration: '9s' },
  { left: '28%', bottom: '34%', size: 3, delay: '5s', duration: '8s' },
  { left: '64%', bottom: '36%', size: 3, delay: '5.8s', duration: '7.6s' },
  { left: '42%', bottom: '40%', size: 3, delay: '6.4s', duration: '8.8s' },
  { left: '76%', bottom: '42%', size: 3, delay: '3s', duration: '7.4s' },
];

/**
 * Santuário 2.5D da skin aplicada (solução do Claude, correção pedida
 * pelo dono em 2026-12-28): o Palco 3D mostrava o modelo blocado
 * vermelho em primeiro plano e foi reprovado no olho dele — o modelo
 * 3D sai por completo do lobby. No lugar, a arte pintada oficial da
 * skin em altar ritual: fundo gótico desfocado da própria pintura,
 * halo e aura na cor da skin, brasas atrás, respiração sutil do
 * brilho e círculo ritual na base. A raridade controla a intensidade.
 * Rosto e corpo são os da pintura aprovada; skin só visual, nunca
 * poder. O lobby pintado e o giro 360 continuam atrás, sem mudança.
 */
export function LobbySkinShowcase({
  heroName,
  heroArtImage,
  heroSkin,
  dragonName,
  dragonSkin,
  onClose,
  onOpenSkins,
}: {
  heroName: string;
  /** Arte pintada do herói no lobby (reserva quando não há skin). */
  heroArtImage: string;
  heroSkin: HeroSkinDef | null;
  dragonName?: string | null;
  dragonSkin?: DragonSkinDef | null;
  onClose: () => void;
  onOpenSkins?: () => void;
}) {
  const heroArt: SkinArt = (heroSkin && skinArtFor(heroSkin.id)) || {
    image: heroArtImage,
    filter: 'none',
    primaryColor: '#1B1426',
    accentColor: '#F5D67B',
    ownerName: heroName,
    theme: 'Visual original',
    rarity: 'comum',
    kind: 'hero',
  };
  const dragonArt = dragonSkin ? skinArtFor(dragonSkin.id) : null;
  const intensity = RARITY_INTENSITY[heroArt.rarity] ?? 0.5;
  const emberCount = Math.max(3, Math.round(EMBERS.length * intensity));

  return (
    <div
      data-lobby-skin-showcase=""
      role="dialog"
      aria-label="Santuário da skin aplicada no lobby"
      className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-[#06040B] p-3"
    >
      {/* Fundo gótico desfocado: a própria pintura, borrada e escura */}
      <img
        src={heroArt.image}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full scale-125 select-none object-cover opacity-45 blur-2xl brightness-[0.55]"
        style={{ filter: `${heroArt.filter} blur(24px) brightness(0.55)` }}
      />
      <span
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 38%, ${heroArt.accentColor}${Math.round(
            intensity * 64
          )
            .toString(16)
            .padStart(2, '0')}, transparent 62%), linear-gradient(to bottom, rgba(6,4,11,0.55), transparent 30%, transparent 62%, rgba(6,4,11,0.88))`,
        }}
        aria-hidden="true"
      />

      <div className="relative mx-auto flex w-full max-w-3xl items-center justify-between gap-2 pb-2">
        <div className="min-w-0">
          <p className="font-display text-sm font-extrabold tracking-wide text-amber-100">
            Santuário da Skin
          </p>
          <p className="truncate text-[11px] font-semibold text-slate-300">
            {heroSkin
              ? heroSkin.name
              : `${heroName} — visual original, sem skin equipada`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="darkoria-btn-press flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-amber-400/45 bg-black/60 px-3 text-[11px] font-bold text-amber-100 cursor-pointer"
          aria-label="Fechar o santuário da skin e voltar à arte pintada do lobby"
        >
          <X className="h-4 w-4" />
          Voltar à arte
        </button>
      </div>

      <div className="relative mx-auto min-h-0 w-full max-w-3xl flex-1">
        {/* Brasas atrás do altar */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {EMBERS.slice(0, emberCount).map((ember, i) => (
            <span
              key={i}
              className="animate-darkoria-ember absolute rounded-full"
              style={{
                left: ember.left,
                bottom: ember.bottom,
                width: ember.size,
                height: ember.size,
                background: heroArt.accentColor,
                boxShadow: `0 0 ${6 + intensity * 10}px ${heroArt.accentColor}`,
                opacity: 0,
                animationDelay: ember.delay,
                animationDuration: ember.duration,
              }}
            />
          ))}
        </div>

        {/* Halo atrás da pintura, respirando na cor da skin */}
        <span
          className="animate-darkoria-halo pointer-events-none absolute left-1/2 top-[42%] aspect-square w-[min(88vw,520px)] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background: `radial-gradient(circle, transparent 52%, ${heroArt.accentColor}${Math.round(
              intensity * 120
            )
              .toString(16)
              .padStart(2, '0')} 68%, transparent 78%)`,
            opacity: 0.35 + intensity * 0.65,
          }}
          aria-hidden="true"
        />
        {/* Aura suave respirando sobre o altar */}
        <span
          className="animate-darkoria-breathe pointer-events-none absolute left-1/2 top-[42%] aspect-square w-[min(96vw,580px)] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background: `radial-gradient(circle, ${heroArt.primaryColor}${Math.round(
              intensity * 90
            )
              .toString(16)
              .padStart(2, '0')}, transparent 65%)`,
            mixBlendMode: 'screen',
          }}
          aria-hidden="true"
        />

        {/* Altar: a pintura oficial vestindo a skin, viva e suave —
            respiração do herói, deriva de luz de capa/cabelo e brilho
            da arma, sem deformar a pintura (pedido do dono). */}
        <div className="animate-darkoria-rise absolute inset-x-0 top-0 bottom-16 mx-auto w-[min(92vw,460px)]">
          <div className="animate-darkoria-alive-hero relative h-full w-full">
            <SkinArtwork
              art={heroArt}
              name={heroSkin ? heroSkin.name : heroName}
              showTheme={false}
              className="h-full w-full shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
            />
            {/* Capa/cabelo: luz suave derivando sobre a pintura */}
            <span
              className="animate-darkoria-cape-drift pointer-events-none absolute inset-y-0 left-[18%] w-[46%] rounded-[50%]"
              style={{
                background: `linear-gradient(100deg, transparent, ${heroArt.accentColor}30, transparent)`,
                mixBlendMode: 'screen',
                filter: 'blur(14px)',
              }}
              aria-hidden="true"
            />
            {/* Brilho da arma pulsando */}
            <span
              className="animate-darkoria-weapon-glint pointer-events-none absolute right-[16%] top-[30%] aspect-square w-[34%] rounded-full"
              style={{
                background: `radial-gradient(circle, ${heroArt.accentColor}66, transparent 68%)`,
                mixBlendMode: 'screen',
              }}
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Círculo ritual na base do altar */}
        <div
          className="pointer-events-none absolute bottom-8 left-1/2 h-16 w-[min(84vw,420px)] -translate-x-1/2"
          aria-hidden="true"
        >
          <span
            className="absolute inset-0 rounded-[50%] border-2"
            style={{
              borderColor: `${heroArt.accentColor}${Math.round(intensity * 170)
                .toString(16)
                .padStart(2, '0')}`,
              boxShadow: `0 0 ${18 + intensity * 26}px ${heroArt.accentColor}66, inset 0 0 24px ${heroArt.accentColor}44`,
            }}
          />
          <span
            className="animate-darkoria-spin absolute inset-2 rounded-[50%] border border-dashed"
            style={{ borderColor: `${heroArt.accentColor}88` }}
          />
        </div>

        {/* Placa da skin sobre a base */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-1 text-center">
          <div className="flex flex-wrap items-center justify-center gap-1.5 pb-1.5">
            <span
              className="rounded-md border bg-black/70 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest backdrop-blur-sm"
              style={{
                color: heroArt.accentColor,
                borderColor: `${heroArt.accentColor}66`,
              }}
            >
              {heroName} · {heroArt.theme}
            </span>
            {heroSkin && (
              <span className="rounded-md border border-amber-400/50 bg-black/70 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-200 backdrop-blur-sm">
                {RARITY_LABEL[heroSkin.rarity] ?? heroSkin.rarity}
              </span>
            )}
            {heroSkin?.collection && (
              <span className="rounded-md border border-purple-400/50 bg-black/70 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-purple-200 backdrop-blur-sm">
                {heroSkin.collection}
              </span>
            )}
          </div>
          <p className="font-display text-xl font-extrabold leading-tight text-amber-50 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {heroSkin ? heroSkin.name : heroName}
          </p>
          <p className="text-[11px] font-semibold text-slate-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {heroSkin
              ? 'Arte pintada oficial vestindo a skin — só visual, nunca poder.'
              : 'Equipe uma skin na tela de Skins para vê-la aqui.'}
          </p>
        </div>

        {/* Dragão em par, também em arte pintada */}
        {dragonArt && dragonSkin && (
          <div className="animate-darkoria-alive-dragon absolute right-1 top-1 w-[32%] max-w-[170px]">
            {/* Dragão respirando: brilho suave atrás do retrato */}
            <span
              className="animate-darkoria-breathe pointer-events-none absolute -inset-3 rounded-full"
              style={{
                background: `radial-gradient(circle, ${dragonArt.accentColor}55, transparent 68%)`,
                mixBlendMode: 'screen',
              }}
              aria-hidden="true"
            />
            <SkinArtwork
              art={dragonArt}
              name={dragonSkin.name}
              showTheme={false}
              className="aspect-[4/3] w-full"
            />
            <p className="pt-1 text-right text-[10px] font-bold leading-tight text-amber-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {dragonName ?? dragonSkin.dragonName}
              <span className="block font-semibold text-slate-300">
                {dragonSkin.name}
              </span>
            </p>
          </div>
        )}
      </div>

      <div className="relative mx-auto flex w-full max-w-3xl items-center justify-between gap-2 pt-2">
        <p className="text-[11px] font-medium text-slate-300">
          A arte pintada do lobby e o giro 360 continuam atrás
        </p>
        {onOpenSkins && (
          <button
            type="button"
            onClick={onOpenSkins}
            className="darkoria-btn-press flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-amber-400/45 bg-black/60 px-3 text-[11px] font-bold text-amber-100 cursor-pointer"
            aria-label="Abrir a tela de Skins"
          >
            <Palette className="h-4 w-4" />
            Trocar skin
          </button>
        )}
      </div>
    </div>
  );
}
