/**
 * Minimal structured logger. Swap the implementation for pino/winston
 * later without touching call sites elsewhere in the app.
 */
function timestamp() {
    return new Date().toISOString();
}

module.exports = {
    info: (...args) => console.log(`[${timestamp()}] ℹ️`, ...args),
    warn: (...args) => console.warn(`[${timestamp()}] ⚠️`, ...args),
    error: (...args) => console.error(`[${timestamp()}] ❌`, ...args),
};
