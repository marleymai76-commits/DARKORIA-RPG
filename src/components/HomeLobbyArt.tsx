import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { HEROES, HERO_MAP, OFFICIAL_HOME_BG_URL } from '../data/heroes';
import type { GameSettings, HeroId } from '../types/game';
import {
  angleBlendWeights,
  LOBBY_ART_ANGLE_KEYS,
  normalizeAnglePosition,
  type LobbyArtAngleKey,
} from './lobbySpinGesture';
import { isEcoPerformanceMode } from '../game/three/webglCapability';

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
 * Giro 360° com arte (2026-12-25): 12 ângulos por herói, passos de 30°,
 * para o arrasto dar a volta completa sem sair da arte pintada:
 *   frontal · _r1 30° · _d1 60° · _d2 perfil dir. · _r4 120° · _r5 150° ·
 *   _b costas · _l5 210° · _l4 240° · _e2 perfil esq. · _e1 300° · _l1 330°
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

/**
 * Cena paisagem dedicada (dono 2026-12-30, foto do lobby deitado):
 * a arte retrato em cover virava close-up gigante e cortava herói e
 * dragão. A cena deitada é outra composição pintada 16:9 — herói
 * menor de corpo inteiro, dragão inteiro atrás, castelinho ao fundo.
 * Morvan ainda não tem cena paisagem: cai para retrato inteiro
 * (contain) sobre o castelo oficial, nunca cover ampliado.
 */
export const LOBBY_LANDSCAPE_ART_URLS: Partial<Record<HeroId, string>> = {
  kael: '/assets/images/lobby_kael_landscape.webp',
  lunara: '/assets/images/lobby_lunara_landscape.webp',
  ryker: '/assets/images/lobby_ryker_landscape.webp',
  theron: '/assets/images/lobby_theron_landscape.webp',
};

/** Cena paisagem do herói, ou null quando ainda não existe. */
export function getLobbyArtLandscapeUrl(heroId: HeroId): string | null {
  return LOBBY_LANDSCAPE_ART_URLS[heroId] ?? null;
}

/**
 * Fundo/personagem de reserva do lobby (regressão 2026-12-25, 3ª vez):
 * as artes estavam no ar (60/60, 200 image/webp), mas no aparelho do
 * jogador a frontal não pintava — resposta quebrada presa no cache
 * (HTTP imutável/service worker) ou decodificação que nunca termina.
 * O código antigo só avisava `onArtError` (que ninguém escutava) e o
 * lobby abria roxo vazio para sempre. Agora: (1) a reserva — fundo
 * gótico oficial + retrato do herói, que já está no cache do avatar —
 * fica VISÍVEL por baixo da frontal até ela carregar; (2) erro ou
 * demora da frontal dispara nova tentativa com query (`?r=N`), que
 * fura o cache envenenado; (3) se tudo falhar, a reserva continua na
 * tela. O lobby nunca abre vazio.
 */
export const LOBBY_RESERVE_BG_URL = OFFICIAL_HOME_BG_URL;
export const LOBBY_FRONTAL_MAX_RETRIES = 2;
export const LOBBY_FRONTAL_WATCHDOG_MS = 7000;

/** URL de nova tentativa da arte, furando cache HTTP/SW envenenado. */
export function getLobbyArtRetryUrl(url: string, attempt: number): string {
  return attempt > 0 ? `${url}?r=${attempt}` : url;
}

/** Retrato de reserva do herói (mesma arte do avatar do lobby). */
export function getLobbyReservePortraitUrl(heroId: HeroId): string {
  return (
    HERO_MAP[heroId]?.portraitUrl ??
    HERO_MAP[FALLBACK_HERO_ID].portraitUrl
  );
}

