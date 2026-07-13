const pool = require('../database/pool');

/**
 * Authenticates requests coming from Alexa/Lambda.
 *
 * Alexa never sends our JWT - it sends the OAuth2 access token obtained
 * during account linking (Authorization Code flow), as a Bearer token,
 * either in the Authorization header (for POST /api/alexa called
 * directly) or embedded in the directive's endpoint.scope /
 * payload.scope object (the standard Smart Home API shape). This
 * middleware supports both so alexaController can call it uniformly.
 *
 * On success it sets req.user to the same shape authenticateUser()
 * produces, so downstream code (commandService, deviceService) doesn't
 * need to know or care which auth method was used.
 */
async function loadUserForAccessToken(token) {
    const result = await pool.query(
        `SELECT u.id, u.name, u.email, u.phone_number, u.uid
         FROM oauth_access_tokens t
         JOIN users u ON u.id = t.user_id
         WHERE t.token = $1
           AND t.is_revoked = false
           AND t.expires_at > now()`,
        [token]
    );
    return result.rows[0] || null;
}

function extractTokenFromRequest(req) {
    // 1) Standard header, used when something calls POST /api/alexa directly.
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
        return header.split(' ')[1];
    }

    // 2) Alexa Smart Home directive shape: token lives inside the JSON body.
    const directive = req.body?.directive;
    const scope =
        directive?.endpoint?.scope ||
        directive?.payload?.scope ||
        directive?.payload?.grantee;

    if (scope?.type === 'BearerToken' && scope.token) {
        return scope.token;
    }

    return null;
}

const authenticateAlexaUser = async (req, res, next) => {
    try {
        const token = extractTokenFromRequest(req);
        if (!token) {
            return res.status(401).json({ error: 'Bearer access token required' });
        }

        const user = await loadUserForAccessToken(token);
        if (!user) {
            return res.status(401).json({ error: 'Invalid or expired access token' });
        }

        req.user = user;
        req.accessToken = token;
        next();
    } catch (error) {
        console.error('Alexa auth error:', error);
        res.status(500).json({ error: 'Alexa authentication failed' });
    }
};

module.exports = authenticateAlexaUser;
