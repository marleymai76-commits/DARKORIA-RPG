import { describe, expect, it } from 'vitest';
import {
  buildBuildingColliders,
  resolveBuildingCollider,
} from '../data/buildingColliders';
import { season2PropLayout } from '../data/season2PropLayout';
import { getSeason2TileByNumber } from '../data/season2World';

describe('DARKORIA — colisão com rochas/props da Temporada 2', () => {
  it('Abismo do Magma: toda rocha de obsidiana tem colisor no mesmo ponto', () => {
    const tile = getSeason2TileByNumber(2);
    if (!tile) throw new Error('abismo');
    const ws = tile.worldSizePx ?? 5280;
    const layout = season2PropLayout(tile.id);
    expect(layout.length).toBeGreaterThan(15);
    const colliders = buildBuildingColliders(tile, ws);
    for (const prop of layout) {
      const hit = colliders.find(
        (c) =>
          c.circle &&
          Math.abs(c.x - prop.xPct * ws) < 1 &&
          Math.abs(c.y - prop.yPct * ws) < 1 &&
          Math.abs(c.halfW - prop.radiusM * 32) < 1
      );
      expect(hit, `${prop.xPct},${prop.yPct}`).toBeTruthy();
    }
  });

  it('chefe dentro da pedra é empurrado para fora, sem travar', () => {
    const tile = getSeason2TileByNumber(2);
    if (!tile) throw new Error('abismo');
    const ws = tile.worldSizePx ?? 5280;
    const prop = season2PropLayout(tile.id)[0];
    const colliders = buildBuildingColliders(tile, ws);
    // Chefe territorial (raio ~56px) bem no centro da rocha.
    const boss = { x: prop.xPct * ws, y: prop.yPct * ws, radius: 56 };
    for (const c of colliders) resolveBuildingCollider(boss, c);
    const dist = Math.hypot(boss.x - prop.xPct * ws, boss.y - prop.yPct * ws);
    expect(dist).toBeGreaterThanOrEqual(prop.radiusM * 32 + 56 - 1);
  });

  it('props fora dos caminhos cardeais e do centro', () => {
    for (const id of ['s2_01', 's2_02', 's2_03', 's2_05', 's2_09', 's2_10', 's2_14']) {
      for (const prop of season2PropLayout(id)) {
        expect(Math.abs(prop.xPct - 0.5)).toBeGreaterThanOrEqual(0.045);
        expect(Math.abs(prop.yPct - 0.5)).toBeGreaterThanOrEqual(0.045);
        expect(Math.hypot(prop.xPct - 0.5, prop.yPct - 0.5)).toBeGreaterThanOrEqual(0.085);
      }
    }
  });
});
