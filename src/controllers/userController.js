const userService = require('../services/userService');
const deviceService = require('../services/deviceService');

async function getProfile(req, res) {
    try {
        const user = await userService.getProfile(req.user.id);
        res.json({ user });
    } catch (error) {
        console.error('Profile error:', error);
        res.status(500).json({ error: 'Failed to get profile' });
    }
}

async function getDevices(req, res) {
    try {
        const devices = await deviceService.getUserDevices(req.user.id);
        res.json({ devices });
    } catch (error) {
        console.error('Get devices error:', error);
        res.status(500).json({ error: 'Failed to get devices' });
    }
}

async function getAvailableDevices(req, res) {
    try {
        const devices = await deviceService.getAvailableDevices();
        res.json({ available_devices: devices });
    } catch (error) {
        console.error('Get available devices error:', error);
        res.status(500).json({ error: 'Failed to get available devices' });
    }
}

module.exports = { getProfile, getDevices, getAvailableDevices };
