/**
 * Layout do HUD de batalha nos dois sentidos (pedido do dono, 2026-12-28:
 * "Organizar a tela para os 2 sentidos").
 *
 * Regras que este módulo garante:
 * - Montado no dragão, os botões do personagem somem (GameplayScreen), então
 *   a grade do dragão ocupa o canto inferior do lado da ação — em pé e
 *   deitado — em vez de flutuar no meio da lateral direita.
 * - A pé, o botão MONTAR (ou o selo NV.21) fica colado no arco de ação:
 *   logo acima dele em pé e logo ao lado dele deitado, sempre alcançável
 *   e sem cobrir o centro da luta.
 * - Nenhum botão some: ATQ, habilidade, TURBO, SALTO/VOAR (chão),
 *   SUBIR/DESCER/POUSAR (voo) e APEIA/MONTAR têm célula própria na grade.
 * - Lados invertidos espelham a grade (ATQ continua no canto do polegar).
 */

export interface MountHudLayoutInput {
  /** Celular/tablet em pé (retrato). */
  portrait: boolean;
  /** Celular em pé (arco de ação reduzido). */
  mobilePortrait: boolean;
  /** Celular deitado com altura curta. */
  compactLandscape: boolean;
  mounted: boolean;
  inFlight: boolean;
  /** Dragão ainda não adulto: só o selo NV.21. */
  locked: boolean;
  swapped: boolean;
  offsetX?: number;
  offsetY?: number;
}

export interface MountHudLayout {
  areas: string;
  columns: string;
  rows: string;
  side: 'left' | 'right';
  sideOffsetPx: number;
  bottomOffsetPx: number;
  minSidePx: number;
  minBottomPx: number;
}

const clampOffset = (value: number | undefined): number =>
  Math.max(-40, Math.min(40, value ?? 0));

function mirrorAreas(areas: string): string {
  return areas
    .split('\n')
    .map((row) => {
      const tokens = row.replace(/"/g, '').trim().split(/\s+/).reverse();
      return `"${tokens.join(' ')}"`;
    })
    .join('\n');
}

export function getMountHudLayout(input: MountHudLayoutInput): MountHudLayout {
  const { portrait, mobilePortrait, compactLandscape, mounted, inFlight, locked, swapped } =
    input;
  const offsetX = clampOffset(input.offsetX);
  const offsetY = clampOffset(input.offsetY);
  const side: 'left' | 'right' = swapped ? 'left' : 'right';
  // Deslocamento do jogador: positivo empurra para o centro nos dois lados.
  const applyOffsetX = (base: number): number =>
    side === 'left' ? base + offsetX : base - offsetX;

  let areas: string;
  let columns: string;
  let rows: string;
  let sideBase: number;
  let bottomBase: number;

  if (mounted && portrait) {
    // Em pé: grade compacta de 3 colunas no canto inferior (196px de largura).
    // ATQ grande no canto do polegar, APEIA longe dele, centro livre.
    areas = inFlight
      ? [
          '"telemetry telemetry telemetry"',
          '"subir descer pousar"',
          '"apeia skill turbo"',
          '". . atq"',
        ].join('\n')
      : [
          '"telemetry telemetry telemetry"',
          '"salto voar voar"',
          '"apeia skill turbo"',
          '". . atq"',
        ].join('\n');
    columns = '62px 54px 68px';
    rows = 'auto 44px 52px 68px';
    sideBase = 12;
    bottomBase = 18;
  } else if (mounted) {
    // Deitado: aproveita a largura — uma fileira só encostada embaixo,
    // telemetria discreta acima dela e o centro da tela livre.
    areas = inFlight
      ? [
          '"telemetry telemetry telemetry telemetry telemetry telemetry telemetry"',
          '"subir descer pousar skill turbo apeia atq"',
        ].join('\n')
      : [
          '"telemetry telemetry telemetry telemetry telemetry telemetry"',
          '"salto voar skill turbo apeia atq"',
        ].join('\n');
    columns = inFlight
      ? '56px 56px 72px 52px 52px 62px 68px'
      : '56px 72px 52px 52px 62px 68px';
    rows = 'auto 68px';
    sideBase = 12;
    bottomBase = 16;
  } else {
    // A pé (MONTAR ou selo NV.21): um botão só, colado no arco de ação.
    // Arco: 176px, escala 0,9 em pé no celular (topo a ~180px do fundo) e
    // 0,88 deitado compacto (borda a ~169px da lateral).
    areas = '"apeia"';
    columns = locked ? '48px' : '62px';
    rows = 'auto';
    if (portrait) {
      sideBase = 12;
      bottomBase = mobilePortrait ? 188 : 206;
    } else {
      sideBase = compactLandscape ? 176 : 198;
      bottomBase = 18;
    }
  }

  return {
    areas: swapped ? mirrorAreas(areas) : areas,
    columns: swapped ? columns.split(' ').reverse().join(' ') : columns,
    rows,
    side,
    sideOffsetPx: applyOffsetX(sideBase),
    bottomOffsetPx: bottomBase - offsetY,
    minSidePx: mounted || portrait ? 10 : 160,
    minBottomPx: mounted ? 14 : portrait ? 176 : 14,
  };
}
