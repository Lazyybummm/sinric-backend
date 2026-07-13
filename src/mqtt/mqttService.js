const mqtt = require('mqtt');
const env = require('../config/env');
const logger = require('../utils/logger');

/**
 * Single MQTT client instance for the whole application.
 * Both the mobile-app command path and the Alexa command path go
 * through publishCommand() below - there is exactly one place that
 * touches the MQTT connection.
 */
let mqttClient = null;

function connect() {
    if (mqttClient) return mqttClient;

    mqttClient = mqtt.connect({
        host: env.MQTT_HOST,
        port: env.MQTT_PORT,
        username: env.MQTT_USER,
        password: env.MQTT_PASS,
        protocol: env.MQTT_PROTOCOL,
    });

    mqttClient.on('connect', () => logger.info('✅ MQTT Connected to broker'));
    mqttClient.on('error', (error) => logger.error('MQTT Error:', error));
    mqttClient.on('reconnect', () => logger.info('🔄 MQTT Reconnecting...'));

    return mqttClient;
}

function isConnected() {
    return Boolean(mqttClient?.connected);
}

function end() {
    mqttClient?.end();
}

/**
 * Publishes a command payload to devices/<deviceId>/commands.
 * Topic and payload shape are unchanged from the original implementation -
 * the ESP32 firmware does not need to change.
 */
function publishCommand(deviceId, command) {
    return new Promise((resolve, reject) => {
        if (!mqttClient) {
            return reject(new Error('MQTT client not initialised'));
        }
        const topic = `devices/${deviceId}/commands`;
        const message = JSON.stringify(command);

        mqttClient.publish(topic, message, { qos: 1 }, (error) => {
            if (error) return reject(error);
            resolve({ topic, message: command });
        });
    });
}

module.exports = {
    connect,
    isConnected,
    publishCommand,
    end,
};
