import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  evaluateMountAreaRules,
  findNearbySeason2LandingZone,
  getAll49MapMountCompatibility,
  getSeason2MountCompatibility,
} from '../data/dragonMount';
import { HERO_MAP } from '../data/heroes';
import {
  canTraverseSeason2Edge,
  createDefaultSeason2PlayerState,
  getSeason2AreaMetrics,
  getSeason2TileById,
  getSeason2TileByNumber,
  isSeason2TileId,
  sampleSeason2TerrainHeightMeters,
  SEASON2_CENTRAL_NUMBERS,
  SEASON2_CHUNK_GRID,
  SEASON2_CLASSIC_SIZE_PX,
  SEASON2_CONTINENT_ID,
  SEASON2_PROTOTYPE_PLAYABLE_NUMBERS,
  SEASON2_TERRITORY_SIZE_PX,
  SEASON2_WORLD_TILES,
} from '../data/season2World';
import {
  getOppositeEntryPosition,
  getWorldTileByCoords,
  getWorldTileById,
  WORLD_MAP_TILES,
} from '../data/worldMap';
import { DarkoriaEngine } from '../game/engine';
import { ChunkStreamer3D } from '../game/three/chunkStreamer3d';
import {
  BIOME_PALETTES,
  getActiveWorldHalfPx,
  ProceduralTexturePack,
  resetActiveWorldSizePx,
  setActiveWorldSizePx,
  toWorldX,
  toWorldZ,
} from '../game/three/materials';
import { buildSeason2Environment3D } from '../game/three/season2Environment3d';
import { createDefaultProfile, normalizeProfile } from '../services/storage';
import { GameSettings, NetworkInputCommand, WorldMapTile } from '../types/game';

function createTestSettings(overrides?: Partial<GameSettings>): GameSettings {
  const base = createDefaultProfile().settings;
  return {
    ...base,
    sfxEnabled: false,
    bgmEnabled: false,
    autoGlideEnabled: true,
    ...overrides,
  };
}

function makeInput(overrides?: Partial<NetworkInputCommand>): NetworkInputCommand {
  return {
    tick: 1,
    playerId: 's2_test_player',
    moveX: 0,
    moveY: 0,
    castSpecial: false,
    ...overrides,
  };
}

function buildS2Engine(
  tile: WorldMapTile,
  extra?: Partial<ConstructorParameters<typeof DarkoriaEngine>[0]>
): DarkoriaEngine {
  return new DarkoriaEngine({
    heroId: 'kael',
    mapId: tile.mapId,
    effectiveStats: { ...HERO_MAP.kael.baseStats },
    settings: createTestSettings(),
    isOpenWorld: true,
    isSafeZone: tile.isSafeZone,
    worldSize: tile.worldSizePx,
    openWorldTile: tile,
    activeDragon: { dragonId: 'ignar', level: 25 },
    ...extra,
  });
}

