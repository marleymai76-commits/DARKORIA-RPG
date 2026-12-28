import { describe, expect, it } from 'vitest';
import { createDefaultProfile } from '../services/storage';
import { mergeProfileAchievements } from '../services/profileMerge';

describe('conquista nunca volta para trás', () => {
  it('nuvem antiga não apaga heróis, dragão, nível, campanha nem skins', () => {
    const local = createDefaultProfile();
    local.accountLevel = 25;
    local.accountXp = 99999;
    local.unlockedHeroes = ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
    local.heroLevels.lunara = 12;
    local.campaign.dragons.noxar = {
      ...local.campaign.dragons.noxar,
      unlocked: true,
      level: 21,
      xp: 5000,
    };
    local.campaign.eggs.noxar = {
      ...local.campaign.eggs.noxar,
      status: 'hatched',
      guardianDefeated: true,
    };
    local.claimedAchievements = ['primeira_vitoria'];
    local.skins = {
      ...local.skins!,
      ownedHeroSkinIds: ['skin_kael_magma'],
      contractPointsLifetime: 300,
    };
    local.battlePass = {
      ...local.battlePass!,
      level: 20,
      xp: 8000,
      isPremium: true,
      claimedFreeLevels: [1, 2, 3],
    };
    local.stats.matchesPlayed = 100;

    const oldCloud = createDefaultProfile();
    oldCloud.accountLevel = 3;
    oldCloud.unlockedHeroes = ['kael'];
    oldCloud.stats.matchesPlayed = 5;

    const merged = mergeProfileAchievements(local, oldCloud);
    expect(merged.accountLevel).toBe(25);
    expect(merged.unlockedHeroes).toHaveLength(5);
    expect(merged.heroLevels?.lunara).toBe(12);
    expect(merged.campaign?.dragons.noxar.unlocked).toBe(true);
    expect(merged.campaign?.dragons.noxar.level).toBe(21);
    expect(merged.campaign?.eggs.noxar.status).toBe('hatched');
    expect(merged.claimedAchievements).toContain('primeira_vitoria');
    expect(merged.skins?.ownedHeroSkinIds).toContain('skin_kael_magma');
    expect(merged.battlePass?.level).toBe(20);
    expect(merged.battlePass?.isPremium).toBe(true);
    expect(merged.battlePass?.claimedFreeLevels).toEqual([1, 2, 3]);
  });

  it('aparelho atrasado não apaga conquista da nuvem nova', () => {
    const stale = createDefaultProfile();
    stale.stats.matchesPlayed = 5;
    stale.coins = 100;

    const cloud = createDefaultProfile();
    cloud.stats.matchesPlayed = 80;
    cloud.accountLevel = 18;
    cloud.coins = 50000;
    cloud.unlockedHeroes = ['kael', 'lunara', 'theron'];
    cloud.season2 = {
      ...cloud.season2!,
      discoveredTerritories: ['s2_06', 's2_07'],
      defeatedTerritorialBosses: ['chefe_1'],
      completedSideStages: ['s2_side_01'],
      season2Unlocked: true,
    };
    cloud.explorationJournal = {
      knownNpcIds: ['valen'],
      claimedMilestones: ['capital:25'],
    };
    cloud.professions = {
      ...cloud.professions!,
      xp: { ferreiro: 900, alquimista: 100, cacador: 0 },
      goldEarned: 7000,
    };

    const merged = mergeProfileAchievements(stale, cloud);
    expect(merged.accountLevel).toBe(18);
    expect(merged.coins).toBe(50000);
    expect(merged.unlockedHeroes).toEqual(['kael', 'lunara', 'theron']);
    expect(merged.season2?.defeatedTerritorialBosses).toContain('chefe_1');
    expect(merged.season2?.completedSideStages).toContain('s2_side_01');
    expect(merged.explorationJournal?.claimedMilestones).toContain('capital:25');
    expect(merged.professions?.xp.ferreiro).toBe(900);
    expect(merged.professions?.goldEarned).toBe(7000);
  });
});
