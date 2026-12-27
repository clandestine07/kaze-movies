import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';

const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'db',
  'migrations',
);

// Signed 32-bit key used with pg_advisory_lock. Any number works as long as all
// Kaze migration runners use the same value.
const MIGRATION_LOCK_KEY = 728193461;

export interface MigrationResult {
  applied: string[];
  alreadyApplied: string[];
}

/**
 * Applies every pending db/migrations/*.sql file in lexical order.
 *
 * - A session-level advisory lock serializes concurrent deploy jobs.
 * - schema_migrations records each file exactly once.
 * - Each migration runs in its own transaction, so a failed file rolls back
 *   completely while earlier files stay applied.
 */
export async function runMigrations(pool: Pool): Promise<MigrationResult> {
  const client = await pool.connect();
  const result: MigrationResult = { applied: [], alreadyApplied: [] };

  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((name) => /^\d+.*\.sql$/.test(name))
      .sort((a, b) => a.localeCompare(b));

    const existing = await client.query<{ id: string }>('SELECT id FROM schema_migrations');
    const appliedIds = new Set(existing.rows.map((row) => row.id));

    for (const file of files) {
      if (appliedIds.has(file)) {
        result.alreadyApplied.push(file);
        continue;
      }

      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Preserve the migration failure.
        }
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Migration ${file} failed: ${message}`);
      }
      result.applied.push(file);
    }

    return result;
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    } catch {
      // The lock is released automatically when the session closes.
    }
    client.release();
  }
}
