import { describe, expect, it } from 'vitest';
import {
  getSeason2CharactersForTerritory,
  getSeason2MonstersForTerritory,
  resolveSeason2MonsterVariant,
  SEASON2_NEW_CHARACTERS,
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
    // Territórios com Zaap continuam com o portal (sem NPC prévio no blueprint).
    for (const tile of SEASON2_WORLD_TILES) {
      if (!tile.hasZaap) continue;
      const hasZaapNpc = tile.npcs.some((n) => n.role === 'zaap');
      const blueprintHasNpcs = tile.npcs.some((n) => n.id.startsWith('s2_npc_'));
      if (!blueprintHasNpcs) expect(hasZaapNpc).toBe(true);
    }
  });
});
