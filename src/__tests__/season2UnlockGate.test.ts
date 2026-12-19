import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_STAGE_ORDER,
  createDefaultNarrativeCampaignState,
  normalizeNarrativeCampaignState,
} from '../data/campaign';
import { MONSTERS } from '../data/enemies';
import { getHeroEffectiveStats } from '../data/heroes';
import {
  evaluateSeason2Unlock,
  getSeason2CharactersForTerritory,
  getSeason2MonstersForTerritory,
  getSeason2SideStagesForTerritory,
  isSeason1OfficiallyCompleted,
  SEASON1_BASE_UNIQUE_MONSTERS_COUNT,
  SEASON1_FINAL_STAGE_ID,
  SEASON1_TOTAL_REQUIRED_STAGES,
  SEASON2_CONTENT_SUMMARY,
  SEASON2_LOCK_MESSAGE,
  SEASON2_NEW_CHARACTERS,
  SEASON2_SIDE_STAGES,
  SEASON2_UNIQUE_MONSTERS,
} from '../data/season2Progression';
import { getSeason2TileByNumber, SEASON2_WORLD_TILES } from '../data/season2World';
import { WORLD_MAP_TILES } from '../data/worldMap';
import { DarkoriaEngine } from '../game/engine';
import { createDefaultProfile, normalizeProfile } from '../services/storage';
import type { NarrativeCampaignState, StageCompletionRecord } from '../types/game';

function makeCompletedStages(stageIds: string[]): Record<string, StageCompletionRecord> {
  const map: Record<string, StageCompletionRecord> = {};
  for (const id of stageIds) {
    map[id] = {
      stageId: id,
      completedDifficulties: ['normal'],
      firstClearedAt: 1700000000000,
      lastClearedAt: 1700000000000,
      clearCount: 1,
      bestTimeSec: 120,
      sideQuestCompleted: true,
    };
  }
  return map;
}

