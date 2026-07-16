const { v4: uuidv4 } = require('uuid');
const pool = require('../database/pool');
const mqttService = require('../mqtt/mqttService');

/**
 * Sends a command to a device owned by `userId`.
 *
 * This is the ONLY function in the codebase that publishes a command to
 * MQTT. Both:
 *   - POST /api/devices/:deviceId/command  (mobile app, via HTTP)
 *   - Alexa directives (PowerController, BrightnessController, ...)
 * call this function, so there is one code path, one place that logs
 * command_logs / activity_logs, and one place that would need to change
 * if the MQTT payload shape ever changes.
 *
 * Returns { error, ...data } - callers translate `error` into whatever
 * response shape they need (plain JSON for the mobile API, an Alexa
 * ErrorResponse for the skill).
 */
async function sendCommand({ deviceId, userId, action, value, requestId, source = 'http_api' }) {
    if (!action) {
        return { error: 'invalid_action', message: 'action is required' };
    }

    const device = await pool.query(
        'SELECT id, device_id FROM devices WHERE device_id = $1 AND owner_id = $2',
        [deviceId, userId]
    );

    if (device.rows.length === 0) {
        return { error: 'not_found', message: 'Device not found or not owned by you' };
    }

    const command = buildCommand(action, value, requestId, source);

    try {
        await mqttService.publishCommand(deviceId, command);
    } catch (err) {
        console.error('MQTT publish error:', err);
        return { error: 'mqtt_publish_failed', message: 'Failed to send command to device' };
    }

    const deviceInternalId = device.rows[0].id;

    await logCommand(deviceInternalId, command, source);

    await pool.query(
        `INSERT INTO activity_logs (user_id, device_id, action, details)
         VALUES ($1, $2, $3, $4)`,
        [userId, deviceInternalId, 'command_sent', { command: action, source }]
    );

    return {
        error: null,
        requestId: command.requestId,
        topic: `devices/${deviceId}/commands`,
        command,
    };
}

/**
 * Admin variant of sendCommand: looks up the device by its natural key
 * ONLY (no owner_id restriction), so an admin/manager can control any
 * device on the platform - e.g. for support/troubleshooting.
 *
 * Reuses the exact same buildCommand() + mqttService.publishCommand()
 * + command_logs write as the user-facing path above. The only
 * difference is the ownership check is skipped and the actor is an
 * admin rather than a user, so we do NOT write to activity_logs (which
 * is keyed to a user_id) - the caller (adminController) is expected to
 * write an admin_action_logs entry via adminService.logAdminAction
 * instead, which is the correct audit trail for an admin-initiated
 * action.
 */
async function sendCommandAsAdmin({ deviceId, action, value, requestId }) {
    if (!action) {
        return { error: 'invalid_action', message: 'action is required' };
    }

    const device = await pool.query(
        'SELECT id, device_id, owner_id FROM devices WHERE device_id = $1',
        [deviceId]
    );

    if (device.rows.length === 0) {
        return { error: 'not_found', message: 'Device not found' };
    }

    const command = buildCommand(action, value, requestId, 'admin');

    try {
        await mqttService.publishCommand(deviceId, command);
    } catch (err) {
        console.error('MQTT publish error:', err);
        return { error: 'mqtt_publish_failed', message: 'Failed to send command to device' };
    }

    const deviceInternalId = device.rows[0].id;
    await logCommand(deviceInternalId, command, 'admin');

    return {
        error: null,
        requestId: command.requestId,
        topic: `devices/${deviceId}/commands`,
        command,
        ownerId: device.rows[0].owner_id, // handy for the controller's audit log entry
    };
}

function buildCommand(action, value, requestId, source) {
    const command = {
        action,
        requestId: requestId || `req_${Date.now()}`,
        timestamp: new Date().toISOString(),
        source,
    };
    if (value !== undefined) {
        command.value = value;
    }
    return command;
}

async function logCommand(deviceInternalId, command, source) {
    await pool.query(
        `INSERT INTO command_logs (id, device_id, command, status, source, request_id, sent_at)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)`,
        [uuidv4(), deviceInternalId, command, 'pending', source, command.requestId]
    );
}

module.exports = { sendCommand, sendCommandAsAdmin };
