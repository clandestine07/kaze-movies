import type { Pool } from 'pg';
import { SEEDED_REVIEWS } from '../src/data/catalog.ts';

/**
 * Idempotently inserts the editorial seed reviews. Seeded reviews have no
 * author_id because they are not owned by a registered account; user-authored
 * reviews always receive author_id + author_name from the session.
 */
export async function seedReviews(pool: Pool): Promise<number> {
  let inserted = 0;

  for (const review of SEEDED_REVIEWS) {
    const result = await pool.query(
      `
        INSERT INTO reviews (
          id, movie_id, author_id, author_name, rating, body,
          contains_spoilers, helpful_count, created_at
        )
        VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO NOTHING
      `,
      [
        review.id,
        review.movieId,
        review.authorName,
        review.rating,
        review.body,
        review.containsSpoilers,
        review.helpfulCount,
        review.createdAt,
      ],
    );
    inserted += result.rowCount ?? 0;
  }

  return inserted;
}
