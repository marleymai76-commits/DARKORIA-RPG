import { rollDragonRitualDrops } from './dragonRituals.ts';
import type {
  BossId,
  CampaignDifficulty,
  DragonId,
  EliteModifierId,
  EnemyCategory,
  HeroId,
  ItemRarity,
  MapId,
  MatchLootDrop,
  MonsterTypeId,
} from '../types/game.ts';
import { HERO_MAP, HERO_RARITY_META } from './heroes.ts';

/**
 * Pure TypeScript Villain Categories, 7 Combinable Elite Modifiers,
 * Regional Mini-Bosses, 5 Dragon Egg Guardian Mechanics, Dynamic Scaling & Authoritative Loot Tables.
 * Zero DOM or asset imports so BOTH server.ts and client engine share the exact source of truth.
 */

export interface DynamicHeroPowerInput {
  heroId: HeroId;
  heroLevel: number;
  equippedPowerPct?: number;
  activeDragonLevel?: number;
}

export interface DynamicEnemyScalingInput {
  heroEffectivePower: number;
  chapterNumber: number;
  difficulty: CampaignDifficulty;
  progressRatio: number;
}

export interface DynamicEnemyScalingResult {
  heroEffectivePower: number;
  chapterBaselinePower: number;
  excessRatio: number;
  hpMult: number;
  damageMult: number;
  aggressionMult: number;
  eliteChanceBonus: number;
  maxModifiers: number;
}

export function calculateDynamicHeroPower(input: DynamicHeroPowerInput): number {
  const heroDef = HERO_MAP[input.heroId];
  const rarityMult =
    heroDef?.rarityPowerMultiplier ??
    HERO_RARITY_META[heroDef?.rarity ?? 'comum'].powerMultiplier;
  const levelFactor = 1 + Math.max(0, (input.heroLevel || 1) - 1) * 0.14;
  const gearFactor = 1 + Math.max(0, Math.min(4.0, input.equippedPowerPct ?? 0));
  const dragonLevel = input.activeDragonLevel ?? 0;
  const dragonFactor =
    dragonLevel > 0 ? 1 + 0.12 + Math.max(0, dragonLevel - 1) * 0.03 : 1.0;

  return Math.round(100 * rarityMult * levelFactor * gearFactor * dragonFactor);
}

const DIFFICULTY_REACTIVE_HP_BOOST: Record<CampaignDifficulty, number> = {
  normal: 1.0,
  dificil: 1.05,
  lendaria: 1.1,
  pesadelo: 1.16,
};

const DIFFICULTY_REACTIVE_DMG_BOOST: Record<CampaignDifficulty, number> = {
  normal: 1.0,
  dificil: 1.04,
  lendaria: 1.08,
  pesadelo: 1.12,
};

const DIFFICULTY_AGGRESSION_MULT: Record<CampaignDifficulty, number> = {
  normal: 1.0,
  dificil: 1.08,
  lendaria: 1.16,
  pesadelo: 1.24,
};

export function calculateDynamicEnemyScaling(
  input: DynamicEnemyScalingInput
): DynamicEnemyScalingResult {
  const chapter = Math.max(1, Math.min(10, Math.round(input.chapterNumber || 1)));
  const chapterBaselinePower = 95 + (chapter - 1) * 34;
  const heroEffectivePower = Math.max(1, input.heroEffectivePower || 100);
  const excessRatio = Math.max(
    0,
    (heroEffectivePower - chapterBaselinePower) / Math.max(1, chapterBaselinePower)
  );
  const progress = Math.max(0, Math.min(1.6, input.progressRatio || 0));

  // Monstros absorvem 65% do poder excedente do herói -> jogador mantém ~35% de vantagem real
  const reactiveHp = 1 + excessRatio * 0.65;
  const reactiveDmg = 1 + excessRatio * 0.55;

  const diffHpBoost = DIFFICULTY_REACTIVE_HP_BOOST[input.difficulty] ?? 1.0;
  const diffDmgBoost = DIFFICULTY_REACTIVE_DMG_BOOST[input.difficulty] ?? 1.0;
  const diffAggro = DIFFICULTY_AGGRESSION_MULT[input.difficulty] ?? 1.0;

  const hpMult = +Math.min(4.2, reactiveHp * diffHpBoost * (1 + progress * 0.16)).toFixed(3);
  const damageMult = +Math.min(3.4, reactiveDmg * diffDmgBoost * (1 + progress * 0.1)).toFixed(3);
  const aggressionMult = +Math.min(
    1.45,
    (1 + Math.min(0.22, excessRatio * 0.14)) * diffAggro
  ).toFixed(3);

  const diffEliteBonus =
    input.difficulty === 'pesadelo'
      ? 0.06
      : input.difficulty === 'lendaria'
        ? 0.04
        : input.difficulty === 'dificil'
          ? 0.02
          : 0;
  const eliteChanceBonus = +Math.min(0.18, excessRatio * 0.08 + diffEliteBonus).toFixed(3);
  const maxModifiers = input.difficulty === 'pesadelo' || excessRatio >= 1.1 ? 3 : 2;

  return {
    heroEffectivePower,
    chapterBaselinePower,
    excessRatio: +excessRatio.toFixed(3),
    hpMult,
    damageMult,
    aggressionMult,
    eliteChanceBonus,
    maxModifiers,
  };
}


