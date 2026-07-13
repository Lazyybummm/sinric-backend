const express = require('express');
const oauthController = require('../controllers/oauthController');

const router = express.Router();

router.get('/', oauthController.userinfo);

module.exports = router;
