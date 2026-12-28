import {
  DragonElement,
  DragonEvolutionStage,
  DragonId,
  MapId,
  WorldMapTile,
} from '../types/game';
import { getDragonEvolutionStage } from './dragons';
import { WORLD_MAP_TILES } from './worldMap';
import { SEASON2_TERRITORY_SIZE_PX, SEASON2_WORLD_TILES } from './season2World';

export type DragonMountPhase =
  | 'dismounted'
  | 'mounting'
  | 'mounted_ground'
  | 'taking_off'
  | 'flying'
  | 'gliding'
  | 'landing'
  | 'dismounting';

export type DragonMountMode = 'ground' | 'air';

/**
 * Sela só aparece com o caçador montado (dono, 2026-12-28: "Esta sempre
 * com sela e nao esta montando no dragao"). A sela vem assada no GLB e
 * também existe no corpo procedural; nos dois casos ela fica escondida
 * desmontado — cosmético de sela equipado muda só a cor quando montado,
 * nunca força a sela visível acompanhando. Montaria é o coração da
 * Temporada 2: montar/voar/atacar montado sem regressão.
 */
export function isDragonSaddleVisible(phase: DragonMountPhase | null | undefined): boolean {
  return Boolean(phase && phase !== 'dismounted');
}

/**
 * Altura do assento do caçador sobre o dragão. Usa a âncora da sela do
 * modelo, mas nunca deixa o herói no chão dentro do dragão se a âncora
 * vier baixa (osso/escala do GLB): montado, ele fica sobre o dorso.
 */
export function resolveMountedRiderSeatY(params: {
  saddleWorldY: number;
  terrainY: number;
  altitudeWorldY: number;
  tier: number;
}): number {
  const terrain = Number.isFinite(params.terrainY) ? params.terrainY : 0;
  const altitude = Number.isFinite(params.altitudeWorldY)
    ? Math.max(0, params.altitudeWorldY)
    : 0;
  const minSeatAboveGround =
    params.tier >= 5 ? 1.3 : params.tier === 4 ? 1.15 : params.tier === 3 ? 1.0 : 0.8;
  const floorY = terrain + altitude + minSeatAboveGround;
  const anchorSeatY = Number.isFinite(params.saddleWorldY)
    ? params.saddleWorldY - 0.86
    : floorY;
  return Math.max(floorY, anchorSeatY);
}

export interface DragonMountTierPerks {
  stage: DragonEvolutionStage;
  stageLabel: string;
  mountUnlocked: boolean;
  ancestralUpgradeUnlocked: boolean;
  legendaryVisualUnlocked: boolean;
  speedMultiplier: number;
  staminaMultiplier: number;
  turnMultiplier: number;
  maxAltitudeMultiplier: number;
  skillPowerMultiplier: number;
  unlockRequirementLabel: string;
}

export interface DragonMountSpecialSkillDef {
  id: string;
  dragonId: DragonId;
  name: string;
  shortLabel: string;
  description: string;
  cooldownSec: number;
  staminaCost: number;
  radius: number;
  damageFactor: number;
  accentColor: string;
}

export interface DragonMountProfile {
  dragonId: DragonId;
  name: string;
  element: DragonElement;
  title: string;
  groundWalkSpeed: number;
  groundRunSpeed: number;
  flightSpeed: number;
  boostMultiplier: number;
  glideSpeedMultiplier: number;
  climbRate: number;
  descendRate: number;
  minFlightAltitude: number;
  maxAltitude: number;
  turnRate: number;
  maxStamina: number;
  flightStaminaDrain: number;
  boostStaminaDrain: number;
  glideStaminaDrain: number;
  groundStaminaRegen: number;
  glideStaminaRegen: number;
  obstacleClearanceAltitude: number;
  saddleOffsetY: number;
  saddleOffsetZ: number;
  riderScale: number;
  hazardResistance: 'burn' | 'slow' | 'poison' | 'shadow' | 'all_debuffs';
  resistancePct: number;
  treasureSenseBonus: number;
  stealthOnBoost: boolean;
  accentColor: string;
  secondaryColor: string;
  specialFeatureLabel: string;
  specialSkill: DragonMountSpecialSkillDef;
}

