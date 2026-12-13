import { DragonId, HeroId } from '../types/game';
import { DRAGON_SYNERGIES } from './dragonSynergies';
import {
  BalancedHeroDefinition,
  DragonSynergyDefinition,
  HeroTacticalRole,
  ResolvedHeroDragonSynergy,
} from '../types/synergy';

export const HERO_TACTICAL_ROLE_LABELS: Record<HeroTacticalRole, string> = {
  duelist_boss: 'Duelista de Chefes',
  ranged_kiter: 'Atiradora de Longo Alcance',
  aoe_controller: 'Controlador em Área',
  burst_assassin: 'Assassino de Explosão',
  vanguard_breaker: 'Quebrador de Escudos',
};

export const BALANCED_HEROES: Record<HeroId, BalancedHeroDefinition> = {
  kael: {
    id: 'kael',
    name: 'Kael',
    title: 'Lâmina da Alvorada',
    archetype: 'melee_cleave',
    baseStats: {
      maxHp: 560,
      damage: 68,
      attackSpeed: 1.15,
      moveSpeed: 235,
      range: 115,
      critChance: 0.12,
      armor: 0.16,
    },
    growthPerLevel: { maxHp: 64, damage: 11 },
    balance: {
      role: 'duelist_boss',
      bossDamageMultiplier: 1.22,
      shieldBreakMultiplier: 1.15,
      rangeDistanceCritBonus: 0,
      dashCooldownReductionSec: 0.25,
      crowdControlPower: 1.05,
    },
    synergyPassive: {
      id: 'kael_dragon_duelist',
      name: 'Juramento do Caçador de Dragões',
      description:
        'Aumenta em 22% o dano contra Chefes e Guardiões. Com Ignar ou Aetherion ativo, ganha +12% de dano crítico.',
      favoredElements: ['fogo', 'luz'],
      elementalSynergyBonusPct: 0.12,
    },
  },

  lunara: {
    id: 'lunara',
    name: 'Lunara',
    title: 'Sentinela das Névoas',
    archetype: 'ranged_arrow',
    baseStats: {
      maxHp: 420,
      damage: 74,
      attackSpeed: 1.25,
      moveSpeed: 250,
      range: 340,
      critChance: 0.18,
      armor: 0.08,
    },
    growthPerLevel: { maxHp: 46, damage: 12 },
    balance: {
      role: 'ranged_kiter',
      bossDamageMultiplier: 1.08,
      shieldBreakMultiplier: 0.9,
      rangeDistanceCritBonus: 0.14,
      dashCooldownReductionSec: 0.35,
      crowdControlPower: 1.1,
    },
    synergyPassive: {
      id: 'lunara_wind_mark',
      name: 'Flecha de Longo Alcance',
      description:
        'Flechas disparadas à distância ganham até +14% de chance crítica. Com Glacius ou Natureza ativo, projéteis perfuram +1 alvo.',
      favoredElements: ['gelo', 'natureza'],
      elementalSynergyBonusPct: 0.15,
    },
  },

  morvan: {
    id: 'morvan',
    name: 'Morvan',
    title: 'Arquimago do Véu',
    archetype: 'magic_orb',
    baseStats: {
      maxHp: 450,
      damage: 82,
      attackSpeed: 0.98,
      moveSpeed: 225,
      range: 285,
      critChance: 0.14,
      armor: 0.1,
    },
    growthPerLevel: { maxHp: 50, damage: 14 },
    balance: {
      role: 'aoe_controller',
      bossDamageMultiplier: 1.05,
      shieldBreakMultiplier: 1.25,
      rangeDistanceCritBonus: 0.06,
      dashCooldownReductionSec: 0.2,
      crowdControlPower: 1.3,
    },
    synergyPassive: {
      id: 'morvan_arcane_echo',
      name: 'Ressonância Arcana',
      description:
        'Orbes mágicos reduzem a resistência elemental de inimigos atingidos em 10% por 4s. Com Sombras ou Gelo ativo, amplia a área em +18%.',
      favoredElements: ['sombras', 'gelo'],
      elementalSynergyBonusPct: 0.18,
    },
  },

  ryker: {
    id: 'ryker',
    name: 'Ryker',
    title: 'Sombra do Abismo',
    archetype: 'fast_daggers',
    baseStats: {
      maxHp: 470,
      damage: 62,
      attackSpeed: 1.55,
      moveSpeed: 265,
      range: 95,
      critChance: 0.24,
      armor: 0.11,
    },
    growthPerLevel: { maxHp: 52, damage: 10 },
    balance: {
      role: 'burst_assassin',
      bossDamageMultiplier: 1.15,
      shieldBreakMultiplier: 1.0,
      rangeDistanceCritBonus: 0,
      dashCooldownReductionSec: 0.5,
      crowdControlPower: 0.95,
    },
    synergyPassive: {
      id: 'ryker_shadow_tempo',
      name: 'Cadência Letal',
      description:
        'Cada acerto crítico reduz a recarga do Dash em 0,5s e acumula +5% de dano no próximo golpe (até 4x). Com Sombras ou Fogo ativo, ganha +15% de velocidade de ataque.',
      favoredElements: ['sombras', 'fogo'],
      elementalSynergyBonusPct: 0.15,
    },
  },

  theron: {
    id: 'theron',
    name: 'Theron',
    title: 'Colosso Rúnico',
    archetype: 'holy_hammer',
    baseStats: {
      maxHp: 830,
      damage: 82,
      attackSpeed: 1.06,
      moveSpeed: 232,
      range: 145,
      critChance: 0.16,
      armor: 0.28,
    },
    growthPerLevel: { maxHp: 98, damage: 12 },
    balance: {
      role: 'vanguard_breaker',
      bossDamageMultiplier: 1.15,
      shieldBreakMultiplier: 1.75,
      rangeDistanceCritBonus: 0,
      dashCooldownReductionSec: 0.3,
      crowdControlPower: 1.45,
    },
    synergyPassive: {
      id: 'theron_aegis_breaker',
      name: 'Esmagamento Rúnico & Convocação Suprema',
      description:
        'A cada 3º golpe libera onda circular que atordoa inimigos e causa 175% de dano contra armaduras/escudos de elites. Ao usar a Suprema, ativa Frenesi Elemental (2x frequência) no dragão por 6s.',
      favoredElements: ['luz', 'natureza'],
      elementalSynergyBonusPct: 0.16,
    },
  },
};

