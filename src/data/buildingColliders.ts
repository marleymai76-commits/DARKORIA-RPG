import { capitalMarketStallLayouts, merchantStallLayouts } from './marketLayout';
import { season2PropLayout } from './season2PropLayout';
import type { WorldMapTile } from '../types/game';

/**
 * Colisores das construções do mundo aberto (castelo, torres, hospedaria,
 * barracas de mercado etc.), espelhando onde o visual 3D desenha cada uma.
 * Sem isso o personagem atravessava a parede do castelo da Capital.
 *
 * Coordenadas em pixels do motor (32 px = 1 m). Retângulos podem girar;
 * a resolução empurra só na direção da parede, então dá para deslizar
 * pela parede sem travar em quina.
 */
export interface BuildingCollider {
  x: number;
  y: number;
  /** Meia-largura (retângulo) ou raio (círculo), em px. */
  halfW: number;
  /** Meia-profundidade em px; igual a halfW nos círculos. */
  halfH: number;
  /** Rotação no plano do mapa (rad). */
  rotation: number;
  circle: boolean;
}

const PX_PER_M = 32;

function circle(xPct: number, yPct: number, radiusM: number, ws: number): BuildingCollider {
  return {
    x: xPct * ws,
    y: yPct * ws,
    halfW: radiusM * PX_PER_M,
    halfH: radiusM * PX_PER_M,
    rotation: 0,
    circle: true,
  };
}

function rect(
  xPct: number,
  yPct: number,
  widthM: number,
  depthM: number,
  ws: number,
  rotation = 0
): BuildingCollider {
  return {
    x: xPct * ws,
    y: yPct * ws,
    halfW: (widthM / 2) * PX_PER_M,
    halfH: (depthM / 2) * PX_PER_M,
    rotation,
    circle: false,
  };
}

function ringOfColumns(
  centerXPct: number,
  centerYPct: number,
  distPx: number,
  count: number,
  radiusM: number,
  ws: number
): BuildingCollider[] {
  const out: BuildingCollider[] = [];
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count;
    out.push({
      x: centerXPct * ws + Math.cos(a) * distPx,
      y: centerYPct * ws + Math.sin(a) * distPx,
      halfW: radiusM * PX_PER_M,
      halfH: radiusM * PX_PER_M,
      rotation: 0,
      circle: true,
    });
  }
  return out;
}

/** Raio da base do Obelisco Zaap (degraus), em metros. */
export const ZAAP_OBELISK_COLLIDER_RADIUS_M = 1.7;

/**
 * Onde o Obelisco Zaap fica no mapa (px do motor): no ponto do NPC Zaap,
 * que é onde o jogador usa o portal; nos mapas com Zaap mas sem NPC,
 * no centro-norte onde o portal sempre foi desenhado. Visual 3D e
 * colisão usam esta mesma âncora para nunca desencontrar.
 */
export function zaapObeliskAnchorPx(
  tile: WorldMapTile | null | undefined,
  worldSize: number
): { x: number; y: number } | null {
  if (!tile || !Number.isFinite(worldSize) || worldSize <= 0) return null;
  const zaapNpc = (tile.npcs ?? []).find((npc) => npc.role === 'zaap');
  if (zaapNpc) return { x: zaapNpc.xPct * worldSize, y: zaapNpc.yPct * worldSize };
  if (!tile.hasZaap) return null;
  return {
    x: worldSize / 2,
    y: tile.isSafeZone ? worldSize / 2 - 190 : worldSize / 2 - 220,
  };
}

