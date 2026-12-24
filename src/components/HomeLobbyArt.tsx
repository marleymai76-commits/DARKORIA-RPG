import { useEffect, useMemo, useRef, useState } from 'react';
import { HEROES, HERO_MAP } from '../data/heroes';
import type { GameSettings, HeroId } from '../types/game';
import {
  angleBlendWeights,
  LOBBY_ART_ANGLE_KEYS,
  type LobbyArtAngleKey,
} from './lobbySpinGesture';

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
 * `onError` avisa o MainMenu, que mostra o fundo gótico (sem cena 3D no
 * lobby; o 3D continua em gameplay).
 *
 * Giro com arte: além da frontal, cada herói tem a mesma cena em
 * três-quartos e perfil dos dois lados, para o arrasto girar o personagem
 * sem sair da arte pintada:
 *   lobby_<heroi>_e1.webp (3/4 esquerda)  lobby_<heroi>_e2.webp (perfil esq.)
 *   lobby_<heroi>_d1.webp (3/4 direita)   lobby_<heroi>_d2.webp (perfil dir.)
 * Ângulo ausente/falho degrada para a frontal, sem quebrar o lobby.
 */
export const LOBBY_ART_URLS: Record<HeroId, string> = {
  kael: '/assets/images/lobby_kael.webp',
  lunara: '/assets/images/lobby_lunara.webp',
  morvan: '/assets/images/lobby_morvan.webp',
  ryker: '/assets/images/lobby_ryker.webp',
  theron: '/assets/images/lobby_theron.webp',
};

const FALLBACK_HERO_ID: HeroId = 'kael';

/** Sufixo de arquivo de cada ângulo (frontal = arquivo base, sem sufixo). */
const ANGLE_FILE_SUFFIX: Record<LobbyArtAngleKey, string> = {
  e2: '_e2',
  e1: '_e1',
  frontal: '',
  d1: '_d1',
  d2: '_d2',
};

/** URL da arte de um ângulo do herói (frontal = `getLobbyArtUrl`). */
export function getLobbyArtAngleUrl(
  heroId: HeroId,
  angle: LobbyArtAngleKey
): string {
  const base = getLobbyArtUrl(heroId);
  return base.replace(/\.webp$/, `${ANGLE_FILE_SUFFIX[angle]}.webp`);
}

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
  url: string;
  /** Opacidade da camada (crossfade entre heróis/ângulos). */
  opacity: number;
  /** Parallax horizontal leve (px) conforme o giro. */
  parallaxPx?: number;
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
function ArtLayer({ url, opacity, parallaxPx = 0, onLoad, onError }: ArtLayerProps) {
  return (
    <div
      className="absolute inset-0"
      style={{
        opacity,
        transform:
          parallaxPx !== 0
            ? `translateX(${parallaxPx}px) scale(1.03)`
            : undefined,
      }}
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
  /**
   * Posição contínua do giro com arte: -2 perfil esquerda, -1 três-quartos
   * esquerda, 0 frontal, 1 três-quartos direita, 2 perfil direita.
   */
  anglePosition?: number;
  /**
   * Pré-carregar os ângulos do herói selecionado. O MainMenu só liga no
   * primeiro arrasto, para não pesar o carregamento inicial do lobby.
   */
  preloadAngles?: boolean;
  /** Chamado quando a arte frontal falha ao carregar (ex.: arquivo ausente). */
  onArtError?: (heroId: HeroId) => void;
}

export function HomeLobbyArt({
  heroId,
  performanceMode,
  anglePosition = 0,
  preloadAngles = false,
  onArtError,
}: HomeLobbyArtProps) {
  // Última arte que terminou de carregar: fica por baixo durante a troca de
  // herói para o crossfade não piscar o fundo vazio.
  const [loadedHeroId, setLoadedHeroId] = useState<HeroId | null>(null);
  const currentLoaded = loadedHeroId === heroId;
  // Ângulos já carregados/falhos por herói: ângulo que ainda não carregou
  // ou falhou não entra no crossfade — a frontal segue visível por baixo.
  const [loadedAngles, setLoadedAngles] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [failedAngles, setFailedAngles] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const angleLoadStartedRef = useRef<Set<string>>(new Set());

  // Pré-carrega os 4 ângulos do herói selecionado sob demanda (primeiro
  // arrasto). Respeita economia de dados; falha só marca o ângulo como
  // indisponível e o giro degrada para a frontal naquele lado.
  useEffect(() => {
    if (!preloadAngles || typeof window === 'undefined') return;
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    if (saveData) return;
    for (const angle of LOBBY_ART_ANGLE_KEYS) {
      if (angle === 'frontal') continue;
      const key = `${heroId}:${angle}`;
      if (angleLoadStartedRef.current.has(key)) continue;
      angleLoadStartedRef.current.add(key);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () =>
        setLoadedAngles((prev) => new Set(prev).add(key));
      img.onerror = () =>
        setFailedAngles((prev) => new Set(prev).add(key));
      img.src = getLobbyArtAngleUrl(heroId, angle);
    }
  }, [preloadAngles, heroId]);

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
        <ArtLayer url={getLobbyArtUrl(loadedHeroId)} opacity={1} />
      )}
      {/* Frontal: base do giro, sempre por baixo dos ângulos. */}
      <ArtLayer
        key={heroId}
        url={getLobbyArtUrl(heroId)}
        opacity={currentLoaded ? 1 : 0}
        parallaxPx={anglePosition * -6}
        onLoad={() => setLoadedHeroId(heroId)}
        onError={() => onArtError?.(heroId)}
      />
      {/* Ângulos do giro: crossfade entre vizinhos conforme a posição.
          Só entram os já carregados; o resto degrada para a frontal. */}
      {currentLoaded &&
        LOBBY_ART_ANGLE_KEYS.filter((angle) => angle !== 'frontal').map(
          (angle) => {
            const key = `${heroId}:${angle}`;
            if (!loadedAngles.has(key) || failedAngles.has(key)) return null;
            const weight = angleBlendWeights(anglePosition)[angle] ?? 0;
            if (weight <= 0) return null;
            return (
              <ArtLayer
                key={key}
                url={getLobbyArtAngleUrl(heroId, angle)}
                opacity={weight}
                parallaxPx={anglePosition * -6}
              />
            );
          }
        )}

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
