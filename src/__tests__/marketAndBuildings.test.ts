import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildBuildingColliders,
  resolveBuildingCollider,
} from '../data/buildingColliders';
import { capitalMarketStallLayouts } from '../data/marketLayout';
import { getSeason2TileByNumber } from '../data/season2World';
import { getWorldTileByCoords } from '../data/worldMap';
import {
  buildMarketStalls3D,
  MARKET_STALL_DRAW_CALLS,
} from '../game/three/marketStall3d';

function buildStalls(eco: boolean) {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const group = buildMarketStalls3D(
    capitalMarketStallLayouts().map((layout, i) => ({
      x: layout.dxPx / 32,
      z: layout.dyPx / 32,
      rotationY: layout.rotationY,
      variant: i,
    })),
    {
      eco,
      castShadows: !eco,
      regGeo: (g) => {
        geos.push(g);
        return g;
      },
      regMat: (m) => {
        mats.push(m);
        return m;
      },
      bunting: [{ x1: -6, z1: 0, x2: 6, z2: 0 }],
    }
  );
  return { group, geos, mats };
}

function instanceTotal(group: THREE.Group): number {
  let total = 0;
  group.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) total += obj.count;
  });
  return total;
}

describe('DARKORIA — mercado de verdade, colisão de construção e NPCs', () => {
  it('barracas instanciadas: poucas draw calls e eco mais leve', () => {
    const full = buildStalls(false);
    const eco = buildStalls(true);
    expect(full.group.children.length).toBeLessThanOrEqual(MARKET_STALL_DRAW_CALLS);
    expect(full.group.children.every((c) => c instanceof THREE.InstancedMesh)).toBe(true);
    // 6 barracas completas: toldo listrado, balcão, caixas, barris, mercadorias.
    expect(instanceTotal(full.group)).toBeGreaterThan(220);
    expect(instanceTotal(eco.group)).toBeLessThan(instanceTotal(full.group));
  });

  it('castelo da Capital tem colisão: personagem não atravessa a parede', () => {
    const capital = getSeason2TileByNumber(6);
    expect(capital).toBeTruthy();
    if (!capital) throw new Error('capital');
    const ws = capital.worldSizePx ?? 5280;
    const colliders = buildBuildingColliders(capital, ws);
    expect(colliders.length).toBeGreaterThan(6);

    // Dentro do terraço do castelo (0.28, 0.22): é empurrado para fora.
    const inside = { x: 0.28 * ws, y: 0.22 * ws, radius: 22 };
    let touched = false;
    for (const c of colliders) touched = resolveBuildingCollider(inside, c) || touched;
    expect(touched).toBe(true);
    expect(Math.hypot(inside.x - 0.28 * ws, inside.y - 0.22 * ws)).toBeGreaterThan(14.5 * 32);

    // Desliza pela parede sem travar: encostado na hospedaria, anda de lado.
    const inn = colliders.find((c) => !c.circle && Math.abs(c.x - 0.68 * ws) < 1);
    if (!inn) throw new Error('hospedaria');
    const slider = { x: inn.x - inn.halfW - 10, y: inn.y, radius: 22 };
    resolveBuildingCollider(slider, inn);
    const yBefore = slider.y;
    slider.y += 60;
    resolveBuildingCollider(slider, inn);
    expect(slider.y).toBe(yBefore + 60);
    expect(slider.x).toBeLessThanOrEqual(inn.x - inn.halfW);
  });

  it('corredor do mercado e NPC mercador continuam livres', () => {
    const capital = getSeason2TileByNumber(6);
    if (!capital) throw new Error('capital');
    const ws = capital.worldSizePx ?? 5280;
    const colliders = buildBuildingColliders(capital, ws);
    // Seraphina no meio do corredor: nenhum colisor empurra quem está com ela.
    const atNpc = { x: 0.66 * ws, y: 0.38 * ws, radius: 22 };
    for (const c of colliders) {
      expect(resolveBuildingCollider({ ...atNpc }, c)).toBe(false);
    }
    // Mas a barraca ao lado bloqueia.
    const atStall = { x: 0.66 * ws - 195, y: 0.38 * ws, radius: 22 };
    expect(colliders.some((c) => resolveBuildingCollider({ ...atStall }, c))).toBe(true);
  });

  it('Bastilha (T1) também ganha barracas com colisão junto do Eldrin', () => {
    const bastilha = getWorldTileByCoords(0, 0);
    expect(bastilha).toBeTruthy();
    const colliders = buildBuildingColliders(bastilha, 2200);
    // 2 barracas do Eldrin + base do Obelisco Zaap.
    expect(colliders.length).toBe(3);
  });
});
