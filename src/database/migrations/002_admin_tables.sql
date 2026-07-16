-- ============================================================
-- Migration: 002_admin_tables.sql
-- Adds an admin/manager layer on top of the existing schema.
-- Purely additive: no existing tables/columns are modified.
-- Safe to run against the current production database.
-- ============================================================

BEGIN;

-- Admin / manager accounts. Deliberately kept separate from `users`
-- (mobile app end-users) - an admin is not a "user" of the smart home,
-- they operate the platform.
CREATE TABLE IF NOT EXISTS admins (
    id              VARCHAR(36) PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,
    email           VARCHAR(255) UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    role            VARCHAR(20) NOT NULL DEFAULT 'admin'
                        CHECK (role IN ('admin', 'super_admin')),
    is_active       BOOLEAN NOT NULL DEFAULT true,
    last_login      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit trail for every admin action that touches user data or sends a
-- command to a device the admin doesn't own. This is what lets you
-- answer "who turned off whose device, and when".
CREATE TABLE IF NOT EXISTS admin_action_logs (
    id                UUID PRIMARY KEY,
    admin_id          VARCHAR(36) REFERENCES admins(id) ON DELETE SET NULL,
    action            VARCHAR(100) NOT NULL,     -- e.g. 'send_command', 'release_device', 'view_user'
    target_device_id  VARCHAR(255),               -- devices.device_id (natural key, no FK to avoid coupling)
    target_user_id    VARCHAR(36),                 -- users.id
    details           JSONB,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_action_logs_admin ON admin_action_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_action_logs_device ON admin_action_logs(target_device_id);
CREATE INDEX IF NOT EXISTS idx_admin_action_logs_user ON admin_action_logs(target_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_action_logs_created ON admin_action_logs(created_at);

COMMIT;

-- ============================================================
-- Seed the first super_admin using scripts/seed-admin.js (recommended,
-- hashes the password for you), e.g.:
--   node scripts/seed-admin.js "Site Owner" owner@yourcompany.com "aStrongPassword!" super_admin
-- ============================================================
