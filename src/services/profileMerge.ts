import { mergeHeroChroniclesState } from '../data/heroChronicles';
import { mergeSkinCollections } from '../data/skins';
import type { PlayerProfile } from '../types/game';
import { mergeUnlockedHeroes } from './adminUnlock';

/**
 * Regra do dono: tudo que o jogador conquistou não pode ser perdido.
 *
 * Mescla monotônica de perfis (aparelho x nuvem, aparelho atrasado x
 * nuvem nova): desbloqueios, níveis, fases concluídas, resgates,
 * exploração, skins, passe e profissões só avançam — união ou máximo,
 * nunca sobrescrita pelo lado antigo.
 *
 * Moeda/item consumível segue o lado mais avançado (mais partidas):
 * gastar ouro de verdade não "ressuscita", mas aparelho atrasado
 * também não apaga o que o outro conquistou.
 */

type AnyRecord = Record<string, unknown>;

const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : 0;

const maxNum = (a: unknown, b: unknown): number => Math.max(num(a), num(b));

function unionStrings(a: unknown, b: unknown): string[] {
  const out = new Set<string>();
  for (const list of [a, b]) {
    if (Array.isArray(list)) {
      for (const item of list) if (typeof item === 'string') out.add(item);
    }
  }
  return [...out];
}

function unionNumbers(a: unknown, b: unknown): number[] {
  const out = new Set<number>();
  for (const list of [a, b]) {
    if (Array.isArray(list)) {
      for (const item of list) if (typeof item === 'number') out.add(item);
    }
  }
  return [...out].sort((x, y) => x - y);
}

/** Mapa de números: cada chave fica com o maior valor dos dois lados. */
function maxRecord(a: unknown, b: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const src of [a, b]) {
    if (src && typeof src === 'object') {
      for (const [k, v] of Object.entries(src as AnyRecord)) {
        out[k] = Math.max(out[k] ?? 0, num(v));
      }
    }
  }
  return out;
}

function mergeDailyObjective(
  baseRaw: unknown,
  incomingRaw: unknown
): PlayerProfile['dailyObjective'] {
  const base = (baseRaw ?? {}) as AnyRecord;
  const incoming = (incomingRaw ?? {}) as AnyRecord;
  const baseCal = (base.loginCalendar ?? {}) as AnyRecord;
  const incCal = (incoming.loginCalendar ?? {}) as AnyRecord;
  const claimedDays = Math.max(num(baseCal.claimedDays), num(incCal.claimedDays));
  const dates = [baseCal.lastClaimDate, incCal.lastClaimDate].filter(
    (d): d is string => typeof d === 'string'
  );
  // Contratos do dia: fica o lado com a data mais recente.
  const newer =
    String(incoming.date ?? '') > String(base.date ?? '') ? incoming : base;
  const older = newer === incoming ? base : incoming;
  return {
    ...older,
    ...newer,
    contractProgress: maxRecord(base.contractProgress, incoming.contractProgress),
    claimedMilestones: unionNumbers(base.claimedMilestones, incoming.claimedMilestones),
    dragonChestSince:
      Math.min(
        num(base.dragonChestSince) || Number.MAX_SAFE_INTEGER,
        num(incoming.dragonChestSince) || Number.MAX_SAFE_INTEGER
      ) === Number.MAX_SAFE_INTEGER
        ? undefined
        : Math.min(
            num(base.dragonChestSince) || Number.MAX_SAFE_INTEGER,
            num(incoming.dragonChestSince) || Number.MAX_SAFE_INTEGER
          ),
    loginCalendar: {
      claimedDays: Math.min(7, claimedDays),
      lastClaimDate: dates.length ? dates.sort()[dates.length - 1] : null,
    },
  } as unknown as PlayerProfile['dailyObjective'];
}

function progressScore(p: Partial<PlayerProfile>): number {
  return num(p.stats?.matchesPlayed) * 10000 + num(p.accountLevel) * 10 + num(p.stats?.totalKills);
}

const EGG_RANK: Record<string, number> = { not_found: 0, found: 1, hatched: 2 };

