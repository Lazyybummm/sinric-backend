const express = require('express');
const alexaController = require('../controllers/alexaController');
const authenticateAlexaUser = require('../middleware/authenticateAlexaUser');

const router = express.Router();

router.post('/', authenticateAlexaUser, alexaController.handleDirective);

module.exports = router;
