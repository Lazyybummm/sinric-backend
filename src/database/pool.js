const { Pool } = require('pg');
const env = require('../config/env');

const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30000,
});

pool.on('error', (err) => {
    // Idle client errors shouldn't crash the whole process.
    console.error('❌ Unexpected PG pool error:', err);
});

module.exports = pool;
