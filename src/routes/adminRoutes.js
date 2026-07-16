const express = require('express');
const adminController = require('../controllers/adminController');
const adminAuthController = require('../controllers/adminAuthController');
const authenticateAdmin = require('../middleware/authenticateAdmin');
const { requireRole } = require('../middleware/authenticateAdmin');

const router = express.Router();

// Mounted at /api/admin in app.js.
// Every route below requires a valid admin session.
router.use(authenticateAdmin);

// ---- Dashboard ----
router.get('/dashboard', adminController.getDashboard);

// ---- People -> devices mapping ----
router.get('/users', adminController.getAllUsers);
router.get('/users/:userId', adminController.getUserDetail);

// ---- Devices (all of them, any owner) ----
router.get('/devices', adminController.getAllDevices);
router.get('/devices/:deviceId', adminController.getDeviceDetail);
router.post('/devices/:deviceId/command', adminController.sendCommandToDevice);
router.put('/devices/:deviceId/release', adminController.releaseDevice);

// ---- Logs / audit ----
router.get('/command-logs', adminController.getCommandLogs);
router.get('/activity-logs', adminController.getActivityLogs);
router.get('/audit-logs', adminController.getAuditLogs);

// ---- Admin team management (super_admin only) ----
router.get('/admins', requireRole('super_admin'), adminAuthController.listAdmins);
router.post('/admins', requireRole('super_admin'), adminAuthController.createAdmin);
router.put('/admins/:adminId/status', requireRole('super_admin'), adminAuthController.setAdminStatus);

module.exports = router;
