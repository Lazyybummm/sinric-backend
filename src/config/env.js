require('dotenv').config();

/**
 * Centralised, validated environment configuration.
 * Import this instead of touching process.env directly anywhere else
 * in the codebase so we have one place that knows what's required.
 */
function required(name, fallback) {
    const value = process.env[name] ?? fallback;
    if (value === undefined) {
        // Fail loud at boot rather than silently misbehaving at 2am.
        console.error(`❌ Missing required env var: ${name}`);
        process.exit(1);
    }
    return value;
}

module.exports = {
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: parseInt(process.env.PORT || '3000', 10),
    HOST: process.env.HOST || '0.0.0.0',
    PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL || 'http://localhost:3000',

    DATABASE_URL: required('DATABASE_URL'),

    JWT_SECRET: required('JWT_SECRET'),
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',

    BCRYPT_SALT_ROUNDS: parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10),

    DEVICE_SECRET: required('DEVICE_SECRET'),

    MQTT_HOST: required('MQTT_HOST'),
    MQTT_PORT: parseInt(process.env.MQTT_PORT || '1883', 10),
    MQTT_USER: process.env.MQTT_USER,
    MQTT_PASS: process.env.MQTT_PASS,
    MQTT_PROTOCOL: process.env.MQTT_PROTOCOL || 'mqtt',

    // OAuth2 (used for Alexa account linking)
    OAUTH_ACCESS_TOKEN_TTL_SECONDS: parseInt(process.env.OAUTH_ACCESS_TOKEN_TTL_SECONDS || '3600', 10),
    OAUTH_REFRESH_TOKEN_TTL_SECONDS: parseInt(process.env.OAUTH_REFRESH_TOKEN_TTL_SECONDS || String(60 * 60 * 24 * 30), 10),
    OAUTH_AUTH_CODE_TTL_SECONDS: parseInt(process.env.OAUTH_AUTH_CODE_TTL_SECONDS || '300', 10),

    // Alexa / Lambda
    ALEXA_LAMBDA_SHARED_SECRET: process.env.ALEXA_LAMBDA_SHARED_SECRET || null,

    RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
    RATE_LIMIT_MAX: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
};
