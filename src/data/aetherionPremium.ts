import type { DragonId } from '../types/game.ts';

/**
 * Aetherion é o dragão premium/mítico de DARKORIA: o mais difícil de
 * conquistar (nível 25, 3 outros dragões despertados, 14 dias para chocar)
 * e, por isso, o mais forte e o mais vistoso. Estas constantes concentram
 * o que ele faz que os outros não fazem, para o motor, o visual 3D e os
 * efeitos lerem a mesma regra.
 */
export const AETHERION_PREMIUM = {
  /** Dano do ataque básico bem acima dos outros dragões. */
  autoAttackDamageMultiplier: 1.55,
  /** Habilidades também batem mais forte. */
  skillDamageMultiplier: 1.45,
  /** Crítico base alto: ele "destrói tudo" com frequência. */
  critChance: 0.38,
  critDamageMultiplier: 2.0,
  /** Sopro de luz dourada pela boca, em cone, só dele. */
  breathIntervalSec: 4.2,
  breathRange: 330,
  breathHalfAngleRad: 0.42,
  breathDamageMultiplier: 2.6,
  /** Chuva de lanças solares periódica sobre os inimigos próximos. */
  spearIntervalSec: 9,
  spearCount: 7,
  spearDamageMultiplier: 2.2,
  /** Asas batem mais amplo e mais rápido que as dos outros. */
  wingFlapAmplitudeMultiplier: 1.45,
  wingFlapSpeedMultiplier: 1.25,
  /** Brilho premium mesmo no preset econômico do celular fraco. */
  ecoParticleCount: 24,
  balancedParticleCount: 110,
  highParticleCount: 220,
} as const;

export function isAetherion(dragonId: DragonId | string | null | undefined): boolean {
  return dragonId === 'aetherion';
}

/** Multiplicador de dano premium (1 para os outros dragões). */
export function premiumDamageMultiplier(
  dragonId: DragonId | string | null | undefined,
  kind: 'auto' | 'skill' | 'breath' | 'spear'
): number {
  if (!isAetherion(dragonId)) return 1;
  if (kind === 'auto') return AETHERION_PREMIUM.autoAttackDamageMultiplier;
  if (kind === 'skill') return AETHERION_PREMIUM.skillDamageMultiplier;
  if (kind === 'breath') return AETHERION_PREMIUM.breathDamageMultiplier;
  return AETHERION_PREMIUM.spearDamageMultiplier;
}

/**
 * Batida de asa visível de cima (a câmera do jogo olha de cima): amplitude
 * grande o bastante para a ponta da asa subir e descer de verdade, em
 * qualquer estado. Aetherion bate mais amplo que os outros.
 */
export function dragonWingFlap(
  dragonId: DragonId | string | null | undefined,
  state: 'idle' | 'fly' | 'glide' | 'ground' | 'skill' | 'sanctuary'
): { speed: number; amplitude: number } {
  const base =
    state === 'skill'
      ? { speed: 11, amplitude: 0.72 }
      : state === 'fly'
        ? { speed: 8.4, amplitude: 0.66 }
        : state === 'glide'
          ? { speed: 2.2, amplitude: 0.16 }
          : state === 'ground'
            ? { speed: 3.4, amplitude: 0.3 }
            : state === 'sanctuary'
              ? { speed: 2.6, amplitude: 0.24 }
              : { speed: 6.8, amplitude: 0.58 };
  if (!isAetherion(dragonId)) return base;
  return {
    speed: base.speed * AETHERION_PREMIUM.wingFlapSpeedMultiplier,
    amplitude: Math.min(0.95, base.amplitude * AETHERION_PREMIUM.wingFlapAmplitudeMultiplier),
  };
}

/** Partículas do brilho por preset; Aetherion brilha até no eco. */
export function dragonGlowParticleCount(
  dragonId: DragonId | string | null | undefined,
  preset: 'mobile_eco' | 'balanced' | 'high' | 'auto'
): number {
  if (isAetherion(dragonId)) {
    if (preset === 'mobile_eco') return AETHERION_PREMIUM.ecoParticleCount;
    if (preset === 'high') return AETHERION_PREMIUM.highParticleCount;
    return AETHERION_PREMIUM.balancedParticleCount;
  }
  if (preset === 'mobile_eco') return 0;
  if (preset === 'high') return 140;
  return 60;
}
