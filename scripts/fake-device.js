/**
 * fake-device.js
 *
 * Simulates a single ESP32 device: subscribes to its MQTT commands
 * topic, logs every command it receives, and (optionally) reports the
 * resulting state back to the backend via POST /api/device/state -
 * exactly like real firmware would - so you can watch power_state
 * actually flip in Postgres.
 *
 * Usage:
 *   node fake-device.js <device_id>
 *
 * Example:
 *   node fake-device.js "AA:BB:CC:DD:EE:FF"
 *
 * Requires:
 *   npm install mqtt
 */

const mqtt = require('mqtt');

// ---- Fill these in to match your real setup ----
const MQTT_HOST = 'mqtt.gridsphere.in';
const MQTT_PORT = 1883;
const MQTT_USER = 'esp8266';
const MQTT_PASS = 'strongpassword123';

const BACKEND_URL = 'https://marvinno.gridsphere.in';
const DEVICE_SECRET = 'your_device_secret_key_123'; // must match your backend's DEVICE_SECRET

// Set to false if you only want to log commands, without reporting
// state back to the backend (i.e. without closing the loop).
const REPORT_STATE_BACK = true;
// -------------------------------------------------

const deviceId = process.argv[2];
if (!deviceId) {
    console.error('Usage: node fake-device.js <device_id>');
    process.exit(1);
}

const topic = `devices/${deviceId}/commands`;

// In-memory fake device state, just so we can print before/after.
let state = { power_state: false, brightness: 100 };

console.log(`🔌 Simulating device: ${deviceId}`);
console.log(`📡 Connecting to mqtt://${MQTT_HOST}:${MQTT_PORT} ...`);

const client = mqtt.connect({
    host: MQTT_HOST,
    port: MQTT_PORT,
    username: MQTT_USER,
    password: MQTT_PASS,
    protocol: 'mqtt',
});

client.on('connect', () => {
    console.log('✅ MQTT connected');
    client.subscribe(topic, { qos: 1 }, (err) => {
        if (err) {
            console.error('❌ Subscribe failed:', err);
            process.exit(1);
        }
        console.log(`👂 Subscribed to: ${topic}`);
        console.log('Waiting for commands... (Ctrl+C to stop)\n');
    });
});

client.on('message', async (receivedTopic, payload) => {
    const now = new Date().toISOString();
    console.log(`\n[${now}] 📥 Command received on ${receivedTopic}`);

    let command;
    try {
        command = JSON.parse(payload.toString());
        console.log('   Payload:', JSON.stringify(command));
    } catch (err) {
        console.error('   ❌ Payload was not valid JSON:', payload.toString());
        return;
    }

    applyCommand(command);
    console.log('   🔧 New simulated state:', JSON.stringify(state));

    if (REPORT_STATE_BACK) {
        await reportStateToBackend();
    }
});

client.on('error', (err) => console.error('❌ MQTT error:', err));
client.on('reconnect', () => console.log('🔄 MQTT reconnecting...'));
client.on('close', () => console.log('🔌 MQTT connection closed'));

function applyCommand(command) {
    switch (command.action) {
        case 'power':
            state.power_state = Boolean(command.value);
            break;
        case 'brightness':
            state.brightness = Number(command.value);
            break;
        case 'brightness_delta':
            state.brightness = Math.max(0, Math.min(100, state.brightness + Number(command.value || 0)));
            break;
        default:
            console.log(`   ⚠️  Unrecognized action "${command.action}" - state unchanged`);
    }
}

async function reportStateToBackend() {
    try {
        const res = await fetch(`${BACKEND_URL}/api/device/state`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Device-Id': deviceId,
                'X-Device-Secret': DEVICE_SECRET,
            },
            body: JSON.stringify(state),
        });

        const text = await res.text();
        if (!res.ok) {
            console.error(`   ❌ Backend rejected state report (HTTP ${res.status}):`, text);
            return;
        }
        console.log('   ✅ State reported back to backend:', text);
    } catch (err) {
        console.error('   ❌ Failed to report state to backend:', err.message);
    }
}

process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down fake device...');
    client.end();
    process.exit(0);
});