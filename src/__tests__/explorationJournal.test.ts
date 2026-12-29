import { describe, expect, it } from 'vitest';
import {
  buildExplorationJournal,
  claimExplorationMilestone,
  recordKnownNpc,
} from '../data/explorationJournal';
import { createDefaultProfile, normalizeProfile } from '../services/storage';

describe('Diário de exploração (% por mapa)', () => {
  it('lista regiões da Temporada 1 e os 16 territórios da Temporada 2', () => {
    const journal = buildExplorationJournal(createDefaultProfile());
    const classic = journal.maps.filter((m) => m.continent === 'classic');
    const season2 = journal.maps.filter((m) => m.continent === 'season2');
    expect(classic.length).toBeGreaterThanOrEqual(7);
    expect(season2).toHaveLength(16);
    expect(journal.totalItems).toBeGreaterThan(100);
    expect(journal.overallPct).toBeGreaterThanOrEqual(0);
    expect(journal.overallPct).toBeLessThan(100);
  });

  it('sempre aponta um objetivo atual claro', () => {
    const journal = buildExplorationJournal(createDefaultProfile());
    expect(journal.objective).toBeTruthy();
    expect(journal.objective?.title.length).toBeGreaterThan(3);
  });

  it('progresso não repete: visitar e conhecer NPC contam uma vez só', () => {
    const profile = createDefaultProfile();
    const once = recordKnownNpc(profile, 'npc_torin');
    const twice = recordKnownNpc(once, 'npc_torin');
    expect(twice).toBe(once);
    const bastilha = buildExplorationJournal(twice).maps.find(
      (m) => m.id === 'classic_bastilha_hub'
    );
    expect(bastilha?.items.find((i) => i.id === 'npc_npc_torin')?.done).toBe(true);
  });

  it('marco de % paga uma vez só e fica salvo no perfil', () => {
    const profile = createDefaultProfile();
    const journal = buildExplorationJournal(profile);
    const claimable = journal.maps.find((m) => m.claimableMilestones.length > 0);
    expect(claimable).toBeTruthy();
    if (!claimable) return;
    const milestone = claimable.claimableMilestones[0];
    const res = claimExplorationMilestone(profile, claimable.id, milestone);
    expect(res).toBeTruthy();
    if (!res) return;
    expect(res.profile.coins).toBe(profile.coins + res.coins);
    expect(
      claimExplorationMilestone(res.profile, claimable.id, milestone)
    ).toBeNull();
    const normalized = normalizeProfile(res.profile);
    expect(normalized.explorationJournal?.claimedMilestones).toContain(
      `${claimable.id}:${milestone}`
    );
  });

  it('segredo e chefe da Temporada 2 entram na conta do território', () => {
    const profile = createDefaultProfile();
    profile.season2 = {
      ...(profile.season2 ?? {
        activeContinent: 'despertar_dos_ceus',
        currentTerritoryNumber: 6,
        discoveredTerritories: ['s2_06'],
        unlockedZaaps: ['s2_06'],
        defeatedTerritorialBosses: [],
        discoveredSecrets: [],
        unlockedDungeons: [],
      }),
      season2Unlocked: true,
      discoveredTerritories: ['s2_06', 's2_02'],
      defeatedTerritorialBosses: ['s2_boss_ignaroth'],
      discoveredSecrets: ['sec_02_ignar_rift'],
    };
    const magma = buildExplorationJournal(profile).maps.find(
      (m) => m.id === 'season2_s2_02'
    );
    expect(magma?.locked).toBe(false);
    expect(magma?.items.find((i) => i.id === 'boss_s2_boss_ignaroth')?.done).toBe(true);
    expect(magma?.items.find((i) => i.id === 'secret_sec_02_ignar_rift')?.done).toBe(true);
    expect(magma?.pct).toBeGreaterThan(0);
  });
});

import { buildDailyExplorationGuide } from '../data/explorationJournal';

