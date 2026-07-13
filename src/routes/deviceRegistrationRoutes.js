const express = require('express');
const deviceRegistrationController = require('../controllers/deviceRegistrationController');
const authenticateDevice = require('../middleware/authenticateDevice');

const router = express.Router();

// No middleware here - device secret is validated inside the controller,
// matching original behaviour (register is how a device becomes known
// in the first place, so it can't require the device to already exist).
router.post('/register', deviceRegistrationController.register);

router.post('/heartbeat', authenticateDevice, deviceRegistrationController.heartbeat);
router.post('/state', authenticateDevice, deviceRegistrationController.updateState);
router.post('/pairing-token', authenticateDevice, deviceRegistrationController.generatePairingToken);
router.get('/pairing-status', authenticateDevice, deviceRegistrationController.pairingStatus);

module.exports = router;
