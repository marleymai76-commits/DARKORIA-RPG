import type {
  BiomeHazardKind,
  DragonId,
  DynamicSectorEventType,
  PermanentExplorationBuffs,
  PlayerProfile,
  WorldCoords,
  WorldMapTile,
  WorldSideQuestId,
  WorldSideQuestProgress,
} from '../types/game.ts';

export interface SideQuestStageDef {
  stageIndex: 0 | 1 | 2;
  clueIndex: 0 | 1 | 2;
  title: string;
  objectiveLabel: string;
  targetCoords: WorldCoords;
  rewardLabel: string;
  journalTitle: string;
  journalBody: string;
  requiredProgress: number;
  buffPatch: Partial<PermanentExplorationBuffs>;
}

export interface SideQuestChainDef {
  id: WorldSideQuestId;
  dragonId: DragonId;
  title: string;
  biomeLabel: string;
  accentColor: string;
  dungeonName?: string;
  stages: [SideQuestStageDef, SideQuestStageDef, SideQuestStageDef];
}

export const WORLD_SIDE_QUEST_CHAINS: Record<WorldSideQuestId, SideQuestChainDef> = {
  ignar_torin_ashes: {
    id: 'ignar_torin_ashes',
    dragonId: 'ignar',
    title: 'As Cinzas do Ferreiro Torin',
    biomeLabel: 'Vulcão Perdido',
    accentColor: '#F97316',
    dungeonName: 'Câmara da Forja Profunda',
    stages: [
      {
        stageIndex: 0,
        clueIndex: 0,
        title: 'Etapa 1: Diário de Forja',
        objectiveLabel: 'Encontre o diário de forja destruído em (2, -1)',
        targetCoords: { x: 2, y: -1 },
        rewardLabel: '+5% Dano permanente · Pista I de Ignar',
        journalTitle: 'Pista I de Ignar — Diário de Torin',
        journalBody: 'Nas cinzas do Vulcão Perdido, páginas chamuscadas revelam onde o calor de Ignar ainda dorme.',
        requiredProgress: 1,
        buffPatch: { damagePct: 0.05 },
      },
      {
        stageIndex: 1,
        clueIndex: 1,
        title: 'Etapa 2: Núcleos Magmáticos',
        objectiveLabel: 'Colete 3 Núcleos Magmáticos de elites locais em (3, -2)',
        targetCoords: { x: 3, y: -2 },
        rewardLabel: '+5% Dano Crítico permanente · Pista II de Ignar',
        journalTitle: 'Pista II de Ignar — Núcleos de Fogo',
        journalBody: 'Os três núcleos ainda pulsam em harmonia com a casca do Ovo de Ignar nas profundezas.',
        requiredProgress: 3,
        buffPatch: { critDamagePct: 0.05 },
      },
      {
        stageIndex: 2,
        clueIndex: 2,
        title: 'Etapa 3: Bigorna Ancestral',
        objectiveLabel: 'Purifique a bigorna ancestral em (3, -3)',
        targetCoords: { x: 3, y: -3 },
        rewardLabel: '+10% Velocidade de Ataque permanente · Pista III de Ignar · Câmara da Forja Profunda desbloqueada',
        journalTitle: 'Pista III de Ignar — A Forja Profunda',
        journalBody: 'Com a bigorna purificada, a entrada da Câmara da Forja Profunda se abre diante do caçador.',
        requiredProgress: 1,
        buffPatch: { attackSpeedPct: 0.1 },
      },
    ],
  },
  glacius_sentinel_lament: {
    id: 'glacius_sentinel_lament',
    dragonId: 'glacius',
    title: 'O Lamento da Sentinela',
    biomeLabel: 'Vale Congelado',
    accentColor: '#38BDF8',
    stages: [
      {
        stageIndex: 0,
        clueIndex: 0,
        title: 'Etapa 1: Batedor Congelado',
        objectiveLabel: 'Resgate o batedor congelado em (-2, -1)',
        targetCoords: { x: -2, y: -1 },
        rewardLabel: 'Imunidade à lentidão da nevasca · Pista I de Glacius',
        journalTitle: 'Pista I de Glacius — A Sentinela',
        journalBody: 'O batedor resgatado entrega um amuleto boreal que anula o frio cortante da nevasca.',
        requiredProgress: 1,
        buffPatch: { blizzardImmunity: true },
      },
      {
        stageIndex: 1,
        clueIndex: 1,
        title: 'Etapa 2: Saqueador Glacial',
        objectiveLabel: 'Derrote o Saqueador Glacial em (-3, -2)',
        targetCoords: { x: -3, y: -2 },
        rewardLabel: '-10% energia para incubar ovos · Pista II de Glacius',
        journalTitle: 'Pista II de Glacius — Energia do Gelo',
        journalBody: 'A relíquia do Saqueador reduz o esforço necessário para despertar os ovos de dragão.',
        requiredProgress: 1,
        buffPatch: { eggEnergyReductionPct: 0.1 },
      },
      {
        stageIndex: 2,
        clueIndex: 2,
        title: 'Etapa 3: Espelhos de Gelo',
        objectiveLabel: 'Alinhe os 3 espelhos de gelo em (-3, -3)',
        targetCoords: { x: -3, y: -3 },
        rewardLabel: '+12% Armadura permanente · Pista III de Glacius',
        journalTitle: 'Pista III de Glacius — Reflexo Boreal',
        journalBody: 'Os três espelhos revelam a fenda cristalina onde repousa o Ovo de Glacius.',
        requiredProgress: 3,
        buffPatch: { armorPct: 0.12 },
      },
    ],
  },
  noxar_veil_whispers: {
    id: 'noxar_veil_whispers',
    dragonId: 'noxar',
    title: 'Sussurros do Véu',
    biomeLabel: 'Floresta Sombria',
    accentColor: '#A855F7',
    stages: [
      {
        stageIndex: 0,
        clueIndex: 0,
        title: 'Etapa 1: Lanternas Rúnicas',
        objectiveLabel: 'Acenda as lanternas rúnicas em (-2, 1)',
        targetCoords: { x: -2, y: 1 },
        rewardLabel: '+15% raio de visão na névoa · Pista I de Noxar',
        journalTitle: 'Pista I de Noxar — Luz na Névoa',
        journalBody: 'As chamas violetas afastam a penumbra e revelam os rastros dos espectros emboscadores.',
        requiredProgress: 3,
        buffPatch: { fogVisionPct: 0.15 },
      },
      {
        stageIndex: 1,
        clueIndex: 1,
        title: 'Etapa 2: Espectros Sombrios',
        objectiveLabel: 'Elimine 25 espectros sombrios em (-3, 2)',
        targetCoords: { x: -3, y: 2 },
        rewardLabel: '+6% Chance de Crítico permanente · Pista II de Noxar',
        journalTitle: 'Pista II de Noxar — Silêncio do Abismo',
        journalBody: 'Com os espectros dispersos, um fragmento rúnico aponta ao obelisco corrompido.',
        requiredProgress: 25,
        buffPatch: { critChancePct: 0.06 },
      },
      {
        stageIndex: 2,
        clueIndex: 2,
        title: 'Etapa 3: Obelisco Corrompido',
        objectiveLabel: 'Sele o obelisco corrompido em (-3, 3)',
        targetCoords: { x: -3, y: 3 },
        rewardLabel: '+8% Velocidade de Movimento permanente · Pista III de Noxar',
        journalTitle: 'Pista III de Noxar — O Véu Selado',
        journalBody: 'O selo antigo devolve paz às árvores e destranca o caminho do Ovo de Noxar.',
        requiredProgress: 1,
        buffPatch: { moveSpeedPct: 0.08 },
      },
    ],
  },
  sylvara_memory_roots: {
    id: 'sylvara_memory_roots',
    dragonId: 'sylvara',
    title: 'Raízes da Memória',
    biomeLabel: 'Floresta Ancestral',
    accentColor: '#10B981',
    stages: [
      {
        stageIndex: 0,
        clueIndex: 0,
        title: 'Etapa 1: Árvore-Guia',
        objectiveLabel: 'Restaure a Árvore-Guia em (1, 2)',
        targetCoords: { x: 1, y: 2 },
        rewardLabel: 'Regeneração de 1% HP / 5s fora de combate · Pista I de Sylvara',
        journalTitle: 'Pista I de Sylvara — Sopro Verde',
        journalBody: 'As raízes da Árvore-Guia abençoam o herói com vitalidade contínua fora de combate.',
        requiredProgress: 1,
        buffPatch: { outOfCombatRegenPct: 0.01 },
      },
      {
        stageIndex: 1,
        clueIndex: 1,
        title: 'Etapa 2: Profanadores de Seiva',
        objectiveLabel: 'Derrote os Profanadores de Seiva em (2, 2)',
        targetCoords: { x: 2, y: 2 },
        rewardLabel: '+10% chance de drop de materiais · Pista II de Sylvara',
        journalTitle: 'Pista II de Sylvara — Seiva Pura',
        journalBody: 'Libertada da corrupção, a mata passa a oferecer mais recursos raros aos caçadores.',
        requiredProgress: 1,
        buffPatch: { materialDropPct: 0.1 },
      },
      {
        stageIndex: 2,
        clueIndex: 2,
        title: 'Etapa 3: Nascente Esmeralda',
        objectiveLabel: 'Purifique a Nascente Esmeralda em (3, 3)',
        targetCoords: { x: 3, y: 3 },
        rewardLabel: '+180 HP Máximo permanente · Pista III de Sylvara',
        journalTitle: 'Pista III de Sylvara — Fonte da Vida',
        journalBody: 'As águas esmeralda brilham e revelam o santuário do Ovo de Sylvara.',
        requiredProgress: 1,
        buffPatch: { flatMaxHp: 180 },
      },
    ],
  },
  aetherion_last_oath: {
    id: 'aetherion_last_oath',
    dragonId: 'aetherion',
    title: 'O Último Juramento',
    biomeLabel: 'Templo Celestial',
    accentColor: '#FDE047',
    stages: [
      {
        stageIndex: 0,
        clueIndex: 0,
        title: 'Etapa 1: Pilares Solares',
        objectiveLabel: 'Decifre os pilares solares em (0, -3)',
        targetCoords: { x: 0, y: -3 },
        rewardLabel: '+10% Essência Elemental · Pista I de Aetherion',
        journalTitle: 'Pista I de Aetherion — Luz Antiga',
        journalBody: 'As inscrições solares amplificam a essência elemental recolhida em todas as batalhas.',
        requiredProgress: 1,
        buffPatch: { elementalEssencePct: 0.1 },
      },
      {
        stageIndex: 1,
        clueIndex: 1,
        title: 'Etapa 2: Cristais de Azrak',
        objectiveLabel: 'Destrua os cristais corrompidos por Azrak em (0, 3)',
        targetCoords: { x: 0, y: 3 },
        rewardLabel: '+8% em todos os danos elementais · Pista II de Aetherion',
        journalTitle: 'Pista II de Aetherion — Ruptura Sombria',
        journalBody: 'Os cristais partidos libertam a aura celestial que fortalece todos os elementos.',
        requiredProgress: 3,
        buffPatch: { elementalDamagePct: 0.08 },
      },
      {
        stageIndex: 2,
        clueIndex: 2,
        title: 'Etapa 3: Arauto de Solaris',
        objectiveLabel: 'Vença o Arauto de Solaris em (0, 3)',
        targetCoords: { x: 0, y: 3 },
        rewardLabel: '+10% em todos os atributos base · Pista III de Aetherion',
        journalTitle: 'Pista III de Aetherion — Juramento Cumprido',
        journalBody: 'Com o Arauto vencido, o caminho para o Ovo Celestial de Aetherion está aberto.',
        requiredProgress: 1,
        buffPatch: { allBaseStatsPct: 0.1 },
      },
    ],
  },
};

