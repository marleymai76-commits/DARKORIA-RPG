import { DragonId, HeroId, PlayerProfile } from '../types/game';

export interface AccountLegacyBonus {
  totalHeroLevels: number;
  totalDragonLevels: number;
  globalDamagePct: number;
  globalMaxHpPct: number;
  globalEssenceGainPct: number;
  globalCoinsGainPct: number;
}

export function calculateAccountLegacyBonus(
  heroLevels: Partial<Record<HeroId, number>>,
  dragonLevels: Partial<Record<DragonId, number>>
): AccountLegacyBonus {
  const totalHeroLevels = Object.values(heroLevels).reduce((acc, lvl) => acc + (lvl || 1), 0);
  const totalDragonLevels = Object.values(dragonLevels).reduce((acc, lvl) => acc + (lvl || 1), 0);

  // A cada 5 níveis somados de heróis: +2% dano e +2% vida máxima na conta
  const heroTierSteps = Math.floor(totalHeroLevels / 5);
  // A cada 5 níveis somados de dragões: +3% essência e +2% moedas na conta
  const dragonTierSteps = Math.floor(totalDragonLevels / 5);

  return {
    totalHeroLevels,
    totalDragonLevels,
    globalDamagePct: Number((heroTierSteps * 0.02).toFixed(4)),
    globalMaxHpPct: Number((heroTierSteps * 0.02).toFixed(4)),
    globalEssenceGainPct: Number((dragonTierSteps * 0.03).toFixed(4)),
    globalCoinsGainPct: Number((dragonTierSteps * 0.02).toFixed(4)),
  };
}

export function getProfileLegacyBonus(profile: PlayerProfile): AccountLegacyBonus {
  const unlockedHeroLevels: Partial<Record<HeroId, number>> = {};
  const unlockedSet = new Set(profile.unlockedHeroes ?? ['kael']);
  for (const [id, lvl] of Object.entries(profile.heroLevels ?? {})) {
    const heroId = id as HeroId;
    if (unlockedSet.has(heroId) || (lvl ?? 1) > 1) {
      unlockedHeroLevels[heroId] = Math.max(1, Number(lvl) || 1);
    }
  }

  const unlockedDragonLevels: Partial<Record<DragonId, number>> = {};
  const dragons = profile.campaign?.dragons;
  if (dragons) {
    for (const [id, state] of Object.entries(dragons)) {
      if (state?.unlocked) {
        unlockedDragonLevels[id as DragonId] = Math.max(1, Number(state.level) || 1);
      }
    }
  }

  return calculateAccountLegacyBonus(unlockedHeroLevels, unlockedDragonLevels);
}