export interface MonsterDifficultyResult {
  hpMult: number;
  damageMult: number;
  speedMult: number;
  xpMult: number;
  coinMult: number;
  /** Teto de dano por golpe, como fração do HP máximo do jogador. */
  damageCapRatio: number;
}

/**
 * Dificuldade dos monstros comuns e elites (2026-12-26, pedido do jogador:
 * "aumentar mais o grau de dificuldade dos monstros" -> "bem mais fortes").
 * Multiplicador EXTRA sobre as fórmulas de spawn existentes, só para
 * comum/elite — chefes e mini-chefes seguem resolveBossFightStats (PR #37).
 * Escala com o poder efetivo (rampa logarítmica): iniciante (poder ~100)
 * enfrenta comum com ~1.9x de vida e ~1.45x de dano (jogável: goblin de
 * 34 -> ~65 HP, dano 8 -> ~12 contra 165 HP); conta forte (poder >5000)
 * enfrenta ~3x de vida e ~2.1x de dano. Elite ganha um degrau a mais.
 * O dano por golpe tem teto (12% do HP do jogador no comum, 18% no elite)
 * para a escala dinâmica antiga (até 3.4x) não virar morte instantânea em
 * enxame. Recompensa acompanha: XP +50% a +90% e moedas +60%.
 */
export function resolveMonsterDifficulty(input: {
  heroEffectivePower: number;
  category: 'comum' | 'elite';
}): MonsterDifficultyResult {
  const power = Math.max(1, input.heroEffectivePower || 100);
  const ramp = Math.max(0, Math.min(1, Math.log10(power / 100) / 1.5));
  const elite = input.category === 'elite';
  return {
    hpMult: +((1.9 + 1.1 * ramp) * (elite ? 1.3 : 1)).toFixed(3),
    damageMult: +((1.45 + 0.65 * ramp) * (elite ? 1.18 : 1)).toFixed(3),
    speedMult: elite ? 1.12 : 1.08,
    xpMult: +(1.5 + 0.4 * ramp + (elite ? 0.15 : 0)).toFixed(3),
    coinMult: 1.6,
    damageCapRatio: elite ? 0.18 : 0.12,
  };
}

export interface IdleDangerResult {
  /** 0 = sem pressão; 1 = cercado e parado há muito tempo. */
  pressure: number;
  damageTakenMult: number;
  iFramesSec: number;
  /** Ataque automático do herói e habilidades autônomas do dragão pausam. */
  autoCombatPaused: boolean;
  regenPaused: boolean;
}

/**
 * Perigo de ficar parado (2026-12-26, relato do jogador: "se eu não mecher
 * mesmo assim o dragão e o personagem não morre"). Causa: ataque automático
 * do herói + habilidades autônomas do dragão (cura/escudo) + iFrames de
 * 0,48s limitavam o dano do enxame a ~2 golpes/s, então parado no meio dos
 * inimigos o jogador farmava sem risco. Quem joga (move, ataca, esquiva,
 * defende ou conjura) nunca entra aqui: a pressão só cresce sem nenhum
 * comando, com inimigo perto, depois de 2,5s de graça. Parado e cercado:
 * dano recebido até 2,1x, iFrames caem para 0,24s (enxame acerta o dobro),
 * regeneração pausa e, a partir de 3,5s, o combate automático para — o
 * enxame derruba em segundos. Um comando qualquer zera a pressão na hora.
 */
export function resolveIdleDanger(input: {
  idleSec: number;
  nearbyEnemies: number;
}): IdleDangerResult {
  const idle = Math.max(0, input.idleSec || 0);
  const nearby = Math.max(0, Math.floor(input.nearbyEnemies || 0));
  if (idle < 2.5 || nearby === 0) {
    return {
      pressure: 0,
      damageTakenMult: 1,
      iFramesSec: 0.48,
      autoCombatPaused: false,
      regenPaused: false,
    };
  }
  const pressure = Math.min(
    1,
    (idle - 2.5) / 6 + Math.min(0.35, (nearby - 1) * 0.07)
  );
  return {
    pressure: +pressure.toFixed(3),
    damageTakenMult: +(1 + 1.1 * pressure).toFixed(3),
    iFramesSec: +(0.48 - 0.24 * pressure).toFixed(3),
    autoCombatPaused: idle >= 3.5,
    regenPaused: true,
  };
}

export type BossFightKind = 'boss' | 'mini_boss' | 'territorial_boss';

export interface BossFightStatsInput {
  /** HP já escalado por mapa/dificuldade/categoria (fórmulas atuais de spawn). */
  scaledHp: number;
  /** Dano já escalado pelas mesmas fórmulas. */
  scaledDamage: number;
  heroEffectivePower: number;
  playerMaxHp: number;
  kind: BossFightKind;
}

