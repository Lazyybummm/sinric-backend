const { v4: uuidv4 } = require('uuid');
const pool = require('../database/pool');

/**
 * Records an admin action for audit purposes. Called from the controller
 * layer after any read-of-sensitive-data or write action, so there's
 * always a trail of "which admin did what, to whom, when".
 */
async function logAdminAction({ adminId, action, targetDeviceId = null, targetUserId = null, details = {} }) {
    await pool.query(
        `INSERT INTO admin_action_logs (id, admin_id, action, target_device_id, target_user_id, details)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [uuidv4(), adminId, action, targetDeviceId, targetUserId, details]
    );
}

/**
 * High-level counts for an admin dashboard landing page.
 */
async function getDashboardStats() {
    const result = await pool.query(`
        SELECT
            (SELECT COUNT(*) FROM users)                                  AS total_users,
            (SELECT COUNT(*) FROM devices)                                AS total_devices,
            (SELECT COUNT(*) FROM devices WHERE owner_id IS NOT NULL)     AS claimed_devices,
            (SELECT COUNT(*) FROM devices WHERE owner_id IS NULL)         AS unclaimed_devices,
            (SELECT COUNT(*) FROM devices WHERE is_online = true)         AS online_devices,
            (SELECT COUNT(*) FROM devices WHERE is_online = false)        AS offline_devices,
            (SELECT COUNT(*) FROM command_logs
               WHERE sent_at > now() - interval '24 hours')               AS commands_last_24h
    `);
    return result.rows[0];
}

/**
 * Every registered user, with a device count - the top level of the
 * "people -> devices" mapping view.
 */
async function getAllUsers({ limit = 50, offset = 0 } = {}) {
    const result = await pool.query(
        `SELECT u.id, u.name, u.email, u.phone_number, u.uid, u.created_at, u.last_login,
                COUNT(d.id)::int AS device_count
         FROM users u
         LEFT JOIN devices d ON d.owner_id = u.id
         GROUP BY u.id
         ORDER BY u.created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
    );
    return result.rows;
}

async function getUserById(userId) {
    const result = await pool.query(
        `SELECT id, name, email, phone_number, uid, created_at, last_login FROM users WHERE id = $1`,
        [userId]
    );
    return result.rows[0] || null;
}

/**
 * Devices owned by one specific user, with live state - used for the
 * "drill into this person" admin view.
 */
async function getDevicesForUser(userId) {
    const result = await pool.query(
        `SELECT d.*,
                ds.power_state, ds.brightness, ds.color_r, ds.color_g, ds.color_b,
                ds.color_temperature, ds.speed, ds.mode, ds.updated_at AS state_updated,
                array_agg(dc.capability) AS capabilities
         FROM devices d
         LEFT JOIN device_states ds ON d.id = ds.device_id
         LEFT JOIN device_capabilities dc ON d.id = dc.device_id
         WHERE d.owner_id = $1
         GROUP BY d.id, ds.device_id
         ORDER BY d.created_at DESC`,
        [userId]
    );
    return result.rows;
}

/**
 * Every device on the platform, joined with its owner (if any) and its
 * live state - the full "device -> owner" mapping table, unclaimed
 * devices included (owner fields come back null).
 */
async function getAllDevices({ limit = 100, offset = 0, onlineOnly = false } = {}) {
    const result = await pool.query(
        `SELECT d.id, d.device_id, d.name, d.type, d.room, d.is_online, d.last_seen,
                d.firmware_version, d.created_at, d.owner_id,
                u.name AS owner_name, u.email AS owner_email,
                ds.power_state, ds.brightness, ds.updated_at AS state_updated
         FROM devices d
         LEFT JOIN users u ON d.owner_id = u.id
         LEFT JOIN device_states ds ON d.id = ds.device_id
         WHERE ($3::boolean IS FALSE OR d.is_online = true)
         ORDER BY d.created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset, onlineOnly]
    );
    return result.rows;
}

/**
 * A single device's full status, regardless of who owns it - this is
 * the admin equivalent of GET /api/devices/:deviceId/status, minus the
 * ownership restriction.
 */
async function getDeviceStatusAsAdmin(deviceId) {
    const result = await pool.query(
        `SELECT d.id, d.device_id, d.name, d.type, d.room, d.is_online, d.last_seen, d.owner_id,
                u.name AS owner_name, u.email AS owner_email,
                ds.power_state, ds.brightness, ds.color_r, ds.color_g, ds.color_b,
                ds.color_temperature, ds.speed, ds.mode, ds.updated_at AS state_updated
         FROM devices d
         LEFT JOIN users u ON d.owner_id = u.id
         LEFT JOIN device_states ds ON d.id = ds.device_id
         WHERE d.device_id = $1`,
        [deviceId]
    );
    return result.rows[0] || null;
}

/**
 * Forcibly unclaims a device (e.g. customer support resetting a device
 * so it can be re-paired). Does not touch the device's MQTT secret or
 * state - only the ownership link.
 */
async function releaseDevice(deviceId) {
    const result = await pool.query(
        `UPDATE devices SET owner_id = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $1
         RETURNING id, device_id, name, owner_id`,
        [deviceId]
    );
    return result.rows[0] || null;
}

/**
 * Command history across ALL devices (optionally filtered to one
 * device), for admin troubleshooting.
 */
async function getCommandLogs({ deviceId = null, limit = 50, offset = 0 } = {}) {
    const result = await pool.query(
        `SELECT cl.id, cl.command, cl.status, cl.source, cl.request_id, cl.sent_at,
                d.device_id AS device_external_id, d.name AS device_name, d.owner_id,
                u.name AS owner_name
         FROM command_logs cl
         JOIN devices d ON cl.device_id = d.id
         LEFT JOIN users u ON d.owner_id = u.id
         WHERE ($3::varchar IS NULL OR d.device_id = $3)
         ORDER BY cl.sent_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset, deviceId]
    );
    return result.rows;
}

/**
 * Activity log across all users (optionally filtered to one user), for
 * admin auditing of account-level events (logins, claims, commands).
 */
async function getActivityLogs({ userId = null, limit = 50, offset = 0 } = {}) {
    const result = await pool.query(
        `SELECT al.id, al.action, al.details, al.created_at,
                u.id AS user_id, u.name AS user_name, u.email AS user_email,
                d.device_id AS device_external_id
         FROM activity_logs al
         LEFT JOIN users u ON al.user_id = u.id
         LEFT JOIN devices d ON al.device_id = d.id
         WHERE ($3::varchar IS NULL OR al.user_id = $3)
         ORDER BY al.created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset, userId]
    );
    return result.rows;
}

/**
 * The admin's own audit trail - useful for a "recent admin activity"
 * feed and for super_admins reviewing what other admins have done.
 */
async function getAdminActionLogs({ adminId = null, limit = 50, offset = 0 } = {}) {
    const result = await pool.query(
        `SELECT aal.id, aal.action, aal.target_device_id, aal.target_user_id, aal.details, aal.created_at,
                a.name AS admin_name, a.email AS admin_email
         FROM admin_action_logs aal
         LEFT JOIN admins a ON aal.admin_id = a.id
         WHERE ($3::varchar IS NULL OR aal.admin_id = $3)
         ORDER BY aal.created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset, adminId]
    );
    return result.rows;
}

module.exports = {
    logAdminAction,
    getDashboardStats,
    getAllUsers,
    getUserById,
    getDevicesForUser,
    getAllDevices,
    getDeviceStatusAsAdmin,
    releaseDevice,
    getCommandLogs,
    getActivityLogs,
    getAdminActionLogs,
};
