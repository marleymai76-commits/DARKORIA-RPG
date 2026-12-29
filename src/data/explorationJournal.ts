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
import { evaluateSeason2Unlock } from './season2Progression.ts';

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

export interface ExplorationDestination {
  continent: 'classic' | 'season2';
  /** Lugar concreto para onde o portal direto leva. */
  placeName: string;
  coords?: { x: number; y: number };
  territoryNumber?: number;
  /** true quando o jogador ainda nunca pisou neste lugar. */
  unvisited: boolean;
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
  destination: ExplorationDestination;
}

export interface ExplorationObjective {
  title: string;
  detail: string;
  mapName: string;
  mapPct: number;
  destination: ExplorationDestination | null;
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
  // Trava oficial da T2 (campanha completa + Azrak), nunca a flag velha
  // do perfil: o Diário não promete portal que o jogo vai barrar.
  const season2Unlocked = evaluateSeason2Unlock(
    profile.campaign.narrative,
    s2
  ).unlocked;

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
    const targetTile =
      tiles.find((t) => !discovered.has(getWorldCoordsKey(t.coords))) ?? tiles[0];
    maps.push(
      finishMap(
        {
          destination: {
            continent: 'classic',
            placeName: targetTile.name,
            coords: { ...targetTile.coords },
            unvisited: !discovered.has(getWorldCoordsKey(targetTile.coords)),
          },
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
          destination: {
            continent: 'season2',
            placeName: tile.name,
            territoryNumber: tile.territoryNumber,
            unvisited: !visited,
          },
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
      destination: claimableMap.destination,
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
          destination: nextMap.destination,
        };
      }
    } else if (!season2Unlocked) {
      objective = {
        title: 'Termine a Primeira Temporada',
        detail: 'Conclua a campanha e derrote Azrak para liberar O Despertar dos Céus.',
        mapName: 'Temporada 2',
        mapPct: 0,
        destination: null,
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

// ---------------------------------------------------------------------------
// Guia diário de exploração — o Objetivo do dia aponta uma região nova
// ---------------------------------------------------------------------------

export interface DailyExplorationGuide {
  mapId: string;
  mapName: string;
  mapPct: number;
  accentColor: string;
  destination: ExplorationDestination;
  title: string;
  detail: string;
  /** Próximo marco do Diário nesta região (ou o que já dá para resgatar). */
  nextMilestone: ExplorationMilestone | null;
  nextReward: { coins: number; crystals: number } | null;
  rewardClaimable: boolean;
  /** Descobertas que faltam para o próximo marco (0 se já resgatável). */
  discoveriesToNextMilestone: number | null;
  levelLabel: string;
  /** Destino de hoje já visitado: sem novo portal até amanhã (anti-farm). */
  completedToday: boolean;
  levelWarning: boolean;
  recommendedLevel: number;
}

function hashGuideKey(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Região do dia: determinística pela data, sorteada DENTRO dos lugares
 * ainda não visitados (ordem por hash de data+lugar). Veterano que já
 * conhece quase tudo continua recebendo um lugar novo de verdade — antes
 * o sorteio era no catálogo inteiro e o destino nascia "já descoberto",
 * caindo no contrato genérico mesmo havendo lugar novo. Só quando tudo
 * que está liberado já foi descoberto o guia marca completedToday e o
 * próximo passo cai no contrato do dia. Sem chave nova no save.
 * Região bloqueada (Temporada 2 sem liberar) nunca é apontada.
 */
export function buildDailyExplorationGuide(
  profile: PlayerProfile,
  dateKey: string
): DailyExplorationGuide | null {
  const journal = buildExplorationJournal(profile);
  interface CatalogEntry {
    mapId: string;
    destination: ExplorationDestination;
    levelMin: number;
  }
  const catalog: CatalogEntry[] = [];
  for (const tile of WORLD_MAP_TILES) {
    catalog.push({
      mapId: `classic_${tile.biome}`,
      destination: {
        continent: 'classic',
        placeName: tile.name,
        coords: { ...tile.coords },
        unvisited: !(profile.discoveredMaps ?? ['0,0']).includes(
          getWorldCoordsKey(tile.coords)
        ),
      },
      levelMin: tile.levelRange[0],
    });
  }
  const season2Unlocked = evaluateSeason2Unlock(
    profile.campaign.narrative,
    profile.season2
  ).unlocked;
  if (season2Unlocked) {
    for (const tile of SEASON2_WORLD_TILES) {
      if (tile.prototypePlayable === false) continue;
      catalog.push({
        mapId: `season2_${tile.id}`,
        destination: {
          continent: 'season2',
          placeName: tile.name,
          territoryNumber: tile.territoryNumber,
          unvisited: !(profile.season2?.discoveredTerritories ?? ['s2_06']).includes(
            tile.id
          ),
        },
        levelMin: tile.levelRange[0],
      });
    }
  }
  if (catalog.length === 0) return null;
  const unvisited = catalog.filter((entry) => entry.destination.unvisited);
  const pool = unvisited.length > 0 ? unvisited : catalog;
  const entry = [...pool].sort(
    (a, b) =>
      hashGuideKey(`exploracao:${dateKey}:${a.mapId}:${a.destination.placeName}`) -
      hashGuideKey(`exploracao:${dateKey}:${b.mapId}:${b.destination.placeName}`)
  )[0];
  const map = journal.maps.find((m) => m.id === entry.mapId);
  if (!map || map.locked) return null;
  // completedToday só quando não resta lugar novo liberado: aí sim o
  // guia do próximo passo pode cair no contrato do dia.
  const completedToday = unvisited.length === 0;
  const claimable = map.claimableMilestones[0] ?? null;
  const nextMilestone =
    claimable ??
    EXPLORATION_MILESTONES.find((m) => !map.claimedMilestones.includes(m)) ??
    null;
  const pending = map.items.find((i) => !i.done);
  return {
    mapId: map.id,
    mapName: map.name,
    mapPct: map.pct,
    accentColor: map.accentColor,
    destination: entry.destination,
    completedToday,
    levelWarning: (profile.accountLevel ?? 1) < entry.levelMin,
    recommendedLevel: entry.levelMin,
    title: completedToday
      ? 'Você já descobriu todos os lugares liberados'
      : `Descubra ${entry.destination.placeName}`,
    detail: completedToday
      ? `Todos os lugares liberados já estão no seu Diário (${journal.overallPct}% no total). Hoje o objetivo é o contrato da cidade${pending ? ` — ou continue: ${pending.label.toLowerCase()} em ${map.name}` : ''}.`
      : `Você ainda não explorou ${entry.destination.placeName}, em ${map.name} (${map.pct}% no Diário). O portal direto de hoje leva você até lá${pending ? ` — depois, ${pending.label.toLowerCase()}` : ''}.`,
    nextMilestone,
    nextReward: nextMilestone ? milestoneReward(nextMilestone) : null,
    rewardClaimable: claimable !== null,
    discoveriesToNextMilestone:
      nextMilestone === null
        ? null
        : Math.max(
            0,
            Math.ceil((nextMilestone / 100) * map.totalCount) - map.doneCount
          ),
    levelLabel: map.subtitle,
  };
}
