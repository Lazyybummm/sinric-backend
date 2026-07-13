# Smart Home Backend — Mobile App + Amazon Alexa

Single Node.js/Express backend that serves **both** the mobile app and the
**Amazon Alexa Smart Home Skill**, with MQTT as the single source of truth
for talking to ESP32 devices. No existing API, MQTT topic, or database
column was changed — this is a refactor + extension.

## What changed vs. the original monolith

| | Before | After |
|---|---|---|
| Structure | one `index.js` | `src/{routes,controllers,services,middleware,...}` |
| Mobile app auth | JWT | JWT (unchanged) |
| Device auth | device secret headers | device secret headers (unchanged) |
| Alexa auth | — | OAuth2 Bearer token (new) |
| Command path | inline in route handler | `services/commandService.js` — **one function**, called by both the mobile HTTP route and every Alexa control directive |
| MQTT | inline `mqttClient` | `mqtt/mqttService.js` — one connection, one `publishCommand()` |

Nothing about the wire format changed: the topic is still
`devices/<deviceId>/commands` and the payload shape is unchanged, so the
ESP32 firmware needs **zero changes**.

## Folder structure

```
src/
  app.js                  # express app assembly (routes + middleware)
  server.js               # process entry point (listen, MQTT connect, shutdown)
  config/
    env.js                # validated environment variables
    constants.js           # device types, capabilities, Alexa namespaces, enums
  database/
    pool.js
    migrations/
      001_oauth_tables.sql
  mqtt/
    mqttService.js        # THE only file that touches the MQTT client
  middleware/
    authenticateUser.js    # JWT (mobile app)
    authenticateDevice.js  # device secret (ESP32)
    authenticateAlexaUser.js # OAuth bearer token (Alexa)
    errorHandler.js
    rateLimiter.js
  services/
    userService.js
    deviceService.js
    commandService.js     # THE only file that sends a device command
    oauthService.js
  oauth/
    tokenGenerator.js
    clientValidator.js
  alexa/
    capabilityMapper.js    # DB capability <-> Alexa interface translation
    responseBuilders.js    # Discovery/Control/StateReport/Error responses
    directiveHandlers.js   # dispatch table: namespace -> handler
  controllers/
    authController.js, userController.js, deviceController.js,
    deviceRegistrationController.js, oauthController.js, alexaController.js
  routes/
    authRoutes.js, userRoutes.js, deviceRoutes.js,
    deviceRegistrationRoutes.js, oauthRoutes.js, alexaRoutes.js,
    userinfoRoutes.js, healthRoutes.js
  lambda/
    index.js               # AWS Lambda handler, deployed separately
scripts/
  run-migrations.js
postman/
  smart-home-backend.postman_collection.json
```

## Architecture

```mermaid
flowchart TB
    subgraph Client Apps
        Mobile[Mobile App]
        AlexaApp[Alexa App - Account Linking]
    end

    subgraph AWS
        Skill[Alexa Smart Home Skill]
        Lambda[AWS Lambda\nsrc/lambda/index.js]
    end

    subgraph Backend[Express Backend]
        API[REST API\n/api/*]
        OAuth[OAuth2 Server\n/oauth/*]
        AlexaAPI[POST /api/alexa]
        Cmd[commandService.sendCommand]
        MQTTSvc[mqttService]
    end

    DB[(PostgreSQL)]
    Broker[[MQTT Broker - EMQX]]
    ESP32((ESP32 Device))

    Mobile -->|JWT| API
    API --> Cmd
    AlexaApp -->|Authorization Code Flow| OAuth
    OAuth --> DB
    Skill --> Lambda
    Lambda -->|Bearer token + directive| AlexaAPI
    AlexaAPI --> Cmd
    Cmd --> MQTTSvc
    Cmd --> DB
    MQTTSvc --> Broker
    Broker --> ESP32
    ESP32 -->|state/heartbeat| API
    API --> DB
```

