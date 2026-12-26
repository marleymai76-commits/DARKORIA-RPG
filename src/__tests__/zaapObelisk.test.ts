import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildBuildingColliders,
  resolveBuildingCollider,
  zaapObeliskAnchorPx,
  ZAAP_OBELISK_COLLIDER_RADIUS_M,
} from '../data/buildingColliders';
import { SEASON2_WORLD_TILES, getSeason2TileByNumber } from '../data/season2World';
import { WORLD_MAP_TILES, getWorldTileByCoords } from '../data/worldMap';
import { buildZaapObelisk3D } from '../game/three/zaapObelisk3d';

function buildObelisk(eco: boolean) {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const built = buildZaapObelisk3D({
    color: new THREE.Color('#38bdf8'),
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
  });
  return { ...built, geos, mats };
}

function meshNames(group: THREE.Group): string[] {
  const names: string[] = [];
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name) names.push(obj.name);
  });
  return names;
}

function meshCount(group: THREE.Group): number {
  let total = 0;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) total++;
  });
  return total;
}

describe('DARKORIA — Obelisco Zaap modernizado', () => {
  it('obelisco de verdade: degraus, fuste pontudo, runas, cristal, anel e feixe', () => {
    const full = buildObelisk(false);
    const names = meshNames(full.group);
    for (const expected of [
      'zaap_step_1',
      'zaap_step_2',
      'zaap_step_3',
      'zaap_shaft',
      'zaap_pyramidion',
      'zaap_runes',
      'zaap_floor_ring',
      'zaap_crystal',
      'zaap_beam',
      'zaap_corner_crystal',
    ]) {
      expect(names).toContain(expected);
    }
    // Alto como obelisco: cristal bem acima da cabeça do jogador.
    expect(full.crystalBaseY).toBeGreaterThan(7);
    // Runas instanciadas nas 4 faces.
    const runes = full.group.getObjectByName('zaap_runes') as THREE.InstancedMesh;
    expect(runes.count).toBe(20);
  });

  it('preset eco mais leve: sem feixe, sem cristais de canto, menos runas', () => {
    const full = buildObelisk(false);
    const eco = buildObelisk(true);
    const ecoNames = meshNames(eco.group);
    expect(ecoNames).not.toContain('zaap_beam');
    expect(ecoNames).not.toContain('zaap_corner_crystal');
    expect(ecoNames).toContain('zaap_shaft');
    expect(ecoNames).toContain('zaap_crystal');
    const ecoRunes = eco.group.getObjectByName('zaap_runes') as THREE.InstancedMesh;
    expect(ecoRunes.count).toBe(6);
    expect(meshCount(eco.group)).toBeLessThan(meshCount(full.group));
  });

  it('âncora no NPC Zaap: Capital (T2) e Bastilha (T1)', () => {
    const capital = getSeason2TileByNumber(6);
    if (!capital) throw new Error('capital');
    const capitalWs = capital.worldSizePx ?? 5280;
    expect(zaapObeliskAnchorPx(capital, capitalWs)).toEqual({
      x: 0.5 * capitalWs,
      y: 0.5 * capitalWs,
    });

    const bastilha = getWorldTileByCoords(0, 0);
    if (!bastilha) throw new Error('bastilha');
    expect(zaapObeliskAnchorPx(bastilha, 2200)).toEqual({ x: 0.64 * 2200, y: 0.62 * 2200 });
  });

  it('todo mapa com Zaap (T1 e T2) tem âncora e colisão na base', () => {
    const tiles = [...WORLD_MAP_TILES, ...SEASON2_WORLD_TILES].filter((t) => t.hasZaap);
    expect(tiles.length).toBeGreaterThan(10);
    for (const tile of tiles) {
      const ws = tile.worldSizePx ?? 2200;
      const anchor = zaapObeliskAnchorPx(tile, ws);
      expect(anchor, tile.id).toBeTruthy();
      if (!anchor) continue;
      const colliders = buildBuildingColliders(tile, ws);
      const base = colliders.find(
        (c) =>
          c.circle &&
          Math.abs(c.x - anchor.x) < 1 &&
          Math.abs(c.y - anchor.y) < 1 &&
          Math.abs(c.halfW - ZAAP_OBELISK_COLLIDER_RADIUS_M * 32) < 1
      );
      expect(base, tile.id).toBeTruthy();
    }
  });

  it('base barra a passagem sem bloquear o uso do portal', () => {
    const capital = getSeason2TileByNumber(6);
    if (!capital) throw new Error('capital');
    const ws = capital.worldSizePx ?? 5280;
    const anchor = zaapObeliskAnchorPx(capital, ws);
    if (!anchor) throw new Error('âncora');
    const colliders = buildBuildingColliders(capital, ws);

    // No centro do obelisco: é empurrado para fora da base...
    const inside = { x: anchor.x, y: anchor.y, radius: 22 };
    let touched = false;
    for (const c of colliders) touched = resolveBuildingCollider(inside, c) || touched;
    expect(touched).toBe(true);
    const dist = Math.hypot(inside.x - anchor.x, inside.y - anchor.y);
    expect(dist).toBeGreaterThanOrEqual(ZAAP_OBELISK_COLLIDER_RADIUS_M * 32);
    // ...mas continua dentro do alcance do botão Viajar (125px).
    expect(dist).toBeLessThan(125);
  });
});
