import { DragonId } from '../types/game';
import { DragonSynergyDefinition } from '../types/synergy';

export const DRAGON_SYNERGIES: Record<DragonId, DragonSynergyDefinition> = {
  ignar: {
    dragonId: 'ignar',
    name: 'Ignar',
    title: 'Soberano das Chamas Primordiais',
    element: 'fogo',
    favoredHeroIds: ['kael', 'ryker'],
    reaction: {
      id: 'ignis_detonation',
      name: 'Detonação Ígnea',
      triggerCondition: 'Golpe crítico em alvo sob Queimadura de Ignar',
      effectDescription:
        'Explode em um raio de 110px causando 140% do dano base como dano de fogo em área.',
      bonusMultiplier: 1.4,
    },
    multipliers: {
      damageMultiplier: 1.25,
      attackSpeedMultiplier: 1.05,
      statusPotencyMultiplier: 1.2,
      bossDamageBonusPct: 0.1,
    },
    passiveAura: {
      name: 'Brasa do Soberano',
      description: 'Aumenta o dano de Fogo e o dano crítico do herói em +10%.',
      heroBuffPct: 0.1,
    },
  },

  glacius: {
    dragonId: 'glacius',
    name: 'Glacius',
    title: 'Sentinela do Inverno Eterno',
    element: 'gelo',
    favoredHeroIds: ['lunara', 'morvan'],
    reaction: {
      id: 'glacies_shatter',
      name: 'Estilhaçamento Gélido',
      triggerCondition: 'Golpe pesado ou habilidade em alvo congelado/lento por Glacius',
      effectDescription:
        'Consome o gelo para causar +35% de dano bônus e reduzir a velocidade de ataque do alvo em 25%.',
      bonusMultiplier: 1.35,
    },
    multipliers: {
      damageMultiplier: 1.05,
      attackSpeedMultiplier: 1.0,
      statusPotencyMultiplier: 1.3,
      bossDamageBonusPct: 0.12,
    },
    passiveAura: {
      name: 'Geada Protetora',
      description: 'Reduz o dano recebido de inimigos próximos em +12%.',
      heroBuffPct: 0.12,
    },
  },

  noxar: {
    dragonId: 'noxar',
    name: 'Noxar',
    title: 'Espectro do Véu Noturno',
    element: 'sombras',
    favoredHeroIds: ['ryker', 'morvan'],
    reaction: {
      id: 'nox_drain',
      name: 'Sifão das Sombras',
      triggerCondition: 'Derrotar ou acertar criticamente um alvo marcado por Noxar',
      effectDescription:
        'Restaura 4% da vida máxima do herói e concede +12% de velocidade de movimento por 3s.',
      bonusMultiplier: 1.25,
    },
    multipliers: {
      damageMultiplier: 1.18,
      attackSpeedMultiplier: 1.15,
      statusPotencyMultiplier: 1.15,
      bossDamageBonusPct: 0.08,
    },
    passiveAura: {
      name: 'Manto Noturno',
      description: 'Aumenta a chance de esquiva e roubo de vida do herói em +10%.',
      heroBuffPct: 0.1,
    },
  },

  sylvara: {
    dragonId: 'sylvara',
    name: 'Sylvara',
    title: 'Guardiã da Seiva Ancestral',
    element: 'natureza',
    favoredHeroIds: ['lunara', 'theron'],
    reaction: {
      id: 'sylva_venom_bloom',
      name: 'Esporos Corrosivos',
      triggerCondition: '3 acúmulos de Veneno/Seiva em inimigos blindados ou elites',
      effectDescription:
        'Detona os acúmulos ignorando 50% da armadura e gera cura contínua no solo por 4s.',
      bonusMultiplier: 1.3,
    },
    multipliers: {
      damageMultiplier: 1.08,
      attackSpeedMultiplier: 1.1,
      statusPotencyMultiplier: 1.35,
      bossDamageBonusPct: 0.1,
    },
    passiveAura: {
      name: 'Seiva Vital',
      description: 'Aumenta a regeneração de vida e a potência de poções/curas em +15%.',
      heroBuffPct: 0.15,
    },
  },

  aetherion: {
    dragonId: 'aetherion',
    name: 'Aetherion',
    title: 'Arcanjo Dracônico do Alvorecer',
    element: 'luz',
    favoredHeroIds: ['kael', 'theron'],
    reaction: {
      id: 'aether_ward_burst',
      name: 'Julgamento Solar',
      triggerCondition: 'Ativar a Habilidade Ultimate do herói com Aetherion ativo',
      effectDescription:
        'Dispara um feixe de luz que causa 150% de dano e concede um escudo equivalente a 20% da vida máxima.',
      bonusMultiplier: 1.5,
    },
    multipliers: {
      damageMultiplier: 1.2,
      attackSpeedMultiplier: 1.08,
      statusPotencyMultiplier: 1.25,
      bossDamageBonusPct: 0.18,
    },
    passiveAura: {
      name: 'Égide do Alvorecer',
      description: 'Aumenta o dano contra Chefes e o poder da Ultimate em +15%.',
      heroBuffPct: 0.15,
    },
  },
};
