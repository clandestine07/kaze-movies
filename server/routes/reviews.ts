import crypto from 'node:crypto';
import express from 'express';
import { LIBRARY_CONFIG, REVIEW_CONFIG } from '../../src/config/app.config.ts';
import type { Review, UserAccount } from '../../src/types/movie.ts';
import { sanitizeTextInput, validateReviewPayload } from '../../src/utils/validation.ts';
import { RATE_LIMIT_CONFIG } from '../config.ts';
import { getPool } from '../db.ts';
import { asyncHandler, createRateLimiter } from '../http.ts';

interface ReviewRow {
  id: string;
  movie_id: string;
  author_id: string | null;
  author_name: string;
  rating: number;
  body: string;
  contains_spoilers: boolean;
  helpful_count: number;
  created_at: Date | string;
}

function mapReviewRow(row: ReviewRow): Review {
  return {
    id: row.id,
    movieId: row.movie_id,
    authorName: row.author_name,
    rating: row.rating,
    body: row.body,
    containsSpoilers: row.contains_spoilers,
    helpfulCount: row.helpful_count,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function createReviewsRouter() {
  const router = express.Router();
  // Reviews get their own bucket so posting a review never consumes login quota.
  const reviewLimiter = createRateLimiter(
    RATE_LIMIT_CONFIG.review.maxRequests,
    RATE_LIMIT_CONFIG.review.windowMs,
  );

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const movieId = sanitizeTextInput(String(req.query.movieId ?? ''), LIBRARY_CONFIG.idMaxLength);
      const result = movieId
        ? await getPool().query<ReviewRow>(
            `
              SELECT id, movie_id, author_id, author_name, rating, body,
                     contains_spoilers, helpful_count, created_at
              FROM reviews
              WHERE movie_id = $1
              ORDER BY created_at DESC, id DESC
              LIMIT $2
            `,
            [movieId, REVIEW_CONFIG.listLimit],
          )
        : await getPool().query<ReviewRow>(
            `
              SELECT id, movie_id, author_id, author_name, rating, body,
                     contains_spoilers, helpful_count, created_at
              FROM reviews
              ORDER BY created_at DESC, id DESC
              LIMIT $1
            `,
            [REVIEW_CONFIG.listLimit],
          );
      res.json({ reviews: result.rows.map(mapReviewRow) });
    }),
  );

  router.post(
    '/',
    reviewLimiter,
    asyncHandler(async (req, res) => {
      // Author identity always comes from the authenticated session, never the body.
      const user = res.locals.user as UserAccount;
      const movieId = sanitizeTextInput(String(req.body?.movieId ?? ''), LIBRARY_CONFIG.idMaxLength);
      if (!movieId) {
        res.status(400).json({ error: 'Missing movie identifier.' });
        return;
      }
      const check = validateReviewPayload({
        rating: Number(req.body?.rating),
        body: String(req.body?.body ?? ''),
      });
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }

      const inserted = await getPool().query<ReviewRow>(
        `
          INSERT INTO reviews (
            id, movie_id, author_id, author_name, rating, body,
            contains_spoilers, helpful_count
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, 0)
          RETURNING id, movie_id, author_id, author_name, rating, body,
                    contains_spoilers, helpful_count, created_at
        `,
        [
          `rev_${crypto.randomUUID()}`,
          movieId,
          user.id,
          user.name,
          check.rating,
          check.body,
          Boolean(req.body?.containsSpoilers),
        ],
      );

      res.status(201).json({ review: mapReviewRow(inserted.rows[0]) });
    }),
  );

  return router;
}