/** Sufixo de arquivo de cada ângulo (frontal = arquivo base, sem sufixo). */
const ANGLE_FILE_SUFFIX: Record<LobbyArtAngleKey, string> = {
  frontal: '',
  r1: '_r1',
  d1: '_d1',
  d2: '_d2',
  r4: '_r4',
  r5: '_r5',
  b: '_b',
  l5: '_l5',
  l4: '_l4',
  e2: '_e2',
  e1: '_e1',
  l1: '_l1',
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

/**
 * Variante leve p/ celular (640px, gerada por
 * scripts/generate-lobby-mobile-art.py no workflow): ~90 KB e ~2,8 MB de
 * bitmap contra ~185 KB / ~5,1 MB da cena 864x1536.
 *
 * DESLIGADA em 2026-12-25 (lobby roxo vazio): os arquivos `_m` nunca
 * foram gerados (o workflow não rodou depois do PR #18) e a Vercel
 * responde 404 com `Cache-Control: immutable` de 1 ano — quem já pediu
 * o `_m` pode ter o 404 preso no cache do celular. Por isso o lobby
 * NÃO pede mais `_m`: usa direto a arte cheia, que existe. Se um dia a
 * variante voltar, precisa de sufixo NOVO (não `_m`), senão o cache
 * imutável do 404 continua valendo nos aparelhos que já abriram o jogo.
 */
export function getLobbyArtMobileUrl(url: string): string {
  return url.replace(/\.webp$/, '_m.webp');
}

/**
 * Variante leve desligada (ver nota em `getLobbyArtMobileUrl`): sempre
 * `false` até os arquivos existirem com um sufixo novo. A assinatura
 * fica para reativar sem mexer nos chamadores.
 */
export function shouldUseLobbyMobileArt(
  viewportWidth: number,
  performanceMode: GameSettings['performanceMode']
): boolean {
  void viewportWidth;
  void performanceMode;
  return false;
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
  // 'auto' em celular fraco resolve para eco: sem brasas (auditoria beta).
  if (isEcoPerformanceMode(performanceMode)) return 0;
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
  size: 3.5 + ((i * 7) % 4),
  delay: `${((i * 13) % 40) / 10}s`,
  duration: `${6.6 + ((i * 11) % 30) / 10}s`,
  warm: i % 3 !== 2,
}));

interface ArtLayerProps {
  url: string;
  /** Opacidade da camada (crossfade entre heróis/ângulos). */
  opacity: number;
  /** Variante leve 640px no celular (cai para a cheia se ela faltar). */
  useMobileArt?: boolean;
  isLandscape?: boolean;
  /** Cena paisagem dedicada 16:9 (cover sem ampliar retrato). */
  landscapeArt?: boolean;
  /** Preenchimento vivo dos lados: só a camada frontal (blur único). */
  showFill?: boolean;
  /** Só a frontal compete por banda/decodificação; ângulos são baixos. */
  priority?: 'high' | 'low';
  /** Tingimento da skin equipada sobre a arte pintada (sem deformar). */
  skinFilter?: string;
  onLoad?: () => void;
  onError?: () => void;
}

/**
 * Uma camada de arte. Em retrato a cena cobre a tela (object-fit: cover,
 * ancorada em 50%/40%). Em paisagem/desktop a arte entra inteira
 * (contain) sobre um preenchimento desfocado dela mesma.
 * Memoizada: o giro re-renderiza o palco a cada quadro, mas camadas com
 * as mesmas props não precisam redesenhar.
 */
