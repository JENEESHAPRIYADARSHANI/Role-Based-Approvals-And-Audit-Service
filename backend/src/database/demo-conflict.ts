import { Client } from 'pg';
import { getConfig } from '../common/config';
import { DEMO_PASSWORD } from './seed';
import { waitForBlocked } from './wait-for-blocked';

/**
 * Shows two approvers deciding the same stage at the same moment. Needs the API to be running.
 * It holds a lock on the row until BOTH requests are waiting, so the race happens every time.
 */
async function main() {
  const { databaseUrl, port } = getConfig();
  const api = `http://localhost:${port}`;
  const call = async (path: string, token?: string, body?: unknown) => {
    const response = await fetch(api + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  };
  const login = async (email: string) => (await call('/auth/login', undefined, { email, password: DEMO_PASSWORD })).body.token;

  const [requester, anura, bimali] = await Promise.all(['requester', 'approver1', 'approver2'].map((n) => login(`${n}@demo.test`)));
  const { body: request } = await call('/requests', requester, {
    category: 'EXPENSE', amount: 15000, reason: 'Concurrency demo for two approvers',
  });
  console.log(`Created ${request.reference}: ${request.state}, version ${request.version}`);

  const db = new Client({ connectionString: databaseUrl });
  await db.connect();
  await db.query('BEGIN');
  await db.query('SELECT 1 FROM requests WHERE id = $1 FOR UPDATE', [request.id]);
  const decision = { decision: 'APPROVE', expectedVersion: request.version };
  const both = Promise.all([anura, bimali].map((t) => call(`/requests/${request.id}/decisions`, t, decision)));
  await waitForBlocked(databaseUrl, 2);
  console.log('Both approvals are waiting for the same row. Releasing it now...');
  await db.query('COMMIT');

  (await both).forEach((r, i) => console.log(`${['Jenu ', 'Anton'][i]} -> ${r.status} ${r.body.code ?? r.body.state}`));
  const { rows } = await db.query(
    `SELECT state, version, (SELECT count(*)::int FROM approval_decisions WHERE request_id = $1) AS decisions,
            (SELECT count(*)::int FROM audit_events WHERE request_id = $1) AS audit_events FROM requests WHERE id = $1`, [request.id]);
  console.log('Saved in the database:', rows[0]);
  await db.end();
}

main().catch((error) => {
  console.error('Demo failed. Is the API running (npm run dev)?', error);
  process.exit(1);
});
