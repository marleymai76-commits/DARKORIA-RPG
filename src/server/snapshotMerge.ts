import fs from 'node:fs';

/**
 * Mescla de snapshots por idade (A1 da revisão do PR #121).
 *
 * Problema: no boot, o JSON local (velho) era aplicado antes do Postgres
 * (novo) e o estado dos controladores vindo do Postgres era DESCARTADO se
 * já houvesse um pendente local — conquista regredia e o próximo persist
 * gravava a regressão por cima do banco.
 *
 * Regra daqui em diante:
 * - Cada snapshot carrega `savedAt`; cada controlador guarda o `savedAt`
 *   do próprio estado (arquivo legado sem o campo usa o mtime do arquivo).
 * - Restaurações são aplicadas da mais velha para a mais nova.
 * - O lado mais novo vence nos campos mutáveis (config, cooldown, status,
 *   ban/unban); conquista é sempre UNIÃO (skin, recibo, claim, token
 *   anti-replay nunca somem porque o outro lado é mais velho).
 * - Ausência só é tombstone (unban, reset de credencial) quando vem do
 *   lado mais novo; snapshot velho nunca ressuscita o que foi removido.
 */

export interface SnapshotRestoreMeta {
  /** savedAt do snapshot de onde o estado veio (topo do snapshot). */
  savedAt?: number;
}

export function snapshotSavedAt(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 0;
  const value = (raw as { savedAt?: unknown }).savedAt;
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

/** Idade do estado que está sendo restaurado: meta do boot ou o próprio. */
export function resolveIncomingSavedAt(
  raw: unknown,
  meta?: SnapshotRestoreMeta
): number {
  if (
    meta &&
    typeof meta.savedAt === 'number' &&
    Number.isFinite(meta.savedAt) &&
    meta.savedAt > 0
  ) {
    return meta.savedAt;
  }
  return snapshotSavedAt(raw);
}

/**
 * O estado que chega é o mais novo (vence nos campos mutáveis e a ausência
 * dele vale como remoção)? Sem idade conhecida dos dois lados, só é
 * autoritativo se o local está vazio — restaurar um snapshot legado sem
 * savedAt por cima de estado vivo nunca apaga nada.
 */
export function isIncomingAuthoritative(
  incomingSavedAt: number,
  localSavedAt: number,
  localHasData: boolean
): boolean {
  if (incomingSavedAt > localSavedAt) return true;
  if (incomingSavedAt === localSavedAt && incomingSavedAt > 0) return true;
  return incomingSavedAt === 0 && localSavedAt === 0 && !localHasData;
}

/** Idade de um arquivo de estado legado: campo embutido ou mtime. */
export function stateFileSavedAt(filePath: string | null, embedded: unknown): number {
  const fromField = snapshotSavedAt({ savedAt: embedded });
  if (fromField > 0) return fromField;
  if (!filePath) return 0;
  try {
    return Math.floor(fs.statSync(filePath).mtimeMs);
  } catch {
    return 0;
  }
}

export function unionStrings(
  a: readonly string[] | undefined,
  b: readonly string[] | undefined
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of [a, b]) {
    if (!Array.isArray(list)) continue;
    for (const value of list) {
      if (typeof value === 'string' && !seen.has(value)) {
        seen.add(value);
        out.push(value);
      }
    }
  }
  return out;
}

export interface MergeByIdOptions<T> {
  cap: number;
  keyOf: (entry: T) => string;
  /** Instante do registro (timestamp/updatedAt); ordena do mais novo p/ o mais velho. */
  timeOf: (entry: T) => number;
  /**
   * Peso de estado final (ex.: REFUNDED > PURCHASED). Em empate de tempo,
   * o maior peso vence: status final nunca volta para trás.
   */
  rankOf?: (entry: T) => number;
}

/**
 * União por id mantendo os MAIS NOVOS dentro do teto. Antes, a mescla
 * colocava o local primeiro e cortava com slice(0, cap) (ou slice(-cap)
 * numa lista newest-first), descartando justamente os registros novos
 * que chegavam do Postgres.
 */
