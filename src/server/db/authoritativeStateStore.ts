import { getPostgresPool, isPostgresConfigured, withTransaction } from './pool.ts';

/**
 * Persistência autoritativa mínima em PostgreSQL (Neon/Supabase, plano grátis).
 *
 * Como funciona:
 * - Sem `DATABASE_URL`: tudo aqui é no-op e o servidor segue no modo atual
 *   (estado em memória + JSON em `.data/`, efêmero no Render grátis).
 * - Com `DATABASE_URL`: na inicialização rodam migrações idempotentes
 *   (`CREATE TABLE IF NOT EXISTS` + registro em `schema_migrations`) e o
 *   estado autoritativo passa a viver no Postgres:
 *     1. `darkoria_state_snapshot` — snapshot completo do estado do servidor
 *        (saldo/inventário/loja, resgates de missões/conquistas/passe,
 *        evolução de dragões/heróis, campanha, ovos, vínculos de identidade
 *        e chaves de idempotência). É a fonte da verdade na reinicialização.
 *     2. `darkoria_player_wallets` — espelho normalizado por jogador
 *        (saldo + mochila + estoque diário da loja), para consulta/auditoria
 *        e para a futura migração relacional completa (schema 001).
 *     3. `darkoria_idempotency_keys` — chaves já usadas (anti-duplo-resgate /
 *        anti-dupla-compra), com PK que rejeita repetição mesmo entre
 *        reinícios do servidor.
 * - A validação de preço/saldo continua nas rotas do `server.ts`: o cliente
 *   nunca informa preço; o servidor lê o catálogo, confere saldo/estoque e
 *   só então debita. Este módulo só garante que o resultado sobrevive.
 *
 * Escala assumida: 1 instância do servidor (Render grátis). O snapshot é
 * gravado de forma serializada (fila interna, sempre a versão mais nova);
 * rodar 2+ instâncias ao mesmo tempo exigiria trava/lock entre processos.
 */

export const AUTHORITATIVE_STATE_MIGRATION_VERSION = '002_authoritative_state';

