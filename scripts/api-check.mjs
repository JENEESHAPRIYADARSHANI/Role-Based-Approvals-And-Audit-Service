// Runs every check in docs/API_TEST_REPORT.md against a running API.
// Use it on freshly reset demo data: npm run db:reset, npm run dev, then
//   node scripts/api-check.mjs [base URL, default http://localhost:3000] [optional results.json]
// It adds test requests to the database, and briefly changes Jenu's and Anton's roles (then restores them).
const BASE = process.argv[2] ?? 'http://localhost:3000';
const OUT = process.argv[3];
import { writeFileSync } from 'node:fs';

const results = [];
const tokens = {};
const who = { Jenshi: 'requester@demo.test', Jenu: 'approver1@demo.test', Anton: 'approver2@demo.test', Jeneesha: 'admin@demo.test' };

async function call(user, method, path, body, raw) {
  const headers = { 'content-type': 'application/json' };
  if (user && tokens[user]) headers.authorization = `Bearer ${tokens[user]}`;
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json };
}

/** One test case. check(res) returns [passed, actualSummary]. */
async function t(id, group, title, user, method, path, body, expected, check) {
  const res = await call(user, method, path, body);
  const [pass, actual] = check(res);
  results.push({ id, group, title, user: user ?? '(not logged in)', request: `${method} ${path}`, body: body ?? null, expected, actual, pass, status: res.status });
  return res;
}
const code = (s, c) => (r) => [r.status === s && (!c || r.body?.code === c), `${r.status}${r.body?.code ? ' ' + r.body.code : ''}`];

async function login(user) {
  const r = await call(null, 'POST', '/auth/login', { email: who[user], password: 'Demo@1234' });
  tokens[user] = r.body.token;
  return r;
}

// 1. Login
await t('L-01', 'Login', 'Correct email and password', null, 'POST', '/auth/login', { email: who.Jenshi, password: 'Demo@1234' },
  '200, token, name Jenshi, role REQUESTER, no password in response',
  (r) => [r.status === 200 && !!r.body.token && r.body.user?.name === 'Jenshi' && r.body.user?.role === 'REQUESTER' && !JSON.stringify(r.body.user).toLowerCase().includes('password'),
    `${r.status}, token ${r.body.token ? 'present' : 'missing'}, name ${r.body.user?.name}, role ${r.body.user?.role}`]);
await t('L-02', 'Login', 'Wrong password', null, 'POST', '/auth/login', { email: who.Jenshi, password: 'wrong' }, '401 BAD_CREDENTIALS', code(401, 'BAD_CREDENTIALS'));
await t('L-03', 'Login', 'Unknown email', null, 'POST', '/auth/login', { email: 'nobody@demo.test', password: 'Demo@1234' }, '401 BAD_CREDENTIALS (same as wrong password)', code(401, 'BAD_CREDENTIALS'));
await t('L-04', 'Login', 'Call GET /auth/me without a token', null, 'GET', '/auth/me', undefined, '401 NOT_LOGGED_IN', code(401, 'NOT_LOGGED_IN'));
tokens.Fake = 'abc.def.ghi';
await t('L-05', 'Login', 'Call GET /auth/me with a made-up token', 'Fake', 'GET', '/auth/me', undefined, '401 NOT_LOGGED_IN', code(401, 'NOT_LOGGED_IN'));
for (const u of Object.keys(who)) await login(u);
await t('L-06', 'Login', 'GET /auth/me with a valid token', 'Jeneesha', 'GET', '/auth/me', undefined, '200, name Jeneesha, role ADMIN',
  (r) => [r.status === 200 && r.body.name === 'Jeneesha' && r.body.role === 'ADMIN', `${r.status}, name ${r.body.name}, role ${r.body.role}`]);

// 2. Submit
const small = await t('S-01', 'Submit', 'Submit a request of 500', 'Jenshi', 'POST', '/requests', { category: 'EXPENSE', amount: 500, reason: 'Office chairs' },
  '201, PENDING_STAGE_1, requiredStages 1, version 1',
  (r) => [r.status === 201 && r.body.state === 'PENDING_STAGE_1' && r.body.requiredStages === 1 && r.body.version === 1,
    `${r.status}, ${r.body.state}, requiredStages ${r.body.requiredStages}, version ${r.body.version}, id ${r.body.id}`]);
const S = small.body.id;
await t('S-02', 'Submit', 'Amount exactly 10,000 (the threshold)', 'Jenshi', 'POST', '/requests', { category: 'EXPENSE', amount: 10000, reason: 'Threshold check' },
  '201, requiredStages 1', (r) => [r.status === 201 && r.body.requiredStages === 1, `${r.status}, requiredStages ${r.body.requiredStages}`]);
