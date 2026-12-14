import { describe, expect, it } from 'vitest';
import { getWorldTileByCoords, WORLD_MAP_TILES } from '../data/worldMap';
import {
  ALL_SIDE_QUEST_IDS,
  getActiveTrackedObjective,
  getSectorBiomeHazard,
  rollDynamicSectorEvent,
} from '../data/worldQuestsAndEvents';
import {
  applyAltarBlessing,
  completeSideQuestStage,
  createDefaultProfile,
  getCombinedHeroCombatStats,
  normalizeProfile,
} from '../services/storage';

describe('DARKORIA — Expansão Mundo Aberto 7x7 & Migração v3 -> v4', () => {
  it('migra saves schemaVersion: 3 para 4 preservando progresso e criando worldExploration', () => {
    const oldSave = createDefaultProfile();
    oldSave.schemaVersion = 3;
    oldSave.coins = 7777;
    oldSave.discoveredMaps = ['0,0', '0,1', '1,0'];
    delete (oldSave as { worldExploration?: unknown }).worldExploration;

    const migrated = normalizeProfile(oldSave);
    expect(migrated.schemaVersion).toBe(4);
    expect(migrated.coins).toBe(7777);
    expect(migrated.worldExploration).toBeTruthy();
    expect(migrated.worldExploration?.discoveredSectors).toContain('0,1');
    expect(migrated.worldExploration?.discoveredSectors).toContain('1,0');
    expect(Object.keys(migrated.worldExploration!.sideQuests)).toHaveLength(5);
  });

  it('conclui etapas das histórias secundárias, concede buffs permanentes, alimenta pistas dos ovos e desbloqueia masmorra na 3ª pista', () => {
    let profile = createDefaultProfile();
    const baseStats = getCombinedHeroCombatStats(profile, 'kael');

    const r1 = completeSideQuestStage(profile, 'ignar_torin_ashes', 0);
    profile = r1.profile;
    expect(r1.clueUnlocked).toBe(0);
    expect(r1.dungeonUnlocked).toBe(false);
    expect(profile.campaign.eggs.ignar.cluesFound).toEqual([0]);
    expect(profile.worldExploration?.permanentExplorationBuffs.damagePct).toBeCloseTo(0.05);

    const boostedStats = getCombinedHeroCombatStats(profile, 'kael');
    expect(boostedStats.damage).toBeGreaterThan(baseStats.damage);

    const r2 = completeSideQuestStage(profile, 'ignar_torin_ashes', 1);
    profile = r2.profile;
    expect(profile.campaign.eggs.ignar.cluesFound).toEqual([0, 1]);

    const r3 = completeSideQuestStage(profile, 'ignar_torin_ashes', 2);
    profile = r3.profile;
    expect(r3.dungeonUnlocked).toBe(true);
    expect(profile.campaign.eggs.ignar.cluesFound).toEqual([0, 1, 2]);
    expect(profile.campaign.eggs.ignar.dungeonUnlocked).toBe(true);
    expect(profile.campaign.journal.some((j) => j.id.includes('ignar_torin_ashes'))).toBe(true);
  });

  it('expõe as 5 cadeias de missões, mecânicas de bioma e eventos dinâmicos', () => {
    expect(WORLD_MAP_TILES).toHaveLength(49);
    expect(ALL_SIDE_QUEST_IDS).toHaveLength(5);

    expect(getSectorBiomeHazard(getWorldTileByCoords(3, -3))?.kind).toBe('magma_fissure');
    expect(getSectorBiomeHazard(getWorldTileByCoords(-3, -3))?.kind).toBe('blizzard');
    expect(getSectorBiomeHazard(getWorldTileByCoords(-3, 2))?.kind).toBe('ambush_wraiths');
    expect(getSectorBiomeHazard(getWorldTileByCoords(3, 3))?.kind).toBe('healing_spores');
    expect(getSectorBiomeHazard(getWorldTileByCoords(0, 3))?.kind).toBe('shield_crystals');

    // Seguro nunca gera evento nem hazard
    expect(getSectorBiomeHazard(getWorldTileByCoords(0, 0))).toBeNull();
    expect(rollDynamicSectorEvent(getWorldTileByCoords(0, 0), () => 0.1)).toBeNull();
    expect(rollDynamicSectorEvent(getWorldTileByCoords(3, -3), () => 0.1)).not.toBeNull();

    let profile = createDefaultProfile();
    profile = applyAltarBlessing(profile, 'crit');
    expect(profile.worldExploration?.activeBlessing?.id).toBe('crit');

    const tracked = getActiveTrackedObjective(profile, { x: 0, y: 0 });
    expect(tracked).not.toBeNull();
    expect(tracked?.targetCoords).toEqual({ x: 2, y: -1 });
    expect(tracked?.distance).toBe(3);
  });
});
