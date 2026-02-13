/**
 * Demo server - runs on port 5001 with a separate database (database-demo.sqlite).
 * Demo actions do not affect the main game. Start with: npm run demo-server
 */
process.env.PORT = process.env.PORT || 5001;
process.env.DATABASE_PATH = process.env.DATABASE_PATH || './database-demo.sqlite';
require('./index.js');
