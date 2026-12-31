import { describe, expect, it } from 'vitest';
import { applyMatchResultToProfile, createDefaultProfile } from '../services/storage';
import { DRAGON_ESSENCES, RECIPES } from '../data/professions';
import type { DragonId, MatchResult } from '../types/game';

function expedition(eggId: DragonId, owned: boolean): MatchResult {
  return {
    victory: true, heroId: 'kael', mapId: 'lost_volcano', bossId: 'pyrox',
    bossDefeated: true, kills: 10, levelReached: 5, damageDealt: 1000,
    durationPlayedSec: 120, totalDurationSec: 120,
    rewards: { coins: 0, crystals: 0, accountXp: 0, heroXp: 0, elementalEssence: 0, dragonXp: 0, incubationGain: 0 },
    expeditionSummary: {
      regionId: 'lost_volcano', eggId, cluesFoundIndices: [0, 1, 2],
      dungeonUnlocked: true, guardianDefeated: true, eggCollected: true,
      eggAlreadyOwnedBeforeMatch: owned, serverVerified: false,
    },
  } as MatchResult;
}

describe('Essência na repetição do ovo', () => {
  it('primeira vez dá o ovo, sem essência', () => {
    const next = applyMatchResultToProfile(createDefaultProfile(), expedition('ignar', false));
    expect(next.campaign.eggs.ignar.status).toBe('found');
    expect(next.professions?.materials.essencia_ignar ?? 0).toBe(0);
  });
  it('repetição gera essência daquele dragão, sem novo ovo', () => {
    const base = applyMatchResultToProfile(createDefaultProfile(), expedition('ignar', false));
    const next = applyMatchResultToProfile(base, expedition('ignar', true));
    expect(next.professions?.materials.essencia_ignar).toBe(1);
    expect(next.matchHistory[0].eggDiscoveredId).toBeNull();
  });
  it('cinco essências, cada uma forja só a armadura do seu dragão', () => {
    expect(DRAGON_ESSENCES).toHaveLength(5);
    for (const e of DRAGON_ESSENCES) {
      const recipe = RECIPES.find((r) => r.id === e.armorRecipeId);
      expect(recipe?.materialId).toBe(e.materialId);
    }
    expect(DRAGON_ESSENCES.find((e) => e.dragonId === 'aetherion')?.heroId).not.toBe('kael');
  });
});
