import { TestApi } from './helpers';

describe('Audit history', () => {
  const api = new TestApi();
  beforeAll(() => api.start());
  afterAll(() => api.stop());

  it('H-01 every successful transition has exactly one matching event', async () => {
    const r = await api.submit(10001);
    await api.decide('requester', r.id, 1); // refused: self-approval
    await api.decide('approver1', r.id, 1);
    await api.decide('approver1', r.id, 2); // refused: same approver
    await api.decide('approver2', r.id, 1); // refused: old version
    await api.decide('approver2', r.id, 2);
    const { body } = await api.call('get', `/requests/${r.id}/history`, 'requester');
    expect(body.map((e: any) => [e.actorName, e.actorRole, e.action, e.previousState, e.newState])).toEqual([
      ['Jenshi', 'REQUESTER', 'SUBMITTED', null, 'PENDING_STAGE_1'],
      ['Jenu', 'APPROVER', 'APPROVED', 'PENDING_STAGE_1', 'PENDING_STAGE_2'],
      ['Anton', 'APPROVER', 'APPROVED', 'PENDING_STAGE_2', 'APPROVED'],
    ]);
    expect(body.every((e: any) => e.requestId === r.id && !Number.isNaN(Date.parse(e.timestamp)))).toBe(true);
  });

  it('H-02 total events = submissions + decisions', async () => {
    const [n] = await api.db.query(`SELECT (SELECT count(*) FROM audit_events)::int AS audits,
      ((SELECT count(*) FROM requests) + (SELECT count(*) FROM approval_decisions))::int AS changes`);
    expect(n.audits).toBeGreaterThan(0);
    expect(n.audits).toBe(n.changes);
  });

  it.each(['post', 'put', 'patch', 'delete'] as const)('H-03 the API has no %s for audit events', async (method) => {
    expect((await api.call(method, '/audit', 'admin', {})).status).toBe(404);
    expect((await api.call(method, '/audit/1', 'admin', {})).status).toBe(404);
  });

  it.each([`UPDATE audit_events SET action = 'REJECTED'`, 'DELETE FROM audit_events', 'TRUNCATE audit_events'])(
    'H-04 the database refuses: %s', async (sql) => {
      const before = await api.db.query('SELECT * FROM audit_events ORDER BY id');
      await expect(api.db.query(sql)).rejects.toThrow('append-only');
      expect(await api.db.query('SELECT * FROM audit_events ORDER BY id')).toEqual(before);
    });

  it('H-05 admin filters the audit log by state and date', async () => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
    const found = await api.call('get', `/audit?state=APPROVED&date=${today}`, 'admin');
    expect(found.body.total).toBe(1);
    expect(found.body.items[0]).toMatchObject({ newState: 'APPROVED', actorName: 'Anton' });
    expect((await api.call('get', '/audit?date=2020-01-01', 'admin')).body.total).toBe(0);
  });

  it('H-06 passwords never appear in audit events or API answers', async () => {
    const audit = JSON.stringify(await api.db.query('SELECT * FROM audit_events'));
    const users = JSON.stringify((await api.call('get', '/users', 'admin')).body);
    for (const text of [audit, users]) expect(text).not.toMatch(/password|\$2[aby]\$/i);
  });
});
