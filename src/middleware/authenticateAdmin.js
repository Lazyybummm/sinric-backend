const jwt = require('jsonwebtoken');
const env = require('../config/env');
const pool = require('../database/pool');

/**
 * Authenticates admin/manager requests via a dedicated admin JWT
 * (separate secret + separate table from the mobile-app JWT, so a
 * leaked/forged user token can never be replayed as an admin token).
 *
 * On success, req.admin = { id, name, email, role, is_active }.
 */
const authenticateAdmin = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Authorization token required' });
        }

        const decoded = jwt.verify(token, env.ADMIN_JWT_SECRET);
        if (decoded.type !== 'admin') {
            return res.status(401).json({ error: 'Invalid token type' });
        }

        const result = await pool.query(
            'SELECT id, name, email, role, is_active FROM admins WHERE id = $1',
            [decoded.adminId]
        );

        if (result.rows.length === 0 || !result.rows[0].is_active) {
            return res.status(401).json({ error: 'Admin not found or inactive' });
        }

        req.admin = result.rows[0];
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ error: 'Invalid token' });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expired' });
        }
        console.error('Admin auth error:', error);
        res.status(500).json({ error: 'Admin authentication failed' });
    }
};

/**
 * Route guard for role-restricted admin endpoints, e.g.
 *   router.post('/admins', authenticateAdmin, requireRole('super_admin'), ...)
 */
function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.admin || !allowedRoles.includes(req.admin.role)) {
            return res.status(403).json({ error: 'Insufficient permissions for this action' });
        }
        next();
    };
}

module.exports = authenticateAdmin;
module.exports.requireRole = requireRole;