export interface BossFightStatsResult {
  hp: number;
  damage: number;
  /** Duração-alvo de combate ativo (segundos) usada no cálculo. */
  targetSec: number;
  /** DPS sustentado estimado do jogador contra chefe. */
  estimatedDps: number;
  /** Quanto o HP cresceu vs. fórmula antiga (para recompensa proporcional). */
  hpGrowthRatio: number;
}

/**
 * Duração-alvo da luta de chefe (2026-12-25, pedido do jogador: "quando
 * chega os chefes acaba rapido"). A escala dinâmica comum tem teto
 * (hpMult máx. 4.2), então veterano derretia o chefe em ~10-35s.
 * Aqui o HP do chefe ganha um piso baseado no DPS estimado de quem joga:
 * novato luta ~45-60s, veterano ~60-90s de combate ativo, sem virar
 * parede para quem está começando. O dano sobe só 20% e é limitado para
 * o golpe mais forte do chefe (1.45x) nunca passar de ~35% do HP do
 * jogador — exige esquiva/defesa, mas não mata num golpe.
 */
export function resolveBossFightStats(input: BossFightStatsInput): BossFightStatsResult {
  const power = Math.max(1, input.heroEffectivePower || 100);
  // DPS sustentado (básico + habilidades + dragão + suprema) cresce
  // sublinear com o poder efetivo; ajuste calibrado nos stats dos heróis.
  const estimatedDps = 8.5 * Math.sqrt(power);
  const powerRamp = Math.max(0, Math.min(1, (power - 100) / 900));
  const targetSec =
    input.kind === 'mini_boss' ? 30 + 18 * powerRamp : 48 + 32 * powerRamp;

  const scaledHp = Math.max(1, Math.round(input.scaledHp));
  const hpFloor = Math.round(estimatedDps * targetSec * 0.85);
  const hp = Math.max(
    scaledHp,
    Math.min(Math.round(scaledHp * 9), Math.max(Math.round(scaledHp * 1.6), hpFloor))
  );

  const damageCap = Math.max(8, Math.round(Math.max(1, input.playerMaxHp) * 0.24));
  const damage = Math.max(1, Math.min(Math.round(input.scaledDamage * 1.2), damageCap));

  return {
    hp,
    damage,
    targetSec: Math.round(targetSec),
    estimatedDps: Math.round(estimatedDps),
    hpGrowthRatio: +(hp / scaledHp).toFixed(2),
  };
}

export interface EnemyCategoryMeta {
  id: EnemyCategory;
  label: string;
  shortLabel: string;
  color: string;
  borderColor: string;
  hpMult: number;
  damageMult: number;
  radiusMult: number;
  xpMult: number;
  minModifiers: number;
  maxModifiers: number;
  minValidMatchSec: number; // Anti-spoof minimum elapsed match time for server validation
}

export const VALID_ENEMY_CATEGORIES: readonly EnemyCategory[] = [
  'comum',
  'elite',
  'mini_chefe',
  'chefe_masmorra',
  'chefe_lendario',
] as const;

export const ENEMY_CATEGORY_META: Record<EnemyCategory, EnemyCategoryMeta> = {
  comum: {
    id: 'comum',
    label: 'Comum',
    shortLabel: 'COMUM',
    color: '#94A3B8',
    borderColor: '#64748B',
    hpMult: 1.0,
    damageMult: 1.0,
    radiusMult: 1.0,
    xpMult: 1.0,
    minModifiers: 0,
    maxModifiers: 0,
    minValidMatchSec: 1,
  },
  elite: {
    id: 'elite',
    label: 'Elite',
    shortLabel: 'ELITE',
    color: '#38BDF8',
    borderColor: '#0284C7',
    hpMult: 2.65,
    damageMult: 1.32,
    radiusMult: 1.24,
    xpMult: 3.1,
    minModifiers: 1,
    maxModifiers: 2,
    minValidMatchSec: 8,
  },
  mini_chefe: {
    id: 'mini_chefe',
    label: 'Mini-Chefe',
    shortLabel: 'MINI-CHEFE',
    color: '#F59E0B',
    borderColor: '#D97706',
    hpMult: 6.2,
    damageMult: 1.65,
    radiusMult: 1.48,
    xpMult: 6.5,
    minModifiers: 1,
    maxModifiers: 2,
    minValidMatchSec: 18,
  },
  chefe_masmorra: {
    id: 'chefe_masmorra',
    label: 'Chefe de Masmorra',
    shortLabel: 'CHEFE DE MASMORRA',
    color: '#C084FC',
    borderColor: '#9333EA',
    hpMult: 1.0, // bosses have their own tuned base HP
    damageMult: 1.0,
    radiusMult: 1.0,
    xpMult: 1.0,
    minModifiers: 1,
    maxModifiers: 2,
    minValidMatchSec: 15,
  },
  chefe_lendario: {
    id: 'chefe_lendario',
    label: 'Chefe Lendário',
    shortLabel: 'CHEFE LENDÁRIO',
    color: '#FB7185',
    borderColor: '#E11D48',
    hpMult: 1.15,
    damageMult: 1.12,
    radiusMult: 1.06,
    xpMult: 1.35,
    minModifiers: 1,
    maxModifiers: 2,
    minValidMatchSec: 25,
  },
};

