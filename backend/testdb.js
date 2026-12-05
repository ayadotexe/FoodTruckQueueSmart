const db = require('./config/db');

async function testConnection() {
    try {
        const [rows] = await db.query('SELECT VERSION() AS version');

        console.log('Connected successfully!');
        console.log('MySQL Version:', rows[0].version);

        process.exit(0);
    } catch (error) {
        console.error('Database connection failed:', error);
        process.exit(1);
    }
}

testConnection();