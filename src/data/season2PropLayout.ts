/**
 * Layout determinístico dos props grandes decorativos da Temporada 2
 * (rochas de obsidiana, picos, cristais de gelo, árvores, obeliscos).
 *
 * O visual 3D desenha exatamente nestes pontos e a colisão usa os mesmos
 * pontos — sem isso o chefe territorial entrava dentro da pedra preta do
 * Abismo do Magma, porque a rocha era só enfeite, sem colisor.
 */
export interface Season2PropPlacement {
  xPct: number;
  yPct: number;
  /** Escala visual do prop (mesma usada pelo desenho 3D). */
  scale: number;
  /** Raio de colisão na base, em metros. */
  radiusM: number;
}

function rng(seedInput: number): () => number {
  let s = seedInput >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface PropSpec {
  count: number;
  seed: number;
  scaleMin: number;
  scaleMax: number;
  radiusPerScale: number;
  /** Afasta dos caminhos cardeais e do centro (praça/portal). */
  clearRoads: boolean;
}

const SPECS: Record<string, PropSpec> = {
  // Cristais de gelo das Cristas de Kryonis.
  s2_01: { count: 24, seed: 1101, scaleMin: 0.8, scaleMax: 1.5, radiusPerScale: 1.5, clearRoads: true },
  // Rochas de obsidiana do Abismo do Magma (a pedra preta da foto).
  s2_02: { count: 24, seed: 2202, scaleMin: 1.1, scaleMax: 2.5, radiusPerScale: 1.75, clearRoads: true },
  // Picos da Cordilheira Titânica.
  s2_03: { count: 22, seed: 3303, scaleMin: 0.9, scaleMax: 1.5, radiusPerScale: 2.4, clearRoads: true },
  // Troncos mortos do Pântano da Neblina.
  s2_05: { count: 26, seed: 5505, scaleMin: 0.9, scaleMax: 1.3, radiusPerScale: 0.85, clearRoads: true },
  // Obeliscos das Dunas de Solaris-Khan.
  s2_09: { count: 14, seed: 9909, scaleMin: 0.9, scaleMax: 1.2, radiusPerScale: 1.15, clearRoads: true },
  // Árvores colossais da Floresta Ancestral.
  s2_10: { count: 40, seed: 10110, scaleMin: 0.85, scaleMax: 1.8, radiusPerScale: 0.8, clearRoads: true },
  // Árvores da Mata Inexplorada de Veridia.
  s2_14: { count: 34, seed: 14114, scaleMin: 0.9, scaleMax: 1.4, radiusPerScale: 0.8, clearRoads: true },
};

const cache = new Map<string, Season2PropPlacement[]>();

export function season2PropLayout(tileId: string): Season2PropPlacement[] {
  const spec = SPECS[tileId];
  if (!spec) return [];
  const cached = cache.get(tileId);
  if (cached) return cached;
  const rand = rng(spec.seed);
  const out: Season2PropPlacement[] = [];
  let attempts = 0;
  while (out.length < spec.count && attempts < spec.count * 30) {
    attempts++;
    const xPct = 0.1 + rand() * 0.8;
    const yPct = 0.1 + rand() * 0.8;
    const scale = spec.scaleMin + rand() * (spec.scaleMax - spec.scaleMin);
    // Centro livre (praça, portal, chefe patrulhando) e caminhos livres
    // para a perseguição não travar atrás de pedra.
    if (Math.hypot(xPct - 0.5, yPct - 0.5) < 0.085) continue;
    if (spec.clearRoads && (Math.abs(xPct - 0.5) < 0.045 || Math.abs(yPct - 0.5) < 0.045)) continue;
    const radiusM = scale * spec.radiusPerScale;
    // Props não nascem grudados uns nos outros.
    if (out.some((p) => Math.hypot(p.xPct - xPct, p.yPct - yPct) < 0.035)) continue;
    out.push({ xPct, yPct, scale, radiusM });
  }
  cache.set(tileId, out);
  return out;
}
