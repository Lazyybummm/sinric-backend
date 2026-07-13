const bcrypt = require('bcrypt');
const pool = require('../database/pool');

/**
 * Loads an active OAuth client by client_id. Returns null if not found
 * or disabled - callers should treat that as "invalid_client".
 */
async function getClientById(clientId) {
    const result = await pool.query(
        `SELECT id, client_id, client_secret_hash, name, redirect_uris, scopes, is_active
         FROM oauth_clients
         WHERE client_id = $1 AND is_active = true`,
        [clientId]
    );
    return result.rows[0] || null;
}

/**
 * Validates client_id + client_secret (used on the /oauth/token endpoint,
 * where Alexa authenticates as a confidential client).
 */
async function validateClientCredentials(clientId, clientSecret) {
    const client = await getClientById(clientId);
    if (!client) return null;

    const valid = await bcrypt.compare(clientSecret, client.client_secret_hash);
    return valid ? client : null;
}

/**
 * Confirms a redirect_uri is on the client's allow-list.
 * This is a critical anti-phishing check in the Authorization Code flow.
 */
function isRedirectUriAllowed(client, redirectUri) {
    return Array.isArray(client.redirect_uris) && client.redirect_uris.includes(redirectUri);
}

module.exports = {
    getClientById,
    validateClientCredentials,
    isRedirectUriAllowed,
};