export const ALL_SIDE_QUEST_IDS: WorldSideQuestId[] = Object.keys(
  WORLD_SIDE_QUEST_CHAINS
) as WorldSideQuestId[];

export function createDefaultPermanentBuffs(): PermanentExplorationBuffs {
  return {
    damagePct: 0,
    critDamagePct: 0,
    attackSpeedPct: 0,
    blizzardImmunity: false,
    eggEnergyReductionPct: 0,
    armorPct: 0,
    fogVisionPct: 0,
    critChancePct: 0,
    moveSpeedPct: 0,
    outOfCombatRegenPct: 0,
    materialDropPct: 0,
    flatMaxHp: 0,
    elementalEssencePct: 0,
    elementalDamagePct: 0,
    allBaseStatsPct: 0,
  };
}

export function createDefaultSideQuests(): Record<WorldSideQuestId, WorldSideQuestProgress> {
  const out = {} as Record<WorldSideQuestId, WorldSideQuestProgress>;
  for (const id of ALL_SIDE_QUEST_IDS) {
    out[id] = {
      questId: id,
      dragonId: WORLD_SIDE_QUEST_CHAINS[id].dragonId,
      currentStage: 0,
      completedStages: [],
      completed: false,
      stageObjectiveProgress: 0,
    };
  }
  return out;
}

