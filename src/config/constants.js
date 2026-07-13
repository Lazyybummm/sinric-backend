/**
 * Shared constants & enums used across the codebase.
 * Keeping these in one place avoids magic strings scattered everywhere,
 * which matters a lot once Alexa, the mobile app, and OAuth all need
 * to agree on the same vocabulary.
 */

const DEVICE_TYPES = Object.freeze({
    BULB: 'bulb',
    SWITCH: 'switch',
    FAN: 'fan',
    SENSOR: 'sensor',
    LOCK: 'lock',
    THERMOSTAT: 'thermostat',
    CAMERA: 'camera',
    PLUG: 'plug',
    LIGHT: 'light',
    UNKNOWN: 'unknown',
});

const CAPABILITIES = Object.freeze({
    POWER: 'power',
    TOGGLE: 'toggle',
    BRIGHTNESS: 'brightness',
    COLOR: 'color',
    COLOR_TEMPERATURE: 'color_temperature',
    SPEED: 'speed',
    TEMPERATURE: 'temperature',
    HUMIDITY: 'humidity',
    MOTION: 'motion',
    LOCK: 'lock',
    UNLOCK: 'unlock',
    MODE: 'mode',
    RECORDING: 'recording',
});

const DEFAULT_CAPABILITIES_BY_TYPE = Object.freeze({
    [DEVICE_TYPES.BULB]: [CAPABILITIES.POWER, CAPABILITIES.BRIGHTNESS, CAPABILITIES.COLOR, CAPABILITIES.COLOR_TEMPERATURE],
    [DEVICE_TYPES.SWITCH]: [CAPABILITIES.POWER, CAPABILITIES.TOGGLE],
    [DEVICE_TYPES.FAN]: [CAPABILITIES.POWER, CAPABILITIES.SPEED],
    [DEVICE_TYPES.SENSOR]: [CAPABILITIES.TEMPERATURE, CAPABILITIES.HUMIDITY, CAPABILITIES.MOTION],
    [DEVICE_TYPES.LOCK]: [CAPABILITIES.POWER, CAPABILITIES.LOCK, CAPABILITIES.UNLOCK],
    [DEVICE_TYPES.THERMOSTAT]: [CAPABILITIES.POWER, CAPABILITIES.TEMPERATURE, CAPABILITIES.MODE],
    [DEVICE_TYPES.CAMERA]: [CAPABILITIES.POWER, CAPABILITIES.MOTION, CAPABILITIES.RECORDING],
    [DEVICE_TYPES.PLUG]: [CAPABILITIES.POWER, CAPABILITIES.TOGGLE],
    [DEVICE_TYPES.LIGHT]: [CAPABILITIES.POWER, CAPABILITIES.BRIGHTNESS, CAPABILITIES.COLOR],
    [DEVICE_TYPES.UNKNOWN]: [CAPABILITIES.POWER],
});

// Alexa Smart Home namespaces this backend understands today.
// New namespaces (ThermostatController, SceneController, ...) can be
// added here later without touching the dispatch mechanism.
const ALEXA_NAMESPACES = Object.freeze({
    DISCOVERY: 'Alexa.Discovery',
    POWER_CONTROLLER: 'Alexa.PowerController',
    BRIGHTNESS_CONTROLLER: 'Alexa.BrightnessController',
    COLOR_CONTROLLER: 'Alexa.ColorController',
    COLOR_TEMPERATURE_CONTROLLER: 'Alexa.ColorTemperatureController',
    RANGE_CONTROLLER: 'Alexa.RangeController', // used for fan speed
    ALEXA: 'Alexa', // ReportState / generic responses
    AUTHORIZATION: 'Alexa.Authorization',
});

const OAUTH_GRANT_TYPES = Object.freeze({
    AUTHORIZATION_CODE: 'authorization_code',
    REFRESH_TOKEN: 'refresh_token',
});

module.exports = {
    DEVICE_TYPES,
    CAPABILITIES,
    DEFAULT_CAPABILITIES_BY_TYPE,
    ALEXA_NAMESPACES,
    OAUTH_GRANT_TYPES,
};
