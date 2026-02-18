
import pg from 'pg';
import pgvector from 'pgvector/pg';

const { Pool } = pg;
const { registerType } = pgvector;

const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: process.env.PGPORT || 5432,
  user: process.env.PGUSER || 'orchard',
  database: process.env.PGDATABASE || 'orchard',
  password: process.env.PGPASSWORD || 'orchard',
});

async function check() {
  const client = await pool.connect();
  try {
    await registerType(client);
    const res = await client.query('SELECT text_embedding FROM document_chunks WHERE text_embedding IS NOT NULL LIMIT 1');
    if (res.rows.length > 0) {
      const embedding = res.rows[0].text_embedding;
      console.log('Type:', typeof embedding);
      console.log('Is Array:', Array.isArray(embedding));
      console.log('Value sample:', JSON.stringify(embedding).substring(0, 50));
    } else {
      console.log('No embeddings found');
    }
  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    await pool.end();
  }
}

check();