The key property: **`commandService.sendCommand()` is the only place that
publishes an MQTT command**, whether the trigger was a phone tap or "Alexa,
turn on the kitchen light."

## Sequence: Alexa turns on a light

```mermaid
sequenceDiagram
    participant U as User (voice)
    participant A as Alexa
    participant L as AWS Lambda
    participant B as Backend (/api/alexa)
    participant Auth as authenticateAlexaUser
    participant D as directiveHandlers
    participant C as commandService
    participant M as MQTT Broker
    participant E as ESP32

    U->>A: "Alexa, turn on kitchen light"
    A->>L: PowerController.TurnOn directive
    L->>B: POST /api/alexa (directive + bearer token)
    B->>Auth: validate oauth_access_tokens
    Auth-->>B: req.user
    B->>D: dispatch(directive, user)
    D->>C: sendCommand({deviceId, userId, action:'power', value:true, source:'alexa'})
    C->>M: publish devices/<id>/commands
    C-->>D: {error: null, command}
    D-->>B: Alexa Response envelope (context.properties)
    B-->>L: 200 JSON
    L-->>A: response
    A-->>U: "OK"
    M->>E: command delivered
    E->>B: POST /api/device/state (async confirmation)
```

## Sequence: Alexa account linking (OAuth2)

```mermaid
sequenceDiagram
    participant U as User
    participant A as Alexa App
    participant B as Backend

    U->>A: Tap "Link Account"
    A->>B: GET /oauth/authorize?client_id=...&redirect_uri=...&state=...
    B-->>U: Login form (email/password)
    U->>B: POST /oauth/authorize (credentials)
    B->>B: verify user, create authorization_code
    B-->>A: 302 redirect_uri?code=...&state=...
    A->>B: POST /oauth/token (grant_type=authorization_code, client creds)
    B-->>A: access_token, refresh_token
    A->>B: POST /api/alexa (Alexa.Authorization AcceptGrant)
    B-->>A: AcceptGrant.Response
```

## OAuth2 endpoints

| Endpoint | Purpose |
|---|---|
| `GET /oauth/authorize` | Renders login form for Alexa's account-linking webview |
| `POST /oauth/authorize` | Verifies credentials, issues authorization code, redirects |
| `POST /oauth/token` | Exchanges code or refresh_token for access/refresh tokens (rotates refresh tokens) |
| `POST /oauth/revoke` | Revokes an access or refresh token (RFC 7009) |
| `GET /userinfo` | Returns basic user identity for a valid bearer token |

Alexa is registered as a **confidential OAuth client** (`oauth_clients`
table) with `client_id`/`client_secret` and an allow-listed set of
`redirect_uris` (Amazon's `layla`/`pitangui`/`alexa.amazon.co.jp`
domains for your vendor ID).

## Alexa Smart Home directive support

| Namespace | Directives | Maps to command |
|---|---|---|
| `Alexa.Discovery` | `Discover` | `deviceService.getUserDevices` |
| `Alexa.Authorization` | `AcceptGrant` | acknowledgment only |
| `Alexa.PowerController` | `TurnOn`/`TurnOff` | `action: power` |
| `Alexa.BrightnessController` | `SetBrightness`/`AdjustBrightness` | `action: brightness` |
| `Alexa.ColorController` | `SetColor` | `action: color` |
| `Alexa.ColorTemperatureController` | `SetColorTemperature` | `action: color_temperature` |
| `Alexa.RangeController` (`Fan.Speed`) | `SetRangeValue`/`AdjustRangeValue` | `action: speed` |
| `Alexa` | `ReportState` | reads `device_states` |

Adding **Thermostat**, **Scenes**, **Groups**, etc. later means: one entry
in `alexa/capabilityMapper.js`, one branch in `alexa/directiveHandlers.js`
dispatch table. No other file needs to change.

## Environment setup

```bash
cp .env.example .env
# fill in DATABASE_URL, JWT_SECRET, DEVICE_SECRET, MQTT_* (same as before)
npm install
npm run migrate      # adds oauth_clients / oauth_authorization_codes /
                      # oauth_access_tokens / oauth_refresh_tokens - additive only
npm start
```

