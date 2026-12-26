import { describe, expect, it } from 'vitest';
import { applyUnlockGrants } from '../services/adminUnlock';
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
});
