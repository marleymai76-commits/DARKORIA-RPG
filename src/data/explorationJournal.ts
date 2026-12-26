import type {
  ExplorationJournalState,
  PlayerProfile,
  WorldBiomeId,
} from '../types/game.ts';
import {
  SEASON2_BLUEPRINT_BY_ID,
  SEASON2_WORLD_TILES,
} from './season2World.ts';
import { getWorldCoordsKey, WORLD_BIOME_META, WORLD_MAP_TILES } from './worldMap.ts';
import { WORLD_SIDE_QUEST_CHAINS } from './worldQuestsAndEvents.ts';

/**
 * Diário de exploração: % por mapa com coisas únicas que não se repetem.
 * Tudo é derivado do save (setores visitados, Zaaps, segredos, chefes
 * territoriais, missões de exploração e NPCs conhecidos), então o progresso
 * nunca anda para trás nem conta duas vezes.
 */

export type ExplorationMilestone = 25 | 50 | 75 | 100;
export const EXPLORATION_MILESTONES: ExplorationMilestone[] = [25, 50, 75, 100];

export interface ExplorationItem {
  id: string;
  label: string;
  done: boolean;
  /** Dica sem entregar o segredo de bandeja. */
  hint?: string;
}

export interface ExplorationMapProgress {
  id: string;
  name: string;
  subtitle: string;
  continent: 'classic' | 'season2';
  accentColor: string;
  locked: boolean;
  items: ExplorationItem[];
  doneCount: number;
  totalCount: number;
  pct: number;
  claimableMilestones: ExplorationMilestone[];
  claimedMilestones: ExplorationMilestone[];
}

export interface ExplorationObjective {
  title: string;
  detail: string;
  mapName: string;
  mapPct: number;
}

export interface ExplorationJournal {
  maps: ExplorationMapProgress[];
  overallPct: number;
  totalDone: number;
  totalItems: number;
  objective: ExplorationObjective | null;
  claimableCount: number;
}

export function createDefaultExplorationJournalState(): ExplorationJournalState {
  return { knownNpcIds: [], claimedMilestones: [] };
}

export function normalizeExplorationJournalState(
  raw: unknown
): ExplorationJournalState {
  const base = createDefaultExplorationJournalState();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<ExplorationJournalState>;
  const clean = (value: unknown): string[] =>
    Array.isArray(value)
      ? Array.from(
          new Set(value.filter((v): v is string => typeof v === 'string' && v.length <= 80))
        ).slice(0, 400)
      : [];
  return {
    knownNpcIds: clean(data.knownNpcIds),
    claimedMilestones: clean(data.claimedMilestones),
  };
}

export function milestoneReward(milestone: ExplorationMilestone): {
  coins: number;
  crystals: number;
} {
  switch (milestone) {
    case 25:
      return { coins: 250, crystals: 0 };
    case 50:
      return { coins: 500, crystals: 3 };
    case 75:
      return { coins: 900, crystals: 6 };
    case 100:
      return { coins: 1500, crystals: 12 };
  }
}

const BIOME_ORDER: WorldBiomeId[] = [
  'bastilha_hub',
  'cursed_forest',
  'noxar_swamp',
  'ancient_ruins',
  'ignar_volcanic',
  'glacius_peaks',
  'aetherion_sanctuary',
];

const BIOME_SIDE_QUEST: Partial<Record<WorldBiomeId, keyof typeof WORLD_SIDE_QUEST_CHAINS>> = {
  ignar_volcanic: 'ignar_torin_ashes',
  glacius_peaks: 'glacius_sentinel_lament',
  noxar_swamp: 'noxar_veil_whispers',
  cursed_forest: 'sylvara_memory_roots',
  aetherion_sanctuary: 'aetherion_last_oath',
};

function finishMap(
  map: Omit<
    ExplorationMapProgress,
    'doneCount' | 'totalCount' | 'pct' | 'claimableMilestones' | 'claimedMilestones'
  >,
  claimed: Set<string>
): ExplorationMapProgress {
  const totalCount = map.items.length;
  const doneCount = map.items.filter((i) => i.done).length;
  const pct = totalCount === 0 ? 100 : Math.floor((doneCount / totalCount) * 100);
  const claimedMilestones = EXPLORATION_MILESTONES.filter((m) =>
    claimed.has(`${map.id}:${m}`)
  );
  const claimableMilestones = map.locked
    ? []
    : EXPLORATION_MILESTONES.filter(
        (m) => pct >= m && !claimed.has(`${map.id}:${m}`)
      );
  return { ...map, doneCount, totalCount, pct, claimableMilestones, claimedMilestones };
}