export const AUTHORITATIVE_STATE_MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(64) PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS darkoria_state_snapshot (
  id         VARCHAR(32) PRIMARY KEY CHECK (id = 'main'),
  state      JSONB NOT NULL,
  revision   BIGINT NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS darkoria_player_wallets (
  player_id             VARCHAR(128) PRIMARY KEY,
  coins                 BIGINT NOT NULL DEFAULT 0 CHECK (coins >= 0),
  crystals              BIGINT NOT NULL DEFAULT 0 CHECK (crystals >= 0),
  essences              BIGINT NOT NULL DEFAULT 0 CHECK (essences >= 0),
  fragments             BIGINT NOT NULL DEFAULT 0 CHECK (fragments >= 0),
  bag                   JSONB NOT NULL DEFAULT '{}'::jsonb,
  unlocked_recipes      JSONB NOT NULL DEFAULT '[]'::jsonb,
  daily_stock_date      VARCHAR(10) NOT NULL DEFAULT '',
  daily_stock_purchased JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_daily_reward_date VARCHAR(10) NULL,
  daily_reward_streak   INTEGER NOT NULL DEFAULT 0 CHECK (daily_reward_streak >= 0),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS darkoria_idempotency_keys (
  key_id     VARCHAR(160) PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_darkoria_idempotency_created
  ON darkoria_idempotency_keys (created_at);
`;

export interface WalletMirrorRow {
  playerId: string;
  coins: number;
  crystals: number;
  essences: number;
  fragments: number;
  bag: Record<string, number>;
  unlockedRecipes: string[];
  dailyStockDate: string;
  dailyStockPurchased: Record<string, number>;
  lastDailyRewardDate: string | null;
  dailyRewardStreak: number;
}

export interface DatabasePersistenceStatus {
  configured: boolean;
  migrated: boolean;
  migrationError: string | null;
  /** Erro ao LER o snapshot no boot: gravar por cima apagaria conquistas. */
  loadError: string | null;
  lastSavedAt: number | null;
  lastSaveError: string | null;
  revision: number | null;
}

const status: DatabasePersistenceStatus = {
  configured: false,
  migrated: false,
  migrationError: null,
  loadError: null,
  lastSavedAt: null,
  lastSaveError: null,
  revision: null,
};

export function getDatabasePersistenceStatus(): DatabasePersistenceStatus {
  return { ...status, configured: isPostgresConfigured() };
}

function toNonNegativeInt(value: unknown): number {
  const n = Math.floor(Number(value) || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toCountRecord(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const qty = toNonNegativeInt(v);
    if (qty > 0) out[k] = qty;
  }
  return out;
}

/**
 * Extrai as linhas do espelho de carteiras a partir do snapshot do servidor
 * (`serializeServerStateSnapshot`). Função pura — testável sem banco.
 */
export function extractWalletMirrorRows(snapshot: unknown): WalletMirrorRow[] {
  if (!snapshot || typeof snapshot !== 'object') return [];
  const ledger = (snapshot as { economyLedger?: unknown }).economyLedger;
  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger)) return [];

  const rows: WalletMirrorRow[] = [];
  for (const [playerId, raw] of Object.entries(ledger as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue;
    const w = raw as Record<string, unknown>;
    rows.push({
      playerId,
      coins: toNonNegativeInt(w.coins),
      crystals: toNonNegativeInt(w.crystals),
      essences: toNonNegativeInt(w.essences),
      fragments: toNonNegativeInt(w.fragments),
      bag: toCountRecord(w.bag),
      unlockedRecipes: Array.isArray(w.unlockedRecipes)
        ? w.unlockedRecipes.filter((r): r is string => typeof r === 'string')
        : [],
      dailyStockDate: typeof w.dailyStockDate === 'string' ? w.dailyStockDate : '',
      dailyStockPurchased: toCountRecord(w.dailyStockPurchased),
      lastDailyRewardDate:
        typeof w.lastDailyRewardDate === 'string' ? w.lastDailyRewardDate : null,
      dailyRewardStreak: toNonNegativeInt(w.dailyRewardStreak),
    });
  }
  return rows;
}

export function extractIdempotencyKeys(snapshot: unknown): string[] {
  if (!snapshot || typeof snapshot !== 'object') return [];
  const keys = (snapshot as { idempotencyKeys?: unknown }).idempotencyKeys;
  if (!Array.isArray(keys)) return [];
  return keys.filter(
    (k): k is string => typeof k === 'string' && k.length >= 6 && k.length <= 160
  );
}

/**
 * Roda as migrações idempotentes. Sem `DATABASE_URL`, é no-op (fallback JSON).
 * Nunca lança: em caso de erro, registra no status e o servidor continua no
 * fallback — o `/healthz` expõe o problema (503) para o deploy não passar
 * despercebido.
 */
export async function runDatabaseMigrations(): Promise<DatabasePersistenceStatus> {
  status.configured = isPostgresConfigured();
  if (!status.configured) return getDatabasePersistenceStatus();

  const pool = getPostgresPool();
  if (!pool) {
    status.migrationError = 'pool_unavailable';
    return getDatabasePersistenceStatus();
  }

  try {
    await pool.query(AUTHORITATIVE_STATE_MIGRATION_SQL);
    await pool.query(
      `INSERT INTO schema_migrations (version) VALUES ($1)
       ON CONFLICT (version) DO NOTHING`,
      [AUTHORITATIVE_STATE_MIGRATION_VERSION]
    );
    status.migrated = true;
    status.migrationError = null;
    console.log('[postgres] Migrações aplicadas (idempotentes):', AUTHORITATIVE_STATE_MIGRATION_VERSION);
  } catch (err) {
    status.migrated = false;
    status.migrationError = err instanceof Error ? err.message : 'migration_failed';
    console.error('[postgres] Falha nas migrações; seguindo no fallback JSON:', status.migrationError);
  }
  return getDatabasePersistenceStatus();
}

export type LoadAuthoritativeStateResult =
  | { kind: 'loaded'; state: Record<string, unknown> }
  | { kind: 'empty' }
  | { kind: 'error'; message: string };

/**
 * Lê o snapshot autoritativo distinguindo banco VAZIO de ERRO de leitura
 * (auditoria beta 2026-12-29, crítico C1): tratar erro como vazio fazia o
 * boot gravar o estado local (efêmero) por cima do Postgres e apagar
 * saldos/dragões/campanha de todo mundo. Em erro: nada é gravado no banco
 * (scheduleAuthoritativeStateSave fica bloqueado) e o /healthz responde 503.
 */
export async function loadAuthoritativeStateResult(): Promise<LoadAuthoritativeStateResult> {
  if (!isPostgresConfigured() || !status.migrated) return { kind: 'empty' };
  const pool = getPostgresPool();
  if (!pool) {
    status.loadError = 'pool_unavailable';
    return { kind: 'error', message: 'pool_unavailable' };
  }
  try {
    const result = await pool.query<{ state: unknown; revision: string }>(
      `SELECT state, revision FROM darkoria_state_snapshot WHERE id = 'main'`
    );
    const row = result.rows[0];
    status.loadError = null;
    if (!row) return { kind: 'empty' };
    if (!row.state || typeof row.state !== 'object') {
      status.loadError = 'snapshot_invalido';
      return { kind: 'error', message: 'snapshot_invalido' };
    }
    status.revision = Number(row.revision) || null;
    return { kind: 'loaded', state: row.state as Record<string, unknown> };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'load_failed';
    status.loadError = message;
    console.error('[postgres] Falha ao ler snapshot; NÃO gravar por cima:', message);
    return { kind: 'error', message };
  }
}

/** Compatibilidade: estado ou null (vazio/erro). Prefira o Result no boot. */
export async function loadAuthoritativeState(): Promise<Record<string, unknown> | null> {
  const result = await loadAuthoritativeStateResult();
  return result.kind === 'loaded' ? result.state : null;
}

async function saveSnapshotNow(snapshot: Record<string, unknown>): Promise<void> {
  const wallets = extractWalletMirrorRows(snapshot);
  const idempotencyKeys = extractIdempotencyKeys(snapshot);

  const revision = await withTransaction(async (client) => {
    const upsert = await client.query<{ revision: string }>(
      `INSERT INTO darkoria_state_snapshot (id, state, revision, updated_at)
       VALUES ('main', $1::jsonb, 1, NOW())
       ON CONFLICT (id) DO UPDATE
         SET state = EXCLUDED.state,
             revision = darkoria_state_snapshot.revision + 1,
             updated_at = NOW()
       RETURNING revision`,
      [JSON.stringify(snapshot)]
    );

    // Espelho de carteiras: sincroniza o conjunto completo do snapshot.
    if (wallets.length === 0) {
      await client.query('DELETE FROM darkoria_player_wallets');
    } else {
      await client.query('DELETE FROM darkoria_player_wallets WHERE player_id <> ALL($1::text[])', [
        wallets.map((w) => w.playerId),
      ]);
      for (const w of wallets) {
        await client.query(
          `INSERT INTO darkoria_player_wallets (
             player_id, coins, crystals, essences, fragments, bag, unlocked_recipes,
             daily_stock_date, daily_stock_purchased, last_daily_reward_date,
             daily_reward_streak, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9::jsonb,$10,$11,NOW())
           ON CONFLICT (player_id) DO UPDATE SET
             coins = EXCLUDED.coins,
             crystals = EXCLUDED.crystals,
             essences = EXCLUDED.essences,
             fragments = EXCLUDED.fragments,
             bag = EXCLUDED.bag,
             unlocked_recipes = EXCLUDED.unlocked_recipes,
             daily_stock_date = EXCLUDED.daily_stock_date,
             daily_stock_purchased = EXCLUDED.daily_stock_purchased,
             last_daily_reward_date = EXCLUDED.last_daily_reward_date,
             daily_reward_streak = EXCLUDED.daily_reward_streak,
             updated_at = NOW()`,
          [
            w.playerId,
            w.coins,
            w.crystals,
            w.essences,
            w.fragments,
            JSON.stringify(w.bag),
            JSON.stringify(w.unlockedRecipes),
            w.dailyStockDate,
            JSON.stringify(w.dailyStockPurchased),
            w.lastDailyRewardDate,
            w.dailyRewardStreak,
          ]
        );
      }
    }

    // Anti-duplo-resgate/compra: PK rejeita chave repetida entre reinícios.
    // Inserção em lote (unnest) para não virar milhares de queries por save.
    if (idempotencyKeys.length > 0) {
      await client.query(
        `INSERT INTO darkoria_idempotency_keys (key_id)
         SELECT unnest($1::text[])
         ON CONFLICT (key_id) DO NOTHING`,
        [idempotencyKeys]
      );
    }

    return Number(upsert.rows[0]?.revision) || null;
  });

  status.revision = revision;
  status.lastSavedAt = Date.now();
  status.lastSaveError = null;
}

let saveInFlight: Promise<void> | null = null;
let pendingSnapshot: Record<string, unknown> | null = null;

/**
 * Agenda a gravação do snapshot no Postgres, serializada e coalescida:
 * se já houver uma gravação em andamento, só a versão mais nova é gravada
 * em seguida. Sem banco/migração, é no-op. Nunca lança.
 */
export function scheduleAuthoritativeStateSave(snapshot: Record<string, unknown>): void {
  // Boot com erro de leitura: gravar apagaria o estado real do banco (C1).
  if (!isPostgresConfigured() || !status.migrated || status.loadError) return;
  pendingSnapshot = snapshot;
  if (saveInFlight) return;

  saveInFlight = (async () => {
    while (pendingSnapshot) {
      const next = pendingSnapshot;
      pendingSnapshot = null;
      try {
        await saveSnapshotNow(next);
      } catch (err) {
        status.lastSaveError = err instanceof Error ? err.message : 'save_failed';
        console.error('[postgres] Falha ao gravar estado autoritativo:', status.lastSaveError);
      }
    }
  })().finally(() => {
    saveInFlight = null;
  });
}

/** Aguarda a gravação pendente terminar (shutdown gracioso). Nunca lança. */
export async function flushAuthoritativeStateSave(): Promise<void> {
  if (saveInFlight) {
    await saveInFlight.catch(() => undefined);
  }
}
