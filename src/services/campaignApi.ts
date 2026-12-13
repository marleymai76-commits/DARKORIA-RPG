import {
  CAMPAIGN_CHAPTER_MAP,
  CAMPAIGN_DIFFICULTY_MAP,
  CAMPAIGN_STAGE_MAP,
  CAMPAIGN_STAGE_ORDER,
  isChapterCompleted,
  isStageUnlocked,
} from '../data/campaign';
import {
  CampaignChapterId,
  CampaignDifficulty,
  DragonId,
  NarrativeCampaignState,
} from '../types/game';
import { getAuthHeaders } from './clientAuth';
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
  unlockedNextStageId?: string | null;
  narrative?: NarrativeCampaignState;
  serverBalances?: ServerWalletBalances;
  bag?: Record<string, number>;
  unlockedRecipes?: string[];
  offlineFallback?: boolean;
  error?: string;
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
      const res = await fetch('/api/campaign/hydrate', {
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
      const res = await fetch('/api/campaign/stage/start', {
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
        const res = await fetch('/api/campaign/stage/complete', {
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
      unlockedNextStageId,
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
      const res = await fetch('/api/campaign/chapter/claim', {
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
