const adminService = require('../services/adminService');
const commandService = require('../services/commandService');

/**
 * GET /api/admin/dashboard
 */
async function getDashboard(req, res) {
    try {
        const stats = await adminService.getDashboardStats();
        res.json({ stats });
    } catch (error) {
        console.error('Admin dashboard error:', error);
        res.status(500).json({ error: 'Failed to load dashboard' });
    }
}

/**
 * GET /api/admin/users?limit=&offset=
 * Every registered user with a device count - top level of the
 * "people -> devices" mapping.
 */
async function getAllUsers(req, res) {
    try {
        const limit = clampInt(req.query.limit, 50, 1, 200);
        const offset = clampInt(req.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);

        const users = await adminService.getAllUsers({ limit, offset });
        res.json({ users, limit, offset });
    } catch (error) {
        console.error('Admin list users error:', error);
        res.status(500).json({ error: 'Failed to list users' });
    }
}

/**
 * GET /api/admin/users/:userId
 * A single user's profile + every device they own + live state -
 * drill-down view for "who owns what".
 */
async function getUserDetail(req, res) {
    try {
        const { userId } = req.params;

        const user = await adminService.getUserById(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const devices = await adminService.getDevicesForUser(userId);

        await adminService.logAdminAction({
            adminId: req.admin.id,
            action: 'view_user',
            targetUserId: userId,
        });

        res.json({ user, devices });
    } catch (error) {
        console.error('Admin get user detail error:', error);
        res.status(500).json({ error: 'Failed to get user detail' });
    }
}

/**
 * GET /api/admin/devices?limit=&offset=&online_only=true
 * Every device on the platform + its owner (if any) + live state - the
 * full device <-> owner mapping table, including unclaimed devices.
 */
async function getAllDevices(req, res) {
    try {
        const limit = clampInt(req.query.limit, 100, 1, 500);
        const offset = clampInt(req.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
        const onlineOnly = req.query.online_only === 'true';

        const devices = await adminService.getAllDevices({ limit, offset, onlineOnly });
        res.json({ devices, limit, offset });
    } catch (error) {
        console.error('Admin list devices error:', error);
        res.status(500).json({ error: 'Failed to list devices' });
    }
}

/**
 * GET /api/admin/devices/:deviceId
 * Full status for one device, regardless of owner - the admin
 * equivalent of GET /api/devices/:deviceId/status without the
 * ownership restriction.
 */
async function getDeviceDetail(req, res) {
    try {
        const { deviceId } = req.params;

        const device = await adminService.getDeviceStatusAsAdmin(deviceId);
        if (!device) {
            return res.status(404).json({ error: 'Device not found' });
        }

        res.json({ device });
    } catch (error) {
        console.error('Admin get device detail error:', error);
        res.status(500).json({ error: 'Failed to get device detail' });
    }
}

/**
 * POST /api/admin/devices/:deviceId/command
 * Body: { action, value, requestId }
 *
 * Lets an admin send ANY command to ANY device, regardless of who owns
 * it - e.g. for support ("customer says their light won't turn off,
 * let me check/force it from the dashboard"). Reuses the exact same
 * MQTT publish path as the mobile app and Alexa via
 * commandService.sendCommandAsAdmin().
 */
async function sendCommandToDevice(req, res) {
    try {
        const { deviceId } = req.params;
        const { action, value, requestId } = req.body;

        const result = await commandService.sendCommandAsAdmin({ deviceId, action, value, requestId });

        if (result.error === 'invalid_action') {
            return res.status(400).json({ error: result.message });
        }
        if (result.error === 'not_found') {
            return res.status(404).json({ error: result.message });
        }
        if (result.error) {
            return res.status(500).json({ error: result.message });
        }

        await adminService.logAdminAction({
            adminId: req.admin.id,
            action: 'send_command',
            targetDeviceId: deviceId,
            targetUserId: result.ownerId,
            details: { command: result.command },
        });

        res.json({
            message: 'Command sent successfully',
            requestId: result.requestId,
            topic: result.topic,
            command: result.command,
        });
    } catch (error) {
        console.error('Admin send command error:', error);
        res.status(500).json({ error: 'Failed to send command' });
    }
}

/**
 * PUT /api/admin/devices/:deviceId/release
 * Forcibly unclaims a device (sets owner_id back to NULL) so it can be
 * re-paired - typical support action for "device stuck on an old
 * account".
 */
async function releaseDevice(req, res) {
    try {
        const { deviceId } = req.params;

        const device = await adminService.releaseDevice(deviceId);
        if (!device) {
            return res.status(404).json({ error: 'Device not found' });
        }

        await adminService.logAdminAction({
            adminId: req.admin.id,
            action: 'release_device',
            targetDeviceId: deviceId,
        });

        res.json({ message: 'Device released successfully', device });
    } catch (error) {
        console.error('Admin release device error:', error);
        res.status(500).json({ error: 'Failed to release device' });
    }
}

/**
 * GET /api/admin/command-logs?device_id=&limit=&offset=
 */
async function getCommandLogs(req, res) {
    try {
        const limit = clampInt(req.query.limit, 50, 1, 500);
        const offset = clampInt(req.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
        const deviceId = req.query.device_id || null;

        const logs = await adminService.getCommandLogs({ deviceId, limit, offset });
        res.json({ logs, limit, offset });
    } catch (error) {
        console.error('Admin get command logs error:', error);
        res.status(500).json({ error: 'Failed to get command logs' });
    }
}

/**
 * GET /api/admin/activity-logs?user_id=&limit=&offset=
 */
async function getActivityLogs(req, res) {
    try {
        const limit = clampInt(req.query.limit, 50, 1, 500);
        const offset = clampInt(req.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
        const userId = req.query.user_id || null;

        const logs = await adminService.getActivityLogs({ userId, limit, offset });
        res.json({ logs, limit, offset });
    } catch (error) {
        console.error('Admin get activity logs error:', error);
        res.status(500).json({ error: 'Failed to get activity logs' });
    }
}

/**
 * GET /api/admin/audit-logs?admin_id=&limit=&offset=
 * The admins' OWN audit trail - "who did what" across the admin team.
 */
async function getAuditLogs(req, res) {
    try {
        const limit = clampInt(req.query.limit, 50, 1, 500);
        const offset = clampInt(req.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
        const adminId = req.query.admin_id || null;

        const logs = await adminService.getAdminActionLogs({ adminId, limit, offset });
        res.json({ logs, limit, offset });
    } catch (error) {
        console.error('Admin get audit logs error:', error);
        res.status(500).json({ error: 'Failed to get audit logs' });
    }
}

function clampInt(value, fallback, min, max) {
    const n = parseInt(value, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.min(Math.max(n, min), max);
}

module.exports = {
    getDashboard,
    getAllUsers,
    getUserDetail,
    getAllDevices,
    getDeviceDetail,
    sendCommandToDevice,
    releaseDevice,
    getCommandLogs,
    getActivityLogs,
    getAuditLogs,
};
