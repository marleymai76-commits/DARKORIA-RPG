import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  getSeason2CharactersForTerritory,
  getSeason2MonstersForTerritory,
  resolveSeason2MonsterVariant,
  SEASON2_NEW_CHARACTERS,
  SEASON2_SIDE_STAGES,
  SEASON2_TERRITORY_INFO,
  SEASON2_UNIQUE_MONSTERS,
} from '../data/season2Progression';
import { SEASON2_WORLD_TILES } from '../data/season2World';

// Temporada 2 ligada à jogabilidade (2026-12-26): os 30 monstros inéditos
// e os personagens novos precisam aparecer de verdade no mundo aberto,
// não só na contagem do modal.
describe('season2 monsters and characters wired into the open world', () => {
  it('every non-safe territory spawns its own season 2 monsters', () => {
    const wiredIds = new Set<string>();
    for (const tile of SEASON2_WORLD_TILES) {
      if (tile.isSafeZone) continue;
      const expected = getSeason2MonstersForTerritory(tile.territoryNumber ?? 0);
      expect(expected.length).toBeGreaterThan(0);
      const groupIds = tile.monsterGroups.map((g) => g.season2MonsterId);
      for (const monster of expected) {
        expect(groupIds).toContain(monster.id);
        wiredIds.add(monster.id);
      }
    }
    // Capital (território seguro) não tem monstros; os demais 28+ aparecem.
    expect(wiredIds.size).toBeGreaterThanOrEqual(28);
    expect(wiredIds.size).toBeLessThanOrEqual(SEASON2_UNIQUE_MONSTERS.length);
  });

  it('variant gives each monster its own name, colors and strength', () => {
    for (const monster of SEASON2_UNIQUE_MONSTERS) {
      const variant = resolveSeason2MonsterVariant(monster.id);
      expect(variant).not.toBeNull();
      expect(variant!.def.name).toBe(monster.name);
      expect(variant!.hpMult).toBeGreaterThan(1);
      expect(variant!.damageMult).toBeGreaterThan(1);
      expect(variant!.xpMult).toBeGreaterThan(1);
      expect(variant!.groupCount).toBeGreaterThanOrEqual(2);
      expect(variant!.groupCount).toBeLessThanOrEqual(6);
      expect(variant!.isElite).toBe(
        monster.threatTier === 'elite' || monster.threatTier === 'lendario'
      );
    }
    expect(resolveSeason2MonsterVariant('nao_existe')).toBeNull();
    expect(resolveSeason2MonsterVariant(undefined)).toBeNull();
  });

  it('legendary monsters are rarer and stronger than common ones', () => {
    const common = SEASON2_UNIQUE_MONSTERS.find((m) => m.threatTier === 'comum')!;
    const legendary = SEASON2_UNIQUE_MONSTERS.find((m) => m.threatTier === 'lendario')!;
    const commonVariant = resolveSeason2MonsterVariant(common.id)!;
    const legendaryVariant = resolveSeason2MonsterVariant(legendary.id)!;
    expect(legendaryVariant.hpMult).toBeGreaterThan(commonVariant.hpMult);
    expect(legendaryVariant.groupCount).toBeLessThan(commonVariant.groupCount);
  });

  it('new characters stand as NPCs in their territories, zaap kept', () => {
    for (const character of SEASON2_NEW_CHARACTERS) {
      expect(getSeason2CharactersForTerritory(character.territoryNumber)).toContainEqual(
        character
      );
      const tile = SEASON2_WORLD_TILES.find(
        (t) => t.territoryNumber === character.territoryNumber
      )!;
      const npc = tile.npcs.find((n) => n.id === character.id);
      expect(npc?.name).toBe(character.name);
      expect(npc?.greeting).toBe(character.bio);
    }
    // Todo território com Zaap tem NPC do obelisco (botão Viajar ao encostar).
    for (const tile of SEASON2_WORLD_TILES) {
      if (!tile.hasZaap) continue;
      expect(tile.npcs.some((n) => n.role === 'zaap')).toBe(true);
    }
  });
});

describe('auditoria: tema/nível, chefe no teleporte e rota das 84 fases', () => {
  it('monster theme and level match their territory', () => {
    const elementByBiome: Record<string, string[]> = {
      glacius_peaks: ['gelo', 'tempestade'],
      ignar_volcanic: ['fogo', 'terra'],
      noxar_swamp: ['sombra', 'natureza', 'astral'],
      cursed_forest: ['natureza', 'sombra', 'fogo'],
      ancient_ruins: ['terra', 'tempestade', 'sombra', 'astral', 'gelo', 'fogo'],
      aetherion_sanctuary: ['astral', 'sombra', 'tempestade'],
    };
    for (const tile of SEASON2_WORLD_TILES) {
      if (tile.isSafeZone) {
        expect(getSeason2MonstersForTerritory(tile.territoryNumber ?? 0)).toEqual([]);
        continue;
      }
      const monsters = getSeason2MonstersForTerritory(tile.territoryNumber ?? 0);
      expect(monsters.length).toBe(2);
      for (const monster of monsters) {
        expect(monster.levelRange[0]).toBeGreaterThanOrEqual(tile.levelRange[0]);
        expect(monster.levelRange[1]).toBeLessThanOrEqual(tile.levelRange[1]);
        expect(elementByBiome[tile.biome]).toContain(monster.element);
      }
    }
    expect(SEASON2_UNIQUE_MONSTERS).toHaveLength(30);
  });

  it('territorial boss home is far from the zaap arrival point', () => {
    for (const tile of SEASON2_WORLD_TILES) {
      const boss = tile.territorialBoss;
      if (!boss) continue;
      const ws = tile.worldSizePx ?? 5280;
      const dist = Math.hypot((boss.xPct - 0.5) * ws, (boss.yPct - 0.5) * ws);
      expect(dist).toBeGreaterThan(boss.aggroRadius);
    }
    const engine = readFileSync('src/game/engine.ts', 'utf8');
    expect(engine).toContain('playerAtZaap');
  });

  it('84 side stages have a screen route and combat territories only', () => {
    expect(SEASON2_SIDE_STAGES).toHaveLength(84);
    for (const stage of SEASON2_SIDE_STAGES) {
      expect(stage.territoryNumber).not.toBe(6);
      const info = SEASON2_TERRITORY_INFO[stage.territoryNumber];
      expect(stage.title).toContain(info.name);
      expect(stage.recommendedLevel).toBeGreaterThanOrEqual(info.levelRange[0]);
      expect(stage.recommendedLevel).toBeLessThanOrEqual(info.levelRange[1]);
    }
    const campaign = readFileSync('src/components/CampaignScreen.tsx', 'utf8');
    expect(campaign).toContain('Temporada 2 · 84 Fases');
    expect(campaign).toContain('onStartSeason2SideStage');
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain('handleStartSeason2SideStage');
    expect(app).toContain('completedSideStages');
  });
});
