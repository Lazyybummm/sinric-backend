const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const pool = require('../database/pool');
const env = require('../config/env');

async function findByEmail(email) {
    const result = await pool.query(
        'SELECT id, name, email, password_hash, role, is_active FROM admins WHERE email = $1',
        [email]
    );
    return result.rows[0] || null;
}

async function findById(id) {
    const result = await pool.query(
        'SELECT id, name, email, role, is_active, created_at, last_login FROM admins WHERE id = $1',
        [id]
    );
    return result.rows[0] || null;
}

function signAdminJwt(adminId, role) {
    return jwt.sign(
        { adminId, role, type: 'admin' },
        env.ADMIN_JWT_SECRET,
        { expiresIn: env.ADMIN_JWT_EXPIRES_IN }
    );
}

/**
 * Admin login. Deliberately separate from userService.login - different
 * table, different JWT secret, different token payload shape.
 */
async function login(email, password) {
    const admin = await findByEmail(email);
    if (!admin || !admin.is_active) {
        return { error: 'invalid_credentials' };
    }

    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid) {
        return { error: 'invalid_credentials' };
    }

    await pool.query('UPDATE admins SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [admin.id]);

    const token = signAdminJwt(admin.id, admin.role);

    return {
        error: null,
        token,
        admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role },
    };
}

/**
 * Creates a new admin account. Only ever called from the seed script or
 * from a super_admin-protected route (see adminController.createAdmin).
 */
async function createAdmin({ name, email, password, role = 'admin' }) {
    const existing = await findByEmail(email);
    if (existing) {
        return { error: 'already_exists' };
    }

    const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
    const id = uuidv4();

    await pool.query(
        `INSERT INTO admins (id, name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, name, email, passwordHash, role]
    );

    return { error: null, admin: { id, name, email, role } };
}

async function listAdmins() {
    const result = await pool.query(
        `SELECT id, name, email, role, is_active, created_at, last_login
         FROM admins ORDER BY created_at DESC`
    );
    return result.rows;
}

async function setActive(adminId, isActive) {
    const result = await pool.query(
        `UPDATE admins SET is_active = $1 WHERE id = $2 RETURNING id, name, email, role, is_active`,
        [isActive, adminId]
    );
    return result.rows[0] || null;
}

module.exports = { findByEmail, findById, login, createAdmin, listAdmins, setActive };
