import { apiUrl, isBackendConfigured } from '../config/apiConfig';
import type { DragonId, HeroId, PlayerProfile } from '../types/game';

export const ALL_HERO_IDS: HeroId[] = ['kael', 'lunara', 'morvan', 'ryker', 'theron'];

/**
 * União de heróis desbloqueados: desbloqueio nunca se perde ao mesclar
 * aparelho x nuvem (antes a nuvem antiga sobrescrevia o local e os
 * heróis liberados sumiam).
 */
export function mergeUnlockedHeroes(
  a: readonly HeroId[] | undefined,
  b: readonly HeroId[] | undefined
): HeroId[] {
  const merged = new Set<HeroId>(['kael']);
  for (const id of [...(a ?? []), ...(b ?? [])]) {
    if (ALL_HERO_IDS.includes(id)) merged.add(id);
  }
  return ALL_HERO_IDS.filter((id) => merged.has(id));
}

/** Conta admin verificada no servidor: os 5 heróis sempre liberados. */
export function ensureAllHeroesUnlocked(profile: PlayerProfile): PlayerProfile {
  const unlockedHeroes = mergeUnlockedHeroes(profile.unlockedHeroes, ALL_HERO_IDS);
  if (unlockedHeroes.length === profile.unlockedHeroes.length) return profile;
  return { ...profile, unlockedHeroes };
}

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
    // NÃO confirma aqui: a concessão só é marcada como entregue depois de
    // aplicada ao perfil (claimUnlockGrants). Confirmar antes fazia o
    // desbloqueio sumir se a nuvem antiga sobrescrevesse o perfil logo
    // depois — e a concessão nunca mais voltava.
    return Array.isArray(data.grants) ? data.grants : [];
  } catch {
    return [];
  }
}

/** Confirma ao servidor que as concessões já foram aplicadas ao perfil. */
export async function claimUnlockGrants(
  idToken: string,
  playerId: string,
  grants: UnlockGrant[]
): Promise<void> {
  if (!isBackendConfigured() || grants.length === 0) return;
  await fetch(apiUrl('/api/player/unlock-grants/claim'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ playerId, grantIds: grants.map((g) => g.id) }),
  }).catch(() => undefined);
}