export function mergeEntriesById<T>(
  local: readonly T[],
  incoming: readonly T[],
  options: MergeByIdOptions<T>
): T[] {
  const byId = new Map<string, T>();
  const consider = (entry: T) => {
    if (!entry || typeof entry !== 'object') return;
    const id = options.keyOf(entry);
    if (!id) return;
    const existing = byId.get(id);
    if (!existing) {
      byId.set(id, entry);
      return;
    }
    const timeDiff = options.timeOf(entry) - options.timeOf(existing);
    if (timeDiff > 0) {
      byId.set(id, entry);
      return;
    }
    if (timeDiff === 0 && options.rankOf) {
      if (options.rankOf(entry) > options.rankOf(existing)) {
        byId.set(id, entry);
      }
    }
  };
  for (const entry of local) consider(entry);
  for (const entry of incoming) consider(entry);
  return Array.from(byId.values())
    .sort((a, b) => options.timeOf(b) - options.timeOf(a))
    .slice(0, options.cap);
}

export interface PendingControllerEntry {
  state: unknown;
  savedAt: number;
}

/**
 * Fila de estados de controlador coletados no boot (JSON local + Postgres)
 * antes de os controladores existirem. Guarda TODOS os lados com a idade
 * de cada um; na hora de registrar o controlador, aplica do mais velho
 * para o mais novo — o Postgres novo nunca mais é descartado porque um
 * JSON local velho chegou primeiro.
 */
export class ControllerSnapshotQueue {
  private entries = new Map<string, PendingControllerEntry[]>();

  add(key: string, state: unknown, savedAt: number): void {
    if (state === undefined || state === null) return;
    const list = this.entries.get(key) ?? [];
    list.push({ state, savedAt: savedAt > 0 ? savedAt : snapshotSavedAt(state) });
    list.sort((a, b) => a.savedAt - b.savedAt);
    this.entries.set(key, list);
  }

  /** Entradas do mais velho para o mais novo; esvazia a chave. */
  drain(key: string): PendingControllerEntry[] {
    const list = this.entries.get(key) ?? [];
    this.entries.delete(key);
    return [...list].sort((a, b) => a.savedAt - b.savedAt);
  }

  has(key: string): boolean {
    return (this.entries.get(key)?.length ?? 0) > 0;
  }

  /**
   * Para serializar antes de algum controlador registrar (não deveria
   * acontecer no boot normal): fica o estado mais novo de cada chave,
   * nunca o velho por cima do novo.
   */
  newestByKey(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, list] of this.entries.entries()) {
      if (list.length > 0) out[key] = list[list.length - 1].state;
    }
    return out;
  }
}

/**
 * Como aplicar um snapshot inteiro dado o que já foi aplicado no boot:
 * - 'authoritative': é o mais novo; os ledgers principais vêm dele
 *   (uniões de conquista/idempotência/credencial acontecem à parte).
 * - 'older': é mais velho que o já aplicado; só preenche o que falta e
 *   une conquista — nunca substitui saldo/progresso mais novo.
 */
export function planSnapshotApply(
  appliedSavedAt: number,
  incomingSavedAt: number
): 'authoritative' | 'older' {
  if (appliedSavedAt === 0) return 'authoritative';
  return incomingSavedAt >= appliedSavedAt ? 'authoritative' : 'older';
}

/**
 * Vínculo de identidade (playerId -> 'fb:<uid>' | 'guest'): conta Google
 * nunca rebaixa para convidado por causa de snapshot velho; conflito
 * entre dois vínculos Google só o lado mais novo resolve.
 */
export function mergeIdentityBinding(
  existing: string | undefined,
  incoming: string,
  incomingAuthoritative: boolean
): string {
  if (!existing) return incoming;
  if (existing === incoming) return existing;
  const existingIsFb = existing.startsWith('fb:');
  const incomingIsFb = incoming.startsWith('fb:');
  if (existingIsFb && !incomingIsFb) return existing;
  if (!existingIsFb && incomingIsFb) return incoming;
  return incomingAuthoritative ? incoming : existing;
}

/**
 * União de concessões do admin (desbloqueio de herói/dragão) por id:
 * concessão pendente nunca some na mescla, e claimedAt de qualquer lado
 * marca como resgatada (não paga duas vezes).
 */
export function mergeUnlockGrantLists(
  existing: readonly unknown[],
  incoming: unknown
): unknown[] {
  const byId = new Map<string, Record<string, unknown>>();
  const consider = (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const grant = raw as Record<string, unknown>;
    if (typeof grant.id !== 'string' || !grant.id) return;
    const prev = byId.get(grant.id);
    if (!prev) {
      byId.set(grant.id, { ...grant });
      return;
    }
    if (!prev.claimedAt && typeof grant.claimedAt === 'string') {
      prev.claimedAt = grant.claimedAt;
    }
  };
  for (const grant of existing) consider(grant);
  if (Array.isArray(incoming)) {
    for (const grant of incoming) consider(grant);
  }
  return Array.from(byId.values());
}
