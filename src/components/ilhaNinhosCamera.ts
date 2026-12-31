/**
 * Câmera, composição e desempenho da Ilha dos Cinco Ninhos Vazios.
 *
 * Só configuração e funções puras: não lê save, não muda progresso e não
 * rebaixa a textura do dragão/personagem (arte original sempre; o preset
 * eco corta partícula, blur, sombra e parallax — nunca o personagem).
 * Enquadramento mirando a T3: herói/dragão no terço inferior central,
 * HUD nas bordas, centro da cena livre.
 */

export type IlhaOrientation = 'retrato' | 'paisagem';
export type IlhaQualityTier = 'alto' | 'eco';
export type IlhaMotion = 'completo' | 'reduzido';

/** Retângulo em % da tela (0–100). */
export interface IlhaRectPct {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface IlhaCameraFrame {
  orientation: IlhaOrientation;
  /** Zoom da cena de fundo (transform: scale). */
  sceneScale: number;
  /** Ponto focal herói/dragão em % — origem do zoom e do object-position. */
  focalX: number;
  focalY: number;
  /** Linha do horizonte em % da altura (céu acima, terreno abaixo). */
  horizonY: number;
  objectPosition: string;
  transformOrigin: string;
  /** Zona que nenhum HUD pode cobrir: onde herói/dragão ficam. */
  heroSafeZone: IlhaRectPct;
  /** Véu sobre a cena: claro o bastante, sem apagar o terreno. */
  veilTopOpacity: number;
  veilBottomOpacity: number;
  sceneBrightness: number;
}

export interface IlhaHudZone {
  /** CSS pronto para position:absolute (ou fixed) do bloco. */
  style: Record<string, string>;
  maxHeight: string;
}

export interface IlhaHudLayout {
  orientation: IlhaOrientation;
  /** Cabeçalho compacto (voltar + título). */
  header: IlhaHudZone;
  /** Cartão do objetivo. */
  objective: IlhaHudZone;
  /** Botões de ação (polegar). */
  actions: IlhaHudZone;
  /** Retrato do dragão (canto, fora da zona segura). */
  dragonPortrait: IlhaHudZone;
  heroSafeZone: IlhaRectPct;
  /** Altura mínima de toque (px). */
  minTouchPx: 48;
}

export interface IlhaQualityPreset {
  tier: IlhaQualityTier;
  motion: IlhaMotion;
  /** Teto de partículas vivas (brasas). 0 = nenhuma. */
  maxParticles: number;
  /** Duração base da animação das brasas (s); 0 = parado. */
  particleDurationS: number;
  /** Pulso do nó atual / brilhos animados. */
  pulseEnabled: boolean;
  /** Parallax da cena em px (0 no eco/reduzido). */
  parallaxPx: number;
  /** backdrop-blur dos painéis em px (0 no eco: caro no A25). */
  backdropBlurPx: number;
  /** Blur de sombra/glow em px. */
  shadowBlurPx: number;
  /** Filtros CSS sobre arte (hue/brightness) — fora no eco. */
  imageFiltersEnabled: boolean;
  /** Transições de barra/HP em ms (0 no reduzido). */
  transitionMs: number;
  /** Teto de DPR para canvas/cena (não afeta textura do personagem). */
  maxDevicePixelRatio: number;
  /** Camadas com will-change simultâneas. */
  maxWillChangeLayers: number;
}

export interface IlhaDeviceSignals {
  /** profile.settings.performanceMode ('mobile_eco' força eco). */
  performanceMode?: string | null;
  prefersReducedMotion?: boolean;
  hardwareConcurrency?: number | null;
  /** navigator.deviceMemory (GB), quando existir. */
  deviceMemoryGb?: number | null;
}

/* ------------------------------------------------------------------ */
/* Orientação e enquadramento                                          */
/* ------------------------------------------------------------------ */

export function getIlhaOrientation(width: number, height: number): IlhaOrientation {
  return width > height ? 'paisagem' : 'retrato';
}

/**
 * Enquadramento por orientação. Retrato aproxima mais (cena vertical,
 * herói grande); paisagem abre o campo (ilha larga, horizonte alto).
 * Eco reduz um pouco o zoom: menos upscale, menos preenchimento de tela.
 */
export function getIlhaCameraFrame(
  width: number,
  height: number,
  tier: IlhaQualityTier = 'alto'
): IlhaCameraFrame {
  const orientation = getIlhaOrientation(width, height);
  const eco = tier === 'eco';
  if (orientation === 'retrato') {
    // 390×844: herói/dragão no centro-baixo; objetivo em cima, ações embaixo.
    return {
      orientation,
      sceneScale: eco ? 1.1 : 1.22,
      focalX: 50,
      focalY: 58,
      horizonY: 36,
      objectPosition: '50% 42%',
      transformOrigin: '50% 58%',
      heroSafeZone: { left: 16, top: 34, right: 84, bottom: 74 },
      veilTopOpacity: 0.42,
      veilBottomOpacity: 0.55,
      sceneBrightness: 1.04,
    };
  }
  // 844×390: campo aberto; HUD nas laterais, centro livre p/ herói/dragão.
  return {
    orientation,
    sceneScale: eco ? 1.02 : 1.08,
    focalX: 50,
    focalY: 56,
    horizonY: 40,
    objectPosition: '50% 46%',
    transformOrigin: '50% 56%',
    heroSafeZone: { left: 30, top: 26, right: 70, bottom: 84 },
    veilTopOpacity: 0.36,
    veilBottomOpacity: 0.48,
    sceneBrightness: 1.04,
  };
}

/** Estilo pronto da imagem/cena de fundo (arte do terreno, não do herói). */
export function getIlhaSceneStyle(frame: IlhaCameraFrame): Record<string, string> {
  return {
    objectPosition: frame.objectPosition,
    transform: `scale(${frame.sceneScale})`,
    transformOrigin: frame.transformOrigin,
    filter: `brightness(${frame.sceneBrightness})`,
  };
}

/* ------------------------------------------------------------------ */
/* HUD: bordas seguras, centro livre                                   */
/* ------------------------------------------------------------------ */

const SAFE = {
  top: 'env(safe-area-inset-top, 0px)',
  right: 'env(safe-area-inset-right, 0px)',
  bottom: 'env(safe-area-inset-bottom, 0px)',
  left: 'env(safe-area-inset-left, 0px)',
} as const;

/**
 * Posições do HUD fora da zona segura do herói/dragão, com safe-area
 * (notch em paisagem) e teto de altura p/ nada cortar em 844×390:
 * em paisagem objetivo vai p/ esquerda e ações p/ direita, em vez de
 * empilhar tudo na vertical (que estoura os 390px de altura).
 */
export function getIlhaHudLayout(orientation: IlhaOrientation): IlhaHudLayout {
  if (orientation === 'retrato') {
    return {
      orientation,
      minTouchPx: 48,
      heroSafeZone: { left: 16, top: 34, right: 84, bottom: 74 },
      header: {
        maxHeight: '14dvh',
        style: {
          top: `calc(${SAFE.top} + 12px)`,
          left: `calc(${SAFE.left} + 16px)`,
          // Reserva o canto do retrato do dragão (64px + respiro).
          right: `calc(${SAFE.right} + 92px)`,
        },
      },
      objective: {
        maxHeight: '13dvh',
        style: {
          top: `calc(${SAFE.top} + 15dvh)`,
          left: `calc(${SAFE.left} + 16px)`,
          right: `calc(${SAFE.right} + 16px)`,
        },
      },
      actions: {
        maxHeight: '24dvh',
        style: {
          bottom: `calc(${SAFE.bottom} + 12px)`,
          left: `calc(${SAFE.left} + 16px)`,
          right: `calc(${SAFE.right} + 16px)`,
        },
      },
      dragonPortrait: {
        maxHeight: '64px',
        style: {
          top: `calc(${SAFE.top} + 12px)`,
          right: `calc(${SAFE.right} + 16px)`,
          width: '64px',
          height: '64px',
        },
      },
    };
  }
  return {
    orientation,
    minTouchPx: 48,
    heroSafeZone: { left: 30, top: 26, right: 70, bottom: 84 },
    header: {
      maxHeight: '64px',
      style: {
        top: `calc(${SAFE.top} + 10px)`,
        left: `calc(${SAFE.left} + 14px)`,
        maxWidth: 'min(340px, 40vw)',
      },
    },
    objective: {
      maxHeight: '34dvh',
      style: {
        top: `calc(${SAFE.top} + 78px)`,
        left: `calc(${SAFE.left} + 14px)`,
        width: 'min(300px, 34vw)',
      },
    },
    actions: {
      maxHeight: '62dvh',
      style: {
        bottom: `calc(${SAFE.bottom} + 12px)`,
        right: `calc(${SAFE.right} + 14px)`,
        width: 'min(300px, 34vw)',
      },
    },
    dragonPortrait: {
      maxHeight: '72px',
      style: {
        top: `calc(${SAFE.top} + 10px)`,
        right: `calc(${SAFE.right} + 14px)`,
        width: '72px',
        height: '72px',
      },
    },
  };
}

/** true se o retângulo (% da tela) invade a zona do herói/dragão. */
export function overlapsIlhaHeroSafeZone(
  rect: IlhaRectPct,
  orientation: IlhaOrientation
): boolean {
  const z = getIlhaHudLayout(orientation).heroSafeZone;
  return rect.left < z.right && rect.right > z.left && rect.top < z.bottom && rect.bottom > z.top;
}

/**
 * Prende um nó do mapa dentro da área útil (círculo + rótulo sem cortar
 * na borda). Ex.: nó em x=88 com rótulo largo volta p/ dentro.
 */
export function clampIlhaNodePosition(
  x: number,
  y: number,
  orientation: IlhaOrientation
): { x: number; y: number } {
  const m = orientation === 'retrato' ? { x: 11, top: 20, bottom: 80 } : { x: 8, top: 24, bottom: 76 };
  return {
    x: Math.min(100 - m.x, Math.max(m.x, x)),
    y: Math.min(m.bottom, Math.max(m.top, y)),
  };
}

/* ------------------------------------------------------------------ */
/* Qualidade por aparelho                                              */
/* ------------------------------------------------------------------ */

/**
 * Alto por padrão (S25 Ultra não é segurado pelo celular fraco).
 * Eco só por escolha do jogador (mobile_eco) ou sinal claro de aparelho
 * fraco. Reduced-motion NÃO rebaixa a imagem: só desliga animação.
 * Obs.: A25 tem núcleos/RAM de sobra p/ enganar detector — quem manda
 * nele é o performanceMode, não adivinhação de modelo.
 */
export function resolveIlhaQuality(signals: IlhaDeviceSignals): {
  tier: IlhaQualityTier;
  motion: IlhaMotion;
} {
  const weak =
    (signals.deviceMemoryGb != null && signals.deviceMemoryGb <= 3) ||
    (signals.hardwareConcurrency != null && signals.hardwareConcurrency <= 4);
  return {
    tier: signals.performanceMode === 'mobile_eco' || weak ? 'eco' : 'alto',
    motion: signals.prefersReducedMotion ? 'reduzido' : 'completo',
  };
}

export function getIlhaQualityPreset(
  tier: IlhaQualityTier,
  motion: IlhaMotion = 'completo'
): IlhaQualityPreset {
  const reduced = motion === 'reduzido';
  if (tier === 'eco') {
    // A25: bonito e leve — sem blur de fundo, sem filtro, pouca partícula.
    return {
      tier,
      motion,
      maxParticles: reduced ? 0 : 6,
      particleDurationS: reduced ? 0 : 10,
      pulseEnabled: false,
      parallaxPx: 0,
      backdropBlurPx: 0,
      shadowBlurPx: 8,
      imageFiltersEnabled: false,
      transitionMs: reduced ? 0 : 150,
      maxDevicePixelRatio: 1.5,
      maxWillChangeLayers: 1,
    };
  }
  // Gama alta: premium completo; reduzido mantém a arte, para o movimento.
  return {
    tier,
    motion,
    maxParticles: reduced ? 0 : 28,
    particleDurationS: reduced ? 0 : 7,
    pulseEnabled: !reduced,
    parallaxPx: reduced ? 0 : 10,
    backdropBlurPx: 12,
    shadowBlurPx: 30,
    imageFiltersEnabled: true,
    transitionMs: reduced ? 0 : 300,
    maxDevicePixelRatio: 2,
    maxWillChangeLayers: 3,
  };
}

/* ------------------------------------------------------------------ */
/* Partículas determinísticas e variáveis CSS                          */
/* ------------------------------------------------------------------ */

export interface IlhaEmberSpec {
  leftPct: number;
  sizePx: number;
  delayS: number;
  durationS: number;
}

/** Brasas com posição fixa (sem Math.random: não muda a cada render). */
export function getIlhaEmbers(preset: IlhaQualityPreset): IlhaEmberSpec[] {
  return Array.from({ length: preset.maxParticles }, (_, i) => ({
    leftPct: (i * 71 + 13) % 100,
    sizePx: 3 + (i % 3),
    delayS: (i % 7) * 0.9,
    durationS: preset.particleDurationS + (i % 4),
  }));
}

/** Variáveis CSS p/ a tela consumir sem recalcular nada no render. */
export function ilhaCameraCssVars(
  frame: IlhaCameraFrame,
  preset: IlhaQualityPreset
): Record<string, string> {
  return {
    '--ilha-scene-scale': String(frame.sceneScale),
    '--ilha-focal-x': `${frame.focalX}%`,
    '--ilha-focal-y': `${frame.focalY}%`,
    '--ilha-horizon-y': `${frame.horizonY}%`,
    '--ilha-veil-top': String(frame.veilTopOpacity),
    '--ilha-veil-bottom': String(frame.veilBottomOpacity),
    '--ilha-backdrop-blur': `${preset.backdropBlurPx}px`,
    '--ilha-shadow-blur': `${preset.shadowBlurPx}px`,
    '--ilha-transition-ms': `${preset.transitionMs}ms`,
    '--ilha-parallax': `${preset.parallaxPx}px`,
  };
}
