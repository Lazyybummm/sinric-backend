const createApp = require('./app');
const env = require('./config/env');
const mqttService = require('./mqtt/mqttService');
const pool = require('./database/pool');
const logger = require('./utils/logger');
const { getLocalIP } = require('./utils/network');

const app = createApp();

// Connect to MQTT on startup (same behaviour as the original monolith).
mqttService.connect();

const server = app.listen(env.PORT, env.HOST, () => {
    const localIP = getLocalIP();
    console.log('═══════════════════════════════════════════');
    console.log('🚀 Server started successfully!');
    console.log('═══════════════════════════════════════════');
    console.log(`📡 Listening on: ${env.HOST}:${env.PORT}`);
    console.log(`🌐 Local access: http://localhost:${env.PORT}`);
    console.log(`📱 Network access: http://${localIP}:${env.PORT}`);
    console.log(`📋 Health check: http://${localIP}:${env.PORT}/health`);
    console.log(`🔐 JWT Secret: ${env.JWT_SECRET ? '✅ Set' : '❌ Not Set!'}`);
    console.log(`📡 MQTT: ${env.MQTT_HOST}:${env.MQTT_PORT}`);
    console.log(`🔑 OAuth2: ${env.PUBLIC_BASE_URL}/oauth/authorize`);
    console.log(`🗣️  Alexa endpoint: ${env.PUBLIC_BASE_URL}/api/alexa`);
    console.log('═══════════════════════════════════════════');
});

process.on('SIGTERM', () => {
    logger.info('🛑 Shutting down gracefully...');
    server.close(() => {
        mqttService.end();
        pool.end();
        process.exit(0);
    });
});

module.exports = server;
