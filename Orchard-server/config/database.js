// config/database.js
// PostgreSQL connection pool configuration for Orchard

import pg from 'pg';
import dotenv from 'dotenv';
import pgvector from 'pgvector/pg';

const { registerType } = pgvector;

const { Pool } = pg;
dotenv.config();

// SSL configuration for Azure PostgreSQL Flexible Server
// Set PGSSL=true in production to enable SSL connections
const sslConfig = process.env.PGSSL === 'true'
  ? { rejectUnauthorized: false }  // Azure uses self-signed certs
  : false;

const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: process.env.PGPORT || 5432,
  user: process.env.PGUSER || 'orchard',
  database: process.env.PGDATABASE || 'orchard',
  password: process.env.PGPASSWORD || 'orchard',
  max: 20, // Maximum number of clients in the pool
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000, // Increased for cloud latency
  ssl: sslConfig,
});

// Register pgvector type parsers for each new connection
pool.on('connect', async (client) => {
  try {
    await registerType(client);
    console.log('✓ Connected to PostgreSQL database (orchard)');
  } catch (error) {
    console.error('Failed to register pgvector types', error);
  }
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle database client', err);
  process.exit(-1);
});

export default pool;