export function computePermanentExplorationBuffs(
  sideQuests: Record<WorldSideQuestId, WorldSideQuestProgress>
): PermanentExplorationBuffs {
  const buffs = createDefaultPermanentBuffs();
  for (const questId of ALL_SIDE_QUEST_IDS) {
    const chain = WORLD_SIDE_QUEST_CHAINS[questId];
    const progress = sideQuests[questId];
    if (!progress) continue;
    for (const stageIdx of progress.completedStages) {
      const stage = chain.stages[stageIdx];
      if (!stage) continue;
      const patch = stage.buffPatch;
      if (patch.damagePct) buffs.damagePct += patch.damagePct;
      if (patch.critDamagePct) buffs.critDamagePct += patch.critDamagePct;
      if (patch.attackSpeedPct) buffs.attackSpeedPct += patch.attackSpeedPct;
      if (patch.blizzardImmunity) buffs.blizzardImmunity = true;
      if (patch.eggEnergyReductionPct) buffs.eggEnergyReductionPct += patch.eggEnergyReductionPct;
      if (patch.armorPct) buffs.armorPct += patch.armorPct;
      if (patch.fogVisionPct) buffs.fogVisionPct += patch.fogVisionPct;
      if (patch.critChancePct) buffs.critChancePct += patch.critChancePct;
      if (patch.moveSpeedPct) buffs.moveSpeedPct += patch.moveSpeedPct;
      if (patch.outOfCombatRegenPct) buffs.outOfCombatRegenPct += patch.outOfCombatRegenPct;
      if (patch.materialDropPct) buffs.materialDropPct += patch.materialDropPct;
      if (patch.flatMaxHp) buffs.flatMaxHp += patch.flatMaxHp;
      if (patch.elementalEssencePct) buffs.elementalEssencePct += patch.elementalEssencePct;
      if (patch.elementalDamagePct) buffs.elementalDamagePct += patch.elementalDamagePct;
      if (patch.allBaseStatsPct) buffs.allBaseStatsPct += patch.allBaseStatsPct;
    }
  }
  return buffs;
}