export interface MountAreaRules {
  canMount: boolean;
  canFly: boolean;
  canUseMountedCombat: boolean;
  autoLandOnEnter: boolean;
  autoDismountOnEnter: boolean;
  maxAllowedAltitude: number;
  zoneLabel: string;
  lockReason: string | null;
}

export interface DragonMountHudState {
  unlocked: boolean;
  unlockRequirementLabel: string;
  tier: DragonEvolutionStage;
  tierLabel: string;
  phase: DragonMountPhase;
  mode: DragonMountMode;
  mounted: boolean;
  inFlight: boolean;
  altitude: number;
  maxAltitude: number;
  altitudePct: number;
  speed: number;
  stamina: number;
  maxStamina: number;
  staminaPct: number;
  boostActive: boolean;
  glideActive: boolean;
  canMountHere: boolean;
  canFlyHere: boolean;
  canUseCombatHere: boolean;
  lockReason: string | null;
  mountSkillCooldown: number;
  mountSkillMaxCooldown: number;
  mountSkillReady: boolean;
  mountSkillName: string;
  mountSkillShortLabel: string;
  dragonId: DragonId;
  dragonName: string;
  accentColor: string;
  ancestralUnlocked: boolean;
  legendaryVisualUnlocked: boolean;
  specialFeatureLabel: string;
  hasSafeLandingBelow: boolean;
}

