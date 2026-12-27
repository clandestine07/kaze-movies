-- 001_initial.sql
-- System of record for Kaze: accounts, hashed sessions, per-user workspace
-- aggregates (JSONB), and community reviews.

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  salt text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Case-insensitive uniqueness enforced by the database, not only app memory.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique
  ON users (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

-- One row per account. The workspace is a small user-owned aggregate, so JSONB
-- gives single-row reads/writes while version provides optimistic concurrency
-- control against lost updates from multiple tabs or devices.
CREATE TABLE IF NOT EXISTS user_workspaces (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  library jsonb NOT NULL DEFAULT '{}'::jsonb,
  custom_lists jsonb NOT NULL DEFAULT '[]'::jsonb,
  taste_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reviews (
  id text PRIMARY KEY,
  anime_id text NOT NULL,
  author_id text REFERENCES users(id) ON DELETE SET NULL,
  author_name text NOT NULL,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 10),
  body text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 1200),
  contains_spoilers boolean NOT NULL DEFAULT false,
  helpful_count integer NOT NULL DEFAULT 0 CHECK (helpful_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reviews_anime_id_created_at_idx
  ON reviews (anime_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS reviews_author_id_idx ON reviews (author_id);