await t('S-03', 'Submit', 'Amount 10,000.01 (just above the threshold)', 'Jenshi', 'POST', '/requests', { category: 'EXPENSE', amount: 10000.01, reason: 'Just above threshold' },
  '201, requiredStages 2', (r) => [r.status === 201 && r.body.requiredStages === 2, `${r.status}, requiredStages ${r.body.requiredStages}`]);
await t('S-04', 'Submit', 'List my own requests', 'Jenshi', 'GET', '/requests/mine', undefined, '200, all of Jenshi\'s requests (4 demo + 3 new = 7)',
  (r) => [r.status === 200 && Array.isArray(r.body) && r.body.length === 7, `${r.status}, ${Array.isArray(r.body) ? r.body.length : '?'} requests`]);

// 3. Validation
const v = (id, title, body) => t(id, 'Validation', title, 'Jenshi', 'POST', '/requests', body, '400 VALIDATION_FAILED', code(400, 'VALIDATION_FAILED'));
await v('V-01', 'Negative amount', { category: 'EXPENSE', amount: -5, reason: 'Negative' });
await v('V-02', 'Amount of zero', { category: 'EXPENSE', amount: 0, reason: 'Zero' });
await v('V-03', 'Amount with 3 decimal places', { category: 'EXPENSE', amount: 10.555, reason: 'Decimals' });
await v('V-04', 'Unknown category', { category: 'FOOD', amount: 50, reason: 'Lunch' });
await v('V-05', 'Empty reason', { category: 'EXPENSE', amount: 50, reason: '' });
await v('V-06', 'Reason of spaces only', { category: 'EXPENSE', amount: 50, reason: '     ' });
await v('V-07', 'Missing amount', { category: 'EXPENSE', reason: 'No amount' });
await v('V-08', 'Amount sent as text', { category: 'EXPENSE', amount: '500', reason: 'Text amount' });
await v('V-09', 'Extra field "state": "APPROVED"', { category: 'EXPENSE', amount: 50, reason: 'Sneaky', state: 'APPROVED' });
await t('V-10', 'Validation', 'Request id that is not a number', 'Jenshi', 'GET', '/requests/abc', undefined, '400 VALIDATION_FAILED', code(400, 'VALIDATION_FAILED'));
await v('V-11', 'Reason of one word only', { category: 'EXPENSE', amount: 50, reason: 'Stationeries' });
await v('V-12', 'Reason shorter than 10 characters', { category: 'EXPENSE', amount: 50, reason: 'Race test' });

// 4. Roles
await t('R-01', 'Roles', 'Requester lists all users', 'Jenshi', 'GET', '/users', undefined, '403', code(403));
await t('R-02', 'Roles', 'Requester opens the approver inbox', 'Jenshi', 'GET', '/approvals/inbox', undefined, '403', code(403));
await t('R-03', 'Roles', 'Requester reads the audit log', 'Jenshi', 'GET', '/audit', undefined, '403', code(403));
await t('R-04', 'Roles', 'Requester approves their own request', 'Jenshi', 'POST', `/requests/${S}/decisions`, { decision: 'APPROVE', expectedVersion: 1 }, '403 SELF_APPROVAL', code(403, 'SELF_APPROVAL'));
await t('R-05', 'Roles', 'Approver submits a request', 'Jenu', 'POST', '/requests', { category: 'EXPENSE', amount: 50, reason: 'Approver submitting' }, '403', code(403));
await t('R-06', 'Roles', 'Admin approves a request', 'Jeneesha', 'POST', `/requests/${S}/decisions`, { decision: 'APPROVE', expectedVersion: 1 }, '403 ROLE_NOT_ALLOWED', code(403, 'ROLE_NOT_ALLOWED'));
await t('R-07', 'Roles', 'Approver reads the audit log', 'Jenu', 'GET', '/audit', undefined, '403', code(403));

// 5. One approval
await t('D-01', 'One approval', `Request ${S} is in Jenu's inbox`, 'Jenu', 'GET', '/approvals/inbox', undefined, `200, list includes request ${S}`,
  (r) => [r.status === 200 && r.body.some?.((x) => x.id === S), `${r.status}, ${r.body.length} requests, includes ${S}: ${!!r.body.some?.((x) => x.id === S)}`]);
