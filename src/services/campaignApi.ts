import { apiUrl } from '../config/apiConfig';
import {
  CAMPAIGN_CHAPTER_MAP,
  CAMPAIGN_DIFFICULTY_MAP,
  CAMPAIGN_STAGE_MAP,
  CAMPAIGN_STAGE_ORDER,
  createDefaultNarrativeCampaignState,
  isChapterCompleted,
  isStageUnlocked,
} from '../data/campaign';
import {
  evaluateSeason2Unlock,
  SEASON2_LOCK_MESSAGE,
  withSeason2AdminTestAccess,
  type Season2UnlockEvaluation,
} from '../data/season2Progression';
import {
  CampaignChapterId,
  CampaignDifficulty,
  DragonId,
  NarrativeCampaignState,
} from '../types/game';
import { getAuthHeaders, getFirebaseIdToken } from './clientAuth';
import type { ServerWalletBalances } from './economyApi';

export interface CampaignStartSessionResponse {
  ok: boolean;
  stageSessionId: string;
  authToken: string;
  stageId: string;
  difficulty: CampaignDifficulty;
  isFirstClear: boolean;
  offlineFallback?: boolean;
}

export interface CampaignCompleteStageResponse {
  ok: boolean;
  verified: boolean;
  isFirstClear: boolean;
  completionSignature?: string;
  rewardsGranted?: {
    coins: number;
    crystals: number;
    accountXp: number;
    heroXp: number;
    elementalEssence: number;
    ancestralFragments: number;
    materials: Array<{ itemId: string; name: string; qty: number }>;
  };
  unlockedDragonEggId?: DragonId | null;
  unlockedNightmare?: boolean;
  unlockedSeason2?: boolean;
  unlockedNextStageId?: string | null;
  narrative?: NarrativeCampaignState;
  serverBalances?: ServerWalletBalances;
  bag?: Record<string, number>;
  unlockedRecipes?: string[];
  offlineFallback?: boolean;
  error?: string;
}

export interface Season2AccessResponse {
  ok: boolean;
  allowed: boolean;
  access: Season2UnlockEvaluation;
  territoryNumber?: number;
  message?: string;
  error?: string;
  offlineFallback?: boolean;
  adminTestAccess?: boolean;
}

class CampaignApiService {
  // Keep Bearer token strictly in memory (never in localStorage)
  private activeSessionToken: {
    stageSessionId: string;
    authToken: string;
    stageId: string;
  } | null = null;

  public async hydrateServerProgress(
    playerId: string,
    narrative: NarrativeCampaignState | undefined,
    fiveDragonsAwakened = false
  ): Promise<NarrativeCampaignState | null> {
    if (!narrative) return null;
    try {
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(apiUrl('/api/campaign/hydrate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ playerId, narrative, fiveDragonsAwakened }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { ok?: boolean; narrative?: NarrativeCampaignState };
      return data.ok && data.narrative ? data.narrative : null;
    } catch {
      return null;
    }
  }

  public async startStageSession(
    playerId: string,
    stageId: string,
    difficulty: CampaignDifficulty,
    localNarrative: NarrativeCampaignState | undefined,
    fiveDragonsAwakened = false
  ): Promise<CampaignStartSessionResponse> {
    if (!isStageUnlocked(localNarrative, stageId, fiveDragonsAwakened)) {
      return {
        ok: false,
        stageSessionId: '',
        authToken: '',
        stageId,
        difficulty,
        isFirstClear: false,
      };
    }

    try {
      await this.hydrateServerProgress(playerId, localNarrative, fiveDragonsAwakened);
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(apiUrl('/api/campaign/stage/start'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ playerId, stageId, difficulty, fiveDragonsAwakened }),
      });
      if (res.ok) {
        const data = (await res.json()) as CampaignStartSessionResponse;
        if (data.ok && data.authToken && data.stageSessionId) {
          this.activeSessionToken = {
            stageSessionId: data.stageSessionId,
            authToken: data.authToken,
            stageId,
          };
          return data;
        }
      }
    } catch {
      // Offline / transient network fallback while keeping client progression consistent
    }

    return {
      ok: true,
      stageSessionId: `local_camp_${Date.now()}`,
      authToken: '',
      stageId,
      difficulty,
      isFirstClear: !localNarrative?.completedStages?.[stageId],
      offlineFallback: true,
    };
  }

