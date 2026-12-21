import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

let sharedPool: Pool | null = null;
let poolInitError: string | null = null;

export function isPostgresConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && (url.startsWith('postgres://') || url.startsWith('postgresql://')));
}

export function getPostgresPool(): Pool | null {
  if (!isPostgresConfigured()) return null;
  if (sharedPool) return sharedPool;

  try {
    const connectionString = process.env.DATABASE_URL!.trim();
    const disableSsl = process.env.DATABASE_SSL?.trim().toLowerCase() === 'false';
    const isLocalhost =
      connectionString.includes('127.0.0.1') || connectionString.includes('localhost');

    sharedPool = new Pool({
      connectionString,
      max: Math.max(2, Math.min(10, Number(process.env.DATABASE_POOL_MAX) || 5)),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
      ssl: disableSsl || isLocalhost ? false : { rejectUnauthorized: true },
    });

    sharedPool.on('error', (err) => {
      console.error('[postgres] Unexpected idle client error:', err.message);
    });

    poolInitError = null;
    return sharedPool;
  } catch (err) {
    poolInitError = err instanceof Error ? err.message : 'Failed to initialize PostgreSQL pool';
    console.error('[postgres] Pool initialization error:', poolInitError);
    return null;
  }
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const pool = getPostgresPool();
  if (!pool) {
    throw new Error('PostgreSQL is not configured (DATABASE_URL missing).');
  }
  return pool.query<T>(text, params);
}

/**
 * Executes a callback inside an atomic PostgreSQL transaction.
 * Always rolls back on error and releases the client cleanly.
 */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const pool = getPostgresPool();
  if (!pool) {
    throw new Error('PostgreSQL is not configured (DATABASE_URL missing).');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function pingDatabase(): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs?: number;
  error?: string;
}> {
  if (!isPostgresConfigured()) {
    return { configured: false, connected: false };
  }
  const pool = getPostgresPool();
  if (!pool) {
    return { configured: true, connected: false, error: poolInitError ?? 'pool_unavailable' };
  }
  const startedAt = Date.now();
  try {
    await pool.query('SELECT 1');
    return { configured: true, connected: true, latencyMs: Date.now() - startedAt };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : 'db_ping_failed',
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (!sharedPool) return;
  const pool = sharedPool;
  sharedPool = null;
  await pool.end().catch(() => undefined);
}