const ArtLayer = memo(function ArtLayer({
  url,
  opacity,
  useMobileArt = false,
  isLandscape = false,
  landscapeArt = false,
  showFill = false,
  priority = 'low',
  skinFilter,
  onLoad,
  onError,
}: ArtLayerProps) {
  // Fallback irreversível POR URL: guarda para qual arte a variante
  // leve já falhou. Sem efeito de reset — resetar em [url, useMobileArt]
  // podia desfazer o fallback e voltar a pedir o arquivo quebrado.
  const [failedMobileUrl, setFailedMobileUrl] = useState<string | null>(null);
  const fellBack = failedMobileUrl === url;
  const src = useMobileArt && !fellBack ? getLobbyArtMobileUrl(url) : url;
  // Regressão 2026-12-24 (lobby roxo vazio): com o service worker, a arte
  // pode vir do cache e terminar de carregar ANTES de o React ligar o
  // onLoad. Conferir `complete` no ref fecha a corrida.
  const imgRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    if (img.complete && img.naturalWidth > 0) {
      onLoad?.();
      return;
    }
    // Regressão 2026-12-25 (lobby roxo vazio pelo link): o erro também
    // pode terminar ANTES de o React ligar o onError — ex.: 404 da
    // variante `_m` servido do cache imutável. `complete` com
    // `naturalWidth === 0` é imagem já quebrada: cai para a arte cheia
    // em vez de ficar vazia para sempre.
    if (img.complete && img.naturalWidth === 0) {
      if (useMobileArt && !fellBack) {
        setFailedMobileUrl(url);
      } else {
        onError?.();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);
  const handleError = () => {
    if (useMobileArt && !fellBack) {
      setFailedMobileUrl(url);
      return;
    }
    onError?.();
  };
  return (
    <div
      className="absolute inset-0"
      style={{
        opacity,
        visibility: opacity <= 0 ? 'hidden' : 'visible',
        // Sem transform: escala 1,03 + parallax fracionário reamostravam
        // a arte a cada quadro do giro e borravam (relato 2026-12-26).
        transform: 'none',
      }}
    >
      {isLandscape && showFill && !landscapeArt && (
        <img
          src={LOBBY_RESERVE_BG_URL}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          onError={handleError}
          // Preenchimento vivo da própria arte (cover, escala 1.12 no
          // CSS): arquitetura reconhecível nos lados. Blur único e por
          // aparelho no CSS — desligado no eco/A25, mantido no alto/S25.
          className="lobby-art-fill lobby-art-castle absolute inset-0 h-full w-full object-cover object-center"
        />
      )}
      <img
        ref={imgRef}
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        fetchPriority={priority}
        onLoad={onLoad}
        onError={handleError}
        // Deitado: a arte é vertical; cover cortava o herói (foto do
        // dono 2026-12-28). Contain mostra o herói inteiro e grande,
        // na altura toda da tela, e o preenchimento desfocado atrás
        // cobre os lados — tela cheia sem cortar, igual ao vídeo.
        className={`lobby-art-main absolute inset-0 h-full w-full object-cover object-[50%_40%] landscape:object-center ${landscapeArt ? 'lobby-art-landscape' : 'lobby-art-portrait-fallback'}`}
        style={{
          filter: `${skinFilter ? `${skinFilter} ` : ''}brightness(1.2) saturate(1.22) contrast(1.1)`,
        }}
      />
    </div>
  );
});

/**
 * Reserva visível do lobby: fundo gótico oficial + retrato do herói no
 * centro. Fica por baixo da arte frontal até ela carregar — se a frontal
 * falhar/demorar (cache envenenado, rede lenta), o jogador vê o
 * personagem, nunca o roxo vazio. Cada imagem da reserva também tenta
 * de novo furando o cache se a primeira falhar.
 */
function LobbyReserveArt({ heroId }: { heroId: HeroId }) {
  const [bgAttempt, setBgAttempt] = useState(0);
  const [portraitAttempt, setPortraitAttempt] = useState(0);
  return (
    <div className="absolute inset-0" data-lobby-reserve={heroId}>
      <img
        src={getLobbyArtRetryUrl(LOBBY_RESERVE_BG_URL, bgAttempt)}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        fetchPriority="low"
        onError={() => {
          if (bgAttempt < LOBBY_FRONTAL_MAX_RETRIES) {
            setBgAttempt(bgAttempt + 1);
          }
        }}
        className="absolute inset-0 h-full w-full object-cover object-center brightness-[1.02]"
      />
      <img
        src={getLobbyArtRetryUrl(
          getLobbyReservePortraitUrl(heroId),
          portraitAttempt
        )}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        fetchPriority="low"
        onError={() => {
          if (portraitAttempt < LOBBY_FRONTAL_MAX_RETRIES) {
            setPortraitAttempt(portraitAttempt + 1);
          }
        }}
        className="absolute left-1/2 top-[46%] aspect-square w-[min(74vw,430px)] -translate-x-1/2 -translate-y-1/2 object-cover"
        style={{
          maskImage:
            'radial-gradient(ellipse 72% 72% at 50% 46%, black 58%, transparent 98%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 72% 72% at 50% 46%, black 58%, transparent 98%)',
        }}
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
  /** Arrastando agora: pausa as brasas para o gesto ficar leve. */
  spinning?: boolean;
  /** Chamado quando a arte frontal falha ao carregar (ex.: arquivo ausente). */
  onArtError?: (heroId: HeroId) => void;
  /** Skin equipada do herói: tingimento + brilho sobre a arte pintada. */
  skinFilter?: string;
  skinAccentColor?: string;
  skinName?: string;
}

export function HomeLobbyArt({
  heroId,
  performanceMode,
  anglePosition = 0,
  preloadAngles = false,
  spinning = false,
  onArtError,
  skinFilter,
  skinAccentColor,
  skinName,
}: HomeLobbyArtProps) {
  // Última arte que terminou de carregar: fica por baixo durante a troca de
  // herói para o crossfade não piscar o fundo vazio.
  const [loadedHeroId, setLoadedHeroId] = useState<HeroId | null>(null);
  const currentLoaded = loadedHeroId === heroId;
  // Nova tentativa da frontal furando cache envenenado (ver reserva).
  const [frontalAttempt, setFrontalAttempt] = useState(0);
  const [frontalFailedHeroId, setFrontalFailedHeroId] =
    useState<HeroId | null>(null);
  const frontalFailed = frontalFailedHeroId === heroId && !currentLoaded;
  useEffect(() => {
    setFrontalAttempt(0);
    setFrontalFailedHeroId(null);
  }, [heroId]);
  const retryOrFailFrontal = () => {
    if (frontalAttempt < LOBBY_FRONTAL_MAX_RETRIES) {
      setFrontalAttempt(frontalAttempt + 1);
    } else if (!currentLoaded) {
      setFrontalFailedHeroId(heroId);
      onArtError?.(heroId);
    }
  };
  // Watchdog: frontal que nem carrega nem erra (decodificação travada,
  // rede pendurada) também dispara nova tentativa — sem isso o lobby
  // ficava roxo vazio esperando para sempre.
  useEffect(() => {
    if (currentLoaded || frontalFailed) return;
    const timer = window.setTimeout(
      retryOrFailFrontal,
      LOBBY_FRONTAL_WATCHDOG_MS
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLoaded, frontalFailed, frontalAttempt, heroId]);
  // Ângulos já carregados/falhos por herói: ângulo que ainda não carregou
  // ou falhou não entra no crossfade — a frontal segue visível por baixo.
  const [loadedAngles, setLoadedAngles] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [failedAngles, setFailedAngles] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const angleLoadStartedRef = useRef<Set<string>>(new Set());
  // Um único listener de orientação/variante para todas as camadas
  // (antes cada ArtLayer registrava o seu matchMedia).
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    landscape:
      typeof window !== 'undefined' &&
      window.matchMedia('(orientation: landscape)').matches,
  }));
  useEffect(() => {
    const onResize = () =>
      setViewport({
        width: window.innerWidth,
        landscape: window.matchMedia('(orientation: landscape)').matches,
      });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const useMobileArt = shouldUseLobbyMobileArt(viewport.width, performanceMode);
  const artUrl = (url: string) =>
    useMobileArt ? getLobbyArtMobileUrl(url) : url;

  // Pré-carrega e PRÉ-DECODIFICA os 11 ângulos do herói selecionado.
  // Antes isso só começava no primeiro arrasto: baixar+decodificar várias
  // imagens 864x1536 competia com o gesto e travava o giro no celular.
  // Agora, depois que a frontal aparece, os ângulos entram um a um em
  // tempo ocioso (requestIdleCallback) com img.decode(), fora do caminho
  // do dedo. `preloadAngles` (primeiro arrasto/botão) acelera sem esperar
  // o idle. Respeita economia de dados e o preset eco.
  useEffect(() => {
    if (!currentLoaded || typeof window === 'undefined') return;
    if (isEcoPerformanceMode(performanceMode) && !preloadAngles) return;
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    if (saveData && !preloadAngles) return;
    let cancelled = false;
    // Vizinhos da frontal primeiro, abrindo o anel até as costas: quem
    // gira pouco usa os primeiros; as costas chegam por último, em idle.
    const queue = (
      ['r1', 'l1', 'd1', 'e1', 'd2', 'e2', 'r4', 'l4', 'r5', 'l5', 'b'] as LobbyArtAngleKey[]
    ).filter(
      (angle) => !angleLoadStartedRef.current.has(`${heroId}:${angle}`)
    );
    const loadNext = () => {
      if (cancelled) return;
      const angle = queue.shift();
      if (!angle) return;
      const key = `${heroId}:${angle}`;
      angleLoadStartedRef.current.add(key);
      const img = new Image();
      img.decoding = 'async';
      img.src = artUrl(getLobbyArtAngleUrl(heroId, angle));
      const done = () => {
        if (cancelled) return;
        setLoadedAngles((prev) => new Set(prev).add(key));
        schedule();
      };
      const fail = () => {
        if (cancelled) return;
        // Variante leve ainda não gerada: tenta a arte cheia uma vez.
        const full = getLobbyArtAngleUrl(heroId, angle);
        if (img.src !== new URL(full, window.location.href).href) {
          img.src = full;
          if (typeof img.decode === 'function') {
            img.decode().then(done, () => {
              if (!cancelled) {
                setFailedAngles((prev) => new Set(prev).add(key));
                schedule();
              }
            });
            return;
          }
        }
        setFailedAngles((prev) => new Set(prev).add(key));
        schedule();
      };
      if (typeof img.decode === 'function') {
        img.decode().then(done, fail);
      } else {
        img.onload = done;
        img.onerror = fail;
      }
    };
    let first = true;
    const schedule = () => {
      if (cancelled || queue.length === 0) return;
      if (preloadAngles) {
        loadNext();
        return;
      }
      // Espera a seleção assentar: pré-carga competindo com a troca de
      // herói era o travamento relatado nas seleções (2026-12-24).
      const delay = first ? 1600 : 500;
      first = false;
      window.setTimeout(() => {
        if (cancelled) return;
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(loadNext, { timeout: 4000 });
        } else {
          loadNext();
        }
      }, delay);
    };
    schedule();
    return () => {
      cancelled = true;
    };
  }, [currentLoaded, preloadAngles, heroId, performanceMode, useMobileArt]);

  // Pré-carrega a arte do próximo herói depois que a atual já apareceu,
  // sem competir com ela nem bloquear a UI. Respeita o modo economia de
  // dados do navegador.
  useEffect(() => {
    if (!currentLoaded || typeof window === 'undefined') return;
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    if (saveData) return;
    const timer = window.setTimeout(() => {
      const next = new Image();
      next.decoding = 'async';
      next.src = artUrl(getLobbyArtUrl(getNextLobbyArtHeroId(heroId)));
      next.decode?.().catch(() => undefined);
    }, 2500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLoaded, heroId, useMobileArt]);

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
      data-lobby-vivo="lobby-vivo-v87"
      data-lobby-art-mode={viewport.landscape ? 'landscape' : 'portrait'}
      data-lobby-skin={skinName ?? undefined}
      data-lobby-perf={performanceMode}
      data-lobby-eco={isEcoPerformanceMode(performanceMode) ? 'true' : undefined}
    >
      {/* Fundo gótico enquanto a arte carrega (ou se ela ainda não existe) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 50% 34%, rgba(124, 58, 237, 0.40) 0%, rgba(127, 29, 29, 0.26) 38%, rgba(13, 9, 24, 0.96) 76%, #05040A 100%)',
        }}
      />

      {/* Reserva visível até a frontal carregar (e para sempre, se ela
          falhar): fundo gótico + retrato do herói, nunca roxo vazio. */}
      {!currentLoaded && <LobbyReserveArt heroId={heroId} />}

      {loadedHeroId && loadedHeroId !== heroId && !frontalFailed && (
        <ArtLayer
          url={
            (viewport.landscape
              ? getLobbyArtLandscapeUrl(loadedHeroId)
              : null) ?? getLobbyArtUrl(loadedHeroId)
          }
          opacity={1}
          useMobileArt={useMobileArt}
          isLandscape={viewport.landscape}
          landscapeArt={
            viewport.landscape &&
            getLobbyArtLandscapeUrl(loadedHeroId) !== null
          }
          skinFilter={skinFilter}
        />
      )}
      {/* Frontal: base do giro, sempre por baixo dos ângulos. Nova
          tentativa muda a URL (?r=N) para furar cache envenenado. */}
      <ArtLayer
        key={`${heroId}-${frontalAttempt}`}
        url={getLobbyArtRetryUrl(
          (viewport.landscape ? getLobbyArtLandscapeUrl(heroId) : null) ??
            getLobbyArtUrl(heroId),
          frontalAttempt
        )}
        opacity={1}
        priority="high"
        useMobileArt={useMobileArt}
        isLandscape={viewport.landscape}
        landscapeArt={
          viewport.landscape && getLobbyArtLandscapeUrl(heroId) !== null
        }
        showFill
        skinFilter={skinFilter}
        onLoad={() => {
          setLoadedHeroId(heroId);
          setFrontalFailedHeroId(null);
        }}
        onError={retryOrFailFrontal}
      />
      {/* Ângulos do giro: crossfade entre vizinhos conforme a posição.
          Só entram os já carregados; o resto degrada para a frontal. */}
      {currentLoaded &&
        !viewport.landscape &&
        LOBBY_ART_ANGLE_KEYS.filter((angle) => angle !== 'frontal').map(
          (angle) => {
            const key = `${heroId}:${angle}`;
            if (!loadedAngles.has(key) || failedAngles.has(key)) return null;
            const weights = angleBlendWeights(anglePosition);
            const rawWeight = weights[angle] ?? 0;
            // Entre dois ângulos não-frontais, o de baixo entra opaco:
            // senão a frontal vazava por baixo do crossfade (fantasma).
            const lowerKey =
              LOBBY_ART_ANGLE_KEYS[Math.floor(normalizeAnglePosition(anglePosition))];
            const weight =
              angle === lowerKey && !('frontal' in weights) && rawWeight > 0
                ? 1
                : rawWeight;
            // Camada fica montada (opacity 0 fora do crossfade): montar/
            // desmontar imagem fullscreen no meio do arrasto causava
            // repaint e travamento ao cruzar de um ângulo para outro.
            return (
              <ArtLayer
                key={key}
                url={getLobbyArtAngleUrl(heroId, angle)}
                opacity={weight}
                useMobileArt={useMobileArt}
                isLandscape={viewport.landscape}
                skinFilter={skinFilter}
                      />
            );
          }
        )}

      {/* Mundo vivo (dono 2026-12-30): respiração da cena, luz nas asas
          do dragão, fumaça ao fundo e silhueta voando longe. Só
          transform/opacity, poucas camadas; eco fica parado e
          reduced-motion desliga tudo no CSS. */}
      <div className="lobby-living" data-lobby-living="v87" aria-hidden="true">
        <span className="lobby-living-smoke lobby-living-smoke-a" />
        <span className="lobby-living-smoke lobby-living-smoke-b" />
        <span className="lobby-living-wing-glow" />
        <span className="lobby-living-hero-glow" />
        <svg className="lobby-living-flyer" viewBox="0 0 64 24" focusable="false">
          <path d="M32 12 L18 4 L22 13 L8 8 L20 16 L28 15 L30 21 L34 15 L44 16 L56 8 L42 13 L46 4 Z" fill="currentColor" />
        </svg>
      </div>

      {/* Técnicas do vídeo também no lobby (pedido do dono, 2026-12-28:
          ele não viu mudança porque as técnicas foram só para a batalha).
          Camadas baratas de gradiente sobre a arte pintada: cor de cinema
          (sombras azuladas + luz quente), halo de eclipse atrás do herói,
          feixes de luz atravessando o salão, brilho pulsante do círculo
          de invocação e reflexo molhado no chão. Sem blend fullscreen
          para não pesar no Galaxy A25; no eco ficam só as camadas paradas
          (sem partículas e sem animação). */}
      <div
        className="absolute inset-0"
        data-lobby-cinema="grade"
        style={{
          background:
            'linear-gradient(180deg, rgba(30, 41, 82, 0.34) 0%, transparent 34%, transparent 62%, rgba(120, 53, 15, 0.30) 100%), radial-gradient(ellipse 70% 46% at 50% 30%, rgba(251, 191, 36, 0.20) 0%, transparent 70%)',
        }}
      />
      <div
        className="animate-darkoria-lobby-halo absolute left-1/2 top-[16%] aspect-square w-[86vmin] -translate-x-1/2 rounded-full"
        data-lobby-cinema="eclipse-halo"
        style={{
          background: `radial-gradient(circle, transparent 52%, ${accent}59 62%, rgba(251, 191, 36, 0.34) 68%, transparent 78%)`,
        }}
      />
      <div
        className="animate-darkoria-lobby-beam absolute -top-[12%] left-[16%] h-[78%] w-[16%] -skew-x-[18deg]"
        data-lobby-cinema="beam"
        style={{
          background:
            'linear-gradient(180deg, rgba(254, 243, 199, 0.34) 0%, rgba(251, 191, 36, 0.14) 55%, transparent 100%)',
        }}
      />
      <div
        className="animate-darkoria-lobby-beam absolute -top-[12%] right-[13%] h-[70%] w-[11%] -skew-x-[18deg]"
        data-lobby-cinema="beam"
        style={{
          background:
            'linear-gradient(180deg, rgba(191, 219, 254, 0.30) 0%, rgba(147, 197, 253, 0.12) 55%, transparent 100%)',
          animationDelay: '2.4s',
        }}
      />
      <div
        className="animate-darkoria-lobby-circle absolute bottom-[4%] left-1/2 h-[24%] w-[92%] -translate-x-1/2 rounded-[50%]"
        data-lobby-cinema="summoning-glow"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(239, 68, 68, 0.42) 0%, rgba(220, 38, 38, 0.26) 46%, transparent 72%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-[30%]"
        data-lobby-cinema="wet-floor"
        style={{
          background:
            'linear-gradient(180deg, transparent 0%, rgba(251, 191, 36, 0.13) 58%, rgba(239, 68, 68, 0.20) 100%)',
        }}
      />

      {/* Brasas visíveis com brilho (CSS; desligadas em mobile_eco e reduced-motion) */}
      {embers.length > 0 && (
        <div
          className="absolute inset-0 overflow-hidden"
          style={spinning ? { visibility: 'hidden' } : undefined}
        >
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
                  boxShadow: `0 0 10px 3px ${color}, 0 0 22px 6px ${color}66`,
                  opacity: 0.95,
                  animationDelay: ember.delay,
                  animationDuration: ember.duration,
                }}
              />
            );
          })}
        </div>
      )}

      {/* Brilho da skin equipada: um halo barato sobre o herói, sem
          animação e sem deformar a arte pintada. */}
      {skinAccentColor && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 62% 48% at 50% 42%, ${skinAccentColor}2E 0%, transparent 68%)`,
          }}
        />
      )}

      {/* Scrim+vinheta num div só (menos composição fullscreen) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 88% 70% at 50% 44%, transparent 42%, rgba(5, 3, 10, 0.44) 100%), linear-gradient(180deg, rgba(6, 4, 12, 0.58) 0%, rgba(10, 7, 20, 0.10) 24%, transparent 52%, rgba(6, 4, 12, 0.62) 86%, rgba(5, 3, 10, 0.88) 100%)',
        }}
      />
    </div>
  );
}
