const adminAuthService = require('../services/adminAuthService');
const adminService = require('../services/adminService');

/**
 * POST /api/admin/auth/login
 */
async function login(req, res) {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }

        const result = await adminAuthService.login(email, password);
        if (result.error) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        res.json({ message: 'Login successful', token: result.token, admin: result.admin });
    } catch (error) {
        console.error('Admin login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
}

/**
 * GET /api/admin/auth/me
 * Lets an admin frontend confirm the current session without re-login.
 */
async function me(req, res) {
    res.json({ admin: req.admin });
}

/**
 * GET /api/admin/admins  (super_admin only)
 */
async function listAdmins(req, res) {
    try {
        const admins = await adminAuthService.listAdmins();
        res.json({ admins });
    } catch (error) {
        console.error('List admins error:', error);
        res.status(500).json({ error: 'Failed to list admins' });
    }
}

/**
 * POST /api/admin/admins  (super_admin only)
 */
async function createAdmin(req, res) {
    try {
        const { name, email, password, role } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'name, email, and password are required' });
        }
        if (role && !['admin', 'super_admin'].includes(role)) {
            return res.status(400).json({ error: 'role must be "admin" or "super_admin"' });
        }

        const result = await adminAuthService.createAdmin({ name, email, password, role });
        if (result.error === 'already_exists') {
            return res.status(409).json({ error: 'An admin with this email already exists' });
        }

        await adminService.logAdminAction({
            adminId: req.admin.id,
            action: 'create_admin',
            details: { created_admin_email: email, role: role || 'admin' },
        });

        res.status(201).json({ message: 'Admin created successfully', admin: result.admin });
    } catch (error) {
        console.error('Create admin error:', error);
        res.status(500).json({ error: 'Failed to create admin' });
    }
}

/**
 * PUT /api/admin/admins/:adminId/status  (super_admin only)
 * Body: { is_active: boolean } - disables/re-enables another admin's access.
 */
async function setAdminStatus(req, res) {
    try {
        const { adminId } = req.params;
        const { is_active } = req.body;
        if (typeof is_active !== 'boolean') {
            return res.status(400).json({ error: 'is_active (boolean) is required' });
        }

        const updated = await adminAuthService.setActive(adminId, is_active);
        if (!updated) {
            return res.status(404).json({ error: 'Admin not found' });
        }

        await adminService.logAdminAction({
            adminId: req.admin.id,
            action: is_active ? 'enable_admin' : 'disable_admin',
            details: { target_admin_id: adminId },
        });

        res.json({ message: 'Admin status updated', admin: updated });
    } catch (error) {
        console.error('Set admin status error:', error);
        res.status(500).json({ error: 'Failed to update admin status' });
    }
}

module.exports = { login, me, listAdmins, createAdmin, setAdminStatus };
