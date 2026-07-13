const { dispatch } = require('../alexa/directiveHandlers');
const { buildErrorResponse, ERROR_TYPES } = require('../alexa/responseBuilders');

/**
 * POST /api/alexa
 *
 * AWS Lambda forwards the raw Alexa Smart Home directive here verbatim.
 * authenticateAlexaUser middleware has already validated the bearer
 * token (from directive.endpoint.scope or directive.payload.scope) and
 * populated req.user, so all that's left is dispatching by namespace.
 */
async function handleDirective(req, res) {
    const directive = req.body?.directive;

    if (!directive?.header?.namespace || !directive?.header?.name) {
        return res.status(400).json(
            buildErrorResponse({
                type: ERROR_TYPES.INVALID_DIRECTIVE,
                message: 'Malformed directive: missing header.namespace/name',
            })
        );
    }

    try {
        const response = await dispatch(directive, req.user);
        res.json(response);
    } catch (error) {
        console.error('Alexa directive error:', error);
        res.status(500).json(
            buildErrorResponse({
                endpointId: directive.endpoint?.endpointId,
                correlationToken: directive.header.correlationToken,
                type: ERROR_TYPES.INTERNAL_ERROR,
                message: 'Unexpected error handling directive',
            })
        );
    }
}

module.exports = { handleDirective };
