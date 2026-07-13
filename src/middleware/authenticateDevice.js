const env = require('../config/env');
const pool = require('../database/pool');

/**
 * Authenticates ESP32 device requests via the shared device secret
 * + device id headers (unchanged behaviour from the original monolith).
 */
const authenticateDevice = async (req, res, next) => {
    try {
        const deviceSecret = req.headers['x-device-secret'];
        const deviceId = req.headers['x-device-id'];

        if (!deviceSecret || !deviceId) {
            return res.status(401).json({
                error: 'Device secret and ID required in headers',
            });
        }

        if (deviceSecret !== env.DEVICE_SECRET) {
            return res.status(401).json({ error: 'Invalid device secret' });
        }

        const device = await pool.query(
            'SELECT id, device_id, is_registered, owner_id FROM devices WHERE device_id = $1',
            [deviceId]
        );

        if (device.rows.length === 0) {
            return res.status(404).json({ error: 'Device not found. Please register first.' });
        }

        req.device = device.rows[0];
        next();
    } catch (error) {
        console.error('Device auth error:', error);
        res.status(500).json({ error: 'Device authentication failed' });
    }
};

module.exports = authenticateDevice;
