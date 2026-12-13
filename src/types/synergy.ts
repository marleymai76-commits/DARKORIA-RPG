import { AttackArchetype, DragonElement, DragonId, HeroId, HeroStats } from './game';

export type HeroTacticalRole =
  | 'duelist_boss'
  | 'ranged_kiter'
  | 'aoe_controller'
  | 'burst_assassin'
  | 'vanguard_breaker';

export type ElementalReactionId =
  | 'ignis_detonation'
  | 'glacies_shatter'
  | 'nox_drain'
  | 'sylva_venom_bloom'
  | 'aether_ward_burst';

export interface HeroBalanceModifiers {
  role: HeroTacticalRole;
  bossDamageMultiplier: number; // ex.: 1.20 = +20% vs chefes/guardiões
  shieldBreakMultiplier: number; // ex.: 1.65 = quebra armadura/escudo de elites
  rangeDistanceCritBonus: number; // bônus de crítico por distância (Lunara)
  dashCooldownReductionSec: number; // redução de recarga do dash por crítico (Ryker)
  crowdControlPower: number; // multiplicador de lentidão/atordoamento
}

export interface HeroSynergyPassive {
  id: string;
  name: string;
  description: string;
  favoredElements: DragonElement[];
  elementalSynergyBonusPct: number; // bônus extra quando pareado com elemento favorecido
}

export interface BalancedHeroDefinition {
  id: HeroId;
  name: string;
  title: string;
  archetype: AttackArchetype;
  baseStats: HeroStats;
  growthPerLevel: {
    maxHp: number;
    damage: number;
  };
  balance: HeroBalanceModifiers;
  synergyPassive: HeroSynergyPassive;
}

export interface DragonCombatMultipliers {
  damageMultiplier: number;
  attackSpeedMultiplier: number;
  statusPotencyMultiplier: number; // queimadura, lentidão, veneno, escudo ou cura
  bossDamageBonusPct: number;
}

export interface DragonSynergyDefinition {
  dragonId: DragonId;
  name: string;
  title: string;
  element: DragonElement;
  favoredHeroIds: HeroId[];
  reaction: {
    id: ElementalReactionId;
    name: string;
    triggerCondition: string;
    effectDescription: string;
    bonusMultiplier: number;
  };
  multipliers: DragonCombatMultipliers;
  passiveAura: {
    name: string;
    description: string;
    heroBuffPct: number;
  };
}

export interface ResolvedHeroDragonSynergy {
  heroBalance: BalancedHeroDefinition;
  dragonSynergy: DragonSynergyDefinition | null;
  isFavoredElement: boolean;
  isFavoredHero: boolean;
  isSynergyResonant: boolean;
  heroSynergyBonusPct: number;
  dragonAuraBuffPct: number;
}
