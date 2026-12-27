import 'dotenv/config';
import { closePool, getPool } from '../server/db.ts';
import { runMigrations } from '../server/migrate.ts';

async function main(): Promise<void> {
  const pool = getPool();
  try {
    const result = await runMigrations(pool);
    if (result.applied.length === 0) {
      console.log('[kaze-migrate] Database is up to date.');
    } else {
      console.log(`[kaze-migrate] Applied ${result.applied.length} migration(s):`);
      for (const file of result.applied) console.log(`  - ${file}`);
    }
  } finally {
    await closePool();
  }
}

main().catch((err) => {
  console.error('[kaze-migrate]', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