await t('D-02', 'One approval', `Read request ${S}`, 'Jenu', 'GET', `/requests/${S}`, undefined, '200, version 1',
  (r) => [r.status === 200 && r.body.version === 1, `${r.status}, version ${r.body.version}`]);
await t('D-03', 'One approval', `Approve request ${S} with version 1`, 'Jenu', 'POST', `/requests/${S}/decisions`, { decision: 'APPROVE', expectedVersion: 1 },
  '2xx, APPROVED, version 2', (r) => [r.status < 300 && r.body.state === 'APPROVED' && r.body.version === 2, `${r.status}, ${r.body.state}, version ${r.body.version}`]);
await t('D-04', 'One approval', 'Send the same approval again', 'Jenu', 'POST', `/requests/${S}/decisions`, { decision: 'APPROVE', expectedVersion: 1 }, '409 DECISION_CONFLICT', code(409, 'DECISION_CONFLICT'));
await t('D-05', 'One approval', `Request ${S} has left the inbox`, 'Anton', 'GET', '/approvals/inbox', undefined, `200, request ${S} not listed`,
  (r) => [r.status === 200 && !r.body.some((x) => x.id === S), `${r.status}, includes ${S}: ${r.body.some((x) => x.id === S)}`]);

// 6. Two approvals
const big = await t('T-01', 'Two approvals', 'Submit a request of 15,000', 'Jenshi', 'POST', '/requests', { category: 'ACCESS', amount: 15000, reason: 'New server licence' },
  '201, requiredStages 2', (r) => [r.status === 201 && r.body.requiredStages === 2, `${r.status}, requiredStages ${r.body.requiredStages}, id ${r.body.id}`]);
const B = big.body.id;
await t('T-02', 'Two approvals', 'First approval by Jenu', 'Jenu', 'POST', `/requests/${B}/decisions`, { decision: 'APPROVE', expectedVersion: 1 },
  '2xx, PENDING_STAGE_2, version 2', (r) => [r.status < 300 && r.body.state === 'PENDING_STAGE_2' && r.body.version === 2, `${r.status}, ${r.body.state}, version ${r.body.version}`]);
await t('T-03', 'Two approvals', 'Jenu tries to approve stage 2 as well', 'Jenu', 'POST', `/requests/${B}/decisions`, { decision: 'APPROVE', expectedVersion: 2 },
  '403 SECOND_APPROVER_REQUIRED', code(403, 'SECOND_APPROVER_REQUIRED'));
await t('T-04', 'Two approvals', 'Second approval by Anton', 'Anton', 'POST', `/requests/${B}/decisions`, { decision: 'APPROVE', expectedVersion: 2 },
  '2xx, APPROVED, version 3', (r) => [r.status < 300 && r.body.state === 'APPROVED' && r.body.version === 3, `${r.status}, ${r.body.state}, version ${r.body.version}`]);

// 7. Reject
const rj = await call('Jenshi', 'POST', '/requests', { category: 'EXPENSE', amount: 900, reason: 'Team dinner' });
const RJ = rj.body.id;
await t('J-01', 'Reject', 'Reject without a reason', 'Jenu', 'POST', `/requests/${RJ}/decisions`, { decision: 'REJECT', expectedVersion: 1 }, '400 VALIDATION_FAILED', code(400, 'VALIDATION_FAILED'));
await t('J-02', 'Reject', 'Reject with a reason', 'Jenu', 'POST', `/requests/${RJ}/decisions`, { decision: 'REJECT', reason: 'Too expensive', expectedVersion: 1 },
  '2xx, REJECTED', (r) => [r.status < 300 && r.body.state === 'REJECTED', `${r.status}, ${r.body.state}`]);
await t('J-03', 'Reject', 'Requester sees the rejection reason', 'Jenshi', 'GET', `/requests/${RJ}`, undefined, '200, REJECTED, reason "Too expensive" shown',
  (r) => [r.status === 200 && r.body.state === 'REJECTED' && JSON.stringify(r.body).includes('Too expensive'), `${r.status}, ${r.body.state}, reason shown: ${JSON.stringify(r.body).includes('Too expensive')}`]);
await t('J-04', 'Reject', 'Approve after it was rejected', 'Anton', 'POST', `/requests/${RJ}/decisions`, { decision: 'APPROVE', expectedVersion: 2 }, '409 DECISION_CONFLICT', code(409, 'DECISION_CONFLICT'));

