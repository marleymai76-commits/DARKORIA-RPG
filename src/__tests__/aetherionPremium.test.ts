import { describe, expect, it } from 'vitest';
import {
  AETHERION_PREMIUM,
  dragonGlowParticleCount,
  dragonWingFlap,
  isAetherion,
  premiumDamageMultiplier,
} from '../data/aetherionPremium';
import { DRAGON_EGGS, DRAGON_EGG_MAP } from '../data/dragons';
import { DRAGON_UNLOCK_REQUIREMENTS } from '../data/dragonRituals';
import { dragonFxParticleCount } from '../game/three/dragonElementalFx';

describe('Aetherion premium', () => {
  it('é o dragão mais forte nos atributos base', () => {
    const aetherion = DRAGON_EGG_MAP.aetherion.baseStats;
    for (const dragon of DRAGON_EGGS) {
      if (dragon.id === 'aetherion') continue;
      expect(aetherion.attackDamage).toBeGreaterThan(dragon.baseStats.attackDamage * 1.4);
      expect(aetherion.elementalPower).toBeGreaterThan(dragon.baseStats.elementalPower);
      expect(aetherion.flightSpeed).toBeGreaterThan(dragon.baseStats.flightSpeed);
    }
  });

  it('regra de conquista: mítico, nível 25, 3 outros despertados, 14 dias', () => {
    const ritual = DRAGON_UNLOCK_REQUIREMENTS.aetherion;
    expect(ritual.rarity).toBe('mitico');
    expect(ritual.minLevel).toBe(25);
    expect(ritual.minAwakenedOthers).toBe(3);
    expect(ritual.incubationLabel).toContain('14 dias');
  });

  it('dano premium só dele', () => {
    expect(isAetherion('aetherion')).toBe(true);
    expect(isAetherion('ignar')).toBe(false);
    expect(premiumDamageMultiplier('aetherion', 'auto')).toBeGreaterThan(1.5);
    expect(premiumDamageMultiplier('aetherion', 'breath')).toBeGreaterThan(2.5);
    expect(premiumDamageMultiplier('ignar', 'auto')).toBe(1);
    expect(AETHERION_PREMIUM.critChance).toBeGreaterThan(0.3);
  });

  it('asas batem de verdade em todo estado, e mais no Aetherion', () => {
    for (const state of ['idle', 'fly', 'glide', 'ground', 'skill', 'sanctuary'] as const) {
      const normal = dragonWingFlap('ignar', state);
      const premium = dragonWingFlap('aetherion', state);
      expect(normal.amplitude).toBeGreaterThanOrEqual(0.16);
      expect(premium.amplitude).toBeGreaterThan(normal.amplitude);
      expect(premium.speed).toBeGreaterThan(normal.speed);
    }
    expect(dragonWingFlap('aetherion', 'idle').amplitude).toBeGreaterThan(0.8);
  });

  it('brilha até no preset eco do celular fraco', () => {
    expect(dragonGlowParticleCount('aetherion', 'mobile_eco')).toBeGreaterThan(0);
    expect(dragonGlowParticleCount('ignar', 'mobile_eco')).toBe(0);
    expect(dragonFxParticleCount('mobile_eco', 'aetherion')).toBeGreaterThan(0);
    expect(dragonFxParticleCount('mobile_eco')).toBe(0);
    expect(dragonFxParticleCount('high', 'aetherion')).toBeGreaterThan(
      dragonFxParticleCount('high', 'ignar')
    );
  });
});
