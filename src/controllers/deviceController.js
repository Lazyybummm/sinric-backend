const deviceService = require('../services/deviceService');
const commandService = require('../services/commandService');

const CLAIM_ERROR_STATUS = {
    not_found: 404,
    not_registered: 400,
    already_claimed: 409,
    invalid_token: 404,
    token_used: 400,
    token_expired: 400,
};

async function claimDevice(req, res) {
    try {
        const { device_id, pairing_token, name, room } = req.body;

        if (!device_id || !pairing_token) {
            return res.status(400).json({ error: 'device_id and pairing_token are required' });
        }

        const result = await deviceService.claimDevice({
            userId: req.user.id,
            deviceId: device_id,
            pairingToken: pairing_token,
            name,
            room,
        });

        if (result.error) {
            return res.status(CLAIM_ERROR_STATUS[result.error] || 400).json({ error: result.message });
        }

        res.json({
            message: 'Device claimed successfully with pairing token',
            device_id,
            claimed_by: req.user.name,
            claimed_at: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Claim device error:', error);
        res.status(500).json({ error: 'Failed to claim device' });
    }
}

async function updateDevice(req, res) {
    try {
        const { deviceId } = req.params;
        const { name, room } = req.body;

        const device = await deviceService.updateDevice({ deviceId, userId: req.user.id, name, room });
        if (!device) {
            return res.status(404).json({ error: 'Device not found or not owned by you' });
        }

        res.json({ message: 'Device updated successfully', device });
    } catch (error) {
        console.error('Update device error:', error);
        res.status(500).json({ error: 'Failed to update device' });
    }
}

async function sendCommand(req, res) {
    try {
        const { deviceId } = req.params;
        const { action, value, requestId } = req.body;

        const result = await commandService.sendCommand({
            deviceId,
            userId: req.user.id,
            action,
            value,
            requestId,
            source: 'http_api',
        });

        if (result.error === 'invalid_action') {
            return res.status(400).json({ error: result.message });
        }
        if (result.error === 'not_found') {
            return res.status(404).json({ error: result.message });
        }
        if (result.error) {
            return res.status(500).json({ error: result.message });
        }

        res.json({
            message: 'Command sent successfully',
            requestId: result.requestId,
            topic: result.topic,
            command: result.command,
        });
    } catch (error) {
        console.error('Send command error:', error);
        res.status(500).json({ error: 'Failed to send command' });
    }
}

async function getStatus(req, res) {
    try {
        const { deviceId } = req.params;
        const status = await deviceService.getDeviceStatus(deviceId, req.user.id);

        if (!status) {
            return res.status(404).json({ error: 'Device not found or not owned by you' });
        }

        res.json({ status });
    } catch (error) {
        console.error('Get status error:', error);
        res.status(500).json({ error: 'Failed to get device status' });
    }
}

module.exports = { claimDevice, updateDevice, sendCommand, getStatus };
