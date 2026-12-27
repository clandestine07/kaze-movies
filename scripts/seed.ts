import 'dotenv/config';
import { closePool, getPool } from '../server/db.ts';
import { seedReviews } from '../server/seed.ts';

async function main(): Promise<void> {
  const pool = getPool();
  try {
    const inserted = await seedReviews(pool);
    console.log(
      inserted === 0
        ? '[kaze-seed] Seed reviews already present; nothing to insert.'
        : `[kaze-seed] Inserted ${inserted} seed review(s).`,
    );
  } finally {
    await closePool();
  }
}

main().catch((err) => {
  console.error('[kaze-seed]', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