describe('DARKORIA — Progressão Obrigatória Entre Temporadas (T1 → T2)', () => {
  it('exige mensagem oficial de bloqueio exata', () => {
    expect(SEASON2_LOCK_MESSAGE).toBe(
      'Conclua a Primeira Temporada para desbloquear a Segunda Temporada'
    );
  });

  it('bloqueia jogador nível 99 que não concluiu a campanha principal (0/28)', () => {
    const profile = createDefaultProfile();
    const highLevelProfile = normalizeProfile({
      ...profile,
      accountLevel: 99,
      heroLevels: { ...profile.heroLevels, kael: 99 },
      stats: { ...profile.stats, highestLevel: 99, matchesPlayed: 500, matchesWon: 400 },
      campaign: {
        ...profile.campaign,
        narrative: createDefaultNarrativeCampaignState(),
      },
    });

    const evalRes = evaluateSeason2Unlock(
      highLevelProfile.campaign.narrative,
      highLevelProfile.season2
    );
    expect(evalRes.unlocked).toBe(false);
    expect(evalRes.season1Completed).toBe(false);
    expect(evalRes.completedStageCount).toBe(0);
    expect(evalRes.totalRequiredStages).toBe(28);
    expect(evalRes.azrakDefeated).toBe(false);
    expect(evalRes.message).toBe(SEASON2_LOCK_MESSAGE);
    expect(evalRes.missingObjectives.length).toBeGreaterThan(0);
    expect(isSeason1OfficiallyCompleted(highLevelProfile.campaign.narrative)).toBe(false);
  });

  it('bloqueia jogador com 27/28 fases mesmo se Azrak já constar derrotado', () => {
    const almostAllStages = CAMPAIGN_STAGE_ORDER.filter((id) => id !== 'cap3_s2');
    const narrative: NarrativeCampaignState = {
      ...createDefaultNarrativeCampaignState(),
      completedStages: makeCompletedStages(almostAllStages),
      azrakDefeated: true,
      nightmareUnlocked: true,
    };

    const evalRes = evaluateSeason2Unlock(narrative);
    expect(evalRes.unlocked).toBe(false);
    expect(evalRes.completedStageCount).toBe(27);
    expect(evalRes.missingStageIds).toEqual(['cap3_s2']);
    expect(evalRes.message).toBe(SEASON2_LOCK_MESSAGE);
  });

  it('bloqueia jogador com 27/28 fases faltando exatamente a batalha final (cap7_s4)', () => {
    const withoutFinal = CAMPAIGN_STAGE_ORDER.filter((id) => id !== SEASON1_FINAL_STAGE_ID);
    const narrative: NarrativeCampaignState = {
      ...createDefaultNarrativeCampaignState(),
      completedStages: makeCompletedStages(withoutFinal),
      azrakDefeated: false,
    };

    const evalRes = evaluateSeason2Unlock(narrative);
    expect(evalRes.unlocked).toBe(false);
    expect(evalRes.azrakDefeated).toBe(false);
    expect(evalRes.missingStageIds).toEqual([SEASON1_FINAL_STAGE_ID]);
  });

  it('rejeita adulteração local de season2Unlocked / season1CompletedAt sem conclusão real', () => {
    const base = createDefaultProfile();
    const tampered = normalizeProfile({
      ...base,
      campaign: {
        ...base.campaign,
        narrative: {
          ...createDefaultNarrativeCampaignState(),
          season2Unlocked: true,
          season1CompletedAt: 1710000000000,
        },
      },
      season2: {
        ...base.season2!,
        activeContinent: 'despertar_dos_ceus',
        season2Unlocked: true,
        season1CompletedAt: 1710000000000,
        discoveredTerritories: ['s2_06', 's2_01', 's2_11'],
        unlockedZaaps: ['s2_06', 's2_11'],
      },
      inventory: base.inventory,
      coins: 12345,
      crystals: 678,
    });

    // Não permite desbloqueio por flag falsificada
    const normNarrative = normalizeNarrativeCampaignState(tampered.campaign.narrative);
    expect(normNarrative.season2Unlocked).toBe(false);
    expect(normNarrative.season1CompletedAt).toBeNull();
    expect(tampered.season2?.season2Unlocked).toBe(false);
    expect(tampered.season2?.season1CompletedAt).toBeNull();
    expect(tampered.season2?.activeContinent).toBe('darkoria_classic');

    // Preserva integralmente inventário, moedas, cristais e territórios descobertos
    expect(tampered.coins).toBe(12345);
    expect(tampered.crystals).toBe(678);
    expect(tampered.inventory.length).toBe(base.inventory.length);
    expect(tampered.season2?.discoveredTerritories).toContain('s2_01');
    expect(tampered.season2?.discoveredTerritories).toContain('s2_11');
  });

  it('desbloqueia permanentemente a T2 ao concluir todas as 28 fases + Azrak e preserva a T1', () => {
    const base = createDefaultProfile();
    const completedAt = 1725000000000;
    const completedProfile = normalizeProfile({
      ...base,
      coins: 9999,
      crystals: 450,
      campaign: {
        ...base.campaign,
        dragons: {
          ...base.campaign.dragons,
          ignar: { ...base.campaign.dragons.ignar, unlocked: true, level: 12 },
        },
        narrative: {
          ...createDefaultNarrativeCampaignState(),
          completedStages: makeCompletedStages(CAMPAIGN_STAGE_ORDER),
          azrakDefeated: true,
          nightmareUnlocked: true,
          season1CompletedAt: completedAt,
          season2Unlocked: true,
        },
      },
      season2: {
        ...base.season2!,
        activeContinent: 'despertar_dos_ceus',
        currentTerritoryNumber: 6,
      },
    });

    const evalRes = evaluateSeason2Unlock(
      completedProfile.campaign.narrative,
      completedProfile.season2
    );
    expect(evalRes.unlocked).toBe(true);
    expect(evalRes.season1Completed).toBe(true);
    expect(evalRes.completedStageCount).toBe(SEASON1_TOTAL_REQUIRED_STAGES);
    expect(evalRes.progressPct).toBe(100);
    expect(evalRes.azrakDefeated).toBe(true);
    expect(evalRes.permanentlyUnlockedAt).toBe(completedAt);
    expect(completedProfile.season2?.season2Unlocked).toBe(true);
    expect(completedProfile.season2?.activeContinent).toBe('despertar_dos_ceus');

    // Heróis, moedas, cristais, dragões e todos os 49 mapas da T1 permanecem preservados
    expect(completedProfile.coins).toBe(9999);
    expect(completedProfile.crystals).toBe(450);
    expect(completedProfile.campaign.dragons.ignar.unlocked).toBe(true);
    expect(WORLD_MAP_TILES.length).toBe(49);
  });

  it('garante estrutura da Temporada 2: 3x monstros únicos, 3x fases secundárias e zero ovos/dragões', () => {
    expect(MONSTERS.length).toBe(SEASON1_BASE_UNIQUE_MONSTERS_COUNT);
    expect(SEASON2_UNIQUE_MONSTERS.length).toBe(SEASON1_BASE_UNIQUE_MONSTERS_COUNT * 3); // 30
    expect(SEASON2_SIDE_STAGES.length).toBe(SEASON1_TOTAL_REQUIRED_STAGES * 3); // 84
    expect(SEASON2_WORLD_TILES.length).toBe(16);
    expect(SEASON2_NEW_CHARACTERS.length).toBeGreaterThanOrEqual(6);

    // IDs únicos em todos os monstros e fases secundárias
    expect(new Set(SEASON2_UNIQUE_MONSTERS.map((m) => m.id)).size).toBe(30);
    expect(new Set(SEASON2_UNIQUE_MONSTERS.map((m) => m.name)).size).toBe(30);
    expect(new Set(SEASON2_SIDE_STAGES.map((s) => s.id)).size).toBe(84);

    // Nenhuma criatura ou fase secundária distribui ovos ou dragões
    expect(SEASON2_UNIQUE_MONSTERS.every((m) => m.containsEggOrDragon === false)).toBe(true);
    expect(SEASON2_SIDE_STAGES.every((s) => s.containsEggOrDragon === false)).toBe(true);

    // Resumo consistente
    expect(SEASON2_CONTENT_SUMMARY.uniqueMonstersCount).toBe(30);
    expect(SEASON2_CONTENT_SUMMARY.sideStagesCount).toBe(84);
    expect(SEASON2_CONTENT_SUMMARY.territoriesCount).toBe(16);
    expect(SEASON2_CONTENT_SUMMARY.territorialBossesCount).toBe(15);
  });

  it('conecta monstros exclusivos, fases secundárias e novos personagens da T2 ao motor de jogo real', () => {
    const profile = createDefaultProfile();
    const s2Tile1 = getSeason2TileByNumber(1)!; // Terra de magma (não segura)
    const s2Tile6 = getSeason2TileByNumber(6)!; // Capital / território com NPC nomeado

    const t1Monsters = getSeason2MonstersForTerritory(1);
    const t1SideStages = getSeason2SideStagesForTerritory(1);
    expect(t1Monsters.length).toBeGreaterThan(0);
    expect(t1SideStages.length).toBeGreaterThan(0);
    expect(t1Monsters.every((m) => m.containsEggOrDragon === false)).toBe(true);

    const engineVolcano = new DarkoriaEngine({
      heroId: 'kael',
      mapId: s2Tile1.mapId,
      effectiveStats: getHeroEffectiveStats('kael', 15),
      settings: profile.settings,
      isOpenWorld: true,
      isSafeZone: false,
      openWorldTile: s2Tile1,
    });

    const spawnedNames = engineVolcano.liveMonsterGroups.flatMap((g) =>
      g.members.map((m) => m.displayName).filter(Boolean)
    );
    expect(spawnedNames.length).toBeGreaterThan(0);
    for (const name of spawnedNames) {
      expect(t1Monsters.some((m) => m.name === name)).toBe(true);
    }

    const t6Chars = getSeason2CharactersForTerritory(6);
    expect(t6Chars.length).toBeGreaterThan(0);
    const engineCapital = new DarkoriaEngine({
      heroId: 'kael',
      mapId: s2Tile6.mapId,
      effectiveStats: getHeroEffectiveStats('kael', 15),
      settings: profile.settings,
      isOpenWorld: true,
      isSafeZone: true,
      openWorldTile: s2Tile6,
    });
    const npcIds = engineCapital.liveTileNpcs.map((entry) => entry.npc.id);
    for (const ch of t6Chars) {
      expect(npcIds).toContain(ch.id);
    }
  });
});
