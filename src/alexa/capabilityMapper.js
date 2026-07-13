const { CAPABILITIES, ALEXA_NAMESPACES } = require('../config/constants');

/**
 * Given the capability list stored in device_capabilities for a device,
 * build the array of Alexa "capabilities" objects expected by the
 * Discovery response. Extending support for a new capability later is
 * just adding a branch here - no other file needs to change.
 */
function buildAlexaCapabilities(capabilityNames = []) {
    const caps = [
        // Every endpoint must report Alexa (base) capability.
        { type: 'AlexaInterface', interface: 'Alexa', version: '3' },
    ];

    const names = new Set(capabilityNames.filter(Boolean));

    if (names.has(CAPABILITIES.POWER) || names.has(CAPABILITIES.TOGGLE)) {
        caps.push({
            type: 'AlexaInterface',
            interface: ALEXA_NAMESPACES.POWER_CONTROLLER,
            version: '3',
            properties: {
                supported: [{ name: 'powerState' }],
                proactivelyReported: false,
                retrievable: true,
            },
        });
    }

    if (names.has(CAPABILITIES.BRIGHTNESS)) {
        caps.push({
            type: 'AlexaInterface',
            interface: ALEXA_NAMESPACES.BRIGHTNESS_CONTROLLER,
            version: '3',
            properties: {
                supported: [{ name: 'brightness' }],
                proactivelyReported: false,
                retrievable: true,
            },
        });
    }

    if (names.has(CAPABILITIES.COLOR)) {
        caps.push({
            type: 'AlexaInterface',
            interface: ALEXA_NAMESPACES.COLOR_CONTROLLER,
            version: '3',
            properties: {
                supported: [{ name: 'color' }],
                proactivelyReported: false,
                retrievable: true,
            },
        });
    }

    if (names.has(CAPABILITIES.COLOR_TEMPERATURE)) {
        caps.push({
            type: 'AlexaInterface',
            interface: ALEXA_NAMESPACES.COLOR_TEMPERATURE_CONTROLLER,
            version: '3',
            properties: {
                supported: [{ name: 'colorTemperatureInKelvin' }],
                proactivelyReported: false,
                retrievable: true,
            },
        });
    }

    if (names.has(CAPABILITIES.SPEED)) {
        // Fan speed is modelled as a RangeController instance named "Speed".
        caps.push({
            type: 'AlexaInterface',
            interface: ALEXA_NAMESPACES.RANGE_CONTROLLER,
            instance: 'Fan.Speed',
            version: '3',
            properties: {
                supported: [{ name: 'rangeValue' }],
                proactivelyReported: false,
                retrievable: true,
            },
            capabilityResources: {
                friendlyNames: [{ '@type': 'text', value: { text: 'Speed', locale: 'en-US' } }],
            },
            configuration: {
                supportedRange: { minimumValue: 1, maximumValue: 100, precision: 1 },
            },
        });
    }

    return caps;
}

/**
 * Maps a device_type -> Alexa displayCategories, used in Discovery.
 */
function mapDisplayCategories(deviceType) {
    const map = {
        bulb: ['LIGHT'],
        light: ['LIGHT'],
        switch: ['SWITCH'],
        plug: ['SMARTPLUG'],
        fan: ['FAN'],
        thermostat: ['THERMOSTAT'],
        lock: ['SMARTLOCK'],
        camera: ['CAMERA'],
        sensor: ['SENSOR'],
        unknown: ['OTHER'],
    };
    return map[deviceType] || ['OTHER'];
}

/**
 * Maps an incoming Alexa directive (namespace + name + payload) to the
 * internal { action, value } shape that commandService/MQTT already
 * understands, so we never invent a second command vocabulary.
 */
function mapDirectiveToCommand(namespace, name, payload) {
    switch (namespace) {
        case ALEXA_NAMESPACES.POWER_CONTROLLER:
            return { action: 'power', value: name === 'TurnOn' };

        case ALEXA_NAMESPACES.BRIGHTNESS_CONTROLLER:
            if (name === 'SetBrightness') return { action: 'brightness', value: payload.brightness };
            if (name === 'AdjustBrightness') return { action: 'brightness_delta', value: payload.brightnessDelta };
            break;

        case ALEXA_NAMESPACES.COLOR_CONTROLLER:
            if (name === 'SetColor') return { action: 'color', value: payload.color };
            break;

        case ALEXA_NAMESPACES.COLOR_TEMPERATURE_CONTROLLER:
            if (name === 'SetColorTemperature') {
                return { action: 'color_temperature', value: payload.colorTemperatureInKelvin };
            }
            break;

        case ALEXA_NAMESPACES.RANGE_CONTROLLER:
            if (name === 'SetRangeValue') return { action: 'speed', value: payload.rangeValue };
            if (name === 'AdjustRangeValue') return { action: 'speed_delta', value: payload.rangeValueDelta };
            break;

        default:
            break;
    }
    return { action: null, value: undefined };
}

module.exports = { buildAlexaCapabilities, mapDisplayCategories, mapDirectiveToCommand };
