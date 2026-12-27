-- 002_email_otps.sql
-- One-time email verification codes for registration. Only an HMAC of the
-- 6-digit code is stored (never the plaintext); rows are single-use and
-- expire quickly.

CREATE TABLE IF NOT EXISTS email_otps (
  id text PRIMARY KEY,
  email text NOT NULL,
  purpose text NOT NULL DEFAULT 'register' CHECK (purpose = 'register'),
  code_hmac text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_otps_email_created_idx
  ON email_otps (lower(email), created_at DESC);

CREATE INDEX IF NOT EXISTS email_otps_expires_at_idx
  ON email_otps (expires_at);