function mergeEggs(base: AnyRecord, incoming: AnyRecord): AnyRecord {
  const out: AnyRecord = {};
  for (const id of new Set([...Object.keys(base), ...Object.keys(incoming)])) {
    const a = (base[id] ?? {}) as AnyRecord;
    const b = (incoming[id] ?? {}) as AnyRecord;
    const status =
      (EGG_RANK[String(a.status)] ?? 0) >= (EGG_RANK[String(b.status)] ?? 0)
        ? a.status
        : b.status;
    out[id] = {
      ...a,
      ...b,
      status: status ?? 'not_found',
      cluesFound: unionNumbers(a.cluesFound, b.cluesFound),
      dungeonUnlocked: Boolean(a.dungeonUnlocked || b.dungeonUnlocked),
      guardianDefeated: Boolean(a.guardianDefeated || b.guardianDefeated),
      foundAt: a.foundAt ?? b.foundAt ?? null,
      hatchedAt: a.hatchedAt ?? b.hatchedAt ?? null,
      incubationProgress: maxNum(a.incubationProgress, b.incubationProgress),
      ritualPaid: Boolean(a.ritualPaid || b.ritualPaid),
      ritualStartedAt: a.ritualStartedAt ?? b.ritualStartedAt ?? null,
      bindingDuelWon: Boolean(a.bindingDuelWon || b.bindingDuelWon),
      hatchTimeWaived: Boolean(a.hatchTimeWaived || b.hatchTimeWaived),
      serverVerified: Boolean(a.serverVerified || b.serverVerified),
    };
  }
  return out;
}

function mergeDragons(base: AnyRecord, incoming: AnyRecord): AnyRecord {
  const out: AnyRecord = {};
  for (const id of new Set([...Object.keys(base), ...Object.keys(incoming)])) {
    const a = (base[id] ?? {}) as AnyRecord;
    const b = (incoming[id] ?? {}) as AnyRecord;
    out[id] = {
      ...a,
      ...b,
      unlocked: Boolean(a.unlocked || b.unlocked),
      level: Math.max(1, maxNum(a.level, b.level)),
      xp: maxNum(a.xp, b.xp),
      totalKillsAssisted: maxNum(a.totalKillsAssisted, b.totalKillsAssisted),
      hatchedAt: a.hatchedAt ?? b.hatchedAt ?? null,
      training: maxRecord(a.training, b.training),
    };
  }
  return out;
}

function mergeNarrative(base: AnyRecord, incoming: AnyRecord): AnyRecord {
  const stages: AnyRecord = {};
  const aStages = (base.completedStages ?? {}) as AnyRecord;
  const bStages = (incoming.completedStages ?? {}) as AnyRecord;
  for (const id of new Set([...Object.keys(aStages), ...Object.keys(bStages)])) {
    const a = (aStages[id] ?? {}) as AnyRecord;
    const b = (bStages[id] ?? {}) as AnyRecord;
    stages[id] = {
      ...a,
      ...b,
      stageId: id,
      completedDifficulties: unionStrings(a.completedDifficulties, b.completedDifficulties),
      firstClearedAt: a.firstClearedAt ?? b.firstClearedAt ?? 0,
      lastClearedAt: maxNum(a.lastClearedAt, b.lastClearedAt),
      clearCount: maxNum(a.clearCount, b.clearCount),
      sideQuestCompleted: Boolean(a.sideQuestCompleted || b.sideQuestCompleted),
    };
  }
  return {
    ...base,
    ...incoming,
    completedStages: stages,
    claimedChapterRewards: unionStrings(base.claimedChapterRewards, incoming.claimedChapterRewards),
    nightmareUnlocked: Boolean(base.nightmareUnlocked || incoming.nightmareUnlocked),
    azrakDefeated: Boolean(base.azrakDefeated || incoming.azrakDefeated),
    season1CompletedAt: base.season1CompletedAt ?? incoming.season1CompletedAt ?? null,
    season2Unlocked: Boolean(base.season2Unlocked || incoming.season2Unlocked),
  };
}

function mergeBattlePass(base: AnyRecord, incoming: AnyRecord): AnyRecord {
  return {
    ...base,
    ...incoming,
    level: Math.max(1, maxNum(base.level, incoming.level)),
    xp: maxNum(base.xp, incoming.xp),
    isPremium: Boolean(base.isPremium || incoming.isPremium),
    claimedFreeLevels: unionNumbers(base.claimedFreeLevels, incoming.claimedFreeLevels),
    claimedPremiumLevels: unionNumbers(
      base.claimedPremiumLevels,
      incoming.claimedPremiumLevels
    ),
    bonusLevel: maxNum(base.bonusLevel, incoming.bonusLevel),
    claimedBonusLevels: maxNum(base.claimedBonusLevels, incoming.claimedBonusLevels),
  };
}

