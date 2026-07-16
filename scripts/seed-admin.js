/**
 * Creates the first super_admin account (or any admin account).
 *
 * Usage:
 *   node scripts/seed-admin.js "<name>" "<email>" "<password>" [role]
 *
 * role defaults to "super_admin" so the very first account you create
 * can manage other admins. For subsequent admins, either pass "admin"
 * here or (once you have a super_admin) use
 *   POST /api/admin/admins  { name, email, password, role }
 *
 * Example:
 *   node scripts/seed-admin.js "Site Owner" owner@yourcompany.com "aStrongPassword!" super_admin
 */
const adminAuthService = require('../src/services/adminAuthService');
const pool = require('../src/database/pool');

async function main() {
    const [name, email, password, role] = process.argv.slice(2);

    if (!name || !email || !password) {
        console.error('Usage: node scripts/seed-admin.js "<name>" "<email>" "<password>" [role]');
        process.exit(1);
    }

    const result = await adminAuthService.createAdmin({
        name,
        email,
        password,
        role: role || 'super_admin',
    });

    if (result.error === 'already_exists') {
        console.error(`❌ An admin with email "${email}" already exists.`);
        process.exit(1);
    }

    console.log(`✅ Admin created: ${result.admin.email} (role: ${result.admin.role})`);
    await pool.end();
    process.exit(0);
}

main().catch((err) => {
    console.error('❌ Failed to create admin:', err);
    process.exit(1);
});
