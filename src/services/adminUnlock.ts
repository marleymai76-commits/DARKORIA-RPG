import { apiUrl, isBackendConfigured } from '../config/apiConfig';
import type { DragonId, HeroId, PlayerProfile } from '../types/game';

export interface UnlockGrant {
  id: string;
  playerId: string;
  heroId?: HeroId;
  dragonId?: DragonId;
}

/** Aplica concessões de desbloqueio feitas pelo admin ao perfil. */
export function applyUnlockGrants(
  profile: PlayerProfile,
  grants: UnlockGrant[]
): PlayerProfile {
  if (grants.length === 0) return profile;
  let next = profile;
  for (const grant of grants) {
    if (grant.heroId && !next.unlockedHeroes.includes(grant.heroId)) {
      next = { ...next, unlockedHeroes: [...next.unlockedHeroes, grant.heroId] };
    }
    if (grant.dragonId) {
      const current = next.campaign.dragons[grant.dragonId];
      if (current && !current.unlocked) {
        next = {
          ...next,
          campaign: {
            ...next.campaign,
            dragons: {
              ...next.campaign.dragons,
              [grant.dragonId]: {
                ...current,
                unlocked: true,
                level: Math.max(1, current.level),
                hatchedAt: current.hatchedAt ?? Date.now(),
              },
            },
            eggs: {
              ...next.campaign.eggs,
              [grant.dragonId]: {
                ...next.campaign.eggs[grant.dragonId],
                status: 'hatched' as const,
              },
            },
          },
        };
      }
    }
  }
  return next;
}

/** Busca e confirma concessões do admin para este jogador. */
export async function fetchUnlockGrants(
  idToken: string,
  playerId: string
): Promise<UnlockGrant[]> {
  if (!isBackendConfigured()) return [];
  try {
    const res = await fetch(
      apiUrl(`/api/player/unlock-grants?playerId=${encodeURIComponent(playerId)}`),
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { grants?: UnlockGrant[] };
    const grants = Array.isArray(data.grants) ? data.grants : [];
    if (grants.length > 0) {
      await fetch(apiUrl('/api/player/unlock-grants/claim'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ playerId, grantIds: grants.map((g) => g.id) }),
      }).catch(() => undefined);
    }
    return grants;
  } catch {
    return [];
  }
}