export interface EliteModifierMeta {
  id: EliteModifierId;
  label: string;
  shortTag: string;
  color: string;
  description: string;
  speedMult?: number;
  damageMult?: number;
  armorBonus?: number; // 0..0.45 damage reduction
  lifestealRatio?: number;
}

export const VALID_ELITE_MODIFIERS: readonly EliteModifierId[] = [
  'frenetico',
  'blindado',
  'venenoso',
  'flamejante',
  'congelante',
  'vampirico',
  'sombrio',
] as const;

export const ELITE_MODIFIER_META: Record<EliteModifierId, EliteModifierMeta> = {
  frenetico: {
    id: 'frenetico',
    label: 'Frenético',
    shortTag: 'FREN',
    color: '#FB923C',
    description: '+32% velocidade de movimento e ataques muito mais frequentes.',
    speedMult: 1.32,
    damageMult: 1.1,
  },
  blindado: {
    id: 'blindado',
    label: 'Blindado',
    shortTag: 'BLIND',
    color: '#94A3B8',
    description: 'Carapaça reforçada que reduz 32% de todo dano recebido.',
    armorBonus: 0.32,
    speedMult: 0.92,
  },
  venenoso: {
    id: 'venenoso',
    label: 'Venenoso',
    shortTag: 'VEN',
    color: '#4ADE80',
    description: 'Seus golpes aplicam veneno corrosivo contínuo ao herói.',
  },
  flamejante: {
    id: 'flamejante',
    label: 'Flamejante',
    shortTag: 'CHAM',
    color: '#F97316',
    description: 'Libera ondas de fogo periódicas e incendeia inimigos próximos.',
    damageMult: 1.12,
  },
  congelante: {
    id: 'congelante',
    label: 'Congelante',
    shortTag: 'GELO',
    color: '#38BDF8',
    description: 'Ataques congelam o movimento do herói temporariamente.',
  },
  vampirico: {
    id: 'vampirico',
    label: 'Vampírico',
    shortTag: 'VAMP',
    color: '#F43F5E',
    description: 'Drena vitalidade e cura 45% do dano causado ao herói.',
    lifestealRatio: 0.45,
  },
  sombrio: {
    id: 'sombrio',
    label: 'Sombrio',
    shortTag: 'SOMB',
    color: '#A855F7',
    description: 'Teleporta-se nas sombras para emboscar e esquiva golpes periodicamente.',
    speedMult: 1.12,
  },
};

export function rollEliteModifiers(
  count: number,
  preferred?: EliteModifierId[]
): EliteModifierId[] {
  const result: EliteModifierId[] = [];
  if (preferred) {
    for (const mod of preferred) {
      if (result.length >= count) break;
      if (!result.includes(mod)) result.push(mod);
    }
  }
  const pool = VALID_ELITE_MODIFIERS.filter((m) => !result.includes(m));
  while (result.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    result.push(pool.splice(idx, 1)[0]);
  }
  return result;
}

export interface MiniBossDefinition {
  id: string;
  name: string;
  title: string;
  monsterType: MonsterTypeId;
  summonType: MonsterTypeId;
  accentColor: string;
  primaryColor: string;
  preferredModifiers: EliteModifierId[];
}

