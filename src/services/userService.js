const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const pool = require('../database/pool');
const env = require('../config/env');

async function findByEmailOrPhone(email, phoneNumber) {
    const result = await pool.query(
        'SELECT id FROM users WHERE email = $1 OR phone_number = $2',
        [email, phoneNumber]
    );
    return result.rows[0] || null;
}

async function createUser({ name, email, phone_number, password }) {
    const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
    const uid = 'user_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const userId = uuidv4();

    await pool.query(
        `INSERT INTO users (id, name, email, phone_number, password_hash, uid)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, name, email, phone_number, passwordHash, uid]
    );

    return { id: userId, name, email, phone_number, uid };
}

async function findByEmailWithPassword(email) {
    const result = await pool.query(
        'SELECT id, name, email, phone_number, password_hash, uid FROM users WHERE email = $1',
        [email]
    );
    return result.rows[0] || null;
}

async function verifyPassword(plain, hash) {
    return bcrypt.compare(plain, hash);
}

async function touchLastLogin(userId) {
    await pool.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [userId]);
}

function signJwt(userId, email) {
    return jwt.sign({ userId, email }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

async function logActivity(userId, action, details, deviceId = null) {
    await pool.query(
        `INSERT INTO activity_logs (user_id, device_id, action, details)
         VALUES ($1, $2, $3, $4)`,
        [userId, deviceId, action, details]
    );
}

async function getProfile(userId) {
    const result = await pool.query(
        `SELECT id, name, email, phone_number, uid, created_at, last_login
         FROM users WHERE id = $1`,
        [userId]
    );
    return result.rows[0] || null;
}

module.exports = {
    findByEmailOrPhone,
    createUser,
    findByEmailWithPassword,
    verifyPassword,
    touchLastLogin,
    signJwt,
    logActivity,
    getProfile,
};
