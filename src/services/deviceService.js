const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const pool = require('../database/pool');
const { getDefaultCapabilities } = require('../utils/capabilities');

async function getUserDevices(userId) {
    const result = await pool.query(
        `SELECT d.*,
                ds.power_state, ds.brightness, ds.updated_at as state_updated,
                array_agg(dc.capability) as capabilities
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

async function getAvailableDevices() {
    const result = await pool.query(
        `SELECT d.device_id, d.type, d.name, d.firmware_version,
                d.is_online, d.last_seen, d.created_at
         FROM devices d
         WHERE d.owner_id IS NULL AND d.is_registered = true
         ORDER BY d.created_at DESC`
    );
    return result.rows;
}

async function findByDeviceId(deviceId) {
    const result = await pool.query(
        'SELECT id, device_id, owner_id, is_registered FROM devices WHERE device_id = $1',
        [deviceId]
    );
    return result.rows[0] || null;
}

async function findOwnedByUser(deviceId, userId) {
    const result = await pool.query(
        'SELECT id, device_id FROM devices WHERE device_id = $1 AND owner_id = $2',
        [deviceId, userId]
    );
    return result.rows[0] || null;
}

async function claimDevice({ userId, deviceId, pairingToken, name, room }) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const deviceResult = await client.query(
            'SELECT id, device_id, owner_id, is_registered FROM devices WHERE device_id = $1',
            [deviceId]
        );
        if (deviceResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return { error: 'not_found', message: 'Device not found. Please ensure device has registered first.' };
        }

        const deviceData = deviceResult.rows[0];
        if (!deviceData.is_registered) {
            await client.query('ROLLBACK');
            return { error: 'not_registered', message: 'Device is not registered yet. Wait for device to boot and register.' };
        }
        if (deviceData.owner_id) {
            await client.query('ROLLBACK');
            return { error: 'already_claimed', message: 'Device already claimed by another user' };
        }

        const tokenResult = await client.query(
            `SELECT id, device_id, token, expires_at, is_used
             FROM pairing_tokens
             WHERE token = $1 AND device_id = $2`,
            [pairingToken, deviceData.id]
        );
        if (tokenResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return { error: 'invalid_token', message: 'Invalid pairing token' };
        }

        const tokenData = tokenResult.rows[0];
        if (tokenData.is_used) {
            await client.query('ROLLBACK');
            return { error: 'token_used', message: 'Pairing token has already been used' };
        }
        if (new Date(tokenData.expires_at) < new Date()) {
            await client.query('ROLLBACK');
            return { error: 'token_expired', message: 'Pairing token has expired. Please generate a new one.' };
        }

        await client.query(
            `UPDATE devices
             SET owner_id = $1, name = COALESCE($2, name), room = COALESCE($3, room),
                 updated_at = CURRENT_TIMESTAMP
             WHERE device_id = $4`,
            [userId, name, room, deviceId]
        );

        await client.query(
            `UPDATE pairing_tokens SET is_used = true, used_at = CURRENT_TIMESTAMP WHERE id = $1`,
            [tokenData.id]
        );

        await client.query(
            `INSERT INTO activity_logs (user_id, device_id, action, details)
             VALUES ($1, $2, $3, $4)`,
            [userId, deviceData.id, 'device_claimed', {
                method: 'pairing_token',
                token_used: pairingToken.substring(0, 8) + '...',
            }]
        );

        await client.query('COMMIT');
        return { error: null };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

async function updateDevice({ deviceId, userId, name, room }) {
    const result = await pool.query(
        `UPDATE devices
         SET name = COALESCE($1, name), room = COALESCE($2, room),
             updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $3 AND owner_id = $4
         RETURNING *`,
        [name, room, deviceId, userId]
    );
    return result.rows[0] || null;
}

async function getDeviceStatus(deviceId, userId) {
    const result = await pool.query(
        `SELECT d.id, d.device_id, d.name, d.type, d.is_online, d.last_seen,
                ds.power_state, ds.brightness, ds.color_r, ds.color_g, ds.color_b,
                ds.color_temperature, ds.speed, ds.mode, ds.updated_at as state_updated
         FROM devices d
         LEFT JOIN device_states ds ON d.id = ds.device_id
         WHERE d.device_id = $1 AND d.owner_id = $2`,
        [deviceId, userId]
    );
    return result.rows[0] || null;
}

async function registerDevice({ deviceId, type }) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const existing = await client.query(
            'SELECT id, device_id, is_registered, owner_id FROM devices WHERE device_id = $1',
            [deviceId]
        );
        if (existing.rows.length > 0) {
            await client.query('ROLLBACK');
            return { error: 'already_registered', existing: existing.rows[0] };
        }

        const deviceInternalId = uuidv4();
        const deviceSecretMqtt = 'dev_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);

        await client.query(
            `INSERT INTO devices (id, device_id, mac_address, device_secret, type,
                firmware_version, is_registered, is_online, last_seen, registered_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [deviceInternalId, deviceId, deviceId, deviceSecretMqtt, type, '1.0.0', true, true, new Date(), new Date()]
        );

        await client.query(
            `INSERT INTO device_states (device_id, power_state, brightness) VALUES ($1, $2, $3)`,
            [deviceInternalId, false, 100]
        );

        const capabilities = getDefaultCapabilities(type);
        for (const cap of capabilities) {
            await client.query(
                `INSERT INTO device_capabilities (id, device_id, capability, supported)
                 VALUES ($1, $2, $3, $4)`,
                [uuidv4(), deviceInternalId, cap, true]
            );
        }

        await client.query('COMMIT');
        return { error: null };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

async function recordHeartbeat(deviceId, status) {
    await pool.query(
        `UPDATE devices SET is_online = $1, last_seen = CURRENT_TIMESTAMP WHERE device_id = $2`,
        [status !== undefined ? status : true, deviceId]
    );
}

async function updateDeviceState(deviceId, state) {
    const device = await pool.query('SELECT id FROM devices WHERE device_id = $1', [deviceId]);
    if (device.rows.length === 0) return { error: 'not_found' };

    const {
        power_state, brightness, color_r, color_g, color_b,
        color_temperature, speed, mode, temperature, humidity, motion, additional,
    } = state;

    await pool.query(
        `UPDATE device_states
         SET power_state = COALESCE($1, power_state),
             brightness = COALESCE($2, brightness),
             color_r = COALESCE($3, color_r),
             color_g = COALESCE($4, color_g),
             color_b = COALESCE($5, color_b),
             color_temperature = COALESCE($6, color_temperature),
             speed = COALESCE($7, speed),
             mode = COALESCE($8, mode),
             temperature = COALESCE($9, temperature),
             humidity = COALESCE($10, humidity),
             motion = COALESCE($11, motion),
             additional = COALESCE($12, additional),
             updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $13`,
        [power_state, brightness, color_r, color_g, color_b, color_temperature,
            speed, mode, temperature, humidity, motion, additional, device.rows[0].id]
    );

    await pool.query(
        `UPDATE devices SET is_online = true, last_seen = CURRENT_TIMESTAMP WHERE device_id = $1`,
        [deviceId]
    );

    return { error: null };
}

async function createPairingToken(deviceInternalId, ownerIdIfAny) {
    if (ownerIdIfAny) {
        return { error: 'already_claimed' };
    }
    const client = await pool.connect();
    try {
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        await client.query('DELETE FROM pairing_tokens WHERE device_id = $1 AND is_used = false', [deviceInternalId]);
        await client.query(
            `INSERT INTO pairing_tokens (id, device_id, token, expires_at) VALUES ($1, $2, $3, $4)`,
            [uuidv4(), deviceInternalId, token, expiresAt]
        );

        return { error: null, token, expiresAt };
    } finally {
        client.release();
    }
}

async function getPairingStatus(deviceInternalId) {
    const device = await pool.query('SELECT owner_id FROM devices WHERE id = $1', [deviceInternalId]);
    if (device.rows[0].owner_id) {
        const user = await pool.query('SELECT name, email FROM users WHERE id = $1', [device.rows[0].owner_id]);
        return { isClaimed: true, claimedBy: user.rows[0]?.name || 'Unknown user' };
    }

    const token = await pool.query(
        'SELECT token, expires_at FROM pairing_tokens WHERE device_id = $1 AND is_used = false',
        [deviceInternalId]
    );
    return {
        isClaimed: false,
        hasActiveToken: token.rows.length > 0,
        tokenExpiresAt: token.rows[0]?.expires_at || null,
    };
}

module.exports = {
    getUserDevices,
    getAvailableDevices,
    findByDeviceId,
    findOwnedByUser,
    claimDevice,
    updateDevice,
    getDeviceStatus,
    registerDevice,
    recordHeartbeat,
    updateDeviceState,
    createPairingToken,
    getPairingStatus,
};
