const express = require('express');
const userController = require('../controllers/userController');
const authenticateUser = require('../middleware/authenticateUser');

const router = express.Router();

router.get('/profile', authenticateUser, userController.getProfile);
router.get('/devices', authenticateUser, userController.getDevices);
router.get('/available-devices', authenticateUser, userController.getAvailableDevices);

module.exports = router;
