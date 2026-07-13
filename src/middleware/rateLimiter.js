const rateLimit = require('express-rate-limit');
const env = require('../config/env');

/**
 * General-purpose API limiter. Kept generous by default so it doesn't
 * interfere with existing mobile-app traffic; tune via env vars.
 */
const apiLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
});

/**
 * Tighter limiter for auth-sensitive endpoints (login/signup/token)
 * to slow down credential stuffing / brute force attempts.
 */
const authLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: Math.max(10, Math.floor(env.RATE_LIMIT_MAX / 5)),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts, please try again later.' },
});

module.exports = { apiLimiter, authLimiter };
