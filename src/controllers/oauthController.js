const oauthService = require('../services/oauthService');
const { getClientById, isRedirectUriAllowed } = require('../oauth/clientValidator');
const { OAUTH_GRANT_TYPES } = require('../config/constants');

/**
 * GET /oauth/authorize?response_type=code&client_id=...&redirect_uri=...&state=...
 *
 * This is what Alexa's "Link Account" button opens in a webview.
 * We render a minimal login form; on submit (POST, same path) we verify
 * the user's existing app credentials and mint an authorization code.
 *
 * NOTE: this intentionally reuses the SAME users/password_hash table as
 * the mobile app login - there is only one account system.
 */
async function showAuthorizePage(req, res) {
    const { response_type, client_id, redirect_uri, state, scope } = req.query;

    if (response_type !== 'code') {
        return res.status(400).send('Unsupported response_type. Only "code" is supported.');
    }

    const client = await getClientById(client_id);
    if (!client) {
        return res.status(400).send('Unknown client_id.');
    }
    if (!isRedirectUriAllowed(client, redirect_uri)) {
        return res.status(400).send('redirect_uri is not registered for this client.');
    }

    // Minimal, dependency-free login page. Replace with your real
    // web app's login screen if you have one - the important part is
    // that it posts back to this same endpoint with email/password.
    res.set('Content-Type', 'text/html');
    res.send(`
        <!DOCTYPE html>
        <html>
        <head><title>Link your Smart Home account</title></head>
        <body style="font-family: sans-serif; max-width: 360px; margin: 60px auto;">
            <h2>Link your account</h2>
            <p>Sign in to allow <strong>${client.name}</strong> to control your devices.</p>
            <form method="POST" action="/oauth/authorize">
                <input type="hidden" name="client_id" value="${client_id}" />
                <input type="hidden" name="redirect_uri" value="${redirect_uri}" />
                <input type="hidden" name="state" value="${state || ''}" />
                <input type="hidden" name="scope" value="${scope || 'smart_home'}" />
                <label>Email<br/><input type="email" name="email" required style="width:100%;padding:8px;margin:6px 0;" /></label><br/>
                <label>Password<br/><input type="password" name="password" required style="width:100%;padding:8px;margin:6px 0;" /></label><br/>
                <button type="submit" style="width:100%;padding:10px;margin-top:12px;">Sign in & Link</button>
            </form>
        </body>
        </html>
    `);
}

/**
 * POST /oauth/authorize - handles the login form submission above.
 */
async function submitAuthorizePage(req, res) {
    const { client_id, redirect_uri, state, scope, email, password } = req.body;

    const client = await getClientById(client_id);
    if (!client || !isRedirectUriAllowed(client, redirect_uri)) {
        return res.status(400).send('Invalid client or redirect_uri.');
    }

    const user = await oauthService.verifyUserCredentials(email, password);
    if (!user) {
        return res.status(401).send('Invalid email or password. Please go back and try again.');
    }

    const result = await oauthService.createAuthorizationCode({
        clientId: client_id,
        redirectUri: redirect_uri,
        userId: user.id,
        scope,
    });

    if (result.error) {
        return res.status(400).send(`Authorization failed: ${result.error}`);
    }

    const redirectUrl = new URL(redirect_uri);
    redirectUrl.searchParams.set('code', result.code);
    if (state) redirectUrl.searchParams.set('state', state);

    res.redirect(302, redirectUrl.toString());
}

/**
 * POST /oauth/token
 * Supports grant_type=authorization_code and grant_type=refresh_token.
 * Client authenticates via client_id/client_secret in the body (or
 * HTTP Basic auth, both are standard for confidential clients).
 */
async function token(req, res) {
    const basicAuth = parseBasicAuth(req.headers.authorization);
    const client_id = req.body.client_id || basicAuth?.client_id;
    const client_secret = req.body.client_secret || basicAuth?.client_secret;
    const { grant_type } = req.body;

    if (!client_id || !client_secret) {
        return res.status(401).json({ error: 'invalid_client', error_description: 'Client authentication required' });
    }

    if (grant_type === OAUTH_GRANT_TYPES.AUTHORIZATION_CODE) {
        const { code, redirect_uri } = req.body;
        if (!code || !redirect_uri) {
            return res.status(400).json({ error: 'invalid_request', error_description: 'code and redirect_uri are required' });
        }

        const result = await oauthService.exchangeAuthorizationCode({ clientId: client_id, clientSecret: client_secret, code, redirectUri: redirect_uri });
        if (result.error) return res.status(400).json({ error: result.error, error_description: result.message });

        return res.json(result.tokens);
    }

    if (grant_type === OAUTH_GRANT_TYPES.REFRESH_TOKEN) {
        const { refresh_token } = req.body;
        if (!refresh_token) {
            return res.status(400).json({ error: 'invalid_request', error_description: 'refresh_token is required' });
        }

        const result = await oauthService.refreshAccessToken({ clientId: client_id, clientSecret: client_secret, refreshToken: refresh_token });
        if (result.error) return res.status(400).json({ error: result.error, error_description: result.message });

        return res.json(result.tokens);
    }

    return res.status(400).json({ error: 'unsupported_grant_type' });
}

/**
 * POST /oauth/revoke (RFC 7009)
 */
async function revoke(req, res) {
    const { token: tokenToRevoke } = req.body;
    if (!tokenToRevoke) {
        return res.status(400).json({ error: 'invalid_request', error_description: 'token is required' });
    }
    await oauthService.revokeToken(tokenToRevoke);
    // Per RFC 7009, revoke always returns 200 even if the token was unknown.
    res.status(200).json({ message: 'Token revoked' });
}

/**
 * GET /userinfo - simple OIDC-flavoured identity endpoint, handy for
 * debugging account linking and for any future non-Alexa OAuth client.
 */
async function userinfo(req, res) {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'invalid_token' });
    }
    const token = authHeader.split(' ')[1];
    const info = await oauthService.getUserInfoForToken(token);
    if (!info) return res.status(401).json({ error: 'invalid_token' });

    res.json(info);
}

function parseBasicAuth(header) {
    if (!header?.startsWith('Basic ')) return null;
    const decoded = Buffer.from(header.split(' ')[1], 'base64').toString('utf8');
    const [client_id, client_secret] = decoded.split(':');
    return { client_id, client_secret };
}

module.exports = { showAuthorizePage, submitAuthorizePage, token, revoke, userinfo };