describe('Guia diário de exploração (região nova + portal direto)', () => {
  it('aponta lugar nunca visitado, com destino de portal e próximo marco', () => {
    const guide = buildDailyExplorationGuide(createDefaultProfile(), '2026-12-29');
    expect(guide).toBeTruthy();
    if (!guide) return;
    expect(guide.destination.unvisited).toBe(true);
    expect(guide.destination.placeName.length).toBeGreaterThan(2);
    if (guide.destination.continent === 'classic') {
      expect(guide.destination.coords).toBeTruthy();
    } else {
      expect(guide.destination.territoryNumber).toBeGreaterThan(0);
    }
    expect(guide.nextMilestone).toBeTruthy();
    expect(guide.nextReward?.coins).toBeGreaterThan(0);
    expect(guide.discoveriesToNextMilestone).not.toBeNull();
  });

  it('é estável no mesmo dia e nunca aponta região bloqueada da T2', () => {
    const profile = createDefaultProfile();
    const a = buildDailyExplorationGuide(profile, '2026-12-29');
    const b = buildDailyExplorationGuide(profile, '2026-12-29');
    expect(a?.mapId).toBe(b?.mapId);
    for (let day = 1; day <= 28; day += 1) {
      const guide = buildDailyExplorationGuide(
        profile,
        `2027-01-${String(day).padStart(2, '0')}`
      );
      // Sem liberar a Temporada 2, o guia fica na Temporada 1.
      expect(guide?.destination.continent).toBe('classic');
    }
  });

  it('todo mapa do Diário tem destino de portal; objetivo também', () => {
    const journal = buildExplorationJournal(createDefaultProfile());
    for (const map of journal.maps) {
      expect(map.destination.placeName.length).toBeGreaterThan(2);
    }
    expect(journal.objective?.destination).toBeTruthy();
  });
});

describe('Guia diário do veterano (sorteio dentro dos não visitados)', () => {
  it('visitar o destino aponta o próximo lugar novo, nunca um já conhecido', () => {
    const profile = createDefaultProfile();
    const guide = buildDailyExplorationGuide(profile, '2026-12-29');
    expect(guide?.completedToday).toBe(false);
    if (!guide?.destination.coords) return;
    const visited = {
      ...profile,
      discoveredMaps: [
        ...(profile.discoveredMaps ?? ['0,0']),
        `${guide.destination.coords.x},${guide.destination.coords.y}`,
      ],
    };
    const after = buildDailyExplorationGuide(visited, '2026-12-29');
    // Ainda há lugar novo: o guia segue para ele em vez de nascer
    // "já descoberto" e cair no contrato genérico.
    expect(after?.destination.unvisited).toBe(true);
    expect(after?.destination.placeName).not.toBe(guide.destination.placeName);
    expect(after?.completedToday).toBe(false);
  });

  it('veterano com quase tudo descoberto recebe o lugar que falta, todo dia', async () => {
    const { WORLD_MAP_TILES, getWorldCoordsKey } = await import('../data/worldMap');
    const allKeys = WORLD_MAP_TILES.map((t) => getWorldCoordsKey(t.coords));
    const missing = allKeys[allKeys.length - 1];
    const profile = createDefaultProfile();
    profile.discoveredMaps = allKeys.filter((k) => k !== missing);
    for (let day = 1; day <= 28; day += 1) {
      const guide = buildDailyExplorationGuide(
        profile,
        `2027-03-${String(day).padStart(2, '0')}`
      );
      expect(guide?.completedToday).toBe(false);
      expect(guide?.destination.unvisited).toBe(true);
      expect(
        `${guide?.destination.coords?.x},${guide?.destination.coords?.y}`
      ).toBe(missing);
    }
  });

  it('só marca completedToday quando tudo liberado já foi descoberto', async () => {
    const { WORLD_MAP_TILES, getWorldCoordsKey } = await import('../data/worldMap');
    const profile = createDefaultProfile();
    profile.discoveredMaps = WORLD_MAP_TILES.map((t) => getWorldCoordsKey(t.coords));
    const guide = buildDailyExplorationGuide(profile, '2026-12-29');
    expect(guide?.completedToday).toBe(true);
    expect(guide?.destination.unvisited).toBe(false);
  });

  it('flag velha de T2 sem campanha completa não aponta território', () => {
    const profile = createDefaultProfile();
    profile.season2 = {
      ...(profile.season2 as NonNullable<typeof profile.season2>),
      season2Unlocked: true,
    };
    for (let day = 1; day <= 28; day += 1) {
      const guide = buildDailyExplorationGuide(
        profile,
        `2027-02-${String(day).padStart(2, '0')}`
      );
      expect(guide?.destination.continent).toBe('classic');
    }
  });
});
