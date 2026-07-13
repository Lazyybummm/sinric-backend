const deviceService = require('../services/deviceService');
const commandService = require('../services/commandService');
const { ALEXA_NAMESPACES } = require('../config/constants');
const { mapDirectiveToCommand } = require('./capabilityMapper');
const {
    buildDiscoveryResponse,
    buildControlResponse,
    buildStateReport,
    buildAcceptGrantResponse,
    buildErrorResponse,
    buildPropertiesFromState,
    ERROR_TYPES,
} = require('./responseBuilders');

/**
 * Alexa.Discovery -> Discover
 */
async function handleDiscovery(directive, user) {
    const devices = await deviceService.getUserDevices(user.id);
    return buildDiscoveryResponse(devices);
}

/**
 * Alexa.Authorization -> AcceptGrant
 * Amazon calls this once, right after the user finishes account linking.
 * We don't need to do anything with the grant code/token here because
 * our OAuth server already issued Alexa its own access/refresh token
 * during the Authorization Code exchange - we just acknowledge.
 */
async function handleAcceptGrant() {
    return buildAcceptGrantResponse();
}

/**
 * ReportState (namespace "Alexa", name "ReportState")
 */
async function handleReportState(directive, user) {
    const endpointId = directive.endpoint.endpointId;
    const token = directive.endpoint.scope?.token;
    const correlationToken = directive.header.correlationToken;

    const state = await deviceService.getDeviceStatus(endpointId, user.id);
    if (!state) {
        return buildErrorResponse({
            endpointId,
            correlationToken,
            type: ERROR_TYPES.NO_SUCH_ENDPOINT,
            message: 'Device not found or not owned by this user',
        });
    }

    return buildStateReport({
        endpointId,
        token,
        correlationToken,
        properties: buildPropertiesFromState(state),
    });
}

/**
 * Every "control" directive (PowerController, BrightnessController,
 * ColorController, ColorTemperatureController, RangeController) funnels
 * through here: translate directive -> {action, value} -> the SAME
 * commandService.sendCommand() the mobile app's HTTP route uses ->
 * report resulting state back to Alexa.
 */
async function handleControlDirective(directive, user) {
    const { header, endpoint, payload } = directive;
    const endpointId = endpoint.endpointId;
    const token = endpoint.scope?.token;
    const correlationToken = header.correlationToken;

    const { action, value } = mapDirectiveToCommand(header.namespace, header.name, payload);

    if (!action) {
        return buildErrorResponse({
            endpointId,
            correlationToken,
            type: ERROR_TYPES.INVALID_DIRECTIVE,
            message: `Unsupported directive ${header.namespace}.${header.name}`,
        });
    }

    const result = await commandService.sendCommand({
        deviceId: endpointId,
        userId: user.id,
        action,
        value,
        source: 'alexa',
    });

    if (result.error === 'not_found') {
        return buildErrorResponse({
            endpointId,
            correlationToken,
            type: ERROR_TYPES.NO_SUCH_ENDPOINT,
            message: result.message,
        });
    }
    if (result.error) {
        return buildErrorResponse({
            endpointId,
            correlationToken,
            type: ERROR_TYPES.ENDPOINT_UNREACHABLE,
            message: result.message || 'Failed to reach device',
        });
    }

    // Best-effort optimistic state: we know what we asked the device to
    // do, even though the ESP32 will confirm asynchronously over MQTT.
    const optimisticState = await deviceService.getDeviceStatus(endpointId, user.id);

    return buildControlResponse({
        endpointId,
        token,
        correlationToken,
        properties: buildPropertiesFromState(optimisticState || {}),
    });
}

/**
 * Dispatch table: namespace -> handler. Adding a new namespace (e.g.
 * Alexa.ThermostatController, Alexa.SceneController) later means adding
 * one entry here, not touching the controller or routing.
 */
const HANDLERS = {
    [ALEXA_NAMESPACES.DISCOVERY]: handleDiscovery,
    [ALEXA_NAMESPACES.AUTHORIZATION]: handleAcceptGrant,
    [ALEXA_NAMESPACES.POWER_CONTROLLER]: handleControlDirective,
    [ALEXA_NAMESPACES.BRIGHTNESS_CONTROLLER]: handleControlDirective,
    [ALEXA_NAMESPACES.COLOR_CONTROLLER]: handleControlDirective,
    [ALEXA_NAMESPACES.COLOR_TEMPERATURE_CONTROLLER]: handleControlDirective,
    [ALEXA_NAMESPACES.RANGE_CONTROLLER]: handleControlDirective,
};

async function dispatch(directive, user) {
    const namespace = directive.header.namespace;

    // "ReportState" arrives with namespace "Alexa", not one of the
    // controller namespaces, so check for it explicitly first.
    if (namespace === ALEXA_NAMESPACES.ALEXA && directive.header.name === 'ReportState') {
        return handleReportState(directive, user);
    }

    const handler = HANDLERS[namespace];
    if (!handler) {
        return buildErrorResponse({
            endpointId: directive.endpoint?.endpointId,
            correlationToken: directive.header.correlationToken,
            type: ERROR_TYPES.INVALID_DIRECTIVE,
            message: `Unsupported namespace: ${namespace}`,
        });
    }

    return handler(directive, user);
}

module.exports = { dispatch };