// 8. Stale version and missing request
const st = await call('Jenshi', 'POST', '/requests', { category: 'EXPENSE', amount: 300, reason: 'Printer ink' });
const ST = st.body.id;
await t('C-01', 'Version and conflicts', 'Approve with expectedVersion 99', 'Jenu', 'POST', `/requests/${ST}/decisions`, { decision: 'APPROVE', expectedVersion: 99 }, '409 DECISION_CONFLICT', code(409, 'DECISION_CONFLICT'));
await t('C-02', 'Version and conflicts', 'Request is unchanged after the refused call', 'Jenu', 'GET', `/requests/${ST}`, undefined, '200, PENDING_STAGE_1, version 1',
  (r) => [r.status === 200 && r.body.state === 'PENDING_STAGE_1' && r.body.version === 1, `${r.status}, ${r.body.state}, version ${r.body.version}`]);
await t('C-03', 'Version and conflicts', 'Read a request that does not exist', 'Jenu', 'GET', '/requests/99999', undefined, '404 NOT_FOUND', code(404, 'NOT_FOUND'));
// Two approvers at the same moment
const race = await call('Jenshi', 'POST', '/requests', { category: 'EXPENSE', amount: 700, reason: 'Race condition test' });
const RC = race.body.id;
const [a, b] = await Promise.all([
  call('Jenu', 'POST', `/requests/${RC}/decisions`, { decision: 'APPROVE', expectedVersion: 1 }),
  call('Anton', 'POST', `/requests/${RC}/decisions`, { decision: 'REJECT', reason: 'Not needed', expectedVersion: 1 }),
]);
const okCount = [a, b].filter((x) => x.status < 300).length;
const conflictCount = [a, b].filter((x) => x.status === 409).length;
results.push({ id: 'C-04', group: 'Version and conflicts', title: 'Jenu approves and Anton rejects at the same moment', user: 'Jenu + Anton', request: `POST /requests/${RC}/decisions (twice, in parallel)`, body: null,
  expected: 'One succeeds, the other gets 409 DECISION_CONFLICT', actual: `Jenu ${a.status}${a.body.code ? ' ' + a.body.code : ''}, Anton ${b.status}${b.body.code ? ' ' + b.body.code : ''}`, pass: okCount === 1 && conflictCount === 1 });

// 9. History and admin search
await t('H-01', 'History and audit', `History of the 15,000 request (${B})`, 'Jeneesha', 'GET', `/requests/${B}/history`, undefined, '200, 3 events: submitted by Jenshi, approved by Jenu, approved by Anton',
  (r) => { const ev = Array.isArray(r.body) ? r.body : r.body.items ?? r.body.events ?? []; const names = ev.map((e) => e.actorName); return [r.status === 200 && ev.length === 3 && ['Jenshi', 'Jenu', 'Anton'].every((n) => names.includes(n)), `${r.status}, ${ev.length} events by ${names.join(', ')}`]; });
await t('H-02', 'History and audit', 'Admin reads the audit log', 'Jeneesha', 'GET', '/audit', undefined, '200, list of events with a total',
  (r) => [r.status === 200 && Array.isArray(r.body.items) && r.body.items.length > 0, `${r.status}, ${r.body.items?.length} events on page 1, total ${r.body.total}`]);
await t('H-03', 'History and audit', 'Audit filtered to REJECTED', 'Jeneesha', 'GET', '/audit?state=REJECTED', undefined, '200, every event has newState REJECTED',
  (r) => [r.status === 200 && r.body.items.length > 0 && r.body.items.every((e) => e.newState === 'REJECTED'), `${r.status}, ${r.body.items.length} events, all REJECTED: ${r.body.items.every((e) => e.newState === 'REJECTED')}`]);
await t('H-04', 'History and audit', 'Requests filtered to category ACCESS', 'Jeneesha', 'GET', '/requests?category=ACCESS', undefined, '200, every request is ACCESS',
  (r) => [r.status === 200 && r.body.items.length > 0 && r.body.items.every((x) => x.category === 'ACCESS'), `${r.status}, ${r.body.items.length} requests, all ACCESS: ${r.body.items.every((x) => x.category === 'ACCESS')}`]);
await t('H-05', 'History and audit', 'Requests filtered to stage 1', 'Jeneesha', 'GET', '/requests?stage=1', undefined, '200, every request is at stage 1',
  (r) => [r.status === 200 && r.body.items.every((x) => x.currentStage === 1), `${r.status}, ${r.body.items.length} requests, all stage 1: ${r.body.items.every((x) => x.currentStage === 1)}`]);
await t('H-06', 'History and audit', 'Page size of 2', 'Jeneesha', 'GET', '/requests?page=1&pageSize=2', undefined, '200, exactly 2 requests',
  (r) => [r.status === 200 && r.body.items.length === 2, `${r.status}, ${r.body.items.length} requests, total ${r.body.total}`]);
