import { config } from 'dotenv';
import { resolve } from 'node:path';
import { Client } from 'pg';

/** Creates the test database the first time the tests run. */
export default async function globalSetup() {
  config({ path: resolve(__dirname, '../../.env'), quiet: true });
  const { TEST_DB } = await import('./env');
  const url = new URL(TEST_DB);
  const name = url.pathname.slice(1);
  url.pathname = '/postgres';
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (!rowCount) await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
  await client.end();
}