export const MINI_BOSS_BY_MAP: Record<MapId, MiniBossDefinition> = {
  cursed_forest: {
    id: 'mb_barkfang',
    name: 'Ulgor, Presa Raiz',
    title: 'Arauto da Matilha Sombria',
    monsterType: 'shadow_wolf',
    summonType: 'goblin',
    primaryColor: '#4C1D95',
    accentColor: '#F59E0B',
    preferredModifiers: ['frenetico', 'venenoso'],
  },
  abyssal_cavern: {
    id: 'mb_craglord',
    name: 'Krazak, Quebra-Rocha',
    title: 'Campeão do Abismo',
    monsterType: 'orc',
    summonType: 'giant_spider',
    primaryColor: '#7C2D12',
    accentColor: '#FB923C',
    preferredModifiers: ['blindado', 'flamejante'],
  },
  eldoria_ruins: {
    id: 'mb_stonewarden',
    name: 'Vaelor, Sentinela Quebrado',
    title: 'Carcereiro de Eldoria',
    monsterType: 'gargoyle',
    summonType: 'skeleton',
    primaryColor: '#334155',
    accentColor: '#C084FC',
    preferredModifiers: ['blindado', 'sombrio'],
  },
  deep_dungeon: {
    id: 'mb_bloodreaver',
    name: 'Morvok, Ceifador de Sangue',
    title: 'Executor da Cripta',
    monsterType: 'demon',
    summonType: 'zombie',
    primaryColor: '#881337',
    accentColor: '#FB7185',
    preferredModifiers: ['vampirico', 'flamejante'],
  },
  lost_volcano: {
    id: 'mb_cindermaw',
    name: 'Ignorax, Forja-Viva',
    title: 'Capataz das Cinzas',
    monsterType: 'demon',
    summonType: 'goblin',
    primaryColor: '#9A3412',
    accentColor: '#F97316',
    preferredModifiers: ['flamejante', 'frenetico'],
  },
  frozen_valley: {
    id: 'mb_frostshaper',
    name: 'Glacivorn, Lâmina de Geada',
    title: 'Arauto do Inverno Eterno',
    monsterType: 'elemental',
    summonType: 'skeleton',
    primaryColor: '#0369A1',
    accentColor: '#38BDF8',
    preferredModifiers: ['congelante', 'blindado'],
  },
  shadow_forest: {
    id: 'mb_nightstalker',
    name: 'Vespera, Véu Cortante',
    title: 'Caçadora do Crepúsculo',
    monsterType: 'shadow_creature',
    summonType: 'shadow_wolf',
    primaryColor: '#581C87',
    accentColor: '#C084FC',
    preferredModifiers: ['sombrio', 'vampirico'],
  },
  ancestral_forest: {
    id: 'mb_briarheart',
    name: 'Thornmaw, Raiz-Antiga',
    title: 'Colosso dos Espinhos',
    monsterType: 'orc',
    summonType: 'giant_spider',
    primaryColor: '#065F46',
    accentColor: '#34D399',
    preferredModifiers: ['venenoso', 'blindado'],
  },
  celestial_temple: {
    id: 'mb_sunarchon',
    name: 'Aurelius, Arconte Caído',
    title: 'Guarda do Pináculo',
    monsterType: 'gargoyle',
    summonType: 'elemental',
    primaryColor: '#B45309',
    accentColor: '#FDE047',
    preferredModifiers: ['blindado', 'frenetico'],
  },
};

export interface EggGuardianMechanicConfig {
  eggId: DragonId;
  title: string;
  category: EnemyCategory;
  preferredModifiers: EliteModifierId[];
  mechanicNote: string;
  signatureSkills: [string, string, string];
  baseHp: number;
  baseDamage: number;
}

export const EGG_GUARDIAN_MECHANICS: Record<DragonId, EggGuardianMechanicConfig> = {
  ignar: {
    eggId: 'ignar',
    title: 'Guardião Vulcânico do Ovo de Fogo',
    category: 'chefe_masmorra',
    preferredModifiers: ['flamejante', 'frenetico'],
    mechanicNote: 'Cria poças de lava e invoca lacaios flamejantes',
    signatureSkills: ['Rios de Lava', 'Convocação Ígnea', 'Erupção Vulcânica'],
    baseHp: 820,
    baseDamage: 26,
  },
  glacius: {
    eggId: 'glacius',
    title: 'Guardião Glacial do Ovo de Gelo',
    category: 'chefe_masmorra',
    preferredModifiers: ['congelante', 'blindado'],
    mechanicNote: 'Tempestade de gelo em área e congelamento severo',
    signatureSkills: ['Tempestade Glacial', 'Prisão de Gelo', 'Lanças de Geada'],
    baseHp: 860,
    baseDamage: 24,
  },
  noxar: {
    eggId: 'noxar',
    title: 'Guardião Espectral do Ovo das Sombras',
    category: 'chefe_masmorra',
    preferredModifiers: ['sombrio', 'vampirico'],
    mechanicNote: 'Desaparece nas sombras, cria clones e embosca pelas costas',
    signatureSkills: ['Véu do Desaparecimento', 'Clones das Sombras', 'Emboscada Letal'],
    baseHp: 780,
    baseDamage: 28,
  },
  sylvara: {
    eggId: 'sylvara',
    title: 'Guardião Silvestre do Ovo da Natureza',
    category: 'chefe_masmorra',
    preferredModifiers: ['venenoso', 'vampirico'],
    mechanicNote: 'Raízes aprisionadoras, auto-cura ancestral e criaturas da mata',
    signatureSkills: ['Raízes Aprisionadoras', 'Regeneração da Seiva', 'Enxame Silvestre'],
    baseHp: 900,
    baseDamage: 23,
  },
  aetherion: {
    eggId: 'aetherion',
    title: 'Guardião Radiante do Ovo da Luz',
    category: 'chefe_masmorra',
    preferredModifiers: ['blindado', 'frenetico'],
    mechanicNote: 'Raios de luz em cone, escudo mágico dourado e explosão solar',
    signatureSkills: ['Raios Celestiais', 'Égide Solar', 'Supernova Radiante'],
    baseHp: 940,
    baseDamage: 27,
  },
};