describe('DARKORIA — Segunda Temporada: O Despertar dos Céus (Etapas 3 & 4)', () => {
  it('preserva integralmente os 49 territórios clássicos da Temporada 1', () => {
    expect(WORLD_MAP_TILES).toHaveLength(49);
    expect(getAll49MapMountCompatibility()).toHaveLength(49);

    const classicOrigin = getWorldTileByCoords(0, 0);
    expect(classicOrigin).toBeTruthy();
    expect(classicOrigin?.continentId).not.toBe(SEASON2_CONTINENT_ID);

    // getWorldTileById resolve tanto T1 quanto T2 sem colisão
    expect(getWorldTileById(classicOrigin!.id)?.id).toBe(classicOrigin!.id);
    expect(getWorldTileById('s2_06')?.continentId).toBe(SEASON2_CONTINENT_ID);
    expect(isSeason2TileId('s2_06')).toBe(true);
    expect(isSeason2TileId(classicOrigin!.id)).toBe(false);
  });

  it('desbloqueia todos os 16 territórios 4x4 mantendo o bloco central 2x2 (06, 07, 10, 11) demarcado', () => {
    expect(SEASON2_WORLD_TILES).toHaveLength(16);

    const playableNums = SEASON2_WORLD_TILES
      .filter((t) => t.prototypePlayable)
      .map((t) => t.territoryNumber)
      .sort((a, b) => (a ?? 0) - (b ?? 0));

    expect(playableNums).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(playableNums).toEqual([...SEASON2_PROTOTYPE_PLAYABLE_NUMBERS]);
    expect(SEASON2_CENTRAL_NUMBERS).toEqual([6, 7, 10, 11]);

    const centralNums = SEASON2_WORLD_TILES
      .filter((t) => t.isCentralRegion)
      .map((t) => t.territoryNumber)
      .sort((a, b) => (a ?? 0) - (b ?? 0));
    expect(centralNums).toEqual([6, 7, 10, 11]);

    // Verifica vizinhança central 2x2 e conexões externas 4x4
    const t01 = getSeason2TileByNumber(1)!;
    const t06 = getSeason2TileByNumber(6)!;
    const t07 = getSeason2TileByNumber(7)!;
    const t10 = getSeason2TileByNumber(10)!;
    const t11 = getSeason2TileByNumber(11)!;
    const t16 = getSeason2TileByNumber(16)!;
    expect(t01.neighbors.east).toBe('s2_02');
    expect(t01.neighbors.south).toBe('s2_05');
    expect(t06.neighbors.north).toBe('s2_02');
    expect(t06.neighbors.west).toBe('s2_05');
    expect(t06.neighbors.east).toBe('s2_07');
    expect(t06.neighbors.south).toBe('s2_10');
    expect(t07.neighbors.west).toBe('s2_06');
    expect(t07.neighbors.east).toBe('s2_08');
    expect(t07.neighbors.south).toBe('s2_11');
    expect(t10.neighbors.north).toBe('s2_06');
    expect(t10.neighbors.east).toBe('s2_11');
    expect(t10.neighbors.south).toBe('s2_14');
    expect(t11.neighbors.north).toBe('s2_07');
    expect(t11.neighbors.west).toBe('s2_10');
    expect(t11.neighbors.east).toBe('s2_12');
    expect(t16.neighbors.north).toBe('s2_12');
    expect(t16.neighbors.west).toBe('s2_15');
  });

  it('valida escala colossal 5280x5280 u (165m x 165m, 5.76x por mapa) e conversão de coordenadas 3D', () => {
    const metrics = getSeason2AreaMetrics();
    expect(metrics.classicSidePx).toBe(SEASON2_CLASSIC_SIZE_PX);
    expect(metrics.s2SidePx).toBe(SEASON2_TERRITORY_SIZE_PX);
    expect(metrics.s2SideM).toBe(165);
    expect(metrics.s2AreaM2).toBe(27225);
    expect(metrics.s2Total16AreaM2).toBe(435600);
    expect(metrics.perTerritoryRatio).toBe(5.76);
    expect(metrics.totalContinentRatio).toBe(1.88);

    setActiveWorldSizePx(SEASON2_TERRITORY_SIZE_PX);
    expect(getActiveWorldHalfPx()).toBe(2640);
    expect(toWorldX(2640)).toBe(0);
    expect(toWorldZ(2640)).toBe(0);
    expect(toWorldX(0)).toBeCloseTo(-82.5, 4);
    expect(toWorldZ(5280)).toBeCloseTo(82.5, 4);

    resetActiveWorldSizePx();
    expect(getActiveWorldHalfPx()).toBe(1100);
  });

  it('executa Chunk Streaming 4x4 e culling adaptativo LOD0/LOD1 para Android', () => {
    const streamer = new ChunkStreamer3D(SEASON2_TERRITORY_SIZE_PX, SEASON2_CHUNK_GRID);
    expect(streamer.gridSize).toBe(4);
    expect(streamer.chunkSizeMeters).toBeCloseTo(41.25, 3);

    // Adiciona objetos distribuídos nos cantos e centro
    streamer.addObject(new THREE.Group(), 0, 0, 'lod0_detail');
    streamer.addObject(new THREE.Group(), -72, -72, 'lod1_structure');
    streamer.addObject(new THREE.Group(), 72, 72, 'lod0_detail');

    // No canto sudoeste em modo High, cantos distantes são podados (culled)
    streamer.update(-70, -70, 'high', 0);
    const highMetrics = streamer.getMetrics();
    expect(highMetrics.totalChunks).toBe(16);
    expect(highMetrics.visibleChunks).toBeGreaterThan(0);
    expect(highMetrics.culledChunks).toBeGreaterThan(0);

    // Em mobile_eco, o raio de streaming e LOD0 fica ainda mais restrito
    streamer.update(0, 0, 'mobile_eco', 2);
    const ecoMetrics = streamer.getMetrics();
    expect(ecoMetrics.activeRadiusMeters).toBeLessThan(highMetrics.activeRadiusMeters);
    expect(ecoMetrics.lod0RadiusMeters).toBeLessThan(highMetrics.lod0RadiusMeters);
    expect(ecoMetrics.culledChunks).toBeGreaterThan(0);

    streamer.dispose();
  });

  it('instancia todos os 16 territórios 4x4 com worldSize=5280, chefes, ambiente 3D e relevo sem bloqueios', () => {
    const dummyTex = new THREE.Texture() as unknown as THREE.CanvasTexture;
    const stubTextures: ProceduralTexturePack = {
      groundColor: dummyTex,
      groundBump: dummyTex,
      groundNormal: dummyTex,
      groundRoughness: dummyTex,
      stoneColor: dummyTex,
      stoneBump: dummyTex,
      metalBrushedBump: dummyTex,
      runeSealTexture: dummyTex,
      arcaneRuneCircleTexture: dummyTex,
      smokePuffTexture: dummyTex,
      contactShadowTexture: dummyTex,
      glowSpriteTexture: dummyTex,
      scorchDecalTexture: dummyTex,
      slashGradientTexture: dummyTex,
      waterNormalTexture: dummyTex,
      dispose: () => {},
    };

    for (const tile of SEASON2_WORLD_TILES) {
      const engine = buildS2Engine(tile);
      expect(engine.worldSize).toBe(5280);

      // Centro jogável sem colisão imediata
      const spawnOk = engine.obstacles.every(
        (obs) => Math.hypot(obs.x - 2640, obs.y - 2640) > obs.radius + 45
      );
      expect(spawnOk).toBe(true);

      // Elevação de terreno determinística
      const centerHeight = engine.sampleTerrainHeight(2640, 2640);
      expect(Number.isFinite(centerHeight)).toBe(true);

      // Todos os 15 territórios fora da zona segura possuem chefe territorial e voo dracônico
      if (!tile.isSafeZone) {
        const tBoss = engine.enemies.find((e) => e.isTerritorialBoss);
        expect(tBoss).toBeTruthy();
        expect(engine.getHudSnapshot().dragonMount?.canFlyHere).toBe(true);
      }

      // Cenário 3D + ChunkStreamer 4x4 constrói e faz update/dispose limpo para todos os 16 territórios
      const env = buildSeason2Environment3D(
        tile,
        SEASON2_TERRITORY_SIZE_PX,
        stubTextures,
        BIOME_PALETTES[tile.mapId],
        true,
        'balanced'
      );
      env.update(1.0, 0, 0, 'mobile_eco', 2);
      const metrics = env.streamer.getMetrics();
      expect(metrics.totalChunks).toBe(16);
      expect(metrics.visibleChunks).toBeGreaterThan(0);
      env.dispose();
    }

    // Capital (06) tem elevação plana na Grande Praça central e terraço no castelo
    expect(sampleSeason2TerrainHeightMeters('s2_06', 2640, 2640)).toBe(0);
    expect(sampleSeason2TerrainHeightMeters('s2_06', 1478, 1161)).toBeGreaterThan(0.5);
    // Coração do Poder (11) tem degraus ascendentes até o pináculo celeste
    expect(sampleSeason2TerrainHeightMeters('s2_11', 2640, 1267)).toBeGreaterThan(
      sampleSeason2TerrainHeightMeters('s2_11', 500, 500)
    );
    // Santuário dos Anciões Alados (16) eleva no Trono Supremo
    expect(sampleSeason2TerrainHeightMeters('s2_16', 2640, 1267)).toBeGreaterThan(2.0);
  });

  it('detecta segredos terrestres e aéreos (voo dracônico obrigatório) nos territórios centrais', () => {
    const onSecret = vi.fn();
    const t11 = getSeason2TileById('s2_11')!;
    const engine = buildS2Engine(t11, {
      onSeason2SecretDiscovered: onSecret,
    });

    const skySecret = engine.liveSecrets.find((s) => s.id === 'sec_11_sky_seal');
    const warArchive = engine.liveSecrets.find((s) => s.id === 'sec_11_war_archive');
    expect(skySecret).toBeTruthy();
    expect(skySecret?.requiresFlight).toBe(true);
    expect(warArchive?.requiresFlight).toBe(false);

    // Aproxima a pé do segredo aéreo — não deve desbloquear sem voo
    engine.player.x = skySecret!.x;
    engine.player.y = skySecret!.y;
    engine.step(0.05, makeInput());
    expect(skySecret!.discovered).toBe(false);

    // Monta no dragão e sobe em voo (altitude >= 58) — deve descobrir imediatamente
    engine.step(0.016, makeInput({ toggleMount: true }));
    for (let i = 0; i < 16; i++) {
      engine.step(0.02, makeInput());
    }
    engine.step(0.016, makeInput({ mountTakeoff: true }));
    for (let i = 0; i < 25; i++) {
      engine.step(0.05, makeInput({ altitudeDelta: 1 }));
    }
    expect(skySecret!.discovered).toBe(true);
    expect(onSecret).toHaveBeenCalledWith('sec_11_sky_seal', expect.any(String));

    // Segredo terrestre em Sylvanor (10) descobre a pé
    const onSecret10 = vi.fn();
    const t10 = getSeason2TileById('s2_10')!;
    const eng10 = buildS2Engine(t10, { onSeason2SecretDiscovered: onSecret10 });
    const rootCrypt = eng10.liveSecrets.find((s) => s.id === 'sec_10_dungeon_roots')!;
    eng10.player.x = rootCrypt.x;
    eng10.player.y = rootCrypt.y;
    eng10.step(0.05, makeInput());
    expect(rootCrypt.discovered).toBe(true);
    expect(onSecret10).toHaveBeenCalledWith('sec_10_dungeon_roots', expect.any(String));
  });

  it('controla chefes territoriais móveis com patrulha, perseguição ativa e abate sem encerrar partida', () => {
    const onBossDefeated = vi.fn();
    const onFinish = vi.fn();
    const t07 = getSeason2TileById('s2_07')!;
    const engine = buildS2Engine(t07, {
      onSeason2BossDefeated: onBossDefeated,
      onFinish,
    });

    const boss = engine.enemies.find((e) => e.isTerritorialBoss);
    expect(boss).toBeTruthy();
    expect(boss!.territorialBossId).toBe('s2_boss_ferro_negro');
    expect(boss!.isChasingPlayer).toBe(false);

    // Longe do chefe, ele patrulha e se move
    const startX = boss!.x;
    const startY = boss!.y;
    engine.player.x = 400;
    engine.player.y = 400;
    for (let i = 0; i < 15; i++) {
      engine.step(0.1, makeInput());
    }
    expect(Math.hypot(boss!.x - startX, boss!.y - startY)).toBeGreaterThan(2);
    expect(boss!.isChasingPlayer).toBe(false);

    // Aproxima dentro do aggroRadius -> ativa perseguição
    engine.player.x = boss!.x - 220;
    engine.player.y = boss!.y;
    engine.step(0.05, makeInput());
    expect(boss!.isChasingPlayer).toBe(true);

    // Abate o chefe -> concede recompensa e dispara callback sem chamar onFinish
    const coinsBefore = engine.coinsCollectedInMatch;
    (engine as unknown as {
      damageEnemy: (e: typeof boss, amt: number, isCrit: boolean) => void;
    }).damageEnemy(boss, boss!.hp + 9999, true);

    expect(onBossDefeated).toHaveBeenCalledWith('s2_boss_ferro_negro', boss!.name);
    expect(onFinish).not.toHaveBeenCalled();
    expect(engine.coinsCollectedInMatch).toBeGreaterThanOrEqual(coinsBefore + 280);
  });

  it('valida transições em toda a grade 4x4 (01..16), limites do continente e compatibilidade dracônica', () => {
    const t01 = getSeason2TileById('s2_01')!;
    const t04 = getSeason2TileById('s2_04')!;
    const t06 = getSeason2TileById('s2_06')!;
    const t07 = getSeason2TileById('s2_07')!;
    const t10 = getSeason2TileById('s2_10')!;
    const t11 = getSeason2TileById('s2_11')!;
    const t15 = getSeason2TileById('s2_15')!;
    const t16 = getSeason2TileById('s2_16')!;

    // Portais internos e fronteiras da Etapa 5 liberados
    expect(canTraverseSeason2Edge(t06, 'north').allowed).toBe(true); // -> 02
    expect(canTraverseSeason2Edge(t06, 'west').allowed).toBe(true); // -> 05
    expect(canTraverseSeason2Edge(t06, 'east').allowed).toBe(true); // -> 07
    expect(canTraverseSeason2Edge(t06, 'south').allowed).toBe(true); // -> 10
    expect(canTraverseSeason2Edge(t07, 'east').allowed).toBe(true); // -> 08
    expect(canTraverseSeason2Edge(t10, 'south').allowed).toBe(true); // -> 14
    expect(canTraverseSeason2Edge(t11, 'east').allowed).toBe(true); // -> 12
    expect(canTraverseSeason2Edge(t15, 'east').allowed).toBe(true); // -> 16

    // Apenas limites geográficos externos do continente 4x4 retornam allowed=false
    expect(canTraverseSeason2Edge(t01, 'north').allowed).toBe(false);
    expect(canTraverseSeason2Edge(t01, 'west').allowed).toBe(false);
    expect(canTraverseSeason2Edge(t04, 'east').allowed).toBe(false);
    expect(canTraverseSeason2Edge(t16, 'south').allowed).toBe(false);
    expect(canTraverseSeason2Edge(t16, 'east').allowed).toBe(false);

    // Posição oposta de entrada em arena 5280px
    const eastSpawn = getOppositeEntryPosition('east', SEASON2_TERRITORY_SIZE_PX, 320);
    expect(eastSpawn.x).toBe(320);
    expect(eastSpawn.y).toBe(2640);
    const northSpawn = getOppositeEntryPosition('north', SEASON2_TERRITORY_SIZE_PX, 320);
    expect(northSpawn.y).toBe(SEASON2_TERRITORY_SIZE_PX - 320);

    // Montaria dracônica nos 16 territórios da Temporada 2
    const compat = getSeason2MountCompatibility();
    expect(compat).toHaveLength(16);
    expect(compat.every((c) => c.prototypePlayable && c.landingZoneCount >= 2)).toBe(true);
    expect(compat.filter((c) => c.rules.canFly)).toHaveLength(16); // montar/voar em qualquer lugar, inclusive Capital

    const rules06 = evaluateMountAreaRules({ mapId: t06.mapId, openWorldTile: t06 });
    expect(rules06.canMount).toBe(true);
    expect(rules06.canFly).toBe(true); // Zona segura da Capital: voo liberado

    const rules11 = evaluateMountAreaRules({ mapId: t11.mapId, openWorldTile: t11 });
    expect(rules11.canMount).toBe(true);
    expect(rules11.canFly).toBe(true);
    expect(rules11.maxAllowedAltitude).toBe(360);

    const rules15 = evaluateMountAreaRules({ mapId: t15.mapId, openWorldTile: t15 });
    expect(rules15.canFly).toBe(true);

    const pad = findNearbySeason2LandingZone(t06, 2640, 5280 * 0.78);
    expect(pad?.id).toBe('lz_06_terrace');
  });

  it('migra perfis legados v4 preservando itens, moedas e dragões e mantendo chaves <= 40 para o Firestore', () => {
    const legacyV4 = createDefaultProfile();
    legacyV4.schemaVersion = 4;
    legacyV4.playerId = 'legacy_veteran_01';
    legacyV4.playerName = 'KaelVeterano';
    legacyV4.coins = 9450;
    legacyV4.crystals = 180;
    legacyV4.unlockedHeroes = ['kael', 'lunara', 'theron'];
    legacyV4.campaign.activeDragonId = 'ignar';
    legacyV4.campaign.dragons.ignar = {
      ...legacyV4.campaign.dragons.ignar,
      dragonId: 'ignar',
      level: 28,
      xp: 120,
      unlocked: true,
    };
    legacyV4.currentCoords = { x: 2, y: 3 };
    legacyV4.discoveredMaps = ['0,0', '2,3'];
    legacyV4.unlockedZaaps = ['3,3'];
    legacyV4.worldExploration = {
      ...legacyV4.worldExploration!,
      discoveredSectors: ['0,0', '2,3'],
    };
    delete (legacyV4 as { season2?: unknown }).season2;

    const migrated = normalizeProfile(legacyV4);
    expect(migrated.schemaVersion).toBe(4);
    expect(migrated.coins).toBe(9450);
    expect(migrated.crystals).toBe(180);
    expect(migrated.campaign.dragons.ignar.level).toBe(28);
    expect(migrated.currentCoords).toEqual({ x: 2, y: 3 });
    expect(migrated.discoveredMaps).toContain('2,3');
    expect(migrated.worldExploration?.discoveredSectors).toContain('2,3');

    // Estado da Temporada 2 inicializado sem interferir na T1
    const s2Default = createDefaultSeason2PlayerState();
    expect(migrated.season2).toBeDefined();
    expect(migrated.season2?.activeContinent).toBe(s2Default.activeContinent);
    expect(migrated.season2?.currentTerritoryNumber).toBe(6);
    expect(migrated.season2?.discoveredTerritories).toContain('s2_06');

    // Limite estrito de chaves top-level do firestore.rules (<= 40).
    // Skins (39) + profissões (40): no limite exato da regra atual.
    // Próxima chave nova exige publicar regra com limite maior antes.
    const fresh = createDefaultProfile();
    expect(Object.keys(migrated).length).toBeLessThanOrEqual(40);
    expect(Object.keys(fresh).length).toBeLessThanOrEqual(40);
  });
});
