import { useEffect, useMemo, useState } from 'react';
import { HEROES, HERO_MAP } from '../data/heroes';
import type { GameSettings, HeroId } from '../types/game';

/**
 * Arte pintada do lobby, uma cena por herói.
 *
 * Contrato dos arquivos (entram em `public/assets/images/` via upload
 * manual/workflow, pois binários não sobem pelo conector do GitHub):
 *   lobby_kael.webp, lobby_lunara.webp, lobby_morvan.webp,
 *   lobby_ryker.webp, lobby_theron.webp
 * Cenas verticais retrato (~9:16): herói de corpo inteiro no centro sobre o
 * círculo de invocação vermelho, dragão negro deitado acordado atrás à
 * esquerda (asas dobradas), salão gótico, sem UI/texto.
 *
 * As artes são referenciadas por URL pública (string), nunca por import:
 * o build não quebra enquanto os arquivos ainda não existem — nesse caso o
 * `onError` avisa o MainMenu, que cai para a cena 3D atual (HomeHallStage3D).
 */
export const LOBBY_ART_URLS: Record<HeroId, string> = {
  kael: '/assets/images/lobby_kael.webp',
  lunara: '/assets/images/lobby_lunara.webp',
  morvan: '/assets/images/lobby_morvan.webp',
  ryker: '/assets/images/lobby_ryker.webp',
  theron: '/assets/images/lobby_theron.webp',
};

const FALLBACK_HERO_ID: HeroId = 'kael';

/** URL da arte do herói; ids desconhecidos caem para a arte padrão. */
export function getLobbyArtUrl(heroId: HeroId): string {
  return LOBBY_ART_URLS[heroId] ?? LOBBY_ART_URLS[FALLBACK_HERO_ID];
}

/** Próximo herói na ordem do elenco (para pré-carregar a arte seguinte). */
export function getNextLobbyArtHeroId(heroId: HeroId): HeroId {
  const idx = HEROES.findIndex((h) => h.id === heroId);
  if (idx < 0) return FALLBACK_HERO_ID;
  return HEROES[(idx + 1) % HEROES.length].id;
}

/**
 * Quantidade de brasas flutuantes conforme o preset gráfico.
 * `mobile_eco` desliga as partículas; a animação em si já é desativada
 * globalmente sob `prefers-reduced-motion` (ver `.animate-darkoria-ember`
 * em index.css).
 */
export function resolveLobbyEmberCount(
  performanceMode: GameSettings['performanceMode']
): number {
  switch (performanceMode) {
    case 'mobile_eco':
      return 0;
    case 'balanced':
      return 10;
    case 'high':
      return 18;
    case 'auto':
    default:
      return 14;
  }
}

interface EmberSpec {
  left: string;
  bottom: string;
  size: number;
  delay: string;
  duration: string;
  warm: boolean;
}

