import { describe, expect, it } from 'vitest';
import {
  ALL_HERO_IDS,
  applyUnlockGrants,
  ensureAllHeroesUnlocked,
  mergeUnlockedHeroes,
} from '../services/adminUnlock';
import { createDefaultProfile } from '../services/storage';

describe('desbloqueio pelo admin', () => {
  it('aplica herói e dragão concedidos sem duplicar', () => {
    const profile = createDefaultProfile();
    const next = applyUnlockGrants(profile, [
      { id: 'g1', playerId: profile.playerId, heroId: 'lunara' },
      { id: 'g2', playerId: profile.playerId, dragonId: 'aetherion' },
      { id: 'g3', playerId: profile.playerId, heroId: 'lunara' },
    ]);
    expect(next.unlockedHeroes.filter((h) => h === 'lunara')).toHaveLength(1);
    expect(next.campaign.dragons.aetherion.unlocked).toBe(true);
    expect(next.campaign.eggs.aetherion.status).toBe('hatched');
  });

  it('sem concessão, perfil intacto', () => {
    const profile = createDefaultProfile();
    expect(applyUnlockGrants(profile, [])).toBe(profile);
  });

  it('união local x nuvem nunca apaga herói desbloqueado', () => {
    expect(mergeUnlockedHeroes(ALL_HERO_IDS, ['kael'])).toEqual(ALL_HERO_IDS);
    expect(mergeUnlockedHeroes(['kael'], ALL_HERO_IDS)).toEqual(ALL_HERO_IDS);
    expect(mergeUnlockedHeroes(['kael', 'lunara'], ['kael', 'theron'])).toEqual([
      'kael',
      'lunara',
      'theron',
    ]);
    expect(mergeUnlockedHeroes(undefined, undefined)).toEqual(['kael']);
  });

  it('admin verificado restaura os 5 heróis', () => {
    const profile = createDefaultProfile();
    const next = ensureAllHeroesUnlocked(profile);
    expect(next.unlockedHeroes).toEqual(ALL_HERO_IDS);
    expect(ensureAllHeroesUnlocked(next)).toBe(next);
  });
});
