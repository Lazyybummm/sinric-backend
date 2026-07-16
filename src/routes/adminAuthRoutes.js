const express = require('express');
const adminAuthController = require('../controllers/adminAuthController');
const authenticateAdmin = require('../middleware/authenticateAdmin');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// Mounted at /api/admin/auth in app.js

// Public - admin login (separate credentials/table from mobile app users)
router.post('/login', authLimiter, adminAuthController.login);

// Requires a valid admin session - lets an admin dashboard confirm who's logged in
router.get('/me', authenticateAdmin, adminAuthController.me);

module.exports = router;