### Register the Alexa skill as an OAuth client

```bash
node -e "require('bcrypt').hash('YOUR_CLIENT_SECRET', 10).then(console.log)"
```

Then insert into `oauth_clients` (see the commented-out `INSERT` at the
bottom of `src/database/migrations/001_oauth_tables.sql`), using your
Alexa vendor ID's redirect URIs (found in the Alexa developer console
under Account Linking).

## Deployment steps

1. Deploy the Express backend (unchanged deployment target — same
   Node.js host/PM2/Docker setup you already use).
2. Run `npm run migrate` once against production Postgres.
3. Insert the Alexa OAuth client row (see above).
4. In the Alexa developer console, under **Account Linking**:
   - Authorization URI: `https://api.yourdomain.com/oauth/authorize`
   - Access Token URI: `https://api.yourdomain.com/oauth/token`
   - Client ID / Secret: the ones you generated
   - Scope: `smart_home`
5. Deploy `src/lambda/index.js` as an AWS Lambda function:
   - Runtime: Node.js 18+
   - Env vars: `BACKEND_URL=https://api.yourdomain.com/api/alexa`,
     optionally `LAMBDA_SHARED_SECRET`
   - Trigger: Alexa Smart Home, paste the Lambda ARN into the skill's
     Smart Home service endpoint.
6. In the Alexa app, link the account and say "Alexa, discover devices."

## Testing instructions

```bash
# Health check
curl http://localhost:3000/health

# Existing mobile flows (unchanged)
curl -X POST http://localhost:3000/api/auth/signup -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"[email protected]","password":"secret123"}'

# OAuth2 - authorization code flow (manual browser test)
open "http://localhost:3000/oauth/authorize?response_type=code&client_id=alexa-smart-home-skill&redirect_uri=https://example.com/cb&state=xyz"

# Token exchange
curl -X POST http://localhost:3000/oauth/token \
  -d "grant_type=authorization_code&code=AC_CODE&redirect_uri=https://example.com/cb&client_id=alexa-smart-home-skill&client_secret=YOUR_SECRET"

# Simulate an Alexa Discovery directive against the backend directly
curl -X POST http://localhost:3000/api/alexa \
  -H "Content-Type: application/json" \
  -d '{
    "directive": {
      "header": {"namespace":"Alexa.Discovery","name":"Discover","payloadVersion":"3","messageId":"msg-1"},
      "payload": {"scope": {"type":"BearerToken","token":"YOUR_ACCESS_TOKEN"}}
    }
  }'
```

Import `postman/smart-home-backend.postman_collection.json` into Postman
for the full request set (existing APIs + OAuth2 + Alexa directives),
with a collection variable `{{base_url}}` and `{{jwt_token}}`.

## Security

- **Helmet** — sensible HTTP security headers.
- **express-rate-limit** — general API limiter + a stricter limiter on
  auth/OAuth endpoints.
- **OAuth2** — authorization codes are single-use and short-lived (5
  min default); refresh tokens rotate on every use (old one is marked
  revoked and linked via `replaced_by`, so replay is detectable).
- Client secrets are stored **bcrypt-hashed**, same as user passwords.
- All new SQL is parameterized (`$1, $2, ...`) — no string concatenation.

## Future features (designed for, not built yet)

The dispatch-table + service-layer structure makes these additive:

- **Thermostat / Scenes / Groups / Rooms** — new Alexa namespace +
  new `mapDirectiveToCommand` branch.
- **Matter / Google Home / Apple HomeKit** — new controller/route file
  reusing `commandService` and `deviceService`, same as Alexa's does.
- **OTA** — new device-initiated route in `deviceRegistrationRoutes.js`.
- **Push notifications** — subscribe a notification service to the
  same `command_logs`/`activity_logs` writes in `commandService`.
- **Voice history** — already logged implicitly via `activity_logs`
  with `source: 'alexa'`.