export const BOSS_CATEGORY_BY_ID: Record<BossId, EnemyCategory> = {
  drakor: 'chefe_lendario',
  malgrath: 'chefe_lendario',
  vorax: 'chefe_lendario',
  pyrox: 'chefe_lendario',
  kryon: 'chefe_masmorra',
  umbrax: 'chefe_masmorra',
  thornax: 'chefe_masmorra',
  solaris: 'chefe_lendario',
  goblin_king: 'chefe_masmorra',
  infernal_guardian: 'chefe_lendario',
  giant_king: 'chefe_masmorra',
  soul_lord: 'chefe_masmorra',
  ancient_colossus: 'chefe_masmorra',
  fallen_angel: 'chefe_lendario',
  azrak: 'chefe_lendario',
};

// Pure-TS Loot Table references (matching EQUIPMENT_CATALOG templateIds & MARKET_CATALOG bag IDs)
const EQUIPMENT_LOOT_BY_RARITY: Record<ItemRarity, ReadonlyArray<{ templateId: string; name: string }>> = {
  comum: [
    { templateId: 'wpn_iron_blade', name: 'Lâmina de Ferro Sombrio' },
    { templateId: 'arm_hunter_vest', name: 'Gibão do Caçador' },
    { templateId: 'rel_moon_ring', name: 'Anel da Lua Pálida' },
  ],
  incomum: [
    { templateId: 'wpn_dusk_longsword', name: 'Espada Longa do Crepúsculo' },
    { templateId: 'wpn_nightfang_daggers', name: 'Adagas Gêmeas do Véu' },
    { templateId: 'arm_sentinel_helm', name: 'Capacete do Sentinela Sombrio' },
    { templateId: 'arm_ironclad_greaves', name: 'Calças de Malha de Ferro' },
  ],
  raro: [
    { templateId: 'wpn_arcane_fang', name: 'Presa Arcana' },
    { templateId: 'wpn_mist_bow', name: 'Arco Élfico das Névoas' },
    { templateId: 'wpn_executioner_greatsword', name: 'Montante do Carrasco Abissal' },
    { templateId: 'arm_obsidian_plate', name: 'Couraça de Obsidiana' },
    { templateId: 'arm_windwalker_boots', name: 'Botas do Passo Espectral' },
    { templateId: 'rel_violet_sigil', name: 'Selo Violeta' },
  ],
  epico: [
    { templateId: 'wpn_crimson_reaper', name: 'Ceifadora Carmesim' },
    { templateId: 'wpn_astral_staff', name: 'Cajado Arcano de Morvan' },
    { templateId: 'arm_shadow_mantle', name: 'Manto do Crepúsculo' },
    { templateId: 'arm_bloodforge_gloves', name: 'Luvas da Forja Carmesim' },
    { templateId: 'arm_bulwark_shield', name: 'Escudo Baluarte de Darkoria' },
    { templateId: 'rel_malgrath_eye', name: 'Olho de Malgrath' },
  ],
  lendario: [
    { templateId: 'wpn_drakor_wrath', name: 'Ira de Drakor' },
    { templateId: 'arm_eldoria_aegis', name: 'Armadura Real de Eldoria' },
    { templateId: 'rel_heart_darkoria', name: 'Coração de Darkoria' },
  ],
  mitico: [
    { templateId: 'wpn_solaris_dawnblade', name: 'Alvorada de Solaris' },
    { templateId: 'arm_dragonscale_cuirass', name: 'Peitoral de Escamas Ancestrais' },
    { templateId: 'rel_celestial_dragon_heart', name: 'Coração Celestial dos Dragões' },
  ],
  ancestral: [
    { templateId: 'wpn_azrak_bane', name: 'Ruína de Azrak (Ancestral)' },
    { templateId: 'arm_eternal_sovereign', name: 'Égide do Soberano Ancestral' },
    { templateId: 'rel_azrak_eternal_crown', name: 'Coroa Eterna de Azrak' },
  ],
};

const DRAGON_ESSENCE_BAG_BY_ID: Record<DragonId, { itemId: string; name: string; rarity: ItemRarity }> = {
  ignar: { itemId: 'drg_essence_fire', name: 'Essência de Fogo (Ignar)', rarity: 'raro' },
  glacius: { itemId: 'drg_essence_ice', name: 'Essência de Gelo (Glacius)', rarity: 'raro' },
  noxar: { itemId: 'drg_essence_shadow', name: 'Essência das Sombras (Noxar)', rarity: 'raro' },
  sylvara: { itemId: 'drg_essence_nature', name: 'Essência da Natureza (Sylvara)', rarity: 'raro' },
  aetherion: { itemId: 'drg_essence_light', name: 'Essência da Luz (Aetherion)', rarity: 'epico' },
};

