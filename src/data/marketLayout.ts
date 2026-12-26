/**
 * Layout compartilhado das barracas de mercado (visual 3D + colisão).
 * Deslocamentos em pixels do motor (32 px = 1 m), relativos ao NPC mercador.
 * rotationY é a rotação no mundo 3D; a frente da barraca aponta para +Z
 * (sul no mapa) quando rotationY = 0.
 */
export interface MarketStallLayout {
  dxPx: number;
  dyPx: number;
  rotationY: number;
  variant: number;
}

/** Mercado Central da Capital Ancestral: duas fileiras frente a frente. */
export function capitalMarketStallLayouts(): MarketStallLayout[] {
  const layouts: MarketStallLayout[] = [];
  let variant = 0;
  for (const side of [-1, 1]) {
    for (const dyPx of [-250, 0, 250]) {
      layouts.push({
        dxPx: side * 195,
        dyPx,
        // Fileira oeste olha para leste e vice-versa: corredor no meio.
        rotationY: side < 0 ? Math.PI / 2 : -Math.PI / 2,
        variant: variant++,
      });
    }
  }
  return layouts;
}

/** Mercador comum (Temporada 1 e demais territórios): par de barracas atrás dele. */
export function merchantStallLayouts(): MarketStallLayout[] {
  return [
    { dxPx: -178, dyPx: -118, rotationY: 0, variant: 1 },
    { dxPx: 178, dyPx: -118, rotationY: 0, variant: 2 },
  ];
}
