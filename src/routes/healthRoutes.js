const express = require('express');
const mqttService = require('../mqtt/mqttService');

const router = express.Router();

router.get('/', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        mqtt: mqttService.isConnected() ? 'Connected' : 'Disconnected',
    });
});

module.exports = router;
