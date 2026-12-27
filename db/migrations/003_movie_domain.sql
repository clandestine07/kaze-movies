-- 003_movie_domain.sql
-- Pivot Kaze from anime to movies: rename the reviews column, then take the
-- agreed fresh start for library data (accounts and sessions are preserved;
-- workspaces reset to an empty movie library with the default taste profile).

ALTER TABLE reviews RENAME COLUMN anime_id TO movie_id;

DROP INDEX IF EXISTS reviews_anime_id_created_at_idx;
CREATE INDEX IF NOT EXISTS reviews_movie_id_created_at_idx
  ON reviews (movie_id, created_at DESC, id DESC);

DELETE FROM reviews;
DELETE FROM email_otps;

UPDATE user_workspaces
SET
  library = '{}'::jsonb,
  custom_lists = '[]'::jsonb,
  taste_profile = '{"favoriteMovieIds":["interstellar","parasite"],"excludedGenres":[],"axes":{"pacing":0.45,"tone":0.65,"scale":0.55,"style":0.58},"maxRuntimeMin":null,"calibratedAt":null}'::jsonb,
  version = version + 1,
  updated_at = now();
