const { DEFAULT_CAPABILITIES_BY_TYPE, CAPABILITIES } = require('../config/constants');

/**
 * Returns the default capability list for a given device type.
 * Identical behaviour to the original getDefaultCapabilities() in index.js.
 */
function getDefaultCapabilities(deviceType) {
    return DEFAULT_CAPABILITIES_BY_TYPE[deviceType] || [CAPABILITIES.POWER];
}

module.exports = { getDefaultCapabilities };
