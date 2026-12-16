import { describe, expect, it } from 'vitest';
import {
  createInitialThreatChroniclesState,
  filterThreatHistory,
  paginateThreatHistory,
  recordBossOutcome,
  recordHuntParticipationStart,
} from '../data/threatChroniclesStore.ts';
import { transitionBossState } from '../data/bossAwakeningSystem.ts';

describe('DARKORIA Crônicas das Ameaças Store', () => {
  it('starts with zero fake historical entries and all 10 regional bosses dormant', () => {
    const state = createInitialThreatChroniclesState(1000);
    expect(state.history).toEqual([]);
    expect(Object.keys(state.registry).length).toBe(10);
    expect(state.playerStats.huntsStarted).toBe(0);
    expect(state.playerStats.bossesDefeated).toBe(0);
  });

  it('records victory outcomes without duplicating event instances or stats', () => {
    let state = createInitialThreatChroniclesState(1000);
    let reg = state.registry;
    for (const s of ['awakening_signs', 'regional_threat', 'boss_awakened', 'hunt_active', 'boss_defeated'] as const) {
      reg = transitionBossState(reg, 'furnace_titan', s, 2000, 'player_a').registry;
    }
    state = recordHuntParticipationStart({ ...state, registry: reg }, 'furnace_titan', 2000);

    const once = recordBossOutcome(state, 'furnace_titan', 'vitoria', 5000, {
      playerParticipated: true,
      rewardGold: 420,
      rewardXp: 350,
      firstKillCosmetic: 'Domador do Bronze',
      instanceId: 'inst_001',
    });
    expect(once.history.length).toBe(1);
    expect(once.playerStats.victories).toBe(1);
    expect(once.playerStats.totalGoldEarned).toBe(420);
    expect(once.playerStats.perBoss.furnace_titan.victories).toBe(1);

    // Duplicate instanceId ignored
    const twice = recordBossOutcome(once, 'furnace_titan', 'vitoria', 6000, {
      playerParticipated: true,
      rewardGold: 420,
      rewardXp: 350,
      instanceId: 'inst_001',
    });
    expect(twice.history.length).toBe(1);
    expect(twice.playerStats.victories).toBe(1);
    expect(twice.playerStats.totalGoldEarned).toBe(420);
  });

  it('filters history by outcome, region, and boss and paginates accurately', () => {
    let state = createInitialThreatChroniclesState(1000);
    state = recordBossOutcome(state, 'furnace_titan', 'vitoria', 2000, {
      playerParticipated: true,
      rewardGold: 300,
      rewardXp: 200,
      instanceId: 'h1',
    });
    state = recordBossOutcome(state, 'ice_titan', 'derrota', 3000, {
      playerParticipated: true,
      instanceId: 'h2',
    });
    state = recordBossOutcome(state, 'abyss_horror', 'expiracao', 4000, {
      playerParticipated: false,
      instanceId: 'h3',
    });

    expect(filterThreatHistory(state.history, { outcome: 'vitoria', region: 'all', bossId: 'all' }).length).toBe(1);
    expect(filterThreatHistory(state.history, { outcome: 'all', region: 'glacial', bossId: 'all' }).length).toBe(1);
    expect(filterThreatHistory(state.history, { outcome: 'all', region: 'all', bossId: 'abyss_horror' }).length).toBe(1);

    const paged = paginateThreatHistory(state.history, 1, 2);
    expect(paged.pageItems.length).toBe(2);
    expect(paged.totalPages).toBe(2);
  });
});
