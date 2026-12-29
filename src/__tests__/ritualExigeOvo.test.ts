import { describe, expect, it } from 'vitest';
import { evaluateDragonUnlock, DRAGON_UNLOCK_REQUIREMENTS } from '../data/dragonRituals';
import { createDefaultProfile } from '../services/storage';

describe('ritual exige ovo encontrado (coração da Temporada 1)', () => {
  it('sem achar o ovo, ritual não começa mesmo com ouro e materiais', () => {
    const profile = createDefaultProfile();
    const req = DRAGON_UNLOCK_REQUIREMENTS.ignar;
    profile.accountLevel = 60;
    profile.coins = req.goldCost + 1000;
    profile.economy = {
      ...(profile.economy ?? ({} as never)),
      bag: Object.fromEntries(req.materials.map((m) => [m.itemId, m.qty])),
    } as never;
    profile.campaign.eggs.ignar.status = 'not_found';
    expect(evaluateDragonUnlock('ignar', profile).canStartRitual).toBe(false);

    profile.campaign.eggs.ignar.status = 'found';
    expect(evaluateDragonUnlock('ignar', profile).canStartRitual).toBe(true);
  });
});