export const DRAGON_MOUNT_PROFILES: Record<DragonId, DragonMountProfile> = {
  ignar: {
    dragonId: 'ignar',
    name: 'Ignar',
    element: 'fogo',
    title: 'Montaria Vulcânica',
    groundWalkSpeed: 295,
    groundRunSpeed: 372,
    flightSpeed: 465,
    boostMultiplier: 1.48,
    glideSpeedMultiplier: 1.12,
    climbRate: 155,
    descendRate: 175,
    minFlightAltitude: 78,
    maxAltitude: 245,
    turnRate: 7.4,
    maxStamina: 110,
    flightStaminaDrain: 6.2,
    boostStaminaDrain: 16.5,
    glideStaminaDrain: 1.4,
    groundStaminaRegen: 20,
    glideStaminaRegen: 4.5,
    obstacleClearanceAltitude: 88,
    saddleOffsetY: 0.42,
    saddleOffsetZ: 0.08,
    riderScale: 0.72,
    hazardResistance: 'burn',
    resistancePct: 0.75,
    treasureSenseBonus: 0,
    stealthOnBoost: false,
    accentColor: '#F97316',
    secondaryColor: '#EF4444',
    specialFeatureLabel: 'Voo Veloz & Resistência ao Fogo (75%)',
    specialSkill: {
      id: 'mount_ignar_meteor_surge',
      dragonId: 'ignar',
      name: 'Surto Meteórico',
      shortLabel: 'Meteoro',
      description:
        'Impulsiona o dragão em alta velocidade deixando onda magmática que queima inimigos próximos.',
      cooldownSec: 7.5,
      staminaCost: 22,
      radius: 215,
      damageFactor: 1.55,
      accentColor: '#F97316',
    },
  },
  glacius: {
    dragonId: 'glacius',
    name: 'Glacius',
    element: 'gelo',
    title: 'Montaria Glacial',
    groundWalkSpeed: 280,
    groundRunSpeed: 348,
    flightSpeed: 435,
    boostMultiplier: 1.38,
    glideSpeedMultiplier: 1.24,
    climbRate: 145,
    descendRate: 150,
    minFlightAltitude: 78,
    maxAltitude: 255,
    turnRate: 7.6,
    maxStamina: 120,
    flightStaminaDrain: 5.2,
    boostStaminaDrain: 14.0,
    glideStaminaDrain: 0.6,
    groundStaminaRegen: 21,
    glideStaminaRegen: 8.5,
    obstacleClearanceAltitude: 88,
    saddleOffsetY: 0.42,
    saddleOffsetZ: 0.06,
    riderScale: 0.72,
    hazardResistance: 'slow',
    resistancePct: 0.85,
    treasureSenseBonus: 0,
    stealthOnBoost: false,
    accentColor: '#38BDF8',
    secondaryColor: '#E0F2FE',
    specialFeatureLabel: 'Planagem Longa & Imunidade a Nevasca',
    specialSkill: {
      id: 'mount_glacius_wing_tempest',
      dragonId: 'glacius',
      name: 'Tempestade de Asas',
      shortLabel: 'Nevasca',
      description:
        'Bate as asas gerando vórtice congelante que desacelera inimigos e protege o cavaleiro.',
      cooldownSec: 7.2,
      staminaCost: 20,
      radius: 230,
      damageFactor: 1.35,
      accentColor: '#38BDF8',
    },
  },
  sylvara: {
    dragonId: 'sylvara',
    name: 'Sylvara',
    element: 'natureza',
    title: 'Montaria Esmeralda',
    groundWalkSpeed: 288,
    groundRunSpeed: 360,
    flightSpeed: 430,
    boostMultiplier: 1.38,
    glideSpeedMultiplier: 1.15,
    climbRate: 150,
    descendRate: 160,
    minFlightAltitude: 78,
    maxAltitude: 245,
    turnRate: 9.4,
    maxStamina: 120,
    flightStaminaDrain: 5.0,
    boostStaminaDrain: 13.5,
    glideStaminaDrain: 1.0,
    groundStaminaRegen: 23,
    glideStaminaRegen: 6.5,
    obstacleClearanceAltitude: 88,
    saddleOffsetY: 0.41,
    saddleOffsetZ: 0.06,
    riderScale: 0.72,
    hazardResistance: 'poison',
    resistancePct: 0.8,
    treasureSenseBonus: 260,
    stealthOnBoost: false,
    accentColor: '#10B981',
    secondaryColor: '#A3E635',
    specialFeatureLabel: 'Curva Ágil, Regeneração & Radar de Tesouros',
    specialSkill: {
      id: 'mount_sylvara_canopy_pulse',
      dragonId: 'sylvara',
      name: 'Ciclone Esmeralda',
      shortLabel: 'Ciclone',
      description:
        'Dispara esporos ancestrais em anel que causam dano e regeneram 12% da vida do herói.',
      cooldownSec: 8.0,
      staminaCost: 20,
      radius: 225,
      damageFactor: 1.25,
      accentColor: '#10B981',
    },
  },
  noxar: {
    dragonId: 'noxar',
    name: 'Noxar',
    element: 'sombras',
    title: 'Montaria Umbral',
    groundWalkSpeed: 292,
    groundRunSpeed: 368,
    flightSpeed: 455,
    boostMultiplier: 1.54,
    glideSpeedMultiplier: 1.18,
    climbRate: 160,
    descendRate: 185,
    minFlightAltitude: 78,
    maxAltitude: 260,
    turnRate: 8.6,
    maxStamina: 115,
    flightStaminaDrain: 5.6,
    boostStaminaDrain: 15.0,
    glideStaminaDrain: 1.1,
    groundStaminaRegen: 21,
    glideStaminaRegen: 5.5,
    obstacleClearanceAltitude: 88,
    saddleOffsetY: 0.41,
    saddleOffsetZ: 0.07,
    riderScale: 0.72,
    hazardResistance: 'shadow',
    resistancePct: 0.7,
    treasureSenseBonus: 90,
    stealthOnBoost: true,
    accentColor: '#A855F7',
    secondaryColor: '#6D28D9',
    specialFeatureLabel: 'Arranque Furtivo & Voo do Véu Noturno',
    specialSkill: {
      id: 'mount_noxar_void_blink',
      dragonId: 'noxar',
      name: 'Investida do Vazio',
      shortLabel: 'Vazio',
      description:
        'Envolve montaria e cavaleiro em furtividade sombria breve enquanto corta inimigos com lâminas do vazio.',
      cooldownSec: 7.4,
      staminaCost: 22,
      radius: 210,
      damageFactor: 1.48,
      accentColor: '#A855F7',
    },
  },
  aetherion: {
    dragonId: 'aetherion',
    name: 'Aetherion',
    element: 'luz',
    title: 'Montaria Celestial',
    groundWalkSpeed: 292,
    groundRunSpeed: 365,
    flightSpeed: 460,
    boostMultiplier: 1.46,
    glideSpeedMultiplier: 1.22,
    climbRate: 170,
    descendRate: 165,
    minFlightAltitude: 78,
    maxAltitude: 295,
    turnRate: 8.4,
    maxStamina: 135,
    flightStaminaDrain: 4.4,
    boostStaminaDrain: 13.0,
    glideStaminaDrain: 0.4,
    groundStaminaRegen: 26,
    glideStaminaRegen: 10.0,
    obstacleClearanceAltitude: 88,
    saddleOffsetY: 0.43,
    saddleOffsetZ: 0.08,
    riderScale: 0.72,
    hazardResistance: 'all_debuffs',
    resistancePct: 0.65,
    treasureSenseBonus: 140,
    stealthOnBoost: false,
    accentColor: '#FACC15',
    secondaryColor: '#FEF08A',
    specialFeatureLabel: 'Teto Celestial Máximo & Recuperação Radiante',
    specialSkill: {
      id: 'mount_aetherion_solar_nimbus',
      dragonId: 'aetherion',
      name: 'Soberania Solar',
      shortLabel: 'Solar',
      description:
        'Explosão celestial que repele ameaças ao redor e concede escudo dourado ao cavaleiro.',
      cooldownSec: 8.2,
      staminaCost: 24,
      radius: 240,
      damageFactor: 1.5,
      accentColor: '#FACC15',
    },
  },
};

