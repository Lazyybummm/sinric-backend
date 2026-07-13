const express = require('express');
const oauthController = require('../controllers/oauthController');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.get('/authorize', oauthController.showAuthorizePage);
router.post('/authorize', authLimiter, oauthController.submitAuthorizePage);
router.post('/token', authLimiter, oauthController.token);
router.post('/revoke', authLimiter, oauthController.revoke);

module.exports = router;
