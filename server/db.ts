import 'dotenv/config';
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import {
  DATABASE_POOL_CONFIG,
  getDatabasePoolMax,
  getDatabaseSsl,
  getDatabaseUrl,
} from './config.ts';

let pool: Pool | null = null;

/**
 * Lazily creates the single pg Pool for this process. Every request reuses the
 * pool so PostgreSQL connections are bounded by PG_POOL_MAX and never opened
 * per request.
 */
export function getPool(): Pool {
  if (pool) return pool;

  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not set. Copy .env.example to .env and point it at your PostgreSQL database.',
    );
  }

  pool = new Pool({
    connectionString,
    max: getDatabasePoolMax(),
    idleTimeoutMillis: DATABASE_POOL_CONFIG.idleTimeoutMs,
    connectionTimeoutMillis: DATABASE_POOL_CONFIG.connectionTimeoutMs,
    application_name: DATABASE_POOL_CONFIG.applicationName,
    ssl: getDatabaseSsl(),
  });

  // Idle clients can be terminated by the database/proxy. Log without crashing
  // the process; the pool will create a fresh client on the next checkout.
  pool.on('error', (err) => {
    console.error('[kaze-db] idle client error:', err.message);
  });

  return pool;
}

export function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/**
 * Runs work inside a single PostgreSQL transaction and guarantees the client is
 * released. Any thrown error triggers ROLLBACK and is re-thrown to the caller.
 */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original failure; the pool discards broken clients.
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDatabaseConnection(): Promise<void> {
  await getPool().query('SELECT 1');
}

export async function closePool(): Promise<void> {
  if (!pool) return;
  const current = pool;
  pool = null;
  await current.end();
}
