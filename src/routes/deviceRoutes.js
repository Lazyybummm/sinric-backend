const express = require('express');
const deviceController = require('../controllers/deviceController');
const authenticateUser = require('../middleware/authenticateUser');

const router = express.Router();

router.post('/claim', authenticateUser, deviceController.claimDevice);
router.put('/:deviceId', authenticateUser, deviceController.updateDevice);
router.post('/:deviceId/command', authenticateUser, deviceController.sendCommand);
router.get('/:deviceId/status', authenticateUser, deviceController.getStatus);

module.exports = router;
