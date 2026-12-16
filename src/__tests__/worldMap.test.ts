import { describe, expect, it } from 'vitest';
import {
  getOppositeDirection,
  getOppositeEntryPosition,
  getWorldCoordsKey,
  getWorldTileByCoords,
  WORLD_MAP_BY_COORDS,
  WORLD_MAP_BY_ID,
  WORLD_MAP_TILES,
  WORLD_ZAAP_TILES,
} from '../data/worldMap';
import { getHeroEffectiveStats } from '../data/heroes';
import { DarkoriaEngine } from '../game/engine';
import { createDefaultProfile, normalizeProfile } from '../services/storage';

describe('DARKORIA Open World 7x7 Grid (Expanded)', () => {
  it('defines a complete 7x7 grid of 49 interconnected tiles with bidirectional neighbors', () => {
    expect(WORLD_MAP_TILES).toHaveLength(49);
    expect(Object.keys(WORLD_MAP_BY_COORDS)).toHaveLength(49);

    for (let x = -3; x <= 3; x++) {
      for (let y = -3; y <= 3; y++) {
        const tile = getWorldTileByCoords(x, y);
        expect(tile).toBeTruthy();
        if (!tile) continue;

        expect(tile.coords).toEqual({ x, y });
        for (const [dir, neighborId] of Object.entries(tile.neighbors)) {
          if (!neighborId) continue;
          const neighbor = WORLD_MAP_BY_ID[neighborId];
          expect(neighbor).toBeTruthy();
          const opposite = getOppositeDirection(dir as 'north' | 'south' | 'east' | 'west');
          expect(neighbor.neighbors[opposite]).toBe(tile.id);
        }
      }
    }
  });

  it('configures [0,0] Bastilha de Darkoria as a safe hub with Zaap, 4 NPCs, and zero monsters', () => {
    const hub = getWorldTileByCoords(0, 0);
    expect(hub).toBeTruthy();
    expect(hub?.name).toContain('Bastilha de Darkoria');
    expect(hub?.isSafeZone).toBe(true);
    expect(hub?.hasZaap).toBe(true);
    expect(hub?.monsterGroups).toHaveLength(0);

    const npcNames = (hub?.npcs ?? []).map((n) => n.name).join(' ');
    expect(npcNames).toContain('Torin');
    expect(npcNames).toContain('Eldrin');
    expect(npcNames).toContain('Missões');
    expect(npcNames).toContain('Zaap');
    expect(WORLD_ZAAP_TILES.length).toBeGreaterThanOrEqual(4);
  });

  it('defines expected biome regions and level ranges along cardinal axes', () => {
    const north = getWorldTileByCoords(0, 1);
    const east = getWorldTileByCoords(1, 0);
    const south = getWorldTileByCoords(0, -1);
    const westNear = getWorldTileByCoords(-1, 0);
    const westFar = getWorldTileByCoords(-2, 0);

    expect(north?.biome).toBe('cursed_forest');
    expect(north?.levelRange[0]).toBe(1);
    expect(east?.biome).toBe('noxar_swamp');
    expect(east?.levelRange[0]).toBeGreaterThanOrEqual(6);
    expect(south?.biome).toBe('ancient_ruins');
    expect(south?.levelRange[0]).toBeGreaterThanOrEqual(11);
    expect(westNear?.biome).toBe('ignar_volcanic');
    expect(westNear?.levelRange[0]).toBeGreaterThanOrEqual(16);
    expect(westFar?.biome).toBe('glacius_peaks');
    expect(westFar?.levelRange[1]).toBe(25);
  });

  it('places players on the opposite edge when transitioning between tiles', () => {
    const eastExit = getOppositeEntryPosition('east', 1800, 180);
    expect(eastExit.x).toBe(180);
    expect(eastExit.y).toBe(900);

    const westExit = getOppositeEntryPosition('west', 1800, 180);
    expect(westExit.x).toBe(1620);

    const northExit = getOppositeEntryPosition('north', 1800, 180);
    expect(northExit.y).toBe(1620);

    const southExit = getOppositeEntryPosition('south', 1800, 180);
    expect(southExit.y).toBe(180);
  });

  it('normalizes and persists currentCoords, unlockedZaaps, discoveredMaps, and open_world mode', () => {
    const defaults = createDefaultProfile();
    expect(defaults.currentCoords).toEqual({ x: 0, y: 0 });
    expect(defaults.unlockedZaaps).toContain('0,0');
    expect(defaults.discoveredMaps).toContain('0,0');

    const normalized = normalizeProfile({
      selectedGameMode: 'open_world',
      currentCoords: { x: 99, y: -42 },
      unlockedZaaps: ['0,0', '0,2', 'invalid_key', '0,2'],
      discoveredMaps: ['1,0', 'invalid_key'],
    });

    expect(normalized.selectedGameMode).toBe('open_world');
    expect(normalized.currentCoords).toEqual({ x: 3, y: -3 });
    expect(normalized.unlockedZaaps).toEqual(['0,0', '0,2']);
    expect(normalized.discoveredMaps).toContain('0,0');
    expect(normalized.discoveredMaps).toContain('1,0');
    expect(normalized.discoveredMaps).toContain('3,-3');
    expect(normalized.discoveredMaps).not.toContain('invalid_key');
  });

  it('spawns zero enemies in DarkoriaEngine safe zone and respects initialSpawn', () => {
    const profile = createDefaultProfile();
    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: getHeroEffectiveStats('kael', 1),
      settings: profile.settings,
      isSafeZone: true,
      isOpenWorld: true,
      initialSpawn: { x: 220, y: 900, facingAngle: 0 },
    });

    expect(engine.isSafeZone).toBe(true);
    expect(engine.isOpenWorld).toBe(true);
    expect(engine.enemies).toHaveLength(0);
    expect(engine.player.x).toBe(220);
    expect(engine.player.y).toBe(900);

    engine.step(0.016, {
      tick: 1,
      playerId: profile.playerId,
      moveX: 0,
      moveY: 0,
      castSpecial: false,
    });
    expect(engine.enemies).toHaveLength(0);
  });

  it('spawns 3-5 roaming monster groups with zero infinite spawning in wild tiles and transitions seamlessly into a circular battle ring', () => {
    const profile = createDefaultProfile();
    const wildTile = getWorldTileByCoords(0, 1)!;
    let groupReward: { coins: number; xp: number; materials: Array<{ itemId: string; qty: number }> } | null = null;
    let defeatCount = 0;

    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: wildTile.mapId,
      effectiveStats: getHeroEffectiveStats('kael', 1),
      settings: profile.settings,
      openWorldTile: wildTile,
      isOpenWorld: true,
      initialSpawn: { x: 900, y: 1620, facingAngle: -Math.PI / 2 },
      onOpenWorldGroupDefeated: (payload) => {
        groupReward = payload;
      },
      onOpenWorldDefeat: () => {
        defeatCount += 1;
      },
    });

    expect(engine.liveMonsterGroups.length).toBeGreaterThanOrEqual(6);
    expect(engine.liveMonsterGroups.length).toBeLessThanOrEqual(10);
    expect(engine.openWorldPhase).toBe('exploration');
    expect(engine.enemies).toHaveLength(0); // No infinite random spawn in exploration!

    // Engage first roaming group
    const targetGrp = engine.liveMonsterGroups[0];
    const started = engine.engageMonsterGroup(targetGrp.id);
    expect(started).toBe(true);
    expect(engine.openWorldPhase).toBe('battle');
    expect(engine.activeBattleRing).toBeTruthy();
    expect(engine.enemies.length).toBeGreaterThan(0);

    // Clear all enemies in the group -> rewards + 45s respawn + return to exploration
    for (const e of engine.enemies) {
      e.hp = 0;
    }
    engine.step(0.016, {
      tick: 2,
      playerId: profile.playerId,
      moveX: 0,
      moveY: 0,
      castSpecial: false,
    });

    expect(engine.openWorldPhase).toBe('exploration');
    expect(engine.activeBattleRing).toBeNull();
    expect(targetGrp.state).toBe('respawning');
    expect(targetGrp.respawnTimerSec).toBeGreaterThan(40);
    expect(groupReward).toBeTruthy();
    expect(defeatCount).toBe(0);
  });

  it('allows gathering biome resource nodes and puts them on 30s respawn cooldown', () => {
    const profile = createDefaultProfile();
    const wildTile = getWorldTileByCoords(0, 1)!;
    let gathered: { itemId: string; name: string; qty: number } | null = null;

    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: wildTile.mapId,
      effectiveStats: getHeroEffectiveStats('kael', 1),
      settings: profile.settings,
      openWorldTile: wildTile,
      isOpenWorld: true,
      onOpenWorldResourceGathered: (payload) => {
        gathered = payload;
      },
    });

    expect(engine.liveResourceNodes.length).toBeGreaterThan(0);
    const node = engine.liveResourceNodes[0];
    const result = engine.gatherResourceNode(node.id);
    expect(result).toBeTruthy();
    expect(node.gathered).toBe(true);
    expect(node.respawnTimerSec).toBe(30);
    expect(gathered).toEqual(result);
    // Double-gather while respawning returns null
    expect(engine.gatherResourceNode(node.id)).toBeNull();
  });

  it('triggers safe-zone defeat recovery callback without finishing the match in open world', () => {
    const profile = createDefaultProfile();
    const wildTile = getWorldTileByCoords(1, 0)!;
    let teleportedHome = false;

    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: wildTile.mapId,
      effectiveStats: getHeroEffectiveStats('kael', 1),
      settings: profile.settings,
      openWorldTile: wildTile,
      isOpenWorld: true,
      onOpenWorldDefeat: () => {
        teleportedHome = true;
      },
    });

    engine.player.hp = 1;
    engine.player.iFrames = 0;
    // Simulate lethal hit through engine internals via damagePlayer
    (engine as unknown as { damagePlayer: (dmg: number) => void }).damagePlayer(9999);

    expect(teleportedHome).toBe(true);
    expect(engine.isFinished).toBe(false);
    expect(engine.player.hp).toBe(engine.player.maxHp);
  });
});
