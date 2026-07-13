const { v4: uuidv4 } = require('uuid');
const { buildAlexaCapabilities, mapDisplayCategories } = require('./capabilityMapper');

function baseHeader(namespace, name, correlationToken, extra = {}) {
    return {
        namespace,
        name,
        payloadVersion: '3',
        messageId: uuidv4(),
        ...(correlationToken ? { correlationToken } : {}),
        ...extra,
    };
}

/**
 * Discovery.Response - one endpoint entry per device the user owns.
 */
function buildDiscoveryResponse(devices) {
    const endpoints = devices.map((d) => ({
        endpointId: d.device_id,
        manufacturerName: 'SmartHomePlatform',
        friendlyName: d.name || d.device_id,
        description: `${d.type} - ${d.device_id}`,
        displayCategories: mapDisplayCategories(d.type),
        capabilities: buildAlexaCapabilities(d.capabilities || []),
    }));

    return {
        event: {
            header: baseHeader('Alexa.Discovery', 'Discover.Response'),
            payload: { endpoints },
        },
    };
}

/**
 * Generic successful-control Response event (used for PowerController,
 * BrightnessController, ColorController, RangeController, etc). The
 * `properties` array is the current-state context Alexa displays back
 * to the user / uses for verification.
 */
function buildControlResponse({ endpointId, token, correlationToken, properties }) {
    return {
        context: { properties },
        event: {
            header: baseHeader('Alexa', 'Response', correlationToken),
            endpoint: {
                scope: { type: 'BearerToken', token },
                endpointId,
            },
            payload: {},
        },
    };
}

/**
 * ReportState -> StateReport event.
 */
function buildStateReport({ endpointId, token, correlationToken, properties }) {
    return {
        context: { properties },
        event: {
            header: baseHeader('Alexa', 'StateReport', correlationToken),
            endpoint: {
                scope: { type: 'BearerToken', token },
                endpointId,
            },
            payload: {},
        },
    };
}

/**
 * Alexa.Authorization AcceptGrant.Response (sent once, right after
 * account linking completes).
 */
function buildAcceptGrantResponse() {
    return {
        event: {
            header: baseHeader('Alexa.Authorization', 'AcceptGrant.Response'),
            payload: {},
        },
    };
}

const ERROR_TYPES = Object.freeze({
    NO_SUCH_ENDPOINT: 'NO_SUCH_ENDPOINT',
    INVALID_VALUE: 'INVALID_VALUE',
    INVALID_DIRECTIVE: 'INVALID_DIRECTIVE',
    ENDPOINT_UNREACHABLE: 'ENDPOINT_UNREACHABLE',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
    INVALID_AUTHORIZATION_CREDENTIAL: 'INVALID_AUTHORIZATION_CREDENTIAL',
});

function buildErrorResponse({ endpointId, correlationToken, type = ERROR_TYPES.INTERNAL_ERROR, message = 'Unexpected error' }) {
    return {
        event: {
            header: baseHeader('Alexa', 'ErrorResponse', correlationToken),
            ...(endpointId ? { endpoint: { endpointId } } : {}),
            payload: { type, message },
        },
    };
}

/**
 * Builds the `properties` context array for a device's current known
 * state, using the row shape returned by deviceService.getDeviceStatus.
 */
function buildPropertiesFromState(state) {
    const now = new Date().toISOString();
    const properties = [];

    if (state?.power_state !== undefined && state?.power_state !== null) {
        properties.push({
            namespace: 'Alexa.PowerController',
            name: 'powerState',
            value: state.power_state ? 'ON' : 'OFF',
            timeOfSample: now,
            uncertaintyInMilliseconds: 500,
        });
    }

    if (state?.brightness !== undefined && state?.brightness !== null) {
        properties.push({
            namespace: 'Alexa.BrightnessController',
            name: 'brightness',
            value: state.brightness,
            timeOfSample: now,
            uncertaintyInMilliseconds: 500,
        });
    }

    if (state?.color_temperature !== undefined && state?.color_temperature !== null) {
        properties.push({
            namespace: 'Alexa.ColorTemperatureController',
            name: 'colorTemperatureInKelvin',
            value: state.color_temperature,
            timeOfSample: now,
            uncertaintyInMilliseconds: 500,
        });
    }

    if (state?.speed !== undefined && state?.speed !== null) {
        properties.push({
            namespace: 'Alexa.RangeController',
            instance: 'Fan.Speed',
            name: 'rangeValue',
            value: state.speed,
            timeOfSample: now,
            uncertaintyInMilliseconds: 500,
        });
    }

    properties.push({
        namespace: 'Alexa.EndpointHealth',
        name: 'connectivity',
        value: { value: state?.is_online ? 'OK' : 'UNREACHABLE' },
        timeOfSample: now,
        uncertaintyInMilliseconds: 500,
    });

    return properties;
}

module.exports = {
    buildDiscoveryResponse,
    buildControlResponse,
    buildStateReport,
    buildAcceptGrantResponse,
    buildErrorResponse,
    buildPropertiesFromState,
    ERROR_TYPES,
};
