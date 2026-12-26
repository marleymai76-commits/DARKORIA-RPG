import { describe, expect, it } from 'vitest';
import {
  buildBuildingColliders,
  resolveBuildingCollider,
} from '../data/buildingColliders';
import { season2PropLayout } from '../data/season2PropLayout';
import { getSeason2TileByNumber } from '../data/season2World';
import { isSeason2PropOccludingCamera } from '../game/three/season2Environment3d';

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

  it('pedra só fica transparente entre a câmera e o jogador, nunca ao lado dele', () => {
    // Câmera ao sul e acima do jogador, como na luta da foto.
    const player = { x: 0, z: 0 };
    const camera = { x: 0, y: 20.5, z: 15.8 };
    const rock = { wx: 0, wz: 6, centerY: 2.6, topY: 8.9, radius: 4.3 };
    // Pedra bem no caminho câmera -> jogador: tampa a vista.
    expect(isSeason2PropOccludingCamera(camera, player, rock)).toBe(true);
    // Jogador ao lado da pedra (pedra a leste): não tampa, fica sólida.
    expect(
      isSeason2PropOccludingCamera(camera, player, { ...rock, wx: 6.5 })
    ).toBe(false);
    // Pedra atrás do jogador (norte): nunca tampa.
    expect(
      isSeason2PropOccludingCamera(camera, player, { ...rock, wz: -6 })
    ).toBe(false);
    // Pedra colada no jogador, mas fora do segmento: não some.
    expect(
      isSeason2PropOccludingCamera(camera, player, { wx: 5, wz: 0.6, centerY: 2.6, topY: 8.9, radius: 4.3 })
    ).toBe(false);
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
