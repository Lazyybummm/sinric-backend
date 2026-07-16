-- ============================================================
-- Migration: 002_admin_user_column.sql
-- Adds is_admin column to users table for admin privileges.
-- ============================================================

BEGIN;

-- Add is_admin column to users table
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;

-- Add index for admin lookups
CREATE INDEX IF NOT EXISTS idx_users_is_admin ON users(is_admin);

-- (Optional) Set first user as admin - uncomment and modify as needed
-- UPDATE users SET is_admin = true WHERE email = 'admin@yourdomain.com';

COMMIT;