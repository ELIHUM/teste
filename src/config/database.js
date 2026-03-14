import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

export const db = new Pool({
  connectionString: env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

db.on('error', (err) => {
  console.error('PostgreSQL pool error:', err);
});

/**
 * Run a parameterized query.
 * @param {string} text  - SQL string with $1, $2 placeholders
 * @param {any[]}  params - Parameter values
 */
export async function query(text, params) {
  const start = Date.now();
  const result = await db.query(text, params);
  const duration = Date.now() - start;
  if (env.NODE_ENV === 'development') {
    console.debug(`[DB] ${duration}ms — ${text.slice(0, 80)}`);
  }
  return result;
}

/** Run multiple statements inside a single transaction. */
export async function transaction(callback) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
