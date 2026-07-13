const bcrypt = require('bcrypt');
const pool = require('../database/pool');
const env = require('../config/env');
const {
    generateAuthorizationCode,
    generateAccessToken,
    generateRefreshToken,
    addSeconds,
} = require('../oauth/tokenGenerator');
const { getClientById, validateClientCredentials, isRedirectUriAllowed } = require('../oauth/clientValidator');
const userService = require('./userService');

/**
 * Step 1 of the Authorization Code flow: user is already logged in
 * (via the existing session/JWT-backed web login), we mint a short-lived
 * code tied to that user + client + redirect_uri.
 */
async function createAuthorizationCode({ clientId, redirectUri, userId, scope }) {
    const client = await getClientById(clientId);
    if (!client) return { error: 'invalid_client' };
    if (!isRedirectUriAllowed(client, redirectUri)) return { error: 'invalid_redirect_uri' };

    const code = generateAuthorizationCode();
    const expiresAt = addSeconds(new Date(), env.OAUTH_AUTH_CODE_TTL_SECONDS);

    await pool.query(
        `INSERT INTO oauth_authorization_codes (code, client_id, user_id, redirect_uri, scope, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [code, clientId, userId, redirectUri, scope || 'smart_home', expiresAt]
    );

    return { error: null, code };
}

async function issueTokensForUser({ clientId, userId, scope }) {
    const accessToken = generateAccessToken();
    const refreshToken = generateRefreshToken();
    const accessExpires = addSeconds(new Date(), env.OAUTH_ACCESS_TOKEN_TTL_SECONDS);
    const refreshExpires = addSeconds(new Date(), env.OAUTH_REFRESH_TOKEN_TTL_SECONDS);

    await pool.query(
        `INSERT INTO oauth_access_tokens (token, client_id, user_id, scope, expires_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [accessToken, clientId, userId, scope, accessExpires]
    );

    await pool.query(
        `INSERT INTO oauth_refresh_tokens (token, client_id, user_id, scope, expires_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [refreshToken, clientId, userId, scope, refreshExpires]
    );

    return {
        access_token: accessToken,
        refresh_token: refreshToken,
        token_type: 'Bearer',
        expires_in: env.OAUTH_ACCESS_TOKEN_TTL_SECONDS,
        scope,
    };
}

/**
 * Step 2: exchange an authorization code for an access + refresh token.
 * Called from POST /oauth/token with grant_type=authorization_code.
 */
async function exchangeAuthorizationCode({ clientId, clientSecret, code, redirectUri }) {
    const client = await validateClientCredentials(clientId, clientSecret);
    if (!client) return { error: 'invalid_client' };

    const result = await pool.query(
        `SELECT code, client_id, user_id, redirect_uri, scope, is_used, expires_at
         FROM oauth_authorization_codes WHERE code = $1`,
        [code]
    );
    const row = result.rows[0];

    if (!row || row.client_id !== clientId) return { error: 'invalid_grant' };
    if (row.is_used) return { error: 'invalid_grant', message: 'Authorization code already used' };
    if (new Date(row.expires_at) < new Date()) return { error: 'invalid_grant', message: 'Authorization code expired' };
    if (row.redirect_uri !== redirectUri) return { error: 'invalid_grant', message: 'redirect_uri mismatch' };

    // Mark used immediately (codes are single-use).
    await pool.query('UPDATE oauth_authorization_codes SET is_used = true WHERE code = $1', [code]);

    const tokens = await issueTokensForUser({ clientId, userId: row.user_id, scope: row.scope });
    return { error: null, tokens };
}

/**
 * Refresh token rotation: every use of a refresh token issues a brand
 * new refresh token and revokes the old one, so a stolen-then-replayed
 * refresh token is detectable (its replacement will already exist).
 */
async function refreshAccessToken({ clientId, clientSecret, refreshToken }) {
    const client = await validateClientCredentials(clientId, clientSecret);
    if (!client) return { error: 'invalid_client' };

    const result = await pool.query(
        `SELECT token, client_id, user_id, scope, is_revoked, expires_at
         FROM oauth_refresh_tokens WHERE token = $1`,
        [refreshToken]
    );
    const row = result.rows[0];

    if (!row || row.client_id !== clientId) return { error: 'invalid_grant' };
    if (row.is_revoked) return { error: 'invalid_grant', message: 'Refresh token revoked' };
    if (new Date(row.expires_at) < new Date()) return { error: 'invalid_grant', message: 'Refresh token expired' };

    const newTokens = await issueTokensForUser({ clientId, userId: row.user_id, scope: row.scope });

    await pool.query(
        `UPDATE oauth_refresh_tokens SET is_revoked = true, replaced_by = $1 WHERE token = $2`,
        [newTokens.refresh_token, refreshToken]
    );

    return { error: null, tokens: newTokens };
}

async function revokeToken(token) {
    // A revoke request might target either an access or a refresh token;
    // per RFC 7009 we try both and don't leak which kind it was.
    await pool.query('UPDATE oauth_access_tokens SET is_revoked = true WHERE token = $1', [token]);
    await pool.query('UPDATE oauth_refresh_tokens SET is_revoked = true WHERE token = $1', [token]);
    return { error: null };
}

async function getUserInfoForToken(token) {
    const result = await pool.query(
        `SELECT u.id as sub, u.name, u.email, u.uid
         FROM oauth_access_tokens t
         JOIN users u ON u.id = t.user_id
         WHERE t.token = $1 AND t.is_revoked = false AND t.expires_at > now()`,
        [token]
    );
    return result.rows[0] || null;
}

module.exports = {
    createAuthorizationCode,
    exchangeAuthorizationCode,
    refreshAccessToken,
    revokeToken,
    getUserInfoForToken,
    // exposed for the /oauth/authorize login form
    verifyUserCredentials: async (email, password) => {
        const user = await userService.findByEmailWithPassword(email);
        if (!user) return null;
        const ok = await userService.verifyPassword(password, user.password_hash);
        return ok ? user : null;
    },
};
