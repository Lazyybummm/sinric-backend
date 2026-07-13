-- ============================================================
-- Migration: 001_oauth_tables.sql
-- Adds OAuth2 support for Alexa (and any future) account linking.
-- Purely additive: no existing tables/columns are modified.
-- Safe to run against the current production database.
-- ============================================================

BEGIN;

-- Registered OAuth2 clients (e.g. the Alexa Smart Home skill / Lambda).
CREATE TABLE IF NOT EXISTS oauth_clients (
    id              UUID PRIMARY KEY,
    client_id       VARCHAR(255) UNIQUE NOT NULL,
    client_secret_hash TEXT NOT NULL,
    name            VARCHAR(255) NOT NULL,
    redirect_uris   TEXT[] NOT NULL,           -- allow-listed redirect URIs
    scopes          TEXT[] NOT NULL DEFAULT ARRAY['smart_home']::TEXT[],
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Short-lived authorization codes issued during GET /oauth/authorize.
CREATE TABLE IF NOT EXISTS oauth_authorization_codes (
    code            VARCHAR(255) PRIMARY KEY,
    client_id       VARCHAR(255) NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
    user_id         VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    redirect_uri    TEXT NOT NULL,
    scope           TEXT NOT NULL DEFAULT 'smart_home',
    is_used         BOOLEAN NOT NULL DEFAULT false,
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Access tokens (what Alexa sends as Bearer token on every directive).
CREATE TABLE IF NOT EXISTS oauth_access_tokens (
    token           VARCHAR(255) PRIMARY KEY,
    client_id       VARCHAR(255) NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
    user_id         VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scope           TEXT NOT NULL DEFAULT 'smart_home',
    is_revoked      BOOLEAN NOT NULL DEFAULT false,
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Refresh tokens, rotated on every use.
CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (
    token           VARCHAR(255) PRIMARY KEY,
    client_id       VARCHAR(255) NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
    user_id         VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scope           TEXT NOT NULL DEFAULT 'smart_home',
    is_revoked      BOOLEAN NOT NULL DEFAULT false,
    replaced_by     VARCHAR(255) REFERENCES oauth_refresh_tokens(token),
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_oauth_access_tokens_user ON oauth_access_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_oauth_refresh_tokens_user ON oauth_refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_oauth_auth_codes_client ON oauth_authorization_codes(client_id);

COMMIT;

-- ============================================================
-- Seed: register the Alexa skill as an OAuth client.
-- Replace the placeholder secret hash before running in production -
-- generate one with: node -e "require('bcrypt').hash('YOUR_SECRET',10).then(console.log)"
-- ============================================================
-- INSERT INTO oauth_clients (id, client_id, client_secret_hash, name, redirect_uris, scopes)
-- VALUES (
--   gen_random_uuid(),
--   'alexa-smart-home-skill',
--   '$2b$10$REPLACE_WITH_REAL_BCRYPT_HASH',
--   'Amazon Alexa Smart Home Skill',
--   ARRAY['https://layla.amazon.com/api/skill/link/YOUR_VENDOR_ID',
--         'https://pitangui.amazon.com/api/skill/link/YOUR_VENDOR_ID',
--         'https://alexa.amazon.co.jp/api/skill/link/YOUR_VENDOR_ID'],
--   ARRAY['smart_home']
-- );