await t('H-07', 'History and audit', 'Filter by an impossible date', 'Jeneesha', 'GET', '/audit?date=2026-02-30', undefined, '400 VALIDATION_FAILED', code(400, 'VALIDATION_FAILED'));
for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
  await t(`H-0${['POST', 'PUT', 'PATCH', 'DELETE'].indexOf(m) + 8}`.replace('H-010', 'H-10').replace('H-011', 'H-11'), 'History and audit', `${m} on the audit log (try to change it)`, 'Jeneesha', m, '/audit', m === 'DELETE' ? undefined : {}, '404 (no such route)', code(404));
}
await t('H-12', 'History and audit', 'No password data in audit events', 'Jeneesha', 'GET', '/audit?pageSize=100', undefined, 'No "password" anywhere in the response',
  (r) => [r.status === 200 && !JSON.stringify(r.body).toLowerCase().includes('password'), `${r.status}, contains "password": ${JSON.stringify(r.body).toLowerCase().includes('password')}`]);

// 10. Admin user management
const users = await t('U-01', 'Admin users', 'List users', 'Jeneesha', 'GET', '/users', undefined, '200, 4 users: Jenshi, Jenu, Anton, Jeneesha',
  (r) => [r.status === 200 && r.body.length === 4 && ['Jenshi', 'Jenu', 'Anton', 'Jeneesha'].every((n) => r.body.some((u) => u.name === n)), `${r.status}, ${r.body.map?.((u) => `${u.name} (${u.role})`).join(', ')}`]);
const jenu = users.body.find((u) => u.name === 'Jenu').id;
const me = users.body.find((u) => u.name === 'Jeneesha').id;
await t('U-02', 'Admin users', 'Change Jenu to REQUESTER', 'Jeneesha', 'PATCH', `/users/${jenu}/role`, { role: 'REQUESTER' }, '200, role REQUESTER',
  (r) => [r.status === 200 && r.body.role === 'REQUESTER', `${r.status}, role ${r.body.role}`]);
await t('U-03', 'Admin users', 'Jenu (now a requester) opens the inbox with the same token', 'Jenu', 'GET', '/approvals/inbox', undefined, '403 (new role applies at once)', code(403));
await t('U-04', 'Admin users', 'Change Jenu back to APPROVER', 'Jeneesha', 'PATCH', `/users/${jenu}/role`, { role: 'APPROVER' }, '200, role APPROVER',
  (r) => [r.status === 200 && r.body.role === 'APPROVER', `${r.status}, role ${r.body.role}`]);
await t('U-05', 'Admin users', 'Admin changes their own role', 'Jeneesha', 'PATCH', `/users/${me}/role`, { role: 'REQUESTER' }, '403 OWN_ROLE', code(403, 'OWN_ROLE'));
await t('U-06', 'Admin users', 'Unknown role name', 'Jeneesha', 'PATCH', `/users/${jenu}/role`, { role: 'BOSS' }, '400 VALIDATION_FAILED', code(400, 'VALIDATION_FAILED'));
await t('U-07', 'Admin users', 'User that does not exist', 'Jeneesha', 'PATCH', '/users/99999/role', { role: 'APPROVER' }, '404 NOT_FOUND', code(404, 'NOT_FOUND'));

// 11. Ownership: a second requester must not see Jenshi's requests. Make Anton a requester for this check.
const anton = users.body.find((u) => u.name === 'Anton').id;
await call('Jeneesha', 'PATCH', `/users/${anton}/role`, { role: 'REQUESTER' });
await t('O-01', 'Ownership', `Another requester opens Jenshi's request ${S}`, 'Anton', 'GET', `/requests/${S}`, undefined, '404 NOT_FOUND (hidden, not just refused)', code(404, 'NOT_FOUND'));
await t('O-02', 'Ownership', `Another requester opens its history`, 'Anton', 'GET', `/requests/${S}/history`, undefined, '404 NOT_FOUND', code(404, 'NOT_FOUND'));
await call('Jeneesha', 'PATCH', `/users/${anton}/role`, { role: 'APPROVER' });

const passed = results.filter((r) => r.pass).length;
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id}  ${r.title}  ->  ${r.actual}`);
console.log(`\n${passed}/${results.length} passed`);
if (passed !== results.length) process.exitCode = 1;
if (OUT) writeFileSync(OUT, JSON.stringify({ base: BASE, ranAt: new Date().toISOString(), results }, null, 2));