function mergeProfessions(base: AnyRecord, incoming: AnyRecord): AnyRecord {
  if (!base || Object.keys(base).length === 0) return incoming;
  if (!incoming || Object.keys(incoming).length === 0) return base;
  return {
    ...base,
    ...incoming,
    xp: maxRecord(base.xp, incoming.xp),
    materials: maxRecord(base.materials, incoming.materials),
    crafted: maxRecord(base.crafted, incoming.crafted),
    soldCount: maxNum(base.soldCount, incoming.soldCount),
    goldEarned: maxNum(base.goldEarned, incoming.goldEarned),
    lastGatherAt: maxNum(base.lastGatherAt, incoming.lastGatherAt),
  };
}

/**
 * Mescla `incoming` sobre `base` sem nunca regredir conquista.
 * Seleções e ajustes ficam os de `base` (aparelho atual); o resto é
 * união/máximo, e moeda/inventário seguem o lado mais avançado.
 */
export function mergeProfileAchievements(
  base: Partial<PlayerProfile>,
  incoming: Partial<PlayerProfile>
): Partial<PlayerProfile> {
  const ahead = progressScore(incoming) > progressScore(base) ? incoming : base;
  const baseCampaign = (base.campaign ?? {}) as AnyRecord;
  const incCampaign = (incoming.campaign ?? {}) as AnyRecord;
  const baseEco = (base.economy ?? {}) as AnyRecord;
  const incEco = (incoming.economy ?? {}) as AnyRecord;
  const baseS2 = (base.season2 ?? {}) as AnyRecord;
  const incS2 = (incoming.season2 ?? {}) as AnyRecord;
  const baseWorld = (base.worldExploration ?? {}) as AnyRecord;
  const incWorld = (incoming.worldExploration ?? {}) as AnyRecord;
  const baseJournal = (base.explorationJournal ?? {}) as AnyRecord;
  const incJournal = (incoming.explorationJournal ?? {}) as AnyRecord;
  const basePremium = (base.premiumEconomy ?? {}) as AnyRecord;
  const incPremium = (incoming.premiumEconomy ?? {}) as AnyRecord;

  const skillTrees: AnyRecord = {};
  const baseTrees = (base.skillTrees ?? {}) as AnyRecord;
  const incTrees = (incoming.skillTrees ?? {}) as AnyRecord;
  for (const heroId of new Set([...Object.keys(baseTrees), ...Object.keys(incTrees)])) {
    skillTrees[heroId] = maxRecord(baseTrees[heroId], incTrees[heroId]);
  }

  const sideQuests: AnyRecord = {};
  const baseQuests = (baseWorld.sideQuests ?? {}) as AnyRecord;
  const incQuests = (incWorld.sideQuests ?? {}) as AnyRecord;
  for (const id of new Set([...Object.keys(baseQuests), ...Object.keys(incQuests)])) {
    const a = (baseQuests[id] ?? {}) as AnyRecord;
    const b = (incQuests[id] ?? {}) as AnyRecord;
    sideQuests[id] = {
      ...a,
      ...b,
      currentStage: maxNum(a.currentStage, b.currentStage),
      completedStages: unionNumbers(a.completedStages, b.completedStages),
      completed: Boolean(a.completed || b.completed),
      stageObjectiveProgress: maxNum(a.stageObjectiveProgress, b.stageObjectiveProgress),
    };
  }

  return {
    ...base,
    ...incoming,
    // Identidade e ajustes do aparelho atual.
    playerId: base.playerId ?? incoming.playerId,
    playerName: base.playerName ?? incoming.playerName,
    settings: { ...(incoming.settings ?? {}), ...(base.settings ?? {}) } as unknown as PlayerProfile['settings'],
    selectedHeroId: base.selectedHeroId ?? incoming.selectedHeroId,
    selectedMapId: base.selectedMapId ?? incoming.selectedMapId,
    // Nível e XP nunca voltam.
    accountLevel: Math.max(1, maxNum(base.accountLevel, incoming.accountLevel)),
    accountXp: maxNum(base.accountXp, incoming.accountXp),
    forgedAscensionsCount: maxNum(base.forgedAscensionsCount, incoming.forgedAscensionsCount),
    // Moeda e inventário: lado mais avançado (gasto legítimo não volta,
    // aparelho atrasado não apaga ganho do outro).
    coins: ahead.coins ?? base.coins ?? incoming.coins,
    crystals: ahead.crystals ?? base.crystals ?? incoming.crystals,
    inventory: ahead.inventory ?? base.inventory ?? incoming.inventory,
    equipped: ahead.equipped ?? base.equipped ?? incoming.equipped,
    // Desbloqueios: união.
    unlockedHeroes: mergeUnlockedHeroes(base.unlockedHeroes, incoming.unlockedHeroes),
    unlockedZaaps: unionStrings(base.unlockedZaaps, incoming.unlockedZaaps),
    discoveredMaps: unionStrings(base.discoveredMaps, incoming.discoveredMaps),
    claimedAchievements: unionStrings(base.claimedAchievements, incoming.claimedAchievements),
    heroLevels: maxRecord(base.heroLevels, incoming.heroLevels) as unknown as PlayerProfile['heroLevels'],
    heroXp: maxRecord(base.heroXp, incoming.heroXp) as unknown as PlayerProfile['heroXp'],
    skillTrees: skillTrees as unknown as PlayerProfile['skillTrees'],
    stats: maxRecord(base.stats, incoming.stats) as unknown as PlayerProfile['stats'],
    campaign: {
      ...baseCampaign,
      ...incCampaign,
      eggs: mergeEggs(
        (baseCampaign.eggs ?? {}) as AnyRecord,
        (incCampaign.eggs ?? {}) as AnyRecord
      ),
      dragons: mergeDragons(
        (baseCampaign.dragons ?? {}) as AnyRecord,
        (incCampaign.dragons ?? {}) as AnyRecord
      ),
      activeDragonId: baseCampaign.activeDragonId ?? incCampaign.activeDragonId ?? null,
      elementalEssence:
        ahead === incoming
          ? num(incCampaign.elementalEssence)
          : num(baseCampaign.elementalEssence),
      ancestralFragments:
        ahead === incoming
          ? num(incCampaign.ancestralFragments)
          : num(baseCampaign.ancestralFragments),
      fiveDragonsMasteryClaimed: Boolean(
        baseCampaign.fiveDragonsMasteryClaimed || incCampaign.fiveDragonsMasteryClaimed
      ),
      narrative: mergeNarrative(
        (baseCampaign.narrative ?? {}) as AnyRecord,
        (incCampaign.narrative ?? {}) as AnyRecord
      ),
      regionalQuestsClaimed: unionStrings(
        baseCampaign.regionalQuestsClaimed,
        incCampaign.regionalQuestsClaimed
      ),
      regionalQuestProgress: maxRecord(
        baseCampaign.regionalQuestProgress,
        incCampaign.regionalQuestProgress
      ),
      heroOriginStagesClaimed: maxRecord(
        baseCampaign.heroOriginStagesClaimed,
        incCampaign.heroOriginStagesClaimed
      ),
      discoveredLoreIds: unionStrings(
        baseCampaign.discoveredLoreIds,
        incCampaign.discoveredLoreIds
      ),
      ruptureArcStagesClaimed: maxRecord(
        baseCampaign.ruptureArcStagesClaimed,
        incCampaign.ruptureArcStagesClaimed
      ),
    } as unknown as PlayerProfile['campaign'],
    economy: {
      ...baseEco,
      ...incEco,
      bag: maxRecord(baseEco.bag, incEco.bag),
      unlockedRecipes: unionStrings(baseEco.unlockedRecipes, incEco.unlockedRecipes),
      maxEquipmentSlots: maxNum(baseEco.maxEquipmentSlots, incEco.maxEquipmentSlots),
      dailyRewardStreak: maxNum(baseEco.dailyRewardStreak, incEco.dailyRewardStreak),
    } as unknown as PlayerProfile['economy'],
    battlePass: mergeBattlePass(
      (base.battlePass ?? {}) as AnyRecord,
      (incoming.battlePass ?? {}) as AnyRecord
    ) as unknown as PlayerProfile['battlePass'],
    dailyObjective: mergeDailyObjective(base.dailyObjective, incoming.dailyObjective),
    skins: mergeSkinCollections(base.skins, incoming.skins),
    professions: mergeProfessions(
      (base.professions ?? {}) as AnyRecord,
      (incoming.professions ?? {}) as AnyRecord
    ) as unknown as PlayerProfile['professions'],
    worldExploration: {
      ...baseWorld,
      ...incWorld,
      discoveredSectors: unionStrings(baseWorld.discoveredSectors, incWorld.discoveredSectors),
      completedPois: unionStrings(baseWorld.completedPois, incWorld.completedPois),
      sideQuests,
      permanentExplorationBuffs: maxRecord(
        baseWorld.permanentExplorationBuffs,
        incWorld.permanentExplorationBuffs
      ),
      dynamicEventsCompleted: maxNum(
        baseWorld.dynamicEventsCompleted,
        incWorld.dynamicEventsCompleted
      ),
    } as unknown as PlayerProfile['worldExploration'],
    season2: {
      ...baseS2,
      ...incS2,
      discoveredTerritories: unionStrings(
        baseS2.discoveredTerritories,
        incS2.discoveredTerritories
      ),
      unlockedZaaps: unionStrings(baseS2.unlockedZaaps, incS2.unlockedZaaps),
      defeatedTerritorialBosses: unionStrings(
        baseS2.defeatedTerritorialBosses,
        incS2.defeatedTerritorialBosses
      ),
      discoveredSecrets: unionStrings(baseS2.discoveredSecrets, incS2.discoveredSecrets),
      completedSideStages: unionStrings(baseS2.completedSideStages, incS2.completedSideStages),
      unlockedDungeons: unionStrings(baseS2.unlockedDungeons, incS2.unlockedDungeons),
      season1CompletedAt: baseS2.season1CompletedAt ?? incS2.season1CompletedAt ?? null,
      season2Unlocked: Boolean(baseS2.season2Unlocked || incS2.season2Unlocked),
    } as unknown as PlayerProfile['season2'],
    explorationJournal: {
      knownNpcIds: unionStrings(baseJournal.knownNpcIds, incJournal.knownNpcIds),
      claimedMilestones: unionStrings(
        baseJournal.claimedMilestones,
        incJournal.claimedMilestones
      ),
      heroChronicles: mergeHeroChroniclesState(
        baseJournal.heroChronicles,
        incJournal.heroChronicles
      ),
    } as unknown as PlayerProfile['explorationJournal'],
    premiumEconomy: {
      ...basePremium,
      ...incPremium,
      ownedProductIds: unionStrings(basePremium.ownedProductIds, incPremium.ownedProductIds),
      ownedRelicIds: unionStrings(basePremium.ownedRelicIds, incPremium.ownedRelicIds),
      claimedRelicMilestones: unionStrings(
        basePremium.claimedRelicMilestones,
        incPremium.claimedRelicMilestones
      ),
      unlockedTitleIds: unionStrings(basePremium.unlockedTitleIds, incPremium.unlockedTitleIds),
      unlockedAuraIds: unionStrings(basePremium.unlockedAuraIds, incPremium.unlockedAuraIds),
      unlockedTransmogStyles: unionStrings(
        basePremium.unlockedTransmogStyles,
        incPremium.unlockedTransmogStyles
      ),
      claimedFreeMilestoneIds: unionStrings(
        basePremium.claimedFreeMilestoneIds,
        incPremium.claimedFreeMilestoneIds
      ),
      cosmeticDust: maxNum(basePremium.cosmeticDust, incPremium.cosmeticDust),
      storageExpansionTier: maxNum(
        basePremium.storageExpansionTier,
        incPremium.storageExpansionTier
      ),
      unlockedLoadoutPresets: maxNum(
        basePremium.unlockedLoadoutPresets,
        incPremium.unlockedLoadoutPresets
      ),
      autoOrganizeUnlocked: Boolean(
        basePremium.autoOrganizeUnlocked || incPremium.autoOrganizeUnlocked
      ),
    } as unknown as PlayerProfile['premiumEconomy'],
  };
}