export function isDragonMountUnlocked(level: number): boolean {
  return getDragonEvolutionStage(level).tierIndex >= 3;
}

export function getDragonMountTierPerks(level: number): DragonMountTierPerks {
  const stageDef = getDragonEvolutionStage(level);
  const tier = stageDef.tierIndex;

  if (tier >= 5) {
    return {
      stage: 'lendario',
      stageLabel: 'Lendário',
      mountUnlocked: true,
      ancestralUpgradeUnlocked: true,
      legendaryVisualUnlocked: true,
      speedMultiplier: 1.24,
      staminaMultiplier: 1.4,
      turnMultiplier: 1.18,
      maxAltitudeMultiplier: 1.26,
      skillPowerMultiplier: 1.35,
      unlockRequirementLabel: 'Forma & Efeitos Lendários Desbloqueados',
    };
  }
  if (tier === 4) {
    return {
      stage: 'ancestral',
      stageLabel: 'Ancestral',
      mountUnlocked: true,
      ancestralUpgradeUnlocked: true,
      legendaryVisualUnlocked: false,
      speedMultiplier: 1.14,
      staminaMultiplier: 1.22,
      turnMultiplier: 1.1,
      maxAltitudeMultiplier: 1.14,
      skillPowerMultiplier: 1.18,
      unlockRequirementLabel: 'Melhorias Ancestrais Ativas (Lendário no Nv. 41)',
    };
  }
  if (tier === 3) {
    return {
      stage: 'adulto',
      stageLabel: 'Adulto',
      mountUnlocked: true,
      ancestralUpgradeUnlocked: false,
      legendaryVisualUnlocked: false,
      speedMultiplier: 1.0,
      staminaMultiplier: 1.0,
      turnMultiplier: 1.0,
      maxAltitudeMultiplier: 1.0,
      skillPowerMultiplier: 1.0,
      unlockRequirementLabel: 'Montaria Terrestre e Aérea Desbloqueada',
    };
  }
  return {
    stage: stageDef.stage,
    stageLabel: stageDef.label,
    mountUnlocked: false,
    ancestralUpgradeUnlocked: false,
    legendaryVisualUnlocked: false,
    speedMultiplier: 1.0,
    staminaMultiplier: 1.0,
    turnMultiplier: 1.0,
    maxAltitudeMultiplier: 1.0,
    skillPowerMultiplier: 1.0,
    unlockRequirementLabel: 'Desbloqueia automaticamente no estágio Adulto (Nível 21)',
  };
}