  public async completeStageSession(params: {
    playerId: string;
    stageId: string;
    difficulty: CampaignDifficulty;
    durationSec: number;
    objectiveCompleted: boolean;
    sideQuestCompleted: boolean;
    localNarrative: NarrativeCampaignState | undefined;
  }): Promise<CampaignCompleteStageResponse> {
    const {
      playerId,
      stageId,
      difficulty,
      durationSec,
      objectiveCompleted,
      sideQuestCompleted,
      localNarrative,
    } = params;

    if (!objectiveCompleted) {
      return { ok: false, verified: false, isFirstClear: false, error: 'objective_incomplete' };
    }

    const token = this.activeSessionToken;
    if (token && token.stageId === stageId && token.authToken) {
      try {
        const authHeaders = await getAuthHeaders(playerId);
        const res = await fetch(apiUrl('/api/campaign/stage/complete'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token.authToken}`,
            ...authHeaders,
          },
          body: JSON.stringify({
            stageSessionId: token.stageSessionId,
            playerId,
            stageId,
            durationSec,
            objectiveCompleted,
            sideQuestCompleted,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as CampaignCompleteStageResponse;
          this.activeSessionToken = null;
          return data;
        }
      } catch {
        // Fallback below if network temporarily offline
      }
    }
    this.activeSessionToken = null;

    // Deterministic offline/local validation fallback matching server math
    const stageDef = CAMPAIGN_STAGE_MAP[stageId];
    if (!stageDef) {
      return { ok: false, verified: false, isFirstClear: false, error: 'invalid_stage' };
    }
    const isFirstClear = !localNarrative?.completedStages?.[stageId];
    const diffCfg = CAMPAIGN_DIFFICULTY_MAP[difficulty];
    const baseBundle = isFirstClear ? stageDef.firstClearRewards : stageDef.replayRewards;
    const mult = diffCfg.rewardMult;
    const sideMult = sideQuestCompleted ? 1.15 : 1.0;

    const currentIdx = CAMPAIGN_STAGE_ORDER.indexOf(stageId);
    const unlockedNextStageId =
      currentIdx >= 0 && currentIdx + 1 < CAMPAIGN_STAGE_ORDER.length
        ? CAMPAIGN_STAGE_ORDER[currentIdx + 1]
        : null;

    const existingRec = localNarrative?.completedStages?.[stageId];
    const now = Date.now();
    const simulatedCompleted = {
      ...(localNarrative?.completedStages ?? {}),
      [stageId]: {
        stageId,
        completedDifficulties: Array.from(
          new Set([...(existingRec?.completedDifficulties ?? []), difficulty])
        ),
        firstClearedAt: existingRec?.firstClearedAt ?? now,
        lastClearedAt: now,
        clearCount: (existingRec?.clearCount ?? 0) + 1,
        bestTimeSec: existingRec
          ? Math.min(existingRec.bestTimeSec, Math.round(durationSec))
          : Math.round(durationSec),
        sideQuestCompleted: Boolean(existingRec?.sideQuestCompleted || sideQuestCompleted),
      },
    };
    const prevUnlock = evaluateSeason2Unlock(localNarrative);
    const nextUnlock = evaluateSeason2Unlock({
      ...(localNarrative ?? createDefaultNarrativeCampaignState()),
      completedStages: simulatedCompleted,
      azrakDefeated: Boolean(localNarrative?.azrakDefeated || stageId === 'cap7_s4'),
    });

    return {
      ok: true,
      verified: false,
      isFirstClear,
      rewardsGranted: {
        coins: Math.round(baseBundle.coins * mult * sideMult),
        crystals: Math.round(
          baseBundle.crystals * (isFirstClear ? 1 + (mult - 1) * 0.5 : mult)
        ),
        accountXp: Math.round(baseBundle.accountXp * mult),
        heroXp: Math.round(baseBundle.heroXp * mult),
        elementalEssence: Math.round(baseBundle.elementalEssence * mult),
        ancestralFragments: Math.max(1, Math.round(baseBundle.ancestralFragments * mult)),
        materials: baseBundle.materials,
      },
      unlockedDragonEggId: isFirstClear ? stageDef.firstClearRewards.dragonEggId ?? null : null,
      unlockedNightmare: Boolean(!localNarrative?.nightmareUnlocked && stageId === 'cap7_s4'),
      unlockedSeason2: Boolean(!prevUnlock.unlocked && nextUnlock.unlocked),
      unlockedNextStageId,
    };
  }

  public async checkSeason2Access(
    playerId: string,
    localNarrative?: NarrativeCampaignState | null,
    isAdminVerified = false
  ): Promise<Season2AccessResponse> {
    const localEval = withSeason2AdminTestAccess(
      evaluateSeason2Unlock(localNarrative),
      isAdminVerified
    );
    try {
      const authHeaders = await getAuthHeaders(playerId);
      const firebaseIdToken = isAdminVerified ? await getFirebaseIdToken() : null;
      const res = await fetch(apiUrl(`/api/season2/access/${encodeURIComponent(playerId)}`), {
        method: 'GET',
        headers: {
          ...authHeaders,
          ...(firebaseIdToken
            ? { 'x-darkoria-firebase-id-token': firebaseIdToken }
            : {}),
        },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          allowed?: boolean;
          access?: Season2UnlockEvaluation;
        };
        if (data.access) {
          const adminTestAccess = Boolean(
            (data as { adminTestAccess?: boolean }).adminTestAccess
          );
          return {
            ok: Boolean(data.ok),
            allowed: Boolean(data.allowed && (data.access.unlocked || adminTestAccess)),
            access: withSeason2AdminTestAccess(data.access, adminTestAccess),
            adminTestAccess,
          };
        }
      }
      if (res.status === 403) {
        const data = (await res.json().catch(() => ({}))) as {
          access?: Season2UnlockEvaluation;
          message?: string;
          error?: string;
        };
        return {
          ok: false,
          allowed: false,
          access: data.access ?? localEval,
          message: data.message ?? SEASON2_LOCK_MESSAGE,
          error: data.error ?? 'season1_incomplete',
        };
      }
    } catch {
      // Offline fallback still strictly enforces local evaluation of all 28 stages + Azrak
    }
    return {
      ok: true,
      allowed: localEval.unlocked,
      access: localEval,
      message: localEval.unlocked ? undefined : SEASON2_LOCK_MESSAGE,
      offlineFallback: true,
    };
  }

  public async requestEnterSeason2(
    playerId: string,
    territoryNumber = 6,
    localNarrative?: NarrativeCampaignState | null,
    isAdminVerified = false
  ): Promise<Season2AccessResponse> {
    const localEval = withSeason2AdminTestAccess(
      evaluateSeason2Unlock(localNarrative),
      isAdminVerified
    );
    if (!localEval.unlocked) {
      return {
        ok: false,
        allowed: false,
        access: localEval,
        message: SEASON2_LOCK_MESSAGE,
        error: 'season1_incomplete',
      };
    }

    try {
      await this.hydrateServerProgress(playerId, localNarrative ?? undefined);
      const authHeaders = await getAuthHeaders(playerId);
      const firebaseIdToken = isAdminVerified ? await getFirebaseIdToken() : null;
      const res = await fetch(apiUrl('/api/season2/enter'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
          ...(firebaseIdToken
            ? { 'x-darkoria-firebase-id-token': firebaseIdToken }
            : {}),
        },
        body: JSON.stringify({ playerId, territoryNumber }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        allowed?: boolean;
        access?: Season2UnlockEvaluation;
        territoryNumber?: number;
        message?: string;
        error?: string;
        adminTestAccess?: boolean;
      };
      if (
        res.ok &&
        data.ok &&
        data.allowed &&
        data.access &&
        (data.access.unlocked || data.adminTestAccess)
      ) {
        return {
          ok: true,
          allowed: true,
          access: withSeason2AdminTestAccess(data.access, Boolean(data.adminTestAccess)),
          territoryNumber: data.territoryNumber ?? territoryNumber,
          adminTestAccess: Boolean(data.adminTestAccess),
        };
      }
      if (res.status === 403) {
        return {
          ok: false,
          allowed: false,
          access: data.access ?? localEval,
          message: data.message ?? SEASON2_LOCK_MESSAGE,
          error: data.error ?? 'season1_incomplete',
        };
      }
    } catch {
      // Offline fallback only allows if localEval already proved all 28 stages + Azrak cleared
    }

    return {
      ok: localEval.unlocked,
      allowed: localEval.unlocked,
      access: localEval,
      territoryNumber,
      message: localEval.unlocked ? undefined : SEASON2_LOCK_MESSAGE,
      offlineFallback: true,
      adminTestAccess: Boolean(localEval.adminTestAccess),
    };
  }

  public async claimChapterMilestone(
    playerId: string,
    chapterId: CampaignChapterId,
    localNarrative: NarrativeCampaignState | undefined
  ): Promise<{
    ok: boolean;
    coins: number;
    crystals: number;
    elementalEssence: number;
    ancestralFragments: number;
    serverVerified?: boolean;
    serverBalances?: ServerWalletBalances;
    bag?: Record<string, number>;
    unlockedRecipes?: string[];
  }> {
    const ch = CAMPAIGN_CHAPTER_MAP[chapterId];
    if (!ch || !isChapterCompleted(localNarrative, chapterId)) {
      return { ok: false, coins: 0, crystals: 0, elementalEssence: 0, ancestralFragments: 0 };
    }
    if (localNarrative?.claimedChapterRewards?.includes(chapterId)) {
      return { ok: false, coins: 0, crystals: 0, elementalEssence: 0, ancestralFragments: 0 };
    }

    try {
      await this.hydrateServerProgress(playerId, localNarrative);
      const authHeaders = await getAuthHeaders(playerId);
      const res = await fetch(apiUrl('/api/campaign/chapter/claim'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ playerId, chapterId }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          serverBalances?: ServerWalletBalances;
          bag?: Record<string, number>;
          unlockedRecipes?: string[];
        };
        return {
          ok: true,
          coins: ch.milestoneReward.coins,
          crystals: ch.milestoneReward.crystals,
          elementalEssence: ch.milestoneReward.elementalEssence,
          ancestralFragments: ch.milestoneReward.ancestralFragments,
          serverVerified: true,
          serverBalances: data.serverBalances,
          bag: data.bag,
          unlockedRecipes: data.unlockedRecipes,
        };
      }
      if (res.status >= 400 && res.status < 500) {
        return { ok: false, coins: 0, crystals: 0, elementalEssence: 0, ancestralFragments: 0 };
      }
    } catch {
      // Offline fallback still respects local claim guards
    }

    return {
      ok: true,
      coins: ch.milestoneReward.coins,
      crystals: ch.milestoneReward.crystals,
      elementalEssence: ch.milestoneReward.elementalEssence,
      ancestralFragments: ch.milestoneReward.ancestralFragments,
      serverVerified: false,
    };
  }
}

export const campaignApiService = new CampaignApiService();
