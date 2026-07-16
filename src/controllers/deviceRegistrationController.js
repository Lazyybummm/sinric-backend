const env = require('../config/env');
const deviceService = require('../services/deviceService');

async function register(req, res) {
    try {
        const { type } = req.body;
        const deviceSecret = req.headers['x-device-secret'];
        const deviceId = req.headers['x-device-id'];

        if (!deviceSecret || !deviceId) {
            return res.status(400).json({ error: 'Device secret and ID required in headers' });
        }
        if (!type) {
            return res.status(400).json({ error: 'Device type is required in body' });
        }
        if (deviceSecret !== env.DEVICE_SECRET) {
            return res.status(401).json({ error: 'Invalid device secret' });
        }

        const result = await deviceService.registerDevice({ deviceId, type });

        if (result.error === 'already_registered') {
            return res.status(409).json({
                error: 'Device already registered',
                device_id: deviceId,
                is_registered: result.existing.is_registered,
                owner_id: result.existing.owner_id,
            });
        }

        console.log(`✅ New device registered: ${deviceId} (Type: ${type})`);

        res.status(201).json({
            message: 'Device registered successfully',
            device_id: deviceId,
            type,
            status: 'online',
            registered_at: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Device registration error:', error);
        res.status(500).json({ error: 'Device registration failed' });
    }
}

async function heartbeat(req, res) {
    try {
        const { status } = req.body;
        const deviceId = req.device.device_id;

        await deviceService.recordHeartbeat(deviceId, status);

        res.json({
            message: 'Heartbeat received',
            device_id: deviceId,
            status: status !== undefined ? status : 'online',
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Heartbeat error:', error);
        res.status(500).json({ error: 'Failed to update heartbeat' });
    }
}

async function updateState(req, res) {
    try {
        const deviceId = req.device.device_id;
        const result = await deviceService.updateDeviceState(deviceId, req.body);

        if (result.error === 'not_found') {
            return res.status(404).json({ error: 'Device not found' });
        }

        res.json({
            message: 'State updated successfully',
            device_id: deviceId,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        console.error('State update error:', error);
        res.status(500).json({ error: 'Failed to update device state' });
    }
}

async function generatePairingToken(req, res) {
    try {
        const deviceId = req.device.device_id;
        const result = await deviceService.createPairingToken(req.device.id, req.device.owner_id);

        if (result.error === 'already_claimed') {
            return res.status(400).json({ error: 'Device already claimed by a user' });
        }

        res.json({
            pairing_token: result.token,
            expires_at: result.expiresAt,
            device_id: deviceId,
            message: 'Pairing token generated. Valid for 5 minutes.',
        });
    } catch (error) {
        console.error('Pairing token error:', error);
        res.status(500).json({ error: 'Failed to generate pairing token' });
    }
}

async function pairingStatus(req, res) {
    try {
        const result = await deviceService.getPairingStatus(req.device.id);

        if (result.isClaimed) {
            return res.json({
                is_claimed: true,
                claimed_by: result.claimedBy,
                claimed_at: new Date().toISOString(),
            });
        }

        res.json({
            is_claimed: false,
            has_active_token: result.hasActiveToken,
            token_expires_at: result.tokenExpiresAt,
        });
    } catch (error) {
        console.error('Pairing status error:', error);
        res.status(500).json({ error: 'Failed to get pairing status' });
    }
}

/**
 * Reset device registration (admin function)
 * Deletes device and allows re-registration
 */
async function resetDevice(req, res) {
    try {
        const { deviceId } = req.params;
        const adminUserId = req.user.id; // Must be admin
        
        const device = await pool.query(
            'SELECT id, device_id FROM devices WHERE device_id = $1',
            [deviceId]
        );
        
        if (device.rows.length === 0) {
            return res.status(404).json({ error: 'Device not found' });
        }
        
        // Delete device (cascade will handle device_states, device_capabilities, etc.)
        await pool.query('DELETE FROM devices WHERE device_id = $1', [deviceId]);
        
        // Log admin action
        await pool.query(
            `INSERT INTO activity_logs (user_id, action, details)
             VALUES ($1, $2, $3)`,
            [adminUserId, 'admin_reset_device', { device_id: deviceId }]
        );
        
        res.json({
            message: 'Device reset successfully',
            device_id: deviceId,
            action: 'Device can now be re-registered'
        });
    } catch (error) {
        console.error('Reset device error:', error);
        res.status(500).json({ error: 'Failed to reset device' });
    }
}

module.exports = { register, heartbeat, updateState, generatePairingToken, pairingStatus,resetDevice};