export interface DynamicSectorEventDef {
  type: DynamicSectorEventType;
  title: string;
  subtitle: string;
  durationSec: number;
  accentColor: string;
  actionLabel: string;
  rewardSummary: string;
}

export const DYNAMIC_SECTOR_EVENTS: Record<DynamicSectorEventType, DynamicSectorEventDef> = {
  fenda_arcana: {
    type: 'fenda_arcana',
    title: 'Fenda Arcana Instável',
    subtitle: '3 ondas rápidas em 90s. Revela a próxima pista de ovo no minimapa.',
    durationSec: 90,
    accentColor: '#A855F7',
    actionLabel: 'Ativar Fenda',
    rewardSummary: 'Essência Elemental + Bússola da próxima pista de ovo',
  },
  altar_juramentos: {
    type: 'altar_juramentos',
    title: 'Altar dos Juramentos',
    subtitle: 'Ofereça Minério de Ferro Negro ou Cristal Mágico para receber uma bênção de 15 min.',
    durationSec: 180,
    accentColor: '#FDE047',
    actionLabel: 'Fazer Oferenda',
    rewardSummary: '+20% Vel. Mov., +15% Crítico ou +25% XP por 15 min',
  },
  mercador_errante: {
    type: 'mercador_errante',
    title: 'Mercador Errante',
    subtitle: 'Ferreiro de campo raro: compre poções especiais ou aprimore itens sem voltar à base.',
    durationSec: 240,
    accentColor: '#F59E0B',
    actionLabel: 'Negociar',
    rewardSummary: 'Poções especiais e reforço rápido em campo',
  },
  bau_enigma: {
    type: 'bau_enigma',
    title: 'Baú Selado por Enigma',
    subtitle: 'Derrote o Guardião ou ative 3 totens rúnicos antes que os 35s acabem.',
    durationSec: 35,
    accentColor: '#38BDF8',
    actionLabel: 'Quebrar Selo',
    rewardSummary: 'Ouro, materiais raros e Essência Elemental',
  },
};

export interface SectorBiomeHazardInfo {
  kind: BiomeHazardKind;
  label: string;
  description: string;
  accentColor: string;
  moveSpeedMultiplier?: number;
}