export function buildBuildingColliders(
  tile: WorldMapTile | null | undefined,
  worldSize: number
): BuildingCollider[] {
  if (!tile || !Number.isFinite(worldSize) || worldSize <= 0) return [];
  const ws = worldSize;
  const colliders: BuildingCollider[] = [];

  // Base do Obelisco Zaap barra a passagem, sem bloquear o uso do portal
  // (o botão de viajar aparece a até 125px; encostado na base são ~76px).
  const zaapAnchor = zaapObeliskAnchorPx(tile, ws);
  if (zaapAnchor) {
    colliders.push({
      x: zaapAnchor.x,
      y: zaapAnchor.y,
      halfW: ZAAP_OBELISK_COLLIDER_RADIUS_M * PX_PER_M,
      halfH: ZAAP_OBELISK_COLLIDER_RADIUS_M * PX_PER_M,
      rotation: 0,
      circle: true,
    });
  }

  // Barracas de mercado junto de cada NPC mercador (T1 e T2).
  for (const npc of tile.npcs ?? []) {
    if (npc.role !== 'mercador') continue;
    const layouts =
      tile.id === 's2_06' ? capitalMarketStallLayouts() : merchantStallLayouts();
    for (const layout of layouts) {
      colliders.push({
        x: npc.xPct * ws + layout.dxPx,
        y: npc.yPct * ws + layout.dyPx,
        // Inclui caixas/barris das laterais; corredor continua livre.
        halfW: 2.45 * PX_PER_M,
        halfH: 1.5 * PX_PER_M,
        // rotationY do 3D vira rotação espelhada no plano do mapa.
        rotation: -layout.rotationY,
        circle: false,
      });
    }
  }

  // Props grandes decorativos da T2 (rochas, picos, árvores, obeliscos):
  // colisão no mesmo ponto do visual, para chefe/monstro/jogador não
  // entrar dentro da pedra. A resolução desliza pela borda, sem travar.
  for (const prop of season2PropLayout(tile.id)) {
    colliders.push(circle(prop.xPct, prop.yPct, prop.radiusM, ws));
  }

  switch (tile.id) {
    case 's2_06': {
      // Capital Ancestral: terraço + castelo (NW) e hospedaria (SE).
      colliders.push(circle(0.28, 0.22, 14.5, ws));
      colliders.push(rect(0.68, 0.67, 6.8, 5.2, ws));
      break;
    }
    case 's2_07': {
      // Fortalezas: torres bastião leste/oeste (pontes continuam livres).
      for (const [bx, by] of [
        [0.2, 0.26],
        [0.22, 0.72],
        [0.82, 0.24],
        [0.8, 0.74],
      ] as const) {
        colliders.push(circle(bx, by, 2.5, ws));
      }
      break;
    }
    case 's2_08': {
      colliders.push(circle(0.8, 0.24, 3.4, ws)); // farol
      break;
    }
    case 's2_10': {
      // Colunas dos arcos em ruína.
      for (const [rx, ry, rot] of [
        [0.36, 0.44, 0.4],
        [0.64, 0.56, -0.7],
        [0.24, 0.3, 0.1],
      ] as const) {
        for (const side of [-2.4, 2.4]) {
          colliders.push({
            x: rx * ws + Math.cos(-rot) * side * PX_PER_M,
            y: ry * ws + Math.sin(-rot) * side * PX_PER_M,
            halfW: 0.75 * PX_PER_M,
            halfH: 0.75 * PX_PER_M,
            rotation: 0,
            circle: true,
          });
        }
      }
      break;
    }
    case 's2_11': {
      colliders.push(...ringOfColumns(0.5, 0.5, 620, 12, 0.75, ws));
      break;
    }
    case 's2_04': {
      colliders.push(...ringOfColumns(0.5, 0.5, 580, 14, 0.75, ws));
      break;
    }
    case 's2_03': {
      // Platôs elevados laterais (o central é baixo e pisável).
      colliders.push(circle(0.28, 0.72, 11.5, ws));
      colliders.push(circle(0.76, 0.24, 12.2, ws));
      break;
    }
    case 's2_12': {
      colliders.push(circle(0.76, 0.52, 12.5, ws)); // atol
      break;
    }
    case 's2_13': {
      colliders.push(rect(0.24, 0.24, 13.5, 13.5, ws)); // zigurate
      colliders.push(...ringOfColumns(0.5, 0.5, 520, 8, 0.75, ws));
      break;
    }
    case 's2_16': {
      // Obeliscos elementais + torre do trono supremo.
      for (let i = 0; i < 5; i++) {
        const angle = -Math.PI * 0.85 + (Math.PI * 0.7 * i) / 4;
        colliders.push({
          x: 0.5 * ws + Math.cos(angle) * 760,
          y: 0.36 * ws + Math.sin(angle) * 520,
          halfW: 1.6 * PX_PER_M,
          halfH: 1.6 * PX_PER_M,
          rotation: 0,
          circle: true,
        });
      }
      colliders.push(circle(0.5, 0.24, 3.6, ws));
      break;
    }
    default:
      break;
  }

  return colliders;
}

/**
 * Empurra a entidade para fora de um colisor de construção.
 * Retorna true se houve contato. O empurrão é só no eixo da parede,
 * preservando o movimento ao longo dela (desliza, não trava em quina).
 */
export function resolveBuildingCollider(
  entity: { x: number; y: number; radius: number },
  collider: BuildingCollider
): boolean {
  const radius = Number.isFinite(entity.radius) ? entity.radius : 20;
  const dx = entity.x - collider.x;
  const dy = entity.y - collider.y;

  if (collider.circle) {
    const dist = Math.hypot(dx, dy);
    const minDist = radius + collider.halfW;
    if (dist >= minDist) return false;
    if (dist < 0.01) {
      entity.y = collider.y + minDist;
      return true;
    }
    entity.x += (dx / dist) * (minDist - dist);
    entity.y += (dy / dist) * (minDist - dist);
    return true;
  }

  const cos = Math.cos(-collider.rotation);
  const sin = Math.sin(-collider.rotation);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;
  const clampedX = Math.max(-collider.halfW, Math.min(collider.halfW, localX));
  const clampedY = Math.max(-collider.halfH, Math.min(collider.halfH, localY));
  const offsetX = localX - clampedX;
  const offsetY = localY - clampedY;
  const distSq = offsetX * offsetX + offsetY * offsetY;

  let pushLocalX = 0;
  let pushLocalY = 0;
  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    if (dist >= radius) return false;
    pushLocalX = (offsetX / dist) * (radius - dist);
    pushLocalY = (offsetY / dist) * (radius - dist);
  } else {
    // Centro dentro do retângulo: sai pelo lado mais próximo.
    const penX = collider.halfW + radius - Math.abs(localX);
    const penY = collider.halfH + radius - Math.abs(localY);
    if (penX < penY) pushLocalX = (localX >= 0 ? 1 : -1) * penX;
    else pushLocalY = (localY >= 0 ? 1 : -1) * penY;
  }

  const backCos = Math.cos(collider.rotation);
  const backSin = Math.sin(collider.rotation);
  entity.x += pushLocalX * backCos - pushLocalY * backSin;
  entity.y += pushLocalX * backSin + pushLocalY * backCos;
  return true;
}
