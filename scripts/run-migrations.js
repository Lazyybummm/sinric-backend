/**
 * Runs every .sql file in src/database/migrations, in filename order.
 * Idempotent: all statements use IF NOT EXISTS, so it's safe to re-run.
 *
 * Usage: npm run migrate
 */
const fs = require('fs');
const path = require('path');
const pool = require('../src/database/pool');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'src', 'database', 'migrations');

async function run() {
    const files = fs
        .readdirSync(MIGRATIONS_DIR)
        .filter((f) => f.endsWith('.sql'))
        .sort();

    for (const file of files) {
        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
        console.log(`▶ Running migration: ${file}`);
        await pool.query(sql);
        console.log(`✅ Done: ${file}`);
    }

    await pool.end();
    console.log('🎉 All migrations complete.');
}

run().catch((err) => {
    console.error('❌ Migration failed:', err);
    process.exit(1);
});