export function getSectorBiomeHazard(tile: WorldMapTile | null | undefined): SectorBiomeHazardInfo | null {
  if (!tile || tile.isSafeZone) return null;
  if (tile.biome === 'ignar_volcanic') {
    return {
      kind: 'magma_fissure',
      label: 'Fissuras de Magma',
      description: 'Causa dano periódico se ficar parado sobre a lava.',
      accentColor: '#F97316',
    };
  }
  if (tile.biome === 'glacius_peaks') {
    return {
      kind: 'blizzard',
      label: 'Nevasca Cortante',
      description: '-15% velocidade de movimento sem imunidade boreal.',
      accentColor: '#38BDF8',
      moveSpeedMultiplier: 0.85,
    };
  }
  if (tile.biome === 'noxar_swamp') {
    return {
      kind: 'ambush_wraiths',
      label: 'Espectros Emboscadores',
      description: 'Inimigos semitransparentes até se aproximarem.',
      accentColor: '#A855F7',
    };
  }
  if (tile.biome === 'ancient_ruins' && tile.coords.x >= 1 && tile.coords.y >= 1) {
    return {
      kind: 'healing_spores',
      label: 'Esporos Rúnicos',
      description: 'Curam inimigos próximos até serem destruídos.',
      accentColor: '#10B981',
    };
  }
  if (tile.biome === 'aetherion_sanctuary') {
    return {
      kind: 'shield_crystals',
      label: 'Cristais de Proteção',
      description: 'Deixam o elite invulnerável até serem quebrados.',
      accentColor: '#FDE047',
    };
  }
  return null;
}

export function rollDynamicSectorEvent(
  tile: WorldMapTile | null | undefined,
  rng = Math.random
): DynamicSectorEventDef | null {
  if (!tile || tile.isSafeZone) return null;
  const roll = rng();
  if (roll > 0.65) return null;
  const pool: DynamicSectorEventType[] = [
    'fenda_arcana',
    'altar_juramentos',
    'mercador_errante',
    'bau_enigma',
  ];
  const idx = Math.min(pool.length - 1, Math.floor((roll / 0.65) * pool.length));
  return DYNAMIC_SECTOR_EVENTS[pool[idx]];
}

export interface TrackedObjectiveInfo {
  questId: WorldSideQuestId;
  questTitle: string;
  dragonId: DragonId;
  accentColor: string;
  stageIndex: 0 | 1 | 2;
  stageTitle: string;
  objectiveLabel: string;
  targetCoords: WorldCoords;
  distance: number;
  bearingDeg: number; // 0 = North, 90 = East, 180 = South, 270 = West
  inCurrentSector: boolean;
}

export function getActiveTrackedObjective(
  profile: PlayerProfile,
  currentCoords: WorldCoords
): TrackedObjectiveInfo | null {
  const exploration = profile.worldExploration;
  const preferredId = exploration?.activeTrackedQuestId ?? null;

  const pickOrder: WorldSideQuestId[] = preferredId
    ? [preferredId, ...ALL_SIDE_QUEST_IDS.filter((id) => id !== preferredId)]
    : ALL_SIDE_QUEST_IDS;

  for (const questId of pickOrder) {
    const chain = WORLD_SIDE_QUEST_CHAINS[questId];
    const progress = exploration?.sideQuests?.[questId];
    if (progress?.completed) continue;
    const stageIdx = (progress ? Math.min(2, Math.max(0, progress.currentStage)) : 0) as 0 | 1 | 2;
    const stage = chain.stages[stageIdx];
    const dx = stage.targetCoords.x - currentCoords.x;
    const dy = stage.targetCoords.y - currentCoords.y;
    const distance = Math.abs(dx) + Math.abs(dy);
    const bearingDeg = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;

    return {
      questId,
      questTitle: chain.title,
      dragonId: chain.dragonId,
      accentColor: chain.accentColor,
      stageIndex: stageIdx,
      stageTitle: stage.title,
      objectiveLabel: stage.objectiveLabel,
      targetCoords: stage.targetCoords,
      distance,
      bearingDeg,
      inCurrentSector: dx === 0 && dy === 0,
    };
  }
  return null;
}

export function getQuestsInSector(coords: WorldCoords): Array<{
  questId: WorldSideQuestId;
  stageIndex: 0 | 1 | 2;
  dragonId: DragonId;
  accentColor: string;
  stageTitle: string;
}> {
  const hits: Array<{
    questId: WorldSideQuestId;
    stageIndex: 0 | 1 | 2;
    dragonId: DragonId;
    accentColor: string;
    stageTitle: string;
  }> = [];
  for (const id of ALL_SIDE_QUEST_IDS) {
    const chain = WORLD_SIDE_QUEST_CHAINS[id];
    for (const stage of chain.stages) {
      if (stage.targetCoords.x === coords.x && stage.targetCoords.y === coords.y) {
        hits.push({
          questId: id,
          stageIndex: stage.stageIndex,
          dragonId: chain.dragonId,
          accentColor: chain.accentColor,
          stageTitle: stage.title,
        });
      }
    }
  }
  return hits;
}
