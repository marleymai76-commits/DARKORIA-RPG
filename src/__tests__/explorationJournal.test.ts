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
