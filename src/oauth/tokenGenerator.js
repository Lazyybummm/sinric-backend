const crypto = require('crypto');

/**
 * Cryptographically secure, URL-safe random tokens for OAuth
 * authorization codes, access tokens, and refresh tokens.
 */
function generateToken(byteLength = 32) {
    return crypto.randomBytes(byteLength).toString('base64url');
}

function generateAuthorizationCode() {
    return `ac_${generateToken(24)}`;
}

function generateAccessToken() {
    return `at_${generateToken(32)}`;
}

function generateRefreshToken() {
    return `rt_${generateToken(32)}`;
}

function addSeconds(date, seconds) {
    return new Date(date.getTime() + seconds * 1000);
}

module.exports = {
    generateToken,
    generateAuthorizationCode,
    generateAccessToken,
    generateRefreshToken,
    addSeconds,
};
