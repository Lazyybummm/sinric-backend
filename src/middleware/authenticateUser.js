const jwt = require('jsonwebtoken');
const env = require('../config/env');
const pool = require('../database/pool');

/**
 * Authenticates mobile-app requests via JWT (unchanged behaviour from
 * the original monolith).
 */
const authenticateUser = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Authorization token required' });
        }

        const decoded = jwt.verify(token, env.JWT_SECRET);
        const user = await pool.query(
            'SELECT id, name, email, phone_number, uid FROM users WHERE id = $1',
            [decoded.userId]
        );

        if (user.rows.length === 0) {
            return res.status(401).json({ error: 'User not found' });
        }

        req.user = user.rows[0];
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ error: 'Invalid token' });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expired' });
        }
        console.error('Auth error:', error);
        res.status(500).json({ error: 'Authentication failed' });
    }
};

module.exports = authenticateUser;
