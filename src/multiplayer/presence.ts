/**
 * Presença online sem duplicar a mesma conta.
 *
 * O mesmo jogador pode ter mais de uma conexão aberta ao mesmo tempo
 * (duas abas, dois aparelhos ou uma sessão antiga/zumbi que ainda não
 * caiu). Para a lista e para o contador, vale uma entrada só por conta
 * (playerId): a mais recente.
 */
export interface PresenceEntryLike {
  playerId: string;
  clientId?: string;
  lastSeenAt?: number;
  authenticatedAt?: number;
}

function presenceRecency(entry: PresenceEntryLike): number {
  const lastSeen = typeof entry.lastSeenAt === 'number' ? entry.lastSeenAt : 0;
  const authenticated =
    typeof entry.authenticatedAt === 'number' ? entry.authenticatedAt : 0;
  return Math.max(lastSeen, authenticated);
}

export function dedupePresenceByPlayer<T extends PresenceEntryLike>(
  entries: readonly T[]
): T[] {
  const byPlayer = new Map<string, T>();
  for (const entry of entries) {
    const key = (entry.playerId || entry.clientId || '').trim();
    if (!key) continue;
    const current = byPlayer.get(key);
    // Em empate, a entrada que chegou depois é a sessão mais nova.
    if (!current || presenceRecency(entry) >= presenceRecency(current)) {
      byPlayer.set(key, entry);
    }
  }
  return Array.from(byPlayer.values());
}

/**
 * Ajusta o contador vindo do servidor quando a lista recebida tinha
 * duplicados removidos no cliente, sem perder o total real quando a
 * lista vem cortada (ex.: só os 60 primeiros jogadores).
 */
export function dedupedOnlineCount(
  serverCount: number,
  rawListCount: number,
  dedupedListCount: number
): number {
  const duplicatesRemoved = Math.max(0, rawListCount - dedupedListCount);
  return Math.max(dedupedListCount, serverCount - duplicatesRemoved);
}