function pickWeightedRarity(weights: Array<{ rarity: ItemRarity; weight: number }>): ItemRarity {
  const total = weights.reduce((acc, w) => acc + w.weight, 0);
  let r = Math.random() * total;
  for (const entry of weights) {
    r -= entry.weight;
    if (r <= 0) return entry.rarity;
  }
  return weights[weights.length - 1].rarity;
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Authoritative loot table roller for Elites, Mini-Bosses, Egg Guardians & Main Bosses.
 * Used identically on client match simulation and server loot validation.
 */
export function rollVillainLoot(params: {
  category: EnemyCategory;
  sourceName: string;
  rewardMultiplier?: number;
  eggId?: DragonId;
  difficulty?: CampaignDifficulty;
}): MatchLootDrop[] {
  const { category, sourceName, rewardMultiplier = 1, eggId, difficulty } = params;
  const isNightmare = difficulty === 'pesadelo';
  const drops: MatchLootDrop[] = [];
  const luckBoost = Math.max(0, (rewardMultiplier - 1) * 0.35);

  if (category === 'comum') {
    return drops;
  }

  if (category === 'elite') {
    // Guaranteed crafting material (um sorteio só: nome = item recebido)
    const eliteCrystal = Math.random() < 0.55;
    drops.push({
      id: uid('loot'),
      kind: 'bag',
      itemId: eliteCrystal ? 'mat_magic_crystal' : 'spc_enchant_stone',
      name: eliteCrystal ? 'Cristal Mágico Bruto' : 'Pedra de Encantamento Rúnico',
      rarity: 'raro',
      quantity: 1,
      sourceName,
      sourceCategory: category,
    });
    // 45% equipment drop (higher rarity in Nightmare)
    if (Math.random() < Math.min(0.8, (isNightmare ? 0.6 : 0.45) + luckBoost * 0.4)) {
      const rarity = isNightmare
        ? pickWeightedRarity([
            { rarity: 'epico', weight: 46 },
            { rarity: 'lendario', weight: 38 },
            { rarity: 'mitico', weight: 16 },
          ])
        : pickWeightedRarity([
            { rarity: 'incomum', weight: 42 },
            { rarity: 'raro', weight: 42 },
            { rarity: 'epico', weight: 16 + luckBoost * 15 },
          ]);
      const pool = EQUIPMENT_LOOT_BY_RARITY[rarity];
      const eq = pool[Math.floor(Math.random() * pool.length)];
      drops.push({
        id: uid('loot'),
        kind: 'equipment',
        itemId: eq.templateId,
        name: eq.name,
        rarity,
        quantity: 1,
        sourceName,
        sourceCategory: category,
      });
    }
    drops.push(
      ...rollDragonRitualDrops({
        category,
        sourceName,
        eggId,
        luckBoost,
        isNightmare,
      })
    );
    return drops;
  }

  if (category === 'mini_chefe') {
    // Guaranteed enchant stone or runic alloy
    const giveAlloy = Math.random() < 0.5;
    drops.push({
      id: uid('loot'),
      kind: 'bag',
      itemId: giveAlloy ? 'spc_runic_alloy' : 'spc_enchant_stone',
      name: giveAlloy ? 'Liga de Forja Rúnica' : 'Pedra de Encantamento Rúnico',
      rarity: 'epico',
      quantity: isNightmare ? 2 : 1,
      sourceName,
      sourceCategory: category,
    });

    // Guaranteed equipment (Raro -> Lendário, or Épico -> Ancestral in Pesadelo)
    const eqRarity = isNightmare
      ? pickWeightedRarity([
          { rarity: 'epico', weight: 18 },
          { rarity: 'lendario', weight: 44 },
          { rarity: 'mitico', weight: 28 },
          { rarity: 'ancestral', weight: 10 },
        ])
      : pickWeightedRarity([
          { rarity: 'raro', weight: 46 },
          { rarity: 'epico', weight: 40 },
          { rarity: 'lendario', weight: 14 + luckBoost * 16 },
        ]);
    const pool = EQUIPMENT_LOOT_BY_RARITY[eqRarity];
    const eq = pool[Math.floor(Math.random() * pool.length)];
    drops.push({
      id: uid('loot'),
      kind: 'equipment',
      itemId: eq.templateId,
      name: eq.name,
      rarity: eqRarity,
      quantity: 1,
      sourceName,
      sourceCategory: category,
    });

    drops.push({
      id: uid('loot'),
      kind: 'fragment',
      itemId: 'ancestral_fragments',
      name: 'Fragmento Ancestral',
      rarity: 'epico',
      quantity: isNightmare ? 2 : 1,
      sourceName,
      sourceCategory: category,
    });
    drops.push(
      ...rollDragonRitualDrops({
        category,
        sourceName,
        eggId,
        luckBoost,
        isNightmare,
      })
    );
    return drops;
  }

  if (category === 'chefe_masmorra') {
    // Egg Guardians & Dungeon Bosses: Guaranteed boss core / elemental essence + High-tier equipment
    if (eggId && DRAGON_ESSENCE_BAG_BY_ID[eggId]) {
      const ess = DRAGON_ESSENCE_BAG_BY_ID[eggId];
      drops.push({
        id: uid('loot'),
        kind: 'bag',
        itemId: ess.itemId,
        name: ess.name,
        rarity: ess.rarity,
        quantity: isNightmare ? 3 : 2,
        sourceName,
        sourceCategory: category,
      });
    } else {
      drops.push({
        id: uid('loot'),
        kind: 'bag',
        itemId: 'mat_boss_core',
        name: 'Núcleo de Chefe Sombrio',
        rarity: 'lendario',
        quantity: isNightmare ? 2 : 1,
        sourceName,
        sourceCategory: category,
      });
    }

    drops.push({
      id: uid('loot'),
      kind: 'bag',
      itemId: 'spc_enchant_stone',
      name: 'Pedra de Encantamento Rúnico',
      rarity: 'epico',
      quantity: isNightmare ? 2 : 1,
      sourceName,
      sourceCategory: category,
    });

    const eqRarity = isNightmare
      ? pickWeightedRarity([
          { rarity: 'mitico', weight: 62 },
          { rarity: 'ancestral', weight: 38 },
        ])
      : pickWeightedRarity([
          { rarity: 'epico', weight: 52 },
          { rarity: 'lendario', weight: 35 + luckBoost * 15 },
          { rarity: 'mitico', weight: 11 + luckBoost * 10 },
          { rarity: 'ancestral', weight: 2 + luckBoost * 5 },
        ]);
    const pool = EQUIPMENT_LOOT_BY_RARITY[eqRarity];
    const eq = pool[Math.floor(Math.random() * pool.length)];
    drops.push({
      id: uid('loot'),
      kind: 'equipment',
      itemId: eq.templateId,
      name: eq.name,
      rarity: eqRarity,
      quantity: 1,
      sourceName,
      sourceCategory: category,
    });
    drops.push(
      ...rollDragonRitualDrops({
        category,
        sourceName,
        eggId,
        luckBoost,
        isNightmare,
      })
    );
    return drops;
  }

  // chefe_lendario: Guaranteed Boss Core + Runic Alloy + High-Tier Equipment (Mítico/Ancestral in Pesadelo)
  drops.push({
    id: uid('loot'),
    kind: 'bag',
    itemId: 'mat_boss_core',
    name: 'Núcleo de Chefe Sombrio',
    rarity: 'lendario',
    quantity: isNightmare ? 2 : 1,
    sourceName,
    sourceCategory: category,
  });
  drops.push({
    id: uid('loot'),
    kind: 'bag',
    itemId: 'spc_runic_alloy',
    name: 'Liga de Forja Rúnica',
    rarity: 'epico',
    quantity: isNightmare ? 2 : 1,
    sourceName,
    sourceCategory: category,
  });

  const legendEqRarity = isNightmare
    ? pickWeightedRarity([
        { rarity: 'mitico', weight: 52 },
        { rarity: 'ancestral', weight: 48 },
      ])
    : pickWeightedRarity([
        { rarity: 'epico', weight: 32 },
        { rarity: 'lendario', weight: 42 },
        { rarity: 'mitico', weight: 20 + luckBoost * 14 },
        { rarity: 'ancestral', weight: 6 + luckBoost * 10 },
      ]);
  const legendPool = EQUIPMENT_LOOT_BY_RARITY[legendEqRarity];
  const legendEq = legendPool[Math.floor(Math.random() * legendPool.length)];
  drops.push({
    id: uid('loot'),
    kind: 'equipment',
    itemId: legendEq.templateId,
    name: legendEq.name,
    rarity: legendEqRarity,
    quantity: 1,
    sourceName,
    sourceCategory: category,
  });

  drops.push({
    id: uid('loot'),
    kind: 'fragment',
    itemId: 'ancestral_fragments',
    name: 'Fragmento Ancestral',
    rarity: 'lendario',
    quantity: isNightmare ? 4 : 2,
    sourceName,
    sourceCategory: category,
  });

  drops.push(
    ...rollDragonRitualDrops({
      category,
      sourceName,
      eggId,
      luckBoost,
      isNightmare,
    })
  );

  return drops;
}

export function rollNightmareStageEquipment(
  sourceName: string,
  isFinalAzrakStage = false
): MatchLootDrop {
  const rarity: ItemRarity =
    Math.random() < (isFinalAzrakStage ? 0.55 : 0.36) ? 'ancestral' : 'mitico';
  const pool = EQUIPMENT_LOOT_BY_RARITY[rarity];
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return {
    id: uid('loot'),
    kind: 'equipment',
    itemId: chosen.templateId,
    name: chosen.name,
    rarity,
    quantity: 1,
    sourceName,
    sourceCategory: 'chefe_lendario',
  };
}

export function getLootRarityColor(rarity: ItemRarity): string {
  switch (rarity) {
    case 'ancestral':
      return '#5EEAD4';
    case 'mitico':
      return '#FB7185';
    case 'lendario':
      return '#FBBF24';
    case 'epico':
      return '#C084FC';
    case 'raro':
      return '#38BDF8';
    case 'incomum':
      return '#34D399';
    default:
      return '#94A3B8';
  }
}
