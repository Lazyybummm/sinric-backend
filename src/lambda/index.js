/**
 * AWS Lambda handler for the Alexa Smart Home Skill.
 *
 * This is intentionally "dumb": the skill invokes this Lambda with the
 * raw directive, and all it does is forward that directive to
 * POST /api/alexa on the backend and return whatever comes back.
 * ALL business logic (discovery, command handling, state reporting,
 * error mapping) lives in the backend, in src/alexa/*, so there is a
 * single implementation shared with the mobile app's command path.
 *
 * Environment variables (set in the Lambda console):
 *   BACKEND_URL              e.g. https://api.yourdomain.com/api/alexa
 *   LAMBDA_SHARED_SECRET     optional - sent as X-Lambda-Secret header,
 *                            checked against ALEXA_LAMBDA_SHARED_SECRET
 *                            on the backend if you want an extra layer
 *                            of trust beyond the OAuth bearer token.
 *
 * Deploy: zip this file (+ node_modules if you add deps) and upload as
 * the Lambda function code, trigger = Alexa Smart Home.
 */

const https = require('https');
const http = require('http');
const { URL } = require('url');

const BACKEND_URL = process.env.BACKEND_URL;
const LAMBDA_SHARED_SECRET = process.env.LAMBDA_SHARED_SECRET;

exports.handler = async (event) => {
    // The Alexa.Authorization AcceptGrant directive and every control/
    // discovery directive share the same envelope shape, so we forward
    // the whole `event` (which IS the directive envelope) unmodified.
    const body = JSON.stringify(event);

    const response = await forward(BACKEND_URL, body);

    // response is already a full Alexa response envelope built by the
    // backend (buildDiscoveryResponse / buildControlResponse / etc) -
    // return it to Alexa as-is.
    return response;
};

function forward(targetUrl, body) {
    return new Promise((resolve, reject) => {
        const url = new URL(targetUrl);
        const client = url.protocol === 'https:' ? https : http;

        const headers = {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
        };
        if (LAMBDA_SHARED_SECRET) {
            headers['X-Lambda-Secret'] = LAMBDA_SHARED_SECRET;
        }

        const req = client.request(
            {
                hostname: url.hostname,
                port: url.port || (url.protocol === 'https:' ? 443 : 80),
                path: url.pathname + url.search,
                method: 'POST',
                headers,
            },
            (res) => {
                let data = '';
                res.on('data', (chunk) => (data += chunk));
                res.on('end', () => {
                    try {
                        resolve(JSON.parse(data));
                    } catch (err) {
                        reject(new Error(`Backend returned non-JSON response: ${data}`));
                    }
                });
            }
        );

        req.on('error', reject);
        req.write(body);
        req.end();
    });
}