export function evaluateMountAreaRules(params: {
  mapId: MapId;
  isSafeZone?: boolean;
  isDungeon?: boolean;
  isPvpArena?: boolean;
  isCampaignSanctum?: boolean;
  openWorldTile?: WorldMapTile | null;
}): MountAreaRules {
  const isSafe = Boolean(params.isSafeZone || params.openWorldTile?.isSafeZone);
  const isDungeonInterior = Boolean(
    params.isDungeon || params.mapId === 'deep_dungeon' || params.isCampaignSanctum
  );

  // Regra do dono (2026-12-28): na Temporada 2 o personagem pode
  // montar no dragão em qualquer lugar — inclusive masmorra, câmara
  // fechada e santuário da campanha. Nada de botão MONTAR desabilitado
  // nem desmontagem forçada ao entrar. Altitude menor em interior só
  // para não atravessar o teto visual.
  if (isDungeonInterior) {
    return {
      canMount: true,
      canFly: true,
      canUseMountedCombat: true,
      autoLandOnEnter: false,
      autoDismountOnEnter: false,
      maxAllowedAltitude: 200,
      zoneLabel: 'Câmara Fechada / Masmorra',
      lockReason: null,
    };
  }

  if (params.isPvpArena) {
    return {
      canMount: true,
      canFly: false,
      canUseMountedCombat: false,
      autoLandOnEnter: true,
      autoDismountOnEnter: false,
      maxAllowedAltitude: 0,
      zoneLabel: 'Arena PvP',
      lockReason: 'Arena PvP: voo aéreo e habilidades de montaria desativados para justiça competitiva.',
    };
  }

  if (isSafe) {
    return {
      canMount: true,
      canFly: true,
      canUseMountedCombat: true,
      autoLandOnEnter: false,
      autoDismountOnEnter: false,
      maxAllowedAltitude: 300,
      zoneLabel: params.openWorldTile?.name ?? 'Cidadela Segura',
      lockReason: null,
    };
  }

  const isSeason2 = params.openWorldTile?.continentId === 'despertar_dos_ceus';
  return {
    canMount: true,
    canFly: true,
    canUseMountedCombat: true,
    autoLandOnEnter: false,
    autoDismountOnEnter: false,
    maxAllowedAltitude: isSeason2 ? 360 : 340,
    zoneLabel: params.openWorldTile?.name ?? 'Mundo Aberto',
    lockReason: null,
  };
}

export function getAll49MapMountCompatibility(): Array<{
  coordsKey: string;
  tileId: string;
  name: string;
  mapId: MapId;
  rules: MountAreaRules;
}> {
  return WORLD_MAP_TILES.map((tile) => ({
    coordsKey: `${tile.coords.x},${tile.coords.y}`,
    tileId: tile.id,
    name: tile.name,
    mapId: tile.mapId,
    rules: evaluateMountAreaRules({
      mapId: tile.mapId,
      isSafeZone: tile.isSafeZone,
      openWorldTile: tile,
    }),
  }));
}

export function getSeason2MountCompatibility(): Array<{
  territoryNumber: number;
  tileId: string;
  name: string;
  prototypePlayable: boolean;
  landingZoneCount: number;
  rules: MountAreaRules;
}> {
  return SEASON2_WORLD_TILES.map((tile) => ({
    territoryNumber: tile.territoryNumber ?? 0,
    tileId: tile.id,
    name: tile.name,
    prototypePlayable: tile.prototypePlayable !== false,
    landingZoneCount: tile.landingZones?.length ?? 0,
    rules: evaluateMountAreaRules({
      mapId: tile.mapId,
      isSafeZone: tile.isSafeZone,
      openWorldTile: tile,
    }),
  }));
}

export function findNearbySeason2LandingZone(
  tile: WorldMapTile | null | undefined,
  x: number,
  y: number
) {
  if (!tile?.landingZones?.length) return null;
  const worldSize = tile.worldSizePx ?? SEASON2_TERRITORY_SIZE_PX;
  for (const lz of tile.landingZones) {
    const lx = lz.xPct * worldSize;
    const ly = lz.yPct * worldSize;
    const radiusPx = Math.max(90, lz.radiusPct * worldSize);
    if (Math.hypot(x - lx, y - ly) <= radiusPx) {
      return lz;
    }
  }
  return null;
}
