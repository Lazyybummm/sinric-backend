const logger = require('../utils/logger');

/**
 * Last-resort error handler. Individual routes still catch and format
 * their own errors (to preserve exact existing response shapes); this
 * only catches anything that slips through.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
    logger.error('Unhandled error:', err);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: 'Internal server error' });
}

module.exports = errorHandler;
