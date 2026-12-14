import { describe, expect, it } from 'vitest';
import { WORLD_MAP_TILES } from '../data/worldMap';
import { WORLD_MAP_ART_BY_ID, getWorldMapArtSpec } from '../data/worldMapArt';

describe('DARKORIA — Direção Artística Única dos 49 Mapas (7x7)', () => {
  it('cobre exatamente todos os 49 mapas preservando IDs existentes', () => {
    expect(WORLD_MAP_TILES.length).toBe(49);
    expect(Object.keys(WORLD_MAP_ART_BY_ID).length).toBe(49);

    for (const tile of WORLD_MAP_TILES) {
      const spec = getWorldMapArtSpec(tile.id);
      expect(spec, `mapa sem especificação visual: ${tile.id}`).not.toBeNull();
      expect(spec!.tileId).toBe(tile.id);
      expect(spec!.artTitle.trim().length).toBeGreaterThan(3);
      expect(spec!.poiLabel.trim().length).toBeGreaterThan(3);
      expect(spec!.soundscapeHint.trim().length).toBeGreaterThan(3);
      expect(spec!.envProps.length).toBe(3);
      expect(spec!.elevationScale).toBeGreaterThan(0.5);
      expect(spec!.elevationScale).toBeLessThanOrEqual(2.0);
    }
  });

  it('garante diversidade visual real entre os 49 mapas (títulos, monumentos, props e clima)', () => {
    const titles = new Set<string>();
    const monuments = new Set<string>();
    const propCombos = new Set<string>();
    const weatherKinds = new Set<string>();
    const regions = new Set<string>();

    for (const tile of WORLD_MAP_TILES) {
      const spec = getWorldMapArtSpec(tile.id)!;
      titles.add(spec.artTitle);
      monuments.add(spec.monument);
      propCombos.add(spec.envProps.join('|'));
      weatherKinds.add(spec.weather);
      regions.add(spec.region);
    }

    expect(titles.size).toBe(49);
    expect(monuments.size).toBeGreaterThanOrEqual(20);
    expect(propCombos.size).toBeGreaterThanOrEqual(40);
    expect(weatherKinds.size).toBeGreaterThanOrEqual(6);
    expect(regions.size).toBe(6); // hub + 5 regiões
  });
});