export function buildExplorationJournal(profile: PlayerProfile): ExplorationJournal {
  const journal = normalizeExplorationJournalState(profile.explorationJournal);
  const claimed = new Set(journal.claimedMilestones);
  const knownNpcs = new Set(journal.knownNpcIds);
  const discovered = new Set(profile.discoveredMaps ?? ['0,0']);
  const unlockedZaaps = new Set(profile.unlockedZaaps ?? ['0,0']);
  const sideQuests = profile.worldExploration?.sideQuests;
  const s2 = profile.season2;
  const s2Discovered = new Set(s2?.discoveredTerritories ?? ['s2_06']);
  const s2Zaaps = new Set(s2?.unlockedZaaps ?? ['s2_06']);
  const s2Bosses = new Set(s2?.defeatedTerritorialBosses ?? []);
  const s2Secrets = new Set(s2?.discoveredSecrets ?? []);
  const season2Unlocked = Boolean(
    s2?.season2Unlocked || profile.campaign.narrative?.season2Unlocked
  );

  const maps: ExplorationMapProgress[] = [];

  for (const biome of BIOME_ORDER) {
    const tiles = WORLD_MAP_TILES.filter((t) => t.biome === biome);
    if (tiles.length === 0) continue;
    const meta = WORLD_BIOME_META[biome];
    const items: ExplorationItem[] = [];
    for (const tile of tiles) {
      const key = getWorldCoordsKey(tile.coords);
      items.push({
        id: `visit_${tile.id}`,
        label: `Visitar ${tile.name}`,
        done: discovered.has(key),
        hint: 'Explore o mundo aberto e atravesse o portal da borda do mapa.',
      });
      if (tile.hasZaap) {
        items.push({
          id: `zaap_${tile.id}`,
          label: `Desbloquear o Zaap de ${tile.name}`,
          done: unlockedZaaps.has(key),
          hint: 'Chegue ao obelisco Zaap deste lugar para liberar a viagem rápida.',
        });
      }
      for (const npc of tile.npcs) {
        if (npc.role === 'zaap') continue;
        items.push({
          id: `npc_${npc.id}`,
          label: `Conhecer ${npc.name}`,
          done: knownNpcs.has(npc.id),
          hint: `Fale com quem vive em ${tile.name}.`,
        });
      }
    }
    const questId = BIOME_SIDE_QUEST[biome];
    if (questId) {
      const chain = WORLD_SIDE_QUEST_CHAINS[questId];
      const progress = sideQuests?.[questId];
      chain.stages.forEach((stage, index) => {
        items.push({
          id: `quest_${questId}_${index}`,
          label: `${chain.title} — etapa ${index + 1} de 3`,
          done: Boolean(progress?.completedStages.includes(index)),
          hint: 'Siga a bússola de exploração no mundo aberto.',
        });
      });
    }
    const levels = tiles.flatMap((t) => t.levelRange);
    maps.push(
      finishMap(
        {
          id: `classic_${biome}`,
          name: meta.label,
          subtitle: `Temporada 1 · Nv. ${Math.min(...levels)}–${Math.max(...levels)}`,
          continent: 'classic',
          accentColor: meta.color,
          locked: false,
          items,
        },
        claimed
      )
    );
  }

  for (const tile of SEASON2_WORLD_TILES) {
    const blueprint = SEASON2_BLUEPRINT_BY_ID[tile.id];
    const visited = s2Discovered.has(tile.id);
    const items: ExplorationItem[] = [
      {
        id: `visit_${tile.id}`,
        label: `Visitar ${tile.name}`,
        done: visited,
        hint: 'Viaje pelo continente O Despertar dos Céus.',
      },
    ];
    if (tile.hasZaap) {
      items.push({
        id: `zaap_${tile.id}`,
        label: `Desbloquear o Zaap de ${tile.name}`,
        done: s2Zaaps.has(tile.id),
        hint: 'Chegue ao obelisco Zaap deste território.',
      });
    }
    for (const npc of tile.npcs) {
      if (npc.role === 'zaap') continue;
      items.push({
        id: `npc_${npc.id}`,
        label: `Conhecer ${visited ? npc.name : 'um morador daqui'}`,
        done: knownNpcs.has(npc.id),
        hint: `Converse com quem vive em ${tile.name}.`,
      });
    }
    for (const secret of blueprint?.secrets ?? []) {
      const found = s2Secrets.has(secret.id);
      items.push({
        id: `secret_${secret.id}`,
        label: found ? `Segredo: ${secret.title}` : 'Descobrir um segredo escondido',
        done: found,
        hint: secret.requiresFlight
          ? 'Algo brilha num lugar alto deste território… talvez voando.'
          : 'Procure nos cantos do território, longe dos caminhos.',
      });
    }
    if (tile.territorialBoss) {
      const boss = tile.territorialBoss;
      items.push({
        id: `boss_${boss.id}`,
        label: `Derrotar ${visited ? boss.name : 'o chefe territorial'}`,
        done: s2Bosses.has(boss.id),
        hint: 'O chefe patrulha este território. Vá preparado.',
      });
    }
    maps.push(
      finishMap(
        {
          id: `season2_${tile.id}`,
          name: tile.name,
          subtitle: `Temporada 2 · Território ${tile.territoryNumber ?? ''} · Nv. ${tile.levelRange[0]}–${tile.levelRange[1]}`,
          continent: 'season2',
          accentColor: tile.accentColor,
          locked: !season2Unlocked && !visited,
          items,
        },
        claimed
      )
    );
  }

  const totalItems = maps.reduce((sum, m) => sum + m.totalCount, 0);
  const totalDone = maps.reduce((sum, m) => sum + m.doneCount, 0);
  const overallPct = totalItems === 0 ? 100 : Math.floor((totalDone / totalItems) * 100);

  let objective: ExplorationObjective | null = null;
  const claimableMap = maps.find((m) => m.claimableMilestones.length > 0);
  if (claimableMap) {
    const milestone = claimableMap.claimableMilestones[0];
    const reward = milestoneReward(milestone);
    objective = {
      title: `Resgate o marco de ${milestone}% de ${claimableMap.name}`,
      detail: `Recompensa esperando no Diário: ${reward.coins} de ouro${
        reward.crystals > 0 ? ` e ${reward.crystals} cristais` : ''
      }.`,
      mapName: claimableMap.name,
      mapPct: claimableMap.pct,
    };
  } else {
    const nextMap = maps.find((m) => !m.locked && m.pct < 100);
    if (nextMap) {
      const nextItem = nextMap.items.find((i) => !i.done);
      if (nextItem) {
        objective = {
          title: nextItem.label,
          detail: nextItem.hint ?? `Continue explorando ${nextMap.name}.`,
          mapName: nextMap.name,
          mapPct: nextMap.pct,
        };
      }
    } else if (!season2Unlocked) {
      objective = {
        title: 'Termine a Primeira Temporada',
        detail: 'Conclua a campanha e derrote Azrak para liberar O Despertar dos Céus.',
        mapName: 'Temporada 2',
        mapPct: 0,
      };
    }
  }

  return {
    maps,
    overallPct,
    totalDone,
    totalItems,
    objective,
    claimableCount: maps.reduce((sum, m) => sum + m.claimableMilestones.length, 0),
  };
}

export function claimExplorationMilestone(
  profile: PlayerProfile,
  mapId: string,
  milestone: ExplorationMilestone
): { profile: PlayerProfile; coins: number; crystals: number } | null {
  const journal = buildExplorationJournal(profile);
  const map = journal.maps.find((m) => m.id === mapId);
  if (!map || !map.claimableMilestones.includes(milestone)) return null;
  const reward = milestoneReward(milestone);
  const state = normalizeExplorationJournalState(profile.explorationJournal);
  return {
    coins: reward.coins,
    crystals: reward.crystals,
    profile: {
      ...profile,
      coins: profile.coins + reward.coins,
      crystals: profile.crystals + reward.crystals,
      explorationJournal: {
        ...state,
        claimedMilestones: [...state.claimedMilestones, `${mapId}:${milestone}`],
      },
    },
  };
}

export function recordKnownNpc(
  profile: PlayerProfile,
  npcId: string
): PlayerProfile {
  const state = normalizeExplorationJournalState(profile.explorationJournal);
  if (!npcId || state.knownNpcIds.includes(npcId)) return profile;
  return {
    ...profile,
    explorationJournal: {
      ...state,
      knownNpcIds: [...state.knownNpcIds, npcId],
    },
  };
}