// Posições determinísticas (sem Math.random) para não "pular" a cada render.
const EMBER_FIELD: EmberSpec[] = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 53 + 7) % 96}%`,
  bottom: `${(i * 29 + 6) % 46}%`,
  size: 2.5 + ((i * 7) % 3),
  delay: `${((i * 13) % 40) / 10}s`,
  duration: `${6.6 + ((i * 11) % 30) / 10}s`,
  warm: i % 3 !== 2,
}));

interface ArtLayerProps {
  heroId: HeroId;
  visible: boolean;
  onLoad?: () => void;
  onError?: () => void;
}

/**
 * Uma camada de arte. Em retrato a cena cobre a tela (object-fit: cover,
 * ancorada em 50%/40% para preservar cabeça do herói e círculo de
 * invocação em telas mais quadradas). Em paisagem/desktop, cover de uma
 * arte 9:16 mostraria só ~32% da altura e cortaria cabeça/círculo; por
 * isso a arte entra inteira (contain) sobre um preenchimento desfocado
 * dela mesma, que cobre as laterais.
 */
function ArtLayer({ heroId, visible, onLoad, onError }: ArtLayerProps) {
  const url = getLobbyArtUrl(heroId);
  return (
    <div
      className="absolute inset-0 transition-opacity duration-700 ease-out"
      style={{ opacity: visible ? 1 : 0 }}
    >
      {/* Preenchimento lateral desfocado (só paisagem/desktop) */}
      <img
        src={url}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        className="absolute inset-0 hidden h-full w-full scale-110 object-cover object-center opacity-60 blur-2xl brightness-[0.55] saturate-[0.85] landscape:block"
      />
      <img
        src={url}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        fetchPriority="high"
        onLoad={onLoad}
        onError={onError}
        className="absolute inset-0 h-full w-full object-cover object-[50%_40%] landscape:object-contain landscape:object-center"
      />
    </div>
  );
}

export interface HomeLobbyArtProps {
  heroId: HeroId;
  performanceMode: GameSettings['performanceMode'];
  /** Chamado quando a arte do herói falha ao carregar (ex.: arquivo ausente). */
  onArtError?: (heroId: HeroId) => void;
}

export function HomeLobbyArt({ heroId, performanceMode, onArtError }: HomeLobbyArtProps) {
  // Última arte que terminou de carregar: fica por baixo durante a troca de
  // herói para o crossfade não piscar o fundo vazio.
  const [loadedHeroId, setLoadedHeroId] = useState<HeroId | null>(null);
  const currentLoaded = loadedHeroId === heroId;

  // Pré-carrega a arte do próximo herói depois que a atual já apareceu,
  // sem competir com ela nem bloquear a UI. Respeita o modo economia de
  // dados do navegador.
  useEffect(() => {
    if (!currentLoaded || typeof window === 'undefined') return;
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    if (saveData) return;
    const next = new Image();
    next.decoding = 'async';
    next.src = getLobbyArtUrl(getNextLobbyArtHeroId(heroId));
  }, [currentLoaded, heroId]);

  const embers = useMemo(
    () => EMBER_FIELD.slice(0, resolveLobbyEmberCount(performanceMode)),
    [performanceMode]
  );
  const accent = HERO_MAP[heroId]?.accentColor ?? '#F59E0B';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 select-none overflow-hidden bg-[#06040B]"
      aria-hidden="true"
      data-lobby-art={heroId}
    >
      {/* Fundo gótico enquanto a arte carrega (ou se ela ainda não existe) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 50% 34%, rgba(124, 58, 237, 0.40) 0%, rgba(127, 29, 29, 0.26) 38%, rgba(13, 9, 24, 0.96) 76%, #05040A 100%)',
        }}
      />

      {loadedHeroId && loadedHeroId !== heroId && (
        <ArtLayer heroId={loadedHeroId} visible />
      )}
      <ArtLayer
        key={heroId}
        heroId={heroId}
        visible={currentLoaded}
        onLoad={() => setLoadedHeroId(heroId)}
        onError={() => onArtError?.(heroId)}
      />

      {/* Brasas leves (CSS; desligadas em mobile_eco e reduced-motion) */}
      {embers.length > 0 && (
        <div className="absolute inset-0 overflow-hidden">
          {embers.map((ember, idx) => {
            const color = ember.warm ? '#F59E0B' : accent;
            return (
              <span
                key={idx}
                className="animate-darkoria-ember absolute rounded-full"
                style={{
                  left: ember.left,
                  bottom: ember.bottom,
                  width: `${ember.size}px`,
                  height: `${ember.size}px`,
                  backgroundColor: color,
                  boxShadow: `0 0 ${ember.size * 3.5}px ${color}`,
                  animationDelay: ember.delay,
                  animationDuration: ember.duration,
                }}
              />
            );
          })}
        </div>
      )}

      {/* Scrims para legibilidade da UI (topo/rodapé) sem cobrir o herói */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6, 4, 12, 0.72) 0%, rgba(10, 7, 20, 0.18) 24%, rgba(10, 7, 20, 0.10) 52%, rgba(6, 4, 12, 0.78) 86%, rgba(5, 3, 10, 0.95) 100%)',
        }}
      />
      {/* Vinheta lateral/radial */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 88% 70% at 50% 44%, transparent 36%, rgba(5, 3, 10, 0.55) 100%)',
        }}
      />
    </div>
  );
}