export const DRAGON_SYNERGY_DEFINITIONS: Record<DragonId, DragonSynergyDefinition> =
  DRAGON_SYNERGIES;

export function getBalancedHero(heroId: HeroId): BalancedHeroDefinition {
  return BALANCED_HEROES[heroId] ?? BALANCED_HEROES.kael;
}

export function getDragonSynergyDefinition(dragonId: DragonId): DragonSynergyDefinition {
  return DRAGON_SYNERGY_DEFINITIONS[dragonId] ?? DRAGON_SYNERGY_DEFINITIONS.ignar;
}

export function resolveHeroDragonSynergy(
  heroId: HeroId,
  dragonId?: DragonId | null
): ResolvedHeroDragonSynergy {
  const heroBalance = getBalancedHero(heroId);
  const dragonSynergy = dragonId ? getDragonSynergyDefinition(dragonId) : null;
  const isFavoredElement = dragonSynergy
    ? heroBalance.synergyPassive.favoredElements.includes(dragonSynergy.element)
    : false;
  const isFavoredHero = dragonSynergy
    ? dragonSynergy.favoredHeroIds.includes(heroId)
    : false;
  const isSynergyResonant = isFavoredElement || isFavoredHero;

  return {
    heroBalance,
    dragonSynergy,
    isFavoredElement,
    isFavoredHero,
    isSynergyResonant,
    heroSynergyBonusPct: isFavoredElement
      ? heroBalance.synergyPassive.elementalSynergyBonusPct
      : 0,
    dragonAuraBuffPct: dragonSynergy ? dragonSynergy.passiveAura.heroBuffPct : 0,
  };
}
